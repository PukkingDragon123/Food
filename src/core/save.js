/** Tiny IndexedDB key-value store with named object stores. */
const DB = 'crumbcraft';
const STORES = ['profile', 'dishes', 'photos', 'layout'];
let dbp = null;

function db() {
  if (dbp) return dbp;
  dbp = new Promise((res, rej) => {
    const r = indexedDB.open(DB, 2);
    r.onupgradeneeded = () => { for (const s of STORES) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s); };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}

async function tx(store, mode, fn) {
  const d = await db();
  return new Promise((res, rej) => {
    const t = d.transaction(store, mode);
    const s = t.objectStore(store);
    const out = fn(s);
    t.oncomplete = () => res(out && 'result' in out ? out.result : out);
    t.onerror = () => rej(t.error);
  });
}

export const save = {
  get: (store, key) => tx(store, 'readonly', (s) => s.get(key)),
  set: (store, key, val) => tx(store, 'readwrite', (s) => s.put(val, key)),
  del: (store, key) => tx(store, 'readwrite', (s) => s.delete(key)),
  all: async (store) => {
    const d = await db();
    return new Promise((res, rej) => {
      const out = [];
      const t = d.transaction(store, 'readonly');
      const req = t.objectStore(store).openCursor();
      req.onsuccess = () => { const c = req.result; if (c) { out.push({ key: c.key, value: c.value }); c.continue(); } else res(out); };
      req.onerror = () => rej(req.error);
    });
  },
};

/** Gzip-compress typed arrays for compact dish storage. */
export async function pack(u8) {
  const cs = new CompressionStream('gzip');
  const blob = await new Response(new Blob([u8]).stream().pipeThrough(cs)).blob();
  return new Uint8Array(await blob.arrayBuffer());
}
export async function unpack(u8) {
  const ds = new DecompressionStream('gzip');
  const blob = await new Response(new Blob([u8]).stream().pipeThrough(ds)).blob();
  return new Uint8Array(await blob.arrayBuffer());
}

/** Player profile with defaults. */
export class Profile {
  constructor() {
    this.data = { yen: 500, recipes: ['animal_cookies'], skills: {}, unlocked: {}, introDone: false, stats: {}, hedgehog: { bow: 'red' } };
  }
  async load() { const d = await save.get('profile', 'main').catch(() => null); if (d) Object.assign(this.data, d); return this; }
  async store() { await save.set('profile', 'main', this.data).catch(() => {}); }
  stat(k, n = 1) { this.data.stats[k] = (this.data.stats[k] || 0) + n; return this.data.stats[k]; }
}
