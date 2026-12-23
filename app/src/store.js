/* Persistence. Projects, planting-site sets and user-uploaded cities live in
   IndexedDB (they can be large); settings live in localStorage. If IndexedDB is
   unavailable (private mode in some browsers) we fall back to memory and say so. */
const DB = "umbra", VER = 2, STORES = ["plans", "sites", "cities", "projects"];
let dbp = null, memory = null;

function open() {
  if (dbp) return dbp;
  dbp = new Promise((res) => {
    if (!("indexedDB" in globalThis)) { memory = new Map(STORES.map((s) => [s, new Map()])); return res(null); }
    const rq = indexedDB.open(DB, VER);
    rq.onupgradeneeded = () => { for (const s of STORES) if (!rq.result.objectStoreNames.contains(s)) rq.result.createObjectStore(s, { keyPath: "id" }); };
    rq.onsuccess = () => res(rq.result);
    rq.onerror = () => { memory = new Map(STORES.map((s) => [s, new Map()])); res(null); };
  });
  return dbp;
}
export const persistent = async () => (await open()) !== null;

async function tx(store, mode, fn) {
  const db = await open();
  if (!db) return fn(null, memory.get(store));
  return new Promise((res, rej) => {
    const t = db.transaction(store, mode), os = t.objectStore(store);
    const out = fn(os);
    t.oncomplete = () => res(out instanceof IDBRequest ? out.result : out);
    t.onerror = () => rej(t.error);
  });
}

export const put = (store, obj) => tx(store, "readwrite", (os, m) => (m ? (m.set(obj.id, obj), obj) : (os.put(obj), obj)));
export const del = (store, id) => tx(store, "readwrite", (os, m) => (m ? m.delete(id) : os.delete(id)));
export const get = (store, id) => tx(store, "readonly", (os, m) => (m ? m.get(id) : os.get(id)));
export const all = async (store) => {
  const r = await tx(store, "readonly", (os, m) => (m ? [...m.values()] : os.getAll()));
  return (r || []).sort((a, b) => (b.updated || b.created || 0) - (a.updated || a.created || 0));
};
export const clearAll = async () => { for (const s of STORES) await tx(s, "readwrite", (os, m) => (m ? m.clear() : os.clear())); };

export const uid = (p) => `${p}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/* settings */
const SKEY = "umbra.settings";
export function loadSettings() { try { return JSON.parse(localStorage.getItem(SKEY)) || {}; } catch { return {}; } }
export function saveSettings(s) { localStorage.setItem(SKEY, JSON.stringify(s)); }
export const flag = (k, v) => { if (v === undefined) return localStorage.getItem(`umbra.${k}`) === "1"; localStorage.setItem(`umbra.${k}`, v ? "1" : "0"); };
export const lastCity = (id) => { try { if (id) localStorage.setItem("umbra.city", id); return localStorage.getItem("umbra.city"); } catch { return null; } };
