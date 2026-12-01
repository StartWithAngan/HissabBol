import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';

const port = 53471 + Math.floor(Math.random() * 500);
const base = `http://127.0.0.1:${port}`;

async function waitReady() {
  for (let i = 0; i < 60; i++) {
    try { const r = await fetch(`${base}/api/health`); if (r.ok) return; } catch {}
    await delay(100);
  }
  throw new Error('server did not start');
}

test('server static and Groq proxy endpoints', async t => {
  const child = spawn(process.execPath, ['serve.mjs', String(port)], { env: { ...process.env, PORT: String(port), GROQ_API_KEY: '', FIREBASE_API_KEY: '', FIREBASE_AUTH_DOMAIN: '', FIREBASE_PROJECT_ID: '', FIREBASE_APP_ID: '' }, stdio: 'ignore' });
  t.after(() => child.kill('SIGTERM'));
  await waitReady();

  await t.test('health does not leak credentials', async () => {
    const r = await fetch(`${base}/api/health`); const data = await r.json();
    assert.equal(data.ok, true); assert.equal(data.provider, 'Groq'); assert.equal(data.configured, false);
    assert.equal(typeof data.model, 'string'); assert.equal(JSON.stringify(data).includes('GROQ_API_KEY'), false);
  });
  await t.test('static app shell is served with safe content type', async () => {
    const r = await fetch(`${base}/`); assert.equal(r.status, 200); assert.match(r.headers.get('content-type'), /text\/html/);
    const html = await r.text(); assert.match(html, /modern-app\.js/); assert.match(html, /Hisaab Bol/);
  });
  await t.test('modern frontend modules and styles are available', async () => {
    const js=await fetch(`${base}/modern-app.js`); assert.equal(js.status,200); assert.match(js.headers.get('content-type'),/javascript/);
    const jsText=await js.text(); assert.match(jsText,/\/api\/interpret/); assert.match(jsText,/focus-wispr/);
    const css=await fetch(`${base}/modern.css`); assert.equal(css.status,200); assert.match(css.headers.get('content-type'),/text\/css/);
    assert.match(await css.text(),/\.sidebar/);
  });
  await t.test('Firebase config endpoint exposes only public web settings and reports unconfigured mode', async () => {
    const r = await fetch(`${base}/api/firebase-config`); const data = await r.json();
    assert.equal(r.status, 200);
    assert.equal(data.configured, false);
    assert.equal(data.firebase, null);
    assert.match(data.message, /No Firestore is used/);
    assert.equal(JSON.stringify(data).includes('GROQ_API_KEY'), false);
  });
  await t.test('missing local Groq key returns clear configuration guidance', async () => {
    const r = await fetch(`${base}/api/interpret`, { method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify({text:'Aaj Raju dedh dihadi',workers:[{name:'Raju',aliases:['Rajoo']}]}) });
    assert.equal(r.status,503); const data=await r.json(); assert.equal(data.error,'groq_not_configured'); assert.match(data.message,/GROQ_API_KEY/);
  });
  await t.test('empty input and unsupported methods are rejected', async () => {
    const empty=await fetch(`${base}/api/interpret`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({text:'   '})});
    assert.equal(empty.status,400); const get=await fetch(`${base}/api/interpret`); assert.equal(get.status,405);
  });
  await t.test('local environment file cannot be downloaded', async () => {
    const r=await fetch(`${base}/.env`); assert.equal(r.status,403);
  });
});

