// Offline support for PDFMoosie. App files: network first, so updates show immediately.
// App files are always asked for fresh (never from the browser's own HTTP cache), so one visit can never mix files from two releases.
// Libraries, fonts and OCR data in vendor/: cache first, because they change rarely.
const VERSION = 'v59';
const APP = 'pdftools-app-' + VERSION, VENDOR = 'pdftools-vendor-' + VERSION;
const SHELL = ['./', 'index.html', 'style/app.css', 'style/fonts.css', 'src/app.js', 'src/core.js', 'src/tools.js', 'src/editor.js', 'src/organize.js', 'src/reader.js', 'src/account.js', 'src/pages.js', 'src/theme.js', 'src/i18n.js', 'src/trail.js', 'src/fr.js', 'src/xfa.js', 'src/stats.js', 'src/adminstats.js', 'style/xfa.css', 'src/config.js', 'src/icons.js', 'assets/brand/logo.webp', 'assets/brand/logo-dark.webp', 'assets/brand/moosie.webp', 'assets/brand/leaf.webp', 'assets/brand/sparks.webp', 'assets/icons/favicon-32.png', 'assets/manifest.json', 'assets/icons/icon-192.png'];
const LIBS = ['vendor/pdf-lib.min.js', 'vendor/jszip.min.js', 'vendor/Sortable.min.js', 'vendor/pdfjs/pdf.min.js', 'vendor/pdfjs/pdf.worker.min.js', 'vendor/fonts/inter-ext.woff2', 'vendor/fonts/inter.woff2', 'vendor/fonts/caveat.woff2'];

self.addEventListener('install', (e) => {
  e.waitUntil(Promise.all([caches.open(APP).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))), caches.open(VENDOR).then((c) => c.addAll(LIBS))]).then(() => self.skipWaiting()));
});
// Asks a page whether its app started. A page that cannot answer was left broken by a half-loaded older release.
const alive = (client) => new Promise((done) => { const ch = new MessageChannel(); const t = setTimeout(() => done(false), 1500); ch.port1.onmessage = () => { clearTimeout(t); done(true); }; try { client.postMessage({ type: 'ping' }, [ch.port2]); } catch { clearTimeout(t); done(false); } });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then(async (keys) => {
    const old = keys.filter((k) => k.startsWith('pdftools-') && k !== APP && k !== VENDOR);
    await Promise.all(old.map((k) => caches.delete(k))); await self.clients.claim();
    if (!old.length) return; // first visit: nothing to repair
    // After an update, a page that did not start is reloaded so it gets one matching set of files. Working pages are left alone.
    for (const c of await self.clients.matchAll({ type: 'window' })) if (!(await alive(c))) c.navigate(c.url).catch(() => {});
  }));
});
self.addEventListener('fetch', (e) => {
  const req = e.request; const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname.includes('/api/')) return; // account requests always go straight to the server and are never stored
  if (url.pathname.includes('/vendor/')) {
    e.respondWith(caches.open(VENDOR).then(async (c) => (await c.match(req, { ignoreSearch: true })) || fetch(req).then((res) => { if (res.ok) c.put(req, res.clone()); return res; })));
    return;
  }
  // App files are fetched with the release number added, so no cache between here and the server can hand back a file from an older release.
  const bust = (r) => { const u = new URL(r.url); if (u.origin === location.origin && !u.search && /\.(js|css)$/.test(u.pathname)) { u.searchParams.set('v', VERSION); return new Request(u, { cache: 'no-store', credentials: r.credentials }); } return new Request(r, { cache: 'no-store' }); };
  e.respondWith(fetch(req.mode === 'navigate' ? req : bust(req)).then((res) => { if (res.ok) caches.open(APP).then((c) => c.put(req, res.clone())); return res; })
    .catch(async () => (await caches.match(req, { ignoreSearch: true })) || (req.mode === 'navigate' ? caches.match('index.html') : Response.error())));
});
