'use strict';
(self.NB_FILE_VER = self.NB_FILE_VER || {})['07-schemi.js'] = '5.13';
/* StudyHub Notebook — 07-schemi.js
   Schemi da riordinare: estrazione automatica da qualsiasi sezione/paragrafo,
   salvataggio in sec.schemas (sincronizzato su Drive) e integrazione in 🎯 Allenamento. */

const Schemas = {
  listOf(sec) {
    return (sec && Array.isArray(sec.schemas)) ? sec.schemas : [];
  },

  cleanText(s) {
    return stripMarks(stripCloze(String(s || '')))
      .replace(/\^\[[^\]]*\]/g, '')
      .replace(/\[\[([^\]|]+\|)?([^\]]+)\]\]/g, '$2')
      .replace(/\*\*|__|`/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  },

  /* Estrae automaticamente gruppi (intestazione + sottopunti) da Markdown:
     1) Elenchi numerati con sottopunti (es. "1. Stria Acustica..." + "- Origina...")
     2) Titoli ##/### con elenchi puntati o numerati
     3) Elenchi puntati annidati */
  parseMd(md) {
    const lines = String(md || '').replace(/\r\n?/g, '\n').split('\n');
    const groups = [];
    let cur = null;
    let inFence = false;

    const pushCur = () => {
      if (cur && (cur.head || cur.items.length)) groups.push(cur);
      cur = null;
    };

    for (const raw of lines) {
      if (/^\s*```/.test(raw)) { inFence = !inFence; continue; }
      if (inFence) continue;
      const t = raw.trim();
      if (!t || /^!\[.*\]\(img:/.test(t) || /^[-*_]{3,}$/.test(t)) continue;

      const hMatch = t.match(/^#{2,4}\s+(.+)$/);
      const numMatch = raw.match(/^(\s*)(\d+)[.)]\s+(.+)$/);
      const bulMatch = raw.match(/^(\s*)[-*+•]\s+(.+)$/);

      if (hMatch) {
        pushCur();
        cur = { id: uid(), head: this.cleanText(hMatch[1]).replace(/:$/, ''), items: [] };
      } else if (numMatch && numMatch[1].length < 2) {
        pushCur();
        cur = { id: uid(), head: this.cleanText(numMatch[3]).replace(/:$/, ''), items: [] };
      } else if (bulMatch) {
        const txt = this.cleanText(bulMatch[2]);
        if (!txt) continue;
        if (!cur) {
          cur = { id: uid(), head: txt.replace(/:$/, ''), items: [] };
        } else {
          cur.items.push(txt);
        }
      } else if (cur) {
        const txt = this.cleanText(t);
        if (txt) cur.items.push(txt);
      }
    }
    pushCur();

    return groups.filter(g => g.head || g.items.length);
  },

  /* Apre l'elenco degli schemi della sezione (o direttamente la creazione se è vuoto) */
  openManager(sec) {
    const list = this.listOf(sec);
    if (!list.length) return this.openCreator(sec);

    const sh = openSheet(`
      <h2>🧩 Schemi da riordinare</h2>
      <p class="sheet-sub">${esc(sec.title)} · ${list.length} ${list.length === 1 ? 'schema salvato' : 'schemi salvati'}</p>
      <ul class="list" id="schList">
        ${list.map(sc => {
          const nItems = sc.groups.reduce((a, g) => a + (sc.hideHeads ? 1 : 0) + g.items.length, 0);
          return `<li class="sch-m-row">
            <button type="button" class="row" data-sch-play="${sc.id}">
              <span class="row-main">
                <span class="row-title">${esc(sc.title)}</span>
                <span class="row-sub">${sc.groups.length} gruppi · ${nItems} tessere · ${sc.hideHeads ? 'Tutto vuoto' : 'Titoli visibili'}</span>
              </span>
              <span class="pill soft">▶ Avvia</span>
            </button>
            <button type="button" class="btn sm ghost danger" data-sch-del="${sc.id}" aria-label="Elimina">✕</button>
          </li>`;
        }).join('')}
      </ul>
      <div class="modal-actions">
        <button type="button" class="btn ghost" data-sch-act="close">Chiudi</button>
        <button type="button" class="btn primary" data-sch-act="new">＋ Crea nuovo schema</button>
      </div>`, { label: 'Schemi da riordinare' });

    sh.el.addEventListener('click', async e => {
      const play = e.target.closest('[data-sch-play]');
      if (play) {
        const sc = this.listOf(sec).find(x => x.id === play.dataset.schPlay);
        sh.close();
        if (sc) this.play(sec, sc);
        return;
      }
      const del = e.target.closest('[data-sch-del]');
      if (del) {
        const ok = await modal({ title: 'Eliminare questo schema?', confirm: 'Elimina', danger: true });
        if (!ok) return;
        sec.schemas = this.listOf(sec).filter(x => x.id !== del.dataset.schDel);
        await saveSection(sec);
        sh.close();
        toast('Schema eliminato');
        this.injectSectionBtn();
        if (this.listOf(sec).length) this.openManager(sec);
        return;
      }
      const act = e.target.closest('[data-sch-act]')?.dataset.schAct;
      if (act === 'close') sh.close();
      if (act === 'new') { sh.close(); this.openCreator(sec); }
    });
  },

  /* Crea automaticamente lo schema dalla sezione o da un singolo paragrafo */
  openCreator(sec) {
    const { lines, list: heads } = parseMdHeadings(sec.md || '');
    const sources = [{ key: 'all', label: `Tutta la sezione (${sec.title})`, md: sec.md || '' }];
    heads.forEach((h, idx) => {
      const seg = lines.slice(h.line + 1, h.endLine).join('\n').trim();
      if (seg) sources.push({ key: String(idx), label: `${'› '.repeat(Math.max(0, h.level - 2))}${h.title}`, md: seg, title: h.title });
    });

    let curSrc = sources[0];
    let groups = this.parseMd(curSrc.md);
    let hideHeads = true;

    const sh = openSheet(`
      <h2>🧩 Crea schema da riordinare</h2>
      <p class="sheet-sub">Estrae automaticamente i blocchi dal testo. Puoi togliere le voci che non servono e salvarlo nei test.</p>
      <label class="field"><span>Da quale parte della sezione?</span>
        <select class="input" id="scSrc">${sources.map(s => `<option value="${esc(s.key)}">${esc(s.label)}</option>`).join('')}</select>
      </label>
      <label class="field"><span>Titolo dello schema</span>
        <input class="input" id="scTitle" value="${esc(sec.title)}">
      </label>
      <label class="check" style="margin:8px 0 12px">
        <input type="checkbox" id="scHideHeads" checked>
        <span><strong>Togli tutte le scritte</strong> (nascondi sia i titoli 1, 2, 3… sia i sottopunti)</span>
      </label>
      <div class="sch-ed-list" id="scPreview"></div>
      <div class="modal-actions">
        <button type="button" class="btn ghost" data-sc="no">Annulla</button>
        <button type="button" class="btn" data-sc="play">Salva e avvia</button>
        <button type="button" class="btn primary" data-sc="save">Salva nei test</button>
      </div>`, { label: 'Crea schema' });

    const drawPrev = () => {
      const box = $('#scPreview', sh.el);
      if (!groups.length) {
        box.innerHTML = '<p class="hint">Nessun elenco o struttura trovata in questa parte. Prova a scegliere un altro paragrafo.</p>';
        return;
      }
      box.innerHTML = groups.map((g, gi) => `
        <div class="sch-ed-grp">
          <div class="sch-ed-gh">
            <span class="sch-ed-num">${gi + 1}.</span>
            <strong>${esc(g.head)}</strong>
            <button type="button" class="btn sm ghost danger" data-rm-grp="${gi}" title="Rimuovi gruppo">✕</button>
          </div>
          ${g.items.length ? `<ul class="sch-ed-ul">${g.items.map((it, ii) => `
            <li><span>${esc(it)}</span><button type="button" class="btn sm ghost" data-rm-it="${gi}:${ii}" title="Rimuovi voce">✕</button></li>`).join('')}</ul>` : ''}
        </div>`).join('');
    };
    drawPrev();

    $('#scSrc', sh.el).addEventListener('change', e => {
      curSrc = sources.find(s => s.key === e.target.value) || sources[0];
      groups = this.parseMd(curSrc.md);
      $('#scTitle', sh.el).value = curSrc.title || sec.title;
      drawPrev();
    });
    $('#scHideHeads', sh.el).addEventListener('change', e => { hideHeads = e.target.checked; });

    sh.el.addEventListener('click', async e => {
      const rg = e.target.closest('[data-rm-grp]');
      if (rg) { groups.splice(+rg.dataset.rmGrp, 1); drawPrev(); return; }
      const ri = e.target.closest('[data-rm-it]');
      if (ri) {
        const [gi, ii] = ri.dataset.rmIt.split(':').map(Number);
        groups[gi]?.items.splice(ii, 1);
        drawPrev();
        return;
      }
      const act = e.target.closest('[data-sc]')?.dataset.sc;
      if (!act) return;
      if (act === 'no') { sh.close(); return; }
      if (!groups.length) { toast('Nessun blocco da salvare'); return; }

      const schema = {
        id: uid(),
        title: $('#scTitle', sh.el).value.trim() || sec.title,
        hideHeads,
        groups: groups.map(g => ({ id: g.id || uid(), head: g.head, items: [...g.items] })),
        created: Date.now()
      };
      sec.schemas = [...this.listOf(sec), schema];
      await saveSection(sec);
      sh.close();
      this.injectSectionBtn();
      toast('Schema salvato nei test');
      if (act === 'play') this.play(sec, schema);
    });
  },

  /* Esercizio interattivo di riordino a schermo intero */
  play(sec, schema) {
    const root = $('#modalRoot');
    const slots = [];
    const tiles = [];

    schema.groups.forEach((g, gi) => {
      if (schema.hideHeads && g.head) {
        const tid = uid();
        tiles.push({ id: tid, text: g.head, gIdx: gi, isHead: true });
        slots.push({ id: uid(), gIdx: gi, isHead: true, text: g.head, placedId: null, state: '', locked: false });
      }
      g.items.forEach(txt => {
        const tid = uid();
        tiles.push({ id: tid, text: txt, gIdx: gi, isHead: false });
        slots.push({ id: uid(), gIdx: gi, isHead: false, text: txt, placedId: null, state: '', locked: false });
      });
    });

    const shuffleArr = arr => {
      const a = arr.slice();
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    };

    let bankOrder = shuffleArr(tiles.map(t => t.id));
    let selectedTileId = null;
    let selectedSlotId = null;
    let stats = { ok: 0, wrong: 0, idk: 0, checked: false };

    const tileById = id => tiles.find(t => t.id === id);
    const slotById = id => slots.find(s => s.id === id);
    const isPlaced = tid => slots.some(s => s.placedId === tid);

    const place = (slotId, tid) => {
      const sl = slotById(slotId);
      if (!sl || sl.locked) return;
      slots.forEach(s => { if (s.placedId === tid && !s.locked) { s.placedId = null; s.state = ''; } });
      sl.placedId = tid;
      sl.state = '';
      selectedTileId = null;
      selectedSlotId = null;
      draw();
    };

    const unplace = slotId => {
      const sl = slotById(slotId);
      if (!sl || sl.locked || !sl.placedId) return;
      sl.placedId = null;
      sl.state = '';
      draw();
    };

    const draw = () => {
      const left = bankOrder.filter(tid => !isPlaced(tid));
      const filled = slots.filter(s => s.placedId || s.locked).length;

      root.innerHTML = `
        <div class="overlay full sch-play-ov" role="dialog" aria-modal="true" aria-label="${esc(schema.title)}">
          <header class="sch-p-head">
            <div>
              <strong>🧩 ${esc(schema.title)}</strong>
              <small class="muted-inline">${filled}/${slots.length} posizionati${stats.checked ? ` · ✓ ${stats.ok} · ✗ ${stats.wrong} · ? ${stats.idk} non so` : ''}</small>
            </div>
            <div class="inline">
              <button type="button" class="btn sm ghost" data-sp="idk" title="Rivela lo slot selezionato (o tutti i vuoti) come Non so">? Non so</button>
              <button type="button" class="btn sm primary" data-sp="check">Controlla</button>
              ${stats.checked && (stats.wrong > 0 || stats.idk > 0) ? '<button type="button" class="btn sm" data-sp="retry">↻ Ripeti sbagliate</button>' : ''}
              <button type="button" class="btn sm ghost" data-sp="reset">Ricomincia</button>
              <button type="button" class="btn sm ghost" data-sp="close">Chiudi</button>
            </div>
          </header>

          <div class="sch-p-layout">
            <div class="sch-p-board">
              ${schema.groups.map((g, gi) => {
                const headSlot = slots.find(s => s.gIdx === gi && s.isHead);
                const itemSlots = slots.filter(s => s.gIdx === gi && !s.isHead);
                const renderSlot = sl => {
                  const t = sl.placedId ? tileById(sl.placedId) : null;
                  const sel = selectedSlotId === sl.id;
                  return `<div class="sch-slot ${sl.isHead ? 'is-head' : ''} ${t ? 'filled' : 'empty'} ${sel ? 'sel' : ''} ${sl.state ? 'st-' + sl.state : ''}"
                    data-slot="${sl.id}" tabindex="0" role="button">
                    ${t ? `<span class="sch-slot-txt">${esc(t.text)}</span>` : '<span class="sch-slot-q">?</span>'}
                    ${sl.state === 'idk' ? '<span class="sch-badge idk">Non so</span>' : ''}
                  </div>`;
                };
                return `
                  <section class="sch-p-grp">
                    <div class="sch-p-gh">
                      <span class="sch-p-num">${gi + 1}.</span>
                      ${headSlot ? renderSlot(headSlot) : `<h3 class="sch-p-title">${esc(g.head)}</h3>`}
                    </div>
                    ${itemSlots.length ? `<ul class="sch-p-ul">${itemSlots.map(sl => `<li>${renderSlot(sl)}</li>`).join('')}</ul>` : ''}
                  </section>`;
              }).join('')}
            </div>

            <aside class="sch-p-bank" aria-label="Tessere da posizionare">
              <div class="sch-bank-h">Tessere da posizionare (${left.length})</div>
              <div class="sch-bank-list">
                ${left.length
                  ? left.map(tid => {
                      const t = tileById(tid);
                      return `<button type="button" class="sch-tile ${selectedTileId === tid ? 'sel' : ''}" data-tile="${tid}" draggable="true">${esc(t.text)}</button>`;
                    }).join('')
                  : '<p class="hint">Tutte le tessere sono state posizionate! Premi <strong>Controlla</strong>.</p>'}
              </div>
            </aside>
          </div>
        </div>`;

      $$('.sch-tile', root).forEach(el => {
        el.addEventListener('dragstart', e => {
          e.dataTransfer.setData('text/plain', el.dataset.tile);
        });
      });
      $$('.sch-slot', root).forEach(el => {
        el.addEventListener('dragover', e => { e.preventDefault(); el.classList.add('over'); });
        el.addEventListener('dragleave', () => el.classList.remove('over'));
        el.addEventListener('drop', e => {
          e.preventDefault();
          el.classList.remove('over');
          const tid = e.dataTransfer.getData('text/plain');
          if (tid && tileById(tid)) place(el.dataset.slot, tid);
        });
      });
    };

    const onClick = e => {
      const tileEl = e.target.closest('[data-tile]');
      if (tileEl) {
        const tid = tileEl.dataset.tile;
        if (selectedSlotId) { place(selectedSlotId, tid); return; }
        selectedTileId = selectedTileId === tid ? null : tid;
        draw();
        return;
      }
      const slotEl = e.target.closest('[data-slot]');
      if (slotEl) {
        const sid = slotEl.dataset.slot;
        const sl = slotById(sid);
        if (!sl || sl.locked) return;
        if (selectedTileId) { place(sid, selectedTileId); return; }
        if (sl.placedId) { unplace(sid); return; }
        selectedSlotId = selectedSlotId === sid ? null : sid;
        draw();
        return;
      }
      const act = e.target.closest('[data-sp]')?.dataset.sp;
      if (!act) return;
      if (act === 'close') { close(); return; }
      if (act === 'reset') {
        slots.forEach(s => { s.placedId = null; s.state = ''; s.locked = false; });
        bankOrder = shuffleArr(tiles.map(t => t.id));
        selectedTileId = selectedSlotId = null;
        stats = { ok: 0, wrong: 0, idk: 0, checked: false };
        draw();
        return;
      }
      if (act === 'idk') {
        const targets = selectedSlotId ? [slotById(selectedSlotId)] : slots.filter(s => !s.placedId && !s.locked);
        if (!targets.length) { toast('Nessuno slot vuoto da rivelare'); return; }
        targets.forEach(sl => {
          if (!sl || sl.locked) return;
          const exact = tiles.find(t => t.gIdx === sl.gIdx && t.isHead === sl.isHead && t.text === sl.text);
          if (exact) {
            slots.forEach(s => { if (s.placedId === exact.id && !s.locked) { s.placedId = null; s.state = ''; } });
            sl.placedId = exact.id;
            sl.state = 'idk';
            sl.locked = true;
          }
        });
        selectedSlotId = selectedTileId = null;
        draw();
        return;
      }
      if (act === 'check') {
        let ok = 0, wrong = 0, idk = 0;
        slots.forEach(sl => {
          if (sl.state === 'idk') { idk++; return; }
          if (!sl.placedId) { sl.state = 'wrong'; wrong++; return; }
          const t = tileById(sl.placedId);
          if (t.text === sl.text && t.gIdx === sl.gIdx && t.isHead === sl.isHead) {
            sl.state = 'ok'; sl.locked = true; ok++;
          } else if (t.gIdx === sl.gIdx && t.isHead === sl.isHead) {
            sl.state = 'mid'; wrong++;
          } else {
            sl.state = 'wrong'; wrong++;
          }
        });
        stats = { ok, wrong, idk, checked: true };
        draw();
        if (ok === slots.length) toast('Perfetto! Tutti i blocchi al posto giusto');
        return;
      }
      if (act === 'retry') {
        slots.forEach(sl => {
          if (sl.state !== 'ok') { sl.placedId = null; sl.state = ''; sl.locked = false; }
        });
        bankOrder = shuffleArr(bankOrder);
        stats.checked = false;
        draw();
      }
    };

    const onKey = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    const close = () => {
      root.removeEventListener('click', onClick);
      document.removeEventListener('keydown', onKey, true);
      root.innerHTML = '';
    };

    root.addEventListener('click', onClick);
    document.addEventListener('keydown', onKey, true);
    draw();
  },

  /* Inserisce il pulsante 🧩 Schemi in cima a ogni sezione */
  injectSectionBtn() {
    const m = location.hash.match(/^#\/sec\/([^/]+)/);
    if (!m) return;
    const sec = secById(m[1]);
    const bar = $('#view .sec-extra');
    if (!sec || !bar) return;
    let btn = $('[data-schemas-btn]', bar);
    const n = this.listOf(sec).length;
    if (!btn) {
      btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn sm';
      btn.dataset.schemasBtn = sec.id;
      btn.title = 'Crea o avvia schemi da riordinare da questa sezione';
      btn.addEventListener('click', () => this.openManager(sec));
      const lblBtn = $('[data-act="labels"]', bar);
      if (lblBtn) lblBtn.after(btn);
      else bar.append(btn);
    }
    btn.textContent = `🧩 Schemi${n ? ` (${n})` : ''}`;
  },

  /* Inserisce gli schemi salvati dentro 🎯 Allenamento (#/quiz), rispettando i filtri materia/ricerca */
  injectQuizHub() {
    if (!location.hash.startsWith('#/quiz')) return;
    const view = $('#view');
    if (!view) return;
    const nbFilter = (typeof quizHubState !== 'undefined' && quizHubState.nb) || '';
    const qRaw = (typeof quizHubState !== 'undefined' && quizHubState.q) || '';
    const all = liveSecs().flatMap(sec => {
      if (nbFilter && sec.notebookId !== nbFilter) return [];
      const nb = nbById(sec.notebookId);
      return this.listOf(sec)
        .filter(sc => matchTokens(`${sc.title} ${sec.title} ${nb?.name || ''} schemi riordina`, qRaw))
        .map(sc => ({ sec, sc, nb }));
    });
    let blk = $('#quizSchemasBlk', view);
    if (!all.length) {
      if (blk) blk.remove();
      return;
    }
    if (!blk) {
      blk = document.createElement('section');
      blk.id = 'quizSchemasBlk';
      blk.className = 'block';
      blk.style.marginTop = '18px';
      blk.addEventListener('click', e => {
        const b = e.target.closest('[data-qh-sch]');
        if (!b) return;
        const [secId, scId] = b.dataset.qhSch.split(':');
        const sec = secById(secId);
        const sc = this.listOf(sec).find(x => x.id === scId);
        if (sec && sc) this.play(sec, sc);
      });
      view.append(blk);
    }
    const html = `
      <h2 class="sub">🧩 Schemi da riordinare (${all.length})</h2>
      <ul class="list">${all.map(({ sec, sc, nb }) => `
        <li><button type="button" class="row" data-qh-sch="${sec.id}:${sc.id}">
          <span class="row-main">
            <span class="row-title">${esc(sc.title)}</span>
            <span class="row-sub">${esc([nb?.name, sec.title, `${sc.groups.length} gruppi`].filter(Boolean).join(' · '))}</span>
          </span>
          <span class="pill soft">▶ Avvia</span>
        </button></li>`).join('')}</ul>`;
    if (blk.dataset.h !== html) {
      blk.dataset.h = html;
      blk.innerHTML = html;
    }
  },

  init() {
    const view = $('#view');
    if (!view) return;
    let raf = 0;
    const run = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        this.injectSectionBtn();
        this.injectQuizHub();
      });
    };
    new MutationObserver(run).observe(view, { childList: true, subtree: false });
    view.addEventListener('input', e => { if (e.target.closest('#qhQ')) setTimeout(run, 180); });
    view.addEventListener('change', e => { if (e.target.closest('#qhNb')) setTimeout(run, 50); });
    window.addEventListener('hashchange', () => setTimeout(run, 30));
    setTimeout(run, 100);
  }
};

window.addEventListener('load', () => setTimeout(() => Schemas.init(), 150));
