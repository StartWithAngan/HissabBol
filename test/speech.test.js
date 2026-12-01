import test from 'node:test';
import assert from 'node:assert/strict';
import { recognitionSnapshot } from '../speech.js';

const result = (transcript, isFinal) => Object.assign([{ transcript }], { isFinal });

test('recognition snapshot keeps earlier final segments when resultIndex advances', () => {
  const results = [result('Aaj Raju', true), result('dedh dihadi', false)];
  const snapshot = recognitionSnapshot(results);
  assert.equal(snapshot.text, 'Aaj Raju dedh dihadi');
  assert.equal(snapshot.final, false);
});

test('recognition snapshot marks the complete utterance final only when all segments are final', () => {
  const snapshot = recognitionSnapshot([result('Aaj Raju', true), result('poora', true)]);
  assert.equal(snapshot.text, 'Aaj Raju poora');
  assert.equal(snapshot.final, true);
});

test('listen starts with selected locale and notifies when browser begins listening', async () => {
  const { listen } = await import('../speech.js');
  class FakeRecognition {
    constructor() { FakeRecognition.instance = this; }
    start() { this.started = true; if (this.onstart) this.onstart(); }
    stop() { this.stopped = true; if (this.onend) this.onend(); }
  }
  globalThis.window = { SpeechRecognition: FakeRecognition };
  let started = 0; let ended = 0; let received = '';
  const handle = listen('hi', {
    onStart: () => { started += 1; },
    onResult: (text) => { received = text; },
    onEnd: () => { ended += 1; },
  });
  assert.ok(handle);
  assert.equal(started, 1);
  const instance = FakeRecognition.instance;
  assert.equal(instance.lang, 'hi-IN');
  instance.onresult({ results: [result('Aaj Raju', true), result('poora', true)] });
  assert.equal(received, 'Aaj Raju poora');
  handle.stop();
  assert.equal(ended, 1);
  delete globalThis.window;
});

test('listen reports a clean start failure when the recognition constructor throws', async () => {
  const { listen } = await import('../speech.js');
  globalThis.window = { SpeechRecognition: class { constructor() { throw new Error('blocked'); } } };
  let error = null;
  const handle = listen('en', { onEnd: (value) => { error = value; } });
  assert.equal(handle, null);
  assert.equal(error, 'start-failed');
  delete globalThis.window;
});

test('listen reports browser microphone permission errors once', async () => {
  const { listen } = await import('../speech.js');
  class FakeRecognition {
    constructor() { FakeRecognition.instance = this; }
    start() { this.onstart?.(); }
    stop() { this.onend?.(); }
  }
  globalThis.window = { webkitSpeechRecognition: FakeRecognition };
  const errors = [];
  listen('en', { onEnd: (error) => errors.push(error) });
  FakeRecognition.instance.onerror({ error: 'not-allowed' });
  FakeRecognition.instance.onend();
  assert.deepEqual(errors, ['not-allowed']);
  delete globalThis.window;
});

test('recognition network errors in Brave are classified separately from microphone failures', async () => {
  const { recognitionErrorKey } = await import('../speech.js');
  assert.equal(recognitionErrorKey('network', true), 'network-brave');
  assert.equal(recognitionErrorKey('network', false), 'network');
  assert.equal(recognitionErrorKey('not-allowed', true), 'not-allowed');
});

test('microphone preflight releases the test stream after access is confirmed', async () => {
  const { checkMicrophoneAccess } = await import('../speech.js');
  let stopped = 0;
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: {
    mediaDevices: { getUserMedia: async () => ({ getTracks: () => [{ stop: () => { stopped += 1; } }] }) },
  } });
  const result = await checkMicrophoneAccess();
  assert.deepEqual(result, { ok: true });
  assert.equal(stopped, 1);
  delete globalThis.navigator;
});

test('microphone preflight distinguishes blocked permission', async () => {
  const { checkMicrophoneAccess } = await import('../speech.js');
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: {
    mediaDevices: { getUserMedia: async () => { throw Object.assign(new Error('denied'), { name: 'NotAllowedError' }); } },
  } });
  const result = await checkMicrophoneAccess();
  assert.deepEqual(result, { ok: false, error: 'not-allowed' });
  delete globalThis.navigator;
});

test('Brave detection uses the browser-specific navigator.brave signal', async () => {
  const { isBraveBrowser } = await import('../speech.js');
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: {
    userAgent: 'Mozilla/5.0 Chrome/148.0.0.0 Safari/537.36',
    brave: { isBrave: async () => true },
  } });
  assert.equal(await isBraveBrowser(), true);
  delete globalThis.navigator;
});
