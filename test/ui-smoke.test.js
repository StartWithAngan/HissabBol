import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [html, app, css, server] = await Promise.all([
  readFile(new URL('../index.html', import.meta.url), 'utf8'),
  readFile(new URL('../modern-app.js', import.meta.url), 'utf8'),
  readFile(new URL('../modern.css', import.meta.url), 'utf8'),
  readFile(new URL('../serve.mjs', import.meta.url), 'utf8'),
]);

test('reference navigation contains the eight primary sections', () => {
  for (const page of ['dashboard', 'voice', 'workers', 'attendance', 'transactions', 'payroll', 'reports', 'settings']) {
    assert.match(html, new RegExp(`data-page="${page}"`));
  }
  assert.equal((html.match(/class="nav-item/g) || []).length, 8);
});

test('Wage Slips remain reachable from Payroll without adding a ninth sidebar item', () => {
  assert.match(app, /data-action="go-slips"[^>]*>.*?Wage slips/);
  assert.match(app, /case 'go-slips':setPage\('slips'\)/);
  assert.match(app, /slips:slipsPage/);
});

test('voice assistant has Wispr-focused transcript workflow and SVG mic icon', () => {
  assert.match(app, /Tap to use Wispr Flow/);
  assert.match(app, /data-action="focus-wispr"/);
  assert.match(app, /id="transcript"/);
  assert.match(app, /function icon\(/);
  assert.match(css, /\.voice-reference-console/);
});

test('font and language switcher align with supplied visual references', () => {
  assert.match(html, /family=Inter/);
  assert.match(html, /Noto\+Sans\+Devanagari/);
  assert.match(html, /data-lang="hi">हि/);
  assert.match(html, /data-lang="mr">मर/);
});

test('Groq API key is consumed server-side only', () => {
  assert.match(server, /GROQ_API_KEY/);
  assert.doesNotMatch(html, /GROQ_API_KEY=|your_groq_api_key/);
  assert.match(server, /\/api\/interpret/);
});
