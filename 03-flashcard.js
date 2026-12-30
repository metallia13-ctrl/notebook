'use strict';
(self.NB_FILE_VER = self.NB_FILE_VER || {})['03-flashcard.js'] = '5.43';
/* StudyHub Notebook — 03-flashcard.js
   Flashcard e ripasso: algoritmo di Anki, viste delle flashcard, ripasso, calendario, simulazione e modalità esame.
   I moduli si caricano in ordine (vedi index.html) e condividono le stesse variabili globali. */

/* ---------------------------------------------------------------------
   Vista: ripasso
   --------------------------------------------------------------------- */
function viewReview(onlyExam = false) {
  const t = todayStr();
  state.liteSession = false;
  const ex = examRec();
  if (onlyExam && !ex) onlyExam = false;
  const pool = onlyExam ? liveSecs().filter(s => inExam(s, ex)) : liveSecs();
  const due = pool.filter(isDue).sort(sortDue);
  const dueAds = dueAddonsOf(pool);
  const dueTr = typeof Train !== 'undefined' ? Train.due(pool) : [];
  const dueConn = typeof connDueForReview === 'function' ? connDueForReview(pool, onlyExam ? ex : null) : [];
  const dueRo = FirstRead.dueToday(pool);
  const upRo = FirstRead.upcoming(pool);
  const upAds = [];
  for (const s of pool) {
    for (const a of addReviewsOf(s)) {
      if (a.srs?.due && a.srs.due > t) upAds.push({ sec: s, addon: a });
    }
  }
  upAds.sort((a, b) => (a.addon.srs.due < b.addon.srs.due ? -1 : a.addon.srs.due > b.addon.srs.due ? 1 : 0));
  const upcoming = pool.filter(s => s.srs?.due && s.srs.due > t).sort(sortDue).slice(0, 12);
  const fresh = pool.filter(s => !s.studyhub && !s.srs?.due && !FirstRead.get(s) && s.md.trim()).sort((a, b) => a.order - b.order);
  const roRow = s => {
    const r = FirstRead.get(s);
    const readWhen = r ? StudyLog.fmtDate(r.on).toLowerCase() : '';
    const dueNow = FirstRead.isDueToday(s);
    const nbPath = [nbById(s.notebookId)?.name, groupPathText(s)].filter(Boolean).join(' › ');
    return `<li class="ro-row">
      <a class="row" href="#/sec/${s.id}/read">
        <span class="row-main">
          <span class="row-title">📖 ${esc(s.title)}</span>
          <span class="row-sub">${esc([nbPath, `solo letta ${readWhen}${r && r.count > 1 ? ` (${r.count}×)` : ''}`].filter(Boolean).join(' · '))}</span>
        </span>
      </a>
      <span class="ro-row-acts">
        ${dueNow ? `<button type="button" class="btn sm primary" data-ro-study="${s.id}" title="Avvia Prima passata su questa sezione">▶ Studia</button><button type="button" class="btn sm ghost" data-ro-tmr="${s.id}" title="Sposta la proposta di studio a domani">🕒</button>` : `<span class="pill ro-wait">${esc(fmtDue(r.studyOn))}</span>`}
      </span>
    </li>`;
  };
  const linked = liveSecs().filter(s => s.studyhub).length;
  const cc = cardCounts(state.cards);
  const cardsNow = cc.n + cc.l + cc.r;
  const addonRow = ({ sec: s, addon: a }) => `
    <li><a class="row" href="#/sec/${s.id}/addon/${a.id}" data-review="1">
      <span class="row-main">
        <span class="row-title">✨ ${esc(a.title || 'Nuove aggiunte')}</span>
        <span class="row-sub">${esc([nbById(s.notebookId)?.name, s.title, (a.parts || []).slice(0, 2).join(', ')].filter(Boolean).join(' · '))}</span>
      </span>
      ${addonStatusPill(a)}
    </a></li>`;
  const dueSummary = [
    due.length ? `${due.length} ${due.length === 1 ? 'sezione da ripassare' : 'sezioni da ripassare'}` : '',
    dueRo.length ? `${dueRo.length} ${dueRo.length === 1 ? 'sezione solo letta da studiare' : 'sezioni solo lette da studiare'}` : '',
    dueAds.length ? `${dueAds.length} ${dueAds.length === 1 ? 'blocco di nuove aggiunte' : 'blocchi di nuove aggiunte'}` : '',
    dueTr.length ? `${dueTr.length} ${dueTr.length === 1 ? 'allenamento' : 'allenamenti'}` : '',
    dueConn.length ? `${dueConn.length} ${dueConn.length === 1 ? 'scheda IN/OUT' : 'schede IN/OUT'}` : ''
  ].filter(Boolean).join(', ').replace(/, ([^,]*)$/, ' e $1');
  setView(`
    <header class="page-head">
      <div>
        <h1>${onlyExam ? `Ripasso: ${esc(ex.name)}` : 'Ripasso'}</h1>
        <p class="lede">${dueSummary ? `Oggi: ${dueSummary}.` : 'Niente da ripassare oggi.'}${onlyExam ? ' <a href="#/review">Mostra tutto</a>' : ''}</p>
      </div>
      <div class="actions">
        ${due.length || dueAds.length ? '<button class="btn primary" data-act="start">Inizia il ripasso</button>' : ''}
        ${!due.length && !dueAds.length && dueRo.length ? `<button class="btn primary" type="button" data-ro-study="${dueRo[0].id}">▶ Studia “${esc(dueRo[0].title.slice(0, 26))}${dueRo[0].title.length > 26 ? '…' : ''}”</button>` : ''}
        ${!due.length && !dueAds.length && !dueRo.length && dueTr.length ? `<a class="btn primary" href="#/allena/${dueTr[0].sec.id}/${dueTr[0].tr.id}/${Train.weakest(dueTr[0].tr)}">🎯 Inizia gli allenamenti</a>` : ''}
        ${!due.length && !dueAds.length && !dueRo.length && !dueTr.length && dueConn.length ? '<a class="btn primary" href="#/conn/sort">⇄ Inizia Afferenze &amp; Efferenze</a>' : ''}
        ${!due.length && !dueAds.length && !dueRo.length && (upcoming.length || upAds.length) ? '<button class="btn primary" type="button" data-act="rev-ahead" title="Oggi è libero: anticipa subito il prossimo ripasso in arrivo">⏮ Anticipa un ripasso</button>' : ''}
        <a class="btn" href="#/misto${onlyExam ? '/exam' : ''}" title="Mescola Cloze, Flashcard e Parole chiave di argomenti diversi (interleaving) per allenare la discriminazione">🔀 Sessione mista</a>
        ${due.length ? '<button class="btn" data-act="lite-start" title="Non riesci a ripetere? Rileggi le sezioni una dopo l’altra: per ognuna il ripasso vero torna domani">🌧 Ripasso leggero</button>' : ''}
        ${ex ? '' : '<button class="btn ghost" data-act="exam-new">Modalità esame</button>'}
      </div>
    </header>
    ${(() => {
      // v5.13: domani e i prossimi giorni, per vedere in anticipo i giorni pieni
      const fc = Load.forecast(7);
      const tm = fc[0];
      const what = x => [x.s ? `${x.s} ${x.s === 1 ? 'sezione' : 'sezioni'}` : '', x.c ? `${x.c} flashcard` : ''].filter(Boolean).join(' e ') || 'niente';
      const max = Math.max(1, ...fc.map(x => x.score));
      const wd = d => new Date(`${d}T12:00:00`).toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric' });
      return `<details class="rv-next">
        <summary><b>Domani:</b> ${what(tm)}${Load.heavy(tm.d) ? ' · <span class="rv-heavy">più pieno del solito</span>' : ''}</summary>
        <ul class="rv-days">${fc.map(x => `<li><span class="rv-d">${esc(wd(x.d))}</span><span class="rv-bar"><i style="width:${Math.round((x.score / max) * 100)}%"></i></span><span class="rv-w">${what(x)}</span></li>`).join('')}</ul>
        <p class="hint">I ripassi vanno da soli nel giorno più libero vicino a quello previsto. ${Load.heavy(tm.d) ? '' : 'Se un giorno è troppo pieno, qui compare “Alleggerisci”.'}</p>
        ${Load.heavy(tm.d) ? '<button type="button" class="btn sm" data-act="lighten" title="Sposta di qualche giorno le cose con l’intervallo più lungo">Alleggerisci domani</button>' : ''}
      </details>`;
    })()}
    ${examBannerHtml(onlyExam ? 'review-exam' : 'review')}
    ${cardsNow ? `
      <div class="callout">
        <p>Hai anche ${cardsNow} flashcard da studiare.</p>
        <div class="inline">${studyBtns('all', cc, { cls: 'sm' })}${cc.r + cc.l ? '<a class="btn sm ghost" href="#/sfoglia/all" title="Domanda e risposta senza valutarti: tornano domani per il ripasso vero">🃏 Sfoglia</a>' : ''}</div>
      </div>` : ''}
    ${dueRo.length ? `<h2 class="sub">📖 Lette nei giorni scorsi · proposte di studio per oggi</h2><p class="hint">Le avevi solo lette senza ripetere: non sono ancora nel ripasso spaced repetition. Studiale oggi con Prima passata o Cloze.</p><ul class="list ro-list">${dueRo.map(roRow).join('')}</ul>` : ''}
    ${dueAds.length ? `<h2 class="sub">✨ Nuove aggiunte da ripassare</h2><ul class="list">${dueAds.map(addonRow).join('')}</ul>` : ''}
    ${due.length ? `${dueAds.length || dueRo.length ? '<h2 class="sub">Sezioni da ripassare</h2>' : ''}<ul class="list">${due.map(s => sectionRow(s, { showNb: true, review: true })).join('')}</ul>` : ''}
    ${dueTr.length ? `<h2 class="sub">🎯 Allenamenti da ripassare</h2><p class="hint">Ognuno riparte dal livello che sai peggio.</p><ul class="list">${dueTr.map(x => Train.row(x)).join('')}</ul>` : ''}
    ${dueConn.length ? `<h2 class="sub">⇄ Afferenze &amp; Efferenze da ripassare</h2><p class="hint">Strutture in scadenza: i risultati si aggiornano anche nelle sezioni collegate.</p><ul class="list via-list">${dueConn.map(connReviewRowHtml).join('')}</ul>` : ''}
    ${linked ? `<p class="hint">${linked} ${linked === 1 ? 'sezione è pianificata' : 'sezioni sono pianificate'} da StudyHub e non compaiono qui.</p>` : ''}
    ${upcoming.length || upAds.length || upRo.length ? `<div class="rv-up-head"><h2 class="sub">In arrivo</h2>${upcoming.length || upAds.length ? '<button type="button" class="btn sm ghost" data-act="rev-ahead" title="Inizia subito il prossimo ripasso in arrivo senza aspettare domani">⏮ Anticipa il prossimo</button>' : ''}</div><ul class="list">${upRo.slice(0, 8).map(roRow).join('')}${upAds.slice(0, 6).map(addonRow).join('')}${upcoming.map(s => sectionRow(s, { showNb: true, review: true })).join('')}</ul>` : ''}
    ${fresh.length ? `
      <details class="fresh">
        <summary>${fresh.length} ${fresh.length === 1 ? 'sezione mai pianificata' : 'sezioni mai pianificate'}</summary>
        <p class="hint">Aprile e usa “Pianifica il primo ripasso” quando le hai studiate.</p>
        <ul class="list">${fresh.map(s => sectionRow(s, { showNb: true })).join('')}</ul>
      </details>` : ''}
    ${!liveSecs().length ? `
      <div class="empty">
        <p>Importa del materiale e pianifica il primo ripasso: le sezioni da rivedere compariranno qui.</p>
        <a class="btn primary" href="#/import">Importa</a>
      </div>` : ''}
  `);
  bindExamBanner();
  on('[data-review]', 'click', () => { state.fromReview = true; });
  on('[data-act="lighten"]', 'click', async e => {
    e.currentTarget.disabled = true;
    const moved = await Load.lighten(addDays(todayStr(), 1));
    const n = moved.secs.length + moved.cards.length;
    toast(n ? `Domani più leggero: ${[moved.secs.length ? `${moved.secs.length} ${moved.secs.length === 1 ? 'sezione' : 'sezioni'}` : '', moved.cards.length ? `${moved.cards.length} flashcard` : ''].filter(Boolean).join(' e ')} nei giorni dopo` : 'Non c’era niente da spostare senza allontanarsi troppo dal giorno giusto', '', n ? { label: 'Annulla', fn: async () => { await Load.undo(moved); route(); } } : null);
    route();
  });
  on('[data-act="lite-start"]', 'click', () => {
    state.fromReview = true;
    state.liteSession = true;
    state.liteRead = due[0].id;
    go(`#/sec/${due[0].id}/read`);
  });
  on('[data-act="start"]', 'click', () => {
    state.fromReview = true;
    if (dueAds.length) go(`#/sec/${dueAds[0].sec.id}/addon/${dueAds[0].addon.id}`);
    else go(`#/sec/${due[0].id}/${defaultMode(due[0])}`);
  });
  on('[data-ro-study]', 'click', e => {
    const sid = e.currentTarget.dataset.roStudy;
    state.autoFirstPass = sid;
    go(`#/sec/${sid}/read`);
  });
  on('[data-ro-tmr]', 'click', async e => {
    const s = secById(e.currentTarget.dataset.roTmr);
    if (!s) return;
    const bef = await FirstRead.postpone(s, addDays(todayStr(), 1));
    toast(`🕒 Studio di “${s.title}” spostato a domani`, '', { label: 'Annulla', fn: () => FirstRead.undo(s, bef, 'later') });
    route();
  });
  on('[data-act="rev-ahead"]', 'click', () => {
    state.fromReview = true;
    if (upAds.length && (!upcoming.length || (upAds[0].addon.srs.due <= upcoming[0].srs.due))) {
      go(`#/sec/${upAds[0].sec.id}/addon/${upAds[0].addon.id}`);
    } else if (upcoming.length) {
      go(`#/sec/${upcoming[0].id}/${defaultMode(upcoming[0])}`);
    }
  });
}

/* ---------------------------------------------------------------------
   Flashcard: algoritmo di Anki (passi di apprendimento + SM-2 modificato)
   --------------------------------------------------------------------- */
const ANKI = {
  learnSteps: [1, 10],     // minuti
  relearnSteps: [10],      // minuti
  gradIvl: 1,              // giorni, dopo l'ultimo passo con "Bene"
  easyIvl: 4,              // giorni, con "Facile" su una carta nuova
  startEase: 2.5,
  easyBonus: 1.3,
  hardMult: 1.2,
  lapseMult: 0,            // nuovo intervallo dopo un errore: 0% → 1 giorno
  minEase: 1.3,
  maxIvl: 36500
};
// v3.51: i valori di Anki restano quelli di partenza; si possono cambiare in Impostazioni
const ANKI_DEFAULTS = JSON.parse(JSON.stringify(ANKI));
function applyAnkiSettings() {
  const a = (S && S().anki) || {};
  Object.assign(ANKI, ANKI_DEFAULTS);
  const steps = v => (Array.isArray(v) && v.length && v.every(x => x > 0) ? v.slice(0, 6) : null);
  if (steps(a.learnSteps)) ANKI.learnSteps = steps(a.learnSteps);
  if (steps(a.relearnSteps)) ANKI.relearnSteps = steps(a.relearnSteps);
  if (+a.gradIvl >= 1) ANKI.gradIvl = Math.round(+a.gradIvl);
  if (+a.easyIvl >= 1) ANKI.easyIvl = Math.round(+a.easyIvl);
  if (+a.startEase >= 1.3) ANKI.startEase = +a.startEase;
  if (+a.easyBonus >= 1) ANKI.easyBonus = +a.easyBonus;
  if (+a.maxIvl >= 1) ANKI.maxIvl = Math.round(+a.maxIvl);
}
// “1 10”, “1m 10m 1h”, “1d”: tutto in minuti
const parseSteps = t => String(t || '').trim().split(/[\s,;]+/).filter(Boolean).map(x => { const m = x.match(/^(\d+(?:[.,]\d+)?)\s*(m|min|h|d|g)?$/i); if (!m) return NaN; const n = +m[1].replace(',', '.'); const u = (m[2] || 'm').toLowerCase(); return Math.round(n * (u === 'h' ? 60 : u === 'd' || u === 'g' ? 1440 : 1)); });
const fmtSteps = a => a.map(m => (m % 1440 === 0 ? `${m / 1440}d` : m % 60 === 0 && m >= 60 ? `${m / 60}h` : `${m}m`)).join(' ');
const LEARN_AHEAD = 20 * 60000;
const CARD_GRADES = [
  { key: 'again', label: 'Di nuovo' },
  { key: 'hard', label: 'Difficile' },
  { key: 'good', label: 'Bene' },
  { key: 'easy', label: 'Facile' }
];

function newCardSrs() {
  return { state: 'new', step: 0, due: 0, interval: 0, ease: ANKI.startEase, reps: 0, lapses: 0, introduced: '', history: [] };
}
function newCard(nbId, { front = '', back = '', sectionId = null } = {}) {
  const now = Date.now();
  return {
    id: uid(), notebookId: nbId, sectionId: sectionId || null,
    front, back, suspended: false,
    order: now * 1000 + (orderSeq++ % 1000),
    created: now, updated: now,
    srs: newCardSrs()
  };
}
function dayStartMs(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d).getTime();
}
function fuzzIvl(ivl) {
  if (ivl < 3) return ivl;
  const f = Math.max(1, Math.round(ivl * 0.05));
  return ivl + Math.round((Math.random() * 2 - 1) * f);
}

// Restituisce il nuovo stato della carta dopo la risposta (preview = senza casualità e senza storico)
function scheduleCard(prev, grade, now = Date.now(), preview = false) {
  const s = { ...newCardSrs(), ...(prev || {}), history: [...((prev && prev.history) || [])] };
  const inMin = m => now + m * 60000;
  const todayD = localDateStr(new Date(now));
  const useFsrs = typeof FSRS !== 'undefined' && FSRS.enabled();
  const fz = v => (preview ? Math.round(v) : typeof Load !== 'undefined' ? Load.card(Math.round(v)) : fuzzIvl(Math.round(v)));
  const toReview = ivl => {
    s.state = 'review';
    s.step = 0;
    s.interval = Math.min(ANKI.maxIvl, Math.max(1, Math.round(ivl)));
    s.due = dayStartMs(addDays(todayD, s.interval));
  };
  const gNum = grade === 'again' ? 1 : grade === 'hard' ? 2 : grade === 'easy' ? 4 : 3;
  if (s.state === 'new') { s.state = 'learning'; s.step = 0; s.introduced = todayD; }
  if (s.state === 'learning' || s.state === 'relearning') {
    const relearn = s.state === 'relearning';
    const steps = relearn ? ANKI.relearnSteps : ANKI.learnSteps;
    if (grade === 'again') { s.step = 0; s.due = inMin(steps[0]); }
    else if (grade === 'hard') {
      const cur = steps[Math.min(s.step, steps.length - 1)];
      const hardMin = s.step === 0
        ? (steps.length > 1 ? Math.round((steps[0] + steps[1]) / 2) : Math.max(cur + 1, Math.round(cur * 1.5)))
        : cur;
      s.due = inMin(hardMin);
    } else if (grade === 'good') {
      s.step += 1;
      if (s.step >= steps.length) {
        if (useFsrs && !relearn) {
          const st = FSRS.step(null, 3, 0);
          s.fsrs = { s: st.s, d: st.d, last: todayD };
          s.ease = Math.max(ANKI.minEase, Math.min(3.5, +(2.5 + (5.5 - st.d) * 0.22).toFixed(2)));
          toReview(Math.max(1, st.ivl));
        } else {
          toReview(relearn ? Math.max(1, s.interval) : ANKI.gradIvl);
        }
      } else s.due = inMin(steps[s.step]);
    } else {
      if (useFsrs && !relearn) {
        const st = FSRS.step(null, 4, 0);
        s.fsrs = { s: st.s, d: st.d, last: todayD };
        s.ease = Math.max(ANKI.minEase, Math.min(3.5, +(2.5 + (5.5 - st.d) * 0.22).toFixed(2)));
        toReview(Math.max(ANKI.gradIvl + 1, st.ivl));
      } else {
        toReview(relearn ? Math.max(1, s.interval) + 1 : Math.max(ANKI.gradIvl + 1, ANKI.easyIvl));
      }
    }
  } else if (useFsrs) {
    const delay = s.due ? Math.max(0, dayDiff(localDateStr(new Date(s.due)), todayD)) : 0;
    const ivl = Math.max(1, s.interval);
    const lastDay = s.fsrs?.last || (s.history.length ? localDateStr(new Date(s.history[s.history.length - 1].at)) : null);
    const elapsed = lastDay ? Math.max(0, dayDiff(lastDay, todayD)) : ivl + delay;
    const baseFsrs = s.fsrs && s.fsrs.s > 0 ? s.fsrs : FSRS.migrate(ivl, s.ease || ANKI.startEase);
    const st = FSRS.step(baseFsrs, gNum, elapsed, { interval: ivl, ease: s.ease || ANKI.startEase });
    s.fsrs = { s: st.s, d: st.d, last: todayD };
    s.ease = Math.max(ANKI.minEase, Math.min(3.5, +(2.5 + (5.5 - st.d) * 0.22).toFixed(2)));
    if (grade === 'again') {
      s.lapses += 1;
      s.interval = Math.max(1, FSRS.interval(st.s));
      s.state = 'relearning';
      s.step = 0;
      s.due = inMin(ANKI.relearnSteps[0]);
    } else {
      const hRaw = FSRS.step(baseFsrs, 2, elapsed, { interval: ivl, ease: s.ease }).ivl;
      const gRaw = Math.max(hRaw + 1, FSRS.step(baseFsrs, 3, elapsed, { interval: ivl, ease: s.ease }).ivl);
      const eRaw = Math.max(gRaw + 1, FSRS.step(baseFsrs, 4, elapsed, { interval: ivl, ease: s.ease }).ivl);
      const chosen = grade === 'hard' ? hRaw : grade === 'easy' ? eRaw : gRaw;
      toReview(fz(chosen));
    }
  } else {
    const delay = s.due ? Math.max(0, dayDiff(localDateStr(new Date(s.due)), todayD)) : 0;
    const ivl = Math.max(1, s.interval);
    if (grade === 'again') {
      s.lapses += 1;
      s.ease = Math.max(ANKI.minEase, s.ease - 0.2);
      s.interval = Math.max(1, Math.round(ivl * ANKI.lapseMult));
      s.state = 'relearning';
      s.step = 0;
      s.due = inMin(ANKI.relearnSteps[0]);
    } else {
      const hardIvl = Math.max(ivl + 1, ivl * ANKI.hardMult);
      const goodIvl = Math.max(hardIvl + 1, (ivl + delay / 2) * s.ease);
      const easyIvl = Math.max(goodIvl + 1, (ivl + delay) * s.ease * ANKI.easyBonus);
      if (grade === 'hard') { s.ease = Math.max(ANKI.minEase, s.ease - 0.15); toReview(fz(hardIvl)); }
      else if (grade === 'good') toReview(fz(goodIvl));
      else { s.ease += 0.15; toReview(fz(easyIvl)); }
    }
  }
  s.ease = Math.round(s.ease * 100) / 100;
  s.reps += 1;
  if (!preview) {
    s.history.push({ at: now, g: grade });
    if (s.history.length > 100) s.history = s.history.slice(-100);
  }
  return s;
}

function fmtCardNext(srs, now = Date.now()) {
  if (srs.state === 'review') return fmtInterval(srs.interval);
  const m = Math.round((srs.due - now) / 60000);
  if (m < 1) return '<1 min';
  if (m < 60) return `${m} min`;
  if (m < 1440) {
    const h = Math.round((m / 60) * 10) / 10;
    return `${String(h).replace('.', ',')} h`;
  }
  return fmtInterval(Math.round(m / 1440));
}

const cardById = id => state.cards.find(c => c.id === id);
const cardsOf = nbId => state.cards.filter(c => c.notebookId === nbId).sort((a, b) => a.order - b.order);
const cardsOfSection = secId => state.cards.filter(c => c.sectionId === secId).sort((a, b) => a.order - b.order);

// v3.59: una flashcard nuova rimandata resta fuori dal ripasso fino al giorno scelto
const cardHeld = c => c.srs && c.srs.state === 'new' && c.srs.holdUntil && c.srs.holdUntil > todayStr();
function newLeftToday(nbId) {
  const t = todayStr();
  const used = state.cards.filter(c => c.notebookId === nbId && c.srs.introduced === t).length;
  const ex = examRec();
  const base = ex && examNbIds(ex).has(nbId) ? +ex.newPerDay || 0 : +S().newPerDay || 0;
  // v4.72: in una giornata no niente flashcard nuove, “così così” la metà
  const limit = typeof Energy !== 'undefined' ? Energy.newLimit(base) : base;
  return Math.max(0, limit - used);
}
function cardCounts(list, { limitNew = true } = {}) {
  const now = Date.now();
  let n = 0, l = 0, r = 0;
  const newBy = {};
  for (const c of list) {
    if (c.suspended) continue;
    const s = c.srs;
    if (s.state === 'new') { if (!cardHeld(c)) newBy[c.notebookId] = (newBy[c.notebookId] || 0) + 1; }
    else if (s.state === 'review') { if (s.due <= now) r++; }
    else if (s.due <= now) l++; // v3.92: solo quelle già tornate (le altre aspettano il loro momento)
  }
  for (const nb in newBy) n += limitNew ? Math.min(newBy[nb], newLeftToday(nb)) : newBy[nb];
  return { n, l, r };
}
function countsHtml({ n, l, r }) {
  return `<span class="counts" aria-label="${n} nuove, ${l} in apprendimento, ${r} da ripassare">
    <span class="c-new" title="Nuove">${n}</span><span class="c-lrn" title="In apprendimento">${l}</span><span class="c-rev" title="Da ripassare">${r}</span></span>`;
}
const COUNTS_LEGEND = '<p class="legend"><span class="c-new">Nuove</span><span class="c-lrn">In apprendimento</span><span class="c-rev">Da ripassare</span></p>';

function cardStatusText(c) {
  if (c.suspended) return 'sospesa';
  const s = c.srs;
  if (s.state === 'new') return cardHeld(c) ? `nuova, rimandata a ${fmtDay(s.holdUntil)}` : 'nuova';
  if (s.state !== 'review') return 'in apprendimento';
  return s.due <= Date.now() ? 'da ripassare oggi' : `prossimo ripasso ${fmtDue(localDateStr(new Date(s.due)))}`;
}
function cardPill(c) {
  if (c.suspended) return '<span class="pill warn">⏸ Sospesa</span>';
  const s = c.srs;
  if (s.state === 'new') return cardHeld(c) ? `<span class="pill soft">Rimandata ${esc(fmtDay(s.holdUntil))}</span>` : '<span class="pill">Nuova</span>';
  if (s.state !== 'review') return '<span class="pill lrn">Apprendimento</span>';
  if (s.due <= Date.now()) return '<span class="pill due">Oggi</span>';
  return `<span class="pill soft">${esc(fmtDue(localDateStr(new Date(s.due))))}</span>`;
}
const plainText = (md, max = 140) => {
  const t = xrefPlain(stripMarks(stripCloze(md || ''))).replace(IMG_MD_RE, '[immagine]').replace(/^\*([^*\n]+)\*\n\n/, '$1: ').replace(/[#*_`>|]/g, ' ').replace(/\s+/g, ' ').trim();
  return t.length > max ? t.slice(0, max - 1) + '…' : t;
};
function cardRow(c, { showNb = false } = {}) {
  const nbMeta = showNb ? [nbById(c.notebookId)?.name, secById(c.sectionId)?.title].filter(Boolean).join(' › ') : '';
  const lapsesBadge = (c.srs?.lapses || 0) >= 2 ? `<span class="pill soft" title="Volte sbagliata">${c.srs.lapses} errori</span>` : '';
  const reactivateBtn = c.suspended ? `<button type="button" class="btn sm primary cf-unsusp" data-unsusp="${c.id}" title="Riattiva subito questa flashcard">▶ Riattiva</button>` : '';
  if (c.type === 'occlusion') {
    const n = c.io.masks.findIndex(m => m.id === c.io.maskId) + 1;
    return `
    <li class="cf-li${c.suspended ? ' is-susp' : ''}" data-id="${c.id}">
      <a class="row" href="#/card/${c.id}">
        <span class="row-main">
          <span class="row-title">Occlusione, riquadro ${n} di ${c.io.masks.length}</span>
          <span class="row-sub spoiler">${esc(plainText(c.back, 100)) || 'Senza etichetta'}</span>
          ${nbMeta ? `<span class="row-sub cf-where">${esc(nbMeta)}</span>` : ''}
        </span>
        <span class="cf-pills">${lapsesBadge}${cardPill(c)}</span>
      </a>${reactivateBtn}
    </li>`;
  }
  return `
    <li class="cf-li${c.suspended ? ' is-susp' : ''}" data-id="${c.id}">
      <a class="row" href="#/card/${c.id}">
        <span class="row-main">
          <span class="row-title">${esc(plainText(c.front)) || '<em>Fronte vuoto</em>'}</span>
          <span class="row-sub spoiler" title="Risposta nascosta: aprila per vederla">${esc(plainText(c.back, 100))}</span>
          ${nbMeta ? `<span class="row-sub cf-where">${esc(nbMeta)}</span>` : ''}
          ${tagChips(tagsOf(c), { link: false })}
        </span>
        <span class="cf-pills">${lapsesBadge}${cardPill(c)}</span>
      </a>${reactivateBtn}
    </li>`;
}

/* ---------- v4.52: Filtri e ordinamento stile Anki (Sospese, Oggi, Nuove, Apprendimento, Giovani, Mature, Sbagliate, Sanguisughe, Rimandate, Occlusioni, Con nota) ---------- */
const ANKI_FILTERS = [
  { key: 'all',       label: 'Tutte',          always: true,  test: () => true },
  { key: 'suspended', label: '⏸ Sospese',      always: true,  warn: true, test: c => !!c.suspended },
  { key: 'due',       label: 'Oggi',           always: true,  test: (c, now) => !c.suspended && c.srs && c.srs.state !== 'new' && c.srs.due <= now },
  { key: 'new',       label: 'Nuove',          always: true,  test: c => !c.suspended && c.srs && c.srs.state === 'new' && !cardHeld(c) },
  { key: 'learn',     label: 'Apprendimento',  always: true,  test: c => !c.suspended && c.srs && (c.srs.state === 'learning' || c.srs.state === 'relearning') },
  { key: 'young',     label: 'Giovani (<21g)', always: false, test: c => !c.suspended && c.srs && c.srs.state === 'review' && (c.srs.interval || 0) < 21 },
  { key: 'mature',    label: 'Mature (≥21g)',  always: false, test: c => !c.suspended && c.srs && c.srs.state === 'review' && (c.srs.interval || 0) >= 21 },
  { key: 'lapsed',    label: 'Sbagliate',      always: false, test: c => !!(c.srs && c.srs.lapses > 0) },
  { key: 'leech',     label: 'Sanguisughe',    always: false, test: c => isLeech(c) },
  { key: 'held',      label: 'Rimandate',      always: false, test: c => !c.suspended && cardHeld(c) },
  { key: 'io',        label: 'Occlusioni',     always: false, test: c => c.type === 'occlusion' },
  { key: 'noted',     label: 'Con nota',       always: false, test: c => !!String(c.note || '').trim() }
];
const ANKI_SORTS = [
  ['order', 'Ordine mazzo'],
  ['due', 'Scadenza (urgenti prima)'],
  ['lapses', 'Più sbagliate prima'],
  ['ease', 'Più difficili (facilità ↑)'],
  ['ivl', 'Intervallo più lungo ↓'],
  ['recent', 'Più recenti prima']
];
const cardBrowserState = { homeFilter: 'decks', homeQ: '', homeSort: 'order', deckFilter: 'all', deckSort: 'order', secFilter: 'all', secSort: 'order' };

function matchAnkiQuery(c, rawQ, now) {
  const tokens = String(rawQ || '').trim().split(/\s+/).filter(Boolean);
  if (!tokens.length) return true;
  const hay = foldAccents(`${plainText(c.front, 500)} ${plainText(c.back, 500)} ${c.note || ''} ${tagsOf(c).join(' ')} ${nbById(c.notebookId)?.name || ''} ${secById(c.sectionId)?.title || ''}`);
  for (const raw of tokens) {
    const neg = raw.startsWith('-') && raw.length > 1;
    const tok = (neg ? raw.slice(1) : raw).toLowerCase();
    let ok = true;
    if (tok.startsWith('is:')) {
      const k = tok.slice(3);
      if (k === 'suspended' || k === 'sospesa' || k === 'sospese') ok = !!c.suspended;
      else if (k === 'due' || k === 'oggi') ok = !c.suspended && c.srs && c.srs.state !== 'new' && c.srs.due <= now;
      else if (k === 'new' || k === 'nuova' || k === 'nuove') ok = !c.suspended && c.srs && c.srs.state === 'new' && !cardHeld(c);
      else if (k === 'learn' || k === 'apprendimento') ok = !c.suspended && c.srs && (c.srs.state === 'learning' || c.srs.state === 'relearning');
      else if (k === 'review' || k === 'ripasso') ok = !c.suspended && c.srs && c.srs.state === 'review';
      else if (k === 'young' || k === 'giovani') ok = !c.suspended && c.srs && c.srs.state === 'review' && (c.srs.interval || 0) < 21;
      else if (k === 'mature' || k === 'mature') ok = !c.suspended && c.srs && c.srs.state === 'review' && (c.srs.interval || 0) >= 21;
      else if (k === 'leech' || k === 'sanguisuga' || k === 'sanguisughe') ok = isLeech(c);
      else if (k === 'lapsed' || k === 'sbagliate') ok = !!(c.srs && c.srs.lapses > 0);
      else if (k === 'buried' || k === 'held' || k === 'rimandate') ok = !c.suspended && cardHeld(c);
      else if (k === 'io' || k === 'occlusion' || k === 'occlusioni') ok = c.type === 'occlusion';
      else if (k === 'note' || k === 'noted' || k === 'nota') ok = !!String(c.note || '').trim();
      else ok = hay.includes(foldAccents(tok));
    } else if (tok.startsWith('tag:') || tok.startsWith('#')) {
      const tg = normTag(tok.startsWith('tag:') ? tok.slice(4) : tok);
      ok = !tg || tagsOf(c).some(t => t.includes(tg));
    } else {
      ok = hay.includes(foldAccents(tok));
    }
    if (neg ? ok : !ok) return false;
  }
  return true;
}

function sortCardsBy(list, sortKey) {
  const arr = list.slice();
  if (sortKey === 'due') {
    const key = c => (c.suspended ? 9e15 : c.srs.state === 'new' ? (cardHeld(c) ? 8e15 : 7e15) : (c.srs.due || 0));
    arr.sort((a, b) => key(a) - key(b) || a.order - b.order);
  } else if (sortKey === 'lapses') {
    arr.sort((a, b) => (b.srs?.lapses || 0) - (a.srs?.lapses || 0) || (a.srs?.ease || 2.5) - (b.srs?.ease || 2.5));
  } else if (sortKey === 'ease') {
    arr.sort((a, b) => (a.srs?.ease || 2.5) - (b.srs?.ease || 2.5) || (b.srs?.lapses || 0) - (a.srs?.lapses || 0));
  } else if (sortKey === 'ivl') {
    arr.sort((a, b) => (b.srs?.interval || 0) - (a.srs?.interval || 0));
  } else if (sortKey === 'recent') {
    arr.sort((a, b) => (b.created || 0) - (a.created || 0));
  } else {
    arr.sort((a, b) => a.order - b.order);
  }
  return arr;
}

function cardBrowserControlsHtml({ filter, q = '', sort = 'order', hasDecksTab = false } = {}) {
  return `
    <div class="cf-controls">
      <div class="cf-chips" role="tablist" aria-label="Filtri flashcard stile Anki">
        ${hasDecksTab ? `<button type="button" class="sf-chip${filter === 'decks' ? ' on' : ''}" role="tab" aria-selected="${filter === 'decks'}" data-cf="decks">📚 Mazzi</button>` : ''}
        ${ANKI_FILTERS.map(f => `<button type="button" class="sf-chip${f.warn ? ' cf-warn' : ''}${filter === f.key ? ' on' : ''}" role="tab" aria-selected="${filter === f.key}" data-cf="${f.key}"></button>`).join('')}
      </div>
      <div class="cf-bar">
        <input type="search" class="input search cf-q" placeholder="Cerca testo, #tag o is:suspended, is:due, is:leech…" aria-label="Cerca e filtra flashcard" value="${esc(q)}">
        <select class="input cf-sort" aria-label="Ordina flashcard">${ANKI_SORTS.map(([k, l]) => `<option value="${k}" ${k === sort ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>
        <span class="cf-selhost"></span>
      </div>
      <div class="cf-suspbar" hidden></div>
    </div>`;
}

function bindCardBrowser({ host, listEl, getCards, limit = 300, showNb = false, hasDecksTab = false, decksEl = null, statePrefix = 'deck', onCountsChange = null }) {
  const fKey = `${statePrefix}Filter`, sKey = `${statePrefix}Sort`, qKey = `${statePrefix}Q`;
  let filter = cardBrowserState[fKey] || (hasDecksTab ? 'decks' : 'all');
  let sort = cardBrowserState[sKey] || 'order';
  let q = hasDecksTab ? (cardBrowserState[qKey] || '') : '';
  let lastFiltered = [];

  host.innerHTML = cardBrowserControlsHtml({ filter, q, sort, hasDecksTab });
  const qIn = $('.cf-q', host);
  const sortSel = $('.cf-sort', host);
  const suspBar = $('.cf-suspbar', host);
  const selHost = $('.cf-selhost', host);

  const render = () => {
    const all = getCards();
    const now = Date.now();
    // Aggiorna i contatori su ogni chip stile Anki
    ANKI_FILTERS.forEach(f => {
      const btn = $(`[data-cf="${f.key}"]`, host);
      if (!btn) return;
      const n = all.filter(c => f.test(c, now)).length;
      btn.textContent = `${f.label} (${n})`;
      btn.hidden = !f.always && n === 0 && filter !== f.key;
      btn.classList.toggle('on', filter === f.key);
      btn.classList.toggle('has-n', f.warn && n > 0);
      btn.setAttribute('aria-selected', String(filter === f.key));
    });
    const decksBtn = $('[data-cf="decks"]', host);
    if (decksBtn) {
      decksBtn.classList.toggle('on', filter === 'decks');
      decksBtn.setAttribute('aria-selected', String(filter === 'decks'));
    }

    const showingDecks = hasDecksTab && filter === 'decks' && !q.trim();
    if (decksEl) decksEl.hidden = !showingDecks;
    listEl.hidden = showingDecks;
    sortSel.hidden = showingDecks;
    selHost.hidden = showingDecks;
    if (showingDecks) {
      suspBar.hidden = true;
      lastFiltered = [];
      return;
    }

    const activeFilter = ANKI_FILTERS.find(f => f.key === filter) || ANKI_FILTERS[0];
    const filtered = sortCardsBy(
      all.filter(c => activeFilter.test(c, now) && matchAnkiQuery(c, q, now)),
      sort
    );
    lastFiltered = filtered;

    const suspInView = filtered.filter(c => c.suspended);
    if (filter === 'suspended' && suspInView.length) {
      suspBar.hidden = false;
      suspBar.innerHTML = `<span>⏸ <strong>${suspInView.length}</strong> ${suspInView.length === 1 ? 'flashcard sospesa' : 'flashcard sospese'} (non compaiono nello studio finché non le riattivi)</span><button type="button" class="btn sm primary" data-cf-unsusp-all>▶ Riattiva tutte (${suspInView.length})</button>`;
    } else {
      suspBar.hidden = true;
    }

    const more = $('#moreHint');
    if (more) more.hidden = filtered.length <= limit;

    listEl.innerHTML = filtered.slice(0, limit).map(c => cardRow(c, { showNb })).join('')
      || `<li class="row muted">${filter === 'suspended' ? 'Nessuna flashcard sospesa.' : 'Nessuna flashcard corrisponde a questo filtro.'}</li>`;
  };

  const setFilter = next => {
    filter = next;
    cardBrowserState[fKey] = next;
    render();
  };

  host.addEventListener('click', async e => {
    const b = e.target.closest('[data-cf]');
    if (b) {
      if (b.dataset.cf === 'decks') { q = ''; qIn.value = ''; cardBrowserState[qKey] = ''; }
      setFilter(b.dataset.cf);
      return;
    }
    if (e.target.closest('[data-cf-unsusp-all]')) {
      const list = lastFiltered.filter(c => c.suspended);
      if (!list.length) return;
      list.forEach(c => { c.suspended = false; });
      await saveCards(list);
      toast(`${list.length} ${list.length === 1 ? 'flashcard riattivata' : 'flashcard riattivate'}`, '', {
        label: 'Annulla',
        fn: async () => { list.forEach(c => { c.suspended = true; }); await saveCards(list); render(); if (onCountsChange) onCountsChange(); }
      });
      render();
      if (onCountsChange) onCountsChange();
    }
  });

  qIn.addEventListener('input', () => {
    q = qIn.value;
    if (hasDecksTab) cardBrowserState[qKey] = q;
    if (hasDecksTab && filter === 'decks' && q.trim()) { filter = 'all'; cardBrowserState[fKey] = 'all'; }
    render();
  });

  sortSel.addEventListener('change', () => {
    sort = sortSel.value;
    cardBrowserState[sKey] = sort;
    render();
  });

  // Riattivazione rapida 1-tocco direttamente dalla riga della carta sospesa
  listEl.addEventListener('click', async e => {
    const u = e.target.closest('[data-unsusp]');
    if (!u) return;
    e.preventDefault();
    e.stopPropagation();
    const c = cardById(u.dataset.unsusp);
    if (!c) return;
    c.suspended = false;
    await saveCard(c);
    toast('Flashcard riattivata', '', {
      label: 'Annulla',
      fn: async () => { c.suspended = true; await saveCard(c); render(); if (onCountsChange) onCountsChange(); }
    });
    render();
    if (onCountsChange) onCountsChange();
  });

  bindCardSelect(listEl, () => (lastFiltered.length ? lastFiltered : getCards()), selHost, { onMutate: () => { render(); if (onCountsChange) onCountsChange(); } });
  render();
  return { render, setFilter };
}

async function saveCard(card) {
  card.updated = Date.now();
  await DB.put('cards', card);
  const i = state.cards.findIndex(c => c.id === card.id);
  if (i < 0) state.cards.push(card); else state.cards[i] = card;
  updateBadge();
  scheduleSync();
}
async function saveCards(cards) {
  const now = Date.now();
  cards.forEach(c => { c.updated = now; });
  await DB.bulkPut('cards', cards);
  cards.forEach(card => {
    const i = state.cards.findIndex(c => c.id === card.id);
    if (i < 0) state.cards.push(card); else state.cards[i] = card;
  });
  updateBadge();
  scheduleSync();
}

function sectionLearned(secId) {
  const cards = cardsOfSection(secId).filter(c => !c.suspended);
  return cards.length > 0 && cards.every(c => c.srs.state === 'review');
}

// Flashcard dai termini ==cloze==: una carta per termine, con la riga (o la riga di tabella) come contesto
function clozeCardsFromMd(md) {
  const lines = (md || '').split('\n');
  const out = [];
  // le | delle evidenziature {{y|…}} non separano le celle
  const cells = l => l.trim().replace(/^\|/, '').replace(/\|$/, '').replace(/\{\{(u[cafismygbpovrtlk]?|[cafismygbpovrtlk])\|/g, '{{$1\u0001').split('|').map(x => x.replace(/\u0001/g, '|').trim());
  const isSep = l => /^[\s|:-]+$/.test(l) && /-{2,}/.test(l);
  let heading = '';
  let header = null;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (/^#{1,6}\s/.test(l)) { heading = stripCloze(l.replace(/^#+\s+/, '')).trim(); header = null; continue; }
    const isRow = /^\s*\|/.test(l);
    if (!isRow) header = null;
    if (isRow && i + 1 < lines.length && isSep(lines[i + 1])) { header = cells(l).map(stripCloze); continue; }
    if (isRow && isSep(l)) continue;
    let text;
    if (isRow) {
      const cs = cells(l);
      text = cs.map((v, k) => (header && header[k] ? `${header[k]}: ${v}` : v)).filter(v => v.trim()).join('; ');
    } else {
      text = l.replace(/^\s*([-*+]|\d+\.)\s+/, '').trim();
    }
    text = stripMarks(text);
    if (!text) continue;
    const re = clozeRe();
    const found = [];
    let m;
    while ((m = re.exec(text))) { const [term, hint] = splitHint(m[1]); found.push({ start: m.index, end: m.index + m[0].length, term, hint }); }
    for (const f of found) {
      const masked = s => s.replace(clozeRe(), '___');
      const front = masked(text.slice(0, f.start)) + (f.hint ? `**[${f.hint}]**` : '**[…]**') + masked(text.slice(f.end));
      out.push({ front: heading ? `*${heading}*\n\n${front}` : front, back: f.term });
    }
  }
  return out;
}


/* ---------------------------------------------------------------------
   Creazione di flashcard (anche dal testo selezionato)
   --------------------------------------------------------------------- */
function openCardSheet({ front = '', back = '', sectionId = null, notebookId, heading = 'Nuova flashcard' }) {
  return new Promise(resolve => {
    const root = $('#modalRoot');
    const prevFocus = document.activeElement;
    const sec = sectionId ? secById(sectionId) : null;
    root.innerHTML = `
      <div class="overlay">
        <div class="modal sheet" role="dialog" aria-modal="true" aria-labelledby="csTitle">
          <h2 id="csTitle">${esc(heading)}</h2>
          ${sec ? `<p class="sheet-sub">Dalla sezione ${esc(sec.title)}</p>` : ''}
          ${cardFieldToolsHtml()}
          <label class="field"><span>Fronte, la domanda</span>
            <textarea class="input card-ta" id="csFront" rows="3">${esc(front)}</textarea></label>
          ${AI.ready() ? `<button class="btn sm" data-cs="ai" type="button">Proponi la domanda con ${AI.name()}</button>` : ''}
          <label class="field"><span>Retro, la risposta</span>
            <textarea class="input card-ta" id="csBack" rows="5">${esc(back)}</textarea></label>
          ${tagFieldHtml('csTags', tagsOf(sec))}
          <div class="modal-actions">
            <button class="btn ghost" data-cs="no" type="button">Annulla</button>
            <button class="btn primary" data-cs="yes" type="button">Crea la flashcard</button>
          </div>
        </div>
      </div>`;
    const fEl = $('#csFront', root);
    const bEl = $('#csBack', root);
    bindCardFieldTools(root, front ? [fEl, bEl] : [bEl, fEl], notebookId);
    bindTagField(root, 'csTags');
    const close = v => {
      root.innerHTML = '';
      document.removeEventListener('keydown', onKey, true);
      if (prevFocus && prevFocus.focus) prevFocus.focus({ preventScroll: true });
      resolve(v);
    };
    const save = async () => {
      if (!fEl.value.trim()) { toast('Scrivi la domanda sul fronte'); fEl.focus(); return; }
      if (!bEl.value.trim()) { toast('Scrivi la risposta sul retro'); bEl.focus(); return; }
      const card = newCard(notebookId, { front: fEl.value.trim(), back: bEl.value.trim(), sectionId });
      const tags = parseTags($('#csTags', root)?.value || '');
      if (tags.length) card.tags = tags;
      await saveCard(card);
      toast('Flashcard creata');
      close(card);
    };
    const onKey = e => {
      if (!fEl.isConnected) return; // è aperta la scrittura a mano
      if (e.key === 'Escape') { e.stopPropagation(); close(null); }
    };
    $('[data-cs="no"]', root).onclick = () => close(null);
    $('[data-cs="yes"]', root).onclick = save;
    const aiBtn = $('[data-cs="ai"]', root);
    if (aiBtn) aiBtn.onclick = async () => {
      if (!bEl.value.trim()) { toast('Scrivi prima la risposta'); return; }
      aiBtn.disabled = true;
      aiBtn.textContent = 'Scrivo la domanda…';
      try {
        const ctx = sec ? `ARGOMENTO: ${sec.title}\n\nCONTESTO:\n${aiText(sec.md).slice(0, 5000)}\n\n` : '';
        const r = await AI.generate({ system: promptFor('front'), text: `${ctx}RISPOSTA DELLA FLASHCARD:\n${bEl.value.trim()}`, maxTokens: 3000 });
        fEl.value = r.text.trim().split('\n').find(l => l.trim())?.replace(/^(D|Domanda)\s*:\s*/i, '').trim() || fEl.value;
      } catch (err) { toast(err.message, 'err'); }
      aiBtn.disabled = false;
      aiBtn.textContent = `Proponi la domanda con ${AI.name()}`;
    };
    document.addEventListener('keydown', onKey, true);
    setTimeout(() => (front ? bEl : fEl).focus(), 40);
  });
}

/* Scheda "Flashcard" di una sezione */
function modeCards(sec, body) {
  const cards = cardsOfSection(sec.id);
  const czCount = clozeCardsFromMd(sec.md).length;
  const qs = sec.questions || [];
  body.innerHTML = `
    <div class="row-actions">
      ${cards.length ? studyBtns(`sec-${sec.id}`, cardCounts(cards)) || '<span class="hint">Niente da studiare adesso in questa sezione.</span>' : ''}
      <button class="btn" data-act="new-card">Nuova flashcard</button>
    </div>
    <p class="hint">Puoi anche selezionare del testo in Leggi e toccare “Crea flashcard dalla selezione”.</p>
    ${czCount || qs.length || AI.ready() ? `
      <h2 class="sub">Crea in blocco</h2>
      <div class="row-actions">
        ${czCount ? `<button class="btn sm" data-gen="cloze">Dai termini cloze (${czCount})</button>` : ''}
        ${qs.length ? `<button class="btn sm" data-gen="qs">Dalle domande (${qs.length})</button>` : ''}
        ${AI.ready() ? `<button class="btn sm" data-gen="ai">Genera con ${AI.name()}</button>` : ''}
      </div>
      <div id="genOut"></div>` : ''}
    <h2 class="sub">Image occlusion</h2>
    <p class="hint">Copri le etichette di uno schema: ogni riquadro diventa una flashcard. Puoi anche toccare un’immagine in Leggi.</p>
    <div class="row-actions"><button class="btn sm" data-act="io-new">Scegli l’immagine</button></div>
    ${cards.length ? `
      <h2 class="sub">${cards.length} flashcard in questa sezione</h2>
      <div id="cfHostS"></div>
      <ul class="list" id="cardListS"></ul>` : ''}
  `;
  if (cards.length) bindCardBrowser({ host: $('#cfHostS', body), listEl: $('#cardListS', body), getCards: () => cardsOfSection(sec.id), statePrefix: 'sec' });
  on('[data-act="new-card"]', 'click', async () => {
    const c = await openCardSheet({ sectionId: sec.id, notebookId: sec.notebookId });
    if (c) route();
  }, body);
  on('[data-act="io-new"]', 'click', async () => {
    const id = await pickImage(imageRefs(sec.md), sec.notebookId);
    if (id) openOcclusionEditor({ imageId: id, notebookId: sec.notebookId, sectionId: sec.id });
  }, body);

  const showCandidates = list => {
    const existing = new Set(cardsOfSection(sec.id).map(c => c.front.trim().toLowerCase()));
    const out = $('#genOut', body);
    if (!list.length) { out.innerHTML = '<p class="hint">Nessuna flashcard trovata.</p>'; return; }
    out.innerHTML = `
      <ul class="cand">
        ${list.map((c, i) => {
          const dup = existing.has(c.front.trim().toLowerCase());
          return `<li><label class="check">
            <input type="checkbox" data-i="${i}" ${dup ? '' : 'checked'}>
            <span><span class="cand-f">${esc(plainText(c.front, 220))}</span><span class="cand-b">${esc(plainText(c.back, 160))}</span>${dup ? '<small class="cand-dup">Già presente</small>' : ''}</span>
          </label></li>`;
        }).join('')}
      </ul>
      <div class="row-actions"><button class="btn primary" data-act="save-cand">Crea le flashcard selezionate</button></div>`;
    $('[data-act="save-cand"]', out).addEventListener('click', async () => {
      const picked = $$('input[data-i]:checked', out).map(x => list[+x.dataset.i]);
      if (!picked.length) { toast('Seleziona almeno una flashcard'); return; }
      await saveCards(picked.map(c => newCard(sec.notebookId, { front: c.front, back: c.back, sectionId: sec.id })));
      toast(`${picked.length} flashcard create`);
      route();
    });
  };
  on('[data-gen]', 'click', async e => {
    const kind = e.currentTarget.dataset.gen;
    if (kind === 'cloze') return showCandidates(clozeCardsFromMd(sec.md));
    if (kind === 'qs') return showCandidates(qs.map(q => ({ front: q.q, back: q.a || '' })).filter(c => c.back));
    const btn = e.currentTarget;
    btn.disabled = true;
    btn.textContent = 'Genero le flashcard…';
    try {
      const r = await AI.generate({ system: promptFor('cards'), text: aiText(sec.md), maxTokens: 8000 });
      showCandidates(parseQuestions(r.text).map(q => ({ front: q.q, back: q.a })).filter(c => c.back));
    } catch (err) { toast(err.message, 'err'); }
    btn.disabled = false;
    btn.textContent = `Genera con ${AI.name()}`;
  }, body);
}

/* ---------------------------------------------------------------------
   Viste delle flashcard
   --------------------------------------------------------------------- */
function viewCardsHome() {
  const nbs = [...state.notebooks].sort((a, b) => a.created - b.created);
  const all = cardCounts(state.cards);
  const total = all.n + all.l + all.r;
  const suspCount = state.cards.filter(c => c.suspended).length;
  setView(`
    <header class="page-head">
      <div>
        <h1>Flashcard</h1>
        <p class="lede">${state.cards.length ? `${total ? `${total} da studiare adesso.` : 'Niente da studiare adesso.'}${suspCount ? ` · ${suspCount} ${suspCount === 1 ? 'sospesa' : 'sospese'}.` : ''}` : 'Nessuna flashcard ancora.'}</p>
      </div>
      <div class="actions">
        ${total ? studyBtns('all', all) : ''}
        ${state.cards.length ? `<a class="btn ghost" href="#/ascolta/all${all.r + all.l ? '' : '/solo'}" title="Le flashcard lette a voce: rispondi a mente, anche a occhi chiusi">🎧 A occhi chiusi</a>` : ''}
        ${examRec() ? '' : '<button class="btn ghost" data-act="exam-new">Modalità esame</button>'}
      </div>
    </header>
    ${CardReminder.snoozedUntil() ? `<p class="hint crem-snz">🕒 Promemoria rimandati a ${esc(remWhen(CardReminder.snoozedUntil()))}. <button class="btn sm ghost" type="button" data-act="crem-on">Riattiva adesso</button> <button class="btn sm ghost" type="button" data-act="crem-snz">Cambia</button></p>` : ''}
    ${examBannerHtml('cards')}
    ${state.cards.length ? '<div id="cfHostHome"></div><ul class="list" id="cardListHome" hidden></ul>' : ''}
    ${nbs.length ? `
      <div id="decksWrap">
        <ul class="list">
          ${nbs.map(nb => {
            const cs = cardsOf(nb.id);
            const sc = cs.filter(c => c.suspended).length;
            return `<li><a class="row" href="#/deck/${nb.id}">
              ${nbTile(nb)}
              <span class="row-main"><span class="row-title">${esc(nb.name)}</span>
              <span class="row-sub">${cs.length ? `${cs.length} flashcard${sc ? ` · ${sc} ${sc === 1 ? 'sospesa' : 'sospese'}` : ''}` : 'Nessuna flashcard'}</span></span>
              ${cs.length ? countsHtml(cardCounts(cs)) : ''}
            </a></li>`;
          }).join('')}
        </ul>
        ${state.cards.length ? COUNTS_LEGEND : ''}
        ${!state.cards.length ? '<p class="hint">Crea le flashcard da una sezione: seleziona del testo in Leggi, oppure apri la scheda Flashcard della sezione.</p>' : ''}
      </div>` : `
      <div class="empty"><p>Crea prima un notebook e importa del materiale.</p><a class="btn primary" href="#/notebooks">Vai ai notebook</a></div>`}
  `);
  bindExamBanner();
  if (state.cards.length) {
    bindCardBrowser({
      host: $('#cfHostHome'),
      listEl: $('#cardListHome'),
      getCards: () => state.cards.slice().sort((a, b) => a.order - b.order),
      limit: 300,
      showNb: true,
      hasDecksTab: true,
      decksEl: $('#decksWrap'),
      statePrefix: 'home'
    });
  }
}

function viewDeck(nbId) {
  const nb = nbById(nbId);
  if (!nb) return notFound('Questo notebook');
  const cards = cardsOf(nbId);
  const cnt = cardCounts(cards);
  const suspCount = cards.filter(c => c.suspended).length;
  const LIMIT = 300;
  setView(`
    <a class="back" href="#/cards">Flashcard</a>
    <header class="page-head">
      <div>
        <h1>${esc(nb.name)}</h1>
        <p class="lede">${cards.length} flashcard${suspCount ? ` · ${suspCount} ${suspCount === 1 ? 'sospesa' : 'sospese'}` : ''}</p>
      </div>
      <div class="actions">
        ${studyBtns(nb.id, cnt)}
        ${cards.length ? `<a class="btn ghost" href="#/ascolta/${nb.id}${cnt.r + cnt.l ? '' : '/solo'}" title="Le flashcard lette a voce: rispondi a mente, anche a occhi chiusi">🎧 A occhi chiusi</a>` : ''}
        <button class="btn" data-act="new-card">Nuova flashcard</button>
        <a class="btn ghost" href="#/nb/${nb.id}">Apri il notebook</a>
      </div>
    </header>
    ${cards.length ? `
      <div class="deck-counts" id="deckCounts">${countsHtml(cnt)}</div>
      ${COUNTS_LEGEND}
      <div id="cfHostDeck"></div>
      <ul class="list" id="cardList"></ul>
      ${cards.length > LIMIT ? `<p class="hint" id="moreHint">Mostro le prime ${LIMIT}: usa i filtri o la ricerca per trovare le altre.</p>` : ''}` : `
      <div class="empty"><p>Nessuna flashcard in questo notebook. Selezionando del testo in una sezione puoi crearne una in un attimo.</p></div>`}
  `);
  on('[data-act="new-card"]', 'click', async () => {
    const c = await openCardSheet({ notebookId: nb.id });
    if (c) route();
  });
  if (cards.length) {
    bindCardBrowser({
      host: $('#cfHostDeck'),
      listEl: $('#cardList'),
      getCards: () => cardsOf(nbId),
      limit: LIMIT,
      statePrefix: 'deck',
      onCountsChange: () => {
        const dc = $('#deckCounts');
        if (dc) dc.innerHTML = countsHtml(cardCounts(cardsOf(nbId)));
      }
    });
  }
}

function viewCardEditor(id) {
  const c = cardById(id);
  if (!c) return notFound('Questa flashcard');
  const back = state.cardReturn && state.cardReturn !== location.hash ? state.cardReturn : `#/deck/${c.notebookId}`;
  const secs = secsOf(c.notebookId);
  const isIo = c.type === 'occlusion';
  setView(`
    <a class="back" href="${esc(back)}">Indietro</a>
    <header class="page-head">
      <div>
        <h1>${isIo ? 'Flashcard a occlusione' : 'Flashcard'}</h1>
        <p class="lede">${esc(nbById(c.notebookId)?.name || '')}, ${cardStatusText(c)}${c.srs.lapses ? `, sbagliata ${c.srs.lapses} ${c.srs.lapses === 1 ? 'volta' : 'volte'}` : ''}</p>
      </div>
    </header>
    <div class="form">
      ${isIo ? `
        <div class="fcard io-preview">${occlusionHtml(c, false)}</div>
        <div class="row-actions"><button class="btn" data-act="io-edit">Modifica i riquadri</button></div>
        <label class="field"><span>Etichetta del riquadro, compare sul retro</span><textarea class="input card-ta" id="ceBack">${esc(c.back)}</textarea></label>` : `
        ${cardFieldToolsHtml()}
        <label class="field"><span>Fronte</span><textarea class="input card-ta" id="ceFront">${esc(c.front)}</textarea></label>
        <label class="field"><span>Retro</span><textarea class="input card-ta" id="ceBack">${esc(c.back)}</textarea></label>`}
      <label class="field"><span>Nota sull’errore, compare dopo la risposta</span>
        <input class="input" id="ceNote" value="${esc(c.note || '')}" placeholder="Es. confondo beta1 e beta2"></label>
      ${tagFieldHtml('ceTags', tagsOf(c))}
      <div class="field sec-combo" id="ceSecBox">
        <span class="lbl">Sezione collegata</span>
        <div class="tags" id="ceSecChip"></div>
        <input type="search" class="input" id="ceSecQ" placeholder="Cerca e collega una sezione (titolo o cartella)…" aria-label="Cerca una sezione collegata" autocomplete="off">
        <ul class="list pick-list sp-link-res sec-combo-res" id="ceSecRes" hidden></ul>
      </div>
      ${isIo ? '' : `<details class="preview" id="cePrevBox"><summary>Anteprima</summary>
        <div class="fcard"><div class="notes" id="cePrevF"></div><hr class="fsep"><div class="notes" id="cePrevB"></div></div></details>`}
      <div class="save-bar">
        <button class="btn primary" data-act="save">Salva</button>
        <button class="btn ghost" data-act="suspend">${c.suspended ? 'Riattiva' : 'Sospendi'}</button>
        <button class="btn ghost" data-act="reset">Ricomincia da capo</button>
        <button class="btn ghost danger push" data-act="del">Elimina</button>
      </div>
    </div>
  `);
  const fEl = $('#ceFront');
  const bEl = $('#ceBack');
  if (fEl) bindCardFieldTools($('#view'), [fEl, bEl], c.notebookId);
  const box = $('#cePrevBox');
  if (box) {
    const prev = () => { if (box.open) { $('#cePrevF').innerHTML = renderMd(fEl.value); $('#cePrevB').innerHTML = renderMd(bEl.value); } };
    box.addEventListener('toggle', prev);
    fEl.addEventListener('input', prev);
    bEl.addEventListener('input', prev);
  }
  bindTagField($('#view'), 'ceTags');
  let linkedSecId = c.sectionId || '';
  const ceSecSorted = [...secs].sort((a, b) => a.title.localeCompare(b.title, 'it'));
  const ceSecBox = $('#ceSecBox'), ceSecChip = $('#ceSecChip'), ceSecQ = $('#ceSecQ'), ceSecRes = $('#ceSecRes');
  const drawCeSecChip = () => {
    const cur = linkedSecId ? secById(linkedSecId) : null;
    ceSecChip.innerHTML = cur
      ? `<span class="tag">${esc(cur.title)}${groupPathText(cur) ? ` <small class="muted-inline">· ${esc(groupPathText(cur))}</small>` : ''} <button type="button" class="tag-x" data-cesec-clear aria-label="Scollega sezione">×</button></span>`
      : '<span class="hint">Nessuna</span>';
  };
  const drawCeSecRes = () => {
    const q = ceSecQ.value;
    const hits = ceSecSorted.filter(s => matchTokens(`${s.title} ${groupPathText(s)}`, q)).slice(0, 40);
    const noneRow = !q.trim() && linkedSecId ? `<li><button type="button" class="row" data-cesec=""><span class="row-main"><span class="row-title">Nessuna (scollega)</span></span></button></li>` : '';
    ceSecRes.innerHTML = noneRow + (hits.map(s => `<li><button type="button" class="row ${s.id === linkedSecId ? 'on' : ''}" data-cesec="${s.id}"><span class="row-main"><span class="row-title">${esc(s.title)}</span>${groupPathText(s) ? `<span class="row-sub">${esc(groupPathText(s))}</span>` : ''}</span></button></li>`).join('') || '<li class="hint">Nessuna sezione trovata.</li>');
  };
  drawCeSecChip();
  ceSecQ.addEventListener('focus', () => { drawCeSecRes(); ceSecRes.hidden = false; });
  ceSecQ.addEventListener('input', () => { drawCeSecRes(); ceSecRes.hidden = false; });
  ceSecBox.addEventListener('click', e => {
    if (e.target.closest('[data-cesec-clear]')) { linkedSecId = ''; drawCeSecChip(); if (!ceSecRes.hidden) drawCeSecRes(); return; }
    const b = e.target.closest('[data-cesec]');
    if (!b) return;
    linkedSecId = b.dataset.cesec || '';
    ceSecQ.value = '';
    ceSecRes.hidden = true;
    drawCeSecChip();
  });
  const closeCeSecOutside = e => { if (!ceSecBox.contains(e.target)) ceSecRes.hidden = true; };
  document.addEventListener('click', closeCeSecOutside);
  addCleanup(() => document.removeEventListener('click', closeCeSecOutside));
  on('[data-act="io-edit"]', 'click', () => openOcclusionEditor({ imageId: c.io.imageId, notebookId: c.notebookId, sectionId: c.sectionId, group: c.io.group }));
  on('[data-act="save"]', 'click', async () => {
    if (!isIo && !fEl.value.trim()) { toast('Il fronte non può essere vuoto'); fEl.focus(); return; }
    const before = cardImageRefs(c);
    if (!isIo) c.front = fEl.value.trim();
    c.back = bEl.value.trim();
    c.note = $('#ceNote').value.trim();
    c.tags = parseTags($('#ceTags').value);
    c.sectionId = linkedSecId || null;
    await saveCard(c);
    await removeOrphanImages(before);
    toast('Flashcard salvata');
    go(back);
  });
  on('[data-act="suspend"]', 'click', async () => {
    c.suspended = !c.suspended;
    await saveCard(c);
    toast(c.suspended ? 'Flashcard sospesa: non comparirà nei ripassi' : 'Flashcard riattivata');
    if (session && session.current === c.id && c.suspended) session.current = null;
    route();
  });
  on('[data-act="reset"]', 'click', async () => {
    const ok = await modal({ title: 'Ricominciare da capo?', text: 'La flashcard torna nuova e perde lo storico dei ripassi.', confirm: 'Ricomincia' });
    if (!ok) return;
    c.srs = newCardSrs();
    await saveCard(c);
    toast('La flashcard è di nuovo nuova');
    route();
  });
  on('[data-act="del"]', 'click', async () => {
    const ok = await modal({ title: 'Eliminare la flashcard?', text: 'L’operazione non si può annullare.', confirm: 'Elimina', danger: true });
    if (!ok) return;
    if (session && session.current === c.id) session.current = null;
    const refs = cardImageRefs(c);
    await removeRecords([{ store: 'cards', rec: c }]);
    await removeOrphanImages(refs);
    toast('Flashcard eliminata');
    go(back);
  });
}

/* Sessione di studio stile Anki */
let session = null;

function scopeCards(scope) {
  if (scope === 'all') return state.cards.filter(c => !c.suspended);
  if (scope === 'io-all') return state.cards.filter(c => !c.suspended && c.type === 'occlusion');
  if (scope.startsWith('io-')) { const id = scope.slice(3); return state.cards.filter(c => !c.suspended && c.type === 'occlusion' && c.notebookId === id); }
  if (scope.startsWith('sec-')) { const id = scope.slice(4); return state.cards.filter(c => c.sectionId === id && !c.suspended); }
  if (scope.startsWith('tag-')) { const t = scope.slice(4); return state.cards.filter(c => tagsOf(c).includes(t) && !c.suspended); }
  if (scope === 'exam') { const ex = examRec(); return ex ? state.cards.filter(c => !c.suspended && inExam(c, ex)) : []; }
  return state.cards.filter(c => c.notebookId === scope && !c.suspended);
}
function scopeTitle(scope) {
  if (scope === 'all') return 'Tutte le flashcard';
  if (scope === 'io-all') return 'Tutte le occlusioni';
  if (scope.startsWith('io-')) return `Occlusioni · ${nbById(scope.slice(3))?.name || ''}`;
  if (scope.startsWith('sec-')) return secById(scope.slice(4))?.title || 'Sezione';
  if (scope.startsWith('tag-')) return `#${scope.slice(4)}`;
  if (scope === 'exam') return `Esame: ${examRec()?.name || ''}`;
  return nbById(scope)?.name || 'Flashcard';
}
function scopeBack(scope) {
  if (scope === 'all') return '#/cards';
  if (scope.startsWith('io-')) return '#/quiz/visual';
  if (scope.startsWith('sec-')) return `#/sec/${scope.slice(4)}/cards`;
  if (scope.startsWith('tag-')) return `#/tag/${encodeURIComponent(scope.slice(4))}`;
  if (scope === 'exam') return '#/cards';
  return `#/deck/${scope}`;
}
// v3.68: “Ripassa” = solo le flashcard già studiate (in scadenza e in apprendimento),
// “Studia” = anche le nuove, entro il limite del giorno
function studyBtns(scope, cnt, { cls = '' } = {}) {
  const old = (cnt.r || 0) + (cnt.l || 0), news = cnt.n || 0;
  return [
    old ? `<a class="btn primary ${cls}" href="#/study/${scope}/ripassa" title="Solo le flashcard già studiate, senza nuove">Ripassa <span class="btn-n">${old}</span></a>` : '',
    news ? `<a class="btn ${old ? '' : 'primary'} ${cls}" href="#/study/${scope}" title="Il ripasso più le flashcard nuove di oggi">${old ? 'Studia anche le nuove' : 'Studia le nuove'} <span class="btn-n">${news}</span></a>` : ''
  ].join('');
}
function startSession(scope, mode = '') {
  const now = Date.now();
  const cards = scopeCards(scope);
  const reviews = cards.filter(c => c.srs.state === 'review' && c.srs.due <= now).sort((a, b) => a.srs.due - b.srs.due || a.order - b.order);
  // v4.73: “tornate”: solo le flashcard in apprendimento tornate adesso (dal promemoria)
  if (mode === 'tornate') { session = { scope, mode, queue: [], done: 0, undo: [], learned: [], current: null, revealed: false }; return; }
  let news = mode === 'ripassa' ? [] : cards.filter(c => c.srs.state === 'new' && !cardHeld(c)).sort((a, b) => a.order - b.order);
  if (!scope.startsWith('sec-')) {
    // limite giornaliero di nuove per notebook (in una sola sezione studi tutto)
    const left = {};
    news = news.filter(c => {
      if (!(c.notebookId in left)) left[c.notebookId] = newLeftToday(c.notebookId);
      if (left[c.notebookId] > 0) { left[c.notebookId]--; return true; }
      return false;
    });
  }
  session = { scope, mode, queue: [...reviews, ...news].map(c => c.id), done: 0, undo: [], learned: [], current: null, revealed: false };
}
function pickNext() {
  const now = Date.now();
  const learning = scopeCards(session.scope)
    .filter(c => c.srs.state === 'learning' || c.srs.state === 'relearning')
    .sort((a, b) => a.srs.due - b.srs.due);
  if (learning.length && learning[0].srs.due <= now) return learning[0];
  while (session.queue.length) {
    const c = cardById(session.queue[0]);
    if (c && !c.suspended && ((c.srs.state === 'new' && !cardHeld(c)) || (c.srs.state === 'review' && c.srs.due <= now))) return c;
    session.queue.shift();
  }
  // v3.92: niente più “in anticipo” (Anki ripropone subito le carte che tornano entro 20 minuti):
  // si aspetta il momento giusto, e CardReminder avvisa quando arriva
  return null;
}
function sessionCounts() {
  const now = Date.now();
  let n = 0, r = 0;
  for (const id of session.queue) {
    const c = cardById(id);
    if (!c || c.suspended) continue;
    if (c.srs.state === 'new') { if (!cardHeld(c)) n++; }
    else if (c.srs.state === 'review' && c.srs.due <= now) r++;
  }
  const l = scopeCards(session.scope).filter(c => (c.srs.state === 'learning' || c.srs.state === 'relearning') && c.srs.due <= now).length;
  return { n, l, r };
}

function viewStudy(scope, mode = '') {
  if (!scope) scope = 'all';
  mode = mode === 'ripassa' || mode === 'tornate' ? mode : '';
  if (!session || session.scope !== scope || (session.mode || '') !== mode) startSession(scope, mode);
  if (CardReminder.pendingRet) { session.ret = CardReminder.pendingRet; CardReminder.pendingRet = ''; }
  renderStudy();
}

function resetCleanups() {
  cleanups.forEach(fn => { try { fn(); } catch { /* ignora */ } });
  cleanups = [];
}

function renderStudy() {
  resetCleanups();
  if (session.notePending) return renderNotePrompt();
  const sc = session.scope;
  let card = session.current ? cardById(session.current) : null;
  if (card && card.suspended) card = null;
  if (!card) { card = pickNext(); session.current = card ? card.id : null; session.revealed = false; }
  if (!card) return renderStudyDone();
  const sec = card.sectionId ? secById(card.sectionId) : null;
  const now = Date.now();
  setView(`
    ${session.ret ? `<a class="back" href="${esc(session.ret)}" data-ret>Torna a dove eri</a>` : `<a class="back" href="${scopeBack(sc)}">${esc(sc === 'all' ? 'Flashcard' : scopeTitle(sc))}</a>`}
    <header class="study-head">
      <h1>${esc(scopeTitle(sc))}${session.mode === 'ripassa' ? ' <span class="pill soft">solo ripasso</span>' : session.mode === 'tornate' ? ' <span class="pill soft">quelle tornate</span>' : ''}</h1>
      ${countsHtml(sessionCounts())}
    </header>
    <article class="fcard study ${card.type === 'occlusion' ? 'is-io' : ''}">
      ${cardFaceHtml(card, session.revealed)}
      ${session.revealed && card.note ? `<p class="card-note"><strong>La tua nota sull’errore:</strong> ${esc(card.note)}</p>` : ''}
      ${session.revealed && session.typedCard === card.id && String(session.typed || '').trim() ? typedCompareHtml(session.typed, card) : ''}
    </article>
    ${(() => {
      // Con l’occlusione, o con la lavagna aperta, “Mostra la risposta” sta sulla riga della lavagna
      const inline = card.type === 'occlusion' || S().boardOpen;
      const grades = session.revealed ? `
        <div class="study-actions"><div class="grade-btns">
          ${CARD_GRADES.map((g, i) => `<button class="gbtn g-${g.key}" data-g="${g.key}" aria-keyshortcuts="${i + 1}">
            <span>${g.label}</span><small>${fmtCardNext(scheduleCard(card.srs, g.key, now, true), now)}</small></button>`).join('')}
        </div></div>` : '';
      const board = `
        <div class="board">
          <div class="board-row">
            <button class="btn sm ghost board-toggle" data-act="typeans" aria-expanded="${!!S().typeOpen}">${S().typeOpen ? 'Chiudi la tastiera' : 'Scrivi con la tastiera'}</button>
            <button class="btn sm ghost board-toggle" data-act="board" aria-expanded="${S().boardOpen}">${S().boardOpen ? (inline ? 'Chiudi lavagna' : 'Chiudi la lavagna') : inline ? 'Lavagna' : 'Lavagna: scrivi la risposta a mano'}</button>
            ${inline && !session.revealed ? '<button class="btn primary reveal-inline" data-act="reveal" aria-keyshortcuts="Space">Mostra la risposta</button>' : ''}
          </div>
          ${S().typeOpen && card.type !== 'occlusion' && !session.revealed ? `<textarea class="input type-ans" id="typeAns" rows="3" placeholder="Scrivi qui la risposta, poi Mostra la risposta (Ctrl+Invio)" aria-label="La tua risposta">${esc(session.typedCard === card.id ? session.typed || '' : '')}</textarea>` : ''}
          ${S().boardOpen ? `<div class="board-wrap">${penToolsHtml({ colors: false, adaptiveColors: true, size: clampPenSize(S().boardSize || 2.5), color: S().boardColor || 'ink', tool: session.boardTool || 'pen' })}<canvas class="board-canvas" id="boardCanvas" aria-label="Lavagna per scrivere la risposta"></canvas></div>` : ''}
        </div>`;
      if (inline) return grades + board;
      return board + (session.revealed ? grades : '<div class="study-actions"><button class="btn primary block big" data-act="reveal" aria-keyshortcuts="Space">Mostra la risposta</button></div>');
    })()}
    <div class="study-tools">
      <button class="btn sm ghost" data-act="undo" ${session.undo.length ? '' : 'disabled'}>Annulla l’ultima</button>
      <button class="btn sm ghost" data-act="cedit">✎ Modifica</button>
      <button class="btn sm ghost" data-act="postpone">Rimanda…</button>
      <button class="btn sm ghost" data-act="suspend">Sospendi</button>
      ${session.mode !== 'tornate' ? `<a class="btn sm ghost" href="#/sfoglia/${encodeURIComponent(sc)}" title="Oggi non ce la fai? Sfogliale senza valutarti: tornano domani per il ripasso vero">🃏 Solo sfogliare</a>` : ''}
    </div>
    ${sec && session.revealed ? `<p class="source">Dalla sezione <a href="#/sec/${sec.id}/read">${esc(sec.title)}</a></p>` : ''}
    ${session.revealed && card.pdf && pdfById(card.pdf.id) ? `<p class="source">Dal PDF <a href="#/pdf/${card.pdf.id}/${card.pdf.page}">${esc(pdfById(card.pdf.id).name)}, pagina ${card.pdf.page}</a></p>` : ''}
    <p class="hint kbd-hint">Spazio mostra la risposta, 1-4 per valutare, Ctrl+Z annulla.</p>
  `);
  on('[data-act="reveal"]', 'click', () => { session.revealed = true; renderStudy(); });
  on('[data-act="board"]', 'click', () => { S().boardOpen = !S().boardOpen; Settings.save(); renderStudy(); });
  on('[data-act="typeans"]', 'click', () => { S().typeOpen = !S().typeOpen; Settings.save(); renderStudy(); if (S().typeOpen) setTimeout(() => $('#typeAns')?.focus(), 30); });
  const typeAns = $('#typeAns');
  if (typeAns) {
    if (session.typedCard !== card.id) { session.typedCard = card.id; session.typed = ''; }
    typeAns.addEventListener('input', () => { session.typed = typeAns.value; });
    typeAns.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); session.revealed = true; renderStudy(); } });
    if (!session.revealed && document.activeElement === document.body) typeAns.focus({ preventScroll: true });
  }
  const boardCanvas = $('#boardCanvas');
  if (boardCanvas) {
    if (session.boardCard !== card.id) { session.boardCard = card.id; session.board = []; }
    const bSize = clampPenSize(S().boardSize || 2.5);
    const bColor = S().boardColor || 'ink';
    const bTool = session.boardTool || 'pen';
    const pad = createPad(boardCanvas, {
      strokes: session.board,
      color: bColor,
      size: bSize,
      tool: bTool,
      themeAware: true,
      onChange: st => { session.board = st; }
    });
    bindPenTools($('.board-wrap'), pad, {
      onSize: v => { S().boardSize = v; Settings.save(); },
      onColor: c => { S().boardColor = c; Settings.save(); },
      onTool: t => { session.boardTool = t; }
    });
    addCleanup(() => pad.destroy());
  }
  on('[data-g]', 'click', e => answerCard(e.currentTarget.dataset.g));
  on('[data-act="undo"]', 'click', undoAnswer);
  on('[data-act="cedit"]', 'click', async () => {
    if (await quickCardEdit(card)) renderStudy();
  });
  on('[data-act="postpone"]', 'click', async () => {
    const day = await pickPostponeDay();
    if (!day) return;
    const prev = JSON.parse(JSON.stringify(card.srs));
    postponeCard(card, day);
    await saveCard(card);
    session.queue = session.queue.filter(x => x !== card.id);
    session.current = null;
    session.revealed = false;
    toast(`Rimandata a ${fmtDay(day)}`, '', { label: 'Annulla', fn: async () => { card.srs = prev; await saveCard(card); session.queue.unshift(card.id); session.current = null; renderStudy(); } });
    renderStudy();
  });
  on('[data-act="suspend"]', 'click', async () => {
    card.suspended = true;
    await saveCard(card);
    session.current = null;
    toast('Flashcard sospesa');
    renderStudy();
  });
  const onKey = e => {
    if (isTyping() || $('#modalRoot').children.length) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undoAnswer(); return; }
    if (!session.revealed && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); session.revealed = true; renderStudy(); return; }
    const i = ['1', '2', '3', '4'].indexOf(e.key);
    if (session.revealed && i >= 0) { e.preventDefault(); answerCard(CARD_GRADES[i].key); }
  };
  document.addEventListener('keydown', onKey);
  addCleanup(() => document.removeEventListener('keydown', onKey));
}

// v3.58: la risposta scritta con la tastiera accanto a quella giusta, con le parole
// importanti del retro che hai scritto (verdi) e quelle che mancano
const ANS_STOP = new Set('alla allo alle agli dalla dallo dalle dagli della dello delle degli nella nello nelle negli sulla sullo sulle sugli come anche quando perché perche sono essere viene vengono può possono questa questo queste questi quella quello quelle quelli loro molto più meno dopo prima senza sempre ogni altre altri altra altro solo cioè quindi però mentre dove tutti tutte tutto tutta hanno ha ho abbiamo hanno sia'.split(' '));
function ansWords(t) { return (foldAccents(String(t || '')).match(/[a-z0-9]{4,}/g) || []).filter(w => !ANS_STOP.has(w)); }
function typedCompareHtml(typed, card) {
  const back = plainText(card.type === 'occlusion' ? '' : (card.back || ''), 4000);
  const mine = new Set(ansWords(typed).map(w => w.slice(0, 6)));
  const key = [...new Set(ansWords(back))];
  const hit = key.filter(w => mine.has(w.slice(0, 6)));
  // le parole che mancano, scritte come nel retro (con gli accenti)
  const orig = new Map();
  (String(back).match(/[A-Za-zÀ-ÿ0-9]{4,}/g) || []).forEach(w => { const f = foldAccents(w); if (!orig.has(f)) orig.set(f, w.toLowerCase()); });
  const miss = key.filter(w => !mine.has(w.slice(0, 6))).map(w => orig.get(w) || w);
  const marked = esc(typed).replace(/[A-Za-zÀ-ÿ0-9]{4,}/g, w => (key.some(k => k.slice(0, 6) === foldAccents(w).slice(0, 6)) ? `<mark class="ans-ok">${w}</mark>` : w));
  return `<div class="typed-cmp">
    <p class="typed-h">La tua risposta${key.length ? ` · <span class="muted-inline">${hit.length} parole importanti su ${key.length}</span>` : ''}</p>
    <div class="typed-txt">${marked.replace(/\n/g, '<br>')}</div>
    ${miss.length && key.length ? `<p class="typed-miss">Nel retro ci sono anche: ${miss.slice(0, 10).map(esc).join(', ')}${miss.length > 10 ? '…' : ''}</p>` : ''}
  </div>`;
}
// Rimanda: le nuove restano fuori fino a quel giorno; le altre tornano quel giorno,
// con l’intervallo e la facilità di prima (come “Imposta la data” di Anki)
function postponeCard(c, day) {
  if (c.srs.state === 'new') { c.srs.holdUntil = day; return; }
  c.srs.due = new Date(`${day}T00:00:00`).getTime();
}
async function pickPostponeDay() {
  const plus = n => { const d = new Date(); d.setDate(d.getDate() + n); return localDateStr(d); };
  const ch = await actionSheet('Rimanda a', [
    { key: plus(1), label: `Domani (${fmtDay(plus(1))})` },
    { key: plus(2), label: `Tra 2 giorni (${fmtDay(plus(2))})` },
    { key: plus(3), label: `Tra 3 giorni (${fmtDay(plus(3))})` },
    { key: plus(7), label: `Tra una settimana (${fmtDay(plus(7))})` },
    { key: 'pick', label: 'Scegli il giorno…' }
  ]);
  if (!ch) return null;
  if (ch !== 'pick') return ch;
  return new Promise(resolve => {
    const sh = openSheet(`
      <h2>Rimanda a</h2>
      <label class="field"><span>Giorno</span><input class="input" type="date" id="ppDay" value="${plus(1)}" min="${plus(1)}"></label>
      <div class="modal-actions"><button class="btn ghost" type="button" data-pp="no">Annulla</button><button class="btn primary" type="button" data-pp="ok">Rimanda</button></div>`, { label: 'Rimanda', onClose: v => resolve(v || null) });
    $('[data-pp="no"]', sh.el).onclick = () => sh.close(null);
    $('[data-pp="ok"]', sh.el).onclick = () => { const v = $('#ppDay', sh.el).value; if (!v || v <= todayStr()) { toast('Scegli un giorno da domani in poi'); return; } sh.close(v); };
  });
}
// Modifica senza lasciare il ripasso
function quickCardEdit(c) {
  return new Promise(resolve => {
    const isIo = c.type === 'occlusion';
    const sh = openSheet(`
      <h2>Modifica la flashcard</h2>
      ${isIo ? '' : `<label class="field"><span>Fronte</span><textarea class="input card-ta" id="qeFront" rows="3">${esc(c.front)}</textarea></label>`}
      <label class="field"><span>${isIo ? 'Etichetta del riquadro' : 'Retro'}</span><textarea class="input card-ta" id="qeBack" rows="4">${esc(c.back || '')}</textarea></label>
      ${tagFieldHtml('qeTags', tagsOf(c))}
      <div class="modal-actions">
        <a class="btn ghost" href="#/card/${c.id}" data-qe="full">Editor completo</a>
        <button class="btn ghost" type="button" data-qe="no">Annulla</button>
        <button class="btn primary" type="button" data-qe="ok">Salva</button>
      </div>`, { label: 'Modifica la flashcard', onClose: v => resolve(!!v) });
    bindTagField(sh.el, 'qeTags');
    $('[data-qe="full"]', sh.el).onclick = () => { state.cardReturn = location.hash; sh.close(false); };
    $('[data-qe="no"]', sh.el).onclick = () => sh.close(false);
    $('[data-qe="ok"]', sh.el).onclick = async () => {
      const f = $('#qeFront', sh.el);
      if (f && !f.value.trim()) { toast('Il fronte non può essere vuoto'); f.focus(); return; }
      if (f) c.front = f.value.trim();
      c.back = $('#qeBack', sh.el).value.trim();
      c.tags = parseTags($('#qeTags', sh.el).value);
      c.updated = Date.now();
      await saveCard(c);
      toast('Flashcard salvata');
      sh.close(true);
    };
    setTimeout(() => ($('#qeFront', sh.el) || $('#qeBack', sh.el)).focus(), 40);
  });
}
let answering = false;
async function answerCard(grade) {
  if (answering) return;
  const c = cardById(session.current);
  if (!c) return;
  answering = true;
  try {
    const prev = JSON.parse(JSON.stringify(c.srs));
    const wasLearned = c.sectionId ? sectionLearned(c.sectionId) : true;
    c.srs = scheduleCard(c.srs, grade);
    const newLeech = c.srs.lapses >= LEECH && !tagsOf(c).includes(LEECH_TAG);
    if (newLeech) c.tags = [...tagsOf(c), LEECH_TAG];
    await saveCard(c);
    Stats.addReview();
    CardReminder.schedule();
    if (newLeech) toast(`Questa flashcard l’hai sbagliata ${c.srs.lapses} volte: prova a riscriverla più semplice o a spezzarla in due`, '', { label: 'Modifica', fn: () => go(`#/card/${c.id}`) });
    session.undo.push({ id: c.id, prev, inQueue: session.queue.includes(c.id) });
    if (session.undo.length > 30) session.undo.shift();
    session.queue = session.queue.filter(id => id !== c.id);
    session.done += 1;
    if (c.sectionId && !wasLearned && sectionLearned(c.sectionId)) {
      const sec = secById(c.sectionId);
      if (sec && !sec.studyhub && !session.learned.includes(sec.id)) session.learned.push(sec.id);
    }
    session.current = null;
    session.revealed = false;
    if (grade === 'again' && S().askNote) session.notePending = c.id;
  } finally { answering = false; }
  renderStudy();
}
function renderNotePrompt() {
  const c = cardById(session.notePending);
  if (!c) { session.notePending = null; return renderStudy(); }
  setView(`
    <a class="back" href="${scopeBack(session.scope)}">${esc(session.scope === 'all' ? 'Flashcard' : scopeTitle(session.scope))}</a>
    <header class="page-head"><div><h1>Perché l’hai sbagliata?</h1>
      <p class="lede">Una riga basta: la ritroverai dopo la risposta, al prossimo ripasso.</p></div></header>
    <div class="fcard note-card">${c.type === 'occlusion' ? occlusionHtml(c, true) : `<div class="notes">${renderMd(c.front)}</div>`}</div>
    <label class="sr-only" for="noteIn">Nota sull’errore</label>
    <input class="input note-in" id="noteIn" value="${esc(c.note || '')}" placeholder="Es. confondo beta1 e beta2" autocomplete="off">
    <div class="row-actions">
      <button class="btn primary" data-act="note-save">Salva la nota</button>
      <button class="btn ghost" data-act="note-skip">Salta</button>
    </div>
    <p class="hint">Puoi disattivare questa domanda in Impostazioni.</p>
  `);
  const input = $('#noteIn');
  const finish = async save => {
    session.notePending = null;
    if (save) {
      const v = input.value.trim();
      if (v !== (c.note || '')) { c.note = v; await saveCard(c); }
    }
    renderStudy();
  };
  on('[data-act="note-save"]', 'click', () => finish(true));
  on('[data-act="note-skip"]', 'click', () => finish(false));
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); finish(true); }
    else if (e.key === 'Escape') { e.preventDefault(); finish(false); }
  });
  setTimeout(() => input.focus({ preventScroll: true }), 50);
}

async function undoAnswer() {
  if (session.notePending) session.notePending = null;
  const last = session.undo.pop();
  if (!last) return;
  const c = cardById(last.id);
  if (!c) return;
  c.srs = last.prev;
  await saveCard(c);
  if (last.inQueue && !session.queue.includes(c.id)) session.queue.unshift(c.id);
  if (c.sectionId && !sectionLearned(c.sectionId)) session.learned = session.learned.filter(id => id !== c.sectionId);
  session.done = Math.max(0, session.done - 1);
  session.current = c.id;
  session.revealed = false;
  renderStudy();
}

function renderStudyDone() {
  resetCleanups();
  const sc = session.scope;
  const now = Date.now();
  const later = scopeCards(sc).filter(c => (c.srs.state === 'learning' || c.srs.state === 'relearning')).sort((a, b) => a.srs.due - b.srs.due);
  const learned = session.learned.map(secById).filter(s => s && !s.studyhub);
  const nextMin = later.length ? Math.max(1, Math.round((later[0].srs.due - now) / 60000)) : 0;
  const newWaiting = session.mode === 'ripassa' ? cardCounts(scopeCards(sc)).n : 0;
  const ret = session.ret || '';
  const otherDue = session.mode === 'tornate' ? scopeCards(sc).filter(c => c.srs.state === 'review' && c.srs.due <= now).length : 0;
  setView(`
    ${ret ? `<a class="back" href="${esc(ret)}" data-ret>Torna a dove eri</a>` : `<a class="back" href="${scopeBack(sc)}">${esc(sc === 'all' ? 'Flashcard' : scopeTitle(sc))}</a>`}
    <header class="page-head">
      <div>
        <h1>Hai finito per ora</h1>
        <p class="lede">${session.done ? `${session.done} ${session.done === 1 ? 'risposta' : 'risposte'} in questa sessione.` : 'Non ci sono flashcard da studiare adesso.'}</p>
      </div>
    </header>
    ${later.length ? `<div class="callout wait-card">
      <p><strong>${later.length === 1 ? 'Una flashcard torna' : `${later.length} flashcard tornano`}</strong> tra <b class="wait-left">${fmtWait(later[0].srs.due - now)}</b>, come hai scelto.</p>
      <p class="hint">Puoi restare qui (ricomincia da sola) oppure leggere altro: quando è il momento compare un promemoria in alto; lo tocchi e la flashcard si apre dove sei.</p>
    </div>` : ''}
    ${learned.map(s => `
      <div class="callout learned" data-sec="${s.id}">
        <p>Hai appreso <strong>${esc(s.title)}</strong>. Vuoi segnarla come studiata in StudyHub? StudyHub pianificherà i ripassi successivi.</p>
        <div class="inline">
          <button class="btn primary sm" data-sh="${s.id}">Segna come studiata</button>
          <button class="btn ghost sm" data-skip="${s.id}">Non ora</button>
        </div>
      </div>`).join('')}
    ${session.mode === 'ripassa' && newWaiting ? `<p>Hai ripassato tutto. Ci sono ancora ${newWaiting} ${newWaiting === 1 ? 'flashcard nuova' : 'flashcard nuove'} per oggi.</p>` : ''}
    <div class="row-actions">
      ${later.length ? '<button class="btn ghost" data-act="continue">Ripassala adesso</button>' : ''}
      ${session.mode === 'ripassa' && newWaiting ? `<a class="btn" href="#/study/${sc}">Studia anche le nuove</a>` : ''}
      ${otherDue ? `<a class="btn" href="#/study/${sc}/ripassa">Ripassa anche le altre <span class="btn-n">${otherDue}</span></a>` : ''}
      ${ret ? `<a class="btn ${learned.length ? 'ghost' : 'primary'}" href="${esc(ret)}" data-ret>↩ Torna a dove eri</a>` : `<a class="btn ${learned.length ? 'ghost' : 'primary'}" href="${scopeBack(sc)}">Torna indietro</a>`}
    </div>
  `);
  on('[data-sh]', 'click', async e => {
    const btn = e.currentTarget;
    const id = btn.dataset.sh;
    btn.disabled = true;
    const s = secById(id);
    if (s && !(await markStudiedInStudyHub(s))) { btn.disabled = false; return; }
    session.learned = session.learned.filter(x => x !== id);
    btn.closest('.learned')?.remove();
  });
  on('[data-skip]', 'click', e => {
    session.learned = session.learned.filter(id => id !== e.currentTarget.dataset.skip);
    e.currentTarget.closest('.learned').remove();
  });
  on('[data-act="continue"]', 'click', () => {
    // studia in anticipo le carte in apprendimento
    session.current = later[0].id;
    session.revealed = false;
    renderStudy();
  });
  // il conto alla rovescia; quando arriva il momento, la flashcard compare qui
  if (later.length) {
    const t = setInterval(() => {
      const left = later[0].srs.due - Date.now();
      const el = $('.wait-left');
      if (!el) { clearInterval(t); return; }
      if (left <= 0) { clearInterval(t); renderStudy(); return; }
      el.textContent = fmtWait(left);
    }, 1000);
    addCleanup(() => clearInterval(t));
  }
}
// “4 min 20 s”, “35 s”, “1 h 5 min”
function fmtWait(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  if (m < 60) return s % 60 && m < 10 ? `${m} min ${s % 60} s` : `${m + (s % 60 ? 1 : 0)} min`;
  return `${Math.floor(m / 60)} h ${m % 60} min`;
}

/* =====================================================================
   v3.92: promemoria delle flashcard in apprendimento
   Una flashcard rimandata di 1 o 10 minuti torna esattamente a quell’ora.
   Se in quel momento sei altrove nell’app (stai leggendo, sei in un PDF…)
   compare un promemoria in alto: lo tocchi e la flashcard si apre lì, in
   una finestra; rispondi e torni a quello che facevi.
   ===================================================================== */
const CREM_ID = '_crem';
// “oggi alle 18:30”, “domani alle 8:30”, “lunedì 15 alle 9:00”
function remWhen(ts) {
  const d = new Date(ts);
  const day = localDateStr(d), today = todayStr();
  const hm = d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
  if (day === today) return `oggi alle ${hm}`;
  if (day === addDays(today, 1)) return `domani alle ${hm}`;
  return `${d.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' })} alle ${hm}`;
}
const CardReminder = {
  timer: 0, el: null, open: false, dismissedAt: 0, pendingRet: '',
  learningDue() {
    return state.cards.filter(c => !c.suspended && (c.srs.state === 'learning' || c.srs.state === 'relearning') && c.srs.due)
      .sort((a, b) => a.srs.due - b.srs.due);
  },
  // sulla pagina del ripasso ci pensa già lei
  onStudyPage() { return /^#\/study\//.test(location.hash); },
  // v4.73: promemoria rimandati fino a un’ora scelta (vale su tutti i dispositivi)
  snoozedUntil() {
    const r = state.links.find(l => l.id === CREM_ID);
    return r && +r.until > Date.now() ? +r.until : 0;
  },
  async snoozeTo(ts) {
    const r = state.links.find(l => l.id === CREM_ID) || { id: CREM_ID, kind: 'cremsnooze', notebookId: '_crem', created: Date.now() };
    r.until = ts;
    await saveLink(r);
    this.dismissedAt = 0;
    this.hide();
    this.schedule();
  },
  // il tocco principale: la finestra rapida o il ripasso completo (Impostazioni → Studio e flashcard)
  openDefault() { if (S().cremOpen === 'full') this.openFull(); else this.review(); },
  // v4.73: la modalità completa del ripasso, con solo le flashcard tornate; poi “Torna a dove eri”
  openFull() {
    this.hide();
    const here = location.hash || '#/notebooks';
    this.pendingRet = here.startsWith('#/study/') ? '' : here;
    go('#/study/all/tornate');
  },
  // rimanda i promemoria: tra poco, domani mattina, o a un giorno e un’ora scelti
  async snoozeMenu() {
    const now = new Date();
    const at = (dayOff, hm) => { const [h, m] = String(hm).split(':').map(Number); const d = new Date(now); d.setDate(d.getDate() + dayOff); d.setHours(h || 0, m || 0, 0, 0); return d.getTime(); };
    const morning = S().cremMorning || '08:30';
    const opts = [
      { key: 'm10', label: 'Tra 10 minuti', ts: Date.now() + 10 * 60000 },
      { key: 'm30', label: 'Tra 30 minuti', ts: Date.now() + 30 * 60000 },
      { key: 'h1', label: 'Tra un’ora', ts: Date.now() + 60 * 60000 },
      { key: 'h3', label: 'Tra 3 ore', ts: Date.now() + 180 * 60000 }
    ];
    if (now.getHours() < 19) opts.push({ key: 'eve', label: 'Stasera alle 20', ts: at(0, '20:00') });
    opts.push({ key: 'tom', label: `Domani mattina alle ${morning.replace(/^0/, '')}`, ts: at(1, morning) });
    opts.push({ key: 'pick', label: 'Scegli il giorno e l’ora…' });
    const until = this.snoozedUntil();
    if (until) opts.push({ key: 'off', label: `Riattiva adesso (ora sono rimandati a ${remWhen(until)})` });
    const ch = await actionSheet('Rimanda i promemoria delle flashcard', opts.map(o => ({ key: o.key, label: o.label })));
    if (!ch) return false;
    if (ch === 'off') { await this.snoozeTo(0); toast('Promemoria riattivati'); this.check(); return true; }
    let ts = (opts.find(o => o.key === ch) || {}).ts;
    if (ch === 'pick') {
      const def = new Date(at(1, morning));
      const r = await new Promise(res => {
        const sh = openSheet(`
          <h2>Rimanda i promemoria</h2>
          <p class="sheet-sub">Le flashcard restano nel Ripasso: si ferma solo il promemoria in alto, fino a quest’ora.</p>
          <div class="grid2"><label class="field"><span>Giorno</span><input class="input" type="date" id="cremD" value="${localDateStr(def)}" min="${todayStr()}"></label>
          <label class="field"><span>Ora</span><input class="input" type="time" id="cremT" value="${esc(morning)}"></label></div>
          <div class="modal-actions"><button class="btn ghost" type="button" data-cp="no">Annulla</button><button class="btn primary" type="button" data-cp="ok">Rimanda</button></div>`, { label: 'Rimanda i promemoria', onClose: v => res(v) });
        sh.el.addEventListener('click', e => {
          const b = e.target.closest('[data-cp]');
          if (!b) return;
          sh.close(b.dataset.cp === 'ok' ? { d: $('#cremD', sh.el).value, t: $('#cremT', sh.el).value } : null);
        });
      });
      if (!r || !r.d || !r.t) return false;
      ts = new Date(`${r.d}T${r.t}:00`).getTime();
      if (!(ts > Date.now())) { toast('Quell’ora è già passata', 'err'); return false; }
    }
    if (!ts) return false;
    await this.snoozeTo(ts);
    toast(`Promemoria rimandati a ${remWhen(ts)}. Le flashcard restano nel Ripasso.`, '', { label: 'Annulla', fn: async () => { await this.snoozeTo(0); this.check(); } });
    return true;
  },
  init() {
    const el = document.createElement('div');
    el.className = 'card-rem';
    el.hidden = true;
    el.setAttribute('role', 'status');
    el.innerHTML = `<button type="button" class="card-rem-open" data-crem="open"><span class="card-rem-ic" aria-hidden="true">⏰</span><span class="card-rem-t"></span></button><button type="button" class="card-rem-b" data-crem="full" aria-label="Apri il ripasso completo" title="Apri il ripasso completo (poi torni qui)">↗</button><button type="button" class="card-rem-b card-rem-x" data-crem="later" aria-label="Rimanda" title="Rimanda: tra poco, domani o a un’ora che scegli">🕒</button>`;
    document.body.append(el);
    this.el = el;
    el.addEventListener('click', e => {
      const b = e.target.closest('[data-crem]');
      if (!b) return;
      if (b.dataset.crem === 'open') this.openDefault();
      else if (b.dataset.crem === 'full') this.openFull();
      else this.snoozeMenu();
    });
    window.addEventListener('hashchange', () => this.check());
    document.addEventListener('visibilitychange', () => { if (!document.hidden) this.check(); });
    window.addEventListener('nb-live', () => this.schedule());
    // “Torna a dove eri” vale una volta sola
    document.addEventListener('click', e => { if (e.target.closest('[data-ret]') && session) session.ret = ''; });
    this.schedule();
  },
  // il prossimo controllo: quando scade la prima flashcard (al massimo tra un minuto)
  schedule() {
    clearTimeout(this.timer);
    const list = this.learningDue();
    const snooze = Math.max(this.dismissedAt ? this.dismissedAt + 120000 - Date.now() : 0, this.snoozedUntil() ? this.snoozedUntil() - Date.now() : 0);
    const next = list.length ? Math.max(list[0].srs.due - Date.now(), snooze, 0) : 60000;
    this.timer = setTimeout(() => this.check(), Math.min(60000, next + 200));
  },
  check() {
    const now = Date.now();
    try { updateBadge(); } catch { /* niente */ }
    const due = this.learningDue().filter(c => c.srs.due <= now);
    const snoozed = (this.dismissedAt && now - this.dismissedAt < 120000) || !!this.snoozedUntil();
    // durante una sessione a fuoco i promemoria aspettano la pausa
    if (!due.length || this.onStudyPage() || this.open || snoozed || $('#modalRoot').children.length || (typeof Focus !== 'undefined' && Focus.quiet())) this.hide();
    else this.show(due);
    this.schedule();
  },
  show(due) {
    if (!this.el) return;
    $('.card-rem-t', this.el).textContent = due.length === 1 ? 'Una flashcard da ripassare' : `${due.length} flashcard da ripassare`;
    const was = this.el.hidden;
    this.el.hidden = false;
    if (was) { this.el.classList.remove('pop'); void this.el.offsetWidth; this.el.classList.add('pop'); try { navigator.vibrate?.(60); } catch { /* niente */ } }
  },
  hide() { if (this.el) this.el.hidden = true; },
  // la flashcard si apre dove sei, senza cambiare pagina
  review() {
    this.hide();
    const now = Date.now();
    const due = this.learningDue().filter(c => c.srs.due <= now);
    if (!due.length) { this.schedule(); return; }
    let card = due[0];
    let revealed = false;
    let done = 0;
    this.open = true;
    const sh = openSheet('<div class="crem-sheet"></div>', { label: 'Flashcard', onClose: () => { this.open = false; this.dismissedAt = 0; this.check(); } });
    const box = $('.crem-sheet', sh.el);
    const draw = () => {
      const t = Date.now();
      const sec = card.sectionId ? secById(card.sectionId) : null;
      const left = this.learningDue().filter(c => c.srs.due <= t && c.id !== card.id).length;
      box.innerHTML = `
        <p class="crem-head"><span>${esc(scopeTitle(card.notebookId))}${sec ? ` › ${esc(sec.title)}` : ''}</span>${left ? `<span class="crem-n">ancora ${left}</span>` : ''}</p>
        <article class="fcard study ${card.type === 'occlusion' ? 'is-io' : ''}">${cardFaceHtml(card, revealed)}</article>
        ${revealed ? `<div class="grade-btns">${CARD_GRADES.map((g, i) => `<button class="gbtn g-${g.key}" data-cg="${g.key}" aria-keyshortcuts="${i + 1}"><span>${g.label}</span><small>${fmtCardNext(scheduleCard(card.srs, g.key, t, true), t)}</small></button>`).join('')}</div>`
          : '<button class="btn primary block big" type="button" data-cg="reveal" aria-keyshortcuts="Space">Mostra la risposta</button>'}
        <div class="modal-actions"><button class="btn ghost" type="button" data-cg="later" title="Tra poco, domani o a un’ora che scegli">🕒 Rimanda</button><button class="btn ghost" type="button" data-cg="full" title="Il ripasso con tutti gli strumenti; poi torni qui">↗ Ripasso completo</button><button class="btn ghost" type="button" data-cg="close">Chiudi</button></div>`;
    };
    const answer = async g => {
      const prev = JSON.parse(JSON.stringify(card.srs));
      card.srs = scheduleCard(card.srs, g);
      await saveCard(card);
      Stats.addReview();
      done++;
      // se il ripasso è aperto con questa flashcard, non la ripropone
      if (session && session.current === card.id) { session.current = null; session.revealed = false; }
      if (session) session.undo.push({ id: card.id, prev, inQueue: false });
      updateBadge();
      const nextDue = this.learningDue().filter(c => c.srs.due <= Date.now());
      if (nextDue.length) { card = nextDue[0]; revealed = false; draw(); return; }
      sh.close(true);
      const later = this.learningDue();
      toast(`${done === 1 ? 'Fatto' : `Fatte ${done}`}${later.length ? `: la prossima torna tra ${fmtWait(later[0].srs.due - Date.now())}` : ''}`);
    };
    box.addEventListener('click', e => {
      const b = e.target.closest('[data-cg]');
      if (!b) return;
      if (b.dataset.cg === 'close') { sh.close(false); this.dismissedAt = Date.now(); return; }
      if (b.dataset.cg === 'full') { sh.close(false); this.openFull(); return; }
      if (b.dataset.cg === 'later') { sh.close(false); setTimeout(() => this.snoozeMenu(), 60); return; }
      if (b.dataset.cg === 'reveal') { revealed = true; draw(); return; }
      answer(b.dataset.cg);
    });
    const onKey = e => {
      if (!box.isConnected) { document.removeEventListener('keydown', onKey, true); return; }
      if (isTyping()) return;
      if (!revealed && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); e.stopPropagation(); revealed = true; draw(); return; }
      const i = ['1', '2', '3', '4'].indexOf(e.key);
      if (revealed && i >= 0) { e.preventDefault(); e.stopPropagation(); answer(CARD_GRADES[i].key); }
    };
    document.addEventListener('keydown', onKey, true);
    draw();
  }
};

/* Eliminazione con traccia per la sincronizzazione */
async function removeRecords(list) {
  if (!list.length) return;
  const now = Date.now();
  const tombs = list.map(({ store, rec }) => ({
    id: `${store}:${rec.id}`, store, recId: rec.id,
    notebookId: store === 'notebooks' ? rec.id : rec.notebookId, updated: now
  }));
  await DB.removeMany(list.map(({ store, rec }) => [store, rec.id]));
  await DB.bulkPut('deleted', tombs);
  list.forEach(({ store, rec }) => { state[store] = state[store].filter(x => x.id !== rec.id); });
  updateBadge();
  scheduleSync();
}

/* ---------- Calendario ---------- */
let calMonth = '';
let calDay = '';
let calHistFlt = 'all'; // 'all' | 'real' | 'plan' | 'lite' | 'postpone'
let calHistNb = '';
function dueIndex() {
  const today = todayStr();
  const map = {};
  const slot = d => (map[d] || (map[d] = { secs: [], roSecs: [], cards: 0, cardNb: {} }));
  for (const s of liveSecs()) {
    if (s.studyhub) continue;
    if (s.srs?.due) {
      slot(s.srs.due < today ? today : s.srs.due).secs.push(s);
    } else {
      const ro = FirstRead.get(s);
      if (ro) slot(ro.studyOn < today ? today : ro.studyOn).roSecs.push(s);
    }
  }
  for (const c of state.cards) {
    if (c.suspended || !c.srs || c.srs.state === 'new' || !c.srs.due) continue;
    let d = localDateStr(new Date(c.srs.due));
    if (d < today) d = today;
    const x = slot(d);
    x.cards++;
    x.cardNb[c.notebookId] = (x.cardNb[c.notebookId] || 0) + 1;
  }
  return map;
}
function weakSections() {
  return liveSecs()
    .map(s => {
      const h = (s.srs?.history || []).slice(-6);
      const again = h.filter(x => x.q < 3).length;
      const hard = h.filter(x => x.q === 3).length;
      return { s, again, hard, score: again * 2 + hard };
    })
    .filter(x => x.score >= 2)
    .sort((a, b) => b.score - a.score || a.s.title.localeCompare(b.s.title))
    .slice(0, 8);
}
function weakCards() {
  return state.cards
    .filter(c => !c.suspended && c.srs && !isLeech(c) && (c.srs.lapses >= 2 || (c.srs.state === 'review' && c.srs.ease < 2)))
    .sort((a, b) => (b.srs.lapses || 0) - (a.srs.lapses || 0) || a.srs.ease - b.srs.ease)
    .slice(0, 10);
}
function viewCalendar() {
  const today = todayStr();
  if (!calMonth) calMonth = today.slice(0, 7);
  if (!calDay) calDay = today;
  const [y, m] = calMonth.split('-').map(Number);
  const first = new Date(y, m - 1, 1);
  const pad = (first.getDay() + 6) % 7;
  const days = new Date(y, m, 0).getDate();
  const idx = dueIndex();
  const logByDay = StudyLog.byDay(liveSecs());
  const st = statsMerged().d;
  const monthName = first.toLocaleDateString('it-IT', { month: 'long', year: 'numeric' });
  const cells = [];
  for (let i = 0; i < pad; i++) cells.push('<span class="cal-cell pad" aria-hidden="true"></span>');
  for (let d = 1; d <= days; d++) {
    const ds = `${calMonth}-${String(d).padStart(2, '0')}`;
    const x = idx[ds];
    const n = x ? x.secs.length + (x.roSecs?.length || 0) + x.cards : 0;
    const past = ds < today;
    const secs = st[ds]?.t || 0;
    const evs = logByDay.get(ds) || [];
    const hasReal = evs.some(it => StudyLog.isRealEvent(it.ev) || it.ev.kind === 'plan');
    const hasPost = evs.some(it => StudyLog.isPostponeEvent(it.ev) || StudyLog.isLiteEvent(it.ev));
    cells.push(`
      <button type="button" class="cal-cell ${ds === today ? 'is-today' : ''} ${ds === calDay ? 'sel' : ''} ${past ? 'past' : ''}" data-day="${ds}"
        aria-label="${d} ${monthName}${!past && n ? `, ${n} da ripassare` : ''}${past && secs ? `, ${fmtMin(secs)} di studio` : ''}${evs.length ? `, ${evs.length} attività di studio` : ''}" ${ds === calDay ? 'aria-pressed="true"' : ''}>
        <span class="cal-n">${d}</span>
        ${!past && n ? `<span class="cal-due" style="--load:${Math.min(1, 0.25 + n / 50).toFixed(2)}">${n}</span>` : ''}
        ${past && secs >= 60 ? `<span class="cal-min">${Math.round(secs / 60)}′</span>` : ''}
        ${evs.length ? `<span class="cal-ev-dots" aria-hidden="true">${hasReal ? '<i class="is-real"></i>' : ''}${hasPost ? '<i class="is-lite"></i>' : ''}</span>` : ''}
      </button>`);
  }
  const calLogRow = ({ sec: s, ev }) => {
    const f = StudyLog.formatEvent(ev);
    const t = StudyLog.fmtTime(ev.at);
    const nbName = nbById(s.notebookId)?.name || '';
    return `<li class="cal-log-it t-${f.tone}">
      <a class="row" href="#/sec/${s.id}/${openMode(s)}">
        <span class="sl-ic sm" aria-hidden="true">${f.icon}</span>
        <span class="row-main">
          <span class="row-title">${esc(s.title)}</span>
          <span class="row-sub">${esc([nbName, f.label, f.detail, t].filter(Boolean).join(' · '))}</span>
        </span>
      </a>
      <button type="button" class="btn sm ghost cal-log-hbtn" data-cal-sh="${s.id}" title="Apri la cronologia completa di questa sezione" aria-label="Cronologia di ${esc(s.title)}">📊</button>
    </li>`;
  };
  // giorno scelto
  const x = idx[calDay];
  const dayEvs = logByDay.get(calDay) || [];
  const dayLabel = new Date(calDay + 'T12:00').toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' });
  let dayHtml;
  if (calDay < today) {
    const s = st[calDay];
    const timeLine = s && (s.t || s.r)
      ? `<p class="cal-day-sum">${s.t ? `Hai studiato <b>${fmtMin(s.t)}</b>` : 'Hai studiato'}${s.r ? ` e dato <b>${s.r}</b> ${s.r === 1 ? 'valutazione' : 'valutazioni'}` : ''}.</p>`
      : '';
    dayHtml = `
      ${timeLine}
      ${dayEvs.length ? `<ul class="list cal-log-list">${dayEvs.map(calLogRow).join('')}</ul>`
        : (!timeLine ? '<p class="hint">Nessuna attività registrata in questo giorno.</p>' : '<p class="hint">Nessun evento di sezione registrato in questo giorno (le sessioni dettagliate compaiono da qui in avanti e dai ripassi salvati).</p>')}`;
  } else {
    const nbRows = x ? Object.entries(x.cardNb).map(([id, k]) => `
      <li><a class="row" href="${calDay === today ? `#/study/${id}` : `#/deck/${id}`}">
        <span class="row-main"><span class="row-title">${esc(nbById(id)?.name || 'Notebook')}</span><span class="row-sub">${k} flashcard</span></span>
        ${calDay === today ? '<span class="pill due">Studia</span>' : ''}</a></li>`).join('') : '';
    const roList = x && x.roSecs && x.roSecs.length ? x.roSecs : [];
    const roPart = roList.length
      ? `<h3 class="sub3">📖 Proposte di studio (solo lette)</h3><ul class="list ro-list">${roList.map(s => {
          const r = FirstRead.get(s);
          const readWhen = r ? StudyLog.fmtDate(r.on).toLowerCase() : '';
          const nbPath = [nbById(s.notebookId)?.name, groupPathText(s)].filter(Boolean).join(' › ');
          return `<li class="ro-row">
            <a class="row" href="#/sec/${s.id}/read">
              <span class="row-main">
                <span class="row-title">📖 ${esc(s.title)}</span>
                <span class="row-sub">${esc([nbPath, `solo letta ${readWhen}`].filter(Boolean).join(' · '))}</span>
              </span>
            </a>
            <span class="ro-row-acts">
              ${calDay === today ? `<button type="button" class="btn sm primary" data-cal-ro="${s.id}">▶ Studia</button>` : '<span class="pill ro-wait">Da studiare</span>'}
            </span>
          </li>`;
        }).join('')}</ul>`
      : '';
    const duePart = x && (x.secs.length || roList.length || nbRows)
      ? `${roPart}${x.secs.length ? `${roList.length ? '<h3 class="sub3">Ripassi in programma</h3>' : ''}<ul class="list">${x.secs.sort(sortDue).map(s => sectionRow(s, { showNb: true, review: calDay === today })).join('')}</ul>` : ''}${nbRows ? `<ul class="list cal-cards">${nbRows}</ul>` : ''}`
      : '<p class="hint">Niente in programma.</p>';
    const doneTodayPart = calDay === today && dayEvs.length
      ? `<h3 class="sub3">Attività registrate oggi (${dayEvs.length})</h3><ul class="list cal-log-list">${dayEvs.map(calLogRow).join('')}</ul>`
      : '';
    dayHtml = `${duePart}${doneTodayPart}`;
  }

  // Cronologia dello studio degli ultimi 30 giorni (filtrabile per tipo e materia)
  const studyNbs = state.notebooks.filter(n => !n.kind).sort((a, b) => a.name.localeCompare(b.name, 'it'));
  if (calHistNb && !studyNbs.some(n => n.id === calHistNb)) calHistNb = '';
  const since30 = addDays(today, -30);
  const recentLogDays = [...logByDay.entries()]
    .filter(([ds]) => ds >= since30 && ds <= today)
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([ds, arr]) => {
      const items = arr.filter(({ sec: s, ev }) => {
        if (calHistNb && s.notebookId !== calHistNb) return false;
        if (calHistFlt === 'all') return true;
        return StudyLog.formatEvent(ev).cat === calHistFlt;
      });
      return { ds, items };
    })
    .filter(g => g.items.length);
  const recentTotal = recentLogDays.reduce((a, g) => a + g.items.length, 0);
  // ultimi 14 giorni
  const bars = [];
  let maxT = 60;
  for (let i = 13; i >= 0; i--) { const d = addDays(today, -i); maxT = Math.max(maxT, st[d]?.t || 0); bars.push(d); }
  const sumDays = n => { let t = 0; for (let i = 0; i < n; i++) t += st[addDays(today, -i)]?.t || 0; return t; };
  let streak = 0;
  for (let i = dayCounts(st[today]) ? 0 : 1; i < 400; i++) {
    if (dayCounts(st[addDays(today, -i)])) streak++; else break;
  }
  const perNb = {};
  for (let i = 0; i < 30; i++) Object.entries(st[addDays(today, -i)]?.nb || {}).forEach(([id, t]) => { perNb[id] = (perNb[id] || 0) + t; });
  const nbList = Object.entries(perNb).filter(([id]) => nbById(id)).sort((a, b) => b[1] - a[1]);
  const nbMax = nbList.length ? nbList[0][1] : 1;
  const ws = weakSections();
  const wc = weakCards();
  const leeches = state.cards.filter(c => !c.suspended && isLeech(c)).sort((a, b) => (b.srs?.lapses || 0) - (a.srs?.lapses || 0));
  const czAll = liveSecs().flatMap(s => czWeakOf(s).map(w => ({ s, w }))).sort((a, b) => b.w.bad - a.w.bad);
  const exams = (statsMerged().exams || []).slice(-5).reverse();

  setView(`
    <header class="page-head"><div><h1>Calendario</h1>
      <p class="lede">Ripassi in programma e tempo di studio. Le sezioni affidate a StudyHub le pianifica StudyHub.</p></div></header>
    <section class="cal" aria-label="Calendario dei ripassi">
      <div class="cal-head">
        <button class="btn sm ghost" data-cal="-1" aria-label="Mese precedente">‹</button>
        <h2 class="cal-title">${esc(monthName)}</h2>
        <button class="btn sm ghost" data-cal="1" aria-label="Mese successivo">›</button>
        ${calMonth !== today.slice(0, 7) ? '<button class="btn sm" data-cal="0">Oggi</button>' : ''}
      </div>
      <div class="cal-grid">
        ${['L', 'M', 'M', 'G', 'V', 'S', 'D'].map(d => `<span class="cal-dow" aria-hidden="true">${d}</span>`).join('')}
        ${cells.join('')}
      </div>
    </section>
    <h2 class="sub cal-day-title">${esc(dayLabel.charAt(0).toUpperCase() + dayLabel.slice(1))}</h2>
    ${dayHtml}

    ${forecastHtml(idx)}

    <section class="cal-hist" aria-label="Cronologia dello studio">
      <div class="cal-hist-head">
        <h2 class="sub">📚 Cronologia dello studio <span class="muted-inline">(ultimi 30 giorni)</span></h2>
        ${studyNbs.length > 1 ? `<select class="input cal-hist-nb" id="calHistNb" aria-label="Filtra cronologia per materia"><option value="">Tutte le materie</option>${studyNbs.map(n => `<option value="${n.id}" ${calHistNb === n.id ? 'selected' : ''}>${esc(n.name)}</option>`).join('')}</select>` : ''}
      </div>
      <div class="sl-chips" role="group" aria-label="Filtra tipo di evento">
        ${[['all', 'Tutti'], ['real', '✓ Ripassi veri'], ['plan', '✨ Primo studio'], ['lite', '🌧 Leggeri'], ['postpone', '🕒 Rinvii']].map(([k, l]) => `<button type="button" class="sf-chip${calHistFlt === k ? ' on' : ''}" data-ch-flt="${k}">${l}</button>`).join('')}
      </div>
      ${recentTotal ? recentLogDays.slice(0, 14).map(g => `
        <div class="cal-hist-day">
          <div class="cal-hist-dh">
            <button type="button" class="link-btn cal-hist-d" data-day="${esc(g.ds)}">${esc(StudyLog.fmtDate(g.ds))}</button>
            <span class="muted-inline">${g.items.length} ${g.items.length === 1 ? 'evento' : 'eventi'}</span>
          </div>
          <ul class="list cal-log-list">${g.items.slice(0, 15).map(calLogRow).join('')}</ul>
        </div>`).join('')
        : '<p class="hint">Nessun evento di studio trovato negli ultimi 30 giorni con questi filtri.</p>'}
    </section>

    <h2 class="sub">Tempo di studio</h2>
    <div class="stat-row">
      <div class="stat"><b>${fmtMin(st[today]?.t)}</b><span>oggi</span></div>
      <div class="stat"><b>${fmtMin(sumDays(7))}</b><span>ultimi 7 giorni</span></div>
      <div class="stat"><b>${fmtMin(sumDays(30))}</b><span>ultimi 30 giorni</span></div>
      <div class="stat"><b>${streak}</b><span>${streak === 1 ? 'giorno di fila' : 'giorni di fila'}</span></div>
    </div>
    <div class="bars" role="img" aria-label="Minuti di studio negli ultimi 14 giorni">
      ${bars.map(d => { const t = st[d]?.t || 0; return `<span class="bar ${d === today ? 'is-today' : ''} ${st[d]?.g ? 'gentle' : ''}" style="--v:${(t / maxT).toFixed(3)}" title="${esc(d)}: ${fmtMin(t)}${st[d]?.g ? ' · giornata no' : ''}"><i></i><small>${new Date(d + 'T12:00').toLocaleDateString('it-IT', { weekday: 'narrow' })}</small></span>`; }).join('')}
    </div>
    ${nbList.length ? `
      <ul class="nb-time">${nbList.map(([id, t]) => `
        <li><span class="nb-time-name">${esc(nbById(id).name)}</span><span class="nb-time-bar" style="--v:${(t / nbMax).toFixed(3)}"><i></i></span><span class="nb-time-v">${fmtMin(t)}</span></li>`).join('')}
      </ul>` : ''}
    <p class="hint">Il tempo si conta mentre studi sezioni, flashcard e PDF, e si somma tra i tuoi dispositivi sincronizzati.</p>

    <h2 class="sub">Punti deboli</h2>
    ${ws.length || wc.length ? `
      ${ws.length ? `<ul class="list">${ws.map(({ s, again, hard }) => `
        <li><a class="row" href="#/sec/${s.id}">
          <span class="row-main"><span class="row-title">${esc(s.title)}</span>
          <span class="row-sub">${esc(nbById(s.notebookId)?.name || '')}: ${again ? `${again} volte “Di nuovo”` : ''}${again && hard ? ', ' : ''}${hard ? `${hard} volte “Difficile”` : ''} negli ultimi ripassi</span></span>
        </a></li>`).join('')}</ul>` : ''}
      ${wc.length ? `<h3 class="sub3">Flashcard sbagliate più spesso</h3><ul class="list">${wc.map(cardRow).join('')}</ul>` : ''}` : ''}
    ${leeches.length ? `<h3 class="sub3">Flashcard sanguisuga (sbagliate ${LEECH} volte o più)</h3>
      <p class="hint">Ti fanno perdere tempo a ogni ripasso. Riscrivile più semplici, spezzale in due, aggiungi un’immagine o una nota sull’errore; se non servono più, sospendile. Hanno il tag <a href="#/tag/${LEECH_TAG}">#${LEECH_TAG}</a>.</p>
      <ul class="list">${leeches.slice(0, 20).map(cardRow).join('')}</ul>` : ''}
    ${czAll.length ? `<h3 class="sub3">Parti rimaste in rosso o arancio nel Cloze</h3><ul class="czw-list" id="czwAll">${czAll.slice(0, 20).map(({ s, w }) => czWeakItemHtml(s, w, { showSec: true })).join('')}</ul>` : ''}
    ${!ws.length && !wc.length && !czAll.length && !leeches.length ? '<p class="hint">Ancora nessuno: compariranno le sezioni, le flashcard e le parti del Cloze che sbagli più spesso.</p>' : ''}
    ${exams.length ? `<h2 class="sub">Simulazioni d’esame</h2><ul class="list">${exams.map(x => `<li class="row"><span class="row-main"><span class="row-title">${esc(x.name)}: ${x.score}%</span><span class="row-sub">${esc(new Date(x.d + 'T12:00').toLocaleDateString('it-IT', { day: 'numeric', month: 'long' }))}, ${x.n} domande</span></span></li>`).join('')}</ul>` : ''}
  `);
  on('[data-cal]', 'click', e => {
    const v = +e.currentTarget.dataset.cal;
    if (!v) { calMonth = today.slice(0, 7); calDay = today; }
    else { const d = new Date(y, m - 1 + v, 1); calMonth = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; }
    viewCalendar();
  });
  on('[data-fc]', 'click', e => {
    calDay = e.currentTarget.dataset.fc;
    calMonth = calDay.slice(0, 7);
    viewCalendar();
    $('.cal-day-title')?.scrollIntoView({ block: 'start' });
  });
  const czBox = $('#czwAll');
  if (czBox) bindCzWeak(czBox);
  on('[data-day]', 'click', e => { const d = e.currentTarget.dataset.day; calDay = d; calMonth = d.slice(0, 7); viewCalendar(); $('.cal-day-title')?.scrollIntoView({ block: 'nearest' }); });
  on('[data-cal-sh]', 'click', e => { const s = secById(e.currentTarget.dataset.calSh); if (s) StudyLog.sheet(s); });
  on('[data-cal-ro]', 'click', e => { const sid = e.currentTarget.dataset.calRo; state.autoFirstPass = sid; go(`#/sec/${sid}/read`); });
  on('[data-ch-flt]', 'click', e => { calHistFlt = e.currentTarget.dataset.chFlt; const yy = pageScrollY(); viewCalendar(); pageScrollTo(yy); });
  $('#calHistNb')?.addEventListener('change', e => { calHistNb = e.target.value; const yy = pageScrollY(); viewCalendar(); pageScrollTo(yy); });
  on('[data-review]', 'click', () => { state.fromReview = true; });
}

/* ---------- Simulazione d’esame ---------- */
let examRun = null;
let examTimer = null;
let examStepOff = null;
function examScope(nbId, gid) {
  const nb = nbById(nbId);
  if (!nb) return null;
  const g = gid ? groupsOf(nb).find(x => x.id === gid) : null;
  const ids = g ? groupTreeIds(nb, g) : null;
  const secs = secsOf(nb.id).filter(s => !ids || ids.has(s.groupId));
  return { nb, g, secs, key: `${nb.id}/${g ? g.id : ''}`, name: g ? `${nb.name} › ${g.name}` : nb.name };
}
function examPool(sc, types) {
  const bySec = new Map();
  const add = (sid, it) => { if (!bySec.has(sid)) bySec.set(sid, []); bySec.get(sid).push(it); };
  const secIds = new Set(sc.secs.map(s => s.id));
  for (const s of sc.secs) {
    if (types.q) (s.questions || []).forEach(q => { if (q.q) add(s.id, { t: 'q', sid: s.id, q: q.q, a: q.a || '' }); });
    if (types.c) clozeCardsFromMd(s.md).forEach(c => add(s.id, { t: 'c', sid: s.id, q: c.front, a: c.back }));
  }
  if (types.f) state.cards.filter(c => !c.suspended && secIds.has(c.sectionId)).forEach(c => add(c.sectionId, { t: 'f', sid: c.sectionId, cid: c.id }));
  return bySec;
}
// pesca a turno da ogni sezione, così l’esame copre tutto il programma
function examSample(bySec, n) {
  const lists = shuffleArr([...bySec.values()].map(shuffleArr));
  const out = [];
  while (out.length < n && lists.some(l => l.length)) lists.forEach(l => { if (l.length && out.length < n) out.push(l.pop()); });
  return shuffleArr(out);
}
const fmtClock = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
function viewExam(nbId, gid) {
  const sc = examScope(nbId, gid);
  if (!sc) return notFound('Questo notebook');
  if (examRun && examRun.key === sc.key) return examRun.done ? examResults(sc) : examStep(sc);
  const st = S();
  const types = st.examTypes || { q: true, c: true, f: true };
  const pool = examPool(sc, { q: true, c: true, f: true });
  const counts = { q: 0, c: 0, f: 0 };
  pool.forEach(l => l.forEach(it => { counts[it.t]++; }));
  const past = (statsMerged().exams || []).filter(x => x.key === sc.key).slice(-5).reverse();
  setView(`
    <a class="back" href="#/nb/${sc.nb.id}">${esc(sc.nb.name)}</a>
    <header class="page-head"><div><h1>Simulazione d’esame</h1>
      <p class="lede">${esc(sc.name)}: ${sc.secs.length} ${sc.secs.length === 1 ? 'sezione' : 'sezioni'}. Domande pescate a caso da tutto il programma, senza toccare i ripassi programmati.</p></div></header>
    ${counts.q + counts.c + counts.f ? `
    <section class="block exam-setup">
      <div class="field"><span class="lbl">Cosa includere</span>
        <label class="check"><input type="checkbox" id="exQ" ${types.q ? 'checked' : ''} ${counts.q ? '' : 'disabled'}><span>Domande per il richiamo (${counts.q})</span></label>
        <label class="check"><input type="checkbox" id="exC" ${types.c ? 'checked' : ''} ${counts.c ? '' : 'disabled'}><span>Frasi con cloze (${counts.c})</span></label>
        <label class="check"><input type="checkbox" id="exF" ${types.f ? 'checked' : ''} ${counts.f ? '' : 'disabled'}><span>Flashcard (${counts.f})</span></label>
      </div>
      <div class="grid2">
        <label class="field"><span>Quante domande</span><select class="input" id="exN">${[10, 20, 30, 50].map(n => `<option value="${n}" ${n === (st.examN || 20) ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
        <label class="field"><span>Tempo</span><select class="input" id="exT">${[[0, 'Senza limite'], [10, '10 minuti'], [20, '20 minuti'], [30, '30 minuti'], [60, '1 ora']].map(([v, l]) => `<option value="${v}" ${v === (st.examT ?? 0) ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      </div>
      <button class="btn primary big" data-act="ex-start">Inizia la simulazione</button>
    </section>` : '<div class="empty"><p>Qui non ci sono ancora domande, cloze o flashcard da cui pescare.</p></div>'}
    ${past.length ? `<h2 class="sub">Ultime simulazioni</h2><ul class="list">${past.map(x => `<li class="row"><span class="row-main"><span class="row-title">${x.score}%</span><span class="row-sub">${esc(new Date(x.d + 'T12:00').toLocaleDateString('it-IT', { day: 'numeric', month: 'long' }))}, ${x.n} domande</span></span></li>`).join('')}</ul>` : ''}`);
  on('[data-act="ex-start"]', 'click', () => {
    const t = { q: $('#exQ').checked, c: $('#exC').checked, f: $('#exF').checked };
    if (!t.q && !t.c && !t.f) { toast('Scegli almeno un tipo di domanda'); return; }
    const n = +$('#exN').value;
    const mins = +$('#exT').value;
    Object.assign(S(), { examTypes: t, examN: n, examT: mins });
    Settings.save();
    const items = examSample(examPool(sc, t), n);
    if (!items.length) { toast('Nessuna domanda con queste scelte'); return; }
    examRun = { key: sc.key, items, i: 0, res: [], revealed: false, start: Date.now(), limit: mins * 60000, done: false };
    examStep(sc);
  });
}
function examStep(sc) {
  if (examStepOff) examStepOff();
  const run = examRun;
  if (run.i >= run.items.length) return examFinish(sc);
  const it = run.items[run.i];
  const card = it.t === 'f' ? state.cards.find(c => c.id === it.cid) : null;
  if (it.t === 'f' && !card) { run.i++; return examStep(sc); }
  const s = secById(it.sid);
  const label = { q: 'Domanda', c: 'Completa', f: 'Flashcard' }[it.t];
  setView(`
    <div class="exam-head">
      <a class="back" href="#/nb/${sc.nb.id}">${esc(sc.name)}</a>
      <span class="exam-pos">${run.i + 1} di ${run.items.length}</span>
      ${run.limit ? `<span class="exam-clock" id="exClock">${fmtClock(run.limit - (Date.now() - run.start))}</span>` : ''}
    </div>
    <div class="exam-bar"><i style="width:${(run.i / run.items.length * 100).toFixed(1)}%"></i></div>
    <article class="qcard exam-card">
      <p class="qnum">${label}</p>
      ${card ? `<div class="fcard-in">${cardFaceHtml(card, run.revealed)}</div>` : `<div class="q notes">${renderMd(it.q)}</div>`}
      ${!card && SpeechRec && !run.revealed ? `<div class="q-voice"><button class="btn sm mic-sm" type="button" data-act="qmic" aria-pressed="false">${MIC_SVG}<span>Rispondi a voce</span></button></div><p class="my-answer" hidden></p>` : ''}
      ${run.revealed && !card ? `<div class="a"><article class="notes">${renderMd(it.a || '_Nessuna risposta salvata._')}</article></div>` : ''}
      ${run.revealed && s ? `<p class="source">Da <a href="#/sec/${s.id}/read">${esc(s.title)}</a></p>` : ''}
    </article>
    <div class="exam-acts">
      ${run.revealed ? `
        <button class="btn idk" data-ex="0" data-idk="1">? Non so</button>
        <button class="btn wrong" data-ex="0">Sbagliata</button>
        <button class="btn" data-ex="0.5">In parte</button>
        <button class="btn right" data-ex="1">Giusta</button>` : '<button class="btn primary big" data-act="ex-show">Mostra la risposta</button>'}
    </div>
    <p class="hint exam-hint">Spazio mostra la risposta, 1 Non so, 2 Sbagliata, 3 In parte, 4 Giusta. <button class="link-btn" data-act="ex-stop">Termina ora</button></p>`);
  let dict = null;
  const qm = $('[data-act="qmic"]');
  if (qm) {
    const out = $('.my-answer');
    let said = '';
    dict = createDictation({
      vocab: vocabFrom(`${it.q || ''} ${it.a || ''} ${secById(it.sid || it.sectionId)?.md || ''}`),
      onText: t => { said = `${said} ${t}`.trim(); out.hidden = false; out.textContent = said; },
      onInterim: t => { if (t) { out.hidden = false; out.textContent = `${said} ${t}`.trim(); } },
      onState: v => { qm.setAttribute('aria-pressed', v); $('span', qm).textContent = v ? 'Stop' : 'Rispondi a voce'; }
    });
    qm.addEventListener('click', () => (dict.on ? dict.stop() : dict.start()));
  }
  const show = () => { if (dict) dict.stop(); run.revealed = true; examStep(sc); };
  const grade = (v, idk = false) => { run.res.push({ sid: it.sid, v, idk }); run.i++; run.revealed = false; examStep(sc); };
  on('[data-act="ex-show"]', 'click', show);
  on('[data-ex]', 'click', e => grade(+e.currentTarget.dataset.ex, e.currentTarget.dataset.idk === '1'));
  on('[data-act="ex-stop"]', 'click', async () => {
    const ok = await modal({ title: 'Terminare la simulazione?', text: 'Le domande a cui non hai risposto non contano nel punteggio.', confirm: 'Termina' });
    if (ok) examFinish(sc);
  });
  const onKey = e => {
    if ($('#modalRoot').children.length || isTyping()) return;
    if (!run.revealed && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); show(); }
    else if (run.revealed && ['1', '2', '3', '4'].includes(e.key)) { e.preventDefault(); const idx = +e.key - 1; grade([0, 0, 0.5, 1][idx], idx === 0); }
  };
  document.addEventListener('keydown', onKey);
  clearInterval(examTimer);
  if (run.limit) {
    examTimer = setInterval(() => {
      const left = run.limit - (Date.now() - run.start);
      const c = $('#exClock');
      if (c) { c.textContent = fmtClock(left); c.classList.toggle('low', left < 60000); }
      if (left <= 0) { clearInterval(examTimer); toast('Tempo scaduto'); examFinish(sc); }
    }, 1000);
  }
  examStepOff = () => { document.removeEventListener('keydown', onKey); clearInterval(examTimer); if (dict) dict.stop(); examStepOff = null; };
  addCleanup(() => examStepOff && examStepOff());
  $('[data-act="ex-show"]')?.focus({ preventScroll: true });
}
function examFinish(sc) {
  const run = examRun;
  if (!run || run.done) return examResults(sc);
  run.done = true;
  run.end = Date.now();
  const n = run.res.length;
  const score = n ? Math.round(run.res.reduce((a, r) => a + r.v, 0) / n * 100) : 0;
  run.score = score;
  const st = Stats.load();
  st.exams = [...(st.exams || []), { d: todayStr(), key: sc.key, name: sc.name, n, score }].slice(-60);
  Stats.save();
  pushStatsSoon(2000);
  if (n) Stats.addReview();
  examResults(sc);
}
function examResults(sc) {
  if (examStepOff) examStepOff();
  const run = examRun;
  const per = new Map();
  run.res.forEach(r => { const p = per.get(r.sid) || { ok: 0, n: 0, idk: 0 }; p.ok += r.v; p.n++; if (r.idk) p.idk++; per.set(r.sid, p); });
  const rows = [...per.entries()].map(([sid, p]) => ({ s: secById(sid), pct: Math.round(p.ok / p.n * 100), n: p.n, idk: p.idk })).filter(x => x.s).sort((a, b) => a.pct - b.pct);
  const mins = Math.max(1, Math.round(((run.end || Date.now()) - run.start) / 60000));
  const nOk = run.res.filter(r => r.v === 1).length;
  const nPart = run.res.filter(r => r.v === 0.5).length;
  const nWrong = run.res.filter(r => r.v === 0 && !r.idk).length;
  const nIdk = run.res.filter(r => r.idk).length;
  setView(`
    <a class="back" href="#/nb/${sc.nb.id}">${esc(sc.nb.name)}</a>
    <header class="page-head"><div><h1>Risultato</h1><p class="lede">${esc(sc.name)}: ${run.res.length} di ${run.items.length} domande in ${mins} min.</p></div></header>
    <div class="exam-score ${run.score >= 80 ? 'good' : run.score >= 60 ? 'mid' : 'low'}"><b>${run.score}%</b><span>${run.score >= 80 ? 'Pronta per l’esame su questa parte' : run.score >= 60 ? 'Buona base, qualche punto da rinforzare' : 'Da ripassare prima dell’esame'}</span></div>
    ${run.res.length ? `<div class="dq-stats exam-stats" aria-label="Riepilogo risposte">
      <span class="dq-stat ok">✓ ${nOk} ${nOk === 1 ? 'giusta' : 'giuste'}</span>
      ${nPart ? `<span class="dq-stat mid">~ ${nPart} in parte</span>` : ''}
      <span class="dq-stat ko">✗ ${nWrong} ${nWrong === 1 ? 'sbagliata' : 'sbagliate'}</span>
      <span class="dq-stat idk">? ${nIdk} non so</span>
    </div>` : ''}
    ${rows.length ? `
      <h2 class="sub">Sezione per sezione</h2>
      <ul class="exam-rows">${rows.map(x => `
        <li><label class="check"><input type="checkbox" data-boost="${x.s.id}" ${x.pct < 60 && !x.s.studyhub ? 'checked' : ''} ${x.s.studyhub ? 'disabled' : ''}>
          <span class="exam-row-t"><a href="#/sec/${x.s.id}">${esc(x.s.title)}</a><small>${x.n} ${x.n === 1 ? 'domanda' : 'domande'}${x.idk ? ` · ${x.idk} non so` : ''}${x.s.studyhub ? ', pianificata da StudyHub' : ''}</small></span></label>
          <span class="exam-row-bar ${x.pct >= 80 ? 'good' : x.pct >= 60 ? 'mid' : 'low'}" style="--v:${x.pct / 100}"><i></i></span><b>${x.pct}%</b></li>`).join('')}</ul>
      <button class="btn" data-act="ex-boost">Metti da ripassare oggi le sezioni selezionate</button>` : ''}
    <div class="row-actions exam-end">
      <button class="btn primary" data-act="ex-again">Nuova simulazione</button>
      <a class="btn ghost" href="#/nb/${sc.nb.id}">Torna al notebook</a>
    </div>`);
  on('[data-act="ex-again"]', 'click', () => { examRun = null; viewExam(sc.nb.id, sc.g ? sc.g.id : ''); });
  on('[data-act="ex-boost"]', 'click', async () => {
    const ids = $$('[data-boost]:checked').map(i => i.dataset.boost);
    if (!ids.length) { toast('Seleziona almeno una sezione'); return; }
    let k = 0;
    for (const id of ids) { const s = secById(id); if (s && await boostSection(s)) k++; }
    toast(`${k} ${k === 1 ? 'sezione da ripassare' : 'sezioni da ripassare'} oggi`);
  });
}

/* =====================================================================
   v3.15: ascolto delle sezioni, previsione dei ripassi, sanguisughe
   ===================================================================== */
const LEECH = 6;
const LEECH_TAG = 'sanguisuga';
const isLeech = c => (c.srs && c.srs.lapses >= LEECH) || tagsOf(c).includes(LEECH_TAG);

/* ---------- Previsione dei ripassi (30 giorni) ---------- */
function forecastHtml(idx) {
  const today = todayStr();
  const days = Array.from({ length: 30 }, (_, k) => addDays(today, k));
  const vals = days.map(d => { const x = idx[d]; return x ? x.secs.length + x.cards : 0; });
  const max = Math.max(1, ...vals);
  const total = vals.reduce((a, b) => a + b, 0);
  const peak = vals.indexOf(max);
  const week = vals.slice(0, 7).reduce((a, b) => a + b, 0);
  return `
    <h2 class="sub">Prossimi 30 giorni</h2>
    <p class="hint fc-sum">${total ? `${total} ripassi in programma, ${week} nei prossimi 7 giorni.${max > 1 ? ` Il giorno più carico è ${peak === 0 ? 'oggi' : new Date(days[peak] + 'T12:00').toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' })} con ${max}.` : ''}` : 'Nessun ripasso in programma nei prossimi 30 giorni.'} Tocca una colonna per vedere il giorno.</p>
    <div class="bars fc-bars" role="img" aria-label="Ripassi in programma nei prossimi 30 giorni">
      ${days.map((d, k) => `<button type="button" class="bar fc-bar ${k === 0 ? 'is-today' : ''} ${vals[k] === max && max > 1 ? 'peak' : ''}" data-fc="${d}" style="--v:${(vals[k] / max).toFixed(3)}" title="${esc(d)}: ${vals[k]}" aria-label="${new Date(d + 'T12:00').toLocaleDateString('it-IT', { day: 'numeric', month: 'long' })}: ${vals[k]} ripassi"><i></i><small>${k % 7 === 0 ? new Date(d + 'T12:00').getDate() : ''}</small></button>`).join('')}
    </div>`;
}

/* =====================================================================
   v3.16: modalità esame
   Un esame attivo raccoglie alcuni notebook (e/o un tag), alza il limite
   di flashcard nuove per quei notebook e ha il suo pulsante di studio.
   Si salva con i link, quindi vale su tutti i dispositivi.
   ===================================================================== */
const examRec = () => state.links.find(l => l.kind === 'exam' && l.active);
const examNbIds = ex => new Set((ex && ex.nbIds) || []);
function inExam(x, ex = examRec()) {
  if (!ex) return false;
  if (examNbIds(ex).has(x.notebookId)) return true;
  if (ex.tag) {
    if (tagsOf(x).includes(ex.tag)) return true;
    const s = x.sectionId ? secById(x.sectionId) : null;
    if (s && tagsOf(s).includes(ex.tag)) return true;
  }
  return false;
}
const examDaysLeft = ex => (ex && ex.date ? Math.round((new Date(ex.date + 'T12:00') - new Date(todayStr() + 'T12:00')) / 86400000) : null);
function examBannerHtml(where) {
  const ex = examRec();
  if (!ex) return '';
  const cc = cardCounts(state.cards.filter(c => inExam(c, ex)));
  const nCards = cc.n + cc.l + cc.r;
  const nSecs = liveSecs().filter(s => inExam(s, ex) && isDue(s)).length;
  const left = examDaysLeft(ex);
  return `
    <div class="exam-mode">
      <div class="exam-mode-main">
        <b>Modalità esame: ${esc(ex.name)}</b>
        <span>${left === null ? '' : left > 1 ? `tra ${left} giorni, ` : left === 1 ? 'domani, ' : left === 0 ? 'oggi, ' : 'data passata, '}${nCards} flashcard e ${nSecs} ${nSecs === 1 ? 'sezione' : 'sezioni'} da fare</span>
      </div>
      <div class="exam-mode-acts">
        ${nCards ? '<a class="btn sm primary" href="#/study/exam">Studia l’esame</a>' : ''}
        ${where !== 'review-exam' && nSecs ? '<a class="btn sm" href="#/review/exam">Sezioni dell’esame</a>' : ''}
        <button class="btn sm ghost" type="button" data-act="exam-edit">Modifica</button>
      </div>
    </div>`;
}
function bindExamBanner() {
  on('[data-act="crem-on"]', 'click', async () => { await CardReminder.snoozeTo(0); toast('Promemoria riattivati'); CardReminder.check(); route(); });
  on('[data-act="crem-snz"]', 'click', async () => { if (await CardReminder.snoozeMenu()) route(); });
  on('[data-act="exam-edit"]', 'click', async () => { if (await examModeSheet()) route(); });
  on('[data-act="exam-new"]', 'click', async () => { if (await examModeSheet()) route(); });
}
function examModeSheet() {
  return new Promise(resolve => {
    const ex = examRec();
    const e = ex || {};
    const nbs = [...state.notebooks].sort((a, b) => a.created - b.created);
    const sel = examNbIds(e);
    const sh = openSheet(`
      <h2>${ex ? 'Modalità esame' : 'Attiva la modalità esame'}</h2>
      <p class="sheet-sub">Studi solo le materie dell’esame, con più flashcard nuove al giorno.</p>
      <div class="grid2">
        <label class="field"><span>Esame</span><input class="input" id="exName" value="${esc(e.name || '')}" placeholder="Es. Fisiologia I"></label>
        <label class="field"><span>Data (facoltativa)</span><input class="input" type="date" id="exDate" value="${esc(e.date || '')}"></label>
      </div>
      <div class="field"><span class="lbl">Notebook dell’esame</span>
        ${nbs.map(nb => `<label class="check"><input type="checkbox" value="${nb.id}" ${sel.has(nb.id) ? 'checked' : ''}><span>${esc(nb.name)}</span></label>`).join('') || '<p class="hint">Nessun notebook.</p>'}
      </div>
      <div class="grid2">
        <label class="field"><span>Oppure anche un tag</span><input class="input" id="exTag" value="${esc(e.tag ? `#${e.tag}` : '')}" placeholder="#esame-fisiologia" autocapitalize="off"></label>
        <label class="field"><span>Flashcard nuove al giorno</span><input class="input" type="number" id="exNew" min="0" max="500" inputmode="numeric" value="${e.newPerDay ?? Math.max(50, +S().newPerDay || 20)}"></label>
      </div>
      <div class="modal-actions">
        ${ex ? '<button class="btn ghost danger" type="button" data-ex-act="end">Termina la modalità esame</button>' : ''}
        <button class="btn ghost" type="button" data-ex-act="no">Annulla</button>
        <button class="btn primary" type="button" data-ex-act="ok">${ex ? 'Salva' : 'Attiva'}</button>
      </div>`, { label: 'Modalità esame', onClose: resolve });
    $('[data-ex-act="no"]', sh.el).onclick = () => sh.close(false);
    const end = $('[data-ex-act="end"]', sh.el);
    if (end) end.onclick = async () => { ex.active = false; await saveLink(ex); toast('Modalità esame terminata'); sh.close(true); };
    $('[data-ex-act="ok"]', sh.el).onclick = async () => {
      const name = $('#exName', sh.el).value.trim();
      const nbIds = $$('.check input:checked', sh.el).map(i => i.value);
      const tag = normTag($('#exTag', sh.el).value);
      if (!name) { toast('Scrivi il nome dell’esame'); $('#exName', sh.el).focus(); return; }
      if (!nbIds.length && !tag) { toast('Scegli almeno un notebook o un tag'); return; }
      const rec = ex || { id: '_exam', kind: 'exam', notebookId: '_exam', created: Date.now() };
      Object.assign(rec, { name, date: $('#exDate', sh.el).value || '', nbIds, tag, newPerDay: Math.max(0, Math.min(500, Math.round(+$('#exNew', sh.el).value || 0))), active: true });
      await saveLink(rec);
      toast(ex ? 'Modalità esame aggiornata' : `Modalità esame attiva: ${name}`);
      sh.close(true);
    };
  });
}

/* =====================================================================
   v3.49: selezione multipla delle flashcard, stampa e PDF, protezione dati
   ===================================================================== */
// Selezione di più flashcard in un elenco: tocca “Seleziona”, poi le righe;
// al computer Maiusc + clic prende tutte quelle in mezzo.
function bindCardSelect(listEl, getCards, btnHost, { onMutate = null } = {}) {
  if (!listEl || !btnHost) return;
  let on = false;
  let picked = new Set();
  let lastIdx = -1;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'btn sm ghost';
  btn.textContent = 'Seleziona';
  btnHost.append(btn);
  const bar = document.createElement('div');
  bar.className = 'ink-bar cs-bar';
  bar.hidden = true;
  bar.setAttribute('role', 'toolbar');
  bar.setAttribute('aria-label', 'Flashcard selezionate');
  bar.innerHTML = `
    <b class="cs-n" aria-live="polite"></b>
    <button type="button" class="btn sm ghost" data-cs="all">Tutte</button>
    <button type="button" class="btn sm ghost" data-cs="none">Nessuna</button>
    <button type="button" class="btn sm ghost" data-cs="dup" title="Seleziona le flashcard con lo stesso fronte di un’altra, lasciando la prima">Doppioni</button>
    <button type="button" class="btn sm primary" data-cs="unsusp">▶ Riattiva</button>
    <button type="button" class="btn sm ghost" data-cs="susp">⏸ Sospendi</button>
    <button type="button" class="btn sm ghost" data-cs="post">Rimanda…</button>
    <button type="button" class="btn sm danger-solid" data-cs="del">Elimina</button>
    <button type="button" class="btn sm ghost" data-cs="end">Fine</button>`;
  document.body.append(bar);
  let listMo = null;
  addCleanup(() => { if (listMo) listMo.disconnect(); bar.remove(); document.body.classList.remove('cs-on'); });
  const rows = () => $$('li[data-id]', listEl);
  const paint = () => {
    rows().forEach(li => {
      li.classList.toggle('cs-on', picked.has(li.dataset.id));
      let box = $('.cs-box', li);
      if (on && !box) { li.insertAdjacentHTML('afterbegin', '<span class="cs-box" aria-hidden="true"></span>'); }
      if (!on && box) box.remove();
    });
    listEl.classList.toggle('cs-mode', on);
    document.body.classList.toggle('cs-on', on);
    bar.hidden = !on;
    $('.cs-n', bar).textContent = `${picked.size} selezionate`;
    const selList = getCards().filter(c => picked.has(c.id));
    $('[data-cs="del"]', bar).disabled = !picked.size;
    $('[data-cs="post"]', bar).disabled = !picked.size;
    $('[data-cs="unsusp"]', bar).disabled = !selList.some(c => c.suspended);
    $('[data-cs="susp"]', bar).disabled = !selList.some(c => !c.suspended);
    btn.textContent = on ? 'Fine selezione' : 'Seleziona';
  };
  const set = v => { on = v; if (!on) { picked = new Set(); lastIdx = -1; } paint(); };
  btn.addEventListener('click', () => set(!on));
  // l’elenco si ridisegna con la ricerca: ripasso i segni
  listMo = new MutationObserver(() => { if (on) paint(); });
  listMo.observe(listEl, { childList: true });
  listEl.addEventListener('click', e => {
    if (!on) return;
    const li = e.target.closest('li[data-id]');
    if (!li) return;
    e.preventDefault();
    e.stopPropagation();
    const all = rows();
    const idx = all.indexOf(li);
    if (e.shiftKey && lastIdx >= 0) {
      const [a, b] = [Math.min(lastIdx, idx), Math.max(lastIdx, idx)];
      all.slice(a, b + 1).forEach(x => picked.add(x.dataset.id));
    } else if (picked.has(li.dataset.id)) picked.delete(li.dataset.id);
    else picked.add(li.dataset.id);
    lastIdx = idx;
    paint();
  }, true);
  bar.addEventListener('click', async e => {
    const b = e.target.closest('[data-cs]');
    if (!b) return;
    const k = b.dataset.cs;
    if (k === 'end') { set(false); return; }
    if (k === 'all') { rows().forEach(li => picked.add(li.dataset.id)); paint(); return; }
    if (k === 'none') { picked = new Set(); paint(); return; }
    if (k === 'dup') {
      const seen = new Set();
      let n = 0;
      getCards().forEach(c => {
        if (c.type === 'occlusion') return;
        const key = foldAccents(plainText(c.front || '', 400)).replace(/\s+/g, ' ').trim();
        if (!key) return;
        if (seen.has(key)) { picked.add(c.id); n++; } else seen.add(key);
      });
      paint();
      toast(n ? `${n} doppioni selezionati: resta la prima di ognuna` : 'Nessun doppione');
      return;
    }
    if (k === 'susp' || k === 'unsusp') {
      const wantSusp = k === 'susp';
      const list = getCards().filter(c => picked.has(c.id) && !!c.suspended !== wantSusp);
      if (!list.length) return;
      list.forEach(c => { c.suspended = wantSusp; });
      await saveCards(list);
      toast(`${list.length} ${list.length === 1 ? (wantSusp ? 'flashcard sospesa' : 'flashcard riattivata') : (wantSusp ? 'flashcard sospese' : 'flashcard riattivate')}`, '', {
        label: 'Annulla',
        fn: async () => { list.forEach(c => { c.suspended = !wantSusp; }); await saveCards(list); if (onMutate) onMutate(); else route(); }
      });
      set(false);
      if (onMutate) onMutate(); else route();
      return;
    }
    if (k === 'post') {
      const list = getCards().filter(c => picked.has(c.id));
      if (!list.length) return;
      const day = await pickPostponeDay();
      if (!day) return;
      list.forEach(c => postponeCard(c, day));
      await saveCards(list);
      toast(`${list.length} flashcard rimandate a ${fmtDay(day)}`);
      set(false);
      if (onMutate) onMutate(); else route();
      return;
    }
    if (k === 'del') {
      const list = getCards().filter(c => picked.has(c.id));
      if (!list.length) return;
      if (!(await modal({ title: `Eliminare ${list.length} flashcard?`, text: 'Spariscono su tutti i tuoi dispositivi, con i loro ripassi.', confirm: 'Elimina', danger: true }))) return;
      await removeRecords(list.map(rec => ({ store: 'cards', rec })));
      toast(`${list.length} flashcard eliminate`);
      set(false);
      route();
    }
  });
  const onEsc = e => { if (on && e.key === 'Escape' && !$('#modalRoot').children.length) set(false); };
  document.addEventListener('keydown', onEsc);
  addCleanup(() => document.removeEventListener('keydown', onEsc));
}

/* =====================================================================
   v5.26: Sessione mista (Interleaving)
   Mescola Cloze, Flashcard e Parole chiave di argomenti diversi (round-robin
   anti-consecutivo), allenando la discriminazione tra capitoli/quadri clinici.
   ===================================================================== */
let mixCfg = { scope: 'all', count: 15, cloze: true, cards: true, kw: true, blind: true };
let mixSt = null;

function buildInterleaveDeck(cfg) {
  const ex = examRec();
  const nbFilter = cfg.scope === 'all' ? null : cfg.scope === 'exam' ? 'exam' : cfg.scope;
  const secPool = liveSecs().filter(s => {
    if (!s.md || !s.md.trim()) return false;
    if (nbFilter === 'exam') return ex ? inExam(s, ex) : true;
    if (nbFilter) return s.notebookId === nbFilter;
    return true;
  });
  const now = Date.now();
  const buckets = new Map(); // topicKey -> items[]
  const push = (bucketKey, item) => {
    let arr = buckets.get(bucketKey);
    if (!arr) { arr = []; buckets.set(bucketKey, arr); }
    arr.push(item);
  };
  const shuffle = a => {
    const out = [...a];
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  };
  const contextOf = (md, start, end) => {
    const a = md.lastIndexOf('\n', start - 1) + 1;
    let b = md.indexOf('\n', end);
    if (b < 0) b = md.length;
    const line = md.slice(a, b).trim();
    return { line, relStart: start - a, relEnd: end - a };
  };

  if (cfg.cloze) {
    for (const s of secPool) {
      const ms = shuffle(clozeMatches(s.md)).slice(0, 6);
      const prio = isDue(s) ? 0 : 1;
      for (const m of ms) {
        const [ansRaw, hint] = splitHint(m.inner);
        const ans = stripMarks(ansRaw).replace(/[*_`~]/g, '').trim();
        if (!ans) continue;
        const ctx = contextOf(s.md, m.start, m.end);
        const maskedMd = ctx.line.slice(0, ctx.relStart) + '[[MIX_SLOT]]' + ctx.line.slice(ctx.relEnd);
        push(`sec:${s.id}`, {
          kind: 'cloze', prio, secId: s.id, nbId: s.notebookId,
          topic: s.title, nb: nbById(s.notebookId)?.name || '',
          maskedMd, answer: ans, hint
        });
      }
    }
  }
  if (cfg.kw && typeof keywordsOf === 'function') {
    for (const s of secPool) {
      const kws = shuffle(keywordsOf(s.md)).slice(0, 6);
      const prio = isDue(s) ? 0 : 1;
      for (const k of kws) {
        const ctx = contextOf(s.md, k.start, k.end);
        const maskedMd = ctx.line.slice(0, ctx.relStart) + '[[MIX_SLOT]]' + ctx.line.slice(ctx.relEnd);
        push(`sec:${s.id}`, {
          kind: 'kw', prio, secId: s.id, nbId: s.notebookId,
          topic: s.title, nb: nbById(s.notebookId)?.name || '',
          maskedMd, answer: k.text, hint: ''
        });
      }
    }
  }
  if (cfg.cards) {
    const cardPool = state.cards.filter(c => {
      if (c.suspended || c.io) return false;
      if (nbFilter === 'exam') {
        if (!ex) return true;
        const sec = c.sectionId ? secById(c.sectionId) : null;
        return sec ? inExam(sec, ex) : (ex.nbIds || []).includes(c.notebookId);
      }
      if (nbFilter) return c.notebookId === nbFilter;
      return true;
    });
    const dueCards = shuffle(cardPool.filter(c => c.srs && c.srs.state !== 'new' && c.srs.due <= now));
    const otherCards = shuffle(cardPool.filter(c => !dueCards.includes(c)));
    for (const c of [...dueCards, ...otherCards].slice(0, 80)) {
      const sec = c.sectionId ? secById(c.sectionId) : null;
      const bKey = sec ? `sec:${sec.id}` : `nb:${c.notebookId}:${c.id.slice(0, 3)}`;
      push(bKey, {
        kind: 'card', prio: dueCards.includes(c) ? 0 : 1,
        cardId: c.id, secId: sec ? sec.id : null, nbId: c.notebookId,
        topic: sec ? sec.title : 'Flashcard', nb: nbById(c.notebookId)?.name || ''
      });
    }
  }

  // Round-robin tra argomenti diversi: priorità agli elementi in scadenza, mai due dallo stesso argomento di fila se possibile
  const keys = shuffle([...buckets.keys()]);
  keys.forEach(k => {
    const arr = buckets.get(k);
    arr.sort((a, b) => a.prio - b.prio);
  });
  keys.sort((a, b) => (buckets.get(a)[0]?.prio ?? 1) - (buckets.get(b)[0]?.prio ?? 1));
  const out = [];
  let guard = 0;
  while (out.length < cfg.count && guard++ < 500) {
    let added = false;
    for (const k of keys) {
      if (out.length >= cfg.count) break;
      const arr = buckets.get(k);
      if (arr && arr.length) {
        out.push(arr.shift());
        added = true;
      }
    }
    if (!added) break;
  }
  return out;
}

function viewInterleave(scopeParam = '') {
  if (scopeParam === 'exam') mixCfg.scope = 'exam';
  else if (scopeParam && nbById(scopeParam)) mixCfg.scope = scopeParam;

  const ex = examRec();
  const nbs = state.notebooks.filter(n => !n.kind).sort((a, b) => a.name.localeCompare(b.name, 'it'));

  if (!mixSt) {
    setView(`
      <div class="back-row"><a class="back" href="#/review">‹ Ripasso</a></div>
      <header class="page-head">
        <div>
          <h1>🔀 Sessione mista</h1>
          <p class="lede">Mescola Cloze, Flashcard e Parole chiave di argomenti diversi (<em>interleaving</em>): allena a riconoscere al volo il quadro giusto, come all’esame.</p>
        </div>
      </header>
      <section class="block mix-setup">
        <div class="grid2">
          <label class="field"><span>Materie da mescolare</span>
            <select class="input" id="mixScope">
              <option value="all" ${mixCfg.scope === 'all' ? 'selected' : ''}>Tutte le materie</option>
              ${ex ? `<option value="exam" ${mixCfg.scope === 'exam' ? 'selected' : ''}>Modalità esame (${esc(ex.name)})</option>` : ''}
              ${nbs.map(n => `<option value="${n.id}" ${mixCfg.scope === n.id ? 'selected' : ''}>${esc(n.name)}</option>`).join('')}
            </select></label>
          <label class="field"><span>Quante prove</span>
            <select class="input" id="mixCount">
              ${[10, 15, 20, 30].map(n => `<option value="${n}" ${mixCfg.count === n ? 'selected' : ''}>${n} elementi</option>`).join('')}
            </select></label>
        </div>
        <div class="mix-checks">
          <label class="check"><input type="checkbox" id="mixCz" ${mixCfg.cloze ? 'checked' : ''}><span>Cloze delle sezioni</span></label>
          <label class="check"><input type="checkbox" id="mixCards" ${mixCfg.cards ? 'checked' : ''}><span>Flashcard (aggiorna i ripassi ${typeof FSRS !== 'undefined' && FSRS.enabled() ? 'FSRS' : 'SM-2'})</span></label>
          <label class="check"><input type="checkbox" id="mixKw" ${mixCfg.kw ? 'checked' : ''}><span>🔑 Parole chiave</span></label>
          <label class="check"><input type="checkbox" id="mixBlind" ${mixCfg.blind ? 'checked' : ''}><span>Nascondi materia e argomento finché non riveli (consigliato per allenare la discriminazione)</span></label>
        </div>
        <div class="actions">
          <button type="button" class="btn primary" data-mix="start">▶ Avvia sessione mista</button>
        </div>
      </section>`);
    on('[data-mix="start"]', 'click', () => {
      mixCfg = {
        scope: $('#mixScope').value,
        count: +$('#mixCount').value || 15,
        cloze: $('#mixCz').checked,
        cards: $('#mixCards').checked,
        kw: $('#mixKw').checked,
        blind: $('#mixBlind').checked
      };
      if (!mixCfg.cloze && !mixCfg.cards && !mixCfg.kw) { toast('Scegli almeno un tipo di contenuto da mescolare', 'err'); return; }
      const items = buildInterleaveDeck(mixCfg);
      if (!items.length) { toast('Non ci sono abbastanza Cloze, Flashcard o Parole chiave in questa selezione', 'err'); return; }
      mixSt = { items, i: 0, open: false, ok: 0, miss: [], started: Date.now() };
      viewInterleave();
    });
    return;
  }

  const st = mixSt;
  if (st.i >= st.items.length) {
    const pct = Math.round((st.ok / Math.max(1, st.items.length)) * 100);
    const uniqMiss = [];
    st.miss.forEach(m => { if (m.secId && !uniqMiss.some(x => x.secId === m.secId)) uniqMiss.push(m); });
    setView(`
      <div class="back-row"><a class="back" href="#/review">‹ Ripasso</a></div>
      <section class="block mix-done">
        <h1>Sessione mista completata</h1>
        <p class="lede">Hai risposto bene a <strong>${st.ok} su ${st.items.length}</strong> (${pct}%) mescolando <strong>${new Set(st.items.map(x => x.topic)).size}</strong> argomenti diversi.</p>
        ${uniqMiss.length ? `
          <h2 class="sub">Argomenti da rivedere</h2>
          <ul class="list">${uniqMiss.map(m => `
            <li><a class="row" href="#/sec/${m.secId}/cloze"><span class="row-main"><span class="row-title">${esc(m.topic)}</span><span class="row-sub">${esc(m.nb)}</span></span><span class="ext">Apri ›</span></a></li>`).join('')}</ul>` : '<p class="hint">Ottimo controllo su tutti gli argomenti mescolati!</p>'}
        <div class="actions">
          <button type="button" class="btn primary" data-mix="again">🔀 Nuova sessione mista</button>
          <a class="btn ghost" href="#/review">Torna al Ripasso</a>
        </div>
      </section>`);
    on('[data-mix="again"]', 'click', () => { mixSt = null; viewInterleave(); });
    return;
  }

  const cur = st.items[st.i];
  const cardObj = cur.kind === 'card' ? cardById(cur.cardId) : null;
  const kindLbl = cur.kind === 'card' ? '🃏 Flashcard' : cur.kind === 'kw' ? '🔑 Parola chiave' : '📝 Cloze';
  const showTopic = !mixCfg.blind || st.open;
  let bodyHtml = '';
  if (cur.kind === 'card' && cardObj) {
    bodyHtml = `
      <div class="mix-q notes">${renderMd(cardObj.front)}</div>
      ${st.open ? `<hr class="mix-sep"><div class="mix-a notes">${renderMd(cardObj.back)}</div>` : ''}`;
  } else {
    const slotHtml = st.open
      ? `<mark class="mix-ans">${esc(cur.answer)}</mark>`
      : `<span class="mix-blank">${cur.hint ? esc(cur.hint) : '••••••'}</span>`;
    const rendered = renderMd(stripCloze(cur.maskedMd)).replace('[[MIX_SLOT]]', slotHtml);
    bodyHtml = `<div class="mix-q notes">${rendered}</div>`;
  }
  const previews = cur.kind === 'card' && cardObj
    ? Object.fromEntries(CARD_GRADES.map(g => [g.key, fmtCardNext(scheduleCard(cardObj.srs, g.key, Date.now(), true))]))
    : null;

  setView(`
    <div class="back-row">
      <button type="button" class="back" data-mix="exit">‹ Esci dalla sessione mista</button>
      <span class="mix-prog">${st.i + 1} / ${st.items.length}</span>
    </div>
    <article class="block mix-card">
      <div class="mix-meta">
        <span class="mix-tag">${kindLbl}</span>
        <span class="mix-topic">${showTopic ? esc([cur.nb, cur.topic].filter(Boolean).join(' › ')) : 'Argomento nascosto — prova a riconoscerlo'}</span>
      </div>
      ${bodyHtml}
      ${st.open && cur.secId ? `<p class="mix-open-sec"><a class="btn sm ghost" href="#/sec/${cur.secId}/read" data-split-open="sec:${cur.secId}">⇆ Apri sezione di fianco</a></p>` : ''}
    </article>
    <div class="mix-actions">
      ${!st.open
        ? '<button type="button" class="btn primary block" data-mix="reveal">Mostra risposta <span class="kbd-hint">(Spazio)</span></button>'
        : `<div class="grade-row mix-grades">
            ${CARD_GRADES.map((g, idx) => `
              <button type="button" class="btn grade g-${g.key}" data-mix-g="${g.key}">
                <span>${g.label}</span>
                ${previews ? `<small>${esc(previews[g.key])}</small>` : `<small>${idx + 1}</small>`}
              </button>`).join('')}
          </div>`}
    </div>`);

  const gradeItem = async gKey => {
    if (cur.kind === 'card' && cardObj) {
      cardObj.srs = scheduleCard(cardObj.srs, gKey);
      await saveCard(cardObj);
      Stats.addReview();
    } else {
      Stats.addLite(1);
    }
    if (gKey === 'again' || gKey === 'hard') st.miss.push(cur);
    if (gKey === 'good' || gKey === 'easy') st.ok++;
    st.i++;
    st.open = false;
    viewInterleave();
  };

  on('[data-mix="exit"]', 'click', () => { mixSt = null; viewInterleave(); });
  on('[data-mix="reveal"]', 'click', () => { st.open = true; viewInterleave(); });
  on('[data-mix-g]', 'click', e => gradeItem(e.currentTarget.dataset.mixG));
  const onMixKey = e => {
    if (isTyping() || $('#modalRoot').children.length) return;
    if (!st.open && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); st.open = true; viewInterleave(); return; }
    if (st.open) {
      const idx = ['1', '2', '3', '4'].indexOf(e.key);
      if (idx >= 0) { e.preventDefault(); gradeItem(CARD_GRADES[idx].key); }
    }
  };
  document.addEventListener('keydown', onMixKey);
  addCleanup(() => document.removeEventListener('keydown', onMixKey));
}
