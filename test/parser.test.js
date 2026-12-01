import test from 'node:test';
import assert from 'node:assert/strict';
import { parseUtterance } from '../parser.js';
import { fresh } from './helpers.js';
const st = fresh();
const P = (t) => parseUtterance(t, { workers: st.workers });
const by = (p, name) => p.entries.find((e) => e.spoken && e.spoken.toLowerCase().startsWith(name));

test('main demo sentence (Roman)', () => {
  const p = P('Aaj Raju dedh dihadi, Meena aadhi, Sunil poora, Sunil ko paanch sau advance, Kallu nahi aaya.');
  assert.equal(p.entries.length, 4);
  const m = Object.fromEntries(p.entries.map((e) => [e.workerId, e]));
  assert.equal(m.w_raju.unitsQ, 6);
  assert.equal(m.w_meena.unitsQ, 2);
  assert.equal(m.w_sunil.unitsQ, 4);
  assert.equal(m.w_sunil.advance, 50000);
  assert.equal(m.w_kallu.unitsQ, 0);
});
test('Devanagari input gives same result', () => {
  const p = P('आज राजू डेढ़ दिहाड़ी, मीना आधी, सुनील पूरा, सुनील को पाँच सौ एडवांस, कल्लू नहीं आया');
  const m = Object.fromEntries(p.entries.map((e) => [e.workerId, e]));
  assert.equal(m.w_raju.unitsQ, 6); assert.equal(m.w_meena.unitsQ, 2); assert.equal(m.w_sunil.advance, 50000); assert.equal(m.w_kallu.unitsQ, 0);
});
test('number words and fractions', () => {
  const adv = (t) => P(t).entries[0].advance;
  assert.equal(adv('Raju ko saadhe teen sau advance'), 35000);
  assert.equal(adv('Raju ko do hazaar advance'), 200000);
  assert.equal(adv('Raju ko 1,500 advance'), 150000);
  assert.equal(adv('Raju ko paanch sau peshgi'), 50000);
  assert.equal(adv('Raju ko ₹750 advance'), 75000);
});
test('fractional attendance', () => {
  const u = (t) => P(t).entries[0].unitsQ;
  assert.equal(u('Raju dedh'), 6);
  assert.equal(u('Raju aadha'), 2);
  assert.equal(u('Raju poora'), 4);
  assert.equal(u('Raju dhai'), 10);
  assert.equal(u('Raju nahi aaya'), 0);
});
test('unlabelled money is flagged, never guessed', () => {
  const e = P('Raju ko do hazaar paanch sau diye').entries[0];
  assert.ok(e.flags.some((f) => f.code === 'money_kind_unknown' && f.severity === 'block'));
});
test('overtime in hours becomes minutes', () => {
  assert.equal(P('Raju poora aur 2 ghante overtime').entries[0].otMinutes, 120);
});
test('bare digit without unit is unclear', () => {
  assert.ok(P('Raju 5').entries[0].flags.some((f) => f.code === 'unclear_number'));
});
test('unknown worker is a blocker', () => {
  const e = P('Rahul poora').entries[0];
  assert.ok(e.flags.some((f) => f.code === 'unknown_worker' && f.severity === 'block'));
});
test('list then poora applies to all', () => {
  const p = P('Raju, Meena, Sunil poora');
  assert.deepEqual(p.entries.map((e) => e.unitsQ), [4, 4, 4]);
});
test('sab poora with exception', () => {
  const p = P('sab poora, Kallu nahi aaya');
  const m = Object.fromEntries(p.entries.map((e) => [e.workerId, e.unitsQ]));
  assert.equal(m.w_kallu, 0); assert.equal(m.w_raju, 4); assert.equal(m.w_meena, 4); assert.equal(m.w_sunil, 4);
});
test('kal is ambiguous, beete kal is yesterday', () => {
  assert.equal(P('kal Raju poora').dateHint, 'ambiguous');
  assert.equal(P('beete kal Raju poora').dateHint, 'yesterday');
});
test('a question is not data', () => {
  const p = P('Sunil ka hisaab batao');
  assert.equal(p.hasData, false);
  assert.ok(p.kwSeen.includes('hisaab'));
});

test('local parser understands bonuses and advance repayments', () => {
  const bonus = P('Raju ko 500 rupaye bonus diya').entries[0];
  assert.equal(bonus.bonus, 50000);
  const returned = P('Sunil ne 300 rupaye wapas kiya').entries[0];
  assert.equal(returned.advanceRepayment, 30000);
});


test('local parser distinguishes advance recovery from cash repayment', () => {
  const recovered = P('Raju ko 200 rupaye advance recover').entries[0];
  assert.equal(recovered.advanceRecovery, 20000);
  const returned = P('Sunil ne 300 rupaye wapas kiya').entries[0];
  assert.equal(returned.advanceRepayment, 30000);
});
