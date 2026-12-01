// Append-only ledger and deterministic wage maths. All money is integer paise.
//
// Event shapes (all have id, seq, ts, date YYYY-MM-DD, workerId, type):
//   work      { unitsQ (quarter-days), ratePaise }       earned = unitsQ * ratePaise / 4
//   overtime  { otMinutes, otRatePaise|null }            earned = minutes * hourlyRate / 60 (null rate => unpriced, never invented)
//   advance | advance_repayment | advance_recovery | deduction | bonus | payout   { amountPaise }
//   correction { corrects: eventId, replacement: {...fields} | null (void), reason }
// Corrections never edit the original event; they are layered on top by effectiveEvents().
import { uid } from './text.js';

export { uid };

/** Integer division rounded half up (non-negative operands). */
export function divRound(a, b) {
  return Math.floor((2 * a + b) / (2 * b));
}

export function isoDate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const da = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${da}`;
}

export function addDays(iso, n) {
  const [y, m, d] = iso.split('-').map(Number);
  return isoDate(new Date(y, m - 1, d + n));
}

/** today | week (last 7 days) | month (calendar month to date) | all */
export function rangeFor(kind, today) {
  switch (kind) {
    case 'today': return { from: today, to: today };
    case 'week': return { from: addDays(today, -6), to: today };
    case 'month': return { from: `${today.slice(0, 8)}01`, to: today };
    default: return { from: null, to: null };
  }
}

export const workPaise = (e) => divRound(e.unitsQ * e.ratePaise, 4);
export const overtimePaise = (e) => (e.otRatePaise == null ? null : divRound(e.otMinutes * e.otRatePaise, 60));

/** Apply corrections on top of original events. Latest correction (highest seq) wins; null replacement voids. */
export function effectiveEvents(all) {
  const latest = new Map();
  for (const e of all) {
    if (e.type !== 'correction') continue;
    const cur = latest.get(e.corrects);
    if (!cur || e.seq > cur.seq) latest.set(e.corrects, e);
  }
  const out = [];
  for (const e of all) {
    if (e.type === 'correction') continue;
    const c = latest.get(e.id);
    if (!c) out.push(e);
    else if (c.replacement) out.push({ ...e, ...c.replacement, id: e.id, corrected: true, correctionId: c.id });
  }
  return out.sort((a, b) => (a.date === b.date ? a.seq - b.seq : a.date < b.date ? -1 : 1));
}

function sumEvents(list) {
  const s = { earned: 0, overtime: 0, bonuses: 0, advances: 0, advanceRepayments: 0, advanceRecoveries: 0, deductions: 0, payments: 0, otMinutes: 0, unpricedOtMinutes: 0, unitsQ: 0 };
  for (const e of list) {
    if (e.type === 'work') { s.earned += workPaise(e); s.unitsQ += e.unitsQ; }
    else if (e.type === 'overtime') {
      s.otMinutes += e.otMinutes;
      const p = overtimePaise(e);
      if (p == null) s.unpricedOtMinutes += e.otMinutes; else s.overtime += p;
    } else if (e.type === 'advance') s.advances += e.amountPaise;
    else if (e.type === 'advance_repayment') s.advanceRepayments += e.amountPaise;
    else if (e.type === 'advance_recovery') s.advanceRecoveries += e.amountPaise;
    else if (e.type === 'bonus') s.bonuses += e.amountPaise;
    else if (e.type === 'deduction') s.deductions += e.amountPaise;
    else if (e.type === 'payout') s.payments += e.amountPaise;
  }
  s.wagesPayable = s.earned + s.overtime + s.bonuses - s.deductions - s.payments - s.advanceRecoveries;
  s.outstandingAdvance = s.advances - s.advanceRepayments - s.advanceRecoveries;
  s.net = s.wagesPayable - s.outstandingAdvance;
  return s;
}

/**
 * Outstanding = Earned wages + priced overtime + bonuses + advance repayments
 *                - advances given - deductions - payments.
 * With a date range: opening balance (everything before `from`) + the period's movements = closing.
 */
export function computeStatement(events, workerId, { from = null, to = null } = {}) {
  const mine = effectiveEvents(events).filter((e) => e.workerId === workerId);
  const before = from ? mine.filter((e) => e.date < from) : [];
  const inRange = mine.filter((e) => (!from || e.date >= from) && (!to || e.date <= to));
  const opening = sumEvents(before).net;
  const period = sumEvents(inRange);
  let bal = opening;
  const lines = inRange.map((e) => {
    let delta = 0;
    let unpriced = false;
    if (e.type === 'work') delta = workPaise(e);
    else if (e.type === 'overtime') { const p = overtimePaise(e); if (p == null) unpriced = true; else delta = p; }
    else if (e.type === 'bonus' || e.type === 'advance_repayment') delta = e.amountPaise;
    else if (e.type === 'advance_recovery') delta = 0; // Reduces wage payable and advance debt equally.
    else delta = -e.amountPaise;
    bal += delta;
    return { ...e, delta, balance: bal, unpriced };
  });
  const rates = [...new Set(inRange.filter((e) => e.type === 'work' && e.unitsQ > 0).map((e) => e.ratePaise))];
  return { workerId, from, to, opening, period, closing: opening + period.net, lines, rates };
}

export function outstanding(events, workerId) {
  return computeStatement(events, workerId).closing;
}

export function dashboardSummary(workers, events, today) {
  const eff = effectiveEvents(events);
  let present = 0;
  let absent = 0;
  let unrecorded = 0;
  let advancesToday = 0;
  let totalOutstanding = 0;
  let totalDue = 0;
  let totalCredit = 0;
  for (const w of workers.filter((x) => x.active !== false)) {
    const todays = eff.filter((e) => e.workerId === w.id && e.date === today);
    const work = todays.filter((e) => e.type === 'work');
    if (!work.length) unrecorded++;
    else if (work.reduce((a, e) => a + e.unitsQ, 0) > 0) present++;
    else absent++;
    advancesToday += todays.filter((e) => e.type === 'advance').reduce((a, e) => a + e.amountPaise, 0);
    const closing = computeStatement(events, w.id).closing;
    totalOutstanding += closing;
    if (closing > 0) totalDue += closing;
    else if (closing < 0) totalCredit += -closing;
  }
  return { present, absent, unrecorded, advancesToday, totalOutstanding, totalDue, totalCredit };
}

/** Build a correction event (never mutates the original). replacement=null voids the original. */
export function makeCorrection({ event, replacement, reason = '', seq, now = new Date() }) {
  if (event.type === 'correction') throw new Error('Correct the original event, not a correction');
  return {
    id: uid('c'), seq, ts: now.toISOString(), date: event.date, workerId: event.workerId,
    type: 'correction', corrects: event.id, replacement, reason, source: { kind: 'manual' },
  };
}

/** After an overtime rate is set, price earlier unpriced overtime through correction events. */
export function repriceOvertime(events, workerId, otRatePaise, seqStart, now = new Date()) {
  const out = [];
  let s = seqStart;
  for (const e of effectiveEvents(events)) {
    if (e.workerId === workerId && e.type === 'overtime' && e.otRatePaise == null) {
      out.push(makeCorrection({ event: events.find((x) => x.id === e.id), replacement: { otRatePaise }, reason: 'overtime rate set', seq: s++, now }));
    }
  }
  return out;
}
