/* Saving on the phone. The main copy is in localStorage; a second copy in IndexedDB lets the reminder count what is left,
   and brings the data back if the first copy is ever lost. */
(function () {
  'use strict';
  const KEY = 'khayamiya'; // never change this: his days are saved under it
  let dbp = null, memory = null, turn = 0;
  const db = () => dbp || (dbp = new Promise((res, rej) => {
    try { const r = indexedDB.open(KEY, 1); r.onupgradeneeded = () => { r.result.createObjectStore('kv'); }; r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); r.onblocked = () => rej(new Error('blocked')); } catch (e) { rej(e); }
  }));
  const once = (mode, fn) => db().then(d => new Promise((res, rej) => { const t = d.transaction('kv', mode), q = fn(t.objectStore('kv')); t.oncomplete = () => res(q && q.result); t.onerror = t.onabort = () => rej(t.error); }));
  // phones can drop the connection after a long sleep: open it again and try once more
  const tx = (mode, fn) => once(mode, fn).catch(() => { dbp = null; return once(mode, fn); });
  const get = k => tx('readonly', s => s.get(k)).catch(() => undefined);
  const put = (k, v) => tx('readwrite', s => s.put(v, k)).then(() => true, () => false);
  function readLocal() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  // returns the raw saved object, or null when there is none on this phone
  async function load() {
    const a = readLocal(); let s = null;
    if (a) { try { s = Core.clean(JSON.parse(a)); } catch (e) { s = null; } }
    if (!s) { const b = await get('state'); if (b) s = Core.clean(b); if (a && !s) put('broken', a); }
    return s || memory;
  }
  function save(s) {
    memory = s; const n = ++turn; let ok = true;
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { ok = false; }
    // when only the second copy took it, the first is out of date and must not be the one read next time
    return put('state', JSON.parse(JSON.stringify(s))).then(r => { if (r && !ok && n === turn) try { localStorage.removeItem(KEY); } catch (e) { /* no storage at all */ } return ok || r; });
  }
  async function wipe() { memory = null; try { localStorage.removeItem(KEY); } catch (e) { /* nothing saved */ } await tx('readwrite', s => s.clear()).catch(() => {}); }
  self.Store = { load, save, wipe, get, put, raw: readLocal, KEY };
})();
