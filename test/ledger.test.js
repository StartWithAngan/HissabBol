import test from 'node:test';
import assert from 'node:assert/strict';
import { computeStatement, makeCorrection, effectiveEvents, rangeFor, addDays, divRound } from '../ledger.js';
import { fresh, TODAY } from './helpers.js';

test('money maths is integer paise', () => {
  assert.equal(divRound(6 * 70000, 4), 105000);
  assert.equal(divRound(1 * 65000, 4), 16250);
  assert.equal(divRound(1 * 50001, 4), 12500); // half-up
});
test('Sunil seed statement', () => {
  const st = fresh();
  const s = computeStatement(st.events, 'w_sunil', {});
  assert.equal(s.period.unitsQ, 20);
  assert.equal(s.period.earned, 325000);
  assert.equal(s.period.payments, 100000);
  assert.equal(s.closing, 225000);
});
test('Raju: earned + overtime - advance - payment', () => {
  const st = fresh();
  const s = computeStatement(st.events, 'w_raju', {});
  // 26 quarter-days * 700/4 = 4550; OT 2h*100 = 200; adv 300; paid 2000
  assert.equal(s.period.earned, 455000);
  assert.equal(s.period.overtime, 20000);
  assert.equal(s.closing, 455000 + 20000 - 30000 - 200000);
});
test('unpriced overtime is never invented', () => {
  const st = fresh();
  st.events.push({ id: 'ot1', seq: 900, ts: 'x', date: TODAY, workerId: 'w_meena', type: 'overtime', otMinutes: 60, otRatePaise: null });
  const s = computeStatement(st.events, 'w_meena', {});
  assert.equal(s.period.overtime, 0);
  assert.equal(s.period.unpricedOtMinutes, 60);
});
test('correction replaces, original untouched; void removes', () => {
  const st = fresh();
  const target = st.events.find((e) => e.workerId === 'w_meena' && e.type === 'work' && e.unitsQ === 2);
  const before = computeStatement(st.events, 'w_meena', {}).closing;
  const c = makeCorrection({ event: target, replacement: { unitsQ: 4, ratePaise: target.ratePaise }, reason: 'was full day', seq: 999 });
  const ev = st.events.concat([c]);
  assert.equal(st.events.find((e) => e.id === target.id).unitsQ, 2);
  assert.equal(computeStatement(ev, 'w_meena', {}).closing, before + 30000);
  const v = makeCorrection({ event: target, replacement: null, reason: 'wrong', seq: 1000 });
  const ev2 = ev.concat([v]);
  assert.ok(!effectiveEvents(ev2).some((e) => e.id === target.id));
});
test('date ranges with opening balance', () => {
  const st = fresh();
  const r = rangeFor('today', TODAY);
  const s = computeStatement(st.events, 'w_sunil', r);
  const all = computeStatement(st.events, 'w_sunil', {});
  assert.equal(s.opening + s.period.net, s.closing);
  assert.equal(s.closing, all.closing);
  assert.equal(addDays('2026-12-01', -1), '2026-11-30');
  assert.deepEqual(rangeFor('month', '2026-11-28'), { from: '2026-11-01', to: '2026-11-28' });
});

test('bonuses and advance repayments increase the worker balance', () => {
  const st = fresh();
  st.events.push(
    { id: 'bonus-1', seq: 901, ts: 'x', date: TODAY, workerId: 'w_raju', type: 'bonus', amountPaise: 50000 },
    { id: 'repay-1', seq: 902, ts: 'x', date: TODAY, workerId: 'w_raju', type: 'advance_repayment', amountPaise: 25000 },
  );
  const summary = computeStatement(st.events, 'w_raju');
  assert.equal(summary.period.bonuses, 50000);
  assert.equal(summary.period.advanceRepayments, 25000);
  assert.equal(summary.closing, summary.period.earned + summary.period.overtime + 50000 + 25000 - summary.period.advances - summary.period.deductions - summary.period.payments);
});


test('advance recovery reclassifies wage payable and advance debt without changing net', () => {
  const events = [
    { id: 'work-recovery', seq: 1, ts: 'x', date: TODAY, workerId: 'w_raju', type: 'work', unitsQ: 4, ratePaise: 100000 },
    { id: 'advance-recovery', seq: 2, ts: 'x', date: TODAY, workerId: 'w_raju', type: 'advance', amountPaise: 50000 },
    { id: 'recovery-from-wages', seq: 3, ts: 'x', date: TODAY, workerId: 'w_raju', type: 'advance_recovery', amountPaise: 20000 },
  ];
  const s = computeStatement(events, 'w_raju');
  assert.equal(s.period.earned, 100000);
  assert.equal(s.period.advances, 50000);
  assert.equal(s.period.advanceRecoveries, 20000);
  assert.equal(s.period.wagesPayable, 80000);
  assert.equal(s.period.outstandingAdvance, 30000);
  assert.equal(s.closing, 50000);
  assert.equal(s.lines.at(-1).delta, 0);
});
