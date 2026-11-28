/*
  Sauvegarde persistante (IndexedDB, repli localStorage) : profil de méta-progression
  et options. Une seule entrée « profile » dans le magasin « save ».
*/
const DB = 'mollune', STORE = 'save', KEY = 'profile';

// Stockage local « sûr » : certains contextes (iframe isolée) interdisent localStorage
const ls = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* sauvegarde indisponible */ } },
  del(k) { try { localStorage.removeItem(k); } catch { /* idem */ } },
};

export const DEFAULT_OPTIONS = {
  master: 0.8, music: 0.5, sfx: 0.8,
  sensitivity: 1, reducedFx: false, showFps: true, quality: 'normal', // 'basse' | 'normal'
};

export function defaultProfile() {
  return {
    version: 1,
    petals: 0, // monnaie persistante 🌸
    threat: parseInt(ls.get('mollune.threat') || '0', 10), // reprise de l'ancienne menace
    runs: 0, wins: 0, bestThreat: 0, kills: 0,
    unlocked: [], // identifiants « type:id » achetés au dojo
    character: 'kaito',
    options: { ...DEFAULT_OPTIONS },
  };
}

function openDb() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) return reject(new Error('IndexedDB indisponible'));
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export const Save = {
  profile: null,
  async load() {
    let data = null;
    try {
      const db = await openDb();
      data = await new Promise((res, rej) => {
        setTimeout(() => rej(new Error('IndexedDB ne répond pas')), 3000);
        const r = db.transaction(STORE).objectStore(STORE).get(KEY);
        r.onsuccess = () => res(r.result || null);
        r.onerror = () => rej(r.error);
      });
    } catch {
      try { data = JSON.parse(ls.get('mollune.profile') || 'null'); } catch { data = null; }
    }
    const def = defaultProfile();
    this.profile = data ? { ...def, ...data, options: { ...def.options, ...(data.options || {}) } } : def;
    return this.profile;
  },
  async write() {
    const data = JSON.parse(JSON.stringify(this.profile));
    try {
      const db = await openDb();
      await new Promise((res, rej) => {
        const tx = db.transaction(STORE, 'readwrite');
        tx.objectStore(STORE).put(data, KEY);
        tx.oncomplete = res;
        tx.onerror = () => rej(tx.error);
      });
    } catch {
      ls.set('mollune.profile', JSON.stringify(data));
    }
  },
  async reset() {
    const opts = this.profile?.options;
    this.profile = defaultProfile();
    this.profile.threat = 0;
    if (opts) this.profile.options = opts;
    ls.del('mollune.threat');
    await this.write();
  },
};
