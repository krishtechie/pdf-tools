// Visual editor: add text, images, signatures, drawings and cover-up boxes.
// In "redact" mode it draws black boxes and rebuilds those pages as images so the content underneath is truly gone.
import { routeOf } from './routes.js';
import { setUnsaved, pinchZoom, swapPicture, PDFLib, UserError, el, btn, icon, field, select, toast, modal, dropzone, pdfjs, readPdf, loadScript, vendorUrl, libLoad, saveDoc, renderPage, canvasBlob, blobBytes,
  pageView, viewToPdf, hexRgb, canEncode, rememberPdf, forgetPdf, changed, baseName, progressView, resultsView, pinnedScrollbar, dragToPan, ocrWorker, t, prepareDoc, isReady, firstPictures, showOpening } from './core.js';

// Open fonts that stand in for the ones most documents use. The same TrueType file is shown on screen
// and embedded in the saved PDF, so what you see is what you get.
const DOC_FONTS = [['Arimo', 'Arial (Arimo)', 'arimo'], ['Tinos', 'Times New Roman (Tinos)', 'tinos'], ['Cousine', 'Courier New (Cousine)', 'cousine'], ['Carlito', 'Calibri (Carlito)', 'carlito'],
  ['Caladea', 'Cambria (Caladea)', 'caladea'], ['Gelasio', 'Georgia (Gelasio)', 'gelasio'], ['EB Garamond', 'Garamond (EB Garamond)', 'eb-garamond'], ['Roboto', 'Roboto', 'roboto'], ['Open Sans', 'Open Sans', 'open-sans'],
  ['Lato', 'Lato', 'lato'], ['Montserrat', 'Montserrat', 'montserrat'], ['Source Sans 3', 'Source Sans', 'source-sans-3'], ['Noto Sans', 'Noto Sans', 'noto-sans'], ['Noto Serif', 'Noto Serif', 'noto-serif'], ['Merriweather', 'Merriweather', 'merriweather']];
const FONTS = Object.fromEntries(DOC_FONTS.map(([key, label, file]) => [key, { label, file, css: `"Doc ${key}", sans-serif` }]));
const fontSpec = (it, px) => (it.orig ? `${px}px "${it.orig.family}"` : `${it.italic ? 'italic ' : ''}${it.bold ? 700 : 400} ${px}px "Doc ${it.font}"`);
// An edited line keeps the document's own font, and falls back to the closest bundled one for characters that font lacks.
const cssFamily = (it) => (it.orig ? `"${it.orig.family}", ` : '') + FONTS[it.font].css;
const fontUrl = (it) => vendorUrl(`fonts/doc/${FONTS[it.font].file}-${it.bold ? 700 : 400}${it.italic ? 'i' : ''}.ttf`);
// Where the first baseline sits inside a line box, as a fraction of the font size, measured from the real font.
const bases = new Map();
async function fontBase(it) {
  const spec = fontSpec(it, 100); if (bases.has(spec)) return bases.get(spec);
  let base = 0.93;
  try { await document.fonts.load(spec); const g = document.createElement('canvas').getContext('2d'); g.font = spec; const m = g.measureText('Hg'); const asc = m.fontBoundingBoxAscent / 100, desc = m.fontBoundingBoxDescent / 100; if (asc > 0) base = (LH - (asc + desc)) / 2 + asc; } catch { /* keep the default */ }
  bases.set(spec, base); return base;
}
// Closest available font for a font name found in a PDF.
function matchFont(name) {
  const n = name.toLowerCase();
  const table = [[/courier|cousine|mono|consol/, 'Cousine'], [/cambria|caladea/, 'Caladea'], [/georgia|gelasio/, 'Gelasio'], [/garamond/, 'EB Garamond'], [/calibri|carlito/, 'Carlito'], [/roboto/, 'Roboto'], [/open ?sans/, 'Open Sans'], [/lato/, 'Lato'],
    [/montserrat/, 'Montserrat'], [/source ?sans/, 'Source Sans 3'], [/merriweather/, 'Merriweather'], [/noto ?serif/, 'Noto Serif'], [/noto ?sans/, 'Noto Sans'], [/arial|helvet|arimo|liberation ?sans|verdana|tahoma|segoe|dejavu ?sans/, 'Arimo'],
    [/times|tinos|liberation ?serif|nimbus ?rom|minion|palatino|book|century|serif/, 'Tinos']];
  for (const [re, key] of table) if (re.test(n) && !(key === 'Tinos' && /sans/.test(n))) return key;
  return 'Arimo';
}
const LH = 1.2, PADV = 2;
const STAMP = { check: [[0.12, 0.55], [0.4, 0.84], [0.9, 0.14]] };

export function editor(root, { mode = 'edit', startSign = false } = {}) {
  const redact = mode === 'redact', fill = mode === 'fill';
  const body = el('div', { class: 'tool-body' });
  root.append(body);
  const st = { f: null, scale: 1, pages: [], items: [], sel: null, tool: redact ? 'redact' : startSign || fill ? 'select' : 'edittext', font: 'Arimo', size: 12, bold: false, italic: false, color: '#111827', stroke: 2.5, form: new Map(), formDirty: new Set() };
  let stage, toolBtns = {}, ui = {}, io;

  body.append(dropzone({ accept: 'application/pdf,.pdf,.docx,.xlsx,.xls', label: 'Select a PDF or Word file', onFiles: async ([file]) => {
    let done = () => {};
    try { if (!isReady(file)) { done = showOpening(body.querySelector('.dropzone')); await prepareDoc(file, 'edit'); } if (!body.isConnected) return; st.f = await readPdf(file); st.pics = firstPictures(file); rememberPdf(file); st.savedId = file.savedId || null; st.savedName = file.name;
      if (st.f.xfa) { done(); const { xfaView } = await import('./xfa.js'); await xfaView(body, st.f, { toolId: routeOf().id || 'forms', again: () => { forgetPdf(); body.remove(); editor(root, { mode, startSign }); } }); return; }
      await build(); done(); if (startSign) addSignature(); } catch (e) { done(); forgetPdf(); toast(e); body.remove(); editor(root, { mode, startSign }); }
  } }));

  /* ----- layout ----- */
  async function build() {
    const tools = redact ? [['select', 'mouse-pointer-2', 'Select'], ['redact', 'square', 'Redact area']]
      : [['select', 'mouse-pointer-2', 'Select'], ['edittext', 'text-cursor-input', 'Edit text'], ['text', 'type', 'Add text'], ['note', 'sticky-note', 'Note'], ['image', 'image', 'Image'], ['sign', 'signature', 'Sign'],
        ['check', 'check', 'Check mark', 1], ['cross', 'x', 'Cross', 1], ['dot', 'dot', 'Dot', 1], ['date', 'calendar', 'Date', 1],
        ['hl', 'highlighter', 'Highlight', 1], ['rect', 'square', 'Rectangle', 1], ['ellipse', 'circle', 'Ellipse', 1], ['arrow', 'arrow-up-right', 'Arrow', 1], ['draw', 'pencil', 'Draw', 1], ['whiteout', 'eraser', 'Cover up', 1]];
    const bar = el('div', { class: 'toolbar ed-bar ed-slim' + (redact ? ' ed-redact' : '') }); ui.bar = bar; const toolRow = el('div', { class: 'ed-tools' }); bar.append(toolRow);
    for (const [id, ic, label, compact] of tools) {
      const b = btn(label, { class: 'tbtn' + (compact ? ' compact' : ''), icon: ic, title: label, onclick: () => (id === 'image' ? addImage() : id === 'sign' ? addSignature() : setTool(id)) });
      toolBtns[id] = b; toolRow.append(b);
    }
    if (redact) toolRow.append(btn('Find private details', { class: 'tbtn', icon: 'search', title: 'Find private details', onclick: findPrivate }));
    if (!redact) {
      ui.font = select(DOC_FONTS.map(([k, label]) => [k, label]), st.font); ui.font.title = 'Font';
      ui.size = el('input', { class: 'input', type: 'number', min: 6, max: 144, value: st.size, title: 'Text size' });
      ui.bold = btn('B', { class: 'tbtn boldbtn', title: 'Bold', onclick: () => { st.bold = !st.bold; applyProps(); } });
      ui.italic = btn('I', { class: 'tbtn boldbtn italicbtn', title: 'Italic', onclick: () => { st.italic = !st.italic; applyProps(); } });
      ui.color = el('input', { class: 'input color', type: 'color', value: st.color, title: 'Colour' });
      for (const k of ['font', 'size', 'color']) ui[k].addEventListener('input', applyProps);
      bar.append(el('div', { class: 'ed-props' }, ui.font, ui.size, ui.bold, ui.italic, ui.color));
    }
    // Opening another file throws away this one, so it asks first whenever something has been added or typed in.
    const another = async () => {
      if (st.items.length || st.formDirty.size) {
        const yes = await modal('Open another file?', el('p', { class: 'muted', text: 'This file closes and what you added to it is lost. Save it first if you want to keep it.' }), [{ label: 'Keep working' }, { label: 'Open another file', primary: true, value: () => true }]);
        if (!yes) return;
      }
      forgetPdf(); body.remove(); editor(root, { mode });
    };
    // Everything at the end of the bar stays together and on the right, with the main button last.
    const end = el('div', { class: 'tb-end' }); bar.append(end); end.append(
      btn('', { class: 'icon ghost', icon: 'file-plus', title: 'Open another file', onclick: another }),
      btn('', { class: 'icon ghost', icon: 'undo-2', title: 'Undo', onclick: undo }),
      btn('', { class: 'icon ghost', icon: 'redo-2', title: 'Redo', onclick: redo }),
      (ui.front = keepFocus(btn('', { class: 'icon ghost ed-order', icon: 'bring-to-front', title: 'Bring to front', onclick: () => order(true) }))),
      (ui.back = keepFocus(btn('', { class: 'icon ghost ed-order', icon: 'send-to-back', title: 'Send to back', onclick: () => order(false) }))),
      btn('', { class: 'icon ghost ed-clear', icon: 'trash-2', title: 'Remove everything I added', onclick: clearAll }),
      keepFocus(btn('', { class: 'icon ghost', icon: 'zoom-out', title: 'Zoom out', onclick: () => zoom(1 / 1.2) })),
      (ui.zoom = keepFocus(el('button', { type: 'button', class: 'zoom-label', title: 'Fit the page to the screen', onclick: () => { if (st.fit) zoomTo(st.fit()); stage.scrollLeft = 0; } }))),
      keepFocus(btn('', { class: 'icon ghost', icon: 'zoom-in', title: 'Zoom in', onclick: () => zoom(1.2) })),
      btn(redact ? 'Redact and save' : 'Save PDF', { class: 'primary run', onclick: save }));
    // On a phone: one row with back, undo, redo, zoom, the three dots and Save, one sliding row of tools, and the text options only while they are needed.
    bar.querySelector('.run').before(keepFocus(btn('', { class: 'icon ghost ed-more', icon: 'ellipsis', title: 'More options', 'aria-haspopup': 'dialog', onclick: () => moreSheet(another) })));
      bar.prepend(el('a', { class: 'btn icon ghost ed-back', href: '#/', title: 'Back', 'aria-label': 'Back' }, icon('arrow-left', 20)));
    stage = el('div', { class: 'ed-stage' });
    const hint = ui.hint = el('p', { class: 'muted ed-hint', text: redact
      ? 'Drag over anything you want removed. Redacted pages are rebuilt as images, so the hidden content cannot be recovered or copied.'
      : 'Edit text: tap any line on the page to change it. It keeps the document\'s own font. Use the other tools to add text, notes, highlights, shapes, images or a signature, and drag items to move them.' });
    // Shown when the app that filled the form locked its answers, so they can be unlocked and changed here.
    st.lockNote = el('div', { class: 'notice ed-locknote', hidden: true }, icon('lock', 18), el('span', { text: 'Some answers in this form were locked by the app that filled it, so they cannot be changed.' }),
      btn('Unlock to edit', { class: 'ghost', icon: 'lock-open', onclick: () => { st.unlocked = true; st.lockNote.hidden = true; for (const [name, list] of st.form) for (const c of list) if (c.classList.contains('ff-locked')) { c.disabled = false; c.classList.remove('ff-locked'); st.formDirty.add(name); } } }));
    const lang = select([['eng', 'English'], ['fra', 'French'], ['spa', 'Spanish'], ['eng+fra', 'English and French'], ['eng+spa', 'English and Spanish']], document.documentElement.lang === 'fr' ? 'fra' : 'eng'); lang.setAttribute('aria-label', t('Language of the document'));
    const msg = el('span', { role: 'status', text: 'This page is a scan or a picture, so its text cannot be edited yet.' }), go = btn('Read the text', { class: 'primary', icon: 'scan-text', onclick: () => readScan() });
    st.scan = { box: el('div', { class: 'notice ed-locknote ed-scan', hidden: true }, icon('scan-text', 18), msg, lang, go), lang, msg, go, on: false };
    body.replaceChildren(...[bar, hint, st.lockNote, stage, st.scan.box].filter(Boolean)); pinnedScrollbar(stage); dragToPan(stage, (n) => n === stage || (['select', 'edittext'].includes(st.tool) && n.matches('.ed-ov, .ed-page, .ed-page canvas')));
    let maxW = 0;
    for (let n = 1; n <= st.f.pages; n++) {
      const pg = await st.f.pdf.getPage(n); const vp = pg.getViewport({ scale: 1 });
      const p = { n, vw: vp.width, vh: vp.height, canvasBox: el('div', { class: 'ed-canvas' }), ov: el('div', { class: 'ed-ov' }), rendered: 0 };
      p.svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); p.svg.setAttribute('viewBox', `0 0 ${p.vw} ${p.vh}`); p.svg.classList.add('ed-svg');
      p.wrap = el('div', { class: 'ed-page' }, p.canvasBox, p.svg, p.ov); p.wrap._p = p;
      bindOverlay(p); st.pages.push(p); stage.append(p.wrap); maxW = Math.max(maxW, p.vw);
    }
    if (!redact) { await Promise.all(st.pages.map(buildForms)); if (st.form.size) { ui.lock = el('input', { type: 'checkbox' }); hint.after(el('label', { class: 'check ed-lock' }, ui.lock, el('span', { text: 'Lock the form answers when saving, so they can no longer be changed' }))); hint.textContent = 'Type straight into the form fields on the page. ' + hint.textContent; }
      else if (fill) toast('This PDF has no fillable fields. Use Check mark, Cross, Dot, Date and Add text to fill it in by hand.', 'info'); }
    // The label fits the widest page. Files joined together can hold one very large page, so opening starts with the first page filling the screen instead.
    st.fit = () => Math.max(0.04, Math.min(1.6, (stage.clientWidth - 18) / maxW)); st.least = () => Math.min(0.3, st.fit()); st.scale = maxW > st.pages[0].vw * 1.5 ? Math.max(0.3, Math.min(1.6, (stage.clientWidth - 18) / st.pages[0].vw)) : Math.max(0.3, st.fit());
    io = new IntersectionObserver((es) => { for (const e of es) { e.target._p.visible = e.isIntersecting; } paint(); }, { rootMargin: '500px' });
    layout();
    for (const { n, canvas } of st.pics || []) st.pages[n - 1]?.canvasBox.replaceChildren(canvas); st.pics = null;
    st.pages.forEach((p) => io.observe(p.wrap)); setTool(st.tool); bindPinch();
    document.addEventListener('keydown', onKey);
  }
  function onKey(e) {
    if (!stage.isConnected) return document.removeEventListener('keydown', onKey);
    const typing = st.sel?.editing || /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) || document.activeElement.isContentEditable;
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !typing) { const k = e.key.toLowerCase();
      if (k === 'c' && st.sel && COPYABLE.includes(st.sel.type) && !String(getSelection()).trim()) { const c = {}; for (const key in st.sel) if (!['node', 'txt', 'cover', 'hit', 'editing', 'el'].includes(key)) c[key] = st.sel[key]; st.clip = c; st.clipN = 0; toast('Copied. Press Ctrl+V to paste it.'); return; }
      if (k === 'v' && st.clip) { e.preventDefault(); pasteClip(); return; }
      if (k === 'd' && st.sel) { e.preventDefault(); copyOf(st.sel); return; } }
    if ((e.key === 'Delete' || e.key === 'Backspace') && st.sel && !st.sel.editing && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); remove(st.sel); }
  }
  function layout(quick) {
    if (ui.zoom) ui.zoom.textContent = Math.round(st.scale * 100) + '%';
    stage.style.setProperty('--s', st.scale);
    for (const p of st.pages) { p.wrap.style.width = p.vw * st.scale + 'px'; p.wrap.style.height = p.vh * st.scale + 'px'; } // while pinching the picture is stretched; it is redrawn sharp when the fingers lift
    st.items.forEach(place); if (!quick) paint();
  }
  // Pages are drawn one at a time, the one nearest the middle of the screen first, and never while two fingers are on the page. Before, every page
  // near the screen drew itself again for each small step of a pinch, and an iPhone ran out of memory and closed the file.
  let drawing = false; const paint = () => { if (!drawing && !st.pinching) pump(); };
  const fromMiddle = (p) => { const b = p.wrap.getBoundingClientRect(), m = window.innerHeight / 2; return b.top <= m && b.bottom >= m ? 0 : Math.min(Math.abs(b.top - m), Math.abs(b.bottom - m)); };
  const giveBack = (c) => { if (c) c.width = c.height = 0; }; // hands the picture's memory back at once; phones are slow to do it themselves
  async function pump() {
    drawing = true;
    try {
      while (!st.pinching && stage.isConnected) {
        const p = st.pages.filter((q) => q.visible && q.rendered !== st.scale && q.failed !== st.scale).map((q) => [fromMiddle(q), q]).sort((a, b) => a[0] - b[0])[0]?.[1]; if (!p) break; const s = st.scale;
        try {
          const r = await renderPage(st.f.pdf, p.n, { scale: s * Math.min(2, window.devicePixelRatio || 1), maxPixels: 5e6, hideForms: p.hasForm });
          if (st.pinching || !p.visible || s !== st.scale) { giveBack(r.canvas); continue; } // the zoom moved on while this was being drawn
          swapPicture(p.canvasBox, r.canvas); p.rendered = s; if (st.tool === 'edittext') buildHits(p);
        } catch { p.failed = s; }
        trimPages();
      }
    } finally { drawing = false; }
  }
  // Pages far from the screen keep their place but give back their picture once too much memory is in use. They are drawn again on the way back.
  function trimPages() {
    const room = matchMedia('(pointer:coarse)').matches ? 12e6 : 6e7, held = st.pages.filter((p) => !p.visible).map((p) => ({ p, c: p.canvasBox.querySelector('canvas') })).filter((x) => x.c); let sum = held.reduce((n, x) => n + x.c.width * x.c.height, 0); if (sum <= room) return;
    for (const x of held.map((x) => ({ ...x, d: fromMiddle(x.p) })).sort((a, b) => b.d - a.d)) { if (sum <= room) break; sum -= x.c.width * x.c.height; x.p.canvasBox.replaceChildren(); giveBack(x.c); x.p.rendered = 0; }
  }
  // Zooming keeps the same spot of the document in the middle of the screen (or under the fingers), and the page can then be moved in every direction.
  // Pressing a zoom control must not take the cursor out of the text being typed.
  function keepFocus(b) { ['mousedown', 'pointerdown'].forEach((ev) => b.addEventListener(ev, (e) => { if (st.sel && st.sel.editing) e.preventDefault(); })); return b; }
  // Scrolls just enough to show an item, both across the page and down the screen.
  function reveal(it, centre) { const n = it && (it.node || it.el); if (n && n.isConnected) n.scrollIntoView({ block: centre ? 'center' : 'nearest', inline: centre ? 'center' : 'nearest' }); }
  function zoomTo(scale, quick, cx, cy) {
    const r = stage.getBoundingClientRect(), old = st.scale; scale = Math.max(st.least(), Math.min(4, scale)); if (scale === old) return;
    // With an item selected, zoom around it, so the thing being worked on stays where it is.
    const selNode = cx == null && st.sel && (st.sel.node || st.sel.el); const sr = selNode && selNode.isConnected ? selNode.getBoundingClientRect() : null;
    if (sr && sr.bottom > 0 && sr.top < window.innerHeight) { cx = sr.left + Math.min(sr.width, 160) / 2; cy = sr.top + sr.height / 2; }
    cx = cx ?? r.left + stage.clientWidth / 2; cy = cy ?? (Math.max(0, r.top) + Math.min(window.innerHeight, r.bottom)) / 2;
    const first = st.pages[0] && st.pages[0].wrap.getBoundingClientRect(); const px = first ? (cx - first.left) / old : 0, py = (cy - r.top) / old;
    st.scale = scale; layout(quick);
    const now = st.pages[0] && st.pages[0].wrap.getBoundingClientRect(), r2 = stage.getBoundingClientRect();
    if (now) stage.scrollLeft += now.left + px * scale - cx;
    window.scrollBy(0, r2.top + py * scale - cy);
    if (!quick && st.sel) { reveal(st.sel); if (st.sel.editing && document.activeElement !== st.sel.txt) st.sel.txt.focus({ preventScroll: true }); }
  }
  function zoom(k) { zoomTo(st.scale * k); }
  // Two fingers on the document zoom the document itself, the way people expect on a phone.
  // When the phone keyboard opens it covers part of the page; the line being typed is brought back into view.
  if (window.visualViewport) window.visualViewport.addEventListener('resize', () => { if (st.sel && st.sel.editing && stage.isConnected) setTimeout(() => reveal(st.sel, true), 60); });
  function bindPinch() {
    // Once the finger lifts, the mark is finished and stays. If the finger turned out to be scrolling the page, a tick or a text box it began is not wanted.
    stage.addEventListener('pointerup', (e) => { if (e.isPrimary) st.undoMark = null; }); stage.addEventListener('pointercancel', (e) => { if (e.isPrimary && st.undoTap) takeBack(); if (e.isPrimary) st.undoMark = null; });
    let rest = 0; pinchZoom(stage, { boxes: () => st.pages.map((p) => p.wrap), scale: () => st.scale, limits: (now) => [Math.min(now, st.least()), 4], start: () => { takeBack(); clearTimeout(rest); st.pinching = true; st.lastPinch = Date.now(); },
      commit: (s) => { st.lastPinch = Date.now(); st.scale = s; layout(true); clearTimeout(rest); rest = setTimeout(() => { st.pinching = false; layout(); }, 140); } }); // drawn sharp a moment later, unless another pinch follows
    stage.addEventListener('touchmove', () => { if (st.pinching) st.lastPinch = Date.now(); }, { passive: true });
  }
  function setTool(t) {
    st.tool = t; for (const [id, b] of Object.entries(toolBtns)) b.classList.toggle('on', id === t);
    stage.dataset.tool = t; if (t !== 'select') pick(null); dress();
    if (t === 'edittext') st.pages.forEach((p) => { if (p.rendered) buildHits(p); }); offerScan();
  }
  function currentPage() {
    const mid = window.innerHeight / 2; let best = st.pages[0], d = Infinity;
    for (const p of st.pages) { const r = p.wrap.getBoundingClientRect(); const dd = Math.abs((r.top + r.bottom) / 2 - mid); if (dd < d) { d = dd; best = p; } }
    return best;
  }

  /* ----- items ----- */
  function place(it) {
    if (it.type === 'path' || it.type === 'arrow') return;
    const s = st.scale, n = it.node;
    n.style.left = it.x * s + 'px'; n.style.top = it.y * s + 'px';
    if (it.type === 'text') { const t = it.txt; t.style.fontSize = it.size * s + 'px'; t.style.fontFamily = cssFamily(it); t.style.fontSynthesis = it.orig ? 'none' : ''; t.style.fontWeight = it.bold ? '700' : '400'; t.style.fontStyle = it.italic ? 'italic' : 'normal'; t.style.color = it.color; t.style.padding = PADV * s + 'px'; t.style.lineHeight = LH; n.style.background = it.bg || ''; }
    else { n.style.width = it.w * s + 'px'; n.style.height = it.h * s + 'px'; if (it.type === 'rect' || it.type === 'ellipse') { n.style.borderWidth = Math.max(1, it.stroke * s) + 'px'; n.style.borderColor = it.color; } }
  }
  function addItem(it) {
    st.redo = [];
    const p = st.pages[it.page];
    if (it.type === 'path' || it.type === 'arrow') { st.items.push(it); return it; }
    if (it.type === 'cover') { it.node = el('div', { class: 'item cover', style: { background: it.color } }); p.ov.append(it.node); st.items.push(it); place(it); return it; }
    it.node = el('div', { class: 'item ' + it.type });
    if (it.type === 'text') { it.txt = el('div', { class: 'txt', spellcheck: false }); it.txt.textContent = it.text || ''; it.node.append(it.txt); }
    if (it.type === 'image') it.node.append(el('img', { src: it.url, alt: '', draggable: false }));
    if (it.type === 'stamp') it.node.append(stampSvg(it));
    it.node.append(el('button', { type: 'button', class: 'del', title: 'Delete', 'aria-label': 'Delete' }, icon('x', 12)));
    it.node.append(el('button', { type: 'button', class: 'dup', title: 'Copy', 'aria-label': 'Copy' }, icon('copy', 12)));
    if (it.type !== 'text') it.node.append(el('div', { class: 'handle' }));
    bindItem(it); p.ov.append(it.node); st.items.push(it); place(it); return it;
  }
  // Which thing sits on top where two overlap. The order on screen is also the order they are saved in.
  function order(front) {
    const it = st.sel; if (!it || !it.node || it.type === 'cover') return; const p = st.pages[it.page]; const i = st.items.indexOf(it); if (i < 0) return; st.items.splice(i, 1);
    if (front) { st.items.push(it); p.ov.append(it.node); }
    else { const first = st.items.findIndex((x) => x.type !== 'cover' && x !== it.cover); st.items.splice(first < 0 ? st.items.length : first, 0, it); const at = [...p.ov.children].find((n) => n !== it.node && n.classList.contains('item') && !n.classList.contains('cover')); if (at) p.ov.insertBefore(it.node, at); }
  }
  async function clearAll() {
    if (!st.items.length) { toast('There is nothing to remove yet.', 'info'); return; }
    const yes = await modal('Remove everything you added?', el('p', { class: 'muted', text: 'Text, signatures, pictures, marks, shapes and drawings you added to this file are removed. Answers typed into form boxes stay.' }), [{ label: 'Cancel' }, { label: 'Remove all', primary: true, value: () => true }]);
    if (!yes) return; pick(null); for (const it of [...st.items]) if (st.items.includes(it)) remove(it); st.redo = [];
  }
  // A copy of a text box, picture, signature, mark or shape. It keeps the look of the original and can be dragged anywhere, also to another page.
  const COPYABLE = ['text', 'image', 'stamp', 'rect', 'ellipse'];
  function copyOf(it, page = it.page, dx = 12, dy = 12) {
    if (!it || !COPYABLE.includes(it.type)) return null; if (it.editing) endEdit(it); if (!st.items.includes(it) && it.type === 'text' && !it.text) return null;
    const c = {}; for (const k in it) if (!['node', 'txt', 'cover', 'hit', 'editing', 'el'].includes(k)) c[k] = it[k];
    const p = st.pages[page]; c.page = page; c.x = Math.max(0, Math.min(p.vw - 20, it.x + dx)); c.y = Math.max(0, Math.min(p.vh - 12, it.y + dy));
    const made = addItem(c); pick(made); return made;
  }
  function pasteClip() {
    const src = st.clip; if (!src) return; const mid = window.innerHeight / 2; let page = src.page, best = Infinity; // onto the page in the middle of the screen
    st.pages.forEach((q, i) => { const r = q.wrap.getBoundingClientRect(); const d = r.top <= mid && r.bottom >= mid ? 0 : Math.min(Math.abs(r.top - mid), Math.abs(r.bottom - mid)); if (d < best) { best = d; page = i; } });
    st.clipN = (st.clipN || 0) + 1; const made = copyOf(src, page, 12 * st.clipN, 12 * st.clipN); if (made) made.node.scrollIntoView({ block: 'nearest' });
  }
  function remove(it) {
    const i = st.items.indexOf(it); if (i >= 0) st.items.splice(i, 1); (it.node || it.el)?.remove(); if (st.sel === it) st.sel = null;
    if (it.hit) it.hit.hidden = false;
    if (it.cover) remove(it.cover);
  }
  function undo() { const it = st.items[st.items.length - 1]; if (!it) return; const cover = it.cover || null; remove(it); (st.redo ||= []).push({ it, cover }); }
  function restore(it) {
    const p = st.pages[it.page]; st.items.push(it);
    if (it.type === 'path' || it.type === 'arrow') p.svg.append(it.el); else { p.ov.append(it.node); place(it); }
    if (it.hit) it.hit.hidden = true;
  }
  function redo() { const r = st.redo?.pop(); if (!r) return; if (r.cover) { restore(r.cover); r.it.cover = r.cover; } restore(r.it); }
  // Which text options the phone toolbar shows: all of them for text, size and colour for marks and shapes, none otherwise.
  function dress() {
    if (!ui.bar) return; const it = st.sel; const text = it ? it.type === 'text' : ['text', 'note', 'date'].includes(st.tool); const ink = !it && ['check', 'cross', 'dot', 'hl', 'rect', 'ellipse', 'arrow', 'draw'].includes(st.tool);
    ui.bar.dataset.props = text ? 'text' : ink ? 'ink' : '';
    if (!ui.bar.classList.contains('ed-slim') || !matchMedia('(max-width:700px)').matches) return;
    // The options lie over the page so nothing moves under the finger, unless they would hide the very line being worked on: then the page steps down.
    if (!text || !it) { if (!st.sel) ui.bar.style.marginBottom = ''; return; }
    const need = ui.bar.querySelector('.ed-props').getBoundingClientRect().bottom + 16 - it.node.getBoundingClientRect().top; if (need <= 0) return;
    const up = Math.min(window.scrollY, need); if (up) window.scrollBy({ top: -up, behavior: 'instant' }); if (need > up) ui.bar.style.marginBottom = 8 + need - up + 'px';
  }
  // Everything that is not needed all the time, in a sheet from the bottom of a phone's screen.
  function moreSheet(another) {
    const was = document.activeElement; const close = () => { back.remove(); document.removeEventListener('keydown', key); window.removeEventListener('popstate', close); window.removeEventListener('hashchange', close); };
    const key = (e) => { if (e.key === 'Escape') { close(); was?.focus?.({ preventScroll: true }); } };
    const row = (ic, label, fn, cls) => el('button', { type: 'button', class: 'ed-row' + (cls ? ' ' + cls : ''), onclick: () => { close(); fn(); } }, icon(ic, 20), el('span', { text: label }));
    const front = row('bring-to-front', 'Bring to front', () => order(true)), rear = row('send-to-back', 'Send to back', () => order(false)); const can = st.sel && st.sel.node && st.sel.type !== 'cover'; front.disabled = rear.disabled = !can;
    let lock = null; if (ui.lock) { const c = el('input', { type: 'checkbox', role: 'switch', checked: ui.lock.checked, onchange: () => { ui.lock.checked = c.checked; } }); lock = el('label', { class: 'ed-row' }, icon('lock', 20), el('span', { text: 'Lock form answers when saving' }), c); }
    const help = el('p', { class: 'muted ed-sheet-help', hidden: true }, document.createTextNode(ui.hint.textContent)); const how = el('button', { type: 'button', class: 'ed-row', 'aria-expanded': 'false', onclick: () => { help.hidden = !help.hidden; how.setAttribute('aria-expanded', String(!help.hidden)); } }, icon('info', 20), el('span', { text: 'How editing works' }));
    const sheet = el('div', { class: 'ed-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('More options'), tabindex: '-1' }, el('i', { 'aria-hidden': 'true' }), row('file-plus', 'Open another file', another), front, rear, lock, how, help, row('trash-2', 'Remove everything I added', clearAll, 'danger'));
    const back = el('div', { class: 'ed-sheet-back', onclick: (e) => { if (e.target === back) close(); } }, sheet); document.body.append(back); sheet.focus({ preventScroll: true });
    document.addEventListener('keydown', key); window.addEventListener('popstate', close); window.addEventListener('hashchange', close);
  }
  function pick(it) {
    if (st.sel && st.sel !== it) { st.sel.node?.classList.remove('sel'); if (st.sel.editing) endEdit(st.sel); }
    st.sel = it; dress(); if (!it) return; it.node.classList.add('sel');
    if (it.type === 'text' && ui.font) { ui.font.value = it.font; ui.size.value = it.size; ui.color.value = it.color; st.bold = it.bold; st.italic = !!it.italic; ui.bold.classList.toggle('on', it.bold); ui.italic.classList.toggle('on', st.italic); }
  }
  function applyProps() {
    st.font = ui.font.value; st.size = Math.min(144, Math.max(6, +ui.size.value || 14)); st.color = ui.color.value; ui.bold.classList.toggle('on', st.bold); ui.italic.classList.toggle('on', st.italic);
    const it = st.sel; if (it && it.type === 'text') { if (it.orig && (ui.font.value !== it.font || st.bold !== it.bold || st.italic !== !!it.italic)) it.orig = null; // choosing a font or style replaces the original one
      Object.assign(it, { font: st.font, size: st.size, color: st.color, bold: st.bold, italic: st.italic }); place(it); }
  }
  function startEdit(it) {
    it.editing = true; it.node.classList.add('editing');
    try { it.txt.contentEditable = 'plaintext-only'; } catch { it.txt.contentEditable = 'true'; }
    if (it.txt.contentEditable !== 'plaintext-only') it.txt.contentEditable = 'true';
    it.txt.focus({ preventScroll: true }); reveal(it);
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
      if (e.target.closest('.dup')) { e.preventDefault(); copyOf(it); return; }
      if (it.editing) return;
      if (e.pointerType === 'touch' && !e.isPrimary) { takeBack(); return; }
      const was = st.sel === it; pick(it); e.preventDefault(); const back = { x: it.x, y: it.y, w: it.w, h: it.h, page: it.page };
      let p = st.pages[it.page]; const resize = e.target.classList.contains('handle');
      const box = n.getBoundingClientRect(); const grab = [(e.clientX - box.left) / st.scale, (e.clientY - box.top) / st.scale];
      const o = { w: it.w, h: it.h, sx: e.clientX, sy: e.clientY }; let moved = false;
      // Listen on the window so the drag survives when the item is moved onto another page.
      const move = (ev) => {
        const dx = (ev.clientX - o.sx) / st.scale, dy = (ev.clientY - o.sy) / st.scale;
        if (Math.abs(dx) + Math.abs(dy) > 2 / st.scale) moved = true;
        if (resize) {
          if (it.type === 'image') { const w = Math.max(12, Math.min(p.vw - it.x, o.w + dx)); it.w = w; it.h = (w * o.h) / o.w; }
          else { it.w = Math.max(6, o.w + dx); it.h = Math.max(6, o.h + dy); }
        } else {
          if (!it.cover) { // items can be dragged from one page to another; an edited line stays on its own page
            const over = st.pages.find((q) => { const r = q.wrap.getBoundingClientRect(); return ev.clientY >= r.top && ev.clientY <= r.bottom && ev.clientX >= r.left && ev.clientX <= r.right; });
            if (over && over !== p) { p = over; it.page = st.pages.indexOf(p); p.ov.append(n); }
          }
          const r = p.ov.getBoundingClientRect(); const bw = n.offsetWidth / st.scale, bh = n.offsetHeight / st.scale;
          it.x = Math.max(-bw + 10, Math.min(p.vw - 10, (ev.clientX - r.left) / st.scale - grab[0])); it.y = Math.max(-bh + 10, Math.min(p.vh - 10, (ev.clientY - r.top) / st.scale - grab[1]));
          // keep the page scrolling while dragging near the top or bottom edge of the window
          if (ev.clientY > window.innerHeight - 50) window.scrollBy(0, 14); else if (ev.clientY < 110) window.scrollBy(0, -14);
        }
        place(it);
      };
      const off = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); };
      const up = () => { off(); if (st.undoMark === undo) st.undoMark = null; if (!moved && was && it.type === 'text') startEdit(it); };
      const undo = () => { off(); if (back.page !== it.page) st.pages[back.page].ov.append(n); Object.assign(it, back); place(it); }; if (e.pointerType === 'touch') { st.undoMark = undo; st.undoTap = false; }
      window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    });
  }
  // A second finger means a pinch: whatever the first finger had begun (a black box, a line, a tick, moving something) is undone.
  function takeBack() { const fn = st.undoMark; st.undoMark = null; fn?.(); }
  function bindOverlay(p) {
    const pos = (e) => { const r = p.ov.getBoundingClientRect(); return [(e.clientX - r.left) / st.scale, (e.clientY - r.top) / st.scale]; };
    p.ov.addEventListener('pointerdown', (e) => {
      // Two fingers zoom. The first one may already have started a mark, so that mark is taken back when the second one lands (see bindPinch).
      if (e.target !== p.ov || e.button > 0) return; if (e.pointerType === 'touch' && !e.isPrimary) { takeBack(); return; }
      st.undoMark = null; const finger = e.pointerType === 'touch', mark = (fn, tap) => { if (finger) { st.undoMark = fn; st.undoTap = !!tap; } };
      const [x, y] = pos(e); const t = st.tool; const page = st.pages.indexOf(p);
      if (st.sel) { const had = st.sel.editing; pick(null); if (had || t === 'select') return; }
      if (t === 'text' || t === 'note') {
        e.preventDefault();
        const it = t === 'note' ? addItem({ type: 'text', page, x: x - PADV, y: y - 8, text: '', font: 'Arimo', size: 11, bold: false, italic: false, color: '#1f2937', bg: '#fff3a3' })
          : addItem({ type: 'text', page, x: x - PADV, y: y - st.size * 0.6, text: '', font: st.font, size: st.size, bold: st.bold, italic: st.italic, color: st.color });
        mark(() => { if (it.editing) it.txt.blur(); remove(it); }, true); pick(it); startEdit(it); return;
      }
      if (t === 'check' || t === 'cross' || t === 'dot') { // stays active so several boxes can be ticked in a row
        e.preventDefault(); const z = Math.max(9, st.size * 1.1); const it = addItem({ type: 'stamp', kind: t, page, x: x - z / 2, y: y - z / 2, w: z, h: z, color: st.color }); mark(() => remove(it), true); return;
      }
      if (t === 'date') {
        e.preventDefault(); const it = addItem({ type: 'text', page, x: x - PADV, y: y - st.size * 0.6, text: new Date().toLocaleDateString(), font: st.font, size: st.size, bold: st.bold, italic: st.italic, color: st.color });
        setTool('select'); pick(it); mark(() => { remove(it); setTool('date'); }, true); return;
      }
      if (['whiteout', 'redact', 'hl', 'rect', 'ellipse'].includes(t)) {
        e.preventDefault(); p.ov.setPointerCapture(e.pointerId);
        const it = addItem({ type: t, page, x, y, w: 1, h: 1, color: st.color, stroke: st.stroke });
        const move = (ev) => { const [mx, my] = pos(ev); it.x = Math.max(0, Math.min(x, mx)); it.y = Math.max(0, Math.min(y, my)); it.w = Math.min(p.vw, Math.max(x, mx)) - it.x; it.h = Math.min(p.vh, Math.max(y, my)) - it.y; place(it); };
        const off = () => { p.ov.removeEventListener('pointermove', move); for (const n of ['pointerup', 'pointercancel']) p.ov.removeEventListener(n, up); };
        mark(() => { off(); remove(it); });
        const up = () => { off(); if (it.w < 4 || it.h < 4) remove(it); };
        p.ov.addEventListener('pointermove', move); for (const n of ['pointerup', 'pointercancel']) p.ov.addEventListener(n, up); return;
      }
      if (t === 'arrow') {
        e.preventDefault(); p.ov.setPointerCapture(e.pointerId);
        const g = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
        const it = { type: 'arrow', page, a: [x, y], b: [x, y], color: st.color, width: st.stroke, el: g };
        g.setAttribute('fill', 'none'); g.setAttribute('stroke', it.color); g.setAttribute('stroke-width', it.width); g.setAttribute('stroke-linecap', 'round'); g.setAttribute('stroke-linejoin', 'round'); p.svg.append(g);
        const move = (ev) => { it.b = pos(ev); g.setAttribute('points', arrowPoints(it).map((q) => q.join(',')).join(' ')); };
        const off = () => { p.ov.removeEventListener('pointermove', move); for (const n of ['pointerup', 'pointercancel']) p.ov.removeEventListener(n, up); };
        mark(() => { off(); g.remove(); });
        const up = () => { off(); if (Math.hypot(it.b[0] - it.a[0], it.b[1] - it.a[1]) < 6) g.remove(); else addItem(it); };
        p.ov.addEventListener('pointermove', move); for (const n of ['pointerup', 'pointercancel']) p.ov.addEventListener(n, up); return;
      }
      if (t === 'draw') {
        e.preventDefault(); p.ov.setPointerCapture(e.pointerId);
        const line = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
        const it = { type: 'path', page, pts: [[x, y]], color: st.color, width: st.stroke, el: line };
        line.setAttribute('fill', 'none'); line.setAttribute('stroke', it.color); line.setAttribute('stroke-width', it.width); line.setAttribute('stroke-linecap', 'round'); line.setAttribute('stroke-linejoin', 'round');
        p.svg.append(line);
        const move = (ev) => { const q = pos(ev); const l = it.pts[it.pts.length - 1]; if (Math.hypot(q[0] - l[0], q[1] - l[1]) < 0.8) return; it.pts.push(q); line.setAttribute('points', it.pts.map((a) => a.join(',')).join(' ')); };
        const off = () => { p.ov.removeEventListener('pointermove', move); for (const n of ['pointerup', 'pointercancel']) p.ov.removeEventListener(n, up); };
        mark(() => { off(); line.remove(); });
        const up = () => { off(); if (it.pts.length < 2) line.remove(); else addItem(it); };
        p.ov.addEventListener('pointermove', move); for (const n of ['pointerup', 'pointercancel']) p.ov.addEventListener(n, up);
      }
    });
  }

  /* ----- fill and sign ----- */
  function stampSvg(it) {
    const NS = 'http://www.w3.org/2000/svg'; const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', '0 0 100 100'); svg.setAttribute('preserveAspectRatio', 'none');
    const mk = (tag, attrs) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); svg.append(n); };
    const stroke = { fill: 'none', stroke: it.color, 'stroke-width': 13, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
    if (it.kind === 'check') mk('polyline', { points: STAMP.check.map(([x, y]) => `${x * 100},${y * 100}`).join(' '), ...stroke });
    else if (it.kind === 'cross') { mk('line', { x1: 16, y1: 16, x2: 84, y2: 84, ...stroke }); mk('line', { x1: 84, y1: 16, x2: 16, y2: 84, ...stroke }); }
    else mk('circle', { cx: 50, cy: 50, r: 30, fill: it.color });
    return svg;
  }
  // The mark each tick box or choice button shows in the file (its ZapfDingbats character): 3 or 4 tick, 5 to 8 cross, l dot, n filled square, u diamond, H star.
  const MARKS = { 3: 'check', 4: 'check', 5: 'cross', 6: 'cross', 7: 'cross', 8: 'cross', l: 'dot', n: 'square', u: 'square', H: 'check' };
  function boxLooks() {
    if (!st.looks) st.looks = (async () => { const m = new Map(); const { PDFDict, PDFName } = PDFLib;
      try { const d = await libLoad(st.f); for (const [ref, obj] of d.context.enumerateIndirectObjects()) { if (!(obj instanceof PDFDict)) continue; const mk = obj.lookup(PDFName.of('MK')); if (!(mk instanceof PDFDict)) continue;
        const ca = mk.lookup(PDFName.of('CA')); const ch = ca?.decodeText ? ca.decodeText() : ''; if (ch) m.set(`${ref.objectNumber}R${ref.generationNumber ? ref.generationNumber : ''}`, ch.trim().charAt(0)); } } catch { /* keep the default look */ }
      return m; })();
    return st.looks;
  }
  // Real form fields become live inputs sitting exactly on top of the page.
  async function buildForms(p) {
    try {
      const page = await st.f.pdf.getPage(p.n); const vp = page.getViewport({ scale: 1 });
      const widgets = (st.f.annos?.[p.n] || await page.getAnnotations()).filter((a) => a.subtype === 'Widget' && a.fieldName && !a.hidden && ['Tx', 'Btn', 'Ch'].includes(a.fieldType));
      const host = el('div', { class: 'ed-form' }); const looks = widgets.some((a) => a.fieldType === 'Btn') ? await boxLooks() : null;
      for (const a of widgets) {
        const [x1, y1, x2, y2] = vp.convertToViewportRectangle(a.rect); const x = Math.min(x1, x2), y = Math.min(y1, y2), w = Math.abs(x2 - x1), h = Math.abs(y2 - y1); let c;
        if (a.fieldType === 'Tx') { c = a.multiLine ? el('textarea', { class: 'ff' }) : el('input', { class: 'ff', type: 'text' }); c.value = a.fieldValue || ''; if (a.maxLen) c.maxLength = a.maxLen; }
        else if (a.fieldType === 'Btn' && a.checkBox) c = el('input', { class: 'ff ffc', type: 'checkbox', checked: !!a.fieldValue && a.fieldValue !== 'Off' && a.fieldValue === a.exportValue });
        else if (a.fieldType === 'Btn' && a.radioButton) c = el('input', { class: 'ff ffc', type: 'radio', name: 'ff-' + a.fieldName, value: a.buttonValue ?? '', checked: a.fieldValue != null && a.fieldValue === a.buttonValue });
        else if (a.fieldType === 'Ch') { c = el('select', { class: 'ff', multiple: !!a.multiSelect }); if (a.combo && !a.multiSelect) c.append(el('option', { value: '', text: '' })); const cur = [a.fieldValue].flat(); for (const o of a.options || []) c.append(el('option', { value: o.displayValue, text: o.displayValue, selected: cur.includes(o.exportValue) || cur.includes(o.displayValue) })); }
        else continue;
        // Tick boxes and choice buttons are drawn the way the form itself draws them: a square with a tick, a cross or a dot, or a round button.
        if (c && c.type !== 'text' && a.fieldType === 'Btn') { const mark = MARKS[looks?.get(a.id)] || (a.radioButton ? 'dot' : 'check'); c.classList.add('ffm-' + mark, looks?.get(a.id) === 'l' || (!looks?.has(a.id) && a.radioButton) ? 'ff-round' : 'ff-square'); }
        // pdf.js draws read-only answers on the page itself, so a filled one gets a solid box to hide that copy. Everything else stays see-through,
        // so whatever is printed under an empty field (an old signature, a stamp) is visible while you work.
        if (a.readOnly && (a.fieldType === 'Tx' ? !!a.fieldValue : a.fieldValue && a.fieldValue !== 'Off')) c.classList.add('ff-cover');
        if (a.readOnly) { c.disabled = !st.unlocked; if (!st.unlocked) { c.classList.add('ff-locked'); st.lockNote.hidden = false; } else st.formDirty.add(a.fieldName); }
        c.dataset.name = a.fieldName; c.title = a.alternativeText || a.fieldName; c.setAttribute('aria-label', a.alternativeText || a.fieldName);
        Object.assign(c.style, { left: (x / p.vw) * 100 + '%', top: (y / p.vh) * 100 + '%', width: (w / p.vw) * 100 + '%', height: (h / p.vh) * 100 + '%', fontSize: `calc(${Math.max(6, Math.min(12, h * 0.62))}px * var(--s))` });
        const list = st.form.get(a.fieldName) || []; list.push(c); st.form.set(a.fieldName, list);
        const touched = () => { st.formDirty.add(a.fieldName); if (a.fieldType === 'Tx') for (const o of st.form.get(a.fieldName)) if (o !== c) o.value = c.value; };
        c.addEventListener('input', touched); c.addEventListener('change', touched);
        host.append(c);
      }
      if (host.children.length) { p.hasForm = true; p.ov.prepend(host); }
    } catch { /* no form fields on this page */ }
  }
  async function applyForm(doc) {
    if (!st.formDirty.size && !ui.lock?.checked) return;
    const L = PDFLib; const form = doc.getForm(); const hf = await doc.embedFont(L.StandardFonts.Helvetica);
    for (const name of st.formDirty) {
      const ctrls = st.form.get(name); let fd; try { fd = form.getField(name); } catch { continue; }
      if (fd.isReadOnly()) { if (!st.unlocked) continue; fd.disableReadOnly(); // unlocked by the person: clear the lock on the field and on each of its boxes
        for (const w of fd.acroField.getWidgets()) { const f = w.dict.lookup(L.PDFName.of('F')); if (f instanceof L.PDFNumber) w.dict.set(L.PDFName.of('F'), L.PDFNumber.of(f.asNumber() & ~(64 | 128))); } }
      if (fd instanceof L.PDFTextField) { const v = ctrls[0].value; if (!canEncode(hf, v)) throw new UserError(`The field "${name}" has characters this form's font does not support. Use plain Latin characters, or type onto the page with Add text.`); fd.setText(v || undefined); }
      else if (fd instanceof L.PDFCheckBox) ctrls[0].checked ? fd.check() : fd.uncheck();
      else if (fd instanceof L.PDFRadioGroup) { const on = ctrls.find((c) => c.checked); const opts = fd.getOptions(); if (on) { const v = opts.includes(on.value) ? on.value : opts[ctrls.indexOf(on)]; if (v != null) fd.select(v); } }
      else if (fd instanceof L.PDFDropdown || fd instanceof L.PDFOptionList) { const v = [...ctrls[0].selectedOptions].map((o) => o.value).filter(Boolean); v.length ? fd.select(fd instanceof L.PDFDropdown ? v[0] : v) : fd.clear(); }
    }
    if (ui.lock?.checked) form.flatten();
  }

  // Shaft from a to b, then the two strokes of the head.
  function arrowPoints(it) {
    const [ax, ay] = it.a, [bx, by] = it.b; const L = Math.hypot(bx - ax, by - ay) || 1; const ux = (bx - ax) / L, uy = (by - ay) / L; const hs = Math.max(7, it.width * 4);
    return [[ax, ay], [bx, by], [bx - ux * hs - uy * hs * 0.55, by - uy * hs + ux * hs * 0.55], [bx, by], [bx - ux * hs + uy * hs * 0.55, by - uy * hs - ux * hs * 0.55]];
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
      showHits(p, lines.filter(inkUnder(p)), page, tc);
      p.noText = !p.ov.querySelector('.hit'); if (p.noText && st.scan.on) await scanPage(p); offerScan();
    } catch { p.hitsBuilt = false; }
  }
  // Some files carry text nobody can see (white on white, or left over from the program that made it), and lines made only of dashes. Those are not offered for editing.
  function inkUnder(p) {
    let px = null, W = 0, H = 0; try { const cv = p.canvasBox.querySelector('canvas:last-of-type'), c = document.createElement('canvas'); W = c.width = Math.min(1000, cv.width); H = c.height = Math.round(cv.height * W / cv.width); const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(cv, 0, 0, W, H); px = g.getImageData(0, 0, W, H).data; c.width = 0; } catch { /* not drawn yet: offer every line */ }
    return (ln) => {
      if (!/[\p{L}\p{N}\p{S}]/u.test(ln.str)) return false; if (!px) return true;
      const k = W / p.vw, x0 = Math.max(0, Math.floor(ln.x * k)), x1 = Math.min(W, Math.ceil((ln.x + ln.w) * k)), y0 = Math.max(0, Math.floor((ln.y - 0.85 * ln.fh) * k)), y1 = Math.min(H, Math.ceil((ln.y + 0.25 * ln.fh) * k)); if (x1 <= x0 || y1 <= y0) return true;
      const lo = [255, 255, 255], hi = [0, 0, 0]; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const o = (y * W + x) * 4; for (let c = 0; c < 3; c++) { const v = px[o + c]; if (v < lo[c]) lo[c] = v; if (v > hi[c]) hi[c] = v; } }
      return Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) > 14;
    };
  }
  // Shows the reading offer while the page on screen is a picture.
  function offerScan() { if (st.scan) st.scan.box.hidden = !(st.scan.busy || (st.tool === 'edittext' && currentPage()?.noText)); }
  // The reader stays loaded for the next page and is put away after a minute without use, or when the editor is left.
  async function scanWorker() {
    const s = st.scan; clearTimeout(s.idle); if (s.worker && s.workerLang !== s.lang.value) { s.worker.terminate(); s.worker = null; }
    if (!s.worker) { s.worker = await ocrWorker(s.lang.value); s.workerLang = s.lang.value; }
    s.idle = setTimeout(() => { if (s.inUse) return; s.worker?.terminate(); s.worker = null; }, 60000); return s.worker;
  }
  // Recognizes the words of a scanned page and makes each line tappable, like real text.
  async function scanPage(p) {
    if (p.scanned) return; p.scanned = true; const r = await renderPage(st.f.pdf, p.n, { scale: 300 / 72, maxPixels: 9e6 });
    st.scan.inUse = true; let data; try { ({ data } = await (await scanWorker()).recognize(await canvasBlob(r.canvas, 'image/png'), {}, { blocks: true })); } finally { st.scan.inUse = false; }
    const lines = await (await import('./scanlines.js')).linesFromScan(data, r.canvas, r.scale);
    r.canvas.width = 0; p.ov.querySelector('.ed-hits')?.remove(); showHits(p, lines, null, { styles: {} }); p.noText = !lines.length; return lines.length;
  }
  async function readScan() {
    const s = st.scan; if (s.busy) return; s.busy = true; s.go.disabled = s.lang.disabled = true; s.box.classList.add('busy');
    try {
      s.msg.textContent = t('Loading text recognition…'); await scanWorker();
      s.on = true; let found = 0; for (const p of st.pages.filter((x) => x.noText && x.rendered)) { s.msg.textContent = t('Reading the words on this page…'); p.scanned = false; found += await scanPage(p) || 0; if (!stage.isConnected) { s.worker?.terminate(); return; } }
      if (found) toast('Done. Tap any line to change it.', 'ok'); else toast('No words were found on this page. You can still add new text on top.', 'info');
    } catch (e) { s.on = false; toast(e); }
    s.busy = false; s.go.disabled = s.lang.disabled = false; s.box.classList.remove('busy'); s.msg.textContent = t('This page is a scan or a picture, so its text cannot be edited yet.'); offerScan();
  }
  function showHits(p, lines, page, tc) {
      const host = el('div', { class: 'ed-hits' });
      for (const ln of lines) {
        let name = '', fo = null; if (page) try { fo = page.commonObjs.get(ln.font); name = fo?.name || ''; } catch { /* font not resolved */ }
        // The document's own font: pdf.js has already loaded it for display, and its data can be embedded again on save.
        if (fo && fo.loadedName && fo.data && fo.data.length > 200 && !fo.isType3Font) ln.orig = { family: fo.loadedName, data: fo.data, name };
        const fam = (tc.styles[ln.font]?.fontFamily || '') + ' ' + name;
        if (page) { ln.family = matchFont(name || fam); ln.italic = /italic|oblique/i.test(name); ln.bold = /bold|black|heavy|semibold|demi/i.test(name); } // a scanned line already carries the look that was measured
        const box = el('div', { class: 'hit', title: 'Edit this text', style: { left: ((ln.x - 1) / p.vw) * 100 + '%', top: ((ln.y - 0.9 * ln.fh) / p.vh) * 100 + '%', width: ((ln.w + 2) / p.vw) * 100 + '%', height: ((1.18 * ln.fh) / p.vh) * 100 + '%' } });
        box.dataset.font = name; box.dataset.orig = ln.orig ? '1' : '0';
        // A tap opens the line for editing; a swipe that happens to start on text scrolls the page as usual, and a second finger (pinch) cancels it.
        box.addEventListener('pointerdown', (e) => { e.stopPropagation(); if (e.pointerType === 'mouse') { e.preventDefault(); if (e.button === 0) { if (st.sel) pick(null); editLine(p, ln, box); } return; }
          box._tap = { id: e.pointerId, x: e.clientX, y: e.clientY, at: Date.now(), sy: window.scrollY, sx: stage.scrollLeft }; });
        box.addEventListener('pointerup', (e) => { const t = box._tap; box._tap = null; if (!t || t.id !== e.pointerId || box.hidden) return;
          if (Math.hypot(e.clientX - t.x, e.clientY - t.y) > 12 || Date.now() - t.at > 700 || Math.abs(window.scrollY - t.sy) > 4 || Math.abs(stage.scrollLeft - t.sx) > 4 || (st.lastPinch || 0) > t.at - 400) return;
          e.preventDefault(); e.stopPropagation(); if (st.sel) pick(null); editLine(p, ln, box); });
        box.addEventListener('pointercancel', () => { box._tap = null; });
        host.append(box);
      }
      p.ov.prepend(host);
  }
  function sampleColours(p, x, y, w, h) {
    const hex = (c) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
    try {
      const cv = p.canvasBox.querySelector('canvas:last-of-type'); const k = cv.width / p.vw;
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
  // Runs straight away inside the tap, with no waiting, so phones open the keyboard on the line (they only do that during the tap itself).
  // Each line opens once: the hit area is hidden at the start, so quick repeated taps cannot open the same line twice.
  function editLine(p, ln, box) {
    if (box.hidden) return; box.hidden = true;
    const page = st.pages.indexOf(p); const top = ln.top != null ? ln.top - 1 : ln.y - 0.9 * ln.fh, h = ln.top != null ? ln.tall + 2 : 1.18 * ln.fh; const c = ln.fg ? { fg: ln.fg, bg: ln.bg } : sampleColours(p, ln.x - 1, top, ln.w + 2, h);
    const cover = addItem({ type: 'cover', page, x: ln.x - 1, y: top, w: ln.w + 2, h, color: c.bg, hit: box });
    const size = Math.round(ln.fh * 100) / 100; const style = { font: ln.family, bold: ln.bold, italic: ln.italic, orig: ln.orig || null };
    const known = bases.get(fontSpec(style, 100));
    const it = addItem({ type: 'text', page, x: ln.x - PADV, y: ln.y - PADV - (known ?? 0.93) * size, text: ln.str, ...style, size, color: c.fg, cover });
    pick(it); startEdit(it);
    // The exact baseline of the document's font is measured afterwards and the line nudged into place, keeping the keyboard and cursor where they are.
    if (known == null) fontBase(style).then((base) => { if (st.items.includes(it)) { it.y = ln.y - PADV - base * size; place(it); } }).catch(() => {});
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
  let told = false; // said once per document: the signature lands in the middle of the page, and it is not obvious that it can be moved
  async function addSignature() { const blob = await signatureDialog(); if (!blob) return; await placeImage(blob, 170); if (!told) { told = true; toast('Drag your signature to the line. Pull the round corner to change its size.', 'info'); } }
  // What has been added or typed in since the last time it was saved.
  const work = () => JSON.stringify([st.items.map((i) => [i.type, i.page, i.x, i.y, i.w, i.h, i.text, i.color, i.size, i.points?.length]), [...st.formDirty].map((n) => [n, ...(st.form.get(n) || []).map((c) => c.type === 'checkbox' || c.type === 'radio' ? c.checked : c.value)])]);
  let kept = ''; setUnsaved(() => body.isConnected && !!body.querySelector('.ed-page') && (st.items.length > 0 || st.formDirty.size > 0) && work() !== kept);

  /* ----- save ----- */
  async function save() {
    pick(null);
    if (!st.items.length && !st.formDirty.size && !ui.lock?.checked) {
      if (redact) return toast(new UserError('Drag over at least one area to redact first.'));
      // Nothing changed: the original file is offered as it is, so it can still be saved to the account, shared or downloaded.
      const view = [...body.childNodes]; const back = btn('Keep editing', { class: 'ghost', onclick: () => { body.replaceChildren(...view); layout(); } });
      const res = resultsView([{ name: st.f.name, blob: new Blob([st.f.bytes], { type: 'application/pdf' }) }], { onReset: () => { forgetPdf(); [...root.querySelectorAll('.tool-body')].forEach((n) => n.remove()); editor(root, { mode }); }, note: 'Nothing was changed, so this is your original file.' });
      res.lastChild.prepend(back); body.replaceChildren(res); return;
    }
    for (const it of st.items) if (it.type === 'text') { it.bw = it.node.offsetWidth / st.scale; it.bh = it.node.offsetHeight / st.scale; }
    const view = [...body.childNodes]; const prog = progressView('Saving…'); body.replaceChildren(prog.node);
    try {
      const blob = redact ? await exportRedacted(prog.set) : await exportEdited(prog.set); kept = work();
      const back = btn('Keep editing', { class: 'ghost', onclick: () => { body.replaceChildren(...view); layout(); } });
      const res = resultsView([{ name: baseName(st.f.name) + (redact ? '-redacted.pdf' : '-edited.pdf'), blob, replaces: st.savedId, replacesName: st.savedName }], { onReset: () => { forgetPdf(); [...root.querySelectorAll('.tool-body')].forEach((n) => n.remove()); editor(root, { mode }); },
        note: redact ? 'Redacted pages were rebuilt as images. The covered content is permanently removed from them.' : null });
      res.lastChild.prepend(back); body.replaceChildren(res);
    } catch (e) { body.replaceChildren(...view); layout(); toast(e); }
  }
  async function exportEdited(prog) {
    const { StandardFonts, degrees, rgb, LineCapStyle } = PDFLib;
    const doc = await libLoad(st.f); const fonts = {};
    const font = async (it) => {
      const url = fontUrl(it);
      if (!fonts[url]) { await loadScript(vendorUrl('fontkit.min.js')); doc.registerFontkit(window.fontkit); fonts[url] = await doc.embedFont(await fetch(url).then((r) => r.arrayBuffer()), { subset: false }); }
      return fonts[url];
    };
    const origs = new Map();
    const origFont = async (o) => {
      if (!origs.has(o.family)) { let ef = null; try { await loadScript(vendorUrl('fontkit.min.js')); doc.registerFontkit(window.fontkit); ef = await doc.embedFont(o.data.slice(), { subset: false }); ef.widthOfTextAtSize('a', 10); } catch { ef = null; } origs.set(o.family, ef); }
      return origs.get(o.family);
    };
    await applyForm(doc);
    for (const [i, it] of st.items.entries()) {
      prog(i / st.items.length);
      const pg = doc.getPage(it.page); const { R } = pageView(pg); const rot = degrees(R);
      if (it.type === 'cover') { const a = viewToPdf(pg, it.x, it.y + it.h); pg.drawRectangle({ x: a.x, y: a.y, width: it.w, height: it.h, color: hexRgb(it.color), rotate: rot }); }
      else if (it.type === 'whiteout') { const a = viewToPdf(pg, it.x, it.y + it.h); pg.drawRectangle({ x: a.x, y: a.y, width: it.w, height: it.h, color: rgb(1, 1, 1), rotate: rot }); }
      else if (it.type === 'image') { const img = it.jpg ? await doc.embedJpg(it.bytes) : await doc.embedPng(it.bytes); const a = viewToPdf(pg, it.x, it.y + it.h); pg.drawImage(img, { x: a.x, y: a.y, width: it.w, height: it.h, rotate: rot }); }
      else if (it.type === 'stamp') {
        const P = (fx, fy) => viewToPdf(pg, it.x + fx * it.w, it.y + fy * it.h); const th = Math.max(0.8, Math.min(it.w, it.h) * 0.13); const col = hexRgb(it.color);
        const seg = (a, b) => pg.drawLine({ start: P(...a), end: P(...b), thickness: th, color: col, lineCap: LineCapStyle.Round });
        if (it.kind === 'check') { seg(STAMP.check[0], STAMP.check[1]); seg(STAMP.check[1], STAMP.check[2]); }
        else if (it.kind === 'cross') { seg([0.16, 0.16], [0.84, 0.84]); seg([0.84, 0.16], [0.16, 0.84]); }
        else { const c = P(0.5, 0.5), r = Math.min(it.w, it.h) * 0.3; pg.drawEllipse({ x: c.x, y: c.y, xScale: r, yScale: r, color: col }); }
      }
      else if (it.type === 'hl') { const a = viewToPdf(pg, it.x, it.y + it.h); pg.drawRectangle({ x: a.x, y: a.y, width: it.w, height: it.h, color: rgb(1, 0.88, 0.2), opacity: 0.45, blendMode: PDFLib.BlendMode.Multiply, rotate: rot }); }
      else if (it.type === 'rect') { const k = it.stroke / 2; const a = viewToPdf(pg, it.x + k, it.y + it.h - k); pg.drawRectangle({ x: a.x, y: a.y, width: Math.max(1, it.w - it.stroke), height: Math.max(1, it.h - it.stroke), borderColor: hexRgb(it.color), borderWidth: it.stroke, rotate: rot }); }
      else if (it.type === 'ellipse') { const c = viewToPdf(pg, it.x + it.w / 2, it.y + it.h / 2); const rx = Math.max(1, (it.w - it.stroke) / 2), ry = Math.max(1, (it.h - it.stroke) / 2); const flip = R === 90 || R === 270; pg.drawEllipse({ x: c.x, y: c.y, xScale: flip ? ry : rx, yScale: flip ? rx : ry, borderColor: hexRgb(it.color), borderWidth: it.stroke }); }
      else if (it.type === 'arrow') { const pts = arrowPoints(it); for (let k = 1; k < pts.length; k++) pg.drawLine({ start: viewToPdf(pg, ...pts[k - 1]), end: viewToPdf(pg, ...pts[k]), thickness: it.width, color: hexRgb(it.color), lineCap: LineCapStyle.Round }); }
      else if (it.type === 'path') { for (let k = 1; k < it.pts.length; k++) pg.drawLine({ start: viewToPdf(pg, ...it.pts[k - 1]), end: viewToPdf(pg, ...it.pts[k]), thickness: it.width, color: hexRgb(it.color), lineCap: LineCapStyle.Round }); }
      else if (it.type === 'text') {
        if (it.bg) { const a = viewToPdf(pg, it.x, it.y + it.bh); pg.drawRectangle({ x: a.x, y: a.y, width: it.bw, height: it.bh, color: hexRgb(it.bg), rotate: rot }); }
        const f = await font(it); const base = await fontBase(it); const lines = it.text.split('\n'); const baseY = it.y + PADV + base * it.size;
        const of = it.orig ? await origFont(it.orig) : null;
        // Split each line into runs: the document's own font where it has the character, the bundled font otherwise.
        const runsOf = (l) => { const out = []; for (const ch of l) { const use = of && canEncode(of, ch) ? of : f; if (out.length && out[out.length - 1][0] === use) out[out.length - 1][1] += ch; else out.push([use, ch]); } return out; };
        const ok = lines.every((l) => runsOf(l).every(([font, txt]) => canEncode(font, txt)));
        if (ok) lines.forEach((l, k) => {
          let dx = 0;
          for (const [font, txt] of runsOf(l)) { const a = viewToPdf(pg, it.x + PADV + dx, baseY + k * LH * it.size); pg.drawText(txt, { x: a.x, y: a.y, size: it.size, font, color: hexRgb(it.color), rotate: rot }); dx += font.widthOfTextAtSize(txt, it.size); }
        });
        else {
          // Characters outside the standard PDF fonts (other scripts, emoji): place them as a sharp image instead.
          const K = 4, w = Math.max(4, it.bw), h = Math.max(4, it.bh); const c = document.createElement('canvas'); c.width = Math.ceil(w * K); c.height = Math.ceil(h * K);
          const g = c.getContext('2d'); g.font = `${it.italic ? 'italic ' : ''}${it.bold ? '700' : '400'} ${it.size * K}px ${cssFamily(it)}`; g.fillStyle = it.color; g.textBaseline = 'alphabetic';
          lines.forEach((l, k) => g.fillText(l, PADV * K, (PADV + base * it.size + k * LH * it.size) * K));
          const img = await doc.embedPng(await blobBytes(await canvasBlob(c, 'image/png'))); const a = viewToPdf(pg, it.x, it.y + h); pg.drawImage(img, { x: a.x, y: a.y, width: w, height: h, rotate: rot });
        }
      }
    }
    return saveDoc(doc);
  }
  // Looks through the words of every page for numbers, addresses and names that should not be shared, and puts a box over each one the person keeps ticked.
  async function findPrivate() {
    const own = el('input', { class: 'input', type: 'text', placeholder: t('For example: Sam Lee, 12 Pine Road'), autocomplete: 'off' }), P = await import('./private.js');
    const asked = await modal('Find private details', el('div', {}, el('p', { class: 'muted', text: 'Social Insurance Numbers, bank cards, emails, phone numbers, postal codes and dates are found for you. Add your own words too, if you like.' }), field('Your own words (separate with commas)', own)), [{ label: 'Cancel' }, { label: 'Look for them', primary: true, value: () => own.value }]); if (asked == null) return;
    const words = asked.split(/[,;\n]/).map((w) => w.trim()).filter(Boolean), view = [...body.childNodes], prog = progressView('Looking through the pages…'), all = []; body.replaceChildren(prog.node); let reader = null, pictures = 0;
    try { for (let n = 1; n <= st.f.pages; n++) { prog.set((n - 1) / st.f.pages, `Page ${n} of ${st.f.pages}`); const page = await st.f.pdf.getPage(n), vp = page.getViewport({ scale: 1 }); let lines = P.linesOf(await page.getTextContent(), vp);
        if (lines.reduce((k, l) => k + l.text.trim().length, 0) < 12) { pictures++; reader = reader || await ocrWorker('eng+fra'); const r = await renderPage(st.f.pdf, n, { scale: 200 / 72, maxPixels: 7e6 }), { data } = await reader.recognize(await canvasBlob(r.canvas, 'image/png'), {}, { text: true, blocks: true }); lines = [];
          for (const b of data.blocks || []) for (const q of b.paragraphs || []) for (const l of q.lines || []) { let text = ''; const at = []; for (const w of l.words || []) { if (text) { text += ' '; at.push(null); } const x0 = w.bbox.x0 / r.scale, x1 = w.bbox.x1 / r.scale, y = w.bbox.y1 / r.scale, box = { size: (w.bbox.y1 - w.bbox.y0) / r.scale, y, yb: y }; for (let k = 0; k < w.text.length; k++) at.push({ x0: x0 + (x1 - x0) * k / w.text.length, x1: x0 + (x1 - x0) * (k + 1) / w.text.length, w: box }); text += w.text; } lines.push({ text, at }); } r.canvas.width = 0; }
        for (const h of P.matchIn(lines, P.KINDS.map((k) => k[0]), words)) all.push({ ...h, page: n - 1 }); }
    } catch (e) { body.replaceChildren(...view); layout(); reader?.terminate(); return toast(e); }
    reader?.terminate(); body.replaceChildren(...view); layout(); const fresh = all.filter((h) => !st.items.some((i) => i.page === h.page && Math.abs(i.x - h.x) < 3 && Math.abs(i.y - h.y) < 3));
    if (!fresh.length) return toast(all.length ? 'Everything found is already covered.' : pictures ? 'Nothing found. Some pages are pictures, so look over them yourself too.' : 'Nothing found. Look over the pages yourself too, names and addresses are not found by themselves.', 'info');
    const names = Object.fromEntries([...P.KINDS.map((k) => [k[0], k[1]]), ['own', 'Your own words']]), groups = [...new Set(fresh.map((h) => h.kind))].map((k) => { const list = fresh.filter((h) => h.kind === k), rows = list.map((h) => ({ h, c: el('input', { type: 'checkbox', checked: k !== 'date' && k !== 'postal' }) })), top = el('input', { type: 'checkbox', checked: rows[0].c.checked, onchange: () => { rows.forEach((q) => { q.c.checked = top.checked; }); } });
      rows.forEach((q) => q.c.addEventListener('change', () => { top.checked = rows.every((z) => z.c.checked); })); return { rows, node: el('div', { class: 'pv-group' }, el('label', { class: 'check pv-top' }, top, el('span', {}, document.createTextNode(`${t(names[k])} (${list.length})`))), rows.map(({ h, c }) => el('label', { class: 'check pv-row' }, c, el('span', {}, document.createTextNode(h.text)), el('small', { class: 'muted' }, document.createTextNode(`${t('Page')} ${h.page + 1}`))))) }; });
    const go = await modal('Choose what to cover', el('div', { class: 'pv-list' }, el('p', { class: 'muted', text: 'Untick anything you want to keep. Names and addresses are not found by themselves, so look over the pages too.' }), groups.map((g) => g.node)), [{ label: 'Cancel' }, { label: 'Cover these', primary: true, value: () => true }]); if (!go) return;
    const chosen = groups.flatMap((g) => g.rows.filter((q) => q.c.checked).map((q) => q.h)); for (const h of chosen) addItem({ type: 'redact', page: h.page, x: Math.max(0, h.x), y: Math.max(0, h.y), w: h.w, h: h.h, color: '#000' }); if (chosen.length) toast(chosen.length === 1 ? '1 detail is covered. Check it, then press Redact and save.' : `${chosen.length} details are covered. Check them, then press Redact and save.`, 'ok');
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
const SIG_KEY = 'pdftools.sigs';
const savedSigs = () => { try { return JSON.parse(localStorage.getItem(SIG_KEY) || '[]'); } catch { return []; } };
const storeSigs = (list) => { try { localStorage.setItem(SIG_KEY, JSON.stringify(list.slice(0, 4))); } catch { /* storage unavailable */ } changed(); };
const dataUrlBlob = (u) => fetch(u).then((r) => r.blob());
function signatureDialog() {
  const W = 640, H = 240; let mode = 'draw', ink = '#111827', dirty = false, upload = null, close = null;
  const remember = el('input', { type: 'checkbox' });
  const keep = (url) => { if (remember.checked && url.length < 400000) storeSigs([url, ...savedSigs().filter((u) => u !== url)]); };
  const cv = el('canvas', { class: 'sig-pad', width: W, height: H }); const g = cv.getContext('2d');
  const name = el('input', { class: 'input', type: 'text', placeholder: 'Type your name', maxLength: 60 });
  // Handwriting styles, the most signature-like first. SIZE evens out how large each font draws at the same point size.
  const STYLES = ['Mr Dafoe', 'Herr Von Muellerhoff', 'Mrs Saint Delafield', 'Allison', 'Monsieur La Doulaise', 'La Belle Aurore', 'Cedarville Cursive', 'Great Vibes', 'Sacramento', 'Dancing Script', 'Caveat', 'Homemade Apple']; let face = STYLES[0];
  const SIZE = { 'Homemade Apple': 0.7, 'La Belle Aurore': 0.85, 'Cedarville Cursive': 0.85, 'Herr Von Muellerhoff': 1.15, 'Mrs Saint Delafield': 1.15, 'Allison': 1.1, 'Monsieur La Doulaise': 1.05 };
  // Each preview shrinks its text until the whole name fits.
  const fit = () => requestAnimationFrame(() => [...preview.children].forEach((b) => { let px = 34 * (SIZE[b.dataset.f] || 1); b.style.fontSize = px + 'px'; while (b.scrollWidth > b.clientWidth + 1 && px > 12) { px -= 2; b.style.fontSize = px + 'px'; } }));
  const preview = el('div', { class: 'sig-styles' }, STYLES.map((f) => el('button', { type: 'button', class: 'sig-style' + (f === face ? ' on' : ''), 'data-f': f, title: f, style: { fontFamily: `"${f}", cursive` }, text: 'Your name', onclick: (e) => { face = f; [...preview.children].forEach((b) => b.classList.toggle('on', b === e.currentTarget)); } })));
  Promise.all(STYLES.map((f) => document.fonts?.load(`40px "${f}"`).catch(() => {}))).then(fit);
  const file = el('input', { class: 'input', type: 'file', accept: 'image/*', onchange: () => { upload = file.files[0] || null; } });
  g.lineCap = g.lineJoin = 'round'; g.lineWidth = 3.2;
  let last = null;
  const at = (e) => { const r = cv.getBoundingClientRect(); return [((e.clientX - r.left) * W) / r.width, ((e.clientY - r.top) * H) / r.height]; };
  // Drawing works like a pen: smooth curves, a thicker line when moving slowly and a thinner one when moving fast (or the stylus's own pressure).
  let mid = null, width = 3.2, when = 0;
  cv.addEventListener('pointerdown', (e) => { e.preventDefault(); cv.setPointerCapture(e.pointerId); last = mid = at(e); when = e.timeStamp; width = 3.4; g.strokeStyle = ink; g.fillStyle = ink; g.beginPath(); g.arc(last[0], last[1], 1.7, 0, 7); g.fill(); dirty = true; });
  cv.addEventListener('pointermove', (e) => { if (!last) return; const pts = e.getCoalescedEvents ? e.getCoalescedEvents() : [e]; for (const ev of pts.length ? pts : [e]) {
    const p = at(ev), d = Math.hypot(p[0] - last[0], p[1] - last[1]); if (d < 0.8) continue; const v = d / Math.max(1, ev.timeStamp - when); when = ev.timeStamp;
    const target = ev.pressure && ev.pointerType === 'pen' ? 1.2 + ev.pressure * 4 : Math.max(1.4, Math.min(4.6, 4.6 - v * 1.4)); width += (target - width) * 0.35;
    const nm = [(last[0] + p[0]) / 2, (last[1] + p[1]) / 2]; g.lineWidth = width; g.beginPath(); g.moveTo(...mid); g.quadraticCurveTo(last[0], last[1], nm[0], nm[1]); g.stroke(); mid = nm; last = p; } });
  const lift = () => { if (last && mid) { g.beginPath(); g.moveTo(...mid); g.lineTo(...last); g.stroke(); } last = mid = null; };
  cv.addEventListener('pointerup', lift); cv.addEventListener('pointercancel', lift);
  name.addEventListener('input', () => { [...preview.children].forEach((b) => { b.textContent = name.value || 'Your name'; }); fit(); });
  const panes = { draw: el('div', {}, cv, btn('Clear', { class: 'ghost', onclick: () => { g.clearRect(0, 0, W, H); dirty = false; } })), type: el('div', {}, name, preview), upload: el('div', {}, file, el('p', { class: 'muted', text: 'A photo of your signature on white paper works. PNG with a transparent background looks best.' })) };
  const savedPane = el('div', { class: 'sig-saved' });
  const drawSaved = () => {
    const list = savedSigs();
    savedPane.replaceChildren(...(list.length ? list.map((u) => el('div', { class: 'sig-card' },
      el('button', { type: 'button', class: 'sig-use', title: 'Use this signature', onclick: async () => close(await dataUrlBlob(u)) }, el('img', { src: u, alt: 'Saved signature' })),
      el('button', { type: 'button', class: 'sig-del', title: 'Delete saved signature', 'aria-label': 'Delete saved signature', onclick: () => { storeSigs(savedSigs().filter((x) => x !== u)); drawSaved(); } }, icon('x', 12)))) : [el('p', { class: 'muted', text: 'No saved signatures yet. Draw or type one and tick "Save on this device".' })]));
  };
  panes.saved = savedPane; drawSaved();
  const tabs = el('div', { class: 'tabs' }); const host = el('div', { class: 'sig-host' });
  const show = (m) => { mode = m; host.replaceChildren(panes[m]); if (m === 'type') fit(); [...tabs.children].forEach((b) => b.classList.toggle('on', b.dataset.m === m)); };
  for (const [m, t] of [...(savedSigs().length ? [['saved', 'Saved']] : []), ['draw', 'Draw'], ['type', 'Type'], ['upload', 'Upload']]) { const b = btn(t, { class: 'tab', onclick: () => show(m) }); b.dataset.m = m; tabs.append(b); }
  const inks = el('div', { class: 'row gap' }, ['#111827', '#1d4ed8'].map((c) => el('button', { type: 'button', class: 'ink', style: { background: c }, title: 'Ink colour', 'aria-label': 'Ink colour', onclick: () => { ink = c; preview.style.color = c; [...preview.children].forEach((b) => { b.style.color = c; }); } })));
  show(savedSigs().length ? 'saved' : 'draw');
  const trim = (c) => {
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let x0 = c.width, y0 = c.height, x1 = 0, y1 = 0;
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < x0) return null; const m = 6; x0 = Math.max(0, x0 - m); y0 = Math.max(0, y0 - m); x1 = Math.min(c.width - 1, x1 + m); y1 = Math.min(c.height - 1, y1 + m);
    const o = document.createElement('canvas'); o.width = x1 - x0 + 1; o.height = y1 - y0 + 1; o.getContext('2d').drawImage(c, x0, y0, o.width, o.height, 0, 0, o.width, o.height); return o;
  };
  const result = () => {
    if (mode === 'saved') { toast(new UserError('Tap a saved signature to use it.')); return undefined; }
    if (mode === 'upload') {
      if (!upload) { toast(new UserError('Select an image of your signature.')); return undefined; }
      if (remember.checked) { const fr = new FileReader(); fr.onload = () => keep(fr.result); fr.readAsDataURL(upload); }
      return upload;
    }
    let c = cv;
    if (mode === 'type') {
      if (!name.value.trim()) { toast(new UserError('Type your name first.')); return undefined; }
      // The canvas is sized to the whole name, swashes included, so long names are never cut off.
      const text = name.value.trim(), px = Math.round(150 * (SIZE[face] || 1)); c = document.createElement('canvas'); let x = c.getContext('2d'); x.font = `${px}px "${face}", Caveat, cursive`;
      const m = x.measureText(text), left = Math.ceil(m.actualBoundingBoxLeft || 0) + 30, w = Math.ceil(left + (m.actualBoundingBoxRight || m.width) + 30), up = Math.ceil(m.actualBoundingBoxAscent || px) + 30, h = up + Math.ceil(m.actualBoundingBoxDescent || px * 0.4) + 30;
      const k = Math.min(1, 5000 / w); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); x = c.getContext('2d'); x.scale(k, k);
      x.font = `${px}px "${face}", Caveat, cursive`; x.fillStyle = ink; x.textBaseline = 'alphabetic'; x.fillText(text, left, up);
    } else if (!dirty) { toast(new UserError('Draw your signature first.')); return undefined; }
    const t = trim(c); if (!t) return undefined; keep(t.toDataURL('image/png')); return canvasBlob(t, 'image/png');
  };
  const rememberRow = el('label', { class: 'check' }, remember, el('span', { text: 'Save on this device for next time (also handy for initials)' }));
  return modal('Add your signature', el('div', {}, tabs, host, inks, rememberRow), [{ label: 'Cancel', value: () => null }, { label: 'Use signature', primary: true, value: result }], (c) => { close = c; });
}
