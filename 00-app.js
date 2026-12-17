/* =====================================================================
   v5.20: l’app Android (Kotlin) che fa girare il Notebook
   Sul sito e sul PC non fa niente: si attiva solo se c’è il ponte
   window.NotebookApp, che mette l’app (repository notebook-android).
   - dettatura con il riconoscimento vocale di Android (nella WebView quello del browser non c’è)
   - gomma della S Pen letta da Android (penErases in 01-base.js)
   - file scaricati (backup, esportazioni) nella cartella Download/Notebook del tablet
   - backup automatici in Download/Notebook/Backup automatici
   - PDF, immagini e testo da “Condividi” e “Apri con”
   - schermo acceso quando serve, tasto Indietro che chiude prima le finestre
   Questo file si carica per primo: le parti che usano il resto dell’app
   girano solo dopo l’avvio.
   ===================================================================== */
const NATIVE = (typeof window !== 'undefined' && window.NotebookApp) || null;

// gomma della penna letta da Android (vale anche a schermo intero e con la S Pen)
function nativePenErases() {
  if (!NATIVE) return false;
  try { return !!NATIVE.penErases(); } catch { return false; }
}

/* ---------- dettatura: stessi eventi del riconoscimento vocale del browser ---------- */
if (NATIVE) {
  const live = new Map();
  // numeri diversi in ogni finestra (Affianca è un’altra finestra con il suo ponte)
  let seq = Math.floor(Math.random() * 1e6) * 100;
  class NativeSpeechRecognition {
    constructor() {
      this.lang = 'it-IT';
      this.continuous = false;
      this.interimResults = false;
      this.maxAlternatives = 1;
      this.onstart = null;
      this.onresult = null;
      this.onerror = null;
      this.onend = null;
      this._id = 0;
      this._ls = {};
    }
    addEventListener(type, fn) { (this._ls[type] = this._ls[type] || []).push(fn); }
    removeEventListener(type, fn) { this._ls[type] = (this._ls[type] || []).filter(f => f !== fn); }
    _fire(type, ev) {
      const own = this[`on${type}`];
      try { if (typeof own === 'function') own.call(this, ev); } catch (e) { console.error(e); }
      (this._ls[type] || []).forEach(f => { try { f.call(this, ev); } catch (e) { console.error(e); } });
    }
    start() {
      if (this._id) throw new Error('La dettatura è già avviata');
      this._id = ++seq;
      live.set(this._id, this);
      NATIVE.speechStart(this._id, String(this.lang || 'it-IT'), !!this.interimResults, Math.max(1, Math.min(5, (this.maxAlternatives | 0) || 1)));
    }
    stop() { if (this._id) NATIVE.speechStop(this._id); }
    abort() { if (this._id) NATIVE.speechAbort(this._id); }
  }
  window.__nbSpeech = (id, type, data) => {
    const r = live.get(id);
    if (!r) {
      // non è di questa finestra: lo passo alle finestre interne (Affianca)
      document.querySelectorAll('iframe').forEach(f => { try { if (f.contentWindow && f.contentWindow.__nbSpeech) f.contentWindow.__nbSpeech(id, type, data); } catch { /* altra origine */ } });
      return;
    }
    if (type === 'start') r._fire('start', { type: 'start' });
    else if (type === 'result') {
      const alts = ((data && data.alts) || []).map(a => ({ transcript: String(a.t || ''), confidence: +a.c || 0 }));
      const res = alts.slice();
      res.isFinal = !!(data && data.final);
      res.item = i => res[i];
      const results = [res];
      results.item = i => results[i];
      r._fire('result', { type: 'result', resultIndex: 0, results });
    } else if (type === 'error') r._fire('error', { type: 'error', error: (data && data.error) || 'aborted', message: '' });
    else if (type === 'end') {
      live.delete(id);
      r._id = 0;
      r._fire('end', { type: 'end' });
    }
  };
  for (const k of ['SpeechRecognition', 'webkitSpeechRecognition']) {
    try { Object.defineProperty(window, k, { value: NativeSpeechRecognition, configurable: true, writable: true }); } catch { window[k] = NativeSpeechRecognition; }
  }

  /* ---------- schermo acceso (Wake Lock) ---------- */
  let held = 0;
  const wakeLock = {
    async request() {
      held++;
      try { NATIVE.keepScreenOn(true); } catch { /* niente */ }
      let released = false;
      return {
        type: 'screen',
        get released() { return released; },
        onrelease: null,
        addEventListener() {},
        removeEventListener() {},
        async release() {
          if (released) return;
          released = true;
          held = Math.max(0, held - 1);
          if (!held) { try { NATIVE.keepScreenOn(false); } catch { /* niente */ } }
        }
      };
    }
  };
  try { Object.defineProperty(navigator, 'wakeLock', { value: wakeLock, configurable: true }); } catch { /* resta quello della WebView */ }

  /* ---------- file scaricati: nella cartella Download/Notebook ---------- */
  const origClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    if (this.hasAttribute('download') && /^(blob|data):/i.test(this.href)) {
      NativeApp.saveHref(this.href, this.getAttribute('download') || 'file');
      return;
    }
    return origClick.call(this);
  };
  document.addEventListener('click', e => {
    const a = e.target && e.target.closest ? e.target.closest('a[download]') : null;
    if (!a || !/^(blob|data):/i.test(a.href)) return;
    e.preventDefault();
    NativeApp.saveHref(a.href, a.getAttribute('download') || 'file');
  }, true);

  /* ---------- tasto Indietro: prima chiudo la finestra aperta ---------- */
  let lastBack = null;
  window.__nbBack = () => {
    const mr = document.getElementById('modalRoot');
    const open = (mr && mr.firstElementChild) || document.querySelector('.overlay');
    if (!open) return false;
    // se la stessa finestra non si chiude con Esc, la seconda volta torno indietro
    if (lastBack && lastBack.el === open && Date.now() - lastBack.at < 2500) { lastBack = null; return false; }
    lastBack = { el: open, at: Date.now() };
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));
    return true;
  };
  window.__nbShare = () => { NativeApp.onShare(); };
}

const NativeApp = {
  on: !!NATIVE,
  booted: false,
  kick: false,
  sharing: false,
  bkBusy: false,
  KEY: 'nb-app-autobk',
  BK_DIR: 'Backup automatici',

  info() {
    try { return JSON.parse(NATIVE.info()); } catch { return { version: '', errors: [] }; }
  },
  where(p) { return String(p || '').split('/').filter(Boolean).join(' › '); },

  /* ---------- salvataggio di un file, a pezzi (anche backup grandi) ---------- */
  b64(blob) {
    return new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => resolve(String(fr.result).split(',')[1] || '');
      fr.onerror = () => reject(fr.error || new Error('Lettura non riuscita'));
      fr.readAsDataURL(blob);
    });
  },
  async saveBlob(blob, name, sub = '') {
    const id = NATIVE.fileOpen(String(name || 'file'), blob.type || 'application/octet-stream', sub);
    if (!id) throw new Error('Non riesco a creare il file nella cartella Download');
    const CH = 1536 * 1024;
    try {
      for (let off = 0; off < blob.size; off += CH) {
        const s = await this.b64(blob.slice(off, off + CH));
        if (!NATIVE.fileWrite(id, s)) throw new Error('Scrittura del file non riuscita: c’è spazio sul tablet?');
      }
    } catch (err) {
      NATIVE.fileClose(id, false);
      throw err;
    }
    const where = NATIVE.fileClose(id, true);
    if (!where) throw new Error('Salvataggio non riuscito');
    return where;
  },
  async saveHref(href, name) {
    try {
      const blob = await (await fetch(href)).blob();
      const where = await this.saveBlob(blob, name);
      toast(`Salvato in ${this.where(where)}`);
    } catch (err) {
      toast(err.message || 'Salvataggio non riuscito', 'err');
    }
  },

  /* ---------- Condividi e Apri con ---------- */
  readShared(i, size) {
    const parts = [];
    const CH = 1536 * 1024;
    for (let off = 0; off < size; off += CH) {
      const s = NATIVE.shareRead(i, off, CH);
      if (!s) break;
      const bin = atob(s);
      const u = new Uint8Array(bin.length);
      for (let k = 0; k < bin.length; k++) u[k] = bin.charCodeAt(k);
      parts.push(u);
    }
    return parts;
  },
  // metto quello che è arrivato dove lo mette il service worker col “Condividi” del sito: lo legge takeSharedFile
  async stageShare(waitMs = 0) {
    if (!NATIVE) return false;
    let st = NATIVE.shareState();
    const t0 = Date.now();
    while (st === 'busy' && Date.now() - t0 < waitMs) {
      await new Promise(r => setTimeout(r, 250));
      st = NATIVE.shareState();
    }
    if (st !== 'ready') return false;
    let m = null;
    try { m = JSON.parse(NATIVE.shareMeta() || 'null'); } catch { m = null; }
    if (!m || !('caches' in window)) { NATIVE.shareDone(); return false; }
    try {
      const cache = await caches.open('nb-share');
      const scope = new URL('./', location.href).href;
      const meta = { title: m.title || '', text: m.text || '', url: '', file: null, images: [] };
      const files = (m.files || []).map((f, i) => ({ ...f, i }));
      const imgs = files.filter(f => /^image\//.test(f.type || '')).slice(0, 20);
      const file = files.find(f => !/^image\//.test(f.type || ''));
      if (file) {
        meta.file = { name: file.name || 'condiviso.pdf', type: file.type || 'application/pdf' };
        const blob = new Blob(this.readShared(file.i, file.size), { type: meta.file.type });
        await cache.put(`${scope}__share/file`, new Response(blob, { headers: { 'Content-Type': meta.file.type } }));
      }
      for (let k = 0; k < imgs.length; k++) {
        meta.images.push({ name: imgs[k].name || `immagine-${k + 1}`, type: imgs[k].type });
        const blob = new Blob(this.readShared(imgs[k].i, imgs[k].size), { type: imgs[k].type });
        await cache.put(`${scope}__share/img${k}`, new Response(blob, { headers: { 'Content-Type': imgs[k].type } }));
      }
      await cache.put(`${scope}__share/meta`, new Response(JSON.stringify(meta), { headers: { 'Content-Type': 'application/json' } }));
    } finally {
      NATIVE.shareDone();
    }
    history.replaceState(null, '', `${location.pathname}?shared=1${location.hash}`);
    return true;
  },
  // arriva qualcosa mentre l’app è già aperta
  async onShare() {
    if (!this.booted) { this.kick = true; return; }
    if (this.sharing) return;
    this.sharing = true;
    try {
      if (!(await this.stageShare(60000))) return;
      const shared = await takeShared();
      route();
      sharedToast(shared);
    } catch (err) {
      toast(`Non riesco a leggere quello che hai condiviso: ${err.message || err}`, 'err');
    } finally {
      this.sharing = false;
    }
  },

  /* ---------- backup automatici ---------- */
  abState() { try { return JSON.parse(localStorage.getItem(this.KEY) || '{}') || {}; } catch { return {}; } },
  abSave(st) { try { localStorage.setItem(this.KEY, JSON.stringify(st)); } catch { /* niente */ } },
  stamp(d = new Date()) {
    const p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}.${p(d.getMinutes())}`;
  },
  // force: 'light' o 'full' (dal pulsante); senza, solo se è ora
  async autoBackup(force = '') {
    if (!NATIVE || this.bkBusy) return null;
    const st = this.abState();
    if (st.off && !force) return null;
    // con l’archivio vuoto (app appena installata) non faccio backup: spingerebbero via quelli buoni
    if (!state.sections.length && !state.notebooks.length) return null;
    const now = Date.now();
    const day = 86400000;
    const full = force === 'full' || (!force && now - (st.full || 0) > 7 * day);
    if (!force && !full && now - (st.light || 0) < 20 * 3600000) return null;
    this.bkBusy = true;
    try {
      const { blob } = await buildBackup(full);
      const name = `Notebook ${this.stamp()} ${full ? 'completo' : 'senza PDF'}.nbbackup`;
      const where = await this.saveBlob(blob, name, this.BK_DIR);
      NATIVE.filePrune(this.BK_DIR, full ? 'completo' : 'senza PDF', full ? 2 : 7);
      const st2 = this.abState();
      st2.light = now;
      if (full) st2.full = now;
      st2.last = { at: now, name: where.split('/').pop(), size: blob.size, full };
      delete st2.err;
      this.abSave(st2);
      DataGuard.markBackup();
      return st2.last;
    } catch (err) {
      const st2 = this.abState();
      st2.err = { at: now, msg: err.message || String(err) };
      this.abSave(st2);
      if (force) throw err;
      return null;
    } finally {
      this.bkBusy = false;
    }
  },

  /* ---------- Impostazioni → Backup e app ---------- */
  abText() {
    const st = this.abState();
    const when = t => new Date(t).toLocaleString('it-IT', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
    const bits = [];
    if (st.last) bits.push(`Ultimo: ${when(st.last.at)}, ${st.last.full ? 'completo' : 'senza PDF e audio'} (${fmtSize(st.last.size)}).`);
    else bits.push('Ancora nessun backup automatico.');
    if (st.err) bits.push(`L’ultimo tentativo non è riuscito (${when(st.err.at)}): ${st.err.msg}.`);
    bits.push('Tengo gli ultimi 7 giornalieri e gli ultimi 2 completi.');
    return bits.join(' ');
  },
  settingsHtml() {
    const inf = this.info();
    const st = this.abState();
    return `<section class="block" id="appBlock">
      <h2>App Android</h2>
      <p class="hint">Versione ${esc(inf.version || '')} dell’app${inf.device ? ` su ${esc(inf.device)}, Android ${esc(inf.android || '')}` : ''}. I dati stanno dentro l’app: Android non li cancella per fare spazio, solo se la disinstalli. I file che scarichi (backup, esportazioni) vanno in <b>Download › Notebook</b>. La dettatura usa il riconoscimento vocale di Android; la gomma della S Pen (tasto laterale tenuto premuto) la legge Android.</p>
      <label class="check"><input type="checkbox" id="abOn" ${st.off ? '' : 'checked'}><span>Backup automatico: ogni giorno senza PDF e audio, una volta alla settimana completo, in Download › Notebook › Backup automatici</span></label>
      <p class="hint" id="abInfo">${esc(this.abText())}</p>
      <div class="inline">
        <button class="btn sm" type="button" data-act="ab-light">Backup automatico adesso</button>
        <button class="btn sm ghost" type="button" data-act="ab-full">Anche completo</button>
      </div>
      ${(inf.errors || []).length ? `<details class="app-errs"><summary>Ultimi errori dell’app (${inf.errors.length})</summary><pre>${esc(inf.errors.join('\n'))}</pre><button class="btn sm ghost" type="button" data-act="ab-copy">Copia</button></details>` : ''}
    </section>`;
  },
  bindSettings() {
    const box = document.getElementById('appBlock');
    if (!box) return;
    const info = () => { const el = document.getElementById('abInfo'); if (el) el.textContent = this.abText(); };
    box.querySelector('#abOn')?.addEventListener('change', e => {
      const st = this.abState();
      if (e.target.checked) delete st.off; else st.off = true;
      this.abSave(st);
      toast(e.target.checked ? 'Backup automatici attivi' : 'Backup automatici spenti');
    });
    box.querySelectorAll('[data-act="ab-light"], [data-act="ab-full"]').forEach(b => b.addEventListener('click', async () => {
      const full = b.dataset.act === 'ab-full';
      const label = b.textContent;
      b.disabled = true;
      b.textContent = 'Preparo il backup…';
      try {
        const r = await this.autoBackup(full ? 'full' : 'light');
        if (r) toast(`Backup salvato in Download › Notebook › ${this.BK_DIR}`);
        else if (this.bkBusy) toast('C’è già un backup in corso');
        else toast('Niente da salvare: l’archivio è vuoto');
      } catch (err) {
        toast(err.message || 'Backup non riuscito', 'err');
      } finally {
        b.disabled = false;
        b.textContent = label;
        info();
      }
    }));
    box.querySelector('[data-act="ab-copy"]')?.addEventListener('click', async () => {
      const inf = this.info();
      const txt = `Notebook Android ${inf.version} · ${inf.device} · Android ${inf.android}\n${(inf.errors || []).join('\n')}`;
      try { await navigator.clipboard.writeText(txt); toast('Copiato'); } catch { toast('Non riesco a copiare', 'err'); }
    });
  },

  /* ---------- dopo l’avvio dell’app ---------- */
  start() {
    if (!NATIVE || this.booted) return;
    this.booted = true;
    document.documentElement.classList.add('native-app');
    if (this.kick) { this.kick = false; this.onShare(); }
    setTimeout(() => this.autoBackup(), 45000);
    setInterval(() => this.autoBackup(), 3 * 3600000);
  }
};
