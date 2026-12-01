// Deterministic vocabulary for Hindi / Hinglish / Marathi-influenced wage talk.
// Every word is normalised with normalizeText() so Devanagari variants (nukta, chandrabindu) match.
import { normalizeText } from './text.js';

// [type, value, [words...]]
const DEFS = [
  // small numbers
  ['num', 1, ['ek', 'ik', 'एक', 'one']],
  ['num', 2, ['do', 'दो', 'two']],
  ['num', 3, ['teen', 'tin', 'तीन', 'three']],
  ['num', 4, ['char', 'chaar', 'चार', 'four']],
  ['num', 5, ['paanch', 'panch', 'paach', 'पांच', 'पाँच', 'five']],
  ['num', 6, ['chhe', 'chhah', 'chhai', 'chah', 'छह', 'छः', 'छे', 'six']],
  ['num', 7, ['saat', 'सात', 'seven']],
  ['num', 8, ['aath', 'आठ', 'eight']],
  ['num', 9, ['nau', 'नौ', 'nine']],
  ['num', 10, ['das', 'dus', 'दस', 'ten']],
  ['num', 11, ['gyarah', 'ग्यारह', 'eleven']],
  ['num', 12, ['barah', 'बारह', 'twelve']],
  ['num', 13, ['terah', 'तेरह']],
  ['num', 14, ['chaudah', 'चौदह']],
  ['num', 15, ['pandrah', 'पंद्रह', 'fifteen']],
  ['num', 16, ['solah', 'सोलह']],
  ['num', 17, ['satrah', 'सत्रह']],
  ['num', 18, ['atharah', 'अठारह']],
  ['num', 19, ['unnis', 'उन्नीस']],
  ['num', 20, ['bees', 'बीस', 'twenty']],
  ['num', 25, ['pachchis', 'pacchis', 'pachees', 'pachis', 'पच्चीस']],
  ['num', 30, ['tees', 'तीस', 'thirty']],
  ['num', 40, ['chalis', 'chaalis', 'चालीस', 'forty']],
  ['num', 50, ['pachas', 'pachaas', 'पचास', 'fifty']],
  ['num', 60, ['साठ', 'sixty']],
  ['num', 70, ['sattar', 'सत्तर']],
  ['num', 80, ['assi', 'अस्सी']],
  ['num', 90, ['nabbe', 'नब्बे']],
  ['num', 1.5, ['dedh', 'derh', 'डेढ़']],
  ['num', 2.5, ['dhai', 'adhai', 'dhaai', 'ढाई', 'अढ़ाई']],
  // fraction modifiers: sava = +1/4, paune = -1/4, saadhe = +1/2
  ['mod', 'sava', ['sava', 'sawa', 'sawaa', 'सवा']],
  ['mod', 'paune', ['paune', 'poune', 'paun', 'पौने', 'पौन']],
  ['mod', 'saadhe', ['saadhe', 'sadhe', 'saade', 'sade', 'साढ़े', 'साड़े']],
  // multipliers
  ['mult', 100, ['sau', 'सौ', 'hundred']],
  ['mult', 1000, ['hazaar', 'hazar', 'hajar', 'hajaar', 'हज़ार', 'हजार', 'thousand']],
  // attendance words
  ['dayword', 0.5, ['aadha', 'adha', 'aadhi', 'adhi', 'aadhe', 'aadhaa', 'आधा', 'आधी', 'आधे', 'half']],
  ['dayword', 1, ['poora', 'pura', 'poori', 'puri', 'pooraa', 'पूरा', 'पूरी', 'पुरा', 'पुरी', 'full']],
  ['dayunit', 0, ['dihadi', 'dihaadi', 'dihari', 'dehadi', 'dihaadee', 'dihadee', 'दिहाड़ी', 'din', 'दिन', 'day', 'days', 'hajri', 'hajiri', 'hazri', 'haziri', 'हाज़िरी', 'हाजिरी']],
  ['moneyunit', 0, ['rupaye', 'rupaya', 'rupees', 'rupee', 'rupey', 'rupiye', 'rupye', 'rupai', 'rs', 'inr', 'रुपये', 'रुपए', 'रुपया', 'रूपये', 'रु', 'paise', 'paisa', 'पैसे', 'पैसा']],
  ['hourunit', 0, ['ghante', 'ghanta', 'ghantey', 'ghantaa', 'hours', 'hour', 'hrs', 'hr', 'घंटे', 'घंटा', 'घण्टे']],
  // money keywords
  ['advance', 0, ['advance', 'advanc', 'adwans', 'advans', 'adwance', 'peshgi', 'peshagi', 'peshki', 'udhaar', 'udhar', 'uthar', 'एडवांस', 'अडवांस', 'पेशगी', 'उधार', 'अग्रिम']],
  ['deduct', 0, ['kata', 'kat', 'katauti', 'kaat', 'deduction', 'deduct', 'काट', 'कटौती', 'कटा', 'कट']],
  ['payout', 0, ['payment', 'paid', 'bhugtan', 'pay', 'पेमेंट', 'भुगतान', 'chukaya', 'चुकाया', 'settlement', 'settle']],
  ['bonus', 0, ['bonus', 'bonas', 'inaam', 'inam', 'puraskar', 'बोनस', 'इनाम', 'पुरस्कार']],
  ['repay', 0, ['repaid', 'repay', 'returned', 'return', 'wapas', 'vaapas', 'vapas', 'lautaya', 'lautaye', 'jama', 'वापस', 'लौटाया', 'जमा']],
  ['recover', 0, ['recover', 'recovered', 'recovery', 'vasooli', 'vasul', 'wasooli', 'advance-recovery', 'वसूली', 'वसूल', 'एडवांस काटा', 'एडवांस रिकवरी']],
  ['give', 0, ['diya', 'diye', 'dia', 'दिया', 'दिये', 'दिए', 'liya', 'liye', 'लिया', 'लिये', 'लिए']],
  ['ot', 0, ['overtime', 'ot', 'overtym', 'ओवरटाइम', 'ओटी']],
  // status words
  ['absent', 0, ['gayab', 'gaayab', 'absent', 'chhutti', 'chutti', 'leave', 'गायब', 'अनुपस्थित', 'छुट्टी', 'लीव']],
  ['not', 0, ['nahi', 'nahin', 'nai', 'nahee', 'नहीं', 'नही', 'नहि']],
  ['came', 0, ['aaya', 'aya', 'aayi', 'ayi', 'aaye', 'aye', 'aae', 'आया', 'आई', 'आये', 'आए', 'आयी', 'present', 'hazir', 'haazir', 'हाज़िर', 'हाजिर']],
  ['all', 0, ['sab', 'sabhi', 'saare', 'sare', 'सब', 'सभी', 'सारे', 'everyone', 'all']],
  ['rest', 0, ['baaki', 'baki', 'baaqi', 'बाकी', 'rest', 'others']],
  // dates and ranges
  ['today', 0, ['aaj', 'aj', 'आज', 'today']],
  ['kal', 0, ['kal', 'कल']],
  ['beete', 0, ['beete', 'bite', 'beeta', 'bita', 'बीते', 'बीता', 'pichle', 'pichla', 'पिछले', 'पिछला']],
  ['yesterday', 0, ['yesterday']],
  ['parso', 0, ['parso', 'parson', 'परसों', 'परसो']],
  ['week', 0, ['hafta', 'hafte', 'haftey', 'week', 'हफ्ता', 'हफ्ते', 'सप्ताह']],
  ['month', 0, ['mahina', 'mahine', 'mahinay', 'month', 'महीना', 'महीने']],
  // conversation words
  ['yes', 0, ['haan', 'han', 'haa', 'ha', 'haanji', 'ji', 'जी', 'हाँ', 'हां', 'हा', 'yes', 'yeah', 'yep', 'ok', 'okay', 'ओके', 'theek', 'thik', 'ठीक', 'sahi', 'सही', 'save', 'सेव', 'confirm', 'कन्फर्म', 'pakka', 'पक्का', 'correct', 'done', 'bilkul', 'बिल्कुल', 'हांजी']],
  ['cancel', 0, ['cancel', 'कैंसिल', 'radd', 'रद्द', 'ruko', 'ruk', 'रुको', 'रुक', 'band', 'बंद', 'chhodo', 'chodo', 'छोड़ो', 'छोडो', 'rehne', 'rahne', 'रहने', 'mat', 'मत', 'stop']],
  ['remove', 0, ['hatao', 'hata', 'हटाओ', 'हटा', 'हटाइए', 'delete', 'remove', 'nikalo', 'निकालो']],
  ['ask', 0, ['batao', 'bata', 'bataiye', 'बताओ', 'बता', 'बताइए', 'dikhao', 'dikha', 'dikhaiye', 'दिखाओ', 'दिखा', 'kitna', 'kitne', 'कितना', 'कितने', 'show', 'tell', 'suno', 'sunao', 'सुनाओ', 'सुनो']],
  ['hisaab', 0, ['hisaab', 'hisab', 'हिसाब', 'balance', 'बैलेंस', 'statement', 'slip', 'स्लिप', 'khata', 'खाता']],
  ['send', 0, ['bhejo', 'bhej', 'bhijwao', 'भेजो', 'भेज', 'send', 'share', 'शेयर', 'whatsapp', 'व्हाट्सएप', 'व्हाट्सऐप', 'वॉट्सऐप', 'भिजवाओ']],
  // filler
  ['stop', 0, ['ko', 'ka', 'ke', 'ki', 'ne', 'se', 'par', 'pe', 'mein', 'me', 'hai', 'hain', 'tha', 'thi', 'the', 'hu', 'hoon', 'aur', 'and', 'bhi', 'to', 'toh', 'ye', 'yeh', 'wo', 'woh', 'kaam', 'kiya', 'kiye', 'kar', 'karo', 'de', 'dena', 'le', 'lena', 'mera', 'mere', 'meri', 'mujhe', 'aap', 'ab', 'abhi', 'phir', 'fir', 'then', 'a', 'an', 'of', 'for', 'on', 'in', 'is', 'are', 'was', 'worked', 'work', 'bas', 'sirf', 'wala', 'wale', 'wali', 'bhai', 'saab', 'sahab', 'sir', 'का', 'को', 'के', 'की', 'ने', 'से', 'पर', 'पे', 'में', 'है', 'हैं', 'था', 'थी', 'थे', 'और', 'भी', 'तो', 'ये', 'यह', 'वो', 'वह', 'काम', 'किया', 'किये', 'कर', 'करो', 'दे', 'देना', 'ले', 'लेना', 'मेरा', 'मेरे', 'मुझे', 'आप', 'अब', 'अभी', 'फिर', 'बस', 'सिर्फ', 'वाला', 'वाले', 'वाली', 'भाई', 'साहब', 'सर']],
];

/** word -> { type, value } */
export const LEX = new Map();
/** Words that were defined twice with different meanings (checked in tests). */
export const LEX_COLLISIONS = [];

for (const [type, value, words] of DEFS) {
  for (const w of words) {
    const k = normalizeText(w).trim();
    const prev = LEX.get(k);
    if (prev && (prev.type !== type || prev.value !== value)) LEX_COLLISIONS.push(k);
    else if (!prev) LEX.set(k, { type, value });
  }
}

export const FILLER = new Set(
  ['do', 'de', 'kar', 'karo', 'hai', 'hain', 'bhai', 'ab', 'to', 'toh', 'bas', 'ye', 'yeh', 'hi', 'दो', 'दे', 'कर', 'करो', 'है', 'हैं', 'भाई', 'अब', 'तो', 'बस', 'ये', 'यह', 'ही'].map((w) => normalizeText(w)),
);

export function lexType(word) {
  const e = LEX.get(word);
  return e ? e.type : null;
}
