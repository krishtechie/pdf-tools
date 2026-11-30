// Visual editor: add text, images, signatures, drawings and cover-up boxes.
// In "redact" mode it draws black boxes and rebuilds those pages as images so the content underneath is truly gone.
import { PDFLib, UserError, el, btn, icon, select, toast, modal, dropzone, pdfjs, readPdf, libLoad, saveDoc, renderPage, canvasBlob, blobBytes,
  pageView, viewToPdf, hexRgb, canEncode, baseName, progressView, resultsView } from './core.js';

const FONTS = {
  Helvetica: { css: 'Helvetica, Arial, "Liberation Sans", sans-serif', base: 0.9465, std: ['Helvetica', 'HelveticaBold'] },
  Times: { css: '"Times New Roman", Times, "Liberation Serif", serif', base: 0.9375, std: ['TimesRoman', 'TimesRomanBold'] },
  Courier: { css: '"Courier New", Courier, "Liberation Mono", monospace', base: 0.8665, std: ['Courier', 'CourierBold'] },
};
const LH = 1.2, PADV = 2;

export function editor(root, { mode = 'edit', startSign = false } = {}) {
  const redact = mode === 'redact';
  const body = el('div', { class: 'tool-body' });
  root.append(body);
  const st = { f: null, scale: 1, pages: [], items: [], sel: null, tool: redact ? 'redact' : startSign ? 'select' : 'edittext', font: 'Helvetica', size: 14, bold: false, color: '#111827', stroke: 2.5 };
  let stage, toolBtns = {}, ui = {}, io;

  body.append(dropzone({ accept: 'application/pdf,.pdf', label: 'Select a PDF file', onFiles: async ([file]) => {
    const prog = progressView('Opening…'); body.replaceChildren(prog.node);
    try { st.f = await readPdf(file); await build(); if (startSign) addSignature(); } catch (e) { toast(e); root.replaceChildren(); editor(root, { mode, startSign }); }
  } }));

  /* ----- layout ----- */
  async function build() {
    const tools = redact ? [['select', 'mouse-pointer-2', 'Select'], ['redact', 'square', 'Redact area']]
      : [['select', 'mouse-pointer-2', 'Select'], ['edittext', 'text-cursor-input', 'Edit text'], ['text', 'type', 'Add text'], ['image', 'image', 'Image'], ['sign', 'signature', 'Sign'], ['draw', 'pencil', 'Draw'], ['whiteout', 'eraser', 'Cover up']];
    const bar = el('div', { class: 'toolbar ed-bar' });
    for (const [id, ic, label] of tools) {
      const b = btn(label, { class: 'tbtn', icon: ic, title: label, onclick: () => (id === 'image' ? addImage() : id === 'sign' ? addSignature() : setTool(id)) });
      toolBtns[id] = b; bar.append(b);
    }
    if (!redact) {
      ui.font = select(Object.keys(FONTS).map((k) => [k, k]), st.font); ui.font.title = 'Font';
      ui.size = el('input', { class: 'input', type: 'number', min: 6, max: 144, value: st.size, title: 'Text size' });
      ui.bold = btn('B', { class: 'tbtn boldbtn', title: 'Bold', onclick: () => { st.bold = !st.bold; applyProps(); } });
      ui.color = el('input', { class: 'input color', type: 'color', value: st.color, title: 'Colour' });
      for (const k of ['font', 'size', 'color']) ui[k].addEventListener('input', applyProps);
      bar.append(el('div', { class: 'ed-props' }, ui.font, ui.size, ui.bold, ui.color));
    }
    bar.append(el('div', { class: 'spacer' }),
      btn('', { class: 'icon ghost', icon: 'undo-2', title: 'Undo last addition', onclick: undo }),
      btn('', { class: 'icon ghost', icon: 'zoom-out', title: 'Zoom out', onclick: () => zoom(1 / 1.2) }),
      btn('', { class: 'icon ghost', icon: 'zoom-in', title: 'Zoom in', onclick: () => zoom(1.2) }),
      btn(redact ? 'Redact and save' : 'Save PDF', { class: 'primary run', onclick: save }));
    stage = el('div', { class: 'ed-stage' });
    const hint = el('p', { class: 'muted', text: redact
      ? 'Drag over anything you want removed. Redacted pages are rebuilt as images, so the hidden content cannot be recovered or copied.'
      : 'Edit text: tap any line on the page to change it. It is retyped in the closest standard font. Use the other tools to add text, images, a signature or drawings, and drag items to move them.' });
    body.replaceChildren(bar, hint, stage);
    let maxW = 0;
    for (let n = 1; n <= st.f.pages; n++) {
      const pg = await st.f.pdf.getPage(n); const vp = pg.getViewport({ scale: 1 });
      const p = { n, vw: vp.width, vh: vp.height, canvasBox: el('div', { class: 'ed-canvas' }), ov: el('div', { class: 'ed-ov' }), rendered: 0 };
      p.svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); p.svg.setAttribute('viewBox', `0 0 ${p.vw} ${p.vh}`); p.svg.classList.add('ed-svg');
      p.wrap = el('div', { class: 'ed-page' }, p.canvasBox, p.svg, p.ov); p.wrap._p = p;
      bindOverlay(p); st.pages.push(p); stage.append(p.wrap); maxW = Math.max(maxW, p.vw);
    }
    st.scale = Math.max(0.3, Math.min(1.6, (stage.clientWidth - 4) / maxW));
    io = new IntersectionObserver((es) => { for (const e of es) { e.target._p.visible = e.isIntersecting; if (e.isIntersecting) paint(e.target._p); } }, { rootMargin: '500px' });
    layout(); st.pages.forEach((p) => io.observe(p.wrap)); setTool(st.tool);
    document.addEventListener('keydown', onKey);
  }
  function onKey(e) {
    if (!stage.isConnected) return document.removeEventListener('keydown', onKey);
    if ((e.key === 'Delete' || e.key === 'Backspace') && st.sel && !st.sel.editing && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); remove(st.sel); }
  }
  function layout() {
    for (const p of st.pages) { p.wrap.style.width = p.vw * st.scale + 'px'; p.wrap.style.height = p.vh * st.scale + 'px'; if (p.visible) paint(p); }
    st.items.forEach(place);
  }
  async function paint(p) {
    if (p.rendered === st.scale || p.painting) return;
    p.painting = true; const s = st.scale;
    try { const r = await renderPage(st.f.pdf, p.n, { scale: s * Math.min(2, window.devicePixelRatio || 1), maxPixels: 5e6 }); p.canvasBox.replaceChildren(r.canvas); p.rendered = s; if (st.tool === 'edittext') buildHits(p); } catch { /* ignore */ }
    p.painting = false; if (p.rendered !== st.scale) paint(p);
  }
  function zoom(k) { st.scale = Math.max(0.3, Math.min(4, st.scale * k)); layout(); }
  function setTool(t) {
    st.tool = t; for (const [id, b] of Object.entries(toolBtns)) b.classList.toggle('on', id === t);
    stage.dataset.tool = t; if (t !== 'select') pick(null);
    if (t === 'edittext') st.pages.forEach((p) => { if (p.rendered) buildHits(p); });
  }
  function currentPage() {
    const mid = window.innerHeight / 2; let best = st.pages[0], d = Infinity;
    for (const p of st.pages) { const r = p.wrap.getBoundingClientRect(); const dd = Math.abs((r.top + r.bottom) / 2 - mid); if (dd < d) { d = dd; best = p; } }
    return best;
  }

  /* ----- items ----- */
  function place(it) {
    if (it.type === 'path') return;
    const s = st.scale, n = it.node;
    n.style.left = it.x * s + 'px'; n.style.top = it.y * s + 'px';
    if (it.type === 'text') { const t = it.txt; t.style.fontSize = it.size * s + 'px'; t.style.fontFamily = FONTS[it.font].css; t.style.fontWeight = it.bold ? '700' : '400'; t.style.color = it.color; t.style.padding = PADV * s + 'px'; t.style.lineHeight = LH; }
    else { n.style.width = it.w * s + 'px'; n.style.height = it.h * s + 'px'; }
  }
  function addItem(it) {
    const p = st.pages[it.page];
    if (it.type === 'path') { st.items.push(it); return it; }
    if (it.type === 'cover') { it.node = el('div', { class: 'item cover', style: { background: it.color } }); p.ov.append(it.node); st.items.push(it); place(it); return it; }
    it.node = el('div', { class: 'item ' + it.type });
    if (it.type === 'text') { it.txt = el('div', { class: 'txt', spellcheck: false }); it.txt.textContent = it.text || ''; it.node.append(it.txt); }
    if (it.type === 'image') it.node.append(el('img', { src: it.url, alt: '', draggable: false }));
    it.node.append(el('button', { type: 'button', class: 'del', title: 'Delete', 'aria-label': 'Delete' }, icon('x', 12)));
    if (it.type !== 'text') it.node.append(el('div', { class: 'handle' }));
    bindItem(it); p.ov.append(it.node); st.items.push(it); place(it); return it;
  }
  function remove(it) {
    const i = st.items.indexOf(it); if (i >= 0) st.items.splice(i, 1); (it.node || it.el)?.remove(); if (st.sel === it) st.sel = null;
    if (it.hit) it.hit.hidden = false;
    if (it.cover) remove(it.cover);
  }
  function undo() { const it = st.items[st.items.length - 1]; if (it) remove(it); }
  function pick(it) {
    if (st.sel && st.sel !== it) { st.sel.node?.classList.remove('sel'); if (st.sel.editing) endEdit(st.sel); }
    st.sel = it; if (!it) return; it.node.classList.add('sel');
    if (it.type === 'text' && ui.font) { ui.font.value = it.font; ui.size.value = it.size; ui.color.value = it.color; st.bold = it.bold; ui.bold.classList.toggle('on', it.bold); }
  }
  function applyProps() {
    st.font = ui.font.value; st.size = Math.min(144, Math.max(6, +ui.size.value || 14)); st.color = ui.color.value; ui.bold.classList.toggle('on', st.bold);
    const it = st.sel; if (it && it.type === 'text') { Object.assign(it, { font: st.font, size: st.size, color: st.color, bold: st.bold }); place(it); }
  }
  function startEdit(it) {
    it.editing = true; it.node.classList.add('editing');
    try { it.txt.contentEditable = 'plaintext-only'; } catch { it.txt.contentEditable = 'true'; }
    if (it.txt.contentEditable !== 'plaintext-only') it.txt.contentEditable = 'true';
    it.txt.focus();
    const r = document.createRange(); r.selectNodeContents(it.txt); r.collapse(false); const s = getSelection(); s.removeAllRanges(); s.addRange(r);
  }
  function endEdit(it) {
    if (!it.editing) return; it.editing = false; it.node.classList.remove('editing'); it.txt.contentEditable = 'false';
    it.text = it.txt.innerText.replace(/ /g, ' ').replace(/\n+$/, '');
    if (!it.text.trim()) { it.cover = null; remove(it); } // emptying an existing line deletes it: the cover stays
  }
  function bindItem(it) {
    const n = it.node;
    if (it.type === 'text') {
      it.txt.addEventListener('blur', () => endEdit(it));
      it.txt.addEventListener('paste', (e) => { e.preventDefault(); document.execCommand('insertText', false, (e.clipboardData || window.clipboardData).getData('text/plain')); });
      it.txt.addEventListener('keydown', (e) => { if (e.key === 'Escape') it.txt.blur(); });
    }
    n.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      if (e.target.closest('.del')) { remove(it); return; }
      if (it.editing) return;
      const was = st.sel === it; pick(it); e.preventDefault();
      const p = st.pages[it.page]; const resize = e.target.classList.contains('handle');
      const o = { x: it.x, y: it.y, w: it.w, h: it.h, sx: e.clientX, sy: e.clientY }; let moved = false;
      n.setPointerCapture(e.pointerId);
      const move = (ev) => {
        const dx = (ev.clientX - o.sx) / st.scale, dy = (ev.clientY - o.sy) / st.scale;
        if (Math.abs(dx) + Math.abs(dy) > 2 / st.scale) moved = true;
        if (resize) {
          if (it.type === 'image') { const w = Math.max(12, Math.min(p.vw - o.x, o.w + dx)); it.w = w; it.h = (w * o.h) / o.w; }
          else { it.w = Math.max(6, o.w + dx); it.h = Math.max(6, o.h + dy); }
        } else {
          const bw = it.type === 'text' ? n.offsetWidth / st.scale : it.w, bh = it.type === 'text' ? n.offsetHeight / st.scale : it.h;
          it.x = Math.max(-bw + 10, Math.min(p.vw - 10, o.x + dx)); it.y = Math.max(-bh + 10, Math.min(p.vh - 10, o.y + dy));
        }
        place(it);
      };
      const up = () => { n.removeEventListener('pointermove', move); n.removeEventListener('pointerup', up); n.removeEventListener('pointercancel', up); if (!moved && was && it.type === 'text') startEdit(it); };
      n.addEventListener('pointermove', move); n.addEventListener('pointerup', up); n.addEventListener('pointercancel', up);
    });
  }
  function bindOverlay(p) {
    const pos = (e) => { const r = p.ov.getBoundingClientRect(); return [(e.clientX - r.left) / st.scale, (e.clientY - r.top) / st.scale]; };
    p.ov.addEventListener('pointerdown', (e) => {
      if (e.target !== p.ov || e.button > 0) return;
      const [x, y] = pos(e); const t = st.tool; const page = st.pages.indexOf(p);
      if (st.sel) { const had = st.sel.editing; pick(null); if (had || t === 'select') return; }
      if (t === 'text') {
        e.preventDefault();
        const it = addItem({ type: 'text', page, x: x - PADV, y: y - st.size * 0.6, text: '', font: st.font, size: st.size, bold: st.bold, color: st.color });
        pick(it); startEdit(it); return;
      }
      if (t === 'whiteout' || t === 'redact') {
        e.preventDefault(); p.ov.setPointerCapture(e.pointerId);
        const it = addItem({ type: t, page, x, y, w: 1, h: 1 });
        const move = (ev) => { const [mx, my] = pos(ev); it.x = Math.max(0, Math.min(x, mx)); it.y = Math.max(0, Math.min(y, my)); it.w = Math.min(p.vw, Math.max(x, mx)) - it.x; it.h = Math.min(p.vh, Math.max(y, my)) - it.y; place(it); };
        const up = () => { p.ov.removeEventListener('pointermove', move); p.ov.removeEventListener('pointerup', up); if (it.w < 4 || it.h < 4) remove(it); };
        p.ov.addEventListener('pointermove', move); p.ov.addEventListener('pointerup', up); return;
      }
      if (t === 'draw') {
        e.preventDefault(); p.ov.setPointerCapture(e.pointerId);
        const line = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
        const it = { type: 'path', page, pts: [[x, y]], color: st.color, width: st.stroke, el: line };
        line.setAttribute('fill', 'none'); line.setAttribute('stroke', it.color); line.setAttribute('stroke-width', it.width); line.setAttribute('stroke-linecap', 'round'); line.setAttribute('stroke-linejoin', 'round');
        p.svg.append(line);
        const move = (ev) => { const q = pos(ev); const l = it.pts[it.pts.length - 1]; if (Math.hypot(q[0] - l[0], q[1] - l[1]) < 0.8) return; it.pts.push(q); line.setAttribute('points', it.pts.map((a) => a.join(',')).join(' ')); };
        const up = () => { p.ov.removeEventListener('pointermove', move); p.ov.removeEventListener('pointerup', up); if (it.pts.length < 2) line.remove(); else addItem(it); };
        p.ov.addEventListener('pointermove', move); p.ov.addEventListener('pointerup', up);
      }
    });
  }

  /* ----- edit existing text -----
     Each line of real text on the page becomes a tap target. Editing a line covers the original with the
     page's own background colour and retypes it at the same position, size and colour. */
  async function buildHits(p) {
    if (p.hitsBuilt) return; p.hitsBuilt = true;
    try {
      const lib = await pdfjs(); const page = await st.f.pdf.getPage(p.n); const vp = page.getViewport({ scale: 1 }); const tc = await page.getTextContent();
      const lines = []; let cur = null;
      for (const it of tc.items) {
        if (!it.str || !it.str.trim()) continue;
        const m = lib.Util.transform(vp.transform, it.transform); const fh = Math.hypot(m[2], m[3]);
        if (fh < 3 || m[0] <= 0 || Math.abs(m[1]) > 0.02 * Math.abs(m[0])) { cur = null; continue; } // skip tiny or rotated text
        const r = { x: m[4], y: m[5], w: it.width, fh, str: it.str, font: it.fontName, eol: it.hasEOL };
        const gap = cur ? r.x - (cur.x + cur.w) : 0;
        if (cur && !cur.eol && cur.font === r.font && Math.abs(cur.y - r.y) < 0.3 * fh && Math.abs(cur.fh - fh) < 0.5 && gap > -0.3 * fh && gap < 1.2 * fh) {
          cur.str += (gap > 0.18 * fh && !/\s$/.test(cur.str) && !/^\s/.test(r.str) ? ' ' : '') + r.str; cur.w = r.x + r.w - cur.x; cur.eol = r.eol;
        } else { cur = r; lines.push(r); }
      }
      const host = el('div', { class: 'ed-hits' });
      for (const ln of lines) {
        let name = ''; try { name = page.commonObjs.get(ln.font)?.name || ''; } catch { /* font not resolved */ }
        const fam = (tc.styles[ln.font]?.fontFamily || '') + ' ' + name;
        ln.family = /courier|mono|consol/i.test(fam) ? 'Courier' : /times|serif|georgia|garamond|minion|roman|book|palatino|cambria/i.test(fam) && !/sans/i.test(fam) ? 'Times' : 'Helvetica';
        ln.bold = /bold|black|heavy|semibold|demi/i.test(name);
        const box = el('div', { class: 'hit', title: 'Edit this text', style: { left: ((ln.x - 1) / p.vw) * 100 + '%', top: ((ln.y - 0.9 * ln.fh) / p.vh) * 100 + '%', width: ((ln.w + 2) / p.vw) * 100 + '%', height: ((1.18 * ln.fh) / p.vh) * 100 + '%' } });
        box.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); if (st.sel) pick(null); editLine(p, ln, box); });
        host.append(box);
      }
      p.ov.prepend(host);
      if (!lines.length && p === currentPage() && !st.warnedNoText) { st.warnedNoText = true; toast('This page has no text to edit. It may be a scan or an image. You can still add new text on top.', 'info'); }
    } catch { p.hitsBuilt = false; }
  }
  function sampleColours(p, x, y, w, h) {
    const hex = (c) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
    try {
      const cv = p.canvasBox.querySelector('canvas'); const k = cv.width / p.vw;
      const X = Math.max(0, Math.floor(x * k)), Y = Math.max(0, Math.floor(y * k)), W = Math.max(1, Math.min(cv.width - X, Math.ceil(w * k))), H = Math.max(1, Math.min(cv.height - Y, Math.ceil(h * k)));
      const d = cv.getContext('2d').getImageData(X, Y, W, H).data; const bins = new Map();
      for (let i = 0; i < d.length; i += 4) { const key = (d[i] >> 4) << 8 | (d[i + 1] >> 4) << 4 | (d[i + 2] >> 4); const b = bins.get(key) || [0, 0, 0, 0]; b[0] += d[i]; b[1] += d[i + 1]; b[2] += d[i + 2]; b[3]++; bins.set(key, b); }
      const top = [...bins.values()].sort((a, b) => b[3] - a[3])[0]; const bg = [top[0] / top[3], top[1] / top[3], top[2] / top[3]];
      const dist = (i) => Math.abs(d[i] - bg[0]) + Math.abs(d[i + 1] - bg[1]) + Math.abs(d[i + 2] - bg[2]);
      let max = 0; for (let i = 0; i < d.length; i += 4) max = Math.max(max, dist(i));
      const fg = [0, 0, 0]; let n = 0;
      if (max > 60) for (let i = 0; i < d.length; i += 4) if (dist(i) > 0.85 * max) { fg[0] += d[i]; fg[1] += d[i + 1]; fg[2] += d[i + 2]; n++; }
      return { bg: hex(bg), fg: n ? hex(fg.map((v) => v / n)) : '#111827' };
    } catch { return { bg: '#ffffff', fg: '#111827' }; }
  }
  function editLine(p, ln, box) {
    const page = st.pages.indexOf(p); const top = ln.y - 0.9 * ln.fh, h = 1.18 * ln.fh; const c = sampleColours(p, ln.x - 1, top, ln.w + 2, h);
    const cover = addItem({ type: 'cover', page, x: ln.x - 1, y: top, w: ln.w + 2, h, color: c.bg, hit: box });
    const size = Math.round(ln.fh * 100) / 100;
    const it = addItem({ type: 'text', page, x: ln.x - PADV, y: ln.y - PADV - FONTS[ln.family].base * size, text: ln.str, font: ln.family, size, bold: ln.bold, color: c.fg, cover });
    box.hidden = true; pick(it); startEdit(it);
  }

  /* ----- images and signatures ----- */
  async function normaliseImage(blob) {
    const bmp = await createImageBitmap(blob); const jpg = /jpe?g/i.test(blob.type);
    const k = Math.min(1, 2400 / Math.max(bmp.width, bmp.height)); const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    const g = c.getContext('2d'); if (jpg) { g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); } g.drawImage(bmp, 0, 0, c.width, c.height);
    const out = await canvasBlob(c, jpg ? 'image/jpeg' : 'image/png', 0.9);
    return { blob: out, jpg, w: c.width, h: c.height };
  }
  async function placeImage(blob, widthPt) {
    const im = await normaliseImage(blob); const p = currentPage(); const w = Math.min(p.vw * 0.8, widthPt || Math.min(p.vw * 0.45, im.w * 0.75)); const h = (w * im.h) / im.w;
    const r = p.wrap.getBoundingClientRect(); const cy = Math.max(0, Math.min(p.vh - h, (window.innerHeight / 2 - r.top) / st.scale - h / 2));
    const it = addItem({ type: 'image', page: st.pages.indexOf(p), x: (p.vw - w) / 2, y: cy, w, h, bytes: await blobBytes(im.blob), jpg: im.jpg, url: URL.createObjectURL(im.blob) });
    setTool('select'); pick(it);
  }
  function addImage() {
    const inp = el('input', { type: 'file', accept: 'image/*', onchange: async () => { try { if (inp.files[0]) await placeImage(inp.files[0]); } catch { toast(new UserError('That image could not be opened.')); } } });
    inp.click();
  }
  async function addSignature() { const blob = await signatureDialog(); if (blob) await placeImage(blob, 170); }

  /* ----- save ----- */
  async function save() {
    pick(null);
    if (!st.items.length) return toast(new UserError(redact ? 'Drag over at least one area to redact first.' : 'Add something to the page first.'));
    for (const it of st.items) if (it.type === 'text') { it.bw = it.node.offsetWidth / st.scale; it.bh = it.node.offsetHeight / st.scale; }
    const view = [...body.childNodes]; const prog = progressView('Saving…'); body.replaceChildren(prog.node);
    try {
      const blob = redact ? await exportRedacted(prog.set) : await exportEdited(prog.set);
      const back = btn('Keep editing', { class: 'ghost', onclick: () => { body.replaceChildren(...view); layout(); } });
      const res = resultsView([{ name: baseName(st.f.name) + (redact ? '-redacted.pdf' : '-edited.pdf'), blob }], { onReset: () => { root.replaceChildren(); editor(root, { mode }); },
        note: redact ? 'Redacted pages were rebuilt as images. The covered content is permanently removed from them.' : null });
      res.lastChild.prepend(back); body.replaceChildren(res);
    } catch (e) { body.replaceChildren(...view); layout(); toast(e); }
  }
  async function exportEdited(prog) {
    const { StandardFonts, degrees, rgb, LineCapStyle } = PDFLib;
    const doc = await libLoad(st.f); const fonts = {};
    const font = async (it) => { const k = FONTS[it.font].std[it.bold ? 1 : 0]; return (fonts[k] ||= await doc.embedFont(StandardFonts[k])); };
    for (const [i, it] of st.items.entries()) {
      prog(i / st.items.length);
      const pg = doc.getPage(it.page); const { R } = pageView(pg); const rot = degrees(R);
      if (it.type === 'cover') { const a = viewToPdf(pg, it.x, it.y + it.h); pg.drawRectangle({ x: a.x, y: a.y, width: it.w, height: it.h, color: hexRgb(it.color), rotate: rot }); }
      else if (it.type === 'whiteout') { const a = viewToPdf(pg, it.x, it.y + it.h); pg.drawRectangle({ x: a.x, y: a.y, width: it.w, height: it.h, color: rgb(1, 1, 1), rotate: rot }); }
      else if (it.type === 'image') { const img = it.jpg ? await doc.embedJpg(it.bytes) : await doc.embedPng(it.bytes); const a = viewToPdf(pg, it.x, it.y + it.h); pg.drawImage(img, { x: a.x, y: a.y, width: it.w, height: it.h, rotate: rot }); }
      else if (it.type === 'path') { for (let k = 1; k < it.pts.length; k++) pg.drawLine({ start: viewToPdf(pg, ...it.pts[k - 1]), end: viewToPdf(pg, ...it.pts[k]), thickness: it.width, color: hexRgb(it.color), lineCap: LineCapStyle.Round }); }
      else if (it.type === 'text') {
        const f = await font(it); const lines = it.text.split('\n'); const baseY = it.y + PADV + FONTS[it.font].base * it.size;
        const ok = canEncode(f, it.text);
        if (ok) lines.forEach((l, k) => { const a = viewToPdf(pg, it.x + PADV, baseY + k * LH * it.size); pg.drawText(l, { x: a.x, y: a.y, size: it.size, font: f, color: hexRgb(it.color), rotate: rot }); });
        else {
          // Characters outside the standard PDF fonts (other scripts, emoji): place them as a sharp image instead.
          const K = 4, w = Math.max(4, it.bw), h = Math.max(4, it.bh); const c = document.createElement('canvas'); c.width = Math.ceil(w * K); c.height = Math.ceil(h * K);
          const g = c.getContext('2d'); g.font = `${it.bold ? '700' : '400'} ${it.size * K}px ${FONTS[it.font].css}`; g.fillStyle = it.color; g.textBaseline = 'alphabetic';
          lines.forEach((l, k) => g.fillText(l, PADV * K, (PADV + FONTS[it.font].base * it.size + k * LH * it.size) * K));
          const img = await doc.embedPng(await blobBytes(await canvasBlob(c, 'image/png'))); const a = viewToPdf(pg, it.x, it.y + h); pg.drawImage(img, { x: a.x, y: a.y, width: w, height: h, rotate: rot });
        }
      }
    }
    return saveDoc(doc);
  }
  async function exportRedacted(prog) {
    const src = await libLoad(st.f); const out = await PDFLib.PDFDocument.create();
    const hit = new Set(st.items.map((i) => i.page)); const keep = src.getPageIndices().filter((i) => !hit.has(i));
    const copied = await out.copyPages(src, keep); const map = new Map(keep.map((i, k) => [i, copied[k]]));
    for (let i = 0; i < st.f.pages; i++) {
      prog(i / st.f.pages, `Page ${i + 1}`);
      if (!hit.has(i)) { out.addPage(map.get(i)); continue; }
      const r = await renderPage(st.f.pdf, i + 1, { scale: 2.2, maxPixels: 9e6 }); const g = r.canvas.getContext('2d'); g.fillStyle = '#000';
      for (const it of st.items) if (it.page === i) g.fillRect(Math.floor(it.x * r.scale), Math.floor(it.y * r.scale), Math.ceil(it.w * r.scale), Math.ceil(it.h * r.scale));
      const img = await out.embedJpg(await blobBytes(await canvasBlob(r.canvas, 'image/jpeg', 0.88)));
      out.addPage([r.vw, r.vh]).drawImage(img, { x: 0, y: 0, width: r.vw, height: r.vh });
    }
    return saveDoc(out);
  }
}

/* ----- signature dialog: draw, type or upload ----- */
function signatureDialog() {
  const W = 640, H = 240; let mode = 'draw', ink = '#111827', dirty = false, upload = null;
  const cv = el('canvas', { class: 'sig-pad', width: W, height: H }); const g = cv.getContext('2d');
  const name = el('input', { class: 'input', type: 'text', placeholder: 'Type your name', maxLength: 60 });
  const preview = el('div', { class: 'sig-typed' });
  const file = el('input', { class: 'input', type: 'file', accept: 'image/*', onchange: () => { upload = file.files[0] || null; } });
  g.lineCap = g.lineJoin = 'round'; g.lineWidth = 3.2;
  let last = null;
  const at = (e) => { const r = cv.getBoundingClientRect(); return [((e.clientX - r.left) * W) / r.width, ((e.clientY - r.top) * H) / r.height]; };
  cv.addEventListener('pointerdown', (e) => { e.preventDefault(); cv.setPointerCapture(e.pointerId); last = at(e); g.strokeStyle = ink; g.fillStyle = ink; g.beginPath(); g.arc(last[0], last[1], 1.6, 0, 7); g.fill(); dirty = true; });
  cv.addEventListener('pointermove', (e) => { if (!last) return; const p = at(e); g.beginPath(); g.moveTo(...last); g.lineTo(...p); g.stroke(); last = p; });
  cv.addEventListener('pointerup', () => { last = null; });
  name.addEventListener('input', () => { preview.textContent = name.value; });
  const panes = { draw: el('div', {}, cv, btn('Clear', { class: 'ghost', onclick: () => { g.clearRect(0, 0, W, H); dirty = false; } })), type: el('div', {}, name, preview), upload: el('div', {}, file, el('p', { class: 'muted', text: 'A photo of your signature on white paper works. PNG with a transparent background looks best.' })) };
  const tabs = el('div', { class: 'tabs' }); const host = el('div', { class: 'sig-host' });
  const show = (m) => { mode = m; host.replaceChildren(panes[m]); [...tabs.children].forEach((b) => b.classList.toggle('on', b.dataset.m === m)); };
  for (const [m, t] of [['draw', 'Draw'], ['type', 'Type'], ['upload', 'Upload']]) { const b = btn(t, { class: 'tab', onclick: () => show(m) }); b.dataset.m = m; tabs.append(b); }
  const inks = el('div', { class: 'row gap' }, ['#111827', '#1d4ed8'].map((c) => el('button', { type: 'button', class: 'ink', style: { background: c }, title: 'Ink colour', 'aria-label': 'Ink colour', onclick: () => { ink = c; preview.style.color = c; } })));
  show('draw');
  const trim = (c) => {
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let x0 = c.width, y0 = c.height, x1 = 0, y1 = 0;
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < x0) return null; const m = 6; x0 = Math.max(0, x0 - m); y0 = Math.max(0, y0 - m); x1 = Math.min(c.width - 1, x1 + m); y1 = Math.min(c.height - 1, y1 + m);
    const o = document.createElement('canvas'); o.width = x1 - x0 + 1; o.height = y1 - y0 + 1; o.getContext('2d').drawImage(c, x0, y0, o.width, o.height, 0, 0, o.width, o.height); return o;
  };
  const result = () => {
    if (mode === 'upload') { if (!upload) { toast(new UserError('Choose an image of your signature.')); return undefined; } return upload; }
    let c = cv;
    if (mode === 'type') {
      if (!name.value.trim()) { toast(new UserError('Type your name first.')); return undefined; }
      c = document.createElement('canvas'); c.width = 1400; c.height = 300; const x = c.getContext('2d'); x.font = '150px Caveat, "Segoe Script", "Brush Script MT", cursive'; x.fillStyle = ink; x.textBaseline = 'middle'; x.fillText(name.value.trim(), 20, 150);
    } else if (!dirty) { toast(new UserError('Draw your signature first.')); return undefined; }
    const t = trim(c); if (!t) return undefined; return canvasBlob(t, 'image/png');
  };
  document.fonts?.load('40px Caveat').catch(() => {});
  return modal('Add your signature', el('div', {}, tabs, host, inks), [{ label: 'Cancel', value: () => null }, { label: 'Use signature', primary: true, value: result }]);
}
