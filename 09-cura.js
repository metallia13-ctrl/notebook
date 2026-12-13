'use strict';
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
  const secs = state.sections.filter(isDue).sort((a, b) => sortDue(a, b) || (b.srs.lapses || 0) - (a.srs.lapses || 0));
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
  if (old) out.push({ t: 'Le flashcard più fragili', s: `quelle che rischi di dimenticare · ${minsTxt(old * 0.3)}`, acts: [['Inizia', '#/study/all/ripassa', 'primary'], ['🎧 A occhi chiusi', '#/ascolta/all', '']] });
  else if (state.cards.some(c => c.srs && c.srs.state === 'review')) out.push({ t: 'Flashcard', s: 'per oggi non ce n’è da ripassare', done: true });
  const sec = state.sections.filter(isDue).sort(sortDue)[0];
  if (sec) out.push({ t: `Rivedi “${sec.title}”`, s: 'a diapositive, un pezzo alla volta, senza contare quanto manca', acts: [['Apri', `#/presenta/sec/${sec.id}`, out.length ? '' : 'primary']] });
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
    const dueSecs = state.sections.filter(isDue).length;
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
    const due = state.sections.filter(isDue).sort(sortDue)[0];
    if (due) out.push({ t: `Rivedi “${due.title}”`, s: 'a diapositive, un pezzo alla volta', href: `#/presenta/sec/${due.id}`, goal: due.title });
    const r = Resume.target();
    if (r && (!due || r.sec.id !== due.id)) out.push({ t: `Continua “${r.sec.title}”`, s: 'da dove eri rimasta', href: '#/resume', goal: r.sec.title });
    if (cc.l || cc.r) out.push({ t: 'Ascolta le flashcard a occhi chiusi', s: 'rispondi a mente, anche sdraiata', href: '#/ascolta/all', goal: 'Flashcard a voce' });
    if (out.length < 2) {
      const studied = state.sections.filter(s => s.srs && (s.srs.history || []).length && !s.studyhub);
      const pick = studied.length ? studied[Math.floor(Math.random() * studied.length)] : state.sections[0];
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
