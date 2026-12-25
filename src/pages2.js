// More page tools: order, sheets, sizes, margins, blank and repeated pages, scans, stamps and bookmarks.
import { fileTool, select, viewToPdf, hexRgb, canEncode, pagesFromInput, fmtSize } from './core.js';
import { PDFLib, PDFDocument, UserError, el, btn, field, toast, t, baseName, readPdf, libLoad, shot, canvasBlob, pageView, num, text, number, color, check, grid, say, pdfResult, pages, N, PAPERS, PAPER_NAMES,
  filePick, settle, embed, place, copyOut, addPicture, wordsOn, each, listOf, factList } from './kit.js';
import { inkOf } from './blocks.js';
const { StandardFonts, degrees, rgb } = PDFLib;

export function reverse(root) {
  fileTool(root, { action: 'Reverse pages', options: () => say('The last page becomes the first. Handy when a scanner or printer put everything in backwards.'),
    async run([f]) { const src = await libLoad(f); return [await pdfResult(await copyOut(src, [...Array(f.pages).keys()].reverse()), baseName(f.name) + '-reversed.pdf')]; } });
}

/* ---------- Several pages on one sheet ---------- */
export function nup(root) {
  let per, size, line, gap;
  fileTool(root, { action: 'Create PDF', options() { per = select([['2', '2 pages'], ['4', '4 pages'], ['6', '6 pages'], ['8', '8 pages'], ['9', '9 pages'], ['16', '16 pages']], '2'); size = select(PAPER_NAMES, 'letter'); gap = select([['0', 'None'], ['8', 'Small'], ['18', 'Wide']], '8'); line = check('Draw a thin line around each page', true); return el('div', {}, grid(field('Pages on each sheet', per), field('Paper size', size), field('Space between pages', gap)), line.node); },
    async run([f], prog) {
      const src = await libLoad(f); settle(src); const out = await PDFDocument.create(), k = +per.value, ps = src.getPages(), v = pageView(ps[0]), tall = v.vh >= v.vw;
      let [W, H] = PAPERS[size.value]; const G = { 2: [2, 1], 4: [2, 2], 6: [3, 2], 8: [4, 2], 9: [3, 3], 16: [4, 4] }[k]; let [c, r] = G; const wide = c !== r; // the sheet turns so that the pages come out as large as possible
      if (tall ? wide : !wide) [W, H] = [H, W]; else if (!tall && wide) [c, r] = [r, c];
      const m = 18, g = +gap.value, cw = (W - 2 * m - g * (c - 1)) / c, ch = (H - 2 * m - g * (r - 1)) / r;
      for (let i = 0; i < ps.length; i += k) { prog(i / ps.length, 'Placing pages…'); const sheet = out.addPage([W, H]);
        for (let j = 0; j < k && i + j < ps.length; j++) { const p = ps[i + j], b = place(sheet, await embed(out, p), p, m + (j % c) * (cw + g), H - m - ch - Math.floor(j / c) * (ch + g), cw, ch); if (line.input.checked) sheet.drawRectangle({ x: b.x, y: b.y, width: b.w, height: b.h, borderColor: rgb(0.7, 0.72, 0.76), borderWidth: 0.6 }); } }
      return [await pdfResult(out, `${baseName(f.name)}-${k}-per-sheet.pdf`)];
    } });
}

/* ---------- Booklet ---------- */
export function booklet(root) {
  let size;
  fileTool(root, { action: 'Make a booklet', options() { size = select(PAPER_NAMES, 'letter'); return el('div', {}, grid(field('Paper size', size)), say('Print on both sides, flip on the short edge, stack the sheets and fold them in the middle. The pages are then in order.')); },
    async run([f], prog) {
      const src = await libLoad(f); settle(src); const out = await PDFDocument.create(), ps = src.getPages(), n = Math.ceil(ps.length / 4) * 4, [h, w] = PAPERS[size.value], m = 16;
      const put = async (sheet, i, x) => { if (ps[i]) place(sheet, await embed(out, ps[i]), ps[i], x + m, m, w / 2 - 2 * m, h - 2 * m); };
      for (let s = 0; s < n / 2; s++) { prog(s / (n / 2), 'Placing pages…'); const sheet = out.addPage([w, h]), lo = s, hi = n - 1 - s, front = s % 2 === 0; await put(sheet, front ? hi : lo, 0); await put(sheet, front ? lo : hi, w / 2); }
      return { results: [await pdfResult(out, baseName(f.name) + '-booklet.pdf')], note: `${n / 4} ${t(n / 4 === 1 ? 'sheet of paper' : 'sheets of paper')}, ${t('printed on both sides.')}` };
    } });
}

/* ---------- Page size and margins ---------- */
export function resize(root) {
  let size, how;
  fileTool(root, { action: 'Resize pages', options() { size = select(PAPER_NAMES, 'letter'); how = select([['keep', 'Fit the whole page'], ['fill', 'Fill the paper, edges may be cut'], ['same', 'Keep the size, add or cut white space']], 'keep'); return grid(field('New page size', size), field('How to fit', how)); },
    async run([f], prog) {
      const src = await libLoad(f); settle(src); const out = await PDFDocument.create(), ps = src.getPages();
      for (const [i, p] of ps.entries()) { prog(i / ps.length, 'Placing pages…'); const v = pageView(p); let [W, H] = PAPERS[size.value]; if (v.vw > v.vh) [W, H] = [H, W]; const q = out.addPage([W, H]), e = await embed(out, p);
        if (how.value === 'keep') place(q, e, p, 0, 0, W, H); else { const z = how.value === 'fill' ? Math.max(W / v.vw, H / v.vh) : 1; place(q, e, p, (W - v.vw * z) / 2, (H - v.vh * z) / 2, v.vw * z, v.vh * z); } }
      return [await pdfResult(out, `${baseName(f.name)}-${size.value}.pdf`)];
    } });
}
export function margins(root) {
  let side, mm, lines;
  fileTool(root, { action: 'Add margins', options() { side = select([['all', 'All around'], ['left', 'Left, for binding'], ['right', 'Right, for notes'], ['bottom', 'Bottom, for notes']], 'all'); mm = number(20, 1, 150); lines = check('Draw lines to write on', false); return el('div', {}, grid(field('Where', side), field('Space to add (mm)', mm)), lines.node, say('Nothing on the page gets smaller. The paper grows instead.')); },
    async run([f]) {
      const doc = await libLoad(f), d = num(mm, 20, 1, 150) * 72 / 25.4;
      for (const p of doc.getPages()) { const v = pageView(p), s = side.value, add = { l: s === 'all' || s === 'left' ? d : 0, r: s === 'all' || s === 'right' ? d : 0, t: s === 'all' ? d : 0, b: s === 'all' || s === 'bottom' ? d : 0 };
        // The sides are what the reader sees; a turned page keeps them on the right edge of the paper.
        const m = { 0: add, 90: { l: add.t, t: add.r, r: add.b, b: add.l }, 180: { l: add.r, r: add.l, t: add.b, b: add.t }, 270: { l: add.b, b: add.r, r: add.t, t: add.l } }[v.R], box = [v.x0 - m.l, v.y0 - m.b, v.w + m.l + m.r, v.h + m.t + m.b];
        p.setMediaBox(...box); p.setCropBox(...box); for (const k of ['TrimBox', 'BleedBox', 'ArtBox']) p.node.delete(N(k));
        if (lines.input.checked && s !== 'all' && s !== 'left') { const w = pageView(p), r = s === 'right', x1 = r ? w.vw - d + 10 : 24, x2 = r ? w.vw - 14 : w.vw - 24, y0 = r ? 40 : w.vh - d + 20, y1 = w.vh - 14; for (let y = y0; y < y1; y += 22) { const a = viewToPdf(p, x1, y), b = viewToPdf(p, x2, y); p.drawLine({ start: a, end: b, thickness: 0.6, color: rgb(0.68, 0.72, 0.78) }); } } }
      return [await pdfResult(doc, baseName(f.name) + '-margins.pdf')];
    } });
}
export function splitHalf(root) {
  let dir, order, first;
  fileTool(root, { action: 'Split the pages', options() { dir = select([['v', 'Down the middle (left and right)'], ['h', 'Across the middle (top and bottom)']], 'v'); order = select([['1', 'Left or top half first'], ['2', 'Right or bottom half first']], '1'); first = check('Leave the first page whole, for example a cover', false); return el('div', {}, grid(field('Where to cut', dir), field('Order', order)), first.node, say('For book scans where two pages share one picture.')); },
    async run([f]) {
      const src = await libLoad(f), list = []; for (let i = 0; i < f.pages; i++) list.push(i, ...(first.input.checked && !i ? [] : [i])); const out = await copyOut(src, list); let k = 0;
      for (let i = 0; i < f.pages; i++) { if (first.input.checked && !i) { k++; continue; } for (let j = 0; j < 2; j++) { const p = out.getPage(k++), v = pageView(p), late = (j === 1) !== (order.value === '2'), side = dir.value === 'v'; // late: the right or bottom half
        const a = viewToPdf(p, side && late ? v.vw / 2 : 0, !side && late ? v.vh / 2 : 0), b = viewToPdf(p, side && !late ? v.vw / 2 : v.vw, !side && !late ? v.vh / 2 : v.vh), x = Math.min(a.x, b.x), y = Math.min(a.y, b.y), w = Math.abs(a.x - b.x), h = Math.abs(a.y - b.y); p.setCropBox(x, y, w, h); p.setMediaBox(x, y, w, h); } }
      return [await pdfResult(out, baseName(f.name) + '-halves.pdf')];
    } });
}
export function flip(root) {
  let how, range;
  fileTool(root, { action: 'Flip pages', options() { how = select([['h', 'Left to right (mirror)'], ['v', 'Top to bottom']], 'h'); range = text('All pages'); return grid(field('Flip', how), field('Pages', range, 'Leave empty for all.')); },
    async run([f]) { const src = await libLoad(f); settle(src); const out = await copyOut(src, [...Array(f.pages).keys()]);
      for (const i of pagesFromInput(range.value, f.pages)) { const p = out.getPage(i), v = pageView(p), side = (how.value === 'h') !== (v.R % 180 === 90), m = side ? [-1, 0, 0, 1, 2 * v.x0 + v.w, 0] : [1, 0, 0, -1, 0, 2 * v.y0 + v.h]; p.node.normalize(); const c = out.context, a = c.register(c.contentStream([PDFLib.pushGraphicsState(), PDFLib.concatTransformationMatrix(...m)])), b = c.register(c.contentStream([PDFLib.popGraphicsState()])); p.node.wrapContentStreams(a, b); p.node.delete(N('Annots')); }
      return [await pdfResult(out, baseName(f.name) + '-flipped.pdf')]; } });
}
export function longPage(root) {
  let gap;
  fileTool(root, { action: 'Join into one page', options() { gap = number(0, 0, 100); return el('div', {}, grid(field('Space between pages (pt)', gap)), say('All pages in one tall page, for reading on a phone or posting as one picture.')); },
    async run([f]) { const src = await libLoad(f); settle(src); const out = await PDFDocument.create(), ps = src.getPages(), W = Math.max(...ps.map((p) => pageView(p).vw)), g = num(gap, 0, 0, 100), hs = ps.map((p) => { const v = pageView(p); return v.vh * W / v.vw; }), H = hs.reduce((a, b) => a + b, 0) + g * (ps.length - 1), z = Math.min(1, 14400 / H), page = out.addPage([W * z, H * z]); let y = H * z; if (z < 0.25) throw new UserError('That is too many pages for one long page. Split the PDF first.');
      for (const [i, p] of ps.entries()) { y -= hs[i] * z; place(page, await embed(out, p), p, 0, y, W * z, hs[i] * z); y -= g * z; } return [await pdfResult(out, baseName(f.name) + '-long.pdf')]; } });
}

/* ---------- Blank, repeated and mixed pages ---------- */
export async function blankPages(f, prog) { const out = []; await each(f, prog, async (n) => { if ((await wordsOn(f.pdf, n)).trim()) return; const { canvas } = await shot(f.pdf, n, { width: 240 }); if (inkOf(canvas) < 0.0012) out.push(n); }); return out; }
// Looked for once, as soon as the file is added; the button then uses the same answer.
const once = (fn) => { const kept = new WeakMap(); return (f, prog) => { if (!kept.has(f)) { const job = fn(f, prog || (() => {})); kept.set(f, job); job.catch(() => kept.delete(f)); } return kept.get(f); }; };
const blankOnce = once(blankPages);
export function removeBlank(root) {
  fileTool(root, { details: async (f) => { const b = await blankOnce(f); return factList([['Blank pages', b.length ? `${listOf(b)} (${b.length} / ${f.pages})` : '']], 'No blank pages were found in this PDF.'); }, action: 'Remove blank pages', options: () => say('Finds empty pages, also in scans with specks and shadows, and takes them out. You are told which ones.'),
    async run([f], prog) { const gone = await blankOnce(f, prog); if (!gone.length) throw new UserError('No blank pages were found in this PDF.'); if (gone.length === f.pages) throw new UserError('Every page looks blank, so nothing was removed.');
      const src = await libLoad(f); return { results: [await pdfResult(await copyOut(src, [...Array(f.pages).keys()].filter((i) => !gone.includes(i + 1))), baseName(f.name) + '-no-blanks.pdf')], note: `${t(gone.length === 1 ? 'Blank page removed:' : 'Blank pages removed:')} ${listOf(gone)}.` }; } });
}
const repeatsOnce = once(async (f, prog) => { const seen = [], gone = [], like = [];
  await each(f, prog, async (n) => { const words = (await wordsOn(f.pdf, n)).replace(/\s+/g, ' ').trim(), { canvas, vw, vh } = await shot(f.pdf, n, { width: 160 }), d = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data, g = new Uint8Array(d.length / 4); for (let i = 0; i < g.length; i++) g[i] = (d[i * 4] + d[i * 4 + 1] * 2 + d[i * 4 + 2]) >> 2;
        const twin = seen.find((s) => s.words === words && s.g.length === g.length && Math.abs(s.vw - vw) < 1 && Math.abs(s.vh - vh) < 1 && (() => { let sum = 0, far = 0; for (let i = 0; i < g.length; i++) { const e = Math.abs(g[i] - s.g[i]); sum += e; if (e > 60) far++; } return sum / g.length < 1.2 && far / g.length < 0.0015; })()); if (twin) { gone.push(n); like.push([n, twin.n]); } else seen.push({ n, words, g, vw, vh }); });
  return { gone, like }; });
export function removeRepeats(root) {
  fileTool(root, { details: async (f) => { const { gone, like } = await repeatsOnce(f); return factList([...like.slice(0, 8).map(([a, b]) => [`${t('Page')} ${a}`, `${t('same as page')} ${b}`]), ['All repeated pages', gone.length > 8 ? listOf(gone) : '']], 'No repeated pages were found in this PDF.'); }, action: 'Remove repeated pages', options: () => say('Finds pages that are the same as an earlier page and keeps the first one.'),
    async run([f], prog) { const { gone } = await repeatsOnce(f, prog);
      if (!gone.length) throw new UserError('No repeated pages were found in this PDF.');
      const src = await libLoad(f); return { results: [await pdfResult(await copyOut(src, [...Array(f.pages).keys()].filter((i) => !gone.includes(i + 1))), baseName(f.name) + '-no-repeats.pdf')], note: `${t(gone.length === 1 ? 'Repeated page removed:' : 'Repeated pages removed:')} ${listOf(gone)}.` }; } });
}
export function mix(root) {
  let back;
  fileTool(root, { multiple: true, min: 2, action: 'Mix the pages', options() { back = check('The second file was scanned from back to front', true); return el('div', {}, back.node, say('For scanners that only read one side: scan all the fronts, turn the stack over, scan all the backs, then mix the two files here.')); },
    async run(fs) { const [a, b] = await Promise.all(fs.slice(0, 2).map(libLoad)), out = await PDFDocument.create(), pa = await out.copyPages(a, a.getPageIndices()), ib = b.getPageIndices(); if (back.input.checked) ib.reverse(); const pb = await out.copyPages(b, ib); for (let i = 0; i < Math.max(pa.length, pb.length); i++) { if (pa[i]) out.addPage(pa[i]); if (pb[i]) out.addPage(pb[i]); }
      return { results: [await pdfResult(out, baseName(fs[0].name) + '-mixed.pdf')], note: pa.length === pb.length ? '' : `${t('The files have different page counts:')} ${pa.length}, ${pb.length}.` }; } });
}
export function splitSize(root) {
  let mb;
  fileTool(root, { action: 'Split by size', options() { mb = number(5, 0.1, 500, 0.5); return grid(field('Largest size for each file (MB)', mb)); },
    async run([f], prog) { const lim = num(mb, 5, 0.05, 500) * 1e6, src = await libLoad(f), results = [], over = []; let at = 0; if (f.size <= lim) throw new UserError('This PDF is already smaller than that.');
      const make = async (n) => pdfResult(await copyOut(src, Array.from({ length: n }, (_, i) => at + i)), 'x.pdf');
      while (at < f.pages) { prog(at / f.pages, `${t('Page')} ${at + 1} / ${f.pages}`); let lo = 1, hi = f.pages - at, best = await make(1); if (best.blob.size > lim) over.push(at + 1); else { let guess = Math.min(hi, Math.max(1, Math.floor(lim / (f.size / f.pages)))); while (lo < hi) { const r = await make(guess); if (r.blob.size <= lim) { best = r; lo = guess; if (guess === hi) break; } else hi = guess - 1; if (lo >= hi) break; guess = Math.ceil((lo + hi) / 2); } }
        results.push({ name: `${baseName(f.name)}-part-${results.length + 1}.pdf`, blob: best.blob }); at += best.blob.size > lim ? 1 : lo; }
      return { results, zipName: baseName(f.name) + '-parts.zip', note: over.length ? `${t('These pages are larger than the limit on their own:')} ${listOf(over)}. ${t('Compress PDF can make them smaller.')}` : `${t('Every file fits under')} ${num(mb, 5, 0.05, 500)} MB.` }; } });
}
export function splitStack(root) {
  fileTool(root, { action: 'Split the stack', options: () => say('Scan many papers in one go with an empty sheet between them. Each paper comes back as its own PDF, and the empty sheets are gone.'),
    async run([f], prog) { const gap = new Set(await blankPages(f, prog)), groups = [[]]; for (let n = 1; n <= f.pages; n++) if (gap.has(n)) { if (groups[groups.length - 1].length) groups.push([]); } else groups[groups.length - 1].push(n - 1); const list = groups.filter((g) => g.length); if (list.length < 2) throw new UserError('No blank separator pages were found, so there is nothing to split.');
      const src = await libLoad(f), results = []; for (const [i, g] of list.entries()) results.push(await pdfResult(await copyOut(src, g), `${baseName(f.name)}-${i + 1}.pdf`)); return { results, zipName: baseName(f.name) + '-split.zip' }; } });
}

/* ---------- Bookmarks ---------- */
export function setOutline(doc, list) { // [{ level, title, page }], page counts from 0
  const c = doc.context, root = c.obj({}), rr = c.register(root), stack = [{ d: root, ref: rr, level: -1, kids: [] }], all = [stack[0]];
  for (const it of list) { while (stack[stack.length - 1].level >= it.level) stack.pop(); const up = stack[stack.length - 1], d = c.obj({ Dest: [doc.getPage(it.page).ref, N('Fit')] }); d.set(N('Title'), PDFLib.PDFHexString.fromText(it.title)); const o = { d, ref: c.register(d), level: it.level, kids: [] }; d.set(N('Parent'), up.ref); up.kids.push(o); stack.push(o); all.push(o); }
  const count = (o) => o.kids.reduce((s, k) => s + 1 + count(k), 0);
  for (const o of all) if (o.kids.length) { o.d.set(N('First'), o.kids[0].ref); o.d.set(N('Last'), o.kids[o.kids.length - 1].ref); o.d.set(N('Count'), c.obj(count(o))); o.kids.forEach((k, i) => { if (i) k.d.set(N('Prev'), o.kids[i - 1].ref); if (o.kids[i + 1]) k.d.set(N('Next'), o.kids[i + 1].ref); }); }
  doc.catalog.set(N('Outlines'), rr); doc.catalog.set(N('PageMode'), N('UseOutlines'));
}
export function bookmarks(root) {
  let area;
  fileTool(root, { action: 'Save bookmarks', options([f]) {
      area = el('textarea', { class: 'input txt-area', rows: 9, placeholder: '1 Introduction\n3 Costs\n  4 Travel\n9 Signatures', 'aria-label': t('Bookmarks') });
      const find = btn('Find headings for me', { class: 'ghost', icon: 'list', onclick: async () => { find.disabled = true; try { const { headings } = await import('./blocks.js'); const h = await headings(f); if (h.length) area.value = h.map((x) => '  '.repeat(x.level) + x.page + ' ' + x.title).join('\n'); else toast('No clear headings were found. Type your own list.', 'info'); } catch (e) { toast(e); } find.disabled = false; } });
      (async () => { const out = [], walk = async (l, lv) => { for (const o of l || []) { let p = 0; try { const d = typeof o.dest === 'string' ? await f.pdf.getDestination(o.dest) : o.dest; if (d?.[0]) p = typeof d[0] === 'object' ? await f.pdf.getPageIndex(d[0]) + 1 : d[0] + 1; } catch { /* a bookmark that points nowhere */ } if (p) out.push('  '.repeat(lv) + p + ' ' + o.title.replace(/\s+/g, ' ').trim()); await walk(o.items, lv + 1); } }; await walk(await f.pdf.getOutline().catch(() => null), 0); if (out.length && !area.value) area.value = out.join('\n'); })();
      return el('div', {}, el('div', { class: 'row' }, find), field('One bookmark on each line: the page number, then the title', area, 'Start a line with two spaces to put it under the one above.')); },
    async run([f]) { const list = area.value.split('\n').filter((l) => l.trim()).map((l) => { const m = /^(\s*)(\d+)[\s.,:-]+(.+)$/.exec(l); if (!m) throw new UserError(`${t('Start each line with a page number:')} "${l.trim()}"`); const p = +m[2]; if (p < 1 || p > f.pages) throw new UserError(`${t('This PDF has no page')} ${p}.`); return { level: Math.min(5, Math.floor(m[1].replace(/\t/g, '  ').length / 2)), page: p - 1, title: m[3].trim() }; }); if (!list.length) throw new UserError('Add at least one bookmark.');
      const doc = await libLoad(f); setOutline(doc, list); return { results: [await pdfResult(doc, baseName(f.name) + '-bookmarks.pdf')], note: `${list.length} ${t(list.length === 1 ? 'bookmark' : 'bookmarks')}.` }; } });
}

/* ---------- Scans ---------- */
export function grayscale(root) {
  let how;
  fileTool(root, { action: 'Remove the colour', options() { how = select([['soft', 'Grey, and words can still be selected'], ['grey', 'Grey pictures, for the cheapest printing'], ['bw', 'Pure black and white, for faxing']], 'soft'); return grid(field('Result', how)); },
    async run([f], prog) { const src = await libLoad(f), base = baseName(f.name) + '-grey.pdf';
      if (how.value === 'soft') { for (const [i, p] of src.getPages().entries()) { prog(i / f.pages); const v = pageView(p), c = src.context; const gs = p.node.newExtGState('Gry', c.obj({ Type: 'ExtGState', BM: 'Saturation' })); p.pushOperators(PDFLib.pushGraphicsState(), PDFLib.setGraphicsState(gs), PDFLib.setFillingGrayscaleColor(0.5), PDFLib.rectangle(v.x0, v.y0, v.w, v.h), PDFLib.fill(), PDFLib.popGraphicsState()); } return [await pdfResult(src, base)]; }
      const out = await PDFDocument.create(); await each(f, prog, async (n) => { const r = await shot(f.pdf, n, { scale: 200 / 72 }), g = r.canvas.getContext('2d'), im = g.getImageData(0, 0, r.canvas.width, r.canvas.height), d = im.data; for (let i = 0; i < d.length; i += 4) { let v = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11; if (how.value === 'bw') v = v > 160 ? 255 : 0; d[i] = d[i + 1] = d[i + 2] = v; } g.putImageData(im, 0, 0);
        if (how.value === 'bw') { const e = await out.embedPng(new Uint8Array(await (await canvasBlob(r.canvas, 'image/png')).arrayBuffer())), p = out.addPage([r.vw, r.vh]); p.drawImage(e, { x: 0, y: 0, width: r.vw, height: r.vh }); } else await addPicture(out, r.canvas, r.vw, r.vh); });
      return { results: [await pdfResult(out, base)], note: 'The pages are now pictures, so the words can no longer be selected.' }; } });
}
// How far a page leans, in degrees: the angle at which the lines of text line up best.
export function leanOf(canvas) {
  const w = canvas.width, h = canvas.height, d = canvas.getContext('2d').getImageData(0, 0, w, h).data, pts = []; let mean = 0; for (let i = 0; i < d.length; i += 4) mean += d[i] + d[i + 1] + d[i + 2]; mean /= (d.length / 4) * 3; const cut = Math.min(150, mean * 0.72);
  for (let y = Math.round(h * 0.04); y < h * 0.96; y++) for (let x = Math.round(w * 0.05); x < w * 0.95; x++) { const i = (y * w + x) * 4; if ((d[i] + d[i + 1] + d[i + 2]) / 3 < cut) pts.push(x, y); } if (pts.length < 600) return 0;
  const step = Math.max(1, Math.floor(pts.length / 2 / 40000)), score = (a) => { const s = Math.sin(a * Math.PI / 180), c = Math.cos(a * Math.PI / 180), rows = new Float64Array(h + w); for (let i = 0; i < pts.length; i += 2 * step) rows[Math.max(0, Math.min(rows.length - 1, Math.round(pts[i + 1] * c - pts[i] * s + w / 2)))]++; let e = 0; for (let i = 1; i < rows.length; i++) e += (rows[i] - rows[i - 1]) ** 2; return e; };
  let best = 0, top = -1; const zero = score(0); for (let a = -12; a <= 12; a += 0.5) { const s = score(a); if (s > top) { top = s; best = a; } } for (let k = 0.25; k > 0.02; k /= 2) for (const a of [best - k, best + k]) { const s = score(a); if (s > top) { top = s; best = a; } } return top > zero * 1.04 ? best : 0;
}
export function straighten(root) {
  fileTool(root, { action: 'Straighten', options: () => say('Finds how far each scanned page leans and turns it back, up to 12 degrees.'),
    async run([f], prog) { const src = await libLoad(f), out = await PDFDocument.create(), done = [], ps = src.getPages();
      await each(f, prog, async (n) => { const { canvas } = await shot(f.pdf, n, { width: 900 }), a = leanOf(canvas), p = ps[n - 1]; if (Math.abs(a) < 0.15) { const [q] = await out.copyPages(src, [n - 1]); out.addPage(q); return; } done.push(n);
        const v = pageView(p), e = await embed(out, p), q = out.addPage([v.vw, v.vh]), th = a * Math.PI / 180, c = Math.cos(th), s = Math.sin(th), cx = v.vw / 2, cy = v.vh / 2; // turned around the middle of the page
        q.pushOperators(PDFLib.pushGraphicsState(), PDFLib.concatTransformationMatrix(c, s, -s, c, cx - cx * c + cy * s, cy - cx * s - cy * c)); place(q, e, p, 0, 0, v.vw, v.vh); q.pushOperators(PDFLib.popGraphicsState()); });
      if (!done.length) throw new UserError('Every page is already straight.'); return { results: [await pdfResult(out, baseName(f.name) + '-straight.pdf')], note: `${t(done.length === 1 ? 'Page straightened:' : 'Pages straightened:')} ${listOf(done)}.` }; } });
}
export function cleanScan(root) {
  let look;
  fileTool(root, { pictures: true, action: 'Clean up', options() { look = select([['clean', 'White paper, colours kept'], ['grey', 'Grey'], ['bw', 'Black and white']], 'clean'); return el('div', {}, grid(field('Result', look)), say('Takes away shadows, yellow paper and grey backgrounds. Pages with real text are left as they are.')); },
    async run([f], prog) { const { tidy } = await import('./pagefind.js'), src = await libLoad(f), out = await PDFDocument.create(); let k = 0;
      await each(f, prog, async (n) => { const words = (await wordsOn(f.pdf, n)).trim(), ops = words ? await (await f.pdf.getPage(n)).getOperatorList() : null; if (words && ops.fnArray.length > 60 && !/^\s*$/.test(words) && !(await isScan(f, n))) { const [q] = await out.copyPages(src, [n - 1]); out.addPage(q); return; }
        const r = await shot(f.pdf, n, { scale: 200 / 72 }), g = r.canvas.getContext('2d'), o = tidy(g.getImageData(0, 0, r.canvas.width, r.canvas.height), look.value); g.putImageData(o instanceof ImageData ? o : new ImageData(o.data, o.width, o.height), 0, 0); await addPicture(out, r.canvas, r.vw, r.vh, 0.88); k++; });
      if (!k) throw new UserError('No scanned pages were found in this PDF.'); return [await pdfResult(out, baseName(f.name) + '-clean-scan.pdf')]; } });
}
// A scanned page: one picture covers nearly all of it (its words, if any, were added by text recognition).
export async function isScan(f, n) { const p = await f.pdf.getPage(n), { fnArray: fn, argsArray: ar } = await p.getOperatorList(), { OPS, Util } = await import('./core.js').then((m) => m.pdfjs()), v = p.getViewport({ scale: 1 }); let m = [1, 0, 0, 1, 0, 0]; const st = []; for (let i = 0; i < fn.length; i++) { if (fn[i] === OPS.save) st.push(m); else if (fn[i] === OPS.restore) m = st.pop() || m; else if (fn[i] === OPS.transform) m = Util.transform(m, ar[i]); else if (fn[i] === OPS.paintImageXObject || fn[i] === OPS.paintInlineImageXObject) { if (Math.abs(m[0] * m[3] - m[1] * m[2]) > v.width * v.height * 0.7) return true; } } return false; }

/* ---------- Repair ---------- */
export function repair(root) {
  const run = async ([d], prog) => {
    const f = d.file, bytes = new Uint8Array(await f.arrayBuffer()), name = baseName(f.name) + '-repaired.pdf'; prog(0.2, 'Looking at the file…'); const core = await import('./core.js'); let pdf = null; try { pdf = await core.openPdfjs(bytes.slice()); } catch (e) { if (e?.name === 'PasswordException') throw new UserError('This PDF has a password. Use Unlock PDF first, then repair it.'); }
    let doc = null; try { doc = await PDFDocument.load(bytes, { throwOnInvalidObject: false, updateMetadata: false }); const n = doc.getPageCount(); if (!n || (pdf && n < pdf.numPages)) doc = null; } catch { doc = null; }
    if (doc) { prog(0.6, 'Writing a clean copy…'); const out = await copyOut(doc, doc.getPageIndices()), r = await pdfResult(out, name); try { const p2 = await core.openPdfjs(new Uint8Array(await r.blob.arrayBuffer())); if (!pdf || p2.numPages >= pdf.numPages) return { results: [r], note: `${t('A clean copy was written with')} ${out.getPageCount()} ${t(out.getPageCount() === 1 ? 'page' : 'pages')}.` }; } catch { /* the pages are saved as pictures instead */ } }
    if (!pdf) throw new UserError('This file is too damaged to repair. If it was a download, try downloading it again.');
    const out = await PDFDocument.create(), lost = []; for (let n = 1; n <= pdf.numPages; n++) { prog(0.3 + 0.7 * n / pdf.numPages, `${t('Page')} ${n} / ${pdf.numPages}`); try { const r = await shot(pdf, n, { scale: 200 / 72 }); await addPicture(out, r.canvas, r.vw, r.vh); } catch { lost.push(n); } } if (!out.getPageCount()) throw new UserError('This file is too damaged to repair. If it was a download, try downloading it again.');
    return { results: [await pdfResult(out, name)], note: `${t('The pages were saved as pictures, because the file itself could not be fixed.')}${lost.length ? ` ${t('Pages that could not be saved:')} ${listOf(lost)}.` : ''}` };
  };
  fileTool(root, { kind: 'any', accept: 'application/pdf,.pdf', action: 'Repair', pickLabel: 'Select a PDF', options: () => say('For a PDF that will not open, shows errors or was cut off. What can be saved is written into a clean new file.'), run });
}

/* ---------- Stamps ---------- */
export function bates(root) {
  let pre, start, digits, suf, pos, size, col;
  fileTool(root, { multiple: true, action: 'Add numbers', options() { pre = text('e.g. SMITH-', 'DOC-'); suf = text(''); start = number(1, 0, 99999999); start.inputMode = 'numeric'; digits = select(['4', '5', '6', '7', '8'].map((x) => [x, x]), '6'); pos = select([['br', 'Bottom right'], ['bc', 'Bottom centre'], ['bl', 'Bottom left'], ['tr', 'Top right'], ['tl', 'Top left']], 'br'); size = number(10, 6, 24); col = color('#111827'); return el('div', {}, grid(field('Before the number', pre), field('First number', start), field('Digits', digits), field('After the number', suf), field('Position', pos), field('Text size', size), field('Colour', col)), say('Every page gets its own number, and counting carries on from one file to the next.')); },
    async run(files, prog) { let n = Math.round(num(start, 1, 0, 99999999)); const results = [], s = num(size, 10, 6, 24), m = 24, a = n; for (const [i, f] of files.entries()) { prog(i / files.length, f.name); const doc = await libLoad(f), font = await doc.embedFont(StandardFonts.HelveticaBold), from = n; for (const p of doc.getPages()) { const v = pageView(p), str = pre.value + String(n++).padStart(+digits.value, '0') + suf.value; if (!canEncode(font, str)) throw new UserError('Use plain letters and numbers in the label.'); const w = font.widthOfTextAtSize(str, s), x = pos.value[1] === 'l' ? m : pos.value[1] === 'c' ? (v.vw - w) / 2 : v.vw - m - w, y = pos.value[0] === 't' ? m + s : v.vh - m, q = viewToPdf(p, x, y); p.drawText(str, { x: q.x, y: q.y, size: s, font, color: hexRgb(col.value), rotate: degrees(v.R) }); } results.push(await pdfResult(doc, `${baseName(f.name)}-${pre.value.replace(/[^\w-]/g, '')}${from}.pdf`)); }
      const z = (k) => pre.value + String(k).padStart(+digits.value, '0') + suf.value; return { results, zipName: 'numbered.zip', note: `${z(a)} ${t('to')} ${z(n - 1)}` }; } });
}
export function letterhead(root) {
  let pick, over;
  fileTool(root, { action: 'Put it on the letterhead', options() { pick = filePick('Select the letterhead', 'application/pdf,.pdf,.docx,image/*'); over = select([['under', 'Behind the text'], ['over', 'On top of the text']], 'under'); return el('div', {}, grid(field('Letterhead', pick.node, 'A PDF or a picture. Its first page goes on page 1 and its last page on the rest.'), field('Where', over))); },
    async run([f]) { if (!pick.file) throw new UserError('Select the letterhead first.'); let hd; if (/^image\//.test(pick.file.type)) { const { decodeImage } = await import('./tools.js'), im = await decodeImage(pick.file), c = el('canvas', { width: im.width, height: im.height }); c.getContext('2d').drawImage(im, 0, 0); hd = await PDFDocument.create(); const e = await hd.embedPng(new Uint8Array(await (await canvasBlob(c, 'image/png')).arrayBuffer())), v = pageView((await libLoad(f)).getPage(0)), whole = im.height / im.width > 0.9, h = whole ? v.vh : v.vw * im.height / im.width; hd.addPage([v.vw, v.vh]).drawImage(e, { x: 0, y: v.vh - h, width: v.vw, height: h }); } else hd = await libLoad(await readPdf(pick.file));
      const doc = await libLoad(f), hp = hd.getPages(), e = {}; for (const [i, p] of doc.getPages().entries()) { const k = i ? hp.length - 1 : 0, v = pageView(p); e[k] ||= await embed(doc, hp[k]); placeTurned(p, e[k], hp[k], v);
        if (over.value === 'under') { const all = p.node.Contents().asArray().slice(), top = all.pop(); p.node.set(N('Contents'), doc.context.obj([top, ...all])); } }
      return [await pdfResult(doc, baseName(f.name) + '-letterhead.pdf')]; } });
}
// Places an embedded page over the whole of a page that may itself be turned.
function placeTurned(p, e, src, v) { const s = pageView(src), z = Math.min(v.vw / s.vw, v.vh / s.vh), q = viewToPdf(p, (v.vw - s.vw * z) / 2, (v.vh - s.vh * z) / 2 + s.vh * z); p.drawPage(e, { x: q.x, y: q.y, width: s.w * z, height: s.h * z, rotate: degrees(v.R - s.R) }); }

// A copy of an ID or another private paper, with what it is for written across it and baked into the picture.
export function idCopy(root) {
  let what, when, look;
  fileTool(root, { pictures: true, action: 'Make the copy', pickLabel: 'Select a photo or PDF', options() { what = text('e.g. Rental application, 12 Pine Road', ''); what.need = 'Say what this copy is for.'; when = check('Add today\'s date', true); look = select([['light', 'Light'], ['mid', 'Medium'], ['dark', 'Strong']], 'mid'); return el('div', {}, grid(field('This copy is for', what, 'For example: Rental application to Sam Lee'), field('Lettering', look)), when.node, say('If the copy is ever passed on, anyone can see what it was made for. The words are part of the picture and cannot be peeled off like a normal watermark.')); },
    async run([f], prog) { const w = what.value.trim(); if (!w) throw new UserError('Type what this copy is for.'); const d = new Date(), str = `${t('COPY FOR')} ${w.toUpperCase()}${when.input.checked ? ` · ${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : ''} · ${t('NOT VALID FOR ANYTHING ELSE')}`, out = await PDFDocument.create(), al = { light: 0.2, mid: 0.34, dark: 0.55 }[look.value];
      await each(f, prog, async (n) => { const r = await shot(f.pdf, n, { scale: 170 / 72 }), g = r.canvas.getContext('2d'), W = r.canvas.width, H = r.canvas.height, fs = Math.max(15, Math.min(W, H) / 34); g.save(); g.translate(W / 2, H / 2); g.rotate(-0.45); g.font = `700 ${fs}px Inter, Arial, sans-serif`; const tw = g.measureText(str).width + fs * 3, R = Math.hypot(W, H) / 2; let row = 0; for (let y = -R; y < R; y += fs * 4.6, row++) for (let x = -R - (row % 2) * tw / 2; x < R; x += tw) { g.lineWidth = fs / 7; g.strokeStyle = `rgba(255,255,255,${al * 0.9})`; g.strokeText(str, x, y); g.fillStyle = `rgba(200,20,30,${al})`; g.fillText(str, x, y); } g.restore(); await addPicture(out, r.canvas, r.vw, r.vh, 0.85); });
      return { results: [await pdfResult(out, baseName(f.name) + '-copy.pdf')], note: `“${str}”` }; } });
}
export const _test = { fmtSize, pages };
