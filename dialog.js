// The conversation: one utterance in, one result out. Pure functions (no DOM, no storage).
// Nothing is committed until the owner confirms, and confirming is blocked while anything is uncertain.
import { tokenize } from './text.js';
import { LEX, FILLER } from './lexicon.js';
import { parseUtterance, entryHasData } from './parser.js';
import { effectiveEvents, computeStatement, rangeFor, addDays, uid } from './ledger.js';
import { readbackText, msg, speechName } from './phrases.js';
import { buildSlip } from './slip.js';

const typeOf = (w) => (LEX.get(w) || {}).type || null;

function onlyWords(words, allowed) {
  return words.length > 0
    && words.every((w) => allowed.includes(typeOf(w.v)) || FILLER.has(w.v))
    && words.some((w) => allowed.includes(typeOf(w.v)) && typeOf(w.v) !== 'not');
}

// ---------- draft construction & validation ----------

export function newDraft(parsed, ctx, text) {
  const d = {
    id: uid('d'),
    createdAt: new Date().toISOString(),
    sourceText: text,
    utterances: [text],
    unknownWords: [...new Set(parsed.unknownWords || [])],
    date: ctx.today,
    dateUncertain: false,
    entries: parsed.entries,
  };
  if (parsed.dateHint === 'yesterday') d.date = addDays(ctx.today, -1);
  else if (parsed.dateHint === 'ambiguous') d.dateUncertain = true;
  return revalidate(d, ctx);
}

const COMPUTED = new Set(['duplicate_day', 'ot_rate_missing']);

/** Recompute flags that depend on the ledger / worker settings. Mutates and returns d. */
export function revalidate(d, ctx) {
  const eff = effectiveEvents(ctx.events || []);
  for (const e of d.entries) {
    e.flags = e.flags.filter((f) => !COMPUTED.has(f.code));
    const w = ctx.workers.find((x) => x.id === e.workerId);
    e.existing = null;
    if (w && e.unitsQ !== null) {
      const dup = eff.filter((x) => x.workerId === w.id && x.type === 'work' && x.date === d.date);
      if (dup.length) {
        e.existing = dup.reduce((s, x) => s + x.unitsQ, 0);
        if (!e.onDuplicate) e.flags.push({ code: 'duplicate_day', severity: 'block' });
      }
    }
    if (w && e.otMinutes > 0 && w.otRatePaise == null) e.flags.push({ code: 'ot_rate_missing', severity: 'warn' });
  }
  return d;
}

export function blockers(d) {
  const out = [];
  if (d.dateUncertain) out.push({ entryKey: null, code: 'date_unclear' });
  for (const e of d.entries) for (const f of e.flags) if (f.severity === 'block') out.push({ entryKey: e.key, code: f.code, flag: f });
  if (!d.entries.length) out.push({ entryKey: null, code: 'empty' });
  return out;
}

function draftResult(draft, ctx) {
  const lang = ctx.lang || 'hi';
  const b = blockers(draft);
  return { kind: 'draft', draft, blockers: b, say: { text: readbackText(draft, ctx, lang, b), lang, kind: 'readback' } };
}

// ---------- draft edit operations (also used by on-screen buttons) ----------

const RESOLUTION_FLAGS = ['ambiguous_worker', 'fuzzy_worker', 'unknown_worker'];

function mergeInto(a, b) {
  if (b.unitsQ !== null) {
    if (a.unitsQ === null) { a.unitsQ = b.unitsQ; a.status = b.status; }
    else if (a.unitsQ !== b.unitsQ) a.flags.push({ code: 'conflict', severity: 'block' });
  }
  a.advance += b.advance; a.advanceRepayment += (b.advanceRepayment || 0); a.advanceRecovery += (b.advanceRecovery || 0); a.deduction += b.deduction; a.bonus += (b.bonus || 0); a.payout += b.payout; a.otMinutes += b.otMinutes;
  a.moneyUnknown.push(...b.moneyUnknown);
  for (const f of b.flags) if (!RESOLUTION_FLAGS.includes(f.code) && !a.flags.some((x) => x.code === f.code)) a.flags.push(f);
}

function resolveInto(d, entry, workerId) {
  entry.workerId = workerId; entry.key = `w:${workerId}`; entry.match = 'exact';
  entry.candidates = []; entry.suggestions = [];
  entry.flags = entry.flags.filter((f) => !RESOLUTION_FLAGS.includes(f.code));
  const existing = d.entries.find((e) => e !== entry && e.workerId === workerId);
  if (existing) { mergeInto(existing, entry); d.entries = d.entries.filter((e) => e !== entry); }
}

export function resolveEntryWorker(draft, key, workerId, ctx) {
  const d = structuredClone(draft);
  const e = d.entries.find((x) => x.key === key);
  if (e) resolveInto(d, e, workerId);
  return revalidate(d, ctx);
}

export function setMoneyKind(draft, key, idx, kind, ctx) {
  const d = structuredClone(draft);
  const e = d.entries.find((x) => x.key === key);
  if (e && e.moneyUnknown[idx] !== undefined) {
    const amt = e.moneyUnknown.splice(idx, 1)[0];
    if (kind === 'advance') e.advance += amt; else if (kind === 'advance_repayment') e.advanceRepayment += amt; else if (kind === 'advance_recovery') e.advanceRecovery += amt; else if (kind === 'bonus') e.bonus += amt; else if (kind === 'deduction') e.deduction += amt; else e.payout += amt;
    if (!e.moneyUnknown.length) e.flags = e.flags.filter((f) => f.code !== 'money_kind_unknown');
  }
  return revalidate(d, ctx);
}

export function setDuplicateChoice(draft, key, choice, ctx) {
  const d = structuredClone(draft);
  const e = d.entries.find((x) => x.key === key);
  if (e) e.onDuplicate = choice;
  return revalidate(d, ctx);
}

export function setDraftDate(draft, iso, ctx) {
  const d = structuredClone(draft);
  d.date = iso; d.dateUncertain = false;
  for (const e of d.entries) delete e.onDuplicate;
  return revalidate(d, ctx);
}

const UNIT_FLAGS = ['unit_assumed', 'present_assumed', 'absent_assumed', 'conflict', 'unclear_number', 'units_high'];

export function setEntryUnits(draft, key, unitsQ, ctx) {
  const d = structuredClone(draft);
  const e = d.entries.find((x) => x.key === key);
  if (e) {
    e.unitsQ = unitsQ; e.status = unitsQ > 0 ? 'present' : 'absent';
    e.flags = e.flags.filter((f) => !UNIT_FLAGS.includes(f.code) && f.code !== 'name_without_info');
    delete e.onDuplicate;
  }
  return revalidate(d, ctx);
}

export function removeEntry(draft, key, ctx) {
  const d = structuredClone(draft);
  d.entries = d.entries.filter((x) => x.key !== key);
  return revalidate(d, ctx);
}

function overrideEntry(t, c) {
  if (c.unitsQ !== null) {
    t.unitsQ = c.unitsQ; t.status = c.status;
    t.flags = t.flags.filter((f) => !UNIT_FLAGS.includes(f.code) && f.code !== 'name_without_info');
    delete t.onDuplicate;
  }
  if (c.advance) t.advance = c.advance;
  if (c.advanceRepayment) t.advanceRepayment = c.advanceRepayment;
  if (c.advanceRecovery) t.advanceRecovery = c.advanceRecovery;
  if (c.deduction) t.deduction = c.deduction;
  if (c.bonus) t.bonus = c.bonus;
  if (c.payout) t.payout = c.payout;
  if (c.otMinutes) t.otMinutes = c.otMinutes;
  if (c.moneyUnknown.length) {
    t.moneyUnknown = [...c.moneyUnknown];
    if (!t.flags.some((f) => f.code === 'money_kind_unknown')) t.flags.push({ code: 'money_kind_unknown', severity: 'block' });
  }
  for (const f of c.flags) {
    if (!RESOLUTION_FLAGS.includes(f.code) && f.code !== 'name_without_info' && !t.flags.some((x) => x.code === f.code)) t.flags.push(f);
  }
}

/** Apply a spoken correction such as "Nahi, Meena poori" to a pending draft. */
export function applyCorrection(draft, parsed, ctx) {
  const d = structuredClone(draft);
  let changed = false;
  const kws = new Set(parsed.kwSeen);
  const moneyKinds = ['advance', 'repay', 'recover', 'deduct', 'bonus', 'payout'].filter((k) => kws.has(k));
  if (parsed.dateHint === 'today') { d.date = ctx.today; d.dateUncertain = false; changed = true; }
  else if (parsed.dateHint === 'yesterday') { d.date = addDays(ctx.today, -1); d.dateUncertain = false; changed = true; }
  const findTarget = (c) => d.entries.find((e) => (c.workerId ? e.workerId === c.workerId : e.key === c.key || e.spoken === c.spoken));
  for (const c of parsed.entries) {
    const target = findTarget(c);
    if (kws.has('remove') && !entryHasData(c)) {
      if (target) { d.entries = d.entries.filter((x) => x !== target); changed = true; }
      continue;
    }
    if (entryHasData(c)) {
      if (c.fromAll) { if (!target) { d.entries.push(c); changed = true; } continue; }
      if (target) overrideEntry(target, c);
      else { c.flags.push({ code: 'added_by_correction', severity: 'warn' }); d.entries.push(c); }
      changed = true;
      continue;
    }
    // name only: it may resolve an unclear worker or a money kind
    if (c.workerId) {
      const unresolved = d.entries.filter((e) => !e.workerId);
      const needing = unresolved.find((e) => (e.candidates || []).includes(c.workerId)) || (unresolved.length === 1 ? unresolved[0] : null);
      if (needing) { resolveInto(d, needing, c.workerId); changed = true; continue; }
      const t = d.entries.find((e) => e.workerId === c.workerId);
      if (t && t.moneyUnknown.length && moneyKinds.length === 1) {
        const kind = { advance: 'advance', repay: 'advance_repayment', recover: 'advance_recovery', deduct: 'deduction', bonus: 'bonus', payout: 'payout' }[moneyKinds[0]];
        for (const amt of t.moneyUnknown) { if (kind === 'advance') t.advance += amt; else if (kind === 'advance_repayment') t.advanceRepayment += amt; else if (kind === 'advance_recovery') t.advanceRecovery += amt; else if (kind === 'bonus') t.bonus += amt; else if (kind === 'deduction') t.deduction += amt; else t.payout += amt; }
        t.moneyUnknown = []; t.flags = t.flags.filter((f) => f.code !== 'money_kind_unknown'); changed = true;
      }
    }
  }
  if (!changed && !parsed.entries.length && moneyKinds.length === 1) {
    const t = d.entries.find((e) => e.moneyUnknown.length);
    if (t) {
      const kind = { advance: 'advance', repay: 'advance_repayment', recover: 'advance_recovery', deduct: 'deduction', bonus: 'bonus', payout: 'payout' }[moneyKinds[0]];
      for (const amt of t.moneyUnknown) { if (kind === 'advance') t.advance += amt; else if (kind === 'advance_repayment') t.advanceRepayment += amt; else if (kind === 'advance_recovery') t.advanceRecovery += amt; else if (kind === 'bonus') t.bonus += amt; else if (kind === 'deduction') t.deduction += amt; else t.payout += amt; }
      t.moneyUnknown = []; t.flags = t.flags.filter((f) => f.code !== 'money_kind_unknown'); changed = true;
    }
  }
  if (changed) {
    d.utterances.push(parsed.raw);
    d.unknownWords = [...new Set([...(d.unknownWords || []), ...(parsed.unknownWords || [])])];
  }
  return { draft: revalidate(d, ctx), changed };
}

// ---------- queries ----------

function queryResult(parsed, ctx) {
  const lang = ctx.lang || 'hi';
  const first = parsed.entries[0];
  if (!first) return { kind: 'info', say: msg('query_no_name', lang) };
  if (!first.workerId) {
    const e = first;
    const text = e.match === 'ambiguous'
      ? (lang === 'en' ? `Several workers match "${e.spoken}". Say the full name.` : `"${e.spoken}" नाम के कई कामगार हैं। पूरा नाम बोलिए।`)
      : msg('worker_not_found', lang).text;
    return { kind: 'info', say: { text, lang, kind: 'info' } };
  }
  const worker = ctx.workers.find((w) => w.id === first.workerId);
  const range = parsed.rangeHint || (parsed.dateHint === 'today' ? 'today' : 'all');
  const st = computeStatement(ctx.events, worker.id, rangeFor(range, ctx.today));
  const send = parsed.kwSeen.includes('send');
  const slipLang = send ? (worker.lang || 'hi') : lang;
  const slip = buildSlip(worker, st, slipLang, { today: ctx.today });
  return {
    kind: send ? 'slip' : 'statement', workerId: worker.id, range, statement: st, slip,
    say: { text: slip.text, lang: slipLang, kind: 'statement' },
  };
}

// ---------- main entry point ----------

/**
 * @param {string} text what the owner said or dictated
 * @param {{workers:Array, events:Array, draft:object|null, today:string, lang:'hi'|'en'}} ctx
 */
export function handleUtterance(text, ctx) {
  const lang = ctx.lang || 'hi';
  const all = tokenize(text);
  const words = all.filter((t) => t.kind === 'w');
  if (!all.some((t) => t.kind === 'w' || t.kind === 'n')) return { kind: 'empty', say: msg('noisy', lang) };

  if (ctx.draft) {
    if (onlyWords(words, ['yes'])) return { kind: 'confirm', draft: ctx.draft, blockers: blockers(ctx.draft) };
    if (onlyWords(words, ['cancel', 'not'])) return { kind: 'cancel', say: msg('cancelled', lang) };
    if (words.length && all.every((t) => t.kind !== 'n') && words.every((w) => typeOf(w.v) === 'not' || FILLER.has(w.v))) {
      return { kind: 'ask_correction', draft: ctx.draft, say: msg('what_change', lang) };
    }
  }

  const parsed = parseUtterance(text, { workers: ctx.workers });
  const asks = parsed.kwSeen.some((k) => ['send', 'hisaab', 'ask'].includes(k));
  if (!parsed.hasData && asks) return queryResult(parsed, ctx);

  if (ctx.draft) {
    const { draft, changed } = applyCorrection(ctx.draft, parsed, ctx);
    if (!changed) return { kind: 'info', say: msg('correction_not_understood', lang) };
    return draftResult(draft, ctx);
  }

  if (!parsed.entries.length) return { kind: 'info', say: msg('not_understood', lang) };
  return draftResult(newDraft(parsed, ctx, text), ctx);
}

/** Result of asking to confirm: either blocked (with the question to ask) or ready to commit. */
export function confirmCheck(draft, ctx) {
  const b = blockers(draft);
  const onlyDup = b.length > 0 && b.every((x) => x.code === 'duplicate_day');
  return { ok: b.length === 0, onlyDuplicates: onlyDup, blockers: b };
}

/** Replace every pending duplicate-day (used when the owner says "haan" after the replace question). */
export function acceptDuplicateReplacement(draft, ctx) {
  const d = structuredClone(draft);
  for (const e of d.entries) if (e.flags.some((f) => f.code === 'duplicate_day')) e.onDuplicate = 'replace';
  return revalidate(d, ctx);
}

// ---------- commit ----------

/**
 * Turn a confirmed draft into ledger events. Idempotent: a draft that was already committed returns no events.
 * Replacing an existing day creates correction events; nothing is overwritten.
 */
export function commitDraft(draft, { workers, events, now = new Date(), seq }) {
  if (events.some((e) => e.source && e.source.draftId === draft.id)) return { duplicate: true, events: [], nextSeq: seq };
  if (blockers(draft).length) throw new Error('Draft still has unresolved items');
  const byId = new Map(workers.map((w) => [w.id, w]));
  const eff = effectiveEvents(events);
  const ts = now.toISOString();
  const out = [];
  let s = seq;
  const src = { kind: 'voice', draftId: draft.id, text: draft.sourceText };
  const base = (w, type, extra) => ({ id: uid('e'), seq: s++, ts, date: draft.date, workerId: w.id, type, source: src, ...extra });
  for (const en of draft.entries) {
    const w = byId.get(en.workerId);
    if (!w) throw new Error(`Unknown worker for entry ${en.key}`);
    if (en.unitsQ !== null && en.onDuplicate !== 'skip') {
      const dup = eff.filter((e) => e.workerId === w.id && e.type === 'work' && e.date === draft.date);
      if (dup.length) {
        dup.forEach((old, i) => out.push({
          id: uid('c'), seq: s++, ts, date: draft.date, workerId: w.id, type: 'correction', corrects: old.id,
          replacement: i === 0 ? { unitsQ: en.unitsQ, ratePaise: w.dayRatePaise } : null,
          reason: 'replaced by voice entry', source: src,
        }));
      } else out.push(base(w, 'work', { unitsQ: en.unitsQ, ratePaise: w.dayRatePaise }));
    }
    if (en.advance > 0) out.push(base(w, 'advance', { amountPaise: en.advance }));
    if (en.advanceRepayment > 0) out.push(base(w, 'advance_repayment', { amountPaise: en.advanceRepayment }));
    if (en.advanceRecovery > 0) out.push(base(w, 'advance_recovery', { amountPaise: en.advanceRecovery }));
    if (en.bonus > 0) out.push(base(w, 'bonus', { amountPaise: en.bonus }));
    if (en.deduction > 0) out.push(base(w, 'deduction', { amountPaise: en.deduction }));
    if (en.payout > 0) out.push(base(w, 'payout', { amountPaise: en.payout }));
    if (en.otMinutes > 0) out.push(base(w, 'overtime', { otMinutes: en.otMinutes, otRatePaise: w.otRatePaise ?? null }));
  }
  return { duplicate: false, events: out, nextSeq: s };
}

export { speechName };
