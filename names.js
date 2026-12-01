// Conservative worker-name matching: exact, phonetic, then (only for longer names) fuzzy.
import { tokenize, phoneticKey, levenshtein } from './text.js';

/** Build a searchable index from the worker list. Inactive workers are ignored. */
export function buildIndex(workers) {
  const entries = [];
  for (const w of workers) {
    if (w.active === false) continue;
    const forms = [w.name, w.nameHi, ...(w.aliases || [])].filter(Boolean);
    for (const f of forms) {
      const toks = tokenize(f).filter((t) => t.kind === 'w').map((t) => t.v);
      if (!toks.length) continue;
      if (toks.length > 1) {
        entries.push({
          workerId: w.id, norm: toks.join(' '), key: toks.map(phoneticKey).join(' '), words: toks.length,
        });
      }
      for (const t of toks) {
        if (t.length >= 2 || toks.length === 1) entries.push({ workerId: w.id, norm: t, key: phoneticKey(t), words: 1 });
      }
    }
  }
  return { entries };
}

/**
 * Look for a worker at the start of `norms` ([word, nextWord?]).
 * Returns null, or { len, level (3 exact, 2 phonetic, 1 fuzzy), status, workerIds }.
 * status is 'ambiguous' when several different workers match equally well.
 */
export function findNameAt(norms, index) {
  const [a, b] = norms;
  if (!a) return null;
  if (b) {
    const big = `${a} ${b}`;
    const bigKey = `${phoneticKey(a)} ${phoneticKey(b)}`;
    const hits = new Map();
    for (const e of index.entries) {
      if (e.words < 2) continue;
      if (e.norm === big) hits.set(e.workerId, 3);
      else if (e.key === bigKey) hits.set(e.workerId, Math.max(hits.get(e.workerId) || 0, 2));
    }
    if (hits.size) {
      const L = Math.max(...hits.values());
      const ids = [...hits].filter(([, l]) => l === L).map(([id]) => id);
      return { len: 2, level: L, status: ids.length > 1 ? 'ambiguous' : L === 3 ? 'exact' : 'phonetic', workerIds: ids };
    }
  }
  const k = phoneticKey(a);
  const best = new Map();
  for (const e of index.entries) {
    if (e.words !== 1) continue;
    let lvl = 0;
    if (e.norm === a) lvl = 3;
    else if (k && e.key === k) lvl = 2;
    else if (k.length >= 4 && e.key.length >= 4 && levenshtein(k, e.key) <= (k.length >= 7 ? 2 : 1)) lvl = 1;
    if (lvl) best.set(e.workerId, Math.max(best.get(e.workerId) || 0, lvl));
  }
  if (!best.size) return null;
  const L = Math.max(...best.values());
  const ids = [...best].filter(([, l]) => l === L).map(([id]) => id);
  return { len: 1, level: L, status: ids.length > 1 ? 'ambiguous' : L === 3 ? 'exact' : L === 2 ? 'phonetic' : 'fuzzy', workerIds: ids };
}

/** Closest workers to an unknown spoken name (for "did you mean ...?"). */
export function suggestNames(word, index, n = 3) {
  const k = phoneticKey(word);
  if (!k) return [];
  const score = new Map();
  for (const e of index.entries) {
    if (e.words !== 1) continue;
    const d = levenshtein(k, e.key);
    const close = d <= 2 || (k.length >= 3 && (e.key.startsWith(k) || k.startsWith(e.key)));
    if (close) score.set(e.workerId, Math.min(score.get(e.workerId) ?? 99, d));
  }
  return [...score].sort((x, y) => x[1] - y[1]).slice(0, n).map(([id]) => id);
}
