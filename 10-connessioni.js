'use strict';
(self.NB_FILE_VER = self.NB_FILE_VER || {})['10-connessioni.js'] = '5.43';
/* StudyHub Notebook — 10-connessioni.js
   Strutture neuroanatomiche: Afferenze (IN) ed Efferenze (OUT).
   Ogni scheda struttura è un record { kind: 'conn' } in state.links (sincronizzato
   su Drive e nei backup), collegabile a una o più sezioni (secIds).
   Ogni allenamento salva SRS, punti deboli/inversioni IN↔OUT e registra il risultato
   nella cronologia studio (StudyLog) delle sezioni collegate, così compare sia
   nella sezione che nel Ripasso. */

const CONN_PACK = 'nb-conn-pack';
const CONN_MODES = {
  sort: 'Smistamento IN/OUT',
  recall: 'Richiamo a memoria',
  pairs: 'Chi proietta a chi?'
};
const CONN_SIGNS = {
  '+': { label: '+ Eccitatoria', short: '+', cls: 'pos' },
  '-': { label: '− Inibitoria', short: '−', cls: 'neg' },
  '±': { label: '± Modulatrice', short: '±', cls: 'mod' }
};
const connState = { q: '', grp: '', nb: '', onlyWeak: false };

const connsAll = () => state.links.filter(l => l.kind === 'conn');
const connById = id => state.links.find(l => l.kind === 'conn' && l.id === id) || null;
const connsOfSection = secId => secId ? connsAll().filter(c => Array.isArray(c.secIds) && c.secIds.includes(secId)) : [];
const connDue = c => !c.srs || !c.srs.due || c.srs.due <= todayStr();

function connNormSign(s) {
  const t = String(s || '').trim();
  if (!t) return '';
  if (t === '+' || /eccit/i.test(t) || t === 'pos') return '+';
  if (t === '-' || t === '−' || t === '–' || /inib/i.test(t) || t === 'neg') return '-';
  if (t === '±' || /\+\/-|-\/\+|modul|misto|mista|entramb/i.test(t)) return '±';
  return '';
}

function connNormItem(it, fallbackId = '') {
  if (!it) return null;
  const target = String(typeof it === 'string' ? it : (it.target || it.name || it.to || it.from || '')).trim();
  if (!target) return null;
  return {
    id: String((typeof it === 'object' && it.id) || fallbackId || uid()),
    target,
    tract: String((typeof it === 'object' && (it.tract || it.via || it.fascio)) || '').trim(),
    sign: connNormSign(typeof it === 'object' ? it.sign : ''),
    nt: String((typeof it === 'object' && (it.nt || it.neurotrasmettitore)) || '').trim(),
    fn: String((typeof it === 'object' && (it.fn || it.funzione || it.note)) || '').trim()
  };
}

function connNormList(arr, prefix) {
  if (!Array.isArray(arr)) return [];
  const out = [];
  arr.forEach((it, idx) => {
    const n = connNormItem(it, `${prefix}_${idx + 1}`);
    if (n) out.push(n);
  });
  return out;
}

function connNormRec(raw, prev = null) {
  const now = Date.now();
  const alt = Array.isArray(raw.alt)
    ? raw.alt.map(x => String(x || '').trim()).filter(Boolean)
    : String(raw.alt || '').split(/[,;]/).map(x => x.trim()).filter(Boolean);
  const secIds = [...new Set([
    ...(Array.isArray(prev?.secIds) ? prev.secIds : []),
    ...(Array.isArray(raw.secIds) ? raw.secIds : [])
  ].filter(Boolean))];
  return {
    id: prev ? prev.id : uid(),
    kind: 'conn',
    packId: String(raw.packId || raw.id || prev?.packId || ''),
    name: String(raw.name || '').trim(),
    alt,
    group: String(raw.group || '').trim(),
    notebookId: raw.notebookId !== undefined ? String(raw.notebookId || '') : (prev?.notebookId || ''),
    secIds,
    notes: String(raw.notes || '').trim(),
    in: connNormList(raw.in, 'in'),
    out: connNormList(raw.out, 'out'),
    srs: prev?.srs ? { ...prev.srs } : (raw.srs || null),
    hist: Array.isArray(prev?.hist) ? prev.hist.slice() : (Array.isArray(raw.hist) ? raw.hist.slice() : []),
    weak: prev?.weak ? JSON.parse(JSON.stringify(prev.weak)) : (raw.weak && typeof raw.weak === 'object' ? JSON.parse(JSON.stringify(raw.weak)) : {}),
    order: raw.order ?? prev?.order ?? connsAll().length,
    created: prev?.created || now,
    updated: now
  };
}

function connScope() {
  return connsAll().filter(c => !connState.nb || c.notebookId === connState.nb);
}

function connStatus(c) {
  if (!c.srs || !c.srs.reps) return { cls: 'new', t: 'Nuova' };
  const d = dayDiff(todayStr(), c.srs.due);
  if (d <= 0) return { cls: 'due', t: 'Da ripassare' };
  return { cls: 'ok', t: d === 1 ? 'Domani' : `Tra ${d} giorni` };
}

function connWeakEntry(c, dir, itemId) {
  const w = c?.weak?.[`${dir}:${itemId}`];
  if (!w) return { err: 0, inv: 0 };
  if (typeof w === 'number') return { err: w, inv: 0 };
  return { err: +w.err || 0, inv: +w.inv || 0 };
}

function connStats(c) {
  const ins = Array.isArray(c?.in) ? c.in : [];
  const outs = Array.isArray(c?.out) ? c.out : [];
  const hist = Array.isArray(c?.hist) ? c.hist : [];
  const last = hist.length ? hist[hist.length - 1] : null;
  const pct = last ? Math.round((+last.s || 0) * 100) : null;
  const weakItems = [];
  const pushFrom = (dir, list) => {
    list.forEach(item => {
      const st = connWeakEntry(c, dir, item.id);
      if (st.err > 0 || st.inv > 0) {
        weakItems.push({ dir, item, err: st.err, inv: st.inv, weight: st.inv * 3 + st.err });
      }
    });
  };
  pushFrom('in', ins);
  pushFrom('out', outs);
  weakItems.sort((a, b) => b.weight - a.weight);
  const invItems = weakItems.filter(x => x.inv > 0);
  return {
    last, pct,
    inTot: ins.length, outTot: outs.length,
    weakItems, invItems,
    weakN: weakItems.length,
    invN: invItems.length,
    due: connDue(c),
    status: connStatus(c)
  };
}

function connQueue(list) {
  const due = list.filter(c => c.srs && c.srs.reps && connDue(c))
    .sort((a, b) => (a.srs.due || '').localeCompare(b.srs.due || ''));
  const fresh = list.filter(c => !c.srs || !c.srs.reps)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  return [...due, ...fresh];
}

function connSignPill(sign) {
  const s = CONN_SIGNS[sign];
  if (!s) return '';
  return `<span class="conn-sign ${s.cls}" title="${esc(s.label)}">${esc(s.short)}</span>`;
}

function connSecsOf(c) {
  return (c.secIds || []).map(id => secById(id)).filter(s => s && !s.archived);
}

/* ---------- Integrazione con Sezioni, Ripasso e Cronologia ---------- */

function connSecRowBadge(sec) {
  if (!sec) return '';
  const list = connsOfSection(sec.id);
  if (!list.length) return '';
  if (list.length === 1) {
    const st = connStats(list[0]);
    if (!st.last) return `⇄ A/E: da fare (${st.inTot} IN · ${st.outTot} OUT)`;
    const parts = [`⇄ A/E ${st.pct}%`];
    if (st.last.inTot || st.last.outTot) parts.push(`IN ${st.last.inOk}/${st.last.inTot} · OUT ${st.last.outOk}/${st.last.outTot}`);
    if (st.invN) parts.push(`${st.invN} inv.`);
    return parts.join(' · ');
  }
  const withHist = list.map(connStats).filter(st => st.last);
  const invTot = list.reduce((a, c) => a + connStats(c).invN, 0);
  if (!withHist.length) return `⇄ ${list.length} schede A/E da fare`;
  const avg = Math.round(withHist.reduce((a, st) => a + st.pct, 0) / withHist.length);
  return `⇄ ${list.length} A/E · media ${avg}%${invTot ? ` · ${invTot} inv.` : ''}`;
}

function connSecBannerHtml(sec) {
  if (!sec || sec.archived) return '';
  const list = connsOfSection(sec.id);
  if (!list.length) return '';
  return `<section class="conn-sec-box" aria-label="Risultati Afferenze ed Efferenze collegate">
    <div class="conn-sec-head">
      <span class="conn-sec-k">⇄ Afferenze &amp; Efferenze collegate (${list.length})</span>
      <button type="button" class="link-btn" data-act="sec-conn">Gestisci</button>
    </div>
    <ul class="conn-sec-list">
      ${list.map(c => {
        const st = connStats(c);
        const lastMode = st.last ? (CONN_MODES[st.last.mode] || st.last.mode || '') : '';
        const resTxt = st.last
          ? `${st.pct}%${(st.last.inTot || st.last.outTot) ? ` · IN ${st.last.inOk}/${st.last.inTot} · OUT ${st.last.outOk}/${st.last.outTot}` : ''}${lastMode ? ` (${lastMode}, ${StudyLog.fmtDate(st.last.d)})` : ''}`
          : `Mai allenata · ${st.inTot} IN · ${st.outTot} OUT`;
        const invPreview = st.invItems.slice(0, 3).map(x => x.item.target).join(', ');
        const weakOnly = st.weakItems.filter(x => !x.inv).slice(0, 2).map(x => x.item.target).join(', ');
        const tone = st.pct === null ? 'new' : st.pct >= 80 && !st.invN ? 'ok' : st.pct >= 55 ? 'mid' : 'ko';
        return `<li class="conn-sec-item t-${tone}">
          <div class="conn-sec-main">
            <div class="conn-sec-top">
              <a class="conn-sec-name" href="#/conn/s/${c.id}">${esc(c.name)}</a>
              <span class="pill via-st ${st.status.cls}">${esc(st.status.t)}</span>
            </div>
            <span class="conn-sec-res">${esc(resTxt)}</span>
            ${invPreview ? `<span class="conn-sec-warn">⇄ Invertite IN↔OUT: ${esc(invPreview)}</span>` : ''}
            ${!invPreview && weakOnly ? `<span class="conn-sec-weak">⚠ Da riprendere: ${esc(weakOnly)}</span>` : ''}
          </div>
          <div class="inline conn-sec-acts">
            <a class="btn sm primary" href="#/conn/sort/${c.id}">Smista</a>
            <a class="btn sm ghost" href="#/conn/recall/${c.id}">Richiamo</a>
            ${st.invN ? `<a class="btn sm ghost" href="#/conn/pairs/${c.id}">Coppie</a>` : ''}
          </div>
        </li>`;
      }).join('')}
    </ul>
  </section>`;
}

function connGradeHintHtml(sec) {
  if (!sec) return '';
  const list = connsOfSection(sec.id);
  if (!list.length) return '';
  const rows = list.map(c => {
    const st = connStats(c);
    const invNames = st.invItems.slice(0, 2).map(x => x.item.target).join(', ');
    const scoreBit = st.last
      ? `<b>${st.pct}%</b> (IN ${st.last.inOk}/${st.last.inTot} · OUT ${st.last.outOk}/${st.last.outTot} · ${esc(StudyLog.fmtDate(st.last.d))})`
      : '<em>non ancora provata</em>';
    return `<div class="conn-gh-row">
      <span><b>${esc(c.name)}</b>: ${scoreBit}${invNames ? ` · <span class="conn-gh-inv">⇄ invertite: ${esc(invNames)}</span>` : (st.weakN ? ` · <span class="conn-gh-weak">⚠ ${st.weakN} deboli</span>` : '')}</span>
      <span class="inline"><a class="link-btn" href="#/conn/sort/${c.id}">Smista</a> · <a class="link-btn" href="#/conn/recall/${c.id}">Richiamo</a></span>
    </div>`;
  }).join('');
  return `<div class="conn-grade-hint" role="note">
    <div class="conn-gh-k">⇄ Risultati Afferenze &amp; Efferenze di questa sezione</div>
    ${rows}
  </div>`;
}

function connDueForReview(pool, ex = null) {
  const poolIds = new Set((pool || []).map(s => s.id));
  return connQueue(connsAll().filter(c => {
    if (!connDue(c)) return false;
    if (!ex) return true;
    const secs = Array.isArray(c.secIds) ? c.secIds : [];
    if (secs.some(sid => poolIds.has(sid))) return true;
    return typeof inExam === 'function' ? inExam(c, ex) : false;
  }));
}

function connReviewRowHtml(c) {
  const st = connStats(c);
  const secs = connSecsOf(c);
  const nbName = nbById(c.notebookId)?.name || '';
  const bits = [
    nbName,
    c.group,
    secs.length ? `sezione: ${secs.map(s => s.title).join(', ')}` : '',
    st.last ? `ultima volta ${st.pct}% (IN ${st.last.inOk}/${st.last.inTot} · OUT ${st.last.outOk}/${st.last.outTot})` : `${st.inTot} IN · ${st.outTot} OUT`,
    st.invN ? `${st.invN} invertite IN↔OUT` : (st.weakN ? `${st.weakN} deboli` : '')
  ].filter(Boolean);
  return `<li class="via-row conn-rev-row">
    <div class="via-main">
      <a class="via-t" href="#/conn/s/${c.id}">⇄ ${esc(c.name)}</a>
      <span class="row-sub">${esc(bits.join(' · '))}</span>
    </div>
    <span class="pill via-st ${st.status.cls}">${esc(st.status.t)}</span>
    <div class="inline">
      <a class="btn sm primary" href="#/conn/sort/${c.id}">Smista</a>
      <a class="btn sm ghost" href="#/conn/recall/${c.id}">Richiamo</a>
    </div>
  </li>`;
}

/* ---------- Salvataggio esito SRS + sincronizzazione StudyLog ---------- */

async function connRecordResult(c, { mode = 'sort', score = 0, inOk = 0, inTot = 0, outOk = 0, outTot = 0, invCount = 0, itemOutcomes = [] } = {}) {
  const today = todayStr();
  const s = c.srs = { ivl: 0, ease: 2.5, reps: 0, lapses: 0, ...(c.srs || {}) };
  if (score < 0.5) {
    s.lapses++;
    s.ease = Math.max(1.3, s.ease - 0.2);
    s.ivl = 1;
    s.reps = Math.max(1, s.reps);
  } else if (score < 0.75) {
    s.ease = Math.max(1.3, s.ease - 0.15);
    s.ivl = Math.max(1, Math.round((s.ivl || 1) * 1.2));
    s.reps++;
  } else if (score < 0.92) {
    s.ivl = s.reps === 0 ? 1 : s.reps === 1 ? 3 : Math.round(s.ivl * s.ease);
    s.reps++;
  } else {
    s.ivl = s.reps === 0 ? 3 : s.reps === 1 ? 5 : Math.round(s.ivl * s.ease * 1.3);
    s.ease += 0.1;
    s.reps++;
  }
  s.ivl = Math.min(Math.max(1, s.ivl), 180);
  s.due = addDays(today, s.ivl);
  s.last = today;

  c.hist = [...(c.hist || []), {
    d: today,
    mode,
    s: Math.round(score * 100) / 100,
    inOk, inTot, outOk, outTot,
    inv: invCount
  }].slice(-40);

  c.weak = c.weak && typeof c.weak === 'object' ? { ...c.weak } : {};
  itemOutcomes.forEach(o => {
    if (!o || !o.dir || !o.id) return;
    const key = `${o.dir}:${o.id}`;
    const prev = connWeakEntry(c, o.dir, o.id);
    if (o.status === 'ok') {
      const nErr = Math.max(0, prev.err - 1);
      const nInv = Math.max(0, prev.inv - 1);
      if (nErr === 0 && nInv === 0) delete c.weak[key];
      else c.weak[key] = { err: nErr, inv: nInv };
    } else if (o.status === 'inv') {
      c.weak[key] = { err: prev.err + 1, inv: prev.inv + 2 };
    } else {
      c.weak[key] = { err: prev.err + 2, inv: prev.inv };
    }
  });

  await saveLink(c);

  // Registra il risultato nella cronologia di studio di ogni sezione collegata
  const pct = Math.round(score * 100);
  for (const sid of (c.secIds || [])) {
    const sec = secById(sid);
    if (!sec || sec.archived) continue;
    StudyLog.add(sec, {
      kind: 'conn',
      connId: c.id,
      name: c.name,
      mode,
      score: pct,
      inOk, inTot, outOk, outTot,
      inv: invCount
    });
    await saveSection(sec);
  }
}

/* ---------- Router principale: #/conn/... ---------- */

function viewConn(p1, p2) {
  if (p1 === 's' && p2) return viewConnCard(p2);
  if (p1 === 'sort') return viewConnSort(p2 || '');
  if (p1 === 'recall') return viewConnRecall(p2 || '');
  if (p1 === 'pairs') return viewConnPairs(p2 || '');
  return viewConnList();
}

/* ---------- Elenco strutture ---------- */

function viewConnList() {
  const all = connScope();
  const nbs = [...new Set(connsAll().map(c => c.notebookId).filter(Boolean))].map(id => nbById(id)).filter(Boolean);
  const groups = [...new Set(all.map(c => c.group).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'it'));
  const nDue = all.filter(connDue).length;
  const nWeak = all.filter(c => connStats(c).weakN > 0).length;
  const nInv = all.reduce((a, c) => a + connStats(c).invN, 0);

  setView(`
    <header class="page-head">
      <div>
        <p class="hint via-crumb"><a href="#/quiz">Allenamento</a> · Strutture neuroanatomiche</p>
        <h1>Afferenze &amp; Efferenze</h1>
        <p class="lede">${all.length
          ? `${all.length} ${all.length === 1 ? 'struttura' : 'strutture'} · ${nDue ? `${nDue} da ripassare oggi` : 'tutto in pari oggi'}${nInv ? ` · ${nInv} inversioni IN↔OUT da fissare` : ''}`
          : 'Allena la direzionalità (IN → Struttura → OUT) con smistamento, richiamo a memoria e coppie inverse, collegati ai ripassi delle tue sezioni.'}</p>
      </div>
      <div class="actions">
        ${all.length ? `<a class="btn primary" href="#/conn/sort">${nDue ? `⇄ Smista IN/OUT (${nDue})` : '⇄ Smista IN/OUT'}</a>` : ''}
        ${all.length ? `<a class="btn" href="#/conn/recall">Richiamo a memoria</a>` : ''}
        ${all.length ? `<a class="btn ghost" href="#/conn/pairs">Coppie inverse</a>` : ''}
        <button class="btn ${all.length ? 'ghost' : 'primary'}" type="button" data-act="conn-new">＋ Nuova struttura</button>
        ${AI.ready() ? '<button class="btn ghost" type="button" data-act="conn-ai">✨ Estrai da sezione (AI)</button>' : ''}
        <button class="btn ghost" type="button" data-act="conn-imp">Importa JSON</button>
        ${all.length ? '<button class="btn ghost" type="button" data-act="conn-exp">Esporta</button>' : ''}
      </div>
    </header>
    ${all.length ? `
    <div class="via-filters">
      <input type="search" class="input search" id="connQ" placeholder="Cerca struttura, fascio, afferenza o efferenza…" aria-label="Cerca struttura" value="${esc(connState.q)}">
      ${nbs.length > 1 ? `<select class="input" id="connNb" aria-label="Materia"><option value="">Tutte le materie</option>${nbs.map(n => `<option value="${n.id}" ${connState.nb === n.id ? 'selected' : ''}>${esc(n.name)}</option>`).join('')}</select>` : ''}
    </div>
    <div class="tag-cloud">
      <button type="button" class="tag ${!connState.grp && !connState.onlyWeak ? 'on' : ''}" data-cg="">Tutte (${all.length})</button>
      ${nWeak ? `<button type="button" class="tag soft ${connState.onlyWeak ? 'on' : ''}" data-cw="1">⚠ Con punti deboli (${nWeak})</button>` : ''}
      ${groups.map(g => `<button type="button" class="tag ${connState.grp === g ? 'on' : ''}" data-cg="${esc(g)}">${esc(g)}</button>`).join('')}
    </div>
    <ul class="list via-list" id="connList"></ul>` : `
    <div class="empty">
      <p>Non hai ancora schede di afferenze ed efferenze. Puoi crearne una a mano, estrarle automaticamente con l’AI da una tua sezione di neuroanatomia, importare un file <b>.json</b> oppure provare subito con 3 strutture di esempio dei nuclei della base.</p>
      <div class="inline" style="justify-content:center;margin-top:10px">
        <button type="button" class="btn primary" data-act="conn-new">＋ Crea la prima struttura</button>
        ${AI.ready() ? '<button type="button" class="btn" data-act="conn-ai">✨ Estrai da una sezione (AI)</button>' : ''}
        <button type="button" class="btn ghost" data-act="conn-demo">Carica 3 esempi (Nuclei della base)</button>
      </div>
    </div>`}
  `);

  on('[data-act="conn-new"]', 'click', () => connEditSheet(null, { notebookId: connState.nb }));
  on('[data-act="conn-ai"]', 'click', () => connAiExtractSheet({ notebookId: connState.nb }));
  on('[data-act="conn-imp"]', 'click', () => connImport());
  on('[data-act="conn-exp"]', 'click', () => connExport(all));
  on('[data-act="conn-demo"]', 'click', () => connLoadDemo());

  if (!all.length) return;
  const draw = () => {
    const f = foldAccents(connState.q);
    const list = all.filter(c => {
      if (connState.grp && c.group !== connState.grp) return false;
      if (connState.onlyWeak && connStats(c).weakN === 0) return false;
      if (!f) return true;
      const hay = foldAccents([
        c.name, ...(c.alt || []), c.group, c.notes,
        ...(c.in || []).map(x => `${x.target} ${x.tract} ${x.nt} ${x.fn}`),
        ...(c.out || []).map(x => `${x.target} ${x.tract} ${x.nt} ${x.fn}`)
      ].join(' '));
      return hay.includes(f);
    }).sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.name.localeCompare(b.name, 'it'));

    $('#connList').innerHTML = list.map(c => {
      const st = connStats(c);
      const secs = connSecsOf(c);
      const meta = [
        c.group || nbById(c.notebookId)?.name || '',
        `${st.inTot} IN · ${st.outTot} OUT`,
        st.last ? `ultima volta ${st.pct}%` : '',
        st.invN ? `⇄ ${st.invN} inv.` : (st.weakN ? `⚠ ${st.weakN} deboli` : ''),
        secs.length ? `📎 ${secs.map(s => s.title).slice(0, 2).join(', ')}` : ''
      ].filter(Boolean).join(' · ');
      return `<li class="via-row">
        <div class="via-main">
          <a class="via-t" href="#/conn/s/${c.id}">${esc(c.name)}</a>
          <span class="row-sub">${esc(meta)}</span>
        </div>
        <span class="pill via-st ${st.status.cls}">${esc(st.status.t)}</span>
        <div class="inline">
          <a class="btn sm ghost" href="#/conn/s/${c.id}">Scheda</a>
          <a class="btn sm primary" href="#/conn/sort/${c.id}">Smista</a>
          <a class="btn sm ghost" href="#/conn/recall/${c.id}">Richiamo</a>
        </div>
      </li>`;
    }).join('') || '<li class="hint">Nessuna struttura corrisponde ai filtri.</li>';
  };
  draw();
  $('#connQ')?.addEventListener('input', e => { connState.q = e.target.value; draw(); });
  $('#connNb')?.addEventListener('change', e => { connState.nb = e.target.value; route(); });
  $$('[data-cg]').forEach(b => b.addEventListener('click', () => { connState.grp = b.dataset.cg; connState.onlyWeak = false; route(); }));
  $$('[data-cw]').forEach(b => b.addEventListener('click', () => { connState.onlyWeak = !connState.onlyWeak; route(); }));
}

/* ---------- Scheda visiva a 3 colonne: IN → [Struttura] → OUT ---------- */

function connItemCardHtml(c, dir, it) {
  const w = connWeakEntry(c, dir, it.id);
  const wBadge = w.inv > 0
    ? `<span class="conn-badge inv" title="Hai invertito questa connessione ${w.inv} volte">⇄ Invertita</span>`
    : (w.err > 0 ? `<span class="conn-badge weak" title="Sbagliata o dimenticata di recente">⚠ Debole</span>` : '');
  return `<li class="conn-edge ${w.inv > 0 ? 'is-inv' : (w.err > 0 ? 'is-weak' : '')}">
    <div class="conn-edge-top">
      <span class="conn-edge-target">${dir === 'in' ? '→ ' : ''}${esc(it.target)}${dir === 'out' ? ' →' : ''}</span>
      <span class="conn-edge-pills">${connSignPill(it.sign)}${it.nt ? `<span class="conn-nt">${esc(it.nt)}</span>` : ''}${wBadge}</span>
    </div>
    ${it.tract ? `<div class="conn-tract">${esc(it.tract)}</div>` : ''}
    ${it.fn ? `<div class="conn-fn">${esc(it.fn)}</div>` : ''}
  </li>`;
}

function viewConnCard(id) {
  const c = connById(id);
  if (!c) {
    setView('<div class="empty"><p>Scheda struttura non trovata.</p><a class="btn primary" href="#/conn">Afferenze &amp; Efferenze</a></div>');
    return;
  }
  const st = connStats(c);
  const secs = connSecsOf(c);
  const hist = (c.hist || []).slice().reverse().slice(0, 10);

  setView(`
    <header class="page-head">
      <div>
        <p class="hint via-crumb"><a href="#/conn">Afferenze &amp; Efferenze</a>${c.group ? ` · ${esc(c.group)}` : ''}</p>
        <h1>${esc(c.name)}</h1>
        ${(c.alt || []).length ? `<p class="lede">Anche: ${esc(c.alt.join(', '))}</p>` : ''}
      </div>
      <div class="actions">
        <a class="btn primary" href="#/conn/sort/${c.id}">⇄ Smista IN/OUT</a>
        <a class="btn" href="#/conn/recall/${c.id}">Richiamo a memoria</a>
        <a class="btn ghost" href="#/conn/pairs/${c.id}">Coppie inverse</a>
        <button class="btn ghost" type="button" data-act="conn-cards" title="Crea flashcard direzionali atomiche nel mazzo della materia">🃏 Flashcard</button>
        <button class="btn ghost" type="button" data-act="conn-edit">✎ Modifica</button>
      </div>
    </header>

    <div class="conn-board">
      <section class="conn-col conn-col-in">
        <header class="conn-col-h">
          <h2>← Afferenze (IN)</h2>
          <span class="pill soft">${(c.in || []).length}</span>
        </header>
        ${(c.in || []).length ? `<ul class="conn-edges">${c.in.map(it => connItemCardHtml(c, 'in', it)).join('')}</ul>` : '<p class="hint">Nessuna afferenza inserita.</p>'}
      </section>

      <aside class="conn-hub" aria-label="Struttura centrale">
        <div class="conn-hub-arrow" aria-hidden="true">IN →</div>
        <div class="conn-hub-name">${esc(c.name)}</div>
        <div class="conn-hub-sub">${st.inTot} afferenze · ${st.outTot} efferenze</div>
        <span class="pill via-st ${st.status.cls}">${esc(st.status.t)}</span>
        ${st.last ? `<div class="conn-hub-last">Ultima volta: <b>${st.pct}%</b><br><small>IN ${st.last.inOk}/${st.last.inTot} · OUT ${st.last.outOk}/${st.last.outTot}</small></div>` : ''}
        <div class="conn-hub-arrow" aria-hidden="true">→ OUT</div>
      </aside>

      <section class="conn-col conn-col-out">
        <header class="conn-col-h">
          <h2>Efferenze (OUT) →</h2>
          <span class="pill soft">${(c.out || []).length}</span>
        </header>
        ${(c.out || []).length ? `<ul class="conn-edges">${c.out.map(it => connItemCardHtml(c, 'out', it)).join('')}</ul>` : '<p class="hint">Nessuna efferenza inserita.</p>'}
      </section>
    </div>

    ${c.notes ? `<section class="via-f conn-notes"><h2 class="via-lab">Sintesi funzionale / clinica</h2><p>${esc(c.notes)}</p></section>` : ''}

    <section class="via-f conn-linked-box">
      <div class="conn-sec-head">
        <h2 class="via-lab">Sezioni collegate ai ripassi</h2>
        <button type="button" class="link-btn" data-act="conn-edit">Collega sezioni</button>
      </div>
      ${secs.length
        ? `<ul class="list conn-sec-links">${secs.map(s => `<li><a class="row" href="#/sec/${s.id}/read"><span class="row-main"><span class="row-title">${esc(s.title)}</span><span class="row-sub">${esc(nbById(s.notebookId)?.name || '')} · ${esc(srsLabel(s))}</span></span>${statusPill(s)}</a></li>`).join('')}</ul>`
        : '<p class="hint">Nessuna sezione collegata: collegala da “Modifica” per vedere automaticamente i risultati di questa scheda nel Ripasso e nella sezione.</p>'}
    </section>

    ${hist.length ? `<section class="via-f">
      <h2 class="via-lab">Ultimi allenamenti</h2>
      <ul class="conn-hist">
        ${hist.map(h => `<li>
          <span class="conn-h-d">${esc(StudyLog.fmtDate(h.d))}</span>
          <span class="conn-h-m">${esc(CONN_MODES[h.mode] || h.mode || 'Allenamento')}</span>
          <b>${Math.round((+h.s || 0) * 100)}%</b>
          <span class="hint">${(h.inTot || h.outTot) ? `IN ${h.inOk}/${h.inTot} · OUT ${h.outOk}/${h.outTot}` : ''}${h.inv ? ` · ⇄ ${h.inv} inv.` : ''}</span>
        </li>`).join('')}
      </ul>
    </section>` : ''}

    <p class="hint conn-foot-meta">
      ${esc(st.status.t)}${(c.hist || []).length ? ` · allenata ${c.hist.length} ${c.hist.length === 1 ? 'volta' : 'volte'}` : ''}
      · <button type="button" class="btn sm ghost" data-act="conn-exp-one">Esporta JSON</button>
      · <button type="button" class="btn sm ghost danger" data-act="conn-del">Elimina</button>
    </p>
  `);

  on('[data-act="conn-edit"]', 'click', () => connEditSheet(c));
  on('[data-act="conn-cards"]', 'click', () => connExportCards(c));
  on('[data-act="conn-exp-one"]', 'click', () => connExport([c], `${foldAccents(c.name).replace(/[^a-z0-9]+/g, '-') || 'struttura'}.json`));
  on('[data-act="conn-del"]', 'click', async () => {
    if (!await modal({ title: 'Eliminare questa struttura?', text: `“${c.name}” e il suo storico spariranno (le sezioni collegate restano intatte).`, confirm: 'Elimina', danger: true })) return;
    await removeRecords([{ store: 'links', rec: c }]);
    toast('Scheda eliminata');
    go('#/conn');
  });
}

/* ---------- Modalità 1: Smistamento IN / OUT (con distrattori) ---------- */

let connSortSession = null;

function connBuildDistractors(c, maxN = 3) {
  const forbidden = new Set([
    foldAccents(c.name),
    ...(c.alt || []).map(foldAccents),
    ...(c.in || []).map(x => foldAccents(x.target)),
    ...(c.out || []).map(x => foldAccents(x.target))
  ]);
  const others = connsAll().filter(x => x.id !== c.id);
  const sameGrp = others.filter(x => c.group && x.group === c.group);
  const sameNb = others.filter(x => !sameGrp.includes(x) && c.notebookId && x.notebookId === c.notebookId);
  const rest = others.filter(x => !sameGrp.includes(x) && !sameNb.includes(x));
  const pool = [];
  const addCand = (name, fromStruct) => {
    const k = foldAccents(name);
    if (!k || forbidden.has(k) || pool.some(p => p.k === k)) return;
    pool.push({ k, target: name, fromStruct });
  };
  [sameGrp, sameNb, rest].forEach(tier => {
    tier.forEach(o => {
      addCand(o.name, o.name);
      (o.in || []).forEach(it => addCand(it.target, o.name));
      (o.out || []).forEach(it => addCand(it.target, o.name));
    });
  });
  // Mescola con leggera preferenza ai primi (stesso gruppo/materia)
  const top = pool.slice(0, Math.max(maxN * 3, 12));
  for (let i = top.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [top[i], top[j]] = [top[j], top[i]];
  }
  return top.slice(0, maxN).map((d, i) => ({
    id: `dist_${i}`,
    dir: 'none',
    target: d.target,
    tract: '',
    sign: '',
    nt: '',
    fn: `Distrattore (presente in “${d.fromStruct}”, non collegato direttamente qui)`
  }));
}

function connShuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function viewConnSort(id) {
  const scope = connScope();
  const key = id || '*';
  if (!connSortSession || connSortSession.key !== key) {
    const one = id ? (scope.find(c => c.id === id) || connById(id)) : null;
    let queue = one ? [one.id] : connQueue(scope.filter(connDue)).map(c => c.id);
    if (!queue.length && !one) queue = scope.map(c => c.id);
    connSortSession = { key, queue, i: 0, done: [], hideTract: true };
  }
  const S = connSortSession;
  if (!S.queue.length) {
    setView(`<header class="page-head"><div><h1>Smistamento IN/OUT</h1><p class="lede">Nessuna struttura disponibile.</p></div></header>
      <div class="empty"><p>Crea o importa almeno una struttura per iniziare.</p><a class="btn primary" href="#/conn">Afferenze &amp; Efferenze</a></div>`);
    connSortSession = null;
    return;
  }
  if (S.i >= S.queue.length) return viewConnTrainEnd(S, 'sort');

  const c = connById(S.queue[S.i]);
  if (!c || (!(c.in || []).length && !(c.out || []).length)) {
    S.i++;
    return viewConnSort(id);
  }

  // Costruisci il mazzo di carte per questa struttura
  const inTargets = new Set((c.in || []).map(x => foldAccents(x.target)));
  const outTargets = new Set((c.out || []).map(x => foldAccents(x.target)));
  const realCards = [
    ...(c.in || []).map(it => ({ ...it, dir: 'in', alsoOther: outTargets.has(foldAccents(it.target)) })),
    ...(c.out || []).map(it => ({ ...it, dir: 'out', alsoOther: inTargets.has(foldAccents(it.target)) }))
  ];
  const distCards = connBuildDistractors(c, Math.min(3, Math.max(1, Math.floor(realCards.length / 2))));
  const deck = connShuffle([...realCards, ...distCards]);

  let idx = 0;
  let answered = false;
  const sortedIn = [];
  const sortedOut = [];
  const outcomes = [];
  let okCount = 0, invCount = 0, inOk = 0, outOk = 0;
  const inTot = (c.in || []).length;
  const outTot = (c.out || []).length;

  setView(`
    <header class="page-head">
      <div>
        <p class="hint via-crumb"><a href="#/conn">Afferenze &amp; Efferenze</a> · Smista IN/OUT · ${S.i + 1} di ${S.queue.length}</p>
        <h1>${esc(c.name)}</h1>
        <p class="lede">Smista ogni struttura: arriva qui (<b>IN</b>), parte da qui (<b>OUT</b>) o è un distrattore? ${distCards.length ? `(${distCards.length} distrattori inclusi)` : ''}</p>
      </div>
      <div class="actions">
        <label class="check"><input type="checkbox" id="connHideTract" ${S.hideTract ? 'checked' : ''}><span>Nascondi fasci prima della risposta</span></label>
      </div>
    </header>
    <div id="connSortRoot"></div>
  `);

  $('#connHideTract')?.addEventListener('change', e => {
    S.hideTract = e.target.checked;
    if (!answered) drawCard();
  });

  const drawCard = () => {
    const root = $('#connSortRoot');
    if (!root) return;
    if (idx >= deck.length) {
      finishStruct();
      return;
    }
    const card = deck[idx];
    const pctDone = Math.round((idx / deck.length) * 100);
    root.innerHTML = `
      <div class="conn-prog"><span style="width:${pctDone}%"></span></div>
      <p class="hint conn-prog-txt">Carta ${idx + 1} di ${deck.length} · Giuste: ${okCount}${invCount ? ` · ⇄ Invertite: ${invCount}` : ''}</p>
      <div class="conn-sort-stage">
        <div class="conn-sort-card">
          <div class="conn-sort-target">${esc(card.target)}</div>
          ${!S.hideTract && card.tract ? `<div class="conn-tract">${esc(card.tract)}</div>` : ''}
          ${card.alsoOther ? '<p class="hint" style="margin:4px 0 0">Suggerimento: connessione bidirezionale (può comparire sia in IN che in OUT).</p>' : ''}
          <div class="conn-sort-btns" id="connSortBtns">
            <button type="button" class="btn conn-btn-in" data-pick="in">← IN · Afferenza <kbd>1</kbd></button>
            <button type="button" class="btn conn-btn-out" data-pick="out">OUT · Efferenza → <kbd>2</kbd></button>
            ${distCards.length ? '<button type="button" class="btn ghost conn-btn-none" data-pick="none">✕ Non collegata <kbd>3</kbd></button>' : ''}
          </div>
          <div id="connSortFb" hidden></div>
        </div>
      </div>
      <div class="conn-sort-cols">
        <div class="conn-mini-col">
          <h3>← Afferenze trovate (${sortedIn.length}/${inTot})</h3>
          <ul>${sortedIn.map(x => `<li class="t-${x.status}">${esc(x.target)} ${connSignPill(x.sign)}</li>`).join('') || '<li class="hint">—</li>'}</ul>
        </div>
        <div class="conn-mini-col">
          <h3>Efferenze trovate (${sortedOut.length}/${outTot}) →</h3>
          <ul>${sortedOut.map(x => `<li class="t-${x.status}">${esc(x.target)} ${connSignPill(x.sign)}</li>`).join('') || '<li class="hint">—</li>'}</ul>
        </div>
      </div>
    `;
    answered = false;
    $$('[data-pick]', root).forEach(b => b.addEventListener('click', () => handlePick(b.dataset.pick)));
  };

  const handlePick = choice => {
    if (answered || idx >= deck.length) return;
    answered = true;
    const card = deck[idx];
    const isOk = choice === card.dir;
    const isInv = !isOk && ((choice === 'in' && card.dir === 'out') || (choice === 'out' && card.dir === 'in'));
    const status = isOk ? 'ok' : isInv ? 'inv' : 'ko';

    if (isOk) {
      okCount++;
      if (card.dir === 'in') inOk++;
      if (card.dir === 'out') outOk++;
    }
    if (isInv) invCount++;
    if (card.dir !== 'none') outcomes.push({ dir: card.dir, id: card.id, status });
    if (card.dir === 'in') sortedIn.push({ target: card.target, sign: card.sign, status });
    if (card.dir === 'out') sortedOut.push({ target: card.target, sign: card.sign, status });

    const root = $('#connSortRoot');
    $$('[data-pick]', root).forEach(b => {
      b.disabled = true;
      if (b.dataset.pick === card.dir) b.classList.add('is-right');
      else if (b.dataset.pick === choice && !isOk) b.classList.add('is-wrong');
    });

    const dirLabel = card.dir === 'in'
      ? `← Afferenza (IN): ${card.target} → ${c.name}`
      : card.dir === 'out'
        ? `Efferenza (OUT) →: ${c.name} → ${card.target}`
        : 'Distrattore (non collegata direttamente)';

    const fb = $('#connSortFb', root);
    fb.hidden = false;
    fb.className = `conn-fb t-${status}`;
    fb.innerHTML = `
      <div class="conn-fb-title">${isOk ? '✓ Esatto!' : isInv ? '⇄ Direzione invertita!' : '✗ Non era questa'}</div>
      <div class="conn-fb-dir"><b>${esc(dirLabel)}</b> ${connSignPill(card.sign)} ${card.nt ? `<span class="conn-nt">${esc(card.nt)}</span>` : ''}</div>
      ${card.tract ? `<div class="conn-tract">Fascio/Via: ${esc(card.tract)}</div>` : ''}
      ${card.fn ? `<div class="conn-fn">${esc(card.fn)}</div>` : ''}
      <div class="inline" style="margin-top:10px">
        <button type="button" class="btn primary sm" id="connSortNext">${idx + 1 < deck.length ? 'Prossima carta →' : 'Vedi riepilogo'}</button>
      </div>
    `;
    $('#connSortNext', fb).addEventListener('click', () => { idx++; drawCard(); });
    $('#connSortNext', fb).focus();
  };

  const finishStruct = async () => {
    const score = deck.length ? okCount / deck.length : 0;
    await connRecordResult(c, { mode: 'sort', score, inOk, inTot, outOk, outTot, invCount, itemOutcomes: outcomes });
    S.done.push({ id: c.id, name: c.name, score, inOk, inTot, outOk, outTot, inv: invCount, due: c.srs.due, secIds: c.secIds || [] });
    S.i++;
    if (S.i >= S.queue.length) viewConnTrainEnd(S, 'sort');
    else viewConnSort(id);
  };

  const onKey = e => {
    if (isTyping() || $('#modalRoot')?.children.length) return;
    if (!answered) {
      if (e.key === '1' || e.key === 'ArrowLeft') { e.preventDefault(); handlePick('in'); }
      else if (e.key === '2' || e.key === 'ArrowRight') { e.preventDefault(); handlePick('out'); }
      else if (distCards.length && (e.key === '3' || e.key === 'ArrowDown')) { e.preventDefault(); handlePick('none'); }
    } else if (e.key === 'Enter' || e.key === ' ') {
      const btn = $('#connSortNext');
      if (btn) { e.preventDefault(); btn.click(); }
    }
  };
  document.addEventListener('keydown', onKey);
  addCleanup(() => document.removeEventListener('keydown', onKey));
  drawCard();
}

/* ---------- Modalità 2: Richiamo a memoria (Colonne vuote + SRS) ---------- */

let connRecallSession = null;

function viewConnRecall(id) {
  const scope = connScope();
  const key = id || '*';
  if (!connRecallSession || connRecallSession.key !== key) {
    const one = id ? (scope.find(c => c.id === id) || connById(id)) : null;
    let queue = one ? [one.id] : connQueue(scope.filter(connDue)).map(c => c.id);
    if (!queue.length && !one) queue = scope.map(c => c.id);
    connRecallSession = { key, queue, i: 0, done: [] };
  }
  const S = connRecallSession;
  if (!S.queue.length) {
    setView(`<header class="page-head"><div><h1>Richiamo a memoria</h1><p class="lede">Nessuna struttura disponibile.</p></div></header>
      <div class="empty"><p>Crea o importa almeno una struttura per iniziare.</p><a class="btn primary" href="#/conn">Afferenze &amp; Efferenze</a></div>`);
    connRecallSession = null;
    return;
  }
  if (S.i >= S.queue.length) return viewConnTrainEnd(S, 'recall');

  const c = connById(S.queue[S.i]);
  if (!c) { S.i++; return viewConnRecall(id); }

  const ins = c.in || [];
  const outs = c.out || [];
  const totalItems = ins.length + outs.length;
  const ratings = {}; // key: 'in:id' | 'out:id' -> 'ok' | 'inv' | 'ko'
  let revealed = false;

  setView(`
    <header class="page-head">
      <div>
        <p class="hint via-crumb"><a href="#/conn">Afferenze &amp; Efferenze</a> · Richiamo a memoria · ${S.i + 1} di ${S.queue.length}</p>
        <h1>${esc(c.name)}</h1>
        <p class="lede">Scrivi (o dillo a voce) cosa entra (IN) e cosa esce (OUT), poi scopri e valuta ogni connessione.</p>
      </div>
      <div class="actions">
        <label class="check"><input type="checkbox" id="connRecCnt" checked><span>Mostra conteggio</span></label>
        <label class="check"><input type="checkbox" id="connRecHints"><span>Indizio fasci</span></label>
      </div>
    </header>
    <div class="conn-rec-grid">
      <section class="via-f conn-rec-col">
        <h2 class="via-lab">← Afferenze (IN) <span id="connInCnt">(${ins.length})</span></h2>
        <div id="connInHints" class="conn-hints" hidden>${ins.map(x => x.tract).filter(Boolean).map(t => `<span class="pill soft">${esc(t)}</span>`).join('') || '<span class="hint">Nessun fascio salvato</span>'}</div>
        <textarea class="input via-in" rows="5" placeholder="Elenca le strutture da cui riceve afferenze (con fascio, segno e funzione)…" aria-label="Afferenze IN"></textarea>
        <div id="connInRev" hidden></div>
      </section>
      <section class="via-f conn-rec-col">
        <h2 class="via-lab">Efferenze (OUT) → <span id="connOutCnt">(${outs.length})</span></h2>
        <div id="connOutHints" class="conn-hints" hidden>${outs.map(x => x.tract).filter(Boolean).map(t => `<span class="pill soft">${esc(t)}</span>`).join('') || '<span class="hint">Nessun fascio salvato</span>'}</div>
        <textarea class="input via-in" rows="5" placeholder="Elenca le strutture verso cui invia efferenze (con fascio, segno e funzione)…" aria-label="Efferenze OUT"></textarea>
        <div id="connOutRev" hidden></div>
      </section>
    </div>
    <div class="via-foot" id="connRecFoot">
      <p class="hint" id="connRecLeft">Quando hai finito il richiamo, scopri le connessioni per valutarti.</p>
      <button type="button" class="btn primary" id="connRecReveal">Scopri e valuta</button>
      <button type="button" class="btn primary" id="connRecSave" hidden disabled>Salva risultato</button>
      ${S.queue.length > 1 ? '<button type="button" class="btn ghost" id="connRecSkip">Salta</button>' : ''}
    </div>
  `);

  $('#connRecCnt').addEventListener('change', e => {
    $('#connInCnt').hidden = !e.target.checked;
    $('#connOutCnt').hidden = !e.target.checked;
  });
  $('#connRecHints').addEventListener('change', e => {
    $('#connInHints').hidden = !e.target.checked;
    $('#connOutHints').hidden = !e.target.checked;
  });

  const renderRateList = (dir, list) => {
    if (!list.length) return '<p class="hint">Nessuna voce in questa colonna.</p>';
    return `<div class="conn-rec-all"><button type="button" class="link-btn" data-all-ok="${dir}">✓ Segna tutte giuste</button></div>
      <ul class="conn-edges">${list.map(it => {
        const k = `${dir}:${it.id}`;
        return `<li class="conn-edge conn-rate-row" data-rk="${esc(k)}">
          <div class="conn-edge-top">
            <span class="conn-edge-target">${esc(it.target)}</span>
            <span class="conn-edge-pills">${connSignPill(it.sign)}${it.nt ? `<span class="conn-nt">${esc(it.nt)}</span>` : ''}</span>
          </div>
          ${it.tract ? `<div class="conn-tract">${esc(it.tract)}</div>` : ''}
          ${it.fn ? `<div class="conn-fn">${esc(it.fn)}</div>` : ''}
          <div class="conn-rate-btns">
            <button type="button" class="btn sm via-g ok" data-rg="ok">✓ Giusta</button>
            <button type="button" class="btn sm via-g mid" data-rg="inv">⇄ Invertita</button>
            <button type="button" class="btn sm via-g ko" data-rg="ko">✗ Dimenticata</button>
          </div>
        </li>`;
      }).join('')}</ul>`;
  };

  const updateLeft = () => {
    const gradedN = Object.keys(ratings).length;
    const leftN = Math.max(0, totalItems - gradedN);
    $('#connRecLeft').textContent = leftN ? `Valuta ancora ${leftN} ${leftN === 1 ? 'connessione' : 'connessioni'}` : 'Tutte valutate: pronto a salvare';
    $('#connRecSave').disabled = leftN > 0;
  };

  $('#connRecReveal').addEventListener('click', () => {
    revealed = true;
    $('#connInRev').innerHTML = renderRateList('in', ins);
    $('#connOutRev').innerHTML = renderRateList('out', outs);
    $('#connInRev').hidden = false;
    $('#connOutRev').hidden = false;
    $('#connRecReveal').hidden = true;
    $('#connRecSave').hidden = false;
    updateLeft();
  });

  $('.conn-rec-grid').addEventListener('click', e => {
    if (!revealed) return;
    const allOk = e.target.closest('[data-all-ok]');
    if (allOk) {
      const dir = allOk.dataset.allOk;
      const list = dir === 'in' ? ins : outs;
      list.forEach(it => {
        const k = `${dir}:${it.id}`;
        ratings[k] = 'ok';
        const row = $(`.conn-rate-row[data-rk="${CSS.escape(k)}"]`);
        if (row) {
          $$('[data-rg]', row).forEach(b => b.classList.toggle('on', b.dataset.rg === 'ok'));
          row.classList.remove('r-ok', 'r-inv', 'r-ko');
          row.classList.add('r-ok');
        }
      });
      updateLeft();
      return;
    }
    const btn = e.target.closest('[data-rg]');
    if (!btn) return;
    const row = btn.closest('.conn-rate-row');
    if (!row) return;
    const k = row.dataset.rk;
    const v = btn.dataset.rg;
    ratings[k] = v;
    $$('[data-rg]', row).forEach(b => b.classList.toggle('on', b === btn));
    row.classList.remove('r-ok', 'r-inv', 'r-ko');
    row.classList.add(`r-${v}`);
    updateLeft();
  });

  $('#connRecSkip')?.addEventListener('click', () => {
    S.queue.push(S.queue.splice(S.i, 1)[0]);
    viewConnRecall(id);
    window.scrollTo(0, 0);
  });

  $('#connRecSave').addEventListener('click', async () => {
    let inOk = 0, outOk = 0, invCount = 0;
    const outcomes = [];
    ins.forEach(it => {
      const st = ratings[`in:${it.id}`] || 'ko';
      if (st === 'ok') inOk++;
      if (st === 'inv') invCount++;
      outcomes.push({ dir: 'in', id: it.id, status: st });
    });
    outs.forEach(it => {
      const st = ratings[`out:${it.id}`] || 'ko';
      if (st === 'ok') outOk++;
      if (st === 'inv') invCount++;
      outcomes.push({ dir: 'out', id: it.id, status: st });
    });
    const score = totalItems ? (inOk + outOk) / totalItems : 1;
    await connRecordResult(c, { mode: 'recall', score, inOk, inTot: ins.length, outOk, outTot: outs.length, invCount, itemOutcomes: outcomes });
    S.done.push({ id: c.id, name: c.name, score, inOk, inTot: ins.length, outOk, outTot: outs.length, inv: invCount, due: c.srs.due, secIds: c.secIds || [] });
    S.i++;
    window.scrollTo(0, 0);
    if (S.i >= S.queue.length) viewConnTrainEnd(S, 'recall');
    else viewConnRecall(id);
  });
}

/* ---------- Modalità 3: Coppie inverse ("Chi proietta a chi?") ---------- */

function viewConnPairs(id) {
  const scope = id ? [connById(id)].filter(Boolean) : connScope();
  const questions = [];
  scope.forEach(c => {
    const inMap = new Map((c.in || []).map(x => [foldAccents(x.target), x]));
    const outMap = new Map((c.out || []).map(x => [foldAccents(x.target), x]));
    const seenBoth = new Set();
    const pushQ = (dir, it) => {
      const k = foldAccents(it.target);
      const isBoth = inMap.has(k) && outMap.has(k);
      if (isBoth) {
        if (seenBoth.has(k)) return;
        seenBoth.add(k);
      }
      const w = connWeakEntry(c, dir, it.id);
      const flip = Math.random() < 0.5;
      const left = flip ? it.target : c.name;
      const right = flip ? c.name : it.target;
      // Direzione corretta: 'lr' (left -> right), 'rl' (right -> left), 'both'
      let ansDir = 'both';
      if (!isBoth) {
        if (dir === 'out') ansDir = flip ? 'rl' : 'lr';
        else ansDir = flip ? 'lr' : 'rl';
      }
      questions.push({
        c, dir, item: it, left, right, ansDir, isBoth,
        priority: w.inv * 4 + w.err * 2 + Math.random()
      });
    };
    (c.in || []).forEach(it => pushQ('in', it));
    (c.out || []).forEach(it => pushQ('out', it));
  });

  if (!questions.length) {
    setView(`<header class="page-head"><div><h1>Chi proietta a chi?</h1><p class="lede">Nessuna coppia disponibile.</p></div></header>
      <div class="empty"><p>Aggiungi almeno una struttura con afferenze o efferenze.</p><a class="btn primary" href="#/conn">Afferenze &amp; Efferenze</a></div>`);
    return;
  }

  questions.sort((a, b) => b.priority - a.priority);
  const round = questions.slice(0, Math.min(12, questions.length));
  let idx = 0;
  let okTot = 0, invTot = 0;
  const perStruct = new Map(); // cid -> { c, ok, tot, inv, inOk, inTot, outOk, outTot, outcomes }

  setView(`
    <header class="page-head">
      <div>
        <p class="hint via-crumb"><a href="#/conn">Afferenze &amp; Efferenze</a> · Chi proietta a chi?</p>
        <h1>Coppie inverse &amp; Segno</h1>
        <p class="lede">Ordine casuale sinistra/destra con priorità alle coppie che inverti più spesso.</p>
      </div>
    </header>
    <div id="connPairsRoot"></div>
  `);

  const draw = () => {
    const root = $('#connPairsRoot');
    if (!root) return;
    if (idx >= round.length) {
      finishPairs();
      return;
    }
    const q = round[idx];
    const needSign = !q.isBoth && !!CONN_SIGNS[q.item.sign];
    let pickedDir = null;
    let pickedSign = null;
    let done = false;

    root.innerHTML = `
      <div class="conn-prog"><span style="width:${Math.round((idx / round.length) * 100)}%"></span></div>
      <p class="hint conn-prog-txt">Coppia ${idx + 1} di ${round.length} · Esatte: ${okTot}${invTot ? ` · ⇄ Invertite: ${invTot}` : ''}</p>
      <div class="conn-pair-card">
        <div class="conn-pair-nodes">
          <div class="conn-pnode">${esc(q.left)}</div>
          <div class="conn-pvs" aria-hidden="true">?</div>
          <div class="conn-pnode">${esc(q.right)}</div>
        </div>
        <p class="hint" style="margin:8px 0 6px">1. Qual è la direzione principale della proiezione?</p>
        <div class="conn-sort-btns">
          <button type="button" class="btn" data-pdir="lr">${esc(q.left)} → ${esc(q.right)}</button>
          <button type="button" class="btn" data-pdir="rl">${esc(q.right)} → ${esc(q.left)}</button>
          <button type="button" class="btn ghost" data-pdir="both">⇄ Bidirezionale</button>
        </div>
        ${needSign ? `
          <div id="connSignStep" hidden>
            <p class="hint" style="margin:12px 0 6px">2. Che tipo di sinapsi è?</p>
            <div class="conn-sort-btns">
              <button type="button" class="btn" data-psign="+">+ Eccitatoria</button>
              <button type="button" class="btn" data-psign="-">− Inibitoria</button>
              <button type="button" class="btn ghost" data-psign="±">± Modulatrice</button>
            </div>
          </div>` : ''}
        <div id="connPairFb" hidden></div>
      </div>
    `;

    const evaluate = () => {
      if (done) return;
      done = true;
      const dirOk = pickedDir === q.ansDir;
      const signOk = !needSign || pickedSign === q.item.sign;
      const allOk = dirOk && signOk;
      const isInv = !dirOk && ((pickedDir === 'lr' && q.ansDir === 'rl') || (pickedDir === 'rl' && q.ansDir === 'lr'));
      const status = allOk ? 'ok' : isInv ? 'inv' : 'ko';

      if (allOk) okTot++;
      if (isInv) invTot++;

      if (!perStruct.has(q.c.id)) {
        perStruct.set(q.c.id, { c: q.c, ok: 0, tot: 0, inv: 0, inOk: 0, inTot: 0, outOk: 0, outTot: 0, outcomes: [] });
      }
      const st = perStruct.get(q.c.id);
      st.tot++;
      if (allOk) st.ok++;
      if (isInv) st.inv++;
      if (q.dir === 'in') { st.inTot++; if (allOk) st.inOk++; }
      else { st.outTot++; if (allOk) st.outOk++; }
      st.outcomes.push({ dir: q.dir, id: q.item.id, status });

      $$('[data-pdir]', root).forEach(b => {
        b.disabled = true;
        if (b.dataset.pdir === q.ansDir) b.classList.add('is-right');
        else if (b.dataset.pdir === pickedDir && !dirOk) b.classList.add('is-wrong');
      });
      $$('[data-psign]', root).forEach(b => {
        b.disabled = true;
        if (b.dataset.psign === q.item.sign) b.classList.add('is-right');
        else if (b.dataset.psign === pickedSign && !signOk) b.classList.add('is-wrong');
      });

      const correctTxt = q.ansDir === 'both'
        ? `${q.left} ⇄ ${q.right} (bidirezionale)`
        : q.ansDir === 'lr' ? `${q.left} → ${q.right}` : `${q.right} → ${q.left}`;
      const fb = $('#connPairFb', root);
      fb.hidden = false;
      fb.className = `conn-fb t-${status}`;
      fb.innerHTML = `
        <div class="conn-fb-title">${allOk ? '✓ Esatto!' : isInv ? '⇄ Direzione invertita!' : !dirOk ? '✗ Direzione errata' : '≈ Direzione giusta, segno sbagliato'}</div>
        <div class="conn-fb-dir"><b>${esc(correctTxt)}</b> ${connSignPill(q.item.sign)} ${q.item.nt ? `<span class="conn-nt">${esc(q.item.nt)}</span>` : ''}</div>
        ${q.item.tract ? `<div class="conn-tract">Fascio/Via: ${esc(q.item.tract)}</div>` : ''}
        ${q.item.fn ? `<div class="conn-fn">${esc(q.item.fn)}</div>` : ''}
        <div class="inline" style="margin-top:10px">
          <button type="button" class="btn primary sm" id="connPairNext">${idx + 1 < round.length ? 'Prossima coppia →' : 'Vedi riepilogo'}</button>
        </div>
      `;
      $('#connPairNext', fb).addEventListener('click', () => { idx++; draw(); });
      $('#connPairNext', fb).focus();
    };

    $$('[data-pdir]', root).forEach(b => b.addEventListener('click', () => {
      if (done) return;
      pickedDir = b.dataset.pdir;
      $$('[data-pdir]', root).forEach(x => x.classList.toggle('primary', x === b));
      if (needSign) {
        $('#connSignStep', root).hidden = false;
      } else {
        evaluate();
      }
    }));
    $$('[data-psign]', root).forEach(b => b.addEventListener('click', () => {
      if (done) return;
      pickedSign = b.dataset.psign;
      evaluate();
    }));
  };

  const finishPairs = async () => {
    const doneList = [];
    for (const st of perStruct.values()) {
      const score = st.tot ? st.ok / st.tot : 0;
      await connRecordResult(st.c, {
        mode: 'pairs',
        score,
        inOk: st.inOk, inTot: st.inTot,
        outOk: st.outOk, outTot: st.outTot,
        invCount: st.inv,
        itemOutcomes: st.outcomes
      });
      doneList.push({
        id: st.c.id, name: st.c.name, score,
        inOk: st.inOk, inTot: st.inTot, outOk: st.outOk, outTot: st.outTot,
        inv: st.inv, due: st.c.srs.due, secIds: st.c.secIds || []
      });
    }
    viewConnTrainEnd({ done: doneList }, 'pairs');
  };

  draw();
}

/* ---------- Riepilogo fine allenamento ---------- */

function viewConnTrainEnd(S, mode) {
  if (mode === 'sort') connSortSession = null;
  if (mode === 'recall') connRecallSession = null;
  const done = S.done || [];
  const avg = done.length ? done.reduce((a, x) => a + x.score, 0) / done.length : 0;
  const invTot = done.reduce((a, x) => a + (x.inv || 0), 0);
  const linkedCount = [...new Set(done.flatMap(d => d.secIds || []))].filter(sid => secById(sid)).length;

  setView(`
    <header class="page-head">
      <div>
        <p class="hint via-crumb"><a href="#/conn">Afferenze &amp; Efferenze</a> · ${esc(CONN_MODES[mode] || 'Allenamento')}</p>
        <h1>Sessione completata</h1>
        <p class="lede">${done.length} ${done.length === 1 ? 'struttura' : 'strutture'} · media <b>${Math.round(avg * 100)}%</b>${invTot ? ` · ⇄ ${invTot} inversioni IN↔OUT` : ''}${linkedCount ? ` · risultati salvati anche ${linkedCount === 1 ? 'nella sezione collegata' : `nelle ${linkedCount} sezioni collegate`}` : ''}</p>
      </div>
    </header>
    <ul class="list via-list">
      ${done.map(d => {
        const secs = (d.secIds || []).map(secById).filter(Boolean);
        return `<li class="via-row">
          <div class="via-main">
            <a class="via-t" href="#/conn/s/${d.id}">${esc(d.name)}</a>
            <span class="row-sub">${Math.round(d.score * 100)}%${(d.inTot || d.outTot) ? ` · IN ${d.inOk}/${d.inTot} · OUT ${d.outOk}/${d.outTot}` : ''}${d.inv ? ` · ⇄ ${d.inv} inv.` : ''} · prossimo ripasso ${esc(fmtDay(d.due))}</span>
          </div>
          <span class="pill via-st ${d.score >= 0.8 && !d.inv ? 'ok' : d.score >= 0.55 ? 'new' : 'due'}">${d.score >= 0.92 && !d.inv ? 'Solida' : d.score >= 0.75 ? 'Bene' : 'Da rifissare'}</span>
          <div class="inline">
            ${d.inv ? `<a class="btn sm ghost" href="#/conn/pairs/${d.id}">Coppie</a>` : ''}
            ${secs[0] ? `<a class="btn sm ghost" href="#/sec/${secs[0].id}/read">Apri sezione</a>` : ''}
          </div>
        </li>`;
      }).join('')}
    </ul>
    <div class="inline" style="margin-top:14px">
      <a class="btn primary" href="#/conn">Afferenze &amp; Efferenze</a>
      <a class="btn" href="#/review">Ripasso</a>
      <a class="btn ghost" href="#/quiz">Allenamento</a>
    </div>
  `);
}

/* ---------- Foglio rapido dentro la sezione ---------- */

function connSectionSheet(sec) {
  if (!sec) return;
  const linked = connsOfSection(sec.id);
  const secKey = foldAccents(sec.title || '');
  const unlinked = connsAll().filter(c => !(c.secIds || []).includes(sec.id));
  // Suggerisce strutture con nome simile o stesso notebook
  const suggested = unlinked.slice().sort((a, b) => {
    const as = secKey.includes(foldAccents(a.name)) || foldAccents(a.name).includes(secKey) ? 2 : (a.notebookId === sec.notebookId ? 1 : 0);
    const bs = secKey.includes(foldAccents(b.name)) || foldAccents(b.name).includes(secKey) ? 2 : (b.notebookId === sec.notebookId ? 1 : 0);
    return bs - as || a.name.localeCompare(b.name, 'it');
  });

  const sh = openSheet(`
    <h2>⇄ Afferenze &amp; Efferenze</h2>
    <p class="sheet-sub">${esc(sec.title)} · i risultati delle schede collegate compaiono qui, nel Ripasso e nella Cronologia studio.</p>
    ${linked.length ? `<ul class="list conn-sh-list">${linked.map(c => {
      const st = connStats(c);
      return `<li class="via-row">
        <div class="via-main">
          <a class="via-t" href="#/conn/s/${c.id}">${esc(c.name)}</a>
          <span class="row-sub">${st.last ? `${st.pct}% · IN ${st.last.inOk}/${st.last.inTot} · OUT ${st.last.outOk}/${st.last.outTot}` : `${st.inTot} IN · ${st.outTot} OUT · mai allenata`}${st.invN ? ` · ⇄ ${st.invN} inv.` : ''}</span>
        </div>
        <div class="inline">
          <a class="btn sm primary" href="#/conn/sort/${c.id}">Smista</a>
          <a class="btn sm ghost" href="#/conn/recall/${c.id}">Richiamo</a>
          <button type="button" class="btn sm ghost" data-unlink="${c.id}" title="Scollega da questa sezione">✕</button>
        </div>
      </li>`;
    }).join('')}</ul>` : '<p class="hint">Nessuna struttura ancora collegata a questa sezione.</p>'}
    ${suggested.length ? `<label class="field" style="margin-top:12px"><span>Collega una struttura già esistente</span>
      <div class="inline">
        <select class="input" id="connLinkPick" style="flex:1"><option value="">Scegli struttura…</option>${suggested.map(c => `<option value="${c.id}">${esc(c.name)}${c.group ? ` (${esc(c.group)})` : ''}</option>`).join('')}</select>
        <button type="button" class="btn sm" data-act="do-link">Collega</button>
      </div></label>` : ''}
    <div class="modal-actions">
      <button type="button" class="btn ghost" data-act="close">Chiudi</button>
      ${AI.ready() && (sec.md || '').trim().length > 60 ? '<button type="button" class="btn" data-act="ai-sec">✨ Estrai con AI da questa sezione</button>' : ''}
      <button type="button" class="btn primary" data-act="new-sec">＋ Nuova struttura collegata</button>
    </div>
  `, { label: 'Afferenze ed Efferenze della sezione' });

  sh.el.addEventListener('click', async e => {
    if (e.target.closest('a')) { sh.close(); return; }
    const unl = e.target.closest('[data-unlink]');
    if (unl) {
      const c = connById(unl.dataset.unlink);
      if (c) {
        c.secIds = (c.secIds || []).filter(x => x !== sec.id);
        await saveLink(c);
        toast('Struttura scollegata');
        sh.close();
        route();
      }
      return;
    }
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'close') sh.close();
    else if (act === 'do-link') {
      const cid = $('#connLinkPick', sh.el)?.value;
      const c = connById(cid);
      if (!c) return;
      c.secIds = [...new Set([...(c.secIds || []), sec.id])];
      await saveLink(c);
      toast(`“${c.name}” collegata alla sezione`);
      sh.close();
      route();
    } else if (act === 'new-sec') {
      sh.close();
      connEditSheet(null, { notebookId: sec.notebookId, secIds: [sec.id], name: sec.title });
    } else if (act === 'ai-sec') {
      sh.close();
      connAiExtractSheet({ notebookId: sec.notebookId, preSecIds: [sec.id] });
    }
  });
}

/* ---------- Editor manuale (crea / modifica struttura) ---------- */

function connEditSheet(existing = null, preset = {}) {
  const rec = existing ? JSON.parse(JSON.stringify(existing)) : {
    name: preset.name || '',
    alt: [],
    group: preset.group || '',
    notebookId: preset.notebookId || '',
    secIds: preset.secIds || [],
    notes: '',
    in: [],
    out: []
  };
  const nbs = state.notebooks.slice().sort((a, b) => String(a.name).localeCompare(String(b.name), 'it'));
  const groups = [...new Set(connsAll().map(c => c.group).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'it'));
  const selectedSecs = new Set(rec.secIds || []);

  const rowHtml = (dir, it = {}) => `
    <div class="conn-ed-row" data-dir="${dir}" data-eid="${esc(it.id || uid())}">
      <input type="text" class="input ce-target" placeholder="${dir === 'in' ? 'Origine afferenza (es. GPe)' : 'Destinazione efferenza (es. Talamo VL)'}" value="${esc(it.target || '')}">
      <input type="text" class="input ce-tract" placeholder="Fascio / via (facoltativo)" value="${esc(it.tract || '')}">
      <div class="conn-ed-sub">
        <select class="input ce-sign" aria-label="Segno sinapsi">
          <option value="" ${!it.sign ? 'selected' : ''}>Segno…</option>
          <option value="+" ${it.sign === '+' ? 'selected' : ''}>+ Eccitatoria</option>
          <option value="-" ${it.sign === '-' ? 'selected' : ''}>− Inibitoria</option>
          <option value="±" ${it.sign === '±' ? 'selected' : ''}>± Modulatrice</option>
        </select>
        <input type="text" class="input ce-nt" placeholder="Neurotrasmettitore" value="${esc(it.nt || '')}">
        <button type="button" class="btn sm ghost" data-ce="swap" title="Sposta nell’altra colonna (IN ↔ OUT)">⇄</button>
        <button type="button" class="btn sm ghost danger" data-ce="del" title="Rimuovi">✕</button>
      </div>
      <input type="text" class="input ce-fn" placeholder="Ruolo funzionale / circuito (es. Via indiretta: frena il movimento)" value="${esc(it.fn || '')}">
    </div>`;

  const sh = openSheet(`
    <h2>${existing ? `Modifica: ${esc(existing.name)}` : 'Nuova struttura (IN / OUT)'}</h2>
    <div class="conn-ed-form">
      <div class="conn-ed-meta">
        <label class="field"><span>Nome struttura *</span><input type="text" class="input" id="ceName" value="${esc(rec.name)}" placeholder="Es. Nucleo subtalamico"></label>
        <label class="field"><span>Gruppo / Distretto</span><input type="text" class="input" id="ceGrp" list="ceGrpList" value="${esc(rec.group)}" placeholder="Es. Nuclei della base, Cervelletto, Tronco"><datalist id="ceGrpList">${groups.map(g => `<option value="${esc(g)}">`).join('')}</datalist></label>
        <label class="field"><span>Sinonimi / Sigle</span><input type="text" class="input" id="ceAlt" value="${esc((rec.alt || []).join(', '))}" placeholder="Es. STN, Corpo di Luys"></label>
        <label class="field"><span>Materia (notebook)</span><select class="input" id="ceNb"><option value="">Nessuna</option>${nbs.map(n => `<option value="${n.id}" ${rec.notebookId === n.id ? 'selected' : ''}>${esc(n.name)}</option>`).join('')}</select></label>
      </div>

      <fieldset class="conn-ed-sec">
        <legend>← Afferenze (IN · cosa arriva qui)</legend>
        <div id="ceInRows">${(rec.in || []).map(it => rowHtml('in', it)).join('') || rowHtml('in', {})}</div>
        <button type="button" class="btn sm ghost" data-ce="add-in">＋ Aggiungi afferenza</button>
      </fieldset>

      <fieldset class="conn-ed-sec">
        <legend>Efferenze (OUT · dove proietta)</legend>
        <div id="ceOutRows">${(rec.out || []).map(it => rowHtml('out', it)).join('') || rowHtml('out', {})}</div>
        <button type="button" class="btn sm ghost" data-ce="add-out">＋ Aggiungi efferenza</button>
      </fieldset>

      <label class="field"><span>Sintesi funzionale / lesione (facoltativa)</span><textarea class="input" id="ceNotes" rows="2" placeholder="Es. Lesione → emiballismo controlaterale">${esc(rec.notes || '')}</textarea></label>

      <fieldset class="conn-ed-sec">
        <legend>Sezioni collegate ai ripassi (<span id="ceSecCnt">${selectedSecs.size}</span>)</legend>
        <input type="search" class="input" id="ceSecQ" placeholder="Cerca una sezione da collegare…">
        <div class="conn-sec-pick" id="ceSecPick"></div>
      </fieldset>
    </div>
    <div class="modal-actions">
      <button type="button" class="btn ghost" data-ce="cancel">Annulla</button>
      <button type="button" class="btn primary" data-ce="save">Salva struttura</button>
    </div>
  `, { label: existing ? 'Modifica struttura' : 'Nuova struttura' });

  const drawSecs = () => {
    const nb = $('#ceNb', sh.el).value;
    const q = foldAccents($('#ceSecQ', sh.el).value);
    const secs = liveSecs()
      .filter(s => (!nb || s.notebookId === nb || selectedSecs.has(s.id))
        && (!q || foldAccents(s.title).includes(q)))
      .sort((a, b) => (selectedSecs.has(b.id) ? 1 : 0) - (selectedSecs.has(a.id) ? 1 : 0) || a.title.localeCompare(b.title, 'it'))
      .slice(0, 40);
    $('#ceSecCnt', sh.el).textContent = selectedSecs.size;
    $('#ceSecPick', sh.el).innerHTML = secs.map(s => `
      <label class="check conn-sp-it">
        <input type="checkbox" value="${s.id}" ${selectedSecs.has(s.id) ? 'checked' : ''}>
        <span>${esc(s.title)} <small class="hint">${esc(nbById(s.notebookId)?.name || '')}</small></span>
      </label>`).join('') || '<p class="hint">Nessuna sezione trovata.</p>';
  };
  drawSecs();
  $('#ceSecQ', sh.el).addEventListener('input', drawSecs);
  $('#ceNb', sh.el).addEventListener('change', drawSecs);
  $('#ceSecPick', sh.el).addEventListener('change', e => {
    const cb = e.target.closest('input[type="checkbox"]');
    if (!cb) return;
    if (cb.checked) selectedSecs.add(cb.value); else selectedSecs.delete(cb.value);
    $('#ceSecCnt', sh.el).textContent = selectedSecs.size;
  });

  const readRows = box => [...$$('.conn-ed-row', box)].map(r => ({
    id: r.dataset.eid || uid(),
    target: $('.ce-target', r).value.trim(),
    tract: $('.ce-tract', r).value.trim(),
    sign: $('.ce-sign', r).value,
    nt: $('.ce-nt', r).value.trim(),
    fn: $('.ce-fn', r).value.trim()
  })).filter(x => x.target);

  sh.el.addEventListener('click', async e => {
    const act = e.target.closest('[data-ce]')?.dataset.ce;
    if (!act) return;
    if (act === 'cancel') { sh.close(); return; }
    if (act === 'add-in') { $('#ceInRows', sh.el).insertAdjacentHTML('beforeend', rowHtml('in', {})); return; }
    if (act === 'add-out') { $('#ceOutRows', sh.el).insertAdjacentHTML('beforeend', rowHtml('out', {})); return; }
    if (act === 'del') { e.target.closest('.conn-ed-row')?.remove(); return; }
    if (act === 'swap') {
      const r = e.target.closest('.conn-ed-row');
      if (!r) return;
      const toOut = r.dataset.dir === 'in';
      r.dataset.dir = toOut ? 'out' : 'in';
      $('.ce-target', r).placeholder = toOut ? 'Destinazione efferenza' : 'Origine afferenza';
      (toOut ? $('#ceOutRows', sh.el) : $('#ceInRows', sh.el)).appendChild(r);
      return;
    }
    if (act === 'save') {
      const name = $('#ceName', sh.el).value.trim();
      if (!name) { toast('Inserisci il nome della struttura', 'err'); $('#ceName', sh.el).focus(); return; }
      const ins = readRows($('#ceInRows', sh.el));
      const outs = readRows($('#ceOutRows', sh.el));
      if (!ins.length && !outs.length) { toast('Aggiungi almeno un’afferenza o un’efferenza', 'err'); return; }
      const saved = connNormRec({
        name,
        alt: $('#ceAlt', sh.el).value,
        group: $('#ceGrp', sh.el).value.trim(),
        notebookId: $('#ceNb', sh.el).value,
        secIds: [...selectedSecs],
        notes: $('#ceNotes', sh.el).value.trim(),
        in: ins,
        out: outs
      }, existing);
      await saveLink(saved);
      toast(existing ? 'Struttura aggiornata' : 'Struttura salvata');
      sh.close();
      if (location.hash.startsWith('#/conn/s/')) go(`#/conn/s/${saved.id}`);
      else route();
    }
  });
}

/* ---------- Estrazione automatica con AI dalle sezioni ---------- */

const CONN_AI_SYS = `Sei un assistente didattico di neuroanatomia. Estrai dal testo degli appunti fornito le strutture neuroanatomiche e le loro connessioni direzionali (Afferenze = IN, Efferenze = OUT).
Regole rigorose:
- Usa SOLO le informazioni presenti negli appunti forniti; non inventare connessioni non menzionate.
- Non invertire mai afferenze (cosa arriva alla struttura) ed efferenze (verso dove proietta la struttura).
- Per ogni connessione specifica: target (struttura di origine o destinazione), tract (nome del fascio/via/peduncolo se presente, altrimenti ""), sign ("+" se eccitatoria, "-" se inibitoria, "±" se modulatrice, "" se non specificato), nt (neurotrasmettitore se presente, altrimenti ""), fn (ruolo funzionale o circuito in 1 frase breve).
- Rispondi SOLO con JSON valido nel seguente formato:
{
  "items": [
    {
      "name": "Nome struttura",
      "alt": ["eventuale sigla"],
      "group": "Distretto (es. Nuclei della base, Cervelletto, Tronco encefalico, Diencefalo)",
      "notes": "Breve sintesi funzionale o lesionale se presente",
      "in": [{ "target": "...", "tract": "...", "sign": "+|-|±|", "nt": "...", "fn": "..." }],
      "out": [{ "target": "...", "tract": "...", "sign": "+|-|±|", "nt": "...", "fn": "..." }]
    }
  ]
}`;

function connParseAiJson(raw) {
  let t = String(raw || '').trim();
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) t = fence[1].trim();
  const start = t.indexOf('{');
  const end = t.lastIndexOf('}');
  if (start >= 0 && end > start) t = t.slice(start, end + 1);
  const obj = JSON.parse(t);
  const arr = Array.isArray(obj) ? obj : (Array.isArray(obj.items) ? obj.items : []);
  return arr.filter(x => x && x.name && ((Array.isArray(x.in) && x.in.length) || (Array.isArray(x.out) && x.out.length)));
}

function connAiExtractSheet({ notebookId = '', preSecIds = [] } = {}) {
  if (!AI.ready()) { toast('Configura prima una chiave AI in Impostazioni', 'err'); return; }
  const nbs = state.notebooks.slice().sort((a, b) => String(a.name).localeCompare(String(b.name), 'it'));
  const picked = new Set(preSecIds || []);
  let extracted = null;

  const sh = openSheet(`<div id="connAiRoot"></div>`, { label: 'Estrai Afferenze & Efferenze con AI' });
  const root = $('#connAiRoot', sh.el);

  const drawPicker = () => {
    root.innerHTML = `
      <h2>✨ Estrai Afferenze &amp; Efferenze con AI</h2>
      <p class="sheet-sub">Scegli una o più sezioni dei tuoi appunti: l’AI estrae le strutture e le collega automaticamente alle sezioni per i ripassi.</p>
      <div class="via-filters">
        <select class="input" id="caiNb"><option value="">Tutte le materie</option>${nbs.map(n => `<option value="${n.id}" ${notebookId === n.id ? 'selected' : ''}>${esc(n.name)}</option>`).join('')}</select>
        <input type="search" class="input search" id="caiQ" placeholder="Filtra sezioni…">
      </div>
      <div class="conn-sec-pick" id="caiList"></div>
      <p class="hint" id="caiStatus"></p>
      <div class="modal-actions">
        <button type="button" class="btn ghost" data-cai="close">Annulla</button>
        <button type="button" class="btn primary" data-cai="run" ${picked.size ? '' : 'disabled'}>✨ Estrai (${picked.size})</button>
      </div>`;

    const drawList = () => {
      const nb = $('#caiNb', root).value;
      const q = foldAccents($('#caiQ', root).value);
      const secs = liveSecs()
        .filter(s => (s.md || '').trim().length > 40 && (!nb || s.notebookId === nb || picked.has(s.id)) && (!q || foldAccents(s.title).includes(q)))
        .sort((a, b) => (picked.has(b.id) ? 1 : 0) - (picked.has(a.id) ? 1 : 0) || a.title.localeCompare(b.title, 'it'))
        .slice(0, 50);
      $('#caiList', root).innerHTML = secs.map(s => `
        <label class="check conn-sp-it">
          <input type="checkbox" value="${s.id}" ${picked.has(s.id) ? 'checked' : ''}>
          <span>${esc(s.title)} <small class="hint">${esc(nbById(s.notebookId)?.name || '')}</small></span>
        </label>`).join('') || '<p class="hint">Nessuna sezione con testo trovata.</p>';
    };
    drawList();
    $('#caiNb', root).addEventListener('change', e => { notebookId = e.target.value; drawList(); });
    $('#caiQ', root).addEventListener('input', drawList);
    $('#caiList', root).addEventListener('change', e => {
      const cb = e.target.closest('input[type="checkbox"]');
      if (!cb) return;
      if (cb.checked) picked.add(cb.value); else picked.delete(cb.value);
      const btn = $('[data-cai="run"]', root);
      btn.disabled = !picked.size;
      btn.textContent = `✨ Estrai (${picked.size})`;
    });
  };

  const drawPreview = (secs, items) => {
    const sel = new Set(items.map((_, i) => i));
    root.innerHTML = `
      <h2>Anteprima strutture estratte (${items.length})</h2>
      <p class="sheet-sub">Controlla e spunta le strutture da salvare: saranno collegate a ${esc(secs.map(s => s.title).join(', '))}.</p>
      <ul class="list conn-ai-prev">
        ${items.map((it, i) => `<li>
          <label class="check" style="align-items:flex-start">
            <input type="checkbox" data-ci="${i}" checked>
            <span>
              <b>${esc(it.name)}</b> ${it.group ? `<small class="hint">· ${esc(it.group)}</small>` : ''}
              <br><small class="hint">← IN (${(it.in || []).length}): ${esc((it.in || []).map(x => x.target).join(', ') || '—')}</small>
              <br><small class="hint">OUT → (${(it.out || []).length}): ${esc((it.out || []).map(x => x.target).join(', ') || '—')}</small>
            </span>
          </label>
        </li>`).join('')}
      </ul>
      <div class="modal-actions">
        <button type="button" class="btn ghost" data-cai="back">Indietro</button>
        <button type="button" class="btn primary" data-cai="save-ai">Salva selezionate (${sel.size})</button>
      </div>`;
    root.addEventListener('change', e => {
      const cb = e.target.closest('[data-ci]');
      if (!cb) return;
      const i = +cb.dataset.ci;
      if (cb.checked) sel.add(i); else sel.delete(i);
      const btn = $('[data-cai="save-ai"]', root);
      if (btn) { btn.disabled = !sel.size; btn.textContent = `Salva selezionate (${sel.size})`; }
    });
    extracted = { secs, items, sel };
  };

  root.addEventListener('click', async e => {
    const act = e.target.closest('[data-cai]')?.dataset.cai;
    if (!act) return;
    if (act === 'close') { sh.close(); return; }
    if (act === 'back') { extracted = null; drawPicker(); return; }
    if (act === 'run') {
      const secs = [...picked].map(secById).filter(Boolean);
      if (!secs.length) return;
      const btn = $('[data-cai="run"]', root);
      btn.disabled = true;
      btn.textContent = 'Estrazione in corso…';
      $('#caiStatus', root).textContent = `Analizzo ${secs.length} ${secs.length === 1 ? 'sezione' : 'sezioni'} con ${AI.name()}…`;
      try {
        const body = secs.map(s => `### SEZIONE: ${s.title}\n${aiText(s.md || '')}`).join('\n\n').slice(0, 26000);
        const r = await AI.generate({ system: CONN_AI_SYS, text: body, json: true, maxTokens: 8192 });
        const items = connParseAiJson(r.text);
        if (!items.length) {
          $('#caiStatus', root).textContent = 'Nessuna struttura con afferenze/efferenze trovata in questi appunti.';
          btn.disabled = false;
          btn.textContent = `✨ Estrai (${picked.size})`;
          return;
        }
        drawPreview(secs, items);
      } catch (err) {
        $('#caiStatus', root).textContent = err.message || 'Errore durante l’estrazione AI.';
        btn.disabled = false;
        btn.textContent = `✨ Estrai (${picked.size})`;
      }
      return;
    }
    if (act === 'save-ai' && extracted) {
      const { secs, items, sel } = extracted;
      const secIds = secs.map(s => s.id);
      const nb = secs[0]?.notebookId || notebookId || '';
      const existingByName = new Map(connsAll().map(c => [foldAccents(c.name), c]));
      const recs = [];
      for (const i of sel) {
        const raw = items[i];
        const prev = existingByName.get(foldAccents(raw.name)) || null;
        recs.push(connNormRec({ ...raw, notebookId: prev?.notebookId || nb, secIds }, prev));
      }
      await DB.bulkPut('links', recs);
      recs.forEach(r => {
        const k = state.links.findIndex(x => x.id === r.id);
        if (k < 0) state.links.push(r); else state.links[k] = r;
      });
      scheduleSync();
      toast(`${recs.length} ${recs.length === 1 ? 'struttura salvata e collegata' : 'strutture salvate e collegate'}`);
      sh.close();
      route();
    }
  });

  drawPicker();
}

/* ---------- Conversione in Flashcard direzionali atomiche ---------- */

function connBuildFlashcards(c) {
  const cards = [];
  const add = (front, back) => cards.push({ front, back });

  (c.in || []).forEach(it => {
    const signTxt = CONN_SIGNS[it.sign]?.label || '';
    const front = `**${it.target} → ${c.name}**\n\nÈ un’afferenza o un’efferenza di **${c.name}**? Indica fascio, segno/neurotrasmettitore e ruolo funzionale.`;
    const lines = [
      `**Afferenza (IN)** di **${c.name}** (arriva da *${it.target}*)`,
      it.tract ? `- **Fascio/Via:** ${it.tract}` : '',
      (signTxt || it.nt) ? `- **Sinapsi:** ${[signTxt, it.nt].filter(Boolean).join(' · ')}` : '',
      it.fn ? `- **Funzione:** ${it.fn}` : ''
    ].filter(Boolean);
    add(front, lines.join('\n'));
  });

  (c.out || []).forEach(it => {
    const signTxt = CONN_SIGNS[it.sign]?.label || '';
    const front = `**${c.name} → ${it.target}**\n\nÈ un’afferenza o un’efferenza di **${c.name}**? Indica fascio, segno/neurotrasmettitore e ruolo funzionale.`;
    const lines = [
      `**Efferenza (OUT)** di **${c.name}** (proietta verso *${it.target}*)`,
      it.tract ? `- **Fascio/Via:** ${it.tract}` : '',
      (signTxt || it.nt) ? `- **Sinapsi:** ${[signTxt, it.nt].filter(Boolean).join(' · ')}` : '',
      it.fn ? `- **Funzione:** ${it.fn}` : ''
    ].filter(Boolean);
    add(front, lines.join('\n'));
  });

  // Carte extra di discriminazione per le connessioni invertite
  const st = connStats(c);
  st.invItems.forEach(w => {
    const dirLabel = w.dir === 'in'
      ? `**${w.item.target} → ${c.name}** (Afferenza IN)`
      : `**${c.name} → ${w.item.target}** (Efferenza OUT)`;
    const front = `**Discriminazione IN/OUT:** tra **${c.name}** e **${w.item.target}**, chi proietta a chi?`;
    const back = `${dirLabel}${w.item.tract ? `\n- Fascio: ${w.item.tract}` : ''}${w.item.fn ? `\n- Funzione: ${w.item.fn}` : ''}`;
    add(front, back);
  });

  return cards;
}

async function connExportCards(c) {
  let nbId = c.notebookId || (c.secIds && c.secIds[0] && secById(c.secIds[0])?.notebookId) || '';
  const nbs = state.notebooks.slice().sort((a, b) => String(a.name).localeCompare(String(b.name), 'it'));
  if (!nbId && nbs.length) nbId = nbs[0].id;
  if (!nbId) { toast('Crea prima almeno un notebook per salvare le flashcard', 'err'); return; }

  const draft = connBuildFlashcards(c);
  const existingFronts = new Set(state.cards.filter(x => x.notebookId === nbId).map(x => foldAccents(x.front)));
  const fresh = draft.filter(d => !existingFronts.has(foldAccents(d.front)));
  if (!fresh.length) {
    toast('Tutte le flashcard direzionali di questa struttura esistono già nel mazzo');
    return;
  }
  const secId = (c.secIds && c.secIds[0] && secById(c.secIds[0])) ? c.secIds[0] : null;
  const ok = await modal({
    title: `Creare ${fresh.length} flashcard direzionali?`,
    text: `Verranno aggiunte nel mazzo “${nbById(nbId)?.name || 'Notebook'}” (una carta atomica per connessione${connStats(c).invN ? ', più carte mirate sulle inversioni' : ''}).`,
    confirm: 'Crea flashcard'
  });
  if (!ok) return;
  const recs = fresh.map(d => newCard(nbId, { front: d.front, back: d.back, sectionId: secId }));
  await saveCards(recs);
  toast(`Create ${recs.length} flashcard direzionali`);
}

/* ---------- Importazione / Esportazione JSON e pacchetto esempio ---------- */

function connExport(list, filename = `strutture-in-out-${todayStr()}.json`) {
  if (!list.length) { toast('Niente da esportare'); return; }
  const pack = {
    type: CONN_PACK,
    version: 1,
    exported: new Date().toISOString(),
    items: list.map(c => ({
      id: c.packId || c.id,
      name: c.name,
      alt: c.alt || [],
      group: c.group || '',
      notes: c.notes || '',
      in: (c.in || []).map(({ id, target, tract, sign, nt, fn }) => ({ id, target, tract, sign, nt, fn })),
      out: (c.out || []).map(({ id, target, tract, sign, nt, fn }) => ({ id, target, tract, sign, nt, fn }))
    }))
  };
  const blob = new Blob([JSON.stringify(pack, null, 2)], { type: 'application/json' });
  downloadBlob(blob, filename);
  toast(`Esportate ${list.length} ${list.length === 1 ? 'struttura' : 'strutture'}`);
}

async function connImport() {
  const f = await choosePackFile();
  if (!f) return;
  let pack;
  try { pack = JSON.parse(await f.text()); } catch { toast('Il file JSON non è leggibile', 'err'); return; }
  if (!pack || pack.type !== CONN_PACK || !Array.isArray(pack.items) || !pack.items.length) {
    toast('Questo file non contiene schede Afferenze/Efferenze (nb-conn-pack)', 'err');
    return;
  }
  const items = pack.items.filter(it => it && it.name && ((Array.isArray(it.in) && it.in.length) || (Array.isArray(it.out) && it.out.length)));
  if (!items.length) { toast('Nessuna struttura valida nel file', 'err'); return; }

  const nbs = state.notebooks.slice().sort((a, b) => String(a.name).localeCompare(String(b.name), 'it'));
  const oldByPack = new Map(connsAll().filter(c => c.packId).map(c => [c.packId, c]));
  const oldByName = new Map(connsAll().map(c => [foldAccents(c.name), c]));
  const findPrev = it => (it.id && oldByPack.get(it.id)) || oldByName.get(foldAccents(it.name)) || null;
  const nUpd = items.filter(it => !!findPrev(it)).length;

  const choice = await new Promise(resolve => {
    const sh = openSheet(`
      <h2>Importa Afferenze &amp; Efferenze</h2>
      <p class="sheet-sub">${esc(pack.title || 'Pacchetto strutture')}: ${items.length} strutture${nUpd ? `, di cui ${nUpd} già presenti (aggiorno conservando storico e sezioni collegate)` : ''}.</p>
      <label class="field"><span>Materia (notebook)</span>
        <select class="input" id="ciNb"><option value="">Nessuna</option>${nbs.map(n => `<option value="${n.id}" ${connState.nb === n.id ? 'selected' : ''}>${esc(n.name)}</option>`).join('')}</select>
      </label>
      <div class="modal-actions">
        <button type="button" class="btn ghost" data-v="no">Annulla</button>
        <button type="button" class="btn primary" data-v="ok">Importa</button>
      </div>`, { label: 'Importa Afferenze ed Efferenze', onClose: v => resolve(v || null) });
    sh.el.addEventListener('click', e => {
      const b = e.target.closest('[data-v]');
      if (!b) return;
      sh.close(b.dataset.v === 'ok' ? { nb: $('#ciNb', sh.el).value } : null);
    });
  });
  if (!choice) return;

  const recs = items.map((it, idx) => {
    const prev = findPrev(it);
    return connNormRec({ ...it, notebookId: choice.nb || prev?.notebookId || '', order: prev?.order ?? idx }, prev);
  });
  await DB.bulkPut('links', recs);
  recs.forEach(r => {
    const i = state.links.findIndex(x => x.id === r.id);
    if (i < 0) state.links.push(r); else state.links[i] = r;
  });
  scheduleSync();
  if (choice.nb) connState.nb = choice.nb;
  toast(`${recs.length - nUpd} nuove${nUpd ? `, ${nUpd} aggiornate` : ''}`);
  go('#/conn');
}

async function connLoadDemo() {
  const demo = [
    {
      id: 'demo-stn',
      name: 'Nucleo subtalamico',
      alt: ['STN', 'Corpo di Luys'],
      group: 'Nuclei della base',
      notes: 'Unico nucleo intrinseco eccitatorio dei nuclei della base. Lesione: emiballismo controlaterale.',
      in: [
        { id: 'in1', target: 'Globo pallido esterno (GPe)', tract: 'Fascicolo subtalamico', sign: '-', nt: 'GABA', fn: 'Via indiretta: tiene frenato il STN' },
        { id: 'in2', target: 'Corteccia motoria e premotoria', tract: 'Via iperdiretta cortico-subtalamica', sign: '+', nt: 'Glutammato', fn: 'Freno rapido del movimento' }
      ],
      out: [
        { id: 'out1', target: 'Globo pallido interno (GPi)', tract: 'Fascicolo subtalamico', sign: '+', nt: 'Glutammato', fn: 'Via indiretta/iperdiretta: potenzia il freno sul talamo' },
        { id: 'out2', target: 'Sostanza nera pars reticulata (SNr)', tract: 'Fibre subtalamo-nigriche', sign: '+', nt: 'Glutammato', fn: 'Aumenta l’inibizione talamica' },
        { id: 'out3', target: 'Globo pallido esterno (GPe)', tract: 'Fascicolo subtalamico (reciproco)', sign: '+', nt: 'Glutammato', fn: 'Feedback eccitatorio sul GPe' }
      ]
    },
    {
      id: 'demo-gpi',
      name: 'Globo pallido interno (GPi)',
      alt: ['GPi'],
      group: 'Nuclei della base',
      notes: 'Principale stazione di uscita dei nuclei della base verso il talamo motorio (azione tonica inibitoria).',
      in: [
        { id: 'in1', target: 'Striato (via diretta, neuroni D1)', tract: 'Fibre striato-pallidali', sign: '-', nt: 'GABA + Sostanza P', fn: 'Inibisce il GPi → disinibisce il talamo e facilita il movimento' },
        { id: 'in2', target: 'Nucleo subtalamico (STN)', tract: 'Fascicolo subtalamico', sign: '+', nt: 'Glutammato', fn: 'Eccita il GPi → aumenta l’inibizione del talamo' },
        { id: 'in3', target: 'Globo pallido esterno (GPe)', tract: 'Fibre pallido-pallidali', sign: '-', nt: 'GABA', fn: 'Modulazione inibitoria diretta' }
      ],
      out: [
        { id: 'out1', target: 'Talamo (nuclei VA e VL)', tract: 'Ansa lenticolare e fascicolo lenticolare → fascicolo talamico', sign: '-', nt: 'GABA', fn: 'Controllo inibitorio tonico sulla corteccia motoria tramite il talamo' },
        { id: 'out2', target: 'Nucleo peduncolopontino', tract: 'Fibre pallido-tegmentali', sign: '-', nt: 'GABA', fn: 'Regolazione della postura e locomozione' }
      ]
    },
    {
      id: 'demo-dentato',
      name: 'Nucleo dentato',
      alt: ['Nucleo laterale del cervelletto'],
      group: 'Cervelletto',
      notes: 'Nucleo profondo del cerebrocervelletto (neocervelletto): pianificazione e coordinazione motoria fine.',
      in: [
        { id: 'in1', target: 'Corteccia cerebellare laterale (cellule di Purkinje)', tract: 'Fibre cortico-nucleari', sign: '-', nt: 'GABA', fn: 'Modulazione inibitoria del programma motorio elaborato dalla corteccia cerebellare' },
        { id: 'in2', target: 'Nuclei pontini (collaterali fibre muscoidi)', tract: 'Peduncolo cerebellare medio', sign: '+', nt: 'Glutammato', fn: 'Copia efferente cortico-ponto-cerebellare' },
        { id: 'in3', target: 'Oliva inferiore (collaterali fibre rampicanti)', tract: 'Peduncolo cerebellare inferiore', sign: '+', nt: 'Glutammato', fn: 'Segnale di errore motorio' }
      ],
      out: [
        { id: 'out1', target: 'Talamo controlaterale (nucleo VL)', tract: 'Peduncolo cerebellare superiore (decussazione nel mesencefalo)', sign: '+', nt: 'Glutammato', fn: 'Via dentato-talamo-corticale per la pianificazione motoria' },
        { id: 'out2', target: 'Nucleo rosso controlaterale (parte parvocellulare)', tract: 'Peduncolo cerebellare superiore', sign: '+', nt: 'Glutammato', fn: 'Chiude il triangolo di Guillain-Mollaret verso l’oliva inferiore' }
      ]
    }
  ];
  const recs = demo.map((d, i) => connNormRec({ ...d, notebookId: connState.nb || '', order: i }));
  await DB.bulkPut('links', recs);
  recs.forEach(r => state.links.push(r));
  scheduleSync();
  toast('Caricate 3 strutture di esempio');
  route();
}
