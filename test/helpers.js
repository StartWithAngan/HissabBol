import { makeSeed } from '../seed.js';
import { handleUtterance, commitDraft } from '../dialog.js';
export const TODAY = '2026-11-28';
export function fresh() {
  const s = makeSeed(TODAY, new Date('2026-11-28T06:00:00Z'));
  return { workers: s.workers, events: s.events, seq: s.nextSeq };
}
export const ctxOf = (st, draft = null, lang = 'hi') => ({ workers: st.workers, events: st.events, draft, today: TODAY, lang });
export function say(st, text, draft = null) { return handleUtterance(text, ctxOf(st, draft)); }
export function commit(st, draft) {
  const r = commitDraft(draft, { workers: st.workers, events: st.events, now: new Date('2026-11-28T07:00:00Z'), seq: st.seq });
  st.events = st.events.concat(r.events); st.seq = r.nextSeq; return r;
}
export const W = (st, id) => st.workers.find((w) => w.id === id);
