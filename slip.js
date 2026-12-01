// Wage statements: visible text, spoken text (identical) and a prefilled WhatsApp link.
// The app never sends anything; WhatsApp only opens its compose screen.
import { amountText, digitWords, speechName, dateText } from './phrases.js';

function rupeesPlain(paise) {
  const r = paise / 100;
  return Number.isInteger(r) ? String(r) : r.toFixed(2);
}

const T = {
  hi: {
    title: (n, range) => `${n} का हिसाब${range}:`,
    days: (d) => `${d} दिन काम`,
    earned: (a) => `कुल कमाई ${a} रुपये`,
    ot: (a) => `ओवरटाइम ${a} रुपये`,
    otUnpriced: (h) => `${h} घंटे ओवरटाइम (दर तय नहीं, जोड़ा नहीं गया)`,
    adv: (a) => `एडवांस ${a} रुपये`,
    repaid: (a) => `वापस किया गया एडवांस ${a} रुपये`,
    recovered: (a) => `वेतन से एडवांस वसूली ${a} रुपये`,
    bonus: (a) => `बोनस ${a} रुपये`,
    ded: (a) => `कटौती ${a} रुपये`,
    paid: (a) => `पहले भुगतान ${a} रुपये`,
    opening: (a) => `पिछला बाकी ${a} रुपये`,
    due: (a, spoken) => `बाकी ${a} रुपये${spoken ? `, यानी ${spoken}` : ''}`,
    over: (a) => `हिसाब में ${a} रुपये ज़्यादा दिए गए`,
    zero: 'कुछ बाकी नहीं',
    footer: 'यह मालिक के रिकॉर्ड से बना हिसाब है।',
    range: (f, t, today) => (f === t ? ` (${dateText(f, today, 'hi')})` : ` (${dateText(f, today, 'hi')} से ${dateText(t, today, 'hi')})`),
  },
  en: {
    title: (n, range) => `${n}'s account${range}:`,
    days: (d) => `${d} day(s) worked`,
    earned: (a) => `total earnings ${a} rupees`,
    ot: (a) => `overtime ${a} rupees`,
    otUnpriced: (h) => `${h} hours overtime (rate not set, not added)`,
    adv: (a) => `advance ${a} rupees`,
    repaid: (a) => `advance repaid ${a} rupees`,
    recovered: (a) => `advance recovered from wages ${a} rupees`,
    bonus: (a) => `bonus ${a} rupees`,
    ded: (a) => `deduction ${a} rupees`,
    paid: (a) => `paid earlier ${a} rupees`,
    opening: (a) => `previous balance ${a} rupees`,
    due: (a, spoken) => `balance due ${a} rupees${spoken ? `, that is ${spoken}` : ''}`,
    over: (a) => `${a} rupees paid in excess`,
    zero: 'nothing is due',
    footer: 'This statement is made from the employer\'s record.',
    range: (f, t, today) => (f === t ? ` (${dateText(f, today, 'en')})` : ` (${dateText(f, today, 'en')} to ${dateText(t, today, 'en')})`),
  },
  mr: {
    title: (n, range) => `${n} यांचा हिशोब${range}:`,
    days: (d) => `${d} दिवस काम`,
    earned: (a) => `एकूण कमाई ${a} रुपये`,
    ot: (a) => `ओव्हरटाइम ${a} रुपये`,
    otUnpriced: (h) => `${h} तास ओव्हरटाइम (दर ठरलेली नाही, जोडलेला नाही)`,
    adv: (a) => `ॲडव्हान्स ${a} रुपये`,
    repaid: (a) => `परत केलेला ॲडव्हान्स ${a} रुपये`,
    recovered: (a) => `पगारातून ॲडव्हान्स वसूल ${a} रुपये`,
    bonus: (a) => `बोनस ${a} रुपये`,
    ded: (a) => `कपात ${a} रुपये`,
    paid: (a) => `आधी दिलेले ${a} रुपये`,
    opening: (a) => `मागील बाकी ${a} रुपये`,
    due: (a, spoken) => `बाकी ${a} रुपये${spoken ? `, म्हणजे ${spoken}` : ''}`,
    over: (a) => `हिशोबात ${a} रुपये जास्त दिले गेले`,
    zero: 'काहीही बाकी नाही',
    footer: 'हा हिशोब मालकाच्या नोंदीवरून बनवला आहे.',
    range: (f, t, today) => (f === t ? ` (${dateText(f, today, 'hi')})` : ` (${dateText(f, today, 'hi')} ते ${dateText(t, today, 'hi')})`),
  },
};

/**
 * Build a wage statement for a worker.
 * @param {object} worker
 * @param {object} st statement from computeStatement()
 * @param {'hi'|'en'|'mr'} lang
 * @returns {{text:string, speech:string, waText:string, lang:string}}
 */
export function buildSlip(worker, st, lang = 'hi', { today = '' } = {}) {
  const tr = T[lang] || T.hi;
  const p = st.period;
  const range = st.from && st.to && today ? tr.range(st.from, st.to, today) : '';
  const days = p.unitsQ / 4;
  const parts = [tr.days(Number.isInteger(days) ? days : days.toString()), tr.earned(rupeesPlain(p.earned))];
  if (p.overtime > 0) parts.push(tr.ot(rupeesPlain(p.overtime)));
  if (p.unpricedOtMinutes > 0) parts.push(tr.otUnpriced((p.unpricedOtMinutes / 60).toString()));
  if (p.advances > 0) parts.push(tr.adv(rupeesPlain(p.advances)));
  if (p.advanceRepayments > 0) parts.push(tr.repaid(rupeesPlain(p.advanceRepayments)));
  if (p.advanceRecoveries > 0) parts.push(tr.recovered(rupeesPlain(p.advanceRecoveries)));
  if (p.bonuses > 0) parts.push(tr.bonus(rupeesPlain(p.bonuses)));
  if (p.deductions > 0) parts.push(tr.ded(rupeesPlain(p.deductions)));
  if (p.payments > 0) parts.push(tr.paid(rupeesPlain(p.payments)));
  if (st.opening !== 0 && st.from) parts.push(tr.opening(rupeesPlain(st.opening)));
  const c = st.closing;
  let closing;
  if (c > 0) {
    const whole = c % 100 === 0;
    const spoken = whole && c / 100 >= 2000 ? digitWords(c / 100, lang === 'en' ? 'en' : lang) : '';
    closing = tr.due(rupeesPlain(c), spoken);
  } else if (c < 0) closing = tr.over(rupeesPlain(-c));
  else closing = tr.zero;
  const text = `${tr.title(speechName(worker, lang === 'en' ? 'en' : 'hi'), range)} ${parts.join(', ')}. ${closing}.`;
  return { text, speech: text, waText: `${text}\n— ${tr.footer}`, lang };
}

/** wa.me link with a prefilled message. Phone is optional (WhatsApp then lets the owner choose a contact). */
export function waLink(phone, text) {
  const digits = String(phone || '').replace(/\D/g, '');
  const num = digits.length === 10 ? `91${digits}` : digits;
  return `https://wa.me/${num}?text=${encodeURIComponent(text)}`;
}

export { amountText };
