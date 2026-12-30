// Offline support for PDFMoosie, and what makes it open fast. Each release is kept as one matching set of files; the app opens
// from that set, and a new release is fetched in the background and used from the next time the app opens (or right away on the home page).
// Libraries, fonts and OCR data in vendor/: cache first, because they change rarely.
// Release number: keep it the same as VERSION in src/version.js.
const VERSION = 'v8.4.0';
const APP = 'pdftools-app-' + VERSION, VENDOR = 'pdftools-vendor-' + VERSION;
const SHELL = ['./', 'index.html', 'style/app.css', 'style/glass.css', 'style/ride.css', 'style/fonts.css', 'style/launch-light.css', 'style/launch-dark.css', 'src/app.js', 'src/guides.js', 'src/scanlines.js', 'src/scan.js', 'src/pagefind.js', 'src/pageworker.js', 'src/packs.js', 'src/packstore.js', 'src/kit.js', 'src/seo2.js', 'src/blocks.js', 'src/pages2.js', 'src/docs2.js', 'src/convert2.js', 'src/forms2.js', 'src/images2.js', 'src/digisign.js', 'style/tools2.css', 'src/check.js', 'src/find.js', 'src/ride.js', 'src/voice.js', 'src/voiceworker.js', 'src/season-dates.js', 'src/season.js', 'style/season.css', 'assets/brand/moosie-winter.webp', 'src/private.js', 'src/feel.js', 'style/scan.css', 'src/guides-data.js', 'assets/guides/fill-and-sign-a-lease-pdf.svg', 'assets/guides/pdf-says-please-wait.svg', 'assets/guides/combine-documents-for-ircc-upload.svg', 'assets/guides/redact-a-pdf-properly.svg', 'assets/guides/edit-a-scanned-pdf.svg', 'assets/guides/remove-password-from-a-pdf.svg', 'assets/guides/compress-a-pdf-under-1-mb.svg', 'assets/guides/sign-a-pdf-without-printing.svg', 'assets/guides/fill-in-a-government-pdf-form.svg', 'src/core.js', 'src/tools.js', 'src/editor.js', 'src/organize.js', 'src/reader.js', 'src/account.js', 'src/pages.js', 'src/theme.js', 'src/i18n.js', 'src/trail.js', 'src/fr.js', 'src/xfa.js', 'src/stats.js', 'src/adminstats.js', 'src/version.js', 'src/notify.js', 'src/routes.js', 'src/seo.js', 'src/pagetools.js', 'src/compare.js', 'src/word.js', 'src/excel.js', 'style/xfa.css', 'src/config.js', 'src/icons.js', 'src/shrink.js', 'src/says.js', 'src/sky.js', 'assets/brand/logo.webp', 'assets/brand/logo-dark.webp', 'assets/brand/logo-sky.webp', 'assets/brand/logo-stacked.webp', 'assets/brand/logo-stacked-dark.webp', 'assets/brand/moosie.webp', 'assets/brand/leaf.webp', 'assets/brand/sparks.webp', 'assets/icons/favicon-32.png', 'assets/manifest.json', 'assets/icons/icon-192.png'];
const LIBS = ['vendor/pdf-lib.min.js', 'vendor/jszip.min.js', 'vendor/pako.min.js', 'vendor/upng.js', 'vendor/Sortable.min.js', 'vendor/forge.min.js', 'vendor/qrcode.js', 'vendor/pdfjs/pdf.min.js', 'vendor/pdfjs/pdf.worker.min.js', 'vendor/fonts/inter-ext.woff2', 'vendor/fonts/inter.woff2', 'vendor/fonts/caveat.woff2'];

// Each release's files are fetched fresh from the server once, when this helper installs. Program files, libraries and pictures are asked
// for under the release's own label (r/3.9/src/app.js): the server marks those "keep for good", so the delivery network answers from a copy
// near the person instead of going back to the slow origin server each time. Everything else gets the release number added as a question mark part.
const HOME = new URL('./', self.location).href, REL = VERSION.slice(1);
const fresh = (u) => { const x = new URL(u, self.location); const rel = x.href.startsWith(HOME) ? x.href.slice(HOME.length) : '';
  if (/^(src|style|vendor|assets)\//.test(rel)) return new Request(HOME + 'r/' + REL + '/' + rel, { cache: 'reload' });
  x.searchParams.set('v', VERSION); return new Request(x, { cache: 'reload' }); };
// Every copy kept here is marked "check before reuse". Without this, a "keep for 4 hours" (or "keep for good") instruction stays on the file,
// and some browsers (iPhone) then reuse their own older copy after an update instead of asking this helper.
const relabel = (res, body) => { const h = new Headers(res.headers); h.set('Cache-Control', 'no-cache'); h.delete('Expires'); h.delete('Age'); return new Response(body, { status: res.status, statusText: res.statusText, headers: h }); };
// The copy is read in full first and rebuilt from that, not passed along as a stream: some browsers (iPhone) can stall when a stream is put into the store.
const marked = async (res) => ([101, 204, 205, 304].includes(res.status) ? res : relabel(res, await res.blob()));
// One file for a new release. A request that stalls on a weak connection must not leave the whole update hanging, so it is watched: the server
// has 40 seconds to start answering, and after that the download may never go quiet for more than 30 seconds. A large file on a slow line is
// fine as long as it keeps arriving. A stalled file is tried once more, then the update is given up and tried again at the next check.
const WAIT = 40000, QUIET = 30000;
const grab = async (u) => { let why = ''; for (let go = 0; go < 2; go++) { const stop = new AbortController(); let t = setTimeout(() => stop.abort(), WAIT);
    try { const res = await fetch(fresh(u), { signal: stop.signal }); if (!res.ok) { why = String(res.status); continue; }
      const parts = [], reader = res.body.getReader(); for (;;) { clearTimeout(t); t = setTimeout(() => stop.abort(), QUIET); const { done, value } = await reader.read(); if (done) break; parts.push(value); }
      return relabel(res, new Blob(parts, { type: res.headers.get('content-type') || '' })); }
    catch (err) { why = stop.signal.aborted ? 'took too long' : 'no answer'; } finally { clearTimeout(t); } }
  throw new Error(u + ': ' + why); };
// A few files at a time, not all ninety at once: a small server answers each one sooner that way.
const inTurn = async (items, fn, lanes = 8) => { let next = 0; await Promise.all(Array.from({ length: lanes }, async () => { while (next < items.length) await fn(items[next++]); })); };
// Which release the app files on the server belong to. The set must be this release through and through: if the server is caught
// halfway through an update, nothing is kept, and it is tried again at the next check.
const told = async (text) => { const m = /\{ v: '([^']+)'/.exec(await text); return m ? 'v' + m[1] : ''; };
self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const before = await told((await grab('src/version.js')).text()); if (before !== VERSION) throw new Error('server has ' + before + ', expected ' + VERSION);
    const [app, vendor] = await Promise.all([caches.open(APP), caches.open(VENDOR)]);
    try {
      // Libraries too are fetched fresh, so a copy the browser kept from an older release is never reused.
      await inTurn([...SHELL.map((u) => [app, u]), ...LIBS.map((u) => [vendor, u])], async ([store, u]) => { await store.put(new URL(u, self.location).href, await grab(u)); });
      const after = await told((await app.match(new URL('src/version.js', self.location).href)).text()); if (after !== VERSION) throw new Error('files are from ' + after + ', expected ' + VERSION);
    } catch (err) { await Promise.all([caches.delete(APP), caches.delete(VENDOR)]); throw err; }
    await self.skipWaiting();
  })());
});
// Tells a page which release this helper holds, so the page can tell whether it is running older code.
self.addEventListener('message', (e) => { if (e.data && e.data.type === 'version' && e.ports[0]) e.ports[0].postMessage(VERSION); });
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
  // Program files are asked for under a release label (r/3.7/src/app.js), so a browser cannot reuse a copy it holds in memory after an update.
  // The label is dropped here: the file handed back is always this release's copy.
  const asked = e.request; const url = new URL(asked.url); const label = /\/r\/[\d.]+\/(?=(?:src|style|vendor|assets)\/)/; // "assets" too: a stylesheet reaches its pictures relative to its own labelled address
  const req = asked.method === 'GET' && url.origin === self.location.origin && label.test(url.pathname) ? ((url.pathname = url.pathname.replace(label, '/')), new Request(url.href)) : asked;
  // Files shared to the installed app from another app. They are kept on this device for a moment and handed to the page; nothing is sent to the server.
  if (req.method === 'POST' && url.origin === self.location.origin && url.pathname === new URL('share-file', self.location).pathname) {
    e.respondWith((async () => { try { const form = await req.formData(); const c = await caches.open('pm-share'); for (const k of await c.keys()) await c.delete(k); let i = 0;
      for (const f of form.getAll('files')) if (f && f.size) await c.put(new URL('shared/' + i++, self.location).href, new Response(f, { headers: { 'content-type': f.type || 'application/octet-stream', 'x-name': encodeURIComponent(f.name || 'file') } })); } catch { /* open the app anyway */ }
      return Response.redirect(new URL('./?shared=1', self.location).href, 303); })());
    return;
  }
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname.includes('/api/')) return; // account requests always go straight to the server and are never stored
  // The natural voices are kept by the tool itself, in a store of their own that updates leave alone. They are only answered from there, never copied.
  if (url.pathname.startsWith(new URL('./voice/', self.location).pathname)) { e.respondWith(caches.match(req, { ignoreSearch: false }).then((hit) => hit || fetch(req))); return; }
  if (url.pathname.includes('/vendor/')) {
    e.respondWith(caches.open(VENDOR).then(async (c) => (await c.match(req, { ignoreSearch: true })) || fetch(req).then(async (res) => { if (!res.ok || res.type !== 'basic') return res; const out = await marked(res); c.put(req, out.clone()); return out; })));
    return;
  }
  // The page itself: always this release's copy, so the page and its files always match. Other addresses (sitemap, robots) go to the server.
  const root = new URL('./', self.location).pathname;
  if (req.mode === 'navigate') {
    // The home page and the clean tool addresses (/merge-pdf) are all the same app, which reads the address itself.
    if (url.pathname !== root && url.pathname !== root + 'index.html' && (!/^\/[a-z0-9-]+\/?$/.test(url.pathname.slice(root.length - 1)) || url.pathname.startsWith(root + 'api'))) return;
    e.respondWith(caches.open(APP).then(async (c) => (await c.match(new URL('index.html', self.location).href)) || fetch(req).catch(() => Response.error())));
    return;
  }
  // App files, pictures and icons: this release's copy first. Anything not kept yet is fetched once, fresh, and kept.
  e.respondWith(caches.open(APP).then(async (c) => { const hit = await c.match(req, { ignoreSearch: true }); if (hit) return hit;
    try { const res = await fetch(url.search ? new Request(req, { cache: 'reload' }) : fresh(url.href)); if (res.ok && res.type === 'basic') { const out = await marked(res); c.put(req.url.split('?')[0], out.clone()); return out; } return res; } catch { return Response.error(); } }));
});
