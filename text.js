// Text normalisation, tokenisation and transliteration helpers. Zero dependencies.

const DEVA_DIGITS = '०१२३४५६७८९';

/** Small unique-id helper (works in browsers and Node). */
export function uid(prefix = '') {
  const r = globalThis.crypto && globalThis.crypto.randomUUID
    ? globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 16)
    : Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  return prefix ? `${prefix}_${r}` : r;
}

/**
 * Normalise spoken/typed text so Devanagari and Roman variants compare equal:
 * strips nukta, maps chandrabindu to anusvara, converts Devanagari digits,
 * lowercases, strips Latin diacritics, normalises currency marks and 1,500 style numbers.
 */
export function normalizeText(input) {
  let s = String(input ?? '');
  s = s.normalize('NFD').replace(/़/g, '').normalize('NFC');
  s = s.replace(/[​-‍⁠﻿]/g, '');
  s = s.replace(/ँ/g, 'ं').replace(/ः/g, '');
  s = s.replace(/[।॥]/g, '.');
  s = s.replace(/[०-९]/g, (d) => String(DEVA_DIGITS.indexOf(d)));
  s = s.toLowerCase();
  s = s.normalize('NFD').replace(/[̀-ͯ]/g, '').normalize('NFC');
  s = s.replace(/₹/g, ' rs ');
  s = s.replace(/(\d)\s*(rs|rupaye|rupees|rupaya|rupee)\b/g, '$1 $2');
  s = s.replace(/\brs\.?\s*(?=\d)/g, 'rs ');
  s = s.replace(/\/-/g, ' ');
  let prev;
  do {
    prev = s;
    s = s.replace(/(\d),(\d{2,3})(?!\d)/g, '$1$2');
  } while (s !== prev);
  return s;
}

/** Split text into word / number / separator tokens. */
export function tokenize(text) {
  const s = normalizeText(text);
  const out = [];
  const re = /([ऀ-ॿ]+|[a-z]+|\d+(?:\.\d+)?|[,.;!?\n]+)/g;
  let m;
  while ((m = re.exec(s))) {
    const v = m[0];
    if (/^\d/.test(v)) out.push({ v, kind: 'n' });
    else if (/^[,.;!?\n]/.test(v)) out.push({ v, kind: 'sep' });
    else out.push({ v, kind: 'w' });
  }
  return out;
}

const CONS = {
  क: 'k', ख: 'kh', ग: 'g', घ: 'gh', ङ: 'n', च: 'ch', छ: 'chh', ज: 'j', झ: 'jh', ञ: 'n',
  ट: 't', ठ: 'th', ड: 'd', ढ: 'dh', ण: 'n', त: 't', थ: 'th', द: 'd', ध: 'dh', न: 'n',
  प: 'p', फ: 'f', ब: 'b', भ: 'bh', म: 'm', य: 'y', र: 'r', ल: 'l', व: 'v', श: 'sh',
  ष: 'sh', स: 's', ह: 'h', ळ: 'l',
};
const VOW = { अ: 'a', आ: 'aa', इ: 'i', ई: 'ii', उ: 'u', ऊ: 'uu', ए: 'e', ऐ: 'ai', ओ: 'o', औ: 'au', ऋ: 'ri', ऑ: 'o' };
const MATRA = { 'ा': 'aa', 'ि': 'i', 'ी': 'ii', 'ु': 'u', 'ू': 'uu', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ृ': 'ri', 'ॉ': 'o' };
const VIRAMA = '्';
const ANUSVARA = 'ं';

/** Rough Devanagari to Roman transliteration, good enough for name matching. */
export function devaToRoman(word) {
  let out = '';
  const chars = [...word];
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i];
    if (CONS[c] !== undefined) {
      out += CONS[c];
      const n = chars[i + 1];
      if (n && MATRA[n] !== undefined) { out += MATRA[n]; i++; }
      else if (n === VIRAMA) { i++; }
      else if (n !== undefined) { out += 'a'; } // inherent vowel, dropped at word end
    } else if (VOW[c] !== undefined) out += VOW[c];
    else if (c === ANUSVARA) out += 'n';
    else if (/[a-z0-9]/.test(c)) out += c;
  }
  return out;
}

/**
 * Phonetic key for Indian names: Raju / Rajoo / राजू all give "raju".
 * Meena / Mina / मीना -> "mina". Sunil / Suneel / सुनील -> "sunil".
 */
export function phoneticKey(raw) {
  let s = normalizeText(raw).replace(/[^a-zऀ-ॿ]/g, '');
  s = s.replace(/[ऀ-ॿ]+/g, (m) => devaToRoman(m));
  s = s
    .replace(/chh|ch/g, 'C')
    .replace(/sh/g, 's')
    .replace(/ph/g, 'f')
    .replace(/w/g, 'v')
    .replace(/z/g, 'j')
    .replace(/q/g, 'k')
    .replace(/x/g, 'ks')
    .replace(/c/g, 'k')
    .replace(/ee|ii|ie/g, 'i')
    .replace(/oo|uu|ou/g, 'u')
    .replace(/aa/g, 'a')
    .replace(/y/g, 'i')
    .replace(/h/g, '');
  return s.replace(/(.)\1+/g, '$1');
}

export function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}
