import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMoneyToPaise, normalizeIndianPhone } from '../money.js';

test('rupee input converts to integer paise exactly', () => {
  assert.equal(parseMoneyToPaise('700'), 70000);
  assert.equal(parseMoneyToPaise('1,250.50'), 125050);
  assert.equal(parseMoneyToPaise('0.05'), 5);
  assert.equal(parseMoneyToPaise('0'), 0);
});

test('rupee input rejects partial, negative, excessive precision and unsafe values', () => {
  for (const bad of ['', '12abc', '-10', '1.234', '1e5', 'Infinity', '999999999999999999999999']) {
    assert.equal(parseMoneyToPaise(bad), null, bad);
  }
});

test('Indian phone input normalizes common formatting and rejects malformed numbers', () => {
  assert.equal(normalizeIndianPhone('+91 98765-43210'), '919876543210');
  assert.equal(normalizeIndianPhone('9876543210'), '9876543210');
  assert.equal(normalizeIndianPhone('12345'), null);
  assert.equal(normalizeIndianPhone(''), '');
});
