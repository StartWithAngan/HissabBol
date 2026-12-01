import test from 'node:test';
import assert from 'node:assert/strict';
import { createAuthClient, authErrorMessage } from '../auth.js';

test('auth client reports email/password as unconfigured without attempting Firebase SDK loading', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    assert.equal(url, '/api/firebase-config');
    return new Response(JSON.stringify({
      configured: false,
      firebase: null,
      message: 'Set Firebase web configuration. No Firestore is used.'
    }), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  try {
    const client = await createAuthClient();
    assert.equal(client.configured, false);
    assert.match(client.reason, /No Firestore is used/);
    assert.equal(typeof client.signIn, 'undefined');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('auth client handles Firebase configuration endpoint failure gracefully', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => { throw new Error('offline'); };
  try {
    const client = await createAuthClient();
    assert.equal(client.configured, false);
    assert.match(client.reason, /Could not load Firebase configuration/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Firebase authentication errors are translated into actionable messages', () => {
  assert.match(authErrorMessage({ code: 'auth/invalid-credential' }), /incorrect/);
  assert.match(authErrorMessage({ code: 'auth/email-already-in-use' }), /already exists/);
  assert.match(authErrorMessage({ code: 'auth/operation-not-allowed' }), /not enabled/);
  assert.match(authErrorMessage({ code: 'auth/network-request-failed' }), /Network error/);
  assert.equal(authErrorMessage({ message: 'Custom auth issue' }), 'Custom auth issue');
  assert.match(authErrorMessage(null), /Authentication failed/);
});
