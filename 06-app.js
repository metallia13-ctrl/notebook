'use strict';
(self.NB_FILE_VER = self.NB_FILE_VER || {})['06-app.js'] = '5.43';
/* StudyHub Notebook — 06-app.js
   L’app intorno: impostazioni, StudyHub, link, guida, aiuto e tutorial, pagina Altro, Affianca, blocco note, Riprendi, protezione dei dati, avvio.
   I moduli si caricano in ordine (vedi index.html) e condividono le stesse variabili globali. */

/* ---------------------------------------------------------------------
   Vista: impostazioni
   --------------------------------------------------------------------- */
function viewSettings() {
  const st = S();
  const keyField = (p, label) => `
    <div class="provider" id="box-${p}">
      <h3>${label}</h3>
      <div class="field"><label class="lbl" for="${p}Key">Chiave API</label>
        <div class="inline">
          <input class="input" type="password" id="${p}Key" value="${esc(st[p + 'Key'])}" autocomplete="off" spellcheck="false" placeholder="Incolla la chiave">
          <button class="btn sm" type="button" data-toggle="${p}Key">Mostra</button>
        </div></div>
      <label class="field"><span>Modello</span>
        <input class="input" id="${p}Model" value="${esc(st[p + 'Model'])}" list="${p}Models" spellcheck="false">
        <datalist id="${p}Models"></datalist></label>
      ${p === 'gemini' ? `<label class="field"><span>Modelli di riserva, separati da virgola</span>
        <input class="input" id="geminiBackup" value="${esc(st.geminiBackup ?? Settings.defaults.geminiBackup)}" list="geminiModels" spellcheck="false" placeholder="${Settings.defaults.geminiBackup}"></label>
      <p class="hint">Con la chiave gratuita ogni modello ha un numero di richieste al giorno. Quando il modello principale le finisce, l’app passa da sola a quello di riserva fino alle ${geminiResetLabel()}, quando ripartono.</p>
      <div id="gemPaused"></div>` : ''}
      <div class="inline">
        <button class="btn sm" data-list="${p}">Carica modelli</button>
        <button class="btn sm" data-test="${p}">Prova la connessione</button>
      </div>
      <p class="hint" id="${p}Msg" aria-live="polite"></p>
    </div>`;
  const curTab = sessionStorage.getItem('nb-set-tab') || 'look';
  const SET_TABS = [
    ['look', 'Aspetto e lettura'],
    ['menu', 'Menu laterale'],
    ['tabs', 'Schede sezioni'],
    ['ai', 'Intelligenza artificiale'],
    ['sync', 'Sincronizzazione'],
    ['study', 'Studio e flashcard'],
    ['care', 'Giornate difficili'],
    ['data', 'Backup e app']
  ];
  setView(`
    <header class="page-head"><h1>Impostazioni</h1></header>
    <nav class="set-tabs" role="tablist" aria-label="Categorie impostazioni">
      ${SET_TABS.map(([k, l]) => `<button type="button" class="set-tab${curTab === k ? ' on' : ''}" role="tab" aria-selected="${curTab === k}" data-stab="${k}">${l}</button>`).join('')}
    </nav>

    <div class="set-pane" data-spane="ai" ${curTab === 'ai' ? '' : 'hidden'}>
    <section class="block">
      <h2>Intelligenza artificiale</h2>
      <label class="field"><span>Servizio da usare</span>
        <select class="input" id="stProv">
          <option value="gemini" ${st.provider === 'gemini' ? 'selected' : ''}>Gemini</option>
          <option value="claude" ${st.provider === 'claude' ? 'selected' : ''}>Claude</option>
        </select></label>
      <p class="hint">L’abbonamento Google AI Pro vale nell’app Gemini, non nelle app esterne: qui serve una chiave API. La crei con lo stesso account Google su <a href="https://aistudio.google.com/" target="_blank" rel="noopener">Google AI Studio</a>. Per Claude la chiave si crea nella console di Anthropic.</p>
      ${keyField('gemini', 'Gemini')}
      ${keyField('claude', 'Claude')}
      <p class="hint">Le chiavi restano salvate solo su questo dispositivo: non sono nel codice su GitHub e non finiscono nel backup.</p>
    </section>
    ${settingsPromptsHtml()}
    </div>

    <div class="set-pane" data-spane="sync" ${curTab === 'sync' ? '' : 'hidden'}>
    <section class="block">
      <h2>Sincronizzazione con Google Drive</h2>
      <p class="hint">Serve lo script “sync-notebook.gs”: crealo su script.google.com, distribuiscilo come app web e incolla qui il suo indirizzo e la frase segreta che hai scritto nello script.</p>
      <label class="field"><span>Indirizzo dell’app web, finisce con /exec</span>
        <input class="input" id="syUrl" value="${esc(st.syncUrl)}" placeholder="https://script.google.com/macros/s/…/exec" spellcheck="false" autocomplete="off"></label>
      <div class="field"><label class="lbl" for="sySecret">Frase segreta</label>
        <div class="inline">
          <input class="input" type="password" id="sySecret" value="${esc(st.syncSecret)}" autocomplete="off" spellcheck="false">
          <button class="btn sm" type="button" data-toggle="sySecret">Mostra</button>
        </div></div>
      <div class="inline">
        <button class="btn" data-act="sync-now">Sincronizza ora</button>
        <button class="btn ghost" data-act="sync-test">Prova il collegamento</button>
      </div>
      <p class="hint" id="syStatus" aria-live="polite">${esc(syncStatusText())}</p>
      <p class="hint">La sincronizzazione parte da sola all’apertura, quando torni sull’app e qualche secondo dopo ogni modifica. I PDF si caricano su Drive a pezzi; per le lezioni audio su Drive serve lo script nella versione 3 (il file sync-notebook.gs aggiornato: le istruzioni sono in cima).</p>
    </section>

    </div>

    <div class="set-pane" data-spane="study" ${curTab === 'study' ? '' : 'hidden'}>
    <section class="block">
      <h2>Algoritmo di ripetizione dilazionata</h2>
      <p class="hint"><strong>FSRS</strong> (lo stesso algoritmo moderno di Anki) stima stabilità e difficoltà di ogni sezione e flashcard, riducendo i ripassi inutili del 20–30% a parità di ricordo ed evitando il blocco su intervalli troppo brevi.</p>
      <div class="grid2">
        <label class="field"><span>Algoritmo</span>
          <select class="input" id="stSrsAlgo">
            <option value="fsrs" ${(st.srsAlgo || 'fsrs') !== 'sm2' ? 'selected' : ''}>FSRS (consigliato)</option>
            <option value="sm2" ${st.srsAlgo === 'sm2' ? 'selected' : ''}>SM-2 classico</option>
          </select></label>
        <label class="field" id="stFsrsRetBox" ${(st.srsAlgo || 'fsrs') === 'sm2' ? 'hidden' : ''}><span>Ritenzione obiettivo FSRS</span>
          <select class="input" id="stFsrsRet">
            <option value="0.85" ${+st.fsrsRetention === 0.85 ? 'selected' : ''}>85% · più leggero, intervalli più lunghi</option>
            <option value="0.9" ${(+st.fsrsRetention || 0.9) === 0.9 ? 'selected' : ''}>90% · standard bilanciato</option>
            <option value="0.92" ${+st.fsrsRetention === 0.92 ? 'selected' : ''}>92% · esame vicino</option>
            <option value="0.95" ${+st.fsrsRetention === 0.95 ? 'selected' : ''}>95% · intensivo, più ripassi</option>
          </select></label>
      </div>
    </section>
    <section class="block">
      <h2>Flashcard</h2>
      <label class="field narrow"><span>Nuove flashcard al giorno per notebook</span>
        <input class="input" type="number" id="stNew" min="0" max="500" value="${st.newPerDay}" inputmode="numeric"></label>
      <label class="check"><input type="checkbox" id="stAskNote" ${st.askNote ? 'checked' : ''}>
        <span>Quando premi “Di nuovo”, chiedimi una nota sul perché</span></label>
      <h3 class="sub">Intervalli</h3>
      <p class="hint">Partono come in Anki: passi di 1 e 10 minuti, poi 1 giorno con “Bene”; 4 giorni con “Facile” su una carta nuova. Le modifiche valgono dalle prossime risposte.</p>
      <div class="grid2 anki-set">
        <label class="field"><span>Passi di apprendimento <span class="muted-inline">minuti, es. 1 10 (anche 1h, 1d)</span></span><input class="input" id="akLearn" value="${esc(fmtSteps(ANKI.learnSteps))}"></label>
        <label class="field"><span>Passi dopo un errore</span><input class="input" id="akRelearn" value="${esc(fmtSteps(ANKI.relearnSteps))}"></label>
        <label class="field"><span>Primo intervallo con “Bene” <span class="muted-inline">giorni</span></span><input class="input" type="number" min="1" max="30" id="akGrad" value="${ANKI.gradIvl}" inputmode="numeric"></label>
        <label class="field"><span>Primo intervallo con “Facile” <span class="muted-inline">giorni</span></span><input class="input" type="number" min="1" max="30" id="akEasy" value="${ANKI.easyIvl}" inputmode="numeric"></label>
        <label class="field"><span>Facilità iniziale <span class="muted-inline">%</span></span><input class="input" type="number" min="130" max="500" step="10" id="akEase" value="${Math.round(ANKI.startEase * 100)}" inputmode="numeric"></label>
        <label class="field"><span>Bonus “Facile” <span class="muted-inline">%</span></span><input class="input" type="number" min="100" max="300" step="5" id="akBonus" value="${Math.round(ANKI.easyBonus * 100)}" inputmode="numeric"></label>
        <label class="field"><span>Intervallo massimo <span class="muted-inline">giorni</span></span><input class="input" type="number" min="1" max="36500" id="akMax" value="${ANKI.maxIvl}" inputmode="numeric"></label>
      </div>
      <div class="actions"><button class="btn sm ghost" type="button" data-act="anki-reset">Ripristina i valori di Anki</button></div>
    </section>

    </div>

    <div class="set-pane" data-spane="data" ${curTab === 'data' ? '' : 'hidden'}>
    <section class="block">
      <h2>Immagini</h2>
      <p class="hint" id="imgInfo"></p>
      <button class="btn sm" data-act="img-clean" hidden>Elimina le immagini non usate</button>
    </section>

    </div>

    <div class="set-pane" data-spane="sync" ${curTab === 'sync' ? '' : 'hidden'}>
    <section class="block">
      <h2>StudyHub</h2>
      <p class="hint" id="bridgeInfo">${Bridge.pending() ? `${Bridge.pending()} ${Bridge.pending() === 1 ? 'aggiornamento attende' : 'aggiornamenti attendono'} che StudyHub li legga su questo dispositivo.` : 'Nessun aggiornamento in attesa per StudyHub.'}</p>
      <label class="field"><span>Indirizzo di StudyHub</span>
        <input class="input" type="url" id="stShUrl" value="${esc(st.studyhubUrl || '')}" placeholder="${SH_URL}" spellcheck="false" autocomplete="off"></label>
      <p class="hint">StudyHub si apre accanto al Notebook (sul telefono in basso) dal menu o da Altro. Gli argomenti studiati gli arrivano da soli se sta sullo stesso sito del Notebook, come metallia13-ctrl.github.io. Lascia vuoto per l’indirizzo di sempre.</p>
      <a class="btn sm" href="#/studyhub" data-sh-open>Apri StudyHub qui accanto</a>
    </section>

    </div>

    <div class="set-pane" data-spane="study" ${curTab === 'study' ? '' : 'hidden'}>
    <section class="block">
      <h2>Importazione</h2>
      <label class="field narrow"><span>Pagine per sezione, valore iniziale</span>
        <input class="input" type="number" id="stPer" min="1" max="30" value="${st.pagesPerSection}" inputmode="numeric"></label>
    </section>
    <section class="block">
      <h2>Promemoria delle flashcard</h2>
      <p class="hint">Quando una flashcard in apprendimento torna (dopo 1 o 10 minuti), in alto compare ⏰. Accanto: ↗ apre il ripasso completo, 🕒 rimanda il promemoria.</p>
      <label class="field narrow"><span>Toccando il promemoria si apre</span>
        <select class="input" id="stCremOpen">
          <option value="sheet" ${st.cremOpen !== 'full' ? 'selected' : ''}>La finestra rapida, sopra la pagina</option>
          <option value="full" ${st.cremOpen === 'full' ? 'selected' : ''}>Il ripasso completo (poi “Torna a dove eri”)</option>
        </select></label>
      <label class="field narrow"><span>“Domani mattina” vuol dire alle</span>
        <input class="input" type="time" id="stCremMorning" value="${esc(st.cremMorning || '08:30')}"></label>
    </section>

    </div>

    <div class="set-pane" data-spane="look" ${curTab === 'look' ? '' : 'hidden'}>
    <section class="block">
      <h2>Lettura e aspetto</h2>
      <div class="field"><span class="lbl">Filtro luce blu</span>
        <label class="check"><input type="checkbox" id="stBlue" ${st.blueOn ? 'checked' : ''}><span>Attivo, colori più caldi per la sera</span></label>
        <label class="check"><input type="checkbox" id="stBlueAuto" ${st.blueAuto ? 'checked' : ''}><span>Automatico dalle 21 alle 7</span></label>
        <label class="field narrow"><span>Intensità</span><input type="range" id="stBlueLevel" min="10" max="70" step="5" value="${+st.blueLevel || 35}"></label>
      </div>
      <div class="field"><span class="lbl">Selezione del testo</span>
        <label class="check"><input type="checkbox" id="stHideNativeSel" ${st.hideNativeSel !== false ? 'checked' : ''}><span>Nascondi il menu di Chrome (Copia, Ricerca web…) quando compare la barra dell’app</span></label>
        <p class="hint">Sperimentale, su telefono e tablet. Dopo che compare la barra, le maniglie per allungare la selezione spariscono: se ti serve una parte diversa, riseleziona.</p>
      </div>
      <div class="field"><span class="lbl">Voce per l’ascolto</span>
        <select class="input" id="stTtsEngine">
          <option value="system" ${st.ttsEngine !== 'gemini' ? 'selected' : ''}>Voce del telefono</option>
          <option value="gemini" ${st.ttsEngine === 'gemini' ? 'selected' : ''}>Voce di Google (Gemini), più naturale</option>
        </select>
        <div class="grid2 tts-opts">
          <label class="field" id="ttsGemBox" ${st.ttsEngine === 'gemini' ? '' : 'hidden'}><span>Voce di Google</span><select class="input" id="stTtsVoice">${GEMINI_VOICES.map(([v, l]) => `<option value="${v}" ${(st.ttsVoice || 'Kore') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
          <label class="field" id="ttsSysBox" ${st.ttsEngine === 'gemini' ? 'hidden' : ''}><span>Voce del telefono</span><select class="input" id="stTtsSys"><option value="">Automatica</option></select></label>
          <div class="field"><span class="lbl">&nbsp;</span><button class="btn" type="button" data-act="tts-test">Prova la voce</button></div>
        </div>
        <p class="hint">La voce di Google usa la tua chiave di Gemini (la stessa dell’AI) e internet; ogni paragrafo viene preparato mentre ascolti il precedente. Se la chiave manca o finisce la quota gratuita, l’app torna alla voce del telefono. Per migliorare la voce del telefono: Impostazioni di Android → Sintesi vocale → “Servizi Google” e scarica la voce italiana di qualità alta.</p>
      </div>
      <div class="grid2">
        <label class="field"><span>Stile</span>
          <select class="input" id="stLook">
            <option value="vetrino" ${st.look !== 'classic' ? 'selected' : ''}>Vetrino (nuovo): blu e verde acqua, carattere stretto</option>
            <option value="classic" ${st.look === 'classic' ? 'selected' : ''}>Classico: quaderno a puntini, azzurro</option>
          </select></label>
        <label class="field"><span>Tema</span>
          <select class="input" id="stTheme">
            <option value="dark" ${st.theme === 'dark' ? 'selected' : ''}>Scuro</option>
            <option value="sepia" ${st.theme === 'sepia' ? 'selected' : ''}>Carta, toni caldi</option>
            <option value="light" ${st.theme === 'light' ? 'selected' : ''}>Chiaro</option>
            <option value="auto" ${st.theme === 'auto' ? 'selected' : ''}>Come il dispositivo</option>
          </select></label>
        <label class="field"><span>Carattere degli appunti</span>
          <select class="input" id="stFont">
            <option value="literata" ${st.readFont === 'literata' ? 'selected' : ''}>Literata, con grazie</option>
            <option value="atkinson" ${st.readFont === 'atkinson' ? 'selected' : ''}>Atkinson Hyperlegible, alta leggibilità</option>
            <option value="system" ${st.readFont === 'system' ? 'selected' : ''}>Carattere del sistema</option>
          </select></label>
        <label class="field"><span>Dimensione</span>
          <select class="input" id="stSize">
            <option value="s" ${st.readSize === 's' ? 'selected' : ''}>Piccola</option>
            <option value="m" ${st.readSize === 'm' ? 'selected' : ''}>Media</option>
            <option value="l" ${st.readSize === 'l' ? 'selected' : ''}>Grande</option>
            <option value="xl" ${st.readSize === 'xl' ? 'selected' : ''}>Molto grande</option>
          </select></label>
        <label class="field"><span>Interlinea</span>
          <select class="input" id="stSpacing">
            <option value="normal" ${st.readSpacing === 'normal' ? 'selected' : ''}>Normale</option>
            <option value="wide" ${st.readSpacing === 'wide' ? 'selected' : ''}>Ampia</option>
          </select></label>
        <div class="field"><span class="lbl">Zoom di tutta l’app</span>
          <div class="ui-zoom-bar">
            <button class="btn sm ghost" type="button" data-ui-z="-" aria-label="Riduci zoom dell’app">A−</button>
            <input type="range" min="85" max="150" step="5" value="${Math.round((+st.uiScale || 1.12) * 100)}" data-ui-scale-range aria-label="Zoom di tutta l’app">
            <button class="btn sm ghost" type="button" data-ui-z="+" aria-label="Aumenta zoom dell’app">A+</button>
            <button class="btn sm ghost ui-zoom-val" type="button" data-ui-z="0" data-ui-scale-val title="Ripristina zoom predefinito (110%)">${Math.round((+st.uiScale || 1.12) * 100)}%</button>
          </div>
        </div>
      </div>
      <article class="notes read-sample"><p>Il <strong>ventricolo sinistro</strong> pompa il sangue nell’aorta. {{c|La gittata}} dipende da precarico, postcarico e contrattilità.</p></article>
      <p class="hint">Il tema “Carta” e l’interlinea ampia affaticano meno la vista nelle sessioni lunghe.</p>
    </section>

    </div>

    <div class="set-pane" data-spane="menu" ${curTab === 'menu' ? '' : 'hidden'}>
    <section class="block">
      <h2>Voci del menu laterale</h2>
      <p class="hint">Scegli quali sezioni mostrare nella barra laterale sul computer e sul tablet. Le sezioni nascoste restano sempre raggiungibili da <strong>Ctrl+K</strong> (Vai a…) o da <strong>Altro</strong>.</p>
      <div class="inline" style="margin-bottom:12px">
        <button class="btn sm" type="button" data-navvis="all">Mostra tutto</button>
        <button class="btn sm ghost" type="button" data-navvis="min">Solo essenziali</button>
      </div>
      <div id="navVisList">${NavVis.settingsHtml()}</div>
    </section>
    </div>

    <div class="set-pane" data-spane="tabs" ${curTab === 'tabs' ? '' : 'hidden'}>
    <section class="block">
      <h2>Schede delle sezioni</h2>
      <p class="hint">Scegli l’ordine delle schede in cima a ogni sezione e quali tenere sempre visibili. Quelle non spuntate vanno nel menu a scomparsa <strong>Altro ▾</strong>.</p>
      <div class="inline" style="margin-bottom:12px">
        <button class="btn sm" type="button" data-tabcfg="all">Tutte visibili</button>
        <button class="btn sm ghost" type="button" data-tabcfg="min">Solo essenziali</button>
        <button class="btn sm ghost" type="button" data-tabcfg="reset">Ripristina ordine</button>
      </div>
      <ul class="list tabcfg-list" id="tabCfgList">${TabCfg.settingsHtml()}</ul>
    </section>
    </div>

    <div class="set-pane" data-spane="care" ${curTab === 'care' ? '' : 'hidden'}>
    ${careSettingsHtml()}
    </div>

    <div class="set-pane" data-spane="data" ${curTab === 'data' ? '' : 'hidden'}>
    ${careDataHtml()}
    <section class="block">
      <h2>Backup</h2>
      <p class="hint">Un file unico con notebook, sezioni, flashcard, immagini, fogli del blocco note, PDF con annotazioni e segnalibri, glossario, note cliniche, prompt, statistiche e preferenze di lettura. Le chiavi dell’AI e la frase segreta di Drive restano fuori. Tienilo da parte prima di cambiare telefono.</p>
      <div class="inline">
        <button class="btn primary" data-act="export-full">Backup completo</button>
        <button class="btn" data-act="export-light">Backup senza PDF e audio</button>
        <label class="btn">Importa un backup<input type="file" id="bkFile" accept=".nbbackup,application/octet-stream,application/json,.json" hidden></label>
      </div>
      <p class="hint" id="bkSize"></p>
      <p class="hint" id="bkGuard"></p>
      <div class="actions"><button class="btn sm" type="button" data-act="persist">Proteggi l’archivio</button></div>
      <p class="hint" id="usage"></p>
    </section>
    ${NativeApp.on ? NativeApp.settingsHtml() : ''}

    <section class="block">
      <h2>App sul telefono</h2>
      <p class="hint" id="installInfo">${installInfoText()}</p>
      <button class="btn primary" data-act="install" ${installPrompt ? '' : 'hidden'}>Installa l’app</button>
    </section>

    <ul class="list quick-links" style="margin-top:20px">
      <li><a class="row" href="#/guide"><span class="row-main"><span class="row-title">Guida all’uso</span><span class="row-sub">Come funziona ogni parte dell’app</span></span><span class="ext" aria-hidden="true">›</span></a></li>
      <li><a class="row" href="#/links"><span class="row-main"><span class="row-title">Link utili</span><span class="row-sub">StudyHub, Gemini, PubMed, Manuale MSD e i tuoi</span></span><span class="ext" aria-hidden="true">›</span></a></li>
    </ul>
    </div>

    <p class="version">StudyHub Notebook ${APP_VERSION}</p>
  `);

  on('[data-stab]', 'click', e => {
    const k = e.currentTarget.dataset.stab;
    sessionStorage.setItem('nb-set-tab', k);
    $$('[data-stab]').forEach(b => { const on = b.dataset.stab === k; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); });
    $$('[data-spane]').forEach(p => { p.hidden = p.dataset.spane !== k; });
  });
  $('#navVisList')?.addEventListener('change', e => {
    const c = e.target.closest('[data-nv-key]');
    if (!c) return;
    NavVis.setHidden(c.dataset.nvKey, !c.checked);
  });
  on('[data-navvis]', 'click', e => {
    const mode = e.currentTarget.dataset.navvis;
    NavVis.preset(mode);
    const box = $('#navVisList');
    if (box) box.innerHTML = NavVis.settingsHtml();
  });
  const redrawTabCfg = () => { const ul = $('#tabCfgList'); if (ul) ul.innerHTML = TabCfg.settingsHtml(); };
  $('#tabCfgList')?.addEventListener('change', e => {
    const c = e.target.closest('[data-tc-vis]');
    if (c) TabCfg.setMore(c.dataset.tcVis, !c.checked);
  });
  $('#tabCfgList')?.addEventListener('click', e => {
    const b = e.target.closest('[data-tc-mv]');
    if (!b) return;
    TabCfg.move(b.dataset.tcKey, +b.dataset.tcMv);
    redrawTabCfg();
  });
  on('[data-tabcfg]', 'click', e => {
    TabCfg.preset(e.currentTarget.dataset.tabcfg);
    redrawTabCfg();
  });

  bindSettingsPrompts($('#view'));
  bindCareSettings($('#view'));
  $('#stCremOpen')?.addEventListener('change', e => { S().cremOpen = e.target.value; Settings.save(); });
  $('#stSrsAlgo')?.addEventListener('change', e => {
    st.srsAlgo = e.target.value === 'sm2' ? 'sm2' : 'fsrs';
    Settings.save();
    const box = $('#stFsrsRetBox');
    if (box) box.hidden = st.srsAlgo === 'sm2';
    toast(st.srsAlgo === 'fsrs' ? 'FSRS attivo per sezioni e flashcard' : 'Algoritmo SM-2 classico attivo');
  });
  $('#stFsrsRet')?.addEventListener('change', e => {
    st.fsrsRetention = Math.min(0.95, Math.max(0.85, +e.target.value || 0.9));
    Settings.save();
    toast(`Ritenzione obiettivo FSRS: ${Math.round(st.fsrsRetention * 100)}%`);
  });
  $('#stCremMorning')?.addEventListener('change', e => { if (/^\d{2}:\d{2}$/.test(e.target.value)) { S().cremMorning = e.target.value; Settings.save(); } });
  const blueSave = () => { st.blueOn = $('#stBlue').checked; st.blueAuto = $('#stBlueAuto').checked; st.blueLevel = +$('#stBlueLevel').value; Settings.save(); applyBlueLight(); NavTheme.paint(); };
  ['#stBlue', '#stBlueAuto'].forEach(id => $(id).addEventListener('change', blueSave));
  $('#stHideNativeSel')?.addEventListener('change', e => { st.hideNativeSel = e.target.checked; Settings.save(); });
  $('#stBlueLevel').addEventListener('input', blueSave);
  const fillSys = () => {
    const sel = $('#stTtsSys');
    if (!sel || !canSpeak) return;
    const vs = speechSynthesis.getVoices().filter(v => /^it/i.test(v.lang));
    sel.innerHTML = `<option value="">Automatica</option>${vs.map(v => `<option value="${esc(v.name)}" ${st.ttsSystemVoice === v.name ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}`;
  };
  fillSys();
  if (canSpeak) speechSynthesis.addEventListener?.('voiceschanged', fillSys, { once: true });
  $('#stTtsEngine').addEventListener('change', e => {
    if (e.target.value === 'gemini' && !st.geminiKey.trim()) { toast('Per la voce di Google serve la chiave di Gemini, qui sopra', 'err'); e.target.value = 'system'; return; }
    st.ttsEngine = e.target.value; Settings.save();
    $('#ttsGemBox').hidden = st.ttsEngine !== 'gemini';
    $('#ttsSysBox').hidden = st.ttsEngine === 'gemini';
  });
  $('#stTtsVoice').addEventListener('change', e => { st.ttsVoice = e.target.value; Settings.save(); });
  $('#stTtsSys')?.addEventListener('change', e => { st.ttsSystemVoice = e.target.value; Settings.save(); });
  on('[data-act="tts-test"]', 'click', async e => {
    const b = e.currentTarget;
    b.disabled = true;
    b.textContent = 'Preparo…';
    try {
      if (Voice.useGemini()) await Voice.play('Ciao! Questa è la voce che leggerà i tuoi appunti. La gittata cardiaca è il prodotto della frequenza per il volume sistolico.', +(st.ttsRate || 1));
      else speak('Ciao! Questa è la voce che leggerà i tuoi appunti. La gittata cardiaca è il prodotto della frequenza per il volume sistolico.');
    } catch (err) { toast(err.message, 'err'); }
    b.disabled = false;
    b.textContent = 'Prova la voce';
  });
  $('#stProv').addEventListener('change', e => { st.provider = e.target.value; Settings.save(); toast(`Uso ${AI.name()}`); });
  $('#syUrl').addEventListener('change', e => {
    st.syncUrl = e.target.value.trim();
    Settings.save();
    setSyncStatus();
    if (Sync.configured()) Sync.run();
  });
  $('#sySecret').addEventListener('change', e => {
    st.syncSecret = e.target.value.trim();
    Settings.save();
    setSyncStatus();
    if (Sync.configured()) Sync.run();
  });
  on('[data-act="sync-now"]', 'click', () => Sync.run());
  on('[data-act="sync-test"]', 'click', async e => {
    const btn = e.currentTarget;
    btn.disabled = true;
    await testSyncConnection();
    btn.disabled = false;
  });
  $('#stAskNote').addEventListener('change', e => { st.askNote = e.target.checked; Settings.save(); });
  const imgInfo = () => {
    const used = referencedImages();
    const unused = state.images.filter(i => !used.has(i.id));
    // v4.03: le mappe HTML stanno nello stesso archivio, ma non sono immagini
    const pics = state.images.filter(i => i.mime !== 'text/html');
    const size = pics.reduce((a, i) => a + (i.size || 0), 0);
    $('#imgInfo').textContent = pics.length || unused.length
      ? `${pics.length} ${pics.length === 1 ? 'immagine' : 'immagini'}, ${fmtMB(size)}.${unused.length ? ` ${unused.length} non ${unused.length === 1 ? 'è usata' : 'sono usate'} in nessuna sezione o flashcard.` : ''}`
      : 'Nessuna immagine salvata.';
    $('[data-act="img-clean"]').hidden = !unused.length;
    return unused;
  };
  imgInfo();
  on('[data-act="img-clean"]', 'click', async () => {
    const unused = imgInfo();
    const ok = await modal({ title: 'Eliminare le immagini non usate?', text: `${unused.length} ${unused.length === 1 ? 'immagine' : 'immagini'} non ${unused.length === 1 ? 'compare' : 'compaiono'} in nessuna sezione o flashcard.`, confirm: 'Elimina', danger: true });
    if (!ok) return;
    const n = await removeOrphanImages(unused.map(i => i.id));
    toast(`${n} ${n === 1 ? 'immagine eliminata' : 'immagini eliminate'}`);
    imgInfo();
  });
  on('[data-act="install"]', 'click', async e => {
    const btn = e.currentTarget;
    if (!installPrompt) return;
    installPrompt.prompt();
    const choice = await installPrompt.userChoice.catch(() => null);
    installPrompt = null;
    btn.hidden = true;
    if (choice && choice.outcome === 'accepted') toast('App installata');
  });
  const saveAnki = () => {
    const ls = parseSteps($('#akLearn').value), rs = parseSteps($('#akRelearn').value);
    if (!ls.length || ls.some(x => !(x > 0))) { toast('Passi di apprendimento non validi: scrivi i minuti separati da spazi, es. 1 10', 'err'); return; }
    if (!rs.length || rs.some(x => !(x > 0))) { toast('Passi dopo un errore non validi: es. 10', 'err'); return; }
    st.anki = {
      learnSteps: ls, relearnSteps: rs,
      gradIvl: Math.min(30, Math.max(1, +$('#akGrad').value || 1)),
      easyIvl: Math.min(30, Math.max(1, +$('#akEasy').value || 1)),
      startEase: Math.min(5, Math.max(1.3, (+$('#akEase').value || 250) / 100)),
      easyBonus: Math.min(3, Math.max(1, (+$('#akBonus').value || 130) / 100)),
      maxIvl: Math.min(36500, Math.max(1, +$('#akMax').value || 36500))
    };
    if (st.anki.easyIvl < st.anki.gradIvl) { st.anki.easyIvl = st.anki.gradIvl; $('#akEasy').value = st.anki.easyIvl; toast('“Facile” non può essere più corto di “Bene”: l’ho messo uguale'); }
    Settings.save();
    applyAnkiSettings();
    toast('Intervalli salvati: valgono dalle prossime risposte');
  };
  ['#akLearn', '#akRelearn', '#akGrad', '#akEasy', '#akEase', '#akBonus', '#akMax'].forEach(sel => $(sel)?.addEventListener('change', saveAnki));
  on('[data-act="anki-reset"]', 'click', () => { delete st.anki; Settings.save(); applyAnkiSettings(); toast('Valori di Anki ripristinati'); route(); });
  $('#stNew').addEventListener('change', e => {
    const v = Math.min(500, Math.max(0, parseInt(e.target.value, 10) || 0));
    e.target.value = v;
    st.newPerDay = v;
    Settings.save();
    updateBadge();
  });
  const drawPaused = () => {
    const box = $('#gemPaused');
    if (!box) return;
    const list = GemQuota.paused();
    box.innerHTML = list.length ? `<p class="hint">In pausa fino alle ${geminiResetLabel()}: ${list.map(x => `“${esc(x.model)}”${x.why === 'zero' ? ' (senza richieste gratuite)' : ''}`).join(', ')}. <button class="btn sm ghost" type="button" data-gem-retry>Riprova adesso</button></p>` : '';
    const b = $('[data-gem-retry]', box);
    if (b) b.onclick = () => { GemQuota.clear(); drawPaused(); toast('Riprovo i modelli Gemini alla prossima richiesta'); };
  };
  drawPaused();
  $('#geminiBackup').addEventListener('change', e => {
    st.geminiBackup = e.target.value.split(/[,\s]+/).map(x => x.trim().replace(/^models\//, '')).filter(Boolean).join(', ');
    e.target.value = st.geminiBackup;
    Settings.save();
    toast(st.geminiBackup ? 'Modelli di riserva salvati' : 'Nessun modello di riserva');
  });
  ['gemini', 'claude'].forEach(p => {
    $(`#${p}Key`).addEventListener('change', e => { st[p + 'Key'] = e.target.value.trim(); Settings.save(); GemQuota.clear(); toast('Chiave salvata'); });
    $(`#${p}Model`).addEventListener('change', e => {
      st[p + 'Model'] = e.target.value.trim().replace(/^models\//, '') || Settings.defaults[p + 'Model'];
      e.target.value = st[p + 'Model'];
      Settings.save();
      toast('Modello salvato');
    });
  });
  on('[data-toggle]', 'click', e => {
    const inp = $('#' + e.currentTarget.dataset.toggle);
    const show = inp.type === 'password';
    inp.type = show ? 'text' : 'password';
    e.currentTarget.textContent = show ? 'Nascondi' : 'Mostra';
  });
  on('[data-list]', 'click', async e => {
    const p = e.currentTarget.dataset.list;
    const msg = $(`#${p}Msg`);
    if (!AI.ready(p)) { msg.textContent = 'Inserisci prima la chiave.'; return; }
    msg.textContent = 'Carico i modelli…';
    try {
      const models = await listModels(p);
      $(`#${p}Models`).innerHTML = models.map(m => `<option value="${esc(m.id)}">${esc(m.label)}</option>`).join('');
      msg.textContent = `${models.length} modelli disponibili: tocca il campo Modello per sceglierne uno.`;
    } catch (err) {
      msg.textContent = err.message;
    }
  });
  on('[data-test]', 'click', async e => {
    const p = e.currentTarget.dataset.test;
    const msg = $(`#${p}Msg`);
    if (!AI.ready(p)) { msg.textContent = 'Inserisci prima la chiave.'; return; }
    msg.textContent = 'Provo…';
    try {
      if (p === 'gemini') {
        // prova proprio il modello scelto, senza passare a quello di riserva
        await AI.withRetry(() => callGemini({ text: 'Rispondi solo con la parola: ok', maxTokens: 2000 }), { onWait: ms => { msg.textContent = `Limite al minuto: riprovo tra ${Math.round(ms / 1000)} secondi…`; } });
      } else await AI.generate({ provider: p, text: 'Rispondi solo con la parola: ok', maxTokens: 2000 });
      msg.textContent = `Connessione riuscita con ${S()[p + 'Model']}.`;
    } catch (err) {
      if (p === 'gemini' && (err.quota === 'day' || err.quota === 'zero')) { GemQuota.markOut(GemQuota.main(), err.quota); drawPaused(); }
      msg.textContent = err.message;
    }
  });
  $('#stShUrl').addEventListener('change', e => {
    const v = e.target.value.trim();
    if (v && !/^https?:\/\/\S+$/i.test(v)) { toast('Scrivi l’indirizzo completo, che inizia con https://', 'err'); return; }
    st.studyhubUrl = v;
    Settings.save();
    ShDock.reset();
    toast(v ? 'Indirizzo di StudyHub salvato' : 'Uso l’indirizzo di sempre di StudyHub');
  });
  $('#stPer').addEventListener('change', e => {
    const v = Math.min(30, Math.max(1, parseInt(e.target.value, 10) || 5));
    e.target.value = v;
    st.pagesPerSection = v;
    Settings.save();
  });
  $('#stTheme').addEventListener('change', e => { st.theme = e.target.value; Settings.save(); applyTheme(); NavTheme.paint(); });
  $('#stLook').addEventListener('change', e => { st.look = e.target.value; Settings.save(); applyTheme(); });
  [['#stFont', 'readFont'], ['#stSize', 'readSize'], ['#stSpacing', 'readSpacing']].forEach(([sel, key]) => {
    $(sel).addEventListener('change', e => { st[key] = e.target.value; Settings.save(); applyTheme(); });
  });
  $('[data-ui-scale-range]')?.addEventListener('input', e => setUiScale((+e.target.value || 110) / 100));
  $$('[data-ui-z]').forEach(b => b.addEventListener('click', () => {
    const cur = +S().uiScale || 1.12;
    setUiScale(b.dataset.uiZ === '+' ? cur + 0.05 : b.dataset.uiZ === '-' ? cur - 0.05 : 1.1);
  }));
  const sample = $('.read-sample p');
  if (sample) sample.innerHTML = renderMarks(sample.innerHTML);

  const pdfBytes = state.pdfs.filter(p => localPdfIds.has(p.id)).reduce((a, p) => a + (p.size || 0), 0);
  const imgBytes = state.images.reduce((a, i) => a + (i.size || (i.blob && i.blob.size) || 0), 0);
  // v5.13: le registrazioni delle lezioni vanno nel backup completo
  const audBytes = [...state.sections, ...state.notebooks].flatMap(o => (Array.isArray(o.audios) ? o.audios : [])).reduce((a, x) => a + (+x.size || 0), 0);
  $('#bkSize').textContent = `Backup completo (con PDF e registrazioni delle lezioni): circa ${fmtSize(pdfBytes + imgBytes + audBytes + 200000)}. Senza i file PDF e audio: circa ${fmtSize(imgBytes + 200000)}.`;
  const runExport = async (withPdf, btn) => {
    const label = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'Preparo il file…';
    try {
      const { blob, name } = await buildBackup(withPdf);
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      toast(`Backup pronto (${fmtSize(blob.size)})`);
      DataGuard.markBackup();
    } catch (err) {
      toast(err.message || 'Backup non riuscito', 'err');
    } finally {
      btn.disabled = false;
      btn.textContent = label;
    }
  };
  on('[data-act="export-full"]', 'click', e => runExport(true, e.currentTarget));
  on('[data-act="persist"]', 'click', async () => { await askPersist(); route(); });
  DataGuard.status().then(st2 => {
    const el = $('#bkGuard');
    const pb = $('[data-act="persist"]');
    if (pb && st2.persisted === true) pb.hidden = true;
    if (!el) return;
    const lb = DataGuard.lastBackup();
    el.textContent = [NATIVE ? 'Archivio dentro l’app: Android non lo cancella per fare spazio.' : st2.persisted === true ? 'Archivio protetto: il browser non lo cancella per fare spazio.' : st2.persisted === false ? 'Archivio non ancora protetto dal browser: tieni un backup o Drive attivo.' : '',
      st2.usage ? `Spazio usato: ${fmtSize(st2.usage)}${st2.quota ? ` su ${fmtSize(st2.quota)} disponibili` : ''}.` : '',
      lb ? `Ultimo backup scaricato: ${new Date(lb).toLocaleDateString('it-IT')}.` : 'Nessun backup scaricato da questo dispositivo.'].filter(Boolean).join(' ');
  });
  on('[data-act="export-light"]', 'click', e => runExport(false, e.currentTarget));
  if (NativeApp.on) NativeApp.bindSettings();
  $('#bkFile').addEventListener('change', async e => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const bk = await readBackup(file);
      const d = bk.data;
      const nPdf = (d.pdfs || []).length;
      const nPdfFiles = bk.files.filter(f => f.kind === 'pdf').length;
      const ok = await modal({
        title: 'Importare il backup?',
        text: `${d.notebooks.length} notebook, ${d.sections.length} sezioni, ${(d.cards || []).length} flashcard${nPdf ? `, ${nPdf} PDF${nPdfFiles < nPdf ? ` (${nPdfFiles} con il file)` : ''}` : ''}. Gli elementi con lo stesso identificativo vengono sostituiti, gli altri restano.`,
        confirm: 'Importa'
      });
      if (!ok) return;
      toast('Importo il backup…');
      await restoreBackup(bk);
      toast('Backup importato');
      route();
    } catch (err) {
      toast(err.message && !err.message.startsWith('Unexpected') ? err.message : 'File non valido', 'err');
    }
  });
  if (navigator.storage?.estimate) {
    navigator.storage.estimate().then(({ usage }) => {
      const el = $('#usage');
      if (el && usage != null) el.textContent = `Spazio usato da questo sito: ${(usage / 1048576).toFixed(1).replace('.', ',')} MB.`;
    }).catch(() => {});
  }
}

/* ---------------------------------------------------------------------
   Collegamento con StudyHub (stesso dominio: localStorage condiviso)
   Il Notebook scrive gli eventi in "shb-notebook-out"; StudyHub li legge,
   li applica e scrive gli id elaborati in "shb-studyhub-ack".
   --------------------------------------------------------------------- */
const Bridge = {
  OUT: 'shb-notebook-out',
  ACK: 'shb-studyhub-ack',
  read(key) { try { const v = JSON.parse(localStorage.getItem(key) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } },
  send(ev) {
    const out = this.read(this.OUT);
    out.push({ id: uid(), at: new Date().toISOString(), source: 'notebook', version: 1, ...ev });
    try { localStorage.setItem(this.OUT, JSON.stringify(out)); }
    catch { toast('Impossibile salvare l’evento per StudyHub', 'err'); }
    ShDock.refresh();
  },
  pending() { return this.read(this.OUT).length; },
  async prune() {
    const acks = new Set(this.read(this.ACK));
    if (!acks.size) return;
    const out = this.read(this.OUT);
    const done = out.filter(e => acks.has(e.id));
    if (!done.length) return;
    localStorage.setItem(this.OUT, JSON.stringify(out.filter(e => !acks.has(e.id))));
    ShDock.refresh();
    const changed = [];
    for (const ev of done) {
      if (ev.type !== 'topic-studied') continue;
      const sec = secById(ev.sectionId);
      if (sec && sec.studyhub && sec.studyhub.status !== 'received') {
        sec.studyhub = { ...sec.studyhub, status: 'received', receivedOn: todayStr() };
        await saveSection(sec);
        changed.push(sec.id);
      }
    }
    // la sezione aperta mostra subito che StudyHub l’ha ricevuta
    const h = location.hash;
    if (changed.some(id => h.startsWith(`#/sec/${id}`)) && !/\/edit/.test(h) && !$('#modalRoot').children.length) {
      const typing = isTyping();
      if (!typing) { const y = window.scrollY; route(); window.scrollTo(0, y); }
    }
  }
};

function deepLink(sec, mode = defaultMode(sec)) {
  return `${location.origin}${location.pathname}#/sec/${sec.id}/${mode}`;
}
// Ritorna false se scegli Annulla nella finestra di StudyHub
async function markStudiedInStudyHub(sec, { relink = false } = {}) {
  const nb = nbById(sec.notebookId);
  const place = await shPlaceSheet(sec, { relink });
  if (place === false) return false;
  // per spostarla: StudyHub prima la scollega (e toglie l’argomento se l’aveva creato il Notebook), poi la rimette dove hai scelto
  if (relink) Bridge.send({ type: 'topic-unlinked', sectionId: sec.id, notebookId: sec.notebookId, subject: nb?.name || '', topic: sec.title });
  Bridge.send({
    type: 'topic-studied',
    sectionId: sec.id,
    notebookId: sec.notebookId,
    subject: nb ? nb.name : '',
    macro: groupOf(sec)?.name || '',
    topic: sec.title,
    studiedOn: todayStr(),
    url: deepLink(sec),
    ...(place || {})
  });
  sec.studyhub = { status: 'pending', since: todayStr() };
  delete sec.readOnly;
  if (!relink) StudyLog.add(sec, { kind: 'plan', mode: 'studyhub' });
  await saveSection(sec);
  if (relink) { toast(`Spostata in StudyHub: ${place.shSubject}`, '', ShDock.isOpen() ? undefined : { label: 'Apri StudyHub', fn: () => ShDock.open() }); return true; }
  if (ShDock.isOpen()) toast('Segnata come studiata: StudyHub pianificherà i ripassi');
  else toast('Segnata come studiata: StudyHub pianificherà i ripassi', '', { label: 'Apri StudyHub', fn: () => ShDock.open() });
  return true;
}
async function unlinkFromStudyHub(sec) {
  Bridge.send({ type: 'topic-unlinked', sectionId: sec.id, notebookId: sec.notebookId, subject: nbById(sec.notebookId)?.name || '', topic: sec.title });
  delete sec.studyhub;
  sec.srs = { ...(sec.srs || newSrs()), due: addDays(todayStr(), 1), interval: Math.max(1, sec.srs?.interval || 1) };
  await saveSection(sec);
  toast('I ripassi tornano nel Notebook');
}
function studyhubStatusText(sec) {
  if (!sec.studyhub) return '';
  const hit = sec.studyhub.status === 'received' ? shTopicOf(sec) : null;
  if (hit) {
    const t = hit.t;
    const when = t.learn && typeof t.learn.due === 'number' ? 'in apprendimento, ripetizioni nel corso della giornata'
      : t.next ? `prossimo ripasso ${fmtDue(t.next)}` : 'ripassi pianificati';
    return `In StudyHub, ${hit.name}: ${when}.`;
  }
  return sec.studyhub.status === 'received'
    ? 'StudyHub ha ricevuto l’argomento e ne pianifica i ripassi.'
    : 'In attesa che StudyHub la riceva: aprilo su questo dispositivo, anche qui accanto.';
}

/* ---------------------------------------------------------------------
   Link utili (modificabili, sincronizzati)
   --------------------------------------------------------------------- */
const DEFAULT_LINKS = [
  ['def-studyhub', 'Le tue app', 'StudyHub', 'https://metallia13-ctrl.github.io/Study-hub/', 'Il tuo planner di studio'],
  ['def-gemini', 'Le tue app', 'Gemini', 'https://gemini.google.com/', ''],
  ['def-notebooklm', 'Le tue app', 'NotebookLM', 'https://notebooklm.google.com/', 'Per riassumere e formattare le fonti'],
  ['def-drive', 'Le tue app', 'Google Drive', 'https://drive.google.com/', 'Qui c’è la cartella della sincronizzazione'],
  ['def-pubmed', 'Medicina', 'PubMed', 'https://pubmed.ncbi.nlm.nih.gov/', 'Articoli scientifici'],
  ['def-msd', 'Medicina', 'Manuale MSD, versione per professionisti', 'https://www.msdmanuals.com/it-it/professionale', 'Clinica in italiano'],
  ['def-medscape', 'Medicina', 'Medscape Reference', 'https://reference.medscape.com/', 'Malattie e farmaci, in inglese'],
  ['def-radiopaedia', 'Medicina', 'Radiopaedia', 'https://radiopaedia.org/', 'Casi e immagini radiologiche'],
  ['def-teachme', 'Medicina', 'TeachMeAnatomy', 'https://teachmeanatomy.info/', 'Anatomia illustrata'],
  ['def-aifa', 'Medicina', 'Banca dati farmaci AIFA', 'https://medicinali.aifa.gov.it/', 'Schede tecniche e foglietti illustrativi'],
  ['def-aistudio', 'Impostazioni dell’app', 'Google AI Studio', 'https://aistudio.google.com/', 'Dove si crea la chiave API di Gemini'],
  ['def-appsscript', 'Impostazioni dell’app', 'Google Apps Script', 'https://script.google.com/', 'Lo script della sincronizzazione']
];
async function ensureDefaultLinks() {
  if (localStorage.getItem('nb-links-seeded')) return;
  const tombs = new Set((await DB.all('deleted')).map(t => t.id));
  const recs = DEFAULT_LINKS
    .filter(([id]) => !state.links.some(l => l.id === id) && !tombs.has(`links:${id}`))
    .map(([id, group, title, url, note], i) => ({ id, notebookId: '_links', group, title, url, note, order: i, created: 1, updated: 1 }));
  if (recs.length) { await DB.bulkPut('links', recs); state.links.push(...recs); }
  localStorage.setItem('nb-links-seeded', '1');
}
async function saveLink(l) {
  l.updated = Date.now();
  await DB.put('links', l);
  const i = state.links.findIndex(x => x.id === l.id);
  if (i < 0) state.links.push(l); else state.links[i] = l;
  scheduleSync();
}
const linkHost = url => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return url; } };

function viewLinks() {
  const groups = [];
  [...linksOnly()].sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.created - b.created).forEach(l => {
    let g = groups.find(x => x.name === (l.group || 'Altri'));
    if (!g) { g = { name: l.group || 'Altri', items: [] }; groups.push(g); }
    g.items.push(l);
  });
  setView(`
    <header class="page-head">
      <div><h1>Link utili</h1><p class="lede">${linksEditing ? 'Tocca un’icona per modificarla o eliminarla.' : 'Tocca un’icona per aprire il sito in una nuova scheda.'}</p></div>
      <div class="actions">
        <button class="btn ${linksEditing ? 'primary' : ''}" data-act="edit-links">${linksEditing ? 'Fatto' : 'Modifica'}</button>
        <button class="btn" data-act="add-link">Aggiungi</button>
      </div>
    </header>
    <div class="${linksEditing ? 'links-editing' : ''}" id="linkTiles">
      ${groups.length ? groups.map(g => `<h2 class="sub">${esc(g.name)}</h2><div class="tile-grid icons">${g.items.map(linkTile).join('')}</div>`).join('') : '<div class="empty"><p>Nessun link salvato.</p></div>'}
    </div>
  `);
  $$('.tile-fav').forEach(img => {
    const ok = () => img.classList.add('ok');
    const fail = () => img.remove();
    img.addEventListener('load', () => (img.naturalWidth > 1 ? ok() : fail()));
    img.addEventListener('error', fail);
    if (img.complete) (img.naturalWidth > 1 ? ok() : fail());
  });
  on('[data-act="edit-links"]', 'click', () => { linksEditing = !linksEditing; route(); });
  on('[data-act="add-link"]', 'click', async () => { if (await linkSheet()) route(); });
  $('#linkTiles').addEventListener('click', async e => {
    const t = e.target.closest('.tile[data-id]');
    if (!t || !linksEditing) return;
    e.preventDefault();
    if (await linkSheet(state.links.find(l => l.id === t.dataset.id))) route();
  });
}

function linkSheet(link = null) {
  return new Promise(resolve => {
    const root = $('#modalRoot');
    const groups = [...new Set(linksOnly().map(l => l.group).filter(Boolean))];
    root.innerHTML = `
      <div class="overlay">
        <div class="modal sheet" role="dialog" aria-modal="true" aria-labelledby="lkTitle">
          <h2 id="lkTitle">${link ? 'Modifica il link' : 'Nuovo link'}</h2>
          <label class="field"><span>Nome</span><input class="input" id="lkName" value="${esc(link?.title || '')}" placeholder="Es. Atlante di istologia"></label>
          <label class="field"><span>Indirizzo</span><input class="input" id="lkUrl" type="url" inputmode="url" value="${esc(link?.url || '')}" placeholder="https://…" spellcheck="false"></label>
          <label class="field"><span>Gruppo</span><input class="input" id="lkGroup" list="lkGroups" value="${esc(link?.group || groups[0] || '')}" placeholder="Es. Anatomia">
            <datalist id="lkGroups">${groups.map(g => `<option value="${esc(g)}">`).join('')}</datalist></label>
          <label class="field"><span>Nota, facoltativa</span><input class="input" id="lkNote" value="${esc(link?.note || '')}"></label>
          <div class="modal-actions">
            ${link ? '<button class="btn ghost danger" data-lk="del" type="button">Elimina</button>' : ''}
            <button class="btn ghost" data-lk="no" type="button">Annulla</button>
            <button class="btn primary" data-lk="ok" type="button">Salva</button>
          </div>
        </div>
      </div>`;
    const close = v => { root.innerHTML = ''; document.removeEventListener('keydown', onKey, true); resolve(v); };
    const onKey = e => { if (e.key === 'Escape') { e.stopPropagation(); close(false); } };
    document.addEventListener('keydown', onKey, true);
    $('[data-lk="no"]', root).onclick = () => close(false);
    const del = $('[data-lk="del"]', root);
    if (del) del.onclick = async () => { await removeRecords([{ store: 'links', rec: link }]); toast('Link eliminato'); close(true); };
    $('[data-lk="ok"]', root).onclick = async () => {
      const title = $('#lkName', root).value.trim();
      let url = $('#lkUrl', root).value.trim();
      if (!title) { toast('Scrivi un nome'); $('#lkName', root).focus(); return; }
      if (url && !/^https?:\/\//i.test(url)) url = 'https://' + url;
      try { new URL(url); } catch { toast('Indirizzo non valido'); $('#lkUrl', root).focus(); return; }
      const now = Date.now();
      const rec = link || { id: uid(), notebookId: '_links', order: linksOnly().length, created: now };
      Object.assign(rec, { title, url, group: $('#lkGroup', root).value.trim() || 'Altri', note: $('#lkNote', root).value.trim() });
      await saveLink(rec);
      toast('Link salvato');
      close(true);
    };
    setTimeout(() => $('#lkName', root).focus(), 40);
  });
}

/* ---------------------------------------------------------------------
   Guida all’uso
   --------------------------------------------------------------------- */
function viewGuide() {
  const sec = (title, body, open = false) => `<details class="guide" ${open ? 'open' : ''}><summary>${title}</summary><div class="notes guide-body">${body}</div></details>`;
  setView(`
    <header class="page-head"><div><h1>Guida all’uso</h1>
      <p class="lede">Tocca un argomento per aprirlo. In ogni pagina il tasto ? accanto ai titoli spiega a cosa serve.</p></div>
      <button class="btn" type="button" data-act="tutorial">Rivedi il tutorial</button></header>
    ${sec('Primi passi', `
      <ol>
        <li>Crea un <strong>notebook</strong> per ogni materia (Notebook → Nuovo notebook).</li>
        <li>In <strong>Importa</strong> incolla del testo, carica un PDF o una mappa XMind: l’app crea le sezioni.</li>
        <li>Se la materia è vasta, dividila in <strong>cartelle</strong> (Nuova cartella), come sul computer: dentro ci metti le sezioni e, se serve, altre cartelle.</li>
        <li>Apri una sezione: se ha termini cloze parte da <strong>Cloze</strong>, così non vedi le risposte prima di provarci. Poi Leggi, Pagina bianca, Domande o Flashcard.</li>
        <li>Quando hai finito, scegli se far pianificare i ripassi a <strong>StudyHub</strong> o al Notebook.</li>
      </ol>
      <p>Per formattare con l’AI serve una chiave API (Impostazioni → Intelligenza artificiale). L’abbonamento Gemini dell’app non basta: la chiave si crea gratis su Google AI Studio.</p>`, true)}
    ${sec('Prima sessione di studio (memorizzare subito)', `
      <p>In cima alla scheda <strong>Leggi</strong> di ogni sezione trovi tre strumenti pensati per la primissima lettura (accanto hai sempre il tasto <strong>?</strong> per un promemoria rapido):</p>
      <ul>
        <li><strong>▶ Prima passata (Metodo 3R + Coda di chiusura)</strong>: divide gli appunti in piccoli blocchi (un sottotitolo o 3–4 punti alla volta). Per ciascuno segui <em>Leggi → Copri e ripeti subito → Verifica</em>. I blocchi segnati <em>Da riprendere</em> vanno in una coda finale coperta finché non li richiami correttamente almeno 1 volta.</li>
        <li><strong>🙈 Oscura dettagli</strong> (globale in cima o sul <strong>singolo paragrafo</strong> tramite l’icona 🙈 accanto a ogni titolo): copre istantaneamente spiegazioni dopo i due punti/grassetti negli elenchi e le celle delle tabelle, senza alterare gli appunti salvati. Tocca un riquadro per scoprirlo.</li>
        <li><strong>== Cloze al volo e ❓ Collega (anche AI)</strong>: dentro Prima passata puoi selezionare i termini che ti sfuggono in Verifica e trasformarli subito in <code>==cloze==</code>, oppure generare una domanda causale/clinica sul blocco corrente con verifica rapida.</li>
        <li><strong>⚡ Pre-test (60s) + Radar di lettura</strong>: 3–5 domande veloci prima di leggere per attivare la memoria; poi restano fissate come checklist in cima a Leggi (e in Prima passata) da spuntare mentre trovi le risposte.</li>
      </ul>`)}
    ${sec('Giornate difficili', `
      <p>Ci sono giorni in cui studiare costa molta fatica. L’app può chiedere meno senza farti perdere il filo dei ripassi.</p>
      <ul>
        <li><strong>Come va oggi?</strong> In cima ai notebook: <em>Bene</em>, <em>Così così</em> (metà delle flashcard nuove), <em>Giornata no</em>. Se non vuoi la domanda, toccala ✕ (si riattiva in Impostazioni → Giornate difficili).</li>
        <li><strong>Giornata no</strong>: restano solo le flashcard più fragili, una sezione da rivedere a diapositive e, se hai un esame, una scaletta. Il resto va nei prossimi giorni e la serie non si interrompe. Anche fare niente va bene.</li>
        <li><strong>🌧 Ripasso leggero</strong>: quando ripetere è troppo. Nelle sezioni da ripassare (sotto il titolo, in fondo a Leggi e nel Ripasso) scegli tra <em>📖 Riletta</em> (rileggi e il ripasso vero torna domani), <em>🎧 Ascoltata fino in fondo</em> (vale come riletta, anche con l’ascolto in sequenza), <em>🔑 Mezzo ripasso</em> (ripeti a voce solo la scaletta: torna fra metà del tempo che darebbe Bene) e <em>🕒 Rimanda</em> (nessuno sforzo, scegli il giorno). Intervallo e facilità restano quelli di prima; la giornata conta per la serie.</li>
        <li><strong>🃏 Flashcard da sfogliare</strong>: domanda e risposta senza valutarti. Quelle che vedi tornano domani per il ripasso vero, quelle che non vedi restano a oggi. Dal ripasso delle flashcard (“Solo sfogliare”), dal Ripasso e dalla giornata no.</li>
        <li><strong>🧠 2 minuti attivi</strong>: dopo tre ripassi leggeri di fila l’app lo propone (sotto il titolo e in fondo a Leggi): 3 domande veloci dalla sezione (i cloze, o i titoli da dire a voce), poi valuti com’è andata.</li>
        <li><strong>Domani</strong>, nel Ripasso: quante sezioni e flashcard ti aspettano domani e nei 7 giorni dopo. I ripassi vanno da soli nel giorno più libero vicino a quello previsto; se domani è troppo pieno compare “Alleggerisci domani”.</li>
        <li><strong>⏱ Solo 5 minuti</strong>: quando il difficile è cominciare. Scegli una cosa piccola; dopo 5 minuti l’app ti dice che puoi fermarti.</li>
        <li><strong>🎧 Ascolto a occhi chiusi</strong>: le flashcard lette a voce. Metà destra dello schermo = la sapevo, sinistra = no (al computer le frecce).</li>
        <li><strong>Ripartenza dolce</strong>: dopo qualche giorno di pausa, tre cose invece degli arretrati.</li>
        <li><strong>Vista a basso stimolo</strong>: meno numeri, meno movimento, testo più grande.</li>
      </ul>`)}
    ${CHANGES.map(c => sec(`Novità della ${c.v}: ${esc(c.title)}`, c.html)).join('')}
    ${sec('Novità della 3.43: una sola barra, a sinistra', `
      <ul>
        <li>Sul tablet, tenere premuto con la penna o col dito apriva anche il menu pensato per il tasto destro del mouse, e le barre diventavano due. Ora con penna e dita compare solo la barra; il menu resta per il mouse.</li>
        <li>La colonna della selezione è più stretta e va <strong>a sinistra</strong> del testo, dove c’è spazio anche con la barra laterale aperta; a destra solo se a sinistra non ci sta.</li>
      </ul>`)}
    ${sec('Novità della 3.42: barra della selezione di lato', `
      <ul>
        <li>Quando selezioni del testo, la barra con Modifica, Cloze, colori, Glossario, Nota clinica e Flashcard si mette <strong>di lato</strong>, nello spazio libero accanto agli appunti e all’altezza della selezione, in colonna. Non copre più il testo né le maniglie della selezione.</li>
        <li>Se di lato non c’è spazio (telefono, pannelli aperti), va <strong>in alto</strong>, sotto le schede. Nel lettore PDF sta in alto, sotto gli strumenti.</li>
        <li>Il riquadro di Google che compare in basso con la parola selezionata è “Tocca per cercare” di Chrome: l’app non lo può spegnere, si disattiva da Chrome → Impostazioni → Servizi Google.</li>
      </ul>`)}
    ${sec('Novità della 3.41: selezione più precisa con la penna', `
      <ul>
        <li>La barra con Modifica, Cloze e i colori ora compare <strong>solo quando hai finito di selezionare</strong> (alzi la penna o il dito e la selezione resta ferma un attimo). Prima compariva subito, sotto la punta: trascinandoci sopra, il browser allungava la selezione fino in fondo. Vale in Leggi, nel Cloze e nel lettore PDF.</li>
        <li>Se poi sposti le maniglie della selezione, la barra si nasconde e ricompare appena ti fermi.</li>
      </ul>`)}
    ${sec('Novità della 3.40: terzo livello nei notebook', `
      <ul>
        <li>Dentro un sottoargomento puoi crearne un altro: <strong>macro-argomento › sottoargomento › sottoargomento</strong>, per esempio Cardiologia › Valvulopatie › Stenosi aortica. Dal menu “Opzioni” di un sottoargomento: <strong>Nuovo sottoargomento (3° livello)</strong>.</li>
        <li><strong>Sposta dentro un altro argomento</strong> (stesso menu) porta un gruppo, con le sue sezioni e i suoi sottoargomenti, dentro un altro, o di nuovo al primo livello: così riorganizzi quello che hai già senza ricreare niente. L’app ti propone solo i posti dove i livelli restano tre al massimo.</li>
        <li>Eliminando un gruppo, i suoi sottoargomenti salgono di un livello e le sue sezioni passano al gruppo sopra.</li>
        <li>Tutto il resto segue i tre livelli: il percorso in cima alla sezione, i menu “Macro-argomento” in Modifica e in Importa, la simulazione d’esame e l’ascolto in sequenza di un gruppo (che includono tutti i livelli sotto), l’ordine Precedente/Successiva e l’import “Per argomenti” dentro un gruppo.</li>
      </ul>`)}
    ${sec('Novità della 3.39: domande d’esame, ascolto in sequenza, figure del PDF', `
      <ul>
        <li><strong>Domande d’esame</strong> (barra laterale o Altro): la banca delle domande uscite, con materia, docente, anno, argomento e quante volte sono uscite. Si importano da un foglio <strong>Excel o CSV</strong> scegliendo le colonne; le domande ripetute si sommano. Filtri per materia, docente, anno; allenamento dalle più frequenti o da quelle che sbagli; esportazione in Excel per condividerle.</li>
        <li><strong>Ascolto in sequenza</strong>: dal menu di un macro-argomento o del notebook, oppure con “Ascolta da qui in poi” in Leggi, la voce legge una sezione dopo l’altra. Continua anche se cambi pagina; con la voce di Google si comanda anche dalla schermata di blocco.</li>
        <li><strong>Galleria delle figure</strong>: nel lettore PDF, pannello <strong>Figure</strong> (o “Galleria delle figure” nella libreria): l’app trova le immagini pagina per pagina; toccandone una la aggiungi a una sezione, ne fai l’esercizio delle etichette, la scarichi o apri la pagina di fianco.</li>
        <li><strong>Più leggera sul telefono</strong>: all’avvio non carica più in memoria il testo di tutti i PDF; la lettura dei PDF per la ricerca va a piccoli passi senza bloccare lo schermo e, se chiudi l’app a metà, riprende da dove era rimasta invece di ricominciare (con slide da centinaia di pagine faceva una grande differenza). Anche Leggi e Ripasso si aprono più in fretta con notebook grandi.</li>
      </ul>`)}
    ${sec('Novità della 3.38: Affianca', `
      <ul>
        <li><strong>⇆ Affianca</strong> (in cima a ogni sezione, nel lettore PDF, nella barra laterale e in Altro) apre in un pannello di fianco una <strong>sezione</strong> o un <strong>PDF</strong> a scelta: puoi confrontare due sezioni, una sezione con le sue slide, due PDF, o tenere un PDF accanto a un altro.</li>
        <li>Sul tablet sta di fianco anche in verticale; sul telefono si apre sotto. Trascina il bordo per cambiarne la misura.</li>
        <li>Per i PDF: pagine, zoom (anche con due dita), salto ai segnalibri; le pagine collegate a una sezione hanno il tasto ⇆ per aprirle direttamente di fianco, e nella libreria PDF c’è “Apri di fianco”.</li>
        <li>“Cambia” mostra un’altra cosa, “Apri qui” la porta nella pagina principale. Il pannello si alterna con il blocco note e con StudyHub.</li>
      </ul>`)}
    ${sec('Novità della 3.37: gomma della penna e tocco con due dita', `
      <ul>
        <li>In tutti i punti in cui scrivi a mano (blocco note, Scrivi a mano, appunti in Leggi, lettore PDF) funziona la <strong>gomma della penna</strong>: tieni premuto il pulsante laterale della S Pen mentre passi sul tratto, oppure usa l’estremità con la gomma della Staedtler Noris digital (e delle penne Wacom o Surface).</li>
        <li><strong>Tocco con due dita</strong> = annulla l’ultimo tratto, dopo che hai iniziato a scrivere con la penna. Con l’<strong>Apple Pencil</strong>, che non ha una gomma e il cui doppio tocco non arriva alle app nel browser, è il modo più rapido per correggere.</li>
        <li>Nel blocco note, appena usi la penna il palmo smette di scrivere da solo e con le dita scorri il foglio, come negli altri punti dell’app.</li>
      </ul>`)}
    ${sec('Novità della 3.36: crea e modifica le mappe', `
      <ul>
        <li>Nella scheda <strong>Mappe</strong> di ogni sezione: <strong>Crea una mappa</strong> da zero, oppure <strong>Crea dagli appunti</strong>: titoli ed elenchi della sezione diventano i rami e i paragrafi le note dei nodi.</li>
        <li><strong>✎ Modifica</strong> funziona su tutte le mappe, anche quelle caricate da XMind. Nella vista <strong>Elenco</strong> scrivi direttamente sui nodi: Invio aggiunge un nodo accanto, Tab lo mette dentro quello sopra, Maiusc+Tab lo porta fuori, Alt+↑/↓ lo sposta, Canc su un nodo vuoto lo elimina.</li>
        <li>Nella vista <strong>Mappa</strong> tocchi un nodo per sceglierlo e due volte per rinominarlo; lo trascini su un altro nodo per spostarlo lì dentro (sul telefono tieni premuto un attimo prima di trascinare). I pulsanti sopra fanno lo stesso: ＋ Dentro, ＋ Accanto, Rinomina, Nota, ↑ ↓ ← →, Elimina e Annulla (anche Ctrl+Z).</li>
        <li>Da <strong>Altro</strong>: <strong>Scarica come file XMind</strong> per riaprirla in XMind, aggiungi un foglio, crea flashcard, aggiungila agli appunti.</li>
      </ul>`)}
    ${sec('Novità della 3.35: segnalibri del PDF collegati alle sezioni', `
      <ul>
        <li>Nel lettore PDF, pannello <strong>Segnalibri</strong>: il tasto 🔗 accanto a un segnalibro lo collega a una sezione del notebook, che c’è già o nuova. Le pagine vanno dal segnalibro fino a quella prima del segnalibro successivo, e puoi cambiarle.</li>
        <li>Se il PDF ha un indice interno, in fondo al pannello <strong>Trasforma l’indice in segnalibri</strong> crea un segnalibro per ogni capitolo (e, se vuoi, paragrafo) in un colpo solo.</li>
        <li><strong>Collega i segnalibri alle sezioni</strong> li collega tutti insieme: per ognuno ti propongo la sezione con lo stesso nome, oppure scegli “Nuova sezione” (anche per tutti quelli senza) e il macro-argomento dove crearle. Comodo per dividere un PDF di centinaia di slide tra gli argomenti.</li>
        <li>Nella sezione, in fondo a Leggi, trovi <strong>Pagine di PDF</strong>: un tocco apre il PDF proprio lì. Le vedi anche in PDF della sezione; sotto ogni segnalibro compare la sezione collegata.</li>
      </ul>`)}
    ${sec('Novità della 3.34: menu fisso e figure dalle miniature del PDF', `
      <ul>
        <li>Le <strong>schede in alto</strong> (Cloze, Leggi, Modifica…) restano visibili quando scorri la pagina; in Modifica resta in vista anche la barra degli strumenti (Cloze, Grassetto, colori…).</li>
        <li><strong>Figura da PDF</strong>: scegli il PDF tra quelli della libreria (prima quelli della sezione e del notebook) o dal dispositivo, poi vedi tutte le pagine in miniatura e tocchi quella giusta. “Inserisci e continua” ti fa ritagliare più figure di fila; “Tutte le pagine” torna alle miniature.</li>
      </ul>`)}
    ${sec('Novità della 3.33: modifica sull’anteprima', `
      <ul>
        <li>In <strong>Modifica</strong> scrivi direttamente sugli appunti come li vedi in Leggi: correggi il testo, premi Invio per un nuovo paragrafo, seleziona e usa Cloze, Grassetto, Sottolinea, i colori, Elenco, Rientra (anche Tab) e Suggerimento.</li>
        <li>Sotto c’è il <strong>codice</strong> Markdown, sempre aggiornato: il blocco su cui stai lavorando si illumina, e toccando un blocco nell’anteprima il codice scorre lì. Immagini e blocchi HTML si modificano nel codice: toccali per arrivarci. Il riquadro del codice si può chiudere.</li>
        <li>Selezionando del testo in <strong>Leggi o nel Cloze</strong>, il primo pulsante della barra è <strong>✎ Modifica</strong>: apre Modifica con il cursore proprio su quel testo.</li>
      </ul>`)}
    ${sec('Novità della 3.32: blocco note, Riprendi e barra a scomparsa', `
      <ul>
        <li><strong>Blocco note a mano</strong>: il tasto con la penna in basso a destra apre un foglio accanto a qualunque pagina, anche durante Cloze, Orale o le flashcard. Sul computer sta a destra, sul telefono in basso; trascina il bordo per cambiarne la misura. Penna con pressione, quattro colori, tre spessori, gomma, annulla, più pagine; ogni sezione ha il suo blocco. Su tablet attiva “Solo penna” per appoggiare il palmo.</li>
        <li><strong>Riprendi</strong>: in cima alla barra laterale (sul telefono in Notebook e in Altro) riporta all’ultima sezione che stavi studiando, nella stessa scheda e allo stesso punto della pagina.</li>
        <li><strong>Barra laterale a scomparsa</strong>: il tasto accanto al nome dell’app la nasconde, quello in alto a sinistra la riapre; anche con Ctrl+B. L’app se lo ricorda.</li>
      </ul>`)}
    ${sec('Novità della 3.31: semeiotica, dati di laboratorio e barra laterale', `
      <ul>
        <li><strong>Sul computer</strong> la barra a sinistra ha ora Casi clinici, Laboratorio, Semeiotica e Da completare, con il numero degli elementi incompleti. Sul telefono restano in Altro.</li>
        <li><strong>Semeiotica</strong>: una scheda per ogni manovra, segno o punto di repere, con ambito (clinica o chirurgica) e distretto scelti da te. Parte vuota: la riempi tu, con i titoli già pronti per ogni tipo, foto (anche come etichette da rimettere al posto giusto) e video. “Esercitati” apre una scheda a caso in modalità Orale.</li>
        <li><strong>Laboratorio</strong>: l’elenco di base ora arriva compilato da Claude, con range indicativi, valori critici, cause di aumento e diminuzione, unità SI e note, e Claude come fonte. Hai già aggiunto l’elenco vuoto? Nella pagina degli esami tocca “Completale con i dati di Claude”: riempie solo i campi vuoti.</li>
        <li>Tutto è modificabile, anche le categorie: nella scheda di un esame scegli “Nuova categoria”.</li>
      </ul>`)}
    ${sec('Novità della 3.30: Medicina di laboratorio', `
      <ul>
        <li>Da Altro → <strong>Medicina di laboratorio</strong>. Ogni esame ha la sua scheda: campione e preparazione, range (anche diversi per uomini, donne o età) con la loro fonte, valori critici, cause di aumento e diminuzione, interferenze, andamento nel tempo, quando richiederlo, uso diagnostico, note, note cliniche collegate, fonti e “incompleto”.</li>
        <li><strong>Uso diagnostico</strong>: una riga per malattia e soglia con sensibilità e specificità; LR+ e LR− li calcola l’app.</li>
        <li><strong>Elenco di base</strong>: oltre 110 esami in 15 categorie, già compilati da Claude (vedi le novità della 3.31).</li>
        <li><strong>Compila con l’AI</strong> riempie i campi vuoti di una scheda e la segna come incompleta, da verificare.</li>
        <li><strong>Leggi un referto</strong>: scrivi esami e valori e l’app segna quelli bassi, alti o critici secondo le tue schede.</li>
        <li><strong>Calcoli</strong>: gap anionico, calcio corretto, eGFR CKD-EPI 2021, LDL di Friedewald, osmolalità e gap osmolare, sodio corretto.</li>
        <li><strong>Allenati</strong>: domande a caso dalle tue schede. Gli esami compaiono anche in Cerca e nelle note cliniche collegate.</li>
      </ul>`)}
    ${sec('Novità della 3.29: tutorial e tasti ?', `
      <ul>
        <li>Al primo avvio parte un <strong>tutorial</strong> a passi; lo rivedi da qui con “Rivedi il tutorial”.</li>
        <li>Il tasto <strong>?</strong> accanto ai titoli delle pagine, ai gruppi delle Impostazioni, alle opzioni di Importa e alle schede di una sezione spiega a cosa serve quella parte.</li>
      </ul>`)}
    ${sec('Novità della 3.28: casi clinici, fonti e “Da completare”', `
      <ul>
        <li><strong>Casi clinici</strong> (da Altro): “Nuovo caso” chiede titolo, data, dove l’hai visto (lezione, tirocinio, libro), docente, specialità e materia, e prepara lo schema: presentazione, anamnesi, esame obiettivo, esami, diagnosi differenziale, diagnosi, terapia, punti chiave. Niente dati che rendano riconoscibile il paziente.</li>
        <li>Nel caso, <strong>＋ Foto</strong> aggiunge una o più foto (sul telefono puoi scattarle al momento) in fondo, sotto “Allegati”; <strong>＋ PDF</strong> allega slide o referti. Per Word o PowerPoint salva prima in PDF.</li>
        <li>La scheda <strong>Risolvi</strong> mostra il caso una parte alla volta. Prima della diagnosi differenziale e della diagnosi ti chiede la tua ipotesi, poi la confronti. Alla fine lo valuti come una sezione, così torna nei ripassi.</li>
        <li>Nella pagina dei casi cerchi per sintomi, esami o diagnosi e filtri per specialità, materia o contesto.</li>
        <li><strong>Fonti</strong>: in fondo a ogni sezione e caso (in Leggi) e in ogni nota clinica, una per riga; i link restano cliccabili.</li>
        <li><strong>Segna incompleta</strong>: accanto alle fonti, con una nota su cosa manca. Resta segnalata in cima alla sezione e nell’elenco del notebook, e tutto finisce nella pagina <strong>Da completare</strong> (da Altro), dal più vecchio.</li>
      </ul>`)}
    ${sec('Novità della 3.27: PDF divisi per argomenti', `
      <ul>
        <li>In Importa, con un PDF che ha il testo selezionabile (anche con l’OCR fatto da te), scegli <strong>Per argomenti</strong>. L’app legge i titoli: quelli più grandi del testo, quelli numerati come 3.1 o 3.1.2 e le righe in maiuscolo.</li>
        <li>Il testo viene pulito come se l’avessi incollato tu: niente intestazioni e piè di pagina ripetuti, numeri di pagina o pagine dell’indice, e le parole spezzate a capo tornano intere.</li>
        <li>Scegli il livello (capitoli, paragrafi o sottoparagrafi): ogni titolo di quel livello diventa una sezione, i titoli più piccoli restano dentro come sottotitoli. Le parti troppo brevi si uniscono alla sezione vicina.</li>
        <li>I titoli più grandi possono diventare macro-argomenti e sottoargomenti, creati da soli (o ritrovati, se esistono già).</li>
        <li>Prima di importare vedi l’elenco: togli le sezioni che non vuoi, correggi i titoli, guarda l’anteprima del testo.</li>
        <li>Con la formattazione AI, ogni sezione manda solo il suo testo e non le pagine: richieste più leggere, che fanno scattare molto meno i limiti di Gemini.</li>
      </ul>`)}
    ${sec('Novità della 3.26: video, etichette e tasto Torna', `
      <ul>
        <li><strong>Video</strong>: ogni sezione ha la scheda Video. Incolli il link (YouTube, Vimeo, Google Drive o un file video) e lo guardi lì, con titolo e note. Nelle note i minuti scritti come 12:30 diventano pulsanti che portano a quel punto del video.</li>
        <li><strong>Etichette</strong>: tocca “Etichette” in cima a una sezione con immagini, oppure tocca un’immagine e scegli “Ritaglia le etichette”. Trascina sopra ogni scritta da staccare; se hai già un’image occlusion puoi riusarne i riquadri. Nell’esercizio le scritte spariscono e le etichette, mescolate, vanno trascinate al posto giusto (o toccate, e poi tocchi il riquadro). “Controlla” colora di verde le giuste e rimanda indietro le sbagliate; con Zoom ingrandisci gli schemi fitti.</li>
        <li><strong>Torna a…</strong>: se arrivi in una sezione da un’altra (con un collegamento, dalla ricerca o dal ripasso), in alto c’è “Torna a” con il nome della pagina di prima. Tornando, anche il notebook si riapre al punto in cui eri. In fondo a ogni sezione trovi la precedente e la successiva del notebook.</li>
        <li><strong>Gemini</strong>: quando dice che il limite è raggiunto ora spiega quale (troppe richieste in un minuto, testo troppo lungo o richieste gratuite del giorno finite) e a che ora ripartono. Finite quelle del giorno passa da solo al modello di riserva, che scegli in Impostazioni.</li>
      </ul>`)}
    ${sec('Novità della 3.25: StudyHub collegato davvero', `
      <ul>
        <li><strong>Segna come studiata in StudyHub</strong> ora chiede in quale materia e dove: dentro un argomento (per esempio un macro-argomento) oppure collegata a un argomento che hai già, come quelli importati dal programma. La materia scelta resta come proposta per le altre sezioni dello stesso notebook.</li>
        <li>StudyHub riceve l’argomento appena è aperto su questo dispositivo, anche nel pannello qui accanto, e lo mette in apprendimento. Nella sezione vedi la materia e il prossimo ripasso deciso da StudyHub.</li>
        <li>Nel pannello StudyHub parte in <strong>modalità mini</strong>, con i ripassi del giorno. “Appunti nel Notebook” apre la sezione qui a fianco: la ripassi col Cloze o a voce, la valuti e il voto arriva a StudyHub.</li>
        <li>Se ripassi in anticipo e va bene, StudyHub lo annota senza spostare il ripasso; se va male, lo anticipa.</li>
        <li>“Riporta i ripassi nel Notebook” toglie da StudyHub l’argomento creato dal Notebook; uno che c’era già resta, scollegato, con una nota.</li>
      </ul>`)}
    ${sec('Novità della 3.24: semaforo nell’orale e StudyHub qui accanto', `
      <ul>
        <li><strong>Orale e Pagina bianca</strong>: dopo “Confronta con gli appunti” segni com’è andata come nel Cloze. Il pallino accanto a ogni titolo cambia colore (verde, giallo, arancio, rosso) e colora la linea a sinistra di quel paragrafo.</li>
        <li><strong>Margini trascinabili</strong>, anche nel Cloze: trascina il pallino in cima o in fondo a una linea per allungarla o accorciarla; si aggancia al paragrafo o alla voce di elenco più vicini. Sul PC puoi anche usare le frecce su e giù.</li>
        <li>Per segnare un <strong>punto preciso</strong>, tocca il margine sinistro accanto al paragrafo e scegli il colore. Toccando una linea la ricolori o la togli; “Tutto il paragrafo” la riporta alla misura di partenza.</li>
        <li>Sotto il confronto vedi il <strong>riepilogo</strong> dei colori e, se hai segnato almeno metà degli appunti, il voto suggerito tra i quattro pulsanti. La valutazione dell’AI, se la chiedi, ha la precedenza.</li>
        <li>Le parti che restano rosse o arancio più volte finiscono nei <strong>punti deboli</strong>, insieme a quelle del Cloze.</li>
        <li><strong>StudyHub qui accanto</strong>: dal menu (sul telefono da Altro) si apre a destra, o in basso sul telefono. Trascina il bordo per allargarlo o stringerlo; con le icone in alto lo ingrandisci, lo ricarichi o lo apri a parte. Mentre è aperto qui, StudyHub è attivo su questo dispositivo: non serve aprirlo a parte perché legga gli argomenti che segni come studiati. Il numero sull’icona dice quanti aspettano.</li>
      </ul>`)}
    ${sec('Importare testo, PDF e mappe', `
      <ul>
        <li><strong>Testo</strong>: incollalo; se è lungo viene diviso in più sezioni.</li>
        <li><strong>PDF</strong>: dividilo ogni tot pagine oppure negli <strong>intervalli che scegli tu</strong>, una riga per sezione, per esempio <code>1-12 Introduzione</code>. Se il PDF ha l’indice nei segnalibri, “Usa i capitoli del PDF” li compila da solo.</li>
        <li><strong>Estrai il testo</strong> va bene per i PDF in cui il testo si può selezionare; <strong>fai leggere all’AI</strong> funziona anche con scansioni e schemi.</li>
        <li><strong>Mantieni le immagini</strong> ritaglia le figure del PDF e le aggiunge in fondo alla sezione. Gli schemi disegnati come linee, non come immagini, non vengono riconosciuti: per quelli usa “Figura da PDF” in Modifica.</li>
        <li><strong>XMind</strong>: ogni foglio della mappa diventa una sezione con elenchi annidati; se vuoi, ogni nodo con sottopunti diventa una flashcard.</li>
        <li><strong>Pacchetto d’esame</strong> (.json): sezioni con le risposte, scalette, flashcard e schemi HTML in un solo file. Si importa dalla scheda “Pacchetto d’esame” di Importa o da Preparazione all’esame; nella finestra scegli il notebook e controlli i collegamenti alle domande d’esame.</li>
        <li>Da altre app puoi usare <strong>Condividi → Notebook</strong> per mandare testo o PDF.</li>
        <li><strong>App Android</strong>: se usi l’app per il tablet, i file che scarichi vanno in Download › Notebook e ci sono i backup automatici (Impostazioni → Backup e app → App Android).</li>
      </ul>`)}
    ${sec('Lettore PDF', `
      <ul>
        <li>I <strong>PDF</strong> (voce del menu, pulsante “PDF” nel notebook e nella sezione) possono stare in una sezione oppure valere per <strong>tutto il notebook</strong>, come un manuale della materia: quando carichi un PDF scegli “Tutto il notebook” o una sezione, e da Opzioni puoi spostarlo. Con la sincronizzazione attiva il file va su Drive (a pezzi da 3 MB, nella cartella “pdf”) e sugli altri dispositivi si scarica la prima volta che lo apri. Annotazioni, segnalibri, Trascina e il testo riconosciuto con l’OCR si sincronizzano come il resto.</li>
        <li><strong>Segnalibri</strong>: tocca “Segnalibro” in alto, o premi B, per segnare la pagina che stai leggendo. Il nome si prende dalla prima riga della pagina e puoi cambiarlo. Li ritrovi nel pannello, insieme all’indice del PDF se ce l’ha. Con <strong>📑 Segnalibri dall’indice stampato</strong> (nel pannello o in Altro ▾) indichi le pagine del sommario e ogni voce diventa un segnalibro alla pagina giusta: l’app confronta il numero stampato sul foglio, non il contatore del PDF.</li>
        <li><strong>Seleziona</strong> del testo per evidenziarlo in cinque colori, sottolinearlo, aggiungere una nota, crearne una flashcard o mandarlo a <strong>Trascina</strong>. Sul PC funziona anche il tasto destro.</li>
        <li>Tocca un’evidenziazione per cambiarne il colore, trasformarla in sottolineatura, aggiungere una nota o eliminarla.</li>
        <li><strong>Occlusione</strong>: trascina sulle pagine per coprire etichette, valori o parti di uno schema. “Ripassa le occlusioni” le rende piene: tocchi un riquadro per scoprirlo e di nuovo per ricoprirlo. Toccando un riquadro fuori dal ripasso scrivi cosa c’è sotto, lo elimini o crei le flashcard della pagina (una per riquadro, con la pagina come immagine).</li>
        <li><strong>Penna</strong> per scrivere sulle pagine, anche come evidenziatore a mano libera; <strong>Gomma</strong> cancella penna ed evidenziazioni; <strong>Nota</strong> mette un appunto dove tocchi. Col pennino, il dito continua a scorrere le pagine.</li>
        <li>Il <strong>pannello</strong> ha miniature delle pagine, segnalibri e indice, tutte le note (con il filtro per tipo, colore e testo), la ricerca nel testo e Trascina.</li>
        <li><strong>🔍 Cerca</strong> (in alto, o Ctrl+F): scrivi e premi Invio; ▲ ▼ (o Invio e Maiusc+Invio, F3) passano da un risultato all’altro, “3/25 · p. 12”. Più parole insieme: le pagine con <em>tutte le parole</em>, con <em>una qualsiasi</em> o la <em>frase esatta</em>; <code>"nucleo ambiguo"</code> per la frase, <code>-cuore</code> per escludere, <code>cardi*</code> per l’inizio di parola, <code>vago | ipoglosso</code> per l’una o l’altra. Con ⚙ scegli parola intera, maiuscole, <em>parole vicine</em> (entro 5, 10 o 30 parole) e dove cercare: tutto il PDF, il capitolo (dai segnalibri), da pagina a pagina o <em>tutti i PDF</em>. Ogni parola ha il suo colore sulla pagina; gli accenti non contano e le parole spezzate a capo col trattino si trovano lo stesso. Le ultime ricerche restano a portata di tocco.</li>
        <li><strong>↩ Vista precedente</strong>: dopo un salto (risultato, segnalibro, miniatura, numero di pagina) il pulsante ↩ in alto ti riporta dov’eri (Alt+← e Alt+→ sul PC).</li>
        <li><strong>Due pagine affiancate</strong> (Altro ▾) sul tablet in orizzontale o sul PC; <strong>⛶</strong> per leggere a schermo intero.</li>
        <li><strong>Trascina</strong>: ogni brano che ci mandi diventa una bozza di flashcard con il testo sul retro. Scrivi la domanda (o falla proporre all’AI), riordina con la maniglia ⠿ e crea le flashcard. Sul PC puoi anche trascinare il testo selezionato direttamente nel pannello.</li>
        <li>Le flashcard nate dal PDF, dopo la risposta, hanno il link alla pagina da cui vengono.</li>
      </ul>`)}
    ${sec('Novità: calendario, tag, glossario, note cliniche', `
      <ul>
        <li><strong>Backup completo</strong> (Impostazioni → Backup): un file .nbbackup con tutto, compresi i PDF con annotazioni e segnalibri, statistiche e preferenze di lettura. “Backup senza i file PDF” è più leggero e tiene comunque le annotazioni. Per ripristinare usa “Importa un backup”; funzionano anche i vecchi backup .json.</li>
        <li><strong>Calendario</strong> (su telefono in Altro): ripassi in programma giorno per giorno, tempo di studio, giorni di fila e <strong>punti deboli</strong>, cioè le sezioni e le flashcard che sbagli più spesso. Il tempo si conta su questo dispositivo.</li>
        <li><strong>Tag</strong>: aggiungili in Modifica e nelle flashcard, separati da virgole. Toccane uno per vedere tutto ciò che lo usa e studiare solo quelle flashcard. Nella ricerca scrivi <code>#</code> per cercare tra i tag.</li>
        <li><strong>Collegamenti tra pagine</strong>: in Modifica tocca “Link a pagina”, oppure scrivi <code>[[Titolo della sezione]]</code>. Con del testo selezionato il link usa quel testo. In fondo a Leggi trovi le pagine che rimandano a quella aperta. Se rinomini una sezione, i collegamenti si aggiornano.</li>
        <li><strong>Glossario</strong>: aggiungi parole da Altro → Glossario o selezionandole mentre leggi. In Leggi la prima volta che compaiono sono sottolineate a puntini: toccale per il significato.</li>
        <li><strong>Note cliniche</strong>: quadro clinico, sintomi e segni, materia e note. Selezionando del testo in Leggi e toccando “Nota clinica” la crei già collegata alla sezione. Si cercano per sintomo, anche combinandone più di uno.</li>
        <li><strong>Immagini</strong>: in Leggi e Cloze “Nascondi le immagini” le riduce a un riquadro da toccare. In Cloze, gli schemi con image occlusion hanno i riquadri coperti come i termini: toccali per scoprirli.</li>
        <li><strong>Link utili</strong> sono icone: “Modifica” per cambiarli.</li>
      </ul>`)}
    ${sec('Mappe XMind', `
      <p>Ogni sezione ha la scheda <strong>Mappe</strong>: crei una mappa (da zero o dagli appunti), la modifichi con ✎ Modifica, oppure carichi un file .xmind; la leggi come <strong>mappa</strong> (rami colorati, zoom con due dita o Ctrl + rotellina, tocchi un nodo per chiuderne o aprirne i rami) o come <strong>elenco</strong>. <strong>Ripassa</strong> copre tutti i rami: prova a ricordarli e toccali per scoprirli. Da <strong>Altro</strong> crei le flashcard della mappa, la aggiungi agli appunti come elenco, carichi altre mappe, la rinomini o la elimini. Si salva la struttura della mappa (titoli e note, non le immagini) e si sincronizza con la sezione.</p>`)}
    ${sec('Suggerimenti nei cloze', `
      <p>Un cloze può avere un suggerimento: una domanda o un indizio che compare come <strong>?</strong> accanto al termine nascosto; toccandolo lo leggi. In Cloze tocca <strong>Suggerimenti</strong> e poi un termine per scriverlo; in Modifica metti il cursore dentro il cloze e tocca <strong>Suggerimento</strong> (nel testo diventa <code>==termine::suggerimento==</code>). Nelle flashcard create dai cloze il suggerimento compare al posto dei puntini.</p>`)}
    ${sec('Modalità esame, zoom e modalità notte', `
      <ul>
        <li><strong>Modalità esame</strong> (Flashcard o Ripasso): scegli i notebook dell’esame (o un tag come #esame-fisiologia), la data e quante flashcard nuove al giorno. In cima a Flashcard e Ripasso compare l’esame con il conto alla rovescia, “Studia l’esame” (solo le sue flashcard, con il limite alzato) e “Sezioni dell’esame”. Vale su tutti i dispositivi; “Termina” la spegne.</li>
        <li><strong>PDF</strong>: zoom con due dita sul telefono e sul tablet, Ctrl + rotellina o pizzico sul touchpad del PC. <strong>Notte</strong> scurisce le pagine per leggere la sera; annotazioni e penna restano visibili.</li>
      </ul>`)}
    ${sec('Ascolto, previsione e sanguisughe', `
      <ul>
        <li><strong>Ascolta</strong> (in Leggi): il telefono legge la sezione paragrafo per paragrafo, evidenziando quello in corso. Puoi mettere in pausa, andare avanti o indietro, cambiare velocità e toccare un paragrafo per ripartire da lì. Lo schermo resta acceso mentre ascolti.</li>
        <li><strong>Prossimi 30 giorni</strong> (Calendario): quanti ripassi hai in programma ogni giorno e qual è il giorno più carico.</li>
        <li><strong>Sanguisughe</strong>: una flashcard sbagliata ${LEECH} volte prende il tag #${LEECH_TAG} e compare nei punti deboli, con il consiglio di riscriverla o spezzarla.</li>
      </ul>`)}
    ${sec('Ricerca unica', `
      <p>La ricerca nella pagina iniziale (e “Cerca ovunque” in Altro) trova insieme appunti, flashcard, il testo delle pagine dei PDF, le tue note ed evidenziazioni nei PDF, il glossario e le note cliniche. Toccando un risultato di un PDF si apre alla pagina giusta, con la parola evidenziata. Il testo di ogni PDF si legge una volta sola e resta sul dispositivo; i PDF scansionati o scritti a mano non hanno testo da cercare.</p>`)}
    ${sec('Simulazione d’esame e punti deboli del Cloze', `
      <ul>
        <li><strong>Simulazione d’esame</strong>: dal notebook (pulsante in alto) o da Opzioni di un macro-argomento. Scegli quante domande, se metterci un tempo limite e da dove pescare (domande, frasi con cloze, flashcard). Le domande arrivano a turno da tutte le sezioni; alla fine vedi il punteggio sezione per sezione e puoi mettere da ripassare oggi quelle andate peggio. Non cambia i ripassi programmati.</li>
        <li><strong>Punti deboli del Cloze</strong>: l’app ricorda il colore che dai a ogni parte, giorno per giorno. Se una parte resta rossa o arancio in almeno due letture, in cima al Cloze e nel Calendario ti propone di farne una flashcard o di ripassare la sezione prima (intervalli dimezzati).</li>
      </ul>`)}
    ${sec('Novità della 3.10', `
      <ul>
        <li><strong>Tre livelli</strong>: macro-argomento › sottoargomento › sezione. Da “Opzioni” di un macro-argomento scegli “Nuovo sottoargomento”.</li>
        <li><strong>HTML negli appunti</strong>: in Modifica il pulsante “HTML” inserisce un blocco (anche una pagina intera con il suo stile), che si vede in un riquadro isolato.</li>
        <li><strong>Link a siti</strong>: in Modifica, campo “Link a siti utili”, uno per riga (Titolo | indirizzo). Compaiono sotto il titolo della sezione.</li>
        <li><strong>Modifica qui</strong>: in Leggi, col tasto destro su una parola (o selezionando del testo) apri Modifica con il cursore già in quel punto.</li>
        <li><strong>Scrivi a mano</strong> in Leggi: penna in cinque colori, evidenziatore, gomma e annulla. I tratti si salvano e seguono il paragrafo su cui li hai fatti.</li>
        <li><strong>Cloze</strong>: un secondo tocco nasconde di nuovo il termine. Il pallino a destra di ogni titolo colora la riga a sinistra (verde, giallo, arancio, rosso) per ricordare com’è andata.</li>
        <li><strong>PDF</strong> ha la sua voce nel menu; dalla sezione ci arrivi con il pulsante “PDF” sotto il titolo. Le annotazioni fatte su dispositivi diversi ora si sommano invece di sovrascriversi.</li>
      </ul>`)}
    ${sec('Cartelle', `
      <ul>
        <li>Funzionano come quelle del computer: nel notebook tocca <strong>Nuova cartella</strong>; dentro una cartella puoi crearne altre (<strong>Nuova cartella</strong>), quante vuoi, una dentro l’altra.</li>
        <li>Tocchi una cartella per entrarci. In alto c’è il percorso (per esempio Medicina interna › Cardiologia › Valvulopatie): tocchi un nome per tornare lì.</li>
        <li>Dal menu <strong>⋯</strong> o da <strong>Opzioni</strong> di una cartella aggiungi sezioni che hai già, ne scrivi una nuova, carichi una mappa HTML, importi lì, la rinomini, la sposti in un’altra cartella (con tutto quello che contiene), su o giù, o la elimini: quello che c’era dentro passa nella cartella sopra, non perdi niente.</li>
        <li>In Modifica e in Importa scegli la cartella dal menu, che mostra tutto il percorso.</li>
      </ul>`)}
    ${sec('Mappe HTML', `
      <ul>
        <li>Le mappe e le pagine in HTML (per esempio quelle che ti fa Claude o Gemini) si caricano nella scheda <strong>Mappe HTML</strong> di una sezione, una o più per sezione. Funzionano come in Chrome: zoom, rami che si aprono, pulsanti.</li>
        <li>Dalla pagina del notebook o di una cartella, <strong>＋ Mappa HTML</strong> crea una sezione nuova per ogni file che scegli, con il titolo della pagina.</li>
        <li><strong>⛶ Schermo intero</strong> per usarle a tutto schermo; da <strong>Altro ▾</strong> le rinomini, le sostituisci con una versione nuova dello stesso file, le scarichi o le togli.</li>
        <li>Girano isolate dal resto dell’app: non possono leggere né cambiare i tuoi appunti. Se usano librerie prese da internet (grafici, Mermaid, D3…), serve la connessione.</li>
        <li>Si sincronizzano con Drive ed entrano nel backup. Si aprono anche in <strong>Affianca</strong>, accanto a un PDF.</li>
        <li>Quello che una mappa salva, per esempio i <strong>risultati di un quiz</strong> (giuste, da rivedere) o le sue impostazioni, si sincronizza anche lui: lo ritrovi sugli altri dispositivi e nel backup. Se usi lo stesso quiz su due dispositivi, le risposte si uniscono domanda per domanda.</li>
      </ul>`)}
    ${sec('Leggere ed evidenziare', `
      <ul>
        <li>Ogni titolo degli appunti ha una <strong>freccetta</strong>: toccala, o tocca il titolo, per ridurre il paragrafo. “Riduci tutto” chiude tutti i paragrafi; l’app ricorda quali hai chiuso.</li>
        <li>Seleziona del testo: compare una barra con <strong>Cloze</strong>, cinque colori di evidenziatore, <u>sottolineatura</u>, ✕ per togliere la formattazione e <strong>Flashcard</strong>. Sul PC c’è anche il menu del tasto destro.</li>
        <li>Dopo ogni modifica puoi toccare <strong>Annulla</strong> nell’avviso in basso.</li>
        <li>Tocca un’immagine per vederla a schermo intero o creare un’image occlusion.</li>
        <li>In Impostazioni → Lettura e aspetto scegli tema (anche “Carta”, più riposante), carattere, dimensione e interlinea.</li>
      </ul>`)}
    ${sec('Modificare gli appunti', `
      <ul>
        <li>Gli appunti sono in Markdown: <code>**grassetto**</code>, <code>==cloze==</code>, <code>- elenco</code>, tabelle con <code>|</code>.</li>
        <li>Negli elenchi, <strong>Invio</strong> crea una nuova voce; Invio su una voce vuota torna indietro di un livello. Usa <strong>Rientra</strong> e <strong>Riduci rientro</strong> (sul PC Tab e Maiusc+Tab).</li>
        <li>Puoi aggiungere immagini dalla galleria o dalla fotocamera, ritagliare una figura da un PDF o <strong>scrivere a mano</strong>.</li>
        <li>Sul PC puoi incollare direttamente uno screenshot nel testo.</li>
      </ul>`)}
    ${sec('Modalità di studio', `
      <ul>
        <li><strong>Cloze</strong>: i termini evidenziati per il cloze sono coperti; toccali per controllare.</li>
        <li><strong>Pagina bianca</strong>: scrivi tutto quello che ricordi, poi confronta; l’AI può darti un punteggio e dirti cosa manca.</li>
        <li><strong>Orale</strong>: come all’esame, spieghi la sezione ad alta voce. Il telefono trascrive (serve internet), tu correggi se serve, poi confronti con gli appunti o ti fai valutare dall’AI, che commenta anche ordine e chiarezza dell’esposizione.</li>
        <li>In <strong>Domande</strong> puoi farti leggere la domanda (“Ascolta”) e rispondere a voce prima di vedere la soluzione.</li>
        <li><strong>Domande</strong>: rispondi a mente, poi segna se la sapevi.</li>
        <li>Alla fine valuti con <strong>Di nuovo, Difficile, Bene, Facile</strong>: il prossimo ripasso si calcola da qui.</li>
      </ul>`)}
    ${sec('Flashcard', `
      <ul>
        <li>Si creano dalla selezione in Leggi, dalla scheda Flashcard della sezione (dai cloze, dalle domande o con l’AI) o da Flashcard → notebook → Nuova flashcard.</li>
        <li>Nel fronte e nel retro puoi usare elenchi puntati, grassetto, evidenziatore, immagini e scrittura a mano.</li>
        <li>Il ripasso segue l’algoritmo di <strong>Anki</strong>: passi di 1 e 10 minuti, poi i giorni crescono in base alle tue risposte.</li>
        <li>Con <strong>Lavagna</strong> scrivi la risposta a mano prima di girare la carta.</li>
        <li>Quando premi “Di nuovo” puoi scrivere perché hai sbagliato: la nota comparirà al ripasso successivo.</li>
        <li>Negli elenchi la risposta è sfocata: la vedi aprendo la flashcard.</li>
        <li><strong>Image occlusion</strong>: copri le etichette di uno schema, ogni riquadro diventa una carta.</li>
      </ul>`)}
    ${sec('Pennino e tablet', `
      <ul>
        <li>Lo spessore segue la pressione del pennino.</li>
        <li>Quando l’app riconosce il pennino ignora il palmo appoggiato sullo schermo.</li>
        <li>Il tasto gomma del pennino cancella.</li>
      </ul>`)}
    ${sec('Prompt per l’AI', `
      <p>In Impostazioni → Prompt per l’AI trovi le istruzioni che l’app dà all’AI per formattare gli appunti, creare flashcard e domande, proporre il fronte di una flashcard e valutare la pagina bianca. Puoi cambiarle e tornare all’originale quando vuoi. Le parti tecniche (cloze, immagini, formato della risposta) si aggiungono da sole, così l’app continua a leggere bene le risposte.</p>
      <p>“Copia il prompt completo” lo copia pronto da incollare in Gemini o NotebookLM. Le flashcard nel formato <code>D:</code> / <code>R:</code> che ottieni puoi incollarle nel riquadro Domande di una sezione (Modifica), poi crearle dalla scheda Flashcard con “Dalle domande”.</p>`)}
    ${sec('Sincronizzazione con Drive', `
      <ol>
        <li>Su script.google.com crea un nuovo progetto e incolla <code>sync-notebook.gs</code>; cambia la frase segreta.</li>
        <li>Esegui la funzione <code>autorizza</code> e consenti l’accesso a Drive.</li>
        <li>Distribuisci come app web con accesso “Chiunque” e copia l’indirizzo che finisce con <code>/exec</code>.</li>
        <li>Incollalo in Impostazioni con la frase segreta e premi “Prova il collegamento”.</li>
      </ol>
      <p>La sincronizzazione parte da sola all’apertura e dopo ogni modifica. Per ogni elemento vince la modifica più recente.</p>`)}
    ${sec('StudyHub', `
      <p>Quando hai appreso tutte le flashcard di una sezione, o premi “Segna come studiata in StudyHub”, l’argomento viene passato a StudyHub che ne pianifica i ripassi. Le sezioni gestite da StudyHub non compaiono nel Ripasso del Notebook.</p>`)}
    ${sec('Scorciatoie da tastiera', `
      <ul>
        <li><strong>Spazio</strong>: mostra la risposta, oppure rivela il prossimo cloze.</li>
        <li><strong>1, 2, 3, 4</strong>: Di nuovo, Difficile, Bene, Facile.</li>
        <li><strong>Ctrl+Z</strong>: annulla l’ultima risposta o l’ultimo tratto a mano.</li>
        <li><strong>Tab / Maiusc+Tab</strong>: rientro negli elenchi.</li>
        <li><strong>Esc</strong>: chiude le finestre.</li>
      </ul>`)}
    ${sec('Backup e sicurezza dei dati', `
      <p>I dati sono salvati nel browser di ogni dispositivo e, se la attivi, su Drive. In Impostazioni → Backup puoi esportare un file con tutto. Le chiavi API restano solo sul dispositivo.</p>`)}
  `);
  on('[data-act="tutorial"]', 'click', openTutorial);
}

/* ---------------------------------------------------------------------
   PDF o testo condivisi da altre app (menu Condividi di Android)
   --------------------------------------------------------------------- */
// v3.74: un PDF aperto con il Notebook (Windows: tasto destro → Apri con → Notebook)
function setupFileLaunch() {
  if (!('launchQueue' in window) || EMBED) return;
  window.launchQueue.setConsumer(async params => {
    const files = params && params.files ? params.files : [];
    if (!files.length) return;
    try {
      const file = await files[0].getFile();
      if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') { toast('Il Notebook apre solo PDF', 'err'); return; }
      importJob = importJob && importJob.running ? importJob : null;
      importDraft.src = 'pdf';
      importDraft.pdf = await openPdf(file);
      if (files.length > 1) toast(`Apro “${file.name}”: gli altri PDF aprili uno alla volta`);
      if (location.hash === '#/import') route(); else location.hash = '#/import';
    } catch (err) { toast('Non riesco ad aprire il PDF: ' + (err.message || err), 'err'); }
  });
}
// v4.05: quello che arriva da Instagram o dalla galleria diventa un elemento della Raccolta
let sharedClipLink = '';
async function sharedToClip(link, files) {
  try {
    const { clip, existed } = await addClip({ url: link, files });
    history.replaceState(null, '', `${location.pathname}#/raccolta/${clip.id}`);
    return existed ? 'clip-old' : 'clip';
  } catch (err) {
    toast(err.message || 'Non riesco a salvarlo nella Raccolta', 'err');
    history.replaceState(null, '', `${location.pathname}#/raccolta`);
    return 'clip-err';
  }
}
async function takeSharedFile() {
  const q = new URLSearchParams(location.search);
  if (!q.has('shared') || !('caches' in window)) return false;
  history.replaceState(null, '', location.pathname + '#/import');
  try {
    const cache = await caches.open('nb-share');
    const scope = new URL('./', location.href).href;
    const metaRes = await cache.match(scope + '__share/meta');
    if (!metaRes) return false;
    const meta = await metaRes.json();
    const fileRes = meta.file ? await cache.match(scope + '__share/file') : null;
    await cache.delete(scope + '__share/meta');
    await cache.delete(scope + '__share/file');
    // v4.05: screenshot e link dei social vanno nella Raccolta
    const imgs = [];
    for (let i = 0; i < (meta.images || []).length; i++) {
      const r = await cache.match(`${scope}__share/img${i}`);
      await cache.delete(`${scope}__share/img${i}`);
      if (r) imgs.push(new File([await r.blob()], meta.images[i].name, { type: meta.images[i].type }));
    }
    const words = [meta.url, meta.text].filter(Boolean).join(' ');
    if (!fileRes && (imgs.length || isSocialLink(words))) return await sharedToClip(isSocialLink(words) ? words : '', imgs);
    importJob = importJob && importJob.running ? importJob : null;
    if (fileRes) {
      const blob = await fileRes.blob();
      const file = new File([blob], meta.file.name || 'condiviso.pdf', { type: meta.file.type || 'application/pdf' });
      importDraft.src = 'pdf';
      importDraft.pdf = await openPdf(file);
      return 'pdf';
    }
    const body = [meta.text, meta.url && !String(meta.text || '').includes(meta.url) ? meta.url : ''].filter(Boolean).join('\n\n').trim();
    if (!body) return false;
    importDraft.src = 'text';
    importDraft.text = importDraft.text ? `${importDraft.text}\n\n${body}` : body;
    if (meta.title && !importDraft.title) importDraft.title = meta.title;
    return 'text';
  } catch (err) {
    toast('Non riesco a leggere il file condiviso: ' + err.message, 'err');
    return false;
  }
}

/* ---------------------------------------------------------------------
   App installabile (PWA) e condivisione verso il Notebook
   --------------------------------------------------------------------- */
let installPrompt = null;
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true || !!NATIVE;

function installInfoText() {
  if (NATIVE) return 'Stai usando l’app Android: funziona anche offline per leggere e ripassare; AI e sincronizzazione richiedono internet. Le impostazioni dell’app sono qui sopra, in App Android.';
  if (isStandalone()) return 'Stai usando l’app installata. Funziona anche offline per leggere e ripassare; AI e sincronizzazione richiedono internet.';
  if (installPrompt) return 'Installala per aprirla dall’icona come un’app, usarla offline e condividerci testo dalle altre app.';
  return 'Su Android: apri il menu ⋮ di Chrome e scegli “Installa app” o “Aggiungi a schermata Home”.';
}

function setupPwa() {
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    navigator.serviceWorker.register('sw.js').catch(() => { /* senza service worker l’app funziona comunque online */ });
  }
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    installPrompt = e;
    const btn = $('[data-act="install"]');
    if (btn) btn.hidden = false;
    const info = $('#installInfo');
    if (info) info.textContent = installInfoText();
  });
  window.addEventListener('appinstalled', () => { installPrompt = null; toast('App installata'); });
}

// Testo condiviso da un’altra app (menu Condividi di Android) → modulo Importa
function takeSharedText() {
  const q = new URLSearchParams(location.search);
  if (!q.has('text') && !q.has('title') && !q.has('url')) return false;
  const title = (q.get('title') || '').trim();
  const text = (q.get('text') || '').trim();
  const url = (q.get('url') || '').trim();
  const body = [text, url && !text.includes(url) ? url : ''].filter(Boolean).join('\n\n');
  history.replaceState(null, '', location.pathname + '#/import');
  if (!body) return false;
  if (isSocialLink(body)) { sharedClipLink = body; return 'clip-link'; }
  importJob = importJob && importJob.running ? importJob : null;
  importDraft.src = 'text';
  importDraft.text = importDraft.text ? `${importDraft.text}\n\n${body}` : body;
  if (title && !importDraft.title) importDraft.title = title;
  return true;
}

/* ---------------------------------------------------------------------
   Avvio
   --------------------------------------------------------------------- */
/* ---------- Pagina "Altro" ---------- */
const MORE_ITEMS = [
  ['resume', 'Riprendi', 'Torna all’ultima sezione che stavi studiando, nella stessa scheda e allo stesso punto'],
  ['recenti', 'Cronologia sezioni', 'Le sezioni aperte e modificate più di recente, con orario, cartella e riconoscimento doppioni'],
  ['misto', 'Sessione mista (Interleaving)', 'Mescola Cloze, Flashcard e Parole chiave di argomenti diversi per allenare la discriminazione'],
  ['quiz', 'Allenamento', 'Tutti i quiz, Occludi, Etichette, Cloze, Mappe e simulazioni in un unico posto'],
  ['scioltezza', 'Scioltezza all’orale', 'Rispondi a voce: partenza, pause lunghe, intercalari e velocità, con il riascolto e i progressi'],
  ['conn', 'Afferenze & Efferenze', 'Strutture neuroanatomiche: smistamento IN/OUT, richiamo a memoria, coppie inverse e collegamento ai ripassi'],
  ['vie', 'Vie nervose', 'Le schede delle vie da completare a memoria: tappe, sinapsi e percorso a frecce'],
  ['pad', 'Blocco note', 'Tutte le pagine scritte a mano (blocco note e fogli nei PDF), divise per cartelle'],
  ['fs', 'Schermo intero', 'Nasconde le barre del tablet, in alto e in basso'],
  ['split', 'Affianca', 'Una sezione o un PDF di fianco, per confrontare due cose'],
  ['suoni', 'Suoni per studiare', 'Rumore marrone, rosa, bianco, pioggia, onde, ventilatore, o un video di YouTube, mentre studi'],
  ['pausa', 'Pausa: Sudoku', 'Cinque minuti per staccare; il tempo qui non conta come studio'],
  ['doppioni', 'Trova i doppioni', 'Sezioni doppie da unire (anche scritte con parole diverse) e frasi ripetute dentro le sezioni'],
  ['search', 'Cerca ovunque', 'Appunti, flashcard, testo dei PDF, glossario, note cliniche'],
  ['studyhub', 'StudyHub', 'Il tuo planner, aperto qui accanto senza lasciare il Notebook'],
  ['calendar', 'Calendario', 'Ripassi in programma, tempo di studio, punti deboli'],
  ['clinic', 'Note cliniche', 'Quadri clinici di tutte le materie, per sintomo'],
  ['examq', 'Domande d’esame', 'Le domande uscite agli esami, anche da Excel: frequenza, docenti, allenamento'],
  ['cases', 'Casi clinici', 'I casi visti a lezione e in tirocinio, con foto, PDF e modalità Risolvi'],
  ['papers', 'Articoli', 'La tua bibliografia: dal DOI o dal PDF, con tag, stato di lettura e sintesi'],
  ['raccolta', 'Raccolta', 'Schemi, reel e post salvati da Instagram e i tuoi screenshot, collegati con i tag'],
  ['viva', 'Interrogazione', 'Il professore (l’AI) ti fa domande dai tuoi appunti e valuta le risposte a voce'],
  ['ask', 'Chiedi alle tue fonti', 'Una domanda: la risposta viene solo dai tuoi appunti e PDF, con il rimando alla fonte'],
  ['inbox', 'Da sistemare', 'Gli appunti presi al volo con ⚡, da mettere nella sezione giusta'],
  ['cinque', 'Solo 5 minuti', 'Quando è difficile cominciare: una cosa piccola, poi puoi fermarti'],
  ['ascolta', 'Ascolto a occhi chiusi', 'Le flashcard lette a voce: rispondi a mente, anche sdraiata'],
  ['focus', 'Sessione a fuoco', 'Un obiettivo e un timer: il menu sparisce e i promemoria aspettano la pausa'],
  ['formato', 'Formato degli appunti', 'Le tue regole per l’AI e il controllo delle sezioni non ancora schematiche'],
  ['graph', 'Mappa dei collegamenti', 'Una materia a colpo d’occhio: sezioni, lezioni e domande d’esame, colorate per quanto sei pronta'],
  ['scores', 'Score clinici', 'CHA₂DS₂-VASc, Wells, CURB-65, qSOFA, NEWS2, Glasgow, Child-Pugh, MELD'],
  ['micro', 'Microbiologia', 'Una scheda per ogni microrganismo, con foto e video'],
  ['pharma', 'Farmacologia', 'Una scheda per farmaco, per classe, con la tabella di confronto'],
  ['anat', 'Atlante di anatomia', 'Le tavole e le immagini di anatomia che usi di più, con etichette, tag e collegamenti'],
  ['atlas', 'Atlante diagnostico', 'ECG, emogas, Rx torace e altre immagini da imparare a leggere'],
  ['diary', 'Diario di tirocinio', 'Giornate, reparti, tutor e procedure sommate'],
  ['lab', 'Medicina di laboratorio', 'Esami con range, cause e uso diagnostico; referti, calcoli e allenamento'],
  ['semei', 'Semeiotica', 'Manovre, segni e punti di repere, clinica e chirurgica, con foto e video'],
  ['incomplete', 'Da completare', 'Sezioni, casi e note che hai segnato come incompleti'],
  ['glossary', 'Glossario', 'Parole particolari e il loro significato'],
  ['tag', 'Tag', 'Appunti e flashcard per etichetta'],
  ['links', 'Link utili', 'I siti che usi per studiare'],
  ['guide', 'Guida', 'Come funziona ogni parte dell’app'],
  ['settings', 'Impostazioni', 'AI, sincronizzazione, lettura, backup']
];
function viewMore() {
  const zPct = Math.round((+S().uiScale || 1.12) * 100);
  setView(`
    <header class="page-head"><h1>Altro</h1>
      <div class="more-tools">
        <span class="ui-zoom-pill" role="group" aria-label="Zoom dell’app">
          <button class="btn sm ghost" type="button" data-mz-ui="-" aria-label="Riduci testo e interfaccia">A−</button>
          <button class="btn sm ghost" type="button" data-mz-ui="0" data-ui-scale-val title="Ripristina zoom predefinito">${zPct}%</button>
          <button class="btn sm ghost" type="button" data-mz-ui="+" aria-label="Ingrandisci testo e interfaccia">A+</button>
        </span>
        <label class="check blue-quick"><input type="checkbox" id="blueQuick" ${document.documentElement.classList.contains('bluelight') ? 'checked' : ''}><span>Filtro luce blu</span></label>
        <label class="check blue-quick"><input type="checkbox" id="essQuick" ${S().essentialMode ? 'checked' : ''}><span>⚡ Modalità essenziale</span></label>
      </div>
    </header>
    <div class="tile-grid wide-grid">
      ${MORE_ITEMS.map(([k, label, sub]) => `
        <a class="tile wide" href="#/${k}">
          <span class="tile-ic app-ic" style="--h:${hueOf(k + 'x')}">${ICONS[k]}</span>
          <span class="tile-text"><span class="tile-name">${label}</span><span class="tile-sub">${sub}</span></span>
        </a>`).join('')}
    </div>`);
  $('#blueQuick').addEventListener('change', e => { S().blueOn = e.target.checked; S().blueAuto = false; Settings.save(); applyBlueLight(); });
  $('#essQuick')?.addEventListener('change', e => EssentialMode.set(e.target.checked));
  $$('[data-mz-ui]').forEach(b => b.addEventListener('click', () => {
    const cur = +S().uiScale || 1.12;
    setUiScale(b.dataset.mzUi === '+' ? cur + 0.05 : b.dataset.mzUi === '-' ? cur - 0.05 : 1.1);
  }));
}

/* ---------- Link utili come icone ---------- */
const linksOnly = () => state.links.filter(l => !l.kind);
let linksEditing = false;
const faviconUrl = url => { const h = linkHost(url); return h && /\./.test(h) ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(h)}&sz=64` : ''; };
function linkTile(l) {
  const first = [...(l.title || '?').trim()][0] || '?';
  const fav = faviconUrl(l.url);
  return `
    <a class="tile" href="${esc(safeUrl(l.url))}" target="_blank" rel="noopener noreferrer" data-id="${l.id}" title="${esc(l.note || linkHost(l.url))}">
      <span class="tile-ic" style="--h:${hueOf(l.id)}">
        <span class="tile-letter">${esc(first.toUpperCase())}</span>
        ${fav ? `<img class="tile-fav" alt="" referrerpolicy="no-referrer" src="${esc(fav)}">` : ''}
        <span class="tile-edit" aria-hidden="true">✎</span>
      </span>
      <span class="tile-name">${esc(l.title)}</span>
    </a>`;
}

/* =====================================================================
   v3.23: tempo di studio sommato tra i dispositivi, voce di Google
   (Gemini), filtro luce blu, tastiera del telefono
   ===================================================================== */

/* ---------- Tastiera del telefono: il menu in basso si nasconde ---------- */
function watchKeyboard() {
  const vv = window.visualViewport;
  if (!vv) return;
  let base = window.innerHeight;
  const check = () => {
    const typing = isTyping() || document.activeElement?.isContentEditable;
    const open = typing && vv.height < base - 120;
    document.documentElement.classList.toggle('kb-open', open);
    if (!typing) base = Math.max(base, window.innerHeight);
  };
  vv.addEventListener('resize', check);
  window.addEventListener('focusin', () => setTimeout(check, 350));
  window.addEventListener('focusout', () => setTimeout(check, 200));
  window.addEventListener('orientationchange', () => { setTimeout(() => { base = window.innerHeight; check(); }, 500); });
}

// v4.42: dentro Affianca gira l’app completa (PDF, sezioni con tutte le schede e funzioni,
// mappe, atlanti, quiz, flashcard, clinica…) con navigazione autonoma e sincronizzazione live
function initEmbed() {
  document.body.classList.add('embed');
  // v5.04: aperto da un collegamento a un paragrafo
  try {
    const qh = new URLSearchParams(location.search).get('h');
    const m0 = location.hash.match(/^#\/sec\/([^/]+)/);
    if (qh && m0) XrefJump.set(m0[1], qh);
  } catch { /* niente */ }
  const toParent = msg => { try { parent.postMessage(msg, location.origin); } catch { /* niente */ } };
  const describeHash = hash => {
    const h = decodeURIComponent(String(hash || '').replace(/^#\/?/, '')) || 'notebooks';
    const [p0, p1, p2] = h.split('/');
    if (p0 === 'pdf') {
      const p = pdfById(p1);
      return { kind: 'PDF', title: p ? p.name : 'PDF' };
    }
    if (p0 === 'sec') {
      const s = secById(p1);
      const nb = s && nbById(s.notebookId);
      const modeNames = { cloze: 'Cloze', read: 'Leggi', map: 'Mappe', html: 'Mappe HTML', papers: 'Articoli', blank: 'Pagina bianca', oral: 'Orale', quiz: 'Domande', dquiz: 'Quiz', cards: 'Flashcard', video: 'Video', audio: 'Audio', edit: 'Modifica', case: 'Risolvi', addon: 'Nuove aggiunte' };
      const where = [nb?.name, s ? groupPathText(s) : '', modeNames[p2] || ''].filter(Boolean).join(' · ');
      return { kind: where || 'Sezione', title: s ? s.title : 'Sezione' };
    }
    if (p0 === 'nb') {
      const n = nbById(p1);
      const g = n && p2 ? groupsOf(n).find(x => x.id === p2) : null;
      return { kind: g ? n.name : 'Notebook', title: g ? g.name : (n ? n.name : 'Notebook') };
    }
    const labels = {
      notebooks: 'Notebook', recenti: 'Sezioni recenti', misto: 'Sessione mista', quiz: 'Allenamento', conn: 'Afferenze & Efferenze', vie: 'Vie nervose', cards: 'Flashcard', deck: 'Flashcard', study: 'Studio flashcard', card: 'Flashcard',
      review: 'Ripasso', pdfs: 'Libreria PDF', anat: 'Atlante di anatomia', atlas: 'Atlante diagnostico',
      clinic: 'Note cliniche', examq: 'Domande d’esame', cases: 'Casi clinici', lab: 'Laboratorio',
      semei: 'Semeiotica', pharma: 'Farmacologia', micro: 'Microbiologia', diary: 'Diario di tirocinio',
      glossary: 'Glossario', papers: 'Articoli', raccolta: 'Raccolta', pad: 'Blocco note',
      calendar: 'Calendario', search: 'Cerca', viva: 'Interrogazione', dquiz: 'Quiz discriminazione',
      exam: 'Simulazione', scores: 'Score clinici', incomplete: 'Da completare', ask: 'Chiedi alle fonti',
      graph: 'Mappa collegamenti', inbox: 'Da sistemare', scaletta: 'Scaletta', presenta: 'Presentazione'
    };
    return { kind: 'Affianca', title: labels[p0] || 'Notebook' };
  };
  window._embedNotify = () => {
    const info = describeHash(location.hash);
    toParent({ nbEmbed: 'state', hash: location.hash || '#/notebooks', kind: info.kind, title: info.title });
  };
  // Solo le azioni di shell esterna (StudyHub, Affianca, Schermo intero) non si annidano dentro il pannello
  const OUTER_ONLY = new Set(['split', 'studyhub', 'fs', 'focus', 'resume', 'cinque']);
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href^="#/"]');
    if (!a) return;
    const href = a.getAttribute('href') || '';
    const head = href.replace(/^#\/?/, '').split('/')[0];
    if (!OUTER_ONLY.has(head)) return;
    e.preventDefault();
    e.stopPropagation();
    if (head === 'studyhub') toParent({ nbEmbed: 'nav', hash: href });
  }, true);
  window.addEventListener('message', e => {
    if (e.origin !== location.origin || !e.data) return;
    if (e.data.nbEmbed === 'go' && typeof e.data.hash === 'string') {
      const mh = e.data.hash.match(/^#\/sec\/([^/]+)/);
      if (mh) XrefJump.set(mh[1], e.data.h || '');
      if (location.hash === e.data.hash) route();
      else location.hash = e.data.hash;
    } else if (e.data.nbEmbed === 'back') {
      history.back();
    } else if (e.data.nbEmbed === 'insert-img' && typeof window._openEditorInsertImg === 'function') {
      window._openEditorInsertImg(e.data.secId, e.data.imgId, e.data.caption || '');
    }
  });
  window.addEventListener('storage', e => {
    if (e.key === Settings.KEY) { Settings.load(); applyTheme(); applyBlueLight(); }
  });
}
async function init() {
  Settings.load();
  applyTheme();
  Live.init();
  watchScrollRows();
  if (EMBED) initEmbed();
  // v5.04: un collegamento a un’altra sezione si apre in Affianca, sul paragrafo giusto
  document.addEventListener('click', e => {
    const x = e.target.closest && e.target.closest('a.xref');
    if (!x || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const id = (x.getAttribute('href') || '').match(/#\/sec\/([^/?]+)/)?.[1];
    if (!id) return;
    const h = x.dataset.h || '';
    if (EMBED) {
      // nel pannello si va avanti lì dentro
      XrefJump.set(id, h);
      if (location.hash.startsWith(`#/sec/${id}/read`) || location.hash === `#/sec/${id}`) { e.preventDefault(); XrefJump.run(id); }
      return;
    }
    if (x.closest('.split-dock')) return;
    e.preventDefault();
    e.stopPropagation();
    Split.show({ kind: 'sec', id, h });
  }, true);
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => { if (S().theme === 'auto') applyTheme(); });
  try {
    await DB.open();
    // v4.72: le parti dell’archivio si leggono insieme, non una dopo l’altra (avvio più veloce)
    [state.notebooks, state.sections, state.cards, state.images, state.links, state.pdfs] = await Promise.all(['notebooks', 'sections', 'cards', 'images', 'links', 'pdfs'].map(k => DB.all(k)));
    await loadLocalPdfIds();
    await ensureDefaultLinks();
  } catch (err) {
    setView(`<div class="empty"><p>Non riesco ad aprire l’archivio del browser: ${esc(err.message || err)}. In navigazione privata potrebbe non essere disponibile.</p></div>`);
    return;
  }
  // Chiede al browser di non cancellare i dati quando lo spazio scarseggia
  if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
  // I notebook della v1 non avevano la data di modifica: serve alla sincronizzazione
  const fix = state.notebooks.filter(n => !n.updated);
  if (fix.length) { fix.forEach(n => { n.updated = n.created || Date.now(); }); await DB.bulkPut('notebooks', fix); }
  if (!EMBED) await Bridge.prune();
  // v5.21: lo stato delle mappe HTML salvato solo qui dalle versioni di prima va nella sincronizzazione
  if (!EMBED && typeof HmStore !== 'undefined') HmStore.migrate().catch(() => {});
  // v5.31: toglie o rimappa automaticamente eventuali sezioni archiviate rimaste nelle domande d’esame
  if (!EMBED && typeof pruneArchivedExamQSecs === 'function') {
    pruneArchivedExamQSecs().then(r => {
      if (r && r.questions) toast(`Domande d’esame pulite: rimosse/aggiornate le sezioni archiviate su ${r.questions} ${r.questions === 1 ? 'argomento' : 'argomenti'}`);
    }).catch(() => {});
  }
  updateBadge();
  window.addEventListener('hashchange', route);
  // dentro Affianca: app completa con tutte le funzioni (PDF, sezioni, mappe, quiz, atlanti, flashcard…)
  // Copia rapida sugli schemi ASCII (funziona sia nella pagina principale sia in Affianca)
  document.addEventListener('click', async e => {
    const cp = e.target.closest('[data-ascii-copy]');
    if (!cp) return;
    const code = cp.closest('.ascii-wrap')?.querySelector('pre code')?.textContent || '';
    if (!code) return;
    try { await navigator.clipboard.writeText(code); toast('Schema ASCII copiato'); }
    catch { toast('Impossibile copiare negli appunti', 'err'); }
  });
  if (EMBED) {
    $('#view').addEventListener('click', e => {
      const a = e.target.closest('a[href^="#/card/"]');
      if (a) state.cardReturn = location.hash;
      const img = e.target.closest('img.nb-img');
      if (img && !img.closest('.io, .wy-b') && img.dataset.state === 'ok') {
        const m = location.hash.match(/^#\/sec\/([^/]+)/);
        const sec = m ? secById(m[1]) : null;
        const nb = sec && nbById(sec.notebookId);
        if (nb && (nb.kind === 'anat' || nb.kind === 'atlas') && typeof openAtlasViewer === 'function') {
          const slides = atlasSlidesFrom([sec]);
          const startIdx = Math.max(0, slides.findIndex(sl => sl.imgId === img.dataset.img));
          if (slides.length) { openAtlasViewer({ kind: nb.kind, items: slides, startIdx, onChanged: () => route() }); return; }
        }
        openLightbox(img.dataset.img, sec ? { notebookId: sec.notebookId, sectionId: sec.id } : null);
      }
    });
    document.addEventListener('focusin', e => { if (e.target.tagName === 'TEXTAREA') e.target.dataset.touched = '1'; });
    const obs2 = new MutationObserver(list => list.forEach(m => m.addedNodes.forEach(n => { if (n.nodeType === 1) { hydrateImages(n); hydrateHtmlBlocks(n); } })));
    obs2.observe($('#view'), { childList: true, subtree: true });
    obs2.observe($('#modalRoot'), { childList: true, subtree: true });
    window.addEventListener('nb-live', e => {
      // Se la sezione o le flashcard visibili sono state modificate nell’altra finestra, aggiorna senza disturbare chi sta scrivendo
      if (isTyping() || document.activeElement?.isContentEditable || $('#modalRoot').children.length) return;
      const st = e.detail?.store;
      const ids = e.detail?.ids || [];
      if (st === 'images') rehydrateMissing();
      if (st === 'sections') {
        const m = location.hash.match(/^#\/sec\/([^/]+)(?:\/([^/]+))?/);
        if (m && ids.includes(m[1]) && m[2] !== 'edit') { const y = window.scrollY; route(); window.scrollTo(0, y); }
      }
    });
    Nav.init();
    SelGesture.init();
    PNote.init();
    initHelp();
    applyAnkiSettings();
    applyBlueLight();
    route();
    try { parent.postMessage({ nbEmbed: 'ready', hash: location.hash || '#/notebooks' }, location.origin); } catch { /* niente */ }
    if (typeof window._embedNotify === 'function') window._embedNotify();
    return;
  }
  // Ricorda da dove apri una flashcard, per tornarci dopo averla modificata
  $('#view').addEventListener('click', e => {
    const a = e.target.closest('a[href^="#/card/"]');
    if (a) state.cardReturn = location.hash;
    const img = e.target.closest('img.nb-img');
    // v5.06: se il clic ha già aperto qualcosa (per esempio il visore dell’Atlante), non lo copro
    if (e.defaultPrevented || $('#modalRoot').children.length) return;
    if (img && !img.closest('.io') && img.dataset.state === 'ok') {
      // sulla pagina di una sezione che contiene l’immagine vale quella sezione
      const here = currentSectionContext();
      const hereHas = here && ((secById(here.sectionId) || {}).md || '').includes(`(img:${img.dataset.img})`);
      const ctx = hereHas ? here : secOfImage(img.dataset.img);
      const sec = ctx && secById(ctx.sectionId);
      const nb = sec && nbById(sec.notebookId);
      if (!hereHas && nb && (nb.kind === 'anat' || nb.kind === 'atlas') && typeof openAtlasViewer === 'function') {
        const slides = atlasSlidesFrom([sec]);
        const startIdx = Math.max(0, slides.findIndex(sl => sl.imgId === img.dataset.img));
        if (slides.length) { openAtlasViewer({ kind: nb.kind, items: slides, startIdx, onChanged: () => route() }); return; }
      }
      openLightbox(img.dataset.img);
    }
  });
  document.addEventListener('focusin', e => { if (e.target.tagName === 'TEXTAREA') e.target.dataset.touched = '1'; });
  // Mostra le immagini appena compaiono nella pagina o nelle finestre
  const obs = new MutationObserver(list => list.forEach(m => m.addedNodes.forEach(n => { if (n.nodeType === 1) { hydrateImages(n); hydrateHtmlBlocks(n); } })));
  obs.observe($('#view'), { childList: true, subtree: true });
  obs.observe($('#modalRoot'), { childList: true, subtree: true });
  // StudyHub conferma la ricezione scrivendo nel localStorage condiviso
  window.addEventListener('storage', e => { if (e.key === Bridge.ACK) Bridge.prune(); });
  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState === 'visible') {
      Bridge.prune();
      updateBadge();
      // v5.02: quando riapri l’app (anche dopo poco) prende subito le modifiche degli altri dispositivi
      if (Sync.configured() && Date.now() - (Sync.meta().lastSync || 0) > 15000) Sync.run({ silent: true });
    } else {
      await Resume.flushSync(true);
      if (Sync.timer) Sync.run({ silent: true }); // modifiche in sospeso: prova a inviarle subito
    }
  });
  window.addEventListener('nb-live', e => {
    if (e.detail?.store === 'images') rehydrateMissing();
    if (e.detail?.store === 'links') {
      NavPins.syncFromState();
      Resume.syncFromState();
      if (typeof RecentSecs !== 'undefined') RecentSecs.syncFromState();
    }
    // Se modifichi o evidenzi una sezione dentro Affianca mentre è aperta anche qui, aggiorna al volo
    if (e.detail?.store === 'sections' && !isTyping() && !document.activeElement?.isContentEditable && !$('#modalRoot').children.length) {
      const m = location.hash.match(/^#\/sec\/([^/]+)(?:\/([^/]+))?/);
      if (m && (e.detail.ids || []).includes(m[1]) && m[2] !== 'edit') {
        const y = pageScrollY();
        route();
        pageScrollTo(y);
      }
    }
  });
  window.addEventListener('online', () => { if (Sync.configured()) Sync.schedule(1000); });
  setupPwa();
  PullSync.init();
  UpdateBar.init();
  setTimeout(() => FileCheck.check(), 2500);
  ShDock.init();
  Nav.init();
  SelGesture.init();
  NavHide.init();
  NavPins.init();
  NavVis.init();
  NavTheme.init();
  EssentialMode.init();
  CmdPalette.init();
  FullScreen.init();
  setupFileLaunch();
  Resume.init();
  RecentSecs.init();
  Pad.init();
  Split.init();
  if (typeof OutlineDock !== 'undefined') OutlineDock.init();
  CardReminder.init();
  Focus.init();
  Capture.init();
  LessonJobs.init();
  // Comunicazione con il pannello Affianca (pronto, stato navigazione e apertura nella pagina principale)
  window.addEventListener('message', e => {
    if (e.origin !== location.origin || !e.data || !e.data.nbEmbed) return;
    if (e.data.nbEmbed === 'nav' && typeof e.data.hash === 'string') go(e.data.hash);
    else if (e.data.nbEmbed === 'ready') {
      Split.frameReady = true;
      if (typeof e.data.hash === 'string') Split.frameHash = e.data.hash;
    } else if (e.data.nbEmbed === 'state') {
      Split.onFrameState(e.data);
    } else if (e.data.nbEmbed === 'insert-img' && typeof window._openEditorInsertImg === 'function') {
      window._openEditorInsertImg(e.data.secId, e.data.imgId, e.data.caption || '');
    }
  });
  PNote.init();
  initHelp();
  DataGuard.protect();
  applyAnkiSettings();
  // il vecchio “Atlante” diventa “Atlante diagnostico”
  const oldAtlas = state.notebooks.find(n => n.kind === 'atlas' && n.name === 'Atlante');
  if (oldAtlas) { oldAtlas.name = 'Atlante diagnostico'; saveNotebook(oldAtlas); }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-guard="later"]');
    if (!b) return;
    try { localStorage.setItem(DataGuard.KEY_SNOOZE, String(Date.now() + 7 * 86400000)); } catch { /* niente */ }
    b.closest('.guard-banner')?.remove();
  });
  setTimeout(showChangesIfNew, 900);
  setTimeout(pruneAudio, 8000);
  Tracker.start();
  applyBlueLight();
  watchKeyboard();
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && statsPushTimer) pushStatsNow(); });
  // v5.20: nell’app Android quello che arriva da Condividi o Apri con passa di qui
  if (NativeApp.on) { try { await NativeApp.stageShare(30000); } catch (err) { toast(`Non riesco a leggere quello che hai condiviso: ${err.message || err}`, 'err'); } }
  const shared = await takeShared();
  route();
  sharedToast(shared);
  if (NativeApp.on) NativeApp.start();
  if (Sync.configured()) Sync.run({ silent: true });
}
// quello che arriva da Condividi (sito installato o app Android): Importa o Raccolta
async function takeShared() {
  const sharedFile = await takeSharedFile();
  let shared = sharedFile || takeSharedText();
  // il link di un post condiviso dall’app (senza file): lo salvo nella Raccolta
  if (shared === 'clip-link') {
    shared = await sharedToClip(sharedClipLink, []);
  }
  return shared;
}
function sharedToast(shared) {
  if (shared === 'pdf') toast('PDF ricevuto: scegli il notebook e le pagine');
  else if (shared === 'clip') toast('Salvato nella Raccolta: aggiungi un tag con la materia o l’argomento');
  else if (shared === 'clip-old') toast('L’avevi già salvato: eccolo');
  else if (shared === 'clip-err') { /* il messaggio c’è già */ }
  else if (shared) toast('Testo ricevuto: scegli il notebook e crea le sezioni');
}

/* ---------------------------------------------------------------------
   v5.02: tira giù la pagina per sincronizzare
   Nella home, nella pagina di un notebook e nel Ripasso: con la pagina in
   cima, trascina in giù e rilascia quando la freccia diventa ⟳.
   --------------------------------------------------------------------- */
const PullSync = {
  MAX: 110, GO: 72,
  el: null, y0: 0, x0: 0, dy: 0, on: false, busy: false,
  here() {
    const h = decodeURIComponent(location.hash.replace(/^#\/?/, '')) || 'notebooks';
    const [p0, p1] = h.split('/');
    return (p0 === 'notebooks' && !p1) || (p0 === 'nb' && !!p1) || (p0 === 'review' && !p1);
  },
  blocked(t) {
    if ($('#modalRoot').children.length || document.querySelector('.overlay')) return true;
    // dentro un riquadro che scorre e non è in cima, il gesto è suo
    for (let el = t; el && el !== document.body; el = el.parentElement) {
      if (el.matches && el.matches('input, textarea, select, [contenteditable="true"], canvas')) return true;
      if (el.scrollTop > 0) return true;
    }
    return false;
  },
  paint() {
    const k = Math.min(1, this.dy / this.GO);
    this.el.hidden = false;
    this.el.style.transform = `translate(-50%, ${Math.round(Math.min(this.dy, this.MAX) * 0.7) - 46}px)`;
    this.el.style.opacity = String(Math.min(1, 0.25 + k));
    this.el.classList.toggle('ready', k >= 1);
    this.el.querySelector('.ps-ic').style.transform = this.busy ? '' : `rotate(${Math.round(k * 180)}deg)`;
  },
  hide() {
    this.el.classList.remove('ready', 'spin');
    if (!this.busy) this.el.querySelector('.ps-ic').textContent = '↓';
    this.el.style.transform = 'translate(-50%, -46px)';
    this.el.style.opacity = '0';
    setTimeout(() => { if (!this.on && !this.busy) this.el.hidden = true; }, 250);
  },
  async fire() {
    if (!Sync.configured()) { this.hide(); toast('Configura prima la sincronizzazione in Impostazioni', 'err'); return; }
    this.busy = true;
    this.dy = this.GO;
    this.paint();
    this.el.classList.add('spin');
    this.el.querySelector('.ps-ic').textContent = '⟳';
    this.el.setAttribute('aria-label', 'Sincronizzazione in corso');
    try {
      // se ne sta già girando una, aspetto che finisca e ne faccio un’altra subito
      let tries = 0;
      while (Sync.busy && tries++ < 300) await new Promise(r => setTimeout(r, 200));
      await Sync.run();
    } finally {
      this.busy = false;
      this.el.removeAttribute('aria-label');
      this.hide();
    }
  },
  init() {
    if (this.el || EMBED) return;
    this.el = document.createElement('div');
    this.el.className = 'pull-sync';
    this.el.hidden = true;
    this.el.setAttribute('role', 'status');
    this.el.innerHTML = '<span class="ps-ic" aria-hidden="true">↓</span>';
    document.body.append(this.el);
    const onRoute = () => document.documentElement.classList.toggle('ptr-here', this.here());
    window.addEventListener('hashchange', onRoute);
    onRoute();
    document.addEventListener('touchstart', e => {
      this.on = false;
      if (this.busy || e.touches.length !== 1 || Split.isOpen() || pageScrollY() > 0 || !this.here() || this.blocked(e.target)) return;
      this.on = true;
      this.y0 = e.touches[0].clientY;
      this.x0 = e.touches[0].clientX;
      this.dy = 0;
    }, { passive: true });
    document.addEventListener('touchmove', e => {
      if (!this.on) return;
      const t = e.touches[0];
      const dy = t.clientY - this.y0, dx = Math.abs(t.clientX - this.x0);
      // uno scorrimento in orizzontale o verso l’alto non è il gesto
      if (Split.isOpen() || pageScrollY() > 0 || (this.dy < 10 && dx > dy)) { this.on = false; this.dy = 0; this.hide(); return; }
      this.dy = Math.max(0, dy * 0.6);
      if (this.dy > 4) this.paint();
    }, { passive: true });
    const end = () => {
      if (!this.on) return;
      this.on = false;
      if (this.dy >= this.GO) this.fire();
      else this.hide();
      this.dy = 0;
    };
    document.addEventListener('touchend', end, { passive: true });
    document.addEventListener('touchcancel', () => { this.on = false; this.dy = 0; this.hide(); }, { passive: true });
  }
};

/* ---------- Protezione dell’archivio, su richiesta ---------- */
async function askPersist() {
  if (!navigator.storage || !navigator.storage.persist) { toast('Questo browser non permette di proteggere l’archivio: tieni attivo Drive o fai un backup ogni tanto', 'err'); return false; }
  let ok = false;
  try { ok = (await navigator.storage.persisted()) || (await navigator.storage.persist()); } catch { ok = false; }
  if (ok) toast('Archivio protetto: il browser non lo cancellerà per fare spazio');
  else toast('Il browser per ora non lo concede: di solito lo fa quando installi l’app sulla schermata Home o la usi spesso. Intanto tieni attivo Drive o fai un backup', 'err');
  return ok;
}

/* ---------- Protezione dei dati e promemoria del backup ---------- */
const DataGuard = {
  KEY_BK: 'nb-last-backup',
  KEY_SNOOZE: 'nb-backup-snooze',
  lastBackup() { return +localStorage.getItem(this.KEY_BK) || 0; },
  markBackup() { try { localStorage.setItem(this.KEY_BK, String(Date.now())); } catch { /* niente */ } },
  async protect() {
    // chiedo al browser di non cancellare mai l’archivio dell’app quando manca spazio
    try { if (navigator.storage && navigator.storage.persist && !(await navigator.storage.persisted())) await navigator.storage.persist(); } catch { /* non tutti i browser */ }
  },
  async status() {
    const out = { persisted: null, usage: 0, quota: 0 };
    try { if (navigator.storage?.persisted) out.persisted = await navigator.storage.persisted(); } catch { /* niente */ }
    // v5.20: nell’app Android i dati stanno dentro l’app e Android non li cancella per fare spazio
    if (NATIVE) out.persisted = true;
    try { if (navigator.storage?.estimate) { const e = await navigator.storage.estimate(); out.usage = e.usage || 0; out.quota = e.quota || 0; } } catch { /* niente */ }
    return out;
  },
  // cosa dire nella pagina dei notebook: nulla, se è tutto a posto
  reminder() {
    if (!state.sections.length || state.sections.length < 5) return null;
    if (Date.now() < (+localStorage.getItem(this.KEY_SNOOZE) || 0)) return null;
    const day = 86400000;
    if (Sync.configured()) {
      const last = Sync.meta().lastSync || 0;
      if (Date.now() - last > 3 * day) return { kind: 'sync', days: last ? Math.floor((Date.now() - last) / day) : null };
      return null;
    }
    const bk = this.lastBackup();
    if (!bk || Date.now() - bk > 14 * day) return { kind: 'backup', days: bk ? Math.floor((Date.now() - bk) / day) : null };
    return null;
  },
  bannerHtml() {
    const r = this.reminder();
    if (!r) return '';
    const txt = r.kind === 'sync'
      ? `Drive non si sincronizza ${r.days === null ? 'da quando l’hai configurato' : `da ${r.days} giorni`}: i dati nuovi sono solo su questo dispositivo.`
      : `${r.days === null ? 'Non hai ancora fatto un backup' : `L’ultimo backup è di ${r.days} giorni fa`}: se perdi il dispositivo, perdi gli appunti.`;
    return `<div class="guard-banner" role="status"><span>${txt}</span><span class="inline">
      <a class="btn sm primary" href="#/settings" data-guard="go">${r.kind === 'sync' ? 'Controlla Drive' : 'Fai il backup'}</a>
      <button class="btn sm ghost" type="button" data-guard="later">Più tardi</button></span></div>`;
  },
  bind(root) {
    const b = root.querySelector('[data-guard="later"]');
    if (b) b.addEventListener('click', () => { try { localStorage.setItem(this.KEY_SNOOZE, String(Date.now() + 7 * 86400000)); } catch { /* niente */ } b.closest('.guard-banner').remove(); });
  }
};

/* ---------- Novità dopo ogni aggiornamento ---------- */
const CHANGES = [
  { v: "5.43", title: "Afferenze & Efferenze in Allenamento (IN/OUT, Coppie inverse) collegate ai Ripassi", html: `      <ul>
        <li><strong>⇄ Nuovo modulo Afferenze &amp; Efferenze</strong> (in <em>Allenamento</em> e <em>Altro</em>): scheda visiva a 3 colonne (<code>← IN · Struttura · OUT →</code>) con fascio, segno (<code>+</code>/<code>−</code>/<code>±</code>), neurotrasmettitore e ruolo funzionale.</li>
        <li><strong>Tre allenamenti anti-inversione</strong>: <em>Smistamento IN/OUT</em> con distrattori plausibili (e fasci nascosti fino alla risposta), <em>Richiamo a memoria</em> a colonne vuote con SRS e <em>Coppie inverse (“Chi proietta a chi?”)</em> focalizzato sulle coppie che inverti più spesso.</li>
        <li><strong>Collegamento diretto ai Ripassi e alle sezioni</strong>: collega ogni struttura alla sua sezione per vedere gli ultimi risultati (<code>%</code>, <code>IN x/y · OUT x/y</code> e connessioni invertite) dentro la sezione, nella riga del <em>Ripasso</em>, sopra i pulsanti di valutazione (<code>gradeBar</code>) e nella <em>Cronologia studio</em> / <em>Calendario</em>.</li>
        <li><strong>Creazione rapida</strong>: editor manuale con scambio <code>⇄</code>, estrazione automatica <em>✨ AI</em> dagli appunti della sezione, import/export JSON e generazione di <em>🃏 flashcard direzionali atomiche</em> in un clic.</li>
      </ul>` },
  { v: "5.42", title: "Layout pulito in Preparazione all’esame (Piano giornaliero, Priorità e Domande reali)", html: `      <ul>
        <li><strong>Schede leggibili a tutta larghezza</strong>: nel <em>Piano fino all’esame</em>, in <em>Tutti gli argomenti, per priorità</em> e in <em>💬 Domande reali</em> i pulsanti di azione (<em>↺ Ristudia</em>, <em>Scaletta</em>, <em>▶ Ripeti</em>, <em>Interrogami</em>) stanno ora ordinati in una barra dedicata sotto il contenuto, così titoli, badge difficoltà e domande reali non vengono più schiacciati né spezzati lettera per lettera su tablet e finestre con menu laterale aperto.</li>
        <li><strong>Niente più parole troncate o badge spezzati</strong>: i badge (<em>facile / media / difficile</em>, <em>↑ difficile?</em>, frequenza <em>12×</em>) restano sempre su una sola riga senza sovrapporsi ai pulsanti.</li>
      </ul>` },
  { v: "5.41", title: "Versione Essenziale dagli appunti a mano (Blocco note) + Cloze selettivo per colore pixelato", html: `      <ul>
        <li><strong>✍️ Blocco note come Versione Essenziale</strong>: dentro <em>✂️ Essenziale</em> ora puoi scegliere gli appunti scritti a mano nel <strong>Blocco note</strong> (quelli della sezione oppure qualsiasi foglio dall’archivio), in affiancamento alla Essenziale testuale. Si sincronizza anche su Google Drive insieme alla sezione.</li>
        <li><strong>🎨 Cloze selettivo per colore con sfocatura/pixelatura</strong>: scegli quale colore di evidenziatore rimane nitido e leggibile (l’app rileva automaticamente i colori usati nei tuoi fogli). Tutto il resto del foglio viene <strong>pixelato/sfocato</strong> a blocchi cliccabili: tocca un blocco per rivelarlo uno alla volta (o premi <em>Spazio</em>, oppure <em>Rivela tutto</em> / <em>Nascondi di nuovo</em>) e valuta il ripasso in fondo.</li>
        <li><strong>Anche in Leggi e ▶ Presenta</strong>: in <em>Leggi → Essenziale</em> vedi le pagine a mano nitide con zoom e tasto <em>✎ Modifica nel Blocco note</em> (aggiornamento dal vivo); in <em>▶ Presenta → Essenziale</em> compare una pagina a mano per diapositiva.</li>
      </ul>` },
  { v: "5.40", title: "Versione Essenziale rielaborabile dentro la stessa sezione (con ripassi collegati)", html: `      <ul>
        <li><strong>✂️ Crea Versione Essenziale (senza duplicare sezioni)</strong>: in <em>Leggi</em> (o in <em>Modifica</em>) tocca <strong>✂️ Essenziale</strong> per spuntare esattamente quali paragrafi, voci e singoli sottopunti tenere — puoi aprirla subito in <strong>Modifica</strong> per renderla fluida, oppure usare <strong>✨ Crea e rendi fluida (AI)</strong> senza aggiungere nulla di esterno. La Versione Completa resta intatta.</li>
        <li><strong>Modifica, Cloze, evidenziazioni e Presenta separati ma dentro la stessa sezione</strong>: passa tra <strong>📄 Completa</strong> e <strong>✂️ Essenziale</strong> in <em>Leggi</em>, <em>Cloze</em>, <em>Orale</em>, <em>Prima passata</em>, <em>Presenta</em>, <em>Stampa</em> e <em>Modifica</em>. Cloze, colori e parole chiave creati sulla Essenziale restano sulla Essenziale senza sporcare la Completa.</li>
        <li><strong>Ripassi collegati</strong>: un unico ciclo di ripasso per la sezione. Quando studi la Versione Essenziale e poi passi alla <em>Completa</em>, le parti già coperte dalla Essenziale risultano segnate come <strong>già studiate</strong>, mentre i dettagli rimasti fuori hanno i tasti diretti <strong>▶ Prima passata solo in più</strong> e <strong>✨ Ripasso solo in più</strong>.</li>
        <li><strong>Aggiornamenti alla Completa + ✂️ Invia a Essenziale</strong>: se modifichi la Completa quando hai già una Essenziale, al salvataggio l’app ti chiede se <em>mantenere la Essenziale com’è</em>, <em>scegliere quali novità inviarle</em> o <em>ricrearla</em>; in più puoi sempre selezionare un pezzo in <em>Leggi</em> (o in <em>Modifica</em>) e toccare <strong>✂️ Invia a Essenziale</strong>.</li>
      </ul>` },
  { v: "5.39", title: "Modalità “📖 Solo letta” (propone lo studio il giorno dopo) e correzione FSRS dopo “Riletta”", html: `      <ul>
        <li><strong>📖 Solo letta (per i giorni di stanchezza)</strong>: sulle sezioni non ancora studiate trovi il pulsante <strong>📖 Solo letta</strong> (in cima e in fondo a <em>Leggi</em> e nel menu <em>↺ Ripasso</em>). Registra che l’hai solo letta senza ripetere (senza avviare né alterare l’algoritmo di ripasso), la salva nella <em>Cronologia studio</em> e <strong>il giorno successivo ti propone automaticamente di studiarla</strong> in <em>Ripasso</em>, nel <em>Calendario</em> e nella Home (con tasto rapido <em>▶ Prima passata</em> o <em>🕒 Domani</em>).</li>
        <li><strong>Controllo e correzione algoritmo FSRS dopo “Riletta”</strong>: durante il controllo di sicurezza abbiamo rilevato che, se una sezione già in ripasso veniva segnata <em>Riletta</em> per più giorni di fila, al ripasso vero successivo FSRS contava anche quei giorni come ricordo “a freddo” gonfiando l’intervallo successivo. Ora, dopo una o più versioni leggere, i giorni trascorsi vengono limitati all’intervallo originario così FSRS resta fedele e non sovrastima la memoria.</li>
      </ul>` },
  { v: "5.38", title: "Cronologia dello studio (nella sezione e nel Calendario)", html: `      <ul>
        <li><strong>📊 Cronologia studio nel menu in alto di ogni sezione</strong>: mostra quando hai studiato o pianificato la sezione la <em>1ª volta</em>, tutti i <em>ripassi veri</em> (con modalità e voto), le <em>Prime passate</em>, le <em>interrogazioni</em>, le <em>rilette/ascolti/mezzi ripassi</em> e ogni <em>rinvio</em> (da quale data a quale data).</li>
        <li><strong>Diagnosi rapida</strong>: in cima alla cronologia un avviso chiaro ti aiuta subito a capire se hai dimenticato una sezione perché è rimasta ferma/rimandata tante volte oppure perché non hai ancora fatto un vero ripasso attivo.</li>
        <li><strong>Cronologia nel Calendario</strong>: cliccando un giorno passato (o Oggi) vedi esattamente quali sezioni hai studiato, ripassato, riletto o rimandato, e sotto trovi il feed <strong>📚 Cronologia dello studio (ultimi 30 giorni)</strong> filtrabile per tipo (Ripassi veri, Primo studio, Leggeri, Rinvii) e per materia. Funziona anche retroattivamente dai ripassi già salvati e si sincronizza su Drive.</li>
      </ul>` },
  { v: "5.37", title: "Domande d’esame: separa argomenti accorpati, rivaluta il database e chiedi in caso di dubbi", html: `      <ul>
        <li><strong>✂️ Separa una domanda/argomento</strong>: dalla scheda della domanda (o dal tasto <strong>✂️</strong> nell’elenco, filtrabile con <em>✂️ Da separare</em>) puoi dividere un argomento accorpato (es. <em>Nuclei dei nervi oculomotori e via ottica</em>) in 2 o più argomenti distinti, anche fondendo in automatico se uno dei due esiste già in banca.</li>
        <li><strong>Rivalutazione del database delle domande reali e delle sezioni</strong>: l’app riassegna ogni singola domanda originale del database (Telegram/Excel) e le sezioni collegate all’argomento corretto (anche con aiuto opzionale dell’AI) e offre <em>Annulla</em> completo.</li>
        <li><strong>Ti chiede sempre cosa fare se ha dubbi</strong>: se una domanda reale è ambigua, generica, senza testo o nomina più argomenti insieme, viene bloccata come <strong>⚠ Dubbio</strong> finché non scegli tu (<em>Argomento A</em>, <em>Argomento B</em>, <em>Entrambe</em> o <em>Scarta</em>). Anche importando un nuovo Excel/CSV ti avvisa prima se rileva argomenti accorpati o molto simili a voci già in banca.</li>
      </ul>` },
  { v: "5.36", title: "Modalità Presenta: scelta tra Versione ridotta e Completa", html: `      <ul>
        <li><strong>Scelta rapida all’apertura di ▶ Presenta</strong>: quando una sezione (o una cartella) contiene paragrafi segnati <em>⭐ In più</em>, prima di partire ti chiede se presentare la <strong>✂️ Versione ridotta</strong> (solo l’essenziale per l’esame) oppure la <strong>📄 Versione completa</strong>, mostrandoti subito il numero di diapositive di ciascuna.</li>
        <li><strong>Cambio al volo durante la presentazione</strong>: dalla barra in alto (o dal menu ☰) puoi passare in qualsiasi momento tra <em>✂️ Ridotta</em> e <em>📄 Completa</em>. Le eventuali divisioni personalizzate delle diapositive in versione ridotta restano separate da quelle della versione completa.</li>
      </ul>` },
  { v: "5.35", title: "Difficoltà intelligente (densità + andamento reale), Triage rapido e proposte di rialzo", html: `      <ul>
        <li><strong>Stima automatica ibrida (senza percentili forzati)</strong>: quando non imposti tu la difficoltà, l’app combina <em>densità di nozioni</em> (Cloze, 🔑 parole chiave, tabelle, immagini, flashcard, varianti d’esame e parole) con il tuo <em>andamento reale</em> (difficoltà FSRS, errori, punti rossi/arancio nel Cloze, voti di Interrogami ed esitazioni in Scioltezza all’orale).</li>
        <li><strong>⚖ Triage rapido difficoltà</strong>: in cima a <em>Preparazione all’esame</em> tocca <strong>⚖ Difficoltà</strong> per impostare in pochi secondi 🟢 Facile, 🟡 Media, 🔴 Difficile o Auto su ogni argomento — oppure su un’intera categoria in un colpo solo.</li>
        <li><strong>Proposta prudente solo verso l’alto</strong>: se segni un argomento come 🟢 Facile (o 🟡 Media) ma l’app rileva pattern reali di errori o tentennamenti, ti propone con un richiamo discreto (<strong>↑ difficile?</strong>) di alzarlo, spiegandoti il motivo. Puoi accettare in un clic oppure toccare <strong>×</strong> per lasciarlo com’è (non si ripresenta finché non compaiono nuovi errori).</li>
      </ul>` },
  { v: "5.34", title: "Anticipa i ripassi di domani, più margine pre-esame e priorità ai più difficili", html: `      <ul>
        <li><strong>⏮ Anticipa i ripassi (e i nuovi) su Oggi</strong>: quando Oggi è un giorno libero/di margine (o hai già finito), tocca <strong>⏮ Anticipa</strong> nel piano dell’esame — oppure <strong>⏮ Oggi</strong> su qualsiasi voce di un giorno futuro — per portare i ripassi di domani su Oggi e spuntarli subito. Anche nel <em>Ripasso</em> generale compare <strong>⏮ Anticipa un ripasso</strong> quando oggi è vuoto.</li>
        <li><strong>Più giorni di margine pre-esame (configurabili)</strong>: gli ultimi 2–5 giorni prima dell’esame (regolabili dal pulsante <strong>Pre-esame: Xg</strong>) sono riservati al ripasso generale e alle simulazioni, con zero argomenti nuovi.</li>
        <li><strong>Più margine per gli argomenti difficili</strong>: gli argomenti <em>difficili</em> finiscono lo studio con 1–3 giorni di anticipo extra prima della fase pre-esame, hanno ripassi più fitti (<code>1, 2, 4, 7, 11</code> giorni) e rientrano sempre nel ripasso pre-esame. Inoltre puoi toccare direttamente il badge <em>facile / media / difficile</em> per cambiarlo al volo.</li>
      </ul>` },
  { v: "5.33", title: "Segna argomenti “Da ristudiare” in Preparazione all’esame", html: `      <ul>
        <li><strong>↺ Ristudia in un tocco</strong>: in <em>Preparazione all’esame</em> (nella lista priorità, nel piano giornaliero sui ripassi e in <em>💬 Domande reali</em>) tocca <strong>↺ Ristudia</strong> su qualsiasi argomento che non hai davvero memorizzato. Sale subito in cima alle priorità, azzera il vecchio stato nel piano e rientra come <strong>Da ristudiare</strong> con la catena completa di ripassi a 1, 3, 7 e 14 giorni (con <em>Annulla</em> nel messaggio).</li>
        <li><strong>Selezione multipla (anche per intera categoria)</strong>: tocca <strong>↺ Segna da ristudiare</strong> in cima a <em>Preparazione all’esame</em> per selezionare più argomenti insieme, filtrando per categoria o titolo, con le opzioni per metterli subito su <em>Oggi</em> e per rimettere in ripasso oggi anche le sezioni collegate nel Notebook.</li>
        <li><strong>Chiusura automatica</strong>: appena spunti l’argomento come fatto nel piano giornaliero, il contrassegno <em>Da ristudiare</em> si toglie da solo e prosegue normalmente nei ripassi programmati.</li>
      </ul>` },
  { v: "5.32", title: "Popup “Scaletta rapida” mentre leggi e “📋 Alla scaletta” (anche con trascinamento su PC)", html: `      <ul>
        <li><strong>Popup galleggiante 📋 Scaletta</strong>: in <em>Leggi</em> tocca <strong>📋 Scaletta</strong> per aprire un popup spostabile e riducibile a chip mentre continui a leggere gli appunti. Si salva in automatico nella sezione (oppure in una domanda d’esame collegata).</li>
        <li><strong>Trascinamento su PC (come Mappe e Trascina PDF)</strong>: seleziona del testo negli appunti o in un PDF e trascinalo col mouse direttamente sulla <em>Frase d’apertura</em>, su un <em>punto già presente</em> (aggiunge parole chiave separate da virgola) oppure nell’area <em>＋ Nuovo punto</em> (funziona anche trascinando sopra il chip minimizzato).</li>
        <li><strong>📋 Alla scaletta in un tocco</strong>: nella barra di selezione di <em>Leggi</em>, <em>Cloze</em> e del <em>lettore PDF</em> (anche in Affianca) tocca <strong>📋 Alla scaletta</strong> per inviare subito una o più parti selezionate. Puoi fissare un punto con <strong>＋</strong> nel popup per far finire lì tutte le parole chiave successive, riordinare i punti e avviare subito <strong>▶ Ripeti</strong>.</li>
      </ul>` },
  { v: "5.31", title: "Domande d’esame: pulizia automatica delle sezioni archiviate, avviso senza sezione e domande reali di Telegram in Preparazione", html: `      <ul>
        <li><strong>Pulizia automatica delle sezioni archiviate</strong>: quando unisci o archivi delle sezioni (e già al primo avvio per tutte quelle unite finora), le domande d’esame rimuovono da sole le vecchie copie archiviate e puntano automaticamente alla sezione unita attiva — niente più vecchie sezioni nel ripasso o nella Preparazione.</li>
        <li><strong>Avviso domande senza sezioni collegate</strong>: sia in <em>Domande d’esame</em> sia in <em>Preparazione all’esame</em> compare un avviso chiaro con il conteggio delle domande non collegate, il filtro rapido per vederle tutte insieme e il collegamento automatico con <em>🔗 Riscansiona sezioni</em>.</li>
        <li><strong>💬 Domande vere dal database (Telegram) in Preparazione all’esame</strong>: nuova scheda dedicata <strong>💬 Domande reali</strong> (con vista <em>Per domanda</em>, <em>Per appello/studente</em> e filtro <em>📅 Oggi nel piano</em>), più il riquadro richiudibile <strong>💬 Domande reali</strong> direttamente sotto ogni argomento del piano giornaliero e della lista per priorità.</li>
      </ul>` },
  { v: "5.30", title: "Sottoparagrafi in un tocco da Leggi e da Modifica", html: `      <ul>
        <li><strong>§ Sottopar. nella barra di selezione (Leggi e Cloze)</strong>: seleziona una o più voci puntate (anche trascinando su due voci di fila o usandole con <em>＋ Altra parte</em>) e tocca <strong>§ Sottopar.</strong>: diventano subito sottoparagrafi richiudibili del livello giusto (<code>###</code> o <code>####</code>), pulendo grassetto/due punti e de-rientando da solo tutti i sottopunti, mantenendo intatti cloze, colori e parole chiave.</li>
        <li><strong>Da un titolo intero</strong>: se selezioni un titolo che contiene sotto un elenco puntato e tocchi <strong>§ Sottopar.</strong>, si apre la checklist rapida di tutte le sue voci per trasformarne quante vuoi in sottoparagrafi in un solo colpo.</li>
        <li><strong>Anche in Modifica</strong>: pulsante <strong>§ Sottopar.</strong> nella barra dell’editor (funziona sia in Anteprima sia in Codice).</li>
      </ul>` },
  { v: "5.29", title: "Paragrafi “In più” e Versione ridotta delle sezioni", html: `      <ul>
        <li><strong>⭐ Segna i paragrafi “In più”</strong>: in <em>Leggi</em> tocca <strong>⭐ In più</strong> per contrassegnare con un clic i paragrafi non indispensabili per passare l’esame (dettagli graditi dai professori o approfondimenti per la lode), oppure scegli dall’elenco completo dei titoli. La scelta si sincronizza anche su Drive.</li>
        <li><strong>✂️ Versione ridotta / 📄 Completa</strong>: appena una sezione ha almeno un paragrafo “In più”, in cima compare il selettore rapido per nasconderli al volo (Versione ridotta) o mostrarli con un badge dorato nella versione normale (Completa).</li>
        <li><strong>Funziona ovunque</strong>: la Versione ridotta vale anche in <em>Cloze</em>, <em>Pagina bianca</em>, <em>Orale</em>, <em>Prima passata</em>, <em>Ascolta</em> e nella <em>Stampa / PDF</em>.</li>
      </ul>` },
  { v: "5.28", title: "Scrittura a mano nei margini laterali + generatore “Lavagna”", html: `      <ul>
        <li><strong>🖍 Lavagna (nuova immagine di appunti visivi)</strong>: in cima a ogni sezione (e nella barra della selezione in <em>Leggi</em>) tocca <strong>🖍 Lavagna</strong> per generare una tavola visiva con schemi, circuiti a frecce (+/−), punti chiave e riquadro d’esame stile gessetti/S Pen o quaderno chiaro. Scegli tra <em>Lavagna illustrata AI (Gemini Immagini)</em> e <em>Lavagna nitida</em> (testo italiano perfetto, funziona con Gemini, Claude e anche offline) e inseriscila direttamente negli appunti.</li>
        <li><strong>Scrivi a mano nei margini laterali</strong>: attivando <em>Scrivi a mano</em>, l’area di disegno si estende a tutto lo spazio vuoto a sinistra e a destra del testo, ancorata ai paragrafi. Appoggiando la S Pen direttamente nei margini vuoti, la scrittura parte al volo dal primo tratto.</li>
        <li><strong>↔ Margini regolabili + scrittura a mano anche in Cloze</strong>: nella barra di scrittura scegli <em>Normali</em>, <em>Ampi (2 lati)</em>, <em>Destra</em> o <em>Sinistra</em>; ora <em>Scrivi a mano</em> funziona anche nella scheda <em>Cloze</em>.</li>
      </ul>` },
  { v: "5.27", title: "Cronologia delle sezioni recenti e riconoscimento immediato dei doppioni", html: `      <ul>
        <li><strong>🕘 Cronologia sezioni (<code>#/recenti</code>)</strong>: raggiungibile dal menu laterale, dalla Home (<em>Ultime sezioni</em>), da ogni notebook e da <em>Altro</em>. Mostra le sezioni aperte e modificate di recente raggruppate per <em>Oggi / Ieri / Ultimi 7 giorni</em>, con filtri <em>Tutte recenti</em>, <em>Solo modificate</em> e <em>⚠ Solo doppioni</em>, e si sincronizza tra dispositivi con Drive.</li>
        <li><strong>Ordina per più recenti dentro notebook e cartelle</strong>: interruttore rapido <em>Ordine / 🕘 Più recenti</em> sopra ogni elenco di sezioni, più un riquadro richiudibile con le ultime sezioni della materia anche se sparse in sottocartelle diverse.</li>
        <li><strong>Riconoscimento immediato dei doppioni</strong>: negli elenchi, dentro la sezione aperta e in <em>Trova doppioni</em> vedi subito orario di ultima modifica, numero di parole/evidenziazioni, il badge <strong>★ più recente</strong> sulla copia su cui stavi lavorando e i tasti rapidi <strong>⇆ Confronta</strong> e <strong>🔀 Unisci</strong>.</li>
      </ul>` },
  { v: "5.26", title: "Algoritmo FSRS, Sessione mista (interleaving), Annulla multi-step in Leggi, Modalità essenziale e gestione RAM immagini", html: `      <ul>
        <li><strong>Algoritmo FSRS (Free Spaced Repetition Scheduler)</strong>: attivo per sezioni e flashcard (configurabile in <em>Impostazioni → Studio</em> insieme alla ritenzione obiettivo 85–95%, con possibilità di tornare a SM-2 in qualsiasi momento). Migra in automatico gli intervalli già esistenti ed evita l’“ease hell”.</li>
        <li><strong>🔀 Sessione mista (Interleaving)</strong>: dal <em>Ripasso</em> (o da <em>Altro</em>) mescola Cloze, Flashcard e 🔑 Parole chiave di argomenti diversi, con l’opzione per nascondere materia e argomento finché non rispondi e allenare la discriminazione.</li>
        <li><strong>↶ / ↷ Annulla multi-step in Leggi</strong>: fino a 20 passaggi di cronologia per sezione nella barra di lettura (e <code>Ctrl+Z</code> / <code>Ctrl+Shift+Z</code> su PC), così recuperi qualsiasi tocco accidentale con la S Pen anche dopo la scomparsa del messaggio.</li>
        <li><strong>⚡ Modalità essenziale</strong>: interruttore rapido in fondo al menu laterale (e in alto su mobile / in Altro) che ripulisce al volo menu e schede lasciando solo gli strumenti principali, e ripristina esattamente le tue preferenze quando lo spegni.</li>
        <li><strong>Memoria e stabilità</strong>: caricamento asincrono/pigro delle immagini e rilascio automatico degli ObjectURL non visibili (cache LRU) per alleggerire la RAM su tablet e in Affianca; inclusa la pagina <code>test.html</code> per verificare automaticamente parser, marcatori, FSRS e merge prima di ogni aggiornamento.</li>
      </ul>` },
  { v: "5.25", title: "Cloze + Evidenzia/Sottolinea + Parola chiave in un solo tocco", html: `      <ul>
        <li><strong>Abbinamento rapido nella barra di selezione (Leggi e Cloze)</strong>: accanto a <strong>🖍 / S</strong> trovi i due interruttori <strong>＋Cz</strong> e <strong>＋🔑</strong>. Attivandoli, ogni volta che selezioni del testo e tocchi un colore applichi in un colpo solo <em>Evidenziazione o Sottolineatura + Cloze</em> (e se vuoi anche <em>🔑 Parola chiave</em>), senza dover riselezionare tre volte. Funziona anche sulla selezione multipla e col tasto destro.</li>
        <li><strong>Cloze + 🔑 Chiave</strong>: se attivi solo <strong>＋🔑</strong> e tocchi <em>Cloze</em>, il termine diventa sia Cloze sia Parola chiave.</li>
        <li><strong>Anche sulle parti già colorate</strong>: in <em>Leggi</em>, cliccando su un testo già evidenziato o sottolineato (anche se è già un Cloze), dal menu rapido puoi ora aggiungere o togliere al volo <strong>Cloze</strong> e <strong>🔑 Chiave</strong> oltre a cambiare colore o passare da evidenziatura a sottolineatura.</li>
      </ul>` },
  { v: "5.24", title: "Affianca sistemato (niente ritorno alla home, scroll indipendente) e modifica al tocco su evidenziazioni e sottolineature", html: `      <ul>
        <li><strong>Clic su evidenziazioni e sottolineature nelle sezioni</strong>: toccando qualsiasi tratto evidenziato o sottolineato in <em>Leggi</em> o <em>Cloze</em> si riapre il menu rapido per cambiare colore (Stabilo Pastello e classici), trasformare un’evidenziazione in sottolineatura e viceversa con un tocco, oppure toglierla.</li>
        <li><strong>PDF</strong>: migliorata l’apertura della scheda al tocco sulle sottolineature e sulle evidenziazioni anche con gli strumenti <em>Evidenzia</em> / <em>Sottolinea</em> attivi.</li>
        <li><strong>Affianca senza reset alla home</strong>: cliccando <em>⇆ Affianca</em> dalla barra delle schede di una sezione, la sezione aperta resta al suo posto invece di riportarti alla pagina iniziale.</li>
        <li><strong>Scorrimento indipendente in Affianca</strong>: la finestra principale ha ora la propria barra di scorrimento e scorre liberamente con barra, mouse, touchpad, dita e penna sia di fianco sia sopra/sotto. Inoltre il pannello affiancato non ricarica più l’intera app a ogni cambio pagina.</li>
      </ul>` },
  { v: "5.21", title: "I quiz in HTML ricordano i risultati su tutti i dispositivi", html: `      <ul>
        <li>Quello che una <strong>mappa HTML</strong> salva (nei quiz: le risposte giuste, quelle da rivedere, la grandezza del testo) prima restava solo nel browser del dispositivo dove l’avevi usata. Ora si <strong>sincronizza con Drive</strong> ed entra nei <strong>backup</strong>, quindi lo ritrovi sul telefono, sul tablet e nell’app Android.</li>
        <li>Se fai lo stesso quiz su due dispositivi prima che si sincronizzino, le risposte si uniscono domanda per domanda invece di sovrascriversi.</li>
        <li>Quello che le mappe avevano già salvato con le versioni di prima viene portato dentro da solo, la prima volta che apri l’app.</li>
      </ul>` },
  { v: "5.20", title: "Pronto per l’app Android", html: `      <ul>
        <li><strong>App Android</strong>: il Notebook può girare dentro un’app per il tablet (repository <code>notebook-android</code>), con lo stesso codice del sito. Sul PC e in Chrome non cambia niente.</li>
        <li>Nell’app: <strong>dettatura</strong> con il riconoscimento vocale di Android, <strong>gomma della S Pen</strong> letta da Android, file scaricati in <b>Download › Notebook</b>, PDF, immagini e testo da <strong>Condividi</strong> e <strong>Apri con</strong>, schermo acceso quando serve e tasto <strong>Indietro</strong> che chiude prima le finestre.</li>
        <li><strong>Backup automatici</strong> nell’app: ogni giorno senza PDF e audio, una volta alla settimana completo, in Download › Notebook › Backup automatici. Si regolano in Impostazioni → Backup e app → App Android.</li>
      </ul>` },
  { v: "5.19", title: "Due esami vicini o lo stesso giorno", html: `      <ul>
        <li><strong>Simulazioni in giorni diversi</strong>: se la simulazione di un esame cadrebbe nello stesso giorno della simulazione (o dell’esame) di un altro, si sposta di un giorno prima. In quel giorno restano solo un paio di punti deboli, e nella striscia c’è scritto “punti deboli”.</li>
        <li><strong>Esami lo stesso giorno</strong>: uno dei due piani si adatta all’altro come per gli esami in giorni diversi, e sotto il titolo del piano c’è scritto “lo stesso giorno” invece di “viene prima” o “viene dopo”.</li>
      </ul>` },
  { v: "5.18", title: "I piani degli esami si tengono d’occhio", html: `      <ul>
        <li><strong>L’esame che viene prima ha la precedenza</strong>: il piano di un esame successivo vede, giorno per giorno, il lavoro dei piani di quelli prima. Nei giorni già pieni (per esempio le simulazioni e la vigilia dell’altro esame) mette meno argomenti nuovi, e li sposta nei giorni più liberi, spesso dopo l’altro esame.</li>
        <li><strong>Il giorno di un altro esame</strong> niente argomenti nuovi, e i ripassi che ci cadrebbero passano al giorno dopo. Nella striscia del piano quel giorno ha il 🎓 con il nome dell’esame, e lo vedi anche quando sposti un argomento a un altro giorno.</li>
        <li>Sotto il titolo del piano c’è scritto di quali esami tiene conto, o quali si adattano a questo. Con <em>Con gli altri esami: sì/no</em> puoi far andare un piano per conto suo.</li>
        <li>Quello che hai spuntato e gli argomenti che hai messo tu in un giorno (📌) restano dove sono.</li>
      </ul>` },
  { v: "5.17", title: "Preparazione: tutti gli esami insieme", html: `      <ul>
        <li><strong>Scheda “Tutti gli esami”</strong> in Preparazione all’esame: giorno per giorno, il lavoro di tutti gli esami che hanno una data, sommato. Ogni barra ha un colore per materia, e i giorni degli esami sono segnati con 🎓.</li>
        <li>Tocca un giorno per vedere cosa c’è, materia per materia; <em>Apri nel piano</em> ti porta a quel giorno nel piano della materia, dove spunti e sposti come sempre.</li>
        <li>Le giornate più piene del solito, con più esami insieme, hanno il bordo giallo: lì conviene spostare qualche argomento nuovo con ↔ Cambia.</li>
        <li>In alto le materie con la data (quanto manca) e quelle ancora senza, da cui metterla.</li>
      </ul>` },
  { v: "5.16", title: "Il pacchetto d’esame va nella materia che scegli", html: `      <ul>
        <li><strong>Scegli il notebook</strong>: nella finestra “Importa il pacchetto d’esame” c’è sempre il menu <em>In quale notebook?</em>, con già scelta la materia da cui arrivi. Se lo cambi, i collegamenti si ricalcolano sulle domande d’esame della nuova materia, e il messaggio finale dice dove è andato.</li>
        <li><strong>Importa → Pacchetto d’esame</strong>: una scheda nuova nella pagina Importa. Prende il notebook scelto in alto e funziona anche per una materia che non ha ancora domande d’esame; quando poi le importi, reimporta il pacchetto per collegarle (non crea doppioni).</li>
        <li><strong>Niente copie per sbaglio</strong>: se il pacchetto è già in un altro notebook, la finestra te lo dice prima di importarlo.</li>
        <li><strong>Preparazione all’esame</strong> ti chiede sempre la materia (quando ne hai più di una), con in cima quella che stai guardando: prima prendeva in silenzio quella del filtro.</li>
      </ul>` },
  { v: "5.15", title: "Sette livelli di allenamento, anche nel Ripasso", html: `      <ul>
        <li><strong>2 · Rimetti in ordine</strong>: i punti (o le frasi) del pezzo sono mescolati; tocca un pezzo e poi il posto dove va, oppure usa ↑ ↓. Il punteggio conta quanti pezzi sono già nell’ordine giusto tra loro, e quelli fuori posto ti dicono dove vanno.</li>
        <li><strong>4 · Dalle parole al testo</strong>: vedi solo le parole chiave, in fila, e riscrivi il pezzo con parole tue. L’app conta quante parole chiave hai usato e ti mostra l’originale; con l’AI puoi farti dire cosa manca e cosa è sbagliato.</li>
        <li><strong>5 · Pagina bianca</strong>: solo il titolo. Scrivi tutte le parole chiave che ricordi, in qualsiasi ordine (anche più insieme, separate da virgola); alla fine vedi quali hai ricordato e quali no.</li>
        <li><strong>6 · Spiegalo a voce</strong>: lo spieghi come all’esame con la misura della scioltezza; Gemini trascrive e controlla quali parole chiave hai detto. Senza Gemini le segni tu. Si possono tenere visibili le parole chiave mentre parli.</li>
        <li><strong>7 · Domande</strong>: domande come all’orale, una per parola chiave, preparate dall’AI dai tuoi appunti e salvate per le volte dopo (“Altre domande” per cambiarle). Senza AI sono frasi del testo con un buco. “Non so”, errori di battitura e articoli (“l’insulina”) sono gestiti.</li>
        <li><strong>🎯 Allenamenti nel Ripasso</strong>: ogni allenamento ha il suo ripasso, calcolato dal primo risultato della giornata (il giorno dopo la creazione, poi a intervalli crescenti). Nella pagina Ripasso compare “🎯 Allenamenti da ripassare” e ognuno riparte dal livello che sai peggio; finito uno, “🎯 Prossimo allenamento”.</li>
        <li>I livelli sono in una fila che scorre, ognuno con il tuo miglior risultato; nell’elenco degli allenamenti le stelline dicono a che punto sei. I collegamenti vecchi (livello 1 e 2) funzionano ancora.</li>
      </ul>` },
  { v: "5.14", title: "Parole chiave e allenamenti a difficoltà crescente", html: `      <ul>
        <li><strong>🔑 Parole chiave</strong>: in Leggi seleziona una o più parole e tocca “🔑 Chiave” (di nuovo per toglierla). Si vedono sottolineate negli appunti e convivono con i colori. Sopra gli appunti trovi quante sono, la scaletta e gli allenamenti.</li>
        <li><strong>📋 Scaletta dalle parole chiave</strong>: titolo per titolo, le tue parole chiave in ordine. Con “Nascondi le parole chiave” le devi ricordare tu.</li>
        <li><strong>🎯 Allenati</strong>: seleziona un pezzo di testo e tocca “🎯 Allenati”. L’allenamento resta salvato nella sezione (🎯 Allenamenti) e ha due livelli: <em>1 · Rimetti le parole</em>, con le parole chiave tolte dal testo da rimettere al posto giusto (tocca o trascina), e <em>2 · Scrivile tu</em>, dove le scrivi senza aiuti, con “Non so” e gli errori di battitura perdonati. Alla fine vedi il punteggio, rifai solo gli sbagliati e passi al livello dopo o alla scaletta. Se nel pezzo non ci sono parole chiave valgono i cloze e poi i grassetti. C’è anche “Su tutta la sezione”.</li>
        <li><strong>🧠 2 minuti attivi</strong> ora usa per prime le parole chiave (e non si blocca più sulle sezioni senza cloze).</li>
      </ul>` },
  { v: "5.13", title: "Lettore PDF con ricerca avanzata, scioltezza all’orale, ripassi distribuiti e backup più completo", html: `      <ul>
        <li><strong>🔍 Ricerca nel PDF come nei lettori completi</strong>: barra in alto (Ctrl+F) con ▲ ▼ e “3/25 · p. 12”, più parole insieme (tutte, una qualsiasi, frase esatta), <code>"frase"</code>, <code>-escludi</code>, <code>cardi*</code>, <code>vago | ipoglosso</code>, parola intera, maiuscole, parole vicine (entro 5, 10 o 30 parole), e dove: tutto il PDF, il capitolo, da pagina a pagina o tutti i PDF. Risultati divisi per pagina, un colore per parola anche sulle pagine, ultime ricerche, accenti e parole spezzate a capo che si trovano lo stesso.</li>
        <li><strong>Nel lettore PDF</strong> anche: ↩ per tornare dov’eri dopo un salto (Alt+← e Alt+→), due pagine affiancate (Altro ▾), ⛶ schermo intero e il filtro delle note per tipo, colore e testo.</li>
        <li><strong>🎙 Scioltezza all’orale</strong> (in Altro, nella Scaletta e nell’Orale della sezione): registri la risposta e vedi quanto ci metti a partire, le pause lunghe, quanto del tempo parli davvero e, con Gemini, intercalari (ehm, cioè…) e velocità. Un punteggio da 0 a 100 con i consigli, il riascolto sulla linea delle pause e i progressi nel tempo (insieme alle risposte dell’Interrogami).</li>
        <li><strong>Ripassi distribuiti</strong>: sezioni e flashcard vanno da sole nel giorno più libero vicino a quello giusto (±10% per le sezioni, ±5% per le flashcard). Nel Ripasso vedi quanto c’è domani e nei 7 giorni dopo, e “Alleggerisci domani” quando è troppo pieno.</li>
        <li><strong>🧠 2 minuti attivi</strong>: dopo tre ripassi leggeri di fila, 3 domande veloci dalla sezione invece di un’altra rilettura.</li>
        <li><strong>Backup completo</strong> con le registrazioni e gli audio delle lezioni (prima restavano solo sul telefono).</li>
        <li><strong>Controllo dei file</strong>: ogni file dell’app ha la sua versione. Se su GitHub ne resta uno vecchio, compare un avviso con il nome del file e “Riprova”; lo vedi anche in Impostazioni → Controlla l’app. <em>Questa volta vanno caricati tutti i file</em> (tranne la cartella lib).</li>
      </ul>` },
  { v: "5.12", title: "Correzioni dal controllo generale", html: `      <ul>
        <li><strong>Importa un PDF “Per argomenti”</strong> funziona di nuovo: dalla 5.00 si fermava con “Non riesco a leggere il testo del PDF”. La lettura dell’indice per i segnalibri usava una funzione con lo stesso nome di quella che divide il PDF per titoli, e la copriva.</li>
        <li><strong>🎯 Allenamento</strong>: a ogni visita la pagina aggiungeva un ascoltatore in più, così dopo qualche visita un tocco avviava l’esercizio due, tre, cinque volte. Ora ce n’è sempre uno.</li>
        <li><strong>Backup</strong>: ora contiene anche il testo letto con l’OCR nelle pagine scansionate, che prima andava rifatto dopo un ripristino. Se sul dispositivo c’è già un OCR più recente, resta quello.</li>
        <li>Quando il browser non dà il permesso di leggere gli appunti (Incolla immagine), il messaggio è in italiano e dice cosa fare, invece dell’errore tecnico in inglese.</li>
        <li>L’ascolto in sequenza non accumula più ascoltatori nascosti a ogni nuovo ascolto.</li>
      </ul>` },
  { v: "5.11", title: "Ripasso leggero per i giorni no: riletta, ascolto, mezzo ripasso, rimanda e flashcard da sfogliare", html: `      <ul>
        <li><strong>📖 Riletta</strong>: nei giorni in cui ripetere è troppo, rileggi la sezione e segna “Riletta” (in fondo a Leggi). Il ripasso vero torna <strong>domani</strong>, con l’intervallo e la facilità di prima: non conta come ripasso, ma la giornata conta per la serie.</li>
        <li><strong>🌧 Ripasso leggero</strong>: sotto il titolo di ogni sezione da ripassare. Oltre alla riletta: <strong>🎧 Ascoltala fino in fondo</strong> (vale come riletta, anche con l’ascolto in sequenza), <strong>🔑 Mezzo ripasso</strong> (ripeti a voce solo la scaletta: torna fra metà del tempo che darebbe Bene), <strong>🕒 Rimanda</strong> senza fare niente, e “L’ho già riletta” se l’hai fatto sul libro.</li>
        <li><strong>Nel Ripasso</strong>: accanto a “Inizia il ripasso” c’è <strong>🌧 Ripasso leggero</strong>, che apre le sezioni da ripassare una dopo l’altra in Leggi, con il pulsante “Riletta” sempre in vista.</li>
        <li><strong>Alla fine di Presenta e della Scaletta</strong>, sotto Di nuovo / Difficile / Bene / Facile: “📖 Ho solo riletto” e “🔑 Mezzo ripasso”, per quando non era un ripasso vero.</li>
        <li><strong>🃏 Flashcard da sfogliare</strong>: domanda e risposta senza valutarti. Quelle che vedi tornano domani per il ripasso vero; con “◂” rimetti l’ultima a oggi, con “Annulla” tutte. La trovi nel ripasso delle flashcard (“Solo sfogliare”), nel Ripasso e nella giornata no.</li>
        <li>Sotto il titolo vedi quante volte di fila hai usato la versione leggera; “Gestisci ripasso” annulla l’ultima riletta o l’ultimo rinvio.</li>
      </ul>` },
  { v: "5.10", title: "Blocco note: caselle che si adattano, scritta a mano che diventa testo, ricostruzione corretta", html: `      <ul>
        <li><strong>Caselle che si adattano</strong>: scrivendo una parola più lunga della casella, le lettere fuori dal bordo non la facevano più allargare (contava solo il centro di ogni tratto). Ora la casella si allarga attorno a tutta la scritta. Con “✎ a mano” puoi anche continuare a scrivere appena fuori dal bordo: resti nello stesso nodo, e i ＋ attorno non “rubano” le lettere mentre scrivi.</li>
        <li><strong>La scritta a mano diventa testo</strong>: il pulsante dei nodi ora ha tre modi, ⌨ tastiera → ✎ a mano → <strong>✎→Aa a mano, poi testo</strong>: scrivi nel nodo e, quando passi a un altro o ti fermi un attimo, l’AI la trasforma in testo (anche sulle frecce). In più <strong>Aa In testo</strong>, accanto a 🔤 Trascrivi, lo fa quando vuoi: per il nodo scelto con i suoi rami o per tutta la pagina. Le parti illeggibili restano a mano; c’è Annulla.</li>
        <li><strong>✍️ Ricostruisci con la correzione</strong>: dopo Confronta l’AI legge quello che hai scritto e lo confronta con l’originale. Ogni nodo diventa ✓ giusto, ≈ in parte, ✗ diverso o – non scritto, con il punteggio e i Dettagli (tu / era).</li>
        <li><strong>L’ordine non conta</strong>: le afferenze 1, 2, 3, 4 scritte in ordine sparso valgono lo stesso (↔), e i loro rami si confrontano con quelli giusti. Dove l’ordine conta (tappe, sequenze), scegli il nodo e tocca <strong>🔀 Ordine libero</strong> perché diventi <strong>🔢 In ordine</strong>: compare il segno 1·2·3 e i suoi rami vanno nell’ordine giusto, dall’alto in basso.</li>
        <li><strong>Scrittura sulle immagini più uniforme</strong>: nell’Atlante (🖍 Annota) ci sono Ripeti (↷, Ctrl+Y) e gli stessi 15 colori di sezioni, PDF e immagini (Stabilo pastello e classici); in “Scrivi sull’immagine” delle sezioni il tocco con due dita annulla e Ctrl+Y ripete, come nell’Atlante e nel Blocco note. In tutti e due: gomma con il tasto della S Pen, palmo che non scrive, dita che spostano.</li>
      </ul>` },
  { v: "5.09", title: "Atlante: lettura con l’AI, solo quando la chiedi", html: `      <ul>
        <li><strong>✨ Leggi con l’AI</strong> in ⋯ Altro nel visore: l’AI guarda la tavola e propone nome, regione, apparato e tag, e scrive le strutture che vede (prima di tutto le etichette stampate). Correggi e salvi tu.</li>
        <li>Le strutture lette servono alla ricerca: cercando “nucleo tegmentale” trovi la tavola anche se il suo nome è “Diencefalo”. Nel visore le vedi con ✨ N strutture; sulle tavole lette c’è ✨.</li>
        <li><strong>✨ Leggi con l’AI</strong> nella pagina Tavole legge in una volta le tavole mostrate (con i filtri, per esempio una sola regione) che non ha ancora letto. Mette nome, regione e apparato solo dove mancano o il nome è generico (“Tavola 3”), aggiunge tag e strutture. Puoi fermarla quando vuoi.</li>
        <li>Corretto: nel visore, aprire ⋯ Altro e poi chiuderlo faceva sparire il visore.</li>
      </ul>` },
  { v: "5.08", title: "L’Atlante diventa un archivio di tavole", html: `      <ul>
        <li><strong>Una tavola = un’immagine</strong>, raggruppate per regione (con quante ce ne sono). Cerchi per struttura, regione, tag, didascalia e anche nelle definizioni. Viste: Grandi, Piccole, Elenco. Le schede senza immagini restano in fondo.</li>
        <li><strong>📷 Scatta</strong>: una o più foto di fila, ognuna ritagliata e con il suo nome; alla fine scegli regione e apparato e diventano tavole. <strong>＋ Carica</strong> per prenderne tante dalla galleria: ora non prepara più i titoli da compilare.</li>
        <li>Sulle tavole, 🔗 indica in quante sezioni le hai usate e 🏷 che hanno le etichette. Nel visore, sotto il titolo, le <strong>sezioni che la usano</strong> (le tocchi per aprirle) e 📌 per metterla in un’altra. In ⋯ Altro: ✎ nome, regione e tag.</li>
        <li>Dalle sezioni, toccando un’immagine presa dall’Atlante c’è <strong>🗺 Nell’Atlante</strong>, anche se l’hai ritagliata o ci hai scritto sopra.</li>
        <li><strong>🎯 Ripassa</strong>: sfoglia senza nomi (in ordine o mescolate), etichette (una a caso o scelta), indovina dall’immagine; anche solo per una regione.</li>
        <li>I dati restano quelli di prima: schede, note, etichette, annotazioni e definizioni non cambiano.</li>
      </ul>` },
  { v: "5.07", title: "Le immagini dell’Atlante nelle sezioni", html: `      <ul>
        <li>In cima a ogni sezione c’è <strong>🗺 Dall’Atlante</strong>: cerchi per scheda, regione, tag o didascalia, scegli una o più immagini e il titolo sotto cui metterle. In Modifica c’è anche Inserisci → 🗺 Immagine dall’Atlante, dove sta il cursore.</li>
        <li>Dal visore dell’Atlante: <strong>⋯ Altro → 📌 Metti in una sezione</strong>, sotto il paragrafo che scegli.</li>
        <li>È la stessa immagine, non una copia, quindi non occupa altro spazio, e le definizioni compaiono in tutti e due i posti. Se nella sezione la ritagli o ci scrivi sopra, nell’Atlante resta com’era.</li>
      </ul>` },
  { v: "5.06", title: "Atlante: il visore completo si apre davvero", html: `      <ul>
        <li>Toccando una foto nella pagina dell’Atlante si apriva per un attimo il visore completo, subito coperto da un ingrandimento semplice con solo “Definizioni” e “Chiudi”. Ora resta il visore, con ✂ Ritaglia, ⋯ Altro, Annota, Etichette e Occlusion.</li>
        <li>L’ingrandimento semplice, quando lo apri da fuori della sezione (per esempio dalla Raccolta), riconosce la sezione che contiene l’immagine e mostra tutti i suoi strumenti.</li>
      </ul>` },
  { v: "5.05", title: "Atlante: tutti i pulsanti sempre visibili", html: `      <ul>
        <li>Nel visore dell’Atlante, sul tablet in verticale e sul telefono, i pulsanti in basso uscivano dallo schermo: i primi (Annota, Note) non si potevano raggiungere e gli ultimi (✂ Ritaglia, ⋯ Altro, Scheda) si vedevano solo scorrendo. Ora vanno a capo e sono tutti visibili.</li>
      </ul>` },
  { v: "5.04", title: "Collegamenti a un paragrafo, schermo intero da Affianca", html: `      <ul>
        <li><strong>🔗 Collega</strong> nella barra della selezione in Leggi: scegli la sezione e il paragrafo. Toccando le parole collegate, la sezione si apre <strong>in Affianca proprio su quel paragrafo</strong>, aperto anche se era chiuso ed evidenziato per un attimo. Negli appunti il collegamento è <code>[[Titolo#Paragrafo|parole]]</code>.</li>
        <li>Anche i collegamenti di prima (<code>[[Titolo]]</code>) ora si aprono in Affianca. Dentro Affianca si va avanti nel pannello; “Apri qui” la porta nella finestra principale. Al computer, Ctrl+clic apre come prima.</li>
        <li>Se cambi il titolo di una sezione, i collegamenti ai suoi paragrafi si aggiornano come gli altri.</li>
        <li><strong>⛶ Schermo intero</strong> anche nella barra del pannello Affianca.</li>
        <li>Sperimentale: quando selezioni col dito o la penna e compare la barra dell’app, il <strong>menu di Chrome</strong> (Copia, Ricerca web…) viene nascosto. Le maniglie per allungare la selezione spariscono: se serve, riseleziona. Si spegne in Impostazioni → Lettura e aspetto.</li>
      </ul>` },
  { v: "5.03", title: "Atlante: ritaglia e tutti gli strumenti delle immagini", html: `      <ul>
        <li>Nel visore dell’Atlante c’è <strong>✂ Ritaglia</strong> per ogni foto, anche per quelle caricate direttamente: tieni solo la parte utile, l’originale resta da parte e con “Cambia il ritaglio” la riallarghi quando vuoi.</li>
        <li>Se sulla foto non hai ancora messo segni, definizioni o etichette, nel ritaglio la puoi anche <strong>girare con ⟲ ⟳</strong>. Vale anche per le immagini delle sezioni.</li>
        <li><strong>⋯ Altro</strong> nel visore: ✏️ Scrivi sull’immagine (frecce, forme, testo), ↕ Sposta o elimina, ↔ Dimensione e posizione, ⇆ Affianca. Annota, Definizioni, Etichette e Occlusion c’erano già.</li>
        <li>Ritagliando, i segni di Annota, le definizioni e le etichette si spostano con l’immagine; quelli che restano fuori si tengono da parte e tornano se riallarghi il ritaglio. Prima le definizioni si perdevano anche nelle sezioni.</li>
      </ul>` },
  { v: "5.02", title: "Tira giù per sincronizzare", html: `      <ul>
        <li>Nella home, nella pagina di un notebook e nel Ripasso, con la pagina in cima, <strong>trascina in giù</strong>: quando la freccia si gira, rilascia e parte la sincronizzazione con Drive.</li>
        <li>Quando riapri l’app sincronizza subito anche se era passato poco (prima aspettava un minuto), e se appena riaperta la rete non è ancora pronta riprova da sola dopo qualche secondo.</li>
      </ul>` },
  { v: "5.01", title: "Foto con la fotocamera nelle sezioni", html: `      <ul>
        <li><strong>📷 Foto</strong> in cima a ogni sezione: scatti con la fotocamera, giri la foto con ⟲ ⟳ se serve e ritagli solo la figura che ti interessa (per esempio di un atlante che non trovi online).</li>
        <li>Poi scrivi una didascalia, se vuoi, e scegli <strong>Un’altra foto</strong> per continuare o <strong>Fatto</strong>. Alla fine scegli sotto quale titolo della sezione metterle, oppure in fondo.</li>
        <li>In Modifica c’è anche <strong>Inserisci → 📷 Foto con la fotocamera</strong>: le foto vanno dove sta il cursore.</li>
        <li>Si salva solo il ritaglio, già alleggerito, e si sincronizza come le altre immagini. Poi puoi usarlo per l’image occlusion, le etichette e le scritte, come ogni immagine.</li>
      </ul>` },
  { v: "5.00", title: "OCR su tutti i dispositivi e segnalibri dall’indice stampato", html: `      <ul>
        <li><strong>🔤 L’OCR si sincronizza</strong>: il testo riconosciuto su un dispositivo arriva anche sugli altri con la sincronizzazione di Drive. Riconosci l’atlante sul telefono e sul tablet lo selezioni, evidenzi e cerchi senza rifare niente, e viceversa. Vale anche per le pagine riconosciute prima di questa versione. Se due dispositivi riconoscono pagine diverse dello stesso PDF, si tengono tutte; <em>Togli il testo riconosciuto</em> lo toglie ovunque.</li>
        <li><strong>📑 Segnalibri dall’indice stampato</strong> (pannello → Segnalibri, oppure Altro ▾): scrivi in quali pagine c’è il sommario, l’AI lo legge (anche se è una scansione) e scegli se prendere solo i capitoli o anche i paragrafi.</li>
        <li>Per ogni voce l’app cerca la pagina che ha <strong>stampato quel numero</strong>, in alto o in basso, e controlla che ci sia il titolo: copertina, prefazione e tavole senza numero non la ingannano. Prima di creare i segnalibri vedi l’elenco: ✓ pagina verificata, ≈ stimata. Se le pagine non hanno numeri leggibili, ti chiede che numero è stampato sulla pagina aperta.</li>
        <li>Rifacendolo, i segnalibri creati prima dall’indice si sostituiscono; quelli messi da te restano. Sulle scansioni senza chiave AI serve prima l’OCR.</li>
      </ul>` },
  { v: "4.99", title: "Presentazione: titoli delle diapositive a scelta", html: `      <ul>
        <li><strong>🏷 Usa come titolo</strong>: in ▶ Presenta selezioni una frase della diapositiva (es. “Strutture funzionalmente associate”) e compare il pulsante: diventa il titolo della diapositiva.</li>
        <li><strong>Tocca il titolo</strong> (c’è la ✎) per scriverlo a mano o per <em>Ripristinare l’automatico</em>.</li>
        <li>Il titolo del paragrafo resta sopra, piccolo; niente più “(continua)”. Nell’indice (☰) compaiono i tuoi titoli, così fa da <strong>scaletta</strong>. I titoli restano nella sezione e si sincronizzano.</li>
      </ul>` },
  { v: "4.98", title: "Immagini che si chiudono come i paragrafi", html: `      <ul>
        <li><strong>▾ su ogni immagine</strong> (in alto a sinistra, in Leggi e in Cloze): la chiude e al suo posto resta una riga sottile con la didascalia, <em>▸ 🖼 Striato</em>. Un tocco sulla riga la riapre. La sezione diventa molto più corta per una lettura veloce.</li>
        <li><strong>▴ Chiudi le immagini / ▾ Apri le immagini</strong> (tra gli strumenti sopra il testo, accanto a <em>Riduci tutto</em>): tutte insieme, poi puoi riaprirne solo una.</li>
        <li>L’app ricorda quali immagini hai chiuso in ogni sezione (su questo dispositivo). Prende il posto del vecchio “Nascondi immagini”.</li>
      </ul>` },
  { v: "4.97", title: "Immagini accanto agli elenchi puntati", html: `      <ul>
        <li><strong>Corretto</strong>: un’immagine <em>accanto al testo</em> si affianca a quello che viene <em>dopo</em> di lei; se stava in fondo a un elenco finiva sotto, e <em>↑ Su</em> scavalcava l’elenco intero in un colpo.</li>
        <li>Ora in un elenco puntato <strong>↑ Su</strong> e <strong>↓ Giù</strong> la spostano <strong>di una voce alla volta</strong> (anche nei sottoelenchi): portala su “Lo striato ha due compartimenti” e si affianca a striosomi e matrice. Il pannello dice accanto a quale voce si trova. L’elenco resta intatto.</li>
        <li><em>◧ Accanto al testo</em> non tira più fuori dall’elenco un’immagine che ci sta dentro.</li>
      </ul>` },
  { v: "4.96", title: "💬 Definizioni sulle immagini", html: `      <ul>
        <li><strong>Nuovo: 💬 Definizioni</strong>. Tocca un’immagine (o apri una tavola dell’atlante) › <em>💬 Definizioni</em>, poi <strong>trascina un riquadro sopra una parola</strong> (per esempio “Ansa lenticolare”) o tocca un punto, e scrivi la definizione (puoi usare il <strong>grassetto</strong> con **). Puoi aggiungerne quante vuoi; <em>Fine</em> per smettere.</li>
        <li>Sull’immagine resta un riquadro tratteggiato con un puntino: <strong>un tocco e compare la definizione</strong>, con <em>✎ Modifica</em> ed elimina.</li>
        <li>Le definizioni appartengono all’immagine: valgono <strong>ovunque compaia</strong> (nelle sezioni, nell’atlante di anatomia e diagnostico, nell’ingrandimento di qualunque immagine) e si sincronizzano con Drive. Nell’atlante seguono lo zoom.</li>
        <li><em>👁 Nascondi i riquadri</em> (nell’ingrandimento) li toglie dalla vista su tutte le immagini, per ripassare senza aiuti.</li>
      </ul>` },
  { v: "4.95", title: "Immagini: su, giù, in cima ed elimina", html: `      <ul>
        <li><strong>↕ Sposta</strong> su un’immagine ora apre i comandi in basso, con la pagina visibile dietro: <em>↑ Su</em> e <em>↓ Giù</em> la spostano subito di un blocco (un paragrafo di testo o un’altra immagine) e la vedi muoversi; <em>⇈ In cima</em> la mette prima del testo del paragrafo, <em>⇊ In fondo</em> dopo l’ultimo blocco. Sulla tastiera: Alt+↑ e Alt+↓.</li>
        <li>Nelle immagini <strong>affiancate</strong> le frecce prima cambiano l’ordine nella riga, poi la fanno uscire.</li>
        <li><strong>Di fianco al testo</strong> in due tocchi: <em>⇈ In cima</em>, poi <em>◧ Accanto al testo e dimensione…</em></li>
        <li><strong>🗑 Elimina dagli appunti</strong>: toglie l’immagine dalla sezione (con <em>Annulla</em> nel messaggio). Dallo stesso pannello anche <em>⇆ Affianca</em> e <em>In un altro paragrafo o sezione</em>.</li>
        <li><em>↶ Annulla</em> nel pannello riporta l’immagine dov’era quando l’hai aperto.</li>
      </ul>` },
  { v: "4.94", title: "Suoni più naturali e regolabili", html: `      <ul>
        <li><strong>Rumore generato in continuo</strong>: prima era un pezzo di 12 secondi ripetuto, con un piccolo calo di volume a ogni giro (un “respiro” regolare che l’orecchio nota anche senza accorgersene). Ora non si ripete mai.</li>
        <li><strong>Tono: più cupo ↔ più chiaro</strong>: mentre suona, regoli quanto è profondo; l’app lo ricorda per ogni suono. Il marrone parte più cupo di prima, come nei video.</li>
        <li><strong>In cuffia: centrale ↔ avvolgente</strong>: prima i due lati erano del tutto diversi (sensazione di “pressione”); ora parte più centrale e lo regoli tu.</li>
      </ul>` },
  { v: "4.93", title: "Suoni: i tuoi file audio e YouTube con il tuo account", html: `      <ul>
        <li><strong>I tuoi file audio</strong> in 🎧 Suoni: carica mp3, m4a, ogg o wav; restano sul dispositivo, suonano in ciclo, continuano a schermo spento e usano volume e timer.</li>
        <li><strong>YouTube con il tuo account</strong>: il lettore usa l’account con cui hai fatto l’accesso a YouTube in Chrome, così con Premium niente pubblicità. C’è il link per accedere.</li>
      </ul>` },
  { v: "4.92", title: "Trova doppioni, Suoni e Pausa nella barra laterale", html: `      <ul>
        <li>Corretto: <strong>Trova doppioni</strong>, <strong>Suoni</strong> e <strong>Pausa</strong> ora sono anche nella barra laterale, tra gli Strumenti (puoi nasconderli da Impostazioni › Barra laterale, come le altre voci).</li>
      </ul>` },
  { v: "4.91", title: "Suoni per studiare, Pausa con il Sudoku, Affianca sempre a portata", html: `      <ul>
        <li><strong>⇆ Affianca nella barra delle schede</strong>: resta in alto mentre scorri, insieme a Cloze, Leggi, Mappe…, sempre visibile a destra (con ⚙).</li>
        <li><strong>Nuovo: 🎧 Suoni</strong> (Strumenti e Altro): rumore <strong>marrone</strong>, rosa, bianco, pioggia, onde, ventilatore, generati dall’app senza internet e senza pubblicità. Continuano mentre giri per l’app (e di solito anche a schermo spento, con i comandi nella tendina di Android). Volume, spegnimento dopo 25/50/90/120 minuti, una pastiglia in basso per fermarli.</li>
        <li><strong>Da YouTube</strong>: incolli un link e si apre in un piccolo lettore in un angolo, che resta aperto mentre studi; i link restano salvati.</li>
        <li><strong>Nuovo: ☕ Pausa</strong>: un Sudoku (facile, medio, difficile) con note a matita, errori in rosso, numeri esauriti spenti, tastiera fisica. La partita resta salvata. Il tempo passato qui <strong>non conta come studio</strong> nelle statistiche; dopo 10 minuti un promemoria gentile.</li>
      </ul>` },
  { v: "4.90", title: "🔤 La mappa scritta a mano diventa testo", html: `      <ul>
        <li><strong>Nuovo nel Blocco note: 🔤 Trascrivi</strong> (con lo strumento Forme). L’AI (Gemini o Claude, con la tua chiave) legge la scritta a mano di ogni nodo e delle frecce e ti mostra la mappa come <strong>elenco annidato</strong>: il nodo centrale, i rami a livelli, tra parentesi la scritta sulla freccia. Le abbreviazioni restano come le hai scritte.</li>
        <li>Con un nodo scelto trascrive solo lui e i suoi rami. Puoi correggere il testo, <strong>copiarlo</strong> o metterlo <strong>in fondo alla sezione aperta</strong> (sotto “Mappa (trascritta)”; il testo di prima resta in 🕘 Versioni).</li>
        <li>La trascrizione resta salvata con la mappa: la volta dopo rilegge solo i nodi nuovi o cambiati. <em>↻ Rileggi</em> rilegge tutto da capo.</li>
      </ul>` },
  { v: "4.89", title: "✍️ Ricostruisci la mappa", html: `      <ul>
        <li><strong>Nuovo nel Blocco note: ✍️ Ricostruisci</strong> (con lo strumento Forme, accanto a 🙈 Ripassa la mappa). Restano solo il nodo centrale, le frecce e i nodi <strong>vuoti</strong>: riscrivi a mano quello che ricordi in ogni nodo (e sulle frecce).</li>
        <li><strong>Confronta</strong>: compare l’originale, con il tuo tentativo sbiadito sotto; ti dice in quanti nodi hai scritto. Un tocco su un nodo mostra solo il tuo, un altro riporta l’originale.</li>
        <li>I tentativi <strong>non restano nel foglio</strong> e non toccano la mappa. ↶ toglie l’ultimo tratto, la gomma (anche quella della penna) cancella, <em>Riprova</em> ricomincia da capo.</li>
      </ul>` },
  { v: "4.88", title: "Domande d’esame: sezioni suggerite", html: `      <ul>
        <li><strong>Sezioni suggerite</strong>: mentre scrivi una domanda d’esame (nuova o da modificare), sotto “Sezioni collegate” compaiono le sezioni più adatte, cercate in tutte le materie nei titoli, nei titoletti, nei tag e <strong>nel testo degli appunti</strong>. Un tocco e sono collegate.</li>
        <li><strong>Riscansiona i notebook</strong> ora cerca anche nel testo (attivo da subito) e riconosce un argomento dalle sue parole chiave rare, anche se non c’è nel titolo: per esempio “Decussazione sensitiva e fibre arcuate” trova la sezione del lemnisco mediale.</li>
      </ul>` },
  { v: "4.87", title: "🕘 Versioni delle sezioni", html: `      <ul>
        <li><strong>Nuovo: 🕘 Versioni</strong> in ogni sezione. Prima di ogni modifica importante l’app conserva il testo di prima: unioni, riformattazioni con l’AI, ripetizioni tolte, ripristini, e all’inizio di ogni sessione di modifica (poi ogni 20 minuti) o prima di una modifica grande.</li>
        <li><strong>Cosa è cambiato</strong>: in rosso quello che c’era e non c’è più, in verde quello aggiunto. <strong>↩ Rimetti</strong> riporta solo quel paragrafo, nello stesso punto. <strong>↩ Ripristina tutta</strong> torna alla versione intera (il testo di adesso resta tra le versioni).</li>
        <li><strong>Sezioni eliminate</strong>: da 🕘 Versioni › “Sezioni eliminate e recuperabili” puoi ricrearle con il loro testo.</li>
        <li>Le versioni restano su questo dispositivo (le ultime 40 per sezione).</li>
      </ul>` },
  { v: "4.86", title: "🔍 Trova i doppioni", html: `      <ul>
        <li><strong>Nuovo: 🔍 Trova i doppioni</strong> (in Strumenti, in Altro e nel menu ⋯ di ogni notebook). Confronta il <strong>contenuto</strong> delle sezioni, non solo i titoli: trova il testo copiato da una sezione all’altra, lo <strong>stesso argomento scritto con parole diverse</strong> (per esempio da due fonti) e i titoli simili. Anche tra materie diverse.</li>
        <li>Le sezioni doppie sono <strong>raggruppate</strong> e ordinate dalle più sicure (<em>Quasi identiche</em>, <em>Molto simili</em>, <em>Stesso argomento</em>). Tre livelli: <em>Tutti i sospetti</em>, <em>Equilibrato</em>, <em>Solo i sicuri</em>.</li>
        <li><strong>Passaggi in comune</strong>: le frasi uguali o simili, per controllare prima di unire. <strong>⇆ Confronta</strong> le apre una accanto all’altra.</li>
        <li><strong>🔀 Unisci</strong> apre l’unione con le sezioni già scelte (la più lunga come principale); le originali vanno in 🗄 Archivio. <strong>Non sono doppioni</strong> le toglie dall’elenco per sempre.</li>
        <li><strong>Ripetizioni dentro le sezioni</strong>: frasi o righe che compaiono due volte nella stessa sezione (succede dopo aver accodato testi). <em>Togli le ripetizioni identiche</em> tiene la prima; quelle solo simili le vedi e le sistemi tu.</li>
      </ul>` },
  { v: "4.85", title: "Mappe: la scritta non resta più a pezzi sul foglio", html: `      <ul>
        <li><strong>Corretto</strong>: con <em>⇶ Riordina</em>, spostando un nodo o adattando le caselle, pezzi della scritta a mano potevano restare indietro o finire in giro per il foglio. Succedeva soprattutto quando due caselle si sovrapponevano (la scritta veniva spostata due volte) o quando la scritta sporgeva un po’ dal bordo.</li>
        <li>Ora <strong>ogni scritta appartiene a un solo nodo</strong> e se lo ricorda: si sposta sempre e solo con lui, anche se sporge dalla casella o se la casella si sovrappone a un’altra. Quello che scrivi a mano dentro un nodo è suo da subito.</li>
        <li>Se sposti col lazo una scritta da sola, senza il suo nodo, si stacca da lui (e appartiene al nodo in cui la lasci).</li>
      </ul>` },
  { v: "4.84", title: "Immagini affiancate e accanto al testo", html: `      <ul>
        <li><strong>⇆ Affianca</strong>: tocca un’immagine nella sezione › <em>⇆ Affianca</em> e scegli l’altra (la successiva, la precedente o un’altra della sezione). Le immagini si mettono una accanto all’altra <strong>alla stessa altezza</strong>, dividendosi la riga. Se l’altra immagine stava più lontano, la sposto io accanto. Per tornare indietro: tocca un’immagine della riga › <em>⇆ Affiancate: separa…</em></li>
        <li><strong>Accanto al testo</strong>: tocca un’immagine › <em>↔ Dimensione e posizione</em> › <em>A sinistra del testo</em> o <em>A destra del testo</em>, e scegli la larghezza (fino al 70%). Il paragrafo scorre accanto all’immagine e continua sotto.</li>
        <li><strong>Niente pagina scompaginata</strong>: a differenza di Word, il testo accanto si ferma sempre al titolo successivo, a una tabella o a un riquadro, che ripartono a tutta larghezza; ogni paragrafo richiudibile resta a sé. Sul telefono (schermo stretto) l’immagine torna sopra il testo, intera, e le affiancate vanno a capo se non ci stanno.</li>
        <li>In <em>Modifica</em>: due immagini sulla stessa riga del testo sono affiancate; in fondo alla didascalia <code>|40r</code> = 40% a destra del testo, <code>|40l</code> = a sinistra.</li>
      </ul>` },
  { v: "4.83", title: "Domande d’esame: l’argomento si apre in Cloze (anche nel piano)", html: `      <ul>
        <li><strong>Sempre in Cloze</strong>: toccando l’argomento di una domanda d’esame (nell’allenamento, nella simulazione, nell’appello vero, nella preparazione all’esame e nel <em>piano giorno per giorno</em>, e “Apri la sezione” nell’interrogazione) la sezione si apre in <em>Cloze</em> invece che in <em>Leggi</em>, così non vedi subito le risposte.</li>
        <li><strong>Scegli la pagina</strong>: se la domanda è collegata a più sezioni, prima ti chiede quale aprire (con materia e cartella di ognuna).</li>
        <li><strong>📖 nell’elenco</strong>: accanto a ogni domanda con pagine collegate c’è il pulsante 📖 (col numero, se sono più di una); anche nella scheda della domanda c’è <em>📖 Apri l’argomento</em>.</li>
      </ul>` },
  { v: "4.81", title: "Schemi e mappe HTML in Allenamento", html: `      <ul>
        <li><strong>🎯 Allenamento su ogni mappa HTML</strong>: nella scheda <em>Mappe HTML</em> di una sezione c’è il pulsante <em>🎯 Allenamento</em>. Toccalo e la mappa entra tra gli esercizi; toccalo di nuovo (<em>In Allenamento</em>) per toglierla.</li>
        <li><strong>In Allenamento</strong>, scheda <em>Visivo &amp; Occludi</em> (e in <em>Tutto</em>), c’è il nuovo blocco <em>Schemi e mappe HTML</em>: filtrabile per materia e con la ricerca, <em>▶ Apri</em> la apre subito a schermo intero, <em>Sezione</em> porta alla sezione.</li>
        <li><strong>＋ Carica</strong> direttamente da Allenamento: scegli materia e cartella, e ogni file HTML diventa una sezione già messa in Allenamento.</li>
        <li>Anche <em>🎯 Proponimi un esercizio</em> può proporti uno schema HTML.</li>
      </ul>` },
  { v: "4.80", title: "Archivio delle sezioni: unisci senza eliminare", html: `      <ul>
        <li><strong>🗄 Archivia le originali quando unisci</strong>: in <em>🔀 Unisci</em> scegli cosa fare delle sezioni di partenza: <em>🗄 Archivia</em> (ora è la scelta predefinita), <em>Tieni con [Unita]</em> oppure <em>Elimina</em>. L’app ricorda l’ultima scelta. Per eliminare serve un secondo tocco di conferma.</li>
        <li><strong>Fuori dai piedi, ma non perse</strong>: le sezioni archiviate non compaiono più negli elenchi, nelle cartelle, nei ripassi, nelle ricerche, nei quiz e nei suggerimenti, ma restano salvate e si sincronizzano con Drive.</li>
        <li><strong>Dove ritrovarle</strong>: in fondo al notebook c’è <em>🗄 Archivio</em> (anche da <em>Altro ⋯</em>). Per ognuna vedi quando l’hai archiviata e in quale sezione è stata unita; puoi aprirla per ricontrollarla, <em>↩ Ripristinarla</em> (torna nella sua cartella) o eliminarla. C’è anche <em>Svuota l’archivio</em>.</li>
        <li><strong>Archivia anche a mano</strong>: con <em>☑ Seleziona</em> nel notebook ora c’è il pulsante <em>🗄 Archivia</em>, utile anche per le vecchie sezioni [Unita].</li>
      </ul>` },
  { v: "4.79", title: "Collegamenti delle mappe che si vedono e tengono", html: `      <ul>
        <li><strong>Linee a mano che collegano davvero</strong>: una linea dritta tracciata da una casella a un’altra (con le forme in modalità “a mano”, o con la penna) diventa un collegamento, e la casella non si allarga più per inglobarla. Con le forme, una linea che parte da una casella e finisce nel vuoto resta attaccata alla casella.</li>
        <li><strong>Aggancio più facile</strong>: le linee si agganciano anche se finiscono appena fuori dalla casella. Mentre tracci una linea, le caselle a cui si aggancerà si accendono.</li>
        <li><strong>Si vede cosa è collegato</strong>: scegliendo una casella, si illuminano i suoi rami (quello che si sposta con lei e che Riordina mette in ordine). Un cerchietto arancione su una linea vuol dire che lì non è agganciata.</li>
        <li><strong>Riordina più affidabile</strong>: prima aggancia le linee che toccano le caselle ma non erano collegate (anche nelle mappe già fatte), e non conta più il verso in cui le hai tracciate: segue la mappa a partire dal nodo centrale.</li>
      </ul>` },
  { v: "4.78", title: "Caselle delle mappe della misura della scritta", html: `      <ul>
        <li><strong>Le caselle si adattano alla scritta</strong>: quando finisci di scrivere in una casella (a mano o con la tastiera) e passi altrove, si stringe o si allarga attorno al testo, con un po’ di margine. Se preferisci deciderlo tu, nella riga delle forme c’è “⊡ Caselle: fisse”.</li>
        <li><strong>⊡ Adatta</strong> nella barra: adatta subito la casella scelta, e anche quelle dei suoi rami (utile per le mappe già fatte: toccalo sul nodo centrale).</li>
        <li><strong>Ridimensionare solo la casella</strong>: il quadratino nell’angolo cambia la casella senza rimpicciolire la scritta. Trascinando in orizzontale cambi solo la larghezza, in verticale solo l’altezza. Funziona anche con la penna, dopo aver scelto la casella tenendo ferma la penna.</li>
      </ul>` },
  { v: "4.77", title: "Mappe: riquadri da scegliere con la penna, colori a portata di mano, frecce lunghe come la scritta", html: `      <ul>
        <li><strong>Scegli un riquadro tenendo ferma la penna</strong> mezzo secondo (anche con il dito): compaiono i ＋ e la barra senza cambiare strumento. Scrivendo altrove torni subito a scrivere.</li>
        <li><strong>Colori nella barra</strong>: con un riquadro scelto, tocca un colore e cambiano il riquadro e la scritta dentro. Vale anche per le frecce.</li>
        <li><strong>La freccia si adatta alla scritta</strong>: se la scritta sopra è più lunga della freccia, il riquadro di arrivo si sposta (con i suoi rami) quanto basta. Anche ⇶ Riordina lascia lo spazio per le scritte.</li>
        <li>Il <strong>+</strong> o il <strong>−</strong> delle frecce eccitatorie e inibitorie ora sta <strong>sotto</strong> la freccia; la scritta resta sopra.</li>
      </ul>` },
  { v: "4.76", title: "Frecce + e −, ripasso della mappa, solo la parte scelta nella sezione, nodi allineati", html: `      <ul>
        <li><strong>Frecce eccitatorie e inibitorie</strong>: tocca una freccia e scegli <strong>＋</strong> (verde, con il +) o <strong>⊣</strong> (rossa, con il − e la punta piatta). <strong>⇄</strong> inverte il verso senza staccarla dai nodi.</li>
        <li><strong>🙈 Ripassa la mappa</strong> (nella riga delle forme): le scritte dei nodi, tranne quello centrale, e quelle sulle frecce si coprono con un <strong>?</strong>. Ti chiedi cosa c’è sotto (per esempio quale neurotrasmettitore va dal subtalamico al pallido), poi un tocco lo scopre. Funziona anche con le scritte a mano.</li>
        <li><strong>📄 Alla sezione</strong>: scegli col lazo la parte che ti serve, oppure tocca il nodo centrale per prendere tutta la mappa con i suoi rami, e mettila nella sezione già ritagliata, senza il resto del foglio. Lo trovi anche in Salva → “solo una parte”.</li>
        <li><strong>Nodi allineati</strong>: spostando un nodo si aggancia da solo alla colonna o alla riga dei vicini; una linea tratteggiata ti mostra a cosa si sta allineando.</li>
      </ul>` },
  { v: "4.75", title: "Scritte sulle frecce delle mappe e ritaglio delle immagini", html: `      <ul>
        <li><strong>Scritte sulle frecce</strong> nelle mappe del blocco note (per esempio il neurotrasmettitore): tocca la freccia e poi <strong>Aa Scritta</strong>, oppure con lo strumento Testo tocca la freccia. Con “✎ Nei nodi: a mano”, dopo aver scelto la freccia scrivi lì vicino con la penna. La scritta <strong>resta attaccata alla freccia e la segue</strong> quando sposti i nodi; se si elimina la freccia, se ne va anche la scritta.</li>
        <li>Per le scritte fatte prima, come accanto a una freccia già disegnata: con il <strong>lazo</strong> prendi la freccia e la scritta, poi <strong>🔗 Attacca alla freccia</strong>.</li>
        <li><strong>✂ Ritaglia le immagini</strong> delle sezioni: tocca l’immagine e scegli “✂ Ritaglia”. Trascina gli angoli o i bordi del riquadro, o disegnane uno nuovo. L’originale intero resta da parte: con “✂ Cambia il ritaglio” lo puoi riallargare o tornare a “Immagine intera”. Le scritte fatte sull’immagine e le etichette si spostano con il ritaglio.</li>
      </ul>` },
  { v: "4.74", title: "Mappe nel blocco note più fluide", html: `      <ul>
        <li><strong>I ＋ attorno al nodo</strong>: tocca un nodo e compaiono quattro ＋ (destra, sinistra, sotto, sopra). Un tocco fa un ramo da quel lato, già collegato e senza sovrapporsi agli altri; <strong>trascinando</strong> un ＋ metti il nodo nuovo dove vuoi, o lo lasci <strong>sopra un altro nodo</strong> per collegarli.</li>
        <li><strong>Sposti un nodo e vengono con lui tutti i suoi rami</strong> (presa ✥ in alto a sinistra, o trascinando il nodo).</li>
        <li><strong>⇶ Riordina</strong>: mette in colonne ordinate i rami del nodo scelto, a destra e a sinistra come li avevi.</li>
        <li><strong>Un colore per ramo</strong>: ogni ramo che parte dal nodo centrale prende un colore diverso, e i suoi sotto-rami lo ereditano.</li>
        <li><strong>Scrivere nei nodi</strong>, a scelta nella riga delle forme: <strong>⌨ tastiera</strong> (due tocchi sul nodo; <strong>Invio</strong> = ramo fratello, <strong>Tab</strong> = sotto-ramo, come in XMind) oppure <strong>✎ a mano</strong>: scrivi con la penna dentro il nodo senza cambiare strumento, e il nodo si allarga se serve.</li>
        <li><strong>🗺 Nuova mappa</strong> (e ＋ → Mappa): una tela infinita con il nodo centrale pronto.</li>
        <li>Un tocco sul foglio vuoto mentre un nodo è scelto toglie solo la scelta, senza creare nodi per sbaglio. Eliminando un nodo se ne vanno anche le sue frecce.</li>
      </ul>` },
  { v: "4.73", title: "Promemoria delle flashcard: ripasso completo e rimanda", html: `      <ul>
        <li>Il promemoria ⏰ delle flashcard tornate ha due pulsanti nuovi: <strong>↗</strong> apre il <strong>ripasso completo</strong> (con tutti gli strumenti: lavagna, nota sull’errore, scrivi la risposta…) con solo le flashcard tornate; alla fine “↩ Torna a dove eri” ti riporta alla pagina di prima.</li>
        <li><strong>🕒 Rimanda</strong>: tra 10 minuti, 30 minuti, un’ora, 3 ore, stasera alle 20, domani mattina o a un giorno e un’ora che scegli. Si ferma solo il promemoria: le flashcard restano nel Ripasso. Vale anche sull’altro dispositivo; in Flashcard vedi fino a quando e puoi riattivarlo.</li>
        <li>In Impostazioni → Studio e flashcard scegli cosa si apre toccando il promemoria (finestra rapida o ripasso completo) e a che ora è “domani mattina”.</li>
        <li>Anche nella finestra rapida ci sono “🕒 Rimanda” e “↗ Ripasso completo”.</li>
      </ul>` },
  { v: "4.72", title: "Giornate difficili, ascolto a occhi chiusi, cloze a raffica e avvio più veloce", html: `      <ul>
        <li><strong>Come va oggi?</strong> In cima ai notebook scegli <em>Bene</em>, <em>Così così</em> (metà delle flashcard nuove) o <em>Giornata no</em>. Vale anche sull’altro dispositivo.</li>
        <li><strong>Giornata no</strong>: niente flashcard nuove; restano solo le flashcard più fragili (quelle che rischi di dimenticare), una sezione e, se hai un esame, una scaletta da ripetere a voce. Il resto va nei prossimi 3 giorni, un po’ per giorno, e gli argomenti nuovi del piano d’esame passano ai giorni dopo. La <strong>serie di giorni non si interrompe</strong>. Se cambi idea, “Rimetti tutto com’era”.</li>
        <li><strong>Ripartenza dolce</strong>: se torni dopo qualche giorno di pausa e si sono accumulati i ripassi, invece di un muro di arretrati vedi tre cose; il resto si distribuisce sui giorni dopo. Puoi dire che non stavi bene: quei giorni non interrompono la serie.</li>
        <li><strong>⏱ Solo 5 minuti</strong> (in cima ai notebook e in Altro): ti propone la cosa più piccola e utile (qualche flashcard, qualche diapositiva, una scaletta) con un timer di 5 minuti. Alla fine puoi davvero fermarti, oppure fare altri 5 minuti.</li>
        <li><strong>🎧 Ascolto a occhi chiusi</strong> (in Flashcard e nei mazzi): l’app legge la domanda, ti lascia qualche secondo per rispondere a mente e legge la risposta. Tocchi la metà destra dello schermo se la sapevi, la sinistra se no: non serve guardare, anche da sdraiata. C’è lo schermo scuro e, se non c’è niente in scadenza, l’ascolto di quelle ripassate di recente, che non cambia i ripassi.</li>
        <li><strong>Giorni di margine nel piano d’esame</strong>: ogni 5 giorni uno senza argomenti nuovi. Se salti un giorno, il piano usa un margine invece di caricare tutti gli altri giorni. Si tolgono con “Margine: no”.</li>
        <li><strong>Vista a basso stimolo</strong> (Impostazioni → Giornate difficili, o “Vista più tranquilla” nella giornata no): testo più grande, niente numeri, badge e animazioni, meno decorazioni.</li>
        <li><strong>🔑 Parole chiave e 🎯 allenamenti</strong>: seleziona le parole importanti e tocca “🔑 Chiave”; seleziona un pezzo e tocca “🎯 Allenati” per un allenamento in sette livelli: rimetti le parole, rimetti in ordine, scrivile tu (con “Non so”), dalle parole al testo, pagina bianca, spiegalo a voce, domande. Ogni allenamento torna da solo nel Ripasso, dal livello che sai peggio. Dalle parole chiave nasce anche una scaletta (📋 Scaletta → 🔑 Dalle parole chiave).</li>
        <li><strong>⚡ Cloze a raffica</strong> con la S Pen: selezioni una parte, tocchi “⚡ Raffica” nella barra, poi ogni parte che selezioni viene tenuta da parte da sola, senza barra e senza altri tocchi. Un tocco su una parte la toglie; “Crea i cloze” le trasforma tutte insieme.</li>
        <li><strong>Avvio più veloce</strong>: l’app si apre subito dalla copia salvata, senza aspettare la rete. Quando carichi una versione nuova su GitHub compare in alto “È pronta una nuova versione · Aggiorna”.</li>
        <li><strong>Se qualcosa non va</strong> (Impostazioni → Backup e app): <em>Controlla l’app</em> verifica archivio, dati e funzioni principali; il <em>Registro degli errori</em> tiene quello che è andato storto, da copiare e incollare nella chat.</li>
      </ul>` },
  { v: "4.71", title: "Piano d’esame: carico equilibrato, argomenti scelti da te e Rimanda", html: `      <ul>
        <li><strong>Giorni più equilibrati</strong>: ogni argomento ha una difficoltà (facile, media, difficile), stimata dalla lunghezza delle sezioni collegate oppure scelta da te (✎ → <em>Difficoltà</em>). Il piano pareggia il carico dei giorni e, quando può, non mette due argomenti difficili nello stesso giorno.</li>
        <li><strong>Argomenti simili in giorni diversi</strong>: quelli che si confondono facilmente (vie spinotalamiche e spinocerebellari, sindrome nefrosica e nefritica, nervo facciale e nervo vago…) finiscono in giorni diversi. Se uno lo metti tu accanto a uno simile, compare “⚠ simile a…”.</li>
        <li><strong>↔ Cambia</strong> su ogni argomento da studiare: <em>metti un altro argomento al suo posto</em> (quello tolto va in un altro giorno e non torna lì) oppure <em>spostalo a un altro giorno</em>. In fondo a ogni giorno c’è <em>＋ Aggiungi un argomento</em>. Le tue scelte restano (📌) e il resto del piano si sistema intorno.</li>
        <li><strong>⏭ Rimanda</strong>, come in StudyHub: scegli se rimandare <em>solo gli argomenti nuovi</em> o <em>anche i ripassi</em>, e se spostare <em>solo quelli di oggi</em> (si distribuiscono nei prossimi giorni) o <em>far slittare tutto il piano di un giorno</em>. La data dell’esame non cambia, e si può annullare.</li>
      </ul>` },
  { v: "4.70", title: "PDF: toccando un’evidenziazione si riapre la sua scheda", html: `      <ul>
        <li><strong>Evidenziazioni e sottolineature di nuovo modificabili con la S Pen</strong>: sulle pagine con testo (anche quelle passate con l’OCR) il tocco della penna su un’evidenziazione veniva preso come l’inizio di una selezione, e se lo tenevi un attimo selezionava la parola invece di aprire la scheda per cambiare colore, tipo e nota. Ora il tocco fermo su un’annotazione apre sempre la sua scheda, con la penna, il dito o il mouse.</li>
        <li>Funziona anche con <em>Evidenzia</em>, <em>Sottolinea</em> e <em>Barra</em> attivi, non solo con <em>Seleziona</em>: non devi più cambiare strumento per correggere un colore.</li>
        <li>Se invece trascini partendo da un’evidenziazione, selezioni o evidenzi come sempre.</li>
      </ul>` },
  { v: "4.69", title: "Pacchetti d’esame che aggiornano le sezioni", html: `      <ul>
        <li><strong>Aggiornare le sezioni già importate</strong>: reimportando un pacchetto d’esame più nuovo, le sezioni che non hai toccato vengono sostituite con la versione nuova.</li>
        <li><strong>Il tuo lavoro resta</strong>: nelle sezioni che hai modificato (cloze, evidenziazioni, note) entrano solo le parti nuove, ognuna al suo posto (in cima, in fondo a una parte numerata o dentro il riquadro Clinica). Il resto non cambia.</li>
        <li>Ogni aggiunta entra una volta sola: puoi reimportare lo stesso file senza doppioni. Alla fine vedi quante sezioni sono state aggiornate e in quante sono state conservate le tue modifiche.</li>
      </ul>` },
  { v: "4.68", title: "Vie nervose: schede da completare in Allenamento", html: `      <ul>
        <li><strong>Vie nervose</strong> (in 🎯 Allenamento, scheda <em>Richiamo &amp; Orale</em>, e in Altro): una scheda per ogni via con tipologia, sensibilità o funzione, recettori, neuroni e sinapsi, le tappe dei neuroni, il <strong>percorso a frecce dall’alto in basso</strong>, dove si incrocia, somatotopia, arrivo, particolarità e lesioni.</li>
        <li><strong>Completa la scheda</strong>: le caselle sono vuote, scrivi a memoria (o a voce), poi scopri e datti il voto (giusto, in parte, sbagliato). Nel percorso scopri una tappa alla volta; con “Aiuti” vedi i livelli e i numeri dei neuroni.</li>
        <li><strong>Ripassi a intervalli</strong>: il voto della scheda decide quando tornerà, come per le flashcard; l’elenco mostra le schede da fare oggi e i tuoi punti deboli (i campi che sbagli più spesso).</li>
        <li><strong>Importa schede</strong>: un file <code>.json</code> porta tutte le vie insieme; reimportandolo le schede si aggiornano e il tuo storico resta.</li>
      </ul>` },
  { v: "4.67", title: "OCR: il testo delle scansioni diventa selezionabile", html: `      <ul>
        <li><strong>🔤 Riconosci il testo (OCR)</strong>: quando apri una pagina scansionata (senza testo selezionabile), in alto compare <em>Riconosci il testo</em>; lo trovi anche in <em>Altro ▾</em>. Puoi farlo per la pagina che stai leggendo, da lì alla fine o per tutte le pagine scansionate; le pagine che hanno già il loro testo si saltano da sole.</li>
        <li>Le parole riconosciute stanno sopra la pagina, invisibili, al loro posto: lì selezioni, <strong>evidenzi, sottolinei, crei cloze e flashcard</strong>, usi <em>Trascina</em>, la <strong>ricerca</strong> (anche quella generale dell’app) e l’<strong>ascolto</strong>, come in un PDF normale.</li>
        <li>Funziona sul dispositivo con Tesseract, gratis e senza usare l’AI. La prima volta scarica il riconoscimento (qualche MB, serve internet), poi lavora anche senza rete. Ogni pagina si riconosce una volta sola e resta salvata (dalla 5.00 anche sugli altri dispositivi); mentre lavora puoi continuare a leggere, e con <em>Ferma</em> ti fermi quando vuoi.</li>
        <li>Pensato per le scansioni stampate (libri, dispense, slide). Per gli appunti scritti a mano resta l’importazione con Gemini. <em>Altro ▾ → Togli il testo riconosciuto</em> lo cancella.</li>
      </ul>` },
  { v: "4.66", title: "Dimensione delle immagini nelle sezioni", html: `      <ul>
        <li><strong>↔ Dimensione</strong>: tocca un’immagine di una sezione e scegli <em>↔ Dimensione</em>. Con il cursore (dal 15% al 100% della larghezza del testo) o con <em>Piccola</em>, <em>Media</em>, <em>Grande</em>, <em>Intera</em> la rendi più piccola o più grande, e con <em>Al centro</em> la centri. L’anteprima cambia mentre scegli.</li>
        <li>La misura vale ovunque (Leggi, Cloze, Presenta, flashcard) e su tutti i dispositivi, perché è in percentuale. Nel codice sta in fondo alla didascalia, come in Obsidian: <code>![Rene|40c](img:…)</code> = 40% e al centro. Puoi scriverla anche a mano.</li>
      </ul>` },
  { v: "4.65", title: "Presenta: dividi e unisci le diapositive; più strumenti per scrivere sulle immagini", html: `      <ul>
        <li><strong>✂️ Dividi nelle presentazioni</strong>: le diapositive delle sezioni ora sono fatte come i blocchi della Prima passata (voci, paragrafi, tabelle) e di base sono più piccole. Con <em>✂️ Dividi</em> in alto vedi tutte le parti della diapositiva: <em>✂️ Dividi qui</em> la spezza in due, <em>🔗 Unisci con la precedente / successiva</em> la riunisce. Per tutta la sezione ci sono <em>Per titoli</em>, <em>Standard</em> e <em>Ogni voce</em>. La divisione si salva nella sezione (e si sincronizza); se non l’hai mai cambiata parte da quella della Prima passata.</li>
        <li><strong>Scrivere sulle immagini, come nel PDF</strong>: nuovi strumenti <em>Evidenzia</em> e <em>Sottolinea</em> con linee dritte (quasi orizzontali o verticali si raddrizzano da sole), con tutti i 15 colori dell’evidenziatore; l’evidenziatore a mano libera resta. Penna, forme e testo hanno 10 colori. Tra le forme c’è anche la linea dritta.</li>
        <li><strong>Legenda dei colori anche sulle immagini</strong>: è la stessa dei PDF (🏷 Legenda, es. giallo = arterie, azzurro = vene). I colori con un significato compaiono in una riga sopra l’immagine: un tocco e evidenzi subito con quel colore.</li>
      </ul>` },
  { v: "4.64", title: "▶ Presenta: le sezioni come diapositive, una alla volta", html: `      <ul>
        <li><strong>▶ Presenta</strong> (in cima a ogni sezione): ogni titolo diventa una diapositiva grande, a tutto schermo, con le sue immagini e tabelle. I punti compaiono uno alla volta: tocca la diapositiva, usa la barra spaziatrice o la freccia →, oppure scorri col dito. Gli elenchi troppo lunghi si dividono su più diapositive (“continua”). Un titolo che ha solo sottotitoli ne elenca le parti.</li>
        <li><strong>Spiega prima</strong>: vedi solo il titolo, lo spieghi a voce come all’esame, poi tocchi <em>Controlla</em> e dici com’è andata (✓ Lo sapevo, ≈ In parte, ✗ Non lo sapevo; al computer anche 1, 2, 3). Quelle non sapute restano segnate “da rivedere” anche la volta dopo, e alla fine puoi ripassare solo quelle.</li>
        <li><strong>Niente conto alla rovescia</strong>: per non bloccarti l’app non mostra quante diapositive mancano. Se lo vuoi, ☰ → <em>Mostra quante ne mancano</em>; da ☰ c’è anche l’indice per saltare a una diapositiva. La stessa scelta vale ora per <em>Ripeti con la scaletta</em>, che non dice più “mancano N punti”.</li>
        <li>Anche per una <strong>cartella intera</strong> (menu ⋯ della cartella → <em>Presenta la cartella</em>) e per le <strong>mappe</strong>, XMind comprese (pulsante ▶ Presenta nella scheda Mappe): ogni ramo con dei sottorami diventa una diapositiva, come in XMind.</li>
        <li>Il blocco note resta a disposizione accanto alle diapositive, per scrivere a mano mentre ripeti. Se esci e poi rientri, riprendi dalla diapositiva dov’eri.</li>
      </ul>` },
  { v: "4.63", title: "Scrivere sulle immagini delle sezioni; ritagli dal PDF con o senza annotazioni", html: `      <ul>
        <li><strong>✏️ Scrivi sull’immagine</strong>: tocca un’immagine di una sezione e scegli <em>Scrivi sull’immagine</em>. Hai penna, evidenziatore, gomma (anche col tasto della S Pen), testo, freccia, riquadro e cerchio, con colori, tre spessori, annulla/ripeti e zoom. Quando usi la S Pen, il dito sposta l’immagine e due dita ingrandiscono.</li>
        <li>Le scritte compaiono ovunque c’è quell’immagine (Leggi, Cloze, flashcard, etichette). L’originale pulito resta da parte: con <em>Modifica le scritte</em> le ritrovi una per una e con <em>Togli tutte le scritte</em> l’immagine torna com’era. Si sincronizza su tutti i dispositivi.</li>
        <li><strong>Ritagli dal PDF con le annotazioni</strong>: se nel riquadro che ritagli ci sono evidenziazioni, sottolineature, tratti di penna, forme o testo, l’app ti chiede se vuoi l’immagine con le annotazioni o senza. Vale per Ritaglia, per la galleria delle figure e per “Ritaglia di nuovo dal PDF”. Se nel riquadro non ci sono annotazioni non chiede niente.</li>
      </ul>` },
  { v: "4.62", title: "“＋ Altra parte” di nuovo affidabile con la S Pen", html: `      <ul>
        <li><strong>Più parti per il cloze con la S Pen</strong>: toccando <em>＋ Altra parte</em> con la penna (o col dito) la selezione spariva un attimo prima del tocco, così la parte non veniva tenuta da parte e il cloze finiva solo sull’ultima. Ora l’app usa l’ultima selezione che ha visto: il numero tra parentesi sale e alla fine il cloze (o il colore, la sottolineatura, la flashcard) vale per tutte le parti. Vale in Leggi, nel Cloze e nel lettore PDF.</li>
        <li>Sul tablet una nuova selezione non butta più via le parti già tenute da parte, anche se la penna si presenta all’app come un mouse: per lasciarle perdere c’è <em>✕ N parti</em>.</li>
        <li>Se tocchi <em>＋ Altra parte</em> senza aver selezionato niente, o due volte sulla stessa parte, ora un messaggio te lo dice invece di non fare nulla.</li>
        <li>Pulizia: tolta una funzione doppia per scegliere le foto (Casi clinici e Raccolta) e sistemati gli stili dei pulsanti di <em>Ripeti con la scaletta</em>, che toccavano anche gli altri selettori dell’app.</li>
      </ul>` },
  { v: "4.61", title: "Selezione multipla delle sezioni, blocco note a tutto schermo, elenchi nelle tabelle, tag dall’AI e Ripeti con la scaletta", html: `      <ul>
        <li><strong>☑ Seleziona più sezioni</strong>: nel notebook e nelle cartelle tocca <em>☑ Seleziona</em> (oppure tieni premuta una sezione, tasto destro sul PC), scegli le sezioni e usa <strong>📁 Sposta in…</strong> per metterle insieme in un’altra cartella, in una cartella nuova o in un altro notebook (con <em>Annulla</em>). Ci sono anche <strong># Tag…</strong> ed <strong>Elimina</strong>. Funziona anche sui risultati della ricerca, così prendi sezioni da cartelle diverse.</li>
        <li><strong>Blocco note a tutto schermo</strong>: il pulsante con i quattro angoli nell’intestazione del blocco note lo allarga a tutto lo schermo (e nasconde anche le barre del tablet); ritoccalo per tornare accanto o sotto la pagina. L’app ricorda la scelta.</li>
        <li><strong>Elenchi dentro le tabelle</strong>: gli elenchi puntati e numerati (e gli a capo) scritti in una cella ora restano dopo il salvataggio. Nel codice diventano righe “• voce” separate da <code>&lt;br&gt;</code>; nell’anteprima tornano elenchi veri, con Invio per una nuova voce.</li>
        <li><strong>✨ Tag proposti dall’AI</strong>: nel nuovo pulsante <strong># Tag</strong> di ogni sezione, in <em>Modifica → Cartella e tag</em> e nella selezione multipla. L’AI legge gli appunti e preferisce i tag che usi già (★); tu tocchi quelli da tenere. Il prompt si cambia in <em>Impostazioni → Prompt per l’AI</em>.</li>
        <li><strong>📋 Ripeti con la scaletta</strong>: dal pulsante <em>📋 Scaletta</em> della sezione (o <em>▶ Ripeti</em> in Preparazione all’esame) vedi solo la scaletta, grande, e la ripeti a voce un punto alla volta o tutta insieme. Puoi usare la tua scaletta salvata oppure crearne una sul momento dai titoli degli appunti, con l’AI o scrivendola. Le parole chiave si possono nascondere e sbirciare; alla fine segni il ripasso. Dal menu ⋯ di una cartella: <em>Ripeti con le scalette</em>, una sezione dopo l’altra.</li>
      </ul>` },
  { v: "4.60", title: "Schemi da riordinare in ogni sezione e in Allenamento", html: `      <ul>
        <li><strong>🧩 Schemi in ogni sezione</strong>: pulsante dedicato in cima a ogni sezione (accanto a <em>Etichette</em>) che estrae automaticamente gruppi e sottopunti dal testo o da un singolo paragrafo, pulendo cloze ed evidenziature.</li>
        <li><strong>Togli tutte le scritte e riordina a memoria</strong>: scegli se svuotare anche i titoli numerati o solo i sottopunti, riponi le tessere con tocco (S Pen/tablet) o drag &amp; drop, verifica gli errori, usa <strong>? Non so</strong> e ripeti solo le sbagliate.</li>
        <li><strong>Salvati nei test (🎯 Allenamento)</strong>: gli schemi si salvano sulla sezione (sincronizzati con Drive e backup) e compaiono anche in <em>Allenamento</em>, filtrabili per materia e ricerca.</li>
      </ul>` },
  { v: "4.59", title: "Preparazione all’esame: piano giorno per giorno e pacchetto d’esame", html: `      <ul>
        <li><strong>Piano fino all’esame</strong>: in <em>Preparazione all’esame</em>, sotto il conto alla rovescia, una striscia con tutti i giorni fino alla data. Ogni giorno ha gli argomenti <strong>da studiare</strong> (prima quelli che escono di più e su cui sei più indietro), i <strong>ripassi</strong> a 1, 3, 7 e 14 giorni dal primo studio, poi i giorni di <strong>simulazione</strong> con i punti deboli e, la vigilia, solo le <strong>scalette</strong>.</li>
        <li><strong>Si ricalcola da solo</strong>: spunta quello che fai oggi. Se salti un giorno, i ripassi arretrati tornano a oggi e i nuovi argomenti si ridistribuiscono sui giorni che restano. In cima al notebook il riquadro dell’esame dice quante cose hai in programma oggi.</li>
        <li><strong>Importa pacchetto</strong> (sempre in Preparazione): un file <code>.json</code> porta sezioni con le risposte, scalette, flashcard già collegate alla sezione del loro argomento e schemi HTML. Le sezioni si collegano alle domande d’esame (controlli gli abbinamenti prima di importare). Reimportarlo non crea doppioni e non sovrascrive i testi che hai modificato.</li>
      </ul>` },
  { v: "4.58", title: "ripasso differenziato per paragrafi dentro una sezione (Da studiare vs Da ripassare)", html: `      <ul>
        <li><strong>Due corsie dentro la stessa sezione (opzionali)</strong>: tocca <strong>🏷️ Differenzia</strong> in <em>Leggi</em> (oppure <em>↺ Ripasso → 🏷️ Differenzia paragrafi</em>) e segna con 1 tocco solo i titoli <code>H2/H3</code> ancora <strong>📖 Da studiare</strong>; tutti gli altri restano in <strong>🔄 Da ripassare</strong>. Se non selezioni nulla, la sezione mantiene al 100% la gestione unica attuale.</li>
        <li><strong>Studia e pianifica a parte solo i paragrafi nuovi</strong>: dalla scheda delle corsie puoi avviare <strong>▶ Prima passata</strong> (con tastiera, dettatura o scrittura a mano) solo sui paragrafi da studiare e metterli subito in <strong>✨ Ripasso a parte</strong> (da domani o oggi) senza toccare il calendario del resto della sezione.</li>
        <li><strong>Ripassa solo i paragrafi già studiati e riunisci quando vuoi</strong>: <em>Leggi</em>, <em>Cloze</em>, <em>Pagina bianca</em> e <em>Orale</em> si filtrano automaticamente sulla corsia scelta; quando hai consolidato i nuovi paragrafi, <strong>✓ Integrato</strong> o <strong>↺ Riunisci tutto</strong> riporta la sezione al blocco unico.</li>
      </ul>` },
  { v: "4.57", title: "outliner delle mappe: Invio sposta il testo dopo il cursore in un nuovo ramo allo stesso livello", html: `      <ul>
        <li><strong>Invio nell’outliner delle mappe (vista Elenco)</strong>: premendo <strong>Invio</strong> sia a fine riga sia in mezzo a una frase (su PC e su tastiere Android/tablet), il testo dopo il cursore viene spostato automaticamente in un <strong>nuovo ramo fratello allo stesso livello</strong>, conservando grassetti, corsivi, sottolineature e colori e posizionando il cursore all’inizio del nuovo ramo.</li>
      </ul>` },
  { v: "4.56", title: "Trascina subito visibile nel PDF e trascinamento testo nelle mappe mentali ripristinato", html: `      <ul>
        <li><strong>Pannello Trascina subito raggiungibile</strong>: aggiunto il pulsante rapido <strong>🧲 Trascina</strong> direttamente nella barra in alto del lettore PDF (con contatore delle bozze) e rese visibili tutte e 6 le schede del pannello laterale andando a capo, così <em>Trascina</em> non resta più tagliata fuori a destra.</li>
        <li><strong>Trascinamento testo dal PDF alle Mappe (e a Trascina) corretto</strong>: ampliata la tolleranza di <code>inSelection</code> anche sugli spazi tra parole selezionate (prima cliccando uno spazio la selezione spariva invece di partire il trascinamento), con evidenziazione del nodo bersaglio nella mappa e aggiunta diretta al nodo su cui rilasci (anche tra finestra principale e <em>Affianca</em>).</li>
        <li><strong>“Alla mappa” anche dalle Sezioni</strong>: nella barra di selezione di <em>Leggi</em> compare ora <strong>Alla mappa</strong> (oltre che nel PDF), così puoi inviare testo nella mappa aperta con 1 tocco anche su tablet/S Pen.</li>
      </ul>` },
  { v: "4.55", title: "test di ricostruzione delle mappe mentali (riordina e ricollega i rami a memoria)", html: `      <ul>
        <li><strong>🧩 Ricostruisci la mappa (nella scheda Mappe e in 🎯 Allenamento)</strong>: toglie i rami dalla mappa e li mescola nel banco per ricostruirla a memoria — ideale per vie nervose, classificazioni e cascate fisiopatologiche.</li>
        <li><strong>Due modalità + filtro per singolo ramo</strong>: scegli tra <strong>Con scheletro</strong> (riempi gli slot <code>?</code> guidati) e <strong>Da zero (libera)</strong> (parti solo dal titolo, ricollega ogni ramo al genitore giusto e riordina i fratelli con <code>↑ / ↓</code>). Puoi esercitarti su tutta la mappa, su un singolo ramo principale o solo sui primi due livelli, sia toccando (S Pen / tablet) sia trascinando (PC).</li>
        <li><strong>Verifica dettagliata, Indizio e “? Non so”</strong>: controlla sia il collegamento gerarchico sia l’<strong>ordine sequenziale</strong> (verde esatto, ambra ordine errato, rosso ramo errato con correzione), permette di <strong>ripetere solo gli sbagliati</strong> mantenendo fissi quelli giusti e di segnare gli errori nei punti deboli della mappa.</li>
      </ul>` },
  { v: "4.54", title: "fix critico lettore PDF: Evidenzia, Sottolinea e Barra di nuovo funzionanti su tutti i PDF", html: `      <ul>
        <li><strong>Risolto il blocco di Evidenzia / Sottolinea / Barra con S Pen sui PDF testuali</strong>: rimossa la regola <code>user-select: none</code> che dalla v4.50 si applicava anche alle pagine con testo quando rilevava la S Pen e impediva a Chrome/Android di creare la selezione.</li>
        <li><strong>Selezione e applicazione ancora più robuste</strong>: aggiunto il calcolo diretto del <code>Range</code> dai punti di trascinamento (con fallback automatico a fascia/riga libera sui PDF ibridi o OCR incompleti), supporto completo a <code>TreeWalker</code> per i livelli di testo con ricerche evidenziate e variabili <code>--scale-round-x/y</code> per <code>pdf.js</code>.</li>
        <li><strong>Applicazione immediata su testo già selezionato</strong>: se selezioni prima una frase e poi tocchi <em>Evidenzia</em>, <em>Sottolinea</em>, <em>Barra</em> o un colore nella barra in alto, la selezione non sparisce e l’annotazione viene applicata subito.</li>
      </ul>` },
  { v: "4.53", title: "spostamento rapido delle immagini già presenti (in Leggi, Lightbox e Modifica)", html: `      <ul>
        <li><strong>Sposta in 1 tocco direttamente da Leggi</strong>: su ogni immagine compare il pulsante discreto <strong>↕ Sposta</strong> (presente anche aprendo l’immagine a schermo intero), per spostarla subito in un altro paragrafo (<code>H2/H3/H4</code>), in cima, in fondo, in un nuovo paragrafo oppure <strong>in un’altra sezione</strong> (sempre con <em>Annulla</em>). Puoi anche trascinarla direttamente sopra un paragrafo.</li>
        <li><strong>Blocchi immagine gestibili in Modifica → Anteprima</strong>: le immagini non sono più bloccate nel codice, ma hanno una barra dedicata con <strong>↑</strong>, <strong>↓</strong>, <strong>📑 Paragrafo…</strong>, <strong>✎</strong> (didascalia) e <strong>🗑</strong>, oltre al <strong>trascinamento diretto</strong> sopra o sotto qualsiasi altro blocco con linea azzurra di anteprima.</li>
      </ul>` },
  { v: "4.52", title: "scelta paragrafo per i ritagli dal PDF + filtri flashcard stile Anki (con Sospese)", html: `      <ul>
        <li><strong>Scelta del paragrafo per immagini dal PDF / lazo</strong>: ritagliando un’immagine da un PDF (sia con <em>Ritaglia</em> e invio diretto in <em>Affianca</em>, sia dal pannello <em>Figure</em> o con <em>📋 Incolla img</em> in <em>Leggi</em>), l’app ora ti chiede in quale paragrafo (<code>H2/H3/H4</code>) inserirla, con filtro rapido, opzione <em>In cima / In fondo</em> e <em>＋ Crea nuovo paragrafo</em>.</li>
        <li><strong>Filtri Flashcard stile Anki + gestione Sospese</strong>: nella pagina principale <em>Flashcard</em>, dentro ogni mazzo e nella scheda <em>Flashcard</em> di ogni sezione arrivano i filtri rapidi <strong>⏸ Sospese</strong>, <strong>Oggi</strong>, <strong>Nuove</strong>, <strong>Apprendimento</strong>, <strong>Giovani (&lt;21g)</strong>, <strong>Mature (≥21g)</strong>, <strong>Sbagliate</strong>, <strong>Sanguisughe</strong>, <strong>Rimandate</strong>, <strong>Occlusioni</strong> e <strong>Con nota</strong> (oltre alla sintassi <code>is:suspended</code>, <code>is:due</code>, <code>#tag</code> e all’ordinamento per scadenza, errori, facilità o intervallo).</li>
        <li><strong>Riattivazione in 1 tocco o in blocco</strong>: su ogni carta sospesa trovi subito <strong>▶ Riattiva</strong>, nel filtro <em>Sospese</em> il tasto <strong>▶ Riattiva tutte</strong>, e in <em>Seleziona</em> i pulsanti di blocco <strong>▶ Riattiva</strong> e <strong>⏸ Sospendi</strong>.</li>
      </ul>` },
  { v: "4.51", title: "Scrivi a mano completo come il Blocco note + righe, quadretti e puntini ben visibili ovunque", html: `      <ul>
        <li><strong>Scrivi a mano sugli appunti (in Leggi) con tutte le funzioni del Blocco note</strong>: Penna, Evidenziatore separato (6 Stabilo Boss Pastello + 9 Classici), Gomma per tratto o per area (doppio tocco), Lazo (seleziona, sposta, ridimensiona, cambia colore/spessore, duplica, elimina), 7 Forme e frecce (piene o vuote), Testo, Mano/Scorri, Colore personalizzato, slider spessore con <code>− / +</code>, tieni ferma la penna per linee dritte, Annulla/Ripeti, Svuota e Solo penna (<code>✍︎</code>).</li>
        <li><strong>Inserisci “Scrivi a mano” (in Modifica e Flashcard) potenziato al Blocco note completo</strong>: ora dispone anche di Evidenziatore pastello, Lazo, Forme/frecce con <code>＋ Ramo</code> e <code>Aa</code>, Testo, Zoom, Tela infinita (<code>∞</code>), sfondo righe/quadretti/puntini/bianco e ritaglio automatico dell’immagine inserita.</li>
        <li><strong>Righe, quadretti e puntini molto più nitidi ovunque</strong>: aumentato sensibilmente il contrasto della carta nel Blocco note (in tutti i temi), nei fogli aggiunti ai PDF (aggiunto anche il foglio a puntini), nelle miniature dell’archivio e nelle esportazioni PNG/PDF.</li>
      </ul>` },
  { v: "4.50", title: "lettore PDF: evidenzia, sottolinea e scrivi sempre anche su appunti a mano e scansioni", html: `      <ul>
        <li><strong>Evidenzia, Sottolinea e Barra su PDF da app di appunti e scansioni</strong>: risolto il blocco su tablet/S Pen per cui trascinando l’evidenziatore la pagina scorreva senza evidenziare. Ora con la S Pen (o su pagine scansionate) il tratto resta bloccato sulla pagina, mentre con il dito scorri normalmente.</li>
        <li><strong>Supporto automatico per PDF ibridi</strong>: anche se un PDF di appunti a mano o una scansione ha qualche parola selezionabile (es. un titolo o un numero di pagina), passando sopra le parti scritte a mano o le immagini l’app passa in automatico all’evidenziazione/sottolineatura a fascia libera, accettando anche tratti perfettamente orizzontali.</li>
        <li><strong>Testo e linee proporzionati su scansioni ad alta risoluzione</strong>: lo strumento <em>Testo</em>, le sottolineature e la penna si adattano automaticamente alle coordinate delle pagine grandi (es. esportate da Samsung Notes, GoodNotes o scanner) e non falliscono mai su cattura del puntatore.</li>
      </ul>` },
  { v: "4.49", title: "Prima passata e Pagina bianca: scrivi a mano o detta a voce", html: `      <ul>
        <li><strong>Prima passata (Copri e ripeti) con 3 modalità</strong>: scegli liberamente tra <strong>⌨️ Tastiera</strong>, <strong>🎙️ Detta</strong> (con trascrizione live e correzione automatica dei termini medici della sezione) e <strong>✍️ A mano</strong> (lavagna S Pen ad alto contrasto in modalità scura/notte con spessore persistente <code>− / +</code>). Puoi alternarle sullo stesso blocco senza perdere nulla.</li>
        <li><strong>Confronto visivo nella Verifica</strong>: se hai richiamato il blocco scrivendo a mano, nella fase <em>3. Verifica</em> compare l’anteprima nitida della tua grafia direttamente sopra gli appunti originali. Anche nella domanda <em>❓ Collega (Perché?)</em> puoi dettare la risposta.</li>
        <li><strong>Anche in Pagina bianca e Ripasso nuove aggiunte</strong>: aggiunti i pulsanti rapidi <strong>✍️ Scrivi a mano</strong> e <strong>🎙️ Detta</strong> anche nella scheda <em>Pagina bianca</em> e nel ripasso a parte delle nuove aggiunte.</li>
      </ul>` },
  { v: "4.48", title: "trascina e incolla immagini ovunque (lazo S Pen, multischermo e PDF in Affianca)", html: `      <ul>
        <li><strong>Trascina immagini direttamente nelle sezioni</strong>: in <em>Leggi</em>, <em>Modifica (Anteprima e Codice)</em> e nell’<em>Editor Flashcard</em> puoi trascinare un’immagine (dal lazo S Pen / Selezione intelligente, Samsung Notes, Galleria, browser o PC) direttamente sul paragrafo o blocco desiderato: una linea luminosa mostra il punto esatto di inserimento.</li>
        <li><strong>📋 Incolla img in 1 tocco</strong>: se con il lazo S Pen usi <em>Copia</em>, il pulsante <strong>📋 Incolla img</strong> (in <em>Leggi</em> e in <em>Modifica</em>, oltre a <code>Ctrl+V</code> ovunque) salva e inserisce subito l’immagine dagli appunti senza aprire la tastiera.</li>
        <li><strong>Invio 1-tocco dal PDF in Affianca</strong>: quando hai le slide PDF da un lato e una sezione dall’altro, lo strumento <em>Ritaglia</em> del PDF mostra subito <strong>➜ Invia a “[Nome sezione]”</strong> e inserisce il ritaglio direttamente nella sezione aperta (anche nel cursore di Modifica).</li>
      </ul>` },
  { v: "4.47", title: "blocco note: pagine A4 consecutive pulite, centrate e zoom senza salti", html: `      <ul>
        <li><strong>Stop alle pagine A4 vuote fantasma</strong>: il conteggio dei fogli A4 consecutivi (<code>A4 · 2</code>, <code>A4 · 3</code>…) ora è indipendente dallo zoom e dall’altezza dello schermo; rimpicciolendo non compaiono più fogli vuoti in fondo, e quelli già creati in precedenza vengono ripuliti automaticamente all’apertura.</li>
        <li><strong>Fogli A4 centrati e con bordi nitidi</strong>: a zoom inferiore al 100% il foglio resta centrato su un fondale più scuro con contorno visibile. Eventuali appunti già scritti oltre il margine destro restano sempre raggiungibili scorrendo orizzontalmente (e non vengono più tagliati né a schermo né in PNG/PDF).</li>
        <li><strong>Zoom con due dita fluido e preciso</strong>: eliminati gli scatti e i salti durante il pizzico; l’esportazione PDF di fogli multi-A4 divide automaticamente in pagine A4 vere.</li>
      </ul>` },
  { v: "4.46", title: "Google Docs, file .md/.zip/.csv, salva risposte da Fonti e ricerca unica in sezioni + PDF", html: `      <ul>
        <li><strong>🔍 Cerca in tutte le fonti (sezioni + testo dei PDF)</strong>: nuova voce <strong>Cerca fonti</strong> nel menu <em>Strumenti</em> con filtro per materia, scheda dedicata <strong>Sezioni + PDF</strong>, ricerca multi-parola senza accenti, stato di indicizzazione dei PDF con avvio rapido e pulsante <code>⇆</code> per aprire qualsiasi risultato in Affianca. Anche la barra di ricerca dentro ogni notebook/cartella e <code>Ctrl+K</code> cercano ora nel testo completo dei PDF.</li>
        <li><strong>Importa da Google Docs (via <code>sync-notebook.gs</code> v4)</strong>: nuova scheda <em>Google Docs</em> in <strong>Importa</strong> con vista <em>Recenti</em> (trovi subito le note appena esportate da Gemini Notebook con <em>Esporta in Documenti</em>), <em>Cartelle</em> e <em>Cerca su Drive</em>. Preserva titoli, grassetti, elenchi, tabelle e schemi ASCII e aggiorna le sezioni già importate senza doppioni.</li>
        <li><strong>Importa diretto <code>.md</code>, <code>.zip</code> e flashcard <code>.csv</code></strong>: nuova scheda <em>File .md / .zip / .csv</em> in <strong>Importa</strong> per caricare note in blocco (creando anche le sottocartelle dallo ZIP) e mazzi di flashcard CSV (es. da Gemini Notebook o Anki) saltando i doppioni.</li>
        <li><strong>Salva risposte di “Chiedi alle tue fonti”</strong>: sotto ogni risposta di <code>#/ask</code> trovi <strong>💾 Salva come nuova sezione</strong>, <strong>＋ Aggiungi a una sezione</strong> e <strong>Copia</strong>, mantenendo tutti i rimandi cliccabili alle pagine dei PDF e alle sezioni.</li>
      </ul>` },
  { v: "4.45", title: "lavagna delle flashcard: tratto nitido in modalità notte e spessore fisso", html: `      <ul>
        <li><strong>Tratto sempre nitido in modalità notte / scura</strong>: l’inchiostro della lavagna ora si adatta dinamicamente al tema (bianco luminoso <code>#f4f8fc</code> in tema Scuro e anche con il filtro Notte attivo, blu scuro su tema Chiaro/Carta) e si ridisegna subito anche cambiando tema a lavagna aperta. Aggiunti 5 colori rapidi ad alto contrasto (Inchiostro, Azzurro, Rosso, Verde, Giallo).</li>
        <li><strong>Spessore fisso tra una risposta e l’altra</strong>: lo spessore scelto (regolabile con i tasti <strong>− / +</strong> a scatti di <code>0,5</code> da <code>1</code> a <code>10</code>) resta salvato sia quando premi <em>Mostra la risposta</em>, sia passando alle flashcard successive e al riavvio dell’app.</li>
      </ul>` },
  { v: "4.44", title: "sottolineature colorate nelle sezioni (stessa palette Stabilo Pastello + classici del PDF)", html: `      <ul>
        <li><strong>Sottolineature colorate in Leggi &amp; Cloze</strong>: nella barra di selezione e nel menu del tasto destro trovi il selettore rapido <strong>🖍 / <u>S</u></strong> che trasforma la palette nei <strong>6 Stabilo Boss Pastello + 9 classici</strong> per sottolineare (con la tua eventuale legenda colori del PDF visibile al passaggio del mouse).</li>
        <li><strong>Modifica (Anteprima e Codice) &amp; Editor Flashcard</strong>: nuovo selettore <strong><u>S</u> ▾</strong> con i 6 Stabilo Pastello, i 9 classici, il colore tema e <em>✕ Togli</em>. Puoi anche combinare evidenziatore e sottolineatura colorata sullo stesso testo (es. giallo crema + sottolineatura rossa) o cambiare colore con un tocco.</li>
        <li><strong>Esportazione dal lettore PDF fedele</strong>: quando crei appunti dalle evidenziazioni di un PDF, anche le sottolineature conservano esattamente il colore scelto sul PDF.</li>
      </ul>` },
  { v: "4.43", title: "schemi ASCII da NotebookLM: blocco dedicato, resa nitida e modifica diretta", html: `      <ul>
        <li><strong>Rilevamento e isolamento automatico</strong>: copiando uno schema ASCII da <strong>NotebookLM / Gemini</strong> (alberi <code>├── └──</code>, riquadri <code>┌─┐ │ └─┘</code>, diagrammi <code>+---+</code> o flussi con frecce) in <em>Importa</em>, <em>Modifica</em> o <em>Anteprima</em>, viene racchiuso in un blocco <code>\`\`\`ascii</code> indipendente con righe vuote prima e dopo — anche nelle sezioni già salvate.</li>
        <li><strong>Resa visiva pulita e allineata</strong>: nuovo riquadro <strong>Schema ASCII</strong> con carattere monospazio, interlinea calibrata per connettere senza spazi le linee verticali <code>│</code>, scorrimento orizzontale fluido, protezione da corruzioni di collegamenti/cloze interni e tasto <strong>Copia</strong>.</li>
        <li><strong>Modifica diretta e paragrafo a sé in 1 tocco</strong>: in <em>Modifica → Anteprima</em> gli schemi ASCII non sono più bloccati nel codice, ma si modificano direttamente dentro un editor monospazio dedicato (con <code>Tab</code> a 2 spazi), tasto <strong>＋ Titolo</strong> per trasformarli subito in un paragrafo richiudibile con titolo <code>H3</code>, pulsante <strong>ASCII</strong> nella barra del blocco per convertire o sciogliere qualsiasi paragrafo e voce <strong>📐 Schema ASCII</strong> in <em>＋ Inserisci ▾</em>.</li>
      </ul>` },
  { v: "4.42", title: "Affianca completo: tutte le funzioni intatte anche nel pannello affiancato", html: `      <ul>
        <li><strong>Sezioni complete in Affianca</strong>: aprire una sezione di fianco non mostra più solo il testo ridotto, ma l’intera sezione con tutte le schede (<em>Cloze, Leggi, Mappe, Mappe HTML, Pagina bianca, Orale, Domande, Quiz, Flashcard, Video, Audio, Modifica</em>), gli evidenziatori <em>Stabilo Pastello</em>, <em>Prima passata</em>, <em>Scrivi a mano</em>, <em>Ascolta</em>, <em>Etichette</em>, <em>↺ Ripasso</em> e <em>🔀 Unisci</em>.</li>
        <li><strong>Lettore PDF completo + mappa bidirezionale</strong>: confermate tutte le funzioni del lettore PDF (evidenziatori pastello, penna, occlusioni, pannello, fogli A4, Ascolta, Altro ▾); <em>Manda alla mappa</em> ora funziona in entrambe le direzioni tra pagina principale e pannello Affianca, senza conflitti né perdita di modifiche.</li>
        <li><strong>Nuova scheda “App” in Affianca</strong>: oltre a <em>Sezione</em>, <em>PDF</em> e <em>Mappa</em>, puoi affiancare qualsiasi strumento completo dell’app (<em>Allenamento/Quiz, Atlante di anatomia, Atlante diagnostico, Flashcard, Note cliniche, Domande d’esame, Laboratorio, Casi clinici, Glossario, Farmacologia…</em>) con tasto <code>‹</code> Indietro dedicato e sincronizzazione live tra le due finestre.</li>
      </ul>` },
  { v: "4.41", title: "evidenziatori uniformati in tutta l’app (Stabilo Boss Pastello + classici)", html: `      <ul>
        <li><strong>Palette unica Stabilo Boss Pastello + classici ovunque</strong>: stessi 6 colori Stabilo Pastello per primi (<em>Giallo crema, Pesca pastello, Rosa pastello, Lilla pastello, Azzurro nuvola, Verde menta</em>) seguiti dai 9 classici, con tonalità e divisore identici in tutta l’app.</li>
        <li><strong>Leggi &amp; Cloze (barra selezione e tasto destro)</strong>: aggiunti tutti e 6 gli Stabilo Pastello prima dei colori classici.</li>
        <li><strong>Scrivi a mano sugli appunti</strong>: aggiunti gli Stabilo Pastello accanto alle penne classiche, con resa trasparente calibrata come nel lettore PDF.</li>
        <li><strong>Editor Flashcard</strong>: il pulsante evidenziatore apre ora il selettore completo Stabilo Pastello + classici + <em>Sottolinea</em> + <em>✕ Togli</em>, identico a Modifica.</li>
        <li><strong>Blocco note a mano</strong>: evidenziatore aggiornato dai vecchi 4 colori a tutta la palette Stabilo Pastello + classici (con Giallo crema predefinito e opacità calibrata).</li>
      </ul>` },
  { v: "4.40", title: "unisci più sezioni (con AI o manuale) e ripasso a parte per le nuove aggiunte", html: `      <ul>
        <li><strong>🔀 Unisci 2 o più sezioni</strong>: disponibile direttamente in cima a ogni sezione (<em>🔀 Unisci</em>) e dal menu del notebook o di una cartella (<em>Altro ⋯ / Opzioni ⋯</em>). Rileva automaticamente le possibili sezioni doppie con titoli simili e permette di fonderle con l’<strong>AI</strong> (rimuovendo i doppioni senza perdere dettagli), dentro uno <strong>schema fisso</strong> oppure <strong>accodandole senza AI</strong>.</li>
        <li><strong>Sicurezza sulle sezioni secondarie</strong>: l’eliminazione automatica è <strong>disattiva di default</strong>; le sezioni secondarie vengono rinominate con il prefisso <code>[Unita]</code> così puoi verificarle ed eliminarle tu con calma, mentre flashcard, domande, mappe, PDF, lezioni audio, domande d’esame e fogli del blocco note vengono trasferiti nella sezione finale.</li>
        <li><strong>✨ Ripasso a parte per le nuove aggiunte</strong>: il ripasso della sezione principale resta invariato; nell’anteprima della fusione (e in qualunque momento dal pulsante <em>↺ Ripasso</em>) l’app evidenzia i paragrafi nuovi e ti permette di creare un <strong>ripasso separato</strong> (Cloze, Leggi, Pagina bianca, Orale) che compare in cima alla sezione e nella scheda <strong>Ripasso</strong> finché non lo segni <em>✓ Integrato</em>.</li>
      </ul>` },
  { v: "4.39", title: "nuova sezione Allenamento: tutti i quiz, Occludi, Etichette e strumenti interattivi insieme", html: `      <ul>
        <li><strong>Nuova sezione 🎯 Allenamento (menu Strumenti e Altro)</strong>: raccoglie in un unico posto tutti gli esercizi interattivi di tutta l’app, filtrabili per <strong>materia</strong> e con barra di ricerca live multi-parola.</li>
        <li><strong>Visivo & Occludi</strong>: accesso diretto a tutti gli schemi con <em>Etichette</em> (con anteprima dell’immagine), alle <em>Flashcard a occlusione</em> (sessione dedicata solo occlusioni), ai <em>PDF con riquadri Occludi</em> (si aprono già sulla pagina giusta in modalità ripasso occlusioni), ai <em>Quiz visivi degli Atlanti</em> e alle <em>Mappe mentali in modalità quiz</em>.</li>
        <li><strong>Quiz & Esame · Richiamo & Orale · Clinica & Lab</strong>: <em>Quiz di discriminazione</em> (per materia, cartella o sezione), <em>Simulazioni d’esame</em>, <em>Domande delle sezioni</em>, <em>Banca domande d’esame</em>, <em>Cloze</em> (con punti deboli in cima), <em>Interrogazione AI</em>, <em>Pagina bianca / Orale</em>, <em>Diagnosi differenziale</em>, <em>Laboratorio</em>, <em>Casi clinici</em> e <em>Confronto farmaci</em>.</li>
        <li><strong>🎯 Proponimi un esercizio</strong>: pesca in automatico un esercizio mirato dando priorità alle sezioni in scadenza, ai punti deboli al semaforo e alle occlusioni pronte.</li>
      </ul>` },
  { v: "4.38", title: "pagine più ampie, cartelle ordinate e azioni divise per scopo", html: `      <ul>
        <li><strong>Spazio molto più ampio su PC e tablet</strong>: la larghezza massima di sezioni, cartelle e appunti passa da <code>820px</code> a <strong>1220px</strong> (e il testo delle sezioni sfrutta tutto lo spazio disponibile, ideale per tabelle e schemi larghi) mantenendo il centraggio perfetto anche con Blocco note, StudyHub o Affianca aperti.</li>
        <li><strong>Card delle cartelle ridisegnate</strong>: icona, badge dei ripassi e menu <code>⋯</code> stanno ordinati nella riga in alto, così il titolo occupa tutta la larghezza della card senza mai spezzarsi a metà parola e tutte le cartelle hanno altezza uniforme.</li>
        <li><strong>Intestazione di notebook e cartelle più pulita</strong>: pulsanti divisi in due gruppi visivi (<em>Crea / Importa</em> a sinistra, <em>Studia / Opzioni</em> a destra) e titoli di sezione <em>Cartelle</em> / <em>Sezioni</em> con contatore.</li>
      </ul>` },
  { v: "4.37", title: "barra di ricerca in tutte le schermate di selezione delle sezioni", html: `      <ul>
        <li><strong>Ricerca rapida nelle Domande d’esame, Flashcard, Cartelle, PDF e Lezioni</strong>: sostituiti i lunghi menu a tendina e gli elenchi senza filtro con barre di ricerca istantanee (anche su più parole staccate tra titolo e cartella, es. <code>cerv ped</code> o <code>telenc aree</code>).</li>
        <li><strong>Elenco compatto e scorrevole</strong>: i risultati restano dentro un riquadro ordinato senza coprire i pulsanti di salvataggio; nelle cartelle il conteggio delle sezioni spuntate resta salvato mentre filtri.</li>
        <li><strong>Collegamento segnalibri PDF e Lezioni audio più veloce</strong>: ogni segnalibro e ogni lezione apre un selettore con ricerca immediata invece di un menu infinito.</li>
      </ul>` },
  { v: "4.36", title: "tabelle copiate da Gemini Notebook / NotebookLM sempre integre", html: `      <ul>
        <li><strong>Riparazione automatica delle tabelle</strong>: le tabelle copiate da <strong>Gemini Notebook / NotebookLM</strong> (spesso spezzate su più righe con righe vuote tra una cella e l’altra o con <code>| |</code> tra una riga e la successiva) vengono ricostruite automaticamente in tabelle pulite, sia quando le incolli/importi sia nelle sezioni già salvate.</li>
        <li><strong>Incolla anche tabelle selezionate dalla pagina</strong>: se selezioni una tabella direttamente dallo schermo e la incolli in <em>Importa</em> o in <em>Modifica</em>, viene convertita subito in tabella Markdown.</li>
        <li><strong>Simboli scientifici leggibili</strong>: formule inline come <code>$\rightarrow$</code>, frecce, lettere greche e simboli clinici (<code>α, β, γ, Δ, μ, ±, ≤, ≥, ↑, ↓, →</code>) vengono convertiti automaticamente in simboli puliti.</li>
      </ul>` },
  { v: "4.35", title: "zoom di tutta l’app, annulla/riparti ripasso, archivio blocco note per cartelle", html: `      <ul>
        <li><strong>Zoom di tutta l’app</strong>: interfaccia subito più leggibile (+12% di partenza) e regolabile a piacere dall’<strong>85% al 150%</strong> in <em>Impostazioni → Lettura e aspetto</em> oppure al volo da <strong>Altro</strong> (tasti <strong>A− / A+</strong>). Sistemato anche lo zoom a due dita e con rotellina nei PDF, in Affianca, nelle Mappe e nel Blocco note.</li>
        <li><strong>Gestione del ripasso (↺ Ripasso)</strong>: subito dopo aver votato compare <strong>Annulla</strong> nel messaggio in basso; in cima a ogni sezione pianificata il pulsante <strong>↺ Ripasso</strong> permette di <em>annullare l’ultimo ripasso</em>, <em>rimettere l’argomento in primo apprendimento</em> (ripasso fissato a domani, senza penalità) oppure <em>toglierlo dal ripasso</em> (torna Nuova).</li>
        <li><strong>Archivio completo del Blocco note</strong>: aprendo <strong>Blocco note</strong> dal menu (o l’icona <strong>🗂</strong> nel pannello) trovi tutte le pagine scritte a mano in ogni sezione — insieme ai <strong>fogli aggiunti dentro i PDF</strong> — organizzate per <strong>materia, cartelle e sottocartelle</strong> con anteprime reali e ricerca.</li>
      </ul>` },
  { v: "4.34", title: "Rimetti le etichette senza indizi geometrici", html: `      <ul>
        <li><strong>🙈 Senza indizi (attivo di default)</strong>: nel vassoio in basso tutte le etichette stanno dentro <strong>tessere di dimensioni identiche</strong>, senza rivelare quali ritagli sono corti, larghi o su più righe.</li>
        <li><strong>Maschere mimetizzate e bersagli standardizzati</strong>: sull’immagine il testo nascosto viene coperto automaticamente con il colore di sfondo della pagina intorno al ritaglio, mentre al centro compare un <strong>bersaglio numerato identico per tutti</strong> (e anche da occupato mantiene una misura uniforme finché non controlli).</li>
        <li><strong>Passa a 📐 Riquadri reali con un tocco</strong>: il pulsante in alto permette di tornare alla vista classica quando serve; le etichette confermate giuste con <em>Controlla</em> o <em>Soluzione</em> si incastrano subito nella loro posizione originale sullo schema.</li>
      </ul>` },
  { v: "4.33", title: "blocco note molto più fluido su tablet e S Pen", html: `      <ul>
        <li><strong>Scrittura fluida senza blocchi</strong>: rimosso il conflitto tra tela <code>desynchronized</code> e <strong>Filtro luce blu</strong> (<code>mix-blend-mode: multiply</code>) che su Android bloccava l’aggiornamento del tratto per 1–2 secondi durante la scrittura.</li>
        <li><strong>Cache dei colori e rendering a batch</strong>: eliminato il ricalcolo dello stile (<code>getComputedStyle</code>) a ogni punto della penna, raggruppati i segmenti curvi e le righe/quadretti dello sfondo in un unico passaggio grafico e sincronizzato il disegno con il refresh dello schermo (<code>requestAnimationFrame</code>).</li>
        <li><strong>Salvataggio intelligente</strong>: il salvataggio in archivio ora attende una pausa di 2 secondi e non parte mai mentre la penna è appoggiata sullo schermo, evitando micro-scatti tra una parola e l’altra.</li>
      </ul>` },
  { v: "4.32", title: "blocco note: pulsanti − e + per lo spessore della penna", html: `      <ul>
        <li><strong>Controllo preciso dello spessore nel blocco note</strong>: aggiunti i tasti <strong>−</strong> e <strong>+</strong> affiancati allo slider per regolare la dimensione del tratto a scatti di <code>0,5</code> (da <code>1</code> a <code>20</code>), anche tenendoli premuti.</li>
      </ul>` },
  { v: "4.31", title: "pulsante «Non so» in tutti i quiz e ripasso mirato delle lacune", html: `      <ul>
        <li><strong>? Non so in tutti i quiz</strong>: aggiunto il pulsante <em>Non so</em> nei <strong>Quiz di discriminazione</strong> (Smistamento, A vs B, Sequenza e Trova l’intruso), nella <strong>Diagnosi differenziale</strong> (entrambi gli esercizi), in <strong>Indovina dall’immagine</strong> (Atlanti) e nella <strong>Simulazione d’esame</strong> (tasto <code>1</code>), così non devi mai tirare a indovinare.</li>
        <li><strong>Lacune conteggiate a parte</strong>: la risposta corretta viene mostrata subito con la spiegazione (e il tasto <code>＋ Flashcard</code> nei quiz di discriminazione), ma i <em>Non so</em> sono separati dagli errori veri (<code>✓ esatte · ✗ sbagliate · ? non so</code>).</li>
        <li><strong>↻ Ripassa errori e Non so</strong>: alla fine di ogni Quiz di discriminazione puoi ripetere con un tocco solo le domande sbagliate o saltate con <em>Non so</em>.</li>
      </ul>` },
  { v: "4.30", title: "editor potenziato: fusione AI di più fonti, gestione visuale dei paragrafi e vista Anteprima/Codice", html: `      <ul>
        <li><strong>✨ Fondi più fonti e riordina (AI)</strong>: nuova modalità predefinita in <em>Modifica</em> per accorpare testi disordinati da più fonti (libro, slide, NotebookLM) eliminando i duplicati senza perdere dettagli unici; include opzione per mantenere i titoli esistenti, campo per indicazioni extra, riquadro per <strong>incollare una seconda fonte</strong> direttamente da fondere e anteprima <em>Dopo / Prima / Codice</em> con conteggio delle ridondanze rimosse.</li>
        <li><strong>📑 Gestione visuale dei paragrafi</strong>: pannello <em>Paragrafi</em> con elenco di tutti i titoli <code>H2/H3/H4</code> per saltare subito, spostare interi paragrafi con <code>↑ ↓</code>, cambiare livello (<code>← →</code>), rinominare (<code>✎</code>), unire due paragrafi (<code>🔗</code>) o aggiungerli al volo.</li>
        <li><strong>Barra del blocco attivo e strumenti comodi</strong>: cambia tipo al blocco con <code>T · H2 · H3 · H4</code>, sposta singoli blocchi, inserisci nuovi paragrafi/titoli sotto o in fondo; <strong>↶ Annulla / ↷ Ripeti</strong>, vista <strong>Anteprima | Codice | Entrambi</strong> (affiancata su schermo largo), <strong>🔍 Trova e sostituisci</strong> (<code>Ctrl+F</code>), elenco numerato <code>1.</code>, evidenziatori <strong>Stabilo Pastello</strong> per primi e salvataggio rapido con <code>Ctrl+S</code>.</li>
      </ul>` },
  { v: "4.29", title: "flashcard da testo selezionato: elenchi annidati integri e pulsante Elenco sistemato", html: `      <ul>
        <li><strong>Flashcard (e Note cliniche) da elenchi puntati annidati</strong>: risolto il bug per cui selezionando un elenco con più livelli di rientro venivano cancellate tutte le voci padre e si perdevano i rientri. Ora vengono mantenute tutte le voci e la gerarchia completa (<code>- </code>, <code>  - </code>, <code>    - </code>…).</li>
        <li><strong>Pulsante “Elenco” nell’editor delle flashcard e nel codice delle sezioni</strong>: selezionando una o più righe e toccando <em>Elenco</em>, il testo non viene più cancellato ma trasformato in elenco puntato (toccando di nuovo lo toglie), mantenendo la selezione pronta per rientrare subito con <code>→</code> o <code>Tab</code>.</li>
      </ul>` },
  { v: "4.28", title: "sincronizzazione di Preferiti del menu laterale e “Riprendi”", html: `      <ul>
        <li><strong>Preferiti del menu laterale sincronizzati</strong>: le voci fissate con la stellina ★ in cima alla barra laterale si sincronizzano con Google Drive (e nei backup) e si uniscono automaticamente se le modifichi da due dispositivi diversi.</li>
        <li><strong>“Riprendi” sincronizzato tra dispositivi</strong>: l’ultima sezione studiata (con la scheda aperta e il punto relativo della pagina) segue automaticamente il dispositivo più recente, aggiornando subito sia la barra laterale sia la scheda in Home.</li>
      </ul>` },
  { v: "4.27", title: "nuovo logo e set completo di icone PWA", html: `      <ul>
        <li><strong>Nuovo logo dell’app</strong>: quaderno medico in stile <em>vetrino</em> (sfondo ottanio scuro, dorso turchese, segnalibro ed evidenziatore giallo crema pastello, scheda retrostante e badge croce medica), aggiornato sia nella barra laterale sia come favicon vettoriale (<code>icon.svg</code>).</li>
        <li><strong>Icone PWA e scorciatoie rigenerate</strong>: aggiornate <code>icon-192</code>, <code>icon-512</code>, <code>icon-maskable-512</code> (per la schermata Home Android), <code>icon-monochrome-512</code> (icone a tema Android) e le 4 icone delle scorciatoie rapide.</li>
      </ul>` },
  { v: "4.26", title: "Prima passata: dividi/unisci blocchi, fix 🙈 Oscura con cloze e == Cloze su tablet", html: `      <ul>
        <li><strong>Modifica la suddivisione dei blocchi (✂️ Dividi e 🔗 Unisci)</strong>: in <em>Prima passata</em> tocca <strong>✂️ Dividi</strong> sul blocco per separare con un tocco singole voci principali (es. <em>Psalterium</em> e <em>Corpo del Fornice</em>) o unirle ai blocchi vicini; dal menu <em>Blocco ▾</em> in alto puoi anche cambiare al volo il preset (<em>Per titoli · Standard · Ogni voce</em>). La suddivisione si salva sulla sezione.</li>
        <li><strong>Fix 🙈 Oscura</strong>: risolto il bug per cui i blocchi che avevano già termini <code>==cloze==</code> dicevano “Non ci sono dettagli da oscurare”. Ora oscura regolarmente sottopunti e spiegazioni (lasciando visibili i titoli-guida) e permette di passare con un clic tra <strong>Dettagli</strong> e <strong>Solo Cloze</strong>.</li>
        <li><strong>Fix == Cloze su tablet</strong>: memorizza la selezione recente così non si perde toccando il pulsante con dito o S Pen; se lo tocchi senza selezionare nulla su un blocco che ha già dei cloze, li nasconde subito per esercitarti.</li>
      </ul>` },
  { v: "4.25", title: "algoritmi di ripetizione coerenti (sezioni e flashcard) + Prima sessione completata", html: `      <ul>
        <li><strong>Algoritmo di ripetizione delle sezioni sistemato (Cloze/Occludi, Pagina bianca, Orale, Domande, Quiz)</strong>: risolto il bug per cui <em>Di nuovo</em>, <em>Difficile</em> e <em>Bene</em> mostravano tutti <code>1 g</code>. Ora i 4 pulsanti sono sempre distinti e progressivi (es. alla prima volta: <strong>Oggi · 1 g · 3 g · 5 g</strong>), <em>Di nuovo</em> lascia la sezione nei ripassi di oggi senza creare loop e non fa crollare la facilità (<code>−0,20</code> invece di <code>−0,54</code>), e viene considerato anche il ritardo effettivo nei ripassi.</li>
        <li><strong>Flashcard (incluse Image occlusion) rifinite</strong>: nei passi singoli dopo un errore (es. 10 min) <em>Difficile</em> passa a 15 min invece di coincidere con <em>Di nuovo</em>, e i passi da 1 ora o più si leggono in ore/giorni.</li>
        <li><strong>Prima sessione completata</strong>: pulsante <strong>🙈</strong> anche sul <strong>singolo paragrafo ripiegabile</strong> in Leggi; <strong>== Cloze al volo</strong> dentro Prima passata per trasformare subito i punti dimenticati in cloze; <strong>indice rapido dei blocchi</strong>; avviso automatico sui punti ostici; <strong>interrogazione elaborativa AI</strong> sul singolo blocco con campo risposta e verifica rapida; <strong>banner leggero</strong> sulle sezioni nuove.</li>
      </ul>` },
  { v: "4.24", title: "Prima passata (3R + Coda di chiusura), Oscura dettagli e Pre-test per memorizzare subito", html: `      <ul>
        <li><strong>▶ Prima passata (Metodo 3R a micro-blocchi)</strong> in cima a <em>Leggi</em>: divide da sola la sezione in piccoli blocchi gestibili (titoli o gruppi di 3–4 punti) e ti guida in 3 passi: <strong>1. Leggi → 2. Copri e ripeti → 3. Verifica</strong>, con box facoltativo per parole chiave e spunto <strong>❓ Collega (Perché?)</strong>.</li>
        <li><strong>Coda di chiusura (Criterio = 1)</strong>: i blocchi segnati <em>↻ Da riprendere</em> vanno in una mini-coda a fine sessione e ti vengono riproposti coperti finché non li richiami correttamente almeno 1 volta (<em>Successive Relearning</em>).</li>
        <li><strong>🙈 Oscura dettagli istantaneo</strong> in <em>Leggi</em>: senza modificare gli appunti né preparare cloze, copre al volo la parte dopo i due punti/grassetti negli elenchi e le celle delle tabelle (tocca per scoprire).</li>
        <li><strong>⚡ Pre-test rapido (60s) + Radar di lettura</strong>: 3–5 domande veloci prima di leggere (dalle domande della sezione, dai titoli o con l’AI) che poi restano fissate come checklist in cima a <em>Leggi</em>.</li>
        <li><strong>Guida integrata</strong>: il tasto <code>?</code> accanto ai nuovi pulsanti e dentro <em>Prima passata</em> / <em>Pre-test</em> spiega passo passo come usarli.</li>
      </ul>` },
  { v: "4.23", title: "mappe HTML: cambio scheda e salvataggio stato sistemati", html: `      <ul>
        <li><strong>Cambio scheda nelle mappe HTML sistemato</strong>: risolto il bug per cui i link interni (<code>#scheda</code>) o l’uso di <code>localStorage</code>/<code>history</code> dentro le mappe HTML caricavano l’app Notebook dentro l’iframe bloccando IndexedDB.</li>
        <li><strong>Memoria isolata per ogni mappa HTML</strong>: le mappe che salvano scheda attiva, punteggi o progressi di Active Recall in <code>localStorage</code> ora funzionano e ricordano lo stato su questo dispositivo restando completamente isolate dai tuoi appunti.</li>
      </ul>` },
  { v: "4.22", title: "scrittura bloccata con S Pen nell’Atlante e immagini visibili in Affianca", html: `      <ul>
        <li><strong>Tavola bloccata mentre scrivi nell’Atlante</strong>: con <em>Evidenzia</em>, <em>Penna</em>, <em>Testo</em> o <em>Gomma</em> attivi l’immagine non si sposta né fa swipe mentre usi la penna o appoggi il palmo; per spostare o ingrandire puoi usare due dita (a penna sollevata) oppure il pulsante <strong>✋ Scorri</strong>.</li>
        <li><strong>Immagini dell’Atlante (e di tutte le sezioni) visibili in Affianca</strong>: le tavole e le figure ora si caricano subito nel pannello affiancato, mostrano anche eventuali evidenziazioni/note pastello salvate e si aprono nel visore a schermo intero con un tocco.</li>
      </ul>` },
  { v: "4.21", title: "palette Stabilo Pastello nel lettore PDF e lettore completo migliorato in Affianca", html: `      <ul>
        <li><strong>Evidenziatori e penna Stabilo Pastello nel lettore PDF</strong>: i 6 colori pastello (<em>Giallo crema, Pesca pastello, Rosa pastello, Lilla pastello, Azzurro nuvola, Verde menta</em>) compaiono per primi nella barra degli evidenziatori, nella barra di selezione e nella penna/evidenziatore a mano libera, prima della palette classica; funzionano anche in <em>Appunti dalle evidenziazioni</em> e nell’esportazione del PDF annotato.</li>
        <li><strong>Lettore PDF completo in Affianca migliorato</strong>: tutti gli strumenti (evidenziatori, penna, forme, testo, note, occlusioni, ritaglia, zoom e <em>Altro ▾</em>) restano subito visibili su righe compatte senza tagliarsi fuori schermo, viene eliminato il titolo duplicato, il pannello laterale non copre più le pagine all’apertura e cliccare un’altra citazione dello stesso PDF salta subito alla pagina senza ricaricarlo.</li>
      </ul>` },
  { v: "4.20", title: "Image occlusion: Scorri e zoom funzionanti + evidenziazione e note pastello nell’Atlante", html: `      <ul>
        <li><strong>Image occlusion ed Etichette: Scorri e zoom sistemati</strong>: in modalità <em>Scorri</em> trascini la tavola con dito, S Pen o mouse (doppio tocco per ingrandire), con pulsanti <code>− / 100% / ＋</code> e pinch-to-zoom a due dita attivo anche mentre sei in <em>Disegna</em>.</li>
        <li><strong>Evidenzia e scrivi nell’Atlante</strong>: nel visore delle tavole tocca <strong>🖍 Annota</strong> per usare l’evidenziatore (con fusione trasparente che lascia nitide le scritte), la penna a mano libera con scarto del palmo per S Pen e le note di <strong>Testo</strong> posizionabili sulla tavola, nella palette <strong>Stabilo Pastello</strong> (giallo crema, pesca, rosa, lilla, azzurro nuvola, verde menta e grafite).</li>
        <li>Le annotazioni si salvano nella scheda (e si sincronizzano) e seguono fedelmente zoom, spostamento e vista <em>Confronta</em>.</li>
      </ul>` },
  { v: "4.19", title: "editor delle sezioni: rientri e sottolivelli negli elenchi puntati sistemati", html: `      <ul>
        <li><strong>Rientro affidabile nell’anteprima modificabile</strong>: <code>Tab</code>, <code>Maiusc+Tab</code> e i pulsanti <em>Rientra → / ← Riduci rientro</em> spostano direttamente le voci dell’elenco mantenendo cursore, sottovoci e sincronizzazione immediata con il codice Markdown.</li>
        <li><strong>Invio su una sottovoce vuota</strong>: torna automaticamente indietro di un livello anche nell’anteprima, oltre che nel codice.</li>
        <li><strong>Elenchi numerati e marcatori visivi</strong>: rientro multi-riga corretto nel codice Markdown e marcatori distinti per i livelli annidati.</li>
      </ul>` },
  { v: "4.18", title: "Atlante 2.0: visore con swipe, confronto tavole, caricamento multiplo e filtri regione", html: `      <ul>
        <li><strong>Visore a schermo intero con swipe</strong> (Atlante di anatomia e Atlante diagnostico): tocca una tavola (o <em>▶ Sfoglia</em>) per scorrerle tutte con le dita, con pinch-to-zoom, doppio tocco per ingrandire, striscia di miniature in basso e pannello <strong>📝 Note</strong> a comparsa senza uscire dal visore.</li>
        <li><strong>Ripasso al volo e confronto</strong>: attiva <strong>🙈 Nascondi titoli</strong> per metterti alla prova mentre fai swipe (tocca per rivelare il nome) e <strong>◫ Confronta</strong> per bloccare una tavola a sinistra mentre a destra scorri le altre.</li>
        <li><strong>＋ Carica tavole</strong>: seleziona più immagini insieme dalla galleria, imposta una sola volta apparato e regione e scegli se creare una scheda per immagine, unirle in una sola o aggiungerle a una scheda esistente; aggiunta rapida <strong>＋ Foto</strong> anche dalle card e dal visore.</li>
        <li><strong>Filtri rapidi e vista</strong>: filtro a chip per <strong>Regione / Quadro</strong> (oltre ad Apparato e Tag), badge <em>N foto</em> sulle schede multi-immagine e selettore di vista (<em>Grandi / Compatte / Elenco</em>).</li>
      </ul>` },
  { v: "4.17", title: "citazioni dal PDF cliccabili in modalità Affianca", html: `      <ul>
        <li><strong>Link alla pagina del PDF nelle citazioni</strong>: quando mandi un brano dal PDF a una sezione (<em>In una sezione</em>), la fonte (es. <code>— slide.neuroanatomia, p. 514</code>) diventa un link cliccabile che apre subito quella pagina del PDF in <strong>Affianca</strong>.</li>
        <li>Funziona automaticamente anche sulle citazioni già salvate in precedenza e sui link alle pagine generati da <em>Appunti dalle evidenziazioni</em>.</li>
      </ul>` },
  { v: "4.16", title: "riscansione automatica dei notebook dalle domande d’esame", html: `      <ul>
        <li><strong>🔗 Riscansiona sezioni</strong> in <em>Domande d’esame</em>: scansiona in un colpo solo tutti i notebook (titoli, paragrafi interni, tag e, se vuoi, anche il testo degli appunti) per trovare le sezioni correlate alle domande d’esame e collegarle in blocco con un clic.</li>
      </ul>` },
  { v: "4.15", title: "schede riordinabili, preset dei quiz multi-sezione e barra tema mobile", html: `      <ul>
        <li><strong>Schede delle sezioni riordinabili e a scomparsa</strong>: in <em>Impostazioni → Schede sezioni</em> (raggiungibile subito dalla rotella <code>⚙</code> nella barra delle schede) puoi riordinare le schede con <code>↑ ↓</code> e scegliere quali spostare nel menu <em>Altro ▾</em>.</li>
        <li><strong>Preset rapidi per il Quiz multi-sezione</strong>: salva una selezione di sezioni/paragrafi con un nome (<em>＋ Salva preset</em>) e richiamala con un tocco.</li>
        <li><strong>Barra rapida Tema e Notte su mobile e tablet</strong>: due pulsanti compatti in alto per cambiare tema (<em>Scuro / Carta / Chiaro</em>) e luce blu anche su schermi stretti.</li>
      </ul>` },
  { v: "4.14", title: "impostazioni a categorie, menu laterale personalizzabile e tema rapido", html: `      <ul>
        <li><strong>Impostazioni ordinate a categorie</strong>: barra cliccabile in alto (<em>Aspetto e lettura</em>, <em>Menu laterale</em>, <em>Intelligenza artificiale</em>, <em>Sincronizzazione</em>, <em>Studio e flashcard</em>, <em>Backup e app</em>) per trovare subito quello che cerchi senza scorrere una pagina infinita.</li>
        <li><strong>Menu laterale personalizzabile</strong>: in <em>Impostazioni → Menu laterale</em> puoi attivare o disattivare singole voci (con i preset <em>Mostra tutto</em> e <em>Solo essenziali</em>).</li>
        <li><strong>Tema e modalità notte nella barra laterale</strong>: due pulsanti rapidi in fondo alla barra laterale per cambiare al volo tra <em>Scuro</em>, <em>Carta</em> e <em>Chiaro</em> e attivare/disattivare il filtro luce blu (<em>Notte</em>).</li>
      </ul>` },
  { v: "4.13", title: "quiz su più sezioni scegliendo i singoli paragrafi", html: `      <ul>
        <li><strong>Quiz multi-sezione</strong>: ora il pulsante <strong>Quiz</strong> c’è anche in cima a ogni <strong>notebook</strong> (oltre che nelle cartelle) e apre il selettore <em>Materiale per il quiz</em>.</li>
        <li><strong>Selezione per paragrafo</strong>: puoi spuntare intere sezioni oppure espanderle (<code>▸</code>) per scegliere solo i singoli paragrafi/titoli da mescolare insieme (es. gli strati di una struttura con quelli di un’altra).</li>
      </ul>` },
  { v: "4.12", title: "spessore penna regolabile con barra e valore numerico", html: `      <ul>
        <li><strong>Blocco note</strong>: al posto dei 3 pallini fissi c’è ora una <strong>barra continua con valore numerico</strong> (da <code>1</code> a <code>20</code>, a passi di 0,5), come in Samsung Notes, che scende fino a tratti molto fini.</li>
      </ul>` },
  { v: "4.11", title: "spessore penna costante nel blocco note", html: `      <ul>
        <li><strong>Blocco note</strong>: lo spessore di penna, evidenziatore e forme ora resta costante sul foglio indipendentemente dallo zoom usato mentre scrivi.</li>
      </ul>` },
  { v: "4.10", title: "quiz di discriminazione con AI (Smistamento, A vs B, Sequenza, Intruso)", html: `      <ul>
        <li><strong>Nuova scheda Quiz</strong> in ogni sezione (e pulsante <strong>Quiz</strong> in ogni cartella per mescolare più sezioni insieme): 4 modalità pensate per non confondere strutture simili: <em>Smistamento</em>, <em>Confronto A vs B</em> (Solo A / Solo B / Entrambi / Nessuno), <em>Sequenza</em> (ordina strati o tappe) e <em>Trova l’intruso</em>.</li>
        <li><strong>Segnala cosa confondi</strong>: il campo <em>“Cosa confondi spesso?”</em> (con pulsanti rapidi salvati nella sezione o cartella) dice a Gemini esattamente su quale distinzione concentrare il quiz.</li>
        <li><strong>＋ Flashcard</strong> su ogni risposta per salvare subito gli errori come flashcard.</li>
      </ul>` },
  { v: "4.09", title: "studio attivo: cloze per colonna nelle tabelle e riascolto nell’Interrogazione", html: `      <ul>
        <li><strong>Cloze per colonna nelle tabelle</strong>: nella scheda <em>Cloze</em>, ogni intestazione di colonna delle tabelle Markdown ha un pulsante <strong>🙈 / 👁</strong> per nascondere l’intera colonna e scoprire le singole celle con un tocco (funziona anche nelle sezioni che hanno solo tabelle, senza termini <code>==...==</code>).</li>
        <li><strong>Riascolto nell’Interrogazione</strong>: quando registri la risposta a voce con Gemini, compare un player audio per riascoltarti sia prima di inviare la risposta sia dopo la valutazione del professore.</li>
      </ul>` },
  { v: "4.08", title: "navigazione rapida: Command Palette (Ctrl+K), filtri di ricerca e preferiti", html: `      <ul>
        <li><strong>Command Palette (<code>Ctrl+K</code>)</strong>: salta subito a qualsiasi sezione, PDF, nota clinica, esame di laboratorio o strumento con due tasti (anche dal pulsante <strong>Vai a…</strong> in cima alla barra laterale).</li>
        <li><strong>Filtri rapidi nella ricerca globale</strong>: filtra i risultati tra <em>Tutto</em>, <em>Sezioni</em>, <em>Flashcard</em>, <em>PDF</em> e <em>Clinica</em> con un tocco.</li>
        <li><strong>Voci preferite nella barra laterale</strong>: passa su qualsiasi voce della barra laterale e tocca la stellina <strong>☆</strong> per fissarla in cima nella sezione <em>Preferiti</em>.</li>
      </ul>` },
  { v: "4.07", title: "blocco note: curve fluide, backup completo e flashcard dal lazo", html: `      <ul>
        <li><strong>Curve morbide nel blocco note</strong>: i tratti a penna usano curve quadratiche sui punti medi (sia a schermo che in esportazione PNG/PDF), eliminando gli spigoli quando scrivi veloce.</li>
        <li><strong>Blocco note nel backup</strong>: i fogli scritti a mano vengono inclusi nel file <code>.nbbackup</code> e ripristinati automaticamente.</li>
        <li><strong>Da lazo a flashcard</strong>: seleziona uno schema o una formula con il lazo e tocca <strong>🃏 Flashcard</strong> per trasformarlo subito in immagine dentro una nuova flashcard.</li>
      </ul>` },
  { v: "4.06", title: "tratto della pennina uniforme, debug generale e restyling", html: `      <ul>
        <li><strong>Scrittura con la pennina</strong> (Blocco note e Scrivi a mano): corretta la curva di pressione e il bug dei punti iniziali troppo spessi, con smussamento del tratto per una grafia più fluida e costante.</li>
        <li><strong>Debug generale</strong>: eliminata la doppia evidenziazione con la penna sui PDF, chiusi i listener e gli observer non rilasciati al cambio pagina e liberata la memoria audio nella cache vocale.</li>
        <li><strong>Restyling</strong>: barra laterale divisa per categorie (Strumenti, Clinica, Altro), pulsanti senza micro-spostamenti al tocco e toolbar del blocco note e dei PDF più ordinate.</li>
      </ul>` },
  { v: "4.05", title: "Raccolta: i post di Instagram e i tuoi screenshot in un posto solo", html: `      <ul>
        <li><strong>Raccolta</strong> (barra laterale o Altro): ci salvi schemi, reel e post trovati su Instagram, TikTok, Facebook o YouTube, e i tuoi screenshot. Incolli il link e tocchi Salva, oppure da Instagram <strong>Condividi › Notebook</strong> (su Android); dalla galleria condividi gli screenshot nello stesso modo, anche più di uno insieme.</li>
        <li>Il post si vede dentro l’app com’è su Instagram. Instagram non lascia scaricare foto e video, quindi per gli schemi importanti aggiungi uno screenshot: resta tuo anche se il post sparisce.</li>
        <li><strong>Tag</strong>: scrivi la materia o l’argomento (per esempio nefrologia). L’elemento compare da solo, in “Dalla Raccolta” o con il pulsante 📌 Raccolta, nelle note cliniche, sezioni, notebook e cartelle con lo stesso nome (per le note cliniche vale anche la specialità), e nella pagina del tag. Quando l’anno prossimo crei il notebook di Nefrologia, ritrovi lì quello che hai salvato oggi.</li>
        <li><strong>✨ Leggi lo schema con l’AI</strong>: trascrive lo screenshot come testo (che la ricerca poi trova), propone titolo e tag e segnala le parti illeggibili o da verificare.</li>
        <li>Da ogni elemento: <strong>Metti in una sezione</strong> (screenshot, nota, testo e link) o <strong>Aggiungi a una nota clinica</strong> (gli screenshot vanno tra le sue immagini).</li>
      </ul>` },
  { v: "4.04", title: "articoli nelle sezioni, in cartelle, con abstract e testo", html: `      <ul>
        <li><strong>Scheda Articoli nelle sezioni</strong>: ogni sezione ha gli articoli scientifici del suo argomento, con sintesi, abstract e punti chiave che si aprono lì, il PDF da aprire accanto e il link. Ne colleghi uno che hai già cercandolo per titolo, autore o tag, oppure ne aggiungi uno nuovo.</li>
        <li><strong>Cartelle degli articoli</strong>: in Articoli crei cartelle, una dentro l’altra, come quelle dei notebook. Ogni articolo va in una cartella (dalla scheda, o con “Sposta in una cartella”). Cercando, la ricerca entra in tutte le cartelle.</li>
        <li><strong>Solo link e abstract</strong>: per gli articoli che la tua università non ha basta il DOI, il PMID o il link (anche di PubMed o della rivista): i dati e l’<strong>abstract</strong> si compilano da soli, da Crossref, Europe PMC e PubMed. Ogni articolo dice cosa hai: PDF, testo completo, solo abstract o solo link.</li>
        <li><strong>Estrai il testo</strong>: dal PDF; senza PDF, se l’articolo è open access, il testo completo da PubMed Central; altrimenti almeno l’abstract. C’è anche “Incolla il testo”. Il testo si mette in una sezione per studiarlo, e la ✨ sintesi con l’AI ora funziona anche senza PDF.</li>
      </ul>` },
  { v: "4.03", title: "mappe HTML nelle sezioni, e cartelle come quelle del computer", html: `      <ul>
        <li><strong>Mappe HTML</strong>: le mappe e le pagine in HTML (per esempio quelle fatte da Claude o da Gemini) si caricano nella nuova scheda <strong>Mappe HTML</strong> di una sezione e funzionano come in Chrome: zoom, rami che si aprono, pulsanti. Dalla pagina del notebook o di una cartella, <strong>＋ Mappa HTML</strong> crea una sezione per ogni file che scegli. C’è lo schermo intero, e da Altro ▾ le rinomini, le sostituisci con una versione nuova o le riscarichi. Si sincronizzano con Drive, entrano nel backup e si aprono anche in Affianca, accanto a un PDF.</li>
        <li><strong>Cartelle</strong>: niente più livelli fissi (macro-argomento, sottoargomento…). Ogni cartella può contenere sezioni e altre cartelle, quante vuoi, una dentro l’altra. Le apri con un tocco; in alto c’è il percorso, e tocchi un nome per tornare lì. La ricerca trova sezioni e cartelle a qualunque profondità. Le cartelle che avevi restano come erano.</li>
        <li>Spostare una cartella (Opzioni › Sposta in un’altra cartella) ora funziona verso qualunque cartella, con tutto quello che contiene. Eliminandola, quello che c’era dentro passa nella cartella sopra.</li>
      </ul>` },
  { v: "4.02", title: "niente più tasti tagliati, e lo spessore della penna non cambia più con la forma dello schermo", html: `      <ul>
        <li><strong>Spessore della penna</strong>: resta quello che vedi anche se cambi la divisione dello schermo (da accanto a sopra/sotto), se ruoti il tablet, se allarghi il pannello o se cambi zoom. Prima, passando da verticale a orizzontale, lo stesso tratto veniva il doppio più spesso. Vale per il blocco note e per la penna dei PDF, anche dentro Affianca.</li>
        <li><strong>Barra del testo selezionato</strong>: quando i tasti non stanno su una riga vanno a capo, così si vedono tutti. Prima la parte in più (Alla mappa, Copia…) restava nascosta fuori dal bordo. Vale anche per la barra della scrittura a mano.</li>
        <li><strong>File di tasti che continuano</strong> (strumenti del PDF, schede delle modalità, strumenti del blocco note): ora sfumano dal lato dove continuano, così si capisce che si possono far scorrere invece di sembrare tagliate.</li>
        <li><strong>Menu</strong> del tasto destro e di formattazione: restano sempre dentro lo schermo, anche vicino ai bordi.</li>
      </ul>` },
  { v: "4.01", title: "fogli A4, spessore della penna che segue lo zoom, correzioni per iPad e mappe", html: `      <ul>
        <li><strong>Fogli A4</strong>: i fogli del blocco note hanno le proporzioni di un A4; quando arrivi in fondo se ne aggiunge un altro sotto, e una linea tratteggiata (“A4 · 2”) segna dove comincia. Anche i fogli per appunti nel PDF sono A4, larghi quanto la pagina del PDF.</li>
        <li><strong>Spessore della penna e zoom</strong>: lo spessore che scegli è quello che vedi sullo schermo. Se scrivi al 200% la grafia viene più piccola e il tratto, sulla pagina, sottile la metà: tornando al 100% le due scritte hanno lo stesso spessore in proporzione. Vale per il blocco note e per la penna dei PDF; i tratti già scritti non cambiano.</li>
        <li><strong>iPad</strong>: il testo dei PDF si seleziona di nuovo (evidenziare, Trascina, flashcard dalla selezione) e l’importazione dei PDF non si ferma più con “undefined is not a function”. Funzionano di nuovo anche la ricerca nel PDF e Ascolta.</li>
        <li><strong>Mappe</strong>: i nodi creati dagli appunti non si fermano più a 200 caratteri, e il testo mandato alla mappa dal PDF non si ferma più a 300. Le mappe già fatte si sistemano da sole quando le apri, se negli appunti c’è ancora la frase intera.</li>
      </ul>` },
  { v: "4.00", title: "lettore PDF: appunti dalle evidenziazioni, ascolto, fogli per appunti", html: `      <ul>
        <li><strong>Legenda dei colori</strong>: dai un significato a ogni colore dell’evidenziatore (giallo = definizioni, rosso = da sapere per l’esame…). Lo vedi accanto ai colori quando evidenzi e vale per tutti i PDF.</li>
        <li><strong>Appunti dalle evidenziazioni</strong> (Pannello › Note, oppure Altro ▾): le frasi evidenziate e sottolineate diventano un elenco in una sezione, divise per colore o per pagina, con il numero di pagina che riporta al PDF e le tue note sotto. La volta dopo puoi prendere solo quelle nuove.</li>
        <li><strong>🔊 Ascolta</strong>: il PDF letto ad alta voce dalla pagina in cui sei (o dalla frase selezionata); passa da solo alle pagine dopo e il PDF la segue.</li>
        <li><strong>Fogli per appunti</strong> (Altro ▾): un foglio a righe, a quadretti o bianco tra una pagina e l’altra, per scrivere a mano con la Penna. Si elimina con la ✕ in alto.</li>
        <li><strong>Scarica il PDF con le annotazioni</strong> (Altro ▾): evidenziazioni, penna, forme, testi e fogli dentro il file, e in fondo le note numerate.</li>
      </ul>` },
  { v: "3.99", title: "blocco note accanto o sotto, mappe senza testo tagliato", html: `      <ul>
        <li><strong>Blocco note in divisione verticale</strong>: il pulsante nella sua intestazione lo mette <strong>accanto</strong> alla pagina (anche sul tablet in verticale) o <strong>sotto</strong>; trascini il bordo per decidere quanto spazio dargli. L’app ricorda la scelta.</li>
        <li>Nel lettore PDF c’è il pulsante <strong>✎ Blocco note</strong>: appunti a mano accanto al PDF.</li>
        <li><strong>Mappe mentali</strong>: il testo dei nodi non viene più tagliato dopo sei righe; restano anche gli a capo, e le etichette delle frecce si vedono intere.</li>
      </ul>` },
  { v: "3.98", title: "blocco note: forme, mappe, testo e tela infinita", html: `      <ul>
        <li><strong>Forme e frecce</strong>: il nuovo strumento Forme mette a portata di mano rettangoli, ellissi, rombi, linee e frecce. Un tocco mette un nodo; le frecce si agganciano ai nodi e li seguono quando li sposti.</li>
        <li><strong>Mappe veloci</strong>: tocca un nodo e usa <strong>＋ Ramo</strong> per aggiungerne uno collegato, <strong>Aa</strong> per scriverci dentro. Spostando un nodo si sposta anche quello che contiene.</li>
        <li><strong>Forma dal disegno a mano</strong>: disegna un cerchio o un rettangolo e tieni ferma la penna alla fine: diventa una forma pulita (come la linea dritta).</li>
        <li><strong>Testo con la tastiera</strong> sul foglio.</li>
        <li><strong>Tela infinita</strong>: da ＋ scegli “Tela infinita”; si allarga in ogni direzione, ⤢ la mostra tutta, zoom fino al 25%.</li>
      </ul>` },
  { v: "3.97", title: "le lezioni con l’AI lavorano in sottofondo", html: `      <ul>
        <li><strong>Segnalibri automatici</strong> e <strong>Bozza di appunti</strong> ora lavorano in sottofondo: li avvii, chiudi la finestra (“Continua a studiare”) e studi quello che vuoi. Un riquadro in basso a sinistra dice a che punto sono; toccandolo vedi le parti, puoi riprovare o fermare.</li>
        <li>I segnalibri compaiono <strong>parte per parte</strong>, appena ogni parte è pronta, già collegati alle sezioni (★ dove il docente dice che lo chiede). Alla fine un “Annulla” li toglie tutti, se non ti convincono.</li>
        <li>Le parti fatte restano salvate: se chiudi l’app a metà, alla riapertura riparte da quella che manca. La bozza di appunti pronta resta da parte finché non la usi.</li>
      </ul>` },
  { v: "3.96", title: "lezioni lunghe a pezzi, scaletta che non si blocca", html: `      <ul>
        <li><strong>Lezioni lunghe</strong>: per Segnalibri automatici e Bozza di appunti, una lezione di più di 25 minuti si divide da sola in parti da circa 20 minuti, che Gemini ascolta una alla volta: molto più leggere quando il servizio è carico. I minuti tornano quelli della lezione intera. Se una parte non riesce, con Riprova si riparte da quella. Funziona con M4A (i registratori dei telefoni), MP3, AAC e WAV; gli altri formati si mandano interi.</li>
        <li><strong>Scaletta</strong> e tutte le altre funzioni con l’AI: ogni richiesta ora ha un tempo massimo. Se Gemini non risponde si passa a un altro modello invece di restare fermi su “Preparo la scaletta…”, e nella finestra vedi cosa sta succedendo; Annulla ferma tutto.</li>
      </ul>` },
  { v: "3.95", title: "fonti, appunti al volo, fuoco, confronti, Word e PowerPoint", html: `      <ul>
        <li><strong>Chiedi alle tue fonti</strong> (Altro): una domanda, e la risposta viene solo dai tuoi appunti e PDF, con il numero della fonte che apre la sezione o la pagina.</li>
        <li><strong>Appunti al volo</strong>: il pulsante ⚡ in basso a destra. Scrivi, detta o fotografa un pensiero e torni a quello che facevi; li sistemi poi in <strong>Da sistemare</strong>.</li>
        <li><strong>Sessione a fuoco</strong> (🎯 Fuoco nella sezione, o Altro): obiettivo e timer, il menu sparisce, i promemoria aspettano la pausa; alla fine “fatto per oggi”.</li>
        <li><strong>Tabella di confronto</strong> (notebook → Altro): da 2 a 4 sezioni messe a confronto, solo con i tuoi appunti, più le differenze chiave.</li>
        <li><strong>Le tue regole di formattazione</strong> e il <strong>controllo del formato</strong> (Altro → Formato degli appunti).</li>
        <li><strong>Importa → Word, PPT, foto</strong>: file .docx e .pptx (anche con le note delle diapositive) e foto di lavagne o appunti a mano, trascritte dall’AI.</li>
        <li>Corretto: in Altro l’icona della Mappa dei collegamenti non compariva.</li>
      </ul>` },
  { v: "3.94", title: "scaletta per l’orale, schemi fissi, “Adesso”", html: `      <ul>
        <li><strong>Scaletta per l’orale</strong>: per ogni domanda d’esame (e per ogni sezione) una frase d’apertura e i punti nell’ordine in cui dirli. La propone l’AI dai tuoi appunti e la modifichi tu, oppure la scrivi da zero. Compare <strong>a richiesta</strong> con il pulsante Scaletta nell’Interrogazione, nell’Esame orale e nella modalità Orale, senza fermare la trascrizione. La prepari anche da Preparazione all’esame e dalla scheda della domanda.</li>
        <li><strong>Riformatta con uno schema</strong> (Modifica → ✨): scegli il tipo di argomento (malattia, farmaco, struttura anatomica, via nervosa, meccanismo fisiologico, o uno schema tuo) e la sezione viene riordinata sempre sotto gli stessi titoli, senza aggiungere contenuti. Prima di usarla vedi Prima/Dopo, con l’avviso se è sparita qualche parola, e le voci che mancano negli appunti.</li>
        <li><strong>Adesso</strong>, in cima alla home: una sola cosa da fare, con il tempo stimato. “Altro” propone la successiva.</li>
      </ul>` },
  { v: "3.93", title: "lezioni con Gemini anche quando è sovraccarico", html: `      <ul>
        <li><strong>Segnalibri automatici</strong> e <strong>Bozza di appunti</strong>: se Gemini risponde “sovraccarico”, l’app ora riprova da sola mostrando il conto alla rovescia, poi passa agli altri modelli Gemini (quelli di riserva in Impostazioni e altri che ascoltano l’audio), finché uno risponde.</li>
        <li>Se sono sovraccarichi tutti, c’è il pulsante <strong>Riprova</strong>: l’audio è già su Gemini, quindi si riparte subito dall’ascolto.</li>
        <li>Lo stesso vale per tutte le altre funzioni con l’AI: se il modello principale è sovraccarico si passa a quello di riserva.</li>
      </ul>` },
  { v: "3.92", title: "le flashcard tornano all’ora giusta, colori freddi", html: `      <ul>
        <li><strong>Flashcard</strong>: una flashcard rimandata di 1 o 10 minuti ora torna esattamente a quell’ora, anche se è l’ultima rimasta (prima, come in Anki, te la riproponeva subito). Nel ripasso vedi il conto alla rovescia e la flashcard ricompare da sola.</li>
        <li><strong>Promemoria</strong>: se intanto sei altrove nell’app (stai leggendo una sezione, sei in un PDF…), quando è il momento compare in alto “È il momento di ripassare una flashcard”. Lo tocchi e la flashcard si apre lì, in una finestra: rispondi e torni a quello che stavi facendo. Con ✕ te lo ricorda tra 2 minuti.</li>
        <li><strong>Stile “Vetrino”</strong> con colori freddi: blu notte, verde acqua e blu pervinca.</li>
      </ul>` },
  { v: "3.91", title: "le modifiche di due dispositivi si uniscono, nuovo stile", html: `      <ul>
        <li><strong>Sincronizzazione</strong>: se modifichi la stessa sezione, lo stesso notebook, una flashcard o una nota su due dispositivi prima che si sincronizzino, le modifiche ora <strong>si uniscono</strong> invece di sovrascriversi. Campi diversi restano entrambi; segnalibri, cartelle, mappe, domande e ripassi si uniscono voce per voce; il testo riga per riga. Solo se hai cambiato le stesse righe da entrambe le parti restano le due versioni, con un avviso ⚠️ nel testo. Non serve aggiornare lo script.</li>
        <li><strong>Nuovo stile “Vetrino”</strong>, ispirato ai vetrini di istologia: blu e verde acqua, titoli e pulsanti in un carattere più stretto, angoli più netti. Vale per i temi scuro, chiaro e carta. Se preferisci quello di prima: Impostazioni → Stile → Classico.</li>
      </ul>` },
  { v: "3.90", title: "controllo generale", html: `      <ul>
        <li>Le voci <strong>✨ Segnalibri automatici</strong> e <strong>✨ Bozza di appunti</strong> ora sono sempre nel menu ⋯ delle lezioni: se su questo dispositivo manca la chiave di Gemini te lo dicono, invece di sparire (le chiavi dell’AI non si sincronizzano: vanno messe su ogni dispositivo).</li>
        <li><strong>Ascolto e sincronizzazione</strong>: mentre ascoltavi, l’app riscriveva tutta la sezione o il notebook ogni 15 secondi per salvare il punto di ascolto, e la risincronizzava. Se intanto la modificavi da un altro dispositivo, la copia vecchia poteva sovrascrivere quella nuova. Ora il punto di ascolto si salva a parte: niente più sincronizzazioni continue, e riprendi comunque da dove eri anche sull’altro dispositivo.</li>
        <li><strong>Figura da un PDF</strong>, <strong>quiz delle etichette</strong> e <strong>ritaglio</strong>: riaprendoli più volte nella stessa sessione, ogni clic veniva gestito anche dalle finestre già chiuse (più lento a ogni apertura, e nel quiz delle etichette poteva contare un risultato in più). Chiudere “Figura da un PDF” mentre il PDF si apriva dava un messaggio d’errore.</li>
        <li>Nel lettore PDF e nell’elenco delle flashcard restava un “ascolto” in più a ogni apertura: ora si toglie uscendo dalla pagina.</li>
      </ul>` },
  { v: "3.89", title: "la B nelle mappe accanto al PDF", html: `      <ul>
        <li>Scrivendo in un nodo della mappa (o in un altro testo modificabile) con il PDF aperto accanto, il tasto <strong>B</strong> aggiungeva un segnalibro invece di scrivere la lettera. Ora le scorciatoie a un tasto valgono solo quando non stai scrivendo.</li>
      </ul>` },
  { v: "3.88", title: "dalla lezione agli appunti, mappa dei collegamenti", html: `      <ul>
        <li><strong>Segnalibri automatici</strong> (Lezioni → ⋯ → ✨): Gemini ascolta tutta la lezione e propone l’indice minuto per minuto, già collegato alle sezioni del notebook, con ★ dove il docente dice “questo lo chiedo”. Scegli quali tenere.</li>
        <li><strong>Bozza di appunti dalla lezione</strong> (⋯ → ✨): gli appunti in ordine, con i minuti che in Leggi fanno ripartire l’audio da lì; li salvi come sezione collegata alla lezione.</li>
        <li><strong>Mappa dei collegamenti</strong> (notebook → Altro, o dalla Preparazione all’esame): sezioni, cartelle, lezioni e domande d’esame in un disegno. Verde, giallo, rosso o vuoto secondo quanto sei pronta; più grande se esce di più all’esame; i cerchi rossi tratteggiati sono domande senza una sezione. Tocca un nodo per aprirlo o farti interrogare.</li>
      </ul>` },
  { v: "3.87", title: "score di reumatologia, ordine delle lezioni, StudyHub più chiaro", html: `      <ul>
        <li><strong>Score clinici → Reumatologia</strong>: DAS28 (con VES e con PCR), CDAI e SDAI, criteri ACR/EULAR 2010 per l’artrite reumatoide, criteri EULAR/ACR 2019 per il LES, BASDAI e ASDAS. Sotto ogni score compaiono i tuoi articoli che ne parlano.</li>
        <li><strong>Ordine delle lezioni</strong> (e degli audio delle sezioni): per nome con i numeri in ordine (Lezione 2 prima di Lezione 10, è il nuovo ordine di partenza), per data, oppure a mano con ↑ ↓. L’ordine si sincronizza.</li>
        <li><strong>Segna come studiata in StudyHub</strong>: in cima c’è la sezione del Notebook da cui parti, sotto “Dove va in StudyHub” con le materie e gli argomenti di StudyHub, ognuno con il suo percorso e lo stato (da studiare, in ripasso…).</li>
      </ul>` },
  { v: "3.86", title: "lezioni audio su Google Drive", html: `      <ul>
        <li>Nelle <strong>Lezioni</strong> di un notebook (e nella scheda Audio delle sezioni): <strong>Da Google Drive</strong> apre le cartelle del tuo Drive e aggiunge gli audio che scegli. Su ogni dispositivo la lezione si scarica la prima volta che l’ascolti, poi resta lì anche offline. Segnalibri e sezioni collegate erano già sincronizzati.</li>
        <li>Una lezione registrata o caricata da un dispositivo: ⋯ → <strong>Carica su Drive</strong>, così la ascolti anche dagli altri. In cima alla pagina, i pulsanti per scaricare tutte quelle che mancano (per l’ascolto offline) o caricarle tutte su Drive.</li>
        <li>⋯ → <strong>Togli da questo dispositivo</strong> libera spazio: la lezione resta su Drive.</li>
        <li>Serve lo script della sincronizzazione nella <strong>versione 3</strong>: incolla il nuovo sync-notebook.gs tenendo la tua frase segreta, esegui di nuovo “autorizza” e crea una nuova versione della distribuzione.</li>
      </ul>` },
  { v: "3.85", title: "esame orale e preparazione all’esame", html: `      <ul>
        <li><strong>Esame orale</strong> (Domande d’esame → Esame orale, o “Fai questo esame a voce” dalla simulazione): il professore ti fa le domande uscite davvero, con la struttura dell’esame o da un appello vero. Rispondi a voce, ricevi voto, cosa mancava, risposta modello e l’approfondimento; misura anche quanto ci metti a partire e le pause. Alla fine, il voto dell’esame e cosa ripassare.</li>
        <li><strong>Preparazione all’esame</strong>: scrivi la data e vedi quanti giorni mancano, quanti argomenti al giorno ti servono e l’elenco in ordine di priorità: prima quelli che escono di più e su cui sei più indietro (mai studiati, ripasso in ritardo, voti bassi all’interrogazione, “non la sapevo”). Da ogni argomento: <strong>Interrogami</strong>, a voce.</li>
        <li>Con la data impostata, nel notebook della materia compare il conto alla rovescia.</li>
      </ul>` },
  { v: "3.84", title: "di nuovo il trascinamento del testo dal PDF", html: `      <ul>
        <li>Selezionato un pezzo di testo nel PDF, puoi di nuovo <strong>trascinarlo col mouse</strong> sulla mappa aperta in Affianca (o nelle altre zone dove si rilascia il testo). Con la 3.82 premere sulla selezione ne iniziava una nuova.</li>
      </ul>` },
  { v: "3.83", title: "Evidenzia e Sottolinea con la penna", html: `      <ul>
        <li>Nei PDF, con <strong>Evidenzia</strong>, <strong>Sottolinea</strong> e <strong>Barra</strong> la penna ora funziona come il mouse: trascini sul testo e appena alzi la punta viene evidenziato. Prima Android si prendeva il gesto (partiva la sua selezione con le maniglie) e lo strumento non si applicava.</li>
        <li>Il dito resta com’era: scorre la pagina e, tenendo premuto, seleziona.</li>
      </ul>` },
  { v: "3.82", title: "selezione precisa nei PDF scansionati", html: `      <ul>
        <li>Selezionando il testo di un PDF (con la penna, il dito o il mouse), se la punta passava su uno spazio vuoto tra le parole la selezione si allungava fino a metà pagina. Succedeva soprattutto nei PDF scansionati con l’OCR, che hanno molti vuoti. Ora la selezione si ferma all’ultima parola toccata, come nel lettore ufficiale dei PDF.</li>
      </ul>` },
  { v: "3.81", title: "ritaglio regolabile, con le etichette", html: `      <ul>
        <li>Prima di salvare un ritaglio dal PDF (con Ritaglia o dalla galleria delle figure) si apre la pagina intera con il riquadro: lo <strong>allarghi o sposti con le maniglie</strong>, ne disegni uno nuovo trascinando fuori, oppure tocchi <strong>Includi le scritte vicine</strong> e si allarga da solo fino alle etichette della tavola. Per le figure della galleria lo fa già da sé.</li>
        <li>Le immagini già salvate e tagliate: aprile (tocco sull’immagine) e scegli <strong>✂ Ritaglia di nuovo dal PDF</strong>. Si riapre la pagina giusta; l’immagine nuova sostituisce la vecchia ovunque sia usata.</li>
      </ul>` },
  { v: "3.80", title: "ritagliare dal PDF per gli atlanti", html: `      <ul>
        <li>Nel lettore PDF c’è lo strumento <strong>✂ Ritaglia</strong>: trascini un riquadro intorno a un’immagine, uno schema o una tabella (anche nelle pagine scansionate) e scegli dove salvarla: <strong>nell’atlante di anatomia</strong>, <strong>nell’atlante diagnostico</strong>, in una sezione (anche con l’esercizio delle etichette) o come file.</li>
        <li>Nell’atlante crei una <strong>nuova scheda</strong> (nome, apparato o esame, regione, tag) oppure aggiungi l’immagine a una scheda che c’è già. La fonte (libro e pagina) si scrive da sola, e puoi passare subito a segnare le strutture con le etichette.</li>
        <li>Anche dalla galleria delle figure puoi salvare nell’atlante.</li>
      </ul>` },
  { v: "3.79", title: "più spazio al computer", html: `      <ul>
        <li>Al computer, con il mouse, le <strong>schede della sezione</strong> (Cloze, Leggi, Mappe… Audio) vanno a capo invece di finire tagliate: si vedono tutte.</li>
        <li>Nella scheda <strong>Mappe</strong> la pagina usa tutta la larghezza dello schermo e la mappa quasi tutta l’altezza.</li>
        <li>Accanto allo zoom della mappa: <strong>⤢ Adatta</strong> (la mappa intera nello spazio) e <strong>⛶ Schermo intero</strong> (Esc per uscire; in modifica la barra degli strumenti resta in alto).</li>
      </ul>` },
  { v: "3.78", title: "mappe: sommari, frecce, testo formattato, elenco accanto", html: `      <ul>
        <li><strong>Sommario</strong> (in Modifica): una graffa che raggruppa il nodo scelto e quelli dopo, con il suo testo, come in XMind.</li>
        <li><strong>→ Freccia</strong>: scegli un nodo, tocca Freccia, poi il nodo di arrivo; la freccia collega due rami qualsiasi, anche lontani. Toccandola (in Modifica) scrivi un’etichetta, la inverti o la elimini. Sommari e frecce si salvano anche nel file XMind.</li>
        <li><strong>Testo formattato nei nodi</strong>: grassetto, corsivo, sottolineato e colori. Nell’elenco selezioni il testo e premi il tasto destro (sul tablet il menu compare da solo); sulla mappa il doppio tocco apre il nodo con gli stessi pulsanti.</li>
        <li><strong>Chiudi/apri</strong> un ramo anche mentre modifichi: il pulsante nella barra, o il “−” accanto al nodo.</li>
        <li>In <strong>Affianca</strong> la mappa si apre come elenco (outliner), con la sua vista: mappa nella pagina ed elenco accanto, e quello che cambi in uno compare subito nell’altro.</li>
        <li>Spostando un nodo o aggiungendone uno dal PDF, la mappa <strong>non torna più in alto</strong>.</li>
      </ul>` },
  { v: "3.77", title: "messaggi più chiari senza internet", html: `      <ul>
        <li>Senza internet l’app funziona come sempre (appunti, PDF, flashcard, ripasso, blocco note, lezioni già sul dispositivo). Ora le funzioni che hanno bisogno della rete lo dicono subito e chiaramente: l’AI risponde “sei offline” invece di riprovare, e la sincronizzazione con Drive non mostra errori ma aspetta che torni la connessione, poi parte da sola.</li>
      </ul>` },
  { v: "3.76", title: "lezioni audio nel notebook", html: `      <ul>
        <li>Ogni notebook ha <strong>Lezioni</strong> (pulsante in alto nella pagina del notebook): carichi o registri l’audio di una lezione che parla di più argomenti, con lo stesso lettore di sempre, che resta in basso mentre studi.</li>
        <li><strong>Segnalibri</strong> con nome e <strong>sezioni collegate</strong>: per ogni segnalibro, e per la lezione intera. Se metti un segnalibro mentre studi una sezione del notebook, nasce già collegato a lei.</li>
        <li>In ogni sezione, in Leggi e nella scheda Audio, compare <strong>Nelle lezioni</strong>: i punti delle lezioni che parlano di quell’argomento, con ▶ per ascoltarli da lì.</li>
        <li><strong>⏱ Nel testo</strong> con una lezione scrive anche il suo nome, per esempio “⏱ 12:34 (Lezione 5)”; in Leggi riparte quella lezione da quel minuto, e il punto diventa un segnalibro collegato alla sezione.</li>
        <li>Un audio già messo in una sezione si può <strong>spostare nelle lezioni</strong> del notebook (scheda Audio → ⋯), con i suoi segnalibri.</li>
      </ul>` },
  { v: "3.75", title: "domande d’esame: il modello di Gemini, la struttura dell’esame e la simulazione", html: `      <ul>
        <li><strong>Importa da Excel</strong> legge i file di Gemini: trova da solo il foglio “Database Singole Domande” e la riga dei titoli, e prende materia e docente dal titolo. L’<strong>argomento normalizzato</strong> diventa la domanda e le formulazioni diverse si sommano lì, visibili come “Chiesta come”. Reimportando un file aggiornato, le domande già contate non si contano di nuovo.</li>
        <li>Il <strong>modello</strong> da scaricare ha le stesse colonne, e c’è il <strong>prompt per Gemini</strong> da copiare.</li>
        <li><strong>Struttura dell’esame</strong> per ogni materia: le parti (per esempio tre, una domanda ciascuna), da quale parte esce ogni macro-categoria, il docente e le note. L’app propone quante domande fa di solito, guardando gli esami raccolti.</li>
        <li><strong>Simulazione d’esame</strong>: estrae le domande seguendo la struttura, più spesso quelle uscite di frequente e nell’ultimo anno; <strong>Un appello vero</strong> ripropone le domande fatte a uno studente in un giorno. Filtro per categoria ed esportazione nello stesso formato.</li>
      </ul>` },
  { v: "3.74", title: "app più “vera” e controllo generale", html: `      <ul>
        <li><strong>Scorciatoie sull’icona</strong> dell’app installata (tieni premuta l’icona su Android, tasto destro su Windows): Ripasso, Blocco note, Articoli, Flashcard, Importa, Calendario.</li>
        <li><strong>Aprire i PDF con il Notebook</strong> su Windows: tasto destro su un PDF → Apri con → Notebook; si apre l’importazione con quel PDF. Su Android resta “Condividi” verso il Notebook.</li>
        <li>Le <strong>librerie sono dentro l’app</strong> (lettore PDF, Markdown, file Word e XMind): non servono più siti esterni per usarla. Internet serve solo per AI, Drive, voce e Crossref; i caratteri si salvano al primo uso.</li>
        <li>Un controllo generale del codice, con le correzioni trovate.</li>
      </ul>` },
  { v: "3.73", title: "mappe dal PDF, nuova sezione ovunque, scrivere in Affianca", html: `      <ul>
        <li><strong>Mappe dal PDF</strong>: apri la mappa di una sezione in Affianca (o nella pagina) e leggi il PDF accanto. Selezioni il testo e tocchi <strong>Alla mappa</strong>: diventa un nodo sotto il nodo selezionato nella mappa (o sotto il centro), con la pagina come nota. Tocca un altro nodo per cambiare dove vanno i successivi. Al computer puoi anche trascinare il testo selezionato direttamente su un nodo. Se la sezione non ha ancora una mappa, la crea.</li>
        <li><strong>Nuova sezione</strong> dove scegli una destinazione: in Affianca, in Sposta, in “In una sezione” e quando aggiungi una figura dal PDF. Scegli notebook e cartella, e puoi creare anche una <strong>nuova cartella</strong> lì per lì.</li>
        <li><strong>Scrivere in Affianca</strong>: una sezione nel pannello ha <strong>✎ Scrivi</strong>; le note si scrivono lì, accanto al PDF, e salvando torni alla lettura. Una sezione nuova creata da Affianca si apre subito così.</li>
      </ul>` },
  { v: "3.72", title: "dal PDF a note, glossario e sezioni; sintesi degli articoli con l’AI", html: `      <ul>
        <li>Nel PDF, <strong>Nota clinica</strong> chiede se crearne una nuova o <strong>aggiungere a una che c’è già</strong>: cerchi la nota e scegli dove mettere il testo (note, criteri diagnostici, esami di primo o secondo livello, terapia, complicanze, prognosi, fattori di rischio, diagnosi differenziale). La fonte si aggiunge alla nota; un articolo della bibliografia si collega da solo.</li>
        <li><strong>Glossario</strong> dal PDF: una parola o poche diventano il termine, una frase lunga la definizione.</li>
        <li><strong>In una sezione</strong>: il testo va in fondo agli appunti della sezione che scegli, come citazione con la fonte.</li>
        <li>Nella scheda di un articolo, <strong>✨ Sintesi con l’AI</strong>: l’AI legge il PDF e propone sintesi, punti chiave (con i numeri importanti), tipo e tag; li controlli e correggi prima di salvare.</li>
      </ul>` },
  { v: "3.71", title: "nel PDF: nota clinica dalla selezione e più parti insieme", html: `      <ul>
        <li>Nella barra della selezione del PDF c’è <strong>Nota clinica</strong>: il testo selezionato va nelle note di una nuova nota clinica e la <strong>fonte si compila da sola</strong> (nome del PDF e pagina; per un articolo della bibliografia, la sua citazione, e l’articolo si collega alla nota).</li>
        <li><strong>Più parti insieme</strong>, come nelle sezioni: al computer tieni premuto <strong>Ctrl</strong> (⌘ sul Mac) mentre selezioni; sul tablet tocca <strong>＋ Altra parte</strong> dopo ogni selezione. Le parti tenute da parte sono tratteggiate. Poi: evidenzia o sottolinea tutte insieme, oppure Nota clinica, Flashcard, Copia e Trascina con tutte le parti (come elenco).</li>
      </ul>` },
  { v: "3.70", title: "Articoli: la tua bibliografia", html: `      <ul>
        <li><strong>Articoli</strong> (barra laterale o Altro): incolla il DOI e titolo, autori, rivista, anno, volume e pagine si compilano da soli; oppure carica il PDF, e se contiene il DOI l’app lo trova da sé. Il PDF si apre con il lettore completo, anche in Affianca.</li>
        <li>Per ogni articolo: tipo (linee guida, review sistematica, trial…), stato (da leggere, in lettura, letto), ★ importante, tag (per esempio la malattia), sintesi e punti chiave. Ricerca e filtri per stato, tipo e tag; ordine per data, anno o titolo.</li>
        <li>Collegamenti con le <strong>note cliniche</strong> nei due sensi; <strong>Copia la citazione</strong> (stile Vancouver) ed <strong>Esporta (RIS)</strong> per Zotero, Mendeley o EndNote.</li>
      </ul>` },
  { v: "3.69", title: "segnalibri del PDF col nome dal testo; foto nelle note cliniche", html: `      <ul>
        <li><strong>Segnalibri del PDF</strong>: ogni tocco su Segnalibro ne aggiunge uno nuovo, anche se la pagina ne ha già, nel punto in cui sei. Se hai selezionato del testo (per esempio un titolo), il nome del segnalibro è quel testo; c’è anche “Segnalibro” nella barra della selezione. Nel pannello i segnalibri sono in ordine di pagina e di posizione, e toccandoli torni proprio a quel punto. Si eliminano con ✕ e si rinominano con ✎ (o con “Rinomina” nel messaggio).</li>
        <li>Aggiungendo un segnalibro non compare più lo schermo nero per un attimo: era la finestra del titolo, che sfocava le pagine del PDF. Ora nel PDF le finestre scuriscono lo sfondo senza sfocarlo.</li>
        <li><strong>Foto nelle note cliniche</strong>: in Modifica → Immagini carichi algoritmi, tabelle o schemi (anche screenshot dai social), ognuno con didascalia e fonte, che puoi aggiungere anche dopo. Nella nota le immagini si ingrandiscono con un tocco; quelle senza fonte lo ricordano con “fonte da aggiungere”.</li>
      </ul>` },
  { v: "3.68", title: "flashcard: Ripassa o Studia", html: `      <ul>
        <li>Ovunque si avviano le flashcard ci sono ora due pulsanti: <strong>Ripassa</strong> fa solo quelle già studiate (in scadenza oggi e quelle in apprendimento), senza nuove; <strong>Studia</strong> aggiunge anche le nuove del giorno. Accanto c’è quante sono.</li>
        <li>Nel ripasso compare “solo ripasso”; quando hai finito, se ci sono nuove in attesa puoi passare a “Studia anche le nuove”.</li>
      </ul>` },
  { v: "3.67", title: "schermo intero", html: `      <ul>
        <li><strong>Schermo intero</strong>: il pulsante con i quattro angoli (in cima alla barra laterale, nel blocco note, oppure Altro → Schermo intero) nasconde la barra in basso del tablet, con le app, e quella in alto. Così non apri più app per sbaglio mentre scrivi.</li>
        <li>Per vedere le barre per un attimo scorri dal bordo in basso o in alto: ricompaiono e poi si nascondono da sole. Per uscire tocca di nuovo il pulsante, o fai il gesto Indietro. Se lo lasci attivo, alla prossima apertura dell’app torna al primo tocco.</li>
      </ul>` },
  { v: "3.66", title: "blocco note veloce anche con fogli lunghi", html: `      <ul>
        <li>Il blocco note ora disegna solo la parte del foglio che vedi, come le app di disegno: prima la tela era grande quanto tutto il foglio, e nelle sezioni, dove i fogli si allungano, diventava enorme e il tablet rallentava sempre di più. Ora resta veloce qualunque sia la lunghezza del foglio o lo zoom. I tuoi appunti non cambiano.</li>
      </ul>` },
  { v: "3.65", title: "Affianca: scambia le finestre o mettile una sopra l’altra", html: `      <ul>
        <li>Sulla barretta tra le due finestre ci sono ora tre comandi: <strong>⇆ Scambia</strong> (il pannello passa dall’altra parte: a sinistra invece che a destra, o in alto invece che in basso), la <strong>maniglia</strong> da trascinare per allargarle, e <strong>una sopra l’altra / una accanto all’altra</strong> (sul tablet e sul computer). L’app ricorda la disposizione.</li>
      </ul>` },
  { v: "3.64", title: "blocco note più veloce quando scrivi", html: `      <ul>
        <li>La scrittura nel blocco note è più reattiva: la tela trasparente dell’evidenziatore esiste solo mentre lo usi (prima pesava sempre, grande quanto il foglio), la posizione del foglio si calcola una volta per tratto, e Chrome usa la modalità a bassa latenza pensata per la scrittura a mano, così l’inchiostro compare più vicino alla punta.</li>
      </ul>` },
  { v: "3.63", title: "blocco note: zoom, evidenziatore e altro, come Samsung Notes", html: `      <ul>
        <li><strong>Zoom</strong>: con due dita (allarga per ingrandire, e spostandole scorri il foglio), con i pulsanti − / % / + in alto, al computer con Ctrl+rotellina o Ctrl + e Ctrl −. Toccando la percentuale torni al 100%. Ingrandito, il foglio scorre anche di lato.</li>
        <li><strong>Evidenziatore</strong> trasparente, con i suoi colori, che non copre la scrittura.</li>
        <li><strong>Tieni premuto per raddrizzare</strong>: alla fine di un tratto tieni ferma la penna un attimo e diventa una linea dritta; continuando a muoverti ne sposti l’estremo.</li>
        <li><strong>Ripeti</strong> accanto ad Annulla (Ctrl+Y).</li>
        <li><strong>Gomma per area</strong>: tocca di nuovo la gomma per passare da “per tratto” (cancella il tratto intero) a “per area” (cancella solo il pezzo sotto la gomma).</li>
        <li><strong>Lazo</strong>: con una selezione, tocca un colore o uno spessore per cambiarli; trascina il quadratino nell’angolo per ridimensionarla; <strong>Duplica</strong> ne fa una copia.</li>
        <li>Sfondo anche <strong>a puntini</strong>; più colori, e il <strong>+</strong> per sceglierne uno a piacere.</li>
      </ul>` },
  { v: "3.62", title: "riconoscimento della voce più preciso con i termini medici", html: `      <ul>
        <li>Nell’<strong>Interrogazione</strong>, se hai la chiave di Gemini, puoi scegliere il riconoscimento <strong>Gemini</strong>: la risposta si registra e Gemini la trascrive in italiano riconoscendo i termini medici e anatomici dei tuoi appunti, e la valuta nella stessa richiesta (non costa una richiesta in più). L’inizio e le pause si misurano dal suono, quindi sono più affidabili. Dopo la valutazione, “Cosa ha capito il professore” mostra la trascrizione.</li>
        <li>Con il riconoscimento di <strong>Chrome</strong> (anche nell’Orale, nelle Domande e nella simulazione d’esame), l’app usa gli appunti della sezione come vocabolario: tra le trascrizioni proposte sceglie quella con più termini degli appunti e corregge le parole quasi uguali a un termine lungo (per esempio un nome anatomico storpiato).</li>
      </ul>` },
  { v: "3.61", title: "interrogazione con l’AI; indovina dall’immagine", html: `      <ul>
        <li><strong>Interrogazione</strong> (barra laterale, pulsante <strong>Interrogami</strong> in una sezione o in una cartella, Altro del notebook): il professore (l’AI) ti fa una domanda dai tuoi appunti e la legge ad alta voce; rispondi a voce (o scrivendo), poi tocca “Ho finito”. Ricevi un <strong>voto indicativo in trentesimi</strong>, cosa hai detto bene, cosa mancava, cosa correggere, una <strong>risposta modello</strong> da leggere o ascoltare, e una <strong>domanda di approfondimento</strong>, come all’orale.</li>
        <li>Pensata per chi tentenna: mentre rispondi vedi da quanti secondi aspetti a partire; dopo la risposta l’app ti dice quanto ci hai messo a partire, le pause lunghe e gli intercalari (ehm, cioè, praticamente), con un consiglio. Se ti blocchi, <strong>Aiutami a partire</strong> mostra la traccia dei punti da toccare, senza le risposte. Alla fine c’è il riepilogo con la media e l’elenco di cosa ripassare.</li>
        <li><strong>Indovina dall’immagine</strong> negli atlanti (di anatomia e diagnostico): un’immagine delle tue schede e quattro risposte, scelte prima tra quelle dello stesso tipo (ECG con ECG, apparato con apparato).</li>
      </ul>` },
  { v: "3.60", title: "lettore PDF completo in Affianca", html: `      <ul>
        <li>In <strong>⇆ Affianca</strong>, un PDF si apre ora con il <strong>lettore completo</strong>: evidenzia, sottolinea e barra (anche sulle scansioni), penna, gomma, forme, note, segnalibri e indice, ricerca, figure, flashcard e cloze dal testo, zoom con due dita. È lo stesso lettore della pagina intera, nel pannello.</li>
        <li>Le modifiche fatte nel pannello compaiono subito anche nel resto dell’app, e viceversa (vale anche con l’app aperta in due schede). I collegamenti del lettore verso una sezione si aprono nella parte principale, accanto al PDF.</li>
        <li>“Apri qui” porta il PDF a pagina intera, alla pagina dove eri arrivata nel pannello.</li>
      </ul>` },
  { v: "3.59", title: "modifica e rimanda nelle flashcard", html: `      <ul>
        <li>Nel ripasso delle flashcard, <strong>✎ Modifica</strong> apre una finestra con fronte, retro e tag: salvi e continui il ripasso dallo stesso punto (“Editor completo” porta all’editor di prima).</li>
        <li><strong>Rimanda…</strong> sposta la flashcard a domani, tra 2 o 3 giorni, tra una settimana o al giorno che scegli. Una flashcard già in ripasso torna quel giorno con il suo intervallo; una nuova resta fuori fino a quel giorno. “Annulla” nel messaggio la rimette subito.</li>
        <li>Anche nella selezione multipla (Seleziona, nell’elenco delle flashcard) c’è <strong>Rimanda…</strong>, per spostare più flashcard pesanti insieme.</li>
      </ul>` },
  { v: "3.58", title: "algoritmi nelle note cliniche, risposta con la tastiera nelle flashcard", html: `      <ul>
        <li><strong>Algoritmi</strong> nelle note cliniche (Modifica → Algoritmi): scrivi i passi come un elenco con i rientri, un passo per riga e i rami sotto il passo da cui partono (Tab rientra). “Sì: …”, “No: …” o “Se …: …” all’inizio di un ramo diventano l’etichetta della freccia; una domanda con il ? diventa un rombo arrotondato. Mentre scrivi vedi il diagramma, e nella nota l’algoritmo compare disegnato dall’alto in basso. Puoi metterne più d’uno (diagnostico, terapeutico…).</li>
        <li><strong>Flashcard con la tastiera</strong>: nel ripasso, accanto a “Lavagna”, c’è <strong>Scrivi con la tastiera</strong>. Scrivi la risposta, poi Mostra la risposta (anche Ctrl+Invio): la tua risposta compare sotto quella giusta, con in verde le parole importanti del retro che hai scritto e l’elenco di quelle che mancano, per aiutarti a darti il voto. Lavagna e tastiera si possono usare anche insieme.</li>
      </ul>` },
  { v: "3.57", title: "cartelle, note a comparsa, semaforo nelle mappe", html: `      <ul>
        <li><strong>Cartelle</strong>: nella pagina di un notebook il primo livello (i macro-argomenti) è fatto di cartelle. Le tocchi per entrare: dentro trovi le sezioni e i sottoargomenti, con i pulsanti per scrivere una sezione, creare un sottoargomento o importare proprio lì. Il percorso in cima a una sezione riporta alla sua cartella. “Cerca nel notebook” trova le sezioni in tutte le cartelle.</li>
        <li><strong>Note a comparsa</strong>: seleziona del testo e tocca <strong>ⓘ Nota</strong> nella barra (o il pulsante ⓘ Nota in Modifica): dopo il testo compare una ⓘ che si apre con un tocco, come le note di XMind. Dalla nota aperta puoi modificarla o toglierla. Nel testo si scrivono così: ^[testo della nota].</li>
        <li>Nelle <strong>mappe</strong> le note dei nodi hanno ora una ⓘ ben visibile (al computer, passandoci sopra, vedi anche l’inizio della nota).</li>
        <li><strong>Semaforo nel ripasso delle mappe</strong>: quando scopri un ramo, scegli com’è andata (verde, giallo, arancio, rosso); il ramo si colora. I rami rimasti rossi o arancio in più ripassi diventano <strong>punti deboli</strong>, come nel Cloze: li trovi in fondo alla sezione, nel Ripasso e nella simulazione d’esame.</li>
      </ul>` },
  { v: "3.56", title: "tasto Cancella, blocco note con lazo e quadretti, evidenziare le scansioni", html: `      <ul>
        <li>Con una tastiera collegata al tablet, <strong>Cancella</strong> in un campo già vuoto chiudeva la finestra (Android lo prendeva per “Indietro”). Ora non succede più.</li>
        <li><strong>Blocco note</strong>: il <strong>lazo</strong> circonda i tratti per selezionarli; poi li trascini dove vuoi, oppure li elimini con il cestino (o Canc). Lo <strong>sfondo</strong> si sceglie con il pulsante accanto: righe, quadretti o bianco.</li>
        <li><strong>Salva</strong> (la freccia in giù) scarica la pagina come immagine, tutte le pagine in un PDF, oppure mette la pagina in fondo alla sezione aperta, sotto “Appunti a mano”.</li>
        <li><strong>PDF da scansioni</strong>: nelle pagine senza testo (le scansioni sono immagini), con Evidenzia, Sottolinea o Barra trascini un riquadro sulla parte da segnare. Nei PDF con il testo funziona come prima.</li>
      </ul>` },
  { v: "3.55", title: "codice riordinato", html: `      <ul>
        <li>Nessuna funzione nuova: il codice dell’app, che era un unico file di oltre un megabyte, ora è diviso in sei moduli per argomento (base, notebook e sezioni, flashcard, PDF, materie cliniche, app). Così ogni modifica futura tocca un pezzo più piccolo, con meno rischi di rompere altro.</li>
        <li>Tutte le funzioni sono state riprovate dopo il riordino.</li>
      </ul>` },
  { v: "3.54", title: "note cliniche più ricche e diagnosi differenziale", html: `      <ul>
        <li>Le <strong>note cliniche</strong> hanno ora, tutti facoltativi: <strong>specialità</strong>; <strong>epidemiologia</strong> (incidenza, prevalenza, chi colpisce, fattori di rischio, codice di esenzione); <strong>diagnosi</strong> (clinica, di laboratorio, strumentale…, criteri, esami di primo e secondo livello, esame di riferimento); <strong>diagnosi differenziale</strong> collegata ad altre note; complicanze, stadiazione, prognosi; <strong>terapia</strong>; note; <strong>link</strong> e fonti. Nella scheda li apri solo quando ti servono; le note di prima restano com’erano.</li>
        <li>Nella nota, la diagnosi differenziale mostra per ogni malattia collegata i <strong>sintomi in comune</strong> e quelli <strong>solo suoi</strong>. Il collegamento vale nei due sensi. “Cerca su” apre Orphanet, MSD Manuals, PubMed e le linee guida sul nome della malattia.</li>
        <li><strong>Ricerca per più sintomi</strong>: scrivili separati da virgole (o tocca i sintomi sotto): in cima le malattie che ne hanno di più, con il conto (per esempio 3/4). Filtro per specialità.</li>
        <li><strong>Diagnosi differenziale</strong> (seconda scheda delle note cliniche): “Dai sintomi alla diagnosi” ti mostra alcuni sintomi di una tua nota e quattro diagnosi possibili, scelte tra quelle con sintomi in comune; dopo la risposta vedi quali sintomi spiega o non spiega ciascuna. “Cosa entra in diagnosi differenziale” ti chiede di scegliere le malattie collegate a un quadro.</li>
      </ul>` },
  { v: "3.53", title: "Farmacologia con il confronto; mappe in Affianca", html: `      <ul>
        <li><strong>Farmacologia</strong> (barra laterale o Altro): una scheda per farmaco, con area, <strong>classe</strong> e segno di <strong>prototipo</strong>, e i titoli pronti (meccanismo, farmacocinetica, indicazioni, effetti avversi, controindicazioni, interazioni, monitoraggio, gravidanza, sovradosaggio e antidoto). Tag e collegamenti alle sezioni come negli atlanti.</li>
        <li>La scheda <strong>Confronta</strong> mette i farmaci di una classe (o quelli che scegli) in una <strong>tabella</strong>: una riga per titolo, una colonna per farmaco, il prototipo per primo. Il testo viene dalle schede, quindi non lo scrivi due volte. Con <strong>Ripassa</strong> le celle si coprono e le scopri toccandole.</li>
        <li><strong>Mappe in Affianca</strong>: in ⇆ Affianca c’è la scheda <strong>Mappa</strong>. Scegli la sezione (prima quella che stai leggendo, o quella del PDF aperto) e nel pannello hai tutta la scheda Mappe: crei la mappa, la modifichi mentre leggi il PDF o gli appunti e da Altro la scarichi come file XMind.</li>
      </ul>` },
  { v: "3.52", title: "Atlante di anatomia; l’Atlante diventa Atlante diagnostico", html: `      <ul>
        <li><strong>Atlante di anatomia</strong> (barra laterale o Altro): una scheda per tavola o struttura, con apparato (osteologia, miologia, cardiovascolare, sistema nervoso…) e regione scelta da te. L’elenco mostra le immagini in miniatura. Carica la figura con ＋ Foto e fanne l’esercizio delle etichette o l’image occlusion.</li>
        <li><strong>Tag</strong> nei dati della scheda, per filtrare l’elenco (vale anche per microbiologia, atlante diagnostico e diario). <strong>Collegamenti</strong>: “Collega una sezione del notebook” unisce la scheda ai tuoi appunti; nella scheda vedi “Collegata a”, nella sezione collegata la trovi tra le “Pagine che rimandano qui”.</li>
        <li>Il vecchio <strong>Atlante</strong> (ECG, emogas, Rx) ora si chiama <strong>Atlante diagnostico</strong>: le schede restano tutte lì.</li>
      </ul>` },
  { v: "3.51", title: "intervalli delle flashcard modificabili", html: `      <ul>
        <li>Gli intervalli erano già identici a quelli di Anki, compresi i 4 giorni di “Facile” su una carta nuova. Ora li puoi cambiare in <strong>Impostazioni → Flashcard → Intervalli</strong>: passi di apprendimento, passi dopo un errore, primo intervallo con “Bene” e con “Facile”, facilità iniziale, bonus di “Facile”, intervallo massimo.</li>
        <li>Se 4 giorni ti sembrano troppi per una carta appena vista, metti “Facile” a 2 o 3. “Ripristina i valori di Anki” torna a quelli di partenza. Le modifiche valgono dalle prossime risposte; i pulsanti del ripasso mostrano già i nuovi intervalli.</li>
      </ul>` },
  { v: "3.50", title: "audio nelle sezioni, con segnalibri", html: `      <ul>
        <li>Ogni sezione ha la scheda <strong>Audio</strong>: <strong>Carica un audio</strong> (mp3, m4a, wav, ogg…) oppure <strong>● Registra</strong> la lezione direttamente.</li>
        <li>Il <strong>lettore resta in basso</strong> anche quando passi a Leggi o Modifica: scrivi gli appunti mentre ascolti. Avanti e indietro, velocità da 0,75× a 2×, barra con i segnalibri; riprende da dove eri rimasta.</li>
        <li><strong>＋ Segnalibro</strong> segna il punto (Alt+B al computer), anche mentre registri; poi gli dai un nome. Nella scheda Audio i segnalibri si toccano per ripartire da lì.</li>
        <li><strong>⏱ Nel testo</strong> (Alt+T) scrive il minuto, per esempio “⏱ 12:34”, dove hai il cursore in Modifica; in Leggi diventa un pulsante che fa ripartire l’audio da quel punto.</li>
        <li>I file audio restano su questo dispositivo (sono grandi per Drive e per il backup); nome, durata e segnalibri si sincronizzano con la sezione. Su un altro dispositivo puoi ricollegare lo stesso file e ritrovi i segnalibri.</li>
      </ul>` },
  { v: "3.49", title: "più flashcard insieme, stampa e PDF, protezione dell’archivio", html: `      <ul>
        <li><strong>Selezione multipla delle flashcard</strong>: nell’elenco di un mazzo (Flashcard → notebook) o nella scheda Flashcard di una sezione tocca <strong>Seleziona</strong>, poi le flashcard da eliminare. Al computer Maiusc + clic prende tutte quelle in mezzo. Nella barra in basso: Tutte, Nessuna, <strong>Doppioni</strong> (le flashcard con lo stesso fronte, lasciando la prima) ed <strong>Elimina</strong>.</li>
        <li><strong>Stampa o salva in PDF</strong>: il pulsante Stampa in cima a una sezione, oppure “Stampa o salva in PDF” nel menu Altro del notebook per stamparlo tutto (ogni sezione da una pagina nuova). Nella finestra di stampa scegli la stampante o “Salva come PDF”. Puoi nascondere i cloze per esercitarti su carta.</li>
        <li><strong>Proteggi l’archivio</strong> in Impostazioni → Backup: chiede al browser di non cancellare mai i dati dell’app quando manca spazio. Se il browser non lo concede (Chrome lo fa di solito dopo che installi l’app sulla schermata Home o la usi spesso), tieni attivo Drive o fai un backup.</li>
      </ul>` },
  { v: "3.48", title: "più parti insieme per il cloze", html: `      <ul>
        <li><strong>Al computer</strong>: seleziona la prima parte, poi tieni premuto <strong>Ctrl</strong> (⌘ sul Mac) mentre selezioni le altre. Le parti tenute da parte restano segnate con un riquadro tratteggiato; alla fine tocca <strong>Cloze</strong> (o un colore, la sottolineatura, ✕) e vale per tutte. Un clic normale ricomincia da capo, Esc le lascia perdere.</li>
        <li><strong>Sul tablet e sul telefono</strong>: seleziona una parte e tocca <strong>＋ Altra parte</strong> nella barra; poi seleziona la successiva, e così via. Il pulsante mostra quante parti hai; “✕ N parti” le lascia perdere.</li>
        <li>Anche Flashcard e Nota clinica usano tutte le parti, come elenco puntato. Shift resta per allungare una selezione, come sempre.</li>
      </ul>` },
  { v: "3.47", title: "StudyHub: scegli sempre materia e argomento", html: `      <ul>
        <li>“Segna come studiata in StudyHub” chiede <strong>sempre</strong> la materia e l’argomento. La materia proposta è quella usata l’ultima volta per quel notebook, oppure quella con il nome più simile: maiuscole, accenti, virgole e spazi non contano più. Prima, se il nome non era identico, proponeva “Nuova materia” e bastava un tocco per crearne una doppia.</li>
        <li><strong>Nuova materia</strong> non è mai scelta da sola: devi selezionarla e scriverne il nome; se ne esiste già una simile, l’app te lo dice e ti propone di usare quella.</li>
        <li>Per l’argomento scegli tra <strong>Argomento che c’è già</strong> (con la ricerca, e quello con lo stesso nome già evidenziato) e <strong>Nuovo argomento</strong>, di cui puoi cambiare il nome e scegliere dove metterlo.</li>
        <li>Per le sezioni finite nella materia sbagliata: nella sezione, <strong>Cambia materia o argomento</strong> la sposta dove vuoi; l’argomento che il Notebook aveva creato nella materia sbagliata sparisce. La materia doppia, ormai vuota, la elimini da StudyHub.</li>
        <li>Se il Notebook non vede le materie di StudyHub (non l’hai mai aperto in questo browser), te lo dice e ti fa aprire StudyHub prima di segnare.</li>
      </ul>` },
  { v: "3.46", title: "score clinici, microbiologia, atlante, diario, protezione dei dati", html: `      <ul>
        <li><strong>Score clinici</strong> (Altro o barra laterale): CHA₂DS₂-VASc, HAS-BLED, Wells per embolia e per TVP, CURB-65, qSOFA, NEWS2, Glasgow, Child-Pugh, MELD e MELD-Na, con il punteggio che si aggiorna mentre spunti e la lettura delle soglie. La fonte sono io (Claude), sulle linee guida citate sotto ogni score.</li>
        <li><strong>Microbiologia</strong>: una scheda per microrganismo (batterio, virus, fungo, parassita, prione), raggruppate come vuoi tu (per esempio Cocchi Gram+), con i titoli pronti: caratteristiche, virulenza, malattie, diagnosi, terapia e resistenze, prevenzione. Parte vuota.</li>
        <li><strong>Atlante</strong>: ECG, emogas, Rx torace, ecografie, TC e altro. Carichi l’immagine, ne fai l’esercizio delle etichette e scrivi la lettura; per ECG, emogas e Rx i titoli seguono l’ordine di lettura. Parte vuoto.</li>
        <li><strong>Diario di tirocinio</strong>: una pagina per giornata con data, reparto, tutor e procedure (eseguite, assistite, osservate, quante volte); la scheda <strong>Procedure</strong> le somma tutte.</li>
        <li><strong>Protezione dei dati</strong>: l’app chiede al browser di non cancellare mai il suo archivio. Se non usi Drive e non fai un backup da due settimane, o se Drive non si sincronizza da tre giorni, nella pagina dei notebook compare un avviso. In Impostazioni → Backup vedi lo spazio usato e se l’archivio è protetto.</li>
        <li>Da ora, dopo ogni aggiornamento compare una finestra con le <strong>novità</strong>.</li>
      </ul>` },
  { v: "3.45", title: "correzioni del lettore PDF", html: `      <ul>
        <li><strong>Zoom</strong>: con due dita o Ctrl + rotellina resta fermo sul punto che stai guardando. Prima, nei PDF lunghi, più eri avanti più lo zoom ti faceva saltare di pagine.</li>
        <li><strong>Evidenziare col dito o con la penna</strong>: con lo strumento Evidenzia (o Sottolinea, Barra), se selezioni tenendo premuto e allarghi con le maniglie, l’app non evidenzia più da sola a metà: compare la barra con i colori e tocchi quello che vuoi quando la selezione è giusta. Con la penna evidenzia appena la alzi dopo aver trascinato; con il mouse come prima.</li>
        <li><strong>Affianca con PDF pesanti</strong>: se il PDF è lo stesso del lettore, il pannello usa quello già aperto invece di caricarne una seconda copia; disegna una pagina alla volta (prima le più vicine), ne tiene poche in memoria e chiude davvero il PDF quando cambi o chiudi il pannello. Prima i PDF aperti si accumulavano e il tablet si bloccava.</li>
      </ul>` },
  { v: "3.44", title: "sposta un paragrafo in un’altra sezione", html: `      <ul>
        <li>Seleziona del testo in Leggi o nel Cloze e tocca <strong>↗ Sposta</strong> nella barra. L’app prende il blocco intero dove hai selezionato: un <strong>titolo con tutto quello che contiene</strong> (fino al titolo successivo dello stesso livello), le <strong>voci di elenco</strong> toccate con le loro sottovoci, un paragrafo o una tabella. Prima di spostare vedi l’anteprima.</li>
        <li>Scegli la sezione di arrivo (prima quelle dello stesso notebook) e dove metterlo: in fondo, all’inizio o dentro uno dei suoi titoli. Se c’è un titolo con lo stesso nome, è già proposto; i titoli spostati scendono di livello quando finiscono dentro un altro titolo.</li>
        <li>“Lasciane una copia anche qui” copia invece di spostare. Dopo lo spostamento, <strong>Annulla</strong> nel messaggio rimette tutto com’era.</li>
      </ul>` }
];
const verNum = v => String(v || '0').split('.').map(Number).reduce((a, x, i) => a + x / Math.pow(1000, i), 0);
function showChangesIfNew() {
  const KEY = 'nb-seen-version';
  let seen = '';
  try { seen = localStorage.getItem(KEY) || ''; localStorage.setItem(KEY, APP_VERSION); } catch { return; }
  if (!seen || verNum(seen) >= verNum(APP_VERSION)) return;
  const news = CHANGES.filter(c => verNum(c.v) > verNum(seen)).slice(0, 4);
  if (!news.length) return;
  const sh = openSheet(`
    <h2>Novità della versione ${APP_VERSION}</h2>
    <div class="notes changes">${news.map(c => `<h3>${esc(c.v)}: ${esc(c.title)}</h3>${c.html}`).join('')}</div>
    <p class="hint">Tutte le novità precedenti sono nella Guida.</p>
    <div class="modal-actions"><a class="btn ghost" href="#/guide" data-x>Apri la Guida</a><button class="btn primary" type="button" data-x>Ho capito</button></div>`, { label: 'Novità' });
  $$('[data-x]', sh.el).forEach(b => b.addEventListener('click', () => sh.close()));
}

/* =====================================================================
   v3.38: Affianca — una sezione o un PDF in un pannello di fianco
   Di fianco anche sul tablet in verticale (da 700 px), sotto sul telefono.
   Il pannello mostra in sola lettura; “Apri qui” lo porta nella pagina principale.
   ===================================================================== */
// il documento del lettore PDF aperto, che Affianca può riusare
const PdfShared = { id: '', doc: null };
const SPLIT_ICONS = {
  swapH: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4"/></svg>',
  swapV: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 20V5M4 9l4-4 4 4M16 4v15M12 15l4 4 4-4"/></svg>',
  stack: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 12h16"/></svg>',
  side: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="2"/><path d="M12 4v16"/></svg>'
};
const Split = {
  KEY: 'nb-split',
  el: null,
  item: null,          // { kind: 'sec' | 'pdf', id, page? }
  pdf: null,           // documento aperto nel pannello
  zoom: 1,
  io: null,
  rendered: new Map(),
  prefs() { let p = {}; try { p = JSON.parse(localStorage.getItem(this.KEY) || '{}') || {}; } catch { p = {}; } return { w: 0.5, h: 0.5, ...p }; },
  setPrefs(ch) { const p = { ...this.prefs(), ...ch }; try { localStorage.setItem(this.KEY, JSON.stringify(p)); } catch { /* niente */ } return p; },
  // v3.65: affiancate o una sopra l’altra, e scambiabili (pannello a sinistra o in alto)
  wideOk: () => matchMedia('(min-width: 700px)').matches,
  side() { return this.wideOk() && !this.prefs().stack; },
  swapped() { return !!this.prefs().swap; },
  applyMode() {
    const b = document.body.classList;
    const open = this.isOpen();
    b.toggle('split-stack', open && this.wideOk() && !!this.prefs().stack);
    b.toggle('split-swap', open && this.swapped());
    b.toggle('split-top', open && this.swapped() && !this.side());
    if (!this.el) return;
    const side = this.side();
    const sw = $('[data-sp="swap"]', this.el), or = $('[data-sp="orient"]', this.el);
    sw.innerHTML = side ? SPLIT_ICONS.swapH : SPLIT_ICONS.swapV;
    sw.title = sw.ariaLabel = 'Scambia le due finestre';
    or.hidden = !this.wideOk();
    or.innerHTML = side ? SPLIT_ICONS.stack : SPLIT_ICONS.side;
    or.title = or.ariaLabel = side ? 'Una sopra l’altra' : 'Una accanto all’altra';
    $('.split-grip', this.el).setAttribute('aria-orientation', side ? 'vertical' : 'horizontal');
  },
  isOpen() { return document.body.classList.contains('split-open'); },
  leftW() { return window.innerWidth >= 900 && !document.body.classList.contains('nav-hidden') ? 232 : 0; },
  maxW() { return Math.max(300, window.innerWidth - this.leftW() - 300); },
  maxH() { return Math.max(220, window.innerHeight - 96 - 60); },
  curW() { const p = this.prefs(); const free = window.innerWidth - this.leftW(); return Math.round(Math.min(this.maxW(), Math.max(300, (+p.w || 0.5) * free))); },
  curH() { const p = this.prefs(); return Math.round(Math.min(this.maxH(), Math.max(200, (+p.h || 0.5) * this.maxH()))); },
  apply({ w, hPx } = {}) {
    const ww = w === undefined ? this.curW() : Math.round(Math.min(this.maxW(), Math.max(300, w)));
    const hh = hPx === undefined ? this.curH() : Math.round(Math.min(this.maxH(), Math.max(200, hPx)));
    document.documentElement.style.setProperty('--split-w', `${ww}px`);
    document.documentElement.style.setProperty('--split-h', `${hh}px`);
    this._w = ww; this._h = hh;
  },
  savePos() {
    if (this.side()) this.setPrefs({ w: +(this._w / (window.innerWidth - this.leftW())).toFixed(3) });
    else this.setPrefs({ h: +(this._h / this.maxH()).toFixed(3) });
  },
  build() {
    if (this.el) return;
    const el = document.createElement('aside');
    el.className = 'split-dock';
    el.setAttribute('aria-label', 'Pannello affiancato');
    el.hidden = true;
    el.innerHTML = `
      <div class="sh-grip split-grip" role="separator" tabindex="0" aria-label="Trascina per cambiare la dimensione del pannello; anche con le frecce"></div>
      <div class="split-ctl" role="group" aria-label="Disposizione delle due finestre">
        <button type="button" data-sp="swap"></button>
        <span class="split-handle" aria-hidden="true"></span>
        <button type="button" data-sp="orient"></button>
      </div>
      <header class="split-head">
        <button type="button" class="btn sm ghost split-back" data-sp="back" aria-label="Indietro nel pannello" title="Indietro nel pannello">‹</button>
        <div class="split-title"><small class="split-kind"></small><strong class="split-name"></strong></div>
        <div class="split-acts">
          <button type="button" class="btn sm ghost" data-sp="pick" title="Scegli un’altra sezione, PDF, mappa o strumento">Cambia</button>
          ${helpBtn('splitView')}
          <button type="button" class="btn sm ghost" data-sp="open" title="Apri questa pagina nella finestra principale">Apri qui</button>
          ${FullScreen.supported() ? '<button type="button" class="sh-ic split-fs" data-sp="fs" data-fs-btn></button>' : ''}
          <button type="button" class="sh-ic" data-sp="close" aria-label="Chiudi il pannello" title="Chiudi">${SH_ICONS.close}</button>
        </div>
        <div class="split-pdfbar" hidden>
          <button type="button" class="btn sm ghost" data-sp="prev" aria-label="Pagina precedente">‹</button>
          <label class="split-pg"><span class="sr-only">Pagina</span><input class="input" type="number" inputmode="numeric" min="1" data-sp-page><span class="split-tot"></span></label>
          <button type="button" class="btn sm ghost" data-sp="next" aria-label="Pagina successiva">›</button>
          <span class="split-zoom"><button type="button" class="btn sm ghost" data-sp="z-" aria-label="Riduci">−</button><button type="button" class="btn sm ghost" data-sp="z0" title="Adatta alla larghezza">100%</button><button type="button" class="btn sm ghost" data-sp="z+" aria-label="Ingrandisci">+</button></span>
          <select class="input split-bm" data-sp-bm aria-label="Vai a un segnalibro" hidden></select>
        </div>
      </header>
      <div class="split-body" tabindex="-1"></div>`;
    document.body.append(el);
    this.el = el;
    FullScreen.paint();
    // v4.22: idrata sempre immagini e blocchi HTML nel pannello Affianca (è fuori da #view/#modalRoot)
    const spObs = new MutationObserver(list => list.forEach(m => m.addedNodes.forEach(n => {
      if (n.nodeType === 1) { hydrateImages(n); hydrateHtmlBlocks(n); }
    })));
    spObs.observe(el, { childList: true, subtree: true });
    el.addEventListener('click', e => {
      const b = e.target.closest('[data-sp]');
      if (b) { this.act(b.dataset.sp); return; }
      const x = e.target.closest('a.xref');
      if (x) {
        const id = (x.getAttribute('href') || '').match(/#\/sec\/([^/]+)/)?.[1];
        if (id) { e.preventDefault(); this.show({ kind: 'sec', id }); return; }
      }
      const img = e.target.closest('img.nb-img');
      if (img && !img.closest('.io, .wy-b') && img.dataset.state === 'ok') {
        const sec = this.item && (this.item.kind === 'sec' || this.item.kind === 'map') ? secById(this.item.id) : null;
        const nb = sec && nbById(sec.notebookId);
        if (nb && (nb.kind === 'anat' || nb.kind === 'atlas') && typeof openAtlasViewer === 'function') {
          const slides = atlasSlidesFrom([sec]);
          const startIdx = Math.max(0, slides.findIndex(sl => sl.imgId === img.dataset.img));
          if (slides.length) {
            openAtlasViewer({
              kind: nb.kind, items: slides, startIdx,
              onChanged: () => { if (this.isOpen() && this.item?.kind === 'sec' && this.item.id === sec.id) this.show(this.item); }
            });
            return;
          }
        }
        openLightbox(img.dataset.img, sec ? { notebookId: sec.notebookId, sectionId: sec.id } : null);
      }
    });
    el.addEventListener('change', e => {
      if (e.target.matches('[data-sp-page]')) this.goPage(parseInt(e.target.value, 10) || 1);
      if (e.target.matches('[data-sp-bm]') && e.target.value) { this.goPage(+e.target.value); e.target.value = ''; }
    });
    this.bindGrip($('.split-grip', el));
    // la maniglia al centro dei comandi trascina come il bordo
    this.bindGrip($('.split-handle', el));
    window.addEventListener('resize', () => { if (this.isOpen()) this.applyMode(); });
    const body = $('.split-body', el);
    body.addEventListener('scroll', () => this.trackPage(), { passive: true });
    // due dita per lo zoom del PDF
    let pinch = null;
    const dist = (a, b) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
    body.addEventListener('touchstart', e => {
      if (this.item?.kind === 'pdf' && e.touches.length === 2) {
        const r = body.getBoundingClientRect();
        const mx = (e.touches[0].clientX + e.touches[1].clientX) / 2 - r.left;
        const my = (e.touches[0].clientY + e.touches[1].clientY) / 2 - r.top;
        pinch = { d: Math.max(10, dist(e.touches[0], e.touches[1])), z: this.zoom, ox: body.scrollLeft + mx, oy: body.scrollTop + my };
        $('.split-pages', this.el)?.style.setProperty('transform-origin', `${pinch.ox}px ${pinch.oy}px`);
      }
    }, { passive: true });
    body.addEventListener('touchmove', e => { if (pinch && e.touches.length === 2) { e.preventDefault(); this.preview(pinch.z * dist(e.touches[0], e.touches[1]) / pinch.d); } }, { passive: false });
    const endSplitPinch = e => { if (pinch && (!e.touches || e.touches.length < 2)) { pinch = null; this.setZoom(this.pending || this.zoom); } };
    body.addEventListener('touchend', endSplitPinch);
    body.addEventListener('touchcancel', endSplitPinch);
    body.addEventListener('wheel', e => { if (this.item?.kind === 'pdf' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); const dy = Math.max(-180, Math.min(180, e.deltaY)); this.setZoom(this.zoom * Math.exp(-dy * 0.0025)); } }, { passive: false });
    new ResizeObserver(() => { if (this.isOpen() && this.item?.kind === 'pdf') this.layoutPdf(); }).observe(body);
  },
  bindGrip(grip) {
    let d = null;
    grip.addEventListener('pointerdown', e => {
      if (e.button > 0) return;
      e.preventDefault();
      try { grip.setPointerCapture(e.pointerId); } catch { /* niente */ }
      d = { id: e.pointerId, x: e.clientX, y: e.clientY, w: this.curW(), h: this.curH() };
      this.el.classList.add('resizing');
    });
    grip.addEventListener('pointermove', e => {
      if (!d || e.pointerId !== d.id) return;
      // il pannello cresce verso la parte principale, da qualunque lato sia
      const k = this.swapped() ? -1 : 1;
      if (this.side()) this.apply({ w: d.w - k * (e.clientX - d.x) }); else this.apply({ hPx: d.h - k * (e.clientY - d.y) });
    });
    const end = e => { if (!d || e.pointerId !== d.id) return; d = null; this.el.classList.remove('resizing'); this.savePos(); window.dispatchEvent(new Event('resize')); };
    grip.addEventListener('pointerup', end);
    grip.addEventListener('pointercancel', end);
    grip.addEventListener('keydown', e => {
      let dir = { ArrowLeft: 1, ArrowRight: -1, ArrowUp: 1, ArrowDown: -1 }[e.key];
      if (!dir) return;
      e.preventDefault();
      if (this.swapped()) dir = -dir;
      if (this.side()) this.apply({ w: this.curW() + dir * 40 }); else this.apply({ hPx: this.curH() + dir * 40 });
      this.savePos();
    });
  },
  async show(item) {
    this.build();
    if (typeof Pad !== 'undefined' && Pad.isOpen()) Pad.close();
    if (ShDock.isOpen()) ShDock.close();
    this.el.hidden = false;
    const was = this.isOpen();
    const prevY = !was ? window.scrollY : null;
    document.body.classList.add('split-open');
    this.applyMode();
    this.apply();
    if (prevY !== null) {
      const appEl = $('.app');
      if (appEl) appEl.scrollTop = prevY;
    }
    if (!was) setTimeout(() => window.dispatchEvent(new Event('resize')), 30);
    this.item = item;
    const { h: jumpH = '', ...lastItem } = item;
    this.setPrefs({ last: lastItem });
    const body = $('.split-body', this.el);
    if (this.io) { this.io.disconnect(); this.io = null; }
    this.rendered.clear();
    $('.split-pdfbar', this.el).hidden = true;

    // v4.42: ogni vista in Affianca (Sezioni con tutte le schede e funzioni, PDF completo, Mappe,
    // Atlanti, Quiz, Flashcard, Clinica…) gira nella finestra isolata dell’app completa (?embed=1)
    if (!EMBED) {
      let targetHash = '#/notebooks';
      let kindLbl = 'Affianca';
      let titleLbl = 'Notebook';
      let isSamePdf = false;
      let targetPage = 1;

      if (item.kind === 'sec' || item.kind === 'edit' || item.kind === 'map') {
        const sec = secById(item.id);
        if (!sec) { this.close(); toast('Questa sezione non c’è più'); return; }
        const mode = item.kind === 'edit' ? 'edit' : item.kind === 'map' ? 'map' : (item.mode || (htmlOnly(sec) ? 'html' : 'read'));
        targetHash = `#/sec/${sec.id}/${mode}`;
        const path = [nbById(sec.notebookId)?.name, groupPathText(sec)].filter(Boolean).join(' › ');
        kindLbl = item.kind === 'map' ? `Mappe${path ? ` · ${path}` : ''}` : item.kind === 'edit' ? `Modifica${path ? ` · ${path}` : ''}` : (path || 'Sezione');
        titleLbl = sec.title;
      } else if (item.kind === 'pdf') {
        const meta = pdfById(item.id);
        if (!meta) { this.close(); toast('Questo PDF non c’è più'); return; }
        targetPage = item.page > 0 ? item.page : (meta.lastPage || 1);
        targetHash = `#/pdf/${meta.id}/${Math.max(1, targetPage)}${item.occ ? '/occ' : ''}`;
        kindLbl = 'PDF';
        titleLbl = meta.name;
        isSamePdf = !!(this.frame && this.frame.isConnected && this.frameReady && this.frameHash && this.frameHash.startsWith(`#/pdf/${meta.id}`));
      } else if (item.kind === 'route') {
        targetHash = item.hash || '#/notebooks';
        kindLbl = item.sub || 'Affianca';
        titleLbl = item.title || 'Notebook';
      }

      this.dropDoc();
      $('.split-kind', this.el).textContent = kindLbl;
      $('.split-name', this.el).textContent = titleLbl;
      this.frameHash = targetHash;

      if (isSamePdf && !item.occ) {
        try {
          this.frame.contentWindow?.postMessage({ nbEmbed: 'goto', page: targetPage }, location.origin);
          return;
        } catch { /* ricarico il frame */ }
      }
      if (this.frame && this.frame.isConnected && this.frameReady) {
        try {
          this.frame.title = titleLbl;
          this.frame.contentWindow?.postMessage({ nbEmbed: 'go', hash: targetHash, h: jumpH }, location.origin);
          return;
        } catch { /* ricarico il frame */ }
      }
      body.innerHTML = '';
      const fr = document.createElement('iframe');
      fr.className = 'split-frame';
      fr.title = titleLbl;
      const u = new URL('index.html', document.baseURI);
      u.search = jumpH ? `?embed=1&h=${encodeURIComponent(jumpH)}` : '?embed=1';
      u.hash = targetHash;
      fr.src = u.href;
      body.append(fr);
      this.frame = fr;
      this.frameReady = false;
      this.framePdfId = item.kind === 'pdf' ? item.id : '';
      return;
    }

    // Fallback (solo se mai chiamato da dentro un ambiente già EMBED)
    const meta = pdfById(item.id);
    if (!meta) { this.close(); toast('Questo PDF non c’è più'); return; }
    $('.split-pdfbar', this.el).hidden = false;
    $('.split-kind', this.el).textContent = 'PDF';
    $('.split-name', this.el).textContent = meta.name;
    try {
      this.dropDoc();
      let pdf;
      // se lo stesso PDF è già aperto nel lettore, uso quello: niente seconda copia in memoria
      if (PdfShared.id === meta.id && PdfShared.doc) pdf = { doc: PdfShared.doc, pages: PdfShared.doc.numPages, shared: true };
      else {
        const rec = await DB.run('pdfblobs', 'readonly', tx => tx.objectStore('pdfblobs').get(meta.id));
        if (!rec || !rec.blob) throw new Error('Questo PDF non è ancora su questo dispositivo: aprilo una volta dalla libreria PDF per scaricarlo.');
        await ensurePdfJs();
        const doc = await window.pdfjsLib.getDocument({ data: new Uint8Array(await rec.blob.arrayBuffer()) }).promise;
        pdf = { doc, pages: doc.numPages, shared: false };
      }
      if (this.item !== item) { if (!pdf.shared) pdf.doc.destroy(); return; }
      this.pdf = pdf;
      const first = await pdf.doc.getPage(1);
      const vp = first.getViewport({ scale: 1 });
      this.ratio = vp.height / vp.width;
      this.zoom = 1;
      $('.split-tot', this.el).textContent = `/ ${pdf.pages}`;
      $('[data-sp-page]', this.el).max = pdf.pages;
      const bms = (meta.bookmarks || []).slice().sort((a, b) => a.page - b.page);
      const sel = $('[data-sp-bm]', this.el);
      sel.hidden = !bms.length;
      sel.innerHTML = `<option value="">Segnalibri…</option>${bms.map(b => `<option value="${b.page}">p. ${b.page} · ${esc(b.title)}</option>`).join('')}`;
      body.innerHTML = `<div class="split-pages">${Array.from({ length: pdf.pages }, (_, i) => `<div class="split-page" data-p="${i + 1}"><canvas></canvas><span class="split-pn">${i + 1}</span></div>`).join('')}</div>`;
      this.layoutPdf();
      this.io = new IntersectionObserver(ens => ens.forEach(en => { if (en.isIntersecting) this.queue(+en.target.dataset.p); }), { root: body, rootMargin: '300px 0px' });
      $$('.split-page', body).forEach(p => this.io.observe(p));
      this.goPage(item.page || meta.lastPage || 1, true);
    } catch (err) {
      body.innerHTML = `<div class="empty"><p>${esc(err.message || 'Non riesco ad aprire il PDF.')}</p></div>`;
    }
  },
  // il PDF aperto solo per il pannello si chiude davvero, così la memoria si libera
  dropDoc() {
    const p = this.pdf;
    this.pdf = null;
    this.waitQ = [];
    if (this.item && this.item.kind !== 'pdf') { this.framePdfId = ''; }
    if (p && !p.shared) { try { p.doc.destroy(); } catch { /* già chiuso */ } }
  },
  layoutPdf() {
    if (!this.pdf || !this.el) return;
    const body = $('.split-body', this.el);
    const w = Math.max(200, (body.clientWidth - 24) * this.zoom);
    $$('.split-page', body).forEach(p => { p.style.width = `${w}px`; p.style.height = `${Math.round(w * this.ratio)}px`; });
    $('[data-sp="z0"]', this.el).textContent = `${Math.round(this.zoom * 100)}%`;
    // mentre trascini il bordo non ridisegno a ogni passo: aspetto che ti fermi
    clearTimeout(this.relayT);
    this.relayT = setTimeout(() => {
      this.rendered.forEach((v, n) => { if (v !== w) { this.rendered.delete(n); const el = $(`.split-page[data-p="${n}"]`, body); if (el && this.visible(el)) this.queue(n); } });
    }, 250);
  },
  visible(el) { const b = $('.split-body', this.el).getBoundingClientRect(); const r = el.getBoundingClientRect(); return r.bottom > b.top - 300 && r.top < b.bottom + 300; },
  // una pagina alla volta: con PDF pesanti disegnarne tante insieme bloccava il tablet
  waitQ: [],
  qBusy: false,
  queue(n) {
    if (!this.waitQ.includes(n)) this.waitQ.push(n);
    this.pump();
  },
  async pump() {
    if (this.qBusy) return;
    this.qBusy = true;
    try {
      while (this.waitQ.length && this.pdf) {
        // prima le pagine più vicine a quella che stai guardando
        const cur = this.curPage || 1;
        this.waitQ.sort((a, b) => Math.abs(a - cur) - Math.abs(b - cur));
        const n = this.waitQ.shift();
        const el = $(`.split-page[data-p="${n}"]`, this.el);
        if (el && this.visible(el)) await this.renderPage(n);
      }
    } finally { this.qBusy = false; }
  },
  async renderPage(n) {
    if (!this.pdf) return;
    const el = $(`.split-page[data-p="${n}"]`, this.el);
    if (!el) return;
    const w = parseFloat(el.style.width);
    if (this.rendered.get(n) === w) return;
    this.rendered.set(n, w);
    try {
      const pdf = this.pdf;
      const page = await pdf.doc.getPage(n);
      if (pdf !== this.pdf) return;
      const base = page.getViewport({ scale: 1 });
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const vp = page.getViewport({ scale: (w * dpr) / base.width });
      const cv = document.createElement('canvas');
      cv.width = Math.round(vp.width);
      cv.height = Math.round(vp.height);
      await page.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
      if (this.rendered.get(n) !== w) return;
      $('canvas', el).replaceWith(cv);
      // tengo in memoria solo le pagine vicine
      if (this.rendered.size > 6) {
        const cur = this.curPage || n;
        [...this.rendered.keys()].filter(k => Math.abs(k - cur) > 3).forEach(k => {
          this.rendered.delete(k);
          const c = $(`.split-page[data-p="${k}"] canvas`, this.el);
          if (c) c.replaceWith(document.createElement('canvas'));
        });
      }
    } catch { this.rendered.delete(n); }
  },
  goPage(n, instant = false) {
    if (!this.pdf) return;
    n = Math.max(1, Math.min(this.pdf.pages, n));
    const el = $(`.split-page[data-p="${n}"]`, this.el);
    const body = $('.split-body', this.el);
    if (el) body.scrollTo({ top: el.offsetTop - 8, behavior: instant ? 'auto' : 'smooth' });
    this.curPage = n;
    $('[data-sp-page]', this.el).value = n;
  },
  trackPage() {
    if (!this.pdf) return;
    const body = $('.split-body', this.el);
    const mid = body.scrollTop + body.clientHeight / 3;
    const pages = $$('.split-page', body);
    let n = 1;
    for (const p of pages) { if (p.offsetTop <= mid) n = +p.dataset.p; else break; }
    if (n !== this.curPage) { this.curPage = n; $('[data-sp-page]', this.el).value = n; this.setPrefs({ last: { ...this.item, page: n } }); }
  },
  preview(z) {
    this.pending = Math.max(0.6, Math.min(3, z));
    $('.split-pages', this.el)?.style.setProperty('transform', `scale(${this.pending / this.zoom})`);
  },
  setZoom(z) {
    const body = $('.split-body', this.el);
    const ratioY = body && body.scrollHeight ? (body.scrollTop + body.clientHeight * 0.35) / body.scrollHeight : null;
    this.zoom = Math.max(0.6, Math.min(3, z));
    this.pending = null;
    const sp = $('.split-pages', this.el);
    if (sp) { sp.style.removeProperty('transform'); sp.style.removeProperty('transform-origin'); }
    this.layoutPdf();
    if (body && ratioY !== null) body.scrollTop = Math.max(0, ratioY * body.scrollHeight - body.clientHeight * 0.35);
    else this.goPage(this.curPage || 1, true);
  },
  onFrameState(data) {
    if (!this.el || !this.isOpen()) return;
    if (typeof data.hash === 'string') {
      this.frameHash = data.hash;
      const pm = data.hash.match(/^#\/pdf\/([^/]+)/);
      this.framePdfId = pm ? pm[1] : '';
    }
    if (data.kind) $('.split-kind', this.el).textContent = data.kind;
    if (data.title) $('.split-name', this.el).textContent = data.title;
  },
  act(a) {
    if (a === 'fs') { FullScreen.toggle(); return; }
    if (a === 'close') this.close();
    else if (a === 'pick') this.pick();
    else if (a === 'back') {
      try { this.frame?.contentWindow?.postMessage({ nbEmbed: 'back' }, location.origin); } catch { /* niente */ }
    } else if (a === 'open') {
      const it = this.item;
      if (!it) return;
      let target = this.frameHash || '';
      try {
        const w = this.frame?.contentWindow;
        if (w?.location?.hash) target = w.location.hash;
        if (target.startsWith('#/pdf/')) {
          const m = target.match(/^#\/pdf\/([^/]+)/);
          const n = +(w?.document.querySelector('#pdfPage')?.value || 0);
          if (m && n) target = `#/pdf/${m[1]}/${n}`;
        }
      } catch { /* niente */ }
      if (!target) {
        const pg = this.curPage || it.page || 1;
        target = it.kind === 'route' ? (it.hash || '#/notebooks') : it.kind === 'sec' ? `#/sec/${it.id}/read` : it.kind === 'edit' ? `#/sec/${it.id}/edit` : it.kind === 'map' ? `#/sec/${it.id}/map` : `#/pdf/${it.id}/${pg}`;
      }
      this.close();
      go(target);
    } else if (a === 'swap' || a === 'orient') {
      this.setPrefs(a === 'swap' ? { swap: !this.swapped() } : { stack: !this.prefs().stack });
      this.applyMode();
      this.apply();
      setTimeout(() => window.dispatchEvent(new Event('resize')), 30);
    } else if (a === 'prev') this.goPage((this.curPage || 1) - 1);
    else if (a === 'next') this.goPage((this.curPage || 1) + 1);
    else if (a === 'z+') this.setZoom(this.zoom * 1.25);
    else if (a === 'z-') this.setZoom(this.zoom / 1.25);
    else if (a === 'z0') this.setZoom(1);
  },
  close() {
    if (!this.el) return;
    const prevY = pageScrollY();
    this.el.hidden = true;
    document.body.classList.remove('split-open');
    if (this.io) { this.io.disconnect(); this.io = null; }
    this.dropDoc();
    this.rendered.clear();
    $('.split-body', this.el).innerHTML = '';
    this.frame = null;
    this.frameReady = false;
    this.frameHash = '';
    this.framePdfId = '';
    this.applyMode();
    window.scrollTo(0, prevY);
    setTimeout(() => window.dispatchEvent(new Event('resize')), 30);
  },
  // scegli cosa mettere di fianco: prima quello che è vicino alla pagina aperta
  pick() {
    return new Promise(resolve => {
      const m = location.hash.match(/^#\/(sec|pdf)\/([^/]+)/);
      const here = m && m[1] === 'sec' ? secById(m[2]) : m && m[1] === 'pdf' ? secById(pdfById(m[2])?.sectionId) : null;
      const hereNb = here ? here.notebookId : (m && m[1] === 'pdf' ? pdfById(m[2])?.notebookId : null);
      const pdfs = [
        ...(here ? [...pdfsOf(here.id), ...pdfRefsOf(here).map(r => pdfById(r.pdfId))] : []),
        ...state.pdfs.filter(p => p.notebookId === hereNb),
        ...state.pdfs
      ].filter((p, i, a) => p && a.indexOf(p) === i && !(m && m[1] === 'pdf' && p.id === m[2]));
      const refPage = id => { const r = here && pdfRefsOf(here).find(x => x.pdfId === id); return r ? r.from : 0; };
      const secs = [...liveSecs()].filter(s => !(m && m[1] === 'sec' && s.id === m[2]))
        .sort((a, b) => (b.notebookId === hereNb) - (a.notebookId === hereNb) || (b.updated || 0) - (a.updated || 0));
      const where = s => [nbById(s.notebookId)?.name, groupPathText(s)].filter(Boolean).join(' › ');
      let tab = here && pdfs.length ? 'pdf' : 'sec';
      const sh = openSheet(`
        <h2>Affianca</h2>
        <p class="sheet-sub">Si apre di fianco con <b>tutte le sue funzioni complete</b> (schede, evidenziatori, lettore PDF, quiz, atlanti…).</p>
        <div class="seg" role="tablist" aria-label="Cosa affiancare">
          <button type="button" role="tab" data-spt="sec" aria-selected="${tab === 'sec'}">Sezione</button>
          <button type="button" role="tab" data-spt="pdf" aria-selected="${tab === 'pdf'}">PDF</button>
          <button type="button" role="tab" data-spt="map" aria-selected="${tab === 'map'}">Mappa</button>
          <button type="button" role="tab" data-spt="app" aria-selected="${tab === 'app'}">App</button>
        </div>
        <input type="search" class="input search" id="spQ" placeholder="Cerca" aria-label="Cerca">
        <ul class="list pick-list sp-list" id="spList"></ul>
        <div class="sp-new">${newSecFormHtml(hereNb || '', here ? here.groupId || '' : '')}</div>
        <div class="modal-actions"><button class="btn ghost" type="button" data-spx>Chiudi</button></div>`, { label: 'Affianca', onClose: v => resolve(v || null) });
      // la sezione nuova si apre nel pannello: da scrivere, o con le mappe se eri su Mappa
      bindNewSecForm(sh.el, s => { const it = { kind: tab === 'map' ? 'map' : 'edit', id: s.id }; sh.close(it); this.show(it); });
      const appTools = [
        ['#/recenti', '🕘 Cronologia sezioni', 'Ultime sezioni aperte e modificate, con riconoscimento doppioni'],
        ['#/misto', '🔀 Sessione mista (Interleaving)', 'Mescola Cloze, Flashcard e Parole chiave di argomenti diversi'],
        ['#/quiz', '🎯 Allenamento (Quiz & Occludi)', 'Tutti i quiz, Etichette, Occludi, Cloze e simulazioni'],
        ['#/cards', 'Flashcard', 'Mazzi e studio Anki (anche solo occlusioni)'],
        ['#/review', 'Ripasso', 'Sezioni e nuove aggiunte da ripassare oggi'],
        ['#/anat', 'Atlante di anatomia', 'Tavole anatomiche con etichette, annotazioni pastello e quiz'],
        ['#/atlas', 'Atlante diagnostico', 'ECG, emogas, Rx e immagini diagnostiche'],
        ['#/clinic', 'Note cliniche', 'Quadri clinici cercabili per sintomo e quiz DDx'],
        ['#/examq', 'Domande d’esame', 'Banca domande, frequenze, scalette e allenamento'],
        ['#/cases', 'Casi clinici', 'Casi con foto, PDF e modalità Risolvi'],
        ['#/lab', 'Medicina di laboratorio', 'Range, cause, referti, calcoli e allenamento'],
        ['#/semei', 'Semeiotica', 'Manovre, segni e punti di repere'],
        ['#/pharma', 'Farmacologia', 'Schede farmaci e tabella di confronto'],
        ['#/micro', 'Microbiologia', 'Schede microrganismi'],
        ['#/glossary', 'Glossario', 'Definizioni e termini medici'],
        ['#/papers', 'Articoli', 'Bibliografia e sintesi'],
        ['#/raccolta', 'Raccolta', 'Elementi salvati e clip'],
        ['#/pad', 'Blocco note (archivio)', 'Tutte le pagine scritte a mano e i fogli nei PDF'],
        ['#/notebooks', 'Notebook e cartelle', 'Esplora materie e cartelle'],
        ['#/search', 'Cerca ovunque', 'Ricerca globale su appunti, PDF e flashcard'],
        ['#/calendar', 'Calendario', 'Scadenze e statistiche']
      ];
      const list = $('#spList', sh.el);
      const draw = () => {
        const q = $('#spQ', sh.el).value;
        $('.sp-new', sh.el).hidden = tab === 'pdf' || tab === 'app';
        if (tab === 'app') {
          const hits = appTools.filter(([, name, sub]) => matchTokens(`${name} ${sub}`, q));
          list.innerHTML = hits.map(([hash, name, sub]) => `<li><button type="button" class="row" data-sproute="${esc(hash)}" data-sptitle="${esc(name)}"><span class="row-main"><span class="row-title">${esc(name)}</span><span class="row-sub">${esc(sub)}</span></span></button></li>`).join('') || '<li class="hint">Nessuno strumento trovato.</li>';
          return;
        }
        if (tab === 'map') {
          // prima la sezione che stai leggendo (o quella del PDF), poi quelle con mappe
          const cands = [...(here ? [here] : []), ...liveSecs().filter(s => s !== here).sort((a, b) => mapsOf(b).length - mapsOf(a).length || (b.updated || 0) - (a.updated || 0))];
          const hits = cands.filter(s => matchTokens(`${s.title} ${where(s)}`, q)).slice(0, 60);
          list.innerHTML = hits.map(s => { const n = mapsOf(s).length; return `<li><button type="button" class="row" data-spi="map:${s.id}"><span class="row-main"><span class="row-title">${esc(s.title)}</span><span class="row-sub">${esc(where(s))} · ${n ? `${n} ${n === 1 ? 'mappa' : 'mappe'}` : 'nessuna mappa: la crei lì'}${s === here ? ' · quella che stai leggendo' : ''}</span></span></button></li>`; }).join('') || '<li class="hint">Nessuna sezione trovata.</li>';
          return;
        }
        if (tab === 'sec') {
          const hits = secs.filter(s => matchTokens(`${s.title} ${where(s)}`, q)).slice(0, 60);
          list.innerHTML = hits.map(s => `<li><button type="button" class="row" data-spi="sec:${s.id}"><span class="row-main"><span class="row-title">${esc(s.title)}</span><span class="row-sub">${esc(where(s))}</span></span></button></li>`).join('') || '<li class="hint">Nessuna sezione trovata.</li>';
        } else {
          const hits = pdfs.filter(p => matchTokens(p.name, q)).slice(0, 60);
          list.innerHTML = hits.map(p => `<li><button type="button" class="row" data-spi="pdf:${p.id}:${refPage(p.id)}"><span class="row-main"><span class="row-title">${esc(p.name)}</span><span class="row-sub">${p.pages || '?'} pagine${refPage(p.id) ? ` · pagine di questa sezione da ${refPage(p.id)}` : ''}${here && p.sectionId === here.id ? ' · di questa sezione' : ''}</span></span></button></li>`).join('') || '<li class="hint">Nessun PDF trovato.</li>';
        }
      };
      draw();
      $('#spQ', sh.el).addEventListener('input', draw);
      $$('[data-spt]', sh.el).forEach(t => t.addEventListener('click', () => { tab = t.dataset.spt; $$('[data-spt]', sh.el).forEach(x => x.setAttribute('aria-selected', String(x === t))); draw(); }));
      $('[data-spx]', sh.el).onclick = () => sh.close(null);
      list.addEventListener('click', e => {
        const rb = e.target.closest('[data-sproute]');
        if (rb) {
          const it = { kind: 'route', hash: rb.dataset.sproute, title: rb.dataset.sptitle, sub: 'Affianca' };
          sh.close(it);
          this.show(it);
          return;
        }
        const b = e.target.closest('[data-spi]');
        if (!b) return;
        const [kind, id, pg] = b.dataset.spi.split(':');
        const it = { kind, id, page: +pg || 0 };
        sh.close(it);
        this.show(it);
      });
      setTimeout(() => $('#spQ', sh.el)?.focus(), 40);
    });
  },
  init() {
    document.addEventListener('click', e => {
      const pl = e.target.closest('.notes a[href^="#/pdf/"]');
      if (pl && !e.ctrlKey && !e.metaKey && !e.shiftKey && !EMBED) {
        const m = (pl.getAttribute('href') || '').match(/^#\/pdf\/([^/]+)(?:\/(\d+))?/);
        if (m && pdfById(m[1])) {
          e.preventDefault();
          e.stopPropagation();
          this.show({ kind: 'pdf', id: m[1], page: +(m[2] || 1) });
          return;
        }
      }
      const a = e.target.closest('a[href="#/split"], [data-split-open]');
      if (!a || e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      e.stopPropagation();
      if (a.dataset.splitOpen) { const [kind, id, pg] = a.dataset.splitOpen.split(':'); this.show({ kind, id, page: +pg || 0 }); return; }
      if (this.isOpen() && a.closest('.nav')) { this.close(); return; }
      this.pick();
    }, true);
    window.addEventListener('resize', () => { if (this.isOpen()) this.apply(); });
  }
};

/* =====================================================================
   v3.32: barra laterale a scomparsa, blocco note a mano accanto a ogni
   funzione, “Riprendi” l’ultimo argomento studiato
   ===================================================================== */


/* =====================================================================
   v4.08: Command Palette (Ctrl+K) e voci preferite nella barra laterale
   ===================================================================== */
const CmdPalette = {
  el: null,
  idx: 0,
  items: [],
  open() {
    if (this.el) { $('.cmd-in', this.el)?.focus(); return; }
    const ov = document.createElement('div');
    ov.className = 'overlay cmd-overlay';
    ov.innerHTML = `
      <div class="cmd-box" role="dialog" aria-modal="true" aria-label="Vai rapidamente a…">
        <div class="cmd-top">
          <svg class="cmd-ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
          <input type="search" class="cmd-in" placeholder="Vai a una sezione, PDF, nota clinica, esame o strumento…" autocomplete="off" spellcheck="false">
          <kbd class="cmd-kbd">Esc</kbd>
        </div>
        <ul class="cmd-list" role="listbox"></ul>
      </div>`;
    document.body.append(ov);
    this.el = ov;
    const inp = $('.cmd-in', ov);
    const list = $('.cmd-list', ov);
    ov.addEventListener('click', e => {
      if (e.target === ov) { this.close(); return; }
      const b = e.target.closest('[data-ci]');
      if (b) this.pick(+b.dataset.ci);
    });
    inp.addEventListener('input', () => this.render(inp.value));
    inp.addEventListener('keydown', e => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.close(); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); this.move(1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); this.move(-1); }
      else if (e.key === 'Enter' && this.items.length) { e.preventDefault(); this.pick(this.idx); }
    });
    loadPdfText();
    this.render('');
    setTimeout(() => inp.focus(), 10);
  },
  close() {
    if (!this.el) return;
    this.el.remove();
    this.el = null;
    this.items = [];
  },
  move(d) {
    if (!this.items.length || !this.el) return;
    this.idx = (this.idx + d + this.items.length) % this.items.length;
    $$('.cmd-item', this.el).forEach((el, i) => {
      const on = i === this.idx;
      el.classList.toggle('on', on);
      el.setAttribute('aria-selected', String(on));
      if (on) el.scrollIntoView({ block: 'nearest' });
    });
  },
  pick(i) {
    const it = this.items[i];
    this.close();
    if (!it) return;
    if (it.fn) it.fn();
    else if (it.href) go(it.href);
  },
  search(raw) {
    const q = foldAccents(raw.trim());
    const out = [];
    const navTools = [
      ['notebooks', 'Notebook', 'I tuoi notebook', '#/notebooks'],
      ['cards', 'Flashcard', 'Ripassa le flashcard', '#/cards'],
      ['review', 'Ripasso', 'Sezioni in scadenza oggi', '#/review'],
      ['pdfs', 'PDF', 'Libreria PDF', '#/pdfs'],
      ['import', 'Importa', 'Testo, PDF, XMind, Word, foto', '#/import'],
      ...MORE_ITEMS.map(([k, l, s]) => [k, l, s, `#/${k}`])
    ];
    if (!q) {
      const r = Resume.target();
      if (r) out.push({ kind: 'Riprendi', title: r.sec.title, sub: nbById(r.sec.notebookId)?.name || '', fn: () => Resume.go() });
      RecentSecs.entries({ limit: 7 }).forEach(it => {
        const s = it.sec;
        const when = it.editedAt && it.editedAt >= it.openedAt ? `mod. ${fmtRelTime(it.editedAt)}` : `aperta ${fmtRelTime(it.lastAt)}`;
        out.push({
          kind: it.dupCount > 1 ? `Recente (${it.dupCount} copie)` : 'Recente',
          title: s.title,
          sub: [nbById(s.notebookId)?.name, groupPathText(s), when].filter(Boolean).join(' · '),
          href: `#/sec/${s.id}/${it.mode || openMode(s)}`
        });
      });
      ['quiz', 'pad', 'split', 'examq', 'clinic', 'lab', 'viva'].forEach(k => {
        const t = navTools.find(x => x[0] === k);
        if (t) out.push({ kind: 'Strumento', title: t[1], sub: t[2], href: t[3] });
      });
      return out;
    }
    // Ricerca diretta in tutte le fonti (sezioni + testo completo dei PDF)
    if (raw.trim().length >= 2) {
      const rq = raw.trim();
      out.push({
        kind: 'Fonti',
        title: `Cerca “${rq}” in tutte le fonti (sezioni + PDF)`,
        sub: 'Apre la ricerca completa su appunti e pagine PDF',
        fn: () => { sessionStorage.setItem('nb-search', rq); go('#/search'); }
      });
    }
    // Strumenti e pagine
    for (const [k, l, s, href] of navTools) {
      if (matchTokens(`${l} ${s} ${k}`, raw)) out.push({ kind: 'Strumento', title: l, sub: s, href });
      if (out.length >= 8) break;
    }
    // Notebook
    for (const n of state.notebooks) {
      if (foldAccents(n.name).includes(q)) out.push({ kind: 'Notebook', title: n.name, sub: `${secsOf(n.id).length} sezioni`, href: `#/nb/${n.id}` });
      if (out.length >= 14) break;
    }
    // Sezioni
    let sc = 0;
    for (const s of liveSecs()) {
      const where = [nbById(s.notebookId)?.name, groupPathText(s)].filter(Boolean).join(' › ');
      if (foldAccents(`${s.title} ${where}`).includes(q)) {
        out.push({ kind: 'Sezione', title: s.title, sub: where, href: `#/sec/${s.id}/${openMode(s)}` });
        if (++sc >= 12) break;
      }
    }
    // PDF (nome + testo delle pagine già indicizzate)
    let pc = 0;
    const firstTok = q.split(/\s+/)[0] || raw.trim();
    for (const p of state.pdfs) {
      if (matchTokens(p.name, raw)) {
        out.push({ kind: 'PDF', title: p.name, sub: p.pages ? `${p.pages} pagine` : 'PDF', href: `#/pdf/${p.id}` });
        if (++pc >= 8) break;
      } else if (raw.trim().length >= 3 && pdfText.has(p.id)) {
        const pages = pdfText.get(p.id) || [];
        for (let pi = 0; pi < pages.length; pi++) {
          if (pages[pi] && matchTokens(pages[pi], raw)) {
            const pId = p.id, pNum = pi + 1;
            out.push({
              kind: 'PDF p.' + pNum,
              title: p.name,
              sub: String(pages[pi]).replace(/\s+/g, ' ').slice(0, 90),
              fn: () => { pdfPendingHit = { id: pId, n: pNum, q: firstTok }; go(`#/pdf/${pId}/${pNum}`); }
            });
            pc++;
            break;
          }
        }
        if (pc >= 8) break;
      }
    }
    // Note cliniche
    let cc = 0;
    for (const n of clinicalNotes()) {
      if (foldAccents(`${n.title} ${(n.symptoms || []).join(' ')}`).includes(q)) {
        out.push({ kind: 'Clinica', title: n.title, sub: (n.symptoms || []).slice(0, 4).join(', '), fn: () => showClinicNote(n.id) });
        if (++cc >= 6) break;
      }
    }
    // Laboratorio
    let lc = 0;
    for (const x of labExams()) {
      if (foldAccents(`${x.name} ${x.abbr || ''}`).includes(q)) {
        out.push({ kind: 'Lab', title: x.abbr ? `${x.name} (${x.abbr})` : x.name, sub: labCatName(x.cat), href: `#/lab/${x.id}` });
        if (++lc >= 6) break;
      }
    }
    return out.slice(0, 24);
  },
  render(q) {
    if (!this.el) return;
    this.items = this.search(q);
    this.idx = 0;
    const list = $('.cmd-list', this.el);
    if (!this.items.length) {
      list.innerHTML = '<li class="cmd-empty">Nessun risultato.</li>';
      return;
    }
    list.innerHTML = this.items.map((it, i) => `
      <li><button type="button" class="cmd-item${i === 0 ? ' on' : ''}" role="option" aria-selected="${i === 0}" data-ci="${i}">
        <span class="cmd-tag">${esc(it.kind)}</span>
        <span class="cmd-main"><span class="cmd-t">${esc(it.title)}</span>${it.sub ? `<span class="cmd-s">${esc(it.sub)}</span>` : ''}</span>
      </button></li>`).join('');
  },
  init() {
    const brand = $('.nav .brand');
    if (brand && !$('#cmdOpenBtn')) {
      brand.insertAdjacentHTML('afterend', '<button type="button" class="nav-cmd" id="cmdOpenBtn" title="Salto rapido (Ctrl+K)"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><span>Vai a…</span><kbd>Ctrl+K</kbd></button>');
      $('#cmdOpenBtn').addEventListener('click', () => this.open());
    }
    document.addEventListener('keydown', e => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key === 'k' || e.key === 'K')) {
        e.preventDefault();
        if (this.el) this.close(); else this.open();
      }
    });
  }
};

const NavPins = {
  KEY: 'nb-nav-pins',
  rec() { return state.links.find(l => l.id === '_navpins' || l.kind === 'navpins') || null; },
  loadLocal() {
    try { const a = JSON.parse(localStorage.getItem(this.KEY) || '[]'); return Array.isArray(a) ? a.filter(x => typeof x === 'string') : []; }
    catch { return []; }
  },
  load() {
    const r = this.rec();
    if (r && Array.isArray(r.pins)) return r.pins.filter(x => typeof x === 'string');
    return this.loadLocal();
  },
  saveLocal(list) { try { localStorage.setItem(this.KEY, JSON.stringify(list)); } catch { /* niente */ } },
  async save(list) {
    const clean = [...new Set(list.filter(x => typeof x === 'string'))];
    this.saveLocal(clean);
    const rec = this.rec() || { id: '_navpins', kind: 'navpins', notebookId: '_navpins', created: Date.now() };
    rec.pins = clean;
    await saveLink(rec);
  },
  syncFromState() {
    const r = this.rec();
    if (r && Array.isArray(r.pins)) this.saveLocal(r.pins);
    this.render();
  },
  toggle(key) {
    const cur = [...this.load()];
    const i = cur.indexOf(key);
    if (i >= 0) { cur.splice(i, 1); toast('Rimosso dai preferiti'); }
    else { cur.push(key); toast('Aggiunto ai preferiti in cima alla barra'); }
    this.save(cur);
    this.render();
  },
  render() {
    const nav = $('.nav');
    if (!nav) return;
    const pins = this.load();
    let box = $('#navPinsBox', nav);
    if (!box) {
      const anchor = $('.nav-cat', nav);
      if (!anchor) return;
      box = document.createElement('div');
      box.id = 'navPinsBox';
      box.className = 'nav-pins';
      anchor.before(box);
    }
    // aggiorna lo stato delle stelline sulle voci originali
    $$('.nav a.nav-extra[data-nav]', nav).forEach(a => {
      const k = a.dataset.nav;
      const b = $('.nav-pin-btn', a);
      const on = pins.includes(k);
      if (b) { b.textContent = on ? '★' : '☆'; b.classList.toggle('on', on); b.title = on ? 'Togli dai preferiti' : 'Fissa in cima tra i preferiti'; }
    });
    if (!pins.length) { box.hidden = true; box.innerHTML = ''; return; }
    box.hidden = false;
    box.innerHTML = '<span class="nav-cat" aria-hidden="true">Preferiti</span>';
    pins.forEach(k => {
      const orig = $(`.nav > a.nav-extra[data-nav="${k}"]`);
      if (!orig) return;
      const clone = orig.cloneNode(true);
      clone.classList.remove('nav-off');
      clone.classList.add('nav-pinned');
      // evita id duplicati (es. #shBadge, #incBadge)
      $$('[id]', clone).forEach(x => x.removeAttribute('id'));
      const pb = $('.nav-pin-btn', clone);
      if (pb) { pb.textContent = '★'; pb.classList.add('on'); pb.title = 'Togli dai preferiti'; }
      box.append(clone);
    });
  },
  init() {
    const nav = $('.nav');
    if (!nav) return;
    // migrazione automatica v4.28: se hai già preferiti in locale e non ancora su Drive, li prepara alla sincronizzazione
    const r = this.rec();
    if (r && Array.isArray(r.pins)) this.saveLocal(r.pins);
    else {
      const local = this.loadLocal();
      if (local.length) this.save(local);
    }
    $$('.nav > a.nav-extra[data-nav]', nav).forEach(a => {
      if ($('.nav-pin-btn', a)) return;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'nav-pin-btn';
      b.dataset.pinKey = a.dataset.nav;
      b.setAttribute('aria-label', 'Fissa nei preferiti');
      b.textContent = '☆';
      a.append(b);
    });
    nav.addEventListener('click', e => {
      const b = e.target.closest('.nav-pin-btn');
      if (!b) return;
      e.preventDefault();
      e.stopPropagation();
      this.toggle(b.dataset.pinKey);
    });
    this.render();
  }
};

/* ---------- v4.14: Voci attivabili/disattivabili e Tema rapido nella barra laterale ---------- */
const NavVis = {
  GROUPS: [
    ['Strumenti', [['recenti', 'Recenti'], ['search', 'Cerca fonti'], ['quiz', 'Allenamento'], ['studyhub', 'StudyHub'], ['pad', 'Blocco note'], ['split', 'Affianca'], ['doppioni', 'Trova doppioni'], ['suoni', 'Suoni'], ['pausa', 'Pausa'], ['calendar', 'Calendario']]],
    ['Clinica', [['clinic', 'Note cliniche'], ['examq', 'Domande d’esame'], ['cases', 'Casi clinici'], ['lab', 'Laboratorio'], ['semei', 'Semeiotica'], ['papers', 'Articoli'], ['raccolta', 'Raccolta'], ['viva', 'Interrogazione'], ['scores', 'Score clinici'], ['micro', 'Microbiologia'], ['pharma', 'Farmacologia'], ['anat', 'Atlante di anatomia'], ['atlas', 'Atlante diagnostico'], ['diary', 'Diario di tirocinio']]],
    ['Altro', [['glossary', 'Glossario'], ['incomplete', 'Da completare'], ['links', 'Link utili'], ['guide', 'Guida']]]
  ],
  ESSENTIAL: new Set(['recenti', 'search', 'quiz', 'studyhub', 'pad', 'split', 'calendar', 'examq', 'viva', 'incomplete']),
  hiddenSet() { return new Set(Array.isArray(S().navHidden) ? S().navHidden : []); },
  setHidden(key, hide) {
    const set = this.hiddenSet();
    if (hide) set.add(key); else set.delete(key);
    S().navHidden = [...set];
    Settings.save();
    this.apply();
  },
  preset(mode) {
    if (mode === 'all') S().navHidden = [];
    else {
      const all = this.GROUPS.flatMap(([, items]) => items.map(([k]) => k));
      S().navHidden = all.filter(k => !this.ESSENTIAL.has(k));
    }
    Settings.save();
    this.apply();
  },
  settingsHtml() {
    const h = this.hiddenSet();
    return this.GROUPS.map(([title, items]) => `
      <div class="nv-grp">
        <h3 class="sub3">${title}</h3>
        <div class="nv-grid">${items.map(([k, l]) => `<label class="check"><input type="checkbox" data-nv-key="${k}" ${h.has(k) ? '' : 'checked'}><span>${l}</span></label>`).join('')}</div>
      </div>`).join('');
  },
  apply() {
    const nav = $('.nav');
    if (!nav) return;
    const h = this.hiddenSet();
    $$('.nav > a.nav-extra[data-nav]', nav).forEach(a => {
      if (a.dataset.nav === 'settings') return;
      a.classList.toggle('nav-off', h.has(a.dataset.nav));
    });
    // nasconde i titoli di categoria rimasti senza voci visibili
    $$('.nav > .nav-cat', nav).forEach(cat => {
      let el = cat.nextElementSibling;
      let any = false;
      while (el && !el.classList.contains('nav-cat') && !el.classList.contains('nav-foot')) {
        if (el.matches('a.nav-extra') && !el.classList.contains('nav-off')) any = true;
        el = el.nextElementSibling;
      }
      cat.classList.toggle('nav-off', !any);
    });
  },
  init() { this.apply(); }
};

/* ---------- v4.15: Schede delle sezioni riordinabili e a scomparsa ---------- */
const TabCfg = {
  ESSENTIAL: new Set(['cloze', 'read', 'dquiz', 'cards', 'edit']),
  moreSet() { return new Set(Array.isArray(S().tabMore) ? S().tabMore : []); },
  ordered(list = MODES) {
    const ord = Array.isArray(S().tabOrder) ? S().tabOrder : [];
    const map = new Map(list.map(x => [x[0], x]));
    const out = [];
    if (map.has('case')) { out.push(map.get('case')); map.delete('case'); }
    ord.forEach(k => { if (map.has(k)) { out.push(map.get(k)); map.delete(k); } });
    map.forEach(v => out.push(v));
    return out;
  },
  setMore(key, inMore) {
    const set = this.moreSet();
    if (inMore) set.add(key); else set.delete(key);
    S().tabMore = [...set];
    Settings.save();
  },
  move(key, dir) {
    const list = this.ordered(MODES).map(x => x[0]);
    const i = list.indexOf(key);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    S().tabOrder = list;
    Settings.save();
  },
  preset(mode) {
    if (mode === 'all') S().tabMore = [];
    else if (mode === 'min') S().tabMore = MODES.map(x => x[0]).filter(k => !this.ESSENTIAL.has(k));
    else if (mode === 'reset') { S().tabOrder = []; S().tabMore = []; }
    Settings.save();
  },
  settingsHtml() {
    const list = this.ordered(MODES);
    const more = this.moreSet();
    return list.map(([k, l], i) => `
      <li class="tabcfg-row">
        <label class="check"><input type="checkbox" data-tc-vis="${k}" ${more.has(k) ? '' : 'checked'}><span>${esc(l)}</span></label>
        <span class="tabcfg-st">${more.has(k) ? 'in Altro ▾' : 'visibile'}</span>
        <span class="tabcfg-mv">
          <button type="button" class="btn sm ghost" data-tc-mv="-1" data-tc-key="${k}" ${i === 0 ? 'disabled' : ''} aria-label="Sposta su ${esc(l)}">↑</button>
          <button type="button" class="btn sm ghost" data-tc-mv="1" data-tc-key="${k}" ${i === list.length - 1 ? 'disabled' : ''} aria-label="Sposta giù ${esc(l)}">↓</button>
        </span>
      </li>`).join('');
  }
};

const NavTheme = {
  THEMES: [['dark', '🌙', 'Scuro'], ['sepia', '📜', 'Carta'], ['light', '☀️', 'Chiaro']],
  cycleTheme() {
    const order = ['dark', 'sepia', 'light'];
    const cur = S().theme === 'auto' ? (document.documentElement.dataset.theme || 'dark') : (S().theme || 'dark');
    S().theme = order[(order.indexOf(cur) + 1) % order.length];
    Settings.save();
    applyTheme();
    this.paint();
    const sel = $('#stTheme'); if (sel) sel.value = S().theme;
  },
  toggleBlue() {
    S().blueOn = !document.documentElement.classList.contains('bluelight');
    S().blueAuto = false;
    Settings.save();
    applyBlueLight();
    this.paint();
    const cb = $('#stBlue'); if (cb) cb.checked = S().blueOn;
  },
  paint() {
    const cur = S().theme === 'auto' ? (document.documentElement.dataset.theme || 'dark') : (S().theme || 'dark');
    const info = this.THEMES.find(x => x[0] === cur) || this.THEMES[0];
    const on = document.documentElement.classList.contains('bluelight');
    $$('[data-qtheme]').forEach(tb => {
      tb.innerHTML = `<span aria-hidden="true">${info[1]}</span><span>${info[2]}</span>`;
      tb.title = `Tema attuale: ${info[2]} (clicca per cambiare tra Scuro, Carta e Chiaro)`;
    });
    $$('[data-qblue]').forEach(bb => {
      bb.classList.toggle('on', on);
      bb.setAttribute('aria-pressed', String(on));
      bb.title = on ? 'Filtro luce blu attivo (clicca per spegnere)' : 'Attiva filtro luce blu (notte)';
    });
  },
  init() {
    const nav = $('.nav');
    if (nav && !$('#navFoot')) {
      nav.insertAdjacentHTML('beforeend', `
        <div class="nav-foot" id="navFoot">
          <button type="button" class="nav-qbtn" data-qtheme></button>
          <button type="button" class="nav-qbtn" data-qblue aria-pressed="false"><span aria-hidden="true">🕯️</span><span>Notte</span></button>
          <button type="button" class="nav-qbtn nav-qess" data-qess aria-pressed="false" title="Modalità essenziale: lascia nel menu e nelle sezioni solo gli strumenti principali"><span aria-hidden="true">⚡</span><span>Essenziale</span></button>
        </div>`);
    }
    const view = $('#view');
    if (view && !$('#mobTheme')) {
      view.insertAdjacentHTML('beforebegin', `
        <div class="mob-theme" id="mobTheme" aria-label="Tema, luce blu e modalità essenziale">
          <button type="button" class="nav-qbtn" data-qtheme></button>
          <button type="button" class="nav-qbtn" data-qblue aria-pressed="false"><span aria-hidden="true">🕯️</span><span>Notte</span></button>
          <button type="button" class="nav-qbtn" data-qess aria-pressed="false" title="Modalità essenziale"><span aria-hidden="true">⚡</span><span>Essenziale</span></button>
        </div>`);
    }
    document.addEventListener('click', e => {
      if (e.target.closest('[data-qtheme]')) this.cycleTheme();
      else if (e.target.closest('[data-qblue]')) this.toggleBlue();
      else if (e.target.closest('[data-qess]')) EssentialMode.toggle();
    });
    this.paint();
  }
};

/* ---------- v5.26: Modalità essenziale / esame (interruttore 1-tocco) ---------- */
const EssentialMode = {
  isOn() { return !!S().essentialMode; },
  apply() {
    const on = this.isOn();
    document.body.classList.toggle('essential-mode', on);
    $$('[data-qess]').forEach(b => {
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
      b.title = on ? 'Modalità essenziale attiva (clicca per ripristinare tutte le voci)' : 'Modalità essenziale: mostra solo gli strumenti principali (il resto resta su Altro e Ctrl+K)';
    });
    const cb = $('#essQuick');
    if (cb) cb.checked = on;
  },
  set(on) {
    const next = !!on;
    const st = S();
    if (next === !!st.essentialMode) { this.apply(); return; }
    if (next) {
      st.essBackup = {
        navHidden: Array.isArray(st.navHidden) ? [...st.navHidden] : [],
        tabMore: Array.isArray(st.tabMore) ? [...st.tabMore] : []
      };
      st.essentialMode = true;
      NavVis.preset('min');
      TabCfg.preset('min');
    } else {
      st.essentialMode = false;
      if (st.essBackup) {
        st.navHidden = Array.isArray(st.essBackup.navHidden) ? [...st.essBackup.navHidden] : [];
        st.tabMore = Array.isArray(st.essBackup.tabMore) ? [...st.essBackup.tabMore] : [];
        delete st.essBackup;
      } else {
        st.navHidden = [];
        st.tabMore = [];
      }
      Settings.save();
      NavVis.apply();
    }
    this.apply();
    if (/^#\/sec\//.test(location.hash)) { const y = pageScrollY(); route(); pageScrollTo(y); }
    toast(next ? '⚡ Modalità essenziale attiva (il resto è su Altro e Ctrl+K)' : 'Menu e schede completi ripristinati');
  },
  toggle() { this.set(!this.isOn()); },
  init() { this.apply(); }
};

/* ---------- Barra laterale a scomparsa (computer) ---------- */
const NavHide = {
  KEY: 'nb-nav-hidden',
  on() { try { return localStorage.getItem(this.KEY) === '1'; } catch { return false; } },
  set(v) {
    try { localStorage.setItem(this.KEY, v ? '1' : '0'); } catch { /* solo una preferenza */ }
    document.body.classList.toggle('nav-hidden', v);
    const b = $('#navShow');
    if (b) b.hidden = !v;
    $('#navHide')?.setAttribute('aria-expanded', String(!v));
  },
  init() {
    const brand = $('.nav .brand');
    if (brand && !$('#navHide')) brand.insertAdjacentHTML('beforeend', '<button type="button" class="nav-hide" id="navHide" aria-label="Nascondi la barra laterale" title="Nascondi la barra (Ctrl+B)" aria-expanded="true"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M9 4v16"/><path d="m15.5 9.5-2.5 2.5 2.5 2.5"/></svg></button>');
    if (!$('#navShow')) document.body.insertAdjacentHTML('beforeend', '<button type="button" class="nav-show" id="navShow" aria-label="Mostra la barra laterale" title="Mostra la barra (Ctrl+B)" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button>');
    $('#navHide').addEventListener('click', () => this.set(true));
    $('#navShow').addEventListener('click', () => this.set(false));
    document.addEventListener('keydown', e => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key === 'b' || e.key === 'B') && !isTyping() && !document.activeElement?.isContentEditable) {
        e.preventDefault();
        this.set(!document.body.classList.contains('nav-hidden'));
      }
    });
    this.set(this.on());
  }
};

/* ---------- v3.67: schermo intero ----------
   Come i video: su Android nasconde la barra in basso (navigazione e barra delle app)
   e quella in alto. Scorrendo dal bordo le barre riappaiono per un attimo; si esce con
   il pulsante o con il gesto Indietro. Se lo lasci attivo, alla prossima apertura
   torna al primo tocco (il browser lo permette solo dopo un tocco). */
const FullScreen = {
  KEY: 'nb-fullscreen',
  ICON_ON: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
  ICON_OFF: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></svg>',
  supported() { const d = document.documentElement; return !!(d.requestFullscreen || d.webkitRequestFullscreen); },
  isOn() { return !!(document.fullscreenElement || document.webkitFullscreenElement); },
  wanted() { try { return localStorage.getItem(this.KEY) === '1'; } catch { return false; } },
  want(v) { try { localStorage.setItem(this.KEY, v ? '1' : '0'); } catch { /* solo una preferenza */ } },
  async enter() {
    const d = document.documentElement;
    try {
      if (d.requestFullscreen) await d.requestFullscreen({ navigationUI: 'hide' });
      else d.webkitRequestFullscreen();
      return true;
    } catch { toast('Il browser non ha permesso lo schermo intero: tocca di nuovo il pulsante', 'err'); return false; }
  },
  async exit() { try { if (document.exitFullscreen) await document.exitFullscreen(); else document.webkitExitFullscreen(); } catch { /* già fuori */ } },
  async toggle() {
    if (!this.supported()) { toast('Questo browser non ha lo schermo intero'); return; }
    if (this.isOn()) { this.want(false); await this.exit(); }
    else if (await this.enter()) { this.want(true); if (!this.told) { this.told = true; toast('Schermo intero: scorri dal bordo in basso o in alto per vedere le barre per un attimo; per uscire usa questo pulsante o il gesto Indietro'); } }
    this.paint();
  },
  paint() {
    const on = this.isOn();
    $$('[data-fs-btn]').forEach(b => {
      b.innerHTML = on ? this.ICON_OFF : this.ICON_ON;
      b.setAttribute('aria-pressed', String(on));
      b.setAttribute('aria-label', on ? 'Esci dallo schermo intero' : 'Schermo intero');
      b.title = on ? 'Esci dallo schermo intero' : 'Schermo intero: nasconde le barre del tablet';
    });
    $$('a[href="#/fs"] span').forEach(s => { s.textContent = on ? 'Esci dallo schermo intero' : 'Schermo intero'; });
    document.body.classList.toggle('fs-on', on);
  },
  init() {
    if (!this.supported()) { $$('a[href="#/fs"]').forEach(a => { a.hidden = true; }); return; }
    const brand = $('.nav .brand');
    if (brand && !$('#fsBtn')) brand.insertAdjacentHTML('beforeend', '<button type="button" class="nav-hide nav-fs" id="fsBtn" data-fs-btn></button>');
    $('#fsBtn')?.addEventListener('click', () => this.toggle());
    document.addEventListener('fullscreenchange', () => this.paint());
    document.addEventListener('webkitfullscreenchange', () => this.paint());
    // lasciato attivo: torna al primo tocco
    if (this.wanted() && !this.isOn()) {
      const again = () => { if (this.wanted() && !this.isOn()) this.enter().then(() => this.paint()); };
      document.addEventListener('pointerup', again, { once: true, capture: true });
    }
    this.paint();
  }
};

/* ---------- “Riprendi”: l’ultima sezione studiata, sincronizzata tra dispositivi ---------- */
const Resume = {
  KEY: 'nb-last-study',
  pendingY: null,
  syncT: 0,
  dirty: false,
  rec() { return state.links.find(l => l.id === '_resume' || l.kind === 'resume') || null; },
  fromRec(r) {
    if (!r || !r.secId) return null;
    return { id: r.secId, mode: r.mode || '', y: Math.round(r.y || 0), ry: typeof r.ry === 'number' ? r.ry : null, dev: r.dev || '', t: r.t || r.updated || 0 };
  },
  getLocal() { try { return JSON.parse(localStorage.getItem(this.KEY) || 'null'); } catch { return null; } },
  saveLocal(obj) { try { localStorage.setItem(this.KEY, JSON.stringify(obj)); } catch { /* niente */ } },
  get() {
    const l = this.getLocal();
    const s = this.fromRec(this.rec());
    const lOk = l && l.id && secById(l.id);
    const sOk = s && s.id && secById(s.id);
    if (lOk && sOk) return (s.t || 0) > (l.t || 0) ? s : l;
    return sOk ? s : (lOk ? l : (s || l));
  },
  scheduleSync(delay = 2500) {
    this.dirty = true;
    clearTimeout(this.syncT);
    this.syncT = setTimeout(() => this.flushSync(false), delay);
  },
  async flushSync(force = false) {
    clearTimeout(this.syncT);
    this.syncT = 0;
    if (!force && !this.dirty) return;
    const l = this.getLocal();
    if (!l || !l.id || !secById(l.id)) { this.dirty = false; return; }
    const existing = this.rec();
    const cur = this.fromRec(existing);
    if (cur && cur.id === l.id && cur.mode === (l.mode || '') && Math.abs((cur.y || 0) - (l.y || 0)) < 120 && (cur.t || 0) >= (l.t || 0)) {
      this.dirty = false;
      return;
    }
    this.dirty = false;
    const rec = existing || { id: '_resume', kind: 'resume', notebookId: '_resume', created: Date.now() };
    rec.secId = l.id;
    rec.mode = l.mode || '';
    rec.y = Math.round(l.y || 0);
    rec.ry = typeof l.ry === 'number' ? l.ry : 0;
    rec.dev = l.dev || DEVICE_ID;
    rec.t = l.t || Date.now();
    await saveLink(rec);
  },
  syncFromState() {
    const s = this.fromRec(this.rec());
    const l = this.getLocal();
    if (s && (!l || (s.t || 0) > (l.t || 0))) this.saveLocal(s);
    this.refresh();
  },
  save(hash, y) {
    const m = String(hash || '').match(/^#\/sec\/([^/]+)(?:\/([^/]+))?/);
    if (!m) return;
    const sec = secById(m[1]);
    if (!sec || m[2] === 'edit') return;
    const yy = Math.max(0, Math.round(y || 0));
    const maxY = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    const ry = maxY > 40 ? +(Math.min(1, yy / maxY)).toFixed(3) : 0;
    const obj = { id: m[1], mode: m[2] || '', y: yy, ry, dev: DEVICE_ID, t: Date.now() };
    this.saveLocal(obj);
    const synced = this.fromRec(this.rec());
    const secChanged = !synced || synced.id !== obj.id || synced.mode !== obj.mode;
    const scrollMoved = !synced || Math.abs((synced.y || 0) - yy) >= 180 || (typeof synced.ry === 'number' && Math.abs(synced.ry - ry) >= 0.08);
    if (secChanged) this.scheduleSync(2500);
    else if (scrollMoved) this.scheduleSync(4500);
  },
  target() {
    const r = this.get();
    const sec = r && secById(r.id);
    return sec ? { ...r, sec } : null;
  },
  go() {
    const r = this.target();
    if (!r) { toast('Non hai ancora studiato nessuna sezione'); return; }
    const sameDev = !r.dev || r.dev === DEVICE_ID;
    this.pendingY = sameDev ? { y: r.y || 0, ry: null } : { y: r.y || 0, ry: typeof r.ry === 'number' ? r.ry : null };
    const h = `#/sec/${r.id}${r.mode ? `/${r.mode}` : ''}`;
    if (location.hash === h) route(); else go(h);
  },
  // da chiamare dopo che la sezione è stata disegnata
  restore() {
    if (this.pendingY === null) return;
    const p = typeof this.pendingY === 'object' ? this.pendingY : { y: +this.pendingY || 0, ry: null };
    this.pendingY = null;
    let tries = 0;
    const step = () => {
      const scEl = pageScrollEl();
      const maxY = scEl ? Math.max(0, scEl.scrollHeight - scEl.clientHeight) : Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      const y = p.ry !== null && maxY > 40 ? Math.round(p.ry * maxY) : p.y;
      pageScrollTo(y);
      if (Math.abs(pageScrollY() - y) > 4 && ++tries < 15) setTimeout(step, 80);
    };
    requestAnimationFrame(step);
  },
  label() {
    const r = this.target();
    return r ? r.sec.title : '';
  },
  refresh() {
    const a = $('#navResume');
    if (!a) return;
    const r = this.target();
    a.hidden = !r;
    if (r) { $('span', a).textContent = 'Riprendi'; a.title = `Torna a “${r.sec.title}”`; $('.nav-resume-t', a).textContent = r.sec.title; }
  },
  init() {
    // migrazione / allineamento v4.28 tra locale e Drive
    const l = this.getLocal();
    const s = this.fromRec(this.rec());
    if (s && (!l || (s.t || 0) > (l.t || 0))) this.saveLocal(s);
    else if (l && l.id && secById(l.id) && (!s || (l.t || 0) > (s.t || 0))) this.scheduleSync(1200);

    const firstLink = $('.nav a[data-nav="notebooks"]');
    if (firstLink && !$('#navResume')) {
      firstLink.insertAdjacentHTML('beforebegin', `<a href="#/resume" id="navResume" class="nav-extra nav-resume" hidden>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/><path d="M12 8v4l3 2"/></svg>
        <span>Riprendi</span><small class="nav-resume-t"></small></a>`);
    }
    document.addEventListener('click', e => {
      const a = e.target.closest('a[href="#/resume"]');
      if (!a || e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      this.go();
    });
    // la posizione si salva anche quando l’app va in secondo piano o si chiude
    const flush = () => { if (/^#\/sec\//.test(location.hash)) this.save(location.hash, pageScrollY()); };
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
    window.addEventListener('pagehide', () => { flush(); this.flushSync(true); });
    let t = 0;
    onPageScroll(() => { clearTimeout(t); t = setTimeout(flush, 600); });
    this.refresh();
  }
};

/* ---------- Blocco note a mano ----------
   Un pannello accanto a qualunque pagina (a destra sul computer, in basso sul
   telefono), largo o alto quanto vuoi. Un blocco per ogni sezione (uno per le
   altre pagine), con più pagine; resta su questo dispositivo. */
const PadDB = {
  db: null,
  open() {
    if (this.db) return Promise.resolve(this.db);
    return new Promise((res, rej) => {
      const r = indexedDB.open('nb-pad', 1);
      r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains('pads')) r.result.createObjectStore('pads'); };
      r.onsuccess = () => { this.db = r.result; res(this.db); };
      r.onerror = () => rej(r.error);
    });
  },
  async get(k) { const db = await this.open(); return new Promise(res => { const q = db.transaction('pads').objectStore('pads').get(k); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); }); },
  async put(k, v) { const db = await this.open(); return new Promise(res => { const tx = db.transaction('pads', 'readwrite'); tx.objectStore('pads').put(v, k); tx.oncomplete = () => res(true); tx.onerror = () => res(false); }); },
  async del(k) { const db = await this.open(); return new Promise(res => { const tx = db.transaction('pads', 'readwrite'); tx.objectStore('pads').delete(k); tx.oncomplete = () => res(true); tx.onerror = () => res(false); }); },
  async all() {
    const db = await this.open();
    return new Promise(res => {
      const out = {};
      const req = db.transaction('pads').objectStore('pads').openCursor();
      req.onsuccess = e => { const c = e.target.result; if (c) { out[c.key] = c.value; c.continue(); } else res(out); };
      req.onerror = () => res(out);
    });
  }
};
const PAD_COLORS = [['ink', 'Inchiostro'], ['#2563eb', 'Blu'], ['#dc2626', 'Rosso'], ['#16a34a', 'Verde'], ['#f59e0b', 'Arancio'], ['#9333ea', 'Viola']];
const PAD_HL = HL_COLORS.map(c => [c.hex, c.name, c.pastel]);
const PAD_ZOOMS = [0.25, 0.35, 0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3, 4];
// v4.01: i fogli del blocco note hanno le proporzioni di un A4 e si allungano di un A4 alla volta
const PAD_A4 = Math.SQRT2;
// larghezza di riferimento per lo spessore della penna: lo spessore scelto è quello che si vede
// quando il foglio è largo così, e resta quello a schermo anche se il foglio è più stretto o più largo
const PAD_REF = 620;
const padA4Up = h => Math.max(1, Math.ceil(h / PAD_A4 - 1e-6)) * PAD_A4;
// Calcola l’estensione reale di una pagina A4 (pagine necessarie + eventuale sforamento orizzontale)
function padA4Metrics(pg, { trim = false } = {}) {
  let maxX = 1, maxY = 0;
  for (const s of (pg?.strokes || [])) {
    const w = s.w || 0;
    for (const q of (s.p || [])) {
      if (q[0] + w > maxX) maxX = q[0] + w;
      if (q[1] + w > maxY) maxY = q[1] + w;
    }
  }
  const minPages = Math.max(1, Math.ceil((maxY + 0.14) / PAD_A4 - 1e-6));
  const curPages = Math.max(1, Math.round(padA4Up(pg?.h || PAD_A4) / PAD_A4));
  // Evita pagine A4 vuote fantasma (es. generate a zoom ridotto), tenendo al massimo 1 pagina extra se voluta
  const pages = trim ? minPages : Math.max(minPages, Math.min(curPages, minPages + 1));
  const widthUnits = maxX > 1.01 ? Math.min(2.6, +(maxX + 0.04).toFixed(3)) : 1;
  return { pages, h: pages * PAD_A4, widthUnits, overflowX: maxX > 1.01, maxY };
}
const PAD_SIZE_MIN = 0.001, PAD_SIZE_MAX = 0.02;
// v4.12: floor più basso per tratti molto fini (es. spessore 1-2)
function padLineWidth(w, W, p) {
  const pr = typeof p === 'number' && p >= 0 ? Math.min(1, p) : 0.5;
  return Math.max(0.4, w * W * (0.55 + Math.pow(pr, 0.75) * 0.75));
}
// v4.07 + v4.33: tratti a penna con curve quadratiche sui punti medi, raggruppati per spessore per ridurre le chiamate GPU
function padDrawPenStroke(c, s, W, col, from = 1, finish = true) {
  const pts = s.p;
  const n = pts.length;
  if (!n) return;
  c.strokeStyle = c.fillStyle = col;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  if (n === 1) {
    c.beginPath(); c.arc(pts[0][0] * W, pts[0][1] * W, padLineWidth(s.w, W, pts[0][2]) / 2, 0, Math.PI * 2); c.fill();
    return;
  }
  const start = Math.max(1, from);
  let open = false, curLw = -1;
  const seg = (x, y, lw) => {
    if (!open || Math.abs(lw - curLw) >= 0.15) {
      if (open) c.stroke();
      c.beginPath();
      c.lineWidth = curLw = lw;
      c.moveTo(x, y);
      open = true;
    }
  };
  for (let i = start; i < n; i++) {
    const a = pts[i - 1], b = pts[i];
    const mx = ((a[0] + b[0]) * 0.5) * W, my = ((a[1] + b[1]) * 0.5) * W;
    if (i === 1) {
      seg(a[0] * W, a[1] * W, padLineWidth(s.w, W, (a[2] + b[2]) * 0.5));
      c.lineTo(mx, my);
    } else {
      const p0 = pts[i - 2];
      seg(((p0[0] + a[0]) * 0.5) * W, ((p0[1] + a[1]) * 0.5) * W, padLineWidth(s.w, W, a[2]));
      c.quadraticCurveTo(a[0] * W, a[1] * W, mx, my);
    }
  }
  if (finish) {
    const a = pts[n - 2], b = pts[n - 1];
    seg(((a[0] + b[0]) * 0.5) * W, ((a[1] + b[1]) * 0.5) * W, padLineWidth(s.w, W, b[2]));
    c.lineTo(b[0] * W, b[1] * W);
  }
  if (open) c.stroke();
}
// v4.07: esporta solo i tratti selezionati dal lazo, ritagliati su fondo bianco
function padExportSelection(sel) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, maxW = 0.01;
  sel.forEach(s => {
    if (s.w) maxW = Math.max(maxW, s.w);
    s.p.forEach(q => { x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); });
  });
  if (!isFinite(x0)) return null;
  const pad = Math.max(0.025, maxW * 2.5);
  x0 -= pad; y0 -= pad; x1 += pad; y1 += pad;
  const bw = Math.max(0.05, x1 - x0), bh = Math.max(0.05, y1 - y0);
  const W = Math.max(480, Math.min(1400, Math.round(1100 / Math.max(bw, bh))));
  const cv = document.createElement('canvas');
  cv.width = Math.max(60, Math.min(1600, Math.round(bw * W)));
  cv.height = Math.max(60, Math.min(1600, Math.round(bh * W)));
  const c = cv.getContext('2d');
  c.fillStyle = '#fff';
  c.fillRect(0, 0, cv.width, cv.height);
  c.translate(-x0 * W, -y0 * W);
  sel.forEach(s => {
    const col = s.c === 'ink' ? '#111' : s.c;
    if (s.k === 'shape' || s.k === 'text') padDrawItem(c, s, W, col);
    else if (s.k === 'hl') padHlPath(c, s, W);
    else padDrawPenStroke(c, s, W, col, 1, true);
  });
  return cv;
}
// v3.56: sfondo del foglio (righe, quadretti o bianco) e foglio da esportare su carta bianca
function padPaper(c, W, H, kind, color, alpha, vis = null, bounds = null) {
  if (kind === 'plain') return;
  // vis = [x0, y0, x1, y1]: si disegna solo la parte visibile; bounds: i bordi del foglio (la tela infinita va anche sotto lo zero)
  const [bx0, by0, bx1, by1] = bounds || [0, 0, W, H];
  const [vx0, vy0, vx1, vy1] = vis || [bx0, by0, bx1, by1];
  c.save();
  c.strokeStyle = color;
  c.globalAlpha = kind === 'dots' ? Math.min(0.95, alpha * 1.35) : alpha;
  c.lineWidth = 1.15;
  const step = Math.max(26, W * 0.06);
  const sq = kind === 'grid' || kind === 'dots' ? step * 0.6 : step;
  const from = (a, lo) => (lo === 0 ? Math.max(1, Math.floor(a / sq)) : Math.floor(Math.max(a, lo) / sq)) * sq;
  const xA = Math.max(bx0, vx0), xB = Math.min(bx1, vx1);
  const yA = Math.max(by0, vy0), yB = Math.min(by1, vy1);
  if (kind === 'dots') {
    c.fillStyle = color;
    const r = Math.max(1.5, W / 340);
    c.beginPath();
    for (let y = from(vy0, by0); y < Math.min(by1, vy1 + sq); y += sq) for (let x = from(vx0, bx0); x < Math.min(bx1, vx1 + sq); x += sq) { c.moveTo(x + r, y); c.arc(x, y, r, 0, Math.PI * 2); }
    c.fill();
    c.restore();
    return;
  }
  c.beginPath();
  for (let y = from(vy0, by0); y < Math.min(by1, vy1 + sq); y += sq) { const yy = Math.round(y) + 0.5; c.moveTo(xA, yy); c.lineTo(xB, yy); }
  if (kind === 'grid') for (let x = from(vx0, bx0); x < Math.min(bx1, vx1 + sq); x += sq) { const xx = Math.round(x) + 0.5; c.moveTo(xx, yA); c.lineTo(xx, yB); }
  c.stroke();
  c.restore();
}
// l’evidenziatore: un solo tracciato trasparente, così le sovrapposizioni non fanno chiazze
function padHlPath(c, s, W) {
  const col = s.c === 'ink' ? '#fce883' : s.c;
  const isPastel = HL_PASTEL_HEX.has(String(col || '').toLowerCase());
  c.save();
  c.globalAlpha = isPastel ? 0.56 : 0.35;
  c.strokeStyle = col;
  c.lineWidth = Math.max(4, s.w * W);
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.beginPath();
  s.p.forEach((q, i) => (i ? c.lineTo(q[0] * W, q[1] * W) : c.moveTo(q[0] * W, q[1] * W)));
  if (s.p.length === 1) c.lineTo(s.p[0][0] * W + 0.1, s.p[0][1] * W);
  c.stroke();
  c.restore();
}
function padExportCanvas(pg, bg, W = 1240) {
  const cv = document.createElement('canvas');
  const c = cv.getContext('2d');
  let ox = 0, oy = 0, H;
  if (pg.inf) {
    // tela infinita: si esporta il riquadro che contiene tutto, con un margine
    let x0 = 0, y0 = 0, x1 = 1, y1 = 1;
    if (pg.strokes.length) {
      x0 = Infinity; y0 = Infinity; x1 = -Infinity; y1 = -Infinity;
      pg.strokes.forEach(s => s.p.forEach(q => { x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); }));
      x0 -= 0.05; y0 -= 0.05; x1 += 0.05; y1 += 0.05;
    }
    W = Math.max(300, Math.min(1240, 5000 / (x1 - x0), 7000 / (y1 - y0)));
    cv.width = Math.round((x1 - x0) * W); cv.height = H = Math.round((y1 - y0) * W);
    ox = x0 * W; oy = y0 * W;
  } else {
    const m = padA4Metrics(pg, { trim: true });
    H = Math.round(m.h * W);
    cv.width = Math.round(m.widthUnits * W);
    cv.height = H;
  }
  c.fillStyle = '#fff';
  c.fillRect(0, 0, cv.width, cv.height);
  c.translate(-ox, -oy);
  padPaper(c, W, H, bg, '#64748b', 0.62, null, [ox, oy, ox + cv.width, oy + cv.height]);
  c.lineCap = 'round';
  c.lineJoin = 'round';
  pg.strokes.forEach(s => {
    const col = s.c === 'ink' ? '#111' : s.c;
    if (s.k === 'shape' || s.k === 'text') { padDrawItem(c, s, W, col); return; }
    if (s.k === 'hl') { padHlPath(c, s, W); return; }
    padDrawPenStroke(c, s, W, col, 1, true);
  });
  return cv;
}
// Esporta ritagliando attorno ai tratti (con eventuale sfondo a righe/quadretti/puntini) per inserire in sezioni/flashcard
function padExportCroppedCanvas(pg, bg, maxPx = 1600) {
  if (!pg || !pg.strokes || !pg.strokes.length) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, maxW = 0.01;
  pg.strokes.forEach(s => {
    if (s.w) maxW = Math.max(maxW, s.w);
    padPts(s).forEach(q => {
      if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0];
      if (q[1] < y0) y0 = q[1]; if (q[1] > y1) y1 = q[1];
    });
  });
  if (!isFinite(x0)) return null;
  const pad = Math.max(0.035, maxW * 2.5);
  x0 -= pad; y0 -= pad; x1 += pad; y1 += pad;
  const bw = Math.max(0.18, x1 - x0), bh = Math.max(0.12, y1 - y0);
  const W = Math.max(600, Math.min(1400, Math.round(maxPx / Math.max(bw, bh))));
  const cv = document.createElement('canvas');
  cv.width = Math.max(120, Math.min(maxPx, Math.round(bw * W)));
  cv.height = Math.max(80, Math.min(maxPx, Math.round(bh * W)));
  const c = cv.getContext('2d');
  c.fillStyle = '#fff';
  c.fillRect(0, 0, cv.width, cv.height);
  const ox = x0 * W, oy = y0 * W;
  c.translate(-ox, -oy);
  padPaper(c, W, oy + cv.height, bg, '#64748b', 0.58, null, [ox, oy, ox + cv.width, oy + cv.height]);
  c.lineCap = 'round';
  c.lineJoin = 'round';
  pg.strokes.forEach(s => {
    const col = s.c === 'ink' ? '#111' : s.c;
    if (s.k === 'shape' || s.k === 'text') { padDrawItem(c, s, W, col); return; }
    if (s.k === 'hl') { padHlPath(c, s, W); return; }
    padDrawPenStroke(c, s, W, col, 1, true);
  });
  return cv;
}
/* =====================================================================
   v3.98: blocco note — forme, frecce che seguono i nodi, testo, tela infinita
   Le forme e i testi stanno nello stesso elenco dei tratti (k: 'shape' | 'text'),
   con due punti: i due angoli del riquadro, o i due estremi della linea.
   Così lazo, sposta, ridimensiona, duplica e annulla funzionano come per i tratti.
   ===================================================================== */
const PAD_SHAPES = [
  ['rect', 'Rettangolo', '<rect x="4" y="7" width="16" height="10"/>'],
  ['round', 'Rettangolo arrotondato', '<rect x="4" y="7" width="16" height="10" rx="4"/>'],
  ['ell', 'Ellisse', '<ellipse cx="12" cy="12" rx="8" ry="5.5"/>'],
  ['dia', 'Rombo', '<path d="M12 5l8 7-8 7-8-7z"/>'],
  ['line', 'Linea', '<path d="M5 19 19 5"/>'],
  ['arrow', 'Freccia', '<path d="M5 19 19 5M11 5h8v8"/>'],
  ['arrow2', 'Freccia doppia', '<path d="M6 18 18 6M12 6h6v6M12 18H6v-6"/>']
];
const padClosed = s => !!s && s.k === 'shape' && !['line', 'arrow', 'arrow2'].includes(s.sh);
const padConn = s => !!s && s.k === 'shape' && ['line', 'arrow', 'arrow2'].includes(s.sh);
const padBox = s => { const [a, b] = [s.p[0], s.p[s.p.length - 1]]; return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])]; };
let padFontFam = '';
const padFont = px => `600 ${px}px ${padFontFam || (padFontFam = getComputedStyle(document.body).fontFamily || 'system-ui, sans-serif')}`;
function padShapePath(c, s, W) {
  const [x0, y0, x1, y1] = padBox(s).map(v => v * W);
  const w = x1 - x0, h = y1 - y0;
  c.beginPath();
  if (s.sh === 'ell') c.ellipse(x0 + w / 2, y0 + h / 2, Math.max(0.5, w / 2), Math.max(0.5, h / 2), 0, 0, Math.PI * 2);
  else if (s.sh === 'dia') { c.moveTo(x0 + w / 2, y0); c.lineTo(x1, y0 + h / 2); c.lineTo(x0 + w / 2, y1); c.lineTo(x0, y0 + h / 2); c.closePath(); }
  else if (s.sh === 'round' && c.roundRect) c.roundRect(x0, y0, w, h, Math.min(w, h) * 0.28);
  else c.rect(x0, y0, w, h);
}
// disegna una forma o un testo (sul foglio e nei file esportati)
function padDrawItem(c, s, W, col) {
  if (s.k === 'text') {
    const lines = String(s.t || '').split('\n');
    const px = s.fs * W, lh = px * 1.25;
    const [x0, y0, x1] = padBox(s).map(v => v * W);
    c.save();
    c.fillStyle = col;
    c.font = padFont(px);
    c.textBaseline = 'middle';
    c.textAlign = s.al === 'c' ? 'center' : 'left';
    lines.forEach((l, i) => c.fillText(l, s.al === 'c' ? (x0 + x1) / 2 : x0, y0 + (i + 0.5) * lh));
    c.restore();
    return;
  }
  c.save();
  c.strokeStyle = col;
  c.lineWidth = Math.max(1.3, s.w * W * 0.95);
  c.lineCap = 'round';
  c.lineJoin = 'round';
  if (padConn(s)) {
    const [a, b] = s.p.map(q => [q[0] * W, q[1] * W]);
    c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke();
    const head = (p, q) => {
      const ang = Math.atan2(p[1] - q[1], p[0] - q[0]), L = Math.max(9, c.lineWidth * 4.2);
      c.fillStyle = col;
      c.beginPath(); c.moveTo(p[0], p[1]);
      c.lineTo(p[0] - L * Math.cos(ang - 0.42), p[1] - L * Math.sin(ang - 0.42));
      c.lineTo(p[0] - L * Math.cos(ang + 0.42), p[1] - L * Math.sin(ang + 0.42));
      c.closePath(); c.fill();
    };
    // v4.76: punta piatta (⊣) per le frecce inibitorie; rev = il verso è invertito (la freccia resta agganciata uguale)
    const bar = (p, q) => {
      const ang = Math.atan2(p[1] - q[1], p[0] - q[0]), L = Math.max(8, c.lineWidth * 3.6);
      c.beginPath();
      c.moveTo(p[0] + L * Math.cos(ang + Math.PI / 2), p[1] + L * Math.sin(ang + Math.PI / 2));
      c.lineTo(p[0] - L * Math.cos(ang + Math.PI / 2), p[1] - L * Math.sin(ang + Math.PI / 2));
      c.save(); c.lineWidth = Math.max(2.2, c.lineWidth * 1.35); c.stroke(); c.restore();
    };
    const [hp, hq] = s.rev ? [a, b] : [b, a];
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 6) {
      if (s.sh === 'arrow') { if (s.kind === 'inh') bar(hp, hq); else head(hp, hq); }
      else if (s.sh === 'arrow2') { head(b, a); head(a, b); }
    }
    // v4.77: il segno + o − sotto la freccia, a metà (la scritta sta sopra)
    if ((s.kind === 'exc' || s.kind === 'inh') && Math.hypot(b[0] - a[0], b[1] - a[1]) > 24) {
      const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
      let nx = -dy / L, ny = dx / L;
      // sotto per le frecce orizzontali o oblique; a sinistra per quelle verticali (la scritta va a destra)
      if (Math.abs(dx) >= Math.abs(dy) * 0.6) { if (ny < 0) { nx = -nx; ny = -ny; } }
      else if (nx > 0) { nx = -nx; ny = -ny; }
      const fs = Math.max(13, Math.round(c.lineWidth * 5.5)), off = fs * 0.75 + c.lineWidth;
      c.save();
      c.fillStyle = col;
      c.font = `800 ${fs}px system-ui, sans-serif`;
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(s.kind === 'exc' ? '+' : '−', (a[0] + b[0]) / 2 + nx * off, (a[1] + b[1]) / 2 + ny * off);
      c.restore();
    }
  } else {
    padShapePath(c, s, W);
    if (s.f) { c.save(); c.globalAlpha = 0.16; c.fillStyle = col; c.fill(); c.restore(); }
    c.stroke();
  }
  c.restore();
}
// i punti con cui gomma e lazo “sentono” una forma o un testo
function padPts(s) {
  if (s.k !== 'shape' && s.k !== 'text') return s.p;
  const [x0, y0, x1, y1] = padBox(s);
  const out = [];
  const seg = (ax, ay, bx, by, n = 10) => { for (let i = 0; i <= n; i++) out.push([ax + ((bx - ax) * i) / n, ay + ((by - ay) * i) / n]); };
  if (padConn(s)) { seg(s.p[0][0], s.p[0][1], s.p[1][0], s.p[1][1], 24); return out; }
  if (s.sh === 'ell') { for (let i = 0; i < 40; i++) { const t = (i / 40) * Math.PI * 2; out.push([(x0 + x1) / 2 + ((x1 - x0) / 2) * Math.cos(t), (y0 + y1) / 2 + ((y1 - y0) / 2) * Math.sin(t)]); } return out; }
  if (s.sh === 'dia') { const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; seg(cx, y0, x1, cy); seg(x1, cy, cx, y1); seg(cx, y1, x0, cy); seg(x0, cy, cx, y0); return out; }
  seg(x0, y0, x1, y0); seg(x1, y0, x1, y1); seg(x1, y1, x0, y1); seg(x0, y1, x0, y0);
  if (s.k === 'text') out.push([(x0 + x1) / 2, (y0 + y1) / 2]);
  return out;
}
// il punto del bordo di un nodo nella direzione di “verso”
function padBorder(n, to) {
  const [x0, y0, x1, y1] = padBox(n);
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, hw = Math.max(1e-6, (x1 - x0) / 2), hh = Math.max(1e-6, (y1 - y0) / 2);
  const dx = to[0] - cx, dy = to[1] - cy;
  if (Math.abs(dx) < 1e-9 && Math.abs(dy) < 1e-9) return [cx, cy];
  const t = n.sh === 'ell' ? 1 / Math.sqrt((dx / hw) ** 2 + (dy / hh) ** 2) : n.sh === 'dia' ? 1 / (Math.abs(dx) / hw + Math.abs(dy) / hh) : Math.min(hw / Math.max(1e-9, Math.abs(dx)), hh / Math.max(1e-9, Math.abs(dy)));
  const g = 1 + 0.006 / Math.max(1e-6, Math.hypot(dx * t, dy * t));
  return [cx + dx * t * g, cy + dy * t * g];
}
const PadX = {
  shape: 'round', fill: false,
  snap() { return this.pg().strokes.map(s => ({ ...s, p: s.p.map(q => q.slice()) })); },
  // dove comincia il foglio (in pixel): nella tela infinita può stare a sinistra e sopra lo zero
  ext() { const pg = this.pg(); return pg.inf ? pg.ext : [0, 0, 1, pg.h || 1.6]; },
  home() {
    const pg = this.pg(), body = $('.pad-body', this.el);
    if (!pg.inf) { body.scrollTop = 0; body.scrollLeft = 0; return; }
    let x = 0, y = 0;
    if (pg.strokes.length) { x = Math.min(...pg.strokes.map(s => this.bbOf(s)[0])) - 0.06; y = Math.min(...pg.strokes.map(s => this.bbOf(s)[1])) - 0.06; }
    body.scrollLeft = Math.max(0, x * this.W + this.OX);
    body.scrollTop = Math.max(0, y * this.W + this.OY);
  },
  // la tela infinita cresce da sola quando ti avvicini a un bordo
  growInf() {
    const pg = this.pg();
    if (!pg || !pg.inf || !this.W || (this.drawing && !this.drawing.pan)) return;
    const body = $('.pad-body', this.el), e = pg.ext, W = this.W, m = 260, STEP = 0.8, CAP = 60;
    let dx = 0, dy = 0, ch = false;
    if (body.scrollLeft < m && e[0] > -CAP) { e[0] -= STEP; dx = STEP * W; ch = true; }
    if (body.scrollTop < m && e[1] > -CAP) { e[1] -= STEP; dy = STEP * W; ch = true; }
    if (body.scrollLeft + body.clientWidth > this.SW - m && e[2] < CAP) { e[2] += STEP; ch = true; }
    if (body.scrollTop + body.clientHeight > this.H - m && e[3] < CAP) { e[3] += STEP; ch = true; }
    if (!ch) return;
    this.OX = -e[0] * W; this.OY = -e[1] * W;
    this.SW = Math.round((e[2] - e[0]) * W); this.H = Math.round((e[3] - e[1]) * W);
    this.sizeSheet();
    if (dx || dy) { this.shX = (this.shX || 0) + dx; this.shY = (this.shY || 0) + dy; body.scrollLeft += dx; body.scrollTop += dy; }
    this.saveSoon();
  },
  hitItem(pt) {
    const W = this.W, r = 12 / W, list = this.pg().strokes;
    for (let i = list.length - 1; i >= 0; i--) {
      const s = list[i];
      if (s.k === 'text' || padClosed(s)) { const b = padBox(s); if (pt[0] >= b[0] - r / 2 && pt[0] <= b[2] + r / 2 && pt[1] >= b[1] - r / 2 && pt[1] <= b[3] + r / 2) return s; continue; }
      // le frecce si prendono solo toccandole da vicino: dentro un nodo vince il nodo
      const rr = padConn(s) ? (this.nodeAt(pt) ? 5 / W : 9 / W) : r + (s.w || 0);
      if (padPts(s).some(q => Math.hypot(q[0] - pt[0], q[1] - pt[1]) < rr)) return s;
    }
    return null;
  },
  nodeAt(pt, not = null) {
    const list = this.pg().strokes;
    for (let i = list.length - 1; i >= 0; i--) { const s = list[i]; if (s === not || !padClosed(s)) continue; const b = padBox(s); if (pt[0] >= b[0] && pt[0] <= b[2] && pt[1] >= b[1] && pt[1] <= b[3]) return s; }
    return null;
  },
  // v4.79: il nodo sotto il punto, o quello appena vicino (per agganciare le linee anche se finiscono un po’ fuori)
  nodeNear(pt, not = null, px = 20) {
    const hit = this.nodeAt(pt, not);
    if (hit) return hit;
    const t = px / this.W;
    let best = null, bd = Infinity;
    this.pg().strokes.forEach(o => {
      if (o === not || !padClosed(o)) return;
      const b = padBox(o), dx = Math.max(b[0] - pt[0], 0, pt[0] - b[2]), dy = Math.max(b[1] - pt[1], 0, pt[1] - b[3]), dd = Math.hypot(dx, dy);
      if (dd <= t && dd < bd) { bd = dd; best = o; }
    });
    return best;
  },
  /* v4.79: una linea tracciata a mano da un nodo a un altro diventa un collegamento vero
     (segue i nodi quando li sposti o riordini); free: può finire nel vuoto, partendo dal nodo */
  inkLink(s, A0 = null, free = false, dry = false) {
    if (!s || s.k || !s.p || s.p.length < 2) return null;
    const W = this.W, P = s.p, p0 = P[0], p1 = P[P.length - 1];
    const chord = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
    if (chord * W < 28) return null;
    let len = 0;
    for (let i = 1; i < P.length; i++) len += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
    if (chord / len < 0.62) return null;
    // dritta (la punta della freccia disegnata alla fine non conta)
    const ux = (p1[0] - p0[0]) / chord, uy = (p1[1] - p0[1]) / chord;
    let run = 0;
    for (let i = 0; i < P.length; i++) {
      if (i) run += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
      if (run > len * 0.78) break;
      if (Math.abs((P[i][0] - p0[0]) * uy - (P[i][1] - p0[1]) * ux) > Math.max(0.16 * chord, 10 / W)) return null;
    }
    const A = A0 || this.nodeNear(p0);
    if (!A) return null;
    const B = this.nodeNear(p1, A);
    if (!B && !free) return null;
    // la linea deve stare per buona parte fuori dai nodi (non è una lettera scritta dentro)
    const inBox = (q, n, m) => { if (!n) return false; const b = padBox(n); return q[0] >= b[0] - m && q[0] <= b[2] + m && q[1] >= b[1] - m && q[1] <= b[3] + m; };
    const outside = P.filter(q => !inBox(q, A, 0) && !inBox(q, B, 0)).length / P.length;
    if (B ? outside < 0.3 && !(inBox(p1, B, 0) && !inBox(p1, A, 0) && !inBox(p0, B, 0)) : outside < 0.5) return null;
    if (!B && (inBox(p1, A, 30 / W) || chord * W < 50)) return null;
    if (dry) return { A, B };
    const kind = this.tool === 'shape' && ['line', 'arrow', 'arrow2'].includes(this.shape) ? this.shape : 'line';
    const c = { k: 'shape', sh: kind, id: uid(), c: s.c, w: s.w || this.sizeNow(), p: [[+p0[0].toFixed(4), +p0[1].toFixed(4), 0.5], [+p1[0].toFixed(4), +p1[1].toFixed(4), 0.5]], a: A.id };
    if (B) c.b = B.id;
    const pg = this.pg(), i = pg.strokes.indexOf(s);
    if (i >= 0) pg.strokes[i] = c; else pg.strokes.push(c);
    this.relink();
    this.flash(c);
    return c;
  },
  // linee che toccano il nodo ma non sono agganciate (Riordina le aggancia)
  looseNear(n) {
    return this.pg().strokes.some(o => {
      if (!o.k && o.p && o.p.length > 1) { if (![o.p[0], o.p[o.p.length - 1]].some(q => this.nodeNear(q) === n)) return false; const r = this.inkLink(o, null, false, true); return !!r && (r.A === n || r.B === n); }
      if (padConn(o) && !(o.a && o.b)) return (!o.a && this.nodeNear(o.p[0]) === n) || (!o.b && this.nodeNear(o.p[1]) === n) || o.a === n.id || o.b === n.id;
      return false;
    });
  },
  // illumina per un attimo un collegamento appena fatto
  flash(c) {
    this.flashItem = { s: c, t: Date.now() };
    clearTimeout(this.flashT);
    this.flashT = setTimeout(() => { this.flashItem = null; if (this.el && !this.el.hidden) this.redraw(); }, 1100);
  },
  // sistema i collegamenti della pagina: linee a mano tra due nodi e estremità rimaste appena fuori da un nodo
  repairLinks() {
    const pg = this.pg();
    if (!pg.strokes.some(padClosed)) return 0;
    let k = 0;
    pg.strokes.slice().forEach(o => {
      if (!o.k) { if (this.inkLink(o)) k++; return; }
      if (!padConn(o)) return;
      if (!o.a) { const A = this.nodeNear(o.p[0], o.b ? pg.strokes.find(x => padClosed(x) && x.id === o.b) : null); if (A) { o.a = A.id; k++; } }
      if (!o.b) { const B = this.nodeNear(o.p[1], o.a ? pg.strokes.find(x => padClosed(x) && x.id === o.a) : null); if (B) { o.b = B.id; k++; } }
    });
    if (k) { this.relink(); this.flashItem = null; }
    return k;
  },
  // toccare un nodo lo seleziona con quello che c’è dentro (testo e scritte a mano)
  selectItem(s) {
    if (!s) { this.sel = null; this.selBox = null; this.redraw(); this.paintTools(); return; }
    // il testo di un nodo porta al nodo: così ＋ Ramo e Aa sono subito lì
    if (s.k === 'text' && s.in) { const host = this.pg().strokes.find(o => padClosed(o) && o.id === s.in); if (host) s = host; }
    const sel = padClosed(s) ? [s, ...this.contentsOf(s)] : [s];
    this.sel = sel;
    this.selNodeId = padClosed(s) ? s.id : null;
    this.redraw();
    $('[data-pa="dup"]', this.el).hidden = false;
  },
  /* ---- v4.75: scritte sulle frecce: restano attaccate e seguono la freccia ---- */
  arrowMid(a) { return [(a.p[0][0] + a.p[1][0]) / 2, (a.p[0][1] + a.p[1][1]) / 2]; },
  itemCenter(o) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    o.p.forEach(q => { x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); });
    return [(x0 + x1) / 2, (y0 + y1) / 2];
  },
  segDist(pt, a) {
    const [p0, p1] = a.p, dx = p1[0] - p0[0], dy = p1[1] - p0[1], L = dx * dx + dy * dy || 1e-9;
    const t = Math.max(0, Math.min(1, ((pt[0] - p0[0]) * dx + (pt[1] - p0[1]) * dy) / L));
    return Math.hypot(pt[0] - (p0[0] + t * dx), pt[1] - (p0[1] + t * dy));
  },
  arrowNear(pt, px = 14) {
    const list = this.pg().strokes;
    for (let i = list.length - 1; i >= 0; i--) { const o = list[i]; if (padConn(o) && this.segDist(pt, o) * this.W < px) return o; }
    return null;
  },
  attachLabel(o, a) {
    const m = this.arrowMid(a), c = this.itemCenter(o);
    o.on = a.id;
    o.off = [+(c[0] - m[0]).toFixed(4), +(c[1] - m[1]).toFixed(4)];
  },
  // ogni scritta attaccata torna al suo posto rispetto al centro della sua freccia
  syncLabels() {
    const pg = this.pg();
    if (!pg.strokes.some(o => o.on)) return;
    const arrows = new Map(pg.strokes.filter(padConn).map(a => [a.id, a]));
    pg.strokes.forEach(o => {
      if (!o.on) return;
      const a = arrows.get(o.on);
      if (!a) return;
      if (!Array.isArray(o.off)) { this.attachLabel(o, a); return; }
      const m = this.arrowMid(a), c = this.itemCenter(o);
      const dx = m[0] + o.off[0] - c[0], dy = m[1] + o.off[1] - c[1];
      if (Math.abs(dx) < 1e-5 && Math.abs(dy) < 1e-5) return;
      o.p.forEach(q => { q[0] = +(q[0] + dx).toFixed(4); q[1] = +(q[1] + dy).toFixed(4); });
    });
    this.bbs = null;
  },
  // prima di spostare: le scritte delle frecce che si muovono le rimette a posto syncLabels; quelle spostate da sole cambiano posto
  prepMove(items) {
    const set = new Set(items);
    const pg = this.pg();
    const moved = new Set([...set].filter(padClosed).map(n => n.id));
    const free = [];
    const out = items.filter(o => {
      if (!o.on) return true;
      const a = pg.strokes.find(x => padConn(x) && x.id === o.on);
      if (!a) return true;
      const affected = set.has(a) || moved.has(a.a) || moved.has(a.b);
      if (affected) return false;
      free.push(o);
      return true;
    });
    return { items: out, free };
  },
  // una scritta con la tastiera sulla freccia: accanto alla freccia, a metà
  textOnArrow(a) {
    const pg = this.pg();
    const old = pg.strokes.find(o => o.k === 'text' && o.on === a.id);
    if (old) { this.editText(old); return; }
    const m = this.arrowMid(a), ang = Math.atan2(a.p[1][1] - a.p[0][1], a.p[1][0] - a.p[0][0]);
    let nx = Math.sin(ang), ny = -Math.cos(ang);
    if (ny > 0.01 || (Math.abs(ny) <= 0.01 && nx < 0)) { nx = -nx; ny = -ny; }
    const fs = 0.026;
    const vertical = Math.abs(nx) > 0.7;
    const ax = vertical ? m[0] + 0.018 : m[0] + nx * 0.028, ay = vertical ? m[1] - (fs * 1.25) / 2 : m[1] + ny * 0.028;
    const t = { k: 'text', id: uid(), c: a.c, fs, t: '', al: vertical ? 'l' : 'c', on: a.id, w: 0, p: [[+ax.toFixed(4), +ay.toFixed(4), 0.5], [+ax.toFixed(4), +ay.toFixed(4), 0.5]] };
    pg.strokes.push(t);
    this.editText(t, true);
  },
  // scritte fatte prima (a mano o con la tastiera) attaccate alla freccia scelta col lazo
  attachSelToArrow() {
    const sel = this.sel || [];
    const arrows = sel.filter(padConn);
    if (arrows.length !== 1) { toast('Scegli col lazo una sola freccia e la sua scritta'); return; }
    const a = arrows[0];
    const lab = sel.filter(o => !padConn(o) && !padClosed(o) && !(o.k === 'text' && o.in));
    if (!lab.length) { toast('Nel lazo c’è solo la freccia: prendi anche la scritta'); return; }
    this.pushUndo({ type: 'clear', page: this.page, strokes: this.snap() });
    const pg = this.pg();
    const live = pg.strokes.find(x => x.id === a.id) || a;
    lab.forEach(o => this.attachLabel(o, live));
    this.fitArrow(live);
    this.saveSoon();
    this.selectItem(live);
    toast('Scritta attaccata alla freccia: ora la segue quando sposti i nodi');
  },
  /* ---- v4.76: ripassa la mappa: le scritte dei nodi e delle frecce si nascondono, un tocco le scopre ---- */
  quizPlan() {
    const pg = this.pg();
    const hide = new Set(), masks = [];
    const rev = this.quiz ? this.quiz.rev : new Set();
    pg.strokes.filter(padClosed).forEach(n => {
      // il nodo centrale resta visibile: è l’argomento
      if (!this.treeParent(n) && this.treeKids(n).length) return;
      const cont = this.contentsOf(n).filter(o => !o.on);
      if (!cont.length) return;
      const shown = rev.has(n.id);
      if (!shown) cont.forEach(o => hide.add(o));
      masks.push({ id: n.id, n, box: padBox(n), shown });
    });
    pg.strokes.filter(padConn).forEach(a => {
      const labs = pg.strokes.filter(o => o.on === a.id);
      if (!labs.length) return;
      const shown = rev.has(a.id);
      if (!shown) labs.forEach(o => hide.add(o));
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      labs.forEach(o => o.p.forEach(q => { x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); }));
      const m = 0.008;
      masks.push({ id: a.id, a, box: [x0 - m, y0 - m, x1 + m, y1 + m], shown });
    });
    return { hide, masks };
  },
  drawQuizMasks(masks) {
    const c = this.ctx, W = this.W, acc = this.accentColor(), bg = this.paperBg || '#fff';
    const build = this.quiz && this.quiz.build;
    masks.forEach(m => {
      if (m.shown) return;
      // v4.89: ricostruisci: il nodo è vuoto, ci scrivi tu
      if (build && m.n) {
        c.save();
        padShapePath(c, m.n, W);
        c.fillStyle = bg; c.fill();
        padDrawItem(c, { ...m.n, f: 0 }, W, this.inkColor(m.n.c));
        c.restore();
        return;
      }
      if (build && m.a) {
        const [ax0, ay0, ax1, ay1] = m.box.map(v => v * W);
        c.save(); c.fillStyle = bg; c.fillRect(ax0, ay0, ax1 - ax0, ay1 - ay0);
        c.strokeStyle = acc; c.globalAlpha = 0.6; c.setLineDash([4, 3]); c.lineWidth = 1.2; c.strokeRect(ax0, ay0, ax1 - ax0, ay1 - ay0); c.restore();
        return;
      }
      const [x0, y0, x1, y1] = m.box.map(v => v * W);
      c.save();
      if (m.n) {
        padShapePath(c, m.n, W);
        c.fillStyle = bg; c.fill();
        c.globalAlpha = 0.16; c.fillStyle = this.inkColor(m.n.c); c.fill();
        c.globalAlpha = 1;
        padDrawItem(c, { ...m.n, f: 0 }, W, this.inkColor(m.n.c));
      } else {
        const r = Math.min(10, (y1 - y0) / 2);
        c.beginPath();
        if (c.roundRect) c.roundRect(x0, y0, Math.max(28, x1 - x0), Math.max(20, y1 - y0), r); else c.rect(x0, y0, Math.max(28, x1 - x0), Math.max(20, y1 - y0));
        c.fillStyle = bg; c.fill();
        c.globalAlpha = 0.22; c.fillStyle = acc; c.fill();
        c.globalAlpha = 0.9; c.strokeStyle = acc; c.lineWidth = 1.5; c.setLineDash([4, 3]); c.stroke();
      }
      c.globalAlpha = 0.85;
      c.setLineDash([]);
      c.fillStyle = m.n ? this.inkColor(m.n.c) : acc;
      const fs = Math.max(13, Math.min(34, (y1 - y0) * 0.5));
      c.font = `800 ${Math.round(fs)}px system-ui, sans-serif`;
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('?', (x0 + Math.max(x1, x0 + 28)) / 2, (y0 + Math.max(y1, y0 + 20)) / 2);
      c.restore();
    });
  },
  // v4.89: i tratti scritti per ricostruire la mappa: in blu (colore dell’app), poi sbiaditi accanto all’originale
  drawAttempts() {
    const q = this.quiz;
    if (!q || !q.build || !q.att.length) return;
    const c = this.ctx, W = this.W, acc = this.accentColor();
    const showOrig = q.phase === 'cmp';
    q.att.forEach(st => {
      const host = st.node && this.quizMasks && this.quizMasks.find(m => m.id === st.node);
      // nel confronto: dove vedi l’originale il tuo tentativo è sbiadito; tocca il nodo per vedere solo il tuo
      const faint = showOrig && host && host.shown;
      c.save();
      c.globalAlpha = faint ? 0.28 : 1;
      padDrawPenStroke(c, st, W, acc, 1, true);
      c.restore();
    });
  },
  quizHit(pt) {
    const pad = 10 / this.W;
    const ms = (this.quizMasks || []).slice().reverse();
    return ms.find(m => pt[0] >= m.box[0] - (m.a ? pad : 0) && pt[0] <= m.box[2] + (m.a ? pad : 0) && pt[1] >= m.box[1] - (m.a ? pad : 0) && pt[1] <= m.box[3] + (m.a ? pad : 0)) || null;
  },
  setQuiz(on, build = false) {
    if (this.ted) this.ted.commit();
    if (this.quiz && on && !!this.quiz.build !== !!build) { $('.pad-quizbar', this.el)?.remove(); }
    this.quiz = on ? { rev: new Set(), build: !!build, att: [], phase: 'write' } : null;
    this.sel = null; this.selBox = null; this.nodeHandles = null;
    const view = $('.pad-view', this.el);
    let bar = $('.pad-quizbar', this.el);
    if (on && !bar) {
      bar = document.createElement('div');
      bar.className = 'pad-quizbar';
      bar.setAttribute('role', 'toolbar');
      bar.innerHTML = build
        ? '<span class="pq-t" data-pq-t>✍️ <b>Ricostruisci la mappa</b>: scrivi in ogni nodo vuoto quello che ricordi, poi tocca Confronta</span><button type="button" class="btn sm primary" data-pq="cmp">Confronta</button><button type="button" class="btn sm ghost" data-pq="undoatt" title="Togli l’ultimo tratto">↶</button><button type="button" class="btn sm ghost" data-pq="again" hidden>Riprova</button><button type="button" class="btn sm ghost" data-pq="end">Fine</button>'
        : '<span class="pq-t">🙈 Ripasso della mappa: tocca un <b>?</b> per scoprirlo</span><button type="button" class="btn sm ghost" data-pq="all">Scopri tutto</button><button type="button" class="btn sm ghost" data-pq="none">Nascondi tutto</button><button type="button" class="btn sm primary" data-pq="end">Fine</button>';
      bar.addEventListener('pointerdown', e => e.stopPropagation());
      bar.addEventListener('click', e => {
        const b = e.target.closest('[data-pq]');
        if (!b || !this.quiz) return;
        if (b.dataset.pq === 'end') { this.setQuiz(false); return; }
        if (b.dataset.pq === 'undoatt') { this.quiz.att.pop(); this.redraw(); return; }
        if (b.dataset.pq === 'cmp') {
          // confronto: si scopre tutto; il tuo tentativo resta sbiadito sopra. Un tocco su un nodo mostra solo il tuo
          this.quiz.phase = 'cmp';
          (this.quizMasks || []).forEach(m => this.quiz.rev.add(m.id));
          b.hidden = true;
          $('[data-pq="undoatt"]', bar).hidden = true;
          $('[data-pq="again"]', bar).hidden = false;
          const t = $('[data-pq-t]', bar);
          const nodes = (this.quizMasks || []).filter(m => m.n);
          const tried = new Set(this.quiz.att.map(x => x.node).filter(Boolean));
          if (t) t.innerHTML = `🔍 <b>Confronto</b>: hai scritto in ${tried.size} nodi su ${nodes.length}. Il tuo tentativo è sbiadito sotto l’originale; tocca un nodo per vedere solo il tuo.`;
          this.redraw();
          // v5.10: correzione automatica (l’AI legge la scritta; l’ordine dei rami conta solo dove l’hai segnato con 🔢)
          if (AI.ready() && tried.size) {
            const qz = this.quiz;
            if (t) t.innerHTML += ' <span class="pq-wait">Correggo…</span>';
            this.gradeRebuild().then(g => {
              if (!g || this.quiz !== qz) return;
              qz.grades = g;
              const rows = [...g.values()], tot = rows.length;
              const pts = rows.reduce((a2, r) => a2 + (r.mark === 'ok' ? 1 : r.mark === 'part' ? 0.5 : 0), 0);
              if (t) t.innerHTML = `🔍 <b>${Math.round((pts / (tot || 1)) * 100)}%</b>: ✓ ${rows.filter(r => r.mark === 'ok').length} · ≈ ${rows.filter(r => r.mark === 'part').length} · ✗ ${rows.filter(r => r.mark === 'no').length} · – ${rows.filter(r => r.mark === 'empty').length} su ${tot}. Tocca un nodo per vedere solo il tuo. <button type="button" class="btn sm ghost" data-pq="grades">Dettagli</button>`;
              this.redraw();
            }).catch(err => { if (t) t.innerHTML = `🔍 <b>Confronto</b>: non sono riuscita a correggere (${esc(err.message || 'errore')}). Confronta a occhio: il tuo tentativo è sbiadito sotto l’originale.`; });
          } else if (!AI.ready() && t) t.innerHTML += ' Per la correzione automatica serve la chiave dell’AI.';
          return;
        }
        if (b.dataset.pq === 'grades') { this.showGrades(); return;
        }
        if (b.dataset.pq === 'again') { this.setQuiz(true, true); return; }
        if (b.dataset.pq === 'all') (this.quizMasks || []).forEach(m => this.quiz.rev.add(m.id));
        else this.quiz.rev.clear();
        this.redraw();
      });
      view.append(bar);
    } else if (!on && bar) bar.remove();
    $$('[data-pa="quiz"]', this.el).forEach(b => b.setAttribute('aria-pressed', String(!!on && !build)));
    $$('[data-pa="rebuild"]', this.el).forEach(b => b.setAttribute('aria-pressed', String(!!on && !!build)));
    this.redraw();
    if (on && !(this.quizMasks || []).length) toast('Non c’è niente da nascondere: scrivi qualcosa nei nodi (non in quello centrale) o sulle frecce');
  },
  /* ---- v4.76: allineamento automatico dei nodi mentre li sposti ---- */
  withSnap(d, n) {
    if (!n) return d;
    const moving = new Set(d.items || []);
    d.start0 = d.last.slice(0, 2);
    d.box0 = padBox(n);
    d.applied = [0, 0];
    d.snapT = this.pg().strokes.filter(o => padClosed(o) && !moving.has(o)).map(padBox);
    return d;
  },
  snapOffset(d, tx, ty) {
    const thr = 8 / this.W, b = d.box0;
    const cx = (b[0] + b[2]) / 2 + tx, cy = (b[1] + b[3]) / 2 + ty, lx = b[0] + tx, ty0 = b[1] + ty;
    let bx = null, by = null, gx = null, gy = null;
    d.snapT.forEach(o => {
      const ocx = (o[0] + o[2]) / 2, ocy = (o[1] + o[3]) / 2;
      [[ocx - cx, ocx], [o[0] - lx, o[0]]].forEach(([dv, g]) => { if (Math.abs(dv) < thr && (bx === null || Math.abs(dv) < Math.abs(bx))) { bx = dv; gx = g; } });
      [[ocy - cy, ocy], [o[1] - ty0, o[1]]].forEach(([dv, g]) => { if (Math.abs(dv) < thr && (by === null || Math.abs(dv) < Math.abs(by))) { by = dv; gy = g; } });
    });
    return [tx + (bx || 0), ty + (by || 0), gx !== null || gy !== null ? { gx, gy } : null];
  },
  drawGuides(g) {
    const c = this.ctx, W = this.W;
    const [sl, st] = this.scroll();
    const v = [sl - (this.OX || 0), st - (this.OY || 0), sl - (this.OX || 0) + this.VW, st - (this.OY || 0) + this.VH];
    c.save();
    c.strokeStyle = this.accentColor();
    c.globalAlpha = 0.7;
    c.lineWidth = 1;
    c.setLineDash([5, 5]);
    c.beginPath();
    if (g.gx !== null && g.gx !== undefined) { c.moveTo(g.gx * W, v[1]); c.lineTo(g.gx * W, v[3]); }
    if (g.gy !== null && g.gy !== undefined) { c.moveTo(v[0], g.gy * W); c.lineTo(v[2], g.gy * W); }
    c.stroke();
    c.restore();
  },
  startNodeResize(e, pt) {
    const n = this.selNode();
    this.pushUndo({ type: 'clear', page: this.page, strokes: this.snap(), keepSel: true });
    this.drawing = { id: e.pointerId, resize: true, resizeNode: true, n, b0: padBox(n), pt0: pt.slice(0, 2) };
    this.hideSelBar();
  },
  /* ---- v4.78: riquadri che si adattano alla scritta ---- */
  nodeFitOn() { return this.prefs().nodeFit !== false; },
  // la casella attorno a quello che c’è scritto dentro (con un po’ di margine)
  fitNode(n, extra, own) {
    const pg = this.pg();
    const inside = this.contentsOf(n, own);
    // una casella che ne contiene altre (un contenitore) non si tocca
    if (inside.some(o => padClosed(o))) return false;
    const cont = new Set(inside.filter(o => !o.on && !padConn(o)));
    if (extra) extra.forEach(o => { if (pg.strokes.includes(o) && !o.on) cont.add(o); });
    if (!cont.size) return false;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    cont.forEach(o => { const hw = o.k === 'text' ? 0 : (o.w || 0) / 2; o.p.forEach(q => { x0 = Math.min(x0, q[0] - hw); y0 = Math.min(y0, q[1] - hw); x1 = Math.max(x1, q[0] + hw); y1 = Math.max(y1, q[1] + hw); }); });
    const k = n.sh === 'ell' || n.sh === 'dia' ? 1.42 : 1;
    const w = Math.max(0.07, (x1 - x0) * k + 0.04), h = Math.max(0.045, (y1 - y0) * k + 0.032);
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const nb = [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2].map(v => +v.toFixed(4));
    const b = padBox(n);
    if (nb.every((v, i) => Math.abs(v - b[i]) < 0.003)) return false;
    n.p = [[nb[0], nb[1], 0.5], [nb[2], nb[3], 0.5]];
    return true;
  },
  // il nodo e i suoi rami, adattati alla scritta (pulsante ⊡ Adatta)
  fitTree(n) {
    const snap = this.snap();
    let k = 0;
    const own = this.claimInk();
    [n, ...this.subtree(n)].forEach(x => { if (this.fitNode(x, null, own)) k++; });
    if (!k) { toast('Le caselle sono già della misura giusta (o sono vuote)'); return; }
    this.pushUndo({ type: 'clear', page: this.page, strokes: snap });
    this.relink();
    this.bbs = null;
    this.saveSoon();
    this.selectItem(n);
    toast(k === 1 ? 'Casella adattata alla scritta' : `${k} caselle adattate alla scritta`, '', { label: 'Annulla', fn: () => this.act('undo') });
  },
  // le caselle in cui hai appena scritto: si adattano quando passi altrove
  markFit(n, stroke) {
    if (!this.nodeFitOn() || !n) return;
    if (!this.fitPend || this.fitPend.page !== this.page) this.fitPend = { page: this.page, m: new Map() };
    const set = this.fitPend.m.get(n.id) || new Set();
    if (stroke) set.add(stroke);
    this.fitPend.m.set(n.id, set);
  },
  pendAt(pt, m = 0.03) {
    if (!this.fitPend) return null;
    const pg = this.pg();
    for (const [id, set] of this.fitPend.m) {
      const n = pg.strokes.find(o => padClosed(o) && o.id === id);
      if (!n) continue;
      let [x0, y0, x1, y1] = padBox(n);
      set.forEach(o => o.p.forEach(q => { x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); }));
      if (pt[0] >= x0 - m && pt[0] <= x1 + m && pt[1] >= y0 - m && pt[1] <= y1 + m) return id;
    }
    return null;
  },
  flushFit(exceptId = null) {
    const fp = this.fitPend;
    if (!fp || !fp.m.size) return;
    if (fp.page !== this.page) { this.fitPend = null; return; }
    const pg = this.pg();
    const ids = [...fp.m.keys()].filter(id => id !== exceptId);
    if (!ids.length) return;
    const snap = this.snap();
    const own = this.claimInk();
    let changed = false;
    ids.forEach(id => {
      const set = fp.m.get(id);
      fp.m.delete(id);
      const n = pg.strokes.find(o => padClosed(o) && o.id === id);
      if (n && this.fitNode(n, set, own)) changed = true;
    });
    if (!changed) return;
    this.pushUndo({ type: 'clear', page: this.page, strokes: snap });
    const keepSel = this.selNode();
    this.relink();
    this.bbs = null;
    this.saveSoon();
    if (keepSel) this.selectItem(keepSel); else this.redraw();
  },
  // v4.77: la freccia si allunga se la scritta sopra è più lunga (il nodo di arrivo si sposta, con i suoi rami)
  labelSpan(a) {
    const labs = this.pg().strokes.filter(o => o.on === a.id);
    if (!labs.length) return 0;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    labs.forEach(o => o.p.forEach(q => { x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); }));
    const dx = a.p[1][0] - a.p[0][0], dy = a.p[1][1] - a.p[0][1], L = Math.hypot(dx, dy) || 1;
    return Math.abs((x1 - x0) * dx / L) + Math.abs((y1 - y0) * dy / L);
  },
  fitArrow(a) {
    const pg = this.pg();
    const live = pg.strokes.find(x => x.id === a.id);
    if (!live || !padConn(live)) return false;
    const span = this.labelSpan(live);
    if (!span) return false;
    const need = span + 0.035;
    const [p0, p1] = live.p, L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
    if (L >= need - 0.002 || L < 1e-6) return false;
    const delta = need - L, ux = (p1[0] - p0[0]) / L, uy = (p1[1] - p0[1]) / L, mx = ux * delta, my = uy * delta;
    const A = live.a && pg.strokes.find(o => padClosed(o) && o.id === live.a);
    const B = live.b && pg.strokes.find(o => padClosed(o) && o.id === live.b);
    if (B) {
      const sub = this.subtree(B);
      const nodes = A && sub.includes(A) ? [B] : [B, ...sub];
      const items = new Set();
      const own = this.claimInk();
      nodes.forEach(n => { items.add(n); this.contentsOf(n, own).filter(o => !o.on).forEach(o => items.add(o)); });
      items.forEach(o => o.p.forEach(q => { q[0] = +(q[0] + mx).toFixed(4); q[1] = +(q[1] + my).toFixed(4); }));
    } else live.p[1] = [+(p1[0] + mx).toFixed(4), +(p1[1] + my).toFixed(4), 0.5];
    this.relink();
    if (pg.inf) this.growInf();
    return true;
  },
  arrowBetween(n, k) { return this.pg().strokes.find(o => padConn(o) && ((o.a === n.id && o.b === k.id) || (o.a === k.id && o.b === n.id))) || null; },
  longPress(d, e, node) {
    d.lp = { x: e.clientX, y: e.clientY };
    d.lp.t = setTimeout(() => {
      if (this.drawing !== d || !d.lp) return;
      d.lp = null;
      if (this.rafDraw) { cancelAnimationFrame(this.rafDraw); this.rafDraw = 0; }
      if (d.s) { const pg = this.pg(); pg.strokes = pg.strokes.filter(x => x !== d.s); }
      this.drawing = null;
      this.selectItem(node);
      try { navigator.vibrate?.(15); } catch { /* niente */ }
      try {
        if (!localStorage.getItem('nb-pad-lp')) { localStorage.setItem('nb-pad-lp', '1'); toast('Riquadro scelto: tocca un ＋ per un ramo, un colore per cambiarlo; scrivendo altrove torni a scrivere'); }
      } catch { /* niente */ }
    }, 480);
  },
  /* ---- v4.76: frecce eccitatorie (+, verde) e inibitorie (−, rossa, punta piatta); verso invertito ---- */
  arrowKind(a, kind) {
    this.pushUndo({ type: 'clear', page: this.page, strokes: this.snap() });
    const live = this.pg().strokes.find(x => x.id === a.id) || a;
    if (live.kind === kind) { delete live.kind; if (live.c0) { live.c = live.c0; delete live.c0; } }
    else {
      if (!live.kind) live.c0 = live.c;
      live.kind = kind;
      live.c = kind === 'exc' ? '#16a34a' : '#dc2626';
      if (live.sh !== 'arrow') live.sh = 'arrow';
    }
    this.saveSoon();
    this.selectItem(live);
    toast(!live.kind ? 'Freccia normale' : live.kind === 'exc' ? 'Freccia eccitatoria (+)' : 'Freccia inibitoria (−)');
  },
  flipArrow(a) {
    this.pushUndo({ type: 'clear', page: this.page, strokes: this.snap() });
    const live = this.pg().strokes.find(x => x.id === a.id) || a;
    // agganciata ai nodi: si gira solo la punta (i rami della mappa restano com’erano)
    if (live.a || live.b) { if (live.rev) delete live.rev; else live.rev = 1; }
    else live.p = [live.p[1], live.p[0]];
    this.bbs = null;
    this.saveSoon();
    this.selectItem(live);
  },
  /* ---- v4.74: mappe più fluide ---- */
  // quello che sta dentro un nodo (testo e scritte a mano): si muove con lui
  /* v4.85: ogni scritta appartiene a UN solo nodo, e lo ricorda (nd = id del nodo).
     Prima bastava che il centro della scritta cadesse nel riquadro: un pezzo che sporgeva restava
     indietro, e una scritta dentro due riquadri sovrapposti veniva spostata due volte da Riordina,
     lasciando pezzi sparsi sul foglio. */
  inkOwners(pg = this.pg()) {
    const nodes = pg.strokes.filter(padClosed);
    const byId = new Map(nodes.map(x => [x.id, x]));
    const boxes = nodes.map(x => ({ n: x, b: padBox(x) }));
    const own = new Map();
    pg.strokes.forEach(o => {
      if (padClosed(o) || padConn(o)) return;
      if (o.k === 'text' && o.in) { const h = byId.get(o.in); if (h) own.set(o, h); return; }
      if (o.on) return; // le scritte attaccate alle frecce seguono la freccia
      if (o.nd) { const h = byId.get(o.nd); if (h) { own.set(o, h); return; } }
      const q = this.bbOf(o), cx = (q[0] + q[2]) / 2, cy = (q[1] + q[3]) / 2, ow = q[2] - q[0], oh = q[3] - q[1];
      let best = null, bestScore = -1;
      boxes.forEach(({ n, b }) => {
        const m = 0.008;
        if (q[0] > b[2] + m || q[2] < b[0] - m || q[1] > b[3] + m || q[3] < b[1] - m) return;
        const bw = b[2] - b[0], bh = b[3] - b[1];
        if (ow > bw + 0.06 || oh > bh + 0.06) return; // più grande del nodo: non è una sua scritta
        let frac;
        if (cx >= b[0] - m && cx <= b[2] + m && cy >= b[1] - m && cy <= b[3] + m) frac = 1;
        else {
          let k = 0;
          o.p.forEach(pt => { if (pt[0] >= b[0] - m && pt[0] <= b[2] + m && pt[1] >= b[1] - m && pt[1] <= b[3] + m) k++; });
          frac = k / (o.p.length || 1);
          if (frac < 0.6) return;
        }
        // a parità, vince il riquadro più piccolo (quello più “interno”)
        const score = frac * 10 - bw * bh;
        if (score > bestScore) { bestScore = score; best = n; }
      });
      if (best) own.set(o, best);
    });
    return own;
  },
  // quello che sta dentro un nodo (testo e scritte a mano): si muove con lui
  contentsOf(n, own) {
    const m = own || this.inkOwners();
    const out = [];
    m.forEach((h, o) => { if (h === n) out.push(o); });
    return out;
  },
  // fissa a quale nodo appartiene ogni scritta (prima di spostare, riordinare o adattare)
  claimInk() {
    const own = this.inkOwners();
    own.forEach((h, o) => { if (!(o.k === 'text' && o.in) && o.nd !== h.id) o.nd = h.id; });
    return own;
  },
  // il nodo scelto da solo (con il suo contenuto), non una selezione del lazo
  selNode() {
    const s = this.sel && this.sel[0];
    return s && padClosed(s) && this.selNodeId === s.id ? s : null;
  },
  nodeInk() { const v = this.prefs().nodeInk; return v === 'hand' || v === 'auto' ? 'hand' : 'key'; },
  nodeSize() { return this.nodeInk() === 'hand' ? [0.34, 0.17] : [0.3, 0.13]; },
  // i rami dell’albero: frecce da un nodo all’altro (non i collegamenti trasversali, segnati x)
  /* v4.79: l'albero della mappa non dipende dal verso in cui hai tracciato le linee:
     parte dal nodo centrale (quello da cui escono i rami) e segue tutti i collegamenti */
  treeOrient() {
    const pg = this.pg();
    const nodes = pg.strokes.filter(padClosed), byId = new Map(nodes.map(o => [o.id, o]));
    const edges = pg.strokes.filter(o => padConn(o) && !o.x && o.a && o.b && o.a !== o.b && byId.has(o.a) && byId.has(o.b));
    const sig = nodes.length + '|' + edges.map(e => e.a + '>' + e.b).join(',');
    if (this.orientC && this.orientC.pg === pg && this.orientC.sig === sig) return this.orientC;
    const adj = new Map(), inc = new Map(), out = new Map();
    const push = (k, v) => { if (!adj.has(k)) adj.set(k, []); adj.get(k).push(v); };
    const tIn = new Set(edges.filter(e => e.t).map(e => e.b));
    edges.forEach(e => { push(e.a, e.b); push(e.b, e.a); inc.set(e.b, (inc.get(e.b) || 0) + 1); out.set(e.a, (out.get(e.a) || 0) + 1); });
    const par = new Map(), kids = new Map(), seen = new Set();
    nodes.forEach(n0 => {
      if (seen.has(n0.id) || !adj.has(n0.id)) return;
      const comp = [n0.id], cs = new Set([n0.id]);
      for (let i = 0; i < comp.length; i++) adj.get(comp[i]).forEach(v => { if (!cs.has(v)) { cs.add(v); comp.push(v); } });
      // il centro: quello con più collegamenti, da cui escono le frecce, creato per primo;
      // chi è la punta di un ramo fatto con ＋ non può essere il centro
      const score = id => adj.get(id).length + 0.5 * ((out.get(id) || 0) - (inc.get(id) || 0)) + (id === n0.id ? 1.5 : 0) - (tIn.has(id) ? 3 : 0);
      let root = comp[0];
      comp.forEach(id => { if (score(id) > score(root)) root = id; });
      seen.add(root);
      const q = [root];
      for (let i = 0; i < q.length; i++) {
        const u = q[i];
        adj.get(u).forEach(v => { if (seen.has(v)) return; seen.add(v); par.set(v, u); if (!kids.has(u)) kids.set(u, []); kids.get(u).push(v); q.push(v); });
      }
    });
    this.orientC = { pg, sig, par, kids };
    return this.orientC;
  },
  treeKids(n) {
    const ids = this.treeOrient().kids.get(n.id);
    if (!ids) return [];
    const live = new Map(this.pg().strokes.filter(padClosed).map(o => [o.id, o]));
    return ids.map(id => live.get(id)).filter(Boolean);
  },
  treeParent(n) {
    const id = this.treeOrient().par.get(n.id);
    return id ? this.pg().strokes.find(o => padClosed(o) && o.id === id) || null : null;
  },
  subtree(n) {
    const out = [], seen = new Set([n.id]), queue = [n];
    while (queue.length) {
      const cur = queue.shift();
      this.treeKids(cur).forEach(k => { if (!seen.has(k.id)) { seen.add(k.id); out.push(k); queue.push(k); } });
    }
    return out;
  },
  dirOf(child, parent) {
    const a = padBox(parent), b = padBox(child);
    const dx = (b[0] + b[2]) / 2 - (a[0] + a[2]) / 2, dy = (b[1] + b[3]) / 2 - (a[1] + a[3]) / 2;
    return Math.abs(dx) >= Math.abs(dy) * 1.2 ? (dx >= 0 ? 'r' : 'l') : (dy >= 0 ? 'b' : 't');
  },
  // le maniglie ＋ attorno al nodo scelto e la presa per spostarlo (in pixel del foglio)
  calcHandles() {
    const n = this.selNode();
    if (!n || !['shape', 'lasso', 'text', 'pen', 'hl'].includes(this.tool)) { this.nodeHandles = null; return null; }
    const W = this.W, b = padBox(n).map(v => v * W), g = 24;
    const cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2;
    const sb = this.selBox;
    this.nodeHandles = { n, r: [b[2] + g, cy], l: [b[0] - g, cy], b: [cx, b[3] + g], t: [cx, b[1] - g], grip: sb ? [sb[0], sb[1]] : [b[0] - 8, b[1] - 8] };
    return this.nodeHandles;
  },
  hitHandle(px, py) {
    const h = this.nodeHandles;
    if (!h || !this.selNode() || h.n !== this.selNode()) return null;
    for (const k of ['grip', 'r', 'l', 'b', 't']) if (Math.hypot(px - h[k][0], py - h[k][1]) < 17) return k;
    return null;
  },
  drawHandles() {
    const h = this.calcHandles();
    if (!h) return;
    const c = this.ctx, acc = this.accentColor();
    c.save();
    c.setLineDash([]);
    ['r', 'l', 'b', 't'].forEach(k => {
      const [x, y] = h[k];
      c.beginPath(); c.arc(x, y, 12, 0, Math.PI * 2);
      c.fillStyle = this.paperBg || '#fff'; c.fill();
      c.lineWidth = 1.8; c.strokeStyle = acc; c.stroke();
      c.beginPath(); c.moveTo(x - 5.5, y); c.lineTo(x + 5.5, y); c.moveTo(x, y - 5.5); c.lineTo(x, y + 5.5);
      c.lineWidth = 2.2; c.lineCap = 'round'; c.stroke();
    });
    // la presa per spostare il nodo con i suoi rami
    const [gx, gy] = h.grip;
    c.beginPath(); c.arc(gx, gy, 12, 0, Math.PI * 2);
    c.fillStyle = acc; c.fill();
    c.strokeStyle = this.paperBg || '#fff'; c.lineWidth = 1.7; c.lineCap = 'round';
    c.beginPath();
    [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => {
      c.moveTo(gx, gy); c.lineTo(gx + dx * 7, gy + dy * 7);
      c.moveTo(gx + dx * 7, gy + dy * 7); c.lineTo(gx + dx * 4.5 + dy * 2.5, gy + dy * 4.5 + dx * 2.5);
      c.moveTo(gx + dx * 7, gy + dy * 7); c.lineTo(gx + dx * 4.5 - dy * 2.5, gy + dy * 4.5 - dx * 2.5);
    });
    c.stroke();
    c.restore();
  },
  // mentre trascini un ＋: la freccia e il posto del nuovo nodo (o il nodo a cui collegarti)
  drawBranchPreview(d) {
    const c = this.ctx, W = this.W, acc = this.accentColor();
    const [nw, nh] = this.nodeSize();
    const tgt = this.nodeAt(d.cur, d.node);
    const a = padBorder(d.node, d.cur);
    c.save();
    c.strokeStyle = acc; c.lineWidth = 2; c.setLineDash([6, 4]);
    c.beginPath(); c.moveTo(a[0] * W, a[1] * W); c.lineTo(d.cur[0] * W, d.cur[1] * W); c.stroke();
    if (tgt) {
      const b = padBox(tgt).map(v => v * W);
      c.setLineDash([]); c.lineWidth = 3; c.globalAlpha = 0.6;
      c.strokeRect(b[0] - 4, b[1] - 4, b[2] - b[0] + 8, b[3] - b[1] + 8);
    } else {
      c.globalAlpha = 0.5;
      c.strokeRect((d.cur[0] - nw / 2) * W, (d.cur[1] - nh / 2) * W, nw * W, nh * W);
    }
    c.restore();
  },
  endBranchDrag(d) {
    const n = d.node;
    if (!d.moved) { this.addBranch(n, d.dir); return; }
    const tgt = this.nodeAt(d.cur, n);
    if (tgt) {
      // sopra un altro nodo: un collegamento tra i due
      const pg = this.pg();
      if (pg.strokes.some(o => padConn(o) && ((o.a === n.id && o.b === tgt.id) || (o.a === tgt.id && o.b === n.id)))) { toast('Questi due nodi sono già collegati'); this.selectItem(n); return; }
      this.pushUndo({ type: 'clear', page: this.page, strokes: this.snap() });
      pg.strokes.push({ k: 'shape', sh: 'arrow', id: uid(), c: n.c, w: n.w, a: n.id, b: tgt.id, x: 1, p: [[0, 0, 0.5], [0, 0, 0.5]] });
      this.relink();
      this.saveSoon();
      this.selectItem(n);
      toast('Collegati');
      return;
    }
    this.addBranch(n, d.dir, d.cur);
  },
  // un nodo che non si sovrappone agli altri, cercando nella direzione del ramo
  freeSpot(x0, y0, w, h, dir, not) {
    const nodes = this.pg().strokes.filter(o => padClosed(o) && o !== not);
    const hit = (x, y) => nodes.some(o => { const b = padBox(o); return x < b[2] + 0.012 && x + w > b[0] - 0.012 && y < b[3] + 0.012 && y + h > b[1] - 0.012; });
    let x = x0, y = y0;
    for (let i = 0; i < 60 && hit(x, y); i++) { if (dir === 'b' || dir === 't') x += w * 0.5; else y += h * 0.5; }
    return [x, y];
  },
  // un colore per ogni ramo che parte dal nodo centrale (come in XMind); i sotto-rami lo ereditano
  branchColor(n) {
    if (this.treeParent(n)) return n.c;
    const pal = ['#2563eb', '#dc2626', '#16a34a', '#f59e0b', '#9333ea', '#0891b2'];
    return pal[this.treeKids(n).length % pal.length];
  },
  // riordina: i rami del nodo scelto in colonne ordinate, a destra e a sinistra come sono ora
  tidy(root) {
    const pg = this.pg();
    // v4.79: prima aggancia le linee che toccano i nodi ma non erano collegate
    const snap0 = this.snap();
    const fixed = this.repairLinks();
    const kids = new Map(), seen = new Set([root.id]);
    const build = n => { const ks = this.treeKids(n).filter(k => !seen.has(k.id)); ks.forEach(k => seen.add(k.id)); kids.set(n.id, ks); ks.forEach(build); };
    build(root);
    if (!(kids.get(root.id) || []).length) {
      if (fixed) { this.pushUndo({ type: 'clear', page: this.page, strokes: snap0 }); this.saveSoon(); this.redraw(); }
      toast('Questo nodo non ha ancora rami collegati');
      return;
    }
    this.pushUndo({ type: 'clear', page: this.page, strokes: snap0 });
    if (fixed) toast(fixed === 1 ? '🔗 Ho agganciato 1 linea che non era collegata' : `🔗 Ho agganciato ${fixed} linee che non erano collegate`);
    const all = [root, ...this.subtree(root)];
    const own = this.claimInk();
    const cont = new Map(all.map(n => [n.id, this.contentsOf(n, own)]));
    const size = n => { const b = padBox(n); return [b[2] - b[0], b[3] - b[1]]; };
    const ctr = n => { const b = padBox(n); return [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]; };
    const gapX = 0.08, gapY = 0.025, H = new Map();
    const hOf = n => { const ks = kids.get(n.id) || []; const sum = ks.reduce((a, k) => a + hOf(k), 0) + gapY * Math.max(0, ks.length - 1); const v = Math.max(size(n)[1], sum); H.set(n.id, v); return v; };
    const moveTo = (n, x0, y0) => { const b = padBox(n), dx = x0 - b[0], dy = y0 - b[1]; [n, ...cont.get(n.id)].forEach(o => o.p.forEach(q => { q[0] = +(q[0] + dx).toFixed(4); q[1] = +(q[1] + dy).toFixed(4); })); };
    const place = (n, side, list) => {
      const ks = (list || kids.get(n.id) || []).slice().sort((a, b) => ctr(a)[1] - ctr(b)[1]);
      if (!ks.length) return;
      const total = ks.reduce((a, k) => a + H.get(k.id), 0) + gapY * (ks.length - 1);
      const b = padBox(n);
      let y = (b[1] + b[3]) / 2 - total / 2;
      // le frecce sono lunghe almeno quanto la scritta più lunga, e i rami restano in una colonna sola
      const lw = k => { const ar = this.arrowBetween(n, k); if (!ar) return 0; const labs = pg.strokes.filter(o => o.on === ar.id); if (!labs.length) return 0; let x0 = Infinity, x1 = -Infinity; labs.forEach(o => o.p.forEach(q => { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); })); return x1 - x0; };
      const gx = Math.max(gapX, ...ks.map(k => lw(k) + 0.035));
      ks.forEach(k => {
        const [w, h] = size(k), hk = H.get(k.id);
        moveTo(k, side > 0 ? b[2] + gx : b[0] - gx - w, y + hk / 2 - h / 2); y += hk + gapY; place(k, side);
      });
    };
    const rk = kids.get(root.id), rc = ctr(root);
    rk.forEach(hOf);
    place(root, 1, rk.filter(k => ctr(k)[0] >= rc[0]));
    place(root, -1, rk.filter(k => ctr(k)[0] < rc[0]));
    // sul foglio A4 la mappa resta dentro il foglio
    if (!pg.inf) {
      const items = all.flatMap(n => [n, ...cont.get(n.id)]);
      const bb = all.map(n => padBox(n));
      const minX = Math.min(...bb.map(b => b[0])), minY = Math.min(...bb.map(b => b[1])), maxX = Math.max(...bb.map(b => b[2]));
      const dx = minX < 0.01 ? 0.01 - minX : maxX > 0.99 ? Math.max(0.01 - minX, 0.99 - maxX) : 0;
      const dy = minY < 0.01 ? 0.01 - minY : 0;
      if (dx || dy) items.forEach(o => o.p.forEach(q => { q[0] = +(q[0] + dx).toFixed(4); q[1] = +(q[1] + dy).toFixed(4); }));
      const maxY = Math.max(...all.map(n => padBox(n)[3]));
      if (maxY > (pg.h || 1.6) - 0.05) { pg.h = padA4Up(maxY + 0.05); this.layout(); }
    }
    this.relink();
    this.bbs = null;
    this.saveSoon();
    this.selectItem(root);
    if (pg.inf) this.growInf();
  },
  // una nuova mappa: un nodo centrale dove stai guardando (su una tela infinita)
  newMap() {
    let pg = this.pg();
    const empty = !pg.strokes.length;
    if (empty && !pg.inf) { pg.inf = true; pg.ext = [-1.5, -1.5, 2.5, 3]; this.layout(); this.home(); }
    else if (!empty && this === Pad) {
      this.data.pages.splice(this.page + 1, 0, { strokes: [], h: PAD_A4, inf: true, ext: [-1.5, -1.5, 2.5, 3] });
      this.page++;
      this.layout();
      this.home();
      pg = this.pg();
    }
    this.tool = 'shape';
    this.paintTools();
    const [sl, st] = this.scroll();
    const cx = (sl - (this.OX || 0) + (this.VW || this.W) / 2) / this.W, cy = (st - (this.OY || 0) + (this.VH || this.W) / 2) / this.W;
    const [w, h] = this.nodeSize().map(v => v * 1.15);
    const root = { k: 'shape', sh: this.shape && padClosed({ k: 'shape', sh: this.shape }) ? this.shape : 'round', id: uid(), c: this.color, w: this.sizeNow() * 1.3, f: 1, p: [[+(cx - w / 2).toFixed(4), +(cy - h / 2).toFixed(4), 0.5], [+(cx + w / 2).toFixed(4), +(cy + h / 2).toFixed(4), 0.5]] };
    pg.strokes.push(root);
    this.pushUndo({ type: 'add', page: this.page, s: root });
    this.saveSoon();
    this.selectItem(root);
    if (this.nodeInk() === 'key') this.textIn(root);
    else toast('Scrivi l’argomento nel nodo con la penna, poi tocca un ＋ per i rami');
  },
  // v4.74: con “a mano”, scrivere dentro un nodo lo allarga se serve; un tocco lo sceglie
  afterNodeInk(d) {
    const N = d.inkNode, s = d.s, pg = this.pg();
    if (!pg.strokes.includes(N)) return;
    const tiny = (d.maxX - d.minX) * this.W < 5 && (d.maxY - d.minY) * this.W < 5;
    if (tiny && !d.wasSel) {
      pg.strokes = pg.strokes.filter(x => x !== s);
      const u = this.undo[this.undo.length - 1];
      if (u && u.type === 'add' && u.s === s) this.undo.pop();
      this.selectItem(N);
      return;
    }
    // v4.79: una linea che esce dal nodo è un collegamento (verso un altro nodo o nel vuoto), non una scritta
    const L = this.inkLink(s, N, true);
    if (L) {
      const u = this.undo[this.undo.length - 1];
      if (u && u.type === 'add' && u.s === s) u.s = L;
      this.selectItem(N);
      return;
    }
    s.nd = N.id;
    this.lastInk = { n: N, t: Date.now() };
    const b = padBox(N), m = 0.014;
    const nb = [Math.min(b[0], d.minX - m), Math.min(b[1], d.minY - m), Math.max(b[2], d.maxX + m), Math.max(b[3], d.maxY + m)];
    if (nb.some((v, i) => Math.abs(v - b[i]) > 1e-4)) {
      const u = this.undo[this.undo.length - 1];
      if (u && u.type === 'add' && u.s === s) { this.undo.pop(); this.undo.push({ type: 'clear', page: this.page, strokes: d.snap0 }); }
      N.p = [[+nb[0].toFixed(4), +nb[1].toFixed(4), 0.5], [+nb[2].toFixed(4), +nb[3].toFixed(4), 0.5]];
      this.relink();
    }
    this.selectItem(N);
  },
  // le frecce attaccate ai nodi li seguono
  relink() {
    const list = this.pg().strokes;
    const byId = new Map(list.filter(padClosed).map(s => [s.id, s]));
    list.forEach(s => {
      if (!padConn(s) || (!s.a && !s.b)) return;
      const A = s.a && byId.get(s.a), B = s.b && byId.get(s.b);
      const ctr = n => { const b = padBox(n); return [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]; };
      if (A && B) { const p0 = padBorder(A, ctr(B)), p1 = padBorder(B, ctr(A)); s.p = [[+p0[0].toFixed(4), +p0[1].toFixed(4), 0.5], [+p1[0].toFixed(4), +p1[1].toFixed(4), 0.5]]; }
      else if (A) { const p0 = padBorder(A, s.p[1]); s.p[0] = [+p0[0].toFixed(4), +p0[1].toFixed(4), 0.5]; }
      else if (B) { const p1 = padBorder(B, s.p[0]); s.p[1] = [+p1[0].toFixed(4), +p1[1].toFixed(4), 0.5]; }
    });
    this.bbs = null;
    this.syncLabels();
  },
  // prima di spostare: le frecce scelte da sole si staccano dai nodi che restano fermi
  detachSel() {
    const ids = new Set(this.sel.filter(padClosed).map(s => s.id));
    this.sel.forEach(s => {
      if (s.nd && !ids.has(s.nd)) delete s.nd;
      if (!padConn(s)) return; if (s.a && !ids.has(s.a)) delete s.a; if (s.b && !ids.has(s.b)) delete s.b;
    });
  },
  endShape(d) {
    const pg = this.pg(), s = d.shape;
    const closed = padClosed(s);
    if (!d.moved) {
      pg.strokes = pg.strokes.filter(x => x !== s);
      const hit = this.hitItem(d.pt0);
      if (hit && (padClosed(hit) || hit.k === 'text' || padConn(hit))) { this.selectItem(hit); return; }
      // v4.74: un tocco a vuoto con qualcosa di scelto toglie solo la scelta (niente nodi per sbaglio)
      if (!closed || d.hadSel) { this.selectItem(null); return; }
      // un tocco: un nodo di misura normale, centrato dove hai toccato
      const [w, h] = this.nodeSize();
      s.p = [[+(d.pt0[0] - w / 2).toFixed(4), +(d.pt0[1] - h / 2).toFixed(4), 0.5], [+(d.pt0[0] + w / 2).toFixed(4), +(d.pt0[1] + h / 2).toFixed(4), 0.5]];
      pg.strokes.push(s);
    } else if (closed) {
      const b = padBox(s);
      if (b[2] - b[0] < 0.02 || b[3] - b[1] < 0.02) { pg.strokes = pg.strokes.filter(x => x !== s); this.redraw(); return; }
      s.p = [[b[0], b[1], 0.5], [b[2], b[3], 0.5]];
    } else {
      // linee e frecce: gli estremi dentro un nodo si agganciano
      const A = this.nodeNear(s.p[0]), B = this.nodeNear(s.p[1], A);
      if (A) s.a = A.id;
      if (B && B !== A) s.b = B.id;
      if (!s.b && Math.hypot(s.p[1][0] - s.p[0][0], s.p[1][1] - s.p[0][1]) * this.W < 10) { pg.strokes = pg.strokes.filter(x => x !== s); this.redraw(); return; }
      this.relink();
      if (s.a || s.b) this.flash(s);
    }
    this.pushUndo({ type: 'add', page: this.page, s });
    this.saveSoon();
    if (closed) this.selectItem(s); else this.redraw();
  },
  // riconosce la forma chiusa disegnata a mano (tenendo ferma la penna alla fine)
  shapeFrom(s) {
    const pts = s.p;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, area = 0;
    pts.forEach((q, i) => { x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); const n = pts[(i + 1) % pts.length]; area += q[0] * n[1] - n[0] * q[1]; });
    const r = Math.abs(area / 2) / Math.max(1e-9, (x1 - x0) * (y1 - y0));
    s.k = 'shape'; s.sh = r > 0.86 ? 'rect' : r > 0.62 ? 'ell' : 'dia'; s.id = uid();
    s.p = [[+x0.toFixed(4), +y0.toFixed(4), 0.5], [+x1.toFixed(4), +y1.toFixed(4), 0.5]];
    if (this.fill) s.f = 1;
  },
  /* ---- testo ---- */
  measure(s) {
    const c = this.ctx, px = s.fs * this.W;
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.font = padFont(px);
    const lines = String(s.t || '').split('\n');
    const w = Math.max(px * 0.6, ...lines.map(l => c.measureText(l).width)) / this.W, h = lines.length * s.fs * 1.25;
    c.restore();
    return [w, h];
  },
  boxText(s, ax, ay) {
    const [w, h] = this.measure(s);
    s.p = s.al === 'c' ? [[+(ax - w / 2).toFixed(4), +(ay - h / 2).toFixed(4), 0.5], [+(ax + w / 2).toFixed(4), +(ay + h / 2).toFixed(4), 0.5]] : [[+ax.toFixed(4), +ay.toFixed(4), 0.5], [+(ax + w).toFixed(4), +(ay + h).toFixed(4), 0.5]];
    this.bbs = null;
  },
  textAt(pt) {
    const hit = this.hitItem(pt);
    if (hit && hit.k === 'text') { this.editText(hit); return; }
    // v4.75: un tocco sulla freccia: la sua scritta
    const arr = !this.nodeAt(pt) && this.arrowNear(pt, 14);
    if (arr) { this.textOnArrow(arr); return; }
    const host = this.nodeAt(pt);
    if (host) { this.textIn(host); return; }
    const s = { k: 'text', id: uid(), c: this.color, fs: 0.034, t: '', al: 'l', w: 0, p: [[pt[0], pt[1], 0.5], [pt[0], pt[1], 0.5]] };
    this.pg().strokes.push(s);
    this.editText(s, true);
  },
  // il testo dentro un nodo: quello che c’è già, oppure uno nuovo al centro
  textIn(host) {
    const b = padBox(host);
    const old = this.pg().strokes.find(o => o.k === 'text' && o.in === host.id);
    if (old) { this.editText(old); return; }
    const s = { k: 'text', id: uid(), c: host.c, fs: 0.034, t: '', al: 'c', in: host.id, w: 0, p: [[(b[0] + b[2]) / 2, (b[1] + b[3]) / 2, 0.5], [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2, 0.5]] };
    this.pg().strokes.push(s);
    this.editText(s, true);
  },
  editText(s, isNew = false) {
    if (this.ted) this.ted.commit();
    const view = $('.pad-view', this.el);
    const before = isNew ? null : this.snap();
    const b0 = padBox(s);
    const ax = s.al === 'c' ? (b0[0] + b0[2]) / 2 : b0[0], ay = s.al === 'c' ? (b0[1] + b0[3]) / 2 : b0[1];
    const ta = document.createElement('textarea');
    ta.className = 'pad-ted';
    ta.value = s.t || '';
    ta.spellcheck = false;
    ta.setAttribute('aria-label', 'Testo');
    view.append(ta);
    this.sel = null; this.selBox = null;
    const place = () => {
      const W = this.W, px = s.fs * W;
      s.t = ta.value;
      const [w, h] = this.measure(s);
      const pw = Math.max(w * W, px * 3) + px, ph = h * W + 4;
      const [sl, st] = this.scroll();
      ta.style.font = padFont(px);
      ta.style.lineHeight = `${px * 1.25}px`;
      ta.style.color = this.inkColor(s.c);
      ta.style.textAlign = s.al === 'c' ? 'center' : 'left';
      ta.style.width = `${pw}px`; ta.style.height = `${ph}px`;
      ta.style.left = `${(s.al === 'c' ? ax * W - pw / 2 : ax * W - 2) + this.OX - sl}px`;
      ta.style.top = `${(s.al === 'c' ? ay * W - (h * W) / 2 : ay * W) + this.OY - st - 2}px`;
    };
    let done = false;
    let fitPre = null;
    const commit = () => {
      if (done) return;
      done = true;
      this.ted = null;
      s.t = ta.value.replace(/\s+$/, '');
      // nei nodi le righe lunghe vanno a capo da sole (circa 22 caratteri)
      if (s.in) s.t = s.t.split('\n').map(l => { const out = []; let cur = ''; l.split(' ').forEach(w => { if (cur && (cur + ' ' + w).length > 22) { out.push(cur); cur = w; } else cur = cur ? `${cur} ${w}` : w; }); out.push(cur); return out.join('\n'); }).join('\n');
      ta.remove();
      const pg = this.pg();
      if (!s.t.trim()) pg.strokes = pg.strokes.filter(x => x !== s);
      else {
        this.boxText(s, ax, ay);
        if (s.on) {
          const a = pg.strokes.find(o => padConn(o) && o.id === s.on);
          if (a) {
            this.attachLabel(s, a);
            const pre = isNew ? this.snap().filter(x => x.id !== s.id) : null;
            if (this.fitArrow(a) && isNew) fitPre = pre;
          }
        }
        // il nodo si allarga se il testo non ci sta
        const host = s.in && pg.strokes.find(o => padClosed(o) && o.id === s.in);
        if (host) {
          const hb = padBox(host), [w, h] = [s.p[1][0] - s.p[0][0], s.p[1][1] - s.p[0][1]];
          const k = host.sh === 'ell' || host.sh === 'dia' ? 1.45 : 1;
          const nw = Math.max(hb[2] - hb[0], w * k + 0.05), nh = Math.max(hb[3] - hb[1], h * k + 0.04);
          // si allarga dal lato opposto al nodo da cui arriva la freccia, così non gli finisce sopra
          const inc = pg.strokes.find(o => padConn(o) && o.b === host.id && o.a);
          const par = inc && pg.strokes.find(o => padClosed(o) && o.id === inc.a);
          const pb = par ? padBox(par) : null;
          let x0 = (hb[0] + hb[2]) / 2 - nw / 2, y0 = (hb[1] + hb[3]) / 2 - nh / 2;
          if (pb && pb[2] <= hb[0] + 0.001) x0 = hb[0];
          else if (pb && pb[0] >= hb[2] - 0.001) x0 = hb[2] - nw;
          if (pb && pb[3] <= hb[1] + 0.001) y0 = hb[1];
          else if (pb && pb[1] >= hb[3] - 0.001) y0 = hb[3] - nh;
          host.p = [[+x0.toFixed(4), +y0.toFixed(4), 0.5], [+(x0 + nw).toFixed(4), +(y0 + nh).toFixed(4), 0.5]];
          this.boxText(s, x0 + nw / 2, y0 + nh / 2);
          // v4.78: e si stringe, se il testo è corto
          if (this.nodeFitOn() && s.t.trim()) this.fitNode(host);
          this.relink();
        }
      }
      if (fitPre) this.pushUndo({ type: 'clear', page: this.page, strokes: fitPre });
      else if (isNew) { if (s.t.trim()) this.pushUndo({ type: 'add', page: this.page, s }); } else this.pushUndo({ type: 'clear', page: this.page, strokes: before });
      this.bbs = null;
      this.redraw();
      this.saveSoon();
    };
    this.ted = { commit, ta, s, place };
    ta.addEventListener('input', place);
    ta.addEventListener('blur', commit);
    ta.addEventListener('keydown', e => {
      e.stopPropagation();
      if (e.key === 'Escape' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey))) { e.preventDefault(); ta.blur(); return; }
      // v4.74: nei nodi, come in XMind: Invio = un ramo fratello, Tab = un sotto-ramo, Maiusc+Invio = a capo
      if (s.in && !e.isComposing && ((e.key === 'Enter' && !e.shiftKey) || (e.key === 'Tab' && !e.shiftKey))) {
        e.preventDefault();
        const host = this.pg().strokes.find(o => padClosed(o) && o.id === s.in);
        const kind = e.key === 'Tab' ? 'child' : 'sib';
        const empty = !ta.value.trim();
        ta.blur();
        if (host && !empty) setTimeout(() => this.branchFromText(host, kind), 0);
      }
    });
    ta.enterKeyHint = s.in ? 'next' : 'enter';
    ta.addEventListener('pointerdown', e => e.stopPropagation());
    place();
    this.redraw();
    setTimeout(() => { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }, 30);
  },
  /* ---- un ramo: un nodo nuovo collegato a quello scelto ----
     v4.74: in quattro direzioni (r, l, b, t), oppure dove lo lasci trascinando un ＋ */
  addBranch(n, dir = '', at = null) {
    const pg = this.pg();
    this.pushUndo({ type: 'clear', page: this.page, strokes: this.snap() });
    const b = padBox(n), [w, h] = this.nodeSize(), gx = 0.09, gy = 0.07, gap = 0.025;
    if (!dir) { const par = this.treeParent(n); dir = par ? this.dirOf(n, par) : 'r'; }
    // sul foglio A4 i rami restano nel foglio
    if (!pg.inf && !at) {
      if (dir === 'r' && b[2] + gx + w > 1) dir = b[0] - gx - w >= 0 ? 'l' : 'b';
      else if (dir === 'l' && b[0] - gx - w < 0) dir = b[2] + gx + w <= 1 ? 'r' : 'b';
      else if (dir === 't' && b[1] - gy - h < 0) dir = 'b';
    }
    let x0, y0;
    if (at) { x0 = at[0] - w / 2; y0 = at[1] - h / 2; }
    else {
      const sibs = this.treeKids(n).filter(k => this.dirOf(k, n) === dir);
      const cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2;
      if (dir === 'r' || dir === 'l') {
        x0 = dir === 'r' ? b[2] + gx : b[0] - gx - w;
        y0 = sibs.length ? Math.max(...sibs.map(k => padBox(k)[3])) + gap : cy - h / 2;
      } else {
        y0 = dir === 'b' ? b[3] + gy : b[1] - gy - h;
        x0 = sibs.length ? Math.max(...sibs.map(k => padBox(k)[2])) + gap : cx - w / 2;
      }
      [x0, y0] = this.freeSpot(x0, y0, w, h, dir, n);
    }
    if (!pg.inf) { x0 = Math.max(0.005, Math.min(1 - w - 0.005, x0)); y0 = Math.max(0.005, y0); }
    const col = this.branchColor(n);
    const node = { k: 'shape', sh: padClosed({ k: 'shape', sh: n.sh }) ? n.sh : 'round', id: uid(), c: col, w: n.w, p: [[+x0.toFixed(4), +y0.toFixed(4), 0.5], [+(x0 + w).toFixed(4), +(y0 + h).toFixed(4), 0.5]] };
    if (n.f) node.f = 1;
    const arrow = { k: 'shape', sh: 'arrow', id: uid(), c: col, w: n.w, a: n.id, b: node.id, t: 1, p: [[b[2], b[1], 0.5], [x0, y0, 0.5]] };
    pg.strokes.push(node, arrow);
    this.relink();
    if (!pg.inf && y0 + h > (pg.h || 1.6) - 0.05) { pg.h = padA4Up(y0 + h + 0.05); this.layout(); }
    // il nodo nuovo in vista
    const body = $('.pad-body', this.el);
    const sx0 = x0 * this.W + this.OX, sy0 = y0 * this.W + this.OY, sx = (x0 + w) * this.W + this.OX, sy = (y0 + h) * this.W + this.OY;
    if (sx > body.scrollLeft + body.clientWidth - 20) body.scrollLeft = sx - body.clientWidth + 60;
    if (sx0 < body.scrollLeft + 20) body.scrollLeft = Math.max(0, sx0 - 60);
    if (sy > body.scrollTop + body.clientHeight - 20) body.scrollTop = sy - body.clientHeight + 60;
    if (sy0 < body.scrollTop + 20) body.scrollTop = Math.max(0, sy0 - 60);
    this.growInf();
    this.saveSoon();
    this.selectItem(node);
    if (this.nodeInk() === 'key') this.textIn(node);
  },
  // Invio scrivendo in un nodo: un ramo fratello (stesso genitore); Tab: un sotto-ramo
  branchFromText(host, kind) {
    const pg = this.pg();
    if (!pg.strokes.includes(host)) return;
    if (kind === 'child') { this.addBranch(host); return; }
    const par = this.treeParent(host);
    if (par) this.addBranch(par, this.dirOf(host, par));
    else this.addBranch(host);
  },
  hideSelBar() { if (this.selBar) this.selBar.hidden = true; },
  paintSelBar() {
    const sel = this.sel;
    if (!sel || !sel.length || !this.selBox || (this.drawing && (this.drawing.move || this.drawing.resize || this.drawing.branch))) { this.hideSelBar(); return; }
    if (!this.selBar) {
      const el = document.createElement('div');
      el.className = 'pad-selbar';
      el.setAttribute('role', 'toolbar');
      el.setAttribute('aria-label', 'Selezione');
      el.addEventListener('pointerdown', e => e.stopPropagation());
      el.addEventListener('click', e => {
        const b = e.target.closest('[data-sb]');
        if (!b || !this.sel) return;
        const node = padClosed(this.sel[0]) ? this.sel[0] : null;
        const k = b.dataset.sb;
        if (k === 'branch' && node) this.addBranch(node);
        else if (k === 'tidy' && node) this.tidy(node);
        else if (k === 'fit' && node) this.fitTree(node);
        else if (k === 'ord' && node) {
          this.pushUndo({ type: 'clear', page: this.page, strokes: this.snap(), keepSel: true });
          if (node.ord) delete node.ord; else node.ord = 1;
          this.saveSoon();
          this.redraw();
          toast(node.ord ? 'Nella ricostruzione i rami di questo nodo vanno in ordine' : 'Nella ricostruzione l’ordine dei rami di questo nodo non conta');
        }
        else if (k === 'alabel' && padConn(this.sel[0])) this.textOnArrow(this.sel[0]);
        else if ((k === 'exc' || k === 'inh') && padConn(this.sel[0])) this.arrowKind(this.sel[0], k);
        else if (k === 'flip' && padConn(this.sel[0])) this.flipArrow(this.sel[0]);
        else if (k === 'attach') this.attachSelToArrow();
        else if (k === 'text') { if (node) this.textIn(node); else if (this.sel[0].k === 'text') this.editText(this.sel[0]); }
        else if (k === 'fill') { this.pushUndo({ type: 'clear', page: this.page, strokes: this.snap() }); const on = !this.sel.filter(padClosed).every(s => s.f); this.sel.filter(padClosed).forEach(s => { if (on) s.f = 1; else delete s.f; }); this.redraw(); this.saveSoon(); }
        else if (k === 'card') this.selToCard();
        else if (k === 'tosec') this.selToSection();
        else if (k === 'col' && b.dataset.c) this.restyleSel({ c: b.dataset.c });
        else if (k === 'dup') this.act('dup');
        else if (k === 'del') this.act('clear');
      });
      $('.pad-view', this.el).append(el);
      this.selBar = el;
    }
    const node = padClosed(sel[0]) ? sel[0] : null;
    const hasKids = node && this.selNode() === node && (this.treeKids(node).length || this.looseNear(node));
    const oneArrow = sel.length === 1 && padConn(sel[0]);
    const canAttach = sel.length > 1 && sel.filter(padConn).length === 1 && sel.some(o => !padConn(o) && !padClosed(o) && !o.on);
    const ak = oneArrow ? sel[0].kind || '' : '';
    const html = `${oneArrow ? `<button type="button" data-sb="alabel" title="Scrivi sulla freccia con la tastiera${this.nodeInk() === 'hand' ? '; oppure scrivi a mano lì vicino' : ''}">Aa Scritta</button><button type="button" class="sb-exc" data-sb="exc" aria-pressed="${ak === 'exc'}" title="Eccitatoria: verde, con il +">＋</button><button type="button" class="sb-inh" data-sb="inh" aria-pressed="${ak === 'inh'}" title="Inibitoria: rossa, con il − e la punta piatta">⊣</button><button type="button" data-sb="flip" title="Inverti il verso della freccia">⇄</button>` : ''}${canAttach ? '<button type="button" data-sb="attach" title="La scritta resta attaccata alla freccia e la segue">🔗 Attacca alla freccia</button>' : ''}${node ? '<button type="button" data-sb="branch" title="Aggiungi un nodo collegato a questo (o tocca uno dei ＋ attorno al nodo)">＋ Ramo</button>' : ''}${node || (sel.length === 1 && sel[0].k === 'text') ? '<button type="button" data-sb="text" title="Scrivi nel nodo con la tastiera">Aa</button>' : ''}${node && this.selNode() === node ? `<button type="button" data-sb="fit" title="${this.treeKids(node).length ? 'Le caselle di questo nodo e dei suoi rami si adattano alla scritta' : 'La casella si adatta alla scritta'}">⊡ Adatta</button>` : ''}${hasKids ? '<button type="button" data-sb="tidy" title="Riordina i rami di questo nodo in colonne">⇶ Riordina</button>' : ''}${hasKids && node ? `<button type="button" data-sb="ord" aria-pressed="${!!node.ord}" title="${node.ord ? 'Nella ricostruzione i rami di questo nodo vanno nell’ordine giusto (dall’alto in basso, o da sinistra a destra). Tocca per renderlo libero' : 'Nella ricostruzione l’ordine dei rami di questo nodo non conta. Tocca se invece conta (es. tappe in sequenza)'}">${node.ord ? '🔢 In ordine' : '🔀 Ordine libero'}</button>` : ''}${sel.some(padClosed) ? '<button type="button" data-sb="fill" title="Riempi o svuota la forma">◐</button>' : ''}${node || oneArrow ? `<span class="sb-cols" role="group" aria-label="Colore">${PAD_COLORS.map(([c, l]) => `<button type="button" class="sb-c" data-sb="col" data-c="${c}" title="${l}" aria-label="${l}" style="--c:${c === 'ink' ? 'var(--text)' : c}"></button>`).join('')}</span>` : ''}${/^#\/sec\//.test(location.hash) ? `<button type="button" data-sb="tosec" title="${this.selNode() && this.treeKids(this.selNode()).length ? 'Metti questo nodo con tutti i suoi rami nella sezione, già ritagliato' : 'Metti nella sezione solo quello che hai scelto, già ritagliato'}">📄 Alla sezione</button>` : ''}<button type="button" data-sb="card" title="Crea una flashcard da questa selezione">🃏 Flashcard</button><button type="button" data-sb="dup" title="Duplica">⧉</button><button type="button" data-sb="del" title="Elimina">🗑</button>`;
    if (this.selBar.dataset.h !== html) { this.selBar.innerHTML = html; this.selBar.dataset.h = html; }
    this.selBar.hidden = false;
    const [bx, by, bw, bh] = this.selBox;
    const [sl, st] = this.scroll();
    const w = this.selBar.offsetWidth || 180;
    const x = Math.max(4, Math.min(this.VW - w - 4, bx + this.OX - sl + bw / 2 - w / 2));
    // con una freccia scelta la barra sta più lontana: lo spazio vicino alla freccia serve per scriverci
    const hOff = this.nodeHandles && this.nodeHandles.n === sel[0] ? 26 : (sel.length === 1 && padConn(sel[0]) ? 70 : 0);
    let y = by + this.OY - st - 42 - hOff;
    if (y < 4) y = Math.min(this.VH - 42, by + this.OY - st + bh + 8 + hOff);
    this.selBar.style.left = `${x}px`; this.selBar.style.top = `${y}px`;
  },
  // v4.07: trasforma i tratti selezionati dal lazo in una nuova flashcard
  async selToCard() {
    if (!this.sel || !this.sel.length) return;
    const secM = location.hash.match(/^#\/sec\/([^/]+)/);
    const nbM = location.hash.match(/^#\/(?:nb|deck)\/([^/]+)/);
    const sec = secM ? secById(secM[1]) : null;
    const nbId = sec ? sec.notebookId : (nbM && nbById(nbM[1]) ? nbM[1] : (state.notebooks.find(n => !n.kind)?.id || state.notebooks[0]?.id));
    if (!nbId) { toast('Crea prima un notebook per salvare la flashcard', 'err'); return; }
    const cv = padExportSelection(this.sel);
    if (!cv) return;
    try {
      const im = await saveImage(await canvasToImage(cv, 0.9), nbId);
      const card = await openCardSheet({ back: imageMd(im.id, 'Appunti a mano'), sectionId: sec ? sec.id : null, notebookId: nbId, heading: 'Flashcard dal blocco note' });
      if (!card) await removeOrphanImages([im.id]);
    } catch (err) { toast(err.message || 'Non riesco a creare l’immagine', 'err'); }
  },
  // v4.76: solo la parte scelta (col lazo, o un nodo con tutti i suoi rami) va nella sezione, già ritagliata
  selItemsForExport() {
    const n = this.selNode();
    if (!n) return this.sel || [];
    const pg = this.pg();
    const nodes = [n, ...this.subtree(n)];
    const ids = new Set(nodes.map(x => x.id));
    const set = new Set();
    const own = this.inkOwners(pg);
    nodes.forEach(x => { set.add(x); this.contentsOf(x, own).forEach(o => set.add(o)); });
    pg.strokes.forEach(o => { if (padConn(o) && ids.has(o.a) && ids.has(o.b)) set.add(o); });
    const arrows = new Set([...set].filter(padConn).map(o => o.id));
    pg.strokes.forEach(o => { if (o.on && arrows.has(o.on)) set.add(o); });
    return pg.strokes.filter(o => set.has(o));
  },
  async selToSection() {
    const m = location.hash.match(/^#\/sec\/([^/]+)/);
    const sec = m && secById(m[1]);
    if (!sec) { toast('Apri prima la sezione in cui metterla (il blocco note resta aperto accanto)', 'err'); return; }
    const items = this.selItemsForExport();
    if (!items.length) return;
    const cv = padExportSelection(items);
    if (!cv) return;
    const target = await pickParagraphForImage(sec, { defaultHeading: 'Appunti a mano' });
    if (!target) return;
    try {
      const im = await saveImage(await canvasToImage(cv, 0.92), sec.notebookId);
      const place = await insertImagesAtParagraph(sec, target, [imageMd(im.id, `Appunti a mano, ${new Date().toLocaleDateString('it-IT')}`)]);
      toast(`Messa in “${sec.title}”${place ? ` › ${place}` : ''}: solo la parte scelta`);
      if (/\/(read|edit)$/.test(location.hash)) route();
    } catch (err) { toast(err.message || 'Non riesco a creare l’immagine', 'err'); }
  },
  /* ---- v5.10: 🔢 dove l’ordine dei rami conta, e la correzione della ricostruzione ---- */
  drawOrdBadges() {
    const pg = this.pg(), c = this.ctx, W = this.W;
    pg.strokes.forEach(n => {
      if (!padClosed(n) || !n.ord) return;
      const b = padBox(n).map(v => v * W);
      c.save();
      c.font = '700 11px system-ui, sans-serif';
      const txt = '1·2·3', tw = c.measureText(txt).width + 10;
      const x = b[2] - tw + 4, y = b[1] - 9;
      c.fillStyle = this.accentColor(); c.globalAlpha = 0.92;
      if (c.roundRect) { c.beginPath(); c.roundRect(x, y, tw, 16, 8); c.fill(); } else c.fillRect(x, y, tw, 16);
      c.globalAlpha = 1; c.fillStyle = this.paperBg || '#fff'; c.textBaseline = 'middle'; c.textAlign = 'center';
      c.fillText(txt, x + tw / 2, y + 8.5);
      c.restore();
    });
  },
  // testo “normalizzato” per confrontare: minuscole, senza accenti né punteggiatura
  gradeNorm(t) { return foldAccents(String(t || '')).replace(/[^a-z0-9]+/g, ' ').trim(); },
  // quanto si somigliano due scritte (0–1): parole in comune, più un aiuto per gli errori di battitura
  gradeSim(a, b) {
    const A = this.gradeNorm(a), B = this.gradeNorm(b);
    if (!A || !B) return 0;
    if (A === B) return 1;
    const wa = A.split(' '), wb = B.split(' ');
    const close = (x, y) => x === y || (x.length > 3 && y.length > 3 && (x.startsWith(y) || y.startsWith(x))) || (x.length > 4 && y.length > 4 && editDist(x, y, 3) <= (Math.max(x.length, y.length) > 8 ? 2 : 1));
    let hit = 0;
    const used = new Set();
    wa.forEach(x => { const k = wb.findIndex((y, i) => !used.has(i) && close(x, y)); if (k >= 0) { used.add(k); hit++; } });
    return (2 * hit) / (wa.length + wb.length);
  },
  // il testo originale di ogni nodo da ricostruire: scritto con la tastiera e/o letto dall’AI
  async gradeRebuild() {
    const q = this.quiz;
    if (!q || !q.build) return null;
    const pg = this.pg(), own = this.inkOwners(pg);
    const masks = (this.quizMasks || []).filter(m => m.n);
    if (!masks.length) return null;
    const byId = new Map(masks.map(m => [m.id, m]));
    // i tuoi tratti, nodo per nodo (anche quelli iniziati appena fuori dal bordo)
    const attBy = new Map();
    q.att.forEach(st => {
      let id = st.node;
      if (!id || !byId.has(id)) {
        const xs = st.p.map(p => p[0]), ys = st.p.map(p => p[1]);
        const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
        let best = null, bd = 0.05;
        masks.forEach(m => { const b = m.box, dx = Math.max(b[0] - cx, 0, cx - b[2]), dy = Math.max(b[1] - cy, 0, cy - b[3]), dd = Math.hypot(dx, dy); if (dd <= bd) { bd = dd; best = m; } });
        id = best && best.id;
      }
      if (!id) return;
      if (!attBy.has(id)) attBy.set(id, []);
      attBy.get(id).push(st);
    });
    // originali: tastiera + scritta a mano (letta una volta e tenuta in n.ocr)
    const origInk = masks.map(m => ({ m, ink: this.contentsOf(m.n, own).filter(o => o.k !== 'text' && o.k !== 'hl' && !o.on) }));
    const needOrig = origInk.filter(x => x.ink.length && !(x.m.n.ocr !== undefined && x.m.n.ocrN === x.ink.length));
    const attList = masks.filter(m => attBy.has(m.id));
    const groups = [...needOrig.map(x => x.ink), ...attList.map(m => attBy.get(m.id))];
    let texts = [];
    if (groups.length) texts = await this.ocrGroups(groups, (n, tot) => toast(`🔍 Correggo: leggo la scritta… ${n} di ${tot}`));
    needOrig.forEach((x, i) => { x.m.n.ocr = texts[i] || ''; x.m.n.ocrN = x.ink.length; });
    if (needOrig.length) this.saveSoon();
    const attText = new Map(attList.map((m, i) => [m.id, texts[needOrig.length + i] || '']));
    const origText = n => [this.contentsOf(n, own).filter(o => o.k === 'text').map(o => o.t.replace(/\s+/g, ' ')).join(' '), n.ocr || ''].join(' ').replace(/\s+/g, ' ').trim();
    // confronto per fratelli: dove l’ordine non conta, si cerca l’abbinamento migliore
    const res = new Map(); // id posizione → { mark: 'ok'|'part'|'no'|'empty', you, orig }
    const pos = n => { const b = padBox(n); return [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]; };
    const sortKids = (P, kids) => {
      const pc = pos(P);
      return kids.slice().sort((a, b) => { const pa = pos(a), pb = pos(b); const horiz = Math.abs(pa[1] - pb[1]) < 0.02 && Math.abs(pa[1] - pc[1]) > 0.04; return horiz ? pa[0] - pb[0] : pa[1] - pb[1] || pa[0] - pb[0]; });
    };
    const grade = (sim, you) => (!you ? 'empty' : sim >= 0.72 ? 'ok' : sim >= 0.4 ? 'part' : 'no');
    const walk = (posParent, origParent) => {
      const posKids = sortKids(posParent, this.treeKids(posParent)).filter(k => byId.has(k.id));
      const origKids = sortKids(origParent, this.treeKids(origParent)).filter(k => byId.has(k.id));
      const ordered = !!origParent.ord;
      const pairs = [];
      if (ordered) posKids.forEach((k, i) => pairs.push([k, origKids[i] || null]));
      else {
        // abbinamento: prima le coppie più simili
        const cand = [];
        posKids.forEach(k => origKids.forEach(o => cand.push([this.gradeSim(attText.get(k.id) || '', origText(o)), k, o])));
        cand.sort((a, b) => b[0] - a[0]);
        const usedP = new Set(), usedO = new Set();
        cand.forEach(([sim, k, o]) => { if (sim <= 0 || usedP.has(k) || usedO.has(o)) return; usedP.add(k); usedO.add(o); pairs.push([k, o]); });
        // chi resta: con lo stesso posto (stessa forma della mappa)
        posKids.forEach(k => { if (usedP.has(k)) return; const o = origKids.find(x => !usedO.has(x) && x === k) || origKids.find(x => !usedO.has(x)) || null; if (o) usedO.add(o); pairs.push([k, o]); });
      }
      pairs.forEach(([k, o]) => {
        const you = attText.get(k.id) || '';
        const orig = o ? origText(o) : '';
        const sim = o ? this.gradeSim(you, orig) : 0;
        res.set(k.id, { mark: grade(sim, you), you, orig, moved: !!(o && o !== k), sim });
        // i rami sotto: si confrontano con quelli dell’originale abbinato
        if (o) walk(k, o);
      });
    };
    const roots = pg.strokes.filter(n => padClosed(n) && !this.treeParent(n));
    roots.forEach(r => walk(r, r));
    // nodi da ricostruire fuori dall’albero (senza frecce): confronto diretto
    masks.forEach(m => { if (!res.has(m.id)) { const you = attText.get(m.id) || '', orig = origText(m.n), sim = this.gradeSim(you, orig); res.set(m.id, { mark: grade(sim, you), you, orig, moved: false, sim }); } });
    return res;
  },
  drawGrades() {
    const q = this.quiz;
    if (!q || !q.build || q.phase !== 'cmp' || !q.grades) return;
    const c = this.ctx, W = this.W;
    const col = { ok: '#16a34a', part: '#f59e0b', no: '#dc2626', empty: '#94a3b8' };
    const sym = { ok: '✓', part: '≈', no: '✗', empty: '–' };
    q.grades.forEach((g, id) => {
      const n = this.pg().strokes.find(o => o.id === id);
      if (!n) return;
      const b = padBox(n).map(v => v * W);
      c.save();
      c.strokeStyle = col[g.mark]; c.lineWidth = 3; c.globalAlpha = 0.9;
      if (c.roundRect) { c.beginPath(); c.roundRect(b[0] - 4, b[1] - 4, b[2] - b[0] + 8, b[3] - b[1] + 8, 9); c.stroke(); } else c.strokeRect(b[0] - 4, b[1] - 4, b[2] - b[0] + 8, b[3] - b[1] + 8);
      c.fillStyle = col[g.mark]; c.globalAlpha = 1;
      c.beginPath(); c.arc(b[0] - 2, b[1] - 2, 10, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#fff'; c.font = '800 12px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(sym[g.mark], b[0] - 2, b[1] - 1.5);
      c.restore();
    });
  },
  showGrades() {
    const q = this.quiz;
    if (!q || !q.grades) return;
    const rows = [...q.grades.entries()].map(([id, g]) => ({ id, ...g }));
    const k = m => rows.filter(r => r.mark === m).length;
    const tot = rows.length, pts = rows.reduce((a, r) => a + (r.mark === 'ok' ? 1 : r.mark === 'part' ? 0.5 : 0), 0);
    const lab = { ok: '✓ giusto', part: '≈ in parte', no: '✗ diverso', empty: '– non scritto' };
    openSheet(`
      <h2>🔍 Correzione della ricostruzione</h2>
      <p class="sheet-sub">${Math.round((pts / (tot || 1)) * 100)}% · ✓ ${k('ok')} · ≈ ${k('part')} · ✗ ${k('no')} · – ${k('empty')} su ${tot} nodi. Dove l’ordine non conta, un ramo giusto scritto in un altro posto vale lo stesso (segnato con ↔).</p>
      <ul class="pad-grades">${rows.sort((a, b) => ['no', 'part', 'empty', 'ok'].indexOf(a.mark) - ['no', 'part', 'empty', 'ok'].indexOf(b.mark)).map(r => `<li class="pg-${r.mark}"><span class="pg-m">${lab[r.mark]}${r.moved && r.mark !== 'empty' ? ' ↔' : ''}</span><span class="pg-y">Tu: ${esc(r.you || '—')}</span><span class="pg-o">Era: ${esc(r.orig || '—')}</span></li>`).join('')}</ul>
      <p class="hint">La scritta a mano la legge l’AI: se ha letto male una parola, guarda l’originale sulla mappa (un tocco su un nodo mostra solo il tuo tentativo).</p>
      <div class="modal-actions"><button class="btn primary" type="button" data-gr="ok">Chiudi</button></div>`, { label: 'Correzione' }).el.addEventListener('click', e => { if (e.target.closest('[data-gr]')) $('#modalRoot').innerHTML = ''; });
  },
  /* ---- v5.10: la scritta a mano diventa testo nei nodi (Aa In testo, e in automatico) ---- */
  nodeAuto() { return this.prefs().nodeInk === 'auto'; },
  OCR_SYS: 'Ricevi dei ritagli di appunti scritti a mano in italiano da una studentessa di medicina: ogni ritaglio è il contenuto di un nodo (o la scritta su una freccia) di una mappa concettuale. Trascrivi ogni ritaglio esattamente com’è scritto: stesse parole, stesse abbreviazioni (es. AFF, EFF, Funz, controLAT), numeri, simboli e frecce (usa → ). Correggi solo la grafia dei termini medici e anatomici quando è chiara l’intenzione. Non aggiungere spiegazioni. Se un ritaglio è illeggibile scrivi "". Rispondi SOLO con un oggetto JSON: {"1": "testo del primo ritaglio", "2": "...", ...} con le chiavi nello stesso ordine dei ritagli.',
  // legge con l’AI una lista di gruppi di tratti: restituisce un testo per gruppo
  async ocrGroups(groups, onStep = () => {}) {
    const out = new Array(groups.length).fill('');
    for (let i = 0; i < groups.length; i += 20) {
      const chunk = groups.slice(i, i + 20);
      const imgs = chunk.map(g => this.ocrCrop(g));
      const idx = imgs.map((d, k) => (d ? k : -1)).filter(k => k >= 0);
      if (!idx.length) continue;
      onStep(Math.min(groups.length, i + chunk.length), groups.length);
      const r = await AI.generate({ system: this.OCR_SYS, text: `Ecco ${idx.length} ritagli, in ordine (dal 1 al ${idx.length}). Trascrivili.`, images: idx.map(k => ({ mime: 'image/jpeg', data: imgs[k] })), json: true, maxTokens: 6000, timeoutMs: 120000 });
      const m = String(r.text || '').match(/\{[\s\S]*\}/);
      let j = {};
      try { j = m ? JSON.parse(m[0]) : {}; } catch { j = {}; }
      idx.forEach((k, n) => { out[i + k] = String(j[String(n + 1)] ?? j[n + 1] ?? '').replace(/\s+/g, ' ').trim(); });
    }
    return out;
  },
  wrapNodeText(t) { return String(t || '').split('\n').map(l => { const o = []; let cur = ''; l.split(' ').forEach(w => { if (cur && (cur + ' ' + w).length > 22) { o.push(cur); cur = w; } else cur = cur ? `${cur} ${w}` : w; }); o.push(cur); return o.join('\n'); }).join('\n'); },
  // scrive un testo nel nodo (dopo quello che c’è già) e adatta la casella
  setNodeText(host, txt, pg = this.pg()) {
    let s = pg.strokes.find(o => o.k === 'text' && o.in === host.id);
    const plain = (s ? `${s.t.replace(/\n/g, ' ')} ${txt}` : txt).replace(/\s+/g, ' ').trim();
    if (!s) { s = { k: 'text', id: uid(), c: host.c, fs: 0.034, t: '', al: 'c', in: host.id, w: 0, p: [[0, 0, 0.5], [0, 0, 0.5]] }; pg.strokes.push(s); }
    s.t = this.wrapNodeText(plain);
    const hb = padBox(host), [w, h] = this.measure(s);
    const k = host.sh === 'ell' || host.sh === 'dia' ? 1.45 : 1;
    const nw = Math.max(hb[2] - hb[0], w * k + 0.05), nh = Math.max(hb[3] - hb[1], h * k + 0.04);
    const cx = (hb[0] + hb[2]) / 2, cy = (hb[1] + hb[3]) / 2;
    host.p = [[+(cx - nw / 2).toFixed(4), +(cy - nh / 2).toFixed(4), 0.5], [+(cx + nw / 2).toFixed(4), +(cy + nh / 2).toFixed(4), 0.5]];
    this.boxText(s, cx, cy);
    if (this.nodeFitOn()) { this.fitNode(host); const b = padBox(host); this.boxText(s, (b[0] + b[2]) / 2, (b[1] + b[3]) / 2); }
    return s;
  },
  setArrowText(a, txt, pg = this.pg()) {
    const old = pg.strokes.find(o => o.k === 'text' && o.on === a.id);
    if (old) { old.t = `${old.t} ${txt}`.replace(/\s+/g, ' ').trim(); const c = this.itemCenter(old); this.boxText(old, old.al === 'c' ? c[0] : old.p[0][0], old.al === 'c' ? c[1] : old.p[0][1]); this.attachLabel(old, a); this.fitArrow(a); return old; }
    const m = this.arrowMid(a), ang = Math.atan2(a.p[1][1] - a.p[0][1], a.p[1][0] - a.p[0][0]);
    let nx = Math.sin(ang), ny = -Math.cos(ang);
    if (ny > 0.01 || (Math.abs(ny) <= 0.01 && nx < 0)) { nx = -nx; ny = -ny; }
    const fs = 0.026, vertical = Math.abs(nx) > 0.7;
    const ax = vertical ? m[0] + 0.018 : m[0] + nx * 0.028, ay = vertical ? m[1] - (fs * 1.25) / 2 : m[1] + ny * 0.028;
    const t = { k: 'text', id: uid(), c: a.c, fs, t: txt, al: vertical ? 'l' : 'c', w: 0, p: [[ax, ay, 0.5], [ax, ay, 0.5]] };
    pg.strokes.push(t);
    this.boxText(t, ax, ay);
    this.attachLabel(t, a);
    this.fitArrow(a);
    return t;
  },
  // targets: [{ it: nodo o freccia, ink: [tratti] }] → la scritta diventa testo; quello che non si legge resta a mano
  async inkToText(targets, { quiet = false } = {}) {
    const todo = targets.filter(t => t.ink && t.ink.length);
    if (!todo.length) { if (!quiet) toast('Non c’è scritta a mano da trasformare qui'); return 0; }
    if (!AI.ready()) { toast(`Per trasformare la scritta a mano in testo serve la chiave di ${AI.name()} (Impostazioni)`, 'err'); return 0; }
    const page = this.page, pg = this.pg();
    let texts;
    try { texts = await this.ocrGroups(todo.map(t => t.ink), (n, tot) => { if (!quiet) toast(`Aa Leggo la scritta a mano… ${n} di ${tot}`); }); }
    catch (err) { toast(err.message || 'Non riesco a leggere la scritta a mano', 'err'); return 0; }
    const snap = pg.strokes.map(x => ({ ...x, p: x.p.map(q => q.slice()) }));
    let n = 0, unread = 0;
    todo.forEach((t, i) => {
      const v = texts[i];
      // la scritta potrebbe essere stata cancellata o spostata nel frattempo
      const ink = t.ink.filter(o => pg.strokes.includes(o));
      if (!ink.length || !pg.strokes.includes(t.it)) return;
      if (!v) { unread++; return; }
      const gone = new Set(ink);
      pg.strokes = pg.strokes.filter(o => !gone.has(o));
      if (padClosed(t.it)) this.setNodeText(t.it, v, pg); else this.setArrowText(t.it, v, pg);
      delete t.it.ocr; delete t.it.ocrN;
      n++;
    });
    if (!n) { if (!quiet || unread) toast(unread ? 'Non riesco a leggere questa scritta: resta a mano' : 'Niente da trasformare'); return 0; }
    if (this.page === page) {
      this.pushUndo({ type: 'clear', page, strokes: snap });
      this.relink();
      this.bbs = null;
      this.redraw();
    }
    this.dirty = true;
    this.saveSoon();
    if (!quiet) toast(`${n} ${n === 1 ? 'scritta trasformata' : 'scritte trasformate'} in testo${unread ? ` (${unread} illeggibili restano a mano)` : ''}`, '', { label: 'Annulla', fn: () => this.act('undo') });
    return n;
  },
  // Aa In testo: il nodo scelto con i suoi rami, o tutta la pagina
  inkToTextNow() {
    const tg = this.ocrTargets().filter(t => t.ink.length);
    if (!tg.length) { toast(this.selNode() ? 'In questo nodo e nei suoi rami non c’è scritta a mano' : 'In questa pagina non c’è scritta a mano nei nodi o sulle frecce'); return; }
    this.inkToText(tg);
  },
  // modalità automatica: la scritta di un nodo diventa testo quando passi altrove o dopo una pausa
  autoQueue(host, stroke) {
    if (!this.nodeAuto() || !host || !stroke) return;
    if (!this.autoConv) this.autoConv = new Map();
    const cur = this.autoConv.get(host.id) || { it: host, ink: new Set(), t: 0, page: this.page };
    cur.ink.add(stroke);
    clearTimeout(cur.t);
    cur.t = setTimeout(() => this.autoFlush(null, host.id), 2600);
    this.autoConv.set(host.id, cur);
  },
  autoFlush(exceptId = null, onlyId = null) {
    if (!this.autoConv || !this.autoConv.size) return;
    const list = [];
    this.autoConv.forEach((v, id) => {
      if (id === exceptId || (onlyId && id !== onlyId)) return;
      clearTimeout(v.t);
      this.autoConv.delete(id);
      if (v.page === this.page) list.push({ it: v.it, ink: [...v.ink] });
    });
    if (list.length) this.inkToText(list, { quiet: true });
  },
  /* ---- v4.90: 🔤 Trascrivi: la scritta a mano dei nodi diventa testo (con Gemini o Claude) ---- */
  ocrCrop(items) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    items.forEach(o => o.p.forEach(q => { x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); }));
    if (!isFinite(x0)) return null;
    const pad = 0.012;
    x0 -= pad; y0 -= pad; x1 += pad; y1 += pad;
    const bw = x1 - x0, bh = y1 - y0;
    const W = Math.max(400, Math.min(2400, Math.round(700 / Math.max(bw, bh * 2))));
    const cv = document.createElement('canvas');
    cv.width = Math.max(40, Math.min(1400, Math.round(bw * W)));
    cv.height = Math.max(30, Math.min(700, Math.round(bh * W)));
    const c = cv.getContext('2d');
    c.fillStyle = '#fff'; c.fillRect(0, 0, cv.width, cv.height);
    c.translate(-x0 * W, -y0 * W);
    // inchiostro sempre nero su bianco, qualunque colore e tema
    items.forEach(o => { if (o.k === 'hl') return; if (o.k === 'text') padDrawItem(c, { ...o, c: '#111' }, W, '#111'); else padDrawPenStroke(c, { ...o, c: '#111' }, W, '#111', 1, true); });
    return cv.toDataURL('image/jpeg', 0.85).split(',')[1];
  },
  // i nodi (e le scritte sulle frecce) da leggere: quelli del nodo scelto e dei suoi rami, o tutta la pagina
  ocrTargets() {
    const pg = this.pg();
    const own = this.inkOwners(pg);
    const sel = this.selNode();
    const nodes = sel ? [sel, ...this.subtree(sel)] : pg.strokes.filter(padClosed);
    const ids = new Set(nodes.map(n => n.id));
    const out = [];
    nodes.forEach(n => {
      const cont = this.contentsOf(n, own);
      const ink = cont.filter(o => o.k !== 'text' && o.k !== 'hl');
      const typed = cont.filter(o => o.k === 'text').map(o => o.t).join(' ').trim();
      out.push({ it: n, ink, typed });
    });
    pg.strokes.filter(padConn).forEach(a => {
      if (sel && !(ids.has(a.a) && ids.has(a.b))) return;
      const labs = pg.strokes.filter(o => o.on === a.id);
      if (!labs.length) return;
      out.push({ it: a, ink: labs.filter(o => o.k !== 'text'), typed: labs.filter(o => o.k === 'text').map(o => o.t).join(' ').trim() });
    });
    return out;
  },
  async transcribe() {
    if (!AI.ready()) { toast(`Per trascrivere la scritta a mano serve la chiave di ${AI.name()} (Impostazioni)`, 'err'); return; }
    const all = this.ocrTargets();
    const todo = all.filter(t => t.ink.length && !(t.it.ocr && t.it.ocrN === t.ink.length));
    if (!all.some(t => t.ink.length || t.typed)) { toast('Non c’è niente da trascrivere in questa pagina'); return; }
    const SYS = 'Ricevi dei ritagli di appunti scritti a mano in italiano da una studentessa di medicina: ogni ritaglio è il contenuto di un nodo (o la scritta su una freccia) di una mappa concettuale. Trascrivi ogni ritaglio esattamente com’è scritto: stesse parole, stesse abbreviazioni (es. AFF, EFF, Funz, controLAT), numeri, simboli e frecce (usa → ). Correggi solo la grafia dei termini medici e anatomici quando è chiara l’intenzione. Non aggiungere spiegazioni. Se un ritaglio è illeggibile scrivi "". Rispondi SOLO con un oggetto JSON: {"1": "testo del primo ritaglio", "2": "...", ...} con le chiavi nello stesso ordine dei ritagli.';
    let done = 0;
    try {
      for (let i = 0; i < todo.length; i += 20) {
        const chunk = todo.slice(i, i + 20);
        const images = chunk.map(t => ({ mime: 'image/jpeg', data: this.ocrCrop(t.ink) })).filter(x => x.data);
        toast(`🔤 Leggo la scritta a mano… ${Math.min(todo.length, i + chunk.length)} di ${todo.length}`);
        const r = await AI.generate({ system: SYS, text: `Ecco ${chunk.length} ritagli, in ordine (dal 1 al ${chunk.length}). Trascrivili.`, images, json: true, maxTokens: 6000, timeoutMs: 120000 });
        const m = String(r.text || '').match(/\{[\s\S]*\}/);
        let j = {};
        try { j = m ? JSON.parse(m[0]) : {}; } catch { j = {}; }
        chunk.forEach((t, k) => {
          const v = String(j[String(k + 1)] ?? j[k + 1] ?? '').replace(/\s+/g, ' ').trim();
          t.it.ocr = v;
          t.it.ocrN = t.ink.length;
          done++;
        });
      }
    } catch (err) { toast(err.message || 'Non riesco a leggere la scritta a mano', 'err'); if (!done) return; }
    if (done) this.saveSoon();
    this.showTranscript();
  },
  // la mappa come elenco annidato: il nodo centrale, i rami e le scritte sulle frecce
  mapOutline() {
    const pg = this.pg();
    const own = this.inkOwners(pg);
    const label = n => {
      const typed = this.contentsOf(n, own).filter(o => o.k === 'text').map(o => o.t.replace(/\s+/g, ' ').trim()).filter(Boolean).join(' ');
      return [typed, n.ocr].filter(Boolean).join(' ').trim() || '…';
    };
    const arrowLabel = (p, k) => {
      const a = this.arrowBetween(p, k);
      if (!a) return '';
      const typed = pg.strokes.filter(o => o.on === a.id && o.k === 'text').map(o => o.t).join(' ').trim();
      return [typed, a.ocr].filter(Boolean).join(' ').trim();
    };
    const sel = this.selNode();
    const nodes = pg.strokes.filter(padClosed);
    const roots = sel ? [sel] : nodes.filter(n => !this.treeParent(n)).sort((a, b) => this.subtree(b).length - this.subtree(a).length || padBox(a)[1] - padBox(b)[1]);
    const seen = new Set();
    const lines = [];
    const walk = (n, depth, via) => {
      if (seen.has(n.id)) return;
      seen.add(n.id);
      const t = label(n);
      lines.push(`${'  '.repeat(depth)}- ${depth === 0 ? `**${t}**` : t}${via ? ` *(${via})*` : ''}`);
      this.treeKids(n).slice().sort((a, b) => padBox(a)[1] - padBox(b)[1]).forEach(k => walk(k, depth + 1, arrowLabel(n, k)));
    };
    roots.forEach(r => walk(r, 0, ''));
    return lines.join('\n');
  },
  showTranscript() {
    const md = this.mapOutline();
    const m = location.hash.match(/^#\/sec\/([^/]+)/);
    const sec = m && secById(m[1]);
    const sh = openSheet(`
      <h2>🔤 La mappa in testo</h2>
      <p class="sheet-sub">La scritta a mano letta dall’AI, come elenco: ogni livello è un ramo, tra parentesi la scritta sulla freccia. Controlla e correggi qui prima di usarla; la trascrizione resta salvata con la mappa.</p>
      <textarea class="input pad-ocr-ta" rows="14">${esc(md)}</textarea>
      <div class="modal-actions">
        <button class="btn ghost" type="button" data-ocr="again" title="Rilegge da capo tutta la scritta a mano">↻ Rileggi</button>
        <button class="btn ghost" type="button" data-ocr="copy">Copia</button>
        ${sec ? `<button class="btn" type="button" data-ocr="sec">📄 In fondo a “${esc(sec.title.slice(0, 40))}”</button>` : ''}
        <button class="btn primary" type="button" data-ocr="close">Fine</button>
      </div>`, { label: 'La mappa in testo' });
    sh.el.addEventListener('click', async e => {
      const b = e.target.closest('[data-ocr]');
      if (!b) return;
      const txt = $('.pad-ocr-ta', sh.el).value.trim();
      if (b.dataset.ocr === 'close') { sh.close(); return; }
      if (b.dataset.ocr === 'again') { this.ocrTargets().forEach(t => { delete t.it.ocr; delete t.it.ocrN; }); sh.close(); this.transcribe(); return; }
      if (b.dataset.ocr === 'copy') { try { await navigator.clipboard.writeText(txt); toast('Copiato'); } catch { toast('Non riesco a copiare: seleziona il testo', 'err'); } return; }
      if (b.dataset.ocr === 'sec' && sec) {
        sec.md = `${(sec.md || '').replace(/\s+$/, '')}\n\n## Mappa (trascritta)\n\n${txt}\n`;
        sec._why = 'Prima di aggiungere la mappa trascritta';
        await saveSection(sec);
        sh.close();
        toast(`Aggiunta in fondo a “${sec.title}”`);
        if (/\/(read|edit)$/.test(location.hash)) route();
      }
    });
  },
  // vedi tutto: lo zoom che fa stare ogni cosa nel riquadro
  fitAll() {
    const pg = this.pg();
    if (!pg.strokes.length) { this.setZoom(1); this.home(); return; }
    const bb = pg.strokes.map(s => this.bbOf(s));
    const x0 = Math.min(...bb.map(b => b[0])), y0 = Math.min(...bb.map(b => b[1])), x1 = Math.max(...bb.map(b => b[2])), y1 = Math.max(...bb.map(b => b[3]));
    const body = $('.pad-body', this.el);
    const z = Math.min(body.clientWidth / ((x1 - x0 + 0.1) * body.clientWidth), body.clientHeight / ((y1 - y0 + 0.1) * body.clientWidth));
    this.setZoom(Math.max(PAD_ZOOMS[0], Math.min(2, z)));
    body.scrollLeft = Math.max(0, (x0 - 0.05) * this.W + this.OX);
    body.scrollTop = Math.max(0, (y0 - 0.05) * this.W + this.OY);
    this.redraw();
  }
};
const Pad = {
  KEY: 'nb-pad-prefs',
  el: null, canvas: null, ctx: null,
  key: '', title: '', data: null, page: 0,
  tool: 'pen', color: 'ink', size: 0.0025, penOnly: false,
  undo: [], saveT: 0, drawing: null,
  prefs() { let p = {}; try { p = JSON.parse(localStorage.getItem(this.KEY) || '{}') || {}; } catch { p = {}; } return { w: 420, h: 0.45, open: false, ...p }; },
  setPrefs(ch) { const p = { ...this.prefs(), ...ch }; try { localStorage.setItem(this.KEY, JSON.stringify(p)); } catch { /* niente */ } return p; },
  wide: () => matchMedia('(min-width: 900px)').matches,
  // v3.99: accanto (divisione verticale) o sotto, su qualunque schermo; “auto”: accanto sul computer, sotto sul telefono
  side() { const p = this.prefs().pos; return p === 'side' ? true : p === 'bottom' ? false : this.wide(); },
  applyPos() {
    const side = this.side();
    document.body.classList.toggle('pad-side', side && this.isOpen());
    document.body.classList.toggle('pad-bottom', !side && this.isOpen());
    const b = this.el && $('[data-pa="pos"]', this.el);
    if (b) {
      b.innerHTML = side ? '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 14h18"/></svg>' : '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M14 4v16"/></svg>';
      b.title = side ? 'Metti il blocco note sotto' : 'Metti il blocco note accanto (divisione verticale)';
      b.setAttribute('aria-label', b.title);
    }
  },
  isOpen() { return document.body.classList.contains('pad-open'); },
  maxW() { const nav = this.wide() && !document.body.classList.contains('nav-hidden') ? 232 : 0; return Math.max(260, Math.min(1100, window.innerWidth - nav - (this.wide() ? 340 : 200))); },
  maxH() { return Math.max(220, window.innerHeight - (this.wide() ? 24 : 96) - 60); },
  curW(p = this.prefs()) { return Math.round(Math.min(this.maxW(), Math.max(260, +p.w || (this.wide() ? 420 : Math.round(window.innerWidth * 0.5))))); },
  curH(p = this.prefs()) { return Math.round(Math.min(this.maxH(), Math.max(160, (+p.h || 0.45) * this.maxH()))); },
  forcedCtx: null,
  pendingPage: null,
  // di chi è il blocco: forzato dall'archivio, oppure la sezione aperta, oppure la pagina
  context() {
    if (this.forcedCtx) return this.forcedCtx;
    const m = location.hash.match(/^#\/sec\/([^/]+)/);
    const sec = m && secById(m[1]);
    if (sec) return { key: `sec:${sec.id}`, title: sec.title };
    const k = Nav.key(location.hash);
    const names = { notebooks: 'Notebook', review: 'Ripasso', cards: 'Flashcard', lab: 'Laboratorio', cases: 'Casi clinici', semei: 'Semeiotica', clinic: 'Note cliniche', pad: 'Blocco note' };
    return { key: `page:${k.split('/')[0]}`, title: names[k.split('/')[0]] || 'Blocco note' };
  },
  build() {
    if (this.el) return;
    const el = document.createElement('aside');
    el.className = 'pad-dock';
    el.setAttribute('aria-label', 'Blocco note a mano');
    el.hidden = true;
    el.innerHTML = `
      <div class="sh-grip pad-grip" role="separator" tabindex="0" aria-label="Trascina per cambiare la dimensione del blocco note; anche con le frecce"></div>
      <header class="pad-head">
        <div class="pad-title"><strong>Blocco note</strong>${helpBtn('pad')}<span class="pad-ctx"></span></div>
        <div class="pad-tools" role="toolbar" aria-label="Strumenti">
          <button type="button" class="pad-b" data-pt="pen" aria-label="Penna" title="Penna"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l4-1 11-11-3-3L5 16z"/><path d="M14 6l3 3"/></svg></button>
          <button type="button" class="pad-b" data-pt="hl" aria-label="Evidenziatore" title="Evidenziatore trasparente"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 15l-3 3h6l1-1"/><path d="M9 15l7-11 4 3-7 11z"/><path d="M4 21h16" stroke-width="3" opacity=".45"/></svg></button>
          <button type="button" class="pad-b" data-pt="eraser" aria-label="Gomma" title="Gomma: tocca di nuovo per scegliere tra “per tratto” e “per area”"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 20h12"/><path d="M5.5 15.5 14 7l5 5-7.5 7.5H9z"/></svg></button>
          <button type="button" class="pad-b" data-pt="lasso" aria-label="Lazo" title="Lazo: circonda i tratti per selezionarli, poi trascinali per spostarli (il cestino elimina la selezione)"><svg viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="12" cy="9" rx="8" ry="5.5" stroke-dasharray="3 2.5"/><path d="M7 13.5c-1 2 0 4 2 4.5 1.5.4 1.2 2.4-.5 2.5"/></svg></button>
          <button type="button" class="pad-b" data-pt="shape" aria-label="Forme e frecce" title="Forme e frecce, per mappe e schemi: tocca per mettere un nodo, trascina per disegnarlo"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="9" height="7" rx="2"/><circle cx="17" cy="16.5" r="4"/><path d="M12 9l3 4"/></svg></button>
          <button type="button" class="pad-b" data-pt="text" aria-label="Testo" title="Testo con la tastiera: tocca il foglio, o dentro un nodo"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 6h14M12 6v13M9 19h6"/></svg></button>
          <button type="button" class="pad-b" data-pt="hand" aria-label="Scorri" title="Scorri il foglio con il dito"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V11M11 10V4.5a1.5 1.5 0 0 1 3 0V11M14 10.5V6a1.5 1.5 0 0 1 3 0v7.5a6.5 6.5 0 0 1-6.5 6.5h-.6a6 6 0 0 1-4.9-2.6l-2.7-3.9a1.5 1.5 0 0 1 2.4-1.8L8 15"/></svg></button>
          <span class="pad-zoom" role="group" aria-label="Zoom">
            <button type="button" class="pad-b" data-pa="zout" aria-label="Rimpicciolisci" title="Rimpicciolisci (o due dita, o Ctrl+rotellina)">−</button>
            <button type="button" class="pad-b pad-zv" data-pa="z100" title="Torna al 100%">100%</button>
            <button type="button" class="pad-b" data-pa="zin" aria-label="Ingrandisci" title="Ingrandisci (o due dita, o Ctrl+rotellina)">+</button>
            <button type="button" class="pad-b" data-pa="fit" hidden title="Vedi tutta la tela" aria-label="Vedi tutta la tela">⤢</button>
          </span>
          <span class="pad-sep"></span>
          <span class="pad-pens">${PAD_COLORS.map(([c, l]) => `<button type="button" class="pad-c" data-pc="${c}" aria-label="${l}" title="${l}" style="--c:${c === 'ink' ? 'var(--text)' : c}"></button>`).join('')}</span>
          <span class="pad-hls" hidden>${PAD_HL.map(([c, l, pastel]) => `<button type="button" class="pad-c${pastel ? ' is-pastel' : ''}" data-pc="${c}" aria-label="Evidenziatore ${esc(l.toLowerCase())}" title="${pastel ? 'Stabilo Pastello · ' : ''}${esc(l)}" style="--c:${c}"></button>`).join('')}</span>
          <label class="pad-c pad-custom" title="Un colore a scelta"><input type="color" data-pcustom aria-label="Un colore a scelta"><span aria-hidden="true">+</span></label>
          <span class="pad-sep"></span>
          <span class="pad-size-ctl" role="group" aria-label="Spessore del tratto" title="Spessore del tratto (da 1 a 20)"><button type="button" class="pad-b pad-sbtn" data-ps-step="-0.5" aria-label="Riduci spessore di 0,5" title="Riduci spessore (−0,5)">−</button><input type="range" class="pad-srange" data-ps-range min="1" max="20" step="0.5" value="2.5" aria-label="Spessore del tratto"><button type="button" class="pad-b pad-sbtn" data-ps-step="0.5" aria-label="Aumenta spessore di 0,5" title="Aumenta spessore (+0,5)">+</button><span class="pad-sval" data-ps-val>2,5</span></span>
          <span class="pad-sep"></span>
          <button type="button" class="pad-b" data-pa="undo" aria-label="Annulla l’ultimo tratto" title="Annulla (Ctrl+Z; con le dita: tocco con due dita)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/></svg></button>
          <button type="button" class="pad-b" data-pa="redo" aria-label="Ripeti" title="Ripeti (Ctrl+Y)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 14 5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/></svg></button>
          <button type="button" class="pad-b" data-pa="dup" hidden aria-label="Duplica la selezione" title="Duplica la selezione"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/></svg></button>
          <button type="button" class="pad-b" data-pa="clear" aria-label="Svuota la pagina" title="Svuota la pagina"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg></button>
          <button type="button" class="pad-b pad-pen" data-pa="penonly" aria-pressed="false" title="Solo penna: il dito e il palmo non scrivono">✍︎</button>
          <span class="pad-sep"></span>
          <button type="button" class="pad-b pad-bg" data-pa="bg" title="Sfondo: righe, quadretti o bianco" aria-label="Cambia lo sfondo"></button>
          <button type="button" class="pad-b" data-pa="save" aria-label="Salva come file" title="Salva come immagine o PDF, oppure mettilo nella sezione"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg></button>
        </div>
        <div class="pad-shapes" role="toolbar" aria-label="Forme" hidden>
          ${PAD_SHAPES.map(([k, l, d]) => `<button type="button" class="pad-b" data-psh="${k}" aria-label="${l}" title="${l}"><svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg></button>`).join('')}
          <span class="pad-sep"></span>
          <button type="button" class="pad-b" data-pa="fill" aria-pressed="false" title="Forme piene (colore leggero) o solo il bordo" aria-label="Forme piene">◐</button>
          <span class="pad-sep"></span>
          <button type="button" class="pad-b pad-map" data-pa="newmap" title="Una mappa nuova: un nodo centrale da cui far partire i rami">🗺 Nuova mappa</button>
          <button type="button" class="pad-b pad-map" data-pa="nodeink" aria-pressed="false" title="Come scrivi dentro i nodi: con la tastiera o a mano con la penna">⌨ Nei nodi: tastiera</button>
          <button type="button" class="pad-b pad-map" data-pa="nodefit" aria-pressed="true" title="Le caselle si adattano da sole alla scritta quando passi altrove">⊡ Caselle: si adattano</button>
          <button type="button" class="pad-b pad-map" data-pa="quiz" aria-pressed="false" title="Ripassa la mappa: le scritte dei nodi e delle frecce si nascondono, un tocco le scopre">🙈 Ripassa la mappa</button><button type="button" class="pad-b pad-map" data-pa="rebuild" aria-pressed="false" title="Ricostruisci la mappa: restano solo i nodi vuoti e le frecce, riscrivi tu quello che ricordi e poi confronta">✍️ Ricostruisci</button><button type="button" class="pad-b pad-map" data-pa="ocr" title="Mostra la mappa come elenco di testo, letto dall’AI (la scritta a mano resta)">🔤 Trascrivi</button><button type="button" class="pad-b pad-map" data-pa="ink2txt" title="La scritta a mano dei nodi e delle frecce diventa testo (del nodo scelto con i suoi rami, o di tutta la pagina)">Aa In testo</button>
          <span class="pad-shint">Tocca un nodo: attorno compaiono i ＋. Tocca un ＋ per un ramo da quel lato, oppure trascinalo dove vuoi o sopra un altro nodo per collegarli. La presa ✥ sposta il nodo con i suoi rami.</span>
        </div>
        <div class="pad-pages">
          <button type="button" class="pad-b" data-pa="prev" aria-label="Pagina precedente">‹</button>
          <span class="pad-pn" aria-live="polite"></span>
          <button type="button" class="pad-b" data-pa="next" aria-label="Pagina successiva">›</button>
          <button type="button" class="pad-b" data-pa="add" aria-label="Nuova pagina" title="Nuova pagina">＋</button>
          <button type="button" class="pad-b" data-pa="archive" aria-label="Tutte le pagine scritte" title="Archivio di tutte le pagine scritte divise per cartelle"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg></button>
          <button type="button" class="sh-ic" data-pa="pos"></button>
          <button type="button" class="sh-ic pad-full-btn" data-pa="full"></button>
          <button type="button" class="sh-ic" data-pa="size"></button>
          <button type="button" class="sh-ic" data-pa="close" aria-label="Chiudi il blocco note" title="Chiudi">${SH_ICONS.close}</button>
        </div>
      </header>
      <div class="pad-body"><div class="pad-view"><canvas class="pad-canvas" aria-label="Foglio per scrivere a mano"></canvas><canvas class="pad-live" aria-hidden="true"></canvas></div><div class="pad-sheet" aria-hidden="true"></div></div>`;
    document.body.append(el);
    this.el = el;
    FullScreen.paint();
    this.bodyEl = $('.pad-body', el);
    this.viewEl = $('.pad-view', el);
    this.sheetEl = $('.pad-sheet', el);
    this.dupBtn = $('[data-pa="dup"]', el);
    this.canvas = $('.pad-canvas', el);
    // v4.33: alpha:false senza desynchronized evita gli stalli del compositore Android/Mali con sticky e overlay
    this.ctx = this.canvas.getContext('2d', { alpha: false }) || this.canvas.getContext('2d');
    this.live = $('.pad-live', el);
    this.live.hidden = true;
    this.lctx = this.live.getContext('2d');
    $('[data-pcustom]', el).addEventListener('input', e => this.pickColor(e.target.value));
    $('[data-ps-range]', el).addEventListener('input', e => this.setSizeVal(+e.target.value || 2.5));
    $$('[data-ps-step]', el).forEach(btn => {
      const delta = +btn.dataset.psStep;
      let holdT = 0, repI = 0, held = false, x0 = 0, y0 = 0, skipClickAt = 0;
      const stop = () => { clearTimeout(holdT); clearInterval(repI); holdT = 0; repI = 0; };
      btn.addEventListener('pointerdown', e => {
        if (e.button > 0 || btn.disabled) return;
        held = false; x0 = e.clientX; y0 = e.clientY;
        stop();
        holdT = setTimeout(() => {
          held = true;
          this.stepSize(delta);
          if (btn.disabled) { stop(); skipClickAt = Date.now(); return; }
          repI = setInterval(() => {
            this.stepSize(delta);
            if (btn.disabled) { stop(); skipClickAt = Date.now(); }
          }, 110);
        }, 380);
      });
      btn.addEventListener('pointermove', e => {
        if (holdT && !held && Math.hypot(e.clientX - x0, e.clientY - y0) > 8) stop();
      });
      ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => btn.addEventListener(ev, () => {
        stop();
        if (held) skipClickAt = Date.now();
        held = false;
      }));
      btn.addEventListener('click', () => {
        if (Date.now() - skipClickAt < 400) return;
        this.stepSize(delta);
      });
    });
    el.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.pt) {
        // un secondo tocco sulla gomma cambia il modo
        if (b.dataset.pt === 'eraser' && this.tool === 'eraser') { this.eraseMode = this.eraseMode === 'area' ? 'stroke' : 'area'; toast(this.eraseMode === 'area' ? 'Gomma per area: cancella solo il pezzo che tocchi' : 'Gomma per tratto: cancella il tratto intero'); }
        this.tool = b.dataset.pt;
        this.paintTools();
      }
      else if (b.dataset.psh) { this.shape = b.dataset.psh; this.tool = 'shape'; this.sel = null; this.selBox = null; this.redraw(); this.paintTools(); }
      else if (b.dataset.pc) this.pickColor(b.dataset.pc);

      else if (b.dataset.pa) this.act(b.dataset.pa);
    });
    this.bindGrip($('.pad-grip', el));
    this.bindDraw();
    $('.pad-body', el).addEventListener('scroll', () => {
      if (this.rafS || !this.data) return;
      this.rafS = requestAnimationFrame(() => { this.rafS = 0; this.clearLive(); this.growInf(); this.redraw(); });
    }, { passive: true });
    new MutationObserver(() => { this.paperBg = ''; this.lineCol = ''; this.paperLineCol = ''; this.inkCol = ''; this.accentCol = ''; if (this.isOpen() && this.data) this.redraw(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-look', 'class'] });
    new ResizeObserver(() => { if (this.isOpen()) this.layout(); }).observe($('.pad-body', el));
    el.addEventListener('keydown', e => {
      if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || (e.shiftKey && (e.key === 'z' || e.key === 'Z')))) { e.preventDefault(); this.act('redo'); return; }
      if ((e.ctrlKey || e.metaKey) && e.key === 'z') { e.preventDefault(); this.act('undo'); }
      if ((e.ctrlKey || e.metaKey) && (e.key === '+' || e.key === '=')) { e.preventDefault(); this.stepZoom(1); }
      if ((e.ctrlKey || e.metaKey) && e.key === '-') { e.preventDefault(); this.stepZoom(-1); }
      if ((e.key === 'Delete' || e.key === 'Backspace') && this.sel && this.sel.length && !/^(INPUT|TEXTAREA)$/.test(e.target.tagName)) { e.preventDefault(); this.act('clear'); }
    });
  },
  pushUndo(u) { this.undo.push(u); this.redoStack = []; },
  pickColor(c) {
    // con una selezione del lazo, il colore va ai tratti scelti
    if (this.sel && this.sel.length) { this.restyleSel({ c }); return; }
    if (this.tool === 'hl') this.hlColor = c; else { this.color = c; if (!['shape', 'text'].includes(this.tool)) this.tool = 'pen'; }
    this.paintTools();
  },
  // v4.01: lo spessore scelto vale per lo schermo. Sul foglio viene diviso per l’ingrandimento con
  // cui lo stai guardando (zoom e larghezza del riquadro insieme): così la grafia, che a schermo
  // scrivi sempre della stessa grandezza, ha sempre lo stesso spessore, anche cambiando zoom,
  // allargando il blocco note o spostandolo da accanto a sotto.
  // v4.11: spessore costante sul foglio, indipendente dallo zoom mentre scrivi
  sizeNow() { return this.size; },
  setSizeVal(val) {
    const v = Math.max(1, Math.min(20, Math.round(val * 2) / 2));
    this.size = +(v / 1000).toFixed(5);
    const sr = $('[data-ps-range]', this.el), sv = $('[data-ps-val]', this.el);
    const sm = $('[data-ps-step="-0.5"]', this.el), sp = $('[data-ps-step="0.5"]', this.el);
    if (sr) sr.value = String(v);
    if (sv) sv.textContent = String(v).replace('.', ',');
    if (sm) sm.disabled = v <= 1;
    if (sp) sp.disabled = v >= 20;
    if (this.sel && this.sel.length) {
      this.restyleSel({ w: this.sizeNow() });
      this.setPrefs({ size: this.size });
      return;
    }
    if (!['hl', 'shape', 'text'].includes(this.tool)) this.tool = 'pen';
    this.paintTools();
  },
  stepSize(delta) {
    const cur = Math.round(this.size * 2000) / 2;
    this.setSizeVal(cur + delta);
  },
  restyleSel(ch) {
    const pg = this.pg();
    this.pushUndo({ type: 'clear', page: this.page, strokes: pg.strokes.map(s => ({ ...s, p: s.p.map(q => q.slice()) })) });
    // dopo lo snapshot gli oggetti nella pagina restano gli stessi della selezione
    this.sel.forEach(s => { if (ch.c) s.c = ch.c; if (ch.w) s.w = s.k === 'hl' ? ch.w * 3.2 : ch.w; });
    this.bbs = null;
    this.redraw();
    this.saveSoon();
  },
  paintTools() {
    if (!this.el) return;
    $$('[data-pt]', this.el).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.pt === this.tool)));
    const hl = this.tool === 'hl';
    const forms = this.tool === 'shape' || this.tool === 'text';
    $('.pad-shapes', this.el).hidden = !forms;
    $$('[data-psh]', this.el).forEach(b => b.setAttribute('aria-pressed', String(this.tool === 'shape' && b.dataset.psh === this.shape)));
    $('[data-pa="fill"]', this.el).setAttribute('aria-pressed', String(!!this.fill));
    $$('[data-pa="nodefit"]', this.el).forEach(b => { const on = this.nodeFitOn(); b.textContent = on ? '⊡ Caselle: si adattano' : '⊡ Caselle: fisse'; b.setAttribute('aria-pressed', String(on)); });
    const nib = $('[data-pa="nodeink"]', this.el);
    if (nib) { const hand = this.nodeInk() === 'hand', auto = this.nodeAuto(); nib.textContent = auto ? '✎→Aa Nei nodi: a mano, poi testo' : hand ? '✎ Nei nodi: a mano' : '⌨ Nei nodi: tastiera'; nib.setAttribute('aria-pressed', String(hand)); }
    $('.pad-pens', this.el).hidden = hl;
    $('.pad-hls', this.el).hidden = !hl;
    const cur = hl ? this.hlColor : this.color;
    $$('[data-pc]', this.el).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.pc === cur)));
    $('.pad-custom', this.el).style.setProperty('--c', /^#/.test(cur) && !$$('[data-pc]', this.el).some(b => b.dataset.pc === cur) ? cur : 'transparent');
    $('[data-pt="eraser"]', this.el).classList.toggle('area', this.eraseMode === 'area');
    $('[data-pa="dup"]', this.el).hidden = !(this.sel && this.sel.length);
    const sr = $('[data-ps-range]', this.el), sv = $('[data-ps-val]', this.el);
    const sm = $('[data-ps-step="-0.5"]', this.el), sp = $('[data-ps-step="0.5"]', this.el);
    if (sr && sv) {
      const v = Math.max(1, Math.min(20, Math.round(this.size * 2000) / 2));
      sr.value = String(v);
      sv.textContent = String(v).replace('.', ',');
      if (sm) sm.disabled = v <= 1;
      if (sp) sp.disabled = v >= 20;
    }
    $('[data-pa="penonly"]', this.el).setAttribute('aria-pressed', String(this.penOnly));
    this.canvas.style.touchAction = 'none';
    this.canvas.style.cursor = this.tool === 'hand' ? 'grab' : this.tool === 'eraser' ? 'cell' : this.tool === 'lasso' ? 'default' : this.tool === 'text' ? 'text' : 'crosshair';
    // v4.77: un riquadro scelto con la penna (pressione lunga) resta scelto anche con penna ed evidenziatore
    if (!['lasso', 'shape', 'text', 'pen', 'hl'].includes(this.tool) && this.sel) { this.sel = null; this.selBox = null; this.redraw(); }
    this.setPrefs({ shape: this.shape, fill: !!this.fill, tool: this.tool === 'hand' ? 'pen' : this.tool, color: this.color, hlColor: this.hlColor, size: this.size, penOnly: this.penOnly, eraseMode: this.eraseMode });
  },
  bindGrip(grip) {
    let d = null;
    grip.addEventListener('pointerdown', e => {
      if (e.button > 0) return;
      e.preventDefault();
      try { grip.setPointerCapture(e.pointerId); } catch { /* niente */ }
      d = { id: e.pointerId, x: e.clientX, y: e.clientY, w: this.curW(), h: this.curH() };
      this.el.classList.add('resizing');
    });
    grip.addEventListener('pointermove', e => {
      if (!d || e.pointerId !== d.id) return;
      if (this.side()) this.apply({ w: d.w - (e.clientX - d.x) }); else this.apply({ hPx: d.h - (e.clientY - d.y) });
    });
    const end = e => { if (!d || e.pointerId !== d.id) return; d = null; this.el.classList.remove('resizing'); this.savePos(); };
    grip.addEventListener('pointerup', end);
    grip.addEventListener('pointercancel', end);
    grip.addEventListener('keydown', e => {
      const dir = { ArrowLeft: 1, ArrowRight: -1, ArrowUp: 1, ArrowDown: -1 }[e.key];
      if (!dir) return;
      e.preventDefault();
      if (this.side()) this.apply({ w: this.curW() + dir * 32 }); else this.apply({ hPx: this.curH() + dir * 40 });
      this.savePos();
    });
  },
  apply({ w, hPx } = {}) {
    const ww = w === undefined ? this.curW() : Math.round(Math.min(this.maxW(), Math.max(260, w)));
    const hh = hPx === undefined ? this.curH() : Math.round(Math.min(this.maxH(), Math.max(160, hPx)));
    document.documentElement.style.setProperty('--pad-w', `${ww}px`);
    document.documentElement.style.setProperty('--pad-h', `${hh}px`);
    this._w = ww; this._h = hh;
    if (this.el) {
      const big = this.side() ? ww >= this.maxW() - 4 : hh >= this.maxH() - 4;
      const b = $('[data-pa="size"]', this.el);
      b.innerHTML = big ? SH_ICONS.small : SH_ICONS.size;
      b.setAttribute('aria-label', big ? 'Rimpicciolisci il blocco note' : 'Ingrandisci il blocco note');
      b.title = big ? 'Più piccolo' : 'Più grande';
    }
  },
  savePos() { if (this.side()) this.setPrefs({ w: this._w }); else this.setPrefs({ h: +(this._h / this.maxH()).toFixed(3) }); },
  // v4.61: il blocco note a tutto schermo: copre tutta l’app (e, se il browser lo permette, nasconde anche le barre del tablet)
  fsByPad: false,
  isFull() { return document.body.classList.contains('pad-full'); },
  setFull(v, { gesture = false } = {}) {
    document.body.classList.toggle('pad-full', !!v && this.isOpen());
    this.setPrefs({ full: !!v });
    const b = this.el && $('[data-pa="full"]', this.el);
    if (b) {
      b.innerHTML = v ? FullScreen.ICON_OFF : FullScreen.ICON_ON;
      b.setAttribute('aria-pressed', String(!!v));
      b.title = v ? 'Esci dal tutto schermo (torna accanto o sotto la pagina)' : 'Blocco note a tutto schermo';
      b.setAttribute('aria-label', b.title);
    }
    if (gesture) {
      if (v && FullScreen.supported() && !FullScreen.isOn()) {
        FullScreen.enter().then(ok => { this.fsByPad = !!ok; FullScreen.paint(); });
      } else if (!v && this.fsByPad) {
        this.fsByPad = false;
        if (FullScreen.isOn()) FullScreen.exit().then(() => FullScreen.paint());
      }
    }
    if (this.data) requestAnimationFrame(() => this.layout());
  },
  async open() {
    this.build();
    if (ShDock.isOpen()) ShDock.close();
    if (typeof Split !== 'undefined' && Split.isOpen()) Split.close();
    const p = this.prefs();
    this.tool = p.tool || 'pen'; this.color = p.color || 'ink'; this.size = Math.max(PAD_SIZE_MIN, Math.min(PAD_SIZE_MAX, +p.size || 0.0025)); this.penOnly = !!p.penOnly;
    this.hlColor = p.hlColor || '#fce883'; this.eraseMode = p.eraseMode || 'stroke'; this.zoom = +p.zoom || 1; this.redoStack = [];
    this.shape = p.shape || 'round'; this.fill = !!p.fill;
    this.el.hidden = false;
    document.body.classList.add('pad-open');
    this.applyPos();
    this.apply();
    this.paintTools();
    this.setFull(!!p.full);
    this.setPrefs({ open: true });
    await this.load();
    this.refreshBtn();
  },
  close() {
    if (!this.el) return;
    try { this.flushFit(); } catch { /* niente */ }
    this.flush();
    this.el.hidden = true;
    if (this.fsByPad && FullScreen.isOn()) FullScreen.exit();
    this.fsByPad = false;
    document.body.classList.remove('pad-open', 'pad-side', 'pad-bottom', 'pad-full');
    this.setPrefs({ open: false });
    this.refreshBtn();
  },
  toggle() { if (this.isOpen()) this.close(); else this.open(); },
  async openAt(key, title, page = 0) {
    this.forcedCtx = { key, title };
    this.pendingPage = { key, page };
    if (this.isOpen()) await this.load();
    else await this.open();
  },
  refreshBtn() {
    const f = $('#padFab');
    if (f) { f.hidden = this.isOpen(); }
  },
  // cambia foglio quando cambi sezione o pagina
  async load() {
    const ctx = this.context();
    if (this.data && ctx.key === this.key) {
      if (this.pendingPage && this.pendingPage.key === ctx.key) {
        this.page = Math.max(0, Math.min(this.pendingPage.page || 0, this.data.pages.length - 1));
        this.pendingPage = null;
        this.home();
      }
      this.layout();
      return;
    }
    this.flush();
    this.key = ctx.key;
    this.title = ctx.title;
    const d = await PadDB.get(this.key);
    if (this.key !== ctx.key) return;
    this.data = d && Array.isArray(d.pages) && d.pages.length ? d : { pages: [{ strokes: [], h: PAD_A4 }], t: Date.now() };
    this.data.pages.forEach(pg => {
      pg.strokes = pg.strokes.filter(x => x.k !== 'text' || String(x.t || '').trim());
      if (!pg.inf) {
        const m = padA4Metrics(pg, { trim: true });
        if (!pg.h || Math.abs(pg.h - m.h) > 0.05) pg.h = m.h;
      }
    });
    let targetPage = this.data.page || 0;
    if (this.pendingPage && this.pendingPage.key === ctx.key) {
      targetPage = this.pendingPage.page || 0;
      this.pendingPage = null;
    }
    this.page = Math.max(0, Math.min(targetPage, this.data.pages.length - 1));
    this.undo = [];
    $('.pad-ctx', this.el).textContent = this.title;
    this.sel = null;
    this.selBox = null;
    this.paintBg();
    this.layout();
    this.home();
  },
  flush() {
    if ((!this.saveT && !this.dirty) || !this.key || !this.data) return;
    clearTimeout(this.saveT);
    this.saveT = 0;
    this.dirty = false;
    const empty = this.data.pages.every(pg => !pg.strokes.length && !pg.inf);
    const now = Date.now();
    if (empty) PadDB.del(this.key); else PadDB.put(this.key, { ...this.data, page: this.page, title: this.title, t: now });
    // v5.41: aggiorna automaticamente le sezioni che usano questo Blocco note come Versione Essenziale (e sincronizza su Drive)
    const padKey = this.key;
    const nonEmpty = this.data.pages.filter(pg => pg && Array.isArray(pg.strokes) && pg.strokes.length);
    const bgNow = this.bg();
    for (const s of (state.sections || [])) {
      if (s && s.essPad && s.essPad.padKey === padKey) {
        s.essPad.pages = JSON.parse(JSON.stringify(nonEmpty));
        s.essPad.bg = bgNow;
        s.essPad.t = now;
        saveSection(s).catch(() => {});
      }
    }
    try { window.dispatchEvent(new CustomEvent('nb-pad-saved', { detail: { key: padKey } })); } catch { /* niente */ }
  },
  saveSoon() {
    this.dirty = true;
    clearTimeout(this.saveT);
    this.saveT = setTimeout(() => {
      if (this.drawing) { this.saveSoon(); return; }
      this.flush();
    }, 2000);
  },
  pg() { return this.data.pages[this.page]; },
  layout() {
    if (!this.el || !this.data) return;
    const body = $('.pad-body', this.el);
    const w0 = body.clientWidth;
    if (!w0) return;
    const pg = this.pg();
    // v3.63: zoom; i tratti sono salvati in proporzione alla larghezza, quindi si ingrandiscono da soli
    const w = Math.round(w0 * (this.zoom || 1));
    const minH = body.clientHeight;
    // v3.98: tela infinita: il foglio ha i suoi bordi (anche sotto lo zero) e cresce da solo
    if (pg.inf && !Array.isArray(pg.ext)) pg.ext = [-1.5, -1.5, 2.5, 3];
    const ex = pg.inf ? pg.ext : null;
    const vw = w0, vh = minH;
    let sw, h, ph, nA4 = 1, pw = w, overflowX = false;
    if (ex) {
      this.OX = -ex[0] * w;
      this.OY = -ex[1] * w;
      sw = Math.round((ex[2] - ex[0]) * w);
      h = ph = Math.round((ex[3] - ex[1]) * w);
    } else {
      // v4.47: dimensioni esatte dei fogli A4 consecutivi, indipendenti dallo zoom e dall’altezza schermo
      const m = padA4Metrics(pg);
      pg.h = m.h;
      nA4 = m.pages;
      overflowX = m.overflowX;
      pw = Math.round(m.widthUnits * w);
      ph = Math.round(m.h * w);
      // Se il foglio è più stretto del pannello (zoom < 100%), lo centramo orizzontalmente
      this.OX = pw < vw ? Math.round((vw - pw) / 2) : 0;
      this.OY = 0;
      sw = Math.max(vw, pw);
      h = Math.max(minH, ph + 28);
    }
    this.SW = sw;
    this.PW = pw;
    this.PH = ph;
    this.NA4 = nA4;
    this.overflowX = overflowX;
    $('[data-pa="fit"]', this.el).hidden = !pg.inf;
    // v3.66: la tela è grande solo quanto la parte visibile (come nelle app di disegno);
    // il foglio intero è uno spazio vuoto che dà la misura dello scorrimento. Così la tela
    // resta piccola anche con fogli lunghi e zoom, e il tablet la disegna con la scheda grafica.
    const dpr = Math.min(2, window.devicePixelRatio || 1, Math.sqrt(3e6 / Math.max(1, vw * vh)));
    this.W = w; this.H = h; this.dpr = dpr; this.VW = vw; this.VH = vh;
    const view = $('.pad-view', this.el);
    view.style.width = `${vw}px`; view.style.height = `${vh}px`;
    const cv = this.canvas;
    cv.style.width = `${vw}px`; cv.style.height = `${vh}px`; cv.width = Math.round(vw * dpr); cv.height = Math.round(vh * dpr);
    this.sizeSheet();
    this.clearLive();
    $('.pad-zv', this.el).textContent = `${Math.round((this.zoom || 1) * 100)}%`;
    this.redraw();
    $('.pad-pn', this.el).textContent = `${this.page + 1} / ${this.data.pages.length}${pg.inf ? ' ∞' : ''}`;
    $('[data-pa="prev"]', this.el).disabled = this.page === 0;
    $('[data-pa="next"]', this.el).disabled = this.page >= this.data.pages.length - 1;
  },
  // lo spazio da scorrere: largo e alto quanto il foglio intero
  sizeSheet() {
    const sh = this.sheetEl || $('.pad-sheet', this.el);
    sh.style.width = `${this.SW || this.W}px`;
    sh.style.height = `${this.H}px`;
    sh.style.marginTop = `${-this.VH}px`;
  },
  scroll() { const b = this.bodyEl || $('.pad-body', this.el); return [b.scrollLeft, b.scrollTop]; },
  // riquadro dei tratti (in proporzione alla larghezza), ricordato finché il tratto non cambia
  bbOf(s) {
    const m = this.bbs || (this.bbs = new WeakMap());
    const k = m.get(s);
    if (k && k.n === s.p.length && k.p === s.p) return k.b;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const q of s.p) { if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0]; if (q[1] < y0) y0 = q[1]; if (q[1] > y1) y1 = q[1]; }
    const b = [x0 - s.w, y0 - s.w, x1 + s.w, y1 + s.w];
    m.set(s, { n: s.p.length, p: s.p, b });
    return b;
  },
  // zoom attorno a un punto del riquadro (fx, fy → tx, ty)
  setZoom(z, fx, fy, tx, ty) {
    const body = $('.pad-body', this.el);
    z = Math.max(PAD_ZOOMS[0], Math.min(PAD_ZOOMS[PAD_ZOOMS.length - 1], +z.toFixed(2)));
    if (fx === undefined) { fx = body.clientWidth / 2; fy = body.clientHeight / 3; }
    if (tx === undefined) { tx = fx; ty = fy; }
    const cx = (body.scrollLeft + fx - (this.OX || 0)) / this.W, cy = (body.scrollTop + fy - (this.OY || 0)) / this.W;
    this.zoom = z;
    this.setPrefs({ zoom: z });
    this.layout();
    body.scrollLeft = Math.max(0, cx * this.W + (this.OX || 0) - tx);
    body.scrollTop = Math.max(0, cy * this.W + (this.OY || 0) - ty);
    this.redraw();
  },
  stepZoom(dir) {
    const z = this.zoom || 1;
    const next = dir > 0 ? PAD_ZOOMS.find(v => v > z + 0.01) : [...PAD_ZOOMS].reverse().find(v => v < z - 0.01);
    if (next) this.setZoom(next);
  },
  inkColor(c) { return c === 'ink' ? (this.inkCol || (this.inkCol = getComputedStyle(document.body).getPropertyValue('--text').trim() || '#111')) : c; },
  accentColor() { return this.accentCol || (this.accentCol = getComputedStyle(document.body).getPropertyValue('--accent').trim() || '#7dd3fc'); },
  redraw() {
    const c = this.ctx, dpr = this.dpr || 1;
    const [sl, st] = this.scroll();
    this.sl = sl; this.st = st;
    const pg = this.pg();
    const bgCol = this.paperBg || (this.paperBg = getComputedStyle($('.pad-body', this.el)).backgroundColor || '#fff');
    const lineCol = this.lineCol || (this.lineCol = getComputedStyle(document.body).getPropertyValue('--line').trim() || '#ccc');
    const paperCol = this.paperLineCol || (this.paperLineCol = getComputedStyle(document.body).getPropertyValue('--muted').trim() || lineCol);
    const paperAlpha = document.documentElement.dataset.theme === 'dark' ? 0.56 : 0.46;
    // tela opaca: sfondo esterno
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = bgCol;
    c.fillRect(0, 0, this.VW, this.VH);
    if (!pg.inf) {
      // Leggera ombra sul fondale fuori dai fogli A4 (così allo zoom indietro i bordi del foglio sono chiarissimi)
      c.fillStyle = document.documentElement.dataset.theme === 'dark' ? 'rgba(0, 0, 0, 0.28)' : 'rgba(15, 23, 42, 0.06)';
      c.fillRect(0, 0, this.VW, this.VH);
    }
    // da qui in poi si disegna nelle coordinate del foglio, spostate dello scorrimento
    const OX = this.OX || 0, OY = this.OY || 0;
    c.setTransform(dpr, 0, 0, dpr, (OX - sl) * dpr, (OY - st) * dpr);
    const vis = [sl - OX, st - OY, sl - OX + this.VW, st - OY + this.VH];
    if (!pg.inf) {
      const sheetW = this.PW || this.W;
      const sheetH = this.PH || Math.round(PAD_A4 * this.W);
      // Superficie reale del foglio A4
      c.fillStyle = bgCol;
      c.fillRect(0, 0, sheetW, sheetH);
      padPaper(c, this.W, sheetH, this.bg(), paperCol, paperAlpha, vis, [0, 0, sheetW, sheetH]);
      // Bordo esterno nitido del foglio A4
      c.save();
      c.strokeStyle = lineCol;
      c.globalAlpha = 0.85;
      c.lineWidth = 1;
      c.strokeRect(0.5, 0.5, Math.max(1, sheetW - 1), Math.max(1, sheetH - 1));
      // Se ci sono vecchi tratti oltre la larghezza A4 standard (1.0), mostra la guida leggera del margine A4
      if (this.overflowX && sheetW > this.W + 6) {
        c.strokeStyle = this.inkColor('ink');
        c.globalAlpha = 0.16;
        c.setLineDash([4, 6]);
        c.beginPath(); c.moveTo(this.W + 0.5, 0); c.lineTo(this.W + 0.5, sheetH); c.stroke();
      }
      // v4.47: separatori precisi solo tra i fogli A4 realmente presenti (niente pagine fantasma allo zoom indietro)
      const step = PAD_A4 * this.W;
      const nPages = this.NA4 || 1;
      c.strokeStyle = this.inkColor('ink');
      c.globalAlpha = 0.34;
      c.lineWidth = 1.25;
      c.setLineDash([8, 6]);
      c.fillStyle = this.inkColor('ink');
      c.font = '600 11px system-ui, sans-serif';
      c.textAlign = 'right';
      for (let k = 1; k < nPages; k++) {
        const y = Math.round(k * step) + 0.5;
        if (y < vis[1] - 24 || y > vis[3] + 24) continue;
        c.beginPath(); c.moveTo(0, y); c.lineTo(sheetW, y); c.stroke();
        c.fillText(`A4 · ${k + 1}`, Math.min(sheetW, this.W) - 8, y + 14);
      }
      c.restore();
    } else {
      padPaper(c, this.W, this.H, this.bg(), paperCol, paperAlpha, vis, [-OX, -OY, (this.SW || this.W) - OX, this.H - OY]);
    }
    const W = this.W, m = 4;
    const qp = this.quiz ? this.quizPlan() : null;
    this.quizMasks = qp ? qp.masks : null;
    for (const s of this.pg().strokes) {
      if (qp && qp.hide.has(s)) continue;
      const b = this.bbOf(s);
      if (b[2] * W < vis[0] - m || b[0] * W > vis[2] + m || b[3] * W < vis[1] - m || b[1] * W > vis[3] + m) continue;
      this.drawStroke(s);
    }
    if (qp) { this.drawQuizMasks(qp.masks); this.drawAttempts(); this.drawGrades(); this.hideSelBar(); }
    else { this.drawLinks(); this.drawSel(); }
    this.drawOrdBadges();
    if (this.ted) this.ted.place();
  },
  bg() { return (this.data && this.data.bg) || this.prefs().bg || 'lines'; },
  paintBg() {
    const b = this.el && $('[data-pa="bg"]', this.el);
    if (!b) return;
    const k = this.bg();
    b.innerHTML = k === 'dots' ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h16v16H4z"/><circle cx="9" cy="9" r="1"/><circle cx="15" cy="9" r="1"/><circle cx="9" cy="15" r="1"/><circle cx="15" cy="15" r="1"/></svg>' : k === 'grid' ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h16v16H4zM4 9.3h16M4 14.6h16M9.3 4v16M14.6 4v16"/></svg>' : k === 'plain' ? '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="2"/></svg>' : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h16v16H4zM4 9.3h16M4 14.6h16"/></svg>';
    b.title = `Sfondo: ${{ grid: 'quadretti', dots: 'puntini', plain: 'bianco', lines: 'righe' }[k] || 'righe'} (tocca per cambiare)`;
  },
  /* v4.79: si vede cosa è collegato: il nodo scelto illumina i suoi rami (quello che si sposta con lui),
     le estremità rimaste appena fuori da un nodo hanno un cerchietto arancione, e mentre tracci una linea
     il nodo a cui si aggancerà si accende */
  drawLinks() {
    const pg = this.pg(), W = this.W, c = this.ctx, acc = this.accentColor();
    const nodes = pg.strokes.filter(padClosed);
    if (!nodes.length) return;
    const ring = (n, dash) => { const b = padBox(n).map(v => v * W); c.save(); c.setLineDash(dash ? [5, 4] : []); c.strokeStyle = acc; c.lineWidth = 2; c.globalAlpha = 0.85; c.beginPath(); c.roundRect ? c.roundRect(b[0] - 5, b[1] - 5, b[2] - b[0] + 10, b[3] - b[1] + 10, 10) : c.rect(b[0] - 5, b[1] - 5, b[2] - b[0] + 10, b[3] - b[1] + 10); c.stroke(); c.restore(); };
    const glow = a => { c.save(); c.strokeStyle = acc; c.globalAlpha = 0.38; c.lineCap = 'round'; c.lineWidth = Math.max(7, (a.w || 0.003) * W + 6); c.beginPath(); c.moveTo(a.p[0][0] * W, a.p[0][1] * W); c.lineTo(a.p[1][0] * W, a.p[1][1] * W); c.stroke(); c.restore(); };
    const d = this.drawing;
    const n = !d || !(d.move || d.resize) ? this.selNode() : null;
    if (n) {
      const set = new Set([n.id, ...this.subtree(n).map(k => k.id)]);
      const par = this.treeParent(n);
      pg.strokes.forEach(a => { if (padConn(a) && a.a && a.b && ((set.has(a.a) && set.has(a.b)) || (par && ((a.a === par.id && a.b === n.id) || (a.b === par.id && a.a === n.id))))) glow(a); });
      nodes.forEach(o => { if (o !== n && set.has(o.id)) ring(o, true); });
    }
    if (this.flashItem && pg.strokes.includes(this.flashItem.s)) {
      const a = this.flashItem.s; glow(a);
      [a.a, a.b].forEach(id => { const o = id && nodes.find(x => x.id === id); if (o) ring(o, false); });
    }
    // mentre tracci una linea con le forme: i nodi a cui si aggancia
    if (d && d.shape && d.moved && padConn(d.shape)) {
      const A = this.nodeNear(d.shape.p[0]), B = this.nodeNear(d.shape.p[1], A);
      if (A) ring(A, false);
      if (B) ring(B, false);
    }
    // estremità libere vicine a un nodo: sembrano collegate ma non lo sono
    const near = (q, not) => { const o = this.nodeNear(q, not, 44); return o; };
    c.save();
    c.strokeStyle = '#f59e0b'; c.fillStyle = this.paperBg || '#fff'; c.lineWidth = 2;
    pg.strokes.forEach(a => {
      if (!padConn(a) || (a.a && a.b) || (d && d.shape === a)) return;
      const A = a.a && nodes.find(x => x.id === a.a), B = a.b && nodes.find(x => x.id === a.b);
      [[0, a.a, B], [1, a.b, A]].forEach(([i, id, other]) => {
        if (id) return;
        const q = a.p[i];
        if (!near(q, other || null)) return;
        c.beginPath(); c.arc(q[0] * W, q[1] * W, 5, 0, Math.PI * 2); c.fill(); c.stroke();
      });
    });
    c.restore();
  },
  // selezione del lazo: riquadro tratteggiato attorno ai tratti scelti
  drawSel() {
    const sel = this.sel;
    if (!sel || !sel.length) { this.nodeHandles = null; this.hideSelBar(); return; }
    const W = this.W;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    sel.forEach(s => s.p.forEach(q => { x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); }));
    const pad = 8;
    this.selBox = [x0 * W - pad, y0 * W - pad, (x1 - x0) * W + pad * 2, (y1 - y0) * W + pad * 2];
    const c = this.ctx;
    c.save();
    c.setLineDash([6, 4]);
    c.strokeStyle = this.accentColor();
    c.lineWidth = 1.5;
    c.strokeRect(...this.selBox);
    // maniglia per ridimensionare, nell’angolo in basso a destra
    const [bx, by, bw, bh] = this.selBox;
    c.setLineDash([]);
    c.fillStyle = c.strokeStyle;
    c.fillRect(bx + bw - 7, by + bh - 7, 14, 14);
    c.restore();
    if (!(this.drawing && (this.drawing.move || this.drawing.resize))) this.drawHandles(); else this.nodeHandles = null;
    this.paintSelBar();
  },
  drawStroke(s, from = 1, finish = true) {
    const c = this.ctx, W = this.W;
    if (s.k === 'shape' || s.k === 'text') { if (!(this.ted && this.ted.s === s)) padDrawItem(c, s, W, this.inkColor(s.c)); return; }
    if (s.k === 'hl') { padHlPath(c, s, W); return; }
    padDrawPenStroke(c, s, W, this.inkColor(s.c), from, finish);
  },
  bindDraw() {
    const cv = this.canvas;
    // la posizione del foglio si legge una volta quando appoggi la penna, non a ogni movimento
    let rect = null;
    const pos = e => {
      const r = rect || cv.getBoundingClientRect();
      const sl = rect ? rect.sl : this.scroll()[0], st = rect ? rect.st : this.scroll()[1];
      const pr = e.pointerType === 'pen' ? (typeof e.pressure === 'number' && e.pressure > 0 ? Math.min(1, e.pressure) : 0.08) : 0.5;
      return [(e.clientX - r.left + sl - (this.OX || 0)) / this.W, (e.clientY - r.top + st - (this.OY || 0)) / this.W, pr];
    };
    const erase = pt => {
      const pg = this.pg();
      const rad = 12 / this.W;
      const before = pg.strokes.length;
      if (this.eraseMode === 'area') {
        // per area: tolgo solo i punti sotto la gomma e divido il tratto in pezzi
        let changed = false;
        const out = [];
        pg.strokes.forEach(s => {
          const hit = q => Math.hypot(q[0] - pt[0], q[1] - pt[1]) < rad + s.w / 2;
          // forme e testi si cancellano interi
          if (s.k === 'shape' || s.k === 'text') { if (padPts(s).some(hit)) changed = true; else out.push(s); return; }
          if (!s.p.some(hit)) { out.push(s); return; }
          changed = true;
          let run = [];
          s.p.forEach(q => { if (hit(q)) { if (run.length > 1) out.push({ ...s, p: run }); run = []; } else run.push(q); });
          if (run.length > 1) out.push({ ...s, p: run });
        });
        if (changed) {
          if (!this.drawing || !this.drawing.snap) { this.pushUndo({ type: 'erase', page: this.page, strokes: pg.strokes }); if (this.drawing) this.drawing.snap = true; }
          pg.strokes = out;
          this.redraw();
          this.saveSoon();
        }
        return;
      }
      const keep = pg.strokes.filter(s => !padPts(s).some(q => Math.hypot(q[0] - pt[0], q[1] - pt[1]) < rad + (s.w || 0)));
      if (keep.length !== before) {
        this.pushUndo({ type: 'erase', page: this.page, strokes: pg.strokes });
        pg.strokes = keep;
        this.redraw();
        this.saveSoon();
      }
    };
    const body = () => this.bodyEl || $('.pad-body', this.el);
    const rnd4 = v => Math.round(v * 10000) / 10000;
    const flushDraw = () => {
      this.rafDraw = 0;
      const d = this.drawing;
      if (!d || !d.s) return;
      const n = d.s.p.length;
      if (d.drawn >= n) return;
      if (d.s.k === 'hl') {
        this.liveHl(d.s, d.drawn);
      } else {
        const dpr = this.dpr || 1;
        this.ctx.setTransform(dpr, 0, 0, dpr, ((this.OX || 0) - this.sl) * dpr, ((this.OY || 0) - this.st) * dpr);
        if (n === 1) this.drawStroke(d.s, 1, true);
        else this.drawStroke(d.s, Math.max(1, d.drawn), false);
      }
      d.drawn = n;
    };
    const scheduleDraw = () => { if (!this.rafDraw) this.rafDraw = requestAnimationFrame(flushDraw); };
    // due dita: pizzico per lo zoom (mentre pizzichi il foglio si ingrandisce subito, poi si ridisegna nitido)
    const fingers = new Map();
    let pinch = null;
    const startPinch = () => {
      const [a, b] = [...fingers.values()];
      const r = body().getBoundingClientRect();
      const d = this.drawing;
      // il dito che stava scrivendo non lascia il segno
      if (this.rafDraw) { cancelAnimationFrame(this.rafDraw); this.rafDraw = 0; }
      if (d && d.s) { const pg = this.pg(); pg.strokes = pg.strokes.filter(x => x !== d.s); this.clearLive(); this.redraw(); }
      if (d && d.hold) clearTimeout(d.hold);
      this.drawing = null;
      const fx0 = (a.x + b.x) / 2 - r.left;
      const fy0 = (a.y + b.y) / 2 - r.top;
      pinch = { d0: Math.max(10, Math.hypot(a.x - b.x, a.y - b.y)), fx0, fy0, fx: fx0, fy: fy0, dx: 0, dy: 0, k: 1, mx0: (a.x + b.x) / 2, my0: (a.y + b.y) / 2, sl: body().scrollLeft, st: body().scrollTop };
      this.pinchMoved = false;
      const pv = $('.pad-view', this.el);
      pv.style.transformOrigin = `${fx0}px ${fy0}px`;
      pv.style.transform = 'translate(0px, 0px) scale(1)';
    };
    const movePinch = () => {
      const [a, b] = [...fingers.values()];
      if (!a || !b) return;
      const r = body().getBoundingClientRect();
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      pinch.fx = mx - r.left;
      pinch.fy = my - r.top;
      pinch.dx = mx - pinch.mx0;
      pinch.dy = my - pinch.my0;
      pinch.k = Math.max(PAD_ZOOMS[0] / (this.zoom || 1), Math.min(PAD_ZOOMS[PAD_ZOOMS.length - 1] / (this.zoom || 1), Math.hypot(a.x - b.x, a.y - b.y) / pinch.d0));
      if (Math.abs(pinch.k - 1) > 0.03 || Math.hypot(pinch.dx, pinch.dy) > 6) this.pinchMoved = true;
      // Trasformazione GPU pura senza ridisegnare mentre pizzichi: zero scatti e zero sdoppiamenti
      $('.pad-view', this.el).style.transform = `translate(${pinch.dx.toFixed(1)}px, ${pinch.dy.toFixed(1)}px) scale(${pinch.k.toFixed(4)})`;
    };
    const endPinch = () => {
      const p = pinch;
      pinch = null;
      const pv = $('.pad-view', this.el);
      pv.style.transform = '';
      pv.style.transformOrigin = '';
      if (!p) return;
      if (Math.abs(p.k - 1) > 0.03) {
        this.setZoom((this.zoom || 1) * p.k, p.fx0, p.fy0, p.fx, p.fy);
      } else if (Math.hypot(p.dx, p.dy) > 2) {
        body().scrollLeft = Math.max(0, p.sl - p.dx);
        body().scrollTop = Math.max(0, p.st - p.dy);
        this.redraw();
      }
    };
    body().addEventListener('wheel', e => {
      if (!(e.ctrlKey || e.metaKey) || !this.isOpen()) return;
      e.preventDefault();
      const r = body().getBoundingClientRect();
      const dy = Math.max(-180, Math.min(180, e.deltaY));
      this.setZoom((this.zoom || 1) * Math.exp(-dy * 0.0025), e.clientX - r.left, e.clientY - r.top);
    }, { passive: false });
    cv.addEventListener('pointerdown', e => {
      if (e.button > 0 && !penErases(e)) return;
      if (e.pointerType === 'pen') this.penSeen = true;
      if (this.saveT) { clearTimeout(this.saveT); this.saveT = 0; }
      e.preventDefault();
      { const r = cv.getBoundingClientRect(); const [sl, st] = this.scroll(); rect = { left: r.left, top: r.top, sl, st }; }
      try { cv.setPointerCapture(e.pointerId); } catch { /* niente */ }
      if (e.pointerType === 'touch') {
        fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (fingers.size === 2) { startPinch(); return; }
        if (fingers.size > 2 || pinch) return;
      }
      // v4.76: ripasso della mappa: un tocco su un ? lo scopre (o lo ricopre); per il resto il foglio scorre e non si scrive
      if (this.quiz && this.quiz.build && this.quiz.phase === 'write' && (e.pointerType !== 'touch' || !(this.penOnly || this.penSeen))) {
        const pt = pos(e);
        if (penErases(e) || this.tool === 'eraser') {
          const r = 16 / this.W;
          this.quiz.att = this.quiz.att.filter(st => !st.p.some(q => Math.hypot(q[0] - pt[0], q[1] - pt[1]) < r));
          this.drawing = { id: e.pointerId, attErase: true };
          this.redraw();
          return;
        }
        const qm = this.quizHit(pt);
        const st = { c: 'acc', w: this.sizeNow(), p: [[rnd4(pt[0]), rnd4(pt[1]), rnd4(pt[2])]], node: qm && qm.n ? qm.id : null };
        this.quiz.att.push(st);
        this.drawing = { id: e.pointerId, att: st };
        return;
      }
      if (this.quiz && this.quiz.build && this.quiz.phase === 'cmp') {
        const qm = this.quizHit(pos(e));
        if (qm) { if (this.quiz.rev.has(qm.id)) this.quiz.rev.delete(qm.id); else this.quiz.rev.add(qm.id); this.redraw(); return; }
        this.drawing = { id: e.pointerId, pan: true, x0: e.clientX, y0: e.clientY, sl: body().scrollLeft, st: body().scrollTop, shX: this.shX || 0, shY: this.shY || 0 };
        return;
      }
      if (this.quiz) {
        const qm = this.quizHit(pos(e));
        if (qm) { if (this.quiz.rev.has(qm.id)) this.quiz.rev.delete(qm.id); else this.quiz.rev.add(qm.id); this.redraw(); return; }
        this.drawing = { id: e.pointerId, pan: true, x0: e.clientX, y0: e.clientY, sl: body().scrollLeft, st: body().scrollTop, shX: this.shX || 0, shY: this.shY || 0 };
        return;
      }
      // con la mano, o con le dita quando scrivi con la penna, il foglio scorre
      if (this.tool === 'hand' || ((this.penOnly || this.penSeen) && e.pointerType === 'touch')) {
        this.drawing = { id: e.pointerId, pan: true, x0: e.clientX, y0: e.clientY, sl: body().scrollLeft, st: body().scrollTop, shX: this.shX || 0, shY: this.shY || 0 };
        // anche il dito fermo su un riquadro lo sceglie
        const lpN = this.nodeAt(pos(e));
        if (lpN) this.longPress(this.drawing, e, lpN);
        return;
      }
      // v4.78: le caselle in cui hai appena scritto si adattano quando tocchi altrove
      if (this.fitPend && this.fitPend.m.size) this.flushFit(this.pendAt(pos(e), 0.05));
      if (this.autoConv && this.autoConv.size) {
        const ptA = pos(e), keep = [...this.autoConv.values()].find(v => { const b = padBox(v.it), m = 0.05; return padClosed(v.it) ? ptA[0] >= b[0] - m && ptA[0] <= b[2] + m && ptA[1] >= b[1] - m && ptA[1] <= b[3] + m : this.segDist(ptA, v.it) * this.W < 80; });
        this.autoFlush(keep ? keep.it.id : null);
      }
      const pt = pos(e);
      if (this.tool === 'eraser' || penErases(e)) { this.drawing = { id: e.pointerId, erase: true }; erase(pt); return; }
      if (this.ted) { this.ted.commit(); }
      const pxS = pt[0] * this.W, pyS = pt[1] * this.W, sb = this.selBox;
      const onSel = !!(this.sel && this.sel.length && sb && ((pxS >= sb[0] && pxS <= sb[0] + sb[2] && pyS >= sb[1] && pyS <= sb[1] + sb[3]) || (Math.abs(pxS - (sb[0] + sb[2])) < 18 && Math.abs(pyS - (sb[1] + sb[3])) < 18)));
      const onCorner = !!(this.sel && this.sel.length && sb && Math.abs(pxS - (sb[0] + sb[2])) < 18 && Math.abs(pyS - (sb[1] + sb[3])) < 18);
      // v4.74: le maniglie attorno al nodo scelto: ＋ fa un ramo (tocca, o trascina dove vuoi), la presa sposta il nodo con i suoi rami
      // v5.10: mentre scrivi a mano in un nodo, i ＋ attorno non “rubano” le lettere scritte lì vicino
      const writingHere = this.tool === 'shape' && this.nodeInk() === 'hand' && this.lastInk && this.lastInk.n === this.selNode() && Date.now() - this.lastInk.t < 2500;
      const hh = !writingHere && (!onCorner || ['pen', 'hl'].includes(this.tool)) && ['shape', 'lasso', 'text', 'pen', 'hl'].includes(this.tool) ? this.hitHandle(pxS, pyS) : null;
      if (hh === 'grip') {
        const pg = this.pg();
        this.pushUndo({ type: 'clear', page: this.page, strokes: pg.strokes.map(x => ({ ...x, p: x.p.map(q => q.slice()) })), keepSel: true });
        this.detachSel();
        const n = this.selNode();
        const items = new Set(this.sel);
        if (n) { const own = this.claimInk(); [n, ...this.subtree(n)].forEach(k => { items.add(k); this.contentsOf(k, own).forEach(o => items.add(o)); }); }
        const pm = this.prepMove([...items]);
        this.drawing = this.withSnap({ id: e.pointerId, move: true, last: pt, items: pm.items, free: pm.free }, n);
        this.hideSelBar();
        return;
      }
      if (onCorner && ['pen', 'hl'].includes(this.tool) && this.selNode()) { this.startNodeResize(e, pt); return; }
      if (hh) {
        this.drawing = { id: e.pointerId, branch: true, node: this.selNode(), dir: hh, cur: pt, x: e.clientX, y: e.clientY };
        this.hideSelBar();
        return;
      }
      // v4.74: “Nei nodi scrivo a mano”: con le forme, la penna dentro un nodo scrive (e il nodo si allarga)
      // v4.75: con una freccia scelta, scrivendo a mano lì vicino la scritta si attacca alla freccia
      const selArrow = this.tool === 'shape' && this.nodeInk() === 'hand' && this.sel && this.sel.length === 1 && padConn(this.sel[0]) ? this.sel[0] : null;
      const labelArrow = selArrow && !this.nodeAt(pt) && this.segDist(pt, selArrow) * this.W < 80 ? selArrow : null;
      // v5.10: continuando a scrivere appena fuori dal bordo del nodo in cui stai scrivendo, resti in quel nodo
      const nearInk = () => {
        const n = this.selNode();
        if (!n) return null;
        const b = padBox(n), m = 0.05;
        return pt[0] >= b[0] - m && pt[0] <= b[2] + m && pt[1] >= b[1] - m * 0.6 && pt[1] <= b[3] + m * 0.6 ? n : null;
      };
      const inkNode = this.tool === 'shape' && this.nodeInk() === 'hand' && !onCorner && !labelArrow ? (this.nodeAt(pt) || nearInk()) : null;
      if (!inkNode && !labelArrow && (this.tool === 'lasso' || ((this.tool === 'shape' || this.tool === 'text') && onSel))) {
        const px = pt[0] * this.W, py = pt[1] * this.W;
        const b = this.selBox;
        // sulla maniglia: ridimensiono; dentro la selezione: la sposto; fuori: nuovo lazo
        if (this.sel && this.sel.length && b && Math.abs(px - (b[0] + b[2])) < 18 && Math.abs(py - (b[1] + b[3])) < 18) {
          const pg = this.pg();
          // v4.78: un riquadro si ridimensiona da solo, senza rimpicciolire la scritta, e anche solo in larghezza o in altezza
          if (this.selNode()) { this.startNodeResize(e, pt); return; }
          this.pushUndo({ type: 'clear', page: this.page, strokes: pg.strokes.map(s => ({ ...s, p: s.p.map(q => q.slice()) })) });
          const ox = (b[0] + 8) / this.W, oy = (b[1] + 8) / this.W;
          this.detachSel();
          this.drawing = { id: e.pointerId, resize: true, ox, oy, d0: Math.hypot(pt[0] - ox, pt[1] - oy) || 0.001, orig: this.sel.map(s => ({ s, p: s.p.map(q => q.slice()), w: s.w, fs: s.fs })) };
          this.hideSelBar();
          return;
        }
        if (this.sel && this.sel.length && b && px >= b[0] && px <= b[0] + b[2] && py >= b[1] && py <= b[1] + b[3]) {
          const pg = this.pg();
          this.pushUndo({ type: 'clear', page: this.page, strokes: pg.strokes.map(s => ({ ...s, p: s.p.map(q => q.slice()) })), keepSel: true });
          this.detachSel();
          // v4.74: un nodo si sposta insieme ai suoi rami
          const n = this.selNode();
          const items = new Set(this.sel);
          if (n) { const own = this.claimInk(); [n, ...this.subtree(n)].forEach(k => { items.add(k); this.contentsOf(k, own).forEach(o => items.add(o)); }); }
          const pm = this.prepMove([...items]);
          this.drawing = this.withSnap({ id: e.pointerId, move: true, last: pt, start: pt, items: pm.items, free: pm.free, tapNode: n }, n);
          this.hideSelBar();
        } else {
          this.sel = null;
          this.selBox = null;
          this.drawing = { id: e.pointerId, lasso: [pt] };
          this.redraw();
        }
        return;
      }
      if (this.tool === 'text') { this.drawing = { id: e.pointerId, textTap: pt }; return; }
      if (this.tool === 'shape' && !inkNode && !labelArrow) {
        const q = pt.slice(0, 2).map(v => +v.toFixed(4));
        const s = { k: 'shape', sh: this.shape, id: uid(), c: this.color, w: this.sizeNow(), p: [[q[0], q[1], 0.5], [q[0], q[1], 0.5]] };
        if (this.fill && padClosed(s)) s.f = 1;
        const hadSel = !!(this.sel && this.sel.length);
        this.sel = null; this.selBox = null; this.nodeHandles = null;
        this.pg().strokes.push(s);
        this.drawing = { id: e.pointerId, shape: s, x: e.clientX, y: e.clientY, pt0: pt, hadSel };
        if (hadSel) this.redraw();
        return;
      }
      const wasSel = !!(inkNode && this.sel && this.sel[0] === inkNode);
      const snap0 = inkNode ? this.snap() : null;
      this.sel = null;
      this.selBox = null;
      if (this.dupBtn && !this.dupBtn.hidden) this.dupBtn.hidden = true;
      const hl = this.tool === 'hl';
      const p0 = [rnd4(pt[0]), rnd4(pt[1]), rnd4(pt[2])];
      const s = hl ? { c: this.hlColor, w: +(this.sizeNow() * 3.2).toFixed(5), k: 'hl', p: [p0] } : { c: this.color, w: this.sizeNow(), p: [p0] };
      this.drawing = { id: e.pointerId, s, x: e.clientX, y: e.clientY, drawn: 0, minX: p0[0], maxX: p0[0], minY: p0[1], maxY: p0[1] };
      if (inkNode) { Object.assign(this.drawing, { inkNode, wasSel, snap0 }); if (wasSel) this.redraw(); }
      // v4.77: penna ferma mezzo secondo su un riquadro: lo scegli (compaiono i ＋ e la barra), senza cambiare strumento
      const lpNode = ['pen', 'hl'].includes(this.tool) && !inkNode && !labelArrow ? this.nodeAt(pt) : null;
      if (lpNode) this.longPress(this.drawing, e, lpNode);
      if (labelArrow) { this.drawing.labelArrow = labelArrow; this.redraw(); }
      this.pg().strokes.push(s);
      scheduleDraw();
    });
    cv.addEventListener('pointermove', e => {
      if (e.pointerType === 'touch' && fingers.has(e.pointerId)) { fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pinch) { e.preventDefault(); movePinch(); return; } }
      const d = this.drawing;
      if (!d || e.pointerId !== d.id) return;
      e.preventDefault();
      if (d.lp && Math.hypot(e.clientX - d.lp.x, e.clientY - d.lp.y) > 7) { clearTimeout(d.lp.t); d.lp = null; }
      if (d.pan) { body().scrollTop = d.st + ((this.shY || 0) - d.shY) - (e.clientY - d.y0); body().scrollLeft = d.sl + ((this.shX || 0) - d.shX) - (e.clientX - d.x0); rect = null; return; }
      if (d.attErase) {
        const pt = pos(e), r = 16 / this.W, n0 = this.quiz ? this.quiz.att.length : 0;
        if (this.quiz) this.quiz.att = this.quiz.att.filter(st => !st.p.some(q => Math.hypot(q[0] - pt[0], q[1] - pt[1]) < r));
        if (this.quiz && this.quiz.att.length !== n0) this.redraw();
        return;
      }
      if (d.att) {
        const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
        (evs.length ? evs : [e]).forEach(ev => { const q = pos(ev); d.att.p.push([rnd4(q[0]), rnd4(q[1]), rnd4(q[2])]); });
        if (!d.att.node) { const qm = this.quizHit(pos(e)); if (qm && qm.n) d.att.node = qm.id; }
        if (!this.rafDraw) this.rafDraw = requestAnimationFrame(() => { this.rafDraw = 0; this.redraw(); });
        return;
      }
      if (d.textTap) return;
      if (d.branch) {
        d.cur = pos(e);
        if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 9) return;
        d.moved = true;
        this.redraw();
        this.drawBranchPreview(d);
        return;
      }
      if (d.shape) {
        const pt = pos(e);
        if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 7) return;
        d.moved = true;
        d.shape.p[1] = [+pt[0].toFixed(4), +pt[1].toFixed(4), 0.5];
        this.bbs = null;
        this.redraw();
        return;
      }
      if (d.resizeNode) {
        const pt = pos(e), b0 = d.b0, n = d.n;
        const x1 = Math.max(b0[0] + 0.05, b0[2] + pt[0] - d.pt0[0]), y1 = Math.max(b0[1] + 0.035, b0[3] + pt[1] - d.pt0[1]);
        n.p = [[b0[0], b0[1], 0.5], [+x1.toFixed(4), +y1.toFixed(4), 0.5]];
        // il testo scritto con la tastiera resta al centro, della stessa grandezza
        this.pg().strokes.forEach(o => { if (o.k === 'text' && o.in === n.id) this.boxText(o, (b0[0] + x1) / 2, (b0[1] + y1) / 2); });
        this.relink();
        this.redraw();
        return;
      }
      if (d.resize) {
        const pt = pos(e);
        const k = Math.max(0.15, Math.hypot(pt[0] - d.ox, pt[1] - d.oy) / d.d0);
        d.orig.forEach(o => { o.s.p = o.p.map(q => [+(d.ox + (q[0] - d.ox) * k).toFixed(4), +(d.oy + (q[1] - d.oy) * k).toFixed(4), q[2]]); o.s.w = o.w * k; if (o.fs) o.s.fs = o.fs * k; });
        // le scritte delle frecce scelte si ridimensionano con il resto: per ora non le rimetto a posto
        const keep = (this.sel || []).filter(o => o.on).map(o => [o, o.on]);
        keep.forEach(([o]) => { delete o.on; });
        this.relink();
        keep.forEach(([o, id]) => { o.on = id; });
        this.redraw();
        return;
      }
      if (d.shaped) return;
      if (d.line) {
        // linea dritta: l’estremo segue la penna
        const pt = pos(e);
        d.s.p = [d.s.p[0], pt.map(v => +v.toFixed(4))];
        if (d.s.k === 'hl') { this.clearLive(); this.liveHl(d.s); } else { this.redraw(); }
        return;
      }
      if (d.move) {
        const pt = pos(e);
        let dx = pt[0] - d.last[0], dy = pt[1] - d.last[1];
        d.last = pt;
        // v4.76: il nodo si allinea da solo alla colonna o alla riga dei vicini
        if (d.box0) {
          const [tx, ty, guides] = this.snapOffset(d, pt[0] - d.start0[0], pt[1] - d.start0[1]);
          dx = tx - d.applied[0]; dy = ty - d.applied[1];
          d.applied = [tx, ty];
          d.guides = guides;
        }
        (d.items || this.sel).forEach(s => s.p.forEach(q => { q[0] = +(q[0] + dx).toFixed(4); q[1] = +(q[1] + dy).toFixed(4); }));
        // una scritta spostata da sola cambia il suo posto rispetto alla freccia
        if (d.free) d.free.forEach(o => { if (Array.isArray(o.off)) o.off = [+(o.off[0] + dx).toFixed(4), +(o.off[1] + dy).toFixed(4)]; });
        this.relink();
        this.redraw();
        if (d.guides) this.drawGuides(d.guides);
        return;
      }
      if (d.lasso) {
        const pt = pos(e);
        d.lasso.push(pt);
        const c = this.ctx, W = this.W, dpr = this.dpr || 1;
        c.setTransform(dpr, 0, 0, dpr, ((this.OX || 0) - (this.sl || 0)) * dpr, ((this.OY || 0) - (this.st || 0)) * dpr);
        c.save();
        c.setLineDash([5, 4]);
        c.strokeStyle = this.accentColor();
        c.lineWidth = 1.5;
        const a = d.lasso[d.lasso.length - 2];
        c.beginPath(); c.moveTo(a[0] * W, a[1] * W); c.lineTo(pt[0] * W, pt[1] * W); c.stroke();
        c.restore();
        return;
      }
      const evs = (e.getCoalescedEvents && e.getCoalescedEvents().length) ? e.getCoalescedEvents() : [e];
      let added = false;
      const minStepSq = (1.2 / this.W) ** 2;
      for (const ev of evs) {
        const pt = pos(ev);
        if (d.erase) { erase(pt); continue; }
        const last = d.s.p[d.s.p.length - 1];
        const dx = pt[0] - last[0], dy = pt[1] - last[1];
        if (dx * dx + dy * dy < minStepSq) continue;
        if (e.pointerType === 'pen') pt[2] = last[2] * 0.65 + pt[2] * 0.35;
        const q = [rnd4(pt[0]), rnd4(pt[1]), rnd4(pt[2])];
        d.s.p.push(q);
        if (q[0] < d.minX) d.minX = q[0]; else if (q[0] > d.maxX) d.maxX = q[0];
        if (q[1] < d.minY) d.minY = q[1]; else if (q[1] > d.maxY) d.maxY = q[1];
        added = true;
      }
      if (added) scheduleDraw();
      // tieni ferma la penna alla fine del tratto: diventa una linea dritta (come in Samsung Notes)
      if (d.s && !d.line) {
        if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6) {
          d.x = e.clientX; d.y = e.clientY;
          clearTimeout(d.hold);
          const p0 = d.s.p[0], pn = d.s.p[d.s.p.length - 1];
          const far = Math.hypot(pn[0] - p0[0], pn[1] - p0[1]) * this.W;
          // un giro chiuso (la fine vicino all’inizio) tenuto fermo diventa una forma pulita
          const closedLoop = d.s.p.length > 12 && d.s.k !== 'hl' && far < 34 && (d.maxX - d.minX) * this.W > 40 && (d.maxY - d.minY) * this.W > 26;
          if (far > 30 || closedLoop) {
            d.hold = setTimeout(() => {
              if (this.drawing !== d) return;
              if (this.rafDraw) { cancelAnimationFrame(this.rafDraw); this.rafDraw = 0; }
              if (closedLoop) {
                d.line = true; d.shaped = true;
                this.shapeFrom(d.s);
                this.bbs = null;
                this.redraw();
                try { navigator.vibrate && navigator.vibrate(12); } catch { /* niente */ }
                return;
              }
              d.line = true;
              d.s.p = [d.s.p[0], d.s.p[d.s.p.length - 1]];
              d.drawn = d.s.p.length;
              if (d.s.k === 'hl') { this.clearLive(); this.liveHl(d.s); } else this.redraw();
              try { navigator.vibrate && navigator.vibrate(12); } catch { /* niente */ }
            }, 650);
          }
        }
      }
      // scrivendo vicino al fondo dell’ultimo foglio A4, ne aggiunge esattamente uno sotto (indipendente dallo zoom)
      const pg = this.pg();
      if (d.s && !pg.inf) {
        const lastYNorm = d.s.p[d.s.p.length - 1][1];
        const curPgH = padA4Up(pg.h || PAD_A4);
        if (lastYNorm > curPgH - 0.14) {
          if (this.rafDraw) { cancelAnimationFrame(this.rafDraw); this.rafDraw = 0; }
          pg.h = padA4Up(lastYNorm + 0.16);
          const m = padA4Metrics(pg);
          this.NA4 = m.pages;
          this.PH = Math.round(m.h * this.W);
          this.H = Math.max(this.VH || 0, this.PH + 28);
          this.sizeSheet();
          this.redraw();
          d.drawn = d.s.p.length;
        }
      }
    });
    const inPoly = (x, y, poly) => { let inside = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi || 1e-9) + xi) inside = !inside; } return inside; };
    const end = e => {
      if (e.pointerType === 'touch') {
        fingers.delete(e.pointerId);
        if (pinch && fingers.size < 2) { endPinch(); return; }
      }
      const d = this.drawing;
      if (!d || e.pointerId !== d.id) return;
      if (d.lp) { clearTimeout(d.lp.t); d.lp = null; }
      this.drawing = null;
      rect = null;
      if (d.att || d.attErase) { this.redraw(); return; }
      if (d.hold) clearTimeout(d.hold);
      if (this.rafDraw) { cancelAnimationFrame(this.rafDraw); this.rafDraw = 0; }
      if (d.s) {
        this.pushUndo({ type: 'add', page: this.page, s: d.s });
        if (d.s.k === 'hl') { this.clearLive(); this.redraw(); }
        else {
          const dpr = this.dpr || 1;
          this.ctx.setTransform(dpr, 0, 0, dpr, ((this.OX || 0) - this.sl) * dpr, ((this.OY || 0) - this.st) * dpr);
          if (d.s.p.length === 1) { if (!d.drawn) this.drawStroke(d.s, 1, true); }
          else this.drawStroke(d.s, Math.max(1, d.drawn), true);
        }
        this.saveSoon();
      }
      if (d.inkNode) this.afterNodeInk(d);
      // v4.79: con la penna, una linea dritta da un nodo a un altro li collega
      if (d.s && !d.inkNode && !d.labelArrow && this.tool === 'pen' && this.pg().strokes.includes(d.s)) {
        const L = this.inkLink(d.s);
        if (L) { const u = this.undo[this.undo.length - 1]; if (u && u.type === 'add' && u.s === d.s) u.s = L; this.saveSoon(); this.redraw(); d.s = null; }
      }
      if (d.s && !d.labelArrow && (this.tool === 'pen' || d.inkNode) && this.pg().strokes.includes(d.s) && this.nodeFitOn()) {
        // v5.10: anche le lettere che escono dal bordo (o che continuano una parola appena scritta lì) fanno allargare la casella;
        // prima contava solo il centro del tratto, e una parola più lunga della casella non la allargava
        const ctr = [(d.minX + d.maxX) / 2, (d.minY + d.maxY) / 2];
        const pid = this.pendAt(ctr, 0.05);
        const N = d.inkNode || this.nodeAt(ctr) || this.nodeAt(d.s.p[0]) || (pid && this.pg().strokes.find(o => padClosed(o) && o.id === pid)) || null;
        if (N) this.markFit(N, d.s);
      }
      // v5.10: “a mano, poi testo”: la scritta del nodo (o della freccia) va in coda per diventare testo
      if (d.s && this.nodeAuto() && this.pg().strokes.includes(d.s) && !d.s.k) {
        if (d.labelArrow) this.autoQueue(d.labelArrow, d.s);
        else if (d.inkNode || this.tool === 'pen') {
          const ctr = [(d.minX + d.maxX) / 2, (d.minY + d.maxY) / 2];
          const N = d.inkNode || this.nodeAt(ctr) || this.nodeAt(d.s.p[0]) || (this.autoConv && [...this.autoConv.values()].map(v => v.it).find(n => padClosed(n) && (() => { const b = padBox(n), m = 0.05; return ctr[0] >= b[0] - m && ctr[0] <= b[2] + m && ctr[1] >= b[1] - m && ctr[1] <= b[3] + m; })())) || null;
          if (N) { if (!d.s.nd) d.s.nd = N.id; this.autoQueue(N, d.s); }
        }
      }
      if (d.labelArrow && d.s && this.pg().strokes.includes(d.s)) {
        this.attachLabel(d.s, d.labelArrow);
        const pre = this.pg().strokes.filter(x => x !== d.s).map(x => ({ ...x, p: x.p.map(q => q.slice()) }));
        if (this.fitArrow(d.labelArrow)) {
          const u = this.undo[this.undo.length - 1];
          if (u && u.type === 'add' && u.s === d.s) { this.undo.pop(); this.undo.push({ type: 'clear', page: this.page, strokes: pre }); }
        }
        this.saveSoon();
        this.selectItem(d.labelArrow);
      }
      // v4.74: un secondo tocco sul nodo scelto (senza spostarlo) ci scrive dentro con la tastiera
      if (d.move && d.tapNode && this.tool === 'shape' && this.nodeInk() === 'key' && Math.hypot(d.last[0] - d.start[0], d.last[1] - d.start[1]) * this.W < 4) {
        const u = this.undo[this.undo.length - 1];
        if (u && u.keepSel) this.undo.pop();
        this.textIn(d.tapNode);
        return;
      }
      if (d.move && d.free && d.free.length) { const pg = this.pg(); d.free.forEach(o => { const a = pg.strokes.find(x => padConn(x) && x.id === o.on); if (a) this.attachLabel(o, a); }); }
      if (d.resize) { const pg = this.pg(); (this.sel || []).forEach(o => { if (!o.on) return; const a = pg.strokes.find(x => padConn(x) && x.id === o.on); if (a) this.attachLabel(o, a); }); }
      if (d.resizeNode) { this.relink(); this.saveSoon(); if (this.fitPend) this.fitPend.m.delete(d.n.id); this.selectItem(d.n); if (this.pg().inf) this.growInf(); return; }
      if (d.move || d.resize) { this.relink(); this.saveSoon(); this.redraw(); if (d.move && this.pg().inf) this.growInf(); }
      if (d.branch) { if (d.node && this.pg().strokes.includes(d.node)) this.endBranchDrag(d); else this.redraw(); return; }
      if (d.shape) { this.endShape(d); this.growInf(); return; }
      if (d.textTap) { this.textAt(d.textTap); return; }
      if (d.s) {
        if (this.pg().inf) this.growInf();
        else if (d.maxX > 1.01 && Math.round((d.maxX + 0.04) * this.W) > (this.PW || this.W)) {
          const b = body(), sl0 = b.scrollLeft, st0 = b.scrollTop;
          this.layout();
          b.scrollLeft = sl0; b.scrollTop = st0;
          this.redraw();
        }
      }
      if (this.dirty && !this.saveT) this.saveSoon();
      if (d.lasso) {
        // un tocco (senza giro): seleziona quello che c’è sotto; un nodo porta con sé il suo contenuto
        const ext = d.lasso.reduce((m, q) => Math.max(m, Math.hypot(q[0] - d.lasso[0][0], q[1] - d.lasso[0][1])), 0) * this.W;
        if (ext < 8) { this.selectItem(this.hitItem(d.lasso[0])); return; }
        // presi i tratti che stanno per almeno metà dentro il lazo
        const poly = d.lasso;
        const sel = poly.length > 2 ? this.pg().strokes.filter(s => { const pp = padPts(s); return pp.filter(q => inPoly(q[0], q[1], poly)).length >= Math.max(1, pp.length / 2); }) : [];
        this.sel = sel.length ? sel : null;
        this.selNodeId = null;
        this.redraw();
        $('[data-pa="dup"]', this.el).hidden = !sel.length;
        if (sel.length) toast(`${sel.length} ${sel.length === 1 ? 'tratto selezionato' : 'tratti selezionati'}: trascinali, ridimensionali dall’angolo, tocca un colore o uno spessore per cambiarli`);
      }
    };
    cv.addEventListener('pointerup', end);
    cv.addEventListener('pointercancel', end);
    cv.addEventListener('contextmenu', e => e.preventDefault());
    twoFingerTap(cv, () => { if (!this.pinchMoved) this.act('undo'); }, () => this.penOnly || this.penSeen || this.tool === 'hand');
  },
  // l’evidenziatore mentre scrivi va su una tela trasparente sopra il foglio
  liveHl(s, from = 0) {
    // la tela trasparente esiste solo mentre usi l’evidenziatore
    if (this.live.hidden) {
      const lv = this.live, dpr = this.dpr || 1;
      const [sl, st] = this.scroll();
      lv.style.width = `${this.VW}px`; lv.style.height = `${this.VH}px`;
      lv.style.opacity = HL_PASTEL_HEX.has(String(s.c || '').toLowerCase()) ? '0.56' : '0.35';
      lv.width = Math.round(this.VW * dpr); lv.height = Math.round(this.VH * dpr);
      this.lctx.setTransform(dpr, 0, 0, dpr, ((this.OX || 0) - sl) * dpr, ((this.OY || 0) - st) * dpr);
      lv.hidden = false;
      from = 0;
    }
    const c = this.lctx, W = this.W;
    c.save();
    c.strokeStyle = s.c;
    c.lineWidth = Math.max(4, s.w * W);
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.beginPath();
    const pts = s.p.slice(Math.max(0, from - 1));
    pts.forEach((q, i) => (i ? c.lineTo(q[0] * W, q[1] * W) : c.moveTo(q[0] * W, q[1] * W)));
    if (pts.length === 1) c.lineTo(pts[0][0] * W + 0.1, pts[0][1] * W);
    c.stroke();
    c.restore();
  },
  clearLive() {
    if (!this.live || this.live.hidden) return;
    this.live.hidden = true;
    // tela a zero: libera la memoria del tablet
    this.live.width = 0;
    this.live.height = 0;
  },
  async act(a) {
    if (!this.data) return;
    if (['prev', 'next', 'add', 'save', 'archive', 'newmap', 'quiz', 'tosec'].includes(a)) this.flushFit();
    if (a === 'fs') { FullScreen.toggle(); return; }
    if (a === 'full') { this.setFull(!this.isFull(), { gesture: true }); return; }
    if (a === 'archive') { this.flush(); this.forcedCtx = null; if (!this.wide()) this.close(); go('#/pad'); return; }
    if (a === 'pos') {
      const side = !this.side();
      this.setPrefs({ pos: side ? 'side' : 'bottom' });
      this.applyPos();
      this.apply();
      requestAnimationFrame(() => this.layout());
      toast(side ? 'Blocco note accanto: trascina il bordo per allargarlo' : 'Blocco note sotto: trascina il bordo in alto per alzarlo');
      return;
    }
    if (a === 'zin') { this.stepZoom(1); return; }
    if (a === 'zout') { this.stepZoom(-1); return; }
    if (a === 'z100') { this.setZoom(1); return; }
    if (a === 'fit') { this.fitAll(); return; }
    if (a === 'fill') { this.fill = !this.fill; this.paintTools(); return; }
    if (a === 'nodeink') {
      // v5.10: tastiera → a mano → a mano che diventa testo → tastiera
      const cur = this.prefs().nodeInk === 'auto' ? 'auto' : this.nodeInk();
      const v = cur === 'key' ? 'hand' : cur === 'hand' ? 'auto' : 'key';
      if (v !== 'auto') this.autoFlush();
      this.setPrefs({ nodeInk: v });
      this.paintTools();
      toast(v === 'hand' ? 'Nei nodi scrivi a mano: con le forme, la penna dentro un nodo scrive e il nodo si allarga'
        : v === 'auto' ? `Nei nodi scrivi a mano e diventa testo: quando passi a un altro nodo o ti fermi un attimo, l’AI legge la scritta${AI.ready() ? '' : ' (serve la chiave dell’AI in Impostazioni)'}`
          : 'Nei nodi scrivi con la tastiera: tocca due volte un nodo per scriverci');
      return;
    }
    if (a === 'ink2txt') { if (this.ted) this.ted.commit(); this.inkToTextNow(); return; }
    if (a === 'newmap') { if (this.ted) this.ted.commit(); this.newMap(); return; }
    if (a === 'quiz') { this.setQuiz(!(this.quiz && !this.quiz.build)); return; }
    if (a === 'rebuild') { this.setQuiz(!(this.quiz && this.quiz.build), true); return; }
    if (a === 'ocr') { this.transcribe(); return; }
    if (a === 'nodefit') {
      const on = !this.nodeFitOn();
      this.setPrefs({ nodeFit: on });
      if (!on) this.fitPend = null;
      this.paintTools();
      toast(on ? 'Le caselle si adattano alla scritta quando passi altrove' : 'Caselle fisse: le ridimensioni tu dall’angolo (o con ⊡ Adatta)');
      return;
    }
    if (this.ted) this.ted.commit();
    if (a === 'redo') {
      const r = (this.redoStack || []).pop();
      if (!r) return;
      const pg = this.data.pages[r.page];
      if (r.type === 'add') { pg.strokes.push(r.s); this.undo.push({ type: 'add', page: r.page, s: r.s }); }
      else { this.undo.push({ type: 'clear', page: r.page, strokes: pg.strokes }); pg.strokes = r.strokes; }
      this.sel = null; this.selBox = null;
      if (r.page !== this.page) { this.page = r.page; this.layout(); } else this.redraw();
      this.paintTools();
      this.saveSoon();
      return;
    }
    if (a === 'dup' && this.sel && this.sel.length) {
      const pg = this.pg();
      this.pushUndo({ type: 'clear', page: this.page, strokes: pg.strokes.slice() });
      const off = 14 / this.W;
      const copies = this.sel.map(s => ({ ...s, p: s.p.map(q => [+(q[0] + off).toFixed(4), +(q[1] + off).toFixed(4), q[2]]) }));
      // le copie hanno i loro nomi: le frecce tra nodi copiati restano attaccate alle copie
      const ids = new Map();
      copies.forEach(c2 => { if (c2.id) { const n = uid(); ids.set(c2.id, n); c2.id = n; } });
      copies.forEach(c2 => { ['a', 'b', 'in', 'on', 'nd'].forEach(k => { if (c2[k]) { if (ids.has(c2[k])) c2[k] = ids.get(c2[k]); else { delete c2[k]; if (k === 'on') delete c2.off; } } }); });
      pg.strokes.push(...copies);
      this.sel = copies;
      this.selNodeId = null;
      this.redraw();
      this.saveSoon();
      toast('Selezione duplicata: trascinala dove vuoi');
      return;
    }
    if (a === 'close') this.close();
    else if (a === 'size') {
      if (this.side()) this.apply({ w: this.curW() >= this.maxW() - 4 ? 380 : this.maxW() });
      else this.apply({ hPx: this.curH() >= this.maxH() - 4 ? this.maxH() * 0.45 : this.maxH() });
      this.savePos();
    } else if (a === 'penonly') {
      this.penOnly = !this.penOnly;
      if (this.penOnly && this.tool === 'hand') this.tool = 'pen';
      this.paintTools();
      toast(this.penOnly ? 'Solo penna: scrive la penna, con le dita scorri il foglio' : 'Scrivono anche le dita');
    }
    else if (a === 'undo') {
      const u = this.undo.pop();
      if (!u) return;
      const pg = this.data.pages[u.page];
      // quello che annulli si può ripetere
      this.redoStack = this.redoStack || [];
      if (u.type === 'add') { pg.strokes = pg.strokes.filter(s => s !== u.s); this.redoStack.push({ type: 'add', page: u.page, s: u.s }); }
      else if (u.type === 'erase' || u.type === 'clear') { this.redoStack.push({ type: 'clear', page: u.page, strokes: pg.strokes }); pg.strokes = u.strokes; }
      this.sel = null;
      this.selBox = null;
      if (u.page !== this.page) { this.page = u.page; this.layout(); } else this.redraw();
      this.saveSoon();
    } else if (a === 'clear' && this.sel && this.sel.length) {
      const pg = this.pg();
      const gone = new Set(this.sel);
      const selArrows = this.sel.filter(padConn).length, selAll = this.sel.length;
      // v4.74: con un nodo se ne vanno anche le sue frecce e il suo testo
      const ids = new Set(this.sel.filter(padClosed).map(x => x.id));
      if (ids.size) pg.strokes.forEach(x => { if ((padConn(x) && (ids.has(x.a) || ids.has(x.b))) || (x.k === 'text' && ids.has(x.in))) gone.add(x); });
      const aIds = new Set([...gone].filter(padConn).map(x => x.id));
      if (aIds.size) pg.strokes.forEach(x => { if (x.on && aIds.has(x.on)) gone.add(x); });
      this.pushUndo({ type: 'clear', page: this.page, strokes: pg.strokes });
      pg.strokes = pg.strokes.filter(s => !gone.has(s));
      this.sel = null;
      this.selBox = null;
      this.redraw();
      this.saveSoon();
      toast(ids.size ? (ids.size === 1 ? 'Nodo eliminato' : `${ids.size} nodi eliminati`) : selArrows && selArrows === selAll ? (selArrows === 1 ? 'Freccia eliminata' : `${selArrows} frecce eliminate`) : `${gone.size} ${gone.size === 1 ? 'tratto eliminato' : 'tratti eliminati'}`, '', { label: 'Annulla', fn: () => this.act('undo') });
    } else if (a === 'bg') {
      const order = ['lines', 'grid', 'dots', 'plain'];
      const next = order[(order.indexOf(this.bg()) + 1) % order.length];
      this.data.bg = next;
      this.setPrefs({ bg: next });
      this.paintBg();
      this.redraw();
      this.saveSoon();
      toast(`Sfondo: ${{ grid: 'quadretti', dots: 'puntini', plain: 'bianco', lines: 'righe' }[next]}`);
    } else if (a === 'save') {
      this.flush();
      const m = location.hash.match(/^#\/sec\/([^/]+)/);
      const sec = m && secById(m[1]);
      const ch = await actionSheet('Salva gli appunti a mano', [
        { key: 'png', label: 'Scarica questa pagina come immagine (PNG)' },
        { key: 'pdf', label: `Scarica ${this.data.pages.length > 1 ? `tutte le ${this.data.pages.length} pagine` : 'la pagina'} in un PDF` },
        ...(sec ? [{ key: 'secpart', label: `Metti nella sezione “${sec.title}” solo una parte (la scegli col lazo)` }, { key: 'sec', label: `Metti tutta la pagina nella sezione “${sec.title}”` }] : [])
      ]);
      if (!ch) return;
      const name = (this.title || 'Appunti a mano').replace(/[\\/:*?"<>|]+/g, ' ').trim();
      if (ch === 'png') {
        const cv = padExportCanvas(this.pg(), this.bg());
        cv.toBlob(b => downloadBlob(b, `${name} p${this.page + 1}.png`), 'image/png');
      }
      if (ch === 'pdf') {
        try {
          await ensurePdfLib();
          const doc = await window.PDFLib.PDFDocument.create();
          for (const pg of this.data.pages) {
            if (!pg.strokes.length && this.data.pages.length > 1) continue;
            const cv = padExportCanvas(pg, this.bg());
            if (!pg.inf) {
              const m = padA4Metrics(pg, { trim: true });
              const sliceH = Math.round(cv.height / m.pages);
              for (let k = 0; k < m.pages; k++) {
                const y0 = k * sliceH;
                const sh = k === m.pages - 1 ? cv.height - y0 : sliceH;
                if (sh <= 0) continue;
                const part = document.createElement('canvas');
                part.width = cv.width; part.height = sh;
                part.getContext('2d').drawImage(cv, 0, y0, cv.width, sh, 0, 0, cv.width, sh);
                const png = await doc.embedPng(await new Promise(r => part.toBlob(b => b.arrayBuffer().then(r), 'image/png')));
                const W = 595, H = W * part.height / part.width;
                const page = doc.addPage([W, H]);
                page.drawImage(png, { x: 0, y: 0, width: W, height: H });
              }
            } else {
              const png = await doc.embedPng(await new Promise(r => cv.toBlob(b => b.arrayBuffer().then(r), 'image/png')));
              const W = 595, H = W * cv.height / cv.width;
              const page = doc.addPage([W, H]);
              page.drawImage(png, { x: 0, y: 0, width: W, height: H });
            }
          }
          const bytes = await doc.save();
          downloadBlob(new Blob([bytes], { type: 'application/pdf' }), `${name}.pdf`);
        } catch (err) { toast(err.message || 'Non riesco a creare il PDF', 'err'); }
      }
      if (ch === 'secpart' && sec) {
        if (this.sel && this.sel.length) { await this.selToSection(); return; }
        this.tool = 'lasso';
        this.paintTools();
        toast('Circonda col lazo la parte da mettere nella sezione, poi tocca 📄 Alla sezione (o tocca il nodo centrale della mappa)');
        return;
      }
      if (ch === 'sec' && sec) {
        const target = await pickParagraphForImage(sec, { defaultHeading: 'Appunti a mano' });
        if (!target) return;
        const cv = padExportCanvas(this.pg(), this.bg());
        const im = await saveImage(await canvasToImage(cv, 0.92), sec.notebookId);
        const place = await insertImagesAtParagraph(sec, target, [imageMd(im.id, `Appunti a mano, ${new Date().toLocaleDateString('it-IT')}`)]);
        toast(`Pagina aggiunta a “${sec.title}”${place ? ` › ${place}` : ''}`);
        if (/\/(read|edit)$/.test(location.hash)) route();
      }
    } else if (a === 'clear') {
      const pg = this.pg();
      if (!pg.strokes.length) return;
      this.pushUndo({ type: 'clear', page: this.page, strokes: pg.strokes });
      pg.strokes = [];
      pg.h = PAD_A4;
      this.layout();
      this.saveSoon();
      toast('Pagina svuotata', '', { label: 'Annulla', fn: () => this.act('undo') });
    } else if (a === 'add') {
      const cur = this.pg();
      const ch = await actionSheet('Nuova pagina', [
        { key: 'page', label: 'Foglio A4 (quando arrivi in fondo se ne aggiunge un altro sotto)' },
        { key: 'map', label: 'Mappa: tela infinita con un nodo centrale, pronta per i rami' },
        { key: 'inf', label: 'Tela infinita, per mappe e schemi (si allarga in ogni direzione)' },
        ...(cur.inf ? [] : [{ key: 'conv', label: 'Trasforma questa pagina in tela infinita' }])
      ]);
      if (!ch) return;
      if (ch === 'map') {
        this.data.pages.splice(this.page + 1, 0, { strokes: [], h: PAD_A4, inf: true, ext: [-1.5, -1.5, 2.5, 3] });
        this.page++;
        this.layout();
        this.home();
        this.newMap();
        return;
      }
      if (ch === 'conv') { cur.inf = true; cur.ext = [-1.5, -1.5, 2.5, Math.max(3, (cur.h || 1.6) + 1.5)]; this.layout(); this.home(); this.saveT = 1; this.saveSoon(); toast('Ora questa pagina è una tela infinita: scorri in ogni direzione, ⤢ per vederla tutta'); return; }
      this.data.pages.splice(this.page + 1, 0, ch === 'inf' ? { strokes: [], h: PAD_A4, inf: true, ext: [-1.5, -1.5, 2.5, 3] } : { strokes: [], h: PAD_A4 });
      this.page++;
      this.layout();
      this.home();
      this.saveSoon();
      if (ch === 'inf') { this.tool = 'shape'; this.paintTools(); toast('Tela infinita: le forme sono già pronte. Tocca per mettere un nodo, poi uno dei ＋ attorno'); }
    } else if (a === 'prev' && this.page > 0) { this.page--; this.layout(); this.home(); this.saveSoon(); }
    else if (a === 'next' && this.page < this.data.pages.length - 1) { this.page++; this.layout(); this.home(); this.saveSoon(); }
  },
  init() {
    if (!$('#padFab')) document.body.insertAdjacentHTML('beforeend', '<button type="button" class="pad-fab" id="padFab" aria-label="Apri il blocco note per scrivere a mano" title="Blocco note a mano"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l4-1 11-11-3-3L5 16z"/><path d="M14 6l3 3"/><path d="M13 20h7"/></svg></button>');
    $('#padFab').addEventListener('click', () => this.open());
    window.addEventListener('resize', () => { if (this.isOpen()) { this.applyPos(); this.apply(); } });
    window.addEventListener('pagehide', () => this.flush());
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') this.flush(); });
    if (this.prefs().open && this.wide()) this.open();
  },
  // da route(): cambia foglio se cambia la sezione o la pagina
  onRoute() {
    if (!location.hash.startsWith('#/pad')) this.forcedCtx = null;
    if (this.isOpen()) this.load();
  }
};
Object.assign(Pad, PadX);
/* ---------- v4.51: Modal “Scrivi a mano” con TUTTE le funzioni del Blocco note ---------- */
Pad.openModal = function openFullHandwritingModal({ notebookId, title = 'Scrivi a mano' } = {}) {
  return new Promise(resolve => {
    const root = $('#modalRoot');
    const p = Pad.prefs();
    root.innerHTML = `
      <div class="overlay full">
        <div class="io-editor hw hw-full" role="dialog" aria-modal="true" aria-labelledby="hwFullTitle">
          <header class="pad-head hw-pad-head">
            <div class="pad-title"><strong id="hwFullTitle">${esc(title)}</strong><span class="pad-ctx">Tutte le funzioni del blocco note</span></div>
            <div class="pad-tools" role="toolbar" aria-label="Strumenti">
              <button type="button" class="pad-b" data-pt="pen" aria-label="Penna" title="Penna"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l4-1 11-11-3-3L5 16z"/><path d="M14 6l3 3"/></svg></button>
              <button type="button" class="pad-b" data-pt="hl" aria-label="Evidenziatore" title="Evidenziatore trasparente"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 15l-3 3h6l1-1"/><path d="M9 15l7-11 4 3-7 11z"/><path d="M4 21h16" stroke-width="3" opacity=".45"/></svg></button>
              <button type="button" class="pad-b" data-pt="eraser" aria-label="Gomma" title="Gomma: tocca di nuovo per scegliere tra “per tratto” e “per area”"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 20h12"/><path d="M5.5 15.5 14 7l5 5-7.5 7.5H9z"/></svg></button>
              <button type="button" class="pad-b" data-pt="lasso" aria-label="Lazo" title="Lazo: circonda i tratti per selezionarli, spostarli o ridimensionarli"><svg viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="12" cy="9" rx="8" ry="5.5" stroke-dasharray="3 2.5"/><path d="M7 13.5c-1 2 0 4 2 4.5 1.5.4 1.2 2.4-.5 2.5"/></svg></button>
              <button type="button" class="pad-b" data-pt="shape" aria-label="Forme e frecce" title="Forme e frecce, per mappe e schemi: tocca per mettere un nodo, trascina per disegnarlo"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="9" height="7" rx="2"/><circle cx="17" cy="16.5" r="4"/><path d="M12 9l3 4"/></svg></button>
              <button type="button" class="pad-b" data-pt="text" aria-label="Testo" title="Testo con la tastiera: tocca il foglio, o dentro un nodo"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 6h14M12 6v13M9 19h6"/></svg></button>
              <button type="button" class="pad-b" data-pt="hand" aria-label="Scorri" title="Scorri il foglio con il dito"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V11M11 10V4.5a1.5 1.5 0 0 1 3 0V11M14 10.5V6a1.5 1.5 0 0 1 3 0v7.5a6.5 6.5 0 0 1-6.5 6.5h-.6a6 6 0 0 1-4.9-2.6l-2.7-3.9a1.5 1.5 0 0 1 2.4-1.8L8 15"/></svg></button>
              <span class="pad-zoom" role="group" aria-label="Zoom">
                <button type="button" class="pad-b" data-pa="zout" aria-label="Rimpicciolisci" title="Rimpicciolisci">−</button>
                <button type="button" class="pad-b pad-zv" data-pa="z100" title="Torna al 100%">100%</button>
                <button type="button" class="pad-b" data-pa="zin" aria-label="Ingrandisci" title="Ingrandisci">+</button>
                <button type="button" class="pad-b" data-pa="fit" hidden title="Vedi tutta la tela" aria-label="Vedi tutta la tela">⤢</button>
              </span>
              <span class="pad-sep"></span>
              <span class="pad-pens">${PAD_COLORS.map(([c, l]) => `<button type="button" class="pad-c" data-pc="${c}" aria-label="${l}" title="${l}" style="--c:${c === 'ink' ? 'var(--text)' : c}"></button>`).join('')}</span>
              <span class="pad-hls" hidden>${PAD_HL.map(([c, l, pastel]) => `<button type="button" class="pad-c${pastel ? ' is-pastel' : ''}" data-pc="${c}" aria-label="Evidenziatore ${esc(l.toLowerCase())}" title="${pastel ? 'Stabilo Pastello · ' : ''}${esc(l)}" style="--c:${c}"></button>`).join('')}</span>
              <label class="pad-c pad-custom" title="Un colore a scelta"><input type="color" data-pcustom aria-label="Un colore a scelta"><span aria-hidden="true">+</span></label>
              <span class="pad-sep"></span>
              <span class="pad-size-ctl" role="group" aria-label="Spessore del tratto" title="Spessore del tratto (da 1 a 20)"><button type="button" class="pad-b pad-sbtn" data-ps-step="-0.5" aria-label="Riduci spessore (−0,5)">−</button><input type="range" class="pad-srange" data-ps-range min="1" max="20" step="0.5" value="2.5" aria-label="Spessore del tratto"><button type="button" class="pad-b pad-sbtn" data-ps-step="0.5" aria-label="Aumenta spessore (+0,5)">+</button><span class="pad-sval" data-ps-val>2,5</span></span>
              <span class="pad-sep"></span>
              <button type="button" class="pad-b" data-pa="undo" aria-label="Annulla" title="Annulla (Ctrl+Z)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/></svg></button>
              <button type="button" class="pad-b" data-pa="redo" aria-label="Ripeti" title="Ripeti (Ctrl+Y)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 14 5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/></svg></button>
              <button type="button" class="pad-b" data-pa="dup" hidden aria-label="Duplica la selezione" title="Duplica la selezione"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/></svg></button>
              <button type="button" class="pad-b" data-pa="clear" aria-label="Svuota la pagina" title="Svuota la pagina"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg></button>
              <button type="button" class="pad-b pad-pen" data-pa="penonly" aria-pressed="false" title="Solo penna: il dito e il palmo non scrivono">✍︎</button>
              <span class="pad-sep"></span>
              <button type="button" class="pad-b pad-bg" data-pa="bg" title="Sfondo: righe, quadretti, puntini o bianco" aria-label="Cambia lo sfondo"></button>
              <button type="button" class="pad-b" data-hw-inf aria-pressed="false" title="Passa tra Foglio A4 e Tela infinita">∞</button>
            </div>
            <div class="pad-shapes" role="toolbar" aria-label="Forme" hidden>
              ${PAD_SHAPES.map(([k, l, d]) => `<button type="button" class="pad-b" data-psh="${k}" aria-label="${l}" title="${l}"><svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg></button>`).join('')}
              <span class="pad-sep"></span>
              <button type="button" class="pad-b" data-pa="fill" aria-pressed="false" title="Forme piene o solo bordo" aria-label="Forme piene">◐</button>
              <span class="pad-sep"></span>
              <button type="button" class="pad-b pad-map" data-pa="newmap" title="Una mappa nuova: un nodo centrale da cui far partire i rami">🗺 Nuova mappa</button>
              <button type="button" class="pad-b pad-map" data-pa="nodeink" aria-pressed="false" title="Come scrivi dentro i nodi: con la tastiera o a mano con la penna">⌨ Nei nodi: tastiera</button>
              <button type="button" class="pad-b pad-map" data-pa="nodefit" aria-pressed="true" title="Le caselle si adattano da sole alla scritta quando passi altrove">⊡ Caselle: si adattano</button>
              <button type="button" class="pad-b pad-map" data-pa="quiz" aria-pressed="false" title="Ripassa la mappa: le scritte dei nodi e delle frecce si nascondono, un tocco le scopre">🙈 Ripassa la mappa</button><button type="button" class="pad-b pad-map" data-pa="rebuild" aria-pressed="false" title="Ricostruisci la mappa: restano solo i nodi vuoti e le frecce, riscrivi tu quello che ricordi e poi confronta">✍️ Ricostruisci</button><button type="button" class="pad-b pad-map" data-pa="ocr" title="Mostra la mappa come elenco di testo, letto dall’AI (la scritta a mano resta)">🔤 Trascrivi</button><button type="button" class="pad-b pad-map" data-pa="ink2txt" title="La scritta a mano dei nodi e delle frecce diventa testo (del nodo scelto con i suoi rami, o di tutta la pagina)">Aa In testo</button>
          <button type="button" class="pad-b pad-map" data-pa="quiz" aria-pressed="false" title="Ripassa la mappa: le scritte dei nodi e delle frecce si nascondono, un tocco le scopre">🙈 Ripassa la mappa</button><button type="button" class="pad-b pad-map" data-pa="rebuild" aria-pressed="false" title="Ricostruisci la mappa: restano solo i nodi vuoti e le frecce, riscrivi tu quello che ricordi e poi confronta">✍️ Ricostruisci</button><button type="button" class="pad-b pad-map" data-pa="ocr" title="Mostra la mappa come elenco di testo, letto dall’AI (la scritta a mano resta)">🔤 Trascrivi</button><button type="button" class="pad-b pad-map" data-pa="ink2txt" title="La scritta a mano dei nodi e delle frecce diventa testo (del nodo scelto con i suoi rami, o di tutta la pagina)">Aa In testo</button>
              <span class="pad-shint">Tocca un nodo: attorno compaiono i ＋. Tocca un ＋ per un ramo da quel lato, oppure trascinalo dove vuoi o sopra un altro nodo per collegarli. La presa ✥ sposta il nodo con i suoi rami.</span>
            </div>
            <span class="pad-pn" hidden></span>
            <button type="button" data-pa="prev" hidden></button>
            <button type="button" data-pa="next" hidden></button>
          </header>
          <div class="pad-body hw-pad-body"><div class="pad-view"><canvas class="pad-canvas" aria-label="Foglio per scrivere a mano"></canvas><canvas class="pad-live" aria-hidden="true"></canvas></div><div class="pad-sheet" aria-hidden="true"></div></div>
          <footer class="io-foot hw-pad-foot">
            <label class="check hw-bg-keep"><input type="checkbox" id="hwKeepBg" checked><span>Includi righe/quadretti nell’immagine</span></label>
            <button class="btn ghost" data-hw="no" type="button">Annulla</button>
            <button class="btn primary" data-hw="ok" type="button">Inserisci</button>
          </footer>
        </div>
      </div>`;

    const el = $('.hw-full', root);
    let alive = true;
    const inst = Object.create(Pad);
    Object.assign(inst, {
      el,
      bodyEl: $('.pad-body', el),
      viewEl: $('.pad-view', el),
      sheetEl: $('.pad-sheet', el),
      dupBtn: $('[data-pa="dup"]', el),
      canvas: $('.pad-canvas', el),
      live: $('.pad-live', el),
      key: '',
      title,
      data: { pages: [{ strokes: [], h: PAD_A4 }], bg: p.bg || 'lines', t: Date.now() },
      page: 0,
      tool: p.tool || 'pen',
      color: p.color || 'ink',
      hlColor: p.hlColor || '#fce883',
      size: Math.max(PAD_SIZE_MIN, Math.min(PAD_SIZE_MAX, +p.size || 0.0025)),
      penOnly: !!p.penOnly,
      eraseMode: p.eraseMode || 'stroke',
      zoom: 1,
      shape: p.shape || 'round',
      fill: !!p.fill,
      undo: [],
      redoStack: [],
      drawing: null,
      sel: null,
      selBox: null,
      selBar: null,
      ted: null,
      bbs: null,
      paperBg: '',
      lineCol: '',
      paperLineCol: '',
      inkCol: '',
      accentCol: '',
      saveT: 0,
      dirty: false,
      rafS: 0,
      rafDraw: 0,
      isOpen() { return alive && !!this.el && this.el.isConnected; },
      flush() {},
      saveSoon() {},
      close() { finish(null); }
    });
    inst.ctx = inst.canvas.getContext('2d', { alpha: false }) || inst.canvas.getContext('2d');
    inst.live.hidden = true;
    inst.lctx = inst.live.getContext('2d');

    $('[data-pcustom]', el).addEventListener('input', e => inst.pickColor(e.target.value));
    $('[data-ps-range]', el).addEventListener('input', e => inst.setSizeVal(+e.target.value || 2.5));
    $$('[data-ps-step]', el).forEach(btn => {
      const delta = +btn.dataset.psStep;
      let holdT = 0, repI = 0, held = false, x0 = 0, y0 = 0, skipClickAt = 0;
      const stop = () => { clearTimeout(holdT); clearInterval(repI); holdT = 0; repI = 0; };
      btn.addEventListener('pointerdown', e => {
        if (e.button > 0 || btn.disabled) return;
        held = false; x0 = e.clientX; y0 = e.clientY;
        stop();
        holdT = setTimeout(() => {
          held = true;
          inst.stepSize(delta);
          if (btn.disabled) { stop(); skipClickAt = Date.now(); return; }
          repI = setInterval(() => { inst.stepSize(delta); if (btn.disabled) { stop(); skipClickAt = Date.now(); } }, 110);
        }, 380);
      });
      btn.addEventListener('pointermove', e => { if (holdT && !held && Math.hypot(e.clientX - x0, e.clientY - y0) > 8) stop(); });
      ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => btn.addEventListener(ev, () => { stop(); if (held) skipClickAt = Date.now(); held = false; }));
      btn.addEventListener('click', () => { if (Date.now() - skipClickAt < 400) return; inst.stepSize(delta); });
    });

    el.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.pt) {
        if (b.dataset.pt === 'eraser' && inst.tool === 'eraser') {
          inst.eraseMode = inst.eraseMode === 'area' ? 'stroke' : 'area';
          toast(inst.eraseMode === 'area' ? 'Gomma per area: cancella solo il pezzo che tocchi' : 'Gomma per tratto: cancella il tratto intero');
        }
        inst.tool = b.dataset.pt;
        inst.paintTools();
      } else if (b.dataset.psh) {
        inst.shape = b.dataset.psh; inst.tool = 'shape'; inst.sel = null; inst.selBox = null; inst.redraw(); inst.paintTools();
      } else if (b.dataset.pc) inst.pickColor(b.dataset.pc);
      else if (b.dataset.pa) inst.act(b.dataset.pa);
      else if (b.hasAttribute('data-hw-inf')) {
        const pg = inst.pg();
        if (pg.inf) {
          pg.inf = false;
          delete pg.ext;
          pg.h = padA4Metrics(pg, { trim: true }).h;
          b.setAttribute('aria-pressed', 'false');
          toast('Modalità Foglio A4');
        } else {
          pg.inf = true;
          pg.ext = [-1.5, -1.5, 2.5, Math.max(3, (pg.h || 1.6) + 1.5)];
          b.setAttribute('aria-pressed', 'true');
          toast('Modalità Tela infinita: scorri in ogni direzione, ⤢ per vederla tutta');
        }
        inst.layout();
        inst.home();
      }
    });

    inst.bindDraw();
    inst.bodyEl.addEventListener('scroll', () => {
      if (inst.rafS || !inst.data) return;
      inst.rafS = requestAnimationFrame(() => { inst.rafS = 0; inst.clearLive(); inst.growInf(); inst.redraw(); });
    }, { passive: true });
    const mo = new MutationObserver(() => {
      inst.paperBg = ''; inst.lineCol = ''; inst.paperLineCol = ''; inst.inkCol = ''; inst.accentCol = '';
      if (inst.isOpen() && inst.data) inst.redraw();
    });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-look', 'class'] });
    const ro = new ResizeObserver(() => { if (inst.isOpen()) inst.layout(); });
    ro.observe(inst.bodyEl);

    const onKey = e => {
      if (!alive) return;
      if (e.key === 'Escape') {
        if (inst.ted) { inst.ted.commit(); return; }
        e.preventDefault(); e.stopPropagation(); finish(null); return;
      }
      if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || (e.shiftKey && (e.key === 'z' || e.key === 'Z')))) { e.preventDefault(); e.stopPropagation(); inst.act('redo'); return; }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.stopPropagation(); inst.act('undo'); return; }
      if ((e.ctrlKey || e.metaKey) && (e.key === '+' || e.key === '=')) { e.preventDefault(); e.stopPropagation(); inst.stepZoom(1); return; }
      if ((e.ctrlKey || e.metaKey) && e.key === '-') { e.preventDefault(); e.stopPropagation(); inst.stepZoom(-1); return; }
      if ((e.key === 'Delete' || e.key === 'Backspace') && inst.sel && inst.sel.length && !/^(INPUT|TEXTAREA)$/.test(e.target.tagName)) { e.preventDefault(); inst.act('clear'); }
    };
    document.addEventListener('keydown', onKey, true);

    const finish = val => {
      if (!alive) return;
      alive = false;
      if (inst.ted) { try { inst.ted.commit(); } catch { /* niente */ } }
      if (inst.rafS) cancelAnimationFrame(inst.rafS);
      if (inst.rafDraw) cancelAnimationFrame(inst.rafDraw);
      mo.disconnect();
      ro.disconnect();
      document.removeEventListener('keydown', onKey, true);
      root.innerHTML = '';
      resolve(val);
    };

    $('[data-hw="no"]', el).onclick = () => finish(null);
    $('[data-hw="ok"]', el).onclick = async () => {
      if (inst.ted) inst.ted.commit();
      const pg = inst.pg();
      if (!pg.strokes.length) { toast('Scrivi o disegna qualcosa prima di inserire'); return; }
      try {
        const keepBg = $('#hwKeepBg', el)?.checked !== false;
        const cv = padExportCroppedCanvas(pg, keepBg ? inst.bg() : 'plain', 1600);
        if (!cv) { toast('Scrivi qualcosa prima di inserire'); return; }
        const im = await saveImage(await canvasToImage(cv, 0.92), notebookId);
        finish(im);
      } catch (err) { toast(err.message || 'Non riesco a salvare il disegno', 'err'); }
    };

    inst.paintBg();
    inst.paintTools();
    requestAnimationFrame(() => { if (alive) { inst.layout(); inst.home(); } });
  });
};


/* ---------- v4.35: Archivio completo del Blocco note (per materie, cartelle e fogli PDF) ---------- */
function padArchivePdfSheetSvg(pdf, s) {
  const key = sheetKey(s);
  const w = s.w || 595, h = s.h || 842;
  let bg = '';
  if (s.bg === 'lines') for (let y = 60; y < h - 24; y += 24) bg += `<path d="M28 ${y}H${w - 28}"/>`;
  if (s.bg === 'grid') {
    for (let y = 18; y < h; y += 18) bg += `<path d="M0 ${y}H${w}"/>`;
    for (let x = 18; x < w; x += 18) bg += `<path d="M${x} 0V${h}"/>`;
  }
  if (s.bg === 'dots') {
    for (let y = 24; y < h - 12; y += 18) for (let x = 24; x < w - 12; x += 18) bg += `<circle cx="${x}" cy="${y}" r="1.4" fill="#8aa0bc" stroke="none"/>`;
  }
  const anns = (pdf.annots || []).filter(a => a.page === key);
  const items = anns.map(a => {
    if (a.type === 'hl') return `<g opacity="0.55">${(a.rects || []).map(r => `<rect x="${r[0]}" y="${r[1]}" width="${r[2]}" height="${r[3]}" rx="1.5" fill="${pdfCol(a.color)}"/>`).join('')}</g>`;
    if (a.type === 'ul') return `<g>${(a.rects || []).map(r => `<rect x="${r[0]}" y="${(r[1] + r[3] - 1.6).toFixed(2)}" width="${r[2]}" height="1.6" fill="${pdfCol(a.color, 2)}"/>`).join('')}</g>`;
    if (a.type === 'st') return `<g>${(a.rects || []).map(r => `<rect x="${r[0]}" y="${(r[1] + r[3] * 0.52 - 0.8).toFixed(2)}" width="${r[2]}" height="1.6" fill="${pdfCol(a.color, 2)}"/>`).join('')}</g>`;
    if (a.type === 'ink') {
      const m = inkIsMarker(a);
      const op = m ? (typeof PDF_PASTEL_INKS !== 'undefined' && PDF_PASTEL_INKS.has((a.color || '').toLowerCase()) ? '0.65' : '0.4') : '1';
      return `<path d="${inkPath(a.pts || [])}" fill="none" stroke="${esc(a.color)}" stroke-width="${a.w}" stroke-linecap="${m ? 'square' : 'round'}" stroke-linejoin="round" opacity="${op}"/>`;
    }
    if (a.type === 'shape') return shapeSvg(a, true);
    if (a.type === 'text') return `<g>${String(a.text || '').split('\n').map((l, k) => `<text x="${a.x}" y="${(a.y + (k + 1) * a.fs * 1.25).toFixed(2)}" font-size="${a.fs}" fill="${esc(a.color)}">${esc(l)}</text>`).join('')}</g>`;
    if (a.type === 'occ' && a.rects?.[0]) { const r = a.rects[0]; return `<rect x="${r[0]}" y="${r[1]}" width="${r[2]}" height="${r[3]}" rx="2" fill="#334155" opacity="0.85"/>`; }
    return '';
  }).join('');
  return `<svg class="pad-arch-svg" viewBox="0 0 ${w} ${h}" aria-hidden="true"><rect width="${w}" height="${h}" fill="#fff"/>${bg ? `<g fill="none" stroke="#8aa0bc" stroke-width="1.3">${bg}</g>` : ''}${items}</svg>`;
}

async function viewPadArchive() {
  Pad.flush();
  setView(`<header class="page-head"><div><h1>Blocco note</h1><p class="lede">Carico le pagine scritte…</p></div></header>`);
  const allPads = await PadDB.all();
  const entries = [];
  const thumbMap = new Map();
  let tid = 0;

  // 1) Pagine scritte nel Blocco note (IndexedDB nb-pad)
  Object.entries(allPads || {}).forEach(([key, rec]) => {
    if (!rec || !Array.isArray(rec.pages)) return;
    const isSec = key.startsWith('sec:');
    const sec = isSec ? secById(key.slice(4)) : null;
    const nb = sec ? nbById(sec.notebookId) : null;
    const grp = sec ? groupOf(sec) : null;
    const chain = nb && grp ? [...groupAncestors(nb, grp), grp] : [];
    const bg = rec.bg || Pad.prefs().bg || 'lines';
    const total = rec.pages.length;
    rec.pages.forEach((pg, pi) => {
      if (!pg || !(pg.strokes && pg.strokes.length)) return;
      const id = `pt${++tid}`;
      thumbMap.set(id, { pg, bg });
      entries.push({
        id,
        kind: 'pad',
        key,
        page: pi,
        totalPages: total,
        inf: !!pg.inf,
        strokes: pg.strokes.length,
        updated: rec.t || 0,
        nbId: nb ? nb.id : '',
        nbName: nb ? nb.name : '',
        chain: chain.map(g => ({ id: g.id, name: g.name })),
        secId: sec ? sec.id : '',
        secTitle: sec ? sec.title : (rec.title || (key.startsWith('page:') ? 'Appunti liberi' : 'Sezione rimossa')),
        label: total > 1 ? `Pagina ${pi + 1} di ${total}` : 'Pagina 1',
        search: foldAccents([nb?.name, ...chain.map(g => g.name), sec?.title || rec.title, 'blocco note'].filter(Boolean).join(' '))
      });
    });
  });

  // 2) Fogli inseriti dentro i PDF
  (state.pdfs || []).forEach(pdf => {
    const sheets = Array.isArray(pdf.sheets) ? pdf.sheets : [];
    if (!sheets.length) return;
    const sec = pdf.sectionId ? secById(pdf.sectionId) : null;
    const nb = sec ? nbById(sec.notebookId) : (pdf.notebookId ? nbById(pdf.notebookId) : null);
    const grp = sec ? groupOf(sec) : null;
    const chain = nb && grp ? [...groupAncestors(nb, grp), grp] : [];
    [...sheets].sort((a, b) => sheetKey(a) - sheetKey(b)).forEach(s => {
      const sk = sheetKey(s);
      const nAnn = (pdf.annots || []).filter(a => a.page === sk).length;
      entries.push({
        id: `ps${++tid}`,
        kind: 'pdf',
        pdf,
        sheet: s,
        sheetKey: sk,
        annCount: nAnn,
        updated: s.created || pdf.updated || 0,
        nbId: nb ? nb.id : '',
        nbName: nb ? nb.name : '',
        chain: chain.map(g => ({ id: g.id, name: g.name })),
        secId: sec ? sec.id : '',
        secTitle: sec ? sec.title : pdf.name,
        pdfName: pdf.name,
        label: `Foglio dopo p. ${s.after}${s.k > 1 ? ` (#${s.k})` : ''}`,
        search: foldAccents([nb?.name, ...chain.map(g => g.name), sec?.title, pdf.name, `pagina ${s.after}`, 'pdf foglio'].filter(Boolean).join(' '))
      });
    });
  });

  const padCount = entries.filter(e => e.kind === 'pad').length;
  const pdfCount = entries.filter(e => e.kind === 'pdf').length;
  let filter = 'all';
  let query = '';
  let io = null;

  const fmtWhen = ts => ts ? new Date(ts).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' }) : '';

  const renderCard = it => {
    const meta = it.kind === 'pdf'
      ? `${it.annCount ? `${it.annCount} ${it.annCount === 1 ? 'segno' : 'segni'}` : 'Vuoto'}${it.updated ? ` · ${fmtWhen(it.updated)}` : ''}`
      : `${it.inf ? 'Tela ∞ · ' : ''}${it.strokes} ${it.strokes === 1 ? 'tratto' : 'tratti'}${it.updated ? ` · ${fmtWhen(it.updated)}` : ''}`;
    const thumb = it.kind === 'pdf'
      ? padArchivePdfSheetSvg(it.pdf, it.sheet)
      : `<canvas class="pad-arch-cv" data-pad-thumb="${it.id}" width="240" height="340" aria-hidden="true"></canvas>`;
    const badge = it.kind === 'pdf' ? '<span class="pad-arch-tag is-pdf">PDF</span>' : (it.inf ? '<span class="pad-arch-tag">Tela ∞</span>' : '<span class="pad-arch-tag">Blocco note</span>');
    const sub = it.kind === 'pdf' && it.secId ? `<span class="pad-arch-pdfname">${esc(it.pdfName)}</span>` : '';
    return `<button type="button" class="pad-arch-card" data-arch-open="${it.id}">
      <span class="pad-arch-thumb">${thumb}${badge}</span>
      <span class="pad-arch-info">
        <span class="pad-arch-title">${esc(it.label)}</span>
        ${sub}
        <span class="pad-arch-meta">${esc(meta)}</span>
      </span>
    </button>`;
  };

  const renderNode = (node, depth = 0) => {
    const foldersHtml = [...node.folders.values()].sort((a, b) => a.name.localeCompare(b.name, 'it')).map(f => `
      <details class="pad-arch-folder" open>
        <summary><span class="pad-arch-ficon" aria-hidden="true">📁</span><span class="pad-arch-fname">${esc(f.name)}</span><span class="pill soft">${f.count}</span></summary>
        <div class="pad-arch-fbody">${renderNode(f, depth + 1)}</div>
      </details>`).join('');
    const secsHtml = [...node.groups.values()].sort((a, b) => (b.latest || 0) - (a.latest || 0) || a.title.localeCompare(b.title, 'it')).map(g => `
      <div class="pad-arch-sec">
        <div class="pad-arch-sechead">
          ${g.secId ? `<a class="pad-arch-seclink" href="#/sec/${g.secId}/read">${esc(g.title)}</a>` : `<span class="pad-arch-seclabel">${esc(g.title)}</span>`}
          <span class="muted-inline">${g.items.length} ${g.items.length === 1 ? 'pagina' : 'pagine'}</span>
        </div>
        <div class="pad-arch-grid">${g.items.map(renderCard).join('')}</div>
      </div>`).join('');
    return foldersHtml + secsHtml;
  };

  const buildTree = list => {
    const mkNode = (id, name) => ({ id, name, count: 0, folders: new Map(), groups: new Map() });
    const nbs = new Map();
    const loose = mkNode('__loose', 'Appunti liberi e altre pagine');
    for (const it of list) {
      let cur;
      if (it.nbId) {
        if (!nbs.has(it.nbId)) nbs.set(it.nbId, mkNode(it.nbId, it.nbName || 'Notebook'));
        cur = nbs.get(it.nbId);
        cur.count++;
        for (const f of it.chain) {
          if (!cur.folders.has(f.id)) cur.folders.set(f.id, mkNode(f.id, f.name));
          cur = cur.folders.get(f.id);
          cur.count++;
        }
      } else {
        cur = loose;
        cur.count++;
      }
      const gKey = it.secId ? `sec:${it.secId}` : it.kind === 'pdf' ? `pdf:${it.pdf.id}` : `free:${it.key}`;
      const gTitle = it.secId ? it.secTitle : it.kind === 'pdf' ? `PDF: ${it.pdfName}` : it.secTitle;
      if (!cur.groups.has(gKey)) cur.groups.set(gKey, { title: gTitle, secId: it.secId, latest: 0, items: [] });
      const grp = cur.groups.get(gKey);
      grp.items.push(it);
      if (it.updated > grp.latest) grp.latest = it.updated;
    }
    return { nbs: [...nbs.values()].sort((a, b) => a.name.localeCompare(b.name, 'it')), loose };
  };

  const byId = new Map(entries.map(e => [e.id, e]));

  setView(`
    <header class="page-head">
      <div>
        <h1>Blocco note</h1>
        <p class="lede">${entries.length ? `${entries.length} ${entries.length === 1 ? 'pagina scritta' : 'pagine scritte'} (${padCount} nel blocco note, ${pdfCount} nei PDF), divise per materia e cartelle.` : 'Ancora nessuna pagina scritta a mano.'}</p>
      </div>
      <div class="actions">
        <button class="btn primary" type="button" data-act="pad-quick">✎ Apri foglio rapido</button>
      </div>
    </header>
    ${entries.length ? `
      <div class="pad-arch-bar">
        <input class="input search" type="search" id="padArchQ" placeholder="Cerca per materia, cartella, sezione o PDF…" aria-label="Cerca tra le pagine scritte">
        <div class="pad-arch-filters" role="group" aria-label="Filtra tipo">
          <button class="btn sm primary" type="button" data-af="all">Tutti (${entries.length})</button>
          <button class="btn sm ghost" type="button" data-af="pad">Blocco note (${padCount})</button>
          <button class="btn sm ghost" type="button" data-af="pdf">Fogli PDF (${pdfCount})</button>
        </div>
      </div>
      <div id="padArchTree" class="pad-arch-tree"></div>` : `
      <div class="empty">
        <p>Quando scrivi nel blocco note accanto a una sezione (tasto penna in basso a destra) o aggiungi un foglio per appunti in un PDF, tutte le pagine compaiono qui divise per materia e cartelle.</p>
        <button class="btn primary" type="button" data-act="pad-quick">Apri il blocco note</button>
      </div>`}
  `);

  const paintThumbs = rootEl => {
    if (io) { io.disconnect(); io = null; }
    const drawOne = cv => {
      if (cv.dataset.done) return;
      cv.dataset.done = '1';
      const info = thumbMap.get(cv.dataset.padThumb);
      if (!info) return;
      try {
        const exp = padExportCanvas(info.pg, info.bg, 260);
        const w = 240, h = Math.round(w * PAD_A4);
        cv.width = w; cv.height = h;
        const c = cv.getContext('2d');
        c.fillStyle = '#fff';
        c.fillRect(0, 0, w, h);
        const scale = info.pg.inf ? Math.min(w / exp.width, h / exp.height) : (w / exp.width);
        const dw = exp.width * scale, dh = exp.height * scale;
        const dx = info.pg.inf ? (w - dw) / 2 : 0;
        const dy = info.pg.inf ? (h - dh) / 2 : 0;
        c.drawImage(exp, 0, 0, exp.width, exp.height, dx, dy, dw, dh);
      } catch { /* ignora */ }
    };
    const list = $$('canvas[data-pad-thumb]', rootEl);
    if (!list.length) return;
    if (typeof IntersectionObserver !== 'undefined') {
      io = new IntersectionObserver(ents => {
        ents.forEach(en => { if (en.isIntersecting) { drawOne(en.target); io.unobserve(en.target); } });
      }, { rootMargin: '160px' });
      list.forEach(cv => io.observe(cv));
      addCleanup(() => { if (io) { io.disconnect(); io = null; } });
    } else {
      list.forEach(drawOne);
    }
  };

  const drawTree = () => {
    const box = $('#padArchTree');
    if (!box) return;
    const q = foldAccents(query.trim());
    const filtered = entries.filter(it => (filter === 'all' || it.kind === filter) && (!q || it.search.includes(q)));
    if (!filtered.length) {
      box.innerHTML = '<p class="hint">Nessuna pagina corrisponde al filtro.</p>';
      return;
    }
    const { nbs, loose } = buildTree(filtered);
    let html = nbs.map(nb => `
      <details class="pad-arch-nb" open>
        <summary><span class="pad-arch-dot" style="--h:${hueOf(nb.id)}"></span><span class="pad-arch-nbname">${esc(nb.name)}</span><span class="pill soft">${nb.count}</span></summary>
        <div class="pad-arch-nbbody">${renderNode(nb)}</div>
      </details>`).join('');
    if (loose.count) {
      html += `
        <details class="pad-arch-nb" open>
          <summary><span class="pad-arch-dot is-loose"></span><span class="pad-arch-nbname">${esc(loose.name)}</span><span class="pill soft">${loose.count}</span></summary>
          <div class="pad-arch-nbbody">${renderNode(loose)}</div>
        </details>`;
    }
    box.innerHTML = html;
    paintThumbs(box);
  };

  if (entries.length) {
    drawTree();
    $('#padArchQ')?.addEventListener('input', e => { query = e.target.value; drawTree(); });
    $$('[data-af]').forEach(b => b.addEventListener('click', () => {
      filter = b.dataset.af;
      $$('[data-af]').forEach(x => { x.classList.toggle('primary', x === b); x.classList.toggle('ghost', x !== b); });
      drawTree();
    }));
    $('#padArchTree')?.addEventListener('click', async e => {
      const btn = e.target.closest('[data-arch-open]');
      if (!btn) return;
      const it = byId.get(btn.dataset.archOpen);
      if (!it) return;
      if (it.kind === 'pdf') {
        go(`#/pdf/${it.pdf.id}/${it.sheetKey}`);
        return;
      }
      if (it.secId) {
        Pad.forcedCtx = null;
        Pad.pendingPage = { key: it.key, page: it.page };
        go(`#/sec/${it.secId}/read`);
        setTimeout(() => { if (Pad.isOpen()) Pad.load(); else Pad.open(); }, 60);
      } else {
        await Pad.openAt(it.key, it.secTitle, it.page);
      }
    });
  }
  $$('[data-act="pad-quick"]').forEach(b => b.addEventListener('click', () => { Pad.forcedCtx = null; Pad.open(); }));
}

/* =====================================================================
   v3.29: tutorial a passi al primo avvio e tasti “?” che spiegano ogni parte
   ===================================================================== */
const TUT_KEY = 'nb-tutorial-done';
const TUTORIAL = [
  { icon: '👋', title: 'Benvenuta nel Notebook', html: `Qui trasformi appunti, PDF e slide in materiale da <b>ripassare attivamente</b>: cloze, domande, flashcard, ripetizione a voce.<br><br>Ti bastano due minuti per il giro completo.` },
  { icon: '📲', title: 'Mettilo sulla schermata Home', html: `Così si apre come una vera app e i dati restano al sicuro.<br><br><b>Android:</b> Altro → Impostazioni → <b>Installa l’app</b>, oppure in Chrome menu <b>⋮</b> → <b>Installa app</b>.<br><b>iPhone:</b> in <b>Safari</b> tasto <b>Condividi</b> → <b>Aggiungi alla schermata Home</b>.` },
  { icon: '📒', title: '1. Notebook e argomenti', html: `Crea un <b>notebook</b> per ogni materia.<br><br>Dentro lo dividi in <b>cartelle</b>, come sul computer, una dentro l’altra quante vuoi; le <b>sezioni</b> sono i singoli argomenti che studi e ripassi. Anche una mappa HTML può diventare una sezione.` },
  { icon: '📥', title: '2. Importa', html: `In <b>Importa</b> incolli un testo, carichi un PDF o una mappa XMind e l’app crea le sezioni.<br><br>Un PDF lo dividi ogni tot pagine, a intervalli scelti o <b>per argomenti</b>, leggendo i titoli. Con una chiave AI (Impostazioni) i testi vengono anche formattati, con cloze e domande.` },
  { icon: '🧠', title: '3. Studia una sezione', html: `In alto trovi le schede:<br><br><b>Cloze</b> nasconde i termini chiave · <b>Leggi</b> · <b>Mappe</b> · <b>Pagina bianca</b> e <b>Orale</b>: ripeti e confronta, segnando col semaforo · <b>Domande</b> · <b>Flashcard</b> · <b>Video</b> · <b>Modifica</b>.<br><br>Seleziona del testo in Leggi per evidenziarlo o farne un cloze o una flashcard.` },
  { icon: '🔁', title: '4. Ripassa', html: `Finita una sezione, scegli in fondo:<br><br><b>Segna come studiata in StudyHub</b>: i ripassi li pianifica StudyHub.<br><b>Ripassa nel Notebook</b>: li trovi nella scheda Ripasso.<br><br>Dopo ogni prova tocca <b>Di nuovo</b>, <b>Difficile</b>, <b>Bene</b> o <b>Facile</b>: l’app decide quando riproportela.` },
  { icon: '🩺', title: '5. Gli strumenti clinici', html: `In <b>Altro</b> (sul telefono) trovi le <b>Note cliniche</b> (i quadri clinici, cercabili per sintomo), i <b>Casi clinici</b> (con foto, PDF e la modalità Risolvi), la <b>Medicina di laboratorio</b> (esami, referti e calcoli), la <b>Semeiotica</b> e il <b>Glossario</b>. Sul computer li trovi nella barra a sinistra.<br><br>Sulle immagini puoi creare un’<b>image occlusion</b> o l’esercizio delle <b>etichette</b> da rimettere al posto giusto.` },
  { icon: '📚', title: '6. Fonti e incompleti', html: `In fondo a ogni sezione (in Leggi) aggiungi le <b>fonti</b>.<br><br>Non hai finito, per esempio hai letto una sola fonte? Tocca <b>Segna incompleta</b>: la ritrovi in Altro → <b>Da completare</b>.` },
  { icon: '💾', title: '7. I tuoi dati', html: `Restano su questo dispositivo. Con la <b>sincronizzazione su Google Drive</b> li hai uguali su telefono e computer.<br><br>Ogni tanto fai comunque un <b>backup</b>: Impostazioni → Backup.` },
  { icon: '✨', title: 'Ultimi consigli', html: `Il tasto <span class="help-btn demo" aria-hidden="true">?</span> accanto ai titoli spiega a cosa serve ogni parte.<br><br>Dal menu apri <b>StudyHub</b> qui accanto. La guida completa è in Altro → <b>Guida</b>, dove puoi anche rivedere questo tutorial.` }
];
function openTutorial() {
  let i = 0;
  const sh = openSheet('<div id="tutBox"></div>', { label: 'Tutorial', onClose: () => { try { localStorage.setItem(TUT_KEY, '1'); } catch { /* niente */ } } });
  sh.el.classList.add('tut');
  const draw = () => {
    const s = TUTORIAL[i], last = i === TUTORIAL.length - 1;
    $('#tutBox', sh.el).innerHTML = `
      <div class="tut-icon" aria-hidden="true">${s.icon}</div>
      <h2 class="tut-title">${s.title}</h2>
      <div class="tut-text">${s.html}</div>
      <div class="tut-dots" aria-label="Passo ${i + 1} di ${TUTORIAL.length}">${TUTORIAL.map((_, k) => `<span class="${k === i ? 'on' : ''}"></span>`).join('')}</div>
      <div class="modal-actions">
        ${i ? '<button class="btn ghost" type="button" data-tut="-1">Indietro</button>' : '<button class="btn ghost" type="button" data-tut="skip">Salta</button>'}
        <button class="btn primary" type="button" data-tut="${last ? 'end' : '1'}">${last ? 'Inizia' : 'Avanti'}</button>
      </div>`;
    $('[data-tut]:last-child', sh.el)?.focus({ preventScroll: true });
  };
  sh.el.addEventListener('click', e => {
    const b = e.target.closest('[data-tut]');
    if (!b) return;
    const v = b.dataset.tut;
    if (v === 'skip' || v === 'end') { sh.close(true); return; }
    i = Math.max(0, Math.min(TUTORIAL.length - 1, i + +v));
    draw();
  });
  sh.el.addEventListener('keydown', e => {
    if (e.key === 'ArrowRight' && i < TUTORIAL.length - 1) { i++; draw(); }
    else if (e.key === 'ArrowLeft' && i > 0) { i--; draw(); }
  });
  draw();
}

const HELP = {
  // Impostazioni
  ai: { t: 'Intelligenza artificiale', b: `Serve per: formattare testi e PDF importati, aggiungere cloze e domande, valutare la Pagina bianca e l’Orale, creare flashcard, leggere ad alta voce con la voce di Google.<br><br><b>Senza chiave l’app funziona lo stesso</b>: importa con una formattazione di base e tutti gli esercizi restano.<br><br><b>Gemini</b> ha un piano gratuito con un numero di richieste al giorno per ogni modello. <b>Claude</b> si paga a consumo con crediti prepagati.` },
  apikey: { t: 'Chiave API', b: `È la “password” che permette all’app di usare l’AI con il tuo account.<br><br>Gemini: si crea gratis su <b>Google AI Studio</b>. Claude: su <b>platform.claude.com</b>, con credito caricato.<br><br>Resta <b>solo su questo dispositivo</b>: non va su GitHub, nella sincronizzazione né nel backup. Su un altro dispositivo va incollata di nuovo. “Prova la connessione” controlla che funzioni.` },
  model: { t: 'Modello', b: `Quale modello di AI usare. Se non sai, lascia quello proposto.<br><br>I modelli “flash” sono veloci e hanno più richieste gratuite; quelli “pro” ragionano meglio ma con la chiave gratuita possono avere poche richieste o nessuna.` },
  backupModels: { t: 'Modelli di riserva', b: `Con la chiave gratuita ogni modello ha un suo numero di richieste al giorno. Quando il modello principale le finisce, l’app passa da sola al primo modello di riserva, fino all’azzeramento del giorno dopo (verso le 8 o le 9 del mattino).<br><br>Puoi scriverne più d’uno, separati da virgola. Lascia vuoto per non usarne.` },
  prompts: { t: 'Prompt per l’AI', b: `Sono le istruzioni che l’app dà all’AI per ogni lavoro: formattare, creare flashcard, valutare l’orale…<br><br>Puoi riscriverle a tuo gusto (per esempio “usa più tabelle” o “domande da esame orale”). “Ripristina” torna al testo di partenza.` },
  sync: { t: 'Sincronizzazione con Google Drive', b: `Tiene uguali i dati su telefono e computer, salvandoli in una cartella del tuo Google Drive tramite il tuo script di Apps Script.<br><br>Su ogni dispositivo servono lo stesso <b>indirizzo dell’app web</b> (finisce con /exec) e la stessa <b>frase segreta</b>.<br><br>Le chiavi dell’AI non vengono sincronizzate. Se usi un solo dispositivo, basta il backup.<br><br><b>Se modifichi la stessa cosa su due dispositivi</b> prima che si sincronizzino (una sezione, le lezioni di un notebook, una flashcard, una nota), le modifiche si uniscono: ogni campo cambiato da una parte sola resta; segnalibri, cartelle, mappe, domande e ripassi si uniscono voce per voce; il testo riga per riga. Solo se hai cambiato le stesse righe da entrambe le parti restano tutte e due le versioni, con un avviso ⚠️ nel testo: tieni quella giusta e cancella l’altra.<br><br>Con lo script nella <b>versione 3</b>, le lezioni audio possono stare su Drive: nella pagina Lezioni di un notebook, <b>Da Google Drive</b> apre le cartelle del tuo Drive; ⋯ → <b>Carica su Drive</b> porta lì una lezione registrata o caricata su un dispositivo.` },
  lessons: { t: 'Lezioni', b: `Gli audio delle lezioni che parlano di più argomenti, con segnalibri con nome collegati alle sezioni. Nome, segnalibri e collegamenti si sincronizzano tra i dispositivi; il file audio no, a meno che non stia su Drive.<br><br><b>Da Google Drive</b>: sfogli il tuo Drive (per esempio la cartella dove salvi le lezioni dal computer), scegli gli audio e tocchi Aggiungi. Su ogni dispositivo la lezione si scarica la prima volta che l’ascolti e poi resta lì, anche offline. Con <b>Usa questa cartella</b> la cartella si apre subito le volte dopo. In cima, <b>Scarica qui per l’ascolto offline</b> scarica tutte quelle che mancano (comodo prima di uscire, con il Wi-Fi).<br><br><b>✨ Con Gemini</b> (⋯ su una lezione, serve la chiave di Gemini): <b>Segnalibri automatici</b> fa ascoltare tutta la lezione a Gemini, che propone l’indice minuto per minuto, già collegato alle sezioni del notebook e con ★ sui punti che il docente dice di chiedere all’esame; scegli quali tenere. <b>Bozza di appunti</b> scrive gli appunti della lezione con i minuti, da salvare come sezione. L’audio si carica una volta su Gemini (resta lì 48 ore, poi si cancella); per due ore di lezione servono alcuni minuti, ma il lavoro va in sottofondo: chiudi la finestra e continua a studiare, un riquadro in basso a sinistra dice a che punto è e i segnalibri compaiono parte per parte. Le lezioni di più di 25 minuti si dividono da sole in parti da circa 20 minuti, ascoltate una alla volta: i minuti tornano quelli della lezione intera, e se una parte non riesce si riparte da quella. I minuti e i contenuti sono dell’AI: controllali.<br><br><b>Ordine</b>: per nome con i numeri in ordine (Lezione 2 prima di Lezione 10), per data, oppure “a mano”, con le frecce ↑ ↓ accanto a ogni lezione; si sincronizza.<br><br>Una lezione registrata o caricata da un dispositivo: ⋯ → <b>Carica su Drive</b> (o il pulsante in cima per tutte). Finisce nella cartella delle lezioni del notebook, o in “StudyHub Notebook (sincronizzazione)/lezioni/nome del notebook”; gli altri dispositivi la scaricano quando la ascolti.<br><br>⋯ → <b>Togli da questo dispositivo</b> libera spazio: la lezione resta su Drive con i segnalibri. Eliminare una lezione nell’app non cancella il file su Drive.<br><br>Serve la sincronizzazione con lo script nella versione 3.` },
  cardsSet: { t: 'Flashcard', b: `<b>Nuove al giorno</b>: quante flashcard mai viste ti propone ogni giorno per ogni notebook, così il ripasso non esplode.<br><br>La <b>nota del “Di nuovo”</b> ti chiede perché hai sbagliato: ti aiuta a riconoscere gli errori che ripeti.<br><br><b>Intervalli</b>: partono come in Anki. I <b>passi di apprendimento</b> sono le ripetizioni dello stesso giorno per una carta nuova (1 e 10 minuti); dopo l’ultimo, “Bene” la manda al <b>primo intervallo</b> (1 giorno). “Facile” su una carta nuova salta i passi e la manda subito a 4 giorni: se ti sembra troppo, abbassalo a 2 o 3. Poi ogni intervallo si moltiplica per la <b>facilità</b> (250%: circa 2,5 volte), che scende quando sbagli o premi “Difficile” e sale con “Facile”.` },
  images: { t: 'Immagini', b: `Quante immagini hai salvato e quanto spazio occupano.<br><br>“Elimina le immagini non usate” toglie quelle che non compaiono più in nessuna sezione o flashcard.` },
  studyhub: { t: 'StudyHub', b: `Il collegamento con il tuo planner. Quando segni una sezione come studiata, StudyHub la riceve e ne pianifica i ripassi; i voti dati qui gli arrivano.<br><br>Dal menu puoi aprire StudyHub <b>qui accanto</b> (in basso sul telefono). Lascia vuoto l’indirizzo per usare quello di sempre.` },
  importSet: { t: 'Importazione', b: `Il numero di pagine per sezione proposto quando importi un PDF “ogni tot pagine”. Lo puoi sempre cambiare al momento.` },
  look: { t: 'Lettura e aspetto', b: `Tema chiaro o scuro, carattere, dimensione e interlinea degli appunti.<br><br>Il <b>filtro luce blu</b> rende i colori più caldi la sera. La <b>voce per l’ascolto</b> legge le sezioni ad alta voce.` },
  tts: { t: 'Voce per l’ascolto', b: `<b>Voce del telefono</b>: gratuita, funziona anche senza internet.<br><b>Voce di Google</b>: più naturale, usa la chiave di Gemini e ha un suo limite giornaliero.<br><br>“Prova la voce” ti fa sentire come suona.` },
  backup: { t: 'Backup', b: `Un unico file con tutti i tuoi dati: notebook, sezioni, flashcard, immagini, PDF, glossario, note e casi clinici.<br><br>Conservalo su Drive o mandatelo per email, una volta a settimana o prima di cambiare telefono. “Importa un backup” riporta tutto com’era.<br><br>Le chiavi dell’AI e la frase segreta restano fuori.` },
  install: { t: 'App sul telefono', b: `Installata, si apre dall’icona come una vera app, a schermo intero, e il browser difficilmente ne cancella i dati.<br><br><b>Android:</b> tasto Installa qui, oppure in Chrome menu ⋮ → Installa app.<br><b>iPhone:</b> in Safari, Condividi → Aggiungi alla schermata Home.` },
  // Importa
  importSrc: { t: 'Cosa importare', b: `<b>Testo</b>: incolli appunti, capitoli o testo da NotebookLM; se è lungo viene diviso in più sezioni.<br><b>PDF</b>: libri, dispense, slide.<br><b>XMind</b>: ogni foglio della mappa diventa una sezione con elenchi annidati.` },
  importGroup: { t: 'Cartella', b: `Dove finiscono le sezioni create. Lascia vuoto per metterle direttamente nel notebook, fuori dalle cartelle.<br><br>Con “Per argomenti” l’app può anche creare da sola cartelle e sottocartelle dai titoli del PDF.` },
  split: { t: 'Come dividere il PDF', b: `<b>Ogni tot pagine</b>: blocchi uguali, per esempio 5 pagine per sezione.<br><b>Intervalli scelti</b>: scrivi una riga per sezione, come “13-30 Il cuore”, oppure usa i capitoli del PDF se ci sono.<br><b>Per argomenti</b>: l’app legge i titoli (più grandi, numerati come 3.1 o in maiuscolo) e crea una sezione per argomento, pulendo il testo. Serve un PDF con il testo selezionabile, anche con l’OCR fatto da te.` },
  pdfMode: { t: 'Testo o lettura dell’AI', b: `<b>Estrai il testo</b>: gratis, veloce, senza limiti. Serve un PDF con il testo selezionabile.<br><br><b>Fai leggere le pagine all’AI</b>: funziona anche con scansioni, schemi e tabelle, ma ogni richiesta è più pesante e con Gemini gratuito i limiti scattano prima.` },
  aiOpts: { t: 'Elaborazione', b: `<b>Formatta con l’AI</b>: riordina il testo in titoli, elenchi puntati e tabelle.<br><b>Cloze</b>: segna i termini chiave da nascondere nella scheda Cloze.<br><b>Domande</b>: prepara le domande per il richiamo nella scheda Domande.<br><br>Senza AI il testo viene salvato con una formattazione di base.` },
  keepImgs: { t: 'Immagini del PDF', b: `Ritaglia le figure delle pagine importate e le mette in fondo a ogni sezione. Poi puoi usarle per l’image occlusion o le etichette.` },
  // Sezione
  firstPass: { t: 'Prima sessione di studio (Active Recall subito)', b: `Questi strumenti in cima a <b>Leggi</b> servono nella <b>primissima lettura</b>, quando leggere tutto di fila fa dimenticare subito i dettagli:<br><br><b>▶ Prima passata (Metodo 3R + Coda finale)</b>: spezza la sezione in piccoli blocchi (un sottotitolo o 3–4 punti alla volta). Per ogni blocco fai <b>Leggi → Copri e ripeti subito → Verifica</b>. Quello che non ricordi entra nella <b>Coda di chiusura</b> e viene riproposto coperto finché non lo richiami almeno 1 volta.<br><br><b>🙈 Oscura dettagli</b> (globale o sul <b>singolo paragrafo</b> tramite l’icona 🙈 accanto a ogni titolo): funziona subito senza preparare cloze e <b>non modifica i tuoi appunti</b>. Negli elenchi lascia visibile il termine iniziale (prima dei “:” o in grassetto) e copre la spiegazione; nelle tabelle lascia la prima colonna e copre le altre celle. Tocca un riquadro per scoprirlo.<br><br><b>⚡ Pre-test (60s)</b>: prima di iniziare a leggere, prova a rispondere al volo a 3–5 domande (non importa sbagliare). Le stesse domande restano poi come <b>Radar di lettura</b> in cima alla pagina da spuntare mentre trovi le risposte.<br><br><i>Consiglio pratico:</i> su una sezione nuova parti con <b>⚡ Pre-test</b> (1 minuto) e poi <b>▶ Prima passata</b>. Se preferisci leggere paragrafo per paragrafo in Leggi, usa la piccola icona <b>🙈</b> accanto a ogni sottotitolo appena finisci di leggerlo.` },
  firstPass3R: { t: 'Prima passata (3R + Coda di chiusura)', b: `Trasforma la prima lettura in <b>memorizzazione attiva</b>, senza sovraccaricare la memoria di lavoro:<br><br><b>Suddivisione dei blocchi (✂️ Dividi / 🔗 Unisci)</b>: se un blocco mette insieme due strutture che preferisci studiare separate, tocca <b>✂️ Dividi</b> e poi <b>✂️ Dividi qui</b> tra le due parti (oppure usa <b>🔗 Unisci</b>). Dal pulsante <b>Blocco X di Y ▾</b> in alto puoi anche scegliere il preset <em>Per titoli</em>, <em>Standard</em> o <em>Ogni voce</em>. La tua scelta resta salvata sulla sezione.<br><br><b>1. Leggi</b>: concentrati sul micro-blocco visibile. Con <b>🙈 Oscura</b> copri subito i sottopunti (o scegli <em>Solo Cloze</em> nella barra).<br><b>2. Copri e ripeti</b>: il testo sparisce lasciando solo il titolo. Ripeti a voce alta o annota 2–3 parole chiave; con <b>❓ Collega (Perché?)</b> o <b>✨ Domanda AI</b> hai uno spunto causale/clinico.<br><b>3. Verifica</b>: confronta con il testo. Seleziona una parola e premi <b>== Cloze</b> per aggiungerla ai ripassi futuri (se tocchi <em>== Cloze</em> senza selezione su un blocco che ne ha già, nasconde subito i cloze esistenti). Poi scegli <b>✓ Fissato</b> o <b>↻ Da riprendere</b>.<br><br><b>Coda di chiusura (Criterio = 1)</b>: finiti tutti i blocchi, l’app ti ripropone <b>solo</b> quelli segnati <em>Da riprendere</em>, già coperti, finché non li richiami almeno 1 volta (<i>Successive Relearning</i>).<br><br><i>Scorciatoie da tastiera:</i> <b>Spazio / Invio</b> avanza di passo; in Verifica <b>1</b> = Da riprendere, <b>2</b> = Fissato.` },
  srsAlgo: { t: 'Come vengono calcolati gli intervalli di ripasso', b: `I 4 pulsanti usano una ripetizione dilazionata progressiva (SM-2 modificato, coerente con le flashcard):<br><br>• <b>Di nuovo (Oggi)</b>: la sezione resta nei ripassi di oggi (la rivedi dopo le altre), azzera la serie e abbassa leggermente la facilità (<code>−0,20</code>).<br>• <b>Difficile</b>: intervallo più breve (alla prima volta <b>1 g</b>, poi crescita graduale del 20–30%) e facilità <code>−0,15</code>.<br>• <b>Bene</b>: intervallo standard (alla prima volta <b>3 g</b>, poi <b>6+ g</b> e moltiplicato per la facilità, tenendo conto anche di eventuali giorni di ritardo).<br>• <b>Facile</b>: intervallo più lungo (alla prima volta <b>5 g</b>, poi bonus del 30%) e facilità <code>+0,15</code>.<br><br>I 4 intervalli sono sempre strettamente crescenti, così ogni valutazione ha un effetto reale distinto. Se la sezione è collegata a StudyHub, la valutazione viene inviata anche lì.<br><br><b>Sotto i pulsanti, nei giorni no</b> (alla fine di Presenta e della Scaletta, o con 🌧 Ripasso leggero): <b>📖 Riletta</b> e <b>🎧 ascoltata</b> spostano il ripasso vero a <b>domani</b>; <b>🔑 Mezzo ripasso</b> (solo la scaletta a voce) a <b>metà</b> di quello che darebbe Bene. Intervallo, facilità e storico restano com’erano: non sono ripassi veri.` },
  preTest: { t: 'Pre-test rapido (60s) e Radar di lettura', b: `Tentare di rispondere a qualche domanda <b>prima</b> di leggere — anche sbagliando quasi tutto — prepara il cervello a riconoscere e fissare meglio le informazioni durante la lettura (<i>Pretesting Effect</i>).<br><br><b>Come usarlo:</b><br>1. L’app propone 3–5 domande prese dalla sezione, dai suoi titoli o generate con l’AI.<br>2. Non serve scrivere risposte lunghe (puoi anche rispondere solo a mente o scrivere 2 parole in 60 secondi).<br>3. Tocca <b>Fissa radar in Leggi</b> (o <b>Avvia Prima passata</b>): le domande restano in una barra compatta in cima così, mentre leggi, cerchi attivamente quelle risposte e le spunti man mano.` },
  editor: { t: 'Come usare l’editor delle sezioni', b: `L’editor è pensato per scrivere e riordinare velocemente senza dover ricordare la sintassi Markdown:<br><br><b>📑 Paragrafi</b>: apre l’indice di tutti i titoli della sezione. Con <b>↑ ↓</b> sposti l’intero paragrafo (con tutto quello che contiene), con <b>← →</b> cambi livello (<code>H2 ↔ H3 ↔ H4</code>), con <b>🔗</b> unisci il contenuto nel paragrafo sopra togliendo il titolo intermedio, con <b>✎</b> rinomini.<br><br><b>Barra del blocco attivo</b> (in cima all’anteprima): mostra su che tipo di blocco hai il cursore e ti permette di cambiarlo con un tocco (<b>T · H2 · H3 · H4</b>), spostarlo su/giù o inserire subito un nuovo paragrafo/titolo sotto.<br><br><b>✨ Fondi / Riformatta</b>: usa l’AI per fondere testi presi da più fonti eliminando i doppioni senza perdere dettagli (puoi anche incollare una seconda fonte direttamente dentro).<br><br><b>Vista</b>: scegli <b>Anteprima</b> (pulita, ideale su tablet), <b>Codice</b> o <b>Entrambi</b>. Usa <b>↶ / ↷</b> per annullare/ripetere, <b>🔍 Trova</b> (<code>Ctrl+F</code>) per cercare e sostituire, <code>Ctrl+S</code> per salvare.` },
  aiMerge: { t: 'Fondi più fonti e riformatta con l’AI', b: `<b>🔀 Fondi più fonti e riordina</b> è pensata per quando hai incollato appunti da libro, slide o NotebookLM e alcuni concetti (es. una classe di cellule o una via nervosa) compaiono ripetuti in due punti diversi:<br><br>• <b>Accorpa i doppioni</b> in un unico elenco/paragrafo coerente;<br>• <b>Conserva ogni dettaglio unico</b> (numeri, sinonimi, eccezioni, clinica) senza inventare nozioni esterne;<br>• <b>Preserva intatti</b> tutti i tuoi <code>==cloze==</code>, evidenziature, link e immagini.<br><br>Con <b>＋ Incolla una seconda fonte</b> puoi incollare subito testo nuovo e fonderlo dentro la sezione in un solo passaggio. Prima di applicare vedi sempre il confronto <b>Dopo / Prima / Codice</b> e il controllo automatico delle parole.` },
  modes: { t: 'Le schede della sezione', b: `<b>Cloze</b>: i termini chiave sono nascosti, toccali per scoprirli.<br><b>Leggi</b>: gli appunti, con <b>Prima passata</b>, <b>Oscura dettagli</b> e <b>Pre-test</b> per memorizzare già alla prima lettura; selezionando il testo evidenzi o crei cloze e flashcard.<br><b>Mappe</b>: gli appunti come mappa concettuale.<br><b>Pagina bianca</b>: scrivi tutto quello che ricordi, poi confronti.<br><b>Orale</b>: ripeti a voce come all’esame, poi confronti.<br><b>Domande</b>, <b>Flashcard</b>, <b>Video</b>, <b>Modifica</b>.<br><br>Nei casi clinici c’è anche <b>Risolvi</b>: il caso si scopre una parte alla volta.<br><br>Quando confronti, segna col semaforo: tocca il pallino accanto ai titoli o il margine sinistro.` },
  // Pagine
  notebooks: { t: 'I tuoi notebook', b: `<b>Adesso</b>: in cima trovi una sola cosa da fare, con il tempo che serve: prima le flashcard che sono tornate, poi i ripassi in scadenza, poi l’argomento più importante per l’esame più vicino, poi dove eri rimasta. Con “Altro” ti propone la successiva.<br><br>Un notebook per ogni materia. Toccane uno per vedere macro-argomenti e sezioni; da qui ne crei di nuovi.` },
  notebook: { t: 'Il notebook', b: `Funziona come le cartelle del computer: tocchi una <b>cartella</b> per entrarci, e dentro trovi altre cartelle e le <b>sezioni</b> (le pagine con gli appunti o con una mappa HTML), senza limite di livelli. In alto c’è il percorso per tornare indietro. Il menu “⋯” di una cartella serve per aggiungere sezioni, crearne di nuove, caricare mappe HTML, importare lì, spostarla in un’altra cartella o fare una simulazione d’esame.<br><br>Accanto a ogni sezione vedi a che punto sono i ripassi.` },
  review: { t: 'Ripasso', b: `Le sezioni da ripassare oggi nel Notebook (quelle mandate a StudyHub le pianifica StudyHub).<br><br>Dopo ogni prova valuta con Di nuovo, Difficile, Bene o Facile: l’app decide quando riproportela.<br><br><b>🌧 Ripasso leggero</b>: quando ripetere è troppo, rileggi le sezioni una dopo l’altra e segna <b>📖 Riletta</b>: il ripasso vero torna domani. Dentro ogni sezione da ripassare, lo stesso pulsante offre anche l’ascolto, il mezzo ripasso e Rimanda.` },
  cardsPage: { t: 'Flashcard', b: `Le flashcard da ripassare di tutti i notebook. Gira la carta, poi valuta quanto la sapevi.<br><br>Le crei selezionando il testo in Leggi, con l’AI o a mano.` },
  pdfs: { t: 'PDF', b: `La tua libreria di PDF, collegati ai notebook o alle singole sezioni. Nel lettore puoi evidenziare, scrivere a mano, mettere segnalibri e trascinare parti negli appunti. Da “Altro ▾”: appunti dalle evidenziazioni divisi per colore (con la legenda dei colori), ascolto ad alta voce, fogli per appunti tra le pagine e il PDF annotato da scaricare.` },
  importPage: { t: 'Importa', b: `Da qui crei le sezioni a partire da testo, PDF o mappe XMind. Scegli prima il notebook e, se vuoi, il macro-argomento.` },
  clinic: { t: 'Note cliniche', b: `I quadri clinici di tutte le materie, cercabili per sintomo: tocca più sintomi per restringere.<br><br>Ogni nota ha fonti e può essere segnata come incompleta. Puoi crearla anche selezionando del testo in Leggi.` },
  cases: { t: 'Casi clinici', b: `I casi visti a lezione, in tirocinio o sui libri. Ognuno è una sezione con i dati del caso, foto e PDF allegati e la modalità <b>Risolvi</b>.<br><br>Cerca per sintomi, esami o diagnosi e filtra per specialità, materia o contesto. Niente dati che rendano riconoscibile il paziente.` },
  incomplete: { t: 'Da completare', b: `Tutto quello che hai segnato come incompleto, dal più vecchio: sezioni, casi e note cliniche, con la nota su cosa manca.<br><br>“Completa” toglie la segnalazione.` },
  glossary: { t: 'Glossario', b: `I termini di tutte le materie con la loro definizione. Puoi aggiungerli da qui o selezionando una parola mentre leggi.` },
  calendar: { t: 'Calendario', b: `I ripassi in programma giorno per giorno, il tempo di studio e i punti deboli, cioè le parti che nel Cloze o nell’Orale sono rimaste più volte rosse o arancio.` },
  search: { t: 'Cerca', b: `Cerca in tutto: appunti, flashcard, testo dei PDF, glossario e note cliniche.` },
  links: { t: 'Link utili', b: `I siti che usi di più, a portata di tocco. Tieni premuto o usa Modifica per cambiarli.` },
  eqPrep: { t: 'Preparazione all’esame', b: `Con la scheda <b>Tutti gli esami</b> vedi il lavoro di tutti gli esami con una data, giorno per giorno e un colore per materia: le giornate più piene hanno il bordo giallo. I piani si tengono d’occhio: quello dell’esame che viene dopo mette meno argomenti nuovi nei giorni pieni per gli altri, e niente di nuovo nel giorno di un altro esame (🎓). “Con gli altri esami: no” lo fa andare per conto suo.<br><br>Scrivi la <b>data dell’esame</b>: vedi quanti giorni mancano e quanti argomenti al giorno servono per arrivarci con qualche giorno di margine. Sotto, gli argomenti della banca delle domande in ordine di <b>priorità</b>: in cima quelli che escono spesso (gli appelli dell’ultimo anno contano il doppio) e su cui sei più indietro.<br><br>Quanto sei pronta lo calcolo dalle sezioni dell’argomento: mai studiata, ripasso in ritardo, l’ultimo voto dato al ripasso, il voto dell’interrogazione, le flashcard mai fatte, e le volte in cui hai segnato la domanda “la sapevo” o “non la sapevo”. La barretta a sinistra è verde se sei pronta, gialla a metà, rossa se sei indietro.<br><br>Le sezioni le prendo da quelle collegate alla domanda; se non ce ne sono, cerco quella con il titolo più simile (“trovata dal titolo”). Se sbaglio, tocca ✎ e collega quella giusta. <b>Interrogami</b> fa fare quella domanda al professore, a voce. Con la data impostata, il conto alla rovescia compare anche in cima al notebook della materia.` },
  eqOral: { t: 'Esame orale', b: `<b>Scaletta</b>: sotto la domanda c’è il pulsante Scaletta. Mostra la tua frase d’apertura e i punti nell’ordine in cui dirli, senza fermare la registrazione; se non l’hai ancora preparata, la scrivi tu o la fai proporre dall’AI e poi la correggi. La trovi anche in Preparazione all’esame, nella scheda della domanda e nella modalità Orale delle sezioni.<br><br>Come l’interrogazione, ma con le <b>domande uscite davvero</b>: seguono la struttura dell’esame (una per parte, se l’hai impostata) oppure ripropongono un appello vero. Il professore le formula come all’orale e le legge ad alta voce; tu rispondi a voce e tocchi <b>Ho finito</b>.<br><br>Il voto lo dà sui tuoi appunti dell’argomento (le sezioni collegate o, se mancano, quelle con il titolo più simile), più la traccia di risposta salvata nella domanda; senza appunti, sulle conoscenze mediche standard. Misura anche quanto ci metti a partire, le pause e gli intercalari. Alla fine hai il voto indicativo dell’esame e cosa ripassare. Il voto di ogni domanda finisce nelle sue statistiche (18 o più vale “la sapevo”), e quindi nella Preparazione all’esame.<br><br>Dalla simulazione scritta, <b>Fai questo esame a voce</b> usa le stesse domande.` },
  ask: { t: 'Chiedi alle tue fonti', b: `Scrivi una domanda: l’app cerca nei tuoi appunti e nel testo dei tuoi PDF i pezzi che ne parlano (al massimo 10) e l’AI risponde <b>solo con quelli</b>. Dopo ogni affermazione c’è il numero della fonte: toccalo per aprire la sezione o la pagina del PDF. Se nelle tue fonti non c’è, te lo dice invece di inventare.<br><br>Puoi cercare in tutti i notebook o in uno solo. I PDF entrano solo dopo che l’app ne ha estratto il testo (succede da solo, dopo averli aperti). Le risposte seguono le tue regole di formattazione.` },
  inbox: { t: 'Da sistemare', b: `Quando ti viene in mente qualcosa mentre studi altro, tocca <b>⚡</b> (in basso a destra, sopra la matita): scrivi, detta o fai una foto, e torni subito a quello che facevi. L’app ricorda da dove l’hai preso (la sezione o la pagina del PDF).<br><br>Qui li trovi tutti: con un tocco li metti in fondo alla sezione da cui venivano (sotto “Aggiunti al volo”) o in un’altra; “Fatto” li toglie. Li trovi anche in “Adesso” in home.` },
  focus: { t: 'Sessione a fuoco', b: `Dalla sezione (<b>🎯 Fuoco</b>) o da Altro: scrivi un obiettivo concreto e scegli la durata (25, 45 o 15 minuti). Mentre lavori il menu sparisce, in alto restano solo l’obiettivo e il tempo, e i promemoria delle flashcard aspettano la pausa.<br><br>La pausa arriva da sola; quando finisce sei tu a decidere se ripartire o fermarti. Alla fine: quanto hai studiato e se hai raggiunto l’obiettivo. Puoi mettere in pausa il timer o chiudere quando vuoi.` },
  formato: { t: 'Formato degli appunti', b: `<b>Le tue regole</b>: scrivi come vuoi gli appunti, una regola per riga. L’AI le segue ogni volta che scrive per te (importazione, Riformatta, tabelle di confronto, Chiedi alle tue fonti).<br><br><b>Controllo</b>: senza AI, l’app trova le sezioni con paragrafi lunghi, elenchi che starebbero meglio in tabella, troppo grassetto o senza titoli. “Riformatta” apre la sezione con la riformattazione a schema già pronta.` },
  graph: { t: 'Mappa dei collegamenti', b: `Tutta la materia in un disegno. Ogni <b>cerchio</b> è una sezione: verde se sei pronta, giallo se è da rivedere, rosso se sei indietro, vuoto se non l’hai mai studiata (gli stessi criteri della Preparazione all’esame). Più è grande, più quell’argomento esce all’esame. I cerchi con il bordo spesso sono le cartelle; i <b>cerchi rossi tratteggiati</b> sono domande d’esame per cui non trovo una sezione nei tuoi appunti: sono i buchi da riempire; i <b>rombi viola</b> sono le lezioni, unite alle sezioni di cui parlano.<br><br>Le linee: grigie per le cartelle, azzurre tratteggiate per i rimandi [[…]] tra le sezioni, viola per le lezioni.<br><br>Tocca un nodo: vedi perché ha quel colore, le domande d’esame, le lezioni e i rimandi, e da lì lo apri o ti fai interrogare. Trascina per spostarti; rotellina, due dita o i pulsanti − e + per ingrandire. Da lontano i nomi delle sezioni si nascondono: avvicinati, passa sopra o tocca.` },
  eqSim: { t: 'Simulazione dalle domande d’esame', b: `Le domande sono estratte dalla banca delle domande d’esame seguendo la <b>struttura dell’esame</b> che hai impostato per la materia: una o più domande per ogni parte, prese dalle macro-categorie di quella parte. Con “più probabili quelle uscite più spesso”, un argomento uscito 20 volte esce molto più spesso di uno uscito una volta; con “ultimo anno”, gli appelli più recenti contano il doppio.<br><br>Rispondi a voce o per iscritto, poi apri <b>Traccia e dettagli</b> (come l’hanno chiesta, la risposta, le sezioni) e segna se la sapevi: finisce nelle statistiche della domanda.<br><br><b>Un appello vero</b> ripropone le domande fatte davvero a uno studente in un giorno, come le ha raccontate.` },
  exam: { t: 'Simulazione d’esame', b: `Domande, cloze e flashcard pescati a caso dagli argomenti scelti, come in un esame. Alla fine vedi il risultato e cosa ripassare.` },
  lab: { t: 'Medicina di laboratorio', b: `Una scheda per ogni esame: campione e preparazione, range (anche diversi per uomini e donne), valori critici, cause di aumento e diminuzione, interferenze, andamento nel tempo, uso diagnostico con sensibilità e specificità (LR+ e LR− li calcola l’app), note, collegamenti alle note cliniche e fonti.<br><br>L’<b>elenco di base</b> crea le schede di oltre 110 esami già compilate da Claude, con range indicativi, cause e note: la fonte è Claude, quindi confrontale con il tuo libro e il tuo laboratorio. Ogni campo si può cambiare, e puoi creare categorie nuove.<br><br>Con una chiave AI, “Compila con l’AI” riempie i campi vuoti e segna l’esame come incompleto, da verificare.` },
  papers: { t: 'Articoli', b: `La tua bibliografia, divisa in <b>cartelle</b> come sul computer (una dentro l’altra, quante vuoi). <b>Nuovo articolo</b>: incolla il DOI, il PMID o il link (anche di PubMed o della rivista) e titolo, autori, rivista, anno e <b>abstract</b> si compilano da soli; oppure carica il PDF. Se la tua università non ha l’articolo, ti restano il link e l’abstract.<br><br><b>Estrai il testo</b> lo prende dal PDF; senza PDF, se l’articolo è open access prende il testo completo da PubMed Central, altrimenti almeno l’abstract. <b>Incolla il testo</b> per quello che copi dalla pagina della rivista. Il testo si mette in una sezione, per studiarlo con Cloze e flashcard.<br><br>Per ogni articolo: tipo, stato di lettura, ★ importante, tag, sintesi e punti chiave (anche con ✨ l’AI, dal PDF, dal testo o dall’abstract). Lo colleghi alle <b>sezioni</b> (nella loro scheda Articoli) e alle note cliniche.<br><br><b>Copia la citazione</b> dà la citazione in stile Vancouver; <b>Esporta (RIS)</b> salva gli articoli che vedi per Zotero, Mendeley o EndNote.` },
  raccolta: { t: 'Raccolta', b: `Il posto per schemi, reel e post che trovi su Instagram (o TikTok, Facebook, YouTube) e per i tuoi screenshot, così non restano sparsi tra i salvati e la galleria.<br><br><b>Come salvare</b>: incolla il link del post e tocca Salva, oppure <b>＋ Screenshot</b>. Su Android è più veloce da Instagram: <b>Condividi › Notebook</b>; dalla galleria condividi gli screenshot nello stesso modo.<br><br><b>Tag</b>: scrivi la materia e l’argomento (per esempio nefrologia, sindrome nefrosica). Un elemento compare da solo nelle note cliniche, nelle sezioni, nei notebook e nelle cartelle che hanno lo stesso nome di uno dei suoi tag (o, per le note cliniche, la stessa specialità), e nella pagina del tag.<br><br>Il post di Instagram si vede incorporato com’è, ma Instagram non lascia scaricare foto e video: se l’autore lo cancella sparisce. Per gli schemi importanti aggiungi uno screenshot. <b>✨ Leggi lo schema con l’AI</b> trascrive lo screenshot come testo (così la ricerca lo trova), propone titolo e tag e segnala le parti da verificare.` },
  clinicQuiz: { t: 'Diagnosi differenziale', b: `<b>Dai sintomi alla diagnosi</b>: vedi alcuni sintomi presi da una tua nota clinica e scegli tra quattro diagnosi, scelte tra quelle con più sintomi in comune (o collegate in diagnosi differenziale), così non è troppo facile. Dopo la risposta, per ogni opzione vedi quali sintomi spiega e quali no.<br><br><b>Cosa entra in diagnosi differenziale</b>: per un quadro, scegli le malattie che entrano in DDx; vale per le note in cui le hai collegate (Modifica → Diagnosi differenziale).<br><br>Più note scrivi, con più sintomi, più l’esercizio somiglia al reparto.` },
  scores: { t: 'Score clinici', b: `Spunta i criteri o scegli i valori: il punteggio e la sua lettura si aggiornano subito. Sotto ogni score c’è la fonte (sono io, Claude, sulle linee guida citate). Servono per studiare e per capire come ragionano in reparto: le decisioni vere si prendono con il medico.` },
  micro: { t: 'Microbiologia', b: `Una scheda per microrganismo, con tipo (batterio, virus, fungo, parassita, prione) e un gruppo scelto da te. I titoli sono già pronti; le malattie infettive restano nelle note cliniche. Ogni scheda ha tutte le modalità di studio, foto con etichette e video. <b>Esercitati</b> ne apre una a caso in Orale.` },
  pharma: { t: 'Farmacologia', b: `Una scheda per farmaco con area, <b>classe</b> (per esempio Beta-bloccanti) e, se vuoi, il segno di <b>prototipo</b>. I titoli sono già pronti: meccanismo, farmacocinetica, indicazioni, effetti avversi, controindicazioni, interazioni, monitoraggio, gravidanza, sovradosaggio e antidoto.<br><br><b>Confronta</b> mette i farmaci di una classe (o quelli che scegli tu) in una tabella: una riga per titolo, una colonna per farmaco, con il testo preso dalle schede. Con <b>Ripassa</b> le celle si coprono e le scopri toccandole.` },
  anat: { t: 'Atlante di anatomia', b: `Le immagini di anatomia che usi di più: una scheda per tavola o struttura, con apparato e regione scelti da te. Carica l’immagine con <b>＋ Foto</b> e fanne l’esercizio delle etichette (rimetti i nomi al posto giusto) o l’image occlusion.<br><br><b>Tag</b>: li scrivi nei dati della scheda e li usi per filtrare l’elenco. <b>Collegamenti</b>: “Collega una sezione” la unisce agli appunti del notebook; nella sezione collegata, in fondo a Leggi, trovi l’immagine tra le “Pagine che rimandano qui”.` },
  atlas: { t: 'Atlante diagnostico', b: `ECG, emogas, Rx e altre immagini da imparare a leggere. Carica l’immagine con <b>＋ Foto</b>, poi fanne l’esercizio delle etichette o l’image occlusion. Per ECG, emogas e Rx i titoli seguono l’ordine di lettura (ritmo, asse, onde… / pH, disturbo primario, compenso…).` },
  diary: { t: 'Diario di tirocinio', b: `Una pagina per ogni giornata: data, reparto, tutor e le <b>procedure</b> (eseguite, assistite, osservate, quante volte). Scrivi casi e cose imparate sotto i titoli pronti. La scheda <b>Procedure</b> fa il totale, con i reparti e l’ultima volta.` },
  examq: { t: 'Domande d’esame', b: `La banca delle domande uscite agli esami. Ogni domanda ha materia, argomenti collegati, risposta o traccia, e le volte in cui è uscita (docente, anno, data, fonte): quando esce di nuovo si somma, così l’elenco “Le più frequenti” ti dice cosa chiedono di più.<br><br><b>Importa da Excel</b>: un foglio .xlsx (anche scaricato da Google Fogli) o un CSV, una domanda per riga. Scegli quali colonne sono domanda, risposta, materia, argomento, docente, anno, data, fonte e tag; “Scarica il modello” ti dà un foglio già pronto. Le domande uguali si sommano e gli argomenti si collegano da soli quando il titolo di una sezione compare nella domanda.<br><br><b>Allenati</b> sulle domande filtrate: le più frequenti, quelle di un docente o di un anno, quelle che sbagli. In ogni sezione, in fondo a Leggi, trovi le domande uscite su quell’argomento.` },
  splitView: { t: 'Affianca', b: `Apre di fianco una <b>sezione</b>, un <b>PDF</b> o una <b>mappa</b>, mentre nella pagina principale resta quello che stai guardando.<br><br>Il PDF ha il lettore completo (evidenziatori, penna, segnalibri, figure). Una sezione ha <b>✎ Scrivi</b> per scriverci gli appunti lì; una mappa si crea e modifica nel pannello, e dal PDF ci mandi il testo con <b>Alla mappa</b>. Da <b>Cambia</b> puoi anche creare una <b>nuova sezione</b>.<br><br>Sulla barretta tra le due finestre: <b>⇆ Scambia</b> le porta dall’altra parte, la <b>maniglia</b> le allarga, l’altro pulsante le mette <b>una sopra l’altra</b> o <b>una accanto all’altra</b>. <b>Apri qui</b> porta il contenuto nella pagina principale.` },
  pad: { t: 'Blocco note', b: `Un foglio per scrivere a mano mentre ripeti, accanto a qualunque pagina: a destra sul computer, in basso sul telefono. Trascina il bordo per allargarlo o stringerlo; il pulsante con i quattro angoli lo mette a tutto schermo.<br><br>Ogni sezione ha il suo blocco, con più pagine (＋); le altre pagine dell’app condividono un blocco per tipo. Resta su questo dispositivo.<br><br><b>Penna</b>, <b>gomma</b> (passa sui tratti da togliere), <b>mano</b> per scorrere, colori e spessori. Quando scrivi con la penna il palmo non lascia segni e con le dita scorri il foglio; <b>✍︎ Solo penna</b> lo attiva da subito.<br><br><b>Gomma della penna</b>: tieni premuto il pulsante laterale (S Pen) o gira la penna dalla parte della gomma (Staedtler Noris digital, Wacom, Surface). <b>Tocco con due dita</b>: annulla l’ultimo tratto (comodo con Apple Pencil, che non ha la gomma).<br><br><b>Zoom</b>: allarga due dita (spostandole scorri il foglio), oppure − / % / + tra gli strumenti, o Ctrl+rotellina. <b>Evidenziatore</b> trasparente; <b>tieni ferma la penna</b> alla fine di un tratto per farlo diventare una linea dritta; <b>Ripeti</b> accanto ad Annulla. Tocca due volte la gomma per passare da “per tratto” a “per area”. Con il <b>lazo</b>: trascina, ridimensiona dal quadratino nell’angolo, tocca un colore o uno spessore per cambiarli, Duplica.<br><br><b>Collegamenti</b>: una linea dritta da un nodo a un altro (con le forme, o anche con la penna) li collega, anche se finisce appena fuori dalla casella; quando si aggancia, i nodi si illuminano. Scegliendo un nodo vedi illuminati i rami collegati a lui: sono quelli che si spostano con lui e che Riordina mette in ordine. Un cerchietto arancione su una linea vuol dire che quell’estremità non è agganciata. Riordina aggancia da solo le linee che toccano i nodi.<br><b>Caselle della misura giusta</b>: quando finisci di scrivere in una casella e passi altrove, si stringe o si allarga attorno alla scritta (si toglie con “⊡ Caselle: fisse”). Con una casella scelta, <b>⊡ Adatta</b> lo fa subito, anche per tutti i suoi rami. Il quadratino nell’angolo cambia solo la casella, non la scritta: trascinandolo in orizzontale cambi solo la larghezza, in verticale solo l’altezza.<br><b>Scegliere un riquadro mentre scrivi</b>: tieni ferma la penna (o il dito) mezzo secondo sul riquadro; compaiono i ＋, la barra e i colori, senza cambiare strumento. Scrivendo altrove torni a scrivere.<br><b>Mappe</b>: con lo strumento Forme, <b>🗺 Nuova mappa</b> mette un nodo centrale (anche da ＋ → Mappa). Tocca un nodo: attorno compaiono quattro <b>＋</b>; toccane uno per un ramo da quel lato, oppure <b>trascinalo</b> dove vuoi il nodo nuovo, o <b>sopra un altro nodo</b> per collegarli. La presa <b>✥</b> (o trascinare il nodo) lo sposta <b>con tutti i suoi rami</b>. <b>⇶ Riordina</b> mette in colonna i rami di un nodo. Ogni ramo che parte dal nodo centrale ha il suo colore. Eliminando un nodo se ne vanno anche le sue frecce.<br><b>Scrivere nei nodi</b>: con <b>⌨ tastiera</b> tocca due volte un nodo; mentre scrivi, <b>Invio</b> fa un ramo fratello, <b>Tab</b> un sotto-ramo, Maiusc+Invio va a capo. Con <b>✎ a mano</b> scrivi con la penna dentro il nodo (resti nello strumento Forme) e il nodo si allarga se serve; un tocco su un altro nodo lo sceglie. Con <b>✎→Aa a mano, poi testo</b> (tocca di nuovo il pulsante) scrivi a mano e, quando passi a un altro nodo o ti fermi un attimo, l’AI trasforma la scritta in testo. <b>Aa In testo</b> lo fa quando vuoi tu: per il nodo scelto con i suoi rami, o per tutta la pagina (con Annulla).<br><b>Scritte sulle frecce</b> (es. il neurotrasmettitore): tocca la freccia e poi <b>Aa Scritta</b>, oppure con lo strumento Testo tocca la freccia; con “a mano”, dopo aver scelto la freccia scrivi lì vicino con la penna. La scritta resta attaccata e segue la freccia quando sposti i nodi. Per una scritta fatta prima: col <b>lazo</b> prendi la freccia e la scritta, poi <b>🔗 Attacca alla freccia</b>.<br><b>Frecce eccitatorie e inibitorie</b>: tocca una freccia e scegli <b>＋</b> (verde, eccitatoria) o <b>⊣</b> (rossa, inibitoria, punta piatta); <b>⇄</b> inverte il verso. Ritoccando lo stesso pulsante torna normale.<br><b>🙈 Ripassa la mappa</b> (nella riga delle forme): le scritte dei nodi (tranne quello centrale) e delle frecce si coprono con un <b>?</b>; un tocco le scopre, un altro le ricopre. “Scopri tutto”, “Nascondi tutto”, “Fine”.<br><b>🔤 Trascrivi</b>: l’AI legge la scritta a mano dei nodi e delle frecce (di tutta la mappa, o del nodo scelto con i suoi rami) e te la mostra come elenco annidato, da correggere, copiare o mettere in fondo alla sezione aperta.<br><b>✍️ Ricostruisci</b> (accanto): restano solo il nodo centrale, i nodi vuoti e le frecce; riscrivi a mano quello che ricordi in ogni nodo, poi <b>Confronta</b>: compare l’originale con il tuo tentativo sbiadito sotto, e un tocco su un nodo mostra solo il tuo. Con la chiave dell’AI arriva anche la <b>correzione</b>: ✓ giusto, ≈ in parte, ✗ diverso, – non scritto, con il punteggio e i Dettagli. L’ordine dei rami non conta (le afferenze 1, 2, 3 in ordine sparso valgono uguale), tranne nei nodi che segni con <b>🔀/🔢</b> nella barra del nodo: lì i rami vanno nell’ordine giusto, dall’alto in basso. I tentativi non restano nel foglio; <b>Riprova</b> ricomincia.<br><b>📄 Alla sezione</b>: scegli col lazo una parte (o tocca il nodo centrale: va con tutti i suoi rami) e mettila nella sezione già ritagliata, senza il resto del foglio. Anche da Salva → “solo una parte”.<br><b>Allineamento</b>: spostando un nodo si aggancia da solo alla colonna o alla riga dei vicini (compare una linea tratteggiata).<br><b>Forme e frecce</b>: rettangoli, ellissi, rombi, linee e frecce; trascinando disegni la misura che vuoi. Una freccia che parte o arriva dentro un nodo si aggancia e lo segue. Toccando il foglio vuoto con un nodo scelto, togli solo la scelta. Spostando un nodo si sposta anche quello che c’è scritto dentro, a mano o con la tastiera. Disegnando a mano una forma chiusa e tenendo ferma la penna alla fine, diventa una forma pulita.<br><br><b>Testo</b>: tocca il foglio e scrivi con la tastiera.<br><br><b>Tela infinita</b>: da ＋ (nuova pagina) scegli la tela infinita, che si allarga in ogni direzione mentre scorri; ⤢ la mostra tutta. Lo zoom arriva fino al 25%.<br><br><b>Accanto o sotto</b>: il pulsante con il riquadro diviso, in alto, sposta il blocco note accanto alla pagina (divisione verticale) o sotto. Trascini il bordo per allargarlo o alzarlo. Nel lettore PDF lo apri con ✎ Blocco note.` },
  semei: { t: 'Semeiotica', b: `Una scheda per ogni <b>manovra</b>, <b>segno</b> o <b>punto di repere</b>, divise tra semeiotica <b>clinica</b> e <b>chirurgica</b> e per distretto (che scegli tu, per esempio Addome o Torace).<br><br>Ogni scheda è una sezione: descrivi i passaggi, aggiungi foto con <b>＋ Foto</b> (poi puoi farne etichette da rimettere al posto giusto o un’image occlusion) e video nella scheda Video.<br><br><b>Esercitati</b> apre una scheda a caso tra quelle filtrate in modalità Orale: descrivi la manovra a voce e confronta.` },
  labRef: { t: 'Leggi un referto', b: `Scrivi esame e valore (anche la sigla): l’app usa i range delle tue schede e segna in giallo i valori bassi o alti e in rosso quelli critici. Indica il sesso per i range diversi.<br><br>È un esercizio di lettura: in un referto vero vale sempre il range stampato dal laboratorio.` },
  labCalc: { t: 'Calcoli di laboratorio', b: `Gap anionico (anche corretto per l’albumina), calcio corretto, eGFR con la CKD-EPI 2021, LDL di Friedewald, osmolalità calcolata e gap osmolare, sodio corretto per la glicemia. Sotto ogni calcolo c’è la formula.<br><br>Le unità sono quelle convenzionali (mg/dL, mEq/L) dei referti italiani.` },
  labQuiz: { t: 'Allenati', b: `Domande pescate a caso dalle tue schede: range, cause di aumento e diminuzione, quale esame chiedere per una malattia, campione e preparazione. Più schede completi, più domande ci sono.` },
  labEdit: { t: 'Scheda dell’esame', b: `Compila quello che ti serve: i campi vuoti non compaiono nella scheda.<br><br><b>Range</b>: una riga per popolazione (adulti, uomini, donne, bambini); con solo il massimo scrivi “< max”, con solo il minimo “> min”.<br><b>Uso diagnostico</b>: una riga per malattia e soglia, con sensibilità e specificità in percentuale.<br><b>Fattore SI</b>: il numero per cui moltiplicare per passare all’unità SI (per esempio 88,4 per la creatinina da mg/dL a µmol/L).` },
  settings: { t: 'Impostazioni', b: `Ogni gruppo ha il suo tasto ? con la spiegazione. Quelle che cambi qui valgono su questo dispositivo; prompt e preferenze di lettura si sincronizzano.` }
};
function helpBtn(key) {
  const h = HELP[key];
  return h ? `<button type="button" class="help-btn" data-help="${key}" aria-label="Aiuto: ${esc(h.t)}" title="Cos’è?">?</button>` : '';
}
function showHelp(key) {
  const h = HELP[key];
  if (!h) return;
  const sh = openSheet(`
    <h2>${esc(h.t)}</h2>
    <div class="help-body">${h.b}</div>
    <div class="modal-actions"><button class="btn primary" type="button" data-help-close>Ho capito</button></div>`, { label: h.t });
  $('[data-help-close]', sh.el).onclick = () => sh.close();
}
// Dove compaiono i “?”: cerco i titoli e le etichette già presenti nella pagina
const HELP_SPOTS = [
  { sel: '.page-head h1', text: 'I tuoi notebook', key: 'notebooks' },
  { sel: '.page-head h1', hash: /^#\/nb\//, key: 'notebook' },
  { sel: '.page-head h1', text: 'Ripasso', key: 'review' },
  { sel: '.page-head h1', text: 'Flashcard', key: 'cardsPage' },
  { sel: '.page-head h1', text: 'PDF', key: 'pdfs' },
  { sel: '.page-head h1', text: 'Importa', key: 'importPage' },
  { sel: '.page-head h1', text: 'Note cliniche', key: 'clinic' },
  { sel: '.page-head h1', text: 'Casi clinici', key: 'cases' },
  { sel: '.page-head h1', text: 'Da completare', key: 'incomplete' },
  { sel: '.page-head h1', text: 'Glossario', key: 'glossary' },
  { sel: '.page-head h1', text: 'Calendario', key: 'calendar' },
  { sel: '.page-head h1', text: 'Cerca', key: 'search' },
  { sel: '.page-head h1', text: 'Link utili', key: 'links' },
  { sel: '.page-head h1', text: 'Simulazione d’esame', key: 'exam', hash: /^#\/exam(\/|$)/ },
  { sel: '.page-head h1', text: 'Simulazione d’esame', key: 'eqSim', hash: /^#\/examq\/(sim|real)/ },
  { sel: '.page-head h1', text: 'Un appello vero', key: 'eqSim', hash: /^#\/examq\/(sim|real)/ },
  { sel: '.page-head h1', text: 'Preparazione all’esame', key: 'eqPrep', hash: /^#\/examq\/prep/ },
  { sel: '.page-head h1', text: 'Lezioni', key: 'lessons', hash: /^#\/lezioni\// },
  { sel: '.page-head h1', text: 'Mappa dei collegamenti', key: 'graph', hash: /^#\/graph/ },
  { sel: '.page-head h1', text: 'Chiedi alle tue fonti', key: 'ask', hash: /^#\/ask/ },
  { sel: '.page-head h1', text: 'Da sistemare', key: 'inbox', hash: /^#\/inbox/ },
  { sel: '.page-head h1', text: 'Formato degli appunti', key: 'formato', hash: /^#\/formato/ },
  { sel: '.page-head h1', text: 'Esame orale', key: 'eqOral', hash: /^#\/viva\/exam/ },
  { sel: '.page-head h1', text: 'Impostazioni', key: 'settings' },
  { sel: '.page-head h1', text: 'Medicina di laboratorio', key: 'lab' },
  { sel: '.page-head h1', text: 'Semeiotica', key: 'semei' },
  { sel: '.page-head h1', text: 'Domande d’esame', key: 'examq' },
  { sel: '.page-head h1', text: 'Score clinici', key: 'scores' },
  { sel: '.page-head h1', text: 'Diagnosi differenziale', key: 'clinicQuiz' },
  { sel: '.page-head h1', text: 'Articoli', key: 'papers' },
  { sel: '.page-head h1', text: 'Raccolta', key: 'raccolta' },
  { sel: '.page-head h1', text: 'Microbiologia', key: 'micro' },
  { sel: '.page-head h1', text: 'Atlante diagnostico', key: 'atlas' },
  { sel: '.page-head h1', text: 'Atlante di anatomia', key: 'anat' },
  { sel: '.page-head h1', text: 'Farmacologia', key: 'pharma' },
  { sel: '.page-head h1', text: 'Diario di tirocinio', key: 'diary' },
  { sel: '.page-head h1', text: 'Leggi un referto', key: 'labRef' },
  { sel: '.page-head h1', text: 'Calcoli di laboratorio', key: 'labCalc' },
  { sel: '.page-head h1', text: 'Allenati', key: 'labQuiz', hash: /^#\/lab/ },
  { sel: '.page-head h1', text: 'Nuovo esame', key: 'labEdit' },
  { sel: '.page-head h1', text: 'Modifica esame', key: 'labEdit' },
  { sel: 'h2', text: 'Intelligenza artificiale', key: 'ai', hash: /^#\/settings/ },
  { sel: 'h2', text: 'Prompt per l’AI', key: 'prompts', hash: /^#\/settings/ },
  { sel: 'h2', text: 'Sincronizzazione con Google Drive', key: 'sync', hash: /^#\/settings/ },
  { sel: 'h2', text: 'Flashcard', key: 'cardsSet', hash: /^#\/settings/ },
  { sel: 'h2', text: 'Immagini', key: 'images', hash: /^#\/settings/ },
  { sel: 'h2', text: 'StudyHub', key: 'studyhub', hash: /^#\/settings/ },
  { sel: 'h2', text: 'Importazione', key: 'importSet', hash: /^#\/settings/ },
  { sel: 'h2', text: 'Lettura e aspetto', key: 'look', hash: /^#\/settings/ },
  { sel: 'h2', text: 'Backup', key: 'backup', hash: /^#\/settings/ },
  { sel: 'h2', text: 'App sul telefono', key: 'install', hash: /^#\/settings/ },
  { sel: '.provider label.lbl', text: 'Chiave API', key: 'apikey' },
  { sel: '.provider .field > span', text: 'Modello', key: 'model' },
  { sel: '.field > span', text: 'Modelli di riserva', key: 'backupModels' },
  { sel: '.field > span.lbl', text: 'Voce per l’ascolto', key: 'tts' },
  { sel: '#imGroupBox > label.lbl', text: 'Cartella', key: 'importGroup' },
  { sel: '.opts > legend', text: 'Elaborazione', key: 'aiOpts' },
  { after: '.seg[aria-label="Tipo di fonte"]', key: 'importSrc' },
  { after: '.split-seg', key: 'split' },
  { after: '#pdfModeBox', key: 'pdfMode', inside: true },
  { after: '#optImgs', key: 'keepImgs', label: true },
  { after: '.sec-extra', key: 'modes', inside: true }
];
function decorateHelp(root = $('#view')) {
  if (!root) return;
  const h = location.hash || '#/notebooks';
  for (const sp of HELP_SPOTS) {
    if (sp.hash && !sp.hash.test(h)) continue;
    if (sp.sel) {
      $$(sp.sel, root).forEach(el => {
        if (el.querySelector('.help-btn')) return;
        const txt = el.textContent.replace(/\s+/g, ' ').trim();
        if (sp.text && !txt.startsWith(sp.text)) return;
        el.insertAdjacentHTML('beforeend', helpBtn(sp.key));
      });
    } else {
      $$(sp.after, root).forEach(el => {
        if (sp.label) {
          const lab = el.closest('label');
          const span = lab && $('span', lab);
          if (span && !span.querySelector('.help-btn')) span.insertAdjacentHTML('beforeend', helpBtn(sp.key));
          return;
        }
        if (sp.inside) { if (!$(`:scope > .help-btn[data-help="${sp.key}"]`, el)) el.insertAdjacentHTML('beforeend', helpBtn(sp.key)); return; }
        const nx = el.nextElementSibling;
        if (nx && nx.matches(`.help-btn[data-help="${sp.key}"]`)) return;
        el.insertAdjacentHTML('afterend', helpBtn(sp.key));
      });
    }
  }
}
function initHelp() {
  // in cattura: il “?” dentro un’etichetta o una riga non spunta caselle e non apre la pagina
  document.addEventListener('click', e => {
    const b = e.target.closest('.help-btn[data-help]');
    if (!b) return;
    e.preventDefault();
    e.stopPropagation();
    showHelp(b.dataset.help);
  }, true);
  const view = $('#view');
  if (view) {
    let raf = 0;
    new MutationObserver(() => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; decorateHelp(view); }); }).observe(view, { childList: true, subtree: true });
    decorateHelp(view);
  }
  try {
    if (!localStorage.getItem(TUT_KEY)) setTimeout(() => { if (!$('#modalRoot').children.length) openTutorial(); }, 700);
  } catch { /* niente */ }
}

/* ---------- Scelta di materia e posizione in StudyHub ----------
   StudyHub sta sullo stesso sito: i suoi dati si leggono dal localStorage. */
const SH_DATA_KEY = 'multiSubjectDataV6';
function shData() {
  try {
    const d = JSON.parse(localStorage.getItem(SH_DATA_KEY) || 'null');
    return d && d.subjects && typeof d.subjects === 'object' ? d : null;
  } catch { return null; }
}
const shNorm = x => foldAccents(String(x || '')).trim();
function shTopicOf(sec) {
  const d = shData();
  if (!d) return null;
  for (const [name, sub] of Object.entries(d.subjects)) {
    const t = (sub && Array.isArray(sub.topics) ? sub.topics : []).find(x => x && x.nb && x.nb.sec === sec.id);
    if (t) return { t, name };
  }
  return null;
}
// argomenti in ordine di albero, con la profondità
function shTree(sub) {
  const list = (sub && Array.isArray(sub.topics) ? sub.topics : []).filter(t => t && t.id && t.name);
  const ids = new Set(list.map(t => t.id));
  const kids = {};
  list.forEach(t => { const p = t.parent && ids.has(t.parent) && t.parent !== t.id ? t.parent : ''; (kids[p] = kids[p] || []).push(t); });
  const out = [];
  const seen = new Set();
  const walk = (p, depth) => (kids[p] || []).forEach(t => { if (seen.has(t.id)) return; seen.add(t.id); out.push({ t, depth, kids: !!(kids[t.id] || []).length }); walk(t.id, depth + 1); });
  walk('', 0);
  return out;
}
// v3.47: nomi confrontati senza maiuscole, accenti, punteggiatura e spazi doppi;
// se sono quasi uguali (stesse parole importanti) li considero la stessa materia
const shKey = x => foldAccents(String(x || '')).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const SH_STOP = new Set(['e', 'ed', 'di', 'del', 'della', 'dei', 'delle', 'degli', 'il', 'lo', 'la', 'i', 'gli', 'le', 'a', 'in', 'con', 'per', 'da', 'su']);
function shSimilar(a, b) {
  const A = shKey(a), B = shKey(b);
  if (!A || !B) return 0;
  if (A === B) return 1;
  // contano tutte le parole, numeri compresi (Fisiologia I e II restano diverse), tranne articoli e preposizioni
  const words = k => new Set(k.split(' ').filter(w => w && !SH_STOP.has(w)));
  const wa = words(A), wb = words(B);
  if (!wa.size || !wb.size) return 0;
  let inter = 0;
  wa.forEach(w => { if (wb.has(w)) inter++; });
  return inter / Math.max(wa.size, wb.size);
}
const shBest = (list, want, key = x => x, min = 0.6) => {
  let best = null, sc = 0;
  list.forEach(x => { const v = shSimilar(key(x), want); if (v > sc) { sc = v; best = x; } });
  return sc >= min ? best : null;
};
// Chiede sempre materia e argomento. Restituisce false se annulli.
function shPlaceSheet(sec, { relink = false } = {}) {
  return new Promise(resolve => {
    const d = shData();
    const subs = d ? Object.keys(d.subjects) : [];
    const nb = nbById(sec.notebookId);
    const macro = groupOf(sec)?.name || '';
    if (!subs.length) {
      // StudyHub non ancora aperto in questo browser: non vedo le sue materie
      const sh = openSheet(`
        <h2>${relink ? 'Cambia materia in StudyHub' : 'Segna come studiata in StudyHub'}</h2>
        <p class="hint">Non vedo le materie di StudyHub su questo dispositivo: succede se non l’hai ancora aperto qui, o se lo usi in un altro browser. Aprilo una volta (anche qui accanto) e riprova, così scegli dalla lista.</p>
        <label class="field"><span>Oppure scrivi il nome esatto della materia</span><input class="input" id="shSubTxt" value="${esc(nb?.shSubject || nb?.name || '')}"></label>
        <label class="field"><span>Nome dell’argomento</span><input class="input" id="shTopTxt" value="${esc(sec.title)}"></label>
        <div class="modal-actions">
          <button class="btn ghost" type="button" data-sh-pick="no">Annulla</button>
          <button class="btn" type="button" data-sh-pick="open">Apri StudyHub</button>
          <button class="btn primary" type="button" data-sh-pick="ok">Segna lo stesso</button>
        </div>`, { label: 'StudyHub', onClose: v => resolve(v === undefined || v === null ? false : v) });
      $('[data-sh-pick="no"]', sh.el).onclick = () => sh.close(false);
      $('[data-sh-pick="open"]', sh.el).onclick = () => { sh.close(false); ShDock.open(); toast('Quando StudyHub è aperto, tocca di nuovo “Segna come studiata”'); };
      $('[data-sh-pick="ok"]', sh.el).onclick = async () => {
        const name = $('#shSubTxt', sh.el).value.trim();
        if (!name) { toast('Scrivi il nome della materia'); return; }
        if (nb && nb.shSubject !== name) { nb.shSubject = name; await saveNotebook(nb); }
        sh.close({ shSubject: name, topic: $('#shTopTxt', sh.el).value.trim() || sec.title });
      };
      return;
    }
    // la materia: quella usata l’ultima volta per questo notebook, poi la più simile al nome
    const remembered = nb?.shSubject && (subs.find(n => n === nb.shSubject) || shBest(subs, nb.shSubject, x => x, 0.95));
    let subName = remembered || shBest(subs, nb?.name || '') || shBest(subs, macro) || '';
    const ind = n => '\u00a0\u00a0\u00a0'.repeat(n);
    const sh = openSheet(`
      <h2>${relink ? 'Cambia materia o argomento in StudyHub' : 'Segna come studiata in StudyHub'}</h2>
      <div class="sh-from"><span class="lbl">Sezione del Notebook</span><b>${esc(sec.title)}</b><small>${esc([nb?.name, groupPathText(sec)].filter(Boolean).join(' › '))}</small></div>
      <p class="hint">${relink ? 'Si sposta dove scegli qui sotto; dalla materia di prima viene tolta se l’aveva creata il Notebook.' : 'Qui sotto scegli dove metterla <b>in StudyHub</b>, che da oggi ne pianifica i ripassi: gli elenchi mostrano le materie e gli argomenti di StudyHub, non le sezioni del Notebook.'}</p>
      <h3 class="sh-to">Dove va in StudyHub</h3>
      <label class="field"><span>Materia di StudyHub</span>
        <select class="input" id="shSub">
          <option value="" ${subName ? '' : 'selected'} disabled>Scegli la materia…</option>
          ${subs.map(n => `<option value="${esc(n)}" ${n === subName ? 'selected' : ''}>${esc(n)}</option>`).join('')}
          <option value="__new">Nuova materia…</option>
        </select></label>
      <div id="shNewBox" hidden>
        <label class="field"><span>Nome della nuova materia</span><input class="input" id="shNewName" value="${esc((nb?.name || '').trim())}"></label>
        <p class="hint warn-hint" id="shNewWarn" hidden></p>
      </div>
      <div class="seg sh-how" role="radiogroup" aria-label="Argomento">
        <button type="button" role="radio" data-how="link">Collega a un argomento di StudyHub</button>
        <button type="button" role="radio" data-how="new">Nuovo argomento in StudyHub</button>
      </div>
      <div id="shLinkBox">
        <p class="sh-list-h" id="shListH"></p>
        <input type="search" class="input search" id="shTopQ" placeholder="Cerca tra gli argomenti di StudyHub" aria-label="Cerca tra gli argomenti di StudyHub">
        <ul class="list pick-list sh-topics" id="shTopList"></ul>
      </div>
      <div id="shNewTopBox" hidden>
        <label class="field"><span>Nome del nuovo argomento in StudyHub</span><input class="input" id="shTopName" value="${esc(sec.title)}"></label>
        <label class="field"><span>Dentro l’argomento di StudyHub</span><select class="input" id="shParent"></select></label>
      </div>
      <p class="hint" id="shPosHint"></p>
      <div class="modal-actions">
        <button class="btn ghost" type="button" data-sh-pick="no">Annulla</button>
        <button class="btn primary" type="button" data-sh-pick="ok">${relink ? 'Sposta' : 'Segna come studiata'}</button>
      </div>`, { label: 'StudyHub', onClose: v => resolve(v === undefined || v === null ? false : v) });
    let how = 'new';
    let topicId = '';
    const subObj = () => (subName && subName !== '__new' ? d.subjects[subName] : null);
    const freeOf = tree => tree.filter(x => !x.kids && !(x.t.nb && x.t.nb.sec && x.t.nb.sec !== sec.id));
    const setHow = v => {
      how = v;
      $$('[data-how]', sh.el).forEach(b => b.setAttribute('aria-checked', String(b.dataset.how === v)));
      $('#shLinkBox', sh.el).hidden = v !== 'link';
      $('#shNewTopBox', sh.el).hidden = v !== 'new';
      hint();
    };
    const drawTopics = () => {
      const tree = shTree(subObj());
      const free = freeOf(tree);
      const f = shKey($('#shTopQ', sh.el).value);
      const list = free.filter(x => !f || shKey(x.t.name).includes(f)).slice(0, 80);
      // v3.87: ogni argomento con il suo percorso in StudyHub e il suo stato
      const byId = new Map(tree.map(x => [x.t.id, x.t]));
      const pathOf = t => { const out = []; let p = byId.get(t.parent); let k = 0; while (p && k++ < 5) { out.unshift(p.name); p = byId.get(p.parent); } return out.join(' › '); };
      const stOf = t => (t.status === 'todo' ? 'da studiare' : t.learn && typeof t.learn.due === 'number' ? 'in apprendimento' : t.next ? `in ripasso, prossimo ${fmtDue(t.next)}` : '');
      $('#shListH', sh.el).textContent = subObj() ? `Argomenti di StudyHub · ${subName} (${free.length} liberi)` : '';
      $('#shTopList', sh.el).innerHTML = list.map(x => `<li><button type="button" class="row ${x.t.id === topicId ? 'on' : ''}" data-top="${esc(x.t.id)}"><span class="row-main"><span class="row-title">${f ? '' : ind(x.depth)}${esc(x.t.name)}</span>${pathOf(x.t) || stOf(x.t) ? `<span class="row-sub">${esc([pathOf(x.t), stOf(x.t)].filter(Boolean).join(' · '))}</span>` : ''}</span></button></li>`).join('')
        || `<li class="hint">${subObj() ? 'Nessun argomento libero con questo nome.' : 'Scegli prima la materia.'}</li>`;
    };
    const drawSub = () => {
      const isNew = subName === '__new';
      $('#shNewBox', sh.el).hidden = !isNew;
      const tree = shTree(subObj());
      const free = freeOf(tree);
      // l’argomento: quello con lo stesso nome (o quasi) se c’è, altrimenti uno nuovo dentro il macro-argomento
      const same = shBest(free, sec.title, x => x.t.name, 0.8);
      topicId = same ? same.t.id : '';
      const macroHit = shBest(tree.filter(x => x.kids || !x.t.nb), macro, x => x.t.name, 0.8);
      $('#shParent', sh.el).innerHTML = `<option value="">Tra gli argomenti principali</option>${tree.filter(x => !(x.t.nb && x.t.nb.sec)).map(x => `<option value="${esc(x.t.id)}" ${macroHit && macroHit.t.id === x.t.id ? 'selected' : ''}>${ind(x.depth)}${esc(x.t.name)}</option>`).join('')}`;
      $('[data-how="link"]', sh.el).disabled = isNew || !free.length;
      setHow(!isNew && same ? 'link' : 'new');
      drawTopics();
      if (isNew) warnNew();
    };
    const warnNew = () => {
      const v = $('#shNewName', sh.el).value;
      const sim = shBest(subs, v, x => x, 0.6);
      const w = $('#shNewWarn', sh.el);
      w.hidden = !sim;
      if (sim) w.innerHTML = `In StudyHub c’è già “${esc(sim)}”. <button type="button" class="link-btn" data-use="${esc(sim)}">Usa quella</button>`;
    };
    const hint = () => {
      const t = topicId && shTree(subObj()).find(x => x.t.id === topicId);
      $('#shPosHint', sh.el).textContent = !subName ? 'Scegli la materia in cui segnarla.'
        : how === 'link' ? (t ? `La colleghi a “${t.t.name}”: se era da studiare parte oggi, se la ripassi già resta com’è.` : 'Tocca l’argomento a cui collegarla.')
        : `In StudyHub nasce l’argomento “${$('#shTopName', sh.el).value.trim() || sec.title}”${subName === '__new' ? ', in una materia nuova' : ''}.`;
    };
    drawSub();
    $('#shSub', sh.el).addEventListener('change', e => { subName = e.target.value; drawSub(); hint(); });
    $('#shNewName', sh.el).addEventListener('input', warnNew);
    $('#shTopName', sh.el).addEventListener('input', hint);
    $('#shTopQ', sh.el).addEventListener('input', drawTopics);
    sh.el.addEventListener('click', e => {
      const hb = e.target.closest('[data-how]');
      if (hb && !hb.disabled) { setHow(hb.dataset.how); return; }
      const tb = e.target.closest('[data-top]');
      if (tb) { topicId = tb.dataset.top; drawTopics(); hint(); return; }
      const ub = e.target.closest('[data-use]');
      if (ub) { subName = ub.dataset.use; $('#shSub', sh.el).value = subName; drawSub(); hint(); }
    });
    $('[data-sh-pick="no"]', sh.el).onclick = () => sh.close(false);
    $('[data-sh-pick="ok"]', sh.el).onclick = async () => {
      if (!subName) { toast('Scegli la materia'); $('#shSub', sh.el).focus(); return; }
      let chosen = subName;
      if (subName === '__new') {
        chosen = $('#shNewName', sh.el).value.trim();
        if (!chosen) { toast('Scrivi il nome della nuova materia'); return; }
        const sim = shBest(subs, chosen, x => x, 0.6);
        if (sim && !(await modal({ title: 'Creare una materia nuova?', text: `In StudyHub c’è già “${sim}”. Vuoi davvero una materia separata “${chosen}”?`, confirm: 'Sì, nuova materia', cancel: `Usa “${sim}”` }))) chosen = sim;
      }
      if (how === 'link' && !topicId) { toast('Tocca l’argomento a cui collegarla, oppure scegli “Nuovo argomento”'); return; }
      if (nb && nb.shSubject !== chosen) { nb.shSubject = chosen; await saveNotebook(nb); }
      sh.close(how === 'link'
        ? { shSubject: chosen, shPlace: 'link', shTopicId: topicId }
        : { shSubject: chosen, shPlace: 'new', shParentId: $('#shParent', sh.el).value || '', topic: $('#shTopName', sh.el).value.trim() || sec.title });
    };
  });
}

/* ---------- StudyHub accanto al Notebook ---------- */
const SH_URL = 'https://metallia13-ctrl.github.io/Study-hub/';
const SH_ICONS = {
  size: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7"/></svg>',
  small: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 10h-6V4M4 14h6v6M14 10l7-7M10 14l-7 7"/></svg>',
  reload: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.34-5.66"/><path d="M20 4v5h-5"/></svg>',
  ext: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>',
  close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>'
};
const ShDock = {
  KEY: 'nb-sh-dock',
  el: null,
  frame: null,
  src: '',
  prefs() {
    let p = {};
    try { p = JSON.parse(localStorage.getItem(this.KEY) || '{}') || {}; } catch { p = {}; }
    return { w: 420, h: 0.55, open: false, ...p };
  },
  setPrefs(ch) {
    const p = { ...this.prefs(), ...ch };
    try { localStorage.setItem(this.KEY, JSON.stringify(p)); } catch { /* solo una preferenza */ }
    return p;
  },
  url() { const u = String(S().studyhubUrl || '').trim(); return /^https?:\/\/\S+$/i.test(u) ? u : SH_URL; },
  wide: () => matchMedia('(min-width: 900px)').matches,
  isOpen() { return document.body.classList.contains('sh-open'); },
  sameOrigin() { try { return new URL(this.url(), location.href).origin === location.origin; } catch { return false; } },
  maxW() { return Math.max(300, Math.min(1000, window.innerWidth - 232 - 380)); },
  maxH() { return Math.max(240, window.innerHeight - 96 - 24); },
  build() {
    if (this.el) return this.el;
    const el = document.createElement('aside');
    el.className = 'sh-dock';
    el.id = 'shDock';
    el.setAttribute('aria-label', 'StudyHub');
    el.hidden = true;
    el.innerHTML = `
      <div class="sh-grip" role="separator" tabindex="0" aria-label="Trascina per cambiare la dimensione di StudyHub; anche con le frecce"></div>
      <header class="sh-head">
        <span class="sh-title">StudyHub</span>
        <span class="sh-pend" hidden></span>
        <span class="sh-acts">
          <button type="button" class="sh-ic" data-sh="size"></button>
          <button type="button" class="sh-ic" data-sh="reload" aria-label="Ricarica StudyHub" title="Ricarica">${SH_ICONS.reload}</button>
          <a class="sh-ic" data-sh="ext" target="_blank" rel="noopener" aria-label="Apri StudyHub in una scheda a parte" title="Apri a parte">${SH_ICONS.ext}</a>
          <button type="button" class="sh-ic" data-sh="close" aria-label="Chiudi StudyHub" title="Chiudi">${SH_ICONS.close}</button>
        </span>
      </header>
      <div class="sh-body"><p class="sh-msg">Apro StudyHub…</p></div>`;
    document.body.append(el);
    this.el = el;
    el.addEventListener('click', e => {
      const b = e.target.closest('[data-sh]');
      if (!b) return;
      const act = b.dataset.sh;
      if (act === 'close') this.close();
      else if (act === 'reload') this.load(true);
      else if (act === 'size') this.toggleSize();
    });
    this.bindGrip($('.sh-grip', el));
    return el;
  },
  bindGrip(grip) {
    let d = null;
    grip.addEventListener('pointerdown', e => {
      if (e.button > 0) return;
      e.preventDefault();
      try { grip.setPointerCapture(e.pointerId); } catch { /* va bene lo stesso */ }
      const p = this.prefs();
      d = { id: e.pointerId, x: e.clientX, y: e.clientY, w: this.curW(p), h: this.curH(p) };
      this.el.classList.add('resizing');
    });
    grip.addEventListener('pointermove', e => {
      if (!d || e.pointerId !== d.id) return;
      if (this.wide()) this.apply({ w: d.w - (e.clientX - d.x) });
      else this.apply({ hPx: d.h - (e.clientY - d.y) });
    });
    const end = e => {
      if (!d || e.pointerId !== d.id) return;
      d = null;
      this.el.classList.remove('resizing');
      this.savePos();
    };
    grip.addEventListener('pointerup', end);
    grip.addEventListener('pointercancel', end);
    grip.addEventListener('keydown', e => {
      const p = this.prefs();
      const wide = this.wide();
      const dir = { ArrowLeft: 1, ArrowRight: -1, ArrowUp: 1, ArrowDown: -1 }[e.key];
      if (!dir) return;
      e.preventDefault();
      if (wide) this.apply({ w: this.curW(p) + dir * 32 }); else this.apply({ hPx: this.curH(p) + dir * 40 });
      this.savePos();
    });
  },
  curW(p = this.prefs()) { return Math.round(Math.min(this.maxW(), Math.max(300, +p.w || 420))); },
  curH(p = this.prefs()) { return Math.round(Math.min(this.maxH(), Math.max(220, (+p.h || 0.55) * this.maxH()))); },
  apply({ w, hPx } = {}) {
    const p = this.prefs();
    const ww = w === undefined ? this.curW(p) : Math.round(Math.min(this.maxW(), Math.max(300, w)));
    const hh = hPx === undefined ? this.curH(p) : Math.round(Math.min(this.maxH(), Math.max(220, hPx)));
    const root = document.documentElement.style;
    root.setProperty('--sh-w', `${ww}px`);
    root.setProperty('--sh-h', `${hh}px`);
    this._w = ww;
    this._h = hh;
    if (this.el) {
      const big = this.wide() ? ww >= this.maxW() - 4 : hh >= this.maxH() - 4;
      const b = $('[data-sh="size"]', this.el);
      b.innerHTML = big ? SH_ICONS.small : SH_ICONS.size;
      b.setAttribute('aria-label', big ? 'Rimpicciolisci StudyHub' : 'Ingrandisci StudyHub');
      b.title = big ? 'Più piccolo' : 'Più grande';
    }
  },
  savePos() {
    if (this.wide()) this.setPrefs({ w: this._w }); else this.setPrefs({ h: +(this._h / this.maxH()).toFixed(3) });
  },
  toggleSize() {
    const p = this.prefs();
    if (this.wide()) {
      const big = this.curW(p) >= this.maxW() - 4;
      this.apply({ w: big ? 380 : this.maxW() });
    } else {
      const big = this.curH(p) >= this.maxH() - 4;
      this.apply({ hPx: big ? this.maxH() * 0.5 : this.maxH() });
    }
    this.savePos();
  },
  load(force = false) {
    const body = $('.sh-body', this.el);
    const url = this.url();
    $('[data-sh="ext"]', this.el).href = url;
    if (this.frame && this.src === url && !force) return;
    const msg = $('.sh-msg', body);
    msg.hidden = false;
    msg.textContent = 'Apro StudyHub…';
    if (!this.frame) {
      this.frame = document.createElement('iframe');
      this.frame.className = 'sh-frame';
      this.frame.title = 'StudyHub';
      this.frame.setAttribute('allow', 'autoplay; fullscreen; clipboard-read; clipboard-write; screen-wake-lock');
      body.append(this.frame);
    }
    this.src = url;
    let ok = false;
    clearTimeout(this.slowT);
    this.frame.onload = () => { ok = true; msg.hidden = true; };
    this.slowT = setTimeout(() => {
      if (ok) return;
      msg.innerHTML = `StudyHub non risponde. Controlla la connessione, poi tocca Ricarica, oppure <a href="${esc(url)}" target="_blank" rel="noopener">aprilo a parte</a>.`;
    }, 15000);
    this.frame.src = url;
  },
  open() {
    this.build();
    if (typeof Pad !== 'undefined' && Pad.isOpen()) Pad.close();
    if (typeof Split !== 'undefined' && Split.isOpen()) Split.close();
    this.el.hidden = false;
    document.body.classList.add('sh-open');
    this.apply();
    this.load();
    this.setPrefs({ open: true });
    this.refresh();
    if (!this.sameOrigin() && !this.warned) { this.warned = true; toast('StudyHub è su un altro sito: lo vedi qui, ma gli argomenti studiati non gli arrivano in automatico', 'err'); }
  },
  close() {
    if (!this.el) return;
    this.el.hidden = true;
    document.body.classList.remove('sh-open');
    this.setPrefs({ open: false });
    this.refresh();
  },
  toggle() { if (this.isOpen()) this.close(); else this.open(); },
  reset() {
    if (this.frame) { this.frame.remove(); this.frame = null; this.src = ''; }
    if (this.isOpen()) this.load();
  },
  // numero di argomenti che StudyHub non ha ancora letto, nel menu e nel pannello
  refresh() {
    const n = Bridge.pending();
    const badge = $('#shBadge');
    if (badge) { badge.hidden = !n; badge.textContent = n; }
    $$('[data-sh-toggle]').forEach(a => { a.classList.toggle('sh-on', this.isOpen()); a.setAttribute('aria-pressed', String(this.isOpen())); });
    if (this.el) {
      const p = $('.sh-pend', this.el);
      p.hidden = !n;
      p.textContent = n ? `${n} da leggere` : '';
      p.title = n ? `${n} ${n === 1 ? 'aggiornamento attende' : 'aggiornamenti attendono'} che StudyHub li legga` : '';
    }
  },
  init() {
    document.addEventListener('click', e => {
      const a = e.target.closest('a[href="#/studyhub"]');
      if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
      e.preventDefault();
      if (a.hasAttribute('data-sh-open')) this.open(); else this.toggle();
    });
    window.addEventListener('resize', () => { if (this.isOpen()) this.apply(); });
    window.addEventListener('storage', e => { if (e.key === Bridge.OUT || e.key === Bridge.ACK) this.refresh(); });
    this.refresh();
    // sul PC riapre il pannello se l’avevi lasciato aperto
    if (this.prefs().open && this.wide()) this.open();
  }
};


/* =====================================================================
   v4.39: Sezione Allenamento (#/quiz) — tutti i quiz, Occludi, Etichette
   e gli strumenti interattivi dell'app in un'unica centrale.
   ===================================================================== */
const quizHubState = { nb: '', tab: 'all', q: '' };

function viewQuizHub(tabParam = '') {
  const VALID_TABS = ['all', 'visual', 'quiz', 'recall', 'clinic'];
  if (tabParam && VALID_TABS.includes(tabParam)) quizHubState.tab = tabParam;
  const studyNbs = state.notebooks.filter(n => !n.kind).sort((a, b) => a.name.localeCompare(b.name, 'it'));
  if (quizHubState.nb && !studyNbs.some(n => n.id === quizHubState.nb)) quizHubState.nb = '';

  const whereOf = s => {
    const nb = nbById(s.notebookId);
    const gp = groupPathText(s);
    const nbLabel = nb ? (SPECIALS[nb.kind]?.name || (nb.kind === 'cases' ? 'Casi clinici' : nb.name)) : '';
    return [nbLabel, gp].filter(Boolean).join(' › ');
  };

  // Calcola tutti gli esercizi disponibili dato il filtro materia e ricerca
  const collect = (nbFilter, qRaw) => {
    const matchSec = s => {
      if (nbFilter && s.notebookId !== nbFilter) return false;
      return matchTokens(`${s.title} ${whereOf(s)} ${tagsOf(s).join(' ')}`, qRaw);
    };
    const matchStudySec = s => {
      const nb = nbById(s.notebookId);
      if (!nb || nb.kind) return false;
      return matchSec(s);
    };

    // 1. Etichette sugli schemi (anche da Atlanti quando filtro = tutte le materie)
    const labelItems = [];
    for (const s of liveSecs()) {
      if (nbFilter && s.notebookId !== nbFilter) continue;
      const imgs = labelImages(s);
      if (!imgs.length) continue;
      if (!matchTokens(`${s.title} ${whereOf(s)} etichette schemi`, qRaw)) continue;
      const sets = labelSets(s);
      imgs.forEach((imgId, idx) => {
        const masks = (sets[imgId]?.masks || []).length;
        labelItems.push({ sec: s, imgId, masks, idx, due: isDue(s) });
      });
    }
    labelItems.sort((a, b) => (b.due - a.due) || ((b.sec.updated || 0) - (a.sec.updated || 0)));

    // 1b. Schemi e mappe HTML messi in Allenamento (v4.81)
    const htmlItems = htmlTrainItems()
      .filter(({ sec, h }) => (!nbFilter || sec.notebookId === nbFilter) && matchTokens(`${h.name} ${sec.title} ${whereOf(sec)} ${tagsOf(sec).join(' ')} schemi mappe html`, qRaw))
      .sort((a, b) => (isDue(b.sec) - isDue(a.sec)) || a.h.name.localeCompare(b.h.name, 'it'));

    // 2. Flashcard a occlusione
    const ioScope = nbFilter ? `io-${nbFilter}` : 'io-all';
    const ioCards = state.cards.filter(c => !c.suspended && c.type === 'occlusion' && (!nbFilter || c.notebookId === nbFilter));
    const ioCnt = cardCounts(ioCards);
    const ioBySecMap = new Map();
    ioCards.forEach(c => {
      const sid = c.sectionId || `nb:${c.notebookId}`;
      const sec = c.sectionId ? secById(c.sectionId) : null;
      const title = sec ? sec.title : (nbById(c.notebookId)?.name || 'Flashcard');
      const sub = sec ? whereOf(sec) : 'Senza sezione collegata';
      if (!matchTokens(`${title} ${sub} occlusione immagini`, qRaw)) return;
      if (!ioBySecMap.has(sid)) ioBySecMap.set(sid, { sid, sec, title, sub, cards: [] });
      ioBySecMap.get(sid).cards.push(c);
    });
    const ioGroups = [...ioBySecMap.values()].sort((a, b) => b.cards.length - a.cards.length);

    // 3. PDF con riquadri Occludi
    const pdfOccs = (state.pdfs || []).map(p => {
      if (nbFilter && p.notebookId !== nbFilter) return null;
      const occs = (p.annots || []).filter(a => a.type === 'occ');
      if (!occs.length) return null;
      const sec = p.sectionId ? secById(p.sectionId) : null;
      const sub = sec ? whereOf(sec) : (nbById(p.notebookId)?.name || '');
      if (!matchTokens(`${p.name} ${sec?.title || ''} ${sub} pdf occludi occlusioni`, qRaw)) return null;
      const pages = [...new Set(occs.map(a => a.page))].sort((a, b) => a - b);
      return { pdf: p, sec, sub, count: occs.length, pages, firstPage: pages[0] || 1 };
    }).filter(Boolean).sort((a, b) => (b.pdf.updated || 0) - (a.pdf.updated || 0));

    // 4. Mappe mentali (quiz)
    const mapSecs = liveSecs().filter(s => matchStudySec(s) && mapsOf(s).length > 0)
      .sort((a, b) => (isDue(b) - isDue(a)) || ((b.updated || 0) - (a.updated || 0)));

    // 5. Quiz di discriminazione (per materia / cartelle / sezioni)
    const dqNbs = studyNbs.filter(n => (!nbFilter || n.id === nbFilter) && secsOf(n.id).some(s => aiText(s.md || '').trim().length > 40) && matchTokens(`${n.name} quiz discriminazione`, qRaw));
    const dqFolders = [];
    (nbFilter ? [nbById(nbFilter)].filter(Boolean) : studyNbs).forEach(nb => {
      groupsOf(nb).forEach(g => {
        const tree = groupTreeIds(nb, g);
        const usable = secsOf(nb.id).filter(s => tree.has(s.groupId) && aiText(s.md || '').trim().length > 40);
        if (usable.length < 2) return;
        const path = [...groupAncestors(nb, g).map(x => x.name), g.name].join(' › ');
        if (!matchTokens(`${nb.name} ${path} quiz discriminazione`, qRaw)) return;
        dqFolders.push({ nb, g, path, count: usable.length });
      });
    });
    const dqSecs = liveSecs().filter(s => matchStudySec(s) && aiText(s.md || '').trim().length > 60)
      .sort((a, b) => (isDue(b) - isDue(a)) || ((b.updated || 0) - (a.updated || 0)));

    // 6. Domande per il richiamo nelle sezioni
    const qSecs = liveSecs().filter(s => matchStudySec(s) && (s.questions || []).length > 0)
      .sort((a, b) => (isDue(b) - isDue(a)) || ((b.questions || []).length - (a.questions || []).length));

    // 7. Banca domande d'esame
    const allEq = examQs().filter(x => !nbFilter || x.notebookId === nbFilter);

    // 8. Cloze + Punti deboli
    const clozeSecs = liveSecs().filter(s => matchStudySec(s) && clozeOf(s) > 0)
      .map(s => ({ sec: s, n: clozeOf(s), weak: czWeakOf(s).length, due: isDue(s) }))
      .sort((a, b) => (b.due - a.due) || (b.weak - a.weak) || ((b.sec.updated || 0) - (a.sec.updated || 0)));

    const weakSecs = liveSecs().filter(s => matchStudySec(s) && czWeakOf(s).length > 0)
      .map(s => ({ sec: s, weak: czWeakOf(s).length, due: isDue(s) }))
      .sort((a, b) => (b.due - a.due) || (b.weak - a.weak));

    // 9. Flashcard generali (ambito scelto)
    const cardScope = nbFilter || 'all';
    const allCards = state.cards.filter(c => !c.suspended && (!nbFilter || c.notebookId === nbFilter));
    const allCardsCnt = cardCounts(allCards);

    // 10. Clinica, Atlanti, Laboratorio, Casi, Farmaci
    const anatNb = specialNb('anat');
    const atlasNb = specialNb('atlas');
    const pharmaNb = specialNb('pharma');
    const anatCount = anatNb ? secsOf(anatNb.id).filter(s => imageRefs(s.md).length).length : 0;
    const atlasCount = atlasNb ? secsOf(atlasNb.id).filter(s => imageRefs(s.md).length).length : 0;
    const pharmaCount = pharmaNb ? secsOf(pharmaNb.id).length : 0;
    const cnAll = clinicalNotes().filter(n => !nbFilter || n.nbId === nbFilter);
    const cnQuizReady = cnAll.filter(n => (n.symptoms || []).length >= 2).length;
    const labCount = labExams().length;
    const cnb = casesNb();
    const casesList = (cnb ? secsOf(cnb.id) : []).filter(s => {
      if (nbFilter && s.case?.nbId !== nbFilter) return false;
      return matchTokens(`${s.title} ${s.case?.spec || ''} ${tagsOf(s).join(' ')} casi clinici`, qRaw);
    }).sort((a, b) => (b.updated || 0) - (a.updated || 0));

    // Sezioni pronte per Orale / Pagina bianca / Interrogazione
    const recallSecs = liveSecs().filter(s => matchStudySec(s) && aiText(s.md || '').trim().length > 80)
      .sort((a, b) => (isDue(b) - isDue(a)) || ((b.updated || 0) - (a.updated || 0)));

    return {
      labelItems, htmlItems, ioScope, ioCards, ioCnt, ioGroups, pdfOccs, mapSecs,
      dqNbs, dqFolders, dqSecs, qSecs, allEq, clozeSecs, weakSecs,
      cardScope, allCards, allCardsCnt,
      anatCount, atlasCount, pharmaCount, cnQuizReady, labCount, casesList, recallSecs
    };
  };

  // Calcola un esercizio consigliato da lanciare subito
  const pickSmartExercise = d => {
    const cands = [];
    d.weakSecs.slice(0, 6).forEach(w => cands.push({
      priority: w.due ? 1 : 2,
      msg: `Punti deboli su “${w.sec.title}” (${w.weak} parti da fissare)`,
      run: () => go(`#/sec/${w.sec.id}/${clozeOf(w.sec) ? 'cloze' : 'dquiz'}`)
    }));
    const ioDue = (d.ioCnt.r || 0) + (d.ioCnt.l || 0);
    if (ioDue > 0) cands.push({
      priority: 1,
      msg: `Ripasso di ${ioDue} flashcard a occlusione`,
      run: () => go(`#/study/${d.ioScope}/ripassa`)
    });
    d.labelItems.filter(x => x.due).slice(0, 5).forEach(x => cands.push({
      priority: 1,
      msg: `Etichette sullo schema di “${x.sec.title}”`,
      run: () => startLabels(x.sec, x.imgId)
    }));
    d.clozeSecs.filter(x => x.due).slice(0, 6).forEach(x => cands.push({
      priority: 2,
      msg: `Cloze in scadenza: “${x.sec.title}”`,
      run: () => go(`#/sec/${x.sec.id}/cloze`)
    }));
    d.qSecs.filter(s => isDue(s)).slice(0, 6).forEach(s => cands.push({
      priority: 2,
      msg: `Domande in scadenza: “${s.title}”`,
      run: () => go(`#/sec/${s.id}/quiz`)
    }));
    d.labelItems.slice(0, 8).forEach(x => cands.push({
      priority: 3,
      msg: `Etichette sullo schema di “${x.sec.title}”`,
      run: () => startLabels(x.sec, x.imgId)
    }));
    d.htmlItems.slice(0, 8).forEach(x => cands.push({
      priority: x.sec && isDue(x.sec) ? 2 : 3,
      msg: `Schema HTML “${x.h.name}”`,
      run: () => openHtmlTraining(x.sec.id, x.h.id)
    }));
    d.pdfOccs.slice(0, 6).forEach(x => cands.push({
      priority: 3,
      msg: `Ripasso occlusioni nel PDF “${x.pdf.name}”`,
      run: () => go(`#/pdf/${x.pdf.id}/${x.firstPage}/occ`)
    }));
    if ((d.allCardsCnt.r || 0) + (d.allCardsCnt.l || 0) + (d.allCardsCnt.n || 0) > 0) cands.push({
      priority: 3,
      msg: 'Sessione di flashcard',
      run: () => go(`#/study/${d.cardScope}`)
    });
    d.qSecs.slice(0, 8).forEach(s => cands.push({
      priority: 4,
      msg: `Domande su “${s.title}”`,
      run: () => go(`#/sec/${s.id}/quiz`)
    }));
    d.dqSecs.slice(0, 8).forEach(s => cands.push({
      priority: 4,
      msg: `Quiz di discriminazione su “${s.title}”`,
      run: () => go(`#/sec/${s.id}/dquiz`)
    }));
    if (d.allEq.length) cands.push({
      priority: 4,
      msg: 'Allenamento sulle domande d’esame',
      run: () => { if (quizHubState.nb) eqState.nb = quizHubState.nb; go('#/examq/quiz'); }
    });
    if (!cands.length) return null;
    const minP = Math.min(...cands.map(c => c.priority));
    const best = cands.filter(c => c.priority <= minP + 1);
    return best[Math.floor(Math.random() * best.length)];
  };

  setView(`
    <header class="page-head qh-head">
      <div>
        <h1>Allenamento</h1>
        <p class="lede" id="qhLede">Tutti i quiz, Occludi, Etichette, Cloze, Mappe e simulazioni in un unico posto.</p>
      </div>
      <div class="actions">
        <button class="btn primary" type="button" data-qh="smart">🎯 Proponimi un esercizio</button>
      </div>
    </header>
    <div class="qh-filters">
      <select class="input qh-nb" id="qhNb" aria-label="Filtra per materia">
        <option value="">Tutte le materie</option>
        ${studyNbs.map(n => `<option value="${n.id}" ${quizHubState.nb === n.id ? 'selected' : ''}>${esc(n.name)}</option>`).join('')}
      </select>
      <input type="search" class="input search qh-q" id="qhQ" placeholder="Cerca un argomento, schema, PDF o cartella…" aria-label="Cerca tra gli esercizi" value="${esc(quizHubState.q)}">
    </div>
    <nav class="tabs qh-tabs" role="tablist" aria-label="Categorie di allenamento" id="qhTabs"></nav>
    <div id="qhBody"></div>
  `);

  let curData = null;

  const secSub = s => whereOf(s);
  const renderSecRow = (s, href, rightHtml, extra = '') => `
    <li><a class="row" href="${href}">
      <span class="row-main">
        <span class="row-title">${esc(s.title)}</span>
        <span class="row-sub">${esc([secSub(s), extra].filter(Boolean).join(' · '))}</span>
      </span>
      ${rightHtml}
    </a></li>`;

  const renderVisual = (d, compact = false) => {
    const parts = [];

    // Schemi con Etichette
    const lblShow = compact ? d.labelItems.slice(0, 8) : d.labelItems;
    parts.push(`
      <section class="qh-sec">
        <div class="qh-sechead">
          <h2>Etichette sugli schemi <span class="muted-inline">(${d.labelItems.length})</span></h2>
          ${compact && d.labelItems.length > lblShow.length ? '<button type="button" class="link-btn" data-qtab="visual">Vedi tutti →</button>' : ''}
        </div>
        ${lblShow.length ? `<div class="qh-vis-grid">${lblShow.map(it => `
          <button type="button" class="qh-vis-card" data-qh-label="${it.sec.id}" data-qh-img="${it.imgId}">
            <span class="qh-vis-thumb"><img class="nb-img" data-img="${it.imgId}" alt=""><span class="qh-vis-badge">${it.masks} ${it.masks === 1 ? 'etichetta' : 'etichette'}</span></span>
            <span class="qh-vis-info">
              <span class="qh-vis-t">${esc(it.sec.title)}</span>
              <span class="qh-vis-s">${esc(secSub(it.sec))}${it.due ? ' · <b class="qh-due-txt">oggi</b>' : ''}</span>
            </span>
          </button>`).join('')}</div>` : '<p class="hint">Nessuno schema con etichette in questa selezione. Aprilo in una sezione con immagini e tocca “Etichette” per crearlo.</p>'}
      </section>`);

    // Schemi e mappe HTML (v4.81)
    const hShow = compact ? d.htmlItems.slice(0, 6) : d.htmlItems;
    parts.push(`
      <section class="qh-sec">
        <div class="qh-sechead">
          <h2>Schemi e mappe HTML <span class="muted-inline">(${d.htmlItems.length})</span></h2>
          <span class="inline">
            ${compact && d.htmlItems.length > hShow.length ? '<button type="button" class="link-btn" data-qtab="visual">Vedi tutti →</button>' : ''}
            <button type="button" class="btn sm ghost" data-qh-html-add title="Carica uno o più file HTML: ognuno diventa una sezione della materia scelta ed entra in Allenamento">＋ Carica</button>
          </span>
        </div>
        ${hShow.length ? `<ul class="list qh-html-list">${hShow.map(({ sec, h }) => `
          <li class="qh-dual-row">
            <div class="qh-dual-main">
              <button type="button" class="qh-dual-t link-btn" data-qh-html="${sec.id}:${h.id}">${esc(h.name)}</button>
              <span class="row-sub">${esc([h.name !== sec.title ? sec.title : '', whereOf(sec)].filter(Boolean).join(' · '))}${isDue(sec) ? ' · <b class="qh-due-txt">oggi</b>' : ''}</span>
            </div>
            <div class="inline">
              <button type="button" class="btn sm primary" data-qh-html="${sec.id}:${h.id}" title="Apri a schermo intero">▶ Apri</button>
              <a class="btn sm ghost" href="#/sec/${sec.id}/read" title="Vai alla sezione">Sezione</a>
            </div>
          </li>`).join('')}</ul>` : `<p class="hint">${quizHubState.q ? 'Nessuno schema HTML con questa ricerca.' : 'Nessuno schema HTML qui. Con <b>＋ Carica</b> ne aggiungi uno nuovo, oppure apri una mappa HTML in una sezione e tocca <b>🎯 Allenamento</b>.'}</p>`}
      </section>`);

    // Occludi: Flashcard a occlusione + PDF con Occludi
    const ioTotal = d.ioCards.length;
    const ioDueAll = (d.ioCnt.r || 0) + (d.ioCnt.l || 0) + (d.ioCnt.n || 0);
    const pdfShow = compact ? d.pdfOccs.slice(0, 6) : d.pdfOccs;
    parts.push(`
      <section class="qh-sec">
        <div class="qh-sechead"><h2>Occludi: Immagini & PDF</h2></div>
        <div class="qh-cards-row">
          <div class="qh-box">
            <div class="qh-box-top">
              <div>
                <h3>Flashcard a occlusione</h3>
                <p class="hint">${ioTotal ? `${ioTotal} ${ioTotal === 1 ? 'riquadro attivo' : 'riquadri attivi'}${quizHubState.nb ? ` in ${esc(nbById(quizHubState.nb)?.name || '')}` : ' in tutte le materie'}.` : 'Ancora nessuna flashcard a occlusione qui.'}</p>
              </div>
              ${ioTotal ? countsHtml(d.ioCnt) : ''}
            </div>
            ${ioTotal ? `<div class="inline">${ioDueAll ? studyBtns(d.ioScope, d.ioCnt, { cls: 'sm' }) : '<span class="pill soft">Tutto ripassato per oggi</span>'}${d.ioGroups.length ? `<a class="btn sm ghost" href="#/${quizHubState.nb ? `deck/${quizHubState.nb}` : 'cards'}">Apri mazzi</a>` : ''}</div>` : ''}
            ${!compact && d.ioGroups.length ? `<ul class="list qh-mini-list">${d.ioGroups.slice(0, 20).map(g => `
              <li><a class="row" href="${g.sec ? `#/study/sec-${g.sec.id}` : `#/study/${d.ioScope}`}">
                <span class="row-main"><span class="row-title">${esc(g.title)}</span><span class="row-sub">${esc(g.sub)}</span></span>
                <span class="pill soft">${g.cards.length}</span>
              </a></li>`).join('')}</ul>` : ''}
          </div>
          <div class="qh-box">
            <div class="qh-box-top">
              <div>
                <h3>PDF con riquadri Occludi</h3>
                <p class="hint">${d.pdfOccs.length ? `${d.pdfOccs.length} ${d.pdfOccs.length === 1 ? 'PDF pronto' : 'PDF pronti'}: toccandone uno si apre subito in modalità ripasso occlusioni.` : 'Nessun PDF con occlusioni: nel lettore PDF usa lo strumento “Occludi”.'}</p>
              </div>
            </div>
            ${pdfShow.length ? `<ul class="list qh-mini-list">${pdfShow.map(x => `
              <li><a class="row" href="#/pdf/${x.pdf.id}/${x.firstPage}/occ">
                <span class="row-main"><span class="row-title">${esc(x.pdf.name)}</span><span class="row-sub">${esc([x.sub, `${x.count} ${x.count === 1 ? 'riquadro' : 'riquadri'} (${x.pages.length === 1 ? `p. ${x.pages[0]}` : `${x.pages.length} pagine`})`].filter(Boolean).join(' · '))}</span></span>
                <span class="pill">Ripassa ›</span>
              </a></li>`).join('')}</ul>` : ''}
          </div>
        </div>
      </section>`);

    // Atlanti visivi + Mappe mentali in modalità quiz
    const mapShow = compact ? d.mapSecs.slice(0, 6) : d.mapSecs;
    parts.push(`
      <section class="qh-sec">
        <div class="qh-sechead"><h2>Atlanti visivi & Mappe in quiz</h2></div>
        <div class="qh-quick-grid">
          <a class="qh-tool-card" href="#/anat/quiz">
            <span class="qh-tool-ic" aria-hidden="true">🦴</span>
            <span class="qh-tool-body"><b>Indovina dall’immagine · Anatomia</b><small>${d.anatCount >= 4 ? `${d.anatCount} tavole pronte per il quiz` : `${d.anatCount} tavole (servono almeno 4)`}</small></span>
          </a>
          <a class="qh-tool-card" href="#/atlas/quiz">
            <span class="qh-tool-ic" aria-hidden="true">🩺</span>
            <span class="qh-tool-body"><b>Indovina dall’immagine · Diagnostica</b><small>${d.atlasCount >= 4 ? `${d.atlasCount} immagini pronte (ECG, Rx…)` : `${d.atlasCount} immagini (servono almeno 4)`}</small></span>
          </a>
        </div>
        ${mapShow.length ? `
          <h3 class="sub3 qh-sub3">Mappe mentali in modalità quiz (${d.mapSecs.length})</h3>
          <ul class="list">${mapShow.map(s => `
            <li class="qh-dual-row">
              <div class="qh-dual-main">
                <a class="qh-dual-t" href="#/sec/${s.id}/map">${esc(s.title)}</a>
                <span class="row-sub">${esc(secSub(s))} · ${mapsOf(s).length} ${mapsOf(s).length === 1 ? 'mappa' : 'mappe'}</span>
              </div>
              <div class="inline">
                <button type="button" class="btn sm primary" data-qh-map-rebuild="${s.id}" title="Togli i rami e ricostruisci la mappa a memoria">🧩 Ricostruisci</button>
                <button type="button" class="btn sm ghost" data-qh-map="${s.id}" title="Copri e scopri i rami">Ripassa</button>
              </div>
            </li>`).join('')}</ul>` : ''}
      </section>`);

    return parts.join('');
  };

  const renderQuizzes = (d, compact = false) => {
    const parts = [];
    const curNb = quizHubState.nb ? nbById(quizHubState.nb) : null;

    // Lanci rapidi: Discriminazione, Simulazione d'esame, Domande d'esame
    parts.push(`
      <section class="qh-sec">
        <div class="qh-sechead"><h2>Quiz su materie & esami</h2></div>
        <div class="qh-quick-grid">
          ${curNb ? `
            <a class="qh-tool-card" href="#/dquiz/nb/${curNb.id}">
              <span class="qh-tool-ic" aria-hidden="true">⚡</span>
              <span class="qh-tool-body"><b>Quiz di discriminazione · ${esc(curNb.name)}</b><small>Mescola più sezioni e paragrafi per allenarti a non confonderli</small></span>
            </a>
            <a class="qh-tool-card" href="#/exam/${curNb.id}">
              <span class="qh-tool-ic" aria-hidden="true">🎓</span>
              <span class="qh-tool-body"><b>Simulazione d’esame · ${esc(curNb.name)}</b><small>Mix casuale di domande, cloze e flashcard a tempo</small></span>
            </a>` : ''}
          <button type="button" class="qh-tool-card" data-qh-eq>
            <span class="qh-tool-ic" aria-hidden="true">📝</span>
            <span class="qh-tool-body"><b>Banca domande d’esame</b><small>${d.allEq.length ? `${d.allEq.length} ${d.allEq.length === 1 ? 'domanda pronta' : 'domande pronte'} per l’allenamento` : 'Nessuna domanda d’esame in questa selezione'}</small></span>
          </button>
        </div>
        ${!curNb && d.dqNbs.length ? `
          <h3 class="sub3 qh-sub3">Quiz di discriminazione e Simulazione per materia</h3>
          <div class="qh-nb-grid">${d.dqNbs.map(n => `
            <div class="qh-nb-card">
              <div class="qh-nb-t"><span class="pad-arch-dot" style="--h:${hueOf(n.id)}"></span><b>${esc(n.name)}</b></div>
              <div class="inline">
                <a class="btn sm" href="#/dquiz/nb/${n.id}">Quiz discriminazione</a>
                <a class="btn sm ghost" href="#/exam/${n.id}">Simulazione</a>
              </div>
            </div>`).join('')}</div>` : ''}
        ${!compact && d.dqFolders.length ? `
          <h3 class="sub3 qh-sub3">Quiz di discriminazione per cartella (${d.dqFolders.length})</h3>
          <div class="tag-cloud">${d.dqFolders.slice(0, 40).map(f => `<a class="tag" href="#/dquiz/grp/${f.g.id}">${esc(curNb ? f.path : `${f.nb.name} › ${f.path}`)} (${f.count})</a>`).join('')}</div>` : ''}
      </section>`);

    // Domande salvate nelle sezioni
    const qShow = compact ? d.qSecs.slice(0, 8) : d.qSecs.slice(0, 80);
    parts.push(`
      <section class="qh-sec">
        <div class="qh-sechead">
          <h2>Domande per il richiamo nelle sezioni <span class="muted-inline">(${d.qSecs.length})</span></h2>
          ${compact && d.qSecs.length > qShow.length ? '<button type="button" class="link-btn" data-qtab="quiz">Vedi tutte →</button>' : ''}
        </div>
        ${qShow.length ? `<ul class="list">${qShow.map(s => renderSecRow(s, `#/sec/${s.id}/quiz`, `<span class="pill soft">${(s.questions || []).length} dom.</span>`)).join('')}</ul>`
          : '<p class="hint">Nessuna sezione con domande per il richiamo in questa selezione.</p>'}
      </section>`);

    // Quiz di discriminazione su singola sezione (solo nella scheda dedicata)
    if (!compact && d.dqSecs.length) {
      parts.push(`
        <section class="qh-sec">
          <div class="qh-sechead"><h2>Quiz su singola sezione <span class="muted-inline">(${d.dqSecs.length})</span></h2></div>
          <ul class="list">${d.dqSecs.slice(0, 60).map(s => renderSecRow(s, `#/sec/${s.id}/dquiz`, statusPill(s))).join('')}</ul>
        </section>`);
    }

    return parts.join('');
  };

  const renderRecall = (d, compact = false) => {
    const parts = [];
    const curNb = quizHubState.nb ? nbById(quizHubState.nb) : null;
    const cardsDue = (d.allCardsCnt.r || 0) + (d.allCardsCnt.l || 0) + (d.allCardsCnt.n || 0);

    // Flashcard + Interrogazione AI
    parts.push(`
      <section class="qh-sec">
        <div class="qh-sechead"><h2>Flashcard & Interrogazione orale</h2></div>
        <div class="qh-cards-row">
          <div class="qh-box">
            <div class="qh-box-top">
              <div><h3>Flashcard${curNb ? ` · ${esc(curNb.name)}` : ''}</h3><p class="hint">${d.allCards.length} carte attive</p></div>
              ${d.allCards.length ? countsHtml(d.allCardsCnt) : ''}
            </div>
            <div class="inline">
              ${cardsDue ? studyBtns(d.cardScope, d.allCardsCnt, { cls: 'sm' }) : '<span class="pill soft">Nessuna carta da fare ora</span>'}
              <a class="btn sm ghost" href="#/${curNb ? `deck/${curNb.id}` : 'cards'}">Apri mazzi</a>
            </div>
          </div>
          <div class="qh-box">
            <div class="qh-box-top">
              <div><h3>Interrogazione AI</h3><p class="hint">Il professore ti fa domande dai tuoi appunti e valuta le risposte a voce.</p></div>
            </div>
            <div class="inline">
              <a class="btn sm primary" href="#/${curNb ? `viva/nb/${curNb.id}` : 'viva'}">${curNb ? `Interrogami su ${esc(curNb.name)}` : 'Scegli materia'}</a>
              <a class="btn sm ghost" href="#/review">Coda di ripasso</a>
            </div>
          </div>
        </div>
      </section>`);

    // Afferenze & Efferenze delle strutture (10-connessioni.js)
    if (typeof connsAll === 'function') {
      const conns = connsAll().filter(c => !curNb || c.notebookId === curNb.id);
      const cDue = conns.filter(connDue).length;
      const cInv = conns.reduce((a, c) => a + connStats(c).invN, 0);
      parts.push(`
      <section class="qh-sec">
        <div class="qh-sechead"><h2>⇄ Strutture: Afferenze &amp; Efferenze</h2></div>
        <div class="qh-box">
          <div class="qh-box-top">
            <div><h3>Smistamento IN/OUT, Richiamo &amp; Coppie inverse</h3><p class="hint">${conns.length ? `${conns.length} ${conns.length === 1 ? 'struttura' : 'strutture'} · ${cDue ? `${cDue} da ripassare oggi` : 'tutto in pari oggi'}${cInv ? ` · ⇄ ${cInv} inversioni da fissare` : ''}` : 'Allena la direzionalità (IN → Struttura → OUT) con distrattori e risultati collegati ai ripassi delle tue sezioni.'}</p></div>
          </div>
          <div class="inline">
            ${conns.length ? `<a class="btn sm primary" href="#/conn/sort">${cDue ? `⇄ Smista (${cDue})` : '⇄ Smista IN/OUT'}</a><a class="btn sm" href="#/conn/recall">Richiamo</a><a class="btn sm ghost" href="#/conn/pairs">Coppie inverse</a>` : ''}
            <a class="btn sm ${conns.length ? 'ghost' : 'primary'}" href="#/conn">${conns.length ? 'Tutte le strutture' : 'Apri / Crea schede'}</a>
          </div>
        </div>
      </section>`);
    }

    // Vie nervose: schede da completare (08-vie.js)
    if (typeof viasAll === 'function') {
      const vie = viasAll().filter(v => !curNb || v.notebookId === curNb.id);
      const vDue = vie.filter(viaDue).length;
      parts.push(`
      <section class="qh-sec">
        <div class="qh-sechead"><h2>Vie nervose</h2></div>
        <div class="qh-box">
          <div class="qh-box-top">
            <div><h3>Completa la scheda</h3><p class="hint">${vie.length ? `${vie.length} schede · ${vDue ? `${vDue} da fare oggi` : 'niente in scadenza oggi'}` : 'Tipo, sensibilità, sinapsi, tappe dei neuroni e percorso a frecce, da completare a memoria.'}</p></div>
          </div>
          <div class="inline">
            ${vie.length ? `<a class="btn sm primary" href="#/vie/train">${vDue ? `Inizia (${vDue})` : 'Allenati lo stesso'}</a>` : ''}
            <a class="btn sm ${vie.length ? 'ghost' : 'primary'}" href="#/vie">${vie.length ? 'Tutte le schede' : 'Importa le schede'}</a>
          </div>
        </div>
      </section>`);
    }

    // Cloze
    const czShow = compact ? d.clozeSecs.slice(0, 8) : d.clozeSecs.slice(0, 80);
    parts.push(`
      <section class="qh-sec">
        <div class="qh-sechead">
          <h2>Cloze <span class="muted-inline">(${d.clozeSecs.length})</span></h2>
          ${compact && d.clozeSecs.length > czShow.length ? '<button type="button" class="link-btn" data-qtab="recall">Vedi tutte →</button>' : ''}
        </div>
        ${czShow.length ? `<ul class="list">${czShow.map(x => renderSecRow(x.sec, `#/sec/${x.sec.id}/cloze`, `${x.weak ? `<span class="pill due" title="Parti deboli al semaforo">● ${x.weak}</span>` : statusPill(x.sec)}`, `${x.n} cloze`)).join('')}</ul>`
          : '<p class="hint">Nessuna sezione con termini cloze in questa selezione.</p>'}
      </section>`);

    // Pagina bianca & Orale (nella scheda dedicata)
    if (!compact && d.recallSecs.length) {
      parts.push(`
        <section class="qh-sec">
          <div class="qh-sechead"><h2>Pagina bianca & Ripetizione orale <span class="muted-inline">(${d.recallSecs.length})</span></h2></div>
          <ul class="list qh-dual-list">${d.recallSecs.slice(0, 60).map(s => `
            <li class="qh-dual-row">
              <div class="qh-dual-main">
                <a class="qh-dual-t" href="#/sec/${s.id}/read">${esc(s.title)}</a>
                <span class="row-sub">${esc(secSub(s))}</span>
              </div>
              <div class="inline">
                <a class="btn sm ghost" href="#/sec/${s.id}/blank">Pagina bianca</a>
                <a class="btn sm ghost" href="#/sec/${s.id}/oral">Orale</a>
                <a class="btn sm ghost" href="#/viva/sec/${s.id}">AI</a>
              </div>
            </li>`).join('')}</ul>
        </section>`);
    }

    return parts.join('');
  };

  const renderClinic = (d, compact = false) => {
    const parts = [];
    parts.push(`
      <section class="qh-sec">
        <div class="qh-sechead"><h2>Clinica, Laboratorio & Farmaci</h2></div>
        <div class="qh-quick-grid">
          <a class="qh-tool-card" href="#/clinic/quiz">
            <span class="qh-tool-ic" aria-hidden="true">🧠</span>
            <span class="qh-tool-body"><b>Quiz diagnosi differenziale</b><small>${d.cnQuizReady >= 4 ? `${d.cnQuizReady} quadri clinici pronti` : `${d.cnQuizReady} note con ≥2 sintomi (servono almeno 4)`}</small></span>
          </a>
          <a class="qh-tool-card" href="#/lab/quiz">
            <span class="qh-tool-ic" aria-hidden="true">🧪</span>
            <span class="qh-tool-body"><b>Allenamento Medicina di laboratorio</b><small>${d.labCount ? `${d.labCount} esami in archivio: range, cause e referti` : 'Aggiungi esami in Laboratorio per allenarti'}</small></span>
          </a>
          <a class="qh-tool-card" href="#/pharma/compare">
            <span class="qh-tool-ic" aria-hidden="true">💊</span>
            <span class="qh-tool-body"><b>Confronto farmaci (modalità quiz)</b><small>${d.pharmaCount >= 2 ? `${d.pharmaCount} farmaci: attiva “Quiz” nella tabella di confronto` : 'Servono almeno 2 schede di farmaci'}</small></span>
          </a>
          <a class="qh-tool-card" href="#/cases">
            <span class="qh-tool-ic" aria-hidden="true">📋</span>
            <span class="qh-tool-body"><b>Casi clinici (Risolvi)</b><small>${d.casesList.length ? `${d.casesList.length} ${d.casesList.length === 1 ? 'caso pronto' : 'casi pronti'} da risolvere passo-passo` : 'Nessun caso clinico in questa selezione'}</small></span>
          </a>
        </div>
      </section>`);

    if (d.casesList.length) {
      const show = compact ? d.casesList.slice(0, 5) : d.casesList.slice(0, 50);
      parts.push(`
        <section class="qh-sec">
          <div class="qh-sechead"><h2>Casi clinici pronti da risolvere <span class="muted-inline">(${d.casesList.length})</span></h2></div>
          <ul class="list">${show.map(s => renderSecRow(s, `#/sec/${s.id}/case`, '<span class="pill">Risolvi ›</span>', s.case?.spec || '')).join('')}</ul>
        </section>`);
    }
    return parts.join('');
  };

  const draw = () => {
    const d = collect(quizHubState.nb, quizHubState.q);
    curData = d;
    const visCount = d.labelItems.length + d.htmlItems.length + d.ioCards.length + d.pdfOccs.length + d.mapSecs.length;
    const quizCount = d.qSecs.length + d.allEq.length;
    const recCount = d.clozeSecs.length + d.allCards.length + (typeof viasAll === 'function' ? viasAll().filter(v => !quizHubState.nb || v.notebookId === quizHubState.nb).length : 0) + (typeof connsAll === 'function' ? connsAll().filter(c => !quizHubState.nb || c.notebookId === quizHubState.nb).length : 0);
    const clinCount = d.casesList.length + d.cnQuizReady + d.labCount;

    const nbLabel = quizHubState.nb ? nbById(quizHubState.nb)?.name : 'tutte le materie';
    $('#qhLede').textContent = `${nbLabel}: ${d.labelItems.length} schemi con etichette · ${d.htmlItems.length} schemi HTML · ${d.ioCards.length} flashcard occlusioni · ${d.pdfOccs.length} PDF con occlusioni · ${d.clozeSecs.length} cloze · ${d.qSecs.length} sezioni con domande.`;

    const tabs = [
      ['all', 'Tutto'],
      ['visual', `Visivo & Occludi (${visCount})`],
      ['quiz', `Quiz & Esame (${quizCount})`],
      ['recall', `Richiamo & Orale (${recCount})`],
      ['clinic', `Clinica & Lab (${clinCount})`]
    ];
    $('#qhTabs').innerHTML = tabs.map(([k, l]) => `<button type="button" role="tab" class="tab ${quizHubState.tab === k ? 'on' : ''}" data-qtab="${k}" aria-selected="${quizHubState.tab === k}">${l}</button>`).join('');

    const body = $('#qhBody');
    let html = '';
    if (quizHubState.tab === 'all') {
      if (d.weakSecs.length) {
        html += `
          <section class="qh-weak">
            <div class="qh-sechead"><h2>⚠ Punti deboli da riprendere <span class="muted-inline">(${d.weakSecs.length})</span></h2></div>
            <div class="tag-cloud">${d.weakSecs.slice(0, 12).map(w => `<a class="tag on" href="#/sec/${w.sec.id}/${clozeOf(w.sec) ? 'cloze' : 'read'}">${esc(w.sec.title)} · ${w.weak}</a>`).join('')}</div>
          </section>`;
      }
      html += renderVisual(d, true) + renderQuizzes(d, true) + renderRecall(d, true) + renderClinic(d, true);
    } else if (quizHubState.tab === 'visual') {
      html = renderVisual(d, false);
    } else if (quizHubState.tab === 'quiz') {
      html = renderQuizzes(d, false);
    } else if (quizHubState.tab === 'recall') {
      html = renderRecall(d, false);
    } else if (quizHubState.tab === 'clinic') {
      html = renderClinic(d, false);
    }
    body.innerHTML = html;
    hydrateImages(body);
  };

  draw();

  $('#qhNb').addEventListener('change', e => { quizHubState.nb = e.target.value; draw(); });
  $('#qhQ').addEventListener('input', e => { quizHubState.q = e.target.value; draw(); });
  // v5.12: l’ascoltatore sta su #view, che resta tra una pagina e l’altra: va tolto quando esci,
  // altrimenti a ogni visita se ne aggiunge uno (e un tocco apriva l’esercizio più volte)
  const view = $('#view');
  const onHubClick = e => {
    const t = e.target.closest('[data-qtab]');
    if (t) { quizHubState.tab = t.dataset.qtab; draw(); return; }
    const smart = e.target.closest('[data-qh="smart"]');
    if (smart && curData) {
      const pick = pickSmartExercise(curData);
      if (!pick) { toast('Nessun esercizio pronto in questa selezione'); return; }
      toast(pick.msg);
      pick.run();
      return;
    }
    const lbl = e.target.closest('[data-qh-label]');
    if (lbl) {
      const s = secById(lbl.dataset.qhLabel);
      if (s) startLabels(s, lbl.dataset.qhImg || null);
      return;
    }
    const hb = e.target.closest('[data-qh-html]');
    if (hb) {
      const [sid, hid] = hb.dataset.qhHtml.split(':');
      openHtmlTraining(sid, hid);
      return;
    }
    const ha = e.target.closest('[data-qh-html-add]');
    if (ha) {
      addTrainingHtmlFlow(quizHubState.nb).then(made => { if (made && made.length && location.hash.startsWith('#/quiz')) draw(); });
      return;
    }
    const mpr = e.target.closest('[data-qh-map-rebuild]');
    if (mpr) {
      window._mapStartRebuild = true;
      go(`#/sec/${mpr.dataset.qhMapRebuild}/map`);
      return;
    }
    const mp = e.target.closest('[data-qh-map]');
    if (mp) {
      window._mapStartQuiz = true;
      go(`#/sec/${mp.dataset.qhMap}/map`);
      return;
    }
    const eq = e.target.closest('[data-qh-eq]');
    if (eq) {
      if (quizHubState.nb) eqState.nb = quizHubState.nb;
      go('#/examq/quiz');
    }
  };
  view.addEventListener('click', onHubClick);
  addCleanup(() => view.removeEventListener('click', onHubClick));
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') init();


/* =====================================================================
   v4.91: 🎧 Suoni per studiare
   Rumori generati sul dispositivo (niente internet, niente pubblicità):
   continuano mentre giri per l’app. Passano da un elemento audio, così su
   Android di solito continuano anche a schermo spento, con i comandi nella
   tendina. In più: un link di YouTube in un piccolo lettore che resta aperto.
   ===================================================================== */
const AMB_SOUNDS = [
  { k: 'brown', n: 'Rumore marrone', d: 'Profondo e morbido, come un fiume lontano. Il più usato per concentrarsi.' },
  { k: 'pink', n: 'Rumore rosa', d: 'Più chiaro del marrone, come pioggia fitta e regolare.' },
  { k: 'white', n: 'Rumore bianco', d: 'Copre bene le voci intorno, ma è il più “frizzante”.' },
  { k: 'rain', n: 'Pioggia', d: 'Pioggia costante con qualche goccia vicina.' },
  { k: 'waves', n: 'Onde', d: 'Il mare che va e viene, lento.' },
  { k: 'fan', n: 'Ventilatore', d: 'Un soffio basso e uniforme, come un ventilatore o un aereo.' }
];
// v4.94: il rumore si genera in continuo (mai uguale, nessuna giunzione che “respira”)
const AMB_WORKLET = `
class NoiseGen extends AudioWorkletProcessor {
  static get parameterDescriptors() { return [{ name: 'width', defaultValue: 0.35, minValue: 0, maxValue: 1 }]; }
  constructor(o) {
    super();
    this.kind = (o.processorOptions || {}).kind || 'brown';
    this.st = [0, 1].map(() => ({ last: 0, b: [0, 0, 0, 0, 0, 0, 0] }));
    this.drop = 0; this.dropAmp = 0; this.dropLen = 1;
  }
  one(s) {
    const w = Math.random() * 2 - 1;
    if (this.kind === 'white') return w * 0.25;
    if (this.kind === 'pink' || this.kind === 'rain') {
      const b = s.b;
      b[0] = 0.99886 * b[0] + w * 0.0555179; b[1] = 0.99332 * b[1] + w * 0.0750759; b[2] = 0.969 * b[2] + w * 0.153852;
      b[3] = 0.8665 * b[3] + w * 0.3104856; b[4] = 0.55 * b[4] + w * 0.5329522; b[5] = -0.7616 * b[5] - w * 0.016898;
      const v = (b[0] + b[1] + b[2] + b[3] + b[4] + b[5] + b[6] + w * 0.5362) * 0.075; b[6] = w * 0.115926;
      return v;
    }
    s.last = (s.last + 0.02 * w) / 1.02;
    return s.last * 2.6;
  }
  process(inputs, outputs, params) {
    const out = outputs[0], L = out[0], R = out[1] || out[0];
    const wd = params.width[0], norm = 1 / Math.sqrt((1 - wd) * (1 - wd) + wd * wd);
    for (let i = 0; i < L.length; i++) {
      let a = this.one(this.st[0]), b = this.one(this.st[1]);
      if (this.kind === 'rain') {
        // gocce vicine a caso
        if (this.drop <= 0 && Math.random() < 9 / sampleRate) { this.drop = this.dropLen = 300 + Math.floor(Math.random() * 900); this.dropAmp = 0.1 + Math.random() * 0.25; }
        if (this.drop > 0) { const d = (Math.random() * 2 - 1) * this.dropAmp * Math.exp(-(this.dropLen - this.drop) / (this.dropLen / 5)); a += d; b += d * 0.6; this.drop--; }
      }
      L[i] = Math.tanh(a);
      if (R !== L) R[i] = Math.tanh(((1 - wd) * a + wd * b) * norm);
    }
    return true;
  }
}
registerProcessor('nb-noise', NoiseGen);`;
// tono predefinito di ogni suono (taglio degli acuti, in Hz): più basso = più cupo
const AMB_TONE = { brown: 700, pink: 3500, white: 9000, rain: 6000, waves: 900, fan: 520 };
const Ambient = {
  ctx: null, src: [], gain: null, el: null, kind: '', timerT: 0, endsAt: 0, lp: null, gen: null, wlReady: null,
  prefs() { try { return { vol: 0.5, min: 0, yt: [], tone: {}, width: 0.35, ...JSON.parse(localStorage.getItem('nb-amb') || '{}') }; } catch { return { vol: 0.5, min: 0, yt: [], tone: {}, width: 0.35 }; } },
  toneOf(kind) { const t = (this.prefs().tone || {})[kind]; return t || AMB_TONE[kind] || 2000; },
  setTone(hz) {
    if (!this.kind || this.kind.startsWith('file:')) return;
    const tone = { ...(this.prefs().tone || {}), [this.kind]: hz };
    this.setPrefs({ tone });
    if (this.lp && this.ctx) this.lp.frequency.setTargetAtTime(hz, this.ctx.currentTime, 0.08);
  },
  setWidth(w) {
    this.setPrefs({ width: w });
    if (this.gen && this.gen.parameters) { try { this.gen.parameters.get('width').setTargetAtTime(w, this.ctx.currentTime, 0.05); } catch { /* niente */ } }
  },
  async worklet() {
    if (!this.ctx.audioWorklet) return false;
    if (!this.wlReady) {
      const url = URL.createObjectURL(new Blob([AMB_WORKLET], { type: 'application/javascript' }));
      this.wlReady = this.ctx.audioWorklet.addModule(url).then(() => true, () => false);
    }
    return this.wlReady;
  },
  setPrefs(ch) { const p = { ...this.prefs(), ...ch }; try { localStorage.setItem('nb-amb', JSON.stringify(p)); } catch { /* niente */ } return p; },
  buffer(kind) {
    const ctx = this.ctx, sr = ctx.sampleRate, sec = 40, n = sr * sec, fade = sr * 2;
    const b = ctx.createBuffer(2, n, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      let last = 0, b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < n; i++) {
        const w = Math.random() * 2 - 1;
        let v;
        if (kind === 'white') v = w * 0.35;
        else if (kind === 'pink' || kind === 'rain') {
          b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
          b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
          v = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.09; b6 = w * 0.115926;
        } else { last = (last + 0.02 * w) / 1.02; v = last * 3.2; }
        d[i] = v;
      }
      if (kind === 'rain') {
        // gocce vicine: brevi colpetti sparsi
        for (let k = 0; k < sec * 9; k++) {
          const at = Math.floor(Math.random() * (n - 2000)), amp = 0.15 + Math.random() * 0.35, len = 300 + Math.floor(Math.random() * 900);
          for (let j = 0; j < len; j++) d[at + j] += (Math.random() * 2 - 1) * amp * Math.exp(-j / (len / 5));
        }
      }
      // giunzione del giro senza scatto: la fine sfuma nell’inizio
      for (let i = 0; i < fade; i++) { const t = (i / fade) * Math.PI / 2; d[n - fade + i] = d[n - fade + i] * Math.cos(t) + d[i] * Math.sin(t); }
    }
    return b;
  },
  async play(kind) {
    this.stop(true);
    if (this.ytOpen()) this.ytClose();
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { toast('Questo browser non può generare suoni', 'err'); return; }
    if (!this.ctx) this.ctx = new AC();
    if (this.ctx.state === 'suspended') await this.ctx.resume();
    const ctx = this.ctx;
    this.gain = ctx.createGain();
    this.gain.gain.value = 0;
    // passa da un elemento <audio>: su Android continua anche in sottofondo
    let out = ctx.destination;
    try {
      if (ctx.createMediaStreamDestination) {
        const dest = ctx.createMediaStreamDestination();
        if (!this.el) { this.el = document.createElement('audio'); this.el.setAttribute('playsinline', ''); document.body.appendChild(this.el); this.el.hidden = true; }
        this.el.srcObject = dest.stream;
        await this.el.play();
        out = dest;
      }
    } catch { out = ctx.destination; }
    this.gain.connect(out);
    const base = kind === 'rain' ? 'rain' : kind === 'waves' || kind === 'fan' ? 'brown' : kind;
    let s;
    if (await this.worklet()) {
      s = new AudioWorkletNode(ctx, 'nb-noise', { numberOfInputs: 0, outputChannelCount: [2], processorOptions: { kind: base } });
      try { s.parameters.get('width').value = this.prefs().width; } catch { /* niente */ }
      this.gen = s;
    } else {
      s = ctx.createBufferSource();
      s.buffer = this.buffer(base);
      s.loop = true;
      s.start();
      this.gen = null;
    }
    let node = s;
    if (kind === 'rain') { const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 350; node.connect(hp); node = hp; }
    if (kind === 'waves') {
      // il volume sale e scende lentamente, come le onde
      const g2 = ctx.createGain(); g2.gain.value = 0.55;
      const lfo = ctx.createOscillator(); lfo.frequency.value = 0.085;
      const depth = ctx.createGain(); depth.gain.value = 0.45;
      lfo.connect(depth); depth.connect(g2.gain); lfo.start();
      node.connect(g2); node = g2;
      this.src.push(lfo);
    }
    // il tono: taglia gli acuti, regolabile (più cupo ↔ più chiaro)
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.5; lp.frequency.value = this.toneOf(kind);
    node.connect(lp); node = lp;
    this.lp = lp;
    node.connect(this.gain);
    this.src.push(s);
    this.kind = kind;
    const vol = this.prefs().vol;
    this.gain.gain.setTargetAtTime(vol * 0.9, ctx.currentTime, 0.6);
    this.media(AMB_SOUNDS.find(x => x.k === kind)?.n || 'Suono');
    this.armTimer();
    this.pill();
  },
  setVol(v) { this.setPrefs({ vol: v }); if (this.gain && this.ctx) this.gain.gain.setTargetAtTime(v * 0.9, this.ctx.currentTime, 0.1); if (this.fileEl) this.fileEl.volume = Math.min(1, v); },
  stop(quick = false) {
    clearTimeout(this.timerT); this.endsAt = 0;
    const src = this.src; this.src = [];
    const g = this.gain; this.gain = null;
    const done = () => { src.forEach(x => { try { if (x.stop) x.stop(); x.disconnect(); } catch { /* niente */ } }); try { g && g.disconnect(); } catch { /* niente */ } };
    this.gen = null; this.lp = null;
    if (g && this.ctx && !quick) { g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.4); setTimeout(done, 1500); } else done();
    this.kind = '';
    if (this.el && !quick) { try { this.el.pause(); } catch { /* niente */ } }
    if (this.fileEl) { try { this.fileEl.pause(); } catch { /* niente */ } }
    if ('mediaSession' in navigator && !quick) navigator.mediaSession.playbackState = 'none';
    this.pill();
  },
  armTimer() {
    clearTimeout(this.timerT);
    const m = this.prefs().min;
    if (!m) { this.endsAt = 0; return; }
    this.endsAt = Date.now() + m * 60000;
    this.timerT = setTimeout(() => { this.stop(); toast(`🎧 Suono spento dopo ${m} minuti`); }, m * 60000);
  },
  media(title) {
    if (!('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({ title, artist: 'Notebook · suoni per studiare', artwork: [{ src: 'icon-192.png', sizes: '192x192', type: 'image/png' }] });
      navigator.mediaSession.playbackState = 'playing';
      navigator.mediaSession.setActionHandler('pause', () => this.stop());
      navigator.mediaSession.setActionHandler('stop', () => this.stop());
      navigator.mediaSession.setActionHandler('play', () => { if (this.lastKind && !this.lastKind.startsWith('file:')) this.play(this.lastKind); else if (this.fileEl) this.fileEl.play().then(() => { this.kind = this.lastKind; this.pill(); }).catch(() => {}); });
    } catch { /* niente */ }
    this.lastKind = this.kind || this.lastKind;
  },
  // pastiglia in basso: cosa suona, pausa, apri i suoni
  pill() {
    let p = document.getElementById('ambPill');
    const on = !!this.kind || this.ytOpen();
    if (!on) { p?.remove(); return; }
    if (!p) { p = document.createElement('div'); p.id = 'ambPill'; p.className = 'amb-pill'; document.body.appendChild(p); }
    const name = this.kind ? (this.kind.startsWith('file:') ? this.fileName : (AMB_SOUNDS.find(x => x.k === this.kind)?.n || '')) : 'YouTube';
    p.innerHTML = `<a href="#/suoni" class="amb-pill-t" title="Suoni per studiare">🎧 ${esc(name)}</a><button type="button" class="amb-pill-x" aria-label="Spegni il suono">■</button>`;
    p.querySelector('.amb-pill-x').onclick = () => { if (this.kind) this.stop(); if (this.ytOpen()) this.ytClose(); };
  },
  // ---- v4.93: i tuoi file audio (mp3, m4a…): un elemento audio vero, che su Android va anche a schermo spento ----
  fileEl: null, fileUrl: '', fileName: '',
  async playFile(rec) {
    this.stop(true);
    if (this.ytOpen()) this.ytClose();
    if (!this.fileEl) { this.fileEl = document.createElement('audio'); this.fileEl.loop = true; this.fileEl.setAttribute('playsinline', ''); this.fileEl.hidden = true; document.body.appendChild(this.fileEl); }
    if (this.fileUrl) URL.revokeObjectURL(this.fileUrl);
    this.fileUrl = URL.createObjectURL(rec.blob);
    this.fileEl.src = this.fileUrl;
    this.fileEl.volume = Math.min(1, this.prefs().vol);
    try { await this.fileEl.play(); } catch (e) { toast('Non riesco a riprodurre questo file', 'err'); return; }
    this.kind = `file:${rec.id}`;
    this.fileName = rec.name;
    this.media(rec.name);
    this.armTimer();
    this.pill();
  },
  // ---- YouTube: un lettore piccolo che resta aperto mentre studi ----
  ytId(u) {
    const m = String(u || '').trim().match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/))([\w-]{11})/) || String(u || '').trim().match(/^([\w-]{11})$/);
    return m ? m[1] : '';
  },
  ytOpen() { return !!document.getElementById('ambYt'); },
  ytPlay(id, title = '') {
    if (this.kind) this.stop(true);
    let box = document.getElementById('ambYt');
    if (!box) { box = document.createElement('div'); box.id = 'ambYt'; box.className = 'amb-yt'; document.body.appendChild(box); }
    box.innerHTML = `<div class="amb-yt-bar"><span>${esc(title || 'YouTube')}</span><button type="button" data-yt="min" aria-label="Rimpicciolisci">▁</button><button type="button" data-yt="x" aria-label="Chiudi">✕</button></div>
      <iframe src="https://www.youtube.com/embed/${id}?autoplay=1&loop=1&playlist=${id}&playsinline=1&rel=0" title="${esc(title || 'YouTube')}" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe>`;
    box.onclick = e => { const b = e.target.closest('[data-yt]'); if (!b) return; if (b.dataset.yt === 'x') this.ytClose(); else box.classList.toggle('min'); };
    this.pill();
  },
  ytClose() { document.getElementById('ambYt')?.remove(); this.pill(); }
};

async function viewSounds() {
  const p = Ambient.prefs();
  const yt = p.yt || [];
  const files = DB.db && DB.db.objectStoreNames.contains('sounds') ? (await DB.all('sounds')).sort((a, b) => (b.at || 0) - (a.at || 0)) : [];
  if (!location.hash.startsWith('#/suoni')) return;
  setView(`
    <header class="page-head"><div>
      <h1>🎧 Suoni per studiare</h1>
      <p class="lede">Rumori di sottofondo generati qui in continuo (mai uguali, nessun giro che si ripete), senza internet e senza pubblicità. Con <b>Tono</b> lo rendi più cupo o più chiaro finché ti piace (l’app lo ricorda per ogni suono): continuano mentre giri per l’app (e di solito anche a schermo spento, con i comandi nella tendina di Android). Così il telefono resta lontano.</p>
    </div></header>
    <div class="amb-grid">${AMB_SOUNDS.map(x => `<button type="button" class="amb-card ${Ambient.kind === x.k ? 'on' : ''}" data-amb="${x.k}" aria-pressed="${Ambient.kind === x.k}">
      <span class="amb-n">${Ambient.kind === x.k ? '⏸ ' : '▶ '}${esc(x.n)}</span><span class="amb-d">${esc(x.d)}</span></button>`).join('')}</div>
    <div class="amb-ctl">
      <label class="field"><span>Volume</span><input type="range" id="ambVol" min="0.05" max="1" step="0.05" value="${p.vol}"></label>
      ${Ambient.kind && !Ambient.kind.startsWith('file:') ? `<label class="field"><span>Tono: più cupo ↔ più chiaro <small class="muted-inline" id="ambToneV">${Math.round(Ambient.toneOf(Ambient.kind))} Hz</small></span><input type="range" id="ambTone" min="0" max="100" step="1" value="${Math.round(100 * Math.log(Ambient.toneOf(Ambient.kind) / 120) / Math.log(12000 / 120))}"></label>
      <label class="field"><span>In cuffia: centrale ↔ avvolgente</span><input type="range" id="ambWidth" min="0" max="1" step="0.05" value="${p.width}"></label>` : ''}
      <label class="field"><span>Spegni dopo</span>
        <select class="input" id="ambMin">${[[0, 'Mai'], [25, '25 minuti'], [50, '50 minuti'], [90, '1 ora e mezza'], [120, '2 ore']].map(([v, l]) => `<option value="${v}" ${p.min === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      ${Ambient.kind ? '<button type="button" class="btn" data-amb-stop>■ Spegni</button>' : ''}
    </div>
    <h2 class="amb-h2">I tuoi file audio</h2>
    <p class="hint">Carica un tuo file audio (mp3, m4a, ogg, wav): resta su questo dispositivo, suona in ciclo, continua anche a schermo spento e usa volume e timer qui sopra.</p>
    <div class="amb-yt-add"><label class="btn"><input type="file" id="ambFile" accept="audio/*" multiple hidden>＋ Carica file audio</label></div>
    ${files.length ? `<ul class="list amb-yt-list">${files.map(f => `<li><button type="button" class="row ${Ambient.kind === `file:${f.id}` ? 'on' : ''}" data-fl-play="${f.id}"><span class="row-main"><span class="row-title">${Ambient.kind === `file:${f.id}` ? '⏸' : '▶'} ${esc(f.name)}</span><span class="row-sub">${(f.blob.size / 1048576).toFixed(1)} MB</span></span></button><button type="button" class="btn sm ghost" data-fl-del="${f.id}" aria-label="Elimina ${esc(f.name)}">✕</button></li>`).join('')}</ul>` : ''}
    <h2 class="amb-h2">Da YouTube</h2>
    <p class="hint">Incolla il link di un video: si apre in un piccolo lettore che resta in un angolo mentre studi; puoi rimpicciolirlo. Usa l’account YouTube con cui hai fatto l’accesso in Chrome: con Premium niente pubblicità. YouTube però non permette di continuare a schermo spento o fuori dall’app nei lettori dentro altri siti (anche con Premium): per quello usa i suoni qui sopra o un tuo file.</p>
    <p class="hint"><a href="https://accounts.google.com/ServiceLogin?service=youtube&continue=https%3A%2F%2Fwww.youtube.com%2F" target="_blank" rel="noopener">Accedi a YouTube in Chrome ↗</a> (solo la prima volta; poi torna qui).</p>
    <div class="amb-yt-add"><input class="input" id="ambYtU" placeholder="https://www.youtube.com/watch?v=…" inputmode="url" autocomplete="off"><input class="input" id="ambYtN" placeholder="Nome (facoltativo)"><button type="button" class="btn primary" data-yt-add>▶ Riproduci e salva</button></div>
    ${yt.length ? `<ul class="list amb-yt-list">${yt.map((v, i) => `<li><button type="button" class="row" data-yt-play="${i}"><span class="row-main"><span class="row-title">▶ ${esc(v.n || 'Video')}</span><span class="row-sub">youtube.com/watch?v=${esc(v.id)}</span></span></button><button type="button" class="btn sm ghost" data-yt-del="${i}" aria-label="Togli ${esc(v.n || 'video')}">✕</button></li>`).join('')}</ul>` : ''}
  `);
  const v = $('#view');
  v.onclick = async e => {
    const a = e.target.closest('[data-amb]');
    if (a) { if (Ambient.kind === a.dataset.amb) Ambient.stop(); else await Ambient.play(a.dataset.amb); viewSounds(); return; }
    if (e.target.closest('[data-amb-stop]')) { Ambient.stop(); viewSounds(); return; }
    if (e.target.closest('[data-yt-add]')) {
      const id = Ambient.ytId($('#ambYtU').value);
      if (!id) { toast('Non riconosco il link di YouTube', 'err'); return; }
      const n = $('#ambYtN').value.trim() || 'Video';
      const list = (Ambient.prefs().yt || []).filter(x => x.id !== id);
      Ambient.setPrefs({ yt: [{ id, n }, ...list].slice(0, 12) });
      Ambient.ytPlay(id, n);
      viewSounds();
      return;
    }
    const pl = e.target.closest('[data-yt-play]');
    if (pl) { const x = (Ambient.prefs().yt || [])[+pl.dataset.ytPlay]; if (x) Ambient.ytPlay(x.id, x.n); viewSounds(); return; }
    const fp = e.target.closest('[data-fl-play]');
    if (fp) {
      if (Ambient.kind === `file:${fp.dataset.flPlay}`) { Ambient.stop(); viewSounds(); return; }
      const rec = await DB.run('sounds', 'readonly', tx => tx.objectStore('sounds').get(fp.dataset.flPlay));
      if (rec) await Ambient.playFile(rec);
      viewSounds();
      return;
    }
    const fd = e.target.closest('[data-fl-del]');
    if (fd) {
      if (Ambient.kind === `file:${fd.dataset.flDel}`) Ambient.stop();
      await DB.run('sounds', 'readwrite', tx => tx.objectStore('sounds').delete(fd.dataset.flDel));
      viewSounds();
      return;
    }
    const dl = e.target.closest('[data-yt-del]');
    if (dl) { const list = (Ambient.prefs().yt || []).slice(); list.splice(+dl.dataset.ytDel, 1); Ambient.setPrefs({ yt: list }); viewSounds(); }
  };
  $('#ambVol').addEventListener('input', e => Ambient.setVol(+e.target.value));
  $('#ambTone')?.addEventListener('input', e => { const hz = Math.round(120 * Math.pow(12000 / 120, +e.target.value / 100)); Ambient.setTone(hz); const v2 = $('#ambToneV'); if (v2) v2.textContent = `${hz} Hz`; });
  $('#ambWidth')?.addEventListener('input', e => Ambient.setWidth(+e.target.value));
  $('#ambFile')?.addEventListener('change', async e => {
    const fs = [...e.target.files];
    let n = 0;
    for (const f of fs) {
      if (!/^audio\//.test(f.type) && !/\.(mp3|m4a|aac|ogg|oga|opus|wav|flac|webm)$/i.test(f.name)) continue;
      await DB.run('sounds', 'readwrite', tx => tx.objectStore('sounds').put({ id: uid(), name: f.name.replace(/\.[^.]+$/, ''), blob: f, at: Date.now() }));
      n++;
    }
    if (n) toast(n === 1 ? 'File audio aggiunto' : `${n} file audio aggiunti`); else toast('Nessun file audio riconosciuto', 'err');
    viewSounds();
  });
  $('#ambMin').addEventListener('change', e => { Ambient.setPrefs({ min: +e.target.value }); if (Ambient.kind) Ambient.armTimer(); });
}

/* =====================================================================
   v4.91: ☕ Pausa — Sudoku (il tempo qui non conta come studio)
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
function viewPause() {
  let g = Sudoku.load();
  let sel = -1, noteMode = false, tick = 0;
  const LV = { easy: 'Facile', mid: 'Medio', hard: 'Difficile' };
  const startedAt = Date.now();
  let base = g ? g.spent || 0 : 0, since = Date.now();
  const elapsed = () => (g && g.done ? g.spent : base + (Date.now() - since));
  const fmt = ms => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  const persist = () => { if (g) { const x = { ...g, spent: elapsed() }; Sudoku.save(x); } };
  const draw = () => {
    if (!g) {
      $('#view').innerHTML = `<header class="page-head"><div><h1>☕ Pausa</h1><p class="lede">Cinque minuti per staccare: un Sudoku e poi si torna a studiare. Il tempo passato qui <b>non conta</b> come studio nelle statistiche.</p></div></header>
        <div class="sd-new">${Object.entries(LV).map(([k, l]) => `<button type="button" class="btn ${k === 'mid' ? 'primary' : ''}" data-sd-new="${k}">${l}</button>`).join('')}</div>`;
      return;
    }
    const conflicts = new Set();
    g.cur.forEach((v, i) => { if (v && v !== g.sol[i]) conflicts.add(i); });
    const sv = sel >= 0 ? g.cur[sel] : 0;
    const peers = i => { if (sel < 0) return false; const r = Math.floor(i / 9), c = i % 9, sr = Math.floor(sel / 9), scc = sel % 9; return r === sr || c === scc || (Math.floor(r / 3) === Math.floor(sr / 3) && Math.floor(c / 3) === Math.floor(scc / 3)); };
    const counts = Array(10).fill(0); g.cur.forEach((v, i) => { if (v && v === g.sol[i]) counts[v]++; });
    $('#view').innerHTML = `
      <header class="page-head sd-head"><div><h1>☕ Pausa</h1><p class="lede">Sudoku ${LV[g.level]} · <span id="sdT">${fmt(elapsed())}</span> · ${g.errors} ${g.errors === 1 ? 'errore' : 'errori'}. Il tempo qui non conta come studio.</p></div></header>
      ${g.done ? `<div class="sd-win">🎉 Risolto in ${fmt(g.spent)}! <button type="button" class="btn primary" data-sd-back>Torna a studiare</button> <button type="button" class="btn" data-sd-new="${g.level}">Un altro</button></div>` : ''}
      <div class="sd-grid" role="grid" aria-label="Sudoku">${g.cur.map((v, i) => {
        const fixed = !!g.puz[i];
        const cls = ['sd-c', fixed ? 'fx' : '', i === sel ? 'sel' : '', peers(i) && i !== sel ? 'peer' : '', v && sv && v === sv ? 'same' : '', conflicts.has(i) ? 'bad' : '', i % 3 === 2 && i % 9 !== 8 ? 'br' : '', Math.floor(i / 9) % 3 === 2 && i < 72 ? 'bb' : ''].filter(Boolean).join(' ');
        const notes = !v && g.notes[i] ? `<span class="sd-notes">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<i>${g.notes[i] & (1 << n) ? n : ''}</i>`).join('')}</span>` : '';
        return `<button type="button" class="${cls}" data-sd="${i}" aria-label="Riga ${Math.floor(i / 9) + 1}, colonna ${i % 9 + 1}${v ? `: ${v}` : ''}">${v || ''}${notes}</button>`;
      }).join('')}</div>
      <div class="sd-pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button type="button" class="sd-k ${counts[n] >= 9 ? 'full' : ''}" data-sdk="${n}">${n}</button>`).join('')}
        <button type="button" class="sd-k sd-k2 ${noteMode ? 'on' : ''}" data-sdk="notes" aria-pressed="${noteMode}">✎ Note</button>
        <button type="button" class="sd-k sd-k2" data-sdk="0">⌫</button>
      </div>
      <div class="sd-foot"><button type="button" class="btn ghost" data-sd-menu>Nuova partita</button><button type="button" class="btn ghost" data-sd-back>Torna a studiare</button></div>`;
  };
  const put = n => {
    if (!g || g.done || sel < 0 || g.puz[sel]) return;
    if (noteMode && n) { if (!g.cur[sel]) g.notes[sel] ^= (1 << n); }
    else {
      g.cur[sel] = n;
      g.notes[sel] = 0;
      if (n && n !== g.sol[sel]) g.errors++;
      if (n && n === g.sol[sel]) {
        // toglie quel numero dalle note della riga, colonna e quadrato
        const r = Math.floor(sel / 9), c = sel % 9;
        for (let i = 0; i < 81; i++) { const rr = Math.floor(i / 9), cc = i % 9; if (rr === r || cc === c || (Math.floor(rr / 3) === Math.floor(r / 3) && Math.floor(cc / 3) === Math.floor(c / 3))) g.notes[i] &= ~(1 << n); }
      }
      if (g.cur.every((v, i) => v === g.sol[i])) { g.spent = elapsed(); g.done = true; Sudoku.save(g); draw(); return; }
    }
    persist();
    draw();
  };
  setView('<div></div>');
  draw();
  const v = $('#view');
  v.onclick = e => {
    const c = e.target.closest('[data-sd]');
    if (c) { sel = +c.dataset.sd; draw(); return; }
    const k = e.target.closest('[data-sdk]');
    if (k) { if (k.dataset.sdk === 'notes') { noteMode = !noteMode; draw(); } else put(+k.dataset.sdk); return; }
    const nw = e.target.closest('[data-sd-new]');
    if (nw) { g = Sudoku.make(nw.dataset.sdNew); base = 0; since = Date.now(); Sudoku.save(g); sel = -1; draw(); return; }
    if (e.target.closest('[data-sd-menu]')) { g = null; Sudoku.save(null); draw(); return; }
    if (e.target.closest('[data-sd-back]')) { persist(); history.length > 1 ? history.back() : go('#/notebooks'); }
  };
  const onKey = e => {
    if (!location.hash.startsWith('#/pausa')) { document.removeEventListener('keydown', onKey); return; }
    if (/^[1-9]$/.test(e.key)) put(+e.key);
    else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') put(0);
    else if (e.key === 'n') { noteMode = !noteMode; draw(); }
    else if (sel >= 0 && /^Arrow/.test(e.key)) { const d = { ArrowUp: -9, ArrowDown: 9, ArrowLeft: -1, ArrowRight: 1 }[e.key]; sel = Math.max(0, Math.min(80, sel + d)); draw(); e.preventDefault(); }
  };
  document.addEventListener('keydown', onKey);
  // l’orologio della pausa; uscendo si salva la partita
  tick = setInterval(() => {
    if (!location.hash.startsWith('#/pausa')) { clearInterval(tick); persist(); return; }
    const t = $('#sdT'); if (t && g && !g.done) t.textContent = fmt(elapsed());
    const m = Math.floor((Date.now() - startedAt) / 60000);
    if (m === 10 && !viewPause.warned) { viewPause.warned = true; toast('☕ Sono passati 10 minuti di pausa: la partita resta salvata per la prossima'); }
  }, 1000);
  viewPause.warned = false;
}
