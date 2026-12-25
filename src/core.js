// Shared helpers: DOM, PDF loading, rendering, downloads, page geometry.
// Everything runs in the browser. No file is ever uploaded.
import { ICONS } from './icons.js';
import { routeOf, pathFor, SLUGS } from './routes.js';
import { LICENSED_HOSTS, BUILD_MARK } from './config.js';
import { t, lang, setLang, LANGS } from './i18n.js';
export { t, lang };

// True when this copy is running on a domain it is licensed for (see LICENSE).
export const licensed = () => { const h = location.hostname; return LICENSED_HOSTS.some((d) => h === d || h.endsWith('.' + d)); };
document.documentElement.dataset.build = BUILD_MARK;

export let PDFLib = window.PDFLib;
// The PDF engine is fetched when the first tool opens, not with every page, so pages show quickly. Asking twice costs nothing.
let engineOn = null;
export const engine = () => (engineOn ||= Promise.all(['pdf-lib.min.js', 'jszip.min.js', 'Sortable.min.js'].map((f) => loadScript(vendorUrl(f)))).then(() => { PDFLib = window.PDFLib; }, (e) => { engineOn = null; throw e; }));
const VENDOR = new URL('../vendor/', import.meta.url).href;
export const vendorUrl = (p) => VENDOR + p;

export class UserError extends Error {}

/* ---------- DOM ---------- */
const WORDS = new Set(['text', 'title', 'placeholder', 'aria-label', 'alt']);
// Empty slots (a condition that came out false) are skipped when adding to the page, instead of showing up as the word "null".
for (const proto of [Element.prototype, DocumentFragment.prototype]) for (const m of ['append', 'prepend', 'replaceChildren', 'before', 'after']) {
  const orig = proto[m]; if (orig) proto[m] = function (...n) { return orig.apply(this, n.flat().filter((x) => x != null && x !== false)); };
}

export function el(tag, attrs, ...kids) {
  const n = document.createElement(tag);
  for (let [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (WORDS.has(k)) v = t(v);
    // Links to tools and public pages use their clean address, so search engines can follow them. The app opens them without a reload.
    if (k === 'href' && typeof v === 'string' && v.startsWith('#/')) { const [id, q] = v.slice(2).split('?'); if (SLUGS[id] && !q) v = pathFor(id); else if (!id) v = '/'; }
    if (k === 'class') n.className = v;
    else if (k === 'text') n.textContent = v;
    else if (k === 'style') Object.assign(n.style, v);
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k in n && k !== 'list' && k !== 'form') n[k] = v;
    else n.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(Infinity)) if (c != null && c !== false) n.append(typeof c === 'string' ? t(c) : c);
  return n;
}

export function icon(name, size = 20) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('width', size);
  s.setAttribute('height', size);
  s.setAttribute('fill', 'none');
  s.setAttribute('stroke', 'currentColor');
  s.setAttribute('stroke-width', '2');
  s.setAttribute('stroke-linecap', 'round');
  s.setAttribute('stroke-linejoin', 'round');
  s.setAttribute('aria-hidden', 'true');
  s.innerHTML = ICONS[name] || ''; // static, bundled markup only
  return s;
}

// iPhones have no buzz for websites, but a real tap on their own switch control gives a light tick. So a main button carries an invisible one.
// The button itself still gets the tap as always: if the switch does nothing, everything else works the same.
const TICK = typeof HTMLInputElement !== 'undefined' && 'switch' in HTMLInputElement.prototype && !navigator.vibrate && navigator.maxTouchPoints > 0;
export const canTick = TICK;
function ticking(b) {
  const c = el('input', { type: 'checkbox', tabIndex: -1, 'aria-hidden': 'true', class: 'tick-tap' }); c.setAttribute('switch', ''); let done = false;
  b.addEventListener('click', () => { done = true; setTimeout(() => { done = false; }); }, true); c.addEventListener('change', () => { if (!done) b.click(); }); // the press normally reaches the button by itself; if the phone kept it for the switch, it is passed on, once
  b.classList.add('has-tick'); b.append(c); return b;
}
export function btn(label, opts = {}) {
  const b = el('button', { type: 'button', class: 'btn ' + (opts.class || ''), onclick: opts.onclick, title: opts.title, disabled: opts.disabled, 'aria-label': opts.title },
    opts.icon ? icon(opts.icon, opts.iconSize || 18) : null, label ? el('span', { text: label }) : null);
  return TICK && /\bprimary\b/.test(opts.class || '') && getSetting('buzz', true) ? ticking(b) : b;
}

export function field(label, control, hint) {
  // Nothing takes endless text. Fields with a limit of their own keep it.
  if (control instanceof HTMLInputElement && /^(text|email|password|search|url|tel)$/.test(control.type) && control.maxLength < 0) control.maxLength = control.type === 'email' ? 254 : control.type === 'password' ? 127 : 500;
  return el('label', { class: 'field' }, el('span', { class: 'field-label', text: label }), control, hint ? el('span', { class: 'field-hint', text: hint }) : null);
}

export function select(options, value) {
  const s = el('select', { class: 'input' });
  for (const [v, t] of options) s.append(el('option', { value: v, text: t }));
  if (value != null) s.value = value;
  return s;
}

export function toast(msg, kind = 'error', action = msg?.action || null) {
  const text = msg instanceof Error ? (msg instanceof UserError ? t(msg.message) : t('Something went wrong:') + ' ' + msg.message) : t(String(msg));
  if (msg instanceof Error && !(msg instanceof UserError)) { console.error(msg); window.dispatchEvent(new CustomEvent('pdfmoosie:error', { detail: msg.message })); }
  let host = document.getElementById('toasts');
  if (!host) { host = el('div', { id: 'toasts', role: 'status', 'aria-live': 'polite' }); document.body.append(host); }
  const note = el('div', { class: 'toast ' + kind }, icon(kind === 'error' ? 'circle-alert' : kind === 'ok' ? 'circle-check' : 'info', 20), el('span', {}, document.createTextNode(text)), action ? el('button', { type: 'button', class: 'toast-act', text: action[0], onclick: () => { note.remove(); action[1](); } }) : null);
  host.append(note);
  setTimeout(() => note.remove(), action ? 9000 : kind === 'error' ? 7000 : 3500);
}

// Work on the screen that would be lost by leaving. The editor sets `unsaved`; the app asks before it goes to another page, and the browser asks before it closes or reloads one.
let unsaved = null;
export function setUnsaved(fn) { unsaved = fn; }
export const hasUnsaved = () => { try { return !!unsaved?.(); } catch { return false; } };
window.addEventListener('beforeunload', (e) => { if (hasUnsaved()) { e.preventDefault(); e.returnValue = ''; } });
export async function mayLeave() {
  if (!hasUnsaved()) return true;
  const go = await modal('Leave without saving?', el('p', { class: 'muted', text: 'You have changes on this page that are not saved yet. If you leave now, they are lost.' }), [{ label: 'Leave without saving', value: () => true }, { label: 'Keep working', primary: true }]);
  if (go) unsaved = null; return !!go;
}

export function modal(title, content, actions, bind) {
  return new Promise((resolve) => {
    const close = (v) => { back.remove(); document.removeEventListener('keydown', onKey); resolve(v); };
    const onKey = (e) => { if (e.key === 'Escape') close(null); };
    const foot = el('div', { class: 'modal-foot' });
    for (const a of actions) foot.append(btn(a.label, { class: a.danger ? 'primary del' : a.primary ? 'primary' : 'ghost', onclick: async (e) => { let v = a.value ? a.value() : null; if (v?.then) { const b = e.currentTarget; b.disabled = true; try { v = await v; } finally { b.disabled = false; } } if (v !== undefined) close(v); } }));
    // The title and a close button stay at the top and the buttons at the bottom; only the middle scrolls, so a long window never hides its way out.
    const head = el('div', { class: 'modal-head' }, el('h3', { text: title }), btn('', { class: 'icon ghost modal-x', icon: 'x', title: 'Close', onclick: () => close(null) }));
    const box = el('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': title }, head, el('div', { class: 'modal-body' }, content), foot);
    if (!foot.childNodes.length) foot.remove();
    const back = el('div', { class: 'modal-back', onpointerdown: (e) => { if (e.target === back) close(null); } }, box);
    // Enter in a one-line box presses the main button. Never for deleting: that always takes a click.
    box.addEventListener('keydown', (e) => { if (e.key !== 'Enter' || e.isComposing || e.defaultPrevented || !back.isConnected || !e.target.matches?.('input:not([type=checkbox]):not([type=radio]):not([type=button])') || e.target.closest('form')) return; const main = foot.querySelector('.btn.primary:not(.del)'); if (main) { e.preventDefault(); main.click(); } });
    document.body.append(back);
    document.addEventListener('keydown', onKey);
    if (bind) bind(close);
    const f = box.querySelector('input,textarea,select');
    if (f) f.focus();
  });
}

// A phone keyboard covers the bottom of the screen, where windows sit. While it is open, a window uses only the part that can still be seen, and the
// field being typed in is scrolled to the middle of it, so the words, the message under them and the Send button all stay in reach.
{ const vv = window.visualViewport; if (vv) {
  const root = document.documentElement, fit = () => {
    const f = document.activeElement, on = !!f?.closest?.('.modal') && f.matches('input,textarea') && vv.scale < 1.05 && window.innerHeight - vv.height > 120;
    root.classList.toggle('kb-open', on); if (!on) return; root.style.setProperty('--vv-top', vv.offsetTop + 'px'); root.style.setProperty('--vv-h', vv.height + 'px');
    const b = f.closest('.modal-body'); if (b) { const r = b.getBoundingClientRect(), q = f.getBoundingClientRect(), end = (f.errorNote || f).getBoundingClientRect().bottom, tall = end - q.top; b.scrollTop += tall > r.height ? (f.errorNote ? end - r.bottom + 4 : q.top - r.top - 4) : q.top - r.top - (r.height - tall) / 2; } };
  vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); document.addEventListener('focusin', () => setTimeout(fit, 60)); document.addEventListener('focusout', () => setTimeout(fit, 60)); } }

// Anything deleted for good asks first, everywhere in the same words.
export const sureToDelete = (name) => modal('Delete this file?', el('p', { class: 'muted' }, document.createTextNode(`${name} ${t('is deleted from your account for good.')}`)), [{ label: 'Cancel' }, { label: 'Delete', danger: true, value: () => true }]);

function askPassword(name, retry) {
  const input = el('input', { class: 'input', type: 'password', autocomplete: 'off' });
  const body = el('div', {},
    el('p', { class: 'muted', text: `"${name}" is password protected. Enter its password to open it. The password stays on this device.` }), field('Password', input),
    retry ? el('p', { class: 'pw-wrong', role: 'alert' }, icon('circle-alert', 18), el('span', { text: 'That password did not work. Check capital letters and try again.' })) : null);
  input.need = 'Type the password of this file.';
  if (retry) { input.classList.add('bad'); input.setAttribute('aria-invalid', 'true'); input.addEventListener('input', () => { input.classList.remove('bad'); input.removeAttribute('aria-invalid'); }); }
  return modal('Password required', body, [
    { label: 'Cancel', value: () => null },
    { label: 'Open', primary: true, value: () => input.value },
  ]);
}

/* ---------- PDF.js (viewing / rendering) ---------- */
let _pdfjs;
export async function pdfjs() {
  if (!_pdfjs) {
    _pdfjs = await import('../vendor/pdfjs/pdf.min.js');
    _pdfjs.GlobalWorkerOptions.workerSrc = vendorUrl('pdfjs/pdf.worker.min.js');
  }
  return _pdfjs;
}

export async function openPdfjs(bytes, password) {
  return openWith({ data: bytes.slice(), password, fontExtraProperties: true });
}

// PDFs are read by a helper that runs beside the page. All open PDFs share one helper on phones and two on computers. Each used to get its own, which
// was never closed: after a few dozen files an iPhone ran out of memory and loaded the page again. A PDF is let go two screens after it was opened,
// because a file opened on one screen may be shown on the next. A helper that is stuck on a bad file is not given any new ones.
const helpers = [], openDocs = new Set(); let screenNo = 0, held = null; // `held` is the file being opened right now for the next screen: it is never let go
export function nextScreen() { screenNo++; for (const d of [...openDocs]) if (d.pdf && d.screen < screenNo - 1 && !(held && (d.pdf === held.pdf || d.pdf === held.xfa))) d.task.destroy().catch(() => {}); }
const inUse = (doc) => { for (const d of openDocs) if (d.pdf === doc.pdf || d.pdf === doc.xfa) d.screen = screenNo; };
function helper(lib) {
  const now = performance.now(), most = matchMedia('(pointer:coarse)').matches ? 1 : 2;
  for (const h of [...helpers]) if (h.worker.destroyed || (h.busy && now - h.since > 8000)) { h.old = true; helpers.splice(helpers.indexOf(h), 1); }
  if (helpers.length >= most) return helpers.reduce((a, b) => (b.docs < a.docs ? b : a));
  const h = { worker: new lib.PDFWorker(), docs: 0, busy: 0, since: 0, old: false }; helpers.push(h); return h;
}
async function openWith(options) {
  const lib = await pdfjs(), h = helper(lib); h.docs++; if (!h.busy++) h.since = performance.now();
  const task = lib.getDocument({ ...options, worker: h.worker, cMapUrl: vendorUrl('pdfjs/cmaps/'), cMapPacked: true, standardFontDataUrl: vendorUrl('pdfjs/standard_fonts/'), isEvalSupported: false });
  const entry = { task, screen: screenNo }, close = task.destroy.bind(task); let closed = false; openDocs.add(entry);
  task.destroy = async () => { if (closed) return; closed = true; openDocs.delete(entry); try { await close(); } finally { if (!--h.docs && h.old) h.worker.destroy(); } };
  try { const pdf = await task.promise; entry.pdf = pdf; entry.screen = screenNo; return pdf; } catch (e) { task.destroy().catch(() => {}); throw e; } finally { h.busy--; if (h.busy) h.since = performance.now(); }
}

// Names of tools and pages by their address, filled in by the app, for screens that list them.
export const NAMES = {};

// Adobe dynamic forms (XFA) carry their real pages as form data and show only a "Please wait..." page to ordinary viewers.
// When a file looks like one, it is opened a second time with the engine's form support, which gives the real pages.
async function openXfa(bytes, password, pdf) {
  try {
    let marker = false; for (let i = 0, n = bytes.length - 3; i < n; i++) if (bytes[i] === 47 && bytes[i + 1] === 88 && bytes[i + 2] === 70 && bytes[i + 3] === 65) { marker = true; break; } // "/XFA"
    if (!marker) { if (pdf.numPages > 2) return null; const text = (await (await pdf.getPage(1)).getTextContent()).items.map((x) => x.str).join(' '); if (!/please wait/i.test(text)) return null; }
    const x = await openWith({ data: bytes.slice(), password, enableXfa: true });
    if (x.isPureXfa && x.allXfaHtml) return x;
    x.destroy(); return null;
  } catch { return null; }
}
export const XFA_ONLY = (name) => `"${name}" is an Adobe dynamic form. Open it with Read PDF or Fill and sign to read and fill it in. The other tools cannot change this kind of file.`;

// Reads a File into {name, bytes, password, pdf, pages}. Prompts for a password when needed.
export async function readPdf(file) {
  if (ready?.file === file && ready.doc) { const d = ready.doc; ready.doc = null; held = null; inUse(d); return d; } // already read while the last screen was still up
  // A Word document is turned into a PDF first, on the device, so every PDF tool can work with it.
  if (/\.docx$/i.test(file.name || '')) file = await (await import('./word.js')).docxToPdf(file);
  else if (/\.(xlsx|xlsm|xls|xlsb|ods|csv)$/i.test(file.name || '')) file = await (await import('./excel.js')).xlsxToPdf(file);
  const bytes = new Uint8Array(await file.arrayBuffer());
  let password;
  for (;;) {
    try {
      const pdf = await openPdfjs(bytes, password);
      const allow = await pdf.getPermissions().catch(() => null); // null means nothing is switched off
      return { noPrint: !!allow && !allow.includes(4), noCopy: !!allow && !allow.includes(16), file, name: file.name, bytes, password, pdf, pages: pdf.numPages, size: file.size, xfa: await openXfa(bytes, password, pdf) };
    } catch (e) {
      if (e && e.name === 'PasswordException') {
        password = await askPassword(file.name, password !== undefined);
        if (password == null) throw new UserError(`A password is needed to open "${file.name}".`);
      } else {
        // Say what it really is, so the person knows what to do next.
        const b = bytes.subarray(0, 12), head = String.fromCharCode(...b), photo = isPicture(file) || (b[0] === 255 && b[1] === 216) || head.startsWith('\x89PNG') || head.startsWith('GIF8') || head.slice(8, 12) === 'WEBP';
        if (!bytes.length) throw new UserError(`"${file.name}" is empty. Get a new copy of it and try again.`);
        if (photo) { const err = new UserError(`"${file.name}" is a picture, not a PDF. Turn it into a PDF first.`); err.action = ['Make it a PDF', () => { setPending(isPicture(file) ? file : new File([file], file.name.replace(/\.pdf$/i, '') + (b[0] === 255 ? '.jpg' : '.png'), { type: b[0] === 255 ? 'image/jpeg' : 'image/png' })); location.hash = '#/jpg-to-pdf'; }]; throw err; }
        if (!/\.pdf$/i.test(file.name) && !head.includes('%PDF')) throw new UserError(`"${file.name}" is not a PDF.`);
        throw new UserError(`"${file.name}" could not be read. It may be damaged or not a PDF.`);
      }
    }
  }
}

// Opens the same document with pdf-lib for editing.
export async function libLoad(d) {
  const { PDFDocument } = PDFLib;
  try {
    return await PDFDocument.load(d.bytes, d.password !== undefined ? { password: d.password } : {});
  } catch (e) {
    if (/encrypt/i.test(e.message || '')) {
      try { return await PDFDocument.load(d.bytes, { password: '' }); } catch { /* fall through */ }
      throw new UserError(`"${d.name}" is locked in a way this tool cannot open.`);
    }
    throw new UserError(`"${d.name}" could not be processed. It may be damaged.`);
  }
}

// Drawing a page clears its pictures from memory when it is done. Anything that wants to read those pictures itself waits for drawing to finish first,
// or a quick tap right after choosing a file finds none.
const drawing = new WeakMap(); export const drawn = (page) => Promise.race([drawing.get(page) || null, new Promise((r) => setTimeout(r, 5000))]);
async function drawPage(page, { scale, width, maxPixels = 6e6, hideForms = false } = {}) {
  const base = page.getViewport({ scale: 1 });
  let s = scale ?? width / base.width;
  if (base.width * base.height * s * s > maxPixels) s = Math.sqrt(maxPixels / (base.width * base.height));
  const vp = page.getViewport({ scale: s });
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(vp.width));
  c.height = Math.max(1, Math.round(vp.height));
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, c.height);
  await page.render({ canvasContext: ctx, viewport: vp, ...(hideForms ? { annotationMode: 2 } : {}) }).promise; // 2 = leave form fields to the page overlay
  page.cleanup();
  return { canvas: c, scale: s, vw: base.width, vh: base.height };
}
export async function renderPage(pdf, n, how) {
  const page = await pdf.getPage(n), job = drawPage(page, how); drawing.set(page, Promise.allSettled([drawing.get(page), job])); return job;
}

const toBlob = (c, type, q) => new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Image export failed'))), type, q));
// "Quality 0.7" does not mean the same everywhere: Safari on iPhone and Mac saves far bigger JPGs than Chrome and Firefox at the same number, so compressing hardly
// made anything smaller there. A small test picture, the same on every device, is saved once and compared with the size it should have; the number is then corrected.
const JPG_SIZE = [[0.2, 2540], [0.3, 3679], [0.4, 4847], [0.45, 5468], [0.5, 5956], [0.6, 7151], [0.66, 8162], [0.7, 9125], [0.75, 10643], [0.8, 13091], [0.82, 14378], [0.85, 16700], [0.88, 19833], [0.9, 22555], [0.92, 25236], [0.95, 32080]];
let testPicture = null; const jpgFixed = new Map();
function drawTest() {
  const n = 256, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'), d = g.createImageData(n, n), p = d.data; let r = 7;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { r = (r * 16807) % 2147483647; const s = (r % 25) - 12, i = (y * n + x) * 4, e = ((x >> 5) + (y >> 6)) % 3 * 22; p[i] = 120 + 70 * Math.sin(x / 23 + y / 61) + e + s; p[i + 1] = 118 + 60 * Math.sin(x / 41 - y / 29) + e + s; p[i + 2] = 110 + 64 * Math.cos(x / 57 + y / 19) - e + s; p[i + 3] = 255; }
  g.putImageData(d, 0, 0); return c;
}
export function jpgQuality(q) {
  if (!(q >= 0.2 && q <= 0.95)) return q; const key = Math.round(q * 100); if (jpgFixed.has(key)) return jpgFixed.get(key);
  const job = (async () => { try {
    const k = JPG_SIZE.findIndex(([a]) => a >= q), [q1, s1] = JPG_SIZE[k], [q0, s0] = JPG_SIZE[Math.max(0, k - 1)], want = q1 === q0 ? s1 : s0 + (s1 - s0) * (q - q0) / (q1 - q0); testPicture ||= drawTest();
    const size = async (v) => (await toBlob(testPicture, 'image/jpeg', v)).size, now = await size(q); if (now > want * 0.85 && now < want * 1.15) return q;
    let lo = 0.02, hi = 1; for (let i = 0; i < 8; i++) { const mid = (lo + hi) / 2; if ((await size(mid)) > want) hi = mid; else lo = mid; } return (lo + hi) / 2;
  } catch { return q; } })(); jpgFixed.set(key, job); return job;
}
export const canvasBlob = async (c, type = 'image/jpeg', q = 0.9) => toBlob(c, type, type === 'image/jpeg' ? await jpgQuality(q) : q);

export async function blobBytes(blob) { return new Uint8Array(await blob.arrayBuffer()); }

// Removes document information, XMP metadata and the file ID, including the old objects themselves.
export function stripMetadata(doc) {
  const { PDFName, PDFRef } = PDFLib; const ctx = doc.context; const N = (k) => PDFName.of(k);
  const info = ctx.trailerInfo.Info; if (info instanceof PDFRef) ctx.delete(info);
  ctx.trailerInfo.Info = undefined; ctx.trailerInfo.ID = undefined;
  const drop = (dict, key) => { const v = dict.get(N(key)); if (v instanceof PDFRef) ctx.delete(v); dict.delete(N(key)); };
  drop(doc.catalog, 'Metadata'); doc.catalog.delete(N('PieceInfo'));
  for (const p of doc.getPages()) { drop(p.node, 'Metadata'); p.node.delete(N('PieceInfo')); p.node.delete(N('LastModified')); }
}

// Files made here say so in their details. An author already on the document is kept; PDFMoosie is only filled in when there is none.
export function signDoc(doc) {
  // The PDF library stamps its own name as Creator on files it makes; that is replaced too. A creator set by another app is left alone.
  try { doc.setProducer('PDFMoosie'); const c = doc.getCreator(); if (!c || /^pdf-lib\b/i.test(c)) doc.setCreator('PDFMoosie'); if (!doc.getAuthor()) doc.setAuthor('PDFMoosie'); } catch { /* unusual info section, leave it */ }
}

// Some files arrive with an embedded font whose data is damaged. Browsers quietly use a stand-in font, but Adobe Reader shows
// "Cannot extract the embedded font". The damaged copy is removed on saving, so every reader uses its own matching font
// (the letter widths stored in the file are kept, so the text keeps its place). Fonts that are fine are never touched.
async function inflates(bytes) {
  if (typeof DecompressionStream === 'undefined') return true;
  try { const rd = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate')).getReader(); for (;;) { const { done } = await rd.read(); if (done) return true; } } catch { return false; }
}
export async function dropBrokenFonts(doc) {
  const { PDFName, PDFDict, PDFRawStream } = PDFLib; const N = (k) => PDFName.of(k); let fixed = 0;
  try {
    const all = doc.context.enumerateIndirectObjects();
    for (const [, d] of all) {
      if (!(d instanceof PDFDict) || d.get(N('Type')) !== N('FontDescriptor')) continue;
      for (const key of ['FontFile', 'FontFile2', 'FontFile3']) {
        const ref = d.get(N(key)); const st = ref && doc.context.lookup(ref); if (!(st instanceof PDFRawStream) || st.dict.get(N('Filter')) !== N('FlateDecode')) continue;
        if (await inflates(st.contents)) continue;
        d.delete(N(key)); doc.context.delete(ref); fixed++;
        // Without its own data the font is asked for by its plain name, not the "ABCDEF+" name of the embedded piece.
        const plain = (v) => (v instanceof PDFName ? N(v.decodeText().replace(/^[A-Z]{6}\+/, '')) : v);
        const fn = d.get(N('FontName')); if (fn) d.set(N('FontName'), plain(fn));
        for (const [, f] of all) if (f instanceof PDFDict && f.get(N('Type')) === N('Font') && f.get(N('BaseFont')) === fn) f.set(N('BaseFont'), plain(fn));
      }
    }
  } catch { /* leave the file as it is */ }
  return fixed;
}

export async function saveDoc(doc) {
  if (getSetting('clean', false)) stripMetadata(doc); else signDoc(doc);
  await dropBrokenFonts(doc);
  const bytes = await doc.save({ useObjectStreams: true });
  return new Blob([bytes], { type: 'application/pdf' });
}

/* ---------- Page geometry ----------
   "View" space = what the reader sees: origin top-left, y down, in PDF points,
   after the page's own rotation is applied. These helpers map it to raw PDF space. */
export function pageView(page) {
  const b = page.getCropBox();
  const R = ((page.getRotation().angle % 360) + 360) % 360;
  const flip = R === 90 || R === 270;
  return { x0: b.x, y0: b.y, w: b.width, h: b.height, R, vw: flip ? b.height : b.width, vh: flip ? b.width : b.height };
}
export function viewToPdf(page, vx, vy) {
  const { x0, y0, w, h, R } = pageView(page);
  if (R === 90) return { x: x0 + vy, y: y0 + vx };
  if (R === 180) return { x: x0 + w - vx, y: y0 + vy };
  if (R === 270) return { x: x0 + w - vy, y: y0 + h - vx };
  return { x: x0 + vx, y: y0 + h - vy };
}
/* ---------- Misc ---------- */
// True when every character can be written with this (standard) PDF font.
const charsets = new WeakMap();
export function canEncode(font, text) {
  let set = charsets.get(font);
  if (!set) { set = new Set(font.getCharacterSet()); charsets.set(font, set); }
  for (const ch of text) { const c = ch.codePointAt(0); if (c !== 10 && c !== 13 && !set.has(c)) return false; }
  return true;
}
export function hexRgb(hex) {
  const n = parseInt(hex.replace('#', ''), 16);
  return PDFLib.rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}
// The name a result is built on. Labels added by earlier steps are dropped, so a file passed through several tools is named after the last one only.
export const baseName = (name) => name.replace(/\.[^.]+$/, '').replace(/(\.pdf)+$/i, '').replace(/(-(clean|compressed|cropped|filled|flattened|header-footer|numbered|organized|protected|rotated|unlocked|watermarked|edited|redacted|signed|searchable|text|merged))+$/i, '').replace(/[\\/:*?"<>|]+/g, '_') || 'document';
export function fmtSize(n) {
  if (n < 1024) return n + ' B';
  const tidy = (v, d) => v.toFixed(d).replace(/\.0+$/, ''); // 2 GB, not 2048.0 MB or 2.00 GB
  if (n < 1048576) return tidy(n / 1024, n < 10240 ? 1 : 0) + ' KB';
  if (n < 1073741824) return tidy(n / 1048576, n < 10485760 ? 2 : 1) + ' MB';
  return tidy(n / 1073741824, 2) + ' GB';
}
export const pad = (n, total) => String(n).padStart(String(total).length, '0');

// "1-3, 5, 8-" -> [[0,1,2],[4],[7..n-1]]
export function parseRanges(str, n) {
  const out = [];
  for (const part of String(str).split(/[,;]+/).map((s) => s.trim()).filter(Boolean)) {
    const m = part.match(/^(\d+)?\s*(-|to)?\s*(\d+)?$/i);
    if (!m || (!m[1] && !m[3])) throw new UserError(`"${part}" is not a valid page range. Try something like 1-3, 5, 8-10.`);
    let a = m[1] ? +m[1] : 1;
    let b = m[3] ? +m[3] : m[2] ? n : a;
    if (a < 1 || b < 1 || a > n || b > n) throw new UserError(`"${part}" is outside this document (it has ${n} page${n === 1 ? '' : 's'}).`);
    const g = [];
    if (a <= b) for (let i = a; i <= b; i++) g.push(i - 1); else for (let i = a; i >= b; i--) g.push(i - 1);
    out.push(g);
  }
  return out;
}
export function pagesFromInput(str, n) {
  if (!String(str || '').trim()) return Array.from({ length: n }, (_, i) => i);
  return [...new Set(parseRanges(str, n).flat())];
}

export async function zipFiles(files) {
  await loadScript(vendorUrl('jszip.min.js'));
  const zip = new window.JSZip();
  for (const f of files) zip.file(f.name, f.blob);
  return zip.generateAsync({ type: 'blob' });
}

export function download(blob, name) {
  window.dispatchEvent(new CustomEvent('pdfmoosie:used'));
  const url = URL.createObjectURL(blob);
  const a = el('a', { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

const scripts = {};
// Text recognition on this device, shared by OCR PDF and by Edit PDF for scanned pages.
export async function ocrWorker(langs) {
  await loadScript(vendorUrl('tesseract/tesseract.min.js'));
  const files = ['worker.min.js', ...langs.split('+').map((l) => `lang/${l}.traineddata.gz`)]; for (const f of files) { const r = await fetch(vendorUrl('tesseract/' + f), { method: 'HEAD' }).catch(() => null); if (!r?.ok) throw new UserError('Text recognition could not be loaded. Check your connection and try again.'); } // without this the reader would wait forever when there is no connection
  return window.Tesseract.createWorker(langs.split('+'), 1, { workerPath: vendorUrl('tesseract/worker.min.js'), corePath: vendorUrl('tesseract/core'), langPath: vendorUrl('tesseract/lang'), workerBlobURL: false, gzip: true });
}
export function loadScript(src) {
  // A part that did not arrive is asked for once more, and a failure is not remembered, so trying again later can work.
  const go = () => new Promise((res, rej) => { const s = el('script', { src, onload: res, onerror: () => { s.remove(); rej(new UserError('A part of this tool could not be loaded. Check your connection and try again.')); } }); document.head.append(s); });
  return (scripts[src] ||= go().catch(() => new Promise((r) => setTimeout(r, 900)).then(go)).catch((e) => { delete scripts[src]; throw e; }));
}

/* ---------- Settings and recent files (kept only in this browser) ---------- */
// Language button: shows the other language's code and switches to it. The page reloads in the chosen language.
export function langButton(cls = '') {
  const other = LANGS.find(([v]) => v !== lang()) || LANGS[0];
  return el('button', { type: 'button', class: 'theme-btn lang-btn ' + cls, title: other[1], 'aria-label': other[0].toUpperCase() + ', ' + other[1], onclick: () => setLang(other[0]) }, document.createTextNode(other[0].toUpperCase()));
}
// A row of buttons where one is chosen, used on the settings page.
// With a mouse, a page zoomed wider than the view can be grabbed on any blank part and pulled in every direction. Words still select as usual.
export function dragToPan(box, blank) {
  const wide = () => box.scrollWidth > box.clientWidth + 4;
  box.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && !e.buttons) box.classList.toggle('can-grab', wide() && blank(e.target)); });
  box.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || !(e.button === 1 || (e.button === 0 && blank(e.target))) || !wide()) return;
    e.preventDefault(); if (document.activeElement && box.contains(document.activeElement)) document.activeElement.blur(); getSelection()?.removeAllRanges(); let x = e.clientX, y = e.clientY; box.classList.add('grabbing');
    const move = (ev) => { box.scrollLeft -= ev.clientX - x; window.scrollBy({ top: y - ev.clientY, behavior: 'instant' }); x = ev.clientX; y = ev.clientY; };
    const up = () => { box.classList.remove('grabbing'); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  });
  box.addEventListener('mousedown', (e) => { if (wide() && (e.button === 1 || (e.button === 0 && blank(e.target)))) e.preventDefault(); }); // no text selection while pulling
}

// A sideways scroll bar that stays at the bottom of the screen. The box's own bar sits at the very end of a long document, where nobody finds it.
export function pinnedScrollbar(box, after = box) {
  const thumb = el('div', { class: 'hbar-thumb' }), bar = el('div', { class: 'hbar', role: 'scrollbar', tabindex: '0', 'aria-label': 'Scroll sideways', 'aria-orientation': 'horizontal', 'aria-valuemin': '0', 'aria-valuemax': '100', hidden: true }, thumb);
  after.after(bar); box.classList.add('has-hbar');
  const extra = () => box.scrollWidth - box.clientWidth;
  const draw = () => {
    if (!box.isConnected) { ro.disconnect(); mo.disconnect(); bar.remove(); return; }
    const over = extra() > 4; bar.hidden = !over; if (!over) return;
    const b = box.getBoundingClientRect(), p = bar.parentElement.getBoundingClientRect(); bar.style.marginLeft = b.left - p.left + 'px'; bar.style.width = b.width + 'px';
    const track = b.width - 6, w = Math.max(44, track * box.clientWidth / box.scrollWidth); thumb.style.width = w + 'px'; thumb.style.transform = `translateX(${(track - w) * box.scrollLeft / extra()}px)`; bar.setAttribute('aria-valuenow', String(Math.round(100 * box.scrollLeft / extra())));
  };
  let from = null; const perPx = () => extra() / Math.max(1, bar.clientWidth - 6 - thumb.offsetWidth);
  bar.addEventListener('pointerdown', (e) => { if (e.button) return; e.preventDefault(); if (e.target !== thumb) { const r = bar.getBoundingClientRect(); box.scrollLeft = (e.clientX - r.left - thumb.offsetWidth / 2) * perPx(); } from = { x: e.clientX, left: box.scrollLeft }; bar.setPointerCapture(e.pointerId); bar.classList.add('held'); });
  bar.addEventListener('pointermove', (e) => { if (from) box.scrollLeft = from.left + (e.clientX - from.x) * perPx(); });
  for (const t of ['pointerup', 'pointercancel']) bar.addEventListener(t, () => { from = null; bar.classList.remove('held'); });
  bar.addEventListener('keydown', (e) => { const d = { ArrowLeft: -80, ArrowRight: 80 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); box.scrollLeft += d; } });
  box.addEventListener('scroll', draw, { passive: true });
  const ro = new ResizeObserver(draw); const watch = () => { ro.disconnect(); ro.observe(box); if (box.firstElementChild) ro.observe(box.firstElementChild); }; const mo = new MutationObserver(watch); mo.observe(box, { childList: true }); watch();
  return bar;
}

export function segmented(options, value, onpick, label) {
  const box = el('div', { class: 'seg', role: 'group', 'aria-label': label });
  const draw = (v) => box.replaceChildren(...options.map(([val, name, ic, raw]) => { const b = el('button', { type: 'button', class: 'seg-btn' + (val === v ? ' on' : ''), title: raw ? undefined : name, 'aria-label': raw ? name : undefined, 'aria-pressed': String(val === v), onclick: () => { draw(val); onpick(val); } }, ic ? icon(ic, 18) : document.createTextNode(name)); if (raw) b.title = name; return b; }));
  draw(value); box.set = draw; return box;
}
export const setLanguage = setLang; export const LANGUAGES = LANGS;

// Button that switches between light and dark. The choice is remembered on this device.
export function themeButton(cls = '') {
  const T = window.PDFMoosieTheme; const b = el('button', { type: 'button', class: 'theme-btn ' + cls });
  const draw = () => { const dark = T.isDark(); b.title = dark ? 'Switch to light mode' : 'Switch to dark mode'; b.setAttribute('aria-label', b.title); b.replaceChildren(icon(dark ? 'sun' : 'moon', 18)); };
  b.onclick = () => T.set(T.isDark() ? 'light' : 'dark'); window.addEventListener('pdfmoosie:theme', draw); draw(); return b;
}

export function getSetting(key, def) { try { const v = localStorage.getItem('pdftools.' + key); return v == null ? def : v === '1'; } catch { return def; } }
export function setSetting(key, on) { try { localStorage.setItem('pdftools.' + key, on ? '1' : '0'); localStorage.setItem('pdftools.chosen', '1'); /* a choice made here and not yet sent to the account */ } catch { /* storage unavailable */ } changed(); }
// Tells the account module that something worth syncing (settings, saved signatures) has changed on this device.
export const changed = () => window.dispatchEvent(new CustomEvent('pdfmoosie:data'));

const RECENT_MAX = 15, RECENT_MAX_BYTES = 60 * 1048576;
function recentDb() {
  return new Promise((res, rej) => {
    const rq = indexedDB.open('pdftools', 1);
    rq.onupgradeneeded = () => rq.result.createObjectStore('recent', { keyPath: 'id', autoIncrement: true });
    rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error);
  });
}
const tx = async (mode, fn) => { const db = await recentDb(); return new Promise((res, rej) => { const t = db.transaction('recent', mode); const out = fn(t.objectStore('recent')); t.oncomplete = () => { db.close(); res(out.result); }; t.onerror = () => { db.close(); rej(t.error); }; }); };
export async function recentList() { try { return ((await tx('readonly', (s) => s.getAll())) || []).sort((a, b) => b.when - a.when); } catch { return []; } }
export async function recentAdd(name, blob, tool, from) {
  if (!getSetting('recent', true) || blob.size > RECENT_MAX_BYTES || /\.zip$/i.test(name)) return;
  try {
    // When a file moves on from one tool to the next, the earlier step is replaced, so each document appears once.
    if (from) { const prev = (await recentList()).find((x) => x.name === from.name && x.size === from.size); if (prev) await recentDelete(prev.id); }
    await tx('readwrite', (s) => s.add({ name, blob, tool, size: blob.size, when: Date.now() }));
    const all = await recentList(); for (const old of all.slice(RECENT_MAX)) await recentDelete(old.id);
  } catch { /* private mode or storage full: recent list is optional */ }
}
export async function recentRename(id, name) { try { const row = await tx('readonly', (s) => s.get(id)); if (row) await tx('readwrite', (s) => s.put({ ...row, name })); } catch { /* ignore */ } }
// Asks for a new file name. The ending (.pdf, .jpg) is kept, so a renamed file still opens properly.
export async function askName(current) {
  const dot = current.lastIndexOf('.'), ext = dot > 0 ? current.slice(dot) : '', inp = el('input', { class: 'input', type: 'text', maxlength: '120', 'aria-label': 'File name', value: dot > 0 ? current.slice(0, dot) : current });
  const clean = () => inp.value.replace(/[\u0000-\u001f\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim();
  const v = await modal('Rename file', el('div', { class: 'rename-box' }, inp, ext ? el('span', { class: 'muted' }, document.createTextNode(ext)) : null), [{ label: 'Cancel' }, { label: 'Save name', primary: true, value: () => { if (!clean()) { inp.focus(); return undefined; } return clean() + ext; } }],
    (close) => { inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && clean()) close(clean() + ext); }); setTimeout(() => inp.select(), 0); });
  return v && v !== current ? v : null;
}
export async function recentDelete(id) { try { await tx('readwrite', (s) => s.delete(id)); } catch { /* ignore */ } }
export async function recentClear() { try { await tx('readwrite', (s) => s.clear()); } catch { /* ignore */ } await picClear(); }

// Small first-page pictures for the home screen, kept in this browser so they show at once next time.
// They follow the same switch as recent files, and are cleared with them: on sign-out, or when the switch is turned off.
const PIC_MAX = 40;
const pics = (mode, fn) => new Promise((res, rej) => { const rq = indexedDB.open('pdfmoosie-pics', 1); rq.onupgradeneeded = () => rq.result.createObjectStore('pics', { keyPath: 'key' }); rq.onerror = () => rej(rq.error);
  rq.onsuccess = () => { const db = rq.result, t = db.transaction('pics', mode), out = fn(t.objectStore('pics')); t.oncomplete = () => { db.close(); res(out?.result); }; t.onerror = t.onabort = () => { db.close(); rej(t.error); }; }; });
export async function picGet(key) { if (!getSetting('recent', true)) return null; try { return (await pics('readonly', (s) => s.get(key)))?.src ?? null; } catch { return null; } }
export async function picPut(key, src) { if (!getSetting('recent', true)) return; try { await pics('readwrite', (s) => s.put({ key, src, when: Date.now() })); const all = await pics('readonly', (s) => s.getAll()); if (all.length > PIC_MAX) { const old = all.sort((a, b) => a.when - b.when).slice(0, all.length - PIC_MAX); await pics('readwrite', (s) => { old.forEach((x) => s.delete(x.key)); }); } } catch { /* storage unavailable */ } }
export async function picClear() { try { await pics('readwrite', (s) => s.clear()); } catch { /* ignore */ } }
// Forget pictures of files that are no longer there.
export async function picKeep(keys) { try { const have = await pics('readonly', (s) => s.getAllKeys()), gone = have.filter((k) => !keys.has(k)); if (gone.length) await pics('readwrite', (s) => { gone.forEach((k) => s.delete(k)); }); } catch { /* ignore */ } }

// A file handed from one screen to the next tool (used by "Open in editor" on recent files).
let pending = null;
export function setPending(file) { pending = file; }
export const pendingFile = () => (pending && !Array.isArray(pending) ? pending : null);

/* ----- finding words, shared by Read PDF and Search many PDFs ----- */
// Text made easy to compare: small letters, no accents, joined letters such as "fi" taken apart, one kind of quote, dash and space. `at` says where each letter came from.
const DASH = /[\u2010-\u2015\u2212]/, QUOTE = /[\u2018\u2019\u201a\u201b\u2032]/, DOUBLE = /[\u201c\u201d\u201e\u2033\u00ab\u00bb]/;
export function easy(s) {
  let text = ''; const at = []; for (let i = 0; i < s.length; i++) { const c = s[i]; let v = /\s|\u00a0/.test(c) ? ' ' : c === '\u00ad' || c === '\u200b' ? '' : DASH.test(c) ? '-' : QUOTE.test(c) ? '\'' : DOUBLE.test(c) ? '"' : c === '\u0153' || c === '\u0152' ? 'oe' : c === '\u00e6' || c === '\u00c6' ? 'ae' : c.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); if (v === ' ' && text.endsWith(' ')) v = ''; for (const k of v) { text += k; at.push(i); } }
  return { text, at, size: s.length, src: s };
}
// Every place where q is found: [start, end] in the original text. Besides the plain match, it finds words written one letter per box ("S M I T H")
// and numbers whatever way they are spaced (123 456 789, 123-456-789, 1,500), but only from the start of a letter group or number to its end.
export function findIn(e, q) {
  const w = easy(q.trim()).text, out = []; if (w.length < 2) return out; const span = (a, b) => [e.at[a], b < e.at.length ? Math.max(e.at[b - 1] + 1, e.at[a] + 1) : e.size];
  for (let i = e.text.indexOf(w); i >= 0; i = e.text.indexOf(w, i + w.length)) out.push(span(i, i + w.length));
  const digits = /^[\d\s().,/-]+$/.test(w) && w.replace(/\D/g, '').length >= 4, want = digits ? w.replace(/\D/g, '') : w.replace(/ /g, ''); if (want.length < 3) return out;
  if (!e.tight) { const pack = (skip) => { let text = ''; const at = []; for (let i = 0; i < e.text.length; i++) if (!skip.test(e.text[i])) { text += e.text[i]; at.push(i); } return { text, at }; }; e.tight = { words: pack(/ /), digits: pack(/[\s().,/-]/) }; }
  const T = digits ? e.tight.digits : e.tight.words, part = digits ? /\d/ : /[^ ]/; for (let i = T.text.indexOf(want); i >= 0; i = T.text.indexOf(want, i + 1)) {
    const a = T.at[i], b = T.at[i + want.length - 1] + 1, bit = e.text.slice(a, b); if ((a && part.test(e.text[a - 1])) || (b < e.text.length && part.test(e.text[b]))) continue;
    if (digits ? /[\s().,/-]{3,}/.test(bit) : !bit.includes(' ') || bit.split(' ').some((x) => x.length > 1)) continue; const s = span(a, b); if (!out.some(([x, y]) => x < s[1] && y > s[0])) out.push(s); }
  return out.sort((x, y) => x[0] - y[0]);
}
// What was typed into the boxes of a form, and text notes. None of it is part of the page's own text. Boxes that hold one letter each are read as one word.
export async function filledIn(page) {
  const list = []; for (const a of await page.getAnnotations().catch(() => [])) {
    if ((a.annotationFlags & 2) || a.password || !a.rect) continue; let v = a.subtype === 'Widget' && ['Tx', 'Ch'].includes(a.fieldType) ? a.fieldValue : a.subtype === 'FreeText' ? a.contentsObj?.str : null;
    if (a.fieldType === 'Ch' && Array.isArray(a.options)) v = [].concat(v ?? []).map((x) => a.options.find((o) => o.exportValue === x)?.displayValue ?? x);
    const s = [].concat(v ?? []).join(' ').trim(); if (s) list.push({ s, rects: [a.rect], label: (a.alternativeText || '').trim() }); }
  const mid = (r) => (r[1] + r[3]) / 2; list.sort((a, b) => { const p = a.rects[0], q = b.rects[0]; return Math.abs(mid(p) - mid(q)) < Math.min(p[3] - p[1], q[3] - q[1]) / 2 ? p[0] - q[0] : mid(q) - mid(p); });
  const out = []; for (const f of list) { const last = out[out.length - 1], r = f.rects[0], p = last?.rects[last.rects.length - 1]; if (last?.one && f.s.length === 1 && Math.abs(mid(p) - mid(r)) < (r[3] - r[1]) / 2 && r[0] > p[0] && r[0] - p[2] < (r[2] - r[0]) * 0.8) { last.s += f.s; last.rects.push(r); } else out.push({ ...f, one: f.s.length === 1 }); }
  return out.map((f) => ({ ...f, e: easy(f.s) }));
}

/* ----- pinch to zoom, shared by Read PDF and Edit PDF -----
   While two fingers are down nothing on the page is resized, redrawn or scrolled: the pages near the screen are only stretched as pictures, which a phone
   does without effort. When the fingers lift, the real size is set and the screen moved once, so the same spot stays under the fingers. */
export function pinchZoom(stage, { boxes, scale, limits, start, commit }) {
  let g = null, raf = 0; const root = document.documentElement;
  const read = (e) => { const [a, b] = e.touches; return { x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2, d: Math.max(10, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)) }; };
  const begin = (m) => {
    const from = scale(), [lo, hi] = limits(from), all = boxes().map((el) => ({ el, r: el.getBoundingClientRect() })); if (!all.length) return; let spot = null, gap = Infinity;
    for (const q of all) { const d = Math.max(q.r.top - m.y, m.y - q.r.bottom, 0); if (d < gap) { gap = d; spot = q; } if (!d) break; }
    const inside = (v) => Math.max(0, Math.min(1, v)), fx = inside((m.x - spot.r.left) / spot.r.width), fy = inside((m.y - spot.r.top) / spot.r.height), reach = window.innerHeight * Math.max(1.5, from / lo) + 200;
    g = { ...m, now: m, k: 1, from, lo: lo / from, hi: hi / from, spot, first: all[0], fx, fy, ox: m.x - spot.r.left - fx * spot.r.width, oy: m.y - spot.r.top - fy * spot.r.height, sx: stage.scrollLeft, sy: window.scrollY, st: stage.getBoundingClientRect(), near: all.filter((q) => q.r.bottom > m.y - reach && q.r.top < m.y + reach) };
    for (const q of g.near) { q.el.style.transformOrigin = `${m.x - q.r.left}px ${m.y - q.r.top}px`; q.el.style.willChange = 'transform'; }
    root.classList.add('pinch-hold'); // stops a scroll the first finger may already have started, and its glide afterwards
    stage.classList.add('pinching'); start();
  };
  // Where the pages go for this step. They stop at the same edges as they will after the fingers lift, so nothing jumps back at the end.
  const shift = () => {
    const { k, spot: { r }, first } = g, w = r.width * k, W = g.st.width; let dx = g.now.x - g.x, dy = g.now.y - g.y; const left = g.x + dx + k * (r.left - g.x);
    const want = w <= W ? g.st.left + (W - w) / 2 : Math.min(g.st.left + 8, Math.max(g.st.right - 8 - w, left)); dx += want - left;
    const top = g.y + dy + k * (first.r.top - g.y), rest = first.r.top + g.sy; if (top > rest) dy += rest - top; return [dx, dy];
  };
  const draw = () => { raf = 0; if (!g) return; const [dx, dy] = shift(), x = dx + stage.scrollLeft - g.sx, y = dy + window.scrollY - g.sy; for (const q of g.near) q.el.style.transform = `translate(${x}px,${y}px) scale(${g.k})`; };
  const finish = () => {
    if (!g) return; cancelAnimationFrame(raf); raf = 0; const p = g, [dx, dy] = shift(); g = null;
    for (const q of p.near) { q.el.style.transform = q.el.style.transformOrigin = q.el.style.willChange = ''; } stage.classList.remove('pinching');
    commit(p.from * p.k); const r = p.spot.el.getBoundingClientRect(); stage.scrollLeft += r.left + p.fx * r.width + p.ox - (p.x + dx); window.scrollBy({ top: r.top + p.fy * r.height + p.oy - (p.y + dy), behavior: 'instant' });
    requestAnimationFrame(() => requestAnimationFrame(() => { if (!g) root.classList.remove('pinch-hold'); }));
  };
  stage.addEventListener('touchstart', (e) => { if (e.touches.length !== 2) return; if (e.cancelable) e.preventDefault(); finish(); begin(read(e)); }, { passive: false });
  stage.addEventListener('touchmove', (e) => { if (!g || e.touches.length !== 2) return; if (e.cancelable) e.preventDefault(); g.now = read(e); g.k = Math.max(g.lo, Math.min(g.hi, g.now.d / g.d)); raf ||= requestAnimationFrame(draw); }, { passive: false });
  for (const n of ['touchend', 'touchcancel']) stage.addEventListener(n, (e) => { if (g && e.touches.length < 2) finish(); });
  for (const n of ['gesturestart', 'gesturechange']) stage.addEventListener(n, (e) => e.preventDefault(), { passive: false }); // iPhones would zoom the whole screen on top of ours
  return { get active() { return !!g; } };
}
// Puts a freshly drawn picture of a page over the old one, and takes the old one away a moment later, so the page never flashes white. The old picture's memory is handed back.
export function swapPicture(box, fresh, extra = []) { const old = [...box.querySelectorAll(':scope > canvas')]; for (const n of [...box.children]) if (!old.includes(n)) n.remove(); box.append(fresh, ...extra); if (old.length) setTimeout(() => { for (const c of old) { c.remove(); c.width = c.height = 0; } }, 90); }

/* ----- opening a document without a blink -----
   The screen the person is on stays as it is, with a small spinner on what they tapped, while the document is read and its first page drawn
   out of sight. Then the screen changes once, straight to the document. */
let tapped = null; document.addEventListener('click', (e) => { tapped = e.target.closest?.('button, a, [role=button], .dropzone') || null; }, true);
export function showOpening(node = tapped) {
  const here = node?.isConnected && node.offsetWidth && node.matches('.btn, .hc-cta, .dropzone') ? node : null, spin = el('span', { class: 'spin-s', 'aria-hidden': 'true' });
  if (here) { (here.querySelector('.dz-icon') || here).append(spin); here.classList.add('is-opening'); }
  const pill = el('div', { class: 'opening-pill' + (here ? ' quiet' : ''), role: 'status' }, el('span', { class: 'spin-s' }), el('span', { text: 'Opening…' })); document.body.append(pill);
  return () => { spin.remove(); here?.classList.remove('is-opening'); pill.remove(); };
}
// The same message while something comes from the server or goes to it, for actions that leave the screen as it is. It only shows if the wait is noticeable.
export async function waitFor(text, job) {
  const pill = el('div', { class: 'opening-pill', role: 'status' }, el('span', { class: 'spin-s' }), el('span', { text })); document.body.append(pill);
  try { return await job; } finally { setTimeout(() => pill.remove(), 120); }
}
let ready = null, prep = 0;
export const isReady = (file) => ready?.file === file;
// The first page as a picture, for the moment between the screen changing and the page being drawn at its exact size.
export function firstPictures(file) { const r = ready; ready = null; return r?.file === file ? r.pics : []; }
export async function prepareDoc(file, tool) {
  const mine = ++prep; ready = null; const doc = await readPdf(file), pics = []; if (mine === prep) held = doc; doc.annos = {}; if (!doc.xfa) {
    // Everything the next screen would have to wait for is read here, so it can appear complete.
    const all = Array.from({ length: doc.pages }, (_, i) => i + 1), reading = tool === 'read';
    let at = 1; if (reading) try { at = Math.min(doc.pages, Math.max(1, +localStorage.getItem('pdftools.read.' + doc.name + '.' + doc.size) || 1)); } catch { /* storage unavailable */ }
    const draw = async () => { for (const n of [at, at + 1]) if (n <= doc.pages) pics.push({ n, canvas: (await renderPage(doc.pdf, n, { width: Math.min(window.innerWidth, 1000) * Math.min(2, window.devicePixelRatio || 1), maxPixels: 4e6, hideForms: !reading })).canvas }); };
    await Promise.race([Promise.all([draw().catch(() => {}), reading && doc.pdf.getOutline().then((o) => { doc.outline = o || []; }).catch(() => {}), ...all.map(async (n) => { const pg = await doc.pdf.getPage(n); if (!reading) doc.annos[n] = await pg.getAnnotations(); })]), new Promise((k) => setTimeout(k, 6000))]);
  }
  if (mine === prep) ready = { file, doc, pics };
}
// The PDF you are working on is remembered while you move between tools, so you never have to add it twice.
let current = null;
export function rememberPdf(file) { current = file; }
export function forgetPdf() { current = null; }
// The app registers its tools here so a finished file can be passed straight to another tool.
// Set by the account module: saves a finished file to the signed-in account.
let saver = null;
export function setSaver(fn) { saver = fn; }
export const saveToAccount = (r, toolId, b) => (saver ? saver(r, toolId, b) : null);
export const canShare = (blob, name) => { try { return !!navigator.canShare?.({ files: [new File([blob], name, { type: blob.type })] }); } catch { return false; } };
export async function shareFile(blob, name) { window.dispatchEvent(new CustomEvent('pdfmoosie:used')); try { await navigator.share({ files: [new File([blob], name, { type: blob.type })], title: name }); } catch (e) { if (e?.name !== 'AbortError') toast(new UserError('This file could not be shared from this browser. Download it instead.')); } }

// Prints a PDF by drawing its pages, so it works the same in every browser.
export async function printPdf(bytes, password) {
  window.dispatchEvent(new CustomEvent('pdfmoosie:used'));
  const note = el('div', { class: 'toast info', text: 'Preparing pages to print…' }); let host = null; (document.getElementById('toasts') || document.body).append(note);
  try {
    const pdf = await openPdfjs(bytes, password); const max = 150, n = Math.min(max, pdf.numPages);
    if (pdf.numPages > max) toast(`Printing the first ${max} pages. For the whole file, download it and print from your PDF app.`, 'info');
    host = el('div', { id: 'print-host' });
    for (let i = 1; i <= n; i++) {
      note.textContent = `Preparing page ${i} of ${n} to print…`;
      const page = await pdf.getPage(i); const v = page.getViewport({ scale: 150 / 72 }); const c = el('canvas'); c.width = Math.floor(v.width); c.height = Math.floor(v.height); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
      await page.render({ canvasContext: g, viewport: v, intent: 'print' }).promise;
      const blob = await canvasBlob(c, 'image/jpeg', 0.92); c.width = 0; const img = el('img', { alt: 'Page ' + i }); img.src = URL.createObjectURL(blob); await img.decode().catch(() => {}); host.append(el('div', { class: 'print-page' }, img));
    }
    document.body.append(host); note.remove(); window.print();
  } catch { toast(new UserError('The pages could not be prepared for printing.')); }
  setTimeout(() => { note.remove(); if (host) { [...host.querySelectorAll('img')].forEach((i) => URL.revokeObjectURL(i.src)); host.remove(); } }, 1500);
}

let nextTools = [];
export function setNextTools(list) { nextTools = list; }

/* ---------- Shared UI blocks ---------- */
export function dropzone({ accept, multiple, onFiles, label, extra }) {
  if (!licensed()) return el('div', { class: 'notice', text: 'This copy of PDFMoosie is not licensed to run on this domain.' });
  const input = el('input', { type: 'file', accept, multiple, hidden: true, onchange: () => { const f = [...input.files]; input.value = ''; if (f.length) onFiles(f); } });
  const zone = el('div', { class: 'dropzone', tabIndex: 0, role: 'button' },
    input, el('div', { class: 'dz-icon' }, icon('upload', 28)),
    el('div', { class: 'dz-title', text: label }),
    el('div', { class: 'dz-sub', text: 'or drop ' + (multiple ? 'files' : 'a file') + ' here' }),
    extra || null,
    el('div', { class: 'dz-private' }, icon('shield-check', 14), el('span', { text: 'Files stay on your device. Nothing is uploaded.' })));
  zone.addEventListener('click', (e) => { if (!e.target.closest('.btn')) input.click(); });
  zone.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } });
  bindDrop(zone, onFiles);
  if (pending) { const f = pending; pending = null; queueMicrotask(() => onFiles(Array.isArray(f) ? (multiple ? f : f.slice(0, 1)) : [f])); }
  return zone;
}
export function bindDrop(node, onFiles) {
  node.addEventListener('dragover', (e) => { e.preventDefault(); node.classList.add('over'); });
  node.addEventListener('dragleave', () => node.classList.remove('over'));
  node.addEventListener('drop', (e) => { e.preventDefault(); node.classList.remove('over'); const f = [...(e.dataTransfer?.files || [])]; if (f.length) onFiles(f); });
}

export function progressView(label = 'Working…') {
  const bar = el('div', { class: 'bar' }, el('div', { class: 'bar-fill' }));
  const text = el('div', { class: 'progress-text', text: label });
  const node = el('div', { class: 'progress', role: 'status', 'aria-live': 'polite' }, el('div', { class: 'spinner' }), text, bar);
  return { node, set(frac, msg) { if (frac != null) bar.firstChild.style.width = Math.round(Math.min(1, Math.max(0, frac)) * 100) + '%'; if (msg) text.textContent = msg; } };
}

// Compress tools: show each file's size before and after with its saving, and a summary bar under the heading.
// How many bytes the compress tools have saved in this browser, for the line on the signed-in home. Only the number is kept.
const SAVED = 'pdfmoosie.trimmed';
export function savedBytes() { try { return Math.max(0, +localStorage.getItem(SAVED) || 0); } catch { return 0; } }
export function addSaved(n) { if (n > 0) try { localStorage.setItem(SAVED, String(savedBytes() + Math.round(n))); } catch { /* storage unavailable */ } }
export function savingRows(view, results, { bar = true } = {}) {
  const rows = [...view.querySelectorAll('.result-row')]; let a = 0, b = 0;
  results.forEach((r, i) => { const row = rows[i]; if (!row || !r.src) return; a += r.src.size; b += r.blob.size; const p = Math.round((1 - r.blob.size / r.src.size) * 100);
    row.querySelector('.result-meta .muted').textContent = `${fmtSize(r.src.size)} → ${fmtSize(r.blob.size)}`;
    if (!row.querySelector('.save-badge')) row.querySelector('.result-meta').after(el('span', { class: 'save-badge' + (p > 0 ? '' : ' none'), text: p > 0 ? `−${p}%` : '0%' })); });
  addSaved(a - b);
  if (!bar || !a) return;
  const p = Math.max(0, Math.round((1 - b / a) * 100)), w = Math.max(3, Math.min(100, Math.round((b / a) * 100)));
  view.querySelector('.done-head').after(el('div', { class: 'save-sum' },
    el('div', { class: 'save-col' }, el('span', { class: 'muted', text: 'Before' }), el('b', { text: fmtSize(a) })),
    el('div', { class: 'save-mid' }, el('div', { class: 'save-track' }, (() => { const f = el('div', { class: 'save-fill' }); f.style.width = w + '%'; return f; })()), el('span', { class: 'save-pct', text: p > 0 ? `${p}% smaller` : 'Already well optimized' })),
    el('div', { class: 'save-col' }, el('span', { class: 'muted', text: 'After' }), el('b', { text: fmtSize(b) }))));
}
export function resultsView(results, { note, onReset, zipName }) {
  const list = el('div', { class: 'results' });
  const toolId = routeOf().id;
  // A tool counts as used the moment it produces a result, however the person then keeps it (download, share, print or save to the account).
  if (results.length) window.dispatchEvent(new CustomEvent('pdfmoosie:used'));
  const cameFrom = current; let chain = Promise.resolve();
  for (const r of results) {
    chain = chain.then(() => recentAdd(r.name, r.blob, toolId, cameFrom));
    const isPdf = /\.pdf$/i.test(r.name);
    list.append(el('div', { class: 'result-row' },
      el('div', { class: 'result-icon' }, icon('file', 20)),
      el('div', { class: 'result-meta' }, el('div', { class: 'result-name' }, document.createTextNode(r.name)), el('div', { class: 'muted', text: fmtSize(r.blob.size) })),
      el('div', { class: 'result-actions' },
        btn('', { class: 'icon ghost rename', icon: 'pencil', title: 'Rename', onclick: async (e) => { const row = e.currentTarget.closest('.result-row'), old = r.name, name = await askName(old); if (!name) return;
          r.name = name; row.querySelector('.result-name').textContent = name; const hit = (await recentList()).find((x) => x.name === old && x.size === r.blob.size); if (hit) await recentRename(hit.id, name); } }),
        saver ? btn('', { class: 'icon ghost save-acct', icon: 'cloud-upload', title: 'Save to my account', onclick: (e) => saver(r, toolId, e.currentTarget) }) : null,
        canShare(r.blob, r.name) ? btn('', { class: 'icon ghost', icon: 'share-2', title: 'Share', onclick: () => shareFile(r.blob, r.name) }) : null,
        isPdf ? btn('', { class: 'icon ghost', icon: 'printer', title: 'Print', onclick: async () => printPdf(new Uint8Array(await r.blob.arrayBuffer())) }) : null,
        btn('Download', { class: 'primary dl', icon: 'download', onclick: () => download(r.blob, r.name) }))));
  }
  const head = el('div', { class: 'done-head' }, el('div', { class: 'done-check' }, icon('check', 22)),
    el('div', {}, el('h2', { text: results.length > 1 ? `${results.length} files are ready` : 'Your file is ready' }), note ? el('p', { class: 'muted', text: note }) : null));
  const foot = el('div', { class: 'row gap' });
  if (results.length > 1) foot.append(btn('Download all (.zip)', { class: 'primary dl-all', icon: 'download', onclick: async () => download(await zipFiles(results), zipName || 'files.zip') }));
  const pdfs = results.filter((r) => /\.pdf$/i.test(r.name));
  if (pdfs.length === 1) rememberPdf(new File([pdfs[0].blob], pdfs[0].name, { type: 'application/pdf' })); // the finished file becomes the one you carry on with
  if (pdfs.length === 1 && nextTools.length) {
    const pick = select([['', 'Continue with another tool…'], ...nextTools.filter((t) => t.id !== toolId).map((t) => [t.id, t.name])], '');
    pick.classList.add('next-tool'); pick.setAttribute('aria-label', 'Continue with another tool');
    pick.addEventListener('change', () => { if (!pick.value) return; setPending(new File([pdfs[0].blob], pdfs[0].name, { type: 'application/pdf' })); location.hash = '#/' + pick.value; });
    foot.append(pick);
  }
  foot.append(btn('Start over', { class: 'ghost reset', onclick: onReset }));
  const facts = el('ul', { class: 'done-facts' }), fact = (ok, text) => el('li', { class: ok ? '' : 'warn' }, icon(ok ? 'circle-check' : 'circle-alert', 18), el('span', { text })), node = el('div', { class: 'done' }, head, list, results.length ? facts : null, foot);
  // The new files are opened once more, so a damaged file is noticed here and not by the person who receives it.
  if (pdfs.length) { const row = fact(true, 'Checking your file…'); facts.append(row); (async () => { let pages = 0, locked = 0, bad = 0, big = 0; for (const r of pdfs.slice(0, 40)) { if (r.blob.size > 8e7) { big++; continue; } try { const d = await openPdfjs(new Uint8Array(await r.blob.arrayBuffer())); if (d.numPages) { await d.getPage(d.numPages); pages += d.numPages; } else bad++; d.loadingTask?.destroy?.(); } catch (e) { if (e?.name === 'PasswordException') locked++; else bad++; } }
    row.replaceWith(bad ? fact(false, 'Something looks wrong with this file. Open it and check it before you send it.') : big === pdfs.length ? fact(true, 'This file is too big to check here. Open it once before you send it.') : locked ? fact(true, 'Checked: it opens with the password you set.') : fact(true, pdfs.length > 1 ? `Checked: all ${pdfs.length} files open, ${pages} pages in total.` : pages === 1 ? 'Checked: it opens, 1 page.' : `Checked: it opens, all ${pages} pages are there.`)); })().catch(() => row.remove()); }
  { const most = Math.max(0, ...results.map((r) => r.blob.size)); if (results.length === 1) facts.append(most <= 18e6 ? fact(true, 'Small enough to email.') : fact(false, 'Too big for most email. Compress PDF can make it smaller.')); if (results.length) facts.append(fact(true, 'Nothing was uploaded, and your original is unchanged.')); }
  window.dispatchEvent(new CustomEvent('pdfmoosie:finish', { detail: node }));
  return node;
}

const isPicture = (f) => /^image\//.test(f.type) || /\.(jpe?g|png|webp|gif|bmp|heic|heif|avif|tiff?)$/i.test(f.name);
// One picture as a one-page PDF, at a size that prints well.
async function pictureToPdf(file) {
  const { decodeImage } = await import('./tools.js'); let im; try { im = await decodeImage(file); } catch { throw new UserError(`"${file.name}" could not be read as a picture.`); }
  const k = Math.min(1, 3000 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
  const doc = await PDFLib.PDFDocument.create(), pic = await doc.embedJpg(await blobBytes(await canvasBlob(c, 'image/jpeg', 0.92))), land = c.width > c.height, W = land ? 792 : 612, H = land ? 612 : 792, z = Math.min((W - 48) / c.width, (H - 48) / c.height), p = doc.addPage([c.width * z, c.height * z]);
  p.drawImage(pic, { x: 0, y: 0, width: c.width * z, height: c.height * z }); return new File([await doc.save()], baseName(file.name) + '.pdf', { type: 'application/pdf' });
}

// Generic "pick files, set options, run, download" workspace used by most tools.
export function fileTool(root, cfg) {
  const st = { files: [], options: null };
  const body = el('div', { class: 'tool-body' });
  root.append(body);
  const kind = cfg.kind || 'pdf'; body.pagesHere = () => (st.files.length && st.files.every((f) => f.pages) ? Math.min(...st.files.map((f) => f.pages)) : 0);
  const accept = cfg.accept || 'application/pdf,.pdf,.docx,.xlsx,.xls' + (cfg.pictures ? ',image/*,.heic,.heif' : '');
  const morePicker = el('input', { type: 'file', accept, multiple: true, hidden: true, onchange: () => { const f = [...morePicker.files]; morePicker.value = ''; add(f); } });

  const sameFile = (a, b) => a.name === b.name && a.size === b.size && a.lastModified === b.lastModified;
  async function add(list, again = false) {
    if (!cfg.multiple) list = list.slice(0, 1);
    // The same file is not taken twice by accident; it can still be added again on purpose.
    else if (again !== true) {
      const fresh = [], twice = []; for (const f of list) (st.files.some((x) => sameFile(x.file, f)) || fresh.some((x) => sameFile(x, f)) ? twice : fresh).push(f);
      if (twice.length) toast(twice.length === 1 ? `"${twice[0].name}" is already in the list, so it was not added again.` : `${twice.length} files are already in the list, so they were not added again.`, 'info', ['Add again', () => { if (body.isConnected && st.files.length) add(twice, true); }]);
      list = fresh; if (!list.length) return;
    }
    const prog = progressView('Reading…');
    body.replaceChildren(prog.node);
    const loaded = [];
    for (const f of list) { try { // one file that cannot be opened does not take the others with it
        if (kind === 'any') { loaded.push({ file: f, name: f.name, size: f.size }); continue; }
        if (kind === 'pdf') { const d = await readPdf(cfg.pictures && isPicture(f) ? await pictureToPdf(f) : f); if (d.xfa && !cfg.adobe) throw new UserError(XFA_ONLY(d.name)); loaded.push(d); }
        else if (kind === 'office') { if (!/\.(docx|pptx|xlsx|docm|pptm|xlsm)$/i.test(f.name)) throw new UserError(`"${f.name}" is not a Word, PowerPoint or Excel file.`); loaded.push({ file: f, name: f.name, size: f.size }); }
        else if (/^image\//.test(f.type) || /\.(jpe?g|png|webp|gif|bmp|heic|heif|avif|tiff?)$/i.test(f.name)) loaded.push({ file: f, name: f.name, size: f.size });
        else throw new UserError(`"${f.name}" is not an image.`);
      } catch (e) { toast(e); } }
    try {
      if (!loaded.length) { if (!st.files.length) forgetPdf(); } else if (!cfg.multiple) { st.files = loaded; st.options = null; } else st.files.push(...loaded);
      if (kind === 'pdf' && loaded.length) rememberPdf(loaded[loaded.length - 1].file);
    } catch (e) { forgetPdf(); toast(e); }
    render();
  }
  function reset() { st.files = []; st.options = null; forgetPdf(); render(); }

  // Some tools show what they found in a file straight away, under its name. One file is read at a time, and each only once.
  let reading = Promise.resolve();
  function about(f) {
    if (!cfg.details) return null; const spot = el('div', { class: 'file-about' }, el('p', { class: 'muted', text: 'Looking inside…' }));
    f.about ||= (reading = reading.then(() => cfg.details(f)).catch(() => null)); f.about.then((node) => { if (node) spot.replaceChildren(node); else spot.remove(); }); return spot;
  }

  function fileRow(f, i) {
    const thumb = el('div', { class: 'thumb' });
    if (kind === 'pdf') renderPage(f.pdf, 1, { width: 96 }).then((r) => thumb.append(r.canvas)).catch(() => {});
    else if (kind === 'any') thumb.append(icon('file', 28));
    else if (kind === 'office') thumb.append(icon(/\.xls/i.test(f.name) ? 'sheet' : /\.ppt/i.test(f.name) ? 'presentation' : 'file-type', 28));
    else { const img = el('img', { alt: '' }); img.src = URL.createObjectURL(f.file); img.onload = () => URL.revokeObjectURL(img.src); img.onerror = () => { URL.revokeObjectURL(img.src); img.replaceWith(icon('image', 28)); }; thumb.append(img); }
    return el('div', { class: 'file-row', 'data-i': i },
      cfg.multiple ? el('div', { class: 'grip', title: 'Drag to reorder' }, icon('grip-vertical', 18)) : null,
      thumb,
      el('div', { class: 'file-meta' }, el('div', { class: 'file-name', text: f.name }),
        el('div', { class: 'muted', text: fmtSize(f.size) + (f.pages ? ` · ${f.pages} page${f.pages === 1 ? '' : 's'}` : '') }), about(f)),
      btn('', { class: 'icon ghost', icon: 'x', title: 'Remove ' + f.name, onclick: () => { st.files.splice(st.files.indexOf(f), 1); if (!st.files.length) { st.options = null; forgetPdf(); } render(); } }));
  }

  function render() {
    if (!st.files.length) {
      body.replaceChildren(dropzone({ accept, multiple: cfg.multiple, onFiles: add, label: cfg.pickLabel || (cfg.multiple ? 'Select PDFs' : 'Select a PDF'), extra: cfg.dropExtra?.(add) }));
      return;
    }
    const list = el('div', { class: 'file-list' }, st.files.map(fileRow));
    if (cfg.multiple && window.Sortable) {
      window.Sortable.create(list, { handle: '.grip', animation: 150, onEnd: (e) => { const [m] = st.files.splice(e.oldIndex, 1); st.files.splice(e.newIndex, 0, m); } });
    }
    if (cfg.options && !st.options) st.options = cfg.options(st.files);
    const go = btn(cfg.action || 'Process', { class: 'primary big run', onclick: run });
    const panel = el('div', { class: 'panel' }, list,
      cfg.multiple ? el('div', { class: 'row' }, morePicker, btn('Add more files', { class: 'ghost', icon: 'plus', onclick: () => morePicker.click() })) : null,
      st.options ? el('div', { class: 'options' }, st.options) : null,
      el('div', { class: 'row gap end' }, btn('Start over', { class: 'ghost big', onclick: reset }), go));
    bindDrop(panel, add);
    body.replaceChildren(panel);
  }

  async function run() {
    if (cfg.min && st.files.length < cfg.min) return toast(new UserError(`Add at least ${cfg.min} files.`));
    const prog = progressView();
    const panel = body.firstChild;
    body.replaceChildren(prog.node);
    try {
      const out = await cfg.run(st.files, prog.set);
      const results = Array.isArray(out) ? out : out.results;
      const view = resultsView(results, { note: out.note, onReset: reset, zipName: out.zipName }); body.replaceChildren(view); out.decorate?.(view, results); // a tool can add its own parts, such as a before and after view
    } catch (e) {
      body.replaceChildren(panel);
      toast(e);
    }
  }
  render();
  return { add };
}
