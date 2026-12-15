'use strict';
(self.NB_FILE_VER = self.NB_FILE_VER || {})['09-cura.js'] = '5.13';
/* StudyHub Notebook — 09-cura.js
   v4.72: per i giorni in cui studiare costa fatica. “Come va oggi?” e la giornata no, la ripartenza
   dolce dopo una pausa, “Solo 5 minuti”, l’ascolto delle flashcard a occhi chiusi; e, per l’app,
   il registro degli errori e il controllo dell’app.
   I moduli si caricano in ordine (vedi index.html) e condividono le stesse variabili globali. */

/* =====================================================================
   Come va oggi: bene, così così, giornata no
   Il giorno si ricorda in un record sincronizzato (vale su telefono e tablet).
   Giornata no: niente flashcard nuove, restano solo le flashcard più fragili e una
   sezione; il resto va nei prossimi giorni, un po’ per giorno. Gli argomenti nuovi
   dei piani d’esame passano ai giorni successivi. La serie di giorni non si interrompe.
   ===================================================================== */
const ENERGY_ID = '_energy';
const ENERGY_LV = {
  ok: { t: 'Bene', ic: '☀' },
  meh: { t: 'Così così', ic: '⛅' },
  no: { t: 'Giornata no', ic: '🌧' }
};
const Energy = {
  rec() { return state.links.find(l => l.id === ENERGY_ID) || null; },
  today() { const r = this.rec(); return r && r.date === todayStr() ? r : null; },
  level() { return this.today()?.level || ''; },
  restart() { return !!this.today()?.restart; },
  newLimit(base) { const l = this.level(); return l === 'no' ? 0 : l === 'meh' ? Math.ceil(base / 2) : base; },
  keep() { return Math.max(3, Math.min(40, +S().careKeep || 10)); },
  async write(fn) {
    const today = todayStr();
    let r = this.rec();
    if (!r) r = { id: ENERGY_ID, kind: 'energy', notebookId: '_energy', created: Date.now() };
    if (r.date !== today) { r.date = today; r.level = ''; r.restart = false; r.undo = []; r.moved = null; }
    fn(r);
    await saveLink(r);
    return r;
  },
  async set(level) {
    const cur = this.today();
    if (cur && cur.level === level) return;
    // dalla giornata no a un’altra: torna tutto com’era
    if (cur && cur.level === 'no') await this.undoMoves('no');
    let moved = null;
    if (level === 'no') {
      moved = await gentleSpread({ keepCards: this.keep(), keepSecs: 1, days: 3, examNew: true });
      Stats.markGentle();
    }
    await this.write(r => {
      r.level = level;
      if (moved) { r.undo = [...(r.undo || []), { why: 'no', ...moved }]; r.moved = summaryOfMoves(r.undo); }
    });
  },
  async undoMoves(why = '') {
    const r = this.today();
    if (!r || !(r.undo || []).length) return 0;
    const keep = [], back = [];
    r.undo.forEach(u => (why && u.why !== why ? keep : back).push(u));
    let n = 0;
    for (const u of back.reverse()) n += await undoSpread(u);
    await this.write(x => { x.undo = keep; x.moved = keep.length ? summaryOfMoves(keep) : null; if (why === 'restart' || !why) x.restart = false; });
    return n;
  }
};
function summaryOfMoves(list) {
  const out = { cards: 0, secs: 0, exam: 0 };
  list.forEach(u => { out.cards += (u.cards || []).length; out.secs += (u.secs || []).length; out.exam += (u.preps || []).length; });
  return out;
}
// le flashcard più fragili prima: intervallo corto, sbagliate più volte
const fragility = (a, b) => (a.srs.interval || 0) - (b.srs.interval || 0) || (b.srs.lapses || 0) - (a.srs.lapses || 0) || a.srs.due - b.srs.due;
// i giorni di arrivo, uno per elemento, i primi elementi ai primi giorni
const spreadDays = (n, days) => Array.from({ length: n }, (_, i) => 1 + Math.min(days - 1, Math.floor((i * days) / Math.max(1, n))));
async function saveSectionsQuiet(list) {
  if (!list.length) return;
  const now = Date.now();
  list.forEach(s => { s.updated = now; });
  await DB.bulkPut('sections', list);
  list.forEach(sec => { const i = state.sections.findIndex(s => s.id === sec.id); if (i < 0) state.sections.push(sec); else state.sections[i] = sec; });
  updateBadge();
  scheduleSync();
}
// sposta in avanti quello che è in scadenza oggi, tenendo le cose più importanti; restituisce come annullarlo
async function gentleSpread({ keepCards = 10, keepSecs = 1, days = 3, examNew = false } = {}) {
  const today = todayStr();
  const now = Date.now();
  const out = { cards: [], secs: [], preps: [] };
  const due = state.cards.filter(c => !c.suspended && c.srs && c.srs.state === 'review' && c.srs.due <= now).sort(fragility);
  const rest = due.slice(keepCards);
  const dayOf = spreadDays(rest.length, days);
  rest.forEach((c, i) => {
    const prev = c.srs.due;
    postponeCard(c, addDays(today, dayOf[i]));
    out.cards.push([c.id, prev, c.srs.due]);
  });
  if (rest.length) await saveCards(rest);
  const secs = liveSecs().filter(isDue).sort((a, b) => sortDue(a, b) || (b.srs.lapses || 0) - (a.srs.lapses || 0));
  const restS = secs.slice(keepSecs);
  const dayS = spreadDays(restS.length, days);
  restS.forEach((s, i) => {
    const prev = s.srs.due;
    s.srs = { ...s.srs, due: addDays(today, dayS[i]) };
    out.secs.push([s.id, prev, s.srs.due]);
  });
  await saveSectionsQuiet(restS);
  if (examNew && typeof eqPrepOf === 'function') {
    const preps = state.links.filter(l => l.kind === 'examprep' && l.date && l.date > today);
    for (const p of preps) {
      if (p.plan && p.plan.pp && p.plan.pp.date === today) continue;
      let hasNew = false;
      try { const pl = eqStudyPlan(eqPriorities(p.subjKey), p); hasNew = !!pl && pl.studyN > 1 && pl.plan[0].items.some(it => it.type === 'new' && !it.done); } catch { hasNew = false; }
      if (!hasNew) continue;
      await planSave(p.subjKey, pl2 => {
        const pins = { ...(pl2.pins || {}) };
        Object.keys(pins).forEach(id => { if (pins[id] === today) pins[id] = addDays(today, 1); });
        pl2.pinsBefore = pl2.pins || {};
        pl2.pins = pins;
        pl2.pp = { date: today, what: 'new', how: 'day', auto: 1 };
      });
      out.preps.push(p.subjKey);
    }
  }
  return out;
}
async function undoSpread(u) {
  let n = 0;
  const cards = [];
  (u.cards || []).forEach(([id, prev, to]) => { const c = cardById(id); if (c && c.srs.state === 'review' && c.srs.due === to) { c.srs.due = prev; cards.push(c); } });
  if (cards.length) await saveCards(cards);
  const secs = [];
  (u.secs || []).forEach(([id, prev, to]) => { const s = secById(id); if (s && s.srs && s.srs.due === to) { s.srs = { ...s.srs, due: prev }; secs.push(s); } });
  await saveSectionsQuiet(secs);
  for (const key of u.preps || []) {
    const p = eqPrepOf(key);
    if (p && p.plan && p.plan.pp && p.plan.pp.date === todayStr() && p.plan.pp.auto) await planPostponeUndo(key);
  }
  n = cards.length + secs.length;
  return n;
}

/* =====================================================================
   v5.11: ripasso leggero, per quando ripetere è troppo
   📖 Riletta: il ripasso vero torna domani. 🎧 Ascoltata fino in fondo: vale come riletta.
   🔑 Mezzo ripasso (solo la scaletta a voce): torna fra metà del tempo che darebbe “Bene”.
   🕒 Rimanda: nessuno sforzo, scegli tu il giorno.
   Intervallo, facilità e storico dei ripassi restano com’erano: non è un ripasso vero.
   La giornata però conta per la serie. srs.lite = quante versioni leggere di fila,
   srs.reads = le ultime, srs.lp = com’era prima dell’ultima (per “Annulla”).
   ===================================================================== */
const LITE_HOW = {
  read: { ic: '📖', t: 'Riletta' },
  listen: { ic: '🎧', t: 'Ascoltata fino in fondo' },
  half: { ic: '🔑', t: 'Mezzo ripasso' },
  later: { ic: '🕒', t: 'Rimandata' }
};
const Lite = {
  can(sec) { return !!(sec && !sec.studyhub && !sec.archived && isDue(sec)); },
  // il mezzo ripasso: metà di quello che darebbe “Bene”, almeno 2 giorni (la riletta ne dà 1)
  halfDays(sec) { const good = nextSrs(sec.srs, 4).interval; return Math.max(2, Math.round(good / 2)); },
  count(sec) { return +(sec?.srs?.lite || 0); },
  canListen() { return !!(typeof canSpeak !== 'undefined' && canSpeak) || !!(typeof Voice !== 'undefined' && Voice.useGemini && Voice.useGemini()); },
  async apply(sec, how, day = null) {
    const before = JSON.parse(JSON.stringify(sec.srs || newSrs()));
    const today = todayStr();
    const snap = JSON.parse(JSON.stringify(before));
    delete snap.lp;
    const s = { ...snap };
    s.due = how === 'later' ? day : how === 'half' ? addDays(today, this.halfDays(sec)) : addDays(today, 1);
    if (how !== 'later') {
      s.lite = (+s.lite || 0) + 1;
      s.reads = [...(Array.isArray(s.reads) ? s.reads : []), { date: today, how }].slice(-30);
      Stats.addLite();
    }
    s.lp = snap;
    sec.srs = s;
    await saveSection(sec);
    return before;
  },
  async undo(sec, before) {
    sec.srs = before;
    await saveSection(sec);
    toast('Annullato: torna da ripassare come prima');
    route();
  },
  // il prossimo passo: nel ripasso si va alla sezione dopo, altrimenti si resta sugli appunti
  next(sec, how) {
    if (!state.fromReview) {
      if (location.hash.startsWith(`#/sec/${sec.id}`)) route(); else go(`#/sec/${sec.id}/read`);
      return;
    }
    const n = liveSecs().filter(isDue).sort(sortDue).find(x => x.id !== sec.id);
    if (!n) { state.liteSession = false; go('#/review'); return; }
    if (state.liteSession) {
      state.liteRead = n.id;
      if (how === 'listen' && this.canListen()) state.autoListen = n.id;
      go(`#/sec/${n.id}/read`);
    } else go(`#/sec/${n.id}/${defaultMode(n)}`);
  },
  async act(sec, how, { day = null, stay = false } = {}) {
    if (!this.can(sec)) { toast(sec && sec.studyhub ? 'Questa sezione la pianifica StudyHub' : 'Questa sezione oggi non è da ripassare'); return false; }
    if (how === 'later' && !day) { day = await pickPostponeDay(); if (!day) return false; }
    const before = await this.apply(sec, how, day);
    const L = LITE_HOW[how];
    const n = this.count(sec);
    const when = fmtDue(sec.srs.due);
    const msg = how === 'later' ? `${L.ic} Rimandata a ${when}`
      : `${L.ic} ${L.t}: il ripasso vero torna ${when}${n >= 3 ? `. È la ${n}ª volta di fila in versione leggera` : ''}`;
    toast(msg, '', { label: 'Annulla', fn: () => this.undo(sec, before) });
    if (!stay) this.next(sec, how);
    return true;
  },
  // il foglio con tutte le versioni leggere
  async sheet(sec) {
    if (!this.can(sec)) return;
    const half = this.halfDays(sec);
    const n = this.count(sec);
    const active = { key: 'active', label: n >= 3 ? `🧠 2 minuti attivi: 3 domande veloci (consigliato dopo ${n} versioni leggere di fila)` : '🧠 2 minuti attivi: 3 domande veloci' };
    const ch = await actionSheet(n >= 2 ? `Ripasso leggero (già ${n} volte di fila)` : 'Ripasso leggero', [
      ...(n >= 3 ? [active] : []),
      { key: 'read', label: '📖 Rileggila, poi segna “Riletta” · ripasso vero domani' },
      ...(this.canListen() ? [{ key: 'listen', label: '🎧 Ascoltala fino in fondo · vale come riletta' }] : []),
      { key: 'half', label: `🔑 Mezzo ripasso: ripeti a voce solo la scaletta · torna fra ${half} giorni` },
      { key: 'later', label: '🕒 Rimanda senza fare niente…' },
      { key: 'mark', label: '✓ L’ho già riletta (sul libro o altrove)' },
      ...(n >= 3 ? [] : [active])
    ]);
    if (!ch) return;
    if (ch === 'active') { activeSt = null; go(`#/attivo/${sec.id}`); return; }
    if (ch === 'read') { state.liteRead = sec.id; go(`#/sec/${sec.id}/read`); if (location.hash === `#/sec/${sec.id}/read`) route(); setTimeout(() => $('.lite-end')?.scrollIntoView({ block: 'nearest' }), 60); return; }
    if (ch === 'listen') { state.liteRead = sec.id; state.autoListen = sec.id; if (location.hash === `#/sec/${sec.id}/read`) route(); else go(`#/sec/${sec.id}/read`); return; }
    if (ch === 'half') { state.liteHalf = sec.id; go(`#/scaletta/sec/${sec.id}`); return; }
    if (ch === 'later') { await this.act(sec, 'later'); return; }
    if (ch === 'mark') await this.act(sec, 'read');
  },
  // sotto il titolo della sezione, quando è da ripassare
  headHtml(sec) {
    if (!this.can(sec)) return '';
    const n = this.count(sec);
    return `<div class="lite-row"><button type="button" class="btn sm lite-btn" data-act="lite" title="Non riesci a ripetere? Rileggi, ascolta, fai un mezzo ripasso o rimanda">🌧 Ripasso leggero</button>${n >= 2 ? `<span class="lite-n">già ${n} volte di fila in versione leggera</span>` : ''}${n >= 3 ? `<a class="btn sm" href="#/attivo/${sec.id}" title="3 domande veloci: il richiamo attivo fa ricordare più della rilettura">🧠 2 minuti attivi</a>` : ''}</div>`;
  },
  // in fondo agli appunti (in Leggi): resta in vista mentre rileggi, se l’hai scelto o è una giornata no
  readBarHtml(sec) {
    if (!this.can(sec) || !String(sec.md || '').trim()) return '';
    const sticky = state.liteRead === sec.id || Energy.level() === 'no' || Energy.restart();
    return `<div class="lite-end${sticky ? ' sticky' : ''}" role="group" aria-label="Riletta">
      <span class="lite-end-t">${this.count(sec) >= 3 ? `Già ${this.count(sec)} volte di fila solo in versione leggera: provi 2 minuti attivi?` : sticky ? 'Finito di rileggere?' : 'Oggi non riesci a ripeterla?'}</span>
      <span class="lite-end-b">
        ${this.count(sec) >= 3 ? `<a class="btn sm" href="#/attivo/${sec.id}">🧠 2 minuti</a>` : ''}
        <button type="button" class="btn sm primary" data-lite="read" title="Il ripasso vero torna domani">📖 Riletta</button>
        <button type="button" class="btn sm ghost" data-lite="more" title="Ascolto, mezzo ripasso, rimanda">Altro…</button>
      </span>
    </div>`;
  },
  bindRead(body, sec) {
    $$('[data-lite]', body).forEach(b => b.addEventListener('click', () => {
      if (b.dataset.lite === 'read') { b.disabled = true; this.act(sec, 'read').then(ok => { if (!ok) b.disabled = false; }); }
      else this.sheet(sec);
    }));
  },
  // sotto i pulsanti di valutazione (Presenta, Scaletta): “non ho ripetuto davvero”
  gradeRowHtml(sec, kinds) {
    if (!this.can(sec)) return '';
    const b = {
      read: '<button type="button" class="btn sm ghost" data-glite="read" title="Il ripasso vero torna domani">📖 Ho solo riletto · domani</button>',
      half: `<button type="button" class="btn sm ghost" data-glite="half" title="Hai ripetuto solo la scaletta: torna fra ${this.halfDays(sec)} giorni">🔑 Mezzo ripasso · ${this.halfDays(sec)} g</button>`
    };
    const list = kinds.filter(k => b[k]);
    return list.length ? `<div class="lite-grade"><span>Non era un ripasso vero?</span>${list.map(k => b[k]).join('')}</div>` : '';
  },
  // ascolto finito: vale come riletta (solo se oggi è da ripassare)
  async heard(sec, { quiet = false } = {}) {
    if (!this.can(sec)) return false;
    if (quiet) {
      const before = await this.apply(sec, 'listen');
      toast(`🎧 “${sec.title}” ascoltata: vale come riletta`, '', { label: 'Annulla', fn: () => this.undo(sec, before) });
      return true;
    }
    return this.act(sec, 'listen');
  }
};

/* =====================================================================
   v5.13: 🧠 2 minuti attivi. Dopo qualche versione leggera di fila, un richiamo attivo
   piccolo: 3 domande veloci (i cloze della sezione, altrimenti i titoli), con 2 minuti
   sul cronometro. Alla fine valuti com’è andata: Bene/Difficile… oppure “Mezzo ripasso”.
   ===================================================================== */
function activeItems(sec, n = 3) {
  const md = String(sec.md || '');
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const out = [];
  // 1) i cloze: la riga con un buco al posto del termine
  const cz = shuffle(clozeMatches(md).filter(m => splitHint(m.inner)[0].trim().length >= 2)).slice(0, n);
  cz.forEach(m => {
    const a = md.lastIndexOf('\n', m.start) + 1;
    let b = md.indexOf('\n', m.end); if (b < 0) b = md.length;
    const [term, hint] = splitHint(m.inner);
    let line = md.slice(a, m.start) + 'QQBUCOQQ' + md.slice(m.end, b);
    // una riga di tabella: “Intestazione: cella · …”, così si capisce di cosa si parla
    if (/^\s*\|/.test(line)) {
      const cells = t => t.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim());
      const rows = md.slice(0, a).split('\n');
      let k = rows.length - 1;
      while (k > 0 && /^\s*\|/.test(rows[k - 1])) k--;
      const head = k < rows.length - 1 || (k === rows.length - 1 && /^\s*\|/.test(rows[k])) ? cells(rows[k] || '') : [];
      const mine = cells(line);
      line = mine.map((c, i) => (head[i] && !/^[\s:|-]+$/.test(head[i]) && head.length === mine.length ? `**${head[i]}**: ${c}` : c)).join(' · ');
    }
    const q = renderMd(stripCloze(line.replace(/^\s*(?:[-*+]|\d+[.)]|#{1,6})\s+/, ''))).replace('QQBUCOQQ', `<span class="act-blank">${hint ? esc(hint) : '?'}</span>`);
    out.push({ kind: 'cz', q, a: esc(stripMarks(term)) });
  });
  // 2) i titoli: “di’ a voce cosa ricordi”
  if (out.length < n) {
    const lines = md.split('\n');
    const heads = shuffle(parseMdHeadings(md).filter(h => h.bodyLines > 0)).slice(0, n - out.length);
    heads.forEach(h => {
      const body = lines.slice(h.line + 1, Math.min(h.endLine, h.line + 14)).join('\n').trim();
      out.push({ kind: 'h', q: `Di’ a voce cosa ricordi di <b>${esc(h.title)}</b>`, a: renderMd(stripCloze(body).slice(0, 700)) });
    });
  }
  if (!out.length) out.push({ kind: 'h', q: `Di’ a voce i punti principali di <b>${esc(sec.title)}</b>`, a: renderMd(stripCloze(md).slice(0, 700)) });
  return out;
}
let activeSt = null;
let activeOff = null;
function viewActive(id) {
  if (activeOff) activeOff();
  const sec = secById(id);
  if (!sec) return notFound('Questa sezione');
  if (!activeSt || activeSt.id !== id) activeSt = { id, items: activeItems(sec), i: 0, open: false, t0: Date.now() };
  const st = activeSt;
  const done = st.i >= st.items.length;
  const it = done ? null : st.items[st.i];
  setView(`<div class="act">
    <div class="back-row"><a class="back" href="#/sec/${sec.id}/read">${esc(sec.title)}</a></div>
    <header class="page-head"><div><h1>🧠 2 minuti attivi</h1><p class="lede">${esc(sec.title)} · ${done ? 'fatto' : `domanda ${st.i + 1} di ${st.items.length}`}</p></div>
      <span class="act-timer" id="actTimer" aria-label="Tempo">2:00</span></header>
    ${done ? `
      <div class="act-card"><h2>Fatto</h2><p>Hai richiamato la sezione invece di rileggerla: è il ripasso che fa ricordare di più. Com’è andata?</p></div>
      <div id="actGrade"></div>` : `
      <article class="act-card notes" aria-live="polite">
        <div class="act-q">${it.q}</div>
        ${st.open ? `<hr class="fsep"><div class="act-a">${it.a}</div>` : ''}
      </article>
      <div class="study-actions act-acts">
        ${st.open ? `<button type="button" class="btn primary big" data-act-k="next">${st.i + 1 < st.items.length ? 'Avanti ▸' : 'Fine'}</button>` : '<button type="button" class="btn primary big" data-act-k="open">Mostra la risposta</button>'}
      </div>
      <p class="hint">${it.kind === 'cz' ? 'Prova a dire il termine che manca prima di guardare.' : 'Dillo a voce, anche solo i punti principali, poi controlla.'}</p>`}
  </div>`);
  const timer = $('#actTimer');
  const tick = () => {
    const left = Math.max(0, 120 - Math.floor((Date.now() - st.t0) / 1000));
    if (timer) { timer.textContent = left ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : 'Tempo!'; timer.classList.toggle('over', !left); }
  };
  tick();
  const ti = setInterval(tick, 1000);
  const again = () => viewActive(id);
  $('#view .act').addEventListener('click', e => {
    const b = e.target.closest('[data-act-k]');
    if (!b) return;
    if (b.dataset.actK === 'open') st.open = true;
    else { st.i++; st.open = false; }
    again();
  });
  const onKey = e => {
    if (isTyping() || $('#modalRoot').children.length || done) return;
    if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowRight') { e.preventDefault(); $('[data-act-k]')?.click(); }
  };
  document.addEventListener('keydown', onKey);
  const off = () => { clearInterval(ti); document.removeEventListener('keydown', onKey); if (activeOff === off) activeOff = null; };
  activeOff = off;
  addCleanup(() => { off(); if (location.hash.indexOf(`#/attivo/${id}`) !== 0) activeSt = null; });
  if (done) gradeBar(sec, $('#actGrade'), { mode: 'attivo', lite: ['half'] });
}

/* ---------- le poche cose di oggi (giornata no e ripartenza) ---------- */
const minsTxt = m => { const n = Math.max(1, Math.round(m)); return `circa ${n} min`; };
function examTodayPick() {
  const today = todayStr();
  const preps = state.links.filter(l => l.kind === 'examprep' && l.date && l.date > today && eqOfSubj(l.subjKey).length).sort((a, b) => a.date.localeCompare(b.date));
  for (const p of preps.slice(0, 2)) {
    let pl = null;
    try { pl = eqStudyPlan(eqPriorities(p.subjKey), p); } catch { pl = null; }
    if (!pl) continue;
    const items = pl.plan[0].items.filter(it => it.o);
    const rev = items.find(it => !it.done && (it.type === 'rev' || it.type === 'weak' || it.type === 'ol'));
    if (rev) return { kind: 'rev', key: p.subjKey, o: rev.o, done: false };
    const nw = items.find(it => !it.done && it.type === 'new' && it.o.secs.length);
    if (nw) return { kind: 'new', key: p.subjKey, o: nw.o, done: false };
    const dn = items.find(it => it.done);
    if (dn) return { kind: 'rev', key: p.subjKey, o: dn.o, done: true };
  }
  return null;
}
function careItems() {
  const out = [];
  const cc = cardCounts(state.cards);
  const old = cc.r + cc.l;
  if (old) out.push({ t: 'Le flashcard più fragili', s: `quelle che rischi di dimenticare · ${minsTxt(old * 0.3)}`, acts: [['Inizia', '#/study/all/ripassa', 'primary'], ['🎧 A occhi chiusi', '#/ascolta/all', ''], ['🃏 Sfoglia', '#/sfoglia/all', '']] });
  else if (state.cards.some(c => c.srs && c.srs.state === 'review')) out.push({ t: 'Flashcard', s: 'per oggi non ce n’è da ripassare', done: true });
  const sec = liveSecs().filter(isDue).sort(sortDue)[0];
  if (sec) out.push({ t: `Rivedi “${sec.title}”`, s: 'a diapositive, un pezzo alla volta, oppure solo rileggila: il ripasso vero torna domani', acts: [['Apri', `#/presenta/sec/${sec.id}`, out.length ? '' : 'primary'], ['📖 Rileggi', `#/sec/${sec.id}/read`, '']] });
  const ex = typeof eqPrepOf === 'function' ? examTodayPick() : null;
  if (ex) {
    const q = ex.o.x.q.length > 70 ? `${ex.o.x.q.slice(0, 69)}…` : ex.o.x.q;
    if (ex.done) out.push({ t: `Esame: ${q}`, s: 'già fatto oggi', done: true });
    else if (ex.kind === 'rev') out.push({ t: `Ripeti a voce: ${q}`, s: 'segui solo la scaletta, anche a occhi chiusi', acts: [['Ripeti', `#/scaletta/eq/${ex.o.x.id}`, out.length ? '' : 'primary']] });
    else out.push({ t: `Esame: dai un’occhiata a “${q}”`, s: 'solo le prime diapositive: il resto domani', acts: [['Apri', `#/presenta/sec/${ex.o.secs[0].id}`, out.length ? '' : 'primary']] });
  }
  return out.slice(0, 3);
}
function careListHtml(items) {
  if (!items.length) return '<p class="care-s">Non c’è niente in scadenza: puoi anche solo riposare.</p>';
  return `<ol class="care-list">${items.map(it => `
    <li class="${it.done ? 'done' : ''}">
      <span class="care-it"><b>${esc(it.t)}</b><small>${esc(it.s)}</small></span>
      ${it.done ? '<span class="care-ok" aria-label="Fatto">✓</span>' : `<span class="care-acts">${(it.acts || []).map(([l, h, c]) => `<a class="btn sm ${c}" href="${h}">${l}</a>`).join('')}</span>`}
    </li>`).join('')}</ol>`;
}

/* ---------- Ripartenza dolce: dopo qualche giorno di pausa, non un muro di arretrati ---------- */
const Restart = {
  SEEN: 'nb-restart-seen',
  check() {
    const today = todayStr();
    if (Energy.restart() || Energy.level() === 'no') return null;
    try { if (localStorage.getItem(this.SEEN) === today) return null; } catch { /* niente */ }
    const st = statsMerged().d || {};
    if ((st[today]?.r || 0) >= 8) return null;
    let last = null;
    for (let i = 1; i <= 90; i++) { const d = addDays(today, -i); if (dayCounts(st[d])) { last = d; break; } }
    if (!last) return null;
    const gap = dayDiff(last, today) - 1;
    if (gap < 2) return null;
    const now = Date.now();
    const dueCards = state.cards.filter(c => !c.suspended && c.srs && c.srs.state === 'review' && c.srs.due <= now).length;
    const dueSecs = liveSecs().filter(isDue).length;
    if (dueCards < 20 && dueSecs < 3) return null;
    return { gap, last, dueCards, dueSecs };
  },
  html(r) {
    return `<section class="care-card restart" aria-label="Ripartenza">
      <p class="care-k">Bentornata</p>
      <h2>Ripartiamo piano</h2>
      <p class="care-s">Sono passati ${r.gap} giorni. Niente muro di arretrati: oggi tre cose al massimo, il resto lo distribuisco sui prossimi giorni, un po’ per giorno.</p>
      <label class="check care-chk"><input type="checkbox" id="rsProtect" checked><span>Non stavo bene: quei giorni non interrompono la serie</span></label>
      <div class="inline care-btns">
        <button class="btn primary" type="button" data-care="restart-ok">Va bene, ripartiamo</button>
        <button class="btn ghost" type="button" data-care="restart-no">Preferisco vedere tutto</button>
      </div>
    </section>`;
  },
  async accept(r, protect) {
    const moved = await gentleSpread({ keepCards: Math.max(Energy.keep(), 15), keepSecs: 1, days: Math.min(5, Math.max(3, r.gap)), examNew: false });
    if (protect) for (let i = 1; i <= r.gap; i++) Stats.markGentle(addDays(todayStr(), -i));
    await Energy.write(x => {
      x.restart = true;
      if (!x.level) x.level = 'meh';
      x.undo = [...(x.undo || []), { why: 'restart', ...moved }];
      x.moved = summaryOfMoves(x.undo);
    });
    try { localStorage.setItem(this.SEEN, todayStr()); } catch { /* niente */ }
  },
  dismiss() { try { localStorage.setItem(this.SEEN, todayStr()); } catch { /* niente */ } }
};

/* ---------- in cima alla pagina dei notebook ---------- */
function careHome() {
  const r = Restart.check();
  if (r) return { html: Restart.html(r), hideNow: true, restart: r };
  const lv = Energy.level();
  const micro = '<button class="btn sm" type="button" data-care="micro" title="Quando è difficile cominciare: una cosa piccola, poi puoi fermarti">⏱ Solo 5 minuti</button>';
  if (lv === 'no' || Energy.restart()) {
    const t = Energy.today();
    const mv = t?.moved;
    const moved = mv && (mv.cards || mv.secs || mv.exam)
      ? `Ho spostato nei prossimi giorni ${[mv.cards ? `${mv.cards} ${mv.cards === 1 ? 'flashcard' : 'flashcard'}` : '', mv.secs ? `${mv.secs} ${mv.secs === 1 ? 'sezione' : 'sezioni'}` : '', mv.exam ? 'gli argomenti nuovi dell’esame' : ''].filter(Boolean).join(', ')}.`
      : '';
    const no = lv === 'no';
    return {
      hideNow: true,
      html: `<section class="care-card ${no ? 'no' : 'restart'}" aria-label="${no ? 'Giornata no' : 'Ripartenza'}">
        <p class="care-k">${no ? `${ENERGY_LV.no.ic} Giornata no` : 'Ripartenza'}</p>
        <h2>${no ? 'Oggi basta poco' : 'Oggi solo questo'}</h2>
        <p class="care-s">${no ? 'Ho tenuto solo quello che serve per non perdere il filo dei ripassi. La serie di giorni non si interrompe.' : 'Le cose più importanti per riprendere il ritmo. Il resto arriva nei prossimi giorni, un po’ alla volta.'}</p>
        ${careListHtml(careItems())}
        ${no ? '<p class="care-s soft">Anche niente va bene: riposare fa parte dello studio.</p>' : ''}
        <div class="inline care-btns">${micro}<button class="btn sm ghost" type="button" data-care="lowstim" aria-pressed="${!!S().lowStim}" title="Testo più grande, niente numeri e animazioni">${S().lowStim ? 'Vista normale' : 'Vista più tranquilla'}</button><button class="btn sm ghost" type="button" data-care="level">${no ? 'Come va? Cambia' : 'Cambia'}</button>${moved ? '<button class="btn sm ghost" type="button" data-care="undo">Rimetti tutto com’era</button>' : ''}</div>
        ${moved ? `<p class="hint care-moved">${esc(moved)}</p>` : ''}
      </section>`
    };
  }
  if (!lv) {
    if (S().askEnergy === false) return { hideNow: false, html: `<div class="care-row">${micro}</div>` };
    return {
      hideNow: false,
      html: `<div class="care-ask" role="group" aria-label="Come va oggi?">
        <span class="care-q">Come va oggi?</span>
        ${Object.entries(ENERGY_LV).map(([k, v]) => `<button class="btn sm care-lv lv-${k}" type="button" data-care-lv="${k}"><span aria-hidden="true">${v.ic}</span> ${v.t}</button>`).join('')}
        ${micro}
        <button class="btn sm ghost care-x" type="button" data-care="noask" title="Non chiedermelo più (si riattiva in Impostazioni → Giornate difficili)" aria-label="Non chiedermelo più">✕</button>
      </div>`
    };
  }
  return {
    hideNow: false,
    html: `<div class="care-row">
      <span class="care-today">Oggi: <span aria-hidden="true">${ENERGY_LV[lv].ic}</span> ${ENERGY_LV[lv].t.toLowerCase()}${lv === 'meh' ? ' · metà delle flashcard nuove' : ''}</span>
      ${micro}<button class="btn sm ghost" type="button" data-care="level">Cambia</button>
    </div>`
  };
}
function bindCareHome(info) {
  const root = $('#view');
  const again = () => { const y = window.scrollY; route(); window.scrollTo(0, y); };
  root.querySelectorAll('[data-care-lv]').forEach(b => b.addEventListener('click', async () => {
    b.disabled = true;
    const lv = b.dataset.careLv;
    await Energy.set(lv);
    if (lv === 'no') toast('Giornata no: oggi solo l’essenziale');
    again();
  }));
  root.querySelectorAll('[data-care]').forEach(b => b.addEventListener('click', async () => {
    const k = b.dataset.care;
    if (k === 'micro') { Micro.open(); return; }
    if (k === 'lowstim') { S().lowStim = !S().lowStim; Settings.save(); applyTheme(); updateBadge(); again(); return; }
    if (k === 'noask') { S().askEnergy = false; Settings.save(); again(); toast('Non te lo chiedo più: lo riattivi in Impostazioni → Giornate difficili'); return; }
    if (k === 'level') {
      const cur = Energy.level();
      const ch = await actionSheet('Come va oggi?', Object.entries(ENERGY_LV).map(([key, v]) => ({ key, label: `${v.ic} ${v.t}${key === cur ? ' ✓' : ''}` })));
      if (!ch || ch === cur) return;
      await Energy.set(ch);
      if (cur === 'no') toast('Fatto: quello che avevo spostato è tornato a oggi');
      again();
      return;
    }
    if (k === 'undo') {
      const n = await Energy.undoMoves();
      toast(n ? 'Fatto: tutto è tornato a oggi' : 'Niente da rimettere: era già cambiato');
      again();
      return;
    }
    if (k === 'restart-ok' && info.restart) {
      b.disabled = true;
      await Restart.accept(info.restart, !!$('#rsProtect')?.checked);
      again();
      return;
    }
    if (k === 'restart-no') { Restart.dismiss(); again(); }
  }));
}

/* =====================================================================
   Solo 5 minuti: la cosa più piccola e utile da fare adesso
   ===================================================================== */
const Micro = {
  options() {
    const out = [];
    const cc = cardCounts(state.cards);
    if (cc.l || cc.r) out.push({ t: 'Qualche flashcard', s: 'quelle in scadenza: quando suona il timer ti fermi', href: '#/study/all/ripassa', goal: 'Qualche flashcard' });
    const ex = typeof eqPrepOf === 'function' ? examTodayPick() : null;
    if (ex && !ex.done) {
      const q = ex.o.x.q.length > 60 ? `${ex.o.x.q.slice(0, 59)}…` : ex.o.x.q;
      if (ex.kind === 'rev') out.push({ t: `Ripeti a voce: ${q}`, s: 'solo la scaletta, per l’esame', href: `#/scaletta/eq/${ex.o.x.id}`, goal: `Scaletta: ${q}` });
      else out.push({ t: `Comincia “${q}”`, s: 'le prime diapositive e basta', href: `#/presenta/sec/${ex.o.secs[0].id}`, goal: q });
    }
    const due = liveSecs().filter(isDue).sort(sortDue)[0];
    if (due) out.push({ t: `Rivedi “${due.title}”`, s: 'a diapositive, un pezzo alla volta', href: `#/presenta/sec/${due.id}`, goal: due.title });
    const r = Resume.target();
    if (r && (!due || r.sec.id !== due.id)) out.push({ t: `Continua “${r.sec.title}”`, s: 'da dove eri rimasta', href: '#/resume', goal: r.sec.title });
    if (cc.l || cc.r) out.push({ t: 'Ascolta le flashcard a occhi chiusi', s: 'rispondi a mente, anche sdraiata', href: '#/ascolta/all', goal: 'Flashcard a voce' });
    if (out.length < 2) {
      const studied = liveSecs().filter(s => s.srs && (s.srs.history || []).length && !s.studyhub);
      const pick = studied.length ? studied[Math.floor(Math.random() * studied.length)] : liveSecs()[0];
      if (pick && !out.some(o => o.href.endsWith(pick.id))) out.push({ t: `Rivedi “${pick.title}”`, s: 'una sezione già studiata, a diapositive', href: `#/presenta/sec/${pick.id}`, goal: pick.title });
    }
    return out.slice(0, 4);
  },
  open() {
    if ($('#modalRoot').children.length) return;
    const opts = this.options();
    if (!opts.length) { toast('Non c’è ancora niente da studiare: importa qualche appunto'); return; }
    const sh = openSheet(`
      <h2>⏱ Solo 5 minuti</h2>
      <p class="sheet-sub">Scegli una cosa piccola. Dopo 5 minuti te lo dico io: puoi fermarti lì, ed è già tanto.</p>
      <ul class="list pick-list micro-list">${opts.map((o, i) => `<li><button type="button" class="row ${i === 0 ? 'micro-first' : ''}" data-mi="${i}"><span class="row-main"><span class="row-title">${esc(o.t)}</span><span class="row-sub">${esc(o.s)}${i === 0 ? ' · consigliata' : ''}</span></span></button></li>`).join('')}</ul>
      <div class="modal-actions"><button class="btn ghost" type="button" data-mi="no">Non adesso</button></div>`, { label: 'Solo 5 minuti' });
    sh.el.addEventListener('click', e => {
      const b = e.target.closest('[data-mi]');
      if (!b) return;
      sh.close(null);
      if (b.dataset.mi === 'no') return;
      const o = opts[+b.dataset.mi];
      if (o) Focus.startMicro(o.goal, o.href);
    });
  }
};

/* =====================================================================
   Ascolto a occhi chiusi: le flashcard lette a voce
   Domanda, qualche secondo per rispondere a mente, risposta. Poi tocchi la metà
   destra dello schermo se la sapevi, la sinistra se no (o le frecce della tastiera).
   ===================================================================== */
let listenSt = null;
const LS_WAITS = [3, 5, 8, 12];
function lsText(md, hideCloze) {
  let t = String(md || '');
  if (hideCloze) t = t.replace(clozeRe(), ' … ');
  t = plainText(t, 8000)
    .replace(/\[immagine\]/g, ' ')
    .replace(/[→⇒⟶➔]/g, ', quindi, ')
    .replace(/↑/g, ' aumento ').replace(/↓/g, ' riduzione ')
    .replace(/±/g, ' più o meno ').replace(/≈|~/g, ' circa ')
    .replace(/\s*\/\s*/g, ' / ')
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;:])/g, '$1')
    .replace(/,\s*,/g, ',')
    .trim();
  return t;
}
const lsOk = c => c && !c.suspended && c.type !== 'occlusion' && lsText(c.front, true).length >= 2 && lsText(c.back, false).length >= 1;
function lsNewState(scope, solo) {
  const now = Date.now();
  const cards = scopeCards(scope).filter(lsOk);
  let queue;
  if (solo) {
    const last = c => { const h = c.srs.history || []; return h.length ? h[h.length - 1].at : 0; };
    queue = cards.filter(c => c.srs.state === 'review').sort((a, b) => last(b) - last(a)).slice(0, 25).map(c => c.id);
  } else queue = cards.filter(c => c.srs.state === 'review' && c.srs.due <= now).sort((a, b) => a.srs.due - b.srs.due).map(c => c.id);
  return { scope, solo, queue, done: 0, cur: null, phase: 'idle', running: false, token: 0, gradeRes: null, skipRes: null, wake: null };
}
function lsPick() {
  const st = listenSt;
  if (st.cur) { const c = cardById(st.cur); if (lsOk(c)) return c; st.cur = null; }
  const now = Date.now();
  if (!st.solo) {
    const lrn = scopeCards(st.scope).filter(c => lsOk(c) && (c.srs.state === 'learning' || c.srs.state === 'relearning') && c.srs.due <= now).sort((a, b) => a.srs.due - b.srs.due)[0];
    if (lrn) return lrn;
  }
  while (st.queue.length) {
    const c = cardById(st.queue[0]);
    if (lsOk(c) && (st.solo || (c.srs.state === 'review' && c.srs.due <= now))) return c;
    st.queue.shift();
  }
  return null;
}
function lsChunks(text) {
  const out = [];
  const parts = String(text).split(/(?<=[.;:!?])\s+/);
  let cur = '';
  parts.forEach(p => {
    if ((cur + ' ' + p).trim().length > 200 && cur) { out.push(cur.trim()); cur = p; }
    else cur = `${cur} ${p}`;
  });
  if (cur.trim()) out.push(cur.trim());
  return out.flatMap(x => (x.length > 260 ? x.match(/.{1,240}(\s|$)/g) || [x] : [x]));
}
function lsSay(text, token) {
  return new Promise(resolve => {
    const st = listenSt;
    if (!text || !st || st.token !== token) { resolve(); return; }
    const rate = Math.max(0.6, Math.min(2, +(S().ttsRate || 1)));
    const viaSystem = () => {
      if (!canSpeak) { setTimeout(resolve, Math.min(9000, 1200 + text.length * 55)); return; }
      const parts = lsChunks(text);
      let i = 0;
      const voice = S().ttsSystemVoice ? speechSynthesis.getVoices().find(v => v.name === S().ttsSystemVoice) : null;
      const next = () => {
        clearTimeout(safety);
        if (!listenSt || listenSt.token !== token || i >= parts.length) { resolve(); return; }
        const part = parts[i++];
        const u = new SpeechSynthesisUtterance(part);
        u.lang = 'it-IT';
        u.rate = rate;
        if (voice) u.voice = voice;
        u.onend = next;
        u.onerror = next;
        // alcuni Android non avvisano quando finiscono: vado avanti comunque
        safety = setTimeout(next, 4000 + (part.length * 110) / rate);
        speechSynthesis.speak(u);
      };
      let safety = 0;
      speechSynthesis.cancel();
      next();
    };
    if (Voice.useGemini()) Voice.play(text, rate).then(resolve, () => viaSystem());
    else viaSystem();
  });
}
function lsWait(ms, token) {
  return new Promise(resolve => {
    const st = listenSt;
    const t = setTimeout(() => { if (st) st.skipRes = null; resolve(); }, ms);
    st.skipRes = () => { clearTimeout(t); st.skipRes = null; resolve(); };
    st.waitTok = token;
  });
}
function lsStop() {
  if (!listenSt) return;
  listenSt.running = false;
  listenSt.token++;
  try { Voice.stop(); } catch { /* niente */ }
  if (canSpeak) speechSynthesis.cancel();
  if (listenSt.skipRes) listenSt.skipRes();
  if (listenSt.gradeRes) { const r = listenSt.gradeRes; listenSt.gradeRes = null; r(null); }
}
async function lsGrade(c, g) {
  c.srs = scheduleCard(c.srs, g);
  if (c.srs.lapses >= LEECH && !tagsOf(c).includes(LEECH_TAG)) c.tags = [...tagsOf(c), LEECH_TAG];
  await saveCard(c);
  Stats.addReview();
  CardReminder.schedule();
}
async function lsLoop() {
  const st = listenSt;
  if (!st) return;
  const token = ++st.token;
  st.running = true;
  try { if (navigator.wakeLock && !st.wake) st.wake = await navigator.wakeLock.request('screen'); } catch { st.wake = null; }
  const alive = () => listenSt === st && st.running && st.token === token;
  while (alive()) {
    const c = lsPick();
    if (!c) {
      st.phase = 'end'; st.cur = null; lsPaint();
      await lsSay(st.done ? 'Fatto. Per ora è tutto.' : 'Non ci sono flashcard da ripassare adesso.', token);
      st.running = false; lsPaint();
      break;
    }
    st.cur = c.id;
    st.phase = 'q'; lsPaint();
    await lsSay(lsText(c.front, true), token);
    if (!alive()) break;
    st.phase = 'wait'; lsPaint();
    await lsWait((+S().listenWait || 5) * 1000, token);
    if (!alive()) break;
    st.phase = 'a'; lsPaint();
    await lsSay(lsText(c.back, false), token);
    if (!alive()) break;
    if (st.solo) {
      await lsWait(1800, token);
      if (!alive()) break;
      st.queue = st.queue.filter(id => id !== c.id);
      st.cur = null; st.done++;
      continue;
    }
    st.phase = 'grade'; lsPaint();
    const g = await new Promise(res => { st.gradeRes = res; });
    st.gradeRes = null;
    if (!alive() || !g) break;
    if (g === 'repeat') continue;
    if (g !== 'skip') {
      await lsGrade(c, g);
      try { navigator.vibrate?.(g === 'good' ? 25 : [20, 50, 20]); } catch { /* niente */ }
      st.done++;
    }
    st.queue = st.queue.filter(id => id !== c.id);
    if (g === 'skip') st.queue.push(c.id);
    st.cur = null;
  }
  if (listenSt === st && !st.running && st.wake) { try { st.wake.release(); } catch { /* niente */ } st.wake = null; }
}
const LS_PHASE = { idle: 'Pronta quando vuoi', q: 'Domanda', wait: 'Rispondi a mente…', a: 'Risposta', grade: 'La sapevi?', end: 'Fatto' };
function lsPaint() {
  const st = listenSt;
  const box = $('#lsStage');
  if (!st || !box) return;
  const c = st.cur ? cardById(st.cur) : null;
  const ph = st.phase;
  box.dataset.phase = ph;
  $('#lsPhase').textContent = st.running || ph === 'end' ? LS_PHASE[ph] : st.phase === 'idle' ? LS_PHASE.idle : 'In pausa';
  $('#lsQ').textContent = c && ph !== 'end' ? lsText(c.front, true) : '';
  $('#lsA').textContent = c && (ph === 'a' || ph === 'grade') ? lsText(c.back, false) : '';
  $('#lsDone').textContent = st.done ? `${st.done} ${st.solo ? (st.done === 1 ? 'ascoltata' : 'ascoltate') : (st.done === 1 ? 'fatta' : 'fatte')}` : '';
  const pads = $('#lsPads');
  if (pads) pads.classList.toggle('on', ph === 'grade');
  const go2 = $('[data-ls="go"]');
  if (go2) { go2.textContent = st.running ? '⏸ Pausa' : ph === 'end' ? '↺ Ricomincia' : ph === 'idle' ? '▶ Inizia' : '▶ Riprendi'; go2.classList.toggle('primary', !st.running); }
}
function viewListen(scope = 'all', mode = '') {
  scope = scope || 'all';
  const solo = mode === 'solo';
  if (listenSt) lsStop();
  if (!listenSt || listenSt.scope !== scope || listenSt.solo !== solo || listenSt.phase === 'end') listenSt = lsNewState(scope, solo);
  const st = listenSt;
  st.phase = st.cur ? 'paused' : 'idle';
  const any = !!lsPick();
  const dim = !!S().listenDim;
  const wait = +S().listenWait || 5;
  setView(`
    <a class="back" href="${scopeBack(scope)}">${esc(scope === 'all' ? 'Flashcard' : scopeTitle(scope))}</a>
    <div class="listen ${dim ? 'dim' : ''}">
      <header class="page-head"><div><h1>Ascolto a occhi chiusi</h1>
        <p class="lede">${esc(scope === 'all' ? (solo ? 'Le flashcard ripassate di recente, solo da ascoltare' : 'Le flashcard in scadenza') : scopeTitle(scope))}${solo ? ' · non cambia i ripassi' : ''}</p></div></header>
      ${any ? `
      <div class="ls-stage" id="lsStage" data-phase="idle" aria-live="polite">
        <p class="ls-phase" id="lsPhase"></p>
        <p class="ls-q" id="lsQ"></p>
        <p class="ls-a" id="lsA"></p>
        <p class="ls-done" id="lsDone"></p>
      </div>
      ${solo ? '' : `<div class="ls-pads" id="lsPads">
        <button type="button" class="ls-pad no" data-ls="again"><b>Non la sapevo</b><small>metà sinistra · ←</small></button>
        <button type="button" class="ls-pad ok" data-ls="good"><b>La sapevo</b><small>metà destra · →</small></button>
      </div>`}
      <div class="ls-ctl">
        <button type="button" class="btn big primary" data-ls="go">▶ Inizia</button>
        <button type="button" class="btn ghost" data-ls="repeat" title="Rileggi la domanda e la risposta">↺ Ripeti</button>
        <button type="button" class="btn ghost" data-ls="skip" title="La rimetto in fondo">Salta</button>
      </div>
      <div class="ls-set">
        <label class="field narrow"><span>Tempo per rispondere</span>
          <select class="input" id="lsWait">${LS_WAITS.map(n => `<option value="${n}" ${n === wait ? 'selected' : ''}>${n} secondi</option>`).join('')}</select></label>
        <label class="check"><input type="checkbox" id="lsDim" ${dim ? 'checked' : ''}><span>Schermo scuro</span></label>
      </div>
      <p class="hint">Senti la domanda, rispondi a mente (o a voce), poi senti la risposta. ${solo ? 'Passa da sola alla successiva.' : 'Tocca la <b>metà destra</b> dello schermo se la sapevi, la <b>sinistra</b> se no: non serve guardare. Durante l’attesa un tocco fa sentire subito la risposta.'} Lo schermo resta acceso finché ascolti. La voce è quella scelta in Impostazioni → Aspetto e lettura.</p>`
      : `<div class="empty"><p>${solo ? 'Non ci sono ancora flashcard ripassate da ascoltare.' : 'Adesso non ci sono flashcard da ripassare a voce.'} ${solo ? '' : 'Le flashcard con le immagini (occlusioni) qui non ci sono.'}</p>
        ${solo ? '' : `<a class="btn primary" href="#/ascolta/${encodeURIComponent(scope)}/solo">Ascolta quelle ripassate di recente</a>`}
        <a class="btn" href="${scopeBack(scope)}">Torna indietro</a></div>`}
    </div>`);
  addCleanup(() => {
    lsStop();
    if (listenSt?.wake) { try { listenSt.wake.release(); } catch { /* niente */ } listenSt.wake = null; }
  });
  if (!any) return;
  lsPaint();
  const answer = g => { if (st.gradeRes) { const r = st.gradeRes; st.gradeRes = null; r(g); } };
  $('#view').querySelector('.listen').addEventListener('click', e => {
    const b = e.target.closest('[data-ls]');
    if (b) {
      const k = b.dataset.ls;
      if (k === 'go') { if (st.running) { lsStop(); lsPaint(); } else { if (st.phase === 'end') { listenSt = null; viewListen(scope, mode); return; } lsLoop(); } return; }
      if (k === 'again' || k === 'good') { answer(k); return; }
      if (k === 'repeat') { if (st.gradeRes) answer('repeat'); else if (st.cur) { lsStop(); lsLoop(); } return; }
      if (k === 'skip') { if (st.gradeRes) answer('skip'); else if (st.cur) { lsStop(); st.queue = st.queue.filter(id => id !== st.cur); st.queue.push(st.cur); st.cur = null; lsLoop(); } return; }
      return;
    }
    // durante l’attesa: un tocco fa sentire subito la risposta
    if (st.phase === 'wait' && st.skipRes && !e.target.closest('select, input, label, a')) st.skipRes();
  });
  // le due metà dello schermo, anche fuori dai pulsanti (a occhi chiusi)
  const onPad = e => {
    if (st.phase !== 'grade' || !st.gradeRes || e.target.closest('button, a, select, input, label, .nav, header')) return;
    answer(e.clientX > window.innerWidth / 2 ? 'good' : 'again');
  };
  document.addEventListener('click', onPad);
  $('#lsWait').addEventListener('change', e => { S().listenWait = +e.target.value; Settings.save(); });
  $('#lsDim').addEventListener('change', e => { S().listenDim = e.target.checked; Settings.save(); $('.listen').classList.toggle('dim', e.target.checked); });
  const onKey = e => {
    if (isTyping() || $('#modalRoot').children.length) return;
    if (e.key === 'ArrowRight' || (e.key === 'Enter' && st.phase === 'grade')) { e.preventDefault(); answer('good'); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); answer('again'); }
    else if (e.key === ' ') { e.preventDefault(); if (st.phase === 'wait' && st.skipRes) st.skipRes(); else $('[data-ls="go"]')?.click(); }
  };
  document.addEventListener('keydown', onKey);
  addCleanup(() => { document.removeEventListener('click', onPad); document.removeEventListener('keydown', onKey); });
}

/* =====================================================================
   v5.11: 🃏 Flashcard da sfogliare
   Domanda e risposta, senza valutarti. Ogni flashcard sfogliata torna domani per il
   ripasso vero, con l’intervallo e la facilità di prima (come “Rimanda”).
   ===================================================================== */
let browseSt = null;
let browseOff = null;
function brNewState(scope) {
  const now = Date.now();
  const end = dayStartMs(addDays(todayStr(), 1));
  const queue = scopeCards(scope)
    .filter(c => c.srs && (c.srs.state === 'review' ? c.srs.due <= now : (c.srs.state === 'learning' || c.srs.state === 'relearning') && c.srs.due < end))
    .sort((a, b) => a.srs.due - b.srs.due || a.order - b.order)
    .map(c => c.id);
  return { scope, queue, i: 0, open: false, moved: [], done: false };
}
function viewBrowse(scope = 'all') {
  scope = scope || 'all';
  // ridisegnando tolgo i tasti della volta prima
  if (browseOff) browseOff();
  if (!browseSt || browseSt.scope !== scope || (browseSt.done && !browseSt.moved.length)) browseSt = brNewState(scope);
  const st = browseSt;
  // le flashcard tolte o già ripassate nel frattempo si saltano
  while (!st.done && st.i < st.queue.length) {
    const c = cardById(st.queue[st.i]);
    if (c && !c.suspended && c.srs && c.srs.state !== 'new') break;
    st.queue.splice(st.i, 1);
  }
  if (st.i >= st.queue.length) st.done = true;
  const c = st.done ? null : cardById(st.queue[st.i]);
  const open = st.open || !!S().browseOpen;
  const name = scope === 'all' ? 'Flashcard' : scopeTitle(scope);
  const tomorrow = fmtDue(addDays(todayStr(), 1));
  const n = st.moved.length;
  setView(`<div class="browse">
    <a class="back" href="${scopeBack(scope)}">${esc(name)}</a>
    <header class="page-head"><div>
      <h1>Sfoglia le flashcard</h1>
      <p class="lede">${esc(scope === 'all' ? 'Quelle in scadenza' : scopeTitle(scope))} · senza valutarti: tornano domani per il ripasso vero</p>
    </div></header>
    ${st.done ? `
      <div class="br-end">
        <h2>${n ? 'Fatto' : 'Niente da sfogliare'}</h2>
        <p>${n ? `Hai sfogliato ${n} ${n === 1 ? 'flashcard' : 'flashcard'}: ${n === 1 ? 'torna' : 'tornano'} ${esc(tomorrow)} per il ripasso vero, con l’intervallo di prima.` : 'Adesso non ci sono flashcard in scadenza qui.'}</p>
        <div class="inline">
          ${n ? '<button type="button" class="btn ghost" data-br="undoall" title="Le flashcard sfogliate tornano da ripassare oggi">Annulla: rimettile a oggi</button>' : ''}
          <a class="btn primary" href="${scopeBack(scope)}" data-br="close">Fine</a>
        </div>
      </div>` : `
      <p class="br-count" aria-live="polite">${n ? `${n} ${n === 1 ? 'sfogliata' : 'sfogliate'}` : 'Leggi la domanda, poi la risposta'}${showLeftPref() ? ` · ${st.queue.length - st.i} da vedere` : ''}</p>
      <article class="fcard study br-card ${c.type === 'occlusion' ? 'is-io' : ''}">${cardFaceHtml(c, open)}</article>
      <div class="study-actions br-acts">
        <button type="button" class="btn" data-br="back" ${n ? '' : 'disabled'} aria-label="La precedente">◂</button>
        ${open
          ? `<button type="button" class="btn primary big" data-br="next" aria-keyshortcuts="Space ArrowRight">Avanti ▸ <small>torna ${esc(tomorrow)}</small></button>`
          : '<button type="button" class="btn primary big" data-br="open" aria-keyshortcuts="Space">Mostra la risposta</button>'}
      </div>
      <div class="study-tools">
        <label class="check"><input type="checkbox" data-br-open ${S().browseOpen ? 'checked' : ''}><span>Risposta già aperta</span></label>
        <button type="button" class="btn sm ghost" data-br="skip" title="Non la sposto: resta da ripassare oggi">Salta</button>
        <button type="button" class="btn sm ghost" data-br="stop">Basta così</button>
      </div>
      <p class="hint">Sfogliare non è un ripasso: serve a non perdere il filo nei giorni no. Le flashcard che vedi tornano domani, quelle che non vedi restano a oggi.</p>`}
  </div>`);
  if (typeof hydrateImages === 'function') hydrateImages($('#view'));
  const again = () => viewBrowse(scope);
  const step = async k => {
    if (st.busy) return;
    st.busy = true;
    try { await doStep(k); } finally { st.busy = false; }
  };
  const doStep = async k => {
    if (k === 'open') { st.open = true; again(); return; }
    if (k === 'next' && c) {
      const prev = c.srs.due;
      postponeCard(c, addDays(todayStr(), 1));
      await saveCard(c);
      Stats.addLite();
      st.moved.push([c.id, prev, c.srs.due]);
      st.i++; st.open = false; again(); return;
    }
    if (k === 'skip' && c) { st.queue.splice(st.i, 1); st.open = false; again(); return; }
    if (k === 'back' && st.moved.length) {
      const [id, prev, to] = st.moved.pop();
      const x = cardById(id);
      if (x && x.srs.due === to) { x.srs.due = prev; await saveCard(x); Stats.addLite(-1); }
      const at = st.queue.indexOf(id);
      if (at >= 0) st.i = at; else { st.queue.splice(st.i, 0, id); }
      st.open = true; st.done = false; again(); return;
    }
    if (k === 'stop') { st.done = true; again(); return; }
    if (k === 'undoall') {
      const back = [];
      st.moved.forEach(([id, prev, to]) => { const x = cardById(id); if (x && x.srs.due === to) { x.srs.due = prev; back.push(x); } });
      if (back.length) await saveCards(back);
      toast(back.length ? `Fatto: ${back.length} ${back.length === 1 ? 'flashcard torna' : 'flashcard tornano'} da ripassare oggi` : 'Niente da rimettere: erano già cambiate');
      browseSt = null;
      go(scopeBack(scope));
    }
  };
  $('#view .browse').addEventListener('click', e => {
    const b = e.target.closest('[data-br]');
    if (!b) return;
    if (b.dataset.br === 'close') { browseSt = null; return; }
    if (b.tagName === 'BUTTON') { b.disabled = true; step(b.dataset.br); }
  });
  $('[data-br-open]')?.addEventListener('change', e => { S().browseOpen = e.target.checked; Settings.save(); again(); });
  const onKey = e => {
    if (isTyping() || $('#modalRoot').children.length || st.done) return;
    if (e.key === ' ' || e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); step(open ? 'next' : 'open'); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); step('back'); }
  };
  document.addEventListener('keydown', onKey);
  const off = () => { document.removeEventListener('keydown', onKey); if (browseOff === off) browseOff = null; };
  browseOff = off;
  addCleanup(off);
}

/* =====================================================================
   v5.13: 🎙 Scioltezza all’orale
   Registri la risposta a voce (dalla Scaletta, dall’Orale della sezione o qui) e l’app misura,
   dal suono: quanto ci metti a partire, le pause lunghe, quanto del tempo parli davvero.
   Con la chiave di Gemini trascrive anche parola per parola e conta intercalari (ehm, cioè…) e
   velocità. Un punteggio da 0 a 100, il riascolto con la linea delle pause e i progressi nel tempo.
   Le risposte dell’Interrogami entrano negli stessi progressi.
   ===================================================================== */
const FLU_FILLERS = /(?:^|[^\p{L}])(e+h*m+|e+h+|m{2,}h*|u+h*m+|cioè|cioe|praticamente|diciamo|tipo|insomma|allora|ecco|vabbè)(?=$|[^\p{L}])/giu;
const FLU_SYS = 'Trascrivi FEDELMENTE l’audio di uno studente di medicina che risponde a voce, in italiano. Scrivi le parole esattamente come le dice, COMPRESE le esitazioni (ehm, eh, mmm), gli intercalari (cioè, praticamente, diciamo, tipo, allora, ecco), le ripetizioni e le parole lasciate a metà. Scrivi correttamente i termini medici e anatomici. Non correggere, non riassumere, non aggiungere niente. Rispondi SOLO con JSON valido: {"trascrizione": "..."}';
const Fluency = {
  cur: null,
  rec() { return state.links.find(l => l.id === '_fluency') || null; },
  list() { return (this.rec()?.list || []).slice(); },
  async log(e) {
    let r = this.rec();
    if (!r) r = { id: '_fluency', kind: 'fluency', notebookId: '_fluency', list: [], created: Date.now() };
    r.list = [...(r.list || []), { d: todayStr(), at: Date.now(), ...e }].slice(-150);
    await saveLink(r);
    if (location.hash.startsWith('#/scioltezza')) viewFluency();
  },
  canTranscribe() { return !!String(S().geminiKey || '').trim(); },
  // dal suono: segmenti di voce (uniti se la pausa è sotto 0,35 s), partenza, pause, tempo di parola
  analyze(flags, cs) {
    const segs = [];
    for (let i = 0; i < flags.length; i++) {
      if (!flags[i]) continue;
      let j = i;
      while (j + 1 < flags.length && flags[j + 1]) j++;
      const last = segs[segs.length - 1];
      if (last && (i - last[1] - 1) * cs < 0.35) last[1] = j; else segs.push([i, j]);
      i = j;
    }
    const total = flags.length * cs;
    if (!segs.length) return { spoke: false, total };
    const start = segs[0][0] * cs, end = (segs[segs.length - 1][1] + 1) * cs;
    const speech = segs.reduce((a, [x, y]) => a + (y - x + 1) * cs, 0);
    const gaps = segs.slice(1).map((sg, k) => ({ at: (segs[k][1] + 1) * cs, len: (sg[0] - segs[k][1] - 1) * cs }));
    return { spoke: true, total, start, end, speech, ratio: speech / Math.max(0.5, end - start), pauses: gaps.filter(g => g.len >= 3).length, longest: Math.max(0, ...gaps.map(g => g.len)), gaps, segs: segs.map(([x, y]) => [x * cs, (y + 1) * cs]) };
  },
  fillersIn(text) { return [...String(text || '').matchAll(FLU_FILLERS)].map(m => m[1].toLowerCase()); },
  // il punteggio: si parte da 100 e ogni difficoltà toglie qualcosa (sempre spiegato sotto)
  score(m) {
    const items = [];
    let p = 0;
    const st = m.start != null ? m.start : null;
    if (st != null) {
      const pen = Math.min(20, Math.max(0, st - 3) * 2); p += pen;
      items.push({ k: 'start', label: 'Partenza', val: `${st.toFixed(1).replace('.', ',')} s`, lvl: st <= 3 ? 'ok' : st <= 8 ? 'mid' : 'bad', tip: st <= 3 ? 'Sei partita subito.' : 'Attacca con una frase pronta (la definizione o l’inquadramento), anche prima di avere tutto in testa.' });
    }
    if (m.pauses != null) {
      const pen = Math.min(28, m.pauses * 7) + (m.longest >= 6 ? 5 : 0); p += pen;
      items.push({ k: 'pauses', label: 'Pause lunghe (oltre 3 s)', val: `${m.pauses}${m.longest >= 3 ? ` · la più lunga ${Math.round(m.longest)} s` : ''}`, lvl: !m.pauses ? 'ok' : m.pauses <= 2 ? 'mid' : 'bad', tip: !m.pauses ? 'Nessun blocco lungo.' : 'Quando ti fermi, passa al punto successivo della scaletta invece di cercare la parola perfetta.' });
    }
    if (m.ratio != null) {
      const r = Math.max(0, Math.min(1, m.ratio));
      const pen = r < 0.7 ? Math.min(15, (0.7 - r) * 60) : 0; p += pen;
      items.push({ k: 'ratio', label: 'Tempo in cui parli', val: `${Math.round(r * 100)}%`, lvl: r >= 0.7 ? 'ok' : r >= 0.55 ? 'mid' : 'bad', tip: r >= 0.7 ? 'Il discorso scorre.' : 'Tante pause brevi: frasi più corte e un collegamento (“quindi”, “inoltre”) tra un punto e l’altro.' });
    }
    if (m.fpm != null) {
      const pen = Math.min(20, Math.max(0, m.fpm - 3) * 3); p += pen;
      items.push({ k: 'fill', label: 'Intercalari', val: `${m.fillers} (${m.fpm.toFixed(1).replace('.', ',')} al minuto)${m.top ? ` · soprattutto “${m.top}”` : ''}`, lvl: m.fpm <= 3 ? 'ok' : m.fpm <= 6 ? 'mid' : 'bad', tip: m.fpm <= 3 ? 'Pochi intercalari.' : 'Al posto di “ehm” o “cioè” fai una breve pausa in silenzio: suona più sicura.' });
    }
    if (m.wpm != null) {
      const w = m.wpm;
      const pen = w < 100 ? Math.min(12, (100 - w) / 3) : w > 180 ? Math.min(8, (w - 180) / 4) : 0; p += pen;
      items.push({ k: 'wpm', label: 'Velocità', val: `${Math.round(w)} parole al minuto`, lvl: w >= 110 && w <= 170 ? 'ok' : w >= 90 && w <= 190 ? 'mid' : 'bad', tip: w < 110 ? 'Un po’ lenta: spesso vuol dire che stai cercando le parole. Allenati con la scaletta.' : w > 170 ? 'Veloce: rallenta sui termini importanti, così il professore li sente.' : 'Ritmo giusto.' });
    }
    return { score: Math.round(Math.max(0, 100 - p)), items };
  },
  // le risposte dell’Interrogami (inizio e pause misurati lì; niente tempo di parola)
  logViva(c, title) {
    const secs = Math.max(1, ((c.tEnd || Date.now()) - (c.t0 || Date.now())) / 1000);
    const words = (String(c.text).match(/\S+/g) || []).length;
    const fill = this.fillersIn(c.text);
    const m = { start: c.tFirst && c.t0 ? Math.max(0, (c.tFirst - c.t0) / 1000) : null, pauses: c.pauses || 0, longest: 0, ratio: null, wpm: secs > 20 ? words / (secs / 60) : null, fpm: secs > 20 ? fill.length / (secs / 60) : null, fillers: fill.length };
    const sc = this.score(m);
    this.log({ key: 'viva', title: String(title || '').slice(0, 120), from: 'viva', score: sc.score, start: m.start, pauses: m.pauses, wpm: m.wpm, fpm: m.fpm, secs: Math.round(secs) });
  },
  // ---------- registrazione
  async start({ key = '', title = '', onText = null } = {}) {
    if (this.cur) { this.stop(); return; }
    if (!navigator.mediaDevices?.getUserMedia) { toast('Questo browser non può usare il microfono', 'err'); return; }
    if (typeof AudioRec !== 'undefined' && AudioRec.active) { toast('Stai già registrando una lezione: fermala prima'); return; }
    const cur = { key, title, onText, t0: Date.now(), st: null, level: 0, voice: false };
    this.cur = cur;
    const bar = document.createElement('div');
    bar.className = 'ink-bar fl-bar';
    bar.setAttribute('role', 'status');
    bar.innerHTML = `<span class="rec-dot" aria-hidden="true"></span><b class="fl-t">0:00</b><span class="fl-lv" aria-hidden="true"><i></i></span><small class="fl-s">Parti quando vuoi</small>
      <button type="button" class="btn sm primary" data-fl="stop">■ Fine</button><button type="button" class="btn sm ghost" data-fl="cancel" aria-label="Annulla la registrazione">✕</button>`;
    document.body.append(bar);
    cur.bar = bar;
    bar.addEventListener('click', e => { const b = e.target.closest('[data-fl]'); if (!b) return; if (b.dataset.fl === 'stop') this.stop(); else this.cancel(); });
    try {
      cur.st = await VoiceCapture.start((lv, voice) => { cur.level = lv; cur.voice = voice; });
    } catch {
      this.cancel(true);
      toast('Serve il permesso del microfono: consentilo nelle impostazioni del browser', 'err');
      return;
    }
    cur.t0 = Date.now();
    cur.tick = setInterval(() => {
      const t = (Date.now() - cur.t0) / 1000;
      $('.fl-t', bar).textContent = `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
      $('.fl-lv i', bar).style.width = `${Math.round(cur.level * 100)}%`;
      const s2 = cur.st;
      $('.fl-s', bar).textContent = !s2.first ? `Parti quando vuoi · ${Math.floor(t)} s` : s2.lastVoice && Date.now() - s2.lastVoice > 3000 ? `Pausa ${Math.floor((Date.now() - s2.lastVoice) / 1000)} s: vai al punto dopo` : s2.pauses ? `${s2.pauses} ${s2.pauses === 1 ? 'pausa lunga' : 'pause lunghe'}` : 'Ti ascolto…';
    }, 250);
    // cambiando pagina la registrazione si ferma (e si scarta)
    addCleanup(() => { if (this.cur === cur) this.cancel(true); });
  },
  cancel(quiet = false) {
    const cur = this.cur;
    if (!cur) return;
    this.cur = null;
    clearInterval(cur.tick);
    if (cur.st) VoiceCapture.stop(cur.st).catch(() => {});
    cur.bar?.remove();
    if (!quiet) toast('Registrazione annullata');
  },
  async stop() {
    const cur = this.cur;
    if (!cur || !cur.st) return;
    this.cur = null;
    clearInterval(cur.tick);
    cur.bar?.remove();
    let out;
    try { out = await VoiceCapture.stop(cur.st); } catch { toast('Non riesco a leggere la registrazione', 'err'); return; }
    const m = this.analyze(out.flags || [], out.chunkSec || 0.085);
    if (!m.spoke) { toast('Non ho sentito la voce: avvicina il telefono e riprova'); return; }
    this.result({ ...cur, out, m });
  },
  // ---------- risultato
  result(r) {
    const { out, m } = r;
    const url = URL.createObjectURL(out.blob);
    const metrics = { start: m.start, pauses: m.pauses, longest: m.longest, ratio: m.ratio };
    let tx = null, sc = this.score(metrics);
    const prev = this.list().filter(x => x.from !== 'viva').slice(-5);
    const line = () => {
      const T = Math.max(1, m.total);
      const pct = x => `${Math.max(0, Math.min(100, (x / T) * 100)).toFixed(2)}%`;
      return `<div class="fl-line" title="Tocca un punto per riascoltare da lì">
        <span class="fl-wait" style="left:0;width:${pct(m.start)}"></span>
        ${m.segs.map(([a, b]) => `<span class="fl-sp" style="left:${pct(a)};width:${pct(b - a)}"></span>`).join('')}
        ${m.gaps.filter(g => g.len >= 3).map(g => `<span class="fl-gap" style="left:${pct(g.at)};width:${pct(g.len)}"></span>`).join('')}
        <span class="fl-head" style="left:0"></span>
      </div>
      <p class="fl-legend"><span class="fl-k sp"></span>parli <span class="fl-k gap"></span>pausa lunga <span class="fl-k wait"></span>prima di partire</p>`;
    };
    const body = () => {
      const avg = prev.length ? Math.round(prev.reduce((a, x) => a + x.score, 0) / prev.length) : null;
      return `
        <h2>🎙 Scioltezza${r.title ? `: ${esc(r.title)}` : ''}</h2>
        <div class="fl-score ${sc.score >= 75 ? 'top' : sc.score >= 55 ? 'ok' : 'ko'}"><b>${sc.score}</b><span>/100${avg != null ? ` · media delle ultime ${prev.length}: ${avg}` : ''}</span></div>
        <ul class="fl-items">${sc.items.map(x => `<li class="lv-${x.lvl}"><span class="fl-dot" aria-hidden="true"></span><span><b>${esc(x.label)}</b>: ${esc(x.val)}<small>${esc(x.tip)}</small></span></li>`).join('')}</ul>
        ${m.speech < 20 ? '<p class="hint">Risposta breve: all’orale prova a parlare almeno un minuto, così le misure dicono di più.</p>' : ''}
        ${line()}
        <audio class="fl-audio" controls src="${url}" aria-label="Riascolta la tua risposta"></audio>
        <div id="flTx">${tx ? `<details class="fl-tx" open><summary>Trascrizione${tx.fill.length ? ` · intercalari evidenziati` : ''}</summary><p>${tx.html}</p></details>` : this.canTranscribe() ? '<p class="hint fl-wait-tx">Gemini trascrive la risposta per contare intercalari e velocità…</p>' : '<p class="hint">Con la chiave di Gemini (Impostazioni → AI) l’app conta anche intercalari e velocità.</p>'}</div>
        <div class="modal-actions">
          ${r.onText && tx ? '<button type="button" class="btn ghost" data-flr="text">Metti la trascrizione nel riquadro</button>' : ''}
          <button type="button" class="btn ghost" data-flr="again">↺ Riprova</button>
          <button type="button" class="btn primary" data-flr="close">Fatto</button>
        </div>`;
    };
    const sh = openSheet(body(), { label: 'Scioltezza', onClose: () => setTimeout(() => URL.revokeObjectURL(url), 30000) });
    const paint = () => { sh.el.innerHTML = body(); bind(); };
    const bind = () => {
      const au = $('.fl-audio', sh.el), head = $('.fl-head', sh.el), ln = $('.fl-line', sh.el);
      if (au && head) au.addEventListener('timeupdate', () => { head.style.left = `${Math.min(100, (au.currentTime / Math.max(1, m.total)) * 100)}%`; });
      if (au && ln) ln.addEventListener('click', e => { const b = ln.getBoundingClientRect(); au.currentTime = Math.max(0, ((e.clientX - b.left) / b.width) * m.total - 0.3); au.play().catch(() => {}); });
      sh.el.querySelectorAll('[data-flr]').forEach(b => b.addEventListener('click', () => {
        const k = b.dataset.flr;
        if (k === 'text' && tx && r.onText) { r.onText(tx.text); toast('Trascrizione nel riquadro'); }
        if (k === 'again') { sh.close(); this.start({ key: r.key, title: r.title, onText: r.onText }); return; }
        if (k === 'close' || k === 'text') sh.close();
      }));
    };
    bind();
    const save = () => this.log({ key: r.key, title: String(r.title || '').slice(0, 120), score: sc.score, start: +m.start.toFixed(1), pauses: m.pauses, longest: Math.round(m.longest), ratio: +m.ratio.toFixed(2), wpm: metrics.wpm != null ? Math.round(metrics.wpm) : null, fpm: metrics.fpm != null ? +metrics.fpm.toFixed(1) : null, secs: Math.round(m.end - m.start) });
    if (!this.canTranscribe()) { save(); return; }
    AI.generate({ provider: 'gemini', system: FLU_SYS, text: 'Trascrivi la risposta.', audio: { mime: 'audio/wav', data: out.data }, json: true, maxTokens: 4000, timeoutMs: 120000 })
      .then(res => {
        let text = '';
        try { const j = JSON.parse((String(res.text || '').match(/\{[\s\S]*\}/) || ['{}'])[0]); text = String(j.trascrizione || '').trim(); } catch { text = String(res.text || '').trim(); }
        if (!text) throw new Error('Trascrizione vuota');
        const fill = this.fillersIn(text);
        const words = (text.match(/[\p{L}\d]+/gu) || []).length;
        const mins = Math.max(0.2, (m.end - m.start) / 60);
        const cnt = {};
        fill.forEach(f => { cnt[f] = (cnt[f] || 0) + 1; });
        metrics.wpm = words / mins;
        metrics.fpm = fill.length / mins;
        metrics.fillers = fill.length;
        metrics.top = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0]?.[0] || '';
        sc = this.score(metrics);
        tx = { text, fill, html: esc(text).replace(FLU_FILLERS, (all, f) => all.replace(f, `<mark class="fl-fill">${f}</mark>`)) };
        if (sh.el.isConnected) paint();
      })
      .catch(err => { const w = sh.el.isConnected && $('.fl-wait-tx', sh.el); if (w) w.textContent = `Trascrizione non riuscita (${err.message || 'errore'}): le misure dal suono restano valide.`; })
      .finally(save);
  }
};
// la pagina: un argomento a caso per allenarsi e i progressi
let fluTopic = null;
function viewFluency() {
  const studied = liveSecs().filter(s => String(s.md || '').trim().length > 200 && ((s.srs?.history || []).length || s.studyhub));
  const pool = studied.length ? studied : liveSecs().filter(s => String(s.md || '').trim().length > 200);
  const eqs = typeof examQs === 'function' ? examQs() : [];
  if (!fluTopic || (fluTopic.sec && !secById(fluTopic.sec.id))) {
    const useQ = eqs.length && Math.random() < 0.35;
    fluTopic = useQ ? { q: eqs[Math.floor(Math.random() * eqs.length)] } : pool.length ? { sec: pool[Math.floor(Math.random() * pool.length)] } : null;
  }
  const t = fluTopic;
  const title = t ? (t.q ? t.q.q : t.sec.title) : '';
  const list = Fluency.list().slice().reverse();
  const last10 = list.slice(0, 10);
  const avg = k => { const v = last10.map(x => x[k]).filter(x => x != null && Number.isFinite(+x)); return v.length ? v.reduce((a, b) => a + +b, 0) / v.length : null; };
  const chart = list.slice(0, 20).reverse();
  const f1 = v => (v == null ? '–' : (Math.round(v * 10) / 10).toString().replace('.', ','));
  setView(`
    <header class="page-head"><div><h1>🎙 Scioltezza all’orale</h1>
      <p class="lede">Rispondi a voce come all’esame: l’app misura quanto ci metti a partire, le pause lunghe e quanto parli davvero${Fluency.canTranscribe() ? '; con Gemini anche intercalari (ehm, cioè…) e velocità' : ''}. Poi riascolti con la linea delle pause.</p></div></header>
    ${t ? `<section class="fl-practice">
      <p class="fl-topic-k">${t.q ? 'Domanda d’esame' : 'Parla per 1–2 minuti di'}</p>
      <p class="fl-topic">${esc(title)}</p>
      <div class="inline">
        <button type="button" class="btn primary" data-flp="go">🎙 Inizia</button>
        <button type="button" class="btn ghost" data-flp="other">Un altro argomento</button>
        <a class="btn ghost" href="${t.q ? `#/scaletta/eq/${t.q.id}` : `#/scaletta/sec/${t.sec.id}`}">📋 Con la scaletta</a>
      </div>
    </section>` : '<div class="empty"><p>Studia e pianifica qualche sezione: qui compariranno gli argomenti su cui allenarti.</p></div>'}
    ${list.length ? `
      <h2 class="sub">Progressi</h2>
      <div class="fl-chart" aria-label="Punteggi delle ultime risposte">${chart.map(x => `<span class="fl-col ${x.score >= 75 ? 'top' : x.score >= 55 ? 'ok' : 'ko'}" style="height:${Math.max(6, x.score)}%" title="${esc(`${x.d}: ${x.score}/100${x.title ? ` · ${x.title}` : ''}`)}"></span>`).join('')}</div>
      <ul class="fl-avg">
        <li><b>${f1(avg('score'))}</b><span>punteggio medio (ultime ${last10.length})</span></li>
        <li><b>${avg('start') == null ? '–' : `${f1(avg('start'))} s`}</b><span>per partire</span></li>
        <li><b>${f1(avg('pauses'))}</b><span>pause lunghe a risposta</span></li>
        <li><b>${f1(avg('fpm'))}</b><span>intercalari al minuto</span></li>
      </ul>
      <ul class="list fl-hist">${list.slice(0, 15).map(x => `<li><div class="row"><span class="row-main"><span class="row-title">${esc(x.title || 'Risposta')}</span><span class="row-sub">${esc(fmtDay(x.d))}${x.from === 'viva' ? ' · Interrogami' : ''} · partenza ${x.start == null ? '–' : `${f1(x.start)} s`} · ${x.pauses || 0} pause lunghe${x.fpm != null ? ` · ${f1(x.fpm)} intercalari/min` : ''}</span></span><span class="pill ${x.score >= 75 ? 'soft' : ''}">${x.score}</span></div></li>`).join('')}</ul>` : '<p class="hint">Qui vedrai i punteggi delle tue risposte e come cambiano nel tempo (anche quelle dell’Interrogami).</p>'}
  `);
  $$('[data-flp]').forEach(b => b.addEventListener('click', () => {
    if (b.dataset.flp === 'other') { fluTopic = null; viewFluency(); return; }
    if (t) Fluency.start({ key: t.q ? `eq:${t.q.id}` : `sec:${t.sec.id}`, title });
  }));
}

/* =====================================================================
   Registro degli errori e controllo dell’app
   ===================================================================== */
function errLogText(list) {
  return list.map(e => `[${new Date(e.t).toLocaleString('it-IT')}] v${e.v} ${e.h || '#/'} ${e.k === 'msg' ? 'messaggio' : 'errore'}${e.n > 1 ? ` (×${e.n})` : ''}: ${e.m}${e.x ? `\n  ${e.x.split('\n').slice(0, 4).join('\n  ')}` : ''}`).join('\n');
}
function errLogSheet() {
  const list = ErrLog.list().slice().reverse();
  const sh = openSheet(`
    <h2>Registro degli errori</h2>
    <p class="sheet-sub">Quello che è andato storto su questo dispositivo: errori del programma e messaggi in rosso. Se qualcosa non funziona, tocca “Copia” e incollalo nella chat: si capisce subito dove guardare.</p>
    ${list.length ? `<ol class="err-list">${list.slice(0, 60).map(e => `
      <li class="err-it k-${e.k}"><span class="err-when">${esc(new Date(e.t).toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))} · v${esc(e.v)} · <code>${esc(e.h || '#/')}</code>${e.n > 1 ? ` · ×${e.n}` : ''}</span>
        <span class="err-m">${e.k === 'msg' ? '' : '<b>Errore:</b> '}${esc(e.m)}</span></li>`).join('')}</ol>` : '<p class="hint">Nessun errore registrato. 👍</p>'}
    <div class="modal-actions">
      ${list.length ? '<button class="btn ghost" type="button" data-el="clear">Svuota</button><button class="btn" type="button" data-el="copy">Copia</button>' : ''}
      <button class="btn primary" type="button" data-el="close">Chiudi</button>
    </div>`, { label: 'Registro degli errori' });
  sh.el.addEventListener('click', async e => {
    const b = e.target.closest('[data-el]');
    if (!b) return;
    const k = b.dataset.el;
    if (k === 'close') { sh.close(null); return; }
    if (k === 'copy') {
      try { await navigator.clipboard.writeText(`Notebook ${APP_VERSION} · ${navigator.userAgent}\n${errLogText(ErrLog.list())}`); toast('Copiato: incollalo nella chat'); }
      catch { toast('Non riesco a copiare negli appunti', 'err'); }
      return;
    }
    if (k === 'clear') { ErrLog.clear(); sh.close(null); toast('Registro svuotato'); const n = $('[data-err-n]'); if (n) n.textContent = ''; }
  });
}
// un campione di appunti con le cose più delicate da disegnare
const SELFTEST_MD = '## Titolo\n\n- voce con ==cloze::aiuto== e **grassetto**\n  - sottovoce\n\n| A | B |\n|---|---|\n| • uno<br>• due | 1. primo |\n\n![didascalia|40c](img:inesistente)\n\nTesto con nota^[nota a piè] e [[Collegamento]].';
async function runSelfTest() {
  const out = [];
  const add = (lvl, t, d = '') => out.push({ lvl, t, d });
  const tryit = (t, fn) => { try { const r = fn(); if (r === true || r === undefined) add('ok', t); else add('warn', t, String(r)); } catch (err) { add('err', t, err.message || String(err)); } };
  // versione e uso offline
  let cacheOk = null;
  try {
    if ('caches' in window) { const keys = await caches.keys(); cacheOk = keys.includes(`nb-${APP_VERSION}-app`) ? true : keys.some(k => /^nb-[\d.]+-app$/.test(k)) ? false : null; }
  } catch { cacheOk = null; }
  const ctrl = !!(navigator.serviceWorker && navigator.serviceWorker.controller);
  add(cacheOk === false ? 'warn' : 'ok', `Versione ${APP_VERSION}`, cacheOk === true ? 'Salvata per l’uso offline: si apre subito, anche senza rete.' : cacheOk === false ? 'La copia per l’uso offline è di un’altra versione: chiudi e riapri l’app (o tocca “Aggiorna” quando compare).' : ctrl ? 'Uso offline attivo.' : 'Uso offline non attivo in questa finestra (succede nella pagina di prova o senza https).');
  // v5.13: tutti i file della stessa versione (se su GitHub ne resta uno vecchio, qualcosa non va)
  if (typeof fileVersionIssues === 'function') {
    const fv = fileVersionIssues();
    add(fv.length ? 'err' : 'ok', 'File dell’app', fv.length ? `Non aggiornati: ${fv.map(x => `${x.f} (${x.have || 'senza versione'}, serve la ${x.want})`).join(', ')}. Caricali di nuovo su GitHub; se l’hai appena fatto, aspetta qualche minuto e tocca “Riprova” nell’avviso in alto.` : `Tutti alla versione giusta (${fileVersions().length} file).`);
  }
  // archivio
  const NEED = ['notebooks', 'sections', 'cards', 'deleted', 'links', 'pdfs', 'pdfblobs', 'pdftext', 'bases', 'pdfocr', 'images'];
  if (!DB.db) add('err', 'Archivio del browser', 'Non è aperto.');
  else {
    const miss = NEED.filter(n => !DB.db.objectStoreNames.contains(n));
    add(miss.length ? 'err' : 'ok', 'Archivio del browser', miss.length ? `Mancano: ${miss.join(', ')}. Chiudi le altre schede dell’app e riaprila.` : `Versione ${DB.db.version}, tutte le parti ci sono.`);
    const diffs = [];
    for (const k of ['notebooks', 'sections', 'cards', 'links', 'pdfs']) {
      try { const n = await DB.run(k, 'readonly', tx => tx.objectStore(k).count()); if (n !== state[k].length) diffs.push(`${k}: ${n} salvati, ${state[k].length} in uso`); } catch (err) { diffs.push(`${k}: ${err.message}`); }
    }
    add(diffs.length ? 'warn' : 'ok', 'Dati salvati e dati in uso', diffs.length ? `${diffs.join('; ')}. Di solito basta ricaricare la pagina.` : `${state.notebooks.length} notebook, ${state.sections.length} sezioni, ${state.cards.length} flashcard, ${state.pdfs.length} PDF.`);
  }
  // collegamenti tra i dati
  const nbIds = new Set(state.notebooks.map(n => n.id));
  const secIds = new Set(state.sections.map(s => s.id));
  const orphanS = state.sections.filter(s => !nbIds.has(s.notebookId)).length;
  const orphanC = state.cards.filter(c => (c.sectionId && !secIds.has(c.sectionId)) || !nbIds.has(c.notebookId)).length;
  add(orphanS || orphanC ? 'warn' : 'ok', 'Collegamenti', orphanS || orphanC ? `${orphanS ? `${orphanS} sezioni senza notebook` : ''}${orphanS && orphanC ? ', ' : ''}${orphanC ? `${orphanC} flashcard con la sezione o il notebook eliminati` : ''}. Non è grave: restano, ma non le trovi dai notebook.` : 'Ogni sezione e flashcard ha il suo notebook.');
  try {
    const have = new Set(state.images.map(i => i.id));
    const missImg = [...referencedImages()].filter(id => !have.has(id)).length;
    add(missImg ? 'warn' : 'ok', 'Immagini', missImg ? `${missImg} ${missImg === 1 ? 'immagine citata non è' : 'immagini citate non sono'} su questo dispositivo: forse non sono ancora arrivate con la sincronizzazione.` : `${state.images.length} immagini, tutte presenti.`);
  } catch (err) { add('err', 'Immagini', err.message); }
  // le funzioni principali, su dati di prova
  tryit('Disegno degli appunti (Markdown, cloze, tabelle, immagini)', () => {
    const h = renderMd(SELFTEST_MD);
    if (!/<table/.test(h)) return 'La tabella non si vede.';
    if (!/cloze/.test(h)) return 'Il cloze non si vede.';
    return true;
  });
  tryit('Ripassi delle flashcard', () => {
    const t0 = Date.now();
    let s = scheduleCard(newCardSrs(), 'good', t0, true);
    if (s.state !== 'learning') return 'Una flashcard nuova non entra in apprendimento.';
    s = scheduleCard({ ...newCardSrs(), state: 'review', interval: 10, ease: 2.5, due: t0 }, 'good', t0, true);
    if (!(s.interval > 10)) return 'L’intervallo non cresce con “Bene”.';
    return true;
  });
  tryit('Piani d’esame', () => {
    const preps = state.links.filter(l => l.kind === 'examprep' && l.date && l.date > todayStr());
    preps.forEach(p => { if (eqOfSubj(p.subjKey).length) eqStudyPlan(eqPriorities(p.subjKey), p); });
    return true;
  });
  // spazio, sincronizzazione, memoria
  try {
    const g = await DataGuard.status();
    const pct = g.quota ? Math.round((g.usage / g.quota) * 100) : 0;
    add(pct > 85 ? 'warn' : 'ok', 'Spazio', `${fmtSize(g.usage)} usati${g.quota ? ` su ${fmtSize(g.quota)} (${pct}%)` : ''}. ${g.persisted ? 'Archivio protetto.' : 'Archivio non ancora protetto: il browser potrebbe cancellarlo se manca spazio (Backup e app → Proteggi l’archivio).'}`);
  } catch (err) { add('warn', 'Spazio', err.message); }
  if (Sync.configured()) {
    const last = Sync.meta().lastSync || 0;
    const h = last ? Math.round((Date.now() - last) / 3600000) : null;
    add(h === null || h > 72 ? 'warn' : 'ok', 'Sincronizzazione con Drive', h === null ? 'Configurata, ma non ancora riuscita.' : h < 1 ? 'Riuscita da poco.' : `Ultima riuscita ${h < 48 ? `${h} ore fa` : `${Math.round(h / 24)} giorni fa`}.`);
  } else add('warn', 'Sincronizzazione con Drive', 'Non configurata: i dati sono solo su questo dispositivo. Fai un backup ogni tanto.');
  try { localStorage.setItem('nb-selftest', '1'); localStorage.removeItem('nb-selftest'); add('ok', 'Memoria delle preferenze'); }
  catch { add('err', 'Memoria delle preferenze', 'Il browser non permette di salvare: le impostazioni non restano.'); }
  const errs = ErrLog.recent(7);
  const prog = errs.filter(e => e.k === 'js').length;
  add(prog ? 'warn' : 'ok', 'Errori negli ultimi 7 giorni', errs.length ? `${prog} del programma, ${errs.length - prog} ${errs.length - prog === 1 ? 'messaggio' : 'messaggi'} in rosso. Li vedi in “Registro degli errori”.` : 'Nessuno.');
  return out;
}
async function selfTestSheet() {
  const sh = openSheet('<h2>Controllo dell’app</h2><p class="sheet-sub">Controllo l’archivio, i dati e le funzioni principali…</p>', { label: 'Controllo dell’app' });
  const res = await runSelfTest();
  if (!sh.el.isConnected) return;
  const bad = res.filter(r => r.lvl === 'err').length, warn = res.filter(r => r.lvl === 'warn').length;
  const ic = { ok: '✓', warn: '!', err: '✕' };
  sh.el.innerHTML = `
    <h2>Controllo dell’app</h2>
    <p class="sheet-sub">${bad ? `${bad} ${bad === 1 ? 'problema' : 'problemi'} da sistemare` : warn ? `Funziona tutto; ${warn} ${warn === 1 ? 'cosa da tenere d’occhio' : 'cose da tenere d’occhio'}.` : 'Funziona tutto.'}</p>
    <ul class="st-list">${res.map(r => `<li class="st-${r.lvl}"><span class="st-ic" aria-hidden="true">${ic[r.lvl]}</span><span><b>${esc(r.t)}</b>${r.d ? `<small>${esc(r.d)}</small>` : ''}</span></li>`).join('')}</ul>
    <div class="modal-actions"><button class="btn" type="button" data-st="copy">Copia il resoconto</button><button class="btn primary" type="button" data-st="close">Chiudi</button></div>`;
  sh.el.addEventListener('click', async e => {
    const b = e.target.closest('[data-st]');
    if (!b) return;
    if (b.dataset.st === 'close') { sh.close(null); return; }
    const txt = `Controllo dell’app — Notebook ${APP_VERSION}\n${res.map(r => `${ic[r.lvl]} ${r.t}${r.d ? `: ${r.d}` : ''}`).join('\n')}\n\nUltimi errori:\n${errLogText(ErrLog.recent(7).slice(-15)) || 'nessuno'}`;
    try { await navigator.clipboard.writeText(txt); toast('Copiato: incollalo nella chat'); } catch { toast('Non riesco a copiare negli appunti', 'err'); }
  });
}

/* ---------- Impostazioni: Giornate difficili ---------- */
function careSettingsHtml() {
  const st = S();
  const keep = Energy.keep();
  return `<section class="block">
      <h2>Giornate difficili</h2>
      <p class="hint">Per i giorni in cui studiare costa fatica: l’app chiede meno e ti aiuta a non perdere il filo dei ripassi.</p>
      <label class="check"><input type="checkbox" id="stAskEnergy" ${st.askEnergy === false ? '' : 'checked'}><span>Chiedimi ogni giorno come va (bene, così così, giornata no)</span></label>
      <label class="field narrow"><span>In una giornata no tieni solo</span>
        <select class="input" id="stCareKeep">${[5, 10, 15, 20].map(n => `<option value="${n}" ${n === keep ? 'selected' : ''}>le ${n} flashcard più fragili</option>`).join('')}</select></label>
      <label class="check"><input type="checkbox" id="stLowStim" ${st.lowStim ? 'checked' : ''}><span>Vista a basso stimolo: testo più grande, niente numeri, badge e animazioni, meno decorazioni</span></label>
      <h3 class="sub">Ascolto a occhi chiusi</h3>
      <label class="field narrow"><span>Tempo per rispondere a mente</span>
        <select class="input" id="stLsWait">${LS_WAITS.map(n => `<option value="${n}" ${n === (+st.listenWait || 5) ? 'selected' : ''}>${n} secondi</option>`).join('')}</select></label>
      <div class="inline"><a class="btn sm" href="#/ascolta/all">🎧 Apri l’ascolto</a><a class="btn sm" href="#/cinque">⏱ Solo 5 minuti</a></div>
    </section>`;
}
function bindCareSettings(root) {
  $('#stAskEnergy', root)?.addEventListener('change', e => { S().askEnergy = e.target.checked; Settings.save(); });
  $('#stCareKeep', root)?.addEventListener('change', e => { S().careKeep = +e.target.value; Settings.save(); });
  $('#stLowStim', root)?.addEventListener('change', e => { S().lowStim = e.target.checked; Settings.save(); applyTheme(); updateBadge(); });
  $('#stLsWait', root)?.addEventListener('change', e => { S().listenWait = +e.target.value; Settings.save(); });
  $('[data-act="errlog"]', root)?.addEventListener('click', errLogSheet);
  $('[data-act="selftest"]', root)?.addEventListener('click', selfTestSheet);
}
function careDataHtml() {
  const n = ErrLog.recent(30).length;
  return `<section class="block">
      <h2>Se qualcosa non va</h2>
      <p class="hint">Il <b>controllo dell’app</b> verifica l’archivio, i dati e le funzioni principali. Il <b>registro degli errori</b> tiene quello che è andato storto su questo dispositivo: copialo e incollalo nella chat quando mi scrivi di un problema.</p>
      <div class="inline">
        <button class="btn" type="button" data-act="selftest">Controlla l’app</button>
        <button class="btn" type="button" data-act="errlog">Registro degli errori <span class="btn-n" data-err-n>${n || ''}</span></button>
      </div>
    </section>`;
}

/* ---------- Aggiornamenti dell’app: si apre subito con la copia salvata, poi propone la nuova ---------- */
// v5.13: avviso se un file dell’app è rimasto alla versione vecchia (per esempio non caricato su GitHub)
const FileCheck = {
  shown: false,
  check() {
    if (this.shown || EMBED || typeof fileVersionIssues !== 'function') return;
    const list = fileVersionIssues();
    if (!list.length) return;
    try { if (sessionStorage.getItem('nb-filecheck') === list.map(x => x.f).join(',')) return; } catch { /* niente */ }
    this.shown = true;
    const el = document.createElement('div');
    el.className = 'upd-bar warn';
    el.setAttribute('role', 'alert');
    el.innerHTML = `<span>⚠ ${list.length === 1 ? 'Un file dell’app non è aggiornato' : `${list.length} file dell’app non sono aggiornati`}: ${list.map(x => `<b>${esc(x.f)}</b>`).join(', ')}. ${list.length === 1 ? 'Se l’hai appena caricato su GitHub aspetta qualche minuto, poi Riprova; altrimenti caricalo di nuovo.' : 'Se li hai appena caricati su GitHub aspetta qualche minuto, poi Riprova; altrimenti caricali di nuovo.'}</span>
      <button type="button" class="btn sm primary" data-fc="retry">Riprova</button><button type="button" class="btn sm ghost" data-fc="info">Dettagli</button><button type="button" class="btn sm ghost" data-fc="x" aria-label="Chiudi">✕</button>`;
    el.addEventListener('click', e => {
      const b = e.target.closest('[data-fc]');
      if (!b) return;
      if (b.dataset.fc === 'retry') { b.disabled = true; b.textContent = 'Riscarico…'; refreshAppFiles(); return; }
      if (b.dataset.fc === 'info') { selfTestSheet(); return; }
      try { sessionStorage.setItem('nb-filecheck', list.map(x => x.f).join(',')); } catch { /* niente */ }
      el.remove();
    });
    document.body.append(el);
  }
};
const UpdateBar = {
  el: null,
  show() {
    if (this.el || EMBED) return;
    const el = document.createElement('div');
    el.className = 'upd-bar';
    el.setAttribute('role', 'status');
    el.innerHTML = '<span>È pronta una nuova versione dell’app.</span><button type="button" class="btn sm primary" data-upd="go">Aggiorna</button><button type="button" class="btn sm ghost" data-upd="later">Dopo</button>';
    el.addEventListener('click', e => {
      const b = e.target.closest('[data-upd]');
      if (!b) return;
      if (b.dataset.upd === 'go') { if (typeof Resume !== 'undefined' && Resume.flushSync) Resume.flushSync(true).finally(() => location.reload()); else location.reload(); }
      else { el.remove(); this.el = null; }
    });
    document.body.append(el);
    this.el = el;
  },
  // la copia salvata per l’uso offline è di un’altra versione rispetto a quella aperta: serve ricaricare
  async check() {
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (!reg || reg.installing || reg.waiting || !navigator.serviceWorker.controller) return;
      const apps = (await caches.keys()).filter(k => /^nb-.+-app$/.test(k));
      if (apps.length && !apps.includes(`nb-${APP_VERSION}-app`)) this.show();
    } catch { /* niente */ }
  },
  init() {
    if (!('serviceWorker' in navigator) || EMBED) return;
    navigator.serviceWorker.addEventListener('controllerchange', () => setTimeout(() => this.check(), 300));
    setTimeout(() => this.check(), 6000);
    // l’app installata resta aperta per giorni: ogni tanto controllo se c’è una versione nuova
    let lastCheck = Date.now();
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible') return;
      this.check();
      if (Date.now() - lastCheck < 30 * 60000) return;
      lastCheck = Date.now();
      navigator.serviceWorker.getRegistration().then(r => r && r.update()).catch(() => {});
    });
  }
};
