// Moosie Scanner: the camera finds the page by itself, flattens it, takes the shadows away and makes a PDF. Everything happens on this device.
import { el, btn, icon, toast, UserError, dropzone, progressView, resultsView, canvasBlob, blobBytes, saveDoc, PDFLib, canEncode, ocrWorker, select, field, askName, modal, t } from './core.js';
import { decodeImage } from './tools.js';
import { snap, buzz } from './feel.js';

const { StandardFonts } = PDFLib;
let css; const loadCss = () => css || (css = new Promise((done) => { const l = el('link', { rel: 'stylesheet', href: 'style/scan.css' }); l.onload = l.onerror = done; document.head.append(l); }));
let hand = null, turn = 0; const waiting = new Map();
async function ask(m, move = []) { // the page finder, in its own thread when the browser allows it
  if (hand === null) try { hand = new Worker(new URL('./pageworker.js', import.meta.url), { type: 'module' }); hand.onmessage = (e) => { const w = waiting.get(e.data.id); waiting.delete(e.data.id); e.data.bad ? w?.[1](new Error(e.data.bad)) : w?.[0](e.data.out); }; hand.onerror = () => { hand = false; for (const w of waiting.values()) w[1](new Error('worker')); waiting.clear(); }; } catch { hand = false; }
  if (!hand) return (await import('./pageworker.js')).work(m);
  return new Promise((ok, no) => { const id = ++turn; waiting.set(id, [ok, no]); hand.postMessage({ ...m, id }, move); });
}
const surface = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
const pixels = (src, w, h, long) => { const k = Math.min(1, long / Math.max(w, h)), c = surface(w * k, h * k), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(src, 0, 0, c.width, c.height); const d = g.getImageData(0, 0, c.width, c.height); c.width = 0; return { data: d.data, width: d.width, height: d.height }; };
const call = (op, img, more) => ask({ op, img, ...more }, [img.data.buffer]);
const WHOLE = [[0, 0], [1, 0], [1, 1], [0, 1]];
export const LOOKS = [['clean', 'Clean'], ['photo', 'Original'], ['grey', 'Grey'], ['bw', 'Black and white']];
let kept = []; // pages not saved yet stay here while the app is open

async function findIn(bmp, want) { try { const r = await call('find', pixels(bmp, bmp.width, bmp.height, 260), { want }); return r ? await call('sharpen', pixels(bmp, bmp.width, bmp.height, 1000), { quad: r.quad }) : null; } catch { return null; } }
// One photo becomes one page. guide: where the card frame was on the screen, used when the card itself could not be made out.
async function addPhoto(src, kind, guide) {
  const w = src.videoWidth || src.width, h = src.videoHeight || src.height, k = Math.min(1, 4000 / Math.max(w, h)), c = surface(w * k, h * k), g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(src, 0, 0, c.width, c.height);
  const quad = await findIn(c, kind === 'card' ? 'card' : ''), p = { photo: await canvasBlob(c, 'image/jpeg', 0.92), w: c.width, h: c.height, quad: quad || guide || WHOLE, found: !!quad, look: kind === 'card' || !(quad || guide) ? 'photo' : 'clean', rot: 0, kind }; c.width = 0; return p;
}
const inset = (q, d) => { const x = q.reduce((s, c) => s + c[0], 0) / 4, y = q.reduce((s, c) => s + c[1], 0) / 4; return q.map((c) => [c[0] + (x - c[0]) * d * 2, c[1] + (y - c[1]) * d * 2]); }; // a hair inside the edge, so no strip of the table shows
async function makePage(p, max) { // the finished page as a picture
  const bmp = await createImageBitmap(p.photo), r = await call('page', pixels(bmp, bmp.width, bmp.height, Math.min(4000, max * 1.7)), { quad: p.found ? inset(p.quad, p.kind === 'card' ? 0.002 : 0.005) : p.quad, look: p.look, max }); bmp.close?.(); const c = surface(r.img.width, r.img.height); c.getContext('2d').putImageData(new ImageData(r.img.data, r.img.width, r.img.height), 0, 0); p.paper = r.name;
  if (!p.rot) return c; const side = p.rot % 180 !== 0, o = surface(side ? c.height : c.width, side ? c.width : c.height), g = o.getContext('2d'); g.translate(o.width / 2, o.height / 2); g.rotate(p.rot * Math.PI / 180); g.drawImage(c, -c.width / 2, -c.height / 2); c.width = 0; return o;
}

/* ----- the camera ----- */
function camera({ mode, onPage, onClose, count }) {
  const video = el('video', { playsInline: true, muted: true, autoplay: true, 'aria-hidden': 'true' }), line = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), shape = document.createElementNS('http://www.w3.org/2000/svg', 'polygon'); line.append(shape); line.classList.add('sc-line'); line.setAttribute('aria-hidden', 'true'); video.setAttribute('playsinline', '');
  const say = el('div', { class: 'sc-say', role: 'status' }), frame = el('div', { class: 'sc-card' }), flash = el('div', { class: 'sc-flash' }), stage = el('div', { class: 'sc-stage' }, video, line, frame, flash, say);
  let auto = true, stream = null, live = true, busy = false, steady = 0, last = null, shown = null, waitFor = null, box = { k: 1, x: 0, y: 0 }, taken = 0;
  const words = (s) => { if (say.dataset.s !== s) { say.dataset.s = s; say.replaceChildren(document.createTextNode(t(s))); } };
  const shutter = el('button', { type: 'button', class: 'sc-shot', 'aria-label': t('Take the picture'), onclick: () => take() }, el('i')), done = el('button', { type: 'button', class: 'sc-done', onclick: () => close() }), autoB = el('button', { type: 'button', class: 'sc-chip', 'aria-pressed': 'true', text: 'Auto', onclick: () => { auto = !auto; autoB.setAttribute('aria-pressed', auto); steady = 0; } });
  const torch = el('button', { type: 'button', class: 'sc-chip', hidden: true, 'aria-pressed': 'false', text: 'Light', onclick: async () => { const on = torch.getAttribute('aria-pressed') !== 'true'; try { await stream.getVideoTracks()[0].applyConstraints({ advanced: [{ torch: on }] }); torch.setAttribute('aria-pressed', on); } catch { torch.hidden = true; } } });
  const modes = ['doc', 'card'].map((m) => el('button', { type: 'button', class: 'sc-mode', 'aria-pressed': String(m === mode), text: m === 'doc' ? 'Document' : 'ID card', onclick: () => { mode = m; modes.forEach((b, i) => b.setAttribute('aria-pressed', String(['doc', 'card'][i] === m))); taken = 0; steady = 0; last = null; dress(); } }));
  const node = el('div', { class: 'scanner', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('Scan with the camera') }, el('div', { class: 'sc-top' }, el('button', { type: 'button', class: 'sc-x', 'aria-label': t('Close the camera'), onclick: () => close() }, icon('x', 24)), el('div', { class: 'sc-chips' }, torch, autoB)), stage, el('div', { class: 'sc-foot' }, el('div', { class: 'sc-modes' }, modes), el('div', { class: 'sc-row' }, el('span', { class: 'sc-gap' }), shutter, done)));
  const dress = () => { node.dataset.mode = mode; const n = count(); done.replaceChildren(document.createTextNode(n ? `${t('Done')} (${n})` : t('Done'))); done.disabled = !n; words(mode === 'card' ? (taken % 2 ? 'Now turn the card over' : 'Fit the front of the card in the frame') : n ? 'Ready for the next page' : 'Point at the page'); };
  const fit = () => { const W = stage.clientWidth, H = stage.clientHeight, vw = video.videoWidth || 1, vh = video.videoHeight || 1, k = Math.max(W / vw, H / vh); box = { k, x: (W - vw * k) / 2, y: (H - vh * k) / 2, vw, vh }; line.setAttribute('viewBox', `0 0 ${W} ${H}`); };
  const toScreen = (q) => q.map((p) => [p[0] * box.vw * box.k + box.x, p[1] * box.vh * box.k + box.y]);
  const guide = () => { const s = stage.getBoundingClientRect(), f = frame.getBoundingClientRect(), at = (x, y) => [(x - s.left - box.x) / (box.vw * box.k), (y - s.top - box.y) / (box.vh * box.k)]; return [at(f.left, f.top), at(f.right, f.top), at(f.right, f.bottom), at(f.left, f.bottom)].map((p) => p.map((v) => Math.max(0, Math.min(1, v)))); };
  async function look() { if (!live) return; if (!busy && video.videoWidth && !document.hidden) { fit(); try { const r = await call('find', pixels(video, video.videoWidth, video.videoHeight, 260), { want: mode === 'card' ? 'card' : '' }); if (live && !busy) judge(r); } catch { /* the next look tries again */ } } setTimeout(look, 110); }
  function judge(r) {
    const move = r && last ? Math.max(...r.quad.map((p, i) => Math.hypot(p[0] - last[i][0], p[1] - last[i][1]))) : 1; if (!r) { last = null; steady = Math.max(0, steady - 2); shape.removeAttribute('points'); shown = null; if (waitFor) { waitFor.gone++; if (waitFor.gone > 3) waitFor = null; } if (!waitFor && steady === 0) dress(); }
    else { shown = shown && move < 0.08 ? shown.map((p, i) => [p[0] * 0.45 + r.quad[i][0] * 0.55, p[1] * 0.45 + r.quad[i][1] * 0.55]) : r.quad; shape.setAttribute('points', toScreen(shown).map((p) => p.join()).join(' ')); steady = move < 0.014 ? steady + 1 : 0; last = r.quad;
      if (waitFor) { const far = Math.max(...r.quad.map((p, i) => Math.hypot(p[0] - waitFor.quad[i][0], p[1] - waitFor.quad[i][1]))); if (far > 0.07) waitFor = null; else { steady = 0; return; } }
      if (steady) words('Hold still'); else words('Found it'); }
    const part = auto ? Math.min(1, steady / 7) : 0; shutter.style.setProperty('--p', part); node.classList.toggle('steady', steady > 2); if (part >= 1) take();
  }
  async function take() {
    if (busy || !video.videoWidth) return; busy = true; flash.classList.add('on'); setTimeout(() => flash.classList.remove('on'), 160); snap();
    try { fit(); const track = stream.getVideoTracks()[0]; let src = video, still = null; if (window.ImageCapture && Math.max(video.videoWidth, video.videoHeight) < 2400) try { still = await createImageBitmap(await Promise.race([new ImageCapture(track).takePhoto(), new Promise((_, no) => setTimeout(no, 2500))])); if (still.width * still.height > video.videoWidth * video.videoHeight && Math.abs(still.width / still.height - video.videoWidth / video.videoHeight) < 0.5) src = still; } catch { /* use the live picture */ }
      const p = await addPhoto(src, mode, mode === 'card' && src === video ? guide() : null); still?.close?.(); waitFor = { quad: p.found ? p.quad : last || WHOLE, gone: 0 }; taken++; onPage(p); buzz(8); } catch (e) { toast(e); }
    steady = 0; shutter.style.setProperty('--p', 0); busy = false; if (live) dress();
  }
  function close() { if (!live) return; live = false; stream?.getTracks().forEach((x) => x.stop()); removeEventListener('popstate', close); removeEventListener('hashchange', close); document.removeEventListener('keydown', key); document.documentElement.classList.remove('scanning'); node.remove(); onClose(); }
  const key = (e) => { if (e.key === 'Escape') close(); else if (e.key === ' ' && e.target === document.body) take(); };
  return { async open() {
    const from = location.href;
    if (!navigator.mediaDevices?.getUserMedia) throw new UserError('This browser does not let websites use the camera here. Take photos instead and add them.');
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 3840 }, height: { ideal: 2160 } } }); } catch (e) { throw new UserError(e?.name === 'NotAllowedError' ? 'The camera is blocked for this site. Allow it in your browser settings, or add photos instead.' : 'No camera could be opened. Add photos instead.'); }
    if (location.href !== from) { stream.getTracks().forEach((x) => x.stop()); return; } // the person left while the camera was starting
    document.body.append(node); document.documentElement.classList.add('scanning'); addEventListener('popstate', close); addEventListener('hashchange', close); document.addEventListener('keydown', key); stream.getVideoTracks()[0].addEventListener('ended', close); video.srcObject = stream; try { await video.play(); } catch { /* it starts by itself */ } if (!live) return; torch.hidden = !stream.getVideoTracks()[0].getCapabilities?.().torch; dress(); shutter.focus({ preventScroll: true }); look();
  } };
}

/* ----- moving the corners by hand ----- */
async function cropSheet(p) {
  const bmp = await createImageBitmap(p.photo), k = Math.min(1, 1400 / Math.max(p.w, p.h)), cv = surface(p.w * k, p.h * k); cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height); cv.className = 'sc-photo';
  let q = p.quad.map((c) => [...c]); const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), poly = document.createElementNS('http://www.w3.org/2000/svg', 'polygon'); svg.append(poly); svg.setAttribute('viewBox', '0 0 1 1'); svg.setAttribute('preserveAspectRatio', 'none');
  const lens = el('canvas', { class: 'sc-lens', width: 220, height: 220, hidden: true, 'aria-hidden': 'true' }), names = ['Top left corner', 'Top right corner', 'Bottom right corner', 'Bottom left corner'];
  const draw = () => { poly.setAttribute('points', q.map((c) => c.join()).join(' ')); dots.forEach((d, i) => { d.style.left = q[i][0] * 100 + '%'; d.style.top = q[i][1] * 100 + '%'; }); };
  const zoom = (i) => { const g = lens.getContext('2d'), s = 55 * k * (p.w / 1000 + 0.4); g.fillStyle = '#000'; g.fillRect(0, 0, 220, 220); g.drawImage(cv, q[i][0] * cv.width - s, q[i][1] * cv.height - s, s * 2, s * 2, 0, 0, 220, 220); g.strokeStyle = '#36d6a0'; g.lineWidth = 3; g.beginPath(); for (const j of [(i + 3) % 4, (i + 1) % 4]) { g.moveTo(110, 110); g.lineTo(110 + (q[j][0] - q[i][0]) * cv.width / s * 110, 110 + (q[j][1] - q[i][1]) * cv.height / s * 110); } g.stroke(); lens.hidden = false; lens.classList.toggle('right', q[i][0] < 0.5); };
  const move = (i, x, y) => { q[i] = [Math.max(0, Math.min(1, x)), Math.max(0, Math.min(1, y))]; draw(); };
  const dots = names.map((n, i) => { const d = el('button', { type: 'button', class: 'sc-dot', 'aria-label': t(n) }); d.addEventListener('pointerdown', (e) => { e.preventDefault(); d.setPointerCapture(e.pointerId); const r = box.getBoundingClientRect(), ox = e.clientX - r.left - q[i][0] * r.width, oy = e.clientY - r.top - q[i][1] * r.height, go = (v) => { move(i, (v.clientX - r.left - ox) / r.width, (v.clientY - r.top - oy) / r.height); zoom(i); }; zoom(i); d.onpointermove = go; d.onpointerup = d.onpointercancel = () => { d.onpointermove = d.onpointerup = d.onpointercancel = null; lens.hidden = true; }; });
    d.addEventListener('keydown', (e) => { const s = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (s) { e.preventDefault(); const z = e.shiftKey ? 0.02 : 0.004; move(i, q[i][0] + s[0] * z, q[i][1] + s[1] * z); } }); return d; });
  const box = el('div', { class: 'sc-crop', style: { aspectRatio: `${p.w} / ${p.h}`, '--r': p.w / p.h } }, cv, svg, dots, lens); draw();
  const ok = await modal('Move the corners onto the page', el('div', {}, box, el('div', { class: 'row gap sc-cropbtns' }, btn('Find the page', { class: 'ghost', icon: 'sparkles', onclick: async () => { const f = await findIn(bmp, p.kind === 'card' ? 'card' : ''); if (f) { q = f; draw(); } else toast('No clear page edges in this photo. Move the corners by hand.', 'info'); } }), btn('Whole photo', { class: 'ghost', icon: 'maximize', onclick: () => { q = WHOLE.map((c) => [...c]); draw(); } }))), [{ label: 'Cancel' }, { label: 'Use this', primary: true, value: () => true }]);
  bmp.close?.(); if (!ok) return false; p.quad = q; return true;
}

/* ----- the tool ----- */
// done: used by the paperwork pack, which takes the finished PDF itself instead of showing the download page.
export function scanTool(root, { mode = 'doc', done = null, cancel = null, name = '' } = {}) {
  const body = el('div', { class: 'tool-body scan-body' }); root.append(body); const st = { pages: done ? [] : kept, at: 0, size: 'auto', words: false, cards: 'real', name: name || `${t('Scan')} ${new Date().toLocaleDateString('en-CA')}` }; if (!done) kept = st.pages;
  const openCam = async (m = mode) => { const c = camera({ mode: m, count: () => st.pages.length, onPage: (p) => { st.pages.push(p); st.at = st.pages.length - 1; }, onClose: () => { mode = m; render(); } }); try { await loadCss(); await c.open(); } catch (e) { toast(e); } };
  const addFiles = async (files) => { const prog = progressView('Finding the pages…'); body.replaceChildren(prog.node); await loadCss(); for (const [i, f] of files.entries()) { prog.set(i / files.length, f.name); try { const bmp = await decodeImage(f); st.pages.push(await addPhoto(bmp, mode)); bmp.close?.(); } catch { toast(new UserError(`"${f.name}" is not an image this browser can open.`)); } } st.at = Math.max(0, st.pages.length - 1); render(); };
  const more = el('input', { type: 'file', accept: 'image/*,.tif,.tiff,.heic,.heif', multiple: true, hidden: true, onchange: () => { const f = [...more.files]; more.value = ''; if (f.length) addFiles(f); } });
  function start() {
    body.replaceChildren(dropzone({ accept: 'image/*,.tif,.tiff,.heic,.heif', multiple: true, onFiles: addFiles, label: 'Scan a page', extra: el('div', { class: 'dz-extra sc-start' }, btn('Open the camera', { class: 'primary big', icon: 'camera', onclick: () => openCam('doc') }), btn('Scan an ID card', { class: 'ghost big', icon: 'user', onclick: () => openCam('card') }), btn('Add photos', { class: 'ghost big', icon: 'images', onclick: () => more.click() })) }), more,
      el('ul', { class: 'sc-why' }, ['Finds the page and straightens it', 'Takes shadows away', 'Both sides of an ID on one page'].map((x) => el('li', {}, icon('check', 16), el('span', { text: x })))), cancel ? el('div', { class: 'row' }, btn('Back', { class: 'ghost', icon: 'arrow-left', onclick: cancel })) : null);
  }
  const thumbs = new WeakMap(); let drawing = 0;
  async function show(host) { const p = st.pages[st.at], me = ++drawing; host.classList.add('wait'); try { const c = await makePage(p, 1300); if (me !== drawing || !host.isConnected) return; c.className = 'sc-page'; c.setAttribute('role', 'img'); c.setAttribute('aria-label', `${t('Page')} ${st.at + 1}`); host.replaceChildren(c); thumb(p); } catch (e) { if (me === drawing) toast(e); } if (me === drawing) host.classList.remove('wait'); }
  async function thumb(p) { const b = thumbs.get(p); if (!b) return; const c = await makePage(p, 240); const old = b.querySelector('canvas'); old ? old.replaceWith(c) : b.prepend(c); }
  function render() {
    if (!body.isConnected) return; if (!st.pages.length) return start(); st.at = Math.min(st.at, st.pages.length - 1); const p = st.pages[st.at], host = el('div', { class: 'sc-view' }), again = () => render();
    const looks = el('div', { class: 'sc-looks', role: 'group', 'aria-label': t('How the page looks') }, LOOKS.map(([k, n]) => el('button', { type: 'button', class: 'sc-look', 'aria-pressed': String(p.look === k), text: n, onclick: () => { p.look = k; again(); } })));
    const strip = el('div', { class: 'sc-strip' }, st.pages.map((x, i) => { const b = el('button', { type: 'button', class: 'sc-th' + (i === st.at ? ' on' : ''), 'aria-label': `${t('Page')} ${i + 1}`, onclick: () => { st.at = i; again(); } }, el('span', { text: String(i + 1) })); thumbs.set(x, b); return b; }), el('button', { type: 'button', class: 'sc-th add', 'aria-label': t('Scan another page'), onclick: () => openCam(p.kind) }, icon('plus', 24)));
    if (window.Sortable) window.Sortable.create(strip, { filter: '.add', animation: 150, delay: 180, delayOnTouchOnly: true, onMove: (e) => !e.related.classList.contains('add'), onEnd: (e) => { const [m] = st.pages.splice(e.oldIndex, 1); st.pages.splice(e.newIndex, 0, m); st.at = st.pages.indexOf(m); again(); } });
    const tools = el('div', { class: 'sc-tools' }, btn('Crop', { class: 'ghost', icon: 'crop', onclick: async () => { if (await cropSheet(p)) again(); } }), btn('Rotate', { class: 'ghost', icon: 'rotate-cw', onclick: () => { p.rot = (p.rot + 90) % 360; again(); } }), btn('Delete', { class: 'ghost', icon: 'trash-2', onclick: () => { st.pages.splice(st.at, 1); again(); } }), st.pages.length > 1 ? btn('Same look for all pages', { class: 'ghost', icon: 'copy', onclick: () => { st.pages.forEach((x) => { x.look = p.look; }); again(); toast('Every page now has this look.', 'ok'); } }) : null);
    const size = select([['auto', 'Match the paper'], ['letter', 'US Letter'], ['a4', 'A4']], st.size); size.onchange = () => { st.size = size.value; }; const cards = select([['real', 'Real card size'], ['big', 'Larger, easier to read']], st.cards); cards.onchange = () => { st.cards = cards.value; };
    const words = el('input', { type: 'checkbox', checked: st.words, onchange: () => { st.words = words.checked; } }), nm = el('button', { type: 'button', class: 'linkbtn sc-name', onclick: async () => { const n = await askName(st.name + '.pdf'); if (n) { st.name = n.replace(/\.pdf$/i, ''); nm.firstChild.data = st.name + '.pdf'; } } }, document.createTextNode(st.name + '.pdf'), icon('pencil', 14));
    body.replaceChildren(el('div', { class: 'panel sc-panel' }, host, el('div', { class: 'sc-side' }, looks, tools, strip, more, el('div', { class: 'opt-grid' }, field('Page size', size), st.pages.some((x) => x.kind === 'card') ? field('ID cards', cards) : null), el('label', { class: 'check' }, words, el('span', { text: 'Make the words searchable (takes a little longer)' })), nm,
      el('div', { class: 'row gap end sc-end' }, btn('Start over', { class: 'ghost', onclick: () => { st.pages.length = 0; done && cancel ? cancel() : render(); } }), btn('Add photos', { class: 'ghost', icon: 'images', onclick: () => more.click() }), btn(done ? 'Use this scan' : 'Save PDF', { class: 'primary big run', onclick: save })))));
    if (!p.found && !p.told) { p.told = 1; toast('No clear page edges here, so the whole photo is kept. Use Crop to set the corners.', 'info'); } show(host); st.pages.forEach((x) => x !== p && thumb(x));
  }
  async function save() {
    const view = [...body.childNodes], prog = progressView('Making your PDF…'); body.replaceChildren(prog.node); let reader = null;
    try {
      const doc = await PDFLib.PDFDocument.create(), font = st.words ? await doc.embedFont(StandardFonts.Helvetica) : null, SIZE = { letter: [612, 792], a4: [595.28, 841.89], legal: [612, 1008] }; if (st.words) { prog.set(0, 'Loading text recognition…'); reader = await ocrWorker(document.documentElement.lang === 'fr' ? 'fra+eng' : 'eng+fra'); }
      let pg = null, half = 0; const put = async (c, look, page, x, y, w, h) => { const img = await doc.embedJpg(await blobBytes(await canvasBlob(c, 'image/jpeg', look === 'bw' ? 0.6 : look === 'grey' ? 0.72 : 0.8))); page.drawImage(img, { x, y, width: w, height: h });
        if (reader) { const { data } = await reader.recognize(await canvasBlob(c, 'image/png'), {}, { text: true, blocks: true }), k = w / c.width; page.pushOperators(PDFLib.setTextRenderingMode(PDFLib.TextRenderingMode.Invisible)); for (const b of data.blocks || []) for (const q of b.paragraphs || []) for (const l of q.lines || []) for (const v of l.words || []) { const s = [...v.text].filter((ch) => canEncode(font, ch)).join(''); if (!s.trim()) continue; const bw = (v.bbox.x1 - v.bbox.x0) * k, bh = (v.bbox.y1 - v.bbox.y0) * k; page.drawText(s, { x: x + v.bbox.x0 * k, y: y + h - v.bbox.y1 * k + bh * 0.15, size: Math.max(2, Math.min(bw / font.widthOfTextAtSize(s, 1), bh * 1.6)), font }); } page.pushOperators(PDFLib.setTextRenderingMode(PDFLib.TextRenderingMode.Fill)); } };
      for (const [i, p] of st.pages.entries()) { prog.set(i / st.pages.length, `Page ${i + 1} of ${st.pages.length}`); const c = await makePage(p, p.kind === 'card' ? 1500 : 2300), r = c.height / c.width;
        if (p.kind === 'card') { const [W, H] = SIZE[st.size] || SIZE.letter; if (!pg || half > 1) { pg = doc.addPage([W, H]); half = 0; } const long = 242.65 * (st.cards === 'big' ? 1.6 : 1), w = r <= 1 ? long : long / r, h = w * r, mid = H * (half ? 0.3 : 0.7); await put(c, p.look, pg, (W - w) / 2, mid - h / 2, w, h); half++; if (st.pages[i + 1]?.kind !== 'card') half = 9; }
        else { let [W, H] = SIZE[st.size] || SIZE[p.paper] || [0, 0]; if (!W) { const k = 792 / Math.max(c.width, c.height); W = c.width * k; H = c.height * k; } else if (r < 1) [W, H] = [H, W]; const page = doc.addPage([W, H]), k = Math.min(W / c.width, H / c.height), w = c.width * k, h = c.height * k; await put(c, p.look, page, (W - w) / 2, (H - h) / 2, w, h); }
        c.width = 0; }
      const out = { name: st.name + '.pdf', blob: await saveDoc(doc) }; if (done) return done(new File([out.blob], out.name, { type: 'application/pdf' }));
      const res = resultsView([out], { note: `${st.pages.length} page${st.pages.length === 1 ? '' : 's'}, made on this device.`, onReset: () => { st.pages.length = 0; render(); } }); res.lastChild.prepend(btn('Keep editing', { class: 'ghost', onclick: () => render() })); body.replaceChildren(res);
    } catch (e) { body.replaceChildren(...view); toast(e); } finally { reader?.terminate(); }
  }
  loadCss().then(render); return { openCam };
}

// Photos added to a paperwork pack: each is found, straightened and cleaned, and they come back as one PDF.
export async function photosToPdf(files) {
  const doc = await PDFLib.PDFDocument.create(); for (const f of files) { let bmp; try { bmp = await decodeImage(f); } catch { throw new UserError(`"${f.name}" is not an image this browser can open.`); } const p = await addPhoto(bmp, 'doc'); bmp.close?.(); const c = await makePage(p, 2300), img = await doc.embedJpg(await blobBytes(await canvasBlob(c, 'image/jpeg', 0.8))), k = 792 / Math.max(c.width, c.height), w = c.width * k, h = c.height * k; doc.addPage([w, h]).drawImage(img, { x: 0, y: 0, width: w, height: h }); c.width = 0; }
  return { blob: await saveDoc(doc), pages: files.length };
}
