// Clearly-labelled demo data: four workers and a week of coherent history. Every record has demo:true.
import { addDays } from './ledger.js';

export const DEMO_WORKERS = [
  { id: 'w_raju', name: 'Raju', nameHi: 'राजू', aliases: ['rajoo'], dayRatePaise: 70000, otRatePaise: 10000, lang: 'hi', phone: '' },
  { id: 'w_meena', name: 'Meena', nameHi: 'मीना', aliases: ['mina'], dayRatePaise: 60000, otRatePaise: null, lang: 'hi', phone: '' },
  { id: 'w_sunil', name: 'Sunil', nameHi: 'सुनील', aliases: ['suneel'], dayRatePaise: 65000, otRatePaise: null, lang: 'hi', phone: '' },
  { id: 'w_kallu', name: 'Kallu', nameHi: 'कल्लू', aliases: ['kalu'], dayRatePaise: 50000, otRatePaise: null, lang: 'hi', phone: '' },
];

// days D-7 .. D-1 (units in quarter-days: 4 = full day)
const WORK = {
  w_raju: [4, 4, 6, 0, 4, 4, 4], // 6.5 days
  w_meena: [4, 4, 2, 4, 4, 0, 4], // 5.5 days
  w_sunil: [4, 4, 4, 0, 4, 4, 0], // 5 days (a 6th full day is recorded in the demo script)
  w_kallu: [4, 0, 4, 4, 0, 4, 4], // 5 days
};

/** @param {string} today YYYY-MM-DD */
export function makeSeed(today, now = new Date()) {
  const ts = now.toISOString();
  const workers = DEMO_WORKERS.map((w) => ({ ...w, active: true, demo: true, createdAt: ts }));
  const events = [];
  let seq = 1;
  const day = (i) => addDays(today, -(7 - i)); // i = 0..6 => D-7..D-1
  const push = (e) => events.push({ id: `d_${seq}`, seq: seq++, ts, source: { kind: 'demo' }, demo: true, ...e });
  for (const w of workers) {
    WORK[w.id].forEach((u, i) => push({ date: day(i), workerId: w.id, type: 'work', unitsQ: u, ratePaise: w.dayRatePaise }));
  }
  push({ date: day(2), workerId: 'w_raju', type: 'advance', amountPaise: 30000 });
  push({ date: day(2), workerId: 'w_raju', type: 'overtime', otMinutes: 120, otRatePaise: 10000 });
  push({ date: day(5), workerId: 'w_raju', type: 'payout', amountPaise: 200000 });
  push({ date: day(4), workerId: 'w_meena', type: 'payout', amountPaise: 150000 });
  push({ date: day(5), workerId: 'w_sunil', type: 'payout', amountPaise: 100000 });
  push({ date: day(1), workerId: 'w_kallu', type: 'advance', amountPaise: 20000 });
  push({ date: day(5), workerId: 'w_kallu', type: 'payout', amountPaise: 100000 });
  return { workers, events, nextSeq: seq };
}
