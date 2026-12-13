// Word (.docx) to PDF, on the device. The document is laid out by the browser (with the docx-preview library), then every
// piece of text, picture, table line and shading is copied to PDF pages at the place the browser put it. Text stays real text:
// sharp, selectable and searchable. Letters that the bundled fonts do not have (other scripts, emoji) are drawn as small pictures.
import { PDFLib, UserError, el, btn, dropzone, loadScript, vendorUrl, saveDoc, baseName, progressView, resultsView, toast, t } from './core.js';

const { PDFDocument, rgb } = PDFLib;
const PT = 0.75; // CSS pixels to PDF points
export const isDocx = (file) => /\.docx$/i.test(file.name || '') || file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

// Fonts we carry that match the widths of common Word fonts, so lines break where Word breaks them.
const FAMILIES = [[/courier|consolas|cousine|mono/, 'Cousine', 'cousine'], [/cambria|caladea/, 'Caladea', 'caladea'], [/georgia|gelasio/, 'Gelasio', 'gelasio'], [/garamond/, 'EB Garamond', 'eb-garamond'],
  [/calibri|carlito|aptos/, 'Carlito', 'carlito'], [/roboto/, 'Roboto', 'roboto'], [/open ?sans/, 'Open Sans', 'open-sans'], [/lato/, 'Lato', 'lato'], [/montserrat/, 'Montserrat', 'montserrat'],
  [/merriweather/, 'Merriweather', 'merriweather'], [/arial|helvet|arimo|verdana|tahoma|segoe|trebuchet|century gothic|sans/, 'Arimo', 'arimo'], [/times|tinos|palatino|book|century|minion|serif/, 'Tinos', 'tinos']];
const family = (name) => { const n = name.toLowerCase(); for (const [re, key, file] of FAMILIES) if (re.test(n) && !(key === 'Tinos' && /sans/.test(n))) return { key, file }; return { key: 'Carlito', file: 'carlito' }; };
const colour = (c) => { const m = /rgba?\(([^)]+)\)/.exec(c || ''); if (!m) return null; const [r, g, b, a = 1] = m[1].split(/[,/ ]+/).filter(Boolean).map(Number); return a < 0.05 ? null : { c: rgb(r / 255, g / 255, b / 255), a }; };

// CSS counters (numbered lists) worked out by hand, because the text of a ::before label cannot be read from the page.
const roman = (n) => { const map = [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']]; let s = ''; for (const [v, r] of map) while (n >= v) { s += r; n -= v; } return s; };
const alpha = (n) => { let s = ''; while (n > 0) { n--; s = String.fromCharCode(97 + (n % 26)) + s; n = Math.floor(n / 26); } return s; };
const numeral = (n, style) => (/upper-roman/.test(style) ? roman(n).toUpperCase() : /lower-roman/.test(style) ? roman(n) : /upper-(alpha|latin)/.test(style) ? alpha(n).toUpperCase() : /lower-(alpha|latin)/.test(style) ? alpha(n) : /leading-zero/.test(style) ? String(n).padStart(2, '0') : String(n));
const pairs = (v) => { const out = []; if (!v || v === 'none') return out; const p = v.trim().split(/\s+/); for (let i = 0; i < p.length; i++) { const next = p[i + 1]; if (next != null && /^-?\d+$/.test(next)) { out.push([p[i], +next]); i++; } else out.push([p[i], null]); } return out; };
function labels(root) {
  const counters = new Map(); const bump = (cs) => { for (const [k, v] of pairs(cs.counterReset)) counters.set(k, v ?? 0); for (const [k, v] of pairs(cs.counterSet)) counters.set(k, v ?? 0); for (const [k, v] of pairs(cs.counterIncrement)) counters.set(k, (counters.get(k) || 0) + (v ?? 1)); };
  const off = document.createElement('style'); off.textContent = '.pm-nolabel::before{content:none!important}'; root.append(off);
  for (const node of root.querySelectorAll('p, li, h1, h2, h3, h4, h5, h6')) {
    bump(getComputedStyle(node)); const b = getComputedStyle(node, '::before'); if (!b.content || b.content === 'none' || b.content === 'normal') continue;
    bump(b); let text = '';
    for (const m of b.content.matchAll(/"((?:[^"\\]|\\.)*)"|counter\(\s*([^,)\s]+)\s*(?:,\s*([^)]+))?\)/g)) text += m[1] != null ? m[1].replace(/\\([0-9a-fA-F]{1,6})\s?/g, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/\\(.)/g, '$1') : numeral(counters.get(m[2]) || 0, m[3] || 'decimal');
    // Word's bullet letters live in the private part of the Symbol and Wingdings fonts: swapped for the ordinary signs.
    text = text.replace(/\t/g, '').replace(/[\uf000-\uf0ff]/g, (ch) => ({ '\uf0b7': '\u2022', '\uf0a7': '\u25aa', '\uf0fc': '\u2713', '\uf0d8': '\u2022', '\uf02d': '\u2013' })[ch] || '\u2022'); if (/^o$/.test(text.trim()) && /courier/i.test(b.fontFamily)) text = '\u25e6';
    const span = document.createElement('span'); span.textContent = text; span.className = 'pm-label'; const hang = -parseFloat(getComputedStyle(node).textIndent) || 0;
    for (const k of ['fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'color', 'whiteSpace', 'display', 'minWidth', 'width', 'textIndent', 'marginLeft', 'marginRight', 'paddingRight', 'textAlign', 'float', 'position', 'left', 'tabSize', 'letterSpacing']) span.style[k] = b[k];
    if (/symbol|wingdings/i.test(b.fontFamily)) span.style.fontFamily = 'Arial';
    span.style.textIndent = '0'; if (hang > 0) { span.style.display = 'inline-block'; span.style.minWidth = hang + 'px'; span.style.whiteSpace = 'nowrap'; }
    node.classList.add('pm-nolabel'); node.prepend(span);
    // Word puts no gap between neighbouring items of the same list.
    const next = node.nextElementSibling; if (next && /list/i.test(node.className) && next.className.replace(' pm-nolabel', '') === node.className.replace(' pm-nolabel', '')) { node.style.marginBottom = '0'; next.style.marginTop = '0'; }
  }
}

// A place off screen where a document is laid out by the browser, in its own shadow tree so the site's styles cannot change how it looks.
export function stage() {
  const host = el('div', { 'aria-hidden': 'true', style: { position: 'fixed', left: '-30000px', top: '0', width: '3000px', height: '10px', overflow: 'hidden', pointerEvents: 'none' } }); document.body.append(host);
  const root = host.attachShadow({ mode: 'open' }); const base = document.createElement('style');
  base.textContent = ':host{all:initial} .pm-doc{font-family:Calibri;font-size:11pt;color:#000;line-height:normal;text-align:left;font-variant-ligatures:none;font-feature-settings:"liga" 0,"clig" 0,"dlig" 0,"calt" 0} .pm-doc section.docx{position:relative;box-sizing:border-box;background:#fff;margin:0 0 40px;display:block} .pm-doc header,.pm-doc footer{position:absolute;margin:0!important;min-height:0!important} .pm-doc img{max-width:none}';
  const holder = document.createElement('div'); holder.className = 'pm-doc'; root.append(base, holder); return { host, holder };
}

export async function docxToPdf(file, onProgress = () => {}) {
  await loadScript(vendorUrl('jszip.min.js')); await loadScript(vendorUrl('docx-preview.min.js'));
  const { host, holder } = stage();
  try {
    onProgress(0.05, 'Reading the document');
    try { await window.docx.renderAsync(await file.arrayBuffer(), holder, null, { inWrapper: false, breakPages: true, ignoreLastRenderedPageBreak: true, renderHeaders: true, renderFooters: true, renderFootnotes: true, useBase64URL: true, experimental: true, className: 'docx' }); }
    catch { throw new UserError(`"${file.name}" could not be read as a Word document. Only .docx files work; older .doc files need to be saved as .docx first.`); }
    if (!holder.querySelector('section.docx')) throw new UserError(`"${file.name}" has no pages to convert.`);
    labels(holder);
    return await layoutToPdf(holder, file, onProgress);
  } finally { host.remove(); }
}

// Copies a laid-out document (one or more <section class="docx"> pages-worth of content) onto PDF pages: every piece of text,
// picture, line and shading goes where the browser put it. Used for Word documents and for spreadsheets.
export async function layoutToPdf(holder, file, onProgress = () => {}) {
  await loadScript(vendorUrl('fontkit.min.js'));
  {
    const sections = [...holder.querySelectorAll('section.docx')];
    // Every piece of text is switched to the bundled font that matches its Word font, so the browser measures with the font the PDF will use.
    const used = new Map(); const styleOf = new Map();
    const walker = document.createTreeWalker(holder, NodeFilter.SHOW_TEXT); const texts = [];
    for (let n = walker.nextNode(); n; n = walker.nextNode()) { if (!n.nodeValue.trim() || n.parentElement.closest('style')) continue; texts.push(n);
      const p = n.parentElement; if (styleOf.has(p)) continue; const cs = getComputedStyle(p); const fam = family(cs.fontFamily.split(',')[0].replace(/["']/g, '')); const bold = (+cs.fontWeight || 400) >= 600, italic = cs.fontStyle !== 'normal';
      const variant = `${fam.file}-${bold ? 700 : 400}${italic ? 'i' : ''}`; p.style.fontFamily = `"Doc ${fam.key}", sans-serif`; styleOf.set(p, { variant, css: `${italic ? 'italic ' : ''}${bold ? 700 : 400} 16px "Doc ${fam.key}"` }); used.set(variant, styleOf.get(p).css); }
    await Promise.all([...used.values()].map((css) => document.fonts.load(css, 'Aa').catch(() => {}))); await document.fonts.ready;
    await Promise.all([...holder.querySelectorAll('img')].map((i) => (i.complete ? null : new Promise((d) => { i.onload = i.onerror = d; }))));

    const pdf = await PDFDocument.create(); pdf.registerFontkit(window.fontkit); const fonts = new Map();
    const fontFor = async (variant) => { if (!fonts.has(variant)) { const f = await pdf.embedFont(new Uint8Array(await (await fetch(vendorUrl(`fonts/doc/${variant}.ttf`))).arrayBuffer()), { subset: false, features: { liga: false, clig: false, dlig: false, calt: false } }); fonts.set(variant, { f, has: new Set(f.getCharacterSet()) }); } return fonts.get(variant); };
    for (const v of used.keys()) await fontFor(v);
    const g = document.createElement('canvas').getContext('2d'); const ascents = new Map();
    const ascent = (font) => { if (!ascents.has(font)) { g.font = font; ascents.set(font, g.measureText('Hg').fontBoundingBoxAscent); } return ascents.get(font); };
    const range = document.createRange();

    for (const [si, sec] of sections.entries()) {
      onProgress(0.15 + 0.8 * (si / sections.length), `${t('Page')} ${pdf.getPageCount() + 1}`);
      const sr = sec.getBoundingClientRect(), cs = getComputedStyle(sec); const W = sr.width, H = parseFloat(cs.minHeight) || 1056; const padT = parseFloat(cs.paddingTop), padB = parseFloat(cs.paddingBottom), padL = parseFloat(cs.paddingLeft), padR = parseFloat(cs.paddingRight);
      for (const hf of sec.querySelectorAll(':scope > header, :scope > footer')) { hf.style.left = padL + 'px'; hf.style.width = W - padL - padR + 'px'; if (hf.tagName === 'HEADER') hf.style.top = Math.min(48, padT * 0.5) + 'px'; else hf.style.bottom = Math.min(48, padB * 0.5) + 'px'; }
      const sb = sec.getBoundingClientRect(); const where = (node) => { const hf = node.closest('header, footer'); return hf && hf.parentElement === sec ? hf.tagName : ''; };
      const rel = (r) => ({ x: r.left - sb.left, y: r.top - sb.top, w: r.width, h: r.height });
      const boxes = [], pics = [], words = [], atoms = [];
      // Shading, borders, pictures.
      for (const node of sec.querySelectorAll('*')) {
        if (node.tagName === 'STYLE') continue; const s = getComputedStyle(node); if (s.display === 'none' || s.visibility === 'hidden') continue; const zone = where(node);
        const bg = colour(s.backgroundColor); const inline = s.display.startsWith('inline');
        if (bg) for (const r of inline ? node.getClientRects() : [node.getBoundingClientRect()]) if (r.width > 0.5 && r.height > 0.5) boxes.push({ ...rel(r), col: bg, zone });
        if (!inline || node.tagName === 'IMG') { const r = node.getBoundingClientRect(); if (r.width > 0.5 && r.height > 0.5) for (const [side, k] of [['Top', 0], ['Right', 1], ['Bottom', 2], ['Left', 3]]) {
          const wd = parseFloat(s[`border${side}Width`]); const col = wd > 0 && s[`border${side}Style`] !== 'none' && s[`border${side}Style`] !== 'hidden' ? colour(s[`border${side}Color`]) : null; if (!col) continue; const q = rel(r); const mid = /^T[DH]$/.test(node.tagName) && s.borderCollapse === 'collapse' ? wd / 2 : 0; // shared table lines are drawn once, on the shared edge
          boxes.push({ x: k === 1 ? q.x + q.w - wd + mid : k === 3 ? q.x - mid : q.x, y: k === 2 ? q.y + q.h - wd + mid : k === 0 ? q.y - mid : q.y, w: k % 2 ? wd : q.w, h: k % 2 ? q.h : wd, col, zone, line: true }); } }
        if (node.tagName === 'IMG' && node.naturalWidth) { const q = rel(node.getBoundingClientRect()); pics.push({ ...q, img: node, zone }); if (!zone) atoms.push([q.y, q.y + q.h]); }
        if (node.tagName === 'TR' && !zone) { const q = rel(node.getBoundingClientRect()); atoms.push([q.y, q.y + q.h, true]); }
      }
      // Text, one word at a time, at the place the browser put it.
      for (const n of texts) {
        const p = n.parentElement; if (!sec.contains(p)) continue; const s = getComputedStyle(p); if (s.visibility === 'hidden') continue; const st = styleOf.get(p); const size = parseFloat(s.fontSize); const zone = where(p);
        const css = st.css.replace('16px', size + 'px'); const asc = ascent(css); const col = colour(s.color) || { c: rgb(0, 0, 0), a: 1 }; const up = s.textTransform === 'uppercase';
        let deco = ''; for (let a = p, i = 0; a && i < 4 && a !== sec; a = a.parentElement, i++) { const d = getComputedStyle(a).textDecorationLine; if (d && d !== 'none') { deco = d; break; } if (!getComputedStyle(a).display.startsWith('inline')) break; }
        for (const m of n.nodeValue.matchAll(/\S+/g)) {
          range.setStart(n, m.index); range.setEnd(n, m.index + m[0].length); let rects = [...range.getClientRects()].filter((r) => r.width > 0.1);
          let parts = [[m[0], rects[0]]];
          if (rects.length > 1) { parts = []; let cur = '', curR = null; for (let i = 0; i < m[0].length; i++) { range.setStart(n, m.index + i); range.setEnd(n, m.index + i + 1); const r = range.getClientRects()[0]; if (!r) continue;
            if (curR && Math.abs(r.top - curR.top) < 2) { cur += m[0][i]; curR = new DOMRect(curR.left, curR.top, r.right - curR.left, curR.height); } else { if (curR) parts.push([cur, curR]); cur = m[0][i]; curR = r; } } if (curR) parts.push([cur, curR]); }
          for (const [str, r] of parts) { if (!r) continue; const q = rel(r); words.push({ ...q, str: up ? str.toUpperCase() : str, size, variant: st.variant, css, asc, col, deco, zone, node: n, end: m.index + m[0].length, start: m.index }); if (!zone) atoms.push([q.y, q.y + q.h]); }
        }
      }
      // Where pages break: never through a line of text, a picture or (when it fits on a page) a table row.
      const room = H - padT - padB; const blocks = [];
      for (const a of atoms.filter((x) => x[1] - x[0] <= room).sort((x, y) => x[0] - y[0])) { const last = blocks[blocks.length - 1]; if (last && a[0] < last[1] - 1.5 && Math.max(a[1], last[1]) - last[0] <= room) last[1] = Math.max(last[1], a[1]); else blocks.push([a[0], a[1]]); }
      const breaks = [padT]; for (const bl of blocks) { while (bl[1] > breaks[breaks.length - 1] + room + 0.5) { const from = breaks[breaks.length - 1]; breaks.push(bl[0] > from + 1 ? bl[0] : from + room); } }
      const bottomY = Math.max(sb.height - padB, breaks[breaks.length - 1] + 1);
      const pageOf = (y) => { let i = breaks.length - 1; while (i > 0 && y + 0.5 < breaks[i]) i--; return i; };
      const pages = breaks.map(() => pdf.addPage([W * PT, H * PT]));
      const Y = (i, y) => padT + (y - breaks[i]); // page-relative y in px for body content
      const put = (item, fn) => { if (item.zone === 'HEADER') pages.forEach((pg) => fn(pg, item.y)); else if (item.zone === 'FOOTER') pages.forEach((pg) => fn(pg, H - (sb.height - item.y))); else { const i = pageOf(item.y); fn(pages[i], Y(i, item.y)); } };
      for (const b of boxes) {
        if (b.zone) { put(b, (pg, y) => pg.drawRectangle({ x: b.x * PT, y: (H - y - b.h) * PT, width: b.w * PT, height: b.h * PT, color: b.col.c, opacity: b.col.a })); continue; }
        for (let i = pageOf(b.y); i < breaks.length && breaks[i] < b.y + b.h; i++) { const top = Math.max(b.y, breaks[i]), end = Math.min(b.y + b.h, i + 1 < breaks.length ? breaks[i + 1] : bottomY + padB); if (end - top <= 0.2 && !b.line) continue; const hh = Math.max(end - top, b.line && b.h < 3 ? b.h : 0.2);
          pages[i].drawRectangle({ x: b.x * PT, y: (H - Y(i, top) - hh) * PT, width: b.w * PT, height: hh * PT, color: b.col.c, opacity: b.col.a }); }
      }
      for (const pc of pics) { let img; try { const c = document.createElement('canvas'); const k = Math.min(3, Math.max(1, (pc.w * 2) / pc.img.naturalWidth)); c.width = Math.min(3000, Math.round(pc.img.naturalWidth * Math.min(1, k))); c.height = Math.round(c.width * pc.img.naturalHeight / pc.img.naturalWidth); c.getContext('2d').drawImage(pc.img, 0, 0, c.width, c.height);
        const png = await new Promise((d) => c.toBlob(d, 'image/png')); img = await pdf.embedPng(new Uint8Array(await png.arrayBuffer())); } catch { continue; }
        put(pc, (pg, y) => pg.drawImage(img, { x: pc.x * PT, y: (H - y - pc.h) * PT, width: pc.w * PT, height: pc.h * PT })); }
      // Neighbouring words on a line with ordinary spacing are written as one piece of text.
      const runs = []; for (const w of words) { const last = runs[runs.length - 1]; const f = fonts.get(w.variant); const ok = [...w.str].every((ch) => f.has.has(ch.codePointAt(0)));
        if (last && ok && last.ok && last.node === w.node && last.variant === w.variant && Math.abs(last.y - w.y) < 0.6 && w.start - last.end === 1 && Math.abs(w.x - (last.x + last.w) - f.f.widthOfTextAtSize(' ', w.size * PT) / PT) < 0.6) { last.str += ' ' + w.str; last.w = w.x + w.w - last.x; last.end = w.end; }
        else runs.push({ ...w, ok }); }
      for (const w of runs) {
        const f = fonts.get(w.variant);
        if (w.ok) put(w, (pg, y) => pg.drawText(w.str, { x: w.x * PT, y: (H - y - w.asc) * PT, size: w.size * PT, font: f.f, color: w.col.c, opacity: w.col.a }));
        else { // letters the font does not have: drawn by the browser with whatever font the device has, and placed as a picture
          const k = 3, c = document.createElement('canvas'); c.width = Math.ceil((w.w + 4) * k); c.height = Math.ceil((w.h + 4) * k); const x = c.getContext('2d'); x.scale(k, k); x.font = w.css; x.fillStyle = getComputedStyle(w.node.parentElement).color; x.textBaseline = 'alphabetic'; x.fillText(w.str, 2, 2 + w.asc);
          const png = await new Promise((d) => c.toBlob(d, 'image/png')); const img = await pdf.embedPng(new Uint8Array(await png.arrayBuffer()));
          put(w, (pg, y) => pg.drawImage(img, { x: (w.x - 2) * PT, y: (H - y - w.h - 2) * PT, width: (w.w + 4) * PT, height: (w.h + 4) * PT })); }
        if (w.deco) { const th = Math.max(0.6, w.size / 16); const dy = /line-through/.test(w.deco) ? w.asc * 0.68 : w.asc + th * 1.6; put(w, (pg, y) => pg.drawRectangle({ x: w.x * PT, y: (H - y - dy - th) * PT, width: w.w * PT, height: th * PT, color: w.col.c })); }
      }
    }
    pdf.setTitle(baseName(file.name));
    return new File([await saveDoc(pdf)], baseName(file.name) + '.pdf', { type: 'application/pdf' });
  }
}

// The Word to PDF tool.
export function wordToPdf(root) {
  const body = el('div', { class: 'tool-body' }); root.append(body);
  const start = () => body.replaceChildren(dropzone({ accept: '.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document', label: 'Select a Word document', onFiles: async ([file]) => {
    if (!file) return; if (!isDocx(file)) { toast(new UserError(`"${file.name}" is not a Word .docx file.`)); return; }
    const prog = progressView('Turning your document into a PDF…'); body.replaceChildren(prog.node);
    try { const out = await docxToPdf(file, (f, label) => prog.set(f, label)); window.dispatchEvent(new CustomEvent('pdfmoosie:used'));
      body.replaceChildren(resultsView([{ name: out.name, blob: out }], { onReset: start, note: 'Check the pages before you send it: page breaks and spacing can differ a little from Word. To type on it or sign it, open it in Fill and sign.' })); }
    catch (e) { start(); toast(e); }
  } }), el('p', { class: 'muted word-note', text: 'Works with .docx files. The document is converted on your device and is never uploaded.' }));
  start();
}
