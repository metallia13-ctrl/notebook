'use strict';
/* StudyHub Notebook — 01-base.js
   Base: utilità, database, impostazioni, stato, testo e Markdown, AI, interfaccia comune, router, immagini, tag, collegamenti, ricerca, sincronizzazione, backup.
   I moduli si caricano in ordine (vedi index.html) e condividono le stesse variabili globali. */

/* =====================================================================
   StudyHub Notebook v1.0
   Notebook di studio: importazione da testo o PDF, formattazione con AI
   (Gemini o Claude), active recall (cloze, pagina bianca, domande) e
   ripetizione dilazionata SM-2.
   ===================================================================== */

const APP_VERSION = '5.44';
/* v5.13: ogni file dice la sua versione (la riga in cima a ogni file e, per lo stile e la pagina,
   --nb-css-ver e <meta name="nb-ver">). Qui c’è quella che serve: se su GitHub resta un file
   vecchio, l’app se ne accorge e lo dice, invece di funzionare a metà. */
(self.NB_FILE_VER = self.NB_FILE_VER || {})['01-base.js'] = '5.44';
const NB_FILE_WANT = {
  '01-base.js': '5.44', '02-notebook.js': '5.43', '03-flashcard.js': '5.43', '04-pdf.js': '5.32', '05-clinica.js': '5.44',
  '06-app.js': '5.44', '07-schemi.js': '5.13', '08-vie.js': '5.13', '09-cura.js': '5.44', '10-connessioni.js': '5.43', 'style.css': '5.44', 'index.html': '5.44'
};
const verNo = v => { const m = String(v || '').match(/(\d+)\.(\d+)/); return m ? +m[1] * 1000 + +m[2] : 0; };
function fileVersions() {
  const have = { ...(self.NB_FILE_VER || {}) };
  try { have['style.css'] = getComputedStyle(document.documentElement).getPropertyValue('--nb-css-ver').replace(/["'\s]/g, ''); } catch { have['style.css'] = ''; }
  have['index.html'] = document.querySelector('meta[name="nb-ver"]')?.content || '';
  return Object.keys(NB_FILE_WANT).map(f => ({ f, want: NB_FILE_WANT[f], have: have[f] || '' }));
}
// i file rimasti indietro; se un file è più nuovo di quello che 01-base.js si aspetta, è 01-base.js a essere vecchio
function fileVersionIssues() {
  const list = fileVersions();
  const old = list.filter(x => verNo(x.have) < verNo(x.want));
  const newer = list.filter(x => verNo(x.have) > verNo(x.want));
  if (newer.length) old.push({ f: '01-base.js', want: newer.map(x => x.have).sort((a, b) => verNo(b) - verNo(a))[0], have: APP_VERSION });
  return old.filter((x, i, a) => a.findIndex(y => y.f === x.f) === i);
}
// rilegge dalla rete tutti i file dell’app salvati per l’uso offline, poi ricarica
async function refreshAppFiles() {
  try {
    const keys = (await caches.keys()).filter(k => /^nb-.+-app$/.test(k));
    for (const k of keys) {
      const c = await caches.open(k);
      for (const req of await c.keys()) {
        try { const res = await fetch(req.url, { cache: 'reload' }); if (res.ok) await c.put(req, res); } catch { /* offline: resta la copia */ }
      }
    }
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) await reg.update();
  } catch { /* niente */ }
  location.reload();
}

/* v4.72: registro degli errori. Quello che va storto (errori del programma e messaggi rossi)
   resta annotato su questo dispositivo: lo vedi in Impostazioni → Backup e app e lo puoi copiare. */
const ErrLog = {
  KEY: 'nb-errlog',
  list() { try { const a = JSON.parse(localStorage.getItem(this.KEY) || '[]'); return Array.isArray(a) ? a : []; } catch { return []; } },
  add(k, msg, extra = '') {
    const m = String(msg || '').trim().slice(0, 400);
    if (!m) return;
    // rumore dei browser, non sono problemi dell’app
    if (/ResizeObserver loop|^Script error\.?$|AbortError|The play\(\) request was interrupted|NotAllowedError: play\(\)/i.test(m)) return;
    const a = this.list();
    const prev = a[a.length - 1];
    const now = Date.now();
    if (prev && prev.m === m && now - prev.t < 5000) { prev.n = (prev.n || 1) + 1; }
    else a.push({ t: now, k, m, x: String(extra || '').slice(0, 900), h: String(location.hash || '').slice(0, 120), v: APP_VERSION });
    try { localStorage.setItem(this.KEY, JSON.stringify(a.slice(-80))); } catch { /* spazio pieno */ }
  },
  clear() { try { localStorage.removeItem(this.KEY); } catch { /* niente */ } },
  recent(days = 7) { const from = Date.now() - days * 86400000; return this.list().filter(e => e.t >= from); }
};
window.addEventListener('error', e => { if (e && e.message) ErrLog.add('js', e.message, e.error && e.error.stack ? e.error.stack : `${String(e.filename || '').split('/').pop()}:${e.lineno}:${e.colno}`); });
window.addEventListener('unhandledrejection', e => { const r = e && e.reason; ErrLog.add('js', r && r.message ? r.message : String(r), r && r.stack ? r.stack : ''); });

// v4.01: Safari (iPad e iPhone) non sa ancora leggere un ReadableStream con “for await”.
// Il lettore PDF lo usa per prendere il testo delle pagine: senza questo, su iPad il testo
// dei PDF non si poteva selezionare e l’importazione si fermava con “undefined is not a function”.
if (typeof ReadableStream !== 'undefined' && typeof Symbol !== 'undefined' && Symbol.asyncIterator && !ReadableStream.prototype[Symbol.asyncIterator]) {
  const iter = async function* ({ preventCancel = false } = {}) {
    const reader = this.getReader();
    let done = false;
    try {
      for (;;) {
        const r = await reader.read();
        if (r.done) { done = true; return; }
        yield r.value;
      }
    } finally {
      if (!done && !preventCancel) { try { await reader.cancel(); } catch { /* niente */ } }
      try { reader.releaseLock(); } catch { /* niente */ }
    }
  };
  try {
    Object.defineProperty(ReadableStream.prototype, Symbol.asyncIterator, { value: iter, writable: true, configurable: true });
    if (!ReadableStream.prototype.values) Object.defineProperty(ReadableStream.prototype, 'values', { value: iter, writable: true, configurable: true });
  } catch { /* niente */ }
}
// v3.60: l’app aperta dentro Affianca per mostrare il lettore PDF completo
const EMBED = /[?&]embed=1\b/.test(location.search);
const DB_NAME = 'studyhub-notebook';
const CHUNK_CHARS = 12000;          // caratteri massimi per sezione dal testo incollato
const MAX_PDF_B64 = 24 * 1024 * 1024; // ~18 MB di PDF dopo la codifica base64

// v3.74: le librerie sono dentro l’app (cartella lib): non serve internet per usarle
const LIBS = {
  pdfjs: 'lib/pdf.min.mjs',
  pdfjsWorker: 'lib/pdf.worker.min.mjs',
  pdflib: 'lib/pdf-lib.min.js',
  jszip: 'lib/jszip.min.js',
  // solo se il browser è troppo vecchio per il lettore PDF nuovo
  pdfjsOld: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js',
  pdfjsOldWorker: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js'
};
const libUrl = p => new URL(p, document.baseURI).href;

/* ---------------------------------------------------------------------
   Utilità
   --------------------------------------------------------------------- */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeUrl = u => /^https?:\/\//i.test(String(u || '').trim()) ? String(u).trim() : '#';
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const sleep = ms => new Promise(r => setTimeout(r, ms));
// Gomma della penna: pulsante laterale tenuto premuto (S Pen) o estremità con la gomma
// (Staedtler Noris digital, penne Wacom e Surface). Vale per tutto il tratto.
// v5.20: nell’app Android lo dice anche Android (nativePenErases, 00-app.js)
const penErases = e => e.pointerType === 'pen' && ((e.buttons & 32) === 32 || e.button === 5 || (e.buttons & 2) === 2 || e.button === 2 || nativePenErases());
// Tocco con due dita = annulla, come nelle app di appunti (utile con Apple Pencil, che non ha gomma)
function twoFingerTap(el, onTap, when = () => true) {
  let t = null;
  el.addEventListener('touchstart', e => {
    if (e.touches.length === 2 && when()) t = { at: Date.now(), pts: [...e.touches].map(x => [x.clientX, x.clientY]), moved: false };
    else if (e.touches.length > 2) t = null;
  }, { passive: true });
  el.addEventListener('touchmove', e => {
    if (!t) return;
    [...e.touches].forEach((x, i) => { const p = t.pts[i]; if (p && Math.hypot(x.clientX - p[0], x.clientY - p[1]) > 12) t.moved = true; });
  }, { passive: true });
  el.addEventListener('touchend', e => {
    if (!t || e.touches.length) return;
    const ok = !t.moved && Date.now() - t.at < 350;
    t = null;
    if (ok) onTap();
  }, { passive: true });
}

function localDateStr(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function todayStr() { return localDateStr(new Date()); }
function addDays(dateStr, n) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return localDateStr(new Date(y, m - 1, d + n));
}
function dayDiff(from, to) {
  const [a1, a2, a3] = from.split('-').map(Number);
  const [b1, b2, b3] = to.split('-').map(Number);
  return Math.round((Date.UTC(b1, b2 - 1, b3) - Date.UTC(a1, a2 - 1, a3)) / 86400000);
}
function fmtDue(dateStr) {
  const d = dayDiff(todayStr(), dateStr);
  if (d < 0) return d === -1 ? 'ieri' : `${-d} giorni fa`;
  if (d === 0) return 'oggi';
  if (d === 1) return 'domani';
  if (d < 7) return `tra ${d} giorni`;
  const [y, m, dd] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, dd).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' });
}
function fmtInterval(days) {
  if (days <= 0) return 'Oggi';
  if (days < 30) return `${days} g`;
  if (days < 365) { const m = Math.round(days / 30); return m === 1 ? '1 mese' : `${m} mesi`; }
  const y = Math.round(days / 36.5) / 10;
  return y === 1 ? '1 anno' : `${String(y).replace('.', ',')} anni`;
}
function sleepAbortable(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(abortError());
    const t = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => { clearTimeout(t); reject(abortError()); }, { once: true });
  });
}
function abortError() { const e = new Error('Interrotto'); e.name = 'AbortError'; return e; }

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = resolve;
    s.onerror = () => reject(new Error(`Impossibile caricare ${src.split('/').pop()}. Controlla la connessione.`));
    document.head.appendChild(s);
  });
}

/* ---------------------------------------------------------------------
   Database (IndexedDB)
   --------------------------------------------------------------------- */
/* v3.60: più finestre dell’app insieme (il lettore PDF in Affianca, o due schede):
   ogni salvataggio avvisa le altre, che rileggono quei record e restano aggiornate,
   così nessuna sovrascrive le modifiche dell’altra con dati vecchi. */
const Live = {
  ch: null,
  me: Math.random().toString(36).slice(2),
  STORES: new Set(['notebooks', 'sections', 'cards', 'links', 'pdfs', 'images']),
  init() {
    if (typeof BroadcastChannel === 'undefined') return;
    try { this.ch = new BroadcastChannel('nb-live'); } catch { return; }
    this.ch.onmessage = e => this.receive(e.data);
  },
  tell(store, ids, del = false) {
    if (!this.ch || !this.STORES.has(store) || !ids.length) return;
    try { this.ch.postMessage({ from: this.me, store, ids, del }); } catch { /* niente */ }
  },
  async receive(m) {
    if (!m || m.from === this.me || !this.STORES.has(m.store) || !Array.isArray(state[m.store])) return;
    const list = state[m.store];
    if (m.del) state[m.store] = list.filter(x => !m.ids.includes(x.id));
    else {
      for (const id of m.ids) {
        let rec = null;
        try { rec = await DB.run(m.store, 'readonly', tx => tx.objectStore(m.store).get(id)); } catch { rec = null; }
        if (!rec) continue;
        const cur = state[m.store].find(x => x.id === id);
        // stesso oggetto di prima, aggiornato: chi lo sta usando vede subito i dati nuovi
        if (cur) { Object.keys(cur).forEach(k => { if (!(k in rec)) delete cur[k]; }); Object.assign(cur, rec); }
        else state[m.store].push(rec);
      }
    }
    if (!EMBED) { updateBadge(); scheduleSync(); }
    window.dispatchEvent(new CustomEvent('nb-live', { detail: m }));
  }
};
const DB = {
  db: null,
  open() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 10);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('notebooks')) db.createObjectStore('notebooks', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('sections')) {
          const s = db.createObjectStore('sections', { keyPath: 'id' });
          s.createIndex('notebookId', 'notebookId');
        }
        if (!db.objectStoreNames.contains('cards')) {
          const c = db.createObjectStore('cards', { keyPath: 'id' });
          c.createIndex('notebookId', 'notebookId');
          c.createIndex('sectionId', 'sectionId');
        }
        if (!db.objectStoreNames.contains('deleted')) db.createObjectStore('deleted', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('links')) db.createObjectStore('links', { keyPath: 'id' });
        // v5: PDF da leggere (metadati e annotazioni) e i loro file, solo su questo dispositivo
        if (!db.objectStoreNames.contains('pdfs')) db.createObjectStore('pdfs', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('pdfblobs')) db.createObjectStore('pdfblobs', { keyPath: 'id' });
        // v6: testo dei PDF per la ricerca, solo su questo dispositivo
        if (!db.objectStoreNames.contains('pdftext')) db.createObjectStore('pdftext', { keyPath: 'id' });
        // v7: com’era un elemento all’ultima sincronizzazione, per unire le modifiche di due dispositivi
        if (!db.objectStoreNames.contains('bases')) db.createObjectStore('bases', { keyPath: 'id' });
        // v8 (app 4.67): il testo riconosciuto con l’OCR nelle pagine scansionate (dalla 5.00 sincronizzato a gruppi di pagine)
        if (!db.objectStoreNames.contains('pdfocr')) db.createObjectStore('pdfocr', { keyPath: 'id' });
        // v9 (app 4.87): le versioni precedenti delle sezioni, solo su questo dispositivo
        // v10 (app 4.93): i file audio caricati per studiare (solo su questo dispositivo)
        if (!db.objectStoreNames.contains('sounds')) db.createObjectStore('sounds', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('versions')) {
          const v = db.createObjectStore('versions', { keyPath: 'id' });
          v.createIndex('secId', 'secId');
        }
        if (!db.objectStoreNames.contains('images')) {
          const im = db.createObjectStore('images', { keyPath: 'id' });
          im.createIndex('notebookId', 'notebookId');
        }
      };
      req.onsuccess = () => {
        this.db = req.result;
        // Se un’altra scheda aggiorna il database, questa si ricarica con la versione nuova
        this.db.onversionchange = () => { this.db.close(); location.reload(); };
        resolve();
      };
      req.onerror = () => reject(req.error);
      req.onblocked = () => reject(new Error('Database bloccato: chiudi le altre schede dell’app.'));
    });
  },
  run(stores, mode, fn) {
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction(stores, mode);
      let out;
      const r = fn(tx);
      if (r && 'onsuccess' in r) r.onsuccess = () => { out = r.result; };
      tx.oncomplete = () => resolve(out);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('Operazione annullata'));
    });
  },
  all(store) { return this.run(store, 'readonly', tx => tx.objectStore(store).getAll()); },
  async put(store, obj) {
    await SyncBase.keep(store, [obj]);
    return this.run(store, 'readwrite', tx => tx.objectStore(store).put(obj)).then(r => { Live.tell(store, [obj.id]); return r; });
  },
  del(store, id) { return this.run(store, 'readwrite', tx => tx.objectStore(store).delete(id)).then(r => { Live.tell(store, [id], true); return r; }); },
  // raw: scritture della sincronizzazione stessa, che non sono modifiche di questo dispositivo
  async bulkPut(store, arr, { raw = false } = {}) {
    if (!raw) await SyncBase.keep(store, arr);
    return this.run(store, 'readwrite', tx => { const st = tx.objectStore(store); arr.forEach(o => st.put(o)); }).then(r => { Live.tell(store, arr.map(o => o.id)); return r; });
  },
  removeMany(pairs) {
    const stores = [...new Set(pairs.map(p => p[0]))];
    if (!stores.length) return Promise.resolve();
    return this.run(stores, 'readwrite', tx => { pairs.forEach(([st, id]) => tx.objectStore(st).delete(id)); })
      .then(r => { stores.forEach(st => Live.tell(st, pairs.filter(p => p[0] === st).map(p => p[1]), true)); return r; });
  }
};

/* ---------------------------------------------------------------------
   Impostazioni (localStorage, solo su questo dispositivo)
   --------------------------------------------------------------------- */
const Settings = {
  KEY: 'nb-settings',
  defaults: {
    provider: 'gemini',
    geminiKey: '',
    geminiModel: 'gemini-flash-latest',
    geminiBackup: 'gemini-flash-lite-latest',
    claudeKey: '',
    claudeModel: 'claude-sonnet-5-5',
    pagesPerSection: 5,
    theme: 'dark',
    aiFormat: true,
    aiCloze: true,
    aiQuestions: true,
    syncUrl: '',
    syncSecret: '',
    newPerDay: 20,
    askNote: true,
    readFont: 'literata',
    readSize: 'm',
    readSpacing: 'normal',
    uiScale: 1.12,
    boardOpen: false,
    boardSize: 2.5,
    boardColor: 'ink',
    fpRecallMode: 'text',
    hwSize: 2.5,
    keepPdfImages: false,
    showImages: true,
    xmCards: true,
    studyhubUrl: '',
    srsAlgo: 'fsrs',
    fsrsRetention: 0.90,
    essentialMode: false,
    inkMargin: 'auto',
    lavagnaTheme: 'dark',
    lavagnaEngine: 'auto',
    lavagnaRatio: '16:9',
    lavagnaImgModel: ''
  },
  data: null,
  load() {
    try { this.data = { ...this.defaults, ...JSON.parse(localStorage.getItem(this.KEY) || '{}') }; }
    catch { this.data = { ...this.defaults }; }
  },
  save() {
    try { localStorage.setItem(this.KEY, JSON.stringify(this.data)); }
    catch { toast('Impossibile salvare le impostazioni su questo dispositivo', 'err'); }
  }
};
const S = () => Settings.data;

/* ---------------------------------------------------------------------
   Stato e dati
   --------------------------------------------------------------------- */
const state = { notebooks: [], sections: [], cards: [], images: [], links: [], pdfs: [], fromReview: false, cardReturn: '' };
const drafts = {};              // richiami "pagina bianca" non ancora valutati
let orderSeq = 0;
let importJob = null;
const importDraft = { nbId: '', groupId: '', src: 'text', text: '', title: '', pdf: null, split: 'every', rangesText: '', xmind: null, pack: null, topicLevel: 0, topicOff: new Set(), topicTitles: {}, topicGroups: true };
let cleanups = [];

// v3.89: stai scrivendo? Vale anche per i testi modificabili (nodi delle mappe, anteprima di Modifica), così le scorciatoie a un tasto non rubano le lettere
const isTyping = () => { const a = document.activeElement; return !!a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable); };
const nbById = id => state.notebooks.find(n => n.id === id);
const secById = id => state.sections.find(s => s.id === id);
// v4.80: le sezioni archiviate (es. le originali dopo un’unione) restano salvate e sincronizzate,
// ma non compaiono negli elenchi, nei ripassi, nelle ricerche e nei quiz: le trovi in 🗄 Archivio
const isArchived = s => !!(s && s.archived);
const liveSecs = () => state.sections.filter(s => !s.archived);
const secsOf = nbId => state.sections.filter(s => s.notebookId === nbId && !s.archived).sort((a, b) => a.order - b.order);
const archivedSecsOf = nbId => state.sections.filter(s => s.notebookId === nbId && s.archived).sort((a, b) => (b.archived || 0) - (a.archived || 0));
const isDue = s => !s.archived && !s.studyhub && !!(s.srs && s.srs.due && s.srs.due <= todayStr());
const addReviewsOf = s => (s && Array.isArray(s.addReviews) ? s.addReviews : []);
const isAddonDue = a => !!(a && a.srs && a.srs.due && a.srs.due <= todayStr());
const dueAddonsOf = (pool = state.sections) => {
  const out = [];
  for (const sec of pool) {
    if (sec.archived) continue;
    for (const addon of addReviewsOf(sec)) {
      if (isAddonDue(addon)) out.push({ sec, addon });
    }
  }
  return out.sort((a, b) => (a.addon.srs.due < b.addon.srs.due ? -1 : a.addon.srs.due > b.addon.srs.due ? 1 : 0));
};
const sortDue = (a, b) => (a.srs.due < b.srs.due ? -1 : a.srs.due > b.srs.due ? 1 : 0) || a.order - b.order;
// Macro-argomenti: elenco ordinato dentro il notebook, ogni sezione ne indica uno con groupId
const groupsOf = nb => (nb && Array.isArray(nb.groups) ? nb.groups : []);
const groupOf = sec => groupsOf(nbById(sec.notebookId)).find(g => g.id === sec.groupId) || null;
// un gruppo può stare dentro un altro gruppo
// v4.03: le cartelle funzionano come quelle del computer, una dentro l’altra senza limite di livelli
// (il numero serve solo a fermarsi su catene rotte o circolari)
const GROUP_MAX_DEPTH = 64;
// antenati di un gruppo, dal più esterno; si ferma su catene rotte o circolari
function groupAncestors(nb, g) {
  const out = [];
  if (!g) return out;
  const all = groupsOf(nb);
  const seen = new Set([g.id]);
  let cur = g;
  while (cur && cur.parentId && out.length < GROUP_MAX_DEPTH - 1) {
    const p = all.find(x => x.id === cur.parentId);
    if (!p || seen.has(p.id)) break;
    seen.add(p.id);
    out.unshift(p);
    cur = p;
  }
  return out;
}
const groupDepth = (nb, g) => groupAncestors(nb, g).length + 1;
const groupParent = (nb, g) => { const a = groupAncestors(nb, g); return a.length ? a[a.length - 1] : null; };
const topGroups = nb => groupsOf(nb).filter(g => !groupParent(nb, g));
const subGroups = (nb, g) => (g && groupDepth(nb, g) < GROUP_MAX_DEPTH ? groupsOf(nb).filter(x => x.id !== g.id && groupParent(nb, x)?.id === g.id) : []);
// il gruppo e tutti quelli dentro, a qualunque livello
const groupTreeIds = (nb, g) => { const ids = new Set([g.id]); subGroups(nb, g).forEach(x => groupTreeIds(nb, x).forEach(i => ids.add(i))); return ids; };
// quanti livelli scende un gruppo (1 se non ha sottoargomenti)
const groupHeight = (nb, g) => 1 + Math.max(0, ...subGroups(nb, g).map(x => groupHeight(nb, x)));
const groupWord = () => 'cartella';
function groupPathOf(sec) {
  const nb = nbById(sec.notebookId);
  const g = groupOf(sec);
  if (!g) return [];
  return [...groupAncestors(nb, g), g];
}
const groupPathText = sec => groupPathOf(sec).map(g => g.name).join(' › ');
// v4.03: mappe e pagine HTML caricate nella sezione (il file sta nell’archivio delle immagini)
const htmlsOf = sec => (sec && Array.isArray(sec.htmls) ? sec.htmls : []);
// una sezione fatta solo di mappe HTML, senza appunti
const htmlOnly = s => !!htmlsOf(s).length && !String(s.md || '').trim();
// Niente spoiler: una sezione si apre in Cloze se ha termini nascosti, altrimenti in Leggi
const openMode = s => (clozeOf(s) || ioMaskCount(s) ? 'cloze' : htmlOnly(s) ? 'html' : 'read');

function newSrs() { return { ef: 2.5, interval: 0, reps: 0, due: null, history: [] }; }

function newSection(nbId, { title, md, questions, source, groupId } = {}) {
  const now = Date.now();
  return {
    id: uid(),
    notebookId: nbId,
    title: (title || '').trim() || 'Senza titolo',
    md: md || '',
    questions: questions || [],
    source: source || '',
    order: now * 1000 + (orderSeq++ % 1000),
    created: now,
    updated: now,
    srs: newSrs(),
    needsFormat: false,
    groupId: groupId || null      // macro-argomento del notebook; la sezione è il micro-argomento
  };
}

/* ---------------------------------------------------------------------
   Cloze rimasti aperti: un cloze che comincia dentro un grassetto o
   un’evidenziatura deve chiudersi prima che questi finiscano, altrimenti
   “mangia” il testo fino al cloze successivo e lo rompe. Qui lo chiudo
   al punto giusto; un’apertura senza chiusura viene tolta.
   --------------------------------------------------------------------- */
function repairClozeLine(line) {
  if (line.indexOf('==') < 0) return line;
  // "==" finito dentro l’apertura di un’evidenziatura: {{u==|testo → {{u|testo
  line = line.replace(/\{\{(u[cafismygbpovrtlk]?|[cafismygbpovrtlk])==\|/g, '{{$1|');
  let out = '';
  let open = -1;        // dove si è aperto il cloze (in out)
  let boldAt = -1;      // dove si è aperto il grassetto
  const wraps = [];     // evidenziature aperte {{x|
  let dropWrap = 0;     // chiusure }} già fatte in anticipo, da saltare più avanti
  let dropBold = false;
  let inHint = false;
  const isTable = /^\s*\|/.test(line);
  // chiude il cloze; prima chiude ciò che si era aperto dentro, così niente si accavalla
  const closeCloze = () => {
    while (wraps.length && wraps[wraps.length - 1] > open) { wraps.pop(); out += '}}'; dropWrap++; }
    if (boldAt > open) { out += '**'; boldAt = -1; dropBold = true; }
    out += '==';
    open = -1;
    inHint = false;
  };
  let i = 0;
  while (i < line.length) {
    const ch = line[i];
    if (ch === '`') {
      const k = line.indexOf('`', i + 1);
      if (k > i) { out += line.slice(i, k + 1); i = k + 1; continue; }
    }
    if (line.startsWith('==', i) && line[i + 2] !== '=' && line[i - 1] !== '=') {
      const next = line[i + 2];
      const prev = line[i - 1];
      const nextOk = next && !/\s/.test(next);
      const prevOk = prev && !/\s/.test(prev);
      if (open < 0) {
        if (nextOk) { open = out.length; out += '=='; }
        else if (!prevOk) out += '=='; // "a == b": è un segno, non un cloze
        // altrimenti è una chiusura senza apertura: la tolgo
      } else if (prevOk) {
        closeCloze();
      } else if (nextOk) {
        // " ==parola" dentro un cloze aperto: il precedente non era stato chiuso
        const ws = (out.match(/\s+$/) || [''])[0];
        out = out.slice(0, out.length - ws.length);
        closeCloze();
        out += ws;
        open = out.length;
        out += '==';
      } else out += '==';
      i += 2;
      continue;
    }
    // inizio del suggerimento: ciò che si era aperto dentro il cloze si chiude prima
    if (open >= 0 && !inHint && line.startsWith('::', i)) {
      while (wraps.length && wraps[wraps.length - 1] > open) { wraps.pop(); out += '}}'; dropWrap++; }
      inHint = true;
      out += '::';
      i += 2;
      continue;
    }
    // separatore di cella: cloze ed evidenziature non passano da una cella all’altra
    if (isTable && ch === '|') {
      if (open >= 0) closeCloze();
      while (wraps.length) { wraps.pop(); out += '}}'; dropWrap++; }
      out += '|';
      i++;
      continue;
    }
    if (line.startsWith('**', i)) {
      if (boldAt < 0) {
        if (dropBold) { dropBold = false; i += 2; continue; }
        boldAt = out.length;
        out += '**';
      } else {
        if (open >= 0 && boldAt < open) closeCloze();
        boldAt = -1;
        out += '**';
      }
      i += 2;
      continue;
    }
    const w = /^\{\{(?:u[cafismygbpovrtlk]?|[cafismygbpovrtlk])\|/.exec(line.slice(i, i + 5));
    if (w) { wraps.push(out.length); out += w[0]; i += w[0].length; continue; }
    if (line.startsWith('}}', i)) {
      if (wraps.length) {
        const at = wraps.pop();
        if (open >= 0 && at < open) closeCloze();
        out += '}}';
      } else if (dropWrap > 0) dropWrap--;
      // altrimenti è una chiusura senza apertura: la tolgo
      i += 2;
      continue;
    }
    out += ch;
    i++;
  }
  // evidenziature rimaste aperte a fine riga
  while (wraps.length) { wraps.pop(); out += '}}'; }
  return out;
}
function repairClozes(md) {
  if (!md || md.indexOf('==') < 0) return md;
  let fence = false;
  return md.split('\n').map(l => {
    if (/^\s*```/.test(l)) { fence = !fence; return l; }
    return fence ? l : repairClozeLine(l);
  }).join('\n');
}


/* ---------------------------------------------------------------------
   Riparazione tabelle Markdown (NotebookLM / Gemini) e simboli LaTeX semplici
   --------------------------------------------------------------------- */
function hasBalancedClose(str, from, openTok, closeTok) {
  let depth = 1;
  for (let j = from; j < str.length; j++) {
    if (str.startsWith(openTok, j)) { depth++; j += openTok.length - 1; }
    else if (str.startsWith(closeTok, j)) { depth--; if (depth === 0) return true; j += closeTok.length - 1; }
  }
  return false;
}
function splitTableCellsRaw(line) {
  const parts = [];
  let cur = '';
  let inCode = false;
  let braceDepth = 0;
  let bracketDepth = 0;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '\\' && line[i + 1] === '|') { cur += '\\|'; i++; continue; }
    if (ch === '`') {
      if (inCode) { inCode = false; cur += ch; continue; }
      if (line.indexOf('`', i + 1) >= 0) { inCode = true; cur += ch; continue; }
    }
    if (!inCode) {
      if (line.startsWith('{{', i) && hasBalancedClose(line, i + 2, '{{', '}}')) { braceDepth++; cur += '{{'; i++; continue; }
      if (braceDepth > 0 && line.startsWith('}}', i)) { braceDepth--; cur += '}}'; i++; continue; }
      if (line.startsWith('[[', i) && hasBalancedClose(line, i + 2, '[[', ']]')) { bracketDepth++; cur += '[['; i++; continue; }
      if (bracketDepth > 0 && line.startsWith(']]', i)) { bracketDepth--; cur += ']]'; i++; continue; }
      if (ch === '|' && braceDepth === 0 && bracketDepth === 0) {
        parts.push(cur);
        cur = '';
        continue;
      }
    }
    cur += ch;
  }
  parts.push(cur);
  return parts;
}
const MD_TABLE_SEP_RE = /^\|?\s*:?-{2,}:?\s*(?:\|\s*:?-{2,}:?\s*)+\|?$/;
const isTableSepLine = l => MD_TABLE_SEP_RE.test(String(l || '').trim());
function parseTableSepCols(l) {
  let t = String(l || '').trim();
  if (t.startsWith('|')) t = t.slice(1);
  if (t.endsWith('|')) t = t.slice(0, -1);
  return t.split('|').map(c => c.trim());
}
function tableStartAt(lines, idx) {
  if (idx >= lines.length) return null;
  const t = lines[idx].trim();
  if (!t || t.indexOf('|') < 0 || /^(?:#{1,6}\s|>|```)/.test(t) || isTableSepLine(t)) return null;
  let j = idx + 1;
  while (j < lines.length && lines[j].trim() === '') j++;
  if (j < lines.length && isTableSepLine(lines[j])) return { sepIdx: j, cols: parseTableSepCols(lines[j]).length };
  return null;
}
function parseTableHeaderCells(rawLines, cols) {
  const joined = rawLines.map(l => l.trim()).filter(Boolean).join(' ');
  const parts = splitTableCellsRaw(joined);
  if (parts.length && parts[0].trim() === '') parts.shift();
  if (parts.length && parts[parts.length - 1].trim() === '') parts.pop();
  const cells = parts.map(c => c.trim());
  while (cells.length < cols) cells.push('');
  return cells.slice(0, cols);
}
function repairMarkdownTables(md) {
  if (!md || md.indexOf('|') < 0) return md;
  const lines = String(md).replace(/\r\n?/g, '\n').split('\n');
  const out = [];
  let i = 0;
  let inFence = false;
  const n = lines.length;
  while (i < n) {
    const line = lines[i];
    if (/^\s*```/.test(line)) { inFence = !inFence; out.push(line); i++; continue; }
    if (inFence) { out.push(line); i++; continue; }

    let start = tableStartAt(lines, i);
    const hdrStart = i;
    if (!start && line.trim().startsWith('|') && !isTableSepLine(line)) {
      let k = i + 1, nonEmpty = 1;
      while (k < n && nonEmpty <= 5) {
        const kt = lines[k].trim();
        if (kt === '') { k++; continue; }
        if (isTableSepLine(kt)) {
          const colsTry = parseTableSepCols(kt).length;
          const hdrTry = parseTableHeaderCells(lines.slice(i, k), colsTry);
          if (hdrTry.filter(Boolean).length >= 2) start = { sepIdx: k, cols: colsTry };
          break;
        }
        if (!kt.startsWith('|')) break;
        nonEmpty++;
        k++;
      }
    }
    if (!start) { out.push(line); i++; continue; }

    const { sepIdx, cols } = start;
    const sepLine = lines[sepIdx].trim();
    const hdrLines = lines.slice(hdrStart, sepIdx);
    let k = sepIdx + 1;
    const bodyRaw = [];
    const hadBlankBetweenHdrSep = sepIdx > hdrStart + 1;
    let hadBlankInBody = false;

    while (k < n) {
      const cur = lines[k];
      const ct = cur.trim();
      if (ct === '') {
        let m = k + 1;
        while (m < n && lines[m].trim() === '') m++;
        if (m >= n) break;
        const nt = lines[m].trim();
        if (tableStartAt(lines, m)) break;
        if (nt.startsWith('|') && !isTableSepLine(nt)) {
          hadBlankInBody = true;
          bodyRaw.push('');
          k = m;
          continue;
        }
        break;
      }
      if (/^(?:#{1,6}\s|```|>|(?:[-*_]\s*){3,}$)/.test(ct)) break;
      if (isTableSepLine(ct)) break;
      if (k > sepIdx + 1 && tableStartAt(lines, k)) break;

      if (ct.indexOf('|') >= 0) { bodyRaw.push(cur); k++; continue; }

      // Riga senza '|' che continua la cella precedente
      let prevNonEmpty = '';
      for (let p = bodyRaw.length - 1; p >= 0; p--) {
        if (bodyRaw[p].trim()) { prevNonEmpty = bodyRaw[p].trim(); break; }
      }
      if (prevNonEmpty && !prevNonEmpty.endsWith('|')) {
        let hasMorePipe = false;
        for (let m = k + 1; m < Math.min(n, k + 5); m++) {
          const mt = lines[m].trim();
          if (mt === '' || /^(?:#{1,6}\s|```)/.test(mt)) break;
          if (mt.indexOf('|') >= 0) { hasMorePipe = true; break; }
        }
        if (hasMorePipe) { bodyRaw.push(cur); k++; continue; }
      }
      break;
    }

    // Se la tabella è già perfettamente valida, la lasciamo intatta carattere per carattere
    let alreadyClean = !hadBlankBetweenHdrSep && !hadBlankInBody && hdrLines.length === 1;
    if (alreadyClean) {
      for (const bl of bodyRaw) {
        const bt = bl.trim();
        if (bt === '|') { alreadyClean = false; break; }
        const parts = splitTableCellsRaw(bt);
        if (parts.length > 1 && parts[0].trim() === '') parts.shift();
        if (parts.length > 1 && parts[parts.length - 1].trim() === '') parts.pop();
        if (parts.length !== cols) { alreadyClean = false; break; }
      }
    }
    if (alreadyClean) {
      for (let p = hdrStart; p < k; p++) out.push(lines[p]);
      i = k;
      continue;
    }

    const hdrCells = parseTableHeaderCells(hdrLines, cols);
    const sepCells = parseTableSepCols(sepLine);
    const rows = [];
    let curRow = [];
    let awaitingClose = false;
    const flushRow = () => {
      if (curRow.length) {
        while (curRow.length < cols) curRow.push('');
        rows.push(curRow.slice(0, cols));
        curRow = [];
      }
      awaitingClose = false;
    };
    const appendCellText = (txt) => {
      if (!txt) return;
      const sepJoin = /^[-*•]\s+/.test(txt) ? '<br>' : ' ';
      curRow[curRow.length - 1] = curRow[curRow.length - 1] ? `${curRow[curRow.length - 1]}${sepJoin}${txt}` : txt;
    };

    for (const bl of bodyRaw) {
      let bt = bl.trim();
      if (!bt) continue;

      if (awaitingClose) {
        if (bt === '|') { flushRow(); continue; }
        if (/^\|\s*\|/.test(bt)) {
          // Il primo '|' chiude la riga precedente, il secondo apre la riga successiva
          flushRow();
          bt = bt.slice(1).trimStart();
        } else if (bt.startsWith('|')) {
          flushRow();
        } else {
          if (bt.indexOf('|') < 0) { appendCellText(bt); continue; }
          const parts = splitTableCellsRaw(bt);
          if (parts[0].trim()) appendCellText(parts[0].trim());
          flushRow();
          const rest = parts.slice(1).join('|').trim();
          if (!rest) continue;
          bt = rest.startsWith('|') ? rest : `|${rest}`;
        }
      }

      if (bt === '|') { if (curRow.length) flushRow(); continue; }

      const startsPipe = bt.startsWith('|');
      const rawParts = splitTableCellsRaw(bt);
      const endsPipe = rawParts.length > 1 && rawParts[rawParts.length - 1].trim() === '';

      if (!startsPipe) {
        if (curRow.length) {
          if (rawParts.length === 1) { appendCellText(bt); continue; }
          if (rawParts[0].trim()) appendCellText(rawParts[0].trim());
          const rem = endsPipe ? rawParts.slice(1, -1) : rawParts.slice(1);
          for (const c of rem) {
            if (curRow.length === cols) flushRow();
            curRow.push(c.trim());
          }
          if (curRow.length >= cols) {
            if (endsPipe) flushRow();
            else awaitingClose = true;
          }
          continue;
        }
        const cells = (endsPipe ? rawParts.slice(0, -1) : rawParts).map(c => c.trim());
        if (cells.length >= cols) rows.push(cells.slice(0, cols));
        else curRow = cells;
        continue;
      }

      const cells = (endsPipe ? rawParts.slice(1, -1) : rawParts.slice(1)).map(c => c.trim());
      if (!curRow.length && endsPipe && cells.length === cols) {
        rows.push(cells);
        continue;
      }
      for (let idxC = 0; idxC < cells.length; idxC++) {
        const c = cells[idxC];
        if (curRow.length === cols) {
          if (c === '' && idxC === 0) { flushRow(); continue; }
          flushRow();
        }
        curRow.push(c);
      }
      if (curRow.length >= cols) {
        if (endsPipe) flushRow();
        else awaitingClose = true;
      }
    }
    if (curRow.length) flushRow();

    const fmtRow = arr => `| ${arr.map(c => c.replace(/\n/g, '<br>')).join(' | ')} |`;
    out.push(fmtRow(hdrCells));
    out.push(`| ${sepCells.join(' | ')} |`);
    rows.forEach(r => out.push(fmtRow(r)));
    i = k;
  }
  return out.join('\n');
}

const TEX_SYM = {
  rightarrow: '→', to: '→', Rightarrow: '⇒', implies: '⇒',
  leftarrow: '←', gets: '←', Leftarrow: '⇐',
  leftrightarrow: '↔', Leftrightarrow: '⇔', iff: '⇔', rightleftharpoons: '⇌',
  uparrow: '↑', downarrow: '↓', updownarrow: '↕', nearrow: '↗', searrow: '↘',
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', Delta: 'Δ', epsilon: 'ε', varepsilon: 'ε',
  zeta: 'ζ', eta: 'η', theta: 'θ', iota: 'ι', kappa: 'κ', lambda: 'λ', mu: 'μ', nu: 'ν',
  xi: 'ξ', pi: 'π', rho: 'ρ', sigma: 'σ', Sigma: 'Σ', tau: 'τ', upsilon: 'υ',
  phi: 'φ', varphi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω', Omega: 'Ω',
  pm: '±', mp: '∓', times: '×', cdot: '·', div: '÷',
  le: '≤', leq: '≤', ge: '≥', geq: '≥', neq: '≠', ne: '≠',
  approx: '≈', sim: '∼', equiv: '≡', propto: '∝', infty: '∞',
  circ: '°', degree: '°', bullet: '•', dots: '…', ldots: '…', in: '∈', notin: '∉', lt: '<', gt: '>'
};
const SUP_MAP = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '+': '⁺', '-': '⁻', '=': '⁼', '(': '⁽', ')': '⁾', n: 'ⁿ', i: 'ⁱ' };
const SUB_MAP = { '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄', '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉', '+': '₊', '-': '₋', '=': '₌', '(': '₍', ')': '₎' };
function mapUniScript(str, map) {
  let out = '';
  for (const ch of str) { if (!map[ch]) return null; out += map[ch]; }
  return out;
}
function cleanSimpleTexLine(line) {
  if (line.indexOf('$') < 0) return line;
  // Protegge gli span di codice inline `...`
  const parts = line.split(/(`[^`]*`)/g);
  return parts.map((seg, idx) => {
    if (idx % 2 === 1 || seg.indexOf('$') < 0) return seg;
    return seg.replace(/(?<!\$)\$(?!\$)([^$\n]{1,120})(?<!\$)\$(?!\$)/g, (m, inner) => {
      // Non tocca valute come "$5 e $10": richiede un comando \... oppure ^ / _
      if (!/[\\^_]/.test(inner)) return m;
      let s = inner.trim();
      s = s.replace(/\\(?:text|mathrm|mathbf|mathit)\{([^{}]*)\}/g, '$1');
      let ok = true;
      s = s.replace(/\\([a-zA-Z]+)\b/g, (mm, cmd) => {
        if (Object.prototype.hasOwnProperty.call(TEX_SYM, cmd)) return TEX_SYM[cmd];
        ok = false;
        return mm;
      });
      if (!ok) return m;
      s = s.replace(/\^\{([^{}]+)\}|\^([0-9+\-ni])/g, (mm, g1, g2) => {
        const rep = mapUniScript(g1 || g2, SUP_MAP);
        if (rep === null) { ok = false; return mm; }
        return rep;
      });
      s = s.replace(/_\{([^{}]+)\}|_([0-9+\-])/g, (mm, g1, g2) => {
        const rep = mapUniScript(g1 || g2, SUB_MAP);
        if (rep === null) { ok = false; return mm; }
        return rep;
      });
      if (!ok || /[\\{}]/.test(s)) return m;
      return s.replace(/\s+/g, ' ').trim();
    });
  }).join('');
}
function cleanSimpleTex(md) {
  if (!md || md.indexOf('$') < 0) return md;
  let fence = false;
  return String(md).split('\n').map(l => {
    if (/^\s*```/.test(l)) { fence = !fence; return l; }
    return fence ? l : cleanSimpleTexLine(l);
  }).join('\n');
}


/* ---------------------------------------------------------------------
   v4.43: Schemi ASCII (NotebookLM / Gemini) — rilevamento, isolamento in
   blocco dedicato ```ascii e protezione durante il rendering Markdown.
   --------------------------------------------------------------------- */
const ASCII_BOX_RE = /[\u2500-\u257F]/;
const ASCII_TREE_START_RE = /^\s*[├└│┌┐┘┬┴┼╠╚║╔╗╝─═]/;
const ASCII_PURE_BORDER_RE = /^\s*\+(?:[-=]{2,}\+)+\s*$/;
const ASCII_PURE_CONN_RE = /^\s*(?:[|│║v^▼▲↓↑/\\]\s*)+$/;
const ASCII_ARROW_RE = /(?:---+>|===+>|<-+---|<-+===|──+[►▶>]|<──+)/;

function isAsciiDiagLine(line) {
  const t = String(line || '').trim();
  if (!t || /^#{1,6}\s/.test(t) || isTableSepLine(t)) return false;
  if (ASCII_BOX_RE.test(line)) return true;
  if (ASCII_PURE_BORDER_RE.test(line)) return true;
  return false;
}
function isAsciiWeakLine(line) {
  const t = String(line || '').trim();
  if (!t || /^#{1,6}\s/.test(t) || isTableSepLine(t)) return false;
  if (ASCII_PURE_CONN_RE.test(line)) return true;
  if (ASCII_ARROW_RE.test(line)) return true;
  if (/^\s*\|.*\|\s*$/.test(line) && !/^\s*\|[^|]*\|[^|]*\|/.test(line)) return true;
  if (/^\s*\|.*\|\s*$/.test(line) && /\|\s{2,}\|/.test(line)) return true;
  if (/^\s*\[[^\]\n]{1,60}\](?:\s*(?:[-─=]*[>►▶→]|<[-─=]*)\s*\[[^\]\n]{1,60}\])*\s*$/.test(line)) return true;
  return false;
}
function isAsciiTreeRootLine(line) {
  const t = String(line || '').trim();
  if (!t || t.length > 90 || t.endsWith(':')) return false;
  if (/^(?:#{1,6}\s|[-*•]\s|\d+[.)]\s|>|\||```)/.test(t)) return false;
  if (t.endsWith('.') && t.length > 45) return false;
  return true;
}
function isAsciiContentText(text) {
  const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n').filter(l => l.trim());
  if (lines.length < 2) return false;
  const strong = lines.filter(isAsciiDiagLine).length;
  if (strong >= 2) return true;
  const conn = lines.filter(l => ASCII_PURE_CONN_RE.test(l)).length;
  const weak = lines.filter(isAsciiWeakLine).length;
  return (strong >= 1 && (conn >= 1 || lines.some(l => ASCII_TREE_START_RE.test(l)))) || (conn >= 1 && weak >= 3);
}
function isEditableCodeBlockRaw(raw) {
  const t = String(raw || '').trim();
  const m = t.match(/^(`{3,})([^\n]*)\n[\s\S]*\n\1\s*$/);
  if (!m) return false;
  return m[2].trim().toLowerCase() !== 'html';
}
function parseFencedBlock(raw) {
  const t = String(raw || '').replace(/\r\n?/g, '\n').trim();
  const m = t.match(/^(`{3,})([^\n]*)\n([\s\S]*?)\n?\1\s*$/);
  if (!m) return null;
  return { fence: m[1], lang: m[2].trim(), body: m[3] };
}
function repairAsciiDiagrams(md) {
  if (!md) return md;
  const lines = String(md).replace(/\r\n?/g, '\n').split('\n');
  const n = lines.length;
  const out = [];
  let i = 0;

  while (i < n) {
    const line = lines[i];

    // 1) Blocco recintato ``` esistente: garantisce righe vuote prima/dopo (blocco indipendente)
    const fm = line.match(/^(\s*`{3,})(.*)$/);
    if (fm) {
      const fenceTicks = fm[1].trim();
      const lang = fm[2].trim();
      const closeRe = new RegExp(`^\\s*${fenceTicks.replace(/`/g, '\\`')}\\s*$`);
      let j = i + 1;
      while (j < n && !closeRe.test(lines[j])) j++;
      const blockLines = lines.slice(i, Math.min(n, j + 1));
      if (out.length && out[out.length - 1].trim() !== '') out.push('');
      const innerLines = j < n ? blockLines.slice(1, -1) : blockLines.slice(1);
      if (!lang && isAsciiContentText(innerLines.join('\n'))) {
        blockLines[0] = `${fenceTicks}ascii`;
      }
      out.push(...blockLines);
      if (j + 1 < n && lines[j + 1].trim() !== '') out.push('');
      i = j + 1;
      continue;
    }

    // 2) Salta intatte le tabelle Markdown GFM
    if (line.indexOf('|') >= 0 && tableStartAt(lines, i)) {
      out.push(line);
      i++;
      while (i < n && (lines[i].trim() === '' || lines[i].indexOf('|') >= 0)) {
        if (lines[i].trim() === '' && (i + 1 >= n || lines[i + 1].indexOf('|') < 0)) break;
        out.push(lines[i]);
        i++;
      }
      continue;
    }

    // 3) Schema ASCII senza recinzione ```: rileva e isola come blocco ```ascii autonomo
    let diagStart = -1;
    if (isAsciiDiagLine(line) || isAsciiWeakLine(line)) {
      diagStart = i;
    } else if (isAsciiTreeRootLine(line) && i + 1 < n && (ASCII_TREE_START_RE.test(lines[i + 1]) || ASCII_PURE_CONN_RE.test(lines[i + 1])) && !/^\s*[┌╔+]/.test(lines[i + 1])) {
      diagStart = i;
    }

    if (diagStart >= 0) {
      let j = diagStart;
      let strongCount = 0;
      let boxCount = 0;
      const rawBlock = [];
      while (j < n) {
        const cur = lines[j];
        if (/^\s*`{3,}/.test(cur)) break;
        if (j === diagStart && !isAsciiDiagLine(cur) && !isAsciiWeakLine(cur)) {
          rawBlock.push(cur);
          j++;
          continue;
        }
        if (cur.trim() === '') {
          if (j + 1 < n && (isAsciiDiagLine(lines[j + 1]) || (strongCount > 0 && isAsciiWeakLine(lines[j + 1])))) {
            const prevL = rawBlock[rawBlock.length - 1] || '';
            const nextL = lines[j + 1];
            if (ASCII_BOX_RE.test(prevL) || ASCII_BOX_RE.test(nextL) || ASCII_PURE_BORDER_RE.test(prevL) || ASCII_PURE_BORDER_RE.test(nextL) || ASCII_PURE_CONN_RE.test(nextL)) {
              rawBlock.push('');
              j++;
              continue;
            }
          }
          break;
        }
        if (isAsciiDiagLine(cur)) {
          strongCount++;
          if (ASCII_BOX_RE.test(cur) || ASCII_PURE_BORDER_RE.test(cur)) boxCount++;
          rawBlock.push(cur);
          j++;
          continue;
        }
        if (isAsciiWeakLine(cur)) {
          if (isTableSepLine(cur)) break;
          rawBlock.push(cur);
          j++;
          continue;
        }
        const prevL = rawBlock[rawBlock.length - 1] || '';
        const prevIsDown = ASCII_PURE_CONN_RE.test(prevL) || /[▼▲↓↑│║]\s*$/.test(prevL);
        if (strongCount > 0 && prevIsDown && cur.trim().length <= 80 && !/^(?:#{1,6}\s|[-*•]\s|\d+[.)]\s)/.test(cur.trim())) {
          const nextIsDiag = j + 1 < n && (isAsciiDiagLine(lines[j + 1]) || isAsciiWeakLine(lines[j + 1]));
          if (nextIsDiag || /^\s{2,}/.test(cur) || ASCII_PURE_CONN_RE.test(prevL)) {
            rawBlock.push(cur);
            j++;
            continue;
          }
        }
        break;
      }

      while (rawBlock.length && rawBlock[rawBlock.length - 1].trim() === '') { rawBlock.pop(); j--; }
      const nonEmpty = rawBlock.filter(l => l.trim() !== '');
      const hasConn = nonEmpty.some(l => ASCII_TREE_START_RE.test(l) || ASCII_PURE_BORDER_RE.test(l) || ASCII_PURE_CONN_RE.test(l));
      const isValidDiag = nonEmpty.length >= 2 && (
        boxCount >= 2 ||
        (strongCount >= 1 && hasConn) ||
        (nonEmpty.filter(l => ASCII_PURE_CONN_RE.test(l)).length >= 1 && nonEmpty.filter(isAsciiWeakLine).length >= 3)
      );

      if (isValidDiag) {
        let finalBlock = rawBlock;
        if (rawBlock.length >= 3) {
          let oddAllBlank = true, evenAllNonBlank = true;
          for (let k = 0; k < rawBlock.length; k++) {
            if (k % 2 === 1 && rawBlock[k].trim() !== '') oddAllBlank = false;
            if (k % 2 === 0 && rawBlock[k].trim() === '') evenAllNonBlank = false;
          }
          if (oddAllBlank && evenAllNonBlank) finalBlock = rawBlock.filter(l => l.trim() !== '');
        }
        if (out.length && out[out.length - 1].trim() !== '') out.push('');
        out.push('```ascii');
        out.push(...finalBlock);
        out.push('```');
        if (j < n && lines[j].trim() !== '') out.push('');
        i = j;
        continue;
      }
    }

    out.push(line);
    i++;
  }
  return out.join('\n');
}

function htmlClipboardToMd(html, { any = false } = {}) {
  if (!html || (!any && !/<(?:table|pre)\b/i.test(html))) return null;
  let doc;
  try { doc = new DOMParser().parseFromString(html, 'text/html'); } catch { return null; }
  const body = doc && doc.body;
  if (!body || (!any && !body.querySelector('table, pre'))) return null;

  const cleanText = s => String(s || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ');
  const inline = node => {
    let out = '';
    node.childNodes.forEach(n => {
      if (n.nodeType === 3) { out += cleanText(n.nodeValue); return; }
      if (n.nodeType !== 1) return;
      const tag = n.tagName;
      if (/^(SCRIPT|STYLE|SVG|BUTTON|NOSCRIPT)$/.test(tag)) return;
      if (tag === 'BR') { out += '<br>'; return; }
      const inner = inline(n);
      if (tag === 'STRONG' || tag === 'B') { const t = inner.trim(); if (t) out += ` **${t}** `; return; }
      if (tag === 'EM' || tag === 'I') { const t = inner.trim(); if (t) out += ` *${t}* `; return; }
      if (tag === 'S' || tag === 'DEL' || tag === 'STRIKE') { const t = inner.trim(); if (t) out += ` ~~${t}~~ `; return; }
      if (tag === 'CODE') { const t = n.textContent.trim(); if (t) out += ` \`${t}\` `; return; }
      if (tag === 'SUP' || tag === 'SUB') {
        const t = inner.trim();
        // Salta eventuali chip di citazione numerici vuoti o puramente di NotebookLM
        if (!t) return;
        out += `<${tag.toLowerCase()}>${t}</${tag.toLowerCase()}>`;
        return;
      }
      if (tag === 'A') {
        const t = inner.trim();
        const href = (n.getAttribute('href') || '').trim();
        out += href && /^https?:\/\//i.test(href) && t && t !== href ? `[${t}](${href})` : t;
        return;
      }
      if (tag === 'LI') { const t = inner.trim(); if (t) out += `<br>• ${t}`; return; }
      if (/^(P|DIV)$/.test(tag)) { const t = inner.trim(); if (t) out += `<br>${t}`; return; }
      out += inner;
    });
    return out;
  };
  const cellText = td => inline(td)
    .replace(/(?:<br>\s*)+/g, '<br>')
    .replace(/^(?:<br>)+|(?:<br>)+$/g, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\|/g, '\\|')
    .trim();
  const tableToMd = tbl => {
    const trs = [...tbl.querySelectorAll('tr')];
    const rows = trs.map(tr => [...tr.children].filter(c => c.tagName === 'TH' || c.tagName === 'TD').map(cellText)).filter(r => r.length);
    if (!rows.length) return '';
    const w = Math.max(...rows.map(r => r.length));
    rows.forEach(r => { while (r.length < w) r.push(''); });
    const fmt = r => `| ${r.join(' | ')} |`;
    return [fmt(rows[0]), `|${' --- |'.repeat(w)}`, ...rows.slice(1).map(fmt)].join('\n');
  };
  const listToMd = (list, pad = '') => {
    const ordered = list.tagName === 'OL';
    let idx = +(list.getAttribute('start') || 1);
    const out = [];
    [...list.children].forEach(li => {
      if (li.tagName !== 'LI') return;
      const clone = li.cloneNode(true);
      const subs = [...clone.querySelectorAll(':scope > ul, :scope > ol')];
      subs.forEach(s => s.remove());
      const marker = ordered ? `${idx++}. ` : '- ';
      const txt = inline(clone).replace(/<br>/g, ' ').replace(/\s+/g, ' ').trim();
      let line = `${pad}${marker}${txt}`;
      subs.forEach(s => { line += `\n${listToMd(s, pad + ' '.repeat(marker.length))}`; });
      out.push(line);
    });
    return out.join('\n');
  };
  const blocks = [];
  const walk = parent => {
    let inlineBuf = '';
    const flushBuf = () => {
      const t = inlineBuf.replace(/<br>/g, '\n').replace(/[ \t]{2,}/g, ' ').trim();
      if (t) blocks.push(t);
      inlineBuf = '';
    };
    parent.childNodes.forEach(n => {
      if (n.nodeType === 3) { inlineBuf += cleanText(n.nodeValue); return; }
      if (n.nodeType !== 1) return;
      const tag = n.tagName;
      if (/^(SCRIPT|STYLE|SVG|BUTTON|NOSCRIPT)$/.test(tag)) return;
      if (/^(SPAN|STRONG|B|EM|I|U|S|DEL|CODE|A|SUP|SUB|BR)$/.test(tag)) { inlineBuf += inline(n); return; }
      flushBuf();
      if (tag === 'TABLE') { const t = tableToMd(n); if (t) blocks.push(t); }
      else if (/^H[1-6]$/.test(tag)) { const t = inline(n).replace(/<br>/g, ' ').replace(/\s+/g, ' ').trim(); if (t) blocks.push(`${'#'.repeat(+tag[1])} ${t}`); }
      else if (tag === 'UL' || tag === 'OL') { const t = listToMd(n); if (t) blocks.push(t); }
      else if (tag === 'BLOCKQUOTE') { const t = inline(n).replace(/<br>/g, '\n').trim(); if (t) blocks.push(t.split('\n').map(l => `> ${l.trim()}`).join('\n')); }
      else if (tag === 'HR') blocks.push('---');
      else if (tag === 'PRE') { const rawPre = n.textContent.replace(/\r\n?/g, '\n').replace(/^\n+|\n+$/g, ''); if (rawPre) blocks.push(`\`\`\`${isAsciiContentText(rawPre) ? 'ascii' : ''}\n${rawPre}\n\`\`\``); }
      else if (tag === 'P') { const t = inline(n).replace(/<br>/g, '\n').replace(/[ \t]{2,}/g, ' ').trim(); if (t) blocks.push(t); }
      else walk(n);
    });
    flushBuf();
  };
  walk(body);
  const res = blocks.join('\n\n').replace(/\n{3,}/g, '\n\n').trim();
  return res ? cleanSimpleTex(repairMarkdownTables(repairAsciiDiagrams(res))) : null;
}

function normalizePastedMarkdown(clipboardData) {
  if (!clipboardData) return null;
  const plain = clipboardData.getData('text/plain') || '';
  const html = clipboardData.getData('text/html') || '';
  const plainHasMdTable = /(?:^|\n)\|?\s*:?-{2,}:?\s*(?:\|\s*:?-{2,}:?\s*)+\|?(?:\n|$)/.test(plain);
  const plainHasFence = /(?:^|\n)\s*`{3,}/.test(plain);
  // Se l'HTML contiene una tabella o un blocco <pre> (schema ASCII da NotebookLM) non già recintato nel testo semplice, converti l'HTML
  if (html && ((/<table\b/i.test(html) && !plainHasMdTable) || (/<pre\b/i.test(html) && !plainHasFence))) {
    const converted = htmlClipboardToMd(html);
    if (converted) return converted;
  }
  if (!plain) return null;
  const fixed = cleanSimpleTex(repairMarkdownTables(repairAsciiDiagrams(plain)));
  return fixed !== plain ? fixed : null;
}

function normalizeSectionMd(md) {
  let cur = String(md || '');
  for (let pass = 0; pass < 3; pass++) {
    const next = cleanSimpleTex(repairMarkdownTables(repairAsciiDiagrams(repairClozes(cur))));
    if (next === cur) break;
    cur = next;
  }
  return cur;
}

async function saveSection(sec) {
  if (typeof sec.md === 'string') sec.md = normalizeSectionMd(sec.md);
  // v4.87: il motivo di una modifica (per la cronologia) non si salva nella sezione
  const why = sec._why;
  delete sec._why;
  try { await secVersionAuto(sec, why); } catch { /* la cronologia non deve mai bloccare un salvataggio */ }
  sec.updated = Date.now();
  await DB.put('sections', sec);
  const i = state.sections.findIndex(s => s.id === sec.id);
  if (i < 0) state.sections.push(sec); else state.sections[i] = sec;
  if (typeof RecentSecs !== 'undefined') RecentSecs.edit(sec.id, sec.updated);
  updateBadge();
  scheduleSync();
}
async function saveNotebook(nb) {
  nb.updated = Date.now();
  await DB.put('notebooks', nb);
  const i = state.notebooks.findIndex(n => n.id === nb.id);
  if (i < 0) state.notebooks.push(nb); else state.notebooks[i] = nb;
  scheduleSync();
}
/* =====================================================================
   v4.87: cronologia delle versioni delle sezioni (solo su questo dispositivo)
   Prima di una modifica importante si conserva il testo di prima: unioni,
   riformattazioni con l’AI, ripetizioni tolte, ripristini, eliminazioni, e
   in generale la prima modifica di ogni “sessione” (ogni 20 minuti) o una
   modifica grande. Si apre da 🕘 Versioni nella sezione.
   ===================================================================== */
const VER_MAX = 40;
const verLast = new Map();
const verGet = id => DB.run('versions', 'readonly', tx => tx.objectStore('versions').get(id));
const secGetDb = id => DB.run('sections', 'readonly', tx => tx.objectStore('sections').get(id));
function versionsOf(secId) {
  return DB.run('versions', 'readonly', tx => tx.objectStore('versions').index('secId').getAll(secId)).then(l => (l || []).sort((a, b) => b.at - a.at));
}
function versionsAll() { return DB.all('versions').then(l => (l || []).sort((a, b) => b.at - a.at)); }
async function secVersionSave(sec, why, md, extra = {}) {
  if (typeof md !== 'string' || !md.trim()) return null;
  const list = await versionsOf(sec.id);
  // niente doppioni: se il testo è uguale all’ultima versione, basta quella
  if (list[0] && list[0].md === md && !extra.deleted) return list[0];
  const v = { id: uid(), secId: sec.id, notebookId: sec.notebookId, groupId: sec.groupId || null, title: sec.title, at: Date.now(), why: why || 'Modifica', md, ...extra };
  await DB.run('versions', 'readwrite', tx => tx.objectStore('versions').put(v));
  verLast.set(sec.id, v.at);
  const old = list.filter(x => !x.deleted).slice(VER_MAX - 1);
  if (old.length) await DB.run('versions', 'readwrite', tx => { const st = tx.objectStore('versions'); old.forEach(x => st.delete(x.id)); });
  return v;
}
async function secVersionAuto(sec, why) {
  if (typeof sec.md !== 'string' || !DB.db || !DB.db.objectStoreNames.contains('versions')) return;
  const prev = await secGetDb(sec.id);
  const before = prev && typeof prev.md === 'string' ? prev.md : '';
  if (!before.trim() || before === sec.md) return;
  const big = Math.abs(before.length - sec.md.length) > Math.max(1200, before.length * 0.25);
  const last = verLast.get(sec.id) || 0;
  if (why || big || Date.now() - last > 20 * 60 * 1000) await secVersionSave(sec, why || (big ? 'Prima di una modifica grande' : 'Prima delle modifiche'), before);
}

async function deleteSection(id) {
  const sec = secById(id);
  if (!sec) return;
  // v4.87: l’ultima versione resta nella cronologia, per poterla recuperare
  try { if ((sec.md || '').trim()) await secVersionSave(sec, 'Sezione eliminata', sec.md, { deleted: true }); } catch { /* niente */ }
  const cards = cardsOfSection(id);
  const refs = [...imageRefs(sec.md), ...htmlsOf(sec).map(h => h.id), ...cards.flatMap(cardImageRefs), ...Object.values(sec.imgInk || {}).map(r => r && r.orig).filter(Boolean), ...Object.values(sec.imgCrop || {}).map(r => r && r.orig).filter(Boolean)];
  await removeRecords([{ store: 'sections', rec: sec }, ...cards.map(c => ({ store: 'cards', rec: c }))]);
  for (const p of pdfsOf(id)) await deletePdf(p.id);
  delete drafts[id];
  await removeOrphanImages(refs);
  if (typeof pruneArchivedExamQSecs === 'function') await pruneArchivedExamQSecs();
}

/* ---------------------------------------------------------------------
   Ripetizione dilazionata (SM-2, quattro pulsanti come StudyHub)
   --------------------------------------------------------------------- */
const GRADES = [
  { key: 'again', label: 'Di nuovo', q: 1 },
  { key: 'hard', label: 'Difficile', q: 3 },
  { key: 'good', label: 'Bene', q: 4 },
  { key: 'easy', label: 'Facile', q: 5 }
];

/* ---------------------------------------------------------------------
   v5.13: ripassi distribuiti. Quando un intervallo è di qualche giorno, il ripasso va
   nel giorno più libero lì intorno (±10% per le sezioni, ±5% per le flashcard, come Anki),
   così non si formano giorni pieni e giorni vuoti. “Domani” si vede nel Ripasso e, se è
   troppo pieno, si alleggerisce spostando un po’ in avanti le cose con l’intervallo più lungo.
   --------------------------------------------------------------------- */
const Load = {
  memo: null, at: 0,
  SEC_MIN: 8, CARD_MIN: 1 / 6,
  map() {
    if (this.memo && Date.now() - this.at < 1500) return this.memo;
    const m = new Map();
    const add = (d, k) => { if (!d) return; const x = m.get(d) || { s: 0, c: 0 }; x[k]++; m.set(d, x); };
    for (const s of state.sections) if (!s.archived && !s.studyhub && s.srs && s.srs.due) add(s.srs.due, 's');
    for (const c of state.cards) if (!c.suspended && c.srs && c.srs.state !== 'new' && c.srs.due) add(localDateStr(new Date(c.srs.due)), 'c');
    this.memo = m; this.at = Date.now();
    return m;
  },
  touch() { this.memo = null; },
  day(d) { return this.map().get(d) || { s: 0, c: 0 }; },
  // il carico di un giorno in minuti circa: una sezione ~8 minuti, una flashcard ~10 secondi
  score(d) { const x = this.day(d); return x.s * this.SEC_MIN + x.c * this.CARD_MIN; },
  bump(d, k) { const m = this.map(); const x = m.get(d) || { s: 0, c: 0 }; x[k]++; m.set(d, x); },
  // il giorno più libero tra lo e hi, vicino a ivl (a parità vince il più vicino)
  best(ivl, lo, hi, frac = 0.1, today = todayStr()) {
    if (ivl < 4) return ivl;
    const f = Math.min(7, Math.max(1, Math.round(ivl * frac)));
    const a = Math.max(1, lo, ivl - f), b = Math.min(hi, ivl + f);
    if (a > b) return Math.max(1, Math.min(ivl, hi));
    let best = ivl >= a && ivl <= b ? ivl : a, bs = Infinity;
    for (let d = a; d <= b; d++) {
      const sc = this.score(addDays(today, d)) + Math.abs(d - ivl) * 0.6;
      if (sc < bs - 1e-9) { bs = sc; best = d; }
    }
    return best;
  },
  // le tre durate (Difficile, Bene, Facile) restano in ordine anche dopo lo spostamento
  triple(h, g, e) {
    const m1 = Math.floor((h + g) / 2), m2 = Math.floor((g + e) / 2);
    return [this.best(h, 1, m1), this.best(g, m1 + 1, m2), this.best(e, m2 + 1, 36500)];
  },
  // per una flashcard: ±5%, con un po’ di caso tra giorni ugualmente liberi
  card(ivl) {
    if (ivl < 3) return ivl;
    const f = Math.max(1, Math.round(ivl * 0.05));
    const today = todayStr();
    let best = ivl, bs = Infinity;
    for (let d = Math.max(1, ivl - f); d <= ivl + f; d++) {
      const sc = this.score(addDays(today, d)) + Math.abs(d - ivl) * 0.05 + Math.random() * 0.3;
      if (sc < bs) { bs = sc; best = d; }
    }
    this.bump(addDays(today, best), 'c');
    return best;
  },
  // i prossimi giorni, per l’anteprima
  forecast(days = 7, from = 1) {
    const today = todayStr();
    return Array.from({ length: days }, (_, i) => { const d = addDays(today, from + i); return { d, ...this.day(d), score: this.score(d) }; });
  },
  // troppo pieno: molto sopra la media dei 7 giorni dopo, e non poco
  heavy(d) {
    const x = this.day(d);
    const next = this.forecast(7, dayDiff(todayStr(), d) + 1);
    const avg = next.reduce((a, y) => a + y.score, 0) / next.length;
    return (x.s >= 3 || x.c >= 60) && this.score(d) > Math.max(20, avg * 1.4);
  },
  // sposta in avanti di qualche giorno le cose con l’intervallo più lungo, finché il giorno si alleggerisce
  async lighten(d) {
    const next = this.forecast(7, dayDiff(todayStr(), d) + 1);
    const target = Math.max(15, (next.reduce((a, y) => a + y.score, 0) / next.length) * 1.1);
    const secs = state.sections.filter(s => !s.archived && !s.studyhub && s.srs && s.srs.due === d && (s.srs.interval || 0) >= 4).sort((a, b) => (b.srs.interval || 0) - (a.srs.interval || 0));
    const cards = state.cards.filter(c => !c.suspended && c.srs && c.srs.state === 'review' && localDateStr(new Date(c.srs.due)) === d && (c.srs.interval || 0) >= 4).sort((a, b) => (b.srs.interval || 0) - (a.srs.interval || 0));
    const moved = { secs: [], cards: [] };
    const tryMove = (ivl, w) => {
      const max = Math.min(4, Math.max(1, Math.floor(ivl * 0.15)));
      let best = 0, bs = this.score(d) - w;
      for (let k = 1; k <= max; k++) { const sc = this.score(addDays(d, k)) + w; if (sc < bs) { bs = sc; best = k; } }
      return best;
    };
    for (const s of secs) {
      if (this.score(d) <= target) break;
      const k = tryMove(s.srs.interval, this.SEC_MIN);
      if (!k) continue;
      const to = addDays(d, k);
      moved.secs.push([s.id, s.srs.due, to]);
      s.srs = { ...s.srs, due: to };
      StudyLog.add(s, { kind: 'load', from: d, to });
      const m = this.map(); m.get(d).s--; this.bump(to, 's');
    }
    for (const c of cards) {
      if (this.score(d) <= target) break;
      const k = tryMove(c.srs.interval, this.CARD_MIN);
      if (!k) continue;
      const to = addDays(d, k);
      moved.cards.push([c.id, c.srs.due, dayStartMs(to)]);
      c.srs.due = dayStartMs(to);
      const m = this.map(); m.get(d).c--; this.bump(to, 'c');
    }
    const ss = moved.secs.map(([id]) => secById(id)).filter(Boolean);
    if (ss.length && typeof saveSectionsQuiet === 'function') await saveSectionsQuiet(ss);
    const cs = moved.cards.map(([id]) => cardById(id)).filter(Boolean);
    if (cs.length) await saveCards(cs);
    this.touch();
    return moved;
  },
  async undo(moved) {
    const ss = [], cs = [];
    moved.secs.forEach(([id, prev, to]) => { const s = secById(id); if (s && s.srs && s.srs.due === to) { s.srs = { ...s.srs, due: prev }; StudyLog.popLast(s, e => e.kind === 'load' && e.to === to); ss.push(s); } });
    moved.cards.forEach(([id, prev, to]) => { const c = cardById(id); if (c && c.srs.due === to) { c.srs.due = prev; cs.push(c); } });
    if (ss.length && typeof saveSectionsQuiet === 'function') await saveSectionsQuiet(ss);
    if (cs.length) await saveCards(cs);
    this.touch();
    return ss.length + cs.length;
  }
};


/* =====================================================================
   v5.38: Cronologia dello studio per sezione e per Calendario
   Registra ogni evento di studio in sec.studyLog (sincronizzato su Drive)
   e integra retroattivamente srs.history, srs.reads, vivaHist e studyhub,
   così puoi capire subito se hai dimenticato una sezione per il tempo
   passato/i rinvii oppure perché non l’hai mai studiata davvero.
   ===================================================================== */
const STUDY_LOG_MODES = {
  cloze: 'Cloze', blank: 'Pagina bianca', oral: 'Orale', quiz: 'Domande',
  dquiz: 'Quiz', active: '2 minuti attivi', train: 'Allenamento',
  notebook: 'Notebook', studyhub: 'StudyHub', firstpass: 'Prima passata',
  sort: 'Smistamento IN/OUT', recall: 'Richiamo IN/OUT', pairs: 'Coppie inverse'
};
const STUDY_LOG_Q = {
  1: { label: 'Di nuovo', tone: 'ko' },
  2: { label: 'Di nuovo', tone: 'ko' },
  3: { label: 'Difficile', tone: 'warn' },
  4: { label: 'Bene', tone: 'ok' },
  5: { label: 'Facile', tone: 'ok' }
};
const StudyLog = {
  MAX: 160,
  add(sec, entry) {
    if (!sec || !entry || !entry.kind) return null;
    const now = Date.now();
    const date = entry.date || todayStr();
    const rec = { date, at: now, ...entry };
    const arr = Array.isArray(sec.studyLog) ? sec.studyLog.slice() : [];
    const last = arr[arr.length - 1];
    if (last && last.kind === rec.kind && last.date === rec.date && Math.abs((last.at || 0) - now) < 3000 && last.to === rec.to && last.q === rec.q) {
      return last;
    }
    arr.push(rec);
    sec.studyLog = arr.length > this.MAX ? arr.slice(-this.MAX) : arr;
    return rec;
  },
  popLast(sec, pred) {
    if (!sec || !Array.isArray(sec.studyLog) || !sec.studyLog.length) return false;
    for (let i = sec.studyLog.length - 1; i >= 0; i--) {
      if (pred(sec.studyLog[i])) {
        sec.studyLog.splice(i, 1);
        return true;
      }
    }
    return false;
  },
  // Ricostruisce la cronologia completa unendo sec.studyLog + dati storici (retrocompatibile!)
  eventsOf(sec) {
    if (!sec) return [];
    const out = [];
    const raw = Array.isArray(sec.studyLog) ? sec.studyLog : [];
    const revCounts = new Map();
    const liteCounts = new Map();
    const vivaCounts = new Map();
    let hasStudyHubPlan = false;

    for (const e of raw) {
      if (!e || !e.date || !e.kind) continue;
      out.push({ ...e });
      if (e.kind === 'review') {
        const k = `${e.date}|${e.q || ''}|${e.mode || ''}`;
        revCounts.set(k, (revCounts.get(k) || 0) + 1);
      } else if (e.kind === 'read' || e.kind === 'listen' || e.kind === 'half') {
        const k = `${e.date}|${e.kind}`;
        liteCounts.set(k, (liteCounts.get(k) || 0) + 1);
      } else if (e.kind === 'viva') {
        const k = `${e.date}|${e.vote ?? ''}`;
        vivaCounts.set(k, (vivaCounts.get(k) || 0) + 1);
      } else if (e.kind === 'plan' && e.mode === 'studyhub') {
        hasStudyHubPlan = true;
      }
    }

    // Retrocompatibilità: ripassi veri in srs.history non ancora presenti in studyLog
    const seenRev = new Map();
    for (const h of (sec.srs?.history || [])) {
      if (!h || !h.date) continue;
      const k = `${h.date}|${h.q || ''}|${h.mode || ''}`;
      const n = (seenRev.get(k) || 0) + 1;
      seenRev.set(k, n);
      if (n <= (revCounts.get(k) || 0)) continue;
      out.push({ date: h.date, at: 0, kind: 'review', q: h.q, mode: h.mode || '', legacy: true });
    }
    // Retrocompatibilità: ripassi leggeri in srs.reads
    const seenLite = new Map();
    for (const r of (sec.srs?.reads || [])) {
      if (!r || !r.date || !r.how) continue;
      const k = `${r.date}|${r.how}`;
      const n = (seenLite.get(k) || 0) + 1;
      seenLite.set(k, n);
      if (n <= (liteCounts.get(k) || 0)) continue;
      out.push({ date: r.date, at: 0, kind: r.how, legacy: true });
    }
    // Retrocompatibilità: interrogazioni orali in vivaHist
    const seenViva = new Map();
    for (const v of (sec.vivaHist || [])) {
      if (!v || !v.d) continue;
      const k = `${v.d}|${v.v ?? ''}`;
      const n = (seenViva.get(k) || 0) + 1;
      seenViva.set(k, n);
      if (n <= (vivaCounts.get(k) || 0)) continue;
      out.push({ date: v.d, at: 0, kind: 'viva', vote: v.v, legacy: true });
    }
    // Retrocompatibilità: StudyHub since
    if (sec.studyhub?.since && !hasStudyHubPlan) {
      out.push({ date: sec.studyhub.since, at: 0, kind: 'plan', mode: 'studyhub', legacy: true });
    }

    return out
      .map((e, idx) => ({ e, idx }))
      .sort((a, b) => a.e.date.localeCompare(b.e.date) || ((a.e.at || 0) - (b.e.at || 0)) || a.idx - b.idx)
      .map(x => x.e);
  },
  isRealEvent(e) {
    return e && (e.kind === 'review' || e.kind === 'firstpass' || e.kind === 'viva');
  },
  isLiteEvent(e) {
    return e && (e.kind === 'read' || e.kind === 'listen' || e.kind === 'half' || e.kind === 'firstread');
  },
  isPostponeEvent(e) {
    return e && (e.kind === 'later' || e.kind === 'load');
  },
  fmtDate(d) {
    if (!d || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return d || '';
    const t = todayStr();
    if (d === t) return 'Oggi';
    if (d === addDays(t, -1)) return 'Ieri';
    if (d === addDays(t, 1)) return 'Domani';
    const dt = new Date(`${d}T12:00:00`);
    const sameYear = dt.getFullYear() === new Date().getFullYear();
    return dt.toLocaleDateString('it-IT', sameYear ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: 'numeric' });
  },
  fmtTime(at) {
    if (!at || at < 100000000000) return '';
    return new Date(at).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
  },
  formatEvent(e) {
    const modeLbl = e.mode ? (STUDY_LOG_MODES[e.mode] || e.mode) : '';
    if (e.kind === 'plan') {
      return {
        icon: '✨', cat: 'plan', tone: 'info',
        label: e.mode === 'studyhub' ? 'Segnata studiata in StudyHub' : 'Primo studio · pianificata',
        detail: e.to ? `primo ripasso ${this.fmtDate(e.to)}` : ''
      };
    }
    if (e.kind === 'firstpass') {
      const bits = [];
      if (e.ess) bits.push('✂️ Essenziale');
      if (e.extraOnly) bits.push('⭐ Solo dettagli in più');
      if (e.blocks) bits.push(`${e.blocks} blocchi`);
      if (e.firstTry != null && e.blocks) bits.push(`${e.firstTry} al 1° colpo`);
      if (e.mins) bits.push(`${e.mins} min`);
      return { icon: '🎯', cat: 'real', tone: 'ok', label: 'Prima passata completata', detail: bits.join(' · ') };
    }
    if (e.kind === 'review') {
      const qi = STUDY_LOG_Q[e.q] || { label: 'Valutata', tone: 'info' };
      const bits = [e.essPad ? '✂️ Essenziale (✍️)' : e.ess ? '✂️ Essenziale' : '', qi.label, e.ivl > 0 ? `→ ${fmtInterval(e.ivl)}` : (e.q < 3 ? '→ resta oggi' : '')].filter(Boolean);
      return {
        icon: e.q < 3 ? '✗' : e.q === 3 ? '≈' : '✓',
        cat: 'real',
        tone: qi.tone,
        label: `Ripasso${modeLbl ? ` (${modeLbl})` : ''}`,
        detail: bits.join(' · ')
      };
    }
    if (e.kind === 'firstread') return { icon: '👁', cat: 'lite', tone: 'info', label: 'Solo letta (senza ripetere)', detail: e.to ? `studio proposto → ${this.fmtDate(e.to)}` : '' };
    if (e.kind === 'read') return { icon: '📖', cat: 'lite', tone: 'warn', label: 'Riletta (versione leggera)', detail: e.to ? `ripasso vero → ${this.fmtDate(e.to)}` : '' };
    if (e.kind === 'listen') return { icon: '🎧', cat: 'lite', tone: 'warn', label: 'Ascoltata (versione leggera)', detail: e.to ? `ripasso vero → ${this.fmtDate(e.to)}` : '' };
    if (e.kind === 'half') return { icon: '🔑', cat: 'lite', tone: 'warn', label: 'Mezzo ripasso (scaletta)', detail: e.to ? `ripasso vero → ${this.fmtDate(e.to)}` : '' };
    if (e.kind === 'later') {
      const span = e.from && e.to && e.from !== e.to ? `${this.fmtDate(e.from)} → ${this.fmtDate(e.to)}` : (e.to ? `→ ${this.fmtDate(e.to)}` : '');
      return { icon: '🕒', cat: 'postpone', tone: 'warn', label: 'Rimandata senza ripassare', detail: span };
    }
    if (e.kind === 'load') {
      const span = e.from && e.to ? `${this.fmtDate(e.from)} → ${this.fmtDate(e.to)}` : '';
      return { icon: '↔', cat: 'postpone', tone: 'info', label: 'Spostata (Alleggerisci giorno)', detail: span };
    }
    if (e.kind === 'viva') {
      const v = +e.vote;
      const tone = Number.isFinite(v) ? (v >= 24 ? 'ok' : v >= 18 ? 'warn' : 'ko') : 'info';
      return { icon: '🎤', cat: 'real', tone, label: 'Interrogazione orale', detail: Number.isFinite(v) ? `voto ${v}/30` : '' };
    }
    if (e.kind === 'conn') {
      const sc = Number.isFinite(+e.score) ? +e.score : null;
      const tone = sc === null ? 'info' : (sc >= 80 && !e.inv ? 'ok' : sc >= 55 ? 'warn' : 'ko');
      const det = [
        sc !== null ? `${sc}%` : '',
        (e.inTot || e.outTot) ? `IN ${e.inOk}/${e.inTot} · OUT ${e.outOk}/${e.outTot}` : '',
        e.inv ? `⇄ ${e.inv} ${e.inv === 1 ? 'invertita' : 'invertite'}` : ''
      ].filter(Boolean).join(' · ');
      return {
        icon: '⇄', cat: 'real', tone,
        label: `Afferenze/Efferenze${e.name ? ` · ${e.name}` : ''}${modeLbl ? ` (${modeLbl})` : ''}`,
        detail: det
      };
    }
    if (e.kind === 'reset') {
      return {
        icon: '↺', cat: 'reset', tone: 'info',
        label: e.how === 'relearn' ? 'Rimessa in primo apprendimento' : 'Tolta dal ripasso (azzerata)',
        detail: e.to ? `ripasso → ${this.fmtDate(e.to)}` : ''
      };
    }
    return { icon: '•', cat: 'plan', tone: 'info', label: 'Attività', detail: '' };
  },
  summary(sec) {
    const events = this.eventsOf(sec);
    const today = todayStr();
    const firstEv = events.find(e => e.kind !== 'reset') || null;
    const realEvs = events.filter(e => this.isRealEvent(e));
    const revEvs = events.filter(e => e.kind === 'review');
    const goodCount = revEvs.filter(e => e.q >= 4).length + events.filter(e => e.kind === 'firstpass' || (e.kind === 'viva' && +e.vote >= 24)).length;
    const failCount = revEvs.filter(e => e.q < 3).length + events.filter(e => e.kind === 'viva' && +e.vote < 18).length;
    const liteCount = events.filter(e => this.isLiteEvent(e)).length;
    const postponeCount = events.filter(e => e.kind === 'later').length;
    const lastReal = realEvs.length ? realEvs[realEvs.length - 1] : null;
    const firstDate = firstEv ? firstEv.date : null;
    const lastRealDate = lastReal ? lastReal.date : null;
    const daysSinceFirst = firstDate ? Math.max(0, dayDiff(firstDate, today)) : null;
    const daysSinceLastReal = lastRealDate ? Math.max(0, dayDiff(lastRealDate, today)) : null;
    // Conta quanti rinvii o passaggi leggeri ci sono stati DOPO l'ultimo ripasso vero
    const lastRealIdx = lastReal ? events.lastIndexOf(lastReal) : -1;
    const tail = events.slice(lastRealIdx + 1);
    const tailPostpones = tail.filter(e => e.kind === 'later').length;
    const tailLite = tail.filter(e => this.isLiteEvent(e)).length;

    let verdict = '';
    let tone = 'info';
    if (!events.length) {
      if (sec.srs?.due) {
        verdict = 'Questa sezione è nel ripasso ma non ha ancora nessun ripasso vero registrato (probabilmente pianificata o rimandata prima della cronologia): se non la ricordi, conviene rifarla da capo con Prima passata o Cloze.';
        tone = 'warn';
      } else {
        verdict = 'Nessuna attività di studio registrata finora su questa sezione.';
        tone = 'info';
      }
    } else if (realEvs.length === 0) {
      const onlyFirstRead = events.every(e => e.kind === 'firstread' || e.kind === 'later');
      verdict = onlyFirstRead
        ? `Finora l’hai solo letta senza ripetere (${events.filter(e => e.kind === 'firstread').length} ${events.filter(e => e.kind === 'firstread').length === 1 ? 'volta' : 'volte'}${postponeCount ? `, ${postponeCount} ${postponeCount === 1 ? 'rinvio' : 'rinvii'}` : ''}): è normale non ricordarla ancora, serve il primo studio vero (Prima passata o Cloze).`
        : postponeCount || liteCount
          ? `Mai fatto un ripasso attivo vero: finora solo ${[events.some(e => e.kind === 'plan') ? 'pianificazione' : '', liteCount ? `${liteCount} ${liteCount === 1 ? 'passaggio leggero' : 'passaggi leggeri'}` : '', postponeCount ? `${postponeCount} ${postponeCount === 1 ? 'rinvio' : 'rinvii'}` : ''].filter(Boolean).join(', ')}. Non l’hai dimenticata per caso: serve un primo studio vero (Prima passata o Cloze).`
          : 'Pianificata per il ripasso ma non hai ancora completato nessun ripasso attivo vero.';
      tone = onlyFirstRead ? 'warn' : 'ko';
    } else if (failCount >= 2 && failCount >= goodCount) {
      verdict = `Hai provato più volte (${realEvs.length} passaggi) ma con ${failCount} esiti negativi: probabilmente la base non si è mai fissata bene. Conviene riprenderla a blocchi con Prima passata.`;
      tone = 'ko';
    } else if (tailPostpones >= 2 && (daysSinceLastReal === null || daysSinceLastReal >= 7)) {
      verdict = `Ultimo ripasso vero ${daysSinceLastReal === 0 ? 'oggi' : `${daysSinceLastReal} giorni fa`}, poi rimandata ${tailPostpones} ${tailPostpones === 1 ? 'volta' : 'volte'}${tailLite ? ` (e ${tailLite} passaggi leggeri)` : ''}: è normale aver perso i dettagli per l’attesa.`;
      tone = 'warn';
    } else if (tailLite >= 2 && (daysSinceLastReal === null || daysSinceLastReal >= 5)) {
      verdict = `Da ${daysSinceLastReal} giorni fai solo versioni leggere (${tailLite} di fila) senza richiamo attivo: fai un ripasso vero oggi per rifissarla.`;
      tone = 'warn';
    } else if (daysSinceLastReal !== null && daysSinceLastReal >= 21) {
      verdict = `Ultimo ripasso vero ${daysSinceLastReal} giorni fa (prima volta ${this.fmtDate(firstDate)}): l’oblio è dovuto soprattutto al tempo trascorso, dovrebbe tornare in mente in fretta.`;
      tone = 'info';
    } else {
      verdict = `Base solida: ${realEvs.length} ${realEvs.length === 1 ? 'ripasso attivo' : 'ripassi attivi'} dal ${this.fmtDate(firstDate)}${postponeCount ? ` (${postponeCount} ${postponeCount === 1 ? 'rinvio' : 'rinvii'})` : ''}.`;
      tone = 'ok';
    }

    return {
      events, firstDate, lastRealDate,
      realCount: realEvs.length, goodCount, failCount, liteCount, postponeCount,
      tailPostpones, tailLite, daysSinceFirst, daysSinceLastReal,
      verdict, tone
    };
  },
  byDay(secs = liveSecs()) {
    const map = new Map();
    for (const s of secs) {
      const evs = this.eventsOf(s);
      for (const e of evs) {
        if (!e.date) continue;
        if (!map.has(e.date)) map.set(e.date, []);
        map.get(e.date).push({ sec: s, ev: e });
      }
    }
    for (const arr of map.values()) {
      arr.sort((a, b) => (b.ev.at || 0) - (a.ev.at || 0) || a.sec.title.localeCompare(b.sec.title, 'it'));
    }
    return map;
  },
  sheet(sec) {
    if (!sec) return;
    const sum = this.summary(sec);
    const createdStr = sec.created ? this.fmtDate(localDateStr(new Date(sec.created))) : '';
    let flt = 'all';
    const sh = openSheet('<div id="slRoot"></div>', { label: 'Cronologia dello studio' });
    const root = $('#slRoot', sh.el);

    const draw = () => {
      const rev = sum.events.slice().reverse();
      const filtered = flt === 'all' ? rev
        : flt === 'real' ? rev.filter(e => this.isRealEvent(e))
        : flt === 'lite' ? rev.filter(e => this.isLiteEvent(e))
        : rev.filter(e => this.isPostponeEvent(e));

      root.innerHTML = `
        <h2>📊 Cronologia dello studio</h2>
        <p class="sheet-sub">${esc(sec.title)}${createdStr ? ` · creata ${esc(createdStr)}` : ''}</p>
        <div class="sl-diag t-${sum.tone}" role="status">
          <strong>${sum.tone === 'ko' ? '⚠ Diagnosi' : sum.tone === 'warn' ? '⏳ Diagnosi' : sum.tone === 'ok' ? '✓ Diagnosi' : 'ℹ Riepilogo'}</strong>
          <p>${esc(sum.verdict)}</p>
        </div>
        <div class="sl-stats">
          <div class="sl-stat"><b>${sum.firstDate ? esc(this.fmtDate(sum.firstDate)) : '—'}</b><span>1ª volta</span></div>
          <div class="sl-stat"><b>${sum.realCount}</b><span>ripassi veri</span></div>
          <div class="sl-stat"><b>${sum.liteCount}</b><span>leggeri</span></div>
          <div class="sl-stat"><b>${sum.postponeCount}</b><span>rinvii</span></div>
        </div>
        ${sum.events.length > 4 ? `
          <div class="sl-chips" role="group" aria-label="Filtra cronologia">
            <button type="button" class="sf-chip${flt === 'all' ? ' on' : ''}" data-sl-flt="all">Tutti (${sum.events.length})</button>
            <button type="button" class="sf-chip${flt === 'real' ? ' on' : ''}" data-sl-flt="real">✓ Ripassi veri (${sum.realCount})</button>
            ${sum.liteCount ? `<button type="button" class="sf-chip${flt === 'lite' ? ' on' : ''}" data-sl-flt="lite">🌧 Leggeri (${sum.liteCount})</button>` : ''}
            ${sum.postponeCount ? `<button type="button" class="sf-chip${flt === 'postpone' ? ' on' : ''}" data-sl-flt="postpone">🕒 Rinvii (${sum.postponeCount})</button>` : ''}
          </div>` : ''}
        ${filtered.length ? `
          <ol class="sl-timeline">
            ${filtered.map(e => {
              const f = this.formatEvent(e);
              const t = this.fmtTime(e.at);
              return `<li class="sl-ev t-${f.tone}">
                <span class="sl-ic" aria-hidden="true">${f.icon}</span>
                <div class="sl-ev-main">
                  <div class="sl-ev-top">
                    <b>${esc(f.label)}</b>
                    <button type="button" class="link-btn sl-ev-date" data-sl-cal="${esc(e.date)}" title="Mostra questo giorno nel Calendario">${esc(this.fmtDate(e.date))}${t ? ` · ${t}` : ''}</button>
                  </div>
                  ${f.detail ? `<span class="sl-ev-det">${esc(f.detail)}</span>` : ''}
                </div>
              </li>`;
            }).join('')}
          </ol>` : '<p class="hint">Nessun evento in questo filtro. Da ora in poi ogni primo studio, ripasso, riletta e rinvio comparirà qui.</p>'}
        <div class="modal-actions">
          ${Array.isArray(sec.studyLog) && sec.studyLog.length ? '<button type="button" class="btn ghost danger" data-sl="clear">Svuota registro</button>' : ''}
          <button type="button" class="btn ghost" data-sl="cal">📅 Calendario</button>
          <button type="button" class="btn primary" data-sl="close">Chiudi</button>
        </div>`;
    };
    draw();

    root.addEventListener('click', async e => {
      const f = e.target.closest('[data-sl-flt]');
      if (f) { flt = f.dataset.slFlt; draw(); return; }
      const cd = e.target.closest('[data-sl-cal]');
      if (cd) {
        const d = cd.dataset.slCal;
        sh.close();
        if (typeof calDay !== 'undefined') { calDay = d; calMonth = d.slice(0, 7); }
        go('#/calendar');
        return;
      }
      const b = e.target.closest('[data-sl]');
      if (!b) return;
      const k = b.dataset.sl;
      if (k === 'close') { sh.close(); return; }
      if (k === 'cal') {
        sh.close();
        if (sum.firstDate && typeof calDay !== 'undefined') { calDay = sum.lastRealDate || sum.firstDate; calMonth = calDay.slice(0, 7); }
        go('#/calendar');
        return;
      }
      if (k === 'clear') {
        const ok = await modal({ title: 'Svuotare la cronologia di studio di questa sezione?', text: 'Cancella gli eventi registrati (rinvii, pianificazioni, passaggi) di questa sezione. Non modifica gli appunti né la data del prossimo ripasso.', confirm: 'Svuota', danger: true });
        if (!ok) return;
        delete sec.studyLog;
        await saveSection(sec);
        sh.close();
        toast('Cronologia studio svuotata');
        route();
      }
    });
  }
};


/* =====================================================================
   v5.39: “Solo letta” (giorni di stanchezza, sezione non ancora studiata)
   Segna che la sezione è stata solo letta nel giorno A (senza ripetere e
   senza toccare l’algoritmo SRS/FSRS) e propone di studiarla il giorno
   successivo (A + 1) in Ripasso, Calendario e Home. Si pulisce da sola
   appena la sezione viene davvero studiata o pianificata.
   ===================================================================== */
const FirstRead = {
  can(sec) {
    return !!(sec && !sec.archived && !sec.studyhub && !sec.srs?.due && !(sec.srs?.history && sec.srs.history.length) && String(sec.md || '').trim());
  },
  get(sec) {
    if (!sec || sec.archived || sec.studyhub || sec.srs?.due) return null;
    const r = sec.readOnly;
    return r && typeof r === 'object' && r.studyOn ? r : null;
  },
  isDueToday(sec) {
    const r = this.get(sec);
    return !!(r && r.studyOn <= todayStr());
  },
  dueToday(secs = liveSecs()) {
    return secs.filter(s => this.isDueToday(s))
      .sort((a, b) => (a.readOnly.studyOn || '').localeCompare(b.readOnly.studyOn || '') || (a.readOnly.on || '').localeCompare(b.readOnly.on || '') || (a.order || 0) - (b.order || 0));
  },
  upcoming(secs = liveSecs()) {
    const t = todayStr();
    return secs.filter(s => { const r = this.get(s); return !!(r && r.studyOn > t); })
      .sort((a, b) => (a.readOnly.studyOn || '').localeCompare(b.readOnly.studyOn || '') || (a.order || 0) - (b.order || 0));
  },
  async mark(sec, { studyOn = null } = {}) {
    if (!this.can(sec)) return null;
    const before = sec.readOnly ? JSON.parse(JSON.stringify(sec.readOnly)) : null;
    const today = todayStr();
    const target = studyOn || addDays(today, 1);
    const count = (before?.count || 0) + 1;
    sec.readOnly = { on: today, studyOn: target, count };
    StudyLog.add(sec, { kind: 'firstread', to: target });
    if (typeof Stats !== 'undefined' && Stats.addLite) Stats.addLite();
    await saveSection(sec);
    return before;
  },
  async postpone(sec, toDay = addDays(todayStr(), 1)) {
    const r = this.get(sec);
    if (!r) return null;
    const before = JSON.parse(JSON.stringify(r));
    const prevTo = r.studyOn;
    sec.readOnly = { ...r, studyOn: toDay };
    StudyLog.add(sec, { kind: 'later', from: prevTo, to: toDay });
    await saveSection(sec);
    return before;
  },
  async clear(sec) {
    if (!sec || !sec.readOnly) return null;
    const before = JSON.parse(JSON.stringify(sec.readOnly));
    delete sec.readOnly;
    await saveSection(sec);
    return before;
  },
  async undo(sec, before, logKind = 'firstread') {
    if (!sec) return;
    if (before) sec.readOnly = before;
    else delete sec.readOnly;
    StudyLog.popLast(sec, e => e.date === todayStr() && e.kind === logKind);
    await saveSection(sec);
    toast('Annullato');
    route();
  },
  label(sec) {
    const r = this.get(sec);
    if (!r) return '';
    const t = todayStr();
    const readWhen = StudyLog.fmtDate(r.on);
    const studyWhen = r.studyOn <= t ? 'oggi' : StudyLog.fmtDate(r.studyOn).toLowerCase();
    return `Solo letta (${readWhen.toLowerCase()}) · proposta di studio ${studyWhen}`;
  }
};

/* =====================================================================
   v5.26: FSRS-4.5 (Free Spaced Repetition Scheduler)
   Algoritmo open-source di Anki: stima Stabilità (S, giorni per scendere al
   90% di ricordo) e Difficoltà (D, 1–10) evitando l’“ease hell” di SM-2.
   Retrocompatibile con gli elementi già pianificati in SM-2.
   ===================================================================== */
const FSRS = {
  // Pesi predefiniti FSRS-4.5 (17 parametri standard)
  W: [0.4872, 1.4003, 3.7145, 13.8206, 5.1618, 1.2298, 0.8975, 0.031, 1.6474, 0.1367, 1.0461, 2.1072, 0.0793, 0.3246, 1.587, 0.2272, 2.8755],
  DECAY: -0.5,
  FACTOR: 19 / 81,
  enabled() { try { return (S().srsAlgo || 'fsrs') !== 'sm2'; } catch { return true; } },
  retention() {
    try {
      const r = +S().fsrsRetention;
      return Number.isFinite(r) && r >= 0.75 && r <= 0.97 ? r : 0.90;
    } catch { return 0.90; }
  },
  clampD(d) { return Math.min(10, Math.max(1, d)); },
  retrievability(t, s) {
    if (!(s > 0)) return 0;
    if (!(t > 0)) return 1;
    return Math.pow(1 + this.FACTOR * (t / s), this.DECAY);
  },
  interval(s, r = this.retention()) {
    const req = Math.min(0.97, Math.max(0.75, +r || 0.90));
    const ivl = (Math.max(0.1, s) / this.FACTOR) * (Math.pow(req, 1 / this.DECAY) - 1);
    return Math.max(1, Math.round(ivl));
  },
  initS(g) { return Math.max(0.1, this.W[Math.min(4, Math.max(1, g)) - 1]); },
  initD(g) { return this.clampD(this.W[4] - (g - 3) * this.W[5]); },
  nextD(d, g) {
    const w = this.W;
    const d0 = this.initD(3);
    const raw = d - w[6] * (g - 3);
    return this.clampD(w[7] * d0 + (1 - w[7]) * raw);
  },
  nextRecallS(d, s, r, g) {
    const w = this.W;
    const hardPen = g === 2 ? w[15] : 1;
    const easyBon = g === 4 ? w[16] : 1;
    const mult = Math.exp(w[8]) * (11 - d) * Math.pow(Math.max(0.1, s), -w[9]) * (Math.exp(w[10] * (1 - r)) - 1) * hardPen * easyBon + 1;
    return Math.max(0.1, s * Math.max(1, mult));
  },
  nextForgetS(d, s, r) {
    const w = this.W;
    const s2 = w[11] * Math.pow(d, -w[12]) * (Math.pow(Math.max(0.1, s) + 1, w[13]) - 1) * Math.exp(w[14] * (1 - r));
    return Math.max(0.1, Math.min(s, s2));
  },
  // Migrazione dolce da uno stato SM-2 già esistente
  migrate(interval, ease = 2.5) {
    const s = Math.max(0.5, +interval || 1);
    const e = Number.isFinite(+ease) ? +ease : 2.5;
    const d = this.clampD(5.5 - (e - 2.5) * 3.5);
    return { s: +s.toFixed(2), d: +d.toFixed(2) };
  },
  // rating g: 1=Di nuovo, 2=Difficile, 3=Bene, 4=Facile
  step(prevFsrs, g, elapsedDays = 0, { interval = 0, ease = 2.5, retention = this.retention() } = {}) {
    const rating = Math.min(4, Math.max(1, Math.round(g)));
    let s, d;
    if (!prevFsrs && !(interval > 0)) {
      s = this.initS(rating);
      d = this.initD(rating);
    } else {
      const base = prevFsrs && prevFsrs.s > 0 ? prevFsrs : this.migrate(interval, ease);
      const t = Math.max(0, Number.isFinite(+elapsedDays) ? +elapsedDays : (interval || 0));
      const r = this.retrievability(t, base.s);
      d = this.nextD(base.d, rating);
      s = rating === 1 ? this.nextForgetS(d, base.s, r) : this.nextRecallS(d, base.s, r, rating);
    }
    const ivl = rating === 1 ? 0 : this.interval(s, retention);
    return { s: +s.toFixed(2), d: +d.toFixed(2), ivl };
  }
};

function nextSrs(srs, q, mode = '') {
  const cur = srs || newSrs();
  const prev = srs ? { ef: cur.ef ?? 2.5, interval: cur.interval ?? 0, reps: cur.reps ?? 0, due: cur.due ?? null, ...(cur.fsrs ? { fsrs: { ...cur.fsrs } } : {}) } : null;
  const s = { ...newSrs(), ...cur, history: [...(cur.history || [])] };
  const today = todayStr();
  const ef0 = Number.isFinite(+s.ef) && +s.ef >= 1.3 ? +s.ef : 2.5;
  const delay = s.due ? Math.max(0, dayDiff(s.due, today)) : 0;
  let interval;
  let ef = ef0;
  if (FSRS.enabled()) {
    const g = q < 3 ? 1 : q === 3 ? 2 : q === 5 ? 4 : 3;
    const lastDay = s.fsrs?.last || (s.history.length ? s.history[s.history.length - 1].date : null);
    const rawElapsed = lastDay ? Math.max(0, dayDiff(lastDay, today)) : Math.max(0, (s.interval || 0) + delay);
    // v5.39: se ci sono state versioni leggere (Riletta/Ascoltata/Mezzo ripasso), limita elapsed all’intervallo
    // previsto: evita che FSRS dia un bonus gonfiato fingendo un ricordo “a freddo” per i giorni di rilettura
    const elapsed = (s.lite > 0 && s.interval > 0) ? Math.min(rawElapsed, s.interval) : rawElapsed;
    const hasHistory = !!(s.fsrs?.s > 0 || s.reps > 0 || s.interval > 0);
    const baseFsrs = s.fsrs && s.fsrs.s > 0 ? s.fsrs : (hasHistory ? FSRS.migrate(s.interval || 1, ef0) : null);
    const ret = FSRS.retention();
    const res = FSRS.step(baseFsrs, g, elapsed, { interval: s.interval || 0, ease: ef0, retention: ret });
    s.fsrs = { s: res.s, d: res.d, last: today };
    // Mantengo EF coerente con D per grafici e compatibilità
    ef = Math.max(1.3, Math.min(3.5, 2.5 + (5.5 - res.d) * 0.22));
    if (g === 1) {
      s.reps = 0;
      interval = 0;
    } else {
      const hRaw = FSRS.step(baseFsrs, 2, elapsed, { interval: s.interval || 0, ease: ef0, retention: ret }).ivl;
      const gRaw = Math.max(hRaw + 1, FSRS.step(baseFsrs, 3, elapsed, { interval: s.interval || 0, ease: ef0, retention: ret }).ivl);
      const eRaw = Math.max(gRaw + 1, FSRS.step(baseFsrs, 4, elapsed, { interval: s.interval || 0, ease: ef0, retention: ret }).ivl);
      const [h2, g2, e2] = s.reps > 0 ? Load.triple(hRaw, gRaw, eRaw) : [hRaw, gRaw, eRaw];
      interval = g === 2 ? h2 : g === 4 ? e2 : g2;
      s.reps += 1;
    }
  } else if (q < 3) {
    // Di nuovo: resta nei ripassi di oggi (0 g) con penalità EF moderata (-0.20, niente "ease hell")
    s.reps = 0;
    interval = 0;
    ef = Math.max(1.3, ef0 - 0.2);
  } else {
    if (s.reps === 0) {
      interval = q === 3 ? 1 : q === 5 ? 5 : 3;
    } else if (s.reps === 1) {
      const base = Math.max(1, s.interval || 1);
      const hardIvl = Math.max(base + 1, Math.round(base * 1.3));
      const goodIvl = Math.max(hardIvl + 1, 6, Math.round((base + delay / 2) * ef0));
      const easyIvl = Math.max(goodIvl + 2, Math.round((base + delay) * ef0 * 1.3));
      const [h2, g2, e2] = Load.triple(hardIvl, goodIvl, easyIvl);
      interval = q === 3 ? h2 : q === 5 ? e2 : g2;
    } else {
      const base = Math.max(1, s.interval || 1);
      const hardIvl = Math.max(base + 1, Math.round(base * 1.2));
      const goodIvl = Math.max(hardIvl + 1, Math.round((base + delay / 2) * ef0));
      const easyIvl = Math.max(goodIvl + 1, Math.round((base + delay) * ef0 * 1.3));
      const [h2, g2, e2] = Load.triple(hardIvl, goodIvl, easyIvl);
      interval = q === 3 ? h2 : q === 5 ? e2 : g2;
    }
    if (q === 3) ef = Math.max(1.3, ef0 - 0.15);
    else if (q === 5) ef = ef0 + 0.15;
    s.reps += 1;
  }
  s.ef = +ef.toFixed(3);
  s.interval = q < 3 ? 0 : Math.min(36500, Math.max(1, Math.round(interval)));
  s.due = s.interval > 0 ? addDays(today, s.interval) : today;
  s.history.push({ date: today, q, mode });
  if (s.history.length > 200) s.history = s.history.slice(-200);
  s.prev = prev;
  // v5.11: un ripasso vero chiude la serie delle versioni leggere (riletta, ascolto, mezzo ripasso)
  delete s.lite;
  delete s.lp;
  return s;
}

/* ---------------------------------------------------------------------
   Testo, Markdown e cloze
   --------------------------------------------------------------------- */
const clozeRe = () => /==(?![=\s])([^\n]*?[^\s=])==/g;
const countCloze = md => ((md || '').match(clozeRe()) || []).length;
// per le sezioni il conto si ricorda finché il testo non cambia
const clozeMemo = new WeakMap();
const clozeOf = s => { const c = clozeMemo.get(s); if (c && c.md === s.md) return c.n; const n = countCloze(s.md); clozeMemo.set(s, { md: s.md, n }); return n; };
// ==termine::suggerimento==: il suggerimento è facoltativo
// nel suggerimento niente segni che romperebbero cloze, evidenziature o tabelle
const cleanHint = v => String(v || '').replace(/\s+/g, ' ').trim().replace(/==/g, '=').replace(/\{\{/g, '(').replace(/\}\}/g, ')').replace(/\|/g, '/').replace(/\*\*/g, '');
const splitHint = t => { const i = t.indexOf('::'); return i > 0 ? [t.slice(0, i), t.slice(i + 2).trim()] : [t, '']; };
const stripCloze = md => (md || '').replace(clozeRe(), (m, t) => splitHint(t)[0]);

const PNOTE_RE = /\^\[([^\]\n]{1,2000})\]/g;
// la nota a comparsa: si apre vicino alla ⓘ; nelle sezioni si può modificare o togliere
const PNote = {
  pop: null,
  close() { if (this.pop) { this.pop.remove(); this.pop = null; } },
  open(el) {
    this.close();
    const text = decodeURIComponent(el.dataset.pn || '');
    const m = location.hash.match(/^#\/sec\/([^/]+)/);
    const sec = m && secById(m[1]);
    const art = el.closest('#view .notes, #view .wy');
    const all = art ? [...art.querySelectorAll('.pnote')] : [];
    const idx = all.indexOf(el);
    const canEdit = sec && idx >= 0 && !el.closest('[contenteditable="true"]');
    const pop = document.createElement('div');
    pop.className = 'pnote-pop';
    pop.setAttribute('role', 'dialog');
    pop.innerHTML = `<div class="notes">${renderMd(text)}</div>${canEdit ? '<div class="pnote-acts"><button type="button" class="btn sm ghost" data-pn-act="edit">Modifica</button><button type="button" class="btn sm ghost" data-pn-act="del">Togli</button></div>' : ''}`;
    document.body.append(pop);
    const r = el.getBoundingClientRect();
    const w = Math.min(360, window.innerWidth - 16);
    pop.style.width = `${w}px`;
    pop.style.left = `${Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2))}px`;
    const below = r.bottom + 8;
    pop.style.top = `${below + pop.offsetHeight > window.innerHeight - 8 ? Math.max(8, r.top - pop.offsetHeight - 8) : below}px`;
    this.pop = pop;
    pop.addEventListener('click', async e => {
      const b = e.target.closest('[data-pn-act]');
      if (!b || !canEdit) return;
      // la nota numero idx della sezione, nell’ordine del testo
      let n = -1;
      const replaceNth = repl => sec.md.replace(PNOTE_RE, (mm, t) => (++n === idx ? repl(t) : mm));
      if (b.dataset.pnAct === 'edit') {
        this.close();
        const v = await modal({ title: 'Nota a comparsa', input: true, multiline: true, value: text, confirm: 'Salva' });
        if (!v || !String(v).trim()) return;
        sec.md = replaceNth(() => `^[${String(v).replace(/\]/g, ')').replace(/\n+/g, ' ').trim()}]`);
      } else {
        this.close();
        sec.md = replaceNth(() => '');
      }
      await saveSection(sec);
      const y = pageScrollY();
      route();
      pageScrollTo(y);
    });
  },
  init() {
    document.addEventListener('click', e => {
      const el = e.target.closest('.pnote');
      if (el) { e.preventDefault(); e.stopPropagation(); if (this.pop && this.pop.dataset.for === el.dataset.pn) { this.close(); return; } this.open(el); if (this.pop) this.pop.dataset.for = el.dataset.pn; return; }
      if (this.pop && !e.target.closest('.pnote-pop')) this.close();
    }, true);
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && this.pop) { this.close(); e.stopPropagation(); }
      const el = e.target.closest && e.target.closest('.pnote');
      if (el && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); this.open(el); }
    }, true);
    window.addEventListener('hashchange', () => this.close());
    onPageScroll(() => this.close());
  }
};
// testo della nota da chiedere e pulire (una riga, senza parentesi quadre)
async function askPnote(value = '') {
  const v = await modal({ title: 'Nota a comparsa', text: 'Compare come ⓘ dopo il testo scelto: un tocco la apre. Utile per dettagli, esempi, eccezioni.', input: true, multiline: true, value, placeholder: 'Es. eccezione: nei bambini…', confirm: 'Aggiungi' });
  return v && String(v).trim() ? String(v).replace(/\]/g, ')').replace(/\n+/g, ' ').trim() : null;
}
function linkPdfCitations(md) {
  if (!md || !state.pdfs.length || md.indexOf(', p.') < 0) return md;
  return md.replace(/^(>\s*—\s*)([^\[\]\n]+?),\s*p\.\s*(\d+)([^\n]*)$/gm, (m, pre, name, pg, rest) => {
    const f = foldAccents(name.trim());
    const p = state.pdfs.find(x => foldAccents(x.name || '') === f);
    return p ? `${pre}[${name}, p. ${pg}${rest}](#/pdf/${p.id}/${pg})` : m;
  });
}
function renderMd(md) {
  const pre = cleanSimpleTex(repairMarkdownTables(repairAsciiDiagrams(md || '')));
  // Protegge i blocchi recintati (```ascii / codice) prima di renderXrefs/renderMarks/clozeRe/PNOTE_RE
  const codeStash = [];
  const withHtml = extractHtmlBlocks(pre).replace(/^([ \t]*`{3,}[^\n]*\n[\s\S]*?\n[ \t]*`{3,}[ \t]*)$/gm, m => {
    const id = codeStash.push(m) - 1;
    return `\nNB_CODE_STASH_${id}_END\n`;
  });
  const src = renderXrefs(linkPdfCitations(withHtml)
    .replace(IMG_MD_RE, (m, alt, id) => imgTagHtml(alt, id)));
  let src2 = renderMarks(src).replace(clozeRe(), (m, t) => { const [term, hint] = splitHint(t); return `<mark class="cz"${hint ? ` data-hint="${esc(hint)}"` : ''}>${term}</mark>`; })
    // v3.57: note a comparsa, scritte ^[testo della nota]: una ⓘ che si apre con un tocco
    .replace(PNOTE_RE, (m, t) => `<span class="pnote" role="button" tabindex="0" title="Nota" data-pn="${encodeURIComponent(t)}">ⓘ</span>`);
  if (codeStash.length) {
    src2 = src2.replace(/NB_CODE_STASH_(\d+)_END/g, (m, idx) => codeStash[+idx] ?? m);
  }
  let html;
  const mk = window.marked;
  if (mk && (mk.parse || typeof mk === 'function')) {
    html = mk.parse ? mk.parse(src2, { gfm: true, breaks: false }) : mk(src2);
  } else {
    html = src2.split(/\n{2,}/).map(p => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('')
      .replace(/&lt;mark class=&quot;(cz|kw|hl hl-[cafismygbpovrtlk])&quot;&gt;/g, '<mark class="$1">').replace(/&lt;\/mark&gt;/g, '</mark>')
      .replace(/&lt;u class=&quot;(ul(?: ul-[cafismygbpovrtlk])?)&quot;&gt;/g, '<u class="$1">').replace(/&lt;\/u&gt;/g, '</u>')
      .replace(/&lt;a class=&quot;xref&quot; href=&quot;(#\/sec\/[a-z0-9]+)&quot;(?: data-h=&quot;([^&]*)&quot;)?[^&]*?(?:&quot;[^&]*?)*&gt;(.*?)&lt;\/a&gt;/g, (m, href, h, txt) => `<a class="xref" href="${href}"${h ? ` data-h="${h}"` : ''}>${txt}</a>`)
      .replace(/&lt;span class=&quot;xref missing&quot;[^&]*?(?:&quot;[^&]*?)*&gt;(.*?)&lt;\/span&gt;/g, '<span class="xref missing">$1</span>')
      .replace(/&lt;img class=&quot;nb-img&quot; data-img=&quot;([a-z0-9]+)&quot;[^&]*?(?:&quot;[^&]*?)*&gt;/g, '<img class="nb-img" data-img="$1" alt="">');
  }
  if (window.DOMPurify) html = window.DOMPurify.sanitize(html);
  // Schemi ASCII: riquadro dedicato scorrevole orizzontalmente con pulsante Copia
  html = html.replace(/<pre><code([^>]*)>([\s\S]*?)<\/code><\/pre>/g, (m, attrs, inner) => {
    const isAscii = /language-ascii\b/i.test(attrs) || ASCII_BOX_RE.test(inner) || /\+[-=]{2,}\+/.test(inner);
    if (!isAscii) return `<div class="code-wrap"><pre><code${attrs}>${inner}</code></pre></div>`;
    return `<div class="ascii-wrap"><div class="ascii-bar"><span class="ascii-lbl">Schema ASCII</span><button type="button" class="ascii-cp" data-ascii-copy title="Copia lo schema">Copia</button></div><pre class="ascii-pre"><code${attrs}>${inner}</code></pre></div>`;
  });
  // v4.84: due o più immagini nello stesso paragrafo = affiancate, alla stessa altezza
  html = html.replace(/<p>((?:\s*<img [^>]*class="nb-img[^>]*>\s*(?:<br\s*\/?>)?\s*){2,})<\/p>/g,
    (m, inner) => `<div class="img-row">${inner.replace(/<br\s*\/?>/g, '').replace(/ img-f[lr]/g, '')}</div>`);
  return html.replace(/<table>/g, '<div class="table-wrap"><table>').replace(/<\/table>/g, '</table></div>');
}

function splitText(text, max = CHUNK_CHARS) {
  const paras = text.replace(/\r\n?/g, '\n').split(/\n\s*\n/);
  const out = [];
  let cur = '';
  for (const p of paras) {
    if (!p.trim()) continue;
    if (p.length > max) {
      if (cur) { out.push(cur); cur = ''; }
      for (let i = 0; i < p.length; i += max) out.push(p.slice(i, i + max));
      continue;
    }
    if (cur && cur.length + p.length + 2 > max) { out.push(cur); cur = ''; }
    cur = cur ? `${cur}\n\n${p}` : p;
  }
  if (cur.trim()) out.push(cur);
  return out;
}

const BULLET_RE = /^[•▪◦●■□➢➤►\-–*]\s+/;
const isListLine = l => /^(- |\d+\. )/.test(l);

// Formattazione di base senza AI: elenchi, righe spezzate dal PDF, titoli in maiuscolo, preservando tabelle e schemi ASCII.
function basicFormat(text) {
  const cleaned = cleanSimpleTex(repairMarkdownTables(repairAsciiDiagrams(String(text || '').replace(/\r\n?/g, '\n'))));
  const lines = cleaned.split('\n');
  const out = [];
  const isTbl = l => /^\|/.test(l) || isTableSepLine(l);
  const push = (line, kind) => {
    const prev = out[out.length - 1];
    const sameGroup = (kind === 'list' && isListLine(prev || '')) || (kind === 'table' && isTbl(prev || ''));
    if (prev !== undefined && prev !== '' && !sameGroup) out.push('');
    out.push(line);
  };
  let inFence = false;
  for (const raw of lines) {
    const l = raw.trim();
    if (/^```/.test(l)) { if (!inFence && out.length && out[out.length - 1] !== '') out.push(''); inFence = !inFence; out.push(raw); if (!inFence) out.push(''); continue; }
    if (inFence) { out.push(raw); continue; }
    if (!l) { if (out.length && out[out.length - 1] !== '') out.push(''); continue; }
    if (isTbl(l)) { push(l, 'table'); continue; }
    if (BULLET_RE.test(l)) { push('- ' + l.replace(BULLET_RE, ''), 'list'); continue; }
    if (/^\d{1,2}[.)]\s+/.test(l)) { push(l.replace(/^(\d{1,2})[.)]\s+/, '$1. '), 'list'); continue; }
    if (l.length < 80 && l === l.toUpperCase() && /[A-ZÀ-Ý]{3}/.test(l)) { push('### ' + l, 'block'); continue; }
    const prev = out[out.length - 1];
    if (prev && !prev.startsWith('#') && !isTbl(prev) && !/[.:;!?]$/.test(prev) && /^[a-zà-ÿ(,]/.test(l)) {
      out[out.length - 1] = prev.endsWith('-') ? prev.slice(0, -1) + l : `${prev} ${l}`;
      continue;
    }
    push(l, 'block');
  }
  return repairMarkdownTables(out.join('\n').replace(/\n{3,}/g, '\n\n').trim());
}

function firstLineTitle(text) {
  const line = (text || '').split('\n').map(l => l.trim()).find(Boolean) || 'Senza titolo';
  const clean = line.replace(/^#+\s*/, '').replace(BULLET_RE, '');
  return clean.length > 70 ? clean.slice(0, 67).trimEnd() + '…' : clean;
}

function parseQuestions(txt) {
  const out = [];
  let cur = null;
  for (const line of (txt || '').split('\n')) {
    const l = line.trim();
    let m;
    if ((m = l.match(/^(?:\d+[.)]\s*)?(?:\*\*)?D(?:omanda)?\s*[:.](?:\*\*)?\s*(.*)$/i))) {
      if (cur && cur.q) out.push(cur);
      cur = { q: m[1].trim(), a: '' };
    } else if (cur && (m = l.match(/^(?:\*\*)?R(?:isposta)?\s*[:.](?:\*\*)?\s*(.*)$/i))) {
      cur.a = cur.a ? `${cur.a}\n${m[1].trim()}` : m[1].trim();
    } else if (cur && l) {
      if (cur.a) cur.a += '\n' + l; else cur.q += ' ' + l;
    }
  }
  if (cur && cur.q) out.push(cur);
  return out.filter(x => x.q);
}
const aiText = md => xrefPlain(stripMarks(stripCloze(String(md || '').replace(/```html\s*\n([\s\S]*?)```/g, (m, h) => h.replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/gi, ' ').replace(/<[^>]+>/g, ' '))))).replace(IMG_MD_RE, (m, alt) => { const c = imgAltParse(alt).cap; return `[immagine${c ? `: ${c}` : ''}]`; });
const serializeQs = qs => (qs || []).map(x => `D: ${x.q}\nR: ${x.a}`).join('\n\n');

function parseAiNotes(raw) {
  let text = (raw || '').trim()
    .replace(/^```(?:markdown|md)?[ \t]*\n/i, '')
    .replace(/\n```\s*$/, '');
  let title = '';
  const tm = text.match(/^\s*\**TITOLO\**\s*:\s*(.+)$/im);
  if (tm) title = tm[1].replace(/\*+/g, '').trim();
  let notes = text;
  const ai = text.indexOf('===APPUNTI===');
  if (ai >= 0) notes = text.slice(ai + 13);
  else if (tm) notes = text.replace(tm[0], '');
  let qs = '';
  const di = notes.indexOf('===DOMANDE===');
  if (di >= 0) { qs = notes.slice(di + 13); notes = notes.slice(0, di); }
  return { title, md: cleanSimpleTex(repairMarkdownTables(repairAsciiDiagrams(notes.trim()))), questions: parseQuestions(qs) };
}

/* ---------------------------------------------------------------------
   AI: Gemini e Claude (chiamate dirette dal browser con la tua chiave)
   --------------------------------------------------------------------- */
function apiError(msg, status) {
  const e = new Error(msg);
  e.status = status;
  e.retryable = [429, 500, 502, 503, 504, 529].includes(status);
  return e;
}

const AI = {
  ready(p = S().provider) { return p === 'claude' ? !!S().claudeKey.trim() : !!S().geminiKey.trim(); },
  name(p = S().provider) { return p === 'claude' ? 'Claude' : 'Gemini'; },
  // riprova da sola i limiti al minuto e i sovraccarichi, aspettando quanto dice il servizio
  async withRetry(call, opts) {
    const waits = [15000, 40000, 60000];
    for (let i = 0; ; i++) {
      try {
        return await call();
      } catch (e) {
        // v3.93: sui modelli di riserva un solo nuovo tentativo per il sovraccarico (poi si cambia modello)
        const max = e.quota === 'minute' ? 3 : (opts.overloadRetries ?? 2);
        // un modello che non risponde in tempo non si riprova: si passa subito al prossimo
        if (e.retryable && !e.timeout && i < max && !opts.signal?.aborted) {
          const ms = Math.min(120000, Math.max(e.retryAfter ? e.retryAfter * 1000 + 1500 : 0, waits[i]));
          opts.onWait && opts.onWait(ms, e);
          await sleepAbortable(ms, opts.signal);
          continue;
        }
        if (e.quota === 'minute' && e.tokens) e.message += ' Se succede ancora, importa meno pagine per volta.';
        throw e;
      }
    }
  },
  async generate(opts) {
    // offline: lo dico subito, invece di riprovare più volte
    if (navigator.onLine === false) throw apiError('Sei offline: questa funzione usa l’AI e serve internet. Il resto dell’app funziona anche così.', 0);
    const p = opts.provider || S().provider;
    if (p === 'claude') return this.withRetry(() => callClaude(opts), opts);
    // Gemini: ogni modello ha la sua quota gratuita del giorno. Finita quella del
    // modello principale, si passa al modello di riserva fino all’azzeramento.
    const chain = GemQuota.chain();
    if (!chain.length) throw apiError(GemQuota.allGoneMsg(), 429);
    // v3.93: per i lavori lunghi (una lezione intera) ci sono altri modelli da provare se quelli scelti sono sovraccarichi
    const extra = (opts.extraModels || []).filter(m => !chain.includes(m) && !GemQuota.read()[m]);
    const all = [...chain, ...extra];
    let last = null, overloaded = [];
    for (const model of all) {
      if (extra.includes(model) && !overloaded.length) break;   // gli extra servono solo contro il sovraccarico
      try {
        if (last && opts.onModel) opts.onModel(model, last);
        const r = await this.withRetry(() => callGemini({ ...opts, model }), { ...opts, overloadRetries: model === all[0] ? 2 : 1 });
        if (last && last.quota) GemQuota.noteSwitch(GemQuota.main(), model);
        else if (overloaded.length) toast(`“${overloaded[0]}” era sovraccarico: ho usato “${model}”`);
        return r;
      } catch (e) {
        if (e.name === 'AbortError') throw e;
        if (e.quota === 'day' || e.quota === 'zero') { GemQuota.markOut(model, e.quota); last = e; continue; }
        // sovraccarico anche dopo i nuovi tentativi: si prova il modello successivo
        if ([500, 502, 503, 504, 529].includes(e.status)) { overloaded.push(model); last = e; continue; }
        // un modello di riserva che non esiste (o non accetta la richiesta): si passa al prossimo
        if (last && (e.status === 404 || e.status === 400 || e.status === 403)) continue;
        throw e;
      }
    }
    if (overloaded.length && last && !last.quota) {
      const e = apiError(`Gemini è sovraccarico in questo momento: ho provato ${overloaded.length === 1 ? `“${overloaded[0]}”` : `${overloaded.length} modelli (${overloaded.join(', ')})`}, più volte. Non dipende dalla tua chiave né da quello che hai chiesto: di solito passa in qualche minuto o un’ora.`, last.status);
      e.overloaded = true;
      throw e;
    }
    throw last || apiError(GemQuota.allGoneMsg(), 429);
  }
};

/* Quote gratuite di Gemini: i modelli finiti per oggi restano in pausa fino
   alla mezzanotte del Pacifico (le 9:00 in Italia, le 8:00 con l’ora legale) */
const GemQuota = {
  KEY: 'nb-gem-out',
  main() { return (S().geminiModel || '').trim().replace(/^models\//, '') || Settings.defaults.geminiModel; },
  backups() {
    return String(S().geminiBackup ?? Settings.defaults.geminiBackup).split(/[,\s]+/).map(x => x.trim().replace(/^models\//, '')).filter(Boolean);
  },
  read() {
    let o = {};
    try { o = JSON.parse(localStorage.getItem(this.KEY) || '{}') || {}; } catch { o = {}; }
    const now = Date.now();
    for (const k of Object.keys(o)) if (!(o[k] && o[k].until > now)) delete o[k];
    return o;
  },
  chain() {
    const out = this.read();
    return [...new Set([this.main(), ...this.backups()])].filter(m => !out[m]);
  },
  markOut(model, why) {
    const o = this.read();
    // "limite 0": il modello non ha richieste gratuite, inutile riprovarlo prima di domani
    o[model] = { until: geminiResetTs(), why };
    try { localStorage.setItem(this.KEY, JSON.stringify(o)); } catch { /* solo un promemoria */ }
  },
  paused() { return Object.entries(this.read()).map(([m, v]) => ({ model: m, ...v })); },
  clear() { try { localStorage.removeItem(this.KEY); } catch { /* niente */ } },
  noteSwitch(from, to) {
    if (from === to) return;
    const k = `nb-gem-switch:${to}:${new Date(geminiResetTs()).toDateString()}`;
    try { if (sessionStorage.getItem(k)) return; sessionStorage.setItem(k, '1'); } catch { /* niente */ }
    toast(`“${from}” ha finito le richieste gratuite di oggi: uso “${to}” fino alle ${geminiResetLabel()}`);
  },
  allGoneMsg() {
    return `Per oggi sono finite le richieste gratuite di tutti i modelli Gemini scelti (${[this.main(), ...this.backups()].join(', ')}). Ripartono alle ${geminiResetLabel()}. Intanto puoi usare Claude o aggiungere un altro modello di riserva in Impostazioni.`;
  }
};
function geminiResetTs() {
  const now = new Date();
  const la = new Date(now.toLocaleString('en-US', { timeZone: 'America/Los_Angeles' }));
  const off = la.getTime() - now.getTime();
  const mid = new Date(la);
  mid.setHours(24, 0, 0, 0);
  return mid.getTime() - off;
}
const geminiResetLabel = () => new Date(geminiResetTs()).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });

// Legge dal 429 di Google quale limite è scattato: al minuto o al giorno, richieste o token
function geminiQuotaInfo(data) {
  const det = Array.isArray(data?.error?.details) ? data.error.details : [];
  const viol = det.filter(d => /QuotaFailure/.test(d['@type'] || '')).flatMap(d => d.violations || []);
  const ids = viol.map(v => `${v.quotaId || ''} ${v.quotaMetric || ''}`).join(' ');
  const msg = String(data?.error?.message || '');
  const valRaw = viol.map(v => v.quotaValue).find(v => v !== undefined && v !== null && v !== '');
  const msgLimit = msg.match(/limit:\s*(\d+)/i);
  const value = valRaw !== undefined ? +valRaw : msgLimit ? +msgLimit[1] : null;
  const retry = det.find(d => /RetryInfo/.test(d['@type'] || ''))?.retryDelay;
  const retryAfter = retry ? parseFloat(retry) : (msg.match(/retry in ([\d.]+)\s*s/i) || [])[1] ? parseFloat(msg.match(/retry in ([\d.]+)\s*s/i)[1]) : 0;
  const all = `${ids} ${msg}`;
  return {
    kind: /PerDay|per_day|per day|daily/i.test(all) ? 'day' : /PerMinute|per_minute|per minute/i.test(all) ? 'minute' : '',
    tokens: /token/i.test(ids || msg),
    free: /free.?tier/i.test(all),
    value: Number.isFinite(value) ? value : null,
    retryAfter: Number.isFinite(retryAfter) ? retryAfter : 0
  };
}
function geminiQuotaError(data, model) {
  const q = geminiQuotaInfo(data);
  const free = q.free ? ' gratuite' : '';
  let e;
  if (q.value === 0) {
    e = apiError(`Con la tua chiave il modello “${model}” non ha richieste${free} a disposizione (limite 0). Scegli un altro modello in Impostazioni, per esempio un Flash.`, 429);
    e.quota = 'zero';
    e.retryable = false;
  } else if (q.kind === 'day') {
    e = apiError(`Per oggi hai usato tutte le${q.value ? ` ${q.value}` : ''} richieste${free} di “${model}”. Ripartono alle ${geminiResetLabel()}.`, 429);
    e.quota = 'day';
    e.retryable = false;
  } else if (q.kind === 'minute') {
    e = apiError(q.tokens
      ? `Testo o PDF troppo lungo per il limite${q.free ? ' gratuito' : ''} di Gemini al minuto${q.value ? ` (${q.value.toLocaleString('it-IT')} token)` : ''}.`
      : `Troppe richieste a Gemini nello stesso minuto${q.value ? ` (al massimo ${q.value})` : ''}.`, 429);
    e.quota = 'minute';
    e.tokens = q.tokens;
  } else {
    const m = String(data?.error?.message || '').split('\n')[0].slice(0, 220).replace(/[.\s]+$/, '');
    e = apiError(`Gemini ha rifiutato la richiesta per un limite di quota${m ? `: ${m}` : ''}. Controlla l’uso della chiave su Google AI Studio.`, 429);
    e.quota = 'other';
  }
  e.retryAfter = q.retryAfter;
  return e;
}

/* v3.96: ogni richiesta all’AI ha un tempo massimo. Prima, se il servizio non rispondeva,
   l’attesa poteva durare all’infinito (“Preparo la scaletta…” bloccato). Scaduto il tempo,
   vale come un sovraccarico: si riprova e poi si passa a un altro modello. */
function aiTimer(signal, ms, who) {
  const ctl = new AbortController();
  let timedOut = false;
  const t = setTimeout(() => { timedOut = true; ctl.abort(); }, ms);
  const onAbort = () => ctl.abort();
  if (signal) { if (signal.aborted) ctl.abort(); else signal.addEventListener('abort', onAbort, { once: true }); }
  return {
    signal: ctl.signal,
    done() { clearTimeout(t); if (signal) signal.removeEventListener('abort', onAbort); },
    check(e) {
      if (!timedOut) return e;
      const m = Math.round(ms / 60000);
      const err = apiError(`${who} non ha risposto entro ${m >= 1 ? `${m} ${m === 1 ? 'minuto' : 'minuti'}` : `${Math.round(ms / 1000)} secondi`}: di solito è sovraccarico.`, 504);
      err.timeout = true;
      return err;
    }
  };
}
async function callGemini({ system, text, pdfBase64, audio, file, images, json, maxTokens = 32768, signal, model: forced, timeoutMs }) {
  const key = S().geminiKey.trim();
  const model = forced || GemQuota.main();
  const parts = [];
  if (pdfBase64) parts.push({ inline_data: { mime_type: 'application/pdf', data: pdfBase64 } });
  // v3.62: l’audio di una risposta a voce (WAV), per trascriverla e valutarla insieme
  if (audio) parts.push({ inline_data: { mime_type: audio.mime, data: audio.data } });
  // v3.88: un file grande già caricato su Gemini (la lezione intera)
  if (file) parts.push({ file_data: { mime_type: file.mime, file_uri: file.uri } });
  // v3.95: foto (lavagne, appunti a mano, diapositive)
  (images || []).forEach(im => parts.push({ inline_data: { mime_type: im.mime, data: im.data } }));
  parts.push({ text });
  const body = { contents: [{ role: 'user', parts }], generationConfig: { maxOutputTokens: maxTokens } };
  if (json) body.generationConfig.responseMimeType = 'application/json';
  if (system) body.system_instruction = { parts: [{ text: system }] };
  let res, data;
  const tm = aiTimer(signal, timeoutMs || (file || audio || pdfBase64 ? 600000 : 150000), 'Gemini');
  try {
    res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify(body),
      signal: tm.signal
    });
    data = await res.json().catch(e => { if (e.name === 'AbortError') throw e; return {}; });
  } catch (e) {
    tm.done();
    const t = tm.check(e);
    if (t !== e) throw t;
    if (e.name === 'AbortError') throw e;
    throw apiError('Connessione a Gemini non riuscita. Controlla internet.', 0);
  }
  tm.done();
  if (!res.ok) {
    const m = data.error?.message || res.statusText;
    let msg = `Gemini: ${m}`;
    if (res.status === 400 && /api key/i.test(m)) msg = 'La chiave Gemini non è valida. Controllala in Impostazioni.';
    else if (res.status === 403) msg = 'La chiave Gemini non ha accesso a questo modello.';
    else if (res.status === 404) msg = `Il modello “${model}” non esiste più. Scegline un altro con “Carica modelli” in Impostazioni.`;
    else if (res.status === 429) throw geminiQuotaError(data, model);
    else if (res.status === 503) msg = `Gemini è sovraccarico in questo momento (non è un limite della tua chiave)${m ? `: ${m}` : ''}.`;
    throw apiError(msg, res.status);
  }
  const cand = data.candidates?.[0];
  if (!cand) {
    const br = data.promptFeedback?.blockReason;
    throw apiError(br ? `Gemini ha bloccato la richiesta (${br}).` : 'Gemini non ha restituito una risposta.', 0);
  }
  const out = (cand.content?.parts || []).filter(p => p.text && !p.thought).map(p => p.text).join('');
  if (!out.trim()) {
    const fr = cand.finishReason;
    throw apiError(fr === 'MAX_TOKENS'
      ? 'Risposta troppo lunga: riduci le pagine per sezione.'
      : `Gemini non ha restituito testo${fr ? ` (${fr})` : ''}.`, 0);
  }
  return { text: out, truncated: cand.finishReason === 'MAX_TOKENS' };
}

// v5.28: generazione immagini nativa via API Gemini (usata da “Lavagna” illustrata)
const GEMINI_IMG_MODELS = ['gemini-2.5-flash-image', 'gemini-3-pro-image-preview', 'gemini-2.0-flash-exp-image-generation'];
async function callGeminiImage({ prompt, aspectRatio = '16:9', model = '', signal, timeoutMs = 150000 }) {
  const key = (S().geminiKey || '').trim();
  if (!key) throw apiError('Per la Lavagna illustrata serve la chiave Gemini in Impostazioni → Intelligenza artificiale (oppure usa “Lavagna nitida”).', 0);
  if (navigator.onLine === false) throw apiError('Sei offline: per la Lavagna illustrata serve internet.', 0);
  const custom = (model || S().lavagnaImgModel || '').trim();
  const candidates = custom ? [custom, ...GEMINI_IMG_MODELS.filter(m => m !== custom)] : GEMINI_IMG_MODELS;
  let lastErr = null;
  for (const mdl of candidates) {
    const body = {
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        responseModalities: ['IMAGE', 'TEXT'],
        ...(aspectRatio ? { imageConfig: { aspectRatio } } : {})
      }
    };
    const tm = aiTimer(signal, timeoutMs, 'Gemini Immagini');
    let res, data;
    try {
      res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(mdl)}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify(body),
        signal: tm.signal
      });
      data = await res.json().catch(e => { if (e.name === 'AbortError') throw e; return {}; });
    } catch (e) {
      tm.done();
      const t = tm.check(e);
      if (t !== e) throw t;
      if (e.name === 'AbortError') throw e;
      throw apiError('Connessione a Gemini non riuscita. Controlla internet.', 0);
    }
    tm.done();
    if (!res.ok) {
      const m = data.error?.message || res.statusText || '';
      // Se il modello non supporta imageConfig o non esiste/non è abilitato, prova il successivo
      if (res.status === 404 || (res.status === 400 && /imageConfig|aspectRatio|responseModalities|not supported/i.test(m))) {
        lastErr = apiError(`Modello immagini ${mdl}: ${m}`, res.status);
        // Riprova lo stesso modello senza imageConfig se era quello il rifiuto
        if (res.status === 400 && /imageConfig|aspectRatio/i.test(m)) {
          try {
            const res2 = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(mdl)}:generateContent`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
              body: JSON.stringify({ contents: body.contents, generationConfig: { responseModalities: ['IMAGE', 'TEXT'] } }),
              signal
            });
            const data2 = await res2.json().catch(() => ({}));
            if (res2.ok) {
              const parts2 = data2.candidates?.[0]?.content?.parts || [];
              const imgPart2 = parts2.find(p => (p.inlineData || p.inline_data)?.data);
              if (imgPart2) {
                const idata = imgPart2.inlineData || imgPart2.inline_data;
                return { base64: idata.data, mime: idata.mimeType || idata.mime_type || 'image/png', model: mdl };
              }
            }
          } catch { /* passa al modello successivo */ }
        }
        continue;
      }
      if (res.status === 429) {
        lastErr = apiError(`Quota esaurita per ${mdl}. Puoi usare “Lavagna nitida” (funziona anche sul piano gratuito).`, 429);
        continue;
      }
      if (res.status === 400 && /api key/i.test(m)) throw apiError('La chiave Gemini non è valida. Controllala in Impostazioni.', 400);
      if (res.status === 403) { lastErr = apiError(`La chiave Gemini non ha accesso a ${mdl}.`, 403); continue; }
      lastErr = apiError(`Gemini Immagini (${mdl}): ${m}`, res.status);
      continue;
    }
    const parts = data.candidates?.[0]?.content?.parts || [];
    const imgPart = parts.find(p => (p.inlineData || p.inline_data)?.data);
    if (imgPart) {
      const idata = imgPart.inlineData || imgPart.inline_data;
      return { base64: idata.data, mime: idata.mimeType || idata.mime_type || 'image/png', model: mdl };
    }
    lastErr = apiError(`Il modello ${mdl} ha risposto senza immagine.`, 0);
  }
  throw lastErr || apiError('Nessun modello Gemini per immagini disponibile con questa chiave. Usa “Lavagna nitida” qui sotto!', 0);
}

/* v3.88: file grandi per Gemini (le lezioni audio). Il file si carica una volta sul
   servizio File di Gemini, dove resta 48 ore; poi le richieste lo citano con il suo indirizzo. */
const GemFiles = {
  KEY: 'nb-gem-files',
  read() { try { return JSON.parse(localStorage.getItem(this.KEY) || '{}'); } catch { return {}; } },
  write(o) { try { localStorage.setItem(this.KEY, JSON.stringify(o)); } catch { /* niente */ } },
  cached(id, size) {
    const o = this.read();
    const now = Date.now();
    let changed = false;
    Object.keys(o).forEach(k => { if (o[k].exp < now) { delete o[k]; changed = true; } });
    if (changed) this.write(o);
    const c = o[id];
    return c && c.size === size && c.key === S().geminiKey.trim().slice(-6) ? c : null;
  },
  async ensure(id, blob, mime, name, onP = () => {}, signal) {
    const hit = this.cached(id, blob.size);
    if (hit) return { uri: hit.uri, mime: hit.mime };
    const f = await this.upload(blob, mime, name, onP, signal);
    const o = this.read();
    // 48 ore sul servizio: ne conto 40, per sicurezza
    o[id] = { uri: f.uri, mime: f.mime, size: blob.size, exp: Date.now() + 40 * 3600 * 1000, key: S().geminiKey.trim().slice(-6) };
    this.write(o);
    return f;
  },
  forget(id) { const o = this.read(); delete o[id]; this.write(o); },
  async upload(blob, mime, name, onP, signal) {
    const key = S().geminiKey.trim();
    if (!key) throw apiError('Serve la chiave di Gemini: aggiungila in Impostazioni → Intelligenza artificiale.', 0);
    if (navigator.onLine === false) throw apiError('Sei offline: per l’AI serve internet.', 0);
    let start;
    try {
      start = await fetch('https://generativelanguage.googleapis.com/upload/v1beta/files', {
        method: 'POST',
        headers: { 'x-goog-api-key': key, 'X-Goog-Upload-Protocol': 'resumable', 'X-Goog-Upload-Command': 'start', 'X-Goog-Upload-Header-Content-Length': String(blob.size), 'X-Goog-Upload-Header-Content-Type': mime, 'Content-Type': 'application/json' },
        body: JSON.stringify({ file: { display_name: String(name || 'audio').slice(0, 100) } }),
        signal
      });
    } catch (e) { if (e.name === 'AbortError') throw e; throw apiError('Connessione a Gemini non riuscita. Controlla internet.', 0); }
    if (!start.ok) { const d = await start.json().catch(() => ({})); throw apiError(`Gemini non accetta il file: ${d.error?.message || start.statusText}`, start.status); }
    const url = start.headers.get('x-goog-upload-url');
    if (!url) throw apiError('Gemini non ha dato l’indirizzo per caricare il file.', 0);
    // il caricamento vero, con l’avanzamento
    const data = await new Promise((resolve, reject) => {
      const x = new XMLHttpRequest();
      x.open('POST', url);
      x.setRequestHeader('X-Goog-Upload-Offset', '0');
      x.setRequestHeader('X-Goog-Upload-Command', 'upload, finalize');
      x.upload.onprogress = e => { if (e.lengthComputable) onP(e.loaded / e.total); };
      x.onload = () => { try { const j = JSON.parse(x.responseText || '{}'); if (x.status >= 200 && x.status < 300) resolve(j); else reject(apiError(`Caricamento su Gemini non riuscito: ${j.error?.message || x.status}`, x.status)); } catch { reject(apiError('Caricamento su Gemini non riuscito.', x.status)); } };
      x.onerror = () => reject(apiError('Connessione interrotta durante il caricamento su Gemini.', 0));
      x.onabort = () => reject(Object.assign(new Error('Annullato'), { name: 'AbortError' }));
      if (signal) signal.addEventListener('abort', () => x.abort(), { once: true });
      x.send(blob);
    });
    let f = data.file || data;
    // Gemini prepara il file: di solito pochi secondi
    for (let i = 0; i < 90 && f.state === 'PROCESSING'; i++) {
      await sleepAbortable(2000, signal);
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/${f.name}`, { headers: { 'x-goog-api-key': key }, signal });
      f = await r.json().catch(() => f);
    }
    if (f.state === 'FAILED' || !f.uri) throw apiError('Gemini non riesce a leggere questo file audio (formato non supportato?).', 0);
    if (f.state === 'PROCESSING') throw apiError('Gemini sta ancora preparando il file: riprova tra un minuto.', 0);
    return { uri: f.uri, mime: f.mimeType || mime, name: f.name };
  }
};

async function callClaude({ system, text, pdfBase64, images, maxTokens = 16000, signal, timeoutMs }) {
  const key = S().claudeKey.trim();
  const model = (S().claudeModel || '').trim() || Settings.defaults.claudeModel;
  const content = [];
  if (pdfBase64) content.push({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: pdfBase64 } });
  (images || []).forEach(im => content.push({ type: 'image', source: { type: 'base64', media_type: im.mime, data: im.data } }));
  content.push({ type: 'text', text });
  const body = { model, max_tokens: Math.min(maxTokens, 16000), messages: [{ role: 'user', content }] };
  if (system) body.system = system;
  let res, data;
  const tm = aiTimer(signal, timeoutMs || (pdfBase64 || (images || []).length ? 400000 : 180000), 'Claude');
  try {
    res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': key,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true'
      },
      body: JSON.stringify(body),
      signal: tm.signal
    });
    data = await res.json().catch(e => { if (e.name === 'AbortError') throw e; return {}; });
  } catch (e) {
    tm.done();
    const t = tm.check(e);
    if (t !== e) throw t;
    if (e.name === 'AbortError') throw e;
    throw apiError('Connessione a Claude non riuscita. Controlla internet.', 0);
  }
  tm.done();
  if (!res.ok) {
    const m = data.error?.message || res.statusText;
    let msg = `Claude: ${m}`;
    if (res.status === 401) msg = 'La chiave Claude non è valida. Controllala in Impostazioni.';
    else if (res.status === 404) msg = `Il modello “${model}” non esiste. Scegline un altro con “Carica modelli” in Impostazioni.`;
    else if (res.status === 429) msg = 'Limite di richieste Claude raggiunto. Riprova tra qualche minuto.';
    else if (res.status === 529) msg = 'Claude è sovraccarico in questo momento.';
    throw apiError(msg, res.status);
  }
  const out = (data.content || []).filter(b => b.type === 'text').map(b => b.text).join('');
  if (!out.trim()) throw apiError('Claude non ha restituito testo.', 0);
  return { text: out, truncated: data.stop_reason === 'max_tokens' };
}

async function listModels(provider) {
  if (provider === 'claude') {
    const res = await fetch('https://api.anthropic.com/v1/models?limit=100', {
      headers: { 'x-api-key': S().claudeKey.trim(), 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' }
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error?.message || 'Impossibile leggere i modelli Claude');
    return (data.data || []).map(m => ({ id: m.id, label: m.display_name || m.id }));
  }
  const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000', {
    headers: { 'x-goog-api-key': S().geminiKey.trim() }
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error?.message || 'Impossibile leggere i modelli Gemini');
  return (data.models || [])
    .filter(m => (m.supportedGenerationMethods || []).includes('generateContent') && /gemini/i.test(m.name))
    .map(m => ({ id: m.name.replace(/^models\//, ''), label: m.displayName || m.name }));
}

/* Istruzioni per l’AI */
function formatSystem({ cloze, questions } = {}) {
  return [
    promptText('format').trim() + (typeof styleRulesBlock === 'function' ? styleRulesBlock() : ''),
    '',
    'Regole tecniche, da rispettare sempre:',
    '- Copia senza modifiche, nella stessa posizione, ogni riferimento a immagine nel formato ![testo](img:codice).',
    '- Mantieni le evidenziature {{lettera|testo}} e sottolineature {{u|testo}} / {{u<colore>|testo}}, es. {{c|frase}} o {{ur|concetto chiave}}.',
    '- Mantieni i collegamenti ad altre pagine nel formato [[Titolo]].',
    cloze
      ? '- Racchiudi tra == e == i termini chiave da memorizzare (definizioni, nomi, valori, criteri), es. ==insulina==. Al massimo uno o due per frase o per cella, mai un’intera frase.'
      : '- Non usare la sintassi ==...==.',
    '',
    'Formato della risposta, senza nessun altro testo prima o dopo:',
    'TITOLO: <titolo breve della sezione>',
    '===APPUNTI===',
    '<appunti in Markdown>',
    ...(questions ? [
      '===DOMANDE===',
      'D: <domanda>',
      'R: <risposta sintetica>',
      '(da 5 a 12 domande che coprono i concetti più importanti, utili per il richiamo attivo)'
    ] : [])
  ].join('\n');
}

async function aiFormatNotes({ text, pdfBase64, cloze, questions, signal, onWait }) {
  const user = pdfBase64
    ? 'Trasforma queste pagine del PDF in appunti di studio seguendo le regole.'
    : `Testo da trasformare in appunti:\n\n${text}`;
  const r = await AI.generate({ system: formatSystem({ cloze, questions }), text: user, pdfBase64, signal, onWait });
  const parsed = parseAiNotes(r.text);
  if (!parsed.md) throw new Error('L’AI non ha restituito appunti utilizzabili.');
  return { ...parsed, truncated: r.truncated };
}

/* ---------------------------------------------------------------------
   PDF
   --------------------------------------------------------------------- */
let pdfjsLoading = null;
async function ensurePdfJs() {
  if (window.pdfjsLib) return;
  if (!pdfjsLoading) pdfjsLoading = (async () => {
    try {
      window.pdfjsLib = await import(libUrl(LIBS.pdfjs));
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = libUrl(LIBS.pdfjsWorker);
    } catch (err) {
      await loadScript(LIBS.pdfjsOld);
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = LIBS.pdfjsOldWorker;
    }
  })();
  try { await pdfjsLoading; } finally { if (!window.pdfjsLib) pdfjsLoading = null; }
}
async function ensurePdfLib() { if (!window.PDFLib) await loadScript(libUrl(LIBS.pdflib)); }

async function pageText(doc, n) {
  const page = await doc.getPage(n);
  const tc = await page.getTextContent();
  let s = '';
  for (const it of tc.items) {
    if (!('str' in it)) continue;
    s += it.str;
    if (it.hasEOL) s += '\n';
    else if (it.str && !it.str.endsWith(' ')) s += ' ';
  }
  return s.replace(/[ \t]+\n/g, '\n').replace(/ {2,}/g, ' ');
}
async function extractRange(doc, from, to) {
  const out = [];
  for (let p = from; p <= to; p++) out.push(await pageText(doc, p));
  return out.join('\n\n');
}
async function subsetPdfBase64(job, from, to) {
  await ensurePdfLib();
  if (!job.pdfLibDoc) job.pdfLibDoc = await window.PDFLib.PDFDocument.load(job.pdf.bytes, { ignoreEncryption: true });
  const out = await window.PDFLib.PDFDocument.create();
  const idx = [];
  for (let p = from; p <= to; p++) idx.push(p - 1);
  const pages = await out.copyPages(job.pdfLibDoc, idx);
  pages.forEach(pg => out.addPage(pg));
  const b64 = await out.saveAsBase64();
  if (b64.length > MAX_PDF_B64) throw new Error('Queste pagine pesano troppo per l’AI: riduci le pagine per sezione.');
  return b64;
}

async function openPdf(file) {
  await ensurePdfJs();
  const bytes = new Uint8Array(await file.arrayBuffer());
  let doc;
  try {
    // pdf.js trasferisce il buffer al worker: gli passo una copia per non svuotare `bytes`
    doc = await window.pdfjsLib.getDocument({ data: bytes.slice() }).promise;
  } catch (e) {
    if (e && e.name === 'PasswordException') throw new Error('Il PDF è protetto da password.');
    throw new Error('Non riesco ad aprire questo PDF.');
  }
  const sample = Math.min(3, doc.numPages);
  let chars = 0;
  for (let p = 1; p <= sample; p++) chars += (await pageText(doc, p)).replace(/\s/g, '').length;
  return {
    name: file.name,
    base: file.name.replace(/\.pdf$/i, ''),
    bytes,
    doc,
    pages: doc.numPages,
    scanned: chars / sample < 25
  };
}

/* ---------------------------------------------------------------------
   Interfaccia: componenti comuni
   --------------------------------------------------------------------- */
function setView(html) { const v = $('#view'); v.onclick = null; v.innerHTML = html; }
// v5.24: in modalità Affianca il pannello principale (.app) scorre in modo indipendente
function pageScrollEl() {
  if (document.body.classList.contains('split-open') && !document.documentElement.classList.contains('pdf-open')) {
    const app = document.querySelector('.app');
    if (app && getComputedStyle(app).overflowY !== 'visible') return app;
  }
  return null;
}
function pageScrollY() {
  const el = pageScrollEl();
  return el ? el.scrollTop : window.scrollY;
}
function pageScrollTo(y) {
  const el = pageScrollEl();
  if (el) el.scrollTop = y;
  else window.scrollTo(0, y);
}
function onPageScroll(fn, opts = { passive: true }) {
  window.addEventListener('scroll', fn, opts);
  const app = document.querySelector('.app');
  if (app) app.addEventListener('scroll', fn, opts);
  return () => {
    window.removeEventListener('scroll', fn, opts);
    if (app) app.removeEventListener('scroll', fn, opts);
  };
}
// v3.56: con una tastiera collegata al tablet, Cancella in un campo già vuoto (o con il
// cursore all’inizio) non ha niente da cancellare; Android allora lo passa al sistema,
// che lo tratta come “Indietro” e chiudeva la finestra aperta. Qui lo trattengo.
document.addEventListener('keydown', e => {
  if (e.key !== 'Backspace' || e.ctrlKey || e.metaKey || e.altKey) return;
  const t = e.target;
  if (!t || !t.tagName) return;
  if (t.tagName === 'TEXTAREA' || (t.tagName === 'INPUT' && /^(text|search|email|url|tel|password|number|)$/i.test(t.type || ''))) {
    let empty = false;
    try { empty = !t.value || (t.selectionStart === 0 && t.selectionEnd === 0); } catch { empty = !t.value; }
    if (empty) e.preventDefault();
  } else if (t.isContentEditable && !t.textContent.trim()) e.preventDefault();
}, true);
function on(sel, ev, fn, root = $('#view')) { $$(sel, root).forEach(el => el.addEventListener(ev, fn)); }
function addCleanup(fn) { cleanups.push(fn); }
function go(hash) { if (location.hash === hash) route(); else location.hash = hash; }

/* ---------------------------------------------------------------------
   v4.02: barre e menu che restano nello schermo
   Una barra fissa (selezione, menu del tasto destro, formattazione) non deve
   mai finire mezza fuori: si misura e si sposta dentro i bordi. Se non ci sta
   in larghezza, scorre al suo interno.
   --------------------------------------------------------------------- */
/* v4.02: le file di tasti che scorrono di lato (strumenti, schede) sfumano dal lato dove
   continuano, così si vede che c’è dell’altro invece di sembrare tagliate. */
const SCROLL_ROWS = '.tabs, .pdf-tools, .pdf-tabs, .pad-tools, .pad-shapes, .edit-tools, .map-etools, .au-top, .au-ctl, .sh-tools, .split-tools';
function scrollHint(el) {
  if (!el || el.dataset.scHint) return;
  el.dataset.scHint = '1';
  let ro = null;
  const upd = () => {
    if (!el.isConnected) {
      window.removeEventListener('resize', upd);
      if (ro) { ro.disconnect(); ro = null; }
      return;
    }
    const more = el.scrollWidth - el.clientWidth;
    el.classList.toggle('sc-l', more > 4 && el.scrollLeft > 4);
    el.classList.toggle('sc-r', more > 4 && el.scrollLeft < more - 4);
  };
  el.addEventListener('scroll', upd, { passive: true });
  if (typeof ResizeObserver !== 'undefined') { ro = new ResizeObserver(upd); ro.observe(el); }
  window.addEventListener('resize', upd);
  setTimeout(upd, 60);
  upd();
}
function watchScrollRows() {
  const scan = root => {
    if (!root || root.nodeType !== 1) return;
    if (root.matches && root.matches(SCROLL_ROWS)) scrollHint(root);
    if (root.querySelectorAll) root.querySelectorAll(SCROLL_ROWS).forEach(scrollHint);
  };
  scan(document.body);
  if (typeof MutationObserver === 'undefined') return;
  let t = 0;
  const mo = new MutationObserver(ms => {
    const add = ms.some(m => m.addedNodes.length);
    if (!add || t) return;
    t = setTimeout(() => { t = 0; scan(document.body); }, 120);
  });
  mo.observe(document.body, { childList: true, subtree: true });
}

function clampFixed(el, { centerX = null, left = null, top = null, gap = 8, bottomGap = null } = {}) {
  if (!el || el.hidden) return;
  const vw = window.innerWidth, vh = window.innerHeight;
  el.style.maxWidth = `${Math.max(140, vw - gap * 2)}px`;
  const w = el.offsetWidth || 0;
  const h = el.offsetHeight || 0;
  if (centerX !== null && Number.isFinite(centerX)) {
    const half = w / 2;
    const lo = gap + half, hi = vw - gap - half;
    el.style.left = `${Math.round(lo > hi ? vw / 2 : Math.max(lo, Math.min(hi, centerX)))}px`;
  } else if (left !== null && Number.isFinite(left)) {
    el.style.left = `${Math.round(Math.max(gap, Math.min(Math.max(gap, vw - gap - w), left)))}px`;
  }
  if (top !== null && Number.isFinite(top)) {
    const max = vh - (bottomGap ?? gap) - h;
    el.style.top = `${Math.round(Math.max(gap, Math.min(Math.max(gap, max), top)))}px`;
  }
}

function toast(msg, kind = '', action = null) {
  if (kind === 'err') ErrLog.add('msg', msg);
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.textContent = msg;
  if (action) {
    // un solo “Annulla” alla volta: vale per l’ultima modifica
    $$('#toasts .toast.has-act').forEach(t => t.remove());
    el.classList.add('has-act');
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'toast-act';
    b.textContent = action.label;
    b.addEventListener('click', () => { el.remove(); action.fn(); });
    el.appendChild(b);
  }
  const box = $('#toasts');
  while (box.children.length >= 2) box.firstElementChild.remove();
  box.appendChild(el);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 300); }, action ? 6000 : 3400);
}

function modal({ title, text = '', input = false, multiline = false, allowEmpty = false, value = '', placeholder = '', confirm = 'Conferma', cancel = 'Annulla', danger = false }) {
  return new Promise(resolve => {
    const root = $('#modalRoot');
    const prevFocus = document.activeElement;
    root.innerHTML = `
      <div class="overlay">
        <div class="modal" role="dialog" aria-modal="true" aria-labelledby="mTitle">
          <h2 id="mTitle">${esc(title)}</h2>
          ${text ? `<p>${esc(text)}</p>` : ''}
          ${input ? (multiline
            ? `<textarea class="input card-ta mono-ta" id="mInput" rows="9" spellcheck="false" placeholder="${esc(placeholder)}">${esc(value)}</textarea>`
            : `<input class="input" id="mInput" value="${esc(value)}" placeholder="${esc(placeholder)}" autocomplete="off">`) : ''}
          <div class="modal-actions">
            <button class="btn ghost" data-m="no">${esc(cancel)}</button>
            <button class="btn ${danger ? 'danger-solid' : 'primary'}" data-m="yes">${esc(confirm)}</button>
          </div>
        </div>
      </div>`;
    const close = v => {
      root.innerHTML = '';
      document.removeEventListener('keydown', onKey, true);
      if (prevFocus && prevFocus.focus) prevFocus.focus();
      resolve(v);
    };
    const ok = () => {
      if (input) {
        const v = $('#mInput').value.trim();
        if (!v && !allowEmpty) { $('#mInput').focus(); return; }
        close(v);
      } else close(true);
    };
    const onKey = e => {
      if (e.key === 'Escape') { e.stopPropagation(); close(null); }
      else if (e.key === 'Enter' && !(multiline && !(e.ctrlKey || e.metaKey))) { e.preventDefault(); e.stopPropagation(); ok(); }
    };
    $('[data-m="yes"]', root).onclick = ok;
    $('[data-m="no"]', root).onclick = () => close(null);
    $('.overlay', root).addEventListener('click', e => { if (e.target.classList.contains('overlay')) close(null); });
    document.addEventListener('keydown', onKey, true);
    setTimeout(() => (input ? $('#mInput') : $('[data-m="yes"]', root))?.focus(), 30);
  });
}

function updateBadge() {
  const live = liveSecs();
  const dueN = live.filter(isDue).length + dueAddonsOf(live).length + FirstRead.dueToday(live).length;
  const b = $('#dueBadge');
  if (b) {
    b.textContent = dueN;
    b.hidden = dueN === 0;
  }
  const cc = cardCounts(state.cards);
  const cb = $('#cardBadge');
  if (cb) {
    const n = cc.l + cc.r;
    cb.textContent = n;
    cb.hidden = n === 0;
  }
  // Numero sull’icona dell’app installata, dove il sistema lo supporta
  if (navigator.setAppBadge) {
    const total = S().lowStim ? 0 : dueN + cc.l + cc.r;
    (total ? navigator.setAppBadge(total) : navigator.clearAppBadge()).catch(() => {});
  }
}

function applyTheme() {
  const t = S().theme;
  const theme = t === 'auto' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : (['light', 'sepia'].includes(t) ? t : 'dark');
  const html = document.documentElement;
  html.dataset.theme = theme;
  // v3.91: lo stile (forme, caratteri, colori): il nuovo “Vetrino” o quello di prima
  const look = S().look === 'classic' ? 'classic' : 'vetrino';
  html.dataset.look = look;
  html.style.setProperty('--read-font', READ_FONTS[S().readFont] || READ_FONTS.literata);
  html.style.setProperty('--read-size', READ_SIZES[S().readSize] || READ_SIZES.m);
  html.style.setProperty('--read-lh', READ_LH[S().readSpacing] || READ_LH.normal);
  // v4.72: vista a basso stimolo: testo un po’ più grande, niente numeri, badge, animazioni e decorazioni
  const low = !!S().lowStim;
  html.classList.toggle('lowstim', low);
  const uiScale = Math.max(0.85, Math.min(1.5, +S().uiScale || 1.12)) + (low ? 0.08 : 0);
  html.style.setProperty('--ui-scale', String(Math.min(1.6, uiScale)));
  const meta = $('meta[name="theme-color"]');
  if (meta) meta.content = (look === 'classic' ? { dark: '#0c1020', light: '#f3f5fb', sepia: '#f2e9d5' } : { dark: '#0b1820', light: '#f1f7f9', sepia: '#eef0ea' })[theme];
}
function setUiScale(v) {
  const s = Math.max(0.85, Math.min(1.5, Math.round(v * 20) / 20));
  S().uiScale = s;
  Settings.save();
  applyTheme();
  $$('[data-ui-scale-val]').forEach(el => { el.textContent = `${Math.round(s * 100)}%`; });
  $$('[data-ui-scale-range]').forEach(el => { el.value = String(Math.round(s * 100)); });
}

function statusPill(s) {
  const ro = FirstRead.get(s);
  if (ro) {
    return FirstRead.isDueToday(s)
      ? '<span class="pill ro-due">📖 Studia oggi</span>'
      : `<span class="pill ro-wait">📖 Solo letta · ${esc(fmtDue(ro.studyOn))}</span>`;
  }
  if (!s.srs || !s.srs.due) return '<span class="pill">Nuova</span>';
  if (isDue(s)) return `<span class="pill due">${s.srs.due < todayStr() ? 'In ritardo' : 'Oggi'}</span>`;
  return `<span class="pill soft">${esc(fmtDue(s.srs.due))}</span>`;
}

function defaultMode(s) {
  if (clozeOf(s)) return 'cloze';
  if (htmlOnly(s)) return 'html';
  if ((s.questions || []).length) return 'quiz';
  return 'blank';
}

/* =====================================================================
   v5.27: Cronologia delle sezioni recenti e riconoscimento immediato dei doppioni
   Registra ogni apertura e modifica di una sezione (anche in Affianca e tra
   dispositivi tramite Drive) e mostra data/ora chiara su elenchi e doppioni.
   ===================================================================== */
function fmtRelTime(ts, now = Date.now()) {
  const t = +ts || 0;
  if (!t) return '';
  const diff = Math.max(0, now - t);
  const min = Math.floor(diff / 60000);
  if (min < 1) return 'adesso';
  if (min < 60) return `${min} min fa`;
  const d = new Date(t);
  const hhmm = d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
  const ds = localDateStr(d);
  const td = localDateStr(new Date(now));
  if (ds === td) {
    const h = Math.floor(min / 60);
    return h <= 3 ? `${h} ${h === 1 ? 'ora' : 'ore'} fa` : `oggi ${hhmm}`;
  }
  if (ds === addDays(td, -1)) return `ieri ${hhmm}`;
  const sameYear = d.getFullYear() === new Date(now).getFullYear();
  const datePart = d.toLocaleDateString('it-IT', sameYear ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: 'numeric' });
  return `${datePart} · ${hhmm}`;
}
function secWordCount(md) {
  const s = stripMarks(stripCloze(String(md || ''))).replace(/!\[[^\]]*\]\([^)]*\)/g, ' ');
  return (s.match(/[A-Za-zÀ-ÿ0-9]+/g) || []).length;
}
function secMarkCount(md) {
  let n = 0;
  for (const m of String(md || '').matchAll(/\{\{(u[cafismygbpovrtlk]?|[cafismygbpovrtlk])\|/g)) {
    if (m[1] !== 'k') n++;
  }
  return n;
}
const normSecTitle = t => foldAccents(String(t || '')).toLowerCase().replace(/\s+/g, ' ').trim();
function dupTitlePeers(sec) {
  if (!sec) return [];
  const nt = normSecTitle(sec.title);
  if (!nt) return [];
  return liveSecs()
    .filter(x => x.id !== sec.id && normSecTitle(x.title) === nt)
    .sort((a, b) => (b.notebookId === sec.notebookId) - (a.notebookId === sec.notebookId) || (b.updated || 0) - (a.updated || 0));
}

const RecentSecs = {
  KEY: 'nb-recent-secs',
  MAX: 50,
  syncT: 0,
  dirty: false,
  rec() { return state.links.find(l => l.id === '_recent' || l.kind === 'recent') || null; },
  getLocal() {
    try {
      const a = JSON.parse(localStorage.getItem(this.KEY) || '[]');
      return Array.isArray(a) ? a.filter(x => x && x.id) : [];
    } catch { return []; }
  },
  saveLocal(list) {
    try { localStorage.setItem(this.KEY, JSON.stringify(list.slice(0, this.MAX))); } catch { /* spazio pieno */ }
  },
  mergeLists(a, b) {
    const map = new Map();
    const put = x => {
      if (!x || !x.id) return;
      const cur = map.get(x.id);
      if (!cur) {
        map.set(x.id, { id: x.id, mode: x.mode || '', openedAt: +x.openedAt || 0, editedAt: +x.editedAt || 0 });
      } else {
        const op = Math.max(cur.openedAt, +x.openedAt || 0);
        const ed = Math.max(cur.editedAt, +x.editedAt || 0);
        const mode = (+x.openedAt || 0) >= cur.openedAt && x.mode ? x.mode : cur.mode;
        map.set(x.id, { id: x.id, mode, openedAt: op, editedAt: ed });
      }
    };
    (a || []).forEach(put);
    (b || []).forEach(put);
    return [...map.values()]
      .sort((x, y) => Math.max(y.openedAt, y.editedAt) - Math.max(x.openedAt, x.editedAt))
      .slice(0, this.MAX);
  },
  record(secId, { mode = '', openedAt = 0, editedAt = 0 } = {}) {
    if (!secId) return;
    const list = this.getLocal();
    const cur = list.find(x => x.id === secId);
    const next = cur
      ? {
          id: secId,
          mode: mode || cur.mode || '',
          openedAt: Math.max(cur.openedAt || 0, openedAt || 0),
          editedAt: Math.max(cur.editedAt || 0, editedAt || 0)
        }
      : { id: secId, mode: mode || '', openedAt: openedAt || 0, editedAt: editedAt || 0 };
    const merged = [next, ...list.filter(x => x.id !== secId)].slice(0, this.MAX);
    this.saveLocal(merged);
    if (!EMBED) this.scheduleSync(4000);
  },
  visit(secId, mode = '') {
    this.record(secId, { mode, openedAt: Date.now() });
  },
  edit(secId, ts = Date.now()) {
    this.record(secId, { editedAt: ts });
  },
  clearLocal() {
    this.saveLocal([]);
    if (!EMBED) this.scheduleSync(1500);
  },
  scheduleSync(delay = 4000) {
    this.dirty = true;
    clearTimeout(this.syncT);
    this.syncT = setTimeout(() => this.flushSync(false), delay);
  },
  async flushSync(force = false) {
    clearTimeout(this.syncT);
    this.syncT = 0;
    if (EMBED || (!force && !this.dirty)) return;
    this.dirty = false;
    const local = this.getLocal();
    const existing = this.rec();
    const merged = this.mergeLists(local, existing?.items || []).filter(x => secById(x.id));
    this.saveLocal(merged);
    const rec = existing || { id: '_recent', kind: 'recent', notebookId: '_recent', created: Date.now() };
    rec.items = merged.slice(0, 35);
    await saveLink(rec);
  },
  syncFromState() {
    const existing = this.rec();
    if (!existing || !Array.isArray(existing.items)) return;
    const merged = this.mergeLists(this.getLocal(), existing.items);
    this.saveLocal(merged);
  },
  // Restituisce l'elenco unificato di sezioni recenti (combinando aperture/modifiche registrate + sec.updated)
  entries({ nbId = '', folderIds = null, onlyEdited = false, onlyDups = false, limit = 60 } = {}) {
    const log = this.mergeLists(this.getLocal(), this.rec()?.items || []);
    const byId = new Map(log.map(x => [x.id, x]));
    const pool = liveSecs().filter(s => {
      if (nbId && s.notebookId !== nbId) return false;
      if (folderIds && !folderIds.has(s.groupId)) return false;
      return true;
    });
    // Mappa titoli duplicati in O(n)
    const titleCounts = new Map();
    liveSecs().forEach(s => {
      const nt = normSecTitle(s.title);
      if (nt) titleCounts.set(nt, (titleCounts.get(nt) || 0) + 1);
    });
    const out = [];
    for (const s of pool) {
      const rec = byId.get(s.id);
      const openedAt = rec ? rec.openedAt : 0;
      const editedAt = Math.max(rec ? rec.editedAt : 0, +s.updated || 0);
      const lastAt = onlyEdited ? editedAt : Math.max(openedAt, editedAt);
      const nt = normSecTitle(s.title);
      const dupCount = nt ? (titleCounts.get(nt) || 1) : 1;
      if (onlyDups && dupCount < 2) continue;
      if (!lastAt) continue;
      out.push({
        sec: s,
        mode: (rec && rec.mode) || '',
        openedAt,
        editedAt,
        lastAt,
        dupCount
      });
    }
    out.sort((a, b) => b.lastAt - a.lastAt || (b.editedAt - a.editedAt));
    return limit > 0 ? out.slice(0, limit) : out;
  },
  lastTs(sec) {
    const log = this.getLocal();
    const rec = log.find(x => x.id === sec.id);
    return Math.max(rec ? Math.max(rec.openedAt || 0, rec.editedAt || 0) : 0, +sec.updated || 0);
  },
  init() {
    this.syncFromState();
    const firstLink = $('.nav a[data-nav="notebooks"]');
    if (firstLink && !$('#navRecent')) {
      firstLink.insertAdjacentHTML('afterend', `<a href="#/recenti" id="navRecent" data-nav="recenti" class="nav-extra" title="Cronologia delle sezioni più recenti (aperte e modificate)">
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/></svg>
        <span>Recenti</span></a>`);
      if (typeof NavVis !== 'undefined') NavVis.apply();
    }
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') this.flushSync(true); });
    window.addEventListener('pagehide', () => this.flushSync(true));
  }
};

function sectionRow(s, { showNb = false, review = false, showUpdated = false } = {}) {
  const bits = [];
  if (showNb) {
    const gp = groupPathText(s);
    bits.push(esc(nbById(s.notebookId)?.name || '') + (gp ? ` › ${esc(gp)}` : ''));
  }
  const peers = dupTitlePeers(s);
  const isDup = peers.length > 0;
  const isNewestDup = isDup && peers.every(p => (+s.updated || 0) >= (+p.updated || 0));
  if (showUpdated || isDup) {
    const rel = fmtRelTime(s.updated || s.created);
    if (rel) bits.push(`mod. ${rel}`);
    const wc = secWordCount(s.md);
    if (wc) bits.push(`${wc} parole`);
  }
  const cz = clozeOf(s);
  const q = (s.questions || []).length;
  if (cz) bits.push(`${cz} cloze`);
  if (q) bits.push(`${q} ${q === 1 ? 'domanda' : 'domande'}`);
  const hm = htmlsOf(s).length;
  if (hm) bits.push(`${hm} ${hm === 1 ? 'mappa HTML' : 'mappe HTML'}`);
  if (s.needsFormat) bits.push('da formattare');
  if (s.incomplete) bits.push('⚠ incompleta');
  if (s.paraStates && typeof s.paraStates === 'object') {
    const stN = Object.values(s.paraStates).filter(v => v === 'study').length;
    if (stN) bits.push(`📖 ${stN} da studiare`);
  }
  if (s.essPad && s.essPad.padKey && (s.essMode === 'pad' || !(typeof s.essMd === 'string' && s.essMd.trim()))) {
    bits.push('✂️ essenziale (✍️)');
  } else if (typeof s.essMd === 'string' && s.essMd.trim()) {
    bits.push('✂️ essenziale');
  } else if (s.paraExtra && typeof s.paraExtra === 'object') {
    const exN = Object.values(s.paraExtra).filter(Boolean).length;
    if (exN) bits.push(`⭐ ${exN} in più`);
  }
  if (typeof connSecRowBadge === 'function') {
    const cb = connSecRowBadge(s);
    if (cb) bits.push(esc(cb));
  }
  const href = review ? `#/sec/${s.id}/${defaultMode(s)}` : `#/sec/${s.id}/${openMode(s)}`;
  const dupTags = isDup
    ? `<span class="dup-dot-tag" title="Ci sono ${peers.length + 1} sezioni con questo titolo">${peers.length + 1} copie</span>${isNewestDup ? '<span class="rec-newest-tag" title="La copia modificata più di recente">★ più recente</span>' : ''}`
    : '';
  return `
    <li data-id="${s.id}">
      <a class="row" href="${href}" ${review ? 'data-review="1"' : ''}>
        <span class="row-main">
          <span class="row-title">${esc(s.title)}${dupTags}</span>
          <span class="row-sub">${bits.filter(Boolean).join(' · ') || 'Solo lettura'}</span>
          ${tagChips(tagsOf(s), { link: false })}
        </span>
        ${statusPill(s)}
      </a>
    </li>`;
}

// Tessera colorata del notebook: la tinta dipende dall’id, così non cambia se lo rinomini
function nbTile(nb) {
  let h = 0;
  for (const ch of String(nb.id)) h = (h * 31 + ch.codePointAt(0)) % 360;
  const first = [...(nb.name || '').trim()][0] || '?';
  return `<span class="nb-tile" style="--h:${h}" aria-hidden="true">${esc(first.toUpperCase())}</span>`;
}

async function createNotebookFlow() {
  const name = await modal({ title: 'Nuovo notebook', input: true, placeholder: 'Es. Farmacologia', confirm: 'Crea' });
  if (!name) return null;
  const nb = { id: uid(), name, created: Date.now() };
  await saveNotebook(nb);
  toast('Notebook creato');
  return nb;
}

/* ---------------------------------------------------------------------
   Router
   --------------------------------------------------------------------- */
const MORE_KEYS = ['recenti', 'misto', 'scioltezza', 'suoni', 'pausa', 'sblocca', 'doppioni', 'versioni', 'search', 'more', 'settings', 'links', 'guide', 'calendar', 'clinic', 'glossary', 'cases', 'incomplete', 'lab', 'semei', 'examq', 'micro', 'atlas', 'anat', 'pharma', 'diary', 'scores', 'viva', 'papers', 'graph', 'formato', 'ask', 'inbox', 'raccolta', 'pad', 'quiz'];
function route() {
  cleanups.forEach(fn => { try { fn(); } catch { /* ignora */ } });
  cleanups = [];
  if (typeof pruneImgUrls === 'function') pruneImgUrls();
  const back = Nav.enter();
  updateIncBadge();
  Resume.refresh();
  Pad.onRoute();
  if (Resume.pendingY !== null) setTimeout(() => Resume.restore(), 0);
  const h = decodeURIComponent(location.hash.replace(/^#\/?/, '')) || 'notebooks';
  const [p0, p1, p2, p3] = h.split('/');
  if (p0 !== 'sec') state.fromReview = false;
  // Un’importazione finita non blocca il modulo quando ci torni
  if (p0 !== 'import' && importJob && !importJob.running) importJob = null;
  const navKey = p0 === 'nb' || p0 === 'sec' ? (state.fromReview ? 'review' : 'notebooks')
    : p0 === 'pdf' || p0 === 'pdfs' ? 'pdfs'
    : p0 === 'tag' || p0 === 'exam' || p0 === 'graph' ? 'notebooks'
    : (p0 === 'viva' && (p1 === 'exam' || p1 === 'examq')) || (p0 === 'scaletta' && p1 === 'eq') ? 'examq'
    : p0 === 'scaletta' || p0 === 'presenta' || p0 === 'archivio' ? 'notebooks'
    : ['deck', 'card', 'study', 'ascolta'].includes(p0) ? 'cards'
    : p0 === 'vie' ? 'quiz' : p0;
  $$('.nav a').forEach(a => {
    const onIt = a.dataset.nav === navKey || (a.dataset.nav === 'more' && MORE_KEYS.includes(navKey));
    a.classList.toggle('on', onIt);
    if (onIt) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  pageScrollTo(0);
  if (back) Nav.restore();
  if (EMBED && typeof window._embedNotify === 'function') setTimeout(window._embedNotify, 0);
  switch (p0) {
    case 'nb': return viewNotebook(p1, p2);
    case 'lezioni': return viewLessons(p1);
    case 'sec': return p2 === 'pdf' ? go(`#/pdfs/${p1}`) : p2 === 'addon' ? viewAddonReview(p1, p3) : viewSection(p1, p2);
    case 'import': return viewImport(p1, p2);
    case 'review': return viewReview(p1 === 'exam');
    case 'settings': return viewSettings();
    case 'cards': return viewCardsHome();
    case 'links': return viewLinks();
    case 'guide': return viewGuide();
    case 'more': return viewMore();
    case 'search': return viewSearch();
    case 'calendar': return viewCalendar();
    case 'clinic': return viewClinic(p1);
    case 'glossary': return viewGlossary();
    case 'tag': return viewTag(p1);
    case 'pdf': return viewPdf(p1, p2, p3);
    case 'quiz': return viewQuizHub(p1);
    case 'pdfs': return viewPdfLibrary(p1, p2);
    case 'exam': return viewExam(p1, p2);
    case 'deck': return viewDeck(p1);
    case 'card': return viewCardEditor(p1);
    case 'study': return viewStudy(p1, p2);
    case 'studyhub': ShDock.open(); location.replace('#/notebooks'); return;
    case 'cases': return viewCases();
    case 'lab': return viewLab(p1, p2);
    case 'semei': return viewSemei();
    case 'examq': return viewExamQ(p1, p2);
    case 'micro': case 'atlas': case 'anat': case 'pharma': case 'diary': return viewSpecial(p0, p1);
    case 'scores': return viewScores();
    case 'print': return viewPrint(p1, p2);
    case 'viva': return viewViva(p1, p2);
    case 'scaletta': return viewOutlineDrill(p1, p2, p3);
    case 'presenta': return viewPresent(p1, p2, p3);
    case 'dquiz': return viewDiscQuiz(p1, p2);
    case 'graph': return viewGraph(p1);
    case 'formato': return viewFormat(p1);
    case 'ask': return viewAsk(p1);
    case 'inbox': return viewInbox();
    case 'cinque': location.replace('#/notebooks'); setTimeout(() => Micro.open(), 0); return;
    case 'sblocca': location.replace('#/notebooks'); setTimeout(() => { if (typeof Unblock !== 'undefined') Unblock.open(); }, 0); return;
    case 'focus': location.replace('#/notebooks'); setTimeout(() => Focus.start(Resume.target()?.sec?.id || ''), 0); return;
    case 'papers': return viewPapers(p1, p2);
    case 'raccolta': return viewClips(p1, p2);
    case 'fs': { FullScreen.toggle(); if (history.length > 1) history.back(); else location.replace('#/notebooks'); return; }
    case 'resume': location.replace('#/notebooks'); setTimeout(() => Resume.go(), 0); return;
    case 'pad': return viewPadArchive();
    case 'archivio': return viewArchive(p1);
    case 'doppioni': return viewDuplicates(p1 || '');
    case 'versioni': return viewVersions(p1 || '');
    case 'suoni': return viewSounds();
    case 'pausa': return viewPause(p1);
    case 'split': {
      const prev = Nav.from() && !/^#\/split(?:\/|$)/.test(Nav.from()) ? Nav.from() : '#/notebooks';
      location.replace(prev);
      setTimeout(() => Split.pick(), 0);
      return;
    }
    case 'incomplete': return viewIncomplete();
    case 'vie': return viewVie(p1, p2);
    case 'conn': return viewConn(p1, p2);
    case 'ascolta': return viewListen(p1, p2);
    case 'sfoglia': return viewBrowse(p1);
    case 'attivo': return viewActive(p1);
    case 'scioltezza': return viewFluency();
    case 'allena': return viewTrain(p1, p2, p3);
    case 'misto': return viewInterleave(p1);
    case 'recenti': return viewRecentSections(p1);
    default: return viewNotebooks();
  }
}

function notFound(what = 'Questa pagina') {
  setView(`<div class="empty"><p>${esc(what)} non esiste più.</p><a class="btn primary" href="#/notebooks">Torna ai notebook</a></div>`);
}

/* ---------------------------------------------------------------------
   Sincronizzazione con Google Drive (tramite il tuo script Apps Script)
   --------------------------------------------------------------------- */
const SYNC_STORES = ['notebooks', 'sections', 'cards', 'links', 'pdfs'];

/* =====================================================================
   v3.91: le modifiche fatte su due dispositivi si uniscono
   Prima valeva l’ultima versione salvata dell’intero elemento (sezione,
   notebook, flashcard, nota…): se lo modificavi su due dispositivi prima
   che si sincronizzassero, una delle due modifiche spariva.
   Ora, quando un elemento sincronizzato viene modificato, l’app tiene da
   parte com’era (la “base”). Alla sincronizzazione prende prima le modifiche
   degli altri dispositivi e, se l’elemento è cambiato da entrambe le parti,
   lo unisce campo per campo: ogni campo cambiato da una parte sola vince;
   gli elenchi (segnalibri, cartelle, mappe, domande, ripassi…) si uniscono
   voce per voce; i testi lunghi riga per riga. Solo se le due parti hanno
   cambiato le stesse righe restano entrambe le versioni, con un avviso.
   ===================================================================== */
const MERGE_STORES = ['notebooks', 'sections', 'cards', 'links'];
const MERGE_SKIP = new Set(['updated', '_sv']);
const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
function mEq(a, b) {
  if (a === b) return true;
  if (typeof a !== typeof b || a === null || b === null || typeof a !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) { if (a.length !== b.length) return false; for (let i = 0; i < a.length; i++) if (!mEq(a[i], b[i])) return false; return true; }
  const ka = Object.keys(a).filter(k => a[k] !== undefined), kb = Object.keys(b).filter(k => b[k] !== undefined);
  if (ka.length !== kb.length) return false;
  for (const k of ka) if (!mEq(a[k], b[k])) return false;
  return true;
}
const sameRec = (a, b) => { const strip = o => { const c = { ...o }; MERGE_SKIP.forEach(k => delete c[k]); return c; }; return mEq(strip(a), strip(b)); };
// le coppie di righe uguali tra due testi (sottosequenza comune più lunga)
function lcsMatch(x, y) {
  const out = new Map();
  let s = 0;
  while (s < x.length && s < y.length && x[s] === y[s]) { out.set(s, s); s++; }
  let ex = x.length, ey = y.length;
  const tail = [];
  while (ex > s && ey > s && x[ex - 1] === y[ey - 1]) { ex--; ey--; tail.push([ex, ey]); }
  const n = ex - s, m = ey - s;
  if (n > 0 && m > 0 && n * m <= 6000000) {
    const w = m + 1;
    const t = new Uint16Array((n + 1) * w);
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) {
      t[i * w + j] = x[s + i] === y[s + j] ? t[(i + 1) * w + j + 1] + 1 : Math.max(t[(i + 1) * w + j], t[i * w + j + 1]);
    }
    let i = 0, j = 0;
    while (i < n && j < m) {
      if (x[s + i] === y[s + j]) { out.set(s + i, s + j); i++; j++; }
      else if (t[(i + 1) * w + j] >= t[i * w + j + 1]) i++; else j++;
    }
  }
  tail.forEach(([a, b]) => out.set(a, b));
  return out;
}
const MERGE_NOTE = '> ⚠️ **Modificato su due dispositivi nello stesso punto**: sopra e sotto questo avviso ci sono le due versioni. Tieni quella giusta, cancella l’altra e questo avviso.';
// unione a tre vie di un testo, riga per riga
function mergeText3(base, mine, theirs) {
  if (mine === theirs) return { text: mine, conflicts: 0 };
  if (base === mine) return { text: theirs, conflicts: 0 };
  if (base === theirs) return { text: mine, conflicts: 0 };
  const o = String(base).split('\n'), a = String(mine).split('\n'), b = String(theirs).split('\n');
  const ma = lcsMatch(o, a), mb = lcsMatch(o, b);
  const out = [];
  let io = 0, ia = 0, ib = 0, conflicts = 0;
  const same = (p, q) => p.length === q.length && p.every((l, i) => l === q[i]);
  const flush = (eo, ea, eb) => {
    const so = o.slice(io, eo), sa = a.slice(ia, ea), sb = b.slice(ib, eb);
    if (same(sa, sb)) out.push(...sa);
    else if (same(so, sa)) out.push(...sb);
    else if (same(so, sb)) out.push(...sa);
    else if (!so.length) out.push(...sa, ...sb);                 // due aggiunte nello stesso punto: restano tutte e due
    else if (!sa.length || !sa.join('').trim()) out.push(...sb); // qui cancellato, là modificato: resta la modifica
    else if (!sb.length || !sb.join('').trim()) out.push(...sa);
    else if (so.length === sa.length && so.length === sb.length && so.every((l, k) => sa[k] === l || sb[k] === l || sa[k] === sb[k])) {
      // righe vicine cambiate una da una parte e una dall’altra: si prende, riga per riga, quella cambiata
      so.forEach((l, k) => out.push(sa[k] === l ? sb[k] : sa[k]));
    } else { out.push(...sa, '', MERGE_NOTE, '', ...sb); conflicts++; }
  };
  for (let i = 0; i < o.length; i++) {
    if (!ma.has(i) || !mb.has(i)) continue;
    const ja = ma.get(i), jb = mb.get(i);
    if (ja < ia || jb < ib) continue;
    flush(i, ja, jb);
    out.push(a[ja]);
    io = i + 1; ia = ja + 1; ib = jb + 1;
  }
  flush(o.length, a.length, b.length);
  return { text: out.join('\n'), conflicts };
}
// la “chiave” delle voci di un elenco: l’id, oppure (nodi delle mappe, domande…) il testo, se è diverso per ognuna
const ARR_KEYS = ['id', 't', 'q', 'name', 'title', 'label', 'front'];
function arrKey(lists) {
  const all = lists.filter(Array.isArray);
  if (!all.some(a => a.length)) return null;
  return ARR_KEYS.find(k => all.every(a => a.every(x => isObj(x) && (typeof x[k] === 'string' || typeof x[k] === 'number') && x[k] !== '') && new Set(a.map(x => x[k])).size === a.length)) || null;
}
const allPrim = a => a.every(x => typeof x === 'string') && new Set(a).size === a.length;
function mergeIdArr(b, l, r, pl, st, k = 'id') {
  const idOf = x => x[k];
  const bm = new Map((b || []).map(x => [idOf(x), x])), lm = new Map(l.map(x => [idOf(x), x])), rm = new Map(r.map(x => [idOf(x), x]));
  const order = a => a.map(idOf).join('\u0001');
  // l’ordine: quello della parte che l’ha cambiato; se l’hanno cambiato entrambe, la più recente
  const lMoved = !b || order(l.filter(x => bm.has(idOf(x)))) !== order(b.filter(x => lm.has(idOf(x))));
  const rMoved = !b || order(r.filter(x => bm.has(idOf(x)))) !== order(b.filter(x => rm.has(idOf(x))));
  const spineL = lMoved && rMoved ? pl : lMoved || !rMoved;
  const [sp, ot, spm, otm] = spineL ? [l, r, lm, rm] : [r, l, rm, lm];
  const out = [];
  sp.forEach(x => {
    const id = idOf(x);
    if (otm.has(id)) out.push(merge3(bm.get(id), lm.get(id), rm.get(id), pl, st, 'item'));
    else if (b && bm.has(id) && mEq(bm.get(id), x)) return;   // tolto dall’altra parte, qui non toccato
    else out.push(x);
  });
  ot.forEach((x, i) => {
    const id = idOf(x);
    if (spm.has(id)) return;
    if (b && bm.has(id) && mEq(bm.get(id), x)) return;         // tolto da questa parte, là non toccato
    // voce nuova (o modificata dopo che qui era stata tolta): subito dopo quella che la precedeva
    const prev = i > 0 ? idOf(ot[i - 1]) : undefined;
    const at = prev !== undefined ? out.findIndex(y => idOf(y) === prev) : -1;
    if (at >= 0) out.splice(at + 1, 0, x); else if (i === 0) out.unshift(x); else out.push(x);
  });
  return out;
}
function mergeSetArr(b, l, r) {
  const B = new Set(b || []), L = new Set(l), R = new Set(r);
  return [...l.filter(x => !(b && B.has(x) && !R.has(x))), ...r.filter(x => !L.has(x) && !(b && B.has(x)))];
}
function mergeListArr(b, l, r) {
  const k = x => JSON.stringify(x);
  const B = new Set((b || []).map(k)), L = new Set(l.map(k)), R = new Set(r.map(k));
  const out = [...l.filter(x => !(b && B.has(k(x)) && !R.has(k(x)))), ...r.filter(x => !L.has(k(x)) && !(b && B.has(k(x))))];
  // gli elenchi con una data (ripassi, voti, appelli) restano in ordine di tempo
  const dk = out.length && out.every(x => isObj(x) && typeof (x.date || x.d) === 'string') ? (x => x.date || x.d) : null;
  return dk ? out.map((x, i) => [x, i]).sort((p, q) => dk(p[0]).localeCompare(dk(q[0])) || p[1] - q[1]).map(p => p[0]) : out;
}
// unione a tre vie di un valore qualsiasi; pl = “in caso di dubbio vince la versione di questo dispositivo”
function merge3(b, l, r, pl, st = { conflicts: 0 }, key = '') {
  if (mEq(l, r)) return l;
  if (b !== undefined && mEq(b, l)) return r;
  if (b !== undefined && mEq(b, r)) return l;
  if (isObj(l) && isObj(r)) {
    const bo = isObj(b) ? b : undefined;
    const out = {};
    for (const k of new Set([...Object.keys(l), ...Object.keys(r)])) {
      const inL = k in l && l[k] !== undefined, inR = k in r && r[k] !== undefined, inB = !!bo && k in bo && bo[k] !== undefined;
      if (MERGE_SKIP.has(k)) { if (inL) out[k] = l[k]; continue; }
      if (inL && inR) out[k] = merge3(bo ? bo[k] : undefined, l[k], r[k], pl, st, k);
      else if (inL) { if (inB && mEq(bo[k], l[k])) continue; out[k] = l[k]; }
      else if (inR) { if (inB && mEq(bo[k], r[k])) continue; out[k] = r[k]; }
    }
    return out;
  }
  if (Array.isArray(l) && Array.isArray(r)) {
    const ba = Array.isArray(b) ? b : undefined;
    if (allPrim(l) && allPrim(r) && (l.length || r.length) && [...l, ...r].every(x => typeof x === 'string')) return mergeSetArr(ba, l, r);
    const k = arrKey([ba, l, r]);
    if (k) return mergeIdArr(ba, l, r, pl, st, k);
    if (l.every(isObj) && r.every(isObj)) return mergeListArr(ba, l, r);
    return pl ? l : r;
  }
  if (typeof l === 'string' && typeof r === 'string' && typeof b === 'string' && (l.includes('\n') || r.includes('\n') || l.length > 160 || r.length > 160)) {
    const m = mergeText3(b, l, r);
    st.conflicts += m.conflicts;
    return m.text;
  }
  return pl ? l : r;
}
// le basi: com’era un elemento l’ultima volta che questo dispositivo e Drive erano d’accordo
const SyncBase = {
  key: (store, id) => `${store}:${id}`,
  isClean(rec, m) { return rec._sv !== undefined ? rec._sv === rec.updated : (!!m.lastPush && (rec.updated || 0) <= m.lastPush); },
  // prima di salvare una modifica: se l’elemento era allineato con Drive, tengo da parte com’era
  async keep(store, objs) {
    if (!MERGE_STORES.includes(store) || !objs.length || !DB.db.objectStoreNames.contains('bases') || !Sync.configured()) return;
    const m = Sync.meta();
    try {
      await DB.run([store, 'bases'], 'readwrite', tx => {
        const st = tx.objectStore(store), bs = tx.objectStore('bases');
        objs.forEach(o => {
          if (!o || !o.id || this.isClean(o, m)) return;
          const k = this.key(store, o.id);
          const q = bs.getKey(k);
          q.onsuccess = () => {
            if (q.result !== undefined) return;
            const g = st.get(o.id);
            g.onsuccess = () => { const prev = g.result; if (prev && this.isClean(prev, m)) bs.put({ id: k, store, rec: prev, t: Date.now() }); };
          };
        });
      });
    } catch { /* senza la base si torna alla regola di prima: vale l’ultima modifica */ }
  },
  async get(store, id) { try { return (await DB.run('bases', 'readonly', tx => tx.objectStore('bases').get(this.key(store, id))))?.rec; } catch { return undefined; } },
  async write(puts, dels) {
    if (!puts.length && !dels.length) return;
    try { await DB.run('bases', 'readwrite', tx => { const bs = tx.objectStore('bases'); dels.forEach(k => bs.delete(k)); puts.forEach(p => bs.put(p)); }); } catch { /* niente */ }
  },
  // dopo un invio riuscito: quello che ho mandato è la nuova versione comune
  async pushed(list) {
    const dels = [];
    const by = {};
    list.forEach(c => {
      if (!MERGE_STORES.includes(c.store) || c.deleted) return;
      const rec = state[c.store].find(x => x.id === c.id);
      if (!rec || rec.updated !== c.updated) return;   // modificato di nuovo mentre inviavo: resta da inviare
      rec._sv = rec.updated;
      (by[c.store] = by[c.store] || []).push(rec);
      dels.push(this.key(c.store, c.id));
    });
    for (const st of Object.keys(by)) await DB.bulkPut(st, by[st], { raw: true });
    await this.write([], dels);
  },
  // toglie le basi che non servono più (elementi eliminati o di nuovo allineati)
  async prune() {
    try {
      const all = await DB.all('bases');
      const m = Sync.meta();
      const dels = all.filter(b => { const rec = (state[b.store] || []).find(x => x.id === b.rec?.id); return !rec || this.isClean(rec, m); }).map(b => b.id);
      await this.write([], dels);
    } catch { /* niente */ }
  }
};
const Sync = {
  META: 'nb-sync-meta',
  busy: false,
  again: false,
  timer: null,
  errShown: false,
  meta() { try { return JSON.parse(localStorage.getItem(this.META) || '{}'); } catch { return {}; } },
  saveMeta(m) { try { localStorage.setItem(this.META, JSON.stringify(m)); } catch { /* spazio pieno */ } },
  configured() { return !!((S().syncUrl || '').trim() && (S().syncSecret || '').trim()); },
  schedule(ms = 8000) {
    if (!this.configured()) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => { this.timer = null; this.run({ silent: true }); }, ms);
  },
  async post(body) {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 150000);
    let res;
    try {
      res = await fetch(S().syncUrl.trim(), {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(body),
        signal: ctl.signal,
        redirect: 'follow'
      });
    } catch (e) {
      if (e.name === 'AbortError') throw new Error('Drive non risponde: riprova più tardi.');
      throw new Error(await diagnoseSync() || 'Connessione a Drive non riuscita.');
    } finally { clearTimeout(t); }
    const txt = await res.text();
    let data;
    try { data = JSON.parse(txt); }
    catch { throw new Error('Risposta non valida: controlla l’indirizzo e che l’app web sia distribuita con accesso “Chiunque”.'); }
    if (!data.ok) throw new Error(data.error || 'Errore di sincronizzazione');
    return data;
  },
  async run({ silent = false } = {}) {
    if (!this.configured()) { if (!silent) toast('Configura prima la sincronizzazione in Impostazioni', 'err'); return false; }
    if (this.busy) { this.again = true; return false; }
    // offline: niente errore; le modifiche restano da parte e partono appena torna la connessione
    if (navigator.onLine === false) {
      setSyncStatus('Sei offline: sincronizzo appena torna la connessione');
      if (!silent) toast('Sei offline: le modifiche sono salvate qui e le sincronizzo appena torna la connessione');
      return false;
    }
    this.busy = true;
    clearTimeout(this.timer);
    this.timer = null;
    setSyncStatus('Sincronizzazione in corso…');
    const m = this.meta();
    const url = S().syncUrl.trim();
    if (m.url !== url) { m.url = url; m.rev = 0; m.lastPush = 0; }
    try {
      // 1) prima prendo le modifiche degli altri dispositivi e le unisco alle mie
      setSyncStatus('Sincronizzazione in corso…');
      const first = await this.post({ secret: S().syncSecret.trim(), action: 'sync', since: m.rev || 0, records: [], pull: true });
      let rev = first.rev;
      let pulled = first.records || [];
      const merged = [];
      let changed = await applyRemote(pulled, m, merged);
      let imgChanged = await syncImages(pulled.filter(x => x.store === 'images'));
      m.rev = rev;
      this.saveMeta(m);
      // 2) poi mando le mie (comprese quelle appena unite)
      const startedAt = Date.now();
      const mergedBefore = merged.length;
      const changes = await collectChanges(m.lastPush || 0);
      const sent = changes.map(c => ({ store: c.store, id: c.id, updated: c.updated, deleted: !!c.deleted }));
      const batches = changes.length ? chunkRecords(changes, 2500000) : [];
      for (let i = 0; i < batches.length; i++) {
        const last = i === batches.length - 1;
        if (batches.length > 1) setSyncStatus(`Invio dei dati ${i + 1} di ${batches.length}…`);
        // le immagini si leggono solo al momento dell’invio, un gruppo alla volta
        for (const rec of batches[i]) {
          if (rec.store === 'images' && !rec.deleted && !rec.data) {
            const im = imageById(rec.id);
            if (im && im.blob) rec.data = await blobToBase64(im.blob);
          }
        }
        const payload = batches[i].map(({ _est, ...rec }) => rec);
        const r = await this.post({ secret: S().syncSecret.trim(), action: 'sync', since: m.rev || 0, records: payload, pull: last });
        batches[i].forEach(rec => { if (rec.store === 'images') delete rec.data; });
        rev = r.rev;
        // quello che è cambiato su Drive tra il primo passaggio e questo (raro)
        if (last && (r.records || []).length) {
          changed += await applyRemote(r.records, m, merged);
          imgChanged += await syncImages(r.records.filter(x => x.store === 'images'));
        }
      }
      await SyncBase.pushed(sent);
      if (imgChanged) rehydrateMissing();
      changed += imgChanged;
      m.rev = rev;
      m.lastPush = startedAt;
      m.lastSync = Date.now();
      m.error = '';
      this.saveMeta(m);
      this.errShown = false;
      this.retried = false;
      setSyncStatus();
      await prunePdfBlobs();
      if (typeof pdfOcrPrune === 'function') await pdfOcrPrune();
      SyncBase.prune();
      setTimeout(() => PdfCloud.uploadPending(), 400);
      if (changed) refreshAfterSync();
      if (merged.length) mergeNotice(merged);
      // un’unione fatta dopo l’invio (raro) parte subito con un altro giro
      if (merged.length > mergedBefore) this.again = true;
      if (!silent) toast(changed ? `Sincronizzato: ${changed} ${changed === 1 ? 'elemento aggiornato' : 'elementi aggiornati'}` : 'Sincronizzato');
      return true;
    } catch (e) {
      m.error = e.message;
      this.saveMeta(m);
      setSyncStatus();
      // v5.02: appena riaperta, sul telefono la rete a volte non è ancora pronta: riprovo una volta da sola
      if (silent && !this.retried) { this.retried = true; this.again = true; return false; }
      if (!silent || !this.errShown) { toast(e.message, 'err'); this.errShown = true; }
      return false;
    } finally {
      this.busy = false;
      if (this.again) { this.again = false; this.schedule(this.retried && m.error ? 4000 : 1500); }
    }
  }
};
function scheduleSync() { if (!EMBED) Sync.schedule(); }

/* Diagnosi dei problemi più comuni con l’app web di Apps Script */
const SYNC_URL_RE = /^https:\/\/script\.google\.com\/(?:a\/macros\/[^/]+|macros)\/s\/[\w-]+\/exec$/;
function checkSyncUrl(url) {
  if (SYNC_URL_RE.test(url)) return '';
  if (!/^https?:\/\//.test(url)) return 'L’indirizzo deve iniziare con https:// e finire con /exec. Forse hai copiato l’ID della distribuzione invece dell’URL dell’app web.';
  if (/\/dev$/.test(url)) return 'Hai incollato l’indirizzo di prova, che finisce con /dev: serve quello dell’app web, che finisce con /exec.';
  if (/script\.google\.com\/(home|d\/)|\/edit/.test(url)) return 'Questo è l’indirizzo dell’editor dello script. Serve l’URL dell’app web: Distribuisci → Gestisci distribuzioni, copia l’URL che finisce con /exec.';
  return 'L’indirizzo non sembra quello di un’app web di Apps Script: deve finire con /exec.';
}
async function diagnoseSync() {
  const url = (S().syncUrl || '').trim();
  const bad = checkSyncUrl(url);
  if (bad) return bad;
  try {
    const r = await fetch(url, { method: 'GET', redirect: 'follow' });
    const d = await r.json().catch(() => null);
    if (d && d.app === 'studyhub-notebook-sync') return '';
    if (!d) return 'Google risponde con una pagina invece che con i dati: di solito l’app web non è aperta a “Chiunque” oppure lo script non è autorizzato. In Apps Script apri Distribuisci → Gestisci distribuzioni → matita, imposta “Chi ha accesso: Chiunque” e scegli “Nuova versione”. Poi esegui una volta la funzione “autorizza” dall’editor.';
    return 'L’indirizzo risponde, ma non è lo script del Notebook: controlla di aver copiato l’URL della distribuzione giusta.';
  } catch {
    try {
      await fetch(url, { mode: 'no-cors' });
      // Google risponde ma con una pagina di accesso o di autorizzazione, che il browser blocca
      return 'Google risponde ma blocca la richiesta: l’app web non è aperta a tutti oppure lo script non è autorizzato. In Apps Script apri Distribuisci → Gestisci distribuzioni → matita, e imposta “Chi ha accesso: Chiunque” (non “Chiunque con account Google”). Poi esegui una volta la funzione “autorizza” dall’editor.';
    } catch {
      return 'Il dispositivo non raggiunge script.google.com: controlla la connessione, la VPN o eventuali blocchi pubblicità.';
    }
  }
}
async function testSyncConnection() {
  setSyncStatus('Controllo…');
  const problem = await diagnoseSync();
  if (problem) { setSyncStatus(problem); return false; }
  try {
    await Sync.post({ secret: (S().syncSecret || '').trim(), action: 'ping' });
    setSyncStatus('Collegamento riuscito: lo script risponde e la frase segreta è giusta.');
    return true;
  } catch (e) {
    setSyncStatus(e.message);
    return false;
  }
}

async function collectChanges(since) {
  const out = [];
  for (const store of SYNC_STORES) {
    for (const r of state[store]) {
      if (since === 0 || ((r.updated || 0) > since && !(r._sv !== undefined && r._sv === r.updated))) {
        let data = r;
        if (r._sv !== undefined) { data = { ...r }; delete data._sv; }
        out.push({ store, id: r.id, updated: r.updated || r.created || 1, notebookId: store === 'notebooks' ? r.id : r.notebookId, data });
      }
    }
  }
  for (const im of state.images) {
    if (since === 0 || (im.updated || 0) > since) {
      out.push({
        store: 'images', id: im.id, updated: im.updated || im.created || 1, notebookId: im.notebookId,
        meta: { mime: im.mime, w: im.w, h: im.h, size: im.size, created: im.created },
        _est: Math.ceil((im.size || 0) * 1.4) + 300
      });
    }
  }
  // v5.00: il testo riconosciuto con l’OCR (a gruppi di pagine)
  if (typeof pdfOcrCollect === 'function') out.push(...await pdfOcrCollect(since));
  const dels = await DB.all('deleted');
  for (const t of dels) {
    if (since === 0 || t.updated > since) out.push({ store: t.store, id: t.recId, updated: t.updated, notebookId: t.notebookId, deleted: true });
  }
  return out;
}
function chunkRecords(records, maxChars) {
  const out = [];
  let cur = [];
  let size = 0;
  for (const r of records) {
    const len = r._est || JSON.stringify(r).length;
    if (cur.length && size + len > maxChars) { out.push(cur); cur = []; size = 0; }
    cur.push(r);
    size += len;
  }
  out.push(cur);
  return out;
}
function normalizeRecord(store, d) {
  if (store === 'sections') return { ...newSection(d.notebookId), ...d, srs: { ...newSrs(), ...(d.srs || {}) } };
  if (store === 'cards') return { ...newCard(d.notebookId), ...d, srs: { ...newCardSrs(), ...(d.srs || {}) } };
  return { ...d };
}
// aggiorna lo stesso oggetto: chi lo sta usando (una pagina aperta) vede subito i dati nuovi
function assignInPlace(cur, rec) {
  Object.keys(cur).forEach(k => { if (!(k in rec)) delete cur[k]; });
  Object.assign(cur, rec);
  return cur;
}
async function applyRemote(records, m = Sync.meta(), merged = []) {
  if (!records.length) return 0;
  const tombs = new Map((await DB.all('deleted')).map(t => [t.id, t]));
  const puts = { notebooks: [], sections: [], cards: [], links: [], pdfs: [] };
  const dels = [];
  const basePuts = [], baseDels = [];
  let changed = 0;
  for (const r of records) {
    // v5.21: lo stato delle mappe HTML arriva in silenzio (non è un dato che stai guardando)
    const c0 = changed, quiet = r.store === 'links' && /^_hm:/.test(r.id || '');
    try {
    if (!SYNC_STORES.includes(r.store) || !r.id) continue;
    const arr = state[r.store];
    const i = arr.findIndex(x => x.id === r.id);
    const local = i >= 0 ? arr[i] : null;
    const bkey = SyncBase.key(r.store, r.id);
    if (r.deleted) {
      if (local && (local.updated || 0) <= r.updated) { arr.splice(i, 1); dels.push([r.store, r.id]); baseDels.push(bkey); changed++; }
      continue;
    }
    if (!r.data) continue;
    const tomb = tombs.get(`${r.store}:${r.id}`);
    if (tomb && tomb.updated >= (r.updated || 0)) continue;
    if (r.store === 'pdfs' && local) {
      if (mergePdfMeta(local, normalizeRecord('pdfs', r.data), r.updated)) { puts.pdfs.push(local); changed++; }
      continue;
    }
    // v4.28: “Riprendi” si aggiorna in blocco (vince la lettura più recente, senza mischiare sezione di un dispositivo e scheda di un altro)
    if (r.store === 'links' && (r.id === '_resume' || r.data?.kind === 'resume') && local) {
      const remote = normalizeRecord('links', r.data);
      remote.updated = r.updated;
      delete remote._sv;
      const lt = local.t || local.updated || 0;
      const rt = remote.t || remote.updated || 0;
      if (rt > lt) {
        assignInPlace(local, remote);
        local._sv = r.updated;
        puts.links.push(local);
        baseDels.push(bkey);
        changed++;
      }
      continue;
    }
    // v5.27: cronologia sezioni recenti: unisce le due liste tenendo il timestamp più recente per ogni sezione
    if (r.store === 'links' && (r.id === '_recent' || r.data?.kind === 'recent') && local) {
      const remote = normalizeRecord('links', r.data);
      const mergedItems = RecentSecs.mergeLists(local.items || [], remote.items || []).slice(0, 35);
      local.items = mergedItems;
      local.updated = Math.max(local.updated || 0, r.updated || 0);
      local._sv = r.updated;
      puts.links.push(local);
      baseDels.push(bkey);
      changed++;
      continue;
    }
    const canMerge = MERGE_STORES.includes(r.store);
    const remote = normalizeRecord(r.store, r.data);
    remote.updated = r.updated;
    delete remote._sv;
    if (!local) {
      if (canMerge) remote._sv = r.updated;
      arr.push(remote);
      puts[r.store].push(remote);
      changed++;
      continue;
    }
    // modificato qui dopo l’ultima sincronizzazione, e nel frattempo anche altrove: si uniscono
    if (canMerge && !SyncBase.isClean(local, m) && r.updated !== local._sv) {
      if (sameRec(local, remote)) {
        local.updated = r.updated; local._sv = r.updated;
        puts[r.store].push(local); baseDels.push(bkey);
        continue;
      }
      const base = await SyncBase.get(r.store, r.id);
      const st = { conflicts: 0 };
      const out = merge3(base, local, remote, (local.updated || 0) >= (r.updated || 0), st);
      if (sameRec(out, remote)) {
        assignInPlace(local, remote); local._sv = r.updated;
        puts[r.store].push(local); baseDels.push(bkey);
      } else {
        assignInPlace(local, out);
        local.updated = Math.max(Date.now(), (r.updated || 0) + 1);
        delete local._sv;
        puts[r.store].push(local);
        // la versione di Drive è la nuova base: le prossime unioni partono da lì
        basePuts.push({ id: bkey, store: r.store, rec: { ...remote }, t: Date.now() });
        merged.push({ store: r.store, id: r.id, title: local.title || local.name || local.front || local.q || local.term || '', conflicts: st.conflicts });
      }
      changed++;
      continue;
    }
    if ((r.updated || 0) > (local.updated || 0)) {
      assignInPlace(local, remote);
      if (canMerge) local._sv = r.updated;
      puts[r.store].push(local);
      baseDels.push(bkey);
      changed++;
    }
    } finally { if (quiet) changed = c0; }
  }
  for (const st of SYNC_STORES) if (puts[st].length) await DB.bulkPut(st, puts[st], { raw: true });
  if (dels.length) await DB.removeMany(dels);
  await SyncBase.write(basePuts, baseDels);
  // v5.00: il testo riconosciuto con l’OCR su un altro dispositivo (dopo i PDF, che servono per riconoscerlo)
  const ocrRecs = records.filter(r => r && r.store === 'pdfocr' && r.id);
  if (ocrRecs.length && typeof pdfOcrApplyRemote === 'function') {
    try { await pdfOcrApplyRemote(ocrRecs, tombs); } catch { /* riprova al prossimo giro */ }
  }
  updateBadge();
  return changed;
}
// avvisa di cosa è stato unito (e dove restano due versioni da scegliere)
function mergeNotice(merged) {
  const vis = merged.filter(x => x.conflicts || !(x.store === 'links' && /^_/.test(x.id || '')));
  if (!vis.length) return;
  const conf = vis.filter(x => x.conflicts);
  const names = list => list.map(x => x.title).filter(Boolean).slice(0, 3).map(t => `“${t.length > 40 ? `${t.slice(0, 39)}…` : t}”`).join(', ');
  if (conf.length) {
    const sec = conf.find(x => x.store === 'sections');
    toast(`Modifiche di due dispositivi unite. In ${names(conf) || `${conf.length} elementi`} avevano cambiato le stesse righe: ho tenuto entrambe le versioni, segnate con ⚠️.`, '', sec ? { label: 'Apri', fn: () => go(`#/sec/${sec.id}/edit`) } : null);
  } else {
    toast(vis.length === 1 ? `Ho unito le modifiche fatte su due dispositivi${names(vis) ? ` in ${names(vis)}` : ''}` : `Ho unito le modifiche fatte su due dispositivi in ${vis.length} elementi`);
  }
}
async function syncImages(recs) {
  if (!recs.length) return 0;
  const tombs = new Map((await DB.all('deleted')).map(t => [t.id, t]));
  const need = [];
  let changed = 0;
  for (const r of recs) {
    const local = imageById(r.id);
    if (r.deleted) {
      if (local && (local.updated || 0) <= r.updated) {
        await DB.removeMany([['images', r.id]]);
        state.images = state.images.filter(i => i.id !== r.id);
        forgetImageUrl(r.id);
        changed++;
      }
      continue;
    }
    const t = tombs.get(`images:${r.id}`);
    if (t && t.updated >= (r.updated || 0)) continue;
    if (!local || (r.updated || 0) > (local.updated || 0)) need.push(r);
  }
  let queue = need.map(r => r.id);
  const total = queue.length;
  while (queue.length) {
    setSyncStatus(`Scarico le immagini: ${total - queue.length} di ${total}…`);
    const ids = queue.slice(0, 25);
    const res = await Sync.post({ secret: S().syncSecret.trim(), action: 'images', ids });
    const got = res.images || [];
    const recsIn = got.map(g => {
      const info = need.find(r => r.id === g.id) || {};
      const meta = g.meta || info.meta || {};
      return {
        id: g.id, notebookId: g.notebookId || info.notebookId, mime: g.mime || meta.mime,
        w: meta.w, h: meta.h, size: meta.size, created: meta.created || Date.now(),
        updated: g.updated || info.updated, blob: base64ToBlob(g.data, g.mime || meta.mime)
      };
    });
    if (recsIn.length) {
      await DB.bulkPut('images', recsIn);
      recsIn.forEach(rec => {
        forgetImageUrl(rec.id);
        const k = state.images.findIndex(x => x.id === rec.id);
        if (k < 0) state.images.push(rec); else state.images[k] = rec;
      });
      changed += recsIn.length;
    }
    const done = new Set([...got.map(g => g.id), ...(res.missing || [])]);
    if (!done.size) break;
    queue = queue.filter(id => !done.has(id));
  }
  return changed;
}

function refreshAfterSync() {
  if (typeof NavPins !== 'undefined' && NavPins.syncFromState) NavPins.syncFromState();
  if (typeof Resume !== 'undefined' && Resume.syncFromState) Resume.syncFromState();
  if (typeof pruneArchivedExamQSecs === 'function') pruneArchivedExamQSecs();
  const h = location.hash || '#/notebooks';
  if (/^#\/(notebooks|nb\/|review|cards|deck\/)/.test(h) || h === '#/' || h === '') route();
  else toast('Dati aggiornati da un altro dispositivo');
}
function syncStatusText() {
  if (!Sync.configured()) return 'Non configurata: i dati restano solo su questo dispositivo.';
  const m = Sync.meta();
  if (m.error) return `Ultimo tentativo non riuscito: ${m.error}`;
  if (!m.lastSync) return 'Configurata, mai sincronizzata.';
  const d = new Date(m.lastSync);
  return `Ultima sincronizzazione: ${d.toLocaleDateString('it-IT', { day: 'numeric', month: 'short' })} alle ${d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}.`;
}
function setSyncStatus(text) {
  const el = $('#syStatus');
  if (el) el.textContent = text || syncStatusText();
}

/* ---------------------------------------------------------------------
   Evidenziatore a colori e sottolineatura
   Nel testo: {{y|testo}} giallo, {{g|…}} verde, {{b|…}} azzurro,
   {{p|…}} rosa, {{o|…}} arancio, {{u|…}} sottolineato
   --------------------------------------------------------------------- */
// v4.41: Palette unica condivisa in tutta l’app (Stabilo Boss Pastello per primi + Classici)
const HL_PASTEL_COLORS = [
  { key: 'c', name: 'Giallo crema',   hex: '#fce883', dark: '#c89b1e', pastel: true },
  { key: 'a', name: 'Pesca pastello', hex: '#ffbe98', dark: '#df7847', pastel: true },
  { key: 'f', name: 'Rosa pastello',  hex: '#f9b4cf', dark: '#d46190', pastel: true },
  { key: 'i', name: 'Lilla pastello', hex: '#d5b9f7', dark: '#8660bd', pastel: true },
  { key: 's', name: 'Azzurro nuvola', hex: '#a3daf9', dark: '#3b8ec4', pastel: true },
  { key: 'm', name: 'Verde menta',    hex: '#a6e5c8', dark: '#349970', pastel: true }
];
const HL_CLASSIC_COLORS = [
  { key: 'y', name: 'Giallo',   hex: '#ffd84d', dark: '#c27c00', pastel: false },
  { key: 'g', name: 'Verde',    hex: '#7ee08a', dark: '#15803d', pastel: false },
  { key: 'b', name: 'Azzurro',  hex: '#7cc7ff', dark: '#1d4ed8', pastel: false },
  { key: 'p', name: 'Rosa',     hex: '#ff9ad5', dark: '#be185d', pastel: false },
  { key: 'o', name: 'Arancio',  hex: '#ffb066', dark: '#c2410c', pastel: false },
  { key: 'r', name: 'Rosso',    hex: '#ff8a8a', dark: '#dc2626', pastel: false },
  { key: 'v', name: 'Viola',    hex: '#c4a7ff', dark: '#7c3aed', pastel: false },
  { key: 't', name: 'Turchese', hex: '#5eead4', dark: '#0f766e', pastel: false },
  { key: 'l', name: 'Lime',     hex: '#c6f36b', dark: '#4d7c0f', pastel: false }
];
const HL_COLORS = [...HL_PASTEL_COLORS, ...HL_CLASSIC_COLORS];
const HL_PASTEL_KEYS = new Set(HL_PASTEL_COLORS.map(c => c.key));
const HL_PASTEL_HEX = new Set(HL_PASTEL_COLORS.map(c => c.hex.toLowerCase()));
const isUlMark = k => k === 'u' || /^u[cafismygbpovrtlk]$/.test(String(k || ''));
const MARK_RE = /\{\{(u[cafismygbpovrtlk]?|[cafismygbpovrtlk])\|((?:(?!\{\{|\}\})[^\n])*)\}\}/g;
function renderMarks(src) {
  let out = src;
  // dall’interno verso l’esterno, finché ce ne sono: regge anche più livelli uno dentro l’altro (es. evidenziato + sottolineato colorato)
  for (let i = 0; i < 8; i++) {
    // v5.14: {{k|…}} = parola chiave
    const next = out.replace(MARK_RE, (m, k, t) => k === 'k' ? `<mark class="kw">${t}</mark>` : k === 'u' ? `<u class="ul">${t}</u>`
      : k.startsWith('u') ? `<u class="ul ul-${k.slice(1)}">${t}</u>`
      : `<mark class="hl hl-${k}">${t}</mark>`);
    if (next === out) break;
    out = next;
  }
  return out;
}
const stripMarks = md => {
  let out = md || '';
  for (let i = 0; i < 8; i++) { const next = out.replace(MARK_RE, '$2'); if (next === out) break; out = next; }
  return out;
};

/* Dal testo selezionato nella pagina al punto corrispondente del Markdown */
// Tutto ciò che nel Markdown c’è ma nel testo mostrato non si vede: grassetti, cloze (con suggerimento),
// evidenziature, tag HTML, link [testo](indirizzo), collegamenti [[Titolo|testo]], escape \*, segni di
// elenco, titoli e citazioni a inizio riga, separatori delle tabelle
const MARKUP_GAP = '(?:\\*{1,3}|_{1,2}|==|~~|`|\\{\\{(?:u[cafismygbpovrtlk]?|[cafismygbpovrtlk])\\||\\}\\}|<[^>\\n]{1,80}>|::(?:(?!==)[^\\n])*(?===)|\\]\\([^)\\n]*\\)|\\[\\[(?:[^\\]|\\n]*\\|)?|\\]\\]|\\[|\\\\(?=[!-/:-@\\[-`{-~])|(?:^|(?<=\\n))[ \\t]*(?:[-*+]|\\d{1,3}[.)]|#{1,6}|>)[ \\t]+|[ \\t]*\\|[ \\t]*)*';
// caratteri che nel Markdown possono essere scritti come entità HTML
const CHAR_ALT = { '&': '(?:&|&amp;)', '<': '(?:<|&lt;)', '>': '(?:>|&gt;)', '"': '(?:"|&quot;|“|”)', '\u00a0': '(?:\u00a0|&nbsp;| )', "'": "(?:'|’|‘)", '’': "(?:’|')", '‘': "(?:‘|')", '“': '(?:“|")', '”': '(?:”|")' };
const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function countOccurrences(hay, needle) {
  if (!needle) return 0;
  let n = 0;
  let i = hay.indexOf(needle);
  while (i >= 0) { n++; i = hay.indexOf(needle, i + needle.length); }
  return n;
}
function findSourceRange(md, selText, occurrence) {
  const t = selText.replace(/[\s\u00a0]+/g, ' ').trim();
  if (!t || t.length > 3000) return null;
  const parts = [...t].map(ch => (ch === ' ' ? '\\s+' : CHAR_ALT[ch] || escRe(ch)));
  let re;
  try { re = new RegExp(parts.join(MARKUP_GAP), 'g'); } catch { return null; }
  const found = [];
  let m;
  while ((m = re.exec(md))) {
    found.push({ start: m.index, end: m.index + m[0].length });
    if (!m[0].length) re.lastIndex++;
  }
  if (!found.length) return null;
  const r = { ...found[Math.min(occurrence, found.length - 1)] };
  // non spezzare grassetti, cloze o evidenziature a metà
  const slice = () => md.slice(r.start, r.end);
  if ((slice().match(/\*\*/g) || []).length % 2) {
    if (md.slice(r.end, r.end + 2) === '**') r.end += 2; else if (md.slice(r.start - 2, r.start) === '**') r.start -= 2;
  }
  if ((slice().match(/==/g) || []).length % 2) {
    const hm = md.slice(r.end).match(/^::[^=\n]*==/);
    if (md.slice(r.end, r.end + 2) === '==') r.end += 2;
    else if (hm) r.end += hm[0].length;
    else if (md.slice(r.start - 2, r.start) === '==') r.start -= 2;
  }
  // non spezzare i collegamenti [[Titolo|testo]] e i link [testo](indirizzo)
  const xo = (slice().match(/\[\[/g) || []).length;
  const xc = (slice().match(/\]\]/g) || []).length;
  if (xc > xo) { const i = md.lastIndexOf('[[', r.start); if (i >= 0) r.start = i; }
  if (xo > xc) { const i = md.indexOf(']]', r.end); if (i >= 0) r.end = i + 2; }
  const lk = slice().match(/^[^[]*\]\([^)\n]*\)/);
  if (lk) { const i = md.lastIndexOf('[', r.start); if (i >= 0 && md.slice(i, r.start).indexOf('\n') < 0) r.start = i; }
  const opens = (slice().match(/\{\{(?:u[cafismygbpovrtlk]?|[cafismygbpovrtlk])\|/g) || []).length;
  const closes = (slice().match(/\}\}/g) || []).length;
  if (opens > closes && md.slice(r.end, r.end + 2) === '}}') r.end += 2;
  const preOpen = closes > opens ? md.slice(Math.max(0, r.start - 5), r.start).match(/\{\{(?:u[cafismygbpovrtlk]?|[cafismygbpovrtlk])\|$/) : null;
  if (preOpen) r.start -= preOpen[0].length;
  return r;
}
// v5.30: versione tollerante per selezioni lunghe (su più voci/paragrafi o con note ⓘ in mezzo)
function findSourceRangeLoose(md, selText, occurrence = 0) {
  const clean = String(selText || '').replace(/[ⓘ⭐🏷️]/g, ' ').replace(/\+\s*(?:In più|Da studiare)/g, ' ');
  const direct = findSourceRange(md, clean, occurrence);
  if (direct) return direct;
  const lines = clean.split(/\n+/).map(l => l.replace(/[\s\u00a0]+/g, ' ').trim()).filter(l => l.length >= 2);
  if (!lines.length) return null;
  const head = lines[0].slice(0, 80);
  const tail = lines[lines.length - 1].slice(-80);
  const r1 = findSourceRange(md, head, occurrence) || findSourceRange(md, head.slice(0, 36), occurrence);
  if (!r1) return null;
  if (lines.length === 1 && clean.length <= 120) return r1;
  const sub = md.slice(r1.start);
  const r2 = findSourceRange(sub, tail, 0) || findSourceRange(sub, tail.slice(-36), 0);
  if (r2) return { start: r1.start, end: r1.start + r2.end };
  return r1;
}

// Applica (o toglie) cloze, colore o sottolineatura a un intervallo del Markdown
// Intervalli dei segni (grassetti, evidenziature, cloze, link) per non accavallarli
function markupSpans(md) {
  const spans = [];
  let off = 0;
  for (const line of md.split('\n')) {
    const bolds = [];
    const wraps = [];
    for (let i = 0; i < line.length; i++) {
      if (line[i] === '`') { const k = line.indexOf('`', i + 1); if (k > i) { i = k; continue; } }
      if (line.startsWith('**', i)) { if (bolds.length) spans.push([off + bolds.pop(), off + i + 2]); else bolds.push(i); i++; continue; }
      const mw = /^\{\{(?:u[cafismygbpovrtlk]?|[cafismygbpovrtlk])\|/.exec(line.slice(i, i + 5));
      if (mw) { wraps.push(i); i += mw[0].length - 1; continue; }
      if (line.startsWith('}}', i) && wraps.length) { spans.push([off + wraps.pop(), off + i + 2]); i++; continue; }
    }
    for (const m of line.matchAll(/\[\[[^\]\n]*\]\]|\[[^\]\n]*\]\([^)\n]*\)/g)) spans.push([off + m.index, off + m.index + m[0].length]);
    off += line.length + 1;
  }
  clozeMatches(md).forEach(m => spans.push([m.start, m.end]));
  return spans;
}
// allarga la selezione finché non taglia a metà nessun segno
function expandToBalanced(md, r0) {
  const r = { ...r0 };
  const spans = markupSpans(md);
  let changed = true;
  let guard = 0;
  while (changed && guard++ < 50) {
    changed = false;
    for (const [a, b] of spans) {
      const cutsStart = a < r.start && b > r.start && b < r.end;
      const cutsEnd = a > r.start && a < r.end && b > r.end;
      if (cutsStart || cutsEnd) { r.start = Math.min(r.start, a); r.end = Math.max(r.end, b); changed = true; }
    }
  }
  return r;
}
// Applica (o toglie) cloze, colore o sottolineatura a un intervallo del Markdown
function applyMarkToMd(md, r0, kind) {
  // selezione su più celle di una tabella: il segno si mette cella per cella, così la tabella resta intera
  const lineStart = md.lastIndexOf('\n', r0.start - 1) + 1;
  if (/^\s*\|/.test(md.slice(lineStart, lineStart + 8)) && md.slice(r0.start, r0.end).indexOf('\n') < 0) {
    const segs = [];
    let s0 = r0.start;
    for (let i = r0.start; i < r0.end; i++) {
      if (md[i] === '|' && !/\{\{(?:u[cafismygbpovrtlk]?|[cafismygbpovrtlk])$/.test(md.slice(Math.max(0, i - 4), i))) { segs.push([s0, i]); s0 = i + 1; }
    }
    if (segs.length) {
      segs.push([s0, r0.end]);
      let out = md;
      for (const [a, b] of segs.reverse()) {
        let x = a;
        let y = b;
        while (x < y && /\s/.test(out[x])) x++;
        while (y > x && /\s/.test(out[y - 1])) y--;
        if (y > x) out = applyMarkToMd(out, { start: x, end: y }, kind);
      }
      return out;
    }
  }
  let r = r0;
  if (kind === 'cloze') {
    const cz = clozeMatches(md);
    // la selezione sta dentro un cloze: lo tolgo (suggerimento compreso)
    const host = cz.find(m => m.start <= r.start && r.end <= m.end);
    if (host) return md.slice(0, host.start) + splitHint(host.inner)[0] + md.slice(host.end);
    r = expandToBalanced(md, r);
    // i cloze rimasti dentro la selezione si fondono nel nuovo
    let inner = md.slice(r.start, r.end);
    cz.filter(m => m.start >= r.start && m.end <= r.end).sort((a, b) => b.start - a.start).forEach(m => {
      inner = inner.slice(0, m.start - r.start) + splitHint(m.inner)[0] + inner.slice(m.end - r.start);
    });
    return `${md.slice(0, r.start)}==${inner}==${md.slice(r.end)}`;
  }
  if (kind !== 'none') r = expandToBalanced(md, r);
  const inner = md.slice(r.start, r.end);
  const before = md.slice(0, r.start);
  const after = md.slice(r.end);
  const wrap = before.match(/\{\{(u[cafismygbpovrtlk]?|[cafismygbpovrtlk])\|$/);
  if (wrap && after.startsWith('}}')) {
    const prev = wrap[1];
    const openLen = wrap[0].length;
    // stesso tipo e colore: toglie; stessa famiglia (evidenziatore↔evidenziatore o sottolineatura↔sottolineatura): cambia colore; famiglia diversa: annida!
    if (prev === kind || kind === 'none') return before.slice(0, -openLen) + inner + after.slice(2);
    // v5.14: la parola chiave convive con colori e sottolineature (si annida, non li sostituisce)
    if (prev === 'k' || kind === 'k') return `${before}{{${kind}|${inner}}}${after}`;
    if (isUlMark(prev) === isUlMark(kind)) return `${before.slice(0, -openLen)}{{${kind}|${inner}}}${after.slice(2)}`;
  }
  if (kind === 'none') return stripMarksInRange(md, r);
  return `${before}{{${kind}|${inner}}}${after}`;
}
function stripMarksInRange(md, r) {
  return md.slice(0, r.start) + stripMarks(md.slice(r.start, r.end)) + md.slice(r.end);
}
// v5.24: modifica o converte un singolo marcatore {{k|...}} cliccato in Leggi/Cloze (colore, hl↔ul, o rimozione)
function findMarkWraps(md) {
  const wraps = [];
  let off = 0;
  for (const line of String(md || '').split('\n')) {
    const stack = [];
    for (let i = 0; i < line.length; i++) {
      if (line[i] === '`') { const k = line.indexOf('`', i + 1); if (k > i) { i = k; continue; } }
      const mw = /^\{\{(u[cafismygbpovrtlk]?|[cafismygbpovrtlk])\|/.exec(line.slice(i, i + 5));
      if (mw) { stack.push({ key: mw[1], openStart: off + i, innerStart: off + i + mw[0].length }); i += mw[0].length - 1; continue; }
      if (line.startsWith('}}', i) && stack.length) {
        const top = stack.pop();
        wraps.push({ key: top.key, openStart: top.openStart, innerStart: top.innerStart, innerEnd: off + i, closeEnd: off + i + 2 });
        i++;
      }
    }
    off += line.length + 1;
  }
  return wraps;
}
function markPlainText(raw) {
  return stripMarks(String(raw || ''))
    .replace(/==([^=\n]*?)(?:::(?:(?!==)[^\n])*)?==/g, '$1')
    .replace(/\[\[([^\]|\n]*\|)?([^\]\n]*)\]\]/g, '$2')
    .replace(/\[([^\]\n]*)\]\([^)\n]*\)/g, '$1')
    .replace(/\^\[[^\]\n]*\]/g, '')
    .replace(/<[^>\n]{1,80}>/g, '')
    .replace(/(\*\*|__|~~|`|\*|_)/g, '')
    .replace(/[\s\u00a0]+/g, ' ')
    .trim();
}
function replaceMarkInMd(md, text, occurrence, curKey, nextKey) {
  const normText = String(text || '').replace(/[\s\u00a0]+/g, ' ').trim();
  if (!normText || !curKey) return null;
  const wraps = findMarkWraps(md).filter(w => w.key === curKey);
  if (!wraps.length) return null;
  let target = null;
  const r = findSourceRange(md, normText, occurrence);
  if (r) {
    const enclosing = wraps
      .filter(w => w.openStart <= r.start && r.end <= w.closeEnd)
      .sort((a, b) => (a.closeEnd - a.openStart) - (b.closeEnd - b.openStart));
    if (enclosing.length) target = enclosing[0];
  }
  if (!target) {
    const exact = wraps.filter(w => markPlainText(md.slice(w.innerStart, w.innerEnd)) === normText);
    if (exact.length) target = exact[Math.min(occurrence, exact.length - 1)];
  }
  if (!target) return null;
  const inner = md.slice(target.innerStart, target.innerEnd);
  if (nextKey === 'none') return md.slice(0, target.openStart) + inner + md.slice(target.closeEnd);
  return `${md.slice(0, target.openStart)}{{${nextKey}|${inner}}}${md.slice(target.closeEnd)}`;
}
// v5.25: inserisce {{k|...}} al livello più interno (così KW_RE lo legge sempre), senza duplicarlo
function isFullMarkWrap(s) {
  const m = String(s || '').match(/^\{\{(u[cafismygbpovrtlk]?|[cafismygbpovrtlk])\|([\s\S]*)\}\}$/);
  if (!m) return null;
  const ws = findMarkWraps(s);
  return ws.some(w => w.openStart === 0 && w.closeEnd === s.length) ? { key: m[1], inner: m[2] } : null;
}
function ensureKwInside(str) {
  const s = String(str || '');
  if (!s.trim()) return s;
  const w = isFullMarkWrap(s);
  if (w) {
    if (w.key === 'k') return s;
    return `{{${w.key}|${ensureKwInside(w.inner)}}}`;
  }
  if (/\{\{k\|/.test(s)) return s;
  if (s.includes('{{') || s.includes('}}')) {
    // Se ci sono marcatori parziali interni, avvolge solo se non li spezza; altrimenti mette {{k|...}} su ogni testo interno pulito
    return s.replace(/\{\{(u[cafismygbpovrtlk]?|[cafismygbpovrtlk])\|((?:(?!\{\{|\}\})[^\n])*)\}\}/g, (m, k, t) => (k === 'k' ? m : `{{${k}|{{k|${t}}}}}`));
  }
  return `{{k|${s}}}`;
}
function stripKwInText(str) {
  return String(str || '').replace(/\{\{k\|((?:(?!\{\{|\}\})[^\n])*)\}\}/g, '$1');
}
// v5.25: applica in un solo colpo evidenziazione/sottolineatura + Cloze e/o Parola chiave (senza selezionare più volte)
function applyComboToMd(md, r0, kind, { cloze = false, kw = false } = {}) {
  if (!cloze && !kw) return applyMarkToMd(md, r0, kind);
  // Selezione su più celle di una tabella: applica cella per cella
  const lineStart = md.lastIndexOf('\n', r0.start - 1) + 1;
  if (/^\s*\|/.test(md.slice(lineStart, lineStart + 8)) && md.slice(r0.start, r0.end).indexOf('\n') < 0) {
    const segs = [];
    let s0 = r0.start;
    for (let i = r0.start; i < r0.end; i++) {
      if (md[i] === '|' && !/\{\{(?:u[cafismygbpovrtlk]?|[cafismygbpovrtlk])$/.test(md.slice(Math.max(0, i - 4), i))) { segs.push([s0, i]); s0 = i + 1; }
    }
    if (segs.length) {
      segs.push([s0, r0.end]);
      let out = md;
      for (const [a, b] of segs.reverse()) {
        let x = a, y = b;
        while (x < y && /\s/.test(out[x])) x++;
        while (y > x && /\s/.test(out[y - 1])) y--;
        if (y > x) out = applyComboToMd(out, { start: x, end: y }, kind, { cloze, kw });
      }
      return out;
    }
  }
  // Pulsante Cloze con +Chiave attivo
  if (kind === 'cloze') {
    const cz = clozeMatches(md);
    const host = cz.find(m => m.start <= r0.start && r0.end <= m.end);
    if (host) return applyMarkToMd(md, r0, 'cloze');
    const r = expandToBalanced(md, r0);
    let inner = md.slice(r.start, r.end);
    cz.filter(m => m.start >= r.start && m.end <= r.end).sort((a, b) => b.start - a.start).forEach(m => {
      inner = inner.slice(0, m.start - r.start) + splitHint(m.inner)[0] + inner.slice(m.end - r.start);
    });
    if (kw) inner = ensureKwInside(inner);
    return `${md.slice(0, r.start)}==${inner}==${md.slice(r.end)}`;
  }
  // Colore (evidenziazione o sottolineatura) con +Cloze e/o +Chiave
  let r = expandToBalanced(md, r0);
  // Se subito fuori da r c'è un marcatore {{x|...}}, lo includo così non si duplicano colori
  const preWrap = md.slice(0, r.start).match(/\{\{(u[cafismygbpovrtlk]?|[cafismygbpovrtlk])\|$/);
  if (preWrap && md.slice(r.end).startsWith('}}')) {
    r = { start: r.start - preWrap[0].length, end: r.end + 2 };
  }
  const cz = clozeMatches(md);
  const hostCz = cloze ? cz.find(m => m.start <= r.start && r.end <= m.end) : null;
  let outerBefore, outerAfter, core, hintSuffix = '', wrapCloze = false;
  if (hostCz) {
    const [term, hint] = splitHint(hostCz.inner);
    outerBefore = md.slice(0, hostCz.start);
    outerAfter = md.slice(hostCz.end);
    core = term;
    hintSuffix = hint ? `::${hint}` : '';
    wrapCloze = true;
  } else {
    outerBefore = md.slice(0, r.start);
    outerAfter = md.slice(r.end);
    core = md.slice(r.start, r.end);
    if (cloze) {
      const innerCz = clozeMatches(core);
      innerCz.sort((a, b) => b.start - a.start).forEach(m => {
        core = core.slice(0, m.start) + splitHint(m.inner)[0] + core.slice(m.end);
      });
      wrapCloze = true;
    }
  }
  const wOuter = isFullMarkWrap(core);
  if (wOuter && wOuter.key !== 'k' && isUlMark(wOuter.key) === isUlMark(kind)) {
    const inside = kw ? ensureKwInside(wOuter.inner) : wOuter.inner;
    core = `{{${kind}|${inside}}}`;
  } else {
    if (kw) core = ensureKwInside(core);
    core = `{{${kind}|${core}}}`;
  }
  if (wrapCloze) core = `==${core}${hintSuffix}==`;
  return outerBefore + core + outerAfter;
}
// v5.25: dal menu rapido su una parte già evidenziata/sottolineata, attiva o toglie Cloze o 🔑 Chiave
function toggleMarkAttrInMd(md, text, occurrence, curKey, attr) {
  const normText = String(text || '').replace(/[\s\u00a0]+/g, ' ').trim();
  if (!normText || !curKey) return null;
  const wraps = findMarkWraps(md).filter(w => w.key === curKey);
  if (!wraps.length) return null;
  let target = null;
  const r = findSourceRange(md, normText, occurrence);
  if (r) {
    const enclosing = wraps
      .filter(w => w.openStart <= r.start && r.end <= w.closeEnd)
      .sort((a, b) => (a.closeEnd - a.openStart) - (b.closeEnd - b.openStart));
    if (enclosing.length) target = enclosing[0];
  }
  if (!target) {
    const exact = wraps.filter(w => markPlainText(md.slice(w.innerStart, w.innerEnd)) === normText);
    if (exact.length) target = exact[Math.min(occurrence, exact.length - 1)];
  }
  if (!target) return null;
  if (attr === 'k') {
    const inner = md.slice(target.innerStart, target.innerEnd);
    // Controlla se {{k|...}} è subito fuori dal marcatore
    const preK = md.slice(Math.max(0, target.openStart - 4), target.openStart);
    if (preK === '{{k|' && md.slice(target.closeEnd, target.closeEnd + 2) === '}}') {
      return md.slice(0, target.openStart - 4) + md.slice(target.openStart, target.closeEnd) + md.slice(target.closeEnd + 2);
    }
    if (/\{\{k\|/.test(inner)) {
      return md.slice(0, target.innerStart) + stripKwInText(inner) + md.slice(target.innerEnd);
    }
    return md.slice(0, target.innerStart) + ensureKwInside(inner) + md.slice(target.innerEnd);
  }
  if (attr === 'cloze') {
    const cz = clozeMatches(md);
    const outerCz = cz.find(m => m.start <= target.openStart && target.closeEnd <= m.end);
    if (outerCz) {
      return md.slice(0, outerCz.start) + splitHint(outerCz.inner)[0] + md.slice(outerCz.end);
    }
    const inner = md.slice(target.innerStart, target.innerEnd);
    const innerCz = clozeMatches(inner);
    if (innerCz.length === 1 && innerCz[0].start === 0 && innerCz[0].end === inner.length) {
      return md.slice(0, target.innerStart) + splitHint(innerCz[0].inner)[0] + md.slice(target.innerEnd);
    }
    const full = md.slice(target.openStart, target.closeEnd);
    if (/\n\s*\n/.test(full)) return 'ERR_MULTI_PARA';
    let cleaned = full;
    clozeMatches(cleaned).sort((a, b) => b.start - a.start).forEach(m => {
      cleaned = cleaned.slice(0, m.start) + splitHint(m.inner)[0] + cleaned.slice(m.end);
    });
    return `${md.slice(0, target.openStart)}==${cleaned}==${md.slice(target.closeEnd)}`;
  }
  return null;
}
function wrapSelectionInTextarea(ta, open, close) {
  const { selectionStart: s, selectionEnd: en, value: v } = ta;
  if (s === en) { toast('Seleziona prima il testo'); ta.focus(); return false; }
  const sel = v.slice(s, en);
  const lead = sel.match(/^\s*/)[0];
  const trail = sel.match(/\s*$/)[0];
  const core = sel.trim();
  let next;
  const already = core.match(/^\{\{(u[cafismygbpovrtlk]?|[cafismygbpovrtlk])\|([\s\S]*)\}\}$/);
  if (open.startsWith('{{') && already) {
    const k = open.slice(2, -1);
    if (already[1] === k) next = already[2];
    else if (isUlMark(already[1]) === isUlMark(k)) next = `${open}${already[2]}${close}`;
    else next = open + core + close;
  } else if (core.startsWith(open) && core.endsWith(close) && core.length > open.length + close.length) {
    next = core.slice(open.length, -close.length);
  } else next = open + core + close;
  ta.focus();
  ta.setRangeText(lead + next + trail, s, en, 'select');
  ta.dispatchEvent(new Event('input', { bubbles: true }));
  return true;
}

/* ---------------------------------------------------------------------
   Lettura: carattere, dimensione, interlinea e tema
   --------------------------------------------------------------------- */
const READ_FONTS = {
  literata: '"Literata", Georgia, serif',
  atkinson: '"Atkinson Hyperlegible", "Segoe UI", system-ui, sans-serif',
  system: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'
};
const READ_SIZES = { s: '0.98rem', m: '1.06rem', l: '1.16rem', xl: '1.3rem' };
const READ_LH = { normal: '1.65', wide: '1.85' };

/* ---------------------------------------------------------------------
   Immagini: salvate nel database del browser, compresse, sincronizzate a parte
   Nel testo: ![didascalia](img:ID)
   --------------------------------------------------------------------- */
const IMG_MD_RE = /!\[([^\]\n]*)\]\(img:([a-z0-9]+)\)/g;
// v4.66: la dimensione dell’immagine sta in fondo alla didascalia: ![Rene|40](img:ID) = 40% della
// larghezza, ![Rene|40c](img:ID) = 40% e al centro (come in Obsidian, resta leggibile nel codice)
// v4.84: ![Rene|40r](img:ID) = 40% a destra del testo, ![Rene|40l](img:ID) = 40% a sinistra del testo.
// Più immagini sulla stessa riga del testo (senza riga vuota in mezzo) si affiancano.
const IMG_SIDE_DEFAULT = 40;
function imgAltParse(alt) {
  const m = String(alt || '').match(/^(.*?)\|\s*(\d{1,3})\s*%?\s*([clr]?)\s*$/i);
  if (!m) return { cap: String(alt || ''), w: 0, center: false, side: '', pos: '' };
  const w = Math.max(10, Math.min(100, +m[2]));
  const f = m[3].toLowerCase();
  const side = f === 'l' || f === 'r' ? f : '';
  return { cap: m[1].trim(), w: side ? Math.min(70, w >= 100 ? IMG_SIDE_DEFAULT : w) : (w >= 100 ? 0 : w), center: f === 'c', side, pos: f };
}
// pos: '' (normale), 'c' (al centro), 'l'/'r' (accanto al testo); per compatibilità accetta anche true = centro
function imgAltWith(cap, w, pos) {
  const c = String(cap || '').replace(/\|/g, '/').trim();
  const f = pos === true ? 'c' : (pos === 'c' || pos === 'l' || pos === 'r' ? pos : '');
  if (f === 'l' || f === 'r') return `${c}|${Math.round(Math.min(70, w && w < 100 ? w : IMG_SIDE_DEFAULT))}${f}`;
  return w && w < 100 ? `${c}|${Math.round(w)}${f === 'c' ? 'c' : ''}` : c;
}
function imgTagHtml(alt, id) {
  const a = imgAltParse(alt);
  const im = typeof imageById === 'function' ? imageById(id) : null;
  const ar = im && im.w && im.h ? Math.round((im.w / im.h) * 1000) / 1000 : 0;
  const cls = `nb-img${a.center ? ' img-c' : ''}${a.side ? ` img-f${a.side}` : ''}`;
  const style = [a.w ? `width:${a.w}%` : '', ar ? `--ar:${ar}` : ''].filter(Boolean).join(';');
  return `<img class="${cls}" data-img="${id}" loading="lazy" decoding="async" alt="${esc(a.cap)}"${alt !== a.cap ? ` data-alt="${esc(alt)}"` : ''}${a.w ? ` data-w="${a.w}"` : ''}${style ? ` style="${style}"` : ''}>`;
}
const IMG_REF_RE = /\(img:([a-z0-9]+)\)/g;
const imgUrls = new Map();
const imageById = id => state.images.find(i => i.id === id);
const MISSING_IMG = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="120"><rect width="100%" height="100%" rx="10" fill="#1b2535"/><text x="50%" y="54%" text-anchor="middle" font-family="sans-serif" font-size="15" fill="#8b9ab0">Immagine non ancora scaricata</text></svg>');

function imageUrl(id) {
  if (imgUrls.has(id)) {
    const u = imgUrls.get(id);
    // LRU: sposta in fondo come usata di recente
    imgUrls.delete(id);
    imgUrls.set(id, u);
    return u;
  }
  const im = imageById(id);
  if (!im || !im.blob) return null;
  const u = URL.createObjectURL(im.blob);
  imgUrls.set(id, u);
  return u;
}
function forgetImageUrl(id) {
  const u = imgUrls.get(id);
  if (u) { URL.revokeObjectURL(u); imgUrls.delete(id); }
}
// v5.26: libera la RAM degli ObjectURL delle immagini non più visibili (cap LRU a 60)
function pruneImgUrls(maxKeep = 60) {
  if (imgUrls.size <= maxKeep) return;
  const live = new Set([...document.querySelectorAll('img[data-img]')].map(el => el.dataset.img));
  for (const [id, u] of imgUrls) {
    if (imgUrls.size <= maxKeep) break;
    if (live.has(id)) continue;
    try { URL.revokeObjectURL(u); } catch { /* niente */ }
    imgUrls.delete(id);
  }
}
window.addEventListener('pagehide', () => {
  for (const u of imgUrls.values()) { try { URL.revokeObjectURL(u); } catch { /* niente */ } }
  imgUrls.clear();
});
function hydrateImages(root) {
  if (!root || !root.querySelectorAll) return;
  const list = root.matches && root.matches('img[data-img]') ? [root] : $$('img[data-img]', root);
  list.forEach(img => {
    if (img.dataset.state === 'ok') return;
    img.decoding = 'async';
    if (!img.getAttribute('loading')) img.loading = 'lazy';
    const u = imageUrl(img.dataset.img);
    if (u) { img.src = u; img.dataset.state = 'ok'; }
    else if (img.dataset.state !== 'missing') { img.src = MISSING_IMG; img.dataset.state = 'missing'; }
  });
}
function rehydrateMissing() {
  $$('img[data-img][data-state="missing"]').forEach(img => { img.dataset.state = ''; hydrateImages(img); });
}
const imageRefs = text => { const out = []; let m; const re = new RegExp(IMG_REF_RE.source, 'g'); while ((m = re.exec(text || ''))) out.push(m[1]); return out; };
const cardImageRefs = c => [...imageRefs(c.front), ...imageRefs(c.back), ...(c.io ? [c.io.imageId] : [])];
function referencedImages() {
  const set = new Set();
  state.sections.forEach(s => {
    const refs = imageRefs(s.md);
    refs.forEach(id => set.add(id));
    htmlsOf(s).forEach(h => set.add(h.id));
    // v4.63: l’originale pulito delle immagini con le scritte, finché l’immagine è nella sezione
    if (s.imgInk) Object.entries(s.imgInk).forEach(([id, r]) => { if (r && r.orig && refs.includes(id)) set.add(r.orig); });
    // v4.75: l’originale intero delle immagini ritagliate
    if (s.imgCrop) Object.entries(s.imgCrop).forEach(([id, r]) => { if (r && r.orig && refs.includes(id)) set.add(r.orig); });
  });
  state.cards.forEach(c => cardImageRefs(c).forEach(id => set.add(id)));
  // v3.69: le foto delle note cliniche
  state.links.forEach(l => (l.images || []).forEach(im => set.add(im.id)));
  return set;
}
async function removeOrphanImages(candidates) {
  const used = referencedImages();
  const gone = [...new Set(candidates)].filter(id => !used.has(id)).map(imageById).filter(Boolean);
  if (!gone.length) return 0;
  gone.forEach(im => forgetImageUrl(im.id));
  await removeRecords(gone.map(im => ({ store: 'images', rec: im })));
  return gone.length;
}


/* =====================================================================
   v4.48: Drag & drop e incolla immagini ovunque (anche da lazo S Pen,
   multischermo Android/Windows, browser e lettore PDF in Affianca)
   ===================================================================== */
const IMG_EXT_RE = /\.(png|jpe?g|webp|gif|bmp|avif|heic|heif)$/i;
function hasImageTransfer(dt) {
  if (!dt) return false;
  const items = [...(dt.items || [])];
  if (items.some(i => i.kind === 'file' && (!i.type || i.type.startsWith('image/')))) return true;
  const files = [...(dt.files || [])];
  if (files.some(f => (f.type && f.type.startsWith('image/')) || IMG_EXT_RE.test(f.name || ''))) return true;
  const types = [...(dt.types || [])];
  if (types.includes('Files') || types.includes('application/x-moz-file')) return true;
  return false;
}
async function extractImageBlobsFromTransfer(dt) {
  if (!dt) return [];
  const out = [];
  const seen = new Set();
  const pushFile = f => {
    if (!f) return;
    const ok = (f.type && f.type.startsWith('image/')) || IMG_EXT_RE.test(f.name || '');
    if (!ok) return;
    const key = `${f.name || ''}:${f.size || 0}:${f.lastModified || 0}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push(f);
  };
  [...(dt.files || [])].forEach(pushFile);
  if (!out.length) {
    [...(dt.items || [])].forEach(it => {
      if (it.kind === 'file' && (!it.type || it.type.startsWith('image/'))) pushFile(it.getAsFile());
    });
  }
  if (!out.length) {
    const html = dt.getData && dt.getData('text/html');
    if (html && /<img\b/i.test(html)) {
      try {
        const doc = new DOMParser().parseFromString(html, 'text/html');
        const imgs = [...doc.querySelectorAll('img[src]')].slice(0, 6);
        for (const img of imgs) {
          const src = img.getAttribute('src') || '';
          if (!src) continue;
          if (/^data:image\//i.test(src) || /^https?:\/\//i.test(src)) {
            try {
              const res = await fetch(src);
              if (res.ok) {
                const b = await res.blob();
                if (b && b.type && b.type.startsWith('image/')) out.push(b);
              }
            } catch { /* CORS o sorgente non raggiungibile */ }
          }
        }
      } catch { /* ignora */ }
    }
  }
  return out;
}
async function readClipboardImageBlobs() {
  if (!navigator.clipboard || typeof navigator.clipboard.read !== 'function') {
    throw new Error('Questo browser non permette la lettura diretta degli appunti: usa Incolla (o Ctrl+V) dentro Modifica.');
  }
  let items;
  // v5.12: il messaggio del browser (in inglese) diventa una frase che si capisce
  try { items = await navigator.clipboard.read(); } catch (e) {
    if (e && (e.name === 'NotAllowedError' || /permission|denied/i.test(e.message || ''))) throw new Error('Il browser non mi ha dato il permesso di leggere gli appunti: consentilo quando te lo chiede, oppure tieni premuto nel testo e scegli Incolla.');
    throw new Error('Non riesco a leggere gli appunti: tieni premuto nel testo e scegli Incolla.');
  }
  const out = [];
  for (const item of items) {
    const type = (item.types || []).find(t => t.startsWith('image/'));
    if (!type) continue;
    try {
      const b = await item.getType(type);
      if (b && b.size) out.push(b);
    } catch { /* ignora */ }
  }
  return out;
}
async function saveImageBlobsMd(blobs, notebookId, caption = '') {
  const mds = [];
  for (const b of blobs) {
    try {
      const im = await saveImage(await compressImage(b), notebookId);
      mds.push(imageMd(im.id, caption));
    } catch { /* salta formati non validi */ }
  }
  return mds;
}

async function compressImage(blob, { max = 1600, quality = 0.82 } = {}) {
  let bmp;
  try { bmp = await createImageBitmap(blob); }
  catch { throw new Error('Formato di immagine non supportato.'); }
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const w = Math.max(1, Math.round(bmp.width * k));
  const h = Math.max(1, Math.round(bmp.height * k));
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bmp, 0, 0, w, h);
  if (bmp.close) bmp.close();
  return canvasToImage(c, quality);
}
async function canvasToImage(canvas, quality = 0.85) {
  let out = await new Promise(r => canvas.toBlob(r, 'image/webp', quality));
  if (!out || out.type !== 'image/webp') out = await new Promise(r => canvas.toBlob(r, 'image/jpeg', quality));
  if (!out) throw new Error('Non riesco a elaborare l’immagine.');
  return { blob: out, w: canvas.width, h: canvas.height };
}
async function saveImage({ blob, w, h }, notebookId) {
  const now = Date.now();
  const im = { id: uid(), notebookId, mime: blob.type, w, h, size: blob.size, blob, created: now, updated: now };
  await DB.put('images', im);
  state.images.push(im);
  scheduleSync();
  return im;
}
function chooseImageFile() {
  return new Promise(resolve => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.style.display = 'none';
    input.addEventListener('change', () => { resolve(input.files[0] || null); input.remove(); });
    input.addEventListener('cancel', () => { resolve(null); input.remove(); });
    document.body.appendChild(input);
    input.click();
  });
}
async function addImageFromDevice(notebookId) {
  const file = await chooseImageFile();
  if (!file) return null;
  try {
    const im = await saveImage(await compressImage(file), notebookId);
    toast('Immagine aggiunta');
    return im;
  } catch (err) { toast(err.message, 'err'); return null; }
}
const imageMd = (id, alt = '') => `![${alt}](img:${id})`;

function insertAtCursor(ta, text) {
  // se non hai ancora toccato il campo, aggiungo in fondo invece che all’inizio
  if (!ta.dataset.touched) ta.setSelectionRange(ta.value.length, ta.value.length);
  const s = ta.selectionStart ?? ta.value.length;
  const e = ta.selectionEnd ?? s;
  ta.focus();
  ta.setRangeText(text, s, e, 'end');
  ta.dispatchEvent(new Event('input', { bubbles: true }));
}
function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1] || '');
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}
function base64ToBlob(b64, mime) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime || 'image/webp' });
}
const fmtMB = bytes => `${(bytes / 1048576).toFixed(1).replace('.', ',')} MB`;

/* Immagine a schermo intero, con la scorciatoia per l’image occlusion */
// v4.66: quanto è larga un’immagine nella sezione (in % della colonna del testo) e se sta al centro
function imageSizeSheet(sec, imageId) {
  return new Promise(resolve => {
    const re = new RegExp(`!\\[([^\\]\\n]*)\\]\\(img:${imageId}\\)`, 'g');
    const first = re.exec(sec.md || '');
    if (!first) { toast('Questa immagine non è negli appunti della sezione'); resolve(false); return; }
    const cur = imgAltParse(first[1]);
    let w = cur.w || 100;
    let pos = cur.pos || '';
    const inRow = imgRowInfo(sec.md || '', imageId).row.length > 1;
    const im = imageById(imageId);
    const sh = openSheet(`
      <h2>Dimensione e posizione</h2>
      <p class="sheet-sub">Larghezza rispetto al testo della sezione: vale su tutti i dispositivi.</p>
      ${inRow ? '<p class="hint">Questa immagine è affiancata ad altre: nella riga si dividono lo spazio alla stessa altezza, quindi dimensione e posizione valgono quando la separi (⇆ Affianca › Separa).</p>' : ''}
      <div class="isz-prev"><div class="isz-col"><img class="nb-img" data-img="${imageId}" alt=""><p class="isz-txt">Il testo del paragrafo scorre qui accanto all’immagine, poi continua sotto. Il prossimo titolo riparte sempre a tutta larghezza, così il resto della pagina non si scompone.</p></div></div>
      <div class="seg sm isz-pos" role="radiogroup" aria-label="Posizione">${[['', 'Normale'], ['c', 'Al centro'], ['l', '◧ A sinistra del testo'], ['r', 'A destra del testo ◨']].map(([v, l]) => `<button type="button" class="seg-btn" data-ipos="${v}" role="radio">${l}</button>`).join('')}</div>
      <div class="isz-row">
        <input type="range" min="15" max="100" step="5" value="${w}" id="iszR" aria-label="Larghezza">
        <b id="iszV">${w}%</b>
      </div>
      <div class="inline isz-pre">${[[30, 'Piccola'], [50, 'Media'], [75, 'Grande'], [100, 'Intera']].map(([v, l]) => `<button type="button" class="btn sm ghost" data-isz="${v}">${l}</button>`).join('')}</div>
      ${(sec.md.match(re) || []).length > 1 ? '<p class="hint">L’immagine compare più volte nella sezione: cambia dappertutto.</p>' : ''}
      <div class="modal-actions">
        <button class="btn ghost" type="button" data-iszb="no">Annulla</button>
        <button class="btn primary" type="button" data-iszb="ok">Salva</button>
      </div>`, { label: 'Dimensione dell’immagine', onClose: v => resolve(!!v) });
    hydrateImages(sh.el);
    const img = $('.isz-col img', sh.el);
    if (im && im.w && im.h) img.style.aspectRatio = `${im.w}/${im.h}`;
    const side = () => pos === 'l' || pos === 'r';
    const paint = () => {
      if (side() && w > 70) w = IMG_SIDE_DEFAULT;
      img.style.width = `${w}%`;
      img.style.float = side() ? (pos === 'l' ? 'left' : 'right') : 'none';
      img.style.margin = side() ? (pos === 'l' ? '0 12px 6px 0' : '0 0 6px 12px') : `0 ${pos === 'c' && w < 100 ? 'auto' : '0'}`;
      if (pos === 'c' && w < 100) { img.style.marginLeft = 'auto'; img.style.marginRight = 'auto'; }
      $('.isz-txt', sh.el).hidden = !side();
      $('#iszR', sh.el).max = side() ? '70' : '100';
      $('#iszV', sh.el).textContent = w >= 100 ? 'intera' : `${w}%`;
      $('#iszR', sh.el).value = String(w);
      $$('[data-isz]', sh.el).forEach(b => { b.classList.toggle('on', +b.dataset.isz === w); b.hidden = side() && +b.dataset.isz > 70; });
      $$('[data-ipos]', sh.el).forEach(b => { const on = b.dataset.ipos === pos; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); });
    };
    paint();
    $('#iszR', sh.el).addEventListener('input', e => { w = +e.target.value; paint(); });

    sh.el.addEventListener('click', async e => {
      const p = e.target.closest('[data-isz]');
      if (p) { w = +p.dataset.isz; paint(); return; }
      const ps = e.target.closest('[data-ipos]');
      if (ps) { const was = side(); pos = ps.dataset.ipos; if (side() && !was && w >= 70) w = IMG_SIDE_DEFAULT; paint(); return; }
      const b = e.target.closest('[data-iszb]');
      if (!b) return;
      if (b.dataset.iszb === 'no') { sh.close(false); return; }
      let next = sec.md.replace(re, (m, alt) => `![${imgAltWith(imgAltParse(alt).cap, w, pos)}](img:${imageId})`);
      // accanto al testo: l’immagine deve stare in un paragrafo suo, subito prima del testo che le scorre accanto
      if (side()) next = imgOwnParagraph(next, imageId);
      if (next !== sec.md) { sec.md = next; await saveSection(sec); toast(side() ? `Immagine ${pos === 'l' ? 'a sinistra' : 'a destra'} del testo (${w}%)` : w >= 100 ? 'Immagine a larghezza intera' : `Immagine al ${w}%`); }
      sh.close(true);
    });
  });
}
/* v4.84: immagini affiancate. Nel testo stanno sulla stessa riga (o su righe vicine senza riga vuota). */
function imgTokens(md) {
  const out = [];
  const re = new RegExp(IMG_MD_RE.source, 'g');
  let m;
  while ((m = re.exec(md))) out.push({ id: m[2], alt: m[1], start: m.index, end: m.index + m[0].length, raw: m[0] });
  return out;
}
// la riga di immagini (consecutive, separate solo da spazi o da un a capo) che contiene la prima comparsa di id
function imgRowInfo(md, id) {
  const toks = imgTokens(md);
  const i = toks.findIndex(t => t.id === id);
  if (i < 0) return { toks, i, row: [] };
  const joined = (a, b) => /^[ \t]*(\r?\n)?[ \t]*$/.test(md.slice(a.end, b.start));
  let a = i, b = i;
  while (a > 0 && joined(toks[a - 1], toks[a])) a--;
  while (b < toks.length - 1 && joined(toks[b], toks[b + 1])) b++;
  return { toks, i, row: toks.slice(a, b + 1) };
}
// mette l’immagine in un paragrafo tutto suo (righe vuote prima e dopo)
function imgOwnParagraph(md, id) {
  const t = imgTokens(md).find(x => x.id === id);
  if (!t) return md;
  // v4.97: in un elenco resta sulla sua voce (si affianca da lì in giù); tirarla fuori romperebbe l’elenco
  const ls = md.lastIndexOf('\n', t.start - 1) + 1;
  if (/^\s*(?:[-*+]|\d+[.)])\s+\S/.test(md.slice(ls, t.start))) return md;
  const before = md.slice(0, t.start).replace(/[ \t]+$/, '');
  const after = md.slice(t.end).replace(/^[ \t]+/, '');
  const pre = !before ? '' : /\n\s*\n$/.test(before) ? before : `${before.replace(/\n*$/, '')}\n\n`;
  const post = !after ? '' : /^\s*\n\s*\n/.test(after) ? after : `\n\n${after.replace(/^\n*/, '')}`;
  return pre + t.raw + post;
}
async function imageRowFlow(sec, imageId) {
  const md = sec.md || '';
  const info = imgRowInfo(md, imageId);
  if (info.i < 0) { toast('Questa immagine non è negli appunti della sezione'); return false; }
  const cap = t => imgAltParse(t.alt).cap || `immagine ${info.toks.indexOf(t) + 1}`;
  const plain = t => `![${imgAltWith(imgAltParse(t.alt).cap, 0, '')}](img:${t.id})`;
  if (info.row.length > 1) {
    const ch = await actionSheet(`${info.row.length} immagini affiancate`, [
      { key: 'one', label: 'Togli solo questa dalla riga (va sotto)' },
      { key: 'all', label: 'Separa tutte: una sotto l’altra' }
    ]);
    if (!ch) return false;
    const a = info.row[0].start, b = info.row[info.row.length - 1].end;
    let block;
    if (ch === 'all') block = info.row.map(t => t.raw).join('\n\n');
    else {
      const rest = info.row.filter(t => t !== info.toks[info.i]);
      block = `${rest.map(t => t.raw).join(' ')}\n\n${info.toks[info.i].raw}`;
    }
    sec.md = md.slice(0, a) + block + md.slice(b);
    await saveSection(sec);
    toast(ch === 'all' ? 'Immagini separate' : 'Immagine tolta dalla riga');
    return true;
  }
  const me = info.toks[info.i];
  const others = info.toks.filter(t => t.id !== me.id);
  const near = [info.toks[info.i + 1], info.toks[info.i - 1]].filter(t => t && t.id !== me.id);
  const opts = [...near, ...others.filter(t => !near.includes(t))].slice(0, 12).map(t => {
    const k = info.toks.indexOf(t);
    const between = k > info.i ? md.slice(me.end, t.start) : md.slice(t.end, me.start);
    const moved = between.trim() ? ' (la sposto qui)' : '';
    return { key: String(k), label: `${k === info.i + 1 ? 'Con la successiva' : k === info.i - 1 ? 'Con la precedente' : 'Con'}: ${cap(t)}${moved}` };
  });
  if (!opts.length) { toast('Nella sezione non ci sono altre immagini da affiancare'); return false; }
  const pick = await actionSheet('Affianca a quale immagine?', opts);
  if (pick === null || pick === undefined || pick === false) return false;
  const other = info.toks[+pick];
  if (!other) return false;
  // tolgo l’altra immagine da dove sta (con la sua riga, se era da sola) e la metto accanto a questa, nell’ordine del testo
  const first = info.toks.indexOf(other) < info.i ? other : me;
  const second = first === me ? other : me;
  let s0 = other.start, e0 = other.end;
  const lineStart = md.lastIndexOf('\n', s0 - 1) + 1;
  const lineEnd = md.indexOf('\n', e0) < 0 ? md.length : md.indexOf('\n', e0);
  if (!md.slice(lineStart, s0).trim() && !md.slice(e0, lineEnd).trim()) { s0 = lineStart; e0 = Math.min(md.length, lineEnd + 1); }
  let out = md.slice(0, s0) + md.slice(e0);
  const meAt = out.indexOf(me.raw);
  if (meAt < 0) return false;
  const pair = `${plain(first)} ${plain(second)}`;
  out = out.slice(0, meAt) + pair + out.slice(meAt + me.raw.length);
  sec.md = imgOwnParagraphRaw(out.replace(/\n{3,}/g, '\n\n'), pair);
  await saveSection(sec);
  toast('Immagini affiancate: per separarle tocca un’immagine › ⇆');
  return true;
}
function imgOwnParagraphRaw(md, raw) {
  const at = md.indexOf(raw);
  if (at < 0) return md;
  const before = md.slice(0, at).replace(/[ \t]+$/, '');
  const after = md.slice(at + raw.length).replace(/^[ \t]+/, '');
  const pre = !before ? '' : /\n\s*\n$/.test(before) ? before : `${before.replace(/\n*$/, '')}\n\n`;
  const post = !after ? '' : /^\s*\n\s*\n/.test(after) ? after : `\n\n${after.replace(/^\n*/, '')}`;
  return pre + raw + post;
}
function currentSectionContext() {
  const m = location.hash.match(/^#\/sec\/([^/]+)/);
  const sec = m ? secById(m[1]) : null;
  return sec ? { notebookId: sec.notebookId, sectionId: sec.id } : null;
}
/* =====================================================================
   v4.96: 💬 Definizioni sulle immagini
   Su un’immagine trascini un riquadro sopra una parola (es. “Ansa lenticolare”)
   e scrivi la definizione: poi un tocco sul riquadro la fa comparire. Le
   definizioni appartengono all’immagine, quindi valgono ovunque compaia
   (sezioni, atlante, ingrandimento) e si sincronizzano con Drive.
   Record: { kind: 'imgnotes', imageId, notes: [{ id, x, y, w, h, t }] } (in frazioni dell’immagine).
   ===================================================================== */
const ImgNotes = {
  rec(id) { return state.links.find(l => l.kind === 'imgnotes' && l.imageId === id) || null; },
  of(id) { const r = this.rec(id); return r && Array.isArray(r.notes) ? r.notes : []; },
  async set(id, notes) {
    let r = this.rec(id);
    if (!r) r = { id: uid(), kind: 'imgnotes', notebookId: '_imgnotes', imageId: id, created: Date.now(), notes: [] };
    r.notes = notes;
    await saveLink(r);
    this.refresh(id);
  },
  shown() { try { return localStorage.getItem('nb-imn-hide') !== '1'; } catch { return true; } },
  setShown(v) { try { localStorage.setItem('nb-imn-hide', v ? '0' : '1'); } catch { /* niente */ } $$('.imn-layer').forEach(l => l.classList.toggle('imn-off', !v)); },
  // lo strato delle definizioni sopra un’immagine; host è l’elemento posizionato che contiene l’immagine
  attach(host, img, imageId, { force = false } = {}) {
    if (!host || !img || !imageId) return null;
    let layer = [...host.children].find(x => x.classList && x.classList.contains('imn-layer') && x.dataset.img === imageId);
    if (!layer) {
      if (!force && !this.of(imageId).length) return null;
      layer = document.createElement('div');
      layer.className = 'imn-layer';
      layer.dataset.img = imageId;
      host.appendChild(layer);
      layer._img = img;
      const place = () => {
        if (!img.isConnected) return;
        if (host === img.parentElement && host.classList.contains('imn-fill')) { layer.style.cssText = 'left:0;top:0;width:100%;height:100%'; return; }
        layer.style.left = `${img.offsetLeft}px`; layer.style.top = `${img.offsetTop}px`;
        layer.style.width = `${img.offsetWidth}px`; layer.style.height = `${img.offsetHeight}px`;
      };
      layer._place = place;
      place();
      img.addEventListener('load', place);
      if (window.ResizeObserver) { const ro = new ResizeObserver(place); ro.observe(img); layer._ro = ro; }
      // un tocco sui riquadri non apre l’ingrandimento e non sposta la tavola
      ['pointerdown', 'mousedown', 'touchstart'].forEach(ev => layer.addEventListener(ev, e => { if (e.target.closest('.imn-pin')) e.stopPropagation(); }, { passive: true }));
      layer.addEventListener('click', e => {
        const pin = e.target.closest('.imn-pin');
        if (!pin) return;
        e.preventDefault(); e.stopPropagation();
        this.pop(pin, imageId, pin.dataset.n);
      });
    }
    this.render(layer);
    return layer;
  },
  render(layer) {
    const id = layer.dataset.img;
    const notes = this.of(id);
    layer.classList.toggle('imn-off', !this.shown());
    layer.innerHTML = notes.map((n, i) => `<button type="button" class="imn-pin" data-n="${esc(n.id)}" style="left:${(n.x * 100).toFixed(3)}%;top:${(n.y * 100).toFixed(3)}%;width:${(n.w * 100).toFixed(3)}%;height:${(n.h * 100).toFixed(3)}%" aria-label="Definizione ${i + 1}: ${esc((n.t || '').split('\n')[0].slice(0, 60))}"><i class="imn-dot" aria-hidden="true"></i></button>`).join('');
    // se stai aggiungendo definizioni, lo strato per disegnare i riquadri resta sopra
    if (this._add && this._add.layer === layer) layer.appendChild(this._add.ov);
    if (layer._place) layer._place();
  },
  refresh(id) {
    $$(`.imn-layer[data-img="${id}"]`).forEach(l => this.render(l));
    // le immagini delle sezioni che ancora non avevano definizioni
    $$(`.img-box > img.nb-img[data-img="${id}"]`).forEach(img => this.attach(img.parentElement, img, id));
  },
  closePop() { $$('.imn-pop').forEach(p => p.remove()); document.removeEventListener('pointerdown', this._outside, true); },
  placePop(pop, anchor) {
    const r = anchor.getBoundingClientRect();
    document.body.appendChild(pop);
    const pw = pop.offsetWidth, ph = pop.offsetHeight, vw = innerWidth, vh = innerHeight;
    let left = Math.min(Math.max(8, r.left + r.width / 2 - pw / 2), vw - pw - 8);
    let top = r.bottom + 8;
    if (top + ph > vh - 8) top = Math.max(8, r.top - ph - 8);
    pop.style.left = `${left}px`; pop.style.top = `${top}px`;
    this._outside = e => { if (!e.target.closest('.imn-pop') && !e.target.closest('.imn-pin')) this.closePop(); };
    setTimeout(() => document.addEventListener('pointerdown', this._outside, true), 0);
  },
  // la definizione, con modifica ed eliminazione
  pop(pin, imageId, noteId) {
    this.closePop();
    const n = this.of(imageId).find(x => x.id === noteId);
    if (!n) return;
    $$('.imn-pin.on').forEach(x => x.classList.remove('on'));
    pin.classList.add('on');
    const pop = document.createElement('div');
    pop.className = 'imn-pop';
    pop.setAttribute('role', 'dialog');
    pop.innerHTML = `<div class="imn-pop-t notes">${renderMd(n.t || '')}</div>
      <div class="imn-pop-a"><button type="button" class="btn sm ghost" data-imn="edit">✎ Modifica</button><button type="button" class="btn sm ghost danger" data-imn="del">🗑</button><button type="button" class="btn sm" data-imn="x">Chiudi</button></div>`;
    pop.addEventListener('click', async e => {
      const b = e.target.closest('[data-imn]');
      if (!b) return;
      if (b.dataset.imn === 'x') { this.closePop(); pin.classList.remove('on'); return; }
      if (b.dataset.imn === 'del') { this.closePop(); await this.set(imageId, this.of(imageId).filter(x => x.id !== noteId)); toast('Definizione tolta'); return; }
      if (b.dataset.imn === 'edit') { this.closePop(); this.editor(pin, imageId, n); }
    });
    this.placePop(pop, pin);
  },
  editor(anchor, imageId, note, onDone) {
    this.closePop();
    const pop = document.createElement('div');
    pop.className = 'imn-pop imn-edit';
    pop.innerHTML = `<label class="field"><span>Definizione</span><textarea class="input" rows="4" placeholder="Es. Ansa lenticolare: fibre del pallido interno che girano attorno al margine della capsula interna…">${esc(note.t || '')}</textarea></label>
      <div class="imn-pop-a"><button type="button" class="btn sm ghost" data-imn="no">Annulla</button><button type="button" class="btn sm primary" data-imn="ok">Salva</button></div>`;
    const ta = $('textarea', pop);
    const finish = async ok => {
      this.closePop();
      if (ok) {
        const t = ta.value.trim();
        const list = this.of(imageId).filter(x => x.id !== note.id);
        if (t) list.push({ ...note, t });
        await this.set(imageId, list);
        if (t) toast('Definizione salvata: un tocco sul riquadro la mostra');
      }
      if (onDone) onDone(ok);
    };
    pop.addEventListener('click', e => { const b = e.target.closest('[data-imn]'); if (b) finish(b.dataset.imn === 'ok'); });
    ta.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) finish(true); if (e.key === 'Escape') { e.stopPropagation(); finish(false); } });
    this.placePop(pop, anchor);
    this._outside = () => {};
    setTimeout(() => ta.focus(), 30);
  },
  // aggiunta: trascini un riquadro sopra la parola (o tocchi un punto)
  startAdd(host, img, imageId, { onEnd } = {}) {
    this.stopAdd();
    const layer = this.attach(host, img, imageId, { force: true });
    layer.classList.remove('imn-off');
    const ov = document.createElement('div');
    ov.className = 'imn-add';
    layer.appendChild(ov);
    const bar = document.createElement('div');
    bar.className = 'imn-addbar';
    bar.innerHTML = '<span>💬 <b>Trascina un riquadro sopra una parola</b> (o tocca un punto), poi scrivi la definizione.</span><button type="button" class="btn sm primary">Fine</button>';
    document.body.appendChild(bar);
    let st = null, box = null;
    const pt = e => { const r = layer.getBoundingClientRect(); return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))]; };
    const stop = e => { e.stopPropagation(); };
    ['mousedown', 'touchstart', 'wheel'].forEach(ev => ov.addEventListener(ev, stop, { passive: true }));
    ov.addEventListener('click', e => { e.stopPropagation(); e.preventDefault(); });
    ov.addEventListener('pointerdown', e => {
      e.stopPropagation(); e.preventDefault();
      if (this._editing) return;
      ov.setPointerCapture(e.pointerId);
      st = pt(e);
      box = document.createElement('div'); box.className = 'imn-draft'; ov.appendChild(box);
    });
    ov.addEventListener('pointermove', e => {
      if (!st || !box) return;
      e.stopPropagation();
      const q = pt(e);
      const x = Math.min(st[0], q[0]), y = Math.min(st[1], q[1]);
      Object.assign(box.style, { left: `${x * 100}%`, top: `${y * 100}%`, width: `${Math.abs(q[0] - st[0]) * 100}%`, height: `${Math.abs(q[1] - st[1]) * 100}%` });
    });
    ov.addEventListener('pointerup', e => {
      if (!st) return;
      e.stopPropagation();
      const q = pt(e);
      let x = Math.min(st[0], q[0]), y = Math.min(st[1], q[1]), w = Math.abs(q[0] - st[0]), h = Math.abs(q[1] - st[1]);
      const r = layer.getBoundingClientRect();
      if (w * r.width < 12 || h * r.height < 8) { w = Math.min(0.16, 90 / r.width); h = Math.min(0.08, 28 / r.height); x = Math.max(0, Math.min(1 - w, st[0] - w / 2)); y = Math.max(0, Math.min(1 - h, st[1] - h / 2)); }
      st = null;
      Object.assign(box.style, { left: `${x * 100}%`, top: `${y * 100}%`, width: `${w * 100}%`, height: `${h * 100}%` });
      const note = { id: uid(), x: +x.toFixed(4), y: +y.toFixed(4), w: +w.toFixed(4), h: +h.toFixed(4), t: '' };
      this._editing = true;
      const draft = box;
      this.editor(draft, imageId, note, () => { this._editing = false; draft.remove(); if (this._add && this._add.ov === ov) layer.appendChild(ov); });
    });
    const end = () => { this.stopAdd(); if (onEnd) onEnd(); };
    bar.querySelector('button').onclick = end;
    this._add = { ov, bar, layer, imageId };
  },
  stopAdd() {
    const a = this._add;
    if (!a) return;
    this._add = null;
    a.ov.remove(); a.bar.remove();
    this.closePop();
    this._editing = false;
    if (!this.of(a.imageId).length) a.layer.remove(); else this.render(a.layer);
  }
};

// v5.06: la sezione che contiene un’immagine, anche se la apri da fuori (Atlante, Raccolta…)
function secOfImage(imageId) {
  const tok = `(img:${imageId})`;
  const s = liveSecs().find(x => (x.md || '').includes(tok));
  return s ? { notebookId: s.notebookId, sectionId: s.id } : null;
}
function openLightbox(imageId, ctxIn = null) {
  if (!imageById(imageId)) return;
  const here = currentSectionContext();
  const hereHas = here && ((secById(here.sectionId) || {}).md || '').includes(`(img:${imageId})`);
  const ctx = ctxIn || (hereHas ? here : null) || secOfImage(imageId) || here;
  const root = $('#modalRoot');
  root.innerHTML = `
    <div class="overlay full lightbox" role="dialog" aria-modal="true" aria-label="Immagine">
      <div class="lb-img"><img class="nb-img" data-img="${imageId}" alt=""></div>
      <div class="lb-actions">
        <button class="btn" data-lb="imn" title="Trascina un riquadro sopra una parola dell’immagine e scrivi la definizione: poi un tocco la mostra">💬 Definizioni${ImgNotes.of(imageId).length ? ` (${ImgNotes.of(imageId).length})` : ''}</button>
        ${ImgNotes.of(imageId).length ? `<button class="btn ghost" data-lb="imnvis" aria-pressed="${ImgNotes.shown()}" title="Mostra o nascondi i riquadri delle definizioni (su tutte le immagini)">${ImgNotes.shown() ? '👁 Nascondi i riquadri' : '👁 Mostra i riquadri'}</button>` : ''}
        ${ctx ? '<button class="btn" data-lb="io">Crea image occlusion</button>' : ''}
        ${ctx && ctx.sectionId && typeof moveImageFlow === 'function' ? '<button class="btn" data-lb="move" title="Su, giù, in cima al paragrafo, in un’altra sezione o elimina">↕ Sposta</button>' : ''}
        ${ctx && ctx.sectionId && new RegExp(`\\(img:${imageId}\\)`).test((secById(ctx.sectionId) || {}).md || '') ? '<button class="btn" data-lb="size" title="Più piccola o più grande, al centro o accanto al testo">↔ Dimensione e posizione</button>' : ''}
        ${ctx && ctx.sectionId && imageRefs((secById(ctx.sectionId) || {}).md).length > 1 && imageRefs((secById(ctx.sectionId) || {}).md).includes(imageId) ? `<button class="btn" data-lb="row" title="Metti questa immagine accanto a un’altra, alla stessa altezza">⇆ ${imgRowInfo((secById(ctx.sectionId) || {}).md || '', imageId).row.length > 1 ? 'Affiancate: separa…' : 'Affianca'}</button>` : ''}
        ${ctx && ctx.sectionId && typeof cropSectionImage === 'function' && new RegExp(`\\(img:${imageId}\\)`).test((secById(ctx.sectionId) || {}).md || '') ? `<button class="btn" data-lb="crop" title="Tieni solo una parte dell’immagine (l’originale resta da parte)">✂ ${imgCropOf(secById(ctx.sectionId))[imageId] ? 'Cambia il ritaglio' : 'Ritaglia'}</button>` : ''}
        ${ctx && ctx.sectionId && typeof openImageInkEditor === 'function' ? `<button class="btn" data-lb="ink">✏️ ${imgInkOf(secById(ctx.sectionId))[imageId] ? 'Modifica le scritte' : 'Scrivi sull’immagine'}</button>` : ''}
        ${ctx && ctx.sectionId ? `<button class="btn" data-lb="labels">${(labelSets(secById(ctx.sectionId) || {})[imageId]?.masks || []).length ? 'Rimetti le etichette' : 'Ritaglia le etichette'}</button>` : ''}
        ${typeof imageSourceOf === 'function' && imageSourceOf(imageId) ? '<button class="btn" data-lb="recrop">✂ Ritaglia di nuovo dal PDF</button>' : ''}
        ${typeof atlasSourceOf === 'function' && atlasSourceOf(imageId, ctx && ctx.sectionId ? secById(ctx.sectionId) : null) ? '<button class="btn" data-lb="atlas" title="Apri questa tavola nell’Atlante">🗺 Nell’Atlante</button>' : ''}
        <button class="btn primary" data-lb="close">Chiudi</button>
      </div>
    </div>`;
  const close = () => { ImgNotes.stopAdd(); ImgNotes.closePop(); root.innerHTML = ''; document.removeEventListener('keydown', onKey, true); };
  const onKey = e => { if (e.key === 'Escape') { e.stopPropagation(); if ($('.imn-pop')) { ImgNotes.closePop(); return; } if (ImgNotes._add) { ImgNotes.stopAdd(); return; } close(); } };
  document.addEventListener('keydown', onKey, true);
  $('[data-lb="close"]', root).onclick = close;
  // v4.96: definizioni sull’immagine
  const lbHost = $('.lb-img', root), lbImg = $('.lb-img img', root);
  const lbAttach = () => ImgNotes.attach(lbHost, lbImg, imageId);
  if (lbImg.complete) lbAttach(); else lbImg.addEventListener('load', lbAttach, { once: true });
  setTimeout(lbAttach, 60);
  const imnB = $('[data-lb="imn"]', root);
  imnB.onclick = () => {
    if (ImgNotes._add) { ImgNotes.stopAdd(); imnB.classList.remove('on'); return; }
    imnB.classList.add('on');
    ImgNotes.startAdd(lbHost, lbImg, imageId, { onEnd: () => { imnB.classList.remove('on'); const n = ImgNotes.of(imageId).length; imnB.textContent = `💬 Definizioni${n ? ` (${n})` : ''}`; } });
  };
  const imnV = $('[data-lb="imnvis"]', root);
  if (imnV) imnV.onclick = () => { const v = !ImgNotes.shown(); ImgNotes.setShown(v); imnV.textContent = v ? '👁 Nascondi i riquadri' : '👁 Mostra i riquadri'; imnV.setAttribute('aria-pressed', String(v)); };
  const io = $('[data-lb="io"]', root);
  if (io) io.onclick = () => { close(); openOcclusionEditor({ imageId, ...ctx }); };
  const atb = $('[data-lb="atlas"]', root);
  if (atb) atb.onclick = () => { const src = atlasSourceOf(imageId, ctx && ctx.sectionId ? secById(ctx.sectionId) : null); close(); if (src) openAtlasAt(src); };
  const rc = $('[data-lb="recrop"]', root);
  if (rc) rc.onclick = async () => { close(); if (await recropImage(imageId)) { rehydrateMissing(); hydrateImages(document.body); if (location.hash.startsWith('#/sec/')) route(); } };
  const lb = $('[data-lb="labels"]', root);
  if (lb) lb.onclick = () => { const sec = secById(ctx.sectionId); close(); if (sec) startLabels(sec, imageId); };
  const sz = $('[data-lb="size"]', root);
  if (sz) sz.onclick = async () => {
    const sec = secById(ctx.sectionId);
    close();
    if (sec && await imageSizeSheet(sec, imageId)) route();
  };
  const rw = $('[data-lb="row"]', root);
  if (rw) rw.onclick = async () => {
    const sec = secById(ctx.sectionId);
    close();
    if (sec && await imageRowFlow(sec, imageId)) route();
  };
  const ik = $('[data-lb="ink"]', root);
  if (ik) ik.onclick = async () => {
    const sec = secById(ctx.sectionId);
    close();
    if (sec && await openImageInkEditor(sec, imageId)) { rehydrateMissing(); $$(`img[data-img="${imageId}"]`).forEach(x => { x.dataset.state = ''; }); hydrateImages(document.body); if (!(sec.md || '').includes(`(img:${imageId})`) && location.hash.startsWith('#/sec/')) route(); }
  };
  const cr = $('[data-lb="crop"]', root);
  if (cr) cr.onclick = async () => {
    const sec = secById(ctx.sectionId);
    close();
    if (sec && await cropSectionImage(sec, imageId)) { rehydrateMissing(); route(); }
  };
  const mv = $('[data-lb="move"]', root);
  if (mv) mv.onclick = () => { const sec = secById(ctx.sectionId); close(); if (sec && typeof moveImageFlow === 'function') moveImageFlow(sec, imageId, 0); };
}

/* Scelta di un’immagine della sezione o caricamento di una nuova */
function pickImage(candidates, notebookId) {
  return new Promise(resolve => {
    const ids = [...new Set(candidates)].filter(id => imageById(id));
    if (!ids.length) { addImageFromDevice(notebookId).then(im => resolve(im ? im.id : null)); return; }
    const root = $('#modalRoot');
    root.innerHTML = `
      <div class="overlay">
        <div class="modal sheet" role="dialog" aria-modal="true" aria-labelledby="pkTitle">
          <h2 id="pkTitle">Scegli l’immagine</h2>
          <div class="pick-grid">
            ${ids.map(id => `<button class="pick" data-pick="${id}" type="button"><img class="nb-img" data-img="${id}" alt="Immagine della sezione"></button>`).join('')}
          </div>
          <div class="modal-actions">
            <button class="btn ghost" data-pk="no" type="button">Annulla</button>
            <button class="btn" data-pk="new" type="button">Carica un’altra immagine</button>
          </div>
        </div>
      </div>`;
    const close = v => { root.innerHTML = ''; resolve(v); };
    $$('[data-pick]', root).forEach(b => b.addEventListener('click', () => close(b.dataset.pick)));
    $('[data-pk="no"]', root).onclick = () => close(null);
    $('[data-pk="new"]', root).onclick = async () => { root.innerHTML = ''; const im = await addImageFromDevice(notebookId); resolve(im ? im.id : null); };
  });
}

/* Disegno di riquadri con dito, pennino o mouse, in coordinate relative (0-1) */
function rectDrawing(stage, { canDraw, onDraft, onDone }) {
  let start = null;
  let pid = null;
  const cancel = () => { if (!start) return; start = null; pid = null; onDraft(null); };
  const rel = e => {
    const r = stage.getBoundingClientRect();
    return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) };
  };
  const box = (a, b) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) });
  stage.addEventListener('io-cancel-draw', cancel);
  stage.addEventListener('pointerdown', e => {
    if (!canDraw() || !e.isPrimary || (e.button && e.button !== 0) || e.target.closest('.io-mask')) return;
    e.preventDefault();
    start = rel(e);
    pid = e.pointerId;
    try { stage.setPointerCapture(pid); } catch { /* ignora */ }
  });
  stage.addEventListener('pointermove', e => { if (start && e.pointerId === pid) onDraft(box(start, rel(e))); });
  stage.addEventListener('pointerup', e => {
    if (!start || e.pointerId !== pid) return;
    const b = box(start, rel(e));
    start = null;
    pid = null;
    onDraft(null);
    if (b.w > 0.015 && b.h > 0.01) onDone(b);
  });
  stage.addEventListener('pointercancel', cancel);
}

/* v4.20: Zoom e scorrimento affidabili per Image Occlusion e Ritaglia etichette
   (funziona con dito, S Pen e mouse, con pinch a due dita anche in modalità Disegna) */
function attachIoViewport(bodyEl, stageEl, { canPan, zOut, zIn, zReset }) {
  let zoom = 1;
  let baseW = 0;
  let ptr = null;
  let touch = null;
  let draggedAt = 0;
  let lastTap = { t: 0, x: 0, y: 0 };

  const measureBase = () => {
    const cs = getComputedStyle(bodyEl);
    const pad = (parseFloat(cs.paddingLeft) || 16) + (parseFloat(cs.paddingRight) || 16);
    baseW = Math.min(880, Math.max(220, bodyEl.clientWidth - pad));
  };
  const paintZoom = () => {
    if (zReset) zReset.textContent = `${Math.round(zoom * 100)}%`;
    if (zOut) zOut.disabled = zoom <= 1.01;
    if (zIn) zIn.disabled = zoom >= 3.99;
  };
  const setZoom = (next, cx = null, cy = null) => {
    next = Math.max(1, Math.min(4, next));
    if (next < 1.03) next = 1;
    if (!baseW) measureBase();
    const br = bodyEl.getBoundingClientRect();
    const px = cx === null ? br.left + br.width / 2 : cx;
    const py = cy === null ? br.top + br.height / 2 : cy;
    const sr1 = stageEl.getBoundingClientRect();
    const fx = sr1.width ? (px - sr1.left) / sr1.width : 0.5;
    const fy = sr1.height ? (py - sr1.top) / sr1.height : 0.5;

    zoom = next;
    bodyEl.classList.toggle('io-zoomed', zoom > 1.01);
    if (zoom <= 1.01) {
      stageEl.style.width = '';
      stageEl.style.maxWidth = '';
      bodyEl.scrollLeft = 0;
      bodyEl.scrollTop = 0;
    } else {
      stageEl.style.maxWidth = 'none';
      stageEl.style.width = `${Math.round(baseW * zoom)}px`;
      const sr2 = stageEl.getBoundingClientRect();
      bodyEl.scrollLeft += (sr2.left + fx * sr2.width) - px;
      bodyEl.scrollTop += (sr2.top + fy * sr2.height) - py;
    }
    paintZoom();
  };

  const syncMode = () => {
    const pan = canPan();
    stageEl.classList.toggle('panning', pan);
    bodyEl.classList.toggle('panning', pan);
  };

  if (zOut) zOut.addEventListener('click', () => setZoom(zoom / 1.3));
  if (zIn) zIn.addEventListener('click', () => setZoom(zoom * 1.3));
  if (zReset) zReset.addEventListener('click', () => setZoom(1));

  // Mouse e pennino (S Pen) in modalità Scorri
  const onPtrDown = e => {
    if (e.pointerType === 'touch' || !canPan() || e.button !== 0) return;
    ptr = { id: e.pointerId, x0: e.clientX, y0: e.clientY, sl0: bodyEl.scrollLeft, st0: bodyEl.scrollTop, moved: false };
  };
  const onPtrMove = e => {
    if (!ptr || e.pointerId !== ptr.id) return;
    const dx = e.clientX - ptr.x0;
    const dy = e.clientY - ptr.y0;
    if (!ptr.moved && Math.hypot(dx, dy) > 5) {
      ptr.moved = true;
      try { bodyEl.setPointerCapture(ptr.id); } catch { /* ignora */ }
    }
    if (ptr.moved) {
      e.preventDefault();
      bodyEl.scrollLeft = ptr.sl0 - dx;
      bodyEl.scrollTop = ptr.st0 - dy;
    }
  };
  const onPtrUp = e => {
    if (!ptr || e.pointerId !== ptr.id) return;
    if (ptr.moved) draggedAt = Date.now();
    ptr = null;
  };

  // Touch: 2 dita = pinch-zoom + pan sempre (anche in Disegna); 1 dito = pan in Scorri + doppio tocco zoom
  const dist2 = (a, b) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
  const mid2 = (a, b) => [(a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2];

  const onTouchStart = e => {
    if (e.touches.length === 2) {
      e.preventDefault();
      stageEl.dispatchEvent(new CustomEvent('io-cancel-draw'));
      const [a, b] = e.touches;
      const [mx, my] = mid2(a, b);
      if (!baseW) measureBase();
      touch = { kind: 'pinch', d0: dist2(a, b) || 1, z0: zoom, mx, my };
    } else if (e.touches.length === 1 && canPan()) {
      const t = e.touches[0];
      touch = { kind: 'pan', x0: t.clientX, y0: t.clientY, x: t.clientX, y: t.clientY, sl0: bodyEl.scrollLeft, st0: bodyEl.scrollTop, moved: false, t0: Date.now() };
    }
  };
  const onTouchMove = e => {
    if (!touch) return;
    if (touch.kind === 'pinch' && e.touches.length === 2) {
      e.preventDefault();
      const [a, b] = e.touches;
      const d = dist2(a, b);
      const [mx, my] = mid2(a, b);
      const next = touch.z0 * (d / touch.d0);
      setZoom(next, mx, my);
      bodyEl.scrollLeft -= (mx - touch.mx);
      bodyEl.scrollTop -= (my - touch.my);
      touch.mx = mx;
      touch.my = my;
      draggedAt = Date.now();
      return;
    }
    if (touch.kind === 'pan' && e.touches.length === 1) {
      const t = e.touches[0];
      const dx = t.clientX - touch.x0;
      const dy = t.clientY - touch.y0;
      touch.x = t.clientX;
      touch.y = t.clientY;
      if (!touch.moved && Math.hypot(dx, dy) > 6) touch.moved = true;
      if (touch.moved) {
        e.preventDefault();
        bodyEl.scrollLeft = touch.sl0 - dx;
        bodyEl.scrollTop = touch.st0 - dy;
      }
    }
  };
  const onTouchEnd = e => {
    if (!touch) return;
    if (touch.kind === 'pinch') {
      if (e.touches.length < 2) touch = null;
      return;
    }
    if (touch.kind === 'pan' && e.touches.length === 0) {
      const st = touch;
      touch = null;
      if (st.moved) {
        draggedAt = Date.now();
      } else if (Date.now() - st.t0 < 280 && !e.target.closest('.io-mask')) {
        const now = Date.now();
        if (now - lastTap.t < 320 && Math.hypot(st.x - lastTap.x, st.y - lastTap.y) < 40) {
          lastTap.t = 0;
          setZoom(zoom > 1.25 ? 1 : 2.2, st.x, st.y);
        } else {
          lastTap = { t: now, x: st.x, y: st.y };
        }
      }
    }
  };

  const onWheel = e => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    setZoom(zoom * Math.exp(-e.deltaY * 0.0025), e.clientX, e.clientY);
  };
  const onDblClick = e => {
    if (!canPan() || e.target.closest('.io-mask')) return;
    setZoom(zoom > 1.25 ? 1 : 2.2, e.clientX, e.clientY);
  };
  const onResize = () => {
    if (zoom <= 1.01) measureBase();
  };

  bodyEl.addEventListener('pointerdown', onPtrDown);
  bodyEl.addEventListener('pointermove', onPtrMove);
  bodyEl.addEventListener('pointerup', onPtrUp);
  bodyEl.addEventListener('pointercancel', onPtrUp);
  bodyEl.addEventListener('touchstart', onTouchStart, { passive: false });
  bodyEl.addEventListener('touchmove', onTouchMove, { passive: false });
  bodyEl.addEventListener('touchend', onTouchEnd, { passive: true });
  bodyEl.addEventListener('touchcancel', onTouchEnd, { passive: true });
  bodyEl.addEventListener('wheel', onWheel, { passive: false });
  stageEl.addEventListener('dblclick', onDblClick);
  window.addEventListener('resize', onResize);

  requestAnimationFrame(() => { measureBase(); paintZoom(); syncMode(); });

  return {
    syncMode,
    setZoom,
    wasDragged: () => Date.now() - draggedAt < 260,
    destroy() {
      bodyEl.removeEventListener('pointerdown', onPtrDown);
      bodyEl.removeEventListener('pointermove', onPtrMove);
      bodyEl.removeEventListener('pointerup', onPtrUp);
      bodyEl.removeEventListener('pointercancel', onPtrUp);
      bodyEl.removeEventListener('touchstart', onTouchStart);
      bodyEl.removeEventListener('touchmove', onTouchMove);
      bodyEl.removeEventListener('touchend', onTouchEnd);
      bodyEl.removeEventListener('touchcancel', onTouchEnd);
      bodyEl.removeEventListener('wheel', onWheel);
      stageEl.removeEventListener('dblclick', onDblClick);
      window.removeEventListener('resize', onResize);
    }
  };
}
const posStyle = m => `left:${(m.x * 100).toFixed(3)}%;top:${(m.y * 100).toFixed(3)}%;width:${(m.w * 100).toFixed(3)}%;height:${(m.h * 100).toFixed(3)}%`;

/* Image occlusion: ogni riquadro diventa una flashcard ("nascondi tutto, indovina uno") */
function occlusionHtml(card, revealed) {
  const io = card.io;
  const im = imageById(io.imageId);
  const masks = io.masks.map(m => {
    const target = m.id === io.maskId;
    if (target && revealed) return `<div class="io-mask io-open" style="${posStyle(m)}"></div>`;
    return `<div class="io-mask ${target ? 'io-target' : ''}" style="${posStyle(m)}">${target ? '<span>?</span>' : ''}</div>`;
  }).join('');
  return `<div class="io" ${im ? `style="aspect-ratio:${im.w}/${im.h}"` : ''}><img class="nb-img" data-img="${io.imageId}" alt="Immagine con riquadri" draggable="false">${masks}</div>`;
}
function cardFaceHtml(card, revealed) {
  if (card.type === 'occlusion') {
    return occlusionHtml(card, revealed) + (revealed && card.back.trim() ? `<div class="notes face io-label">${renderMd(card.back)}</div>` : '');
  }
  return `<div class="notes face">${renderMd(card.front)}</div>${revealed ? `<hr class="fsep"><div class="notes face">${renderMd(card.back)}</div>` : ''}`;
}

function openOcclusionEditor({ imageId, notebookId, sectionId = null, group = null }) {
  return new Promise(resolve => {
    const im = imageById(imageId);
    if (!im) { toast('Immagine non disponibile su questo dispositivo', 'err'); resolve(false); return; }
    const groupCards = group ? state.cards.filter(c => c.io && c.io.group === group) : [];
    let masks = group && groupCards.length
      ? groupCards[0].io.masks.map(m => ({ ...m, label: groupCards.find(c => c.io.maskId === m.id)?.back || '' }))
      : [];
    let sel = null;
    let mode = 'draw';
    const root = $('#modalRoot');
    root.innerHTML = `
      <div class="overlay full">
        <div class="io-editor" role="dialog" aria-modal="true" aria-labelledby="ioTitle">
          <header class="io-head">
            <h2 id="ioTitle">Image occlusion</h2>
            <p class="hint">Trascina sull’immagine per coprire ogni etichetta (pizzica con due dita o usa +/− per ingrandire). In <strong>Scorri</strong> sposti la tavola con dito, pennino o mouse; doppio tocco ingrandisce.</p>
            <div class="io-controls">
              <div class="seg sm" role="tablist" aria-label="Modalità">
                <button role="tab" data-mode="draw" aria-selected="true">Disegna</button>
                <button role="tab" data-mode="scroll" aria-selected="false">Scorri</button>
              </div>
              <div class="io-zoom" role="group" aria-label="Zoom">
                <button type="button" class="btn sm ghost" data-ioz="out" aria-label="Riduci zoom" title="Riduci zoom">−</button>
                <button type="button" class="btn sm ghost io-zval" data-ioz="reset" title="Ripristina 100%">100%</button>
                <button type="button" class="btn sm ghost" data-ioz="in" aria-label="Ingrandisci" title="Ingrandisci">＋</button>
              </div>
            </div>
          </header>
          <div class="io-body" id="ioBody">
            <div class="io io-stage drawing" id="ioStage" style="aspect-ratio:${im.w}/${im.h}">
              <img class="nb-img" data-img="${im.id}" alt="" draggable="false">
              <div id="ioMasks"></div>
              <div class="io-draft" id="ioDraft" hidden></div>
            </div>
          </div>
          <div class="io-sel" id="ioSel" hidden>
            <label class="field"><span>Etichetta del riquadro, facoltativa: compare sul retro</span>
              <input class="input" id="ioLabel" autocomplete="off"></label>
            <button class="btn sm ghost danger" data-io="del" type="button">Elimina il riquadro</button>
          </div>
          <footer class="io-foot">
            <span class="hint" id="ioCount"></span>
            <button class="btn ghost" data-io="cancel" type="button">Annulla</button>
            <button class="btn primary" data-io="save" type="button">${group ? 'Salva' : 'Crea le flashcard'}</button>
          </footer>
        </div>
      </div>`;
    const bodyEl = $('#ioBody', root);
    const stage = $('#ioStage', root);
    const draft = $('#ioDraft', root);
    const selBox = $('#ioSel', root);
    const label = $('#ioLabel', root);
    const vp = attachIoViewport(bodyEl, stage, {
      canPan: () => mode === 'scroll',
      zOut: $('[data-ioz="out"]', root),
      zIn: $('[data-ioz="in"]', root),
      zReset: $('[data-ioz="reset"]', root)
    });
    const draw = () => {
      $('#ioMasks', root).innerHTML = masks.map((m, i) =>
        `<div class="io-mask edit ${sel === m.id ? 'sel' : ''}" data-m="${m.id}" style="${posStyle(m)}"><span>${i + 1}</span></div>`).join('');
      $('#ioCount', root).textContent = masks.length ? `${masks.length} ${masks.length === 1 ? 'riquadro' : 'riquadri'}` : '';
      const m = masks.find(x => x.id === sel);
      selBox.hidden = !m;
      if (m && document.activeElement !== label) label.value = m.label || '';
    };
    stage.addEventListener('pointerdown', e => {
      if (mode !== 'draw') return;
      const el = e.target.closest('.io-mask');
      if (!el) { if (sel) { sel = null; draw(); } return; }
      e.preventDefault();
      sel = el.dataset.m;
      draw();
    });
    stage.addEventListener('click', e => {
      if (mode !== 'scroll' || vp.wasDragged()) return;
      const el = e.target.closest('.io-mask');
      if (!el) { if (sel) { sel = null; draw(); } return; }
      sel = el.dataset.m;
      draw();
    });
    rectDrawing(stage, {
      canDraw: () => mode === 'draw',
      onDraft: b => { draft.hidden = !b; if (b) draft.setAttribute('style', posStyle(b)); },
      onDone: b => { const m = { id: uid(), ...b, label: '' }; masks.push(m); sel = m.id; draw(); }
    });
    label.addEventListener('input', () => { const m = masks.find(x => x.id === sel); if (m) m.label = label.value; });
    $$('[data-mode]', root).forEach(b => b.addEventListener('click', () => {
      mode = b.dataset.mode;
      $$('[data-mode]', root).forEach(x => x.setAttribute('aria-selected', x.dataset.mode === mode));
      stage.classList.toggle('drawing', mode === 'draw');
      vp.syncMode();
    }));
    const close = v => { vp.destroy(); root.innerHTML = ''; document.removeEventListener('keydown', onKey, true); resolve(v); };
    const onKey = e => {
      if (e.key === 'Escape') { e.stopPropagation(); close(false); }
      else if ((e.key === 'Delete' || e.key === 'Backspace') && sel && document.activeElement !== label) {
        e.preventDefault(); masks = masks.filter(m => m.id !== sel); sel = null; draw();
      }
    };
    document.addEventListener('keydown', onKey, true);
    $('[data-io="del"]', root).onclick = () => { masks = masks.filter(m => m.id !== sel); sel = null; draw(); };
    $('[data-io="cancel"]', root).onclick = () => close(false);
    $('[data-io="save"]', root).onclick = async () => {
      if (!masks.length) { toast('Disegna almeno un riquadro'); return; }
      const geo = masks.map(m => ({ id: m.id, x: +m.x.toFixed(4), y: +m.y.toFixed(4), w: +m.w.toFixed(4), h: +m.h.toFixed(4) }));
      if (!group || !groupCards.length) {
        const g = uid();
        const cards = masks.map(m => {
          const c = newCard(notebookId, { front: '', back: (m.label || '').trim(), sectionId });
          c.type = 'occlusion';
          c.io = { group: g, imageId, masks: geo, maskId: m.id };
          return c;
        });
        await saveCards(cards);
        toast(`${cards.length} flashcard create`);
      } else {
        const keep = [];
        for (const m of masks) {
          let c = groupCards.find(x => x.io.maskId === m.id);
          if (!c) { c = newCard(notebookId, { front: '', back: '', sectionId: groupCards[0].sectionId }); c.type = 'occlusion'; }
          c.io = { group, imageId, masks: geo, maskId: m.id };
          c.back = (m.label || '').trim();
          keep.push(c);
        }
        await saveCards(keep);
        const removed = groupCards.filter(c => !masks.some(m => m.id === c.io.maskId));
        if (removed.length) await removeRecords(removed.map(c => ({ store: 'cards', rec: c })));
        toast('Riquadri salvati');
      }
      close(true);
      route();
    };
    draw();
  });
}

/* Ritaglio di una figura da una pagina di PDF */
// Figure da un PDF: scegli il PDF (dalla libreria o dal dispositivo), vedi tutte le
// pagine in miniatura, tocchi quella giusta e ritagli; puoi inserirne più d’una di fila.
// Restituisce un elenco di { id, caption } (vuoto se annulli).
function openPdfCropper(notebookId, { sec = null } = {}) {
  return new Promise(resolve => {
    const root = $('#modalRoot');
    let pdf = importDraft.pdf;
    let pageNo = 1;
    let rect = null;
    let task = null;
    let view = pdf ? 'pages' : 'source';
    let thumbObs = null;
    let thumbQueue = [];
    let thumbBusy = false;
    let closed = false;
    const added = [];
    const lib = [
      ...(sec ? pdfsOf(sec.id) : []),
      ...state.pdfs.filter(p => p.notebookId === notebookId && (!sec || p.sectionId !== sec.id)).sort((a, b) => b.updated - a.updated),
      ...state.pdfs.filter(p => p.notebookId !== notebookId).sort((a, b) => b.updated - a.updated)
    ].slice(0, 30);
    root.innerHTML = `
      <div class="overlay full">
        <div class="io-editor cp" role="dialog" aria-modal="true" aria-labelledby="cpTitle">
          <header class="io-head">
            <h2 id="cpTitle">Figura da un PDF</h2>
            <div class="cp-src">
              <label class="file-drop slim"><input type="file" id="cpFile" accept="application/pdf,.pdf">
                <span id="cpFileLabel">${pdf ? `${esc(pdf.name)}: tocca per sceglierne un altro` : 'Scegli un PDF dal dispositivo'}</span></label>
              ${lib.length ? '<button class="btn sm ghost" type="button" data-cp="lib">I tuoi PDF</button>' : ''}
            </div>
            <div class="cp-nav" id="cpNav" hidden>
              <button class="btn sm" data-cp="grid" type="button">‹ Tutte le pagine</button>
              <button class="btn sm" data-cp="prev" type="button" aria-label="Pagina precedente">‹</button>
              <label>Pagina <input class="input page-in" type="number" id="cpPage" min="1" value="1" inputmode="numeric"> di <span id="cpTotal"></span></label>
              <button class="btn sm" data-cp="next" type="button" aria-label="Pagina successiva">›</button>
            </div>
            <p class="hint" id="cpHint"></p>
          </header>
          <div class="io-body" id="cpBody">
            <div id="cpLib"></div>
            <div class="cp-grid" id="cpGrid" hidden></div>
            <div class="io-stage drawing crop" id="cpStage" hidden>
              <canvas id="cpCanvas"></canvas>
              <div class="io-draft" id="cpDraft" hidden></div>
              <div class="crop-rect" id="cpRect" hidden></div>
            </div>
          </div>
          <footer class="io-foot">
            <span class="hint" id="cpMsg"></span>
            <button class="btn ghost" data-cp="cancel" type="button">Annulla</button>
            <button class="btn" data-cp="more" type="button" disabled hidden>Inserisci e continua</button>
            <button class="btn primary" data-cp="ok" type="button" disabled hidden>Inserisci la figura</button>
          </footer>
        </div>
      </div>`;
    const canvas = $('#cpCanvas', root);
    const stage = $('#cpStage', root);
    const grid = $('#cpGrid', root);
    const body = $('#cpBody', root);
    const okBtn = $('[data-cp="ok"]', root);
    const moreBtn = $('[data-cp="more"]', root);
    const msg = $('#cpMsg', root);
    const hint = $('#cpHint', root);

    const libHtml = () => lib.length ? `
      <h3 class="cp-libt">I tuoi PDF</h3>
      <ul class="list cp-lib">${lib.map(p => `<li><button type="button" class="row" data-cplib="${p.id}">
        <span class="row-main"><span class="row-title">${esc(p.name)}</span>
        <span class="row-sub">${p.pages ? `${p.pages} pagine` : ''}${sec && p.sectionId === sec.id ? ' · di questa sezione' : p.notebookId === notebookId ? ' · di questo notebook' : nbById(p.notebookId) ? ` · ${esc(nbById(p.notebookId).name)}` : ''}</span></span></button></li>`).join('')}</ul>` : '<p class="hint">Scegli un PDF dal dispositivo: le slide, un capitolo, una dispensa.</p>';
    const show = v => {
      view = v;
      $('#cpLib', root).hidden = v !== 'source';
      grid.hidden = v !== 'pages';
      stage.hidden = v !== 'crop';
      $('#cpNav', root).hidden = v !== 'crop';
      okBtn.hidden = moreBtn.hidden = v !== 'crop';
      hint.textContent = v === 'source' ? '' : v === 'pages' ? 'Tocca la pagina da cui prendere la figura.' : 'Trascina sulla pagina per scegliere la parte da ritagliare.';
      if (v === 'source') $('#cpLib', root).innerHTML = libHtml();
    };
    // miniature: si disegnano quando entrano in vista, una alla volta
    const drawThumb = async btn => {
      const n = +btn.dataset.pg;
      const cv = $('canvas', btn);
      try {
        const page = await pdf.doc.getPage(n);
        const base = page.getViewport({ scale: 1 });
        const w = Math.max(120, btn.clientWidth || 150) * Math.min(2, window.devicePixelRatio || 1);
        const vp = page.getViewport({ scale: w / base.width });
        cv.width = Math.round(vp.width);
        cv.height = Math.round(vp.height);
        await page.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
        btn.classList.add('ok');
      } catch { btn.classList.add('err'); }
    };
    const pump = async () => {
      if (thumbBusy || closed) return;
      thumbBusy = true;
      while (thumbQueue.length && !closed) {
        const b = thumbQueue.shift();
        if (b.isConnected && !b.classList.contains('ok')) await drawThumb(b);
      }
      thumbBusy = false;
    };
    const buildGrid = () => {
      if (thumbObs) thumbObs.disconnect();
      thumbQueue = [];
      grid.innerHTML = Array.from({ length: pdf.pages }, (_, i) => `
        <button type="button" class="cp-thumb" data-pg="${i + 1}" aria-label="Pagina ${i + 1}">
          <canvas></canvas><span class="cp-pn">${i + 1}</span>
        </button>`).join('');
      thumbObs = new IntersectionObserver(entries => {
        entries.forEach(en => { if (en.isIntersecting) { thumbObs.unobserve(en.target); thumbQueue.push(en.target); } });
        pump();
      }, { root: body, rootMargin: '400px 0px' });
      $$('.cp-thumb', grid).forEach(b => thumbObs.observe(b));
    };
    const render = async () => {
      if (!pdf) return;
      pageNo = Math.min(pdf.pages, Math.max(1, pageNo));
      $('#cpPage', root).value = pageNo;
      rect = null;
      $('#cpRect', root).hidden = true;
      okBtn.disabled = moreBtn.disabled = true;
      try {
        if (task) { task.cancel(); task = null; }
        const page = await pdf.doc.getPage(pageNo);
        const base = page.getViewport({ scale: 1 });
        const cssW = Math.max(280, Math.min(body.clientWidth - 24, 1100) || 360);
        const vp = page.getViewport({ scale: (cssW * (window.devicePixelRatio || 1)) / base.width });
        canvas.width = Math.round(vp.width);
        canvas.height = Math.round(vp.height);
        canvas.style.width = `${cssW}px`;
        task = page.render({ canvasContext: canvas.getContext('2d'), viewport: vp });
        await task.promise;
        task = null;
      } catch (err) {
        if (err && err.name === 'RenderingCancelledException') return;
        msg.textContent = 'Non riesco a mostrare questa pagina.';
      }
    };
    const usePdf = p => {
      if (closed) return; // la finestra è stata chiusa mentre il PDF si apriva
      pdf = p;
      importDraft.pdf = p;
      $('#cpFileLabel', root).textContent = `${p.name}: tocca per sceglierne un altro`;
      $('#cpTotal', root).textContent = p.pages;
      buildGrid();
      show('pages');
      body.scrollTop = 0;
    };
    const openPage = n => { pageNo = n; show('crop'); body.scrollTop = 0; render(); };
    $('#cpFile', root).addEventListener('change', async e => {
      const f = e.target.files[0];
      if (!f) return;
      $('#cpFileLabel', root).textContent = 'Apro il PDF…';
      try { usePdf(await openPdf(f)); }
      catch (err) { $('#cpFileLabel', root).textContent = 'Scegli un PDF dal dispositivo'; toast(err.message, 'err'); }
    });
    // v3.90: l’ascolto sta sulla finestra, non sul contenitore che resta: prima, a ogni apertura
    // se ne aggiungeva uno nuovo e quelli vecchi continuavano a rispondere ai clic
    root.firstElementChild.addEventListener('click', async e => {
      if (closed) return;
      const lb = e.target.closest('[data-cplib]');
      if (lb) {
        const meta = pdfById(lb.dataset.cplib);
        const rec = meta && await DB.run('pdfblobs', 'readonly', tx => tx.objectStore('pdfblobs').get(meta.id));
        if (!rec || !rec.blob) { toast('Questo PDF non è ancora su questo dispositivo: aprilo una volta dalla libreria PDF per scaricarlo', 'err'); return; }
        msg.textContent = 'Apro il PDF…';
        try { usePdf(await openPdf(new File([rec.blob], `${meta.name}.pdf`, { type: 'application/pdf' }))); }
        catch (err) { toast(err.message, 'err'); }
        msg.textContent = '';
        return;
      }
      const th = e.target.closest('.cp-thumb');
      if (th) { openPage(+th.dataset.pg); return; }
    });
    $('[data-cp="grid"]', root).onclick = () => {
      show('pages');
      requestAnimationFrame(() => $(`.cp-thumb[data-pg="${pageNo}"]`, grid)?.scrollIntoView({ block: 'center' }));
    };
    $('[data-cp="prev"]', root).onclick = () => { pageNo--; render(); };
    $('[data-cp="next"]', root).onclick = () => { pageNo++; render(); };
    $('#cpPage', root).addEventListener('change', e => { pageNo = parseInt(e.target.value, 10) || 1; render(); });
    rectDrawing(stage, {
      canDraw: () => !!pdf && view === 'crop',
      onDraft: b => { const d = $('#cpDraft', root); d.hidden = !b; if (b) d.setAttribute('style', posStyle(b)); },
      onDone: b => { rect = b; const r = $('#cpRect', root); r.hidden = false; r.setAttribute('style', posStyle(b)); okBtn.disabled = moreBtn.disabled = false; }
    });
    const close = () => {
      closed = true;
      if (task) task.cancel();
      if (thumbObs) thumbObs.disconnect();
      root.innerHTML = '';
      document.removeEventListener('keydown', onKey, true);
      resolve(added);
    };
    const onKey = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    document.addEventListener('keydown', onKey, true);
    $('[data-cp="cancel"]', root).onclick = close;
    const libBtn = $('[data-cp="lib"]', root);
    if (libBtn) libBtn.onclick = () => { show('source'); body.scrollTop = 0; };
    const cut = async () => {
      if (!pdf || !rect) return false;
      okBtn.disabled = moreBtn.disabled = true;
      msg.textContent = 'Ritaglio…';
      try {
        const page = await pdf.doc.getPage(pageNo);
        const base = page.getViewport({ scale: 1 });
        const scale = Math.min(4, Math.max(1.5, 1600 / Math.max(1, rect.w * base.width)));
        const vp = page.getViewport({ scale });
        const full = document.createElement('canvas');
        full.width = Math.round(vp.width);
        full.height = Math.round(vp.height);
        const fctx = full.getContext('2d');
        fctx.fillStyle = '#ffffff';
        fctx.fillRect(0, 0, full.width, full.height);
        await page.render({ canvasContext: fctx, viewport: vp }).promise;
        const sx = Math.round(rect.x * full.width), sy = Math.round(rect.y * full.height);
        const sw = Math.max(1, Math.round(rect.w * full.width)), sh = Math.max(1, Math.round(rect.h * full.height));
        const out = document.createElement('canvas');
        const k = Math.min(1, 1600 / Math.max(sw, sh));
        out.width = Math.round(sw * k);
        out.height = Math.round(sh * k);
        out.getContext('2d').drawImage(full, sx, sy, sw, sh, 0, 0, out.width, out.height);
        const im = await saveImage(await canvasToImage(out, 0.9), notebookId);
        added.push({ id: im.id, caption: `${pdf.base}, pagina ${pageNo}` });
        msg.textContent = '';
        return true;
      } catch (err) {
        msg.textContent = '';
        okBtn.disabled = moreBtn.disabled = false;
        toast('Ritaglio non riuscito: ' + err.message, 'err');
        return false;
      }
    };
    okBtn.onclick = async () => { if (await cut()) { toast(added.length > 1 ? `${added.length} figure aggiunte` : 'Figura aggiunta'); close(); } };
    moreBtn.onclick = async () => {
      if (!(await cut())) return;
      rect = null;
      $('#cpRect', root).hidden = true;
      msg.textContent = `${added.length} ${added.length === 1 ? 'figura pronta' : 'figure pronte'}: ritagliane un’altra o scegli un’altra pagina`;
      show('pages');
      requestAnimationFrame(() => $(`.cp-thumb[data-pg="${pageNo}"]`, grid)?.scrollIntoView({ block: 'center' }));
    };
    if (pdf) { $('#cpTotal', root).textContent = pdf.pages; buildGrid(); show('pages'); }
    else show('source');
  });
}

/* ---------------------------------------------------------------------
   Ricerca in tutti i notebook
   --------------------------------------------------------------------- */
function searchSnippet(text, q, len = 65) {
  const t = plainText(text, 1e9);
  return foldSnippet(t, q, len);
}
function searchResultsHtml(q, filter = 'all', nbId = '') {
  if (q.startsWith('#')) {
    const t = normTag(q);
    const tags = allTags().filter(([x]) => !t || x.includes(t));
    return tags.length
      ? `<h2 class="sub">Tag</h2><div class="tag-cloud big">${tags.map(([x, n]) => `<a class="tag" href="#/tag/${encodeURIComponent(x)}">#${esc(x)} <small>${n}</small></a>`).join('')}</div>`
      : '<p class="hint">Nessun tag trovato.</p>';
  }
  const wantSec = filter === 'all' || filter === 'sources' || filter === 'sec';
  const wantCard = filter === 'all' || filter === 'card';
  const secs = wantSec ? liveSecs().filter(s => (!nbId || s.notebookId === nbId) && matchTokens(`${s.title}\n${groupPathText(s)}\n${stripMarks(stripCloze(s.md || ''))}\n${htmlsOf(s).map(h => h.name).join('\n')}`, q)).slice(0, 80) : [];
  const cards = wantCard ? state.cards.filter(c => (!nbId || c.notebookId === nbId) && matchTokens(`${c.front || ''}\n${c.back || ''}\n${c.note || ''}`, q)).slice(0, 60) : [];
  if (!secs.length && !cards.length) return '';
  return `
    ${secs.length ? `<h2 class="sub">Sezioni <span class="muted-inline">(${secs.length})</span></h2><ul class="list">${secs.map(s => {
      const where = [nbById(s.notebookId)?.name, groupPathText(s)].filter(Boolean).join(' › ');
      return `<li class="sr-row-item"><a class="row" href="#/sec/${s.id}/read"><span class="row-main">
        <span class="row-title">${foldSnippet(s.title, q, 60)}</span>
        <span class="row-sub">${where ? `<b>${esc(where)}</b> · ` : ''}${searchSnippet(s.md, q)}</span>
      </span></a>${EMBED ? '' : `<button type="button" class="btn sm ghost sr-split" data-split-open="sec:${s.id}" title="Apri di fianco in Affianca" aria-label="Affianca ${esc(s.title)}">⇆</button>`}</li>`;
    }).join('')}</ul>` : ''}
    ${cards.length ? `<h2 class="sub">Flashcard <span class="muted-inline">(${cards.length})</span></h2><ul class="list">${cards.map(c => `
      <li><a class="row" href="#/card/${c.id}"><span class="row-main">
        <span class="row-title">${c.type === 'occlusion' ? 'Image occlusion' : searchSnippet(c.front, q)}</span>
        <span class="row-sub spoiler">${searchSnippet(c.back, q) || '&nbsp;'}</span>
      </span></a></li>`).join('')}</ul>` : ''}`;
}

/* =====================================================================
   v3.6: pagina Altro, link a icone, calendario e statistiche, tag,
   collegamenti tra pagine, glossario, note cliniche, immagini
   ===================================================================== */

const ICONS = {
  recenti: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/></svg>',
  misto: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/></svg>',
  scioltezza: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3M8 21h8"/></svg>',
  suoni: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="14" width="4" height="6" rx="1.5"/><rect x="17" y="14" width="4" height="6" rx="1.5"/></svg>',
  pausa: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5z"/><path d="M16 10h1.5a2.5 2.5 0 0 1 0 5H16"/><path d="M9 3c-.8 1 .8 2 0 3M12.5 3c-.8 1 .8 2 0 3"/></svg>',
  sblocca: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 2 4 14h7l-1 8 9-12h-7z"/></svg>',
  doppioni: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="11" height="13" rx="2"/><path d="M8 8h3M8 11h3"/><circle cx="16.5" cy="15.5" r="3.5"/><path d="m19 18 2.5 2.5"/></svg>',
  graph: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="7" r="2.5"/><circle cx="12" cy="18" r="2.5"/><path d="M8.3 7.1l7.4-.2M7.3 8.2l3.6 7.6M16.8 9.2l-3.6 6.6"/></svg>',
  ask: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z"/><path d="M10 9.5a2 2 0 1 1 2.8 1.8c-.5.3-.8.7-.8 1.2M12 14.5v.01"/></svg>',
  inbox: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 2 4 14h7l-1 8 9-12h-7z"/></svg>',
  focus: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r=".8"/></svg>',
  cinque: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 1.5M10 2h4"/></svg>',
  ascolta: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="14" width="4" height="6" rx="1.5"/><rect x="17" y="14" width="4" height="6" rx="1.5"/></svg>',
  formato: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 10h10M4 14h16M4 18h10"/><path d="m17 10 2 2 3-4"/></svg>',
  scores: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
  micro: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="5"/><path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M18.4 5.6l-2.8 2.8M8.4 15.6l-2.8 2.8"/></svg>',
  atlas: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12h4l2-6 3 12 3-9 2 3h6"/></svg>',
  fs: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
  papers: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 12h7M9 15h7M9 18h4"/></svg>',
  raccolta: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12v18l-6-4.5L6 21z"/><path d="M9.5 8h5"/></svg>',
  viva: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v10H9l-5 4z"/><path d="M9 9h6M9 12h4"/></svg>',
  pharma: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="9" width="18" height="7" rx="3.5" transform="rotate(-35 12 12.5)"/><path d="M9.2 7.4l5.6 8"/></svg>',
  anat: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="4.5" r="2.5"/><path d="M12 7v7M8 10h8M12 14l-3 7M12 14l3 7"/></svg>',
  diary: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="3" width="16" height="18" rx="2.5"/><path d="M8 3v18M11 8h6M11 12h6M11 16h4"/></svg>',
  examq: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="3" width="16" height="18" rx="2.5"/><path d="M9.5 9a2.5 2.5 0 1 1 3.4 2.3c-.6.3-.9.8-.9 1.4V13M12 16.5v.2"/></svg>',
  split: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M12 4v16"/><path d="m6.5 10.5 2 1.5-2 1.5M17.5 10.5l-2 1.5 2 1.5"/></svg>',
  resume: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/><path d="M12 8v4l3 2"/></svg>',
  pad: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l4-1 11-11-3-3L5 16z"/><path d="M14 6l3 3"/><path d="M13 20h7"/></svg>',
  semei: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V11M11 10V4.5a1.5 1.5 0 0 1 3 0V11M14 10.5V6a1.5 1.5 0 0 1 3 0v7.5a6.5 6.5 0 0 1-6.5 6.5h-.6a6 6 0 0 1-4.9-2.6l-2.7-3.9a1.5 1.5 0 0 1 2.4-1.8L8 15"/></svg>',
  lab: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3h6M10 3v6.5L4.8 18.3A1.8 1.8 0 0 0 6.4 21h11.2a1.8 1.8 0 0 0 1.6-2.7L14 9.5V3"/><path d="M7.2 15h9.6"/></svg>',
  cases: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="3" width="16" height="18" rx="2.5"/><path d="M9 3v3h6V3"/><path d="M12 10v6M9 13h6"/></svg>',
  incomplete: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 2.5 20h19z"/><path d="M12 10v4.5M12 17.3v.2"/></svg>',
  studyhub: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M14 4v16"/><path d="m16.2 12 1.3 1.3 2-2.6"/></svg>',
  calendar: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="5" width="16" height="15" rx="2.5"/><path d="M4 10h16M9 3v4M15 3v4"/></svg>',
  clinic: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3v6a4 4 0 0 0 8 0V3"/><path d="M10 13v2a5 5 0 0 0 10 0v-2"/><circle cx="20" cy="11" r="2"/></svg>',
  glossary: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M9 9h6M9 13h4"/></svg>',
  tag: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12V4h8l9 9-8 8z"/><circle cx="7.5" cy="8.5" r="1.5"/></svg>',
  links: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1"/><path d="M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1"/></svg>',
  guide: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M9.6 9.3a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .8-1 1.5v.4"/><path d="M12 16.8v.2"/></svg>',
  settings: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></svg>',
  quiz: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/></svg>',
  search: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
  conn: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M3 12h6M6 9l3 3-3 3M15 12h6M18 9l3 3-3 3"/></svg>'
};
const hueOf = str => { let h = 0; for (const ch of String(str)) h = (h * 31 + ch.codePointAt(0)) % 360; return h; };
const foldAccents = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const matchTokens = (hay, q) => {
  const f = foldAccents(String(q || '').trim());
  if (!f) return true;
  const h = foldAccents(hay);
  return f.split(/\s+/).every(t => h.includes(t));
};
const fmtMin = sec => {
  const m = Math.round((sec || 0) / 60);
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`;
};

// Finestra generica: restituisce l’elemento e la funzione per chiuderla
function openSheet(inner, { label = '', onClose = () => {} } = {}) {
  const root = $('#modalRoot');
  const prevFocus = document.activeElement;
  root.innerHTML = `<div class="overlay"><div class="modal sheet" role="dialog" aria-modal="true" aria-label="${esc(label)}">${inner}</div></div>`;
  const el = $('.modal', root);
  let closed = false;
  const onKey = e => { if (e.key === 'Escape' && e.keyCode !== 8 && e.code !== 'Backspace' && el.isConnected) { e.stopPropagation(); close(null); } };
  const close = v => {
    if (closed) return;
    closed = true;
    if (el.isConnected) root.innerHTML = '';
    document.removeEventListener('keydown', onKey, true);
    if (prevFocus && prevFocus.isConnected && prevFocus.focus) prevFocus.focus({ preventScroll: true });
    onClose(v);
  };
  document.addEventListener('keydown', onKey, true);
  $('.overlay', root).addEventListener('click', e => { if (e.target.classList.contains('overlay')) close(null); });
  return { el, close };
}

/* ---------- Statistiche e tempo di studio (solo su questo dispositivo) ---------- */
const Stats = {
  KEY: 'nb-stats',
  data: null,
  load() {
    if (this.data) return this.data;
    try { this.data = JSON.parse(localStorage.getItem(this.KEY) || '{}'); } catch { this.data = {}; }
    if (!this.data.d || typeof this.data.d !== 'object') this.data.d = {};
    return this.data;
  },
  save() { try { localStorage.setItem(this.KEY, JSON.stringify(this.data)); } catch { /* spazio pieno */ } },
  day(d = todayStr()) {
    const all = this.load().d;
    if (!all[d]) all[d] = { t: 0, r: 0, nb: {} };
    return all[d];
  },
  addTime(sec, nbId) {
    pushStatsSoon();
    const x = this.day();
    x.t += sec;
    if (nbId) x.nb[nbId] = (x.nb[nbId] || 0) + sec;
    const keys = Object.keys(this.data.d);
    if (keys.length > 420) keys.sort().slice(0, keys.length - 400).forEach(k => delete this.data.d[k]);
    this.save();
  },
  addReview() { this.day().r += 1; this.save(); pushStatsSoon(); },
  // v5.11: riletture, ascolti, mezzi ripassi e flashcard sfogliate: non sono ripassi, ma la giornata conta
  addLite(n = 1) { const x = this.day(); x.rl = Math.max(0, (x.rl || 0) + n); this.save(); pushStatsSoon(); },
  // v4.72: una giornata no (o i giorni saltati, se lo dici tu) non interrompe la serie
  markGentle(d = todayStr()) { this.day(d).g = 1; this.save(); pushStatsSoon(5000); }
};
// un giorno “conta” per la serie se hai studiato, valutato qualcosa o era una giornata no
const dayCounts = s => !!(s && (s.t || s.r || s.g || s.rl));
// Conta il tempo passato su sezioni (tranne Modifica) e flashcard, solo se stai usando l’app
const Tracker = {
  last: Date.now(),
  start() {
    const mark = () => { this.last = Date.now(); };
    ['pointerdown', 'keydown', 'scroll', 'wheel'].forEach(ev => window.addEventListener(ev, mark, { passive: true, capture: true }));
    setInterval(() => this.tick(), 15000);
  },
  context() {
    const [p0, p1, p2] = decodeURIComponent(location.hash.replace(/^#\/?/, '')).split('/');
    if (p0 === 'sec' && p2 !== 'edit') return secById(p1)?.notebookId || '';
    if (p0 === 'pdf') return pdfById(p1)?.notebookId || '';
    if (p0 === 'ascolta' || p0 === 'sfoglia') return p1 && p1 !== 'all' && !p1.startsWith('tag-') && !p1.startsWith('sec-') ? p1 : '';
    if (p0 === 'study') {
      if (!p1 || p1 === 'all' || p1.startsWith('tag-')) return '';
      if (p1.startsWith('sec-')) return secById(p1.slice(4))?.notebookId || '';
      return p1;
    }
    return null;
  },
  tick() {
    if (document.visibilityState !== 'visible' || Date.now() - this.last > 120000) return;
    const nb = this.context();
    if (nb !== null) Stats.addTime(15, nb);
  }
};

/* ---------- Tag ---------- */
const normTag = t => String(t || '').trim().replace(/^#+/, '').replace(/[\/\\]/g, '-').replace(/\s+/g, ' ').toLowerCase().slice(0, 40);
const parseTags = s => [...new Set(String(s || '').split(/[,;\n]/).map(normTag).filter(Boolean))];
const tagsOf = x => (x && Array.isArray(x.tags) ? x.tags : []);
function allTags() {
  const n = new Map();
  [...liveSecs(), ...state.cards, ...state.links.filter(l => l.kind === 'clip')].forEach(x => tagsOf(x).forEach(t => n.set(t, (n.get(t) || 0) + 1)));
  return [...n.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}
function tagChips(tags, { link = true } = {}) {
  if (!tags.length) return '';
  return `<span class="tags">${tags.map(t => link
    ? `<a class="tag" href="#/tag/${encodeURIComponent(t)}">#${esc(t)}</a>`
    : `<span class="tag">#${esc(t)}</span>`).join('')}</span>`;
}
function tagFieldHtml(id, tags) {
  const known = allTags().map(([t]) => t).filter(t => !tags.includes(t)).slice(0, 14);
  return `
    <label class="field tag-field"><span>Tag, separati da virgole</span>
      <input class="input" id="${id}" value="${esc(tags.join(', '))}" placeholder="Es. alta resa, da rivedere" autocomplete="off" autocapitalize="off"></label>
    ${known.length ? `<div class="tag-suggest" data-for="${id}"><span class="hint">Già usati:</span>${known.map(t => `<button type="button" class="tag" data-addtag="${esc(t)}">#${esc(t)}</button>`).join('')}</div>` : ''}`;
}
function bindTagField(root, id) {
  const inp = root.querySelector('#' + id);
  $$(`[data-for="${id}"] [data-addtag]`, root).forEach(b => b.addEventListener('click', () => {
    const cur = parseTags(inp.value);
    if (!cur.includes(b.dataset.addtag)) cur.push(b.dataset.addtag);
    inp.value = cur.join(', ');
    b.remove();
  }));
}
/* ---------- v4.61: tag proposti dall’AI ----------
   L’AI legge titolo, cartella e appunti (di una o più sezioni) e propone dei tag,
   preferendo quelli che usi già. Tu scegli quali tenere: niente si salva da solo. */
async function aiSuggestTags(secs, { md = null, title = null, signal } = {}) {
  const list = Array.isArray(secs) ? secs : [secs];
  const known = allTags().map(([t]) => t).slice(0, 150);
  const have = [...new Set(list.flatMap(tagsOf))];
  const per = Math.max(1200, Math.floor(12000 / list.length));
  const body = list.map((s, i) => {
    const t = i === 0 && title !== null ? title : s.title;
    const text = aiText(i === 0 && md !== null ? md : (s.md || '')).trim();
    const nb = nbById(s.notebookId);
    return `### SEZIONE: ${t}\nNotebook: ${nb ? nb.name : ''}${groupPathText(s) ? ` › ${groupPathText(s)}` : ''}\n${text ? text.slice(0, per) : '(senza appunti: usa titolo e cartella)'}`;
  }).join('\n\n');
  const r = await AI.generate({
    system: promptFor('tags'),
    text: `${list.length > 1 ? `Sono ${list.length} sezioni: proponi tag adatti a TUTTE (comuni a tutte).\n\n` : ''}TAG GIÀ USATI: ${known.length ? known.join(', ') : 'nessuno'}\nTAG CHE ${list.length > 1 ? 'HANNO GIÀ' : 'HA GIÀ'}: ${have.length ? have.join(', ') : 'nessuno'}\n\n${body}`,
    maxTokens: 1500, json: true, signal, timeoutMs: 60000
  });
  const m = String(r.text || '').match(/\{[\s\S]*\}|\[[\s\S]*\]/);
  if (!m) throw new Error('L’AI non ha restituito tag leggibili: riprova.');
  let j;
  try { j = JSON.parse(m[0]); } catch { throw new Error('L’AI non ha restituito tag leggibili: riprova.'); }
  const arr = Array.isArray(j) ? j : (j.tags || j.tag || []);
  const out = [];
  const seen = new Set(have);
  arr.forEach(x => {
    const raw = typeof x === 'string' ? x : (x && (x.tag || x.t || x.nome)) || '';
    const t = normTag(raw);
    if (!t || seen.has(t)) return;
    seen.add(t);
    out.push({ t, why: typeof x === 'object' && x ? String(x.perche || x.why || '').trim().slice(0, 80) : '', known: known.includes(t) });
  });
  if (!out.length) throw new Error(have.length ? 'L’AI non ha trovato tag nuovi da aggiungere a quelli che ci sono già.' : 'L’AI non ha proposto tag: riprova.');
  return out.slice(0, 10);
}
// pulsante “✨ Proponi tag” vicino a un campo dei tag: le proposte compaiono come chip da scegliere
function aiTagSuggestHtml(id) {
  if (!AI.ready()) return '';
  return `<div class="ai-tag-box" data-aitag="${id}">
    <button type="button" class="btn sm" data-aitag-go>✨ Proponi tag con ${AI.name()}</button>
    <div class="ai-tag-out" hidden></div>
  </div>`;
}
function bindAiTagSuggest(root, id, getSecs, getCtx = () => ({})) {
  const host = root.querySelector(`[data-aitag="${id}"]`);
  const inp = root.querySelector('#' + id);
  if (!host || !inp) return;
  const btn = $('[data-aitag-go]', host), out = $('.ai-tag-out', host);
  let ctl = null;
  const label = btn.textContent;
  btn.addEventListener('click', async () => {
    if (ctl) { ctl.abort(); return; }
    ctl = new AbortController();
    btn.textContent = 'Penso ai tag… (tocca per annullare)';
    out.hidden = false;
    out.innerHTML = '<p class="hint">L’AI legge gli appunti e i tag che usi già…</p>';
    try {
      const sug = await aiSuggestTags(getSecs(), { ...getCtx(), signal: ctl.signal });
      if (!host.isConnected) return;
      const cur = new Set(parseTags(inp.value));
      out.innerHTML = `<p class="hint">Tocca i tag da aggiungere (★ = lo usi già in altre sezioni):</p>
        <div class="ai-tag-chips">${sug.map(x => `<button type="button" class="tag ai-tag${cur.has(x.t) ? ' on' : ''}" data-aitag-t="${esc(x.t)}" aria-pressed="${cur.has(x.t)}" title="${esc(x.why)}">${x.known ? '★ ' : ''}#${esc(x.t)}${x.why ? `<small>${esc(x.why)}</small>` : ''}</button>`).join('')}</div>
        <div class="inline"><button type="button" class="btn sm ghost" data-aitag-all>Aggiungi tutti</button></div>`;
    } catch (err) {
      if (err.name !== 'AbortError' && host.isConnected) out.innerHTML = `<p class="hint warn-hint">${esc(err.message || 'Non riuscito: riprova tra poco.')}</p>`;
      else out.hidden = true;
    }
    ctl = null;
    if (btn.isConnected) btn.textContent = label;
  });
  const sync = () => {
    const cur = new Set(parseTags(inp.value));
    $$('[data-aitag-t]', out).forEach(b => { const onIt = cur.has(b.dataset.aitagT); b.classList.toggle('on', onIt); b.setAttribute('aria-pressed', String(onIt)); });
  };
  out.addEventListener('click', e => {
    const all = e.target.closest('[data-aitag-all]');
    const b = e.target.closest('[data-aitag-t]');
    if (!all && !b) return;
    let cur = parseTags(inp.value);
    if (all) $$('[data-aitag-t]', out).forEach(x => { if (!cur.includes(x.dataset.aitagT)) cur.push(x.dataset.aitagT); });
    else if (cur.includes(b.dataset.aitagT)) cur = cur.filter(t => t !== b.dataset.aitagT);
    else cur.push(b.dataset.aitagT);
    inp.value = cur.join(', ');
    inp.dispatchEvent(new Event('input', { bubbles: true }));
    inp.dispatchEvent(new Event('change', { bubbles: true }));
    sync();
  });
  inp.addEventListener('input', sync);
}
// v4.61: i tag di una sezione, dalla sua pagina (senza passare da Modifica)
function secTagsSheet(sec) {
  return new Promise(resolve => {
    const sh = openSheet(`
      <h2>Tag della sezione</h2>
      <p class="sheet-sub">${esc(sec.title)}</p>
      ${tagFieldHtml('stTags', tagsOf(sec))}
      ${aiTagSuggestHtml('stTags')}
      <div class="modal-actions">
        <button class="btn ghost" type="button" data-stt="no">Annulla</button>
        <button class="btn primary" type="button" data-stt="ok">Salva</button>
      </div>`, { label: 'Tag della sezione', onClose: v => resolve(!!v) });
    bindTagField(sh.el, 'stTags');
    bindAiTagSuggest(sh.el, 'stTags', () => [sec]);
    sh.el.addEventListener('click', async e => {
      const b = e.target.closest('[data-stt]');
      if (!b) return;
      if (b.dataset.stt === 'no') { sh.close(false); return; }
      sec.tags = parseTags($('#stTags', sh.el).value);
      await saveSection(sec);
      toast(sec.tags.length ? `Tag salvati: ${sec.tags.map(t => `#${t}`).join(' ')}` : 'Tag tolti');
      sh.close(true);
    });
  });
}
function viewTag(name) {
  const t = normTag(name || '');
  if (!t) {
    const tags = allTags();
    setView(`
      <header class="page-head"><div><h1>Tag</h1><p class="lede">${tags.length ? 'Tocca un tag per vedere appunti e flashcard che lo usano.' : 'Aggiungi tag alle sezioni (in Modifica) e alle flashcard: qui li ritrovi tutti.'}</p></div></header>
      ${tags.length ? `<div class="tag-cloud big">${tags.map(([x, n]) => `<a class="tag" href="#/tag/${encodeURIComponent(x)}">#${esc(x)} <small>${n}</small></a>`).join('')}</div>` : ''}`);
    return;
  }
  const secs = liveSecs().filter(s => tagsOf(s).includes(t)).sort((a, b) => a.title.localeCompare(b.title));
  const cards = state.cards.filter(c => tagsOf(c).includes(t));
  const clipsT = state.links.filter(l => l.kind === 'clip' && tagsOf(l).includes(t));
  const toStudy = cardCounts(cards.filter(c => !c.suspended));
  setView(`
    <a class="back" href="#/tag">Tutti i tag</a>
    <header class="page-head">
      <div><h1>#${esc(t)}</h1><p class="lede">${secs.length} ${secs.length === 1 ? 'sezione' : 'sezioni'}, ${cards.length} flashcard${clipsT.length ? `, ${clipsT.length} nella Raccolta` : ''}</p></div>
      <div class="actions">${studyBtns(`tag-${encodeURIComponent(t)}`, toStudy)}</div>
    </header>
    ${secs.length ? `<h2 class="sub">Sezioni</h2><ul class="list">${secs.map(s => sectionRow(s, { showNb: true })).join('')}</ul>` : ''}
    ${cards.length ? `<h2 class="sub">Flashcard</h2><ul class="list">${cards.slice(0, 300).map(cardRow).join('')}</ul>` : ''}
    ${clipsT.length ? `<h2 class="sub">Dalla Raccolta</h2>${clipGrid(clipsT)}` : ''}
    ${!secs.length && !cards.length && !clipsT.length ? '<div class="empty"><p>Nessun elemento usa più questo tag.</p></div>' : ''}`);
}

/* ---------- Collegamenti tra pagine: [[Titolo]] o [[Titolo|testo]] ---------- */
const XREF_RE = /\[\[([^\[\]\n|]+?)(?:\|([^\[\]\n]+?))?\]\]/g;
const secByTitle = t => { const k = String(t || '').trim().toLowerCase(); return k ? liveSecs().find(s => s.title.trim().toLowerCase() === k) : null; };
// v5.04: [[Titolo#Paragrafo|testo]] porta a un paragrafo preciso della sezione
function xrefTarget(t) {
  const raw = String(t || '').trim();
  let s = secByTitle(raw);
  if (s) return { s, title: raw, h: '' };
  const i = raw.lastIndexOf('#');
  if (i > 0) {
    const tt = raw.slice(0, i).trim();
    s = secByTitle(tt);
    if (s) return { s, title: tt, h: raw.slice(i + 1).trim() };
    return { s: null, title: tt, h: raw.slice(i + 1).trim() };
  }
  return { s: null, title: raw, h: '' };
}
const xrefTitleIs = (t, k) => { const x = String(t || '').trim().toLowerCase(); return x === k || x.startsWith(`${k}#`); };
function renderXrefs(src) {
  return src.replace(XREF_RE, (m, t, label) => {
    const { s, h } = xrefTarget(t);
    const txt = esc((label || (h ? `${t.slice(0, t.lastIndexOf('#')).trim()} › ${h}` : t)).trim());
    return s ? `<a class="xref" href="#/sec/${s.id}"${h ? ` data-h="${esc(h)}" title="${esc(`${s.title} › ${h}`)}"` : ` title="${esc(s.title)}"`}>${txt}</a>` : `<span class="xref missing" title="Nessuna sezione con questo titolo">${txt}</span>`;
  });
}
const xrefPlain = s => String(s || '').replace(XREF_RE, (m, t, label) => (label || t.replace(/#.*$/, '')).trim());
const lowerMemo = new WeakMap();
const lowerMd = s => { const c = lowerMemo.get(s); if (c && c.md === s.md) return c.l; const l = (s.md || '').toLowerCase(); lowerMemo.set(s, { md: s.md, l }); return l; };
function backlinksOf(sec) {
  const k = sec.title.trim().toLowerCase();
  if (!k) return [];
  return liveSecs().filter(s => s.id !== sec.id && (s.md || '').includes('[[') && lowerMd(s).includes('[[' + k)
    && [...s.md.matchAll(XREF_RE)].some(m => xrefTitleIs(m[1], k)));
}
async function renameXrefs(oldTitle, newTitle, skipId) {
  const k = oldTitle.trim().toLowerCase();
  if (!k || k === newTitle.trim().toLowerCase()) return 0;
  let n = 0;
  for (const s of state.sections) {
    if (s.id === skipId || !(s.md || '').toLowerCase().includes('[[' + k)) continue;
    const md = s.md.replace(XREF_RE, (m, t, label) => (xrefTitleIs(t, k) ? `[[${newTitle}${t.trim().slice(k.length)}${label ? `|${label}` : ''}]]` : m));
    if (md !== s.md) { s.md = md; await saveSection(s); n++; }
  }
  return n;
}
function sectionPickerSheet(title = 'Collega una pagina', exceptId = null) {
  return new Promise(resolve => {
    const all = liveSecs().filter(s => s.id !== exceptId).sort((a, b) => a.title.localeCompare(b.title));
    const where = s => [nbById(s.notebookId)?.name, groupPathText(s)].filter(Boolean).join(' › ');
    const sh = openSheet(`
      <h2>${esc(title)}</h2>
      <input type="search" class="input search" id="spQ" placeholder="Cerca una sezione" aria-label="Cerca una sezione">
      <ul class="list pick-list" id="spList"></ul>
      <div class="modal-actions"><button class="btn ghost" type="button" data-sp="no">Annulla</button></div>`, { label: title, onClose: resolve });
    const list = $('#spList', sh.el);
    const draw = q => {
      const hits = all.filter(s => matchTokens(`${s.title} ${where(s)}`, q)).slice(0, 80);
      list.innerHTML = hits.map(s => `<li><button type="button" class="row" data-pick="${s.id}"><span class="row-main"><span class="row-title">${esc(s.title)}</span><span class="row-sub">${esc(where(s))}</span></span></button></li>`).join('')
        || '<li class="row muted">Nessuna sezione trovata.</li>';
    };
    draw('');
    $('#spQ', sh.el).addEventListener('input', e => draw(e.target.value));
    list.addEventListener('click', e => { const b = e.target.closest('[data-pick]'); if (b) sh.close(secById(b.dataset.pick)); });
    $('[data-sp="no"]', sh.el).onclick = () => sh.close(null);
    setTimeout(() => $('#spQ', sh.el)?.focus(), 40);
  });
}

/* =====================================================================
   v3.8: PDF sincronizzati su Drive (a pezzi, tramite lo script) e
   prompt dell’AI modificabili nelle Impostazioni
   ===================================================================== */
const PDF_CHUNK = 3 * 1024 * 1024;
const localPdfIds = new Set();      // PDF il cui file è su questo dispositivo
async function loadLocalPdfIds() {
  try {
    const keys = await DB.run('pdfblobs', 'readonly', tx => tx.objectStore('pdfblobs').getAllKeys());
    (keys || []).forEach(k => localPdfIds.add(k));
  } catch { /* archivio non disponibile */ }
}
// i file dei PDF eliminati su un altro dispositivo
async function prunePdfBlobs() {
  const gone = [...localPdfIds].filter(id => !pdfById(id));
  if (!gone.length) return;
  await DB.removeMany(gone.map(id => ['pdfblobs', id]));
  gone.forEach(id => localPdfIds.delete(id));
  await dropPdfText(gone);
}
const PdfCloud = {
  busy: false,
  progress: {},
  error: '',
  async uploadPending() {
    if (this.busy || !Sync.configured() || navigator.onLine === false) return;
    this.busy = true;
    try {
      for (const m of [...state.pdfs]) {
        if (m.uploaded || !localPdfIds.has(m.id)) continue;
        await this.upload(m);
      }
      this.error = '';
    } catch (e) {
      this.error = e.message || 'Caricamento del PDF non riuscito';
      Object.keys(this.progress).forEach(id => { delete this.progress[id]; this.paint(id); });
    } finally {
      this.busy = false;
    }
  },
  async upload(meta) {
    const rec = await DB.run('pdfblobs', 'readonly', tx => tx.objectStore('pdfblobs').get(meta.id));
    if (!rec || !rec.blob) return;
    const blob = rec.blob;
    const total = Math.max(1, Math.ceil(blob.size / PDF_CHUNK));
    const secret = S().syncSecret.trim();
    const info = await Sync.post({ secret, action: 'pdf-info', id: meta.id });
    if (info.exists === undefined) throw new Error('Per sincronizzare i PDF aggiorna lo script su Google Apps Script alla versione 2.');
    const have = new Set(info.exists && info.total === total && info.size === blob.size ? info.parts || [] : []);
    for (let i = 0; i < total; i++) {
      if (!pdfById(meta.id)) return; // eliminato nel frattempo
      this.progress[meta.id] = i / total;
      this.paint(meta.id);
      if (have.has(i)) continue;
      const data = await blobToBase64(blob.slice(i * PDF_CHUNK, (i + 1) * PDF_CHUNK));
      await Sync.post({ secret, action: 'pdf-up', id: meta.id, part: i, total, size: blob.size, name: meta.name, notebookId: meta.notebookId, data });
    }
    delete this.progress[meta.id];
    const cur = pdfById(meta.id);
    if (cur) { cur.uploaded = true; await savePdfMeta(cur); }
    this.paint(meta.id);
  },
  async download(meta, onProgress = () => {}) {
    const secret = S().syncSecret.trim();
    const parts = [];
    let total = 1;
    for (let i = 0; i < total; i++) {
      const r = await Sync.post({ secret, action: 'pdf-down', id: meta.id, part: i });
      if (r.total === undefined) throw new Error('Per sincronizzare i PDF aggiorna lo script su Google Apps Script alla versione 2.');
      total = r.total;
      parts.push(base64ToBlob(r.data, 'application/octet-stream'));
      onProgress((i + 1) / total);
    }
    const blob = new Blob(parts, { type: 'application/pdf' });
    await DB.put('pdfblobs', { id: meta.id, blob });
    localPdfIds.add(meta.id);
    setTimeout(() => PdfIndex.run(), 2000);
    return blob;
  },
  paint(id) {
    const el = document.querySelector(`[data-pdf-status="${id}"]`);
    if (el) el.textContent = pdfCloudText(pdfById(id));
  }
};
function pdfCloudText(p) {
  if (!p) return '';
  if (p.id in PdfCloud.progress) return `Caricamento su Drive, ${Math.round(PdfCloud.progress[p.id] * 100)}%`;
  const local = localPdfIds.has(p.id);
  if (!Sync.configured()) return local ? '' : 'Il file è su un altro dispositivo: attiva la sincronizzazione per scaricarlo';
  if (p.uploaded) return local ? 'Anche su Drive' : 'Su Drive: si scarica quando lo apri';
  if (local) return PdfCloud.error ? `Non ancora su Drive: ${PdfCloud.error}` : 'In attesa del caricamento su Drive';
  return 'Il file non è ancora su Drive: aprilo sul dispositivo dove l’hai caricato';
}

/* ---------- Prompt dell’AI ---------- */
const PROMPT_DEFAULTS = {
  format: [
    'Sei un assistente che prepara materiale di studio per studenti di medicina.',
    'Ricevi un estratto (testo o pagine di PDF) e lo trasformi in appunti di studio in Markdown.',
    '',
    'Regole:',
    '- Mantieni TUTTE le informazioni: non riassumere, non omettere valori numerici, dosi, percentuali, criteri, classificazioni ed eccezioni.',
    '- Non aggiungere informazioni che non sono nel testo.',
    '- Usa titoli (##, ###), elenchi puntati annidati e tabelle Markdown.',
    '- Usa una tabella ogni volta che ci sono confronti o voci con le stesse caratteristiche (es. farmaci con meccanismo, indicazioni ed effetti avversi; diagnosi differenziale; classificazioni; stadiazioni).',
    '- Scrivi nella stessa lingua del testo originale.',
    '- Ignora numeri di pagina, intestazioni e piè di pagina ripetuti, didascalie senza contenuto.',
    '- Se ci sono figure o schemi con informazioni utili, descrivine il contenuto in un elenco.'
  ].join('\n'),
  cards: [
    'Sei un tutor per studenti di medicina. Dagli appunti ricevuti crea flashcard per la memorizzazione.',
    'Ogni flashcard ha una domanda breve e precisa e una risposta breve (una parola, un valore, un elenco corto).',
    'Copri i concetti, i valori numerici, le classificazioni e i confronti più importanti. Da 8 a 25 flashcard.',
    'Scrivi nella lingua degli appunti.'
  ].join('\n'),
  questions: [
    'Sei un tutor per studenti di medicina.',
    'Dagli appunti ricevuti genera da 5 a 12 domande per il richiamo attivo, che coprano i concetti più importanti.',
    'Preferisci domande che chiedono di spiegare, confrontare o elencare, non solo definizioni.',
    'Scrivi nella lingua degli appunti.'
  ].join('\n'),
  front: 'Scrivi una sola domanda breve e precisa per una flashcard la cui risposta è il testo indicato. Usa la lingua del testo.',
  eval: [
    'Sei un tutor per studenti di medicina. Confronta il richiamo libero dello studente con gli appunti originali.',
    'Rispondi in italiano, in Markdown, in modo conciso, con questa struttura:',
    '**Punteggio: X/100** (quanto dei contenuti importanti è stato ricordato correttamente)',
    '### Ricordato bene',
    '### Mancante (in ordine di importanza)',
    '### Errori (solo se ci sono affermazioni sbagliate)'
  ].join('\n'),
  tags: [
    'Sei un assistente che organizza gli appunti di una studentessa di medicina.',
    'Proponi da 3 a 8 tag per classificare la sezione che ricevi, utili per ritrovarla e collegarla ad argomenti di altre materie.',
    '- Ogni tag: da 1 a 3 parole, in italiano, minuscolo, senza # (es. nefrologia, glomerulonefriti, sindrome nefrosica, terapia, diagnosi differenziale).',
    '- Copri: la specialità o materia, l’organo o apparato, i concetti chiave trasversali e, se serve, il tipo di contenuto (fisiopatologia, terapia, diagnosi…).',
    '- Se nell’elenco dei TAG GIÀ USATI c’è un tag adatto, usa quello con la stessa grafia invece di inventarne uno simile.',
    '- Non ripetere il nome del notebook o il titolo intero della sezione, e non proporre tag che la sezione ha già.'
  ].join('\n')
};
const PROMPT_INFO = [
  ['format', 'Formattazione degli appunti', 'In Importa e in “Riformatta”. Le regole su cloze, immagini ed evidenziature e il formato della risposta si aggiungono da sole.'],
  ['cards', 'Flashcard dagli appunti', 'Nella scheda Flashcard di una sezione, con “Genera con l’AI”. Il formato D:/R: si aggiunge da solo.'],
  ['questions', 'Domande per il richiamo', 'In Importa e nella scheda Domande. Il formato D:/R: si aggiunge da solo.'],
  ['front', 'Domanda di una flashcard', 'Quando l’AI propone il fronte a partire dalla risposta, anche in Trascina.'],
  ['eval', 'Valutazione della pagina bianca', 'Quando l’AI confronta il tuo richiamo con gli appunti. La riga del punteggio serve per suggerire il voto.'],
  ['tags', 'Tag proposti per le sezioni', 'Con “✨ Proponi tag”, in Modifica (Cartella e tag), nel pulsante # Tag della sezione e nella selezione multipla. Il formato JSON della risposta si aggiunge da solo.']
];
const QA_FORMAT = 'Formato della risposta, senza altro testo prima o dopo:\nD: <domanda>\nR: <risposta>';
const promptsRec = () => state.links.find(l => l.kind === 'prompts');
function promptText(key) {
  const v = promptsRec()?.data?.[key];
  return typeof v === 'string' && v.trim() ? v : PROMPT_DEFAULTS[key];
}
const promptCustom = key => { const v = promptsRec()?.data?.[key]; return typeof v === 'string' && !!v.trim() && v.trim() !== PROMPT_DEFAULTS[key].trim(); };
async function setPrompt(key, value) {
  const rec = promptsRec() || { id: '_prompts', kind: 'prompts', notebookId: '_prompts', data: {}, created: Date.now() };
  rec.data = { ...(rec.data || {}) };
  if (!value.trim() || value.trim() === PROMPT_DEFAULTS[key].trim()) delete rec.data[key];
  else rec.data[key] = value;
  await saveLink(rec);
}
// il prompt completo, come lo riceve l’AI
function promptFor(key, opts = {}) {
  const base = promptText(key).trim();
  if (key === 'format') return formatSystem(opts);
  if (key === 'cards' || key === 'questions') return `${base}\n\n${QA_FORMAT}`;
  if (key === 'front') return `${base}\nRispondi solo con la domanda, senza virgolette.`;
  if (key === 'eval') return /punteggio/i.test(base) ? base : `${base}\n\nInizia la risposta con la riga **Punteggio: X/100**.`;
  if (key === 'tags') return `${base}\n\nRispondi SOLO con JSON valido, senza altro testo: {"tags": [{"tag": "...", "perche": "motivo in 3-8 parole"}]}`;
  return base;
}
function settingsPromptsHtml() {
  return `
    <section class="block" id="aiPrompts">
      <h2>Prompt per l’AI</h2>
      <p class="hint">Le istruzioni che l’app dà all’AI. Cambiale come vuoi: si salvano da sole e valgono su tutti i tuoi dispositivi sincronizzati. Con “Copia” prendi il prompt completo da incollare in Gemini o NotebookLM.</p>
      ${PROMPT_INFO.map(([k, title, desc]) => `
        <details class="prompt-box" data-pk="${k}">
          <summary><span class="prompt-title">${title}</span><span class="pill soft prompt-flag" ${promptCustom(k) ? '' : 'hidden'}>Personalizzato</span></summary>
          <p class="hint">${desc}</p>
          <label class="sr-only" for="pr-${k}">${title}</label>
          <textarea class="input prompt-ta" id="pr-${k}" rows="9" spellcheck="false">${esc(promptText(k))}</textarea>
          <div class="inline prompt-acts">
            <button class="btn sm" type="button" data-pcopy="${k}">Copia il prompt completo</button>
            <button class="btn sm ghost" type="button" data-preset="${k}">Ripristina l’originale</button>
            <span class="hint prompt-saved" aria-live="polite"></span>
          </div>
        </details>`).join('')}
    </section>`;
}
function bindSettingsPrompts(root) {
  const box = $('#aiPrompts', root);
  if (!box) return;
  const timers = {};
  const flag = k => { const f = $(`[data-pk="${k}"] .prompt-flag`, box); if (f) f.hidden = !promptCustom(k); };
  const saved = (k, text) => { const s = $(`[data-pk="${k}"] .prompt-saved`, box); if (s) { s.textContent = text; clearTimeout(timers[k + 's']); timers[k + 's'] = setTimeout(() => { s.textContent = ''; }, 2000); } };
  box.addEventListener('input', e => {
    const ta = e.target.closest('.prompt-ta');
    if (!ta) return;
    const k = ta.closest('[data-pk]').dataset.pk;
    clearTimeout(timers[k]);
    timers[k] = setTimeout(async () => { await setPrompt(k, ta.value); flag(k); saved(k, 'Salvato'); }, 700);
  });
  box.addEventListener('click', async e => {
    const c = e.target.closest('[data-pcopy]');
    if (c) {
      const k = c.dataset.pcopy;
      const ta = $(`#pr-${k}`, box);
      clearTimeout(timers[k]);
      await setPrompt(k, ta.value);
      flag(k);
      const st = S();
      const full = promptFor(k, { cloze: st.aiCloze, questions: st.aiQuestions });
      try { await navigator.clipboard.writeText(full); toast('Prompt copiato'); }
      catch { toast('Copia non riuscita: seleziona il testo e copialo a mano', 'err'); }
      return;
    }
    const r = e.target.closest('[data-preset]');
    if (r) {
      const k = r.dataset.preset;
      const ok = await modal({ title: 'Ripristinare il prompt originale?', text: 'Le tue modifiche a questo prompt si perdono.', confirm: 'Ripristina' });
      if (!ok) return;
      clearTimeout(timers[k]);
      await setPrompt(k, '');
      $(`#pr-${k}`, box).value = PROMPT_DEFAULTS[k];
      flag(k);
      saved(k, 'Ripristinato');
    }
  });
}

/* ---------- Blocchi HTML: ```html … ``` diventa un riquadro isolato ---------- */
function extractHtmlBlocks(md) {
  return md.replace(/^```html[ \t]*\n([\s\S]*?)\n?```[ \t]*$/gim, (m, code) => {
    const b64 = btoa(unescape(encodeURIComponent(code)));
    return `\n<div class="html-embed" data-html="${b64}"></div>\n`;
  });
}
const EMBED_RESIZE = `<script>(function(){function s(){parent.postMessage({nbEmbedH:Math.ceil(document.documentElement.scrollHeight)},'*')}new ResizeObserver(s).observe(document.documentElement);addEventListener('load',s);s();})();<\/script>`;
/* v4.23: compatibilità per mappe e blocchi HTML in iframe srcdoc sandbox:
   - evita che i link #scheda / relativi risolvano sull’URL dell’app (che caricava Notebook dentro l’iframe bloccando IndexedDB)
   - fornisce localStorage/sessionStorage isolati per ogni mappa (così schede, quiz e stato non vanno in SecurityError)
   - protegge history.pushState/replaceState e submit di form vuoti */
/* v5.21: quello che una mappa HTML salva (i risultati di un quiz, le schede aperte…) non resta più
   solo nel browser di questo dispositivo: va in un record sincronizzato (“_hm:” + id della mappa),
   quindi arriva sugli altri dispositivi con Drive ed entra nei backup. I valori che sono JSON si
   tengono come oggetti: se usi la stessa mappa su due dispositivi, le modifiche si uniscono voce per
   voce (nei quiz, domanda per domanda) invece di sovrascriversi. Prima era in localStorage (“nb-hm:”). */
const HmStore = {
  MAX: 600000,           // oltre questa misura lo stato resta solo su questo dispositivo, come prima
  seen: new Map(),       // com’era lo stato quando l’ho dato alla mappa aperta: la base per unire
  pending: new Set(),
  timer: null,
  rid: id => `_hm:${id}`,
  rec(id) { return state.links.find(l => l.id === `_hm:${id}`) || null; },
  // i testi JSON diventano oggetti (si uniscono voce per voce); gli altri restano interi
  pack(data) {
    const out = {};
    Object.keys(data || {}).forEach(k => {
      const v = String(data[k]);
      let j;
      try { j = JSON.parse(v); } catch { j = undefined; }
      out[k] = j !== null && typeof j === 'object' ? { j } : { r: [1, v] };
    });
    return out;
  },
  unpack(kv) {
    const out = {};
    Object.keys(kv || {}).forEach(k => {
      const e = kv[k];
      if (!e || typeof e !== 'object') return;
      if (e.j !== undefined) out[k] = JSON.stringify(e.j);
      else if (Array.isArray(e.r)) out[k] = String(e.r[1] ?? '');
    });
    return out;
  },
  legacy(id) {
    try { const raw = localStorage.getItem(`nb-hm:${id}`); const d = raw ? JSON.parse(raw) : null; return d && typeof d === 'object' ? d : null; } catch { return null; }
  },
  // lo stato da dare alla mappa che si apre
  load(id) {
    const r = this.rec(id);
    const kv = r && r.kv ? r.kv : this.pack(this.legacy(id) || {});
    this.seen.set(id, kv);
    const d = this.unpack(kv);
    return Object.keys(d).length ? d : null;
  },
  // la mappa ha salvato: unisco con quello che nel frattempo è arrivato dagli altri dispositivi
  put(id, data) {
    let json;
    try { json = JSON.stringify(data); } catch { return; }
    if (json.length > this.MAX) {
      if (json.length <= 262144) { try { localStorage.setItem(`nb-hm:${id}`, json); } catch { /* spazio pieno */ } }
      return;
    }
    const mine = this.pack(data);
    const base = this.seen.get(id);
    this.seen.set(id, mine);
    let r = this.rec(id);
    if (!r) {
      r = { id: this.rid(id), kind: 'hmstore', mapId: id, created: Date.now(), kv: mine };
      state.links.push(r);
    } else {
      const out = merge3(base, mine, r.kv || {}, true);
      if (mEq(out, r.kv)) return;
      r.kv = out;
    }
    // subito “modificato”: se intanto arriva una sincronizzazione, si unisce invece di sovrascrivere
    r.updated = Date.now();
    this.pending.add(id);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush(), 300);
  },
  async flush() {
    clearTimeout(this.timer);
    this.timer = null;
    const ids = [...this.pending];
    this.pending.clear();
    for (const id of ids) {
      const r = this.rec(id);
      if (!r) continue;
      try {
        await saveLink(r);
        try { localStorage.removeItem(`nb-hm:${id}`); } catch { /* niente */ }
      } catch { this.pending.add(id); }
    }
  },
  // una volta: lo stato salvato dalle versioni di prima (solo su questo dispositivo) entra nei record
  async migrate() {
    let keys = [];
    try { keys = Object.keys(localStorage).filter(k => k.startsWith('nb-hm:')); } catch { return; }
    if (!keys.length) return;
    const used = new Set(state.sections.flatMap(s => (s.htmls || []).map(h => h && h.id)).filter(Boolean));
    for (const k of keys) {
      const id = k.slice(6);
      if (!used.has(id)) continue;
      if (!this.rec(id)) {
        const d = this.legacy(id);
        if (!d || !Object.keys(d).length) continue;
        let size = 0;
        try { size = JSON.stringify(d).length; } catch { continue; }
        if (size > this.MAX) continue;
        const r = { id: this.rid(id), kind: 'hmstore', mapId: id, created: Date.now(), kv: this.pack(d) };
        try { await saveLink(r); } catch { continue; }
      }
      try { localStorage.removeItem(k); } catch { /* niente */ }
    }
  }
};
document.addEventListener('visibilitychange', () => { if (document.hidden && HmStore.pending.size) HmStore.flush(); });
window.addEventListener('pagehide', () => { if (HmStore.pending.size) HmStore.flush(); });
function htmlSandboxShim(mapId = '') {
  let initJson = 'null';
  if (mapId) {
    try {
      const data = HmStore.load(mapId);
      // dentro <script>: niente “<” letterali (</script>, <!--) e niente separatori di riga Unicode
      if (data) initJson = JSON.stringify(data).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
    } catch { initJson = 'null'; }
  }
  const idLit = JSON.stringify(String(mapId || ''));
  return `<script>(function(){
function mkStore(init,id){
  var d=Object.create(null);
  if(init&&typeof init==='object')Object.keys(init).forEach(function(k){d[k]=String(init[k]);});
  var push=function(){if(!id)return;try{parent.postMessage({nbHmStore:id,data:Object.assign({},d)},'*');}catch(e){}};
  var api={
    getItem:function(k){k=String(k);return Object.prototype.hasOwnProperty.call(d,k)?d[k]:null;},
    setItem:function(k,v){d[String(k)]=String(v);push();},
    removeItem:function(k){delete d[String(k)];push();},
    clear:function(){Object.keys(d).forEach(function(k){delete d[k];});push();},
    key:function(i){var ks=Object.keys(d);return i>=0&&i<ks.length?ks[i]:null;}
  };
  if(typeof Proxy==='undefined')return api;
  return new Proxy(api,{
    get:function(t,p){if(p==='length')return Object.keys(d).length;if(p in t)return t[p];if(typeof p==='string'&&Object.prototype.hasOwnProperty.call(d,p))return d[p];return undefined;},
    set:function(t,p,v){if(typeof p==='string'){d[p]=String(v);push();}return true;},
    deleteProperty:function(t,p){if(typeof p==='string'){delete d[p];push();}return true;},
    ownKeys:function(){return Object.keys(d);},
    getOwnPropertyDescriptor:function(t,p){if(typeof p==='string'&&Object.prototype.hasOwnProperty.call(d,p))return{enumerable:true,configurable:true,value:d[p]};return undefined;}
  });
}
try{void window.localStorage;}catch(e){try{Object.defineProperty(window,'localStorage',{value:mkStore(${initJson},${idLit}),configurable:true});}catch(e2){}}
try{void window.sessionStorage;}catch(e){try{Object.defineProperty(window,'sessionStorage',{value:mkStore(null,''),configurable:true});}catch(e2){}}
['pushState','replaceState'].forEach(function(fn){
  var orig=history&&history[fn];
  if(typeof orig!=='function')return;
  try{history[fn]=function(st,ti,u){try{return orig.apply(history,arguments);}catch(e){if(typeof u==='string'&&u.charAt(0)==='#'&&location.href.indexOf('about:srcdoc')===0){try{location.hash=u;}catch(e2){}}}};}catch(e){}
});
document.addEventListener('click',function(e){
  var a=e.target&&e.target.closest?e.target.closest('a[href]'):null;
  if(!a)return;
  var href=(a.getAttribute('href')||'').trim();
  if(/^(https?:|mailto:|tel:|data:|blob:|javascript:)/i.test(href)){
    if(/^(https?:|mailto:)/i.test(href)&&!a.getAttribute('target')){a.setAttribute('target','_blank');a.setAttribute('rel','noopener noreferrer');}
    return;
  }
  e.preventDefault();
  if(href.length>1&&href.charAt(0)==='#'){
    setTimeout(function(){
      var id=href.slice(1);try{id=decodeURIComponent(id);}catch(err){}
      if(location.href.indexOf('about:srcdoc')===0){try{location.hash=href;}catch(err){}}
      var el=document.getElementById(id)||document.getElementsByName(id)[0];
      if(el&&el.offsetParent!==null&&el.scrollIntoView)el.scrollIntoView({behavior:'smooth',block:'nearest'});
    },0);
  }
},true);
document.addEventListener('submit',function(e){
  var act=(e.target&&e.target.getAttribute?(e.target.getAttribute('action')||'').trim():'');
  if(!act||!/^https?:/i.test(act))e.preventDefault();
},true);
})();<\/script>`;
}
function prepareHtmlSrcdoc(html, mapId = '') {
  const shim = htmlSandboxShim(mapId);
  const s = String(html || '');
  if (/<head\b[^>]*>/i.test(s)) return s.replace(/<head\b[^>]*>/i, m => m + shim);
  if (/<html\b[^>]*>/i.test(s)) return s.replace(/<html\b[^>]*>/i, m => m + '<head>' + shim + '</head>');
  return shim + s;
}
function hydrateHtmlBlocks(root) {
  const list = root.matches && root.matches('.html-embed') ? [root] : [...root.querySelectorAll('.html-embed:not(.ready)')];
  list.forEach(box => {
    if (box.classList.contains('ready')) return;
    box.classList.add('ready');
    let code = '';
    try { code = decodeURIComponent(escape(atob(box.dataset.html || ''))); } catch { return; }
    const fr = document.createElement('iframe');
    fr.className = 'html-frame';
    fr.setAttribute('sandbox', 'allow-scripts allow-popups allow-popups-to-escape-sandbox allow-forms');
    fr.setAttribute('title', 'Contenuto HTML');
    fr.setAttribute('loading', 'lazy');
    const dark = document.documentElement.dataset.theme === 'dark';
    fr.srcdoc = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${htmlSandboxShim('')}<style>html{color-scheme:${dark ? 'dark' : 'light'}}body{margin:0;padding:12px;font-family:system-ui,sans-serif;line-height:1.5;${dark ? 'color:#e9ecf7;' : ''}}img{max-width:100%}</style></head><body>${code}${EMBED_RESIZE}</body></html>`;
    box.append(fr);
  });
}
window.addEventListener('message', e => {
  const d = e.data;
  if (!d) return;
  if (d.nbEmbedH) {
    document.querySelectorAll('iframe.html-frame').forEach(fr => {
      if (fr.contentWindow === e.source) fr.style.height = `${Math.min(Math.max(d.nbEmbedH, 40), 4000)}px`;
    });
    return;
  }
  if (typeof d.nbHmStore === 'string' && d.data && typeof d.data === 'object') {
    const ok = [...document.querySelectorAll('iframe.hm-frame')].some(fr => fr.contentWindow === e.source && fr.dataset.hmid === d.nbHmStore);
    if (!ok) return;
    HmStore.put(d.nbHmStore, d.data);
  }
});

/* ---------- PDF: annotazioni unite tra dispositivi ---------- */
const markGone = (meta, ids) => { meta.gone = [...new Set([...(meta.gone || []), ...ids])].slice(-3000); };
const unGone = (meta, ids) => { if (meta.gone) meta.gone = meta.gone.filter(x => !ids.includes(x)); };
function mergePdfMeta(local, remote, rUpdated) {
  const ids = a => (a || []).map(x => x && x.id).join(',');
  const before = [ids(local.annots), ids(local.bookmarks), ids(local.drafts), ids(local.sheets), local.name, local.sectionId, local.uploaded].join('|');
  const gone = new Set([...(local.gone || []), ...(remote.gone || [])]);
  const remoteNewer = (rUpdated || 0) > (local.updated || 0);
  const mergeArr = (a, b) => {
    const m = new Map();
    (remoteNewer ? [...(a || []), ...(b || [])] : [...(b || []), ...(a || [])]).forEach(x => { if (x && x.id) m.set(x.id, x); });
    return [...m.values()].filter(x => !gone.has(x.id));
  };
  const annots = mergeArr(local.annots, remote.annots);
  const bookmarks = mergeArr(local.bookmarks, remote.bookmarks).sort((x, y) => x.page - y.page);
  const drafts = mergeArr(local.drafts, remote.drafts);
  // v4.00: fogli per appunti inseriti tra le pagine, e quali evidenziazioni sono già negli appunti
  const sheets = mergeArr(local.sheets, remote.sheets);
  if (local.notesMade || remote.notesMade) local.notesMade = [...new Set([...(local.notesMade || []), ...(remote.notesMade || [])])].slice(-5000);
  if (remoteNewer) {
    ['name', 'lastPage', 'zoom', 'pages', 'notebookId', 'sectionId', 'size'].forEach(k => { if (remote[k] !== undefined) local[k] = remote[k]; });
  }
  local.uploaded = !!(local.uploaded || remote.uploaded);
  local.annots = annots;
  local.bookmarks = bookmarks;
  local.drafts = drafts;
  local.sheets = sheets;
  local.gone = [...gone].slice(-3000);
  const after = [ids(annots), ids(bookmarks), ids(drafts), ids(sheets), local.name, local.sectionId, local.uploaded].join('|');
  const sameAsRemote = after === [ids(remote.annots), ids(remote.bookmarks), ids(remote.drafts), ids(remote.sheets), remote.name, remote.sectionId, !!remote.uploaded].join('|');
  if (remoteNewer) { local.updated = sameAsRemote ? rUpdated : Date.now(); return true; }
  if (after === before) return false;
  local.updated = Date.now();
  return true;
}

/* =====================================================================
   v3.13: ricerca unica (appunti, flashcard, PDF, glossario, note cliniche)
   Il testo dei PDF si estrae una volta e resta su questo dispositivo.
   ===================================================================== */
const pdfText = new Map();
let pdfTextLoaded = false;
async function loadPdfText() {
  if (pdfTextLoaded) return;
  pdfTextLoaded = true;
  try { (await DB.all('pdftext')).forEach(r => pdfText.set(r.id, r.pages || [])); } catch { /* archivio non ancora creato */ }
}
// v3.39: l’indice si costruisce a piccoli passi, lasciando respirare il telefono,
// e riprende da dove era arrivato se chiudi l’app; all’avvio non carico più tutti i testi.
const pdfTextDone = new Set();
let pdfTextKeysLoaded = false;
const PDFIDX_KEY = 'nb-pdfidx-progress';
const pdfIdxProgress = () => { try { return JSON.parse(localStorage.getItem(PDFIDX_KEY) || '{}') || {}; } catch { return {}; } };
const setPdfIdxProgress = (id, n) => { const p = pdfIdxProgress(); if (n) p[id] = n; else delete p[id]; try { localStorage.setItem(PDFIDX_KEY, JSON.stringify(p)); } catch { /* niente */ } };
async function loadPdfTextKeys() {
  if (pdfTextKeysLoaded) return;
  pdfTextKeysLoaded = true;
  const partial = pdfIdxProgress();
  try { ((await DB.run('pdftext', 'readonly', tx => tx.objectStore('pdftext').getAllKeys())) || []).forEach(k => { if (!partial[k]) pdfTextDone.add(k); }); } catch { /* archivio non ancora creato */ }
}
const idle = () => new Promise(r => (window.requestIdleCallback ? requestIdleCallback(() => r(), { timeout: 400 }) : setTimeout(r, 30)));
const PdfIndex = {
  busy: false,
  waiting: [],
  pending() { return state.pdfs.filter(p => localPdfIds.has(p.id) && !pdfTextDone.has(p.id) && !(pdfTextLoaded && pdfText.has(p.id) && !pdfIdxProgress()[p.id])); },
  async run(onEach) {
    if (onEach) this.waiting.push(onEach);
    if (this.busy) return;
    this.busy = true;
    try {
      await loadPdfTextKeys();
      for (const meta of this.pending()) {
        try {
          await ensurePdfJs();
          const rec = await DB.run('pdfblobs', 'readonly', tx => tx.objectStore('pdfblobs').get(meta.id));
          if (!rec || !rec.blob) continue;
          let doc = await window.pdfjsLib.getDocument({ data: new Uint8Array(await rec.blob.arrayBuffer()) }).promise;
          // v4.67: nella ricerca entra anche il testo riconosciuto con l’OCR
          if (typeof withOcr === 'function') { await pdfOcrLoad(meta.id); doc = withOcr(doc, meta.id); }
          // riprendo da dove ero rimasta
          const from = pdfIdxProgress()[meta.id] || 1;
          let pages = [];
          if (from > 1) { try { pages = (await DB.run('pdftext', 'readonly', tx => tx.objectStore('pdftext').get(meta.id)))?.pages || []; } catch { pages = []; } }
          if (pages.length < from - 1) { pages = []; }
          for (let n = pages.length + 1; n <= doc.numPages; n++) {
            const tc = await (await doc.getPage(n)).getTextContent();
            pages.push(tc.items.map(i => i.str + (i.hasEOL ? '\n' : ' ')).join('').replace(/[ \t]+/g, ' ').slice(0, 20000));
            if (n % 4 === 0) await idle();
            if (n % 40 === 0 && n < doc.numPages) { await DB.put('pdftext', { id: meta.id, pages }); setPdfIdxProgress(meta.id, n + 1); }
            if (document.hidden) await new Promise(r => setTimeout(r, 1500));
          }
          doc.destroy();
          await DB.put('pdftext', { id: meta.id, pages });
          setPdfIdxProgress(meta.id, 0);
          pdfTextDone.add(meta.id);
          if (pdfTextLoaded) pdfText.set(meta.id, pages);
        } catch { pdfTextDone.add(meta.id); }
        this.waiting.forEach(fn => fn());
      }
    } finally {
      this.busy = false;
      this.waiting = [];
    }
  }
};
async function dropPdfText(ids) {
  ids.forEach(id => { pdfText.delete(id); pdfTextDone.delete(id); setPdfIdxProgress(id, 0); });
  try { await DB.removeMany(ids.map(id => ['pdftext', id])); } catch { /* già rimosso */ }
}
let pdfPendingHit = null;
function foldSnippet(text, q, len = 70) {
  const t = String(text || '').replace(/\s+/g, ' ');
  const f = foldAccents(String(q || '').trim());
  if (!f) return esc(t.slice(0, 140)) + (t.length > 140 ? '…' : '');
  const ft = foldAccents(t);
  const tokens = f.split(/\s+/).filter(Boolean);
  let pos = ft.indexOf(f);
  let hitLen = f.length;
  if (pos < 0) {
    for (const tk of tokens) {
      const idx = ft.indexOf(tk);
      if (idx >= 0 && (pos < 0 || idx < pos)) { pos = idx; hitLen = tk.length; }
    }
  }
  if (pos < 0) return esc(t.slice(0, 140)) + (t.length > 140 ? '…' : '');
  const a = Math.max(0, pos - len);
  const b = Math.min(t.length, pos + hitLen + len);
  const slice = t.slice(a, b);
  const fSlice = foldAccents(slice);
  // Evidenzia tutte le parole cercate nello snippet
  const ranges = [];
  const uniq = [...new Set([f, ...tokens])].sort((x, y) => y.length - x.length);
  for (const tk of uniq) {
    if (tk.length < 2) continue;
    let from = 0;
    while (from < fSlice.length) {
      const at = fSlice.indexOf(tk, from);
      if (at < 0) break;
      const end = at + tk.length;
      if (!ranges.some(([ra, rb]) => at < rb && end > ra)) ranges.push([at, end]);
      from = end;
    }
  }
  ranges.sort((x, y) => x[0] - y[0]);
  let html = a ? '…' : '';
  let cur = 0;
  for (const [ra, rb] of ranges) {
    if (ra > cur) html += esc(slice.slice(cur, ra));
    html += `<mark class="hit">${esc(slice.slice(ra, rb))}</mark>`;
    cur = rb;
  }
  if (cur < slice.length) html += esc(slice.slice(cur));
  return html + (b < t.length ? '…' : '');
}
function pdfSearchRowsHtml(q, { nbId = '', maxPerPdf = 5, maxTotal = 60 } = {}) {
  const f = foldAccents(String(q || '').trim());
  if (f.length < 2) return [];
  const pdfRows = [];
  const firstTok = f.split(/\s+/)[0] || q;
  for (const p of state.pdfs) {
    const s = secById(p.sectionId);
    const pNbId = p.notebookId || s?.notebookId || '';
    if (nbId && pNbId !== nbId) continue;
    const where = esc([nbById(pNbId)?.name || '', s ? s.title : ''].filter(Boolean).join(' › '));
    const splitBtn = (pg = 1) => (EMBED ? '' : `<button type="button" class="btn sm ghost sr-split" data-split-open="pdf:${p.id}:${pg}" title="Apri di fianco in Affianca" aria-label="Affianca ${esc(p.name)}">⇆</button>`);
    if (matchTokens(`${p.name} ${where}`, q)) {
      pdfRows.push(`<li class="sr-row-item"><a class="row" href="#/pdf/${p.id}"><span class="pdf-ic sm" aria-hidden="true">PDF</span><span class="row-main"><span class="row-title">${foldSnippet(p.name, q)}</span><span class="row-sub">${where || 'PDF'}</span></span></a>${splitBtn(1)}</li>`);
    }
    let k = 0;
    const pages = pdfText.get(p.id) || [];
    for (let i = 0; i < pages.length; i++) {
      if (k >= maxPerPdf) break;
      const t = pages[i];
      if (!t || !matchTokens(t, q)) continue;
      k++;
      pdfRows.push(`<li class="sr-row-item"><a class="row" href="#/pdf/${p.id}/${i + 1}" data-hitq="${esc(firstTok)}" data-hitpdf="${p.id}" data-hitp="${i + 1}"><span class="pdf-ic sm" aria-hidden="true">p.${i + 1}</span><span class="row-main"><span class="row-title">${esc(p.name)} · pagina ${i + 1}</span><span class="row-sub">${foldSnippet(t, q)}</span></span></a>${splitBtn(i + 1)}</li>`);
    }
    (p.bookmarks || []).filter(b => matchTokens(b.title || '', q)).slice(0, 5).forEach(b => {
      pdfRows.push(`<li class="sr-row-item"><a class="row" href="#/pdf/${p.id}/${b.page}"><span class="pdf-ic sm bm" aria-hidden="true">${ICON_BM}</span><span class="row-main"><span class="row-title">${foldSnippet(b.title, q)}</span><span class="row-sub">Segnalibro · ${esc(p.name)}, pagina ${b.page}</span></span></a>${splitBtn(b.page)}</li>`);
    });
    (p.annots || []).filter(a => matchTokens(`${a.text || ''} ${a.note || ''}`, q)).slice(0, 4).forEach(a => {
      pdfRows.push(`<li class="sr-row-item"><a class="row" href="#/pdf/${p.id}/${a.page}"><span class="pdf-ic sm note" aria-hidden="true">✎</span><span class="row-main"><span class="row-title">${esc(p.name)}, ${Number.isInteger(a.page) ? `pagina ${a.page}` : `foglio dopo p. ${Math.floor(a.page)}`}: ${a.note ? 'nota' : 'evidenziazione'}</span><span class="row-sub">${foldSnippet(`${a.note || ''} ${a.text || ''}`, q)}</span></span></a>${splitBtn(Math.max(1, Math.floor(a.page)))}</li>`);
    });
    if (pdfRows.length >= maxTotal) break;
  }
  return pdfRows;
}
function moreSearchHtml(q, filter = 'all', nbId = '') {
  const f = foldAccents(String(q || '').trim());
  if (f.length < 2) return '';
  const out = [];
  // PDF: nome, testo di tutte le pagine, segnalibri, note ed evidenziazioni
  if (filter === 'all' || filter === 'sources' || filter === 'pdf') {
    const pdfRows = pdfSearchRowsHtml(q, { nbId });
    if (pdfRows.length) out.push(`<h2 class="sub">PDF <span class="muted-inline">(${pdfRows.length})</span></h2><ul class="list">${pdfRows.join('')}</ul>`);
  }
  if (filter === 'all' || filter === 'clin') {
    const gl = glossary().filter(g => (!nbId || g.nbId === nbId) && matchTokens(`${g.term} ${g.def}`, q)).slice(0, 20);
    if (gl.length) out.push(`<h2 class="sub">Glossario</h2><ul class="list">${gl.map(g => `<li><button type="button" class="row" data-sgl="${g.id}"><span class="row-main"><span class="row-title">${foldSnippet(g.term, q)}</span><span class="row-sub">${foldSnippet(plainText(g.def, 1e9), q, 50)}</span></span></button></li>`).join('')}</ul>`);
    const cn = clinicalNotes().filter(n => (!nbId || n.nbId === nbId) && matchTokens(`${n.title} ${(n.symptoms || []).join(' ')} ${n.body || ''}`, q)).slice(0, 20);
    if (cn.length) out.push(`<h2 class="sub">Note cliniche</h2><ul class="list">${cn.map(n => `<li><button type="button" class="row" data-scn="${n.id}"><span class="row-main"><span class="row-title">${foldSnippet(n.title, q)}</span>${(n.symptoms || []).length ? `<span class="tags">${n.symptoms.map(s => `<span class="tag sym ${matchTokens(s, q) ? 'on' : ''}">${esc(s)}</span>`).join('')}</span>` : ''}</span></button></li>`).join('')}</ul>`);
    if (!nbId) {
      const lx = labExams().filter(x => matchTokens(`${x.name} ${x.abbr || ''} ${x.up || ''} ${x.down || ''} ${(x.uses || []).map(u => u.dx).join(' ')}`, q)).slice(0, 20);
      if (lx.length) out.push(`<h2 class="sub">Medicina di laboratorio</h2><ul class="list">${lx.map(x => `<li><a class="row" href="#/lab/${x.id}"><span class="row-main"><span class="row-title">${foldSnippet(x.name, q)}${x.abbr ? ` <span class="lab-abbr">${esc(x.abbr)}</span>` : ''}</span><span class="row-sub">${esc(labCatName(x.cat))}</span></span></a></li>`).join('')}</ul>`);
    }
    if (typeof examQs === 'function') {
      const eqs = examQs().filter(x => (!nbId || x.notebookId === nbId) && matchTokens(`${x.q || ''} ${x.a || ''} ${x.cat || ''}`, q)).slice(0, 20);
      if (eqs.length) out.push(`<h2 class="sub">Domande d’esame</h2><ul class="list">${eqs.map(x => `<li><button type="button" class="row" data-seq="${x.id}"><span class="row-main"><span class="row-title">${foldSnippet(x.q, q)}</span>${x.cat ? `<span class="row-sub">${esc(x.cat)}</span>` : ''}</span></button></li>`).join('')}</ul>`);
    }
  }
  if (filter === 'all' || filter === 'sources' || filter === 'pdf') {
    const todo = PdfIndex.pending().filter(p => !nbId || p.notebookId === nbId || secById(p.sectionId)?.notebookId === nbId).length;
    if (todo) out.push(`<p class="hint">Sto indicizzando il testo di ${todo} ${todo === 1 ? 'PDF' : 'PDF'} per poterlo cercare pagina per pagina…</p>`);
  }
  return out.join('');
}
// v4.46: filtri rapidi nella ricerca globale (con chip dedicata Sezioni + PDF)
const SEARCH_FILTERS = [['all', 'Tutto'], ['sources', 'Sezioni + PDF'], ['sec', 'Solo Sezioni'], ['pdf', 'Solo PDF'], ['card', 'Flashcard'], ['clin', 'Clinica']];
// collega un campo di ricerca ai risultati (pagina iniziale e pagina Cerca)
function bindUnifiedSearch(input, out, toHide, { nbSelect = null, defaultFilter = 'all' } = {}) {
  let t;
  let filter = defaultFilter;
  const curNb = () => (nbSelect ? nbSelect.value : '');
  const run = () => {
    const q = input.value.trim();
    sessionStorage.setItem('nb-search', input.value);
    if (q.length < 2) { out.hidden = true; if (toHide) toHide.hidden = false; return; }
    const isTag = q.startsWith('#');
    const nbId = curNb();
    const bar = isTag ? '' : `<div class="search-filters" role="tablist" aria-label="Filtra risultati">${SEARCH_FILTERS.map(([k, l]) => `<button type="button" class="sf-chip${filter === k ? ' on' : ''}" role="tab" aria-selected="${filter === k}" data-sf="${k}">${l}</button>`).join('')}</div>`;
    const base = searchResultsHtml(q, filter, nbId);
    const more = isTag ? '' : moreSearchHtml(q, filter, nbId);
    const body = (base + more).trim() || '<p class="hint">Nessun risultato trovato nelle fonti selezionate.</p>';
    out.innerHTML = bar + body;
    out.hidden = false;
    if (toHide) toHide.hidden = true;
    if (!isTag && PdfIndex.pending().length) PdfIndex.run(() => { if (input.isConnected && input.value.trim() === q) run(); });
  };
  input.addEventListener('input', () => { clearTimeout(t); t = setTimeout(run, 160); });
  if (nbSelect) nbSelect.addEventListener('change', run);
  out.addEventListener('click', async e => {
    const sf = e.target.closest('[data-sf]');
    if (sf) { filter = sf.dataset.sf; run(); return; }
    const g = e.target.closest('[data-sgl]');
    if (g) { showGlossaryEntry(g.dataset.sgl); return; }
    const c = e.target.closest('[data-scn]');
    if (c) { showClinicNote(c.dataset.scn); return; }
    const eqb = e.target.closest('[data-seq]');
    if (eqb && typeof eqSheet === 'function') { const rec = examQs().find(x => x.id === eqb.dataset.seq); if (rec) await eqSheet(rec); return; }
    const h = e.target.closest('[data-hitq]');
    if (h) pdfPendingHit = { id: h.dataset.hitpdf, n: +h.dataset.hitp, q: h.dataset.hitq };
  });
  loadPdfText().then(() => { const last = sessionStorage.getItem('nb-search'); if (last && !input.value) input.value = last; if (input.value) run(); });
  return { run };
}
function viewSearch() {
  const nbs = state.notebooks.filter(n => !n.kind).sort((a, b) => a.name.localeCompare(b.name, 'it'));
  const totalPdfs = state.pdfs.length;
  const localPdfs = state.pdfs.filter(p => localPdfIds.has(p.id)).length;
  setView(`
    <header class="page-head">
      <div>
        <h1>Cerca nelle fonti</h1>
        <p class="lede">Cerca contemporaneamente in tutte le <strong>sezioni</strong>, nel <strong>testo completo dei PDF</strong> (segnalibri e note inclusi), nelle flashcard e negli strumenti clinici. Con <code>#</code> cerchi tra i tag.</p>
      </div>
    </header>
    <div class="qh-filters">
      <select class="input qh-nb" id="allSearchNb" aria-label="Filtra per materia">
        <option value="">Tutte le materie</option>
        ${nbs.map(n => `<option value="${n.id}">${esc(n.name)}</option>`).join('')}
      </select>
      <input type="search" class="input search qh-q" id="allSearch" placeholder="Scrivi una o più parole (es. bulbo olfattivo, nervo vago…)" aria-label="Cerca in tutte le fonti" autofocus>
    </div>
    <div class="sr-idx-bar" id="srIdxBar" hidden></div>
    <div id="allOut" hidden></div>`);
  const api = bindUnifiedSearch($('#allSearch'), $('#allOut'), null, { nbSelect: $('#allSearchNb'), defaultFilter: 'sources' });
  const paintIdx = async () => {
    await loadPdfTextKeys();
    const bar = $('#srIdxBar');
    if (!bar) return;
    const pend = PdfIndex.pending().length;
    if (!localPdfs) { bar.hidden = true; return; }
    const ready = Math.max(0, localPdfs - pend);
    bar.hidden = false;
    bar.innerHTML = pend
      ? `<span>📄 Testo PDF indicizzato: <b>${ready}/${localPdfs}</b>${totalPdfs > localPdfs ? ` (${totalPdfs - localPdfs} solo su Drive)` : ''}</span><button type="button" class="btn sm" id="srIdxNow">Indicizza ora i PDF</button>`
      : `<span>✅ Tutti i <b>${localPdfs}</b> PDF su questo dispositivo sono indicizzati e cercabili pagina per pagina.${totalPdfs > localPdfs ? ` (${totalPdfs - localPdfs} da scaricare da Drive)` : ''}</span>`;
    $('#srIdxNow')?.addEventListener('click', e => {
      e.currentTarget.disabled = true;
      e.currentTarget.textContent = 'Indicizzazione…';
      PdfIndex.run(() => { paintIdx(); api.run(); });
    });
  };
  paintIdx();
  setTimeout(() => $('#allSearch')?.focus(), 50);
}

/* =====================================================================
   v3.14: backup completo
   Formato .nbbackup: "NBBK1\n" + lunghezza dell’intestazione (12 cifre) +
   "\n" + intestazione JSON + i file (immagini e PDF) uno dopo l’altro,
   così anche PDF grandi si salvano e si ripristinano senza convertirli.
   Si importano ancora i vecchi backup .json.
   ===================================================================== */
const BK_MAGIC = 'NBBK1\n';
async function buildBackup(withPdf) {
  const files = [];
  const parts = [];
  let off = 0;
  const addFile = (kind, id, blob) => {
    files.push({ kind, id, mime: blob.type || (kind === 'pdf' ? 'application/pdf' : kind === 'audio' ? 'audio/webm' : 'image/webp'), size: blob.size, off, ...(blob.name ? { name: blob.name } : {}) });
    parts.push(blob);
    off += blob.size;
  };
  const images = [];
  for (const im of state.images) {
    if (!im.blob) continue;
    const { blob, ...meta } = im;
    images.push(meta);
    addFile('image', im.id, blob);
  }
  if (withPdf) {
    for (const p of state.pdfs) {
      const rec = await DB.run('pdfblobs', 'readonly', tx => tx.objectStore('pdfblobs').get(p.id));
      if (rec && rec.blob) addFile('pdf', p.id, rec.blob);
    }
  }
  // v5.13: nel backup completo anche le registrazioni e gli audio delle lezioni (stanno solo sul dispositivo)
  if (withPdf && typeof AudioDB !== 'undefined') {
    const ids = new Set([...state.sections, ...state.notebooks].flatMap(o => (Array.isArray(o.audios) ? o.audios : []).map(a => a && a.id).filter(Boolean)));
    for (const id of ids) {
      let f = null;
      try { f = await AudioDB.get(id); } catch { f = null; }
      if (f && f.size) addFile('audio', id, f);
    }
  }
  let folds = {};
  try { folds = JSON.parse(localStorage.getItem(FOLD_KEY) || '{}'); } catch { /* niente */ }
  // v4.07: includi i fogli del blocco note nel backup
  let pads = {};
  if (typeof Pad !== 'undefined') Pad.flush();
  if (typeof PadDB !== 'undefined') { try { pads = await PadDB.all(); } catch { pads = {}; } }
  // v5.12: anche il testo letto con l’OCR (costa tempo e chiamate all’AI rifarlo)
  let ocr = [];
  try { if (DB.db && DB.db.objectStoreNames.contains('pdfocr')) ocr = await DB.all('pdfocr'); } catch { ocr = []; }
  const st = S();
  const prefs = {};
  ['theme', 'readFont', 'readSize', 'readSpacing', 'pagesPerSection', 'newPerDay', 'aiCloze', 'aiQuestions', 'showImages', 'keepPdfImages', 'anki'].forEach(k => { if (st[k] !== undefined) prefs[k] = st[k]; });
  const header = {
    app: 'studyhub-notebook', version: 5, exported: new Date().toISOString(), appVersion: APP_VERSION,
    notebooks: state.notebooks, sections: state.sections, cards: state.cards, links: state.links,
    pdfs: state.pdfs, images, pads, stats: Stats.load(), folds, prefs, files, ocr
  };
  const hb = new TextEncoder().encode(JSON.stringify(header));
  const blob = new Blob([BK_MAGIC, String(hb.length).padStart(12, '0') + '\n', hb, ...parts], { type: 'application/octet-stream' });
  return { blob, name: `notebook-${withPdf ? 'completo' : 'senza-pdf'}-${todayStr()}.nbbackup` };
}
async function readBackup(file) {
  const head = await file.slice(0, 19).text();
  if (head.startsWith(BK_MAGIC)) {
    const len = parseInt(head.slice(6, 18), 10);
    if (!(len > 0)) throw new Error('Backup danneggiato');
    const data = JSON.parse(await file.slice(19, 19 + len).text());
    if (data.app !== 'studyhub-notebook') throw new Error('Questo file non è un backup del Notebook.');
    return { data, files: Array.isArray(data.files) ? data.files : [], file, base: 19 + len };
  }
  const data = JSON.parse(await file.text());
  if (data.app !== 'studyhub-notebook' || !Array.isArray(data.notebooks) || !Array.isArray(data.sections)) throw new Error('Questo file non è un backup del Notebook.');
  return { data, files: [], file: null, base: 0 };
}
async function restoreBackup(bk) {
  const d = bk.data;
  const now = Date.now();
  const nbs = (d.notebooks || []).filter(n => n && n.id).map(n => ({ ...n, updated: now }));
  const secs = (d.sections || []).filter(s => s && s.id && s.notebookId).map(s => ({ ...normalizeRecord('sections', s), updated: now }));
  const cards = (Array.isArray(d.cards) ? d.cards : []).filter(c => c && c.id && c.notebookId).map(c => ({ ...normalizeRecord('cards', c), updated: now }));
  // link utili, glossario, note cliniche e prompt stanno tutti nell’archivio dei link
  const links = (Array.isArray(d.links) ? d.links : []).filter(l => l && l.id && (l.url || l.kind)).map(l => ({ ...l, notebookId: l.notebookId || '_links', updated: now }));
  const pdfs = (Array.isArray(d.pdfs) ? d.pdfs : []).filter(p => p && p.id).map(p => ({ ...p, updated: now }));
  // immagini: vecchio formato in base64, nuovo formato come file
  const fileOf = (kind, id) => bk.files.find(f => f.kind === kind && f.id === id);
  const slice = f => bk.file.slice(bk.base + f.off, bk.base + f.off + f.size, f.mime);
  const images = (Array.isArray(d.images) ? d.images : []).filter(i => i && i.id).map(({ data: b64, ...meta }) => {
    if (b64) return { ...meta, blob: base64ToBlob(b64, meta.mime), updated: now };
    const f = bk.file && fileOf('image', meta.id);
    return f ? { ...meta, blob: slice(f), updated: now } : null;
  }).filter(Boolean);
  await DB.bulkPut('images', images);
  images.forEach(i => forgetImageUrl(i.id));
  await DB.bulkPut('links', links);
  await DB.bulkPut('notebooks', nbs);
  await DB.bulkPut('sections', secs);
  await DB.bulkPut('cards', cards);
  await DB.bulkPut('pdfs', pdfs);
  for (const f of bk.files.filter(x => x.kind === 'pdf')) {
    await DB.put('pdfblobs', { id: f.id, blob: slice(f) });
    localPdfIds.add(f.id);
    pdfText.delete(f.id);
    pdfTextDone.delete(f.id);
  }
  // v5.13: le registrazioni delle lezioni
  if (typeof AudioDB !== 'undefined') {
    for (const f of bk.files.filter(x => x.kind === 'audio')) {
      try { await AudioDB.put(f.id, new File([slice(f)], f.name || `${f.id}.webm`, { type: f.mime || 'audio/webm' })); } catch { /* niente */ }
    }
  }
  // statistiche: per ogni giorno tengo il valore più alto
  if (d.stats && d.stats.d) {
    const st = Stats.load();
    Object.entries(d.stats.d).forEach(([day, v]) => {
      const cur = st.d[day];
      if (!cur) { st.d[day] = v; return; }
      cur.t = Math.max(cur.t || 0, v.t || 0);
      cur.r = Math.max(cur.r || 0, v.r || 0);
      if (v.rl) cur.rl = Math.max(cur.rl || 0, v.rl);
      if (v.g) cur.g = 1;
      Object.entries(v.nb || {}).forEach(([id, t]) => { cur.nb[id] = Math.max(cur.nb[id] || 0, t); });
    });
    const seen = new Set((st.exams || []).map(x => `${x.d}|${x.key}|${x.score}|${x.n}`));
    st.exams = [...(st.exams || []), ...(d.stats.exams || []).filter(x => !seen.has(`${x.d}|${x.key}|${x.score}|${x.n}`))].slice(-60);
    Stats.save();
  }
  // v5.12: l’OCR delle pagine scansionate; se c’è già sul dispositivo, tengo quello più recente
  if (Array.isArray(d.ocr) && d.ocr.length) {
    try {
      const have = new Map((await DB.all('pdfocr')).map(r => [r.id, r]));
      const put = d.ocr.filter(r => r && r.id && (!have.has(r.id) || (r.t || 0) > (have.get(r.id).t || 0)));
      if (put.length) await DB.bulkPut('pdfocr', put);
      if (typeof pdfOcrCache !== 'undefined') put.forEach(r => pdfOcrCache.delete(r.id));
    } catch { /* niente */ }
  }
  if (d.pads && typeof d.pads === 'object' && typeof PadDB !== 'undefined') {
    for (const [k, v] of Object.entries(d.pads)) {
      if (k && v && Array.isArray(v.pages)) await PadDB.put(k, v);
    }
    if (typeof Pad !== 'undefined' && Pad.isOpen()) { Pad.key = ''; Pad.data = null; Pad.load(); }
  }
  if (d.folds && typeof d.folds === 'object') {
    try { localStorage.setItem(FOLD_KEY, JSON.stringify({ ...JSON.parse(localStorage.getItem(FOLD_KEY) || '{}'), ...d.folds })); } catch { /* niente */ }
  }
  if (d.prefs && typeof d.prefs === 'object') { Object.assign(S(), d.prefs); Settings.save(); applyTheme(); }
  state.notebooks = await DB.all('notebooks');
  state.sections = await DB.all('sections');
  state.cards = await DB.all('cards');
  state.images = await DB.all('images');
  state.links = await DB.all('links');
  state.pdfs = await DB.all('pdfs');
  if (typeof NavPins !== 'undefined' && NavPins.syncFromState) NavPins.syncFromState();
  if (typeof Resume !== 'undefined' && Resume.syncFromState) Resume.syncFromState();
  updateBadge();
  scheduleSync();
  setTimeout(() => { PdfCloud.uploadPending(); PdfIndex.run(); }, 1500);
}

/* ---------- Tempo di studio condiviso ---------- */
const DEVICE_ID = (() => {
  try {
    let d = localStorage.getItem('nb-device');
    if (!d) { d = `d${uid()}`; localStorage.setItem('nb-device', d); }
    return d;
  } catch { return 'd-local'; }
})();
const statsRecId = `_stats_${DEVICE_ID}`;
let statsPushTimer = null;
// ogni dispositivo salva i suoi numeri in un record sincronizzato; la somma si fa leggendo
function pushStatsSoon(delay = 60000) {
  clearTimeout(statsPushTimer);
  statsPushTimer = setTimeout(pushStatsNow, delay);
}
async function pushStatsNow() {
  clearTimeout(statsPushTimer);
  statsPushTimer = null;
  const data = Stats.load();
  let rec = state.links.find(l => l.id === statsRecId);
  if (!rec) rec = { id: statsRecId, kind: 'stats', notebookId: '_stats', created: Date.now() };
  rec.d = data.d;
  rec.exams = data.exams || [];
  rec.device = navigator.userAgent.includes('Android') ? 'Android' : navigator.userAgent.includes('Windows') ? 'Windows' : 'Altro';
  await saveLink(rec);
}
function statsMerged() {
  const own = Stats.load();
  const others = state.links.filter(l => l.kind === 'stats' && l.id !== statsRecId);
  if (!others.length) return own;
  const d = {};
  const add = src => Object.entries(src || {}).forEach(([day, v]) => {
    const x = d[day] || (d[day] = { t: 0, r: 0, nb: {} });
    x.t += v.t || 0;
    x.r += v.r || 0;
    if (v.rl) x.rl = (x.rl || 0) + v.rl;
    if (v.g) x.g = 1;
    Object.entries(v.nb || {}).forEach(([id, t]) => { x.nb[id] = (x.nb[id] || 0) + t; });
  });
  add(own.d);
  others.forEach(o => add(o.d));
  const seen = new Set();
  const exams = [...(own.exams || []), ...others.flatMap(o => o.exams || [])]
    .filter(x => { const k = `${x.d}|${x.key}|${x.score}|${x.n}`; if (seen.has(k)) return false; seen.add(k); return true; })
    .sort((a, b) => a.d.localeCompare(b.d));
  return { d, exams };
}

/* ---------- Voce di Google (Gemini) ---------- */
const GEMINI_VOICES = [['Kore', 'Kore, femminile e chiara'], ['Aoede', 'Aoede, femminile e calda'], ['Leda', 'Leda, femminile e giovane'], ['Zephyr', 'Zephyr, luminosa'], ['Charon', 'Charon, maschile e calma'], ['Puck', 'Puck, maschile e vivace'], ['Orus', 'Orus, maschile e decisa'], ['Fenrir', 'Fenrir, maschile e intensa']];
const Voice = {
  audio: null,
  cache: new Map(),
  useGemini() { return S().ttsEngine === 'gemini' && !!S().geminiKey.trim(); },
  wav(b64, rate) {
    const pcm = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
    const buf = new ArrayBuffer(44 + pcm.length);
    const v = new DataView(buf);
    const w = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
    w(0, 'RIFF'); v.setUint32(4, 36 + pcm.length, true); w(8, 'WAVE'); w(12, 'fmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    w(36, 'data'); v.setUint32(40, pcm.length, true);
    new Uint8Array(buf, 44).set(pcm);
    return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
  },
  fetch(text) {
    const voice = S().ttsVoice || 'Kore';
    const key = `${voice}|${text}`;
    if (this.cache.has(key)) return this.cache.get(key);
    const model = (S().ttsModel || '').trim() || 'gemini-2.5-flash-preview-tts';
    const p = (async () => {
      let res;
      try {
        res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': S().geminiKey.trim() },
          body: JSON.stringify({
            contents: [{ parts: [{ text }] }],
            generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } } }
          })
        });
      } catch { throw new Error('Connessione alla voce di Google non riuscita.'); }
      if (!res.ok) throw new Error(res.status === 429 ? 'Hai finito per oggi le letture gratuite della voce di Google.' : `La voce di Google ha risposto con un errore (${res.status}).`);
      const data = await res.json();
      const part = (data.candidates?.[0]?.content?.parts || []).find(x => x.inlineData || x.inline_data);
      const inl = part && (part.inlineData || part.inline_data);
      if (!inl) throw new Error('La voce di Google non ha restituito l’audio.');
      const rate = +((inl.mimeType || inl.mime_type || '').match(/rate=(\d+)/) || [0, 24000])[1];
      return this.wav(inl.data, rate);
    })();
    this.cache.set(key, p);
    p.catch(() => this.cache.delete(key));
    if (this.cache.size > 40) {
      const oldKey = this.cache.keys().next().value;
      const oldP = this.cache.get(oldKey);
      this.cache.delete(oldKey);
      if (oldP) oldP.then(u => { if (u) URL.revokeObjectURL(u); }).catch(() => {});
    }
    return p;
  },
  async play(text, rate = 1) {
    const url = await this.fetch(text);
    this.stop();
    const a = new Audio(url);
    a.playbackRate = rate;
    a.preservesPitch = true;
    this.audio = a;
    await new Promise((resolve, reject) => {
      a.onended = resolve;
      a.onerror = () => reject(new Error('Non riesco a riprodurre l’audio.'));
      a.onpause = () => { if (!a.ended) resolve('stopped'); };
      a.play().catch(reject);
    });
  },
  stop() { if (this.audio) { try { this.audio.pause(); } catch { /* già fermo */ } this.audio = null; } if (canSpeak) speechSynthesis.cancel(); }
};

/* ---------- Filtro luce blu ---------- */
function applyBlueLight() {
  const st = S();
  let on = !!st.blueOn;
  if (st.blueAuto) {
    const h = new Date().getHours();
    on = h >= 21 || h < 7;
  }
  document.documentElement.classList.toggle('bluelight', on);
  document.documentElement.style.setProperty('--blue-level', String((+st.blueLevel || 35) / 100));
}
setInterval(applyBlueLight, 60000);

/* ---------------------------------------------------------------------
   Navigazione: “Torna a…”, posizione di scorrimento, ordine di lettura
   Ogni voce della cronologia ricorda da quale pagina sei arrivato; tornando
   indietro la pagina si riapre dove l’avevi lasciata.
   --------------------------------------------------------------------- */
const Nav = {
  cur: null,
  ys: new Map(),
  seq: 0,
  key(h) {
    const p = String(h || '').replace(/^#\/?/, '').split('/');
    return p[0] === 'sec' ? `sec/${p[1]}` : p.filter(Boolean).join('/') || 'notebooks';
  },
  // da chiamare all’inizio di route(): dice se è un ritorno su una pagina già vista
  enter() {
    if (this.cur) this.ys.set(this.cur.k, pageScrollY());
    if (this.cur && /^#\/sec\//.test(this.cur.hash)) Resume.save(this.cur.hash, pageScrollY());
    const st = history.state;
    let back = true;
    if (!st || !st.nbk) {
      back = false;
      const from = this.cur && this.key(this.cur.hash) !== this.key(location.hash) ? this.cur.hash : (this.cur ? this.cur.from : null);
      try { history.replaceState({ ...(st || {}), nbk: `${Date.now().toString(36)}-${++this.seq}`, from: from || null }, ''); } catch { /* niente */ }
    }
    const s2 = history.state || {};
    this.cur = { k: s2.nbk, hash: location.hash || '#/notebooks', from: s2.from || null };
    if (this.fresh) { this.fresh = false; return false; }
    return back && this.ys.has(this.cur.k);
  },
  restore() {
    const y = this.ys.get(this.cur.k) || 0;
    if (!y) return;
    // le pagine si completano in un attimo: riprovo finché c’è abbastanza altezza
    let tries = 0;
    const go = () => {
      pageScrollTo(y);
      if (Math.abs(pageScrollY() - y) > 4 && ++tries < 12) setTimeout(go, 60);
    };
    requestAnimationFrame(go);
  },
  from() { return history.state && history.state.from || null; },
  // cambia l’indirizzo senza nuova voce (le schede di una sezione), tenendo “da dove vieni”
  replace(hash) {
    try { history.replaceState(history.state, '', hash); } catch { location.replace(hash); return; }
    if (this.cur) this.cur.hash = hash;
    this.fresh = true;   // un’altra scheda parte dall’alto
    route();
  },
  label(h) {
    const p = String(h || '').replace(/^#\/?/, '').split('/');
    if (p[0] === 'sec') { const s = secById(p[1]); return s ? `Torna a “${s.title}”` : 'Indietro'; }
    if (p[0] === 'nb') { const n = nbById(p[1]); const g = n && p[2] ? groupsOf(n).find(x => x.id === p[2]) : null; return g ? `Torna a ${g.name}` : n ? `Torna a ${n.name}` : 'Indietro'; }
    const names = { pausa: 'Pausa', recenti: 'Sezioni recenti', misto: 'Sessione mista', ascolta: 'Ascolto a occhi chiusi', vie: 'Vie nervose', presenta: 'Presentazione', scaletta: 'Scaletta', quiz: 'Allenamento', pad: 'Blocco note', scores: 'Score clinici', viva: 'Interrogazione', papers: 'Articoli', raccolta: 'Raccolta', micro: 'Microbiologia', pharma: 'Farmacologia', anat: 'Atlante di anatomia', atlas: 'Atlante diagnostico', diary: 'Diario di tirocinio', examq: 'Domande d’esame', semei: 'Semeiotica', lab: 'Medicina di laboratorio', cases: 'Casi clinici', incomplete: 'Da completare', review: 'Ripasso', search: 'Cerca', calendar: 'Calendario', clinic: 'Note cliniche', glossary: 'Glossario', cards: 'Flashcard', pdfs: 'PDF', pdf: 'PDF', notebooks: 'Notebook', tag: p[1] ? `#${p[1]}` : 'Tag', exam: 'Simulazione' };
    return names[p[0]] ? `Torna a ${names[p[0]]}` : 'Indietro';
  },
  init() {
    // “Torna a…” e i link del percorso: se portano alla pagina di prima, si torna indietro davvero
    document.addEventListener('click', e => {
      const a = e.target.closest('a.back');
      if (!a || e.ctrlKey || e.metaKey || e.shiftKey || e.button > 0) return;
      const from = this.from();
      if (!from || this.key(a.getAttribute('href')) !== this.key(from)) return;
      e.preventDefault();
      history.back();
    });
  }
};
// sezioni del notebook nell’ordine in cui le vedi: macro-argomenti, sottoargomenti, poi le sciolte
function nbReadingOrder(nb) {
  const secs = secsOf(nb.id);
  const out = [];
  const seen = new Set();
  const add = list => list.forEach(s => { if (!seen.has(s.id)) { seen.add(s.id); out.push(s); } });
  const walk = g => { add(secs.filter(s => s.groupId === g.id)); subGroups(nb, g).forEach(walk); };
  topGroups(nb).forEach(walk);
  add(secs);
  return out;
}

/* ---------- Fonti: una per riga, i link diventano cliccabili ---------- */
const sourcesOf = r => (Array.isArray(r.sources) ? r.sources : (r.source ? [r.source] : [])).filter(x => String(x || '').trim());
function sourceLineHtml(t) {
  const re = /https?:\/\/[^\s<>"')\]]+/g;
  let out = '', last = 0, m;
  const s = String(t);
  while ((m = re.exec(s))) {
    out += esc(s.slice(last, m.index));
    let host = m[0];
    try { const u = new URL(m[0]); host = u.hostname.replace(/^www\./, '') + (u.pathname.length > 1 ? '/…' : ''); } catch { /* resta il testo */ }
    out += `<a href="${esc(m[0])}" target="_blank" rel="noopener noreferrer" title="${esc(m[0])}">${esc(host)} ↗</a>`;
    last = m.index + m[0].length;
  }
  return out + esc(s.slice(last));
}
function editSourcesSheet(list) {
  return new Promise(resolve => {
    const sh = openSheet(`
      <h2>Fonti</h2>
      <p class="sheet-sub">Una per riga: libro e capitolo, slide della lezione, linea guida, sito. I link restano cliccabili.</p>
      <label class="field"><span>Fonti</span>
        <textarea class="input" id="srcTa" rows="6" placeholder="Harrison, 21ª ed., cap. 270&#10;Slide della lezione del 12 novembre&#10;https://www.orpha.net/…">${esc(list.join('\n'))}</textarea></label>
      <div class="modal-actions">
        <button class="btn ghost" type="button" data-src-act="no">Annulla</button>
        <button class="btn primary" type="button" data-src-act="ok">Salva</button>
      </div>`, { label: 'Fonti', onClose: v => resolve(v === undefined ? null : v) });
    $('[data-src-act="no"]', sh.el).onclick = () => sh.close(null);
    $('[data-src-act="ok"]', sh.el).onclick = () => sh.close($('#srcTa', sh.el).value.split('\n').map(x => x.trim()).filter(Boolean));
    setTimeout(() => $('#srcTa', sh.el)?.focus(), 40);
  });
}
// risultato: { note } per segnarla, false per toglierla, null se annulli
function incompleteSheet(rec, what = 'sezione') {
  return new Promise(resolve => {
    const cur = rec.incomplete;
    const sh = openSheet(`
      <h2>${cur ? `${what === 'caso' ? 'Caso incompleto' : what === 'esame' ? 'Esame incompleto' : what === 'nota' ? 'Nota incompleta' : 'Sezione incompleta'}` : 'Segna come incompleta'}</h2>
      <p class="sheet-sub">Resta segnalata qui e nella pagina “Da completare” finché non la segni come completa.</p>
      <label class="field"><span>Cosa manca? Facoltativo</span>
        <textarea class="input" id="incTa" rows="3" placeholder="Es. letto solo il Robbins, manca la terapia">${esc(cur?.note || '')}</textarea></label>
      <div class="modal-actions">
        ${cur ? '<button class="btn ghost" type="button" data-inc="done">È completa</button>' : '<button class="btn ghost" type="button" data-inc="no">Annulla</button>'}
        <button class="btn primary" type="button" data-inc="ok">${cur ? 'Salva' : 'Segna incompleta'}</button>
      </div>`, { label: 'Incompleta', onClose: v => resolve(v === undefined ? null : v) });
    $('[data-inc="no"]', sh.el)?.addEventListener('click', () => sh.close(null));
    $('[data-inc="done"]', sh.el)?.addEventListener('click', () => sh.close(false));
    $('[data-inc="ok"]', sh.el).onclick = () => sh.close({ note: $('#incTa', sh.el).value.trim() });
    setTimeout(() => $('#incTa', sh.el)?.focus(), 40);
  });
}
async function toggleIncomplete(rec, save, what) {
  const r = await incompleteSheet(rec, what);
  if (r === null) return false;
  if (r === false) { delete rec.incomplete; toast('Segnata come completa'); }
  else { rec.incomplete = { note: r.note, since: rec.incomplete?.since || todayStr() }; toast('Segnata come incompleta'); }
  await save();
  return true;
}
const incompleteNote = r => (r.incomplete && r.incomplete.note ? r.incomplete.note : '');
// riquadro in fondo: fonti e stato di completezza
function sourcesBlockHtml(rec) {
  const list = sourcesOf(rec);
  return `
    <section class="fonti" aria-label="Fonti">
      <div class="fonti-head">
        <h3>Fonti</h3>
        <div class="inline">
          <button class="btn sm ghost" type="button" data-fonti="edit">${list.length ? 'Modifica' : 'Aggiungi una fonte'}</button>
          <button class="btn sm ghost ${rec.incomplete ? 'inc-on' : ''}" type="button" data-fonti="inc">${rec.incomplete ? '⚠ Incompleta' : 'Segna incompleta'}</button>
        </div>
      </div>
      ${list.length ? `<ol class="fonti-list">${list.map(t => `<li>${sourceLineHtml(t)}</li>`).join('')}</ol>` : '<p class="hint">Nessuna fonte. Aggiungila per ricordarti da dove viene e cosa hai già letto.</p>'}
      ${rec.incomplete ? `<p class="inc-line">⚠ Incompleta${incompleteNote(rec) ? `: ${esc(incompleteNote(rec))}` : ''} <span class="muted-inline">(dal ${esc(fmtDay(rec.incomplete.since))})</span></p>` : ''}
    </section>`;
}
function bindSourcesBlock(root, rec, save, what) {
  $('[data-fonti="edit"]', root)?.addEventListener('click', async () => {
    const list = await editSourcesSheet(sourcesOf(rec));
    if (!list) return;
    rec.sources = list;
    delete rec.source;
    await save();
    toast(list.length ? 'Fonti salvate' : 'Fonti tolte');
    route();
  });
  $('[data-fonti="inc"]', root)?.addEventListener('click', async () => { if (await toggleIncomplete(rec, save, what)) route(); });
}
function fmtDay(d) {
  if (!d) return '';
  const [y, m, dd] = String(d).split('-').map(Number);
  if (!y) return String(d);
  return new Date(y, m - 1, dd).toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric' });
}

