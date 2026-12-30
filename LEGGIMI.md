# StudyHub Notebook: mappa del codice

L’app è una pagina web (GitHub Pages) senza passaggi di compilazione: quello che c’è nel repository è quello che il browser esegue.

## File

| File | Cosa contiene |
|---|---|
| `index.html` | La pagina, la barra laterale e la navigazione; carica i moduli **in quest’ordine** |
| `01-base.js` | Utilità, database (IndexedDB), impostazioni, stato, testo e Markdown, cloze, AI (Gemini e Claude), interfaccia comune (finestre, messaggi), router, immagini, tag, collegamenti `[[…]]`, ricerca, sincronizzazione con Drive, backup |
| `02-notebook.js` | Notebook e sezioni: elenchi e cartelle (una dentro l’altra, senza limite di livelli), mappe HTML, modalità di studio (Cloze, Leggi, Orale, Pagina bianca, Domande, Mappe, Video, Audio, Modifica sull’anteprima), importazione, segni a semaforo, scrittura a mano, etichette, sposta paragrafo, stampa |
| `03-flashcard.js` | Flashcard e ripasso: algoritmo di Anki (intervalli modificabili), viste delle flashcard, selezione multipla, calendario, simulazione e modalità esame |
| `04-pdf.js` | Lettore PDF (evidenziatori con legenda dei colori, penna, segnalibri, figure, fogli per appunti, ascolto, PDF annotato) e libreria dei PDF |
| `05-clinica.js` | Glossario e note cliniche, articoli (cartelle, abstract, testo, scheda Articoli delle sezioni), Raccolta (post dei social e screenshot, collegati con i tag), diagnosi differenziale, sezioni speciali (microbiologia, atlanti, farmacologia con il confronto, diario di tirocinio), score clinici, domande d’esame (con la preparazione all’esame: piano giorno per giorno e pacchetto d’esame da importare), semeiotica, laboratorio, casi clinici |
| `06-app.js` | Impostazioni, collegamento con StudyHub, link, guida, aiuto e tutorial, pagina Altro, Affianca, blocco note, Riprendi, protezione dei dati, novità; alla fine `init()` avvia l’app |
| `07-schemi.js` | Schemi da riordinare: estratti dalle sezioni, salvati nella sezione e usati in Allenamento |
| `08-vie.js` | Vie nervose: una scheda per via (record `{ kind: 'via' }` in `links`, sincronizzato), esercizio “Completa la scheda” con ripassi a intervalli, importazione del pacchetto `.json` (`nb-vie-pack`) |
| `10-connessioni.js` | Afferenze & Efferenze delle strutture neuroanatomiche (`{ kind: 'conn' }` in `links`, sincronizzato): vista 3 colonne IN/OUT, smistamento con distrattori, richiamo a memoria, coppie inverse, estrazione AI, flashcard direzionali e risultati collegati ai ripassi delle sezioni |
| `style.css` | Tutto lo stile |
| `sw.js` | Service worker: funziona anche offline; `VERSION` va aumentata a ogni aggiornamento |
| `manifest.webmanifest` | L’app installabile: nome, icone, scorciatoie, condivisione da Android, “Apri con” per i PDF su Windows |
| `lib/` | Le librerie, dentro l’app: lettore PDF (pdf.js 5.6), Markdown (marked), DOMPurify, pdf-lib, JSZip |

## Regole

- I moduli sono script normali, non moduli ES: condividono le stesse variabili globali. Dentro le funzioni si può usare tutto; **al caricamento** (fuori dalle funzioni) un file può usare solo quello che è definito nei file prima.
- A ogni versione: `APP_VERSION` in `01-base.js`, `VERSION` in `sw.js` e una voce in `CHANGES` (in `06-app.js`) per la finestra delle novità.
- Testi e commenti in italiano, rivolti alla persona che usa l’app.
