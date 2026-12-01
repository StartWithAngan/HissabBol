// Storage: IndexedDB when available, otherwise an in-memory fallback with the same interface.
// Everything stays on this device. There is no cloud sync.
const STORES = ['workers', 'events', 'transcripts', 'meta'];
const DB_NAME = 'hisaab-bol';
export const databaseNameForUser = (userId = 'demo') => {
  const safe = String(userId || 'demo').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 100) || 'demo';
  return safe === 'demo' ? DB_NAME : `${DB_NAME}-${safe}`;
};
const EVENT_TYPES = new Set(['work', 'overtime', 'advance', 'advance_repayment', 'advance_recovery', 'deduction', 'bonus', 'payout', 'correction']);
const MONEY_TYPES = new Set(['advance', 'advance_repayment', 'advance_recovery', 'deduction', 'bonus', 'payout']);
const LANGS = new Set(['hi', 'en', 'mr']);
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isInt = (v, min = 0) => Number.isSafeInteger(v) && v >= min;
const validDate = (v) => {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === v;
};

/** Validate a complete backup before touching the current database. */
export function validateBackup(obj) {
  if (!isObj(obj) || obj.app !== 'hisaab-bol' || obj.version !== 1) throw new Error('Unsupported Hisaab Bol backup format');
  if (!Array.isArray(obj.workers) || !Array.isArray(obj.events)) throw new Error('Backup must contain workers and events arrays');
  const workerIds = new Set();
  for (const [i, w] of obj.workers.entries()) {
    if (!isObj(w) || typeof w.id !== 'string' || !w.id.trim() || typeof w.name !== 'string' || !w.name.trim()) throw new Error(`Invalid worker at row ${i + 1}`);
    if (workerIds.has(w.id)) throw new Error(`Duplicate worker ID: ${w.id}`);
    if (!isInt(w.dayRatePaise, 1)) throw new Error(`Invalid day rate for ${w.name}`);
    if (w.otRatePaise != null && !isInt(w.otRatePaise, 1)) throw new Error(`Invalid overtime rate for ${w.name}`);
    if (w.lang != null && !LANGS.has(w.lang)) throw new Error(`Invalid language for ${w.name}`);
    if (w.aliases != null && (!Array.isArray(w.aliases) || !w.aliases.every((a) => typeof a === 'string'))) throw new Error(`Invalid aliases for ${w.name}`);
    workerIds.add(w.id);
  }

  const eventIds = new Set();
  const eventById = new Map();
  for (const [i, e] of obj.events.entries()) {
    if (!isObj(e) || typeof e.id !== 'string' || !e.id.trim() || eventIds.has(e.id)) throw new Error(`Invalid or duplicate event ID at row ${i + 1}`);
    if (!isInt(e.seq, 1) || !validDate(e.date) || !workerIds.has(e.workerId) || !EVENT_TYPES.has(e.type)) throw new Error(`Invalid event metadata at row ${i + 1}`);
    if (e.type === 'work') {
      if (!isInt(e.unitsQ, 0) || e.unitsQ > 400 || !isInt(e.ratePaise, 1)) throw new Error(`Invalid work entry at row ${i + 1}`);
    } else if (e.type === 'overtime') {
      if (!isInt(e.otMinutes, 1) || (e.otRatePaise != null && !isInt(e.otRatePaise, 1))) throw new Error(`Invalid overtime entry at row ${i + 1}`);
    } else if (MONEY_TYPES.has(e.type)) {
      if (!isInt(e.amountPaise, 1)) throw new Error(`Invalid money entry at row ${i + 1}`);
    } else if (e.type === 'correction') {
      if (typeof e.corrects !== 'string' || !(e.replacement === null || isObj(e.replacement))) throw new Error(`Invalid correction at row ${i + 1}`);
    }
    eventIds.add(e.id);
    eventById.set(e.id, e);
  }
  for (const [i, e] of obj.events.entries()) {
    if (e.type !== 'correction') continue;
    const original = eventById.get(e.corrects);
    if (!original || original.type === 'correction' || original.workerId !== e.workerId) throw new Error(`Correction at row ${i + 1} references an invalid original event`);
    if (e.replacement) {
      const r = e.replacement;
      if (original.type === 'work' && (!isInt(r.unitsQ, 0) || r.unitsQ > 400 || !isInt(r.ratePaise, 1))) throw new Error(`Invalid work correction at row ${i + 1}`);
      if (original.type === 'overtime' && (!isInt(r.otMinutes, 0) || (r.otRatePaise != null && !isInt(r.otRatePaise, 1)))) throw new Error(`Invalid overtime correction at row ${i + 1}`);
      if (MONEY_TYPES.has(original.type) && !isInt(r.amountPaise, 0)) throw new Error(`Invalid money correction at row ${i + 1}`);
    }
  }

  const transcripts = obj.transcripts == null ? [] : obj.transcripts;
  const meta = obj.meta == null ? [] : obj.meta;
  if (!Array.isArray(transcripts) || !transcripts.every((t) => isObj(t) && typeof t.id === 'string' && typeof t.text === 'string')) throw new Error('Invalid transcript data');
  if (!Array.isArray(meta) || !meta.every((m) => isObj(m) && typeof m.key === 'string')) throw new Error('Invalid settings or metadata');
  const maxSeq = obj.events.reduce((m, e) => Math.max(m, e.seq), 0);
  const metaNext = meta.find((m) => m.key === 'nextSeq')?.value;
  const nextSeq = Math.max(maxSeq + 1, isInt(metaNext, 1) ? metaNext : 1);
  // Import only the settings this app understands. Never restore arbitrary meta
  // keys or an unconfirmed draft from a backup file.
  const safeMeta = [{ key: 'nextSeq', value: nextSeq }];
  const settingsRow = meta.find((m) => m.key === 'settings');
  if (settingsRow) {
    if (!isObj(settingsRow.value)) throw new Error('Invalid settings in backup');
    const v = settingsRow.value;
    safeMeta.push({ key: 'settings', value: {
      lang: ['hi', 'en'].includes(v.lang) ? v.lang : 'hi',
      micLang: ['hi', 'en', 'mr'].includes(v.micLang) ? v.micLang : 'hi',
      voiceReplies: typeof v.voiceReplies === 'boolean' ? v.voiceReplies : true,
      hoursPerDay: isInt(v.hoursPerDay, 1) && v.hoursPerDay <= 24 ? v.hoursPerDay : 8,
    } });
  }
  const seededRow = meta.find((m) => m.key === 'seeded');
  if (seededRow && typeof seededRow.value === 'boolean') safeMeta.push({ key: 'seeded', value: seededRow.value });
  return { workers: obj.workers, events: obj.events, transcripts, meta: safeMeta };
}

function memoryStore() {
  const data = Object.fromEntries(STORES.map((s) => [s, new Map()]));
  const keyOf = (s, v) => (s === 'meta' ? v.key : v.id);
  const clone = (v) => structuredClone(v);
  return {
    kind: 'memory',
    async all(s) { return [...data[s].values()].map(clone); },
    async get(s, k) { const v = data[s].get(k); return v === undefined ? undefined : clone(v); },
    async put(s, v) { data[s].set(keyOf(s, v), clone(v)); },
    async putMany(s, vs) { for (const v of vs) data[s].set(keyOf(s, v), clone(v)); },
    async del(s, k) { data[s].delete(k); },
    async clear(s) { data[s].clear(); },
    async writeBatch({ events = [], nextSeq, transcript = null }) {
      for (const e of events) data.events.set(e.id, clone(e));
      if (nextSeq != null) data.meta.set('nextSeq', { key: 'nextSeq', value: nextSeq });
      if (transcript) data.transcripts.set(transcript.id, clone(transcript));
    },
    async replaceAll(records) {
      for (const n of STORES) data[n].clear();
      for (const n of STORES) for (const v of records[n] || []) data[n].set(keyOf(n, v), clone(v));
    },
  };
}

function idbStore(db) {
  const tx = (s, mode, fn) => new Promise((resolve, reject) => {
    const t = db.transaction(s, mode);
    let out;
    t.oncomplete = () => resolve(out);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
    try { out = fn(t.objectStore(s)); } catch (e) { t.abort(); reject(e); }
  });
  const req = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const multi = (names, fill) => new Promise((resolve, reject) => {
    const t = db.transaction(names, 'readwrite');
    t.oncomplete = () => resolve();
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
    try { fill(t); } catch (e) { t.abort(); reject(e); }
  });
  return {
    kind: 'indexeddb',
    all: (s) => new Promise((res, rej) => { const r = db.transaction(s).objectStore(s).getAll(); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }),
    get: (s, k) => req(db.transaction(s).objectStore(s).get(k)),
    put: (s, v) => tx(s, 'readwrite', (o) => { o.put(v); }),
    putMany: (s, vs) => tx(s, 'readwrite', (o) => { for (const v of vs) o.put(v); }),
    del: (s, k) => tx(s, 'readwrite', (o) => { o.delete(k); }),
    clear: (s) => tx(s, 'readwrite', (o) => { o.clear(); }),
    writeBatch: ({ events = [], nextSeq, transcript = null }) => multi(['events', 'meta', 'transcripts'], (t) => {
      const es = t.objectStore('events'); for (const e of events) es.put(e);
      if (nextSeq != null) t.objectStore('meta').put({ key: 'nextSeq', value: nextSeq });
      if (transcript) t.objectStore('transcripts').put(transcript);
    }),
    replaceAll: (records) => multi(STORES, (t) => {
      for (const n of STORES) t.objectStore(n).clear();
      for (const n of STORES) for (const v of records[n] || []) t.objectStore(n).put(v);
    }),
  };
}

export async function openStore({ forceMemory = false, userId = 'demo' } = {}) {
  if (forceMemory || typeof indexedDB === 'undefined') return withHelpers(memoryStore());
  try {
    const db = await new Promise((resolve, reject) => {
      const r = indexedDB.open(databaseNameForUser(userId), 1);
      let timer;
      r.onupgradeneeded = () => {
        const d = r.result;
        for (const s of STORES) if (!d.objectStoreNames.contains(s)) d.createObjectStore(s, { keyPath: s === 'meta' ? 'key' : 'id' });
      };
      r.onsuccess = () => { clearTimeout(timer); resolve(r.result); };
      r.onerror = () => { clearTimeout(timer); reject(r.error); };
      r.onblocked = () => { clearTimeout(timer); reject(new Error('blocked')); };
      timer = setTimeout(() => reject(new Error('timeout')), 4000);
    });
    return withHelpers(idbStore(db));
  } catch {
    return withHelpers(memoryStore());
  }
}

function withHelpers(s) {
  s.getMeta = async (key, dflt = null) => { const r = await s.get('meta', key); return r ? r.value : dflt; };
  s.setMeta = (key, value) => s.put('meta', { key, value });
  s.reserveSeq = async (n = 1) => {
    const cur = await s.getMeta('nextSeq', 1);
    await s.setMeta('nextSeq', cur + n);
    return cur;
  };
  s.exportAll = async () => ({
    app: 'hisaab-bol', version: 1, exportedAt: new Date().toISOString(),
    workers: await s.all('workers'), events: await s.all('events'), transcripts: await s.all('transcripts'),
    meta: await s.all('meta'),
  });
  const atomicWriteBatch = typeof s.writeBatch === 'function' ? s.writeBatch.bind(s) : null;
  s.writeBatch = async ({ events = [], nextSeq, transcript = null }) => {
    if (atomicWriteBatch) return atomicWriteBatch({ events, nextSeq, transcript });
    await s.putMany('events', events);
    if (nextSeq != null) await s.setMeta('nextSeq', nextSeq);
    if (transcript) await s.put('transcripts', transcript);
  };
  s.importAll = async (obj) => {
    const records = validateBackup(obj);
    if (typeof s.replaceAll === 'function') await s.replaceAll(records);
    else {
      for (const n of STORES) await s.clear(n);
      for (const n of STORES) await s.putMany(n, records[n] || []);
    }
  };
  s.wipe = async () => { for (const n of STORES) await s.clear(n); };
  return s;
}
