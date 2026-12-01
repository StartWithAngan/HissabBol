import test from 'node:test';
import assert from 'node:assert/strict';
import { computeStatement, effectiveEvents } from '../ledger.js';
import { confirmCheck, acceptDuplicateReplacement, commitDraft, setMoneyKind, resolveEntryWorker, blockers } from '../dialog.js';
import { fresh, say, commit, ctxOf, TODAY } from './helpers.js';

const MAIN = 'Aaj Raju dedh dihadi, Meena aadhi, Sunil poora, Sunil ko paanch sau advance, Kallu nahi aaya.';

test('draft is produced, spoken back, and nothing is saved before confirm', () => {
  const st = fresh(); const n = st.events.length;
  const r = say(st, MAIN);
  assert.equal(r.kind, 'draft');
  assert.ok(r.say && r.say.text.length > 20);
  assert.equal(st.events.length, n);
});
test('draft with a day already recorded blocks until replacement is chosen', () => {
  const st = fresh();
  let r = say(st, MAIN); commit(st, r.draft);
  r = say(st, 'Raju poora');
  assert.equal(r.kind, 'draft');
  const c = confirmCheck(r.draft, ctxOf(st));
  assert.equal(c.ok, false); assert.equal(c.onlyDuplicates, true);
});
test('full flow: speak -> correct by voice -> confirm -> Sunil statement', () => {
  const st = fresh();
  let r = say(st, MAIN);
  r = say(st, 'Nahi, Meena poori', r.draft);
  assert.equal(r.kind, 'draft');
  assert.equal(r.draft.entries.find((e) => e.workerId === 'w_meena').unitsQ, 4);
  assert.equal(confirmCheck(r.draft, ctxOf(st)).ok, true);
  const res = commit(st, r.draft);
  assert.equal(res.duplicate, false);
  const s = computeStatement(st.events, 'w_sunil', {});
  assert.equal(s.period.unitsQ, 24);            // 6 days
  assert.equal(s.period.earned, 390000);
  assert.equal(s.period.advances, 50000);
  assert.equal(s.period.payments, 100000);
  assert.equal(s.closing, 240000);
  const m = computeStatement(st.events, 'w_meena', {});
  assert.equal(m.period.unitsQ, 22 + 4); // 5.5 seeded days + a full day after the voice correction
});
test('Sunil ka hisaab returns statement and slip, saves nothing', () => {
  const st = fresh(); const n = st.events.length;
  const r = say(st, 'Sunil ka hisaab batao');
  assert.equal(r.kind, 'statement');
  assert.equal(r.statement.closing, 225000);
  assert.ok(r.slip.waText.length > 0);
  assert.equal(st.events.length, n);
});
test('commit is idempotent (double tap does not double count)', () => {
  const st = fresh();
  const r = say(st, 'Raju poora, Sunil ko do sau advance');
  commit(st, r.draft);
  const n = st.events.length;
  const again = commitDraft(r.draft, { workers: st.workers, events: st.events, seq: st.seq });
  assert.equal(again.duplicate, true); assert.equal(again.events.length, 0);
  assert.equal(st.events.length, n);
});
test('replacing an existing day uses corrections, not overwrite', () => {
  const st = fresh();
  let r = say(st, 'Raju poora'); commit(st, r.draft);
  const before = st.events.length;
  r = say(st, 'Raju aadha');
  const d = acceptDuplicateReplacement(r.draft, ctxOf(st));
  assert.equal(confirmCheck(d, ctxOf(st)).ok, true);
  commit(st, d);
  assert.ok(st.events.length > before);
  const today = effectiveEvents(st.events).filter((e) => e.workerId === 'w_raju' && e.type === 'work' && e.date === TODAY);
  assert.equal(today.length, 1); assert.equal(today[0].unitsQ, 2);
  assert.ok(st.events.some((e) => e.type === 'correction'));
});
test('unknown worker blocks confirmation; resolving to a worker clears it', () => {
  const st = fresh();
  const r = say(st, 'Rahul poora');
  assert.equal(confirmCheck(r.draft, ctxOf(st)).ok, false);
  const d = resolveEntryWorker(r.draft, r.draft.entries[0].key, 'w_kallu', ctxOf(st));
  assert.equal(confirmCheck(d, ctxOf(st)).ok, true);
});
test('unlabelled money must be labelled before confirm', () => {
  const st = fresh();
  const r = say(st, 'Raju ko paanch sau diye');
  assert.equal(confirmCheck(r.draft, ctxOf(st)).ok, false);
  const e = r.draft.entries[0];
  const d = setMoneyKind(r.draft, e.key, 0, 'advance', ctxOf(st));
  assert.equal(confirmCheck(d, ctxOf(st)).ok, true);
  assert.equal(d.entries[0].advance, 50000);
});
test('yes confirms, nahi alone asks what to change, cancel cancels', () => {
  const st = fresh();
  const r = say(st, 'Raju poora');
  assert.equal(say(st, 'haan', r.draft).kind, 'confirm');
  assert.equal(say(st, 'nahi', r.draft).kind, 'ask_correction');
  assert.equal(say(st, 'cancel', r.draft).kind, 'cancel');
});
test('noise gives a re-ask, not data', () => {
  const st = fresh();
  assert.equal(say(st, '   ').kind, 'empty');
  assert.notEqual(say(st, 'blah blah xyz').kind, 'draft');
});

test('draft preserves the dictated transcript and surfaces unrecognized words', () => {
  const st = fresh();
  const r = say(st, 'Raju poora urgent');
  assert.equal(r.kind, 'draft');
  assert.deepEqual(r.draft.utterances, ['Raju poora urgent']);
  assert.deepEqual(r.draft.unknownWords, ['urgent']);
});

test('spoken corrections are added to the transcript review without erasing the original', () => {
  const st = fresh();
  let r = say(st, MAIN);
  r = say(st, 'Nahi, Meena poori', r.draft);
  assert.deepEqual(r.draft.utterances, [MAIN, 'Nahi, Meena poori']);
});
