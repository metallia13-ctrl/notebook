'use strict';
(self.NB_FILE_VER = self.NB_FILE_VER || {})['09-cura.js'] = '5.44';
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
    if (how === 'later') StudyLog.add(sec, { kind: 'later', from: before.due || today, to: s.due });
    else StudyLog.add(sec, { kind: how, to: s.due });
    await saveSection(sec);
    return before;
  },
  async undo(sec, before) {
    sec.srs = before;
    StudyLog.popLast(sec, e => e.date === todayStr() && (e.kind === 'later' || e.kind === 'read' || e.kind === 'listen' || e.kind === 'half'));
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
  // v5.14: prima le parole chiave, poi i cloze
  const kwM = [...md.matchAll(/\{\{k\|((?:(?!\{\{|\}\})[^\n])*)\}\}/g)].map(m => ({ start: m.index, end: m.index + m[0].length, inner: m[1] }));
  const cz = shuffle([...kwM, ...clozeMatches(md).filter(m => !kwM.some(k => m.start < k.end && m.end > k.start))].filter(m => splitHint(m.inner)[0].trim().length >= 2)).slice(0, n);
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
    const heads = shuffle(parseMdHeadings(md).list.filter(h => h.bodyLines > 0)).slice(0, n - out.length);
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
  const ro = typeof FirstRead !== 'undefined' ? FirstRead.dueToday(liveSecs())[0] : null;
  if (ro) out.push({ t: `Studia “${ro.title}”`, s: `l’avevi solo letta ${StudyLog.fmtDate(ro.readOnly.on).toLowerCase()}: pronta per un primo studio vero`, acts: [['Apri', `#/sec/${ro.id}/read`, out.length ? '' : 'primary'], ['▶ Presenta', `#/presenta/sec/${ro.id}`, '']] });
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
  const micro = '<button class="btn sm ub-home-btn" type="button" data-care="unblock" title="Bloccata o in doomscrolling? 10 s di stop + micro-avvio da 2 minuti e regole Se… allora…">🚀 Sblocca (2 min)</button><button class="btn sm" type="button" data-care="micro" title="Quando è difficile cominciare: una cosa piccola, poi puoi fermarti">⏱ Solo 5 minuti</button>';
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
    if (k === 'unblock') { Unblock.open(); return; }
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
    const ro = typeof FirstRead !== 'undefined' ? FirstRead.dueToday(liveSecs())[0] : null;
    if (ro) out.push({ t: `Studia “${ro.title}”`, s: `solo letta ${StudyLog.fmtDate(ro.readOnly.on).toLowerCase()}: comincia dai primi blocchi`, href: `#/sec/${ro.id}/read`, goal: ro.title });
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
  async start({ key = '', title = '', onText = null, onDone = null } = {}) {
    if (this.cur) { this.stop(); return; }
    if (!navigator.mediaDevices?.getUserMedia) { toast('Questo browser non può usare il microfono', 'err'); return; }
    if (typeof AudioRec !== 'undefined' && AudioRec.active) { toast('Stai già registrando una lezione: fermala prima'); return; }
    const cur = { key, title, onText, onDone, t0: Date.now(), st: null, level: 0, voice: false };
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
        if (k === 'again') { sh.close(); this.start({ key: r.key, title: r.title, onText: r.onText, onDone: r.onDone }); return; }
        if (k === 'close' || k === 'text') sh.close();
      }));
    };
    bind();
    const save = () => this.log({ key: r.key, title: String(r.title || '').slice(0, 120), score: sc.score, start: +m.start.toFixed(1), pauses: m.pauses, longest: Math.round(m.longest), ratio: +m.ratio.toFixed(2), wpm: metrics.wpm != null ? Math.round(metrics.wpm) : null, fpm: metrics.fpm != null ? +metrics.fpm.toFixed(1) : null, secs: Math.round(m.end - m.start) });
    // v5.15: chi ha aperto la registrazione (un allenamento) riceve trascrizione e punteggio
    const done = () => { if (r.onDone) try { r.onDone({ text: tx ? tx.text : '', score: sc.score }); } catch (err) { console.warn(err); } };
    if (!this.canTranscribe()) { save(); done(); return; }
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
      .finally(() => { save(); done(); });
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
   v5.14: 🔑 parole chiave e 🎯 allenamenti a difficoltà crescente
   Le parole chiave si segnano selezionandole ({{k|…}} negli appunti). Selezionando un pezzo
   di testo si crea un allenamento su quel pezzo, salvato nella sezione (sec.trains):
   livello 1 “Rimetti le parole” (le parole chiave tolte dal testo, da rimettere al posto giusto),
   livello 2 “Scrivile tu” (le scrivi senza aiuti, con “Non so”). Se nel pezzo non ci sono parole
   chiave, valgono i cloze e poi i grassetti.
   ===================================================================== */
const KW_RE = /\{\{k\|((?:(?!\{\{|\}\})[^\n])*)\}\}/g;
const kwPlain = t => stripMarks(stripCloze(String(t || ''))).replace(/\*\*|__|`/g, '').replace(/\s+/g, ' ').trim();
function keywordsOf(md) { return [...String(md || '').matchAll(KW_RE)].map(m => ({ start: m.index, end: m.index + m[0].length, text: kwPlain(m[1]) })).filter(k => k.text); }
const TRAIN_LEVELS = [
  { id: 'place', t: 'Rimetti le parole', d: 'Le parole chiave sono tolte dal testo: rimettile al posto giusto' },
  { id: 'order', t: 'Rimetti in ordine', d: 'I pezzi del testo sono mescolati: rimettili nell’ordine giusto' },
  { id: 'write', t: 'Scrivile tu', d: 'Scrivi le parole chiave mancanti, senza aiuti' },
  { id: 'rebuild', t: 'Dalle parole al testo', d: 'Vedi solo le parole chiave, in ordine: riscrivi il pezzo con parole tue' },
  { id: 'blank', t: 'Pagina bianca', d: 'Solo il titolo: scrivi tutte le parole chiave che ricordi, in qualsiasi ordine' },
  { id: 'voice', t: 'Spiegalo a voce', d: 'Spiegalo come all’esame: l’app misura la scioltezza e controlla quali parole chiave dici' },
  { id: 'ask', t: 'Domande', d: 'Domande come all’orale: la risposta è una parola chiave' }
];
const trLvIdx = id => TRAIN_LEVELS.findIndex(l => l.id === id);
// i link vecchi (5.14) usavano i numeri: 1 = rimetti, 2 = scrivile tu
const trLvOf = p => (/^\d+$/.test(String(p)) ? ({ 1: 'place', 2: 'write' })[+p] || TRAIN_LEVELS[Math.min(TRAIN_LEVELS.length, +p) - 1].id : trLvIdx(p) >= 0 ? p : 'place');
const trBest = (tr, id) => { const b = tr.best || {}; if (b[id] != null) return b[id]; if (id === 'place' && b[1] != null) return b[1]; if (id === 'write' && b[2] != null) return b[2]; return null; };
const trNorm = t => foldAccents(String(t || '').toLowerCase()).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const Train = {
  list(sec) { return Array.isArray(sec.trains) ? sec.trains : []; },
  // il pezzo di appunti dell’allenamento, com’è adesso (con le parole chiave aggiunte dopo)
  passage(sec, tr) {
    const md = String(sec.md || '');
    if (tr.whole) return { md, live: true };
    const r = tr.text ? findSourceRange(md, tr.text, tr.occ || 0) : null;
    const r2 = tr.text2 ? findSourceRange(md, tr.text2, tr.occ2 || 0) : null;
    if (r) {
      const a = md.lastIndexOf('\n', r.start - 1) + 1;
      const endAt = r2 && r2.end > r.end ? r2.end : r.end;
      let b = md.indexOf('\n', endAt); if (b < 0) b = md.length;
      return { md: md.slice(a, b), live: true };
    }
    return { md: tr.src || '', live: false };
  },
  // le risposte del pezzo: parole chiave, altrimenti cloze, altrimenti grassetti
  items(pmd) {
    const out = [];
    const take = (re, kind, g = m => m[1]) => {
      for (const m of pmd.matchAll(re)) {
        const t = kwPlain(kind === 'cz' ? splitHint(g(m))[0] : g(m));
        if (t && !out.some(o => m.index < o.end && m.index + m[0].length > o.start)) out.push({ start: m.index, end: m.index + m[0].length, text: t, kind });
      }
    };
    take(KW_RE, 'k');
    if (!out.length) clozeMatches(pmd).forEach(m => { const t = kwPlain(splitHint(m.inner)[0]); if (t) out.push({ start: m.start, end: m.end, text: t, kind: 'cz' }); });
    if (!out.length) take(/\*\*([^*\n]{2,60}?)\*\*/g, 'b');
    return out.sort((a, b) => a.start - b.start);
  },
  // il testo con dei segnaposto al posto delle risposte (poi diventano caselle o campi)
  html(pmd, items, slot) {
    let md = pmd;
    [...items].map((it, i) => ({ ...it, i })).sort((a, b) => b.start - a.start).forEach(it => { md = md.slice(0, it.start) + `QQTRS${it.i}QQ` + md.slice(it.end); });
    let html = renderMd(stripCloze(md));
    items.forEach((it, i) => { html = html.replace(`QQTRS${i}QQ`, slot(it, i)); });
    return html;
  },
  title(sec, pmd, first) {
    const at = Math.max(0, sec.md.indexOf(pmd));
    const line = sec.md.slice(0, at).split('\n').length - 1;
    const h = parseMdHeadings(sec.md).list.filter(x => x.line <= line).pop();
    const w = kwPlain(first).split(/\s+/).slice(0, 6).join(' ');
    return `${h ? `${kwPlain(h.title)} · ` : ''}“${w}${kwPlain(first).split(/\s+/).length > 6 ? '…' : ''}”`;
  },
  async create(sec, pieces) {
    const c = pieces[0], z = pieces[pieces.length - 1];
    const r = findSourceRange(sec.md, c.text, c.occurrence);
    if (!r) { toast('Non trovo questo pezzo negli appunti: selezionalo di nuovo', 'err'); return; }
    const tr = { id: uid(), text: c.text, occ: c.occurrence, ...(z !== c ? { text2: z.text, occ2: z.occurrence } : {}), created: Date.now(), best: {} };
    const p = this.passage(sec, tr);
    tr.src = p.md;
    tr.title = this.title(sec, p.md, c.text);
    const its = this.items(p.md);
    sec.trains = [...this.list(sec), tr];
    await saveSection(sec);
    if (!its.length) toast('Allenamento creato. In questo pezzo non ci sono ancora parole chiave: selezionale e tocca 🔑 Chiave', '', { label: 'Apri', fn: () => go(`#/allena/${sec.id}/${tr.id}/place`) });
    else { toast(`🎯 Allenamento creato: ${its.length} ${its[0].kind === 'k' ? 'parole chiave' : its[0].kind === 'cz' ? 'cloze' : 'parole in grassetto'}. Tornerà da solo nel Ripasso.`); go(`#/allena/${sec.id}/${tr.id}/place`); }
  },
  async wholeSection(sec) {
    let tr = this.list(sec).find(x => x.whole);
    if (!tr) { tr = { id: uid(), whole: true, title: 'Tutta la sezione', created: Date.now(), best: {} }; sec.trains = [...this.list(sec), tr]; await saveSection(sec); }
    go(`#/allena/${sec.id}/${tr.id}/${this.weakest(tr)}`);
  },
  // la riga in Leggi: quante parole chiave, la scaletta, gli allenamenti
  barHtml(sec) {
    const kws = keywordsOf(sec.md);
    const trs = this.list(sec);
    if (!kws.length && !trs.length) return '';
    return `<div class="kw-bar" role="group" aria-label="Parole chiave e allenamenti">
      ${kws.length ? `<span class="kw-n">🔑 ${kws.length} ${kws.length === 1 ? 'parola chiave' : 'parole chiave'}</span>
        <a class="btn sm ghost" href="#/scaletta/sec/${sec.id}" data-kw="ol" title="La scaletta dei titoli con le tue parole chiave, per ripetere">📋 Scaletta</a>` : ''}
      <button type="button" class="btn sm ghost" data-kw="trains">🎯 Allenamenti${trs.length ? ` (${trs.length})` : ''}</button>
    </div>`;
  },
  bindBar(body, sec) {
    $('[data-kw="ol"]', body)?.addEventListener('click', () => { state.olSrcWant = 'kw'; });
    $('[data-kw="trains"]', body)?.addEventListener('click', () => this.sheet(sec));
  },
  stars(tr) { return TRAIN_LEVELS.map(L => { const b = trBest(tr, L.id); return b == null ? '○' : b >= 90 ? '★' : b >= 60 ? '◐' : '○'; }).join(''); },
  // da dove ripartire: il livello fatto peggio; se vanno tutti bene, il primo non ancora provato
  weakest(tr) {
    const done = TRAIN_LEVELS.map(L => ({ id: L.id, b: trBest(tr, L.id) })).filter(x => x.b != null);
    if (!done.length) return 'place';
    const low = done.reduce((a, x) => (x.b < a.b ? x : a));
    if (low.b < 80) return low.id;
    const nx = TRAIN_LEVELS.find(L => trBest(tr, L.id) == null && (L.id !== 'voice' || navigator.mediaDevices?.getUserMedia));
    return nx ? nx.id : low.id;
  },
  // v5.15: ogni allenamento ha il suo ripasso; conta il primo risultato del giorno
  schedule(tr, score) {
    const today = todayStr();
    if (tr.srs?.day === today) return;
    if (tr.srs?.due && tr.srs.due > today) return;
    let q = score >= 90 ? 5 : score >= 70 ? 4 : score >= 50 ? 3 : 1;
    // appena creato: il primo ripasso è domani, qualunque sia il risultato
    if (!tr.srs && q > 3) q = 3;
    const s = nextSrs(tr.srs ? { ...tr.srs } : null, q, 'train');
    if (q < 3) { s.interval = 1; s.due = addDays(today, 1); }
    s.history = (s.history || []).slice(-30);
    delete s.prev;
    s.day = today;
    tr.srs = s;
  },
  // gli allenamenti da ripassare oggi (tutti quelli con la data passata)
  due(pool) {
    const t = todayStr(), out = [];
    for (const sec of pool) for (const tr of this.list(sec)) if (tr.srs?.due && tr.srs.due <= t) out.push({ sec, tr });
    return out.sort((a, b) => (a.tr.srs.due < b.tr.srs.due ? -1 : a.tr.srs.due > b.tr.srs.due ? 1 : 0));
  },
  row({ sec, tr }) {
    const lv = this.weakest(tr), L = TRAIN_LEVELS[trLvIdx(lv)];
    return `<li><a class="row" href="#/allena/${sec.id}/${tr.id}/${lv}">
      <span class="row-main"><span class="row-title">🎯 ${esc(tr.title || 'Allenamento')}</span>
        <span class="row-sub">${esc([nbById(sec.notebookId)?.name, sec.title].filter(Boolean).join(' · '))} · si parte da: ${esc(L.t)}</span></span>
      <span class="tr-stars" aria-label="Livelli">${this.stars(tr)}</span></a></li>`;
  },
  async sheet(sec) {
    const trs = this.list(sec);
    const sh = openSheet(`
      <h2>🎯 Allenamenti</h2>
      <p class="hint">Seleziona un pezzo degli appunti e tocca “🎯 Allenati” per crearne uno. Sette livelli, dal più facile: rimetti le parole, rimetti in ordine, scrivile tu, dalle parole al testo, pagina bianca, spiegalo a voce, domande. Ogni allenamento torna da solo nel Ripasso, dal livello che sai peggio.</p>
      ${trs.length ? `<ul class="list tr-list">${trs.map(tr => `<li><div class="row">
        <a class="row-main" href="#/allena/${sec.id}/${tr.id}/${this.weakest(tr)}"><span class="row-title">${esc(tr.title || 'Allenamento')} <span class="tr-stars">${this.stars(tr)}</span></span>
          <span class="row-sub">${tr.srs?.due ? `Ripasso ${esc(fmtDue(tr.srs.due))} · ` : ''}si parte da: ${esc(TRAIN_LEVELS[trLvIdx(this.weakest(tr))].t)}</span></a>
        <button type="button" class="btn sm ghost" data-trd="${tr.id}" aria-label="Elimina l’allenamento">✕</button></div></li>`).join('')}</ul>` : ''}
      <div class="modal-actions">
        ${keywordsOf(sec.md).length ? '<button type="button" class="btn ghost" data-trw>Su tutta la sezione</button>' : ''}
        <button type="button" class="btn primary" data-trx>Chiudi</button>
      </div>`, { label: 'Allenamenti' });
    sh.el.addEventListener('click', async e => {
      if (e.target.closest('a')) { sh.close(); return; }
      if (e.target.closest('[data-trx]')) { sh.close(); return; }
      if (e.target.closest('[data-trw]')) { sh.close(); this.wholeSection(sec); return; }
      const d = e.target.closest('[data-trd]');
      if (d) {
        const prev = this.list(sec);
        sec.trains = prev.filter(x => x.id !== d.dataset.trd);
        await saveSection(sec);
        d.closest('li').remove();
        toast('Allenamento eliminato', '', { label: 'Annulla', fn: async () => { sec.trains = prev; await saveSection(sec); route(); } });
        route();
      }
    });
  }
};
// confronto di una risposta scritta: uguale, quasi (un errore di battitura), sbagliata
// confronto di una risposta scritta: uguale, quasi (un errore di battitura), sbagliata
function trJudge(given, want) {
  const g = trNorm(given), w = trNorm(want);
  if (!g) return 'empty';
  if (g === w) return 'ok';
  const tol = w.length >= 10 ? 2 : w.length >= 5 ? 1 : 0;
  if (tol && editDist(g, w, tol) <= tol) return 'typo';
  return 'no';
}
// una risposta breve: va bene anche con un articolo o una parola in più (“l’insulina”)
function trLoose(given, want) {
  const r = trJudge(given, want);
  if (r === 'no' && trFound(given, want) && trNorm(given).split(' ').length <= trNorm(want).split(' ').length + 2) return 'ok';
  return r;
}
// una parola chiave compare in un testo libero? (anche con un errore di battitura)
function trFound(text, kw) {
  const t = ` ${trNorm(text)} `, w = trNorm(kw);
  if (!w) return false;
  if (t.includes(` ${w} `) || (w.length >= 6 && t.includes(w))) return true;
  const tw = t.trim().split(' '), n = w.split(' ').length;
  const tol = w.length >= 10 ? 2 : w.length >= 5 ? 1 : 0;
  if (!tol) return false;
  for (let i = 0; i + n <= tw.length; i++) { if (editDist(tw.slice(i, i + n).join(' '), w, tol) <= tol) return true; }
  return false;
}
// i pezzi da rimettere in ordine: le righe (punti dell’elenco, righe di tabella), altrimenti le frasi
function trOrderUnits(pmd) {
  const row = l => (/^\s*\|/.test(l) ? l.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim()).filter(Boolean).join(' · ') : l);
  let u = pmd.split('\n').map(l => l.trim()).filter(l => l && !/^\|?[\s:|-]+\|?$/.test(l) && !/^#{1,6}\s/.test(l)).map(row);
  if (u.length < 3) u = u.join(' ').split(/(?<=[.!?;])\s+(?=[\p{Lu}\d"“(])/u).map(x => x.trim()).filter(Boolean);
  return u.length >= 3 ? u.slice(0, 15).map(x => x.replace(/^\s*(?:[-*+]|\d+[.)])\s+/, '')) : [];
}
// la sottosequenza crescente più lunga: i pezzi già nell’ordine giusto tra loro
function trLis(a) {
  const n = a.length, len = Array(n).fill(1), prev = Array(n).fill(-1);
  for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) if (a[j] < a[i] && len[j] + 1 > len[i]) { len[i] = len[j] + 1; prev[i] = j; }
  let best = 0; for (let i = 1; i < n; i++) if (len[i] > len[best]) best = i;
  const keep = new Set();
  for (let i = n ? best : -1; i >= 0; i = prev[i]) keep.add(i);
  return keep;
}
// le frasi con un buco (per le domande senza AI)
function trBlankSentences(pmd, items) {
  return items.map(it => {
    const a = Math.max(pmd.lastIndexOf('\n', it.start) + 1, ...['. ', '; '].map(s => { const k = pmd.lastIndexOf(s, it.start); return k >= 0 ? k + 2 : 0; }));
    let b = pmd.length;
    ['\n', '. ', '; '].forEach(s => { const k = pmd.indexOf(s, it.end); if (k >= 0 && k < b) b = k + 1; });
    const q = kwPlain(pmd.slice(a, it.start)) + ' ＿＿＿ ' + kwPlain(pmd.slice(it.end, b));
    return { q: `Completa: ${q.replace(/^\s*(?:[-*+]|\d+[.)])\s+/, '').trim()}`, a: it.text };
  });
}
const TRQ_SYS = 'Sei un professore di medicina che interroga all’orale, in italiano. Ricevi un pezzo di appunti e un elenco di parole chiave. Per OGNI parola chiave scrivi UNA domanda breve e chiara la cui risposta esatta è proprio quella parola chiave, basandoti SOLO sul testo. Non scrivere la parola chiave (né una sua parte) nella domanda. Rispondi SOLO con JSON valido: {"domande":[{"q":"domanda","a":"parola chiave esatta"}]}';
const TRR_SYS = 'Sei un professore di medicina, in italiano. Confronta la ricostruzione scritta da una studentessa con il testo originale dei suoi appunti. Valuta solo il contenuto (non lo stile): cosa manca, cosa è sbagliato. Rispondi SOLO con JSON valido: {"voto": numero da 0 a 100, "mancano": ["concetti importanti assenti"], "errori": ["affermazioni sbagliate"], "commento": "una o due frasi incoraggianti e concrete"}';
let trSt = null, trDragOff = null;
function viewTrain(secId, trId, lvl) {
  const sec = secById(secId);
  if (!sec) return notFound('Questa sezione');
  const tr = Train.list(sec).find(x => x.id === trId);
  if (!tr) return notFound('Questo allenamento');
  const lv = trLvOf(lvl);
  const L = TRAIN_LEVELS[trLvIdx(lv)];
  const nextL = TRAIN_LEVELS[trLvIdx(lv) + 1];
  const P = Train.passage(sec, tr);
  const items = Train.items(P.md);
  const uniq = [...new Map(items.map(i => [trNorm(i.text), i.text])).values()];
  const key = `${secId}/${trId}/${lv}/${items.map(i => i.text).join('|')}`;
  if (!trSt || trSt.key !== key) {
    const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const units = lv === 'order' ? trOrderUnits(P.md) : [];
    let ord = shuffle(units.map((_, i) => i));
    if (ord.length > 2 && ord.every((v, i) => v === i)) ord = [ord[1], ord[0], ...ord.slice(2)];
    trSt = { key, fill: items.map(() => null), bank: shuffle(items.map((_, i) => i)), pick: null, checked: false, res: [], typed: items.map(() => ''), idk: new Set(), lock: new Set(),
      units, ord, sel: null, text: '', said: [], qs: null, qi: 0, qa: [], ai: null, aiBusy: false, voice: null, showKw: false };
  }
  const st = trSt;
  const kindLbl = items.length ? (items[0].kind === 'k' ? 'parole chiave' : items[0].kind === 'cz' ? 'cloze' : 'parole in grassetto') : '';
  const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
  const scoreCls = v => (v >= 90 ? 'top' : v >= 60 ? 'ok' : 'ko');
  // ---------- il contenuto di ogni livello
  let body = '', footer = '', score = null, retry = false;
  if (!items.length && lv !== 'order') {
    body = `<div class="empty"><p>In questo pezzo non ci sono parole chiave, cloze o grassetti. Vai in Leggi, seleziona le parole importanti e tocca <b>🔑 Chiave</b>.</p><a class="btn primary" href="#/sec/${sec.id}/read">Vai agli appunti</a></div>`;
  } else if (lv === 'place' || lv === 'write') {
    const used = new Set(st.fill.filter(x => x != null));
    const slot1 = (it, i) => {
      const f = st.fill[i], res = st.checked ? st.res[i] : '';
      return `<button type="button" class="tr-slot${f != null ? ' full' : ''}${res ? ` r-${res}` : ''}" data-s="${i}" aria-label="Spazio ${i + 1}${f != null ? `: ${esc(items[f].text)}` : ' vuoto'}">${f != null ? esc(items[f].text) : '&nbsp;'}</button>${st.checked && res !== 'ok' ? `<span class="tr-fix">${esc(it.text)}</span>` : ''}`;
    };
    const slot2 = (it, i) => {
      const res = st.checked ? st.res[i] : '';
      const ch = Math.max(4, Math.min(28, it.text.length + 1));
      if (st.idk.has(i)) return `<span class="tr-in-done r-idk" title="Non so">${esc(it.text)}</span>`;
      if (st.lock.has(i)) return `<span class="tr-in-done r-ok">${esc(it.text)}</span>`;
      return `<input class="tr-in${res ? ` r-${res}` : ''}" data-s="${i}" size="${ch}" style="width:${ch * 0.62 + 1.2}em" value="${esc(st.typed[i])}" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Parola mancante ${i + 1}" ${st.checked ? 'readonly' : ''}>${st.checked && (res === 'no' || res === 'empty') ? `<span class="tr-fix">${esc(it.text)}</span>` : st.checked && res === 'typo' ? `<span class="tr-fix typo">${esc(it.text)}</span>` : ''}`;
    };
    body = `<article class="notes tr-text">${Train.html(P.md, items, lv === 'place' ? slot1 : slot2)}</article>
      ${lv === 'place' ? `<div class="tr-bank" aria-label="Parole da rimettere">${st.bank.map(j => used.has(j) ? '' : `<button type="button" class="tr-chip${st.pick === j ? ' on' : ''}" data-w="${j}" aria-pressed="${st.pick === j}">${esc(items[j].text)}</button>`).join('') || (st.checked ? '' : '<span class="hint">Tutte al loro posto: controlla.</span>')}</div>` : ''}`;
    if (st.checked) { score = pct(st.res.filter(r => r === 'ok' || r === 'typo').length, items.length); retry = st.res.some(r => r !== 'ok' && r !== 'typo'); }
    footer = st.checked ? `${st.res.filter(r => r === 'ok' || r === 'typo').length} su ${items.length}${st.res.includes('typo') ? ' (con qualche errore di battitura)' : ''}${st.idk.size ? ` · ${st.idk.size} non so` : ''}`
      : `<div class="inline">${lv === 'write' ? '<button type="button" class="btn ghost" data-tr="idk" title="Mostra la parola del campo in cui sei (o del primo vuoto) e la segna come Non so">? Non so</button>' : ''}<button type="button" class="btn primary" data-tr="check">Controlla</button></div>`;
  } else if (lv === 'order') {
    if (!st.units.length) body = '<div class="empty"><p>Questo pezzo è troppo corto per rimetterlo in ordine (servono almeno tre righe o tre frasi).</p></div>';
    else {
      const keep = st.checked ? trLis(st.ord) : null;
      body = `<ol class="tr-ord">${st.ord.map((u, pos) => `<li class="tr-u${st.sel === pos ? ' on' : ''}${keep ? (keep.has(pos) ? ' r-ok' : ' r-no') : ''}">
        <button type="button" class="tr-u-t notes" data-u="${pos}" aria-pressed="${st.sel === pos}">${renderMd(stripCloze(st.units[u]))}${keep && !keep.has(pos) ? `<small class="tr-fix">va al posto ${u + 1}</small>` : ''}</button>
        ${st.checked ? '' : `<span class="tr-u-mv"><button type="button" class="btn sm ghost" data-um="${pos}:-1" aria-label="Più su" ${pos ? '' : 'disabled'}>↑</button><button type="button" class="btn sm ghost" data-um="${pos}:1" aria-label="Più giù" ${pos < st.ord.length - 1 ? '' : 'disabled'}>↓</button></span>`}
      </li>`).join('')}</ol>`;
      if (st.checked) { score = pct(keep.size, st.ord.length); retry = keep.size < st.ord.length; footer = `${keep.size} su ${st.ord.length} già nell’ordine giusto tra loro`; }
      else footer = '<div class="inline"><button type="button" class="btn primary" data-tr="check">Controlla l’ordine</button></div>';
    }
  } else if (lv === 'rebuild') {
    const got = st.checked ? uniq.map(k => trFound(st.text, k)) : [];
    body = `<div class="tr-kwline">${uniq.map((k, i) => `<span class="tr-kwc${st.checked ? (got[i] ? ' r-ok' : ' r-no') : ''}">${esc(k)}</span>`).join('<span class="tr-arr">→</span>')}</div>
      <textarea class="input tr-area" data-ta rows="9" placeholder="Riscrivi il pezzo con parole tue, usando le parole chiave…" ${st.checked ? 'readonly' : ''}>${esc(st.text)}</textarea>
      ${st.checked ? `<details class="tr-orig" open><summary>Il testo originale</summary><div class="notes">${renderMd(stripCloze(P.md))}</div></details>
        ${st.ai ? `<div class="tr-ai"><p><b>✨ ${st.ai.voto}/100</b> ${esc(st.ai.commento || '')}</p>${(st.ai.mancano || []).length ? `<p><b>Manca:</b> ${st.ai.mancano.map(esc).join('; ')}</p>` : ''}${(st.ai.errori || []).length ? `<p><b>Da correggere:</b> ${st.ai.errori.map(esc).join('; ')}</p>` : ''}</div>`
          : AI.ready() ? `<button type="button" class="btn" data-tr="ai" ${st.aiBusy ? 'disabled' : ''}>${st.aiBusy ? 'L’AI legge…' : '✨ Fammi correggere dall’AI'}</button>` : ''}` : ''}`;
    if (st.checked) { const n = got.filter(Boolean).length; score = st.ai ? Math.round((pct(n, uniq.length) + st.ai.voto) / 2) : pct(n, uniq.length); footer = `${n} parole chiave su ${uniq.length} nel tuo testo${st.ai ? ` · voto dell’AI ${st.ai.voto}` : ''}`; retry = true; }
    else footer = '<div class="inline"><button type="button" class="btn primary" data-tr="check">Controlla</button></div>';
  } else if (lv === 'blank') {
    const typed = st.said;
    let res = null;
    if (st.checked) {
      const usedT = new Set();
      res = uniq.map(k => { const j = typed.findIndex((t, x) => !usedT.has(x) && ['ok', 'typo'].includes(trLoose(t, k))); if (j >= 0) usedT.add(j); return j >= 0; });
      st.extra = typed.filter((_, x) => !usedT.has(x));
    }
    body = `<div class="tr-blank"><p class="tr-blank-t">${esc(tr.title || sec.title)}</p>
      ${st.checked ? '' : `<form class="pf-form" data-bf><input class="input" data-bin placeholder="Una parola chiave…" aria-label="Scrivi una parola chiave e premi Invio" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="enter"><button class="btn sm" type="submit">Aggiungi</button></form>`}
      <div class="tr-said">${typed.map((t, x) => `<span class="tr-kwc">${esc(t)}${st.checked ? '' : `<button type="button" class="tr-x" data-bx="${x}" aria-label="Togli">✕</button>`}</span>`).join('') || '<span class="hint">Ancora niente: comincia dalla prima che ti viene in mente.</span>'}</div>
      ${st.checked ? `<p><b>Ricordate:</b> ${uniq.filter((_, i) => res[i]).map(k => `<span class="tr-kwc r-ok">${esc(k)}</span>`).join(' ') || '–'}</p>
        <p><b>Dimenticate:</b> ${uniq.filter((_, i) => !res[i]).map(k => `<span class="tr-kwc r-no">${esc(k)}</span>`).join(' ') || 'nessuna'}</p>
        ${st.extra.length ? `<p class="hint">Non tra le parole chiave: ${st.extra.map(esc).join(', ')}</p>` : ''}` : ''}</div>`;
    if (st.checked) { const n = res.filter(Boolean).length; score = pct(n, uniq.length); retry = n < uniq.length; footer = `${n} su ${uniq.length} parole chiave ricordate`; }
    else footer = `<div class="inline"><button type="button" class="btn ghost" data-tr="check" title="Finisci e guarda quali mancano">Non me ne vengono altre</button><button type="button" class="btn primary" data-tr="check">Ho finito</button></div>`;
  } else if (lv === 'voice') {
    const V = st.voice;
    body = `<div class="tr-blank"><p class="tr-blank-t">${esc(tr.title || sec.title)}</p>
      <label class="check"><input type="checkbox" data-vk ${st.showKw ? 'checked' : ''}><span>Mostra le parole chiave mentre parli</span></label>
      ${st.showKw ? `<div class="tr-kwline">${uniq.map(k => `<span class="tr-kwc">${esc(k)}</span>`).join(' ')}</div>` : ''}
      ${!V ? `<p class="hint">Spiega il pezzo a voce come all’esame, poi tocca “Fine”. ${Fluency.canTranscribe() ? 'Gemini trascrive e controlla quali parole chiave hai detto.' : 'Dopo, segni tu le parole chiave che hai detto (con la chiave di Gemini lo farebbe da sola).'}</p>`
        : V.wait ? '<p class="hint">Trascrivo e controllo le parole chiave…</p>'
        : V.text != null && !V.self ? `<p><b>Dette:</b> ${uniq.filter((_, i) => V.got[i]).map(k => `<span class="tr-kwc r-ok">${esc(k)}</span>`).join(' ') || '–'}</p><p><b>Non dette:</b> ${uniq.filter((_, i) => !V.got[i]).map(k => `<span class="tr-kwc r-no">${esc(k)}</span>`).join(' ') || 'nessuna'}</p>`
        : `<p>Tocca le parole chiave che hai detto:</p><div class="tr-said">${uniq.map((k, i) => `<button type="button" class="tr-kwc tr-tog${V.got[i] ? ' r-ok' : ''}" data-vg="${i}" aria-pressed="${!!V.got[i]}">${esc(k)}</button>`).join('')}</div>`}</div>`;
    if (st.checked && V) { const n = V.got.filter(Boolean).length; score = Math.round(pct(n, uniq.length) * 0.7 + (V.flu || 0) * 0.3); retry = true; footer = `${n} su ${uniq.length} parole chiave dette · scioltezza ${V.flu ?? '–'}/100`; }
    else if (V && !V.wait && (V.self || V.text == null)) footer = '<div class="inline"><button type="button" class="btn primary" data-tr="vconfirm">Conferma</button></div>';
    else if (!V) footer = '<div class="inline"><button type="button" class="btn primary" data-tr="rec">🎙 Inizia a spiegare</button></div>';
  } else if (lv === 'ask') {
    if (!st.qs) {
      const key2 = uniq.join('|');
      if (tr.qs && tr.qsKey === key2) st.qs = tr.qs;
      else if (!AI.ready()) st.qs = trBlankSentences(P.md, items).sort(() => Math.random() - 0.5);
    }
    if (!st.qs) {
      body = `<div class="tr-blank"><p class="hint">${st.aiBusy ? 'L’AI prepara le domande…' : 'Le domande le prepara l’AI dai tuoi appunti, una per parola chiave.'}</p></div>`;
      footer = `<div class="inline"><button type="button" class="btn primary" data-tr="mkq" ${st.aiBusy ? 'disabled' : ''}>${st.aiBusy ? 'Preparo…' : '✨ Prepara le domande'}</button></div>`;
    } else if (st.qi < st.qs.length) {
      const q = st.qs[st.qi], a = st.qa[st.qi];
      body = `<div class="tr-q"><p class="tr-qn">Domanda ${st.qi + 1} di ${st.qs.length}${AI.ready() ? '' : ' · senza AI: frasi con un buco, in ordine sparso'}</p>
        <p class="tr-qq">${esc(q.q)}</p>
        <input class="input tr-qin" data-qin value="${esc(a ? a.given : '')}" ${a ? 'readonly' : ''} autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="La risposta" enterkeyhint="done">
        ${a ? `<p class="tr-qfb r-${a.r}">${a.r === 'ok' ? '✓ Giusto' : a.r === 'typo' ? `≈ Quasi: si scrive <b>${esc(q.a)}</b>` : a.r === 'idk' ? `Era <b>${esc(q.a)}</b>` : `✗ Era <b>${esc(q.a)}</b>`}</p>` : ''}</div>`;
      footer = a ? `<div class="inline"><button type="button" class="btn primary" data-tr="qnext">${st.qi + 1 < st.qs.length ? 'Avanti ▸' : 'Risultato'}</button></div>`
        : '<div class="inline"><button type="button" class="btn ghost" data-tr="qidk">? Non so</button><button type="button" class="btn primary" data-tr="qok">Rispondi</button></div>';
    } else {
      const ok = st.qa.filter(x => x && (x.r === 'ok' || x.r === 'typo')).length;
      score = pct(ok, st.qs.length); retry = ok < st.qs.length;
      body = `<ul class="tr-qres">${st.qs.map((q, i) => `<li class="r-${st.qa[i]?.r || 'empty'}"><span>${esc(q.q)}</span><b>${esc(q.a)}</b>${st.qa[i] && st.qa[i].r === 'no' ? `<small>tu: ${esc(st.qa[i].given)}</small>` : ''}</li>`).join('')}</ul>`;
      body += AI.ready() && tr.qs ? '<p><button type="button" class="btn sm ghost" data-tr="mkq-again">✨ Altre domande dall’AI</button></p>' : '';
      footer = `${ok} su ${st.qs.length} giuste`;
    }
  }
  const done = score != null;
  const best = trBest(tr, lv);
  setView(`<div class="trn">
    <div class="back-row"><a class="back" href="#/sec/${sec.id}/read">${esc(sec.title)}</a></div>
    <header class="page-head"><div><h1>🎯 ${esc(tr.title || 'Allenamento')}</h1>
      <p class="lede">${items.length ? `${items.length} ${kindLbl}` : 'Nessuna parola chiave'}${P.live ? '' : ' · questo pezzo non c’è più negli appunti: uso la copia salvata'}${tr.srs?.due ? ` · torna nel Ripasso ${esc(fmtDue(tr.srs.due))}` : ''}</p></div></header>
    <nav class="tr-levels" aria-label="Livelli">${TRAIN_LEVELS.map((x, i) => { const b = trBest(tr, x.id); return `<a class="tr-lv${x.id === lv ? ' on' : ''}${b != null ? ` b-${scoreCls(b)}` : ''}" href="#/allena/${secId}/${trId}/${x.id}" aria-current="${x.id === lv ? 'page' : 'false'}"><b>${i + 1}</b><span>${esc(x.t)}</span><small>${b == null ? '–' : `${b}%`}</small></a>`; }).join('')}</nav>
    <p class="hint">${esc(L.d)}${lv === 'place' ? '. Tocca una parola e poi il suo spazio (oppure trascinala). Un tocco su uno spazio pieno rimette la parola tra le altre.' : lv === 'write' ? '. Invio passa alla prossima; “Non so” la mostra e la conta come da rivedere.' : lv === 'order' ? '. Tocca un pezzo e poi il posto dove va (oppure usa ↑ ↓).' : ''}${best != null ? ` Il tuo meglio qui: ${best}%.` : ''}</p>
    ${body}
    <div class="tr-acts${done ? ' done' : ''}">
      ${done ? `<p class="tr-score ${scoreCls(score)}"><b>${score}%</b> ${footer}</p>
        <div class="inline">
          ${retry ? '<button type="button" class="btn" data-tr="retry-wrong">↻ Riprova</button>' : ''}
          <button type="button" class="btn ghost" data-tr="again">↺ Da capo</button>
          ${(() => { const nx = Train.due(liveSecs()).find(x => x.tr.id !== tr.id); return nx ? `<a class="btn" href="#/allena/${nx.sec.id}/${nx.tr.id}/${Train.weakest(nx.tr)}" title="Il prossimo allenamento da ripassare oggi">🎯 Prossimo allenamento</a>` : ''; })()}
          ${nextL ? `<a class="btn primary" href="#/allena/${secId}/${trId}/${nextL.id}">${trLvIdx(nextL.id) + 1} · ${esc(nextL.t)} ▸</a>` : `<a class="btn primary" href="#/scaletta/sec/${sec.id}" data-tr="ol">📋 Ripeti con la scaletta ▸</a>`}
        </div>` : footer}
    </div>
  </div>`);
  const root = $('#view .trn');
  const again = () => viewTrain(secId, trId, lv);
  { const on = $('.tr-lv.on', root), nav = $('.tr-levels', root); if (on && nav) nav.scrollLeft = Math.max(0, on.offsetLeft - nav.offsetLeft - 24); }
  // salvo il meglio del livello e, una volta al giorno, il prossimo ripasso dell’allenamento
  if (done && !st.saved) {
    st.saved = true;
    tr.best = { ...(tr.best || {}), [lv]: Math.max(score, trBest(tr, lv) ?? 0) };
    tr.last = Date.now();
    Train.schedule(tr, score);
    saveSection(sec);
    if (typeof Stats !== 'undefined') Stats.addLite();
  }
  const check = () => {
    if (lv === 'place') st.res = items.map((it, i) => (st.fill[i] == null ? 'empty' : trNorm(items[st.fill[i]].text) === trNorm(it.text) ? 'ok' : 'no'));
    else if (lv === 'write') {
      $$('.tr-in', root).forEach(inp => { st.typed[+inp.dataset.s] = inp.value; });
      st.res = items.map((it, i) => (st.idk.has(i) ? 'idk' : st.lock.has(i) ? 'ok' : trJudge(st.typed[i], it.text)));
    } else if (lv === 'rebuild') { st.text = $('[data-ta]', root)?.value || st.text; if (!st.text.trim()) { toast('Scrivi qualcosa prima di controllare'); return; } }
    st.checked = true; st.saved = false;
    again();
  };
  const placeW = (j, i) => { const prev = st.fill.indexOf(j); if (prev >= 0) st.fill[prev] = null; st.fill[i] = j; st.pick = null; again(); };
  root.addEventListener('click', async e => {
    const chip = e.target.closest('.tr-chip');
    if (chip && !st.checked) { const j = +chip.dataset.w; st.pick = st.pick === j ? null : j; again(); return; }
    const sl = e.target.closest('.tr-slot');
    if (sl && !st.checked) {
      const i = +sl.dataset.s;
      if (st.pick != null) placeW(st.pick, i); else if (st.fill[i] != null) { st.fill[i] = null; again(); } else toast('Prima tocca una parola qui sotto');
      return;
    }
    const u = e.target.closest('[data-u]');
    if (u && !st.checked) {
      const pos = +u.dataset.u;
      if (st.sel == null) st.sel = pos;
      else if (st.sel === pos) st.sel = null;
      else { const [x] = st.ord.splice(st.sel, 1); st.ord.splice(pos, 0, x); st.sel = null; }
      again(); return;
    }
    const um = e.target.closest('[data-um]');
    if (um && !st.checked) { const [pos, d] = um.dataset.um.split(':').map(Number); const to = pos + d; [st.ord[pos], st.ord[to]] = [st.ord[to], st.ord[pos]]; st.sel = null; again(); return; }
    const bx = e.target.closest('[data-bx]');
    if (bx) { st.said.splice(+bx.dataset.bx, 1); again(); return; }
    const vg = e.target.closest('[data-vg]');
    if (vg && st.voice) { const i = +vg.dataset.vg; st.voice.got[i] = !st.voice.got[i]; again(); return; }
    const b = e.target.closest('[data-tr]');
    if (!b) return;
    const k = b.dataset.tr;
    if (k === 'check') {
      if (lv === 'blank') { const v = $('[data-bin]', root)?.value.trim(); if (v) v.split(/\s*[,;]\s*/).filter(Boolean).forEach(x => st.said.push(x)); }
      check();
    } else if (k === 'ol') state.olSrcWant = 'kw';
    else if (k === 'again') { trSt = null; again(); }
    else if (k === 'retry-wrong') {
      if (lv === 'place') st.fill = st.fill.map((f, i) => (st.res[i] === 'ok' ? f : null));
      else if (lv === 'write') items.forEach((_, i) => { if (st.res[i] === 'ok' || st.res[i] === 'typo') st.lock.add(i); else { st.typed[i] = ''; st.idk.delete(i); } });
      else if (lv === 'blank') { /* tengo le parole già scritte e ne aggiungi altre */ }
      else if (lv === 'voice') st.voice = null;
      else if (lv === 'ask') { const wrong = st.qs.filter((_, i) => !(st.qa[i] && (st.qa[i].r === 'ok' || st.qa[i].r === 'typo'))); st.qs = wrong; st.qa = []; st.qi = 0; }
      else if (lv === 'rebuild') st.ai = null;
      st.checked = false; st.res = []; st.pick = null; st.saved = false;
      again();
    } else if (k === 'idk') {
      const ins = $$('.tr-in', root);
      ins.forEach(inp => { st.typed[+inp.dataset.s] = inp.value; });
      const cur = ins.find(x => x === document.activeElement) || ins.find(x => !x.value.trim()) || ins[0];
      if (!cur) return;
      st.idk.add(+cur.dataset.s);
      again();
      $$('.tr-in', $('#view .trn')).find(x => !x.value.trim())?.focus();
    } else if (k === 'ai') {
      st.aiBusy = true; again();
      try {
        const r = await AI.generate({ system: TRR_SYS, text: `TESTO ORIGINALE:\n${stripMarks(stripCloze(P.md))}\n\nRICOSTRUZIONE DELLA STUDENTESSA:\n${st.text}`, json: true, maxTokens: 1500 });
        const j = JSON.parse((String(r.text || '').match(/\{[\s\S]*\}/) || ['{}'])[0]);
        if (!Number.isFinite(+j.voto)) throw new Error('Risposta dell’AI non valida');
        st.ai = { voto: Math.max(0, Math.min(100, Math.round(+j.voto))), mancano: Array.isArray(j.mancano) ? j.mancano.map(String).slice(0, 8) : [], errori: Array.isArray(j.errori) ? j.errori.map(String).slice(0, 8) : [], commento: String(j.commento || '') };
        st.saved = false;
      } catch (err) { toast(`Correzione non riuscita: ${err.message || 'errore'}`, 'err'); }
      st.aiBusy = false;
      if (location.hash.startsWith(`#/allena/${secId}/${trId}/${lv}`)) again();
    } else if (k === 'rec') {
      Fluency.start({ key: `tr:${tr.id}`, title: tr.title || sec.title, onDone: ({ text, score: flu }) => {
        st.voice = { text: text || null, flu, got: uniq.map(kw => !!text && trFound(text, kw)), self: !text, wait: false };
        if (text) st.checked = true;
        st.saved = false;
        if (location.hash.startsWith(`#/allena/${secId}/${trId}/voice`)) again();
      }});
    } else if (k === 'vconfirm') { st.checked = true; st.saved = false; again(); }
    else if (k === 'mkq') {
      st.aiBusy = true; again();
      try {
        const r = await AI.generate({ system: TRQ_SYS, text: `APPUNTI:\n${stripMarks(stripCloze(P.md))}\n\nPAROLE CHIAVE:\n${uniq.join('\n')}`, json: true, maxTokens: 2000 });
        const j = JSON.parse((String(r.text || '').match(/\{[\s\S]*\}/) || ['{}'])[0]);
        const qs = (Array.isArray(j.domande) ? j.domande : []).map(x => ({ q: String(x.q || '').trim(), a: String(x.a || '').trim() })).filter(x => x.q && x.a);
        // la risposta deve essere una delle parole chiave
        const fixed = qs.map(x => ({ q: x.q, a: uniq.find(k2 => trNorm(k2) === trNorm(x.a)) || uniq.find(k2 => ['ok', 'typo'].includes(trLoose(x.a, k2))) || '' })).filter(x => x.a && !trFound(x.q, x.a));
        if (!fixed.length) throw new Error('nessuna domanda utilizzabile');
        tr.qs = fixed; tr.qsKey = uniq.join('|');
        await saveSection(sec);
        st.qs = fixed;
      } catch (err) { toast(`Domande non pronte: ${err.message || 'errore'}. Uso le frasi con il buco.`, 'err'); st.qs = trBlankSentences(P.md, items).sort(() => Math.random() - 0.5); }
      st.aiBusy = false;
      if (location.hash.startsWith(`#/allena/${secId}/${trId}/ask`)) again();
    } else if (k === 'qok' || k === 'qidk') {
      const v = $('[data-qin]', root)?.value || '';
      if (k === 'qok' && !v.trim()) { toast('Scrivi la risposta, oppure “Non so”'); return; }
      st.qa[st.qi] = { given: v, r: k === 'qidk' ? 'idk' : trLoose(v, st.qs[st.qi].a) };
      again();
    } else if (k === 'qnext') { st.qi++; st.saved = false; again(); setTimeout(() => $('[data-qin]')?.focus(), 30); }
    else if (k === 'mkq-again') { tr.qs = null; st.qs = null; st.qa = []; st.qi = 0; st.saved = false; await saveSection(sec); again(); }
  });
  root.addEventListener('change', e => { if (e.target.closest('[data-vk]')) { st.showKw = e.target.checked; again(); } });
  root.addEventListener('input', e => {
    const inp = e.target.closest('.tr-in');
    if (inp) st.typed[+inp.dataset.s] = inp.value;
    if (e.target.closest('[data-ta]')) st.text = e.target.value;
  });
  root.addEventListener('submit', e => {
    if (!e.target.closest('[data-bf]')) return;
    e.preventDefault();
    const inp = $('[data-bin]', root);
    const v = inp.value.trim();
    if (!v) return;
    v.split(/\s*[,;]\s*/).filter(Boolean).forEach(x => st.said.push(x));
    again();
    $('[data-bin]', $('#view .trn'))?.focus();
  });
  root.addEventListener('keydown', e => {
    if (e.key !== 'Enter') return;
    const inp = e.target.closest('.tr-in');
    if (inp) { e.preventDefault(); const ins = $$('.tr-in', root); const nx = ins[ins.indexOf(inp) + 1]; if (nx) nx.focus(); else check(); return; }
    if (e.target.closest('[data-qin]') && !e.target.readOnly) { e.preventDefault(); $('[data-tr="qok"]', root)?.click(); }
  });
  if (!st.checked) setTimeout(() => {
    if (!matchMedia('(pointer: fine)').matches) return;
    const f = lv === 'write' ? $$('.tr-in', root).find(x => !x.value.trim()) : lv === 'blank' ? $('[data-bin]', root) : lv === 'ask' ? $('[data-qin]:not([readonly])', root) : lv === 'rebuild' ? $('[data-ta]', root) : null;
    f?.focus();
  }, 50);
  // trascinare una parola sul suo spazio (dito, penna o mouse)
  if (lv === 'place' && !st.checked) {
    let drag = null;
    root.addEventListener('pointerdown', e => { const chip = e.target.closest('.tr-chip'); if (chip) drag = { j: +chip.dataset.w, x: e.clientX, y: e.clientY, ghost: null, chip }; });
    const onMove = e => {
      if (!drag) return;
      if (!drag.ghost && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 8) {
        drag.ghost = drag.chip.cloneNode(true); drag.ghost.classList.add('tr-ghost'); document.body.append(drag.ghost); drag.chip.classList.add('dragging');
      }
      if (drag.ghost) {
        e.preventDefault();
        drag.ghost.style.left = `${e.clientX}px`; drag.ghost.style.top = `${e.clientY}px`;
        $$('.tr-slot.over', root).forEach(x => x.classList.remove('over'));
        document.elementFromPoint(e.clientX, e.clientY)?.closest('.tr-slot')?.classList.add('over');
      }
    };
    const onUp = e => {
      if (!drag) return;
      const d = drag; drag = null;
      if (!d.ghost) return;
      d.ghost.remove(); d.chip.classList.remove('dragging');
      const el = document.elementFromPoint(e.clientX, e.clientY)?.closest('.tr-slot');
      if (el) { e.preventDefault(); placeW(d.j, +el.dataset.s); }
    };
    document.addEventListener('pointermove', onMove, { passive: false });
    document.addEventListener('pointerup', onUp);
    document.addEventListener('pointercancel', onUp);
    const off = () => { document.removeEventListener('pointermove', onMove); document.removeEventListener('pointerup', onUp); document.removeEventListener('pointercancel', onUp); };
    if (trDragOff) trDragOff();
    trDragOff = off;
    addCleanup(off);
  }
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

/* =====================================================================
   v5.44: 🚀 Sblocca lo studio (anti-procrastinazione e anti-doomscrolling)
   Tre leve replicate in letteratura:
   1) Frizione intenzionale “Stop Scroll” da 10 s (ispirata a One Sec, PNAS 2023)
   2) Micro-avvio da 2 minuti su 1 sola azione minuscola reale (abbassa l’avversione al compito)
   3) Regole personali “Se… allora…” (Implementation Intentions, Gollwitzer & Sheeran 2006)
      salvate in state.links ({ id: '_if_then', kind: 'ifthen' }) e sincronizzate su Drive.
   ===================================================================== */
const IFTHEN_ID = '_if_then';
const IFTHEN_DEFAULTS = [
  { id: 'r1', cue: 'mi siedo per studiare e sento voglia di aprire i social', act: 'premo 🚀 Sblocca e faccio solo 2 minuti', hits: 0 },
  { id: 'r2', cue: 'una sezione mi sembra troppo lunga o pesante', act: 'apro la Versione Essenziale o solo la 1ª diapositiva', hits: 0 },
  { id: 'r3', cue: 'finisce la pausa e fatico a rientrare', act: 'faccio solo 3 flashcard in scadenza', hits: 0 }
];

const Unblock = {
  rec() { return state.links.find(l => l.id === IFTHEN_ID) || null; },
  rules() {
    const r = this.rec();
    if (r && Array.isArray(r.rules)) return r.rules.slice();
    return IFTHEN_DEFAULTS.map(x => ({ ...x }));
  },
  async saveRules(list) {
    let r = this.rec();
    if (!r) r = { id: IFTHEN_ID, kind: 'ifthen', notebookId: '_ifthen', rules: [], created: Date.now() };
    r.rules = list.slice(0, 12);
    await saveLink(r);
    return r;
  },
  async bumpRule(id) {
    const list = this.rules();
    const it = list.find(x => x.id === id);
    if (!it) return;
    it.hits = (+it.hits || 0) + 1;
    it.last = todayStr();
    await this.saveRules(list);
  },
  // Genera micro-azioni minuscole da 2 minuti pescate dai dati reali dell'utente
  microStarters() {
    const out = [];
    const cc = cardCounts(state.cards);
    if (cc.l || cc.r) {
      out.push({
        k: 'cards',
        t: 'Solo 3 flashcard in scadenza',
        s: 'Senza guardare il totale: fai 3 carte e al suono del timer decidi se fermarti.',
        href: '#/study/all/ripassa',
        goal: 'Solo 3 flashcard (2 min)'
      });
    }
    const ro = typeof FirstRead !== 'undefined' ? FirstRead.dueToday(liveSecs())[0] : null;
    if (ro) {
      out.push({
        k: 'ro',
        t: `Leggi solo il 1° blocco di “${ro.title}”`,
        s: 'L’avevi solo letta: 2 minuti per rompere il ghiaccio.',
        href: `#/sec/${ro.id}/read`,
        goal: `1° blocco di ${ro.title}`
      });
    }
    const due = liveSecs().filter(isDue).sort(sortDue)[0];
    if (due) {
      out.push({
        k: 'due-pres',
        t: `Guarda solo la 1ª diapositiva di “${due.title}”`,
        s: 'In scadenza oggi: un solo pezzo alla volta, zero pressione.',
        href: `#/presenta/sec/${due.id}`,
        goal: `1ª diapositiva: ${due.title}`
      });
    }
    const ex = typeof eqPrepOf === 'function' ? examTodayPick() : null;
    if (ex && !ex.done) {
      const q = ex.o.x.q.length > 54 ? `${ex.o.x.q.slice(0, 53)}…` : ex.o.x.q;
      if (ex.kind === 'rev') {
        out.push({
          k: 'exam-ol',
          t: `Ripeti solo la frase d’apertura: “${q}”`,
          s: 'Piano d’esame di oggi: basta iniziare dalla prima riga della scaletta.',
          href: `#/scaletta/eq/${ex.o.x.id}`,
          goal: `Apertura scaletta: ${q}`
        });
      } else if (ex.o.secs?.[0]) {
        out.push({
          k: 'exam-sec',
          t: `Leggi solo i titoli di “${ex.o.secs[0].title}”`,
          s: 'Piano d’esame di oggi: orientamento rapido da 2 minuti.',
          href: `#/sec/${ex.o.secs[0].id}/read`,
          goal: `Titoli di ${ex.o.secs[0].title}`
        });
      }
    }
    const r = Resume.target();
    if (r && !out.some(o => o.href.includes(r.sec.id))) {
      out.push({
        k: 'resume',
        t: `Riprendi 2 minuti da “${r.sec.title}”`,
        s: 'Esattamente dal punto in cui eri rimasta.',
        href: '#/resume',
        goal: `Riprendi: ${r.sec.title}`
      });
    }
    if (!out.length) {
      const any = liveSecs().find(s => String(s.md || '').trim());
      if (any) {
        out.push({
          k: 'any',
          t: `Leggi solo le prime 5 righe di “${any.title}”`,
          s: 'Il passo più piccolo possibile per riaccendere il flusso.',
          href: `#/sec/${any.id}/read`,
          goal: `Prime righe: ${any.title}`
        });
      }
    }
    return out;
  },
  open({ skipFriction = false } = {}) {
    if ($('#modalRoot').children.length) return;
    const starters = this.microStarters();
    let pickIdx = 0;
    let phase = skipFriction ? 'start' : 'stop'; // 'stop' (10s) | 'start' (2 min) | 'rules'
    let secLeft = 10;
    let timer = 0;
    let activeRuleId = '';

    const sh = openSheet('<div id="ubRoot"></div>', {
      label: 'Sblocca lo studio',
      onClose: () => { clearInterval(timer); }
    });
    const root = $('#ubRoot', sh.el);

    const stopTimer = () => { clearInterval(timer); timer = 0; };

    const startFrictionCountdown = () => {
      stopTimer();
      secLeft = 10;
      timer = setInterval(() => {
        secLeft--;
        const num = $('#ubSec', root);
        const bar = $('#ubBar', root);
        const cue = $('#ubBreathCue', root);
        if (num) num.textContent = secLeft > 0 ? `${secLeft}s` : '✓';
        if (bar) bar.style.width = `${Math.min(100, ((10 - Math.max(0, secLeft)) / 10) * 100)}%`;
        if (cue) cue.textContent = secLeft > 5 ? 'Inspira piano dal naso…' : secLeft > 0 ? 'Espira lungo dalla bocca…' : 'Pronta a scegliere con calma.';
        if (secLeft <= 0) {
          stopTimer();
          setTimeout(() => { if (phase === 'stop' && root.isConnected) { phase = 'start'; draw(); } }, 450);
        }
      }, 1000);
    };

    const draw = () => {
      const rules = this.rules();
      const topRule = rules[0] || null;
      if (phase === 'stop') {
        root.innerHTML = `
          <div class="ub-stop">
            <span class="ub-k">🛑 Stop Scroll · 10 secondi</span>
            <h2>Fermati un respiro prima di scorrere</h2>
            <p class="sheet-sub">Quando il compito sembra grosso, il cervello cerca sollievo immediato. Dieci secondi di pausa bastano per passare dal pilota automatico a una scelta tua.</p>
            <div class="ub-ring-wrap">
              <div class="ub-ring"><b id="ubSec">${secLeft}s</b></div>
              <span class="ub-bcue" id="ubBreathCue">Inspira piano dal naso…</span>
              <div class="ub-prog"><i id="ubBar" style="width:${((10 - secLeft) / 10) * 100}%"></i></div>
            </div>
            ${topRule ? `<blockquote class="ub-rule-quote"><b>Se</b> ${esc(topRule.cue)} → <b>allora</b> ${esc(topRule.act)}</blockquote>` : ''}
            <div class="modal-actions ub-acts">
              <button type="button" class="btn ghost" data-ub="rules">📋 Le mie regole (${rules.length})</button>
              <button type="button" class="btn ghost" data-ub="close">Chiudi</button>
              <button type="button" class="btn primary" data-ub="go-start">Salta e inizia 2 min →</button>
            </div>
          </div>`;
        startFrictionCountdown();
        return;
      }

      stopTimer();
      if (phase === 'rules') {
        root.innerHTML = `
          <h2>📋 Regole “Se… allora…”</h2>
          <p class="sheet-sub">Le <em>Implementation Intentions</em> (Gollwitzer &amp; Sheeran) collegano in anticipo un momento critico a una micro-azione precisa, riducendo lo sforzo di decidere sul momento. Si sincronizzano su Google Drive.</p>
          <ul class="ub-rules-list">
            ${rules.map(r => `
              <li class="ub-rule-it">
                <div class="ub-rule-txt">
                  <span><b>Se</b> ${esc(r.cue)}</span>
                  <span><b>→ allora</b> ${esc(r.act)}</span>
                  ${r.hits ? `<small class="muted-inline">usata ${r.hits} ${r.hits === 1 ? 'volta' : 'volte'}</small>` : ''}
                </div>
                <button type="button" class="btn sm ghost danger" data-ub-del="${esc(r.id)}" aria-label="Elimina regola">✕</button>
              </li>`).join('') || '<li class="hint">Nessuna regola ancora. Aggiungine una qui sotto.</li>'}
          </ul>
          <div class="ub-rule-form">
            <label class="field"><span>Se… <small class="muted-inline">(il momento in cui ti blocchi)</small></span>
              <input class="input" id="ubCue" maxlength="120" placeholder="Es. mi siedo dopo pranzo e prendo il telefono"></label>
            <label class="field"><span>Allora… <small class="muted-inline">(la micro-azione da 2 minuti)</small></span>
              <input class="input" id="ubAct" maxlength="120" placeholder="Es. apro 🚀 Sblocca e faccio 3 flashcard"></label>
            <button type="button" class="btn sm" data-ub="add-rule">＋ Aggiungi regola</button>
          </div>
          <div class="modal-actions">
            <button type="button" class="btn primary" data-ub="go-start">← Torna al micro-avvio</button>
          </div>`;
        return;
      }

      // phase === 'start': scelta micro-azione da 2 minuti
      const cur = starters.length ? starters[pickIdx % starters.length] : null;
      root.innerHTML = `
        <span class="ub-k">🚀 Micro-avvio · solo 2 minuti</span>
        <h2>Qual è la cosa più piccola che puoi fare adesso?</h2>
        <p class="sheet-sub">Impegno minimo: <b>2 minuti</b>. Quando suona il timer puoi chiudere davvero senza sensi di colpa — spesso però, rotto il ghiaccio, viene naturale continuare.</p>
        ${cur ? `
          <div class="ub-card">
            <div class="ub-card-main">
              <strong>${esc(cur.t)}</strong>
              <span>${esc(cur.s)}</span>
            </div>
            <div class="ub-card-acts">
              <button type="button" class="btn primary" data-ub="launch2">▶ Inizia 2 minuti</button>
              <button type="button" class="btn" data-ub="launch5">5 min</button>
              ${starters.length > 1 ? '<button type="button" class="btn sm ghost" data-ub="next" title="Proponi un’altra micro-azione">↻ Un’altra</button>' : ''}
            </div>
          </div>` : '<p class="hint">Importa prima una sezione o qualche flashcard per avere un micro-avvio automatico.</p>'}
        ${rules.length ? `
          <div class="ub-rules-pick">
            <div class="ub-rp-head">
              <span>Quale regola “Se… allora…” stai usando?</span>
              <button type="button" class="link-btn" data-ub="rules">Modifica</button>
            </div>
            <div class="ub-rp-chips">
              ${rules.slice(0, 4).map(r => `<button type="button" class="ub-rp-chip${activeRuleId === r.id ? ' on' : ''}" data-ub-rule="${esc(r.id)}" aria-pressed="${activeRuleId === r.id}"><b>Se</b> ${esc(r.cue)} → ${esc(r.act)}</button>`).join('')}
            </div>
          </div>` : ''}
        <div class="modal-actions ub-acts">
          <button type="button" class="btn ghost" data-ub="breath">🫁 1 min di respiro prima</button>
          <button type="button" class="btn ghost" data-ub="rules">📋 Regole</button>
          <button type="button" class="btn ghost" data-ub="close">Chiudi</button>
        </div>`;
    };

    draw();

    root.addEventListener('click', async e => {
      const del = e.target.closest('[data-ub-del]');
      if (del) {
        const next = this.rules().filter(x => x.id !== del.dataset.ubDel);
        await this.saveRules(next);
        draw();
        return;
      }
      const rb = e.target.closest('[data-ub-rule]');
      if (rb) {
        activeRuleId = activeRuleId === rb.dataset.ubRule ? '' : rb.dataset.ubRule;
        draw();
        return;
      }
      const act = e.target.closest('[data-ub]')?.dataset.ub;
      if (!act) return;
      if (act === 'close') { sh.close(); return; }
      if (act === 'go-start') { phase = 'start'; draw(); return; }
      if (act === 'rules') { phase = 'rules'; draw(); return; }
      if (act === 'next') { pickIdx = (pickIdx + 1) % Math.max(1, starters.length); draw(); return; }
      if (act === 'breath') { sh.close(); go('#/pausa/breath'); return; }
      if (act === 'add-rule') {
        const cue = ($('#ubCue', root)?.value || '').trim().replace(/^se\s+/i, '');
        const ra = ($('#ubAct', root)?.value || '').trim().replace(/^allora\s+/i, '');
        if (!cue || !ra) { toast('Compila sia “Se…” sia “Allora…”'); return; }
        const list = this.rules();
        list.unshift({ id: uid(), cue, act: ra, hits: 0 });
        await this.saveRules(list);
        toast('Regola “Se… allora…” salvata');
        draw();
        return;
      }
      if (act === 'launch2' || act === 'launch5') {
        const cur = starters.length ? starters[pickIdx % starters.length] : null;
        if (!cur) return;
        const mins = act === 'launch5' ? 5 : 2;
        if (activeRuleId) await this.bumpRule(activeRuleId);
        sh.close();
        Focus.startMicro(cur.goal, cur.href, mins);
      }
    });
  }
};

/* =====================================================================
   v4.91 + v5.44: Hub ☕ Pausa rigenerante (il tempo qui NON conta come studio)
   5 modalità scientificamente fondate:
   1) 🧩 Sudoku (logica visiva, salvato)
   2) 🟦 Nonogram 5×5 / 7×7 (micro-puzzle visuo-spaziale a chiusura netta)
   3) 🔢 Mini-2048 con obiettivo finito (256 / 512 / 1024 — zero loop infinito)
   4) 🌑 Riposo vigile / Waking Rest (3–5 min senza stimoli per consolidare)
   5) 🫁 Sospiri ciclici / Cyclic Sighing (doppia inspirazione + espirazione lunga)
   ===================================================================== */
const Sudoku = {
  KEY: 'nb-sudoku',
  load() { try { return JSON.parse(localStorage.getItem(this.KEY) || 'null'); } catch { return null; } },
  save(g) { try { localStorage.setItem(this.KEY, JSON.stringify(g)); } catch { /* niente */ } },
  solve(b, count = false, limit = 2) {
    let found = 0;
    const g = b.slice();
    const ok = (i, v) => {
      const r = Math.floor(i / 9), c = i % 9, br = r - r % 3, bc = c - c % 3;
      for (let k = 0; k < 9; k++) if (g[r * 9 + k] === v || g[k * 9 + c] === v || g[(br + Math.floor(k / 3)) * 9 + bc + k % 3] === v) return false;
      return true;
    };
    const rec = () => {
      let best = -1, bestOpts = null;
      for (let i = 0; i < 81; i++) if (!g[i]) {
        const opts = []; for (let v = 1; v <= 9; v++) if (ok(i, v)) opts.push(v);
        if (!opts.length) return false;
        if (!bestOpts || opts.length < bestOpts.length) { best = i; bestOpts = opts; if (opts.length === 1) break; }
      }
      if (best < 0) { found++; return !count || found >= limit; }
      const opts = count ? bestOpts : bestOpts.sort(() => Math.random() - 0.5);
      for (const v of opts) { g[best] = v; if (rec()) return true; }
      g[best] = 0;
      return false;
    };
    const r = rec();
    return count ? found : (r ? g : null);
  },
  make(level) {
    const full = this.solve(Array(81).fill(0));
    const puz = full.slice();
    const target = { easy: 38, mid: 31, hard: 26 }[level] || 32;
    const order = [...Array(81).keys()].sort(() => Math.random() - 0.5);
    let filled = 81;
    for (const i of order) {
      if (filled <= target) break;
      const keep = puz[i]; puz[i] = 0;
      if (this.solve(puz, true, 2) !== 1) puz[i] = keep; else filled--;
    }
    return { level, puz, sol: full, cur: puz.slice(), notes: Array(81).fill(0), t0: Date.now(), spent: 0, errors: 0, done: false };
  }
};

/* ---------- 🟦 Nonogram (5×5 e 7×7, micro-puzzle visuo-spaziale a chiusura netta) ---------- */
const Nonogram = {
  KEY: 'nb-nonogram',
  load() { try { return JSON.parse(localStorage.getItem(this.KEY) || 'null'); } catch { return null; } },
  save(g) { try { localStorage.setItem(this.KEY, JSON.stringify(g)); } catch { /* niente */ } },
  cluesOf(line) {
    const out = [];
    let run = 0;
    for (const v of line) {
      if (v === 1) run++;
      else if (run) { out.push(run); run = 0; }
    }
    if (run) out.push(run);
    return out.length ? out : [0];
  },
  gridClues(grid, n) {
    const rows = [], cols = [];
    for (let r = 0; r < n; r++) rows.push(this.cluesOf(grid.slice(r * n, (r + 1) * n)));
    for (let c = 0; c < n; c++) {
      const col = [];
      for (let r = 0; r < n; r++) col.push(grid[r * n + c]);
      cols.push(this.cluesOf(col));
    }
    return { rows, cols };
  },
  sameClue(a, b) {
    return a.length === b.length && a.every((v, i) => v === b[i]);
  },
  isSolved(g) {
    if (!g || !Array.isArray(g.cur)) return false;
    const n = g.n;
    const curBin = g.cur.map(v => (v === 1 ? 1 : 0));
    const curC = this.gridClues(curBin, n);
    return curC.rows.every((r, i) => this.sameClue(r, g.rowClues[i]))
      && curC.cols.every((c, i) => this.sameClue(c, g.colClues[i]));
  },
  make(n = 5) {
    const size = n === 7 ? 7 : 5;
    let sol = null;
    for (let tries = 0; tries < 40; tries++) {
      const g = Array.from({ length: size * size }, () => (Math.random() < (size === 5 ? 0.56 : 0.54) ? 1 : 0));
      const { rows, cols } = this.gridClues(g, size);
      const okRows = rows.every(r => r[0] > 0 && !(r.length === 1 && r[0] === size));
      const okCols = cols.every(c => c[0] > 0 && !(c.length === 1 && c[0] === size));
      const filled = g.reduce((a, b) => a + b, 0);
      if (okRows && okCols && filled >= Math.floor(size * size * 0.42) && filled <= Math.ceil(size * size * 0.68)) {
        sol = g;
        break;
      }
    }
    if (!sol) {
      sol = Array.from({ length: size * size }, (_, i) => ((i + Math.floor(i / size)) % 2 === 0 ? 1 : 0));
    }
    const { rows, cols } = this.gridClues(sol, size);
    return { n: size, sol, cur: Array(size * size).fill(0), rowClues: rows, colClues: cols, spent: 0, done: false };
  }
};

/* ---------- 🔢 Mini-2048 con obiettivo finito (256 / 512 / 1024 — chiusura netta) ---------- */
const Mini2048 = {
  KEY: 'nb-mini2048',
  BEST_KEY: 'nb-mini2048-best',
  load() { try { return JSON.parse(localStorage.getItem(this.KEY) || 'null'); } catch { return null; } },
  save(g) { try { localStorage.setItem(this.KEY, JSON.stringify(g)); } catch { /* niente */ } },
  best() { try { return +localStorage.getItem(this.BEST_KEY) || 0; } catch { return 0; } },
  saveBest(sc) { if (sc > this.best()) { try { localStorage.setItem(this.BEST_KEY, String(sc)); } catch { /* niente */ } } },
  spawn(board) {
    const empty = [];
    for (let i = 0; i < 16; i++) if (!board[i]) empty.push(i);
    if (!empty.length) return -1;
    const at = empty[Math.floor(Math.random() * empty.length)];
    board[at] = Math.random() < 0.88 ? 2 : 4;
    return at;
  },
  make(goal = 256) {
    const target = [256, 512, 1024].includes(+goal) ? +goal : 256;
    const board = Array(16).fill(0);
    this.spawn(board);
    this.spawn(board);
    return { board, goal: target, score: 0, moves: 0, won: false, keepGoing: false, over: false };
  },
  slideLine(line) {
    const nz = line.filter(v => v > 0);
    const out = [];
    let gained = 0;
    for (let i = 0; i < nz.length; i++) {
      if (i + 1 < nz.length && nz[i] === nz[i + 1]) {
        const v = nz[i] * 2;
        out.push(v);
        gained += v;
        i++;
      } else {
        out.push(nz[i]);
      }
    }
    while (out.length < 4) out.push(0);
    return { line: out, gained };
  },
  canMove(b) {
    for (let i = 0; i < 16; i++) {
      if (!b[i]) return true;
      const r = Math.floor(i / 4), c = i % 4;
      if (c < 3 && b[i] === b[i + 1]) return true;
      if (r < 3 && b[i] === b[i + 4]) return true;
    }
    return false;
  },
  move(g, dir) {
    if (!g || g.over || (g.won && !g.keepGoing)) return { moved: false };
    const b = g.board.slice();
    let changed = false, gained = 0;
    const getLine = k => {
      if (dir === 'left') return [b[k * 4], b[k * 4 + 1], b[k * 4 + 2], b[k * 4 + 3]];
      if (dir === 'right') return [b[k * 4 + 3], b[k * 4 + 2], b[k * 4 + 1], b[k * 4]];
      if (dir === 'up') return [b[k], b[k + 4], b[k + 8], b[k + 12]];
      return [b[k + 12], b[k + 8], b[k + 4], b[k]];
    };
    const setLine = (k, ln) => {
      const idxs = dir === 'left' ? [k * 4, k * 4 + 1, k * 4 + 2, k * 4 + 3]
        : dir === 'right' ? [k * 4 + 3, k * 4 + 2, k * 4 + 1, k * 4]
        : dir === 'up' ? [k, k + 4, k + 8, k + 12]
        : [k + 12, k + 8, k + 4, k];
      idxs.forEach((pos, j) => {
        if (b[pos] !== ln[j]) changed = true;
        b[pos] = ln[j];
      });
    };
    for (let k = 0; k < 4; k++) {
      const res = this.slideLine(getLine(k));
      setLine(k, res.line);
      gained += res.gained;
    }
    if (!changed) return { moved: false };
    const spawned = this.spawn(b);
    g.board = b;
    g.score += gained;
    g.moves = (g.moves || 0) + 1;
    this.saveBest(g.score);
    const maxTile = Math.max(...b);
    if (!g.won && maxTile >= g.goal) g.won = true;
    g.over = !this.canMove(b);
    this.save(g);
    return { moved: true, gained, spawned };
  }
};

// Breve suono dolce (campanella morbida) tramite Web Audio alla fine del Riposo vigile o dei Sospiri ciclici
function pauseSoftChime() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    const now = ctx.currentTime;
    [523.25, 659.25].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.22);
      gain.gain.setValueAtTime(0.0001, now + i * 0.22);
      gain.gain.exponentialRampToValueAtTime(0.12, now + i * 0.22 + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.22 + 1.1);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.22);
      osc.stop(now + i * 0.22 + 1.15);
    });
    setTimeout(() => { try { ctx.close(); } catch { /* niente */ } }, 1800);
  } catch { /* niente */ }
  try { navigator.vibrate?.([70, 60, 90]); } catch { /* niente */ }
}

const PAUSE_TABS = [
  ['nonogram', '🟦 Nonogram', 'Micro-puzzle visivo (2–4 min)'],
  ['2048', '🔢 Mini-2048', 'Obiettivo finito 256 / 512 / 1024'],
  ['sudoku', '🧩 Sudoku', 'Logica classica con note'],
  ['rest', '🌑 Riposo vigile', '3–5 min senza stimoli per consolidare'],
  ['breath', '🫁 Sospiri ciclici', 'Doppia inspirazione + espirazione lunga']
];
const PAUSE_TAB_KEY = 'nb-pause-tab';

function viewPause(initialTab = '') {
  let tab = PAUSE_TABS.some(x => x[0] === initialTab) ? initialTab : (() => {
    try { const s = localStorage.getItem(PAUSE_TAB_KEY); return PAUSE_TABS.some(x => x[0] === s) ? s : 'nonogram'; } catch { return 'nonogram'; }
  })();
  const setTab = next => {
    tab = next;
    try { localStorage.setItem(PAUSE_TAB_KEY, tab); } catch { /* niente */ }
  };

  // Timer globale della pausa (per avvisi morbidi a 5 e 10 min)
  const pauseStartedAt = Date.now();
  let warned5 = false, warned10 = false;
  const fmtSec = sec => { const s = Math.max(0, Math.floor(sec)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  const fmtMs = ms => fmtSec(ms / 1000);

  // Stato Sudoku
  let sd = Sudoku.load();
  let sdSel = -1, sdNote = false;
  let sdBase = sd ? sd.spent || 0 : 0, sdSince = Date.now();
  const sdElapsed = () => (sd && sd.done ? sd.spent : sdBase + (Date.now() - sdSince));
  const sdPersist = () => { if (sd) Sudoku.save({ ...sd, spent: sdElapsed() }); };
  const SD_LV = { easy: 'Facile', mid: 'Medio', hard: 'Difficile' };

  // Stato Nonogram
  let ng = Nonogram.load();
  if (!ng || !Array.isArray(ng.cur)) { ng = Nonogram.make(5); Nonogram.save(ng); }
  let ngTool = 'fill'; // 'fill' | 'mark'
  let ngBase = ng.spent || 0, ngSince = Date.now();
  const ngElapsed = () => (ng.done ? ng.spent : ngBase + (Date.now() - ngSince));
  const ngPersist = () => { if (ng) Nonogram.save({ ...ng, spent: ngElapsed() }); };

  // Stato Mini-2048
  let m2 = Mini2048.load();
  if (!m2 || !Array.isArray(m2.board)) { m2 = Mini2048.make(256); Mini2048.save(m2); }
  let m2LastSpawn = -1;

  // Stato Riposo vigile (Waking Rest)
  let wrMins = 3, wrActive = false, wrDone = false, wrUntil = 0, wrWake = null;
  const wrReleaseWake = () => { if (wrWake) { try { wrWake.release(); } catch { /* niente */ } wrWake = null; } };

  // Stato Sospiri ciclici (Cyclic Sighing: 2.5s in1, 1.2s in2, 6.0s out = 9.7s/ciclo)
  const CS_PHASES = [
    { key: 'in1', label: 'Inspira dal naso', sub: 'Riempi i polmoni con calma', ms: 2500 },
    { key: 'in2', label: '+ Secondo micro-inspiro', sub: 'Un piccolo sorso d’aria extra dal naso', ms: 1200 },
    { key: 'out', label: 'Espira lentamente', sub: 'Lascia andare tutta l’aria dalla bocca', ms: 6000 }
  ];
  const CS_CYCLE = CS_PHASES.reduce((a, p) => a + p.ms, 0);
  let csMins = 2, csActive = false, csDone = false, csStart = 0, csUntil = 0, csRaf = 0;

  const stopTimers = () => {
    cancelAnimationFrame(csRaf);
    csRaf = 0;
    wrReleaseWake();
    document.body.classList.remove('wr-dark-on');
  };

  setView('<div id="pzWrap"></div>');
  const wrap = $('#pzWrap');

  const navBarHtml = () => `
    <header class="page-head pz-head">
      <div>
        <h1>☕ Pausa rigenerante</h1>
        <p class="lede">Stacca bene per 2–5 minuti: il tempo passato qui <b>non conta</b> come studio nelle statistiche.</p>
      </div>
      <div class="inline">
        <button type="button" class="btn sm" data-pz="unblock" title="Pronta a riprendere? Micro-avvio da 2 minuti">🚀 Riprendi (2 min)</button>
        <button type="button" class="btn sm ghost" data-pz="back">Torna indietro</button>
      </div>
    </header>
    <div class="pz-tabs" role="tablist" aria-label="Scegli il tipo di pausa">
      ${PAUSE_TABS.map(([k, l, tip]) => `<button type="button" role="tab" class="sf-chip${tab === k ? ' on' : ''}" data-pz-tab="${k}" aria-selected="${tab === k}" title="${esc(tip)}">${l}</button>`).join('')}
    </div>`;

  const renderNonogram = () => {
    const n = ng.n;
    const curBin = ng.cur.map(v => (v === 1 ? 1 : 0));
    const curC = Nonogram.gridClues(curBin, n);
    const rowOk = ng.rowClues.map((rc, i) => Nonogram.sameClue(rc, curC.rows[i]));
    const colOk = ng.colClues.map((cc, i) => Nonogram.sameClue(cc, curC.cols[i]));
    const solvedRows = rowOk.filter(Boolean).length;
    const solvedCols = colOk.filter(Boolean).length;
    return `
      <section class="pz-card">
        <div class="pz-subhead">
          <div>
            <h2>🟦 Nonogram ${n}×${n}</h2>
            <p class="hint">I numeri indicano i blocchi consecutivi da riempire in ogni riga e colonna · <span id="ngT">${fmtMs(ngElapsed())}</span> · ${solvedRows + solvedCols}/${n * 2} completati.</p>
          </div>
          <div class="inline">
            <button type="button" class="btn sm ${n === 5 ? 'primary' : 'ghost'}" data-ng-new="5">5×5 (lampo)</button>
            <button type="button" class="btn sm ${n === 7 ? 'primary' : 'ghost'}" data-ng-new="7">7×7 (medio)</button>
          </div>
        </div>
        ${ng.done ? `<div class="sd-win">🎉 Schema completato in ${fmtMs(ng.spent)}! <div class="inline" style="justify-content:center;margin-top:8px"><button type="button" class="btn primary" data-pz="unblock">🚀 Riprendi con 2 min</button><button type="button" class="btn" data-ng-new="${n}">Un altro ${n}×${n}</button></div></div>` : ''}
        <div class="ng-mode" role="group" aria-label="Strumento Nonogram">
          <button type="button" class="btn sm ${ngTool === 'fill' ? 'primary' : 'ghost'}" data-ng-tool="fill" aria-pressed="${ngTool === 'fill'}">■ Riempi</button>
          <button type="button" class="btn sm ${ngTool === 'mark' ? 'primary' : 'ghost'}" data-ng-tool="mark" aria-pressed="${ngTool === 'mark'}">✕ Escludi</button>
          <button type="button" class="btn sm ghost" data-ng="clear" title="Svuota la griglia">↺ Azzera</button>
          <small class="muted-inline kbd-hint">Tasto destro = ✕</small>
        </div>
        <div class="ng-board n-${n}" style="--n:${n}" role="grid" aria-label="Nonogram ${n} per ${n}">
          <div class="ng-corner" aria-hidden="true"></div>
          ${ng.colClues.map((cc, c) => `<div class="ng-clue col${colOk[c] ? ' ok' : ''}">${cc.map(v => `<span>${v}</span>`).join('')}</div>`).join('')}
          ${Array.from({ length: n }, (_, r) => `
            <div class="ng-clue row${rowOk[r] ? ' ok' : ''}">${ng.rowClues[r].map(v => `<span>${v}</span>`).join('')}</div>
            ${Array.from({ length: n }, (_, c) => {
              const idx = r * n + c;
              const v = ng.cur[idx];
              return `<button type="button" class="ng-cell${v === 1 ? ' fill' : v === 2 ? ' mark' : ''}" data-ng-c="${idx}" aria-label="Riga ${r + 1}, colonna ${c + 1}${v === 1 ? ', piena' : v === 2 ? ', esclusa' : ''}">${v === 2 ? '×' : ''}</button>`;
            }).join('')}
          `).join('')}
        </div>
      </section>`;
  };

  const render2048 = () => {
    const maxTile = Math.max(0, ...m2.board);
    const progPct = Math.min(100, Math.round((Math.log2(Math.max(2, maxTile)) / Math.log2(m2.goal)) * 100));
    return `
      <section class="pz-card">
        <div class="pz-subhead">
          <div>
            <h2>🔢 Mini-2048 · Obiettivo ${m2.goal}</h2>
            <p class="hint">Unisci le tessere uguali fino a <b>${m2.goal}</b> (chiusura netta, niente loop infinito). Punti: <b>${m2.score}</b> · Record: <b>${Mini2048.best()}</b>.</p>
          </div>
          <div class="inline">
            ${[256, 512, 1024].map(g => `<button type="button" class="btn sm ${m2.goal === g ? 'primary' : 'ghost'}" data-m2-new="${g}">${g}</button>`).join('')}
          </div>
        </div>
        <div class="m2-prog-wrap" aria-label="Avanzamento verso ${m2.goal}">
          <div class="m2-prog"><i style="width:${progPct}%"></i></div>
          <span>Tessera max: <b>${maxTile}</b> / ${m2.goal}</span>
        </div>
        ${m2.won && !m2.keepGoing ? `<div class="sd-win">🎉 Obiettivo ${m2.goal} raggiunto in ${m2.moves} mosse! <div class="inline" style="justify-content:center;margin-top:8px"><button type="button" class="btn primary" data-pz="unblock">🚀 Riprendi con 2 min</button><button type="button" class="btn ghost" data-m2="keep">Continua ancora un po’</button><button type="button" class="btn" data-m2-new="${m2.goal}">Nuova</button></div></div>` : ''}
        ${m2.over ? `<div class="sd-win">Partita conclusa (${m2.score} punti)! <div class="inline" style="justify-content:center;margin-top:8px"><button type="button" class="btn primary" data-pz="unblock">🚀 Riprendi con 2 min</button><button type="button" class="btn" data-m2-new="${m2.goal}">Riprova</button></div></div>` : ''}
        <div class="m2-board" id="m2Board" role="grid" aria-label="Griglia Mini-2048">
          ${m2.board.map((v, i) => `<div class="m2-tile v-${v}${i === m2LastSpawn ? ' is-new' : ''}">${v || ''}</div>`).join('')}
        </div>
        <div class="m2-dpad" role="group" aria-label="Controlli direzione">
          <span></span><button type="button" class="btn sm" data-m2-dir="up" aria-label="Su">↑</button><span></span>
          <button type="button" class="btn sm" data-m2-dir="left" aria-label="Sinistra">←</button>
          <button type="button" class="btn sm" data-m2-dir="down" aria-label="Giù">↓</button>
          <button type="button" class="btn sm" data-m2-dir="right" aria-label="Destra">→</button>
        </div>
        <p class="hint" style="text-align:center;margin:4px 0 0">Scorri col dito sulla griglia oppure usa le frecce (o WASD) sulla tastiera.</p>
      </section>`;
  };

  const renderSudoku = () => {
    if (!sd) {
      return `
        <section class="pz-card">
          <h2>🧩 Sudoku</h2>
          <p class="hint">Scegli il livello per una partita rapida: resta salvata anche se torni a studiare a metà.</p>
          <div class="sd-new">${Object.entries(SD_LV).map(([k, l]) => `<button type="button" class="btn ${k === 'mid' ? 'primary' : ''}" data-sd-new="${k}">${l}</button>`).join('')}</div>
        </section>`;
    }
    const conflicts = new Set();
    sd.cur.forEach((v, i) => { if (v && v !== sd.sol[i]) conflicts.add(i); });
    const sv = sdSel >= 0 ? sd.cur[sdSel] : 0;
    const peers = i => { if (sdSel < 0) return false; const r = Math.floor(i / 9), c = i % 9, sr = Math.floor(sdSel / 9), scc = sdSel % 9; return r === sr || c === scc || (Math.floor(r / 3) === Math.floor(sr / 3) && Math.floor(c / 3) === Math.floor(scc / 3)); };
    const counts = Array(10).fill(0); sd.cur.forEach((v, i) => { if (v && v === sd.sol[i]) counts[v]++; });
    return `
      <section class="pz-card">
        <div class="pz-subhead">
          <div>
            <h2>🧩 Sudoku ${SD_LV[sd.level]}</h2>
            <p class="hint"><span id="sdT">${fmtMs(sdElapsed())}</span> · ${sd.errors} ${sd.errors === 1 ? 'errore' : 'errori'}.</p>
          </div>
          <button type="button" class="btn sm ghost" data-sd-menu>Cambia livello</button>
        </div>
        ${sd.done ? `<div class="sd-win">🎉 Risolto in ${fmtMs(sd.spent)}! <div class="inline" style="justify-content:center;margin-top:8px"><button type="button" class="btn primary" data-pz="unblock">🚀 Riprendi con 2 min</button><button type="button" class="btn" data-sd-new="${sd.level}">Un altro</button></div></div>` : ''}
        <div class="sd-grid" role="grid" aria-label="Sudoku">${sd.cur.map((v, i) => {
          const fixed = !!sd.puz[i];
          const cls = ['sd-c', fixed ? 'fx' : '', i === sdSel ? 'sel' : '', peers(i) && i !== sdSel ? 'peer' : '', v && sv && v === sv ? 'same' : '', conflicts.has(i) ? 'bad' : '', i % 3 === 2 && i % 9 !== 8 ? 'br' : '', Math.floor(i / 9) % 3 === 2 && i < 72 ? 'bb' : ''].filter(Boolean).join(' ');
          const notes = !v && sd.notes[i] ? `<span class="sd-notes">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<i>${sd.notes[i] & (1 << n) ? n : ''}</i>`).join('')}</span>` : '';
          return `<button type="button" class="${cls}" data-sd="${i}" aria-label="Riga ${Math.floor(i / 9) + 1}, colonna ${i % 9 + 1}${v ? `: ${v}` : ''}">${v || ''}${notes}</button>`;
        }).join('')}</div>
        <div class="sd-pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button type="button" class="sd-k ${counts[n] >= 9 ? 'full' : ''}" data-sdk="${n}">${n}</button>`).join('')}
          <button type="button" class="sd-k sd-k2 ${sdNote ? 'on' : ''}" data-sdk="notes" aria-pressed="${sdNote}">✎ Note</button>
          <button type="button" class="sd-k sd-k2" data-sdk="0">⌫</button>
        </div>
      </section>`;
  };

  const renderWakingRest = () => {
    const leftSec = wrActive ? Math.max(0, Math.ceil((wrUntil - Date.now()) / 1000)) : wrMins * 60;
    if (wrActive) {
      document.body.classList.add('wr-dark-on');
      return `
        <section class="wr-stage" role="timer" aria-live="off">
          <div class="wr-inner">
            <span class="wr-dot" aria-hidden="true"></span>
            <p class="wr-t" id="wrT">${fmtSec(leftSec)}</p>
            <p class="wr-msg">Chiudi gli occhi o guarda lontano. Nessuno stimolo: il cervello sta consolidando ciò che hai appena studiato.</p>
            <button type="button" class="btn sm ghost wr-stop" data-wr="stop">Termina prima</button>
          </div>
        </section>`;
    }
    document.body.classList.remove('wr-dark-on');
    return `
      <section class="pz-card wr-card">
        <h2>🌑 Riposo vigile (Waking Rest)</h2>
        <p class="hint">Studi sperimentali sul consolidamento mnestico (Wamsley; Brokaw et al.) mostrano che <b>3–5 minuti di riposo sveglio senza stimoli</b> subito dopo uno studio denso favoriscono la riattivazione ippocampale e migliorano il ricordo molto più dello scorrere il telefono.</p>
        ${wrDone ? `<div class="sd-win">✨ Riposo completato! La memoria ha avuto spazio per sedimentare. <div class="inline" style="justify-content:center;margin-top:8px"><button type="button" class="btn primary" data-pz="unblock">🚀 Riprendi con 2 min</button><button type="button" class="btn ghost" data-pz="back">Torna agli appunti</button></div></div>` : ''}
        <div class="inline wr-durs" role="group" aria-label="Durata riposo vigile">
          ${[3, 5].map(m => `<button type="button" class="btn ${wrMins === m ? 'primary' : 'ghost'}" data-wr-min="${m}">${m} minuti</button>`).join('')}
        </div>
        <div class="wr-start-row">
          <button type="button" class="btn primary" data-wr="start">🌑 Inizia riposo vigile (${wrMins} min)</button>
        </div>
        <p class="hint">Allo scadere sentirai un breve suono dolce. Lo schermo resta oscurato e privo di distrazioni.</p>
      </section>`;
  };

  const renderCyclicSigh = () => {
    const leftSec = csActive ? Math.max(0, Math.ceil((csUntil - Date.now()) / 1000)) : csMins * 60;
    return `
      <section class="pz-card cs-card">
        <h2>🫁 Sospiri ciclici (Cyclic Sighing)</h2>
        <p class="hint">Protocollo validato da Balban et al. (<em>Cell Reports Medicine</em>, 2023): <b>doppia inspirazione nasale + espirazione lunga</b> abbassano rapidamente tensione e stanchezza emotiva, preparando al rientro.</p>
        ${csDone ? `<div class="sd-win">✨ Respiro completato! <div class="inline" style="justify-content:center;margin-top:8px"><button type="button" class="btn primary" data-pz="unblock">🚀 Riprendi con 2 min</button><button type="button" class="btn ghost" data-pz="back">Torna agli appunti</button></div></div>` : ''}
        ${!csActive ? `
          <div class="inline wr-durs" role="group" aria-label="Durata respirazione">
            ${[1, 2, 3, 5].map(m => `<button type="button" class="btn sm ${csMins === m ? 'primary' : 'ghost'}" data-cs-min="${m}">${m} min</button>`).join('')}
          </div>` : ''}
        <div class="cs-stage">
          <div class="cs-orb" id="csOrb" style="--sc:0.55">
            <span id="csOrbTxt">${csActive ? 'Inspira' : `${csMins}:00`}</span>
          </div>
          <p class="cs-label" id="csLbl">${csActive ? 'Inspira dal naso' : 'Premi Inizia e segui il cerchio'}</p>
          <p class="hint cs-sub" id="csSub">${csActive ? 'Riempi i polmoni con calma' : '2,5s inspira · 1,2s micro-inspiro extra · 6s espira lentamente'}</p>
          <p class="cs-meta" id="csMeta">${csActive ? `Tempo rimasto: ${fmtSec(leftSec)}` : ''}</p>
        </div>
        <div class="inline" style="justify-content:center">
          ${csActive
            ? '<button type="button" class="btn ghost" data-cs="stop">Ferma</button>'
            : `<button type="button" class="btn primary" data-cs="start">🫁 Inizia (${csMins} min)</button>`}
        </div>
      </section>`;
  };

  const runSighLoop = () => {
    if (!csActive) return;
    const now = Date.now();
    if (now >= csUntil) {
      csActive = false;
      csDone = true;
      cancelAnimationFrame(csRaf);
      csRaf = 0;
      pauseSoftChime();
      draw();
      return;
    }
    const el = now - csStart;
    const inCycle = el % CS_CYCLE;
    const cycles = Math.floor(el / CS_CYCLE);
    let ph = CS_PHASES[0], tInPh = inCycle;
    if (inCycle < CS_PHASES[0].ms) {
      ph = CS_PHASES[0]; tInPh = inCycle;
    } else if (inCycle < CS_PHASES[0].ms + CS_PHASES[1].ms) {
      ph = CS_PHASES[1]; tInPh = inCycle - CS_PHASES[0].ms;
    } else {
      ph = CS_PHASES[2]; tInPh = inCycle - CS_PHASES[0].ms - CS_PHASES[1].ms;
    }
    const f = Math.max(0, Math.min(1, tInPh / ph.ms));
    const ease = x => x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
    let sc = 0.55;
    if (ph.key === 'in1') sc = 0.55 + ease(f) * 0.31;
    else if (ph.key === 'in2') sc = 0.86 + ease(f) * 0.14;
    else sc = 1.0 - ease(f) * 0.45;
    const orb = $('#csOrb', wrap);
    if (orb) {
      orb.style.setProperty('--sc', sc.toFixed(3));
      orb.dataset.ph = ph.key;
    }
    const ot = $('#csOrbTxt', wrap); if (ot) ot.textContent = ph.key === 'in1' ? 'Inspira' : ph.key === 'in2' ? '+ Ancora' : 'Espira';
    const lb = $('#csLbl', wrap); if (lb) lb.textContent = ph.label;
    const sb = $('#csSub', wrap); if (sb) sb.textContent = ph.sub;
    const mt = $('#csMeta', wrap); if (mt) mt.textContent = `Tempo rimasto: ${fmtSec(Math.ceil((csUntil - now) / 1000))} · ${cycles} ${cycles === 1 ? 'ciclo' : 'cicli'}`;
    csRaf = requestAnimationFrame(runSighLoop);
  };

  const draw = () => {
    const content = tab === 'nonogram' ? renderNonogram()
      : tab === '2048' ? render2048()
      : tab === 'sudoku' ? renderSudoku()
      : tab === 'rest' ? renderWakingRest()
      : renderCyclicSigh();
    wrap.innerHTML = (wrActive ? '' : navBarHtml()) + content;
    if (tab === 'breath' && csActive && !csRaf) csRaf = requestAnimationFrame(runSighLoop);
  };

  const sdPut = n => {
    if (!sd || sd.done || sdSel < 0 || sd.puz[sdSel]) return;
    if (sdNote && n) { if (!sd.cur[sdSel]) sd.notes[sdSel] ^= (1 << n); }
    else {
      sd.cur[sdSel] = n;
      sd.notes[sdSel] = 0;
      if (n && n !== sd.sol[sdSel]) sd.errors++;
      if (n && n === sd.sol[sdSel]) {
        const r = Math.floor(sdSel / 9), c = sdSel % 9;
        for (let i = 0; i < 81; i++) { const rr = Math.floor(i / 9), cc = i % 9; if (rr === r || cc === c || (Math.floor(rr / 3) === Math.floor(r / 3) && Math.floor(cc / 3) === Math.floor(c / 3))) sd.notes[i] &= ~(1 << n); }
      }
      if (sd.cur.every((v, i) => v === sd.sol[i])) { sd.spent = sdElapsed(); sd.done = true; Sudoku.save(sd); draw(); return; }
    }
    sdPersist();
    draw();
  };

  const do2048 = dir => {
    const r = Mini2048.move(m2, dir);
    if (!r.moved) return;
    m2LastSpawn = r.spawned;
    draw();
  };

  const applyNgCell = (idx, forceMark = false) => {
    if (!ng || ng.done) return;
    const cur = ng.cur[idx];
    if (forceMark || ngTool === 'mark') ng.cur[idx] = cur === 2 ? 0 : 2;
    else ng.cur[idx] = cur === 1 ? 0 : 1;
    if (Nonogram.isSolved(ng)) {
      ng.spent = ngElapsed();
      ng.done = true;
      Nonogram.save(ng);
      pauseSoftChime();
      draw();
      return;
    }
    ngPersist();
    draw();
  };

  draw();

  // Swipe touch su Mini-2048
  let m2Swipe = null;
  wrap.addEventListener('pointerdown', e => {
    if (tab !== '2048' || !e.target.closest('#m2Board')) return;
    m2Swipe = { x: e.clientX, y: e.clientY };
  });
  wrap.addEventListener('pointerup', e => {
    if (!m2Swipe || tab !== '2048') { m2Swipe = null; return; }
    const dx = e.clientX - m2Swipe.x, dy = e.clientY - m2Swipe.y;
    m2Swipe = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 26) return;
    do2048(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
  });

  // Tasto destro su Nonogram per mettere/togliere X
  wrap.addEventListener('contextmenu', e => {
    const nc = e.target.closest('[data-ng-c]');
    if (!nc) return;
    e.preventDefault();
    applyNgCell(+nc.dataset.ngC, true);
  });

  wrap.addEventListener('click', async e => {
    const tb = e.target.closest('[data-pz-tab]');
    if (tb) {
      sdPersist(); ngPersist();
      if (wrActive) { wrActive = false; wrReleaseWake(); document.body.classList.remove('wr-dark-on'); }
      if (csActive) { csActive = false; cancelAnimationFrame(csRaf); csRaf = 0; }
      setTab(tb.dataset.pzTab);
      if (tab === 'sudoku') sdSince = Date.now();
      if (tab === 'nonogram') ngSince = Date.now();
      draw();
      return;
    }
    const pz = e.target.closest('[data-pz]')?.dataset.pz;
    if (pz === 'back') { sdPersist(); ngPersist(); stopTimers(); history.length > 1 ? history.back() : go('#/notebooks'); return; }
    if (pz === 'unblock') { sdPersist(); ngPersist(); stopTimers(); Unblock.open({ skipFriction: true }); return; }

    // Nonogram
    const nc = e.target.closest('[data-ng-c]');
    if (nc) { applyNgCell(+nc.dataset.ngC, false); return; }
    const ngt = e.target.closest('[data-ng-tool]');
    if (ngt) { ngTool = ngt.dataset.ngTool; draw(); return; }
    const ngn = e.target.closest('[data-ng-new]');
    if (ngn) { ng = Nonogram.make(+ngn.dataset.ngNew); ngBase = 0; ngSince = Date.now(); Nonogram.save(ng); draw(); return; }
    if (e.target.closest('[data-ng="clear"]')) { ng.cur.fill(0); ng.done = false; Nonogram.save(ng); draw(); return; }

    // Mini-2048
    const m2d = e.target.closest('[data-m2-dir]');
    if (m2d) { do2048(m2d.dataset.m2Dir); return; }
    const m2n = e.target.closest('[data-m2-new]');
    if (m2n) { m2 = Mini2048.make(+m2n.dataset.m2New); m2LastSpawn = -1; Mini2048.save(m2); draw(); return; }
    if (e.target.closest('[data-m2="keep"]')) { m2.keepGoing = true; Mini2048.save(m2); draw(); return; }

    // Sudoku
    const sc = e.target.closest('[data-sd]');
    if (sc) { sdSel = +sc.dataset.sd; draw(); return; }
    const sk = e.target.closest('[data-sdk]');
    if (sk) { if (sk.dataset.sdk === 'notes') { sdNote = !sdNote; draw(); } else sdPut(+sk.dataset.sdk); return; }
    const sn = e.target.closest('[data-sd-new]');
    if (sn) { sd = Sudoku.make(sn.dataset.sdNew); sdBase = 0; sdSince = Date.now(); Sudoku.save(sd); sdSel = -1; draw(); return; }
    if (e.target.closest('[data-sd-menu]')) { sd = null; Sudoku.save(null); draw(); return; }

    // Riposo vigile
    const wrm = e.target.closest('[data-wr-min]');
    if (wrm) { wrMins = +wrm.dataset.wrMin; wrDone = false; draw(); return; }
    const wra = e.target.closest('[data-wr]')?.dataset.wr;
    if (wra === 'start') {
      wrActive = true; wrDone = false; wrUntil = Date.now() + wrMins * 60000;
      try { if (navigator.wakeLock) wrWake = await navigator.wakeLock.request('screen'); } catch { wrWake = null; }
      draw();
      return;
    }
    if (wra === 'stop') { wrActive = false; wrReleaseWake(); document.body.classList.remove('wr-dark-on'); draw(); return; }

    // Sospiri ciclici
    const csm = e.target.closest('[data-cs-min]');
    if (csm) { csMins = +csm.dataset.csMin; csDone = false; draw(); return; }
    const csa = e.target.closest('[data-cs]')?.dataset.cs;
    if (csa === 'start') {
      csActive = true; csDone = false; csStart = Date.now(); csUntil = csStart + csMins * 60000;
      draw();
      return;
    }
    if (csa === 'stop') { csActive = false; cancelAnimationFrame(csRaf); csRaf = 0; draw(); }
  });

  const onKey = e => {
    if ($('#modalRoot').children.length || isTyping()) return;
    if (tab === 'sudoku') {
      if (/^[1-9]$/.test(e.key)) sdPut(+e.key);
      else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') sdPut(0);
      else if (e.key === 'n') { sdNote = !sdNote; draw(); }
      else if (sdSel >= 0 && /^Arrow/.test(e.key)) { const d = { ArrowUp: -9, ArrowDown: 9, ArrowLeft: -1, ArrowRight: 1 }[e.key]; sdSel = Math.max(0, Math.min(80, sdSel + d)); draw(); e.preventDefault(); }
    } else if (tab === '2048') {
      const map = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right' };
      const dir = map[e.key] || map[e.key.toLowerCase()];
      if (dir) { e.preventDefault(); do2048(dir); }
    } else if (tab === 'nonogram' && e.key.toLowerCase() === 'x') {
      ngTool = ngTool === 'fill' ? 'mark' : 'fill';
      draw();
    }
  };
  document.addEventListener('keydown', onKey);

  const tick = setInterval(() => {
    if (tab === 'sudoku' && sd && !sd.done) {
      const t = $('#sdT', wrap); if (t) t.textContent = fmtMs(sdElapsed());
    }
    if (tab === 'nonogram' && ng && !ng.done) {
      const t = $('#ngT', wrap); if (t) t.textContent = fmtMs(ngElapsed());
    }
    if (tab === 'rest' && wrActive) {
      const left = Math.ceil((wrUntil - Date.now()) / 1000);
      const t = $('#wrT', wrap);
      if (t) t.textContent = fmtSec(left);
      if (left <= 0) {
        wrActive = false; wrDone = true; wrReleaseWake();
        document.body.classList.remove('wr-dark-on');
        pauseSoftChime();
        draw();
      }
    }
    const mins = Math.floor((Date.now() - pauseStartedAt) / 60000);
    if (mins >= 5 && !warned5 && !wrActive && !csActive) {
      warned5 = true;
      toast('☕ Sono passati 5 minuti di pausa: quando vuoi, basta un micro-avvio da 2 minuti', '', { label: '🚀 Sblocca', fn: () => Unblock.open({ skipFriction: true }) });
    }
    if (mins >= 10 && !warned10 && !wrActive && !csActive) {
      warned10 = true;
      toast('☕ Sono passati 10 minuti di pausa: la partita resta salvata per la prossima', '', { label: '🚀 Riprendi 2 min', fn: () => Unblock.open({ skipFriction: true }) });
    }
  }, 1000);

  addCleanup(() => {
    clearInterval(tick);
    document.removeEventListener('keydown', onKey);
    sdPersist();
    ngPersist();
    stopTimers();
  });
}
