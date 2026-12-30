/* StudyHub Notebook: service worker
   - v4.72: i file dell'app si aprono dalla copia salvata di questa versione (avvio immediato, anche con
     la rete lenta del telefono). Quando carichi una versione nuova, il browser vede che questo file è
     cambiato, scarica tutti i file nuovi insieme e l'app propone “Aggiorna”.
   - gli altri file del sito: prima la rete, poi la copia salvata se sei offline
   - librerie e font dai CDN: prima la copia salvata (hanno versioni fisse)
   - chiamate all'AI e a Drive: mai toccate */
const VERSION = 'nb-5.43';
const APP_CACHE = `${VERSION}-app`;
const CDN_CACHE = 'nb-cdn-1';
const SHARE_CACHE = 'nb-share';
// v3.74: le librerie sono nella cartella lib; quelle del PDF (grandi) si salvano al primo uso
const APP_FILES = ['./', './index.html', './00-app.js', './01-base.js', './02-notebook.js', './03-flashcard.js', './04-pdf.js', './05-clinica.js', './06-app.js', './07-schemi.js', './08-vie.js', './09-cura.js', './10-connessioni.js', './style.css', './manifest.webmanifest', './icon.svg', './icon-192.png', './icon-512.png', './icon-maskable-512.png', './lib/marked.umd.js', './lib/purify.min.js'];
const PDF_FILES = ['./lib/pdf.min.mjs', './lib/pdf.worker.min.mjs'];
const CDN_FILES = [];
const CDN_HOSTS = ['cdnjs.cloudflare.com', 'fonts.googleapis.com', 'fonts.gstatic.com', 'cdn.jsdelivr.net'];
const NETWORK_TIMEOUT = 5000;

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const app = await caches.open(APP_CACHE);
    // dalla rete, non dalla memoria del browser: GitHub Pages tiene i file per 10 minuti
    await app.addAll(APP_FILES.map(u => new Request(u, { cache: 'reload' })));
    // il lettore PDF si prepara subito, ma se non ci riesce lo salva al primo uso
    await Promise.all(PDF_FILES.map(u => app.add(u).catch(() => {})));
    const cdn = await caches.open(CDN_CACHE);
    await Promise.all(CDN_FILES.map(u => cdn.add(new Request(u, { mode: 'cors' })).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keep = [APP_CACHE, CDN_CACHE, SHARE_CACHE];
    const names = await caches.keys();
    await Promise.all(names.filter(n => n.startsWith('nb-') && !keep.includes(n)).map(n => caches.delete(n)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const req = event.request;
  const url = new URL(req.url);
  // PDF o testo condivisi da un’altra app (menu Condividi di Android)
  if (req.method === 'POST' && url.origin === self.location.origin && url.pathname.endsWith('/share-target')) {
    event.respondWith(receiveShare(req));
    return;
  }
  if (req.method !== 'GET') return;
  if (url.origin === self.location.origin && url.pathname.startsWith(new URL(self.registration.scope).pathname)) {
    event.respondWith(isAppFile(req, url) ? appFirst(req) : networkFirst(req));
  } else if (CDN_HOSTS.includes(url.hostname)) {
    event.respondWith(cacheFirst(req));
  }
});

async function receiveShare(req) {
  const scope = self.registration.scope;
  try {
    const form = await req.formData();
    const cache = await caches.open(SHARE_CACHE);
    const meta = { title: form.get('title') || '', text: form.get('text') || '', url: form.get('url') || '', file: null, images: [] };
    const all = form.getAll('files').filter(f => f && typeof f === 'object' && f.size > 0);
    // v4.05: immagini (screenshot dalla galleria) per la Raccolta; il PDF come prima
    const imgs = all.filter(f => /^image\//.test(f.type || '')).slice(0, 20);
    const file = all.find(f => !/^image\//.test(f.type || ''));
    if (file) {
      meta.file = { name: file.name || 'condiviso.pdf', type: file.type || 'application/pdf' };
      await cache.put(scope + '__share/file', new Response(file, { headers: { 'Content-Type': meta.file.type } }));
    }
    for (let i = 0; i < imgs.length; i++) {
      meta.images.push({ name: imgs[i].name || `immagine-${i + 1}`, type: imgs[i].type });
      await cache.put(`${scope}__share/img${i}`, new Response(imgs[i], { headers: { 'Content-Type': imgs[i].type } }));
    }
    await cache.put(scope + '__share/meta', new Response(JSON.stringify(meta), { headers: { 'Content-Type': 'application/json' } }));
  } catch (err) { /* l’app mostrerà il modulo vuoto */ }
  return Response.redirect(scope + 'index.html?shared=1', 303);
}

const APP_PATHS = new Set(APP_FILES.map(u => new URL(u, self.registration.scope).pathname));
function isAppFile(req, url) {
  if (req.mode === 'navigate') return true;
  return APP_PATHS.has(url.pathname);
}
// la copia salvata con questa versione; la rete solo se manca
async function appFirst(req) {
  const cache = await caches.open(APP_CACHE);
  const key = req.mode === 'navigate' ? new URL('index.html', self.registration.scope).href : req;
  const hit = await cache.match(key, { ignoreSearch: true });
  if (hit) return hit;
  return networkFirst(req);
}

async function networkFirst(req) {
  const cache = await caches.open(APP_CACHE);
  try {
    const res = await withTimeout(fetch(req), NETWORK_TIMEOUT);
    if (res && res.ok) cache.put(req, res.clone());
    return res;
  } catch (err) {
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) return hit;
    if (req.mode === 'navigate') {
      const page = await cache.match(new URL('index.html', self.registration.scope).href);
      if (page) return page;
    }
    return new Response('Sei offline e questa risorsa non è salvata.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  }
}

async function cacheFirst(req) {
  const cache = await caches.open(CDN_CACHE);
  const hit = await cache.match(req);
  if (hit) return hit;
  try {
    const res = await fetch(req);
    if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone());
    return res;
  } catch (err) {
    return new Response('', { status: 503 });
  }
}

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout')), ms);
    promise.then(v => { clearTimeout(t); resolve(v); }, e => { clearTimeout(t); reject(e); });
  });
}
