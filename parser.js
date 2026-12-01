// Deterministic parser: one spoken sentence -> structured draft entries.
// No AI is involved. Anything uncertain becomes a flag that the owner must resolve.
import { tokenize } from './text.js';
import { LEX } from './lexicon.js';
import { buildIndex, findNameAt, suggestNames } from './names.js';

const MONEY_KW = new Set(['advance', 'deduct', 'payout', 'bonus', 'repay', 'recover', 'give']);
const RECORDED_KW = new Set(['advance', 'deduct', 'payout', 'bonus', 'repay', 'recover', 'give', 'ot', 'yes', 'cancel', 'remove', 'ask', 'hisaab', 'send', 'not']);
const DAYLIKE_MAX = 10; // plain numbers below this (and no sau/hazaar/rupaye) are treated as days, not money

/** Read one quantity phrase such as "saadhe teen sau", "do hazaar paanch sau", "dedh", "500". */
function readQty(toks, i) {
  let total = 0;
  let chunk = 0;
  let hasMult = false;
  let fracWord = false;
  let hadDigits = false;
  let last = 'start';
  let pendingMod = null;
  let j = i;
  let consumed = 0;
  const resolveMod = () => {
    if (!pendingMod) return;
    chunk += pendingMod === 'sava' ? 1.25 : pendingMod === 'paune' ? 0.75 : 0;
    pendingMod = null;
    fracWord = true;
  };
  for (; j < toks.length; j++) {
    const t = toks[j];
    let kind;
    let value;
    if (t.type === 'n') { kind = 'num'; value = parseFloat(t.v); }
    else if (t.type === 'w' && t.lex && (t.lex.type === 'num' || t.lex.type === 'mod' || t.lex.type === 'mult')) { kind = t.lex.type; value = t.lex.value; }
    else break;
    if (kind === 'num') {
      if (last === 'num') break; // two plain numbers in a row are separate quantities
      if (t.type === 'n') hadDigits = true;
      if (t.type === 'w' && !Number.isInteger(value)) fracWord = true;
      let v = value;
      if (pendingMod) {
        v += pendingMod === 'saadhe' ? 0.5 : pendingMod === 'sava' ? 0.25 : -0.25;
        pendingMod = null;
        fracWord = true;
      }
      chunk += v;
      last = 'num';
    } else if (kind === 'mod') {
      if (last === 'num' || last === 'mod') break;
      pendingMod = value;
      last = 'mod';
    } else {
      if (last === 'mult') break;
      if (pendingMod === 'saadhe') break;
      resolveMod();
      const base = chunk || 1;
      if (value === 1000) { total += base * 1000; chunk = 0; } else { chunk = base * 100; }
      hasMult = true;
      last = 'mult';
    }
    consumed++;
  }
  if (pendingMod === 'saadhe') { j--; consumed--; pendingMod = null; }
  else resolveMod();
  if (consumed <= 0) return null;
  return { value: total + chunk, hasMult, fracWord, hadDigits, end: j - 1 };
}

/** Nearest non-filler stream element in a direction. */
function peek(S, p, dir) {
  let k = p + dir;
  while (k >= 0 && k < S.length && S[k].type === 'stop') k += dir;
  return k >= 0 && k < S.length ? { el: S[k], idx: k } : null;
}

function daysItem(q, assumed) {
  const quarters = q.value * 4;
  if (!Number.isFinite(quarters) || Math.abs(quarters - Math.round(quarters)) > 1e-9 || q.value < 0) return { kind: 'unclear', value: q.value };
  return { kind: 'days', unitsQ: Math.round(quarters), assumed };
}

/** Decide what a quantity means from its neighbours. Neighbours that are consumed become 'stop'. */
function classifyQty(S, p) {
  const q = S[p];
  const eat = (n) => { S[n.idx] = { type: 'stop' }; };
  let nx = peek(S, p, 1);
  let pv = peek(S, p, -1);
  if (nx && nx.el.type === 'dayunit') { eat(nx); return daysItem(q, false); }
  if (nx && nx.el.type === 'hourunit') {
    eat(nx);
    const o = peek(S, p, 1);
    const ob = peek(S, p, -1);
    const otKw = [o, ob].find((n) => n && n.el.type === 'ot');
    if (otKw) eat(otKw);
    return { kind: 'hours', hours: q.value, assumed: !otKw };
  }
  let hasMoneyUnit = false;
  if (nx && nx.el.type === 'moneyunit') { hasMoneyUnit = true; eat(nx); nx = peek(S, p, 1); }
  else if (pv && pv.el.type === 'moneyunit') { hasMoneyUnit = true; eat(pv); pv = peek(S, p, -1); }
  const otKw = [pv, nx].find((n) => n && n.el.type === 'ot');
  if (otKw && !hasMoneyUnit) { eat(otKw); return { kind: 'hours', hours: q.value, assumed: false }; }
  const moneyLike = hasMoneyUnit || q.hasMult || q.value >= DAYLIKE_MAX;
  const kwN = [pv, nx].find((n) => n && MONEY_KW.has(n.el.type)); // keyword before the number wins: "advance 500"
  if (moneyLike) {
    const paise = Math.round(q.value * 100);
    if (kwN) {
      eat(kwN);
      const trailingAfterKeyword = peek(S, kwN.idx, 1);
      const explicitRecovery = kwN.el.type === 'advance' && (
        trailingAfterKeyword?.el.type === 'recover' || nx?.el.type === 'recover'
      );
      if (explicitRecovery) {
        if (trailingAfterKeyword?.el.type === 'recover') eat(trailingAfterKeyword);
        else if (nx?.el.type === 'recover') eat(nx);
        return { kind: 'money', moneyKind: 'advance_recovery', paise };
      }
      const map = { advance: 'advance', deduct: 'deduct', payout: 'payout', bonus: 'bonus', repay: 'advance_repayment', recover: 'advance_recovery', give: 'unknown' };
      return { kind: 'money', moneyKind: map[kwN.el.type], paise };
    }
    return { kind: 'money', moneyKind: 'unknown', paise };
  }
  // small plain number: only days make sense
  if (q.fracWord) return daysItem(q, false);
  if (q.value <= 3 && Math.abs(q.value * 4 - Math.round(q.value * 4)) < 1e-9) return daysItem(q, true);
  return { kind: 'unclear', value: q.value };
}

function addFlag(e, code, severity = 'warn', extra = {}) {
  if (!e.flags.some((f) => f.code === code)) e.flags.push({ code, severity, ...extra });
}
function removeFlag(e, code) {
  e.flags = e.flags.filter((f) => f.code !== code);
}

export function newEntry(key, spoken, hit, index) {
  const e = {
    key, workerId: null, spoken, match: 'none', candidates: [], suggestions: [],
    status: null, unitsQ: null, advance: 0, advanceRepayment: 0, advanceRecovery: 0, deduction: 0, bonus: 0, payout: 0, otMinutes: 0, moneyUnknown: [], flags: [],
  };
  if (hit && (hit.status === 'exact' || hit.status === 'phonetic')) {
    e.workerId = hit.workerIds[0]; e.match = hit.status;
  } else if (hit && hit.status === 'ambiguous') {
    e.match = 'ambiguous'; e.candidates = hit.workerIds; addFlag(e, 'ambiguous_worker', 'block');
  } else if (hit && hit.status === 'fuzzy') {
    e.match = 'fuzzy'; e.candidates = hit.workerIds; addFlag(e, 'fuzzy_worker', 'block');
  } else {
    e.suggestions = index ? suggestNames(spoken, index) : [];
    addFlag(e, 'unknown_worker', 'block');
  }
  return e;
}

function applyItem(e, it, carried) {
  switch (it.kind) {
    case 'days':
      if (e._presentAssumed) { e.unitsQ = null; e._presentAssumed = false; removeFlag(e, 'present_assumed'); }
      if (e.unitsQ !== null && e.unitsQ !== it.unitsQ) addFlag(e, 'conflict', 'block');
      else { e.unitsQ = it.unitsQ; e.status = it.unitsQ > 0 ? 'present' : 'absent'; }
      if (it.assumed) addFlag(e, 'unit_assumed');
      break;
    case 'absent':
      if (e.unitsQ > 0 && !e._presentAssumed) addFlag(e, 'conflict', 'block');
      else { e.unitsQ = 0; e.status = 'absent'; e._presentAssumed = false; removeFlag(e, 'present_assumed'); }
      if (it.assumed) addFlag(e, 'absent_assumed');
      break;
    case 'present':
      if (e.unitsQ === null) { e.unitsQ = 4; e.status = 'present'; e._presentAssumed = true; addFlag(e, 'present_assumed'); }
      break;
    case 'money':
      if (it.moneyKind === 'advance') e.advance += it.paise;
      else if (it.moneyKind === 'advance_repayment') e.advanceRepayment += it.paise;
      else if (it.moneyKind === 'advance_recovery') e.advanceRecovery += it.paise;
      else if (it.moneyKind === 'deduct') e.deduction += it.paise;
      else if (it.moneyKind === 'bonus') e.bonus += it.paise;
      else if (it.moneyKind === 'payout') e.payout += it.paise;
      else { e.moneyUnknown.push(it.paise); addFlag(e, 'money_kind_unknown', 'block'); }
      break;
    case 'hours':
      e.otMinutes += Math.round(it.hours * 60);
      if (it.assumed) addFlag(e, 'ot_assumed');
      break;
    case 'unclear':
      addFlag(e, 'unclear_number', 'block', { value: it.value });
      break;
    default:
      break;
  }
  if (carried) addFlag(e, 'info_carried');
}

export function entryHasData(e) {
  return e.unitsQ !== null || e.advance > 0 || e.advanceRepayment > 0 || e.advanceRecovery > 0 || e.deduction > 0 || e.bonus > 0 || e.payout > 0 || e.otMinutes > 0 || e.moneyUnknown.length > 0;
}

/**
 * Parse an utterance.
 * @param {string} text
 * @param {{workers: Array}} ctx
 */
export function parseUtterance(text, { workers = [] } = {}) {
  const index = buildIndex(workers);
  const raw = tokenize(text);

  // pass 1: find worker names (a lexicon word only counts as a name on an exact alias match)
  const toks = [];
  for (let i = 0; i < raw.length;) {
    const t = raw[i];
    if (t.kind !== 'w') { toks.push(t.kind === 'n' ? { type: 'n', v: t.v } : { type: 'sep' }); i++; continue; }
    const lex = LEX.get(t.v) || null;
    const next = raw[i + 1] && raw[i + 1].kind === 'w' ? raw[i + 1].v : '';
    const hit = findNameAt([t.v, next], index);
    if (hit && (!lex || hit.level === 3)) {
      toks.push({ type: 'name', hit, spoken: raw.slice(i, i + hit.len).map((x) => x.v).join(' ') });
      i += hit.len;
    } else { toks.push({ type: 'w', v: t.v, lex }); i++; }
  }

  // pass 2: typed stream with grouped quantities
  const S = [];
  for (let i = 0; i < toks.length;) {
    const t = toks[i];
    if (t.type === 'name' || t.type === 'sep') { S.push(t); i++; continue; }
    const lt = t.type === 'w' && t.lex ? t.lex.type : null;
    if (t.type === 'n' || lt === 'num' || lt === 'mod' || lt === 'mult') {
      const q = readQty(toks, i);
      if (q) { S.push({ type: 'qty', ...q }); i = q.end + 1; continue; }
    }
    if (t.type === 'w' && t.lex) S.push({ type: t.lex.type, value: t.lex.value, word: t.v });
    else if (t.type === 'w') S.push({ type: 'unk', word: t.v });
    else S.push({ type: 'stop' });
    i++;
  }

  // pass 3a: classify quantities
  for (let p = 0; p < S.length; p++) {
    if (S[p].type === 'qty') S[p] = { type: 'item', item: classifyQty(S, p) };
  }

  // pass 3b: remaining keywords
  const kwSeen = new Set();
  let dateHint = null;
  let rangeHint = null;
  for (let p = 0; p < S.length; p++) {
    const el = S[p];
    switch (el.type) {
      case 'dayword': S[p] = { type: 'item', item: { kind: 'days', unitsQ: Math.round(el.value * 4) } }; break;
      case 'absent': S[p] = { type: 'item', item: { kind: 'absent' } }; break;
      case 'not': {
        kwSeen.add('not');
        const nxt = peek(S, p, 1);
        const prv = peek(S, p, -1);
        if (nxt && nxt.el.type === 'came') { S[nxt.idx] = { type: 'stop' }; S[p] = { type: 'item', item: { kind: 'absent' } }; }
        else if (prv && (prv.el.type === 'name' || prv.el.type === 'unk') && (!nxt || nxt.el.type === 'sep')) S[p] = { type: 'item', item: { kind: 'absent', assumed: true } };
        else S[p] = { type: 'stop' };
        break;
      }
      case 'came': S[p] = { type: 'item', item: { kind: 'present' } }; break;
      case 'all': {
        const nxt = peek(S, p, 1);
        let unitsQ = null;
        if (nxt && nxt.el.type === 'dayword') unitsQ = Math.round(nxt.el.value * 4);
        else if (nxt && nxt.el.type === 'came') unitsQ = 4;
        else if (nxt && nxt.el.type === 'item' && nxt.el.item.kind === 'days') unitsQ = nxt.el.item.unitsQ;
        if (unitsQ !== null) { S[nxt.idx] = { type: 'stop' }; S[p] = { type: 'all', unitsQ }; } else S[p] = { type: 'stop' };
        break;
      }
      case 'today': dateHint = dateHint || 'today'; S[p] = { type: 'stop' }; break;
      case 'yesterday': dateHint = 'yesterday'; S[p] = { type: 'stop' }; break;
      case 'beete': {
        const nxt = peek(S, p, 1);
        if (nxt && nxt.el.type === 'kal') { dateHint = 'yesterday'; S[nxt.idx] = { type: 'stop' }; }
        S[p] = { type: 'stop' };
        break;
      }
      case 'kal': dateHint = dateHint === 'yesterday' ? 'yesterday' : 'ambiguous'; S[p] = { type: 'stop' }; break;
      case 'parso': dateHint = dateHint || 'ambiguous'; S[p] = { type: 'stop' }; break;
      case 'week': rangeHint = 'week'; S[p] = { type: 'stop' }; break;
      case 'month': rangeHint = 'month'; S[p] = { type: 'stop' }; break;
      case 'name': case 'sep': case 'item': case 'unk': case 'stop': case 'qty': break;
      default:
        if (RECORDED_KW.has(el.type)) kwSeen.add(el.type);
        S[p] = { type: 'stop' };
    }
  }

  // pass 4: bind items to names
  const entries = [];
  const byKey = new Map();
  const unknownWords = [];
  let allUnits = null;
  const entryFor = (spoken, hit) => {
    const key = hit && (hit.status === 'exact' || hit.status === 'phonetic')
      ? `w:${hit.workerIds[0]}`
      : `x:${hit ? hit.status : 'none'}:${spoken}`;
    let e = byKey.get(key);
    if (!e) { e = newEntry(key, spoken, hit, index); byKey.set(key, e); entries.push(e); }
    return e;
  };
  let group = [];
  let last = [];
  let afterInfo = false;
  let sepSince = false;
  const pending = [];
  const startName = (e) => {
    if (afterInfo) { group = []; afterInfo = false; }
    if (!group.includes(e)) group.push(e);
    if (pending.length) {
      for (const it of pending) applyItem(e, it, false), addFlag(e, 'info_carried');
      pending.length = 0;
      last = group; group = []; afterInfo = true; sepSince = false;
    }
  };
  for (let p = 0; p < S.length; p++) {
    const el = S[p];
    if (el.type === 'name') startName(entryFor(el.spoken, el.hit));
    else if (el.type === 'unk') {
      const nxt = peek(S, p, 1);
      if (nxt && nxt.el.type === 'item' && nxt.el.item.kind !== 'all' && el.word.length >= 2) startName(entryFor(el.word, null));
      else unknownWords.push(el.word);
    } else if (el.type === 'sep') sepSince = true;
    else if (el.type === 'all') allUnits = el.unitsQ;
    else if (el.type === 'item') {
      const it = el.item;
      let target = group;
      let carried = false;
      if (!target.length) { target = last; carried = target.length > 0 && sepSince; }
      if (!target.length) { pending.push(it); continue; }
      for (const e of target) applyItem(e, it, carried);
      if (group.length) { last = group; group = []; }
      afterInfo = true;
      sepSince = false;
    }
  }

  for (const e of entries) {
    delete e._presentAssumed;
    if (!entryHasData(e) && !e.flags.some((f) => f.code === 'unclear_number')) addFlag(e, 'name_without_info', 'block');
    if (e.unitsQ !== null && e.unitsQ > 8) addFlag(e, 'units_high');
    if ([e.advance, e.advanceRepayment, e.advanceRecovery, e.deduction, e.bonus, e.payout, ...e.moneyUnknown].some((x) => x >= 1000000)) addFlag(e, 'amount_large');
  }
  if (allUnits !== null) {
    for (const w of workers) {
      if (w.active === false || byKey.has(`w:${w.id}`)) continue;
      const e = newEntry(`w:${w.id}`, w.name, { status: 'exact', workerIds: [w.id] }, index);
      e.unitsQ = allUnits; e.status = allUnits > 0 ? 'present' : 'absent'; e.fromAll = true;
      addFlag(e, 'from_all');
      entries.push(e);
    }
  }
  return {
    raw: text,
    entries,
    unknownWords,
    kwSeen: [...kwSeen],
    dateHint,
    rangeHint,
    allUnits,
    hasData: entries.some(entryHasData),
  };
}
