'use strict';
(self.NB_FILE_VER = self.NB_FILE_VER || {})['08-vie.js'] = '5.13';
/* StudyHub Notebook — 08-vie.js
   Vie nervose: una scheda per via (tipo, sensibilità, neuroni e sinapsi, tappe,
   percorso a frecce dall’alto in basso, particolarità, lesioni) ed esercizio
   “Completa la scheda” con ripassi a intervalli.
   Ogni scheda è un record { kind: 'via' } in state.links: si sincronizza su Drive
   come le domande d’esame. Si importano da un pacchetto .json { type: 'nb-vie-pack' }.
   Percorso: [{ k, t, l }] con k = R origine · a freccia · 1-4 neurone · v fascio · x incrocio · E arrivo. */

const VIA_PACK = 'nb-vie-pack';
// [chiave, etichetta, etichetta per le vie motorie]
const VIA_FIELDS = [
  ['tipo', 'Tipologia della via'],
  ['sens', 'Sensibilità', 'Funzione'],
  ['recettori', 'Recettori e fibre', 'Origine'],
  ['neuroni', 'Neuroni e sinapsi'],
  ['tappe', 'Le tappe dei neuroni'],
  ['percorso', 'Percorso'],
  ['incrocio', 'Dove si incrocia'],
  ['somato', 'Somatotopia'],
  ['arrivo', 'Arrivo', 'Bersaglio'],
  ['part', 'Particolarità'],
  ['les', 'Se è lesa']
];
const viaState = { q: '', grp: '', sub: '', nb: '' };
const viasAll = () => state.links.filter(l => l.kind === 'via');
const viaMotor = v => v.group === 'Motorie';
const viaLabel = (v, f) => (viaMotor(v) && f[2]) || f[1];
const viaHas = (v, key) => {
  const x = v[key];
  if (Array.isArray(x)) return x.length > 0;
  const t = String(x || '').trim();
  return !!t && t !== '—';
};
const viaFieldsOf = v => VIA_FIELDS.filter(f => viaHas(v, f[0]));
const viaDue = v => !v.srs || !v.srs.due || v.srs.due <= todayStr();
const viaSecs = v => (v.secs || []).map(pid => liveSecs().find(s => s.packId === pid && (!v.notebookId || s.notebookId === v.notebookId))).filter(Boolean);
function viaScope() {
  return viasAll().filter(v => !viaState.nb || v.notebookId === viaState.nb);
}
function viaStatus(v) {
  if (!v.srs || !v.srs.reps) return { cls: 'new', t: 'Nuova' };
  const d = dayDiff(todayStr(), v.srs.due);
  if (d <= 0) return { cls: 'due', t: 'Da ripassare' };
  return { cls: 'ok', t: d === 1 ? 'Domani' : `Tra ${d} giorni` };
}
// Ordine della coda: prima le scadute (le più vecchie), poi le nuove nell’ordine del pacchetto
function viaQueue(list) {
  const due = list.filter(v => v.srs && v.srs.reps && viaDue(v)).sort((a, b) => (a.srs.due || '').localeCompare(b.srs.due || ''));
  const fresh = list.filter(v => !v.srs || !v.srs.reps).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  return [...due, ...fresh];
}

/* ---------- Percorso verticale a frecce ---------- */
const VIA_NUM = { 1: '①', 2: '②', 3: '③', 4: '④' };
function viaPathHtml(v, opts = {}) {
  const steps = v.percorso || [];
  const hide = !!opts.hide, help = !!opts.help;
  let n = 0;
  const box = (s, inner) => {
    const i = n++;
    const lvl = s.l ? `<span class="vp-lvl">${esc(s.l)}</span>` : '';
    if (!hide) return `<li class="vp-step vp-${s.k === 'x' ? 'x' : /[1-4]/.test(s.k) ? 'n' : s.k === 'R' ? 'r' : s.k === 'E' ? 'e' : 'v'}"><div class="vp-box">${inner}</div>${lvl}</li>`;
    return `<li class="vp-step vp-hid ${help ? `vp-${s.k === 'x' ? 'x' : /[1-4]/.test(s.k) ? 'n' : s.k === 'R' ? 'r' : s.k === 'E' ? 'e' : 'v'}` : ''}">
      <button type="button" class="vp-box vp-q" data-vp="${i}" aria-label="Scopri questa tappa">${help && VIA_NUM[s.k] ? `<b class="vp-num">${VIA_NUM[s.k]}</b> ` : ''}${help && s.k === 'x' ? '✕ ' : ''}<span class="vp-ans">${inner}</span><span class="vp-ph">?</span></button>${help ? lvl : ''}</li>`;
  };
  const out = [];
  steps.forEach(s => {
    if (s.k === 'a') {
      out.push(`<li class="vp-arrow"><span class="vp-ar" aria-hidden="true">↓</span>${s.t ? (hide ? `<button type="button" class="vp-alab vp-q" data-vp="${n++}"><span class="vp-ans">${esc(s.t)}</span><span class="vp-ph">…</span></button>` : `<span class="vp-alab">${esc(s.t)}</span>`) : ''}</li>`);
      return;
    }
    if (out.length && !/vp-arrow/.test(out[out.length - 1])) out.push('<li class="vp-arrow"><span class="vp-ar" aria-hidden="true">↓</span></li>');
    const num = VIA_NUM[s.k] ? `<b class="vp-num">${VIA_NUM[s.k]}</b> ` : '';
    const ico = s.k === 'x' ? '<b class="vp-xi">✕</b> ' : '';
    out.push(box(s, `${hide ? '' : num + ico}${esc(s.t)}`));
  });
  return `<ol class="vpath ${hide ? 'vpath-hide' : ''}">${out.join('')}</ol>`;
}
function viaValueHtml(v, key) {
  const x = v[key];
  if (key === 'percorso') return viaPathHtml(v);
  if (Array.isArray(x)) return `<ul class="via-ul">${x.map(t => `<li>${esc(t)}</li>`).join('')}</ul>`;
  return `<p>${esc(x)}</p>`;
}

/* ---------- Elenco ---------- */
function viewVie(p1, p2) {
  if (p1 === 's' && p2) return viewViaCard(p2);
  if (p1 === 'train') return viewViaTrain(p2 || '');
  const all = viaScope();
  const nbs = [...new Set(viasAll().map(v => v.notebookId).filter(Boolean))].map(id => nbById(id)).filter(Boolean);
  const groups = [...new Set(all.map(v => v.group).filter(Boolean))];
  const subs = [...new Set(all.filter(v => !viaState.grp || v.group === viaState.grp).map(v => v.sub).filter(Boolean))];
  const nDue = all.filter(viaDue).length;
  setView(`
    <header class="page-head"><div><h1>Vie nervose</h1>
      <p class="lede">${all.length ? `${all.length} schede · ${nDue ? `${nDue} da fare oggi` : 'niente in scadenza oggi'}` : 'Ogni via ha la sua scheda: tipo, sensibilità, sinapsi, tappe dei neuroni e percorso a frecce, da completare a memoria.'}</p></div>
      <div class="actions">
        ${all.length ? `<a class="btn primary" href="#/vie/train">${nDue ? `Completa le schede (${nDue})` : 'Allenati lo stesso'}</a>` : ''}
        <button class="btn ${all.length ? 'ghost' : 'primary'}" type="button" data-act="via-import">Importa schede</button>
      </div></header>
    ${all.length ? `
    <div class="via-filters">
      <input type="search" class="input search" id="viaQ" placeholder="Cerca una via" aria-label="Cerca una via" value="${esc(viaState.q)}">
      ${nbs.length > 1 ? `<select class="input" id="viaNb" aria-label="Materia"><option value="">Tutte le materie</option>${nbs.map(n => `<option value="${n.id}" ${viaState.nb === n.id ? 'selected' : ''}>${esc(n.name)}</option>`).join('')}</select>` : ''}
    </div>
    <div class="tag-cloud">
      <button type="button" class="tag ${!viaState.grp ? 'on' : ''}" data-vg="" aria-pressed="${!viaState.grp}">Tutte</button>
      ${groups.map(g => `<button type="button" class="tag ${viaState.grp === g ? 'on' : ''}" data-vg="${esc(g)}" aria-pressed="${viaState.grp === g}">${esc(g)}</button>`).join('')}
      ${subs.length > 1 ? `<span class="via-sep" aria-hidden="true"></span>${subs.map(g => `<button type="button" class="tag soft ${viaState.sub === g ? 'on' : ''}" data-vs="${esc(g)}" aria-pressed="${viaState.sub === g}">${esc(g)}</button>`).join('')}` : ''}
    </div>
    <ul class="list via-list" id="viaList"></ul>` : `
    <div class="empty"><p>Non hai ancora schede. Importa il file <b>schede-vie-….json</b>: ogni via diventa una scheda da completare, con i ripassi a intervalli.</p></div>`}
  `);
  on('[data-act="via-import"]', 'click', () => viaImport());
  if (!all.length) return;
  const draw = () => {
    const f = foldAccents(viaState.q);
    const list = all.filter(v => (!viaState.grp || v.group === viaState.grp) && (!viaState.sub || v.sub === viaState.sub)
      && (!f || foldAccents(`${v.name} ${(v.alt || []).join(' ')} ${v.sub} ${v.sens}`).includes(f)))
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    $('#viaList').innerHTML = list.map(v => {
      const st = viaStatus(v);
      const last = (v.hist || []).slice(-1)[0];
      const weak = Object.entries(v.weak || {}).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).slice(0, 2)
        .map(([k]) => VIA_FIELDS.find(f => f[0] === k)).filter(Boolean).map(f => viaLabel(v, f).toLowerCase());
      return `<li class="via-row">
        <div class="via-main">
          <a class="via-t" href="#/vie/s/${v.id}">${esc(v.name)}</a>
          <span class="row-sub">${esc(v.sub || v.group || '')}${last ? ` · ultima volta ${Math.round(last.s * 100)}%` : ''}${weak.length ? ` · punti deboli: ${esc(weak.join(', '))}` : ''}</span>
        </div>
        <span class="pill via-st ${st.cls}">${st.t}</span>
        <div class="inline"><a class="btn sm ghost" href="#/vie/s/${v.id}">Studia</a><a class="btn sm primary" href="#/vie/train/${v.id}">Completa</a></div>
      </li>`;
    }).join('') || '<li class="hint">Nessuna via corrisponde.</li>';
  };
  draw();
  $('#viaQ')?.addEventListener('input', e => { viaState.q = e.target.value; draw(); });
  $('#viaNb')?.addEventListener('change', e => { viaState.nb = e.target.value; route(); });
  $$('[data-vg]').forEach(b => b.addEventListener('click', () => { viaState.grp = b.dataset.vg; viaState.sub = ''; route(); }));
  $$('[data-vs]').forEach(b => b.addEventListener('click', () => { viaState.sub = viaState.sub === b.dataset.vs ? '' : b.dataset.vs; route(); }));
}

/* ---------- Scheda completa (da studiare) ---------- */
function viewViaCard(id) {
  const v = viasAll().find(x => x.id === id);
  if (!v) { setView('<div class="empty"><p>Scheda non trovata.</p><a class="btn" href="#/vie">Vie nervose</a></div>'); return; }
  const secs = viaSecs(v);
  setView(`
    <header class="page-head"><div><p class="hint via-crumb"><a href="#/vie">Vie nervose</a> · ${esc(v.sub || v.group || '')}</p><h1>${esc(v.name)}</h1>
      ${(v.alt || []).length ? `<p class="lede">Anche: ${esc(v.alt.join(', '))}</p>` : ''}</div>
      <div class="actions"><a class="btn primary" href="#/vie/train/${v.id}">Completa la scheda</a></div></header>
    <div class="via-card">
      ${viaFieldsOf(v).map(f => `<section class="via-f via-f-${f[0]}"><h2 class="via-lab">${esc(viaLabel(v, f))}</h2>${viaValueHtml(v, f[0])}</section>`).join('')}
      ${v.fonti ? `<section class="via-f via-f-fonti"><h2 class="via-lab">Nota sulle fonti</h2><p>${esc(v.fonti)}</p></section>` : ''}
    </div>
    ${secs.length ? `<p class="hint via-secs">Ripassa anche: ${secs.map(s => `<a href="#/sec/${s.id}/read">${esc(s.title)}</a>`).join(' · ')}</p>` : ''}
    <p class="hint">${viaStatus(v).t}${(v.hist || []).length ? ` · fatta ${v.hist.length} ${v.hist.length === 1 ? 'volta' : 'volte'}` : ''} · <button type="button" class="btn sm ghost" data-act="via-del">Elimina la scheda</button></p>
  `);
  on('[data-act="via-del"]', 'click', async () => {
    if (!await modal({ title: 'Eliminare la scheda?', text: `“${v.name}” e il suo storico spariscono. Reimportando il pacchetto torna come nuova.`, confirm: 'Elimina' })) return;
    await removeRecords([{ store: 'links', rec: v }]);
    toast('Scheda eliminata');
    go('#/vie');
  });
}

/* ---------- Allenamento: Completa la scheda ---------- */
let viaSession = null;
function viewViaTrain(id) {
  const scope = viaScope();
  if (!viaSession || viaSession.key !== (id || '*')) {
    const one = id ? scope.find(v => v.id === id) : null;
    const queue = one ? [one.id] : viaQueue(scope.filter(viaDue)).map(v => v.id);
    viaSession = { key: id || '*', queue, i: 0, done: [] };
  }
  const S = viaSession;
  if (!S.queue.length) {
    setView(`<header class="page-head"><div><h1>Completa la scheda</h1><p class="lede">Oggi niente in scadenza.</p></div></header>
      <div class="empty"><p>Tutte le schede sono in pari. Puoi sceglierne una dall’elenco e rifarla lo stesso.</p><a class="btn primary" href="#/vie">Vie nervose</a></div>`);
    viaSession = null;
    return;
  }
  if (S.i >= S.queue.length) return viaTrainEnd();
  const v = scope.find(x => x.id === S.queue[S.i]) || viasAll().find(x => x.id === S.queue[S.i]);
  if (!v) { S.i++; return viewViaTrain(id); }
  const fields = viaFieldsOf(v);
  const grades = {};
  let help = false;
  const fieldHtml = f => {
    const key = f[0];
    const isPath = key === 'percorso';
    return `<section class="via-f via-tr" data-f="${key}">
      <h2 class="via-lab">${esc(viaLabel(v, f))}</h2>
      ${isPath ? `<p class="hint">Disegna il percorso a frecce dall’alto in basso (anche su carta), poi tocca le caselle una alla volta per controllare.</p>
        <div class="vp-wrap">${viaPathHtml(v, { hide: true, help })}</div>`
        : `<textarea class="input via-in" rows="${['tappe', 'part', 'les'].includes(key) ? 3 : 2}" placeholder="Scrivi qui (facoltativo: puoi anche dirlo a voce)" aria-label="${esc(viaLabel(v, f))}"></textarea>`}
      <div class="via-ans" hidden>${isPath ? '' : viaValueHtml(v, key)}</div>
      <div class="inline via-acts">
        <button type="button" class="btn sm" data-reveal>${isPath ? 'Scopri tutto' : 'Scopri'}</button>
        <span class="via-grade" hidden>
          <button type="button" class="btn sm via-g ok" data-g="1">✓ Giusto</button>
          <button type="button" class="btn sm via-g mid" data-g="0.5">≈ In parte</button>
          <button type="button" class="btn sm via-g ko" data-g="0">✗ Sbagliato</button>
        </span>
      </div>
    </section>`;
  };
  setView(`
    <header class="page-head"><div><p class="hint via-crumb"><a href="#/vie">Vie nervose</a> · Completa la scheda · ${S.i + 1} di ${S.queue.length}</p>
      <h1>${esc(v.name)}</h1><p class="lede">${esc(v.sub || v.group || '')}. Prova a riempire ogni casella a memoria, poi scopri e datti il voto.</p></div>
      <div class="actions"><label class="check"><input type="checkbox" id="viaHelp"><span>Aiuti nel percorso (livelli e ①②③)</span></label></div></header>
    <div class="via-card via-train">${fields.map(fieldHtml).join('')}</div>
    <div class="via-foot">
      <p class="hint" id="viaLeft"></p>
      <button type="button" class="btn primary" id="viaNext" disabled>Fine scheda</button>
      ${S.queue.length > 1 ? '<button type="button" class="btn ghost" id="viaSkip">Salta</button>' : ''}
    </div>`);
  const left = () => {
    const n = fields.filter(f => grades[f[0]] === undefined).length;
    $('#viaLeft').textContent = n ? `Mancano ${n} ${n === 1 ? 'voto' : 'voti'}` : 'Tutto valutato';
    $('#viaNext').disabled = n > 0;
  };
  left();
  $('#viaHelp').addEventListener('change', e => {
    help = e.target.checked;
    const w = $('.via-tr[data-f="percorso"] .vp-wrap');
    if (w && !w.closest('.via-tr').classList.contains('shown')) w.innerHTML = viaPathHtml(v, { hide: true, help });
  });
  $('.via-train').addEventListener('click', e => {
    const q = e.target.closest('.vp-q');
    if (q) { q.classList.add('open'); q.closest('.vp-step')?.classList.add('open'); return; }
    const sec = e.target.closest('.via-tr');
    if (!sec) return;
    if (e.target.closest('[data-reveal]')) {
      sec.classList.add('shown');
      if (sec.dataset.f === 'percorso') {
        $('.vp-wrap', sec).innerHTML = viaPathHtml(v);
      } else $('.via-ans', sec).hidden = false;
      e.target.closest('[data-reveal]').hidden = true;
      $('.via-grade', sec).hidden = false;
      return;
    }
    const g = e.target.closest('[data-g]');
    if (g) {
      grades[sec.dataset.f] = +g.dataset.g;
      $$('.via-g', sec).forEach(b => b.classList.toggle('on', b === g));
      sec.classList.remove('g-ok', 'g-mid', 'g-ko');
      sec.classList.add(+g.dataset.g === 1 ? 'g-ok' : +g.dataset.g === 0 ? 'g-ko' : 'g-mid');
      left();
    }
  });
  $('#viaSkip')?.addEventListener('click', () => { S.queue.push(S.queue.splice(S.i, 1)[0]); viewViaTrain(id); window.scrollTo(0, 0); });
  $('#viaNext').addEventListener('click', async () => {
    const vals = fields.map(f => grades[f[0]]);
    const score = vals.reduce((a, x) => a + x, 0) / vals.length;
    await viaRecord(v, score, grades);
    S.done.push({ id: v.id, name: v.name, score, due: v.srs.due });
    S.i++;
    window.scrollTo(0, 0);
    if (S.i >= S.queue.length) viaTrainEnd(); else viewViaTrain(id);
  });
}
// Ripassi a intervalli, come le flashcard: il voto della scheda decide il prossimo giorno
async function viaRecord(v, score, grades) {
  const today = todayStr();
  const s = v.srs = { ivl: 0, ease: 2.5, reps: 0, lapses: 0, ...(v.srs || {}) };
  if (score < 0.5) { s.lapses++; s.ease = Math.max(1.3, s.ease - 0.2); s.ivl = 1; s.reps = Math.max(1, s.reps); }
  else if (score < 0.75) { s.ease = Math.max(1.3, s.ease - 0.15); s.ivl = Math.max(1, Math.round((s.ivl || 1) * 1.2)); s.reps++; }
  else if (score < 0.92) { s.ivl = s.reps === 0 ? 1 : s.reps === 1 ? 3 : Math.round(s.ivl * s.ease); s.reps++; }
  else { s.ivl = s.reps === 0 ? 3 : s.reps === 1 ? 5 : Math.round(s.ivl * s.ease * 1.3); s.ease += 0.1; s.reps++; }
  s.ivl = Math.min(Math.max(1, s.ivl), 180);
  s.due = addDays(today, s.ivl);
  s.last = today;
  v.hist = [...(v.hist || []), { d: today, s: Math.round(score * 100) / 100 }].slice(-30);
  v.weak = v.weak || {};
  Object.entries(grades).forEach(([k, g]) => {
    const cur = v.weak[k] || 0;
    v.weak[k] = g < 1 ? cur + (g === 0 ? 2 : 1) : Math.max(0, cur - 1);
  });
  await saveLink(v);
}
function viaTrainEnd() {
  const S = viaSession;
  viaSession = null;
  const avg = S.done.length ? S.done.reduce((a, x) => a + x.score, 0) / S.done.length : 0;
  setView(`
    <header class="page-head"><div><h1>Fatto</h1><p class="lede">${S.done.length} ${S.done.length === 1 ? 'scheda completata' : 'schede completate'} · media ${Math.round(avg * 100)}%</p></div></header>
    <ul class="list via-list">${S.done.map(d => `<li class="via-row"><div class="via-main"><a class="via-t" href="#/vie/s/${d.id}">${esc(d.name)}</a>
      <span class="row-sub">${Math.round(d.score * 100)}% · prossima volta ${esc(fmtDay(d.due))}</span></div>
      <span class="pill via-st ${d.score >= 0.75 ? 'ok' : d.score >= 0.5 ? 'new' : 'due'}">${d.score >= 0.92 ? 'Perfetta' : d.score >= 0.75 ? 'Bene' : d.score >= 0.5 ? 'Da rivedere' : 'Domani di nuovo'}</span></li>`).join('')}</ul>
    <div class="inline"><a class="btn primary" href="#/vie">Vie nervose</a><a class="btn ghost" href="#/quiz">Allenamento</a></div>`);
}

/* ---------- Importazione del pacchetto ---------- */
// stesso selettore di file del pacchetto d’esame (05-clinica.js)
function viaChooseFile() { return choosePackFile(); }
async function viaImport() {
  const f = await viaChooseFile();
  if (!f) return;
  let pack;
  try { pack = JSON.parse(await f.text()); } catch { toast('Il file non è leggibile', 'err'); return; }
  if (!pack || pack.type !== VIA_PACK || !Array.isArray(pack.items) || !pack.items.length) { toast('Questo file non contiene schede delle vie', 'err'); return; }
  const items = pack.items.filter(it => it && it.id && it.name && Array.isArray(it.percorso));
  const nbs = state.notebooks.slice().sort((a, b) => String(a.name).localeCompare(String(b.name), 'it'));
  const subj = foldAccents(pack.subject || '');
  const pre = (viaState.nb && nbById(viaState.nb)) || nbs.find(n => subj && foldAccents(n.name).includes(subj.slice(0, 6))) || null;
  const old = new Map(viasAll().map(v => [v.packId, v]));
  const nUpd = items.filter(it => old.has(it.id)).length;
  const ok = await new Promise(resolve => {
    const sh = openSheet(`
      <h2>Importa le schede delle vie</h2>
      <p class="sheet-sub">${esc(pack.title || 'Schede')}: ${items.length} vie${nUpd ? `, di cui ${nUpd} già presenti (le aggiorno e tengo il tuo storico)` : ''}.</p>
      <label class="field"><span>Materia (notebook)</span><select class="input" id="viaImpNb"><option value="">Nessuna</option>${nbs.map(n => `<option value="${n.id}" ${pre && pre.id === n.id ? 'selected' : ''}>${esc(n.name)}</option>`).join('')}</select></label>
      <div class="modal-actions"><button class="btn ghost" type="button" data-v="no">Annulla</button><button class="btn primary" type="button" data-v="ok">Importa</button></div>`,
      { label: 'Importa le schede delle vie', onClose: v => resolve(v || null) });
    sh.el.addEventListener('click', e => {
      const b = e.target.closest('[data-v]');
      if (!b) return;
      sh.close(b.dataset.v === 'ok' ? { nb: $('#viaImpNb', sh.el).value } : null);
    });
  });
  if (!ok) return;
  const now = Date.now();
  const KEEP = ['id', 'kind', 'packId', 'srs', 'hist', 'weak', 'created'];
  const recs = items.map((it, i) => {
    const prev = old.get(it.id);
    const rec = { ...it };
    delete rec.id;
    rec.kind = 'via';
    rec.packId = it.id;
    rec.notebookId = ok.nb || '';
    rec.order = i;
    rec.updated = now;
    if (prev) KEEP.forEach(k => { if (prev[k] !== undefined) rec[k] = prev[k]; });
    else { rec.id = uid(); rec.created = now; }
    return rec;
  });
  await DB.bulkPut('links', recs);
  recs.forEach(r => { const i = state.links.findIndex(x => x.id === r.id); if (i < 0) state.links.push(r); else state.links[i] = r; });
  scheduleSync();
  if (ok.nb) viaState.nb = ok.nb;
  toast(`${recs.length - nUpd} schede nuove${nUpd ? `, ${nUpd} aggiornate` : ''}`);
  go('#/vie');
}
