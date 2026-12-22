// Visitor numbers for the site owner's own dashboard. No cookies and nothing stored on the device:
// a random code lives only while the app is open, and the server never keeps network addresses.
const sid = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => (b % 36).toString(36)).join('');
const queue = []; let first = true, cur = null, shownAt = document.visibilityState === 'visible' ? Date.now() : 0, beatFrom = shownAt;
const visible = () => document.visibilityState === 'visible';
const owner = () => { try { return localStorage.getItem('pdfmoosie.owner') === '1'; } catch { return false; } };
// A visit counts as a person once something a person does happens: a tap, a click, a key, scrolling or moving the mouse.
// Crawlers that only load pages never do these, so they stay out of the visitor numbers.
const person = (e) => { if (!e.isTrusted) return; ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', 'scroll'].forEach((k) => removeEventListener(k, person, true)); queue.push({ t: 'human' }); setTimeout(flush, 300); };
['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', 'scroll'].forEach((k) => addEventListener(k, person, { capture: true, passive: true }));
// Seconds the current page has been on screen since we last counted, then start counting again.
const takeTime = () => { if (!cur || !cur.tool || !shownAt) return; const s = Math.round((Date.now() - shownAt) / 1000); if (s > 0) queue.push({ t: 'time', tool: cur.tool, s }); shownAt = visible() ? Date.now() : 0; };
function flush(closing) {
  if (!queue.length || !navigator.onLine) return;
  const body = { sid, me: owner(), ev: queue.splice(0, 60), w: Math.round(window.innerWidth), app: window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true, lang: document.documentElement.lang || 'en', wd: navigator.webdriver === true };
  if (first) { body.ref = document.referrer || ''; const q = new URLSearchParams(location.search); body.src = q.get('utm_source') || q.get('ref') || ''; first = false; }
  // As the page closes or hides, the browser's beacon is used: it is the one kind of request that is reliably delivered then.
  // It is labelled as JSON: the hosting company's firewall turns away a plain-text one.
  if (closing && navigator.sendBeacon && navigator.sendBeacon('api/?a=hit', new Blob([JSON.stringify(body)], { type: 'application/json' }))) return;
  fetch('api/?a=hit', { method: 'POST', keepalive: true, credentials: 'same-origin', headers: { 'X-PDFMoosie': '1', 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => {});
}
// Called on every page or tool change.
export function trackPage(page, isTool) {
  takeTime(); cur = { page: page || 'home', tool: isTool ? page : null, done: false }; shownAt = visible() ? Date.now() : 0;
  queue.push({ t: 'page', p: cur.page }); if (cur.tool) queue.push({ t: 'open', tool: cur.tool }); setTimeout(flush, 800);
}
// A tool counts as finished once per opening, however many times the result is then downloaded or shared.
window.addEventListener('pdfmoosie:used', () => { if (cur && cur.tool && !cur.done) { cur.done = true; queue.push({ t: 'done', tool: cur.tool }); setTimeout(flush, 800); } });
// While the app is on screen it says so once a minute; that is how live visitors and time spent are worked out.
setInterval(() => { if (!visible() || !beatFrom) return; const s = Math.round((Date.now() - beatFrom) / 1000); beatFrom = Date.now(); queue.push({ t: 'beat', s }); takeTime(); flush(); }, 60000);
document.addEventListener('visibilitychange', () => {
  if (visible()) { shownAt = beatFrom = Date.now(); queue.push({ t: 'beat', s: 0 }); flush(); return; }
  if (beatFrom) queue.push({ t: 'beat', s: Math.round((Date.now() - beatFrom) / 1000) }); beatFrom = 0; takeTime(); shownAt = 0; flush(true);
});
window.addEventListener('pagehide', () => { takeTime(); flush(true); });
