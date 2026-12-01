// What the product says (and shows). Every spoken sentence is the same text that is shown on screen.

const DIGIT = {
  hi: ['शून्य', 'एक', 'दो', 'तीन', 'चार', 'पाँच', 'छह', 'सात', 'आठ', 'नौ'],
  en: ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'],
};
DIGIT.mr = DIGIT.hi;

/** Digit-by-digit reading of a whole number: 2500 -> "दो पाँच शून्य शून्य". */
export function digitWords(n, lang = 'hi') {
  return String(n).split('').map((d) => DIGIT[lang][+d]).join(' ');
}

/**
 * Amount as text for speech. Amounts of Rs 2,000 or more are read digit by digit
 * when `digits` is set (used wherever a misheard amount would hurt someone).
 */
export function amountText(paise, lang = 'hi', { digits = false } = {}) {
  const rupees = paise / 100;
  const whole = Number.isInteger(rupees);
  const num = whole ? String(rupees) : rupees.toFixed(2);
  if (digits && whole && rupees >= 2000) {
    return lang === 'en' ? `${digitWords(rupees, 'en')} rupees` : `${digitWords(rupees, lang)} रुपये`;
  }
  return lang === 'en' ? `${num} rupees` : `${num} रुपये`;
}

const UNITS_HI = { 1: 'चौथाई', 2: 'आधी', 3: 'पौन', 4: 'एक', 5: 'सवा', 6: 'डेढ़', 7: 'पौने दो', 8: 'दो', 9: 'सवा दो', 10: 'ढाई', 11: 'पौने तीन', 12: 'तीन' };
const UNITS_MR = { 1: 'पाव', 2: 'अर्धी', 3: 'पाऊण', 4: 'एक', 5: 'सव्वा', 6: 'दीड', 7: 'पावणे दोन', 8: 'दोन', 9: 'सव्वा दोन', 10: 'अडीच', 11: 'पावणे तीन', 12: 'तीन' };

export function unitsNumber(q) {
  return String(q / 4);
}

/** Work units (in quarter-days) as a spoken phrase. */
export function unitsPhrase(q, lang = 'hi') {
  if (lang === 'en') return q === 2 ? 'half a day' : q === 4 ? '1 day' : `${q / 4} days`;
  if (lang === 'mr') return `${UNITS_MR[q] || q / 4} दिवस`;
  return `${UNITS_HI[q] || q / 4} दिहाड़ी`;
}

export function hoursText(minutes, lang = 'hi') {
  const h = minutes / 60;
  const n = Number.isInteger(h) ? String(h) : h.toFixed(1);
  return lang === 'en' ? `${n} hours` : `${n} घंटे`;
}

export function speechName(worker, lang = 'hi') {
  if (!worker) return '';
  return lang === 'en' ? worker.name : (worker.nameHi || worker.name);
}

export function dateText(iso, today, lang = 'hi') {
  if (iso === today) return lang === 'en' ? 'today' : 'आज';
  const [y, m, d] = iso.split('-').map(Number);
  const hiMonths = ['जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर'];
  const enMonths = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  void y;
  return lang === 'en' ? `${d} ${enMonths[m - 1]}` : `${d} ${hiMonths[m - 1]}`;
}

const MSG = {
  noisy: { hi: 'आवाज़ साफ़ नहीं आई, दोबारा बोलिए।', en: 'I could not hear that clearly. Please say it again.' },
  not_understood: {
    hi: 'समझ नहीं आया। ऐसे बोलें: "राजू डेढ़ दिहाड़ी, मीना आधी, सुनील पूरा, कल्लू नहीं आया"।',
    en: 'I did not understand. Try: "Raju one and a half days, Meena half, Sunil full, Kallu did not come".',
  },
  cancelled: { hi: 'रद्द कर दिया। कुछ भी सेव नहीं हुआ।', en: 'Cancelled. Nothing was saved.' },
  what_change: { hi: 'ठीक है। क्या बदलना है? जैसे बोलें: "नहीं, मीना पूरी"।', en: 'Okay. What should change? For example: "No, Meena full day".' },
  correction_not_understood: { hi: 'सुधार समझ नहीं आया। जैसे बोलें: "नहीं, मीना पूरी"।', en: 'I did not understand the correction. Try: "No, Meena full day".' },
  query_no_name: { hi: 'किसका हिसाब? कामगार का नाम बोलिए।', en: 'Whose account? Please say the worker name.' },
  worker_not_found: { hi: 'यह कामगार नहीं मिला।', en: 'I could not find that worker.' },
  already_saved: { hi: 'यह पहले ही सेव हो चुका है।', en: 'This was already saved.' },
  nothing_to_save: { hi: 'सेव करने के लिए कुछ नहीं है।', en: 'There is nothing to save.' },
};

export function msg(key, lang = 'hi', vars = {}) {
  if (key === 'saved') {
    return {
      text: lang === 'en' ? `Saved: ${vars.n} worker record(s).` : `सेव हो गया: ${vars.n} कामगारों का हिसाब।`,
      lang, kind: 'success',
    };
  }
  const m = MSG[key];
  return { text: (m && (m[lang] || m.hi)) || key, lang, kind: key === 'noisy' || key.endsWith('_not_understood') || key === 'not_understood' ? 'error' : 'info' };
}

function workerOf(ctx, id) {
  return ctx.workers.find((w) => w.id === id);
}

export function entryName(e, ctx, lang) {
  const w = workerOf(ctx, e.workerId);
  return w ? speechName(w, lang) : e.spoken;
}

/** One entry as a spoken phrase, e.g. "राजू डेढ़ दिहाड़ी" / "सुनील एक दिहाड़ी और 500 रुपये एडवांस". */
export function entryPhrase(e, ctx, lang) {
  const parts = [];
  if (e.unitsQ !== null) parts.push(e.unitsQ === 0 ? (lang === 'en' ? 'absent' : 'अनुपस्थित') : unitsPhrase(e.unitsQ, lang));
  if (e.advance) parts.push(`${amountText(e.advance, lang, { digits: true })} ${lang === 'en' ? 'advance given' : 'एडवांस दिया'}`);
  if (e.advanceRepayment) parts.push(`${amountText(e.advanceRepayment, lang, { digits: true })} ${lang === 'en' ? 'advance repaid' : 'एडवांस वापस किया'}`);
  if (e.bonus) parts.push(`${amountText(e.bonus, lang, { digits: true })} ${lang === 'en' ? 'bonus' : 'बोनस'}`);
  if (e.deduction) parts.push(`${amountText(e.deduction, lang, { digits: true })} ${lang === 'en' ? 'deduction' : 'कटौती'}`);
  if (e.payout) parts.push(`${amountText(e.payout, lang, { digits: true })} ${lang === 'en' ? 'payment' : 'भुगतान'}`);
  for (const m of e.moneyUnknown || []) parts.push(`${amountText(m, lang, { digits: true })} ${lang === 'en' ? '(advance or payment?)' : '(एडवांस या भुगतान?)'}`);
  if (e.otMinutes) parts.push(`${hoursText(e.otMinutes, lang)} ${lang === 'en' ? 'overtime' : 'ओवरटाइम'}`);
  return `${entryName(e, ctx, lang)} ${parts.join(lang === 'en' ? ' and ' : ' और ')}`.trim();
}

/** The question the product asks for a blocking flag. */
export function flagQuestion(flag, e, ctx, lang) {
  const names = (ids) => ids.map((id) => speechName(workerOf(ctx, id), lang)).filter(Boolean);
  const en = lang === 'en';
  switch (flag.code) {
    case 'ambiguous_worker': {
      const full = (e.candidates || []).map((id) => workerOf(ctx, id)?.name).filter(Boolean);
      return en ? `Several workers match "${e.spoken}": ${full.join(' or ')}. Which one?` : `"${e.spoken}" नाम के कई कामगार हैं: ${full.join(' या ')}। कौन सा?`;
    }
    case 'fuzzy_worker':
      return en ? `Did you mean ${names(e.candidates).join(' or ')} for "${e.spoken}"? Say the exact name.` : `"${e.spoken}" से आपका मतलब ${names(e.candidates).join(' या ')} है? सही नाम बोलें।`;
    case 'unknown_worker': {
      const sug = names(e.suggestions || []);
      return en
        ? `I could not find "${e.spoken}".${sug.length ? ` Did you mean ${sug.join(' or ')}?` : ''} Say the right name or add a new worker.`
        : `"${e.spoken}" नाम का कामगार नहीं मिला।${sug.length ? ` क्या आपका मतलब ${sug.join(' या ')} है?` : ''} सही नाम बोलें या नया कामगार जोड़ें।`;
    }
    case 'money_kind_unknown':
      return en ? `Is the ${amountText(e.moneyUnknown[0] || 0, 'en', { digits: true })} for ${entryName(e, ctx, lang)} an advance, a payment or a deduction?` : `${entryName(e, ctx, lang)} के ${amountText(e.moneyUnknown[0] || 0, 'hi', { digits: true })} एडवांस हैं, भुगतान या कटौती?`;
    case 'unclear_number':
      return en ? `${entryName(e, ctx, lang)}: is "${flag.value}" days or rupees?` : `${entryName(e, ctx, lang)}: "${flag.value}" दिन है या रुपये?`;
    case 'conflict':
      return en ? `${entryName(e, ctx, lang)}: I heard two different things. Please say the right one.` : `${entryName(e, ctx, lang)}: दो अलग बातें सुनीं। सही बताइए।`;
    case 'duplicate_day':
      return en
        ? `${entryName(e, ctx, lang)} already has ${unitsNumber(e.existing * 1)} day(s) recorded for this date. Replace it?`
        : `${entryName(e, ctx, lang)} का इस तारीख का हिसाब पहले से है (${unitsNumber(e.existing)} दिन)। नया हिसाब डालकर बदल दें?`;
    case 'name_without_info':
      return en ? `I heard "${e.spoken}" but nothing about the work. Say it again or remove.` : `"${e.spoken}" सुना, पर काम के बारे में कुछ नहीं। दोबारा बोलें या हटाएँ।`;
    default:
      return en ? 'Please check this entry.' : 'कृपया यह एंट्री जाँच लें।';
  }
}

/** Read-back text for a draft. Ends with a question: either the first blocker, or "सही है?". */
export function readbackText(draft, ctx, lang = 'hi', blockerList = []) {
  const en = lang === 'en';
  const head = draft.date !== ctx.today ? `${dateText(draft.date, ctx.today, lang)}${en ? ': ' : ' का: '}` : '';
  const body = draft.entries.map((e) => entryPhrase(e, ctx, lang)).join(', ');
  const first = blockerList[0];
  let tail;
  if (!first) tail = en ? 'Is this correct?' : 'सही है?';
  else if (first.code === 'date_unclear') tail = en ? 'Which date is this for: yesterday or today?' : 'यह किस तारीख का है: बीता कल या आज?';
  else if (first.code === 'empty') tail = en ? 'There are no entries.' : 'कोई एंट्री नहीं है।';
  else {
    const e = draft.entries.find((x) => x.key === first.entryKey);
    tail = flagQuestion(first.flag, e, ctx, lang);
  }
  return `${head}${body}${body ? (en ? '. ' : '। ') : ''}${tail}`;
}
