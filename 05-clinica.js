'use strict';
(self.NB_FILE_VER = self.NB_FILE_VER || {})['05-clinica.js'] = '5.44';
/* StudyHub Notebook — 05-clinica.js
   Materie cliniche: glossario e note cliniche, diagnosi differenziale, sezioni speciali (microbiologia, atlanti, farmacologia, diario), score, domande d’esame, semeiotica, laboratorio, casi clinici.
   I moduli si caricano in ordine (vedi index.html) e condividono le stesse variabili globali. */

/* ---------- Glossario e note cliniche (salvati con i link, così si sincronizzano) ---------- */
const glossary = () => state.links.filter(l => l.kind === 'glossary').sort((a, b) => a.term.localeCompare(b.term, 'it', { sensitivity: 'base' }));
const clinicalNotes = () => state.links.filter(l => l.kind === 'clinical');
const nbSelectHtml = (id, selected) => `<select class="input" id="${id}"><option value="">Nessuna in particolare</option>${state.notebooks.map(n => `<option value="${n.id}" ${n.id === selected ? 'selected' : ''}>${esc(n.name)}</option>`).join('')}</select>`;

function glossarySheet(entry = null, prefill = {}) {
  return new Promise(resolve => {
    const e = entry || {};
    const sh = openSheet(`
      <h2>${entry ? 'Modifica la parola' : 'Nuova parola nel glossario'}</h2>
      <label class="field"><span>Parola</span><input class="input" id="glTerm" value="${esc(e.term || prefill.term || '')}" placeholder="Es. Anasarca" autocomplete="off"></label>
      <label class="field"><span>Significato</span><textarea class="input card-ta" id="glDef" rows="4" placeholder="Edema generalizzato del sottocutaneo…">${esc(e.def || prefill.def || '')}</textarea></label>
      <label class="field"><span>Materia</span>${nbSelectHtml('glNb', e.nbId || prefill.nbId || '')}</label>
      <div class="modal-actions">
        ${entry ? '<button class="btn ghost danger" type="button" data-gl-act="del">Elimina</button>' : ''}
        <button class="btn ghost" type="button" data-gl-act="no">Annulla</button>
        <button class="btn primary" type="button" data-gl-act="ok">Salva</button>
      </div>`, { label: 'Glossario', onClose: resolve });
    $('[data-gl-act="no"]', sh.el).onclick = () => sh.close(false);
    const del = $('[data-gl-act="del"]', sh.el);
    if (del) del.onclick = async () => { await removeRecords([{ store: 'links', rec: entry }]); toast('Parola eliminata'); sh.close(true); };
    $('[data-gl-act="ok"]', sh.el).onclick = async () => {
      const term = $('#glTerm', sh.el).value.trim();
      const def = $('#glDef', sh.el).value.trim();
      if (!term) { toast('Scrivi la parola'); $('#glTerm', sh.el).focus(); return; }
      if (!def) { toast('Scrivi il significato'); $('#glDef', sh.el).focus(); return; }
      const dup = glossary().find(g => g.id !== e.id && g.term.trim().toLowerCase() === term.toLowerCase());
      if (dup) { toast(`“${dup.term}” è già nel glossario`); return; }
      const rec = entry || { id: uid(), kind: 'glossary', notebookId: '_glossary', created: Date.now() };
      Object.assign(rec, { term, def, nbId: $('#glNb', sh.el).value || '' });
      await saveLink(rec);
      toast(entry ? 'Parola aggiornata' : 'Aggiunta al glossario');
      sh.close(true);
    };
    setTimeout(() => $(e.term || prefill.term ? '#glDef' : '#glTerm', sh.el)?.focus(), 40);
  });
}
function showGlossaryEntry(id) {
  const g = state.links.find(l => l.id === id);
  if (!g) return;
  const sh = openSheet(`
    <h2>${esc(g.term)}</h2>
    ${g.nbId && nbById(g.nbId) ? `<p class="sheet-sub">${esc(nbById(g.nbId).name)}</p>` : ''}
    <div class="notes gl-def-full">${renderMd(g.def)}</div>
    <div class="modal-actions">
      <button class="btn ghost" type="button" data-g="edit">Modifica</button>
      <button class="btn primary" type="button" data-g="close">Chiudi</button>
    </div>`, { label: g.term });
  $('[data-g="close"]', sh.el).onclick = () => sh.close();
  $('[data-g="edit"]', sh.el).onclick = async () => { sh.close(); if (await glossarySheet(g)) { const y = scrollY; route(); scrollTo(0, y); } };
}
// Sottolinea a puntini la prima occorrenza di ogni parola del glossario
function markGlossary(root) {
  const list = glossary().filter(g => g.term.trim().length > 1);
  if (!list.length || !root) return;
  const byKey = new Map(list.map(g => [g.term.trim().toLowerCase(), g]));
  const pattern = [...byKey.keys()].sort((a, b) => b.length - a.length).map(escRe).join('|');
  let re;
  try { re = new RegExp(`(?<![\\p{L}\\p{N}])(${pattern})(?![\\p{L}\\p{N}])`, 'giu'); } catch { return; }
  const done = new Set();
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: n => (n.parentElement.closest('a, code, pre, mark.cz, .gl, button, .img-box') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT)
  });
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  for (const node of nodes) {
    const text = node.nodeValue;
    re.lastIndex = 0;
    let m;
    let last = 0;
    let hit = false;
    const frag = document.createDocumentFragment();
    while ((m = re.exec(text))) {
      const key = m[1].toLowerCase();
      if (done.has(key) || !byKey.has(key)) continue;
      done.add(key);
      hit = true;
      frag.append(text.slice(last, m.index));
      const span = document.createElement('span');
      span.className = 'gl';
      span.dataset.gl = byKey.get(key).id;
      span.tabIndex = 0;
      span.setAttribute('role', 'button');
      span.textContent = m[1];
      frag.append(span);
      last = m.index + m[1].length;
    }
    if (hit) { frag.append(text.slice(last)); node.replaceWith(frag); }
    if (done.size === byKey.size) break;
  }
}
function bindGlossaryClicks(root) {
  root.addEventListener('click', e => {
    const g = e.target.closest('.gl');
    if (!g) return;
    const sel = document.getSelection();
    if (sel && !sel.isCollapsed) return;
    showGlossaryEntry(g.dataset.gl);
  });
  root.addEventListener('keydown', e => { const g = e.target.closest?.('.gl'); if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); showGlossaryEntry(g.dataset.gl); } });
}
let glossaryQuery = '';
function viewGlossary() {
  const list = glossary();
  setView(`
    <header class="page-head">
      <div><h1>Glossario</h1><p class="lede">${list.length ? `${list.length} ${list.length === 1 ? 'parola' : 'parole'}. Negli appunti, in Leggi, le trovi sottolineate a puntini: toccale per il significato.` : 'Le parole particolari e il loro significato, tutte in un posto.'}</p></div>
      <button class="btn primary" data-act="add-gl">Aggiungi una parola</button>
    </header>
    ${list.length ? `<input type="search" class="input search" id="glQ" placeholder="Cerca una parola o un significato" aria-label="Cerca nel glossario" value="${esc(glossaryQuery)}"><div id="glList"></div>` : `
      <div class="empty"><p>Puoi aggiungere una parola da qui o selezionandola mentre leggi gli appunti.</p><button class="btn primary" data-act="add-gl">Aggiungi una parola</button></div>`}`);
  const draw = () => {
    const box = $('#glList');
    if (!box) return;
    const f = foldAccents(glossaryQuery.trim());
    const hits = list.filter(g => !f || foldAccents(g.term + ' ' + g.def).includes(f));
    const groups = [];
    hits.forEach(g => {
      const L = foldAccents(g.term).charAt(0).toUpperCase() || '#';
      let grp = groups.find(x => x.L === L);
      if (!grp) { grp = { L, items: [] }; groups.push(grp); }
      grp.items.push(g);
    });
    box.innerHTML = groups.map(grp => `
      <h2 class="sub gl-letter">${esc(grp.L)}</h2>
      <ul class="list">${grp.items.map(g => `
        <li><button type="button" class="row" data-gl-edit="${g.id}"><span class="row-main">
          <span class="row-title">${esc(g.term)}</span>
          <span class="row-sub gl-def">${esc(plainText(g.def, 180))}</span>
          ${g.nbId && nbById(g.nbId) ? `<span class="row-sub gl-nb">${esc(nbById(g.nbId).name)}</span>` : ''}
        </span></button></li>`).join('')}</ul>`).join('') || '<p class="hint">Nessuna parola trovata.</p>';
  };
  draw();
  $('#glQ')?.addEventListener('input', e => { glossaryQuery = e.target.value; draw(); });
  on('[data-act="add-gl"]', 'click', async () => { if (await glossarySheet()) route(); });
  $('#glList')?.addEventListener('click', async e => {
    const b = e.target.closest('[data-gl-edit]');
    if (b && await glossarySheet(state.links.find(l => l.id === b.dataset.glEdit))) route();
  });
}

/* Note cliniche */
let clinicQuery = '';
const clinicSyms = new Set();
// v3.54: note cliniche più ricche. Tutti i campi sono facoltativi: le note di prima
// restano come sono (il testo libero è il campo “Note”).
const CN_DX_KINDS = [['', '—'], ['clinica', 'Clinica'], ['laboratorio', 'Di laboratorio'], ['strumentale', 'Strumentale (imaging)'], ['istologica', 'Istologica'], ['mista', 'Clinica e strumentale']];
const cnVal = (n, k) => String((n && n[k]) || '').trim();
const cnFilled = (n, keys) => keys.some(k => cnVal(n, k));
function cnSearchLinks(title) {
  const q = encodeURIComponent(title);
  return [
    ['Orphanet', `https://www.google.com/search?q=site%3Aorpha.net+${q}`],
    ['MSD Manuals', `https://www.google.com/search?q=site%3Amsdmanuals.com%2Fit-it+${q}`],
    ['PubMed', `https://pubmed.ncbi.nlm.nih.gov/?term=${q}`],
    ['Linee guida', `https://www.google.com/search?q=linee+guida+${q}`]
  ];
}
/* ---------- v3.58: algoritmi nelle note cliniche ----------
   Si scrivono come un elenco con i rientri (un passo per riga, i rami rientrati
   sotto); “Sì: …”, “No: …” o “Se …: …” all’inizio di un ramo diventano
   l’etichetta della freccia. L’app li disegna come diagramma dall’alto in basso. */
function algoTree(md, title) {
  const tree = mdToMapTree(md, title || 'Algoritmo');
  // un solo passo di partenza: è lui la cima del diagramma
  if (tree.c && tree.c.length === 1 && !tree.n) return tree.c[0];
  return tree;
}
function algoSvg(md, title) {
  const root = algoTree(md, title);
  if (!root || !root.t) return '';
  const GX = 22, GY = 58, MAXW = 170;
  const lay = (n, depth) => {
    let t = String(n.t || '').trim();
    let edge = '';
    const m = t.match(/^((?:sì|si|no|se [^:]{1,40}|[<>≤≥=][^:]{0,20}|[^:]{1,32}))\s*:\s*(.+)$/i);
    if (depth > 0 && m && m[1].length <= 42) { edge = m[1].trim(); t = m[2].trim(); }
    const w = mapWrap(t || ' ', MAXW);
    const node = { t, edge, q: /\?\s*$/.test(t), lines: w.lines, w: Math.ceil(w.width) + 22, h: w.lines.length * 18 + 14, depth, kids: (n.c || []).map(k => lay(k, depth + 1)) };
    node.sub = node.kids.length ? Math.max(node.w, node.kids.reduce((a, k) => a + k.sub, 0) + GX * (node.kids.length - 1)) : node.w;
    return node;
  };
  const r = lay(root, 0);
  const rowH = [];
  const meas = n => { rowH[n.depth] = Math.max(rowH[n.depth] || 0, n.h); n.kids.forEach(meas); };
  meas(r);
  const rowY = [16];
  for (let d = 1; d < rowH.length; d++) rowY[d] = rowY[d - 1] + rowH[d - 1] + GY;
  const place = (n, left) => {
    n.x = left + n.sub / 2 - n.w / 2;
    n.y = rowY[n.depth];
    let x = left + (n.sub - (n.kids.reduce((a, k) => a + k.sub, 0) + GX * Math.max(0, n.kids.length - 1))) / 2;
    n.kids.forEach(k => { place(k, x); x += k.sub + GX; });
  };
  place(r, 16);
  const W = r.sub + 32, H = rowY[rowY.length - 1] + rowH[rowH.length - 1] + 20;
  const links = [], boxes = [];
  const walk = n => {
    n.kids.forEach(k => {
      const x1 = n.x + n.w / 2, y1 = n.y + n.h, x2 = k.x + k.w / 2, y2 = k.y;
      const my = (y1 + y2) / 2;
      links.push(`<path d="M${x1} ${y1}C${x1} ${my} ${x2} ${my} ${x2} ${y2 - 6}" marker-end="url(#algoArrow)"/>`);
      // l’etichetta sta subito sopra il riquadro a cui porta, larga al massimo quanto il suo spazio
      if (k.edge) {
        const room = Math.max(40, k.sub + GX - 6);
        let lab = k.edge;
        while (lab.length > 3 && lab.length * 6.6 + 16 > room) lab = lab.slice(0, -1);
        if (lab !== k.edge) lab = `${lab.trim()}…`;
        const lw = Math.min(room, lab.length * 6.6 + 16);
        links.push(`<g class="al-edge" transform="translate(${x2} ${y2 - 22})"><title>${esc(k.edge)}</title><rect x="${-lw / 2}" y="-10" width="${lw}" height="20" rx="10"/><text text-anchor="middle" y="4">${esc(lab)}</text></g>`);
      }
      walk(k);
    });
    boxes.push(`<g class="al-node ${n.q ? 'q' : ''} ${n.kids.length ? '' : 'end'} ${n.depth === 0 ? 'al-top' : ''}" transform="translate(${n.x} ${n.y})"><rect width="${n.w}" height="${n.h}" rx="${n.q ? 14 : 8}"/>${n.lines.map((l, i) => `<text x="${n.w / 2}" text-anchor="middle" y="${20 + i * 18}">${esc(l)}</text>`).join('')}</g>`);
  };
  walk(r);
  return `<div class="algo-scroll" data-w="${W}" title="Tocca per ingrandire o rimpicciolire"><svg class="algo-svg" viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;max-width:${W}px;min-width:${Math.round(W * 0.62)}px" role="img" aria-label="Algoritmo: ${esc(r.t)}"><defs><marker id="algoArrow" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z"/></marker></defs><g class="al-links">${links.join('')}</g>${boxes.join('')}</svg></div>`;
}
const ALGO_EXAMPLE = `- Sospetta embolia polmonare: Wells
  - Probabilità bassa o intermedia: D-dimero
    - Negativo: embolia esclusa
    - Positivo: angio-TC
  - Probabilità alta: angio-TC
    - Positiva: terapia anticoagulante
    - Negativa: cerca altre cause`;

function clinicSheet(entry = null, prefill = {}) {
  return new Promise(resolve => {
    const e = entry || {};
    // nota nuova da un PDF: fonte e articolo già pronti, e i loro gruppi aperti
    if (!entry && (prefill.sources || []).length) e.srcPre = '1';
    if (!entry && (prefill.papers || []).length) e.papers = prefill.papers.slice();
    const syms = e.symptoms || prefill.symptoms || [];
    const all = clinicalNotes();
    const known = [...new Set(all.flatMap(n => n.symptoms || []))].filter(s => !syms.includes(s)).slice(0, 16);
    const specs = [...new Set(all.map(n => n.specialty).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'it'));
    const sec = secById(e.sectionId || prefill.sectionId);
    let ddx = [...(e.ddx || [])];
    const ta = (id, label, val, rows = 2, ph = '') => `<label class="field"><span>${label}</span><textarea class="input" id="${id}" rows="${rows}" placeholder="${esc(ph)}">${esc(val || '')}</textarea></label>`;
    const inp = (id, label, val, ph = '') => `<label class="field"><span>${label}</span><input class="input" id="${id}" value="${esc(val || '')}" placeholder="${esc(ph)}"></label>`;
    const group = (title, keys, html) => `<details class="cn-group" ${cnFilled(e, keys) ? 'open' : ''}><summary>${title}</summary>${html}</details>`;
    const sh = openSheet(`
      <h2>${entry ? 'Modifica la nota clinica' : 'Nuova nota clinica'}</h2>
      ${sec ? `<p class="sheet-sub">Collegata a ${esc(sec.title)}</p>` : ''}
      <label class="field"><span>Quadro clinico o malattia</span><input class="input" id="cnTitle" value="${esc(e.title || prefill.title || '')}" placeholder="Es. Scompenso cardiaco sinistro"></label>
      <label class="field"><span>Sintomi e segni, separati da virgole</span><input class="input" id="cnSyms" value="${esc(syms.join(', '))}" placeholder="Es. dispnea, ortopnea, rantoli" autocomplete="off" autocapitalize="off"></label>
      ${known.length ? `<div class="tag-suggest" data-for="cnSyms"><span class="hint">Già usati:</span>${known.map(t => `<button type="button" class="tag" data-addtag="${esc(t)}">${esc(t)}</button>`).join('')}</div>` : ''}
      <div class="grid2">
        <label class="field"><span>Materia</span>${nbSelectHtml('cnNb', e.nbId || prefill.nbId || '')}</label>
        <label class="field"><span>Specialità di riferimento</span><input class="input" id="cnSpec" value="${esc(e.specialty || '')}" list="cnSpecs" placeholder="Es. Cardiologia"><datalist id="cnSpecs">${specs.map(x => `<option value="${esc(x)}">`).join('')}</datalist></label>
      </div>
      <p class="hint">Gli altri campi sono tutti facoltativi: aprili quando ti servono.</p>
      ${group('Epidemiologia', ['incidence', 'prevalence', 'epiAge', 'risk'], `
        <div class="grid2">${inp('cnInc1', 'Incidenza', e.incidence, 'Es. 1-2 casi ogni 1000 all’anno')}${inp('cnPrev', 'Prevalenza', e.prevalence, 'Es. 1-2% degli adulti')}</div>
        ${inp('cnAge', 'Età e sesso più colpiti', e.epiAge, 'Es. oltre i 65 anni, più negli uomini')}
        ${ta('cnRisk', 'Fattori di rischio', e.risk, 2)}
        ${inp('cnExempt', 'Codice di esenzione o malattia rara', e.exempt, 'Es. 0A02, RF0100')}`)}
      ${group('Diagnosi', ['dxKind', 'dxCriteria', 'dxFirst', 'dxSecond', 'dxGold'], `
        <label class="field"><span>La diagnosi è</span><select class="input" id="cnDxKind">${CN_DX_KINDS.map(([k, l]) => `<option value="${k}" ${e.dxKind === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        ${ta('cnCrit', 'Criteri diagnostici', e.dxCriteria, 3, 'Es. criteri di Framingham: …')}
        <div class="grid2">${ta('cnFirst', 'Esami di primo livello', e.dxFirst, 2, 'Es. ECG, BNP, Rx torace')}${ta('cnSecond', 'Esami di secondo livello', e.dxSecond, 2, 'Es. ecocardiogramma')}</div>
        ${inp('cnGold', 'Esame di riferimento (gold standard)', e.dxGold)}`)}
      ${group('Diagnosi differenziale', ['ddxText'], `
        <div class="tags" id="cnDdx"></div>
        <input type="search" class="input" id="cnDdxQ" placeholder="＋ Collega un’altra nota clinica: scrivi il nome" autocomplete="off">
        <ul class="list pick-list sp-link-res" id="cnDdxRes"></ul>
        ${ta('cnDdxText', 'Come distinguerle, o altre diagnosi da considerare', e.ddxText, 2)}`)}
      ${group('Decorso', ['complications', 'prognosis', 'staging'], `
        ${ta('cnCompl', 'Complicanze', e.complications, 2)}
        ${ta('cnStage', 'Stadiazione o classificazione', e.staging, 2, 'Es. classi NYHA')}
        ${ta('cnProg', 'Prognosi', e.prognosis, 2)}`)}
      ${group('Terapia', ['therapy'], ta('cnTher', 'Terapia, anche in Markdown', e.therapy, 4, 'Es. - prima linea: …'))}
      <details class="cn-group" ${(e.algos || []).length ? 'open' : ''}><summary>Algoritmi</summary>
        <p class="hint">Un passo per riga con il trattino; i rami vanno rientrati sotto il passo da cui partono. “Sì: …”, “No: …” o “Se …: …” all’inizio di un ramo diventano l’etichetta della freccia; una domanda (con il ?) diventa un rombo arrotondato.</p>
        <div id="cnAlgos"></div>
        <button class="btn sm ghost" type="button" data-algo-add>＋ Aggiungi un algoritmo</button>
      </details>
      <details class="cn-group" ${(e.papers || []).length ? 'open' : ''}><summary>Articoli</summary>
        <div class="tags" id="cnPapers"></div>
        <input type="search" class="input" id="cnPpQ" placeholder="＋ Collega un articolo della bibliografia: scrivi titolo, autore o tag" autocomplete="off">
        <ul class="list pick-list sp-link-res" id="cnPpRes"></ul>
        <p class="hint">Gli articoli si aggiungono in Articoli (dal DOI o dal PDF); qui li colleghi alla nota.</p>
      </details>
      <details class="cn-group" ${(e.images || []).length ? 'open' : ''}><summary>Immagini</summary>
        <p class="hint">Algoritmi, tabelle o schemi trovati in giro, anche screenshot dai social: caricali qui. La fonte di ogni immagine la puoi aggiungere anche dopo.</p>
        <div class="cn-imgs" id="cnImgs"></div>
        <button class="btn sm ghost" type="button" data-cnimg-add>＋ Aggiungi foto</button>
      </details>
      ${group('Note', ['body'], ta('cnBody', 'Note libere', e.body || prefill.body, 4))}
      ${group('Link e fonti', ['links', 'srcPre'], `
        ${ta('cnLinks', 'Link utili, uno per riga (anche “Nome | indirizzo”)', (e.links || []).join('\n'), 2, 'Orphanet | https://www.orpha.net/…')}
        <label class="field"><span>Fonti, una per riga</span><textarea class="input" id="cnSrc" rows="2" placeholder="Harrison, cap. 270">${esc((sourcesOf(e).length ? sourcesOf(e) : prefill.sources || []).join('\n'))}</textarea></label>`)}
      <label class="check"><input type="checkbox" id="cnIncChk" ${e.incomplete ? 'checked' : ''}><span>Incompleta</span></label>
      <label class="field" id="cnIncBox" ${e.incomplete ? '' : 'hidden'}><span>Cosa manca? Facoltativo</span><input class="input" id="cnIncNote" value="${esc(e.incomplete?.note || '')}" placeholder="Es. manca la terapia"></label>
      <div class="modal-actions">
        ${entry ? '<button class="btn ghost danger" type="button" data-cn-act="del">Elimina</button>' : ''}
        <button class="btn ghost" type="button" data-cn-act="no">Annulla</button>
        <button class="btn primary" type="button" data-cn-act="ok">Salva</button>
      </div>`, { label: 'Nota clinica', onClose: resolve });
    bindTagField(sh.el, 'cnSyms');
    // v3.70: articoli collegati
    let pps = [...(e.papers || prefill.papers || [])].filter(id => paperById(id));
    const drawPps = () => { $('#cnPapers', sh.el).innerHTML = pps.map(paperById).filter(Boolean).map(p => `<span class="tag">${esc(p.title.slice(0, 70))}${p.title.length > 70 ? '…' : ''} <button type="button" class="tag-x" data-unpp="${p.id}" aria-label="Scollega">×</button></span>`).join('') || '<span class="hint">Nessun articolo collegato.</span>'; };
    drawPps();
    $('#cnPpQ', sh.el).addEventListener('input', ev => {
      const f = foldAccents(ev.target.value.trim());
      const hits = f ? papers().filter(p => !pps.includes(p.id) && foldAccents(`${p.title} ${p.authors} ${tagsOf(p).join(' ')} ${p.year}`).includes(f)).slice(0, 8) : [];
      $('#cnPpRes', sh.el).innerHTML = hits.map(p => `<li><button type="button" class="row" data-addpp="${p.id}"><span class="row-main"><span class="row-title">${esc(p.title)}</span><span class="row-sub">${esc([authorsShort(p), p.journal, p.year].filter(Boolean).join(' · '))}</span></span></button></li>`).join('') || (f ? '<li class="hint">Nessun articolo trovato.</li>' : '');
    });
    sh.el.addEventListener('click', ev => {
      const a = ev.target.closest('[data-addpp]');
      if (a) { pps.push(a.dataset.addpp); drawPps(); $('#cnPpQ', sh.el).value = ''; $('#cnPpRes', sh.el).innerHTML = ''; return; }
      const u = ev.target.closest('[data-unpp]');
      if (u) { pps = pps.filter(x => x !== u.dataset.unpp); drawPps(); }
    });
    // v3.69: immagini della nota, ognuna con didascalia e fonte
    let imgs = (e.images || []).map(x => ({ ...x }));
    const readImgs = () => $$('.cn-img', sh.el).forEach(box => { const x = imgs[+box.dataset.ii]; if (!x) return; x.cap = $('[data-icap]', box).value.trim(); x.src = $('[data-isrc]', box).value.trim(); });
    const drawImgs = () => {
      $('#cnImgs', sh.el).innerHTML = imgs.map((x, i) => `<div class="cn-img" data-ii="${i}">
        <img class="nb-img" data-img="${esc(x.id)}" alt="">
        <div class="cn-img-f">
          <input class="input" data-icap value="${esc(x.cap || '')}" placeholder="Didascalia, es. Algoritmo della sincope" aria-label="Didascalia">
          <input class="input" data-isrc value="${esc(x.src || '')}" placeholder="Fonte: link, account o libro (anche dopo)" aria-label="Fonte">
        </div>
        <button class="btn sm ghost" type="button" data-idel="${i}" aria-label="Togli l’immagine">✕</button></div>`).join('');
    };
    drawImgs();
    sh.el.addEventListener('click', async ev => {
      if (ev.target.closest('[data-cnimg-add]')) {
        const files = await chooseImageFiles();
        if (!files.length) return;
        readImgs();
        for (const f of files) {
          try { imgs.push({ id: (await saveImage(await compressImage(f, { max: 2200, quality: 0.86 }), '_clinical')).id, cap: '', src: '' }); }
          catch (err) { toast(`${f.name}: ${err.message}`, 'err'); }
        }
        drawImgs();
        return;
      }
      const d = ev.target.closest('[data-idel]');
      if (d) { readImgs(); imgs.splice(+d.dataset.idel, 1); drawImgs(); }
    });
    let algos = (e.algos || []).map(a => ({ ...a }));
    const drawAlgos = () => {
      $('#cnAlgos', sh.el).innerHTML = algos.map((a, i) => `<div class="cn-algo" data-ai="${i}">
        <div class="cn-algo-head"><input class="input" data-af="t" value="${esc(a.t || '')}" placeholder="Titolo, es. Algoritmo diagnostico" aria-label="Titolo dell’algoritmo"><button class="btn sm ghost" type="button" data-algo-del="${i}" aria-label="Togli l’algoritmo">✕</button></div>
        <textarea class="input algo-ta" data-af="md" rows="7" spellcheck="false" placeholder="${esc(ALGO_EXAMPLE)}">${esc(a.md || '')}</textarea>
        <div class="algo-prev" aria-live="polite">${a.md ? algoSvg(a.md, a.t) : ''}</div></div>`).join('');
    };
    const readAlgos = () => $$('.cn-algo', sh.el).forEach(box => { const a = algos[+box.dataset.ai]; $$('[data-af]', box).forEach(i => { a[i.dataset.af] = i.value; }); });
    drawAlgos();
    $('#cnAlgos', sh.el).addEventListener('input', ev => {
      const box = ev.target.closest('.cn-algo');
      if (!box) return;
      readAlgos();
      const a = algos[+box.dataset.ai];
      clearTimeout(box._t);
      box._t = setTimeout(() => { $('.algo-prev', box).innerHTML = a.md.trim() ? algoSvg(a.md, a.t) : ''; }, 250);
    });
    // nell’area dell’algoritmo, Tab rientra di un livello (Maiusc+Tab torna indietro)
    $('#cnAlgos', sh.el).addEventListener('keydown', ev => {
      if (ev.key !== 'Tab' || !ev.target.classList.contains('algo-ta')) return;
      ev.preventDefault();
      const ta = ev.target, s0 = ta.selectionStart, e0 = ta.selectionEnd;
      const start = ta.value.lastIndexOf('\n', s0 - 1) + 1;
      const end = ta.value.indexOf('\n', e0); const stop = end < 0 ? ta.value.length : end;
      const block = ta.value.slice(start, stop);
      const out = ev.shiftKey ? block.replace(/^ {1,2}/gm, '') : block.replace(/^/gm, '  ');
      ta.setRangeText(out, start, stop, 'select');
      if (s0 === e0) { const d = out.length - block.length; ta.setSelectionRange(Math.max(start, s0 + (ev.shiftKey ? Math.max(d, -2) : 2)), Math.max(start, s0 + (ev.shiftKey ? Math.max(d, -2) : 2))); }
      ta.dispatchEvent(new Event('input', { bubbles: true }));
    });
    sh.el.addEventListener('click', ev => {
      if (ev.target.closest('[data-algo-add]')) { readAlgos(); algos.push({ t: algos.length ? '' : 'Algoritmo diagnostico', md: '' }); drawAlgos(); $$('.cn-algo .algo-ta', sh.el).pop()?.focus(); return; }
      const d = ev.target.closest('[data-algo-del]');
      if (d) { readAlgos(); algos.splice(+d.dataset.algoDel, 1); drawAlgos(); }
    });
    const drawDdx = () => {
      $('#cnDdx', sh.el).innerHTML = ddx.map(id => all.find(n => n.id === id)).filter(Boolean).map(n => `<span class="tag">${esc(n.title)} <button type="button" class="tag-x" data-unddx="${n.id}" aria-label="Togli ${esc(n.title)}">×</button></span>`).join('') || '<span class="hint">Nessuna nota collegata.</span>';
    };
    drawDdx();
    $('#cnDdxQ', sh.el).addEventListener('input', ev => {
      const f = foldAccents(ev.target.value.trim());
      const hits = f ? all.filter(n => n.id !== e.id && !ddx.includes(n.id) && foldAccents(`${n.title} ${(n.symptoms || []).join(' ')}`).includes(f)).slice(0, 8) : [];
      $('#cnDdxRes', sh.el).innerHTML = hits.map(n => `<li><button type="button" class="row" data-addddx="${n.id}"><span class="row-main"><span class="row-title">${esc(n.title)}</span><span class="row-sub">${esc((n.symptoms || []).slice(0, 5).join(', '))}</span></span></button></li>`).join('') || (f ? '<li class="hint">Nessuna nota con questo nome: creala dopo e collegala.</li>' : '');
    });
    sh.el.addEventListener('click', ev => {
      const a = ev.target.closest('[data-addddx]');
      if (a) { ddx.push(a.dataset.addddx); drawDdx(); $('#cnDdxQ', sh.el).value = ''; $('#cnDdxRes', sh.el).innerHTML = ''; return; }
      const r = ev.target.closest('[data-unddx]');
      if (r) { ddx = ddx.filter(x => x !== r.dataset.unddx); drawDdx(); }
    });
    $('#cnIncChk', sh.el).addEventListener('change', ev => { $('#cnIncBox', sh.el).hidden = !ev.target.checked; });
    $('[data-cn-act="no"]', sh.el).onclick = () => sh.close(false);
    const del = $('[data-cn-act="del"]', sh.el);
    if (del) del.onclick = async () => {
      if (!(await modal({ title: 'Eliminare la nota clinica?', text: `“${entry.title}” sparisce su tutti i tuoi dispositivi.`, confirm: 'Elimina', danger: true }))) return;
      await removeRecords([{ store: 'links', rec: entry }]);
      toast('Nota clinica eliminata');
      sh.close(true);
    };
    $('[data-cn-act="ok"]', sh.el).onclick = async () => {
      const title = $('#cnTitle', sh.el).value.trim();
      if (!title) { toast('Scrivi il quadro clinico'); $('#cnTitle', sh.el).focus(); return; }
      const rec = entry || { id: uid(), kind: 'clinical', notebookId: '_clinical', created: Date.now(), sectionId: prefill.sectionId || '' };
      const v = id => $(id, sh.el).value.trim();
      Object.assign(rec, {
        title, symptoms: parseTags($('#cnSyms', sh.el).value), nbId: $('#cnNb', sh.el).value || '', specialty: v('#cnSpec'),
        incidence: v('#cnInc1'), prevalence: v('#cnPrev'), epiAge: v('#cnAge'), risk: v('#cnRisk'), exempt: v('#cnExempt'),
        dxKind: $('#cnDxKind', sh.el).value, dxCriteria: v('#cnCrit'), dxFirst: v('#cnFirst'), dxSecond: v('#cnSecond'), dxGold: v('#cnGold'),
        ddx, ddxText: v('#cnDdxText'),
        complications: v('#cnCompl'), staging: v('#cnStage'), prognosis: v('#cnProg'),
        therapy: v('#cnTher'), body: v('#cnBody'),
        images: (readImgs(), imgs.map(x => ({ id: x.id, cap: x.cap || '', src: x.src || '' }))),
        papers: pps,
        algos: ($$('.cn-algo', sh.el).forEach(box => { const a = algos[+box.dataset.ai]; $$('[data-af]', box).forEach(i => { a[i.dataset.af] = i.value; }); }), algos.filter(a => String(a.md || '').trim()).map(a => ({ t: String(a.t || '').trim(), md: a.md }))),
        links: $('#cnLinks', sh.el).value.split('\n').map(x => x.trim()).filter(Boolean)
      });
      rec.sources = $('#cnSrc', sh.el).value.split('\n').map(x => x.trim()).filter(Boolean);
      if ($('#cnIncChk', sh.el).checked) rec.incomplete = { note: v('#cnIncNote'), since: rec.incomplete?.since || todayStr() };
      else delete rec.incomplete;
      await saveLink(rec);
      // la diagnosi differenziale vale nei due sensi: la aggiungo anche alle note collegate
      for (const id of ddx) {
        const o = all.find(n => n.id === id);
        if (o && !(o.ddx || []).includes(rec.id)) { o.ddx = [...(o.ddx || []), rec.id]; await saveLink(o); }
      }
      toast(entry ? 'Nota clinica aggiornata' : 'Nota clinica salvata');
      sh.close(true);
    };
    setTimeout(() => $(e.title || prefill.title ? '#cnSyms' : '#cnTitle', sh.el)?.focus(), 40);
  });
}
function showClinicNote(id) {
  const n = state.links.find(l => l.id === id);
  if (!n) return;
  const sec = secById(n.sectionId);
  const md = k => (cnVal(n, k) ? renderMd(n[k]) : '');
  const row = (label, html) => (html ? `<div class="cn-row"><h3>${label}</h3><div class="notes">${html}</div></div>` : '');
  const ddxNotes = (n.ddx || []).map(x => state.links.find(l => l.id === x && l.kind === 'clinical')).filter(Boolean);
  const mine = new Set((n.symptoms || []).map(foldAccents));
  const linkHtml = t => { const m = t.match(/^(.*?)\s*\|\s*(https?:\/\/\S+)$/); return m ? `<a href="${esc(m[2])}" target="_blank" rel="noopener">${esc(m[1] || m[2])}</a>` : sourceLineHtml(t); };
  const epi = [['Incidenza', n.incidence], ['Prevalenza', n.prevalence], ['Chi colpisce', n.epiAge], ['Esenzione', n.exempt]].filter(x => cnVal({ v: x[1] }, 'v'));
  const sh = openSheet(`
    <h2>${esc(n.title)}</h2>
    <p class="sheet-sub">${esc([n.specialty, n.nbId && nbById(n.nbId) ? nbById(n.nbId).name : ''].filter(Boolean).join(' · '))}</p>
    ${(n.symptoms || []).length ? `<div class="tags sym-tags">${n.symptoms.map(s => `<span class="tag sym">${esc(s)}</span>`).join('')}</div>` : ''}
    ${n.incomplete ? `<p class="inc-line">⚠ Incompleta${incompleteNote(n) ? `: ${esc(incompleteNote(n))}` : ''}</p>` : ''}
    <div class="cn-view">
      ${epi.length || cnVal(n, 'risk') ? `<div class="cn-row"><h3>Epidemiologia</h3>${epi.length ? `<dl class="cn-dl">${epi.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>` : ''}${cnVal(n, 'risk') ? `<div class="notes"><p><strong>Fattori di rischio</strong></p>${renderMd(n.risk)}</div>` : ''}</div>` : ''}
      ${cnFilled(n, ['dxKind', 'dxCriteria', 'dxFirst', 'dxSecond', 'dxGold']) ? `<div class="cn-row"><h3>Diagnosi${n.dxKind ? ` <span class="pill soft">${esc(CN_DX_KINDS.find(k => k[0] === n.dxKind)?.[1] || '')}</span>` : ''}</h3>
        ${cnVal(n, 'dxCriteria') ? `<div class="notes"><p><strong>Criteri</strong></p>${md('dxCriteria')}</div>` : ''}
        ${cnVal(n, 'dxFirst') || cnVal(n, 'dxSecond') ? `<div class="grid2 cn-exams">${cnVal(n, 'dxFirst') ? `<div class="notes"><p><strong>Primo livello</strong></p>${md('dxFirst')}</div>` : ''}${cnVal(n, 'dxSecond') ? `<div class="notes"><p><strong>Secondo livello</strong></p>${md('dxSecond')}</div>` : ''}</div>` : ''}
        ${cnVal(n, 'dxGold') ? `<p><strong>Esame di riferimento:</strong> ${esc(n.dxGold)}</p>` : ''}</div>` : ''}
      ${ddxNotes.length || cnVal(n, 'ddxText') ? `<div class="cn-row"><h3>Diagnosi differenziale</h3>
        ${ddxNotes.length ? `<ul class="cn-ddx">${ddxNotes.map(o => { const shared = (o.symptoms || []).filter(s => mine.has(foldAccents(s))); const only = (o.symptoms || []).filter(s => !mine.has(foldAccents(s))); return `<li><button type="button" class="link-btn" data-cnopen="${o.id}">${esc(o.title)}</button>${shared.length ? `<small> · in comune: ${esc(shared.join(', '))}</small>` : ''}${only.length ? `<small> · solo lì: ${esc(only.slice(0, 4).join(', '))}</small>` : ''}</li>`; }).join('')}</ul>` : ''}
        ${md('ddxText') ? `<div class="notes">${md('ddxText')}</div>` : ''}</div>` : ''}
      ${row('Complicanze', md('complications'))}
      ${row('Stadiazione', md('staging'))}
      ${row('Prognosi', md('prognosis'))}
      ${row('Terapia', md('therapy'))}
      ${(n.algos || []).map(a => `<div class="cn-row"><h3>${esc(a.t || 'Algoritmo')}</h3>${algoSvg(a.md, a.t)}</div>`).join('')}
      ${(n.papers || []).map(paperById).filter(Boolean).length ? `<div class="cn-row"><h3>Articoli</h3><ul class="cn-papers">${(n.papers || []).map(paperById).filter(Boolean).map(p => `<li><a href="#/papers/${p.id}" data-g="pp">${p.star ? '★ ' : ''}${esc(p.title)}</a><small> · ${esc([authorsShort(p, 1), p.journal, p.year].filter(Boolean).join(' · '))}${p.status === 'read' ? '' : ` · ${esc(PAPER_STATUS.find(s => s[0] === (p.status || 'todo'))[1].toLowerCase())}`}</small></li>`).join('')}</ul></div>` : ''}
      ${clipsForNote(n).length ? `<div class="cn-row"><h3>Dalla Raccolta</h3>${clipStrip(clipsForNote(n), `#/raccolta/cn/${n.id}`)}</div>` : ''}
      ${(n.images || []).length ? `<div class="cn-row"><h3>Immagini</h3><div class="cn-gal">${n.images.map(x => `<figure class="cn-fig"><img class="nb-img" data-img="${esc(x.id)}" alt="${esc(x.cap || '')}" title="Tocca per ingrandire">${x.cap || x.src ? `<figcaption>${esc(x.cap || '')}${x.src ? `<span class="cn-src">Fonte: ${/^https?:\/\//.test(x.src) ? `<a href="${esc(x.src)}" target="_blank" rel="noopener">${esc(x.src.replace(/^https?:\/\/(www\.)?/, '').slice(0, 60))}</a>` : esc(x.src)}</span>` : '<span class="cn-src muted-inline">fonte da aggiungere</span>'}</figcaption>` : ''}</figure>`).join('')}</div></div>` : ''}
      ${row('Note', md('body'))}
    </div>
    ${labExams().some(x => (x.clinic || []).includes(n.id)) ? `<div class="fonti fonti-mini"><h3>Esami di laboratorio</h3><div class="tags">${labExams().filter(x => (x.clinic || []).includes(n.id)).map(x => `<a class="tag" href="#/lab/${x.id}" data-g="lab">${esc(x.name)}</a>`).join('')}</div></div>` : ''}
    ${(n.links || []).length ? `<div class="fonti fonti-mini"><h3>Link</h3><ul class="fonti-list">${n.links.map(t => `<li>${linkHtml(t)}</li>`).join('')}</ul></div>` : ''}
    <div class="fonti fonti-mini"><h3>Cerca su</h3><div class="inline">${cnSearchLinks(n.title).map(([l, u]) => `<a class="btn sm ghost" href="${u}" target="_blank" rel="noopener">${l}</a>`).join('')}</div></div>
    ${sourcesOf(n).length ? `<div class="fonti fonti-mini"><h3>Fonti</h3><ol class="fonti-list">${sourcesOf(n).map(t => `<li>${sourceLineHtml(t)}</li>`).join('')}</ol></div>` : ''}
    ${sec ? `<p class="source">Dalla sezione <a href="#/sec/${sec.id}" data-g="go">${esc(sec.title)}</a></p>` : ''}
    <div class="modal-actions">
      <button class="btn ghost" type="button" data-g="edit">Modifica</button>
      <button class="btn primary" type="button" data-g="close">Chiudi</button>
    </div>`, { label: n.title });
  $('[data-g="close"]', sh.el).onclick = () => sh.close();
  const go2 = $('[data-g="go"]', sh.el);
  if (go2) go2.onclick = () => sh.close();
  $$('[data-g="lab"], [data-g="pp"], .clip-strip a', sh.el).forEach(a => { a.onclick = () => sh.close(); });
  $$('[data-cnopen]', sh.el).forEach(b => { b.onclick = () => { sh.close(); setTimeout(() => showClinicNote(b.dataset.cnopen), 0); }; });
  // un tocco su un’immagine la ingrandisce dentro la nota, un altro la rimpicciolisce
  $$('.cn-fig img', sh.el).forEach(img => img.addEventListener('click', () => img.closest('.cn-fig').classList.toggle('big')));
  // un tocco sul diagramma lo mostra a grandezza piena (si scorre), un altro lo rimette nella finestra
  $$('.algo-scroll', sh.el).forEach(box => box.addEventListener('click', () => {
    const svg = $('svg', box);
    const big = box.classList.toggle('big');
    svg.style.width = big ? `${box.dataset.w}px` : '100%';
    svg.style.maxWidth = big ? 'none' : `${box.dataset.w}px`;
  }));
  $('[data-g="edit"]', sh.el).onclick = async () => { sh.close(); if (await clinicSheet(n)) route(); };
}
let clinicSpec = '';
function viewClinic(p1) {
  if (p1 === 'quiz') return viewClinicQuiz();
  const notes = clinicalNotes();
  const symCount = new Map();
  notes.forEach(n => (n.symptoms || []).forEach(s => symCount.set(s, (symCount.get(s) || 0) + 1)));
  [...clinicSyms].forEach(s => { if (!symCount.has(s)) clinicSyms.delete(s); });
  const topSyms = [...symCount.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 40);
  const specs = [...new Set(notes.map(n => n.specialty).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'it'));
  if (clinicSpec && !specs.includes(clinicSpec)) clinicSpec = '';
  setView(`
    <header class="page-head">
      <div><h1>Note cliniche</h1><p class="lede">I quadri clinici di tutte le materie. Scrivi più sintomi separati da virgole: in cima le malattie che ne hanno di più.</p></div>
      <button class="btn primary" data-act="add-cn">Nuova nota clinica</button>
    </header>
    <nav class="tabs" aria-label="Note cliniche"><a href="#/clinic" class="tab on" aria-current="page">Note${notes.length ? ` (${notes.length})` : ''}</a><a href="#/clinic/quiz" class="tab">Diagnosi differenziale</a></nav>
    ${notes.length ? `
      <input type="search" class="input search" id="cnQ" placeholder="Es. febbre, tosse, dolore toracico" aria-label="Cerca nelle note cliniche" value="${esc(clinicQuery)}">
      ${specs.length ? `<div class="tag-cloud" aria-label="Specialità">${specs.map(x => `<button type="button" class="tag ${clinicSpec === x ? 'on' : ''}" data-spec="${esc(x)}" aria-pressed="${clinicSpec === x}">${esc(x)}</button>`).join('')}</div>` : ''}
      ${topSyms.length ? `<div class="tag-cloud" id="cnSym" aria-label="Aggiungi un sintomo alla ricerca">${topSyms.map(([s, n]) => `<button type="button" class="tag sym ${clinicSyms.has(s) ? 'on' : ''}" data-sym="${esc(s)}" aria-pressed="${clinicSyms.has(s)}">${esc(s)} <small>${n}</small></button>`).join('')}</div>` : ''}
      <div id="cnList"></div>` : `
      <div class="empty"><p>Scrivi una nota da qui, oppure seleziona del testo mentre leggi una sezione e tocca “Nota clinica”.</p><button class="btn primary" data-act="add-cn">Nuova nota clinica</button></div>`}`);
  const draw = () => {
    const box = $('#cnList');
    if (!box) return;
    // ogni sintomo scritto (o toccato) conta: in cima le note che ne hanno di più
    const phrases = [...new Set([...clinicQuery.split(',').map(x => foldAccents(x).trim()).filter(Boolean), ...[...clinicSyms].map(foldAccents)])];
    const scored = notes.filter(n => !clinicSpec || n.specialty === clinicSpec).map(n => {
      const syms = (n.symptoms || []).map(foldAccents);
      const text = foldAccents([n.body, n.dxCriteria, n.therapy, n.complications, n.ddxText].filter(Boolean).join(' '));
      let score = 0, hit = 0;
      for (const t of phrases) {
        const best = syms.includes(t) ? 4 : syms.some(s => s.includes(t) || t.includes(s)) ? 3 : foldAccents(n.title).includes(t) ? 2.5 : text.includes(t) ? 1 : 0;
        if (best) { hit++; score += best; }
      }
      return phrases.length && !hit ? null : { n, score, hit };
    }).filter(Boolean).sort((a, b) => b.hit - a.hit || b.score - a.score || a.n.title.localeCompare(b.n.title));
    const many = phrases.length > 1;
    box.innerHTML = scored.length ? `<ul class="list">${scored.map(({ n, hit }) => `
      <li><button type="button" class="row" data-cn="${n.id}"><span class="row-main">
        <span class="row-title">${esc(n.title)}${many ? ` <span class="pill ${hit === phrases.length ? 'due' : 'soft'}">${hit}/${phrases.length}</span>` : ''}</span>
        ${[n.specialty, n.nbId && nbById(n.nbId) ? nbById(n.nbId).name : ''].filter(Boolean).length ? `<span class="row-sub">${esc([n.specialty, n.nbId && nbById(n.nbId) ? nbById(n.nbId).name : ''].filter(Boolean).join(' · '))}</span>` : ''}
        ${(n.symptoms || []).length ? `<span class="tags">${n.symptoms.map(s => `<span class="tag sym ${phrases.some(t => { const f = foldAccents(s); return f === t || f.includes(t) || t.includes(f); }) ? 'on' : ''}">${esc(s)}</span>`).join('')}</span>` : ''}
      </span></button></li>`).join('')}</ul>` : '<p class="hint">Nessuna nota corrisponde alla ricerca.</p>';
  };
  draw();
  $('#cnQ')?.addEventListener('input', e => { clinicQuery = e.target.value; draw(); });
  on('[data-sym]', 'click', e => {
    const s = e.currentTarget.dataset.sym;
    if (clinicSyms.has(s)) clinicSyms.delete(s); else clinicSyms.add(s);
    e.currentTarget.classList.toggle('on', clinicSyms.has(s));
    e.currentTarget.setAttribute('aria-pressed', clinicSyms.has(s));
    draw();
  });
  on('[data-spec]', 'click', e => { const x = e.currentTarget.dataset.spec; clinicSpec = clinicSpec === x ? '' : x; $$('[data-spec]').forEach(b => { b.classList.toggle('on', b.dataset.spec === clinicSpec); b.setAttribute('aria-pressed', b.dataset.spec === clinicSpec); }); draw(); });
  on('[data-act="add-cn"]', 'click', async () => { if (await clinicSheet()) route(); });
  $('#cnList')?.addEventListener('click', e => { const b = e.target.closest('[data-cn]'); if (b) showClinicNote(b.dataset.cn); });
}

/* ---------- Allenamento di diagnosi differenziale ----------
   Dai sintomi alla malattia, con distrattori scelti tra le note che hanno
   sintomi in comune; dopo la risposta vedi cosa distingue le opzioni. */
const ddxState = { mode: 'guess', spec: '', ok: 0, wrong: 0, idk: 0, done: 0 };
const shuffle = a => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
function viewClinicQuiz() {
  const notes = clinicalNotes().filter(n => (n.symptoms || []).length >= 2);
  const specs = [...new Set(notes.map(n => n.specialty).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'it'));
  const withDdx = clinicalNotes().filter(n => (n.ddx || []).some(id => clinicalNotes().some(o => o.id === id)));
  setView(`
    <header class="page-head"><div><h1>Diagnosi differenziale</h1><p class="lede">Allenati a ragionare come al letto del paziente, con le tue note cliniche.</p></div></header>
    <nav class="tabs" aria-label="Note cliniche"><a href="#/clinic" class="tab">Note (${clinicalNotes().length})</a><a href="#/clinic/quiz" class="tab on" aria-current="page">Diagnosi differenziale</a></nav>
    <div class="pc-tools">
      <div class="seg" role="radiogroup" aria-label="Esercizio">
        <button type="button" role="radio" data-dm="guess" aria-checked="${ddxState.mode === 'guess'}">Dai sintomi alla diagnosi</button>
        <button type="button" role="radio" data-dm="ddx" aria-checked="${ddxState.mode === 'ddx'}" ${withDdx.length ? '' : 'disabled title="Collega prima delle note nella loro diagnosi differenziale"'}>Cosa entra in diagnosi differenziale</button>
      </div>
      ${specs.length ? `<label class="field"><span>Specialità</span><select class="input" id="dxSpec"><option value="">Tutte</option>${specs.map(x => `<option ${ddxState.spec === x ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></label>` : ''}
    </div>
    <div id="dxBox"></div>
  `);
  $$('[data-dm]').forEach(b => b.addEventListener('click', () => { if (b.disabled) return; ddxState.mode = b.dataset.dm; route(); }));
  $('#dxSpec')?.addEventListener('change', e => { ddxState.spec = e.target.value; next(); });
  const box = $('#dxBox');
  const pool = () => notes.filter(n => !ddxState.spec || n.specialty === ddxState.spec);
  const scoreHtml = () => (ddxState.done ? `Finora (${ddxState.done}): <span class="dq-st-ok">✓ ${ddxState.ok} ${ddxState.ok === 1 ? 'esatta' : 'esatte'}</span> · <span class="dq-st-ko">✗ ${ddxState.wrong} ${ddxState.wrong === 1 ? 'sbagliata' : 'sbagliate'}</span> · <span class="dq-st-idk">? ${ddxState.idk} non so</span>` : '');
  const paintScore = () => { const el = $('#dxScore', box); if (el) { el.innerHTML = scoreHtml(); el.hidden = !ddxState.done; } };
  const next = () => {
    if (ddxState.mode === 'ddx') return nextDdx();
    const p = pool();
    if (p.length < 4) { box.innerHTML = `<div class="empty"><p>Servono almeno 4 note cliniche con 2 o più sintomi${ddxState.spec ? ' in questa specialità' : ''} (ora ${p.length}). Più note scrivi, più l’esercizio è difficile.</p><a class="btn primary" href="#/clinic">Vai alle note</a></div>`; return; }
    // scelgo una nota e i sintomi da mostrare in modo che, tra le opzioni, solo lei li spieghi tutti
    const symSet = n => new Set((n.symptoms || []).map(foldAccents));
    let target = null, shown = [], others = [];
    for (const cand of shuffle(p)) {
      const k = Math.min(cand.symptoms.length, Math.max(2, Math.min(4, Math.ceil(cand.symptoms.length * 0.7))));
      let pick = shuffle(cand.symptoms).slice(0, k);
      // se qualche altra nota ha tutti questi sintomi, ne aggiungo finché non è più così (o li ho usati tutti)
      const coversAll = (n, list) => list.every(s => symSet(n).has(foldAccents(s)));
      for (const extra of shuffle(cand.symptoms.filter(s => !pick.includes(s)))) {
        if (!p.some(n => n.id !== cand.id && coversAll(n, pick))) break;
        pick.push(extra);
      }
      const fs = new Set(pick.map(foldAccents));
      const valid = p.filter(n => n.id !== cand.id && !coversAll(n, pick))
        .map(n => ({ n, common: (n.symptoms || []).filter(x => fs.has(foldAccents(x))).length + ((cand.ddx || []).includes(n.id) ? 2 : 0) }))
        .sort((a, b) => b.common - a.common || Math.random() - 0.5).slice(0, 3).map(x => x.n);
      if (valid.length === 3) { target = cand; shown = pick; others = valid; break; }
    }
    if (!target) { box.innerHTML = '<div class="empty"><p>Le note hanno sintomi troppo simili per fare domande giuste: aggiungi a ogni nota i segni che la distinguono dalle altre.</p><a class="btn primary" href="#/clinic">Vai alle note</a></div>'; return; }
    const fs = new Set(shown.map(foldAccents));
    const opts = shuffle([target, ...others]);
    box.innerHTML = `
      <div class="lab-q">
        <p class="hint">Un paziente si presenta con:</p>
        <div class="tags dx-syms">${shown.map(s => `<span class="tag sym on">${esc(s)}</span>`).join('')}</div>
        <p class="lab-q-t">Qual è la diagnosi più probabile?</p>
        <div class="dx-opts">${opts.map(o => `<button type="button" class="btn dx-opt" data-dxo="${o.id}">${esc(o.title)}</button>`).join('')}</div>
        <div class="dq-idk-row"><button type="button" class="btn sm ghost dq-idk-btn" data-dxidk>? Non so</button></div>
        <div id="dxWhy"></div>
        <p class="hint dq-inline-stats" id="dxScore" ${ddxState.done ? '' : 'hidden'}>${scoreHtml()}</p>
      </div>`;
    const resolve = pickedId => {
      const optsEl = box.querySelector('.dx-opts');
      if (!optsEl || optsEl.dataset.done) return;
      optsEl.dataset.done = '1';
      const isIdk = pickedId === null;
      const right = !isIdk && pickedId === target.id;
      ddxState.done++;
      if (right) ddxState.ok++;
      else if (isIdk) ddxState.idk++;
      else ddxState.wrong++;
      $$('[data-dxo]', box).forEach(x => { x.disabled = true; x.classList.toggle('ok', x.dataset.dxo === target.id); x.classList.toggle('ko', !isIdk && x.dataset.dxo === pickedId && !right); });
      const idkRow = $('.dq-idk-row', box);
      if (idkRow) idkRow.hidden = true;
      const why = opts.map(o => {
        const os = new Set((o.symptoms || []).map(foldAccents));
        const fits = shown.filter(s => os.has(foldAccents(s)));
        const miss = shown.filter(s => !os.has(foldAccents(s)));
        return `<li><button type="button" class="link-btn" data-cnopen="${o.id}">${esc(o.title)}</button>${o.id === target.id ? ' ✓' : ''}: ${fits.length ? `spiega ${esc(fits.join(', '))}` : 'non spiega nessuno dei sintomi'}${miss.length ? `; non spiega ${esc(miss.join(', '))}` : ''}.</li>`;
      }).join('');
      const rest = target.symptoms.filter(s => !fs.has(foldAccents(s)));
      const cls = right ? 'ok' : isIdk ? 'idk' : 'ko';
      const lead = right ? 'Giusto!' : isIdk ? `Non la sapevi — Era ${esc(target.title)}.` : `No: era ${esc(target.title)}.`;
      $('#dxWhy', box).innerHTML = `<p class="dx-res ${cls}">${lead}${rest.length ? ` Altri suoi segni: ${esc(rest.join(', '))}.` : ''}</p><ul class="cn-ddx">${why}</ul>
        <div class="inline"><button class="btn primary" type="button" data-dxn>Un altro</button><button class="btn ghost" type="button" data-cnopen="${target.id}">Apri la nota</button></div>`;
      paintScore();
      $('[data-dxn]', box).onclick = next;
      $$('[data-cnopen]', box).forEach(x => { x.onclick = () => showClinicNote(x.dataset.cnopen); });
    };
    box.querySelector('.dx-opts').addEventListener('click', e => {
      const b = e.target.closest('[data-dxo]');
      if (b) resolve(b.dataset.dxo);
    });
    $('[data-dxidk]', box).onclick = () => resolve(null);
  };
  const nextDdx = () => {
    const all = clinicalNotes();
    const p = withDdx.filter(n => !ddxState.spec || n.specialty === ddxState.spec);
    if (!p.length) { box.innerHTML = '<div class="empty"><p>Nessuna nota ha ancora la diagnosi differenziale collegata. Aprine una, tocca Modifica → Diagnosi differenziale e collega le note che entrano in DDx.</p></div>'; return; }
    const target = p[Math.floor(Math.random() * p.length)];
    const right = (target.ddx || []).map(id => all.find(o => o.id === id)).filter(Boolean);
    const wrong = shuffle(all.filter(o => o.id !== target.id && !right.includes(o))).slice(0, Math.max(2, 6 - right.length));
    const opts = shuffle([...right, ...wrong]).slice(0, Math.max(right.length + 2, 6));
    const picked = new Set();
    box.innerHTML = `
      <div class="lab-q">
        <p class="lab-q-t">Quali entrano nella diagnosi differenziale di <strong>${esc(target.title)}</strong>?</p>
        ${(target.symptoms || []).length ? `<div class="tags dx-syms">${target.symptoms.map(s => `<span class="tag sym">${esc(s)}</span>`).join('')}</div>` : ''}
        <p class="hint">Scegline una o più, poi controlla.</p>
        <div class="dx-opts">${opts.map(o => `<button type="button" class="btn dx-opt" data-dxp="${o.id}" aria-pressed="false">${esc(o.title)}</button>`).join('')}</div>
        <div class="inline" id="dxActs"><button class="btn primary" type="button" data-dxc>Controlla</button><button class="btn ghost dq-idk-btn" type="button" data-dxidk>? Non so</button></div>
        <div id="dxWhy"></div>
        <p class="hint dq-inline-stats" id="dxScore" ${ddxState.done ? '' : 'hidden'}>${scoreHtml()}</p>
      </div>`;
    box.querySelector('.dx-opts').addEventListener('click', e => {
      const b = e.target.closest('[data-dxp]');
      if (!b || b.disabled) return;
      if (picked.has(b.dataset.dxp)) picked.delete(b.dataset.dxp); else picked.add(b.dataset.dxp);
      b.setAttribute('aria-pressed', String(picked.has(b.dataset.dxp)));
    });
    const finishDdx = isIdk => {
      const ids = new Set(right.map(o => o.id));
      const good = [...picked].filter(x => ids.has(x)).length, bad = [...picked].filter(x => !ids.has(x)).length;
      const full = !isIdk && good === ids.size && !bad;
      ddxState.done++;
      if (full) ddxState.ok++;
      else if (isIdk) ddxState.idk++;
      else ddxState.wrong++;
      $$('[data-dxp]', box).forEach(x => { x.disabled = true; x.classList.toggle('ok', ids.has(x.dataset.dxp)); x.classList.toggle('ko', !isIdk && picked.has(x.dataset.dxp) && !ids.has(x.dataset.dxp)); });
      $('#dxActs', box)?.remove();
      const cls = full ? 'ok' : isIdk ? 'idk' : 'ko';
      const lead = full ? 'Tutte giuste!' : isIdk ? `Non la sapevi — In diagnosi differenziale: ${right.map(o => esc(o.title)).join(', ')}.` : `Ne hai prese ${good} su ${ids.size}${bad ? `, più ${bad} che non ${bad === 1 ? 'c’entra' : 'c’entrano'}` : ''}.`;
      $('#dxWhy', box).innerHTML = `<p class="dx-res ${cls}">${lead}</p>
        ${cnVal(target, 'ddxText') ? `<div class="notes">${renderMd(target.ddxText)}</div>` : ''}
        <div class="inline"><button class="btn primary" type="button" data-dxn>Un altro</button><button class="btn ghost" type="button" data-cnopen="${target.id}">Apri la nota</button></div>`;
      paintScore();
      $('[data-dxn]', box).onclick = next;
      $$('[data-cnopen]', box).forEach(x => { x.onclick = () => showClinicNote(x.dataset.cnopen); });
    };
    $('[data-dxc]', box).onclick = () => finishDdx(false);
    $('[data-dxidk]', box).onclick = () => finishDdx(true);
  };
  next();
}

/* =====================================================================
   v3.46: Microbiologia, Atlante (ECG, emogas, Rx), Diario di tirocinio
   Come la semeiotica: ogni scheda è una sezione di un notebook speciale,
   con tutte le modalità di studio, foto con etichette, video, fonti.
   Partono vuoti: i contenuti li scrivi tu.
   ===================================================================== */
const SPECIALS = {
  micro: {
    kind: 'micro', route: 'micro', name: 'Microbiologia', noun: 'microrganismo', links: true,
    lede: 'Una scheda per ogni microrganismo: caratteristiche, virulenza, malattie, diagnosi e terapia. Le malattie infettive restano nelle note cliniche.',
    typeLabel: 'Tipo', types: { batterio: 'Batterio', virus: 'Virus', fungo: 'Fungo', parassita: 'Parassita', prione: 'Prione' },
    groupLabel: 'Gruppo', groupPh: 'Es. Cocchi Gram+, Herpesviridae',
    namePh: 'Es. Staphylococcus aureus',
    parts: () => ['Caratteristiche', 'Habitat e trasmissione', 'Fattori di virulenza', 'Malattie', 'Diagnosi di laboratorio', 'Terapia e resistenze', 'Prevenzione', 'Note']
  },
  atlas: {
    kind: 'atlas', route: 'atlas', name: 'Atlante diagnostico', noun: 'tracciato o immagine', links: true, grid: true,
    lede: 'ECG, emogasanalisi, Rx torace e altre immagini da imparare a leggere: carica la foto, segna le etichette, scrivi l’interpretazione.',
    typeLabel: 'Esame', types: { ecg: 'ECG', ega: 'Emogasanalisi', rx: 'Rx torace', eco: 'Ecografia', tc: 'TC o RM', altro: 'Altro' },
    groupLabel: 'Quadro', groupPh: 'Es. Blocchi di branca, Acidosi metabolica',
    namePh: 'Es. Blocco di branca sinistra',
    parts: t => ({
      ecg: ['Tracciato', 'Ritmo e frequenza', 'Asse', 'Onde, intervalli e segmenti', 'Interpretazione', 'Quadro clinico', 'Note'],
      ega: ['Valori', 'Disturbo primario', 'Compenso', 'Gap anionico', 'Interpretazione', 'Cause possibili', 'Note'],
      rx: ['Immagine', 'Proiezione e qualità', 'Reperti', 'Interpretazione', 'Diagnosi differenziale', 'Note']
    }[t] || ['Immagine', 'Reperti', 'Interpretazione', 'Note'])
  },
  anat: {
    kind: 'anat', route: 'anat', name: 'Atlante di anatomia', noun: 'immagine', links: true, grid: true,
    lede: 'Le tavole e le immagini di anatomia che usi di più: carica la figura, segna le strutture con le etichette, aggiungi tag e collegamenti alle sezioni del notebook.',
    typeLabel: 'Apparato', types: { osteo: 'Osteologia', artro: 'Artrologia', mio: 'Miologia', cardio: 'Cardiovascolare', resp: 'Respiratorio', dig: 'Digerente', uro: 'Urinario', gen: 'Genitale', snc: 'Sistema nervoso centrale', snp: 'Sistema nervoso periferico', sensi: 'Organi di senso', endo: 'Endocrino', linfo: 'Linfatico', cute: 'Tegumentario', topo: 'Anatomia topografica', altro: 'Altro' },
    groupLabel: 'Regione', groupPh: 'Es. Arto superiore, Mediastino',
    namePh: 'Es. Plesso brachiale',
    parts: () => ['Immagine', 'Strutture', 'Rapporti', 'Vascolarizzazione e innervazione', 'Correlazioni cliniche', 'Note']
  },
  pharma: {
    kind: 'pharma', route: 'pharma', name: 'Farmacologia', noun: 'farmaco', links: true,
    lede: 'Una scheda per ogni farmaco, raggruppati per classe, con i titoli pronti. Nella scheda Confronta i farmaci di una classe diventano una tabella, titolo per titolo.',
    typeLabel: 'Area', types: { cardio: 'Cardiovascolare', snc: 'Sistema nervoso', anti: 'Antimicrobici', analg: 'Analgesici e antinfiammatori', endo: 'Endocrino e metabolismo', resp: 'Respiratorio', gi: 'Gastrointestinale', emato: 'Sangue e coagulazione', onco: 'Oncologia e immunologia', anest: 'Anestesia', altro: 'Altro' },
    groupLabel: 'Classe', groupPh: 'Es. Beta-bloccanti, ACE-inibitori',
    namePh: 'Es. Metoprololo',
    parts: () => ['Meccanismo d’azione', 'Farmacocinetica', 'Indicazioni', 'Effetti avversi', 'Controindicazioni', 'Interazioni', 'Monitoraggio', 'Gravidanza e allattamento', 'Sovradosaggio e antidoto', 'Note']
  },
  diary: {
    kind: 'diary', route: 'diary', name: 'Diario di tirocinio', noun: 'giornata',
    lede: 'Una pagina per ogni giornata di tirocinio: reparto, tutor, casi visti, procedure e cosa hai imparato. Le procedure si sommano da sole.',
    namePh: 'Es. Medicina interna, primo giorno',
    parts: () => ['Cosa ho visto', 'Casi', 'Cosa ho imparato', 'Da approfondire']
  }
};
const specialNb = kind => state.notebooks.find(n => n.kind === kind);
async function ensureSpecialNb(cfg) {
  let nb = specialNb(cfg.kind);
  if (!nb) { nb = { id: uid(), name: cfg.name, kind: cfg.kind, created: Date.now() }; await saveNotebook(nb); }
  return nb;
}
const specialOf = sec => { if (!sec) return null; const nb = nbById(sec.notebookId); return nb && SPECIALS[nb.kind] ? SPECIALS[nb.kind] : null; };
const spData = sec => (sec.sp && typeof sec.sp === 'object' ? sec.sp : (sec.sp = {}));
function specialMetaBits(sec) {
  const cfg = specialOf(sec);
  if (!cfg) return [];
  const d = spData(sec);
  if (cfg.kind === 'diary') {
    const procs = (d.procs || []).reduce((a, p) => a + (+p.c || 0), 0);
    return [d.date ? fmtDay(d.date) : '', d.ward, d.tutor ? `tutor ${d.tutor}` : '', procs ? `${procs} procedure` : ''].filter(Boolean);
  }
  return [d.proto ? '★ prototipo' : '', cfg.types[d.type], d.group].filter(Boolean);
}
const PROC_KINDS = [['eseguita', 'Eseguita da me'], ['assistita', 'Assistita'], ['osservata', 'Osservata']];
function specialSheet(cfg, sec = null) {
  return new Promise(resolve => {
    const d = sec ? { ...spData(sec) } : (cfg.kind === 'diary' ? { date: todayStr(), procs: [] } : { type: Object.keys(cfg.types)[0], group: '' });
    const nb = specialNb(cfg.kind);
    const others = nb ? secsOf(nb.id) : [];
    const used = k => [...new Set(others.map(s => s.sp?.[k]).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'it'));
    const procNames = [...new Set(others.flatMap(s => (s.sp?.procs || []).map(p => p.n)).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'it'));
    let procs = (d.procs || []).map(p => ({ ...p }));
    let links = [...(d.links || [])];
    const isDiary = cfg.kind === 'diary';
    const sh = openSheet(`
      <h2>${sec ? (isDiary ? 'Dati della giornata' : 'Dati della scheda') : (isDiary ? 'Nuova giornata di tirocinio' : `Nuova scheda: ${cfg.noun}`)}</h2>
      <label class="field"><span>${isDiary ? 'Titolo' : 'Nome'}</span><input class="input" id="spTitle" value="${esc(sec?.title || (isDiary ? `Tirocinio ${fmtDay(d.date)}` : ''))}" placeholder="${esc(cfg.namePh)}"></label>
      ${isDiary ? `
        <div class="grid2">
          <label class="field"><span>Data</span><input class="input" type="date" id="spDate" value="${esc(d.date || todayStr())}"></label>
          <label class="field"><span>Reparto</span><input class="input" id="spWard" value="${esc(d.ward || '')}" list="spWards" placeholder="Es. Medicina interna"><datalist id="spWards">${used('ward').map(x => `<option value="${esc(x)}">`).join('')}</datalist></label>
        </div>
        <label class="field"><span>Tutor</span><input class="input" id="spTutor" value="${esc(d.tutor || '')}" list="spTutors"><datalist id="spTutors">${used('tutor').map(x => `<option value="${esc(x)}">`).join('')}</datalist></label>
        <div class="field"><span class="lbl">Procedure</span><div id="spProcs"></div><button class="btn sm ghost" type="button" data-sx="proc">+ Aggiungi una procedura</button>
          <datalist id="spProcNames">${procNames.map(x => `<option value="${esc(x)}">`).join('')}</datalist></div>` : `
        <div class="grid2">
          <label class="field"><span>${cfg.typeLabel}</span><select class="input" id="spType">${Object.entries(cfg.types).map(([k, l]) => `<option value="${k}" ${d.type === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
          <label class="field"><span>${cfg.groupLabel}</span><input class="input" id="spGroup" value="${esc(d.group || '')}" list="spGroups" placeholder="${esc(cfg.groupPh)}"><datalist id="spGroups">${used('group').map(x => `<option value="${esc(x)}">`).join('')}</datalist></label>
        </div>`}
      ${cfg.kind === 'pharma' ? `<label class="check"><input type="checkbox" id="spProto" ${d.proto ? 'checked' : ''}><span>Prototipo della classe (nel confronto va per primo)</span></label>` : ''}
      <label class="field"><span>Tag, separati da virgole</span><input class="input" id="spTags" value="${esc(tagsOf(sec || {}).join(', '))}" placeholder="Es. esame, da ripassare" list="spTagList"><datalist id="spTagList">${[...new Set(others.flatMap(x => tagsOf(x)))].map(t => `<option value="${esc(t)}">`).join('')}</datalist></label>
      ${cfg.links ? `<div class="field"><span class="lbl">Collegata a</span><div class="tags" id="spLinks"></div>
        <input type="search" class="input" id="spLinkQ" placeholder="＋ Collega una sezione: scrivi il titolo" aria-label="Collega una sezione del notebook" autocomplete="off">
        <ul class="list pick-list sp-link-res" id="spLinkRes"></ul></div>` : ''}
      ${sec ? '' : `<label class="check"><input type="checkbox" id="spTpl" checked><span id="spTplTxt"></span></label>`}
      <div class="modal-actions">
        <button class="btn ghost" type="button" data-sx="no">Annulla</button>
        <button class="btn primary" type="button" data-sx="ok">${sec ? 'Salva' : 'Crea'}</button>
      </div>`, { label: cfg.name, onClose: v => resolve(v || null) });
    const tplTxt = () => { const t = $('#spTplTxt', sh.el); if (t) t.textContent = `Prepara i titoli: ${cfg.parts($('#spType', sh.el)?.value).join(', ')}`; };
    tplTxt();
    $('#spType', sh.el)?.addEventListener('change', tplTxt);
    const drawProcs = () => {
      const box = $('#spProcs', sh.el);
      if (!box) return;
      box.innerHTML = procs.map((p, i) => `<div class="sp-proc" data-pi="${i}">
        <input class="input" data-pf="n" value="${esc(p.n || '')}" list="spProcNames" placeholder="Es. Prelievo venoso" aria-label="Procedura">
        <select class="input" data-pf="k" aria-label="Come">${PROC_KINDS.map(([k, l]) => `<option value="${k}" ${p.k === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <input class="input num" data-pf="c" type="number" min="1" value="${esc(p.c || 1)}" inputmode="numeric" aria-label="Quante volte">
        <button class="btn sm ghost" type="button" data-pdel="${i}" aria-label="Togli">✕</button></div>`).join('') || '<p class="hint">Nessuna procedura in questa giornata.</p>';
    };
    const readProcs = () => $$('.sp-proc', sh.el).forEach(row => { const p = procs[+row.dataset.pi]; $$('[data-pf]', row).forEach(i => { p[i.dataset.pf] = i.dataset.pf === 'c' ? Math.max(1, +i.value || 1) : i.value.trim(); }); });
    drawProcs();
    const drawLinks = () => {
      const box = $('#spLinks', sh.el);
      if (!box) return;
      box.innerHTML = links.map(secById).filter(Boolean).map(x => `<span class="tag">${esc(x.title)} <button type="button" class="tag-x" data-unlink="${x.id}" aria-label="Scollega ${esc(x.title)}">×</button></span>`).join('') || '<span class="hint">Nessuna</span>';
    };
    drawLinks();
    $('#spLinkQ', sh.el)?.addEventListener('input', e => {
      const q = e.target.value;
      const f = q.trim();
      const where = x => [nbById(x.notebookId)?.name, groupPathText(x)].filter(Boolean).join(' › ');
      const hits = f ? liveSecs().filter(x => x.id !== sec?.id && !links.includes(x.id) && !SPECIALS[nbById(x.notebookId)?.kind] && matchTokens(`${x.title} ${where(x)}`, q)).slice(0, 20) : [];
      $('#spLinkRes', sh.el).innerHTML = hits.map(x => `<li><button type="button" class="row" data-linkto="${x.id}"><span class="row-main"><span class="row-title">${esc(x.title)}</span><span class="row-sub">${esc(where(x))}</span></span></button></li>`).join('') || (f ? '<li class="hint">Nessuna sezione con questo titolo.</li>' : '');
    });
    // il titolo proposto segue la data finché non lo cambi tu
    const dateIn = $('#spDate', sh.el);
    if (dateIn && !sec) {
      let auto = $('#spTitle', sh.el).value;
      dateIn.addEventListener('change', () => { const t = $('#spTitle', sh.el); if (t.value === auto) { auto = `Tirocinio ${fmtDay(dateIn.value || todayStr())}`; t.value = auto; } });
    }
    sh.el.addEventListener('click', async e => {
      const del = e.target.closest('[data-pdel]');
      if (del) { readProcs(); procs.splice(+del.dataset.pdel, 1); drawProcs(); return; }
      const ul = e.target.closest('[data-unlink]');
      if (ul) { links = links.filter(x => x !== ul.dataset.unlink); drawLinks(); return; }
      const lr = e.target.closest('[data-linkto]');
      if (lr) { if (!links.includes(lr.dataset.linkto)) links.push(lr.dataset.linkto); drawLinks(); $('#spLinkQ', sh.el).value = ''; $('#spLinkRes', sh.el).innerHTML = ''; return; }
      const b = e.target.closest('[data-sx]');
      if (!b) return;
      if (b.dataset.sx === 'no') { sh.close(null); return; }
      if (b.dataset.sx === 'proc') { readProcs(); procs.push({ n: '', k: 'eseguita', c: 1 }); drawProcs(); $$('.sp-proc [data-pf="n"]', sh.el).pop()?.focus(); return; }
      if (b.dataset.sx === 'ok') {
        const title = $('#spTitle', sh.el).value.trim();
        if (!title) { toast('Scrivi il nome'); $('#spTitle', sh.el).focus(); return; }
        readProcs();
        const data = isDiary
          ? { date: $('#spDate', sh.el).value || todayStr(), ward: $('#spWard', sh.el).value.trim(), tutor: $('#spTutor', sh.el).value.trim(), procs: procs.filter(p => p.n) }
          : { type: $('#spType', sh.el).value, group: $('#spGroup', sh.el).value.trim(), links, ...(cfg.kind === 'pharma' ? { proto: !!$('#spProto', sh.el)?.checked } : {}) };
        let s = sec;
        if (!s) {
          const nbx = await ensureSpecialNb(cfg);
          const tpl = $('#spTpl', sh.el)?.checked;
          s = newSection(nbx.id, { title, md: tpl ? cfg.parts(data.type).map(p => `## ${p}\n\n`).join('') : '' });
        } else s.title = title;
        s.sp = { ...spData(s), ...data };
        s.tags = parseTags($('#spTags', sh.el).value);
        await saveSection(s);
        sh.close(s);
      }
    });
    setTimeout(() => $('#spTitle', sh.el)?.focus(), 40);
  });
}
/* ---------- v4.18: Atlante 2.0 (visore swipe, caricamento multiplo, filtri regione, confronto) ---------- */
function atlasImagesOf(sec) {
  const out = [];
  const re = new RegExp(IMG_MD_RE.source, 'g');
  let m;
  while ((m = re.exec(sec?.md || ''))) {
    out.push({ id: m[2], cap: imgAltParse(m[1] || '').cap.trim() });
  }
  return out;
}
function atlasSlidesFrom(list) {
  const slides = [];
  list.forEach(s => {
    const imgs = atlasImagesOf(s);
    imgs.forEach((im, idx) => {
      slides.push({ sec: s, imgId: im.id, cap: im.cap, photoIdx: idx, photoTotal: imgs.length });
    });
  });
  return slides;
}
async function addPhotosToAtlasSec(sec) {
  const files = await chooseImageFiles();
  if (!files.length) return [];
  const added = [];
  const mdLines = [];
  for (const f of files) {
    try {
      const im = await saveImage(await compressImage(f, { max: 2000, quality: 0.86 }), sec.notebookId);
      const cap = f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
      added.push({ id: im.id, cap });
      mdLines.push(imageMd(im.id, cap));
    } catch (err) {
      toast(`${f.name}: ${err.message || 'errore'}`, 'err');
    }
  }
  if (mdLines.length) {
    const hd = /^##\s+Tracciato\s*$/m.test(sec.md || '') ? 'Tracciato' : 'Immagine';
    await appendImagesUnder(sec, hd, mdLines);
    toast(mdLines.length === 1 ? `Foto aggiunta a “${sec.title}”` : `${mdLines.length} foto aggiunte a “${sec.title}”`);
  }
  return added;
}

function atlasBatchUploadSheet(cfg) {
  return new Promise(resolve => {
    const nb = specialNb(cfg.kind);
    const others = nb ? secsOf(nb.id).sort((a, b) => a.title.localeCompare(b.title, 'it')) : [];
    const groups = [...new Set(others.map(s => s.sp?.group).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'it'));
    const allTagOpts = [...new Set(others.flatMap(x => tagsOf(x)))].sort((a, b) => a.localeCompare(b, 'it'));
    const lastType = S()[`cropType_${cfg.kind}`] || Object.keys(cfg.types)[0];
    let mode = 'per_image'; // 'per_image' | 'single_new' | 'existing'
    let pickedSecId = others[0]?.id || '';
    const queue = []; // { file, url, name }
    const sh = openSheet(`
      <h2>Carica tavole · ${esc(cfg.name)}</h2>
      <p class="sheet-sub">Seleziona più immagini insieme dalla galleria o dalle slide: scegli apparato e ${cfg.groupLabel.toLowerCase()} una volta sola.</p>
      <div class="seg sm" role="tablist" aria-label="Modalità caricamento">
        <button type="button" role="tab" data-abm="per_image" aria-selected="true">Una scheda per immagine</button>
        <button type="button" role="tab" data-abm="single_new" aria-selected="false">Tutte in una scheda</button>
        ${others.length ? '<button type="button" role="tab" data-abm="existing" aria-selected="false">In una scheda esistente</button>' : ''}
      </div>
      <div class="ab-pick-row">
        <button type="button" class="btn" data-ab="pick">＋ Scegli immagini</button>
        <span class="hint" id="abCount">Nessuna immagine selezionata</span>
      </div>
      <div class="ab-files" id="abFiles"></div>
      <div id="abNewMeta">
        <div id="abSingleTitleBox" hidden>
          <label class="field"><span>Titolo della scheda</span><input class="input" id="abSingleTitle" placeholder="${esc(cfg.namePh)}"></label>
        </div>
        <div class="grid2">
          <label class="field"><span>${cfg.typeLabel}</span><select class="input" id="abType">${Object.entries(cfg.types).map(([k, l]) => `<option value="${k}" ${lastType === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
          <label class="field"><span>${cfg.groupLabel}</span><input class="input" id="abGroup" list="abGroups" placeholder="${esc(cfg.groupPh)}"><datalist id="abGroups">${groups.map(x => `<option value="${esc(x)}">`).join('')}</datalist></label>
        </div>
        <label class="field"><span>Tag, separati da virgole (facoltativi)</span><input class="input" id="abTags" placeholder="Es. Netter, esame" list="abTagList"><datalist id="abTagList">${allTagOpts.map(t => `<option value="${esc(t)}">`).join('')}</datalist></label>
        <label class="check"><input type="checkbox" id="abTpl" ${cfg.kind === 'anat' ? '' : 'checked'}><span>Prepara anche i titoli della scheda (per scriverci appunti)</span></label>
      </div>
      <div id="abExistMeta" hidden>
        <label class="field"><span>Cerca la scheda</span><input type="search" class="input" id="abExistQ" placeholder="Filtra per nome…"></label>
        <ul class="list pick-list ab-exist-list" id="abExistList"></ul>
      </div>
      <div class="modal-actions">
        <button class="btn ghost" type="button" data-ab="no">Annulla</button>
        <button class="btn primary" type="button" data-ab="ok" disabled>Carica</button>
      </div>`, {
      label: 'Carica tavole',
      onClose: v => { queue.forEach(q => URL.revokeObjectURL(q.url)); resolve(v || false); }
    });
    const readNames = () => $$('.ab-file-name', sh.el).forEach(inp => { const it = queue[+inp.dataset.abi]; if (it) it.name = inp.value; });
    const paintExist = () => {
      const box = $('#abExistList', sh.el);
      if (!box) return;
      const f = foldAccents($('#abExistQ', sh.el)?.value.trim() || '');
      const hits = others.filter(s => !f || foldAccents(`${s.title} ${s.sp?.group || ''} ${cfg.types[s.sp?.type] || ''}`).includes(f)).slice(0, 40);
      box.innerHTML = hits.map(s => `<li><button type="button" class="row ${s.id === pickedSecId ? 'on' : ''}" data-ab-sec="${s.id}"><span class="row-main"><span class="row-title">${esc(s.title)}</span><span class="row-sub">${esc([cfg.types[s.sp?.type], s.sp?.group].filter(Boolean).join(' · '))}</span></span></button></li>`).join('') || '<li class="hint">Nessuna scheda trovata.</li>';
    };
    const paintFiles = () => {
      const box = $('#abFiles', sh.el);
      $('#abCount', sh.el).textContent = queue.length ? `${queue.length} ${queue.length === 1 ? 'immagine pronta' : 'immagini pronte'}` : 'Nessuna immagine selezionata';
      const okBtn = $('[data-ab="ok"]', sh.el);
      okBtn.disabled = !queue.length || (mode === 'existing' && !pickedSecId);
      okBtn.textContent = queue.length ? `Carica ${queue.length} ${queue.length === 1 ? 'tavola' : 'tavole'}` : 'Carica';
      box.innerHTML = queue.map((q, i) => `
        <div class="ab-file">
          <img src="${q.url}" alt="">
          ${mode === 'per_image' ? `<input class="input ab-file-name" data-abi="${i}" value="${esc(q.name)}" placeholder="Titolo scheda" aria-label="Titolo tavola ${i + 1}">` : `<span class="ab-file-cap">${esc(q.name)}</span>`}
          <button type="button" class="btn sm ghost" data-ab-del="${i}" aria-label="Rimuovi">✕</button>
        </div>`).join('');
    };
    const paintMode = () => {
      $$('[data-abm]', sh.el).forEach(b => b.setAttribute('aria-selected', String(b.dataset.abm === mode)));
      $('#abNewMeta', sh.el).hidden = mode === 'existing';
      $('#abExistMeta', sh.el).hidden = mode !== 'existing';
      $('#abSingleTitleBox', sh.el).hidden = mode !== 'single_new';
      if (mode === 'existing') paintExist();
      paintFiles();
    };
    $('#abExistQ', sh.el)?.addEventListener('input', paintExist);
    sh.el.addEventListener('click', async e => {
      const mBtn = e.target.closest('[data-abm]');
      if (mBtn) { readNames(); mode = mBtn.dataset.abm; paintMode(); return; }
      const secBtn = e.target.closest('[data-ab-sec]');
      if (secBtn) { pickedSecId = secBtn.dataset.abSec; paintExist(); paintFiles(); return; }
      const delBtn = e.target.closest('[data-ab-del]');
      if (delBtn) { readNames(); const [rm] = queue.splice(+delBtn.dataset.abDel, 1); if (rm) URL.revokeObjectURL(rm.url); paintFiles(); return; }
      const act = e.target.closest('[data-ab]')?.dataset.ab;
      if (!act) return;
      if (act === 'no') { sh.close(false); return; }
      if (act === 'pick') {
        const files = await chooseImageFiles();
        if (!files.length) return;
        readNames();
        files.forEach(file => {
          const clean = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || 'Tavola';
          queue.push({ file, url: URL.createObjectURL(file), name: clean });
        });
        paintFiles();
        return;
      }
      if (act === 'ok') {
        readNames();
        if (!queue.length) return;
        if (mode === 'single_new' && !$('#abSingleTitle', sh.el).value.trim()) {
          toast('Scrivi il titolo della scheda'); $('#abSingleTitle', sh.el).focus(); return;
        }
        const okBtn = $('[data-ab="ok"]', sh.el);
        okBtn.disabled = true;
        const nbx = await ensureSpecialNb(cfg);
        const type = $('#abType', sh.el).value;
        const group = $('#abGroup', sh.el).value.trim();
        const tags = parseTags($('#abTags', sh.el).value);
        const tpl = !!$('#abTpl', sh.el)?.checked;
        S()[`cropType_${cfg.kind}`] = type;
        Settings.save();
        const savedImgs = [];
        for (let i = 0; i < queue.length; i++) {
          okBtn.textContent = `Elaboro ${i + 1} di ${queue.length}…`;
          try {
            const im = await saveImage(await compressImage(queue[i].file, { max: 2000, quality: 0.86 }), nbx.id);
            savedImgs.push({ id: im.id, name: (queue[i].name || '').trim() || `Tavola ${i + 1}` });
          } catch (err) {
            toast(`${queue[i].file.name}: ${err.message || 'errore'}`, 'err');
          }
        }
        if (!savedImgs.length) { okBtn.disabled = false; paintFiles(); return; }
        const makeMd = (imgLines) => {
          const parts = cfg.parts(type);
          if (!tpl) return `## Immagine\n\n${imgLines.join('\n\n')}\n`;
          return parts.map((p, idx) => idx === 0 ? `## ${p}\n\n${imgLines.join('\n\n')}\n\n` : `## ${p}\n\n`).join('');
        };
        if (mode === 'per_image') {
          for (const it of savedImgs) {
            const s = newSection(nbx.id, { title: it.name, md: makeMd([imageMd(it.id, it.name)]) });
            s.sp = { type, group, links: [] };
            s.tags = [...tags];
            await saveSection(s);
          }
          toast(savedImgs.length === 1 ? 'Tavola caricata' : `${savedImgs.length} tavole caricate`);
        } else if (mode === 'single_new') {
          const title = $('#abSingleTitle', sh.el).value.trim();
          const s = newSection(nbx.id, { title, md: makeMd(savedImgs.map(it => imageMd(it.id, it.name))) });
          s.sp = { type, group, links: [] };
          s.tags = [...tags];
          await saveSection(s);
          toast(`Scheda “${title}” creata con ${savedImgs.length} immagini`);
        } else if (mode === 'existing') {
          const sec = secById(pickedSecId);
          if (sec) {
            await appendImagesUnder(sec, 'Immagine', savedImgs.map(it => imageMd(it.id, it.name)));
            toast(`${savedImgs.length} immagini aggiunte a “${sec.title}”`);
          }
        }
        sh.close(true);
      }
    });
    paintMode();
  });
}

/* Motore zoom + pan + swipe per il visore su tablet (touch, pennino e mouse) */
function attachZoomPan(stage, target, { allowSwipe = false, onSwipe = () => {}, onZoomChange = () => {}, canSingleTouch = () => true, canPointer = () => true, canPinch = () => true, onPinchStart = () => {} } = {}) {
  let scale = 1, tx = 0, ty = 0;
  let touchState = null;
  let ptrState = null;
  let lastTap = { t: 0, x: 0, y: 0 };

  const clamp = () => {
    if (scale <= 1.02) { scale = 1; tx = 0; ty = 0; return; }
    const sr = stage.getBoundingClientRect();
    const w = target.offsetWidth || sr.width;
    const h = target.offsetHeight || sr.height;
    const maxX = Math.max(0, (w * scale - sr.width) / 2 + 40);
    const maxY = Math.max(0, (h * scale - sr.height) / 2 + 40);
    tx = Math.max(-maxX, Math.min(maxX, tx));
    ty = Math.max(-maxY, Math.min(maxY, ty));
  };
  const apply = (animate = false) => {
    target.style.transition = animate ? 'transform 0.2s cubic-bezier(.2,.8,.2,1)' : 'none';
    target.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) scale(${scale.toFixed(4)})`;
    stage.classList.toggle('zoomed', scale > 1.02);
  };
  const zoomAt = (nextScale, cx, cy, animate = false) => {
    nextScale = Math.max(1, Math.min(5, nextScale));
    if (nextScale <= 1.04) { scale = 1; tx = 0; ty = 0; apply(animate); onZoomChange(1); return; }
    const sr = stage.getBoundingClientRect();
    const ox = (cx - (sr.left + sr.width / 2)) - tx;
    const oy = (cy - (sr.top + sr.height / 2)) - ty;
    const ratio = nextScale / scale;
    tx -= ox * (ratio - 1);
    ty -= oy * (ratio - 1);
    scale = nextScale;
    clamp();
    apply(animate);
    onZoomChange(scale);
  };
  const reset = (animate = false) => { scale = 1; tx = 0; ty = 0; apply(animate); onZoomChange(1); };

  const dist2 = (a, b) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
  const mid2 = (a, b) => [(a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2];

  const onTouchStart = e => {
    if (e.touches.length === 2) {
      if (!canPinch(e)) { touchState = null; return; }
      e.preventDefault();
      onPinchStart();
      if (touchState && touchState.mode === 'swipe') apply(false);
      const [a, b] = e.touches;
      const [mx, my] = mid2(a, b);
      touchState = { kind: 'pinch', d0: dist2(a, b) || 1, mx0: mx, my0: my, s0: scale, tx0: tx, ty0: ty };
    } else if (e.touches.length === 1) {
      if (!canSingleTouch(e)) { touchState = null; return; }
      const t = e.touches[0];
      touchState = { kind: 'one', x0: t.clientX, y0: t.clientY, x: t.clientX, y: t.clientY, t0: Date.now(), tx0: tx, ty0: ty, mode: null };
    }
  };
  const onTouchMove = e => {
    if (!touchState) return;
    if (e.touches.length === 2 && touchState.kind === 'pinch') {
      if (!canPinch(e)) { touchState = null; return; }
      e.preventDefault();
      const [a, b] = e.touches;
      const d = dist2(a, b);
      const [mx, my] = mid2(a, b);
      const sr = stage.getBoundingClientRect();
      const ns = Math.max(1, Math.min(5, touchState.s0 * (d / touchState.d0)));
      const ratio = ns / touchState.s0;
      const ox = (touchState.mx0 - (sr.left + sr.width / 2)) - touchState.tx0;
      const oy = (touchState.my0 - (sr.top + sr.height / 2)) - touchState.ty0;
      scale = ns;
      tx = touchState.tx0 - ox * (ratio - 1) + (mx - touchState.mx0);
      ty = touchState.ty0 - oy * (ratio - 1) + (my - touchState.my0);
      clamp();
      apply(false);
      onZoomChange(scale);
      return;
    }
    if (e.touches.length === 1 && touchState.kind === 'one') {
      if (!canSingleTouch(e)) { touchState = null; return; }
      const t = e.touches[0];
      const dx = t.clientX - touchState.x0;
      const dy = t.clientY - touchState.y0;
      touchState.x = t.clientX;
      touchState.y = t.clientY;
      if (scale > 1.04) {
        e.preventDefault();
        touchState.mode = 'pan';
        tx = touchState.tx0 + dx;
        ty = touchState.ty0 + dy;
        clamp();
        apply(false);
      } else if (allowSwipe) {
        if (!touchState.mode && Math.hypot(dx, dy) > 8) {
          touchState.mode = Math.abs(dx) >= Math.abs(dy) ? 'swipe' : 'ignore';
        }
        if (touchState.mode === 'swipe') {
          e.preventDefault();
          target.style.transition = 'none';
          target.style.transform = `translate3d(${dx.toFixed(1)}px, 0, 0)`;
        }
      }
    }
  };
  const onTouchEnd = e => {
    if (!touchState) return;
    if (touchState.kind === 'pinch') {
      if (e.touches.length < 2) {
        touchState = null;
        if (scale < 1.08) reset(true);
      }
      return;
    }
    if (touchState.kind === 'one' && e.touches.length === 0) {
      const st = touchState;
      touchState = null;
      const dx = st.x - st.x0, dy = st.y - st.y0, dt = Date.now() - st.t0;
      if (st.mode === 'swipe') {
        if (Math.abs(dx) > 65 || (Math.abs(dx) > 28 && dt < 260)) {
          onSwipe(dx < 0 ? 1 : -1);
        } else {
          apply(true);
        }
      } else if (!st.mode && Math.hypot(dx, dy) < 12 && dt < 280) {
        const now = Date.now();
        if (now - lastTap.t < 320 && Math.hypot(st.x - lastTap.x, st.y - lastTap.y) < 40) {
          lastTap.t = 0;
          if (scale > 1.2) reset(true); else zoomAt(2.5, st.x, st.y, true);
        } else {
          lastTap = { t: now, x: st.x, y: st.y };
        }
      }
    }
  };

  // Mouse e pennino (esclude touch, gestito sopra)
  const onPtrDown = e => {
    if (e.pointerType === 'touch' || e.button !== 0 || !canPointer(e)) return;
    e.preventDefault();
    try { stage.setPointerCapture(e.pointerId); } catch { /* niente */ }
    ptrState = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t0: Date.now(), tx0: tx, ty0: ty, mode: null };
  };
  const onPtrMove = e => {
    if (!ptrState || e.pointerId !== ptrState.id) return;
    if (!canPointer(e)) { ptrState = null; return; }
    const dx = e.clientX - ptrState.x0, dy = e.clientY - ptrState.y0;
    ptrState.x = e.clientX; ptrState.y = e.clientY;
    if (scale > 1.04) {
      ptrState.mode = 'pan';
      tx = ptrState.tx0 + dx; ty = ptrState.ty0 + dy;
      clamp(); apply(false);
    } else if (allowSwipe) {
      if (!ptrState.mode && Math.hypot(dx, dy) > 8) ptrState.mode = Math.abs(dx) >= Math.abs(dy) ? 'swipe' : 'ignore';
      if (ptrState.mode === 'swipe') {
        target.style.transition = 'none';
        target.style.transform = `translate3d(${dx.toFixed(1)}px, 0, 0)`;
      }
    }
  };
  const onPtrUp = e => {
    if (!ptrState || e.pointerId !== ptrState.id) return;
    const st = ptrState; ptrState = null;
    const dx = st.x - st.x0, dt = Date.now() - st.t0;
    if (st.mode === 'swipe') {
      if (Math.abs(dx) > 65 || (Math.abs(dx) > 28 && dt < 260)) onSwipe(dx < 0 ? 1 : -1);
      else apply(true);
    }
  };
  const onDblClick = e => {
    if (!canPointer(e)) return;
    if (scale > 1.2) reset(true); else zoomAt(2.5, e.clientX, e.clientY, true);
  };
  const onWheel = e => {
    e.preventDefault();
    zoomAt(scale * Math.exp(-e.deltaY * 0.0022), e.clientX, e.clientY, false);
  };

  stage.addEventListener('touchstart', onTouchStart, { passive: false });
  stage.addEventListener('touchmove', onTouchMove, { passive: false });
  stage.addEventListener('touchend', onTouchEnd, { passive: true });
  stage.addEventListener('touchcancel', onTouchEnd, { passive: true });
  stage.addEventListener('pointerdown', onPtrDown);
  stage.addEventListener('pointermove', onPtrMove);
  stage.addEventListener('pointerup', onPtrUp);
  stage.addEventListener('pointercancel', onPtrUp);
  stage.addEventListener('dblclick', onDblClick);
  stage.addEventListener('wheel', onWheel, { passive: false });

  return {
    reset,
    cancel: () => { touchState = null; ptrState = null; },
    zoomStep: k => { const r = stage.getBoundingClientRect(); zoomAt(scale * k, r.left + r.width / 2, r.top + r.height / 2, true); },
    getScale: () => scale,
    destroy() {
      stage.removeEventListener('touchstart', onTouchStart);
      stage.removeEventListener('touchmove', onTouchMove);
      stage.removeEventListener('touchend', onTouchEnd);
      stage.removeEventListener('touchcancel', onTouchEnd);
      stage.removeEventListener('pointerdown', onPtrDown);
      stage.removeEventListener('pointermove', onPtrMove);
      stage.removeEventListener('pointerup', onPtrUp);
      stage.removeEventListener('pointercancel', onPtrUp);
      stage.removeEventListener('dblclick', onDblClick);
      stage.removeEventListener('wheel', onWheel);
    }
  };
}

/* v4.20: Palette Stabilo Boss Pastello per evidenziazioni, penna e note sulle tavole dell’Atlante */
const ATLAS_COLORS = [
  { key: 'yellow', name: 'Giallo crema',   dot: '#fce883', hl: '#fce883', pen: '#c89b1e', bg: 'rgba(252, 232, 131, 0.93)', bd: '#d8b63a' },
  { key: 'peach',  name: 'Pesca pastello', dot: '#ffbe98', hl: '#ffbe98', pen: '#df7847', bg: 'rgba(255, 190, 152, 0.93)', bd: '#e29060' },
  { key: 'pink',   name: 'Rosa pastello',  dot: '#f9b4cf', hl: '#f9b4cf', pen: '#d46190', bg: 'rgba(249, 180, 207, 0.93)', bd: '#de7fa5' },
  { key: 'lilac',  name: 'Lilla pastello', dot: '#d5b9f7', hl: '#d5b9f7', pen: '#8660bd', bg: 'rgba(213, 185, 247, 0.93)', bd: '#a784d8' },
  { key: 'blue',   name: 'Azzurro nuvola', dot: '#a3daf9', hl: '#a3daf9', pen: '#3b8ec4', bg: 'rgba(163, 218, 249, 0.93)', bd: '#64b2e0' },
  { key: 'mint',   name: 'Verde menta',    dot: '#a6e5c8', hl: '#a6e5c8', pen: '#349970', bg: 'rgba(166, 229, 200, 0.93)', bd: '#5fc096' },
  { key: 'ink',    name: 'Grafite',        dot: '#334155', hl: '#cbd5e1', pen: '#1e293b', bg: 'rgba(255, 255, 255, 0.94)', bd: '#94a3b8' }
];
// v5.10: gli stessi colori dell’evidenziatore di sezioni, PDF e immagini (Stabilo pastello + classici)
const hexA = (h, a) => { const n = parseInt(String(h).slice(1), 16); return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`; };
HL_CLASSIC_COLORS.forEach(c => { if (!ATLAS_COLORS.some(x => x.key === `x${c.key}`)) ATLAS_COLORS.splice(ATLAS_COLORS.length - 1, 0, { key: `x${c.key}`, name: c.name, dot: c.hex, hl: c.hex, pen: c.dark, bg: hexA(c.hex, 0.93), bd: c.dark }); });
const atlasColorOf = k => ATLAS_COLORS.find(c => c.key === k) || ATLAS_COLORS[0];

function atlasAnnOf(sec, imgId, create = false) {
  if (!sec) return { strokes: [], texts: [] };
  if (!sec.atlasAnn || typeof sec.atlasAnn !== 'object') {
    if (!create) return { strokes: [], texts: [] };
    sec.atlasAnn = {};
  }
  if (!sec.atlasAnn[imgId]) {
    if (!create) return { strokes: [], texts: [] };
    sec.atlasAnn[imgId] = { strokes: [], texts: [] };
  }
  const a = sec.atlasAnn[imgId];
  if (!Array.isArray(a.strokes)) a.strokes = [];
  if (!Array.isArray(a.texts)) a.texts = [];
  return a;
}

function renderAtlasOverlay(svgEl, textsEl, sec, imgId, { hidden = false, editable = false, imgEl = null } = {}) {
  const im = imageById(imgId);
  const nw = (imgEl && imgEl.naturalWidth) || im?.w || 1000;
  const nh = (imgEl && imgEl.naturalHeight) || im?.h || 750;
  const vw = 1000;
  const vh = +(1000 * (nh / (nw || 1))).toFixed(2);
  svgEl.setAttribute('viewBox', `0 0 ${vw} ${vh}`);
  svgEl.classList.toggle('av-ann-off', hidden);
  textsEl.classList.toggle('av-ann-off', hidden);
  textsEl.classList.toggle('av-ann-edit', editable);
  if (hidden) { svgEl.innerHTML = ''; textsEl.innerHTML = ''; return { vw, vh }; }
  const ann = atlasAnnOf(sec, imgId, false);
  // Evidenziatore prima (sotto), penna sopra
  const hl = ann.strokes.filter(s => s.k === 'hl');
  const pen = ann.strokes.filter(s => s.k !== 'hl');
  const pathHtml = s => {
    const pts = (s.p || []).map(([x, y]) => [+(x * vw).toFixed(2), +(y * vh).toFixed(2)]);
    if (!pts.length) return '';
    return `<path data-sid="${s.id}" class="${s.k === 'hl' ? 'av-hl' : 'av-pen'}" d="${inkPath(pts)}" stroke="${esc(s.c)}" stroke-width="${s.w}"/>`;
  };
  svgEl.innerHTML = `<g class="av-hl-layer">${hl.map(pathHtml).join('')}</g><g class="av-pen-layer">${pen.map(pathHtml).join('')}</g>`;
  textsEl.innerHTML = ann.texts.map(t => {
    const col = atlasColorOf(t.c);
    const sz = t.sz === 's' ? '0.72rem' : t.sz === 'l' ? '1rem' : '0.84rem';
    return `<div class="av-txt" data-tid="${t.id}" style="left:${(t.x * 100).toFixed(3)}%;top:${(t.y * 100).toFixed(3)}%;--av-bg:${col.bg};--av-bd:${col.bd};font-size:${sz}">${esc(t.t)}</div>`;
  }).join('');
  return { vw, vh };
}

/* v4.22: mostra le annotazioni dell’Atlante anche sulle immagini inline (in Affianca e in Leggi) */
function attachInlineAtlasAnn(root, sec) {
  if (!root || !sec || !sec.atlasAnn) return;
  $$('img.nb-img[data-img]', root).forEach(img => {
    const imgId = img.dataset.img;
    const ann = atlasAnnOf(sec, imgId, false);
    if (!ann.strokes.length && !ann.texts.length) return;
    let wrap = img.closest('.av-inline-wrap');
    if (!wrap) {
      wrap = document.createElement('span');
      wrap.className = 'av-inline-wrap';
      img.replaceWith(wrap);
      const svg = document.createElementNS(SVG_NS, 'svg');
      svg.setAttribute('class', 'av-ann-svg');
      svg.setAttribute('aria-hidden', 'true');
      const texts = document.createElement('div');
      texts.className = 'av-ann-texts';
      wrap.append(img, svg, texts);
    }
    const svg = wrap.querySelector('.av-ann-svg');
    const texts = wrap.querySelector('.av-ann-texts');
    const draw = () => renderAtlasOverlay(svg, texts, sec, imgId, { hidden: false, editable: false, imgEl: img });
    draw();
    if (!img.complete || !img.naturalWidth) img.addEventListener('load', draw, { once: true });
  });
}

/* ---------------------------------------------------------------------
   v5.07: le immagini dell’Atlante nelle sezioni
   È la stessa immagine (non una copia): definizioni e ritagli fatti in un posto
   non toccano l’altro, perché il ritaglio crea un’immagine nuova e le scritte,
   su un’immagine usata anche altrove, ne fanno una copia.
   --------------------------------------------------------------------- */
function atlasAllImages() {
  const out = [];
  ['anat', 'atlas'].forEach(kind => {
    const nb = specialNb(kind);
    if (!nb) return;
    secsOf(nb.id).filter(s => !s.archived).sort((a, b) => a.title.localeCompare(b.title, 'it')).forEach(s => {
      atlasImagesOf(s).forEach(im => { if (imageById(im.id)) out.push({ id: im.id, cap: im.cap, sec: s, kind }); });
    });
  });
  return out;
}
// scegli una o più immagini dell’Atlante: [{ id, cap }] oppure []
function atlasImagePicker(title = 'Immagini dall’Atlante') {
  return new Promise(resolve => {
    const all = atlasAllImages();
    if (!all.length) { toast('Nell’Atlante non ci sono ancora immagini'); resolve([]); return; }
    const picked = new Map();
    let shown = 0;
    const { el, close } = openSheet(`
      <h2>${esc(title)}</h2>
      <input type="search" class="input search" id="aipQ" placeholder="Cerca per scheda, regione, tag o didascalia" aria-label="Cerca nell’Atlante">
      <div class="pick-grid aip-grid" id="aipGrid"></div>
      <div class="modal-actions">
        <button class="btn ghost" type="button" data-aip="no">Annulla</button>
        <button class="btn primary" type="button" data-aip="ok" disabled>Inserisci</button>
      </div>`, { label: title, onClose: v => resolve(v || []) });
    const paint = () => {
      const f = foldAccents($('#aipQ', el).value.trim());
      const hits = all.filter(x => !f || foldAccents(`${x.sec.title} ${x.cap} ${x.sec.sp?.group || ''} ${tagsOf(x.sec).join(' ')}`).includes(f));
      shown = hits.length;
      $('#aipGrid', el).innerHTML = hits.slice(0, 120).map(x => `
        <button type="button" class="pick aip-pick ${picked.has(x.id) ? 'on' : ''}" data-aip-id="${x.id}" aria-pressed="${picked.has(x.id)}">
          <img class="nb-img" data-img="${x.id}" alt="">
          <span class="aip-t">${esc(x.sec.title)}</span>${x.cap && x.cap !== x.sec.title ? `<span class="aip-c">${esc(x.cap)}</span>` : ''}
        </button>`).join('') || '<p class="hint">Niente corrisponde.</p>';
      hydrateImages(el);
      const ok = $('[data-aip="ok"]', el);
      ok.disabled = !picked.size;
      ok.textContent = picked.size ? `Inserisci ${picked.size} ${picked.size === 1 ? 'immagine' : 'immagini'}` : 'Inserisci';
    };
    $('#aipQ', el).addEventListener('input', paint);
    el.addEventListener('click', e => {
      const b = e.target.closest('[data-aip-id]');
      if (b) {
        const x = all.find(y => y.id === b.dataset.aipId);
        if (picked.has(x.id)) picked.delete(x.id); else picked.set(x.id, { id: x.id, cap: x.cap && !/^foto$/i.test(x.cap) ? x.cap : x.sec.title });
        paint();
        return;
      }
      const a = e.target.closest('[data-aip]')?.dataset.aip;
      if (a === 'no') close([]);
      else if (a === 'ok' && picked.size) close([...picked.values()]);
    });
    paint();
    setTimeout(() => $('#aipQ', el)?.focus(), 60);
  });
}
// dal visore: mette questa immagine in una sezione, sotto il paragrafo che scegli
async function atlasImageToSection(fromSec, imgId, cap) {
  const s = await sectionPickerSheet('In quale sezione la metto?', fromSec.id);
  if (!s) return false;
  const hs = secHeadings(s.md);
  let at = -1;
  if (hs.length) {
    const k = await actionSheet(`Sotto quale titolo di “${s.title}”?`, [
      ...hs.slice(0, 80).map((h, i) => ({ key: String(i), label: `${'\u2003'.repeat(Math.max(0, h.lv - 2))}${h.t}` })),
      { key: 'end', label: '⤓ In fondo alla sezione' }
    ]);
    if (k === null || k === undefined) return false;
    at = k === 'end' ? -1 : hs[+k].n;
  }
  insertMdUnderHeading(s, imageMd(imgId, (cap && !/^foto$/i.test(cap) ? cap : fromSec.title).replace(/[\[\]\n]/g, ' ')), at);
  await saveSection(s);
  toast(`Immagine messa in “${s.title}”`, '', { label: 'Apri', fn: () => go(`#/sec/${s.id}/read`) });
  return false;
}

function openAtlasViewer({ kind, items, startIdx = 0, onChanged = null, dirty = false, blind = false }) {
  if (!items.length) { toast('Nessuna immagine da mostrare'); return; }
  const cfg = SPECIALS[kind];
  let idx = Math.max(0, Math.min(items.length - 1, startIdx));
  let hideTitles = blind || !!S().atlasHideTitles;
  let revealed = false;
  let pinned = null;
  let notesOpen = false;
  let changed = dirty;

  // Stato annotazioni (v4.20)
  let annotating = false;
  let hideAnn = false;
  let annTool = S().atlasTool || 'hl'; // 'hl' | 'pen' | 'text' | 'eraser' | 'hand'
  let annColor = S().atlasColor || 'yellow';
  let annSize = S().atlasSize || 'm'; // 's' | 'm' | 'l'
  let penSeen = false;
  let penDown = false;
  let penUpAt = 0;
  let drawCur = null;
  let dragTxt = null;
  let saveT = 0;
  let pendingSec = null;
  const undoMap = new Map(); // imgId -> stack of actions

  const HL_WIDTH = { s: 14, m: 24, l: 38 };
  const PEN_WIDTH = { s: 2.6, m: 4.6, l: 8 };

  const root = $('#modalRoot');
  root.innerHTML = `
    <div class="overlay full av-wrap" role="dialog" aria-modal="true" aria-label="${esc(cfg.name)}">
      <header class="av-top">
        <div class="av-info" id="avInfo"></div>
        <div class="av-top-acts">
          <button type="button" class="btn sm ghost" data-av="hide" aria-pressed="${hideTitles}" title="Nascondi i titoli per ripassare (H)">🙈<span>Nascondi titoli</span></button>
          <button type="button" class="btn sm ghost" data-av="pin" aria-pressed="false" title="Blocca questa tavola a sinistra per confrontarla con le altre (P)">◫<span>Confronta</span></button>
          <button type="button" class="btn sm ghost av-x" data-av="close" aria-label="Chiudi" title="Chiudi (Esc)">✕</button>
        </div>
      </header>
      <div class="av-used" id="avUsed" hidden></div>
      <div class="av-ann-bar" id="avAnnBar" hidden role="toolbar" aria-label="Strumenti di annotazione">
        <div class="av-ann-tools" role="group" aria-label="Strumento">
          <button type="button" class="btn sm ghost" data-atool="hl" aria-pressed="false" title="Evidenziatore pastello">🖍<span>Evidenzia</span></button>
          <button type="button" class="btn sm ghost" data-atool="pen" aria-pressed="false" title="Penna a mano libera">✏️<span>Penna</span></button>
          <button type="button" class="btn sm ghost" data-atool="text" aria-pressed="false" title="Tocca sulla tavola per scrivere una nota">T<span>Testo</span></button>
          <button type="button" class="btn sm ghost" data-atool="eraser" aria-pressed="false" title="Cancella un tratto o una nota">⌫<span>Gomma</span></button>
          <button type="button" class="btn sm ghost" data-atool="hand" aria-pressed="false" title="Sposta e ingrandisci la tavola">✋<span>Scorri</span></button>
        </div>
        <div class="av-ann-colors" role="group" aria-label="Colori Stabilo pastello">
          ${ATLAS_COLORS.map(c => `<button type="button" class="av-cdot" data-acol="${c.key}" style="--c:${c.dot}" title="${esc(c.name)}" aria-label="${esc(c.name)}"></button>`).join('')}
        </div>
        <div class="av-ann-sizes" role="group" aria-label="Spessore">
          <button type="button" class="btn sm ghost" data-asz="s" title="Fine">S</button>
          <button type="button" class="btn sm ghost" data-asz="m" title="Medio">M</button>
          <button type="button" class="btn sm ghost" data-asz="l" title="Largo">L</button>
        </div>
        <div class="av-ann-acts">
          <button type="button" class="btn sm ghost" data-aact="undo" title="Annulla (Ctrl+Z o tocco con due dita)">↶</button>
          <button type="button" class="btn sm ghost" data-aact="redo" title="Ripeti (Ctrl+Y o Ctrl+Maiusc+Z)">↷</button>
          <button type="button" class="btn sm ghost" data-aact="toggle-vis" aria-pressed="false" title="Nascondi o mostra i segni">👁</button>
          <button type="button" class="btn sm ghost danger" data-aact="clear" title="Cancella tutti i segni di questa tavola">🗑</button>
          <button type="button" class="btn sm primary" data-aact="done">Fine</button>
        </div>
      </div>
      <div class="av-body" id="avBody">
        <section class="av-pane av-pin-pane" id="avPinPane" hidden>
          <div class="av-pin-bar">
            <span class="av-pin-title" id="avPinTitle"></span>
            <span class="inline">
              <button type="button" class="btn sm ghost" data-av="swap" title="Scambia tavola bloccata e corrente">⇆</button>
              <button type="button" class="btn sm ghost" data-av="unpin" title="Chiudi confronto">✕</button>
            </span>
          </div>
          <div class="av-stage" id="avPinStage">
            <div class="av-media" id="avPinMedia">
              <img class="av-img" id="avPinImg" alt="" draggable="false">
              <svg class="av-ann-svg" id="avPinAnnSvg" aria-hidden="true"></svg>
              <div class="av-ann-texts" id="avPinAnnTexts"></div>
            </div>
          </div>
        </section>
        <section class="av-pane av-main-pane">
          <div class="av-stage" id="avStage">
            <div class="av-media" id="avMedia">
              <img class="av-img" id="avImg" alt="" draggable="false">
              <svg class="av-ann-svg" id="avAnnSvg" aria-hidden="true"></svg>
              <div class="av-ann-texts" id="avAnnTexts"></div>
            </div>
          </div>
          <button type="button" class="av-nav av-prev" data-av="prev" aria-label="Immagine precedente">‹</button>
          <button type="button" class="av-nav av-next" data-av="next" aria-label="Immagine successiva">›</button>
          <span class="av-zoom-pill" id="avZoomPill" hidden>100%</span>
        </section>
        <aside class="av-drawer" id="avDrawer" hidden aria-label="Note della scheda">
          <div class="av-drawer-head">
            <strong id="avDrawerTitle">Note</strong>
            <span class="inline">
              <button type="button" class="btn sm ghost" data-av="edit">✎ Modifica</button>
              <button type="button" class="btn sm ghost" data-av="notes" aria-label="Chiudi note">✕</button>
            </span>
          </div>
          <div class="av-drawer-body" id="avDrawerBody"></div>
        </aside>
      </div>
      <div class="av-strip" id="avStrip" ${items.length > 1 ? '' : 'hidden'}></div>
      <footer class="av-foot" id="avFoot">
        <button type="button" class="btn sm" data-av="ann" id="avAnnBtn" aria-pressed="false">🖍 Annota</button>
        <button type="button" class="btn sm" data-av="notes" aria-pressed="false">📝 Note</button>
        <button type="button" class="btn sm" data-av="imn" id="avImnBtn" aria-pressed="false" title="Trascina un riquadro sopra una parola della tavola e scrivi la definizione: poi un tocco la mostra">💬 Definizioni</button>
        <button type="button" class="btn sm" data-av="addphoto">＋ Foto</button>
        <button type="button" class="btn sm" data-av="labels" id="avLblBtn">🏷 Etichette</button>
        <button type="button" class="btn sm" data-av="io">🧩 Occlusion</button>
        <button type="button" class="btn sm" data-av="crop" title="Tieni solo una parte della foto o girala (l’originale resta da parte)">✂ Ritaglia</button>
        <button type="button" class="btn sm" data-av="recrop" id="avRecropBtn" hidden>📄 Ritaglia dal PDF</button>
        <button type="button" class="btn sm" data-av="more" title="Scrivi sull’immagine con frecce e forme, sposta, dimensione, affianca">⋯ Altro</button>
        <button type="button" class="btn sm ghost" data-av="open">📄 Scheda</button>
      </footer>
      <div class="av-pop-bg" id="avPopBg" hidden></div>
    </div>`;

  const imgEl = $('#avImg', root);
  const mediaEl = $('#avMedia', root);
  const svgEl = $('#avAnnSvg', root);
  const textsEl = $('#avAnnTexts', root);
  const stageEl = $('#avStage', root);

  const pinImgEl = $('#avPinImg', root);
  const pinMediaEl = $('#avPinMedia', root);
  const pinSvgEl = $('#avPinAnnSvg', root);
  const pinTextsEl = $('#avPinAnnTexts', root);
  const pinStageEl = $('#avPinStage', root);

  const stripEl = $('#avStrip', root);
  const drawerEl = $('#avDrawer', root);
  const zoomPill = $('#avZoomPill', root);
  const annBar = $('#avAnnBar', root);
  const annBtn = $('#avAnnBtn', root);
  const popBg = $('#avPopBg', root);

  const cur = () => items[idx];

  const fitMedia = (stage, media, img, imgId) => {
    const sr = stage.getBoundingClientRect();
    if (!sr.width || !sr.height) return;
    const pw = Math.max(40, sr.width - 20);
    const ph = Math.max(40, sr.height - 20);
    const im = imageById(imgId);
    const nw = img.naturalWidth || im?.w || 1000;
    const nh = img.naturalHeight || im?.h || 750;
    const k = Math.min(pw / nw, ph / nh);
    media.style.width = `${Math.max(1, Math.round(nw * k))}px`;
    media.style.height = `${Math.max(1, Math.round(nh * k))}px`;
  };

  let curVb = { vw: 1000, vh: 750 };
  const paintOverlay = () => {
    const it = cur();
    curVb = renderAtlasOverlay(svgEl, textsEl, it.sec, it.imgId, { hidden: hideAnn, editable: annotating, imgEl });
    const ann = atlasAnnOf(it.sec, it.imgId, false);
    const count = ann.strokes.length + ann.texts.length;
    annBtn.textContent = annotating ? '🖍 Annota (attivo)' : (count ? `🖍 Annota (${count})` : '🖍 Annota');
    if (pinned && pinned.imgId === it.imgId) {
      renderAtlasOverlay(pinSvgEl, pinTextsEl, pinned.sec, pinned.imgId, { hidden: hideAnn, editable: false, imgEl: pinImgEl });
    }
  };

  const scheduleSave = sec => {
    changed = true;
    pendingSec = sec;
    clearTimeout(saveT);
    saveT = setTimeout(() => {
      const s = pendingSec;
      pendingSec = null;
      saveT = 0;
      if (s) saveSection(s);
    }, 650);
  };
  const flushSave = () => {
    clearTimeout(saveT);
    saveT = 0;
    if (pendingSec) { const s = pendingSec; pendingSec = null; saveSection(s); }
  };

  const redoMap = new Map();
  const pushUndo = (imgId, entry, keepRedo = false) => {
    if (!undoMap.has(imgId)) undoMap.set(imgId, []);
    const st = undoMap.get(imgId);
    st.push(entry);
    if (st.length > 60) st.shift();
    if (!keepRedo) redoMap.delete(imgId);
  };
  // v5.10: Ripeti, come in Scrivi sull’immagine e nel Blocco note
  const pushRedo = (imgId, entry) => { if (!redoMap.has(imgId)) redoMap.set(imgId, []); redoMap.get(imgId).push(entry); };
  const redoAnn = () => {
    const it = cur();
    const st = redoMap.get(it.imgId);
    if (!st || !st.length) { toast('Niente da ripetere su questa tavola'); return; }
    const u = st.pop();
    const ann = atlasAnnOf(it.sec, it.imgId, true);
    if (u.kind === 'add-stroke') { ann.strokes.push(u.item); pushUndo(it.imgId, { kind: 'add-stroke', id: u.item.id }, true); }
    else if (u.kind === 'del-stroke') { const x = ann.strokes.find(s2 => s2.id === u.id); ann.strokes = ann.strokes.filter(s2 => s2.id !== u.id); if (x) pushUndo(it.imgId, { kind: 'del-stroke', item: x }, true); }
    else if (u.kind === 'add-text') { ann.texts.push(u.item); pushUndo(it.imgId, { kind: 'add-text', id: u.item.id }, true); }
    else if (u.kind === 'del-text') { const x = ann.texts.find(t => t.id === u.id); ann.texts = ann.texts.filter(t => t.id !== u.id); if (x) pushUndo(it.imgId, { kind: 'del-text', item: { ...x } }, true); }
    else if (u.kind === 'edit-text') { const t = ann.texts.find(x => x.id === u.prev.id); if (t) { pushUndo(it.imgId, { kind: 'edit-text', prev: { ...t } }, true); Object.assign(t, u.prev); } }
    else if (u.kind === 'clear') { pushUndo(it.imgId, { kind: 'clear', prev: { strokes: [...ann.strokes], texts: ann.texts.map(x => ({ ...x })) } }, true); ann.strokes = u.prev.strokes; ann.texts = u.prev.texts; }
    paintOverlay();
    scheduleSave(it.sec);
  };

  const undoAnn = () => {
    const it = cur();
    const st = undoMap.get(it.imgId);
    if (!st || !st.length) { toast('Niente da annullare su questa tavola'); return; }
    const u = st.pop();
    const ann = atlasAnnOf(it.sec, it.imgId, true);
    if (u.kind === 'add-stroke') { const x = ann.strokes.find(s => s.id === u.id); ann.strokes = ann.strokes.filter(s => s.id !== u.id); if (x) pushRedo(it.imgId, { kind: 'add-stroke', item: x }); }
    else if (u.kind === 'del-stroke') { ann.strokes.push(u.item); pushRedo(it.imgId, { kind: 'del-stroke', id: u.item.id }); }
    else if (u.kind === 'add-text') { const x = ann.texts.find(t => t.id === u.id); ann.texts = ann.texts.filter(t => t.id !== u.id); if (x) pushRedo(it.imgId, { kind: 'add-text', item: { ...x } }); }
    else if (u.kind === 'del-text') { ann.texts.push(u.item); pushRedo(it.imgId, { kind: 'del-text', id: u.item.id }); }
    else if (u.kind === 'edit-text') {
      const t = ann.texts.find(x => x.id === u.prev.id);
      if (t) { pushRedo(it.imgId, { kind: 'edit-text', prev: { ...t } }); Object.assign(t, u.prev); }
    } else if (u.kind === 'clear') {
      pushRedo(it.imgId, { kind: 'clear', prev: { strokes: [...ann.strokes], texts: ann.texts.map(x => ({ ...x })) } });
      ann.strokes = u.prev.strokes;
      ann.texts = u.prev.texts;
    }
    paintOverlay();
    scheduleSave(it.sec);
  };

  const cancelActiveDraw = () => {
    if (drawCur && drawCur.path && drawCur.path.isConnected) drawCur.path.remove();
    drawCur = null;
    dragTxt = null;
  };

  const drawingActive = () => annotating && annTool !== 'hand';

  const hasStylusTouch = e => [...(e?.touches || [])].some(t => t.touchType === 'stylus');
  const mainZP = attachZoomPan(stageEl, mediaEl, {
    allowSwipe: true,
    onSwipe: dir => step(dir),
    onZoomChange: sc => {
      zoomPill.hidden = sc <= 1.04;
      zoomPill.textContent = `${Math.round(sc * 100)}%`;
    },
    // v4.22: quando scrivi o evidenzi l’immagine resta bloccata (niente spostamento con penna o palmo)
    canSingleTouch: e => !drawingActive() && !penDown && !hasStylusTouch(e),
    canPointer: () => !drawingActive(),
    canPinch: e => !drawingActive() || (!penDown && !drawCur && !dragTxt && Date.now() - penUpAt > 180 && !hasStylusTouch(e)),
    onPinchStart: cancelActiveDraw
  });
  const pinZP = attachZoomPan(pinStageEl, pinMediaEl, { allowSwipe: false });

  const ro = new ResizeObserver(() => {
    const it = cur();
    if (it) fitMedia(stageEl, mediaEl, imgEl, it.imgId);
    if (pinned) fitMedia(pinStageEl, pinMediaEl, pinImgEl, pinned.imgId);
  });
  ro.observe(stageEl);
  ro.observe(pinStageEl);

  imgEl.addEventListener('load', () => {
    const it = cur();
    if (!it) return;
    fitMedia(stageEl, mediaEl, imgEl, it.imgId);
    paintOverlay();
  });
  pinImgEl.addEventListener('load', () => {
    if (!pinned) return;
    fitMedia(pinStageEl, pinMediaEl, pinImgEl, pinned.imgId);
    renderAtlasOverlay(pinSvgEl, pinTextsEl, pinned.sec, pinned.imgId, { hidden: hideAnn, editable: false, imgEl: pinImgEl });
  });

  const paintAnnBar = () => {
    annBar.hidden = !annotating;
    annBtn.setAttribute('aria-pressed', String(annotating));
    annBtn.classList.toggle('on', annotating);
    stageEl.classList.toggle('av-drawing', drawingActive());
    stageEl.dataset.atool = annotating ? annTool : '';
    $$('[data-atool]', annBar).forEach(b => {
      const on = b.dataset.atool === annTool;
      b.setAttribute('aria-pressed', String(on));
      b.classList.toggle('on', on);
    });
    $$('[data-acol]', annBar).forEach(b => b.classList.toggle('on', b.dataset.acol === annColor));
    $$('[data-asz]', annBar).forEach(b => b.classList.toggle('on', b.dataset.asz === annSize));
    const visBtn = $('[data-aact="toggle-vis"]', annBar);
    visBtn.setAttribute('aria-pressed', String(hideAnn));
    visBtn.classList.toggle('on', hideAnn);
    visBtn.textContent = hideAnn ? '🙈' : '👁';
    visBtn.title = hideAnn ? 'Mostra i segni' : 'Nascondi i segni';
    paintOverlay();
  };

  // Popover inline per aggiungere/modificare note di testo o confermare pulizia (non usa #modalRoot)
  const openPop = html => {
    popBg.innerHTML = `<div class="av-pop" role="dialog" aria-modal="true">${html}</div>`;
    popBg.hidden = false;
  };
  const closePop = () => {
    popBg.hidden = true;
    popBg.innerHTML = '';
  };
  popBg.addEventListener('click', e => { if (e.target === popBg) closePop(); });

  const openTextEditor = ({ x, y, existing = null }) => {
    const it = cur();
    const initColor = existing ? existing.c : annColor;
    const initVal = existing ? existing.t : '';
    let pickedColor = initColor;
    openPop(`
      <h3>${existing ? 'Modifica nota sulla tavola' : 'Nuova nota sulla tavola'}</h3>
      <textarea class="input av-pop-ta" id="avTxtInput" rows="3" placeholder="Es. Nervo vago (X) – fibre parasimpatiche">${esc(initVal)}</textarea>
      <div class="av-ann-colors av-pop-cols">
        ${ATLAS_COLORS.map(c => `<button type="button" class="av-cdot ${c.key === pickedColor ? 'on' : ''}" data-pcol="${c.key}" style="--c:${c.dot}" title="${esc(c.name)}" aria-label="${esc(c.name)}"></button>`).join('')}
      </div>
      <div class="av-pop-acts">
        ${existing ? '<button type="button" class="btn sm ghost danger" data-pop="del">Elimina</button>' : ''}
        <button type="button" class="btn sm ghost" data-pop="cancel">Annulla</button>
        <button type="button" class="btn sm primary" data-pop="ok">Salva</button>
      </div>`);
    const inp = $('#avTxtInput', popBg);
    setTimeout(() => { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }, 20);
    $$('[data-pcol]', popBg).forEach(b => b.addEventListener('click', () => {
      pickedColor = b.dataset.pcol;
      $$('[data-pcol]', popBg).forEach(k => k.classList.toggle('on', k.dataset.pcol === pickedColor));
    }));
    const saveTxt = () => {
      const val = inp.value.trim();
      const ann = atlasAnnOf(it.sec, it.imgId, true);
      if (!val) {
        if (existing) {
          ann.texts = ann.texts.filter(t => t.id !== existing.id);
          pushUndo(it.imgId, { kind: 'del-text', item: { ...existing } });
          paintOverlay(); scheduleSave(it.sec);
        }
        closePop();
        return;
      }
      if (existing) {
        pushUndo(it.imgId, { kind: 'edit-text', prev: { ...existing } });
        existing.t = val;
        existing.c = pickedColor;
        existing.sz = annSize;
      } else {
        const nt = { id: uid(), x: +x.toFixed(4), y: +y.toFixed(4), t: val, c: pickedColor, sz: annSize };
        ann.texts.push(nt);
        pushUndo(it.imgId, { kind: 'add-text', id: nt.id });
      }
      if (hideAnn) { hideAnn = false; paintAnnBar(); }
      else paintOverlay();
      scheduleSave(it.sec);
      closePop();
    };
    $('[data-pop="cancel"]', popBg).onclick = closePop;
    $('[data-pop="ok"]', popBg).onclick = saveTxt;
    const delBtn = $('[data-pop="del"]', popBg);
    if (delBtn && existing) delBtn.onclick = () => {
      const ann = atlasAnnOf(it.sec, it.imgId, true);
      ann.texts = ann.texts.filter(t => t.id !== existing.id);
      pushUndo(it.imgId, { kind: 'del-text', item: { ...existing } });
      paintOverlay();
      scheduleSave(it.sec);
      closePop();
    };
    inp.addEventListener('keydown', e => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); saveTxt(); }
    });
  };

  // Coordinate normalizzate 0..1 relative alla tavola (funziona a qualsiasi zoom/pan!)
  const normPoint = e => {
    const r = mediaEl.getBoundingClientRect();
    if (!r.width || !r.height) return null;
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    return [Math.max(0, Math.min(1, x)), Math.max(0, Math.min(1, y))];
  };

  const eraseAt = e => {
    const it = cur();
    const ann = atlasAnnOf(it.sec, it.imgId, false);
    if (!ann.strokes.length && !ann.texts.length) return;
    const hitTxt = e.target.closest?.('.av-txt');
    if (hitTxt) {
      const t = ann.texts.find(x => x.id === hitTxt.dataset.tid);
      if (t) {
        ann.texts = ann.texts.filter(x => x !== t);
        pushUndo(it.imgId, { kind: 'del-text', item: { ...t } });
        paintOverlay();
        scheduleSave(it.sec);
        return;
      }
    }
    // Hit test geometrico sui tratti (molto più affidabile di elementFromPoint su tratti sottili)
    const pt = normPoint(e);
    if (!pt) return;
    const px = pt[0] * curVb.vw, py = pt[1] * curVb.vh;
    for (let i = ann.strokes.length - 1; i >= 0; i--) {
      const s = ann.strokes[i];
      const rad = Math.max(18, (s.w || 6) * 0.75);
      const hit = (s.p || []).some(([x, y]) => Math.hypot(x * curVb.vw - px, y * curVb.vh - py) <= rad);
      if (hit) {
        ann.strokes.splice(i, 1);
        pushUndo(it.imgId, { kind: 'del-stroke', item: s });
        paintOverlay();
        scheduleSave(it.sec);
        return;
      }
    }
  };

  // Gestione scrittura, evidenziazione, gomma e trascinamento note sulla tavola
  const onAnnDown = e => {
    if (!drawingActive()) return;
    if (e.pointerType === 'pen') { penSeen = true; penDown = true; mainZP.cancel(); }
    if (e.pointerType === 'touch' && penSeen) { e.preventDefault(); return; } // scarto palmo: il palmo non scrive e non sposta la tavola
    if (e.button > 0 && !penErases(e)) return;

    const it = cur();
    const isEraser = annTool === 'eraser' || penErases(e);
    const txtEl = e.target.closest?.('.av-txt');

    if (isEraser) {
      e.preventDefault();
      e.stopPropagation();
      try { stageEl.setPointerCapture(e.pointerId); } catch { /* ignora */ }
      drawCur = { id: e.pointerId, kind: 'eraser' };
      eraseAt(e);
      return;
    }

    // Trascinamento o modifica di una nota di testo esistente
    if (txtEl && annTool === 'text') {
      const ann = atlasAnnOf(it.sec, it.imgId, false);
      const t = ann.texts.find(x => x.id === txtEl.dataset.tid);
      if (!t) return;
      e.preventDefault();
      e.stopPropagation();
      try { stageEl.setPointerCapture(e.pointerId); } catch { /* ignora */ }
      dragTxt = { id: e.pointerId, item: t, el: txtEl, x0: e.clientX, y0: e.clientY, prev: { ...t }, moved: false };
      return;
    }

    if (annTool === 'text') {
      const pt = normPoint(e);
      if (!pt) return;
      e.preventDefault();
      e.stopPropagation();
      openTextEditor({ x: pt[0], y: pt[1] });
      return;
    }

    // Penna o Evidenziatore Stabilo Pastello
    const pt = normPoint(e);
    if (!pt) return;
    e.preventDefault();
    e.stopPropagation();
    if (hideAnn) { hideAnn = false; paintAnnBar(); }
    try { stageEl.setPointerCapture(e.pointerId); } catch { /* ignora */ }

    const col = atlasColorOf(annColor);
    const isHl = annTool === 'hl';
    const strokeCol = isHl ? col.hl : col.pen;
    const strokeW = isHl ? HL_WIDTH[annSize] : PEN_WIDTH[annSize];

    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('class', isHl ? 'av-hl' : 'av-pen');
    path.setAttribute('stroke', strokeCol);
    path.setAttribute('stroke-width', String(strokeW));
    const layer = svgEl.querySelector(isHl ? '.av-hl-layer' : '.av-pen-layer') || svgEl;
    layer.appendChild(path);

    drawCur = { id: e.pointerId, kind: annTool, color: strokeCol, w: strokeW, path, pts: [pt] };
    path.setAttribute('d', inkPath([[+(pt[0] * curVb.vw).toFixed(2), +(pt[1] * curVb.vh).toFixed(2)]]));
  };

  const onAnnMove = e => {
    if (dragTxt && e.pointerId === dragTxt.id) {
      const dx = e.clientX - dragTxt.x0, dy = e.clientY - dragTxt.y0;
      if (!dragTxt.moved && Math.hypot(dx, dy) > 6) dragTxt.moved = true;
      if (dragTxt.moved) {
        const pt = normPoint(e);
        if (pt) {
          dragTxt.item.x = +pt[0].toFixed(4);
          dragTxt.item.y = +pt[1].toFixed(4);
          dragTxt.el.style.left = `${(dragTxt.item.x * 100).toFixed(3)}%`;
          dragTxt.el.style.top = `${(dragTxt.item.y * 100).toFixed(3)}%`;
        }
      }
      return;
    }
    if (!drawCur || e.pointerId !== drawCur.id) return;
    if (drawCur.kind === 'eraser') { eraseAt(e); return; }
    const evs = (e.getCoalescedEvents && e.getCoalescedEvents().length) ? e.getCoalescedEvents() : [e];
    for (const ev of evs) {
      const pt = normPoint(ev);
      if (!pt) continue;
      const last = drawCur.pts[drawCur.pts.length - 1];
      if (Math.hypot((pt[0] - last[0]) * curVb.vw, (pt[1] - last[1]) * curVb.vh) >= 1.8) {
        drawCur.pts.push(pt);
      }
    }
    drawCur.path.setAttribute('d', inkPath(drawCur.pts.map(([x, y]) => [+(x * curVb.vw).toFixed(2), +(y * curVb.vh).toFixed(2)])));
  };

  const onAnnUp = e => {
    if (e.pointerType === 'pen') { penDown = false; penUpAt = Date.now(); }
    if (dragTxt && e.pointerId === dragTxt.id) {
      const d = dragTxt;
      dragTxt = null;
      const it = cur();
      if (d.moved) {
        pushUndo(it.imgId, { kind: 'edit-text', prev: d.prev });
        scheduleSave(it.sec);
      } else {
        openTextEditor({ x: d.item.x, y: d.item.y, existing: d.item });
      }
      return;
    }
    if (!drawCur || e.pointerId !== drawCur.id) return;
    const c = drawCur;
    drawCur = null;
    if (c.kind === 'eraser') return;
    const it = cur();
    const ann = atlasAnnOf(it.sec, it.imgId, true);
    const stroke = {
      id: uid(),
      k: c.kind === 'hl' ? 'hl' : 'pen',
      c: c.color,
      w: c.w,
      p: c.pts.map(([x, y]) => [+x.toFixed(4), +y.toFixed(4)])
    };
    ann.strokes.push(stroke);
    pushUndo(it.imgId, { kind: 'add-stroke', id: stroke.id });
    paintOverlay();
    scheduleSave(it.sec);
  };

  stageEl.addEventListener('pointerdown', onAnnDown);
  stageEl.addEventListener('pointermove', onAnnMove);
  stageEl.addEventListener('pointerup', onAnnUp);
  stageEl.addEventListener('pointercancel', e => { if (e.pointerType === 'pen') { penDown = false; penUpAt = Date.now(); } cancelActiveDraw(); });
  stageEl.addEventListener('contextmenu', e => { if (annotating) e.preventDefault(); });
  twoFingerTap(stageEl, () => undoAnn(), () => annotating && penSeen && !penDown && !drawCur);

  // Eventi barra strumenti di annotazione
  annBar.addEventListener('click', e => {
    const t = e.target.closest('[data-atool]');
    if (t) {
      annTool = t.dataset.atool;
      S().atlasTool = annTool; Settings.save();
      paintAnnBar();
      return;
    }
    const c = e.target.closest('[data-acol]');
    if (c) {
      annColor = c.dataset.acol;
      if (annTool === 'eraser' || annTool === 'hand') annTool = 'hl';
      S().atlasColor = annColor; S().atlasTool = annTool; Settings.save();
      paintAnnBar();
      return;
    }
    const sz = e.target.closest('[data-asz]');
    if (sz) {
      annSize = sz.dataset.asz;
      S().atlasSize = annSize; Settings.save();
      paintAnnBar();
      return;
    }
    const a = e.target.closest('[data-aact]')?.dataset.aact;
    if (!a) return;
    if (a === 'undo') undoAnn();
    else if (a === 'redo') redoAnn();
    else if (a === 'toggle-vis') { hideAnn = !hideAnn; paintAnnBar(); }
    else if (a === 'done') { annotating = false; paintAnnBar(); }
    else if (a === 'clear') {
      const it = cur();
      const ann = atlasAnnOf(it.sec, it.imgId, false);
      if (!ann.strokes.length && !ann.texts.length) { toast('Nessun segno da cancellare'); return; }
      openPop(`
        <h3>Cancellare i segni su questa tavola?</h3>
        <p class="hint">Verranno rimossi ${ann.strokes.length} tratti e ${ann.texts.length} note (puoi comunque fare Annulla).</p>
        <div class="av-pop-acts">
          <button type="button" class="btn sm ghost" data-pop="no">Annulla</button>
          <button type="button" class="btn sm danger-solid" data-pop="yes">Cancella tutto</button>
        </div>`);
      $('[data-pop="no"]', popBg).onclick = closePop;
      $('[data-pop="yes"]', popBg).onclick = () => {
        const curAnn = atlasAnnOf(it.sec, it.imgId, true);
        pushUndo(it.imgId, { kind: 'clear', prev: { strokes: [...curAnn.strokes], texts: curAnn.texts.map(x => ({ ...x })) } });
        curAnn.strokes = [];
        curAnn.texts = [];
        paintOverlay();
        scheduleSave(it.sec);
        closePop();
      };
    }
  });

  const renderStrip = () => {
    stripEl.hidden = items.length <= 1;
    if (items.length <= 1) return;
    stripEl.innerHTML = items.map((it, i) => {
      const u = imageUrl(it.imgId) || MISSING_IMG;
      return `<button type="button" class="av-th ${i === idx ? 'on' : ''}" data-av-go="${i}" aria-label="Immagine ${i + 1}" title="${hideTitles ? `Immagine ${i + 1}` : esc(it.sec.title)}"><img src="${u}" alt="" loading="lazy"></button>`;
    }).join('');
  };

  const renderPin = () => {
    const pane = $('#avPinPane', root);
    const body = $('#avBody', root);
    pane.hidden = !pinned;
    body.classList.toggle('comparing', !!pinned);
    const pinBtn = $('[data-av="pin"]', root);
    pinBtn.setAttribute('aria-pressed', String(!!pinned));
    pinBtn.classList.toggle('on', !!pinned);
    requestAnimationFrame(() => {
      const it = cur();
      if (it) fitMedia(stageEl, mediaEl, imgEl, it.imgId);
      if (pinned) fitMedia(pinStageEl, pinMediaEl, pinImgEl, pinned.imgId);
    });
    if (!pinned) return;
    pinImgEl.src = imageUrl(pinned.imgId) || MISSING_IMG;
    pinZP.reset(false);
    $('#avPinTitle', root).textContent = hideTitles ? 'Tavola bloccata' : `${pinned.sec.title}${pinned.photoTotal > 1 ? ` (${pinned.photoIdx + 1}/${pinned.photoTotal})` : ''}`;
    renderAtlasOverlay(pinSvgEl, pinTextsEl, pinned.sec, pinned.imgId, { hidden: hideAnn, editable: false, imgEl: pinImgEl });
  };

  const renderDrawer = () => {
    drawerEl.hidden = !notesOpen;
    const btn = $('[data-av="notes"]', root);
    btn.setAttribute('aria-pressed', String(notesOpen));
    btn.classList.toggle('on', notesOpen);
    if (!notesOpen) return;
    const it = cur();
    const s = it.sec;
    $('#avDrawerTitle', root).textContent = hideTitles && !revealed ? 'Note della scheda' : s.title;
    const linked = (s.sp?.links || []).map(secById).filter(Boolean);
    const meta = [cfg.types[s.sp?.type], s.sp?.group, ...tagsOf(s).map(t => `#${t}`)].filter(Boolean).join(' · ');
    const body = $('#avDrawerBody', root);
    body.innerHTML = `
      ${meta ? `<p class="av-drawer-meta">${esc(meta)}</p>` : ''}
      ${s.md.trim() ? `<article class="notes av-notes">${renderMd(s.md)}</article>` : '<p class="hint">Nessuna nota scritta per questa scheda.</p>'}
      ${linked.length ? `<div class="av-drawer-links"><span class="lbl">Collegata a</span><div class="tags">${linked.map(x => `<a class="tag" href="#/sec/${x.id}/read" data-av-close>${esc(x.title)}</a>`).join('')}</div></div>` : ''}`;
    hydrateImages(body);
  };

  const renderSlide = () => {
    flushSave();
    cancelActiveDraw();
    const it = cur();
    const s = it.sec;
    mainZP.reset(false);
    ImgNotes.stopAdd();
    $$('.imn-layer', mediaEl).forEach(l => l.remove());
    imgEl.src = imageUrl(it.imgId) || MISSING_IMG;
    mediaEl.classList.add('imn-fill');
    ImgNotes.attach(mediaEl, imgEl, it.imgId);
    { const nI = ImgNotes.of(it.imgId).length; const bI = $('#avImnBtn', root); if (bI) { bI.textContent = `💬 Definizioni${nI ? ` (${nI})` : ''}`; bI.classList.remove('on'); bI.setAttribute('aria-pressed', 'false'); } }
    imgEl.alt = hideTitles && !revealed ? 'Tavola' : (it.cap || s.title);
    fitMedia(stageEl, mediaEl, imgEl, it.imgId);
    paintOverlay();

    const counter = `<span class="av-cnt">${idx + 1} / ${items.length}${it.photoTotal > 1 ? ` · foto ${it.photoIdx + 1}/${it.photoTotal}` : ''}</span>`;
    const sub = [cfg.types[s.sp?.type], s.sp?.group, it.cap && it.cap !== s.title ? it.cap : ''].filter(Boolean).join(' · ');
    if (hideTitles && !revealed) {
      $('#avInfo', root).innerHTML = `${counter}<button type="button" class="av-reveal-btn" data-av="reveal">Tocca per vedere il titolo</button>`;
    } else {
      $('#avInfo', root).innerHTML = `${counter}<div class="av-tbox"><strong class="av-t">${esc(s.title)}</strong>${sub ? `<span class="av-s">${esc(sub)}</span>` : ''}</div>`;
    }

    $('[data-av="prev"]', root).hidden = items.length <= 1;
    $('[data-av="next"]', root).hidden = items.length <= 1;
    const hasLbl = (labelSets(s)[it.imgId]?.masks || []).length > 0;
    $('#avLblBtn', root).textContent = hasLbl ? '🏷 Ripassa etichette' : '🏷 Etichette';
    $('#avRecropBtn', root).hidden = !(typeof imageSourceOf === 'function' && imageSourceOf(it.imgId));
    // v5.08: in quali sezioni è usata questa tavola (nascosto mentre ripassi senza nomi)
    const usedEl = $('#avUsed', root);
    if (usedEl) {
      const ids = [...(atlasUsageMap().get(it.imgId) || [])].map(secById).filter(Boolean);
      usedEl.hidden = hideTitles && !revealed;
      usedEl.innerHTML = ids.length
        ? `<span class="av-used-l">Nelle sezioni:</span>${ids.slice(0, 8).map(x => `<a class="av-used-a" data-av-close href="#/sec/${x.id}/read">${esc(x.title)}</a>`).join('')}${ids.length > 8 ? `<span class="av-used-l">e altre ${ids.length - 8}</span>` : ''}<button type="button" class="av-used-a av-used-add" data-av="tosec">📌 Un’altra</button>`
        : `<span class="av-used-l">Non è ancora in nessuna sezione.</span><button type="button" class="av-used-a av-used-add" data-av="tosec">📌 Mettila in una sezione</button>`;
      const ai = tavAiOf(it.sec, it.imgId);
      if (ai && (ai.structs || []).length) usedEl.insertAdjacentHTML('beforeend', `<button type="button" class="av-used-a" data-av="structs" title="Le strutture lette dall’AI">✨ ${ai.structs.length} strutture</button>`);
    }

    const hideBtn = $('[data-av="hide"]', root);
    hideBtn.setAttribute('aria-pressed', String(hideTitles));
    hideBtn.classList.toggle('on', hideTitles);

    $$('.av-th', stripEl).forEach((b, i) => {
      const on = i === idx;
      b.classList.toggle('on', on);
      if (on) b.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
    });
    if (notesOpen) renderDrawer();
  };

  const step = dir => {
    if (items.length <= 1) return;
    idx = (idx + dir + items.length) % items.length;
    revealed = false;
    renderSlide();
  };

  const close = (notify = true) => {
    flushSave();
    ImgNotes.stopAdd(); ImgNotes.closePop();
    ro.disconnect();
    mainZP.destroy();
    pinZP.destroy();
    document.removeEventListener('keydown', onKey, true);
    root.innerHTML = '';
    if (notify && changed && onChanged) onChanged();
  };

  // v5.03: ritaglia, scrivi, sposta… come per le immagini delle sezioni. Il visore si chiude,
  // l’operazione lavora sulla scheda e poi si riapre sulla stessa foto (anche se ha cambiato id).
  const runImgOp = async op => {
    const it0 = cur();
    const sec = it0.sec, oldId = it0.imgId, pos = it0.photoIdx || 0;
    const first = items.findIndex(x => x.sec.id === sec.id);
    close(false);
    // il tocco che ha scelto l’azione finisce prima che si apra la finestra successiva
    await new Promise(r => setTimeout(r, 30));
    let ok = false;
    try { ok = !!(await op(sec, oldId)); } catch (err) { toast(err.message || 'Operazione non riuscita', 'err'); }
    // alcune finestre (Sposta) restano aperte dopo aver risposto: aspetto che le chiudi, anche quelle che seguono
    const mr = $('#modalRoot');
    for (let quiet = 0, n = 0; quiet < 3 && n < 9000; n++) {
      await new Promise(r => setTimeout(r, 150));
      quiet = mr.children.length ? 0 : quiet + 1;
    }
    if (ok) { rehydrateMissing(); $$(`img[data-img="${oldId}"]`).forEach(x => { x.dataset.state = ''; }); hydrateImages(document.body); }
    const fresh = atlasSlidesFrom([secById(sec.id) || sec]);
    const next = items.filter(x => x.sec.id !== sec.id);
    const at = first < 0 ? 0 : first;
    next.splice(at, 0, ...fresh);
    // le altre schede tengono il numero giusto di foto
    if (!next.length) { if ((ok || changed) && onChanged) onChanged(); return; }
    let i2 = fresh.findIndex(x => x.imgId === oldId);
    if (i2 < 0) i2 = Math.min(pos, fresh.length - 1);
    const startIdx2 = fresh.length ? at + Math.max(0, i2) : Math.min(at, next.length - 1);
    openAtlasViewer({ kind, items: next, startIdx: startIdx2, onChanged, dirty: ok || changed, blind: hideTitles });
  };

  const onKey = e => {
    const typing = e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
    if (e.key === 'Escape') {
      e.stopPropagation();
      if ($('.imn-pop')) { ImgNotes.closePop(); return; }
      if (ImgNotes._add) { ImgNotes.stopAdd(); return; }
      if (!popBg.hidden) { closePop(); return; }
      if (annotating) { annotating = false; paintAnnBar(); return; }
      close();
      return;
    }
    if (typing) return;
    if ((e.ctrlKey || e.metaKey) && annotating && ((e.key.toLowerCase() === 'z' && e.shiftKey) || e.key.toLowerCase() === 'y')) { e.preventDefault(); redoAnn(); return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && annotating) { e.preventDefault(); undoAnn(); return; }
    if (e.key === 'ArrowRight') { e.preventDefault(); step(1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
    else if (e.key === '+' || e.key === '=') { e.preventDefault(); mainZP.zoomStep(1.3); }
    else if (e.key === '-') { e.preventDefault(); mainZP.zoomStep(1 / 1.3); }
    else if (e.key === '0') { e.preventDefault(); mainZP.reset(true); }
    else if (e.key === 'h' || e.key === 'H') { e.preventDefault(); toggleHide(); }
    else if (e.key === 'n' || e.key === 'N') { e.preventDefault(); notesOpen = !notesOpen; renderDrawer(); }
    else if (e.key === 'p' || e.key === 'P') { e.preventDefault(); togglePin(); }
  };
  document.addEventListener('keydown', onKey, true);

  const toggleHide = () => {
    hideTitles = !hideTitles;
    revealed = false;
    S().atlasHideTitles = hideTitles;
    Settings.save();
    renderStrip();
    renderPin();
    renderSlide();
  };
  const togglePin = () => {
    if (pinned) { pinned = null; renderPin(); return; }
    pinned = cur();
    renderPin();
    toast('Tavola bloccata a sinistra: scorri a destra per confrontare');
  };

  root.firstElementChild.addEventListener('click', async e => {
    const lnk = e.target.closest('[data-av-close]');
    if (lnk) { e.preventDefault(); const href = lnk.getAttribute('href'); close(); if (href) go(href); return; }
    const th = e.target.closest('[data-av-go]');
    if (th) { idx = +th.dataset.avGo; revealed = false; renderSlide(); return; }
    const act = e.target.closest('[data-av]')?.dataset.av;
    if (!act) return;
    const it = cur();
    if (act === 'close') close();
    else if (act === 'prev') step(-1);
    else if (act === 'next') step(1);
    else if (act === 'hide') toggleHide();
    else if (act === 'reveal') { revealed = true; renderSlide(); }
    else if (act === 'pin') togglePin();
    else if (act === 'unpin') { pinned = null; renderPin(); }
    else if (act === 'swap' && pinned) {
      const oldPin = pinned;
      const oldIdx = items.indexOf(oldPin);
      pinned = it;
      if (oldIdx >= 0) idx = oldIdx;
      revealed = false;
      renderPin();
      renderSlide();
    }
    else if (act === 'ann') { annotating = !annotating; paintAnnBar(); }
    else if (act === 'notes') { notesOpen = !notesOpen; renderDrawer(); }
    else if (act === 'open') { close(); go(`#/sec/${it.sec.id}/read`); }
    else if (act === 'imn') {
      const bI = $('#avImnBtn', root);
      if (ImgNotes._add) { ImgNotes.stopAdd(); return; }
      if (annotating) { annotating = false; paintAnnBar(); }
      bI.classList.add('on'); bI.setAttribute('aria-pressed', 'true');
      ImgNotes.startAdd(mediaEl, imgEl, it.imgId, { onEnd: () => { const nI = ImgNotes.of(it.imgId).length; bI.textContent = `💬 Definizioni${nI ? ` (${nI})` : ''}`; bI.classList.remove('on'); bI.setAttribute('aria-pressed', 'false'); } });
    }
    else if (act === 'edit') { close(); go(`#/sec/${it.sec.id}/edit`); }
    else if (act === 'labels') { close(); startLabels(it.sec, it.imgId); }
    else if (act === 'io') { close(); openOcclusionEditor({ imageId: it.imgId, notebookId: it.sec.notebookId, sectionId: it.sec.id }); }
    else if (act === 'recrop') {
      await runImgOp((sec, id) => recropImage(id));
    }
    else if (act === 'crop') {
      await runImgOp(cropSectionImage);
    }
    else if (act === 'structs') {
      // ogni finestra si apre con il visore chiuso, che poi si riapre sulla stessa tavola
      await runImgOp(async (sec, id) => {
        const ai = tavAiOf(sec, id);
        if (!ai) return false;
        await new Promise(res => openSheet(`<h2>✨ Strutture lette dall’AI</h2>${ai.desc ? `<p class="hint">${esc(ai.desc)}</p>` : ''}<ul class="at-structs">${(ai.structs || []).map(x => `<li>${esc(x)}</li>`).join('')}</ul><div class="modal-actions"><button class="btn primary" type="button" data-sc="ok">Chiudi</button></div>`, { label: 'Strutture', onClose: res }).el.addEventListener('click', e => { if (e.target.closest('[data-sc]')) $('#modalRoot').innerHTML = ''; res(); }));
        return false;
      });
    }
    else if (act === 'tosec') {
      await runImgOp(async (sec, id) => { await atlasImageToSection(sec, id, it.cap); return true; });
    }
    else if (act === 'more') {
      // v5.09: il menu si apre con il visore chiuso (prima, chiudendo il menu sparivano anche le tavole)
      await runImgOp(async (sec, id) => {
        const rowInfo = typeof imgRowInfo === 'function' ? imgRowInfo(sec.md || '', id) : null;
        const k = await actionSheet('Altro su questa immagine', [
          { key: 'ink', label: `✏️ ${imgInkOf(sec)[id] ? 'Modifica le scritte' : 'Scrivi sull’immagine'} (frecce, forme, testo)` },
          { key: 'move', label: '↕ Sposta (su, giù, in un’altra scheda) o elimina' },
          { key: 'size', label: '↔ Dimensione e posizione nella scheda' },
          ...(atlasImagesOf(sec).length > 1 ? [{ key: 'row', label: rowInfo && rowInfo.row.length > 1 ? '⇆ Affiancate: separa…' : '⇆ Affianca a un’altra immagine della scheda' }] : []),
          { key: 'tosec', label: '📌 Metti in una sezione (sotto un paragrafo)' },
          { key: 'meta', label: `✎ Nome, ${(cfg.groupLabel || 'regione').toLowerCase()} e tag della tavola` },
          { key: 'ai', label: tavAiOf(sec, id) ? '✨ Rileggi con l’AI (nome, tag, strutture)' : '✨ Leggi con l’AI (nome, tag, strutture)' }
        ]);
        await new Promise(r => setTimeout(r, 30));
        if (k === 'ink') return openImageInkEditor(sec, id);
        if (k === 'move') return moveImageFlow(sec, id);
        if (k === 'size') return imageSizeSheet(sec, id);
        if (k === 'row') return imageRowFlow(sec, id);
        if (k === 'tosec') { await atlasImageToSection(sec, id, it.cap); return true; }
        if (k === 'ai') return tavAiReadOne(cfg, sec, id);
        if (k === 'meta') {
          // con una sola immagine il nome della tavola è il titolo della scheda (e la didascalia lo segue)
          const oldTitle = sec.title;
          const r = await specialSheet(cfg, sec);
          if (!r) return false;
          if (atlasImagesOf(sec).length === 1 && sec.title !== oldTitle) {
            sec.md = String(sec.md).replace(IMG_MD_RE, (m, alt, iid) => (imgAltParse(alt).cap.trim() === oldTitle.trim() || !imgAltParse(alt).cap.trim() || /^foto$/i.test(imgAltParse(alt).cap.trim()) ? imageMd(iid, sec.title) : m));
            await saveSection(sec);
          }
          return true;
        }
        return false;
      });
    }
    else if (act === 'addphoto') {
      const added = await addPhotosToAtlasSec(it.sec);
      if (added.length) {
        changed = true;
        const secImgs = atlasImagesOf(it.sec);
        let lastPos = idx;
        items.forEach((x, i) => {
          if (x.sec.id === it.sec.id) { x.photoTotal = secImgs.length; lastPos = i; }
        });
        const newSlides = added.map((a, k) => ({
          sec: it.sec, imgId: a.id, cap: a.cap,
          photoIdx: secImgs.length - added.length + k, photoTotal: secImgs.length
        }));
        items.splice(lastPos + 1, 0, ...newSlides);
        idx = lastPos + 1;
        revealed = false;
        renderStrip();
        renderSlide();
      }
    }
  });

  paintAnnBar();
  renderStrip();
  renderSlide();
}

const spState = {};
function viewSpecial(kind, p1) {
  const cfg = SPECIALS[kind];
  const nb = specialNb(kind);
  const all = nb ? secsOf(nb.id) : [];
  const st = spState[kind] || (spState[kind] = { q: '', type: '', group: '', tag: '' });
  const allTags = [...new Set(all.flatMap(x => tagsOf(x)))].sort((a, b) => a.localeCompare(b, 'it'));
  if (st.tag && !allTags.includes(st.tag)) st.tag = '';
  const isDiary = kind === 'diary';
  const isAtlas = kind === 'anat' || kind === 'atlas';
  if (isDiary && p1 === 'procs') return viewDiaryProcs(cfg, all);
  if (kind === 'pharma' && p1 === 'compare') return viewPharmaCompare(cfg, all);
  if (isAtlas && p1 === 'quiz') return viewImageQuiz(kind);
  if (isAtlas && p1 === 'ripassa') return viewAtlasReview(kind);
  if (isAtlas) return viewAtlasArchive(kind);
  const density = S().atlasDensity || 'large';
  setView(`
    <header class="page-head">
      <div><h1>${cfg.name}</h1><p class="lede">${cfg.lede}</p></div>
      <div class="actions">
        ${isAtlas ? '<button class="btn" type="button" data-act="sp-batch">＋ Carica tavole</button>' : ''}
        <button class="btn primary" type="button" data-act="sp-new">${isDiary ? 'Nuova giornata' : 'Nuova scheda'}</button>
      </div>
    </header>
    ${isDiary ? `<nav class="tabs" aria-label="Diario"><a href="#/diary" class="tab on" aria-current="page">Giornate${all.length ? ` (${all.length})` : ''}</a><a href="#/diary/procs" class="tab">Procedure</a></nav>` : ''}
    ${isAtlas ? `<nav class="tabs" aria-label="${esc(cfg.name)}"><a href="#/${cfg.route}" class="tab on" aria-current="page">Schede${all.length ? ` (${all.length})` : ''}</a><a href="#/${cfg.route}/quiz" class="tab">Indovina dall’immagine</a></nav>` : ''}
    ${kind === 'pharma' ? `<nav class="tabs" aria-label="Farmacologia"><a href="#/pharma" class="tab on" aria-current="page">Farmaci${all.length ? ` (${all.length})` : ''}</a><a href="#/pharma/compare" class="tab">Confronta</a></nav>` : ''}
    ${all.length ? `
      <div class="inline semei-tools">
        <input type="search" class="input search" id="spQ" placeholder="Cerca" aria-label="Cerca" value="${esc(st.q)}">
        ${isAtlas ? '<button class="btn primary" type="button" data-act="sp-browse" id="spBrowse" title="Apri il visore a schermo intero con swipe">▶ Sfoglia</button>' : ''}
        ${isDiary ? '' : '<button class="btn" type="button" data-act="sp-random" title="Apre una scheda a caso in modalità Orale">Esercitati</button>'}
      </div>
      ${isDiary ? '' : `<div class="tag-cloud" aria-label="Filtra per ${esc(cfg.typeLabel)}">${Object.entries(cfg.types).filter(([k]) => all.some(s => s.sp?.type === k)).map(([k, l]) => `<button type="button" class="tag ${st.type === k ? 'on' : ''}" data-spt="${k}" aria-pressed="${st.type === k}">${l}</button>`).join('')}</div>`}
      ${isAtlas ? '<div class="tag-cloud sp-groups" id="spGroups" aria-label="Filtra per regione"></div>' : ''}
      ${allTags.length ? `<div class="tag-cloud sp-tags" aria-label="Filtra per tag">${allTags.map(t => `<button type="button" class="tag ${st.tag === t ? 'on' : ''}" data-sptag="${esc(t)}" aria-pressed="${st.tag === t}">#${esc(t)}</button>`).join('')}</div>` : ''}
      ${isAtlas ? `
        <div class="anat-bar">
          <span class="hint" id="spSummary"></span>
          <div class="seg sm" role="group" aria-label="Vista griglia">
            <button type="button" data-adens="large" aria-pressed="${density === 'large'}">Grandi</button>
            <button type="button" data-adens="compact" aria-pressed="${density === 'compact'}">Compatte</button>
            <button type="button" data-adens="list" aria-pressed="${density === 'list'}">Elenco</button>
          </div>
        </div>` : ''}
      <div id="spList"></div>` : `
      <div class="empty"><p>${isDiary ? 'Ancora nessuna giornata. Creane una al termine di ogni turno: bastano pochi minuti, e alla fine del tirocinio hai l’elenco di casi e procedure.' : `Ancora nessuna scheda. ${isAtlas ? 'Carica più tavole insieme con “＋ Carica tavole” oppure crea una scheda alla volta.' : `Creane una per ogni ${cfg.noun}: i titoli sono già pronti, poi aggiungi foto (anche come esercizio delle etichette) e video.`}`}</p>
        <div class="inline">
          ${isAtlas ? '<button class="btn primary" type="button" data-act="sp-batch">＋ Carica tavole</button>' : ''}
          <button class="btn ${isAtlas ? '' : 'primary'}" type="button" data-act="sp-new">${isDiary ? 'Nuova giornata' : 'Nuova scheda'}</button>
        </div></div>`}
  `);
  on('[data-act="sp-new"]', 'click', async () => { const s = await specialSheet(cfg); if (s) { toast(isDiary ? 'Giornata creata' : 'Scheda creata'); go(`#/sec/${s.id}/edit`); } });
  on('[data-act="sp-batch"]', 'click', async () => { if (await atlasBatchUploadSheet(cfg)) route(); });

  const filtered = (ignoreGroup = false) => {
    const toks = foldAccents(st.q).split(/\s+/).filter(Boolean);
    return all.filter(s =>
      (!st.type || s.sp?.type === st.type) &&
      (ignoreGroup || !st.group || (s.sp?.group || '') === st.group) &&
      (!st.tag || tagsOf(s).includes(st.tag)) &&
      (!toks.length || toks.every(t => foldAccents(`${s.title} ${s.md} ${Object.values(s.sp || {}).filter(v => typeof v === 'string').join(' ')} ${(s.sp?.procs || []).map(p => p.n).join(' ')} ${tagsOf(s).join(' ')}`).includes(t)))
    );
  };

  let curSlides = [];
  const drawGroupChips = () => {
    const box = $('#spGroups');
    if (!box) return;
    const base = filtered(true);
    const regions = [...new Set(base.map(s => (s.sp?.group || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'it'));
    if (st.group && !regions.includes(st.group)) st.group = '';
    box.hidden = !regions.length;
    box.innerHTML = regions.length
      ? `<span class="sp-grp-lbl">${esc(cfg.groupLabel)}:</span>${regions.map(g => `<button type="button" class="tag grp ${st.group === g ? 'on' : ''}" data-spg="${esc(g)}" aria-pressed="${st.group === g}">${esc(g)}</button>`).join('')}`
      : '';
  };

  const draw = () => {
    const box = $('#spList');
    if (!box) return;
    if (isAtlas) drawGroupChips();
    const list = filtered();
    const groups = new Map();
    const keyOf = s => (isDiary ? (s.sp?.date || '').slice(0, 7) : (s.sp?.group || 'Senza gruppo'));
    list.sort((a, b) => (isDiary ? String(b.sp?.date || '').localeCompare(String(a.sp?.date || '')) : (!!b.sp?.proto - !!a.sp?.proto) || a.title.localeCompare(b.title, 'it')));
    list.forEach(s => { const k = keyOf(s); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(s); });
    const label = k => (isDiary ? (k ? new Date(`${k}-01T12:00`).toLocaleDateString('it-IT', { month: 'long', year: 'numeric' }) : 'Senza data') : k);
    const keys = [...groups.keys()].sort((a, b) => (isDiary ? b.localeCompare(a) : (a === 'Senza gruppo') - (b === 'Senza gruppo') || a.localeCompare(b, 'it')));

    // Ordine coerente con la griglia visualizzata per lo swipe del visore
    const orderedSecs = keys.flatMap(k => groups.get(k));
    curSlides = isAtlas ? atlasSlidesFrom(orderedSecs) : [];
    if (isAtlas) {
      const b = $('#spBrowse');
      if (b) { b.disabled = !curSlides.length; b.textContent = curSlides.length ? `▶ Sfoglia (${curSlides.length})` : '▶ Sfoglia'; }
      const sum = $('#spSummary');
      if (sum) sum.textContent = `${list.length} ${list.length === 1 ? 'scheda' : 'schede'} · ${curSlides.length} ${curSlides.length === 1 ? 'immagine' : 'immagini'}`;
    }

    const dens = S().atlasDensity || 'large';
    const useGrid = isAtlas ? dens !== 'list' : !!cfg.grid;
    box.innerHTML = list.length ? keys.map(k => useGrid ? `<h2 class="sub">${esc(label(k))}</h2><div class="anat-grid ${dens === 'compact' ? 'compact' : ''}">${groups.get(k).map(s => {
      const imgs = atlasImagesOf(s);
      const im = imgs[0]?.id;
      const subTxt = [cfg.types[s.sp?.type], ...tagsOf(s).map(t => `#${t}`)].filter(Boolean).join(' · ');
      return `<div class="anat-card ${im ? 'has-img' : ''}" data-card-sec="${s.id}" tabindex="0" role="button" aria-label="${esc(s.title)}${im ? ': apri nel visore' : ': apri scheda'}">
        <div class="anat-thumb">
          ${im ? `<img class="nb-img" data-img="${im}" alt="">` : '<span class="anat-none">Nessuna immagine</span>'}
          ${imgs.length > 1 ? `<span class="anat-badge">${imgs.length} foto</span>` : ''}
          <div class="anat-quick">
            <button type="button" class="anat-qbtn" data-card-add="${s.id}" title="Aggiungi foto a questa scheda" aria-label="Aggiungi foto">＋</button>
            <a class="anat-qbtn" href="#/sec/${s.id}/read" title="Apri la scheda completa" aria-label="Apri la scheda">📄</a>
          </div>
        </div>
        <span class="anat-t">${esc(s.title)}</span>
        ${subTxt ? `<span class="anat-s">${esc(subTxt)}</span>` : ''}
      </div>`;
    }).join('')}</div>` : `<h2 class="sub">${esc(label(k))}</h2><ul class="list">${groups.get(k).map(s => {
      const imgs = atlasImagesOf(s);
      const nImg = imgs.length;
      const bits = [...specialMetaBits(s), nImg ? `${nImg} foto` : '', ...tagsOf(s).map(t => `#${t}`), s.incomplete ? '⚠ incompleta' : ''].filter(Boolean);
      return `<li class="sp-lrow"><a class="row" href="#/sec/${s.id}/read" ${isAtlas && nImg ? `data-list-view="${s.id}"` : ''}><span class="row-main"><span class="row-title">${esc(s.title)}</span><span class="row-sub">${esc(bits.join(' · '))}</span></span>${isDiary ? '' : statusPill(s)}</a>${isAtlas ? `<a class="btn sm ghost sp-lsec" href="#/sec/${s.id}/read" title="Apri la scheda completa" aria-label="Scheda">📄</a>` : ''}</li>`;
    }).join('')}</ul>`).join('') : '<p class="hint">Niente corrisponde.</p>';
  };

  const openViewerAtSec = secId => {
    const startIdx = curSlides.findIndex(x => x.sec.id === secId);
    if (startIdx < 0) { const s = secById(secId); go(`#/sec/${secId}/${s && s.md.trim() ? 'read' : 'edit'}`); return; }
    openAtlasViewer({ kind, items: [...curSlides], startIdx, onChanged: () => route() });
  };

  draw();
  $('#spQ')?.addEventListener('input', e => { st.q = e.target.value; draw(); });
  on('[data-sptag]', 'click', e => { const k = e.currentTarget.dataset.sptag; st.tag = st.tag === k ? '' : k; $$('[data-sptag]').forEach(b => { b.classList.toggle('on', b.dataset.sptag === st.tag); b.setAttribute('aria-pressed', b.dataset.sptag === st.tag); }); draw(); });
  on('[data-spt]', 'click', e => { const k = e.currentTarget.dataset.spt; st.type = st.type === k ? '' : k; $$('[data-spt]').forEach(b => { b.classList.toggle('on', b.dataset.spt === st.type); b.setAttribute('aria-pressed', b.dataset.spt === st.type); }); draw(); });
  $('#spGroups')?.addEventListener('click', e => {
    const b = e.target.closest('[data-spg]');
    if (!b) return;
    st.group = st.group === b.dataset.spg ? '' : b.dataset.spg;
    draw();
  });
  on('[data-adens]', 'click', e => {
    const d = e.currentTarget.dataset.adens;
    S().atlasDensity = d;
    Settings.save();
    $$('[data-adens]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.adens === d)));
    draw();
  });
  on('[data-act="sp-browse"]', 'click', () => {
    if (!curSlides.length) return;
    openAtlasViewer({ kind, items: [...curSlides], startIdx: 0, onChanged: () => route() });
  });
  $('#spList')?.addEventListener('click', async e => {
    const addBtn = e.target.closest('[data-card-add]');
    if (addBtn) {
      e.preventDefault(); e.stopPropagation();
      const s = secById(addBtn.dataset.cardAdd);
      if (s && (await addPhotosToAtlasSec(s)).length) route();
      return;
    }
    if (e.target.closest('.anat-qbtn')) return; // link alla scheda
    const lv = e.target.closest('[data-list-view]');
    if (lv) { e.preventDefault(); openViewerAtSec(lv.dataset.listView); return; }
    const card = e.target.closest('[data-card-sec]');
    if (card) { e.preventDefault(); openViewerAtSec(card.dataset.cardSec); }
  });
  $('#spList')?.addEventListener('keydown', e => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const card = e.target.closest('[data-card-sec]');
    if (card && !e.target.closest('.anat-qbtn')) { e.preventDefault(); openViewerAtSec(card.dataset.cardSec); }
  });
  on('[data-act="sp-random"]', 'click', () => {
    const list = filtered().filter(s => String(s.md || '').replace(/^##.*$/gm, '').trim());
    if (!list.length) { toast('Nessuna scheda scritta tra quelle filtrate'); return; }
    go(`#/sec/${list[Math.floor(Math.random() * list.length)].id}/oral`);
  });
}

/* =====================================================================
   v5.08: l’Atlante come archivio di tavole
   Una tavola = un’immagine, raggruppate per regione. Niente testo da scrivere:
   lo studio resta nelle sezioni, e ogni tavola mostra in quali sezioni è usata.
   Le schede restano sotto (titolo, apparato, regione, tag, note), così i dati
   di prima valgono come sono.
   ===================================================================== */
const atlasTabs = (cfg, on) => `<nav class="tabs" aria-label="${esc(cfg.name)}">
  <a href="#/${cfg.route}" class="tab ${on === 'tav' ? 'on' : ''}" ${on === 'tav' ? 'aria-current="page"' : ''}>🖼 Tavole</a>
  <a href="#/${cfg.route}/ripassa" class="tab ${on === 'ripassa' ? 'on' : ''}" ${on === 'ripassa' ? 'aria-current="page"' : ''}>🎯 Ripassa</a>
</nav>`;
const isAtlasNb = nb => !!nb && (nb.kind === 'anat' || nb.kind === 'atlas');
// in quali sezioni (fuori dall’Atlante) è usata ogni immagine, anche ritagliata o con le scritte
function atlasUsageMap() {
  const map = new Map();
  const add = (id, s) => { if (!id) return; if (!map.has(id)) map.set(id, new Set()); map.get(id).add(s.id); };
  liveSecs().forEach(s => {
    if (isAtlasNb(nbById(s.notebookId))) return;
    if (!(s.md || '').includes('(img:')) return;
    imageRefs(s.md).forEach(id => {
      add(id, s);
      const c = s.imgCrop && s.imgCrop[id], k = s.imgInk && s.imgInk[id];
      if (c && c.orig) add(c.orig, s);
      if (k && k.orig) { add(k.orig, s); const c2 = s.imgCrop && s.imgCrop[k.orig]; if (c2 && c2.orig) add(c2.orig, s); }
    });
  });
  return map;
}
// la tavola dell’Atlante da cui viene un’immagine di una sezione
function atlasSourceOf(imageId, sec = null) {
  const ids = new Set([imageId]);
  if (sec) {
    const k = sec.imgInk && sec.imgInk[imageId];
    if (k && k.orig) ids.add(k.orig);
    [...ids].forEach(id => { const c = sec.imgCrop && sec.imgCrop[id]; if (c && c.orig) ids.add(c.orig); });
  }
  for (const kind of ['anat', 'atlas']) {
    const nb = specialNb(kind);
    if (!nb || (sec && sec.notebookId === nb.id)) continue;
    for (const s of secsOf(nb.id)) {
      const hit = atlasImagesOf(s).find(x => ids.has(x.id));
      if (hit) return { kind, sec: s, imgId: hit.id };
    }
  }
  return null;
}
function openAtlasAt(src) {
  const slides = atlasSlidesFrom([src.sec]);
  const i = Math.max(0, slides.findIndex(x => x.imgId === src.imgId));
  if (slides.length) openAtlasViewer({ kind: src.kind, items: slides, startIdx: i, onChanged: () => route() });
}
// nome di una tavola: la didascalia se dice qualcosa, se no il titolo della scheda
const tavName = (s, cap, k, n) => {
  const c = String(cap || '').trim();
  if (c && !/^(foto|immagine|tavola)(\s*\d+)?$/i.test(c) && c !== s.title) return n > 1 ? c : s.title;
  return n > 1 ? `${s.title} · ${k + 1}` : s.title;
};
const tavSub = (s, cap, n) => {
  const c = String(cap || '').trim();
  return n > 1 ? s.title : (c && !/^(foto|immagine|tavola)(\s*\d+)?$/i.test(c) && c !== s.title ? c : '');
};

// 📷 scatta una o più tavole: una scheda per foto, nella regione che scegli
async function atlasCaptureFlow(cfg, preset = {}) {
  const nbx = await ensureSpecialNb(cfg);
  const list = await capturePhotos(nbx.id);
  if (!list.length) return false;
  const all = secsOf(nbx.id);
  const groups = [...new Set(all.map(s => (s.sp?.group || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'it'));
  const lastType = preset.type || S()[`cropType_${cfg.kind}`] || Object.keys(cfg.types)[0];
  const meta = await new Promise(resolve => {
    const { el, close } = openSheet(`
      <h2>${list.length === 1 ? 'Dove va la tavola?' : `Dove vanno le ${list.length} tavole?`}</h2>
      <div class="grid2">
        <label class="field"><span>${esc(cfg.groupLabel)}</span><input class="input" id="acGroup" list="acGroups" value="${esc(preset.group || '')}" placeholder="${esc(cfg.groupPh)}"><datalist id="acGroups">${groups.map(g => `<option value="${esc(g)}">`).join('')}</datalist></label>
        <label class="field"><span>${esc(cfg.typeLabel)}</span><select class="input" id="acType">${Object.entries(cfg.types).map(([k, l]) => `<option value="${k}" ${k === lastType ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      </div>
      <p class="hint">Ogni foto diventa una tavola, con la didascalia come nome. Le foto senza didascalia le puoi rinominare dopo da ⋯ Altro nel visore.</p>
      <div class="modal-actions"><button class="btn primary" type="button" data-ac="ok">Salva nell’Atlante</button></div>`, { label: 'Dove va la tavola', onClose: v => resolve(v || { group: '', type: lastType }) });
    $('[data-ac="ok"]', el).addEventListener('click', () => close({ group: $('#acGroup', el).value.trim(), type: $('#acType', el).value }));
    setTimeout(() => $('#acGroup', el)?.focus(), 60);
  });
  S()[`cropType_${cfg.kind}`] = meta.type;
  Settings.save();
  let n = all.length;
  for (const p of list) {
    n++;
    const title = (p.caption || '').trim() || `Tavola ${n}`;
    const s = newSection(nbx.id, { title, md: `## Immagine\n\n${imageMd(p.id, title)}\n` });
    s.sp = { type: meta.type, group: meta.group, links: [] };
    await saveSection(s);
  }
  toast(list.length === 1 ? 'Tavola salvata nell’Atlante' : `${list.length} tavole salvate nell’Atlante`);
  return true;
}

/* ---------------------------------------------------------------------
   v5.09: ✨ l’AI legge una tavola, solo quando lo chiedi
   Propone nome, regione, apparato e tag, e scrive le strutture che vede
   (anche le etichette stampate): così la ricerca trova la tavola anche
   cercando una struttura che non è nel nome. Su una tavola mostra la
   proposta da correggere; su tante insieme applica solo ciò che manca.
   --------------------------------------------------------------------- */
const tavGeneric = t => !String(t || '').trim() || /^(foto|immagine|tavola|img|screenshot)[\s_-]*\d*$/i.test(String(t).trim()) || /^\d+$/.test(String(t).trim());
const tavAiOf = (s, id) => (s.sp && s.sp.aiRead && s.sp.aiRead[id]) || null;
async function tavAiAsk(cfg, s, imgId) {
  const im = imageById(imgId);
  if (!im || !im.blob) throw new Error('L’immagine non è ancora su questo dispositivo: aspetta la sincronizzazione');
  const nb = specialNb(cfg.kind);
  const others = nb ? secsOf(nb.id) : [];
  const regions = [...new Set(others.map(x => (x.sp?.group || '').trim()).filter(Boolean))].slice(0, 60);
  const tags = [...new Set(others.flatMap(x => tagsOf(x)))].slice(0, 80);
  const system = [
    `Sei un docente di ${cfg.kind === 'anat' ? 'anatomia umana' : 'semeiotica e diagnostica per immagini'} e aiuti una studentessa di medicina a schedare le tavole del suo atlante.`,
    'Guarda l’immagine e rispondi SOLO con JSON valido, in italiano, senza altro testo:',
    `{"nome": "il nome breve e specifico di ciò che mostra la tavola, con la vista o la sezione se si capisce (es. Diencefalo, sezione mediana)", "regione": "${cfg.groupLabel.toLowerCase()}, breve", "apparato": "una di queste chiavi: ${Object.keys(cfg.types).join(', ')}", "tag": ["da 2 a 5 tag brevi in minuscolo"], "strutture": ["le strutture indicate o ben riconoscibili, una per voce, prima di tutto le etichette scritte sulla tavola, trascritte fedelmente"], "descrizione": "una o due frasi su cosa mostra"}`,
    regions.length ? `Se va bene, usa una di queste ${cfg.groupLabel.toLowerCase()} già usate: ${regions.join('; ')}.` : '',
    tags.length ? `Se vanno bene, riusa questi tag già usati: ${tags.join(', ')}.` : '',
    'Non inventare: se una parte non si legge, lasciala fuori.'
  ].filter(Boolean).join('\n');
  const data = await blobToB64(im.blob);
  const r = await AI.generate({ system, text: `Nome attuale: ${s.title}`, images: [{ mime: im.blob.type || im.mime || 'image/webp', data }], maxTokens: 4000 });
  const m = String(r.text || '').match(/\{[\s\S]*\}/);
  let j = {};
  try { j = JSON.parse(m ? m[0] : '{}'); } catch { throw new Error('L’AI non ha risposto nel formato giusto: riprova'); }
  return {
    nome: String(j.nome || '').replace(/[\[\]\n]/g, ' ').trim().slice(0, 100),
    regione: String(j.regione || '').trim().slice(0, 60),
    apparato: cfg.types[j.apparato] ? j.apparato : '',
    tag: (Array.isArray(j.tag) ? j.tag : []).map(normTag).filter(Boolean).slice(0, 6),
    strutture: (Array.isArray(j.strutture) ? j.strutture : []).map(x => String(x).replace(/\s+/g, ' ').trim()).filter(Boolean).slice(0, 80),
    descrizione: String(j.descrizione || '').trim().slice(0, 400)
  };
}
// applica la lettura: con `pick` scegli tu cosa, senza applica solo ciò che manca
async function tavAiApply(cfg, s, imgId, j, pick = null) {
  const imgs = atlasImagesOf(s);
  const k = imgs.findIndex(x => x.id === imgId);
  const cur = imgs[k] || { cap: '' };
  const curName = imgs.length > 1 ? cur.cap : s.title;
  const p = pick || {
    nome: tavGeneric(curName) ? j.nome : '',
    regione: (s.sp?.group || '').trim() ? '' : j.regione,
    apparato: s.sp?.type ? '' : j.apparato,
    tag: j.tag
  };
  s.sp = { ...(s.sp || {}) };
  if (p.nome) {
    if (imgs.length > 1) s.md = String(s.md).replace(new RegExp(`!\\[[^\\]\\n]*\\]\\(img:${imgId}\\)`), imageMd(imgId, p.nome));
    else {
      const old = s.title;
      s.title = p.nome;
      s.md = String(s.md).replace(IMG_MD_RE, (m0, alt, id) => (id === imgId && (tavGeneric(imgAltParse(alt).cap) || imgAltParse(alt).cap.trim() === old.trim()) ? imageMd(id, p.nome) : m0));
    }
  }
  if (p.regione) s.sp.group = p.regione;
  if (p.apparato) s.sp.type = p.apparato;
  if (p.tag && p.tag.length) s.tags = [...new Set([...tagsOf(s), ...p.tag])];
  s.sp.aiRead = { ...(s.sp.aiRead || {}), [imgId]: { structs: j.strutture, desc: j.descrizione, t: Date.now() } };
  await saveSection(s);
}
async function tavAiReadOne(cfg, s, imgId) {
  if (!AI.ready()) { toast('Serve la chiave di Gemini o di Claude in Impostazioni → Intelligenza artificiale'); return false; }
  const wait = toast('✨ L’AI sta leggendo la tavola…');
  let j;
  try { j = await tavAiAsk(cfg, s, imgId); }
  catch (err) { toast(err.message || 'La lettura non è riuscita: riprova', 'err'); return false; }
  finally { if (wait && wait.remove) wait.remove(); }
  const imgs = atlasImagesOf(s);
  const curName = imgs.length > 1 ? (imgs.find(x => x.id === imgId) || {}).cap : s.title;
  const nb = specialNb(cfg.kind);
  const groups = [...new Set((nb ? secsOf(nb.id) : []).map(x => (x.sp?.group || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'it'));
  return new Promise(resolve => {
    const { el, close } = openSheet(`
      <h2>✨ Proposta dell’AI</h2>
      <p class="hint">Correggi quello che vuoi: si salva solo con Salva.${j.descrizione ? `<br>${esc(j.descrizione)}` : ''}</p>
      <label class="field"><span>Nome della tavola${tavGeneric(curName) ? '' : ` (ora: ${esc(curName)})`}</span><input class="input" id="taN" value="${esc(tavGeneric(curName) ? j.nome : curName)}" placeholder="${esc(j.nome)}"></label>
      ${!tavGeneric(curName) && j.nome && j.nome !== curName ? `<button type="button" class="btn sm ghost" data-ta="usename">Usa “${esc(j.nome)}”</button>` : ''}
      <div class="grid2">
        <label class="field"><span>${esc(cfg.groupLabel)}</span><input class="input" id="taR" list="taRs" value="${esc((s.sp?.group || '').trim() || j.regione)}"><datalist id="taRs">${groups.map(g => `<option value="${esc(g)}">`).join('')}</datalist></label>
        <label class="field"><span>${esc(cfg.typeLabel)}</span><select class="input" id="taA">${Object.entries(cfg.types).map(([k2, l]) => `<option value="${k2}" ${(s.sp?.type || j.apparato) === k2 ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      </div>
      <label class="field"><span>Tag, separati da virgole</span><input class="input" id="taT" value="${esc([...new Set([...tagsOf(s), ...j.tag])].join(', '))}"></label>
      <label class="field"><span>Strutture che vede (servono per la ricerca), una per riga</span><textarea class="input" id="taS" rows="7">${esc(j.strutture.join('\n'))}</textarea></label>
      <div class="modal-actions"><button class="btn ghost" type="button" data-ta="no">Annulla</button><button class="btn primary" type="button" data-ta="ok">Salva</button></div>`, { label: 'Proposta dell’AI', onClose: v => resolve(!!v) });
    el.addEventListener('click', async e => {
      const a = e.target.closest('[data-ta]')?.dataset.ta;
      if (a === 'usename') { $('#taN', el).value = j.nome; return; }
      if (a === 'no') { close(false); return; }
      if (a !== 'ok') return;
      const nome = $('#taN', el).value.replace(/[\[\]\n]/g, ' ').trim();
      j.strutture = $('#taS', el).value.split('\n').map(x => x.trim()).filter(Boolean);
      const tg = parseTags($('#taT', el).value);
      s.tags = tg;
      await tavAiApply(cfg, s, imgId, j, { nome: nome && nome !== curName ? nome : '', regione: $('#taR', el).value.trim(), apparato: $('#taA', el).value, tag: [] });
      toast('Tavola aggiornata');
      close(true);
    });
  });
}
// tante insieme: solo quelle che chiedi, una alla volta, applicando solo ciò che manca
async function tavAiReadMany(cfg, tavs) {
  if (!AI.ready()) { toast('Serve la chiave di Gemini o di Claude in Impostazioni → Intelligenza artificiale'); return 0; }
  const todo = tavs.filter(t => !tavAiOf(t.sec, t.id));
  if (!todo.length) { toast('Le tavole qui sono già state lette tutte'); return 0; }
  const ok = await modal({
    title: `✨ Leggere ${todo.length} ${todo.length === 1 ? 'tavola' : 'tavole'}?`,
    text: `L’AI legge le tavole mostrate ora (con i filtri attivi) che non ha ancora letto. Aggiunge i tag e le strutture per la ricerca; mette nome, ${cfg.groupLabel.toLowerCase()} e apparato solo dove mancano o il nome è generico (es. “Tavola 3”). Ogni tavola è una richiesta all’AI: con tante tavole la quota gratuita può finire, e puoi fermarti quando vuoi.`,
    confirm: 'Leggi'
  });
  if (!ok) return 0;
  let done = 0, stop = false, fail = 0;
  const bar = document.createElement('div');
  bar.className = 'toast at-ai-bar';
  bar.innerHTML = '<span class="at-ai-t"></span> <button type="button" class="btn sm ghost">Ferma</button>';
  ($('#toasts') || document.body).append(bar);
  bar.querySelector('button').onclick = () => { stop = true; bar.querySelector('.at-ai-t').textContent = 'Mi fermo dopo questa…'; };
  for (const t of todo) {
    if (stop) break;
    bar.querySelector('.at-ai-t').textContent = `✨ Leggo ${done + fail + 1} di ${todo.length}: ${tavName(t.sec, t.cap, t.k, t.n)}`;
    try {
      const j = await tavAiAsk(cfg, t.sec, t.id);
      await tavAiApply(cfg, t.sec, t.id, j);
      done++;
    } catch (err) {
      fail++;
      if (/quota|429|limite|RESOURCE_EXHAUSTED/i.test(err.message || '')) { toast('Quota dell’AI finita per ora: riprendi più tardi, le tavole già lette restano', 'err'); break; }
    }
  }
  bar.remove();
  toast(`${done} ${done === 1 ? 'tavola letta' : 'tavole lette'}${fail ? `, ${fail} non riuscite` : ''}${stop ? ' (fermato)' : ''}`);
  return done;
}

function viewAtlasArchive(kind) {
  const cfg = SPECIALS[kind];
  const nb = specialNb(kind);
  const all = nb ? secsOf(nb.id).filter(s => !s.archived) : [];
  const st = spState[kind] || (spState[kind] = { q: '', type: '', group: '', tag: '' });
  const allTags = [...new Set(all.flatMap(x => tagsOf(x)))].sort((a, b) => a.localeCompare(b, 'it'));
  if (st.tag && !allTags.includes(st.tag)) st.tag = '';
  const density = S().atlasDensity || 'large';
  const usage = atlasUsageMap();
  const nImgs = all.reduce((a, s) => a + atlasImagesOf(s).length, 0);
  setView(`
    <header class="page-head">
      <div><h1>${cfg.name}</h1><p class="lede">${kind === 'anat' ? 'Il tuo archivio di tavole per riconoscere le strutture: una tavola è un’immagine, divisa per regione. Le metti nelle sezioni con 📌 o con 🗺 Dall’Atlante, e da ogni tavola vedi dove l’hai usata.' : esc(cfg.lede)}</p></div>
      <div class="actions">
        <button class="btn primary" type="button" data-act="at-cam" title="Scatta una o più foto: ognuna diventa una tavola">📷 Scatta</button>
        <button class="btn" type="button" data-act="sp-batch" title="Dalla galleria o dalle slide, anche molte insieme">＋ Carica</button>
        <button class="btn ghost" type="button" data-act="sp-new" title="Una scheda vuota, per scriverci appunti">Nuova scheda</button>
      </div>
    </header>
    ${atlasTabs(cfg, 'tav')}
    ${nImgs ? `
      <div class="inline semei-tools">
        <input type="search" class="input search" id="spQ" placeholder="Cerca una struttura, una regione, un tag" aria-label="Cerca" value="${esc(st.q)}">
        <button class="btn" type="button" data-act="sp-browse" id="spBrowse" title="Sfoglia a schermo intero le tavole qui sotto">▶ Sfoglia</button>
        <button class="btn ghost" type="button" data-act="at-ai" title="L’AI legge le tavole mostrate che non ha ancora letto: tag, strutture e, dove mancano, nome e regione">✨ Leggi con l’AI</button>
      </div>
      <div class="tag-cloud sp-groups" id="spGroups" aria-label="Filtra per ${esc(cfg.groupLabel.toLowerCase())}"></div>
      <div class="tag-cloud" aria-label="Filtra per ${esc(cfg.typeLabel)}">${Object.entries(cfg.types).filter(([k]) => all.some(s => s.sp?.type === k)).map(([k, l]) => `<button type="button" class="tag ${st.type === k ? 'on' : ''}" data-spt="${k}" aria-pressed="${st.type === k}">${l}</button>`).join('')}</div>
      ${allTags.length ? `<div class="tag-cloud sp-tags" aria-label="Filtra per tag">${allTags.map(t => `<button type="button" class="tag ${st.tag === t ? 'on' : ''}" data-sptag="${esc(t)}" aria-pressed="${st.tag === t}">#${esc(t)}</button>`).join('')}</div>` : ''}
      <div class="anat-bar">
        <span class="hint" id="spSummary"></span>
        <div class="seg sm" role="group" aria-label="Vista">
          <button type="button" data-adens="large" aria-pressed="${density === 'large'}">Grandi</button>
          <button type="button" data-adens="compact" aria-pressed="${density === 'compact'}">Piccole</button>
          <button type="button" data-adens="list" aria-pressed="${density === 'list'}">Elenco</button>
        </div>
      </div>
      <div id="atList"></div>` : `
      <div class="empty"><p>Ancora nessuna tavola. Scatta la foto di una figura o caricane tante insieme dalla galleria: ognuna diventa una tavola, nella regione che scegli.</p>
        <div class="inline">
          <button class="btn primary" type="button" data-act="at-cam">📷 Scatta</button>
          <button class="btn" type="button" data-act="sp-batch">＋ Carica dalla galleria</button>
        </div></div>`}
    ${all.some(s => !atlasImagesOf(s).length) ? `<details class="at-noimg"><summary>Schede senza immagini (${all.filter(s => !atlasImagesOf(s).length).length})</summary><ul class="list">${all.filter(s => !atlasImagesOf(s).length).map(s => `<li><a class="row" href="#/sec/${s.id}/read"><span class="row-main"><span class="row-title">${esc(s.title)}</span><span class="row-sub">${esc([cfg.types[s.sp?.type], s.sp?.group].filter(Boolean).join(' · '))}</span></span></a></li>`).join('')}</ul></details>` : ''}
  `);
  on('[data-act="sp-new"]', 'click', async () => { const s = await specialSheet(cfg); if (s) { toast('Scheda creata'); go(`#/sec/${s.id}/edit`); } });
  on('[data-act="sp-batch"]', 'click', async () => { if (await atlasBatchUploadSheet(cfg)) route(); });
  on('[data-act="at-cam"]', 'click', async () => { if (await atlasCaptureFlow(cfg, { group: st.group, type: st.type })) route(); });

  // le tavole: una per immagine, con la sua scheda
  const tavs = [];
  all.forEach(s => { const imgs = atlasImagesOf(s); imgs.forEach((im, k) => tavs.push({ sec: s, id: im.id, cap: im.cap, k, n: imgs.length })); });
  const matches = (t, toks) => {
    if (!toks.length) return true;
    const s = t.sec;
    const ai = tavAiOf(s, t.id);
    const hay = foldAccents(`${tavName(s, t.cap, t.k, t.n)} ${t.cap} ${s.title} ${s.sp?.group || ''} ${cfg.types[s.sp?.type] || ''} ${tagsOf(s).join(' ')} ${ImgNotes.of(t.id).map(x => x.t).join(' ')} ${ai ? `${(ai.structs || []).join(' ')} ${ai.desc || ''}` : ''}`);
    return toks.every(x => hay.includes(x));
  };
  const filtered = (ignoreGroup = false) => {
    const toks = foldAccents(st.q).split(/\s+/).filter(Boolean);
    return tavs.filter(t => (!st.type || t.sec.sp?.type === st.type) && (ignoreGroup || !st.group || (t.sec.sp?.group || '') === st.group) && (!st.tag || tagsOf(t.sec).includes(st.tag)) && matches(t, toks));
  };
  let curSlides = [];
  const drawGroups = () => {
    const box = $('#spGroups');
    if (!box) return;
    const base = filtered(true);
    const regions = [...new Set(base.map(t => (t.sec.sp?.group || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'it'));
    if (st.group && !regions.includes(st.group)) st.group = '';
    box.hidden = !regions.length;
    box.innerHTML = regions.length ? `<span class="sp-grp-lbl">${esc(cfg.groupLabel)}:</span>${regions.map(g => `<button type="button" class="tag grp ${st.group === g ? 'on' : ''}" data-spg="${esc(g)}" aria-pressed="${st.group === g}">${esc(g)} <small>${base.filter(t => (t.sec.sp?.group || '') === g).length}</small></button>`).join('')}` : '';
  };
  const draw = () => {
    const box = $('#atList');
    if (!box) return;
    drawGroups();
    const list = filtered();
    const groups = new Map();
    list.forEach(t => { const g = (t.sec.sp?.group || '').trim() || 'Senza regione'; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(t); });
    const keys = [...groups.keys()].sort((a, b) => (a === 'Senza regione') - (b === 'Senza regione') || a.localeCompare(b, 'it'));
    keys.forEach(k => groups.get(k).sort((a, b) => a.sec.title.localeCompare(b.sec.title, 'it') || a.k - b.k));
    const ordered = keys.flatMap(k => groups.get(k));
    curSlides = ordered.map(t => ({ sec: t.sec, imgId: t.id, cap: t.cap, photoIdx: t.k, photoTotal: t.n }));
    const b = $('#spBrowse');
    if (b) { b.disabled = !curSlides.length; b.textContent = curSlides.length ? `▶ Sfoglia (${curSlides.length})` : '▶ Sfoglia'; }
    const sum = $('#spSummary');
    if (sum) sum.textContent = `${list.length} ${list.length === 1 ? 'tavola' : 'tavole'}${list.length !== tavs.length ? ` su ${tavs.length}` : ''}`;
    const dens = S().atlasDensity || 'large';
    let i = 0;
    const tile = t => {
      const idx = i++;
      const used = (usage.get(t.id) || new Set()).size;
      const lbl = (labelSets(t.sec)[t.id]?.masks || []).length;
      const name = tavName(t.sec, t.cap, t.k, t.n), sub = tavSub(t.sec, t.cap, t.n);
      if (dens === 'list') return `<li><button type="button" class="row at-row" data-tav="${idx}"><img class="nb-img at-mini" data-img="${t.id}" alt=""><span class="row-main"><span class="row-title">${esc(name)}</span><span class="row-sub">${esc([sub, cfg.types[t.sec.sp?.type], used ? `in ${used} ${used === 1 ? 'sezione' : 'sezioni'}` : '', lbl ? 'etichette' : ''].filter(Boolean).join(' · '))}</span></span></button></li>`;
      return `<div class="anat-card has-img" data-tav="${idx}" tabindex="0" role="button" aria-label="${esc(name)}: apri nel visore">
        <div class="anat-thumb">
          <img class="nb-img" data-img="${t.id}" alt="">
          <span class="at-badges">${used ? `<span class="anat-badge" title="Usata in ${used} ${used === 1 ? 'sezione' : 'sezioni'}">🔗 ${used}</span>` : ''}${lbl ? '<span class="anat-badge" title="Ha le etichette da ripassare">🏷</span>' : ''}${tavAiOf(t.sec, t.id) ? '<span class="anat-badge" title="Letta dall’AI: si trova anche cercando le sue strutture">✨</span>' : ''}</span>
        </div>
        <span class="anat-t">${esc(name)}</span>${sub ? `<span class="anat-s">${esc(sub)}</span>` : ''}
      </div>`;
    };
    box.innerHTML = list.length ? keys.map(k => `<h2 class="sub">${esc(k)} <small class="at-n">${groups.get(k).length}</small></h2>${dens === 'list' ? `<ul class="list at-list">${groups.get(k).map(tile).join('')}</ul>` : `<div class="anat-grid ${dens === 'compact' ? 'compact' : ''}">${groups.get(k).map(tile).join('')}</div>`}`).join('') : '<p class="hint">Niente corrisponde.</p>';
  };
  draw();
  const open = idx => { if (curSlides[idx]) openAtlasViewer({ kind, items: [...curSlides], startIdx: idx, onChanged: () => route() }); };
  $('#atList')?.addEventListener('click', e => { const c = e.target.closest('[data-tav]'); if (c) { e.preventDefault(); open(+c.dataset.tav); } });
  $('#atList')?.addEventListener('keydown', e => { if (e.key !== 'Enter' && e.key !== ' ') return; const c = e.target.closest('[data-tav]'); if (c) { e.preventDefault(); open(+c.dataset.tav); } });
  $('#spQ')?.addEventListener('input', e => { st.q = e.target.value; draw(); });
  on('[data-sptag]', 'click', e => { const k = e.currentTarget.dataset.sptag; st.tag = st.tag === k ? '' : k; $$('[data-sptag]').forEach(x => { x.classList.toggle('on', x.dataset.sptag === st.tag); x.setAttribute('aria-pressed', x.dataset.sptag === st.tag); }); draw(); });
  on('[data-spt]', 'click', e => { const k = e.currentTarget.dataset.spt; st.type = st.type === k ? '' : k; $$('[data-spt]').forEach(x => { x.classList.toggle('on', x.dataset.spt === st.type); x.setAttribute('aria-pressed', x.dataset.spt === st.type); }); draw(); });
  $('#spGroups')?.addEventListener('click', e => { const g = e.target.closest('[data-spg]'); if (!g) return; st.group = st.group === g.dataset.spg ? '' : g.dataset.spg; draw(); });
  on('[data-adens]', 'click', e => { const d = e.currentTarget.dataset.adens; S().atlasDensity = d; Settings.save(); $$('[data-adens]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.adens === d))); draw(); });
  on('[data-act="sp-browse"]', 'click', () => open(0));
  on('[data-act="at-ai"]', 'click', async () => {
    const list = filtered();
    if (await tavAiReadMany(cfg, list)) route();
  });
}

// 🎯 Ripassa: riconoscere, etichette, sfogliare senza nomi
function viewAtlasReview(kind) {
  const cfg = SPECIALS[kind];
  const nb = specialNb(kind);
  const all = nb ? secsOf(nb.id).filter(s => !s.archived) : [];
  const st = spState[kind] || (spState[kind] = { q: '', type: '', group: '', tag: '' });
  const regions = [...new Set(all.map(s => (s.sp?.group || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'it'));
  const inReg = s => !st.rvGroup || (s.sp?.group || '') === st.rvGroup;
  const slides = () => atlasSlidesFrom(all.filter(inReg));
  const lblTavs = () => all.filter(inReg).flatMap(s => atlasImagesOf(s).filter(im => (labelSets(s)[im.id]?.masks || []).length).map(im => ({ sec: s, id: im.id, cap: im.cap })));
  const withImg = all.filter(s => imageRefs(s.md).length).length;
  setView(`
    <header class="page-head"><div><h1>${cfg.name}</h1><p class="lede">Ripassa riconoscendo le strutture sulle tue tavole.</p></div></header>
    ${atlasTabs(cfg, 'ripassa')}
    ${regions.length ? `<label class="field narrow"><span>${esc(cfg.groupLabel)}</span><select class="input" id="rvGroup"><option value="">Tutte</option>${regions.map(g => `<option value="${esc(g)}" ${st.rvGroup === g ? 'selected' : ''}>${esc(g)}</option>`).join('')}</select></label>` : ''}
    <div class="at-rv" id="atRv"></div>`);
  const paint = () => {
    const n = slides().length, nl = lblTavs().length;
    $('#atRv').innerHTML = `
      <section class="at-rv-card">
        <h2>🙈 Sfoglia senza nomi</h2>
        <p>Le tavole una dopo l’altra con il nome nascosto: prova a dire cos’è, poi tocca per vederlo.</p>
        <div class="inline"><button class="btn primary" type="button" data-rv="blind" ${n ? '' : 'disabled'}>In ordine (${n})</button><button class="btn" type="button" data-rv="blind-mix" ${n ? '' : 'disabled'}>Mescolate</button></div>
      </section>
      <section class="at-rv-card">
        <h2>🏷 Etichette</h2>
        <p>${nl ? `${nl} ${nl === 1 ? 'tavola ha' : 'tavole hanno'} le etichette: le scritte spariscono e le rimetti al posto giusto.` : 'Nessuna tavola ha ancora le etichette: nel visore tocca 🏷 Etichette e trascina sopra le scritte da staccare.'}</p>
        <div class="inline"><button class="btn primary" type="button" data-rv="lbl" ${nl ? '' : 'disabled'}>Una a caso</button>${nl ? `<button class="btn" type="button" data-rv="lbl-pick">Scegli la tavola</button>` : ''}</div>
      </section>
      <section class="at-rv-card">
        <h2>❓ Indovina dall’immagine</h2>
        <p>Una tavola e quattro nomi: scegli quello giusto.${withImg < 4 ? ` Servono almeno 4 schede con un’immagine (ora ${withImg}).` : ''}</p>
        <div class="inline"><a class="btn primary" href="#/${cfg.route}/quiz">Inizia</a></div>
      </section>`;
  };
  paint();
  $('#rvGroup')?.addEventListener('change', e => { st.rvGroup = e.target.value; paint(); });
  $('#atRv').addEventListener('click', async e => {
    const a = e.target.closest('[data-rv]')?.dataset.rv;
    if (!a) return;
    if (a === 'blind' || a === 'blind-mix') {
      let items = slides();
      if (a === 'blind-mix') items = items.map(x => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map(x => x[1]);
      openAtlasViewer({ kind, items, startIdx: 0, onChanged: () => route(), blind: true });
    } else if (a === 'lbl') {
      const l = lblTavs();
      const t = l[Math.floor(Math.random() * l.length)];
      if (t) startLabels(t.sec, t.id);
    } else if (a === 'lbl-pick') {
      const l = lblTavs();
      const id = await pickImage(l.map(t => t.id), nb.id);
      const t = l.find(x => x.id === id);
      if (t) startLabels(t.sec, t.id);
    }
  });
}

// Confronto tra farmaci: righe = i titoli delle schede, colonne = i farmaci scelti.
// Il contenuto viene dagli appunti stessi, senza scriverlo due volte.
function mdSectionsOf(md) {
  const out = new Map();
  let cur = null, buf = [];
  const push = () => { if (cur !== null) { const t = buf.join('\n').trim(); if (t) out.set(cur.key, { title: cur.title, md: t }); } };
  String(md || '').split('\n').forEach(line => {
    const h = line.match(/^#{1,2}\s+(.+?)\s*$/);
    if (h) { push(); cur = { key: foldAccents(h[1]).replace(/[^a-z0-9]+/g, ' ').trim(), title: h[1].trim() }; buf = []; }
    else if (cur) buf.push(line);
  });
  push();
  return out;
}
const pharmaCmp = { cls: '', picked: null, quiz: false, shown: new Set() };
function viewPharmaCompare(cfg, all) {
  const classes = [...new Set(all.map(s => s.sp?.group).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'it'));
  if (!pharmaCmp.cls && classes.length) pharmaCmp.cls = classes[0];
  const inCls = c => all.filter(s => (s.sp?.group || '') === c).sort((a, b) => (!!b.sp?.proto - !!a.sp?.proto) || a.title.localeCompare(b.title, 'it'));
  if (!pharmaCmp.picked || ![...pharmaCmp.picked].every(id => all.some(s => s.id === id))) pharmaCmp.picked = new Set(inCls(pharmaCmp.cls).map(s => s.id));
  setView(`
    <header class="page-head"><div><h1>${cfg.name}</h1><p class="lede">I farmaci uno accanto all’altro, titolo per titolo: le righe sono i titoli delle schede (meccanismo, effetti avversi…), le colonne i farmaci.</p></div></header>
    <nav class="tabs" aria-label="Farmacologia"><a href="#/pharma" class="tab">Farmaci (${all.length})</a><a href="#/pharma/compare" class="tab on" aria-current="page">Confronta</a></nav>
    ${all.length < 2 ? '<div class="empty"><p>Servono almeno due schede di farmaci per confrontarli. Creale nella scheda Farmaci, con la stessa classe.</p><a class="btn primary" href="#/pharma">Vai ai farmaci</a></div>' : `
      <div class="pc-tools">
        <label class="field"><span>Classe</span><select class="input" id="pcCls">${classes.map(c => `<option ${c === pharmaCmp.cls ? 'selected' : ''}>${esc(c)}</option>`).join('')}<option value="__any" ${pharmaCmp.cls === '__any' ? 'selected' : ''}>Farmaci scelti da me</option></select></label>
        <label class="check"><input type="checkbox" id="pcQuiz" ${pharmaCmp.quiz ? 'checked' : ''}><span>Ripassa: copri le celle, tocca per scoprirle</span></label>
      </div>
      <div class="tag-cloud pc-pick" aria-label="Farmaci nel confronto">${(pharmaCmp.cls === '__any' ? all.slice().sort((a, b) => a.title.localeCompare(b.title, 'it')) : inCls(pharmaCmp.cls)).map(s => `<button type="button" class="tag ${pharmaCmp.picked.has(s.id) ? 'on' : ''}" data-pcp="${s.id}" aria-pressed="${pharmaCmp.picked.has(s.id)}">${s.sp?.proto ? '★ ' : ''}${esc(s.title)}</button>`).join('')}</div>
      <div id="pcTable"></div>`}
  `);
  if (all.length < 2) return;
  const draw = () => {
    const drugs = all.filter(s => pharmaCmp.picked.has(s.id)).sort((a, b) => (!!b.sp?.proto - !!a.sp?.proto) || a.title.localeCompare(b.title, 'it'));
    const box = $('#pcTable');
    if (drugs.length < 1) { box.innerHTML = '<p class="hint">Scegli almeno un farmaco qui sopra.</p>'; return; }
    const secs = drugs.map(d => mdSectionsOf(d.md));
    // prima i titoli del modello, poi gli altri titoli presenti nelle schede
    const keys = cfg.parts().map(t => foldAccents(t).replace(/[^a-z0-9]+/g, ' ').trim());
    const extra = [];
    secs.forEach(m => m.forEach((v, k) => { if (!keys.includes(k) && !extra.includes(k)) extra.push(k); }));
    const rows = [...keys, ...extra].filter(k => secs.some(m => m.has(k)));
    const titleOf = k => { for (const m of secs) if (m.has(k)) return m.get(k).title; return cfg.parts().find(t => foldAccents(t).replace(/[^a-z0-9]+/g, ' ').trim() === k) || k; };
    box.innerHTML = rows.length ? `<div class="notes pc-wrap"><div class="table-wrap"><table class="pc-table ${pharmaCmp.quiz ? 'quiz' : ''}">
      <thead><tr><th></th>${drugs.map(d => `<th><a href="#/sec/${d.id}/read">${d.sp?.proto ? '★ ' : ''}${esc(d.title)}</a></th>`).join('')}</tr></thead>
      <tbody>${rows.map(k => `<tr><th scope="row">${esc(titleOf(k))}</th>${secs.map((m, i) => { const v = m.get(k); const cid = `${drugs[i].id}|${k}`; return `<td class="${v && pharmaCmp.quiz && !pharmaCmp.shown.has(cid) ? 'covered' : ''}" data-cell="${esc(cid)}">${v ? renderMd(v.md) : '<span class="muted-inline">—</span>'}</td>`; }).join('')}</tr>`).join('')}</tbody>
    </table></div></div>
    <p class="hint">Le celle vengono dagli appunti di ogni scheda: per cambiarle modifica la scheda del farmaco. Una riga per ogni titolo, nell’ordine del modello.</p>` : '<p class="hint">Le schede scelte non hanno ancora testo sotto i titoli.</p>';
  };
  draw();
  $('#pcCls').addEventListener('change', e => { pharmaCmp.cls = e.target.value; pharmaCmp.picked = new Set(pharmaCmp.cls === '__any' ? [] : inCls(pharmaCmp.cls).map(s => s.id)); pharmaCmp.shown.clear(); route(); });
  $('#pcQuiz').addEventListener('change', e => { pharmaCmp.quiz = e.target.checked; pharmaCmp.shown.clear(); draw(); });
  on('[data-pcp]', 'click', e => { const id = e.currentTarget.dataset.pcp; if (pharmaCmp.picked.has(id)) pharmaCmp.picked.delete(id); else pharmaCmp.picked.add(id); e.currentTarget.classList.toggle('on', pharmaCmp.picked.has(id)); e.currentTarget.setAttribute('aria-pressed', pharmaCmp.picked.has(id)); draw(); });
  $('#pcTable').addEventListener('click', e => {
    const td = e.target.closest('td[data-cell]');
    if (!td || !pharmaCmp.quiz) return;
    if (pharmaCmp.shown.has(td.dataset.cell)) pharmaCmp.shown.delete(td.dataset.cell); else pharmaCmp.shown.add(td.dataset.cell);
    td.classList.toggle('covered', !pharmaCmp.shown.has(td.dataset.cell) && !td.querySelector('.muted-inline'));
  });
}
// Totale delle procedure del tirocinio, per reparto e per modo
function viewDiaryProcs(cfg, all) {
  const tot = new Map();
  all.forEach(s => (s.sp?.procs || []).forEach(p => {
    const k = foldAccents(p.n).trim();
    if (!k) return;
    const r = tot.get(k) || { n: p.n, eseguita: 0, assistita: 0, osservata: 0, wards: new Set(), last: '' };
    r[p.k || 'eseguita'] += +p.c || 1;
    if (s.sp?.ward) r.wards.add(s.sp.ward);
    if ((s.sp?.date || '') > r.last) r.last = s.sp.date;
    tot.set(k, r);
  }));
  const rows = [...tot.values()].sort((a, b) => (b.eseguita + b.assistita + b.osservata) - (a.eseguita + a.assistita + a.osservata));
  setView(`
    <header class="page-head"><div><h1>${cfg.name}</h1><p class="lede">Tutte le procedure delle tue giornate, sommate.</p></div></header>
    <nav class="tabs" aria-label="Diario"><a href="#/diary" class="tab">Giornate (${all.length})</a><a href="#/diary/procs" class="tab on" aria-current="page">Procedure</a></nav>
    ${rows.length ? `<div class="notes"><div class="table-wrap"><table><thead><tr><th>Procedura</th><th>Eseguite</th><th>Assistite</th><th>Osservate</th><th>Reparti</th><th>Ultima</th></tr></thead><tbody>
      ${rows.map(r => `<tr><td>${esc(r.n)}</td><td class="num">${r.eseguita || ''}</td><td class="num">${r.assistita || ''}</td><td class="num">${r.osservata || ''}</td><td>${esc([...r.wards].join(', '))}</td><td>${r.last ? esc(fmtDay(r.last)) : ''}</td></tr>`).join('')}
    </tbody></table></div></div>
    <p class="hint">Le procedure si aggiungono nei dati di ogni giornata (“Dati della giornata”).</p>` : '<div class="empty"><p>Ancora nessuna procedura. Aggiungile nei dati di una giornata: nome, se l’hai eseguita, assistita o osservata, e quante volte.</p></div>'}
  `);
}

/* ---------- Score clinici ----------
   Strumenti di studio: punteggi e soglie come nelle linee guida citate sotto ogni
   score (fonte: Claude, da verificare). In reparto si ricontrolla sempre. */
const yes = (k, label, pts = 1) => ({ k, label, type: 'check', pts });
const opt = (k, label, opts) => ({ k, label, type: 'select', opts });
const scFmt = (x, d = 2) => x.toFixed(d).replace('.', ',');
const das28Class = x => (x < 2.6 ? 'remissione' : x <= 3.2 ? 'attività bassa' : x <= 5.1 ? 'attività moderata' : 'attività alta');
// v3.87: sotto uno score, i tuoi articoli che ne parlano (titolo, rivista, note, tag)
function scorePapers(s) {
  if (!s.kw || typeof papers !== 'function') return [];
  const kws = s.kw.map(k => foldAccents(k));
  const strong = kws.slice(0, 2);
  return papers().map(p => {
    const t = foldAccents(`${p.title || ''} ${Array.isArray(p.tags) ? p.tags.join(' ') : p.tags || ''} ${p.keywords || ''} ${p.notes || ''} ${p.abstract || ''}`);
    const hit = kws.filter(k => (k.length <= 3 ? new RegExp(`\\b${k}\\b`).test(t) : t.includes(k)));
    return { p, sc: hit.length + hit.filter(k => strong.includes(k)).length };
  }).filter(x => x.sc >= 2).sort((a, b) => b.sc - a.sc || (b.p.year || 0) - (a.p.year || 0)).slice(0, 4).map(x => x.p);
}
const SCORES = [
  { id: 'cha2ds2vasc', title: 'CHA₂DS₂-VASc', cat: 'Cardiologia', what: 'Rischio di ictus nella fibrillazione atriale',
    items: [yes('c', 'Scompenso cardiaco o disfunzione ventricolare sinistra'), yes('h', 'Ipertensione'), opt('a', 'Età', [['Sotto i 65 anni', 0], ['65–74 anni', 1], ['75 anni o più', 2]]), yes('d', 'Diabete'), yes('s', 'Ictus, TIA o tromboembolia precedenti', 2), yes('v', 'Malattia vascolare (infarto, arteriopatia periferica, placca aortica)'), yes('f', 'Sesso femminile')],
    read: (n, v) => { const m = n - (v.f ? 1 : 0); return m >= 2 ? 'Anticoagulante orale raccomandato.' : m === 1 ? 'Anticoagulante da considerare.' : 'Rischio basso: di solito nessun anticoagulante.'; },
    src: 'ESC 2020. Le linee guida ESC 2024 usano CHA₂DS₂-VA, senza il punto per il sesso: le soglie qui sopra lo tolgono già dal calcolo.' },
  { id: 'hasbled', title: 'HAS-BLED', cat: 'Cardiologia', what: 'Rischio di sanguinamento in terapia anticoagulante',
    items: [yes('h', 'Ipertensione non controllata (sistolica oltre 160 mmHg)'), yes('r', 'Funzione renale alterata (dialisi, trapianto, creatinina ≥ 2,26 mg/dL)'), yes('l', 'Funzione epatica alterata (cirrosi o bilirubina > 2× e transaminasi > 3×)'), yes('s', 'Ictus precedente'), yes('b', 'Sanguinamento maggiore precedente o predisposizione'), yes('i', 'INR labile'), yes('e', 'Età sopra i 65 anni'), yes('d', 'Farmaci (antiaggreganti, FANS)'), yes('a', 'Alcol (8 o più unità a settimana)')],
    read: n => (n >= 3 ? 'Rischio alto: correggi i fattori modificabili e controlla più spesso. Non è da solo un motivo per non anticoagulare.' : 'Rischio basso o intermedio.'),
    src: 'Pisters 2010, ripreso da ESC.' },
  { id: 'wellsep', title: 'Wells per embolia polmonare', cat: 'Emergenza', what: 'Probabilità clinica di embolia polmonare',
    items: [yes('dvt', 'Segni e sintomi di trombosi venosa profonda', 3), yes('alt', 'L’embolia è la diagnosi più probabile', 3), yes('hr', 'Frequenza cardiaca sopra 100', 1.5), yes('imm', 'Immobilizzazione 3 o più giorni o chirurgia nelle 4 settimane', 1.5), yes('prev', 'Embolia o trombosi precedenti', 1.5), yes('hem', 'Emottisi'), yes('ca', 'Tumore attivo')],
    read: n => `${n > 4 ? 'Embolia probabile: angio-TC.' : 'Embolia improbabile: D-dimero, se negativo la esclude.'} In tre classi: ${n < 2 ? 'bassa' : n <= 6 ? 'intermedia' : 'alta'} probabilità.`,
    src: 'Wells 2000; classi a due livelli (soglia 4) e a tre livelli (2 e 6).' },
  { id: 'wellstvp', title: 'Wells per trombosi venosa profonda', cat: 'Emergenza', what: 'Probabilità clinica di TVP',
    items: [yes('ca', 'Tumore attivo'), yes('par', 'Paralisi, paresi o gesso recente all’arto inferiore'), yes('bed', 'Allettamento 3 o più giorni o chirurgia maggiore nelle 12 settimane'), yes('ten', 'Dolorabilità lungo il decorso delle vene profonde'), yes('leg', 'Edema di tutta la gamba'), yes('calf', 'Polpaccio più grande di 3 cm rispetto all’altro'), yes('pit', 'Edema improntabile solo nella gamba sintomatica'), yes('col', 'Circoli collaterali superficiali (non varici)'), yes('prev', 'TVP precedente'), yes('alt', 'Diagnosi alternativa almeno altrettanto probabile', -2)],
    read: n => (n >= 2 ? 'TVP probabile: ecografia.' : 'TVP improbabile: D-dimero, se negativo la esclude.'),
    src: 'Wells 2003, versione a due livelli.' },
  { id: 'curb65', title: 'CURB-65', cat: 'Pneumologia', what: 'Gravità della polmonite acquisita in comunità',
    items: [yes('c', 'Confusione di nuova insorgenza'), yes('u', 'Urea sopra 7 mmol/L (azotemia sopra circa 42 mg/dL)'), yes('r', 'Frequenza respiratoria 30 o più'), yes('b', 'Pressione sistolica sotto 90 o diastolica 60 o meno'), yes('a', 'Età 65 anni o più')],
    read: n => (n <= 1 ? 'Rischio basso: di solito terapia a domicilio.' : n === 2 ? 'Rischio intermedio: valuta il ricovero.' : `Polmonite grave: ricovero${n >= 4 ? ', valuta la terapia intensiva' : ''}.`),
    src: 'British Thoracic Society (Lim 2003).' },
  { id: 'qsofa', title: 'qSOFA', cat: 'Emergenza', what: 'Sospetto di sepsi fuori dalla terapia intensiva',
    items: [yes('r', 'Frequenza respiratoria 22 o più'), yes('m', 'Alterazione dello stato mentale (GCS sotto 15)'), yes('b', 'Pressione sistolica 100 o meno')],
    read: n => (n >= 2 ? 'Rischio alto di esito sfavorevole: cerca disfunzioni d’organo (SOFA) e tratta come possibile sepsi.' : 'Rischio più basso, ma non esclude la sepsi.'),
    src: 'Sepsis-3 (Singer 2016). Le linee guida Surviving Sepsis 2021 sconsigliano di usarlo da solo come screening.' },
  { id: 'news2', title: 'NEWS2', cat: 'Emergenza', what: 'Allerta per il peggioramento clinico',
    items: [
      opt('rr', 'Frequenza respiratoria', [['12–20', 0], ['9–11', 1], ['21–24', 2], ['8 o meno', 3], ['25 o più', 3]]),
      opt('spo2', 'SpO₂ (scala 1)', [['96% o più', 0], ['94–95%', 1], ['92–93%', 2], ['91% o meno', 3]]),
      opt('o2', 'Ossigeno', [['Aria ambiente', 0], ['Ossigeno', 2]]),
      opt('sbp', 'Pressione sistolica', [['111–219', 0], ['101–110', 1], ['91–100', 2], ['90 o meno', 3], ['220 o più', 3]]),
      opt('hr', 'Frequenza cardiaca', [['51–90', 0], ['41–50', 1], ['91–110', 1], ['111–130', 2], ['40 o meno', 3], ['131 o più', 3]]),
      opt('cons', 'Coscienza', [['Vigile', 0], ['Nuova confusione, risponde alla voce, al dolore o non risponde', 3]]),
      opt('t', 'Temperatura', [['36,1–38,0 °C', 0], ['35,1–36,0 °C', 1], ['38,1–39,0 °C', 1], ['39,1 °C o più', 2], ['35,0 °C o meno', 3]])
    ],
    read: (n, v, it) => (n >= 7 ? 'Rischio alto: valutazione urgente da un team di emergenza.' : n >= 5 ? 'Rischio medio: valutazione urgente del medico.' : it.some(x => x.p === 3) ? 'Un parametro a 3: valutazione urgente del medico.' : 'Rischio basso: monitoraggio di routine.'),
    src: 'Royal College of Physicians 2017.' },
  { id: 'gcs', title: 'Glasgow Coma Scale', cat: 'Neurologia', what: 'Livello di coscienza',
    items: [
      opt('e', 'Apertura degli occhi', [['Spontanea', 4], ['Alla voce', 3], ['Al dolore', 2], ['Nessuna', 1]]),
      opt('v', 'Risposta verbale', [['Orientata', 5], ['Confusa', 4], ['Parole inappropriate', 3], ['Suoni incomprensibili', 2], ['Nessuna', 1]]),
      opt('m', 'Risposta motoria', [['Esegue i comandi', 6], ['Localizza il dolore', 5], ['Retrae al dolore', 4], ['Flessione anomala (decorticazione)', 3], ['Estensione (decerebrazione)', 2], ['Nessuna', 1]])
    ],
    read: n => (n <= 8 ? 'Trauma cranico grave; con 8 o meno si protegge di solito la via aerea.' : n <= 12 ? 'Compromissione moderata.' : 'Compromissione lieve o assente.'),
    src: 'Teasdale e Jennett 1974. Si riporta anche per componenti, per esempio E4 V5 M6.' },
  { id: 'childpugh', title: 'Child-Pugh', cat: 'Epatologia', what: 'Gravità della cirrosi',
    items: [
      opt('bil', 'Bilirubina', [['Sotto 2 mg/dL', 1], ['2–3 mg/dL', 2], ['Sopra 3 mg/dL', 3]]),
      opt('alb', 'Albumina', [['Sopra 3,5 g/dL', 1], ['2,8–3,5 g/dL', 2], ['Sotto 2,8 g/dL', 3]]),
      opt('inr', 'INR', [['Sotto 1,7', 1], ['1,7–2,3', 2], ['Sopra 2,3', 3]]),
      opt('asc', 'Ascite', [['Assente', 1], ['Lieve', 2], ['Moderata o grave', 3]]),
      opt('enc', 'Encefalopatia', [['Assente', 1], ['Grado I–II', 2], ['Grado III–IV', 3]])
    ],
    read: n => `Classe ${n <= 6 ? 'A' : n <= 9 ? 'B' : 'C'} (A 5–6, B 7–9, C 10–15).`,
    src: 'Pugh 1973.' },
  { id: 'meld', title: 'MELD e MELD-Na', cat: 'Epatologia', what: 'Gravità della malattia epatica terminale',
    items: [{ k: 'bil', label: 'Bilirubina', type: 'num', unit: 'mg/dL' }, { k: 'inr', label: 'INR', type: 'num', unit: '' }, { k: 'cr', label: 'Creatinina', type: 'num', unit: 'mg/dL' }, { k: 'na', label: 'Sodio, per il MELD-Na', type: 'num', unit: 'mEq/L' }, yes('dial', 'Dialisi almeno 2 volte nell’ultima settimana', 0)],
    calc: v => {
      if ([v.bil, v.inr, v.cr].some(x => x === null)) return null;
      const lo = x => Math.max(1, x);
      const cr = v.dial ? 4 : Math.min(4, lo(v.cr));
      const m = Math.round(10 * (0.957 * Math.log(cr) + 0.378 * Math.log(lo(v.bil)) + 1.12 * Math.log(lo(v.inr)) + 0.643));
      let out = `MELD <strong>${m}</strong>`;
      if (v.na !== null) {
        const na = Math.max(125, Math.min(137, v.na));
        const mn = m > 11 ? Math.round(m + 1.32 * (137 - na) - 0.033 * m * (137 - na)) : m;
        out += ` · MELD-Na <strong>${mn}</strong>`;
      }
      return `${out}.`;
    },
    src: 'Formula UNOS: i valori sotto 1 contano come 1, la creatinina al massimo 4; il sodio tra 125 e 137 e la correzione solo con MELD sopra 11.' },
  /* v3.87: reumatologia */
  { id: 'das28', title: 'DAS28 (VES e PCR)', cat: 'Reumatologia', what: 'Attività dell’artrite reumatoide su 28 articolazioni',
    kw: ['das28', 'das 28', 'disease activity score', 'rheumatoid arthritis', 'artrite reumatoide'],
    items: [{ k: 'tjc', label: 'Articolazioni dolenti (0–28)', type: 'num', unit: '' }, { k: 'sjc', label: 'Articolazioni tumefatte (0–28)', type: 'num', unit: '' }, { k: 'gh', label: 'Valutazione globale del paziente (0–100)', type: 'num', unit: 'mm' }, { k: 'esr', label: 'VES', type: 'num', unit: 'mm/h' }, { k: 'crp', label: 'PCR', type: 'num', unit: 'mg/L (mg/dL × 10)' }],
    calc: v => {
      if (v.tjc === null || v.sjc === null || v.gh === null || (v.esr === null && v.crp === null)) return null;
      const t = Math.sqrt(Math.min(28, Math.max(0, v.tjc))), s = Math.sqrt(Math.min(28, Math.max(0, v.sjc))), gh = Math.min(100, Math.max(0, v.gh));
      const out = [];
      if (v.esr !== null) out.push(['VES', 0.56 * t + 0.28 * s + 0.70 * Math.log(Math.max(1, v.esr)) + 0.014 * gh]);
      if (v.crp !== null) out.push(['PCR', 0.56 * t + 0.28 * s + 0.36 * Math.log(Math.max(0, v.crp) + 1) + 0.014 * gh + 0.96]);
      return out.map(([k, x]) => `DAS28-${k} <strong>${scFmt(x)}</strong>: ${das28Class(x)}`).join(' · ') + '.';
    },
    src: 'Prevoo 1995 (DAS28-VES) e la formula con la PCR; soglie EULAR: remissione sotto 2,6, bassa fino a 3,2, moderata fino a 5,1, alta sopra. Con la PCR le stesse soglie sottostimano un po’ l’attività.' },
  { id: 'cdai', title: 'CDAI e SDAI', cat: 'Reumatologia', what: 'Attività dell’artrite reumatoide senza (CDAI) e con la PCR (SDAI)',
    kw: ['cdai', 'sdai', 'clinical disease activity', 'rheumatoid arthritis', 'artrite reumatoide'],
    items: [{ k: 'tjc', label: 'Articolazioni dolenti (0–28)', type: 'num', unit: '' }, { k: 'sjc', label: 'Articolazioni tumefatte (0–28)', type: 'num', unit: '' }, { k: 'pt', label: 'Valutazione globale del paziente (0–10)', type: 'num', unit: '' }, { k: 'ev', label: 'Valutazione globale del medico (0–10)', type: 'num', unit: '' }, { k: 'crp', label: 'PCR, per lo SDAI', type: 'num', unit: 'mg/dL' }],
    calc: v => {
      if ([v.tjc, v.sjc, v.pt, v.ev].some(x => x === null)) return null;
      const c = Math.min(28, v.tjc) + Math.min(28, v.sjc) + Math.min(10, v.pt) + Math.min(10, v.ev);
      let out = `CDAI <strong>${scFmt(c, 1)}</strong>: ${c <= 2.8 ? 'remissione' : c <= 10 ? 'attività bassa' : c <= 22 ? 'attività moderata' : 'attività alta'}`;
      if (v.crp !== null) { const sd = c + Math.max(0, v.crp); out += ` · SDAI <strong>${scFmt(sd, 1)}</strong>: ${sd <= 3.3 ? 'remissione' : sd <= 11 ? 'attività bassa' : sd <= 26 ? 'attività moderata' : 'attività alta'}`; }
      return `${out}.`;
    },
    src: 'Aletaha e Smolen 2005. CDAI: remissione fino a 2,8, bassa fino a 10, moderata fino a 22. SDAI (PCR in mg/dL): remissione fino a 3,3, bassa fino a 11, moderata fino a 26.' },
  { id: 'acreular2010', title: 'Criteri ACR/EULAR 2010 per l’artrite reumatoide', cat: 'Reumatologia', what: 'Classificazione: in chi ha almeno un’articolazione con sinovite clinica non spiegata da altro',
    kw: ['2010', 'classification criteria', 'criteri classificativi', 'rheumatoid arthritis', 'artrite reumatoide'],
    items: [
      opt('j', 'Articolazioni coinvolte', [['1 grande articolazione', 0], ['2–10 grandi', 1], ['1–3 piccole (con o senza grandi)', 2], ['4–10 piccole (con o senza grandi)', 3], ['Più di 10, almeno una piccola', 5]]),
      opt('s', 'Sierologia (FR e anti-CCP)', [['Entrambi negativi', 0], ['Uno dei due debolmente positivo (fino a 3 volte il limite)', 2], ['Uno dei due fortemente positivo (oltre 3 volte il limite)', 3]]),
      opt('a', 'Indici di flogosi', [['PCR e VES normali', 0], ['PCR o VES alterate', 1]]),
      opt('d', 'Durata dei sintomi', [['Meno di 6 settimane', 0], ['6 settimane o più', 1]])],
    read: n => (n >= 6 ? 'Almeno 6 su 10: <strong>artrite reumatoide definita</strong> (criteri di classificazione).' : 'Sotto 6: non classificabile ora come artrite reumatoide; i criteri si possono rivalutare nel tempo.'),
    src: 'Aletaha 2010 (ACR/EULAR). Grandi articolazioni: spalle, gomiti, anche, ginocchia, caviglie; piccole: MCF, IFP, MTF dalla 2ª alla 5ª, IF del pollice, polsi. Sono criteri di classificazione, non di diagnosi.' },
  { id: 'sle2019', title: 'Criteri EULAR/ACR 2019 per il LES', cat: 'Reumatologia', what: 'Classificazione del lupus eritematoso sistemico',
    kw: ['2019', 'systemic lupus', 'lupus eritematoso', 'sle', 'les'],
    items: [yes('ana', 'Criterio d’ingresso: ANA almeno 1:80 su cellule HEp-2 (una volta)', 0),
      opt('c_cost', 'Costituzionale', [['Niente', 0], ['Febbre (oltre 38,3 °C)', 2]]),
      opt('c_ema', 'Ematologico', [['Niente', 0], ['Leucopenia (sotto 4000/mm³)', 3], ['Piastrinopenia (sotto 100.000/mm³)', 4], ['Emolisi autoimmune', 4]]),
      opt('c_neu', 'Neuropsichiatrico', [['Niente', 0], ['Delirium', 2], ['Psicosi', 3], ['Crisi epilettiche', 5]]),
      opt('c_cut', 'Mucocutaneo', [['Niente', 0], ['Alopecia non cicatriziale', 2], ['Ulcere orali', 2], ['Lupus cutaneo subacuto o discoide', 4], ['Lupus cutaneo acuto', 6]]),
      opt('c_ser', 'Sierose', [['Niente', 0], ['Versamento pleurico o pericardico', 5], ['Pericardite acuta', 6]]),
      opt('c_ms', 'Muscoloscheletrico', [['Niente', 0], ['Interessamento articolare (sinovite in 2+ articolazioni, o dolore in 2+ con rigidità mattutina di 30 minuti)', 6]]),
      opt('c_ren', 'Renale', [['Niente', 0], ['Proteinuria oltre 0,5 g/24 h', 4], ['Biopsia: nefrite lupica di classe II o V', 8], ['Biopsia: nefrite lupica di classe III o IV', 10]]),
      opt('i_apl', 'Anticorpi antifosfolipidi', [['Niente', 0], ['Anticardiolipina, anti-β2GP1 o LAC', 2]]),
      opt('i_com', 'Complemento', [['Normale', 0], ['C3 o C4 basso', 3], ['C3 e C4 bassi', 4]]),
      opt('i_ab', 'Anticorpi specifici', [['Niente', 0], ['Anti-dsDNA o anti-Sm', 6]])],
    calc: v => {
      if (!v.ana) return 'Senza ANA almeno 1:80 il paziente non entra nei criteri: non si classifica come LES.';
      const cl = Object.keys(v).filter(k => k.startsWith('c_')).reduce((a, k) => a + v[k], 0);
      const im = Object.keys(v).filter(k => k.startsWith('i_')).reduce((a, k) => a + v[k], 0);
      const n = cl + im;
      return `Punteggio <strong>${n}</strong> (clinico ${cl}, immunologico ${im}). ${n >= 10 && cl > 0 ? '<strong>Classificabile come LES</strong> (almeno 10 punti e almeno un criterio clinico).' : n >= 10 ? 'Servono anche criteri clinici: con soli criteri immunologici non si classifica.' : 'Sotto 10: non classificabile come LES.'}`;
    },
    src: 'Aringer 2019 (EULAR/ACR). In ogni dominio conta solo il criterio più alto; un criterio vale solo se non c’è una spiegazione più probabile; basta che sia presente almeno una volta, anche non contemporaneo agli altri.' },
  { id: 'basdai', title: 'BASDAI', cat: 'Reumatologia', what: 'Attività della spondilite anchilosante (spondiloartrite assiale), riferita all’ultima settimana',
    kw: ['basdai', 'ankylosing spondylitis', 'spondiloartrite', 'axial spondyloarthritis', 'spondilite'],
    items: [{ k: 'q1', label: '1. Stanchezza (0–10)', type: 'num', unit: '' }, { k: 'q2', label: '2. Dolore a collo, schiena o anche (0–10)', type: 'num', unit: '' }, { k: 'q3', label: '3. Dolore o gonfiore alle altre articolazioni (0–10)', type: 'num', unit: '' }, { k: 'q4', label: '4. Fastidio nei punti dolenti al tatto o alla pressione (0–10)', type: 'num', unit: '' }, { k: 'q5', label: '5. Intensità della rigidità mattutina (0–10)', type: 'num', unit: '' }, { k: 'q6', label: '6. Durata della rigidità mattutina (0 = nessuna, 10 = 2 ore o più)', type: 'num', unit: '' }],
    calc: v => {
      const q = ['q1', 'q2', 'q3', 'q4', 'q5', 'q6'].map(k => v[k]);
      if (q.some(x => x === null)) return null;
      const c = q.map(x => Math.min(10, Math.max(0, x)));
      const n = (c[0] + c[1] + c[2] + c[3] + (c[4] + c[5]) / 2) / 5;
      return `BASDAI <strong>${scFmt(n, 1)}</strong>: ${n >= 4 ? 'malattia attiva (4 o più).' : 'sotto 4: attività bassa.'}`;
    },
    src: 'Garrett 1994. Media delle domande 1–4 e della media di 5 e 6. 4 o più è la soglia usata per l’attività (e per valutare i biologici, insieme al giudizio del reumatologo).' },
  { id: 'asdas', title: 'ASDAS (PCR e VES)', cat: 'Reumatologia', what: 'Attività della spondiloartrite assiale',
    kw: ['asdas', 'ankylosing spondylitis', 'spondiloartrite', 'axial spondyloarthritis', 'spondilite'],
    items: [{ k: 'back', label: 'Dolore alla schiena (domanda 2 del BASDAI, 0–10)', type: 'num', unit: '' }, { k: 'stiff', label: 'Durata della rigidità mattutina (domanda 6 del BASDAI, 0–10)', type: 'num', unit: '' }, { k: 'glob', label: 'Valutazione globale del paziente (0–10)', type: 'num', unit: '' }, { k: 'per', label: 'Dolore o gonfiore periferico (domanda 3 del BASDAI, 0–10)', type: 'num', unit: '' }, { k: 'crp', label: 'PCR', type: 'num', unit: 'mg/L' }, { k: 'esr', label: 'VES', type: 'num', unit: 'mm/h' }],
    calc: v => {
      if ([v.back, v.stiff, v.glob, v.per].some(x => x === null) || (v.crp === null && v.esr === null)) return null;
      const c = k => Math.min(10, Math.max(0, v[k]));
      const out = [];
      // con la PCR sotto 2 mg/L (o non misurabile) si usa 2
      if (v.crp !== null) out.push(['PCR', 0.12 * c('back') + 0.06 * c('stiff') + 0.11 * c('glob') + 0.07 * c('per') + 0.58 * Math.log(Math.max(2, v.crp) + 1)]);
      if (v.esr !== null) out.push(['VES', 0.08 * c('back') + 0.07 * c('stiff') + 0.11 * c('glob') + 0.09 * c('per') + 0.29 * Math.sqrt(Math.max(0, v.esr))]);
      return out.map(([k, x]) => `ASDAS-${k} <strong>${scFmt(x, 1)}</strong>: ${x < 1.3 ? 'malattia inattiva' : x < 2.1 ? 'attività bassa' : x <= 3.5 ? 'attività alta' : 'attività molto alta'}`).join(' · ') + '.';
    },
    src: 'Lukas 2009 e van der Heijde (ASAS); soglie ASAS aggiornate nel 2018: sotto 1,3 inattiva, fino a 2,1 bassa, fino a 3,5 alta, oltre molto alta. Si preferisce la versione con la PCR; sotto 2 mg/L si usa 2.' }
];
const scoreState = { q: '', cat: '' };
function viewScores() {
  const cats = [...new Set(SCORES.map(s => s.cat))];
  setView(`
    <header class="page-head"><div><h1>Score clinici</h1><p class="lede">I punteggi più usati in reparto, con le soglie sotto. Strumenti di studio: la fonte sono io, Claude, sulle linee guida citate; verifica sempre.</p></div>
      <a class="btn" href="#/lab/calc">Calcoli di laboratorio</a></header>
    <input type="search" class="input search" id="scQ" placeholder="Cerca uno score" aria-label="Cerca uno score" value="${esc(scoreState.q)}">
    <div class="tag-cloud">${cats.map(c => `<button type="button" class="tag ${scoreState.cat === c ? 'on' : ''}" data-scc="${esc(c)}" aria-pressed="${scoreState.cat === c}">${esc(c)}</button>`).join('')}</div>
    <div class="lab-calcs sc-list" id="scList"></div>
  `);
  const card = s => `
    <section class="lab-calc sc" data-sc="${s.id}">
      <h2 class="sub">${s.title}</h2>
      <p class="hint sc-what">${s.what}</p>
      <div class="sc-items">${s.items.map(it => it.type === 'check'
        ? `<label class="check sc-chk"><input type="checkbox" data-k="${it.k}"><span>${esc(it.label)}${it.pts !== 1 && it.pts ? ` <span class="muted-inline">${it.pts > 0 ? '+' : ''}${String(it.pts).replace('.', ',')}</span>` : ''}</span></label>`
        : it.type === 'select'
          ? `<label class="field"><span>${esc(it.label)}</span><select class="input" data-k="${it.k}">${it.opts.map(([l, p], i) => `<option value="${i}">${esc(l)} (${p})</option>`).join('')}</select></label>`
          : `<label class="field"><span>${esc(it.label)}${it.unit ? ` <span class="muted-inline">${it.unit}</span>` : ''}</span><input class="input num" data-k="${it.k}" inputmode="decimal"></label>`).join('')}</div>
      <p class="lab-calc-out sc-out" aria-live="polite"></p>
      <p class="hint">Fonte: Claude, da ${esc(s.src)}</p>
      ${scorePapers(s).length ? `<div class="sc-papers"><span class="lbl">I tuoi articoli</span><ul>${scorePapers(s).map(p => `<li><a href="#/papers/${p.id}">${esc(p.title)}</a>${p.year ? ` <small>· ${esc(String(p.year))}</small>` : ''}</li>`).join('')}</ul></div>` : ''}
    </section>`;
  const draw = () => {
    const f = foldAccents(scoreState.q);
    const list = SCORES.filter(s => (!scoreState.cat || s.cat === scoreState.cat) && (!f || foldAccents(`${s.title} ${s.what} ${s.cat}`).includes(f)));
    $('#scList').innerHTML = list.map(card).join('') || '<p class="hint">Nessuno score corrisponde.</p>';
    $$('.sc', $('#scList')).forEach(box => {
      const s = SCORES.find(x => x.id === box.dataset.sc);
      const upd = () => {
        const v = {};
        const parts = [];
        s.items.forEach(it => {
          const el = $(`[data-k="${it.k}"]`, box);
          if (it.type === 'check') { v[it.k] = el.checked; if (el.checked) parts.push({ k: it.k, p: it.pts }); }
          else if (it.type === 'select') { const [, p] = it.opts[+el.value]; v[it.k] = p; parts.push({ k: it.k, p }); }
          else v[it.k] = labNum(el.value);
        });
        let html;
        if (s.calc) html = s.calc(v);
        else {
          const n = parts.reduce((a, x) => a + x.p, 0);
          html = `Punteggio <strong>${String(n).replace('.', ',')}</strong>. ${s.read(n, v, parts)}`;
        }
        $('.sc-out', box).innerHTML = html || '';
      };
      box.addEventListener('input', upd);
      box.addEventListener('change', upd);
      if (!s.calc) upd();
    });
  };
  draw();
  $('#scQ').addEventListener('input', e => { scoreState.q = e.target.value; draw(); });
  on('[data-scc]', 'click', e => { const c = e.currentTarget.dataset.scc; scoreState.cat = scoreState.cat === c ? '' : c; $$('[data-scc]').forEach(b => { b.classList.toggle('on', b.dataset.scc === scoreState.cat); b.setAttribute('aria-pressed', b.dataset.scc === scoreState.cat); }); draw(); });
}

/* =====================================================================
   v3.39: Banca delle domande d’esame
   Le domande uscite agli esami, con materia, docente, anno e argomento;
   le stesse domande uscite più volte si sommano (frequenza). Si caricano da
   un foglio Excel (.xlsx) o CSV, si ripassano e compaiono nella loro sezione.
   Record nei link: { kind: 'examq' } → si sincronizzano e vanno nel backup.
   ===================================================================== */
const examQs = () => state.links.filter(l => l.kind === 'examq');
const eqKey = (q, nbId) => `${nbId || ''}|${foldAccents(q).replace(/[^a-z0-9]+/g, ' ').trim()}`;
const eqFreq = x => Math.max(1, (x.occ || []).length);
// v5.31: risolve una sezione evitando quelle archiviate (se è stata unita in un’altra attiva, segue archivedInto)
function eqResolveLiveSec(id) {
  let cur = typeof id === 'string' ? secById(id) : id;
  if (!cur) return null;
  const seen = new Set();
  while (cur && cur.archived && cur.archivedInto && !seen.has(cur.id)) {
    seen.add(cur.id);
    cur = secById(cur.archivedInto);
  }
  return cur && !cur.archived ? cur : null;
}
function eqLiveSecs(x) {
  const out = [];
  const seen = new Set();
  for (const id of ((x && x.secIds) || [])) {
    const s = eqResolveLiveSec(id);
    if (s && !seen.has(s.id)) { seen.add(s.id); out.push(s); }
  }
  return out;
}
const eqHasLinkedSec = x => eqLiveSecs(x).length > 0;
const eqOfSec = id => examQs().filter(x => eqLiveSecs(x).some(s => s.id === id));

// v5.31: pulizia automatica delle sezioni archiviate o eliminate rimaste collegate alle domande d’esame
async function pruneArchivedExamQSecs({ save = true } = {}) {
  const changed = [];
  let removed = 0;
  let remapped = 0;
  const now = Date.now();
  for (const x of examQs()) {
    if (!Array.isArray(x.secIds) || !x.secIds.length) continue;
    const next = [];
    const seen = new Set();
    let dirty = false;
    for (const id of x.secIds) {
      const orig = secById(id);
      if (orig && !orig.archived) {
        if (!seen.has(orig.id)) { seen.add(orig.id); next.push(orig.id); }
        else dirty = true;
        continue;
      }
      dirty = true;
      const dst = orig ? eqResolveLiveSec(orig) : null;
      if (dst) {
        remapped++;
        if (!seen.has(dst.id)) { seen.add(dst.id); next.push(dst.id); }
      } else {
        removed++;
      }
    }
    if (dirty || next.length !== x.secIds.length || next.some((id, idx) => id !== x.secIds[idx])) {
      x.secIds = next;
      x.updated = now;
      changed.push(x);
    }
  }
  if (save && changed.length) {
    await DB.bulkPut('links', changed);
    scheduleSync();
  }
  return { questions: changed.length, removed, remapped };
}

// v5.31: tutte le occorrenze/formulazioni reali dal database (es. Telegram) ordinate dalla più recente
function eqRealOccs(x) {
  const raw = (x && Array.isArray(x.occ) ? x.occ : []).filter(o => o && (o.text || o.date || o.year || o.src || o.prof));
  return raw.slice().sort((a, b) => (b.date || b.year || '').localeCompare(a.date || a.year || ''));
}

/* v4.82: aprire l’argomento di una domanda d’esame. Si apre sempre in Cloze (niente spoiler);
   se le pagine collegate sono più di una, prima chiede quale. */
const eqOpenBtn = (secs, label = '') => secs.length
  ? `<button type="button" class="link-btn eq-open-l" data-eq-open="${secs.map(s => s.id).join(',')}" title="${secs.length > 1 ? 'Scegli quale pagina aprire, in Cloze' : 'Apri in Cloze'}">${label}${esc(secs.map(s => s.title).join(', '))}${secs.length > 1 ? ` <small class="muted-inline">(${secs.length} pagine)</small>` : ''}</button>`
  : '';
async function eqOpenSecs(ids, title = 'Quale pagina apro?') {
  const seen = new Set();
  const secs = (Array.isArray(ids) ? ids : String(ids || '').split(','))
    .map(id => eqResolveLiveSec(id))
    .filter(s => s && !seen.has(s.id) && seen.add(s.id));
  if (!secs.length) { toast('Nessuna sezione attiva collegata a questa domanda'); return; }
  let sec = secs[0];
  if (secs.length > 1) {
    const pick = await actionSheet(title, secs.map(x => ({
      key: x.id,
      label: `${x.title}${[nbById(x.notebookId)?.name, groupPathText(x)].filter(Boolean).length ? ` · ${[nbById(x.notebookId)?.name, groupPathText(x)].filter(Boolean).join(' › ')}` : ''}`
    })));
    if (!pick) return;
    sec = secById(pick);
    if (!sec) return;
  }
  go(`#/sec/${sec.id}/cloze`);
}
// un solo gestore per tutta l’app: vale in elenco, quiz, simulazione e preparazione
document.addEventListener('click', e => {
  const b = e.target.closest('[data-eq-open]');
  if (!b) return;
  e.preventDefault();
  e.stopPropagation();
  eqOpenSecs(b.dataset.eqOpen);
}, true);

function eqSubject(x) { return nbById(x.notebookId)?.name || x.subject || 'Senza materia'; }

/* ---------- Lettura di fogli Excel (.xlsx) e CSV, senza librerie esterne oltre a JSZip ---------- */
async function readSheetFile(file) {
  const name = file.name.toLowerCase();
  if (/\.(csv|tsv|txt)$/.test(name)) return parseCsv(await file.text());
  if (/\.xls$/.test(name)) throw new Error('I file .xls vecchi non si leggono qui: in Excel scegli Salva con nome → Cartella di lavoro Excel (.xlsx), oppure CSV.');
  if (/\.ods$/.test(name)) throw new Error('I file .ods non si leggono qui: salvali come .xlsx o CSV.');
  await ensureJSZip();
  let zip;
  try { zip = await window.JSZip.loadAsync(file); } catch { throw new Error('Il file non sembra un foglio Excel (.xlsx).'); }
  const xml = async p => { const f = zip.file(p); return f ? new DOMParser().parseFromString(await f.async('string'), 'application/xml') : null; };
  const wb = await xml('xl/workbook.xml');
  if (!wb) throw new Error('Il file non sembra un foglio Excel (.xlsx).');
  const rels = await xml('xl/_rels/workbook.xml.rels');
  const sheetsEl = [...wb.getElementsByTagName('sheet')];
  const relTarget = rid => { const r = rels && [...rels.getElementsByTagName('Relationship')].find(x => x.getAttribute('Id') === rid); const t = r?.getAttribute('Target') || ''; return t.startsWith('/') ? t.slice(1) : `xl/${t.replace(/^\.\//, '')}`; };
  const ss = await xml('xl/sharedStrings.xml');
  const strings = ss ? [...ss.getElementsByTagName('si')].map(si => [...si.getElementsByTagName('t')].map(t => t.textContent).join('')) : [];
  const colIdx = ref => { const m = String(ref).match(/^([A-Z]+)/); let n = 0; for (const ch of m ? m[1] : 'A') n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
  const out = [];
  for (const sh of sheetsEl) {
    const rid = sh.getAttribute('r:id') || sh.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
    const doc = await xml(relTarget(rid));
    if (!doc) continue;
    const rows = [];
    [...doc.getElementsByTagName('row')].forEach(r => {
      const row = [];
      [...r.getElementsByTagName('c')].forEach(c => {
        const t = c.getAttribute('t');
        const v = c.getElementsByTagName('v')[0]?.textContent ?? '';
        let val;
        if (t === 's') val = strings[+v] ?? '';
        else if (t === 'inlineStr') val = [...c.getElementsByTagName('t')].map(x => x.textContent).join('');
        else if (t === 'b') val = v === '1' ? 'VERO' : 'FALSO';
        else val = v;
        row[colIdx(c.getAttribute('r'))] = String(val ?? '');
      });
      rows.push(Array.from(row, x => x ?? ''));
    });
    out.push({ name: sh.getAttribute('name') || `Foglio ${out.length + 1}`, rows: rows.filter(r => r.some(x => String(x).trim())) });
  }
  return out;
}
function parseCsv(text) {
  text = text.replace(/^\uFEFF/, '');
  const first = text.split('\n')[0] || '';
  const delim = [';', '\t', ','].sort((a, b) => first.split(b).length - first.split(a).length)[0];
  const rows = [];
  let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') q = false;
      else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === delim) { row.push(cur); cur = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; }
    else cur += ch;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  return [{ name: 'CSV', rows: rows.filter(r => r.some(x => String(x).trim())) }];
}
// Un .xlsx minimo: una riga di intestazione e i dati, celle di testo
async function writeXlsx(rows, sheetName = 'Domande') {
  await ensureJSZip();
  const x = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
  const col = i => { let s = ''; i++; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
  const sheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rows.map((r, ri) => `<row r="${ri + 1}">${r.map((v, ci) => `<c r="${col(ci)}${ri + 1}" t="inlineStr"${ri === 0 ? ' s="1"' : ''}><is><t xml:space="preserve">${x(v)}</t></is></c>`).join('')}</row>`).join('')}</sheetData></worksheet>`;
  const zip = new window.JSZip();
  zip.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>');
  zip.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>');
  zip.file('xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${x(sheetName).slice(0, 31)}" sheetId="1" r:id="rId1"/></sheets></workbook>`);
  zip.file('xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>');
  zip.file('xl/styles.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>');
  zip.file('xl/worksheets/sheet1.xml', sheet);
  return zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
function downloadBlob(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
/* ---------- v3.75: il modello delle domande d’esame ----------
   Come il foglio “Database Singole Domande” dei file di Gemini: una riga per ogni
   domanda uscita (data dell’appello, anno, studente, testo originale, argomento
   normalizzato, macro-categoria). L’argomento normalizzato è la domanda della banca:
   le formulazioni diverse si sommano e restano come varianti (occ[].text); la
   macro-categoria è la parte del programma (x.cat), usata dalla struttura dell’esame. */
const EQ_HEAD = ['Data Appello', 'Anno', 'Studente (Telegram)', 'Domanda Originale (Testo Esatto)', 'Argomento Normalizzato', 'Macro-Categoria', 'Risposta (facoltativa)'];
const EQ_FIELDS = [
  ['q', 'Argomento (raggruppa le domande uguali)', [/argoment\w*\s+normalizz|normalizzat/i, /domand|quesit|question/i, /argoment/i]],
  ['orig', 'Testo originale della domanda', [/originale|testo esatto|formulazion|variant/i]],
  ['cat', 'Macro-categoria (parte del programma)', [/macro|categor/i]],
  ['a', 'Risposta', [/rispost|answer|soluzion/i]],
  ['subject', 'Materia', [/materi|insegnam|corso|subject/i]],
  ['topic', 'Sezione del notebook', [/sezion|capitol|topic/i]],
  ['prof', 'Docente', [/docent|^prof|commission|esaminat/i]],
  ['year', 'Anno', [/^\s*anno\b|year/i]],
  ['date', 'Data dell’appello', [/data|appell|session|date/i]],
  ['src', 'Studente o fonte', [/studente|telegram|fonte|source|riferit/i]],
  ['tags', 'Tag', [/^\s*tag|etichett/i]]
];
const GEMINI_PROMPT = `Analizza i messaggi del gruppo Telegram che ti allego, in cui gli studenti raccontano le domande uscite all’esame di [MATERIA] con [DOCENTE].
Crea un file Excel (.xlsx). Nella prima riga scrivi il titolo così: “[MATERIA IN MAIUSCOLO] ([DOCENTE]) — DOMANDE D’ESAME”.
Poi un foglio chiamato “Database Singole Domande” con una riga per ogni singola domanda raccontata e queste colonne, con questi titoli esatti:
Data Appello | Anno | Studente (Telegram) | Domanda Originale (Testo Esatto) | Argomento Normalizzato | Macro-Categoria
- Data Appello: la data dell’esame in formato GG/MM/AAAA (se manca, quella del messaggio).
- Studente (Telegram): il nome di chi racconta.
- Domanda Originale: il testo come l’ha scritto lo studente.
- Argomento Normalizzato: lo stesso nome per le domande uguali scritte in modi diversi (per esempio “archicorteccia” e “archipallio” → “Formazione dell’ippocampo”). NON accorpare mai argomenti distinti in un’unica voce (es. tieni separati “Nuclei dei nervi oculomotori” e “Via ottica”): se uno studente ha ricevuto due argomenti nella stessa frase, crea due righe separate.
- Macro-Categoria: la parte del programma (per esempio “Tronco encefalico e nervi cranici”), sempre con gli stessi nomi.
Se hai dubbi su come dividere o accorpare alcune domande, elencale prima chiedendomi come preferisco considerarle. Non inventare domande: solo quelle raccontate nei messaggi.`;
// numeri di Excel che sono date (giorni dal 1900)
const xlDate = v => { const n = +v; if (!/^\d{5}(\.\d+)?$/.test(String(v)) || n < 20000 || n > 80000) return String(v || '').trim(); const d = new Date(Date.UTC(1899, 11, 30) + n * 86400000); return d.toISOString().slice(0, 10); };
// date italiane (27/04/2026) o di Excel → 2026-04-27
function eqDate(v) {
  const s = xlDate(v);
  const m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/);
  if (m) { const y = m[3].length === 2 ? `20${m[3]}` : m[3]; return `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; }
  return s;
}
const eqDateIt = d => (/^\d{4}-\d{2}-\d{2}$/.test(d || '') ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : d || '');
const eqYear = o => o.year || (o.date || '').slice(0, 4);
const eqCat = x => x.cat || (x.tags || [])[0] || 'Senza categoria';
// le formulazioni con cui è stata raccontata (senza doppioni)
function eqVariants(x) {
  const seen = new Map();
  (x.occ || []).forEach(o => { const t = String(o.text || '').trim(); if (t && !seen.has(foldAccents(t))) seen.set(foldAccents(t), t); });
  return [...seen.values()];
}
// materia: il notebook, se c’è, o il nome scritto nel file
const eqSubjKey = x => x.notebookId || `subj:${foldAccents(x.subject || '').trim()}`;
const eqSubjLabel = key => (key.startsWith('subj:') ? (examQs().find(x => eqSubjKey(x) === key)?.subject || 'Senza materia') : nbById(key)?.name || 'Senza materia');
const eqOfSubj = key => examQs().filter(x => eqSubjKey(x) === key);
const eqStructOf = key => state.links.find(l => l.kind === 'examstruct' && l.subjKey === key) || null;
// gli esami veri: le domande fatte a uno studente in un giorno
function eqRealExams(key) {
  const g = new Map();
  eqOfSubj(key).forEach(x => (x.occ || []).forEach(o => {
    if (!o.date || !o.src) return;
    const k = `${o.date}|${foldAccents(o.src)}`;
    if (!g.has(k)) g.set(k, { date: o.date, src: o.src, items: [] });
    const e = g.get(k);
    if (!e.items.some(i => i.x === x)) e.items.push({ x, text: o.text || '' });
  }));
  return [...g.values()].sort((a, b) => b.date.localeCompare(a.date));
}
function eqTypicalCount(key) {
  const n = eqRealExams(key).map(e => e.items.length).filter(k => k > 0).sort((a, b) => a - b);
  return n.length ? { n: n[Math.floor(n.length / 2)], exams: n.length } : { n: 3, exams: 0 };
}
function eqMeta(x) {
  const occ = x.occ || [];
  const profs = [...new Set(occ.map(o => o.prof).filter(Boolean))];
  const byYear = {};
  occ.forEach(o => { const y = eqYear(o); if (y) byYear[y] = (byYear[y] || 0) + 1; });
  const years = Object.keys(byYear).sort().slice(-3).map(y => `${y}: ${byYear[y]}`);
  return [eqFreq(x) > 1 ? `uscita ${eqFreq(x)} volte` : 'uscita 1 volta', years.join(', '), profs.slice(0, 1).join('')].filter(Boolean).join(' · ');
}

/* ---------- Pagina delle domande d’esame ---------- */
const eqState = { q: '', nb: '', prof: '', year: '', cat: '', sort: 'freq', onlyUnlinked: false, onlyCompound: false };
function eqFiltered() {
  const toks = foldAccents(eqState.q).split(/\s+/).filter(Boolean);
  let list = examQs().filter(x => (!eqState.nb || eqSubjKey(x) === eqState.nb)
    && (!eqState.cat || eqCat(x) === eqState.cat)
    && (!eqState.prof || (x.occ || []).some(o => o.prof === eqState.prof))
    && (!eqState.year || (x.occ || []).some(o => eqYear(o) === eqState.year))
    && (!eqState.onlyUnlinked || !eqHasLinkedSec(x))
    && (!eqState.onlyCompound || eqLooksCompound(x))
    && (!toks.length || toks.every(t => foldAccents(`${x.q} ${x.a || ''} ${eqCat(x)} ${(x.tags || []).join(' ')} ${eqVariants(x).join(' ')} ${eqLiveSecs(x).map(s => s.title).join(' ')}`).includes(t))));
  const last = x => (x.occ || []).map(o => o.date || o.year || '').sort().pop() || '';
  const bad = x => (x.stats?.ko || 0) - (x.stats?.ok || 0) * 0.5;
  list.sort(eqState.sort === 'recent' ? (a, b) => last(b).localeCompare(last(a)) || eqFreq(b) - eqFreq(a)
    : eqState.sort === 'wrong' ? (a, b) => bad(b) - bad(a) || eqFreq(b) - eqFreq(a)
    : eqState.sort === 'new' ? (a, b) => (b.created || 0) - (a.created || 0)
    : (a, b) => eqFreq(b) - eqFreq(a) || last(b).localeCompare(last(a)));
  return list;
}
// la materia su cui lavorare (struttura, simulazione): quella scelta, l’unica, o la chiedo
// v5.16: con ask (Preparazione) la chiedo anche se c’è un filtro: quella del filtro sta in cima, segnata
async function eqPickSubject(title, ask = false) {
  if (eqState.nb && !ask) return eqState.nb;
  const keys = [...new Set(examQs().map(eqSubjKey))];
  if (keys.length === 1) return keys[0];
  if (!keys.length) { toast('Importa prima le domande d’esame'); return null; }
  const cur = keys.includes(eqState.nb) ? eqState.nb : '';
  const ord = cur ? [cur, ...keys.filter(k => k !== cur)] : keys;
  return actionSheet(title, ord.map(k => ({ key: k, label: `${eqSubjLabel(k)} · ${eqOfSubj(k).length} argomenti`, cur: k === cur })));
}
function viewExamQ(p1, p2) {
  if (p1 === 'quiz') return viewExamQuiz();
  if (p1 === 'sim') return viewExamSim(decodeURIComponent(p2 || ''), false);
  if (p1 === 'real') return viewExamSim(decodeURIComponent(p2 || ''), true);
  if (p1 === 'prep') return viewExamPrep(decodeURIComponent(p2 || ''));
  const all = examQs();
  const subj = [...new Set(all.map(eqSubjKey))];
  const inSubj = eqState.nb ? all.filter(x => eqSubjKey(x) === eqState.nb) : all;
  const cats = [...new Set(inSubj.map(eqCat))].sort((a, b) => a.localeCompare(b, 'it'));
  if (eqState.cat && !cats.includes(eqState.cat)) eqState.cat = '';
  const profs = [...new Set(all.flatMap(x => (x.occ || []).map(o => o.prof)).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'it'));
  const years = [...new Set(all.flatMap(x => (x.occ || []).map(eqYear)).filter(Boolean))].sort().reverse();
  const st = eqState.nb ? eqStructOf(eqState.nb) : null;
  const unlinkedList = inSubj.filter(x => !eqHasLinkedSec(x));
  if (!unlinkedList.length && eqState.onlyUnlinked) eqState.onlyUnlinked = false;
  const compoundList = inSubj.filter(x => eqLooksCompound(x));
  if (!compoundList.length && eqState.onlyCompound) eqState.onlyCompound = false;
  setView(`
    <header class="page-head">
      <div><h1>Domande d’esame</h1><p class="lede">${all.length ? `${all.length} argomenti, ${all.reduce((a, x) => a + eqFreq(x), 0)} domande raccontate. ` : ''}Quelle uscite agli esami: le stesse domande si sommano, così vedi cosa chiedono di più.</p></div>
      <div class="inline">
        ${all.length ? '<button class="btn primary" type="button" data-act="eq-sim">Simulazione d’esame</button><button class="btn" type="button" data-act="eq-oral">Esame orale</button><button class="btn" type="button" data-act="eq-prep">Preparazione all’esame</button>' : ''}
        <button class="btn" type="button" data-act="eq-import">Importa da Excel</button>
        <button class="btn ghost" type="button" data-act="eq-new">Nuova domanda</button>
      </div>
    </header>
    ${all.length ? `
      <div class="eq-tools">
        <input type="search" class="input search" id="eqQ" placeholder="Cerca negli argomenti, nelle formulazioni e nelle risposte" aria-label="Cerca nelle domande" value="${esc(eqState.q)}">
        <div class="eq-filters">
          <select class="input" id="eqNb" aria-label="Materia"><option value="">Tutte le materie</option>${subj.map(k => `<option value="${esc(k)}" ${eqState.nb === k ? 'selected' : ''}>${esc(eqSubjLabel(k))}</option>`).join('')}</select>
          ${cats.length > 1 ? `<select class="input" id="eqCat" aria-label="Categoria"><option value="">Tutte le categorie</option>${cats.map(c => `<option ${eqState.cat === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>` : ''}
          ${profs.length > 1 ? `<select class="input" id="eqProf" aria-label="Docente"><option value="">Tutti i docenti</option>${profs.map(p => `<option ${eqState.prof === p ? 'selected' : ''}>${esc(p)}</option>`).join('')}</select>` : ''}
          ${years.length ? `<select class="input" id="eqYear" aria-label="Anno"><option value="">Tutti gli anni</option>${years.map(y => `<option ${eqState.year === y ? 'selected' : ''}>${esc(y)}</option>`).join('')}</select>` : ''}
          <select class="input" id="eqSort" aria-label="Ordine">${[['freq', 'Le più frequenti'], ['recent', 'Uscite di recente'], ['wrong', 'Quelle che sbagli'], ['new', 'Aggiunte di recente']].map(([k, l]) => `<option value="${k}" ${eqState.sort === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
        </div>
        <div class="inline">
          <a class="btn" href="#/examq/quiz" id="eqQuizBtn">Allenati su queste</a>
          <button class="btn ghost" type="button" data-act="eq-struct">${st ? 'Struttura dell’esame' : 'Imposta la struttura dell’esame'}</button>
          <button class="btn ghost" type="button" data-act="eq-real">Un appello vero</button>
          <button class="btn ghost" type="button" data-act="eq-rescan" title="Scansiona tutti i notebook per collegare automaticamente le sezioni correlate">🔗 Riscansiona sezioni</button>
          ${compoundList.length ? `<button class="btn ${eqState.onlyCompound ? 'primary' : 'ghost'}" type="button" data-act="eq-compound-tog" title="Mostra le domande che sembrano accorpare più argomenti da separare">✂️ Da separare (${compoundList.length})</button>` : ''}
          <button class="btn ghost" type="button" data-act="eq-export">Scarica in Excel</button>
        </div>
        ${st ? `<p class="hint eq-st-sum">${esc(eqSubjLabel(eqState.nb))}: ${st.parts.map(p => `${esc(p.name)} (${p.n})`).join(' · ')}${st.notes ? ` · ${esc(st.notes.slice(0, 120))}` : ''}</p>` : ''}
        ${unlinkedList.length ? `
          <div class="eq-warn-banner" role="status">
            <div class="eq-warn-txt">
              <strong>⚠ ${unlinkedList.length} ${unlinkedList.length === 1 ? 'domanda senza sezione collegata' : 'domande senza sezioni collegate'}</strong>
              <span>${eqState.nb ? `In ${esc(eqSubjLabel(eqState.nb))}: ` : ''}collegale alle sezioni attive per averle pronte nel ripasso e in Preparazione all’esame.</span>
            </div>
            <div class="eq-warn-acts">
              <button type="button" class="btn sm ${eqState.onlyUnlinked ? 'primary' : ''}" data-act="eq-unlinked-tog">${eqState.onlyUnlinked ? 'Mostra tutte' : `Vedi senza sezione (${unlinkedList.length})`}</button>
              <button type="button" class="btn sm ghost" data-act="eq-rescan-unlinked">🔗 Collega in automatico</button>
            </div>
          </div>` : ''}
      </div>
      <ul class="list eq-list" id="eqList"></ul>` : `
      <div class="empty">
        <p>Raccogli qui le domande uscite agli esami. Il modo più veloce: fai analizzare a Gemini i messaggi del gruppo Telegram e importa il file Excel che ti dà (il modello e il prompt sono qui sotto). Puoi anche scriverle una per una.</p>
        <div class="inline" style="justify-content:center"><button class="btn primary" type="button" data-act="eq-import">Importa da Excel</button><button class="btn" type="button" data-act="eq-template">Scarica il modello</button><button class="btn" type="button" data-act="eq-prompt">Copia il prompt per Gemini</button></div>
      </div>`}
  `);
  const draw = () => {
    const box = $('#eqList');
    if (!box) return;
    const list = eqFiltered();
    $('#eqQuizBtn').textContent = `Allenati su queste (${list.length})`;
    box.innerHTML = list.slice(0, 400).map(x => {
      const vars = eqVariants(x);
      return `
      <li class="eq-li">${(() => { const ls = eqLiveSecs(x); const cmp = eqLooksCompound(x); return `${cmp ? `<button type="button" class="btn sm ghost eq-split-b" data-eq-split="${x.id}" title="Questa voce sembra accorpare più argomenti: tocca per separarla e rivalutare il database" aria-label="Separa argomento">✂️</button>` : ''}${ls.length ? `<button type="button" class="btn sm ghost eq-open" data-eq-open="${ls.map(z => z.id).join(',')}" title="${ls.length > 1 ? `Apri una delle ${ls.length} pagine collegate, in Cloze` : 'Apri la pagina collegata, in Cloze'}" aria-label="Apri l’argomento in Cloze">📖${ls.length > 1 ? ` ${ls.length}` : ''}</button>` : ''}`; })()}<button type="button" class="row" data-eq="${x.id}">
        <span class="eq-n" title="Volte che è uscita">${eqFreq(x)}×</span>
        <span class="row-main">
          <span class="row-title eq-q">${esc(x.q)}${!eqHasLinkedSec(x) ? ' <span class="eq-nosec-tag">⚠ senza sezione</span>' : ''}</span>
          <span class="row-sub">${esc([eqState.nb ? '' : eqSubject(x), eqCat(x) !== 'Senza categoria' ? eqCat(x) : '', eqMeta(x)].filter(Boolean).join(' · '))}${eqLiveSecs(x).length ? ` · ${esc(eqLiveSecs(x).map(s => s.title).slice(0, 2).join(', '))}` : ''}</span>
          ${vars.length > 1 || (vars[0] && foldAccents(vars[0]) !== foldAccents(x.q)) ? `<span class="row-sub eq-vars">Chiesta come: ${esc(vars.slice(0, 5).join(' • '))}${vars.length > 5 ? ` • … (${vars.length})` : ''}</span>` : ''}
        </span>
        ${x.stats && (x.stats.ok || x.stats.ko) ? `<span class="eq-st" title="La sapevo / non la sapevo">✓${x.stats.ok || 0} ✗${x.stats.ko || 0}</span>` : ''}
      </button></li>`;
    }).join('') || '<li class="hint">Nessuna domanda corrisponde.</li>';
  };
  draw();
  $('#eqQ')?.addEventListener('input', e => { eqState.q = e.target.value; draw(); });
  $('#eqNb')?.addEventListener('change', e => { eqState.nb = e.target.value; eqState.cat = ''; route(); });
  [['#eqCat', 'cat'], ['#eqProf', 'prof'], ['#eqYear', 'year'], ['#eqSort', 'sort']].forEach(([sel, k]) => $(sel)?.addEventListener('change', e => { eqState[k] = e.target.value; draw(); }));
  on('[data-act="eq-new"]', 'click', async () => { if (await eqSheet(null)) route(); });
  on('[data-act="eq-import"]', 'click', eqImportFlow);
  on('[data-act="eq-template"]', 'click', eqTemplate);
  on('[data-act="eq-prompt"]', 'click', eqCopyPrompt);
  on('[data-act="eq-sim"]', 'click', async () => { const k = await eqPickSubject('Simulazione: quale materia?'); if (k) go(`#/examq/sim/${encodeURIComponent(k)}`); });
  on('[data-act="eq-oral"]', 'click', async () => { const k = await eqPickSubject('Esame orale: quale materia?'); if (k) go(`#/viva/exam/${encodeURIComponent(k)}`); });
  on('[data-act="eq-prep"]', 'click', async () => { const k = await eqPickSubject('Preparazione: quale materia?', true); if (k) go(`#/examq/prep/${encodeURIComponent(k)}`); });
  on('[data-act="eq-real"]', 'click', async () => { const k = await eqPickSubject('Un appello vero: quale materia?'); if (k) go(`#/examq/real/${encodeURIComponent(k)}`); });
  on('[data-act="eq-struct"]', 'click', async () => { const k = await eqPickSubject('Struttura dell’esame: quale materia?'); if (k && await eqStructSheet(k)) route(); });
  on('[data-act="eq-rescan"]', 'click', async () => { if (await eqRescanSheet(eqFiltered())) route(); });
  on('[data-act="eq-unlinked-tog"]', 'click', () => { eqState.onlyUnlinked = !eqState.onlyUnlinked; route(); });
  on('[data-act="eq-compound-tog"]', 'click', () => { eqState.onlyCompound = !eqState.onlyCompound; route(); });
  on('[data-act="eq-rescan-unlinked"]', 'click', async () => { if (await eqRescanSheet(unlinkedList)) route(); });
  on('[data-act="eq-export"]', 'click', async () => {
    const list = eqFiltered();
    const sk = eqState.nb || (list[0] ? eqSubjKey(list[0]) : '');
    const prof = (list.flatMap(x => (x.occ || []).map(o => o.prof)).find(Boolean)) || '';
    const rows = [[`${(eqState.nb ? eqSubjLabel(sk) : 'Domande d’esame').toUpperCase()}${prof ? ` (${prof})` : ''} — esportato dal Notebook il ${eqDateIt(todayStr())}`], [], [...EQ_HEAD, 'Docente', 'Materia', 'Sezioni']];
    list.forEach(x => {
      const occ = x.occ && x.occ.length ? x.occ : [{}];
      occ.forEach(o => rows.push([eqDateIt(o.date || ''), eqYear(o), o.src || '', o.text || x.q, x.q, eqCat(x) === 'Senza categoria' ? '' : eqCat(x), x.a || '', o.prof || '', eqSubject(x), eqLiveSecs(x).map(s => s.title).join('; ')]));
    });
    downloadBlob(await writeXlsx(rows, 'Database Singole Domande'), `Domande d’esame ${todayStr()}.xlsx`);
    toast('File Excel pronto: una riga per ogni volta che una domanda è uscita, come il modello');
  });
  $('#eqList')?.addEventListener('click', async e => {
    const sp = e.target.closest('[data-eq-split]');
    if (sp) {
      e.stopPropagation();
      const x = examQs().find(r => r.id === sp.dataset.eqSplit);
      if (x && await eqSplitSheet(x)) route();
      return;
    }
    const b = e.target.closest('[data-eq]');
    if (!b) return;
    const x = examQs().find(r => r.id === b.dataset.eq);
    if (x && await eqSheet(x)) route();
  });
}
async function eqTemplate() {
  downloadBlob(await writeXlsx([
    ['NEUROANATOMIA (PROF.SSA ROSSI) — DOMANDE D’ESAME'],
    [],
    EQ_HEAD,
    ['27/04/2026', '2026', 'Giulia', 'archicorteccia', 'Formazione dell’ippocampo', 'Sistema limbico e rinencefalo', ''],
    ['27/04/2026', '2026', 'Giulia', 'via gustativa', 'Via gustativa', 'Sensi speciali', ''],
    ['19/03/2026', '2026', 'Marco', 'archipallio e giro dentato', 'Formazione dell’ippocampo', 'Sistema limbico e rinencefalo', 'Corno d’Ammone, giro dentato, subicolo…']
  ], 'Database Singole Domande'), 'Modello domande d’esame.xlsx');
  toast('Modello scaricato: una riga per ogni domanda uscita, come i file di Gemini');
}
async function eqCopyPrompt() {
  try { await navigator.clipboard.writeText(GEMINI_PROMPT); toast('Prompt copiato: incollalo in Gemini con i messaggi di Telegram, e sostituisci materia e docente'); }
  catch { await modal({ title: 'Prompt per Gemini', text: GEMINI_PROMPT, confirm: 'Chiudi' }); }
}

// Scheda di una domanda: si vede e si modifica nello stesso foglio
function eqSheet(x, preset = {}) {
  return new Promise(resolve => {
    const isNew = !x;
    const r = x || { id: uid(), kind: 'examq', notebookId: preset.notebookId || '', q: '', a: '', secIds: preset.secIds || [], occ: [{ prof: '', year: String(new Date().getFullYear()), date: '', src: '', text: '' }], tags: [], created: Date.now() };
    const nbs = state.notebooks.filter(n => !n.kind);
    const secsOfNb = id => liveSecs().filter(s => s.notebookId === id).sort((a, b) => a.title.localeCompare(b.title, 'it'));
    const catsAll = [...new Set(examQs().map(y => y.cat).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'it'));
    let occ = (r.occ || []).map(o => ({ ...o }));
    let secIds = eqLiveSecs(r).map(s => s.id);
    const vars = eqVariants(r);
    const sh = openSheet(`
      <h2>${isNew ? 'Nuova domanda d’esame' : 'Domanda d’esame'}</h2>
      <label class="field"><span>Argomento o domanda</span><textarea class="input" id="eqQt" rows="2">${esc(r.q)}</textarea></label>
      ${vars.length ? `<div class="field"><span class="lbl">Come l’hanno raccontata (${vars.length})</span><p class="eq-varlist">${vars.map(v => `<span class="tag">${esc(v)}</span>`).join(' ')}</p></div>` : ''}
      <label class="field"><span>Risposta o traccia, facoltativa</span><textarea class="input" id="eqAt" rows="4" placeholder="Anche in elenco: i punti da toccare">${esc(r.a || '')}</textarea></label>
      <div class="grid2">
        <label class="field"><span>Materia (notebook)</span><select class="input" id="eqNbS"><option value="">${r.subject ? esc(r.subject) : 'Nessuno'}</option>${nbs.map(n => `<option value="${n.id}" ${n.id === r.notebookId ? 'selected' : ''}>${esc(n.name)}</option>`).join('')}</select></label>
        <label class="field"><span>Macro-categoria (parte del programma)</span><input class="input" id="eqCatI" value="${esc(r.cat || '')}" list="eqCatList" placeholder="Es. Tronco encefalico e nervi cranici"><datalist id="eqCatList">${catsAll.map(c => `<option value="${esc(c)}">`).join('')}</datalist></label>
      </div>
      <div class="grid2">
        <label class="field"><span>Tag</span><input class="input" id="eqTags" value="${esc((r.tags || []).join(', '))}" placeholder="Es. orale, scritto"></label>
        <label class="field"><span>Difficoltà (per il piano di studio)</span><select class="input" id="eqDiff">
          <option value="">Automatica (densità + andamento reale)</option>
          ${[1, 2, 3].map(d => `<option value="${d}" ${+r.diff === d ? 'selected' : ''}>${EQ_DIFF[d][0].toUpperCase() + EQ_DIFF[d].slice(1)}</option>`).join('')}
        </select></label>
      </div>
      <div class="field sec-combo" id="eqSecBox"><span class="lbl">Sezioni collegate</span><div class="tags" id="eqSecs"></div>
        <input type="search" class="input" id="eqSecQ" placeholder="＋ Collega una sezione: cerca per titolo o cartella…" aria-label="Cerca una sezione da collegare" autocomplete="off">
        <ul class="list pick-list sp-link-res sec-combo-res" id="eqSecRes" hidden></ul>
        <div class="eq-sugg" id="eqSugg" hidden></div></div>
      <label class="check"><input type="checkbox" id="eqRestudy" ${r.restudy ? 'checked' : ''}><span>↺ Segna come <b>Da ristudiare da capo</b> (priorità massima e riparte da zero nel piano di preparazione)</span></label>
      <details class="eq-occ-box" ${isNew ? 'open' : ''}><summary>Quando è uscita (${occ.filter(o => o.date || o.year || o.src).length || 0})</summary><div id="eqOcc"></div><button class="btn sm ghost" type="button" data-eqx="occ">+ È uscita un’altra volta</button></details>
      ${!isNew && (r.stats?.ok || r.stats?.ko) ? `<p class="hint">Nell’allenamento: la sapevi ${r.stats.ok || 0} volte, non la sapevi ${r.stats.ko || 0}.</p>` : ''}
      <div class="modal-actions">
        ${isNew ? '' : '<button class="btn ghost danger" type="button" data-eqx="del">Elimina</button>'}
        ${isNew ? '' : '<button class="btn" type="button" data-eqx="split" title="Separa questa voce in 2 o più argomenti distinti e rivaluta tutte le domande del database">✂️ Separa</button>'}
        ${!isNew && eqHasLinkedSec(r) ? `<button class="btn" type="button" data-eqx="open" title="Apri la pagina collegata in Cloze">📖 Apri l’argomento</button>` : ''}
        ${isNew ? '' : `<button class="btn" type="button" data-eqx="outline" title="La frase d’apertura e i punti nell’ordine in cui dirli">${outlineOf(r) ? 'Scaletta ✓' : 'Scaletta per l’orale'}</button>`}
        <button class="btn ghost" type="button" data-eqx="no">Annulla</button>
        <button class="btn primary" type="button" data-eqx="ok">Salva</button>
      </div>`, { label: 'Domanda d’esame', onClose: v => resolve(!!v) });
    const eqSecQ = $('#eqSecQ', sh.el);
    const eqSecRes = $('#eqSecRes', sh.el);
    const eqSecBox = $('#eqSecBox', sh.el);
    const drawSecRes = () => {
      const nbId = $('#eqNbS', sh.el).value;
      const pool = nbId
        ? secsOfNb(nbId)
        : liveSecs().filter(s => nbById(s.notebookId) && !nbById(s.notebookId).kind).sort((a, b) => a.title.localeCompare(b.title, 'it'));
      const subOf = s => (nbId ? groupPathText(s) : [nbById(s.notebookId)?.name, groupPathText(s)].filter(Boolean).join(' › '));
      const q = eqSecQ.value;
      const hits = pool.filter(s => !secIds.includes(s.id) && matchTokens(`${s.title} ${subOf(s)}`, q)).slice(0, 40);
      eqSecRes.innerHTML = hits.map(s => `<li><button type="button" class="row" data-eqadd="${s.id}"><span class="row-main"><span class="row-title">${esc(s.title)}</span>${subOf(s) ? `<span class="row-sub">${esc(subOf(s))}</span>` : ''}</span></button></li>`).join('')
        || `<li class="hint">${pool.length ? 'Nessuna sezione trovata.' : 'Nessuna sezione disponibile.'}</li>`;
    };
    // v4.88: sezioni suggerite dal testo della domanda (titoli, paragrafi, tag e contenuto degli appunti)
    let suggT = 0;
    const drawSugg = () => {
      const box = $('#eqSugg', sh.el);
      if (!box) return;
      const q = $('#eqQt', sh.el).value.trim();
      if (q.length < 4) { box.hidden = true; return; }
      const probe = { ...r, q, a: $('#eqAt', sh.el).value, notebookId: $('#eqNbS', sh.el).value, secIds: [] };
      const res = eqScanSections([probe], { allNbs: true, onlyEmpty: false, includeBody: true, max: 6 })[0];
      const hits = (res ? res.hits : []).filter(h => !secIds.includes(h.sec.id)).slice(0, 4);
      box.hidden = !hits.length;
      box.innerHTML = hits.length ? `<span class="lbl">Suggerite (tocca per collegare):</span> ${hits.map(h => `<button type="button" class="tag eq-sugg-t" data-eqadd="${h.sec.id}" title="${esc([h.nbName, h.path].filter(Boolean).join(' › '))} · trovata dal ${esc(h.why)}">＋ ${esc(h.sec.title)}</button>`).join(' ')}` : '';
    };
    const suggSoon = () => { clearTimeout(suggT); suggT = setTimeout(drawSugg, 350); };
    const drawSecs = () => {
      const nbId = $('#eqNbS', sh.el).value;
      suggSoon();
      $('#eqSecs', sh.el).innerHTML = secIds.map(id => eqResolveLiveSec(id)).filter(Boolean).map(s => `<span class="tag">${esc(s.title)} <button type="button" class="tag-x" data-eqsec="${s.id}" aria-label="Scollega ${esc(s.title)}">×</button></span>`).join('') || '<span class="hint">Nessuna</span>';
      eqSecQ.placeholder = nbId ? '＋ Collega una sezione: cerca per titolo o cartella…' : '＋ Cerca una sezione in tutte le materie…';
      if (!eqSecRes.hidden) drawSecRes();
    };
    const drawOcc = () => {
      $('#eqOcc', sh.el).innerHTML = occ.map((o, i) => `<div class="eq-occ" data-oi="${i}">
        <input class="input" data-of="date" value="${esc(eqDateIt(o.date || ''))}" placeholder="Data (GG/MM/AAAA)" aria-label="Data dell’appello">
        <input class="input" data-of="src" value="${esc(o.src || '')}" placeholder="Studente o fonte" aria-label="Studente o fonte">
        <input class="input" data-of="text" value="${esc(o.text || '')}" placeholder="Com’è stata chiesta" aria-label="Testo originale">
        <input class="input" data-of="prof" value="${esc(o.prof || '')}" placeholder="Docente" aria-label="Docente">
        <button class="btn sm ghost" type="button" data-odel="${i}" aria-label="Togli">✕</button></div>`).join('') || '<p class="hint">Aggiungi almeno una volta in cui è uscita.</p>';
    };
    const readOcc = () => $$('.eq-occ', sh.el).forEach(row => {
      const o = occ[+row.dataset.oi];
      $$('[data-of]', row).forEach(i => { o[i.dataset.of] = i.value.trim(); });
      o.date = eqDate(o.date);
      if (/^\d{4}-/.test(o.date)) o.year = o.date.slice(0, 4);
    });
    drawSecs(); drawOcc();
    $('#eqNbS', sh.el).addEventListener('change', drawSecs);
    $('#eqQt', sh.el).addEventListener('input', suggSoon);
    $('#eqAt', sh.el).addEventListener('input', suggSoon);
    eqSecQ.addEventListener('focus', () => { drawSecRes(); eqSecRes.hidden = false; });
    eqSecQ.addEventListener('input', () => { drawSecRes(); eqSecRes.hidden = false; });
    sh.el.addEventListener('click', async e => {
      if (!e.target.closest('#eqSecBox')) eqSecRes.hidden = true;
      const add = e.target.closest('[data-eqadd]');
      if (add) {
        const sid = add.dataset.eqadd;
        if (sid && !secIds.includes(sid)) secIds.push(sid);
        if (add.classList.contains('eq-sugg-t')) { eqSecRes.hidden = true; drawSecs(); return; }
        eqSecQ.value = '';
        drawSecs();
        drawSecRes();
        eqSecQ.focus();
        return;
      }
      const sx = e.target.closest('[data-eqsec]');
      if (sx) { secIds = secIds.filter(id => id !== sx.dataset.eqsec); drawSecs(); return; }
      const od = e.target.closest('[data-odel]');
      if (od) { readOcc(); occ.splice(+od.dataset.odel, 1); drawOcc(); return; }
      const b = e.target.closest('[data-eqx]');
      if (!b) return;
      const k = b.dataset.eqx;
      if (k === 'no') sh.close(false);
      if (k === 'outline') { sh.close(false); await outlineSheet(r); route(); return; }
      if (k === 'split') { sh.close(false); if (await eqSplitSheet(r)) route(); return; }
      if (k === 'open') { const ids = secIds.map(id => eqResolveLiveSec(id)?.id).filter(Boolean); sh.close(false); setTimeout(() => eqOpenSecs(ids), 60); return; }
      if (k === 'occ') { readOcc(); occ.push({ prof: occ[occ.length - 1]?.prof || '', year: String(new Date().getFullYear()), date: '', src: '', text: '' }); drawOcc(); }
      if (k === 'del') {
        if (!(await modal({ title: 'Eliminare la domanda?', text: 'Sparisce dalla banca su tutti i tuoi dispositivi.', confirm: 'Elimina', danger: true }))) return;
        await removeRecords([{ store: 'links', rec: r }]);
        sh.close(true);
      }
      if (k === 'ok') {
        readOcc();
        const q = $('#eqQt', sh.el).value.trim();
        if (!q) { toast('Scrivi la domanda'); $('#eqQt', sh.el).focus(); return; }
        const keep = occ.filter(o => o.prof || o.year || o.date || o.src || o.text);
        Object.assign(r, { q, a: $('#eqAt', sh.el).value.trim(), notebookId: $('#eqNbS', sh.el).value || (r.subject ? '' : ''), cat: $('#eqCatI', sh.el).value.trim(), secIds, tags: parseTags($('#eqTags', sh.el).value), occ: keep.length ? keep : [{}] });
        const dv = +$('#eqDiff', sh.el).value;
        const prevDiff = +r.diff || 0;
        if (dv >= 1 && dv <= 3) r.diff = dv; else delete r.diff;
        if ((+r.diff || 0) !== prevDiff) delete r.diffDismissSig;
        const wantRestudy = !!$('#eqRestudy', sh.el)?.checked;
        if (wantRestudy && !r.restudy) {
          r.restudy = Date.now();
          const pk = eqSubjKey(r);
          const pr = eqPrepOf(pk);
          if (pr && pr.plan && (pr.plan.log?.[r.id] || pr.plan.away?.[r.id])) {
            if (pr.plan.log) delete pr.plan.log[r.id];
            if (pr.plan.away) delete pr.plan.away[r.id];
            await saveLink(pr);
          }
        } else if (!wantRestudy && r.restudy) {
          delete r.restudy;
        }
        await saveLink(r);
        toast(isNew ? 'Domanda aggiunta' : 'Domanda salvata');
        sh.close(true);
      }
    });
    setTimeout(() => (isNew ? $('#eqQt', sh.el) : null)?.focus(), 40);
  });
}


/* =====================================================================
   v5.37: Separazione domande d’esame + rivalutazione del database reale
   Permette di dividere un argomento accorpato (es. “Nuclei dei nervi
   oculomotori e via ottica”) in 2+ argomenti distinti, riassegnando ogni
   singola domanda reale (occ) e ogni sezione collegata. Quando ci sono
   dubbi (formulazione ambigua, generica o che nomina più argomenti),
   chiede esplicitamente all’utente cosa fare prima di applicare.
   ===================================================================== */
const EQ_SPLIT_PHRASES_KEEP = /^(?:anatomia|fisiologia|istologia|struttura|funzion[ei]|rapporti|decorso|origine|vascolarizzazione|innervazione|drenaggio|diagnosi|terapia|clinica|eziologia|patogenesi|classificazione|complicanze|sintomi|segni|generalita|cenni|basi|meccanismo|meccanismi)$/i;

function eqCapFirst(s) {
  const t = String(s || '').trim().replace(/^[,;:/–—\-+]+|[,;:/–—\-+]+$/g, '').trim();
  if (!t) return '';
  return t.charAt(0).toUpperCase() + t.slice(1);
}

// Propone una divisione automatica se il titolo sembra accorpare 2+ argomenti distinti
function eqSuggestSplitTitles(title) {
  const raw = String(title || '').trim();
  if (!raw || raw.length < 8) return [];
  const cleanPart = p => eqCapFirst(p.replace(/\s+/g, ' ').trim());
  const validParts = arr => {
    const out = [];
    const seen = new Set();
    for (const p of arr) {
      const c = cleanPart(p);
      const nf = foldAccents(c).replace(/[^a-z0-9]+/g, ' ').trim();
      if (nf.length < 4 || EQ_SPLIT_PHRASES_KEEP.test(nf) || seen.has(nf)) continue;
      seen.add(nf);
      out.push(c);
    }
    return out;
  };
  // 1) Separatori espliciti forti: / ; + | —
  for (const sep of [/\s*[;/|+]\s*/, /\s+[–—]\s+/]) {
    if (sep.test(raw)) {
      const ps = validParts(raw.split(sep));
      if (ps.length >= 2) return ps.slice(0, 5);
    }
  }
  // 2) Virgole seguite da "e"/"ed" (es. "A, B e C") o singola " e " / " ed " tra due sintagmi corposi
  // Evita di spezzare dentro parentesi tonde
  const splitOutsideParens = (str, re) => {
    const out = [];
    let depth = 0, cur = '';
    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      if (ch === '(') depth++;
      else if (ch === ')' && depth > 0) depth--;
      if (depth === 0) {
        const rest = str.slice(i);
        const m = rest.match(re);
        if (m && m.index === 0) {
          out.push(cur);
          cur = '';
          i += m[0].length - 1;
          continue;
        }
      }
      cur += ch;
    }
    out.push(cur);
    return out;
  };
  const byCommaAnd = splitOutsideParens(raw, /^(?:\s*,\s*(?:ed?\s+)?|\s+ed?\s+)/i);
  if (byCommaAnd.length >= 2) {
    const ps = validParts(byCommaAnd);
    // Verifica che non sia una coppia tipo "Anatomia e funzione del..." (primo pezzo generico) o singola parola troppo corta
    if (ps.length >= 2 && ps.every(p => p.length >= 5) && !ps.some(p => EQ_SPLIT_PHRASES_KEEP.test(foldAccents(p).trim()))) {
      // Controlla che almeno un pezzo abbia 2+ parole oppure entrambi abbiano lunghezza >= 6 (es. "Talamo e ipotalamo", "Nuclei oculomotori e via ottica")
      if (ps.some(p => p.split(/\s+/).length >= 2) || ps.every(p => p.length >= 6)) {
        return ps.slice(0, 5);
      }
    }
  }
  return [];
}

function eqLooksCompound(x) {
  if (!x || !x.q) return false;
  return eqSuggestSplitTitles(x.q).length >= 2;
}

// Ricava parole/radici distintive per ciascun target di separazione (titolo + eventuali sezioni corrispondenti)
function eqTargetProfiles(targets, baseX) {
  const nbId = baseX?.notebookId || '';
  const norm = t => foldAccents(String(t || '')).replace(/[^a-z0-9]+/g, ' ').trim();
  const baseStems = targets.map(t => eqStems(t));
  // Parole condivise da tutti i target pesano meno (es. "nervi", "via") rispetto a quelle distintive ("ottica", "oculomotori")
  const freq = new Map();
  baseStems.forEach(arr => arr.forEach(st => freq.set(st, (freq.get(st) || 0) + 1)));

  const linkedSecs = eqLiveSecs(baseX);
  const poolSecs = nbId ? secsOf(nbId) : liveSecs();

  return targets.map((title, idx) => {
    const nt = norm(title);
    const ownStems = baseStems[idx];
    const uniqueStems = ownStems.filter(st => (freq.get(st) || 0) === 1);
    // Sezioni correlate al singolo target (tra quelle già collegate o nel notebook)
    const secStems = new Set();
    const matchedSecs = [];
    const checkSec = s => {
      const snt = norm(s.title);
      const sst = eqStems(s.title);
      const uHit = uniqueStems.filter(st => sst.includes(st)).length;
      const oHit = ownStems.filter(st => sst.includes(st)).length;
      const direct = (nt.length >= 4 && snt.includes(nt)) || (snt.length >= 4 && nt.includes(snt));
      if (direct || (uniqueStems.length && uHit >= Math.ceil(uniqueStems.length * 0.5)) || (!uniqueStems.length && oHit >= Math.max(1, Math.ceil(ownStems.length * 0.6)))) {
        matchedSecs.push(s);
        // Aggiungi titoli interni (H2/H3) come vocabolario ausiliario per riconoscere le domande Telegram (es. chiasma → via ottica)
        const heads = [...String(s.md || '').matchAll(/^#{1,4}\s+(.+)$/gm)].map(m => stripMarks(stripCloze(m[1])));
        eqStems(`${s.title} ${heads.join(' ')}`).forEach(st => secStems.add(st));
      }
    };
    linkedSecs.forEach(checkSec);
    if (!matchedSecs.length) poolSecs.forEach(checkSec);
    return {
      idx, title, normTitle: nt, ownStems, uniqueStems, secStems,
      matchedSecIds: new Set(matchedSecs.map(s => s.id))
    };
  });
}

// Classifica una singola domanda reale del database rispetto ai target; segnala SEMPRE 'doubt' quando c’è ambiguità o doppio argomento!
function eqClassifyOccForSplit(o, profiles) {
  const txt = String(o?.text || '').trim();
  if (!txt) {
    return { status: 'doubt', doubtKind: 'empty', assigned: [], suggested: [], scores: profiles.map(() => 0), why: 'nessun testo originale salvato' };
  }
  const norm = t => foldAccents(String(t || '')).replace(/[^a-z0-9]+/g, ' ').trim();
  const qNorm = ` ${norm(txt)} `;
  const qStems = new Set(eqStems(txt));
  const scores = profiles.map(p => {
    let sc = 0;
    if (p.normTitle.length >= 4 && qNorm.includes(` ${p.normTitle} `)) sc += 4.0;
    const uHits = p.uniqueStems.filter(st => qStems.has(st)).length;
    const oHits = p.ownStems.filter(st => qStems.has(st)).length;
    const sharedHits = Math.max(0, oHits - uHits);
    if (uHits) sc += uHits * 2.2 + (p.uniqueStems.length ? (uHits / p.uniqueStems.length) * 1.2 : 0);
    if (sharedHits) sc += sharedHits * 0.45;
    // Bonus dalle parole dei titoli/paragrafi delle sezioni del target (es. "chiasma" -> Via ottica)
    let secHits = 0;
    qStems.forEach(st => {
      if (p.secStems.has(st) && !profiles.some(op => op !== p && op.secStems.has(st))) secHits++;
    });
    if (secHits) sc += Math.min(2.4, secHits * 0.9);
    return +sc.toFixed(2);
  });

  const ranked = scores.map((s, i) => ({ s, i })).sort((a, b) => b.s - a.s);
  const top = ranked[0], sec = ranked[1] || { s: 0, i: -1 };
  const strong = ranked.filter(r => r.s >= 1.8);

  if (top.s < 0.85) {
    return { status: 'doubt', doubtKind: 'ambiguous', assigned: [], suggested: [], scores, why: 'nessuna parola chiave chiara per scegliere' };
  }
  // Nomina chiaramente due o più argomenti insieme (es. "via ottica e riflesso oculomotore")
  if (strong.length >= 2 && sec.s >= top.s * 0.48) {
    return {
      status: 'doubt',
      doubtKind: 'both',
      assigned: [],
      suggested: strong.map(r => r.i),
      scores,
      why: `sembra citare più argomenti (${strong.map(r => profiles[r.i].title).join(' + ')})`
    };
  }
  // Punteggio vicino tra i primi due → dubbio!
  if (sec.s > 0 && top.s < sec.s * 1.55) {
    return {
      status: 'doubt',
      doubtKind: 'ambiguous',
      assigned: [],
      suggested: [top.i, sec.i],
      scores,
      why: 'corrispondenza incerta tra più argomenti'
    };
  }
  return { status: 'auto', doubtKind: '', assigned: [top.i], suggested: [top.i], scores, why: `corrispondenza netta con “${profiles[top.i].title}”` };
}

// Rivalutazione opzionale tramite AI (istruita esplicitamente a segnalare “doubt” in caso di dubbio)
async function eqClassifyOccsWithAI(origTitle, targets, occs) {
  const listTxt = occs.map((o, i) => `${i}: "${String(o.text || '(nessun testo)').replace(/"/g, "'")}"${o.date ? ` [${o.date}]` : ''}`).join('\n');
  const tgtTxt = targets.map((t, i) => `${i}: ${t}`).join('\n');
  const system = `Stai aiutando uno studente di medicina a separare un argomento d’esame accorpato in argomenti distinti, riassegnando le singole domande originali raccolte da Telegram.
REGOLA FONDAMENTALE: se una domanda è ambigua, troppo generica, senza testo, oppure hai qualsiasi dubbio su come dividerla/considerarla, segnala SEMPRE "doubt": true (e indica in "why" il motivo del dubbio) così lo studente decide di persona.
Se invece la domanda cita chiaramente entrambi/più argomenti insieme, metti tutti gli indici in "targets" E imposta "doubt": true con "kind": "both" così lo studente conferma se duplicarla su entrambi o assegnarla a uno solo.
Rispondi SOLO con JSON valido:
{"items": [{"i": 0, "targets": [0], "doubt": false, "kind": "", "why": "motivo breve"}]}`;
  const text = `Argomento originale accorpato: ${origTitle}\n\nNuovi argomenti separati:\n${tgtTxt}\n\nDomande originali dal database:\n${listTxt}`;
  const res = await AI.generate({ system, text, json: true, maxTokens: 6000 });
  const raw = String(res.text || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');
  const obj = JSON.parse(raw);
  const arr = Array.isArray(obj?.items) ? obj.items : [];
  const out = new Map();
  arr.forEach(it => {
    const i = +it.i;
    if (!Number.isInteger(i) || i < 0 || i >= occs.length) return;
    const tgts = (Array.isArray(it.targets) ? it.targets : []).map(Number).filter(n => Number.isInteger(n) && n >= 0 && n < targets.length);
    const doubt = !!it.doubt || !tgts.length || tgts.length > 1;
    out.set(i, {
      status: doubt ? 'doubt' : 'auto',
      doubtKind: doubt ? (tgts.length > 1 || it.kind === 'both' ? 'both' : 'ambiguous') : '',
      assigned: doubt ? [] : tgts,
      suggested: tgts,
      why: String(it.why || (doubt ? 'dubbio segnalato dall’AI' : 'assegnata dall’AI')).slice(0, 120)
    });
  });
  return out;
}

// Applica la separazione di x nei nuovi argomenti, rivalutando banca, sezioni e piano esame (con Undo completo!)
async function eqApplySplit(x, targets, occChoices, secChoicesByTarget) {
  const now = Date.now();
  const subjK = eqSubjKey(x);
  const bankKey = r => eqKey(r.q, r.notebookId || `subj:${foldAccents(r.subject || '')}`);
  const oKey = o => `${o.date || ''}|${foldAccents(o.src || '')}|${foldAccents(o.text || '')}`;
  const origOccs = (x.occ || []).filter(o => o && (o.prof || o.year || o.date || o.src || o.text));

  // Snapshot completo per Annulla
  const snapOrig = JSON.parse(JSON.stringify(x));
  const existingTargetsSnap = [];
  const createdIds = [];
  const toPut = [];

  // Raggruppa occ per target
  const occBuckets = targets.map(() => []);
  occChoices.forEach((choice, oi) => {
    const o = origOccs[oi];
    if (!o || !choice || !Array.isArray(choice.assigned) || !choice.assigned.length) return;
    choice.assigned.forEach(ti => {
      if (ti >= 0 && ti < occBuckets.length) occBuckets[ti].push({ ...o });
    });
  });

  // Trova eventuali record già esistenti nella stessa materia con lo stesso titolo di un target
  const otherBank = new Map(examQs().filter(r => r.id !== x.id).map(r => [bankKey(r), r]));

  let reusedOrig = false;
  const resultIds = [];
  const mergedCount = { existing: 0, created: 0 };

  for (let ti = 0; ti < targets.length; ti++) {
    const title = targets[ti].trim();
    if (!title) continue;
    const key = eqKey(title, x.notebookId || `subj:${foldAccents(x.subject || '')}`);
    const bucket = occBuckets[ti];
    const secsForT = [...new Set((secChoicesByTarget[ti] || []).map(id => eqResolveLiveSec(id)?.id).filter(Boolean))];
    const existing = otherBank.get(key);
    if (existing) {
      existingTargetsSnap.push({ rec: existing, snap: JSON.parse(JSON.stringify(existing)) });
      const oldOcc = (existing.occ || []).filter(v => v && (v.prof || v.year || v.date || v.src || v.text));
      const mergedOcc = [...oldOcc];
      for (const o of bucket) {
        if (!((o.date || o.src) && mergedOcc.some(v => oKey(v) === oKey(o)))) mergedOcc.push(o);
      }
      existing.occ = mergedOcc.length ? mergedOcc : [{}];
      existing.secIds = [...new Set([...eqLiveSecs(existing).map(s => s.id), ...secsForT])];
      if (!existing.cat && x.cat) existing.cat = x.cat;
      existing.updated = now;
      if (!toPut.includes(existing)) toPut.push(existing);
      resultIds.push(existing.id);
      mergedCount.existing++;
    } else if (!reusedOrig) {
      reusedOrig = true;
      x.q = title;
      x.occ = bucket.length ? bucket : [{}];
      x.secIds = secsForT;
      delete x.diffDismissSig;
      x.updated = now;
      toPut.push(x);
      resultIds.push(x.id);
    } else {
      const nr = {
        id: uid(),
        kind: 'examq',
        notebookId: x.notebookId || '',
        subject: x.subject || '',
        q: title,
        a: '',
        cat: x.cat || '',
        secIds: secsForT,
        occ: bucket.length ? bucket : [{}],
        tags: [...(x.tags || [])],
        created: now + ti,
        updated: now
      };
      if (x.restudy) nr.restudy = now;
      state.links.push(nr);
      toPut.push(nr);
      createdIds.push(nr.id);
      resultIds.push(nr.id);
      mergedCount.created++;
    }
  }

  let removedOrig = false;
  if (!reusedOrig) {
    // Tutti i target si sono uniti a record già esistenti: rimuovo la vecchia voce accorpata
    removedOrig = true;
    await removeRecords([{ store: 'links', rec: x }]);
  }
  if (toPut.length) {
    await DB.bulkPut('links', toPut);
    scheduleSync();
  }

  // Se c’è un piano di preparazione per questa materia e l’originale è stato rimosso, pulisci i riferimenti orfani
  const prep = eqPrepOf(subjK);
  const prepSnap = prep && prep.plan ? JSON.parse(JSON.stringify(prep.plan)) : null;
  if (removedOrig && prep && prep.plan) {
    if (prep.plan.log) delete prep.plan.log[x.id];
    if (prep.plan.pins) delete prep.plan.pins[x.id];
    if (prep.plan.away) delete prep.plan.away[x.id];
    await saveLink(prep);
  }

  return {
    count: resultIds.length,
    mergedExisting: mergedCount.existing,
    undo: async () => {
      const uNow = Date.now();
      // Rimuovi i nuovi record creati
      const toRemove = createdIds.map(id => state.links.find(l => l.id === id)).filter(Boolean);
      if (toRemove.length) await removeRecords(toRemove.map(rec => ({ store: 'links', rec })));
      // Ripristina i record esistenti eventualmente modificati
      const uPut = [];
      for (const { rec, snap } of existingTargetsSnap) {
        Object.keys(rec).forEach(k => delete rec[k]);
        Object.assign(rec, snap, { updated: uNow });
        uPut.push(rec);
      }
      // Ripristina x originale
      if (removedOrig) {
        const restored = { ...snapOrig, updated: uNow };
        state.links.push(restored);
        uPut.push(restored);
      } else {
        Object.keys(x).forEach(k => delete x[k]);
        Object.assign(x, snapOrig, { updated: uNow });
        uPut.push(x);
      }
      if (prep && prepSnap !== null) {
        prep.plan = prepSnap;
        prep.updated = uNow;
        uPut.push(prep);
      }
      if (uPut.length) {
        await DB.bulkPut('links', uPut);
        scheduleSync();
      }
    }
  };
}

// Wizard a 2 passi: 1) Titoli dei nuovi argomenti  2) Rivalutazione database domande reali (chiede SEMPRE sui dubbi!) + sezioni
function eqSplitSheet(x) {
  return new Promise(resolve => {
    if (!x) { resolve(false); return; }
    const origOccs = (x.occ || []).filter(o => o && (o.prof || o.year || o.date || o.src || o.text));
    const suggested = eqSuggestSplitTitles(x.q);
    let titles = suggested.length >= 2 ? [...suggested] : [x.q, ''];
    let step = 1;
    let choices = [];     // per ogni occ: { status: 'auto'|'doubt'|'user', doubtKind, assigned: number[], suggested: number[], why }
    let secPicks = [];    // per ogni target: Set(secId)
    let secPool = [];     // sezioni candidate da mostrare (live secs di x + suggerite)
    let onlyDoubts = false;
    const bankKey = r => eqKey(r.q, r.notebookId || `subj:${foldAccents(r.subject || '')}`);
    const otherBank = new Map(examQs().filter(r => r.id !== x.id).map(r => [bankKey(r), r]));

    const sh = openSheet('<div id="eqSpRoot"></div>', { label: 'Separa domanda d’esame', onClose: v => resolve(!!v) });
    const root = $('#eqSpRoot', sh.el);

    const buildStep2Data = () => {
      const profiles = eqTargetProfiles(titles, x);
      choices = origOccs.map(o => eqClassifyOccForSplit(o, profiles));
      // Sezioni: rivaluta sia quelle già collegate a x, sia i suggerimenti dai notebook
      const baseSecs = eqLiveSecs(x);
      const poolMap = new Map(baseSecs.map(s => [s.id, s]));
      secPicks = titles.map((t, ti) => {
        const set = new Set();
        const prof = profiles[ti];
        prof.matchedSecIds.forEach(id => {
          const s = secById(id);
          if (s && !s.archived) { poolMap.set(s.id, s); set.add(s.id); }
        });
        const scan = eqScanSections([{ ...x, q: t, secIds: [], occ: [] }], { allNbs: true, onlyEmpty: false, includeBody: false, max: 3 })[0];
        if (scan) {
          scan.hits.forEach(h => {
            poolMap.set(h.sec.id, h.sec);
            if (!set.size && h.sc >= 1.5) set.add(h.sec.id);
          });
        }
        return set;
      });
      secPool = [...poolMap.values()];
      onlyDoubts = choices.some(c => c.status === 'doubt');
    };

    const draw = () => {
      if (step === 1) {
        const existingNotes = titles.map(t => {
          const k = t.trim() ? eqKey(t.trim(), x.notebookId || `subj:${foldAccents(x.subject || '')}`) : '';
          return k && otherBank.has(k) ? otherBank.get(k) : null;
        });
        root.innerHTML = `
          <h2>✂️ Separa domanda d’esame</h2>
          <p class="sheet-sub">Origine: <strong>${esc(x.q)}</strong> (${origOccs.length} ${origOccs.length === 1 ? 'domanda reale nel database' : 'domande reali nel database'}).</p>
          <p class="hint">Indica i nuovi argomenti separati. Nel passo successivo l’app rivaluta tutte le domande reali del database e le sezioni collegate — <b>e ti chiede cosa fare su ogni domanda in dubbio</b>.</p>
          <div class="eqsp-inputs">
            ${titles.map((t, i) => `
              <div class="eqsp-trow">
                <span class="eqsp-badge c${i % 4}">${String.fromCharCode(65 + i)}</span>
                <div class="eqsp-tcol">
                  <input class="input" data-spt-in="${i}" value="${esc(t)}" placeholder="Nome argomento ${i + 1} (es. ${i === 0 ? 'Nuclei dei nervi oculomotori' : 'Via ottica'})" autocomplete="off">
                  ${existingNotes[i] ? `<small class="eqsp-merge-hint">🔗 Esiste già in banca (“${esc(existingNotes[i].q)}”): le domande assegnate qui verranno unite a quella voce.</small>` : ''}
                </div>
                ${titles.length > 2 ? `<button type="button" class="btn sm ghost" data-spt-del="${i}" aria-label="Togli argomento">✕</button>` : ''}
              </div>`).join('')}
          </div>
          ${titles.length < 5 ? '<button type="button" class="btn sm ghost" data-spt="add">＋ Aggiungi un altro argomento</button>' : ''}
          <div class="modal-actions">
            <button type="button" class="btn ghost" data-spt="no">Annulla</button>
            <button type="button" class="btn primary" data-spt="next">Avanti: rivaluta database →</button>
          </div>`;
        return;
      }

      // STEP 2: Revisione e risoluzione dubbi sulle occorrenze reali + sezioni
      const doubts = choices.filter(c => c.status === 'doubt').length;
      const counts = titles.map((_, ti) => choices.filter(c => c.assigned.includes(ti)).length);
      const discarded = choices.filter(c => c.status === 'user' && !c.assigned.length).length;
      const orderedIdx = origOccs.map((_, i) => i).sort((a, b) => (choices[b].status === 'doubt') - (choices[a].status === 'doubt'));
      const visIdx = onlyDoubts ? orderedIdx.filter(i => choices[i].status === 'doubt') : orderedIdx;

      root.innerHTML = `
        <h2>✂️ Rivaluta le domande del database</h2>
        <div class="eqsp-sum">
          ${titles.map((t, ti) => `<span class="eqsp-pill c${ti % 4}"><b>${String.fromCharCode(65 + ti)}</b> ${esc(t)} · <b>${counts[ti]}</b></span>`).join('')}
          ${discarded ? `<span class="eqsp-pill is-off">Scartate · <b>${discarded}</b></span>` : ''}
        </div>
        ${doubts ? `
          <div class="eq-warn-banner eqsp-warn" role="status">
            <div class="eq-warn-txt">
              <strong>⚠ Ho dubbi su ${doubts} ${doubts === 1 ? 'domanda reale' : 'domande reali'} — decidi tu cosa fare</strong>
              <span>Per ogni voce evidenziata scegli a quale argomento assegnarla, se metterla in <b>Entrambe</b> o scartarla.</span>
            </div>
            <div class="eq-warn-acts">
              <button type="button" class="btn sm ${onlyDoubts ? 'primary' : ''}" data-spt="tog-doubts">${onlyDoubts ? `Mostra tutte (${origOccs.length})` : `Solo dubbi (${doubts})`}</button>
              ${AI.ready() ? '<button type="button" class="btn sm ghost" data-spt="ai">✨ Chiedi aiuto all’AI</button>' : ''}
            </div>
          </div>` : `
          <div class="eqsp-ok-bar">
            <span>✓ Tutte le ${origOccs.length} domande del database sono state assegnate. Controlla o modifica con un clic.</span>
            ${AI.ready() ? '<button type="button" class="btn sm ghost" data-spt="ai">✨ Rivaluta con AI</button>' : ''}
          </div>`}
        <ul class="eqsp-occs">
          ${visIdx.map(i => {
            const o = origOccs[i];
            const c = choices[i];
            const isD = c.status === 'doubt';
            const allAssigned = c.assigned.length === titles.length && titles.length >= 2;
            const isDisc = c.status === 'user' && !c.assigned.length;
            const meta = [o.date ? `📅 ${eqDateIt(o.date)}` : (o.year ? `📅 ${o.year}` : ''), o.prof ? `👤 ${o.prof}` : '', o.src ? `💬 ${o.src}` : ''].filter(Boolean).join(' · ');
            return `<li class="eqsp-occ${isD ? ' is-doubt' : ''}${isDisc ? ' is-disc' : ''}" data-spoi="${i}">
              <div class="eqsp-occ-txt">
                <p class="eqsp-q">${o.text ? `“${esc(o.text)}”` : '<em>(nessun testo originale)</em>'}</p>
                <p class="eqsp-meta">
                  ${meta ? `<span>${esc(meta)}</span>` : ''}
                  ${isD ? `<span class="eqsp-why-d">⚠ Dubbio: ${esc(c.why)}</span>` : c.status === 'auto' ? `<span class="eqsp-why-a">✓ auto</span>` : '<span class="eqsp-why-u">✓ scelta tua</span>'}
                </p>
              </div>
              <div class="eqsp-occ-btns" role="group" aria-label="Assegna domanda">
                ${titles.map((t, ti) => {
                  const on = !allAssigned && c.assigned.includes(ti);
                  return `<button type="button" class="eqsp-b c${ti % 4}${on ? ' on' : ''}" data-spo-set="${i}:${ti}" title="Assegna a ${esc(t)}">${String.fromCharCode(65 + ti)}</button>`;
                }).join('')}
                <button type="button" class="eqsp-b is-both${allAssigned ? ' on' : ''}" data-spo-both="${i}" title="Metti questa domanda in tutti gli argomenti separati">${titles.length === 2 ? 'Entrambe' : 'Tutte'}</button>
                <button type="button" class="eqsp-b is-drop${isDisc ? ' on' : ''}" data-spo-drop="${i}" title="Non assegnare / scarta">✕</button>
              </div>
            </li>`;
          }).join('') || '<li class="hint">Nessuna domanda reale da riassegnare: verranno creati gli argomenti separati pronti per le nuove domande.</li>'}
        </ul>
        ${secPool.length ? `
          <details class="eqsp-secs-box" ${eqLiveSecs(x).length ? 'open' : ''}>
            <summary>📖 Sezioni collegate ai nuovi argomenti (${secPool.length})</summary>
            <div class="eqsp-secs-grid">
              ${titles.map((t, ti) => `
                <div class="eqsp-sec-col">
                  <div class="eqsp-sec-h"><span class="eqsp-badge sm c${ti % 4}">${String.fromCharCode(65 + ti)}</span> <b>${esc(t)}</b></div>
                  ${secPool.map(s => `<label class="check"><input type="checkbox" data-sp-sec="${ti}:${s.id}" ${secPicks[ti].has(s.id) ? 'checked' : ''}><span>${esc(s.title)}</span></label>`).join('')}
                </div>`).join('')}
            </div>
          </details>` : ''}
        <div class="modal-actions">
          <button type="button" class="btn ghost" data-spt="back">← Titoli</button>
          <button type="button" class="btn ghost" data-spt="no">Annulla</button>
          <button type="button" class="btn primary" data-spt="apply" ${doubts ? 'disabled' : ''} title="${doubts ? 'Risolvi prima i dubbi evidenziati qui sopra' : 'Applica la separazione'}">${doubts ? `Risolvi ${doubts} ${doubts === 1 ? 'dubbio' : 'dubbi'}` : 'Applica separazione'}</button>
        </div>`;
    };

    draw();

    root.addEventListener('input', e => {
      if (e.target.matches('[data-spt-in]')) {
        titles[+e.target.dataset.sptIn] = e.target.value;
      }
    });
    root.addEventListener('change', e => {
      const cb = e.target.closest('[data-sp-sec]');
      if (cb) {
        const [ti, sid] = cb.dataset.spSec.split(':');
        if (cb.checked) secPicks[+ti].add(sid); else secPicks[+ti].delete(sid);
      }
    });
    root.addEventListener('click', async e => {
      const del = e.target.closest('[data-spt-del]');
      if (del) { titles.splice(+del.dataset.sptDel, 1); draw(); return; }

      const setOne = e.target.closest('[data-spo-set]');
      if (setOne) {
        const [oi, ti] = setOne.dataset.spoSet.split(':').map(Number);
        const cur = choices[oi];
        if (!cur) return;
        // Se già assegnata solo a ti, resta su ti; se era in multipli o altro, seleziona ti
        cur.status = 'user';
        cur.assigned = [ti];
        if (onlyDoubts && !choices.some(c => c.status === 'doubt')) onlyDoubts = false;
        draw();
        return;
      }
      const setBoth = e.target.closest('[data-spo-both]');
      if (setBoth) {
        const oi = +setBoth.dataset.spoBoth;
        const cur = choices[oi];
        if (!cur) return;
        cur.status = 'user';
        cur.assigned = titles.map((_, idx) => idx);
        if (onlyDoubts && !choices.some(c => c.status === 'doubt')) onlyDoubts = false;
        draw();
        return;
      }
      const setDrop = e.target.closest('[data-spo-drop]');
      if (setDrop) {
        const oi = +setDrop.dataset.spoDrop;
        const cur = choices[oi];
        if (!cur) return;
        cur.status = 'user';
        cur.assigned = [];
        if (onlyDoubts && !choices.some(c => c.status === 'doubt')) onlyDoubts = false;
        draw();
        return;
      }

      const b = e.target.closest('[data-spt]');
      if (!b) return;
      const k = b.dataset.spt;
      if (k === 'no') { sh.close(false); return; }
      if (k === 'add') { titles.push(''); draw(); root.querySelector(`[data-spt-in="${titles.length - 1}"]`)?.focus(); return; }
      if (k === 'back') { step = 1; draw(); return; }
      if (k === 'tog-doubts') { onlyDoubts = !onlyDoubts; draw(); return; }
      if (k === 'next') {
        const cleaned = titles.map(t => t.trim()).filter(Boolean);
        const uniq = [];
        const seen = new Set();
        cleaned.forEach(t => { const nf = foldAccents(t).toLowerCase(); if (!seen.has(nf)) { seen.add(nf); uniq.push(t); } });
        if (uniq.length < 2) { toast('Scrivi almeno 2 argomenti diversi in cui separare la domanda', 'err'); return; }
        titles = uniq;
        step = 2;
        buildStep2Data();
        draw();
        return;
      }
      if (k === 'ai') {
        if (!AI.ready()) { toast('Configura la chiave AI in Impostazioni'); return; }
        b.disabled = true;
        const lbl = b.textContent;
        b.textContent = '✨ Analizzo…';
        try {
          const aiMap = await eqClassifyOccsWithAI(x.q, titles, origOccs);
          aiMap.forEach((val, idx) => {
            if (choices[idx] && choices[idx].status !== 'user') choices[idx] = val;
          });
          onlyDoubts = choices.some(c => c.status === 'doubt');
          draw();
          const dN = choices.filter(c => c.status === 'doubt').length;
          toast(dN ? `AI completata: restano ${dN} dubbi da confermare tu` : 'AI completata: tutte le domande sono state assegnate');
        } catch (err) {
          toast(err.message || 'Analisi AI non riuscita', 'err');
          if (b.isConnected) { b.disabled = false; b.textContent = lbl; }
        }
        return;
      }
      if (k === 'apply') {
        if (choices.some(c => c.status === 'doubt')) {
          toast('Decidi prima come considerare le domande in dubbio', 'err');
          return;
        }
        b.disabled = true;
        b.textContent = 'Applico…';
        const res = await eqApplySplit(x, titles, choices, secPicks.map(set => [...set]));
        sh.close(true);
        toast(
          `Separata in ${res.count} argomenti${res.mergedExisting ? ` (${res.mergedExisting} unit${res.mergedExisting === 1 ? 'o' : 'i'} a voci già esistenti)` : ''}`,
          '',
          { label: 'Annulla', fn: async () => { await res.undo(); toast('Separazione annullata'); route(); } }
        );
      }
    });
  });
}

// v5.37: prima di importare un file Excel/CSV, rileva argomenti accorpati o quasi-duplicati con la banca e CHIEDE all’utente cosa fare
function eqFindImportDoubts(rows, nbOf, subjOf) {
  const bankBySubj = new Map();
  examQs().forEach(x => {
    const sk = eqSubjKey(x);
    if (!bankBySubj.has(sk)) bankBySubj.set(sk, []);
    bankBySubj.get(sk).push(x);
  });
  const groups = new Map(); // bankKey -> { q, sk, rows: [] }
  rows.forEach((r, idx) => {
    const nb = nbOf(r);
    const sk = nb || `subj:${foldAccents(subjOf(r)).trim()}`;
    const k = eqKey(r.q, sk);
    if (!groups.has(k)) groups.set(k, { key: k, q: r.q, sk, rowIdxs: [] });
    groups.get(k).rowIdxs.push(idx);
  });

  const doubts = [];
  for (const g of groups.values()) {
    const existingList = bankBySubj.get(g.sk) || [];
    const exactExists = existingList.some(x => eqKey(x.q, g.sk) === g.key);
    // 1) Sembra un argomento composto (es. "Nuclei oculomotori e via ottica")
    const parts = eqSuggestSplitTitles(g.q);
    if (parts.length >= 2) {
      doubts.push({ kind: 'compound', key: g.key, q: g.q, count: g.rowIdxs.length, parts, action: 'keep' });
      continue;
    }
    // 2) Non esiste uguale, ma è molto simile a una voce già presente nella stessa materia
    if (!exactExists && existingList.length) {
      const near = existingList.find(x => eqSimilar(x.q, g.q) && foldAccents(x.q) !== foldAccents(g.q));
      if (near) {
        doubts.push({ kind: 'near', key: g.key, q: g.q, count: g.rowIdxs.length, nearQ: near.q, action: 'new' });
      }
    }
  }
  return doubts;
}

function eqImportDoubtsSheet(doubts) {
  return new Promise(resolve => {
    const dec = new Map(doubts.map(d => [d.key, d.kind === 'compound' ? 'split' : 'merge']));
    const sh = openSheet(`
      <h2>⚠ Dubbi prima di importare (${doubts.length})</h2>
      <p class="sheet-sub">Ho trovato alcuni argomenti che sembrano <b>accorpati</b> oppure <b>molto simili</b> a voci che hai già in banca. Dimmi tu come considerarli:</p>
      <ul class="eqsp-occs">
        ${doubts.map(d => d.kind === 'compound' ? `
          <li class="eqsp-occ is-doubt" data-dk="${esc(d.key)}">
            <div class="eqsp-occ-txt">
              <p class="eqsp-q">✂️ <b>${esc(d.q)}</b> <span class="muted-inline">(${d.count} ${d.count === 1 ? 'domanda' : 'domande'})</span></p>
              <p class="eqsp-meta"><span class="eqsp-why-d">Sembra accorpare: ${d.parts.map(esc).join(' + ')}</span></p>
            </div>
            <div class="eqsp-occ-btns">
              <button type="button" class="eqsp-b c0 on" data-dset="${esc(d.key)}:split" title="Apre subito la procedura di separazione dopo l’import">✂️ Separa subito</button>
              <button type="button" class="eqsp-b" data-dset="${esc(d.key)}:keep" title="Importa come argomento unico">Tieni unita</button>
            </div>
          </li>` : `
          <li class="eqsp-occ is-doubt" data-dk="${esc(d.key)}">
            <div class="eqsp-occ-txt">
              <p class="eqsp-q">🔗 <b>${esc(d.q)}</b> <span class="muted-inline">(${d.count} ${d.count === 1 ? 'domanda' : 'domande'})</span></p>
              <p class="eqsp-meta"><span class="eqsp-why-d">Molto simile a voce già presente: “${esc(d.nearQ)}”</span></p>
            </div>
            <div class="eqsp-occ-btns">
              <button type="button" class="eqsp-b c0 on" data-dset="${esc(d.key)}:merge" title="Somma le domande nella voce già presente">Unisci a “${esc(d.nearQ.slice(0, 26))}”</button>
              <button type="button" class="eqsp-b" data-dset="${esc(d.key)}:new" title="Crea una nuova voce separata">Tieni separata</button>
            </div>
          </li>`).join('')}
      </ul>
      <div class="modal-actions">
        <button type="button" class="btn ghost" data-di="no">Annulla import</button>
        <button type="button" class="btn primary" data-di="ok">Procedi con queste scelte</button>
      </div>`, { label: 'Dubbi importazione domande', onClose: v => resolve(v || null) });

    sh.el.addEventListener('click', e => {
      const ds = e.target.closest('[data-dset]');
      if (ds) {
        const idx = ds.dataset.dset.lastIndexOf(':');
        const k = ds.dataset.dset.slice(0, idx), val = ds.dataset.dset.slice(idx + 1);
        dec.set(k, val);
        const li = ds.closest('[data-dk]');
        if (li) $$('[data-dset]', li).forEach(b => b.classList.toggle('on', b === ds));
        return;
      }
      const b = e.target.closest('[data-di]');
      if (!b) return;
      if (b.dataset.di === 'no') { sh.close(null); return; }
      sh.close(dec);
    });
  });
}

/* ---------- Importazione da Excel o CSV (anche i file di Gemini) ---------- */
// la riga dei titoli: quella (tra le prime) che somiglia di più ai titoli attesi
function eqFindHeader(rows) {
  let best = -1, score = 1;
  rows.slice(0, 15).forEach((r, i) => {
    const cells = r.map(c => String(c || '').trim()).filter(Boolean);
    if (cells.length < 2) return;
    const sc = EQ_FIELDS.filter(([, , res]) => cells.some(c => c.length < 60 && res.some(re => re.test(c)))).length;
    if (sc > score) { score = sc; best = i; }
  });
  return best;
}
// “NEUROANATOMIA (PROF.SSA SERRA) — …” → materia e docente
function eqTitleInfo(rows, headAt, fileName) {
  const t = rows.slice(0, Math.max(0, headAt)).map(r => r.find(c => String(c || '').trim())).find(Boolean) || '';
  const m = String(t).match(/^\s*([^(—–\-]+?)\s*\(([^)]*)\)/);
  const nice = s => s.toLowerCase().replace(/(^|[\s'’])(\p{L})/gu, (a, b, c) => b + c.toUpperCase()).replace(/\bProf\.?ssa\b/i, 'Prof.ssa').replace(/\bProf\b\.?/i, 'Prof.');
  if (m) return { subject: nice(m[1].trim()), prof: /prof|dott|doc/i.test(m[2]) ? nice(m[2].trim()) : '' };
  const f = String(fileName || '').replace(/\.[a-z]+$/i, '').split(/[_\s-]+/).filter(x => !/^\d+$/.test(x));
  return { subject: f[0] ? nice(f[0]) : '', prof: f[1] ? `Prof. ${nice(f[1])}` : '' };
}
async function eqImportFlow() {
  const file = await new Promise(res => {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = '.xlsx,.csv,.tsv,.txt,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv';
    inp.addEventListener('change', () => res(inp.files && inp.files[0] ? inp.files[0] : null), { once: true });
    inp.click();
  });
  if (!file) return;
  let sheets;
  try { sheets = await readSheetFile(file); } catch (err) { toast(err.message || 'Non riesco a leggere il file', 'err'); return; }
  sheets = sheets.filter(s => s.rows.length);
  if (!sheets.length) { toast('Il foglio è vuoto'); return; }
  const nbs = state.notebooks.filter(n => !n.kind);
  // il foglio con le singole domande, se c’è (nei file di Gemini è il quarto)
  let si = Math.max(0, sheets.findIndex(s => /database|singol/i.test(s.name)));
  if (!/database|singol/i.test(sheets[si].name)) si = sheets.reduce((b, s, i) => (s.rows.length > sheets[b].rows.length ? i : b), 0);
  const resolveNb = (subject, fallback) => {
    if (!subject) return fallback;
    const f = foldAccents(subject).trim();
    return (nbs.find(n => foldAccents(n.name).trim() === f) || nbs.find(n => { const t = foldAccents(n.name); return t.length > 3 && (t.includes(f) || f.includes(t)); }))?.id || '';
  };
  const sh = openSheet(`
    <h2>Importa le domande</h2>
    <p class="sheet-sub">${esc(file.name)}. Le domande con lo stesso argomento si sommano; reimportando un file aggiornato, quelle già contate (stessa data, studente e testo) non si contano di nuovo.</p>
    ${sheets.length > 1 ? `<label class="field"><span>Foglio</span><select class="input" id="imSheet">${sheets.map((s, i) => `<option value="${i}" ${i === si ? 'selected' : ''}>${esc(s.name)} (${s.rows.length} righe)</option>`).join('')}</select></label>` : ''}
    <p class="hint" id="imHeadInfo"></p>
    <div class="grid2">
      <label class="field"><span>Materia</span><select class="input" id="imNb"></select></label>
      <label class="field"><span>Docente</span><input class="input" id="imProf" placeholder="Es. Prof.ssa Serra"></label>
    </div>
    <label class="field" id="imNewNbBox" hidden><span>Nome della materia (se non è un notebook)</span><input class="input" id="imSubj"></label>
    <details class="eq-mapbox"><summary>Colonne</summary><div class="eq-map" id="imMap"></div></details>
    <label class="check eq-auto"><input type="checkbox" id="imAuto" checked><span>Collega le sezioni del notebook cercando i loro titoli negli argomenti</span></label>
    <div id="imPrev" class="eq-prev"></div>
    <div class="modal-actions">
      <button class="btn ghost" type="button" data-im="no">Annulla</button>
      <button class="btn primary" type="button" data-im="ok">Importa</button>
    </div>`, { label: 'Importa le domande' });
  let headAt = 0;
  const cols = () => {
    const s = sheets[si];
    const w = Math.max(...s.rows.map(r => r.length));
    return Array.from({ length: w }, (_, i) => (headAt >= 0 ? String(s.rows[headAt]?.[i] || '').trim() : '') || `Colonna ${String.fromCharCode(65 + (i % 26))}`);
  };
  const setup = () => {
    const s = sheets[si];
    headAt = eqFindHeader(s.rows);
    const info = eqTitleInfo(s.rows, headAt, file.name);
    $('#imHeadInfo', sh.el).textContent = headAt >= 0 ? `Ho trovato i titoli delle colonne${info.subject ? `; dal titolo: ${info.subject}${info.prof ? `, ${info.prof}` : ''}` : ''}.` : 'Non trovo la riga dei titoli: scegli le colonne qui sotto.';
    const nbGuess = resolveNb(info.subject, '');
    $('#imNb', sh.el).innerHTML = `<option value="">${info.subject ? `Non è un notebook: “${esc(info.subject)}”` : 'Nessuna'}</option>${nbs.map(n => `<option value="${n.id}" ${n.id === nbGuess ? 'selected' : ''}>${esc(n.name)}</option>`).join('')}`;
    $('#imSubj', sh.el).value = info.subject;
    $('#imNewNbBox', sh.el).hidden = !!nbGuess;
    if (!$('#imProf', sh.el).value) $('#imProf', sh.el).value = info.prof;
    const names = cols();
    const used = new Set();
    $('#imMap', sh.el).innerHTML = EQ_FIELDS.map(([k, label, res]) => {
      let pick = -1;
      if (headAt >= 0) for (const re of res) { pick = names.findIndex((n, i) => n.length < 80 && re.test(n) && !used.has(i)); if (pick >= 0) break; }
      if (k === 'q' && pick < 0) pick = 0;
      if (pick >= 0) used.add(pick);
      return `<label class="field"><span>${label}${k === 'q' ? '' : ' <span class="muted-inline">facoltativa</span>'}</span><select class="input" data-map="${k}"><option value="-1">—</option>${names.map((n, i) => `<option value="${i}" ${i === pick ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>`;
    }).join('');
    drawPrev();
  };
  const mapping = () => Object.fromEntries($$('[data-map]', sh.el).map(s => [s.dataset.map, +s.value]));
  const rowsOut = () => {
    const s = sheets[si];
    const m = mapping();
    const body = s.rows.slice(headAt + 1);
    const get = (r, k) => (m[k] >= 0 ? String(r[m[k]] ?? '').trim() : '');
    return body.map(r => {
      const date = eqDate(get(r, 'date'));
      const orig = get(r, 'orig');
      return { q: get(r, 'q') || orig, orig, cat: get(r, 'cat'), a: get(r, 'a'), subject: get(r, 'subject'), topic: get(r, 'topic'), prof: get(r, 'prof'), year: (get(r, 'year').replace(/\.0+$/, '') || (/^\d{4}-/.test(date) ? date.slice(0, 4) : '')), date, src: get(r, 'src'), tags: parseTags(get(r, 'tags')) };
    }).filter(x => x.q && !/^(rank|totale|data appello)$/i.test(x.q));
  };
  const nbOf = r => resolveNb(r.subject, $('#imNb', sh.el).value);
  const subjOf = r => (nbOf(r) ? '' : r.subject || $('#imSubj', sh.el).value.trim());
  const linkSecs = (row, nbId) => {
    const out = new Set();
    if (row.topic) row.topic.split(/[;|]/).map(t => t.trim()).filter(Boolean).forEach(t => { const s = guessSection(t, nbId || null); if (s) out.add(s.id); });
    if ($('#imAuto', sh.el).checked && nbId) {
      const fq = ` ${foldAccents(`${row.q} ${row.orig}`).replace(/[^a-z0-9]+/g, ' ')} `;
      liveSecs().filter(s => s.notebookId === nbId).forEach(s => {
        const t = foldAccents(s.title).replace(/[^a-z0-9]+/g, ' ').trim();
        if (t.length > 4 && fq.includes(` ${t} `) && out.size < 3) out.add(s.id);
      });
    }
    return [...out];
  };
  const keyOf = r => { const nb = nbOf(r); return eqKey(r.q, nb || `subj:${foldAccents(subjOf(r))}`); };
  const bankKey = x => eqKey(x.q, x.notebookId || `subj:${foldAccents(x.subject || '')}`);
  const drawPrev = () => {
    const rows = rowsOut();
    const have = new Set(examQs().map(bankKey));
    const keys = rows.map(keyOf);
    const uniq = new Set(keys).size;
    const cats = new Set(rows.map(r => r.cat).filter(Boolean));
    const exams = new Set(rows.filter(r => r.date && r.src).map(r => `${r.date}|${r.src}`)).size;
    $('#imPrev', sh.el).innerHTML = rows.length ? `
      <p class="hint"><strong>${rows.length}</strong> domande raccontate su <strong>${uniq}</strong> argomenti${cats.size ? `, in ${cats.size} macro-categorie` : ''}${exams ? `, da ${exams} esami (studente e giorno)` : ''}${keys.some(k => have.has(k)) ? `; ${new Set(keys.filter(k => have.has(k))).size} argomenti sono già nella banca e si aggiornano` : ''}.</p>
      <div class="table-wrap"><table class="eq-ptable"><thead><tr><th>Argomento</th><th>Come è stata chiesta</th><th>Categoria</th><th>Data</th></tr></thead><tbody>
        ${rows.slice(0, 6).map(r => `<tr><td>${esc(r.q.slice(0, 90))}</td><td>${esc((r.orig || '—').slice(0, 60))}</td><td>${esc(r.cat || '—')}</td><td>${esc(eqDateIt(r.date) || r.year || '—')}</td></tr>`).join('')}
      </tbody></table></div>` : '<p class="hint">Nessuna riga con la domanda: controlla le colonne.</p>';
  };
  setup();
  sh.el.addEventListener('change', e => {
    if (e.target.id === 'imSheet') { si = +e.target.value; setup(); return; }
    if (e.target.id === 'imNb') $('#imNewNbBox', sh.el).hidden = !!e.target.value;
    drawPrev();
  });
  $('#imSubj', sh.el).addEventListener('input', drawPrev);
  $('[data-im="no"]', sh.el).onclick = () => sh.close();
  $('[data-im="ok"]', sh.el).onclick = async () => {
    const rows = rowsOut();
    if (!rows.length) { toast('Nessuna domanda da importare'); return; }
    const profDef = $('#imProf', sh.el).value.trim();
    const nbDef = $('#imNb', sh.el).value;
    const subjDef = $('#imSubj', sh.el).value.trim();
    const autoLink = $('#imAuto', sh.el).checked;
    const nbOfSnap = r => resolveNb(r.subject, nbDef);
    const subjOfSnap = r => (nbOfSnap(r) ? '' : r.subject || subjDef);
    const keyOfSnap = r => { const nb = nbOfSnap(r); return eqKey(r.q, nb || `subj:${foldAccents(subjOfSnap(r))}`); };
    const linkSecsSnap = (row, nbId) => {
      const out = new Set();
      if (row.topic) row.topic.split(/[;|]/).map(t => t.trim()).filter(Boolean).forEach(t => { const s = guessSection(t, nbId || null); if (s) out.add(s.id); });
      if (autoLink && nbId) {
        const fq = ` ${foldAccents(`${row.q} ${row.orig}`).replace(/[^a-z0-9]+/g, ' ')} `;
        liveSecs().filter(s => s.notebookId === nbId).forEach(s => {
          const t = foldAccents(s.title).replace(/[^a-z0-9]+/g, ' ').trim();
          if (t.length > 4 && fq.includes(` ${t} `) && out.size < 3) out.add(s.id);
        });
      }
      return [...out];
    };
    // v5.37: controlla se ci sono dubbi (argomenti accorpati o molto simili a voci già in banca) e chiedi prima di importare
    const doubts = eqFindImportDoubts(rows, nbOfSnap, subjOfSnap);
    sh.close();
    let decisions = null;
    if (doubts.length) {
      decisions = await eqImportDoubtsSheet(doubts);
      if (!decisions) return;
    }
    const renameMap = new Map();
    const splitAfterKeys = new Set();
    if (decisions) {
      doubts.forEach(d => {
        const act = decisions.get(d.key);
        if (d.kind === 'near' && act === 'merge') renameMap.set(d.key, d.nearQ);
        if (d.kind === 'compound' && act === 'split') splitAfterKeys.add(d.key);
      });
    }
    const byKey = new Map(examQs().map(x => [bankKey(x), x]));
    const touched = new Set();
    const toSplitQueue = [];
    let added = 0, merged = 0, newOcc = 0, skipped = 0;
    const oKey = o => `${o.date || ''}|${foldAccents(o.src || '')}|${foldAccents(o.text || '')}`;
    for (const r of rows) {
      const nbId = nbOfSnap(r);
      const subject = subjOfSnap(r);
      const origK = keyOfSnap(r);
      const qTitle = renameMap.get(origK) || r.q;
      const key = eqKey(qTitle, nbId || `subj:${foldAccents(subject)}`);
      let x = byKey.get(key);
      if (!x) {
        x = { id: uid(), kind: 'examq', notebookId: nbId, subject: nbId ? '' : subject, q: qTitle, a: r.a, cat: r.cat, secIds: [], occ: [], tags: [], created: Date.now() + added };
        byKey.set(key, x);
        added++;
      } else if (!touched.has(x.id)) merged++;
      if (!x.a && r.a) x.a = r.a;
      if (r.cat) x.cat = r.cat;
      const o = { prof: r.prof || profDef, year: r.year, date: r.date, src: r.src, text: r.orig && foldAccents(r.orig) !== foldAccents(qTitle) ? r.orig : (r.orig || '') };
      const old = (x.occ || []).filter(v => v.prof || v.year || v.date || v.src || v.text);
      // la stessa domanda dello stesso studente nello stesso giorno: già contata
      if ((o.date || o.src) && old.some(v => oKey(v) === oKey(o))) skipped++;
      else { x.occ = [...old, o]; newOcc++; }
      x.secIds = [...new Set([...(x.secIds || []), ...linkSecsSnap(r, nbId)])];
      x.tags = [...new Set([...(x.tags || []), ...r.tags])];
      touched.add(x.id);
      if (splitAfterKeys.has(origK) && !toSplitQueue.includes(x)) toSplitQueue.push(x);
    }
    const recs = [...byKey.values()].filter(x => touched.has(x.id));
    for (const x of recs) await saveLink(x);
    toast(`${added} argomenti nuovi${merged ? `, ${merged} aggiornati` : ''}; ${newOcc} domande aggiunte${skipped ? `, ${skipped} già presenti` : ''}`);
    for (const sx of toSplitQueue) {
      await eqSplitSheet(sx);
    }
    const first = recs[0];
    if (first) { eqState.nb = eqSubjKey(first); eqState.cat = ''; }
    go('#/examq');
    route();
    // la prima volta, propongo la struttura dell’esame
    const askedKey = 'nb-eq-struct-asked';
    let asked = [];
    try { asked = JSON.parse(localStorage.getItem(askedKey) || '[]'); } catch { asked = []; }
    // la proposta compare una volta sola per materia
    if (first && !eqStructOf(eqSubjKey(first)) && !asked.includes(eqSubjKey(first)) && (() => { try { localStorage.setItem(askedKey, JSON.stringify([...asked, eqSubjKey(first)].slice(-50))); } catch { /* niente */ } return true; })()) setTimeout(async () => { if (await modal({ title: 'Struttura dell’esame', text: `Vuoi dire all’app com’è fatto l’esame di ${eqSubjLabel(eqSubjKey(first))} (quante domande, da quali parti del programma)? Serve per la simulazione.`, confirm: 'Sì, adesso' })) { if (await eqStructSheet(eqSubjKey(first))) route(); } }, 400);
  };
}

/* ---------- Struttura dell’esame ----------
   Record { kind: 'examstruct', subjKey, prof, parts: [{ id, name, n }], map: { categoria: idParte | 'any' | 'off' },
   weight: 'freq' | 'equal', recent: true, notes } */
function eqStructSheet(key) {
  return new Promise(resolve => {
    const qs = eqOfSubj(key);
    const cats = [...new Set(qs.map(eqCat))].map(c => ({ c, n: qs.filter(x => eqCat(x) === c).reduce((a, x) => a + eqFreq(x), 0) })).sort((a, b) => b.n - a.n);
    const typ = eqTypicalCount(key);
    const old = eqStructOf(key);
    const st = old ? JSON.parse(JSON.stringify(old)) : {
      id: uid(), kind: 'examstruct', notebookId: '_examstruct', subjKey: key,
      prof: (qs.flatMap(x => (x.occ || []).map(o => o.prof)).find(Boolean)) || '',
      parts: Array.from({ length: typ.n }, (_, i) => ({ id: uid(), name: `Parte ${i + 1}`, n: 1 })),
      map: {}, weight: 'freq', recent: true, notes: '', created: Date.now()
    };
    const sh = openSheet(`
      <h2>Struttura dell’esame</h2>
      <p class="sheet-sub">${esc(eqSubjLabel(key))}. ${typ.exams ? `Negli esami raccolti, di solito <strong>${typ.n} domande</strong> per studente (${typ.exams} esami).` : 'Dimmi com’è fatto l’esame: la simulazione farà lo stesso.'}</p>
      <label class="field"><span>Docente</span><input class="input" id="esProf" value="${esc(st.prof || '')}"></label>
      <div class="field"><span class="lbl">Parti dell’esame</span><div id="esParts"></div><button class="btn sm ghost" type="button" data-es="addpart">+ Aggiungi una parte</button></div>
      <div class="field"><span class="lbl">Da quale parte esce ogni macro-categoria</span>
        <p class="hint">Per esempio, se chiede una domanda sul tronco, una sulle vie e una sul telencefalo, metti le categorie nella parte giusta. “Qualsiasi parte”: può uscire in tutte; “Esclusa”: non la chiede.</p>
        <div class="es-map" id="esMap"></div></div>
      <div class="field"><span class="lbl">Scelta delle domande</span>
        <label class="check"><input type="radio" name="esW" value="freq" ${st.weight !== 'equal' ? 'checked' : ''}><span>Più probabili quelle uscite più spesso</span></label>
        <label class="check"><input type="radio" name="esW" value="equal" ${st.weight === 'equal' ? 'checked' : ''}><span>Tutte con la stessa probabilità</span></label>
        <label class="check"><input type="checkbox" id="esRecent" ${st.recent !== false ? 'checked' : ''}><span>Contano di più gli appelli dell’ultimo anno</span></label>
      </div>
      <label class="field"><span>Note sull’esame</span><textarea class="input" id="esNotes" rows="3" placeholder="Es. chiede sempre le vie annesse; vuole il disegno">${esc(st.notes || '')}</textarea></label>
      <div class="modal-actions"><button class="btn ghost" type="button" data-es="no">Annulla</button><button class="btn primary" type="button" data-es="ok">Salva</button></div>`, { label: 'Struttura dell’esame', onClose: v => resolve(!!v) });
    const readParts = () => $$('.es-part', sh.el).forEach(row => { const p = st.parts.find(x => x.id === row.dataset.pid); if (!p) return; p.name = $('[data-pn]', row).value.trim() || p.name; p.n = Math.max(1, +$('[data-pc]', row).value || 1); });
    const readMap = () => $$('[data-mc]', sh.el).forEach(s => { st.map[s.dataset.mc] = s.value; });
    const draw = () => {
      $('#esParts', sh.el).innerHTML = st.parts.map((p, i) => `<div class="es-part inline" data-pid="${p.id}">
        <input class="input" data-pn value="${esc(p.name)}" aria-label="Nome della parte ${i + 1}">
        <label class="es-n"><select class="input" data-pc aria-label="Domande">${[1, 2, 3, 4, 5].map(n => `<option ${p.n === n ? 'selected' : ''}>${n}</option>`).join('')}</select><span>${p.n === 1 ? 'domanda' : 'domande'}</span></label>
        ${st.parts.length > 1 ? `<button class="btn sm ghost" type="button" data-es-del="${p.id}" aria-label="Togli la parte">✕</button>` : ''}</div>`).join('');
      $('#esMap', sh.el).innerHTML = cats.map(({ c, n }) => {
        const v = st.map[c] || 'any';
        return `<label class="es-row"><span>${esc(c)} <small>${n}</small></span><select class="input" data-mc="${esc(c)}">${st.parts.map(p => `<option value="${p.id}" ${v === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}<option value="any" ${v === 'any' ? 'selected' : ''}>Qualsiasi parte</option><option value="off" ${v === 'off' ? 'selected' : ''}>Esclusa</option></select></label>`;
      }).join('') || '<p class="hint">Le domande non hanno macro-categorie: importa un file con la colonna Macro-Categoria, o scrivila nelle domande.</p>';
    };
    draw();
    // il nome di una parte si aggiorna mentre scrivi, senza ridisegnare (il campo resta sotto il dito)
    sh.el.addEventListener('input', e => {
      const row = e.target.closest('.es-part');
      if (!row || !e.target.matches('[data-pn]')) return;
      const p = st.parts.find(x => x.id === row.dataset.pid);
      if (!p) return;
      p.name = e.target.value.trim() || p.name;
      $$(`option[value="${p.id}"]`, sh.el).forEach(o => { o.textContent = p.name; });
    });
    sh.el.addEventListener('change', e => { if (e.target.matches('[data-pc]')) { readParts(); readMap(); draw(); } });
    sh.el.addEventListener('click', async e => {
      const d = e.target.closest('[data-es-del]');
      if (d) { readParts(); readMap(); st.parts = st.parts.filter(p => p.id !== d.dataset.esDel); Object.keys(st.map).forEach(k => { if (st.map[k] === d.dataset.esDel) st.map[k] = 'any'; }); draw(); return; }
      const b = e.target.closest('[data-es]');
      if (!b) return;
      if (b.dataset.es === 'addpart') { readParts(); readMap(); st.parts.push({ id: uid(), name: `Parte ${st.parts.length + 1}`, n: 1 }); draw(); return; }
      if (b.dataset.es === 'no') { sh.close(false); return; }
      if (b.dataset.es === 'ok') {
        readParts(); readMap();
        st.prof = $('#esProf', sh.el).value.trim();
        st.weight = $('input[name="esW"]:checked', sh.el).value;
        st.recent = $('#esRecent', sh.el).checked;
        st.notes = $('#esNotes', sh.el).value.trim();
        st.updated = Date.now();
        await saveLink(st);
        toast('Struttura dell’esame salvata: la simulazione la segue');
        sh.close(true);
      }
    });
  });
}
// estrae le domande di una simulazione seguendo la struttura
function eqDrawExam(key) {
  const qs = eqOfSubj(key);
  const st = eqStructOf(key) || { parts: [{ id: 'all', name: 'Domande', n: eqTypicalCount(key).n }], map: {}, weight: 'freq', recent: true };
  const lastYear = Math.max(0, ...qs.flatMap(x => (x.occ || []).map(o => +eqYear(o) || 0)));
  const w = x => {
    if (st.weight === 'equal') return 1;
    return (x.occ || []).reduce((a, o) => a + (st.recent !== false && lastYear && +eqYear(o) === lastYear ? 2 : 1), 0) || 1;
  };
  const picked = new Set();
  const out = [];
  st.parts.forEach(p => {
    const own = qs.filter(x => st.map[eqCat(x)] === p.id);
    const anyCat = qs.filter(x => !st.map[eqCat(x)] || st.map[eqCat(x)] === 'any');
    // una parte senza categorie sue pesca tra quelle “qualsiasi”
    let pool = (own.length ? own : anyCat).filter(x => !picked.has(x.id));
    if (!pool.length) pool = anyCat.filter(x => !picked.has(x.id));
    for (let k = 0; k < p.n && pool.length; k++) {
      const tot = pool.reduce((a, x) => a + w(x), 0);
      let r = Math.random() * tot;
      const x = pool.find(y => (r -= w(y)) <= 0) || pool[pool.length - 1];
      picked.add(x.id);
      out.push({ x, part: p.name });
      pool = pool.filter(y => y !== x);
    }
  });
  return { st, items: out };
}
function viewExamSim(key, real) {
  if (!key || !eqOfSubj(key).length) { setView('<div class="empty"><p>Nessuna domanda per questa materia.</p><a class="btn primary" href="#/examq">Domande d’esame</a></div>'); return; }
  let exam;
  const make = () => {
    if (real) {
      const all = eqRealExams(key).filter(e => e.items.length > 1);
      if (!all.length) return null;
      const e = all[Math.floor(Math.random() * all.length)];
      return { title: `Appello del ${eqDateIt(e.date)}, raccontato da ${e.src}`, items: e.items.map(i => ({ x: i.x, part: eqCat(i.x), asked: i.text })) };
    }
    const d = eqDrawExam(key);
    return { title: d.st.prof ? `Come ${d.st.prof}` : '', notes: d.st.notes, items: d.items, noStruct: !eqStructOf(key) };
  };
  exam = make();
  if (!exam || !exam.items.length) {
    setView(`<div class="back-row"><a class="back" href="#/examq">Domande d’esame</a></div><div class="empty"><p>${real ? 'Negli appelli raccolti mancano data e studente: servono per ricostruire un esame vero.' : 'Non riesco a comporre un esame con la struttura scelta.'}</p><a class="btn primary" href="#/examq">Torna</a></div>`);
    return;
  }
  const res = {};
  const render = () => {
    const done = exam.items.filter((_, i) => res[i]).length;
    setView(`
      <div class="back-row"><a class="back" href="#/examq">Domande d’esame</a></div>
      <header class="page-head"><div><h1>${real ? 'Un appello vero' : 'Simulazione d’esame'}</h1><p class="lede">${esc(eqSubjLabel(key))}${exam.title ? ` · ${esc(exam.title)}` : ''}</p></div></header>
      ${exam.noStruct ? '<p class="hint warn-hint">Non hai ancora impostato la struttura dell’esame: ho scelto le domande da tutto il programma. Impostala da Domande d’esame → Struttura dell’esame.</p>' : ''}
      ${exam.notes ? `<p class="hint">Note: ${esc(exam.notes)}</p>` : ''}
      <ol class="es-exam">${exam.items.map((it, i) => {
        const vars = eqVariants(it.x);
        const secs = eqLiveSecs(it.x);
        return `<li class="es-q ${res[i] ? `r-${res[i]}` : ''}">
          <p class="es-part-l">${esc(it.part || '')}</p>
          <p class="lab-q-t">${esc(it.asked && real ? it.asked : it.x.q)}</p>
          ${real && it.asked && foldAccents(it.asked) !== foldAccents(it.x.q) ? `<p class="hint">Argomento: ${esc(it.x.q)}</p>` : ''}
          <details class="es-more" data-i="${i}"><summary>Traccia e dettagli</summary>
            <p class="hint">${esc(eqMeta(it.x))}</p>
            ${vars.length ? `<p class="hint">Chiesta anche come: ${esc(vars.slice(0, 8).join(' • '))}</p>` : ''}
            ${it.x.a ? `<div class="notes">${renderMd(it.x.a)}</div>` : ''}
            ${secs.length ? `<p class="hint">Da ripassare: ${eqOpenBtn(secs)}</p>` : ''}
          </details>
          <div class="inline es-grade">${res[i] ? `<span class="pill ${res[i] === 'ok' ? 'soft' : 'due'}">${res[i] === 'ok' ? 'La sapevo' : 'Non la sapevo'}</span>` : `<button class="btn sm" type="button" data-esg="ko:${i}">Non la sapevo</button><button class="btn sm primary" type="button" data-esg="ok:${i}">La sapevo</button>`}</div>
        </li>`;
      }).join('')}</ol>
      ${done === exam.items.length ? `<p class="lab-q-t">Risultato: ne sapevi ${exam.items.filter((_, i) => res[i] === 'ok').length} su ${exam.items.length}.</p>` : ''}
      <div class="inline"><button class="btn primary" type="button" data-act="es-oral">Fai questo esame a voce</button><button class="btn" type="button" data-act="es-again">${real ? 'Un altro appello' : 'Nuova simulazione'}</button><a class="btn ghost" href="#/examq/${real ? 'sim' : 'real'}/${encodeURIComponent(key)}">${real ? 'Simulazione con la struttura' : 'Un appello vero'}</a></div>`);
    on('[data-act="es-again"]', 'click', () => { exam = make(); Object.keys(res).forEach(k => delete res[k]); render(); });
    on('[data-act="es-oral"]', 'click', () => { vivaState.pendingExam = { key, real, title: exam.title, items: exam.items }; vivaState.s = null; go(`#/viva/exam/${encodeURIComponent(key)}`); });
    on('[data-esg]', 'click', async e => {
      const [v, i] = e.currentTarget.dataset.esg.split(':');
      res[i] = v;
      const x = exam.items[+i].x;
      x.stats = { ok: (x.stats?.ok || 0) + (v === 'ok' ? 1 : 0), ko: (x.stats?.ko || 0) + (v === 'ko' ? 1 : 0), last: todayStr() };
      await saveLink(x);
      render();
    });
  };
  render();
}

/* ---------- Allenamento ---------- */
function viewExamQuiz() {
  const list = eqFiltered();
  setView(`
    <div class="back-row"><a class="back" href="#/examq">Domande d’esame</a></div>
    <header class="page-head"><div><h1>Allenati sulle domande d’esame</h1><p class="lede">${list.length} domande, ${eqState.sort === 'freq' ? 'dalle più frequenti' : eqState.sort === 'wrong' ? 'da quelle che sbagli di più' : 'nell’ordine scelto'}. Rispondi a voce o per iscritto, poi guarda la traccia.</p></div></header>
    ${list.length ? '<div id="eqz"></div>' : '<div class="empty"><p>Nessuna domanda con i filtri scelti.</p><a class="btn primary" href="#/examq">Torna all’elenco</a></div>'}
  `);
  if (!list.length) return;
  let i = 0, shown = false, ok = 0, done = 0;
  const draw = () => {
    if (i >= list.length) {
      $('#eqz').innerHTML = `<div class="lab-q"><p class="lab-q-t">Finito: ne sapevi ${ok} su ${done}.</p><div class="inline"><button class="btn primary" type="button" data-qz="again">Ricomincia</button><a class="btn" href="#/examq">Torna all’elenco</a></div></div>`;
      return;
    }
    const x = list[i];
    const secs = eqLiveSecs(x);
    const vars = eqVariants(x);
    $('#eqz').innerHTML = `
      <div class="lab-q">
        <p class="hint">${i + 1} di ${list.length} · ${esc(eqSubject(x))}${eqCat(x) !== 'Senza categoria' ? ` · ${esc(eqCat(x))}` : ''} · ${esc(eqMeta(x))}</p>
        <p class="lab-q-t">${esc(x.q)}</p>
        ${shown ? `${vars.length ? `<p class="hint">Chiesta anche come: ${esc(vars.slice(0, 8).join(' • '))}</p>` : ''}
          <div class="lab-q-a notes">${x.a ? renderMd(x.a) : '<p class="hint">Nessuna traccia di risposta: aggiungila dalla scheda della domanda, oppure apri l’argomento.</p>'}</div>
          ${secs.length ? `<p class="hint">Argomento: ${eqOpenBtn(secs)}</p>` : ''}
          <div class="inline"><button class="btn" type="button" data-qz="no">Non la sapevo</button><button class="btn primary" type="button" data-qz="yes">La sapevo</button></div>`
        : '<button class="btn primary" type="button" data-qz="show">Mostra la traccia</button>'}
      </div>`;
  };
  $('#eqz').addEventListener('click', async e => {
    const b = e.target.closest('[data-qz]');
    if (!b) return;
    if (b.dataset.qz === 'again') { i = 0; ok = 0; done = 0; shown = false; draw(); return; }
    if (b.dataset.qz === 'show') { shown = true; draw(); return; }
    const x = list[i];
    x.stats = { ok: (x.stats?.ok || 0) + (b.dataset.qz === 'yes' ? 1 : 0), ko: (x.stats?.ko || 0) + (b.dataset.qz === 'no' ? 1 : 0), last: todayStr() };
    if (b.dataset.qz === 'yes') ok++;
    done++;
    i++;
    shown = false;
    saveLink(x);
    draw();
  });
  draw();
}
/* =====================================================================
   v3.85: Preparazione all’esame
   La data dell’esame (record { kind: 'examprep', subjKey, date }) e, per ogni
   argomento della banca delle domande, una priorità: quanto esce (più peso
   all’ultimo anno) per quanto sei indietro (sezione mai studiata, ripasso in
   ritardo, voti dell’interrogazione, “non la sapevo”, flashcard non fatte).
   ===================================================================== */
const eqPrepOf = key => state.links.find(l => l.kind === 'examprep' && l.subjKey === key) || null;
const EQ_STOP = new Set('della delle dello degli dalla dalle dallo dagli nella nelle nello negli sulla sulle sullo sugli alla alle allo agli come cosa sono essere loro anche quale quali quando dove perché perche tra fra con per dei del gli una uno sua suo suoi sue questo questa questi queste quello quella parli parlare descriva descrivere spieghi spiegare tipo tipi generale generali principali'.split(' '));
const eqStems = t => [...new Set(foldAccents(t).replace(/[^a-z0-9]+/g, ' ').split(' ').filter(w => w.length >= 4 && !EQ_STOP.has(w)).map(w => w.slice(0, 6)))];
// le sezioni che parlano di un argomento: quelle collegate, altrimenti le più simili per titolo e titoletti
function eqGuessSecs(x, max = 2) {
  const linked = eqLiveSecs(x);
  if (linked.length) return { secs: linked, guessed: false };
  if (!x.notebookId) return { secs: [], guessed: true };
  const main = eqStems(x.q);
  const extra = eqStems(`${eqVariants(x).join(' ')}`).filter(s => !main.includes(s));
  if (!main.length && !extra.length) return { secs: [], guessed: true };
  // conta quanta parte del titolo della sezione compare nell’argomento (un titolo corto e preciso vince)
  const all = new Set([...main, ...extra]);
  const scored = secsOf(x.notebookId).map(s => {
    const title = eqStems(s.title);
    if (!title.length) return { s, sc: 0 };
    const hitMain = title.filter(t => main.includes(t)).length;
    const hitAll = title.filter(t => all.has(t)).length;
    const cover = (hitMain + (hitAll - hitMain) * 0.5) / title.length;
    return { s, sc: hitMain ? cover + hitMain * 0.05 : 0, ok: hitMain && (cover >= 0.6 || hitMain >= 3) };
  }).filter(o => o.ok).sort((a, b) => b.sc - a.sc);
  return { secs: scored.slice(0, max).map(o => o.s), guessed: true };
}

/* v4.88: parole del testo di ogni sezione (radici) e quanto sono rare, per collegare dal contenuto */
const eqBodyCache = new Map();
let eqDfCache = null;
function eqBodyStems(s) {
  const c = eqBodyCache.get(s.id);
  if (c && c.u === s.updated) return c.set;
  const set = new Set(eqStems(aiText(stripCloze(s.md || ''))));
  eqBodyCache.set(s.id, { u: s.updated, set });
  return set;
}
const eqDf = st => { eqIdf(st); return eqDfCache.df.get(st) || 0; };
function eqIdf(st) {
  const secs = liveSecs();
  const key = secs.length + ':' + secs.reduce((a, s) => a + (s.updated || 0), 0);
  if (!eqDfCache || eqDfCache.key !== key) {
    const df = new Map();
    secs.forEach(s => eqBodyStems(s).forEach(t => df.set(t, (df.get(t) || 0) + 1)));
    eqDfCache = { key, df, n: secs.length };
  }
  return Math.log((eqDfCache.n + 1) / ((eqDfCache.df.get(st) || 0) + 1)) + 0.2;
}
/* ---------- v4.16: Riscansione di tutti i notebook per collegare le sezioni alle domande d’esame ---------- */
function eqScanSections(qs, { allNbs = true, onlyEmpty = true, includeBody = false, max = 3 } = {}) {
  const norm = t => foldAccents(String(t || '')).replace(/[^a-z0-9]+/g, ' ').trim();
  const secIdx = liveSecs().map(s => {
    const heads = [];
    const md = String(s.md || '');
    const re = /^#{1,4}\s+(.+)$/gm;
    let m;
    while ((m = re.exec(md))) {
      const raw = stripMarks(stripCloze(m[1])).trim();
      const hn = norm(raw);
      if (hn.length >= 4) heads.push({ raw, norm: hn, stems: eqStems(raw) });
    }
    return {
      s,
      nbName: nbById(s.notebookId)?.name || '',
      path: groupPathText(s),
      normTitle: norm(s.title),
      titleStems: eqStems(s.title),
      heads,
      tags: tagsOf(s).map(t => ({ raw: t, norm: norm(t) })).filter(t => t.norm.length >= 4),
      bodyNorm: null
    };
  });
  const getBody = item => {
    if (item.bodyNorm === null) item.bodyNorm = ` ${norm(aiText(item.s.md || ''))} `;
    return item.bodyNorm;
  };
  const results = [];
  for (const x of qs) {
    const existing = new Set(eqLiveSecs(x).map(s => s.id));
    if (onlyEmpty && existing.size) continue;
    const qNorm = norm(x.q);
    const vars = eqVariants(x);
    const allNorm = ` ${[qNorm, ...vars.map(norm)].filter(Boolean).join(' ')} `;
    const mainStems = eqStems(x.q);
    const extraStems = eqStems(vars.join(' ')).filter(st => !mainStems.includes(st));
    const allStems = new Set([...mainStems, ...extraStems]);
    if (!qNorm && !mainStems.length) continue;
    const hits = [];
    for (const it of secIdx) {
      if (existing.has(it.s.id)) continue;
      if (!allNbs && x.notebookId && it.s.notebookId !== x.notebookId) continue;
      let sc = 0;
      let why = '';
      if (it.normTitle.length >= 4 && (allNorm.includes(` ${it.normTitle} `) || (qNorm.length >= 4 && ` ${it.normTitle} `.includes(` ${qNorm} `)))) {
        sc = 2.0;
        why = 'titolo';
      }
      if (it.titleStems.length && mainStems.length) {
        const hm = it.titleStems.filter(t => mainStems.includes(t)).length;
        const ha = it.titleStems.filter(t => allStems.has(t)).length;
        const covT = (hm + (ha - hm) * 0.5) / it.titleStems.length;
        const covQ = hm / mainStems.length;
        if (hm >= 1 && (covT >= 0.55 || covQ >= 0.65 || hm >= 2)) {
          sc = Math.max(sc, covT + covQ * 0.6 + hm * 0.12);
          if (!why) why = 'titolo';
        }
      }
      if (sc < 1.5 && it.heads.length) {
        for (const h of it.heads) {
          if (allNorm.includes(` ${h.norm} `) || (qNorm.length >= 5 && ` ${h.norm} `.includes(` ${qNorm} `))) {
            if (1.35 > sc) { sc = 1.35; why = `paragrafo “${h.raw.slice(0, 34)}”`; }
            break;
          }
          if (h.stems.length && mainStems.length) {
            const hm = h.stems.filter(t => mainStems.includes(t)).length;
            if (hm >= 2 || (hm >= 1 && hm / h.stems.length >= 0.7 && mainStems.length <= 2)) {
              const s2 = 0.85 + hm * 0.1;
              if (s2 > sc) { sc = s2; why = `paragrafo “${h.raw.slice(0, 34)}”`; }
            }
          }
        }
      }
      if (sc < 0.9 && it.tags.length) {
        const tg = it.tags.find(t => allNorm.includes(` ${t.norm} `));
        if (tg) { sc = 0.9; why = `tag #${tg.raw}`; }
      }
      if (sc < 0.7 && includeBody && (qNorm.length >= 5 || mainStems.length >= 2)) {
        const bn = getBody(it);
        if (qNorm.length >= 5 && bn.includes(` ${qNorm} `)) { sc = Math.max(sc, 0.7); why = 'testo'; }
        else if (mainStems.length >= 2 && mainStems.every(st => bn.includes(` ${st}`))) { sc = Math.max(sc, 0.62); why = 'testo'; }
        else {
          // v4.88: le parole rare della domanda (e della traccia) che si ritrovano negli appunti, pesate per quanto sono rare
          const qs2 = [...new Set([...allStems, ...eqStems(x.a || '')])];
          const bs = eqBodyStems(it.s);
          let tot = 0, got = 0, n = 0;
          qs2.forEach(st => { if (!eqDf(st)) return; const w = eqIdf(st); tot += w; if (bs.has(st)) { got += w; n++; } });
          const cov = tot ? got / tot : 0;
          if (n >= 2 && cov >= 0.6) { const s2 = 0.6 + (cov - 0.6) * 0.5; if (s2 > sc) { sc = s2; why = `testo (${Math.round(cov * 100)}% delle parole chiave)`; } }
        }
      }
      if (sc >= 0.6) {
        if (x.notebookId && it.s.notebookId === x.notebookId) sc += 0.25;
        hits.push({ sec: it.s, nbName: it.nbName, path: it.path, sc, why });
      }
    }
    if (hits.length) {
      hits.sort((a, b) => b.sc - a.sc);
      results.push({ x, hits: hits.slice(0, max) });
    }
  }
  return results;
}

function eqRescanSheet(qs) {
  return new Promise(resolve => {
    const scopeLabel = eqState.nb ? `materia “${eqSubjLabel(eqState.nb)}” (${qs.length} domande)` : `tutte le ${qs.length} domande filtrate`;
    let results = [];
    const sh = openSheet(`
      <h2>Riscansiona i notebook</h2>
      <p class="sheet-sub">Cerca automaticamente le sezioni correlate per ${esc(scopeLabel)} confrontando titoli, paragrafi interni e tag.</p>
      <div class="eq-rs-opts">
        <label class="check"><input type="checkbox" id="rsAllNbs" checked><span>Cerca in tutti i notebook (non solo quello della materia)</span></label>
        <label class="check"><input type="checkbox" id="rsOnlyEmpty" checked><span>Solo domande senza sezioni già collegate</span></label>
        <label class="check"><input type="checkbox" id="rsBody" checked><span>Cerca anche nel testo degli appunti (parole chiave in comune, se titolo e paragrafi non bastano)</span></label>
      </div>
      <div class="inline eq-rs-bar">
        <span class="hint" id="rsSum" style="margin:0 auto 0 0"></span>
        <button type="button" class="btn sm ghost" data-rs="all">Tutte</button>
        <button type="button" class="btn sm ghost" data-rs="none">Nessuna</button>
      </div>
      <div class="eq-rs-list" id="rsList"></div>
      <div class="modal-actions">
        <button class="btn ghost" type="button" data-rs="no">Annulla</button>
        <button class="btn primary" type="button" data-rs="ok">Collega selezionate</button>
      </div>`, { label: 'Riscansiona i notebook', onClose: v => resolve(!!v) });

    const countChecked = () => $$('[data-rs-pair]:checked', sh.el).length;
    const paintOk = () => {
      const n = countChecked();
      const b = $('[data-rs="ok"]', sh.el);
      b.disabled = !n;
      b.textContent = n ? `Collega selezionate (${n})` : 'Collega selezionate';
    };
    const run = () => {
      results = eqScanSections(qs, {
        allNbs: $('#rsAllNbs', sh.el).checked,
        onlyEmpty: $('#rsOnlyEmpty', sh.el).checked,
        includeBody: $('#rsBody', sh.el).checked
      });
      const totPairs = results.reduce((a, r) => a + r.hits.length, 0);
      $('#rsSum', sh.el).textContent = results.length
        ? `Trovati ${totPairs} collegamenti per ${results.length} ${results.length === 1 ? 'domanda' : 'domande'}.`
        : 'Nessun nuovo collegamento trovato con questi criteri.';
      const box = $('#rsList', sh.el);
      if (!results.length) {
        box.innerHTML = '<p class="hint" style="padding:12px 4px">Prova a deselezionare “Solo domande senza sezioni già collegate” oppure attiva “Cerca anche nel testo degli appunti”.</p>';
      } else {
        box.innerHTML = results.map((r, ri) => `
          <div class="eq-rs-card">
            <div class="eq-rs-q"><b>${eqFreq(r.x)}×</b> ${esc(r.x.q)}</div>
            <div class="eq-rs-hits">
              ${r.hits.map((h, hi) => `
                <label class="check eq-rs-hit">
                  <input type="checkbox" data-rs-pair="${ri}:${hi}" checked>
                  <span>
                    <span class="eq-rs-st">${esc(h.sec.title)}</span>
                    <span class="eq-rs-sm">${esc([h.nbName, h.path].filter(Boolean).join(' › '))} · <em>${esc(h.why)}</em></span>
                  </span>
                </label>`).join('')}
            </div>
          </div>`).join('');
      }
      paintOk();
    };
    ['#rsAllNbs', '#rsOnlyEmpty', '#rsBody'].forEach(sel => $(sel, sh.el).addEventListener('change', run));
    $('#rsList', sh.el).addEventListener('change', paintOk);
    sh.el.addEventListener('click', async e => {
      const b = e.target.closest('[data-rs]');
      if (!b) return;
      const k = b.dataset.rs;
      if (k === 'no') { sh.close(false); return; }
      if (k === 'all' || k === 'none') {
        $$('[data-rs-pair]', sh.el).forEach(c => { c.checked = k === 'all'; });
        paintOk();
        return;
      }
      if (k === 'ok') {
        const picked = $$('[data-rs-pair]:checked', sh.el).map(c => c.dataset.rsPair.split(':').map(Number));
        if (!picked.length) return;
        const byQ = new Map();
        picked.forEach(([ri, hi]) => {
          const r = results[ri];
          const h = r && r.hits[hi];
          if (!r || !h) return;
          if (!byQ.has(r.x)) byQ.set(r.x, new Set(eqLiveSecs(r.x).map(s => s.id)));
          byQ.get(r.x).add(h.sec.id);
        });
        const now = Date.now();
        const updated = [];
        for (const [x, set] of byQ.entries()) {
          x.secIds = [...set];
          x.updated = now;
          updated.push(x);
        }
        if (updated.length) {
          await DB.bulkPut('links', updated);
          scheduleSync();
        }
        sh.close(true);
        toast(`${picked.length} ${picked.length === 1 ? 'sezione collegata' : 'sezioni collegate'} a ${updated.length} ${updated.length === 1 ? 'domanda' : 'domande'}`);
      }
    });
    run();
  });
}
// peso di un argomento: le volte che è uscito, con l’ultimo anno che conta il doppio
function eqWeightFn(key) {
  const qs = eqOfSubj(key);
  const st = eqStructOf(key);
  const lastYear = Math.max(0, ...qs.flatMap(x => (x.occ || []).map(o => +eqYear(o) || 0)));
  return x => (x.occ || []).reduce((a, o) => a + (st?.recent !== false && lastYear && +eqYear(o) === lastYear ? 2 : 1), 0) || 1;
}
const isEqRestudy = x => !!(x && x.restudy);
// quanto sei pronta su un argomento (0–1) e perché
function eqReadiness(x, secs) {
  const why = [];
  const restudy = isEqRestudy(x);
  let r = 0.15, known = false;
  const today = todayStr();
  secs.forEach(s => {
    const hist = s.srs?.history || [];
    if (s.studyhub || hist.length) {
      known = true;
      let v = 0.5;
      const last = hist[hist.length - 1];
      if (last) { v += last.q >= 4 ? 0.2 : last.q < 3 ? -0.2 : 0; }
      if (!s.studyhub && s.srs?.due && s.srs.due < today) { v -= 0.15; why.push({ t: `ripasso in ritardo (${s.title})`, bad: true }); }
      const vh = s.vivaHist || [];
      const lv = vh[vh.length - 1];
      if (lv) { v += lv.v >= 24 ? 0.2 : lv.v < 18 ? -0.2 : 0.05; why.push({ t: `all’interrogazione ${lv.v}/30`, bad: lv.v < 18 }); }
      const cards = cardsOfSection(s.id);
      if (cards.length) {
        const fresh = cards.filter(c => !c.srs || c.srs.state === 'new').length;
        if (fresh / cards.length > 0.5) { v -= 0.1; why.push({ t: `${fresh} flashcard mai fatte`, bad: true }); }
      }
      r = Math.max(r, Math.min(1, Math.max(0, v)));
    }
  });
  if (!secs.length) why.unshift({ t: 'nessuna sezione collegata', bad: true });
  else if (!known && !restudy) why.unshift({ t: 'mai studiata', bad: true });
  const ok = x.stats?.ok || 0, ko = x.stats?.ko || 0;
  if (ok + ko) {
    const ratio = ok / (ok + ko);
    r = known ? r * 0.6 + ratio * 0.4 : Math.max(r, ratio * 0.6);
    why.push({ t: ko > ok ? `la sbagli (✓${ok} ✗${ko})` : `la sai (✓${ok} ✗${ko})`, bad: ko > ok });
  }
  if (restudy) {
    why.unshift({ t: '↺ da ristudiare', bad: true });
    return { r: 0.08, why, known: false, restudy: true };
  }
  return { r: Math.max(0, Math.min(1, r)), why, known: known || ok + ko > 0, restudy: false };
}
function eqPriorities(key) {
  const st = eqStructOf(key);
  const w = eqWeightFn(key);
  const qs = eqOfSubj(key).filter(x => !st || st.map?.[eqCat(x)] !== 'off');
  const maxW = Math.max(1, ...qs.map(w));
  return qs.map(x => {
    const g = eqGuessSecs(x);
    const rd = eqReadiness(x, g.secs);
    const imp = w(x) / maxW;
    return { x, secs: g.secs, guessed: g.guessed, ...rd, imp, p: imp * (1 - rd.r) + (rd.restudy ? 0.05 : 0) };
  }).sort((a, b) => b.p - a.p || eqFreq(b.x) - eqFreq(a.x));
}

// v5.33: segna uno o più argomenti come “Da ristudiare da capo” (o toglie il contrassegno),
// azzerando il registro del piano di preparazione e opzionalmente rimettendo le sezioni collegate in ripasso oggi
async function eqSetRestudy(key, items, on, { pinToday = false, resetSections = false } = {}) {
  const list = (Array.isArray(items) ? items : [items]).filter(Boolean);
  if (!list.length) return null;
  const now = Date.now();
  const today = todayStr();
  const snapItems = list.map(x => ({ x, prev: x.restudy || 0 }));
  const prep = eqPrepOf(key);
  const prevPlan = prep && prep.plan ? JSON.parse(JSON.stringify(prep.plan)) : null;
  const snapSecs = [];
  const changedLinks = [];
  const changedSecs = [];

  for (const x of list) {
    if (on) x.restudy = now;
    else delete x.restudy;
    x.updated = now;
    changedLinks.push(x);
  }
  if (on && prep) {
    prep.plan = prep.plan || {};
    const log = prep.plan.log = prep.plan.log || {};
    const away = prep.plan.away = prep.plan.away || {};
    const pins = prep.plan.pins = prep.plan.pins || {};
    for (const x of list) {
      delete log[x.id];
      delete away[x.id];
      if (pinToday) pins[x.id] = today;
    }
    prep.updated = now;
    changedLinks.push(prep);
  }
  if (on && resetSections) {
    const seen = new Set();
    for (const x of list) {
      for (const s of eqGuessSecs(x).secs) {
        if (!s || s.studyhub || seen.has(s.id)) continue;
        seen.add(s.id);
        snapSecs.push({ s, prevSrs: s.srs ? JSON.parse(JSON.stringify(s.srs)) : null });
        const cur = s.srs || newSrs();
        const nextSrsObj = { ...newSrs(), ...cur, due: today, interval: 0, reps: 0 };
        delete nextSrsObj.fsrs;
        s.srs = nextSrsObj;
        s.updated = now;
        changedSecs.push(s);
      }
    }
  }
  if (changedLinks.length) await DB.bulkPut('links', changedLinks);
  if (changedSecs.length) {
    await DB.bulkPut('sections', changedSecs);
    updateBadge();
  }
  if (changedLinks.length || changedSecs.length) scheduleSync();

  const undo = async () => {
    const uNow = Date.now();
    const uLinks = [];
    for (const { x, prev } of snapItems) {
      if (prev) x.restudy = prev; else delete x.restudy;
      x.updated = uNow;
      uLinks.push(x);
    }
    if (prep && prevPlan !== null) {
      prep.plan = prevPlan;
      prep.updated = uNow;
      uLinks.push(prep);
    }
    if (uLinks.length) await DB.bulkPut('links', uLinks);
    if (snapSecs.length) {
      const uSecs = [];
      for (const { s, prevSrs } of snapSecs) {
        if (prevSrs) s.srs = prevSrs; else delete s.srs;
        s.updated = uNow;
        uSecs.push(s);
      }
      await DB.bulkPut('sections', uSecs);
      updateBadge();
    }
    scheduleSync();
  };
  return { count: list.length, secsReset: changedSecs.length, undo };
}

// v5.33: selettore rapido (anche per intera categoria) per segnare più argomenti “Da ristudiare” in un colpo
function prepRestudySheet(key, list) {
  return new Promise(resolve => {
    const cats = [...new Set(list.map(o => eqCat(o.x)))].sort((a, b) => a.localeCompare(b, 'it'));
    const picked = new Set(list.filter(o => o.restudy).map(o => o.x.id));
    const initiallyOn = new Set(picked);
    const hasPlan = !!(eqPrepOf(key)?.date);
    let catFilter = '';
    const sh = openSheet(`
      <h2>↺ Segna argomenti da ristudiare</h2>
      <p class="sheet-sub">Seleziona gli argomenti che pensavi di aver studiato ma non ricordi bene: salgono subito in cima alle priorità e rientrano nel piano come <b>Da ristudiare da capo</b> (con ripassi a 1, 3, 7 e 14 giorni).</p>
      <div class="eq-filters" style="margin:6px 0 8px">
        <input type="search" class="input" id="prQ" placeholder="Cerca argomento o sezione…" aria-label="Cerca argomento">
        ${cats.length > 1 ? `<select class="input" id="prCat" aria-label="Filtra per categoria"><option value="">Tutte le categorie</option>${cats.map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join('')}</select>` : ''}
      </div>
      <div class="inline" style="margin:0 0 8px">
        <button type="button" class="btn sm ghost" data-prs="vis-on">Spunta visibili</button>
        <button type="button" class="btn sm ghost" data-prs="vis-off">Togli visibili</button>
        <span class="muted-inline" id="prCnt" style="margin-left:auto"></span>
      </div>
      <ul class="cand pick-list pr-list" id="prList"></ul>
      <div class="pr-opts">
        ${hasPlan ? '<label class="check"><input type="checkbox" id="prPinToday"><span>Metti i nuovi selezionati direttamente su <b>Oggi</b> nel piano</span></label>' : ''}
        <label class="check"><input type="checkbox" id="prResetSecs"><span>Rimetti in ripasso oggi anche le <b>sezioni collegate</b> nel Notebook</span></label>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn ghost" data-prs="no">Annulla</button>
        <button type="button" class="btn primary" data-prs="ok">Applica</button>
      </div>`, { label: 'Segna argomenti da ristudiare', onClose: v => resolve(v || null) });

    const listEl = $('#prList', sh.el);
    const cntEl = $('#prCnt', sh.el);
    const visibleItems = () => {
      const q = ($('#prQ', sh.el)?.value || '').trim();
      return list.filter(o => (!catFilter || eqCat(o.x) === catFilter) && (!q || matchTokens(`${o.x.q} ${eqCat(o.x)} ${o.secs.map(s => s.title).join(' ')}`, q)));
    };
    const paintCnt = () => {
      cntEl.textContent = `${picked.size} ${picked.size === 1 ? 'selezionato' : 'selezionati'}`;
    };
    const draw = () => {
      const rows = visibleItems();
      listEl.innerHTML = rows.map(o => {
        const st = o.restudy ? '↺ già da ristudiare' : o.r >= 0.7 ? 'pronto' : o.known ? 'in ripasso' : 'mai studiato';
        return `<li><label class="check"><input type="checkbox" value="${o.x.id}" ${picked.has(o.x.id) ? 'checked' : ''}>
          <span><span class="cand-f"><span class="eq-n">${eqFreq(o.x)}×</span> ${esc(o.x.q)}</span>
          <span class="cand-b">${esc([eqCat(o.x) !== 'Senza categoria' ? eqCat(o.x) : '', st, o.secs.map(s => s.title).slice(0, 2).join(', ')].filter(Boolean).join(' · '))}</span></span>
        </label></li>`;
      }).join('') || '<li class="hint">Nessun argomento trovato.</li>';
      paintCnt();
    };
    draw();
    $('#prQ', sh.el)?.addEventListener('input', draw);
    $('#prCat', sh.el)?.addEventListener('change', e => { catFilter = e.target.value; draw(); });
    listEl.addEventListener('change', e => {
      const cb = e.target.closest('input[type="checkbox"]');
      if (!cb) return;
      if (cb.checked) picked.add(cb.value); else picked.delete(cb.value);
      paintCnt();
    });
    sh.el.addEventListener('click', async e => {
      const b = e.target.closest('[data-prs]');
      if (!b) return;
      const a = b.dataset.prs;
      if (a === 'no') { sh.close(null); return; }
      if (a === 'vis-on' || a === 'vis-off') {
        visibleItems().forEach(o => { if (a === 'vis-on') picked.add(o.x.id); else picked.delete(o.x.id); });
        draw();
        return;
      }
      if (a === 'ok') {
        const toAdd = list.filter(o => picked.has(o.x.id) && !initiallyOn.has(o.x.id)).map(o => o.x);
        const toRem = list.filter(o => !picked.has(o.x.id) && initiallyOn.has(o.x.id)).map(o => o.x);
        const pinToday = !!$('#prPinToday', sh.el)?.checked;
        const resetSections = !!$('#prResetSecs', sh.el)?.checked;
        if (!toAdd.length && !toRem.length) { sh.close(null); return; }
        let resAdd = null, resRem = null;
        if (toAdd.length) resAdd = await eqSetRestudy(key, toAdd, true, { pinToday, resetSections });
        if (toRem.length) resRem = await eqSetRestudy(key, toRem, false);
        sh.close({ added: toAdd.length, removed: toRem.length, secsReset: resAdd?.secsReset || 0, resAdd, resRem });
      }
    });
  });
}
/* ---------- v5.17: Tutti gli esami insieme ----------
   Nella Preparazione, la scheda “Tutti gli esami”: giorno per giorno, il lavoro
   di tutti i piani degli esami che hanno una data, sommato (un colore per materia),
   con i giorni degli esami segnati. I piani restano separati: si spunta e si
   sposta da quello di ogni materia. */
const prepAll = { on: false, tab: 'one', i: 0 };
const prepDb = { mode: 'qs', q: '', prof: '', year: '', cat: '', filter: 'all', sort: 'recent' };

// v5.31: box richiudibile con le domande vere e proprie dal database (Telegram) sotto ogni argomento
function prepRealQsHtml(x, { compact = false } = {}) {
  const occs = eqRealOccs(x);
  if (!occs.length) return '';
  const vars = eqVariants(x);
  const firstVar = vars.find(v => foldAccents(v) !== foldAccents(x.q)) || '';
  const hasReal = occs.some(o => o.text || o.date || o.src || o.prof);
  if (!hasReal) return '';
  return `<details class="prep-real-box${compact ? ' is-compact' : ''}">
    <summary>💬 Domande reali (${occs.length})${firstVar ? ` <span class="prep-real-prev">· “${esc(firstVar.slice(0, 72))}${firstVar.length > 72 ? '…' : ''}”</span>` : ''}</summary>
    <ul class="prep-real-list">${occs.map(o => {
      const meta = [
        o.date ? `📅 ${eqDateIt(o.date)}` : (o.year ? `📅 ${o.year}` : ''),
        o.prof ? `👤 ${o.prof}` : '',
        o.src ? `💬 ${o.src}` : ''
      ].filter(Boolean).join(' · ');
      return `<li>
        <span class="prep-real-q">“${esc(o.text || x.q)}”</span>
        ${meta ? `<span class="prep-real-m">${esc(meta)}</span>` : ''}
      </li>`;
    }).join('')}</ul>
    ${x.a ? `<div class="prep-real-a"><b>Traccia:</b> ${esc(x.a.slice(0, 260))}${x.a.length > 260 ? '…' : ''}</div>` : ''}
  </details>`;
}

// v5.31: scheda "Domande reali" dentro Preparazione all'esame — mostra tutte le domande vere e proprie dei database caricati (es. Telegram)
function prepDbHtml(key, list, plan) {
  const qs = eqOfSubj(key);
  const byId = new Map(list.map(o => [o.x.id, o]));
  const todayIds = new Set((plan && plan.plan[0] ? plan.plan[0].items : []).filter(it => it.o).map(it => it.o.x.id));
  const profs = [...new Set(qs.flatMap(x => (x.occ || []).map(o => o.prof)).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'it'));
  const years = [...new Set(qs.flatMap(x => (x.occ || []).map(eqYear)).filter(Boolean))].sort().reverse();
  const cats = [...new Set(qs.map(eqCat))].sort((a, b) => a.localeCompare(b, 'it'));
  if (prepDb.prof && !profs.includes(prepDb.prof)) prepDb.prof = '';
  if (prepDb.year && !years.includes(prepDb.year)) prepDb.year = '';
  if (prepDb.cat && !cats.includes(prepDb.cat)) prepDb.cat = '';

  const allOccs = [];
  qs.forEach(x => {
    const oItem = byId.get(x.id) || { x, secs: eqGuessSecs(x).secs, guessed: !eqHasLinkedSec(x) };
    const linked = eqHasLinkedSec(x);
    const occs = eqRealOccs(x);
    const arr = occs.length ? occs : [{ text: x.q, date: '', year: '', prof: '', src: '' }];
    arr.forEach(occ => {
      allOccs.push({
        x, oItem, linked,
        text: String(occ.text || '').trim() || x.q,
        date: occ.date || '',
        year: eqYear(occ) || '',
        prof: occ.prof || '',
        src: occ.src || '',
        inToday: todayIds.has(x.id)
      });
    });
  });

  const exams = eqRealExams(key);
  const toks = foldAccents(prepDb.q).split(/\s+/).filter(Boolean);
  const matchTxt = s => !toks.length || toks.every(t => foldAccents(s).includes(t));

  let bodyHtml = '';
  if (prepDb.mode === 'exams') {
    const filteredExams = exams.filter(ex => {
      const okItems = ex.items.filter(it => {
        if (prepDb.cat && eqCat(it.x) !== prepDb.cat) return false;
        if (prepDb.filter === 'today' && !todayIds.has(it.x.id)) return false;
        if (prepDb.filter === 'unlinked' && eqHasLinkedSec(it.x)) return false;
        if (prepDb.filter === 'restudy' && !isEqRestudy(it.x)) return false;
        if (prepDb.prof && !(it.x.occ || []).some(o => o.prof === prepDb.prof && o.date === ex.date && foldAccents(o.src || '') === foldAccents(ex.src))) return false;
        return true;
      });
      if (!okItems.length) return false;
      if (prepDb.year && !(ex.date || '').startsWith(prepDb.year)) return false;
      return matchTxt(`${ex.src} ${ex.date} ${okItems.map(i => `${i.text} ${i.x.q} ${eqCat(i.x)}`).join(' ')}`);
    });
    bodyHtml = filteredExams.length
      ? `<p class="hint">${filteredExams.length} ${filteredExams.length === 1 ? 'appello / racconto trovato' : 'appelli / racconti trovati'} dal database (raggruppati per data e studente).</p>
        <div class="pdb-exams">${filteredExams.slice(0, 150).map(ex => {
          const exProfs = [...new Set(ex.items.flatMap(it => (it.x.occ || []).filter(o => o.date === ex.date && foldAccents(o.src || '') === foldAccents(ex.src)).map(o => o.prof)).filter(Boolean))];
          return `<article class="pdb-exam">
            <header class="pdb-exam-h">
              <b>📅 ${esc(eqDateIt(ex.date))}</b>
              <span>💬 ${esc(ex.src)}</span>
              ${exProfs.length ? `<span class="muted-inline">👤 ${esc(exProfs.join(', '))}</span>` : ''}
              <span class="pill soft">${ex.items.length} ${ex.items.length === 1 ? 'domanda' : 'domande'}</span>
            </header>
            <ol class="pdb-exam-qs">${ex.items.map(it => {
              const oItem = byId.get(it.x.id) || { x: it.x, secs: eqGuessSecs(it.x).secs, guessed: !eqHasLinkedSec(it.x) };
              const linked = eqHasLinkedSec(it.x);
              const qTxt = (it.text || '').trim() || it.x.q;
              const diffTopic = foldAccents(qTxt) !== foldAccents(it.x.q);
              return `<li>
                <div class="pdb-eq-main">
                  <p class="pdb-q">“${esc(qTxt)}”</p>
                  <p class="pdb-sub">
                    ${diffTopic ? `<span>Argomento: <b>${esc(it.x.q)}</b></span>` : ''}
                    ${eqCat(it.x) !== 'Senza categoria' ? `<span>${esc(eqCat(it.x))}</span>` : ''}
                    ${!linked ? '<span class="eq-nosec-tag">⚠ senza sezione</span>' : ''}
                    ${oItem.secs.length ? eqOpenBtn(oItem.secs, '📖 ') : ''}
                  </p>
                </div>
                <div class="pdb-acts">
                  <a class="btn sm ghost" href="#/viva/examq/${it.x.id}">Interrogami</a>
                  <button type="button" class="btn sm ghost" data-prep-edit="${it.x.id}" title="Modifica domanda e collega sezione">✎</button>
                </div>
              </li>`;
            }).join('')}</ol>
          </article>`;
        }).join('')}</div>`
      : `<div class="empty"><p>${exams.length ? 'Nessun appello corrisponde ai filtri scelti.' : 'Nel database importato non ci sono ancora date + studente per raggruppare per singolo appello: usa la vista “Per domanda”.'}</p></div>`;
  } else {
    const filtered = allOccs.filter(it => {
      if (prepDb.prof && it.prof !== prepDb.prof) return false;
      if (prepDb.year && it.year !== prepDb.year) return false;
      if (prepDb.cat && eqCat(it.x) !== prepDb.cat) return false;
      if (prepDb.filter === 'today' && !it.inToday) return false;
      if (prepDb.filter === 'unlinked' && it.linked) return false;
      if (prepDb.filter === 'restudy' && !isEqRestudy(it.x)) return false;
      return matchTxt(`${it.text} ${it.x.q} ${it.x.a || ''} ${it.prof} ${it.src} ${it.date} ${eqCat(it.x)} ${it.oItem.secs.map(s => s.title).join(' ')}`);
    });
    if (prepDb.sort === 'freq') {
      filtered.sort((a, b) => eqFreq(b.x) - eqFreq(a.x) || (b.date || b.year).localeCompare(a.date || a.year));
    } else {
      filtered.sort((a, b) => (b.date || b.year).localeCompare(a.date || a.year) || eqFreq(b.x) - eqFreq(a.x));
    }
    bodyHtml = filtered.length
      ? `<p class="hint">Mostro ${Math.min(filtered.length, 250)} di <strong>${filtered.length}</strong> domande reali dal database${filtered.length > 250 ? ' (usa la ricerca o i filtri per restringere)' : ''}.</p>
        <ul class="pdb-list">${filtered.slice(0, 250).map(it => {
          const diffTopic = foldAccents(it.text) !== foldAccents(it.x.q);
          const meta = [
            it.date ? `📅 ${eqDateIt(it.date)}` : (it.year ? `📅 ${it.year}` : ''),
            it.prof ? `👤 ${it.prof}` : '',
            it.src ? `💬 ${it.src}` : '',
            eqCat(it.x) !== 'Senza categoria' ? eqCat(it.x) : ''
          ].filter(Boolean);
          return `<li class="pdb-card${!it.linked ? ' is-unlinked' : ''}">
            <div class="pdb-card-main">
              <p class="pdb-q">“${esc(it.text)}”</p>
              <p class="pdb-meta">
                <span class="eq-n" title="Volte che è uscito questo argomento">${eqFreq(it.x)}×</span>
                ${diffTopic ? `<span class="pdb-topic">Argomento: <b>${esc(it.x.q)}</b></span>` : ''}
                ${meta.map(m => `<span>${esc(m)}</span>`).join('')}
                ${it.inToday ? '<span class="pill soft">📅 Oggi nel piano</span>' : ''}
                ${isEqRestudy(it.x) ? '<span class="eq-restudy-tag">↺ da ristudiare</span>' : ''}
                ${!it.linked ? '<span class="eq-nosec-tag">⚠ senza sezione</span>' : ''}
              </p>
              ${it.oItem.secs.length ? `<p class="prep-secs">${eqOpenBtn(it.oItem.secs, '📖 ')}${it.oItem.guessed ? ' <small class="muted-inline">(trovata dal titolo)</small>' : ''}</p>` : ''}
              ${it.x.a ? `<p class="pdb-ans"><b>Traccia:</b> ${esc(it.x.a.slice(0, 220))}${it.x.a.length > 220 ? '…' : ''}</p>` : ''}
            </div>
            <div class="pdb-acts">
              <button type="button" class="btn sm ${isEqRestudy(it.x) ? 'restudy-on' : 'ghost'}" data-prep-restudy="${it.x.id}" aria-pressed="${isEqRestudy(it.x)}" title="${isEqRestudy(it.x) ? 'Togli da “Da ristudiare”' : 'Segna come Da ristudiare da capo'}">↺${isEqRestudy(it.x) ? ' Da ristudiare' : ' Ristudia'}</button>
              <a class="btn sm ghost" href="#/viva/examq/${it.x.id}" title="Fatti interrogare su questa domanda">Interrogami</a>
              <button type="button" class="btn sm ghost" data-prep-edit="${it.x.id}" title="Modifica domanda o collega sezione">✎</button>
            </div>
          </li>`;
        }).join('')}</ul>`
      : '<div class="empty"><p>Nessuna domanda del database corrisponde ai filtri scelti.</p></div>';
  }

  return `<section class="pdb-sec" aria-label="Domande reali dal database">
    <div class="pdb-head">
      <div>
        <h2>💬 Domande vere dal database (${allOccs.length})</h2>
        <p class="hint">Le formulazioni originali raccolte nei file caricati (es. da Telegram), con data, docente, studente e sezione collegata.</p>
      </div>
      <div class="seg sm" role="tablist" aria-label="Vista database">
        <button type="button" role="tab" data-pdb-mode="qs" aria-selected="${prepDb.mode === 'qs'}">Per domanda (${allOccs.length})</button>
        <button type="button" role="tab" data-pdb-mode="exams" aria-selected="${prepDb.mode === 'exams'}">Per appello (${exams.length})</button>
      </div>
    </div>
    <div class="pdb-tools">
      <input type="search" class="input search" id="pdbQ" placeholder="Cerca nel testo reale delle domande, docente, studente, argomento…" value="${esc(prepDb.q)}" aria-label="Cerca nelle domande reali">
      <div class="pdb-chips" role="group" aria-label="Filtri rapidi">
        <button type="button" class="sf-chip${prepDb.filter === 'all' ? ' on' : ''}" data-pdb-flt="all">Tutte (${allOccs.length})</button>
        ${todayIds.size ? `<button type="button" class="sf-chip${prepDb.filter === 'today' ? ' on' : ''}" data-pdb-flt="today">📅 Oggi nel piano (${allOccs.filter(i => i.inToday).length})</button>` : ''}
        ${allOccs.some(i => isEqRestudy(i.x)) ? `<button type="button" class="sf-chip${prepDb.filter === 'restudy' ? ' on' : ''}" data-pdb-flt="restudy">↺ Da ristudiare (${allOccs.filter(i => isEqRestudy(i.x)).length})</button>` : ''}
        ${allOccs.some(i => !i.linked) ? `<button type="button" class="sf-chip${prepDb.filter === 'unlinked' ? ' on' : ''}" data-pdb-flt="unlinked">⚠ Senza sezione (${allOccs.filter(i => !i.linked).length})</button>` : ''}
      </div>
      <div class="eq-filters">
        ${cats.length > 1 ? `<select class="input" id="pdbCat" aria-label="Categoria"><option value="">Tutte le categorie</option>${cats.map(c => `<option ${prepDb.cat === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>` : ''}
        ${profs.length > 1 ? `<select class="input" id="pdbProf" aria-label="Docente"><option value="">Tutti i docenti</option>${profs.map(p => `<option ${prepDb.prof === p ? 'selected' : ''}>${esc(p)}</option>`).join('')}</select>` : ''}
        ${years.length ? `<select class="input" id="pdbYear" aria-label="Anno"><option value="">Tutti gli anni</option>${years.map(y => `<option ${prepDb.year === y ? 'selected' : ''}>${esc(y)}</option>`).join('')}</select>` : ''}
        ${prepDb.mode === 'qs' ? `<select class="input" id="pdbSort" aria-label="Ordine"><option value="recent" ${prepDb.sort === 'recent' ? 'selected' : ''}>Più recenti prima</option><option value="freq" ${prepDb.sort === 'freq' ? 'selected' : ''}>Argomenti più frequenti</option></select>` : ''}
      </div>
    </div>
    ${bodyHtml}
  </section>`;
}
function prepAllData() {
  const today = todayStr();
  const keys = [...new Set(examQs().map(eqSubjKey))];
  const rows = keys.map(k => ({ key: k, name: eqSubjLabel(k), prep: eqPrepOf(k) }));
  const dated = rows.filter(r => r.prep && r.prep.date && r.prep.date >= today).sort((a, b) => a.prep.date.localeCompare(b.prep.date) || a.name.localeCompare(b.name, 'it'));
  const undated = rows.filter(r => !r.prep || !r.prep.date).sort((a, b) => a.name.localeCompare(b.name, 'it'));
  dated.forEach((r, n) => {
    r.c = n % 6;
    r.days = dayDiff(today, r.prep.date);
    r.pl = r.days > 0 ? planOfPrep(r.prep) : null;
  });
  const span = dated.length ? Math.max(...dated.map(r => r.days)) + 1 : 0;
  const days = Array.from({ length: span }, (_, i) => ({ i, date: addDays(today, i), parts: [], exams: dated.filter(r => r.days === i) }));
  dated.forEach(r => (r.pl ? r.pl.plan : []).forEach(p => { if (days[p.i] && (p.items.length || p.load)) days[p.i].parts.push({ r, p }); }));
  days.forEach(d => {
    d.load = d.parts.reduce((a, x) => a + x.p.load, 0);
    const its = d.parts.flatMap(x => x.p.items);
    d.nNew = its.filter(it => it.type === 'new').length;
    d.nRev = its.filter(it => it.type === 'rev' || it.type === 'weak' || it.type === 'ol').length;
    d.nSim = its.filter(it => it.type === 'sim').length;
  });
  // giornata piena: più esami insieme e molto sopra una tua giornata normale (la mediana dei giorni con lavoro)
  const loads = days.map(d => d.load).filter(v => v > 0).sort((a, b) => a - b);
  const med = loads.length ? loads[Math.floor(loads.length / 2)] : 0;
  days.forEach(d => { d.heavy = med > 0 && d.parts.length > 1 && d.load >= med * 1.5; });
  return { dated, undated, days, maxLoad: Math.max(1, ...days.map(d => d.load)) };
}
function prepAllHtml(key) {
  const D = prepAllData();
  const when = r => (r.days === 0 ? 'oggi' : r.days === 1 ? 'domani' : `tra ${r.days} giorni`);
  const undated = D.undated.length ? `<p class="hint">Senza data: ${D.undated.map(r => `<a href="#/examq/prep/${encodeURIComponent(r.key)}" data-pa-open="1">${esc(r.name)}</a>`).join(', ')}. Mettila nella loro Preparazione per vederli qui.</p>` : '';
  if (!D.dated.length) return `<section class="plan pa-sec"><h2>Tutti gli esami insieme</h2><p class="hint">Nessun esame ha ancora una data. Mettila nella Preparazione di ogni materia: qui vedrai il lavoro di tutti, giorno per giorno.</p>${undated}</section>`;
  if (prepAll.i >= D.days.length) prepAll.i = 0;
  const sel = D.days[prepAll.i];
  const strip = D.days.map(d => `
    <button type="button" class="plan-day pa-day ${d.i === sel.i ? 'sel' : ''} ${d.i === 0 ? 'today' : ''} ${d.exams.length ? 'exam' : ''} ${d.heavy ? 'heavy' : ''}" data-pa-day="${d.i}" aria-pressed="${d.i === sel.i}">
      <b>${esc(planDayLabel(d.date, d.i))}</b>
      <span class="pa-bar" aria-hidden="true">${d.parts.map(x => `<i class="pa-c${x.r.c}" style="width:${Math.max(3, Math.round((x.p.load / D.maxLoad) * 100))}%"></i>`).join('')}</span>
      <small>${d.exams.length ? `🎓 ${esc(d.exams.map(r => r.name).join(', '))}` : !d.parts.length ? 'libero' : [d.nNew ? `${d.nNew} ${d.nNew === 1 ? 'nuovo' : 'nuovi'}` : '', d.nRev ? `${d.nRev} rip.` : '', d.nSim ? 'simulazione' : ''].filter(Boolean).join(' · ') || 'libero'}</small>
    </button>`).join('');
  const grp = x => {
    const r = x.r, p = x.p;
    const label = p.eve ? 'vigilia' : p.sim ? (p.noSim ? 'ripasso pre-esame' : 'simulazione') : p.pre ? 'ripasso pre-esame' : p.buf ? 'margine' : '';
    return `<div class="pa-grp pa-c${r.c}">
      <div class="pa-grp-h"><i class="pa-dot"></i><b>${esc(r.name)}</b>${label ? ` <span class="muted-inline">${label}</span>` : ''}
        <button class="btn sm ghost" type="button" data-pa-go="${encodeURIComponent(r.key)}" data-pa-i="${p.i}">Apri nel piano</button></div>
      ${p.items.length ? `<ul class="pa-items">${p.items.map(it => `<li class="${it.done ? 'done' : ''}"><span class="plan-kind ${it.restudy ? 'k-restudy' : it.type === 'new' ? 'k-new' : ''}">${it.restudy && it.type === 'new' ? 'Da ristudiare' : PLAN_KIND[it.type]}</span> ${it.type === 'sim' ? 'Esame orale completo' : esc(it.o.x.q)}${it.done ? ' ✓' : ''}</li>`).join('')}</ul>` : '<p class="hint">Niente in programma.</p>'}
    </div>`;
  };
  const selTitle = sel.i === 0 ? `Oggi, ${planLongLabel(sel.date)}` : sel.i === 1 ? `Domani, ${planLongLabel(sel.date)}` : planLongLabel(sel.date);
  return `<section class="plan pa-sec" aria-label="Tutti gli esami insieme">
    <div class="plan-head"><h2>Tutti gli esami insieme</h2>
      <p class="hint">Ogni barra somma il lavoro del giorno di tutti i piani, un colore per materia: gli argomenti nuovi (soprattutto i difficili) pesano di più, i ripassi poco. L’esame che viene prima ha la precedenza: i piani di quelli dopo mettono meno argomenti nuovi nei giorni già pieni e niente di nuovo nel giorno di un altro esame. Si spunta e si sposta dal piano di ciascuna materia.</p></div>
    <ul class="pa-exams">${D.dated.map(r => `<li class="pa-c${r.c} ${r.key === key ? 'cur' : ''}"><i class="pa-dot"></i><a href="#/examq/prep/${encodeURIComponent(r.key)}" data-pa-open="1">${esc(r.name)}</a> <span class="muted-inline">${when(r)}, ${esc(eqDateIt(r.prep.date))}</span></li>`).join('')}</ul>
    ${undated}
    <div class="plan-strip pa-strip">${strip}</div>
    <div class="plan-sel">
      <p class="plan-title"><b>${esc(selTitle)}</b></p>
      ${sel.exams.length ? `<p class="pa-examday">🎓 ${sel.exams.map(r => `Esame di <b>${esc(r.name)}</b>`).join(' · ')}</p>` : ''}
      ${sel.heavy ? `<p class="hint warn-hint">Giornata più piena del solito: ${sel.parts.length} esami insieme. Se ti pesa, ${sel.i === 0 ? 'usa ⏭ Rimanda o ' : ''}sposta qualche argomento nuovo con ↔ Cambia, dal piano di una materia.</p>` : ''}
      ${sel.parts.length ? sel.parts.map(grp).join('') : sel.exams.length ? '' : '<p class="hint">Niente in programma: giornata libera.</p>'}
    </div>
  </section>`;
}
function viewExamPrep(key) {
  if (!key || !eqOfSubj(key).length) { setView('<div class="empty"><p>Nessuna domanda per questa materia.</p><a class="btn primary" href="#/examq">Domande d’esame</a></div>'); return; }
  const lvl = o => (o.r >= 0.7 ? 'ok' : o.r >= 0.4 ? 'mid' : 'ko');
  let showAll = false;
  let listFilter = 'all'; // 'all' | 'restudy' | 'nosec'
  if (prepAll.on) prepAll.tab = 'all';
  const render = () => {
    const prep = eqPrepOf(key);
    const date = prep?.date || '';
    const days = date ? dayDiff(todayStr(), date) : null;
    const list = eqPriorities(key);
    const restudyAll = list.filter(o => o.restudy);
    const ready = list.filter(o => o.r >= 0.7).length;
    const never = list.filter(o => !o.known && !o.restudy && o.secs.length).length;
    const nosec = list.filter(o => !o.known && !o.restudy && !o.secs.length).length;
    const noSecAll = list.filter(o => !o.secs.length);
    const noLinkAll = list.filter(o => !eqHasLinkedSec(o.x));
    const onlyGuessedCount = Math.max(0, noLinkAll.length - noSecAll.length);
    const totalRealQs = eqOfSubj(key).reduce((a, x) => a + eqFreq(x), 0);
    const todo = list.length - ready;
    const perDay = days && days > 0 ? Math.ceil(todo / Math.max(1, days - Math.min(3, Math.floor(days / 5)))) : 0;
    const diffMap = eqDiffMap(list);
    const diffSuggAll = list.filter(o => diffMap.get(o.x.id)?.suggest);
    if (listFilter === 'restudy' && !restudyAll.length) listFilter = 'all';
    if (listFilter === 'nosec' && !noLinkAll.length) listFilter = 'all';
    if (listFilter === 'diffSugg' && !diffSuggAll.length) listFilter = 'all';
    const tab = prepAll.tab || 'one';
    const filteredList = listFilter === 'restudy' ? restudyAll : listFilter === 'nosec' ? noLinkAll : listFilter === 'diffSugg' ? diffSuggAll : list;
    const shown = showAll ? filteredList : filteredList.slice(0, 40);
    const plan = eqStudyPlan(list, prep);
    const pd = plan ? plan.perDay : perDay;
    // v4.72: il ritmo di partenza, per capire quando sei rimasta indietro e usare un giorno di margine
    const pr = eqPrepOf(key);
    if (plan && pr && plan.bufOn && plan.capBase > 0 && (!pr.plan || pr.plan.rateFor !== pr.date || pr.plan.rateN !== list.length || !pr.plan.rate)) planSave(key, p2 => { p2.rate = Math.round(plan.capBase * 10000) / 10000; p2.rateFor = pr.date; p2.rateN = list.length; });
    const ledeTxt = tab === 'all'
      ? 'Il lavoro di tutti gli esami con una data, giorno per giorno.'
      : tab === 'db'
        ? `${esc(eqSubjLabel(key))}: tutte le domande vere e proprie dai database caricati (es. Telegram), per singola formulazione o per appello.`
        : `${esc(eqSubjLabel(key))}: gli argomenti che escono di più, a partire da quelli su cui sei più indietro.`;
    setView(`
      <div class="back-row"><a class="back" href="#/examq">Domande d’esame</a></div>
      <header class="page-head"><div><h1>Preparazione all’esame</h1><p class="lede">${ledeTxt}</p></div>
        <div class="inline"><a class="btn primary" href="#/viva/exam/${encodeURIComponent(key)}">Esame orale</a><button class="btn" type="button" data-act="prep-diff-triage" title="Imposta rapidamente 🟢 Facile, 🟡 Media, 🔴 Difficile o Auto per ogni argomento o categoria">⚖ Difficoltà${diffSuggAll.length ? ` (${diffSuggAll.length})` : ''}</button><button class="btn" type="button" data-act="prep-restudy-pick" title="Scegli uno o più argomenti (o un’intera categoria) da ristudiare da capo">↺ Segna da ristudiare</button>${nbById(key) ? `<a class="btn ghost" href="#/graph/${key}">Mappa dei collegamenti</a>` : ''}<button class="btn ghost" type="button" data-act="prep-pack" title="Sezioni, scalette, flashcard e schemi da un file .json">Importa pacchetto</button></div></header>
      <div class="seg prep-tabs" role="tablist" aria-label="Quale vista">
        <button type="button" role="tab" data-prep-tab="one" aria-selected="${tab === 'one'}">${esc(eqSubjLabel(key))}</button>
        <button type="button" role="tab" data-prep-tab="db" aria-selected="${tab === 'db'}">💬 Domande reali (${totalRealQs})</button>
        <button type="button" role="tab" data-prep-tab="all" aria-selected="${tab === 'all'}">Tutti gli esami</button>
      </div>
      ${tab === 'all' ? prepAllHtml(key) : tab === 'db' ? prepDbHtml(key, list, plan) : `<div class="prep-top">
        <div class="prep-count ${days === null ? '' : days < 0 ? 'past' : days <= 7 ? 'near' : ''}">
          ${days === null ? '<b>?</b><span>Quando hai l’esame?</span>' : days < 0 ? `<b>✓</b><span>Esame del ${eqDateIt(date)} passato</span>` : days === 0 ? '<b>Oggi</b><span>In bocca al lupo!</span>' : `<b>${days}</b><span>${days === 1 ? 'giorno' : 'giorni'} all’esame del ${eqDateIt(date)}</span>`}
          <label class="field prep-date"><span>Data dell’esame</span><input class="input" type="date" id="prepDate" value="${esc(date)}"></label>
        </div>
        <ul class="prep-stats">
          <li><b>${ready}</b> ${ready === 1 ? 'argomento pronto' : 'argomenti pronti'}</li>
          <li><b>${Math.max(0, todo - never - nosec - restudyAll.length)}</b> da rivedere</li>
          ${restudyAll.length ? `<li class="prep-stat-restudy"><b>${restudyAll.length}</b> ${restudyAll.length === 1 ? 'argomento da ristudiare da capo' : 'argomenti da ristudiare da capo'}</li>` : ''}
          <li><b>${never}</b> ${never === 1 ? 'mai studiato' : 'mai studiati'}</li>
          ${noSecAll.length ? `<li><b>${noSecAll.length}</b> senza nessuna sezione collegata</li>` : ''}
          ${pd ? `<li class="prep-plan">Per arrivarci con qualche giorno di margine: circa <b>${pd}</b> ${pd === 1 ? 'argomento' : 'argomenti'} al giorno${plan ? ': il piano qui sotto ti dice quali' : ', in quest’ordine'}.</li>` : ''}
        </ul>
      </div>
      ${diffSuggAll.length ? `
        <div class="eq-sugg-banner" role="status">
          <div class="eq-warn-txt">
            <strong>💡 ${diffSuggAll.length} ${diffSuggAll.length === 1 ? 'argomento potrebbe essere più difficile del previsto' : 'argomenti potrebbero essere più difficili del previsto'}</strong>
            <span>In base ai tuoi errori, voti o esitazioni recenti: puoi accettare il rialzo con un clic o ignorarlo (resterà come l’hai impostato tu).</span>
          </div>
          <div class="eq-warn-acts">
            <button type="button" class="btn sm ${listFilter === 'diffSugg' ? 'primary' : ''}" data-act="prep-diffsugg-flt">${listFilter === 'diffSugg' ? 'Mostra tutti' : `Vedi suggerimenti (${diffSuggAll.length})`}</button>
            <button type="button" class="btn sm ghost" data-act="prep-diff-triage">⚖ Apri Difficoltà</button>
          </div>
        </div>` : ''}
      ${restudyAll.length ? `
        <div class="eq-restudy-banner" role="status">
          <div class="eq-warn-txt">
            <strong>↺ ${restudyAll.length} ${restudyAll.length === 1 ? 'argomento segnato da ristudiare da capo' : 'argomenti segnati da ristudiare da capo'}</strong>
            <span>Sono stati rimessi in cima alle priorità e nel piano come studio completo (poi ripassi a 1, 3, 7 e 14 giorni).</span>
          </div>
          <div class="eq-warn-acts">
            <button type="button" class="btn sm ${listFilter === 'restudy' ? 'primary' : ''}" data-act="prep-restudy-flt">${listFilter === 'restudy' ? 'Mostra tutti' : `Vedi da ristudiare (${restudyAll.length})`}</button>
            <button type="button" class="btn sm ghost" data-act="prep-restudy-pick">↺ Gestisci elenco</button>
          </div>
        </div>` : ''}
      ${noLinkAll.length ? `
        <div class="eq-warn-banner" role="status">
          <div class="eq-warn-txt">
            <strong>${noSecAll.length ? `⚠ ${noSecAll.length} ${noSecAll.length === 1 ? 'domanda senza nessuna sezione collegata' : 'domande senza nessuna sezione collegata'}` : `ℹ ${onlyGuessedCount} ${onlyGuessedCount === 1 ? 'domanda abbinata solo dal titolo' : 'domande abbinate solo dal titolo'}`}</strong>
            <span>${noSecAll.length && onlyGuessedCount ? `Più altre ${onlyGuessedCount} abbinate solo dal titolo. ` : ''}Le sezioni archiviate vengono rimosse in automatico; collega quelle nuove con un clic.</span>
          </div>
          <div class="eq-warn-acts">
            <button type="button" class="btn sm ${listFilter === 'nosec' ? 'primary' : ''}" data-act="prep-nosec-tog">${listFilter === 'nosec' ? 'Mostra tutti gli argomenti' : `Vedi senza sezione (${noLinkAll.length})`}</button>
            <button type="button" class="btn sm ghost" data-act="prep-rescan">🔗 Riscansiona sezioni</button>
          </div>
        </div>` : ''}
      ${plan ? planHtml(key, plan) : days === null ? '<p class="hint plan-none">Metti la data dell’esame: ti preparo il piano giorno per giorno.</p>' : ''}
      ${plan ? `<h2 class="prep-h2">${listFilter === 'restudy' ? `Argomenti da ristudiare da capo (${restudyAll.length})` : listFilter === 'nosec' ? `Domande senza sezione collegata (${noLinkAll.length})` : listFilter === 'diffSugg' ? `Suggerimenti di difficoltà (${diffSuggAll.length})` : 'Tutti gli argomenti, per priorità'}</h2>` : ''}
      <p class="hint">La priorità mette insieme quanto esce un argomento (gli appelli dell’ultimo anno contano il doppio) e quanto sei indietro. Tocca <b>↺ Ristudia</b> su qualsiasi argomento (qui o nel piano) per rimetterlo da capo come da studiare, oppure <b>💬 Domande reali</b> per leggere il database Telegram.</p>
      <ol class="prep-list">${shown.map(o => `
        <li class="prep-row lv-${lvl(o)}${o.restudy ? ' is-restudy' : ''}">
          <span class="prep-bar" title="Pronta al ${Math.round(o.r * 100)}%"><i style="height:${Math.max(6, Math.round(o.r * 100))}%"></i></span>
          <div class="prep-main">
            <p class="prep-q"><span class="eq-n" title="Volte che è uscita">${eqFreq(o.x)}×</span> ${esc(o.x.q)} ${prepDiffBadgeHtml(o.x, diffMap.get(o.x.id))}</p>
            <p class="prep-why">${eqCat(o.x) !== 'Senza categoria' ? `<span class="muted-inline">${esc(eqCat(o.x))}</span> ` : ''}${o.why.map(w => `<span class="chip ${w.bad ? 'bad' : 'good'}">${esc(w.t)}</span>`).join(' ')}</p>
            ${o.secs.length ? `<p class="prep-secs">${eqOpenBtn(o.secs, '📖 ')}${o.guessed ? ' <small class="muted-inline">(trovata dal titolo)</small>' : ''}</p>` : ''}
            ${prepRealQsHtml(o.x)}
          </div>
          <div class="prep-acts">
            <button type="button" class="btn sm ${o.restudy ? 'restudy-on' : 'ghost'}" data-prep-restudy="${o.x.id}" aria-pressed="${!!o.restudy}" title="${o.restudy ? 'Segnato da ristudiare: tocca per toglierlo' : 'Segna come Da ristudiare da capo (torna in cima e riparte nel piano)'}">${o.restudy ? '↺ Da ristudiare' : '↺ Ristudia'}</button>
            <a class="btn sm" href="#/viva/examq/${o.x.id}" title="Il professore ti fa questa domanda">Interrogami</a>
            <button class="btn sm ${outlineOf(o.x) ? '' : 'ghost'}" type="button" data-prep-ol="${o.x.id}" title="La frase d’apertura e i punti nell’ordine in cui dirli">${outlineOf(o.x) ? 'Scaletta ✓' : 'Scaletta'}</button>
            <a class="btn sm ghost" href="#/scaletta/eq/${o.x.id}" title="Ripeti a voce seguendo solo la scaletta">▶ Ripeti</a>
            <button class="btn sm ghost" type="button" data-prep-edit="${o.x.id}" aria-label="Modifica la domanda e le sezioni collegate">✎</button>
          </div>
        </li>`).join('') || '<li class="hint">Nessun argomento in questa vista.</li>'}</ol>
      ${!showAll && filteredList.length > 40 ? `<button class="btn ghost" type="button" data-act="prep-all">Mostra tutti (${filteredList.length})</button>` : ''}`}`);
    on('[data-prep-tab]', 'click', e => {
      const nextTab = e.currentTarget.dataset.prepTab || 'one';
      if (nextTab === prepAll.tab) return;
      prepAll.tab = nextTab;
      prepAll.on = nextTab === 'all';
      render();
      pageScrollTo(0);
    });
    const handleRestudyClick = async (id, { pinToday = false } = {}) => {
      const x = examQs().find(r => r.id === id);
      if (!x) return;
      const turnOn = !isEqRestudy(x);
      const res = await eqSetRestudy(key, [x], turnOn, { pinToday });
      if (!res) return;
      const y = pageScrollY();
      render();
      pageScrollTo(y);
      toast(
        turnOn
          ? (pinToday ? `“${x.q.slice(0, 42)}” segnato da ristudiare su Oggi` : `“${x.q.slice(0, 42)}” segnato da ristudiare da capo`)
          : `“${x.q.slice(0, 42)}” tolto da “Da ristudiare”`,
        '',
        { label: 'Annulla', fn: async () => { await res.undo(); const yy = pageScrollY(); render(); pageScrollTo(yy); } }
      );
    };
    const handleDiffClick = async id => {
      const x = examQs().find(r => r.id === id);
      if (!x) return;
      const curAuto = (diffMap.get(id) || { d: 2 }).d;
      const prevDiff = x.diff || 0;
      const prevDismiss = x.diffDismissSig || '';
      let nextDiff = 0;
      if (!prevDiff) nextDiff = curAuto === 3 ? 1 : curAuto + 1;
      else if (prevDiff === 1) nextDiff = 2;
      else if (prevDiff === 2) nextDiff = 3;
      else nextDiff = 0;
      if (nextDiff) x.diff = nextDiff; else delete x.diff;
      delete x.diffDismissSig;
      await saveLink(x);
      const y = pageScrollY();
      render();
      pageScrollTo(y);
      const msg = nextDiff === 3
        ? '🔴 Difficoltà: difficile (più margine pre-esame e ripassi più fitti)'
        : nextDiff ? `${EQ_DIFF_DOT[nextDiff]} Difficoltà: ${EQ_DIFF[nextDiff]}` : 'Difficoltà: automatica (densità + andamento)';
      toast(msg, '', {
        label: 'Annulla',
        fn: async () => {
          if (prevDiff) x.diff = prevDiff; else delete x.diff;
          if (prevDismiss) x.diffDismissSig = prevDismiss; else delete x.diffDismissSig;
          await saveLink(x); const yy = pageScrollY(); render(); pageScrollTo(yy);
        }
      });
    };
    const handleDiffAccept = async (id, toLevel) => {
      const x = examQs().find(r => r.id === id);
      if (!x) return;
      const prevDiff = x.diff || 0;
      const prevDismiss = x.diffDismissSig || '';
      x.diff = Math.min(3, Math.max(1, +toLevel || 3));
      delete x.diffDismissSig;
      await saveLink(x);
      const y = pageScrollY();
      render();
      pageScrollTo(y);
      toast(`${EQ_DIFF_DOT[x.diff]} Aggiornato a ${EQ_DIFF[x.diff]}: piano e ripassi ricalcolati`, '', {
        label: 'Annulla',
        fn: async () => {
          if (prevDiff) x.diff = prevDiff; else delete x.diff;
          if (prevDismiss) x.diffDismissSig = prevDismiss; else delete x.diffDismissSig;
          await saveLink(x); const yy = pageScrollY(); render(); pageScrollTo(yy);
        }
      });
    };
    const handleDiffDismiss = async (id, sig) => {
      const x = examQs().find(r => r.id === id);
      if (!x) return;
      x.diffDismissSig = sig || '1';
      await saveLink(x);
      const y = pageScrollY();
      render();
      pageScrollTo(y);
      toast(`Ok, resta ${EQ_DIFF[+x.diff || 1]} (ti avviserò solo se compaiono nuovi errori)`);
    };
    on('[data-act="prep-diff-triage"]', 'click', async () => {
      const res = await prepDiffTriageSheet(key, list, diffMap);
      if (!res) return;
      const y = pageScrollY();
      render();
      pageScrollTo(y);
      toast(`Difficoltà aggiornata su ${res.count} ${res.count === 1 ? 'argomento' : 'argomenti'}`, '', {
        label: 'Annulla',
        fn: async () => { await res.undo(); const yy = pageScrollY(); render(); pageScrollTo(yy); }
      });
    });
    on('[data-act="prep-diffsugg-flt"]', 'click', () => {
      listFilter = listFilter === 'diffSugg' ? 'all' : 'diffSugg';
      showAll = listFilter !== 'all';
      render();
      if (listFilter === 'diffSugg') $('.prep-list')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    on('[data-act="prep-pack"]', 'click', () => eqImportPack(key));
    on('[data-act="prep-restudy-pick"]', 'click', async () => {
      const res = await prepRestudySheet(key, list);
      if (!res) return;
      const y = pageScrollY();
      render();
      pageScrollTo(y);
      const bits = [
        res.added ? `${res.added} ${res.added === 1 ? 'argomento segnato' : 'argomenti segnati'} da ristudiare` : '',
        res.removed ? `${res.removed} ${res.removed === 1 ? 'tolto' : 'tolti'}` : '',
        res.secsReset ? `${res.secsReset} ${res.secsReset === 1 ? 'sezione rimessa' : 'sezioni rimesse'} in ripasso oggi` : ''
      ].filter(Boolean).join(' · ');
      toast(bits || 'Elenco aggiornato', '', {
        label: 'Annulla',
        fn: async () => {
          if (res.resAdd) await res.resAdd.undo();
          if (res.resRem) await res.resRem.undo();
          const yy = pageScrollY(); render(); pageScrollTo(yy);
        }
      });
    });
    if (tab === 'all') {
      $('.pa-sec')?.addEventListener('click', e => {
        const d = e.target.closest('[data-pa-day]');
        if (d) {
          prepAll.i = +d.dataset.paDay;
          const y = pageScrollY();
          render();
          pageScrollTo(y);
          $('.pa-day.sel')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
          return;
        }
        // da un’altra materia o dal suo piano: si torna alla scheda della materia
        if (e.target.closest('[data-pa-open]')) { prepAll.on = false; prepAll.tab = 'one'; return; }
        const g = e.target.closest('[data-pa-go]');
        if (g) {
          const k = decodeURIComponent(g.dataset.paGo);
          prepAll.on = false;
          prepAll.tab = 'one';
          planSel.key = k;
          planSel.i = +g.dataset.paI;
          go(`#/examq/prep/${encodeURIComponent(k)}`);
          setTimeout(() => $('.plan-day.sel')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }), 150);
        }
      });
      return;
    }
    if (tab === 'db') {
      const rerenderKeepFocus = focusId => {
        const y = pageScrollY();
        render();
        pageScrollTo(y);
        if (focusId) {
          const el = $(`#${focusId}`);
          if (el) { el.focus(); try { el.setSelectionRange(el.value.length, el.value.length); } catch { /* niente */ } }
        }
      };
      on('[data-pdb-mode]', 'click', e => { prepDb.mode = e.currentTarget.dataset.pdbMode === 'exams' ? 'exams' : 'qs'; rerenderKeepFocus(); });
      on('[data-pdb-flt]', 'click', e => { prepDb.filter = e.currentTarget.dataset.pdbFlt || 'all'; rerenderKeepFocus(); });
      $('#pdbQ')?.addEventListener('input', e => { prepDb.q = e.target.value; rerenderKeepFocus('pdbQ'); });
      [['#pdbCat', 'cat'], ['#pdbProf', 'prof'], ['#pdbYear', 'year'], ['#pdbSort', 'sort']].forEach(([sel, k]) => $(sel)?.addEventListener('change', e => { prepDb[k] = e.target.value; rerenderKeepFocus(); }));
      $('.pdb-sec')?.addEventListener('click', async e => {
        const rs = e.target.closest('[data-prep-restudy]');
        if (rs) { await handleRestudyClick(rs.dataset.prepRestudy); return; }
        const b = e.target.closest('[data-prep-edit]');
        if (!b) return;
        const x = examQs().find(r => r.id === b.dataset.prepEdit);
        if (x && await eqSheet(x)) route();
      });
      return;
    }
    on('[data-act="prep-restudy-flt"]', 'click', () => {
      listFilter = listFilter === 'restudy' ? 'all' : 'restudy';
      showAll = listFilter !== 'all';
      render();
      if (listFilter === 'restudy') $('.prep-list')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    on('[data-act="prep-nosec-tog"]', 'click', () => {
      listFilter = listFilter === 'nosec' ? 'all' : 'nosec';
      showAll = listFilter !== 'all';
      render();
      if (listFilter === 'nosec') $('.prep-list')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    on('[data-act="prep-rescan"]', 'click', async () => {
      if (await eqRescanSheet(noLinkAll.map(o => o.x))) route();
    });
    $('#prepDate').addEventListener('change', async e => {
      const v = e.target.value;
      const rec = eqPrepOf(key) || { id: uid(), kind: 'examprep', notebookId: '_examprep', subjKey: key, created: Date.now() };
      rec.date = v;
      await saveLink(rec);
      route();
    });
    on('[data-act="prep-all"]', 'click', () => { showAll = true; render(); });
    const pl = $('.plan');
    if (pl) {
      pl.addEventListener('click', async e => {
        const d = e.target.closest('[data-plan-day]');
        if (d) {
          planSel.key = key;
          planSel.i = +d.dataset.planDay;
          const y = window.scrollY;
          render();
          window.scrollTo(0, y);
          $('.plan-day.sel')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
          return;
        }
        const ol = e.target.closest('[data-prep-ol]');
        if (ol) { const x = examQs().find(r => r.id === ol.dataset.prepOl); if (x && await outlineSheet(x)) { const y = pageScrollY(); render(); pageScrollTo(y); } return; }
        const rs = e.target.closest('[data-prep-restudy]');
        if (rs) {
          const canPinToday = !!(plan && plan.plan[0] && !plan.plan[0].sim && !plan.plan[0].eve && planSel.i === 0);
          await handleRestudyClick(rs.dataset.prepRestudy, { pinToday: canPinToday });
          return;
        }
        const daBtn = e.target.closest('[data-diff-accept]');
        if (daBtn) { const [id, to] = daBtn.dataset.diffAccept.split(':'); await handleDiffAccept(id, +to); return; }
        const ddBtn = e.target.closest('[data-diff-dismiss]');
        if (ddBtn) { await handleDiffDismiss(ddBtn.dataset.diffDismiss, ddBtn.dataset.diffSig); return; }
        const dfBtn = e.target.closest('[data-prep-diff]');
        if (dfBtn) { await handleDiffClick(dfBtn.dataset.prepDiff); return; }
        const ed = e.target.closest('[data-prep-edit]');
        if (ed) { const x = examQs().find(r => r.id === ed.dataset.prepEdit); if (x && await eqSheet(x)) route(); return; }
        const again = () => { const y = pageScrollY(); render(); pageScrollTo(y); };
        const advOne = e.target.closest('[data-plan-adv-one]');
        if (advOne) {
          const [tKind, qId] = advOne.dataset.planAdvOne.split(':');
          await planAdvanceOne(key, qId, tKind);
          planSel.key = key;
          planSel.i = 0;
          again();
          return;
        }
        const advDay = e.target.closest('[data-plan-adv-day]');
        if (advDay) {
          const idx = +advDay.dataset.planAdvDay;
          if (await planAdvanceDay(key, plan, idx)) {
            planSel.key = key;
            planSel.i = 0;
            again();
          }
          return;
        }
        const sw = e.target.closest('[data-plan-swap]');
        if (sw) { if (await planSwapFlow(key, list, sw.dataset.planSwap)) again(); return; }
        const ad = e.target.closest('[data-plan-add]');
        if (ad) { if (await planAddFlow(key, list, ad.dataset.planAdd)) again(); return; }
        const pa = e.target.closest('[data-plan-act]');
        if (pa) {
          if (pa.dataset.planAct === 'adv') {
            if (await planAdvanceFlow(key, plan)) { planSel.key = key; planSel.i = 0; again(); }
          }
          else if (pa.dataset.planAct === 'adv-undo') { await planAdvanceUndo(key); again(); }
          else if (pa.dataset.planAct === 'pp') { if (await planPostponeFlow(key)) again(); }
          else if (pa.dataset.planAct === 'pp-undo') { await planPostponeUndo(key); again(); }
          else if (pa.dataset.planAct === 'pre') {
            if (await planPreDaysFlow(key, plan)) again();
          }
          else if (pa.dataset.planAct === 'tog') {
            const on2 = eqPrepOf(key)?.plan?.together === false;
            await planSave(key, p2 => { if (on2) delete p2.together; else p2.together = false; });
            toast(on2 ? 'Il piano tiene conto degli esami che vengono prima' : 'Il piano va per conto suo, senza gli altri esami');
            again();
          }
          else if (pa.dataset.planAct === 'buf') {
            const on2 = !(eqPrepOf(key)?.plan?.buffer !== false);
            await planSave(key, p2 => { p2.buffer = on2; delete p2.rate; delete p2.rateFor; delete p2.rateN; });
            toast(on2 ? 'Giorni di margine attivi: uno ogni 5 giorni, senza argomenti nuovi' : 'Giorni di margine tolti');
            again();
          }
        }
      });
      pl.addEventListener('change', e => {
        const c = e.target.closest('[data-plan-chk]');
        if (!c) return;
        const y = pageScrollY();
        planToggle(key, c.dataset.planChk, () => { render(); pageScrollTo(y); });
      });
    }
    $('.prep-list')?.addEventListener('click', async e => {
      const daBtn = e.target.closest('[data-diff-accept]');
      if (daBtn) { const [id, to] = daBtn.dataset.diffAccept.split(':'); await handleDiffAccept(id, +to); return; }
      const ddBtn = e.target.closest('[data-diff-dismiss]');
      if (ddBtn) { await handleDiffDismiss(ddBtn.dataset.diffDismiss, ddBtn.dataset.diffSig); return; }
      const dfBtn = e.target.closest('[data-prep-diff]');
      if (dfBtn) { await handleDiffClick(dfBtn.dataset.prepDiff); return; }
      const rs = e.target.closest('[data-prep-restudy]');
      if (rs) { await handleRestudyClick(rs.dataset.prepRestudy); return; }
      const ol = e.target.closest('[data-prep-ol]');
      if (ol) { const x = examQs().find(r => r.id === ol.dataset.prepOl); if (x && await outlineSheet(x)) render(); return; }
      const b = e.target.closest('[data-prep-edit]');
      if (!b) return;
      const x = examQs().find(r => r.id === b.dataset.prepEdit);
      if (x && await eqSheet(x)) route();
    });
  };
  render();
}
// in cima alla pagina del notebook: quanto manca all’esame
function eqPrepBanner(nbId) {
  const p = eqPrepOf(nbId);
  if (!p || !p.date || !eqOfSubj(nbId).length) return '';
  const d = dayDiff(todayStr(), p.date);
  if (d < 0 || d > 60) return '';
  let todo = 0;
  try { const pl = d > 0 ? eqStudyPlan(eqPriorities(nbId), p) : null; todo = pl ? pl.plan[0].items.filter(it => !it.done).length : 0; } catch { todo = 0; }
  return `<a class="prep-banner" href="#/examq/prep/${encodeURIComponent(nbId)}"><b>${d === 0 ? 'Esame oggi' : `${d} ${d === 1 ? 'giorno' : 'giorni'} all’esame`}</b><span>${todo ? `Oggi nel piano: ${todo} ${todo === 1 ? 'cosa' : 'cose'} da fare` : 'Preparazione: cosa ripassare prima'}</span></a>`;
}

/* =====================================================================
   v4.59: Piano giorno per giorno fino all’esame
   Dalla data dell’esame e dall’elenco per priorità: ogni giorno gli
   argomenti nuovi (prima quelli che escono di più e su cui sei indietro)
   e i ripassi a 1, 3, 7 e 14 giorni dal primo studio. Gli ultimi giorni
   sono per le simulazioni e i punti deboli; la vigilia, solo le scalette.
   Quello che spunti oggi va nel registro { kind: 'examprep' }.plan.log
   ({ id domanda: [date] }), così il piano si ricalcola da solo: se salti
   un giorno, i ripassi arretrati tornano a oggi.
   ===================================================================== */
const PLAN_STEPS = [1, 3, 7, 14];
// v5.34: intervalli tarati sulla difficoltà (i più difficili hanno ripassi più fitti e margine anticipato)
const PLAN_STEPS_BY_DIFF = {
  1: [2, 6, 14],
  2: [1, 3, 7, 14],
  3: [1, 2, 4, 7, 11]
};
function planDefaultPreDays(days) {
  if (days >= 21) return 5;
  if (days >= 14) return 4;
  if (days >= 9) return 3;
  if (days >= 5) return 2;
  if (days >= 3) return 1;
  return 0;
}
function planPreDaysOf(prep, days) {
  const custom = prep && prep.plan && Number.isInteger(+prep.plan.preDays) ? +prep.plan.preDays : null;
  const raw = custom !== null && custom >= 0 ? custom : planDefaultPreDays(days);
  return Math.max(0, Math.min(Math.max(0, days - 1), raw));
}
const planAdvOf = prep => {
  const adv = prep && prep.plan && prep.plan.adv;
  return adv && adv.date === todayStr()
    ? { rev: Array.isArray(adv.rev) ? adv.rev : [], nw: Array.isArray(adv.nw) ? adv.nw : [] }
    : { rev: [], nw: [] };
};
const planLogOf = prep => (prep && prep.plan && prep.plan.log) || {};
const planSel = { key: '', i: 0 };
/* v4.71: difficoltà, argomenti simili, scelte tue e Rimanda
   - difficoltà di ogni argomento: quella che scegli tu (✎ → Difficoltà) oppure stimata dalla
     lunghezza delle sezioni collegate (le più corte facili, le più lunghe difficili); pesa sul carico
   - i nuovi si distribuiscono in ordine di priorità ma pareggiando il carico: un giorno non riceve
     due argomenti difficili se si può evitare, né due argomenti simili (es. vie spinotalamiche e
     spinocerebellari, sindrome nefrosica e nefritica)
   - prep.plan.pins { id: data } = argomenti che hai messo tu in un giorno; prep.plan.away { id: [date] }
     = giorni in cui non deve tornare (l’hai sostituito); prep.plan.pp = Rimanda di oggi
     { date, what: 'new' | 'all', how: 'day' | 'shift' } */
const EQ_DIFF = { 1: 'facile', 2: 'media', 3: 'difficile' };
const EQ_DIFF_W = { 1: 0.65, 2: 1, 3: 1.6 };
const planPinsOf = prep => (prep && prep.plan && prep.plan.pins) || {};
const planAwayOf = prep => (prep && prep.plan && prep.plan.away) || {};
const planPpOf = prep => { const pp = prep && prep.plan && prep.plan.pp; return pp && pp.date === todayStr() ? pp : null; };
const EQ_DIFF_DOT = { 1: '🟢', 2: '🟡', 3: '🔴' };
const eqSizeOf = o => o.secs.reduce((a, s) => a + String(s.md || '').replace(/[#*_=>`|[\]()!-]+/g, ' ').split(/\s+/).filter(Boolean).length, 0);

// v5.35: valutazione ibrida della difficoltà (1: densità di nozioni + 2: andamento reale FSRS/Cloze/errori/orale)
// Se hai impostato tu la difficoltà (Triage 4), resta la tua; l’algoritmo propone un rialzo SOLO verso l’alto
// quando rileva pattern chiari di errori o tentennamenti (e ricorda “Ignora” finché non arrivano nuovi segnali).
function eqFluencyIndex() {
  const rec = state.links.find(l => l.id === '_fluency');
  const arr = (rec && Array.isArray(rec.list)) ? rec.list : [];
  const byKey = new Map();
  const byTitle = new Map();
  for (const e of arr) {
    if (!e || typeof e.score !== 'number') continue;
    if (e.key) {
      if (!byKey.has(e.key)) byKey.set(e.key, []);
      byKey.get(e.key).push(e);
    }
    const nt = foldAccents(String(e.title || '')).replace(/[^a-z0-9]+/g, ' ').trim();
    if (nt.length >= 4) {
      if (!byTitle.has(nt)) byTitle.set(nt, []);
      byTitle.get(nt).push(e);
    }
  }
  return { byKey, byTitle };
}

function eqAnalyzeDiff(o, fluIdx = null) {
  const x = o.x || {};
  const secs = Array.isArray(o.secs) ? o.secs : [];
  let words = 0, clozes = 0, kws = 0, tables = 0, imgs = 0, cardsN = 0;
  let maxSecD = 0, secFails = 0, weakN = 0, lastViva = null, cardLapses = 0, maxCardD = 0;
  const fluHits = [];
  const fluSeen = new Set();
  const addFlu = list => {
    (list || []).forEach(e => {
      const k = e.at || `${e.d}|${e.score}`;
      if (!fluSeen.has(k)) { fluSeen.add(k); fluHits.push(e); }
    });
  };
  if (fluIdx) {
    addFlu(fluIdx.byKey.get(`eq:${x.id}`));
    const nq = foldAccents(String(x.q || '')).replace(/[^a-z0-9]+/g, ' ').trim();
    if (nq.length >= 4) addFlu(fluIdx.byTitle.get(nq));
  }

  for (const s of secs) {
    const md = String(s.md || '');
    words += md.replace(/[#*_=>`|[\]()!-]+/g, ' ').split(/\s+/).filter(Boolean).length;
    clozes += typeof clozeOf === 'function' ? clozeOf(s) : 0;
    if (typeof keywordsOf === 'function') kws += keywordsOf(md).length;
    tables += (md.match(/\n\s*\|[\s:|-]+\|/g) || []).length;
    if (typeof imageRefs === 'function') imgs += imageRefs(md).length;
    const cs = typeof cardsOfSection === 'function' ? cardsOfSection(s.id) : [];
    cardsN += cs.length;
    for (const c of cs) {
      if ((c.srs?.lapses || 0) >= 2) cardLapses++;
      const cd = +c.srs?.fsrs?.d || 0;
      if (cd > maxCardD) maxCardD = cd;
    }
    const sd = +s.srs?.fsrs?.d || 0;
    if (sd > maxSecD) maxSecD = sd;
    secFails += (s.srs?.history || []).slice(-5).filter(h => h && h.q < 3).length;
    if (typeof czWeakOf === 'function') weakN += czWeakOf(s).length;
    const vh = s.vivaHist || [];
    if (vh.length) {
      const v = +vh[vh.length - 1].v;
      if (Number.isFinite(v)) lastViva = lastViva === null ? v : Math.min(lastViva, v);
    }
    if (fluIdx) {
      addFlu(fluIdx.byKey.get(`sec:${s.id}`));
      const nt = foldAccents(String(s.title || '')).replace(/[^a-z0-9]+/g, ' ').trim();
      if (nt.length >= 4) addFlu(fluIdx.byTitle.get(nt));
    }
  }
  const varsN = typeof eqVariants === 'function' ? eqVariants(x).length : 0;
  const notions = clozes + kws * 0.7 + tables * 5 + imgs * 2 + cardsN * 0.6 + Math.max(0, varsN - 1) * 1.2;
  const wordPts = words <= 220 ? 0.8 : words <= 550 ? 2.0 : words <= 1050 ? 3.2 : 4.2;
  const notionPts = Math.min(5.8, notions * 0.22);
  const densScore = wordPts + notionPts;
  let densD = 2;
  if (!secs.length) {
    densD = varsN >= 4 ? 3 : 2;
  } else if (densScore >= 6.8 || clozes >= 20 || (tables >= 2 && words >= 450) || words >= 1300) {
    densD = 3;
  } else if (densScore <= 3.0 && words <= 320 && clozes <= 5 && tables === 0 && varsN <= 2) {
    densD = 1;
  }
  const densBits = [];
  if (clozes >= 6) densBits.push(`${clozes} cloze`);
  if (kws >= 5) densBits.push(`${kws} 🔑`);
  if (tables) densBits.push(`${tables} ${tables === 1 ? 'tabella' : 'tabelle'}`);
  if (cardsN >= 4) densBits.push(`${cardsN} flashcard`);
  if (words) densBits.push(`${words} parole`);
  if (varsN >= 3) densBits.push(`${varsN} formulazioni`);

  let warnPts = 0;
  let goodPts = 0;
  const warnBits = [];
  const goodBits = [];

  if (isEqRestudy(x)) {
    warnPts += 3;
    warnBits.push('da ristudiare');
  }
  const ok = x.stats?.ok || 0, ko = x.stats?.ko || 0;
  if (ko >= 2 && ko > ok) {
    warnPts += ko >= 3 ? 3 : 2;
    warnBits.push(`errori ✓${ok} ✗${ko}`);
  } else if (ko === 0 && ok >= 3) {
    goodPts += 2;
    goodBits.push(`sempre ok (✓${ok})`);
  }
  if (maxSecD >= 7.2) {
    warnPts += 2;
    warnBits.push(`FSRS D=${maxSecD.toFixed(1)}`);
  } else if (maxSecD >= 6.4) {
    warnPts += 1;
    warnBits.push(`FSRS D=${maxSecD.toFixed(1)}`);
  } else if (maxSecD > 0 && maxSecD <= 4.2 && secFails === 0) {
    goodPts += 1.5;
  }
  if (secFails >= 2) {
    warnPts += 2;
    warnBits.push(`${secFails} ripassi mancati`);
  }
  if (cardLapses >= 2 || maxCardD >= 7.5) {
    warnPts += 2;
    warnBits.push(cardLapses >= 2 ? `${cardLapses} flashcard ostiche` : `flashcard D=${maxCardD.toFixed(1)}`);
  }
  if (weakN >= 2) {
    warnPts += 2;
    warnBits.push(`${weakN} punti rossi/arancio`);
  } else if (weakN === 1) {
    warnPts += 1;
    warnBits.push('1 punto rosso/arancio');
  }
  if (lastViva !== null) {
    if (lastViva < 18) { warnPts += 3; warnBits.push(`Interrogami ${lastViva}/30`); }
    else if (lastViva < 22) { warnPts += 2; warnBits.push(`Interrogami ${lastViva}/30`); }
    else if (lastViva >= 27) { goodPts += 1.5; goodBits.push(`Interrogami ${lastViva}/30`); }
  }
  let fluBad = 0;
  if (fluHits.length) {
    fluHits.sort((a, b) => (b.at || 0) - (a.at || 0));
    const recentFlu = fluHits.slice(0, 2);
    const worst = recentFlu.reduce((w, e) => (!w || e.score < w.score ? e : w), null);
    fluBad = recentFlu.filter(e => e.score < 55 || (e.pauses || 0) >= 3 || (e.start || 0) >= 8).length;
    if (fluBad > 0 && worst) {
      warnPts += (worst.score < 48 || (worst.pauses || 0) >= 4 || fluBad >= 2) ? 2 : 1.5;
      warnBits.push(`esitazioni orale (${worst.score}/100)`);
    } else if (worst && worst.score >= 80 && !(worst.pauses > 0)) {
      goodPts += 1;
    }
  }

  let autoD = densD;
  if (warnPts >= 3 || (densD === 2 && warnPts >= 2.5)) autoD = 3;
  else if (warnPts >= 2) autoD = Math.max(densD, 2);
  else if (warnPts === 0 && goodPts >= 2.5) autoD = Math.max(1, densD - 1);

  const whyParts = [...warnBits.slice(0, 2), ...goodBits.slice(0, 1), ...densBits.slice(0, 2)];
  const why = whyParts.slice(0, 3).join(' · ') || 'stima base';

  const own = +x.diff;
  const isManual = own >= 1 && own <= 3;
  const d = isManual ? own : autoD;

  // Suggerimento prudente: SOLO verso l'alto (mai da rosso verso giallo/verde) e SOLO su segnali reali di fatica
  let suggest = null;
  if (isManual && own < 3) {
    const perfTarget = warnPts >= 3 ? 3 : warnPts >= 2 ? 2 : 0;
    if (perfTarget > own) {
      const sig = `rs:${isEqRestudy(x) ? 1 : 0}|ko:${ko}|fd:${Math.floor(maxSecD * 2)}|sf:${secFails}|cl:${cardLapses}|wk:${weakN}|vv:${lastViva ?? ''}|fl:${fluBad}`;
      if (x.diffDismissSig !== sig) {
        suggest = { to: perfTarget, why: warnBits.slice(0, 3).join(' · '), sig };
      }
    }
  }

  return { d, auto: !isManual, autoD, why, suggest, warnPts };
}

function eqDiffMap(list) {
  const fluIdx = eqFluencyIndex();
  const m = new Map();
  list.forEach(o => m.set(o.x.id, eqAnalyzeDiff(o, fluIdx)));
  return m;
}

function prepDiffBadgeHtml(x, df, { showSuggest = true } = {}) {
  const d = (df && df.d) || 2;
  const auto = !df || df.auto;
  const why = df && df.why ? ` (${df.why})` : '';
  const tip = auto
    ? `Difficoltà automatica${why}: tocca per cambiarla`
    : `Difficoltà scelta da te${why}: tocca per cambiarla o tornare ad automatica`;
  const sugg = showSuggest && df && df.suggest;
  return `<span class="diff-wrap"><button type="button" class="plan-diff plan-diff-btn d${d}${auto ? ' is-auto' : ''}" data-prep-diff="${x.id}" title="${esc(tip)}">${EQ_DIFF_DOT[d]} ${EQ_DIFF[d]}${auto ? '' : ' ✓'}</button>${sugg ? `<span class="diff-sugg" title="Segnali rilevati: ${esc(sugg.why)}"><button type="button" class="diff-sugg-ok" data-diff-accept="${x.id}:${sugg.to}" title="Alza a ${EQ_DIFF[sugg.to]} (${esc(sugg.why)})">↑ ${EQ_DIFF[sugg.to]}?</button><button type="button" class="diff-sugg-no" data-diff-dismiss="${x.id}" data-diff-sig="${esc(sugg.sig)}" title="Ignora e mantieni ${EQ_DIFF[d]} (ricomparirà solo con nuovi errori)" aria-label="Ignora suggerimento">×</button></span>` : ''}</span>`;
}

// v5.35: Triage rapido difficoltà (Proposta 4) — imposta 🟢/🟡/🔴/Auto in 30 secondi (anche per intera categoria)
function prepDiffTriageSheet(key, list, diffMap) {
  return new Promise(resolve => {
    const cats = [...new Set(list.map(o => eqCat(o.x)))].sort((a, b) => a.localeCompare(b, 'it'));
    const draft = new Map(list.map(o => [o.x.id, (+o.x.diff >= 1 && +o.x.diff <= 3) ? +o.x.diff : 0]));
    const orig = new Map(draft);
    const suggCount = list.filter(o => diffMap.get(o.x.id)?.suggest).length;
    let catFilter = '';
    let onlySugg = false;

    const sh = openSheet(`
      <h2>⚖ Difficoltà degli argomenti</h2>
      <p class="sheet-sub">Seleziona tu il peso (<b>🟢 facile</b>, <b>🟡 media</b>, <b>🔴 difficile</b>) oppure lascia <b>Auto</b> (densità + andamento reale). I <b>difficili</b> ricevono più margine prima dell’esame e ripassi più fitti.</p>
      <div class="eq-filters" style="margin:6px 0 8px">
        <input type="search" class="input" id="dtQ" placeholder="Cerca argomento…" aria-label="Cerca argomento">
        ${cats.length > 1 ? `<select class="input" id="dtCat" aria-label="Filtra per categoria"><option value="">Tutte le categorie</option>${cats.map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join('')}</select>` : ''}
      </div>
      <div class="inline dt-bulk">
        <span class="muted-inline">Visibili →</span>
        <button type="button" class="btn sm ghost" data-dt-bulk="1">🟢 Facile</button>
        <button type="button" class="btn sm ghost" data-dt-bulk="2">🟡 Media</button>
        <button type="button" class="btn sm ghost" data-dt-bulk="3">🔴 Difficile</button>
        <button type="button" class="btn sm ghost" data-dt-bulk="0">Auto</button>
        ${suggCount ? `<button type="button" class="btn sm ghost" data-dt-sugg aria-pressed="false" style="margin-left:auto">💡 Suggeriti (${suggCount})</button>` : ''}
      </div>
      <ul class="list dt-list" id="dtList"></ul>
      <div class="modal-actions">
        <button type="button" class="btn ghost" data-dt="no">Annulla</button>
        <button type="button" class="btn primary" data-dt="ok">Salva</button>
      </div>`, { label: 'Difficoltà degli argomenti', onClose: v => resolve(v || null) });

    const listEl = $('#dtList', sh.el);
    const visibleItems = () => {
      const q = ($('#dtQ', sh.el)?.value || '').trim();
      return list.filter(o => {
        if (catFilter && eqCat(o.x) !== catFilter) return false;
        if (onlySugg && !diffMap.get(o.x.id)?.suggest) return false;
        return !q || matchTokens(`${o.x.q} ${eqCat(o.x)} ${o.secs.map(s => s.title).join(' ')}`, q);
      });
    };
    const draw = () => {
      const rows = visibleItems();
      listEl.innerHTML = rows.map(o => {
        const cur = draft.get(o.x.id) || 0;
        const df = diffMap.get(o.x.id) || { d: 2, autoD: 2, why: '' };
        const sugg = df.suggest;
        return `<li class="dt-row" data-dtid="${o.x.id}">
          <div class="dt-main">
            <span class="dt-t"><span class="eq-n">${eqFreq(o.x)}×</span> ${esc(o.x.q)}</span>
            <span class="dt-sub">${esc([eqCat(o.x) !== 'Senza categoria' ? eqCat(o.x) : '', `auto: ${EQ_DIFF[df.autoD]}`, df.why].filter(Boolean).join(' · '))}</span>
            ${sugg ? `<span class="dt-sugg-line">💡 Suggerito <b>${EQ_DIFF_DOT[sugg.to]} ${EQ_DIFF[sugg.to]}</b> (${esc(sugg.why)})</span>` : ''}
          </div>
          <div class="dt-pills" role="group" aria-label="Difficoltà">
            <button type="button" class="dt-p d1${cur === 1 ? ' on' : ''}" data-dtv="1" aria-pressed="${cur === 1}" title="Facile">🟢</button>
            <button type="button" class="dt-p d2${cur === 2 ? ' on' : ''}" data-dtv="2" aria-pressed="${cur === 2}" title="Media">🟡</button>
            <button type="button" class="dt-p d3${cur === 3 ? ' on' : ''}" data-dtv="3" aria-pressed="${cur === 3}" title="Difficile">🔴</button>
            <button type="button" class="dt-p d0${cur === 0 ? ' on' : ''}" data-dtv="0" aria-pressed="${cur === 0}" title="Automatica (${EQ_DIFF[df.autoD]})">Auto</button>
          </div>
        </li>`;
      }).join('') || '<li class="hint">Nessun argomento trovato.</li>';
    };
    draw();
    $('#dtQ', sh.el)?.addEventListener('input', draw);
    $('#dtCat', sh.el)?.addEventListener('change', e => { catFilter = e.target.value; draw(); });
    sh.el.addEventListener('click', async e => {
      const sg = e.target.closest('[data-dt-sugg]');
      if (sg) {
        onlySugg = !onlySugg;
        sg.classList.toggle('on', onlySugg);
        sg.setAttribute('aria-pressed', String(onlySugg));
        draw();
        return;
      }
      const bk = e.target.closest('[data-dt-bulk]');
      if (bk) {
        const v = +bk.dataset.dtBulk;
        visibleItems().forEach(o => draft.set(o.x.id, v));
        draw();
        return;
      }
      const pv = e.target.closest('[data-dtv]');
      if (pv) {
        const row = pv.closest('[data-dtid]');
        if (!row) return;
        const id = row.dataset.dtid;
        draft.set(id, +pv.dataset.dtv);
        const cur = draft.get(id);
        $$('[data-dtv]', row).forEach(b => {
          const on = +b.dataset.dtv === cur;
          b.classList.toggle('on', on);
          b.setAttribute('aria-pressed', String(on));
        });
        return;
      }
      const b = e.target.closest('[data-dt]');
      if (!b) return;
      if (b.dataset.dt === 'no') { sh.close(null); return; }
      const changed = [];
      const snap = [];
      const now = Date.now();
      for (const o of list) {
        const nextV = draft.get(o.x.id) || 0;
        const prevV = orig.get(o.x.id) || 0;
        if (nextV === prevV) continue;
        snap.push({ x: o.x, prevDiff: o.x.diff || 0, prevDismiss: o.x.diffDismissSig || '' });
        if (nextV) o.x.diff = nextV; else delete o.x.diff;
        delete o.x.diffDismissSig;
        o.x.updated = now;
        changed.push(o.x);
      }
      if (!changed.length) { sh.close(null); return; }
      await DB.bulkPut('links', changed);
      scheduleSync();
      sh.close({
        count: changed.length,
        undo: async () => {
          const uNow = Date.now();
          const uRecs = [];
          for (const it of snap) {
            if (it.prevDiff) it.x.diff = it.prevDiff; else delete it.x.diff;
            if (it.prevDismiss) it.x.diffDismissSig = it.prevDismiss; else delete it.x.diffDismissSig;
            it.x.updated = uNow;
            uRecs.push(it.x);
          }
          await DB.bulkPut('links', uRecs);
          scheduleSync();
        }
      });
    });
  });
}
const EQ_SIM_STOP = new Set(['il', 'lo', 'la', 'le', 'gli', 'un', 'una', 'del', 'dei', 'di', 'da', 'in', 'su', 'per', 'con', 'tra', 'fra', 'ed', 'e', 'o']);
const eqSimWords = t => foldAccents(String(t || '')).replace(/[^a-z0-9]+/g, ' ').split(' ').filter(w => w.length >= 3 && !EQ_STOP.has(w) && !EQ_SIM_STOP.has(w));
// due argomenti si confondono facilmente se metà delle parole coincidono (anche solo nelle prime 5 lettere:
// spinotalamiche / spinocerebellari, o al plurale: via / vie); per sindrome nefrosica / nefritica basta “sindrome”
function eqSimilar(a, b) {
  const A = eqSimWords(a), B = eqSimWords(b);
  if (!A.length || !B.length) return false;
  // stessa parola, singolare/plurale (via/vie, nervo/nervi) o stesse prime 5 lettere
  const same = (x, y) => x === y || (x.length === y.length && x.length >= 3 && x.slice(0, -1) === y.slice(0, -1)) || (x.length >= 5 && y.length >= 5 && x.slice(0, 5) === y.slice(0, 5));
  const hit = A.filter(x => B.some(y => same(x, y))).length;
  return hit / Math.min(A.length, B.length) >= 0.5;
}
/* v5.18: i piani degli esami si tengono d’occhio
   L’esame che viene prima (data, poi materia: con due esami lo stesso giorno decide l’ordine fisso delle materie) ha la precedenza: il piano di un esame
   successivo vede, giorno per giorno, il lavoro dei piani di quelli prima e mette meno
   argomenti nuovi nei giorni già pieni; il giorno di un altro esame niente di nuovo, e i
   ripassi che ci cadrebbero vanno al giorno dopo. Si spegne per materia (prep.plan.together = false).
   I piani calcolati si ricordano solo finché finisce il calcolo in corso (un microtask). */
const planMemo = new Map();
let planMemoQ = false;
function planMemoGet(k, fn) {
  if (!planMemoQ) { planMemoQ = true; queueMicrotask(() => { planMemo.clear(); planMemoQ = false; }); }
  if (!planMemo.has(k)) planMemo.set(k, fn());
  return planMemo.get(k);
}
const planOrd = l => `${l.date}|${l.subjKey}`;
const planLive = l => l.kind === 'examprep' && l.date && l.date > todayStr() && eqOfSubj(l.subjKey).length;
// gli esami prima di questo (questo piano si adatta a loro) e quelli dopo (si adattano a questo)
const planBefore = prep => state.links.filter(l => l !== prep && l.subjKey !== prep.subjKey && planLive(l) && planOrd(l) < planOrd(prep));
const planAfter = prep => state.links.filter(l => l !== prep && l.subjKey !== prep.subjKey && planLive(l) && planOrd(l) > planOrd(prep) && !(l.plan && l.plan.together === false));
function planOfPrep(p) {
  return planMemoGet(`plan|${p.subjKey}`, () => { try { return eqStudyPlan(eqPriorities(p.subjKey), p); } catch { return null; } });
}
function planExt(prep, days) {
  if (!prep || !prep.subjKey || (prep.plan && prep.plan.together === false)) return null;
  const others = planBefore(prep).sort((a, b) => planOrd(a).localeCompare(planOrd(b)));
  if (!others.length) return null;
  const today = todayStr();
  const load = new Array(days).fill(0), names = new Array(days).fill(''), block = new Set(), who = [];
  const sim = new Set(), simNames = new Array(days).fill('');
  others.forEach(o => {
    const name = eqSubjLabel(o.subjKey);
    const ed = dayDiff(today, o.date);
    if (ed >= 0 && ed < days) { block.add(ed); names[ed] = names[ed] ? `${names[ed]}, ${name}` : name; }
    const pl = planOfPrep(o);
    if (pl) pl.plan.forEach(q => {
      if (q.i >= days) return;
      load[q.i] += q.load || 0;
      if (q.items.some(it => it.type === 'sim')) { sim.add(q.i); simNames[q.i] = simNames[q.i] ? `${simNames[q.i]}, ${name}` : name; }
    });
    who.push({ key: o.subjKey, name, date: o.date });
  });
  return { load, names, block, who, sim, simNames };
}
function eqStudyPlan(list, prep) {
  const date = prep?.date;
  if (!date) return null;
  const today = todayStr();
  const days = dayDiff(today, date);
  if (days <= 0) return null;
  // v5.18: il lavoro degli esami che vengono prima (o lo stesso giorno), giorno per giorno
  const ext = planExt(prep, days);
  // v5.34: finestra di ripasso generale pre-esame (zero nuovi, configurabile con Pre-esame: Xg)
  const preDaysCustom = prep && prep.plan && Number.isInteger(+prep.plan.preDays) ? +prep.plan.preDays : null;
  let preDays = planPreDaysOf(prep, days);
  const eve = days >= 3 && preDays >= 1;
  const extBusy = i => !!ext && (ext.sim.has(i) || ext.block.has(i));
  const preRange = n => { const out = []; for (let i = days - n; i < days; i++) if (!(eve && i === days - 1)) out.push(i); return out; };
  if (ext && preDays && preRange(preDays).length && preDaysCustom === null) {
    while (preRange(preDays).every(extBusy) && days - preDays > 3) preDays++;
  }
  const studyN = Math.max(1, days - preDays);
  const log = planLogOf(prep);
  const pins = planPinsOf(prep), away = planAwayOf(prep), pp = planPpOf(prep);
  const adv = planAdvOf(prep);
  const advRevSet = new Set(adv.rev);
  const advNwSet = new Set(adv.nw);
  const diff = eqDiffMap(list);
  const dOf = o => (diff.get(o.x.id) || { d: 2 }).d;
  const wOf = o => EQ_DIFF_W[dOf(o)];
  const stepsOf = o => PLAN_STEPS_BY_DIFF[dOf(o)] || PLAN_STEPS;
  const plan = Array.from({ length: days }, (_, i) => ({
    i, date: addDays(today, i),
    pre: i >= studyN && !(eve && i === days - 1),
    sim: false,
    eve: eve && i === days - 1,
    items: []
  }));
  // Sceglie i giorni con simulazione orale all'interno della finestra pre-esame (1 o 2 giorni non occupati da altri esami)
  const preList = plan.filter(p => p.pre);
  const wantSim = preList.length >= 3 ? 2 : preList.length >= 1 ? 1 : 0;
  const freePre = preList.filter(p => !extBusy(p.i));
  const simPicks = [];
  if (wantSim === 1 && freePre.length) simPicks.push(freePre[freePre.length - 1]);
  else if (wantSim >= 2 && freePre.length) {
    simPicks.push(freePre[0]);
    if (freePre.length > 1) simPicks.push(freePre[freePre.length - 1]);
  }
  simPicks.forEach(p => { p.sim = true; });
  const simN = simPicks.length;
  const extW = ext ? ext.load : new Array(days).fill(0);
  const extBlock = ext ? ext.block : new Set();
  const push = (i, it) => {
    // il giorno di un altro esame: i ripassi passano al giorno dopo (non quelli fatti, messi da te o anticipati)
    if (extBlock.has(i) && !it.done && !it.pinned && !it.advanced && it.type !== 'ol') { while (i < days - 1 && extBlock.has(i)) i++; }
    // Rimanda: i ripassi di oggi vanno a domani, oppure tutti i ripassi slittano di un giorno
    if (pp && pp.what === 'all' && it.type === 'rev' && !it.done && !it.advanced) {
      if (pp.how === 'shift') i = Math.min(days - 1, i + 1);
      else if (i === 0) i = Math.min(days - 1, 1);
    }
    if (i < 0 || i >= days) return;
    if (plan[i].eve && !it.done && !it.advanced && it.type !== 'ol') return;
    if (plan[i].items.some(o => o.o && it.o && o.o.x.id === it.o.x.id)) return;
    plan[i].items.push(it);
  };
  // i ripassi dopo l’ultimo studio: intervalli tarati sulla difficoltà (i difficili hanno ripassi più fitti)
  const chain = (o, n, at) => {
    const steps = stepsOf(o);
    let i = at + steps[Math.min(Math.max(n, 1) - 1, steps.length - 1)];
    if (i < 0) i = 0;
    while (i < days) {
      push(i, { o, type: 'rev' });
      n++;
      i += steps[Math.min(n - 1, steps.length - 1)];
    }
  };
  const fresh = [], ready = [];
  const newW = new Array(Math.max(1, studyN)).fill(0);
  const newOn = Array.from({ length: Math.max(1, studyN) }, () => []);
  const hardOn = new Array(Math.max(1, studyN)).fill(0);
  let newToday = 0;
  list.forEach(o => {
    const hist = [...new Set((log[o.x.id] || []).filter(d => d <= today))].sort();
    const past = hist.filter(d => d < today);
    if (hist.includes(today)) {
      if (!past.length) { newToday++; newW[0] += wOf(o); newOn[0].push(o); if (dOf(o) === 3) hardOn[0]++; }
      push(0, { o, type: past.length ? 'rev' : 'new', done: true, restudy: !!o.restudy });
      chain(o, hist.length, 0);
    } else if (o.restudy) {
      fresh.push(o);
    } else if (past.length) {
      if (advRevSet.has(o.x.id)) {
        push(0, { o, type: 'rev', advanced: true });
        chain(o, past.length + 1, 0);
      } else {
        chain(o, past.length, dayDiff(today, past[past.length - 1]));
      }
    } else if (o.r >= 0.7 && !pins[o.x.id] && !advNwSet.has(o.x.id)) {
      if (advRevSet.has(o.x.id)) {
        push(0, { o, type: 'rev', advanced: true });
      } else {
        ready.push(o);
      }
    } else {
      fresh.push(o);
    }
  });
  // --- gli argomenti nuovi: prima quelli anticipati/messi da te, poi gli altri pareggiando carico, somiglianze e margine per i difficili
  const noNewToday = pp && pp.how === 'day';
  const firstDay = noNewToday && studyN > 1 ? 1 : 0;
  // v4.72: giorni di margine intermedi (uno ogni 5 giorni senza argomenti nuovi)
  const bufOn = !(prep.plan && prep.plan.buffer === false);
  let bufDays = [];
  if (bufOn && studyN >= 8) bufDays = plan.filter(p => p.i < studyN - 1 && p.i >= firstDay && (days - p.i) >= 6 && (days - p.i - 6) % 5 === 0).map(p => p.i);
  const bufAll = bufDays.length;
  const okDay = (o, d) => d >= firstDay && d < studyN && !bufSet.has(d) && !extBlock.has(d) && !(away[o.x.id] || []).includes(plan[d].date);
  const dayOf = new Map();
  const place = (o, d) => { dayOf.set(o.x.id, d); newW[d] += wOf(o); newOn[d].push(o); if (dOf(o) === 3) hardOn[d]++; };
  const advFresh = fresh.filter(o => advNwSet.has(o.x.id));
  const pinned = fresh.filter(o => !advNwSet.has(o.x.id) && pins[o.x.id]);
  const free = fresh.filter(o => !advNwSet.has(o.x.id) && !pins[o.x.id]);
  advFresh.forEach(o => place(o, 0));
  pinned.forEach(o => place(o, Math.max(firstDay, Math.min(studyN - 1, dayDiff(today, pins[o.x.id])))));
  const fixedW = [...advFresh, ...pinned].reduce((a, o) => a + wOf(o), 0);
  const totalW = fresh.reduce((a, o) => a + wOf(o), 0) + newW.reduce((a, v) => a + v, 0) - fixedW;
  const rawCap = nBuf => totalW / Math.max(1, studyN - firstDay - nBuf);
  const capBase = rawCap(bufDays.length);
  const rate = prep.plan && prep.plan.rateFor === date && prep.plan.rateN === list.length ? +prep.plan.rate || 0 : 0;
  if (rate > 0) {
    const need = Math.round(totalW / rate - (studyN - firstDay - bufDays.length));
    for (let k = 0; k < need && bufDays.length; k++) bufDays.shift();
  }
  const bufSet = new Set(bufDays);
  const studyAvail = Math.max(1, studyN - firstDay - bufDays.length);
  const cap = Math.max(1, rawCap(bufDays.length));
  let extSum = 0, extOff = 0;
  for (let d = firstDay; d < studyN; d++) { if (bufSet.has(d)) continue; if (extBlock.has(d)) extOff++; else extSum += extW[d]; }
  const capMix = ext ? Math.max(1, (totalW + extSum) / Math.max(1, studyAvail - extOff)) : cap;
  const dayW = d => newW[d] + extW[d];
  // v5.34: gli argomenti difficili finiscono di essere studiati con 1–3 giorni di anticipo extra prima della fase pre-esame
  const hardMargin = studyN >= 10 ? 3 : studyN >= 6 ? 2 : studyN >= 4 ? 1 : 0;
  const hardLimit = Math.max(firstDay + 1, studyN - hardMargin);
  const hardAvail = Math.max(1, [...Array(hardLimit - firstDay)].filter((_, idx) => !bufSet.has(firstDay + idx)).length);
  const nHard = fresh.filter(o => dOf(o) === 3).length;
  const hardMax = Math.max(1, Math.ceil(nHard / hardAvail));
  let ptr = firstDay;
  const full = d => dayW(d) >= capMix * 0.95;
  // I difficili scelgono prima così si assicurano i giorni più lontani dall'esame (mantenendo la priorità relativa)
  const freeOrdered = [...free.filter(o => dOf(o) === 3), ...free.filter(o => dOf(o) !== 3)];
  freeOrdered.forEach(o => {
    const w = wOf(o), hard = dOf(o) === 3;
    const lim = hard ? hardLimit : studyN;
    while (ptr < studyN - 1 && (full(ptr) || bufSet.has(ptr))) ptr++;
    const basePtr = hard ? Math.min(ptr, lim - 1) : ptr;
    const score = d => {
      if (!okDay(o, d)) return Infinity;
      let s = Math.abs(d - basePtr) * 2 + dayW(d) / capMix;
      if (dayW(d) > 0 && dayW(d) + w > capMix * 1.2) s += 100;
      if (newOn[d].some(x => eqSimilar(x.x.q, o.x.q))) s += 120;
      if ((newOn[d - 1] || []).some(x => eqSimilar(x.x.q, o.x.q)) || (newOn[d + 1] || []).some(x => eqSimilar(x.x.q, o.x.q))) s += 3;
      if (hard && hardOn[d] >= hardMax) s += 25;
      if (hard && d >= hardLimit) s += 70 + (d - hardLimit) * 20;
      return s;
    };
    let best = -1, bs = Infinity;
    const searchStart = hard ? firstDay : basePtr;
    const searchEnd = hard ? lim : Math.min(studyN, basePtr + 4);
    for (let d = searchStart; d < searchEnd; d++) { const sc = score(d); if (sc < bs) { bs = sc; best = d; } }
    if (bs >= 45 || best < 0) for (let d = firstDay; d < studyN; d++) { const sc = score(d); if (sc < bs) { bs = sc; best = d; } }
    if (best < 0) best = Math.max(firstDay, Math.min(lim - 1, basePtr));
    if (best >= 0 && bufSet.has(best) && bs === Infinity) { let d = best; while (d < studyN - 1 && bufSet.has(d)) d++; best = d; }
    place(o, best);
  });
  // Rimanda “fai slittare tutto”: ogni nuovo un giorno più avanti
  if (pp && pp.how === 'shift' && studyN > 1) {
    const keep = fresh.filter(o => pins[o.x.id] || advNwSet.has(o.x.id));
    newW.fill(0); hardOn.fill(0); newOn.forEach(a => a.splice(0));
    list.forEach(o => { const h = log[o.x.id] || []; if (h.includes(today) && !h.some(d => d < today)) { newW[0] += wOf(o); newOn[0].push(o); } });
    keep.forEach(o => place(o, dayOf.get(o.x.id)));
    const over = [];
    free.forEach(o => { const t = dayOf.get(o.x.id) + 1; if (t <= studyN - 1) place(o, t); else over.push(o); });
    over.forEach(o => {
      let best = studyN - 1, bs = Infinity;
      for (let d = 1; d < studyN; d++) {
        if (!okDay(o, d)) continue;
        const sc = dayW(d) / capMix + (newOn[d].some(x => eqSimilar(x.x.q, o.x.q)) ? 45 : 0) + (studyN - 1 - d) * 0.35;
        if (sc < bs) { bs = sc; best = d; }
      }
      place(o, best);
    });
  }
  fresh.forEach(o => {
    const d = dayOf.get(o.x.id);
    const isAdv = advNwSet.has(o.x.id);
    push(d, { o, type: 'new', restudy: !!o.restudy, pinned: !!(pins[o.x.id] || isAdv), advanced: isAdv });
    chain(o, 1, d);
  });
  // quelli che sai già: un ripasso veloce ciascuno, sparsi sui giorni di studio
  ready.forEach((o, k) => push(Math.min(studyN - 1, Math.floor(((k + 0.5) * studyN) / ready.length)), { o, type: 'rev' }));
  // v5.34: finestra di ripasso generale pre-esame — simulazioni + ripasso mirato di tutti i difficili, da ristudiare e punti deboli
  const preTargets = [...list]
    .filter(o => dOf(o) === 3 || o.restudy || o.r < 0.45)
    .sort((a, b) => ((dOf(b) === 3 ? 2 : 0) + (b.restudy ? 2 : 0) + b.imp) - ((dOf(a) === 3 ? 2 : 0) + (a.restudy ? 2 : 0) + a.imp));
  let wk = 0;
  preList.forEach(p => {
    const busy = ext && ext.block.has(p.i) ? 'exam' : ext && ext.sim.has(p.i) ? 'sim' : '';
    if (p.sim) {
      if (busy) p.noSim = busy;
      else p.items.unshift({ type: 'sim', done: (log._sim || []).includes(p.date) && p.i === 0 });
    }
    const maxItems = busy === 'exam' ? 0 : busy === 'sim' ? 2 : p.sim ? 4 : 6;
    for (let n = 0; n < maxItems && wk < preTargets.length; wk++) {
      const cand = preTargets[wk];
      if (p.items.some(it => it.o && it.o.x.id === cand.x.id)) continue;
      if (advRevSet.has(cand.x.id) && !(log[cand.x.id] || []).includes(today)) {
        push(0, { o: cand, type: 'rev', advanced: true });
        continue;
      }
      p.items.push({ o: cand, type: cand.r < 0.4 || cand.restudy ? 'weak' : 'rev' });
      n++;
    }
  });
  // vigilia: solo le scalette degli argomenti più importanti (con precedenza ai difficili)
  const lastDay = plan[days - 1];
  if (lastDay.eve) {
    [...list]
      .sort((a, b) => (b.imp + (dOf(b) === 3 ? 0.35 : 0)) - (a.imp + (dOf(a) === 3 ? 0.35 : 0)))
      .slice(0, 10)
      .forEach(o => push(days - 1, { o, type: 'ol', done: (log[o.x.id] || []).includes(lastDay.date) && lastDay.i === 0 }));
  }
  plan.forEach(p => {
    const order = { sim: 0, new: 1, weak: 2, rev: 3, ol: 4 };
    p.items.sort((a, b) => (!!a.done === !!b.done ? 0 : a.done ? 1 : -1) || order[a.type] - order[b.type]);
    p.items.forEach(it => { if (it.o) { const df = diff.get(it.o.x.id) || { d: 2, auto: true }; it.diff = df.d; it.diffAuto = df.auto; it.diffInfo = df; } });
    const nw = p.items.filter(it => it.type === 'new');
    nw.forEach(it => { const twin = nw.find(y => y !== it && eqSimilar(y.o.x.q, it.o.x.q)); if (twin) it.twin = twin.o.x.q; });
    p.load = p.items.reduce((a, it) => a + (it.type === 'new' ? EQ_DIFF_W[it.diff || 2] : it.type === 'sim' ? 1.5 : it.type === 'weak' ? 0.6 : it.type === 'ol' ? 0.15 : 0.3 * EQ_DIFF_W[it.diff || 2]), 0);
    if (ext) { p.extLoad = extW[p.i]; p.extExam = ext.names[p.i]; p.extSim = ext.simNames[p.i]; }
  });
  const studied = list.filter(o => (log[o.x.id] || []).length).length;
  const perDay = Math.max(1, Math.ceil((fresh.length + newToday) / Math.max(1, studyN - bufDays.length)));
  bufSet.forEach(i => { plan[i].buf = true; });
  const together = !(prep.plan && prep.plan.together === false);
  const before = prep.subjKey ? planBefore(prep) : [];
  const advCount = adv.rev.length + adv.nw.length;
  return { days, simN, preDays, preDaysCustom, hardMargin, studyN, perDay, plan, studied, fresh: fresh.length, ready: ready.length, pp, advCount, bufOn, buf: bufDays.length, bufUsed: bufAll - bufDays.length, capBase,
    date, together, extWho: ext ? ext.who : [], hasBefore: before.length > 0, after: prep.subjKey ? planAfter(prep).sort((a, b) => planOrd(a).localeCompare(planOrd(b))).map(l => ({ key: l.subjKey, name: eqSubjLabel(l.subjKey), date: l.date })) : [] };
}
const PLAN_KIND = { new: 'Da studiare', rev: 'Ripasso', weak: 'Punto debole', ol: 'Scaletta', sim: 'Simulazione' };
function planDayLabel(d, i) {
  if (i === 0) return 'Oggi';
  if (i === 1) return 'Domani';
  const [y, m, dd] = d.split('-').map(Number);
  return new Date(y, m - 1, dd).toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric' });
}
function planLongLabel(d) {
  const [y, m, dd] = d.split('-').map(Number);
  return new Date(y, m - 1, dd).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' });
}
// v5.18: con quali altri esami si tiene il piano
function planTogetherTxt(pl) {
  const lst = (a, withDate = true) => a.map(x => `<b>${esc(x.name)}</b>${withDate ? ` (${esc(eqDateIt(x.date))})` : ''}`).join(a.length > 2 ? ', ' : ' e ');
  const one = a => a.length === 1;
  const out = [];
  const bef = pl.extWho.filter(x => x.date !== pl.date), same = pl.extWho.filter(x => x.date === pl.date);
  if (pl.extWho.length) {
    const who = [];
    if (bef.length) who.push(`${one(bef) ? 'dell’esame' : 'degli esami'} di ${lst(bef)}, che ${one(bef) ? 'viene' : 'vengono'} prima`);
    if (same.length) who.push(`${one(same) ? 'dell’esame' : 'degli esami'} di ${lst(same, false)}, lo stesso giorno di questo`);
    out.push(`Tiene conto ${who.join(', e ')}: nei giorni già pieni per ${one(pl.extWho) ? 'quello' : 'quelli'} qui ci sono meno argomenti nuovi${bef.length ? ', il giorno di un altro esame (🎓) niente di nuovo' : ''}, e la simulazione non cade nello stesso giorno di un’altra.`);
  } else if (pl.hasBefore && !pl.together) out.push('Per ora questo piano non tiene conto degli altri esami.');
  const aSame = pl.after.filter(x => x.date === pl.date), aLater = pl.after.filter(x => x.date !== pl.date);
  if (aSame.length) out.push(`${one(aSame) ? 'L’esame' : 'Gli esami'} di ${lst(aSame, false)} ${one(aSame) ? 'è' : 'sono'} lo stesso giorno: è ${one(aSame) ? 'il suo piano' : 'il loro piano'} ad adattarsi a questo.`);
  if (aLater.length) out.push(`${one(aLater) ? 'L’esame' : 'Gli esami'} di ${lst(aLater)} ${one(aLater) ? 'viene' : 'vengono'} dopo: è ${one(aLater) ? 'il suo piano' : 'il loro piano'} ad adattarsi a questo.`);
  return out.map(t => `<span class="plan-tog">${t}</span>`).join('');
}
function planHtml(key, pl) {
  if (!pl) return '';
  if (planSel.key !== key) { planSel.key = key; planSel.i = 0; }
  const sel = pl.plan[Math.min(planSel.i, pl.plan.length - 1)] || pl.plan[0];
  const todo = sel.items.filter(it => !it.done).length;
  const maxLoad = Math.max(1, ...pl.plan.map(p => p.load));
  const nextNonEmpty = pl.plan.find(p => p.i > 0 && p.items.some(it => it.o && !it.done && it.type !== 'sim'));
  const strip = pl.plan.map(p => {
    const n = p.items.length, dn = p.items.filter(it => it.done).length;
    const revN = p.items.filter(it => it.type === 'rev' || it.type === 'weak').length;
    const newN = p.items.filter(it => it.type === 'new').length;
    return `<button type="button" class="plan-day ${p.i === sel.i ? 'sel' : ''} ${p.sim ? 'sim' : ''} ${p.pre && !p.sim ? 'pre' : ''} ${p.eve ? 'eve' : ''} ${p.buf ? 'buf' : ''} ${p.i === 0 ? 'today' : ''}" data-plan-day="${p.i}" aria-pressed="${p.i === sel.i}">
      <b>${esc(planDayLabel(p.date, p.i))}</b>
      <span class="plan-load"><i style="width:${Math.round((p.load / maxLoad) * 100)}%"></i></span>
      <small>${p.extExam ? `🎓 ${esc(p.extExam)}${revN ? ` · ${revN} rip.` : ''}` : p.eve ? 'vigilia' : p.sim ? (p.noSim ? `pre-esame · ${revN} rip.` : 'simulazione') : p.pre ? `pre-esame${revN ? ` · ${revN} rip.` : ''}` : p.buf && !newN ? `margine · ${revN} rip.` : `${newN} ${newN === 1 ? 'nuovo' : 'nuovi'} · ${revN} rip.`}${p.i === 0 && dn ? ` · ${dn}✓` : ''}${!n && !p.extExam ? ' · libero' : ''}</small>
    </button>`;
  }).join('');
  const isToday = sel.i === 0;
  const item = it => {
    if (it.type === 'sim') return `<li class="plan-it t-sim ${it.done ? 'done' : ''}">
      ${isToday ? `<label class="plan-chk"><input type="checkbox" data-plan-chk="_sim" ${it.done ? 'checked' : ''} aria-label="Fatta"></label>` : '<span class="plan-chk"></span>'}
      <div class="plan-tx"><span class="plan-kind">${PLAN_KIND.sim}</span> <b>Esame orale completo</b> <span class="muted-inline">domande come agli appelli veri, a voce e senza appunti</span></div>
      <div class="plan-acts"><a class="btn sm primary" href="#/viva/exam/${encodeURIComponent(key)}">Inizia</a></div></li>`;
    const o = it.o, s = o.secs[0];
    const isRs = !!(it.restudy || o.restudy);
    const kindTxt = isRs && it.type === 'new' ? 'Da ristudiare' : PLAN_KIND[it.type];
    const canAdv = !isToday && !it.done && it.type !== 'ol';
    return `<li class="plan-it t-${it.type}${isRs ? ' t-restudy' : ''} ${it.done ? 'done' : ''}">
      ${isToday ? `<label class="plan-chk"><input type="checkbox" data-plan-chk="${o.x.id}" ${it.done ? 'checked' : ''} aria-label="Fatto"></label>` : '<span class="plan-chk"></span>'}
      <div class="plan-tx"><span class="plan-kind">${kindTxt}</span> ${s ? `<a href="#/sec/${s.id}/cloze" data-eq-open="${o.secs.map(z => z.id).join(',')}" title="${o.secs.length > 1 ? `Scegli quale delle ${o.secs.length} pagine aprire, in Cloze` : 'Apri in Cloze'}">${esc(o.x.q)}</a>${o.secs.length > 1 ? ` <small class="muted-inline">(${o.secs.length} pagine)</small>` : ''}` : `${esc(o.x.q)} <span class="eq-nosec-tag">⚠ senza sezione</span>`} <span class="eq-n" title="Volte che è uscita">${eqFreq(o.x)}×</span>
        ${it.diff ? prepDiffBadgeHtml(o.x, it.diffInfo || { d: it.diff, auto: it.diffAuto }) : ''}
        ${it.advanced ? '<span class="plan-adv-tag" title="Anticipato da un giorno successivo">⏮ anticipato</span>' : it.pinned ? '<span class="plan-pin" title="L’hai messo tu in questo giorno">📌</span>' : ''}
        ${it.twin ? `<span class="plan-twin" title="Argomenti simili nello stesso giorno si confondono facilmente">⚠ simile a “${esc(it.twin.length > 40 ? it.twin.slice(0, 39) + '…' : it.twin)}”</span>` : ''}
        ${prepRealQsHtml(o.x, { compact: true })}</div>
      <div class="plan-acts">
        ${canAdv ? `<button class="btn sm" type="button" data-plan-adv-one="${it.type === 'new' ? 'new' : 'rev'}:${o.x.id}" title="Porta su Oggi così puoi farlo e spuntarlo subito">⏮ Oggi</button>` : ''}
        ${!s ? `<button class="btn sm" type="button" data-prep-edit="${o.x.id}" title="Collega una sezione a questa domanda">✎ Collega</button>` : ''}
        ${it.type !== 'new' || it.done ? `<button class="btn sm ghost" type="button" data-prep-restudy="${o.x.id}" title="Non lo ricordi bene? Rimettilo come Da ristudiare da capo nel piano">↺ Ristudia</button>` : ''}
        ${it.type === 'new' && !it.done ? `<button class="btn sm ghost" type="button" data-plan-swap="${o.x.id}" title="Metti un altro argomento al suo posto o spostalo a un altro giorno">↔ Cambia</button>` : ''}
        ${it.type === 'ol' || it.type === 'rev' ? `<button class="btn sm ${outlineOf(o.x) ? '' : 'ghost'}" type="button" data-prep-ol="${o.x.id}">Scaletta</button><a class="btn sm ghost" href="#/scaletta/eq/${o.x.id}" title="Ripeti a voce seguendo solo la scaletta">▶ Ripeti</a>` : ''}
        ${it.type !== 'ol' ? `<a class="btn sm ghost" href="#/viva/examq/${o.x.id}">Interrogami</a>` : ''}
      </div></li>`;
  };
  const tip = sel.extExam ? `Il giorno dell’esame di ${esc(sel.extExam)}: in questo piano niente di nuovo, e i ripassi passano al giorno dopo.`
    : sel.eve ? 'La vigilia: niente di nuovo. Ripeti a voce la frase d’apertura e i punti delle scalette (a partire dai più difficili), poi riposati.'
    : sel.sim && sel.noSim ? `Oggi c’è la simulazione di ${esc(sel.extSim || 'un altro esame')}: qui ripasso pre-esame leggero. La simulazione di questo esame è in un altro giorno.`
    : sel.sim ? 'Giorno pre-esame con simulazione: un esame orale completo, poi ripasso dei punti difficili e deboli.'
    : sel.pre ? 'Ripasso generale pre-esame: zero argomenti nuovi, solo consolidamento degli argomenti difficili, dei punti deboli e dei ripassi.'
    : sel.buf ? 'Giorno di margine: niente argomenti nuovi. Se hai voglia di studiare, usa ⏮ Anticipa per portare qui i ripassi o gli argomenti di domani.'
    : 'Prima gli argomenti nuovi (leggi la sezione, poi “Interrogami”), poi i ripassi: bastano la scaletta a voce e qualche flashcard.';
  const selAdvItems = !isToday ? sel.items.filter(it => it.o && !it.done && it.type !== 'sim' && it.type !== 'ol') : [];
  return `<section class="plan" aria-label="Piano fino all’esame">
    <div class="plan-head"><h2>Piano fino all’esame</h2>
      <div class="inline plan-head-acts">
        ${nextNonEmpty ? '<button class="btn sm primary" type="button" data-plan-act="adv" title="Porta su Oggi i ripassi (o gli argomenti nuovi) di domani o dei giorni dopo">⏮ Anticipa</button>' : ''}
        ${pl.advCount ? `<button class="btn sm ghost" type="button" data-plan-act="adv-undo" title="Rimette nei giorni originali le voci anticipate oggi">Annulla anticipo (${pl.advCount})</button>` : ''}
        ${pl.pp ? `<span class="plan-pp">⏭ Oggi rimandato: ${pl.pp.what === 'all' ? 'nuovi e ripassi' : 'solo i nuovi'}, ${pl.pp.how === 'shift' ? 'tutto il piano slitta di un giorno' : 'solo quelli di oggi'}</span><button class="btn sm ghost" type="button" data-plan-act="pp-undo">Annulla</button>`
          : '<button class="btn sm" type="button" data-plan-act="pp" title="Oggi non ce la fai? Sposta gli argomenti di oggi (o tutto il piano) più avanti">⏭ Rimanda</button>'}
        <button class="btn sm ghost" type="button" data-plan-act="pre" title="Quanti giorni prima dell’esame riservare al ripasso generale e alle simulazioni (zero argomenti nuovi)">Pre-esame: ${pl.preDays}g${pl.preDaysCustom === null ? '' : ' ✎'}</button>
        <button class="btn sm ghost" type="button" data-plan-act="buf" aria-pressed="${pl.bufOn}" title="Ogni 5 giorni un giorno senza argomenti nuovi, per recuperare i giorni che saltano">Margine: ${pl.bufOn ? 'sì' : 'no'}</button>
        ${pl.hasBefore ? `<button class="btn sm ghost" type="button" data-plan-act="tog" aria-pressed="${pl.together}" title="Il piano tiene conto del lavoro degli esami che vengono prima">Con gli altri esami: ${pl.together ? 'sì' : 'no'}</button>` : ''}
      </div>
      <p class="hint">${pl.fresh} da studiare (circa ${pl.perDay}/giorno), ${pl.ready} già pronti da ripassare${pl.preDays ? `, <b>${pl.preDays} ${pl.preDays === 1 ? 'giorno' : 'giorni'} pre-esame</b> di ripasso generale${pl.simN ? ` (con ${pl.simN} ${pl.simN === 1 ? 'simulazione' : 'simulazioni'})` : ''}` : ''}.${pl.hardMargin ? ` Gli argomenti <b>difficili</b> vengono studiati con ${pl.hardMargin} ${pl.hardMargin === 1 ? 'giorno' : 'giorni'} di margine extra prima della fase pre-esame e hanno ripassi più fitti (1, 2, 4, 7, 11g).` : ''}${pl.bufOn && (pl.buf || pl.bufUsed) ? ` ${pl.buf ? `${pl.buf} ${pl.buf === 1 ? 'giorno' : 'giorni'} di margine intermedi` : 'Nessun margine intermedio rimasto'}${pl.bufUsed ? ` (${pl.bufUsed} già ${pl.bufUsed === 1 ? 'usato' : 'usati'})` : ''}.` : ''}${planTogetherTxt(pl)}</p></div>
    <div class="plan-strip">${strip}</div>
    <div class="plan-sel">
      <p class="plan-title"><b>${esc(sel.i === 0 ? `Oggi, ${planLongLabel(sel.date)}` : sel.i === 1 ? `Domani, ${planLongLabel(sel.date)}` : planLongLabel(sel.date))}</b> <span class="muted-inline">${sel.items.length ? (isToday ? `${todo} da fare${sel.items.length - todo ? `, ${sel.items.length - todo} fatti` : ''}` : `${sel.items.length} ${sel.items.length === 1 ? 'cosa' : 'cose'}`) : 'niente in programma'}</span></p>
      <p class="hint plan-tip">${tip}</p>
      ${isToday && (!sel.items.length || todo === 0) && nextNonEmpty ? `
        <div class="plan-adv-box">
          <span>${!sel.items.length ? 'Oggi è segnato libero, ma puoi portarti avanti:' : 'Hai finito tutto quello di oggi! Vuoi portarti avanti?'}</span>
          <div class="inline">
            <button type="button" class="btn sm primary" data-plan-adv-day="${nextNonEmpty.i}">⏮ Anticipa da ${esc(planDayLabel(nextNonEmpty.date, nextNonEmpty.i).toLowerCase())}</button>
            <button type="button" class="btn sm ghost" data-plan-act="adv">Scegli cosa anticipare…</button>
          </div>
        </div>` : ''}
      ${sel.items.length ? `<ol class="plan-list">${sel.items.map(item).join('')}</ol>` : ''}
      <div class="inline plan-day-foot">
        ${!sel.pre && !sel.sim && !sel.eve && sel.i < (pl.studyN || pl.plan.length) ? `<button class="btn sm ghost plan-add" type="button" data-plan-add="${sel.date}">＋ Aggiungi un argomento a questo giorno</button>` : ''}
        ${selAdvItems.length ? `<button class="btn sm plan-add" type="button" data-plan-adv-day="${sel.i}">⏮ Anticipa tutto questo giorno a oggi (${selAdvItems.length})</button>` : ''}
      </div>
      ${!isToday && sel.items.length ? '<p class="hint">Usa <b>⏮ Oggi</b> su una voce (o il pulsante qui sopra) per spostarla su Oggi e poterla spuntare subito.</p>' : ''}
    </div>
  </section>`;
}
/* ---------- v4.71: scegliere tu gli argomenti del giorno e Rimanda ---------- */
async function planSave(key, fn) {
  const rec = eqPrepOf(key);
  if (!rec) return false;
  rec.plan = rec.plan || {};
  fn(rec.plan);
  await saveLink(rec);
  return true;
}
// scegli un argomento ancora da studiare (per prendere il posto di un altro o per aggiungerlo a un giorno)
function planPickSheet(key, list, { title, sub, dayDate, exclude = new Set() }) {
  return new Promise(resolve => {
    const prep = eqPrepOf(key);
    const pl = eqStudyPlan(list, prep);
    const dayIdx = pl ? pl.plan.findIndex(p => p.date === dayDate) : -1;
    const onDay = dayIdx >= 0 ? pl.plan[dayIdx].items.filter(it => it.type === 'new').map(it => it.o) : [];
    const whenOf = new Map();
    if (pl) pl.plan.forEach(p => p.items.forEach(it => { if (it.type === 'new' && it.o && !whenOf.has(it.o.x.id)) whenOf.set(it.o.x.id, p); }));
    const log = planLogOf(prep);
    const diff = eqDiffMap(list);
    const cands = list.filter(o => !exclude.has(o.x.id) && !(log[o.x.id] || []).length && !onDay.some(x => x.x.id === o.x.id));
    const sh = openSheet(`
      <h2>${esc(title)}</h2>
      ${sub ? `<p class="sheet-sub">${esc(sub)}</p>` : ''}
      <input type="search" class="input search" id="ppQ" placeholder="Cerca un argomento…" aria-label="Cerca un argomento">
      <ul class="list pick-list" id="ppList"></ul>
      <div class="modal-actions"><button class="btn ghost" type="button" data-ppk="no">Annulla</button></div>`, { label: title, onClose: v => resolve(v || null) });
    const draw = () => {
      const q = $('#ppQ', sh.el).value;
      const rows = cands.filter(o => matchTokens(`${o.x.q} ${eqCat(o.x)}`, q)).slice(0, 120);
      $('#ppList', sh.el).innerHTML = rows.map(o => {
        const d = (diff.get(o.x.id) || { d: 2 }).d;
        const twin = onDay.find(x => eqSimilar(x.x.q, o.x.q));
        const w = whenOf.get(o.x.id);
        const sub2 = [EQ_DIFF[d], w ? `nel piano: ${w.i === 0 ? 'oggi' : w.i === 1 ? 'domani' : planLongLabel(w.date)}` : o.r >= 0.7 ? 'già pronto' : '', eqCat(o.x) !== 'Senza categoria' ? eqCat(o.x) : ''].filter(Boolean).join(' · ');
        return `<li><button type="button" class="row" data-ppk="${o.x.id}"><span class="row-main"><span class="row-title">${esc(o.x.q)}</span><span class="row-sub">${esc(sub2)}${twin ? ` · <b class="warn-inline">⚠ simile a “${esc(twin.x.q)}”, che è già in questo giorno</b>` : ''}</span></span></button></li>`;
      }).join('') || '<li class="hint">Nessun argomento trovato.</li>';
    };
    draw();
    $('#ppQ', sh.el).addEventListener('input', draw);
    sh.el.addEventListener('click', e => {
      const b = e.target.closest('[data-ppk]');
      if (!b) return;
      sh.close(b.dataset.ppk === 'no' ? null : b.dataset.ppk);
    });
  });
}
async function planSwapFlow(key, list, id) {
  const prep = eqPrepOf(key);
  const pl = eqStudyPlan(list, prep);
  const day = pl && pl.plan.find(p => p.items.some(it => it.type === 'new' && it.o && it.o.x.id === id));
  const o = list.find(y => y.x.id === id);
  if (!day || !o) return false;
  const pinned = !!planPinsOf(prep)[id];
  const k = await actionSheet(`“${o.x.q}”`, [
    { key: 'swap', label: `↔ Metti un altro argomento al suo posto (${day.i === 0 ? 'oggi' : planLongLabel(day.date)})` },
    { key: 'move', label: '📅 Spostalo a un altro giorno' },
    ...(pinned ? [{ key: 'free', label: 'Lascia decidere all’app il giorno' }] : [])
  ]);
  if (!k) return false;
  if (k === 'swap') {
    const other = await planPickSheet(key, list, { title: 'Al suo posto…', sub: `${day.i === 0 ? 'Oggi' : planLongLabel(day.date)}: scegli l’argomento da studiare invece di “${o.x.q}”. Quello tolto andrà in un altro giorno.`, dayDate: day.date, exclude: new Set([id]) });
    if (!other) return false;
    await planSave(key, pl2 => {
      pl2.pins = { ...(pl2.pins || {}), [other]: day.date };
      if (pl2.pins[id] === day.date) delete pl2.pins[id];
      const aw = { ...(pl2.away || {}) };
      aw[id] = [...new Set([...(aw[id] || []), day.date])];
      pl2.away = aw;
    });
    toast('Fatto: il piano si è sistemato intorno alla tua scelta');
    return true;
  }
  if (k === 'move') {
    const opts = pl.plan.filter(p => !p.sim && !p.eve && p.date !== day.date).map(p => {
      const n = p.items.filter(it => it.type === 'new').length;
      const twin = p.items.find(it => it.type === 'new' && eqSimilar(it.o.x.q, o.x.q));
      return { key: p.date, label: `${p.i === 0 ? 'Oggi' : p.i === 1 ? 'Domani' : planLongLabel(p.date)} · ${n} ${n === 1 ? 'nuovo' : 'nuovi'}${p.extExam ? ` · 🎓 esame di ${p.extExam}` : ''}${twin ? ` · ⚠ c’è “${twin.o.x.q}”` : ''}` };
    });
    const to = await actionSheet('In quale giorno?', opts);
    if (!to) return false;
    await planSave(key, pl2 => {
      pl2.pins = { ...(pl2.pins || {}), [id]: to };
      if (pl2.away && pl2.away[id]) { pl2.away = { ...pl2.away, [id]: pl2.away[id].filter(d => d !== to) }; }
    });
    toast('Spostato');
    return true;
  }
  if (k === 'free') {
    await planSave(key, pl2 => { const p2 = { ...(pl2.pins || {}) }; delete p2[id]; pl2.pins = p2; });
    return true;
  }
  return false;
}
async function planAddFlow(key, list, dayDate) {
  const other = await planPickSheet(key, list, { title: 'Aggiungi a questo giorno', sub: `${dayDate === todayStr() ? 'Oggi' : planLongLabel(dayDate)}: l’argomento che scegli si studia questo giorno.`, dayDate });
  if (!other) return false;
  await planSave(key, pl2 => {
    pl2.pins = { ...(pl2.pins || {}), [other]: dayDate };
    if (pl2.away && pl2.away[other]) pl2.away = { ...pl2.away, [other]: pl2.away[other].filter(d => d !== dayDate) };
  });
  toast('Aggiunto');
  return true;
}
// Rimanda, come in StudyHub: cosa (solo i nuovi o anche i ripassi) e come (solo oggi o tutto il piano)
function planPostponeFlow(key) {
  return new Promise(resolve => {
    const sh = openSheet(`
      <h2>⏭ Rimanda</h2>
      <p class="sheet-sub">Oggi non ce la fai? Scegli cosa spostare: la data dell’esame non cambia.</p>
      <fieldset class="pp-set"><legend>Cosa</legend>
        <label class="check"><input type="radio" name="ppWhat" value="new" checked><span><b>Solo gli argomenti nuovi</b><br><small class="muted-inline">i ripassi di oggi restano</small></span></label>
        <label class="check"><input type="radio" name="ppWhat" value="all"><span><b>Nuovi e ripassi</b></span></label>
      </fieldset>
      <fieldset class="pp-set"><legend>Come</legend>
        <label class="check"><input type="radio" name="ppHow" value="day" checked><span><b>Solo quelli di oggi</b><br><small class="muted-inline">si distribuiscono nei prossimi giorni, il resto del piano non cambia</small></span></label>
        <label class="check"><input type="radio" name="ppHow" value="shift"><span><b>Fai slittare tutto di un giorno</b><br><small class="muted-inline">ogni giorno passa al successivo; quello che non ci sta più prima delle simulazioni va nei giorni meno pieni</small></span></label>
      </fieldset>
      <div class="modal-actions">
        <button class="btn ghost" type="button" data-ppx="no">Annulla</button>
        <button class="btn primary" type="button" data-ppx="ok">Rimanda</button>
      </div>`, { label: 'Rimanda', onClose: v => resolve(!!v) });
    sh.el.addEventListener('click', async e => {
      const b = e.target.closest('[data-ppx]');
      if (!b) return;
      if (b.dataset.ppx === 'no') { sh.close(false); return; }
      const what = $('input[name="ppWhat"]:checked', sh.el).value;
      const how = $('input[name="ppHow"]:checked', sh.el).value;
      const today = todayStr();
      await planSave(key, pl2 => {
        // gli argomenti che avevi messo tu: quelli di oggi vanno a domani; con “slitta” tutti avanti di un giorno
        const pins = { ...(pl2.pins || {}) };
        Object.keys(pins).forEach(id => { if (how === 'shift' ? pins[id] >= today : pins[id] === today) pins[id] = addDays(pins[id], 1); });
        pl2.pinsBefore = pl2.pins || {};
        pl2.pins = pins;
        pl2.pp = { date: today, what, how };
      });
      toast(how === 'shift' ? 'Rimandato: il piano slitta di un giorno' : 'Rimandato: quello di oggi va nei prossimi giorni');
      sh.close(true);
    });
  });
}
async function planPostponeUndo(key) {
  await planSave(key, pl2 => {
    if (pl2.pp && pl2.pp.date === todayStr() && pl2.pinsBefore) pl2.pins = pl2.pinsBefore;
    delete pl2.pinsBefore;
    delete pl2.pp;
  });
  toast('Rimando annullato');
}

/* ---------- v5.34: Anticipa ripassi / argomenti dei giorni dopo + Giorni pre-esame ---------- */
async function planAdvanceOne(key, id, kind = 'rev') {
  const today = todayStr();
  await planSave(key, pl2 => {
    const cur = pl2.adv && pl2.adv.date === today
      ? { date: today, rev: [...(pl2.adv.rev || [])], nw: [...(pl2.adv.nw || [])] }
      : { date: today, rev: [], nw: [] };
    if (kind === 'new') {
      if (!cur.nw.includes(id)) cur.nw.push(id);
      if (pl2.away && pl2.away[id]) pl2.away = { ...pl2.away, [id]: pl2.away[id].filter(d => d !== today) };
    } else {
      if (!cur.rev.includes(id)) cur.rev.push(id);
    }
    pl2.adv = cur;
  });
  toast(kind === 'new' ? 'Argomento anticipato su Oggi' : 'Ripasso anticipato su Oggi');
}

async function planAdvanceDay(key, pl, dayIdx) {
  const day = pl && pl.plan && pl.plan[dayIdx];
  if (!day) return false;
  const revs = day.items.filter(it => it.o && !it.done && (it.type === 'rev' || it.type === 'weak')).map(it => it.o.x.id);
  const nws = day.items.filter(it => it.o && !it.done && it.type === 'new').map(it => it.o.x.id);
  if (!revs.length && !nws.length) { toast('Niente da anticipare in questo giorno'); return false; }
  const today = todayStr();
  await planSave(key, pl2 => {
    const cur = pl2.adv && pl2.adv.date === today
      ? { date: today, rev: [...(pl2.adv.rev || [])], nw: [...(pl2.adv.nw || [])] }
      : { date: today, rev: [], nw: [] };
    cur.rev = [...new Set([...cur.rev, ...revs])];
    cur.nw = [...new Set([...cur.nw, ...nws])];
    pl2.adv = cur;
  });
  const tot = revs.length + nws.length;
  toast(`${tot} ${tot === 1 ? 'voce anticipata' : 'voci anticipate'} su Oggi da ${planDayLabel(day.date, day.i).toLowerCase()}`);
  return true;
}

function planAdvanceFlow(key, pl) {
  return new Promise(resolve => {
    const futureDays = (pl && pl.plan ? pl.plan : []).filter(p => p.i > 0 && p.items.some(it => it.o && !it.done && it.type !== 'sim' && it.type !== 'ol'));
    if (!futureDays.length) { toast('Non ci sono ripassi o argomenti futuri da anticipare'); resolve(false); return; }
    let selDayIdx = futureDays[0].i;
    const picked = new Set(); // 'rev:<id>' | 'new:<id>'
    const dayItemsOf = idx => {
      const p = pl.plan[idx];
      return p ? p.items.filter(it => it.o && !it.done && it.type !== 'sim' && it.type !== 'ol') : [];
    };
    const keyOfIt = it => `${it.type === 'new' ? 'new' : 'rev'}:${it.o.x.id}`;
    const seedDay = (idx, filter = 'rev') => {
      picked.clear();
      const its = dayItemsOf(idx);
      const revs = its.filter(it => it.type !== 'new');
      const use = filter === 'rev' ? (revs.length ? revs : its) : filter === 'new' ? its.filter(it => it.type === 'new') : its;
      use.forEach(it => picked.add(keyOfIt(it)));
    };
    seedDay(selDayIdx, 'rev');

    const sh = openSheet(`
      <h2>⏮ Anticipa su Oggi</h2>
      <p class="sheet-sub">Porta su <b>Oggi</b> i ripassi o gli argomenti dei prossimi giorni: potrai farli e spuntarli subito, e il resto del piano si aggiorna da solo.</p>
      <label class="field"><span>Da quale giorno anticipare?</span>
        <select class="input" id="advDaySel">${futureDays.map(p => {
          const rN = p.items.filter(it => it.o && !it.done && (it.type === 'rev' || it.type === 'weak')).length;
          const nN = p.items.filter(it => it.o && !it.done && it.type === 'new').length;
          return `<option value="${p.i}">${esc(p.i === 1 ? `Domani, ${planLongLabel(p.date)}` : planLongLabel(p.date))} (${[rN ? `${rN} rip.` : '', nN ? `${nN} nuovi` : ''].filter(Boolean).join(' · ')})</option>`;
        }).join('')}</select></label>
      <div class="inline" style="margin:6px 0 8px">
        <button type="button" class="btn sm ghost" data-advq="rev">Solo ripassi</button>
        <button type="button" class="btn sm ghost" data-advq="new">Solo nuovi</button>
        <button type="button" class="btn sm ghost" data-advq="all">Tutto il giorno</button>
        <button type="button" class="btn sm ghost" data-advq="none">Nessuno</button>
      </div>
      <ul class="cand pick-list pr-list" id="advList"></ul>
      <div class="modal-actions">
        <button type="button" class="btn ghost" data-advx="no">Annulla</button>
        <button type="button" class="btn primary" data-advx="ok">Anticipa su Oggi</button>
      </div>`, { label: 'Anticipa su Oggi', onClose: v => resolve(!!v) });

    const listEl = $('#advList', sh.el);
    const okBtn = $('[data-advx="ok"]', sh.el);
    const draw = () => {
      const its = dayItemsOf(selDayIdx);
      listEl.innerHTML = its.map(it => {
        const k = keyOfIt(it);
        const tag = it.type === 'new' ? (it.restudy ? 'Da ristudiare' : 'Da studiare') : PLAN_KIND[it.type];
        return `<li><label class="check"><input type="checkbox" value="${esc(k)}" ${picked.has(k) ? 'checked' : ''}>
          <span><span class="cand-f"><span class="plan-kind">${tag}</span> ${esc(it.o.x.q)}</span>
          <span class="cand-b">${EQ_DIFF[it.diff || 2]} · ${eqFreq(it.o.x)}×</span></span>
        </label></li>`;
      }).join('') || '<li class="hint">Nessuna voce disponibile in questo giorno.</li>';
      okBtn.disabled = !picked.size;
      okBtn.textContent = picked.size ? `Anticipa su Oggi (${picked.size})` : 'Anticipa su Oggi';
    };
    draw();
    $('#advDaySel', sh.el).addEventListener('change', e => {
      selDayIdx = +e.target.value;
      seedDay(selDayIdx, 'rev');
      draw();
    });
    listEl.addEventListener('change', e => {
      const cb = e.target.closest('input[type="checkbox"]');
      if (!cb) return;
      if (cb.checked) picked.add(cb.value); else picked.delete(cb.value);
      okBtn.disabled = !picked.size;
      okBtn.textContent = picked.size ? `Anticipa su Oggi (${picked.size})` : 'Anticipa su Oggi';
    });
    sh.el.addEventListener('click', async e => {
      const q = e.target.closest('[data-advq]');
      if (q) {
        const mode = q.dataset.advq;
        if (mode === 'none') picked.clear();
        else seedDay(selDayIdx, mode);
        draw();
        return;
      }
      const b = e.target.closest('[data-advx]');
      if (!b) return;
      if (b.dataset.advx === 'no') { sh.close(false); return; }
      const revs = [], nws = [];
      picked.forEach(k => {
        const [t, id] = k.split(':');
        if (t === 'new') nws.push(id); else revs.push(id);
      });
      const today = todayStr();
      await planSave(key, pl2 => {
        const cur = pl2.adv && pl2.adv.date === today
          ? { date: today, rev: [...(pl2.adv.rev || [])], nw: [...(pl2.adv.nw || [])] }
          : { date: today, rev: [], nw: [] };
        cur.rev = [...new Set([...cur.rev, ...revs])];
        cur.nw = [...new Set([...cur.nw, ...nws])];
        pl2.adv = cur;
      });
      const tot = revs.length + nws.length;
      toast(`${tot} ${tot === 1 ? 'voce anticipata' : 'voci anticipate'} su Oggi`);
      sh.close(true);
    });
  });
}

async function planAdvanceUndo(key) {
  await planSave(key, pl2 => { delete pl2.adv; });
  toast('Anticipi di oggi annullati');
}

async function planPreDaysFlow(key, pl) {
  const days = pl ? pl.days : 14;
  const maxOpt = Math.max(1, Math.min(7, days - 1));
  const def = planDefaultPreDays(days);
  const cur = pl && pl.preDaysCustom !== null ? pl.preDaysCustom : -1;
  const opts = [
    { key: 'auto', label: `Automatico (${def} ${def === 1 ? 'giorno' : 'giorni'} per questa data)`, cur: cur === -1 },
    ...Array.from({ length: maxOpt }, (_, i) => i + 1).map(n => ({
      key: String(n),
      label: `${n} ${n === 1 ? 'giorno' : 'giorni'} prima dell’esame (zero nuovi, solo ripasso e simulazioni)`,
      cur: cur === n
    })),
    { key: '0', label: 'Nessun giorno pre-esame (studia fino all’ultimo giorno)', cur: cur === 0 }
  ];
  const pick = await actionSheet('Giorni di margine pre-esame', opts);
  if (pick === null) return false;
  await planSave(key, pl2 => {
    if (pick === 'auto') delete pl2.preDays;
    else pl2.preDays = +pick;
    delete pl2.rate; delete pl2.rateFor; delete pl2.rateN;
  });
  toast(pick === 'auto' ? `Pre-esame automatico (${def}g)` : `Pre-esame impostato a ${pick} ${+pick === 1 ? 'giorno' : 'giorni'}`);
  return true;
}
async function planToggle(key, id, onDone) {
  const rec = eqPrepOf(key);
  if (!rec) return;
  const today = todayStr();
  rec.plan = rec.plan || {};
  const log = rec.plan.log = rec.plan.log || {};
  const cur = new Set(log[id] || []);
  const checking = !cur.has(today);
  if (checking) cur.add(today); else cur.delete(today);
  if (cur.size) log[id] = [...cur].sort(); else delete log[id];
  await saveLink(rec);
  if (checking && id !== '_sim') {
    const x = examQs().find(r => r.id === id);
    if (x && x.restudy) {
      delete x.restudy;
      await saveLink(x);
      toast('Ristudiato! Ora prosegue con i ripassi a 1, 3, 7 e 14 giorni');
    }
  }
  onDone();
}

/* =====================================================================
   v4.59: Pacchetto d’esame (.json)
   Un solo file porta dentro, per ogni argomento: la sezione con la
   risposta, la scaletta, le flashcard collegate alla sezione e le mappe
   HTML (schemi). Le sezioni si collegano alle domande d’esame della
   materia, così Preparazione, Interrogami ed Esame orale le usano subito.
   Si può reimportare: sezioni e mappe già arrivate non si doppiano, e un
   testo che hai modificato tu non viene sovrascritto.
   { type: 'nb-exam-pack', v: 1, title, root,
     items: [{ id, title, path: [cartelle], md, tags, outline: { open, points },
               examq, alt: [formulazioni], cards: [{ f, b, tags }],
               htmls: [{ id, name, file, html }],
               patches: [{ id, at: 'top' | 'section' | 'quote', sec, key, md, check }] }] }
   v4.69: un pacchetto può portare delle aggiunte (patches). Se la sezione
   è ancora come è arrivata, viene sostituita col testo nuovo; se l’hai
   modificata (cloze, evidenziazioni, note), le parti nuove si inseriscono
   al loro posto e tutto il resto resta com’è. Ogni aggiunta entra una volta sola.
   ===================================================================== */
const PACK_TYPE = 'nb-exam-pack';
const eqNormQ = t => foldAccents(String(t || '')).replace(/[^a-z0-9]+/g, ' ').trim();
// impronta del testo arrivato col pacchetto: serve a capire se poi l’hai modificato (senza tenerne una copia)
// dove va un’aggiunta: 'top' prima del primo titolo, 'section' in fondo alla parte “## N.”,
// 'quote' in fondo al riquadro che comincia con key (es. "> **Clinica**"); se non lo trovo, in fondo
function applyPackPatch(md, p) {
  const L = String(md || '').replace(/\r\n/g, '\n').split('\n');
  const block = String(p.md || '').trim().split('\n');
  const isH = l => /^#{1,2}\s/.test(l);
  let at = -1, inQuote = false;
  if (p.at === 'top') { at = L.findIndex(isH); if (at < 0) at = L.length; }
  else if (p.at === 'section') {
    const re = new RegExp(`^##\\s+${String(p.sec || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\.(\\s|$)`);
    const h = L.findIndex(l => re.test(l));
    if (h >= 0) { let j = h + 1; while (j < L.length && !isH(L[j])) j++; at = j; }
  } else if (p.at === 'quote' && p.key) {
    const h = L.findIndex(l => l.startsWith(p.key));
    if (h >= 0) { let j = h + 1; while (j < L.length && L[j].startsWith('>')) j++; at = j; inQuote = true; }
  }
  if (at < 0) at = L.length;
  let a = at;
  while (a > 0 && !L[a - 1].trim()) a--;
  const before = L.slice(0, a), after = L.slice(at);
  while (after.length && !after[0].trim()) after.shift();
  const out = inQuote ? [...before, ...block] : [...before, ...(before.length ? [''] : []), ...block];
  if (after.length) out.push('', ...after);
  return out.join('\n');
}
// la scrittura a mano in Leggi è agganciata ai blocchi per posizione: se il testo cambia,
// sposto ogni tratto sullo stesso blocco di prima (i blocchi uguali si riconoscono dal contenuto)
function remapInkBlocks(sec, oldMd, newMd) {
  const strokes = sec.ink && Array.isArray(sec.ink.strokes) ? sec.ink.strokes : null;
  if (!strokes || !strokes.length || oldMd === newMd) return;
  const sig = md => {
    const t = document.createElement('div');
    t.innerHTML = renderMd(md);
    return [...t.children].filter(el => el.tagName.toLowerCase() !== 'svg').map(el => `${el.tagName}|${el.textContent.replace(/\s+/g, ' ').trim().slice(0, 200)}`);
  };
  const A = sig(oldMd), B = sig(newMd), n = A.length, m = B.length;
  if (!n || !m) return;
  const L = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = A[i] === B[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const map = new Array(n).fill(-1);
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (A[i] === B[j]) { map[i] = j; i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) i++; else j++;
  }
  let lastO = -1, lastN = -1;
  for (let k = 0; k < n; k++) { if (map[k] >= 0) { lastO = k; lastN = map[k]; } else map[k] = Math.min(m - 1, lastN + (k - lastO)); }
  strokes.forEach(st => { if (Number.isInteger(st.b) && st.b >= 0 && st.b < n) st.b = map[st.b]; });
}
const packPatchesOf = it => (Array.isArray(it.patches) ? it.patches : []).filter(p => p && p.id && String(p.md || '').trim());
const packHash = t => { const s = String(t || ''); let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return `${(h >>> 0).toString(36)}:${s.length}`; };
function choosePackFile() {
  return new Promise(resolve => {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = '.json,application/json';
    inp.style.display = 'none';
    const done = f => { resolve(f); inp.remove(); };
    inp.addEventListener('change', () => done((inp.files || [])[0] || null), { once: true });
    inp.addEventListener('cancel', () => done(null), { once: true });
    document.body.appendChild(inp);
    inp.click();
  });
}
// l’argomento della banca che corrisponde a una voce del pacchetto
function eqMatchPackItem(item, qs) {
  const keys = [item.examq, ...(item.alt || [])].map(eqNormQ).filter(Boolean);
  if (!keys.length) return null;
  const same = qs.find(x => keys.includes(eqNormQ(x.q)));
  if (same) return same;
  const main = eqStems(item.examq || '');
  if (!main.length) return null;
  let best = null, bestSc = 0;
  qs.forEach(x => {
    const st = eqStems(x.q);
    if (!st.length) return;
    const hit = st.filter(t => main.includes(t)).length;
    const sc = hit / Math.min(st.length, main.length) + hit * 0.02;
    if (hit >= Math.min(2, st.length) && sc > bestSc) { best = x; bestSc = sc; }
  });
  return bestSc >= 0.6 ? best : null;
}
// il file del pacchetto; null (con un avviso) se non è un pacchetto d’esame
async function readPackFile(f) {
  let pack;
  try { pack = JSON.parse(await f.text()); } catch { toast('Il file non è un pacchetto d’esame leggibile', 'err'); return null; }
  if (!pack || pack.type !== PACK_TYPE || !Array.isArray(pack.items) || !pack.items.length) { toast('Questo file non è un pacchetto d’esame', 'err'); return null; }
  return pack;
}
// “12 sezioni, 3 scalette, 40 flashcard…”
function packSummary(pack) {
  const items = (pack.items || []).filter(it => it && it.id && it.title);
  const nSec = items.filter(it => String(it.md || '').trim()).length;
  const nCards = items.reduce((a, it) => a + (it.cards || []).length, 0);
  const nMaps = items.reduce((a, it) => a + (it.htmls || []).length, 0);
  const nOl = items.filter(it => it.outline).length;
  const nPatch = items.reduce((a, it) => a + packPatchesOf(it).length, 0);
  return [[nSec, 'sezioni'], [nOl, 'scalette'], [nCards, 'flashcard'], [nMaps, 'schemi HTML'], [nPatch, 'aggiunte']].filter(([n], i) => n || i === 0).map(([n, w]) => `${n} ${w}`).join(', ');
}
// v5.16: dalla Preparazione di una materia; il notebook si sceglie nella finestra
async function eqImportPack(key) {
  const f = await choosePackFile();
  if (!f) return;
  const pack = await readPackFile(f);
  if (!pack) return;
  const nbId = await eqPackSheet(key, pack);
  if (!nbId) return;
  // finito in un’altra materia: ti porto lì
  if (nbById(key) && nbId !== key) go(`#/nb/${nbId}`);
  else route();
}
// le domande d’esame a cui collegare le voci: quelle del notebook scelto (anche scritte col suo nome
// senza notebook) e, se la Preparazione era di una materia senza notebook, quelle di quella materia
function packQsFor(nbId, key) {
  const nb = nbById(nbId);
  const name = nb ? foldAccents(nb.name).trim() : '';
  const subjKey = key && !nbById(key) ? key : '';
  return examQs().filter(x => (nbId && x.notebookId === nbId) || (subjKey && eqSubjKey(x) === subjKey) || (!x.notebookId && name && foldAccents(x.subject || '').trim() === name))
    .sort((a, b) => a.q.localeCompare(b.q, 'it'));
}
// i notebook in cui ci sono già le sezioni di questo pacchetto
function packHomes(items) {
  const ids = new Set(items.map(it => it.id));
  return [...new Set(liveSecs().filter(s => s.packId && ids.has(s.packId)).map(s => s.notebookId))].filter(id => nbById(id));
}
// v5.16: il notebook si sceglie sempre (prima scelta: la materia da cui arrivi); risolve con l’id del notebook, o null
function eqPackSheet(key, pack, { nbId: prefNb = '' } = {}) {
  return new Promise(resolve => {
    const items = pack.items.filter(it => it && it.id && it.title);
    const linkable = items.filter(it => it.examq);
    const nbs = state.notebooks.filter(n => !n.kind).sort((a, b) => String(a.name).localeCompare(String(b.name), 'it'));
    if (!nbs.length) { toast('Crea prima un notebook', 'err'); resolve(null); return; }
    const fold = t => foldAccents(String(t || '')).trim();
    const byName = t => {
      const f = fold(t);
      if (!f) return null;
      return nbs.find(n => fold(n.name) === f) || nbs.find(n => { const k = fold(n.name); return k.length > 3 && f.includes(k); }) || null;
    };
    const homes = packHomes(items);
    const start = nbs.find(n => n.id === key) || nbs.find(n => n.id === prefNb)
      || (key && !nbById(key) ? byName(eqSubjLabel(key)) : null)
      || byName(pack.subject) || byName(pack.title)
      || (homes.length === 1 ? nbs.find(n => n.id === homes[0]) : null) || nbs[0];
    let qs = [];
    const opt = (x, cur) => `<option value="${x.id}" ${cur === x ? 'selected' : ''}>${esc(x.q.length > 90 ? `${x.q.slice(0, 88)}…` : x.q)}</option>`;
    const sh = openSheet(`
      <h2>Importa il pacchetto d’esame</h2>
      <p class="sheet-sub">${esc(pack.title || 'Pacchetto')}: ${packSummary(pack)}.</p>
      ${pack.update ? `<p class="hint"><b>È un aggiornamento.</b> Le sezioni che non hai toccato vengono sostituite con la versione nuova. In quelle che hai modificato (cloze, evidenziazioni, note) aggiungo solo le parti nuove, al loro posto: il tuo lavoro resta com’è.${pack.note ? ` ${esc(pack.note)}` : ''}</p>` : ''}
      <label class="field"><span>In quale notebook?</span><select class="input" id="pkNb">${nbs.map(n => `<option value="${n.id}" ${n === start ? 'selected' : ''}>${esc(n.name)}</option>`).join('')}</select></label>
      <p class="hint" id="pkWhere"></p>
      <p class="hint warn-hint" id="pkWarn" hidden></p>
      <div class="eq-rs-opts">
        <label class="check"><input type="checkbox" id="pkSecs" checked><span>Sezioni con le risposte</span></label>
        <label class="check"><input type="checkbox" id="pkMaps" checked><span>Schemi HTML</span></label>
        <label class="check"><input type="checkbox" id="pkCards" checked><span>Flashcard (ognuna nella sezione del suo argomento)</span></label>
        <label class="check"><input type="checkbox" id="pkOl" checked><span>Scalette nelle domande d’esame e nelle sezioni</span></label>
        <label class="check"><input type="checkbox" id="pkOlOver"><span>Sostituisci anche le scalette che hai già scritto</span></label>
      </div>
      <div id="pkLink"></div>
      <p class="hint" id="pkMsg"></p>
      <div class="modal-actions">
        <button class="btn ghost" type="button" data-pk="no">Annulla</button>
        <button class="btn primary" type="button" data-pk="ok">Importa</button>
      </div>`, { label: 'Importa il pacchetto d’esame', onClose: v => resolve(v || null) });
    // dove va e, se la materia cambia, con quali domande d’esame si collega
    const draw = () => {
      const nb = nbById($('#pkNb', sh.el).value);
      if (!nb) return;
      const here = homes.includes(nb.id);
      $('#pkWhere', sh.el).innerHTML = `Va nel notebook <b>${esc(nb.name)}</b>, nella cartella “${esc(pack.root || 'Pacchetto d’esame')}”.${here ? ' L’hai già importato qui: quello che c’è già non si doppia.' : ''}`;
      const other = homes.filter(id => id !== nb.id).map(id => nbById(id)?.name).filter(Boolean);
      const warn = $('#pkWarn', sh.el);
      warn.hidden = here || !other.length;
      warn.innerHTML = other.length ? `Questo pacchetto è già in <b>${other.map(esc).join('</b> e <b>')}</b>: qui ne crei una copia. Per aggiornarlo, scegli quel notebook.` : '';
      qs = packQsFor(nb.id, key);
      const guess = new Map(linkable.map(it => [it.id, eqMatchPackItem(it, qs)]));
      $('#pkLink', sh.el).innerHTML = !linkable.length ? ''
        : !qs.length ? `<p class="hint" style="margin-top:10px"><b>Collegamento alle domande d’esame.</b> ${esc(nb.name)} non ha ancora domande d’esame: le sezioni si importano lo stesso. Dopo aver importato le domande, reimporta il pacchetto per collegarle (non crea doppioni).</p>`
        : `<p class="hint" style="margin-top:10px"><b>Collegamento alle domande d’esame di ${esc(nb.name)}.</b> ${[...guess.values()].filter(Boolean).length} su ${linkable.length} abbinate da sole: controlla quelle vuote o sbagliate.</p>
      <div class="pk-list">${linkable.map((it, i) => `
        <label class="field pk-row ${guess.get(it.id) ? '' : 'pk-miss'}"><span>${esc(it.title)}</span>
          <select class="input" data-pk-match="${i}"><option value="">— non collegare —</option>${qs.map(x => opt(x, guess.get(it.id))).join('')}</select></label>`).join('')}</div>`;
    };
    draw();
    let busy = false;
    sh.el.addEventListener('change', e => {
      if (e.target.id === 'pkNb') { draw(); return; }
      const s = e.target.closest('[data-pk-match]');
      if (s) s.closest('.pk-row').classList.toggle('pk-miss', !s.value);
    });
    sh.el.addEventListener('click', async e => {
      const b = e.target.closest('[data-pk]');
      if (!b || busy) return;
      if (b.dataset.pk === 'no') { sh.close(null); return; }
      const nbId = $('#pkNb', sh.el).value;
      const nb = nbById(nbId);
      if (!nb) { toast('Scegli un notebook', 'err'); return; }
      const matches = new Map();
      $$('[data-pk-match]', sh.el).forEach(s => { const x = qs.find(q => q.id === s.value); if (x) matches.set(linkable[+s.dataset.pkMatch].id, x); });
      const opts = { secs: $('#pkSecs', sh.el).checked, maps: $('#pkMaps', sh.el).checked, cards: $('#pkCards', sh.el).checked, ol: $('#pkOl', sh.el).checked, olOver: $('#pkOlOver', sh.el).checked };
      busy = true;
      b.disabled = true;
      $('#pkNb', sh.el).disabled = true;
      const msg = $('#pkMsg', sh.el);
      try {
        const r = await eqApplyPack(nbId, pack, items, matches, opts, t => { msg.textContent = t; });
        sh.close(nbId);
        toast(`${nb.name}: ${pack.update
          ? `${r.secUpd} sezioni aggiornate${r.secPatch ? `, ${r.secPatch} con le tue modifiche conservate` : ''}${r.secNew ? `, ${r.secNew} nuove` : ''}${r.secSame ? `, ${r.secSame} erano già aggiornate` : ''}`
          : `${r.secNew} sezioni nuove${r.secUpd ? `, ${r.secUpd} aggiornate` : ''}${r.secPatch ? `, ${r.secPatch} con le aggiunte` : ''}, ${r.cards} flashcard, ${r.maps} schemi, ${r.ol} scalette, ${r.linked} domande collegate`}`);
      } catch (err) {
        msg.textContent = err.message || 'Importazione non riuscita';
        busy = false;
        b.disabled = false;
        $('#pkNb', sh.el).disabled = false;
      }
    });
  });
}
async function eqApplyPack(nbId, pack, items, matches, opts, progress = () => {}) {
  const job = { nbId, groupId: null };
  const r = { secNew: 0, secUpd: 0, secPatch: 0, secSame: 0, cards: 0, maps: 0, ol: 0, linked: 0 };
  const now = Date.now();
  const olOf = it => (it.outline && (String(it.outline.open || '').trim() || (it.outline.points || []).length) ? { open: String(it.outline.open || '').trim(), points: (it.outline.points || []).map(String).filter(Boolean).slice(0, 12), t: now } : null);
  const bySec = new Map();
  let k = 0;
  for (const it of items) {
    k++;
    progress(`Importo ${k} di ${items.length}: ${it.title}`);
    const md = String(it.md || '');
    const wantMd = opts.secs && md.trim();
    const wantMaps = opts.maps && (it.htmls || []).length;
    const wantCards = opts.cards && (it.cards || []).length;
    const ol = opts.ol ? olOf(it) : null;
    let sec = state.sections.find(s => s.notebookId === nbId && s.packId === it.id);
    let fromPack = false;
    if (!sec && !wantMd && !wantMaps && !(wantCards && md.trim())) continue;
    if (!sec) {
      const groupId = await ensureTopicGroup(job, [pack.root || 'Pacchetto d’esame', ...(it.path || [])].map(String).filter(Boolean));
      sec = newSection(nbId, { title: it.title, md: wantMd || wantCards ? md : '', groupId, source: pack.title || '' });
      sec.packId = it.id;
      if (Array.isArray(it.tags) && it.tags.length) sec.tags = parseTags(it.tags.join(','));
      fromPack = !!sec.md;
      if (fromPack && packPatchesOf(it).length) sec.packPatches = packPatchesOf(it).map(p => p.id);
      r.secNew++;
    } else if (wantMd && sec.md !== md && (!String(sec.md || '').trim() || packHash(sec.md) === sec.packHash)) {
      // aggiorno solo se il testo è ancora quello arrivato col pacchetto (non l’hai toccato)
      remapInkBlocks(sec, sec.md, md);
      sec.md = md;
      fromPack = true;
      if (packPatchesOf(it).length) sec.packPatches = [...new Set([...(sec.packPatches || []), ...packPatchesOf(it).map(p => p.id)])];
      r.secUpd++;
    } else if (opts.secs && packPatchesOf(it).length) {
      // l’hai modificata: aggiungo solo le parti nuove, al loro posto, e lascio il resto com’è
      const done = new Set(sec.packPatches || []);
      const todo = packPatchesOf(it).filter(p => !done.has(p.id));
      let n = 0;
      for (const p of todo) {
        if (!String(sec.md || '').includes(String(p.check || p.md).trim())) {
          const nm = applyPackPatch(sec.md, p);
          remapInkBlocks(sec, sec.md, nm);
          sec.md = nm;
          n++;
        }
        done.add(p.id);
      }
      sec.packPatches = [...done];
      if (n) r.secPatch++; else r.secSame++;
    } else if (wantMd && sec.md === md) r.secSame++;
    if (ol && (!outlineOf(sec) || opts.olOver)) sec.outline = { ...ol };
    if (wantMaps) {
      for (const h of it.htmls) {
        if (!h || !h.html || (sec.htmls || []).some(e => e.packId && e.packId === h.id)) continue;
        const file = new File([h.html], h.file || `${h.name || it.title}.html`, { type: 'text/html' });
        const rec = await storeHtmlFile(file, nbId);
        rec.packId = h.id || '';
        if (h.name) rec.name = h.name;
        sec.htmls = [...(sec.htmls || []), rec];
        r.maps++;
      }
    }
    await saveSection(sec);
    // il testo com’è arrivato (dopo le riparazioni di saveSection): serve a capire se poi lo modifichi
    if (fromPack) { sec.packHash = packHash(sec.md); await DB.put('sections', sec); }
    bySec.set(it.id, sec);
    if (wantCards) {
      const have = new Set(cardsOfSection(sec.id).map(c => eqNormQ(c.front)));
      const add = [];
      it.cards.forEach(c => {
        const f = String(c.f || c.front || '').trim(), bk = String(c.b || c.back || '').trim();
        if (!f || !bk || have.has(eqNormQ(f))) return;
        have.add(eqNormQ(f));
        const card = newCard(nbId, { front: f, back: bk, sectionId: sec.id });
        const tg = Array.isArray(c.tags) ? c.tags : c.tags ? String(c.tags).split(/[,;]/) : [];
        if (tg.length) card.tags = parseTags(tg.join(','));
        add.push(card);
      });
      if (add.length) { await saveCards(add); r.cards += add.length; }
    }
  }
  // le domande d’esame: sezione collegata e scaletta
  const changed = [];
  for (const it of items) {
    const x = matches.get(it.id);
    const sec = bySec.get(it.id) || state.sections.find(s => s.notebookId === nbId && s.packId === it.id);
    if (!x) continue;
    let ch = false;
    if (sec && !eqLiveSecs(x).some(s => s.id === sec.id)) { x.secIds = [...eqLiveSecs(x).map(s => s.id), sec.id]; ch = true; r.linked++; }
    const ol = opts.ol ? olOf(it) : null;
    if (ol && (!outlineOf(x) || opts.olOver)) { x.outline = { ...ol }; ch = true; r.ol++; }
    if (ch) { x.updated = now; changed.push(x); }
  }
  if (changed.length) { await DB.bulkPut('links', changed); scheduleSync(); }
  return r;
}


/* =====================================================================
   v3.88: Mappa dei collegamenti di una materia
   Sezioni, cartelle, lezioni e domande d’esame come nodi, uniti dai
   collegamenti che ci sono già ([[rimandi]], lezioni e segnalibri collegati,
   domande d’esame). Il colore dice quanto sei pronta; la grandezza, quanto
   l’argomento esce all’esame. I buchi si vedono a colpo d’occhio.
   ===================================================================== */
const graphState = { lessons: true, orphans: true, labels: true };
function graphData(nb) {
  const secs = secsOf(nb.id);
  const nodes = [], edges = [], byId = new Map();
  const add = n => { nodes.push(n); byId.set(n.id, n); return n; };
  const link = (a, b, kind) => { if (a !== b && byId.has(a) && byId.has(b) && !edges.some(e => e.kind === kind && ((e.a === a && e.b === b) || (e.a === b && e.b === a)))) edges.push({ a, b, kind }); };
  add({ id: 'nb', kind: 'nb', label: nb.name, r: 16 });
  groupsOf(nb).forEach(g => add({ id: `g:${g.id}`, kind: 'grp', label: g.name, r: 11, g }));
  groupsOf(nb).forEach(g => { const p = groupParent(nb, g); link(`g:${g.id}`, p ? `g:${p.id}` : 'nb', 'tree'); });
  secs.forEach(s => {
    const rd = eqReadiness({}, [s]);
    add({ id: s.id, kind: 'sec', label: s.title, s, rd, lv: !rd.known ? 'new' : rd.r >= 0.7 ? 'ok' : rd.r >= 0.4 ? 'mid' : 'ko', exam: 0, eqs: [], lessons: [] });
    link(s.id, s.groupId && byId.has(`g:${s.groupId}`) ? `g:${s.groupId}` : 'nb', 'tree');
  });
  // rimandi [[…]] tra le sezioni
  const byTitle = new Map(secs.map(s => [s.title.trim().toLowerCase(), s]));
  secs.forEach(s => [...String(s.md || '').matchAll(XREF_RE)].forEach(m => { const t = byTitle.get(m[1].trim().toLowerCase()) || byTitle.get(xrefTarget(m[1]).title.toLowerCase()); if (t) link(s.id, t.id, 'xref'); }));
  // domande d’esame: pesano sulle loro sezioni; quelle senza sezione sono nodi a parte
  const st = eqStructOf(nb.id);
  const w = eqWeightFn(nb.id);
  eqOfSubj(nb.id).filter(x => !st || st.map?.[eqCat(x)] !== 'off').forEach(x => {
    const g = eqGuessSecs(x);
    if (g.secs.length) g.secs.forEach(s => { const n = byId.get(s.id); if (n) { n.exam += w(x) / g.secs.length; n.eqs.push(x); } });
    else if (graphState.orphans) add({ id: `q:${x.id}`, kind: 'eq', label: x.q, q: x, exam: w(x), r: 5 + Math.min(9, Math.sqrt(w(x)) * 1.6) });
  });
  nodes.filter(n => n.kind === 'sec').forEach(n => { n.r = 7 + Math.min(11, Math.sqrt(n.exam) * 2.2); });
  // le domande senza sezione stanno vicino alla loro macro-categoria, tra loro
  const cats = new Map();
  nodes.filter(n => n.kind === 'eq').forEach(n => { const c = eqCat(n.q); if (!cats.has(c)) cats.set(c, []); cats.get(c).push(n); });
  cats.forEach(list => list.forEach((n, i) => { if (i) link(list[0].id, n.id, 'cat'); else link('nb', n.id, 'far'); }));
  // lezioni
  if (graphState.lessons) audiosOf(nb).forEach(a => {
    const ids = [...new Set([...(a.secIds || []), ...(a.marks || []).flatMap(m => m.secIds || [])])].filter(id => byId.has(id));
    add({ id: `a:${a.id}`, kind: 'lz', label: a.name, a, r: 6 });
    if (ids.length) ids.forEach(id => { link(`a:${a.id}`, id, 'lz'); byId.get(id).lessons.push(a); });
    else link(`a:${a.id}`, 'nb', 'tree');
  });
  return { nodes, edges, byId };
}
// disposizione a molle: i nodi si respingono, i collegamenti li tengono vicini
function graphLayout({ nodes, edges, byId }) {
  const n = nodes.length;
  const R = 60 + Math.sqrt(n) * 38;
  const grp = nodes.filter(x => x.kind === 'grp');
  nodes.forEach((x, i) => {
    if (x.kind === 'nb') { x.x = 0; x.y = 0; return; }
    const ang = x.kind === 'grp' ? (grp.indexOf(x) / Math.max(1, grp.length)) * Math.PI * 2 : (i / n) * Math.PI * 2;
    const rad = x.kind === 'grp' ? R * 0.45 : R * (0.6 + ((i * 37) % 40) / 100);
    x.x = Math.cos(ang) * rad; x.y = Math.sin(ang) * rad;
  });
  // le sezioni partono vicino alla loro cartella
  edges.filter(e => e.kind === 'tree').forEach(e => { const a = byId.get(e.a), b = byId.get(e.b); if (a.kind === 'sec' && b.kind === 'grp') { const k = (nodes.indexOf(a) * 2.4); a.x = b.x + Math.cos(k) * 60; a.y = b.y + Math.sin(k) * 60; } });
  const len = { tree: 100, xref: 120, lz: 100, cat: 75, far: 210 };
  const steps = n > 500 ? 120 : n > 250 ? 200 : 320;
  for (let it = 0; it < steps; it++) {
    const cool = 1 - it / steps;
    nodes.forEach(x => { x.fx = -x.x * 0.007; x.fy = -x.y * 0.007; });
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const a = nodes[i], b = nodes[j];
      let dx = a.x - b.x, dy = a.y - b.y;
      let d2 = dx * dx + dy * dy;
      if (d2 > 160000) continue;
      if (d2 < 0.01) { dx = (i % 3) - 1 + 0.1; dy = (j % 3) - 1 + 0.1; d2 = dx * dx + dy * dy; }
      const d = Math.sqrt(d2);
      const f = (3600 + (a.r + b.r) * 60) / d2;
      a.fx += (dx / d) * f; a.fy += (dy / d) * f; b.fx -= (dx / d) * f; b.fy -= (dy / d) * f;
    }
    edges.forEach(e => {
      const a = byId.get(e.a), b = byId.get(e.b);
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.sqrt(dx * dx + dy * dy) || 1;
      const f = (d - (len[e.kind] || 80)) * 0.03;
      a.fx += (dx / d) * f; a.fy += (dy / d) * f; b.fx -= (dx / d) * f; b.fy -= (dy / d) * f;
    });
    nodes.forEach(x => {
      if (x.kind === 'nb') return;
      const m = Math.sqrt(x.fx * x.fx + x.fy * x.fy) || 1;
      const lim = 2 + 22 * cool;
      x.x += (x.fx / m) * Math.min(m, lim); x.y += (x.fy / m) * Math.min(m, lim);
    });
  }
}
function viewGraph(nbId) {
  if (!nbId) {
    const nbs = state.notebooks.filter(n => !n.kind && secsOf(n.id).length);
    setView(`<header class="page-head"><div><h1>Mappa dei collegamenti</h1><p class="lede">Tutta una materia in un colpo d’occhio: sezioni, lezioni e domande d’esame, colorate per quanto sei pronta.</p></div></header>
      ${nbs.length ? `<ul class="list">${nbs.map(nb => `<li><a class="row" href="#/graph/${nb.id}"><span class="row-main"><span class="row-title">${esc(nb.name)}</span><span class="row-sub">${secsOf(nb.id).length} sezioni</span></span></a></li>`).join('')}</ul>` : '<div class="empty"><p>Crea prima un notebook con delle sezioni.</p></div>'}`);
    return;
  }
  const nb = nbById(nbId);
  if (!nb) return notFound('Questo notebook');
  const G = graphData(nb);
  graphLayout(G);
  const secN = G.nodes.filter(n => n.kind === 'sec');
  const cnt = lv => secN.filter(n => n.lv === lv).length;
  const orph = G.nodes.filter(n => n.kind === 'eq').length;
  const pad = 60;
  const minX = Math.min(...G.nodes.map(n => n.x)) - pad, maxX = Math.max(...G.nodes.map(n => n.x)) + pad;
  const minY = Math.min(...G.nodes.map(n => n.y)) - pad, maxY = Math.max(...G.nodes.map(n => n.y)) + pad;
  const cut = (t, k) => (t.length > k ? `${t.slice(0, k - 1)}…` : t);
  const shape = n => {
    if (n.kind === 'lz') return `<rect x="${-n.r}" y="${-n.r}" width="${n.r * 2}" height="${n.r * 2}" rx="2" transform="rotate(45)"/>`;
    return `<circle r="${n.r}"/>`;
  };
  setView(`
    <a class="back" href="#/nb/${nb.id}">${esc(nb.name)}</a>
    <header class="page-head"><div><h1>Mappa dei collegamenti</h1><p class="lede">${esc(nb.name)}: ${secN.length} sezioni${cnt('ok') ? `, ${cnt('ok')} pronte` : ''}${cnt('mid') + cnt('ko') ? `, ${cnt('mid') + cnt('ko')} da rivedere` : ''}${cnt('new') ? `, ${cnt('new')} mai studiate` : ''}${orph ? `; ${orph} argomenti d’esame senza una sezione` : ''}.</p></div>
      ${eqOfSubj(nb.id).length ? `<a class="btn" href="#/examq/prep/${encodeURIComponent(nb.id)}">Preparazione all’esame</a>` : ''}</header>
    <div class="gr-tools">
      <span class="gr-leg"><i class="lv-ok"></i>pronta</span><span class="gr-leg"><i class="lv-mid"></i>da rivedere</span><span class="gr-leg"><i class="lv-ko"></i>indietro</span><span class="gr-leg"><i class="lv-new"></i>mai studiata</span>
      <span class="gr-leg"><i class="k-eq"></i>domanda d’esame senza sezione</span><span class="gr-leg"><i class="k-lz"></i>lezione</span>
      <span class="gr-leg muted-inline">più grande = esce di più all’esame</span>
    </div>
    <div class="gr-tools">
      <label class="check"><input type="checkbox" data-gr="lessons" ${graphState.lessons ? 'checked' : ''}><span>Lezioni</span></label>
      <label class="check"><input type="checkbox" data-gr="orphans" ${graphState.orphans ? 'checked' : ''}><span>Domande senza sezione</span></label>
      <label class="check"><input type="checkbox" data-gr="labels" ${graphState.labels ? 'checked' : ''}><span>Nomi</span></label>
      <span class="gr-zoom"><button class="btn sm ghost" type="button" data-gz="-1" aria-label="Rimpicciolisci">−</button><button class="btn sm ghost" type="button" data-gz="0">Tutta</button><button class="btn sm ghost" type="button" data-gz="1" aria-label="Ingrandisci">+</button></span>
    </div>
    <div class="gr-box ${graphState.labels ? '' : 'no-labels'}" id="grBox">
      <svg id="grSvg" viewBox="${minX} ${minY} ${maxX - minX} ${maxY - minY}" role="img" aria-label="Mappa dei collegamenti di ${esc(nb.name)}">
        <g class="gr-edges">${G.edges.map(e => { const a = G.byId.get(e.a), b = G.byId.get(e.b); return `<line class="e-${e.kind}" data-a="${esc(e.a)}" data-b="${esc(e.b)}" x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}"/>`; }).join('')}</g>
        <g class="gr-nodes">${G.nodes.map(n => `<g class="gn k-${n.kind} ${n.lv ? `lv-${n.lv}` : ''}" data-n="${esc(n.id)}" transform="translate(${n.x.toFixed(1)} ${n.y.toFixed(1)})" tabindex="0" role="button" aria-label="${esc(n.label)}">${shape(n)}<text y="${n.r + 11}" text-anchor="middle">${esc(cut(n.label, n.kind === 'sec' || n.kind === 'eq' ? 26 : 34))}</text></g>`).join('')}</g>
      </svg>
      <div class="gr-card" id="grCard" hidden></div>
    </div>
    <p class="hint">Tocca un nodo per vedere a cosa è collegato e aprirlo. Trascina per spostarti, rotellina o due dita per ingrandire. Le linee tratteggiate sono i rimandi [[…]] tra le sezioni; quelle viola portano alle lezioni.</p>`);
  const svg = $('#grSvg'), box = $('#grBox'), card = $('#grCard');
  const full = { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
  let vb = { ...full };
  const apply = () => { svg.setAttribute('viewBox', `${vb.x} ${vb.y} ${vb.w} ${vb.h}`); box.classList.toggle('far', vb.w > 1500); };
  apply();
  const zoomAt = (f, cx, cy) => {
    const r = svg.getBoundingClientRect();
    const px = cx === undefined ? 0.5 : (cx - r.left) / r.width, py = cy === undefined ? 0.5 : (cy - r.top) / r.height;
    const w = Math.max(160, Math.min(full.w * 1.5, vb.w * f)), h = w * (vb.h / vb.w);
    vb = { x: vb.x + (vb.w - w) * px, y: vb.y + (vb.h - h) * py, w, h };
    apply();
  };
  $$('[data-gz]').forEach(b => b.addEventListener('click', () => { if (b.dataset.gz === '0') { vb = { ...full }; apply(); } else zoomAt(b.dataset.gz === '1' ? 0.7 : 1.4); }));
  svg.addEventListener('wheel', e => { e.preventDefault(); zoomAt(e.deltaY > 0 ? 1.15 : 0.87, e.clientX, e.clientY); }, { passive: false });
  // trascina per spostarti, due dita per ingrandire
  const pts = new Map();
  let moved = false, pinch = 0;
  svg.addEventListener('pointerdown', e => { pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved = false; if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); } });
  svg.addEventListener('pointermove', e => {
    const p = pts.get(e.pointerId);
    if (!p) return;
    const r = svg.getBoundingClientRect();
    if (pts.size === 2) {
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const [a, b] = [...pts.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch && d) { zoomAt(pinch / d, (a.x + b.x) / 2, (a.y + b.y) / 2); pinch = d; moved = true; }
      return;
    }
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    if (!moved && Math.hypot(dx, dy) < 5) return;
    if (!moved) { try { svg.setPointerCapture(e.pointerId); } catch { /* niente */ } }
    moved = true;
    const k = Math.max(vb.w / r.width, vb.h / r.height);
    vb.x -= dx * k; vb.y -= dy * k;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    apply();
  });
  const up = e => { pts.delete(e.pointerId); if (pts.size < 2) pinch = 0; };
  svg.addEventListener('pointerup', up);
  svg.addEventListener('pointercancel', up);
  const neigh = id => new Set(G.edges.filter(e => e.a === id || e.b === id).map(e => (e.a === id ? e.b : e.a)));
  const select = id => {
    const n = id ? G.byId.get(id) : null;
    const nb2 = n ? neigh(id) : null;
    $$('.gn', svg).forEach(g => { g.classList.toggle('sel', g.dataset.n === id); g.classList.toggle('dim', !!n && g.dataset.n !== id && !nb2.has(g.dataset.n)); });
    $$('.gr-edges line', svg).forEach(l => { const on = !!n && (l.dataset.a === id || l.dataset.b === id); l.classList.toggle('on', on); l.classList.toggle('dim', !!n && !on); });
    card.hidden = !n;
    if (!n) return;
    const chips = why => why.map(w => `<span class="chip ${w.bad ? 'bad' : 'good'}">${esc(w.t)}</span>`).join(' ');
    let html = '';
    if (n.kind === 'sec') {
      const xl = [...nb2].map(i => G.byId.get(i)).filter(x => x && x.kind === 'sec');
      html = `<p class="gr-k">Sezione${groupPathText(n.s) ? ` · ${esc(groupPathText(n.s))}` : ''}</p><h3>${esc(n.s.title)}</h3>
        <p class="prep-why">${n.lv === 'ok' ? '<span class="chip good">pronta</span> ' : ''}${chips(n.rd.why)}</p>
        ${n.eqs.length ? `<p class="gr-l"><b>All’esame:</b> ${n.eqs.sort((a, b) => eqFreq(b) - eqFreq(a)).slice(0, 4).map(x => `${esc(cut(x.q, 60))} <small>${eqFreq(x)}×</small>`).join(' · ')}</p>` : '<p class="gr-l muted-inline">Nessuna domanda d’esame collegata.</p>'}
        ${n.lessons.length ? `<p class="gr-l"><b>Nelle lezioni:</b> ${n.lessons.map(a => esc(a.name)).join(', ')}</p>` : ''}
        ${xl.length ? `<p class="gr-l"><b>Rimandi:</b> ${xl.slice(0, 6).map(x => `<button type="button" class="link-btn" data-go="${x.id}">${esc(x.label)}</button>`).join(', ')}</p>` : ''}
        <div class="inline"><a class="btn sm primary" href="#/sec/${n.s.id}">Apri</a><a class="btn sm" href="#/viva/sec/${n.s.id}">Interrogami</a></div>`;
    } else if (n.kind === 'eq') {
      html = `<p class="gr-k">Domanda d’esame senza sezione${eqCat(n.q) !== 'Senza categoria' ? ` · ${esc(eqCat(n.q))}` : ''}</p><h3>${esc(n.q.q)}</h3>
        <p class="gr-l">${esc(eqMeta(n.q))}. Nei tuoi appunti non trovo una sezione su questo argomento: se c’è, collegala.</p>
        <div class="inline"><a class="btn sm primary" href="#/viva/examq/${n.q.id}">Interrogami</a><button class="btn sm" type="button" data-gr-edit="${n.q.id}">Collega una sezione</button></div>`;
    } else if (n.kind === 'lz') {
      const ss = [...nb2].map(i => G.byId.get(i)).filter(x => x && x.kind === 'sec');
      html = `<p class="gr-k">Lezione</p><h3>${esc(n.a.name)}</h3>
        <p class="gr-l">${[n.a.duration ? fmtT(n.a.duration) : '', `${(n.a.marks || []).length} segnalibri`, ss.length ? `parla di: ${ss.map(x => esc(x.label)).join(', ')}` : 'non ancora collegata a sezioni'].filter(Boolean).join(' · ')}</p>
        <div class="inline"><button class="btn sm primary" type="button" data-gr-play="${n.a.id}">▶ Ascolta</button><a class="btn sm" href="#/lezioni/${nb.id}">Lezioni</a></div>`;
    } else if (n.kind === 'grp') {
      const tree = groupTreeIds(nb, n.g);
      const inside = secN.filter(x => tree.has(x.s.groupId));
      html = `<p class="gr-k">Cartella</p><h3>${esc(n.g.name)}</h3>
        <p class="gr-l">${inside.length} sezioni: ${inside.filter(x => x.lv === 'ok').length} pronte, ${inside.filter(x => x.lv === 'mid' || x.lv === 'ko').length} da rivedere, ${inside.filter(x => x.lv === 'new').length} mai studiate.</p>
        <div class="inline"><a class="btn sm primary" href="#/nb/${nb.id}/${n.g.id}">Apri</a>${inside.length ? `<a class="btn sm" href="#/viva/grp/${n.g.id}">Interrogami</a>` : ''}</div>`;
    } else {
      html = `<p class="gr-k">Notebook</p><h3>${esc(nb.name)}</h3><div class="inline"><a class="btn sm primary" href="#/nb/${nb.id}">Apri</a></div>`;
    }
    card.innerHTML = `<button type="button" class="btn sm ghost gr-x" data-gr-x aria-label="Chiudi">✕</button>${html}`;
  };
  svg.addEventListener('click', e => { if (moved) return; const g = e.target.closest('.gn'); select(g ? g.dataset.n : ''); });
  svg.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { const g = e.target.closest('.gn'); if (g) { e.preventDefault(); select(g.dataset.n); } } });
  card.addEventListener('click', async e => {
    if (e.target.closest('[data-gr-x]')) { select(''); return; }
    const go2 = e.target.closest('[data-go]');
    if (go2) { select(go2.dataset.go); return; }
    const pl = e.target.closest('[data-gr-play]');
    if (pl) { const a = audiosOf(nb).find(x => x.id === pl.dataset.grPlay); if (a) AudioPlayer.load(nb, a.id); return; }
    const ed = e.target.closest('[data-gr-edit]');
    if (ed) { const x = examQs().find(r => r.id === ed.dataset.grEdit); if (x && await eqSheet(x)) route(); }
  });
  $$('[data-gr]').forEach(c => c.addEventListener('change', () => {
    graphState[c.dataset.gr] = c.checked;
    if (c.dataset.gr === 'labels') box.classList.toggle('no-labels', !c.checked); else route();
  }));
}

// Nella sezione, in fondo a Leggi
function eqSecBlockHtml(sec) {
  const list = eqOfSec(sec.id).sort((a, b) => eqFreq(b) - eqFreq(a));
  if (!list.length) return '';
  return `<section class="fonti eq-sec" aria-label="Domande d’esame su questo argomento">
    <div class="fonti-head"><h3>Domande d’esame (${list.length})</h3><a class="btn sm ghost" href="#/examq">Tutte</a></div>
    <ol class="fonti-list">${list.slice(0, 12).map(x => `<li><button type="button" class="link-btn" data-eqopen="${x.id}">${esc(x.q)}</button> <span class="muted-inline">${eqFreq(x)}×${(x.occ || []).map(o => o.prof).filter(Boolean)[0] ? ` · ${esc((x.occ || []).map(o => o.prof).filter(Boolean)[0])}` : ''}</span></li>`).join('')}</ol>
  </section>`;
}

/* =====================================================================
   v3.31: Semeiotica (vuota, la riempi tu)
   Come i casi clinici, ogni scheda è una sezione del notebook “Semeiotica”:
   ha Leggi, Cloze, Orale col semaforo, Flashcard, Video, foto con etichette
   e image occlusion, fonti e “incompleta”. In più tipo, ambito e distretto.
   ===================================================================== */
const SEMEI_TYPES = {
  manovra: { label: 'Manovra', parts: ['Come si esegue', 'Reperto normale', 'Reperto patologico e significato', 'Note'] },
  segno: { label: 'Segno', parts: ['Come si evoca', 'Cosa significa', 'In quali malattie', 'Note'] },
  repere: { label: 'Punto di repere', parts: ['Dove si trova', 'Come si trova', 'A cosa serve', 'Note'] }
};
const SEMEI_AREAS = { clinica: 'Clinica', chirurgica: 'Chirurgica' };
const semeiNb = () => state.notebooks.find(n => n.kind === 'semei');
async function ensureSemeiNb() {
  let nb = semeiNb();
  if (!nb) {
    nb = { id: uid(), name: 'Semeiotica', kind: 'semei', created: Date.now() };
    await saveNotebook(nb);
  }
  return nb;
}
const isSemei = sec => !!sec && !!semeiNb() && sec.notebookId === semeiNb().id;
const semeiOf = sec => (sec.semei && typeof sec.semei === 'object' ? sec.semei : (sec.semei = {}));
function semeiMetaBits(sec) {
  const m = semeiOf(sec);
  return [SEMEI_TYPES[m.type]?.label, SEMEI_AREAS[m.area], m.district].filter(Boolean);
}
let semeiQuery = '';
let semeiArea = '';
const semeiFilter = new Set();
function semeiSheet(sec = null, preset = {}) {
  return new Promise(resolve => {
    const m = sec ? semeiOf(sec) : { type: 'manovra', area: preset.area || 'clinica', district: preset.district || '' };
    const snb = semeiNb();
    const districts = [...new Set((snb ? secsOf(snb.id) : []).map(s => s.semei?.district).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'it'));
    const sh = openSheet(`
      <h2>${sec ? 'Dati della scheda' : 'Nuova scheda di semeiotica'}</h2>
      <label class="field"><span>Nome</span><input class="input" id="smTitle" value="${esc(sec?.title || '')}" placeholder="Es. Manovra di Giordano"></label>
      <div class="grid2">
        <label class="field"><span>Tipo</span><select class="input" id="smType">${Object.entries(SEMEI_TYPES).map(([k, t]) => `<option value="${k}" ${m.type === k ? 'selected' : ''}>${t.label}</option>`).join('')}</select></label>
        <label class="field"><span>Ambito</span><select class="input" id="smArea">${Object.entries(SEMEI_AREAS).map(([k, l]) => `<option value="${k}" ${m.area === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      </div>
      <label class="field"><span>Distretto o apparato</span><input class="input" id="smDistrict" value="${esc(m.district || '')}" list="smDistricts" placeholder="Es. Addome"><datalist id="smDistricts">${districts.map(d => `<option value="${esc(d)}">`).join('')}</datalist></label>
      ${sec ? '' : '<label class="check"><input type="checkbox" id="smTpl" checked><span id="smTplTxt"></span></label>'}
      <div class="modal-actions">
        <button class="btn ghost" type="button" data-sm="no">Annulla</button>
        <button class="btn primary" type="button" data-sm="ok">${sec ? 'Salva' : 'Crea la scheda'}</button>
      </div>`, { label: sec ? 'Dati della scheda' : 'Nuova scheda di semeiotica', onClose: v => resolve(v || null) });
    const tplTxt = () => { const t = $('#smTplTxt', sh.el); if (t) t.textContent = `Prepara i titoli: ${SEMEI_TYPES[$('#smType', sh.el).value].parts.join(', ')}`; };
    tplTxt();
    $('#smType', sh.el).addEventListener('change', tplTxt);
    $('[data-sm="no"]', sh.el).onclick = () => sh.close(null);
    $('[data-sm="ok"]', sh.el).onclick = async () => {
      const title = $('#smTitle', sh.el).value.trim();
      if (!title) { toast('Scrivi il nome'); $('#smTitle', sh.el).focus(); return; }
      const data = { type: $('#smType', sh.el).value, area: $('#smArea', sh.el).value, district: $('#smDistrict', sh.el).value.trim() };
      let s = sec;
      if (!s) {
        const nb = await ensureSemeiNb();
        const tpl = $('#smTpl', sh.el)?.checked;
        s = newSection(nb.id, { title, md: tpl ? SEMEI_TYPES[data.type].parts.map(p => `## ${p}\n\n`).join('') : '' });
      } else s.title = title;
      s.semei = { ...semeiOf(s), ...data };
      await saveSection(s);
      sh.close(s);
    };
    setTimeout(() => $('#smTitle', sh.el)?.focus(), 40);
  });
}
async function newSemeiFlow(preset) {
  const s = await semeiSheet(null, preset);
  if (s) { toast('Scheda creata: scrivila o aggiungi foto e video'); go(`#/sec/${s.id}/edit`); }
}
function viewSemei() {
  const snb = semeiNb();
  const all = snb ? secsOf(snb.id) : [];
  const inArea = all.filter(s => !semeiArea || s.semei?.area === semeiArea);
  const facets = new Map();
  inArea.forEach(s => {
    const m = s.semei || {};
    if (m.type && SEMEI_TYPES[m.type]) facets.set(`type:${m.type}`, SEMEI_TYPES[m.type].label);
    if (m.district) facets.set(`dist:${m.district}`, m.district);
  });
  [...semeiFilter].forEach(k => { if (!facets.has(k)) semeiFilter.delete(k); });
  const areaCount = k => all.filter(s => s.semei?.area === k).length;
  setView(`
    <header class="page-head">
      <div><h1>Semeiotica</h1><p class="lede">Manovre, segni e punti di repere, divisi tra semeiotica clinica e chirurgica, con foto, video e descrizione dei passaggi.</p></div>
      <button class="btn primary" type="button" data-act="new-semei">Nuova scheda</button>
    </header>
    <nav class="tabs" aria-label="Ambito">
      <a href="#/semei" class="tab ${!semeiArea ? 'on' : ''}" data-area="">Tutte${all.length ? ` (${all.length})` : ''}</a>
      ${Object.entries(SEMEI_AREAS).map(([k, l]) => `<a href="#/semei" class="tab ${semeiArea === k ? 'on' : ''}" data-area="${k}">${l}${areaCount(k) ? ` (${areaCount(k)})` : ''}</a>`).join('')}
    </nav>
    ${all.length ? `
      <div class="inline semei-tools">
        <input type="search" class="input search" id="smQ" placeholder="Cerca una manovra, un segno, un distretto…" aria-label="Cerca nella semeiotica" value="${esc(semeiQuery)}">
        <button class="btn" type="button" data-act="semei-random" title="Apre una scheda a caso tra quelle filtrate, nella modalità Orale">Esercitati</button>
      </div>
      ${facets.size ? `<div class="tag-cloud" aria-label="Filtra">${[...facets.entries()].sort((a, b) => (a[0] < b[0] ? 1 : a[0] > b[0] ? -1 : 0) || a[1].localeCompare(b[1], 'it')).map(([k, l]) => `<button type="button" class="tag ${semeiFilter.has(k) ? 'on' : ''}" data-sf="${esc(k)}" aria-pressed="${semeiFilter.has(k)}">${esc(l)}</button>`).join('')}</div>` : ''}
      <div id="smList"></div>` : `
      <div class="empty"><p>Ancora nessuna scheda. Creane una per ogni manovra, segno o punto di repere: scegli tipo, ambito (clinica o chirurgica) e distretto, poi scrivi i passaggi e aggiungi foto e video.</p><button class="btn primary" type="button" data-act="new-semei">Nuova scheda</button></div>`}
  `);
  on('[data-act="new-semei"]', 'click', () => newSemeiFlow({ area: semeiArea || 'clinica' }));
  on('[data-area]', 'click', e => { e.preventDefault(); semeiArea = e.currentTarget.dataset.area; route(); });
  const filtered = () => {
    const toks = foldAccents(semeiQuery).split(/\s+/).filter(Boolean);
    return inArea.filter(s => {
      const m = s.semei || {};
      for (const k of semeiFilter) {
        const t = k.slice(0, k.indexOf(':')), v = k.slice(k.indexOf(':') + 1);
        if ((t === 'type' && m.type !== v) || (t === 'dist' && m.district !== v)) return false;
      }
      return !toks.length || toks.every(t => foldAccents(`${s.title} ${s.md} ${m.district || ''} ${tagsOf(s).join(' ')}`).includes(t));
    });
  };
  const draw = () => {
    const box = $('#smList');
    if (!box) return;
    const list = filtered().sort((a, b) => a.title.localeCompare(b.title, 'it'));
    const byDist = new Map();
    list.forEach(s => { const k = s.semei?.district || 'Senza distretto'; if (!byDist.has(k)) byDist.set(k, []); byDist.get(k).push(s); });
    box.innerHTML = list.length ? [...byDist.entries()].sort((a, b) => (a[0] === 'Senza distretto') - (b[0] === 'Senza distretto') || a[0].localeCompare(b[0], 'it')).map(([d, secs]) => `
      <h2 class="sub">${esc(d)}</h2>
      <ul class="list">${secs.map(s => {
        const m = s.semei || {};
        const nImg = imageRefs(s.md).length, nVid = (s.videos || []).length;
        const bits = [SEMEI_TYPES[m.type]?.label, !semeiArea ? SEMEI_AREAS[m.area] : '', nImg ? `${nImg} foto` : '', nVid ? `${nVid} video` : '', s.incomplete ? '⚠ incompleta' : ''].filter(Boolean);
        return `<li><a class="row" href="#/sec/${s.id}/read"><span class="row-main"><span class="row-title">${esc(s.title)}</span><span class="row-sub">${esc(bits.join(' · '))}</span></span>${statusPill(s)}</a></li>`;
      }).join('')}</ul>`).join('') : '<p class="hint">Nessuna scheda corrisponde.</p>';
  };
  draw();
  $('#smQ')?.addEventListener('input', e => { semeiQuery = e.target.value; draw(); });
  on('[data-sf]', 'click', e => {
    const k = e.currentTarget.dataset.sf;
    if (semeiFilter.has(k)) semeiFilter.delete(k); else semeiFilter.add(k);
    e.currentTarget.classList.toggle('on', semeiFilter.has(k));
    e.currentTarget.setAttribute('aria-pressed', semeiFilter.has(k));
    draw();
  });
  on('[data-act="semei-random"]', 'click', () => {
    const list = filtered().filter(s => String(s.md || '').replace(/^##.*$/gm, '').trim());
    if (!list.length) { toast('Nessuna scheda scritta tra quelle filtrate'); return; }
    const s = list[Math.floor(Math.random() * list.length)];
    go(`#/sec/${s.id}/oral`);
  });
}

/* =====================================================================
   v3.30: Medicina di laboratorio
   Schede degli esami (range, valori critici, cause, uso diagnostico con
   sensibilità, specificità e rapporti di verosimiglianza), lettura di un
   referto, calcoli di tutti i giorni e un piccolo allenamento.
   Ogni esame è un record { kind: 'lab' } nei link: si sincronizza e va nel backup.
   ===================================================================== */
const LAB_CATS = [
  ['ema', 'Ematologia'], ['coag', 'Coagulazione'], ['elet', 'Elettroliti e acido-base'], ['rene', 'Rene e urine'],
  ['fega', 'Fegato e vie biliari'], ['panc', 'Pancreas'], ['cuor', 'Cuore e muscolo'], ['meta', 'Metabolismo'],
  ['ferr', 'Ferro e vitamine'], ['endo', 'Endocrinologia'], ['infi', 'Infiammazione e immunologia'], ['tumo', 'Marcatori tumorali'],
  ['micr', 'Microbiologia e sierologia'], ['liqu', 'Liquidi biologici'], ['farm', 'Farmaci e tossicologia'], ['altr', 'Altro']
];
// le categorie nuove create da te si salvano col loro nome
const labCatName = k => (LAB_CATS.find(c => c[0] === k) || [k, String(k || '').startsWith('c:') ? String(k).slice(2) : 'Altro'])[1];
const labExams = () => state.links.filter(l => l.kind === 'lab').sort((a, b) => a.name.localeCompare(b.name, 'it', { sensitivity: 'base' }));
const labById = id => state.links.find(l => l.kind === 'lab' && l.id === id);
const labNum = v => { const n = parseFloat(String(v ?? '').trim().replace(/\s/g, '').replace(',', '.')); return Number.isFinite(n) ? n : null; };
const labFmt = (n, d = 2) => (n === null || n === undefined || !Number.isFinite(n) ? '–' : n.toLocaleString('it-IT', { maximumFractionDigits: d }));
const labLines = t => String(t || '').split('\n').map(x => x.replace(/^\s*[-•·*]\s*/, '').trim()).filter(Boolean);
function labRangeText(r, unit = '') {
  const lo = String(r.low ?? '').trim(), hi = String(r.high ?? '').trim();
  const core = lo && hi ? `${lo} – ${hi}` : hi ? `< ${hi}` : lo ? `> ${lo}` : '';
  return core ? `${core}${unit ? ` ${unit}` : ''}` : '';
}
const labHasRange = x => (x.ranges || []).some(r => String(r.low ?? '').trim() || String(r.high ?? '').trim());
// il range da usare per una persona: quello del suo sesso se c’è, altrimenti il primo
function labPickRange(x, sex) {
  const rows = (x.ranges || []).filter(r => labNum(r.low) !== null || labNum(r.high) !== null);
  if (!rows.length) return null;
  const re = sex === 'F' ? /donn|femmin|\bf\b/i : sex === 'M' ? /uomin|maschi|\bm\b/i : null;
  return (re && rows.find(r => re.test(r.who || ''))) || rows.find(r => !/donn|femmin|uomin|maschi|bambin|neonat|gravid/i.test(r.who || '')) || rows[0];
}

// Elenco di base: nomi, sigle, campione e unità più usate in Italia. Niente range:
// quelli li prendi dal tuo libro o dal tuo laboratorio.
const LAB_BASE = [
  ['ema', 'Emoglobina', 'Hb', 'Sangue intero (EDTA)', 'g/dL'], ['ema', 'Ematocrito', 'Ht', 'Sangue intero (EDTA)', '%'],
  ['ema', 'Globuli rossi', 'GR', 'Sangue intero (EDTA)', '×10⁶/µL'], ['ema', 'Volume corpuscolare medio', 'MCV', 'Sangue intero (EDTA)', 'fL'],
  ['ema', 'Contenuto emoglobinico medio', 'MCH', 'Sangue intero (EDTA)', 'pg'], ['ema', 'Concentrazione emoglobinica media', 'MCHC', 'Sangue intero (EDTA)', 'g/dL'],
  ['ema', 'Ampiezza di distribuzione dei globuli rossi', 'RDW', 'Sangue intero (EDTA)', '%'], ['ema', 'Globuli bianchi', 'GB', 'Sangue intero (EDTA)', '×10³/µL'],
  ['ema', 'Neutrofili', 'NEU', 'Sangue intero (EDTA)', '×10³/µL'], ['ema', 'Linfociti', 'LYM', 'Sangue intero (EDTA)', '×10³/µL'],
  ['ema', 'Monociti', 'MONO', 'Sangue intero (EDTA)', '×10³/µL'], ['ema', 'Eosinofili', 'EOS', 'Sangue intero (EDTA)', '×10³/µL'],
  ['ema', 'Basofili', 'BASO', 'Sangue intero (EDTA)', '×10³/µL'], ['ema', 'Piastrine', 'PLT', 'Sangue intero (EDTA)', '×10³/µL'],
  ['ema', 'Reticolociti', 'RET', 'Sangue intero (EDTA)', '%'], ['ema', 'Velocità di eritrosedimentazione', 'VES', 'Sangue intero (citrato)', 'mm/h'],
  ['coag', 'Tempo di protrombina', 'PT', 'Plasma (citrato)', 's'], ['coag', 'International Normalized Ratio', 'INR', 'Plasma (citrato)', ''],
  ['coag', 'Tempo di tromboplastina parziale attivata', 'aPTT', 'Plasma (citrato)', 's'], ['coag', 'Fibrinogeno', '', 'Plasma (citrato)', 'mg/dL'],
  ['coag', 'D-dimero', '', 'Plasma (citrato)', ''], ['coag', 'Antitrombina', 'AT', 'Plasma (citrato)', '%'],
  ['elet', 'Sodio', 'Na⁺', 'Siero', 'mEq/L'], ['elet', 'Potassio', 'K⁺', 'Siero', 'mEq/L'], ['elet', 'Cloro', 'Cl⁻', 'Siero', 'mEq/L'],
  ['elet', 'Calcio totale', 'Ca', 'Siero', 'mg/dL'], ['elet', 'Calcio ionizzato', 'Ca²⁺', 'Sangue intero (eparina)', 'mmol/L'],
  ['elet', 'Magnesio', 'Mg', 'Siero', 'mg/dL'], ['elet', 'Fosforo', 'P', 'Siero', 'mg/dL'], ['elet', 'Bicarbonati', 'HCO₃⁻', 'Siero o sangue arterioso', 'mEq/L'],
  ['elet', 'Osmolalità plasmatica', '', 'Siero', 'mOsm/kg'], ['elet', 'pH arterioso', 'pH', 'Sangue arterioso (eparina)', ''],
  ['elet', 'Pressione parziale di CO₂', 'pCO₂', 'Sangue arterioso (eparina)', 'mmHg'], ['elet', 'Pressione parziale di O₂', 'pO₂', 'Sangue arterioso (eparina)', 'mmHg'],
  ['elet', 'Eccesso di basi', 'BE', 'Sangue arterioso (eparina)', 'mEq/L'], ['elet', 'Lattati', '', 'Sangue arterioso o venoso', 'mmol/L'],
  ['rene', 'Creatinina', 'Crea', 'Siero', 'mg/dL'], ['rene', 'Filtrato glomerulare stimato', 'eGFR', 'Calcolato', 'mL/min/1,73 m²'],
  ['rene', 'Azotemia (urea)', 'Urea', 'Siero', 'mg/dL'], ['rene', 'Acido urico', 'UA', 'Siero', 'mg/dL'], ['rene', 'Esame delle urine', '', 'Urine (mitto intermedio)', ''],
  ['rene', 'Proteinuria delle 24 ore', '', 'Urine delle 24 ore', 'mg/24 h'], ['rene', 'Rapporto albumina/creatinina urinario', 'ACR', 'Urine (spot)', 'mg/g'],
  ['fega', 'Aspartato aminotransferasi', 'AST', 'Siero', 'U/L'], ['fega', 'Alanina aminotransferasi', 'ALT', 'Siero', 'U/L'],
  ['fega', 'Gamma-glutamiltransferasi', 'GGT', 'Siero', 'U/L'], ['fega', 'Fosfatasi alcalina', 'ALP', 'Siero', 'U/L'],
  ['fega', 'Bilirubina totale', '', 'Siero', 'mg/dL'], ['fega', 'Bilirubina diretta', '', 'Siero', 'mg/dL'], ['fega', 'Albumina', 'Alb', 'Siero', 'g/dL'],
  ['fega', 'Proteine totali', '', 'Siero', 'g/dL'], ['fega', 'Lattato deidrogenasi', 'LDH', 'Siero', 'U/L'], ['fega', 'Ammoniemia', 'NH₃', 'Plasma (EDTA, in ghiaccio)', ''],
  ['panc', 'Amilasi', '', 'Siero', 'U/L'], ['panc', 'Lipasi', '', 'Siero', 'U/L'],
  ['cuor', 'Troponina ad alta sensibilità', 'hs-cTn', 'Siero o plasma', 'ng/L'], ['cuor', 'Creatinchinasi', 'CK', 'Siero', 'U/L'],
  ['cuor', 'Creatinchinasi MB', 'CK-MB', 'Siero', 'ng/mL'], ['cuor', 'Peptide natriuretico di tipo B', 'BNP', 'Plasma (EDTA)', 'pg/mL'],
  ['cuor', 'NT-proBNP', 'NT-proBNP', 'Siero o plasma', 'pg/mL'], ['cuor', 'Mioglobina', '', 'Siero', 'ng/mL'],
  ['meta', 'Glicemia', 'Glu', 'Plasma (fluoruro) o siero', 'mg/dL'], ['meta', 'Emoglobina glicata', 'HbA1c', 'Sangue intero (EDTA)', 'mmol/mol'],
  ['meta', 'Colesterolo totale', 'CT', 'Siero', 'mg/dL'], ['meta', 'Colesterolo HDL', 'HDL', 'Siero', 'mg/dL'], ['meta', 'Colesterolo LDL', 'LDL', 'Siero', 'mg/dL'],
  ['meta', 'Trigliceridi', 'TG', 'Siero', 'mg/dL'], ['meta', 'Lipoproteina(a)', 'Lp(a)', 'Siero', ''], ['meta', 'Insulina', '', 'Siero', 'µU/mL'], ['meta', 'Peptide C', '', 'Siero', 'ng/mL'],
  ['ferr', 'Sideremia', 'Fe', 'Siero', 'µg/dL'], ['ferr', 'Ferritina', '', 'Siero', 'ng/mL'], ['ferr', 'Transferrina', '', 'Siero', 'mg/dL'],
  ['ferr', 'Saturazione della transferrina', 'TSAT', 'Calcolato', '%'], ['ferr', 'Vitamina B12', 'B12', 'Siero', 'pg/mL'], ['ferr', 'Folati', '', 'Siero', 'ng/mL'],
  ['ferr', '25-idrossivitamina D', '25(OH)D', 'Siero', 'ng/mL'],
  ['endo', 'Tireotropina', 'TSH', 'Siero', 'mUI/L'], ['endo', 'Tiroxina libera', 'FT4', 'Siero', ''], ['endo', 'Triiodotironina libera', 'FT3', 'Siero', ''],
  ['endo', 'Anticorpi anti-tireoperossidasi', 'Anti-TPO', 'Siero', 'UI/mL'], ['endo', 'Cortisolo', '', 'Siero', 'µg/dL'], ['endo', 'ACTH', 'ACTH', 'Plasma (EDTA, in ghiaccio)', 'pg/mL'],
  ['endo', 'Prolattina', 'PRL', 'Siero', 'ng/mL'], ['endo', 'Paratormone', 'PTH', 'Plasma o siero', 'pg/mL'], ['endo', 'Beta-hCG', 'β-hCG', 'Siero o urine', 'mUI/mL'],
  ['infi', 'Proteina C reattiva', 'PCR', 'Siero', ''], ['infi', 'Procalcitonina', 'PCT', 'Siero', 'ng/mL'], ['infi', 'Elettroforesi delle proteine sieriche', '', 'Siero', '%'],
  ['infi', 'Immunoglobuline G, A, M', 'IgG IgA IgM', 'Siero', 'mg/dL'], ['infi', 'Complemento C3 e C4', 'C3 C4', 'Siero', 'mg/dL'],
  ['infi', 'Anticorpi antinucleo', 'ANA', 'Siero', 'titolo'], ['infi', 'Anticorpi anti-citoplasma dei neutrofili', 'ANCA', 'Siero', ''],
  ['infi', 'Fattore reumatoide', 'FR', 'Siero', 'UI/mL'], ['infi', 'Anticorpi anti-peptidi citrullinati', 'Anti-CCP', 'Siero', 'U/mL'],
  ['tumo', 'Antigene prostatico specifico', 'PSA', 'Siero', 'ng/mL'], ['tumo', 'Antigene carcinoembrionario', 'CEA', 'Siero', 'ng/mL'],
  ['tumo', 'CA 19-9', 'CA 19-9', 'Siero', 'U/mL'], ['tumo', 'CA 125', 'CA 125', 'Siero', 'U/mL'], ['tumo', 'CA 15-3', 'CA 15-3', 'Siero', 'U/mL'], ['tumo', 'Alfa-fetoproteina', 'AFP', 'Siero', 'ng/mL'],
  ['micr', 'Emocoltura', '', 'Sangue (flaconi aerobi e anaerobi)', ''], ['micr', 'Urinocoltura', '', 'Urine (mitto intermedio)', 'UFC/mL'],
  ['micr', 'Antigene di superficie dell’epatite B', 'HBsAg', 'Siero', ''], ['micr', 'Anticorpi anti-HCV', 'Anti-HCV', 'Siero', ''], ['micr', 'Test combinato HIV antigene/anticorpi', 'HIV Ag/Ab', 'Siero', ''],
  ['liqu', 'Esame del liquor', '', 'Liquor', ''], ['liqu', 'Esame del liquido pleurico', '', 'Liquido pleurico', ''], ['liqu', 'Esame del liquido ascitico', '', 'Liquido ascitico', ''], ['liqu', 'Esame del liquido sinoviale', '', 'Liquido sinoviale', ''],
  ['farm', 'Digossinemia', '', 'Siero', 'ng/mL'], ['farm', 'Litiemia', 'Li', 'Siero', 'mEq/L'], ['farm', 'Vancomicina (valle)', '', 'Siero', 'mg/L'], ['farm', 'Etanolemia', '', 'Sangue', 'g/L'], ['farm', 'Carbossiemoglobina', 'COHb', 'Sangue intero (eparina)', '%']
];

/* ---------- Dati di partenza degli esami, scritti da Claude ----------
   Valori indicativi dell’adulto come nei testi di riferimento, in unità
   convenzionali. Ogni laboratorio ha i suoi: tutto è modificabile e vale
   sempre il range stampato sul referto.
   r: righe di range [per chi, min, max, nota] · c: valori critici [basso, alto]
   u: cause di aumento · d: cause di diminuzione · p: prelievo e preparazione
   k: andamento nel tempo · w: quando richiederlo · n: note · si: [unità SI, fattore] */
const LAB_SOURCE_CLAUDE = 'Claude (AI di Anthropic): valori indicativi da testi di riferimento, da verificare sul tuo libro e sul referto del laboratorio';
const LAB_DATA = {
  'Emoglobina': { r: [['Uomini', '13', '17', ''], ['Donne', '12', '15,5', '']], c: ['7', '20'], si: ['g/L', '10'],
    u: 'Policitemia vera\nPoliglobulia secondaria: ipossia cronica (BPCO, cardiopatie cianogene, apnee notturne), alta quota, fumo\nProduzione inappropriata di eritropoietina (tumori renali, epatocarcinoma)\nEmoconcentrazione da disidratazione\nTestosterone o eritropoietina esogeni',
    d: 'Anemia da carenza di ferro, B12 o folati\nPerdite ematiche acute o croniche\nEmolisi\nAnemia delle malattie croniche\nInsufficienza renale cronica\nInsufficienza midollare, mielodisplasie, infiltrazione midollare\nEmodiluizione, gravidanza (fisiologica)',
    w: 'Sospetta anemia o poliglobulia, sanguinamento, controllo di terapie' },
  'Ematocrito': { r: [['Uomini', '40', '50', ''], ['Donne', '36', '46', '']], u: 'Le stesse dell’emoglobina alta, in particolare disidratazione e policitemia', d: 'Le stesse dell’emoglobina bassa; emodiluizione' },
  'Globuli rossi': { r: [['Uomini', '4,5', '5,9', ''], ['Donne', '4', '5,2', '']], u: 'Policitemia vera e poliglobulie secondarie\nTrait talassemico (molti globuli rossi piccoli con emoglobina normale o poco ridotta)\nDisidratazione', d: 'Anemie\nEmodiluizione' },
  'Volume corpuscolare medio': { r: [['Adulti', '80', '100', '']],
    u: 'Carenza di B12 o folati (anemia megaloblastica)\nAlcol\nEpatopatia\nIpotiroidismo\nMielodisplasie\nReticolocitosi (emolisi, emorragia)\nFarmaci: idrossiurea, metotrexato, zidovudina',
    d: 'Carenza di ferro\nTalassemie\nAnemia delle malattie croniche (talvolta)\nAnemia sideroblastica',
    n: 'Insieme all’RDW orienta: microcitosi con RDW alto fa pensare a carenza di ferro, con RDW normale a talassemia.' },
  'Contenuto emoglobinico medio': { r: [['Adulti', '27', '33', '']], u: 'Macrocitosi', d: 'Carenza di ferro, talassemie (ipocromia)' },
  'Concentrazione emoglobinica media': { r: [['Adulti', '32', '36', '']], u: 'Sferocitosi ereditaria\nAgglutinine fredde e lipemia (falsi aumenti)', d: 'Carenza di ferro, talassemie' },
  'Ampiezza di distribuzione dei globuli rossi': { r: [['Adulti', '11,5', '14,5', '']], u: 'Carenza di ferro, B12 o folati\nAnemie miste\nDopo trasfusione o terapia marziale\nMielodisplasie', d: 'Non ha significato clinico' },
  'Globuli bianchi': { r: [['Adulti', '4', '10', '']], c: ['2', '30'],
    u: 'Infezioni batteriche\nInfiammazione, traumi, ustioni, chirurgia\nCorticosteroidi, stress, esercizio intenso\nFumo\nLeucemie e sindromi mieloproliferative\nNecrosi tissutale (infarto)',
    d: 'Infezioni virali, sepsi grave\nFarmaci (chemioterapici, antitiroidei, clozapina e molti altri)\nInsufficienza o infiltrazione midollare\nCarenza di B12 o folati\nIpersplenismo\nMalattie autoimmuni (LES)' },
  'Neutrofili': { r: [['Adulti', '1,8', '7,5', '']], c: ['0,5', ''],
    u: 'Infezioni batteriche\nInfiammazione acuta, necrosi\nCorticosteroidi\nLeucemia mieloide cronica e altre neoplasie mieloproliferative',
    d: 'Farmaci (chemioterapici, metamizolo, antitiroidei, clozapina)\nInfezioni virali, sepsi grave\nAplasia o infiltrazione midollare\nNeutropenia etnica benigna\nIpersplenismo, autoimmunità',
    n: 'Sotto 0,5 ×10³/µL (neutropenia grave) il rischio di infezioni è alto: una febbre in questa situazione è un’urgenza.' },
  'Linfociti': { r: [['Adulti', '1', '4', '']], u: 'Infezioni virali (mononucleosi, CMV, pertosse)\nLeucemia linfatica cronica e linfomi', d: 'Corticosteroidi, immunosoppressori\nHIV\nStress acuto, sepsi\nLinfomi, chemioterapia, radioterapia' },
  'Monociti': { r: [['Adulti', '0,2', '0,8', '']], u: 'Infezioni croniche (tubercolosi, endocardite)\nFase di recupero di una neutropenia\nMalattie infiammatorie croniche intestinali\nLeucemia mielomonocitica cronica', d: 'Aplasia midollare\nCorticosteroidi\nLeucemia a cellule capellute' },
  'Eosinofili': { r: [['Adulti', '0', '0,5', '']], u: 'Allergie, asma, dermatite atopica\nParassitosi (soprattutto elminti)\nFarmaci (anche reazione DRESS)\nVasculiti (granulomatosi eosinofila con poliangioite)\nInsufficienza surrenalica\nNeoplasie ematologiche, sindrome ipereosinofila', d: 'Corticosteroidi\nStress acuto, sindrome di Cushing' },
  'Basofili': { r: [['Adulti', '0', '0,1', '']], u: 'Leucemia mieloide cronica e altre neoplasie mieloproliferative\nAllergie\nIpotiroidismo', d: 'Non ha significato clinico' },
  'Piastrine': { r: [['Adulti', '150', '400', '']], c: ['20', '1000'],
    u: 'Trombocitosi reattiva: infezioni, infiammazione, carenza di ferro, emorragie, dopo splenectomia, tumori\nTrombocitemia essenziale e altre neoplasie mieloproliferative',
    d: 'Ridotta produzione: aplasia, infiltrazione midollare, chemioterapia, alcol, carenza di B12 o folati\nAumentata distruzione: trombocitopenia immune, farmaci (eparina: HIT), CID, porpora trombotica trombocitopenica, sindrome emolitico-uremica\nSequestro splenico (ipertensione portale)\nPseudopiastrinopenia da EDTA (aggregati in provetta)',
    n: 'Una piastrinopenia isolata e inattesa va ricontrollata su provetta al citrato per escludere la pseudopiastrinopenia da EDTA.' },
  'Reticolociti': { r: [['Adulti', '0,5', '2,5', '']], u: 'Emolisi\nPerdita ematica acuta (dopo 3-5 giorni)\nRisposta alla terapia con ferro, B12 o folati', d: 'Carenze di ferro, B12 o folati non trattate\nAplasia midollare, aplasia eritroide (parvovirus B19)\nInsufficienza renale (poca eritropoietina)\nAnemia delle malattie croniche',
    n: 'Dicono se il midollo risponde all’anemia: anemia con reticolociti alti è periferica (emolisi, emorragia), con reticolociti bassi è da ridotta produzione.' },
  'Velocità di eritrosedimentazione': { r: [['Uomini', '', '15', 'sotto i 50 anni; con l’età si alza (circa età/2)'], ['Donne', '', '20', 'sotto i 50 anni; con l’età si alza (circa (età+10)/2)']],
    u: 'Infezioni e infiammazioni\nArterite a cellule giganti e polimialgia reumatica (spesso oltre 50-100)\nMieloma e gammopatie\nTumori\nAnemia, gravidanza, età avanzata, insufficienza renale', d: 'Policitemia\nAnemia falciforme, sferocitosi\nIpofibrinogenemia\nInsufficienza cardiaca grave',
    k: 'Lenta: sale in giorni e scende in settimane, più lenta della PCR.' },
  'Tempo di protrombina': { r: [['Adulti', '11', '13,5', 'secondi; molti laboratori lo esprimono come INR o come percentuale di attività']],
    u: 'Terapia con antagonisti della vitamina K (warfarin)\nCarenza di vitamina K (malassorbimento, antibiotici, ittero ostruttivo)\nEpatopatia grave\nCoagulazione intravascolare disseminata\nCarenza dei fattori VII, X, V, II, fibrinogeno', d: 'Non ha significato clinico' },
  'International Normalized Ratio': { r: [['Senza terapia', '0,8', '1,2', '']], c: ['', '5'],
    u: 'Warfarin e altri antagonisti della vitamina K\nCarenza di vitamina K\nInsufficienza epatica\nCID', d: 'Non ha significato clinico',
    n: 'In terapia con warfarin l’obiettivo è di solito 2-3 (2,5-3,5 per alcune protesi valvolari meccaniche). Serve a confrontare i PT di laboratori diversi.' },
  'Tempo di tromboplastina parziale attivata': { r: [['Adulti', '25', '35', 'secondi; spesso espresso come rapporto (ratio 0,8-1,2)']],
    u: 'Eparina non frazionata\nEmofilia A e B (fattori VIII, IX), carenza di fattore XI o XII\nMalattia di von Willebrand (a volte)\nLupus anticoagulant (allunga in vitro, ma dà trombosi)\nCID, epatopatia grave', d: 'Non ha significato clinico',
    n: 'Allungato con PT normale: pensa a eparina, carenze della via intrinseca o lupus anticoagulant; il test di miscela distingue una carenza (si corregge) da un inibitore (non si corregge).' },
  'Fibrinogeno': { r: [['Adulti', '200', '400', '']], c: ['100', ''], si: ['g/L', '0,01'],
    u: 'Infiammazione e infezioni (proteina di fase acuta)\nGravidanza, tumori, fumo', d: 'Coagulazione intravascolare disseminata\nEpatopatia grave\nFibrinolisi, terapia trombolitica\nDifetti congeniti (afibrinogenemia, disfibrinogenemia)\nEmorragie massive con diluizione' },
  'D-dimero': { r: [['Adulti', '', '500', 'ng/mL FEU; oltre i 50 anni si usa il limite età × 10']],
    u: 'Tromboembolismo venoso (trombosi venosa profonda, embolia polmonare)\nCID\nChirurgia e traumi recenti\nInfezioni, tumori, gravidanza, età avanzata\nDissecazione aortica',
    n: 'Molto sensibile e poco specifico: serve soprattutto a escludere un tromboembolismo quando la probabilità clinica (score di Wells) è bassa o intermedia. Un valore alto da solo non fa diagnosi.' },
  'Antitrombina': { r: [['Adulti', '80', '120', '']], d: 'Deficit congenito (trombofilia)\nConsumo: CID, trombosi estese\nEpatopatia (ridotta sintesi)\nSindrome nefrosica (perdita urinaria)\nTerapia con eparina prolungata, L-asparaginasi', n: 'Una carenza riduce l’effetto dell’eparina (resistenza all’eparina).' },
  'Sodio': { r: [['Adulti', '135', '145', '']], c: ['120', '160'],
    u: 'Perdita di acqua libera: scarso accesso all’acqua, sudorazione, diarrea osmotica\nDiabete insipido centrale o nefrogenico\nDiuresi osmotica (iperglicemia)\nApporto eccessivo di sodio (soluzioni ipertoniche, bicarbonato)',
    d: 'SIADH (tumori, malattie polmonari e del sistema nervoso, farmaci)\nDiuretici tiazidici\nInsufficienza cardiaca, cirrosi, sindrome nefrosica\nIpotiroidismo grave, insufficienza surrenalica\nPolidipsia primaria, ridotto apporto di soluti\nPseudoiponatriemia (iperlipidemia, paraproteine) e iponatriemia da iperglicemia',
    n: 'Correggere un’iponatriemia cronica troppo in fretta (più di circa 8-10 mEq/L in 24 ore) espone alla sindrome da demielinizzazione osmotica. Con iperglicemia calcola il sodio corretto (scheda Calcoli).' },
  'Potassio': { r: [['Adulti', '3,5', '5', '']], c: ['2,5', '6,5'],
    u: 'Insufficienza renale acuta o cronica\nFarmaci: ACE-inibitori, sartani, spironolattone, FANS, eparina, trimetoprim\nInsufficienza surrenalica (ipoaldosteronismo)\nAcidosi, deficit di insulina\nLisi tissutale: rabdomiolisi, emolisi, lisi tumorale\nPseudoiperkaliemia: prelievo emolizzato, leucocitosi o piastrinosi estreme',
    d: 'Perdite gastrointestinali (vomito, diarrea)\nDiuretici dell’ansa e tiazidici\nIperaldosteronismo, sindrome di Cushing\nAlcalosi, insulina, beta-2-agonisti\nIpomagnesemia\nScarso apporto',
    n: 'Valori critici possono dare aritmie gravi: con potassio alto controlla subito l’ECG (onde T appuntite, QRS largo). Un campione emolizzato dà falsi aumenti.' },
  'Cloro': { r: [['Adulti', '98', '107', '']], u: 'Acidosi metabolica ipercloremica (diarrea, acidosi tubulare renale)\nInfusione abbondante di fisiologica\nDisidratazione', d: 'Vomito e aspirazione gastrica (alcalosi metabolica)\nDiuretici\nIperidratazione\nAcidosi respiratoria compensata' },
  'Calcio totale': { r: [['Adulti', '8,5', '10,5', '']], c: ['6,5', '13'], si: ['mmol/L', '0,2495'],
    u: 'Iperparatiroidismo primario (più frequente negli ambulatori)\nTumori: PTHrP, metastasi ossee, mieloma (più frequente in ospedale)\nIntossicazione da vitamina D, granulomatosi (sarcoidosi)\nTiazidici, litio\nImmobilizzazione, ipertiroidismo',
    d: 'Ipoalbuminemia (calcio totale basso, ionizzato normale)\nIpoparatiroidismo (anche dopo tiroidectomia)\nCarenza di vitamina D, insufficienza renale cronica\nIpomagnesemia\nPancreatite acuta\nTrasfusioni massive (citrato)',
    n: 'Con albumina bassa usa il calcio corretto (scheda Calcoli) o dosa il calcio ionizzato.' },
  'Calcio ionizzato': { r: [['Adulti', '1,12', '1,32', '']], u: 'Le stesse del calcio totale alto', d: 'Ipoparatiroidismo, carenza di vitamina D\nAlcalosi (il calcio si lega di più all’albumina)\nTrasfusioni massive (citrato), sepsi, pancreatite', n: 'È la frazione attiva: non risente dell’albumina ma risente del pH.' },
  'Magnesio': { r: [['Adulti', '1,7', '2,4', '']], c: ['1', ''], si: ['mmol/L', '0,4114'], u: 'Insufficienza renale\nSomministrazione eccessiva (solfato di magnesio in ostetricia, lassativi, antiacidi)', d: 'Alcolismo, malnutrizione\nDiarrea, malassorbimento\nDiuretici, inibitori di pompa protonica per lungo tempo\nCisplatino, aminoglicosidi, amfotericina\nChetoacidosi diabetica in trattamento', n: 'Una ipomagnesemia rende difficile correggere l’ipokaliemia e l’ipocalcemia.' },
  'Fosforo': { r: [['Adulti', '2,5', '4,5', '']], c: ['1', ''], si: ['mmol/L', '0,3229'], u: 'Insufficienza renale\nIpoparatiroidismo\nLisi tumorale, rabdomiolisi\nEccesso di vitamina D', d: 'Iperparatiroidismo primario\nSindrome da rialimentazione (refeeding)\nAlcolismo, malnutrizione\nCarenza di vitamina D\nChetoacidosi in trattamento con insulina\nTubulopatie (sindrome di Fanconi)' },
  'Bicarbonati': { r: [['Adulti', '22', '28', '']], c: ['10', '40'], u: 'Alcalosi metabolica: vomito, diuretici, iperaldosteronismo\nCompenso di un’acidosi respiratoria cronica (BPCO)', d: 'Acidosi metabolica: chetoacidosi, acidosi lattica, insufficienza renale, diarrea, acidosi tubulare renale, intossicazioni\nCompenso di un’alcalosi respiratoria' },
  'Osmolalità plasmatica': { r: [['Adulti', '275', '295', '']], u: 'Ipernatriemia\nIperglicemia\nUremia\nAlcoli e glicoli (etanolo, metanolo, glicole etilenico): gap osmolare aumentato\nMannitolo', d: 'Iponatriemia ipotonica (SIADH, polidipsia, scompenso)' },
  'pH arterioso': { r: [['Adulti', '7,35', '7,45', '']], c: ['7,2', '7,6'], u: 'Alcalosi metabolica (vomito, diuretici)\nAlcalosi respiratoria (iperventilazione: ansia, ipossia, embolia polmonare, sepsi iniziale, salicilati)', d: 'Acidosi metabolica (chetoacidosi, acidosi lattica, insufficienza renale, diarrea)\nAcidosi respiratoria (ipoventilazione: BPCO, sedativi, malattie neuromuscolari)', n: 'Leggi l’emogas in ordine: pH, poi pCO₂ e bicarbonati per capire il disturbo primario, poi il compenso atteso e il gap anionico.' },
  'Pressione parziale di CO₂': { r: [['Adulti', '35', '45', '']], c: ['20', '70'], u: 'Ipoventilazione: BPCO riacutizzata, sedativi e oppioidi, malattie neuromuscolari, obesità-ipoventilazione\nCompenso di un’alcalosi metabolica', d: 'Iperventilazione: ansia, dolore, ipossiemia, embolia polmonare, sepsi, salicilati\nCompenso di un’acidosi metabolica' },
  'Pressione parziale di O₂': { r: [['Adulti in aria ambiente', '80', '100', 'si riduce con l’età']], c: ['40', ''], d: 'Ipoventilazione\nAlterazione ventilazione/perfusione (polmonite, BPCO, asma, embolia polmonare)\nShunt (ARDS, atelettasia, cardiopatie)\nDisturbo della diffusione (fibrosi polmonare)\nBassa FiO₂ (alta quota)', u: 'Ossigenoterapia', n: 'Con ossigeno valuta il rapporto pO₂/FiO₂ (normale circa 400-500; sotto 300 indica insufficienza respiratoria in ARDS).' },
  'Eccesso di basi': { r: [['Adulti', '-2', '2', '']], u: 'Alcalosi metabolica', d: 'Acidosi metabolica' },
  'Lattati': { r: [['Adulti', '0,5', '2', '']], c: ['', '4'], u: 'Ipoperfusione: shock settico, cardiogeno, ipovolemico\nIpossia grave\nIschemia intestinale\nConvulsioni, esercizio intenso\nInsufficienza epatica\nMetformina, intossicazioni (cianuro, alcoli), tiamina carente', n: 'Nella sepsi un lattato oltre 2 mmol/L indica ipoperfusione; oltre 4 è un segno di gravità. Si ripete per vedere se scende con la terapia.' },
  'Creatinina': { r: [['Uomini', '0,7', '1,2', ''], ['Donne', '0,5', '1', '']], si: ['µmol/L', '88,4'],
    u: 'Insufficienza renale acuta o cronica\nRiduzione della perfusione renale: disidratazione, scompenso\nOstruzione delle vie urinarie\nGrande massa muscolare, dieta ricca di carne\nRabdomiolisi\nFarmaci che ne riducono la secrezione tubulare (trimetoprim, cimetidina)',
    d: 'Ridotta massa muscolare (anziani, malnutrizione, amputazioni)\nGravidanza (aumento del filtrato)\nEpatopatia grave',
    n: 'Sale solo quando il filtrato è già calato molto: per stimare la funzione renale usa l’eGFR (scheda Calcoli).' },
  'Filtrato glomerulare stimato': { r: [['Adulti', '90', '', 'tra 60 e 89 è normale se non ci sono segni di danno renale']], d: 'Malattia renale cronica (sotto 60 per più di 3 mesi)\nInsufficienza renale acuta (la stima non è affidabile se la creatinina non è stabile)\nEtà avanzata', n: 'Classi della malattia renale cronica: G1 ≥90, G2 60-89, G3a 45-59, G3b 30-44, G4 15-29, G5 <15 mL/min/1,73 m².' },
  'Azotemia (urea)': { r: [['Adulti', '15', '50', 'come urea; come BUN circa 7-20 mg/dL']], si: ['mmol/L', '0,1665'], u: 'Insufficienza renale\nDisidratazione, scompenso (azotemia prerenale: rapporto urea/creatinina alto)\nEmorragia digestiva alta\nDieta iperproteica, catabolismo, corticosteroidi', d: 'Insufficienza epatica grave\nMalnutrizione, dieta povera di proteine\nGravidanza, iperidratazione\nSIADH' },
  'Acido urico': { r: [['Uomini', '3,5', '7,2', ''], ['Donne', '2,6', '6', '']], si: ['µmol/L', '59,48'], u: 'Gotta e iperuricemia primaria\nInsufficienza renale\nDiuretici, basse dosi di aspirina, ciclosporina\nAlcol, dieta ricca di purine e fruttosio\nLisi tumorale, malattie mieloproliferative, psoriasi\nSindrome metabolica, preeclampsia', d: 'Allopurinolo, febuxostat, uricosurici\nSIADH\nSindrome di Fanconi\nGravidanza', n: 'Durante un attacco acuto di gotta l’uricemia può essere normale.' },
  'Esame delle urine': { r: [['Peso specifico', '1,005', '1,030', ''], ['pH', '4,5', '8', '']],
    n: 'Normalmente sono **negativi**: proteine, glucosio, corpi chetonici, emoglobina, nitriti, esterasi leucocitaria, bilirubina. Nel sedimento: pochi leucociti ed emazie (fino a circa 2-5 per campo), nessun cilindro patologico.\n\n- **Nitriti ed esterasi** positivi: infezione delle vie urinarie\n- **Cilindri ematici**: glomerulonefrite\n- **Cilindri granulosi "a fango"**: necrosi tubulare acuta\n- **Emoglobina positiva senza emazie**: emoglobinuria o mioglobinuria (rabdomiolisi)' },
  'Proteinuria delle 24 ore': { r: [['Adulti', '', '150', '']], u: 'Glomerulopatie (oltre 3,5 g/24 h: range nefrosico)\nNefropatia diabetica e ipertensiva\nMieloma (catene leggere: non sempre viste dallo stick)\nFebbre, esercizio intenso, ortostatismo (transitoria)\nInfezioni urinarie' },
  'Rapporto albumina/creatinina urinario': { r: [['Adulti', '', '30', '']], u: 'Danno renale iniziale: diabete, ipertensione\nGlomerulopatie\nEsercizio, febbre, infezioni urinarie (transitorio)', n: 'Classi: A1 sotto 30, A2 30-300, A3 oltre 300 mg/g. Va confermato su 2 campioni su 3 in 3-6 mesi.' },
  'Aspartato aminotransferasi': { r: [['Adulti', '10', '40', '']], u: 'Epatiti virali, tossiche (paracetamolo) e ischemiche\nEpatopatia alcolica (AST/ALT oltre 2)\nSteatosi epatica\nDanno muscolare: rabdomiolisi, miositi, esercizio intenso\nInfarto miocardico\nEmolisi', n: 'Non è specifica del fegato: si trova anche nel muscolo e nei globuli rossi.' },
  'Alanina aminotransferasi': { r: [['Uomini', '10', '50', ''], ['Donne', '10', '35', '']], u: 'Epatiti virali acute e croniche\nSteatosi epatica (MASLD)\nFarmaci e tossici (paracetamolo, amiodarone, statine, antitubercolari)\nEpatite ischemica (valori altissimi)\nEpatite autoimmune, malattia di Wilson, emocromatosi\nCeliachia', n: 'È più specifica del fegato rispetto all’AST. Valori oltre 1000 U/L fanno pensare a epatite virale acuta, tossica (paracetamolo) o ischemica.' },
  'Gamma-glutamiltransferasi': { r: [['Uomini', '', '60', ''], ['Donne', '', '40', '']], u: 'Alcol\nColestasi intra ed extraepatica\nSteatosi epatica\nFarmaci induttori enzimatici (antiepilettici)\nObesità', n: 'Se la fosfatasi alcalina è alta, una GGT alta dice che l’origine è epatobiliare e non ossea.' },
  'Fosfatasi alcalina': { r: [['Adulti', '40', '130', 'più alta nell’adolescenza e in gravidanza']], u: 'Colestasi: calcolosi del coledoco, tumori della testa del pancreas, colangite biliare primitiva, colangite sclerosante\nInfiltrazione epatica (metastasi, granulomi)\nMalattie dell’osso: malattia di Paget, metastasi ossee, osteomalacia, fratture in guarigione\nCrescita, gravidanza (placenta)', d: 'Ipofosfatasia\nMalnutrizione, carenza di zinco' },
  'Bilirubina totale': { r: [['Adulti', '0,3', '1,2', '']], si: ['µmol/L', '17,1'], u: 'Indiretta (non coniugata): emolisi, sindrome di Gilbert, eritropoiesi inefficace\nDiretta (coniugata): epatiti, cirrosi, colestasi, ostruzione delle vie biliari, sindromi di Dubin-Johnson e Rotor', n: 'L’ittero si vede di solito oltre 2,5-3 mg/dL.' },
  'Bilirubina diretta': { r: [['Adulti', '0', '0,3', '']], si: ['µmol/L', '17,1'], u: 'Ostruzione delle vie biliari (calcoli, tumori)\nEpatiti, cirrosi\nColestasi da farmaci, sepsi, nutrizione parenterale\nColangite biliare primitiva e sclerosante' },
  'Albumina': { r: [['Adulti', '3,5', '5', '']], si: ['g/L', '10'], u: 'Disidratazione (emoconcentrazione)', d: 'Insufficienza epatica\nSindrome nefrosica\nMalnutrizione, malassorbimento, enteropatie protidodisperdenti\nInfiammazione (proteina di fase acuta negativa)\nUstioni, iperidratazione' },
  'Proteine totali': { r: [['Adulti', '6,4', '8,3', '']], si: ['g/L', '10'], u: 'Mieloma e gammopatie monoclonali\nInfiammazione cronica (gamma policlonali)\nDisidratazione', d: 'Sindrome nefrosica\nInsufficienza epatica\nMalnutrizione\nIperidratazione' },
  'Lattato deidrogenasi': { r: [['Adulti', '135', '225', 'cambia molto con il metodo']], u: 'Emolisi (anche del campione)\nLinfomi e altri tumori\nInfarto (miocardico, polmonare, renale, intestinale)\nDanno muscolare ed epatico\nPolmonite da Pneumocystis\nAnemia megaloblastica', n: 'Poco specifica: utile soprattutto come indice di emolisi e di massa tumorale (linfomi).' },
  'Ammoniemia': { r: [['Adulti', '', '50', 'µmol/L; alcuni laboratori usano µg/dL']], u: 'Insufficienza epatica, encefalopatia epatica\nShunt porto-sistemico\nAcido valproico\nDifetti del ciclo dell’urea\nEmorragia digestiva\nErrori di prelievo: laccio a lungo, campione non in ghiaccio o analizzato tardi', p: 'Prelievo senza laccio prolungato, provetta in ghiaccio e analisi entro 30 minuti.', n: 'Il valore non è proporzionale alla gravità dell’encefalopatia epatica, che si diagnostica in clinica.' },
  'Amilasi': { r: [['Adulti', '30', '110', '']], u: 'Pancreatite acuta\nOstruzione o perforazione intestinale, ischemia mesenterica\nParotite e malattie delle ghiandole salivari\nInsufficienza renale\nGravidanza ectopica rotta\nMacroamilasemia', k: 'Sale in 6-12 ore e torna normale in 3-5 giorni, prima della lipasi.' },
  'Lipasi': { r: [['Adulti', '', '60', 'il limite cambia molto con il metodo']], u: 'Pancreatite acuta (oltre 3 volte il limite superiore è un criterio diagnostico)\nInsufficienza renale\nPatologie intestinali acute (occlusione, perforazione, ischemia)\nChetoacidosi diabetica', k: 'Sale in 4-8 ore, picco a 24 ore, resta alta 8-14 giorni.', n: 'È più specifica dell’amilasi per il pancreas. Il valore non indica la gravità della pancreatite.' },
  'Troponina ad alta sensibilità': { r: [['hs-cTnT', '', '14', '99° percentile'], ['hs-cTnI, uomini', '', '34', '99° percentile, metodo Abbott'], ['hs-cTnI, donne', '', '16', '99° percentile, metodo Abbott']],
    u: 'Infarto miocardico\nMiocardite, pericardite con coinvolgimento miocardico\nEmbolia polmonare\nScompenso cardiaco, tachiaritmie, crisi ipertensive\nSepsi, shock\nInsufficienza renale cronica (valori stabili moderatamente alti)\nCardiomiopatia takotsubo, contusione cardiaca, cardioversione, chemioterapia cardiotossica',
    k: 'Si alza in 1-3 ore dall’inizio dell’ischemia, picco a 12-48 ore, resta alta fino a 10-14 giorni.',
    w: 'Dolore toracico con sospetto di sindrome coronarica acuta, con prelievi ripetuti (per esempio a 0 e 1-2 ore).',
    n: 'I limiti cambiano con il kit: usa sempre quello del tuo laboratorio. Per l’infarto conta la **variazione** tra due prelievi, non un singolo valore.' },
  'Creatinchinasi': { r: [['Uomini', '40', '200', ''], ['Donne', '25', '170', '']], u: 'Rabdomiolisi (anche oltre 5 volte il limite, spesso migliaia)\nTraumi muscolari, iniezioni intramuscolari, esercizio intenso, crisi convulsive\nMiositi, distrofie muscolari\nIpotiroidismo\nStatine\nInfarto miocardico\nIpertermia maligna, sindrome maligna da neurolettici', d: 'Ridotta massa muscolare' },
  'Creatinchinasi MB': { r: [['Adulti', '', '5', 'ng/mL (dosaggio in massa)']], u: 'Infarto miocardico\nMiocardite, chirurgia cardiaca\nDanno muscolare scheletrico esteso', k: 'Sale in 3-6 ore, picco a 12-24 ore, torna normale in 48-72 ore: utile per riconoscere un reinfarto.', n: 'Oggi è quasi sostituita dalla troponina ad alta sensibilità.' },
  'Peptide natriuretico di tipo B': { r: [['Esclusione di scompenso acuto', '', '100', '']], u: 'Scompenso cardiaco\nSindrome coronarica acuta, embolia polmonare, ipertensione polmonare\nFibrillazione atriale\nInsufficienza renale\nEtà avanzata, sepsi', d: 'Obesità (valori più bassi a parità di scompenso)\nTerapia con sacubitril/valsartan aumenta il BNP ma non l’NT-proBNP', n: 'Serve soprattutto a escludere lo scompenso: sotto la soglia è molto improbabile.' },
  'NT-proBNP': { r: [['Esclusione di scompenso acuto', '', '300', ''], ['Esclusione di scompenso cronico', '', '125', '']], u: 'Le stesse del BNP; risente di più della funzione renale', n: 'Nella dispnea acuta le soglie per *confermare* lo scompenso salgono con l’età (circa 450 sotto i 50 anni, 900 tra 50 e 75, 1800 oltre i 75 pg/mL).' },
  'Mioglobina': { r: [['Uomini', '28', '72', ''], ['Donne', '25', '58', '']], u: 'Rabdomiolisi (può causare insufficienza renale acuta)\nDanno muscolare e traumi\nInfarto miocardico (molto precoce e poco specifica)\nInsufficienza renale', k: 'Sale in 1-3 ore e scende in 24 ore.' },
  'Glicemia': { r: [['A digiuno', '70', '99', '']], c: ['40', '450'], si: ['mmol/L', '0,0555'], p: 'A digiuno da almeno 8 ore.',
    u: 'Diabete mellito (a digiuno ≥126 in due occasioni, o ≥200 casuale con sintomi)\nAlterata glicemia a digiuno (100-125)\nStress acuto, infezioni, infarto, ictus\nCorticosteroidi, tiazidici\nSindrome di Cushing, feocromocitoma, acromegalia\nPancreatite, tumori del pancreas',
    d: 'Eccesso di insulina o sulfaniluree\nAlcol\nInsufficienza epatica o renale, sepsi\nInsufficienza surrenalica\nInsulinoma\nDigiuno prolungato, malnutrizione\nCampione lasciato a lungo senza fluoruro (le cellule consumano glucosio)' },
  'Emoglobina glicata': { r: [['Adulti', '', '39', 'mmol/mol (5,7%)']], u: 'Diabete mellito (≥48 mmol/mol, cioè 6,5%)\nPrediabete (39-47 mmol/mol)\nCarenza di ferro, splenectomia (falsi aumenti)', d: 'Emolisi, perdite ematiche, trasfusioni recenti, gravidanza (falsi cali)\nEmoglobinopatie (dipende dal metodo)', n: 'Riflette la glicemia media degli ultimi 2-3 mesi. Nei diabetici l’obiettivo è di solito sotto 53 mmol/mol (7%), da personalizzare.' },
  'Colesterolo totale': { r: [['Desiderabile', '', '200', '']], si: ['mmol/L', '0,02586'], u: 'Ipercolesterolemie familiari e poligeniche\nIpotiroidismo\nSindrome nefrosica\nColestasi\nGravidanza\nFarmaci (corticosteroidi, ciclosporina)', d: 'Ipertiroidismo\nMalnutrizione, malassorbimento\nInsufficienza epatica\nStatine e altri ipolipemizzanti\nInfiammazione acuta' },
  'Colesterolo HDL': { r: [['Uomini', '40', '', 'valore desiderabile'], ['Donne', '50', '', 'valore desiderabile']], si: ['mmol/L', '0,02586'], u: 'Attività fisica, moderato consumo di alcol, estrogeni', d: 'Sindrome metabolica, diabete di tipo 2, obesità\nFumo, sedentarietà\nIpertrigliceridemia\nAndrogeni e progestinici' },
  'Colesterolo LDL': { r: [['Rischio cardiovascolare basso', '', '116', 'obiettivo'], ['Rischio moderato', '', '100', 'obiettivo'], ['Rischio alto', '', '70', 'obiettivo'], ['Rischio molto alto', '', '55', 'obiettivo']], si: ['mmol/L', '0,02586'], u: 'Le stesse del colesterolo totale; ipercolesterolemia familiare (spesso oltre 190)', n: 'Gli obiettivi dipendono dal rischio cardiovascolare (linee guida europee ESC/EAS 2019). Si calcola con la formula di Friedewald (scheda Calcoli) o si misura direttamente.' },
  'Trigliceridi': { r: [['A digiuno', '', '150', '']], si: ['mmol/L', '0,01129'], p: 'Preferibilmente a digiuno da 12 ore.', u: 'Obesità, sindrome metabolica, diabete scompensato\nAlcol\nIpotiroidismo, sindrome nefrosica, insufficienza renale\nFarmaci: estrogeni orali, corticosteroidi, retinoidi, antiretrovirali, tamoxifene\nIpertrigliceridemie familiari\nPasto recente', d: 'Malnutrizione, malassorbimento\nIpertiroidismo', n: 'Oltre 1000 mg/dL c’è rischio di pancreatite acuta.' },
  'Lipoproteina(a)': { r: [['Adulti', '', '50', 'mg/dL (circa 125 nmol/L)']], u: 'Soprattutto genetica, da misurare almeno una volta nella vita\nSindrome nefrosica, insufficienza renale cronica\nMenopausa', n: 'Fattore di rischio cardiovascolare indipendente; varia poco con la dieta e con le statine.' },
  'Insulina': { r: [['A digiuno', '2', '25', '']], p: 'A digiuno.', u: 'Insulino-resistenza: obesità, sindrome metabolica, sindrome dell’ovaio policistico, diabete di tipo 2 iniziale\nInsulinoma\nInsulina esogena', d: 'Diabete di tipo 1\nDiabete di tipo 2 avanzato\nIpopituitarismo', n: 'Nell’ipoglicemia, insulina alta con peptide C basso fa pensare a insulina esogena; entrambi alti a insulinoma o sulfaniluree.' },
  'Peptide C': { r: [['A digiuno', '0,8', '3,1', '']], si: ['nmol/L', '0,331'], u: 'Insulinoma\nSulfaniluree\nInsulino-resistenza\nInsufficienza renale', d: 'Diabete di tipo 1\nInsulina esogena (somministrazione fittizia)\nDiabete di tipo 2 avanzato' },
  'Sideremia': { r: [['Uomini', '65', '175', ''], ['Donne', '50', '170', '']], si: ['µmol/L', '0,179'], p: 'Al mattino, a digiuno: varia molto durante la giornata.', u: 'Emocromatosi\nEmolisi, eritropoiesi inefficace (talassemie)\nTrasfusioni ripetute, terapia marziale\nEpatite acuta', d: 'Carenza di ferro\nInfiammazione cronica (anemia delle malattie croniche)\nPerdite ematiche', n: 'Da sola dice poco: va letta con ferritina e saturazione della transferrina.' },
  'Ferritina': { r: [['Uomini', '30', '400', ''], ['Donne', '15', '150', '']], u: 'Infiammazione e infezioni (proteina di fase acuta)\nEmocromatosi e sovraccarico di ferro (trasfusioni)\nEpatopatie, alcol\nTumori, linfomi\nSindrome metabolica\nMalattia di Still, sindrome emofagocitica (valori altissimi)', d: 'Carenza di ferro (il segno più specifico)', n: 'Sotto 30 ng/mL indica carenza di ferro quasi sempre; con infiammazione la carenza può esserci anche con ferritina fino a 100.' },
  'Transferrina': { r: [['Adulti', '200', '360', '']], si: ['g/L', '0,01'], u: 'Carenza di ferro\nGravidanza, estrogeni', d: 'Infiammazione cronica\nMalnutrizione\nSindrome nefrosica, insufficienza epatica\nSovraccarico di ferro' },
  'Saturazione della transferrina': { r: [['Adulti', '20', '45', '']], u: 'Emocromatosi (oltre 45% a digiuno fa sospettarla)\nEmolisi, trasfusioni, terapia marziale', d: 'Carenza di ferro\nAnemia delle malattie croniche', n: 'Si calcola: sideremia (µg/dL) / transferrina (mg/dL) × 70,9.' },
  'Vitamina B12': { r: [['Adulti', '200', '900', '']], si: ['pmol/L', '0,738'], u: 'Malattie mieloproliferative\nEpatopatie\nTumori\nIntegrazione', d: 'Anemia perniciosa (gastrite autoimmune)\nGastrectomia, chirurgia bariatrica\nMalattie dell’ileo terminale (Crohn, resezione)\nDieta vegana senza integrazione\nMetformina e inibitori di pompa protonica a lungo\nPancreatite cronica, sovracrescita batterica, botriocefalo', n: 'Nei valori al limite (200-300) aiutano omocisteina e acido metilmalonico, che salgono nella carenza vera.' },
  'Folati': { r: [['Adulti', '4', '', '']], si: ['nmol/L', '2,266'], d: 'Dieta povera di verdure, alcolismo\nMalassorbimento (celiachia)\nAumentato fabbisogno: gravidanza, emolisi\nFarmaci: metotrexato, trimetoprim, fenitoina' },
  '25-idrossivitamina D': { r: [['Adulti', '30', '100', 'tra 20 e 30 insufficienza, sotto 20 carenza']], si: ['nmol/L', '2,496'], u: 'Integrazione eccessiva (tossicità oltre 150)', d: 'Poca esposizione al sole, pelle scura, inverno\nMalassorbimento, obesità\nInsufficienza epatica o renale\nFarmaci antiepilettici, corticosteroidi', n: 'Le soglie cambiano tra società scientifiche: alcune considerano sufficiente già 20 ng/mL.' },
  'Tireotropina': { r: [['Adulti', '0,4', '4', '']], u: 'Ipotiroidismo primario (tiroidite di Hashimoto, dopo tiroidectomia o radioiodio, amiodarone, litio)\nIpotiroidismo subclinico\nFase di recupero da malattia acuta\nTumori ipofisari secernenti TSH (rari)', d: 'Ipertiroidismo primario (malattia di Basedow-Graves, gozzo nodulare tossico, tiroiditi)\nEccesso di levotiroxina\nIpotiroidismo centrale (con FT4 basso)\nCorticosteroidi, dopamina, malattia acuta grave\nPrimo trimestre di gravidanza', n: 'È il primo esame della funzione tiroidea; si completa con FT4 se è alterato.' },
  'Tiroxina libera': { r: [['Adulti', '8', '18', 'pg/mL (circa 0,8-1,8 ng/dL)']], si: ['pmol/L', '1,287'], u: 'Ipertiroidismo\nEccesso di levotiroxina\nAmiodarone\nEparina (falso aumento in vitro)', d: 'Ipotiroidismo primario e centrale\nMalattia acuta grave (sindrome del malato eutiroideo)' },
  'Triiodotironina libera': { r: [['Adulti', '2', '4,4', 'pg/mL']], si: ['pmol/L', '1,536'], u: 'Ipertiroidismo (anche T3-tossicosi isolata)', d: 'Malattia acuta grave e digiuno (sindrome del malato eutiroideo: T3 basso)\nIpotiroidismo avanzato\nAmiodarone, corticosteroidi, propranololo' },
  'Anticorpi anti-tireoperossidasi': { r: [['Adulti', '', '35', 'il limite cambia con il kit']], u: 'Tiroidite di Hashimoto\nMalattia di Basedow-Graves\nTiroidite post-partum\nSoggetti sani, soprattutto donne anziane (positività a basso titolo)' },
  'Cortisolo': { r: [['Al mattino (ore 8)', '5', '25', '']], si: ['nmol/L', '27,59'], p: 'Prelievo alle 8 del mattino: il cortisolo ha un ritmo circadiano.', u: 'Sindrome di Cushing (si studia con cortisolo libero urinario, test di soppressione con desametasone, cortisolo salivare notturno)\nStress acuto, malattia grave\nEstrogeni e gravidanza (aumento della proteina di trasporto)\nDepressione, alcolismo', d: 'Insufficienza surrenalica primaria (malattia di Addison) e secondaria\nSospensione brusca di corticosteroidi', n: 'Un cortisolo delle 8 sotto 3-5 µg/dL rende molto probabile un’insufficienza surrenalica; la conferma è il test con ACTH.' },
  'ACTH': { r: [['Al mattino (ore 8)', '7', '63', '']], p: 'Al mattino, provetta con EDTA in ghiaccio, centrifugata subito.', u: 'Malattia di Addison (con cortisolo basso)\nMalattia di Cushing ipofisaria e produzione ectopica (con cortisolo alto)\nStress', d: 'Insufficienza surrenalica secondaria\nSindrome di Cushing surrenalica (tumore del surrene)\nTerapia con corticosteroidi' },
  'Prolattina': { r: [['Uomini', '2', '18', ''], ['Donne non in gravidanza', '3', '29', '']], si: ['mUI/L', '21,2'], p: 'Al mattino, a riposo, lontano da stress e visite al seno.', u: 'Gravidanza e allattamento\nProlattinoma (spesso oltre 200 ng/mL)\nFarmaci: antipsicotici, metoclopramide, domperidone, antidepressivi, estrogeni\nCompressione del peduncolo ipofisario\nIpotiroidismo primario, insufficienza renale, cirrosi\nStress, sonno, macroprolattina', d: 'Ipopituitarismo\nAgonisti dopaminergici' },
  'Paratormone': { r: [['Adulti', '15', '65', '']], si: ['pmol/L', '0,106'], u: 'Iperparatiroidismo primario (con calcio alto)\nIperparatiroidismo secondario: carenza di vitamina D, insufficienza renale cronica, malassorbimento (con calcio normale o basso)\nIperparatiroidismo terziario\nLitio', d: 'Ipoparatiroidismo (dopo chirurgia del collo, autoimmune)\nIpercalcemia non paratiroidea (tumori, vitamina D, sarcoidosi)\nIpomagnesemia grave', n: 'Si legge sempre insieme al calcio.' },
  'Beta-hCG': { r: [['Donne non in gravidanza', '', '5', '']], u: 'Gravidanza (raddoppia ogni 48-72 ore all’inizio)\nGravidanza ectopica (sale meno del previsto)\nMola idatiforme e coriocarcinoma (valori molto alti)\nTumori a cellule germinali del testicolo e dell’ovaio', n: 'In ogni donna in età fertile si esclude una gravidanza prima di farmaci teratogeni, radiografie o interventi.' },
  'Proteina C reattiva': { r: [['Adulti', '', '5', 'mg/L; molti laboratori italiani la danno in mg/dL: < 0,5']],
    u: 'Infezioni batteriche (spesso oltre 100 mg/L)\nInfiammazione: artrite reumatoide, vasculiti, malattie infiammatorie intestinali\nTraumi, chirurgia, ustioni\nTumori\nInfarto, pancreatite\nInfezioni virali (di solito aumenti modesti)', k: 'Sale in 6-8 ore, picco a 48 ore, si dimezza in circa 19 ore quando lo stimolo cessa: è utile per seguire la risposta alla terapia.', n: 'Il lupus spesso ha PCR normale anche in fase attiva, salvo infezioni o sierositi.' },
  'Procalcitonina': { r: [['Adulti', '', '0,05', 'sani']], u: 'Infezioni batteriche sistemiche e sepsi (oltre 0,5, molto probabile oltre 2 ng/mL)\nTraumi gravi, ustioni, chirurgia maggiore\nShock cardiogeno\nCarcinoma midollare della tiroide', k: 'Sale in 3-6 ore, picco a 12-24 ore.', n: 'Aiuta a distinguere un’infezione batterica da una virale e a decidere quando sospendere gli antibiotici; non sostituisce il giudizio clinico.' },
  'Elettroforesi delle proteine sieriche': { r: [['Albumina', '55', '68', ''], ['Alfa-1', '1,5', '4', ''], ['Alfa-2', '7', '13', ''], ['Beta', '8', '14', ''], ['Gamma', '11', '19', '']],
    n: '- **Picco monoclonale** (stretto, di solito in gamma): gammopatia monoclonale, mieloma, macroglobulinemia di Waldenström; si completa con immunofissazione e catene leggere libere\n- **Gamma alte e larghe** (policlonali): infiammazione cronica, epatopatie croniche, malattie autoimmuni, HIV\n- **Alfa-2 alte**: infiammazione acuta, sindrome nefrosica\n- **Albumina bassa con alfa-2 alte**: sindrome nefrosica\n- **Gamma basse**: immunodeficienze, chemioterapia, catene leggere del mieloma' },
  'Immunoglobuline G, A, M': { r: [['IgG', '700', '1600', ''], ['IgA', '70', '400', ''], ['IgM', '40', '230', '']], si: ['g/L', '0,01'], u: 'Infiammazione cronica, epatopatie, malattie autoimmuni (aumento policlonale)\nMieloma (IgG o IgA monoclonali), Waldenström (IgM)\nIgA alte: cirrosi alcolica, celiachia\nIgM alte: infezioni acute recenti, colangite biliare primitiva', d: 'Immunodeficienze primarie (deficit selettivo di IgA, immunodeficienza comune variabile)\nImmunodeficienze secondarie: leucemia linfatica cronica, mieloma (le altre classi), sindrome nefrosica, immunosoppressori, rituximab', n: 'Il deficit selettivo di IgA dà falsi negativi agli anticorpi di classe IgA della celiachia.' },
  'Complemento C3 e C4': { r: [['C3', '90', '180', ''], ['C4', '10', '40', '']], u: 'Infiammazione (proteine di fase acuta)', d: 'Lupus eritematoso sistemico in fase attiva (consumo)\nGlomerulonefriti: post-infettiva e membranoproliferativa (C3 basso)\nCrioglobulinemia (C4 molto basso)\nDeficit ereditari (C4 basso nell’angioedema ereditario)\nSepsi, insufficienza epatica' },
  'Anticorpi antinucleo': { n: 'Si considerano negativi sotto 1:80 (immunofluorescenza su cellule HEp-2), ma il limite dipende dal laboratorio.\n\n- **Positivi**: lupus (quasi sempre), sclerosi sistemica, sindrome di Sjögren, connettiviti miste, polimiositi, epatite autoimmune, farmaci, infezioni, tumori\n- **A basso titolo** anche in molti sani, soprattutto donne e anziani\n- Il **pattern** orienta: omogeneo (lupus, da farmaci), centromerico (sclerosi sistemica limitata), nucleolare (sclerosi sistemica), speckled (Sjögren, connettivite mista)\n- Se positivi si completano con anti-dsDNA ed ENA.' },
  'Anticorpi anti-citoplasma dei neutrofili': { n: '- **c-ANCA / anti-PR3**: granulomatosi con poliangioite\n- **p-ANCA / anti-MPO**: poliangioite microscopica, granulomatosi eosinofila con poliangioite, glomerulonefrite pauci-immune\n- p-ANCA atipici anche in colite ulcerosa, colangite sclerosante, epatite autoimmune\n- Normalmente **negativi**.' },
  'Fattore reumatoide': { r: [['Adulti', '', '14', 'il limite cambia con il kit']], u: 'Artrite reumatoide (circa 70-80% dei casi, poco specifico)\nSindrome di Sjögren, crioglobulinemia (HCV)\nAltre connettiviti\nInfezioni croniche (endocardite, epatite C, tubercolosi)\nEtà avanzata, sani' },
  'Anticorpi anti-peptidi citrullinati': { r: [['Adulti', '', '20', 'il limite cambia con il kit']], u: 'Artrite reumatoide (molto specifici, presenti anche anni prima dei sintomi)', n: 'Più specifici del fattore reumatoide; positivi indicano anche una malattia più aggressiva.' },
  'Antigene prostatico specifico': { r: [['Uomini', '', '4', 'il limite sale con l’età']], u: 'Carcinoma della prostata\nIpertrofia prostatica benigna\nProstatite, infezioni urinarie\nRitenzione urinaria, cateterismo, biopsia, esplorazione rettale ed eiaculazione recenti', d: 'Inibitori della 5-alfa-reduttasi (finasteride, dutasteride: dimezzano il PSA)', n: 'Non è specifico del tumore: si valuta con velocità di aumento, PSA libero/totale, risonanza e biopsia. Lo screening va discusso con il paziente.' },
  'Antigene carcinoembrionario': { r: [['Non fumatori', '', '3', ''], ['Fumatori', '', '5', '']], u: 'Carcinoma del colon-retto (follow-up) e altri adenocarcinomi (pancreas, stomaco, polmone, mammella)\nFumo\nCirrosi, pancreatite, malattie infiammatorie intestinali, BPCO', n: 'Non serve per lo screening: si usa per il follow-up dopo terapia.' },
  'CA 19-9': { r: [['Adulti', '', '37', '']], u: 'Carcinoma del pancreas e delle vie biliari\nAltri tumori gastrointestinali\nColestasi e colangite (anche benigne), pancreatite', n: 'Non si alza nelle persone Lewis-negative (circa 5-10%). Si usa per il follow-up, non per lo screening.' },
  'CA 125': { r: [['Adulti', '', '35', '']], u: 'Carcinoma ovarico\nEndometriosi, mestruazioni, gravidanza, malattia infiammatoria pelvica\nCirrosi con ascite, versamenti pleurici e pericardici\nScompenso cardiaco, altri tumori', n: 'Poco specifico in premenopausa.' },
  'CA 15-3': { r: [['Adulti', '', '30', '']], u: 'Carcinoma della mammella (soprattutto metastatico)\nEpatopatie, altre neoplasie', n: 'Usato per il follow-up della malattia avanzata.' },
  'Alfa-fetoproteina': { r: [['Adulti, non in gravidanza', '', '10', '']], u: 'Epatocarcinoma\nTumori a cellule germinali non seminomatosi\nEpatiti e cirrosi (aumenti modesti)\nGravidanza', n: 'Nella sorveglianza dei cirrotici si affianca all’ecografia.' },
  'Emocoltura': { p: 'Almeno 2 set (aerobi e anaerobi) da sedi diverse, prima degli antibiotici, con antisepsi accurata della cute.', n: 'Normalmente **negativa**.\n\n- Un germe cutaneo (stafilococchi coagulasi-negativi, corinebatteri) in un solo set di solito è una **contaminazione**.\n- Lo stesso germe in più set, o germi tipicamente patogeni (S. aureus, E. coli, Candida), indicano una batteriemia vera.\n- S. aureus nel sangue richiede di cercare un’endocardite.' },
  'Urinocoltura': { p: 'Urine del mattino, mitto intermedio dopo lavaggio dei genitali; consegna entro 1-2 ore o conservazione in frigo.', n: 'Carica significativa di solito **≥ 100.000 UFC/mL**; con sintomi, nei maschi o con catetere possono contare cariche più basse.\n\n- Più germi diversi: spesso contaminazione.\n- La batteriuria senza sintomi si tratta solo in gravidanza e prima di interventi urologici.' },
  'Antigene di superficie dell’epatite B': { n: 'Normalmente **negativo**.\n\n- **Positivo**: infezione da HBV in corso, acuta o cronica (cronica se positivo oltre 6 mesi).\n- Si completa con anti-HBc (IgM per l’acuta), HBeAg, anti-HBe, HBV-DNA.\n- **Anti-HBs** positivo da solo = vaccinazione; con anti-HBc = infezione guarita.' },
  'Anticorpi anti-HCV': { n: 'Normalmente **negativi**.\n\n- **Positivi**: contatto con HCV, infezione in corso o guarita.\n- Per sapere se è in corso si dosa l’**HCV-RNA**.\n- Gli anticorpi restano positivi anche dopo la guarigione e dopo la terapia.' },
  'Test combinato HIV antigene/anticorpi': { n: 'Normalmente **negativo**.\n\n- Il test di quarta generazione rileva antigene p24 e anticorpi: si positivizza circa 2-6 settimane dopo il contagio (periodo finestra).\n- Un risultato positivo va sempre confermato con un test di conferma e con HIV-RNA.' },
  'Esame del liquor': { r: [['Proteine', '15', '45', 'mg/dL'], ['Glucosio', '50', '80', 'mg/dL, circa 2/3 della glicemia'], ['Leucociti', '', '5', 'cellule/µL']],
    n: '- **Meningite batterica**: molti neutrofili, proteine alte, glucosio basso (rapporto liquor/sangue sotto 0,4)\n- **Meningite virale**: linfociti, proteine poco aumentate, glucosio normale\n- **Tubercolare o fungina**: linfociti, proteine molto alte, glucosio basso\n- **Guillain-Barré**: proteine alte con cellule normali (dissociazione albumino-citologica)\n- **Sclerosi multipla**: bande oligoclonali\n- Si fa la TC prima della puntura se ci sono segni di ipertensione endocranica o deficit focali.' },
  'Esame del liquido pleurico': { n: '**Criteri di Light**: è un **essudato** se c’è almeno uno di questi:\n- proteine pleuriche / sieriche > 0,5\n- LDH pleurico / sierico > 0,6\n- LDH pleurico > 2/3 del limite superiore dell’LDH sierico\n\n- **Trasudato**: scompenso cardiaco, cirrosi, sindrome nefrosica\n- **Essudato**: polmonite (parapneumonico), tubercolosi, tumori, embolia polmonare, connettiviti\n- pH sotto 7,2 o glucosio basso in un versamento parapneumonico indicano la necessità di drenaggio.' },
  'Esame del liquido ascitico': { n: '- **SAAG** (albumina sierica − albumina ascitica) ≥ 1,1 g/dL: ascite da **ipertensione portale** (cirrosi, scompenso cardiaco, Budd-Chiari); sotto 1,1: carcinosi peritoneale, tubercolosi, pancreatite, sindrome nefrosica\n- **Neutrofili ≥ 250/µL**: peritonite batterica spontanea, da trattare subito\n- Proteine alte con SAAG alto: ascite cardiaca\n- Si fanno sempre coltura (nei flaconi da emocoltura), conta cellulare, albumina e proteine.' },
  'Esame del liquido sinoviale': { r: [['Leucociti, normale', '', '200', 'cellule/µL']], n: 'Indicativamente:\n- **Non infiammatorio** (artrosi): 200-2.000 leucociti/µL\n- **Infiammatorio** (artrite reumatoide, gotta, condrocalcinosi): 2.000-50.000\n- **Settico**: spesso oltre 50.000, con molti neutrofili\n\nI **cristalli** al microscopio a luce polarizzata: aghiformi a birifrangenza negativa nella gotta, romboidali a birifrangenza debolmente positiva nella condrocalcinosi. Sempre coltura e Gram.' },
  'Digossinemia': { r: [['Intervallo terapeutico', '0,5', '2', 'nello scompenso si punta a 0,5-0,9']], c: ['', '2'], si: ['nmol/L', '1,281'], p: 'Almeno 6-8 ore dopo l’ultima dose.', u: 'Insufficienza renale\nInterazioni: amiodarone, verapamil, chinidina, claritromicina\nAnziani, basso peso', n: 'La tossicità (nausea, disturbi visivi, aritmie) aumenta con ipokaliemia, ipomagnesemia e ipercalcemia, anche con livelli nel range.' },
  'Litiemia': { r: [['Intervallo terapeutico', '0,6', '1,2', 'mantenimento di solito 0,6-1']], c: ['', '2'], p: 'Circa 12 ore dopo l’ultima dose.', u: 'Disidratazione, diete povere di sale\nInsufficienza renale\nInterazioni: tiazidici, ACE-inibitori, sartani, FANS', n: 'Tossicità già oltre 1,5 mEq/L: tremore grossolano, atassia, confusione, aritmie. Si controllano anche funzione renale e tiroidea.' },
  'Vancomicina (valle)': { r: [['Valle', '10', '20', 'mg/L; oggi si preferisce il monitoraggio dell’AUC (400-600)']], p: 'Prima della dose successiva, di solito dalla quarta dose.', n: 'Livelli alti aumentano il rischio di danno renale, soprattutto con altri nefrotossici.' },
  'Etanolemia': { r: [['Limite per la guida in Italia', '', '0,5', 'g/L; zero per neopatentati e conducenti professionali']], u: 'Assunzione di alcol', n: 'Indicativamente: oltre 1,5-2 g/L ebbrezza marcata, oltre 3-4 g/L rischio di coma e morte nei non abituati. Con un gap osmolare aumentato e acidosi pensa anche a metanolo e glicole etilenico.' },
  'Carbossiemoglobina': { r: [['Non fumatori', '', '3', ''], ['Fumatori', '', '10', '']], u: 'Intossicazione da monossido di carbonio (stufe, bracieri, incendi)\nFumo', n: 'Il saturimetro comune non distingue la carbossiemoglobina: la saturazione sembra normale. Serve l’emogas con co-ossimetria. Terapia: ossigeno ad alto flusso, camera iperbarica nei casi gravi.' }
};
// Applica i dati di partenza a una scheda: riempie solo i campi vuoti
function labApplyBase(x, { onlyEmpty = true } = {}) {
  const d = LAB_DATA[x.name];
  if (!d) return false;
  let changed = false;
  const set = (k, v) => { if (v === undefined || v === null || v === '') return; if (onlyEmpty && String(x[k] ?? '').trim()) return; x[k] = v; changed = true; };
  if (d.r && !labHasRange(x)) { x.ranges = d.r.map(([who, low, high, note]) => ({ who, low, high, note })); changed = true; }
  if (d.c && !(String(x.crit?.low ?? '').trim() || String(x.crit?.high ?? '').trim())) { x.crit = { low: d.c[0] || '', high: d.c[1] || '' }; changed = true; }
  set('up', d.u); set('down', d.d); set('prep', d.p); set('kinetics', d.k); set('when', d.w); set('notes', d.n);
  if (d.si) { set('siUnit', d.si[0]); set('siFactor', d.si[1]); }
  if (d.r) set('rangeSrc', 'valori indicativi di Claude, da confrontare con il tuo laboratorio');
  if (changed) {
    const src = sourcesOf(x);
    if (!src.some(t => t.startsWith('Claude'))) { x.sources = [...src, LAB_SOURCE_CLAUDE]; delete x.source; }
  }
  return changed;
}

function updateIncBadge() {
  const b = document.getElementById('incBadge');
  if (!b) return;
  const n = liveSecs().filter(x => x.incomplete).length + state.links.filter(l => (l.kind === 'clinical' || l.kind === 'lab') && l.incomplete).length;
  b.hidden = !n;
  b.textContent = n > 99 ? '99+' : String(n);
}
let labQuery = '';
const labCatFilter = new Set();
function labTabs(cur) {
  const t = [['', 'Esami'], ['ref', 'Leggi un referto'], ['calc', 'Calcoli'], ['quiz', 'Allenati']];
  return `<nav class="tabs lab-tabs" aria-label="Medicina di laboratorio">${t.map(([k, l]) => `<a href="#/lab${k ? `/${k}` : ''}" class="tab ${cur === k ? 'on' : ''}" ${cur === k ? 'aria-current="page"' : ''}>${l}</a>`).join('')}</nav>`;
}
function viewLab(p1, p2) {
  if (p1 === 'ref') return viewLabRef();
  if (p1 === 'calc') return viewLabCalc();
  if (p1 === 'quiz') return viewLabQuiz();
  if (p1 === 'new') return viewLabEdit(null);
  if (p1) return p2 === 'edit' ? viewLabEdit(p1) : viewLabExam(p1);
  const all = labExams();
  const counts = new Map();
  all.forEach(x => counts.set(x.cat || 'altr', (counts.get(x.cat || 'altr') || 0) + 1));
  [...labCatFilter].forEach(k => { if (!counts.has(k)) labCatFilter.delete(k); });
  setView(`
    <header class="page-head">
      <div><h1>Medicina di laboratorio</h1><p class="lede">${all.length ? `${all.length} esami. ` : ''}Per ogni esame: range, valori critici, cause di aumento e diminuzione, uso diagnostico.</p></div>
      <a class="btn primary" href="#/lab/new">Nuovo esame</a>
    </header>
    ${labTabs('')}
    ${all.length ? `
      <input type="search" class="input search" id="labQ" placeholder="Cerca un esame, una sigla o una causa" aria-label="Cerca negli esami" value="${esc(labQuery)}">
      <div class="tag-cloud" aria-label="Filtra per categoria">${[...LAB_CATS.filter(([k]) => counts.has(k)), ...[...counts.keys()].filter(k => !LAB_CATS.some(c => c[0] === k)).map(k => [k, labCatName(k)])].map(([k, l]) => `<button type="button" class="tag ${labCatFilter.has(k) ? 'on' : ''}" data-lc="${k}" aria-pressed="${labCatFilter.has(k)}">${l} <span class="muted-inline">${counts.get(k)}</span></button>`).join('')}</div>
      <div id="labList"></div>
      <p class="hint">Mancano esami? <button class="btn sm ghost" type="button" data-act="lab-base">Aggiungi dall’elenco di base</button>
        ${all.some(x => { const d = LAB_DATA[x.name]; return d && ((d.r && !labHasRange(x)) || (d.u && !String(x.up || '').trim()) || (d.n && !String(x.notes || '').trim())); }) ? `<br>Alcune schede dell’elenco di base sono ancora vuote. <button class="btn sm ghost" type="button" data-act="lab-fill">Completale con i dati di Claude</button>` : ''}</p>` : `
      <div class="empty">
        <p>Ancora nessun esame. Puoi partire dall’<strong>elenco di base</strong>: oltre 110 esami divisi per categoria, già compilati da me (Claude) con range indicativi, cause e note, tutti modificabili; oppure crearli uno per uno.</p>
        <div class="inline" style="justify-content:center"><button class="btn primary" type="button" data-act="lab-base">Aggiungi l’elenco di base</button><a class="btn" href="#/lab/new">Nuovo esame</a></div>
      </div>`}
  `);
  on('[data-act="lab-base"]', 'click', labBaseFlow);
  on('[data-act="lab-fill"]', 'click', async () => {
    const list = labExams().filter(x => LAB_DATA[x.name]);
    if (!(await modal({ title: 'Completare le schede?', text: 'Riempio solo i campi vuoti delle schede dell’elenco di base, con i miei valori indicativi e me (Claude) come fonte. Quello che hai già scritto non cambia.', confirm: 'Completa' }))) return;
    let n = 0;
    for (const x of list) if (labApplyBase(x)) { await saveLink(x); n++; }
    toast(n ? `${n} schede completate` : 'Niente da completare');
    route();
  });
  const draw = () => {
    const box = $('#labList');
    if (!box) return;
    const toks = foldAccents(labQuery).split(/\s+/).filter(Boolean);
    const list = all.filter(x => (!labCatFilter.size || labCatFilter.has(x.cat || 'altr')) && (!toks.length || toks.every(t => foldAccents(`${x.name} ${x.abbr || ''} ${x.up || ''} ${x.down || ''} ${(x.uses || []).map(u => u.dx).join(' ')} ${x.notes || ''}`).includes(t))));
    const byCat = new Map();
    list.forEach(x => { const k = x.cat || 'altr'; if (!byCat.has(k)) byCat.set(k, []); byCat.get(k).push(x); });
    const cats = [...LAB_CATS.filter(([k]) => byCat.has(k)), ...[...byCat.keys()].filter(k => !LAB_CATS.some(c => c[0] === k)).sort().map(k => [k, labCatName(k)])];
    box.innerHTML = list.length ? cats.map(([k, l]) => `
      <h2 class="sub">${l}</h2>
      <ul class="list">${byCat.get(k).map(x => {
        const r = labPickRange(x);
        const bits = [r ? labRangeText(r, x.unit) : (String(x.notes || '').trim() ? 'esame qualitativo, vedi la scheda' : 'senza range'), x.sample || ''].filter(Boolean);
        return `<li><a class="row" href="#/lab/${x.id}">
          <span class="row-main">
            <span class="row-title">${esc(x.name)}${x.abbr ? ` <span class="lab-abbr">${esc(x.abbr)}</span>` : ''}</span>
            <span class="row-sub">${esc(bits.join(' · '))}${x.incomplete ? ' · ⚠ incompleto' : ''}</span>
          </span>
          ${labHasRange(x) || String(x.notes || '').trim() ? '' : '<span class="pill soft">da completare</span>'}
        </a></li>`;
      }).join('')}</ul>`).join('') : '<p class="hint">Nessun esame corrisponde.</p>';
  };
  draw();
  $('#labQ')?.addEventListener('input', e => { labQuery = e.target.value; draw(); });
  on('[data-lc]', 'click', e => {
    const k = e.currentTarget.dataset.lc;
    if (labCatFilter.has(k)) labCatFilter.delete(k); else labCatFilter.add(k);
    e.currentTarget.classList.toggle('on', labCatFilter.has(k));
    e.currentTarget.setAttribute('aria-pressed', labCatFilter.has(k));
    draw();
  });
}
async function labBaseFlow() {
  const have = new Set(labExams().map(x => foldAccents(x.name)));
  const sh = openSheet(`
    <h2>Elenco di base</h2>
    <p class="sheet-sub">Schede già compilate da me, Claude: campione, unità, range indicativi dell’adulto, valori critici, cause di aumento e diminuzione, note. La fonte di ogni scheda sono io: confronta i valori con il tuo libro e con il referto del tuo laboratorio, e cambia tutto quello che vuoi. Gli esami che hai già non vengono doppiati.</p>
    <div class="lab-base-cats">${LAB_CATS.filter(([k]) => LAB_BASE.some(b => b[0] === k)).map(([k, l]) => {
      const n = LAB_BASE.filter(b => b[0] === k && !have.has(foldAccents(b[1]))).length;
      return `<label class="check"><input type="checkbox" data-bc="${k}" ${n ? 'checked' : 'disabled'}><span>${l} <span class="muted-inline">${n ? `${n} da aggiungere` : 'già tutti presenti'}</span></span></label>`;
    }).join('')}</div>
    <div class="modal-actions">
      <button class="btn ghost" type="button" data-bb="no">Annulla</button>
      <button class="btn primary" type="button" data-bb="ok">Aggiungi</button>
    </div>`, { label: 'Elenco di base' });
  $('[data-bb="no"]', sh.el).onclick = () => sh.close();
  $('[data-bb="ok"]', sh.el).onclick = async () => {
    const cats = new Set($$('[data-bc]:checked', sh.el).map(c => c.dataset.bc));
    const now = Date.now();
    const add = LAB_BASE.filter(b => cats.has(b[0]) && !have.has(foldAccents(b[1])));
    for (const [i, [cat, name, abbr, sample, unit]] of add.entries()) {
      const rec = { id: uid(), kind: 'lab', notebookId: '_lab', created: now + i, name, abbr, cat, sample, unit, ranges: [], uses: [] };
      labApplyBase(rec);
      await saveLink(rec);
    }
    sh.close();
    toast(add.length ? `${add.length} esami aggiunti` : 'Nessun esame nuovo');
    route();
  };
}

function viewLabExam(id) {
  const x = labById(id);
  if (!x) return notFound('Questo esame');
  const ranges = (x.ranges || []).filter(r => labRangeText(r) || r.note);
  const up = labLines(x.up), down = labLines(x.down);
  const uses = (x.uses || []).filter(u => u.dx);
  const linked = (x.clinic || []).map(cid => state.links.find(l => l.id === cid && l.kind === 'clinical')).filter(Boolean);
  const siF = labNum(x.siFactor);
  const block = (title, html) => html ? `<section class="lab-block"><h2 class="sub">${title}</h2>${html}</section>` : '';
  const lr = u => {
    const se = labNum(u.sens), sp = labNum(u.spec);
    if (se === null || sp === null) return ['–', '–'];
    const s = se / 100, p = sp / 100;
    return [p >= 1 ? '∞' : labFmt(s / (1 - p), 1), p <= 0 ? '–' : labFmt((1 - s) / p, 2)];
  };
  setView(`
    <div class="back-row"><a class="back" href="#/lab">Medicina di laboratorio</a></div>
    <header class="sec-head">
      <h1>${esc(x.name)}${x.abbr ? ` <span class="lab-abbr big">${esc(x.abbr)}</span>` : ''}</h1>
      <p class="meta">${esc([labCatName(x.cat), x.sample, x.unit ? `unità: ${x.unit}` : ''].filter(Boolean).join(' · '))}</p>
      ${x.incomplete ? `<button class="inc-chip" type="button" data-act="inc">⚠ Incompleto${incompleteNote(x) ? `: ${esc(incompleteNote(x).slice(0, 70))}` : ''}</button>` : ''}
      <div class="sec-extra"><a class="btn sm" href="#/lab/${x.id}/edit">Modifica</a></div>
    </header>
    <div class="notes lab-notes">
      ${block('Valori di riferimento', ranges.length ? `
        <div class="table-wrap"><table><thead><tr><th>Per chi</th><th>Range</th><th>Note</th></tr></thead><tbody>
          ${ranges.map(r => `<tr><td>${esc(r.who || 'Adulti')}</td><td class="num">${esc(labRangeText(r, x.unit) || '–')}</td><td>${esc(r.note || '')}</td></tr>`).join('')}
        </tbody></table></div>
        ${x.siUnit && siF ? `<p class="hint">In unità SI: moltiplica per ${labFmt(siF, 4)} per avere ${esc(x.siUnit)}${ranges[0] && labNum(ranges[0].low) !== null && labNum(ranges[0].high) !== null ? ` (${labFmt(labNum(ranges[0].low) * siF)} – ${labFmt(labNum(ranges[0].high) * siF)} ${esc(x.siUnit)})` : ''}.</p>` : ''}
        ${x.rangeSrc ? `<p class="hint">Range da: ${esc(x.rangeSrc)}. I range cambiano da laboratorio a laboratorio: vale sempre quello stampato sul referto.</p>` : '<p class="hint">I range cambiano da laboratorio a laboratorio: vale sempre quello stampato sul referto.</p>'}`
        : '<p class="hint">Range non ancora inseriti. <a href="#/lab/' + x.id + '/edit">Aggiungili</a> dalla tua fonte.</p>')}
      ${block('Valori critici', labNum(x.crit?.low) !== null || labNum(x.crit?.high) !== null ? `<p>${labNum(x.crit?.low) !== null ? `Sotto <strong>${esc(x.crit.low)}</strong>` : ''}${labNum(x.crit?.low) !== null && labNum(x.crit?.high) !== null ? ' oppure ' : ''}${labNum(x.crit?.high) !== null ? `sopra <strong>${esc(x.crit.high)}</strong>` : ''} ${esc(x.unit || '')}: da comunicare subito al medico.</p>` : '')}
      ${block('Prelievo e preparazione', x.prep ? `<p>${esc(x.prep)}</p>` : '')}
      ${up.length || down.length ? `<section class="lab-block"><div class="lab-two">
        ${up.length ? `<div><h2 class="sub">↑ Cause di aumento</h2><ul>${up.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>` : ''}
        ${down.length ? `<div><h2 class="sub">↓ Cause di diminuzione</h2><ul>${down.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>` : ''}
      </div></section>` : ''}
      ${block('Interferenze e falsi risultati', x.interf ? `<p>${esc(x.interf).replace(/\n/g, '<br>')}</p>` : '')}
      ${block('Andamento nel tempo', x.kinetics ? `<p>${esc(x.kinetics).replace(/\n/g, '<br>')}</p>` : '')}
      ${block('Quando richiederlo', x.when ? `<p>${esc(x.when).replace(/\n/g, '<br>')}</p>` : '')}
      ${block('Uso diagnostico', uses.length ? `
        <div class="table-wrap"><table><thead><tr><th>Per diagnosticare</th><th>Soglia</th><th>Sens.</th><th>Spec.</th><th>LR+</th><th>LR−</th></tr></thead><tbody>
          ${uses.map(u => { const [p, n] = lr(u); return `<tr><td>${esc(u.dx)}</td><td>${esc(u.cut || '–')}</td><td class="num">${labNum(u.sens) !== null ? `${labFmt(labNum(u.sens), 1)}%` : '–'}</td><td class="num">${labNum(u.spec) !== null ? `${labFmt(labNum(u.spec), 1)}%` : '–'}</td><td class="num">${p}</td><td class="num">${n}</td></tr>`; }).join('')}
        </tbody></table></div>
        <p class="hint">LR+ = sensibilità / (1 − specificità): sopra 10 un risultato positivo conferma molto. LR− = (1 − sensibilità) / specificità: sotto 0,1 un risultato negativo esclude molto. Valgono per quella malattia e quella soglia.</p>` : '')}
      ${block('Note', x.notes ? renderMd(x.notes) : '')}
      ${block('Note cliniche collegate', linked.length ? `<div class="tags">${linked.map(n => `<button type="button" class="tag sym" data-lcn="${n.id}">${esc(n.title)}</button>`).join('')}</div>` : '')}
    </div>
    ${sourcesBlockHtml(x)}
  `);
  on('[data-lcn]', 'click', e => showClinicNote(e.currentTarget.dataset.lcn));
  on('[data-act="inc"]', 'click', async () => { if (await toggleIncomplete(x, () => saveLink(x), 'esame')) route(); });
  bindSourcesBlock($('#view'), x, () => saveLink(x), 'esame');
}

function viewLabEdit(id) {
  const x = id ? labById(id) : { id: uid(), kind: 'lab', notebookId: '_lab', created: Date.now(), name: '', cat: 'altr', ranges: [], uses: [] };
  if (!x) return notFound('Questo esame');
  const isNew = !id;
  const ranges = (x.ranges && x.ranges.length ? x.ranges : [{ who: 'Adulti', low: '', high: '', note: '' }]).map(r => ({ ...r }));
  const uses = (x.uses || []).map(u => ({ ...u }));
  let clinic = new Set(x.clinic || []);
  const rangeRow = (r, i) => `
    <div class="lab-row" data-ri="${i}">
      <input class="input" data-rf="who" value="${esc(r.who || '')}" placeholder="Per chi (es. Adulti, Uomini, Donne)" aria-label="Per chi">
      <input class="input num" data-rf="low" value="${esc(r.low ?? '')}" placeholder="Min" inputmode="decimal" aria-label="Valore minimo">
      <input class="input num" data-rf="high" value="${esc(r.high ?? '')}" placeholder="Max" inputmode="decimal" aria-label="Valore massimo">
      <input class="input" data-rf="note" value="${esc(r.note || '')}" placeholder="Nota (es. a digiuno)" aria-label="Nota">
      <button class="btn sm ghost" type="button" data-rdel="${i}" aria-label="Togli questa riga">✕</button>
    </div>`;
  const useRow = (u, i) => `
    <div class="lab-row use" data-ui="${i}">
      <input class="input" data-uf="dx" value="${esc(u.dx || '')}" placeholder="Malattia o condizione" aria-label="Malattia o condizione">
      <input class="input" data-uf="cut" value="${esc(u.cut || '')}" placeholder="Soglia" aria-label="Soglia">
      <input class="input num" data-uf="sens" value="${esc(u.sens ?? '')}" placeholder="Sens. %" inputmode="decimal" aria-label="Sensibilità in percentuale">
      <input class="input num" data-uf="spec" value="${esc(u.spec ?? '')}" placeholder="Spec. %" inputmode="decimal" aria-label="Specificità in percentuale">
      <button class="btn sm ghost" type="button" data-udel="${i}" aria-label="Togli questa riga">✕</button>
    </div>`;
  const notes = clinicalNotes().sort((a, b) => a.title.localeCompare(b.title, 'it'));
  setView(`
    <div class="back-row"><a class="back" href="${isNew ? '#/lab' : `#/lab/${x.id}`}">${isNew ? 'Medicina di laboratorio' : esc(x.name)}</a></div>
    <header class="page-head"><div><h1>${isNew ? 'Nuovo esame' : 'Modifica esame'}</h1></div>
      ${AI.ready() ? `<button class="btn" type="button" data-act="lab-ai">Compila con ${AI.name()}</button>` : ''}</header>
    <form id="labForm" class="lab-form" autocomplete="off">
      <label class="field"><span>Nome dell’esame</span><input class="input" id="lxName" value="${esc(x.name || '')}" required placeholder="Es. Troponina ad alta sensibilità"></label>
      <div class="grid2">
        <label class="field"><span>Sigla</span><input class="input" id="lxAbbr" value="${esc(x.abbr || '')}" placeholder="Es. hs-cTn"></label>
        <label class="field"><span>Categoria</span><select class="input" id="lxCat">${[...LAB_CATS, ...[...new Set(labExams().map(e => e.cat).filter(c => c && !LAB_CATS.some(k => k[0] === c)))].map(c => [c, labCatName(c)])].map(([k, l]) => `<option value="${esc(k)}" ${x.cat === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}<option value="__new">＋ Nuova categoria…</option></select></label>
      </div>
      <div class="grid2">
        <label class="field"><span>Campione</span><input class="input" id="lxSample" value="${esc(x.sample || '')}" placeholder="Es. Siero, plasma (citrato), urine"></label>
        <label class="field"><span>Unità di misura</span><input class="input" id="lxUnit" value="${esc(x.unit || '')}" placeholder="Es. mg/dL"></label>
      </div>
      <div class="grid2">
        <label class="field"><span>Unità SI, facoltativa</span><input class="input" id="lxSiUnit" value="${esc(x.siUnit || '')}" placeholder="Es. µmol/L"></label>
        <label class="field"><span>Fattore di conversione verso SI</span><input class="input" id="lxSiF" value="${esc(x.siFactor ?? '')}" inputmode="decimal" placeholder="Es. 88,4"></label>
      </div>
      <label class="field"><span>Prelievo e preparazione</span><input class="input" id="lxPrep" value="${esc(x.prep || '')}" placeholder="Es. a digiuno da 8 ore, provetta in ghiaccio"></label>

      <h2 class="sub">Valori di riferimento</h2>
      <div id="lxRanges">${ranges.map(rangeRow).join('')}</div>
      <button class="btn sm ghost" type="button" data-act="r-add">+ Altra riga (uomini, donne, età…)</button>
      <label class="field"><span>Da dove vengono i range</span><input class="input" id="lxRangeSrc" value="${esc(x.rangeSrc || '')}" placeholder="Es. Harrison, oppure il laboratorio del policlinico"></label>
      <div class="grid2">
        <label class="field"><span>Valore critico basso</span><input class="input" id="lxCritLo" value="${esc(x.crit?.low ?? '')}" inputmode="decimal"></label>
        <label class="field"><span>Valore critico alto</span><input class="input" id="lxCritHi" value="${esc(x.crit?.high ?? '')}" inputmode="decimal"></label>
      </div>

      <div class="grid2">
        <label class="field"><span>↑ Cause di aumento, una per riga</span><textarea class="input" id="lxUp" rows="6">${esc(x.up || '')}</textarea></label>
        <label class="field"><span>↓ Cause di diminuzione, una per riga</span><textarea class="input" id="lxDown" rows="6">${esc(x.down || '')}</textarea></label>
      </div>
      <label class="field"><span>Interferenze e falsi positivi o negativi</span><textarea class="input" id="lxInterf" rows="3">${esc(x.interf || '')}</textarea></label>
      <label class="field"><span>Andamento nel tempo</span><textarea class="input" id="lxKin" rows="2" placeholder="Es. sale dopo 3 ore, picco a 24, resta alta 10-14 giorni">${esc(x.kinetics || '')}</textarea></label>
      <label class="field"><span>Quando richiederlo</span><textarea class="input" id="lxWhen" rows="2">${esc(x.when || '')}</textarea></label>

      <h2 class="sub">Uso diagnostico</h2>
      <p class="hint">Sensibilità e specificità dipendono dalla malattia e dalla soglia: una riga per ogni uso. LR+ e LR− li calcolo io.</p>
      <div id="lxUses">${uses.map(useRow).join('')}</div>
      <button class="btn sm ghost" type="button" data-act="u-add">+ Aggiungi un uso diagnostico</button>

      <label class="field"><span>Note, anche in Markdown</span><textarea class="input" id="lxNotes" rows="4">${esc(x.notes || '')}</textarea></label>

      ${notes.length ? `<h2 class="sub">Note cliniche collegate</h2>
        <input class="input" id="lxCnQ" placeholder="Cerca una nota clinica" aria-label="Cerca una nota clinica">
        <div class="lab-cn" id="lxCn">${notes.map(n => `<label class="check" data-cnt="${esc(foldAccents(n.title))}"><input type="checkbox" value="${n.id}" ${clinic.has(n.id) ? 'checked' : ''}><span>${esc(n.title)}</span></label>`).join('')}</div>` : ''}

      <label class="field"><span>Fonti, una per riga</span><textarea class="input" id="lxSrc" rows="2">${esc(sourcesOf(x).join('\n'))}</textarea></label>
      <label class="check"><input type="checkbox" id="lxInc" ${x.incomplete ? 'checked' : ''}><span>Incompleto</span></label>
      <label class="field" id="lxIncBox" ${x.incomplete ? '' : 'hidden'}><span>Cosa manca? Facoltativo</span><input class="input" id="lxIncNote" value="${esc(x.incomplete?.note || '')}"></label>

      <div class="save-row">
        ${isNew ? '' : '<button class="btn ghost danger" type="button" data-act="lab-del">Elimina</button>'}
        <a class="btn ghost" href="${isNew ? '#/lab' : `#/lab/${x.id}`}">Annulla</a>
        <button class="btn primary" type="submit">Salva</button>
      </div>
    </form>
  `);
  const form = $('#labForm');
  const readRows = () => {
    $$('[data-ri]', form).forEach(row => { const r = ranges[+row.dataset.ri]; $$('[data-rf]', row).forEach(i => { r[i.dataset.rf] = i.value.trim(); }); });
    $$('[data-ui]', form).forEach(row => { const u = uses[+row.dataset.ui]; $$('[data-uf]', row).forEach(i => { u[i.dataset.uf] = i.value.trim(); }); });
  };
  const redraw = () => { $('#lxRanges').innerHTML = ranges.map(rangeRow).join(''); $('#lxUses').innerHTML = uses.map(useRow).join(''); };
  form.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.act === 'r-add') { readRows(); ranges.push({ who: '', low: '', high: '', note: '' }); redraw(); $$('[data-ri]', form).pop()?.querySelector('input')?.focus(); }
    else if (b.dataset.act === 'u-add') { readRows(); uses.push({ dx: '', cut: '', sens: '', spec: '' }); redraw(); $$('[data-ui]', form).pop()?.querySelector('input')?.focus(); }
    else if (b.dataset.rdel !== undefined) { readRows(); ranges.splice(+b.dataset.rdel, 1); redraw(); }
    else if (b.dataset.udel !== undefined) { readRows(); uses.splice(+b.dataset.udel, 1); redraw(); }
  });
  $('#lxInc').addEventListener('change', e => { $('#lxIncBox').hidden = !e.target.checked; });
  let lastCat = $('#lxCat').value;
  $('#lxCat').addEventListener('change', async e => {
    if (e.target.value !== '__new') { lastCat = e.target.value; return; }
    const name = await modal({ title: 'Nuova categoria', text: 'Per esempio “Gravidanza” o “Genetica”.', input: true, placeholder: 'Nome della categoria', confirm: 'Crea' });
    if (!name || !String(name).trim()) { e.target.value = lastCat; return; }
    const k = `c:${String(name).trim()}`;
    if (!$(`#lxCat option[value="${CSS.escape(k)}"]`)) e.target.insertAdjacentHTML('beforeend', `<option value="${esc(k)}">${esc(String(name).trim())}</option>`);
    const nw = $('#lxCat option[value="__new"]');
    e.target.append(nw);
    e.target.value = k;
    lastCat = k;
  });
  $('#lxCnQ')?.addEventListener('input', e => {
    const q = foldAccents(e.target.value.trim());
    $$('[data-cnt]', form).forEach(l => { l.hidden = !!q && !l.dataset.cnt.includes(q) && !l.querySelector('input').checked; });
  });
  form.addEventListener('submit', async e => {
    e.preventDefault();
    readRows();
    const name = $('#lxName').value.trim();
    if (!name) { toast('Scrivi il nome dell’esame'); $('#lxName').focus(); return; }
    const dup = labExams().find(o => o.id !== x.id && foldAccents(o.name) === foldAccents(name));
    if (dup && !(await modal({ title: 'Esame già presente', text: `Hai già una scheda “${dup.name}”. Salvarne un’altra con lo stesso nome?`, confirm: 'Salva lo stesso' }))) return;
    Object.assign(x, {
      name, abbr: $('#lxAbbr').value.trim(), cat: $('#lxCat').value, sample: $('#lxSample').value.trim(), unit: $('#lxUnit').value.trim(),
      siUnit: $('#lxSiUnit').value.trim(), siFactor: $('#lxSiF').value.trim(), prep: $('#lxPrep').value.trim(),
      ranges: ranges.filter(r => r.who || r.low || r.high || r.note), rangeSrc: $('#lxRangeSrc').value.trim(),
      crit: { low: $('#lxCritLo').value.trim(), high: $('#lxCritHi').value.trim() },
      up: $('#lxUp').value.trim(), down: $('#lxDown').value.trim(), interf: $('#lxInterf').value.trim(), kinetics: $('#lxKin').value.trim(), when: $('#lxWhen').value.trim(),
      uses: uses.filter(u => u.dx), notes: $('#lxNotes').value.trim(),
      clinic: $$('#lxCn input:checked', form).map(c => c.value),
      sources: $('#lxSrc').value.split('\n').map(t => t.trim()).filter(Boolean)
    });
    if ($('#lxInc').checked) x.incomplete = { note: $('#lxIncNote').value.trim(), since: x.incomplete?.since || todayStr() };
    else delete x.incomplete;
    await saveLink(x);
    toast('Esame salvato');
    go(`#/lab/${x.id}`);
  });
  on('[data-act="lab-del"]', 'click', async () => {
    if (!(await modal({ title: 'Eliminare l’esame?', text: `La scheda “${x.name}” sparisce su tutti i tuoi dispositivi.`, confirm: 'Elimina', danger: true }))) return;
    await removeRecords([{ store: 'links', rec: x }]);
    toast('Esame eliminato');
    go('#/lab');
  });
  on('[data-act="lab-ai"]', 'click', async e => {
    const btn = e.currentTarget;
    const name = $('#lxName').value.trim();
    if (!name) { toast('Scrivi prima il nome dell’esame'); $('#lxName').focus(); return; }
    btn.disabled = true;
    const label = btn.textContent;
    btn.textContent = 'Compilo…';
    try {
      readRows();
      const d = await labAiFill(name, $('#lxAbbr').value.trim());
      const setIf = (sel, v) => { const el = $(sel); if (el && !el.value.trim() && v !== undefined && v !== null && String(v).trim()) el.value = Array.isArray(v) ? v.join('\n') : String(v); };
      setIf('#lxAbbr', d.abbr); setIf('#lxSample', d.sample); setIf('#lxUnit', d.unit); setIf('#lxSiUnit', d.siUnit); setIf('#lxSiF', d.siFactor);
      setIf('#lxPrep', d.prep); setIf('#lxUp', d.up); setIf('#lxDown', d.down); setIf('#lxInterf', d.interf); setIf('#lxKin', d.kinetics); setIf('#lxWhen', d.when); setIf('#lxNotes', d.notes);
      setIf('#lxCritLo', d.crit?.low); setIf('#lxCritHi', d.crit?.high);
      if (d.cat && LAB_CATS.some(c => c[0] === d.cat) && (isNew || !x.cat || x.cat === 'altr')) $('#lxCat').value = d.cat;
      const emptyRanges = !ranges.some(r => r.low || r.high);
      if (emptyRanges && Array.isArray(d.ranges) && d.ranges.length) { ranges.splice(0, ranges.length, ...d.ranges.map(r => ({ who: String(r.who || ''), low: String(r.low ?? ''), high: String(r.high ?? ''), note: String(r.note || '') }))); }
      if (!uses.length && Array.isArray(d.uses)) uses.push(...d.uses.filter(u => u && u.dx).map(u => ({ dx: String(u.dx), cut: String(u.cut ?? ''), sens: String(u.sens ?? ''), spec: String(u.spec ?? '') })));
      redraw();
      const src = $('#lxSrc');
      const line = `Compilato con ${AI.name()} il ${fmtDay(todayStr())}: da verificare`;
      if (!src.value.includes('Compilato con')) src.value = `${src.value.trim()}${src.value.trim() ? '\n' : ''}${line}`;
      $('#lxInc').checked = true;
      $('#lxIncBox').hidden = false;
      if (!$('#lxIncNote').value.trim()) $('#lxIncNote').value = 'Compilato con l’AI: controlla valori, cause e sensibilità sulla tua fonte';
      toast('Campi vuoti compilati: controllali prima di salvare');
    } catch (err) { toast(err.message || 'Non sono riuscita a compilarlo', 'err'); }
    finally { btn.disabled = false; btn.textContent = label; }
  });
}
async function labAiFill(name, abbr) {
  const cats = LAB_CATS.map(([k, l]) => `${k} = ${l}`).join('; ');
  const system = `Sei un docente italiano di medicina di laboratorio e prepari schede di studio per una studentessa di medicina.
Rispondi SOLO con un oggetto JSON valido, senza testo prima o dopo e senza blocchi di codice, con questi campi:
{"abbr": "", "cat": "", "sample": "", "prep": "", "unit": "", "siUnit": "", "siFactor": null,
 "ranges": [{"who": "Adulti", "low": "", "high": "", "note": ""}], "crit": {"low": "", "high": ""},
 "up": ["cause di aumento"], "down": ["cause di diminuzione"], "interf": "", "kinetics": "", "when": "",
 "uses": [{"dx": "", "cut": "", "sens": 0, "spec": 0}], "notes": ""}
Regole: scrivi in italiano; categoria "cat" scelta tra: ${cats}. Unità convenzionali usate nei laboratori italiani; "siFactor" è il numero per cui moltiplicare il valore convenzionale per avere l’unità SI. Range dell’adulto come nei testi di riferimento, con righe separate per uomini e donne se diversi. Numeri con il punto decimale. Nelle "uses" metti solo usi diagnostici ben documentati, con sensibilità e specificità in percentuale; se non sei sicuro lascia la lista vuota. "notes" breve, in Markdown. Se un campo non si applica lascialo vuoto.`;
  const r = await AI.generate({ system, text: `Esame: ${name}${abbr ? ` (${abbr})` : ''}`, maxTokens: 4000 });
  const t = String(r.text || '');
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a < 0 || b <= a) throw new Error('La risposta dell’AI non è nel formato atteso: riprova.');
  try { return JSON.parse(t.slice(a, b + 1)); }
  catch { throw new Error('La risposta dell’AI non è nel formato atteso: riprova.'); }
}

/* ---------- Leggi un referto ---------- */
const labRef = { sex: '', rows: [{ id: '', v: '' }] };
function viewLabRef() {
  const all = labExams().filter(labHasRange);
  setView(`
    <header class="page-head"><div><h1>Leggi un referto</h1><p class="lede">Scrivi i valori di un referto (anche di un caso clinico): segno quelli fuori range in base alle tue schede.</p></div></header>
    ${labTabs('ref')}
    ${all.length ? `
      <div class="grid2 lab-ref-head">
        <label class="field"><span>Sesso, per i range diversi</span><select class="input" id="refSex"><option value="">Non indicato</option><option value="F" ${labRef.sex === 'F' ? 'selected' : ''}>Donna</option><option value="M" ${labRef.sex === 'M' ? 'selected' : ''}>Uomo</option></select></label>
      </div>
      <datalist id="refExams">${all.map(x => `<option value="${esc(x.name)}">${x.abbr ? esc(x.abbr) : ''}</option>`).join('')}</datalist>
      <div id="refRows"></div>
      <div class="inline"><button class="btn sm" type="button" data-act="ref-add">+ Altro valore</button><button class="btn sm ghost" type="button" data-act="ref-clear">Svuota</button></div>
      <p class="hint">Uso le schede con i range compilati (${all.length}). Il range che vale è sempre quello stampato sul referto: questo è un esercizio di lettura.</p>`
      : '<div class="empty"><p>Per leggere un referto servono esami con i range compilati. Aggiungili nella scheda Esami.</p><a class="btn primary" href="#/lab">Vai agli esami</a></div>'}
  `);
  if (!all.length) return;
  const find = v => { const f = foldAccents(v.trim()); return all.find(x => foldAccents(x.name) === f || (x.abbr && foldAccents(x.abbr) === f)); };
  const verdict = (x, v) => {
    const n = labNum(v);
    if (n === null || !x) return { cls: '', text: '' };
    const r = labPickRange(x, labRef.sex);
    const lo = labNum(r?.low), hi = labNum(r?.high);
    const cl = labNum(x.crit?.low), ch = labNum(x.crit?.high);
    const rng = r ? `range ${labRangeText(r, x.unit)}${r.who ? ` (${r.who})` : ''}` : '';
    if (cl !== null && n < cl) return { cls: 'crit', text: `Critico basso · ${rng}` };
    if (ch !== null && n > ch) return { cls: 'crit', text: `Critico alto · ${rng}` };
    if (lo !== null && n < lo) return { cls: 'low', text: `↓ Basso · ${rng}` };
    if (hi !== null && n > hi) return { cls: 'high', text: `↑ Alto · ${rng}` };
    return { cls: 'ok', text: `Nella norma · ${rng}` };
  };
  // le righe si ridisegnano solo quando ne aggiungi o togli una; scrivendo cambia solo l’esito
  const outHtml = (r, x) => {
    const vd = verdict(x, r.v);
    return { cls: vd.cls, html: x ? `${esc(vd.text)}${vd.text ? ` · <a href="#/lab/${x.id}">scheda</a>` : ''}` : (r.name ? 'Esame non trovato tra quelli con range' : '') };
  };
  const updateRow = i => {
    const row = $(`[data-rr="${i}"]`);
    const r = labRef.rows[i];
    if (!row || !r) return;
    const x = all.find(e => e.id === r.id);
    const o = outHtml(r, x);
    row.className = `ref-row ${o.cls}`;
    $('.ref-out', row).innerHTML = o.html;
    $('.ref-unit', row).textContent = x?.unit || '';
  };
  const draw = () => {
    $('#refRows').innerHTML = labRef.rows.map((r, i) => {
      const x = all.find(e => e.id === r.id);
      const o = outHtml(r, x);
      return `<div class="ref-row ${o.cls}" data-rr="${i}">
        <input class="input" list="refExams" data-rk="name" value="${esc(x ? x.name : r.name || '')}" placeholder="Esame" aria-label="Esame">
        <span class="ref-val"><input class="input num" data-rk="v" value="${esc(r.v)}" inputmode="decimal" placeholder="Valore" aria-label="Valore"><span class="ref-unit">${esc(x?.unit || '')}</span></span>
        <span class="ref-out">${o.html}</span>
        <button class="btn sm ghost" type="button" data-rdel="${i}" aria-label="Togli">✕</button>
      </div>`;
    }).join('');
  };
  draw();
  $('#refSex').addEventListener('change', e => { labRef.sex = e.target.value; labRef.rows.forEach((_, i) => updateRow(i)); });
  const onEdit = e => {
    const row = e.target.closest('[data-rr]');
    if (!row || !e.target.dataset.rk) return;
    const i = +row.dataset.rr;
    const r = labRef.rows[i];
    if (e.target.dataset.rk === 'name') { const x = find(e.target.value); r.id = x ? x.id : ''; r.name = e.target.value; }
    else r.v = e.target.value;
    updateRow(i);
  };
  $('#refRows').addEventListener('input', onEdit);
  $('#refRows').addEventListener('change', e => {
    onEdit(e);
    if (e.target.dataset.rk === 'name' && labRef.rows[+e.target.closest('[data-rr]').dataset.rr].id) e.target.closest('[data-rr]').querySelector('[data-rk="v"]')?.focus();
  });
  $('#refRows').addEventListener('click', e => { const b = e.target.closest('[data-rdel]'); if (!b) return; labRef.rows.splice(+b.dataset.rdel, 1); if (!labRef.rows.length) labRef.rows.push({ id: '', v: '' }); draw(); });
  on('[data-act="ref-add"]', 'click', () => { labRef.rows.push({ id: '', v: '' }); draw(); $$('[data-rk="name"]').pop()?.focus(); });
  on('[data-act="ref-clear"]', 'click', () => { labRef.rows = [{ id: '', v: '' }]; draw(); });
}

/* ---------- Calcoli ---------- */
const LAB_CALCS = [
  { id: 'ag', title: 'Gap anionico', f: [['na', 'Na⁺', 'mEq/L'], ['cl', 'Cl⁻', 'mEq/L'], ['hco3', 'HCO₃⁻', 'mEq/L'], ['alb', 'Albumina (facoltativa)', 'g/dL']],
    run: v => {
      if ([v.na, v.cl, v.hco3].some(x => x === null)) return null;
      const ag = v.na - (v.cl + v.hco3);
      return `Gap anionico <strong>${labFmt(ag, 1)}</strong> mEq/L${v.alb !== null ? `; corretto per l’albumina <strong>${labFmt(ag + 2.5 * (4 - v.alb), 1)}</strong> mEq/L` : ''}.`;
    }, note: 'Na⁺ − (Cl⁻ + HCO₃⁻). Correzione: + 2,5 per ogni g/dL di albumina sotto 4. Il valore normale dipende dal metodo del laboratorio.' },
  { id: 'ca', title: 'Calcio corretto per l’albumina', f: [['ca', 'Calcio totale', 'mg/dL'], ['alb', 'Albumina', 'g/dL']],
    run: v => (v.ca === null || v.alb === null ? null : `Calcio corretto <strong>${labFmt(v.ca + 0.8 * (4 - v.alb), 2)}</strong> mg/dL.`),
    note: 'Ca + 0,8 × (4 − albumina). È una stima: se serve precisione si misura il calcio ionizzato.' },
  { id: 'egfr', title: 'eGFR CKD-EPI 2021', f: [['cr', 'Creatinina', 'mg/dL'], ['age', 'Età', 'anni'], ['sex', 'Sesso', 'sex']],
    run: v => {
      if (v.cr === null || v.age === null || !v.sex) return null;
      const f = v.sex === 'F', k = f ? 0.7 : 0.9, a = f ? -0.241 : -0.302;
      const g = 142 * Math.min(v.cr / k, 1) ** a * Math.max(v.cr / k, 1) ** -1.2 * 0.9938 ** v.age * (f ? 1.012 : 1);
      return `eGFR <strong>${labFmt(g, 0)}</strong> mL/min/1,73 m².`;
    }, note: 'Equazione CKD-EPI 2021 con la sola creatinina, senza correzione per etnia. Vale per adulti con creatinina stabile.' },
  { id: 'ldl', title: 'LDL calcolato (Friedewald)', f: [['tc', 'Colesterolo totale', 'mg/dL'], ['hdl', 'HDL', 'mg/dL'], ['tg', 'Trigliceridi', 'mg/dL']],
    run: v => {
      if ([v.tc, v.hdl, v.tg].some(x => x === null)) return null;
      return v.tg >= 400 ? 'Con trigliceridi da 400 mg/dL in su la formula non è affidabile: serve il dosaggio diretto.' : `LDL <strong>${labFmt(v.tc - v.hdl - v.tg / 5, 0)}</strong> mg/dL.`;
    }, note: 'Totale − HDL − trigliceridi/5, in mg/dL. Non vale con trigliceridi da 400 mg/dL in su.' },
  { id: 'osm', title: 'Osmolalità calcolata e gap osmolare', f: [['na', 'Na⁺', 'mEq/L'], ['glu', 'Glicemia', 'mg/dL'], ['urea', 'Azotemia (urea)', 'mg/dL'], ['meas', 'Osmolalità misurata (facoltativa)', 'mOsm/kg']],
    run: v => {
      if ([v.na, v.glu, v.urea].some(x => x === null)) return null;
      const c = 2 * v.na + v.glu / 18 + v.urea / 6;
      return `Osmolalità calcolata <strong>${labFmt(c, 0)}</strong> mOsm/kg${v.meas !== null ? `; gap osmolare <strong>${labFmt(v.meas - c, 0)}</strong>` : ''}.`;
    }, note: '2 × Na + glicemia/18 + urea/6 (con l’azotemia come urea; con il BUN si divide per 2,8). Un gap alto fa pensare a sostanze osmoticamente attive come alcoli e glicoli.' },
  { id: 'nacorr', title: 'Sodio corretto per la glicemia', f: [['na', 'Na⁺', 'mEq/L'], ['glu', 'Glicemia', 'mg/dL']],
    run: v => {
      if (v.na === null || v.glu === null) return null;
      const d = Math.max(0, v.glu - 100) / 100;
      return `Sodio corretto <strong>${labFmt(v.na + 1.6 * d, 1)}</strong> mEq/L con il fattore 1,6; <strong>${labFmt(v.na + 2.4 * d, 1)}</strong> con 2,4.`;
    }, note: 'Per ogni 100 mg/dL di glicemia sopra 100 si aggiunge 1,6 (Katz) o 2,4 (Hillier) al sodio misurato.' }
];
function viewLabCalc() {
  setView(`
    <header class="page-head"><div><h1>Calcoli di laboratorio</h1><p class="lede">I conti di tutti i giorni, con la formula sotto. Strumenti di studio: in reparto si ricontrolla sempre.</p></div></header>
    ${labTabs('calc')}
    <div class="lab-calcs">${LAB_CALCS.map(c => `
      <section class="lab-calc" data-calc="${c.id}">
        <h2 class="sub">${c.title}</h2>
        <div class="lab-calc-f">${c.f.map(([k, l, u]) => u === 'sex'
          ? `<label class="field"><span>${l}</span><select class="input" data-k="${k}"><option value="">–</option><option value="F">Donna</option><option value="M">Uomo</option></select></label>`
          : `<label class="field"><span>${l}${u ? ` <span class="muted-inline">${u}</span>` : ''}</span><input class="input num" data-k="${k}" inputmode="decimal"></label>`).join('')}</div>
        <p class="lab-calc-out" aria-live="polite"></p>
        <p class="hint">${c.note}</p>
      </section>`).join('')}</div>
  `);
  $$('.lab-calc').forEach(box => {
    const c = LAB_CALCS.find(x => x.id === box.dataset.calc);
    const upd = () => {
      const v = {};
      $$('[data-k]', box).forEach(i => { v[i.dataset.k] = i.tagName === 'SELECT' ? i.value : labNum(i.value); });
      const out = c.run(v);
      $('.lab-calc-out', box).innerHTML = out || '';
    };
    box.addEventListener('input', upd);
    box.addEventListener('change', upd);
  });
}

/* ---------- Allenati: domande dalle tue schede ---------- */
function labQuizItems() {
  const items = [];
  labExams().forEach(x => {
    if (labHasRange(x)) items.push({ x, q: `Valori di riferimento di <strong>${esc(x.name)}</strong>${x.abbr ? ` (${esc(x.abbr)})` : ''}?`, a: (x.ranges || []).filter(r => labRangeText(r)).map(r => `${esc(r.who || 'Adulti')}: <strong>${esc(labRangeText(r, x.unit))}</strong>${r.note ? ` <span class="muted-inline">${esc(r.note)}</span>` : ''}`).join('<br>') });
    if (labLines(x.up).length) items.push({ x, q: `Cause di <strong>aumento</strong> di ${esc(x.name)}?`, a: `<ul>${labLines(x.up).map(t => `<li>${esc(t)}</li>`).join('')}</ul>` });
    if (labLines(x.down).length) items.push({ x, q: `Cause di <strong>diminuzione</strong> di ${esc(x.name)}?`, a: `<ul>${labLines(x.down).map(t => `<li>${esc(t)}</li>`).join('')}</ul>` });
    (x.uses || []).filter(u => u.dx).forEach(u => items.push({ x, q: `Quale esame chiedi per <strong>${esc(u.dx)}</strong>, e quanto è affidabile?`, a: `<strong>${esc(x.name)}</strong>${u.cut ? `, soglia ${esc(u.cut)}` : ''}${labNum(u.sens) !== null ? ` · sensibilità ${labFmt(labNum(u.sens), 1)}%` : ''}${labNum(u.spec) !== null ? ` · specificità ${labFmt(labNum(u.spec), 1)}%` : ''}` }));
    if (x.sample && x.prep) items.push({ x, q: `Su che campione si dosa <strong>${esc(x.name)}</strong>${x.prep ? ', e come ci si prepara' : ''}?`, a: `${esc(x.sample)}${x.prep ? `<br>${esc(x.prep)}` : ''}` });
  });
  return items;
}
function viewLabQuiz() {
  const items = labQuizItems();
  setView(`
    <header class="page-head"><div><h1>Allenati</h1><p class="lede">Domande pescate a caso dalle tue schede: rispondi a mente o a voce, poi scopri la risposta.</p></div></header>
    ${labTabs('quiz')}
    ${items.length ? '<div id="lqz"></div>' : '<div class="empty"><p>Le domande nascono dalle schede compilate: range, cause, usi diagnostici. Completa qualche esame e torna qui.</p><a class="btn primary" href="#/lab">Vai agli esami</a></div>'}
  `);
  if (!items.length) return;
  let order = items.map((_, i) => i).sort(() => Math.random() - 0.5);
  let at = 0, shown = false, ok = 0, done = 0;
  const draw = () => {
    if (at >= order.length) { order = order.sort(() => Math.random() - 0.5); at = 0; }
    const it = items[order[at]];
    $('#lqz').innerHTML = `
      <div class="lab-q">
        <p class="hint">${labCatName(it.x.cat)} · domanda ${done + 1}${done ? ` · sapute ${ok} su ${done}` : ''}</p>
        <p class="lab-q-t">${it.q}</p>
        ${shown ? `<div class="lab-q-a notes">${it.a}</div>
          <div class="inline"><button class="btn" type="button" data-qz="no">Non la sapevo</button><button class="btn primary" type="button" data-qz="yes">La sapevo</button><a class="btn ghost" href="#/lab/${it.x.id}">Apri la scheda</a></div>`
        : '<button class="btn primary" type="button" data-qz="show">Mostra la risposta</button>'}
      </div>`;
  };
  $('#lqz').addEventListener('click', e => {
    const b = e.target.closest('[data-qz]');
    if (!b) return;
    if (b.dataset.qz === 'show') shown = true;
    else { if (b.dataset.qz === 'yes') ok++; done++; at++; shown = false; }
    draw();
  });
  draw();
}

/* =====================================================================
   v3.28: casi clinici, fonti in fondo, segnalazione “incompleta”
   ===================================================================== */

/* ---------- Casi clinici ----------
   Ogni caso è una sezione del notebook “Casi clinici”: ha quindi tutto quello
   delle sezioni (Leggi, Cloze, Orale, Domande, flashcard, PDF, video, etichette)
   più i dati del caso, gli allegati e la modalità Risolvi. */
const CASE_PARTS = ['Presentazione', 'Anamnesi', 'Esame obiettivo', 'Esami di laboratorio', 'Esami strumentali', 'Diagnosi differenziale', 'Diagnosi', 'Terapia e decorso', 'Punti chiave'];
const CASE_CTX = { lezione: 'Lezione', tirocinio: 'Tirocinio', libro: 'Libro o sito', altro: 'Altro' };
const casesNb = () => state.notebooks.find(n => n.kind === 'cases');
async function ensureCasesNb() {
  let nb = casesNb();
  if (!nb) {
    nb = { id: uid(), name: 'Casi clinici', kind: 'cases', created: Date.now() };
    await saveNotebook(nb);
  }
  return nb;
}
const isCase = sec => !!sec && !!casesNb() && sec.notebookId === casesNb().id;
const caseOf = sec => (sec.case && typeof sec.case === 'object' ? sec.case : (sec.case = {}));
let casesQuery = '';
const casesFilter = new Set();
function caseMetaBits(sec, { short = false } = {}) {
  const c = caseOf(sec);
  const bits = [];
  if (c.date) bits.push(fmtDay(c.date));
  if (c.ctx) bits.push(`${CASE_CTX[c.ctx] || c.ctx}${c.who ? ` (${c.who})` : ''}`);
  else if (c.who) bits.push(c.who);
  if (c.spec) bits.push(c.spec);
  if (!short && c.nbId && nbById(c.nbId)) bits.push(nbById(c.nbId).name);
  return bits;
}
function caseSheet(sec = null) {
  return new Promise(resolve => {
    const c = sec ? caseOf(sec) : { date: todayStr(), ctx: 'lezione' };
    const cnb = casesNb();
    const specs = [...new Set((cnb ? secsOf(cnb.id) : []).map(s => s.case?.spec).filter(Boolean))].sort();
    const nbs = state.notebooks.filter(n => n.kind !== 'cases');
    const sh = openSheet(`
      <h2>${sec ? 'Dati del caso' : 'Nuovo caso clinico'}</h2>
      <p class="sheet-sub">Niente nomi, date di nascita o altri dati che rendano riconoscibile il paziente, nemmeno nelle foto.</p>
      <label class="field"><span>Titolo</span><input class="input" id="csTitle" value="${esc(sec?.title || '')}" placeholder="Es. Donna, 34 anni, febbre e artralgie"></label>
      <div class="grid2">
        <label class="field"><span>Data</span><input class="input" type="date" id="csDate" value="${esc(c.date || '')}"></label>
        <label class="field"><span>Dove l’hai visto</span><select class="input" id="csCtx">${Object.entries(CASE_CTX).map(([k, l]) => `<option value="${k}" ${c.ctx === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      </div>
      <label class="field"><span>Docente, corso o reparto, facoltativo</span><input class="input" id="csWho" value="${esc(c.who || '')}" placeholder="Es. prof.ssa Rossi, Medicina interna"></label>
      <div class="grid2">
        <label class="field"><span>Specialità</span><input class="input" id="csSpec" value="${esc(c.spec || '')}" list="csSpecs" placeholder="Es. Cardiologia"><datalist id="csSpecs">${specs.map(s => `<option value="${esc(s)}">`).join('')}</datalist></label>
        <label class="field"><span>Materia</span><select class="input" id="csNb"><option value="">Nessuna in particolare</option>${nbs.map(n => `<option value="${n.id}" ${n.id === c.nbId ? 'selected' : ''}>${esc(n.name)}</option>`).join('')}</select></label>
      </div>
      ${sec ? '' : `<label class="check"><input type="checkbox" id="csTpl" checked><span>Prepara lo schema: ${CASE_PARTS.join(', ')}</span></label>`}
      <div class="modal-actions">
        <button class="btn ghost" type="button" data-cs="no">Annulla</button>
        <button class="btn primary" type="button" data-cs="ok">${sec ? 'Salva' : 'Crea il caso'}</button>
      </div>`, { label: sec ? 'Dati del caso' : 'Nuovo caso clinico', onClose: v => resolve(v || null) });
    $('[data-cs="no"]', sh.el).onclick = () => sh.close(null);
    $('[data-cs="ok"]', sh.el).onclick = async () => {
      const title = $('#csTitle', sh.el).value.trim();
      if (!title) { toast('Scrivi un titolo per il caso'); $('#csTitle', sh.el).focus(); return; }
      const data = { date: $('#csDate', sh.el).value || '', ctx: $('#csCtx', sh.el).value, who: $('#csWho', sh.el).value.trim(), spec: $('#csSpec', sh.el).value.trim(), nbId: $('#csNb', sh.el).value || '' };
      let s = sec;
      if (!s) {
        const nb = await ensureCasesNb();
        const tpl = $('#csTpl', sh.el)?.checked;
        s = newSection(nb.id, { title, md: tpl ? CASE_PARTS.map(p => `## ${p}\n\n`).join('') : '' });
      } else s.title = title;
      s.case = { ...caseOf(s), ...data };
      await saveSection(s);
      sh.close(s);
    };
    setTimeout(() => $(sec ? '#csWho' : '#csTitle', sh.el)?.focus(), 40);
  });
}
async function newCaseFlow() {
  const s = await caseSheet();
  if (s) { toast('Caso creato: scrivilo o aggiungi foto e PDF'); go(`#/sec/${s.id}/edit`); }
}
function viewCases() {
  const cnb = casesNb();
  const all = cnb ? secsOf(cnb.id) : [];
  const facets = new Map();
  all.forEach(s => {
    const c = s.case || {};
    if (c.spec) facets.set(`spec:${c.spec}`, c.spec);
    if (c.nbId && nbById(c.nbId)) facets.set(`nb:${c.nbId}`, nbById(c.nbId).name);
    if (c.ctx) facets.set(`ctx:${c.ctx}`, CASE_CTX[c.ctx] || c.ctx);
  });
  [...casesFilter].forEach(k => { if (!facets.has(k)) casesFilter.delete(k); });
  setView(`
    <header class="page-head">
      <div><h1>Casi clinici</h1><p class="lede">${all.length ? `${all.length} ${all.length === 1 ? 'caso' : 'casi'}. ` : ''}Quelli visti a lezione, in tirocinio o sui libri, con foto e PDF allegati. In ogni caso trovi la modalità Risolvi.</p></div>
      <button class="btn primary" data-act="new-case">Nuovo caso</button>
    </header>
    ${all.length ? `
      <input type="search" class="input search" id="csQ" placeholder="Cerca nei casi: sintomi, diagnosi, esami…" aria-label="Cerca nei casi" value="${esc(casesQuery)}">
      ${facets.size ? `<div class="tag-cloud" aria-label="Filtra i casi">${[...facets.entries()].sort((a, b) => a[1].localeCompare(b[1])).map(([k, l]) => `<button type="button" class="tag ${casesFilter.has(k) ? 'on' : ''}" data-cf="${esc(k)}" aria-pressed="${casesFilter.has(k)}">${esc(l)}</button>`).join('')}</div>` : ''}
      <ul class="list" id="csList"></ul>` : `
      <div class="empty"><p>Ancora nessun caso. Creane uno durante la lezione: scrivi la presentazione, scatta le foto delle slide o degli esami e allega il PDF.</p><button class="btn primary" data-act="new-case">Nuovo caso</button></div>`}
  `);
  on('[data-act="new-case"]', 'click', newCaseFlow);
  const draw = () => {
    const box = $('#csList');
    if (!box) return;
    const toks = foldAccents(casesQuery).split(/\s+/).filter(Boolean);
    const list = all.filter(s => {
      const c = s.case || {};
      for (const k of casesFilter) {
        const [t, v] = [k.slice(0, k.indexOf(':')), k.slice(k.indexOf(':') + 1)];
        if ((t === 'spec' && c.spec !== v) || (t === 'nb' && c.nbId !== v) || (t === 'ctx' && c.ctx !== v)) return false;
      }
      if (!toks.length) return true;
      const hay = foldAccents(`${s.title} ${s.md} ${c.spec || ''} ${c.who || ''} ${tagsOf(s).join(' ')}`);
      return toks.every(t => hay.includes(t));
    }).sort((a, b) => String(b.case?.date || '').localeCompare(String(a.case?.date || '')) || b.created - a.created);
    box.innerHTML = list.length ? list.map(s => {
      const nImg = imageRefs(s.md).length, nPdf = pdfsOf(s.id).length;
      const extra = [nImg ? `${nImg} ${nImg === 1 ? 'foto' : 'foto'}` : '', nPdf ? `${nPdf} PDF` : '', s.incomplete ? '⚠ incompleto' : ''].filter(Boolean);
      return `
        <li><a class="row" href="#/sec/${s.id}/read">
          <span class="row-main">
            <span class="row-title">${esc(s.title)}</span>
            <span class="row-sub">${esc([...caseMetaBits(s), ...extra].join(' · ') || 'Senza dati')}</span>
          </span>
          ${statusPill(s)}
        </a></li>`;
    }).join('') : '<li class="hint">Nessun caso corrisponde.</li>';
  };
  draw();
  $('#csQ')?.addEventListener('input', e => { casesQuery = e.target.value; draw(); });
  on('[data-cf]', 'click', e => {
    const k = e.currentTarget.dataset.cf;
    if (casesFilter.has(k)) casesFilter.delete(k); else casesFilter.add(k);
    e.currentTarget.classList.toggle('on', casesFilter.has(k));
    e.currentTarget.setAttribute('aria-pressed', casesFilter.has(k));
    draw();
  });
}

// Foto dal telefono (anche scattate al momento) o dal PC, in fondo al caso sotto “Allegati”
function chooseImageFiles() {
  return new Promise(resolve => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.multiple = true;
    input.style.display = 'none';
    input.addEventListener('change', () => { resolve([...(input.files || [])]); input.remove(); }, { once: true });
    input.addEventListener('cancel', () => { resolve([]); input.remove(); }, { once: true });
    document.body.appendChild(input);
    input.click();
  });
}
async function addPhotosTo(sec) {
  const files = await chooseImageFiles();
  if (!files.length) return false;
  const ids = [];
  for (const f of files) {
    try { ids.push((await saveImage(await compressImage(f), sec.notebookId)).id); }
    catch (err) { toast(`${f.name}: ${err.message}`, 'err'); }
  }
  if (!ids.length) return false;
  const block = ids.map(id => imageMd(id, 'Foto')).join('\n\n');
  let md = String(sec.md || '').replace(/\s+$/, '');
  if (/^##\s+Allegati\s*$/m.test(md)) {
    // dopo l’ultimo contenuto della parte “Allegati”, prima di un eventuale titolo successivo
    const lines = md.split('\n');
    const at = lines.findIndex(l => /^##\s+Allegati\s*$/.test(l));
    let end = lines.length;
    for (let i = at + 1; i < lines.length; i++) if (/^#{1,2}\s/.test(lines[i])) { end = i; break; }
    lines.splice(end, 0, '', block, '');
    md = lines.join('\n').replace(/\n{3,}/g, '\n\n');
  } else md = `${md}${md ? '\n\n' : ''}## Allegati\n\n${block}`;
  sec.md = md + '\n';
  await saveSection(sec);
  toast(ids.length === 1 ? 'Foto aggiunta' : `${ids.length} foto aggiunte`);
  return true;
}
async function addPdfTo(sec) {
  const f = await choosePdfFile();
  if (!f) return false;
  try {
    await storePdfFile(f, sec);
    toast('PDF allegato al caso');
    return true;
  } catch (err) { toast(err.message || 'Non riesco ad allegare il PDF', 'err'); return false; }
}

// Modalità Risolvi: il caso si scopre una parte alla volta; prima della diagnosi scrivi la tua ipotesi
function caseParts(md) {
  const lines = String(md || '').split('\n');
  const parts = [];
  let cur = { title: '', lines: [] };
  for (const l of lines) {
    const m = l.match(/^##\s+(.+?)\s*$/);
    if (m) { parts.push(cur); cur = { title: m[1], lines: [] }; } else cur.lines.push(l);
  }
  parts.push(cur);
  return parts.map(p => ({ title: p.title, md: p.lines.join('\n').trim() })).filter(p => p.md);
}
function modeCase(sec, body) {
  const parts = caseParts(sec.md).filter(p => !/^allegati$/i.test(p.title));
  if (!parts.length) {
    body.innerHTML = `<div class="empty"><p>Il caso è ancora vuoto: scrivilo in Modifica, una parte per titolo (Anamnesi, Esame obiettivo, Diagnosi…).</p><a class="btn primary" href="#/sec/${sec.id}/edit">Scrivi il caso</a></div>`;
    return;
  }
  const isDx = t => /diagnosi|conclusion/i.test(t) && !/differenzial/i.test(t);
  const isDdx = t => /differenzial/i.test(t);
  let shown = 1;
  let guess = '';
  let ddxGuess = '';
  const allegati = caseParts(sec.md).find(p => /^allegati$/i.test(p.title));
  const draw = () => {
    const next = parts[shown];
    const needDdx = next && isDdx(next.title) && !ddxGuess;
    const needDx = next && isDx(next.title) && !guess;
    body.innerHTML = `
      <p class="hint">Leggi una parte alla volta e ragiona prima di andare avanti. Prima della diagnosi ti chiedo la tua ipotesi.</p>
      <article class="notes case-run">${parts.slice(0, shown).map((p, i) => `
        <section class="case-part">${p.title ? `<h2>${esc(p.title)}</h2>` : ''}${renderMd(p.md)}
          ${isDdx(p.title) && ddxGuess && ddxGuess !== '—' ? `<p class="case-guess">La tua diagnosi differenziale: ${esc(ddxGuess)}</p>` : ''}
          ${isDx(p.title) && guess && guess !== '—' ? `<p class="case-guess">La tua ipotesi: ${esc(guess)}</p>` : ''}
        </section>`).join('')}</article>
      ${allegati && shown === 1 ? '<p class="hint">Le foto e i file del caso sono in fondo, in Leggi: qui li tengo nascosti per non anticipare la soluzione.</p>' : ''}
      ${next ? `
        <div class="case-next">
          ${needDdx || needDx ? `
            <label class="field"><span>${needDdx ? 'Prima di guardare: quali diagnosi metteresti in differenziale?' : 'Prima di guardare: qual è la tua diagnosi?'}</span>
              <textarea class="input" id="caseGuess" rows="2" placeholder="${needDdx ? 'Es. pericardite, IMA, dissecazione aortica' : 'Es. endocardite infettiva'}"></textarea></label>
            <div class="inline"><button class="btn primary" type="button" data-case="guess">Confronta con “${esc(next.title)}”</button><button class="btn ghost" type="button" data-case="skip">Salta e mostra</button></div>`
            : `<button class="btn primary" type="button" data-case="next">Mostra: ${esc(next.title || 'il resto')}</button>`}
          <span class="hint case-left">${parts.length - shown} ${parts.length - shown === 1 ? 'parte da scoprire' : 'parti da scoprire'}</span>
        </div>` : '<div id="gradeSlot"></div>'}`;
    hydrateImages(body);
    const notesEl = $('.notes', body);
    if (notesEl) prepareImages(notesEl, sec);
    if (!next) gradeBar(sec, $('#gradeSlot', body), { mode: 'case' });
  };
  body.addEventListener('click', e => {
    const b = e.target.closest('[data-case]');
    if (!b) return;
    const next = parts[shown];
    if (b.dataset.case === 'guess') {
      const v = $('#caseGuess', body)?.value.trim() || '';
      if (!v) { toast('Scrivi la tua ipotesi, oppure tocca Salta'); return; }
      if (isDdx(next.title)) ddxGuess = v; else guess = v;
    } else if (b.dataset.case === 'skip') {
      if (isDdx(next.title)) ddxGuess = '—'; else guess = '—';
    }
    shown = Math.min(parts.length, shown + 1);
    draw();
    $$('.case-part', body).pop()?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  });
  draw();
}

/* =====================================================================
   v3.61: Interrogazione con l’AI
   Un professore fa una domanda dagli appunti, ascolta la risposta (a voce o
   scritta), dà un voto indicativo e fa una domanda di approfondimento.
   Pensata per chi tentenna: misura quanto ci metti a partire, le pause lunghe
   e gli intercalari, e su richiesta mostra la traccia per partire.
   ===================================================================== */
const VIVA_FILLERS = /\b(e+h*m+|e+hh+|mm+h*|cioè|cioe|praticamente|diciamo|tipo|insomma|niente|allora|ecco|vabbè|cosa)\b/gi;
const vivaJson = t => { const m = String(t || '').match(/\{[\s\S]*\}/); if (!m) throw new Error('Risposta dell’AI non leggibile: riprova'); return JSON.parse(m[0]); };
const VIVA_SYS_Q = `Sei un professore universitario di medicina che interroga uno studente a un esame orale in Italia.
Ti do gli APPUNTI dello studente su un argomento. Fai UNA sola domanda aperta d’esame, come la faresti all’inizio dell’interrogazione: chiara, breve (una frase), su un punto importante degli appunti. Evita le domande già fatte che ti elenco.
Prepara anche una “traccia”: da 4 a 6 voci brevissime (2-5 parole) che una buona risposta dovrebbe toccare, in ordine logico, SENZA dare le risposte (per esempio “definizione”, “meccanismo patogenetico”, “quadro clinico”, “diagnosi”, “terapia di prima linea”).
Rispondi SOLO con JSON valido, senza altro testo: {"domanda": "...", "traccia": ["...", "..."]}`;
const VIVA_SYS_E = `Sei un professore universitario di medicina, giusto ma esigente, a un esame orale in Italia.
Ti do gli APPUNTI dello studente, la DOMANDA e la RISPOSTA dello studente, trascritta in automatico dalla voce (ignora parole storpiate, punteggiatura mancante e ripetizioni se il senso è chiaro).
Valuta solo il contenuto rispetto agli appunti e alle conoscenze mediche corrette, non lo stile.
Rispondi SOLO con JSON valido, senza altro testo:
{"voto": numero da 0 a 30 (18 è la sufficienza), "giudizio": "una frase, come la direbbe il professore", "bene": ["punti detti correttamente"], "mancava": ["punti importanti non detti"], "errori": ["affermazioni sbagliate o imprecise, con la correzione"], "approfondimento": "una domanda di approfondimento sullo stesso argomento, su un punto debole o per andare più a fondo; stringa vuota se ti chiedo di non farne", "modello": "una risposta modello di 4-7 frasi, scorrevole, come la direbbe uno studente preparato all’orale, con un ordine chiaro"}
Liste brevi (al massimo 5 voci ciascuna), in italiano.`;

// v3.62: con Gemini la risposta si registra e Gemini la trascrive (con i termini degli
// appunti) e la valuta nella stessa richiesta; inizio e pause si misurano dal suono
const VIVA_AUDIO_NOTE = `
Oltre al testo ti do l’AUDIO della risposta dello studente, in italiano. Prima trascrivilo fedelmente nel campo "trascrizione": in italiano, scrivendo correttamente i termini medici e anatomici (aiutati con l’elenco TERMINI DEGLI APPUNTI), comprese le esitazioni come “ehm” se ci sono. Poi valuta il contenuto della trascrizione. Nel JSON aggiungi quindi il campo "trascrizione".`;
const VoiceCapture = {
  async start(onLevel) {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const src = ctx.createMediaStreamSource(stream);
    const proc = ctx.createScriptProcessor(4096, 1, 1);
    // v5.13: flags = voce sì/no a ogni pezzetto di suono (per le pause e il tempo di parola della scioltezza)
    const st = { stream, ctx, src, proc, chunks: [], rate: ctx.sampleRate, first: 0, lastVoice: 0, pauses: 0, floor: 1, n: 0, flags: [], chunkSec: 4096 / ctx.sampleRate };
    proc.onaudioprocess = e => {
      const d = e.inputBuffer.getChannelData(0);
      st.chunks.push(new Float32Array(d));
      let sum = 0;
      for (let i = 0; i < d.length; i++) sum += d[i] * d[i];
      const rms = Math.sqrt(sum / d.length);
      st.n++;
      // il primo mezzo secondo dà il rumore di fondo; voce = ben sopra quel livello
      // v5.13: un silenzio “perfetto” (zero, con la riduzione del rumore) non deve alzare la soglia al massimo
      if (st.n <= 5 && rms > 0) st.floor = Math.min(st.floor, rms);
      const thr = Math.max(0.012, (st.floor >= 1 ? 0.004 : st.floor) * 3);
      const now = Date.now();
      st.flags.push(st.n > 3 && rms > thr ? 1 : 0);
      if (st.n > 3 && rms > thr) {
        if (!st.first) st.first = now;
        else if (st.lastVoice && now - st.lastVoice > 3000) st.pauses++;
        st.lastVoice = now;
      }
      if (onLevel) onLevel(Math.min(1, rms / Math.max(thr * 4, 0.05)), rms > thr);
    };
    src.connect(proc);
    proc.connect(ctx.destination);
    return st;
  },
  async stop(st) {
    try { st.proc.disconnect(); st.src.disconnect(); } catch { /* già scollegato */ }
    st.stream.getTracks().forEach(t => t.stop());
    try { await st.ctx.close(); } catch { /* già chiuso */ }
    // WAV a 16 kHz, un canale: basta per la voce e Gemini lo legge sempre
    const total = st.chunks.reduce((a, c) => a + c.length, 0);
    const all = new Float32Array(total);
    let o = 0;
    st.chunks.forEach(c => { all.set(c, o); o += c.length; });
    const ratio = st.rate / 16000;
    const len = Math.floor(total / ratio);
    const buf = new ArrayBuffer(44 + len * 2);
    const v = new DataView(buf);
    const w = (p, s) => [...s].forEach((ch, i) => v.setUint8(p + i, ch.charCodeAt(0)));
    w(0, 'RIFF'); v.setUint32(4, 36 + len * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 16000, true); v.setUint32(28, 32000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    w(36, 'data'); v.setUint32(40, len * 2, true);
    for (let i = 0; i < len; i++) {
      const a = Math.floor(i * ratio), b = Math.min(total, Math.floor((i + 1) * ratio));
      let sum = 0;
      for (let k = a; k < b; k++) sum += all[k];
      v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, sum / Math.max(1, b - a))) * 0x7fff, true);
    }
    const blob = new Blob([buf], { type: 'audio/wav' });
    const data = await new Promise(res => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1]); fr.readAsDataURL(blob); });
    return { data, seconds: len / 16000, blob, flags: st.flags, chunkSec: st.chunkSec };
  }
};
/* =====================================================================
   v3.94: Scaletta per l’orale
   Per una domanda d’esame o per una sezione: una frase d’apertura sicura e
   i punti nell’ordine in cui dirli. La propone l’AI dai tuoi appunti, la
   modifichi tu, e compare a richiesta dove rispondi a voce (Interrogazione,
   Esame orale, modalità Orale della sezione), senza fermare la trascrizione.
   Sta nella domanda d’esame o nella sezione, quindi si sincronizza.
   ===================================================================== */
const OUTLINE_SYS = `Prepari la scaletta con cui uno studente di medicina risponde A VOCE a una domanda d’esame orale, in Italia. Lo studente tende a bloccarsi all’inizio: la scaletta gli serve per partire sicuro e seguire un ordine fisso.
Usa gli APPUNTI che ti do (se ci sono); non aggiungere argomenti che non c’entrano con la domanda.
- "apertura": UNA frase sola, completa e sicura, da dire per prima (la definizione o l’inquadramento dell’argomento), al massimo 30 parole.
- "punti": 5 punti (da 4 a 6), nell’ordine logico in cui dirli. Ogni punto: un titolo breve (2-5 parole), poi i due punti, poi da 3 a 8 parole chiave da ricordare separate da virgole. Niente frasi intere, niente numerazione.
Rispondi SOLO con JSON valido: {"apertura": "...", "punti": ["Titolo: parola, parola, parola", "..."]}`;
const isExamQRec = o => !!o && o.kind === 'examq';
const outlineOf = o => (o && o.outline && (String(o.outline.open || '').trim() || (o.outline.points || []).length) ? o.outline : null);
const outlineTopic = o => (isExamQRec(o) ? o.q : o.title);
const outlineSave = o => (isExamQRec(o) ? saveLink(o) : saveSection(o));
function outlineHtml(ol) {
  const pt = p => { const i = p.indexOf(':'); return i > 0 && i < 60 ? `<b>${esc(p.slice(0, i).trim())}</b>: ${esc(p.slice(i + 1).trim())}` : esc(p); };
  return `${String(ol.open || '').trim() ? `<p class="ol-open"><span class="ol-k">Apri con</span> “${esc(ol.open.trim())}”</p>` : ''}
    ${(ol.points || []).length ? `<ol class="ol-points">${ol.points.map(p => `<li>${pt(p)}</li>`).join('')}</ol>` : ''}`;
}
async function outlineAi(owner, { signal, onWait, onModel } = {}) {
  let md = '', asked = '';
  if (isExamQRec(owner)) {
    md = eqCtx(owner).md;
    asked = eqVariants(owner).slice(0, 6).join(' • ');
  } else md = owner.md || '';
  const notes = aiText(md).trim();
  const r = await AI.generate({
    system: OUTLINE_SYS,
    text: `DOMANDA O ARGOMENTO: ${outlineTopic(owner)}${asked ? `\nCOME È STATA CHIESTA AGLI APPELLI: ${asked}` : ''}\n\n${notes ? `APPUNTI:\n${notes.slice(0, 14000)}` : 'APPUNTI: nessuno. Usa le conoscenze di un buon manuale universitario.'}`,
    maxTokens: 6000, json: true, signal, onWait, onModel, timeoutMs: 90000
  });
  const j = vivaJson(r.text);
  const points = (Array.isArray(j.punti) ? j.punti : []).map(p => String(p).replace(/^\s*(?:\d+[.)]|[-•])\s*/, '').trim()).filter(Boolean).slice(0, 8);
  if (!points.length) throw new Error('L’AI non ha restituito una scaletta leggibile: riprova.');
  return { open: String(j.apertura || '').trim(), points, fromNotes: !!notes };
}
// la finestra per scrivere, far proporre o correggere la scaletta
function outlineSheet(owner) {
  return new Promise(resolve => {
    const cur = outlineOf(owner) || { open: '', points: [] };
    const sh = openSheet(`
      <h2>Scaletta per l’orale</h2>
      <p class="sheet-sub">${esc(outlineTopic(owner))}</p>
      <label class="field"><span>Frase d’apertura <span class="muted-inline">la prima cosa che dici, sempre uguale</span></span><textarea class="input" id="olOpen" rows="2" placeholder="Es. Il cervelletto è l’organo della fossa cranica posteriore che coordina il movimento…">${esc(cur.open || '')}</textarea></label>
      <label class="field"><span>Punti, nell’ordine in cui dirli <span class="muted-inline">uno per riga; “Titolo: parole chiave”</span></span><textarea class="input" id="olPts" rows="7" placeholder="Suddivisione: archi, paleo, neocerebello&#10;Corteccia: tre strati, Purkinje&#10;…">${esc((cur.points || []).join('\n'))}</textarea></label>
      <p class="hint" id="olMsg">${AI.ready() ? 'Puoi scriverla tu, oppure farla proporre dall’AI dai tuoi appunti e poi correggerla.' : 'Scrivila tu: con la chiave dell’AI in Impostazioni può anche proporla dai tuoi appunti.'}</p>
      <div class="modal-actions">
        ${outlineOf(owner) ? '<button class="btn ghost danger" type="button" data-ol="del">Elimina</button>' : ''}
        ${AI.ready() ? `<button class="btn" type="button" data-ol="ai">✨ ${outlineOf(owner) ? 'Proponine un’altra' : `Proponi con ${AI.name()}`}</button>` : ''}
        <button class="btn ghost" type="button" data-ol="no">Annulla</button>
        <button class="btn primary" type="button" data-ol="ok">Salva</button>
      </div>`, { label: 'Scaletta per l’orale', onClose: v => { ctl.abort(); clearInterval(waitT); resolve(!!v); } });
    const op = $('#olOpen', sh.el), pts = $('#olPts', sh.el), msg = $('#olMsg', sh.el);
    let before = null;
    // v3.96: se l’AI è lenta o sovraccarica si vede cosa sta succedendo, e si può annullare
    const ctl = new AbortController();
    let waitT = 0;
    const onWait = (ms, e) => {
      clearInterval(waitT);
      const until = Date.now() + ms;
      const why = e && e.status === 429 ? 'Limite dell’AI al minuto' : 'L’AI è sovraccarica';
      const paint = () => { const left = Math.max(0, Math.ceil((until - Date.now()) / 1000)); msg.textContent = `${why}: riprovo tra ${left} s… (puoi anche scriverla tu intanto)`; if (!left) clearInterval(waitT); };
      paint(); waitT = setInterval(paint, 1000);
    };
    const onModel = m => { clearInterval(waitT); msg.textContent = `Il modello di prima non risponde: provo con “${m}”…`; };
    sh.el.addEventListener('click', async e => {
      const b = e.target.closest('[data-ol]');
      if (!b) return;
      const k = b.dataset.ol;
      if (k === 'no') sh.close(false);
      else if (k === 'undo') { if (before) { op.value = before.open; pts.value = before.pts; before = null; msg.textContent = 'Ho rimesso la tua versione.'; } }
      else if (k === 'del') { delete owner.outline; await outlineSave(owner); toast('Scaletta eliminata'); sh.close(true); }
      else if (k === 'ok') {
        const points = pts.value.split('\n').map(l => l.replace(/^\s*(?:\d+[.)]|[-•*])\s*/, '').trim()).filter(Boolean).slice(0, 24);
        const open = op.value.trim().replace(/\s*\n\s*/g, ' ');
        if (!open && !points.length) { toast('Scrivi almeno la frase d’apertura o un punto'); return; }
        owner.outline = { open, points, t: Date.now() };
        await outlineSave(owner);
        toast('Scaletta salvata');
        sh.close(true);
      } else if (k === 'ai') {
        b.disabled = true;
        const label = b.textContent;
        b.textContent = 'Preparo la scaletta…';
        try {
          msg.textContent = 'Preparo la scaletta dai tuoi appunti…';
          const o = await outlineAi(owner, { signal: ctl.signal, onWait, onModel });
          clearInterval(waitT);
          if (!sh.el.isConnected) return;
          // la tua versione resta da parte: un tocco e torna
          if (op.value.trim() || pts.value.trim()) before = { open: op.value, pts: pts.value };
          op.value = o.open;
          pts.value = o.points.join('\n');
          msg.innerHTML = `Proposta dell’AI${o.fromNotes ? ' dai tuoi appunti' : ' <b>senza appunti</b> (non c’è una sezione collegata): controllala bene'}. Correggila come vuoi, poi Salva.${before ? ' <button type="button" class="link-btn" data-ol="undo">Rimetti la mia</button>' : ''}`;
        } catch (err) { clearInterval(waitT); if (err.name !== 'AbortError' && sh.el.isConnected) msg.textContent = `${err.message || 'Non riuscito'} Puoi riprovare tra poco, o scriverla tu.`; }
        if (b.isConnected) { b.disabled = false; b.textContent = label; }
      }
    });
  });
}
// il pulsante “Scaletta” e il suo riquadro, dove rispondi a voce: si apre e si chiude sul posto,
// senza ridisegnare la pagina, così la trascrizione non si ferma
function outlinePanelHtml(owner) {
  if (!owner) return '';
  return `<div class="ol-panel" data-ol-panel>
    <button class="btn sm ghost" type="button" data-olp="toggle" aria-expanded="false">${outlineOf(owner) ? 'Scaletta' : 'Scaletta (da preparare)'}</button>
    <div class="ol-box" hidden></div>
  </div>`;
}
function bindOutlinePanel(root, owner, { onShow = () => {} } = {}) {
  const panel = $('[data-ol-panel]', root);
  if (!panel || !owner) return;
  const btn = $('[data-olp="toggle"]', panel), box = $('.ol-box', panel);
  const fill = () => {
    const ol = outlineOf(owner);
    box.innerHTML = ol ? `${outlineHtml(ol)}<p class="ol-acts"><button type="button" class="link-btn" data-olp="edit">Modifica la scaletta</button></p>` : '';
    btn.textContent = ol ? (box.hidden ? 'Scaletta' : 'Nascondi la scaletta') : 'Scaletta (da preparare)';
    btn.setAttribute('aria-expanded', String(!box.hidden));
  };
  const edit = async () => {
    const saved = await outlineSheet(owner);
    if (!panel.isConnected) return;
    if (saved && outlineOf(owner)) { box.hidden = false; onShow(); }
    if (!outlineOf(owner)) box.hidden = true;
    fill();
  };
  panel.addEventListener('click', e => {
    const b = e.target.closest('[data-olp]');
    if (!b) return;
    if (b.dataset.olp === 'edit') { edit(); return; }
    if (!outlineOf(owner)) { edit(); return; }
    box.hidden = !box.hidden;
    if (!box.hidden) onShow();
    fill();
  });
  fill();
}


/* =====================================================================
   v5.32: Popup galleggiante “Scaletta rapida” (mentre leggi o dal PDF)
   Permette di costruire la scaletta di una sezione (o di una domanda
   d’esame collegata) senza uscire dagli appunti:
   - trascinando testo selezionato col mouse direttamente nel popup (sulla
     frase d’apertura, su un punto esistente per aggiungere parole chiave,
     o nella zona “Nuovo punto”) — anche sul chip minimizzato!
   - oppure toccando “📋 Alla scaletta” dalla barra della selezione (Leggi,
     Cloze e lettore PDF, anche tra finestre di Affianca).
   ===================================================================== */
function olCleanSnippet(raw) {
  return stripMarks(stripCloze(String(raw || '')))
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[\[([^\]|]*\|)?([^\]]*)\]\]/g, '$2')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\^\[[^\]]*\]/g, '')
    .replace(/\*\*|__|`/g, '')
    .replace(/^\s*(?:#{1,6}|[-*+•◦▪]|\d+[.)])\s+/, '')
    .replace(/[\s\u00a0]+/g, ' ')
    .trim();
}
function olParseIncoming(raw) {
  const lines = String(raw || '').replace(/\r\n?/g, '\n').split('\n')
    .map(l => l.trimEnd()).filter(l => l.trim());
  if (!lines.length) return [];
  if (lines.length === 1) {
    const one = olCleanSnippet(lines[0]).replace(/:+\s*$/, '').trim();
    return one ? [one.slice(0, 220)] : [];
  }
  const firstClean = olCleanSnippet(lines[0]);
  const rest = lines.slice(1).map(l => olCleanSnippet(l).replace(/[;,.]+$/, '').trim()).filter(Boolean);
  // Se la prima riga sembra un titolo (termina con ":" o è corta con sottopunti sotto), raggruppa in "Titolo: p1, p2, p3"
  if (firstClean && rest.length && (/:\s*$/.test(lines[0].trim()) || (firstClean.length <= 56 && rest.every(x => x.length <= 70) && rest.length <= 6))) {
    const head = firstClean.replace(/:+\s*$/, '').trim();
    return [`${head}: ${rest.join(', ')}`.slice(0, 240)];
  }
  return [firstClean, ...rest].map(s => s.replace(/:+\s*$/, '').trim().slice(0, 220)).filter(Boolean).slice(0, 8);
}
function olAppendKeyword(existingPoint, addition) {
  const cur = String(existingPoint || '').trim();
  const add = olCleanSnippet(addition).replace(/^[;,:]+|[;,.]+$/g, '').trim();
  if (!add) return cur;
  if (!cur) return add.slice(0, 240);
  const hasColon = cur.includes(':');
  const sep = hasColon ? (cur.endsWith(':') ? ' ' : ', ') : ': ';
  return `${cur}${sep}${add}`.slice(0, 260);
}

const OutlineDock = {
  el: null,
  ownerKey: '',     // 'sec:<id>' | 'eq:<id>'
  minimized: false,
  pinnedIdx: -1,    // se >= 0, i testi inviati aggiungono parole chiave a questo punto
  pinnedOwner: false,
  undoStack: [],
  saveT: 0,
  pos: null,        // { left, top } se trascinata dall'utente

  keyOf(o) { return !o ? '' : isExamQRec(o) ? `eq:${o.id}` : `sec:${o.id}`; },
  resolve(key = this.ownerKey) {
    if (!key) return null;
    if (key.startsWith('eq:')) return examQs().find(x => x.id === key.slice(3)) || null;
    if (key.startsWith('sec:')) return secById(key.slice(4)) || null;
    return null;
  },
  owner() { return this.resolve(this.ownerKey); },
  isOpen() { return !!(this.el && !this.el.hidden); },

  // Cerca un OutlineDock già aperto nella finestra corrente, nella pagina principale (se siamo in Affianca) o nell'iframe Affianca
  findActive() {
    if (this.isOpen()) return this;
    if (EMBED) {
      try { if (parent.OutlineDock?.isOpen()) return parent.OutlineDock; } catch { /* cross */ }
    } else {
      try { if (Split?.frame?.contentWindow?.OutlineDock?.isOpen()) return Split.frame.contentWindow.OutlineDock; } catch { /* cross */ }
    }
    return null;
  },

  ensureData(o) {
    if (!o) return { open: '', points: [] };
    if (!o.outline || typeof o.outline !== 'object') o.outline = { open: '', points: [], t: Date.now() };
    if (!Array.isArray(o.outline.points)) o.outline.points = [];
    if (typeof o.outline.open !== 'string') o.outline.open = '';
    return o.outline;
  },
  snap(o) {
    const ol = outlineOf(o);
    return ol ? { open: String(ol.open || ''), points: [...(ol.points || [])] } : null;
  },
  pushUndo(o) {
    this.undoStack.push({ key: this.keyOf(o), snap: this.snap(o) });
    if (this.undoStack.length > 20) this.undoStack.shift();
  },
  async undo() {
    const last = this.undoStack.pop();
    if (!last) { toast('Niente da annullare nella scaletta'); return; }
    const o = this.resolve(last.key);
    if (!o) return;
    if (last.snap) o.outline = { ...last.snap, t: Date.now() };
    else delete o.outline;
    this.ownerKey = last.key;
    this.pinnedIdx = -1;
    await outlineSave(o);
    this.syncButtons();
    this.render();
    toast('Modifica alla scaletta annullata');
  },
  saveSoon(o) {
    clearTimeout(this.saveT);
    const target = o || this.owner();
    if (!target) return;
    this.saveT = setTimeout(() => this.saveNow(target), 500);
  },
  async saveNow(o) {
    clearTimeout(this.saveT);
    this.saveT = 0;
    const target = o || this.owner();
    if (!target) return;
    const ol = target.outline;
    const open = String(ol?.open || '').trim();
    const points = (ol?.points || []).map(p => String(p || '').trim()).filter(Boolean).slice(0, 24);
    if (!open && !points.length) delete target.outline;
    else target.outline = { open, points, t: Date.now() };
    await outlineSave(target);
    this.syncButtons();
  },
  syncButtons() {
    const m = location.hash.match(/^#\/sec\/([^/]+)/);
    const sec = m ? secById(m[1]) : null;
    if (!sec) return;
    const n = outlineOf(sec)?.points?.length || 0;
    $$('[data-act="ol-dock"]').forEach(b => {
      b.textContent = n ? `📋 Scaletta (${n})` : '📋 Scaletta';
      b.classList.toggle('on', this.isOpen() && this.ownerKey === `sec:${sec.id}`);
    });
  },

  build() {
    if (this.el) return;
    const el = document.createElement('aside');
    el.className = 'oldock';
    el.hidden = true;
    el.setAttribute('aria-label', 'Scaletta rapida');
    document.body.append(el);
    this.el = el;

    // Drag-and-drop testo selezionato sull'intero popup (o sul chip minimizzato)
    let dragDepth = 0;
    const clearDropHi = () => {
      el.classList.remove('drop-on');
      $$('.drop-hi', el).forEach(x => x.classList.remove('drop-hi'));
    };
    const isTextDrag = dt => !!(dt && [...(dt.types || [])].some(t => t === 'text/plain' || t === 'text/html') && ![...(dt.types || [])].includes('application/x-nb-img-move') && ![...(dt.types || [])].includes('application/x-nb-ol-row'));

    el.addEventListener('dragenter', e => {
      if (!isTextDrag(e.dataTransfer)) return;
      dragDepth++;
      el.classList.add('drop-on');
    });
    el.addEventListener('dragover', e => {
      if (e.dataTransfer && [...(e.dataTransfer.types || [])].includes('application/x-nb-ol-row')) {
        const row = e.target.closest('.oldock-row');
        if (row) { e.preventDefault(); $$('.drop-hi', el).forEach(x => x.classList.remove('drop-hi')); row.classList.add('drop-hi'); }
        return;
      }
      if (!isTextDrag(e.dataTransfer)) return;
      // Permetti il drop nativo dentro textarea/input solo se l'utente sta trascinando dentro un campo specifico? No: intercettiamo noi sulle zone
      e.preventDefault();
      try { e.dataTransfer.dropEffect = 'copy'; } catch { /* niente */ }
      el.classList.add('drop-on');
      $$('.drop-hi', el).forEach(x => x.classList.remove('drop-hi'));
      const zone = e.target.closest('[data-ol-drop]');
      if (zone) zone.classList.add('drop-hi');
    });
    el.addEventListener('dragleave', e => {
      if (!el.contains(e.relatedTarget)) { dragDepth = 0; clearDropHi(); }
    });
    el.addEventListener('drop', async e => {
      dragDepth = 0;
      const dt = e.dataTransfer;
      if (dt && [...(dt.types || [])].includes('application/x-nb-ol-row')) {
        const fromIdx = +dt.getData('application/x-nb-ol-row');
        const toRow = e.target.closest('.oldock-row');
        clearDropHi();
        if (toRow && Number.isFinite(fromIdx)) {
          e.preventDefault();
          const toIdx = +toRow.dataset.idx;
          if (fromIdx !== toIdx) await this.movePoint(fromIdx, toIdx);
        }
        return;
      }
      clearDropHi();
      if (!isTextDrag(dt)) return;
      const txt = (dt.getData('text/plain') || '').trim();
      if (!txt) return;
      e.preventDefault();
      e.stopPropagation();
      const zone = e.target.closest('[data-ol-drop]');
      const kind = zone ? zone.dataset.olDrop : 'auto';
      if (kind === 'open') {
        await this.addText(txt, { mode: 'open' });
      } else if (kind.startsWith('pt:')) {
        await this.addText(txt, { mode: 'append', targetIdx: +kind.slice(3) });
      } else if (kind === 'new') {
        await this.addText(txt, { mode: 'new' });
      } else {
        await this.addText(txt, { mode: 'auto' });
      }
    });

    // Click & input delegation
    el.addEventListener('click', async e => {
      const b = e.target.closest('[data-old]');
      if (!b) return;
      const a = b.dataset.old;
      const o = this.owner();
      if (a === 'expand') { this.minimized = false; this.render(); return; }
      if (a === 'min') { this.minimized = true; this.render(); return; }
      if (a === 'close') { this.close(); return; }
      if (a === 'undo') { await this.undo(); return; }
      if (!o) return;
      if (a === 'drill') {
        await this.saveNow(o);
        const h = isExamQRec(o) ? `#/scaletta/eq/${o.id}` : `#/scaletta/sec/${o.id}`;
        this.minimized = true;
        this.render();
        go(h);
        return;
      }
      if (a === 'seed-heads' && !isExamQRec(o)) {
        const gen = outlineFromHeadings(o.md, o.title);
        if (!gen) { toast('Nessun titolo (H2/H3) trovato in questa sezione'); return; }
        this.pushUndo(o);
        const ol = this.ensureData(o);
        if (!ol.open && gen.open) ol.open = gen.open;
        ol.points = [...ol.points, ...gen.points.filter(p => !ol.points.includes(p))].slice(0, 24);
        await this.saveNow(o);
        this.render();
        toast('Punti caricati dai titoli della sezione', '', { label: 'Annulla', fn: () => this.undo() });
        return;
      }
      if (a === 'seed-kw' && !isExamQRec(o)) {
        const gen = outlineFromKeywords(o.md, o.title);
        if (!gen) { toast('Nessuna 🔑 parola chiave trovata in questa sezione'); return; }
        this.pushUndo(o);
        const ol = this.ensureData(o);
        if (!ol.open && gen.open) ol.open = gen.open;
        ol.points = [...ol.points, ...gen.points.filter(p => !ol.points.includes(p))].slice(0, 24);
        await this.saveNow(o);
        this.render();
        toast('Punti caricati dalle parole chiave', '', { label: 'Annulla', fn: () => this.undo() });
        return;
      }
      if (a === 'ai') {
        if (!AI.ready()) { toast('Configura prima la chiave AI in Impostazioni'); return; }
        b.disabled = true;
        const lbl = b.textContent;
        b.textContent = '✨…';
        try {
          const gen = await outlineAi(o);
          this.pushUndo(o);
          o.outline = { open: gen.open, points: gen.points, t: Date.now() };
          this.pinnedIdx = -1;
          await this.saveNow(o);
          this.render();
          toast('Scaletta proposta dall’AI', '', { label: 'Annulla', fn: () => this.undo() });
        } catch (err) {
          toast(err.message || 'Errore AI', 'err');
        } finally {
          if (b.isConnected) { b.disabled = false; b.textContent = lbl; }
        }
        return;
      }
      if (a === 'add') {
        const inp = $('.oldock-add-in', el);
        const v = (inp?.value || '').trim();
        if (!v) { inp?.focus(); return; }
        inp.value = '';
        await this.addText(v, { mode: 'new' });
        $('.oldock-add-in', el)?.focus();
        return;
      }
      if (a === 'pin') {
        const idx = +b.dataset.idx;
        this.pinnedIdx = this.pinnedIdx === idx ? -1 : idx;
        this.render();
        if (this.pinnedIdx >= 0) toast(`Punto ${idx + 1} selezionato: i prossimi testi si aggiungeranno qui come parole chiave`);
        return;
      }
      if (a === 'up' || a === 'down') {
        const idx = +b.dataset.idx;
        const to = idx + (a === 'up' ? -1 : 1);
        await this.movePoint(idx, to);
        return;
      }
      if (a === 'del') {
        const idx = +b.dataset.idx;
        const ol = this.ensureData(o);
        if (idx < 0 || idx >= ol.points.length) return;
        this.pushUndo(o);
        ol.points.splice(idx, 1);
        if (this.pinnedIdx === idx) this.pinnedIdx = -1;
        else if (this.pinnedIdx > idx) this.pinnedIdx--;
        await this.saveNow(o);
        this.render();
        return;
      }
      if (a === 'follow') {
        const m = location.hash.match(/^#\/sec\/([^/]+)/);
        const curSec = m ? secById(m[1]) : null;
        if (curSec) { this.pinnedOwner = false; this.open(curSec); }
      }
    });

    el.addEventListener('change', async e => {
      if (e.target.matches('[data-old-target]')) {
        const k = e.target.value;
        const next = this.resolve(k);
        if (next) {
          await this.saveNow();
          this.ownerKey = k;
          this.pinnedIdx = -1;
          this.pinnedOwner = k.startsWith('eq:');
          this.render();
          this.syncButtons();
        }
      }
    });

    el.addEventListener('input', e => {
      const o = this.owner();
      if (!o) return;
      if (e.target.matches('[data-old-open]')) {
        const ol = this.ensureData(o);
        ol.open = e.target.value;
        this.saveSoon(o);
      } else if (e.target.matches('[data-old-pt]')) {
        const idx = +e.target.dataset.oldPt;
        const ol = this.ensureData(o);
        if (idx >= 0 && idx < ol.points.length) {
          ol.points[idx] = e.target.value;
          this.saveSoon(o);
        }
      }
    });

    el.addEventListener('keydown', e => {
      if (e.key === 'Enter' && e.target.matches('.oldock-add-in')) {
        e.preventDefault();
        $('[data-old="add"]', el)?.click();
      }
    });

    // Riordino punti tramite drag della maniglia ⋮⋮
    el.addEventListener('dragstart', e => {
      const handle = e.target.closest('.oldock-row[draggable="true"]');
      if (!handle || e.target.closest('input, textarea, button')) return;
      e.dataTransfer.setData('application/x-nb-ol-row', handle.dataset.idx);
      e.dataTransfer.effectAllowed = 'move';
      handle.classList.add('dragging');
    });
    el.addEventListener('dragend', e => {
      e.target.closest?.('.oldock-row')?.classList.remove('dragging');
      clearDropHi();
    });

    // Spostamento libero del popup trascinando l'intestazione (desktop/tablet)
    let dragWin = null;
    el.addEventListener('pointerdown', e => {
      const hd = e.target.closest('.oldock-head');
      if (!hd || e.target.closest('button, select, input') || e.button > 0) return;
      const r = el.getBoundingClientRect();
      dragWin = { id: e.pointerId, dx: e.clientX - r.left, dy: e.clientY - r.top, w: r.width, h: r.height };
      try { hd.setPointerCapture(e.pointerId); } catch { /* niente */ }
      el.classList.add('moving');
    });
    el.addEventListener('pointermove', e => {
      if (!dragWin || e.pointerId !== dragWin.id) return;
      const left = Math.max(8, Math.min(window.innerWidth - dragWin.w - 8, e.clientX - dragWin.dx));
      const top = Math.max(8, Math.min(window.innerHeight - dragWin.h - 8, e.clientY - dragWin.dy));
      this.pos = { left, top };
      this.applyPos();
    });
    const endMove = e => {
      if (!dragWin || e.pointerId !== dragWin.id) return;
      dragWin = null;
      el.classList.remove('moving');
    };
    el.addEventListener('pointerup', endMove);
    el.addEventListener('pointercancel', endMove);
    window.addEventListener('resize', () => this.applyPos());
  },

  applyPos() {
    if (!this.el || !this.pos || this.minimized || window.innerWidth < 700) {
      if (this.el) { this.el.style.left = ''; this.el.style.top = ''; this.el.style.right = ''; this.el.style.bottom = ''; }
      return;
    }
    const w = this.el.offsetWidth || 350;
    const h = this.el.offsetHeight || 420;
    const left = Math.max(8, Math.min(window.innerWidth - w - 8, this.pos.left));
    const top = Math.max(8, Math.min(window.innerHeight - h - 8, this.pos.top));
    this.el.style.left = `${Math.round(left)}px`;
    this.el.style.top = `${Math.round(top)}px`;
    this.el.style.right = 'auto';
    this.el.style.bottom = 'auto';
  },

  async movePoint(from, to) {
    const o = this.owner();
    if (!o) return;
    const ol = this.ensureData(o);
    if (from < 0 || from >= ol.points.length || to < 0 || to >= ol.points.length || from === to) return;
    this.pushUndo(o);
    const [item] = ol.points.splice(from, 1);
    ol.points.splice(to, 0, item);
    if (this.pinnedIdx === from) this.pinnedIdx = to;
    else if (from < this.pinnedIdx && to >= this.pinnedIdx) this.pinnedIdx--;
    else if (from > this.pinnedIdx && to <= this.pinnedIdx) this.pinnedIdx++;
    await this.saveNow(o);
    this.render();
  },

  async addText(rawText, { mode = 'auto', targetIdx = null, quiet = false } = {}) {
    const o = this.owner();
    if (!o) return false;
    const ol = this.ensureData(o);
    const prevSnap = this.snap(o);
    const cleanOne = olCleanSnippet(rawText);
    if (!cleanOne) return false;

    this.pushUndo(o);
    let msg = '';
    if (mode === 'open') {
      ol.open = cleanOne.slice(0, 260);
      msg = 'Frase d’apertura aggiornata nella scaletta';
    } else {
      const idx = targetIdx !== null && targetIdx >= 0 && targetIdx < ol.points.length
        ? targetIdx
        : (mode === 'auto' && this.pinnedIdx >= 0 && this.pinnedIdx < ol.points.length ? this.pinnedIdx : -1);
      if (idx >= 0) {
        ol.points[idx] = olAppendKeyword(ol.points[idx], rawText);
        msg = `Aggiunto al punto ${idx + 1} della scaletta`;
      } else {
        const items = olParseIncoming(rawText);
        if (!items.length) { this.undoStack.pop(); return false; }
        const space = Math.max(0, 24 - ol.points.length);
        if (!space) { this.undoStack.pop(); toast('La scaletta ha già 24 punti: accorpa o togli un punto', 'err'); return false; }
        const added = items.slice(0, space);
        ol.points.push(...added);
        msg = added.length === 1
          ? `Aggiunto alla scaletta (punto ${ol.points.length})`
          : `${added.length} punti aggiunti alla scaletta`;
      }
    }
    await this.saveNow(o);
    this.render();
    // Evidenzia brevemente il popup o il punto aggiunto
    this.el?.classList.remove('flash');
    void this.el?.offsetWidth;
    this.el?.classList.add('flash');
    if (!quiet) {
      toast(msg, '', { label: 'Annulla', fn: () => this.undo() });
    }
    return prevSnap !== null || true;
  },

  async send(texts, { fallbackOwner = null } = {}) {
    const list = (Array.isArray(texts) ? texts : [texts]).map(t => String(t || '').trim()).filter(Boolean);
    if (!list.length) return false;
    const active = this.findActive();
    if (active && active !== this) {
      return active.send(list, { fallbackOwner });
    }
    if (!this.isOpen() || !this.owner()) {
      const target = fallbackOwner || this.currentSec();
      if (!target) { toast('Apri una sezione per creare la sua scaletta'); return false; }
      this.open(target);
    } else if (fallbackOwner && !this.pinnedOwner && !isExamQRec(this.owner()) && this.keyOf(fallbackOwner) !== this.ownerKey) {
      // Se stavi leggendo una nuova sezione senza aver fissato una domanda d'esame, passa a quella
      this.open(fallbackOwner);
    }
    let added = 0;
    for (const t of list) {
      const ok = await this.addText(t, { mode: 'auto', quiet: list.length > 1 });
      if (ok) added++;
    }
    if (list.length > 1 && added) {
      toast(`${added} parti inviate alla scaletta`, '', { label: 'Annulla', fn: () => this.undo() });
    }
    return added > 0;
  },

  currentSec() {
    const m = location.hash.match(/^#\/sec\/([^/]+)/);
    return m ? secById(m[1]) : null;
  },

  open(owner, { minimize = false } = {}) {
    const o = owner || this.owner() || this.currentSec();
    if (!o) { toast('Apri una sezione per creare la sua scaletta'); return; }
    this.build();
    const nextKey = this.keyOf(o);
    if (nextKey !== this.ownerKey) {
      this.ownerKey = nextKey;
      this.pinnedIdx = -1;
    }
    this.minimized = !!minimize;
    this.el.hidden = false;
    this.render();
    this.syncButtons();
  },

  toggle(owner) {
    const k = owner ? this.keyOf(owner) : '';
    if (this.isOpen() && (!k || k === this.ownerKey) && !this.minimized) {
      this.close();
    } else {
      this.open(owner || this.owner() || this.currentSec(), { minimize: false });
    }
  },

  close() {
    if (!this.el) return;
    this.saveNow();
    this.el.hidden = true;
    this.pinnedIdx = -1;
    this.pinnedOwner = false;
    this.syncButtons();
  },

  onRoute() {
    if (!this.isOpen()) return;
    const sec = this.currentSec();
    if (sec && !this.pinnedOwner && !isExamQRec(this.owner()) && this.ownerKey !== `sec:${sec.id}`) {
      this.saveNow();
      this.ownerKey = `sec:${sec.id}`;
      this.pinnedIdx = -1;
    }
    this.render();
    this.syncButtons();
  },

  render() {
    if (!this.el || this.el.hidden) return;
    const o = this.owner();
    if (!o) { this.close(); return; }
    const ol = outlineOf(o) || { open: '', points: [] };
    const pts = ol.points || [];
    const n = pts.length;
    const topic = outlineTopic(o);
    const curSec = this.currentSec();
    const showFollow = !!(curSec && `sec:${curSec.id}` !== this.ownerKey);

    this.el.classList.toggle('is-min', this.minimized);
    if (this.minimized) {
      this.el.innerHTML = `
        <button type="button" class="oldock-pill" data-old="expand" data-ol-drop="auto" title="Apri la scaletta (puoi anche trascinarci testo sopra!)">
          <span>📋 Scaletta</span>
          <b>${n}</b>
        </button>`;
      this.applyPos();
      return;
    }

    // Eventuali domande d'esame collegate a questa sezione (per scegliere di costruire direttamente la loro scaletta)
    const baseSec = isExamQRec(o) ? (eqLiveSecs(o)[0] || curSec) : o;
    const linkedEqs = baseSec ? eqOfSec(baseSec.id).slice(0, 12) : [];
    const targetOpts = baseSec && linkedEqs.length
      ? `<select class="input oldock-tgt" data-old-target aria-label="Destinazione scaletta">
          <option value="sec:${baseSec.id}" ${this.ownerKey === `sec:${baseSec.id}` ? 'selected' : ''}>📄 Sezione: ${esc(baseSec.title.slice(0, 38))}</option>
          ${linkedEqs.map(q => `<option value="eq:${q.id}" ${this.ownerKey === `eq:${q.id}` ? 'selected' : ''}>🎓 Domanda: ${esc(q.q.slice(0, 40))}</option>`).join('')}
        </select>`
      : '';

    this.el.innerHTML = `
      <header class="oldock-head" title="Trascina per spostare il popup">
        <div class="oldock-title">
          <strong>📋 Scaletta</strong>
          <small>${esc(topic)}</small>
        </div>
        <div class="oldock-hacts">
          ${this.undoStack.length ? '<button type="button" class="btn sm ghost" data-old="undo" title="Annulla ultima modifica">↶</button>' : ''}
          <button type="button" class="btn sm ghost" data-old="min" title="Riduci a pulsante galleggiante" aria-label="Riduci">—</button>
          <button type="button" class="btn sm ghost" data-old="close" title="Chiudi" aria-label="Chiudi">✕</button>
        </div>
      </header>
      ${showFollow ? `<div class="oldock-follow"><span>Stai leggendo <b>${esc(curSec.title.slice(0, 32))}</b></span><button type="button" class="btn sm ghost" data-old="follow">Passa qui</button></div>` : ''}
      ${targetOpts ? `<div class="oldock-tbar">${targetOpts}</div>` : ''}
      <div class="oldock-body">
        <label class="oldock-open-box" data-ol-drop="open">
          <span>Frase d’apertura <small class="muted-inline">(trascina qui per impostarla)</small></span>
          <textarea class="input oldock-open" data-old-open rows="2" placeholder="La prima frase sicura con cui inizi all’orale…">${esc(ol.open || '')}</textarea>
        </label>
        <div class="oldock-pts-head">
          <span>Punti (${n})</span>
          ${this.pinnedIdx >= 0 ? `<small class="oldock-pin-info">🎯 Aggiungo parole chiave al punto ${this.pinnedIdx + 1}</small>` : '<small class="muted-inline">Trascina testo su un punto o sotto</small>'}
        </div>
        <ol class="oldock-list">
          ${pts.map((p, i) => `
            <li class="oldock-row${this.pinnedIdx === i ? ' is-pin' : ''}" draggable="true" data-idx="${i}" data-ol-drop="pt:${i}">
              <span class="oldock-grip" title="Trascina per spostare" aria-hidden="true">⋮⋮</span>
              <span class="oldock-num">${i + 1}.</span>
              <input class="input oldock-pt" data-old-pt="${i}" value="${esc(p)}" placeholder="Titolo: parole chiave…" aria-label="Punto ${i + 1}">
              <span class="oldock-racts">
                <button type="button" class="oldock-ib${this.pinnedIdx === i ? ' on' : ''}" data-old="pin" data-idx="${i}" title="${this.pinnedIdx === i ? 'Smetti di aggiungere parole chiave qui' : 'Fissa come punto attivo: i prossimi testi selezionati si aggiungono qui come parole chiave'}" aria-pressed="${this.pinnedIdx === i}">＋</button>
                <button type="button" class="oldock-ib" data-old="up" data-idx="${i}" ${i === 0 ? 'disabled' : ''} title="Sposta su" aria-label="Sposta su">↑</button>
                <button type="button" class="oldock-ib" data-old="down" data-idx="${i}" ${i === pts.length - 1 ? 'disabled' : ''} title="Sposta giù" aria-label="Sposta giù">↓</button>
                <button type="button" class="oldock-ib del" data-old="del" data-idx="${i}" title="Togli punto" aria-label="Togli punto">✕</button>
              </span>
            </li>`).join('')}
        </ol>
        <div class="oldock-drop" data-ol-drop="new">
          <span>＋ Trascina qui testo dagli appunti per un nuovo punto</span>
        </div>
        <div class="oldock-add">
          <input class="input oldock-add-in" placeholder="Scrivi un punto (es. Vascolarizzazione: arteria…) e premi Invio" aria-label="Aggiungi un punto alla scaletta">
          <button type="button" class="btn sm" data-old="add">＋</button>
        </div>
      </div>
      <footer class="oldock-foot">
        ${!isExamQRec(o) ? '<button type="button" class="btn sm ghost" data-old="seed-heads" title="Aggiungi i titoli H2/H3 della sezione">Dai titoli</button>' : ''}
        ${!isExamQRec(o) && typeof keywordsOf === 'function' && keywordsOf(o.md).length ? '<button type="button" class="btn sm ghost" data-old="seed-kw" title="Aggiungi dalle 🔑 parole chiave della sezione">Dalle 🔑</button>' : ''}
        ${AI.ready() ? '<button type="button" class="btn sm ghost" data-old="ai" title="Fai proporre la scaletta dall’AI">✨ AI</button>' : ''}
        <button type="button" class="btn sm primary oldock-go" data-old="drill" ${!n && !String(ol.open || '').trim() ? 'disabled' : ''}>▶ Ripeti</button>
      </footer>`;
    this.applyPos();
  },

  init() {
    window.addEventListener('hashchange', () => this.onRoute());
  }
};
window.OutlineDock = OutlineDock;

/* =====================================================================
   v4.61: Ripeti con la scaletta
   Una pagina con SOLO la scaletta, grande, per ripetere a voce seguendola.
   La scaletta può essere quella salvata (preimpostata) oppure creata sul
   momento: dai titoli degli appunti (subito, senza AI), proposta dall’AI o
   scritta da te. Un punto alla volta o tutta insieme; le parole chiave si
   possono nascondere e sbirciare con un tocco. Alla fine segni il ripasso.
   #/scaletta/sec/<sezione>[/<cartella>]  ·  #/scaletta/eq/<domanda d’esame>
   ===================================================================== */
let olDrill = null;
let olDrillOff = null;
// la scaletta “al volo” dai titoli: i paragrafi principali sono i punti, i sottotitoli
// (o le parole in grassetto) le parole chiave; la frase d’apertura è l’inizio del testo, se è breve
function outlineFromHeadings(md, topic = '') {
  const src = String(md || '').replace(/\r\n?/g, '\n');
  const { lines, list } = parseMdHeadings(src);
  const norm = t => foldAccents(String(t || '').toLowerCase()).replace(/\s+/g, ' ').trim();
  let heads = list.filter(h => !(h.level === 1 && norm(h.title) === norm(topic)));
  if (!heads.length) return null;
  let lvl = Math.min(...heads.map(h => h.level));
  let top = heads.filter(h => h.level === lvl);
  // un solo titolo grande che contiene tutto: i punti sono i suoi sottotitoli
  if (top.length === 1 && heads.some(h => h.level > lvl)) { lvl = Math.min(...heads.filter(h => h.level > lvl).map(h => h.level)); top = heads.filter(h => h.level === lvl); }
  const clean = t => stripMarks(stripCloze(String(t || ''))).replace(/\*\*|__|`|\[\[|\]\]/g, '').replace(/\s+/g, ' ').trim();
  const points = top.map(h => {
    const end = h.endLine;
    const kids = heads.filter(x => x.level === lvl + 1 && x.line > h.line && x.line < end).map(x => clean(x.title));
    let kw = kids;
    if (!kw.length) {
      const body = lines.slice(h.line + 1, end).join('\n');
      kw = [...body.matchAll(/\*\*([^*\n]{2,60}?)\*\*/g)].map(m => clean(m[1])).filter(Boolean);
      if (!kw.length) kw = [...body.matchAll(/==([^=\n]{2,60}?)(?:::[^=\n]*)?==/g)].map(m => clean(m[1])).filter(Boolean);
    }
    kw = [...new Set(kw)].slice(0, 8);
    return `${clean(h.title)}${kw.length ? `: ${kw.join(', ')}` : ''}`;
  }).filter(Boolean).slice(0, 14);
  if (!points.length) return null;
  const firstHead = list.length ? list[0].line : lines.length;
  const intro = clean(lines.slice(0, firstHead).filter(l => l.trim() && !/^\s*(?:[-*+]|\d+[.)]|\||>|!\[)/.test(l)).join(' '));
  const open = intro && intro.split(/\s+/).length <= 40 ? intro : '';
  return { open, points };
}
// v5.14: la scaletta dalle parole chiave: per ogni titolo, le parole chiave che contiene (in ordine)
function outlineFromKeywords(md, topic = '') {
  const src = String(md || '').replace(/\r\n?/g, '\n');
  const kws = typeof keywordsOf === 'function' ? keywordsOf(src) : [];
  if (!kws.length) return null;
  const { list } = parseMdHeadings(src);
  const norm = t => foldAccents(String(t || '').toLowerCase()).replace(/\s+/g, ' ').trim();
  const groups = [];
  for (const k of kws) {
    const h = list.filter(x => x.charOffset <= k.start && !(x.level === 1 && norm(x.title) === norm(topic))).pop();
    const ttl = h ? h.title : 'In generale';
    let g = groups.find(x => x.ttl === ttl);
    if (!g) { g = { ttl, kw: [] }; groups.push(g); }
    if (!g.kw.some(x => norm(x) === norm(k.text))) g.kw.push(k.text);
  }
  return { open: '', points: groups.map(g => `${g.ttl}: ${g.kw.join(', ')}`).slice(0, 30) };
}
function olDrillOwner(kind, id) {
  if (kind === 'eq') {
    const x = examQs().find(r => r.id === id);
    if (!x) return null;
    const ctx = typeof eqCtx === 'function' ? eqCtx(x) : { md: '', secIds: [] };
    const sec = ctx.secIds && ctx.secIds[0] ? secById(ctx.secIds[0]) : null;
    return { owner: x, topic: x.q, md: sec ? sec.md : ctx.md, sec, back: `#/examq/prep/${encodeURIComponent(eqSubjKey(x))}`, backLabel: 'Preparazione all’esame' };
  }
  const sec = secById(id);
  if (!sec) return null;
  return { owner: sec, topic: sec.title, md: sec.md || '', sec, back: `#/sec/${sec.id}/read`, backLabel: sec.title };
}
function viewOutlineDrill(kind, id, scopeId) {
  // ridisegnando la pagina tolgo gli ascoltatori della volta prima
  if (olDrillOff) olDrillOff();
  const offs = [];
  const off = () => { offs.splice(0).forEach(fn => { try { fn(); } catch { /* niente */ } }); if (olDrillOff === off) olDrillOff = null; };
  olDrillOff = off;
  addCleanup(off);
  const o = olDrillOwner(kind, id);
  if (!o) return notFound('Questo argomento');
  const key = `${kind}/${id}`;
  const saved = outlineOf(o.owner);
  const heads = outlineFromHeadings(o.md, o.topic);
  const kwOl = outlineFromKeywords(o.md, o.topic);
  const want = state.olSrcWant;
  state.olSrcWant = null;
  if (olDrill && olDrill.key === key && want === 'kw' && kwOl) { olDrill.src = 'kw'; olDrill.step = 0; }
  if (!olDrill || olDrill.key !== key) {
    olDrill = { key, src: want === 'kw' && kwOl ? 'kw' : saved ? 'saved' : kwOl ? 'kw' : heads ? 'heads' : '', ol: null, step: 0, mode: (olDrill && olDrill.mode) || 'step', hideKw: !!(olDrill && olDrill.hideKw), t0: Date.now(), peek: new Set() };
  }
  const st = olDrill;
  if (st.src === 'saved') st.ol = saved;
  else if (st.src === 'heads') st.ol = heads;
  else if (st.src === 'kw') st.ol = kwOl;
  if (st.src === 'kw' && !kwOl) { st.src = saved ? 'saved' : heads ? 'heads' : ''; st.ol = saved || heads; }
  if (st.src === 'saved' && !saved) { st.src = heads ? 'heads' : ''; st.ol = heads; }
  const ol = st.ol;
  const pts = ol ? ol.points || [] : [];
  const hasOpen = !!(ol && String(ol.open || '').trim());
  const total = pts.length + (hasOpen ? 1 : 0);
  if (st.mode === 'all') st.step = total;
  st.step = Math.max(0, Math.min(st.step, total));
  // le sezioni vicine, per ripetere una scaletta dopo l’altra
  let prevS = null, nextS = null;
  if (kind === 'sec' && o.sec) {
    const nb = nbById(o.sec.notebookId);
    let order = nb ? nbReadingOrder(nb) : [];
    const g = scopeId && nb ? groupsOf(nb).find(x => x.id === scopeId) : null;
    if (g) { const tree = groupTreeIds(nb, g); order = order.filter(s => tree.has(s.groupId)); }
    order = order.filter(s => s.id === o.sec.id || outlineOf(s) || /^#{1,4}\s/m.test(s.md || ''));
    const at = order.findIndex(s => s.id === o.sec.id);
    if (at > 0) prevS = order[at - 1];
    if (at >= 0 && at < order.length - 1) nextS = order[at + 1];
  }
  const scopeTail = scopeId ? `/${scopeId}` : '';
  const ptHtml = (p, i) => {
    const k = p.indexOf(':');
    const has = k > 0 && k < 80;
    const ttl = has ? p.slice(0, k).trim() : p;
    const kw = has ? p.slice(k + 1).trim() : '';
    const showKw = kw && (!st.hideKw || st.peek.has(i));
    return `<li class="old-pt${i + (hasOpen ? 1 : 0) === st.step - 1 ? ' is-new' : ''}" data-olp-i="${i}">
      <span class="old-ttl">${esc(ttl)}</span>
      ${kw ? (showKw ? `<span class="old-kw">${esc(kw)}</span>` : '<button type="button" class="old-peek" data-old-peek>sbircia le parole chiave</button>') : ''}
    </li>`;
  };
  const shownPts = Math.max(0, st.step - (hasOpen ? 1 : 0));
  const done = ol && st.step >= total;
  const srcBtn = (k, label, ok = true) => `<button type="button" class="old-sb${st.src === k ? ' on' : ''}" data-old-src="${k}" ${ok ? '' : 'disabled'} aria-pressed="${st.src === k}">${label}</button>`;
  setView(`
    <div class="back-row"><a class="back" href="${o.back}">${esc(o.backLabel)}</a></div>
    <header class="page-head">
      <div><h1>Ripeti con la scaletta</h1><p class="lede">${esc(o.topic)}</p></div>
    </header>
    ${kind === 'sec' && o.sec && state.liteHalf === o.sec.id && typeof Lite !== 'undefined' && Lite.can(o.sec) ? `<p class="callout lite-tip">🔑 <b>Mezzo ripasso</b>: di’ a voce solo i punti della scaletta, senza entrare nei dettagli. Alla fine tocca “Mezzo ripasso”: il ripasso vero torna fra ${Lite.halfDays(o.sec)} giorni.</p>` : ''}
    <div class="old-src" role="group" aria-label="Quale scaletta">
      ${srcBtn('saved', saved ? '📋 La mia scaletta' : '📋 La mia (non c’è)', !!saved)}
      ${kwOl ? srcBtn('kw', '🔑 Dalle parole chiave') : ''}
      ${srcBtn('heads', '§ Dai titoli degli appunti', !!heads)}
      ${AI.ready() ? srcBtn('ai', `✨ ${st.src === 'ai' && ol ? 'Un’altra con l’AI' : 'Creala con l’AI'}`) : ''}
      <button type="button" class="old-sb" data-old-act="write">✎ ${saved ? 'Modifica la mia' : 'Scrivila ora'}</button>
    </div>
    <p class="hint" id="oldMsg">${!ol ? (heads || saved || AI.ready() ? 'Scegli da dove prendere la scaletta.' : 'Questa sezione non ha titoli da cui ricavarla: scrivila tu con “Scrivila ora”.')
      : st.src === 'heads' ? 'Scaletta creata sul momento dai titoli (e dai sottotitoli o dalle parole in grassetto) dei tuoi appunti.'
      : st.src === 'kw' ? 'Le tue parole chiave, titolo per titolo. Con “Nascondi le parole chiave” le devi ricordare tu.'
      : st.src === 'ai' ? 'Scaletta proposta dall’AI adesso: controllala. Se ti piace, salvala come tua.'
      : 'La tua scaletta salvata.'}</p>
    ${ol ? `
      <div class="old-bar">
        <span class="seg sm" role="group" aria-label="Come mostrarla">
          <button type="button" data-old-mode="step" aria-pressed="${st.mode === 'step'}">Un punto alla volta</button>
          <button type="button" data-old-mode="all" aria-pressed="${st.mode === 'all'}">Tutta</button>
        </span>
        <label class="check old-hide"><input type="checkbox" data-old-hide ${st.hideKw ? 'checked' : ''}><span>Nascondi le parole chiave</span></label>
        <span class="old-time" id="oldTime" aria-label="Tempo">0:00</span>
        ${o.sec ? '<button type="button" class="btn sm ghost" data-old-act="notes" title="Apri gli appunti accanto per controllare">⇆ Appunti accanto</button>' : ''}
        ${typeof Fluency !== 'undefined' ? '<button type="button" class="btn sm" data-old-act="flu" title="Registra la risposta: partenza, pause lunghe, tempo di parola (e con Gemini intercalari e velocità)">🎙 Scioltezza</button>' : ''}
        ${st.src !== 'saved' ? '<button type="button" class="btn sm" data-old-act="save" title="Diventa la tua scaletta di questo argomento">Salva come mia</button>' : ''}
      </div>
      <article class="old-card" id="oldCard" tabindex="0" aria-live="polite">
        ${hasOpen ? (st.step >= 1 ? `<p class="old-open"><span class="ol-k">Apri con</span>“${esc(ol.open.trim())}”</p>` : '<p class="old-open old-wait"><span class="ol-k">Apri con</span>La tua frase d’apertura… dilla, poi tocca Avanti</p>') : ''}
        <ol class="old-pts">${pts.slice(0, shownPts).map(ptHtml).join('')}</ol>
        ${!done && showLeftPref() ? `<p class="old-left">${total - st.step === 1 ? 'Manca 1 punto' : `Mancano ${total - st.step} ${hasOpen && st.step === 0 ? 'passi' : 'punti'}`}</p>` : ''}
      </article>
      ${st.mode === 'step' ? `<div class="old-nav">
        <button type="button" class="btn" data-old-act="back" ${st.step ? '' : 'disabled'}>◂ Indietro</button>
        ${done ? '<button type="button" class="btn" data-old-act="restart">↺ Da capo</button>' : `<button type="button" class="btn primary big" data-old-act="next">${st.step === 0 ? (hasOpen ? 'Inizia: frase d’apertura' : 'Primo punto') : 'Avanti ▸'}</button>`}
      </div>
      <p class="hint old-tip">Di’ a voce quello che sai su ogni punto, poi vai avanti (anche con la barra spaziatrice o la freccia →).</p>` : ''}
      ${done && o.sec && kind === 'sec' ? '<div id="oldGrade" class="old-grade"></div>' : ''}
    ` : ''}
    ${prevS || nextS ? `<nav class="sec-pager" aria-label="Scalette vicine">
      ${prevS ? `<a class="pg pg-prev" href="#/scaletta/sec/${prevS.id}${scopeTail}"><span class="pg-k">‹ Scaletta precedente</span><span class="pg-t">${esc(prevS.title)}</span></a>` : '<span></span>'}
      ${nextS ? `<a class="pg pg-next" href="#/scaletta/sec/${nextS.id}${scopeTail}"><span class="pg-k">Scaletta successiva ›</span><span class="pg-t">${esc(nextS.title)}</span></a>` : '<span></span>'}
    </nav>` : ''}`);
  const msg = $('#oldMsg');
  const rerender = () => viewOutlineDrill(kind, id, scopeId);
  // il tempo da quando hai iniziato questo argomento
  const timeEl = $('#oldTime');
  if (timeEl) {
    const tick = () => { const s2 = Math.floor((Date.now() - st.t0) / 1000); timeEl.textContent = `${Math.floor(s2 / 60)}:${String(s2 % 60).padStart(2, '0')}`; };
    tick();
    const ti = setInterval(tick, 1000);
    offs.push(() => clearInterval(ti));
  }
  const step = d => { st.step = Math.max(0, Math.min(total, st.step + d)); rerender(); $('#oldCard')?.focus({ preventScroll: true }); $('.old-pt.is-new')?.scrollIntoView({ block: 'nearest' }); };
  const onKey = e => {
    if (!ol || st.mode !== 'step' || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable || $('#modalRoot').children.length) return;
    if (e.key === ' ' || e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); if (st.step < total) step(1); }
    else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); step(-1); }
  };
  document.addEventListener('keydown', onKey);
  offs.push(() => document.removeEventListener('keydown', onKey));
  if (done && o.sec && kind === 'sec' && $('#oldGrade')) {
    const slot = $('#oldGrade');
    slot.innerHTML = '<div id="oldGradeIn"></div>';
    gradeBar(o.sec, $('#oldGradeIn'), { mode: 'oral', lite: ['half'] });
  }
  const view = $('#view');
  const onClick = async e => {
    const pk = e.target.closest('[data-old-peek]');
    if (pk) { const li = pk.closest('[data-olp-i]'); st.peek.add(+li.dataset.olpI); rerender(); return; }
    const m = e.target.closest('[data-old-mode]');
    if (m) { st.mode = m.dataset.oldMode; if (st.mode === 'step') st.step = 0; rerender(); return; }
    const sb = e.target.closest('[data-old-src]');
    if (sb && !sb.disabled) {
      const k = sb.dataset.oldSrc;
      if (k === 'ai') {
        sb.disabled = true;
        sb.textContent = 'Preparo la scaletta…';
        if (msg) msg.textContent = 'L’AI prepara la scaletta dai tuoi appunti…';
        try {
          const r = await outlineAi(o.owner);
          if (olDrill !== st || !location.hash.startsWith('#/scaletta/')) return;
          st.src = 'ai'; st.ol = { open: r.open, points: r.points }; st.step = st.mode === 'all' ? Infinity : 0; st.peek = new Set(); st.t0 = Date.now();
          rerender();
        } catch (err) { if (msg && msg.isConnected) msg.textContent = `${err.message || 'Non riuscito'} Puoi riprovare o usare i titoli.`; if (sb.isConnected) { sb.disabled = false; sb.textContent = '✨ Creala con l’AI'; } }
        return;
      }
      st.src = k; st.step = 0; st.peek = new Set(); st.t0 = Date.now();
      rerender();
      return;
    }
    const b = e.target.closest('[data-old-act]');
    if (!b) return;
    const a = b.dataset.oldAct;
    if (a === 'next') step(1);
    else if (a === 'back') step(-1);
    else if (a === 'restart') { st.step = 0; st.peek = new Set(); st.t0 = Date.now(); rerender(); }
    else if (a === 'notes' && o.sec) Split.show({ kind: 'sec', id: o.sec.id });
    else if (a === 'flu') Fluency.start({ key: `${kind}:${id}`, title: o.topic });
    else if (a === 'write') {
      if (!saved && ol) o.owner.outline = { open: ol.open || '', points: ol.points.slice(), t: Date.now() };
      const wasDraft = !saved && ol;
      const ok = await outlineSheet(o.owner);
      if (!ok && wasDraft) delete o.owner.outline;
      if (ok && outlineOf(o.owner)) { st.src = 'saved'; st.step = 0; st.t0 = Date.now(); }
      rerender();
    } else if (a === 'save' && ol) {
      if (saved && !(await modal({ title: 'Sostituire la tua scaletta?', text: 'Hai già una scaletta salvata per questo argomento: questa prende il suo posto.', confirm: 'Sostituisci' }))) return;
      o.owner.outline = { open: String(ol.open || '').trim(), points: ol.points.slice(0, 12), t: Date.now() };
      await outlineSave(o.owner);
      st.src = 'saved';
      toast('Salvata come la tua scaletta: la ritrovi anche in Orale e nell’Interrogazione');
      rerender();
    }
  };
  view.addEventListener('click', onClick);
  offs.push(() => view.removeEventListener('click', onClick));
  const onChange = e => {
    const hd = e.target.closest('[data-old-hide]');
    if (!hd) return;
    st.hideKw = hd.checked;
    st.peek = new Set();
    rerender();
  };
  view.addEventListener('change', onChange);
  offs.push(() => view.removeEventListener('change', onChange));
}

/* =====================================================================
   v4.64: Presenta — le sezioni come diapositive (come la presentazione di XMind)
   Ogni titolo diventa una diapositiva grande, con i suoi punti che compaiono
   uno alla volta. “Spiega prima”: vedi solo il titolo, lo spieghi a voce,
   poi scopri i punti e dici com’è andata. Per non bloccarti non mostra
   quante diapositive mancano (si può attivare). Funziona per una sezione,
   per una cartella intera e per le mappe (XMind comprese).
   #/presenta/sec/<id> · #/presenta/grp/<nb>/<cartella> · #/presenta/map/<sezione>/<mappa>
   ===================================================================== */
const PRES_MAX_STEPS = 7;
const presPlain = h => { const d = document.createElement('div'); d.innerHTML = h; return d.textContent.trim(); };
let presRerender = false;
const showLeftPref = () => { try { return localStorage.getItem('nb-show-left') === '1'; } catch { return false; } };
const presInline = t => renderMd(String(t || '')).trim().replace(/^<p>([\s\S]*)<\/p>$/, '$1');
function presChunk(slide) {
  if (slide.steps.length <= PRES_MAX_STEPS) return [slide];
  const parts = [];
  for (let i = 0; i < slide.steps.length; i += PRES_MAX_STEPS) parts.push({ ...slide, key: `${slide.key}#${i}`, more: i > 0, steps: slide.steps.slice(i, i + PRES_MAX_STEPS) });
  return parts;
}
// v4.65: le diapositive delle sezioni usano gli stessi blocchi della Prima passata
// (voci, paragrafi, tabelle) e si dividono o uniscono come lì; la divisione si salva
// nella sezione (presCustom). Se non l’hai mai cambiata parte da quella della Prima passata.
const presCustomOf = (sec, reduced = false) => (reduced ? (sec.presCustomRed || null) : (sec.presCustom || sec.fpCustom || null));
const presMdOf = (sec, reduced = false) => (reduced && typeof hasEssential === 'function' && hasEssential(sec) ? extractSectionMd(sec, { reduced: true }) : String(sec?.md || ''));
const presModelOf = (sec, reduced = false) => buildFirstPassModel({ ...sec, md: presMdOf(sec, reduced), fpCustom: presCustomOf(sec, reduced) });
// v4.99: titoli scelti da te per le diapositive (sec.presTitles), legati alla prima parte della diapositiva
const presTitleKey = md => { const t = String(md || '').replace(/\s+/g, ' ').trim().slice(0, 300); let h = 5381; for (let i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0; return `t${(h >>> 0).toString(36)}`; };
const presTitlesOf = sec => (sec && sec.presTitles && typeof sec.presTitles === 'object' ? sec.presTitles : {});
const presCleanTitle = t => String(t || '').replace(/\s+/g, ' ').replace(/^[\s\-–•*:;,.]+|[\s:;,.–-]+$/g, '').replace(/\*\*|__|==/g, '').trim().slice(0, 140);
function presSlidesFromPad(sec, { withSecCrumb = false } = {}) {
  const ep = sec && sec.essPad;
  const pages = typeof essPadNonEmptyPages === 'function' ? essPadNonEmptyPages({ pages: ep?.pages }) : [];
  if (!pages.length) return [];
  const bg = ep.bg || 'lines';
  return pages.map((pg, idx) => {
    const url = typeof essPadExportSlideUrl === 'function' ? essPadExportSlideUrl(pg, bg) : '';
    const title = pages.length > 1 ? `${sec.title} · Pagina ${idx + 1}` : `${sec.title} (a mano)`;
    return {
      key: `${sec.id}|pad#${idx}`,
      secId: sec.id,
      crumbs: withSecCrumb ? [sec.title, '✍️ Appunti a mano'] : ['✍️ Essenziale a mano'],
      title: esc(title),
      more: false,
      padPage: idx,
      steps: url ? [`<img class="pres-pad-img" src="${url}" alt="Appunti a mano pagina ${idx + 1}">`] : ['<p class="hint">Pagina vuota</p>']
    };
  });
}

function presSlidesFromSec(sec, { withSecCrumb = false, reduced = false } = {}) {
  if (reduced && typeof isPadEssentialActive === 'function' && isPadEssentialActive(sec)) {
    const padSlides = presSlidesFromPad(sec, { withSecCrumb });
    if (padSlides.length) return padSlides;
  }
  const model = presModelOf(sec, reduced);
  const custom = presTitlesOf(sec);
  const seen = new Map();
  return model.chunks.map((c, ci) => {
    const first = c.atoms[0];
    let title = first.heading || sec.title;
    let path = [...first.path];
    if (c.atoms.length === 1 && (first.hasSub || first.isBoldLead) && first.label && first.label !== first.heading) {
      title = first.label;
      if (first.heading && first.heading !== sec.title) path = [...first.path, first.heading];
    } else if (!c.atoms.every(x => x.secIdx === first.secIdx)) {
      const heads = [...new Set(c.atoms.map(x => x.heading))];
      title = heads.slice(0, 2).join(' + ') + (heads.length > 2 ? ` (+${heads.length - 2})` : '');
    }
    const tk = `${path.join('›')}›${title}`;
    const n = seen.get(tk) || 0;
    seen.set(tk, n + 1);
    const tkey = presTitleKey(first.md);
    const own = custom[tkey];
    return {
      key: `${sec.id}|${tk}#${n}`, secId: sec.id, ci, a0: c.a0, a1: c.a1, tkey, autoTitle: title, ownTitle: !!own,
      crumbs: withSecCrumb ? [sec.title, ...path.filter(x => x !== sec.title)] : path.filter(x => x !== sec.title),
      // con un titolo tuo il titoletto del paragrafo resta sopra, tra le briciole
      ...(own && title !== own && !path.includes(title) && title !== sec.title ? { crumbs: [...(withSecCrumb ? [sec.title, ...path.filter(x => x !== sec.title)] : path.filter(x => x !== sec.title)), title] } : {}),
      title: esc(own || title), more: !own && n > 0,
      atoms: c.atoms.map(x => x.md),
      steps: c.atoms.map(x => renderMd(x.md))
    };
  });
}
// cambia la divisione delle diapositive di una sezione; restituisce l’atomo da cui ripartire
async function presSetCuts(sec, fn, preset = 'custom', reduced = false) {
  const model = presModelOf(sec, reduced);
  const cuts = normalizeCuts(fn(model), model.atoms.length);
  sec[reduced ? 'presCustomRed' : 'presCustom'] = { atomCount: model.atoms.length, preset, cuts };
  await saveSection(sec);
}
function presSlidesFromMap(sec, map) {
  const slides = [];
  const txt = n => `${esc(n.t || '')}${n.n ? `<small class="pres-note">${esc(n.n)}</small>` : ''}`;
  const walk = (node, crumbs) => {
    const kids = node.c || [];
    if (!kids.length) return;
    slides.push({ key: `${map.id}|${[...crumbs, node.t].join('›')}`, secId: sec.id, crumbs, title: esc(node.t || ''), steps: kids.map(k => `<ul><li>${txt(k)}${(k.c || []).length ? ` <span class="pres-more">＋${k.c.length}</span>` : ''}</li></ul>`) });
    kids.forEach(k => walk(k, [...crumbs, node.t]));
  };
  (map.sheets || []).forEach((sh, i) => walk(sh.root, (map.sheets || []).length > 1 ? [sh.title || `Foglio ${i + 1}`] : []));
  return slides.flatMap(presChunk);
}
function presSource(kind, a, b, { reduced = false } = {}) {
  const secHasEss = s => (typeof hasEssential === 'function' && hasEssential(s));
  const secExtraCount = s => (typeof hasCustomEssential === 'function' && hasCustomEssential(s) ? analyzeEssentialCoverage(s).extraCount : (typeof hasParaExtra === 'function' && hasParaExtra(s) ? analyzeSectionExtras(s).extraRoots.length : 0));
  if (kind === 'sec') {
    const sec = secById(a);
    if (!sec) return null;
    const hasExtra = secHasEss(sec);
    const extraCount = secExtraCount(sec);
    const useRed = !!(reduced && hasExtra);
    const hasPadEss = typeof isPadEssentialActive === 'function' && isPadEssentialActive(sec) && typeof essPadNonEmptyPages === 'function' && essPadNonEmptyPages({ pages: sec.essPad?.pages }).length > 0;
    return { title: sec.title, back: `#/sec/${sec.id}/read`, backLabel: sec.title, secs: [sec], slides: presSlidesFromSec(sec, { reduced: useRed }), gradeSec: sec, hasExtra: hasExtra && (!isPadEssentialActive(sec) || hasPadEss), extraCount, hasCustEss: typeof hasCustomEssential === 'function' && hasCustomEssential(sec), hasPadEss, reduced: useRed };
  }
  if (kind === 'grp') {
    const nb = nbById(a);
    const g = nb && groupsOf(nb).find(x => x.id === b);
    if (!g) return null;
    const ids = groupTreeIds(nb, g);
    const secs = nbReadingOrder(nb).filter(s => ids.has(s.groupId) && String(s.md || '').trim());
    const hasExtra = secs.some(secHasEss);
    const extraCount = secs.reduce((acc, s) => acc + secExtraCount(s), 0);
    const useRed = !!(reduced && hasExtra);
    const slides = [];
    secs.forEach(s => { const sl = presSlidesFromSec(s, { withSecCrumb: true, reduced: useRed }); if (sl.length) { sl[0].newSec = s.title; slides.push(...sl); } });
    return { title: g.name, back: `#/nb/${nb.id}/${g.id}`, backLabel: g.name, secs, slides, hasExtra, extraCount, reduced: useRed };
  }
  if (kind === 'map') {
    const sec = secById(a);
    const map = sec && mapsOf(sec).find(m => m.id === b);
    if (!map) return null;
    return { title: map.name || sec.title, back: `#/sec/${sec.id}/map`, backLabel: sec.title, secs: [sec], slides: presSlidesFromMap(sec, map), gradeSec: sec, hasExtra: false, extraCount: 0, reduced: false };
  }
  return null;
}
// le diapositive da rivedere restano nella sezione (si sincronizzano)
const presWeakOf = sec => (sec && sec.presWeak && typeof sec.presWeak === 'object' ? sec.presWeak : {});
let presState = null;
let presOff = null;
function viewPresent(kind, a, b) {
  if (presOff) presOff();
  const offs = [];
  const off = () => { offs.splice(0).forEach(fn => { try { fn(); } catch { /* niente */ } }); if (presOff === off) presOff = null; };
  presOff = off;
  addCleanup(off);
  const presArgs = [kind, a, b];
  const key = `${kind}/${a}/${b || ''}`;
  const again = presRerender;
  presRerender = false;
  if (!again || !presState || presState.key !== key) {
    // entrando (anche tornando dopo aver modificato gli appunti) rifaccio le diapositive;
    // se la sezione/cartella ha paragrafi “In più”, chiedo prima se presentare la versione ridotta o completa
    const srcFull = presSource(kind, a, b, { reduced: false });
    if (!srcFull) return notFound('Questa presentazione');
    let mode = 'show';
    try { mode = localStorage.getItem('nb-pres-mode') || 'show'; } catch { /* niente */ }
    const old = presState && presState.key === key && !presState.done && !presState.onlyWeak ? presState : null;
    let askVersion = false;
    let counts = null;
    let prefRed = false;
    if (srcFull.hasExtra) {
      const srcRed = presSource(kind, a, b, { reduced: true });
      if (srcRed && srcRed.slides.length) {
        askVersion = true;
        counts = { red: srcRed.slides.length, full: srcFull.slides.length, extraCount: srcFull.extraCount };
        prefRed = kind === 'sec' && typeof getSectionReduced === 'function' ? getSectionReduced(srcFull.secs[0]) : true;
      }
    }
    const at = old && !askVersion ? Math.max(0, srcFull.slides.findIndex(x => x.key === (old.list[old.i] || {}).key)) : 0;
    presState = {
      key, src: srcFull, all: srcFull.slides, list: srcFull.slides, i: at, step: 0, mode, phase: 'ask',
      rated: old && !askVersion ? old.rated : {}, done: false, onlyWeak: false,
      reduced: false, askVersion, counts, prefRed
    };
  }
  const P = presState;
  const src = P.src;
  document.body.classList.add('pres-on');
  offs.push(() => document.body.classList.remove('pres-on'));
  const rerender = () => { presRerender = true; viewPresent(kind, a, b); const c = $('#presCard'); if (c) c.focus({ preventScroll: true }); };
  // v5.36: schermata rapida di scelta Versione ridotta vs Versione completa
  if (P.askVersion && P.counts) {
    const { red, full, extraCount } = P.counts;
    const pickVer = useRed => {
      const nsrc = presSource(kind, a, b, { reduced: !!useRed });
      if (!nsrc) return;
      P.reduced = !!nsrc.reduced;
      P.askVersion = false;
      P.src = nsrc;
      P.all = nsrc.slides;
      P.list = nsrc.slides;
      P.i = 0;
      P.step = 0;
      P.phase = 'ask';
      P.rated = {};
      P.done = false;
      P.onlyWeak = false;
      rerender();
    };
    setView(`
      <div class="pres" id="pres">
        <div class="pres-top">
          <a class="pres-x" href="${src.back}" aria-label="Esci dalla presentazione" title="Esci (Esc)">✕</a>
          <span class="pres-name">${esc(src.title)}</span>
        </div>
        <article class="pres-card is-end pres-pick-card" id="presCard" tabindex="0">
          <div class="pres-pick">
            <h2>Quale versione vuoi presentare?</h2>
            <p class="pres-end-sub">${src.hasPadEss ? 'Questa sezione ha una <strong>Versione Essenziale scritta a mano</strong> (dal Blocco note) oltre a quella completa.' : src.hasCustEss ? 'Questa sezione ha una <strong>Versione Essenziale</strong> rielaborata oltre a quella completa.' : `${kind === 'grp' ? 'In questa cartella ci sono' : 'In questa sezione ci sono'} <strong>${extraCount === 1 ? '1 parte “In più”' : `${extraCount} parti “In più”`}</strong> (approfondimenti non indispensabili per passare l’esame).`}</p>
            <div class="pres-pick-grid">
              <button type="button" class="pres-pick-opt${P.prefRed ? ' is-pref' : ''}" data-pr-ver="reduced">
                <span class="pres-pick-ic" aria-hidden="true">${src.hasPadEss ? '✍️' : '✂️'}</span>
                <strong>${src.hasPadEss ? 'Versione essenziale (a mano)' : 'Versione essenziale'}</strong>
                <span>${red} ${src.hasPadEss ? (red === 1 ? 'pagina' : 'pagine') : (red === 1 ? 'diapositiva' : 'diapositive')} · solo l’essenziale per l’esame</span>
              </button>
              <button type="button" class="pres-pick-opt${!P.prefRed ? ' is-pref' : ''}" data-pr-ver="full">
                <span class="pres-pick-ic" aria-hidden="true">📄</span>
                <strong>Versione completa</strong>
                <span>${full} ${full === 1 ? 'diapositiva' : 'diapositive'} · inclusi tutti i paragrafi in più</span>
              </button>
            </div>
            <p class="hint">Potrai passare da una versione all’altra in qualsiasi momento dalla barra in alto. <span class="kbd-hint">(Tasti 1 / 2 · Esc per uscire)</span></p>
          </div>
        </article>
      </div>`);
    $('#pres')?.addEventListener('click', e => {
      const b = e.target.closest('[data-pr-ver]');
      if (!b) return;
      pickVer(b.dataset.prVer === 'reduced');
    });
    const onPickKey = e => {
      if ($('#modalRoot').children.length) return;
      if (e.key === 'Escape') { e.preventDefault(); go(src.back); }
      else if (e.key === '1' || e.key.toLowerCase() === 'r') { e.preventDefault(); pickVer(true); }
      else if (e.key === '2' || e.key.toLowerCase() === 'c') { e.preventDefault(); pickVer(false); }
    };
    document.addEventListener('keydown', onPickKey);
    offs.push(() => document.removeEventListener('keydown', onPickKey));
    setTimeout(() => $('[data-pr-ver]', $('#pres'))?.focus({ preventScroll: true }), 30);
    return;
  }
  const weakKeys = new Set(src.secs.flatMap(s => Object.keys(presWeakOf(s))));
  const weakInList = src.slides.filter(s => weakKeys.has(s.key));
  if (!src.slides.length) {
    setView(`<div class="back-row"><a class="back" href="${src.back}">${esc(src.backLabel)}</a></div>
      <div class="empty"><p>Non c’è niente da presentare: ${kind === 'map' ? 'la mappa ha solo il nodo centrale' : 'scrivi prima qualche appunto, meglio se diviso con dei titoli (##)'}.</p></div>`);
    document.body.classList.remove('pres-on');
    return;
  }
  const s = P.list[P.i];
  const showLeft = showLeftPref();
  const explain = P.mode === 'explain';
  const shownSteps = P.done ? 0 : explain ? (P.phase === 'check' ? s.steps.length : 0) : Math.min(P.step, s.steps.length);
  const splitOn = !!(P.split && !P.done && s.atoms);
  const secOf = s.atoms ? secById(s.secId) : null;
  const sib = d => { const k = P.all.findIndex(x => x.key === s.key); const o = P.all[k + d]; return o && o.secId === s.secId ? o : null; };
  const splitHtml = splitOn ? `
    ${s.crumbs.length ? `<p class="pres-crumbs">${s.crumbs.map(c => esc(c)).join(' › ')}</p>` : ''}
    <h2 class="pres-title">${s.title}${s.more ? ' <small>(continua)</small>' : ''}</h2>
    <div class="pres-split">
      <div class="pres-presets" role="group" aria-label="Come dividere tutta la sezione">
        <span class="hint">Tutta la sezione:</span>
        ${[['headings', 'Per titoli', 'Una diapositiva per ogni titolo'], ['auto', 'Standard', 'Gruppi di 3–4 punti'], ['items', 'Ogni voce', 'Una diapositiva per ogni voce principale']].map(([k, l, t]) => `<button type="button" class="btn sm ghost ${secOf && presCustomOf(secOf, P.reduced) && presCustomOf(secOf, P.reduced).preset === k ? 'on' : !presCustomOf(secOf || {}, P.reduced) && k === 'auto' ? 'on' : ''}" data-pr-preset="${k}" title="${t}">${l}</button>`).join('')}
        ${!P.reduced && secOf && secOf.fpCustom && secOf.presCustom ? '<button type="button" class="btn sm ghost" data-pr-preset="fp" title="Usa la stessa divisione dei blocchi della Prima passata">Come la Prima passata</button>' : ''}
      </div>
      <p class="hint">${s.atoms.length > 1 ? 'Tocca <strong>✂️ Dividi qui</strong> tra due parti per farne due diapositive (si salva nella sezione):' : 'Questa diapositiva è già una sola voce: puoi unirla a quella vicina.'}</p>
      ${s.atoms.map((md, k) => `${k > 0 ? `<button type="button" class="fp-cut-btn" data-pr-cut="${k}"><span>✂️ Dividi qui</span></button>` : ''}<div class="fp-atom-box notes">${s.steps[k]}</div>`).join('')}
      <div class="fp-split-merge-bar">
        ${sib(-1) ? '<button type="button" class="btn sm ghost" data-pr-merge="-1">🔗 Unisci con la precedente</button>' : ''}
        ${sib(1) ? '<button type="button" class="btn sm ghost" data-pr-merge="1">🔗 Unisci con la successiva</button>' : ''}
        <button type="button" class="btn sm primary" data-pr="split">Fatto</button>
      </div>
    </div>` : '';
  const slideHtml = splitOn ? splitHtml : P.done ? (() => {
    const bad = P.list.filter(x => P.rated[x.key] === 'r');
    const mid = P.list.filter(x => P.rated[x.key] === 'y');
    return `<div class="pres-end">
      <h2>Fatto!</h2>
      <p class="pres-end-sub">${P.list.length === 1 ? 'Hai ripassato 1 diapositiva' : `Hai ripassato ${P.list.length} diapositive`}${explain && Object.keys(P.rated).length ? `: ${P.list.filter(x => P.rated[x.key] === 'g').length} sapute${mid.length ? `, ${mid.length} in parte` : ''}${bad.length ? `, ${bad.length} da rivedere` : ''}` : ''}.</p>
      ${bad.length || mid.length ? `<ul class="pres-bad">${[...bad, ...mid].map(x => `<li><span class="pres-dot ${P.rated[x.key]}"></span>${x.title}</li>`).join('')}</ul>
        <button type="button" class="btn primary" data-pr="redo-bad">Ripassa solo queste (${bad.length + mid.length})</button>` : ''}
      <div class="inline pres-end-acts">
        <button type="button" class="btn" data-pr="restart">↺ Da capo</button>
        <a class="btn ghost" href="${src.back}">Torna a ${esc(src.backLabel)}</a>
      </div>
      ${src.gradeSec && !P.onlyWeak ? '<div id="presGrade" class="pres-grade"></div>' : ''}
    </div>`;
  })() : `
    ${s.newSec && P.i > 0 ? `<span class="pres-newsec">Nuova sezione</span>` : ''}
    ${s.crumbs.length ? `<p class="pres-crumbs">${s.crumbs.map(c => esc(c)).join(' › ')}</p>` : ''}
    <h2 class="pres-title${s.tkey ? ' pres-title-ed' : ''}" ${s.tkey ? 'data-pr-title tabindex="0" role="button" title="Tocca per cambiare il titolo (oppure seleziona una frase della diapositiva › Usa come titolo)"' : ''}>${s.title}${s.more ? ' <small>(continua)</small>' : ''}${s.tkey ? `<span class="pres-title-pen" aria-hidden="true">✎</span>` : ''}</h2>
    ${weakKeys.has(s.key) && !P.onlyWeak ? '<span class="pres-flag" title="L’ultima volta non lo sapevi">da rivedere</span>' : ''}
    ${explain && P.phase === 'ask' ? `<p class="pres-ask">${s.overview ? 'Quali sono le parti? Dille a voce…' : s.steps.length ? 'Spiegalo a voce come all’esame…' : 'Di’ quello che sai…'}</p>` : ''}
    <div class="pres-steps notes">${s.steps.slice(0, shownSteps).map((h, k) => `<div class="pres-step${!explain && k === shownSteps - 1 ? ' is-new' : ''}">${h}</div>`).join('')}</div>`;
  const nextLabel = P.done ? '' : explain
    ? (P.phase === 'ask' ? 'Controlla' : '')
    : (P.step < s.steps.length ? (P.step === 0 && s.steps.length ? 'Mostra' : 'Avanti') : (P.i < P.list.length - 1 ? 'Prossima diapositiva' : 'Fine'));
  setView(`
    <div class="pres" id="pres">
      <div class="pres-top">
        <a class="pres-x" href="${src.back}" aria-label="Esci dalla presentazione" title="Esci (Esc)">✕</a>
        <span class="pres-name">${esc(src.title)}${P.reduced ? ' · ridotta' : ''}${P.onlyWeak ? ' · da rivedere' : ''}</span>
        ${showLeft && !P.done ? `<span class="pres-left">${P.i + 1} / ${P.list.length}</span>` : ''}
        <span class="pres-sp"></span>
        ${src.hasExtra ? `<button type="button" class="btn sm ${P.reduced ? 'pres-red-on' : 'ghost'}" data-pr="toggle-ver" aria-pressed="${P.reduced}" title="${P.reduced ? 'Stai presentando la versione ridotta: tocca per passare a quella completa' : 'Stai presentando la versione completa: tocca per passare a quella ridotta'}">${P.reduced ? '✂️<span class="pres-btn-l"> Ridotta</span>' : '📄<span class="pres-btn-l"> Completa</span>'}</button>` : ''}
        <span class="seg sm" role="group" aria-label="Modo">
          <button type="button" data-pr-mode="show" aria-pressed="${!explain}" title="I punti compaiono uno alla volta">Presenta</button>
          <button type="button" data-pr-mode="explain" aria-pressed="${explain}" title="Vedi solo il titolo, spieghi a voce, poi controlli">Spiega prima</button>
        </span>
        ${s.atoms && !P.done ? `<button type="button" class="btn sm ${splitOn ? 'primary' : 'ghost'}" data-pr="split" aria-pressed="${splitOn}" title="Dividi questa diapositiva in più parti o uniscila alle vicine">✂️<span class="pres-btn-l"> ${splitOn ? 'Fine' : 'Dividi'}</span></button>` : ''}
        <button type="button" class="btn sm ghost" data-pr="menu" aria-label="Altre opzioni" title="Indice e opzioni">☰</button>
        ${typeof FullScreen !== 'undefined' && FullScreen.supported() ? '<button type="button" class="btn sm ghost" data-pr="fs" aria-label="Schermo intero" title="Schermo intero">⛶</button>' : ''}
      </div>
      <article class="pres-card${P.done ? ' is-end' : ''}${splitOn ? ' is-split' : ''}" id="presCard" tabindex="0" aria-live="polite">${slideHtml}</article>
      ${P.done || splitOn ? '' : `<div class="pres-nav">
        <button type="button" class="btn" data-pr="prev" ${P.i === 0 && (explain || P.step === 0) ? 'disabled' : ''} aria-label="Indietro">◂</button>
        ${explain && P.phase === 'check'
          ? `<div class="pres-rate" role="group" aria-label="Com’è andata">
              <button type="button" class="btn pr-g" data-pr-rate="g">✓ Lo sapevo</button>
              <button type="button" class="btn pr-y" data-pr-rate="y">≈ In parte</button>
              <button type="button" class="btn pr-r" data-pr-rate="r">✗ Non lo sapevo</button>
            </div>`
          : `<button type="button" class="btn primary pres-next" data-pr="next">${nextLabel} ▸</button>`}
      </div>`}
    </div>`);
  hydrateImages($('#presCard'));
  $('.pres-step.is-new')?.scrollIntoView({ block: 'nearest' });
  if (P.done && src.gradeSec && $('#presGrade')) gradeBar(src.gradeSec, $('#presGrade'), { mode: 'oral', lite: explain ? ['half'] : ['read'] });
  // v4.99: il titolo della diapositiva: scritto da te o preso da una frase selezionata
  const setSlideTitle = async (sl, t) => {
    const sec = secById(sl.secId);
    if (!sec || !sl.tkey) return;
    const next = { ...presTitlesOf(sec) };
    const v = presCleanTitle(t);
    if (v && v !== sl.autoTitle) next[sl.tkey] = v; else delete next[sl.tkey];
    if (Object.keys(next).length) sec.presTitles = next; else delete sec.presTitles;
    await saveSection(sec);
    // le diapositive si rifanno con il nuovo titolo, restando su questa
    const fresh = presSource(kind, a, b, { reduced: P.reduced });
    if (fresh) {
      const pos = P.i;
      P.src = fresh; P.all = fresh.slides;
      P.list = P.onlyWeak ? P.list.map(x => fresh.slides.find(y => y.key === x.key) || x) : fresh.slides;
      P.i = Math.min(pos, P.list.length - 1);
    }
    rerender();
    toast(v && v !== sl.autoTitle ? 'Titolo della diapositiva cambiato' : 'Titolo automatico ripristinato');
  };
  const editTitle = sl => {
    const sh = openSheet(`
      <h2>Titolo della diapositiva</h2>
      <p class="sheet-sub">Un titolo che dica il contenuto: così l’indice (☰) diventa una scaletta. Puoi anche selezionare una frase nella diapositiva e toccare <b>Usa come titolo</b>.</p>
      <input class="input" id="prTitleIn" value="${esc(presPlain(sl.title))}" maxlength="140" autocomplete="off">
      <p class="hint">Automatico: ${esc(sl.autoTitle)}</p>
      <div class="modal-actions">
        ${sl.ownTitle ? '<button class="btn ghost" type="button" data-prt="auto">Ripristina automatico</button>' : ''}
        <button class="btn ghost" type="button" data-prt="no">Annulla</button>
        <button class="btn primary" type="button" data-prt="ok">Salva</button>
      </div>`, { label: 'Titolo della diapositiva' });
    const inp = $('#prTitleIn', sh.el);
    setTimeout(() => { inp.focus(); inp.select(); }, 50);
    const done = async k => { sh.close(); if (k === 'ok') await setSlideTitle(sl, inp.value); if (k === 'auto') await setSlideTitle(sl, ''); };
    sh.el.addEventListener('click', e => { const b = e.target.closest('[data-prt]'); if (b) done(b.dataset.prt); });
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); done('ok'); } });
  };
  const titleEl = $('[data-pr-title]');
  if (titleEl) {
    titleEl.addEventListener('click', e => { e.stopPropagation(); editTitle(s); });
    titleEl.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); editTitle(s); } });
  }
  // selezioni una frase della diapositiva: compare “Usa come titolo”
  if (s.tkey && !P.done && !splitOn) {
    let selBtn = null;
    const hideSel = () => { selBtn?.remove(); selBtn = null; };
    const onSel = () => {
      const card2 = $('#presCard');
      const sel = getSelection();
      const txt = sel && String(sel).trim();
      if (!card2 || !txt || txt.length < 2 || !sel.rangeCount || !card2.contains(sel.anchorNode) || !$('.pres-steps', card2)?.contains(sel.anchorNode)) { hideSel(); return; }
      const r = sel.getRangeAt(0).getBoundingClientRect();
      if (!selBtn) {
        selBtn = document.createElement('button');
        selBtn.type = 'button';
        selBtn.className = 'btn sm primary pres-seltitle';
        selBtn.textContent = '🏷 Usa come titolo';
        selBtn.addEventListener('pointerdown', e => e.preventDefault());
        selBtn.addEventListener('click', async e => {
          e.preventDefault(); e.stopPropagation();
          const t = String(getSelection() || '').trim();
          hideSel();
          getSelection().removeAllRanges();
          if (t) await setSlideTitle(s, t);
        });
        document.body.appendChild(selBtn);
      }
      const top = Math.min(innerHeight - 50, r.bottom + 10);
      selBtn.style.top = `${top}px`;
      selBtn.style.left = `${Math.max(8, Math.min(innerWidth - 190, r.left + r.width / 2 - 85))}px`;
    };
    let selT = 0;
    const onSelSoon = () => { clearTimeout(selT); selT = setTimeout(onSel, 180); };
    document.addEventListener('selectionchange', onSelSoon);
    offs.push(() => { document.removeEventListener('selectionchange', onSelSoon); clearTimeout(selT); hideSel(); });
  }
  const goSlide = i => { P.i = Math.max(0, Math.min(P.list.length - 1, i)); P.step = 0; P.phase = 'ask'; $('#presCard') && ($('#presCard').scrollTop = 0); rerender(); };
  const finish = () => { P.done = true; rerender(); };
  const next = () => {
    if (P.done) return;
    const cs = P.list[P.i];
    if (explain) {
      if (P.phase === 'ask') { P.phase = 'check'; rerender(); }
      return; // nel controllo si va avanti dicendo com’è andata
    }
    if (P.step < cs.steps.length) { P.step++; rerender(); return; }
    if (P.i < P.list.length - 1) goSlide(P.i + 1); else finish();
  };
  const prev = () => {
    if (P.done) return;
    if (!explain && P.step > 0) { P.step--; rerender(); return; }
    if (explain && P.phase === 'check') { P.phase = 'ask'; rerender(); return; }
    if (P.i > 0) { goSlide(P.i - 1); if (!explain) { P.step = P.list[P.i].steps.length; rerender(); } }
  };
  const rate = async r => {
    const cs = P.list[P.i];
    P.rated[cs.key] = r;
    const sec = secById(cs.secId);
    if (sec) {
      const w = { ...presWeakOf(sec) };
      if (r === 'g') delete w[cs.key]; else w[cs.key] = { r, t: Date.now() };
      const changed = JSON.stringify(w) !== JSON.stringify(presWeakOf(sec));
      if (changed) { sec.presWeak = w; saveSection(sec); }
    }
    if (P.i < P.list.length - 1) goSlide(P.i + 1); else finish();
  };
  const card = $('#presCard');
  // un tocco sulla diapositiva va avanti (non su link, pulsanti e immagini)
  card.addEventListener('click', e => {
    if (P.done || splitOn || e.target.closest('a, button, input, img, .cz, mark, summary, .html-embed') || String(getSelection() || '').trim()) return;
    if (explain && P.phase === 'check') return;
    next();
  });
  // scorrere col dito: a sinistra avanti, a destra indietro
  let sw = null;
  card.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') sw = { x: e.clientX, y: e.clientY, t: Date.now() }; });
  card.addEventListener('pointerup', e => {
    if (!sw || e.pointerType !== 'touch') return;
    const dx = e.clientX - sw.x, dy = e.clientY - sw.y;
    const fast = Date.now() - sw.t < 600;
    sw = null;
    if (fast && Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      if (dx < 0) { if (explain && P.phase === 'ask') next(); else if (!explain) next(); }
      else prev();
    }
  });
  const onKey = e => {
    if (splitOn && e.key !== 'Escape') return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable || $('#modalRoot').children.length) return;
    if (e.key === ' ' || e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === 'Enter') {
      e.preventDefault();
      if (explain && P.phase === 'check') return;
      next();
    } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); prev(); }
    else if (e.key === 'Escape') { e.preventDefault(); go(src.back); }
    else if (explain && P.phase === 'check' && ['1', '2', '3'].includes(e.key)) rate(['g', 'y', 'r'][+e.key - 1]);
  };
  document.addEventListener('keydown', onKey);
  offs.push(() => document.removeEventListener('keydown', onKey));
  const pres = $('#pres');
  pres.addEventListener('click', async e => {
    const m = e.target.closest('[data-pr-mode]');
    if (m) {
      P.mode = m.dataset.prMode;
      try { localStorage.setItem('nb-pres-mode', P.mode); } catch { /* niente */ }
      P.step = 0; P.phase = 'ask';
      rerender();
      return;
    }
    const r = e.target.closest('[data-pr-rate]');
    if (r) { rate(r.dataset.prRate); return; }
    const cut = e.target.closest('[data-pr-cut]');
    const mg = e.target.closest('[data-pr-merge]');
    const ps = e.target.closest('[data-pr-preset]');
    if ((cut || mg || ps) && secOf) {
      let target = s.a0;
      if (cut) { const at = s.a0 + +cut.dataset.prCut; await presSetCuts(secOf, m => [...m.cuts, at], 'custom', P.reduced); toast('Diapositiva divisa in due'); }
      else if (mg) {
        const o = sib(+mg.dataset.prMerge);
        if (!o) return;
        const cutAtom = +mg.dataset.prMerge < 0 ? s.a0 : o.a0;
        target = Math.min(s.a0, o.a0);
        await presSetCuts(secOf, m => m.cuts.filter(c => c !== cutAtom), 'custom', P.reduced);
        toast('Diapositive unite');
      } else {
        const pk = ps.dataset.prPreset;
        if (pk === 'fp' && !P.reduced) { secOf.presCustom = { ...secOf.fpCustom }; await saveSection(secOf); }
        else await presSetCuts(secOf, m => computePresetCuts(m.atoms, pk), pk, P.reduced);
        toast(pk === 'fp' ? 'Divisione come nella Prima passata' : `Divisione: ${({ headings: 'per titoli', auto: 'standard', items: 'ogni voce' })[pk]}`);
      }
      // rifaccio le diapositive e resto sullo stesso punto della sezione
      const nsrc = presSource(...presArgs, { reduced: P.reduced });
      if (!nsrc) return;
      P.src = nsrc;
      P.all = nsrc.slides;
      if (P.onlyWeak) { const keep = new Set(P.list.map(x => x.key)); P.list = P.all.filter(x => keep.has(x.key) || (x.secId === secOf.id && x.a0 <= target && target <= x.a1)); }
      else P.list = P.all;
      P.i = Math.max(0, P.list.findIndex(x => x.secId === secOf.id && x.a0 <= target && target <= x.a1));
      P.step = 0; P.phase = 'ask';
      rerender();
      return;
    }
    const b = e.target.closest('[data-pr]');
    if (!b || b.disabled) return;
    const k = b.dataset.pr;
    const switchVersion = useRed => {
      const nsrc = presSource(...presArgs, { reduced: !!useRed });
      if (!nsrc || !nsrc.slides.length) { toast('Nessuna diapositiva in questa versione', 'err'); return; }
      const curKey = (P.list[P.i] || {}).key || '';
      P.reduced = !!nsrc.reduced;
      P.src = nsrc;
      P.all = nsrc.slides;
      P.list = nsrc.slides;
      P.onlyWeak = false;
      P.done = false;
      P.split = false;
      const keepIdx = curKey ? nsrc.slides.findIndex(x => x.key === curKey) : -1;
      P.i = keepIdx >= 0 ? keepIdx : 0;
      P.step = 0;
      P.phase = 'ask';
      rerender();
      toast(P.reduced ? `✂️ Versione ridotta (${nsrc.slides.length} diapositive)` : `📄 Versione completa (${nsrc.slides.length} diapositive)`);
    };
    if (k === 'toggle-ver') { switchVersion(!P.reduced); return; }
    if (k === 'split') { P.split = !P.split; rerender(); return; }
    if (k === 'next') next();
    else if (k === 'prev') prev();
    else if (k === 'fs') FullScreen.toggle();
    else if (k === 'restart') { P.list = P.all; P.onlyWeak = false; P.rated = {}; P.done = false; goSlide(0); }
    else if (k === 'redo-bad') {
      const again = P.list.filter(x => P.rated[x.key] === 'r' || P.rated[x.key] === 'y');
      if (!again.length) return;
      P.list = again; P.onlyWeak = true; P.rated = {}; P.done = false; P.mode = 'explain'; goSlide(0);
    } else if (k === 'menu') {
      const opts = [
        { key: 'toc', label: '☰ Vai a una diapositiva…' },
        ...(src.hasExtra ? [{ key: 'ver', label: P.reduced ? '📄 Passa alla versione completa' : '✂️ Passa alla versione ridotta' }] : []),
        ...(weakInList.length && !P.onlyWeak ? [{ key: 'weak', label: `Solo quelle da rivedere (${weakInList.length})` }] : []),
        ...(P.onlyWeak ? [{ key: 'all', label: 'Torna a tutte le diapositive' }] : []),
        { key: 'left', label: showLeft ? 'Nascondi quante ne mancano' : 'Mostra quante ne mancano' },
        ...(src.secs.length === 1 ? [{ key: 'notes', label: '⇆ Apri gli appunti accanto' }] : []),
        { key: 'restart', label: '↺ Ricomincia da capo' }
      ];
      const ch = await actionSheet('Presentazione', opts);
      if (!ch) return;
      if (ch === 'ver') { switchVersion(!P.reduced); return; }
      if (ch === 'toc') {
        const to = await actionSheet('Vai a…', P.list.map((x, i) => ({ key: String(i), label: `${x.crumbs.length ? `${x.crumbs[x.crumbs.length - 1]} › ` : ''}${presPlain(x.title)}${x.more ? ' (continua)' : ''}` })));
        if (to !== null && to !== undefined && to !== '') { P.done = false; goSlide(+to); }
      } else if (ch === 'weak') { P.list = weakInList; P.onlyWeak = true; P.rated = {}; P.done = false; P.mode = 'explain'; goSlide(0); }
      else if (ch === 'all') { P.list = P.all; P.onlyWeak = false; P.done = false; goSlide(0); }
      else if (ch === 'left') { try { localStorage.setItem('nb-show-left', showLeft ? '0' : '1'); } catch { /* niente */ } rerender(); }
      else if (ch === 'notes') Split.show({ kind: 'sec', id: src.secs[0].id });
      else if (ch === 'restart') { P.list = P.all; P.onlyWeak = false; P.rated = {}; P.done = false; goSlide(0); }
    }
  });
  setTimeout(() => $('#presCard')?.focus({ preventScroll: true }), 30);
}

const vivaState = { setup: { n: 3, follow: 1, voice: true, asr: '' }, s: null };
function vivaScope(kind, id) {
  if (kind === 'sec') { const s = secById(id); return s ? { title: s.title, secs: [s] } : null; }
  if (kind === 'grp') {
    for (const nb of state.notebooks) {
      const g = groupsOf(nb).find(x => x.id === id);
      if (g) { const tree = groupTreeIds(nb, g); return { title: g.name, secs: secsOf(nb.id).filter(s => tree.has(s.groupId)) }; }
    }
    return null;
  }
  if (kind === 'nb') { const nb = nbById(id); return nb ? { title: nb.name, secs: secsOf(nb.id) } : null; }
  // v3.85: esame orale con le domande vere (una materia intera o una sola domanda)
  if (kind === 'exam') { let key = id || ''; try { key = decodeURIComponent(key); } catch { /* è già a posto */ } return eqOfSubj(key).length ? { title: eqSubjLabel(key), exam: true, key } : null; }
  if (kind === 'examq') { const x = examQs().find(r => r.id === id); return x ? { title: eqSubjLabel(eqSubjKey(x)), exam: true, key: eqSubjKey(x), one: x } : null; }
  return null;
}
function viewViva(kind, id) {
  const st = vivaState;
  if (!kind) return vivaPicker();
  const sc = vivaScope(kind, id);
  if (!sc) return notFound('Questo argomento');
  const usable = (sc.secs || []).filter(s => aiText(s.md || '').length > 150);
  if (!st.s || st.s.key !== `${kind}/${id}`) st.s = null;
  if (!AI.ready()) {
    setView(`<header class="page-head"><div><h1>Interrogazione</h1><p class="lede">${esc(sc.title)}</p></div></header>
      <div class="empty"><p>L’interrogazione usa l’AI (Gemini o Claude) per fare le domande e valutare le risposte. Aggiungi la chiave in Impostazioni → Intelligenza artificiale: con Gemini è gratuita.</p><a class="btn primary" href="#/settings">Vai alle impostazioni</a></div>`);
    return;
  }
  if (sc.exam) { if (!st.s) return vivaSetupExam(kind, id, sc); vivaRender(); return; }
  if (!usable.length) {
    setView(`<header class="page-head"><div><h1>Interrogazione</h1><p class="lede">${esc(sc.title)}</p></div></header><div class="empty"><p>Qui non ci sono ancora appunti abbastanza lunghi da cui fare domande.</p></div>`);
    return;
  }
  if (!st.s) return vivaSetup(kind, id, sc, usable);
  vivaRender();
}
function vivaPicker() {
  const nbs = state.notebooks.filter(n => !n.kind && secsOf(n.id).length);
  setView(`
    <header class="page-head"><div><h1>Interrogazione</h1><p class="lede">Un professore (l’AI) ti fa domande dai tuoi appunti, ascolta la risposta a voce, ti dà un voto indicativo e fa l’approfondimento, come all’orale.</p></div></header>
    ${nbs.length ? `<ul class="list">${nbs.map(nb => `<li><a class="row" href="#/viva/nb/${nb.id}"><span class="row-main"><span class="row-title">${esc(nb.name)}</span><span class="row-sub">${secsOf(nb.id).length} sezioni${topGroups(nb).length ? ` · ${topGroups(nb).length} cartelle: puoi anche scegliere una cartella o una sezione dalla sua pagina (pulsante Interrogami)` : ''}</span></span></a></li>`).join('')}</ul>` : '<div class="empty"><p>Crea prima un notebook con degli appunti.</p></div>'}`);
}
function vivaSetup(kind, id, sc, usable) {
  const su = vivaState.setup;
  setView(`
    <header class="page-head"><div><h1>Interrogazione</h1><p class="lede">${esc(sc.title)} · ${usable.length} ${usable.length === 1 ? 'sezione' : 'sezioni'} da cui fare domande</p></div></header>
    <div class="viva-card">
      <p>Il professore ti fa una domanda presa dai tuoi appunti${su.voice ? ' e la legge ad alta voce' : ''}. Rispondi a voce (o scrivendo), poi tocca <b>Ho finito</b>: ricevi un voto indicativo, cosa mancava e una risposta modello, e poi una domanda di approfondimento.</p>
      <p class="hint">Se tendi a bloccarti: parti sempre da una frase sicura (“La … è …”), poi segui un ordine fisso (definizione, cause, meccanismo, clinica, diagnosi, terapia). Se non ti viene niente, “Aiutami a partire” mostra la traccia dei punti da toccare.</p>
      <div class="grid2">
        <label class="field"><span>Domande principali</span><select class="input" id="vvN">${[1, 2, 3, 5, 8].map(n => `<option ${su.n === n ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
        <label class="field"><span>Approfondimenti per domanda</span><select class="input" id="vvF">${[0, 1, 2].map(n => `<option ${su.follow === n ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      </div>
      <label class="check"><input type="checkbox" id="vvVoice" ${su.voice ? 'checked' : ''}><span>Leggi le domande ad alta voce</span></label>
      ${S().geminiKey.trim() ? `<label class="field"><span>Riconoscimento della voce (in italiano)</span><select class="input" id="vvAsr">
        <option value="gemini" ${(su.asr || 'gemini') === 'gemini' ? 'selected' : ''}>Gemini: più preciso con i termini medici (la risposta si legge dopo)</option>
        ${SpeechRec ? `<option value="chrome" ${su.asr === 'chrome' ? 'selected' : ''}>Chrome: la risposta si scrive mentre parli</option>` : ''}
      </select></label>` : ''}
      ${SpeechRec ? '' : '<p class="hint warn-hint">Questo browser non trascrive la voce: risponderai scrivendo. Con Chrome sul tablet o sul telefono puoi rispondere a voce.</p>'}
      <div class="actions"><button class="btn primary big" type="button" data-act="vv-start">Inizia l’interrogazione</button></div>
    </div>`);
  on('[data-act="vv-start"]', 'click', () => {
    su.n = +$('#vvN').value; su.follow = +$('#vvF').value; su.voice = $('#vvVoice').checked;
    su.asr = $('#vvAsr') ? $('#vvAsr').value : 'chrome';
    vivaState.s = { key: `${kind}/${id}`, title: sc.title, pool: shuffle(usable.map(s => s.id)), asked: [], items: [], qi: 0, phase: 'ask', cur: null };
    vivaNext();
  });
}
/* ---------- v3.85: esame orale con le domande vere ---------- */
const VIVA_SYS_EXQ = `Sei il professore universitario di medicina che interroga all’esame orale, in Italia. Ti do le domande estratte per questo esame: per ciascuna l’argomento, la parte del programma e come l’hanno raccontata gli studenti dopo gli appelli veri.
Per ciascuna, nello stesso ordine, formula la domanda come la faresti tu all’orale: una frase sola, naturale e diretta (per esempio “Mi parli della…”, “Come è organizzata…”), fedele all’argomento e al modo in cui è stata chiesta davvero, senza aggiungere argomenti diversi.
Prepara anche una “traccia”: da 4 a 6 voci brevissime (2-5 parole) che una buona risposta dovrebbe toccare, in ordine logico, SENZA dare le risposte.
Rispondi SOLO con JSON valido, senza altro testo: {"domande": [{"domanda": "...", "traccia": ["...", "..."]}]}`;
// gli appunti su cui il professore valuta: le sezioni collegate (o trovate dal titolo) e la traccia salvata
function eqCtx(x) {
  const g = eqGuessSecs(x, 2);
  let md = g.secs.map(s => `## ${s.title}\n${s.md || ''}`).join('\n\n');
  if (x.a) md += `\n\n## Traccia di risposta salvata\n${x.a}`;
  return { title: g.secs[0]?.title || '', md, secIds: g.secs.map(s => s.id) };
}
// di chi è la scaletta: della domanda d’esame, se c’è, altrimenti della sezione
function vivaOutlineOwner(c) {
  return (c.eqId && examQs().find(r => r.id === c.eqId)) || (c.secId && secById(c.secId)) || null;
}
function vivaCtx(c) {
  if (c.ctx) return c.ctx;
  const sec = secById(c.secId);
  return { title: sec ? sec.title : '', md: sec ? sec.md : '', secIds: sec ? [sec.id] : [] };
}
const vivaTotal = s => (s.exam ? s.exam.items.length : vivaState.setup.n);
const eqDefaultAsk = it => it.asked || `Mi parli di questo argomento: ${it.x.q}`;
function vivaSetupExam(kind, id, sc) {
  const su = vivaState.setup;
  const key = sc.key;
  const st = eqStructOf(key);
  const pend = vivaState.pendingExam && vivaState.pendingExam.key === key && !sc.one ? vivaState.pendingExam : null;
  const reals = eqRealExams(key).filter(e => e.items.length > 1);
  const typ = eqTypicalCount(key);
  const nStruct = st ? st.parts.reduce((a, p) => a + p.n, 0) : typ.n;
  setView(`
    <div class="back-row"><a class="back" href="${sc.one ? `#/examq/prep/${encodeURIComponent(key)}` : '#/examq'}">${sc.one ? 'Preparazione all’esame' : 'Domande d’esame'}</a></div>
    <header class="page-head"><div><h1>Esame orale</h1><p class="lede">${esc(sc.title)}${st?.prof ? ` · come ${esc(st.prof)}` : ''}</p></div></header>
    <div class="viva-card">
      <p>${sc.one ? `Il professore ti fa questa domanda d’esame: <b>${esc(sc.one.q)}</b>.` : 'Il professore ti fa le domande uscite davvero agli appelli, come all’esame.'} Rispondi a voce, poi tocca <b>Ho finito</b>: voto indicativo, cosa mancava, risposta modello e, se vuoi, l’approfondimento. Alla fine hai il voto dell’esame e cosa ripassare.</p>
      <p class="hint">Valuta sui tuoi appunti: le sezioni collegate alla domanda o, se non ne ha, quelle con il titolo più simile. Senza appunti, sulle conoscenze mediche standard.</p>
      ${sc.one ? '' : pend ? `<p class="hint"><b>${pend.items.length} domande</b>: quelle della ${pend.real ? 'simulazione dall’appello vero' : 'simulazione'} che avevi aperto.</p>` : `
        <div class="field"><span class="lbl">Domande</span>
          <label class="check"><input type="radio" name="vxSrc" value="struct" checked><span>${st ? `Con la struttura dell’esame: ${st.parts.map(p => `${esc(p.name)} (${p.n})`).join(', ')}` : `Da tutto il programma, ${nStruct} come negli esami raccolti (puoi impostare la struttura da Domande d’esame)`}</span></label>
          ${reals.length ? `<label class="check"><input type="radio" name="vxSrc" value="real"><span>Un appello vero, con le domande fatte a uno studente (${reals.length} raccolti)</span></label>` : ''}
        </div>`}
      <div class="grid2">
        <label class="field"><span>Approfondimenti per domanda</span><select class="input" id="vvF">${[0, 1, 2].map(n => `<option ${su.follow === n ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      </div>
      <label class="check"><input type="checkbox" id="vvVoice" ${su.voice ? 'checked' : ''}><span>Leggi le domande ad alta voce</span></label>
      ${S().geminiKey.trim() ? `<label class="field"><span>Riconoscimento della voce (in italiano)</span><select class="input" id="vvAsr">
        <option value="gemini" ${(su.asr || 'gemini') === 'gemini' ? 'selected' : ''}>Gemini: più preciso con i termini medici (la risposta si legge dopo)</option>
        ${SpeechRec ? `<option value="chrome" ${su.asr === 'chrome' ? 'selected' : ''}>Chrome: la risposta si scrive mentre parli</option>` : ''}
      </select></label>` : ''}
      ${SpeechRec ? '' : '<p class="hint warn-hint">Questo browser non trascrive la voce: risponderai scrivendo. Con Chrome sul tablet o sul telefono puoi rispondere a voce.</p>'}
      <div class="actions"><button class="btn primary big" type="button" data-act="vx-start">Inizia l’esame</button></div>
    </div>`);
  on('[data-act="vx-start"]', 'click', () => {
    su.follow = +$('#vvF').value; su.voice = $('#vvVoice').checked;
    su.asr = $('#vvAsr') ? $('#vvAsr').value : 'chrome';
    let items, real = false, title = '';
    if (sc.one) items = [{ x: sc.one, part: eqCat(sc.one) !== 'Senza categoria' ? eqCat(sc.one) : '' }];
    else if (pend) { items = pend.items; real = pend.real; title = pend.title; }
    else if ($('input[name="vxSrc"]:checked')?.value === 'real' && reals.length) {
      const e = reals[Math.floor(Math.random() * reals.length)];
      real = true; title = `Appello del ${eqDateIt(e.date)}, raccontato da ${e.src}`;
      items = e.items.map(i => ({ x: i.x, part: eqCat(i.x) !== 'Senza categoria' ? eqCat(i.x) : '', asked: i.text }));
    } else items = eqDrawExam(key).items;
    if (!items.length) { toast('Non riesco a comporre un esame con queste domande'); return; }
    // senza struttura la “parte” è la macro-categoria della domanda
    const catOf = x => (eqCat(x) !== 'Senza categoria' ? eqCat(x) : '');
    items = items.map(it => ({ ...it, part: !st || !it.part || it.part === 'Domande' ? catOf(it.x) : it.part }));
    vivaState.pendingExam = null;
    vivaState.s = { key: `${kind}/${id}`, title: sc.one ? sc.one.q : `${sc.title}${title ? ` · ${title}` : ''}`, exam: { key, items, real, prof: st?.prof || '', notes: st?.notes || '', label: sc.title, one: !!sc.one }, pool: [], asked: [], items: [], qi: 0, phase: 'ask', cur: null };
    vivaNext();
  });
}
async function vivaExamQuestions(ex) {
  try {
    const text = `MATERIA: ${ex.label}${ex.prof ? ` (docente: ${ex.prof})` : ''}${ex.notes ? `\nNOTE SULL’ESAME: ${ex.notes}` : ''}\n\nDOMANDE:\n${ex.items.map((it, i) => {
      const vars = eqVariants(it.x).filter(v => foldAccents(v) !== foldAccents(it.x.q)).slice(0, 4);
      return `${i + 1}. Argomento: ${it.x.q}${it.part ? ` · Parte: ${it.part}` : ''}${vars.length ? ` · Raccontata come: ${vars.join(' | ')}` : ''}${it.asked ? ` · Questa volta chiesta così: ${it.asked}` : ''}`;
    }).join('\n')}`;
    const r = await AI.generate({ system: VIVA_SYS_EXQ, text, maxTokens: 2500 });
    const j = vivaJson(r.text);
    return Array.isArray(j.domande) ? j.domande : [];
  } catch (err) {
    if (/offline/i.test(err.message || '')) throw err;
    return [];
  }
}
async function vivaNext(follow = null) {
  const s = vivaState.s;
  if (!s) return;
  if (!follow && s.items.length >= vivaTotal(s)) { s.phase = 'end'; vivaRender(); return; }
  s.phase = 'loading';
  vivaRender();
  try {
    if (follow) {
      s.cur = { secId: follow.secId, ctx: follow.ctx, eqId: follow.eqId, part: follow.part, q: follow.q, traccia: [], follow: follow.depth, parent: follow.parent, t0: 0, tFirst: 0, last: 0, pauses: 0, text: '' };
    } else if (s.exam) {
      const idx = s.items.length;
      const it = s.exam.items[idx];
      if (!s.exam.qs) s.exam.qs = await vivaExamQuestions(s.exam);
      const g = s.exam.qs[idx] || {};
      const ctx = eqCtx(it.x);
      s.cur = { secId: ctx.secIds[0] || null, ctx, eqId: it.x.id, part: it.part || '', q: String(g.domanda || eqDefaultAsk(it)).trim(), traccia: (g.traccia || []).map(String).slice(0, 6), follow: 0, t0: 0, tFirst: 0, last: 0, pauses: 0, text: '' };
    } else {
      const secId = s.pool[s.items.length % s.pool.length];
      const sec = secById(secId);
      const r = await AI.generate({ system: VIVA_SYS_Q, text: `APPUNTI (sezione “${sec.title}”):\n${aiText(sec.md).slice(0, 14000)}\n\nDOMANDE GIÀ FATTE:\n${s.asked.map(q => `- ${q}`).join('\n') || '(nessuna)'}`, maxTokens: 1500 });
      const j = vivaJson(r.text);
      s.cur = { secId, q: String(j.domanda || '').trim(), traccia: (j.traccia || []).map(String).slice(0, 6), follow: 0, t0: 0, tFirst: 0, last: 0, pauses: 0, text: '' };
    }
    s.asked.push(s.cur.q);
    s.phase = 'ask';
    vivaRender();
    if (vivaState.setup.voice) speak(s.cur.q);
  } catch (err) {
    s.phase = 'error';
    s.err = err.message || String(err);
    vivaRender();
  }
}
function vivaRender() {
  // il contatore dei secondi vale solo per la schermata della domanda
  clearInterval(vivaState.tick);
  if (vivaState.dict) { try { vivaState.dict.stop(); } catch { /* già fermo */ } vivaState.dict = null; }
  const s = vivaState.s;
  const su = vivaState.setup;
  const head = `<header class="page-head"><div><h1>${s.exam ? 'Esame orale' : 'Interrogazione'}</h1><p class="lede">${esc(s.title)}${vivaTotal(s) > 1 ? ` · domanda ${Math.min(s.items.length + 1, vivaTotal(s))} di ${vivaTotal(s)}` : ''}</p></div>
    <button class="btn ghost" type="button" data-act="vv-stop">Termina</button></header>`;
  if (s.phase === 'loading') { setView(`${head}<div class="viva-card"><p class="viva-wait">Il professore sta pensando alla domanda…</p></div>`); bindStop(); return; }
  if (s.phase === 'error') { setView(`${head}<div class="viva-card"><p class="err-line">${esc(s.err)}</p><div class="actions"><button class="btn primary" type="button" data-act="vv-retry">Riprova</button></div></div>`); bindStop(); on('[data-act="vv-retry"]', 'click', () => vivaNext()); return; }
  if (s.phase === 'end') return vivaSummary();
  const c = s.cur;
  const sec = secById(c.secId);
  const ctx = vivaCtx(c);
  if (s.phase === 'ask') {
    const gem = su.asr === 'gemini' && !!S().geminiKey.trim();
    setView(`${head}
      <div class="viva-card">
        <p class="viva-from">${c.follow ? 'Approfondimento' : 'Domanda'}${c.part || ctx.title ? ` · ${esc(c.part || ctx.title)}` : ''}</p>
        <p class="viva-q">${esc(c.q)}</p>
        <div class="inline viva-qacts">
          ${canSpeak || Voice.useGemini() ? '<button class="btn sm ghost" type="button" data-act="vv-say">Rileggi la domanda</button>' : ''}
          ${c.traccia.length ? '<button class="btn sm ghost" type="button" data-act="vv-help">Aiutami a partire</button>' : ''}
        </div>
        <ol class="viva-trace" hidden>${c.traccia.map(t => `<li>${esc(t)}</li>`).join('')}</ol>
        ${outlinePanelHtml(vivaOutlineOwner(c))}
        <div class="viva-meter" aria-live="polite"><span class="vm-t">0:00</span><span class="vm-first"></span><span class="vm-p"></span></div>
        ${gem ? `<button class="btn primary big mic-big" type="button" data-act="vv-rec" aria-pressed="false">${MIC_SVG}<span>${c.audio ? 'Registra di nuovo' : 'Registra la risposta'}</span></button>
          <div class="vv-level" aria-hidden="true"><i></i></div>
          ${c.audioUrl ? `<audio class="viva-audio" controls src="${c.audioUrl}" aria-label="Riascolta la tua risposta"></audio>` : ''}
          <p class="hint">${c.audio ? `Registrazione pronta (${fmtT(c.audio.seconds)}): puoi riascoltarla qui sopra o toccare “Ho finito”.` : 'Parla come all’esame; quando hai finito tocca di nuovo il pulsante o direttamente “Ho finito”. Gemini trascrive la risposta riconoscendo i termini dei tuoi appunti.'}</p>`
          : SpeechRec ? `<button class="btn primary big mic-big" type="button" data-act="vv-mic" aria-pressed="false">${MIC_SVG}<span>Rispondi a voce</span></button>` : ''}
        <label class="field"><span>${gem ? 'Oppure scrivi la risposta' : SpeechRec ? 'La tua risposta (si scrive da sola mentre parli; puoi correggerla)' : 'La tua risposta'}</span><textarea class="input" id="vvAns" rows="${gem ? 3 : 6}">${esc(c.text)}</textarea></label>
        <p class="viva-interim hint"></p>
        <div class="actions"><button class="btn primary" type="button" data-act="vv-done">Ho finito</button><button class="btn ghost" type="button" data-act="vv-skip">Non lo so</button></div>
      </div>`);
    bindStop();
    const ta = $('#vvAns');
    const meter = () => {
      const now = Date.now();
      if (!c.t0 || !$('.vm-t')) { clearInterval(vivaState.tick); return; }
      $('.vm-t').textContent = fmtT((now - c.t0) / 1000);
      $('.vm-first').textContent = c.tFirst ? `partita dopo ${Math.round((c.tFirst - c.t0) / 1000)} s` : `in attesa… ${Math.round((now - c.t0) / 1000)} s`;
      $('.vm-p').textContent = c.pauses ? `${c.pauses} ${c.pauses === 1 ? 'pausa lunga' : 'pause lunghe'}` : '';
    };
    c.t0 = c.t0 || Date.now();
    vivaState.tick = setInterval(meter, 500);
    addCleanup(() => clearInterval(vivaState.tick));
    const heard = () => {
      const now = Date.now();
      if (!c.tFirst) c.tFirst = now;
      else if (c.last && now - c.last > 3500) c.pauses++;
      c.last = now;
    };
    let dict = null;
    const micBtn = $('[data-act="vv-mic"]');
    if (micBtn) {
      dict = createDictation({
        vocab: vocabFrom(ctx.md || ''),
        onText: t => { heard(); ta.value = `${ta.value.trim()} ${t}`.trim(); c.text = ta.value; },
        onInterim: t => { if (t) heard(); $('.viva-interim').textContent = t; },
        onState: on2 => { micBtn.setAttribute('aria-pressed', String(on2)); $('span', micBtn).textContent = on2 ? 'Sto ascoltando… tocca per fermare' : 'Rispondi a voce'; micBtn.classList.toggle('on', on2); }
      });
      micBtn.addEventListener('click', () => { if (micBtn.getAttribute('aria-pressed') === 'true') dict.stop(); else { if (canSpeak) speechSynthesis.cancel(); dict.start(); } });
      vivaState.dict = dict;
      addCleanup(() => dict && dict.stop());
    }
    ta.addEventListener('input', () => { if (!c.tFirst && ta.value.trim()) c.tFirst = Date.now(); c.text = ta.value; });
    // registrazione per Gemini
    const recBtn = $('[data-act="vv-rec"]');
    const stopRec = async () => {
      const cap = vivaState.cap;
      if (!cap) return;
      vivaState.cap = null;
      clearTimeout(vivaState.capT);
      const a = await VoiceCapture.stop(cap);
      if (cap.first) { c.tFirst = cap.first; c.pauses = cap.pauses; }
      c.tSpeechEnd = cap.lastVoice || Date.now();
      if (a.seconds >= 1) {
        if (c.audioUrl) { try { URL.revokeObjectURL(c.audioUrl); } catch { /* niente */ } }
        c.audio = { mime: 'audio/wav', data: a.data, seconds: a.seconds };
        c.audioUrl = URL.createObjectURL(base64ToBlob(a.data, 'audio/wav'));
      }
    };
    if (recBtn) {
      recBtn.addEventListener('click', async () => {
        if (vivaState.cap) { await stopRec(); vivaRender(); return; }
        if (canSpeak) speechSynthesis.cancel();
        try {
          const lv = $('.vv-level i');
          vivaState.cap = await VoiceCapture.start((x, voice) => { if (lv) { lv.style.width = `${Math.round(x * 100)}%`; lv.classList.toggle('on', voice); } });
          if (c.audioUrl) { try { URL.revokeObjectURL(c.audioUrl); } catch { /* niente */ } c.audioUrl = null; }
          c.audio = null;
          c.pauses = 0;
          recBtn.setAttribute('aria-pressed', 'true');
          recBtn.classList.add('on');
          $('span', recBtn).textContent = 'Sto registrando… tocca per fermare';
          // al massimo 5 minuti per risposta
          vivaState.capT = setTimeout(() => { if (vivaState.cap) stopRec().then(vivaRender); }, 300000);
        } catch { toast('Serve il permesso del microfono: consentilo nelle impostazioni del browser', 'err'); }
      });
      addCleanup(() => { if (vivaState.cap) { VoiceCapture.stop(vivaState.cap).catch(() => {}); vivaState.cap = null; } });
    }
    on('[data-act="vv-say"]', 'click', () => speak(c.q));
    // v3.94: la tua scaletta, a richiesta, senza fermare la registrazione o la trascrizione
    bindOutlinePanel($('#view'), vivaOutlineOwner(c), { onShow: () => { c.outlineSeen = true; } });
    on('[data-act="vv-help"]', 'click', e => { $('.viva-trace').hidden = false; c.helped = true; e.currentTarget.remove(); });
    const finish = async skip => {
      if (dict) dict.stop();
      if (vivaState.cap) await stopRec();
      c.text = skip ? '' : ta.value.trim();
      c.tEnd = c.audio && c.tSpeechEnd ? c.tSpeechEnd : Date.now();
      const useAudio = !skip && c.audio && gem && !c.text;
      if (!skip && !c.text && !useAudio) { toast('Rispondi a voce o scrivi la risposta, oppure tocca “Non lo so”'); return; }
      s.phase = 'eval';
      setView(`${head}<div class="viva-card"><p class="viva-wait">Il professore sta valutando la risposta…</p></div>`);
      bindStop();
      try {
        const left = su.follow - (c.follow || 0);
        const terms = useAudio ? [...vocabFrom(ctx.md || '').values()].filter(t => t.length >= 6).slice(0, 250).join(', ') : '';
        const r = await AI.generate({
          ...(useAudio ? { provider: 'gemini', audio: { mime: c.audio.mime, data: c.audio.data } } : {}),
          system: useAudio ? VIVA_SYS_E + VIVA_AUDIO_NOTE : VIVA_SYS_E,
          text: `${s.exam ? `ESAME: ${s.exam.label}${s.exam.prof ? `, docente ${s.exam.prof}` : ''}.${s.exam.notes ? ` Note sull’esame: ${s.exam.notes}` : ''}\n\n` : ''}${ctx.md && aiText(ctx.md).trim() ? `APPUNTI (${s.exam ? 'sezioni' : 'sezione'} “${ctx.title}”):\n${aiText(ctx.md).slice(0, 14000)}` : `APPUNTI: nessun appunto su questo argomento. Valuta con le conoscenze mediche corrette per l’esame universitario di ${s.exam ? s.exam.label : 'medicina'}.`}\n\n${useAudio ? `TERMINI DEGLI APPUNTI: ${terms}\n\n` : ''}DOMANDA: ${c.q}\n\nRISPOSTA DELLO STUDENTE:\n${useAudio ? '(nell’audio allegato)' : c.text || '(lo studente ha detto di non saperlo)'}\n\n${left > 0 ? 'Fai una domanda di approfondimento.' : 'Non fare domande di approfondimento: "approfondimento" deve essere una stringa vuota.'}`,
          maxTokens: 3500
        });
        c.ev = vivaJson(r.text);
        if (useAudio) { c.text = String(c.ev.trascrizione || '').trim(); c.audio = null; }
        c.ev.voto = Math.max(0, Math.min(30, Math.round(+c.ev.voto || 0)));
        c.left = left;
        if (!c.follow) s.items.push(c); else (c.parent.followups = c.parent.followups || []).push(c);
        s.phase = 'result';
        // v5.13: anche le risposte dell’interrogazione entrano nei progressi della scioltezza
        if (typeof Fluency !== 'undefined' && c.text && c.tFirst) { try { Fluency.logViva(c, sec ? sec.title : c.q); } catch { /* niente */ } }
        // storico per la sezione: data e voto
        if (sec) { sec.vivaHist = [...(sec.vivaHist || []), { d: todayStr(), v: c.ev.voto }].slice(-30); StudyLog.add(sec, { kind: 'viva', vote: c.ev.voto }); saveSection(sec); }
        // all’esame orale il voto finisce anche nelle statistiche della domanda (sufficiente = la sapevo)
        if (s.exam && !c.follow && c.eqId) {
          const x = examQs().find(r => r.id === c.eqId);
          if (x) { const okv = c.ev.voto >= 18; x.stats = { ok: (x.stats?.ok || 0) + (okv ? 1 : 0), ko: (x.stats?.ko || 0) + (okv ? 0 : 1), last: todayStr() }; saveLink(x); }
        }
        vivaRender();
      } catch (err) { s.phase = 'ask'; toast(err.message || 'Valutazione non riuscita', 'err'); vivaRender(); }
    };
    on('[data-act="vv-done"]', 'click', () => finish(false));
    on('[data-act="vv-skip"]', 'click', () => finish(true));
    return;
  }
  if (s.phase === 'result') {
    const e = c.ev;
    const fl = vivaFluency(c);
    const list = (t, arr, cls) => (arr && arr.length ? `<div class="viva-l ${cls}"><h3>${t}</h3><ul>${arr.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : '');
    const parent = c.follow ? c.parent : c;
    const canFollow = e.approfondimento && String(e.approfondimento).trim() && c.left > 0;
    setView(`${head}
      <div class="viva-card">
        <p class="viva-from">${c.follow ? 'Approfondimento' : 'Domanda'}</p>
        <p class="viva-q sm">${esc(c.q)}</p>
        <div class="viva-score ${e.voto >= 27 ? 'top' : e.voto >= 18 ? 'ok' : 'ko'}"><b>${e.voto}</b><span>/30 indicativo</span></div>
        <p class="viva-judge">“${esc(e.giudizio || '')}”</p>
        ${c.audioUrl ? `<div class="viva-replay"><span class="hint">La tua registrazione:</span><audio class="viva-audio" controls src="${c.audioUrl}" aria-label="Riascolta la tua risposta"></audio></div>` : ''}
        ${c.text ? `<details class="viva-said"><summary>Cosa ha capito il professore della tua risposta</summary><p>${esc(c.text)}</p></details>` : ''}
        ${list('Detto bene', e.bene, 'ok')}${list('Mancava', e.mancava, 'miss')}${list('Da correggere', e.errori, 'err')}
        <div class="viva-l flu"><h3>Come l’hai detto</h3><ul>${fl.map(x => `<li>${x}</li>`).join('')}</ul></div>
        ${e.modello ? `<details class="viva-model"><summary>Risposta modello</summary><p>${esc(e.modello)}</p>${canSpeak || Voice.useGemini() ? '<button class="btn sm ghost" type="button" data-act="vv-model">Ascoltala</button>' : ''}</details>` : ''}
        <div class="actions">
          ${canFollow ? `<button class="btn primary" type="button" data-act="vv-follow">Approfondimento: rispondi</button>` : ''}
          <button class="btn ${canFollow ? '' : 'primary'}" type="button" data-act="vv-next">${s.items.length >= vivaTotal(s) ? 'Vedi il riepilogo' : 'Prossima domanda'}</button>
          ${c.secId ? `<a class="btn ghost" href="#/sec/${c.secId}/cloze" ${c.ctx && (c.ctx.secIds || []).length > 1 ? `data-eq-open="${c.ctx.secIds.join(',')}"` : ''}>Apri la sezione</a>` : ''}
        </div>
      </div>`);
    bindStop();
    on('[data-act="vv-model"]', 'click', () => speak(e.modello));
    on('[data-act="vv-follow"]', 'click', () => vivaNext({ secId: c.secId, ctx: c.ctx, eqId: c.eqId, part: c.part, q: String(e.approfondimento).trim(), depth: (c.follow || 0) + 1, parent }));
    on('[data-act="vv-next"]', 'click', () => vivaNext());
  }
}
function bindStop() { on('[data-act="vv-stop"]', 'click', () => { const s = vivaState.s; if (s && s.items.length) { s.phase = 'end'; vivaRender(); } else { vivaState.s = null; history.back(); } }); }
function vivaFluency(c) {
  const out = [];
  const secs = Math.max(1, ((c.tEnd || Date.now()) - (c.t0 || Date.now())) / 1000);
  const words = (c.text.match(/\S+/g) || []).length;
  const start = c.tFirst ? Math.round((c.tFirst - c.t0) / 1000) : null;
  const fillers = (c.text.match(VIVA_FILLERS) || []).length;
  if (!c.text) { out.push('Hai detto di non saperlo: all’esame prova comunque a partire da quello che sai (una definizione, un collegamento), è meglio del silenzio.'); return out; }
  if (start !== null) out.push(start <= 5 ? `Sei partita subito (${start} s): bene.` : start <= 12 ? `Ci hai messo ${start} s a partire: prova ad attaccare subito con una frase sicura, anche solo la definizione.` : `Ci hai messo ${start} s a partire: all’orale sembra incertezza anche quando sai. Allenati a dire subito la prima frase (“La … è …”), poi segui la traccia.`);
  out.push(`${fmtT(secs)} di risposta, circa ${words} parole${secs > 20 ? ` (${Math.round(words / (secs / 60))} al minuto)` : ''}.`);
  if (c.pauses) out.push(`${c.pauses} ${c.pauses === 1 ? 'pausa lunga' : 'pause lunghe'} (oltre 3 secondi): ${c.pauses > 2 ? 'quando ti fermi, riparti dal punto successivo della traccia invece di cercare la parola perfetta.' : 'va bene, ma prova a collegare i punti con frasi ponte (“questo porta a…”, “di conseguenza…”).'}`);
  if (fillers > 2) out.push(`${fillers} intercalari (ehm, cioè, praticamente…): una breve pausa silenziosa suona più sicura.`);
  if (c.helped) out.push('Hai usato la traccia: la prossima volta prova a ricostruirla da sola prima di guardarla.');
  if (c.outlineSeen) out.push('Hai guardato la scaletta: va bene per allenarsi; quando ti senti sicura prova a dirla senza aprirla.');
  return out;
}
function vivaSummary() {
  const s = vivaState.s;
  const all = s.items.flatMap(i => [i, ...(i.followups || [])]);
  const avg = all.length ? Math.round(all.reduce((a, i) => a + i.ev.voto, 0) / all.length) : 0;
  const starts = all.filter(i => i.text && i.tFirst).map(i => (i.tFirst - i.t0) / 1000);
  const avgStart = starts.length ? Math.round(starts.reduce((a, b) => a + b, 0) / starts.length) : null;
  const pauses = all.reduce((a, i) => a + (i.pauses || 0), 0);
  const miss = all.flatMap(i => (i.ev.mancava || []).map(m => ({ m, sec: i.secId, label: secById(i.secId)?.title || (s.exam ? examQs().find(r => r.id === i.eqId)?.q : '') || '' })));
  setView(`
    <header class="page-head"><div><h1>${s.exam ? 'Fine dell’esame' : 'Fine dell’interrogazione'}</h1><p class="lede">${esc(s.title)}</p></div></header>
    <div class="viva-card">
      <div class="viva-score ${avg >= 27 ? 'top' : avg >= 18 ? 'ok' : 'ko'}"><b>${avg}</b><span>/30 indicativo${s.exam ? ' per l’esame' : ''}, media di ${all.length} ${all.length === 1 ? 'risposta' : 'risposte'}</span></div>
      <ul class="viva-sum">
        ${avgStart !== null ? `<li>In media sei partita dopo <b>${avgStart} s</b>${avgStart > 8 ? ': è il punto da allenare, prima ancora del contenuto.' : '.'}</li>` : ''}
        <li>${pauses ? `<b>${pauses}</b> ${pauses === 1 ? 'pausa lunga' : 'pause lunghe'} in tutto.` : 'Nessuna pausa lunga.'}</li>
      </ul>
      <h3 class="sub3">Domande</h3>
      <ol class="viva-qs">${s.items.map(i => `<li><b>${i.ev.voto}/30</b> · ${i.part ? `<small class="muted-inline">${esc(i.part)}</small> ` : ''}${esc(i.q)}${(i.followups || []).map(f => `<br><small>↳ ${f.ev.voto}/30 · ${esc(f.q)}</small>`).join('')}</li>`).join('')}</ol>
      ${miss.length ? `<h3 class="sub3">Da ripassare</h3><ul class="viva-miss">${miss.slice(0, 15).map(x => `<li>${x.sec && secById(x.sec) ? `<a href="#/sec/${x.sec}/cloze">${esc(x.label)}</a>` : `<b>${esc(x.label)}</b>`}: ${esc(x.m)}</li>`).join('')}</ul>` : ''}
      <div class="actions"><button class="btn primary" type="button" data-act="vv-again">${s.exam ? (s.exam.one ? 'Rifalla' : 'Un altro esame') : 'Un’altra interrogazione'}</button>${s.exam ? `<a class="btn ghost" href="#/examq/prep/${encodeURIComponent(s.exam.key)}">Preparazione all’esame</a>` : '<a class="btn ghost" href="#/viva">Cambia argomento</a>'}</div>
    </div>`);
  on('[data-act="vv-again"]', 'click', () => { vivaState.s = null; route(); });
}

/* ---------- Indovina dall’immagine (atlanti) ---------- */
const imgQuiz = { ok: 0, wrong: 0, idk: 0, done: 0 };
function viewImageQuiz(kind) {
  const cfg = SPECIALS[kind];
  const nb = specialNb(kind);
  const all = (nb ? secsOf(nb.id) : []).filter(s => imageRefs(s.md).length);
  setView(`
    <header class="page-head"><div><h1>${cfg.name}</h1><p class="lede">Indovina dall’immagine: guarda e scegli la risposta giusta.</p></div></header>
    ${atlasTabs(cfg, 'ripassa')}
    <p class="hint"><a href="#/${cfg.route}/ripassa">‹ Altri modi di ripassare</a></p>
    <div id="iqBox"></div>`);
  const box = $('#iqBox');
  const iqScoreHtml = () => (imgQuiz.done ? `Finora (${imgQuiz.done}): <span class="dq-st-ok">✓ ${imgQuiz.ok} ${imgQuiz.ok === 1 ? 'esatta' : 'esatte'}</span> · <span class="dq-st-ko">✗ ${imgQuiz.wrong} ${imgQuiz.wrong === 1 ? 'sbagliata' : 'sbagliate'}</span> · <span class="dq-st-idk">? ${imgQuiz.idk} non so</span>` : '');
  const next = () => {
    if (all.length < 4) { box.innerHTML = `<div class="empty"><p>Servono almeno 4 schede con un’immagine (ora ${all.length}). Aggiungi le immagini con ＋ Foto nelle schede.</p></div>`; return; }
    const target = all[Math.floor(Math.random() * all.length)];
    const imgs = imageRefs(target.md);
    const im = imgs[Math.floor(Math.random() * imgs.length)];
    // le opzioni sbagliate, prima dallo stesso tipo (ECG con ECG, apparato con apparato)
    const same = shuffle(all.filter(s => s.id !== target.id && s.sp?.type === target.sp?.type));
    const rest = shuffle(all.filter(s => s.id !== target.id && s.sp?.type !== target.sp?.type));
    const opts = shuffle([target, ...[...same, ...rest].slice(0, 3)]);
    box.innerHTML = `
      <div class="lab-q iq">
        <div class="iq-img"><img class="nb-img" data-img="${im}" alt="Immagine da riconoscere"></div>
        <p class="lab-q-t">Che cos’è?</p>
        <div class="dx-opts">${opts.map(o => `<button type="button" class="btn dx-opt" data-iq="${o.id}">${esc(o.title)}</button>`).join('')}</div>
        <div class="dq-idk-row"><button type="button" class="btn sm ghost dq-idk-btn" data-iqidk>? Non so</button></div>
        <div id="iqWhy"></div>
        <p class="hint dq-inline-stats" id="iqScore" ${imgQuiz.done ? '' : 'hidden'}>${iqScoreHtml()}</p>
      </div>`;
    const resolve = pickedId => {
      const optsEl = box.querySelector('.dx-opts');
      if (!optsEl || optsEl.dataset.done) return;
      optsEl.dataset.done = '1';
      const isIdk = pickedId === null;
      const right = !isIdk && pickedId === target.id;
      imgQuiz.done++;
      if (right) imgQuiz.ok++;
      else if (isIdk) imgQuiz.idk++;
      else imgQuiz.wrong++;
      $$('[data-iq]', box).forEach(x => { x.disabled = true; x.classList.toggle('ok', x.dataset.iq === target.id); x.classList.toggle('ko', !isIdk && x.dataset.iq === pickedId && !right); });
      const idkRow = $('.dq-idk-row', box);
      if (idkRow) idkRow.hidden = true;
      const bits = specialMetaBits(target);
      const cls = right ? 'ok' : isIdk ? 'idk' : 'ko';
      const lead = right ? 'Giusto!' : isIdk ? `Non la sapevi — È ${esc(target.title)}.` : `No: è ${esc(target.title)}.`;
      $('#iqWhy', box).innerHTML = `<p class="dx-res ${cls}">${lead}${bits.length ? ` <span class="muted-inline">${esc(bits.join(' · '))}</span>` : ''}</p>
        <div class="inline"><button class="btn primary" type="button" data-iqn>Un’altra</button><a class="btn ghost" href="#/sec/${target.id}/read">Apri la scheda</a></div>`;
      const scEl = $('#iqScore', box);
      if (scEl) { scEl.innerHTML = iqScoreHtml(); scEl.hidden = false; }
      $('[data-iqn]', box).onclick = next;
    };
    box.querySelector('.dx-opts').addEventListener('click', e => {
      const b = e.target.closest('[data-iq]');
      if (b) resolve(b.dataset.iq);
    });
    $('[data-iqidk]', box).onclick = () => resolve(null);
  };
  next();
}

/* =====================================================================
   v3.70: Articoli — una bibliografia
   Ogni articolo è un record (kind 'paper') con i dati bibliografici, lo stato di
   lettura, i tag, la sintesi e il PDF (nella libreria, notebook “Articoli”). I dati si
   compilano dal DOI con Crossref. Le note cliniche li collegano (n.papers).
   ===================================================================== */
const PAPER_TYPES = [['guide', 'Linee guida'], ['sr', 'Review sistematica o meta-analisi'], ['review', 'Review narrativa'], ['rct', 'Trial randomizzato'], ['obs', 'Studio osservazionale'], ['case', 'Case report'], ['other', 'Altro']];
const PAPER_STATUS = [['todo', 'Da leggere'], ['reading', 'In lettura'], ['read', 'Letto']];
const papers = () => state.links.filter(l => l.kind === 'paper');
const paperById = id => state.links.find(l => l.id === id && l.kind === 'paper');
const DOI_RE = /\b(10\.\d{4,9}\/[^\s"<>]+)/i;
const cleanDoi = t => { const m = String(t || '').trim().replace(/^https?:\/\/(dx\.)?doi\.org\//i, '').replace(/^doi:\s*/i, '').match(DOI_RE); return m ? m[1].replace(/[.,;)\]]+$/, '') : ''; };
async function papersNb() {
  let nb = state.notebooks.find(n => n.kind === 'papers');
  if (!nb) { nb = { id: uid(), name: 'Articoli', kind: 'papers', created: Date.now() }; await saveNotebook(nb); }
  return nb;
}
// i dati di un articolo dal suo DOI (Crossref, gratuito e senza chiave)
async function crossrefLookup(doi) {
  if (navigator.onLine === false) throw new Error('Sei offline: i dati dal DOI arrivano con internet');
  const r = await fetch(`https://api.crossref.org/works/${encodeURIComponent(doi)}`, { headers: { Accept: 'application/json' } });
  if (!r.ok) throw new Error(r.status === 404 ? 'DOI non trovato' : 'Il registro degli articoli non risponde: riprova più tardi');
  const m = (await r.json()).message || {};
  const year = (m.issued?.['date-parts']?.[0]?.[0]) || (m.published?.['date-parts']?.[0]?.[0]) || '';
  const tp = String(m.type || '');
  return {
    title: String((m.title || [])[0] || '').replace(/\s+/g, ' ').trim(),
    authors: (m.author || []).map(a => [a.family, a.given].filter(Boolean).join(' ') || a.name || '').filter(Boolean).join('; '),
    journal: String((m['container-title'] || [])[0] || (m['short-container-title'] || [])[0] || ''),
    year: year ? String(year) : '',
    volume: String(m.volume || ''), issue: String(m.issue || ''), pages: String(m.page || ''),
    url: String(m.URL || ''),
    abstract: m.abstract ? markupToText(m.abstract) : '',
    guessType: /book/.test(tp) ? 'other' : ''
  };
}
/* ---------- v4.04: DOI, PMID, PMCID o un link qualsiasi; abstract e testo completo ----------
   Europe PMC (gratuito, senza chiave) dà abstract, PMID, PMCID e, per gli articoli open access,
   il testo completo; PubMed è la riserva per l’abstract. Gli articoli che la tua università non
   ha restano utili con l’abstract e il link. */
const EPMC = 'https://www.ebi.ac.uk/europepmc/webservices/rest';
const PAPER_TEXT_MAX = 250000;
function paperIds(raw) {
  const s = String(raw || '').trim();
  const url = /^https?:\/\//i.test(s) ? s : '';
  // nei link il DOI finisce prima di ? e #
  const doi = cleanDoi(url ? s.replace(/[?#].*$/, '') : s);
  const pmcid = ((/\bPMC\d{4,9}\b/i.exec(s) || [''])[0]).toUpperCase();
  const m = /pubmed\.ncbi\.nlm\.nih\.gov\/(\d{4,9})/i.exec(s) || /^(?:pmid:?\s*)?(\d{4,9})$/i.exec(s);
  return { doi, pmid: m ? m[1] : '', pmcid, url };
}
// testo semplice da HTML o JATS (abstract di Crossref e di Europe PMC); i titoletti restano in grassetto
function markupToText(h) {
  let s = String(h || '');
  if (!s.trim()) return '';
  s = s.replace(/<(jats:)?(title|h[1-6])[^>]*>([\s\S]*?)<\/(jats:)?(title|h[1-6])>/gi, (m, a, b, t) => `\n\n§§${t.replace(/<[^>]+>/g, '').trim()}§§ `)
    .replace(/<\/?(jats:)?(p|sec|div|br)[^>]*>/gi, '\n\n')
    .replace(/<(b|strong|jats:bold)>([\s\S]*?)<\/(b|strong|jats:bold)>/gi, (m, a, t) => `§b${t.replace(/<[^>]+>/g, '')}§b`);
  let t = s;
  try { t = new DOMParser().parseFromString(`<div>${s}</div>`, 'text/html').body.textContent || ''; } catch { t = s.replace(/<[^>]+>/g, ''); }
  return t.split('\n').map(l => l.replace(/\s+/g, ' ').trim()).join('\n')
    .replace(/§§(.+?)§§\s*/g, (m, x) => `**${x.replace(/[:.]$/, '')}:** `).replace(/§b\s*(.+?)\s*§b/g, '**$1**')
    .replace(/\n{3,}/g, '\n\n').replace(/^\s*(?:\*\*(?:abstract|summary):\*\*\s*|(?:abstract|summary)\s*\n+)/i, '').trim();
}
const pubTypeGuess = t => (/meta-analysis|systematic review/i.test(t) ? 'sr' : /randomi[sz]ed controlled trial|clinical trial, phase/i.test(t) ? 'rct' : /guideline/i.test(t) ? 'guide' : /case reports?/i.test(t) ? 'case' : /review/i.test(t) ? 'review' : /observational|cohort|case-control/i.test(t) ? 'obs' : '');
async function epmcLookup({ doi, pmid, pmcid }) {
  const q = doi ? `DOI:"${doi}"` : pmid ? `EXT_ID:${pmid} AND SRC:MED` : pmcid ? `PMCID:${pmcid}` : '';
  if (!q) return null;
  const r = await fetch(`${EPMC}/search?query=${encodeURIComponent(q)}&resultType=core&format=json&pageSize=1`);
  if (!r.ok) throw new Error('Europe PMC non risponde: riprova più tardi');
  const it = (((await r.json()).resultList || {}).result || [])[0];
  if (!it) return null;
  const ji = it.journalInfo || {};
  return {
    title: markupToText(it.title || '').replace(/\s+/g, ' ').replace(/\.$/, '').trim(),
    authors: ((it.authorList || {}).author || []).map(a => (a.lastName ? [a.lastName, a.firstName || a.initials].filter(Boolean).join(' ') : (a.collectiveName || a.fullName || ''))).filter(Boolean).join('; '),
    journal: String((ji.journal || {}).title || (ji.journal || {}).isoabbreviation || ''),
    year: String(it.pubYear || ji.yearOfPublication || ''),
    volume: String(ji.volume || ''), issue: String(ji.issue || ''), pages: String(it.pageInfo || ''),
    doi: String(it.doi || ''), pmid: String(it.pmid || ''), pmcid: String(it.pmcid || ''),
    abstract: markupToText(it.abstractText || ''),
    oa: it.isOpenAccess === 'Y',
    guessType: pubTypeGuess(((it.pubTypeList || {}).pubType || []).join(' '))
  };
}
// testo completo (solo articoli open access in PubMed Central), in Markdown
async function epmcFullText(pmcid) {
  if (!pmcid) return '';
  const r = await fetch(`${EPMC}/${encodeURIComponent(pmcid)}/fullTextXML`);
  if (!r.ok) return '';
  const xml = new DOMParser().parseFromString(await r.text(), 'application/xml');
  const body = xml.getElementsByTagName('body')[0];
  if (!body) return '';
  const clean = t => String(t || '').replace(/\s+/g, ' ').trim();
  const out = [];
  const kids = (el, name) => [...el.children].filter(k => k.localName === name);
  const walk = (el, depth) => {
    for (const k of el.children) {
      const n = k.localName;
      if (n === 'sec') {
        const t = kids(k, 'title')[0];
        if (t && clean(t.textContent)) out.push(`${'#'.repeat(Math.min(4, depth + 1))} ${clean(t.textContent)}`);
        walk(k, depth + 1);
      } else if (n === 'p') out.push(clean(k.textContent));
      else if (n === 'list') out.push(kids(k, 'list-item').map(li => `- ${clean(li.textContent)}`).join('\n'));
      else if (n === 'fig' || n === 'table-wrap') {
        const cap = [kids(k, 'label')[0], kids(k, 'caption')[0]].filter(Boolean).map(x => clean(x.textContent)).join(' ');
        if (cap) out.push(`*${cap}*`);
      } else if (n === 'disp-quote' || n === 'boxed-text') walk(k, depth);
    }
  };
  walk(body, 1);
  return out.filter(Boolean).join('\n\n').slice(0, PAPER_TEXT_MAX);
}
async function pubmedAbstract({ doi, pmid }) {
  const E = 'https://eutils.ncbi.nlm.nih.gov/entrez/eutils';
  if (!pmid && doi) {
    const r = await fetch(`${E}/esearch.fcgi?db=pubmed&retmode=json&term=${encodeURIComponent(`${doi}[doi]`)}`);
    if (r.ok) pmid = (((await r.json()).esearchresult || {}).idlist || [])[0] || '';
  }
  if (!pmid) return null;
  const r = await fetch(`${E}/efetch.fcgi?db=pubmed&retmode=xml&id=${encodeURIComponent(pmid)}`);
  if (!r.ok) return null;
  const x = new DOMParser().parseFromString(await r.text(), 'application/xml');
  const parts = [...x.getElementsByTagName('AbstractText')].map(a => `${a.getAttribute('Label') ? `**${a.getAttribute('Label').replace(/[:.]$/, '')}:** ` : ''}${a.textContent.replace(/\s+/g, ' ').trim()}`);
  return { pmid, abstract: parts.join('\n\n') };
}
// i dati di un articolo da DOI, PMID, PMCID o da un link che li contiene
async function lookupPaper(raw) {
  if (navigator.onLine === false) throw new Error('Sei offline: i dati dell’articolo arrivano con internet');
  const ids = paperIds(raw);
  if (!ids.doi && !ids.pmid && !ids.pmcid) return { ids, data: null };
  const [cr, ep] = await Promise.allSettled([ids.doi ? crossrefLookup(ids.doi) : Promise.resolve(null), epmcLookup(ids)]);
  const c = cr.status === 'fulfilled' ? cr.value : null;
  const e = ep.status === 'fulfilled' ? ep.value : null;
  // Crossref per i dati bibliografici, Europe PMC per il resto
  const d = { ...(e || {}) };
  Object.entries(c || {}).forEach(([k, v]) => { if (v) d[k] = v; });
  d.doi = d.doi || ids.doi;
  d.pmid = (e && e.pmid) || ids.pmid || '';
  d.pmcid = (e && e.pmcid) || ids.pmcid || '';
  d.abstract = (e && e.abstract) || (c && c.abstract) || '';
  d.guessType = (e && e.guessType) || (c && c.guessType) || '';
  if (!d.abstract) {
    try { const pm = await pubmedAbstract({ doi: d.doi, pmid: d.pmid }); if (pm) { d.abstract = pm.abstract; d.pmid = d.pmid || pm.pmid; } } catch { /* resta senza abstract */ }
  }
  if (!c && !e && !d.abstract) throw new Error(cr.status === 'rejected' ? cr.reason.message : 'Non trovo questo articolo');
  return { ids, data: d };
}
// testo del PDF caricato con l’articolo
async function paperPdfText(p) {
  const meta = p.pdfId ? pdfById(p.pdfId) : null;
  if (!meta) return '';
  const rec = await DB.run('pdfblobs', 'readonly', tx => tx.objectStore('pdfblobs').get(meta.id));
  if (!rec || !rec.blob) throw new Error('Il PDF non è su questo dispositivo: aprilo una volta dalla libreria');
  await ensurePdfJs();
  const doc = await window.pdfjsLib.getDocument({ data: new Uint8Array(await rec.blob.arrayBuffer()) }).promise;
  const pages = [];
  let len = 0;
  for (let n = 1; n <= doc.numPages && len < PAPER_TEXT_MAX; n++) {
    const t = await pageText(doc, n);
    pages.push(t);
    len += t.length;
  }
  doc.destroy();
  return basicFormat(pages.join('\n\n')).slice(0, PAPER_TEXT_MAX);
}
// Estrai il testo: dal PDF, altrimenti il testo completo open access, altrimenti almeno l’abstract
async function extractPaperText(p) {
  if (p.pdfId && pdfById(p.pdfId)) {
    const t = await paperPdfText(p);
    if (t.trim()) return { text: t, from: 'pdf' };
  }
  if (navigator.onLine === false) throw new Error('Sei offline: per cercare il testo serve internet');
  if (p.doi || p.pmid || p.pmcid) {
    let e = null;
    try { e = await epmcLookup({ doi: p.doi, pmid: p.pmid, pmcid: p.pmcid }); } catch { /* provo lo stesso */ }
    if (e) {
      p.pmid = p.pmid || e.pmid; p.pmcid = p.pmcid || e.pmcid; p.oa = e.oa;
      if (!p.abstract && e.abstract) p.abstract = e.abstract;
    }
    if (p.pmcid) {
      const t = await epmcFullText(p.pmcid).catch(() => '');
      if (t.trim()) return { text: t, from: 'pmc' };
    }
    if (!p.abstract) {
      const pm = await pubmedAbstract({ doi: p.doi, pmid: p.pmid }).catch(() => null);
      if (pm && pm.abstract) { p.abstract = pm.abstract; p.pmid = p.pmid || pm.pmid; }
    }
  }
  return { text: '', from: p.abstract ? 'abstract' : '' };
}
// cosa hai di un articolo
function paperAccess(p) {
  if (p.pdfId && pdfById(p.pdfId)) return ['pdf', 'PDF'];
  if (String(p.text || '').trim()) return ['text', 'Testo completo'];
  if (String(p.abstract || '').trim()) return ['abs', 'Solo abstract'];
  return ['link', 'Solo link'];
}

/* ---------- v4.04: cartelle degli articoli ----------
   Come quelle dei notebook (una dentro l’altra, senza limite): stanno nel notebook
   “Articoli” (nb.groups); ogni articolo indica la sua con folderId. */
const paperNbSync = () => state.notebooks.find(n => n.kind === 'papers') || null;
const paperFolders = () => groupsOf(paperNbSync());
const paperFolderOf = p => paperFolders().find(g => g.id === p.folderId) || null;
const paperFolderPath = p => { const g = paperFolderOf(p); return g ? [...groupAncestors(paperNbSync(), g), g] : []; };
const paperFolderText = p => paperFolderPath(p).map(g => g.name).join(' › ');
function paperFolderOptions(selected) {
  const nb = paperNbSync();
  const opt = (g, label) => `<option value="${g.id}" ${g.id === selected ? 'selected' : ''}>${esc(label)}</option>`;
  const walk = (g, prefix) => opt(g, prefix + g.name) + subGroups(nb, g).map(x => walk(x, `${prefix}${g.name} › `)).join('');
  return `<option value="">Nessuna</option>${nb ? topGroups(nb).map(g => walk(g, '')).join('') : ''}<option value="__new">Nuova cartella…</option>`;
}
async function newPaperFolder(parentId = null) {
  const nb = await papersNb();
  const parent = parentId ? groupsOf(nb).find(g => g.id === parentId) : null;
  const name = await modal({
    title: 'Nuova cartella',
    text: parent ? `Dentro ${[...groupAncestors(nb, parent), parent].map(x => x.name).join(' › ')}.` : 'Per esempio una malattia, un corso o una tesina. Dentro ci metti articoli e altre cartelle, quante vuoi.',
    input: true, placeholder: 'Es. Artrite reumatoide', confirm: 'Crea'
  });
  if (!name) return null;
  const g = { id: uid(), name };
  if (parent) g.parentId = parent.id;
  nb.groups = [...groupsOf(nb), g];
  await saveNotebook(nb);
  return g;
}
// il menu “Cartella” di una scheda: “Nuova cartella…” la crea subito
function bindPaperFolderSelect(sel) {
  let prev = sel.value;
  sel.addEventListener('change', async () => {
    if (sel.value !== '__new') { prev = sel.value; return; }
    const g = await newPaperFolder(null);
    const pick = g ? g.id : prev;
    sel.innerHTML = paperFolderOptions(pick);
    sel.value = pick;
    prev = pick;
  });
}
async function movePaperSheet(p) {
  const nb = paperNbSync();
  const all = groupsOf(nb);
  const pathName = x => [...groupAncestors(nb, x), x].map(y => y.name).join(' › ');
  const opts = [
    ...(p.folderId ? [{ key: '__top', label: 'Fuori dalle cartelle' }] : []),
    ...all.filter(g => g.id !== p.folderId).sort((a, b) => pathName(a).localeCompare(pathName(b), 'it', { numeric: true })).map(g => ({ key: g.id, label: pathName(g) })),
    { key: '__new', label: '＋ Nuova cartella' }
  ];
  const to = await actionSheet(`Sposta “${p.title.length > 60 ? `${p.title.slice(0, 59)}…` : p.title}” in…`, opts);
  if (!to) return false;
  let dest = to;
  if (to === '__new') { const g = await newPaperFolder(null); if (!g) return false; dest = g.id; }
  if (dest === '__top') delete p.folderId; else p.folderId = dest;
  await saveLink(p);
  toast(dest === '__top' ? 'Ora è fuori dalle cartelle' : `Spostato in ${paperFolders().find(g => g.id === dest)?.name || 'cartella'}`);
  return true;
}
async function paperFolderMenu(g, here) {
  const nb = paperNbSync();
  if (!nb) return;
  const groups = groupsOf(nb);
  const gi = groups.indexOf(g);
  const parent = groupParent(nb, g);
  const sibs = groups.filter(x => (groupParent(nb, x)?.id || null) === (parent ? parent.id : null));
  const si = sibs.indexOf(g);
  const choice = await actionSheet(g.name, [
    ...(here ? [] : [{ key: 'open', label: 'Apri' }]),
    { key: 'paper', label: 'Nuovo articolo qui' },
    { key: 'sub', label: 'Nuova cartella qui dentro' },
    { key: 'rename', label: 'Rinomina' },
    { key: 'move', label: 'Sposta in un’altra cartella' },
    { key: 'up', label: 'Sposta su', disabled: si <= 0 },
    { key: 'down', label: 'Sposta giù', disabled: si === sibs.length - 1 },
    { key: 'delete', label: 'Elimina la cartella', danger: true }
  ]);
  if (choice === 'open') return go(`#/papers/f/${g.id}`);
  if (choice === 'paper') { const p = await paperSheet(null, { folderId: g.id }); if (p) go(`#/papers/${p.id}`); return; }
  if (choice === 'sub') { if (await newPaperFolder(g.id)) { toast('Cartella creata'); route(); } return; }
  if (choice === 'rename') {
    const name = await modal({ title: 'Rinomina la cartella', input: true, value: g.name, confirm: 'Rinomina' });
    if (!name) return;
    g.name = name;
    await saveNotebook(nb);
    return route();
  }
  if (choice === 'move') {
    const own = groupTreeIds(nb, g);
    const pathName = x => [...groupAncestors(nb, x), x].map(y => y.name).join(' › ');
    const opts = [
      ...(parent ? [{ key: '__top', label: 'Direttamente in Articoli' }] : []),
      ...groups.filter(x => !own.has(x.id) && x.id !== parent?.id).sort((a, b) => pathName(a).localeCompare(pathName(b), 'it', { numeric: true })).map(x => ({ key: x.id, label: pathName(x) }))
    ];
    if (!opts.length) { toast('Non c’è un’altra cartella in cui spostarla'); return; }
    const to = await actionSheet(`Sposta “${g.name}” in…`, opts);
    if (!to) return;
    if (to === '__top') delete g.parentId; else g.parentId = to;
    await saveNotebook(nb);
    toast('Cartella spostata');
    return route();
  }
  if (choice === 'up' || choice === 'down') {
    const to = groups.indexOf(sibs[si + (choice === 'up' ? -1 : 1)]);
    const arr = [...groups];
    [arr[gi], arr[to]] = [arr[to], arr[gi]];
    nb.groups = arr;
    await saveNotebook(nb);
    return route();
  }
  if (choice === 'delete') {
    const inside = papers().filter(p => p.folderId === g.id);
    const kids = subGroups(nb, g);
    const where = parent ? `nella cartella ${parent.name}` : 'fuori dalle cartelle';
    const whereF = parent ? `nella cartella ${parent.name}` : 'direttamente in Articoli';
    const ok = await modal({
      title: 'Eliminare la cartella?',
      text: [inside.length ? `${inside.length === 1 ? 'Il suo articolo passa' : `I suoi ${inside.length} articoli passano`} ${where}.` : 'Non perdi nessun articolo.',
        kids.length ? `${kids.length === 1 ? 'La cartella che contiene passa' : `Le ${kids.length} cartelle che contiene passano`} ${whereF}, con quello che ${kids.length === 1 ? 'ha' : 'hanno'} dentro.` : ''].filter(Boolean).join(' '),
      confirm: 'Elimina', danger: true
    });
    if (!ok) return;
    for (const p of inside) { if (parent) p.folderId = parent.id; else delete p.folderId; await saveLink(p); }
    kids.forEach(k => { if (parent) k.parentId = parent.id; else delete k.parentId; });
    nb.groups = groups.filter(x => x.id !== g.id);
    await saveNotebook(nb);
    toast('Cartella eliminata');
    if (here) return go(parent ? `#/papers/f/${parent.id}` : '#/papers');
    route();
  }
}
// collega o scollega un articolo e una sezione (l’elenco sta nell’articolo: secIds)
async function linkPaperSec(p, secId, on = true) {
  const ids = new Set(p.secIds || []);
  if (on) ids.add(secId); else ids.delete(secId);
  p.secIds = [...ids];
  await saveLink(p);
}
const papersOfSec = sec => papers().filter(p => (p.secIds || []).includes(sec.id));
// il testo (o l’abstract) dell’articolo in una sezione, nuova o che hai già
async function paperToSection(p) {
  const body = String(p.text || '').trim() ? p.text : String(p.abstract || '').trim() ? `### Abstract\n\n${p.abstract}` : '';
  if (!body) { toast('Prima estrai il testo, o scrivi l’abstract'); return null; }
  const s = await pickSectionSheet('In quale sezione metto il testo?', (p.secIds || []).find(id => secById(id)) || '');
  if (!s) return null;
  const head = `## ${p.title}\n\n*${citation(p)}*\n\n`;
  s.md = String(s.md || '').trim() ? `${s.md.trimEnd()}\n\n${head}${body}\n` : `*${citation(p)}*\n\n${body}\n`;
  if (!String(s.title || '').trim() || s.title === 'Senza titolo') s.title = p.title.slice(0, 140);
  s.sources = [...new Set([...sourcesOf(s), citation(p)])];
  await saveSection(s);
  await linkPaperSec(p, s.id, true);
  toast(`Testo messo in “${s.title}”`, '', { label: 'Apri', fn: () => go(`#/sec/${s.id}/read`) });
  return s;
}
// incolla a mano il testo o l’abstract (per esempio dalla pagina della rivista)
async function pastePaperText(p) {
  return new Promise(resolve => {
    const sh = openSheet(`
      <h2>Incolla il testo</h2>
      <p class="hint">Copia dalla pagina dell’articolo l’abstract o il testo intero e incollalo qui.</p>
      <div class="seg" role="radiogroup" aria-label="Cosa incolli">
        <button type="button" role="radio" data-pt="abs" aria-checked="${!p.abstract}">Abstract</button>
        <button type="button" role="radio" data-pt="text" aria-checked="${!!p.abstract}">Testo intero</button>
      </div>
      <textarea class="input" id="ptBox" rows="12" placeholder="Incolla qui"></textarea>
      <div class="modal-actions"><button class="btn ghost" type="button" data-pt="no">Annulla</button><button class="btn primary" type="button" data-pt="ok">Salva</button></div>`, { label: 'Incolla il testo', onClose: v => resolve(!!v) });
    let kind = p.abstract ? 'text' : 'abs';
    sh.el.addEventListener('click', async e => {
      const b = e.target.closest('[data-pt]');
      if (!b) return;
      const k = b.dataset.pt;
      if (k === 'abs' || k === 'text') { kind = k; $$('[role="radio"]', sh.el).forEach(x => x.setAttribute('aria-checked', String(x === b))); return; }
      if (k === 'no') return sh.close(false);
      const t = $('#ptBox', sh.el).value.trim();
      if (!t) { toast('Incolla prima il testo'); return; }
      if (kind === 'abs') p.abstract = t.replace(/^\s*abstract\s*\n+/i, '').slice(0, 20000);
      else { p.text = basicFormat(t).slice(0, PAPER_TEXT_MAX); p.textFrom = 'paste'; p.textOn = todayStr(); }
      await saveLink(p);
      toast(kind === 'abs' ? 'Abstract salvato' : 'Testo salvato');
      sh.close(true);
    });
    setTimeout(() => $('#ptBox', sh.el)?.focus(), 40);
  });
}

// il DOI scritto nelle prime pagine del PDF (e il titolo nei metadati, se c’è)
async function doiFromPdf(file) {
  try {
    await ensurePdfJs();
    const doc = await window.pdfjsLib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
    let doi = '', title = '';
    try { title = String((await doc.getMetadata())?.info?.Title || '').trim(); } catch { /* niente */ }
    for (let n = 1; n <= Math.min(2, doc.numPages) && !doi; n++) doi = cleanDoi(await pageText(doc, n));
    doc.destroy();
    return { doi, title: /^(untitled|microsoft word|document)/i.test(title) ? '' : title };
  } catch { return { doi: '', title: '' }; }
}
// “Smolen JS, Aletaha D, McInnes IB, et al.” e la citazione completa (stile Vancouver)
function authorsShort(p, max = 3) {
  const list = String(p.authors || '').split(/\s*;\s*/).filter(Boolean).map(a => { const [fam, ...g] = a.split(' '); return `${fam} ${g.map(x => x[0]).join('').toUpperCase()}`.trim(); });
  return list.length > max ? `${list.slice(0, max).join(', ')}, et al.` : list.join(', ');
}
function citation(p) {
  const au = authorsShort(p, 6);
  const parts = [au ? `${au.replace(/\.$/, '')}.` : '', p.title ? `${p.title.replace(/\.$/, '')}.` : '', p.journal ? `${p.journal}.` : ''];
  let det = p.year || '';
  if (p.volume) det += `;${p.volume}`;
  if (p.issue) det += `(${p.issue})`;
  if (p.pages) det += `:${p.pages}`;
  if (det) parts.push(`${det}.`);
  if (p.doi) parts.push(`doi:${p.doi}`);
  return parts.filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
}
function risOf(list) {
  const ty = { guide: 'JOUR', sr: 'JOUR', review: 'JOUR', rct: 'JOUR', obs: 'JOUR', case: 'JOUR', other: 'GEN' };
  return list.map(p => {
    const L = [`TY  - ${ty[p.ptype] || 'JOUR'}`, `TI  - ${p.title || ''}`];
    String(p.authors || '').split(/\s*;\s*/).filter(Boolean).forEach(a => { const [fam, ...g] = a.split(' '); L.push(`AU  - ${fam}, ${g.join(' ')}`); });
    if (p.journal) L.push(`JO  - ${p.journal}`);
    if (p.year) L.push(`PY  - ${p.year}`);
    if (p.volume) L.push(`VL  - ${p.volume}`);
    if (p.issue) L.push(`IS  - ${p.issue}`);
    if (p.pages) { const [sp, ep] = p.pages.split(/[-–]/); L.push(`SP  - ${sp}`); if (ep) L.push(`EP  - ${ep}`); }
    if (p.doi) L.push(`DO  - ${p.doi}`);
    if (p.url) L.push(`UR  - ${p.url}`);
    tagsOf(p).forEach(t => L.push(`KW  - ${t}`));
    if (p.summary) L.push(`N1  - ${p.summary.replace(/\n+/g, ' ')}`);
    L.push('ER  - ');
    return L.join('\r\n');
  }).join('\r\n\r\n');
}
// scheda per un articolo nuovo o da modificare
function paperSheet(p = null, prefill = {}) {
  return new Promise(resolve => {
    const e = p ? { ...p } : { status: 'todo', ptype: '', ...prefill };
    let pdfFile = null;
    const usedTags = [...new Set(papers().flatMap(x => tagsOf(x)))].sort((a, b) => a.localeCompare(b, 'it'));
    const inp = (id, label, val, ph = '', extra = '') => `<label class="field"><span>${label}</span><input class="input" id="${id}" value="${esc(val || '')}" placeholder="${esc(ph)}" ${extra}></label>`;
    const idVal = e.doi || (e.pmid ? `PMID ${e.pmid}` : '') || e.url || '';
    const sh = openSheet(`
      <h2>${p ? 'Modifica l’articolo' : 'Nuovo articolo'}</h2>
      <div class="pp-doi">
        ${inp('ppDoi', 'DOI, PMID o link dell’articolo', idVal, 'Es. 10.1016/S0140-6736(16)30173-8 o il link di PubMed', 'autocomplete="off" autocapitalize="off"')}
        <button class="btn" type="button" data-pp="look">Compila</button>
      </div>
      <div class="pp-pdf"><button class="btn ghost" type="button" data-pp="pdf">${p && p.pdfId ? 'Sostituisci il PDF' : '＋ Carica il PDF'}</button><span class="hint" id="ppPdfInfo">${p && p.pdfId ? 'PDF già caricato.' : 'Non è obbligatorio: se la tua università non ha l’articolo, bastano il link e l’abstract.'}</span></div>
      <p class="hint" id="ppMsg" aria-live="polite"></p>
      ${inp('ppTitle', 'Titolo', e.title)}
      ${inp('ppAuthors', 'Autori, separati da punto e virgola', e.authors, 'Es. Smolen JS; Aletaha D')}
      <div class="grid2">${inp('ppJournal', 'Rivista', e.journal)}${inp('ppYear', 'Anno', e.year, '', 'inputmode="numeric"')}</div>
      <div class="grid3">${inp('ppVol', 'Volume', e.volume)}${inp('ppIssue', 'Numero', e.issue)}${inp('ppPages', 'Pagine', e.pages)}</div>
      <div class="grid2">
        <label class="field"><span>Tipo</span><select class="input" id="ppType"><option value="">—</option>${PAPER_TYPES.map(([k, l]) => `<option value="${k}" ${e.ptype === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <label class="field"><span>Stato</span><select class="input" id="ppStatus">${PAPER_STATUS.map(([k, l]) => `<option value="${k}" ${e.status === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      </div>
      <label class="field"><span>Cartella</span><select class="input" id="ppFolder">${paperFolderOptions(e.folderId || '')}</select></label>
      <label class="check"><input type="checkbox" id="ppStar" ${e.star ? 'checked' : ''}><span>★ Importante</span></label>
      <label class="field"><span>Tag, separati da virgole (es. la malattia)</span><input class="input" id="ppTags" value="${esc(tagsOf(e).join(', '))}" list="ppTagList" placeholder="Es. artrite reumatoide, terapia"><datalist id="ppTagList">${usedTags.map(t => `<option value="${esc(t)}">`).join('')}</datalist></label>
      <label class="field"><span>Abstract</span><textarea class="input" id="ppAbs" rows="5" placeholder="Si compila da solo dal DOI o dal PMID; altrimenti incollalo dalla pagina dell’articolo">${esc(e.abstract || '')}</textarea></label>
      <label class="field"><span>Sintesi: cosa dice, in due o tre righe</span><textarea class="input" id="ppSum" rows="3">${esc(e.summary || '')}</textarea></label>
      <label class="field"><span>Punti chiave, uno per riga</span><textarea class="input" id="ppKey" rows="4" placeholder="Es. - target: remissione o bassa attività">${esc(e.keys || '')}</textarea></label>
      <div class="modal-actions">
        <button class="btn ghost" type="button" data-pp="no">Annulla</button>
        <button class="btn primary" type="button" data-pp="ok">Salva</button>
      </div>`, { label: 'Articolo', onClose: v => resolve(v || null) });
    bindPaperFolderSelect($('#ppFolder', sh.el));
    const msg = t => { $('#ppMsg', sh.el).textContent = t; };
    const fill = (d, force = false) => {
      const map = { ppTitle: d.title, ppAuthors: d.authors, ppJournal: d.journal, ppYear: d.year, ppVol: d.volume, ppIssue: d.issue, ppPages: d.pages, ppAbs: d.abstract };
      Object.entries(map).forEach(([id, v]) => { const el = $(`#${id}`, sh.el); if (v && (force || !el.value.trim())) el.value = v; });
      if (d.guessType && !$('#ppType', sh.el).value) $('#ppType', sh.el).value = d.guessType;
      // gli identificativi trovati restano con l’articolo
      ['doi', 'pmid', 'pmcid'].forEach(k => { if (d[k]) e[k] = d[k]; });
      if (d.oa !== undefined) e.oa = d.oa;
      if (d.url && !e.url) e.url = d.url;
    };
    const look = async (raw, quiet = false) => {
      const ids = paperIds(raw);
      if (!ids.doi && !ids.pmid && !ids.pmcid) {
        if (!quiet) msg(ids.url ? 'In questo link non c’è un DOI o un PMID: il link resta salvato, scrivi i dati a mano (l’abstract puoi incollarlo).' : 'Scrivi un DOI (inizia con 10.), un PMID o il link dell’articolo.');
        return false;
      }
      msg('Cerco i dati dell’articolo…');
      try {
        const { data } = await lookupPaper(raw);
        fill(data, !p);
        msg(`Dati compilati${data.abstract ? ', con l’abstract' : ' (l’abstract non c’è: puoi incollarlo)'}${data.oa ? '. È open access: dalla pagina dell’articolo puoi estrarre il testo completo' : ''}. Controllali.`);
        return true;
      } catch (err) { msg(`${err.message}. Puoi scrivere i dati a mano.`); return false; }
    };
    $('[data-pp="look"]', sh.el).onclick = () => look($('#ppDoi', sh.el).value);
    $('#ppDoi', sh.el).addEventListener('paste', () => setTimeout(() => { if (!$('#ppTitle', sh.el).value.trim()) look($('#ppDoi', sh.el).value, true); }, 30));
    $('[data-pp="pdf"]', sh.el).onclick = () => {
      const fi = document.createElement('input');
      fi.type = 'file';
      fi.accept = 'application/pdf,.pdf';
      fi.onchange = async () => {
        const f = fi.files[0];
        if (!f) return;
        pdfFile = f;
        $('#ppPdfInfo', sh.el).textContent = `${f.name} (${fmtSize(f.size)}) sarà salvato con l’articolo.`;
        const got = await doiFromPdf(f);
        if (got.title && !$('#ppTitle', sh.el).value.trim()) $('#ppTitle', sh.el).value = got.title;
        if (got.doi && !$('#ppDoi', sh.el).value.trim()) { $('#ppDoi', sh.el).value = got.doi; await look(got.doi, true); }
        else if (!got.doi) msg('Nel PDF non ho trovato il DOI: incollalo sopra, oppure scrivi i dati a mano.');
      };
      fi.click();
    };
    $('[data-pp="no"]', sh.el).onclick = () => sh.close(null);
    $('[data-pp="ok"]', sh.el).onclick = async () => {
      const v = id => $(`#${id}`, sh.el).value.trim();
      const title = v('ppTitle');
      if (!title) { toast('Scrivi il titolo, o compila i dati dal DOI'); return; }
      const rec = p || { id: uid(), kind: 'paper', notebookId: '_papers', created: Date.now() };
      const ids = paperIds(v('ppDoi'));
      // il DOI, il PMID e il PMCID trovati valgono se il campo indica ancora lo stesso articolo
      const same = (ids.doi && ids.doi === e.doi) || (ids.pmid && ids.pmid === e.pmid) || (ids.pmcid && ids.pmcid === e.pmcid);
      const doi = ids.doi || (same ? e.doi || '' : '');
      const pmid = ids.pmid || (same ? e.pmid || '' : '');
      const pmcid = ids.pmcid || (same ? e.pmcid || '' : '');
      const fv = $('#ppFolder', sh.el).value;
      Object.assign(rec, {
        title, authors: v('ppAuthors'), journal: v('ppJournal'), year: v('ppYear'), volume: v('ppVol'), issue: v('ppIssue'), pages: v('ppPages'),
        doi, pmid, pmcid,
        url: ids.url || (doi ? `https://doi.org/${doi}` : '') || (pmid ? `https://pubmed.ncbi.nlm.nih.gov/${pmid}/` : '') || (same || !v('ppDoi') ? rec.url || e.url || '' : ''),
        ptype: $('#ppType', sh.el).value, status: $('#ppStatus', sh.el).value, star: $('#ppStar', sh.el).checked,
        tags: parseTags(v('ppTags')), abstract: $('#ppAbs', sh.el).value.trim(), summary: $('#ppSum', sh.el).value.trim(), keys: $('#ppKey', sh.el).value.trim(), updated: Date.now()
      });
      if (e.oa !== undefined && same) rec.oa = e.oa;
      if (fv && fv !== '__new') rec.folderId = fv; else delete rec.folderId;
      if (!p && (e.secIds || []).length) rec.secIds = [...e.secIds];
      if (pdfFile) {
        msg('Salvo il PDF…');
        try {
          const nb = await papersNb();
          const meta = await storePdfFile(pdfFile, { notebookId: nb.id });
          meta.name = title.slice(0, 120);
          meta.paperId = rec.id;
          await savePdfMeta(meta);
          rec.pdfId = meta.id;
        } catch (err) { toast(err.message || 'Non riesco a salvare il PDF', 'err'); return; }
      }
      await saveLink(rec);
      toast(p ? 'Articolo aggiornato' : 'Articolo salvato');
      sh.close(rec);
    };
    setTimeout(() => $('#ppDoi', sh.el)?.focus(), 40);
  });
}
const paperState = { q: '', status: '', type: '', tag: '', star: false, sort: 'new' };
function viewPapers(id, sub) {
  if (id === 'f') return viewPaperList(sub || '');
  if (id) return viewPaper(id);
  return viewPaperList('');
}
function viewPaperList(folderId) {
  const nb = paperNbSync();
  const folder = folderId && nb ? groupsOf(nb).find(g => g.id === folderId) || null : null;
  if (folderId && !folder) { location.replace('#/papers'); return; }
  const all = papers();
  const st = paperState;
  const known = new Set(paperFolders().map(g => g.id));
  const tree = folder ? groupTreeIds(nb, folder) : null;
  // “scope”: tutto quello che sta qui dentro, a qualunque livello; “here”: solo quello di questa cartella
  const scope = tree ? all.filter(p => tree.has(p.folderId)) : all;
  const here = folder ? all.filter(p => p.folderId === folder.id) : all.filter(p => !known.has(p.folderId));
  const subs = nb ? (folder ? subGroups(nb, folder) : topGroups(nb)) : [];
  const tags = [...new Set(scope.flatMap(p => tagsOf(p)))].sort((a, b) => a.localeCompare(b, 'it'));
  const cnt = k => scope.filter(p => (p.status || 'todo') === k).length;
  const nW = (n, a, b) => `${n} ${n === 1 ? a : b}`;
  const folderCard = g => {
    const t = groupTreeIds(nb, g);
    const n = all.filter(p => t.has(p.folderId)).length;
    const k = subGroups(nb, g).length;
    return `<div class="folder-card" role="link" tabindex="0" data-ppopen="${g.id}" aria-label="Apri la cartella ${esc(g.name)}">
      ${FOLDER_SVG}
      <span class="fc-main"><span class="fc-name">${esc(g.name)}</span><span class="fc-meta">${[n ? nW(n, 'articolo', 'articoli') : (k ? '' : 'Vuota'), k ? nW(k, 'cartella', 'cartelle') : ''].filter(Boolean).join(' · ')}</span></span>
      <button class="btn ghost sm grp-more" type="button" data-ppfmenu="${g.id}" aria-label="Opzioni per ${esc(g.name)}">⋯</button>
    </div>`;
  };
  const crumbs = folder ? [`<a href="#/papers">Articoli</a>`, ...groupAncestors(nb, folder).map(a => `<a href="#/papers/f/${a.id}">${esc(a.name)}</a>`)].join('<span class="fp-sep" aria-hidden="true">›</span>') : '';
  const any = all.length || paperFolders().length;
  setView(`
    ${folder ? `<nav class="back folder-path" aria-label="Percorso">${crumbs}</nav>` : ''}
    <header class="page-head">
      <div><h1 class="${folder ? 'folder-h1' : ''}">${folder ? `${FOLDER_SVG}<span>${esc(folder.name)}</span>` : 'Articoli'}</h1><p class="lede">${scope.length ? `${nW(scope.length, 'articolo', 'articoli')} · ${cnt('todo')} da leggere · ${cnt('read')} letti` : folder ? 'Cartella vuota.' : 'La tua bibliografia: articoli, linee guida e review, con abstract, sintesi, tag e collegamenti alle sezioni e alle note cliniche.'}</p></div>
      <div class="actions">
        <button class="btn primary" type="button" data-act="pp-new">Nuovo articolo</button>
        <button class="btn" type="button" data-act="pp-folder">Nuova cartella</button>
        ${scope.length ? '<button class="btn ghost" type="button" data-act="pp-ris" title="Per Zotero, Mendeley, EndNote">Esporta (RIS)</button>' : ''}
        ${folder ? `<button class="btn ghost" type="button" data-ppfmenu="${folder.id}">Opzioni</button>` : ''}
      </div>
    </header>
    ${any ? `
      ${scope.length ? `<input type="search" class="input search" id="ppQ" placeholder="${folder ? 'Cerca in questa cartella' : 'Cerca per titolo, autore, rivista, tag, abstract'}" aria-label="Cerca negli articoli" value="${esc(st.q)}">
      <div class="tag-cloud">
        ${PAPER_STATUS.map(([k, l]) => `<button type="button" class="tag ${st.status === k ? 'on' : ''}" data-pps="${k}" aria-pressed="${st.status === k}">${l} <small>${cnt(k)}</small></button>`).join('')}
        <button type="button" class="tag ${st.star ? 'on' : ''}" data-ppstar aria-pressed="${st.star}">★ Importanti</button>
      </div>
      <div class="tag-cloud">${PAPER_TYPES.filter(([k]) => scope.some(p => p.ptype === k)).map(([k, l]) => `<button type="button" class="tag ${st.type === k ? 'on' : ''}" data-ppt="${k}" aria-pressed="${st.type === k}">${l}</button>`).join('')}</div>
      ${tags.length ? `<div class="tag-cloud">${tags.map(t => `<button type="button" class="tag ${st.tag === t ? 'on' : ''}" data-pptag="${esc(t)}" aria-pressed="${st.tag === t}">#${esc(t)}</button>`).join('')}</div>` : ''}
      <label class="field pp-sort"><span>Ordina</span><select class="input" id="ppSort">${[['new', 'Aggiunti di recente'], ['year', 'Anno, i più recenti'], ['title', 'Titolo']].map(([k, l]) => `<option value="${k}" ${st.sort === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>` : ''}
      <div id="ppFolders"></div>
      <ul class="list" id="ppList"></ul>` : `
      <div class="empty"><p>Incolla il DOI, il PMID o il link di un articolo, oppure carica il suo PDF: titolo, autori, rivista, anno e abstract si compilano da soli. Se la tua università non ha l’articolo, ti restano il link e l’abstract. Con le cartelle li dividi come sul computer.</p><button class="btn primary" type="button" data-act="pp-new">Nuovo articolo</button></div>`}`);
  const filtering = () => !!(st.q.trim() || st.status || st.type || st.tag || st.star);
  const filtered = () => {
    const f = foldAccents(st.q);
    let list = (filtering() ? scope : here).filter(p => (!st.status || (p.status || 'todo') === st.status) && (!st.type || p.ptype === st.type) && (!st.tag || tagsOf(p).includes(st.tag)) && (!st.star || p.star)
      && (!f || foldAccents(`${p.title} ${p.authors} ${p.journal} ${p.year} ${tagsOf(p).join(' ')} ${p.summary} ${p.keys} ${p.abstract || ''} ${String(p.text || '').slice(0, 30000)}`).includes(f)));
    list = list.sort(st.sort === 'year' ? (a, b) => (+b.year || 0) - (+a.year || 0) : st.sort === 'title' ? (a, b) => a.title.localeCompare(b.title, 'it') : (a, b) => (b.created || 0) - (a.created || 0));
    return list;
  };
  const draw = () => {
    const box = $('#ppList');
    if (!box) return;
    const fBox = $('#ppFolders');
    // le cartelle si vedono quando non stai cercando; cercando, la ricerca entra in tutte quelle qui dentro
    fBox.innerHTML = !filtering() && subs.length ? `<div class="folder-grid">${subs.map(folderCard).join('')}</div>${here.length ? '<h2 class="sub">Articoli</h2>' : ''}` : '';
    const list = filtered();
    box.innerHTML = list.map(p => {
      const [ak, al] = paperAccess(p);
      const where = filtering() && paperFolderText(p) && p.folderId !== (folder && folder.id) ? paperFolderText(p) : '';
      return `<li><a class="row pp-row" href="#/papers/${p.id}"><span class="row-main">
      <span class="row-title">${p.star ? '<span class="pp-star">★</span> ' : ''}${esc(p.title)}</span>
      <span class="row-sub">${esc([authorsShort(p), p.journal, p.year].filter(Boolean).join(' · '))}${where ? ` · 📁 ${esc(where)}` : ''}</span>
      <span class="tags">${p.ptype ? `<span class="tag">${esc(PAPER_TYPES.find(t => t[0] === p.ptype)?.[1] || '')}</span>` : ''}${tagsOf(p).map(t => `<span class="tag">#${esc(t)}</span>`).join('')}<span class="tag pp-acc pp-acc-${ak}">${al}</span></span>
    </span><span class="pill ${p.status === 'read' ? 'soft' : p.status === 'reading' ? 'due' : ''}">${esc(PAPER_STATUS.find(s => s[0] === (p.status || 'todo'))[1])}</span></a></li>`;
    }).join('') || (filtering() ? '<li class="hint">Nessun articolo corrisponde.</li>' : subs.length ? '' : '<li class="hint">Nessun articolo qui: aggiungine uno o spostane qui uno che hai già (dalla sua pagina, Sposta in una cartella).</li>');
  };
  draw();
  const openF = el => go(`#/papers/f/${el.dataset.ppopen}`);
  const fMenu = id => { const g = paperFolders().find(x => x.id === id); if (g) paperFolderMenu(g, !!folder && folder.id === g.id); };
  on('.page-head [data-ppfmenu]', 'click', e => fMenu(e.currentTarget.dataset.ppfmenu));
  // le cartelle si ridisegnano con la ricerca: l’ascoltatore sta sul loro contenitore
  const fBox = $('#ppFolders');
  if (fBox) {
    fBox.addEventListener('click', e => {
      const m = e.target.closest('[data-ppfmenu]');
      if (m) { e.stopPropagation(); fMenu(m.dataset.ppfmenu); return; }
      const c = e.target.closest('[data-ppopen]');
      if (c) openF(c);
    });
    fBox.addEventListener('keydown', e => { const c = e.target.closest('[data-ppopen]'); if (c && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openF(c); } });
  }
  $('#ppQ')?.addEventListener('input', e => { st.q = e.target.value; draw(); });
  $('#ppSort')?.addEventListener('change', e => { st.sort = e.target.value; draw(); });
  const chip = (sel, key, get) => on(sel, 'click', e => { const v = get(e.currentTarget); st[key] = st[key] === v ? (typeof v === 'boolean' ? false : '') : v; route(); });
  chip('[data-pps]', 'status', b => b.dataset.pps);
  chip('[data-ppt]', 'type', b => b.dataset.ppt);
  chip('[data-pptag]', 'tag', b => b.dataset.pptag);
  on('[data-ppstar]', 'click', () => { st.star = !st.star; route(); });
  on('[data-act="pp-new"]', 'click', async () => { const p = await paperSheet(null, folder ? { folderId: folder.id } : {}); if (p) go(`#/papers/${p.id}`); });
  on('[data-act="pp-folder"]', 'click', async () => { if (await newPaperFolder(folder ? folder.id : null)) { toast('Cartella creata'); route(); } });
  on('[data-act="pp-ris"]', 'click', () => {
    const list = filtering() ? filtered() : scope;
    downloadBlob(new Blob([risOf(list)], { type: 'application/x-research-info-systems' }), `articoli-${todayStr()}.ris`);
    toast(`${list.length} articoli esportati: aprili con Zotero, Mendeley o EndNote`);
  });
}
function viewPaper(id) {
  const p = paperById(id);
  if (!p) return notFound('Questo articolo');
  const notes = clinicalNotes().filter(n => (n.papers || []).includes(p.id));
  const secs = (p.secIds || []).map(secById).filter(Boolean);
  const pdf = p.pdfId ? pdfById(p.pdfId) : null;
  const tl = PAPER_TYPES.find(t => t[0] === p.ptype)?.[1];
  const fpath = paperFolderPath(p);
  const [ak, al] = paperAccess(p);
  const hasText = !!String(p.text || '').trim();
  const words = hasText ? p.text.split(/\s+/).length : 0;
  const fromName = { pdf: 'dal PDF', pmc: 'da PubMed Central (open access)', paste: 'incollato da te' }[p.textFrom] || '';
  setView(`<div id="ppDetail">
    <nav class="back folder-path" aria-label="Percorso"><a href="#/papers">Articoli</a>${fpath.map(g => `<span class="fp-sep" aria-hidden="true">›</span><a href="#/papers/f/${g.id}">${esc(g.name)}</a>`).join('')}</nav>
    <header class="page-head pp-head">
      <div>
        <h1>${p.star ? '<span class="pp-star">★</span> ' : ''}${esc(p.title)}</h1>
        <p class="lede">${esc(String(p.authors || '').split(/\s*;\s*/).filter(Boolean).join(', '))}</p>
        <p class="meta">${esc([p.journal, [p.year, p.volume && `vol. ${p.volume}`, p.issue && `n. ${p.issue}`, p.pages && `pp. ${p.pages}`].filter(Boolean).join(', '), tl].filter(Boolean).join(' · '))} <span class="tag pp-acc pp-acc-${ak}">${al}</span>${p.oa ? ' <span class="tag">Open access</span>' : ''}</p>
      </div>
    </header>
    <div class="row-actions">
      ${pdf ? `<a class="btn primary" href="#/pdf/${pdf.id}">Apri il PDF</a><button class="btn" type="button" data-act="pp-split">⇆ Affianca</button>` : '<button class="btn" type="button" data-act="pp-edit">＋ Carica il PDF</button>'}
      ${p.url ? `<a class="btn" href="${esc(safeUrl(p.url))}" target="_blank" rel="noopener">Apri online</a>` : ''}
      <a class="btn ghost" href="${p.pmid ? `https://pubmed.ncbi.nlm.nih.gov/${encodeURIComponent(p.pmid)}/` : `https://pubmed.ncbi.nlm.nih.gov/?term=${encodeURIComponent(p.doi || p.title)}`}" target="_blank" rel="noopener">PubMed</a>
      <button class="btn ${pdf || hasText ? 'ghost' : 'primary'}" type="button" data-act="pp-extract" title="Dal PDF, oppure il testo completo se l’articolo è open access, oppure almeno l’abstract">${hasText ? 'Estrai di nuovo il testo' : 'Estrai il testo'}</button>
      <button class="btn ghost" type="button" data-act="pp-paste">Incolla il testo</button>
      <button class="btn ghost" type="button" data-act="pp-cite">Copia la citazione</button>
      <button class="btn ghost" type="button" data-act="pp-move">Sposta in una cartella</button>
      <button class="btn ghost" type="button" data-act="pp-edit">Modifica</button>
      ${pdf || hasText || p.abstract ? '<button class="btn ghost" type="button" data-act="pp-ai">✨ Sintesi con l’AI</button>' : ''}
    </div>
    <div class="pp-status inline">
      <div class="seg" role="radiogroup" aria-label="Stato">${PAPER_STATUS.map(([k, l]) => `<button type="button" role="radio" data-ppset="${k}" aria-checked="${(p.status || 'todo') === k}">${l}</button>`).join('')}</div>
      <button type="button" class="btn sm ${p.star ? 'primary' : 'ghost'}" data-act="pp-star" aria-pressed="${!!p.star}">★ ${p.star ? 'Importante' : 'Segna importante'}</button>
    </div>
    ${tagsOf(p).length ? `<div class="tags">${tagsOf(p).map(t => `<span class="tag">#${esc(t)}</span>`).join('')}</div>` : ''}
    <div class="notes pp-body">
      ${p.abstract ? `<h2>Abstract</h2>${renderMd(p.abstract)}` : '<p class="hint">Nessun abstract: “Estrai il testo” prova a prenderlo da PubMed, oppure “Incolla il testo”.</p>'}
      ${p.summary ? `<h2>Sintesi</h2>${renderMd(p.summary)}` : '<p class="hint">Nessuna sintesi: in Modifica scrivi in due o tre righe cosa dice, oppure usa ✨ Sintesi con l’AI.</p>'}
      ${p.keys ? `<h2>Punti chiave</h2>${renderMd(p.keys.split('\n').map(l => (l.trim() && !/^\s*[-*\d]/.test(l) ? `- ${l.trim()}` : l)).join('\n'))}` : ''}
    </div>
    ${hasText || p.abstract ? `<details class="pp-text" ${hasText ? '' : 'hidden'}>
      <summary>Testo dell’articolo · ${words.toLocaleString('it')} parole${fromName ? `, ${fromName}` : ''}</summary>
      <div class="notes pp-text-body"></div>
    </details>
    <div class="row-actions"><button class="btn sm" type="button" data-act="pp-tosec">${hasText ? 'Metti il testo in una sezione' : 'Metti l’abstract in una sezione'}</button>${hasText ? '<button class="btn sm ghost" type="button" data-act="pp-untext">Togli il testo</button>' : ''}</div>` : ''}
    <div class="fonti">
      <h3>Sezioni collegate</h3>
      <div class="tags">${secs.map(s => `<a class="tag" href="#/sec/${s.id}/papers">${esc(s.title)} <span class="tag-x" data-ppsunl="${s.id}" role="button" aria-label="Scollega">×</span></a>`).join('') || '<span class="hint">Nessuna. Le sezioni collegate mostrano l’articolo nella loro scheda Articoli.</span>'}</div>
      <button class="btn sm ghost" type="button" data-act="pp-linksec">＋ Collega a una sezione</button>
    </div>
    <div class="fonti">
      <h3>Note cliniche collegate</h3>
      <div class="tags">${notes.map(n => `<button type="button" class="tag" data-cnopen="${n.id}">${esc(n.title)} <span class="tag-x" data-ppunl="${n.id}" role="button" aria-label="Scollega">×</span></button>`).join('') || '<span class="hint">Nessuna.</span>'}</div>
      <input type="search" class="input" id="ppCnQ" placeholder="＋ Collega a una nota clinica: scrivi il nome" autocomplete="off">
      <ul class="list pick-list sp-link-res" id="ppCnRes"></ul>
    </div>
    <p class="hint pp-cite">${esc(citation(p))}</p>
    <div class="row-actions"><button class="btn ghost danger" type="button" data-act="pp-del">Elimina l’articolo</button></div>
    </div>`);
  // il testo lungo si disegna solo quando lo apri
  const det = $('.pp-text');
  if (det) det.addEventListener('toggle', () => { const b = $('.pp-text-body', det); if (det.open && !b.childElementCount) { b.innerHTML = renderMd(p.text); setupFolds(b, `paper:${p.id}`); } });
  on('[data-act="pp-edit"]', 'click', async () => { if (await paperSheet(p)) route(); });
  on('[data-act="pp-split"]', 'click', () => Split.show({ kind: 'pdf', id: pdf.id, page: pdf.lastPage || 1 }));
  on('[data-act="pp-ai"]', 'click', async () => { if (await paperAiSummary(p)) route(); });
  on('[data-act="pp-move"]', 'click', async () => { if (await movePaperSheet(p)) route(); });
  on('[data-act="pp-paste"]', 'click', async () => { if (await pastePaperText(p)) route(); });
  on('[data-act="pp-tosec"]', 'click', async () => { if (await paperToSection(p)) route(); });
  on('[data-act="pp-untext"]', 'click', async () => {
    const ok = await modal({ title: 'Togliere il testo?', text: 'Restano l’abstract, la sintesi, i punti chiave e il PDF. Le sezioni in cui l’hai già messo non cambiano.', confirm: 'Togli', danger: true });
    if (!ok) return;
    delete p.text; delete p.textFrom; delete p.textOn;
    await saveLink(p);
    route();
  });
  on('[data-act="pp-extract"]', 'click', async e => {
    const btn = e.currentTarget;
    btn.disabled = true;
    const wait = toast('Cerco il testo dell’articolo…');
    const hadAbs = !!p.abstract;
    try {
      const r = await extractPaperText(p);
      if (r.text) {
        p.text = r.text; p.textFrom = r.from; p.textOn = todayStr();
        toast(r.from === 'pdf' ? `Testo estratto dal PDF: ${r.text.split(/\s+/).length.toLocaleString('it')} parole` : 'Testo completo preso da PubMed Central (l’articolo è open access)');
      } else if (r.from === 'abstract') toast(hadAbs ? 'Il testo completo non è disponibile gratis: hai già l’abstract. Se lo leggi altrove, usa “Incolla il testo”.' : 'Il testo completo non è disponibile gratis: ho salvato l’abstract');
      else toast(p.doi || p.pmid || p.pmcid ? 'Non trovo né il testo né l’abstract: usa “Incolla il testo”' : 'Senza DOI o PMID non posso cercarlo: carica il PDF o usa “Incolla il testo”', 'err');
      await saveLink(p);
    } catch (err) { toast(err.message || 'Non riesco a estrarre il testo', 'err'); }
    finally { if (wait && wait.remove) wait.remove(); }
    route();
  });
  on('[data-act="pp-linksec"]', 'click', async () => {
    const s = await pickSectionSheet('Collega l’articolo a una sezione');
    if (!s) return;
    await linkPaperSec(p, s.id, true);
    toast(`Collegato a “${s.title}”`);
    route();
  });
  on('[data-act="pp-cite"]', 'click', async () => { try { await navigator.clipboard.writeText(citation(p)); toast('Citazione copiata'); } catch { toast('Non riesco a copiare: selezionala qui sotto', 'err'); } });
  on('[data-act="pp-star"]', 'click', async () => { p.star = !p.star; await saveLink(p); route(); });
  on('[data-ppset]', 'click', async e => { p.status = e.currentTarget.dataset.ppset; if (p.status === 'read' && !p.readOn) p.readOn = todayStr(); await saveLink(p); route(); });
  on('[data-act="pp-del"]', 'click', async () => {
    const ok = await modal({ title: 'Eliminare l’articolo?', text: pdf ? 'Sparisce dalla bibliografia, dalle sezioni e dalle note cliniche collegate. Il PDF resta nella libreria: se non ti serve, eliminalo da lì.' : 'Sparisce dalla bibliografia, dalle sezioni e dalle note cliniche collegate.', confirm: 'Elimina', danger: true });
    if (!ok) return;
    for (const n of notes) { n.papers = n.papers.filter(x => x !== p.id); await saveLink(n); }
    await removeRecords([{ store: 'links', rec: p }]);
    toast('Articolo eliminato');
    go(p.folderId && paperFolderOf(p) ? `#/papers/f/${p.folderId}` : '#/papers');
  });
  // l’ascoltatore sta sulla pagina dell’articolo, che sparisce quando cambi pagina
  $('#ppDetail').addEventListener('click', async e => {
    const su = e.target.closest('[data-ppsunl]');
    if (su) { e.preventDefault(); e.stopPropagation(); await linkPaperSec(p, su.dataset.ppsunl, false); route(); return; }
    const un = e.target.closest('[data-ppunl]');
    if (un) { e.stopPropagation(); const n = clinicalNotes().find(x => x.id === un.dataset.ppunl); if (n) { n.papers = (n.papers || []).filter(x => x !== p.id); await saveLink(n); route(); } return; }
    const o = e.target.closest('[data-cnopen]');
    if (o) { showClinicNote(o.dataset.cnopen); return; }
    const add = e.target.closest('[data-pplink]');
    if (add) { const n = clinicalNotes().find(x => x.id === add.dataset.pplink); if (n) { n.papers = [...new Set([...(n.papers || []), p.id])]; await saveLink(n); toast(`Collegato a “${n.title}”`); route(); } }
  });
  $('#ppCnQ').addEventListener('input', e => {
    const f = foldAccents(e.target.value.trim());
    const hits = f ? clinicalNotes().filter(n => !(n.papers || []).includes(p.id) && foldAccents(n.title).includes(f)).slice(0, 8) : [];
    $('#ppCnRes').innerHTML = hits.map(n => `<li><button type="button" class="row" data-pplink="${n.id}"><span class="row-main"><span class="row-title">${esc(n.title)}</span></span></button></li>`).join('') || (f ? '<li class="hint">Nessuna nota clinica con questo nome.</li>' : '');
  });
}

/* ---------- v4.04: la scheda Articoli dentro una sezione ----------
   Gli articoli collegati alla sezione, con abstract e sintesi a portata di mano. */
function modePapers(sec, body) {
  const draw = () => {
    const list = papersOfSec(sec);
    const tab = $(`.tabs a[href="#/sec/${sec.id}/papers"]`);
    if (tab) tab.textContent = `Articoli${list.length ? ` (${list.length})` : ''}`;
    body.innerHTML = `
      <div class="spp-add">
        <input type="search" class="input" id="sppQ" placeholder="＋ Collega un articolo che hai già: titolo, autore, tag, DOI" autocomplete="off" aria-label="Cerca un articolo da collegare">
        <button class="btn primary" type="button" data-spp="new">Nuovo articolo</button>
      </div>
      <ul class="list pick-list sp-link-res" id="sppRes"></ul>
      ${list.length ? `<ul class="spp-list">${list.map(p => {
        const [ak, al] = paperAccess(p);
        const pdf = p.pdfId ? pdfById(p.pdfId) : null;
        return `<li class="spp-card" data-pid="${p.id}">
          <div class="spp-top"><a class="spp-title" href="#/papers/${p.id}">${p.star ? '<span class="pp-star">★</span> ' : ''}${esc(p.title)}</a>
            <span class="pill ${p.status === 'read' ? 'soft' : p.status === 'reading' ? 'due' : ''}">${esc(PAPER_STATUS.find(s => s[0] === (p.status || 'todo'))[1])}</span></div>
          <p class="meta">${esc([authorsShort(p), p.journal, p.year, PAPER_TYPES.find(t => t[0] === p.ptype)?.[1]].filter(Boolean).join(' · '))} <span class="tag pp-acc pp-acc-${ak}">${al}</span></p>
          ${p.summary ? `<div class="notes spp-sum">${renderMd(p.summary)}</div>` : ''}
          ${p.abstract ? `<details class="spp-abs"><summary>Abstract</summary><div class="notes">${renderMd(p.abstract)}</div></details>` : ''}
          ${p.keys ? `<details class="spp-abs"><summary>Punti chiave</summary><div class="notes">${renderMd(p.keys.split('\n').map(l => (l.trim() && !/^\s*[-*\d]/.test(l) ? `- ${l.trim()}` : l)).join('\n'))}</div></details>` : ''}
          <div class="row-actions">
            <a class="btn sm" href="#/papers/${p.id}">Scheda</a>
            ${pdf ? `<button class="btn sm" type="button" data-spp="split" data-pdf="${pdf.id}">⇆ PDF accanto</button>` : ''}
            ${p.url ? `<a class="btn sm ghost" href="${esc(safeUrl(p.url))}" target="_blank" rel="noopener">Apri online</a>` : ''}
            <button class="btn sm ghost" type="button" data-spp="unlink">Scollega</button>
          </div>
        </li>`;
      }).join('')}</ul>` : `
        <div class="empty"><p>Gli articoli scientifici di questo argomento: con DOI, PMID o link si compilano da soli, con l’abstract anche quando la tua università non ha il testo completo. Restano anche nella pagina Articoli, nelle loro cartelle.</p></div>`}`;
  };
  draw();
  body.addEventListener('input', e => {
    if (e.target.id !== 'sppQ') return;
    const f = foldAccents(e.target.value.trim());
    const linked = new Set(papersOfSec(sec).map(p => p.id));
    const hits = f ? papers().filter(p => !linked.has(p.id) && foldAccents(`${p.title} ${p.authors} ${p.journal} ${p.year} ${p.doi || ''} ${p.pmid || ''} ${tagsOf(p).join(' ')}`).includes(f)).slice(0, 8) : [];
    $('#sppRes', body).innerHTML = hits.map(p => `<li><button type="button" class="row" data-spplink="${p.id}"><span class="row-main"><span class="row-title">${esc(p.title)}</span><span class="row-sub">${esc([authorsShort(p), p.journal, p.year, paperFolderText(p)].filter(Boolean).join(' · '))}</span></span></button></li>`).join('')
      || (f ? '<li class="hint">Nessun articolo con questo testo: tocca “Nuovo articolo” e incolla DOI, PMID o link.</li>' : '');
  });
  body.addEventListener('click', async e => {
    const l = e.target.closest('[data-spplink]');
    if (l) { const p = paperById(l.dataset.spplink); if (p) { await linkPaperSec(p, sec.id, true); toast('Articolo collegato'); draw(); } return; }
    const b = e.target.closest('[data-spp]');
    if (!b) return;
    const k = b.dataset.spp;
    if (k === 'new') {
      // la cartella proposta è quella dell’ultimo articolo collegato a questa sezione
      const last = papersOfSec(sec).slice(-1)[0];
      const p = await paperSheet(null, { secIds: [sec.id], folderId: last && paperFolderOf(last) ? last.folderId : '' });
      if (p) draw();
      return;
    }
    const p = paperById(b.closest('[data-pid]')?.dataset.pid);
    if (!p) return;
    if (k === 'split') { Split.show({ kind: 'pdf', id: b.dataset.pdf, page: pdfById(b.dataset.pdf)?.lastPage || 1 }); return; }
    if (k === 'unlink') { await linkPaperSec(p, sec.id, false); toast('Articolo scollegato dalla sezione (resta in Articoli)'); draw(); }
  });
}

/* ---------- v3.72: dal PDF a una nota clinica che c’è già ---------- */
const CN_FIELDS = [['body', 'Note'], ['dxCriteria', 'Diagnosi: criteri'], ['dxFirst', 'Esami di primo livello'], ['dxSecond', 'Esami di secondo livello'], ['therapy', 'Terapia'], ['complications', 'Complicanze'], ['prognosis', 'Prognosi'], ['staging', 'Stadiazione o classificazione'], ['risk', 'Fattori di rischio'], ['ddxText', 'Diagnosi differenziale']];
function addToClinicNoteSheet(text, { source = '', paperId = '' } = {}) {
  return new Promise(resolve => {
    const all = clinicalNotes().slice().sort((a, b) => (b.updated || b.created || 0) - (a.updated || a.created || 0));
    if (!all.length) { toast('Non hai ancora note cliniche: creane una con “Nuova nota clinica”'); resolve(false); return; }
    let picked = null;
    const sh = openSheet(`
      <h2>Aggiungi a una nota clinica</h2>
      <blockquote class="pdf-quote">${esc(text.slice(0, 500))}${text.length > 500 ? '…' : ''}</blockquote>
      <input type="search" class="input" id="acQ" placeholder="Cerca la nota: scrivi il nome della malattia" autocomplete="off">
      <ul class="list pick-list sp-link-res" id="acList"></ul>
      <label class="field"><span>Dove</span><select class="input" id="acField">${CN_FIELDS.map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></label>
      ${source ? `<label class="check"><input type="checkbox" id="acSrc" checked><span>Aggiungi la fonte: ${esc(source.slice(0, 120))}</span></label>` : ''}
      <div class="modal-actions"><button class="btn ghost" type="button" data-ac="no">Annulla</button><button class="btn primary" type="button" data-ac="ok">Aggiungi</button></div>`, { label: 'Aggiungi a una nota clinica', onClose: v => resolve(v || false) });
    const draw = () => {
      const f = foldAccents($('#acQ', sh.el).value.trim());
      const list = all.filter(n => !f || foldAccents(`${n.title} ${(n.symptoms || []).join(' ')}`).includes(f)).slice(0, f ? 30 : 8);
      $('#acList', sh.el).innerHTML = list.map(n => `<li><button type="button" class="row ${picked === n ? 'on' : ''}" data-acn="${n.id}"><span class="row-main"><span class="row-title">${esc(n.title)}</span>${n.specialty ? `<span class="row-sub">${esc(n.specialty)}</span>` : ''}</span></button></li>`).join('') || '<li class="hint">Nessuna nota con questo nome.</li>';
    };
    draw();
    $('#acQ', sh.el).addEventListener('input', draw);
    sh.el.addEventListener('click', e => { const b = e.target.closest('[data-acn]'); if (b) { picked = all.find(n => n.id === b.dataset.acn); draw(); } });
    $('[data-ac="no"]', sh.el).onclick = () => sh.close(false);
    $('[data-ac="ok"]', sh.el).onclick = async () => {
      if (!picked) { toast('Tocca la nota a cui aggiungerlo'); return; }
      const k = $('#acField', sh.el).value;
      // come voce di elenco, così le aggiunte successive restano in ordine
      const add = /^\s*-\s/.test(text) ? text.trim() : `- ${text.replace(/\s*\n\s*/g, ' ').trim()}`;
      picked[k] = `${String(picked[k] || '').trimEnd()}${picked[k] ? '\n' : ''}${add}`;
      if (source && $('#acSrc', sh.el)?.checked) picked.sources = [...new Set([...sourcesOf(picked), source])];
      if (paperId) picked.papers = [...new Set([...(picked.papers || []), paperId])];
      picked.updated = Date.now();
      await saveLink(picked);
      const n = picked;
      toast(`Aggiunto a “${n.title}” › ${CN_FIELDS.find(f => f[0] === k)[1]}`, '', { label: 'Apri', fn: () => showClinicNote(n.id) });
      sh.close(true);
    };
    setTimeout(() => $('#acQ', sh.el)?.focus(), 40);
  });
}

/* ---------- v3.72: sintesi di un articolo con l’AI ---------- */
const PAPER_AI_SYS = `Sei un medico specialista che aiuta una studentessa di medicina a schedare un articolo scientifico per la sua bibliografia.
Leggi l’ARTICOLO e rispondi SOLO con JSON valido, in italiano, senza altro testo:
{"sintesi": "2-3 frasi: la domanda o lo scopo, come è stato fatto lo studio (se è uno studio), il messaggio principale", "punti": ["da 5 a 8 punti chiave brevi, con i numeri importanti se ci sono (percentuali, rischi, criteri, dosi)"], "tipo": "uno tra guide, sr, review, rct, obs, case, other (linee guida, review sistematica o meta-analisi, review narrativa, trial randomizzato, studio osservazionale, case report, altro)", "tag": ["da 2 a 4 tag brevi in minuscolo: le malattie o i temi principali"]}`;
const blobToB64 = blob => new Promise(res => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1]); fr.readAsDataURL(blob); });
async function paperAiSummary(p) {
  if (!AI.ready()) { toast('Serve la chiave di Gemini o di Claude in Impostazioni'); return false; }
  const meta = p.pdfId ? pdfById(p.pdfId) : null;
  // v4.04: senza PDF basta il testo estratto o incollato, oppure l’abstract
  const plain = String(p.text || '').trim() ? p.text : String(p.abstract || '').trim() ? `ABSTRACT (il testo completo non è disponibile):\n${p.abstract}` : '';
  if (!meta && !plain) { toast('Carica il PDF, estrai il testo o scrivi l’abstract'); return false; }
  const rec = meta ? await DB.run('pdfblobs', 'readonly', tx => tx.objectStore('pdfblobs').get(meta.id)) : null;
  if (meta && (!rec || !rec.blob) && !plain) { toast('Il PDF non è su questo dispositivo: aprilo una volta dalla libreria', 'err'); return false; }
  const wait = toast('L’AI sta leggendo l’articolo… (può volerci un minuto)');
  let j;
  try {
    let opts;
    if (!rec || !rec.blob) opts = { text: `Titolo: ${p.title}\n\nARTICOLO:\n${plain.slice(0, 60000)}` };
    else if (rec.blob.size < 15 * 1048576) opts = { pdfBase64: await blobToB64(rec.blob), text: `Titolo: ${p.title}` };
    else {
      // PDF molto grande: le prime pagine come testo
      await ensurePdfJs();
      const doc = await window.pdfjsLib.getDocument({ data: new Uint8Array(await rec.blob.arrayBuffer()) }).promise;
      let t = '';
      for (let n = 1; n <= Math.min(doc.numPages, 15) && t.length < 60000; n++) t += `\n${await pageText(doc, n)}`;
      doc.destroy();
      opts = { text: `Titolo: ${p.title}\n\nARTICOLO:\n${t.slice(0, 60000)}` };
    }
    const r = await AI.generate({ system: PAPER_AI_SYS, maxTokens: 3000, ...opts });
    const m = String(r.text || '').match(/\{[\s\S]*\}/);
    j = JSON.parse(m ? m[0] : '{}');
  } catch (err) { toast(err.message || 'La sintesi non è riuscita: riprova', 'err'); return false; }
  finally { if (wait && wait.remove) wait.remove(); }
  return new Promise(resolve => {
    const sh = openSheet(`
      <h2>Sintesi proposta dall’AI</h2>
      <p class="hint">Controlla e correggi: viene salvata solo quando tocchi Salva.</p>
      <label class="field"><span>Sintesi</span><textarea class="input" id="paSum" rows="4">${esc(String(j.sintesi || ''))}</textarea></label>
      <label class="field"><span>Punti chiave, uno per riga</span><textarea class="input" id="paKey" rows="7">${esc((j.punti || []).map(x => `- ${String(x).replace(/^[-•]\s*/, '')}`).join('\n'))}</textarea></label>
      <div class="grid2">
        <label class="field"><span>Tipo</span><select class="input" id="paType"><option value="">—</option>${PAPER_TYPES.map(([k, l]) => `<option value="${k}" ${(p.ptype || j.tipo) === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <label class="field"><span>Tag</span><input class="input" id="paTags" value="${esc([...new Set([...tagsOf(p), ...(j.tag || []).map(t => String(t).toLowerCase().trim())])].join(', '))}"></label>
      </div>
      ${p.summary || p.keys ? '<p class="hint warn-hint">L’articolo ha già una sintesi o dei punti chiave: salvando li sostituisci.</p>' : ''}
      <div class="modal-actions"><button class="btn ghost" type="button" data-pa="no">Annulla</button><button class="btn primary" type="button" data-pa="ok">Salva</button></div>`, { label: 'Sintesi con l’AI', onClose: v => resolve(!!v) });
    $('[data-pa="no"]', sh.el).onclick = () => sh.close(false);
    $('[data-pa="ok"]', sh.el).onclick = async () => {
      p.summary = $('#paSum', sh.el).value.trim();
      p.keys = $('#paKey', sh.el).value.trim();
      p.ptype = $('#paType', sh.el).value || p.ptype;
      p.tags = parseTags($('#paTags', sh.el).value);
      p.aiSummary = todayStr();
      await saveLink(p);
      toast('Sintesi salvata');
      sh.close(true);
    };
  });
}

/* ---------- v3.80: un ritaglio dal PDF nell’atlante ----------
   Nuova scheda (nome, apparato o esame, regione o quadro, tag) oppure una scheda
   che c’è già; l’immagine va sotto “Immagine” (o “Immagini”), la fonte è il PDF e la pagina. */
function saveCropToAtlas(kind, canvas, source, origin = null) {
  const cfg = SPECIALS[kind];
  const nbx = specialNb(kind);
  const others = nbx ? secsOf(nbx.id) : [];
  const groups = [...new Set(others.map(s => s.sp?.group).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'it'));
  const last = S()[`cropType_${kind}`] || Object.keys(cfg.types)[0];
  const preview = canvas.toDataURL('image/jpeg', 0.7);
  return new Promise(resolve => {
    let mode = 'new', picked = null;
    const sh = openSheet(`
      <h2>${esc(cfg.name)}</h2>
      <img class="crop-prev" src="${preview}" alt="Il ritaglio">
      <div class="seg" role="tablist" aria-label="Dove">
        <button type="button" data-cm="new" aria-selected="true">Nuova scheda</button>
        <button type="button" data-cm="add" aria-selected="false" ${others.length ? '' : 'disabled'}>Aggiungi a una scheda</button>
      </div>
      <div class="cm-new">
        <label class="field"><span>Nome</span><input class="input" id="cpTitle" placeholder="${esc(cfg.namePh || '')}"></label>
        <div class="grid2">
          <label class="field"><span>${esc(cfg.typeLabel)}</span><select class="input" id="cpType">${Object.entries(cfg.types).map(([k, l]) => `<option value="${k}" ${k === last ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
          <label class="field"><span>${esc(cfg.groupLabel || 'Gruppo')}</span><input class="input" id="cpGroup" list="cpGroups" placeholder="${esc(cfg.groupPh || '')}"><datalist id="cpGroups">${groups.map(g => `<option value="${esc(g)}">`).join('')}</datalist></label>
        </div>
        <label class="field"><span>Tag, separati da virgole</span><input class="input" id="cpTags" placeholder="Es. esame, da ripassare"></label>
      </div>
      <div class="cm-add" hidden>
        <input type="search" class="input" id="cpQ" placeholder="Cerca la scheda" autocomplete="off">
        <ul class="list pick-list" id="cpList"></ul>
      </div>
      <p class="hint">Fonte: ${esc(source)}</p>
      <label class="check"><input type="checkbox" id="cpLab"><span>Poi segna le strutture con le etichette</span></label>
      <div class="modal-actions"><button class="btn ghost" type="button" data-cp="no">Annulla</button><button class="btn primary" type="button" data-cp="ok">Salva nell’atlante</button></div>`, { label: cfg.name, onClose: v => resolve(v || null) });
    const drawList = () => {
      const f = foldAccents($('#cpQ', sh.el).value.trim());
      const list = others.filter(s => !f || foldAccents(`${s.title} ${s.sp?.group || ''} ${tagsOf(s).join(' ')}`).includes(f)).sort((a, b) => (b.updated || b.created || 0) - (a.updated || a.created || 0)).slice(0, 30);
      $('#cpList', sh.el).innerHTML = list.map(s => `<li><button type="button" class="row ${picked === s ? 'on' : ''}" data-cps="${s.id}"><span class="row-main"><span class="row-title">${esc(s.title)}</span><span class="row-sub">${esc(specialMetaBits(s).join(' · '))}</span></span></button></li>`).join('') || '<li class="hint">Nessuna scheda trovata.</li>';
    };
    sh.el.addEventListener('click', async e => {
      const m = e.target.closest('[data-cm]');
      if (m && !m.disabled) {
        mode = m.dataset.cm;
        $$('[data-cm]', sh.el).forEach(b => b.setAttribute('aria-selected', String(b === m)));
        $('.cm-new', sh.el).hidden = mode !== 'new';
        $('.cm-add', sh.el).hidden = mode !== 'add';
        if (mode === 'add') { drawList(); $('#cpQ', sh.el).focus(); }
        return;
      }
      const ps = e.target.closest('[data-cps]');
      if (ps) { picked = others.find(s => s.id === ps.dataset.cps); drawList(); return; }
      const b = e.target.closest('[data-cp]');
      if (!b) return;
      if (b.dataset.cp === 'no') { sh.close(null); return; }
      let sec;
      if (mode === 'new') {
        const title = $('#cpTitle', sh.el).value.trim();
        if (!title) { toast('Scrivi il nome della scheda'); $('#cpTitle', sh.el).focus(); return; }
        const type = $('#cpType', sh.el).value;
        S()[`cropType_${kind}`] = type;
        Settings.save();
        const nb = await ensureSpecialNb(cfg);
        const parts = cfg.parts(type);
        sec = newSection(nb.id, { title, md: parts.map((p, i) => `## ${p}\n\n`).join('') });
        sec.sp = { type, group: $('#cpGroup', sh.el).value.trim(), links: [] };
        sec.tags = parseTags($('#cpTags', sh.el).value);
        const im = await saveImage(await canvasToImage(canvas, 0.9), nb.id);
        if (origin) await setImageSource(im, origin.pdf, origin.page, origin.box);
        // l’immagine sotto la prima parte (Immagine, Tracciato…)
        sec.md = sec.md.replace(`## ${parts[0]}\n\n`, `## ${parts[0]}\n\n${imageMd(im.id, source)}\n\n`);
        sec.sources = [source];
        await saveSection(sec);
        const lab = $('#cpLab', sh.el)?.checked;
        sh.close(sec);
        toast(`Scheda “${title}” nell’${cfg.name.toLowerCase()}`, '', { label: 'Apri', fn: () => go(`#/sec/${sec.id}/read`) });
        // dopo che la scheda si è chiusa, se no la chiusura toglierebbe anche l’editor
        if (lab) setTimeout(() => openLabelEditor(sec, im.id), 400);
        return;
      }
      if (!picked) { toast('Tocca la scheda a cui aggiungerlo'); return; }
      sec = picked;
      const im = await saveImage(await canvasToImage(canvas, 0.9), sec.notebookId);
      if (origin) await setImageSource(im, origin.pdf, origin.page, origin.box);
      const head = (cfg.parts(sec.sp?.type)[0]) || 'Immagini';
      await appendImagesUnder(sec, head, [imageMd(im.id, source)]);
      sec.sources = [...new Set([...sourcesOf(sec), source])];
      await saveSection(sec);
      const lab = $('#cpLab', sh.el)?.checked;
      sh.close(sec);
      toast(`Immagine aggiunta a “${sec.title}”`, '', { label: 'Apri', fn: () => go(`#/sec/${sec.id}/read`) });
      if (lab) setTimeout(() => openLabelEditor(sec, im.id), 400);
    });
    $('#cpQ', sh.el).addEventListener('input', drawList);
    setTimeout(() => $('#cpTitle', sh.el)?.focus(), 40);
  });
}

/* =====================================================================
   v3.95: le tue regole di formattazione e il controllo del formato
   Le regole (testo libero, una per riga) si aggiungono a ogni richiesta
   all’AI che scrive appunti: importazione, Riformatta, confronti, risposte.
   Il controllo guarda da solo, senza AI, le cose che si vedono: paragrafi
   lunghi, elenchi che starebbero meglio in tabella, troppo grassetto,
   sezioni lunghe senza titoli.
   ===================================================================== */
const styleRec = () => state.links.find(l => l.kind === 'stylerules') || null;
const styleRulesText = () => String(styleRec()?.rules || '').trim();
function styleRulesBlock() {
  const r = styleRulesText();
  if (!r) return '';
  const lines = r.split('\n').map(l => l.replace(/^[-•*\s]+/, '').trim()).filter(Boolean);
  return lines.length ? `\n\nREGOLE DELLA STUDENTESSA (valgono sempre, prima di tutto il resto):\n${lines.map(l => `- ${l}`).join('\n')}` : '';
}
async function saveStyleRules(text) {
  const rec = styleRec() || { id: '_stylerules', kind: 'stylerules', notebookId: '_stylerules', created: Date.now() };
  rec.rules = String(text || '').trim();
  await saveLink(rec);
}
function fmtIssues(md) {
  const out = [];
  const lines = String(md || '').split('\n');
  const isList = l => /^\s*(?:[-*+]|\d+[.)])\s+/.test(l);
  const plain = l => l.trim() && !isList(l) && !/^\s*(?:#|\||>|!\[|```|---)/.test(l);
  const words = t => (aiText(stripCloze(t)).match(/[A-Za-zÀ-ÿ0-9]+/g) || []).length;
  const longP = lines.filter(l => plain(l) && words(l) > 60).length;
  if (longP) out.push({ k: 'para', t: longP === 1 ? 'un paragrafo lungo' : `${longP} paragrafi lunghi`, hint: 'più di 60 parole di fila: meglio un elenco' });
  // elenchi “Voce: a, b, c” uno sotto l’altro: starebbero meglio in tabella
  let run = 0, runs = 0;
  const par = l => /^\s*(?:[-*+]|\d+[.)])\s+\**[^:*\n]{2,40}\**\s*:\s*\S.*[,;].*\S/.test(l);
  lines.concat('').forEach(l => { if (par(l)) run++; else { if (run >= 3) runs++; run = 0; } });
  if (runs) out.push({ k: 'table', t: runs === 1 ? 'un elenco da tabella' : `${runs} elenchi da tabella`, hint: '3 o più voci “Nome: caratteristiche” una sotto l’altra' });
  const all = words(md);
  const bold = (String(md).match(/\*\*[^*\n]+\*\*/g) || []).reduce((a, b) => a + words(b), 0);
  if (all > 80 && bold / all > 0.25) out.push({ k: 'bold', t: 'troppo grassetto', hint: `${Math.round((bold / all) * 100)}% delle parole: il grassetto non risalta più` });
  if (all > 300 && !/^#{2,4}\s/m.test(md)) out.push({ k: 'heads', t: 'lunga e senza titoli', hint: `${all} parole senza ## titoli: difficile orientarsi` });
  return out;
}
let fmtScope = '';
function viewFormat(nbId) {
  if (nbId && nbById(nbId)) fmtScope = nbId;
  const nbs = state.notebooks.filter(n => !n.kind && secsOf(n.id).length);
  if (!nbById(fmtScope) || nbById(fmtScope).kind) fmtScope = nbs[0]?.id || '';
  const secs = fmtScope ? secsOf(fmtScope) : [];
  const found = secs.map(s => ({ s, iss: fmtIssues(s.md) })).filter(o => o.iss.length);
  setView(`
    <header class="page-head"><div><h1>Formato degli appunti</h1><p class="lede">Le tue regole per l’AI, e un controllo delle sezioni che non sono ancora schematiche.</p></div></header>
    <section class="fmt-rules">
      <h2 class="sub">Le tue regole</h2>
      <p class="hint">Una per riga. Valgono ogni volta che l’AI scrive appunti per te: importazione, Riformatta, tabelle di confronto, risposte di “Chiedi alle tue fonti”. Si sincronizzano tra i dispositivi.</p>
      <textarea class="input" id="fmtRules" rows="6" placeholder="Tabella quando ci sono 3 o più voci con le stesse caratteristiche&#10;Grassetto solo sui termini chiave, non su frasi intere&#10;Frasi brevi, massimo 15 parole&#10;Sigle sempre sciolte la prima volta: PICA (arteria cerebellare postero-inferiore)">${esc(styleRulesText())}</textarea>
      <div class="actions"><button class="btn primary" type="button" data-act="fmt-save">Salva le regole</button></div>
    </section>
    <section>
      <h2 class="sub">Controllo</h2>
      <p class="hint">Guarda da solo, senza AI: paragrafi di più di 60 parole, elenchi “Nome: caratteristiche” che starebbero meglio in tabella, troppo grassetto, sezioni lunghe senza titoli.</p>
      ${nbs.length ? `<label class="field"><span>Notebook</span><select class="input" id="fmtNb">${nbs.map(n => `<option value="${n.id}" ${n.id === fmtScope ? 'selected' : ''}>${esc(n.name)}</option>`).join('')}</select></label>` : '<p class="empty">Nessun notebook con sezioni.</p>'}
      ${fmtScope ? (found.length ? `<p class="fmt-count">${found.length} ${found.length === 1 ? 'sezione' : 'sezioni'} su ${secs.length} da sistemare</p>
        <ul class="list fmt-list">${found.map(o => `<li class="fmt-row">
          <span class="row-main"><a class="row-title" href="#/sec/${o.s.id}/read">${esc(o.s.title)}</a>
            <span class="fmt-iss">${o.iss.map(i => `<span class="chip bad" title="${esc(i.hint)}">${esc(i.t)}</span>`).join(' ')}</span></span>
          ${AI.ready() ? `<button class="btn sm" type="button" data-fmt-fix="${o.s.id}">✨ Riformatta</button>` : `<a class="btn sm" href="#/sec/${o.s.id}/edit">Modifica</a>`}
        </li>`).join('')}</ul>` : `<p class="sch-ok">Tutte le ${secs.length} sezioni di questo notebook sono già schematiche.</p>`) : ''}
    </section>`);
  on('[data-act="fmt-save"]', 'click', async () => { await saveStyleRules($('#fmtRules').value); toast('Regole salvate: l’AI le userà da ora'); });
  $('#fmtNb')?.addEventListener('change', e => { fmtScope = e.target.value; viewFormat(); });
  $('.fmt-list')?.addEventListener('click', e => {
    const b = e.target.closest('[data-fmt-fix]');
    if (!b) return;
    state.autoReformat = b.dataset.fmtFix;
    go(`#/sec/${b.dataset.fmtFix}/edit`);
  });
}

/* =====================================================================
   v3.95: tabella di confronto tra 2-4 sezioni, solo dai tuoi appunti
   ===================================================================== */
const COMPARE_SYS = `Costruisci una tabella di confronto per uno studente di medicina, usando SOLO gli APPUNTI che ti do (uno per argomento). Non aggiungere nozioni che negli appunti non ci sono.
- Una tabella Markdown: prima colonna "Aspetto", poi una colonna per argomento, con il titolo esatto dell’argomento, nell’ordine dato.
- Righe: gli ASPETTI richiesti, se ci sono; altrimenti scegli tu da 6 a 12 aspetti, quelli in cui gli argomenti si distinguono di più (per esempio sede, eziologia, clinica, diagnosi, terapia).
- Celle brevi: parole chiave, al massimo 12 parole. Se negli appunti di un argomento quell’aspetto manca, scrivi "—".
- Dopo la tabella: "## Differenze chiave", con da 3 a 6 punti elenco: come si riconoscono e distinguono, sempre dagli appunti.
- Copia senza modifiche le marcature speciali che usi: [[Titolo]], {{lettera|testo}}; non usare ==...==.
Rispondi SOLO con la tabella e le differenze chiave, in Markdown, senza altro testo.`;
function compareFlow(nb, pre = []) {
  return new Promise(resolve => {
    const secs = secsOf(nb.id).filter(s => aiText(s.md || '').trim().length > 40);
    const picked = new Set(pre.filter(id => secs.some(s => s.id === id)));
    let done = false;
    const ctl = new AbortController();
    const sh = openSheet(`
      <h2>Tabella di confronto</h2>
      <p class="sheet-sub">${esc(nb.name)}: scegli da 2 a 4 sezioni. La tabella si fa solo con i tuoi appunti; dove mancano trovi “—”.</p>
      <input type="search" class="input" id="cmpQ" placeholder="Cerca una sezione" aria-label="Cerca una sezione">
      <ul class="cmp-list" id="cmpList"></ul>
      <label class="field"><span>Aspetti da confrontare <span class="muted-inline">facoltativo, separati da virgole</span></span><input class="input" id="cmpAsp" value="${esc(S().cmpAspects || '')}" placeholder="Es. sede, eziologia, clinica, diagnosi, terapia"></label>
      <p class="err-line" id="cmpErr" hidden></p>
      <div class="modal-actions"><button class="btn ghost" type="button" data-cmp="no">Annulla</button><button class="btn primary" type="button" data-cmp="go" disabled>Crea la tabella</button></div>`, { label: 'Tabella di confronto', onClose: () => { if (!done) { done = true; ctl.abort(); resolve(null); } } });
    const list = $('#cmpList', sh.el), q = $('#cmpQ', sh.el), go2 = $('[data-cmp="go"]', sh.el);
    const draw = () => {
      const vis = secs.filter(s => picked.has(s.id) || matchTokens(`${s.title} ${groupPathText(s)}`, q.value)).slice(0, 80);
      list.innerHTML = vis.map(s => `<li><label class="check cmp-opt"><input type="checkbox" value="${s.id}" ${picked.has(s.id) ? 'checked' : ''} ${!picked.has(s.id) && picked.size >= 4 ? 'disabled' : ''}><span>${esc(s.title)}${groupPathText(s) ? ` <small class="muted-inline">${esc(groupPathText(s))}</small>` : ''}</span></label></li>`).join('') || '<li class="hint">Nessuna sezione</li>';
      go2.disabled = picked.size < 2;
      go2.textContent = picked.size >= 2 ? `Crea la tabella (${picked.size})` : 'Crea la tabella';
    };
    q.addEventListener('input', draw);
    list.addEventListener('change', e => { const c = e.target.closest('input[type=checkbox]'); if (!c) return; if (c.checked) picked.add(c.value); else picked.delete(c.value); draw(); });
    $('[data-cmp="no"]', sh.el).onclick = () => sh.close(null);
    go2.onclick = async () => {
      const chosen = secs.filter(s => picked.has(s.id));
      const asp = $('#cmpAsp', sh.el).value.trim();
      S().cmpAspects = asp; Settings.save();
      go2.disabled = true; go2.textContent = 'Costruisco la tabella…';
      $('#cmpErr', sh.el).hidden = true;
      try {
        const per = Math.floor(28000 / chosen.length);
        const text = `ARGOMENTI, in quest’ordine: ${chosen.map(s => `“${s.title}”`).join(', ')}\n${asp ? `ASPETTI: ${asp}\n` : ''}\n${chosen.map((s, i) => `=== APPUNTI ${i + 1}: ${s.title} ===\n${aiText(s.md).slice(0, per)}`).join('\n\n')}`;
        const r = await AI.generate({ system: COMPARE_SYS + styleRulesBlock(), text, maxTokens: 8000, signal: ctl.signal });
        const md = String(r.text || '').trim().replace(/^```(?:markdown|md)?[ \t]*\n/i, '').replace(/\n```\s*$/, '').trim();
        if (!/\|.*\|/.test(md)) throw new Error('L’AI non ha restituito una tabella: riprova.');
        if (done) return;
        done = true;
        sh.close(null);
        resolve(await comparePreview(nb, chosen, md));
      } catch (err) {
        if (err.name === 'AbortError' || !sh.el.isConnected) return;
        const el = $('#cmpErr', sh.el); el.textContent = err.message || 'Non riuscito'; el.hidden = false;
        draw();
      }
    };
    draw();
    setTimeout(() => q.focus(), 40);
  });
}
function comparePreview(nb, chosen, md) {
  return new Promise(resolve => {
    const title = `Confronto: ${chosen.map(s => s.title).join(' vs ')}`.slice(0, 140);
    const full = `# ${title}\n\nDai tuoi appunti: ${chosen.map(s => `[[${s.title}]]`).join(' · ')}\n\n${md}\n`;
    const sh = openSheet(`
      <h2>${esc(title)}</h2>
      <div class="sch-prev notes cmp-prev">${renderMd(full)}</div>
      <p class="hint">Controlla le celle: vengono dai tuoi appunti, ma l’AI può sbagliare a metterle nella riga giusta.</p>
      <div class="modal-actions">
        <button class="btn ghost" type="button" data-cp2="no">Chiudi</button>
        <button class="btn" type="button" data-cp2="copy">Copia</button>
        <button class="btn primary" type="button" data-cp2="ok">Crea una sezione</button>
      </div>`, { label: 'Tabella di confronto', onClose: v => resolve(v || null) });
    sh.el.addEventListener('click', async e => {
      const b = e.target.closest('[data-cp2]');
      if (!b) return;
      if (b.dataset.cp2 === 'no') sh.close(null);
      if (b.dataset.cp2 === 'copy') navigator.clipboard?.writeText(full).then(() => toast('Tabella copiata'), () => toast('Non riesco a copiare', 'err'));
      if (b.dataset.cp2 === 'ok') {
        const g = chosen.every(s => s.groupId && s.groupId === chosen[0].groupId) ? chosen[0].groupId : null;
        const s = newSection(nb.id, { title, md: full, groupId: g || undefined, source: 'Tabella di confronto dai tuoi appunti' });
        await saveSection(s);
        sh.close(s);
        toast('Sezione creata');
        go(`#/sec/${s.id}/read`);
      }
    });
  });
}

/* =====================================================================
   v3.95: sessione a fuoco
   Un obiettivo e un timer, legati a una sezione (o liberi). Mentre lavori
   il menu sparisce e i promemoria aspettano la pausa; la pausa arriva da
   sola, la ripresa la scegli tu. Alla fine: “fatto per oggi”.
   ===================================================================== */
const Focus = {
  KEY: 'nb-focus', LOG: 'nb-focus-log',
  st: null, bar: null, t: 0,
  load() { try { this.st = JSON.parse(localStorage.getItem(this.KEY) || 'null'); } catch { this.st = null; } },
  save() { try { if (this.st) localStorage.setItem(this.KEY, JSON.stringify(this.st)); else localStorage.removeItem(this.KEY); } catch { /* niente */ } },
  on() { return !!this.st; },
  // durante il lavoro i promemoria delle flashcard aspettano
  quiet() { return !!this.st && this.st.phase === 'work'; },
  init() {
    this.load();
    const el = document.createElement('div');
    el.className = 'focus-bar';
    el.hidden = true;
    el.setAttribute('role', 'timer');
    document.body.append(el);
    this.bar = el;
    el.addEventListener('click', e => {
      const b = e.target.closest('[data-fx]');
      if (!b) return;
      const k = b.dataset.fx;
      if (k === 'end') this.finish();
      else if (k === 'pause') this.togglePause();
      else if (k === 'more' && this.st) { this.st.until += 5 * 60000; this.st.work += 5; this.save(); this.tick(); }
      else if (k === 'go' && this.st?.secId) go(`#/sec/${this.st.secId}/read`);
    });
    if (this.st) { this.resume(); if (this.st.micro && this.st.phase === 'ready') setTimeout(() => this.microSheet(), 1200); }
  },
  // la finestra per iniziare
  start(secId = '') {
    if (this.st) { toast('C’è già una sessione in corso: la trovi in alto'); return; }
    const sec = secId ? secById(secId) : null;
    const presets = [[25, 5], [45, 10], [15, 3]];
    const last = S().focusPreset || '25-5';
    const sh = openSheet(`
      <h2>Sessione a fuoco</h2>
      <p class="sheet-sub">${sec ? `Su “${esc(sec.title)}”. ` : ''}Una cosa sola: mentre lavori il menu sparisce e i promemoria aspettano la pausa.</p>
      <label class="field"><span>Obiettivo <span class="muted-inline">concreto, che sai quando è finito</span></span><input class="input" id="fxGoal" maxlength="140" placeholder="${sec ? 'Es. finire la parte sulla vascolarizzazione e ripeterla a voce' : 'Es. ripassare i nervi cranici III, IV e VI'}"></label>
      <div class="field"><span class="lbl">Durata</span><div class="seg" role="radiogroup" aria-label="Durata">${presets.map(([w, p]) => `<button type="button" role="radio" data-fxp="${w}-${p}" aria-selected="${last === `${w}-${p}`}">${w} min + ${p} di pausa</button>`).join('')}</div></div>
      <div class="modal-actions"><button class="btn ghost" type="button" data-fxs="no">Annulla</button><button class="btn primary" type="button" data-fxs="ok">Inizia</button></div>`, { label: 'Sessione a fuoco' });
    let preset = last;
    sh.el.addEventListener('click', e => {
      const p = e.target.closest('[data-fxp]');
      if (p) { preset = p.dataset.fxp; $$('[data-fxp]', sh.el).forEach(x => x.setAttribute('aria-selected', String(x === p))); return; }
      const b = e.target.closest('[data-fxs]');
      if (!b) return;
      if (b.dataset.fxs === 'no') { sh.close(null); return; }
      const goal = $('#fxGoal', sh.el).value.trim();
      if (!goal) { toast('Scrivi l’obiettivo: anche solo poche parole'); $('#fxGoal', sh.el).focus(); return; }
      const [w, pz] = preset.split('-').map(Number);
      S().focusPreset = preset; Settings.save();
      const now = Date.now();
      this.st = { secId: sec ? sec.id : '', title: sec ? sec.title : '', goal, work: w, brk: pz, phase: 'work', until: now + w * 60000, started: now, worked: 0, blocks: 0, paused: 0 };
      this.save();
      sh.close(true);
      this.resume();
      if (sec && !location.hash.startsWith(`#/sec/${sec.id}`)) go(`#/sec/${sec.id}/read`);
    });
    setTimeout(() => $('#fxGoal', sh.el)?.focus(), 40);
  },
  resume() {
    document.body.classList.toggle('focus-on', !!this.st && this.st.phase !== 'done');
    clearInterval(this.t);
    this.t = setInterval(() => this.tick(), 1000);
    this.tick();
  },
  left() { const s = this.st; return s.paused ? s.paused : Math.max(0, s.until - Date.now()); },
  tick() {
    const s = this.st;
    if (!s) { this.bar.hidden = true; clearInterval(this.t); document.body.classList.remove('focus-on'); return; }
    if (!s.paused && Date.now() >= s.until) {
      if (s.phase === 'work' && s.micro) { s.worked += s.work * 60000; s.blocks++; s.phase = 'ready'; this.save(); this.microSheet(); try { navigator.vibrate?.([60, 40, 60]); } catch { /* niente */ } }
      else if (s.phase === 'work') { s.worked += s.work * 60000; s.blocks++; s.phase = 'break'; s.until = Date.now() + s.brk * 60000; this.save(); this.breakSheet(); try { navigator.vibrate?.([80, 60, 80]); } catch { /* niente */ } }
      else if (s.phase === 'break') { s.phase = 'ready'; this.save(); this.readySheet(); }
    }
    const left = this.left();
    const mm = Math.floor(left / 60000), ss = Math.floor((left % 60000) / 1000);
    const time = `${mm}:${String(ss).padStart(2, '0')}`;
    const label = s.phase === 'work' ? time : s.phase === 'break' ? `pausa ${time}` : s.micro ? 'fatto ✓' : 'pausa finita';
    this.bar.hidden = false;
    this.bar.className = `focus-bar ph-${s.phase}${s.paused ? ' paused' : ''}`;
    const html = `<span class="fx-goal">${s.secId ? `<button type="button" class="fx-link" data-fx="go" title="Torna a ${esc(s.title)}">🎯</button>` : '🎯'} ${esc(s.goal)}</span>
      <span class="fx-time" aria-label="${s.phase === 'work' ? 'tempo rimasto' : label}">${label}</span>
      ${s.micro && s.phase === 'work' ? '<button type="button" class="btn sm ghost" data-fx="more">＋5</button>' : ''}
      ${s.phase === 'work' ? `<button type="button" class="btn sm ghost" data-fx="pause">${s.paused ? 'Riprendi' : 'Pausa'}</button>` : ''}
      <button type="button" class="btn sm ghost" data-fx="end">Fine</button>`;
    if (this.bar.dataset.html !== html) { this.bar.innerHTML = html; this.bar.dataset.html = html; }
    document.title = s.phase === 'work' ? `${time} · ${s.goal}` : 'Notebook';
    document.body.classList.toggle('focus-on', s.phase === 'work');
  },
  // v4.72 + v5.44: “Solo 5 minuti” e “Sblocca (2 minuti)”: timer corto su una micro-azione; alla fine puoi davvero fermarti
  startMicro(goal, href, mins = 5) {
    const dur = Math.max(1, Math.min(30, Math.round(+mins || 5)));
    if (this.st) { toast('C’è già una sessione in corso: la trovi in alto'); if (href) go(href); return; }
    const now = Date.now();
    this.st = { secId: '', title: '', goal, href: href || '', micro: true, work: dur, brk: 0, phase: 'work', until: now + dur * 60000, started: now, worked: 0, blocks: 0, paused: 0 };
    this.save();
    this.resume();
    if (href) go(href);
  },
  microSheet() {
    const show = () => {
      if (!this.st || this.st.phase !== 'ready') return;
      if ($('#modalRoot').children.length) { setTimeout(show, 2500); return; }
      const dur = Math.max(1, Math.round(this.st.work || 5));
      const sh = openSheet(`
        <h2>${dur} ${dur === 1 ? 'minuto fatto' : 'minuti fatti'} ✓</h2>
        <p class="sheet-sub">Hai superato l’attrito iniziale, ed era la parte più difficile. Ora puoi fermarti senza sensi di colpa — oppure sfruttare lo slancio.</p>
        <div class="modal-actions">
          <button class="btn ghost" type="button" data-fm="more5">＋5 minuti</button>
          <button class="btn ghost" type="button" data-fm="more15">＋15 minuti</button>
          <button class="btn primary" type="button" data-fm="end">Basta così ✓</button>
        </div>`, { label: 'Micro-sessione completata' });
      sh.el.addEventListener('click', e => {
        const b = e.target.closest('[data-fm]');
        if (!b) return;
        sh.close(null);
        const s = this.st;
        if (!s) return;
        if (b.dataset.fm === 'more5' || b.dataset.fm === 'more15') {
          const add = b.dataset.fm === 'more15' ? 15 : 5;
          s.phase = 'work'; s.work = add; s.until = Date.now() + add * 60000; this.save(); this.tick(); return;
        }
        const mins = Math.max(1, Math.round(s.worked / 60000));
        try { const log = JSON.parse(localStorage.getItem(this.LOG) || '[]'); log.push({ d: todayStr(), m: mins, goal: s.goal, sec: '', ok: 'si', micro: 1 }); localStorage.setItem(this.LOG, JSON.stringify(log.slice(-200))); } catch { /* niente */ }
        this.st = null; this.save();
        clearInterval(this.t);
        this.bar.hidden = true;
        document.body.classList.remove('focus-on');
        document.title = 'Notebook';
        toast(`Fatto: ${mins} ${mins === 1 ? 'minuto' : 'minuti'}. Va benissimo così.`);
      });
    };
    show();
  },
  togglePause() {
    const s = this.st;
    if (!s || s.phase !== 'work') return;
    if (s.paused) { s.until = Date.now() + s.paused; s.paused = 0; } else s.paused = Math.max(1000, s.until - Date.now());
    this.save(); this.tick();
  },
  breakSheet() {
    if ($('#modalRoot').children.length) return;
    const s = this.st;
    const sh = openSheet(`
      <h2>Pausa: ${s.brk} minuti</h2>
      <p class="sheet-sub">${s.blocks === 1 ? 'Primo blocco fatto.' : `${s.blocks} blocchi fatti.`} Alzati, bevi, guarda lontano. Quando finisce te lo dico io.</p>
      ${CardReminder.learningDue().some(c => c.srs.due <= Date.now()) ? '<p class="hint">Hai flashcard tornate: puoi farle adesso, durante la pausa.</p>' : ''}
      <div class="modal-actions"><button class="btn ghost" type="button" data-fb="end">Basta per oggi</button><button class="btn" type="button" data-fb="pausa">☕ Apri Pausa</button><button class="btn primary" type="button" data-fb="ok">Va bene</button></div>`, { label: 'Pausa' });
    sh.el.addEventListener('click', e => { const b = e.target.closest('[data-fb]'); if (!b) return; sh.close(null); if (b.dataset.fb === 'end') this.finish(); else if (b.dataset.fb === 'pausa') go('#/pausa'); else CardReminder.check(); });
  },
  readySheet() {
    const s = this.st;
    const show = () => {
      if (!this.st || this.st.phase !== 'ready') return;
      if ($('#modalRoot').children.length) { setTimeout(show, 3000); return; }
      const sh = openSheet(`
        <h2>Pausa finita</h2>
        <p class="sheet-sub">Obiettivo: ${esc(s.goal)}</p>
        <div class="modal-actions"><button class="btn ghost" type="button" data-fr="end">Basta per oggi</button><button class="btn primary" type="button" data-fr="go">Altri ${s.work} minuti</button></div>`, { label: 'Pausa finita' });
      sh.el.addEventListener('click', e => {
        const b = e.target.closest('[data-fr]');
        if (!b) return;
        sh.close(null);
        if (b.dataset.fr === 'end') { this.finish(); return; }
        s.phase = 'work'; s.until = Date.now() + s.work * 60000; this.save(); this.tick();
        if (s.secId && !location.hash.startsWith(`#/sec/${s.secId}`)) go(`#/sec/${s.secId}/read`);
      });
    };
    show();
  },
  finish() {
    const s = this.st;
    if (!s) return;
    if (s.micro) {
      const done = s.worked + (s.phase === 'work' ? (s.work * 60000 - this.left()) : 0);
      const m = Math.round(done / 60000);
      this.st = null; this.save();
      clearInterval(this.t);
      this.bar.hidden = true;
      document.body.classList.remove('focus-on');
      document.title = 'Notebook';
      toast(m >= 1 ? `Fatto: ${m} ${m === 1 ? 'minuto' : 'minuti'}. Va bene così.` : 'Chiuso. Si riparte quando vuoi.');
      return;
    }
    const worked = s.worked + (s.phase === 'work' ? (s.work * 60000 - this.left()) : 0);
    const mins = Math.round(worked / 60000);
    this.st = null; this.save();
    clearInterval(this.t);
    this.bar.hidden = true;
    document.body.classList.remove('focus-on');
    document.title = 'Notebook';
    const sh = openSheet(`
      <h2>${mins >= 1 ? 'Fatto per oggi' : 'Sessione chiusa'}</h2>
      <p class="sheet-sub">${mins >= 1 ? `${mins} ${mins === 1 ? 'minuto' : 'minuti'} di studio${s.title ? ` su “${esc(s.title)}”` : ''}.` : 'Meno di un minuto: nessun problema, si riparte quando vuoi.'}</p>
      ${mins >= 1 ? `<p><b>Obiettivo:</b> ${esc(s.goal)}</p><p class="lbl">L’hai raggiunto?</p>
      <div class="seg" role="radiogroup" aria-label="Obiettivo raggiunto">${[['si', 'Sì'], ['parte', 'In parte'], ['no', 'No']].map(([k, l]) => `<button type="button" role="radio" data-ff="${k}" aria-selected="false">${l}</button>`).join('')}</div>` : ''}
      <div class="modal-actions"><button class="btn primary" type="button" data-ff="close">Chiudi</button></div>`, { label: 'Fine della sessione' });
    sh.el.addEventListener('click', e => {
      const b = e.target.closest('[data-ff]');
      if (!b) return;
      if (b.dataset.ff === 'close') { sh.close(null); return; }
      try { const log = JSON.parse(localStorage.getItem(this.LOG) || '[]'); log.push({ d: todayStr(), m: mins, goal: s.goal, sec: s.secId, ok: b.dataset.ff }); localStorage.setItem(this.LOG, JSON.stringify(log.slice(-200))); } catch { /* niente */ }
      sh.close(null);
      toast(b.dataset.ff === 'si' ? 'Obiettivo raggiunto: fatto per oggi ✓' : b.dataset.ff === 'parte' ? 'Va bene così: la prossima volta riparti da lì' : 'Capita: magari era troppo grande, la prossima volta prova un pezzo più piccolo');
    });
  },
  today() { try { return JSON.parse(localStorage.getItem(this.LOG) || '[]').filter(x => x.d === todayStr()); } catch { return []; } }
};

/* =====================================================================
   v3.95: appunti al volo → “Da sistemare”
   Un pensiero mentre studi altro: lo scrivi, lo detti o lo fotografi in
   un secondo, e torni a quello che facevi. Poi li sistemi tutti insieme.
   ===================================================================== */
const inboxItems = () => state.links.filter(l => l.kind === 'inbox').sort((a, b) => b.created - a.created);
function captureContext() {
  const h = location.hash;
  let m = h.match(/^#\/sec\/([^/]+)/);
  if (m && secById(m[1])) return { secId: m[1], label: secById(m[1]).title };
  m = h.match(/^#\/pdf\/([^/]+)(?:\/(\d+))?/);
  if (m && pdfById(m[1])) { const p = pdfById(m[1]); const pg = +(m[2] || p.lastPage || 1); return { pdfId: p.id, page: pg, secId: p.sectionId || '', label: `${p.name}, p. ${pg}` }; }
  if (Focus.st?.secId && secById(Focus.st.secId)) return { secId: Focus.st.secId, label: Focus.st.title };
  return null;
}
const Capture = {
  fab: null,
  init() {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'cap-fab';
    b.id = 'capFab';
    b.title = 'Appunto al volo';
    b.setAttribute('aria-label', 'Appunto al volo: scrivi, detta o fotografa un pensiero e torna a quello che facevi');
    b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 2 4 14h7l-1 8 9-12h-7z"/></svg>';
    b.addEventListener('click', () => this.open());
    document.body.append(b);
    this.fab = b;
  },
  open() {
    if ($('#modalRoot').children.length) return;
    const ctx = captureContext();
    let photo = null;
    let dict = null;
    const sh = openSheet(`
      <h2>Appunto al volo</h2>
      <p class="sheet-sub">${ctx ? `Da: ${esc(ctx.label)}. ` : ''}Lo ritrovi in “Da sistemare”.</p>
      <textarea class="input" id="capT" rows="4" placeholder="Es. chiedere perché la PICA dà la sindrome di Wallenberg"></textarea>
      <div class="inline cap-tools">
        ${SpeechRec ? `<button class="btn sm" type="button" data-cap="mic" aria-pressed="false">${MIC_SVG}<span>Detta</span></button>` : ''}
        <label class="btn sm file-btn">📷 Foto<input type="file" accept="image/*" capture="environment" hidden id="capPh"></label>
        <span class="hint" id="capPhL"></span>
      </div>
      <div class="modal-actions"><button class="btn ghost" type="button" data-cap="no">Annulla</button><button class="btn primary" type="button" data-cap="ok">Salva</button></div>`, { label: 'Appunto al volo', onClose: () => { if (dict) dict.stop(); } });
    const ta = $('#capT', sh.el);
    const mic = $('[data-cap="mic"]', sh.el);
    if (mic) {
      dict = createDictation({
        onText: t => { ta.value = `${ta.value.trim()} ${t}`.trim(); },
        onState: on2 => { mic.setAttribute('aria-pressed', String(on2)); mic.classList.toggle('on', on2); $('span', mic).textContent = on2 ? 'Sto ascoltando…' : 'Detta'; }
      });
      mic.onclick = () => { if (mic.getAttribute('aria-pressed') === 'true') dict.stop(); else dict.start(); };
    }
    $('#capPh', sh.el).addEventListener('change', e => { photo = e.target.files[0] || null; $('#capPhL', sh.el).textContent = photo ? `Foto pronta (${fmtSize(photo.size)})` : ''; });
    const save = async () => {
      const text = ta.value.trim();
      if (!text && !photo) { toast('Scrivi qualcosa o aggiungi una foto'); return; }
      const ok = $('[data-cap="ok"]', sh.el);
      ok.disabled = true;
      let imgId = '';
      if (photo) {
        try { const im = await saveImage(await compressImage(photo, { max: 1800 }), secById(ctx?.secId)?.notebookId || '_inbox'); imgId = im.id; }
        catch (err) { toast(err.message, 'err'); ok.disabled = false; return; }
      }
      await saveLink({ id: uid(), kind: 'inbox', notebookId: '_inbox', text, imgId, ctx: ctx || null, created: Date.now() });
      sh.close(true);
      toast('Salvato in “Da sistemare”', '', { label: 'Apri', fn: () => go('#/inbox') });
    };
    $('[data-cap="ok"]', sh.el).onclick = save;
    $('[data-cap="no"]', sh.el).onclick = () => sh.close(null);
    ta.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); save(); } });
    setTimeout(() => ta.focus(), 40);
  }
};
// scegli una sezione (con la ricerca); restituisce l’id o null
function pickSection({ title = 'Scegli la sezione', pre = '' } = {}) {
  return new Promise(resolve => {
    const all = liveSecs().filter(s => nbById(s.notebookId) && !nbById(s.notebookId).kind);
    const sh = openSheet(`
      <h2>${esc(title)}</h2>
      <input type="search" class="input search" id="psQ" placeholder="Cerca per titolo o cartella…" aria-label="Cerca una sezione">
      <ul class="list pick-list ps-list" id="psL"></ul>
      <div class="modal-actions"><button class="btn ghost" type="button" data-ps="no">Annulla</button></div>`, { label: title, onClose: v => resolve(v || null) });
    const q = $('#psQ', sh.el), list = $('#psL', sh.el);
    const draw = () => {
      const pick = all.filter(s => matchTokens(`${s.title} ${nbById(s.notebookId)?.name || ''} ${groupPathText(s)}`, q.value)).sort((a, b) => (b.id === pre) - (a.id === pre) || (b.updated || 0) - (a.updated || 0)).slice(0, 50);
      list.innerHTML = pick.map(s => `<li><button type="button" class="row" data-ps="${s.id}"><span class="row-main"><span class="row-title">${esc(s.title)}</span><span class="row-sub">${esc([nbById(s.notebookId)?.name, groupPathText(s)].filter(Boolean).join(' › '))}</span></span></button></li>`).join('') || '<li class="hint">Nessuna sezione</li>';
    };
    q.addEventListener('input', draw);
    sh.el.addEventListener('click', e => { const b = e.target.closest('[data-ps]'); if (!b) return; sh.close(b.dataset.ps === 'no' ? null : b.dataset.ps); });
    draw();
    setTimeout(() => q.focus(), 40);
  });
}
function inboxMd(it) {
  const lines = [];
  if (it.text) lines.push(...it.text.split('\n').map((l, i) => (i ? `  ${l}` : `- ${l}`)));
  if (it.imgId && imageById(it.imgId)) lines.push(`${it.text ? '' : '- '}${it.text ? '\n' : ''}![appunto al volo](img:${it.imgId})`);
  if (it.ctx?.pdfId && pdfById(it.ctx.pdfId)) lines.push(`  (da [${pdfById(it.ctx.pdfId).name}, p. ${it.ctx.page}](#/pdf/${it.ctx.pdfId}/${it.ctx.page}))`);
  return lines.join('\n');
}
function viewInbox() {
  const items = inboxItems();
  setView(`
    <header class="page-head"><div><h1>Da sistemare</h1><p class="lede">${items.length ? `${items.length} ${items.length === 1 ? 'appunto preso' : 'appunti presi'} al volo. Mettili nella sezione giusta quando hai finito quello che stavi facendo.` : 'Gli appunti presi al volo con ⚡ arrivano qui.'}</p></div>
      <button class="btn primary" type="button" data-act="cap-new">⚡ Nuovo</button></header>
    ${items.length ? `<ul class="inbox-list">${items.map(it => {
      const sec = it.ctx?.secId ? secById(it.ctx.secId) : null;
      return `<li class="inbox-item" data-id="${it.id}">
        ${it.imgId && imageById(it.imgId) ? `<img class="inbox-img" src="${imageUrl(it.imgId)}" alt="Foto dell’appunto">` : ''}
        <div class="inbox-main">
          ${it.text ? `<p class="inbox-t">${esc(it.text).replace(/\n/g, '<br>')}</p>` : ''}
          <p class="inbox-meta">${fmtDay(localDateStr(new Date(it.created)))}, ${new Date(it.created).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}${it.ctx ? ` · da ${it.ctx.pdfId ? `<a href="#/pdf/${it.ctx.pdfId}/${it.ctx.page}">${esc(it.ctx.label)}</a>` : sec ? `<a href="#/sec/${sec.id}/read">${esc(sec.title)}</a>` : esc(it.ctx.label)}` : ''}</p>
          <div class="inline">
            ${sec ? `<button class="btn sm primary" type="button" data-ib="here">In “${esc(sec.title.length > 28 ? `${sec.title.slice(0, 27)}…` : sec.title)}”</button>` : ''}
            <button class="btn sm ${sec ? '' : 'primary'}" type="button" data-ib="pick">${sec ? 'Altra sezione…' : 'In una sezione…'}</button>
            <button class="btn sm ghost" type="button" data-ib="done">Fatto</button>
          </div>
        </div>
      </li>`;
    }).join('')}</ul>` : '<div class="empty"><p>Niente da sistemare.</p></div>'}`);
  on('[data-act="cap-new"]', 'click', () => Capture.open());
  $('.inbox-list')?.addEventListener('click', async e => {
    const b = e.target.closest('[data-ib]');
    if (!b) return;
    const it = state.links.find(l => l.id === b.closest('[data-id]').dataset.id);
    if (!it) return;
    let secId = null;
    if (b.dataset.ib === 'here') secId = it.ctx.secId;
    else if (b.dataset.ib === 'pick') secId = await pickSection({ title: 'In quale sezione?', pre: it.ctx?.secId || '' });
    else if (b.dataset.ib === 'done') {
      await removeRecords([{ store: 'links', rec: it }]);
      toast('Tolto da “Da sistemare”', '', { label: 'Annulla', fn: async () => { try { await DB.del('deleted', `links:${it.id}`); } catch { /* niente */ } await saveLink(it); route(); } });
      route();
      return;
    }
    const sec = secId && secById(secId);
    if (!sec) return;
    const H = '## Aggiunti al volo';
    const add = inboxMd(it);
    sec.md = sec.md.includes(H) ? sec.md.replace(H, `${H}\n\n${add}`) : `${String(sec.md || '').trimEnd()}\n\n${H}\n\n${add}\n`;
    await saveSection(sec);
    await removeRecords([{ store: 'links', rec: it }]);
    toast(`Aggiunto in fondo a “${sec.title}”`, '', { label: 'Apri', fn: () => go(`#/sec/${sec.id}/read`) });
    route();
  });
}

/* =====================================================================
   v3.95: chiedi alle tue fonti
   La risposta viene solo dai tuoi appunti e dai tuoi PDF, con il numero
   della fonte dopo ogni affermazione: un tocco e apri la sezione o la pagina.
   ===================================================================== */
const ASK_SYS = `Rispondi alla domanda di una studentessa di medicina usando SOLO le FONTI numerate che ti do (i suoi appunti e i suoi PDF).
- Dopo ogni affermazione metti il numero della fonte tra parentesi quadre, per esempio [2] o [1][3].
- Se le fonti non bastano per rispondere, o rispondono solo in parte, dillo chiaramente (“Nelle tue fonti non trovo…”) e NON completare con conoscenze tue.
- Formato: breve e schematico. Elenchi puntati; una tabella se confronti più cose; grassetto solo sui termini chiave. Niente introduzioni o saluti.
Rispondi in italiano, in Markdown.`;
const ASK_STOP = new Set('della dello delle degli dalla dallo dalle dagli nella nello nelle negli sulla sullo sulle sugli come cosa cose quale quali quanto quando dove perche perché sono essere viene vengono questo questa questi queste quello quella quelli quelle anche molto tutti tutte tutto ogni altro altra altri altre dire fare spiegami spiega parlami differenza differenze tra fra'.split(' ').map(foldAccents));
const askStems = t => [...new Set((foldAccents(String(t || '')).match(/[a-z0-9]{3,}/g) || []).filter(w => !ASK_STOP.has(w) && (w.length >= 4 || /\d/.test(w) || /^[a-z]{3}$/.test(w))).map(w => w.slice(0, 6)))];
const askState = { scope: '', hist: [] };
async function askChunks(scope) {
  const out = [];
  const secs = scope ? secsOf(scope) : liveSecs().filter(s => nbById(s.notebookId));
  secs.forEach(s => {
    const parts = String(s.md || '').split(/\n(?=#{2,3}\s)/);
    parts.forEach(p => {
      const head = (p.match(/^#{2,3}\s+(.+)/) || [])[1] || '';
      const txt = aiText(p).trim();
      if (txt.length < 30) return;
      for (let i = 0; i < txt.length; i += 2400) out.push({ type: 'sec', id: s.id, title: s.title, head: stripCloze(head).replace(/[*_]/g, '').trim(), text: txt.slice(i, i + 2600) });
    });
  });
  await loadPdfText();
  state.pdfs.filter(p => !scope || p.notebookId === scope || secById(p.sectionId)?.notebookId === scope).forEach(p => {
    (pdfText.get(p.id) || []).forEach((t, i) => { const txt = String(t || '').trim(); if (txt.length > 60) out.push({ type: 'pdf', id: p.id, title: p.name, page: i + 1, text: txt.slice(0, 2600) }); });
  });
  return out;
}
function askRank(chunks, q) {
  const terms = askStems(q);
  if (!terms.length) return [];
  const docs = chunks.map(c => { const toks = (foldAccents(`${c.title} ${c.head || ''} ${c.text}`).match(/[a-z0-9]{3,}/g) || []).map(w => w.slice(0, 6)); const tf = new Map(); toks.forEach(w => tf.set(w, (tf.get(w) || 0) + 1)); return { c, tf, titleT: new Set(askStems(`${c.title} ${c.head || ''}`)) }; });
  const N = docs.length;
  const idf = new Map(terms.map(t => [t, Math.log(1 + N / (1 + docs.filter(d => d.tf.has(t)).length))]));
  return docs.map(d => {
    let sc = 0, hits = 0;
    terms.forEach(t => { const f = d.tf.get(t) || 0; if (f) { hits++; sc += idf.get(t) * (1 + Math.log(f)); } if (d.titleT.has(t)) sc += idf.get(t) * 1.5; });
    return { c: d.c, sc: sc * (hits / terms.length) };
  }).filter(x => x.sc > 0).sort((a, b) => b.sc - a.sc);
}
const askHref = c => (c.type === 'pdf' ? `#/pdf/${c.id}/${c.page}` : `#/sec/${c.id}/read`);
const askLabel = c => (c.type === 'pdf' ? `${c.title}, p. ${c.page}` : `${c.title}${c.head ? ` › ${c.head}` : ''}`);
function askItemToMd(h, { includeSources = true } = {}) {
  const ok = n => n >= 1 && n <= (h.src || []).length;
  let body = cleanSimpleTex(repairMarkdownTables(repairAsciiDiagrams(String(h.answer || '').trim())));
  body = body.replace(/\[(\d{1,2})\]/g, (m, n) => {
    if (!ok(+n)) return '';
    const c = h.src[+n - 1];
    return c.type === 'pdf' ? `([${c.title}, p. ${c.page}](#/pdf/${c.id}/${c.page}))` : `([[${c.title}]])`;
  });
  if (!includeSources) return body;
  const used = (h.src || []).map((c, i) => ({ c, n: i + 1 })).filter(x => new RegExp(`\\[${x.n}\\]`).test(h.answer || ''));
  if (!used.length) return body;
  const srcMd = used.map(x => (x.c.type === 'pdf' ? `- 📄 [${x.c.title}, p. ${x.c.page}](#/pdf/${x.c.id}/${x.c.page})` : `- [[${x.c.title}]]${x.c.head ? ` › ${x.c.head}` : ''}`)).join('\n');
  return `${body}\n\n### Fonti\n${srcMd}`;
}
function askAnswerHtml(h, idx = 0) {
  const ok = n => n >= 1 && n <= h.src.length;
  const body = renderMd(h.answer).replace(/\[(\d{1,2})\]/g, (m, n) => (ok(+n) ? `<a class="cite" href="${askHref(h.src[n - 1])}" title="${esc(askLabel(h.src[n - 1]))}">${n}</a>` : ''));
  const used = h.src.map((c, i) => ({ c, n: i + 1 })).filter(x => new RegExp(`\\[${x.n}\\]`).test(h.answer));
  return `<article class="ask-a">
    <p class="ask-q">${esc(h.q)}</p>
    <div class="notes ask-body">${body}</div>
    ${used.length ? `<ol class="ask-src">${used.map(x => `<li value="${x.n}"><a href="${askHref(x.c)}">${x.c.type === 'pdf' ? '📄 ' : ''}${esc(askLabel(x.c))}</a></li>`).join('')}</ol>` : ''}
    <div class="ask-acts">
      <button type="button" class="btn sm primary" data-ask-save="new:${idx}">💾 Salva come nuova sezione</button>
      <button type="button" class="btn sm" data-ask-save="add:${idx}">＋ Aggiungi a una sezione</button>
      <button type="button" class="btn sm ghost" data-ask-save="copy:${idx}">Copia</button>
    </div>
  </article>`;
}
function askSaveNewSheet(h) {
  return new Promise(resolve => {
    const nbs = state.notebooks.filter(n => !n.kind);
    if (!nbs.length) { toast('Crea prima un notebook'); resolve(null); return; }
    const defNb = (askState.scope && nbById(askState.scope)) ? askState.scope : nbs[0].id;
    const defTitle = String(h.q || '').replace(/[?!.]+$/, '').trim().slice(0, 90) || 'Sintesi dalle fonti';
    const sh = openSheet(`
      <h2>Salva risposta come nuova sezione</h2>
      <label class="field"><span>Titolo della sezione</span><input class="input" id="asTitle" value="${esc(defTitle)}"></label>
      <div class="grid2">
        <label class="field"><span>Notebook</span><select class="input" id="asNb">${nbs.map(n => `<option value="${n.id}" ${n.id === defNb ? 'selected' : ''}>${esc(n.name)}</option>`).join('')}</select></label>
        <label class="field"><span>Cartella</span><select class="input" id="asGrp"></select></label>
      </div>
      <label class="check"><input type="checkbox" id="asSrc" checked><span>Includi l’elenco cliccabile delle fonti in fondo</span></label>
      <div class="modal-actions">
        <button type="button" class="btn ghost" data-as="no">Annulla</button>
        <button type="button" class="btn primary" data-as="ok">Crea sezione</button>
      </div>`, { label: 'Salva come sezione', onClose: v => resolve(v || null) });
    const fillG = () => {
      const nb = nbById($('#asNb', sh.el).value);
      $('#asGrp', sh.el).innerHTML = nb ? groupOptions(nb, '') : '<option value="">Nessuna</option>';
    };
    fillG();
    $('#asNb', sh.el).addEventListener('change', fillG);
    $('[data-as="no"]', sh.el).onclick = () => sh.close(null);
    $('[data-as="ok"]', sh.el).onclick = async () => {
      const nbId = $('#asNb', sh.el).value;
      const title = $('#asTitle', sh.el).value.trim() || defTitle;
      const gv = $('#asGrp', sh.el).value;
      const groupId = gv && gv !== '__new' ? gv : null;
      const md = askItemToMd(h, { includeSources: $('#asSrc', sh.el).checked });
      const sec = newSection(nbId, { groupId, title, md, source: 'Chiedi alle tue fonti' });
      await saveSection(sec);
      sh.close(sec);
    };
  });
}
function viewAsk(nbId) {
  if (nbId !== undefined && nbById(nbId)) askState.scope = nbId;
  const nbs = state.notebooks.filter(n => !n.kind && (secsOf(n.id).length || state.pdfs.some(p => p.notebookId === n.id)));
  if (askState.scope && !nbById(askState.scope)) askState.scope = '';
  setView(`
    <header class="page-head"><div><h1>Chiedi alle tue fonti</h1><p class="lede">La risposta viene solo dai tuoi appunti e dai tuoi PDF, con il numero della fonte dopo ogni affermazione. Puoi salvarla subito come nuova sezione o aggiungerla a una esistente.</p></div></header>
    ${AI.ready() ? `<form class="ask-form" id="askF">
      <label class="field"><span>Dove cercare</span><select class="input" id="askScope"><option value="">Tutti i notebook</option>${nbs.map(n => `<option value="${n.id}" ${n.id === askState.scope ? 'selected' : ''}>${esc(n.name)}</option>`).join('')}</select></label>
      <label class="field"><span>Domanda</span><textarea class="input" id="askQ" rows="2" placeholder="Es. Qual è la differenza tra sindrome di Wallenberg e sindrome di Weber?"></textarea></label>
      <div class="actions"><button class="btn primary" type="submit" id="askGo">Chiedi</button><a class="btn ghost" href="#/search">🔍 Cerca testuale in tutte le fonti</a></div>
    </form>` : '<div class="empty"><p>Serve la chiave dell’AI: aggiungila in Impostazioni → Intelligenza artificiale.</p><a class="btn primary" href="#/settings">Vai alle impostazioni</a></div>'}
    <div id="askOut">${askState.hist.map((h, i) => askAnswerHtml(h, i)).join('')}</div>`);
  // Indicizza in sottofondo eventuali PDF locali non ancora indicizzati così entrano subito nelle fonti
  loadPdfTextKeys().then(() => { if (PdfIndex.pending().length) PdfIndex.run(); });
  $('#askOut')?.addEventListener('click', async e => {
    const b = e.target.closest('[data-ask-save]');
    if (!b) return;
    const [act, rawIdx] = b.dataset.askSave.split(':');
    const h = askState.hist[+rawIdx];
    if (!h) return;
    if (act === 'copy') {
      try { await navigator.clipboard.writeText(askItemToMd(h, { includeSources: true })); toast('Risposta copiata in Markdown'); }
      catch { toast('Impossibile copiare negli appunti', 'err'); }
      return;
    }
    if (act === 'new') {
      const sec = await askSaveNewSheet(h);
      if (sec) toast(`Sezione “${sec.title}” creata`, '', { label: 'Apri', fn: () => go(`#/sec/${sec.id}/read`) });
      return;
    }
    if (act === 'add') {
      const target = await pickSectionSheet('A quale sezione aggiungere la risposta?');
      if (!target) return;
      const head = String(h.q || '').replace(/[?!.]+$/, '').trim() || 'Sintesi dalle fonti';
      const addMd = `## ${head}\n\n${askItemToMd(h, { includeSources: true })}`;
      const base = String(target.md || '').replace(/\s+$/, '');
      target.md = base ? `${base}\n\n${addMd}` : addMd;
      await saveSection(target);
      toast(`Risposta aggiunta a “${target.title}”`, '', { label: 'Apri', fn: () => go(`#/sec/${target.id}/read`) });
    }
  });
  const f = $('#askF');
  if (!f) return;
  $('#askScope').addEventListener('change', e => { askState.scope = e.target.value; });
  $('#askQ').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); f.requestSubmit(); } });
  f.addEventListener('submit', async e => {
    e.preventDefault();
    const q = $('#askQ').value.trim();
    if (!q) return;
    const btn = $('#askGo');
    btn.disabled = true; btn.textContent = 'Cerco nelle tue fonti…';
    try {
      const ranked = askRank(await askChunks(askState.scope), q);
      const src = [];
      let size = 0;
      for (const r of ranked) { if (src.length >= 10 || size > 22000) break; if (src.some(s => s.type === r.c.type && s.id === r.c.id && s.text === r.c.text)) continue; src.push(r.c); size += r.c.text.length; }
      let answer;
      if (!src.length) answer = 'Nelle tue fonti non trovo niente su questo. Prova con altre parole (per esempio il nome della struttura o della malattia), oppure cerca in tutti i notebook.';
      else {
        btn.textContent = 'Leggo e rispondo…';
        const r = await AI.generate({ system: ASK_SYS + styleRulesBlock(), text: `DOMANDA: ${q}\n\nFONTI:\n${src.map((c, i) => `[${i + 1}] ${c.type === 'pdf' ? `PDF “${c.title}”, pagina ${c.page}` : `Appunti “${c.title}”${c.head ? ` › ${c.head}` : ''}`}\n${c.text}`).join('\n\n')}`, maxTokens: 4000 });
        answer = String(r.text || '').trim();
      }
      askState.hist.unshift({ q, answer, src });
      askState.hist = askState.hist.slice(0, 10);
      $('#askQ').value = '';
      $('#askOut').innerHTML = askState.hist.map((h, i) => askAnswerHtml(h, i)).join('');
    } catch (err) { toast(err.message || 'Non riuscito', 'err'); }
    btn.disabled = false; btn.textContent = 'Chiedi';
  });
  setTimeout(() => $('#askQ')?.focus(), 50);
}

/* =====================================================================
   v3.95: importare Word, PowerPoint e foto
   Word e PowerPoint diventano testo (titoli, elenchi, tabelle, note delle
   diapositive) e passano dall’importazione del testo, con le stesse opzioni.
   Le foto (lavagna, appunti a mano, pagine di libro) le trascrive l’AI.
   ===================================================================== */
const xmlDoc = s => new DOMParser().parseFromString(s, 'application/xml');
const kids = (el, name) => [...(el?.children || [])].filter(c => c.localName === name);
const desc = (el, name) => (el ? [...el.getElementsByTagNameNS('*', name)] : []);
const mdCell = t => String(t || '').replace(/\|/g, '/').replace(/\s*\n\s*/g, ' ').trim() || ' ';
const mdTable = rows => {
  const w = Math.max(...rows.map(r => r.length));
  if (!rows.length || w < 1) return '';
  const pad = r => [...r, ...Array(w - r.length).fill(' ')];
  return [`| ${pad(rows[0]).map(mdCell).join(' | ')} |`, `|${Array(w).fill(' --- ').join('|')}|`, ...rows.slice(1).map(r => `| ${pad(r).map(mdCell).join(' | ')} |`)].join('\n');
};
async function docxToMd(file) {
  await ensureJSZip();
  const zip = await window.JSZip.loadAsync(file);
  const xml = await zip.file('word/document.xml')?.async('string');
  if (!xml) throw new Error('Questo file Word non ha testo leggibile.');
  const d = xmlDoc(xml);
  const body = desc(d, 'body')[0];
  const attr = (el, n) => el?.getAttributeNS?.('http://schemas.openxmlformats.org/wordprocessingml/2006/main', n) || el?.getAttribute?.(`w:${n}`) || '';
  const runText = r => {
    let t = '';
    [...r.children].forEach(c => { if (c.localName === 't') t += c.textContent; else if (c.localName === 'tab') t += ' '; else if (c.localName === 'br') t += '\n'; });
    const b = kids(kids(r, 'rPr')[0], 'b')[0];
    const bold = b && !['0', 'false'].includes(attr(b, 'val'));
    return bold && t.trim() ? `**${t.trim()}**${/\s$/.test(t) ? ' ' : ''}` : t;
  };
  const paraText = p => [...p.children].map(c => (c.localName === 'r' ? runText(c) : c.localName === 'hyperlink' ? kids(c, 'r').map(runText).join('') : '')).join('').replace(/\*\*\*\*/g, '').trim();
  const out = [];
  [...(body?.children || [])].forEach(el => {
    if (el.localName === 'p') {
      const t = paraText(el);
      if (!t) return;
      const pPr = kids(el, 'pPr')[0];
      const style = attr(kids(pPr, 'pStyle')[0], 'val');
      const hm = style.match(/(?:heading|titolo|intestazione)\s*(\d)/i);
      const num = kids(pPr, 'numPr')[0];
      if (/^title$|^titolo$/i.test(style)) out.push(`# ${t.replace(/\*\*/g, '')}`);
      else if (hm) out.push(`${'#'.repeat(Math.min(4, +hm[1] + 1))} ${t.replace(/\*\*/g, '')}`);
      else if (num || /list/i.test(style)) out.push(`${'  '.repeat(+attr(kids(num, 'ilvl')[0], 'val') || 0)}- ${t}`);
      else out.push(t);
    } else if (el.localName === 'tbl') {
      const rows = kids(el, 'tr').map(tr => kids(tr, 'tc').map(tc => kids(tc, 'p').map(paraText).filter(Boolean).join(' ')));
      if (rows.length) out.push('', mdTable(rows), '');
    }
  });
  // righe vuote tra i blocchi, ma gli elenchi restano uniti
  return out.reduce((acc, l, i) => { const prevList = /^\s*- /.test(out[i - 1] || ''); const list = /^\s*- /.test(l); return acc + (i ? (prevList && list ? '\n' : '\n\n') : '') + l; }, '').replace(/\n{3,}/g, '\n\n').trim();
}
async function pptxToMd(file) {
  await ensureJSZip();
  const zip = await window.JSZip.loadAsync(file);
  // l’ordine delle diapositive: quello della presentazione
  let order = [];
  try {
    const pres = xmlDoc(await zip.file('ppt/presentation.xml').async('string'));
    const rels = xmlDoc(await zip.file('ppt/_rels/presentation.xml.rels').async('string'));
    const map = new Map(desc(rels, 'Relationship').map(r => [r.getAttribute('Id'), r.getAttribute('Target')]));
    order = desc(pres, 'sldId').map(s => map.get(s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') || s.getAttribute('r:id'))).filter(Boolean).map(t => `ppt/${t.replace(/^\/?ppt\//, '').replace(/^\.\.\//, '')}`);
  } catch { order = []; }
  if (!order.length) order = Object.keys(zip.files).filter(n => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a, b) => +a.match(/(\d+)\.xml/)[1] - +b.match(/(\d+)\.xml/)[1]);
  const paraLines = (txBody, base = 0) => desc(txBody, 'p').filter(p => p.parentNode === txBody).map(p => {
    const t = desc(p, 't').map(x => x.textContent).join('').trim();
    const lvl = +(kids(p, 'pPr')[0]?.getAttribute('lvl') || 0) + base;
    return t ? { t, lvl } : null;
  }).filter(Boolean);
  const out = [];
  let n = 0;
  for (const path of order) {
    const f = zip.file(path);
    if (!f) continue;
    n++;
    const d = xmlDoc(await f.async('string'));
    let title = '';
    const lines = [];
    desc(d, 'sp').forEach(sp => {
      const ph = desc(sp, 'ph')[0];
      const type = ph?.getAttribute('type') || '';
      const tx = kids(sp, 'txBody')[0];
      if (!tx) return;
      const ls = paraLines(tx);
      if (!ls.length) return;
      if (/title/i.test(type) && !title) { title = ls.map(l => l.t).join(' '); return; }
      lines.push(...ls);
    });
    const tables = desc(d, 'tbl').map(t => mdTable(kids(t, 'tr').map(tr => kids(tr, 'tc').map(tc => desc(tc, 't').map(x => x.textContent).join(' ').trim()))));
    // le note del relatore
    let notes = '';
    try {
      const relPath = path.replace(/slides\/(slide\d+\.xml)$/, 'slides/_rels/$1.rels');
      const rel = zip.file(relPath) && xmlDoc(await zip.file(relPath).async('string'));
      const target = rel && desc(rel, 'Relationship').find(r => /notesSlide/.test(r.getAttribute('Type') || ''))?.getAttribute('Target');
      if (target) {
        const nd = xmlDoc(await zip.file(`ppt/${target.replace(/^\.\.\//, '')}`).async('string'));
        notes = desc(nd, 'sp').filter(sp => desc(sp, 'ph')[0]?.getAttribute('type') === 'body').map(sp => desc(sp, 't').map(x => x.textContent).join(' ')).join(' ').replace(/\s+/g, ' ').trim();
      }
    } catch { notes = ''; }
    if (!title && !lines.length && !tables.length && !notes) continue;
    out.push(`## Diapositiva ${n}${title ? `: ${title}` : ''}`);
    if (lines.length) out.push(lines.map(l => `${'  '.repeat(l.lvl)}- ${l.t}`).join('\n'));
    tables.forEach(t => out.push(t));
    if (notes) out.push(`> Note: ${notes}`);
  }
  if (!out.length) throw new Error('In questa presentazione non trovo testo (forse le diapositive sono solo immagini: in quel caso falle una foto o esportale in PDF).');
  return out.join('\n\n');
}
const PHOTO_SYS = `Trascrivi fedelmente in Markdown il contenuto di queste foto: diapositive, lavagne, appunti scritti a mano, pagine di libro di medicina.
- Mantieni titoli, elenchi, tabelle; frecce e schemi diventano elenchi annidati (con → dove c’è una freccia).
- Non aggiungere nozioni e non correggere: trascrivi. Una parola che non si legge: [illeggibile].
- Una foto dopo l’altra, nell’ordine; prima di ognuna "## Foto N" (N = numero della foto).
Rispondi SOLO con la trascrizione.`;
async function photosToMd(files) {
  const imgs = [];
  for (const f of files.slice(0, 10)) {
    const im = await compressImage(f, { max: 2000, quality: 0.85 });
    imgs.push({ mime: im.blob.type, data: await blobToBase64(im.blob), im });
  }
  const r = await AI.generate({ system: PHOTO_SYS, text: `Ecco ${imgs.length === 1 ? 'la foto' : `${imgs.length} foto, in ordine`}. Trascrivi.`, images: imgs.map(({ mime, data }) => ({ mime, data })), maxTokens: 16000 });
  return { md: String(r.text || '').trim().replace(/^```(?:markdown|md)?[ \t]*\n/i, '').replace(/\n```\s*$/, '').trim(), imgs };
}
// dalla scheda “File” dell’importazione: il testo estratto va nella scheda Testo
async function importOfficeFiles(files, { keepPhotos = true } = {}) {
  const word = files.filter(f => /\.docx$/i.test(f.name));
  const ppt = files.filter(f => /\.pptx$/i.test(f.name));
  const photos = files.filter(f => /^image\//.test(f.type) || /\.(jpe?g|png|webp|heic|heif)$/i.test(f.name));
  const old = files.filter(f => /\.(doc|ppt)$/i.test(f.name));
  if (old.length) throw new Error('I vecchi formati .doc e .ppt non si leggono: aprili e salvali come .docx o .pptx (o esportali in PDF).');
  if (!word.length && !ppt.length && !photos.length) throw new Error('Scegli un file Word (.docx), PowerPoint (.pptx) o delle foto.');
  const parts = [];
  for (const f of word) parts.push(await docxToMd(f));
  for (const f of ppt) parts.push(await pptxToMd(f));
  if (photos.length) {
    if (!AI.ready()) throw new Error('Per leggere le foto serve l’AI: aggiungi la chiave in Impostazioni.');
    const { md, imgs } = await photosToMd(photos);
    let text = md;
    if (keepPhotos) {
      for (let i = 0; i < imgs.length; i++) {
        const saved = await saveImage(imgs[i].im, importDraft.nbId || '_inbox');
        const tag = `![Foto ${i + 1}](img:${saved.id})`;
        const re = new RegExp(`(^|\\n)(##\\s*Foto\\s*${i + 1}\\b[^\\n]*)`);
        text = re.test(text) ? text.replace(re, `$1$2\n\n${tag}`) : `${text}\n\n${tag}`;
      }
    }
    parts.push(text);
  }
  const base = files[0].name.replace(/\.[^.]+$/, '');
  return { text: parts.join('\n\n'), title: files.length === 1 && !photos.length ? base : '' };
}

/* =====================================================================
   v4.05: Raccolta — schemi, reel e post salvati dai social
   Ogni elemento (record “clip” nei link) tiene il link del post, gli
   screenshot (nell’archivio delle immagini), una nota e i tag. Il post di
   Instagram si vede incorporato com’è (Instagram non lascia scaricare foto e
   video); gli screenshot restano tuoi anche se il post sparisce. Con i tag
   gli elementi compaiono nelle note cliniche, nelle sezioni, nei notebook e
   nelle cartelle dello stesso argomento, e nella pagina del tag.
   ===================================================================== */
const SOCIAL_NAMES = { instagram: 'Instagram', tiktok: 'TikTok', facebook: 'Facebook', threads: 'Threads', youtube: 'YouTube', web: 'Sito', img: 'Screenshot' };
const clips = () => state.links.filter(l => l.kind === 'clip');
const clipById = id => state.links.find(l => l.id === id && l.kind === 'clip');
const clipImgs = c => (Array.isArray(c.images) ? c.images : []).filter(x => x && x.id);
// che cosa è un link: il sito e, se si può, l’indirizzo da incorporare
function socialOf(raw) {
  const m0 = /https?:\/\/[^\s<>"']+/i.exec(String(raw || ''));
  if (!m0) return null;
  let u;
  try { u = new URL(m0[0]); } catch { return null; }
  const h = u.hostname.replace(/^(www|m|l)\./, '');
  if (h === 'instagram.com' || h.endsWith('.instagram.com') || h === 'instagr.am') {
    const m = /\/(p|reels?|tv)\/([A-Za-z0-9_-]{5,})/.exec(u.pathname);
    if (m) {
      const kind = m[1] === 'p' ? 'p' : m[1] === 'tv' ? 'tv' : 'reel';
      return { site: 'instagram', kind, key: `ig:${m[2]}`, url: `https://www.instagram.com/${kind}/${m[2]}/`, embed: `https://www.instagram.com/p/${m[2]}/embed/captioned/` };
    }
    return { site: 'instagram', kind: 'other', key: `url:${u.origin}${u.pathname}`, url: `${u.origin}${u.pathname}`, embed: '' };
  }
  if (h.endsWith('tiktok.com')) {
    const m = /\/video\/(\d{6,})/.exec(u.pathname);
    return { site: 'tiktok', kind: m ? 'video' : 'other', key: m ? `tt:${m[1]}` : `url:${u.href}`, url: m ? `${u.origin}${u.pathname}` : u.href, embed: m ? `https://www.tiktok.com/embed/v2/${m[1]}` : '' };
  }
  if (h.endsWith('youtube.com') || h === 'youtu.be') {
    const info = typeof videoInfo === 'function' ? videoInfo(u.href) : null;
    return { site: 'youtube', kind: 'video', key: info && info.id ? `yt:${info.id}` : `url:${u.href}`, url: u.href, embed: info && info.id ? videoEmbedSrc({ url: u.href }) : '' };
  }
  if (h.endsWith('facebook.com') || h === 'fb.watch') return { site: 'facebook', kind: 'other', key: `url:${u.href}`, url: u.href, embed: '' };
  if (h.endsWith('threads.net') || h.endsWith('threads.com')) return { site: 'threads', kind: 'other', key: `url:${u.origin}${u.pathname}`, url: `${u.origin}${u.pathname}`, embed: '' };
  return { site: 'web', kind: 'other', key: `url:${u.href}`, url: u.href, embed: '' };
}
// i link che vanno nella Raccolta quando li condividi all’app (gli altri vanno in Importa)
const isSocialLink = raw => { const s = socialOf(raw); return !!s && ['instagram', 'tiktok', 'facebook', 'threads'].includes(s.site); };
function clipDefaultTitle(s) {
  const d = new Date().toLocaleDateString('it', { day: 'numeric', month: 'short' });
  if (!s) return `Screenshot del ${d}`;
  const what = s.site === 'instagram' ? (s.kind === 'reel' ? 'Reel' : 'Post') : s.site === 'tiktok' ? 'Video' : 'Link';
  return `${what} ${SOCIAL_NAMES[s.site] || ''} del ${d}`.replace(/\s+/g, ' ');
}
// salva un elemento nuovo (o ritrova quello con lo stesso post)
async function addClip({ url = '', files = [], title = '', note = '', tags = [] } = {}) {
  const s = url ? socialOf(url) : null;
  if (url && !s) throw new Error('Questo non sembra un link');
  if (s) {
    const old = clips().find(c => c.key === s.key);
    if (old) {
      if (files.length) { await addClipImages(old, files); }
      return { clip: old, existed: true };
    }
  }
  const now = Date.now();
  const c = { id: uid(), kind: 'clip', notebookId: '_clips', created: now, title: title || clipDefaultTitle(s), note, tags, images: [] };
  if (s) Object.assign(c, { url: s.url, site: s.site, key: s.key });
  else c.site = 'img';
  await saveLink(c);
  if (files.length) await addClipImages(c, files);
  return { clip: c, existed: false };
}
// screenshot e foto: più grandi del solito, così il testo degli schemi resta leggibile
async function addClipImages(c, files) {
  let n = 0;
  for (const f of files) {
    if (!f || !/^image\//.test(f.type || '')) continue;
    try {
      const res = await compressImage(f, { max: 2400, quality: 0.86 });
      const im = await saveImage(res, '_clips');
      c.images = [...clipImgs(c), { id: im.id }];
      n++;
    } catch (err) { toast(err.message || `Non riesco a leggere ${f.name || 'l’immagine'}`, 'err'); }
  }
  if (n) await saveLink(c);
  return n;
}
// le parole con cui un tag “aggancia” una pagina: titolo, specialità, notebook, cartella, tag
const clipWord = t => foldAccents(String(t || '')).replace(/[-_#]+/g, ' ').replace(/\s+/g, ' ').trim();
function clipsMatching(words) {
  const w = new Set(words.filter(Boolean).map(clipWord).filter(x => x.length > 1));
  if (!w.size) return [];
  return clips().filter(c => tagsOf(c).some(t => w.has(clipWord(t)))).sort((a, b) => (b.star ? 1 : 0) - (a.star ? 1 : 0) || (b.created || 0) - (a.created || 0));
}
const clipsForSec = s => clipsMatching([s.title, ...tagsOf(s)]);
const clipsForNb = nb => clipsMatching([nb.name]);
const clipsForGroup = g => clipsMatching([g.name]);
const clipsForNote = n => clipsMatching([n.title, n.specialty, ...tagsOf(n), ...(n.aka || [])]);
// dove compare un elemento, con i suoi tag
function clipPlaces(c) {
  const t = new Set(tagsOf(c).map(clipWord));
  if (!t.size) return [];
  const out = [];
  clinicalNotes().forEach(n => { if ([n.title, n.specialty, ...tagsOf(n)].some(x => t.has(clipWord(x)))) out.push({ k: 'Nota clinica', name: n.title, cn: n.id }); });
  state.notebooks.filter(n => !n.kind).forEach(nb => {
    if (t.has(clipWord(nb.name))) out.push({ k: 'Notebook', name: nb.name, href: `#/nb/${nb.id}` });
    groupsOf(nb).forEach(g => { if (t.has(clipWord(g.name))) out.push({ k: 'Cartella', name: `${nb.name} › ${[...groupAncestors(nb, g), g].map(x => x.name).join(' › ')}`, href: `#/nb/${nb.id}/${g.id}` }); });
  });
  liveSecs().forEach(s => { if ([s.title, ...tagsOf(s)].some(x => t.has(clipWord(x)))) out.push({ k: 'Sezione', name: s.title, href: `#/sec/${s.id}` }); });
  return out.slice(0, 40);
}
// i tag che conviene usare: quelli già usati, i notebook, le cartelle, le specialità delle note cliniche
function clipTagHints() {
  const out = new Map();
  const add = t => { const k = normTag(t); if (k && k.length > 1 && !out.has(clipWord(k))) out.set(clipWord(k), k); };
  clips().forEach(c => tagsOf(c).forEach(add));
  state.notebooks.filter(n => !n.kind).forEach(nb => { add(nb.name); groupsOf(nb).forEach(g => add(g.name)); });
  clinicalNotes().forEach(n => { add(n.specialty); });
  allTags().forEach(([t]) => add(t));
  return [...out.values()].slice(0, 500);
}
function clipCard(c) {
  const im = clipImgs(c)[0];
  return `<a class="clip-card" href="#/raccolta/${c.id}">
    <span class="clip-thumb ${im ? '' : `clip-ph clip-${c.site || 'web'}`}">${im ? `<img class="nb-img" data-img="${esc(im.id)}" alt="">` : `<span>${esc(SOCIAL_NAMES[c.site] || 'Link')}</span>`}${clipImgs(c).length > 1 ? `<b class="clip-n">${clipImgs(c).length}</b>` : ''}${c.url && im ? `<i class="clip-site">${esc(SOCIAL_NAMES[c.site] || '')}</i>` : ''}</span>
    <span class="clip-meta"><span class="clip-title">${c.star ? '<span class="pp-star">★</span> ' : ''}${esc(c.title || 'Senza titolo')}</span>
    ${tagsOf(c).length ? `<span class="clip-tags">${tagsOf(c).slice(0, 4).map(t => `#${esc(t)}`).join(' ')}</span>` : '<span class="clip-tags clip-notag">senza tag</span>'}</span>
  </a>`;
}
const clipGrid = list => `<div class="clip-grid">${list.map(clipCard).join('')}</div>`;
const clipState = { q: '', tag: '', star: false, notag: false };
function viewClips(a, b) {
  if (a && !['sec', 'nb', 'g', 'cn'].includes(a)) return viewClip(a);
  // elenco filtrato per una pagina dell’app: gli elementi con i tag che la agganciano
  let ctx = null;
  if (a === 'sec') { const s = secById(b); if (s) ctx = { title: s.title, back: `#/sec/${s.id}`, list: clipsForSec(s), tags: [s.title, ...tagsOf(s)] }; }
  if (a === 'nb') { const nb = nbById(b); if (nb) ctx = { title: nb.name, back: `#/nb/${nb.id}`, list: clipsForNb(nb), tags: [nb.name] }; }
  if (a === 'g') { for (const nb of state.notebooks) { const g = groupsOf(nb).find(x => x.id === b); if (g) ctx = { title: g.name, back: `#/nb/${nb.id}/${g.id}`, list: clipsForGroup(g), tags: [g.name] }; } }
  if (a === 'cn') { const n = clinicalNotes().find(x => x.id === b); if (n) ctx = { title: n.title, back: '#/clinic', list: clipsForNote(n), tags: [n.title, n.specialty] }; }
  if (a && !ctx) { location.replace('#/raccolta'); return; }
  if (ctx) {
    setView(`
      <a class="back" href="${ctx.back}">${esc(ctx.title)}</a>
      <header class="page-head"><div><h1>Raccolta · ${esc(ctx.title)}</h1><p class="lede">${ctx.list.length ? `${ctx.list.length} ${ctx.list.length === 1 ? 'elemento' : 'elementi'} con un tag che corrisponde: ${ctx.tags.filter(Boolean).map(t => `#${esc(normTag(t))}`).join(', ')}` : 'Nessun elemento con questi tag.'}</p></div>
      <div class="actions"><a class="btn" href="#/raccolta">Tutta la Raccolta</a></div></header>
      ${ctx.list.length ? clipGrid(ctx.list) : ''}`);
    return;
  }
  const all = clips().sort((x, y) => (y.created || 0) - (x.created || 0));
  const st = clipState;
  const tagCount = new Map();
  all.forEach(c => tagsOf(c).forEach(t => tagCount.set(t, (tagCount.get(t) || 0) + 1)));
  const tags = [...tagCount.entries()].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0], 'it'));
  const untagged = all.filter(c => !tagsOf(c).length).length;
  setView(`
    <header class="page-head">
      <div><h1>Raccolta</h1><p class="lede">${all.length ? `${all.length} ${all.length === 1 ? 'elemento' : 'elementi'}${untagged ? ` · ${untagged} senza tag` : ''}` : 'Schemi, reel e post che trovi su Instagram (o altrove), con i tuoi screenshot, in un posto solo.'}</p></div>
    </header>
    <form class="clip-add" id="clipAdd">
      <input class="input" type="url" id="clipUrl" placeholder="Incolla il link del post (Instagram, TikTok…)" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Link del post">
      <button class="btn primary" type="submit">Salva</button>
      <button class="btn" type="button" data-act="clip-img">＋ Screenshot</button>
    </form>
    <p class="hint">Su Android, da Instagram tocca <b>Condividi</b> › <b>Notebook</b>; dalla galleria condividi gli screenshot nello stesso modo. Sul computer puoi anche incollare un’immagine qui (Ctrl+V).</p>
    ${all.length ? `
      <input type="search" class="input search" id="clipQ" placeholder="Cerca nei titoli, nelle note, nei tag e nel testo letto dall’AI" aria-label="Cerca nella Raccolta" value="${esc(st.q)}">
      <div class="tag-cloud">
        <button type="button" class="tag ${st.star ? 'on' : ''}" data-clipstar aria-pressed="${st.star}">★ Utili</button>
        ${untagged ? `<button type="button" class="tag ${st.notag ? 'on' : ''}" data-clipnotag aria-pressed="${st.notag}">Senza tag <small>${untagged}</small></button>` : ''}
        ${tags.map(([t, n]) => `<button type="button" class="tag ${st.tag === t ? 'on' : ''}" data-cliptag="${esc(t)}" aria-pressed="${st.tag === t}">#${esc(t)} <small>${n}</small></button>`).join('')}
      </div>
      <div id="clipList"></div>` : `
      <div class="empty"><p>Salva qui il link di un post o i tuoi screenshot, e aggiungi un tag con la materia o l’argomento (per esempio <b>nefrologia</b>, <b>sindrome nefrosica</b>). Quando creerai la nota clinica, la sezione o il notebook con quel nome, li ritroverai lì.</p></div>`}`);
  const draw = () => {
    const box = $('#clipList');
    if (!box) return;
    const f = foldAccents(st.q.trim());
    const list = all.filter(c => (!st.tag || tagsOf(c).includes(st.tag)) && (!st.star || c.star) && (!st.notag || !tagsOf(c).length)
      && (!f || foldAccents(`${c.title} ${c.note || ''} ${tagsOf(c).join(' ')} ${c.text || ''} ${c.url || ''}`).includes(f)));
    box.innerHTML = list.length ? clipGrid(list) : '<p class="hint">Nessun elemento corrisponde.</p>';
  };
  draw();
  $('#clipQ')?.addEventListener('input', e => { st.q = e.target.value; draw(); });
  on('[data-cliptag]', 'click', e => { const t = e.currentTarget.dataset.cliptag; st.tag = st.tag === t ? '' : t; route(); });
  on('[data-clipstar]', 'click', () => { st.star = !st.star; route(); });
  on('[data-clipnotag]', 'click', () => { st.notag = !st.notag; route(); });
  const save = async (opts) => {
    try {
      const { clip, existed } = await addClip(opts);
      toast(existed ? 'L’avevi già salvato: eccolo' : 'Salvato nella Raccolta: aggiungi i tag');
      go(`#/raccolta/${clip.id}`);
    } catch (err) { toast(err.message || 'Non riesco a salvarlo', 'err'); }
  };
  $('#clipAdd').addEventListener('submit', e => {
    e.preventDefault();
    const v = $('#clipUrl').value.trim();
    if (!v) { toast('Incolla prima il link del post'); $('#clipUrl').focus(); return; }
    save({ url: v });
  });
  on('[data-act="clip-img"]', 'click', async () => { const files = await chooseImageFiles(); if (files.length) save({ files }); });
  // un’immagine incollata (computer) diventa un elemento nuovo
  const onPaste = e => {
    if (isTyping() && document.activeElement?.id !== 'clipUrl') return;
    const files = [...(e.clipboardData?.files || [])].filter(f => /^image\//.test(f.type));
    if (!files.length) return;
    e.preventDefault();
    save({ files });
  };
  document.addEventListener('paste', onPaste);
  addCleanup(() => document.removeEventListener('paste', onPaste));
}
function viewClip(id) {
  const c = clipById(id);
  if (!c) return notFound('Questo elemento della Raccolta');
  const s = c.url ? socialOf(c.url) : null;
  const places = clipPlaces(c);
  const hints = clipTagHints().filter(t => !tagsOf(c).includes(t));
  setView(`<div id="clipDetail">
    <a class="back" href="#/raccolta">Raccolta</a>
    <header class="page-head clip-head">
      <div><h1>${c.star ? '<span class="pp-star">★</span> ' : ''}${esc(c.title || 'Senza titolo')}</h1>
      <p class="meta">${esc([SOCIAL_NAMES[c.site] || '', new Date(c.created || Date.now()).toLocaleDateString('it', { day: 'numeric', month: 'long', year: 'numeric' })].filter(Boolean).join(' · '))}</p></div>
    </header>
    <div class="row-actions">
      ${c.url ? `<a class="btn" href="${esc(c.url)}" target="_blank" rel="noopener">Apri su ${esc(SOCIAL_NAMES[c.site] === 'Sito' ? 'il sito' : SOCIAL_NAMES[c.site] || 'il sito')}</a>` : ''}
      <button class="btn" type="button" data-act="clip-addimg">＋ Screenshot</button>
      ${clipImgs(c).length ? '<button class="btn ghost" type="button" data-act="clip-ai">✨ Leggi lo schema con l’AI</button>' : ''}
      <button class="btn ghost" type="button" data-act="clip-tosec">Metti in una sezione</button>
      <button class="btn ghost" type="button" data-act="clip-tocn">Aggiungi a una nota clinica</button>
      <button class="btn ghost" type="button" data-act="clip-star" aria-pressed="${!!c.star}">★ ${c.star ? 'Utile' : 'Segna utile'}</button>
      <button class="btn ghost" type="button" data-act="clip-rename">Rinomina</button>
    </div>
    <div class="clip-fields">
      <label class="field"><span>Tag: la materia e l’argomento, separati da virgole</span>
        <input class="input" id="clipTags" value="${esc(tagsOf(c).join(', '))}" placeholder="Es. nefrologia, sindrome nefrosica" autocomplete="off" autocapitalize="off" list="clipTagList">
        <datalist id="clipTagList">${hints.map(t => `<option value="${esc(t)}">`).join('')}</datalist></label>
      ${hints.length ? `<div class="tag-suggest"><span class="hint">Tocca per aggiungere:</span>${hints.filter(t => clipWord(`${c.title} ${c.note || ''} ${c.text || ''}`).includes(clipWord(t))).concat(hints).filter((t, i, arr) => arr.indexOf(t) === i).slice(0, 12).map(t => `<button type="button" class="tag" data-cliphint="${esc(t)}">#${esc(t)}</button>`).join('')}</div>` : ''}
      <label class="field"><span>Nota: perché ti è servito, cosa ricordare</span><textarea class="input" id="clipNote" rows="2" placeholder="Es. schema chiaro delle glomerulonefriti, rivederlo per l’esame">${esc(c.note || '')}</textarea></label>
      <p class="hint" id="clipSaved" aria-live="polite"></p>
    </div>
    ${s && s.embed ? `<div class="clip-embed clip-embed-${esc(s.site)}"><iframe src="${esc(s.embed)}" title="Post di ${esc(SOCIAL_NAMES[s.site])}" loading="lazy" allow="autoplay; encrypted-media; picture-in-picture; clipboard-write; fullscreen" allowfullscreen scrolling="no"></iframe></div>
      <p class="hint">Il post si vede da ${esc(SOCIAL_NAMES[s.site])} e serve internet: se l’autore lo cancella sparisce anche da qui. Per gli schemi importanti aggiungi uno screenshot, che resta tuo.</p>` : c.url ? `<p class="hint">Questo link non si può mostrare qui dentro: aprilo con il pulsante in alto. Per tenerne il contenuto aggiungi uno screenshot.</p>` : ''}
    ${clipImgs(c).length ? `<h2 class="sub">Screenshot</h2><div class="clip-gal">${clipImgs(c).map((x, i) => `<figure class="clip-fig"><img class="nb-img" data-img="${esc(x.id)}" data-clipzoom="${esc(x.id)}" alt="Screenshot ${i + 1}" title="Tocca per ingrandire"><button type="button" class="btn sm ghost danger clip-x" data-clipdel="${esc(x.id)}" aria-label="Togli lo screenshot ${i + 1}">✕</button></figure>`).join('')}</div>` : ''}
    ${c.text ? `<h2 class="sub">Contenuto letto dall’AI</h2><div class="notes clip-text">${renderMd(c.text)}</div>${c.doubt ? `<p class="hint warn-hint">Da verificare: ${esc(c.doubt)}</p>` : ''}` : ''}
    <div class="fonti">
      <h3>Dove compare</h3>
      ${places.length ? `<ul class="fonti-list">${places.map(p => `<li>${esc(p.k)}: ${p.cn ? `<button type="button" class="link-btn" data-cnopen="${esc(p.cn)}">${esc(p.name)}</button>` : `<a href="${p.href}">${esc(p.name)}</a>`}</li>`).join('')}</ul>`
        : `<p class="hint">${tagsOf(c).length ? 'Per ora in nessuna pagina: comparirà nelle note cliniche, sezioni, notebook e cartelle che avranno lo stesso nome di uno dei suoi tag (o la stessa specialità).' : 'Aggiungi un tag: comparirà nelle note cliniche, sezioni, notebook e cartelle con quel nome.'}</p>`}
      ${tagsOf(c).length ? `<div class="tags">${tagsOf(c).map(t => `<a class="tag" href="#/tag/${encodeURIComponent(t)}">#${esc(t)}</a>`).join('')}</div>` : ''}
    </div>
    <div class="row-actions"><button class="btn ghost danger" type="button" data-act="clip-del">Elimina dalla Raccolta</button></div>
  </div>`);
  // tag e nota si salvano mentre scrivi
  let t = 0;
  const saveSoon = () => {
    clearTimeout(t);
    t = setTimeout(async () => {
      t = 0;
      c.tags = parseTags($('#clipTags')?.value || '');
      c.note = ($('#clipNote')?.value || '').trim();
      await saveLink(c);
      const el = $('#clipSaved'); if (el) el.textContent = 'Salvato';
    }, 700);
  };
  addCleanup(() => {
    if (!t) return;
    clearTimeout(t);
    t = 0;
    const tg = $('#clipTags'), nt = $('#clipNote');
    if (tg) c.tags = parseTags(tg.value);
    if (nt) c.note = nt.value.trim();
    saveLink(c);
  });
  $('#clipTags').addEventListener('input', saveSoon);
  $('#clipNote').addEventListener('input', saveSoon);
  // i tag nuovi aggiornano “Dove compare” quando esci dal campo
  $('#clipTags').addEventListener('change', async () => { clearTimeout(t); t = 0; c.tags = parseTags($('#clipTags').value); await saveLink(c); route(); });
  on('[data-cliphint]', 'click', async e => {
    clearTimeout(t); t = 0;
    c.tags = [...new Set([...parseTags($('#clipTags').value), normTag(e.currentTarget.dataset.cliphint)])];
    c.note = $('#clipNote').value.trim();
    await saveLink(c);
    route();
  });
  // il post di Instagram dice quanto è alto: il riquadro si adatta
  const onMsg = e => {
    if (!/instagram\.com$/.test(new URL(e.origin || 'http://x').hostname)) return;
    let d = e.data;
    try { if (typeof d === 'string') d = JSON.parse(d); } catch { return; }
    const h = d && d.type === 'MEASURE' && d.details && +d.details.height;
    const fr = $('.clip-embed iframe');
    if (h && fr) fr.style.height = `${Math.min(Math.max(h, 300), 2400)}px`;
  };
  window.addEventListener('message', onMsg);
  addCleanup(() => window.removeEventListener('message', onMsg));
  on('[data-act="clip-addimg"]', 'click', async () => { const files = await chooseImageFiles(); if (files.length && await addClipImages(c, files)) { toast('Screenshot aggiunto'); route(); } });
  const onPaste = async e => {
    if (isTyping()) return;
    const files = [...(e.clipboardData?.files || [])].filter(f => /^image\//.test(f.type));
    if (!files.length) return;
    e.preventDefault();
    if (await addClipImages(c, files)) { toast('Screenshot aggiunto'); route(); }
  };
  document.addEventListener('paste', onPaste);
  addCleanup(() => document.removeEventListener('paste', onPaste));
  on('[data-clipzoom]', 'click', e => openLightbox(e.currentTarget.dataset.clipzoom));
  on('[data-clipdel]', 'click', async e => {
    const iid = e.currentTarget.dataset.clipdel;
    const ok = await modal({ title: 'Togliere lo screenshot?', text: 'Se l’hai messo anche in una sezione o in una nota clinica, lì resta.', confirm: 'Togli', danger: true });
    if (!ok) return;
    c.images = clipImgs(c).filter(x => x.id !== iid);
    await saveLink(c);
    await removeOrphanImages([iid]);
    route();
  });
  on('[data-act="clip-star"]', 'click', async () => { c.star = !c.star; await saveLink(c); route(); });
  on('[data-act="clip-rename"]', 'click', async () => {
    const name = await modal({ title: 'Rinomina', input: true, value: c.title, confirm: 'Rinomina' });
    if (!name) return;
    c.title = name.slice(0, 160);
    await saveLink(c);
    route();
  });
  on('[data-cnopen]', 'click', e => showClinicNote(e.currentTarget.dataset.cnopen));
  on('[data-act="clip-ai"]', 'click', async () => { if (await clipAiRead(c)) route(); });
  on('[data-act="clip-tosec"]', 'click', async () => {
    const sec = await pickSectionSheet('In quale sezione lo metto?');
    if (!sec) return;
    const imgs = clipImgs(c).map((x, i) => `![${c.title}${clipImgs(c).length > 1 ? ` ${i + 1}` : ''}](img:${x.id})`).join('\n\n');
    const link = c.url ? `[${SOCIAL_NAMES[c.site] === 'Sito' ? 'Link' : `Su ${SOCIAL_NAMES[c.site]}`}](${c.url})` : '';
    const block = [`### ${c.title}`, c.note ? `*${c.note.replace(/\n+/g, ' ')}*` : '', imgs, c.text || '', link].filter(Boolean).join('\n\n');
    sec.md = String(sec.md || '').trim() ? `${sec.md.trimEnd()}\n\n${block}\n` : `${block}\n`;
    await saveSection(sec);
    toast(`Messo in “${sec.title}”`, '', { label: 'Apri', fn: () => go(`#/sec/${sec.id}/read`) });
  });
  on('[data-act="clip-tocn"]', 'click', async () => {
    const notes = clinicalNotes().slice().sort((x, y) => x.title.localeCompare(y.title, 'it'));
    if (!notes.length) { toast('Non hai ancora note cliniche: i tag lo collegheranno da solo quando le creerai'); return; }
    const pick = await actionSheet('Aggiungi a quale nota clinica?', notes.slice(0, 300).map(n => ({ key: n.id, label: n.specialty ? `${n.title} · ${n.specialty}` : n.title })));
    const n = notes.find(x => x.id === pick);
    if (!n) return;
    // il tag con il nome della nota: così compare lì, e gli screenshot vanno tra le sue immagini
    c.tags = [...new Set([...tagsOf(c), normTag(n.title)])];
    await saveLink(c);
    if (clipImgs(c).length) {
      const have = new Set((n.images || []).map(x => x.id));
      n.images = [...(n.images || []), ...clipImgs(c).filter(x => !have.has(x.id)).map(x => ({ id: x.id, cap: c.title, src: c.url || '' }))];
      await saveLink(n);
    }
    toast(`Collegato a “${n.title}”`, '', { label: 'Apri', fn: () => showClinicNote(n.id) });
    route();
  });
  on('[data-act="clip-del"]', 'click', async () => {
    const ok = await modal({ title: 'Eliminare dalla Raccolta?', text: 'Spariscono il link, la nota e gli screenshot (tranne quelli che hai messo in una sezione o in una nota clinica).', confirm: 'Elimina', danger: true });
    if (!ok) return;
    const ids = clipImgs(c).map(x => x.id);
    await removeRecords([{ store: 'links', rec: c }]);
    await removeOrphanImages(ids);
    toast('Eliminato');
    go('#/raccolta');
  });
}
/* ---------- l’AI legge gli screenshot: titolo, tag e il contenuto come testo ---------- */
const CLIP_AI_SYS = `Sei un medico che aiuta una studentessa di medicina a schedare materiale di studio salvato dai social (schemi, infografiche, slide, tabelle).
Guarda le IMMAGINI e rispondi SOLO con JSON valido, in italiano, senza altro testo:
{"titolo": "titolo breve e specifico dell’argomento, al massimo 80 caratteri", "testo": "il contenuto trascritto fedelmente in Markdown: titoli, elenchi puntati e tabelle come nello schema; non aggiungere informazioni che non ci sono", "tag": ["da 2 a 5 tag brevi in minuscolo: la materia (per esempio nefrologia), poi la malattia o il tema principale"], "dubbi": "le parti illeggibili e le affermazioni che sembrano sbagliate, imprecise o superate, in una o due frasi; stringa vuota se non ce ne sono"}`;
async function clipAiRead(c) {
  if (!AI.ready()) { toast('Serve la chiave di Gemini o di Claude in Impostazioni'); return false; }
  const ims = clipImgs(c).map(x => imageById(x.id)).filter(x => x && x.blob).slice(0, 8);
  if (!ims.length) { toast('Gli screenshot non sono ancora su questo dispositivo: aspetta la sincronizzazione', 'err'); return false; }
  const wait = toast('L’AI sta leggendo lo schema…');
  let j;
  try {
    const images = [];
    for (const im of ims) images.push({ mime: im.blob.type || im.mime || 'image/webp', data: await blobToB64(im.blob) });
    const r = await AI.generate({ system: CLIP_AI_SYS, text: `Titolo attuale: ${c.title}${c.note ? `\nNota: ${c.note}` : ''}`, images, maxTokens: 6000 });
    const m = String(r.text || '').match(/\{[\s\S]*\}/);
    j = JSON.parse(m ? m[0] : '{}');
  } catch (err) { toast(err.message || 'La lettura non è riuscita: riprova', 'err'); return false; }
  finally { if (wait && wait.remove) wait.remove(); }
  return new Promise(resolve => {
    const sh = openSheet(`
      <h2>Proposta dell’AI</h2>
      <p class="hint">Controlla e correggi: viene salvata solo quando tocchi Salva.</p>
      ${j.dubbi ? `<p class="hint warn-hint">Da verificare: ${esc(String(j.dubbi))}</p>` : ''}
      <label class="field"><span>Titolo</span><input class="input" id="caT" value="${esc(String(j.titolo || c.title || ''))}"></label>
      <label class="field"><span>Tag</span><input class="input" id="caTags" value="${esc([...new Set([...tagsOf(c), ...(j.tag || []).map(normTag)])].filter(Boolean).join(', '))}"></label>
      <label class="field"><span>Contenuto</span><textarea class="input" id="caX" rows="12">${esc(String(j.testo || ''))}</textarea></label>
      <div class="modal-actions"><button class="btn ghost" type="button" data-ca="no">Annulla</button><button class="btn primary" type="button" data-ca="ok">Salva</button></div>`, { label: 'Proposta dell’AI', onClose: v => resolve(!!v) });
    $('[data-ca="no"]', sh.el).onclick = () => sh.close(false);
    $('[data-ca="ok"]', sh.el).onclick = async () => {
      c.title = $('#caT', sh.el).value.trim().slice(0, 160) || c.title;
      c.tags = parseTags($('#caTags', sh.el).value);
      c.text = $('#caX', sh.el).value.trim();
      c.doubt = String(j.dubbi || '').trim();
      await saveLink(c);
      toast('Salvato');
      sh.close(true);
    };
  });
}
// riquadro “Dalla Raccolta” per le pagine che hanno elementi con i tag giusti
function clipStrip(list, more) {
  if (!list.length) return '';
  return `<div class="clip-strip">${list.slice(0, 8).map(c => {
    const im = clipImgs(c)[0];
    return `<a class="clip-mini" href="#/raccolta/${c.id}" title="${esc(c.title)}">${im ? `<img class="nb-img" data-img="${esc(im.id)}" alt="">` : `<span class="clip-ph clip-${c.site || 'web'}">${esc(SOCIAL_NAMES[c.site] || 'Link')}</span>`}<span>${esc(c.title)}</span></a>`;
  }).join('')}${list.length > 8 && more ? `<a class="clip-mini clip-more" href="${more}">Tutti e ${list.length}</a>` : ''}</div>`;
}
