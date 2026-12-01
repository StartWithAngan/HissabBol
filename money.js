/** Convert a plain rupee input to integer paise without permissive parseFloat coercion. */
export function parseMoneyToPaise(input) {
  const raw = String(input ?? '').trim().replace(/,/g, '');
  if (!/^\d+(?:\.\d{1,2})?$/.test(raw)) return null;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0) return null;
  const paise = Math.round(value * 100);
  return Number.isSafeInteger(paise) ? paise : null;
}

/** Accept Indian mobile numbers only; return canonical digits, or null when malformed. */
export function normalizeIndianPhone(input) {
  const raw = String(input ?? '').trim();
  if (!raw) return '';
  // Permit common display separators, but don't silently extract digits from text.
  if (!/^\+?[\d\s().-]+$/.test(raw)) return null;
  const digits = raw.replace(/\D/g, '');
  if (/^[6-9]\d{9}$/.test(digits)) return digits;
  if (/^91[6-9]\d{9}$/.test(digits)) return digits;
  return null;
}
