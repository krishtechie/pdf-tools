// The file-in, file-out tools. Each export mounts itself into a container.
import { PDFLib, UserError, el, btn, field, select, fileTool, libLoad, saveDoc, renderPage, canvasBlob, blobBytes,
  pageView, viewToPdf, hexRgb, canEncode, stripMetadata, baseName, pad, parseRanges, pagesFromInput, fmtSize, loadScript, vendorUrl, icon, toast, signDoc, savingRows, openPdfjs, ocrWorker, t } from './core.js';

import { routeOf } from './routes.js';
const { PDFDocument, StandardFonts, degrees, rgb } = PDFLib;
const pdfResult = async (doc, name) => ({ name, blob: await saveDoc(doc) });
const num = (input, def, min, max) => { const v = parseFloat(input.value); return Math.min(max, Math.max(min, Number.isFinite(v) ? v : def)); };
const text = (ph, val = '') => el('input', { class: 'input', type: 'text', placeholder: ph, value: val, ...(/^All pages$|^e\.g\. 1-3/.test(ph) ? { 'data-pages': '' } : {}) });
const number = (val, min, max, step = 1) => el('input', { class: 'input', type: 'number', value: val, min, max, step, inputMode: 'decimal' });
const color = (val) => el('input', { class: 'input color', type: 'color', value: val });
const check = (label, on) => { const c = el('input', { type: 'checkbox', checked: on }); return { node: el('label', { class: 'check' }, c, el('span', { text: label })), input: c }; };
const grid = (...kids) => el('div', { class: 'opt-grid' }, kids);

/* ---------- Merge ---------- */
export function merge(root) {
  fileTool(root, {
    multiple: true, min: 2, pictures: true, action: 'Merge PDFs',
    async run(files, prog) {
      const out = await PDFDocument.create();
      for (let i = 0; i < files.length; i++) {
        prog(i / files.length, `Adding ${files[i].name}`);
        const src = await libLoad(files[i]);
        (await out.copyPages(src, src.getPageIndices())).forEach((p) => out.addPage(p));
      }
      return [await pdfResult(out, 'merged.pdf')];
    },
  });
}

/* ---------- Split ---------- */
export function split(root) {
  let mode, ranges, every;
  fileTool(root, {
    action: 'Split PDF',
    options(files) {
      const n = files[0].pages;
      mode = select([['ranges', 'Custom ranges, one file per range'], ['extract', 'Extract pages into one file'], ['every', 'Split every N pages'], ['each', 'Every page as its own file']], 'ranges');
      ranges = text('e.g. 1-3, 4-8, 9-' + n, n > 1 ? `1-${Math.ceil(n / 2)}, ${Math.min(n, Math.ceil(n / 2) + 1)}-${n}` : '1');
      every = number(1, 1, n);
      const fr = field('Pages', ranges, `This document has ${n} page${n === 1 ? '' : 's'}. Separate ranges with commas.`);
      const fe = field('Pages per file', every);
      const sync = () => { fr.hidden = !['ranges', 'extract'].includes(mode.value); fe.hidden = mode.value !== 'every'; };
      mode.addEventListener('change', sync); sync();
      return grid(field('How to split', mode), fr, fe);
    },
    async run([f], prog) {
      const n = f.pages; let groups;
      if (mode.value === 'ranges') groups = parseRanges(ranges.value, n);
      else if (mode.value === 'extract') groups = [pagesFromInput(ranges.value, n)];
      else { const k = mode.value === 'each' ? 1 : Math.round(num(every, 1, 1, n)); groups = []; for (let i = 0; i < n; i += k) groups.push(Array.from({ length: Math.min(k, n - i) }, (_, j) => i + j)); }
      if (!groups.length) throw new UserError('Enter at least one page range.');
      const src = await libLoad(f); const base = baseName(f.name); const results = [];
      for (let i = 0; i < groups.length; i++) {
        prog(i / groups.length, `Creating file ${i + 1} of ${groups.length}`);
        const out = await PDFDocument.create();
        (await out.copyPages(src, groups[i])).forEach((p) => out.addPage(p));
        const g = groups[i]; const label = g.length === 1 ? `page-${pad(g[0] + 1, n)}` : `pages-${g[0] + 1}-${g[g.length - 1] + 1}`;
        results.push(await pdfResult(out, groups.length === 1 && mode.value === 'extract' ? `${base}-extracted.pdf` : `${base}-${label}.pdf`));
      }
      return { results, zipName: base + '-split.zip' };
    },
  });
}

/* ---------- Rotate ---------- */
export function rotate(root) {
  let angle, range;
  fileTool(root, {
    multiple: true, action: 'Rotate',
    options(files) {
      angle = select([['90', 'Right 90°'], ['270', 'Left 90°'], ['180', 'Upside down 180°']], '90');
      range = text('All pages');
      // A live preview: the first pages of the first file, turned the way the result will be.
      const f = files[0], shown = Math.min(f.pages, 12), cells = [];
      const strip = el('div', { class: 'rot-strip' });
      for (let n = 1; n <= shown; n++) { const cell = el('div', { class: 'rot-cell' }, el('div', { class: 'rot-page' }), el('span', { class: 'muted' }, document.createTextNode(String(n)))); cells.push(cell); strip.append(cell);
        renderPage(f.pdf, n, { width: 220 }).then((r) => cell.firstChild.append(r.canvas)).catch(() => {}); }
      const show = () => { let turn; try { turn = new Set(pagesFromInput(range.value, f.pages)); } catch { turn = new Set(); }
        cells.forEach((c, i) => { const on = turn.has(i); c.classList.toggle('on', on); c.firstChild.style.transform = on ? `rotate(${angle.value}deg)` : ''; }); };
      angle.addEventListener('change', show); range.addEventListener('input', show); show();
      return el('div', {}, grid(field('Rotation', angle), field('Pages', range, 'Leave empty for all pages, or type pages like 1, 3-5.')),
        el('div', { class: 'rot-preview' }, el('p', { class: 'muted' }, el('span', { text: 'Preview' }), f.pages > shown || files.length > 1 ? document.createTextNode(' · ') : null, f.pages > shown || files.length > 1 ? el('span', { text: 'first pages of the first file' }) : null), strip));
    },
    async run(files, prog) {
      const results = [];
      for (const [i, f] of files.entries()) {
        prog(i / files.length, f.name);
        const doc = await libLoad(f);
        for (const p of pagesFromInput(range.value, f.pages)) { const pg = doc.getPage(p); pg.setRotation(degrees((pg.getRotation().angle + +angle.value) % 360)); }
        results.push(await pdfResult(doc, baseName(f.name) + '-rotated.pdf'));
      }
      return { results, zipName: 'rotated.zip' };
    },
  });
}

/* ---------- Crop ---------- */
export function crop(root) {
  let box, scope, pageSel;
  fileTool(root, {
    action: 'Crop PDF',
    options([f]) {
      box = { x0: 0.08, y0: 0.08, x1: 0.92, y1: 0.92 };
      pageSel = number(1, 1, f.pages);
      scope = select([['all', 'All pages'], ['one', 'Only the page shown']], 'all');
      const stage = el('div', { class: 'crop-stage' });
      const rect = el('div', { class: 'crop-rect' }, ['nw', 'ne', 'sw', 'se'].map((h) => el('div', { class: 'crop-h ' + h, 'data-h': h })));
      const place = () => Object.assign(rect.style, { left: box.x0 * 100 + '%', top: box.y0 * 100 + '%', width: (box.x1 - box.x0) * 100 + '%', height: (box.y1 - box.y0) * 100 + '%' });
      const show = async () => {
        const n = Math.round(num(pageSel, 1, 1, f.pages));
        const r = await renderPage(f.pdf, n, { width: 900 });
        stage.replaceChildren(r.canvas, rect); place();
      };
      let drag = null;
      rect.addEventListener('pointerdown', (e) => {
        e.preventDefault(); rect.setPointerCapture(e.pointerId);
        drag = { h: e.target.dataset.h || 'move', sx: e.clientX, sy: e.clientY, b: { ...box } };
      });
      rect.addEventListener('pointermove', (e) => {
        if (!drag) return;
        const r = stage.getBoundingClientRect(); const dx = (e.clientX - drag.sx) / r.width, dy = (e.clientY - drag.sy) / r.height; const b = drag.b; const m = 0.04;
        const cl = (v) => Math.min(1, Math.max(0, v));
        if (drag.h === 'move') { const w = b.x1 - b.x0, h = b.y1 - b.y0; box.x0 = Math.min(1 - w, cl(b.x0 + dx)); box.y0 = Math.min(1 - h, cl(b.y0 + dy)); box.x1 = box.x0 + w; box.y1 = box.y0 + h; }
        else {
          if (drag.h.includes('w')) box.x0 = Math.min(b.x1 - m, cl(b.x0 + dx)); if (drag.h.includes('e')) box.x1 = Math.max(b.x0 + m, cl(b.x1 + dx));
          if (drag.h.includes('n')) box.y0 = Math.min(b.y1 - m, cl(b.y0 + dy)); if (drag.h.includes('s')) box.y1 = Math.max(b.y0 + m, cl(b.y1 + dy));
        }
        place();
      });
      rect.addEventListener('pointerup', () => { drag = null; });
      pageSel.addEventListener('change', show); show();
      return el('div', {}, grid(field('Preview page', pageSel), field('Apply to', scope)),
        el('p', { class: 'muted', text: 'Drag the box or its corners to choose the area to keep.' }), stage);
    },
    async run([f]) {
      const doc = await libLoad(f);
      const idx = scope.value === 'all' ? doc.getPageIndices() : [Math.round(num(pageSel, 1, 1, f.pages)) - 1];
      for (const i of idx) {
        const pg = doc.getPage(i); const v = pageView(pg);
        const a = viewToPdf(pg, box.x0 * v.vw, box.y0 * v.vh), b = viewToPdf(pg, box.x1 * v.vw, box.y1 * v.vh);
        const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y), w = Math.abs(a.x - b.x), h = Math.abs(a.y - b.y);
        pg.setCropBox(x, y, w, h); pg.setTrimBox(x, y, w, h); pg.setBleedBox(x, y, w, h); pg.setArtBox(x, y, w, h);
      }
      return { results: [await pdfResult(doc, baseName(f.name) + '-cropped.pdf')], note: 'Cropping hides the area outside the box. To remove sensitive content for good, use Redact.' };
    },
  });
}

/* ---------- Watermark ---------- */
export function watermark(root) {
  let kind, txt, size, col, opacity, angle, layout, range, imgPick, imgScale, imgFile = null;
  fileTool(root, {
    action: 'Add watermark',
    options() {
      kind = select([['text', 'Text'], ['image', 'Image']], 'text');
      txt = text('Watermark text', 'CONFIDENTIAL'); txt.need = 'Type the words for the watermark.'; size = number(54, 6, 300); col = color('#c81e1e');
      opacity = number(25, 5, 100, 5); angle = select([['45', 'Diagonal'], ['0', 'Horizontal'], ['90', 'Vertical']], '45');
      layout = select([['center', 'Centre of page'], ['tile', 'Repeated across page']], 'center'); range = text('All pages');
      imgPick = el('input', { class: 'input', type: 'file', accept: 'image/png,image/jpeg', onchange: () => { imgFile = imgPick.files[0] || null; } });
      imgScale = number(40, 5, 100, 5);
      const ft = field('Text', txt), fs = field('Font size', size), fc = field('Colour', col), fi = field('Image (PNG or JPG)', imgPick), fsc = field('Image width (% of page)', imgScale);
      const sync = () => { const t = kind.value === 'text'; ft.hidden = fs.hidden = fc.hidden = !t; fi.hidden = fsc.hidden = t; };
      kind.addEventListener('change', sync); sync();
      return grid(field('Type', kind), ft, fs, fc, fi, fsc, field('Opacity (%)', opacity), field('Direction', angle), field('Placement', layout), field('Pages', range, 'Leave empty for all pages.'));
    },
    async run([f], prog) {
      const doc = await libLoad(f); const isText = kind.value === 'text';
      const a = +angle.value, rad = (a * Math.PI) / 180, op = num(opacity, 25, 5, 100) / 100;
      let font, s, img, label;
      if (isText) {
        label = txt.value.trim(); if (!label) throw new UserError('Type the watermark text.');
        font = await doc.embedFont(StandardFonts.HelveticaBold); s = num(size, 54, 6, 300);
        if (!canEncode(font, label)) throw new UserError('The watermark text has characters this font does not support. Use an image watermark instead.');
      } else {
        if (!imgFile) throw new UserError('Select an image for the watermark.');
        const b = new Uint8Array(await imgFile.arrayBuffer());
        img = /png$/i.test(imgFile.type) ? await doc.embedPng(b) : await doc.embedJpg(b);
      }
      const pages = pagesFromInput(range.value, f.pages);
      pages.forEach((pi, k) => {
        prog(k / pages.length);
        const pg = doc.getPage(pi); const v = pageView(pg);
        const w = isText ? font.widthOfTextAtSize(label, s) : (v.vw * num(imgScale, 40, 5, 100)) / 100;
        const h = isText ? s * 0.72 : (w * img.height) / img.width;
        const centres = [];
        if (layout.value === 'center') centres.push([v.vw / 2, v.vh / 2]);
        else { const stepX = Math.max(w * 0.9 + 60, v.vw / 3), stepY = Math.max(h + 110, v.vh / 5); for (let y = stepY / 2; y < v.vh + stepY / 2; y += stepY) for (let x = stepX / 2, r = 0; x < v.vw + stepX / 2; x += stepX, r++) centres.push([x, y]); }
        const dir = [Math.cos(rad), -Math.sin(rad)], up = [-Math.sin(rad), -Math.cos(rad)];
        for (const [cx, cy] of centres) {
          const p = viewToPdf(pg, cx - (dir[0] * w) / 2 - (up[0] * h) / 2, cy - (dir[1] * w) / 2 - (up[1] * h) / 2);
          if (isText) pg.drawText(label, { x: p.x, y: p.y, size: s, font, color: hexRgb(col.value), opacity: op, rotate: degrees(a + v.R) });
          else pg.drawImage(img, { x: p.x, y: p.y, width: w, height: h, opacity: op, rotate: degrees(a + v.R) });
        }
      });
      return [await pdfResult(doc, baseName(f.name) + '-watermarked.pdf')];
    },
  });
}

/* ---------- Page numbers ---------- */
export function pageNumbers(root) {
  let pos, fmt, start, size, margin, col, range;
  fileTool(root, {
    action: 'Add page numbers',
    options() {
      pos = select([['bc', 'Bottom centre'], ['br', 'Bottom right'], ['bl', 'Bottom left'], ['tc', 'Top centre'], ['tr', 'Top right'], ['tl', 'Top left']], 'bc');
      fmt = select([['{n}', '1'], ['Page {n}', 'Page 1'], ['{n} / {t}', '1 / 10'], ['Page {n} of {t}', 'Page 1 of 10']], '{n}');
      start = number(1, 0, 99999); start.inputMode = 'numeric'; size = number(11, 6, 48); margin = number(28, 6, 150); col = color('#1f2937'); range = text('All pages');
      return grid(field('Position', pos), field('Format', fmt), field('First number', start), field('Font size', size), field('Margin from edge (pt)', margin), field('Colour', col),
        field('Pages to number', range, 'Leave empty for all. Use 2- to skip a cover page.'));
    },
    async run([f]) {
      const doc = await libLoad(f); const font = await doc.embedFont(StandardFonts.Helvetica);
      const pages = pagesFromInput(range.value, f.pages).sort((a, b) => a - b);
      const s = num(size, 11, 6, 48), m = num(margin, 28, 6, 150), first = Math.round(num(start, 1, 0, 99999)), total = first + pages.length - 1;
      pages.forEach((pi, k) => {
        const pg = doc.getPage(pi); const v = pageView(pg);
        const label = fmt.value.replace('{n}', first + k).replace('{t}', total); const w = font.widthOfTextAtSize(label, s);
        const vx = pos.value[1] === 'l' ? m : pos.value[1] === 'r' ? v.vw - m - w : (v.vw - w) / 2;
        const vy = pos.value[0] === 't' ? m + s * 0.72 : v.vh - m;
        const p = viewToPdf(pg, vx, vy);
        pg.drawText(label, { x: p.x, y: p.y, size: s, font, color: hexRgb(col.value), rotate: degrees(v.R) });
      });
      return [await pdfResult(doc, baseName(f.name) + '-numbered.pdf')];
    },
  });
}

/* ---------- Compress ---------- */
const LEVELS = { low: { q: 0.82, max: 2600 }, medium: { q: 0.66, max: 1700 }, high: { q: 0.45, max: 1150 } };
// Undo a PNG-style predictor (PDF /Predictor 10-15): each row starts with a byte that says how it was stored.
function unpredict(data, cols, bpp) {
  const row = cols * bpp, n = Math.floor(data.length / (row + 1)), out = new Uint8Array(n * row);
  for (let y = 0; y < n; y++) {
    const t = data[y * (row + 1)], src = y * (row + 1) + 1, o = y * row, up = o - row;
    for (let x = 0; x < row; x++) {
      const a = x >= bpp ? out[o + x - bpp] : 0, b = y ? out[up + x] : 0, c = y && x >= bpp ? out[up + x - bpp] : 0; let v = data[src + x];
      if (t === 1) v += a; else if (t === 2) v += b; else if (t === 3) v += (a + b) >> 1;
      else if (t === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      out[o + x] = v & 255;
    }
  }
  return out;
}

async function recompressImages(doc, { q, max }, prog) {
  const { PDFRawStream, PDFName, PDFArray, PDFNumber, PDFDict, decodePDFRawStream } = PDFLib;
  const N = (s) => PDFName.of(s); const ctx = doc.context;
  const all = ctx.enumerateIndirectObjects();
  const imgs = all.filter(([, o]) => o instanceof PDFRawStream && o.dict.get(N('Subtype')) === N('Image'));
  let done = 0;
  for (const [ref, o] of imgs) {
    prog(done++ / imgs.length, `Optimising image ${done} of ${imgs.length}`);
    try {
      const d = o.dict; const W = d.lookup(N('Width'))?.asNumber?.(), H = d.lookup(N('Height'))?.asNumber?.();
      if (!W || !H || W * H < 10000) continue;
      if (d.has(N('ImageMask')) || d.has(N('Mask'))) continue;
      // Filters: one, or a chain whose last step is the picture's own packing (text layers like ASCII85 come first).
      let fl = d.lookup(N('Filter')); fl = fl instanceof PDFArray ? fl.asArray().map((x) => ctx.lookup(x)) : fl ? [fl] : [];
      let parms = d.lookup(N('DecodeParms')); parms = parms instanceof PDFArray ? ctx.lookup(parms.get(parms.size() - 1)) : parms;
      const last = fl[fl.length - 1], textLayers = fl.slice(0, -1);
      if (textLayers.some((x) => x !== N('ASCII85Decode') && x !== N('ASCIIHexDecode'))) continue;
      let cs = d.lookup(N('ColorSpace')), comps = 0;
      if (cs === N('DeviceRGB')) comps = 3; else if (cs === N('DeviceGray')) comps = 1; else if (cs === N('DeviceCMYK')) comps = 4;
      else if (cs instanceof PDFArray && cs.lookup(0) === N('ICCBased')) comps = cs.lookup(1)?.dict?.lookup(N('N'))?.asNumber?.() || 0;
      if (![1, 3, 4].includes(comps)) continue;
      const dec = d.lookup(N('Decode')); const decVals = dec instanceof PDFArray ? dec.asArray().map((x) => ctx.lookup(x)?.asNumber?.()) : null;
      const inverted = decVals && decVals.length === comps * 2 && decVals.every((v, i) => v === (i % 2 ? 0 : 1)), plain = !decVals || decVals.every((v, i) => v === (i % 2 ? 1 : 0));
      if (!plain && !(inverted && comps === 4 && last === N('DCTDecode'))) continue;
      // The stored bytes, with any text layer removed.
      let bytes = o.contents;
      if (textLayers.length) { const d2 = d.clone(); d2.set(N('Filter'), textLayers.length === 1 ? textLayers[0] : ctx.obj(textLayers)); d2.delete(N('DecodeParms')); bytes = decodePDFRawStream(PDFRawStream.of(d2, o.contents)).decode(); }
      const scale = Math.min(1, max / Math.max(W, H)); const w = Math.max(1, Math.round(W * scale)), h = Math.max(1, Math.round(H * scale));
      const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
      if (last === N('DCTDecode')) {
        if (comps === 4) { // print colours: let the PDF reader turn them into screen colours, the way PDF viewers show them
          const mini = await PDFLib.PDFDocument.create(); const pg = mini.addPage([w, h]); const mc = mini.context;
          const md = mc.obj({ Type: 'XObject', Subtype: 'Image', Width: W, Height: H, BitsPerComponent: 8, ColorSpace: 'DeviceCMYK', Filter: 'DCTDecode', ...(inverted ? { Decode: [1, 0, 1, 0, 1, 0, 1, 0] } : {}) });
          const nm = pg.node.newXObject('Im', mc.register(PDFRawStream.of(md, bytes)));
          pg.pushOperators(PDFLib.pushGraphicsState(), PDFLib.concatTransformationMatrix(w, 0, 0, h, 0, 0), PDFLib.drawObject(nm), PDFLib.popGraphicsState());
          const pj = await openPdfjs(await mini.save()); const r = await renderPage(pj, 1, { scale: 1, maxPixels: 4e7 }); g.drawImage(r.canvas, 0, 0, w, h); pj.destroy?.();
        } else { const bmp = await createImageBitmap(new Blob([bytes], { type: 'image/jpeg' })); g.drawImage(bmp, 0, 0, w, h); bmp.close?.(); }
      } else if (last === N('FlateDecode') && d.lookup(N('BitsPerComponent'))?.asNumber?.() === 8 && comps !== 4) {
        const d2 = d.clone(); d2.set(N('Filter'), N('FlateDecode')); d2.delete(N('DecodeParms'));
        let raw = decodePDFRawStream(PDFRawStream.of(d2, bytes)).decode();
        const pred = parms instanceof PDFDict ? parms.lookup(N('Predictor'))?.asNumber?.() || 1 : 1;
        if (pred >= 10) { const cols = parms.lookup(N('Columns'))?.asNumber?.() || W, colors = parms.lookup(N('Colors'))?.asNumber?.() || comps, bpc = parms.lookup(N('BitsPerComponent'))?.asNumber?.() || 8; if (cols !== W || colors !== comps || bpc !== 8) continue; raw = unpredict(raw, W, comps); }
        else if (pred !== 1) continue;
        if (raw.length < W * H * comps) continue;
        const id = new ImageData(W, H); const px = id.data;
        for (let i = 0, j = 0; i < W * H; i++, j += 4) { if (comps === 3) { px[j] = raw[i * 3]; px[j + 1] = raw[i * 3 + 1]; px[j + 2] = raw[i * 3 + 2]; } else px[j] = px[j + 1] = px[j + 2] = raw[i]; px[j + 3] = 255; }
        const t = document.createElement('canvas'); t.width = W; t.height = H; t.getContext('2d').putImageData(id, 0, 0); g.drawImage(t, 0, 0, w, h);
      } else continue;
      const out = await blobBytes(await canvasBlob(c, 'image/jpeg', q));
      if (out.length >= o.contents.length * 0.92) continue;
      d.set(N('Filter'), N('DCTDecode')); d.set(N('ColorSpace'), N('DeviceRGB')); d.set(N('BitsPerComponent'), PDFNumber.of(8));
      d.set(N('Width'), PDFNumber.of(w)); d.set(N('Height'), PDFNumber.of(h)); d.delete(N('DecodeParms')); d.delete(N('Decode')); d.delete(N('Length'));
      ctx.assign(ref, PDFRawStream.of(d, out));
    } catch { /* leave this image untouched */ }
  }
  // Page text and drawings stored without any packing: pack them.
  for (const [ref, o] of all) {
    if (!(o instanceof PDFRawStream) || o.dict.has(N('Filter')) || o.dict.get(N('Subtype')) === N('Image') || o.contents.length < 1024) continue;
    try { const d = o.dict.clone(); d.delete(N('Length')); const z = window.pako ? window.pako.deflate(o.contents) : null; if (z && z.length < o.contents.length * 0.9) { d.set(N('Filter'), N('FlateDecode')); ctx.assign(ref, PDFRawStream.of(d, z)); } } catch { /* leave it */ }
  }
}
async function asPictures(f, dpi, q, sub) { // every page becomes one picture: the last resort, because the words can no longer be selected
  const out = await PDFDocument.create();
  for (let n = 1; n <= f.pages; n++) { sub(n / f.pages, `Page ${n} of ${f.pages}`); const r = await renderPage(f.pdf, n, { scale: dpi / 72, maxPixels: 9e6 }), img = await out.embedJpg(await blobBytes(await canvasBlob(r.canvas, 'image/jpeg', q))); out.addPage([r.vw, r.vh]).drawImage(img, { x: 0, y: 0, width: r.vw, height: r.vh }); r.canvas.width = 0; }
  return saveDoc(out);
}
async function lighter(f, level, sub) { const doc = await libLoad(f); await loadScript(vendorUrl('pako.min.js')); await recompressImages(doc, level, sub); return saveDoc(doc); }
// Makes a PDF fit under a size in bytes, giving up as little quality as it can: pictures first, whole pages as pictures only if that is not enough.
export async function fitUnder(f, limit, sub = () => {}) {
  if (f.size <= limit) return { blob: new Blob([f.bytes], { type: 'application/pdf' }), fits: true, how: 'same' };
  let best = null; const keep = (blob, how) => { if (!best || blob.size < best.blob.size) best = { blob, how }; return blob.size <= limit; };
  const soft = [{ q: 0.82, max: 2600 }, { q: 0.7, max: 1900 }, { q: 0.58, max: 1500 }, { q: 0.46, max: 1150 }, { q: 0.36, max: 900 }];
  for (const [i, l] of soft.entries()) { const blob = await lighter(f, l, (fr, m) => sub((i + (fr || 0)) / 9, m)); if (keep(blob, 'pictures')) return { ...best, fits: true }; if (i === 1 && blob.size > limit * 6) break; if (i && blob.size > f.size * 0.97) break; }
  for (const [i, [dpi, q]] of [[150, 0.62], [120, 0.5], [100, 0.42], [80, 0.34]].entries()) if (keep(await asPictures(f, dpi, q, (fr, m) => sub((5 + i + fr) / 9, m)), 'pages')) return { ...best, fits: true };
  return { ...best, fits: false };
}
export function compress(root) {
  let level, limit = 0, own;
  fileTool(root, {
    multiple: true, action: 'Compress',
    options() {
      level = select([['low', 'Light: best quality'], ['medium', 'Recommended: good quality, smaller file'], ['high', 'Strong: lower image quality'], ['flat', 'Maximum: pages become images (text no longer selectable)']], 'medium');
      const lvl = field('Compression level', level, 'Works best on scans and image-heavy PDFs. Text-only PDFs are already small.'); own = number('', 0.05, 500, 'any'); own.placeholder = 'MB'; own.setAttribute('aria-label', 'Your own size in MB');
      const chips = [[0, 'Any size'], [1, '1 MB'], [2, '2 MB'], [4, '4 MB'], [5, '5 MB'], [10, '10 MB'], [-1, 'Other']].map(([v, n]) => el('button', { type: 'button', class: 'size-chip', 'aria-pressed': String(v === 0), text: n, onclick: () => set(v) }));
      const set = (v) => { limit = v; chips.forEach((c, i) => c.setAttribute('aria-pressed', String([0, 1, 2, 4, 5, 10, -1][i] === v))); lvl.hidden = v !== 0; own.hidden = v !== -1; if (v === -1) own.focus(); }; const box = el('div', { class: 'size-row' }, chips, own); set(limit);
      return el('div', {}, el('div', { class: 'field', role: 'group', 'aria-label': t('Must be smaller than') }, el('span', { class: 'field-label', text: 'Must be smaller than' }), box, el('span', { class: 'field-hint', text: 'Pick the limit of the site you are uploading to. The quality is lowered only as much as needed.' })), grid(lvl));
    },
    async run(files, prog) {
      const mb = limit === -1 ? parseFloat(String(own.value).replace(',', '.')) : limit; if (limit === -1 && !(mb > 0)) throw new UserError('Type the size in MB, for example 3.');
      const results = [], missed = []; let before = 0, after = 0, flat = 0;
      for (const [i, f] of files.entries()) {
        const sub = (fr, msg) => prog((i + (fr || 0)) / files.length, msg); let blob;
        if (mb) { const r = await fitUnder(f, mb * 1e6, sub); blob = r.blob; if (!r.fits) missed.push(f.name); if (r.how === 'pages') flat++; }
        else blob = level.value === 'flat' ? await asPictures(f, 110, 0.6, sub) : await lighter(f, LEVELS[level.value], sub);
        if (blob.size >= f.size) blob = new Blob([f.bytes], { type: 'application/pdf' });
        before += f.size; after += blob.size;
        results.push({ name: baseName(f.name) + '-compressed.pdf', blob, src: f });
      }
      const saved = Math.round((1 - after / before) * 100), note = [saved > 0 ? `${saved}% smaller: ${fmtSize(before)} down to ${fmtSize(after)}.` : mb ? 'It was already small enough.' : 'This file is already well optimized, so it could not be made smaller at this level.'];
      if (mb && !missed.length) note.push(files.length > 1 ? `Every file fits under ${mb} MB.` : `It fits under ${mb} MB.`); if (missed.length) note.push(`This is as small as it goes, and still over ${mb} MB. Try splitting it into two files.`); if (flat) note.push('To fit, the pages were turned into pictures, so the words can no longer be selected.');
      return { results, zipName: 'compressed.zip', decorate: (view) => savingRows(view, results), note: note.map((n) => t(n)).join(' ') };
    },
  });
}

/* ---------- Protect / Unlock ---------- */
export function protect(root) {
  let p1, p2, print, copy, edit;
  fileTool(root, {
    action: 'Protect PDF',
    options() {
      p1 = el('input', { class: 'input', type: 'password', autocomplete: 'new-password', placeholder: 'Password' });
      p2 = el('input', { class: 'input', type: 'password', autocomplete: 'new-password', placeholder: 'Repeat password' }); p1.need = 'Choose a password.'; p2.need = 'Type the password again.'; p2.rule = (v) => (v === p1.value ? '' : 'The two passwords do not match.');
      print = check('Allow printing', true); copy = check('Allow copying text', true); edit = check('Allow editing', false);
      return el('div', {}, grid(field('Password', p1), field('Repeat password', p2)), el('div', { class: 'checks' }, print.node, copy.node, edit.node),
        el('p', { class: 'muted', text: 'Uses AES-256 encryption. There is no way to recover a forgotten password, so keep it somewhere safe.' }));
    },
    async run([f]) {
      if (!p1.value) throw new UserError('Enter a password.');
      if (p1.value !== p2.value) throw new UserError('The two passwords do not match.');
      const doc = await libLoad(f);
      const owner = Array.from(crypto.getRandomValues(new Uint8Array(18)), (b) => b.toString(36)).join('');
      doc.encrypt({ userPassword: p1.value, ownerPassword: owner, permissions: {
        printing: print.input.checked ? 'highResolution' : false, copying: copy.input.checked, contentAccessibility: true,
        modifying: edit.input.checked, annotating: edit.input.checked, fillingForms: edit.input.checked, documentAssembly: edit.input.checked } });
      return [{ name: baseName(f.name) + '-protected.pdf', blob: new Blob([(signDoc(doc), await doc.save({ useObjectStreams: false }))], { type: 'application/pdf' }) }];
    },
  });
}
export function unlock(root) {
  fileTool(root, {
    action: 'Remove password',
    options: () => el('p', { class: 'muted', text: 'You need to know the current password to open a locked file. This removes it so the PDF opens freely afterwards.' }),
    async run([f]) {
      const doc = await libLoad(f);
      return { results: [await pdfResult(doc, baseName(f.name) + '-unlocked.pdf')], note: 'Password and restrictions removed.' };
    },
  });
}

/* ---------- Fill forms ---------- */
export function forms(root) {
  let controls, flatten;
  fileTool(root, {
    action: 'Save filled PDF',
    options([f]) {
      controls = []; flatten = check('Lock the answers (flatten the form so it can no longer be edited)', false);
      const host = el('div', { class: 'form-fields' }, el('p', { class: 'muted', text: 'Reading form fields…' }));
      libLoad(f).then((doc) => {
        const L = PDFLib; host.replaceChildren();
        for (const fd of doc.getForm().getFields()) {
          const name = fd.getName(); let c, get;
          try {
            if (fd instanceof L.PDFTextField) { c = fd.isMultiline() ? el('textarea', { class: 'input', rows: 3 }) : el('input', { class: 'input', type: 'text' }); c.value = fd.getText() || ''; const mx = fd.getMaxLength(); if (mx) c.maxLength = mx; get = () => c.value; }
            else if (fd instanceof L.PDFCheckBox) { c = el('input', { type: 'checkbox', checked: fd.isChecked() }); get = () => c.checked; }
            else if (fd instanceof L.PDFDropdown || fd instanceof L.PDFRadioGroup) { c = select([['', 'None'], ...fd.getOptions().map((o) => [o, o])], [fd.getSelected()].flat()[0] || ''); get = () => c.value; }
            else if (fd instanceof L.PDFOptionList) { c = select(fd.getOptions().map((o) => [o, o])); c.multiple = true; const sel = fd.getSelected(); [...c.options].forEach((o) => { o.selected = sel.includes(o.value); }); get = () => [...c.selectedOptions].map((o) => o.value); }
            else continue;
          } catch { continue; }
          if (fd.isReadOnly()) c.disabled = true;
          controls.push({ name, get, type: fd.constructor.name });
          host.append(c.type === 'checkbox' ? el('label', { class: 'check' }, c, el('span', { text: name })) : field(name, c));
        }
        if (!controls.length) host.append(el('p', { class: 'notice', text: 'This PDF has no fillable form fields. Use Edit PDF to type directly onto the page instead.' }));
        else host.append(flatten.node);
      }).catch(toast);
      return host;
    },
    async run([f]) {
      if (!controls.length) throw new UserError('This PDF has no fillable form fields. Use Edit PDF to type onto the page.');
      const doc = await libLoad(f); const form = doc.getForm(); const L = PDFLib; const hf = await doc.embedFont(StandardFonts.Helvetica);
      for (const c of controls) { const v = c.get(); if (typeof v === 'string' && !canEncode(hf, v)) throw new UserError(`"${c.name}" has characters this form's font does not support. Use plain Latin characters, or type onto the page with Edit PDF.`); }
      for (const c of controls) {
        const fd = form.getField(c.name); const v = c.get();
        if (fd.isReadOnly()) continue;
        if (fd instanceof L.PDFTextField) fd.setText(v || undefined);
        else if (fd instanceof L.PDFCheckBox) v ? fd.check() : fd.uncheck();
        else if (fd instanceof L.PDFDropdown || fd instanceof L.PDFRadioGroup) v ? fd.select(v) : fd.clear();
        else if (fd instanceof L.PDFOptionList) v.length ? fd.select(v) : fd.clear();
      }
      try { if (flatten.input.checked) form.flatten(); return [await pdfResult(doc, baseName(f.name) + '-filled.pdf')]; }
      catch (e) { if (/encode|WinAnsi/i.test(e.message)) throw new UserError('One of your answers has characters this form\'s font does not support. Try plain Latin characters, or use Edit PDF.'); throw e; }
    },
  });
}

/* ---------- Images to PDF (also used for Scan) ---------- */
export function imagesToPdf(root, { scan } = {}) {
  let sizeSel, orient, margin;
  const SIZES = { a4: [595.28, 841.89], letter: [612, 792] };
  fileTool(root, {
    kind: 'image', multiple: true, accept: 'image/*,.tif,.tiff,.heic,.heif', action: 'Create PDF', pickLabel: scan ? 'Add photos or scans' : ({ png: 'Select PNG images', webp: 'Select WebP images', gif: 'Select GIF images', bmp: 'Select BMP images', tiff: 'Select TIFF images', heic: 'Select HEIC images' })[routeOf().preset.from] || 'Select images',
    dropExtra: (add) => { const cam = el('input', { type: 'file', accept: 'image/*', capture: 'environment', hidden: true, onchange: () => { const f = [...cam.files]; cam.value = ''; if (f.length) add(f); } }); return el('div', { class: 'dz-extra' }, cam, btn('Use camera', { class: scan ? 'primary' : 'ghost', icon: 'camera', onclick: () => cam.click() })); },
    options() {
      sizeSel = select([['fit', 'Same size as image'], ['a4', 'A4'], ['letter', 'US Letter']], scan ? 'a4' : 'fit');
      orient = select([['auto', 'Automatic'], ['p', 'Portrait'], ['l', 'Landscape']], 'auto'); margin = select([['0', 'None'], ['18', 'Small'], ['40', 'Large']], scan ? '0' : '0');
      return grid(field('Page size', sizeSel), field('Orientation', orient), field('Margin', margin));
    },
    async run(files, prog) {
      const out = await PDFDocument.create();
      for (const [i, f] of files.entries()) {
        prog(i / files.length, f.name);
        let frames; try { frames = isTiff(f.file) ? await tiffFrames(f.file) : [await createImageBitmap(f.file)]; } catch { try { if (!isHeic(f.file)) throw 0; frames = await heicFrames(f.file); } catch { throw new UserError(`"${f.name}" is not an image this browser can open.`); } }
        for (const bmp of frames) {
        let img;
        if (f.file.type === 'image/png' && frames.length === 1 && bmp.width * bmp.height < 16e6) img = await out.embedPng(new Uint8Array(await f.file.arrayBuffer()));
        else {
          const k = Math.min(1, 4200 / Math.max(bmp.width, bmp.height)); const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
          const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
          img = await out.embedJpg(await blobBytes(await canvasBlob(c, 'image/jpeg', 0.9)));
        }
        const m = +margin.value; let pw, ph;
        if (sizeSel.value === 'fit') { const k = Math.min(1, 842 / Math.max(bmp.width, bmp.height)); pw = bmp.width * k + m * 2; ph = bmp.height * k + m * 2; }
        else { [pw, ph] = SIZES[sizeSel.value]; const land = orient.value === 'l' || (orient.value === 'auto' && bmp.width > bmp.height); if (land) [pw, ph] = [ph, pw]; }
        const k = Math.min((pw - m * 2) / bmp.width, (ph - m * 2) / bmp.height); const w = bmp.width * k, h = bmp.height * k;
        out.addPage([pw, ph]).drawImage(img, { x: (pw - w) / 2, y: (ph - h) / 2, width: w, height: h });
        bmp.close?.();
        }
      }
      return [await pdfResult(out, scan ? 'scan.pdf' : 'images.pdf')];
    },
  });
}

// TIFF files (often from scanners and fax) are not opened by most browsers, so they are decoded here, every page of a multi-page TIFF included.
// HEIC photos (the iPhone camera format). Safari opens them itself; other browsers need the decoder, which is only loaded when a HEIC file arrives.
// Open any picture the site accepts: what the browser opens itself, then TIFF and HEIC with their decoders.
export async function decodeImage(file) {
  if (isTiff(file)) return (await tiffFrames(file))[0];
  try { return await createImageBitmap(file); } catch (e) { if (!isHeic(file)) throw e; return (await heicFrames(file))[0]; }
}
const isHeic = (file) => /image\/hei[cf]/.test(file.type) || /\.hei[cf]$/i.test(file.name);
async function heicFrames(file) {
  await loadScript(vendorUrl('libheif-bundle.js'));
  const lib = typeof window.libheif === 'function' ? window.libheif() : window.libheif; const dec = new lib.HeifDecoder();
  const images = dec.decode(new Uint8Array(await file.arrayBuffer())); if (!images.length) throw new Error('empty heic');
  const out = [];
  for (const im of images.slice(0, 1)) { // the main photo; the rest of a HEIC file is thumbnails or burst frames
    const w = im.get_width(), h = im.get_height(); const id = new ImageData(w, h);
    await new Promise((res, rej) => im.display(id, (d) => (d ? res() : rej(new Error('decode failed')))));
    out.push(await createImageBitmap(id)); im.free?.();
  }
  return out;
}
const isTiff = (file) => /image\/tiff/.test(file.type) || /\.tiff?$/i.test(file.name);
async function tiffFrames(file) {
  await loadScript(vendorUrl('pako_inflate.min.js')); await loadScript(vendorUrl('utif.js'));
  const buf = await file.arrayBuffer(); const ifds = window.UTIF.decode(buf).filter((d) => d.t256 && d.t257); const out = [];
  for (const ifd of ifds) { window.UTIF.decodeImage(buf, ifd); const w = ifd.width, h = ifd.height; if (!w || !h) continue; const rgba = window.UTIF.toRGBA8(ifd);
    out.push(await createImageBitmap(new ImageData(new Uint8ClampedArray(rgba.buffer, rgba.byteOffset, w * h * 4), w, h))); }
  if (!out.length) throw new Error('empty tiff');
  return out;
}

/* ---------- PDF to images ---------- */
export function pdfToImages(root) {
  let fmt, dpi, range;
  fileTool(root, {
    action: 'Convert to images',
    options() {
      fmt = select([['jpg', 'JPG'], ['png', 'PNG']], routeOf().preset.fmt === 'png' ? 'png' : 'jpg'); dpi = select([['72', 'Screen (72 dpi)'], ['150', 'Good (150 dpi)'], ['300', 'Print (300 dpi)']], '150'); range = text('All pages');
      return grid(field('Format', fmt), field('Quality', dpi), field('Pages', range, 'Leave empty for all pages.'));
    },
    async run([f], prog) {
      const pages = pagesFromInput(range.value, f.pages); const results = []; const base = baseName(f.name);
      for (const [k, pi] of pages.entries()) {
        prog(k / pages.length, `Page ${pi + 1}`);
        const r = await renderPage(f.pdf, pi + 1, { scale: +dpi.value / 72, maxPixels: 30e6 });
        const blob = await canvasBlob(r.canvas, fmt.value === 'png' ? 'image/png' : 'image/jpeg', 0.92);
        results.push({ name: `${base}-${pad(pi + 1, f.pages)}.${fmt.value}`, blob });
        r.canvas.width = 0;
      }
      return { results, zipName: base + '-images.zip' };
    },
  });
}

/* ---------- PDF to text ---------- */
async function pageText(pdf, n) {
  const page = await pdf.getPage(n); const tc = await page.getTextContent(); let s = '';
  for (const it of tc.items) { s += it.str; if (it.hasEOL) s += '\n'; }
  return s;
}
export function pdfToText(root) {
  fileTool(root, {
    action: 'Extract text',
    async run([f], prog) {
      const parts = [];
      for (let n = 1; n <= f.pages; n++) { prog(n / f.pages, `Page ${n}`); parts.push((await pageText(f.pdf, n)).trim()); }
      const all = parts.join('\n\n').trim();
      if (!all) throw new UserError('No text found. This looks like a scan, so run it through OCR first.');
      return [{ name: baseName(f.name) + '.txt', blob: new Blob([all + '\n'], { type: 'text/plain' }) }];
    },
  });
}

/* ---------- OCR ---------- */
export function ocr(root) {
  let skip, lang;
  fileTool(root, {
    action: 'Make searchable',
    options() {
      skip = check('Skip pages that already contain text', true);
      lang = select([['eng', 'English'], ['fra', 'French'], ['spa', 'Spanish'], ['eng+fra', 'English and French'], ['eng+spa', 'English and Spanish']], 'eng');
      return el('div', {}, grid(field('Language of the document', lang)), skip.node, el('p', { class: 'muted', text: 'Recognizes text in scanned pages and adds an invisible text layer, so you can search, select and copy. The first run loads a few MB of recognition data. Allow a few seconds per page.' }));
    },
    async run([f], prog) {
      prog(0, 'Loading text recognition…');
      const worker = await ocrWorker(lang.value);
      try {
        const doc = await libLoad(f); const font = await doc.embedFont(StandardFonts.Helvetica); const texts = []; let found = 0;
        for (let n = 1; n <= f.pages; n++) {
          prog((n - 1) / f.pages, `Reading page ${n} of ${f.pages}`);
          const existing = (await pageText(f.pdf, n)).trim();
          if (skip.input.checked && existing.length > 20) { texts.push(existing); continue; }
          const r = await renderPage(f.pdf, n, { scale: 300 / 72, maxPixels: 9e6 });
          const { data } = await worker.recognize(await canvasBlob(r.canvas, 'image/png'), {}, { text: true, blocks: true });
          texts.push((data.text || '').trim());
          const pg = doc.getPage(n - 1); const v = pageView(pg);
          pg.pushOperators(PDFLib.setTextRenderingMode(PDFLib.TextRenderingMode.Invisible));
          for (const b of data.blocks || []) for (const p of b.paragraphs || []) for (const ln of p.lines || []) for (const w of ln.words || []) {
            const t = [...w.text].filter((ch) => canEncode(font, ch)).join('');
            if (!t.trim()) continue;
            const bw = (w.bbox.x1 - w.bbox.x0) / r.scale, bh = (w.bbox.y1 - w.bbox.y0) / r.scale;
            const size = Math.max(2, Math.min(bw / font.widthOfTextAtSize(t, 1), bh * 1.6));
            const pt = viewToPdf(pg, w.bbox.x0 / r.scale, w.bbox.y1 / r.scale - bh * 0.15);
            pg.drawText(t, { x: pt.x, y: pt.y, size, font, rotate: degrees(v.R) }); found++;
          }
          pg.pushOperators(PDFLib.setTextRenderingMode(PDFLib.TextRenderingMode.Fill));
          r.canvas.width = 0;
        }
        const base = baseName(f.name);
        return { results: [await pdfResult(doc, base + '-searchable.pdf'), { name: base + '-text.txt', blob: new Blob([texts.join('\n\n') + '\n'], { type: 'text/plain' }) }],
          zipName: base + '-ocr.zip', note: found ? `Recognized ${found} words.` : 'No new text was recognized on the scanned pages.' };
      } finally { await worker.terminate(); }
    },
  });
}

/* ---------- Header and footer ---------- */
export function headerFooter(root) {
  const f = {}; let size, margin, col, range;
  fileTool(root, {
    action: 'Add header and footer',
    options() {
      for (const k of ['hl', 'hc', 'hr', 'fl', 'fc', 'fr']) f[k] = text('');
      f.fc.value = 'Page {page} of {total}';
      size = number(10, 6, 36); margin = number(28, 6, 150); col = color('#1f2937'); range = text('All pages');
      return el('div', {},
        el('p', { class: 'muted', text: 'Type what should appear in each position. You can use {page}, {total}, {date} and {file}. Leave a box empty to skip it.' }),
        el('h3', { class: 'opt-title', text: 'Header' }), grid(field('Left', f.hl), field('Centre', f.hc), field('Right', f.hr)),
        el('h3', { class: 'opt-title', text: 'Footer' }), grid(field('Left', f.fl), field('Centre', f.fc), field('Right', f.fr)),
        el('h3', { class: 'opt-title', text: 'Style' }), grid(field('Font size', size), field('Margin from edge (pt)', margin), field('Colour', col), field('Pages', range, 'Leave empty for all. Use 2- to skip a cover page.')));
    },
    async run([file]) {
      const doc = await libLoad(file); const font = await doc.embedFont(StandardFonts.Helvetica);
      const pages = pagesFromInput(range.value, file.pages).sort((a, b) => a - b); const s = num(size, 10, 6, 36), m = num(margin, 28, 6, 150);
      const today = new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
      if (!Object.values(f).some((i) => i.value.trim())) throw new UserError('Type some text for the header or footer.');
      for (const i of Object.values(f)) if (!canEncode(font, i.value)) throw new UserError('The header or footer has characters this font does not support. Use plain Latin characters.');
      for (const pi of pages) {
        const pg = doc.getPage(pi); const v = pageView(pg);
        for (const [k, input] of Object.entries(f)) {
          const label = input.value.trim().replace(/\{page\}/g, pi + 1).replace(/\{total\}/g, file.pages).replace(/\{date\}/g, today).replace(/\{file\}/g, baseName(file.name)); if (!label) continue;
          const w = font.widthOfTextAtSize(label, s);
          const vx = k[1] === 'l' ? m : k[1] === 'r' ? v.vw - m - w : (v.vw - w) / 2, vy = k[0] === 'h' ? m + s * 0.72 : v.vh - m;
          const p = viewToPdf(pg, vx, vy); pg.drawText(label, { x: p.x, y: p.y, size: s, font, color: hexRgb(col.value), rotate: degrees(v.R) });
        }
      }
      return [await pdfResult(doc, baseName(file.name) + '-header-footer.pdf')];
    },
  });
}

/* ---------- Remove metadata ---------- */
export function metadata(root) {
  fileTool(root, {
    action: 'Remove metadata',
    options([f]) {
      const host = el('div', {}, el('p', { class: 'muted', text: 'Reading document details…' }));
      f.pdf.getMetadata().then(({ info, metadata: xmp }) => {
        const rows = Object.entries(info || {}).filter(([k, v]) => v && typeof v === 'string' && !/^PDFFormatVersion$/.test(k));
        host.replaceChildren(el('p', { class: 'muted', text: rows.length || xmp ? 'These details are stored inside the file and will be removed:' : 'This file has no document details stored. Saving will still clear the file ID.' }),
          el('dl', { class: 'meta' }, rows.map(([k, v]) => [el('dt', { text: k }), el('dd', { text: v })])),
          xmp ? el('p', { class: 'muted', text: 'It also carries an embedded XMP metadata record, which will be removed.' }) : null,
          el('p', { class: 'muted', text: 'Photos placed inside the PDF can carry their own camera details. Those are not changed.' }));
      }).catch(() => host.replaceChildren(el('p', { class: 'muted', text: 'Author, title, software, dates and the file ID will be removed.' })));
      return host;
    },
    async run([f]) {
      const doc = await libLoad(f); stripMetadata(doc);
      return { results: [{ name: baseName(f.name) + '-clean.pdf', blob: new Blob([await doc.save({ useObjectStreams: true })], { type: 'application/pdf' }) }], note: 'Author, title, software, dates and file ID removed.' };
    },
  });
}

/* ---------- Flatten ---------- */
export function flatten(root) {
  let mode;
  fileTool(root, {
    action: 'Flatten PDF',
    options() {
      mode = select([['forms', 'Form fields only: answers become part of the page, and text stays selectable'], ['all', 'Everything: each page becomes an image, so nothing can be edited or copied']], 'forms');
      return grid(field('What to flatten', mode));
    },
    async run([f], prog) {
      if (mode.value === 'forms') {
        const doc = await libLoad(f); const form = doc.getForm(); const n = form.getFields().length;
        if (n) form.flatten();
        return { results: [await pdfResult(doc, baseName(f.name) + '-flattened.pdf')], note: n ? `${n} form field${n === 1 ? '' : 's'} flattened.` : 'This PDF had no form fields, so nothing needed flattening.' };
      }
      const out = await PDFDocument.create();
      for (let n = 1; n <= f.pages; n++) {
        prog(n / f.pages, `Page ${n} of ${f.pages}`);
        const r = await renderPage(f.pdf, n, { scale: 150 / 72, maxPixels: 12e6 });
        const img = await out.embedJpg(await blobBytes(await canvasBlob(r.canvas, 'image/jpeg', 0.88)));
        out.addPage([r.vw, r.vh]).drawImage(img, { x: 0, y: 0, width: r.vw, height: r.vh }); r.canvas.width = 0;
      }
      return [await pdfResult(out, baseName(f.name) + '-flattened.pdf')];
    },
  });
}
