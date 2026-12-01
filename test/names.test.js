import test from 'node:test';
import assert from 'node:assert/strict';
import { phoneticKey } from '../text.js';
import { parseUtterance } from '../parser.js';
import { fresh } from './helpers.js';

test('phonetic keys unify spellings', () => {
  assert.equal(phoneticKey('Raju'), phoneticKey('Rajoo'));
  assert.equal(phoneticKey('राजू'), phoneticKey('Raju'));
  assert.equal(phoneticKey('Sunil'), phoneticKey('Suneel'));
  assert.equal(phoneticKey('सुनील'), phoneticKey('Sunil'));
  assert.equal(phoneticKey('Meena'), phoneticKey('मीना'));
  assert.equal(phoneticKey('Kallu'), phoneticKey('कल्लू'));
});
test('alias spelling matches', () => {
  const st = fresh();
  const e = parseUtterance('Suneel poora', { workers: st.workers }).entries[0];
  assert.equal(e.workerId, 'w_sunil');
});
test('two workers with the same name are ambiguous, not guessed', () => {
  const st = fresh();
  const workers = [...st.workers, { ...st.workers[0], id: 'w_raju2', name: 'Raju', nameHi: 'राजू', aliases: [] }];
  const e = parseUtterance('Raju poora', { workers }).entries[0];
  assert.ok(e.flags.some((f) => f.code === 'ambiguous_worker' && f.severity === 'block'));
  assert.equal(e.workerId, null);
});
test('unknown name gets suggestions', () => {
  const st = fresh();
  const e = parseUtterance('Rajesh poora', { workers: st.workers }).entries[0];
  assert.ok(e.flags.some((f) => f.code === 'unknown_worker'));
});
