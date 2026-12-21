'use strict';
(self.NB_FILE_VER = self.NB_FILE_VER || {})['04-pdf.js'] = '5.32';
/* StudyHub Notebook — 04-pdf.js
   Lettore e libreria dei PDF.
   I moduli si caricano in ordine (vedi index.html) e condividono le stesse variabili globali. */

/* =====================================================================
   v3.7: lettore PDF con evidenziatore, sottolineatura, penna, note,
   segnalibri, ricerca, miniature e pannello “Trascina” per le flashcard.
   Il file del PDF resta su questo dispositivo (archivio pdfblobs); le
   annotazioni stanno nel record del PDF (archivio pdfs).
   ===================================================================== */
// v4.41: Palette unificata da 01-base.js (Stabilo Boss Pastello per primi, seguiti dai classici)
const PDF_PASTEL_KEYS = HL_PASTEL_KEYS;
const PDF_PASTEL_INKS = HL_PASTEL_HEX;
const PDF_COLORS = HL_COLORS.map(c => [c.key, c.hex, c.dark, c.name]);
const PDF_TOOLS = [
  ['select', 'Seleziona', '<svg viewBox="0 0 24 24"><path d="M5 3l14 8-6 2-3 6z"/></svg>', 'Seleziona il testo'],
  ['hl', 'Evidenzia', '<svg viewBox="0 0 24 24"><path d="M4 20h7M14 4l6 6-8 8H6v-6z"/></svg>', 'Evidenzia: seleziona il testo e si colora da solo. Nelle pagine scansionate trascina un riquadro'],
  ['ul', 'Sottolinea', '<svg viewBox="0 0 24 24"><path d="M7 4v6a5 5 0 0 0 10 0V4M5 20h14"/></svg>', 'Sottolinea il testo che selezioni'],
  ['st', 'Barra', '<svg viewBox="0 0 24 24"><path d="M4 12h16M8 6a4 3 0 0 1 8 0M16 18a4 3 0 0 1-8 0"/></svg>', 'Barra il testo che selezioni'],
  ['pen', 'Penna', '<svg viewBox="0 0 24 24"><path d="M4 20l4-1 11-11-3-3L5 16z"/></svg>', 'Scrivi e disegna a mano'],
  ['shape', 'Forme', '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="10" height="10" rx="1"/><circle cx="16" cy="16" r="5"/></svg>', 'Rettangoli, cerchi, frecce e linee'],
  ['text', 'Testo', '<svg viewBox="0 0 24 24"><path d="M5 5h14M12 5v14M9 19h6"/></svg>', 'Scrivi un testo sulla pagina'],
  ['note', 'Nota', '<svg viewBox="0 0 24 24"><path d="M5 4h14v12l-5 5H5z"/><path d="M14 21v-5h5"/></svg>', 'Una nota dove tocchi'],
  ['occ', 'Occludi', '<svg viewBox="0 0 24 24"><rect x="3" y="7" width="18" height="10" rx="2"/><path d="M8 12h8"/></svg>', 'Copri etichette e valori per ripassarli'],
  ['crop', 'Ritaglia', '<svg viewBox="0 0 24 24"><path d="M6 2v14a2 2 0 0 0 2 2h14"/><path d="M18 22V8a2 2 0 0 0-2-2H2"/></svg>', 'Trascina un riquadro su un’immagine o uno schema: lo salvi nell’atlante, in una sezione o come file'],
  ['eraser', 'Gomma', '<svg viewBox="0 0 24 24"><path d="M16 3l5 5-11 11H5l-2-2z"/><path d="M9 21h12"/></svg>', 'Cancella annotazioni']
];
function shapeSvg(a, live = false) {
  const [x1, y1, x2, y2] = a.box;
  const st = `stroke="${esc(a.color)}" stroke-width="${a.w}" fill="none" stroke-linecap="round" stroke-linejoin="round"`;
  const id = live ? '' : ` data-id="${a.id}"`;
  if (a.kind === 'ellipse') return `<ellipse class="ann-shape"${id} cx="${(x1 + x2) / 2}" cy="${(y1 + y2) / 2}" rx="${Math.abs(x2 - x1) / 2}" ry="${Math.abs(y2 - y1) / 2}" ${st}/>`;
  if (a.kind === 'line' || a.kind === 'arrow') {
    let head = '';
    if (a.kind === 'arrow') {
      const ang = Math.atan2(y2 - y1, x2 - x1);
      const L = 6 + a.w * 2;
      const p = k => `${(x2 - L * Math.cos(ang + k)).toFixed(2)} ${(y2 - L * Math.sin(ang + k)).toFixed(2)}`;
      head = ` M${p(0.45)} L${x2} ${y2} L${p(-0.45)}`;
    }
    return `<path class="ann-shape"${id} d="M${x1} ${y1} L${x2} ${y2}${head}" ${st}/>`;
  }
  return `<rect class="ann-shape"${id} x="${Math.min(x1, x2)}" y="${Math.min(y1, y2)}" width="${Math.abs(x2 - x1)}" height="${Math.abs(y2 - y1)}" rx="2" ${st}/>`;
}
const PEN_INKS = [
  ...HL_PASTEL_COLORS.map(c => [c.hex, c.name]),
  ['#111111', 'Nero'],
  ['#1d4ed8', 'Blu'],
  ['#dc2626', 'Rosso'],
  ['#15803d', 'Verde']
];
const pdfCol = (k, i = 1) => (PDF_COLORS.find(c => c[0] === k) || PDF_COLORS[0])[i];
const pdfById = id => state.pdfs.find(p => p.id === id);

/* ---------- v4.63: le annotazioni dentro i ritagli ----------
   Il disegno delle annotazioni (evidenziazioni, sottolineature, penna, forme, testo) come
   SVG: lo usa la pagina del lettore e, quando ritagli una figura, anche l’immagine. */
const pdfUlH = sz => Math.max(1.6, +((sz?.width || 595) / 360).toFixed(2));
function pdfAnnMarkup(anns, sz) {
  const ulH = pdfUlH(sz);
  return anns.map(a => {
    if (a.type === 'hl') return `<g class="ann-hl${PDF_PASTEL_KEYS.has(a.color) ? ' pastel' : ''}" data-id="${a.id}">${a.rects.map(r => `<rect x="${r[0]}" y="${r[1]}" width="${r[2]}" height="${r[3]}" rx="1.5" fill="${pdfCol(a.color)}"/>`).join('')}</g>`;
    if (a.type === 'ul') return `<g class="ann-ul" data-id="${a.id}">${a.rects.map(r => `<rect x="${r[0]}" y="${(r[1] + r[3] - ulH).toFixed(2)}" width="${r[2]}" height="${ulH}" rx="${(ulH * 0.4).toFixed(2)}" fill="${pdfCol(a.color, 2)}"/>`).join('')}</g>`;
    if (a.type === 'ink') return `<path class="ann-ink ${inkIsMarker(a) ? `marker${PDF_PASTEL_INKS.has((a.color || '').toLowerCase()) ? ' pastel' : ''}` : ''}" data-id="${a.id}" d="${inkPath(a.pts)}" stroke="${esc(a.color)}" stroke-width="${a.w}"/>`;
    if (a.type === 'st') return `<g class="ann-ul" data-id="${a.id}">${a.rects.map(r => `<rect x="${r[0]}" y="${(r[1] + r[3] * 0.52 - ulH / 2).toFixed(2)}" width="${r[2]}" height="${ulH}" rx="${(ulH * 0.4).toFixed(2)}" fill="${pdfCol(a.color, 2)}"/>`).join('')}</g>`;
    if (a.type === 'shape') return shapeSvg(a);
    if (a.type === 'text') return `<g class="ann-text" data-id="${a.id}">${String(a.text).split('\n').map((l, k) => `<text x="${a.x}" y="${(a.y + (k + 1) * a.fs * 1.25).toFixed(2)}" font-size="${a.fs}" fill="${esc(a.color)}">${esc(l)}</text>`).join('')}</g>`;
    return '';
  }).join('');
}
const PDF_DRAWN_TYPES = new Set(['hl', 'ul', 'ink', 'st', 'shape', 'text']);
// il riquadro occupato da un’annotazione, in unità della pagina
function pdfAnnBox(a) {
  if (a.rects && a.rects.length) {
    const xs = a.rects.flatMap(r => [r[0], r[0] + r[2]]), ys = a.rects.flatMap(r => [r[1], r[1] + r[3]]);
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  }
  if (a.pts && a.pts.length) {
    const xs = a.pts.map(p => p[0]), ys = a.pts.map(p => p[1]);
    const w = (a.w || 2) / 2;
    return [Math.min(...xs) - w, Math.min(...ys) - w, Math.max(...xs) + w, Math.max(...ys) + w];
  }
  if (a.box) { const [x1, y1, x2, y2] = a.box; return [Math.min(x1, x2), Math.min(y1, y2), Math.max(x1, x2), Math.max(y1, y2)]; }
  if (a.type === 'text') {
    const lines = String(a.text || '').split('\n');
    const long = Math.max(1, ...lines.map(l => l.length));
    return [a.x, a.y, a.x + long * a.fs * 0.6, a.y + lines.length * a.fs * 1.25];
  }
  return null;
}
// le annotazioni disegnate che cadono dentro (anche in parte) il riquadro relativo { x, y, w, h }
function pdfAnnsIn(meta, page, box, sz) {
  if (!meta || !Array.isArray(meta.annots)) return [];
  const bx = [box.x * sz.width, box.y * sz.height, (box.x + box.w) * sz.width, (box.y + box.h) * sz.height];
  return meta.annots.filter(a => {
    if (a.page !== page || !PDF_DRAWN_TYPES.has(a.type)) return false;
    const b = pdfAnnBox(a);
    return b && b[0] < bx[2] && b[2] > bx[0] && b[1] < bx[3] && b[3] > bx[1];
  });
}
// disegna le annotazioni della pagina sulla tela della pagina intera (stessa resa del lettore)
async function paintPdfAnns(ctx, anns, sz, W, H) {
  if (!anns.length) return;
  const css = '.ann-hl rect{opacity:.55}.ann-hl.pastel rect{opacity:.78}.ann-ink{fill:none;stroke-linecap:round;stroke-linejoin:round}.ann-ink.marker{opacity:.4;stroke-linecap:square}.ann-ink.marker.pastel{opacity:.68}.ann-text text{font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;font-weight:600}';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${sz.width} ${sz.height}" preserveAspectRatio="none"><style>${css}</style>${pdfAnnMarkup(anns, sz)}</svg>`;
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.drawImage(img, 0, 0, W, H);
    ctx.restore();
  } finally { URL.revokeObjectURL(url); }
}
// con o senza annotazioni? Lo chiede solo se nel riquadro ce ne sono. null = annullato
async function askCropAnnots(meta, page, box, sz) {
  const n = pdfAnnsIn(meta, page, box, sz).length;
  if (!n) return false;
  const k = await actionSheet(`Nel riquadro ${n === 1 ? 'c’è 1 tua annotazione' : `ci sono ${n} tue annotazioni`}`, [
    { key: 'with', label: '🖍 Con le annotazioni (evidenziazioni, penna, forme, testo)' },
    { key: 'without', label: 'Senza annotazioni (la pagina pulita)' }
  ]);
  if (!k) return null;
  return k === 'with';
}
const pdfsOf = secId => state.pdfs.filter(p => p.sectionId === secId).sort((a, b) => a.created - b.created);
const SVG_NS = 'http://www.w3.org/2000/svg';
const ICON_BM = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12v18l-6-4.5L6 21z"/></svg>';
const ICON_PANEL = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M15 4v16"/></svg>';

async function savePdfMeta(meta) {
  meta.updated = Date.now();
  await DB.put('pdfs', meta);
  const i = state.pdfs.findIndex(x => x.id === meta.id);
  if (i < 0) state.pdfs.push(meta); else state.pdfs[i] = meta;
  scheduleSync();
}
async function deletePdf(id) {
  const meta = pdfById(id);
  if (meta) await removeRecords([{ store: 'pdfs', rec: meta }]);
  await DB.removeMany([['pdfblobs', id]]);
  localPdfIds.delete(id);
  await dropPdfText([id]);
  await pdfOcrDrop(id, { sync: true });
}
function choosePdfFile() {
  return new Promise(resolve => {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = 'application/pdf,.pdf';
    inp.addEventListener('change', () => resolve(inp.files && inp.files[0] ? inp.files[0] : null), { once: true });
    inp.click();
  });
}
// target: una sezione oppure { notebookId, sectionId } (sectionId vuoto = PDF di tutto il notebook)
async function storePdfFile(file, target) {
  const sec = target && 'md' in target ? target : null;
  const notebookId = sec ? sec.notebookId : target.notebookId;
  const sectionId = sec ? sec.id : (target.sectionId || null);
  await ensurePdfJs();
  let pages;
  try {
    const doc = await window.pdfjsLib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
    pages = doc.numPages;
    doc.destroy();
  } catch (e) {
    throw new Error(e && e.name === 'PasswordException' ? 'Il PDF è protetto da password.' : 'Non riesco ad aprire questo PDF.');
  }
  const now = Date.now();
  const meta = {
    id: uid(), notebookId, sectionId,
    name: (file.name || 'Documento').replace(/\.pdf$/i, ''), size: file.size || 0, pages,
    annots: [], bookmarks: [], drafts: [], lastPage: 1, zoom: 1, uploaded: false, created: now, updated: now
  };
  await DB.put('pdfblobs', { id: meta.id, blob: file });
  localPdfIds.add(meta.id);
  await savePdfMeta(meta);
  setTimeout(() => PdfCloud.uploadPending(), 300);
  setTimeout(() => PdfIndex.run(), 1500);
  return meta;
}
const fmtSize = b => (b > 1048576 ? `${(b / 1048576).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(b / 1024))} kB`);

/* Scheda "PDF" della sezione */
// Livello di testo: compatibile con pdf.js 3 (renderTextLayer) e successivi (TextLayer)
async function renderTextLayerCompat(textContent, container, viewport) {
  const L = window.pdfjsLib;
  container.style.setProperty('--scale-factor', viewport.scale);
  container.style.setProperty('--user-unit', 1);
  container.style.setProperty('--total-scale-factor', viewport.scale);
  if (L.TextLayer) {
    await new L.TextLayer({ textContentSource: textContent, container, viewport }).render();
  } else {
    await L.renderTextLayer({ textContentSource: textContent, container, viewport, textDivs: [] }).promise;
  }
}

// Unisce i rettangoli della selezione riga per riga
function mergeRects(list) {
  const rs = list.map(r => [...r]).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  const out = [];
  for (const r of rs) {
    const last = out.find(o => {
      const top = Math.max(o[1], r[1]);
      const bot = Math.min(o[1] + o[3], r[1] + r[3]);
      const sameLine = bot - top > Math.min(o[3], r[3]) * 0.5;
      const near = r[0] <= o[0] + o[2] + 4 && r[0] + r[2] >= o[0] - 4;
      return sameLine && near;
    });
    if (last) {
      const x1 = Math.min(last[0], r[0]);
      const y1 = Math.min(last[1], r[1]);
      const x2 = Math.max(last[0] + last[2], r[0] + r[2]);
      const y2 = Math.max(last[1] + last[3], r[1] + r[3]);
      last.splice(0, 4, x1, y1, x2 - x1, y2 - y1);
    } else out.push(r);
  }
  return out.map(r => r.map(v => +v.toFixed(2)));
}
const inkPath = pts => {
  if (!pts.length) return '';
  if (pts.length === 1) return `M${pts[0][0]} ${pts[0][1]}l0.01 0`;
  let d = `M${pts[0][0]} ${pts[0][1]}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = ((pts[i][0] + pts[i + 1][0]) / 2).toFixed(2);
    const my = ((pts[i][1] + pts[i + 1][1]) / 2).toFixed(2);
    d += `Q${pts[i][0]} ${pts[i][1]} ${mx} ${my}`;
  }
  const l = pts[pts.length - 1];
  return `${d}L${l[0]} ${l[1]}`;
};

/* =====================================================================
   v5.13: ricerca avanzata nei PDF (come nei lettori PDF completi)
   - più parole insieme: tutte sulla stessa pagina, oppure una qualsiasi
   - "frase esatta" tra virgolette, -parola per escludere, cuor* per l’inizio di parola,
     vago | glossofaringeo (oppure vago OR glossofaringeo) per l’una o l’altra
   - parola intera, maiuscole/minuscole, parole vicine (entro N parole)
   - accenti ignorati e parole spezzate a capo col trattino ricomposte
   Ogni gruppo di parole ha il suo colore, nei risultati e sulle pagine.
   ===================================================================== */
const PdfFind = {
  foldCh(c, cs) {
    let f = c.normalize('NFD').replace(/[̀-ͯ]/g, '');
    if (f.length !== 1) f = c;
    if (!cs) { const l = f.toLowerCase(); if (l.length === 1) f = l; }
    return f;
  },
  // testo normalizzato + per ogni carattere la sua posizione nel testo originale
  norm(text, cs = false) {
    const t = String(text || '');
    let s = '';
    const map = [];
    for (let i = 0; i < t.length; i++) {
      const c = t[i];
      // “tem-⏎porale” → “temporale” (solo se dopo l’a capo la parola continua in minuscolo)
      if ((c === '-' || c === '­') && i > 0 && /\p{L}/u.test(t[i - 1])) {
        let j = i + 1;
        while (j < t.length && (t[j] === ' ' || t[j] === '\t')) j++;
        if (t[j] === '\n') {
          j++;
          while (j < t.length && /\s/.test(t[j])) j++;
          if (j < t.length && /\p{Ll}/u.test(t[j])) { i = j - 1; continue; }
        }
        if (c === '­') continue;
      }
      if (/\s/.test(c)) { if (!s || s.endsWith(' ')) continue; s += ' '; map.push(i); continue; }
      s += this.foldCh(c, cs);
      map.push(i);
    }
    map.push(t.length);
    return { s, map };
  },
  // dalla riga scritta ai gruppi di termini
  parse(raw, { mode = 'all', whole = false, cs = false, near = 0 } = {}) {
    const q = String(raw || '').trim();
    const groups = [], excl = [];
    if (!q) return null;
    if (mode === 'phrase') {
      const t = q.replace(/^"|"$/g, '').trim();
      if (t.length >= 1) groups.push([t]);
    } else {
      const toks = [];
      for (const m of q.matchAll(/(-?)"([^"]+)"|(\S+)/g)) {
        if (m[2] !== undefined) toks.push({ neg: !!m[1], t: m[2].trim(), phrase: true });
        else toks.push({ neg: false, t: m[3], phrase: false });
      }
      let joinNext = false;
      for (const tk of toks) {
        if (!tk.phrase && (tk.t === 'OR' || tk.t === '|' || tk.t.toLowerCase() === 'oppure')) { joinNext = groups.length > 0; continue; }
        let neg = tk.neg, t = tk.t;
        if (!tk.phrase && t.length > 1 && t[0] === '-') { neg = true; t = t.slice(1); }
        const alts = (tk.phrase ? [t] : t.split('|')).map(x => x.trim()).filter(Boolean);
        if (!alts.length) continue;
        if (neg) { excl.push(...alts); continue; }
        if (joinNext && groups.length) groups[groups.length - 1].push(...alts); else groups.push(alts);
        joinNext = false;
      }
    }
    if (!groups.length) return null;
    const mk = t => this.termRe(t, { whole, cs });
    return { raw: q, mode, whole, cs, near: +near || 0, groups: groups.map(a => ({ alts: a, res: a.map(mk).filter(Boolean) })).filter(g => g.res.length), excl: excl.map(mk).filter(Boolean), label: groups.map(a => a.join(' | ')) };
  },
  termRe(t, { whole = false, cs = false } = {}) {
    const src = this.norm(t, cs).s.trim();
    if (!src || !/[\p{L}\p{N}]/u.test(src)) return null;
    const body = [...src].map(ch => (ch === '*' ? '[\\p{L}\\p{N}]*' : ch === '?' ? '[\\p{L}\\p{N}]' : ch === ' ' ? ' ?' : ch.replace(/[.+^${}()|[\]\\\/-]/g, '\\$&'))).join('');
    const wild = /[*?]/.test(src);
    try { return new RegExp(`${whole || wild ? '(?<![\\p{L}\\p{N}])' : ''}${body}${whole ? '(?![\\p{L}\\p{N}])' : ''}`, 'gu'); } catch { return null; }
  },
  // i risultati in un testo: [{ s, e, g }] con le posizioni del testo originale
  run(text, Q, normed = null) {
    if (!Q) return [];
    const { s, map } = normed || this.norm(text, Q.cs);
    for (const re of Q.excl) { re.lastIndex = 0; if (re.test(s)) return []; }
    let hits = [];
    Q.groups.forEach((g, gi) => g.res.forEach(re => {
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(s))) {
        if (!m[0].length) { re.lastIndex++; continue; }
        hits.push({ ns: m.index, ne: m.index + m[0].length, g: gi });
        if (hits.length > 4000) break;
      }
    }));
    if (!hits.length) return [];
    const need = Q.groups.length;
    if (Q.mode !== 'any' && need > 1 && new Set(hits.map(h => h.g)).size < need) return [];
    // parole vicine: tengo solo i risultati dentro una finestra di N parole che contiene tutti i gruppi
    if (Q.near > 0 && Q.mode !== 'any' && need > 1) {
      const wAt = new Int32Array(s.length + 1);
      for (let i = 0, w = 0; i < s.length; i++) { wAt[i] = w; if (s[i] === ' ') w++; }
      hits.forEach(h => { h.w = wAt[h.ns]; });
      hits.sort((a, b) => a.w - b.w || a.ns - b.ns);
      const keep = new Set();
      const cnt = new Map();
      let lo = 0;
      for (let hi = 0; hi < hits.length; hi++) {
        cnt.set(hits[hi].g, (cnt.get(hits[hi].g) || 0) + 1);
        while (hits[hi].w - hits[lo].w > Q.near) { const g = hits[lo].g; cnt.set(g, cnt.get(g) - 1); if (!cnt.get(g)) cnt.delete(g); lo++; }
        if (cnt.size === need) for (let k = lo; k <= hi; k++) keep.add(hits[k]);
      }
      hits = hits.filter(h => keep.has(h));
      if (!hits.length) return [];
    }
    // in ordine, senza sovrapposizioni (vince il più lungo)
    hits.sort((a, b) => a.ns - b.ns || (b.ne - b.ns) - (a.ne - a.ns));
    const out = [];
    for (const h of hits) { const last = out[out.length - 1]; if (last && h.ns < last.ne) continue; out.push(h); }
    return out.map(h => ({ s: map[h.ns], e: map[h.ne - 1] + 1, g: h.g }));
  },
  // un pezzo di testo intorno a un risultato, con tutti i risultati vicini colorati
  snippet(text, hits, k, len = 60) {
    const t = String(text || '');
    const h = hits[k];
    const a = Math.max(0, h.s - len), b = Math.min(t.length, h.e + len);
    let out = '', p = a;
    hits.filter(x => x.s >= a && x.e <= b).forEach(x => {
      out += esc(t.slice(p, x.s)) + `<mark class="hit hg${x.g % 5}">${esc(t.slice(x.s, x.e))}</mark>`;
      p = x.e;
    });
    out += esc(t.slice(p, b));
    return `${a ? '…' : ''}${out.replace(/\s+/g, ' ')}${b < t.length ? '…' : ''}`;
  }
};

// i risultati sulla pagina: segno le parole trovate dentro il livello di testo (colore per gruppo);
// restituisce il segno del risultato “corrente” (il k-esimo della pagina), per portarlo in vista
function pdfMarkLayer(tl, Q, curK = -1) {
  if (!tl) return null;
  tl.querySelectorAll('mark.pdf-term').forEach(m => m.replaceWith(document.createTextNode(m.textContent)));
  tl.querySelectorAll('span').forEach(sp => sp.normalize());
  if (!Q) return null;
  const parts = [];
  let text = '';
  tl.querySelectorAll('span, br').forEach(el => {
    if (el.nodeName === 'BR') { text += '\n'; return; }
    if (el.childNodes.length !== 1 || el.firstChild.nodeType !== 3) return;
    const node = el.firstChild;
    if (!node.nodeValue) return;
    if (text && !/\s$/.test(text) && !/^\s/.test(node.nodeValue)) text += ' ';
    parts.push({ node, start: text.length, end: text.length + node.nodeValue.length });
    text += node.nodeValue;
  });
  const hits = PdfFind.run(text, Q);
  if (!hits.length) return null;
  const k = curK >= 0 ? Math.min(curK, hits.length - 1) : -1;
  let curEl = null;
  for (const pt of parts) {
    const local = [];
    hits.forEach((h, i) => { const a = Math.max(h.s, pt.start), b = Math.min(h.e, pt.end); if (a < b) local.push({ a: a - pt.start, b: b - pt.start, g: h.g, cur: i === k }); });
    if (!local.length) continue;
    const v = pt.node.nodeValue;
    const frag = document.createDocumentFragment();
    let p = 0;
    local.forEach(x => {
      if (x.a > p) frag.append(v.slice(p, x.a));
      const m = document.createElement('mark');
      m.className = `pdf-term hg${x.g % 5}${x.cur ? ' cur' : ''}`;
      m.textContent = v.slice(x.a, x.b);
      if (x.cur && !curEl) curEl = m;
      frag.append(m);
      p = x.b;
    });
    if (p < v.length) frag.append(v.slice(p));
    pt.node.replaceWith(frag);
  }
  return curEl;
}
let pdfPendingFind = null;

function viewPdf(id, pageParam, modeParam = '') {
  const meta = pdfById(id);
  if (!meta) return notFound('Questo PDF');
  meta.annots = meta.annots || [];
  meta.bookmarks = meta.bookmarks || [];
  meta.drafts = meta.drafts || [];
  const sec = secById(meta.sectionId);
  const back = sec ? `#/pdfs/${sec.id}` : nbById(meta.notebookId) ? `#/pdfs/nb/${meta.notebookId}` : '#/pdfs';
  const panelTabs = [['pages', 'Pagine'], ['marks', 'Segnalibri'], ['figs', 'Figure'], ['notes', 'Note'], ['search', 'Cerca'], ['drag', 'Trascina']];
  setView(`
    <div class="pdf-app" id="pdfApp">
      <header class="pdf-bar">
        <a class="btn ghost sm pdf-back" href="${back}" aria-label="Torna alla sezione">‹</a>
        <div class="pdf-title"><b>${esc(meta.name)}</b><small>${esc(sec ? sec.title : nbById(meta.notebookId)?.name || '')}</small></div>
        <label class="pdf-pageno"><span class="sr-only">Pagina</span><input class="input" id="pdfPage" type="number" inputmode="numeric" min="1" max="${meta.pages}" value="1"><span>/ ${meta.pages}</span></label>
        <button class="btn sm ghost pdf-hist-btn" type="button" data-pdf="hist-back" hidden title="Torna dov’eri prima del salto (Alt+←)">↩<span></span></button>
        <button class="btn sm ghost pdf-find-btn" type="button" data-pdf="find" title="Cerca nel PDF (Ctrl+F)">🔍<span>Cerca</span></button>
        <button class="btn sm pdf-bm-btn" type="button" data-pdf="bookmark" aria-pressed="false" title="Segnalibro su questa pagina (B)">${ICON_BM}<span>Segnalibro</span></button>
        <a class="btn sm ghost pdf-split-btn" href="#/split" title="Apri di fianco una sezione o un altro PDF">⇆<span>Affianca</span></a>
        <button class="btn sm ghost pdf-drag-btn" type="button" data-pdf="drag" title="Apri subito il pannello Trascina per creare flashcard dai brani del PDF">🧲<span>Trascina${meta.drafts.length ? ` (${meta.drafts.length})` : ''}</span></button>
        <button class="btn sm ghost pdf-panel-btn" type="button" data-pdf="panel" aria-expanded="false" title="Pannello laterale">${ICON_PANEL}<span>Pannello</span></button>
      </header>
      <div class="pdf-tools" role="toolbar" aria-label="Strumenti">
        <div class="pdf-toolset" role="radiogroup" aria-label="Strumento">
          ${PDF_TOOLS.map(([k, label, icon, tip]) => `<button type="button" class="pdf-tool" data-tool="${k}" role="radio" title="${esc(tip)}">${icon}<span>${label}</span></button>`).join('')}
        </div>
        <span class="pdf-pen-opts" hidden>
          <span class="pdf-hl-colors">${PDF_COLORS.map(([k]) => `<button type="button" class="rt-dot pdf-hl-dot" data-hlc="${k}" style="--dot:${pdfCol(k)}" aria-label="${esc(pdfColLabel(k))}" title="${esc(pdfColLabel(k))}"></button>`).join('')}<button type="button" class="pdf-hl-meaning" data-pdf="legend" title="Legenda dei colori: tocca per dare un significato a ogni colore"></button></span>
          <span class="pdf-ink-colors">${PEN_INKS.map(([c, n]) => `<button type="button" class="rt-dot ink-dot" data-ink="${c}" style="--ink:${c}" aria-label="Colore ${n.toLowerCase()}" title="${n}"></button>`).join('')}</span>
          <span class="pdf-shape-kinds">${[['rect', '▭', 'Rettangolo'], ['ellipse', '◯', 'Ellisse'], ['arrow', '➝', 'Freccia'], ['line', '╱', 'Linea']].map(([k, s, n]) => `<button type="button" class="btn sm ghost" data-shape="${k}" aria-label="${n}" title="${n}">${s}</button>`).join('')}</span>
          <select class="input pdf-pen-size" aria-label="Spessore"><option value="1.2">Fine</option><option value="2">Media</option><option value="3.4">Spessa</option><option value="9">Evidenziatore</option></select>
        </span>
        <span class="pdf-zoom">
          <button type="button" class="btn sm ghost" data-pdf="zoom-" aria-label="Riduci">−</button>
          <button type="button" class="btn sm ghost" data-pdf="zoom-fit" id="pdfZoom" title="Adatta alla larghezza">100%</button>
          <button type="button" class="btn sm ghost" data-pdf="zoom+" aria-label="Ingrandisci">+</button>
          <button type="button" class="btn sm ghost" data-pdf="fit-page" title="Pagina intera">⤢</button>
        </span>
        ${EMBED ? '' : '<button type="button" class="btn sm ghost" data-pdf="pad" title="Blocco note a mano accanto al PDF">✎ Blocco note</button>'}
        <button type="button" class="btn sm ghost pdf-night-btn" data-pdf="night" aria-pressed="false" title="Pagine scure per leggere la sera">Notte</button>
        ${typeof FullScreen !== 'undefined' && FullScreen.supported() && !EMBED ? '<button type="button" class="btn sm ghost" data-pdf="fs" title="Schermo intero, per leggere senza barre">⛶</button>' : ''}
        <button type="button" class="btn sm ghost pdf-listen-btn" data-pdf="listen" aria-pressed="false" title="Ascolta il PDF ad alta voce da questa pagina">🔊<span>Ascolta</span></button>
        <button type="button" class="btn sm ghost" data-pdf="more" title="Appunti dalle evidenziazioni, legenda dei colori, fogli per appunti, PDF annotato">Altro ▾</button>
        <button type="button" class="btn sm occ-quiz-btn" data-pdf="occ-quiz" aria-pressed="false" hidden>Ripassa le occlusioni</button>
        <button type="button" class="btn sm ghost" data-pdf="undo" title="Annulla l’ultima annotazione (Ctrl+Z)">Annulla</button>
      </div>
      <div class="pdf-main">
        <div class="pdf-findbar" id="pdfFindBar" hidden role="search">
          <input class="input" id="pfBarQ" type="search" placeholder="Cerca nel PDF" aria-label="Cerca nel PDF" enterkeyhint="search">
          <button type="button" class="btn sm ghost" data-pfb="prev" aria-label="Risultato precedente" title="Precedente (Maiusc+Invio)">▲</button>
          <button type="button" class="btn sm ghost" data-pfb="next" aria-label="Risultato successivo" title="Successivo (Invio)">▼</button>
          <span class="pf-count" aria-live="polite"></span>
          <button type="button" class="btn sm ghost" data-pfb="opts" title="Opzioni (tutte le parole, frase esatta, parole vicine…) e tutti i risultati">⚙</button>
          <button type="button" class="btn sm ghost" data-pfb="close" aria-label="Chiudi la ricerca">✕</button>
        </div>
        <div class="pdf-scroll" id="pdfScroll" tabindex="-1"><div class="pdf-pages${S().pdfTwo ? ' two' : ''}" id="pdfPages"><p class="hint pdf-loading">Apro il PDF…</p></div></div>
        <aside class="pdf-panel" id="pdfPanel" hidden aria-label="Pannello del PDF">
          <div class="pdf-tabs" role="tablist">
            ${panelTabs.map(([k, l]) => `<button type="button" role="tab" data-ptab="${k}">${l}</button>`).join('')}
            <button type="button" class="btn sm ghost pdf-panel-x" data-pdf="panel" aria-label="Chiudi il pannello">✕</button>
          </div>
          <div class="pdf-panel-body" id="pdfPanelBody"></div>
        </aside>
      </div>
    </div>`);

  const app = $('#pdfApp');
  const scroller = $('#pdfScroll');
  const pagesEl = $('#pdfPages');
  const panel = $('#pdfPanel');
  const panelBody = $('#pdfPanelBody');
  document.documentElement.classList.add('pdf-open');
  const R = {
    doc: null, base: null, sizes: [], scale: 1, zoom: meta.zoom || 1, cur: 1,
    occQuiz: false, occOpen: new Set(), shape: S().pdfShape || 'rect',
    tool: 'select', color: S().pdfColor || 'c', ink: S().pdfInk || '#1d4ed8', inkW: +(S().pdfInkW || 2),
    undo: [], rendered: new Map(), textCache: new Map(), hit: null, penSeen: false,
    destroyed: false, tab: S().pdfPanel || '', searchToken: 0, outline: null, thumbIo: null,
    find: null, findOpen: false, hist: { back: [], fwd: [] }, two: !!S().pdfTwo, nf: { type: '', color: '', q: '' }
  };

  // ---------- salvataggio
  let saveTimer = null;
  const saveSoon = () => { clearTimeout(saveTimer); saveTimer = setTimeout(() => savePdfMeta(meta), 700); };
  const saveNow = () => { if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; savePdfMeta(meta); } };

  // ---------- geometria delle pagine
  const pageEl = n => pagesEl.querySelector(`.pdf-page[data-p="${n}"]`);
  const sizeOf = n => R.sizes[n] || R.sizes[Math.floor(n)] || R.base;
  // v4.01: lo spessore scelto vale per quello che vedi sullo schermo. Sulla pagina viene diviso
  // per l’ingrandimento con cui la stai guardando (zoom e larghezza della finestra insieme), come
  // la grafia, che a schermo scrivi sempre della stessa grandezza: così il tratto resta uguale
  // anche cambiando zoom, ruotando il tablet o aprendo il pannello di fianco.
  const inkWNow = (w = R.inkW) => +(w / (R.scale || fitScale() * (R.zoom || 1) || 1)).toFixed(3);
  const ulHOf = sz => Math.max(1.6, +((sz?.width || 595) / 360).toFixed(2));
  const textFsOf = sz => Math.max(11, Math.round((sz?.width || 595) / 54));
  const minBandOf = sz => Math.max(12, +((sz?.height || 842) / 65).toFixed(2));
  // Rileva la S Pen già al passaggio vicino allo schermo (hover), così touch-action:none è attivo dal primo tocco
  const markPen = e => {
    if (e.pointerType === 'pen' && !R.penSeen) {
      R.penSeen = true;
      app.classList.add('pen-seen');
    }
  };
  app.addEventListener('pointerdown', markPen, true);
  app.addEventListener('pointermove', markPen, true);
  // v5.13: con “Due pagine” ogni pagina ha metà della larghezza (solo su schermi larghi)
  const twoNow = () => R.two && scroller.clientWidth >= 640;
  const fitScale = () => {
    const cols = twoNow() ? 2 : 1;
    const avail = Math.max(200, (scroller.clientWidth - (window.innerWidth < 600 ? 12 : 40) - (cols - 1) * 14) / cols);
    return Math.min(avail / R.base.width, 2.2);
  };
  const applySizes = () => {
    pagesEl.classList.toggle('two', twoNow());
    R.scale = fitScale() * R.zoom;
    $$('.pdf-page', pagesEl).forEach(el => {
      const sz = sizeOf(+el.dataset.p);
      el.style.width = `${Math.round(sz.width * R.scale)}px`;
      el.style.height = `${Math.round(sz.height * R.scale)}px`;
    });
    $('#pdfZoom').textContent = `${Math.round(R.zoom * 100)}%`;
  };
  const pageTop = el => el.offsetTop;
  const findCurrent = () => {
    const els = pagesEl.children;
    const y = scroller.scrollTop + scroller.clientHeight * 0.35;
    let lo = 0, hi = els.length - 1, ans = 0;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (pageTop(els[mid]) <= y) { ans = mid; lo = mid + 1; } else hi = mid - 1;
    }
    // v5.13: con due pagine affiancate la pagina “corrente” è quella di sinistra
    while (ans > 0 && els[ans - 1] && pageTop(els[ans - 1]) === pageTop(els[ans])) ans--;
    // i fogli per appunti contano come la pagina che li precede
    return Math.max(1, Math.floor(+(els[ans] && els[ans].dataset.p)) || ans + 1);
  };
  // v5.13: “vista precedente”: prima di un salto (segnalibro, miniatura, risultato, numero di pagina) ricordo dov’ero
  const posNow = () => { const el = pageEl(R.cur); return { n: R.cur, y: el ? Math.max(0, Math.min(1, (scroller.scrollTop + 8 - pageTop(el)) / Math.max(1, el.offsetHeight))) : 0 }; };
  const paintHist = () => {
    const b = $('[data-pdf="hist-back"]', app);
    if (!b) return;
    const last = R.hist.back[R.hist.back.length - 1];
    b.hidden = !last;
    if (last) { $('span', b).textContent = `p. ${isSheetPage(last.n) ? Math.floor(last.n) : last.n}`; b.title = `Torna a pagina ${last.n}, dov’eri prima del salto (Alt+←)`; }
  };
  const remember = () => {
    if (!R.doc || !R.cur) return;
    const p = posNow();
    const last = R.hist.back[R.hist.back.length - 1];
    if (last && last.n === p.n && Math.abs(last.y - p.y) < 0.05) return;
    R.hist.back.push(p);
    if (R.hist.back.length > 40) R.hist.back.shift();
    R.hist.fwd = [];
    paintHist();
  };
  const histGo = dir => {
    const from = dir < 0 ? R.hist.back : R.hist.fwd, to = dir < 0 ? R.hist.fwd : R.hist.back;
    const p = from.pop();
    if (!p) return;
    to.push(posNow());
    goTo(p.n, { y: p.y || 0.0001, jump: false });
    paintHist();
  };
  const goTo = (n, { flash = false, y = 0, jump = flash } = {}) => {
    if (!(isSheetPage(n) && pageEl(n))) n = Math.max(1, Math.min(meta.pages, Math.round(n) || 1));
    const el = pageEl(n);
    if (!el) return;
    if (jump && R.cur && n !== R.cur) remember();
    // y: punto della pagina (da 0 in alto a 1 in fondo), per i segnalibri messi a metà pagina
    scroller.scrollTop = pageTop(el) + Math.max(0, Math.min(1, +y || 0)) * el.offsetHeight - (y ? 60 : 8);
    if (flash) { el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); }
    onScroll();
  };

  // ---------- disegno delle pagine (solo quelle vicine allo schermo)
  const renderPage = async n => {
    const el = pageEl(n);
    if (!el || !R.doc) return;
    const key = R.scale.toFixed(4);
    if (el.dataset.scale === key) return;
    el.dataset.scale = key;
    let page;
    try { page = await R.doc.getPage(n); } catch { return; }
    if (R.destroyed || el.dataset.scale !== key) return;
    const base = page.getViewport({ scale: 1 });
    if (!R.sizes[n] || Math.abs(R.sizes[n].width - base.width) > 0.5 || Math.abs(R.sizes[n].height - base.height) > 0.5) {
      R.sizes[n] = { width: base.width, height: base.height };
      el.style.width = `${Math.round(base.width * R.scale)}px`;
      el.style.height = `${Math.round(base.height * R.scale)}px`;
    }
    const vp = page.getViewport({ scale: R.scale });
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const canvas = document.createElement('canvas');
    canvas.className = 'pdf-canvas';
    canvas.width = Math.floor(vp.width * dpr);
    canvas.height = Math.floor(vp.height * dpr);
    const task = page.render({ canvas, canvasContext: canvas.getContext('2d'), viewport: vp, transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined });
    try { await task.promise; } catch { return; }
    if (R.destroyed || el.dataset.scale !== key) return;
    const tl = document.createElement('div');
    tl.className = 'textLayer';
    try {
      const tc = await page.getTextContent();
      if (!R.textCache.has(n)) R.textCache.set(n, tc.items.map(i => i.str + (i.hasEOL ? '\n' : ' ')).join(''));
      await renderTextLayerCompat(tc, tl, vp);
      // senza testo è una scansione: lì gli strumenti di testo segnano un riquadro
      el.dataset.text = tc.items.some(i => String(i.str || '').trim()) ? '1' : '0';
    } catch { el.dataset.text = '0'; }
    if (R.destroyed || el.dataset.scale !== key) return;
    el.querySelectorAll('.pdf-canvas, .textLayer').forEach(x => x.remove());
    el.prepend(canvas);
    el.append(tl);
    el.classList.add('ready');
    drawAnnots(n);
    R.rendered.set(n, true);
    applyHit(n);
    if (n === R.cur && typeof ocrHint === 'function') ocrHint();
  };
  const releasePage = n => {
    const el = pageEl(n);
    if (!el) return;
    el.querySelectorAll('.pdf-canvas, .textLayer').forEach(x => x.remove());
    el.classList.remove('ready');
    delete el.dataset.scale;
    R.rendered.delete(n);
  };
  const renderAround = () => {
    if (!R.doc) return;
    const first = findCurrent();
    const want = new Set();
    for (let n = first - 1; n <= meta.pages; n++) {
      const el = pageEl(n);
      if (!el) continue;
      if (pageTop(el) > scroller.scrollTop + scroller.clientHeight * 2.2) break;
      want.add(n);
    }
    want.forEach(n => renderPage(n));
    [...R.rendered.keys()].forEach(n => { if (Math.abs(n - first) > 6 && !want.has(n)) releasePage(n); });
  };

  // ---------- annotazioni
  const drawAnnots = n => {
    const el = pageEl(n);
    if (!el) return;
    const sz = sizeOf(n);
    let svg = el.querySelector('svg.pdf-ann');
    if (!svg) {
      svg = document.createElementNS(SVG_NS, 'svg');
      svg.setAttribute('class', 'pdf-ann');
      svg.setAttribute('preserveAspectRatio', 'none');
      el.append(svg);
    }
    svg.setAttribute('viewBox', `0 0 ${sz.width} ${sz.height}`);
    const anns = meta.annots.filter(a => a.page === n);
    svg.innerHTML = pdfAnnMarkup(anns, sz);
    let occ = el.querySelector('svg.pdf-occ');
    if (!occ) {
      occ = document.createElementNS(SVG_NS, 'svg');
      occ.setAttribute('class', 'pdf-occ');
      occ.setAttribute('preserveAspectRatio', 'none');
      el.append(occ);
    }
    occ.setAttribute('viewBox', `0 0 ${sz.width} ${sz.height}`);
    occ.innerHTML = anns.filter(a => a.type === 'occ').map(a => {
      const r = a.rects[0];
      return `<rect class="ann-occ ${R.occOpen.has(a.id) ? 'open' : ''}" data-id="${a.id}" x="${r[0]}" y="${r[1]}" width="${r[2]}" height="${r[3]}" rx="2"/>`;
    }).join('');
    refreshOccBtn();
    let pins = el.querySelector('.pdf-pins');
    if (!pins) { pins = document.createElement('div'); pins.className = 'pdf-pins'; el.append(pins); }
    pins.innerHTML = anns.filter(a => a.type === 'note' || (a.note && a.rects && a.type !== 'occ')).map(a => {
      const pos = a.type === 'note' ? [a.x, a.y] : (() => { const r = a.rects[a.rects.length - 1]; return [r[0] + r[2], r[1]]; })();
      return `<button type="button" class="pdf-pin" data-ann="${a.id}" style="left:${(pos[0] / sz.width * 100).toFixed(3)}%;top:${(pos[1] / sz.height * 100).toFixed(3)}%" aria-label="Nota: ${esc((a.note || '').slice(0, 60))}">✎</button>`;
    }).join('');
    el.classList.toggle('bm', meta.bookmarks.some(b => b.page === n));
  };
  const redrawPages = pages => [...new Set(pages)].forEach(drawAnnots);
  function refreshOccBtn() {
    const b = $('[data-pdf="occ-quiz"]', app);
    if (!b) return;
    const has = meta.annots.some(a => a.type === 'occ');
    b.hidden = !has && !R.occQuiz;
    b.setAttribute('aria-pressed', R.occQuiz);
    b.classList.toggle('primary', R.occQuiz);
    b.textContent = R.occQuiz ? 'Fine ripasso' : 'Ripassa le occlusioni';
  }
  const setOccQuiz = v => {
    R.occQuiz = v;
    R.occOpen.clear();
    app.classList.toggle('occ-quiz', v);
    if (v && R.tool !== 'select') setTool('select');
    redrawPages(meta.annots.filter(a => a.type === 'occ').map(a => a.page));
    refreshOccBtn();
    if (v) toast('Tocca un riquadro per scoprirlo, toccalo di nuovo per coprirlo');
  };
  // Flashcard di image occlusion da una pagina: la pagina diventa un’immagine
  const occCards = async n => {
    const occs = meta.annots.filter(a => a.page === n && a.type === 'occ' && !a.card);
    if (!occs.length) { toast('Su questa pagina non ci sono occlusioni nuove'); return; }
    try {
      const page = await R.doc.getPage(n);
      const base = page.getViewport({ scale: 1 });
      const vp = page.getViewport({ scale: Math.min(3, 1400 / base.width) });
      const c = document.createElement('canvas');
      c.width = Math.floor(vp.width);
      c.height = Math.floor(vp.height);
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, c.width, c.height);
      await page.render({ canvas: c, canvasContext: ctx, viewport: vp }).promise;
      const blob = await new Promise(res => c.toBlob(res, 'image/webp', 0.85));
      const im = await saveImage({ blob, w: c.width, h: c.height }, meta.notebookId);
      const group = uid();
      const masks = occs.map(a => { const r = a.rects[0]; return { id: a.id, x: r[0] / base.width, y: r[1] / base.height, w: r[2] / base.width, h: r[3] / base.height }; });
      const tags = tagsOf(secById(meta.sectionId));
      const cards = occs.map(a => {
        const card = newCard(meta.notebookId, { front: '', back: a.note || '', sectionId: meta.sectionId });
        card.type = 'occlusion';
        card.io = { group, imageId: im.id, masks, maskId: a.id };
        card.pdf = { id: meta.id, page: n };
        if (tags.length) card.tags = [...tags];
        a.card = group;
        return card;
      });
      await saveCards(cards);
      saveSoon();
      toast(cards.length === 1 ? 'Flashcard creata' : `${cards.length} flashcard create, una per riquadro`);
    } catch (err) {
      toast('Non riesco a creare le flashcard da questa pagina', 'err');
    }
  };
  const addAnnots = list => {
    if (!list.length) return;
    meta.annots.push(...list);
    R.undo.push({ add: list.map(a => a.id) });
    saveSoon();
    redrawPages(list.map(a => a.page));
    refreshPanel('notes');
  };
  const removeAnnots = ids => {
    const gone = meta.annots.filter(a => ids.includes(a.id));
    if (!gone.length) return;
    meta.annots = meta.annots.filter(a => !ids.includes(a.id));
    markGone(meta, ids);
    R.undo.push({ del: gone });
    saveSoon();
    redrawPages(gone.map(a => a.page));
    refreshPanel('notes');
  };
  const undo = () => {
    const u = R.undo.pop();
    if (!u) { toast('Niente da annullare'); return; }
    if (u.add) {
      const gone = meta.annots.filter(a => u.add.includes(a.id));
      meta.annots = meta.annots.filter(a => !u.add.includes(a.id));
      markGone(meta, u.add);
      redrawPages(gone.map(a => a.page));
    } else if (u.del) {
      meta.annots.push(...u.del);
      unGone(meta, u.del.map(a => a.id));
      redrawPages(u.del.map(a => a.page));
    }
    saveSoon();
    refreshPanel('notes');
  };

  // ---------- selezione del testo
  const rectsFromRange = range => {
    if (!range || range.collapsed) return null;
    if (!pagesEl.contains(range.commonAncestorContainer)) return null;
    const text = range.toString().replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();
    if (!text) return null;
    const pgs = $$('.pdf-page.ready', pagesEl).filter(p => { try { return range.intersectsNode(p); } catch { return false; } }).map(p => ({ n: +p.dataset.p, r: p.getBoundingClientRect() }));
    const byPage = new Map();
    for (const cr of range.getClientRects()) {
      if (cr.width < 1 || cr.height < 2) continue;
      const cx = cr.left + cr.width / 2;
      const cy = cr.top + cr.height / 2;
      const pg = pgs.find(({ r }) => cx >= r.left - 4 && cx <= r.right + 4 && cy >= r.top - 4 && cy <= r.bottom + 4);
      if (!pg) continue;
      const sz = sizeOf(pg.n);
      const k = sz.width / pg.r.width;
      if (!byPage.has(pg.n)) byPage.set(pg.n, []);
      byPage.get(pg.n).push([Math.max(0, (cr.left - pg.r.left) * k), Math.max(0, (cr.top - pg.r.top) * k), cr.width * k, cr.height * k]);
    }
    if (!byPage.size) return null;
    for (const [n, list] of byPage) byPage.set(n, mergeRects(list));
    return { text, byPage, firstPage: Math.min(...byPage.keys()) };
  };
  const selectionFromEndpoints = (a, f) => {
    if (!a || !f || !a.node || !f.node || !a.node.isConnected || !f.node.isConnected) return null;
    try {
      const r1 = document.createRange();
      const r2 = document.createRange();
      r1.setStart(a.node, Math.min(a.offset, (a.node.nodeValue || '').length));
      r2.setStart(f.node, Math.min(f.offset, (f.node.nodeValue || '').length));
      const fwd = r1.compareBoundaryPoints(Range.START_TO_START, r2) <= 0;
      const [s, e] = fwd ? [a, f] : [f, a];
      const range = document.createRange();
      range.setStart(s.node, Math.min(s.offset, (s.node.nodeValue || '').length));
      range.setEnd(e.node, Math.min(e.offset, (e.node.nodeValue || '').length));
      return rectsFromRange(range);
    } catch { return null; }
  };
  const readSelection = () => {
    const sel = document.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) return null;
    return rectsFromRange(sel.getRangeAt(0));
  };
  const selHtml = () => `
    ${PDF_COLORS.map(([k, , , n]) => `<button type="button" class="rt-dot pdf-hl-dot" data-ps="hl" data-c="${k}" style="--dot:${pdfCol(k)}" aria-label="Evidenzia in ${n.toLowerCase()}" title="Evidenzia in ${n.toLowerCase()}"></button>`).join('')}
    <button type="button" class="rt-btn rt-u" data-ps="ul" title="Sottolinea" aria-label="Sottolinea">S</button>
    <button type="button" class="rt-btn" data-ps="note">Nota</button>
    <button type="button" class="rt-btn" data-ps="bm" title="Segnalibro con questo testo come nome">Segnalibro</button>
    <button type="button" class="rt-btn rt-drag" data-ps="drag" title="Aggiunge il testo al pannello Trascina">Trascina</button>
    <button type="button" class="rt-btn rt-card" data-ps="card">Flashcard</button>
    <button type="button" class="rt-btn" data-ps="clin" title="Nuova nota clinica, o aggiungi a una che c’è già; la fonte è il PDF e la pagina">Nota clinica</button>
    <button type="button" class="rt-btn" data-ps="gloss" title="Aggiungi al glossario">Glossario</button>
    <button type="button" class="rt-btn" data-ps="sec" title="Aggiungi in fondo a una sezione, come citazione con la fonte">In una sezione</button>
    <button type="button" class="rt-btn" data-ps="outline" title="Invia questo testo al popup Scaletta (nella pagina o in Affianca)">📋 Alla scaletta</button>
    <button type="button" class="rt-btn" data-ps="map" title="Nuovo nodo nella mappa aperta (in Affianca o nella pagina), sotto il nodo selezionato">Alla mappa</button>
    <button type="button" class="rt-btn" data-ps="copy">Copia</button>
    <button type="button" class="rt-btn rt-pend" data-ps="clearpend" hidden title="Lascia perdere le parti tenute da parte">✕ <span class="rt-pend-n"></span></button>
    <button type="button" class="rt-btn rt-add" data-ps="add" title="Tiene da parte questa selezione: selezionane un’altra e poi scegli un’azione per tutte. Al computer: Ctrl (⌘ sul Mac) mentre selezioni">＋ Altra parte</button>`;
  const bar = document.createElement('div');
  bar.className = 'sel-bar rt-bar pdf-selbar';
  bar.hidden = true;
  bar.setAttribute('role', 'toolbar');
  bar.setAttribute('aria-label', 'Strumenti per il testo selezionato');
  bar.innerHTML = selHtml();
  const menu = document.createElement('div');
  menu.className = 'rt-menu';
  menu.hidden = true;
  menu.setAttribute('role', 'menu');
  menu.innerHTML = selHtml();
  document.body.append(bar, menu);
  let lastSel = null;
  let lastSelAt = 0;
  let hideTimer = null;
  const textTool = () => ['hl', 'ul', 'st'].includes(R.tool);
  const barTool = () => R.tool === 'select' || (textTool() && SelGesture.lastType !== 'mouse');
  const pdfStable = stableSelection(bar, () => { if (!barTool()) return false; const s = readSelection(); if (s) lastSel = s; lastSelAt = Date.now(); return !!s; }, {
    // nel PDF le pagine occupano tutto: la barra va in alto, sotto gli strumenti
    // v4.02: la barra resta dentro lo schermo anche se è più larga della parte visibile del PDF
    place: () => { const r = scroller.getBoundingClientRect(); bar.classList.add('rt-top'); clampFixed(bar, { centerX: r.left + r.width / 2, top: r.top + 8 }); }
  });
  addCleanup(() => pdfStable.done());
  // v3.71: più parti insieme, come nelle sezioni (Ctrl o “＋ Altra parte”); si vedono tratteggiate
  let pending = [];
  const hlOk = typeof Highlight !== 'undefined' && window.CSS && CSS.highlights;
  const paintPending = () => {
    if (hlOk) { if (pending.length) CSS.highlights.set('nb-pending', new Highlight(...pending.map(p => p.range))); else CSS.highlights.delete('nb-pending'); }
    [bar, menu].forEach(el => {
      const b = $('[data-ps="clearpend"]', el);
      b.hidden = !pending.length;
      $('.rt-pend-n', b).textContent = `${pending.length} ${pending.length === 1 ? 'parte' : 'parti'}`;
      $('[data-ps="add"]', el).textContent = pending.length ? `＋ Altra parte (${pending.length + 1})` : '＋ Altra parte';
    });
  };
  // v4.62: se il tocco (S Pen o dito) ha già tolto la selezione, uso l’ultima vista
  let lastRange = null;
  const addPending = () => {
    const sel = document.getSelection();
    let s = readSelection();
    let range = s && sel.rangeCount ? sel.getRangeAt(0).cloneRange() : null;
    if (!s && lastSel && lastRange && Date.now() - lastSelAt < 120000) { s = lastSel; range = lastRange; }
    if (!s || !range) return false;
    if (pending.some(p => p.s.text === s.text && p.s.firstPage === s.firstPage)) return 'dup';
    pending.push({ s, range });
    paintPending();
    return true;
  };
  const clearPending = () => { pending = []; paintPending(); };
  addCleanup(() => { if (hlOk) CSS.highlights.delete('nb-pending'); });
  const touchDevice = () => { try { return matchMedia('(any-pointer: coarse)').matches || navigator.maxTouchPoints > 0; } catch { return false; } };
  pagesEl.addEventListener('pointerdown', e => {
    if (R.tool !== 'select' || e.pointerType !== 'mouse' || e.button !== 0) return;
    if (e.ctrlKey || e.metaKey) { addPending(); return; }
    if (pending.length && !touchDevice()) clearPending();
  }, true);
  const onSel = () => {
    if (!barTool()) return;
    const s = readSelection();
    if (s) { clearTimeout(hideTimer); lastSel = s; lastSelAt = Date.now(); try { lastRange = document.getSelection().getRangeAt(0).cloneRange(); } catch { lastRange = null; } pdfStable.changed(); }
    else if (pending.length) { pdfStable.cancel(); clearTimeout(hideTimer); bar.hidden = false; }
    else if (!bar.hidden) { pdfStable.cancel(); clearTimeout(hideTimer); hideTimer = setTimeout(() => { bar.hidden = true; }, 600); }
    else pdfStable.cancel();
  };
  const newAnnotsFromSel = (s, type, color) => [...s.byPage.entries()].map(([n, rects], i) => ({
    id: uid(), type, color, page: n, rects, text: i === 0 ? s.text.slice(0, 2000) : '', created: Date.now()
  }));
  const syncDragBtn = () => {
    const b = $('[data-pdf="drag"]', app);
    if (!b) return;
    const n = (meta.drafts || []).length;
    const sp = $('span', b);
    if (sp) sp.textContent = n ? `Trascina (${n})` : 'Trascina';
    b.classList.toggle('on', !panel.hidden && R.tab === 'drag');
  };
  const addDraft = (text, page) => {
    meta.drafts.push({ id: uid(), front: '', back: text.slice(0, 4000), page: page || R.cur });
    saveSoon();
    openPanel('drag');
    refreshPanel('drag');
    syncDragBtn();
  };
  // la fonte di quello che prendi dal PDF: la citazione se è un articolo, se no nome e pagina
  const pdfSource = page => {
    const pp = meta.paperId && typeof paperById === 'function' ? paperById(meta.paperId) : null;
    return pp ? `${citation(pp)} (p. ${page})` : `${meta.name}, p. ${page}`;
  };
  const selAction = async kind => {
    if (kind === 'add') {
      const r = addPending();
      if (r === true) { lastSel = null; lastRange = null; document.getSelection()?.removeAllRanges(); toast(SelGesture.touchy() || touchDevice() ? `Tenuta da parte (${pending.length}): seleziona la prossima` : 'Tenuta da parte: seleziona la prossima (o tieni premuto Ctrl mentre selezioni)'); }
      else if (r === 'dup') toast('Questa parte è già tenuta da parte: selezionane un’altra');
      else toast('Seleziona prima una parte del testo, poi tocca ＋ Altra parte');
      return;
    }
    if (kind === 'clearpend') { clearPending(); if (!readSelection()) bar.hidden = true; return; }
    const cur = readSelection() || lastSel;
    const pieces = [...pending.map(p => p.s), ...(cur && !pending.some(p => p.s.text === cur.text && p.s.firstPage === cur.firstPage) ? [cur] : [])];
    clearPending();
    const s = cur || pieces[pieces.length - 1];
    bar.hidden = true;
    menu.hidden = true;
    if (!s) return;
    const many = pieces.length > 1;
    // parole spezzate a fine riga (“influen-\nzato”) ricucite, righe unite
    const clean = t => String(t).replace(/(\p{L}{3})-[ \t]*\n?[ \t]*(\p{Ll})/gu, (m, a, b) => (/\s/.test(m) ? a + b : m)).replace(/\s*\n\s*/g, ' ').trim();
    const joined = many ? pieces.map(p => `- ${clean(p.text)}`).join('\n') : clean(s.text);
    if (kind !== 'copy') document.getSelection()?.removeAllRanges();
    if (kind === 'hl' || kind === 'ul') { addAnnots(pieces.flatMap(p => newAnnotsFromSel(p, kind, R.color))); if (many) toast(`${kind === 'hl' ? 'Evidenziate' : 'Sottolineate'} ${pieces.length} parti`); return; }
    if (kind === 'copy') {
      try { await navigator.clipboard.writeText(many ? pieces.map(p => p.text).join('\n\n') : s.text); toast(many ? `${pieces.length} parti copiate` : 'Testo copiato'); } catch { toast('Copia non riuscita', 'err'); }
      return;
    }
    const pagesTxt = [...new Set(pieces.map(p => p.firstPage))].sort((a, b) => a - b).join(', ');
    if (kind === 'gloss') {
      const nb = nbById(meta.notebookId);
      const short = !many && s.text.length <= 60 && !/[.;:]\s/.test(s.text);
      await glossarySheet(null, { ...(short ? { term: s.text.trim() } : { def: joined }), nbId: nb && !nb.kind ? nb.id : '' });
      return;
    }
    if (kind === 'outline') {
      const dock = (typeof OutlineDock !== 'undefined' && OutlineDock.findActive && OutlineDock.findActive()) || (typeof OutlineDock !== 'undefined' ? OutlineDock : null);
      if (dock) {
        let fallback = meta.sectionId ? secById(meta.sectionId) : null;
        if (!dock.isOpen() && !fallback) {
          fallback = await pickSectionSheet('In quale scaletta? Scegli la sezione', meta.sectionId || '');
          if (!fallback) return;
        }
        const texts = (many ? pieces : [s]).map(p => clean(p.text)).filter(Boolean);
        await dock.send(texts, { fallbackOwner: fallback });
      }
      return;
    }
    if (kind === 'map') {
      // Cerca la mappa aperta nella pagina principale o nel pannello Affianca (in entrambe le direzioni)
      const findMapTarget = () => {
        if (EMBED) {
          try { const t = parent.MapTarget?.get(); if (t) return t; } catch { /* cross */ }
          return MapTarget.get();
        }
        const local = MapTarget.get();
        if (local) return local;
        try { return Split.frame?.contentWindow?.MapTarget?.get() || null; } catch { return null; }
      };
      let tgt = findMapTarget();
      if (!tgt) {
        // nessuna mappa aperta: la apro in Affianca (o nella pagina principale se siamo già in Affianca)
        const sec = await pickSectionSheet('Su quale mappa? Scegli la sezione', meta.sectionId || '');
        if (!sec) return;
        if (EMBED) {
          try { parent.postMessage({ nbEmbed: 'nav', hash: `#/sec/${sec.id}/map` }, location.origin); } catch { /* niente */ }
          for (let i = 0; i < 20 && !tgt; i++) { await sleep(120); tgt = findMapTarget(); }
          if (!tgt) { toast('Mappa aperta nella pagina principale: riprova a mandare il testo'); return; }
        } else {
          await Split.show({ kind: 'map', id: sec.id });
          for (let i = 0; i < 25 && !tgt; i++) { await sleep(120); tgt = findMapTarget(); }
          if (!tgt) { toast('Mappa aperta in Affianca: riprova appena finisce di caricare'); return; }
        }
      }
      const note = `Da ${pdfSource(pagesTxt)}`;
      let r = null;
      for (const p of (many ? pieces : [s])) r = tgt.add(clean(p.text), note);
      if (r) toast(`${many ? `${pieces.length} nodi` : 'Nuovo nodo'} nella mappa “${String(r.map).slice(0, 40)}”, sotto “${String(r.parent).slice(0, 40)}”`);
      return;
    }
    if (kind === 'sec') {
      const sec = await pickSectionSheet('Aggiungi a una sezione', meta.sectionId || '');
      if (!sec) return;
      // in fondo, come citazione con la fonte
      const quote = joined.split('\n').map(l => `> ${l}`).join('\n');
      const base = String(sec.md || '').replace(/\s+$/, '');
      sec.md = `${base ? `${base}\n\n` : ''}${quote}\n>\n> — [${pdfSource(pagesTxt)}](#/pdf/${meta.id}/${s.firstPage})\n`;
      await saveSection(sec);
      toast(`Aggiunto in fondo a “${sec.title}”`, '', { label: 'Apri', fn: () => go(`#/sec/${sec.id}/read`) });
      return;
    }
    if (kind === 'clin') {
      const how = await actionSheet('Nota clinica', [{ key: 'new', label: 'Nuova nota clinica' }, { key: 'add', label: 'Aggiungi a una nota che c’è già' }]);
      if (!how) return;
      if (how === 'add') { await addToClinicNoteSheet(joined, { source: pdfSource(pagesTxt), paperId: meta.paperId || '' }); return; }
      const pages = [...new Set(pieces.map(p => p.firstPage))].sort((a, b) => a - b);
      const nb = nbById(meta.notebookId);
      await clinicSheet(null, {
        title: '', body: joined, sectionId: meta.sectionId || '',
        nbId: nb && !nb.kind ? nb.id : '',
        sources: [pdfSource(pages.join(', '))],
        papers: meta.paperId ? [meta.paperId] : []
      });
      return;
    }
    if (kind === 'drag') { pieces.forEach(p => addDraft(p.text, p.firstPage)); toast(many ? `${pieces.length} parti aggiunte a Trascina` : 'Aggiunto a Trascina'); return; }
    if (kind === 'bm') { await addBookmark(s.firstPage, s); return; }
    if (kind === 'card') {
      const card = await openCardSheet({ back: joined, sectionId: meta.sectionId, notebookId: meta.notebookId });
      if (card) { card.pdf = { id: meta.id, page: s.firstPage }; await saveCard(card); }
      return;
    }
    if (kind === 'note') {
      const rects = s.byPage.get(s.firstPage);
      const r = rects[rects.length - 1];
      const text = await noteSheet('', s.text);
      if (text === null) return;
      addAnnots([{ id: uid(), type: 'note', page: s.firstPage, x: r[0] + r[2], y: r[1], note: text, text: s.text.slice(0, 2000), created: Date.now() }]);
    }
  };
  [bar, menu].forEach(el => {
    el.addEventListener('pointerdown', e => e.preventDefault());
    el.addEventListener('click', e => {
      const b = e.target.closest('[data-ps]');
      if (!b) return;
      if (b.dataset.c) { R.color = b.dataset.c; S().pdfColor = R.color; Settings.save(); }
      selAction(b.dataset.ps);
    });
  });
  const onContext = e => {
    if (R.tool !== 'select' || SelGesture.touchy()) return;
    const s = readSelection();
    if (!s) return;
    e.preventDefault();
    lastSel = s; lastSelAt = Date.now();
    bar.hidden = true;
    menu.hidden = false;
    const w = menu.offsetWidth || 300;
    const h = menu.offsetHeight || 60;
    clampFixed(menu, { left: e.clientX, top: e.clientY });
  };
  const onDocDown = e => { if (!menu.hidden && !menu.contains(e.target)) menu.hidden = true; };

  // ---------- finestre per note e annotazioni
  function noteSheet(value = '', quote = '') {
    return new Promise(resolve => {
      const sh = openSheet(`
        <h2>Nota</h2>
        ${quote ? `<blockquote class="pdf-quote">${esc(quote.slice(0, 400))}</blockquote>` : ''}
        <textarea class="input card-ta" id="pnText" rows="4" placeholder="Scrivi la nota">${esc(value)}</textarea>
        <div class="modal-actions">
          <button class="btn ghost" type="button" data-pn="no">Annulla</button>
          <button class="btn primary" type="button" data-pn="ok">Salva</button>
        </div>`, { label: 'Nota', onClose: resolve });
      $('[data-pn="no"]', sh.el).onclick = () => sh.close(null);
      $('[data-pn="ok"]', sh.el).onclick = () => sh.close($('#pnText', sh.el).value.trim());
      setTimeout(() => $('#pnText', sh.el)?.focus(), 40);
    });
  }
  const annotSheet = a => {
    const isMark = a.type === 'hl' || a.type === 'ul' || a.type === 'st';
    const isOcc = a.type === 'occ';
    const sh = openSheet(`
      <h2>${({ hl: 'Evidenziazione', ul: 'Sottolineatura', st: 'Barrato', ink: 'Tratto a penna', occ: 'Occlusione', shape: 'Forma', text: 'Testo' })[a.type] || 'Nota'}, ${isSheetPage(a.page) ? pgLabel(a.page) : `pagina ${a.page}`}</h2>
      ${isOcc ? `<p class="sheet-sub">${a.card ? 'Ha già la sua flashcard.' : 'Puoi trasformare le occlusioni di questa pagina in flashcard da ripassare con le altre.'}</p>` : ''}
      ${a.text ? `<blockquote class="pdf-quote">${esc(a.text.slice(0, 500))}</blockquote>` : ''}
      ${isMark ? `
        <div class="pdf-ann-colors" role="group" aria-label="Colore">
          ${PDF_COLORS.map(([k, , , n]) => `<button type="button" class="rt-dot pdf-hl-dot ${a.color === k ? 'on' : ''}" data-ac="${k}" style="--dot:${pdfCol(k)}" aria-label="${n}" aria-pressed="${a.color === k}"></button>`).join('')}
          <button type="button" class="btn sm ghost" data-aa="type">${a.type === 'hl' ? 'Trasforma in sottolineatura' : 'Trasforma in evidenziazione'}</button>
        </div>` : ''}
      ${a.type === 'text' ? `<label class="field"><span>Testo</span><textarea class="input card-ta" id="anText" rows="3">${esc(a.text || '')}</textarea></label>` : ''}
      ${!['ink', 'shape', 'text'].includes(a.type) ? `<label class="field"><span>${isOcc ? 'Cosa c’è sotto (facoltativo, diventa la risposta della flashcard)' : 'Nota'}</span><textarea class="input card-ta" id="anNote" rows="3" placeholder="Facoltativa">${esc(a.note || '')}</textarea></label>` : ''}
      <div class="modal-actions">
        <button class="btn ghost danger" type="button" data-aa="del">Elimina</button>
        ${a.text ? '<button class="btn ghost" type="button" data-aa="drag">Trascina</button><button class="btn ghost" type="button" data-aa="card">Flashcard</button>' : ''}
        ${isOcc ? '<button class="btn ghost" type="button" data-aa="occcards">Flashcard dalla pagina</button>' : ''}
        <button class="btn primary" type="button" data-aa="ok">Fatto</button>
      </div>`, { label: 'Annotazione', onClose: () => keepNote() });
    const keepNote = () => {
      const tx = $('#anText', sh.el);
      if (tx && meta.annots.includes(a) && tx.value.trim() && tx.value !== a.text) { a.text = tx.value.trim().slice(0, 1000); saveSoon(); drawAnnots(a.page); }
      const t = $('#anNote', sh.el); if (t && meta.annots.includes(a) && t.value.trim() !== (a.note || '')) { a.note = t.value.trim(); saveSoon(); drawAnnots(a.page); refreshPanel('notes'); } };
    sh.el.addEventListener('click', async e => {
      const c = e.target.closest('[data-ac]');
      if (c) {
        a.color = c.dataset.ac;
        $$('[data-ac]', sh.el).forEach(x => { x.classList.toggle('on', x === c); x.setAttribute('aria-pressed', x === c); });
        saveSoon(); drawAnnots(a.page); refreshPanel('notes');
        return;
      }
      const b = e.target.closest('[data-aa]');
      if (!b) return;
      const act = b.dataset.aa;
      if (act === 'type') {
        a.type = a.type === 'hl' ? 'ul' : 'hl';
        saveSoon(); drawAnnots(a.page); refreshPanel('notes');
        b.textContent = a.type === 'hl' ? 'Trasforma in sottolineatura' : 'Trasforma in evidenziazione';
        const h2 = $('h2', sh.el);
        if (h2) h2.textContent = `${a.type === 'hl' ? 'Evidenziazione' : 'Sottolineatura'}, ${isSheetPage(a.page) ? pgLabel(a.page) : `pagina ${a.page}`}`;
        return;
      }
      if (act === 'del') { sh.close(); removeAnnots([a.id]); toast('Annotazione eliminata', '', { label: 'Annulla', fn: undo }); return; }
      keepNote();
      sh.close();
      if (act === 'drag') { addDraft(a.text, a.page); toast('Aggiunto a Trascina'); }
      if (act === 'occcards') await occCards(a.page);
      if (act === 'card') {
        const card = await openCardSheet({ back: a.text, sectionId: meta.sectionId, notebookId: meta.notebookId });
        if (card) { card.pdf = { id: meta.id, page: a.page }; await saveCard(card); }
      }
    });
  };
  const pointInPage = (el, e) => {
    const r = el.getBoundingClientRect();
    const sz = sizeOf(+el.dataset.p);
    return [+((e.clientX - r.left) / r.width * sz.width).toFixed(2), +((e.clientY - r.top) / r.height * sz.height).toFixed(2)];
  };
  const hitTol = () => Math.max(3, 8 / (R.scale || 1));
  const hitShapeText = (n, x, y) => {
    const tol = hitTol();
    return meta.annots.filter(a => a.page === n && (a.type === 'shape' || a.type === 'text')).reverse().find(a => {
      if (a.type === 'text') {
        const lines = String(a.text).split('\n');
        const w = Math.max(...lines.map(l => l.length)) * a.fs * 0.58;
        return x >= a.x - tol && x <= a.x + w + tol && y >= a.y - tol && y <= a.y + lines.length * a.fs * 1.25 + tol;
      }
      const [x1, y1, x2, y2] = a.box;
      return x >= Math.min(x1, x2) - tol && x <= Math.max(x1, x2) + tol && y >= Math.min(y1, y2) - tol && y <= Math.max(y1, y2) + tol;
    });
  };
  const hitAnnot = (n, x, y) => {
    const tol = hitTol();
    const anns = meta.annots.filter(a => a.page === n && a.rects);
    for (let i = anns.length - 1; i >= 0; i--) {
      const padY = (anns[i].type === 'ul' || anns[i].type === 'st') ? Math.max(tol, 10 / (R.scale || 1)) : tol;
      if (anns[i].rects.some(r => x >= r[0] - tol / 2 && x <= r[0] + r[2] + tol / 2 && y >= r[1] - padY && y <= r[1] + r[3] + padY)) return anns[i];
    }
    return null;
  };
  // v4.70: l’annotazione (evidenziazione, sottolineatura, barra, forma, testo) sotto il dito o la penna
  const annAtPoint = (el, e) => {
    if (!el || !['select', 'hl', 'ul', 'st'].includes(R.tool) || R.occQuiz) return null;
    const n = +el.dataset.p;
    const [x, y] = pointInPage(el, e);
    return hitAnnot(n, x, y) || hitShapeText(n, x, y);
  };
  // v4.70: tocco su un’evidenziazione (anche dove c’è testo, es. dopo l’OCR): se resti fermo, al
  // rilascio si apre la scheda per cambiare colore, tipo e nota; se trascini, selezioni o evidenzi come sempre
  let annTap = null;   // tocco iniziato sopra un’annotazione
  let annTapDone = null; // id del puntatore il cui tocco ha già aperto la scheda
  let annOpenedAt = 0;
  const openAnnFromTap = a => {
    if (!a || Date.now() - annOpenedAt < 600) return;
    annOpenedAt = Date.now();
    annotSheet(a);
  };

  // ---------- penna, gomma, note
  let ink = null;
  let pan = null;
  const setTool = t => {
    R.tool = t;
    app.dataset.tool = t;
    $$('button[data-tool]', app).forEach(b => { b.setAttribute('aria-checked', b.dataset.tool === t); b.setAttribute('aria-selected', b.dataset.tool === t); });
    const textTool = ['hl', 'ul', 'st'].includes(t);
    const opts = $('.pdf-pen-opts', app);
    opts.hidden = !(t === 'pen' || t === 'shape' || t === 'text' || textTool);
    $('.pdf-hl-colors', opts).hidden = !textTool;
    $('.pdf-ink-colors', opts).hidden = textTool;
    $('.pdf-shape-kinds', opts).hidden = t !== 'shape';
    $('.pdf-pen-size', opts).hidden = !(t === 'pen' || t === 'shape');
    $$('[data-hlc]', opts).forEach(b => b.classList.toggle('on', b.dataset.hlc === R.color));
    $$('[data-shape]', opts).forEach(b => b.classList.toggle('on', b.dataset.shape === R.shape));
    if (t !== 'select') bar.hidden = true;
    if (!textTool && t !== 'select') document.getSelection()?.removeAllRanges();
    // Se avevi già selezionato del testo e tocchi Evidenzia / Sottolinea / Barra, lo applica subito
    if (textTool) {
      const curSel = readSelection();
      if (curSel) {
        addAnnots(newAnnotsFromSel(curSel, t, R.color));
        document.getSelection()?.removeAllRanges();
      }
    }
  };
  // evidenziatore, sottolineatura e barrato: si applicano appena finisci di selezionare
  let textToolTimer = null;
  const applyTextTool = (fallbackEndpoints = null, fallbackDrag = null) => {
    if (!['hl', 'ul', 'st'].includes(R.tool)) return false;
    const s = readSelection() || (fallbackEndpoints ? selectionFromEndpoints(fallbackEndpoints.a, fallbackEndpoints.f) : null);
    if (s) {
      addAnnots(newAnnotsFromSel(s, R.tool, R.color));
      document.getSelection()?.removeAllRanges();
      return true;
    }
    // Fallback su PDF ibridi / OCR incompleti: se hai trascinato chiaramente ma non c'è selezione valida, crea la fascia/riga libera
    if (fallbackDrag && fallbackDrag.el && fallbackDrag.el.isConnected) {
      const box = areaBoxOf(fallbackDrag.el, fallbackDrag.p0, fallbackDrag.p1, R.tool);
      const sc = R.scale || 1;
      if (box && box[2] * sc > 8) {
        addAnnots([{ id: uid(), type: R.tool, color: R.color, page: +fallbackDrag.el.dataset.p, rects: [box], text: '', created: Date.now() }]);
        return true;
      }
    }
    return false;
  };
  // v3.45: con il mouse evidenzia appena rilasci; con la penna quando la alzi dopo aver
  // trascinato; col dito (pressione lunga e maniglie) non evidenzia più da solo a metà:
  // compare la barra con i colori e scegli tu quando.
  pagesEl.addEventListener('mouseup', () => { if (SelGesture.lastType !== 'mouse') return; clearTimeout(textToolTimer); textToolTimer = setTimeout(applyTextTool, 30); });
  // con la penna: se hai trascinato evidenzio subito; se hai solo tenuto premuto
  // (poi allarghi con le maniglie) aspetto che tu scelga il colore dalla barra
  /* v3.82: con la penna e il mouse la selezione la guida l’app. Nei vuoti tra le parole
     (tantissimi nei PDF scansionati con l’OCR) il browser allungava la selezione fino a
     metà pagina: ora, sopra una parola si arriva al punto esatto; sopra un vuoto, alla
     parola più vicina (preferendo la stessa riga). Il dito resta quello del sistema. */
  let ps = null;
  const caretAt = (x, y) => {
    if (document.caretPositionFromPoint) { const p = document.caretPositionFromPoint(x, y); return p ? { node: p.offsetNode, offset: p.offset } : null; }
    const r = document.caretRangeFromPoint ? document.caretRangeFromPoint(x, y) : null;
    return r ? { node: r.startContainer, offset: r.startOffset } : null;
  };
  const textNodesOf = layer => {
    const out = [];
    if (!layer) return out;
    const tw = document.createTreeWalker(layer, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = tw.nextNode())) {
      if (n.nodeValue && n.nodeValue.trim()) out.push(n);
    }
    return out;
  };
  const textPos = (layer, x, y) => {
    if (!layer) return null;
    const hit = document.elementFromPoint(x, y);
    const sp = hit && hit.closest ? hit.closest('.textLayer span, .textLayer mark') : null;
    if (sp && layer.contains(sp)) {
      const c = caretAt(x, y);
      if (c && c.node.nodeType === 3 && layer.contains(c.node)) return c;
    }
    let best = null, bd = Infinity;
    for (const t of textNodesOf(layer)) {
      const r = t.parentElement?.getBoundingClientRect();
      if (!r || !r.width || !r.height) continue;
      const dy = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0;
      const dx = x < r.left ? r.left - x : x > r.right ? x - r.right : 0;
      const d = dy * 3 + dx;
      if (d < bd) { bd = d; best = { r, t }; }
    }
    if (!best) return null;
    const { r, t } = best;
    if (x <= r.left) return { node: t, offset: 0 };
    if (x >= r.right) return { node: t, offset: t.nodeValue.length };
    const c = caretAt(x, r.top + r.height / 2);
    if (c && c.node === t) return c;
    // Stima proporzionale del carattere se caretAt non risponde (es. Android)
    const frac = Math.max(0, Math.min(1, (x - r.left) / Math.max(1, r.width)));
    return { node: t, offset: Math.round(frac * t.nodeValue.length) };
  };
  const layerAt = (x, y, fallback) => {
    const el = document.elementFromPoint(x, y);
    const pg = el && el.closest ? el.closest('.pdf-page') : null;
    return (pg && pg.querySelector('.textLayer')) || fallback;
  };
  const selectWordAt = (layer, x, y) => {
    const c = textPos(layer, x, y);
    if (!c) return;
    // i confini della parola, dalle lettere intorno al punto
    const t = c.node.nodeValue || '';
    const isW = ch => /[\p{L}\p{N}’'\-]/u.test(ch);
    let a = Math.min(c.offset, t.length), z = a;
    if (a < t.length && !isW(t[a]) && a > 0 && isW(t[a - 1])) a--;
    while (a > 0 && isW(t[a - 1])) a--;
    while (z < t.length && isW(t[z])) z++;
    if (z <= a) return;
    document.getSelection().setBaseAndExtent(c.node, a, c.node, z);
  };
  const inSelection = (sel, x, y) => {
    if (!sel || sel.isCollapsed || !sel.rangeCount) return false;
    const lines = [];
    for (let i = 0; i < sel.rangeCount; i++) {
      for (const r of sel.getRangeAt(i).getClientRects()) {
        if (!r.width || !r.height) continue;
        if (x >= r.left - 6 && x <= r.right + 6 && y >= r.top - 4 && y <= r.bottom + 4) return true;
        // Unisce i rettangoli sulla stessa riga così anche cliccando sugli spazi tra parole selezionate parte il trascinamento
        const ln = lines.find(l => Math.min(l.bottom, r.bottom) - Math.max(l.top, r.top) > Math.min(l.bottom - l.top, r.height) * 0.4);
        if (ln) { ln.left = Math.min(ln.left, r.left); ln.right = Math.max(ln.right, r.right); ln.top = Math.min(ln.top, r.top); ln.bottom = Math.max(ln.bottom, r.bottom); }
        else lines.push({ left: r.left, right: r.right, top: r.top, bottom: r.bottom });
      }
    }
    return lines.some(l => x >= l.left - 4 && x <= l.right + 4 && y >= l.top - 3 && y <= l.bottom + 3);
  };
  // v4.50: verifica se c’è davvero testo selezionabile proprio sotto il puntatore
  // (nei PDF da app di appunti o scansioni con poche parole/intestazioni permette di evidenziare liberamente anche le parti scritte a mano o scansionate)
  const hasNearbyText = (layer, x, y, padX = 18, padY = 14) => {
    if (!layer) return false;
    const hit = document.elementFromPoint(x, y);
    const sp = hit && hit.closest ? hit.closest('.textLayer span, .textLayer mark') : null;
    if (sp && layer.contains(sp) && String(sp.textContent || '').trim()) return true;
    for (const t of textNodesOf(layer)) {
      const r = t.parentElement?.getBoundingClientRect();
      if (!r || !r.width || !r.height) continue;
      if (x >= r.left - padX && x <= r.right + padX && y >= r.top - padY && y <= r.bottom + padY) return true;
    }
    return false;
  };
  pagesEl.addEventListener('pointerdown', e => {
    annTap = null;
    annTapDone = null;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (!['select', 'hl', 'ul', 'st'].includes(R.tool) || e.shiftKey || e.ctrlKey || e.metaKey) return;
    const el0 = e.target.closest ? e.target.closest('.pdf-page') : null;
    const sel0 = document.getSelection();
    if (el0 && !e.target.closest('.pdf-pin, .pdf-sheet-tag') && (!sel0 || sel0.isCollapsed || !inSelection(sel0, e.clientX, e.clientY))) {
      const a = annAtPoint(el0, e);
      if (a) annTap = { a, id: e.pointerId, x: e.clientX, y: e.clientY, t: Date.now(), type: e.pointerType };
    }
  }, true);
  pagesEl.addEventListener('pointerdown', e => {
    if (!(e.pointerType === 'pen' || e.pointerType === 'mouse') || e.button !== 0) return;
    if (!['select', 'hl', 'ul', 'st'].includes(R.tool)) return;
    const el = e.target.closest ? e.target.closest('.pdf-page') : null;
    if (!el || el.dataset.text === '0' || e.target.closest('.pdf-pin, .pdf-sheet-tag')) return;
    const layer = el.querySelector('.textLayer');
    if (!layer) return;
    const sel = document.getSelection();
    // v3.84: premendo dentro il testo già selezionato lo si trascina (sulla mappa, in una sezione…):
    // lì decide il browser, come prima della 3.82
    if (!e.shiftKey && inSelection(sel, e.clientX, e.clientY)) return;
    // Se non c’è testo selezionabile proprio qui (es. appunti a mano o scansione mista), lascia gestire allo strumento area libera
    if (!e.shiftKey && !hasNearbyText(layer, e.clientX, e.clientY, R.tool === 'select' ? 24 : 18, R.tool === 'select' ? 18 : 14)) return;
    const a = e.shiftKey && sel.rangeCount ? { node: sel.anchorNode, offset: sel.anchorOffset } : textPos(layer, e.clientX, e.clientY);
    if (!a) return;
    e.preventDefault();
    ps = { id: e.pointerId, type: e.pointerType, el, p0: pointInPage(el, e), layer, a, f: null, x: e.clientX, y: e.clientY, t: Date.now(), moved: !!e.shiftKey };
    penDown = e.pointerType === 'pen';
    penNative = false;
    if (e.shiftKey) {
      const f = textPos(layer, e.clientX, e.clientY);
      if (f) { ps.f = f; try { sel.setBaseAndExtent(a.node, a.offset, f.node, f.offset); } catch { /* ignora */ } }
    } else sel.removeAllRanges();
  });
  const onPsMove = e => {
    if (!ps || e.pointerId !== ps.id) return;
    if (!ps.moved && Math.hypot(e.clientX - ps.x, e.clientY - ps.y) < 4) return;
    ps.moved = true;
    // vicino al bordo, la pagina scorre
    const sr = scroller.getBoundingClientRect();
    if (e.clientY > sr.bottom - 36) scroller.scrollTop += 14;
    else if (e.clientY < sr.top + 36) scroller.scrollTop -= 14;
    const layer = layerAt(e.clientX, e.clientY, ps.layer);
    const f = textPos(layer, e.clientX, e.clientY);
    if (f) {
      ps.f = f;
      try { document.getSelection().setBaseAndExtent(ps.a.node, ps.a.offset, f.node, f.offset); } catch { /* ignora */ }
    }
  };
  window.addEventListener('pointermove', onPsMove);
  addCleanup(() => window.removeEventListener('pointermove', onPsMove));
  /* v3.83: su Android la penna, trascinata sul testo, veniva “presa” dal sistema: partiva la
     selezione di Android (con le maniglie), l’app riceveva un pointercancel e Evidenzia,
     Sottolinea e Barra non si applicavano mai. Ora il tocco della penna sul testo non passa
     al sistema (il dito sì: scorre e seleziona come prima) e la selezione resta dell’app. */
  let stylusTaken = false;
  // Chrome non dice quali tocchi sono della penna: lo capisco dal pointerdown, che arriva prima
  let penDown = false;
  pagesEl.addEventListener('touchstart', e => {
    stylusTaken = false;
    if (e.touches.length > 1) return;
    // Blocca lo scorrimento del browser sia quando la penna seleziona testo sia quando evidenzia/scrive in area libera
    if (ink || (penDown && ps && ps.type === 'pen')) {
      if (e.cancelable) { e.preventDefault(); stylusTaken = true; }
    }
  }, { passive: false });
  // se il sistema ha comunque preso il gesto (pointercancel), applico lo strumento quando alzi
  // la penna: lo dice il touchend, oppure la penna che torna “sospesa” sopra lo schermo
  let penNative = false;
  const penLifted = () => {
    if (!penNative) return;
    penNative = false;
    setTimeout(applyTextTool, 120); // timer a parte: i selectionchange successivi non devono annullarlo
  };
  const onNativeEnd = e => { if (penNative && !e.touches.length) penLifted(); };
  const onPenHover = e => { if (penNative && e.pointerType === 'pen' && !e.buttons) penLifted(); };
  document.addEventListener('touchend', onNativeEnd);
  window.addEventListener('pointermove', onPenHover);
  addCleanup(() => { document.removeEventListener('touchend', onNativeEnd); window.removeEventListener('pointermove', onPenHover); });
  const onAnnTapUp = e => {
    const t = annTap;
    if (!t || e.pointerId !== t.id) return;
    annTap = null;
    if (Math.hypot(e.clientX - t.x, e.clientY - t.y) > 12) return;
    annTapDone = e.pointerId;
    // lascio passare il clic normale; se non arriva (penna o tocco “presi” dal sistema) apro io
    setTimeout(() => {
      if (R.destroyed) return;
      const sel = document.getSelection();
      if (sel && !sel.isCollapsed) sel.removeAllRanges();
      openAnnFromTap(t.a);
    }, 30);
  };
  window.addEventListener('pointerup', onAnnTapUp, true);
  addCleanup(() => window.removeEventListener('pointerup', onAnnTapUp, true));
  const endPs = e => {
    if (!ps || e.pointerId !== ps.id) return;
    const cur = ps;
    ps = null;
    penDown = false;
    const quick = Date.now() - cur.t <= 450;
    const onAnn = annTapDone === e.pointerId;
    annTapDone = null;
    // penna tenuta ferma su una parola: la seleziona (poi si allarga con le maniglie); su un’evidenziazione no
    if (!cur.moved && cur.type === 'pen' && !quick && !onAnn) selectWordAt(cur.layer, e.clientX, e.clientY);
    // tocco veloce della penna: il clic non arriva (il tocco non è passato al sistema), lo ricreo
    if (!cur.moved && cur.type === 'pen' && quick && stylusTaken && !onAnn) {
      const t = document.elementFromPoint(e.clientX, e.clientY);
      if (t && pagesEl.contains(t)) t.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX: e.clientX, clientY: e.clientY, view: window }));
    }
    stylusTaken = false;
    // mouse e penna: gli strumenti del testo partono subito con fallback sui punti esatti (mai persi)
    if (cur.moved && ['hl', 'ul', 'st'].includes(R.tool)) {
      clearTimeout(textToolTimer);
      const endpoints = cur.f ? { a: cur.a, f: cur.f } : null;
      const dragBox = cur.el ? { el: cur.el, p0: cur.p0, p1: pointInPage(cur.el, e) } : null;
      applyTextTool(endpoints, dragBox);
    }
  };
  const onPsCancel = e => {
    if (!ps || e.pointerId !== ps.id) return;
    if (ps.type === 'pen' && ['hl', 'ul', 'st'].includes(R.tool)) penNative = true;
    ps = null;
    penDown = false;
  };
  window.addEventListener('pointerup', endPs);
  window.addEventListener('pointercancel', onPsCancel);
  addCleanup(() => { window.removeEventListener('pointerup', endPs); window.removeEventListener('pointercancel', onPsCancel); });
  pagesEl.addEventListener('dblclick', e => {
    if (!['select', 'hl', 'ul', 'st'].includes(R.tool)) return;
    const layer = layerAt(e.clientX, e.clientY, null);
    if (layer) selectWordAt(layer, e.clientX, e.clientY);
  });
  const onSelTool = () => {
    if (!['hl', 'ul', 'st'].includes(R.tool)) return;
    clearTimeout(textToolTimer);
    if (SelGesture.lastType === 'mouse') textToolTimer = setTimeout(applyTextTool, 1100);
  };
  document.addEventListener('selectionchange', onSelTool);
  // v3.90: si toglie uscendo dal PDF (prima restava, uno in più a ogni PDF aperto)
  addCleanup(() => { document.removeEventListener('selectionchange', onSelTool); clearTimeout(textToolTimer); });
  const eraseAt = e => {
    const hit = document.elementFromPoint(e.clientX, e.clientY);
    const g = hit && hit.closest && hit.closest('svg.pdf-ann [data-id], svg.pdf-occ [data-id]');
    if (g) removeAnnots([g.dataset.id]);
  };
  const tryCapture = (el, pid) => { try { el.setPointerCapture(pid); } catch { /* ignora */ } };
  // Calcola una fascia pulita per evidenziare/sottolineare/barrare anche trascinando in orizzontale su appunti a mano o scansioni
  const areaBoxOf = (el, p0, p1, mode) => {
    const sz = sizeOf(+el.dataset.p);
    const x = Math.min(p0[0], p1[0]);
    const w = Math.abs(p1[0] - p0[0]);
    let y = Math.min(p0[1], p1[1]);
    let h = Math.abs(p1[1] - p0[1]);
    if (mode === 'hl') {
      const minH = minBandOf(sz);
      if (h < minH) {
        const mid = (p0[1] + p1[1]) / 2;
        y = Math.max(0, mid - minH / 2);
        h = minH;
      }
    } else if (mode === 'ul' || mode === 'st') {
      const ulH = ulHOf(sz);
      if (h < ulH * 2) {
        const mid = (p0[1] + p1[1]) / 2;
        y = mode === 'ul' ? Math.max(0, mid - ulH) : Math.max(0, mid - ulH);
        h = ulH * 2;
      }
    }
    return [+x.toFixed(2), +y.toFixed(2), +w.toFixed(2), +h.toFixed(2)];
  };
  pagesEl.addEventListener('pointerdown', e => {
    const el = e.target.closest('.pdf-page');
    if (!el || e.target.closest('.pdf-pin, .pdf-sheet-tag')) return;
    if (e.pointerType === 'pen') { R.penSeen = true; app.classList.add('pen-seen'); }
    if (el.dataset.sheet && ['crop', 'occ'].includes(R.tool)) { if (e.button === 0) toast('Sui fogli per appunti si scrive e si disegna: Ritaglia e Occludi lavorano sulle pagine del PDF'); return; }
    // v4.50: su scansioni, PDF da app di appunti o zone senza testo selezionabile:
    // Evidenzia, Sottolinea e Barra disegnano subito una fascia/riga libera; col dito si scorre quando usi la penna
    if (['hl', 'ul', 'st'].includes(R.tool)) {
      if (ps && ps.id === e.pointerId) return;
      if (e.pointerType === 'touch' && R.penSeen) { pan = { id: e.pointerId, x: e.clientX, y: e.clientY }; return; }
      const noTextHere = el.dataset.text !== '1' || !hasNearbyText(el.querySelector('.textLayer'), e.clientX, e.clientY);
      if (noTextHere) {
        if (e.button > 0) return;
        e.preventDefault();
        tryCapture(el, e.pointerId);
        const svg = el.querySelector('svg.pdf-ann') || (drawAnnots(+el.dataset.p), el.querySelector('svg.pdf-ann'));
        const r = document.createElementNS(SVG_NS, 'rect');
        const isLine = R.tool !== 'hl';
        r.setAttribute('class', `ann-area live${isLine ? ' area-line' : (PDF_PASTEL_KEYS.has(R.color) ? ' pastel' : '')}`);
        r.setAttribute('fill', isLine ? pdfCol(R.color, 2) : pdfCol(R.color));
        r.setAttribute('rx', '1.5');
        svg.append(r);
        ink = { id: e.pointerId, el, occ: r, p0: pointInPage(el, e), area: R.tool };
        return;
      }
    }
    if (R.tool === 'shape') {
      if (e.pointerType === 'touch' && R.penSeen) { pan = { id: e.pointerId, x: e.clientX, y: e.clientY }; return; }
      if (e.button > 0) return;
      e.preventDefault();
      tryCapture(el, e.pointerId);
      const svg = el.querySelector('svg.pdf-ann') || (drawAnnots(+el.dataset.p), el.querySelector('svg.pdf-ann'));
      const g = document.createElementNS(SVG_NS, 'g');
      svg.append(g);
      const p0 = pointInPage(el, e);
      ink = { id: e.pointerId, el, shape: g, p0, box: [...p0, ...p0] };
      return;
    }
    if (R.tool === 'crop') {
      // v3.80: ritaglio di una parte della pagina (immagini, schemi, tabelle, anche nelle scansioni)
      if (e.pointerType === 'touch' && R.penSeen) { pan = { id: e.pointerId, x: e.clientX, y: e.clientY }; return; }
      if (e.button > 0) return;
      e.preventDefault();
      tryCapture(el, e.pointerId);
      const svg = el.querySelector('svg.pdf-ann') || (drawAnnots(+el.dataset.p), el.querySelector('svg.pdf-ann'));
      const r = document.createElementNS(SVG_NS, 'rect');
      r.setAttribute('class', 'ann-crop live');
      svg.append(r);
      ink = { id: e.pointerId, el, occ: r, p0: pointInPage(el, e), crop: true };
      return;
    }
    if (R.tool === 'occ') {
      if (e.pointerType === 'touch' && R.penSeen) { pan = { id: e.pointerId, x: e.clientX, y: e.clientY }; return; }
      if (e.button > 0) return;
      e.preventDefault();
      tryCapture(el, e.pointerId);
      const svg = el.querySelector('svg.pdf-occ') || (drawAnnots(+el.dataset.p), el.querySelector('svg.pdf-occ'));
      const r = document.createElementNS(SVG_NS, 'rect');
      r.setAttribute('class', 'ann-occ live');
      svg.append(r);
      ink = { id: e.pointerId, el, occ: r, p0: pointInPage(el, e) };
      return;
    }
    if (R.tool === 'pen' || R.tool === 'eraser') {
      if (e.pointerType === 'touch' && R.penSeen) { pan = { id: e.pointerId, x: e.clientX, y: e.clientY }; return; }
      if (e.button > 0 && !penErases(e)) return;
      e.preventDefault();
      tryCapture(el, e.pointerId);
      if (R.tool === 'eraser' || penErases(e)) {
        // con la gomma della penna i tratti diventano “toccabili” solo per la durata del gesto
        ink = { eraser: true, id: e.pointerId, restore: R.tool !== 'eraser' ? R.tool : null };
        if (ink.restore) app.dataset.tool = 'eraser';
        eraseAt(e);
        return;
      }
      const svg = el.querySelector('svg.pdf-ann') || (drawAnnots(+el.dataset.p), el.querySelector('svg.pdf-ann'));
      const path = document.createElementNS(SVG_NS, 'path');
      const isPastelM = R.inkW >= 6 && PDF_PASTEL_INKS.has(String(R.ink || '').toLowerCase());
      path.setAttribute('class', `ann-ink live ${R.inkW >= 6 ? (isPastelM ? 'marker pastel' : 'marker') : ''}`);
      path.setAttribute('stroke', R.ink);
      path.setAttribute('stroke-width', inkWNow());
      svg.append(path);
      ink = { id: e.pointerId, el, path, pts: [pointInPage(el, e)] };
      path.setAttribute('d', inkPath(ink.pts));
    }
  });
  const onInkMove = e => {
    if (pan && e.pointerId === pan.id) { scroller.scrollBy(pan.x - e.clientX, pan.y - e.clientY); pan.x = e.clientX; pan.y = e.clientY; return; }
    if (!ink || e.pointerId !== ink.id) return;
    if (ink.eraser) { eraseAt(e); return; }
    if (ink.shape) {
      ink.box = [...ink.p0, ...pointInPage(ink.el, e)];
      ink.shape.innerHTML = shapeSvg({ kind: R.shape, box: ink.box, color: R.ink, w: inkWNow(Math.min(R.inkW, 4)), id: '' }, true);
      return;
    }
    if (ink.occ) {
      const p1 = pointInPage(ink.el, e);
      if (ink.area) {
        ink.box = areaBoxOf(ink.el, ink.p0, p1, ink.area);
        if (ink.area === 'hl') {
          ['x', 'y', 'width', 'height'].forEach((k, i) => ink.occ.setAttribute(k, ink.box[i]));
        } else {
          const ulH = ulHOf(sizeOf(+ink.el.dataset.p));
          const ly = ink.area === 'ul' ? ink.box[1] + ink.box[3] - ulH : ink.box[1] + ink.box[3] * 0.52 - ulH / 2;
          ink.occ.setAttribute('x', ink.box[0]);
          ink.occ.setAttribute('y', ly.toFixed(2));
          ink.occ.setAttribute('width', ink.box[2]);
          ink.occ.setAttribute('height', ulH);
        }
        return;
      }
      const [x, y] = p1;
      const [x0, y0] = ink.p0;
      ink.box = [Math.min(x, x0), Math.min(y, y0), Math.abs(x - x0), Math.abs(y - y0)].map(v => +v.toFixed(2));
      ['x', 'y', 'width', 'height'].forEach((k, i) => ink.occ.setAttribute(k, ink.box[i]));
      return;
    }
    const evs = (e.getCoalescedEvents && e.getCoalescedEvents().length) ? e.getCoalescedEvents() : [e];
    for (const ev of evs) {
      const p = pointInPage(ink.el, ev);
      const l = ink.pts[ink.pts.length - 1];
      if (Math.hypot(p[0] - l[0], p[1] - l[1]) > 0.7) ink.pts.push(p);
    }
    ink.path.setAttribute('d', inkPath(ink.pts));
  };
  const endInk = e => {
    if (pan && e.pointerId === pan.id) { pan = null; return; }
    if (!ink || e.pointerId !== ink.id) return;
    const cur = ink;
    ink = null;
    if (cur.eraser) { if (cur.restore) app.dataset.tool = cur.restore; return; }
    const sc = R.scale || 1;
    if (cur.shape) {
      cur.shape.remove();
      const [x1, y1, x2, y2] = cur.box;
      if (Math.hypot(x2 - x1, y2 - y1) * sc > 5) addAnnots([{ id: uid(), type: 'shape', kind: R.shape, page: +cur.el.dataset.p, box: cur.box.map(v => +v.toFixed(2)), color: R.ink, w: inkWNow(Math.min(R.inkW, 4)), created: Date.now() }]);
      return;
    }
    if (cur.crop) {
      const box = cur.box;
      if (box && box[2] * sc > 10 && box[3] * sc > 10) cropFlow(+cur.el.dataset.p, box, cur.occ);
      else { cur.occ.remove(); toast('Trascina un riquadro intorno all’immagine da ritagliare'); }
      return;
    }
    if (cur.occ) {
      cur.occ.remove();
      if (cur.area) {
        if (cur.box && cur.box[2] * sc > 5) addAnnots([{ id: uid(), type: cur.area, color: R.color, page: +cur.el.dataset.p, rects: [cur.box], text: '', created: Date.now() }]);
        return;
      }
      if (cur.box && cur.box[2] * sc > 6 && cur.box[3] * sc > 4) addAnnots([{ id: uid(), type: 'occ', page: +cur.el.dataset.p, rects: [cur.box], created: Date.now() }]);
      return;
    }
    cur.path.remove();
    addAnnots([{ id: uid(), type: 'ink', page: +cur.el.dataset.p, color: R.ink, w: inkWNow(), ...(R.inkW >= 6 ? { m: 1 } : {}), pts: cur.pts, created: Date.now() }]);
  };
  window.addEventListener('pointermove', onInkMove);
  window.addEventListener('pointerup', endInk);
  window.addEventListener('pointercancel', endInk);
  addCleanup(() => { window.removeEventListener('pointermove', onInkMove); window.removeEventListener('pointerup', endInk); window.removeEventListener('pointercancel', endInk); });
  pagesEl.addEventListener('contextmenu', e => { if (R.tool === 'pen' || R.tool === 'eraser') e.preventDefault(); });
  twoFingerTap(pagesEl, () => undo(), () => (R.tool === 'pen' || R.tool === 'eraser') && R.penSeen);
  pagesEl.addEventListener('click', async e => {
    const pin = e.target.closest('.pdf-pin');
    if (pin) { const a = meta.annots.find(x => x.id === pin.dataset.ann); if (a) annotSheet(a); return; }
    const sx = e.target.closest('[data-sheetx]');
    if (sx) { removeSheet(sx.closest('.pdf-sheet').dataset.sheet); return; }
    if (e.target.closest('.pdf-sheet-tag')) return;
    const el = e.target.closest('.pdf-page');
    if (!el) return;
    const n = +el.dataset.p;
    const [x, y] = pointInPage(el, e);
    if (R.tool === 'note') {
      const text = await noteSheet('');
      if (text) addAnnots([{ id: uid(), type: 'note', page: n, x, y, note: text, created: Date.now() }]);
      return;
    }
    if (R.tool === 'text') {
      const fs = textFsOf(sizeOf(n));
      const t = await modal({ title: 'Testo sulla pagina', input: true, multiline: true, placeholder: 'Scrivi il testo', confirm: 'Aggiungi' });
      if (t) addAnnots([{ id: uid(), type: 'text', page: n, x, y: Math.max(0, y - fs * 0.7), text: t.slice(0, 1000), color: R.ink, fs, created: Date.now() }]);
      return;
    }
    if (R.tool === 'select') {
      const sel = document.getSelection();
      const occA = meta.annots.filter(o => o.page === n && o.type === 'occ').reverse().find(o => { const r = o.rects[0]; return x >= r[0] && x <= r[0] + r[2] && y >= r[1] && y <= r[1] + r[3]; });
      if (R.occQuiz) {
        if (occA) { if (R.occOpen.has(occA.id)) R.occOpen.delete(occA.id); else R.occOpen.add(occA.id); drawAnnots(n); }
        return;
      }
      if (sel && !sel.isCollapsed) return;
      const a = occA || hitAnnot(n, x, y) || hitShapeText(n, x, y);
      if (a) openAnnFromTap(a);
    } else if (['hl', 'ul', 'st'].includes(R.tool)) {
      const sel = document.getSelection();
      if (sel && !sel.isCollapsed) return;
      const a = hitAnnot(n, x, y) || hitShapeText(n, x, y);
      if (a) openAnnFromTap(a);
    }
  });

  // ---------- segnalibri
  const bookmarkTitle = async n => {
    try {
      let t = R.textCache.get(n);
      if (t == null) { const p = await R.doc.getPage(n); const tc = await p.getTextContent(); t = tc.items.map(i => i.str + (i.hasEOL ? '\n' : ' ')).join(''); R.textCache.set(n, t); }
      const line = t.split('\n').map(x => x.replace(/\s+/g, ' ').trim()).find(x => x.length > 3 && !/^\d+$/.test(x));
      return line ? line.slice(0, 70) : `Pagina ${n}`;
    } catch { return `Pagina ${n}`; }
  };
  const refreshBm = () => {
    const has = meta.bookmarks.some(b => b.page === R.cur);
    const btn = $('[data-pdf="bookmark"]', app);
    btn.setAttribute('aria-pressed', has);
    btn.classList.toggle('on', has);
    btn.querySelector('span').textContent = has ? `Segnato (${meta.bookmarks.filter(b => b.page === R.cur).length})` : 'Segnalibro';
    btn.title = has ? 'Aggiunge un altro segnalibro in questa pagina (B); col testo selezionato, il nome è quel testo' : 'Segnalibro su questa pagina (B); col testo selezionato, il nome è quel testo';
    $$('.pdf-page', pagesEl).forEach(el => el.classList.toggle('bm', meta.bookmarks.some(b => b.page === +el.dataset.p)));
    refreshPanel('marks');
    refreshPanel('pages');
  };
  const renameBookmark = async b => {
    const t = await modal({ title: 'Nome del segnalibro', input: true, value: b.title, confirm: 'Salva' });
    if (!t) return;
    b.title = t;
    saveSoon();
    refreshPanel('marks');
  };
  // v3.69: ogni tocco aggiunge un segnalibro (anche più d’uno nella stessa pagina), nel punto
  // in cui sei; il nome è il testo selezionato, se c’è. Niente finestra: si rinomina dal messaggio.
  const sortBm = () => meta.bookmarks.sort((x, y) => x.page - y.page || (x.y || 0) - (y.y || 0));
  const addBookmark = async (n = R.cur, sel = null) => {
    let title = '', y = 0;
    if (sel && sel.text) {
      n = sel.firstPage;
      title = sel.text.replace(/\s+/g, ' ').trim().slice(0, 120);
      const r = (sel.byPage.get(n) || [])[0];
      if (r) y = Math.max(0, Math.min(1, r[1] / sizeOf(n).height));
    } else {
      const el = pageEl(n);
      if (el) y = Math.max(0, Math.min(0.95, (scroller.scrollTop - pageTop(el)) / el.offsetHeight));
      title = await bookmarkTitle(n);
      if (meta.bookmarks.some(b => b.page === n && b.title === title)) title = `${title} (segue)`;
    }
    const b = { id: uid(), page: n, y: +y.toFixed(3), title: title || `Pagina ${n}`, created: Date.now() };
    meta.bookmarks.push(b);
    sortBm();
    saveSoon();
    refreshBm();
    toast(`Segnalibro “${b.title.slice(0, 60)}${b.title.length > 60 ? '…' : ''}” a pagina ${n}`, '', { label: 'Rinomina', fn: () => renameBookmark(b) });
  };
  const deleteBookmark = id => {
    const ex = meta.bookmarks.find(b => b.id === id);
    if (!ex) return;
    meta.bookmarks = meta.bookmarks.filter(b => b !== ex);
    markGone(meta, [ex.id]);
    saveSoon();
    refreshBm();
    toast(`Segnalibro “${ex.title.slice(0, 50)}” tolto`, '', { label: 'Annulla', fn: () => { unGone(meta, [ex.id]); meta.bookmarks.push(ex); sortBm(); saveSoon(); refreshBm(); } });
  };
  // il testo selezionato nel PDF, anche se toccando il pulsante la selezione è appena sparita
  const selForBm = () => {
    const s0 = readSelection() || (R.bmSel && Date.now() - R.bmSel.t < 5000 ? R.bmSel.s : null);
    R.bmSel = null;
    return s0;
  };
  // la selezione si legge appena tocchi il pulsante, prima che il tocco la faccia sparire
  app.addEventListener('pointerdown', e => {
    if (e.target.closest('[data-pdf="bookmark"], [data-pm="add"], [data-pdf="listen"]')) { const s1 = readSelection(); R.bmSel = s1 ? { s: s1, t: Date.now() } : null; }
  }, true);

  // ---------- v5.00: segnalibri dall’indice stampato
  const tocBar = document.createElement('div');
  tocBar.className = 'pdf-ocr-bar pdf-toc-bar';
  tocBar.hidden = true;
  tocBar.setAttribute('role', 'status');
  $('.pdf-main', app).prepend(tocBar);
  let tocCtl = null;
  const tocPaint = msg => {
    tocBar.hidden = false;
    tocBar.innerHTML = `<span class="pob-t">${esc(msg)}</span><button type="button" class="btn sm ghost" data-toc="stop">Ferma</button>`;
  };
  tocBar.addEventListener('click', e => { if (e.target.closest('[data-toc="stop"]') && tocCtl) tocCtl.abort(); });
  addCleanup(() => { if (tocCtl) tocCtl.abort(); });
  const tocAskOffset = async () => {
    const v = await modal({
      title: 'Che numero è stampato qui?',
      text: `Guarda la pagina ${R.cur} del PDF, quella aperta ora: scrivi il numero di pagina stampato sul foglio (in alto o in basso). Mi serve per sapere di quanto sono sfasate le pagine.`,
      input: true, value: '', placeholder: 'Es. 12', confirm: 'Usa questo numero'
    });
    if (!v) return null;
    const k = /^\d+$/.test(v.trim()) ? +v.trim() : romanToInt(v.trim());
    if (!k) { toast('Scrivi solo il numero, per esempio 12', 'err'); return null; }
    return R.cur - k;
  };
  const tocPreview = (res, n0) => new Promise(resolve => {
    const ok = res.list.filter(x => x.page);
    const sure = ok.filter(x => x.how !== 'guess').length;
    const mark = { both: ['✓', 'Numero stampato e titolo trovati'], num: ['✓', 'Numero stampato trovato'], title: ['✓', 'Titolo trovato nella pagina'], guess: ['≈', 'Stimata dallo sfasamento: controllala'] };
    const { el, close } = openSheet(`
      <h2>Segnalibri dall’indice</h2>
      <p class="hint">${ok.length} ${ok.length === 1 ? 'voce' : 'voci'} su ${res.list.length}: ${sure} ${sure === 1 ? 'pagina verificata' : 'pagine verificate'} (✓)${ok.length - sure ? `, ${ok.length - sure} ${ok.length - sure === 1 ? 'stimata' : 'stimate'} (≈)` : ''}${res.list.length - ok.length ? `, ${res.list.length - ok.length} senza pagina` : ''}. A destra: pagina stampata → pagina del PDF.</p>
      ${n0 ? `<p class="hint">I ${n0} segnalibri creati prima dall’indice verranno sostituiti; quelli messi da te restano.</p>` : ''}
      <ul class="pdf-plist toc-prev">${res.list.map(x => `<li class="bm-lv" style="--d:${(x.lv || 1) - 1}"><span class="toc-m ${x.how || 'none'}" title="${x.page ? mark[x.how][1] : 'Pagina non trovata'}">${x.page ? mark[x.how][0] : '✕'}</span><span class="pdf-pitem-t">${esc(x.title)}</span><span class="pdf-pitem-p">${esc(String(x.pp))} → ${x.page || '?'}</span></li>`).join('')}</ul>
      ${res.truncated ? '<p class="hint">L’indice era lungo e la risposta si è interrotta: se mancano voci in fondo, rifallo con meno pagine per volta.</p>' : ''}
      <div class="modal-actions">
        <button class="btn ghost" type="button" data-tp="off" title="Se le pagine sono sbagliate tutte della stessa quantità">Le pagine sono sfasate?</button>
        <button class="btn ghost" type="button" data-tp="no">Annulla</button>
        <button class="btn primary" type="button" data-tp="yes" ${ok.length ? '' : 'disabled'}>Crea ${ok.length} ${ok.length === 1 ? 'segnalibro' : 'segnalibri'}</button>
      </div>`, { label: 'Segnalibri dall’indice', onClose: v => resolve(v) });
    el.addEventListener('click', e => { const b = e.target.closest('[data-tp]'); if (b && !b.disabled) close(b.dataset.tp); });
  });
  const tocFlow = async () => {
    if (!R.doc) { toast('Aspetta che il PDF sia aperto'); return; }
    if (tocCtl) { toast('Sto già leggendo l’indice'); return; }
    const N = R.doc.numPages;
    const v = await modal({
      title: 'Segnalibri dall’indice',
      text: `In quali pagine del PDF c’è l’indice (il sommario)? Usa i numeri del contatore in alto, per esempio 5-8. Ogni voce diventa un segnalibro alla pagina giusta: confronto il numero stampato nel libro con quello delle pagine, così lo sfasamento non conta.${AI.ready() ? '' : ' Senza chiave AI leggo il testo delle pagine: sulle scansioni serve prima l’OCR.'}`,
      input: true, value: meta.tocPages || String(R.cur), placeholder: 'Es. 5-8', confirm: 'Leggi l’indice'
    });
    if (!v) return;
    const m = v.replace(/\s+/g, '').match(/^(\d+)(?:[-–—](\d+))?$/);
    const from = m ? +m[1] : 0, to = m ? +(m[2] || m[1]) : 0;
    if (!m || from < 1 || to < from || to > N) { toast(`Scrivi una pagina o un intervallo tra 1 e ${N}, per esempio 5-8`, 'err'); return; }
    if (to - from > 39) { toast('Al massimo 40 pagine di indice per volta', 'err'); return; }
    meta.tocPages = `${from}${to > from ? `-${to}` : ''}`;
    tocCtl = new AbortController();
    const signal = tocCtl.signal;
    try {
      tocPaint(AI.ready() ? `📑 ${AI.name()} legge l’indice (pagine ${meta.tocPages})…` : '📑 Leggo l’indice…');
      const read = await pdfTocRead({ doc: R.doc, blob: R.blob, from, to, signal, onWait: ms => tocPaint(`📑 ${AI.name()} è occupato: riprovo tra ${Math.round(ms / 1000)} secondi…`) });
      let entries = read.entries;
      if (R.destroyed) return;
      // quali livelli
      const lvs = new Set(entries.map(e => e.lv));
      if (lvs.size > 1) {
        tocBar.hidden = true;
        const cnt = k => entries.filter(e => e.lv <= k).length;
        const opts = [{ key: '1', label: `Solo i capitoli (${cnt(1)})` }, { key: '2', label: `Capitoli e paragrafi (${cnt(2)})` }];
        if (lvs.has(3)) opts.push({ key: '3', label: `Tutte le voci (${entries.length})` });
        const k = await actionSheet('Quali voci diventano segnalibri?', opts);
        if (!k) return;
        entries = entries.filter(e => e.lv <= +k);
      }
      let offset = null, res = null;
      for (;;) {
        res = await pdfTocMap(R.doc, entries, { offset, skip: { from, to }, signal, onProgress: (i, t) => { if (i === 1 || i % 3 === 0 || i === t) tocPaint(`📑 Cerco le pagine: voce ${i} di ${t}…`); } });
        if (R.destroyed) return;
        tocBar.hidden = true;
        // non trovo nessun numero stampato: chiedo lo sfasamento
        if (offset === null && res.est === null && !res.list.some(x => x.how && x.how !== 'guess')) {
          toast('Non riesco a leggere i numeri stampati sulle pagine: dimmi tu lo sfasamento');
          offset = await tocAskOffset();
          if (offset === null) return;
          continue;
        }
        const n0 = meta.bookmarks.filter(b => b.toc).length;
        const ans = await tocPreview(res, n0);
        if (ans === 'off') { const o = await tocAskOffset(); if (o === null) return; offset = o; tocPaint(`📑 Ricalcolo con lo sfasamento di ${o} pagine…`); continue; }
        if (ans !== 'yes') return;
        break;
      }
      // i segnalibri: sostituisco quelli fatti prima dall’indice, non tocco i tuoi
      const old = meta.bookmarks.filter(b => b.toc);
      if (old.length) { markGone(meta, old.map(b => b.id)); meta.bookmarks = meta.bookmarks.filter(b => !b.toc); }
      const mine = new Set(meta.bookmarks.map(b => `${b.page}|${tocCompact(b.title)}`));
      const now = Date.now();
      let made = 0;
      res.list.forEach((x, i) => {
        if (!x.page || mine.has(`${x.page}|${tocCompact(x.title)}`)) return;
        meta.bookmarks.push({ id: uid(), page: x.page, y: x.y || 0, title: x.title.slice(0, 120), created: now + i, toc: 1, lv: x.lv || 1, pp: String(x.pp), est: x.how === 'guess' ? 1 : 0 });
        made++;
      });
      sortBm();
      saveSoon();
      refreshBm();
      openPanel('marks');
      toast(`${made} ${made === 1 ? 'segnalibro creato' : 'segnalibri creati'} dall’indice${old.length ? ' (quelli di prima sono stati sostituiti)' : ''}`, '', {
        label: 'Annulla', fn: () => {
          const added = meta.bookmarks.filter(b => b.toc && b.created >= now);
          markGone(meta, added.map(b => b.id));
          meta.bookmarks = meta.bookmarks.filter(b => !added.includes(b));
          if (old.length) { unGone(meta, old.map(b => b.id)); meta.bookmarks.push(...old); }
          sortBm(); saveSoon(); refreshBm();
        }
      });
    } catch (err) {
      if (err && err.name === 'AbortError') toast('Lettura dell’indice fermata');
      else toast(err && err.message ? err.message : 'Non riesco a leggere l’indice', 'err');
    } finally {
      tocCtl = null;
      tocBar.hidden = true;
    }
  };

  // ---------- pannello laterale
  const openPanel = tab => {
    R.tab = tab || R.tab || 'marks';
    S().pdfPanel = R.tab;
    Settings.save();
    panel.hidden = false;
    app.classList.add('panel-open');
    $('[data-pdf="panel"]', app).setAttribute('aria-expanded', 'true');
    $$('[data-ptab]', panel).forEach(b => b.setAttribute('aria-selected', b.dataset.ptab === R.tab));
    syncDragBtn();
    drawPanel();
    if (R.doc && window.innerWidth >= 900 && !R.dragging) zoomTo(R.zoom);
  };
  const closePanel = () => {
    panel.hidden = true;
    app.classList.remove('panel-open');
    $('[data-pdf="panel"]', app).setAttribute('aria-expanded', 'false');
    syncDragBtn();
    S().pdfPanel = '';
    Settings.save();
    R.thumbIo?.disconnect();
    if (R.doc && window.innerWidth >= 900) zoomTo(R.zoom);
  };
  const refreshPanel = tab => { if (!panel.hidden && R.tab === tab) drawPanel(); };
  const drawPanel = () => {
    R.thumbIo?.disconnect();
    if (!R.doc && R.tab !== 'drag' && R.tab !== 'marks' && R.tab !== 'notes') { panelBody.innerHTML = '<p class="hint">Apro il PDF…</p>'; return; }
    ({ pages: drawThumbs, marks: drawMarks, figs: drawFigs, notes: drawNotes, search: drawSearch, drag: drawDrag }[R.tab] || drawMarks)();
  };

  function drawMarks() {
    panelBody.innerHTML = `
      ${meta.bookmarks.length > 3 ? `<input type="search" class="input search pdf-bm-q" id="bmQ" placeholder="Cerca tra i segnalibri e l’indice" aria-label="Cerca tra i segnalibri">` : ''}
      <button class="btn sm block" type="button" data-pm="add">Aggiungi un segnalibro qui (pagina ${R.cur})</button>
      <button class="btn sm block" type="button" data-bmtoc title="Ogni voce dell’indice stampato diventa un segnalibro alla pagina giusta">📑 ${meta.bookmarks.some(b => b.toc) ? 'Rifai i segnalibri dall’indice stampato' : 'Segnalibri dall’indice stampato'}</button>
      ${meta.bookmarks.length ? `<button class="btn sm block" type="button" data-bmall>Collega i segnalibri alle sezioni</button>` : ''}
      ${meta.bookmarks.length ? `<ul class="pdf-plist">${meta.bookmarks.map(b => {
        const linked = refsOfBookmark(meta.id, b.id);
        return `
        <li class="${linked.length ? 'has-sec' : ''}${b.toc ? ' bm-lv' : ''}"${b.toc ? ` style="--d:${Math.max(0, (b.lv || 1) - 1)}"` : ''}><button type="button" class="pdf-pitem ${b.page === R.cur ? 'cur' : ''}" data-go="${b.page}" data-goy="${b.y || 0}"${b.toc ? ` title="Dall’indice: pagina stampata ${esc(b.pp || '')}${b.est ? ', posizione stimata' : ''}"` : ''}>
          <span class="pdf-bm-ic">${ICON_BM}</span><span class="pdf-pitem-t">${esc(b.title)}</span><span class="pdf-pitem-p">${b.est ? '≈ ' : ''}p. ${b.page}</span></button>
          <button type="button" class="btn sm ghost" data-bmlink="${b.id}" aria-label="Collega a una sezione" title="Collega a una sezione del notebook">🔗</button>
          <button type="button" class="btn sm ghost" data-bmren="${b.id}" aria-label="Rinomina">✎</button>
          <button type="button" class="btn sm ghost" data-bmdel="${b.id}" aria-label="Elimina">✕</button>
          ${linked.length ? `<div class="bm-secs">${linked.map(x => `<a class="bm-sec" href="#/sec/${x.id}">→ ${esc(x.title)}</a>`).join('')}</div>` : ''}</li>`;
      }).join('')}</ul>`
        : '<p class="hint">Nessun segnalibro. Seleziona un titolo o una frase e tocca “Segnalibro” (nella barra della selezione o in alto, o premi B): il nome sarà quel testo. Puoi metterne quanti vuoi nella stessa pagina.</p>'}
      <h3 class="sub3">Indice del PDF</h3>
      <div id="pdfOutline"><p class="hint">Carico l’indice…</p></div>`;
    drawOutline();
    $('#bmQ', panelBody)?.addEventListener('input', e => {
      const f = foldAccents(e.target.value.trim());
      $$('.pdf-plist li', panelBody).forEach(li => { li.hidden = !!f && !foldAccents(li.textContent).includes(f); });
    });
  }
  async function drawOutline() {
    const box = $('#pdfOutline', panelBody);
    if (!box || !R.doc) return;
    if (!R.outline) {
      try { R.outline = (await R.doc.getOutline()) || []; } catch { R.outline = []; }
    }
    if (!box.isConnected) return;
    const flat = [];
    const walk = (items, d) => items.forEach(it => { if (flat.length < 400) { flat.push({ it, d }); if (d < 2 && it.items?.length) walk(it.items, d + 1); } });
    walk(R.outline, 0);
    box.innerHTML = flat.length
      ? `<button class="btn sm block" type="button" data-olbm>Trasforma l’indice in segnalibri</button>
        <ul class="pdf-plist outline">${flat.map(({ it, d }, i) => `<li style="--d:${d}"><button type="button" class="pdf-pitem" data-ol="${i}"><span class="pdf-pitem-t">${esc(String(it.title || '').trim() || 'Senza titolo')}</span></button></li>`).join('')}</ul>`
      : '<p class="hint">Questo PDF non ha un indice: i segnalibri li crei tu, pagina per pagina.</p>';
    const pageOf = async it => {
      let dest = it.dest;
      if (typeof dest === 'string') dest = await R.doc.getDestination(dest);
      if (!Array.isArray(dest) || !dest[0]) return null;
      const ref = dest[0];
      return (typeof ref === 'number' ? ref : await R.doc.getPageIndex(ref)) + 1;
    };
    box.onclick = async e => {
      if (e.target.closest('[data-olbm]')) {
        // l’indice interno del PDF diventa segnalibri dell’app, da collegare poi alle sezioni
        const deep = flat.some(x => x.d > 0);
        const lvl = deep ? await actionSheet('Quali voci dell’indice?', [{ key: '0', label: 'Solo i capitoli (primo livello)' }, { key: '1', label: 'Capitoli e paragrafi' }]) : '0';
        if (lvl === null || lvl === undefined) return;
        const have = new Set(meta.bookmarks.map(b => b.page));
        let n = 0;
        for (const { it, d } of flat) {
          if (d > +lvl) continue;
          let pg = null;
          try { pg = await pageOf(it); } catch { pg = null; }
          if (!pg || have.has(pg)) continue;
          have.add(pg);
          meta.bookmarks.push({ id: uid(), page: pg, title: String(it.title || '').trim().slice(0, 120) || `Pagina ${pg}`, created: Date.now() + n });
          n++;
        }
        meta.bookmarks.sort((x, y) => x.page - y.page);
        saveSoon();
        refreshBm();
        toast(n ? `${n} segnalibri creati dall’indice: ora puoi collegarli alle sezioni` : 'Le pagine dell’indice hanno già un segnalibro');
        refreshPanel('marks');
        return;
      }
      const b = e.target.closest('[data-ol]');
      if (!b) return;
      try {
        let dest = flat[+b.dataset.ol].it.dest;
        if (typeof dest === 'string') dest = await R.doc.getDestination(dest);
        if (!Array.isArray(dest) || !dest[0]) return;
        const ref = dest[0];
        const idx = typeof ref === 'number' ? ref : await R.doc.getPageIndex(ref);
        goTo(idx + 1, { flash: true });
        if (window.innerWidth < 900) closePanel();
      } catch { toast('Questa voce non porta a una pagina'); }
    };
  }
  // v5.13: il filtro delle note, come il pannello dei commenti: per tipo, per colore, per testo
  const NOTE_TYPES = [['hl', 'Evidenziate'], ['ul', 'Sottolineate'], ['st', 'Barrate'], ['note', 'Note'], ['text', 'Testi'], ['shape', 'Forme'], ['occ', 'Occlusioni']];
  const noteMatch = a => (!R.nf.type || a.type === R.nf.type) && (!R.nf.color || (a.color || 'y') === R.nf.color) && (!R.nf.q || foldAccents(`${a.text || ''} ${a.note || ''} ${a.t || ''}`).includes(foldAccents(R.nf.q)));
  function drawNotes() {
    const all = [...meta.annots].filter(a => a.type !== 'ink');
    const types = NOTE_TYPES.filter(([k]) => all.some(a => a.type === k));
    const colors = PDF_COLORS.map(c => c[0]).filter(k => all.some(a => ['hl', 'ul', 'st'].includes(a.type) && (a.color || 'y') === k));
    const filt = all.length > 3 ? `<div class="pn-filter">
        <input type="search" class="input" data-nf="q" placeholder="Cerca nelle note e nel testo evidenziato" value="${esc(R.nf.q)}">
        <div class="pn-chips">${types.length > 1 ? `<button type="button" class="sf-chip ${R.nf.type ? '' : 'on'}" data-nft="">Tutte</button>${types.map(([k, l]) => `<button type="button" class="sf-chip ${R.nf.type === k ? 'on' : ''}" data-nft="${k}">${l}</button>`).join('')}` : ''}
        ${colors.length > 1 ? colors.map(k => `<button type="button" class="rt-dot pdf-hl-dot ${R.nf.color === k ? 'on' : ''}" data-nfc="${k}" style="--dot:${pdfCol(k)}" title="${esc(pdfColLabel(k))}" aria-label="Solo ${esc(pdfColLabel(k))}"></button>`).join('') : ''}</div>
      </div>` : '';
    const list = all.filter(noteMatch).sort((a, b) => a.page - b.page || (a.rects?.[0]?.[1] ?? a.y ?? 0) - (b.rects?.[0]?.[1] ?? b.y ?? 0));
    const inks = meta.annots.filter(a => a.type === 'ink').length;
    const used = PDF_COLORS.map(c => c[0]).filter(k => meta.annots.some(a => ['hl', 'ul'].includes(a.type) && (a.color || 'y') === k));
    const head = `
      <div class="pdf-notes-head">
        <button class="btn sm primary block" type="button" data-pn2="make" ${meta.annots.some(a => (['hl', 'ul'].includes(a.type) && (a.text || a.note)) || (a.type === 'note' && a.note)) ? '' : 'disabled'}>Crea appunti dalle evidenziazioni</button>
        <div class="pdf-legend-mini">${used.length ? used.map(k => `<span class="pdf-legend-chip"><span class="rt-dot pdf-hl-dot" style="--dot:${pdfCol(k)}" aria-hidden="true"></span>${esc(pdfColLabel(k))}</span>`).join('') : ''}
          <button class="btn sm ghost" type="button" data-pn2="legend">${Object.keys(pdfLegend()).length ? 'Modifica la legenda' : 'Dai un significato ai colori'}</button></div>
      </div>`;
    panelBody.innerHTML = list.length || inks || filt ? `${head}${filt}
      ${!list.length && filt ? '<p class="hint">Nessuna nota con questo filtro.</p>' : ''}
      <ul class="pdf-plist">${list.map(a => `
        <li><button type="button" class="pdf-pitem note-item" data-go="${a.page}" data-annid="${a.id}">
          <span class="pdf-swatch ${a.type}" style="--dot:${a.type === 'note' ? 'var(--accent)' : a.type === 'occ' ? '#f5cf86' : pdfCol(a.color, a.type === 'ul' ? 2 : 1)}"></span>
          <span class="pdf-pitem-t">${a.type === 'occ' ? 'Occlusione' : ''}${a.text ? esc(a.text.slice(0, 160)) : ''}${a.note ? `<em>${esc(a.note.slice(0, 160))}</em>` : ''}${!a.text && !a.note && a.type !== 'occ' ? '<em>Senza testo</em>' : ''}</span>
          <span class="pdf-pitem-p">${isSheetPage(a.page) ? 'foglio' : `p. ${a.page}`}</span></button></li>`).join('')}</ul>
      ${inks ? `<p class="hint">${inks} ${inks === 1 ? 'tratto' : 'tratti'} a penna.</p>` : ''}`
      : `${head}<p class="hint">Le evidenziazioni, le sottolineature e le note compaiono qui, in ordine di pagina. Con “Crea appunti dalle evidenziazioni” diventano una sezione, divise per colore.</p>`;
  }
  // ---------- v5.13: ricerca avanzata (pannello Cerca + barra di ricerca in alto)
  const findOpts = () => ({ mode: 'all', whole: false, cs: false, near: 0, scope: 'doc', ...(S().pdfFindOpts || {}) });
  const setFindOpt = (k, v) => { S().pdfFindOpts = { ...findOpts(), [k]: v }; Settings.save(); };
  let searchRaw = '';
  const findHist = () => (Array.isArray(S().pdfFindHist) ? S().pdfFindHist : []);
  const histAdd = q => { S().pdfFindHist = [q, ...findHist().filter(x => x !== q)].slice(0, 8); Settings.save(); };
  const pageText = async n => {
    if (R.textCache.has(n)) return R.textCache.get(n);
    const p = await R.doc.getPage(n);
    const tc = await p.getTextContent();
    const t = tc.items.map(i => i.str + (i.hasEOL ? '\n' : ' ')).join('');
    R.textCache.set(n, t);
    return t;
  };
  // il testo già indicizzato di questo PDF (più veloce), se c’è
  const idxText = async () => {
    if (R.idxText !== undefined) return R.idxText;
    try { R.idxText = (await DB.run('pdftext', 'readonly', tx => tx.objectStore('pdftext').get(meta.id)))?.pages || null; } catch { R.idxText = null; }
    if (R.idxText && R.idxText.length !== meta.pages) R.idxText = null;
    return R.idxText;
  };
  // da che pagina a che pagina, secondo “Dove”
  const scopeRange = o => {
    if (o.scope === 'range') { const a = Math.max(1, Math.min(meta.pages, +o.from || 1)); return [a, Math.max(a, Math.min(meta.pages, +o.to || meta.pages))]; }
    if (o.scope === 'chap') {
      const bms = [...meta.bookmarks].map(b => Math.floor(b.page)).filter(n => n >= 1).sort((x, y) => x - y);
      const a = bms.filter(n => n <= R.cur).pop() || 1;
      const next = bms.find(n => n > a);
      return [a, next ? next - 1 : meta.pages];
    }
    return [1, meta.pages];
  };
  const hitAt = idx => {
    const F = R.find;
    if (!F) return null;
    let k = idx;
    for (const pg of F.pages) { if (k < pg.hits.length) return { n: pg.n, k }; k -= pg.hits.length; }
    return null;
  };
  const idxOf = (n, k) => { let i = 0; for (const pg of R.find.pages) { if (pg.n === n) return i + Math.min(k, pg.hits.length - 1); i += pg.hits.length; } return 0; };
  const curKOn = n => { const F = R.find; if (!F || F.idx < 0) return -1; const h = hitAt(F.idx); return h && h.n === n ? h.k : -1; };
  const markPage = n => {
    const el = pageEl(n);
    const tl = el && el.classList.contains('ready') && el.querySelector('.textLayer');
    if (!tl) return null;
    const F = R.find;
    return pdfMarkLayer(tl, F && F.total ? F.Q : null, curKOn(n));
  };
  const markAll = () => { [...R.rendered.keys()].forEach(n => markPage(n)); };
  const scrollToMark = m => {
    const r = m.getBoundingClientRect(), sr = scroller.getBoundingClientRect();
    scroller.scrollTop += r.top - sr.top - scroller.clientHeight * 0.3;
    if (r.left < sr.left || r.right > sr.right) scroller.scrollLeft += r.left - sr.left - scroller.clientWidth * 0.3;
  };
  // porta in vista il risultato numero idx (fra tutti quelli del PDF)
  const showHit = idx => {
    const F = R.find;
    if (!F || !F.total) return;
    F.idx = ((idx % F.total) + F.total) % F.total;
    const h = hitAt(F.idx);
    paintFindBar();
    if (!panel.hidden && R.tab === 'search') $$('[data-pfh]', panelBody).forEach(b => b.classList.toggle('cur', b.dataset.pfh === `${h.n}:${h.k}`));
    const el = pageEl(h.n);
    if (h.n !== R.cur) remember();
    if (el && el.classList.contains('ready') && el.dataset.scale === R.scale.toFixed(4)) {
      [...R.rendered.keys()].forEach(n => { if (n !== h.n) markPage(n); });
      const m = markPage(h.n);
      if (m) scrollToMark(m); else goTo(h.n);
      F.pending = false;
    } else {
      F.pending = true;
      goTo(h.n);
    }
  };
  // chiamata quando una pagina è disegnata: segni della ricerca (e il risultato corrente in vista)
  const applyHit = n => {
    const F = R.find;
    if (!F || !F.total) return;
    const m = markPage(n);
    const h = F.idx >= 0 ? hitAt(F.idx) : null;
    if (F.pending && h && h.n === n) { F.pending = false; if (m) scrollToMark(m); }
  };
  const clearFind = () => {
    R.searchToken++;
    R.find = null;
    $$('mark.pdf-term', pagesEl).forEach(m => m.replaceWith(document.createTextNode(m.textContent)));
    $$('.textLayer span', pagesEl).forEach(sp => sp.normalize());
    paintFindBar();
  };
  const runFind = async (raw, { jump = null, fromBar = false, opts: forced = null } = {}) => {
    const o = forced || findOpts();
    searchRaw = String(raw || '').trim();
    const Q = PdfFind.parse(searchRaw, o);
    const token = ++R.searchToken;
    $$('mark.pdf-term', pagesEl).forEach(m => m.replaceWith(document.createTextNode(m.textContent)));
    if (!Q) { R.find = null; paintFindBar(); if (!panel.hidden && R.tab === 'search') drawSearch(); return; }
    histAdd(searchRaw);
    const F = R.find = { Q, o, pages: [], total: 0, idx: -1, busy: true, others: [], unindexed: 0, prog: 'Cerco…' };
    paintFindBar();
    if (!panel.hidden && R.tab === 'search') drawSearch();
    const [a, b] = o.scope === 'all' ? [1, meta.pages] : scopeRange(o);
    const idx = await idxText();
    for (let n = a; n <= b; n++) {
      if (token !== R.searchToken || R.destroyed) return;
      let t = R.textCache.get(n);
      if (t === undefined && idx) t = idx[n - 1];
      if (t === undefined) { try { t = await pageText(n); } catch { continue; } }
      const hits = PdfFind.run(t, Q);
      if (hits.length) { F.pages.push({ n, hits, text: t }); F.total += hits.length; }
      if (n % 25 === 0) { F.prog = `Cerco… pagina ${n} di ${b}`; paintFindBar(); paintInfo(); await new Promise(r => setTimeout(r, 0)); }
      if (F.total >= 3000) { F.capped = true; break; }
    }
    // “Tutti i PDF”: gli altri dal loro testo indicizzato
    if (o.scope === 'all') {
      try { await loadPdfTextKeys(); await loadPdfText(); } catch { /* niente */ }
      for (const pm of state.pdfs) {
        if (pm.id === meta.id) continue;
        if (token !== R.searchToken || R.destroyed) return;
        const pages = pdfText.get(pm.id);
        if (!pages) { if (localPdfIds.has(pm.id)) F.unindexed++; continue; }
        const res = [];
        let tot = 0;
        pages.forEach((t, i) => { const hits = PdfFind.run(t, Q); if (hits.length) { res.push({ n: i + 1, hits, text: t }); tot += hits.length; } });
        if (res.length) F.others.push({ pm, pages: res, total: tot });
      }
    }
    if (token !== R.searchToken) return;
    F.busy = false;
    F.prog = '';
    if (F.total) {
      if (jump) F.idx = idxOf(jump.n, jump.k || 0);
      else if (fromBar) { const pg = F.pages.find(x => x.n >= R.cur); F.idx = pg ? F.pages.slice(0, F.pages.indexOf(pg)).reduce((s2, x) => s2 + x.hits.length, 0) : 0; }
    }
    if (!panel.hidden && R.tab === 'search') drawSearch();
    markAll();
    paintFindBar();
    if (F.total && F.idx >= 0) showHit(F.idx);
    else if (jump) goTo(jump.n);
  };
  // la barra in alto, come nei lettori PDF: parola, ▲ ▼, “3 di 25”
  const findBar = $('#pdfFindBar', app);
  const paintFindBar = () => {
    findBar.hidden = !R.findOpen;
    if (!R.findOpen) return;
    const inp = $('#pfBarQ', findBar);
    if (document.activeElement !== inp) inp.value = searchRaw;
    const F = R.find;
    const h = F && F.idx >= 0 ? hitAt(F.idx) : null;
    $('.pf-count', findBar).innerHTML = !F ? '' : F.busy ? esc(F.prog) : F.total ? `${h ? F.idx + 1 : '–'}/${F.total}${F.capped ? '+' : ''}${h ? `<span class="pf-cp"> · p. ${h.n}</span>` : ''}` : 'Nessuno';
    $$('[data-pfb="prev"], [data-pfb="next"]', findBar).forEach(b => { b.disabled = !(F && F.total); });
  };
  const openFind = () => {
    R.findOpen = true;
    paintFindBar();
    const inp = $('#pfBarQ', findBar);
    setTimeout(() => { inp.focus(); inp.select(); }, 20);
  };
  const closeFind = () => { R.findOpen = false; clearFind(); paintFindBar(); if (!panel.hidden && R.tab === 'search') drawSearch(); };
  findBar.addEventListener('click', e => {
    const b = e.target.closest('[data-pfb]');
    if (!b) return;
    const k = b.dataset.pfb;
    if (k === 'next' && R.find?.total) showHit(R.find.idx + 1);
    else if (k === 'prev' && R.find?.total) showHit(R.find.idx < 0 ? R.find.total - 1 : R.find.idx - 1);
    else if (k === 'opts') openPanel('search');
    else if (k === 'close') closeFind();
  });
  $('#pfBarQ', findBar).addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.preventDefault(); closeFind(); return; }
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const v = e.target.value.trim();
    if (v !== searchRaw || !R.find) runFind(v, { fromBar: true });
    else if (R.find.total) showHit(e.shiftKey ? R.find.idx - 1 : R.find.idx + 1);
  });
  const MODES_F = [['all', 'Tutte le parole', 'Le pagine che hanno tutte le parole (anche lontane)'], ['any', 'Una qualsiasi', 'Le pagine con almeno una delle parole'], ['phrase', 'Frase esatta', 'Le parole in quest’ordine, una dopo l’altra']];
  const paintInfo = () => {
    const el = $('#pdfSearchInfo', panelBody);
    if (!el) return;
    const F = R.find;
    el.innerHTML = !F ? (searchRaw ? 'Scrivi almeno una parola.' : 'Cerca una o più parole in tutte le pagine.')
      : F.busy ? esc(F.prog)
      : `${F.total ? `<b>${F.total}${F.capped ? '+' : ''}</b> ${F.total === 1 ? 'risultato' : 'risultati'} in <b>${F.pages.length}</b> ${F.pages.length === 1 ? 'pagina' : 'pagine'}` : 'Nessun risultato in questo PDF'}${F.o.scope === 'all' ? ` · in altri PDF: ${F.others.reduce((a, x) => a + x.total, 0)}` : ''}
         ${F.Q.groups.length > 1 || F.Q.groups[0].alts.length > 1 ? `<span class="pf-legend">${F.Q.groups.map((g, i) => `<mark class="hit hg${i % 5}">${esc(g.alts.join(' | '))}</mark>`).join(' ')}</span>` : ''}`;
  };
  function drawSearch() {
    const o = findOpts();
    const F = R.find;
    const pageBlock = (pg, keyOf, max = 3) => `
      <div class="pf-pg">
        <button type="button" class="pf-ph" ${keyOf(pg.n, 0)}><b>p. ${pg.n}</b><small>${pg.hits.length} ${pg.hits.length === 1 ? 'risultato' : 'risultati'}</small></button>
        <ul class="pdf-plist">${pg.hits.slice(0, max).map((h, k) => `<li><button type="button" class="pdf-pitem" ${keyOf(pg.n, k)}><span class="pdf-pitem-t">${PdfFind.snippet(pg.text, pg.hits, k)}</span></button></li>`).join('')}</ul>
        ${pg.hits.length > max ? `<button type="button" class="btn sm ghost pf-more" ${keyOf(pg.n, max)}>+ altri ${pg.hits.length - max} su questa pagina</button>` : ''}
      </div>`;
    const here = F ? F.pages.slice(0, 300).map(pg => pageBlock(pg, (n, k) => `data-pfh="${n}:${k}"`)).join('') : '';
    const others = F && F.o.scope === 'all' ? F.others.map(x => `
      <h4 class="pf-pdf">📄 ${esc(x.pm.name)} <small>${x.total} in ${x.pages.length} ${x.pages.length === 1 ? 'pagina' : 'pagine'}</small></h4>
      ${x.pages.slice(0, 40).map(pg => pageBlock(pg, (n, k) => `data-pfo-pdf="${x.pm.id}" data-pfo-n="${n}" data-pfo-k="${k}"`, 2)).join('')}`).join('') : '';
    panelBody.innerHTML = `
      <form class="pdf-search pf-form" id="pdfSearchForm">
        <input type="search" class="input" id="pdfQ" placeholder="Una o più parole, &quot;frase&quot;, -escludi, cuor*" value="${esc(searchRaw)}" aria-label="Cerca nel PDF" enterkeyhint="search">
        <button class="btn sm primary" type="submit">Cerca</button>
      </form>
      <div class="pf-opts">
        <span class="seg sm" role="group" aria-label="Come cercare">${MODES_F.map(([k, l, t]) => `<button type="button" data-pfm="${k}" aria-pressed="${o.mode === k}" title="${esc(t)}">${l}</button>`).join('')}</span>
        <label class="check"><input type="checkbox" data-pfo="whole" ${o.whole ? 'checked' : ''}><span>Parola intera</span></label>
        <label class="check"><input type="checkbox" data-pfo="cs" ${o.cs ? 'checked' : ''}><span>Maiuscole e minuscole</span></label>
        <label class="pf-sel"><span>Vicine</span><select class="input" data-pfo="near" ${o.mode === 'all' ? '' : 'disabled'}>${[[0, 'ovunque nella pagina'], [5, 'entro 5 parole'], [10, 'entro 10 parole'], [30, 'entro 30 parole']].map(([v, l]) => `<option value="${v}" ${+o.near === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <label class="pf-sel"><span>Dove</span><select class="input" data-pfo="scope">${[['doc', 'Tutto il PDF'], ['chap', 'Questo capitolo (dai segnalibri)'], ['range', 'Da pagina… a pagina…'], ['all', 'Tutti i PDF']].map(([v, l]) => `<option value="${v}" ${o.scope === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <span class="pf-range" ${o.scope === 'range' ? '' : 'hidden'}>da <input class="input" type="number" min="1" max="${meta.pages}" data-pfo="from" value="${+o.from || 1}"> a <input class="input" type="number" min="1" max="${meta.pages}" data-pfo="to" value="${+o.to || meta.pages}"></span>
      </div>
      <details class="pf-help"><summary>Come scrivere la ricerca</summary>
        <ul>
          <li><b>vago glossofaringeo</b>: le pagine con tutte e due le parole (o una sola, con “Una qualsiasi”)</li>
          <li><b>"nucleo ambiguo"</b>: la frase esatta, parola per parola</li>
          <li><b>vago -cuore</b>: con vago, ma senza cuore</li>
          <li><b>cardi*</b>: le parole che iniziano così (cardiaco, cardiopatia…); <b>?</b> sta per una lettera</li>
          <li><b>vago | ipoglosso</b> (o <b>vago OR ipoglosso</b>): l’una o l’altra, insieme alle altre parole</li>
          <li>Gli accenti non contano e le parole spezzate a capo col trattino si trovano lo stesso. Ogni parola ha il suo colore sulla pagina.</li>
        </ul>
      </details>
      ${findHist().length ? `<div class="pf-hist">${findHist().map(q => `<button type="button" class="sf-chip" data-pfq="${esc(q)}">${esc(q)}</button>`).join('')}</div>` : ''}
      <p class="hint" id="pdfSearchInfo"></p>
      ${F && F.unindexed ? `<p class="hint">${F.unindexed} ${F.unindexed === 1 ? 'PDF non è ancora indicizzato' : 'PDF non sono ancora indicizzati'}. <button type="button" class="btn sm" data-pfx="index">Indicizza ora</button></p>` : ''}
      <div class="pf-res" id="pdfSearchList">${here}${others}</div>`;
    paintInfo();
    $('#pdfSearchForm', panelBody).addEventListener('submit', e => { e.preventDefault(); runFind($('#pdfQ', panelBody).value); });
    if (!searchRaw) setTimeout(() => $('#pdfQ', panelBody)?.focus(), 30);
  }
  // v3.39: galleria delle figure del PDF, trovate pagina per pagina
  function drawFigs() {
    if (!R.figs) R.figs = { list: [], next: 1, busy: false, done: false };
    const F = R.figs;
    panelBody.innerHTML = `
      <p class="hint" id="figHint"></p>
      <div class="fig-grid" id="figGrid"></div>
      <button class="btn sm block" type="button" id="figMore" hidden>Continua a cercare</button>`;
    const grid = $('#figGrid', panelBody);
    const hint = $('#figHint', panelBody);
    const thumbIo = new IntersectionObserver(ens => ens.forEach(en => { if (en.isIntersecting) { thumbIo.unobserve(en.target); drawFigThumb(en.target); } }), { root: panelBody, rootMargin: '300px 0px' });
    R.thumbIo = thumbIo;
    const tile = (f, k) => `<button type="button" class="fig-tile" data-fig="${k}" aria-label="Figura a pagina ${f.page}"><canvas></canvas><span class="fig-p">p. ${f.page}</span></button>`;
    const addTiles = from => {
      grid.insertAdjacentHTML('beforeend', F.list.slice(from).map((f, i) => tile(f, from + i)).join(''));
      $$('.fig-tile:not([data-obs])', grid).forEach(t => { t.dataset.obs = '1'; thumbIo.observe(t); });
    };
    const paintHint = () => {
      hint.textContent = F.done
        ? (F.list.length ? `${F.list.length} figure in ${meta.pages} pagine. Tocca una figura per aggiungerla a una sezione o farne l’esercizio delle etichette.` : 'Non ho trovato figure in questo PDF: se è una scansione o le slide sono immagini intere, usa “Figura da PDF” in Modifica per ritagliarle a mano.')
        : `Cerco le figure: pagina ${Math.min(F.next, meta.pages)} di ${meta.pages}${F.list.length ? `, ${F.list.length} trovate` : ''}…`;
    };
    addTiles(0);
    paintHint();
    const scan = async () => {
      if (F.busy || F.done) return;
      F.busy = true;
      const stopAt = Math.min(meta.pages, F.next + 59);
      while (F.next <= stopAt) {
        if (R.tab !== 'figs' || !grid.isConnected) { F.busy = false; return; }
        const n = F.next++;
        try {
          const { boxes } = await findPageImages(R.doc, n);
          const before = F.list.length;
          boxes.forEach(b => F.list.push({ page: n, box: b }));
          if (F.list.length > before) addTiles(before);
        } catch { /* pagina illeggibile */ }
        if (n % 5 === 0) paintHint();
      }
      F.busy = false;
      if (F.next > meta.pages) F.done = true;
      paintHint();
      const more = $('#figMore', panelBody);
      if (more) more.hidden = F.done;
    };
    $('#figMore', panelBody).onclick = () => { $('#figMore', panelBody).hidden = true; scan(); };
    scan();
    grid.onclick = async e => {
      const t = e.target.closest('[data-fig]');
      if (!t) return;
      const f = F.list[+t.dataset.fig];
      const choice = await actionSheet(`Figura di pagina ${f.page}`, [
        { key: 'go', label: 'Vai alla pagina' },
        { key: 'add', label: 'Aggiungi a una sezione' },
        { key: 'labels', label: 'Aggiungi a una sezione e fai l’esercizio delle etichette' },
        { key: 'side', label: 'Apri la pagina di fianco' },
        { key: 'anat', label: 'Salva nell’atlante di anatomia' },
        { key: 'atlas', label: 'Salva nell’atlante diagnostico' },
        { key: 'save', label: 'Scarica l’immagine' }
      ]);
      if (choice === 'go') { goTo(f.page, { flash: true }); if (window.innerWidth < 900) closePanel(); return; }
      if (choice === 'side') { Split.show({ kind: 'pdf', id: meta.id, page: f.page }); return; }
      if (!choice) return;
      // v3.81: le figure trovate da sole sono solo il disegno; qui si allargano alle etichette e si sistemano
      const fixed = await cropEditor({ doc: R.doc, page: f.page, box: f.box, title: `${meta.name}, pagina ${f.page}`, autoLabels: true });
      if (!fixed) return;
      f.box = fixed;
      const withAnns = await askCropAnnots(meta, f.page, f.box, sizeOf(f.page));
      if (withAnns === null) return;
      const cv = await figCanvas(f, 1600, withAnns);
      if (!cv) { toast('Non riesco a ritagliare questa figura', 'err'); return; }
      if (choice === 'save') { cv.toBlob(b => downloadBlob(b, `${meta.name} p${f.page}.jpg`), 'image/jpeg', 0.9); return; }
      if (choice === 'anat' || choice === 'atlas') { await saveCropToAtlas(choice, cv, `${meta.name}, p. ${f.page}`, { pdf: meta.id, page: f.page, box: f.box }); return; }
      const sec = await pickSectionSheet('Aggiungi la figura a…', meta.sectionId);
      if (!sec) return;
      const target = await pickParagraphForImage(sec, { defaultHeading: 'Figure dal PDF' });
      if (!target) return;
      const im = await saveImage(await canvasToImage(cv, 0.9), sec.notebookId);
      await setImageSource(im, meta.id, f.page, f.box, withAnns);
      const place = await insertImagesAtParagraph(sec, target, [imageMd(im.id, `${meta.name}, pagina ${f.page}`)]);
      if (choice === 'labels') openLabelEditor(sec, im.id);
      else toast(`Figura aggiunta a “${sec.title}”${place ? ` › ${place}` : ''}`, '', { label: 'Apri', fn: () => go(`#/sec/${sec.id}/read`) });
    };
  }
  // Trova l’eventuale sezione già aperta nell’altra metà dello schermo (pagina principale o Affianca)
  const findPeerSection = () => {
    let h = '';
    let peerWin = null;
    if (EMBED) {
      try { h = parent.location.hash || ''; peerWin = parent; } catch { /* niente */ }
    } else if (typeof Split !== 'undefined' && Split.isOpen()) {
      h = Split.frameHash || '';
      try { if (Split.frame?.contentWindow?.location?.hash) { h = Split.frame.contentWindow.location.hash; peerWin = Split.frame.contentWindow; } } catch { /* niente */ }
    }
    const m = String(h).match(/^#\/sec\/([^/]+)(?:\/([^/]+))?/);
    if (!m) return null;
    const sec = secById(m[1]);
    return sec ? { sec, mode: m[2] || 'read', peerWin } : null;
  };
  const sendCropToPeer = async (peer, cv, page, fbox, src, withAnns = false) => {
    if (peer.mode === 'edit' && peer.peerWin) {
      const im = await saveImage(await canvasToImage(cv, 0.9), peer.sec.notebookId);
      await setImageSource(im, meta.id, page, fbox, withAnns);
      try {
        peer.peerWin.postMessage({ nbEmbed: 'insert-img', secId: peer.sec.id, imgId: im.id, caption: src }, location.origin);
        toast(`Immagine inviata nell’editor di “${peer.sec.title}”`);
        return;
      } catch { /* fallback */ }
    }
    const target = await pickParagraphForImage(peer.sec, { defaultHeading: 'Figure dal PDF' });
    if (!target) return;
    const im = await saveImage(await canvasToImage(cv, 0.9), peer.sec.notebookId);
    await setImageSource(im, meta.id, page, fbox, withAnns);
    const place = await insertImagesAtParagraph(peer.sec, target, [imageMd(im.id, src)]);
    toast(`Ritaglio inserito in “${peer.sec.title}”${place ? ` › ${place}` : ''}`);
  };
  // v3.80 + v4.48: il riquadro ritagliato con lo strumento Ritaglia (invio diretto 1-tocco alla sezione affiancata)
  async function cropFlow(page, box, liveRect) {
    const sz = sizeOf(page);
    let fbox = { x: box[0] / sz.width, y: box[1] / sz.height, w: box[2] / sz.width, h: box[3] / sz.height };
    if (liveRect) liveRect.remove();
    const peer = findPeerSection();
    // v3.81: prima si sistema il riquadro (maniglie, scritte vicine), poi si sceglie dove salvarlo
    fbox = await cropEditor({ doc: R.doc, page, box: fbox, title: `${meta.name}, pagina ${page}`, peerSec: peer?.sec || null });
    if (!fbox) return;
    const sendPeerDirect = !!fbox._sendPeer;
    delete fbox._sendPeer;
    const f = { page, box: fbox };
    const withAnns = await askCropAnnots(meta, page, fbox, sizeOf(page));
    if (withAnns === null) return;
    const cv = await figCanvas(f, 1800, withAnns);
    if (!cv) { toast('Non riesco a ritagliare questa parte della pagina', 'err'); return; }
    const src = `${meta.name}, p. ${page}`;
    if (sendPeerDirect && peer) {
      await sendCropToPeer(peer, cv, page, fbox, src, withAnns);
      return;
    }
    const choice = await actionSheet(`Ritaglio di pagina ${page}`, [
      ...(peer ? [{ key: 'peer', label: `➜ Invia subito a “${peer.sec.title}”` }] : []),
      { key: 'anat', label: 'Salva nell’atlante di anatomia' },
      { key: 'atlas', label: 'Salva nell’atlante diagnostico' },
      { key: 'add', label: 'Aggiungi a una sezione' },
      { key: 'labels', label: 'Aggiungi a una sezione e fai l’esercizio delle etichette' },
      { key: 'save', label: 'Scarica l’immagine' }
    ]);
    if (!choice) return;
    if (choice === 'peer' && peer) { await sendCropToPeer(peer, cv, page, fbox, src, withAnns); return; }
    if (choice === 'save') { cv.toBlob(b => downloadBlob(b, `${meta.name} p${page}.jpg`), 'image/jpeg', 0.9); return; }
    if (choice === 'anat' || choice === 'atlas') { await saveCropToAtlas(choice, cv, src, { pdf: meta.id, page, box: fbox }); return; }
    const sec = await pickSectionSheet('Aggiungi il ritaglio a…', meta.sectionId);
    if (!sec) return;
    const target = await pickParagraphForImage(sec, { defaultHeading: 'Figure dal PDF' });
    if (!target) return;
    const im = await saveImage(await canvasToImage(cv, 0.9), sec.notebookId);
    await setImageSource(im, meta.id, page, fbox, withAnns);
    const place = await insertImagesAtParagraph(sec, target, [imageMd(im.id, src)]);
    if (choice === 'labels') openLabelEditor(sec, im.id);
    else toast(`Ritaglio aggiunto a “${sec.title}”${place ? ` › ${place}` : ''}`, '', { label: 'Apri', fn: () => go(`#/sec/${sec.id}/read`) });
  }
  // ritaglio di una figura dalla sua pagina, alla larghezza voluta
  async function figCanvas(f, width, withAnns = false) {
    try {
      const page = await R.doc.getPage(f.page);
      const base = page.getViewport({ scale: 1 });
      const scale = Math.min(4, Math.max(0.2, width / Math.max(1, f.box.w * base.width)));
      const vp = page.getViewport({ scale });
      const full = document.createElement('canvas');
      full.width = Math.round(vp.width);
      full.height = Math.round(vp.height);
      const ctx = full.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, full.width, full.height);
      await page.render({ canvasContext: ctx, viewport: vp }).promise;
      if (withAnns) await paintPdfAnns(ctx, meta.annots.filter(a => a.page === f.page && PDF_DRAWN_TYPES.has(a.type)), { width: base.width, height: base.height }, full.width, full.height);
      const sx = Math.round(f.box.x * full.width), sy = Math.round(f.box.y * full.height);
      const sw = Math.max(1, Math.round(f.box.w * full.width)), sh = Math.max(1, Math.round(f.box.h * full.height));
      const out = document.createElement('canvas');
      out.width = sw;
      out.height = sh;
      out.getContext('2d').drawImage(full, sx, sy, sw, sh, 0, 0, sw, sh);
      return out;
    } catch { return null; }
  }
  async function drawFigThumb(tileEl) {
    const f = R.figs?.list[+tileEl.dataset.fig];
    if (!f) return;
    const cv = await figCanvas(f, 260);
    if (!cv || !tileEl.isConnected) return;
    $('canvas', tileEl).replaceWith(cv);
    tileEl.classList.add('ok');
  }

  function drawThumbs() {
    panelBody.innerHTML = `<div class="pdf-thumbs">${Array.from({ length: meta.pages }, (_, i) => {
      const n = i + 1;
      const sz = sizeOf(n) || { width: 1, height: 1.4 };
      return `<button type="button" class="pdf-thumb ${n === R.cur ? 'cur' : ''} ${meta.bookmarks.some(b => b.page === n) ? 'bm' : ''}" data-go="${n}" data-thumb="${n}" style="aspect-ratio:${sz.width}/${sz.height}" aria-label="Pagina ${n}"><span>${n}</span></button>`;
    }).join('')}</div>`;
    R.thumbIo = new IntersectionObserver(entries => entries.forEach(async en => {
      if (!en.isIntersecting) return;
      const b = en.target;
      R.thumbIo?.unobserve(b);
      try {
        const page = await R.doc.getPage(+b.dataset.thumb);
        const vp = page.getViewport({ scale: 160 / page.getViewport({ scale: 1 }).width });
        const c = document.createElement('canvas');
        c.width = Math.floor(vp.width);
        c.height = Math.floor(vp.height);
        await page.render({ canvas: c, canvasContext: c.getContext('2d'), viewport: vp }).promise;
        if (b.isConnected) b.prepend(c);
      } catch { /* miniatura non disponibile */ }
    }), { root: panelBody, rootMargin: '300px' });
    $$('.pdf-thumb', panelBody).forEach(b => R.thumbIo.observe(b));
    $('.pdf-thumb.cur', panelBody)?.scrollIntoView({ block: 'center' });
  }

  // Trascina: bozze di flashcard
  function drawDrag() {
    syncDragBtn();
    const d = meta.drafts;
    const missing = d.filter(x => !x.front.trim()).length;
    const ready = d.filter(x => x.front.trim() && x.back.trim()).length;
    panelBody.innerHTML = `
      <p class="hint">Seleziona del testo nel PDF e tocca <b>Trascina</b>, oppure trascinalo qui col mouse. Scrivi la domanda sul fronte e crea le flashcard. Riordinale tenendo premuta la maniglia ⠿.</p>
      <ol class="drag-list" id="dragList">${d.map(x => `
        <li class="drag-item" data-d="${x.id}">
          <span class="drag-handle" role="button" tabindex="0" aria-label="Sposta: usa le frecce su e giù">⠿</span>
          <div class="drag-fields">
            <textarea class="input" data-f="front" rows="2" placeholder="Fronte: la domanda">${esc(x.front)}</textarea>
            <textarea class="input" data-f="back" rows="3" placeholder="Retro: la risposta">${esc(x.back)}</textarea>
            <div class="drag-acts">
              <button type="button" class="btn sm ghost" data-go="${x.page}">Pagina ${x.page}</button>
              <button type="button" class="btn sm ghost danger" data-ddel="${x.id}">Elimina</button>
              <button type="button" class="btn sm" data-dmake="${x.id}">Crea</button>
            </div>
          </div>
        </li>`).join('')}</ol>
      <div class="drop-zone" id="dropZone">${d.length ? 'Trascina qui altro testo' : 'Trascina qui il testo dal PDF'}</div>
      ${d.length ? `
        <div class="drag-foot">
          ${AI.ready() ? `<button type="button" class="btn sm" data-dai ${missing ? '' : 'hidden'}>Proponi ${missing === 1 ? 'la domanda' : `le ${missing} domande`} con ${AI.name()}</button>` : ''}
          <button type="button" class="btn primary" data-dall ${ready ? '' : 'disabled'}>Crea ${ready === 1 ? 'la flashcard pronta' : `le ${ready} flashcard pronte`}</button>
        </div>` : ''}`;
  }
  const makeCards = async list => {
    const tags = tagsOf(secById(meta.sectionId));
    const cards = list.map(x => {
      const c = newCard(meta.notebookId, { front: x.front.trim(), back: x.back.trim(), sectionId: meta.sectionId });
      c.pdf = { id: meta.id, page: x.page };
      if (tags.length) c.tags = [...tags];
      return c;
    });
    await saveCards(cards);
    meta.drafts = meta.drafts.filter(x => !list.includes(x));
    markGone(meta, list.map(x => x.id));
    saveSoon();
    drawDrag();
    toast(cards.length === 1 ? 'Flashcard creata' : `${cards.length} flashcard create`);
  };
  // aggiorna i pulsanti in fondo senza ricrearli (un clic in corso non va perso)
  const updateDragFoot = () => {
    const missing = meta.drafts.filter(x => !x.front.trim()).length;
    const ready = meta.drafts.filter(x => x.front.trim() && x.back.trim()).length;
    const all = $('[data-dall]', panelBody);
    if (all) { all.disabled = !ready; all.textContent = `Crea ${ready === 1 ? 'la flashcard pronta' : `le ${ready} flashcard pronte`}`; }
    const ai = $('[data-dai]', panelBody);
    if (ai && !ai.disabled) { ai.hidden = !missing; ai.textContent = `Proponi ${missing === 1 ? 'la domanda' : `le ${missing} domande`} con ${AI.name()}`; }
  };
  panelBody.addEventListener('change', e => {
    const c = e.target.closest('[data-pfo]');
    if (!c) return;
    const k = c.dataset.pfo;
    setFindOpt(k, c.type === 'checkbox' ? c.checked : k === 'scope' ? c.value : +c.value || 0);
    if (k === 'scope') { const r = $('.pf-range', panelBody); if (r) r.hidden = c.value !== 'range'; }
    if (searchRaw && !(k === 'scope' && c.value === 'range')) runFind(searchRaw);
  });
  let nfTimer = 0;
  panelBody.addEventListener('input', e => {
    const nq = e.target.closest('[data-nf="q"]');
    if (nq) {
      R.nf.q = nq.value;
      clearTimeout(nfTimer);
      nfTimer = setTimeout(() => { const pos = nq.selectionStart; drawNotes(); const n2 = $('[data-nf="q"]', panelBody); if (n2) { n2.focus(); try { n2.setSelectionRange(pos, pos); } catch { /* niente */ } } }, 250);
      return;
    }
    const t = e.target.closest('.drag-item textarea');
    if (!t) return;
    const x = meta.drafts.find(d => d.id === t.closest('.drag-item').dataset.d);
    if (x) { x[t.dataset.f] = t.value; saveSoon(); updateDragFoot(); }
  });
  panelBody.addEventListener('click', async e => {
    const goB = e.target.closest('[data-go]');
    if (goB) {
      goTo(+goB.dataset.go, { flash: true, y: +(goB.dataset.goy || 0) });
      if (window.innerWidth < 900 && R.tab !== 'drag') closePanel();
      return;
    }
    // v5.13: ricerca avanzata
    const pfh = e.target.closest('[data-pfh]');
    if (pfh && R.find) {
      const [n, k] = pfh.dataset.pfh.split(':').map(Number);
      if (window.innerWidth < 900) closePanel();
      showHit(idxOf(n, k));
      return;
    }
    const pfo = e.target.closest('[data-pfo-pdf]');
    if (pfo && R.find) {
      pdfPendingFind = { id: pfo.dataset.pfoPdf, raw: searchRaw, opts: { ...R.find.o, scope: 'doc' }, n: +pfo.dataset.pfoN, k: +pfo.dataset.pfoK };
      go(`#/pdf/${pfo.dataset.pfoPdf}/${pfo.dataset.pfoN}`);
      return;
    }
    const nft = e.target.closest('[data-nft]');
    if (nft) { R.nf.type = nft.dataset.nft; drawNotes(); return; }
    const nfc = e.target.closest('[data-nfc]');
    if (nfc) { R.nf.color = R.nf.color === nfc.dataset.nfc ? '' : nfc.dataset.nfc; drawNotes(); return; }
    const pfm = e.target.closest('[data-pfm]');
    if (pfm) { setFindOpt('mode', pfm.dataset.pfm); if (searchRaw) runFind(searchRaw); else drawSearch(); return; }
    const pfq = e.target.closest('[data-pfq]');
    if (pfq) { runFind(pfq.dataset.pfq); return; }
    const pfx = e.target.closest('[data-pfx]');
    if (pfx) { pfx.disabled = true; pfx.textContent = 'Indicizzo…'; PdfIndex.run(() => { if (searchRaw && !R.destroyed) runFind(searchRaw); }); return; }
    const pm = e.target.closest('[data-pm]');
    if (pm) { await addBookmark(R.cur, selForBm()); return; }
    const pn2 = e.target.closest('[data-pn2]');
    if (pn2) {
      saveNow();
      if (pn2.dataset.pn2 === 'make') await pdfHlNotesFlow(meta);
      else if (await pdfLegendSheet()) paintLegend();
      refreshPanel('notes');
      return;
    }
    const ren = e.target.closest('[data-bmren]');
    if (ren) { const b = meta.bookmarks.find(x => x.id === ren.dataset.bmren); if (b) renameBookmark(b); return; }
    const bl = e.target.closest('[data-bmlink]');
    if (bl) {
      const b = meta.bookmarks.find(x => x.id === bl.dataset.bmlink);
      if (!b) return;
      const s2 = await pdfBmLinkSheet(meta, b);
      if (s2) { toast(`“${b.title}” collegato a “${s2.title}”`); refreshPanel('marks'); }
      return;
    }
    if (e.target.closest('[data-bmtoc]')) { tocFlow(); return; }
    if (e.target.closest('[data-bmall]')) {
      const n = await pdfBmBulkSheet(meta);
      if (n) { toast(`${n} ${n === 1 ? 'segnalibro collegato' : 'segnalibri collegati'} alle sezioni`); refreshPanel('marks'); }
      return;
    }
    const del = e.target.closest('[data-bmdel]');
    if (del) { deleteBookmark(del.dataset.bmdel); return; }
    const dd = e.target.closest('[data-ddel]');
    if (dd) { meta.drafts = meta.drafts.filter(x => x.id !== dd.dataset.ddel); markGone(meta, [dd.dataset.ddel]); saveSoon(); drawDrag(); return; }
    const dm = e.target.closest('[data-dmake]');
    if (dm) {
      const x = meta.drafts.find(d => d.id === dm.dataset.dmake);
      if (!x) return;
      if (!x.front.trim()) { toast('Scrivi la domanda sul fronte'); $(`[data-d="${x.id}"] [data-f="front"]`, panelBody)?.focus(); return; }
      if (!x.back.trim()) { toast('Scrivi la risposta sul retro'); return; }
      await makeCards([x]);
      return;
    }
    if (e.target.closest('[data-dall]')) {
      const list = meta.drafts.filter(x => x.front.trim() && x.back.trim());
      if (list.length) await makeCards(list);
      return;
    }
    const ai = e.target.closest('[data-dai]');
    if (ai) {
      ai.disabled = true;
      const todo = meta.drafts.filter(x => !x.front.trim() && x.back.trim());
      let done = 0;
      for (const x of todo) {
        ai.textContent = `Scrivo le domande… ${done + 1} di ${todo.length}`;
        try {
          const ctx = sec ? `ARGOMENTO: ${sec.title}\n\n` : '';
          const r = await AI.generate({ system: promptFor('front'), text: `${ctx}RISPOSTA DELLA FLASHCARD:\n${x.back.trim()}`, maxTokens: 3000 });
          x.front = r.text.trim().split('\n').find(l => l.trim())?.replace(/^(D|Domanda)\s*:\s*/i, '').trim() || x.front;
          done++;
        } catch (err) { toast(err.message, 'err'); break; }
        if (R.destroyed) return;
      }
      saveSoon();
      if (R.tab === 'drag' && !panel.hidden) drawDrag();
    }
  });
  // riordino con la maniglia (dito, pennino o mouse)
  panelBody.addEventListener('pointerdown', e => {
    const h = e.target.closest('.drag-handle');
    if (!h) return;
    e.preventDefault();
    const li = h.closest('.drag-item');
    const list = li.parentElement;
    li.classList.add('dragging');
    try { h.setPointerCapture(e.pointerId); } catch { /* ignora */ }
    const move = ev => {
      const over = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('.drag-item');
      if (over && over !== li && over.parentElement === list) {
        const r = over.getBoundingClientRect();
        list.insertBefore(li, ev.clientY > r.top + r.height / 2 ? over.nextSibling : over);
      }
      const pr = panelBody.getBoundingClientRect();
      if (ev.clientY < pr.top + 40) panelBody.scrollTop -= 12;
      else if (ev.clientY > pr.bottom - 40) panelBody.scrollTop += 12;
    };
    const up = () => {
      li.classList.remove('dragging');
      h.removeEventListener('pointermove', move);
      h.removeEventListener('pointerup', up);
      h.removeEventListener('pointercancel', up);
      const order = $$('.drag-item', list).map(x => x.dataset.d);
      meta.drafts.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
      saveSoon();
    };
    h.addEventListener('pointermove', move);
    h.addEventListener('pointerup', up);
    h.addEventListener('pointercancel', up);
  });
  panelBody.addEventListener('keydown', e => {
    const h = e.target.closest('.drag-handle');
    if (!h || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
    e.preventDefault();
    const i = meta.drafts.findIndex(x => x.id === h.closest('.drag-item').dataset.d);
    const j = i + (e.key === 'ArrowUp' ? -1 : 1);
    if (i < 0 || j < 0 || j >= meta.drafts.length) return;
    [meta.drafts[i], meta.drafts[j]] = [meta.drafts[j], meta.drafts[i]];
    saveSoon();
    drawDrag();
    $(`[data-d="${meta.drafts[j].id}"] .drag-handle`, panelBody)?.focus();
  });
  // testo trascinato col mouse dal PDF (o da un’altra app)
  panel.addEventListener('dragover', e => {
    if (R.tab !== 'drag' || e.target.closest('textarea')) return;
    e.preventDefault();
    panel.classList.add('drop-on');
  });
  panel.addEventListener('dragleave', e => { if (!panel.contains(e.relatedTarget)) panel.classList.remove('drop-on'); });
  panel.addEventListener('drop', e => {
    panel.classList.remove('drop-on');
    if (R.tab !== 'drag' || e.target.closest('textarea')) return;
    const t = (e.dataTransfer.getData('text/plain') || '').replace(/[ \t]+/g, ' ').trim();
    if (!t) return;
    e.preventDefault();
    addDraft(t, R.cur);
  });
  // apre il pannello Trascina quando inizi a trascinare testo dal PDF
  /* v3.84: trascinando il testo si apre il riquadro Trascina, ma senza ridisegnare le pagine
     mentre trascini (il ridisegno annullava il trascinamento: il testo spariva da sotto il
     mouse). Con Affianca aperto (la mappa o la sezione sono lì accanto) il riquadro non si apre. */
  pagesEl.addEventListener('dragstart', e => {
    bar.hidden = true;
    menu.hidden = true;
    // Assicura che il testo selezionato sia sempre presente in text/plain anche in drag tra finestre/iframe
    const txt = (document.getSelection()?.toString() || '').replace(/[ \t]+/g, ' ').trim();
    if (txt && e.dataTransfer) { try { e.dataTransfer.setData('text/plain', txt); e.dataTransfer.effectAllowed = 'copyMove'; } catch { /* niente */ } }
    if (EMBED || document.body.classList.contains('split-open')) return;
    if (!panel.hidden && R.tab === 'drag') return;
    R.dragging = true;
    openPanel('drag');
    const done = () => {
      document.removeEventListener('dragend', done, true);
      document.removeEventListener('drop', done, true);
      if (!R.dragging) return;
      R.dragging = false;
      if (R.doc && window.innerWidth >= 900) setTimeout(() => zoomTo(R.zoom), 50);
    };
    document.addEventListener('dragend', done, true);
    document.addEventListener('drop', done, true);
    // se il browser non avvisa della fine del trascinamento, non resto in attesa per sempre
    setTimeout(done, 60000);
  });

  // ---------- v4.00: legenda, fogli per appunti, ascolto, menu Altro
  function paintLegend() {
    $$('[data-hlc]', app).forEach(b => { const l = pdfColLabel(b.dataset.hlc); b.title = l; b.setAttribute('aria-label', l); });
    const m = $('.pdf-hl-meaning', app);
    if (m) {
      const t = pdfColMeaning(R.color);
      m.textContent = t || 'Legenda…';
      m.classList.toggle('empty', !t);
    }
  }
  meta.sheets = meta.sheets || [];
  function sheetsAfter(n) { return meta.sheets.filter(s => s.after === n).sort((a, b) => a.k - b.k); }
  function sheetHtml(s) {
    const key = sheetKey(s);
    R.sizes[key] = { width: s.w, height: s.h };
    let bg = '';
    if (s.bg === 'lines') for (let y = 60; y < s.h - 24; y += 24) bg += `<path d="M28 ${y}H${s.w - 28}"/>`;
    if (s.bg === 'grid') {
      for (let y = 18; y < s.h; y += 18) bg += `<path d="M0 ${y}H${s.w}"/>`;
      for (let x = 18; x < s.w; x += 18) bg += `<path d="M${x} 0V${s.h}"/>`;
    }
    if (s.bg === 'dots') {
      for (let y = 24; y < s.h - 12; y += 18) for (let x = 24; x < s.w - 12; x += 18) bg += `<circle cx="${x}" cy="${y}" r="1.25"/>`;
    }
    return `<div class="pdf-page pdf-sheet" data-p="${key}" data-sheet="${s.id}" data-text="0">
      <svg class="pdf-sheet-bg" viewBox="0 0 ${s.w} ${s.h}" preserveAspectRatio="none" aria-hidden="true">${bg}</svg>
      <span class="pdf-sheet-tag">Foglio per appunti · dopo p. ${s.after}<button type="button" class="pdf-sheet-x" data-sheetx aria-label="Elimina il foglio" title="Elimina il foglio">✕</button></span></div>`;
  }
  const addSheet = (after, bg) => {
    const k = Math.max(0, ...sheetsAfter(after).map(s => s.k)) + 1;
    if (k > 99) { toast('Dopo questa pagina ci sono già tanti fogli'); return; }
    // v4.01: proporzioni di un A4 (verticale), larghe quanto la pagina del PDF: con un PDF in A4 è un A4 vero
    const sz = sizeOf(after);
    const s = { id: uid(), after, k, bg, w: +sz.width.toFixed(2), h: +(sz.width * Math.SQRT2).toFixed(2), created: Date.now() };
    const last = sheetsAfter(after).pop();
    const prev = (last && pageEl(sheetKey(last))) || pageEl(after);
    if (!prev) return;
    meta.sheets.push(s);
    saveSoon();
    prev.insertAdjacentHTML('afterend', sheetHtml(s));
    applySizes();
    drawAnnots(sheetKey(s));
    const el = pageEl(sheetKey(s));
    scroller.scrollTop = el.offsetTop - 8;
    onScroll();
    if (!['pen', 'shape', 'text', 'note'].includes(R.tool)) setTool('pen');
    toast('Foglio aggiunto: scrivici con la Penna', '', { label: 'Annulla', fn: () => removeSheet(s.id, true) });
  };
  const removeSheet = async (sid, quiet = false) => {
    const s = meta.sheets.find(x => x.id === sid);
    if (!s) return;
    const key = sheetKey(s);
    const anns = meta.annots.filter(a => a.page === key);
    if (anns.length && !quiet && !(await modal({ title: 'Eliminare il foglio?', text: `Sul foglio ci sono ${anns.length} ${anns.length === 1 ? 'annotazione' : 'annotazioni'}: spariscono anche loro.`, confirm: 'Elimina', danger: true }))) return;
    meta.sheets = meta.sheets.filter(x => x.id !== sid);
    if (anns.length) { meta.annots = meta.annots.filter(a => a.page !== key); markGone(meta, anns.map(a => a.id)); }
    pageEl(key)?.remove();
    delete R.sizes[key];
    saveSoon();
    refreshPanel('notes');
    onScroll();
    if (!quiet) toast('Foglio eliminato');
  };
  const listenBtn = () => $('[data-pdf="listen"]', app);
  const toggleListen = () => {
    if (PdfReader.ctx && PdfReader.ctx.R === R) { PdfReader.stop(); return; }
    if (!R.doc) return;
    const s1 = selForBm();
    const pagesSel = s1 && s1.byPage ? [...s1.byPage.keys()].filter(n => Number.isInteger(n)) : [];
    const from = pagesSel.length ? Math.min(...pagesSel) : R.cur;
    PdfReader.start({
      R, name: meta.name, pages: meta.pages, from, fromText: pagesSel.length ? s1.text || '' : '',
      text: n => { if (R.destroyed) throw new Error('chiuso'); return pageText(n); },
      go: n => { if (!R.destroyed && R.cur !== n) goTo(n); },
      onPage: (n, on) => { const b = listenBtn(); if (b) { b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); } }
    });
  };
  const moreMenu = async () => {
    const hasHl = meta.annots.some(a => (['hl', 'ul'].includes(a.type) && (a.text || a.note)) || (a.type === 'note' && a.note));
    const listening = PdfReader.ctx && PdfReader.ctx.R === R;
    const k = await actionSheet('Altro', [
      { key: 'notes', label: 'Crea appunti dalle evidenziazioni', disabled: !hasHl },
      { key: 'legend', label: 'Legenda dei colori' },
      { key: 'listen', label: listening ? 'Ferma l’ascolto' : `Ascolta ad alta voce da pagina ${R.cur}` },
      { key: 'sheet-lines', label: `Foglio a righe dopo pagina ${R.cur}` },
      { key: 'sheet-grid', label: `Foglio a quadretti dopo pagina ${R.cur}` },
      { key: 'sheet-dots', label: `Foglio a puntini dopo pagina ${R.cur}` },
      { key: 'sheet-blank', label: `Foglio bianco dopo pagina ${R.cur}` },
      { key: 'export', label: 'Scarica il PDF con le annotazioni', disabled: !R.doc },
      { key: 'two', label: R.two ? 'Una pagina alla volta' : 'Due pagine affiancate (schermo largo, tablet in orizzontale)' },
      { key: 'ocr', label: '🔤 Riconosci il testo delle pagine scansionate (OCR)…', disabled: !R.doc },
      { key: 'toc', label: '📑 Segnalibri dall’indice stampato…', disabled: !R.doc },
      ...(pdfOcrCount(meta.id) ? [{ key: 'ocr-drop', label: `Togli il testo riconosciuto (${pdfOcrCount(meta.id)} ${pdfOcrCount(meta.id) === 1 ? 'pagina' : 'pagine'})` }] : [])
    ]);
    if (!k) return;
    if (k === 'ocr') { ocrMenu(); return; }
    if (k === 'toc') { tocFlow(); return; }
    if (k === 'ocr-drop') {
      if (!(await modal({ title: 'Togliere il testo riconosciuto?', text: 'Le pagine scansionate tornano senza testo selezionabile. Le evidenziazioni già fatte restano.', confirm: 'Togli', danger: true }))) return;
      await pdfOcrDrop(meta.id, { sync: true });
      await pdfOcrLoad(meta.id);
      ocrRefreshPages(null);
      toast('Testo riconosciuto tolto');
      return;
    }
    if (k === 'notes') { saveNow(); await pdfHlNotesFlow(meta); refreshPanel('notes'); }
    else if (k === 'legend') { if (await pdfLegendSheet()) { paintLegend(); refreshPanel('notes'); } }
    else if (k === 'listen') toggleListen();
    else if (k.startsWith('sheet-')) addSheet(R.cur, k.slice(6));
    else if (k === 'export') exportNow();
    else if (k === 'two') {
      R.two = !R.two;
      S().pdfTwo = R.two;
      Settings.save();
      const at = R.cur;
      zoomTo(R.zoom);
      goTo(at);
      if (R.two && scroller.clientWidth < 640) toast('Due pagine affiancate: si vedono quando lo schermo è largo (tablet in orizzontale o computer)');
    }
  };
  // ---------- v4.67: OCR delle pagine scansionate
  const OCR = { running: false, stop: false, done: 0, hintOff: false };
  const ocrBar = document.createElement('div');
  ocrBar.className = 'pdf-ocr-bar';
  ocrBar.hidden = true;
  ocrBar.setAttribute('role', 'status');
  $('.pdf-main', app).prepend(ocrBar);
  // le pagine già disegnate rifanno il livello del testo (con le parole riconosciute)
  const ocrRefreshPages = list => {
    const ns = list || [...R.rendered.keys()];
    ns.forEach(n => { R.textCache.delete(n); const el = pageEl(n); if (el && R.rendered.has(n)) { delete el.dataset.scale; renderPage(n); } });
    if (!list) R.textCache.clear();
    dropPdfText([meta.id]);
  };
  const nativeEmpty = async n => {
    const p = await R.doc.getPage(n);
    const tc = await (p.nativeTextContent ? p.nativeTextContent() : p.getTextContent());
    return !tc.items.some(i => String(i.str || '').trim());
  };
  const ocrHint = () => {
    if (OCR.running || OCR.hintOff || !R.doc) return;
    const el = pageEl(R.cur);
    const need = el && el.dataset.text === '0' && !pdfOcrPage(meta.id, R.cur);
    if (!need) { if (!OCR.running) ocrBar.hidden = true; return; }
    ocrBar.hidden = false;
    ocrBar.innerHTML = `<span class="pob-t">🔤 Pagina scansionata: il testo non si può selezionare.</span>
      <button type="button" class="btn sm primary" data-ocr="go">Riconosci il testo</button>
      <button type="button" class="btn sm ghost" data-ocr="x" aria-label="Chiudi">✕</button>`;
  };
  const ocrPaint = (msg, n) => {
    ocrBar.hidden = false;
    ocrBar.innerHTML = `<span class="pob-t">${esc(msg)}</span>${n ? '' : ''}<button type="button" class="btn sm ghost" data-ocr="stop">Ferma</button>`;
  };
  const ocrRun = async pages => {
    if (OCR.running || !R.doc) return;
    OCR.running = true; OCR.stop = false; OCR.done = 0;
    let skipped = 0, empty = 0, failed = null;
    ocrPaint('Preparo il riconoscimento del testo…');
    try {
      for (const n of pages) {
        if (OCR.stop || R.destroyed) break;
        if (pdfOcrPage(meta.id, n)) continue;
        if (!(await nativeEmpty(n))) { skipped++; continue; }
        ocrPaint(OCR.done ? `🔤 Riconosco il testo: pagina ${n} (${OCR.done} ${OCR.done === 1 ? 'fatta' : 'fatte'})` : `🔤 Riconosco il testo di pagina ${n}…`);
        const page = await R.doc.getPage(n);
        const res = await pdfOcrRecognize(page, m => { if (!OCR.done) ocrPaint(`Scarico il riconoscimento del testo (solo la prima volta)… ${m.progress ? Math.round(m.progress * 100) + '%' : ''}`); });
        if (R.destroyed) break;
        const rec = await pdfOcrLoad(meta.id);
        rec.pages[n] = res;
        await pdfOcrSave(meta.id, [n]);
        OCR.done++;
        if (!res.lines.length) empty++;
        ocrRefreshPages([n]);
        await new Promise(r => setTimeout(r, 30));
      }
    } catch (err) { failed = err; }
    OCR.running = false;
    tessRelease();
    if (R.destroyed) return;
    ocrBar.hidden = true;
    dropPdfText([meta.id]);
    if (failed) toast(failed.message || 'Il riconoscimento non è riuscito', 'err');
    else if (OCR.done) toast(`${OCR.done === 1 ? 'Testo riconosciuto in 1 pagina' : `Testo riconosciuto in ${OCR.done} pagine`}${empty ? ` (${empty} senza parole leggibili)` : ''}: ora puoi selezionarlo, evidenziarlo e cercarlo`);
    else if (skipped && !OCR.stop) toast('Queste pagine hanno già il loro testo: non serve l’OCR');
    ocrHint();
  };
  const ocrMenu = async () => {
    if (OCR.running) { toast('Il riconoscimento è già in corso'); return; }
    const k = await actionSheet('Riconosci il testo (OCR)', [
      { key: 'one', label: `Solo questa pagina (${R.cur})` },
      { key: 'rest', label: `Da pagina ${R.cur} alla fine` },
      { key: 'all', label: 'Tutte le pagine scansionate' }
    ]);
    if (!k) return;
    const n0 = R.cur, N = R.doc.numPages;
    const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
    ocrRun(k === 'one' ? [n0] : k === 'rest' ? range(n0, N) : [...range(n0, N), ...range(1, n0 - 1)]);
  };
  ocrBar.addEventListener('click', e => {
    const b = e.target.closest('[data-ocr]');
    if (!b) return;
    const a = b.dataset.ocr;
    if (a === 'x') { OCR.hintOff = true; ocrBar.hidden = true; }
    else if (a === 'go') ocrMenu();
    else if (a === 'stop') { OCR.stop = true; ocrPaint('Mi fermo dopo questa pagina…'); }
  });
  // v5.00: testo riconosciuto arrivato da un altro dispositivo mentre il PDF è aperto
  const onOcrSync = e => {
    if (R.destroyed || !R.doc || !(e.detail || []).includes(meta.id)) return;
    ocrRefreshPages(null);
    ocrHint();
  };
  window.addEventListener('nb-ocr-sync', onOcrSync);
  addCleanup(() => window.removeEventListener('nb-ocr-sync', onOcrSync));

  let exporting = false;
  const exportNow = async () => {
    if (exporting || !R.doc || !R.blob) return;
    exporting = true;
    saveNow();
    const t = document.createElement('div');
    t.className = 'toast pdf-export-toast';
    t.setAttribute('role', 'status');
    t.textContent = 'Preparo il PDF con le annotazioni…';
    $('#toasts').append(t);
    try {
      const bytes = await exportAnnotatedPdf(meta, R.blob, R.doc, msg => { t.textContent = `Preparo il PDF con le annotazioni: ${msg}`; });
      const name = `${meta.name.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'Documento'} (annotato).pdf`;
      downloadBlob(new Blob([bytes], { type: 'application/pdf' }), name);
      t.remove();
      toast('PDF annotato pronto: lo trovi tra i download');
    } catch (err) {
      t.remove();
      toast(`Non riesco a preparare il PDF annotato${err && err.message ? `: ${err.message}` : ''}`, 'err');
    } finally { exporting = false; }
  };

  // ---------- barra in alto e scorrimento
  let scrollRaf = 0;
  let renderTimer = null;
  function onScroll() {
    if (scrollRaf) return;
    scrollRaf = requestAnimationFrame(() => {
      scrollRaf = 0;
      if (!R.doc) return;
      const n = findCurrent();
      if (n !== R.cur) {
        R.cur = n;
        const inp = $('#pdfPage');
        if (document.activeElement !== inp) inp.value = n;
        meta.lastPage = n;
        saveSoon();
        refreshBm();
        ocrHint();
        if (!panel.hidden && R.tab === 'pages') $$('.pdf-thumb', panelBody).forEach(b => b.classList.toggle('cur', +b.dataset.thumb === n));
      }
      clearTimeout(renderTimer);
      renderTimer = setTimeout(renderAround, 60);
    });
  }
  scroller.addEventListener('scroll', onScroll, { passive: true });
  const setNight = v => {
    app.classList.toggle('pdf-night', v);
    const b = $('[data-pdf="night"]', app);
    b.setAttribute('aria-pressed', v);
    b.classList.toggle('on', v);
    S().pdfNight = v;
    Settings.save();
  };
  // zoom con due dita (telefono e tablet) e con Ctrl + rotellina o pizzico sul touchpad (PC)
  let pinch = null;
  const tdist = (a, b) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
  scroller.addEventListener('touchstart', e => {
    if (e.touches.length !== 2 || !R.doc) return;
    const [a, b] = e.touches;
    const r = scroller.getBoundingClientRect();
    const mx = (a.clientX + b.clientX) / 2 - r.left;
    const my = (a.clientY + b.clientY) / 2 - r.top;
    pinch = { d0: Math.max(10, tdist(a, b)), mx0: mx, my0: my, mx, my, z0: R.zoom, sl: scroller.scrollLeft, st: scroller.scrollTop, k: 1 };
    if (ink) { ink.path?.remove(); ink.occ?.remove(); ink.shape?.remove(); ink = null; }
    pan = null;
    if (ps) { ps = null; penDown = false; }
  }, { passive: true });
  scroller.addEventListener('touchmove', e => {
    if (!pinch || e.touches.length !== 2) return;
    e.preventDefault();
    const [a, b] = e.touches;
    const r = scroller.getBoundingClientRect();
    pinch.mx = (a.clientX + b.clientX) / 2 - r.left;
    pinch.my = (a.clientY + b.clientY) / 2 - r.top;
    pinch.k = Math.max(0.5 / pinch.z0, Math.min(3 / pinch.z0, tdist(a, b) / pinch.d0));
    const dx = pinch.mx - pinch.mx0;
    const dy = pinch.my - pinch.my0;
    pagesEl.style.transformOrigin = `${pinch.sl + pinch.mx0}px ${pinch.st + pinch.my0}px`;
    pagesEl.style.transform = `translate(${dx}px, ${dy}px) scale(${pinch.k})`;
  }, { passive: false });
  const endPinch = e => {
    if (!pinch || e.touches.length >= 2) return;
    const p = pinch;
    pinch = null;
    pagesEl.style.transform = '';
    pagesEl.style.transformOrigin = '';
    if (Math.abs(p.k - 1) < 0.03) return;
    // il punto sotto le dita all'inizio del pizzico finisce esattamente dove si trovano le dita al rilascio
    scroller.scrollTop = p.st;
    scroller.scrollLeft = p.sl;
    const a = anchorAt(p.mx0, p.my0);
    if (a) { a.mx = p.mx; a.my = p.my; }
    zoomTo(p.z0 * p.k, a);
  };
  scroller.addEventListener('touchend', endPinch);
  scroller.addEventListener('touchcancel', endPinch);
  scroller.addEventListener('wheel', e => {
    if (!(e.ctrlKey || e.metaKey) || !R.doc) return;
    e.preventDefault();
    const r = scroller.getBoundingClientRect();
    const dy = Math.max(-180, Math.min(180, e.deltaY));
    zoomTo(R.zoom * Math.exp(-dy * 0.0025), anchorAt(e.clientX - r.left, e.clientY - r.top));
  }, { passive: false });
  // v3.45: lo zoom resta ancorato al punto della pagina sotto le dita o il puntatore.
  // Prima moltiplicava lo scorrimento per lo zoom, ma gli spazi tra le pagine non
  // si ingrandiscono: più si era avanti nel PDF, più si saltava di pagine.
  const anchorAt = (mx, my) => {
    const y = scroller.scrollTop + my;
    const els = pagesEl.children;
    let lo = 0, hi = els.length - 1, ans = 0;
    while (lo <= hi) { const mid = (lo + hi) >> 1; if (els[mid].offsetTop <= y) { ans = mid; lo = mid + 1; } else hi = mid - 1; }
    const el = els[ans];
    if (!el) return null;
    return { n: +el.dataset.p, fy: (y - el.offsetTop) / Math.max(1, el.offsetHeight), fx: (scroller.scrollLeft + mx - el.offsetLeft) / Math.max(1, el.offsetWidth), mx, my };
  };
  const restoreAnchor = a => {
    const el = a && pageEl(a.n);
    if (!el) return;
    scroller.scrollTop = el.offsetTop + a.fy * el.offsetHeight - a.my;
    scroller.scrollLeft = Math.max(0, el.offsetLeft + a.fx * el.offsetWidth - a.mx);
  };
  const zoomTo = (z, anchor) => {
    const a = anchor || anchorAt(scroller.clientWidth / 2, scroller.clientHeight * 0.35);
    R.zoom = Math.max(0.5, Math.min(3, +z.toFixed(3)));
    meta.zoom = R.zoom;
    saveSoon();
    applySizes();
    restoreAnchor(a);
    renderAround();
  };
  // Non perdere la selezione del testo quando tocchi Evidenzia / Sottolinea / Barra o un colore nella barra in alto
  app.addEventListener('pointerdown', e => {
    if (e.target.closest('button[data-tool="hl"], button[data-tool="ul"], button[data-tool="st"], [data-hlc]')) e.preventDefault();
  });
  app.addEventListener('click', e => {
    const t = e.target.closest('button[data-tool]');
    if (t) { setTool(t.dataset.tool); return; }
    const hlc = e.target.closest('[data-hlc]');
    if (hlc) {
      R.color = hlc.dataset.hlc; S().pdfColor = R.color; Settings.save();
      $$('[data-hlc]', app).forEach(b => b.classList.toggle('on', b === hlc));
      paintLegend();
      if (['hl', 'ul', 'st'].includes(R.tool)) applyTextTool();
      return;
    }
    const shp = e.target.closest('[data-shape]');
    if (shp) { R.shape = shp.dataset.shape; S().pdfShape = R.shape; Settings.save(); $$('[data-shape]', app).forEach(b => b.classList.toggle('on', b === shp)); return; }
    const inkB = e.target.closest('[data-ink]');
    if (inkB) { R.ink = inkB.dataset.ink; S().pdfInk = R.ink; Settings.save(); $$('[data-ink]', app).forEach(b => b.classList.toggle('on', b === inkB)); return; }
    const p = e.target.closest('[data-pdf]');
    if (!p) return;
    const act = p.dataset.pdf;
    if (act === 'bookmark') addBookmark(R.cur, selForBm());
    else if (act === 'find') { if (R.findOpen && document.activeElement === $('#pfBarQ', findBar)) closeFind(); else openFind(); }
    else if (act === 'hist-back') histGo(-1);
    else if (act === 'fs') FullScreen.toggle();
    else if (act === 'drag') { if (!panel.hidden && R.tab === 'drag') closePanel(); else openPanel('drag'); }
    else if (act === 'panel') { if (panel.hidden) openPanel(); else closePanel(); }
    else if (act === 'zoom+') zoomTo(R.zoom * 1.2);
    else if (act === 'zoom-') zoomTo(R.zoom / 1.2);
    else if (act === 'zoom-fit') zoomTo(1);
    else if (act === 'fit-page') { const pageH = sizeOf(R.cur).height * fitScale(); zoomTo(Math.max(0.3, (scroller.clientHeight - 28) / pageH)); goTo(R.cur); }
    else if (act === 'undo') undo();
    else if (act === 'occ-quiz') setOccQuiz(!R.occQuiz);
    else if (act === 'night') setNight(!app.classList.contains('pdf-night'));
    else if (act === 'pad') Pad.toggle();
    else if (act === 'listen') toggleListen();
    else if (act === 'legend') { pdfLegendSheet().then(v => { if (v) { paintLegend(); refreshPanel('notes'); } }); }
    else if (act === 'more') moreMenu();
  });
  panel.addEventListener('click', e => { const b = e.target.closest('[data-ptab]'); if (b) openPanel(b.dataset.ptab); });
  $('.pdf-pen-size', app).value = String(R.inkW);
  $('.pdf-pen-size', app).addEventListener('change', e => { R.inkW = +e.target.value; S().pdfInkW = R.inkW; Settings.save(); });
  $$('[data-ink]', app).forEach(b => b.classList.toggle('on', b.dataset.ink === R.ink));
  $('#pdfPage').addEventListener('change', e => goTo(+e.target.value, { flash: true }));
  $('#pdfPage').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); goTo(+e.target.value, { flash: true }); e.target.blur(); } });
  const onKey = e => {
    if ($('#modalRoot').children.length) return;
    const typing = isTyping();
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !typing) { e.preventDefault(); undo(); return; }
    // v5.13: Ctrl+F cerca, F3 / Ctrl+G il risultato dopo (con Maiusc quello prima), Alt+← / Alt+→ la vista precedente e successiva
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') { e.preventDefault(); openFind(); return; }
    if ((e.key === 'F3' || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'g')) && R.find?.total) { e.preventDefault(); showHit(e.shiftKey ? R.find.idx - 1 : R.find.idx + 1); return; }
    if (e.altKey && !typing && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); histGo(e.key === 'ArrowLeft' ? -1 : 1); return; }
    if (e.key === 'Escape' && R.findOpen && !typing) { closeFind(); return; }
    if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'b' || e.key === 'B') { e.preventDefault(); addBookmark(R.cur, selForBm()); }
    else if (e.key === 'Escape') { if (!menu.hidden) menu.hidden = true; else if (!panel.hidden) closePanel(); }
  };
  let resizeTimer = null;
  const onResize = () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => { if (R.doc) zoomTo(R.zoom); }, 200);
  };
  document.addEventListener('selectionchange', onSel);
  document.addEventListener('keydown', onKey);
  document.addEventListener('pointerdown', onDocDown, true);
  pagesEl.addEventListener('contextmenu', onContext);
  window.addEventListener('resize', onResize);
  const onEmbedMsg = e => {
    if (e.origin !== location.origin || !e.data || e.data.nbEmbed !== 'goto') return;
    const pg = +e.data.page;
    if (pg > 0 && R.doc) goTo(pg, { flash: true });
  };
  if (EMBED) window.addEventListener('message', onEmbedMsg);
  addCleanup(() => {
    R.destroyed = true;
    OCR.stop = true;
    if (PdfReader.ctx && PdfReader.ctx.R === R) PdfReader.stop(true);
    clearTimeout(hideTimer);
    clearTimeout(renderTimer);
    clearTimeout(resizeTimer);
    saveNow();
    document.documentElement.classList.remove('pdf-open');
    document.removeEventListener('selectionchange', onSel);
    document.removeEventListener('keydown', onKey);
    document.removeEventListener('pointerdown', onDocDown, true);
    window.removeEventListener('resize', onResize);
    if (EMBED) window.removeEventListener('message', onEmbedMsg);
    R.thumbIo?.disconnect();
    bar.remove();
    menu.remove();
    // se Affianca mostrava lo stesso PDF, gli do una copia sua prima di chiudere questa
    if (PdfShared.doc === R.doc) { PdfShared.id = ''; PdfShared.doc = null; }
    if (Split.pdf && Split.pdf.shared && Split.pdf.doc === R.doc) { const it = { ...Split.item, page: Split.curPage || Split.item.page }; Split.pdf = null; setTimeout(() => Split.show(it), 0); }
    try { R.doc?.destroy(); } catch { /* già chiuso */ }
  });
  setTool('select');
  paintLegend();
  if (S().pdfNight) setNight(true);
  // v4.21: dentro Affianca il pannello laterale resta chiuso all’apertura (apribile dal pulsante Pannello)
  if (R.tab && !EMBED) openPanel(R.tab);

  // ---------- apertura del file
  (async () => {
    try {
      await ensurePdfJs();
      const rec = await DB.run('pdfblobs', 'readonly', tx => tx.objectStore('pdfblobs').get(id));
      let blob = rec && rec.blob;
      if (!blob) {
        if (!meta.uploaded || !Sync.configured()) throw new Error(pdfCloudText(meta) || 'Il file di questo PDF non è su questo dispositivo.');
        pagesEl.innerHTML = '<p class="hint pdf-loading" id="pdfDl">Scarico il PDF da Drive…</p>';
        blob = await PdfCloud.download(meta, f => { const el = $('#pdfDl'); if (el) el.textContent = `Scarico il PDF da Drive, ${Math.round(f * 100)}%…`; });
        if (R.destroyed) return;
      }
      await pdfOcrLoad(meta.id);
      const doc = withOcr(await window.pdfjsLib.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise, meta.id);
      if (R.destroyed) { doc.destroy(); return; }
      R.doc = doc;
      PdfShared.id = meta.id;
      PdfShared.doc = doc;
      if (doc.numPages !== meta.pages) { meta.pages = doc.numPages; saveSoon(); }
      const p1 = await doc.getPage(1);
      R.base = p1.getViewport({ scale: 1 });
      R.sizes[1] = { width: R.base.width, height: R.base.height };
      R.blob = blob;
      pagesEl.innerHTML = Array.from({ length: doc.numPages }, (_, i) => `<div class="pdf-page" data-p="${i + 1}"><span class="pdf-pn" aria-hidden="true">${i + 1}</span><span class="pdf-flag" aria-hidden="true">${ICON_BM}</span></div>${sheetsAfter(i + 1).map(sheetHtml).join('')}`).join('');
      applySizes();
      new Set(meta.annots.map(a => a.page)).forEach(drawAnnots);
      refreshBm();
      const start = +pageParam || meta.lastPage || 1;
      const refHint = PdfRefHint.take(meta.id);
      if (refHint) setTimeout(() => toast(`${pagesTxt(refHint.from, refHint.to)}: le pagine di “${refHint.title}”`), 400);
      // v5.13: arrivi da una ricerca (in “Tutti i PDF” o in Cerca ovunque): stessa ricerca, sul risultato giusto
      let pend = null;
      if (pdfPendingFind && pdfPendingFind.id === meta.id) { pend = pdfPendingFind; pdfPendingFind = null; }
      else if (pdfPendingHit && pdfPendingHit.id === meta.id) { pend = { raw: pdfPendingHit.q, n: pdfPendingHit.n, k: 0, opts: { mode: 'all', whole: false, cs: false, near: 0, scope: 'doc' } }; pdfPendingHit = null; }
      R.cur = 0;
      goTo(start);
      renderAround();
      if (pend && pend.raw) { R.findOpen = true; runFind(pend.raw, { jump: { n: pend.n, k: pend.k || 0 }, opts: pend.opts }); }
      if (modeParam === 'occ' && meta.annots.some(a => a.type === 'occ')) setOccQuiz(true);
      if (!panel.hidden) drawPanel();
    } catch (err) {
      pagesEl.innerHTML = `<div class="empty"><p>${esc(err.message || 'Non riesco ad aprire il PDF.')}</p><a class="btn" href="${back}">Torna indietro</a></div>`;
    }
  })();
}

/* ---------- Libreria dei PDF ---------- */
function pdfRowHtml(p, { where = false } = {}) {
  const nAnn = (p.annots || []).length;
  const s = secById(p.sectionId);
  const place = s ? [nbById(s.notebookId)?.name, groupPathText(s), s.title].filter(Boolean).join(' › ') : `${nbById(p.notebookId)?.name || ''}, tutta la materia`;
  return `
    <li class="pdf-row">
      <a class="row" href="#/pdf/${p.id}">
        <span class="pdf-ic" aria-hidden="true">PDF</span>
        <span class="row-main"><span class="row-title">${esc(p.name)}</span>
        ${where && place ? `<span class="row-sub">${esc(place)}</span>` : ''}
        <span class="row-sub">${p.pages} ${p.pages === 1 ? 'pagina' : 'pagine'}, ${fmtSize(p.size)}${p.lastPage > 1 ? `, eri a pagina ${p.lastPage}` : ''}${(p.bookmarks || []).length ? `, ${p.bookmarks.length} ${p.bookmarks.length === 1 ? 'segnalibro' : 'segnalibri'}` : ''}${nAnn ? `, ${nAnn} ${nAnn === 1 ? 'annotazione' : 'annotazioni'}` : ''}</span>
        <span class="row-sub pdf-cloud" data-pdf-status="${p.id}">${esc(pdfCloudText(p))}</span></span>
      </a>
      <button class="btn sm ghost" type="button" data-pdf-more="${p.id}" aria-label="Opzioni per ${esc(p.name)}">Opzioni</button>
    </li>`;
}
function bindPdfRows(root) {
  on('[data-pdf-more]', 'click', async e => {
    const p = pdfById(e.currentTarget.dataset.pdfMore);
    if (!p) return;
    const choice = await actionSheet(p.name, [
      { key: 'open', label: 'Apri' },
      { key: 'side', label: 'Apri di fianco' },
      { key: 'figs', label: 'Galleria delle figure' },
      { key: 'rename', label: 'Rinomina' },
      { key: 'move', label: 'Sposta in un altro notebook o sezione' },
      { key: 'delete', label: 'Elimina il PDF', danger: true }
    ]);
    if (choice === 'open') go(`#/pdf/${p.id}`);
    if (choice === 'side') Split.show({ kind: 'pdf', id: p.id });
    if (choice === 'figs') { S().pdfPanel = 'figs'; Settings.save(); go(`#/pdf/${p.id}`); }
    if (choice === 'rename') {
      const name = await modal({ title: 'Rinomina il PDF', input: true, value: p.name, confirm: 'Rinomina' });
      if (name) { p.name = name; await savePdfMeta(p); route(); }
    }
    if (choice === 'move') {
      const t = await pdfTargetSheet('Dove lo sposto?');
      if (t) { p.sectionId = t.sectionId; p.notebookId = t.notebookId; await savePdfMeta(p); toast(`Spostato in ${t.label}`); route(); }
    }
    if (choice === 'delete') {
      const ok = await modal({ title: 'Eliminare il PDF?', text: 'Si perdono anche evidenziazioni, note e segnalibri, su tutti i dispositivi. Le flashcard già create restano.', confirm: 'Elimina', danger: true });
      if (ok) { await deletePdf(p.id); toast('PDF eliminato'); route(); }
    }
  }, root);
}
async function uploadPdfInto(target, btn) {
  const file = await choosePdfFile();
  if (!file) return;
  if (!/pdf$/i.test(file.type) && !/\.pdf$/i.test(file.name)) { toast('Scegli un file PDF', 'err'); return; }
  const label = btn ? btn.textContent : '';
  if (btn) { btn.disabled = true; btn.textContent = 'Carico il PDF…'; }
  try {
    const meta = await storePdfFile(file, target);
    go(`#/pdf/${meta.id}`);
  } catch (err) {
    toast(err.message, 'err');
    if (btn) { btn.disabled = false; btn.textContent = label; }
  }
}
// Scelta di dove mettere un PDF: un notebook intero o una sua sezione
function pdfTargetSheet(title = 'Dove metto il PDF?', preset = null) {
  return new Promise(resolve => {
    const nbs = [...state.notebooks].sort((a, b) => a.created - b.created);
    if (!nbs.length) { toast('Crea prima un notebook'); resolve(null); return; }
    let nbId = preset && nbById(preset) ? preset : nbs[0].id;
    const sh = openSheet(`
      <h2>${esc(title)}</h2>
      <label class="field"><span>Notebook</span><select class="input" id="ptNb">${nbs.map(n => `<option value="${n.id}" ${n.id === nbId ? 'selected' : ''}>${esc(n.name)}</option>`).join('')}</select></label>
      <input type="search" class="input search" id="ptQ" placeholder="Cerca una sezione per titolo o cartella…" aria-label="Cerca una sezione">
      <ul class="list pick-list" id="ptList"></ul>
      <div class="modal-actions"><button class="btn ghost" type="button" data-pt="no">Annulla</button></div>`, { label: title, onClose: resolve });
    const qEl = $('#ptQ', sh.el);
    const draw = () => {
      const nb = nbById(nbId);
      const q = qEl.value;
      const secs = secsOf(nbId)
        .filter(s => matchTokens(`${s.title} ${groupPathText(s)}`, q))
        .sort((a, b) => (groupPathText(a) + a.title).localeCompare(groupPathText(b) + b.title));
      const showAll = !q.trim() || matchTokens(`Tutto il notebook ${nb.name}`, q);
      const allRow = showAll ? `<li><button type="button" class="row pt-all" data-pt-sec=""><span class="row-main"><span class="row-title">Tutto il notebook</span><span class="row-sub">Per i PDF che riguardano tutta la materia di ${esc(nb.name)}</span></span></button></li>` : '';
      $('#ptList', sh.el).innerHTML = allRow + (secs.map(s => `<li><button type="button" class="row" data-pt-sec="${s.id}"><span class="row-main"><span class="row-title">${esc(s.title)}</span>${groupPathText(s) ? `<span class="row-sub">${esc(groupPathText(s))}</span>` : ''}</span></button></li>`).join('') || (!showAll ? '<li class="hint">Nessuna sezione trovata.</li>' : ''));
    };
    draw();
    qEl.addEventListener('input', draw);
    $('#ptNb', sh.el).addEventListener('change', e => { nbId = e.target.value; qEl.value = ''; draw(); });
    setTimeout(() => qEl.focus(), 40);
    $('#ptList', sh.el).addEventListener('click', e => {
      const b = e.target.closest('[data-pt-sec]');
      if (!b) return;
      const s = b.dataset.ptSec ? secById(b.dataset.ptSec) : null;
      sh.close({ notebookId: nbId, sectionId: s ? s.id : null, label: s ? s.title : nbById(nbId).name });
    });
    $('[data-pt="no"]', sh.el).onclick = () => sh.close(null);
  });
}
// #/pdfs (tutti), #/pdfs/<sezione>, #/pdfs/nb/<notebook>
function viewPdfLibrary(p1, p2) {
  const nb = p1 === 'nb' ? nbById(p2) : null;
  const sec = !nb && p1 ? secById(p1) : null;
  if ((p1 === 'nb' && !nb) || (p1 && p1 !== 'nb' && !sec)) return notFound(p1 === 'nb' ? 'Questo notebook' : 'Questa sezione');
  const all = [...state.pdfs].sort((a, b) => (b.updated || 0) - (a.updated || 0));
  const list = sec ? pdfsOf(sec.id) : nb ? all.filter(p => p.notebookId === nb.id).sort((a, b) => (a.sectionId ? 1 : 0) - (b.sectionId ? 1 : 0)) : all;
  const nbWide = nb ? list.filter(p => !p.sectionId) : [];
  const inSecs = nb ? list.filter(p => p.sectionId) : [];
  setView(`
    ${sec ? `<a class="back" href="#/sec/${sec.id}">${esc(sec.title)}</a>` : nb ? `<a class="back" href="#/nb/${nb.id}">${esc(nb.name)}</a>` : ''}
    <header class="page-head">
      <div><h1>PDF</h1><p class="lede">${sec ? `I PDF di ${esc(sec.title)}.` : nb ? `I PDF di ${esc(nb.name)}: quelli di tutta la materia e quelli delle sue sezioni.` : 'Tutti i tuoi PDF: appunti scritti a mano, slide, capitoli. Ognuno sta in un notebook o in una sua sezione.'}</p></div>
      <button class="btn primary" type="button" data-act="pdf-add">Carica un PDF</button>
    </header>
    ${!sec && !nb && list.length > 5 ? '<input type="search" class="input search" id="pdfQ" placeholder="Cerca un PDF" aria-label="Cerca un PDF">' : ''}
    ${nb ? `
      ${nbWide.length ? `<h2 class="sub">Di tutta la materia</h2><ul class="list pdf-list">${nbWide.map(p => pdfRowHtml(p)).join('')}</ul>` : ''}
      ${inSecs.length ? `<h2 class="sub">Nelle sezioni</h2><ul class="list pdf-list">${inSecs.map(p => pdfRowHtml(p, { where: true })).join('')}</ul>` : ''}
      ${!list.length ? '<div class="empty"><p>Nessun PDF in questo notebook.</p></div>' : ''}`
    : list.length ? `<ul class="list pdf-list" id="pdfList">${list.map(p => pdfRowHtml(p, { where: !sec })).join('')}</ul>`
      : sec && pdfRefsOf(sec).length ? '' : `<div class="empty"><p>${sec ? 'Nessun PDF in questa sezione. Puoi anche collegarle le pagine di un PDF più grande dai suoi segnalibri (pannello Segnalibri del lettore, 🔗).' : 'Nessun PDF ancora. Caricane uno e scegli il notebook o la sezione a cui appartiene.'}</p></div>`}
    ${sec && pdfRefsOf(sec).length ? `<h2 class="sub">Pagine collegate da altri PDF</h2>${pdfRefsBlockHtml(sec).replace('<section class="fonti pdf-refs"', '<section class="pdf-refs pr-plain"')}` : ''}
    ${Sync.configured() ? '<p class="hint">Con la sincronizzazione attiva i PDF vanno anche su Drive e li ritrovi sugli altri dispositivi.</p>' : '<p class="hint">Attiva la sincronizzazione con Drive per ritrovare i PDF sugli altri dispositivi.</p>'}`);
  bindPdfRows($('#view'));
  if (sec) bindPdfRefsBlock($('#view'), sec);
  on('[data-act="pdf-add"]', 'click', async e => {
    const btn = e.currentTarget;
    const target = sec ? { notebookId: sec.notebookId, sectionId: sec.id } : await pdfTargetSheet('Dove metto il PDF?', nb ? nb.id : null);
    if (target) uploadPdfInto(target, btn);
  });
  $('#pdfQ')?.addEventListener('input', e => {
    const f = foldAccents(e.target.value.trim());
    $$('#pdfList > li').forEach(li => {
      const p = pdfById(li.querySelector('[data-pdf-more]').dataset.pdfMore);
      const s = p && secById(p.sectionId);
      li.hidden = !!f && !foldAccents(`${p?.name} ${s?.title || ''} ${nbById(p?.notebookId)?.name || ''}`).includes(f);
    });
  });
}

/* =====================================================================
   v3.81: editor del ritaglio
   La pagina intera con il riquadro proposto: lo allarghi o lo sposti con le
   maniglie, ne disegni uno nuovo trascinando fuori, o lasci che includa da
   solo le scritte vicine (le etichette delle tavole). Il riquadro è in
   proporzione alla pagina: { x, y, w, h } da 0 a 1.
   ===================================================================== */
async function pdfDocFor(meta) {
  await ensurePdfJs();
  const rec = await DB.run('pdfblobs', 'readonly', tx => tx.objectStore('pdfblobs').get(meta.id));
  if (!rec || !rec.blob) throw new Error('Il PDF non è su questo dispositivo: aprilo una volta dalla libreria');
  await pdfOcrLoad(meta.id);
  return withOcr(await window.pdfjsLib.getDocument({ data: new Uint8Array(await rec.blob.arrayBuffer()) }).promise, meta.id);
}
/* =====================================================================
   v4.67: OCR delle scansioni stampate (Tesseract, gratis, sul dispositivo)
   Riconosce le parole delle pagine scansionate e le mette sopra la pagina
   come testo invisibile, al posto giusto: lì poi selezioni, evidenzi,
   sottolinei, crei cloze e flashcard, cerchi e ascolti come in un PDF
   normale. Ogni pagina si riconosce una volta sola e resta salvata
   (archivio “pdfocr”); dalla 5.00 passa anche agli altri dispositivi. La prima volta scarica il
   riconoscimento (qualche MB), poi lavora anche senza rete.
   ===================================================================== */
const OCR_TESS_URL = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
const pdfOcrCache = new Map(); // id PDF → { id, pages: { n: { w, h, lines: [[[testo, x0, y0, x1, y1], …], …] } } }
async function pdfOcrLoad(id) {
  if (pdfOcrCache.has(id)) return pdfOcrCache.get(id);
  let rec = null;
  try { rec = await DB.run('pdfocr', 'readonly', tx => tx.objectStore('pdfocr').get(id)); } catch { rec = null; }
  const r = rec && rec.pages ? rec : { id, pages: {} };
  pdfOcrCache.set(id, r);
  return r;
}
const pdfOcrPage = (id, n) => { const r = pdfOcrCache.get(id); return r && r.pages ? r.pages[n] || null : null; };
const pdfOcrCount = id => { const r = pdfOcrCache.get(id); return r && r.pages ? Object.keys(r.pages).length : 0; };
// ns: le pagine appena riconosciute, da mandare agli altri dispositivi
async function pdfOcrSave(id, ns = []) {
  const r = pdfOcrCache.get(id);
  if (!r) return;
  const now = Date.now();
  r.t = now;
  if (ns.length) {
    r.cu = r.cu || {};
    ns.forEach(n => { r.cu[ocrChunkOf(n)] = now; });
    OcrSync.touch(id, now);
  }
  try { await DB.put('pdfocr', r); } catch { /* niente */ }
  if (ns.length) scheduleSync();
}
// sync: true quando lo togli tu (o elimini il PDF): sparisce anche dagli altri dispositivi
async function pdfOcrDrop(id, { sync = false } = {}) {
  if (sync) {
    const r = await pdfOcrLoad(id);
    const cs = new Set([...Object.keys(r.cu || {}).map(Number), ...Object.keys(r.pages || {}).map(n => ocrChunkOf(+n))]);
    if (cs.size) {
      const now = Date.now();
      try {
        await DB.bulkPut('deleted', [...cs].map(c => ({ id: `pdfocr:${id}~${c}`, store: 'pdfocr', recId: `${id}~${c}`, notebookId: ocrShardOf(id), updated: now })));
        scheduleSync();
      } catch { /* niente */ }
    }
  }
  pdfOcrCache.delete(id);
  OcrSync.forget(id);
  try { await DB.removeMany([['pdfocr', id]]); } catch { /* già tolto */ }
}
/* ---------------------------------------------------------------------
   v5.00: il testo riconosciuto passa da un dispositivo all’altro.
   Su Drive va a gruppi di 10 pagine, in un file a parte per ogni PDF
   (“notebook-ocr_….json”), così gli altri dati restano leggeri.
   Se due dispositivi riconoscono pagine diverse dello stesso gruppo,
   si tengono tutte.
   --------------------------------------------------------------------- */
const OCR_CHUNK = 10;
const ocrChunkOf = n => Math.floor((n - 1) / OCR_CHUNK);
const ocrShardOf = id => `ocr_${id}`;
const OcrSync = {
  KEY: 'nb-ocr-sync',
  read() { try { return JSON.parse(localStorage.getItem(this.KEY) || '{}') || {}; } catch { return {}; } },
  write(m) { try { localStorage.setItem(this.KEY, JSON.stringify(m)); } catch { /* spazio pieno */ } },
  touch(id, t) { const m = this.read(); m[id] = Math.max(m[id] || 0, t); this.write(m); },
  forget(id) { const m = this.read(); if (id in m) { delete m[id]; this.write(m); } }
};
// i gruppi di pagine cambiati dopo `since` (tutti, se since è 0)
async function pdfOcrCollect(since) {
  let recs = [];
  try {
    // la prima volta con questa versione: il testo riconosciuto prima va mandato anche lui
    if (!localStorage.getItem('nb-ocr-sync-v1')) {
      const now = Date.now();
      for (const r0 of await DB.all('pdfocr')) {
        if (!r0 || !r0.id) continue;
        const r = pdfOcrCache.get(r0.id) || r0;
        if (!Object.keys(r.pages || {}).length) continue;
        r.cu = r.cu || {};
        // solo i gruppi senza data: quelli arrivati da Drive ce l’hanno già
        let n0 = 0;
        Object.keys(r.pages).forEach(n => { const c = ocrChunkOf(+n); if (!r.cu[c]) { r.cu[c] = now; n0++; } });
        if (!n0) continue;
        await DB.put('pdfocr', r);
        OcrSync.touch(r.id, now);
      }
      localStorage.setItem('nb-ocr-sync-v1', '1');
    }
    if (!since) recs = await DB.all('pdfocr');
    else {
      const m = OcrSync.read();
      for (const id of Object.keys(m)) {
        if (m[id] <= since) continue;
        const r = await pdfOcrLoad(id);
        if (r) recs.push(r);
      }
    }
  } catch { return []; }
  const out = [];
  for (const r of recs) {
    if (!r || !r.id || !pdfById(r.id)) continue;
    const groups = {};
    Object.keys(r.pages || {}).forEach(n => { (groups[ocrChunkOf(+n)] = groups[ocrChunkOf(+n)] || {})[n] = r.pages[n]; });
    Object.keys(groups).forEach(c => {
      const t = (r.cu || {})[c] || r.t || 1;
      if (since && t <= since) return;
      out.push({ store: 'pdfocr', id: `${r.id}~${c}`, updated: t, notebookId: ocrShardOf(r.id), data: { pdfId: r.id, c: +c, pages: groups[c] } });
    });
  }
  return out;
}
// le pagine riconosciute su un altro dispositivo
async function pdfOcrApplyRemote(recs, tombs = new Map()) {
  const changed = new Set();
  const touched = new Set();
  for (const r of recs) {
    const m = String(r.id || '').match(/^(.+)~(\d+)$/);
    if (!m) continue;
    const id = m[1], c = +m[2];
    if (!pdfById(id)) continue;
    const t = tombs.get(`pdfocr:${r.id}`);
    if (!r.deleted && t && t.updated >= (r.updated || 0)) continue;
    const loc = await pdfOcrLoad(id);
    loc.cu = loc.cu || {};
    loc.pages = loc.pages || {};
    const lu = loc.cu[c] || 0;
    const inChunk = n => ocrChunkOf(+n) === c;
    if (r.deleted) {
      if (lu > (r.updated || 0)) continue;
      const gone = Object.keys(loc.pages).filter(inChunk);
      gone.forEach(n => { delete loc.pages[n]; });
      delete loc.cu[c];
      if (gone.length) changed.add(id);
      touched.add(id);
      continue;
    }
    if (!r.data || !r.data.pages || (r.updated || 0) <= lu) continue;
    const remote = r.data.pages;
    const extra = Object.keys(loc.pages).filter(n => inChunk(n) && !remote[n]);
    Object.keys(remote).forEach(n => { if (inChunk(n) && remote[n] && Array.isArray(remote[n].lines)) loc.pages[n] = remote[n]; });
    // pagine riconosciute solo qui: restano e tornano su Drive insieme alle altre
    if (extra.length) { const now = Math.max(Date.now(), (r.updated || 0) + 1); loc.cu[c] = now; OcrSync.touch(id, now); }
    else loc.cu[c] = r.updated;
    changed.add(id);
    touched.add(id);
  }
  for (const id of touched) { try { const rec = pdfOcrCache.get(id); if (rec) { rec.t = Date.now(); await DB.put('pdfocr', rec); } } catch { /* niente */ } }
  if (changed.size) {
    await dropPdfText([...changed]);
    window.dispatchEvent(new CustomEvent('nb-ocr-sync', { detail: [...changed] }));
  }
  return changed.size;
}
/* ---------------------------------------------------------------------
   v5.00: segnalibri dall’indice stampato
   L’indice dice “pagina 125”, ma nel PDF quella pagina è spesso la 131
   (copertina, prefazione, tavole senza numero…). Per ogni voce cerco la
   pagina del PDF che ha stampato davvero quel numero (in alto o in basso),
   e controllo che ci sia il titolo. Funziona anche sulle scansioni con l’OCR.
   --------------------------------------------------------------------- */
const PDF_NUM_RE = /^[\[(\-–—·•|]*\s*(\d{1,4})\s*[\])\-–—·•|]*$/;
const tocCompact = s => foldAccents(s).replace(/[^a-z0-9]+/g, '');
// le righe della pagina, dall’alto (y 0) in basso (y 1)
// v5.12: nome diverso da pdfPageLines (02-notebook.js), che serve a dividere il PDF in argomenti
async function pdfTocLines(doc, n, cache) {
  if (cache && cache.has(n)) return cache.get(n);
  const out = { lines: [] };
  try {
    const page = await doc.getPage(n);
    const vp = page.getViewport({ scale: 1 });
    const tc = await page.getTextContent();
    const rows = [];
    for (const it of tc.items) {
      const str = String(it.str || '');
      if (!str || !it.transform) continue;
      const [x, y] = vp.convertToViewportPoint(it.transform[4], it.transform[5]);
      const h = Math.max(2, Math.abs(it.height || it.transform[3] || 8));
      let row = rows.find(r => Math.abs(r.y - y) < Math.max(2.5, Math.min(r.h, h) * 0.5));
      // gli spazi da soli separano le parole, ma non fanno una riga nuova
      if (!str.trim() && !row) continue;
      if (!row) { row = { y, h, items: [] }; rows.push(row); }
      row.items.push({ x, w: Math.abs(it.width || 0), h, s: str });
    }
    rows.sort((a, b) => a.y - b.y);
    out.lines = rows.map(r => {
      r.items.sort((a, b) => a.x - b.x);
      while (r.items.length && !r.items[0].s.trim()) r.items.shift();
      let t = '';
      r.items.forEach((it, i) => {
        const prev = r.items[i - 1];
        if (prev && it.x - (prev.x + prev.w) > it.h * 0.18 && !/\s$/.test(t)) t += ' ';
        t += it.s;
      });
      return { y: Math.max(0, Math.min(1, (r.y - r.h) / vp.height)), yb: r.y / vp.height, x: r.items[0].x / vp.width, t: t.replace(/\s+/g, ' ').trim() };
    }).filter(l => l.t);
  } catch { /* pagina illeggibile */ }
  if (cache) cache.set(n, out);
  return out;
}
// il numero stampato sulla pagina: una riga con solo il numero, o il numero all’inizio o alla fine
// dell’intestazione o del piè di pagina
function pdfPrintedNo(pl) {
  let best = null;
  for (const l of pl.lines) {
    const edge = Math.min(l.yb, 1 - l.yb);
    if (edge > 0.11) continue;
    const toks = l.t.split(' ');
    const cands = [];
    const whole = l.t.match(PDF_NUM_RE);
    if (whole) cands.push([+whole[1], 0]);
    else if (toks.length <= 14 && edge <= 0.08) {
      const a = toks[0].match(PDF_NUM_RE), z = toks[toks.length - 1].match(PDF_NUM_RE);
      if (a) cands.push([+a[1], 0.06]);
      if (z) cands.push([+z[1], 0.06]);
    }
    cands.forEach(([v, pen]) => { const sc = edge + pen; if (v > 0 && (!best || sc < best.sc)) best = { v, sc }; });
  }
  return best ? best.v : null;
}
const romanToInt = s => {
  const m = { i: 1, v: 5, x: 10, l: 50, c: 100, d: 500, m: 1000 };
  const t = String(s || '').toLowerCase();
  if (!/^[ivxlcdm]+$/.test(t)) return 0;
  let v = 0;
  for (let i = 0; i < t.length; i++) { const a = m[t[i]], b = m[t[i + 1]] || 0; v += a < b ? -a : a; }
  return v;
};
// legge le voci dell’indice: con l’AI (anche sulle scansioni) o dal testo delle pagine
async function pdfTocRead({ doc, blob, from, to, signal, onWait }) {
  if (AI.ready() && blob) {
    const job = { pdf: { bytes: new Uint8Array(await blob.arrayBuffer()) } };
    const b64 = await subsetPdfBase64(job, from, to);
    const system = [
      'Ricevi le pagine dell’indice (sommario) di un libro o di un atlante.',
      'Trascrivi ogni voce che ha un numero di pagina, nell’ordine, una per riga, in questo formato esatto:',
      'livello|titolo|pagina',
      '- livello: 1 per parti e capitoli, 2 per paragrafi, 3 per sottoparagrafi (dai rientri, dalla numerazione e dallo stile).',
      '- titolo: come è scritto, con la sua numerazione (es. 3.2), senza i puntini di guida.',
      '- pagina: il numero di pagina stampato accanto alla voce, così com’è (cifre o numeri romani). Se è un intervallo, solo il primo numero.',
      'Salta le voci senza numero di pagina. Non scrivere nient’altro.'
    ].join('\n');
    const r = await AI.generate({ system, text: 'Trascrivi le voci di questo indice nel formato richiesto.', pdfBase64: b64, maxTokens: 32768, signal, onWait });
    const out = [];
    String(r.text || '').split('\n').forEach(line => {
      const m = line.replace(/^[\s*\-•]+/, '').match(/^(\d)\s*\|\s*(.+?)\s*\|\s*([0-9]{1,4}|[ivxlcdm]{1,8})\b/i);
      if (m && m[2].trim()) out.push({ lv: Math.max(1, Math.min(3, +m[1])), title: m[2].replace(/[.·…_\s]{3,}$/, '').trim().slice(0, 160), pp: m[3] });
    });
    if (!out.length) throw new Error('L’AI non ha trovato voci con il numero di pagina in queste pagine.');
    return { entries: out, truncated: !!r.truncated, ai: true };
  }
  // senza AI: le righe che finiscono con un numero di pagina
  const rows = [];
  for (let n = from; n <= to; n++) {
    const pl = await pdfTocLines(doc, n);
    pl.lines.forEach(l => {
      if (Math.min(l.yb, 1 - l.yb) < 0.05) return;  // intestazione e piè di pagina
      const m = l.t.match(/^(.*?\p{L}.*?)[\s.·…_\-–—]*\s(\d{1,4}|[ivxlc]{1,7})$/iu);
      if (m && m[1].replace(/[.·…_\s]/g, '').length >= 2) rows.push({ x: l.x, title: m[1].replace(/[.·…_\s]+$/, '').trim().slice(0, 160), pp: m[2] });
    });
  }
  if (!rows.length) {
    const hasText = rows.length || (await pdfTocLines(doc, from)).lines.length;
    throw new Error(hasText
      ? 'Non trovo voci con il numero di pagina in queste pagine: controlla che siano quelle dell’indice.'
      : 'Queste pagine non hanno testo: fai prima riconoscere il testo (Altro → OCR) oppure aggiungi una chiave AI in Impostazioni.');
  }
  // livelli dai rientri: fino a tre gradini
  const xs = [...new Set(rows.map(r => Math.round(r.x * 50)))].sort((a, b) => a - b).slice(0, 3);
  rows.forEach(r => { const k = Math.round(r.x * 50); let lv = 1; xs.forEach((x, i) => { if (k >= x) lv = i + 1; }); r.lv = lv; });
  return { entries: rows.map(({ x, ...e }) => e), truncated: false, ai: false };
}
// trova la pagina del PDF di ogni voce
async function pdfTocMap(doc, entries, { offset = null, skip = null, signal, onProgress = () => {} } = {}) {
  const N = doc.numPages;
  const cache = new Map();
  const lines = n => pdfTocLines(doc, n, cache);
  const nums = new Map();
  const isToc = n => !!(skip && n >= skip.from && n <= skip.to);
  const numOf = async n => { if (isToc(n)) return null; if (!nums.has(n)) nums.set(n, pdfPrintedNo(await lines(n))); return nums.get(n); };
  // 1) le etichette delle pagine, se il PDF le ha davvero
  let labels = null;
  try { labels = await doc.getPageLabels(); } catch { labels = null; }
  if (labels && labels.every((l, i) => String(l) === String(i + 1))) labels = null;
  const labelMap = new Map();
  (labels || []).forEach((l, i) => { const k = String(l || '').trim().toLowerCase(); if (k && !labelMap.has(k)) labelMap.set(k, i + 1); });
  // 2) lo sfasamento iniziale: dai numeri stampati su qualche pagina sparsa
  let est = offset;
  if (est === null) {
    const counts = new Map();
    const a = Math.max(1, Math.floor(N * 0.06)), steps = Math.min(16, N);
    for (let i = 0; i < steps; i++) {
      if (signal?.aborted) throw new DOMException('Fermato', 'AbortError');
      const n = Math.min(N, Math.round(a + (N - a) * i / Math.max(1, steps - 1)));
      const v = await numOf(n);
      if (v) counts.set(n - v, (counts.get(n - v) || 0) + 1);
    }
    const top = [...counts.entries()].sort((x, y) => y[1] - x[1])[0];
    if (top && top[1] >= 2) est = top[0];
  }
  let last = est;
  const out = [];
  let i = 0;
  for (const e of entries) {
    if (signal?.aborted) throw new DOMException('Fermato', 'AbortError');
    onProgress(++i, entries.length);
    const r = { ...e, page: 0, y: 0, how: '' };
    const lab = labelMap.get(String(e.pp).trim().toLowerCase());
    const p = /^\d+$/.test(e.pp) ? +e.pp : 0;
    const key = tocCompact(e.title.replace(/^[\dIVXivx]+(\.\d+)*[.)]?\s+/, '')).slice(0, 26) || tocCompact(e.title).slice(0, 26);
    const hasTitle = async n => {
      // le pagine dell’indice hanno tutti i titoli: lì non vale
      if (key.length < 5 || isToc(n)) return null;
      const pl = await lines(n);
      // il titolo nel corpo della pagina (non nell’intestazione, dove ripetono il capitolo)
      const body = pl.lines.filter(l => l.yb > 0.07 && l.yb < 0.95);
      for (let k = 0; k < body.length; k++) {
        const two = tocCompact(body[k].t + (body[k + 1] ? ` ${body[k + 1].t}` : ''));
        if (two.includes(key)) return body[k];
      }
      return null;
    };
    let guess = 0;
    if (lab) guess = lab;
    else if (p && last !== null) guess = p + last;
    else if (p) {
      // nessuna stima ancora: cerco in avanti la pagina con quel numero stampato, o con il titolo
      for (let n = Math.min(N, p); n <= Math.min(N, p + 80) && !guess; n++) if ((await numOf(n)) === p || (await hasTitle(n))) guess = n;
    }
    if (!guess) { out.push(r); continue; }
    guess = Math.max(1, Math.min(N, guess));
    const win = [0, -1, 1, -2, 2, -3, 3, -4, 4, -5, 5, -6, 6].map(d => guess + d).filter(n => n >= 1 && n <= N);
    let byNum = 0;
    if (lab) byNum = lab;
    else for (const n of win) { if ((await numOf(n)) === p) { byNum = n; break; } }
    let line = byNum ? await hasTitle(byNum) : null;
    // tavole o pagine senza numero in mezzo: la pagina giusta può essere parecchio più avanti
    if (!byNum && p && !(await hasTitle(guess))) {
      for (let n = guess + 7; n <= Math.min(N, guess + 40); n++) {
        if ((await numOf(n)) === p) { byNum = n; line = await hasTitle(n); break; }
        const tl = await hasTitle(n);
        if (tl) { r.page = n; r.how = 'title'; line = tl; break; }
      }
    }
    if (byNum) { r.page = byNum; r.how = line ? 'both' : 'num'; }
    else if (!r.page) {
      for (const n of win.slice(0, 7)) { line = await hasTitle(n); if (line) { r.page = n; r.how = 'title'; break; } }
      if (!r.page) { r.page = guess; r.how = 'guess'; }
    }
    if (line) r.y = Math.max(0, +(line.y - 0.015).toFixed(3));
    if (p && r.how !== 'guess') last = r.page - p;
    out.push(r);
  }
  return { list: out, est };
}
// il testo riconosciuto di PDF eliminati altrove, solo su questo dispositivo
async function pdfOcrPrune() {
  try {
    const keys = await DB.run('pdfocr', 'readonly', tx => tx.objectStore('pdfocr').getAllKeys());
    for (const id of keys || []) if (!pdfById(id)) await pdfOcrDrop(id);
  } catch { /* niente */ }
}
// le parole riconosciute nel formato del testo di pdf.js: così tutto il resto del lettore le usa senza saperlo
function pdfOcrTextContent(pg) {
  const items = [];
  const H = pg.h;
  (pg.lines || []).forEach(line => {
    line.forEach((w, i) => {
      const [str, x0, y0, x1, y1] = w;
      const h = Math.max(3, y1 - y0);
      const f = H - (y1 - h * 0.2);
      items.push({ str, dir: 'ltr', width: Math.max(1, x1 - x0), height: h, transform: [h, 0, 0, h, x0, f], fontName: 'ocr', hasEOL: i === line.length - 1 });
      const nx = line[i + 1];
      if (nx) {
        const gap = Math.max(h * 0.2, nx[1] - x1);
        items.push({ str: ' ', dir: 'ltr', width: gap, height: h, transform: [h, 0, 0, h, x1, f], fontName: 'ocr', hasEOL: false });
      }
    });
  });
  return { items, styles: { ocr: { fontFamily: 'sans-serif', ascent: 0.8, descent: -0.2, vertical: false } }, lang: 'it' };
}
// una volta per documento: le pagine senza testo proprio rispondono con il testo riconosciuto
function withOcr(doc, id) {
  if (!doc || doc.__ocrId) return doc;
  doc.__ocrId = id;
  const orig = doc.getPage.bind(doc);
  doc.getPage = async n => {
    const p = await orig(n);
    if (!p.__ocr) {
      p.__ocr = true;
      const og = p.getTextContent.bind(p);
      p.nativeTextContent = og;
      p.getTextContent = async (...args) => {
        const tc = await og(...args);
        if (tc.items.some(i => String(i.str || '').trim())) return tc;
        const o = pdfOcrPage(id, n);
        return o ? pdfOcrTextContent(o) : tc;
      };
    }
    return p;
  };
  return doc;
}
let tessWorkerP = null;
let tessIdle = 0;
async function tessWorker(onLoad) {
  clearTimeout(tessIdle);
  if (!tessWorkerP) {
    tessWorkerP = (async () => {
      if (!window.Tesseract) {
        try { await loadScript(OCR_TESS_URL); } catch { throw new Error('Per la prima volta serve internet: scarico il riconoscimento del testo.'); }
      }
      if (!window.Tesseract) throw new Error('Il riconoscimento del testo non si è caricato.');
      const w = await window.Tesseract.createWorker(['ita', 'eng'], 1, { logger: m => { if (onLoad && m && /load|initializ/i.test(m.status || '')) onLoad(m); } });
      try { await w.setParameters({ tessedit_pageseg_mode: (window.Tesseract.PSM && window.Tesseract.PSM.AUTO) || '3', preserve_interword_spaces: '1' }); } catch { /* valori di base */ }
      return w;
    })();
    tessWorkerP.catch(() => { tessWorkerP = null; });
  }
  return tessWorkerP;
}
// dopo un minuto senza lavoro libero la memoria (il riconoscimento ne usa parecchia)
function tessRelease(now = false) {
  clearTimeout(tessIdle);
  const go = async () => { const p = tessWorkerP; tessWorkerP = null; if (p) { try { (await p).terminate(); } catch { /* niente */ } } };
  if (now) go(); else tessIdle = setTimeout(go, 60000);
}
// riconosce una pagina: la disegna grande (circa 2000 pixel) e prende le parole riga per riga
async function pdfOcrRecognize(page, onLoad) {
  const base = page.getViewport({ scale: 1 });
  const scale = Math.max(1.5, Math.min(3.5, 2000 / base.width));
  const vp = page.getViewport({ scale });
  const cv = document.createElement('canvas');
  cv.width = Math.round(vp.width);
  cv.height = Math.round(vp.height);
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, cv.width, cv.height);
  await page.render({ canvasContext: ctx, viewport: vp }).promise;
  const w = await tessWorker(onLoad);
  const { data } = await w.recognize(cv, {}, { text: true, blocks: true });
  cv.width = cv.height = 1;
  const r = v => +(v / scale).toFixed(1);
  const toLine = words => (words || [])
    .filter(x => x && String(x.text || '').trim() && (x.confidence ?? 100) >= 35)
    .map(x => [String(x.text).trim(), r(x.bbox.x0), r(x.bbox.y0), r(x.bbox.x1), r(x.bbox.y1)]);
  const lines = [];
  (data.blocks || []).forEach(b => (b.paragraphs || []).forEach(pp => (pp.lines || []).forEach(l => { const ln = toLine(l.words); if (ln.length) lines.push(ln); })));
  if (!lines.length && Array.isArray(data.lines)) data.lines.forEach(l => { const ln = toLine(l.words); if (ln.length) lines.push(ln); });
  return { w: +base.width.toFixed(1), h: +base.height.toFixed(1), lines, conf: Math.round(data.confidence || 0) };
}

// una parte della pagina come immagine, alla larghezza voluta
async function renderPdfCrop(doc, pageNo, box, width, annMeta = null) {
  const page = await doc.getPage(pageNo);
  const base = page.getViewport({ scale: 1 });
  const scale = Math.min(4, Math.max(0.2, width / Math.max(1, box.w * base.width)));
  const vp = page.getViewport({ scale });
  const full = document.createElement('canvas');
  full.width = Math.round(vp.width);
  full.height = Math.round(vp.height);
  const ctx = full.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, full.width, full.height);
  await page.render({ canvasContext: ctx, viewport: vp }).promise;
  if (annMeta) await paintPdfAnns(ctx, (annMeta.annots || []).filter(a => a.page === pageNo && PDF_DRAWN_TYPES.has(a.type)), { width: base.width, height: base.height }, full.width, full.height);
  const sx = Math.round(box.x * full.width), sy = Math.round(box.y * full.height);
  const sw = Math.max(1, Math.round(box.w * full.width)), sh = Math.max(1, Math.round(box.h * full.height));
  const out = document.createElement('canvas');
  out.width = sw;
  out.height = sh;
  out.getContext('2d').drawImage(full, sx, sy, sw, sh, 0, 0, sw, sh);
  return out;
}
// le scritte brevi (etichette) intorno a un riquadro: il riquadro si allarga fino a comprenderle
async function boxWithLabels(doc, pageNo, box) {
  const page = await doc.getPage(pageNo);
  const vp = page.getViewport({ scale: 1 });
  const tc = await page.getTextContent();
  const near = { x: box.x - 0.16, y: box.y - 0.07, r: box.x + box.w + 0.16, b: box.y + box.h + 0.07 };
  let { x, y } = box, r = box.x + box.w, b = box.y + box.h;
  tc.items.forEach(it => {
    const s = String(it.str || '').trim();
    if (!s || s.length > 45) return;
    const [ax, ay] = vp.convertToViewportPoint(it.transform[4], it.transform[5]);
    const h = Math.abs(it.height || it.transform[3] || 8);
    const ix = ax / vp.width, iy = (ay - h) / vp.height, ir = (ax + (it.width || s.length * h * 0.5)) / vp.width, ib = ay / vp.height;
    if (ir < near.x || ix > near.r || ib < near.y || iy > near.b) return;
    x = Math.min(x, ix); y = Math.min(y, iy); r = Math.max(r, ir); b = Math.max(b, ib);
  });
  const pad = 0.008;
  x = Math.max(0, x - pad); y = Math.max(0, y - pad); r = Math.min(1, r + pad); b = Math.min(1, b + pad);
  return { x, y, w: r - x, h: b - y };
}
function cropEditor({ doc, page, box, title = '', autoLabels = false, peerSec = null }) {
  return new Promise(async resolve => {
    let bx = { ...(box || { x: 0.05, y: 0.05, w: 0.9, h: 0.9 }) };
    const root = $('#modalRoot');
    const peerLabel = peerSec ? (peerSec.title.length > 26 ? peerSec.title.slice(0, 25) + '…' : peerSec.title) : '';
    root.innerHTML = `
      <div class="overlay full ce-wrap" role="dialog" aria-modal="true" aria-label="Ritaglio">
        <div class="ce-head">
          <b>${esc(title || `Ritaglio, pagina ${page}`)}</b>
          <div class="inline">
            <button class="btn sm" type="button" data-ce="labels" title="Allarga il riquadro fino a comprendere le etichette intorno">Includi le scritte vicine</button>
            <button class="btn sm ghost" type="button" data-ce="page">Tutta la pagina</button>
            <button class="btn sm ghost" type="button" data-ce="no">Annulla</button>
            ${peerSec ? `<button class="btn sm primary" type="button" data-ce="peer" title="Invia subito il ritaglio alla sezione aperta di fianco">➜ Invia a “${esc(peerLabel)}”</button><button class="btn sm" type="button" data-ce="ok">Altre opzioni…</button>` : '<button class="btn sm primary" type="button" data-ce="ok">Usa questo riquadro</button>'}
          </div>
        </div>
        <p class="hint ce-hint">Trascina i quadratini per allargare o stringere, il riquadro per spostarlo; trascina fuori per disegnarne uno nuovo.</p>
        <div class="ce-scroll"><div class="ce-stage"><canvas class="ce-cv"></canvas>
          <div class="ce-box">${['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].map(k => `<span class="ce-h ce-${k}" data-h="${k}"></span>`).join('')}</div></div></div>
      </div>`;
    const ceWin = root.firstElementChild;
    const done = v => { root.innerHTML = ''; document.removeEventListener('keydown', onKey, true); resolve(v); };
    const onKey = e => { if (e.key === 'Escape') { e.stopPropagation(); done(null); } if (e.key === 'Enter') { e.preventDefault(); done(bx); } };
    document.addEventListener('keydown', onKey, true);
    const cv = $('.ce-cv', root), stage = $('.ce-stage', root), boxEl = $('.ce-box', root);
    // la pagina, larga quanto lo schermo permette
    try {
      const pg = await doc.getPage(page);
      const base = pg.getViewport({ scale: 1 });
      const maxW = Math.min(1100, window.innerWidth - 32), maxH = window.innerHeight - 150;
      const cssScale = Math.min(maxW / base.width, Math.max(maxH, 300) / base.height * 1.6, 3);
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const vp = pg.getViewport({ scale: cssScale * dpr });
      cv.width = Math.round(vp.width); cv.height = Math.round(vp.height);
      cv.style.width = `${Math.round(vp.width / dpr)}px`; cv.style.height = `${Math.round(vp.height / dpr)}px`;
      const c = cv.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, cv.width, cv.height);
      await pg.render({ canvasContext: c, viewport: vp }).promise;
    } catch (err) { toast('Non riesco a mostrare la pagina', 'err'); done(null); return; }
    if (!root.querySelector('.ce-wrap')) return;
    const W = () => cv.clientWidth, H = () => cv.clientHeight;
    const paint = () => {
      boxEl.style.left = `${bx.x * W()}px`; boxEl.style.top = `${bx.y * H()}px`;
      boxEl.style.width = `${bx.w * W()}px`; boxEl.style.height = `${bx.h * H()}px`;
    };
    if (autoLabels) { try { bx = await boxWithLabels(doc, page, bx); } catch { /* resta com’era */ } }
    paint();
    // il riquadro in vista
    setTimeout(() => boxEl.scrollIntoView({ block: 'center', inline: 'center' }), 30);
    let drag = null;
    const pt = e => { const r = cv.getBoundingClientRect(); return [Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), Math.max(0, Math.min(1, (e.clientY - r.top) / r.height))]; };
    stage.addEventListener('pointerdown', e => {
      if (e.button > 0) return;
      e.preventDefault();
      const p = pt(e);
      const h = e.target.closest('[data-h]');
      if (h) drag = { k: h.dataset.h, p0: p, b0: { ...bx } };
      else if (e.target.closest('.ce-box')) drag = { k: 'move', p0: p, b0: { ...bx } };
      else drag = { k: 'new', p0: p, b0: { x: p[0], y: p[1], w: 0, h: 0 } };
      try { stage.setPointerCapture(e.pointerId); } catch { /* ignora */ }
    });
    stage.addEventListener('pointermove', e => {
      if (!drag) return;
      const [px, py] = pt(e);
      const dx = px - drag.p0[0], dy = py - drag.p0[1];
      const b = { ...drag.b0 };
      let L = b.x, T = b.y, R2 = b.x + b.w, B = b.y + b.h;
      if (drag.k === 'move') { const nx = Math.max(0, Math.min(1 - b.w, b.x + dx)), ny = Math.max(0, Math.min(1 - b.h, b.y + dy)); bx = { ...b, x: nx, y: ny }; paint(); return; }
      if (drag.k === 'new') { L = Math.min(drag.p0[0], px); R2 = Math.max(drag.p0[0], px); T = Math.min(drag.p0[1], py); B = Math.max(drag.p0[1], py); }
      else {
        if (drag.k.includes('w')) L = Math.min(R2 - 0.02, b.x + dx);
        if (drag.k.includes('e')) R2 = Math.max(L + 0.02, b.x + b.w + dx);
        if (drag.k.includes('n')) T = Math.min(B - 0.02, b.y + dy);
        if (drag.k.includes('s')) B = Math.max(T + 0.02, b.y + b.h + dy);
      }
      L = Math.max(0, L); T = Math.max(0, T); R2 = Math.min(1, R2); B = Math.min(1, B);
      bx = { x: L, y: T, w: R2 - L, h: B - T };
      paint();
    });
    const end = () => { if (drag && drag.k === 'new' && (bx.w < 0.02 || bx.h < 0.02)) { bx = drag.b0.w ? drag.b0 : { x: 0.05, y: 0.05, w: 0.9, h: 0.9 }; paint(); } drag = null; };
    stage.addEventListener('pointerup', end);
    stage.addEventListener('pointercancel', end);
    ceWin.addEventListener('click', async e => {
      const b = e.target.closest('[data-ce]');
      if (!b) return;
      if (b.dataset.ce === 'no') done(null);
      if (b.dataset.ce === 'peer') done({ ...bx, _sendPeer: true });
      if (b.dataset.ce === 'ok') done(bx);
      if (b.dataset.ce === 'page') { bx = { x: 0, y: 0, w: 1, h: 1 }; paint(); }
      if (b.dataset.ce === 'labels') { try { bx = await boxWithLabels(doc, page, bx); paint(); } catch { toast('Su questa pagina non trovo scritte da includere'); } }
    });
  });
}
// da dove viene un’immagine: il PDF, la pagina e il riquadro (per ritagliarla di nuovo)
async function setImageSource(im, pdfId, page, box, ann = false) {
  if (!im) return;
  im.src = { pdf: pdfId, page, box: { x: +box.x.toFixed(4), y: +box.y.toFixed(4), w: +box.w.toFixed(4), h: +box.h.toFixed(4) }, ...(ann ? { ann: true } : {}) };
  im.updated = Date.now();
  await DB.put('images', im);
}
function imageSourceOf(imageId) {
  const im = imageById(imageId);
  if (im && im.src && pdfById(im.src.pdf)) return { meta: pdfById(im.src.pdf), page: im.src.page, box: im.src.box, ann: !!im.src.ann };
  // immagini salvate prima: la didascalia dice “Nome del PDF, p. 12”
  const re = new RegExp(`!\\[([^\\]]*)\\]\\(img:${imageId}\\)`);
  for (const s of state.sections) {
    const m = String(s.md || '').match(re);
    if (!m) continue;
    const c = m[1].match(/^(.+?),\s*p(?:agina)?\.?\s*(\d+)\s*$/i);
    if (!c) continue;
    const meta = state.pdfs.find(p => p.name === c[1].trim()) || state.pdfs.find(p => foldAccents(p.name) === foldAccents(c[1].trim()));
    if (meta) return { meta, page: +c[2], box: null };
  }
  return null;
}
async function recropImage(imageId) {
  const src = imageSourceOf(imageId);
  const im = imageById(imageId);
  if (!src || !im) { toast('Non so da quale PDF viene questa immagine', 'err'); return false; }
  let doc;
  try { doc = await pdfDocFor(src.meta); } catch (err) { toast(err.message, 'err'); return false; }
  // senza il riquadro di prima: parto dalla figura più grande della pagina, se c’è
  let start = src.box;
  if (!start) {
    try {
      const { boxes } = await findPageImages(doc, src.page);
      const big = (boxes || []).slice().sort((a, b) => b.w * b.h - a.w * a.h)[0];
      if (big && big.w * big.h > 0.02) start = big;
    } catch { /* niente */ }
  }
  const inked = state.sections.filter(s => s.imgInk && s.imgInk[imageId]);
  if (inked.length && !(await modal({ title: 'Ritagliare di nuovo?', text: 'Su questa immagine hai scritto: ritagliandola di nuovo le scritte si tolgono, perché il riquadro cambia.', confirm: 'Ritaglia' }))) { doc.destroy(); return false; }
  const box = await cropEditor({ doc, page: src.page, box: start || { x: 0.05, y: 0.05, w: 0.9, h: 0.9 }, title: `${src.meta.name}, pagina ${src.page}`, autoLabels: !src.box && !!start });
  if (!box) { doc.destroy(); return false; }
  let withAnns = false;
  try {
    const base = (await doc.getPage(src.page)).getViewport({ scale: 1 });
    withAnns = await askCropAnnots(src.meta, src.page, box, { width: base.width, height: base.height });
  } catch { withAnns = !!src.ann; }
  if (withAnns === null) { doc.destroy(); return false; }
  const cv = await renderPdfCrop(doc, src.page, box, 1800, withAnns ? src.meta : null);
  doc.destroy();
  const img = await canvasToImage(cv, 0.9);
  // stessa immagine, contenuto nuovo: si aggiorna ovunque sia usata
  Object.assign(im, { blob: img.blob, w: img.w, h: img.h, size: img.blob.size, mime: img.blob.type });
  await setImageSource(im, src.meta.id, src.page, box, withAnns);
  forgetImageUrl(im.id);
  for (const s of inked) {
    const r = s.imgInk[imageId];
    const next = { ...s.imgInk };
    delete next[imageId];
    s.imgInk = next;
    await saveSection(s);
    if (r && r.orig) await removeOrphanImages([r.orig]);
  }
  scheduleSync();
  const hadLabels = state.sections.some(s => (labelSets(s)[im.id]?.masks || []).length);
  toast(hadLabels ? 'Immagine ritagliata di nuovo. Controlla le etichette: il riquadro è cambiato' : 'Immagine ritagliata di nuovo');
  return true;
}

/* =====================================================================
   v4.00: legenda dei colori, appunti dalle evidenziazioni, fogli per
   appunti tra le pagine, ascolto ad alta voce, PDF annotato da scaricare.
   ===================================================================== */
// Legenda: un significato per ogni colore dell’evidenziatore, uguale in tutti i PDF (si sincronizza)
const pdfLegendRec = () => state.links.find(l => l.kind === 'pdflegend') || null;
const pdfLegend = () => (pdfLegendRec() && pdfLegendRec().colors) || {};
const pdfColMeaning = k => String(pdfLegend()[k] || '').trim();
const pdfColLabel = k => pdfColMeaning(k) || pdfCol(k, 3);
async function savePdfLegend(colors) {
  const rec = pdfLegendRec() || { id: '_pdflegend', kind: 'pdflegend', notebookId: '_pdflegend', created: Date.now() };
  rec.colors = Object.fromEntries(Object.entries(colors).map(([k, v]) => [k, String(v || '').trim().slice(0, 60)]).filter(([, v]) => v));
  await saveLink(rec);
}
function pdfLegendSheet() {
  return new Promise(resolve => {
    const L = pdfLegend();
    const sh = openSheet(`
      <h2>Legenda dei colori</h2>
      <p class="sheet-sub">Dai un significato a ogni colore (per esempio giallo = definizioni, rosso = da sapere per l’esame). Vale per tutti i PDF: lo vedi sui colori dell’evidenziatore e negli appunti creati dalle evidenziazioni.</p>
      <div class="pdf-legend-ed">${PDF_COLORS.map(([k, , , n]) => `
        <label class="pdf-legend-row"><span class="rt-dot pdf-hl-dot" style="--dot:${pdfCol(k)}" aria-hidden="true"></span><span class="pdf-legend-n">${n}</span>
          <input class="input" data-leg="${k}" value="${esc(L[k] || '')}" placeholder="${esc(({ c: 'es. Definizioni', a: 'es. Sintomi / Clinica', f: 'es. Farmaci / Terapia', i: 'es. Esame / Attenzione', s: 'es. Meccanismi / Anatomia', m: 'es. Diagnosi / Valori', y: 'es. Definizioni', g: 'es. Clinica', b: 'es. Meccanismi', r: 'es. Da sapere per l’esame', p: 'es. Farmaci' })[k] || 'Significato')}" maxlength="60"></label>`).join('')}
      </div>
      <div class="modal-actions">
        <button class="btn ghost" type="button" data-lg="no">Annulla</button>
        <button class="btn primary" type="button" data-lg="ok">Salva</button>
      </div>`, { label: 'Legenda dei colori', onClose: resolve });
    $('[data-lg="no"]', sh.el).onclick = () => sh.close(null);
    $('[data-lg="ok"]', sh.el).onclick = async () => {
      const colors = Object.fromEntries($$('[data-leg]', sh.el).map(i => [i.dataset.leg, i.value]));
      await savePdfLegend(colors);
      sh.close(colors);
    };
  });
}
// testo del PDF pulito: parole spezzate a fine riga ricucite, spazi in fila tolti
const cleanPdfText = t => String(t || '').replace(/(\p{L})-\s*\n\s*(\p{L})/gu, '$1$2').replace(/\s+/g, ' ').trim();
// un frammento del PDF dentro una riga di markdown, senza segni che cambiano il significato
const mdSafe = t => cleanPdfText(t).replace(/\{\{|\}\}/g, '').replace(/==/g, '=').replace(/\|/g, '/').replace(/^([#>\-*+]|\d+[.)])\s/, '$1 ');
// fogli per appunti: hanno come “pagina” un numero con la virgola (3,01 = primo foglio dopo la pagina 3)
const sheetKey = s => +(s.after + s.k / 100).toFixed(2);
const isSheetPage = p => !Number.isInteger(+p);
// v4.01: l’evidenziatore della penna si segna con m (prima si capiva dallo spessore, che ora cambia con lo zoom)
const inkIsMarker = a => (a.m !== undefined ? !!a.m : a.w >= 6);
const pgLabel = p => (isSheetPage(p) ? `foglio dopo p. ${Math.floor(p)}` : `${p}`);

// Appunti dalle evidenziazioni: una sezione con le frasi raggruppate per colore (o per pagina)
function pdfHlNotesMd(meta, list, { by = 'color' } = {}) {
  const link = p => (isSheetPage(p) ? `[foglio dopo p. ${Math.floor(p)}](#/pdf/${meta.id}/${p})` : `[p. ${p}](#/pdf/${meta.id}/${p})`);
  const ord = (a, b) => a.page - b.page || (a.rects?.[0]?.[1] ?? a.y ?? 0) - (b.rects?.[0]?.[1] ?? b.y ?? 0);
  const line = (a, withColor) => {
    const out = [];
    const t = mdSafe(a.text || '');
    const tag = withColor && a.color && a.type !== 'note' ? ` · *${pdfColLabel(a.color)}*` : '';
    if (a.type === 'note') out.push(`- ✎ ${mdSafe(a.note || '')} (${link(a.page)})`);
    else if (t) out.push(`- ${a.type === 'hl' ? `{{${a.color || 'y'}|${t}}}` : a.type === 'ul' ? `{{u${a.color || ''}|${t}}}` : t} (${link(a.page)})${tag}`);
    else out.push(`- *riquadro senza testo* (${link(a.page)})${tag}`);
    if (a.type !== 'note' && a.note) out.push(`  - ✎ ${mdSafe(a.note)}`);
    return out.join('\n');
  };
  const parts = [];
  if (by === 'page') {
    const pages = [...new Set(list.map(a => Math.floor(a.page)))].sort((a, b) => a - b);
    pages.forEach(p => parts.push(`### Pagina ${p}\n\n${list.filter(a => Math.floor(a.page) === p).sort(ord).map(a => line(a, true)).join('\n')}`));
  } else {
    const keys = PDF_COLORS.map(c => c[0]).filter(k => list.some(a => a.type !== 'note' && (a.color || 'y') === k));
    keys.forEach(k => {
      const m = pdfColMeaning(k);
      parts.push(`### ${m ? `${m} {{${k}|${pdfCol(k, 3).toLowerCase()}}}` : `{{${k}|${pdfCol(k, 3)}}}`}\n\n${list.filter(a => a.type !== 'note' && (a.color || 'y') === k).sort(ord).map(a => line(a, false)).join('\n')}`);
    });
    const notes = list.filter(a => a.type === 'note').sort(ord);
    if (notes.length) parts.push(`### Note\n\n${notes.map(a => line(a, false)).join('\n')}`);
  }
  return `## Dalle evidenziazioni di “${meta.name}”\n\n${parts.join('\n\n')}\n`;
}
function pdfHlNotesFlow(meta) {
  const usable = a => (['hl', 'ul'].includes(a.type) && (a.text || a.note)) || (a.type === 'note' && a.note);
  const all = (meta.annots || []).filter(usable);
  if (!all.length) { toast('Non ci sono ancora evidenziazioni con del testo in questo PDF'); return; }
  const made = new Set(meta.notesMade || []);
  const fresh = all.filter(a => !made.has(a.id));
  const used = PDF_COLORS.map(c => c[0]).filter(k => all.some(a => a.type !== 'note' && (a.color || 'y') === k));
  const hasNotes = all.some(a => a.type === 'note');
  const sec = secById(meta.sectionId);
  return new Promise(resolve => {
    const sh = openSheet(`
      <h2>Appunti dalle evidenziazioni</h2>
      <p class="sheet-sub">Le frasi evidenziate e sottolineate diventano un elenco, con il numero di pagina che riporta al PDF. Le parti barrate restano fuori.</p>
      <div class="seg sm" role="group" aria-label="Raggruppa">
        <button type="button" data-hb="color" aria-pressed="true">Per colore</button>
        <button type="button" data-hb="page" aria-pressed="false">Per pagina</button>
      </div>
      <div class="pdf-hn-colors" role="group" aria-label="Colori da includere">
        ${used.map(k => `<label class="chip-check"><input type="checkbox" data-hc="${k}" checked><span class="rt-dot pdf-hl-dot" style="--dot:${pdfCol(k)}" aria-hidden="true"></span>${esc(pdfColLabel(k))}</label>`).join('')}
        ${hasNotes ? '<label class="chip-check"><input type="checkbox" data-hc="note" checked>✎ Note</label>' : ''}
      </div>
      ${made.size && fresh.length < all.length ? `<label class="check"><input type="checkbox" id="hnFresh" ${fresh.length ? 'checked' : ''}><span>Solo quelle nuove dall’ultima volta (${fresh.length})</span></label>` : ''}
      <button type="button" class="btn sm ghost" data-hn="legend">Legenda dei colori…</button>
      <pre class="pdf-hn-prev" id="hnPrev"></pre>
      <div class="modal-actions pdf-hn-acts">
        <button class="btn ghost" type="button" data-hn="no">Annulla</button>
        ${sec ? `<button class="btn ghost" type="button" data-hn="append">In fondo a “${esc(sec.title.slice(0, 40))}”</button>` : ''}
        <button class="btn ghost" type="button" data-hn="pick">In un’altra sezione…</button>
        <button class="btn primary" type="button" data-hn="new">Nuova sezione</button>
      </div>`, { label: 'Appunti dalle evidenziazioni', onClose: resolve });
    let by = 'color';
    const pick = () => {
      const on = new Set($$('[data-hc]', sh.el).filter(i => i.checked).map(i => i.dataset.hc));
      const onlyNew = $('#hnFresh', sh.el)?.checked;
      return all.filter(a => (a.type === 'note' ? on.has('note') : on.has(a.color || 'y')) && (!onlyNew || !made.has(a.id)));
    };
    const prev = () => {
      const list = pick();
      $('#hnPrev', sh.el).textContent = list.length ? pdfHlNotesMd(meta, list, { by }).slice(0, 1400) : 'Niente da mettere negli appunti con queste scelte.';
      $$('[data-hn="append"], [data-hn="pick"], [data-hn="new"]', sh.el).forEach(b => { b.disabled = !list.length; });
    };
    sh.el.addEventListener('change', prev);
    sh.el.addEventListener('click', async e => {
      const hb = e.target.closest('[data-hb]');
      if (hb) { by = hb.dataset.hb; $$('[data-hb]', sh.el).forEach(b => { b.classList.toggle('on', b === hb); b.setAttribute('aria-pressed', b === hb); }); prev(); return; }
      const b = e.target.closest('[data-hn]');
      if (!b || b.disabled) return;
      const act = b.dataset.hn;
      if (act === 'no') { sh.close(null); return; }
      if (act === 'legend') { sh.close(null); if (await pdfLegendSheet()) pdfHlNotesFlow(meta); return; }
      const list = pick();
      if (!list.length) return;
      const md = pdfHlNotesMd(meta, list, { by });
      let target = null;
      if (act === 'append') target = sec;
      if (act === 'pick') { sh.close(null); const id = await pickSection({ title: 'In quale sezione?', pre: meta.sectionId || '' }); target = id ? secById(id) : null; if (!target) return; }
      if (target) {
        target.md = `${String(target.md || '').replace(/\s+$/, '')}\n\n${md}`;
        target.updated = Date.now();
        await saveSection(target);
      } else {
        target = newSection(meta.notebookId, { title: `Appunti: ${meta.name}`, md: `# Appunti: ${meta.name}\n\n${md}`, groupId: sec ? sec.groupId : null });
        await saveSection(target);
      }
      meta.notesMade = [...new Set([...(meta.notesMade || []), ...list.map(a => a.id)])];
      await savePdfMeta(meta);
      if (sh.el.isConnected) sh.close(target);
      else resolve(target);
      const t = target;
      toast(`${list.length} ${list.length === 1 ? 'voce messa' : 'voci messe'} in “${t.title}”`, '', { label: 'Apri', fn: () => go(`#/sec/${t.id}/read`) });
    });
    prev();
  });
}

// Ascolto del PDF ad alta voce, dalla pagina in cui sei: legge pagina per pagina e la segue
const PdfReader = {
  ctx: null, page: 0, parts: [], pi: 0, playing: false, token: 0, loadTok: 0, bar: null, wake: null, empty: 0,
  active() { return !!this.ctx; },
  chunks(t) {
    const sents = cleanPdfText(t).match(/[^.!?;]+(?:[.!?;]+|$)/g) || [];
    const out = [];
    let cur = '';
    for (let s of sents) {
      s = s.trim();
      if (!s) continue;
      if (cur && (cur.length + s.length) > 260) { out.push(cur); cur = s; } else cur = cur ? `${cur} ${s}` : s;
      while (cur.length > 420) {
        const sp = cur.lastIndexOf(' ', 320);
        const cut = sp > 120 ? sp : 320;
        out.push(cur.slice(0, cut));
        cur = cur.slice(cut).trim();
      }
    }
    if (cur) out.push(cur);
    return out.filter(c => /\p{L}{2,}/u.test(c));
  },
  async start(ctx) {
    if (!canSpeak && !Voice.useGemini()) { toast('Questo browser non sa leggere ad alta voce', 'err'); return; }
    if (Playlist.active()) Playlist.stop(true);
    this.stop(true);
    this.ctx = ctx;
    this.empty = 0;
    this.buildBar();
    if (!(await this.load(ctx.from, ctx.fromText))) return;
    this.setPlay(true);
  },
  // carica il testo di una pagina; salta da solo quelle senza testo (scansioni, pagine bianche)
  async load(n, fromText = '') {
    const my = ++this.loadTok;
    const ctx = this.ctx;
    for (; ctx && n <= ctx.pages; n++) {
      let t = '';
      try { t = await ctx.text(n); } catch { t = ''; }
      if (my !== this.loadTok || this.ctx !== ctx) return false;
      const parts = this.chunks(t);
      if (!parts.length) {
        if (++this.empty >= 6) { this.stop(true); toast(`Da qui in poi le pagine non hanno testo da leggere${n - 5 <= ctx.from ? ': forse è un PDF scansionato' : ''}`); return false; }
        continue;
      }
      this.empty = 0;
      this.page = n;
      this.parts = parts;
      this.pi = 0;
      if (fromText) {
        const f = foldAccents(cleanPdfText(fromText)).slice(0, 40);
        const i = parts.findIndex(p => foldAccents(p).includes(f.slice(0, 24)));
        if (i > 0) this.pi = i;
      }
      ctx.go(n);
      this.paint();
      this.media();
      return true;
    }
    if (this.ctx === ctx) { this.stop(true); toast('Fine del PDF'); }
    return false;
  },
  media() {
    if (!('mediaSession' in navigator) || !this.ctx) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({ title: `Pagina ${this.page}`, artist: this.ctx.name, album: 'PDF ad alta voce' });
      navigator.mediaSession.setActionHandler('play', () => this.setPlay(true));
      navigator.mediaSession.setActionHandler('pause', () => this.setPlay(false));
      navigator.mediaSession.setActionHandler('nexttrack', () => this.jump(1));
      navigator.mediaSession.setActionHandler('previoustrack', () => this.jump(-1));
    } catch { /* non tutti i browser */ }
  },
  buildBar() {
    if (this.bar) return;
    const bar = document.createElement('div');
    bar.className = 'ink-bar tts-bar pl-bar pdf-tts-bar';
    bar.setAttribute('role', 'toolbar');
    bar.setAttribute('aria-label', 'PDF ad alta voce');
    bar.innerHTML = `
      <div class="pl-info"><small class="pl-what"></small><b class="pl-title"></b></div>
      <div class="pl-ctrl">
        <button type="button" class="btn sm ghost" data-pr="prev" aria-label="Pagina precedente">⏮</button>
        <button type="button" class="btn sm primary pl-play" data-pr="play">Pausa</button>
        <button type="button" class="btn sm ghost" data-pr="next" aria-label="Pagina successiva">⏭</button>
        <select class="input ink-size" data-pr-rate aria-label="Velocità">${[0.8, 1, 1.2, 1.4, 1.7, 2].map(r => `<option value="${r}">${String(r).replace('.', ',')}×</option>`).join('')}</select>
        <button type="button" class="btn sm ghost" data-pr="stop" aria-label="Chiudi l’ascolto">✕</button>
      </div>`;
    document.body.append(bar);
    this.bar = bar;
    $('[data-pr-rate]', bar).value = String(S().ttsRate || 1);
    bar.addEventListener('click', e => {
      const b = e.target.closest('[data-pr]');
      if (!b) return;
      const a = b.dataset.pr;
      if (a === 'play') this.setPlay(!this.playing);
      if (a === 'next') this.jump(1);
      if (a === 'prev') this.jump(this.pi > 1 ? 0 : -1);
      if (a === 'stop') this.stop();
    });
    $('[data-pr-rate]', bar).addEventListener('change', e => { S().ttsRate = +e.target.value; Settings.save(); if (this.playing) this.speak(); });
  },
  paint() {
    if (!this.bar || !this.ctx) return;
    $('.pl-title', this.bar).textContent = `Pagina ${this.page} di ${this.ctx.pages}`;
    $('.pl-what', this.bar).textContent = `${this.ctx.name} · ${Math.min(this.pi + 1, this.parts.length)}/${this.parts.length}`;
    $('.pl-play', this.bar).textContent = this.playing ? 'Pausa' : 'Riprendi';
    document.body.classList.add('pl-on');
    this.ctx.onPage?.(this.page, true);
  },
  async keepAwake(on) {
    try {
      if (on && !this.wake && navigator.wakeLock) this.wake = await navigator.wakeLock.request('screen');
      if (!on && this.wake) { await this.wake.release(); this.wake = null; }
    } catch { this.wake = null; }
  },
  setPlay(v) {
    this.playing = v;
    this.keepAwake(v);
    if ('mediaSession' in navigator) { try { navigator.mediaSession.playbackState = v ? 'playing' : 'paused'; } catch { /* niente */ } }
    if (v) this.speak(); else { this.token++; Voice.stop(); if (canSpeak) speechSynthesis.cancel(); }
    this.paint();
  },
  async jump(d) {
    if (!this.ctx) return;
    this.token++;
    Voice.stop();
    if (canSpeak) speechSynthesis.cancel();
    if (d === 0) { this.pi = 0; if (this.playing) this.speak(); else this.paint(); return; }
    let n = this.page + d;
    if (n < 1) n = 1;
    if (d < 0) {
      // indietro: la prima pagina con del testo prima di questa
      for (; n >= 1; n--) { let t = ''; try { t = await this.ctx.text(n); } catch { /* niente */ } if (this.chunks(t).length) break; }
      if (n < 1) n = this.page;
    }
    if (await this.load(n) && this.playing) this.speak();
  },
  async advance() {
    this.pi++;
    if (this.pi < this.parts.length) { this.paint(); this.speak(); return; }
    if (await this.load(this.page + 1) && this.playing) this.speak();
  },
  speak() {
    const my = ++this.token;
    Voice.stop();
    if (canSpeak) speechSynthesis.cancel();
    const text = this.parts[this.pi];
    if (text === undefined) { this.advance(); return; }
    this.paint();
    const rate = +(S().ttsRate || 1);
    if (Voice.useGemini()) {
      Voice.play(text, rate).then(r => { if (my === this.token && this.playing && r !== 'stopped') this.advance(); })
        .catch(err => { if (my !== this.token) return; toast(`${err.message} Continuo con la voce del telefono.`, 'err'); S().ttsEngine = 'system'; Settings.save(); if (this.playing) this.speak(); });
      const nx = this.parts[this.pi + 1];
      if (nx) Voice.fetch(nx).catch(() => {});
      return;
    }
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'it-IT';
    const v = pickItalianVoice();
    if (v) u.voice = v;
    u.rate = rate;
    u.onend = () => { if (my === this.token && this.playing) setTimeout(() => { if (my === this.token && this.playing) this.advance(); }, 60); };
    u.onerror = e => { if (my === this.token && e.error !== 'interrupted' && e.error !== 'canceled' && this.playing) this.advance(); };
    speechSynthesis.speak(u);
  },
  stop(quiet = false) {
    const was = this.active();
    const ctx = this.ctx;
    this.playing = false;
    this.token++;
    this.loadTok++;
    if (was) { Voice.stop(); if (canSpeak) speechSynthesis.cancel(); }
    this.keepAwake(false);
    this.ctx = null;
    this.parts = [];
    if (this.bar) { this.bar.remove(); this.bar = null; }
    if (!Playlist.active()) document.body.classList.remove('pl-on');
    ctx?.onPage?.(0, false);
    if ('mediaSession' in navigator) { try { navigator.mediaSession.metadata = null; } catch { /* niente */ } }
    if (was && !quiet) toast('Ascolto chiuso');
  }
};

// PDF annotato da scaricare: evidenziazioni, penna, forme, testi e note dentro il file, più i fogli per appunti
const PDF_GREEK = { α: 'alfa', β: 'beta', γ: 'gamma', δ: 'delta', ε: 'epsilon', κ: 'kappa', λ: 'lambda', μ: 'mu', π: 'pi', σ: 'sigma', τ: 'tau', ω: 'omega', Δ: 'Delta', '→': '->', '←': '<-', '↑': '^', '↓': 'v', '≥': '>=', '≤': '<=', '≠': '!=', '±': '+/-', '×': 'x' };
function pdfSafeText(font) {
  const ok = new Map();
  return s => [...String(s || '')].map(ch => {
    if (PDF_GREEK[ch]) return PDF_GREEK[ch];
    if (!ok.has(ch)) { try { font.encodeText(ch); ok.set(ch, ch >= ' '); } catch { ok.set(ch, false); } }
    return ok.get(ch) ? ch : (/\p{Extended_Pictographic}/u.test(ch) ? '' : '?');
  }).join('');
}
function pdfWrap(font, size, text, width) {
  const out = [];
  for (const para of String(text).split('\n')) {
    let cur = '';
    for (const w of para.split(/\s+/)) {
      const t = cur ? `${cur} ${w}` : w;
      if (cur && font.widthOfTextAtSize(t, size) > width) { out.push(cur); cur = w; } else cur = t;
    }
    out.push(cur);
  }
  return out;
}
async function exportAnnotatedPdf(meta, blob, jsDoc, onStep = () => {}) {
  await ensurePdfLib();
  const { PDFDocument, rgb, StandardFonts, BlendMode, degrees, LineCapStyle } = window.PDFLib;
  const out = await PDFDocument.load(await blob.arrayBuffer(), { ignoreEncryption: true });
  const font = await out.embedFont(StandardFonts.Helvetica);
  const bold = await out.embedFont(StandardFonts.HelveticaBold);
  const safe = pdfSafeText(font);
  const col = h => { const m = String(h || '#000000').replace('#', ''); const v = m.length === 3 ? [...m].map(c => c + c).join('') : m.padEnd(6, '0'); return rgb(parseInt(v.slice(0, 2), 16) / 255, parseInt(v.slice(2, 4), 16) / 255, parseInt(v.slice(4, 6), 16) / 255); };
  const annots = (meta.annots || []).filter(a => a.type !== 'occ');
  const ord = (a, b) => a.page - b.page || (a.rects?.[0]?.[1] ?? a.y ?? 0) - (b.rects?.[0]?.[1] ?? b.y ?? 0);
  // le note hanno un numero: in pagina c’è il segno, in fondo al PDF il testo
  const noted = annots.filter(a => (a.type === 'note' && a.note) || (a.note && a.rects)).sort(ord);
  const num = new Map(noted.map((a, i) => [a.id, i + 1]));
  const byPage = new Map();
  annots.forEach(a => { if (!byPage.has(a.page)) byPage.set(a.page, []); byPage.get(a.page).push(a); });
  const drawList = (pg, list, P, rot) => {
    const box = (x, y, w, h) => {
      const [ax, ay] = P(x, y), [bx, by] = P(x + w, y + h);
      return { x: Math.min(ax, bx), y: Math.min(ay, by), width: Math.abs(bx - ax), height: Math.abs(by - ay) };
    };
    const path = pts => pts.map(([x, y], i) => { const [X, Y] = P(x, y); return `${i ? 'L' : 'M'}${X.toFixed(2)} ${(-Y).toFixed(2)}`; }).join(' ');
    const stroke = (d, color, w, opacity = 1) => pg.drawSvgPath(d, { x: 0, y: 0, borderColor: col(color), borderWidth: w, borderOpacity: opacity, borderLineCap: LineCapStyle.Round });
    for (const a of [...list].sort((x, y) => (x.type === 'hl' ? 0 : 1) - (y.type === 'hl' ? 0 : 1))) {
      if (a.type === 'hl') a.rects.forEach(r => pg.drawRectangle({ ...box(...r), color: col(pdfCol(a.color)), opacity: PDF_PASTEL_KEYS.has(a.color) ? 0.68 : 0.45, blendMode: BlendMode.Multiply }));
      else if (a.type === 'ul') { const ulH = Math.max(1.6, pg.getWidth() / 360); a.rects.forEach(r => pg.drawRectangle({ ...box(r[0], r[1] + r[3] - ulH, r[2], ulH), color: col(pdfCol(a.color, 2)) })); }
      else if (a.type === 'st') { const ulH = Math.max(1.6, pg.getWidth() / 360); a.rects.forEach(r => pg.drawRectangle({ ...box(r[0], r[1] + r[3] * 0.52 - ulH / 2, r[2], ulH), color: col(pdfCol(a.color, 2)) })); }
      else if (a.type === 'ink' && a.pts?.length) {
        const pts = a.pts.length === 1 ? [a.pts[0], [a.pts[0][0] + 0.01, a.pts[0][1]]] : a.pts;
        stroke(path(pts), a.color, a.w, inkIsMarker(a) ? (PDF_PASTEL_INKS.has((a.color || '').toLowerCase()) ? 0.65 : 0.4) : 1);
      } else if (a.type === 'shape') {
        const [x1, y1, x2, y2] = a.box;
        if (a.kind === 'ellipse') {
          const [cx, cy] = P((x1 + x2) / 2, (y1 + y2) / 2);
          const swap = rot % 180 !== 0;
          const rx = Math.abs(x2 - x1) / 2, ry = Math.abs(y2 - y1) / 2;
          pg.drawEllipse({ x: cx, y: cy, xScale: swap ? ry : rx, yScale: swap ? rx : ry, borderColor: col(a.color), borderWidth: a.w });
        } else if (a.kind === 'line' || a.kind === 'arrow') {
          let d = path([[x1, y1], [x2, y2]]);
          if (a.kind === 'arrow') {
            const ang = Math.atan2(y2 - y1, x2 - x1), L = 6 + a.w * 2;
            const h = k => [x2 - L * Math.cos(ang + k), y2 - L * Math.sin(ang + k)];
            d += ` ${path([h(0.45), [x2, y2], h(-0.45)])}`;
          }
          stroke(d, a.color, a.w);
        } else pg.drawRectangle({ ...box(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1)), borderColor: col(a.color), borderWidth: a.w });
      } else if (a.type === 'text') {
        String(a.text || '').split('\n').forEach((l, k) => {
          const [X, Y] = P(a.x, a.y + (k + 1) * a.fs * 1.25);
          pg.drawText(safe(l), { x: X, y: Y, size: a.fs, font, color: col(a.color), rotate: degrees(rot) });
        });
      }
      if (num.has(a.id)) {
        const pos = a.type === 'note' ? [a.x, a.y] : (() => { const r = a.rects[a.rects.length - 1]; return [r[0] + r[2] + 2, r[1]]; })();
        const [X, Y] = P(...pos);
        const n = String(num.get(a.id));
        pg.drawCircle({ x: X, y: Y, size: 6.5, color: rgb(0.13, 0.55, 0.6), borderColor: rgb(1, 1, 1), borderWidth: 1 });
        const w = bold.widthOfTextAtSize(n, 7);
        pg.drawText(n, { x: X - w / 2, y: Y - 2.5, size: 7, font: bold, color: rgb(1, 1, 1) });
      }
    }
  };
  // le pagine del PDF
  const pages = out.getPages();
  const nums = [...byPage.keys()].filter(p => Number.isInteger(p) && p >= 1 && p <= pages.length).sort((a, b) => a - b);
  let i = 0;
  for (const p of nums) {
    if (++i % 10 === 0) onStep(`Pagina ${p}…`);
    const vp = (await jsDoc.getPage(p)).getViewport({ scale: 1 });
    drawList(pages[p - 1], byPage.get(p), (x, y) => vp.convertToPdfPoint(x, y), vp.rotation || 0);
  }
  // i fogli per appunti, dal fondo per non spostare le posizioni
  const sheets = [...(meta.sheets || [])].sort((a, b) => sheetKey(b) - sheetKey(a));
  for (const s of sheets) {
    const pg = out.insertPage(Math.min(s.after, out.getPageCount()), [s.w, s.h]);
    const line = rgb(0.54, 0.64, 0.76);
    if (s.bg === 'lines') for (let y = 60; y < s.h - 24; y += 24) pg.drawLine({ start: { x: 28, y: s.h - y }, end: { x: s.w - 28, y: s.h - y }, thickness: 0.9, color: line });
    if (s.bg === 'grid') {
      for (let y = 18; y < s.h; y += 18) pg.drawLine({ start: { x: 0, y: s.h - y }, end: { x: s.w, y: s.h - y }, thickness: 0.75, color: line });
      for (let x = 18; x < s.w; x += 18) pg.drawLine({ start: { x, y: 0 }, end: { x, y: s.h }, thickness: 0.75, color: line });
    }
    if (s.bg === 'dots') {
      for (let y = 24; y < s.h - 12; y += 18) for (let x = 24; x < s.w - 12; x += 18) pg.drawCircle({ x, y: s.h - y, size: 1.15, color: line });
    }
    drawList(pg, byPage.get(sheetKey(s)) || [], (x, y) => [x, s.h - y], 0);
  }
  // in fondo: le note, con il numero e la pagina
  if (noted.length) {
    const [W, H] = pages[0] ? [pages[0].getWidth(), pages[0].getHeight()] : [595, 842];
    const pw = Math.max(W, H) === W && W > H ? 595 : W, ph = W > H ? 842 : H;
    let pg = out.addPage([pw, ph]);
    let y = ph - 56;
    pg.drawText(safe(`Note: ${meta.name}`).slice(0, 90), { x: 40, y, size: 15, font: bold, color: rgb(0.1, 0.1, 0.12) });
    y -= 28;
    for (const a of noted) {
      const head = `${num.get(a.id)}.  p. ${pgLabel(a.page)}`;
      const body = [a.text && a.type !== 'note' ? `«${cleanPdfText(a.text).slice(0, 400)}»` : '', a.note || ''].filter(Boolean).join('\n');
      const lines = pdfWrap(font, 10, body.split('\n').map(safe).join('\n'), pw - 110);
      if (y - 16 - lines.length * 13 < 40) { pg = out.addPage([pw, ph]); y = ph - 56; }
      pg.drawText(safe(head), { x: 40, y, size: 10, font: bold, color: rgb(0.13, 0.45, 0.5) });
      lines.forEach((l, k) => pg.drawText(l, { x: 96, y: y - k * 13, size: 10, font, color: rgb(0.15, 0.15, 0.18) }));
      y -= Math.max(1, lines.length) * 13 + 10;
    }
  }
  onStep('Salvo il file…');
  return out.save();
}
