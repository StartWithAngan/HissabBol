import test from 'node:test';
import assert from 'node:assert/strict';
import { computeStatement } from '../ledger.js';
import { buildSlip, waLink } from '../slip.js';
import { amountText, unitsPhrase } from '../phrases.js';
import { fresh, W, TODAY } from './helpers.js';

test('slip in three languages, with amounts', () => {
  const st = fresh();
  const s = computeStatement(st.events, 'w_sunil', {});
  for (const lang of ['hi', 'en', 'mr']) {
    const sl = buildSlip(W(st, 'w_sunil'), s, lang, { today: TODAY });
    assert.ok(sl.text.includes('2,250') || sl.text.includes('2250') || sl.text.includes('२,२५०'), lang);
    assert.ok(sl.speech.length > 10);
  }
});
test('large closing amount is read digit by digit', () => {
  assert.match(amountText(240000, 'en', { digits: true }), /two.*four.*zero|2.*4.*0/i);
});
test('waLink only builds a compose link; 10-digit gets 91', () => {
  const u = waLink('9876543210', 'hello world');
  assert.ok(u.startsWith('https://wa.me/919876543210?text='));
  assert.ok(u.includes('hello%20world'));
  assert.ok(waLink('', 'x').startsWith('https://wa.me/?text='));
});
test('unitsPhrase', () => {
  assert.match(unitsPhrase(6, 'hi'), /डेढ़/);
  assert.match(unitsPhrase(2, 'hi'), /आधी|आधा/);
});

test('wage slip includes bonuses and advance repayments', () => {
  const worker = { id: 'w1', name: 'Raju', lang: 'en' };
  const statement = {
    from: null, to: null, opening: 0, closing: 12500,
    period: { unitsQ: 4, earned: 70000, overtime: 0, unpricedOtMinutes: 0, advances: 20000, advanceRepayments: 5000, bonuses: 10000, deductions: 0, payments: 32500 },
  };
  const { text } = buildSlip(worker, statement, 'en', { today: '2026-11-29' });
  assert.match(text, /bonus 100 rupees/i);
  assert.match(text, /advance repaid 50 rupees/i);
});
