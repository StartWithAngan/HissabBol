import test from 'node:test';
import assert from 'node:assert/strict';
import { openStore, databaseNameForUser } from '../store.js';
import { DEMO_WORKERS, makeSeed } from '../seed.js';

const today = '2026-11-28';

test('memory store batches financial events, next sequence and transcript', async () => {
  const store = await openStore({ forceMemory: true });
  const seed = makeSeed(today);
  await store.putMany('workers', seed.workers);
  const event = { id: 'extra', seq: seed.nextSeq, ts: new Date().toISOString(), date: today, workerId: 'w_raju', type: 'advance', amountPaise: 10000 };
  const transcript = { id: 't1', ts: new Date().toISOString(), draftId: 'd1', text: 'Raju ko sau advance' };
  await store.writeBatch({ events: [event], nextSeq: seed.nextSeq + 1, transcript });
  assert.equal((await store.get('meta', 'nextSeq')).value, seed.nextSeq + 1);
  assert.equal((await store.get('events', 'extra')).amountPaise, 10000);
  assert.equal((await store.get('transcripts', 't1')).text, transcript.text);
});

test('backup import validates before replacing existing records', async () => {
  const store = await openStore({ forceMemory: true });
  const seed = makeSeed(today);
  await store.putMany('workers', seed.workers);
  const bad = { app: 'hisaab-bol', version: 1, workers: [], events: [{ id: 'bad', seq: 1, date: 'not-a-date', workerId: 'missing', type: 'work', unitsQ: 4, ratePaise: 70000 }] };
  await assert.rejects(() => store.importAll(bad), /Invalid event metadata/);
  assert.equal((await store.all('workers')).length, seed.workers.length);
});

test('backup export and import round-trip seeded records', async () => {
  const source = await openStore({ forceMemory: true });
  const seed = makeSeed(today);
  await source.putMany('workers', seed.workers);
  await source.putMany('events', seed.events);
  await source.setMeta('nextSeq', seed.nextSeq);
  await source.setMeta('settings', { lang: 'hi', micLang: 'mr', voiceReplies: false, hoursPerDay: 8 });
  await source.setMeta('draft', { malformed: true });
  await source.setMeta('unexpectedMetaKey', { potentiallyUnsafe: true });
  const backup = await source.exportAll();
  const target = await openStore({ forceMemory: true });
  await target.importAll(backup);
  assert.equal((await target.all('workers')).length, DEMO_WORKERS.length);
  assert.equal((await target.all('events')).length, seed.events.length);
  assert.equal(await target.getMeta('nextSeq'), seed.nextSeq);
  assert.deepEqual(await target.getMeta('settings'), { lang: 'hi', micLang: 'mr', voiceReplies: false, hoursPerDay: 8 });
  assert.equal(await target.getMeta('draft'), null);
  assert.equal(await target.getMeta('unexpectedMetaKey'), null);
});


test('backup import normalizes unsupported settings and ignores invalid draft metadata', async () => {
  const store = await openStore({ forceMemory: true });
  const backup = { app: 'hisaab-bol', version: 1, workers: [], events: [], meta: [
    { key: 'settings', value: { lang: 'xx', micLang: '??', voiceReplies: 'yes', hoursPerDay: 999 } },
    { key: 'draft', value: { html: '<img onerror=alert(1)>' } },
    { key: 'custom', value: { unsafe: true } },
  ] };
  await store.importAll(backup);
  assert.deepEqual(await store.getMeta('settings'), { lang: 'hi', micLang: 'hi', voiceReplies: true, hoursPerDay: 8 });
  assert.equal(await store.getMeta('draft'), null);
  assert.equal(await store.getMeta('custom'), null);
});

test('backup validation accepts bonus and advance repayment events', async () => {
  const store = await openStore({ forceMemory: true });
  const seed = makeSeed(today);
  const extra = [
    { id: 'bonus-test', seq: seed.nextSeq, ts: new Date().toISOString(), date: today, workerId: 'w_raju', type: 'bonus', amountPaise: 5000 },
    { id: 'repayment-test', seq: seed.nextSeq + 1, ts: new Date().toISOString(), date: today, workerId: 'w_raju', type: 'advance_repayment', amountPaise: 2500 },
  ];
  await store.putMany('workers', seed.workers);
  await store.putMany('events', [...seed.events, ...extra]);
  const backup = await store.exportAll();
  const restored = await openStore({ forceMemory: true });
  await restored.importAll(backup);
  const all = await restored.all('events');
  assert.ok(all.some(e => e.type === 'bonus' && e.amountPaise === 5000));
  assert.ok(all.some(e => e.type === 'advance_repayment' && e.amountPaise === 2500));
});


test('authenticated users receive separate local database names while demo data remains compatible', () => {
  assert.equal(databaseNameForUser('demo'), 'hisaab-bol');
  assert.equal(databaseNameForUser('firebase-user-a'), 'hisaab-bol-firebase-user-a');
  assert.notEqual(databaseNameForUser('firebase-user-a'), databaseNameForUser('firebase-user-b'));
  assert.match(databaseNameForUser('uid/with spaces'), /^hisaab-bol-uid_with_spaces$/);
});
