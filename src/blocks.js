// Reads a PDF page the way a person does: lines, paragraphs, headings, lists, tables, columns and pictures.
// Word, Excel, EPUB, Markdown, listening and bookmarks are all built on this.
import { drawn, pdfjs, renderPage, canvasBlob, ocrWorker } from './core.js';

// How much of a page is covered with anything at all, leaving out its outer edge.
export const inkOf = (c) => { const { width: w, height: h } = c, d = c.getContext('2d').getImageData(0, 0, w, h).data, x0 = Math.round(w * 0.04), y0 = Math.round(h * 0.04), g = []; for (let y = y0; y < h - y0; y++) for (let x = x0; x < w - x0; x++) { const i = (y * w + x) * 4; g.push(d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11); } const s = [...g].sort((a, b) => a - b), paper = s[s.length >> 1]; return g.filter((v) => Math.abs(v - paper) > 45).length / g.length; };
export const mult = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];

// Photographs as JPEG; drawings, logos and pictures with see-through parts as PNG. The canvas is emptied afterwards, which gives its memory back at once.
export async function pictureBlob(c) { const d = c.getContext('2d').getImageData(0, 0, Math.min(200, c.width), Math.min(200, c.height)).data, seen = new Set(); let clear = false; for (let i = 0; i < d.length; i += 16) { if (d[i + 3] < 250) clear = true; seen.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]); } const b = await canvasBlob(c, clear || seen.size < 300 ? 'image/png' : 'image/jpeg', 0.9); c.width = c.height = 0; return b; }
// The pictures on a page with where they sit, as canvases.
export async function picturesOn(pdf, n, { min = 24 } = {}) {
  const { OPS } = await pdfjs(), page = await pdf.getPage(n); await drawn(page); const vp = page.getViewport({ scale: 1 }), { fnArray: fn, argsArray: ar } = await page.getOperatorList(), out = []; let m = vp.transform.slice(); const st = [];
  const get = (id) => new Promise((ok) => { const store = String(id).startsWith('g_') ? page.commonObjs : page.objs; const to = setTimeout(() => ok(null), 4000); try { store.get(id, (v) => { clearTimeout(to); ok(v); }); } catch { clearTimeout(to); ok(null); } });
  for (let i = 0; i < fn.length; i++) {
    if (fn[i] === OPS.save) st.push(m); else if (fn[i] === OPS.restore) m = st.pop() || m; else if (fn[i] === OPS.transform) m = mult(m, ar[i]);
    else if (fn[i] === OPS.paintFormXObjectBegin) { st.push(m); if (ar[i][0]) m = mult(m, ar[i][0]); } else if (fn[i] === OPS.paintFormXObjectEnd) m = st.pop() || m;
    else if (fn[i] === OPS.paintImageXObject || fn[i] === OPS.paintInlineImageXObject) {
      const im = fn[i] === OPS.paintInlineImageXObject ? ar[i][0] : await get(ar[i][0]); if (!im || im.width < min || im.height < min) continue; const c = toCanvas(im); if (!c) continue;
      const xs = [m[4], m[4] + m[0], m[4] + m[2], m[4] + m[0] + m[2]], ys = [m[5], m[5] + m[1], m[5] + m[3], m[5] + m[1] + m[3]], x = Math.min(...xs), y = Math.min(...ys); out.push({ canvas: c, x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y, id: String(ar[i][0]?.width ? 'inline' + i : ar[i][0]) });
    }
  }
  page.cleanup(); return out;
}
function toCanvas(im) {
  const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); if (im.bitmap) { g.drawImage(im.bitmap, 0, 0); return c; } if (!im.data) return null;
  const o = g.createImageData(im.width, im.height), d = im.data, w = im.width, h = im.height;
  if (im.kind === 1 || d.length <= Math.ceil(w / 8) * h) { const row = (w + 7) >> 3; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = (d[y * row + (x >> 3)] >> (7 - (x & 7))) & 1 ? 255 : 0, k = (y * w + x) * 4; o.data[k] = o.data[k + 1] = o.data[k + 2] = v; o.data[k + 3] = 255; } } else if (d.length === w * h * 3) for (let k = 0, j = 0; k < d.length; k += 3, j += 4) { o.data[j] = d[k]; o.data[j + 1] = d[k + 1]; o.data[j + 2] = d[k + 2]; o.data[j + 3] = 255; } else o.data.set(d.subarray(0, o.data.length));
  g.putImageData(o, 0, 0); return c;
}

// Pieces of text with place, size and style. Words that touch are joined into one piece; a wide gap starts a new one.
async function piecesOn(pdf, n, reader) {
  const page = await pdf.getPage(n), vp = page.getViewport({ scale: 1 }), content = await page.getTextContent(); let raw = [];
  if (content.items.some((i) => i.str?.trim())) {
    await page.getOperatorList(); const fonts = {};
    const font = (id) => fonts[id] ||= (() => { let name = ''; try { const f = page.commonObjs.get(id); name = (f.name || '') + (f.bold ? ' bold' : '') + (f.italic ? ' italic' : ''); } catch { /* not loaded */ } const fam = content.styles[id]?.fontFamily || ''; return { b: /bold|black|heavy|semibold|demi/i.test(name), i: /ital|obliq/i.test(name), mono: /cour|mono|consol/i.test(name) || fam === 'monospace', serif: /times|serif|roman|georgia|garamond|cambria|minion|book/i.test(name.replace(/sans.?serif/i, '')) || fam === 'serif' }; })();
    for (const it of content.items) { if (!it.str) continue; const m = mult(vp.transform, it.transform), size = Math.hypot(m[2], m[3]); if (!size || Math.abs(m[1]) > Math.abs(m[0]) * 0.2 || m[0] < 0) continue; raw.push({ str: it.str, x: m[4], y: m[5], w: it.width, size, ...font(it.fontName) }); }
  } else if (reader) {
    const look = await renderPage(pdf, n, { width: 240 }), blank = inkOf(look.canvas) < 0.0012; look.canvas.width = 0; if (blank) return { segs: [], W: vp.width, H: vp.height, read: false }; // an empty page needs no text recognition
    const r = await renderPage(pdf, n, { scale: 300 / 72, maxPixels: 9e6 }), { data } = await (await reader()).recognize(await canvasBlob(r.canvas, 'image/png'), {}, { blocks: true }); r.canvas.width = 0;
    for (const b of data.blocks || []) for (const p of b.paragraphs || []) for (const l of p.lines || []) { const h = (l.bbox.y1 - l.bbox.y0) / r.scale, size = Math.max(6, Math.round(Math.min(h * 0.82, 40))); for (const w of l.words || []) if (w.text.trim() && w.confidence > 30) raw.push({ str: w.text, x: w.bbox.x0 / r.scale, y: (l.baseline?.y1 ? Math.min(l.bbox.y1, l.baseline.y0) : l.bbox.y1) / r.scale, w: (w.bbox.x1 - w.bbox.x0) / r.scale, size, read: true }); }
  }
  // Bold drawn as the same word twice is kept once.
  raw = raw.filter((a, i) => !(a.str.trim() && raw.slice(Math.max(0, i - 6), i).some((b) => b.str === a.str && Math.abs(a.x - b.x) < 1 && Math.abs(a.y - b.y) < 1)));
  const lines = []; for (const p of raw.filter((r) => r.str.trim())) { const l = lines.findLast((q) => Math.abs(q.y - p.y) < Math.min(q.size, p.size) * 0.42); if (l) { l.list.push(p); l.size = Math.max(l.size, p.size); } else lines.push({ y: p.y, size: p.size, list: [p] }); }
  const out = []; for (const l of lines) { l.list.sort((a, b) => a.x - b.x); let cur = null; for (const p of l.list) { const gap = cur ? p.x - cur.x2 : 0, wide = Math.max(9, p.size * (p.read ? 1.7 : 1.05)); const run = { text: p.str, b: !!p.b, i: !!p.i, mono: !!p.mono, serif: !!p.serif, size: p.size };
      if (cur && gap < wide && gap > -p.size * 2) { const last = cur.runs[cur.runs.length - 1]; if ((gap > p.size * 0.14 || p.read) && !/\s$/.test(last.text) && !/^\s/.test(run.text)) last.text += ' '; if (last.b === run.b && last.i === run.i && Math.abs(last.size - run.size) < 0.6) last.text += run.text; else cur.runs.push(run); cur.x2 = Math.max(cur.x2, p.x + p.w); cur.size = Math.max(cur.size, p.size); } else { cur = { x: p.x, x2: p.x + p.w, y: l.y, size: p.size, runs: [run] }; out.push(cur); } } }
  for (const s of out) { const by = {}; for (const r of s.runs) by[r.size] = (by[r.size] || 0) + r.text.trim().length; s.size = +Object.entries(by).sort((a, b) => b[1] - a[1])[0][0]; } // the size most of its letters have
  for (const s of out) s.text = s.runs.map((r) => r.text).join('').replace(/\s+/g, ' ').trim();
  return { segs: out.filter((s) => s.text), W: vp.width, H: vp.height, read: raw.some((r) => r.read) };
}
const MARK = /^([•◦▪●‣⁃·○■□➢✓–-]|\d{1,3}[.)]|[a-zA-Z][.)]|[ivx]{1,5}[.)])$/;
const rowsOf = (segs) => { const rows = []; for (const s of [...segs].sort((a, b) => a.y - b.y || a.x - b.x)) { const r = rows[rows.length - 1]; if (r && Math.abs(r.y - s.y) < Math.min(r.size, s.size) * 0.5) { r.cells.push(s); r.size = Math.max(r.size, s.size); } else rows.push({ y: s.y, size: s.size, cells: [s] }); } rows.forEach((r) => { r.cells.sort((a, b) => a.x - b.x); const [m, c] = r.cells; // a bullet or number standing apart from its words belongs to them
    if (r.cells.length === 2 && MARK.test(m.text) && c.x - m.x2 < 40) { r.cells = [{ ...c, x: m.x, text: m.text + ' ' + c.text, runs: [{ ...c.runs[0], text: m.text + ' ' + c.runs[0].text.trimStart() }, ...c.runs.slice(1)] }]; r.size = c.size; } }); return rows; };

// Two or three columns of text side by side: the page is cut at the empty strip between them, so each column is read to its end.
function columns(segs, W) {
  if (segs.length < 12) return [segs]; const x0 = Math.min(...segs.map((s) => s.x)), x1 = Math.max(...segs.map((s) => s.x2)), full = x1 - x0; let best = null;
  for (let g = x0 + full * 0.28; g < x0 + full * 0.72; g += 3) { const cross = segs.filter((s) => s.x < g - 3 && s.x2 > g + 3), ys = cross.map((s) => s.y).sort((a, b) => a - b), top = -1e9, end = 1e9, cuts = [top, ...ys, end];
    for (let i = 1; i < cuts.length; i++) { const a = cuts[i - 1] + 2, b = cuts[i] - 2, In = segs.filter((s) => s.y > a && s.y < b), L = In.filter((s) => s.x2 <= g + 3), R = In.filter((s) => s.x >= g - 3); if (L.length < 6 || R.length < 6 || L.length + R.length < In.length) continue; const wl = (q) => q.reduce((t, s) => t + (s.x2 - s.x), 0) / q.length, span = (q) => Math.max(...q.map((s) => s.x2)) - Math.min(...q.map((s) => s.x)); const wL = wl(L) / span(L), wR = wl(R) / span(R), chars = [...L, ...R].reduce((t, s) => t + s.text.length, 0) / In.length; if (wL < 0.62 || wR < 0.55 || chars < 24) continue; const score = L.length + R.length; if (!best || score > best.score) best = { score, a, b, L, R }; } }
  if (!best) return [segs]; const up = segs.filter((s) => s.y <= best.a), down = segs.filter((s) => s.y >= best.b); return [...(up.length ? columns(up, W) : []), ...columns(best.L, W), ...columns(best.R, W), ...(down.length ? columns(down, W) : [])];
}

// Rows whose pieces line up under each other are a table.
function tables(rows) {
  const out = []; let i = 0;
  while (i < rows.length) {
    let j = i; while (j < rows.length && (rows[j].cells.length > 1 || (j > i && j + 1 < rows.length && rows[j + 1].cells.length > 1 && rows[j + 1].y - rows[j - 1].y < rows[j].size * 4.2 && rows[j].cells[0].x > Math.min(...rows.slice(i, j).map((r) => r.cells[0].x)) - 2 && rows[j].cells[0].x2 - rows[j].cells[0].x < 240)) && (j === i || rows[j].y - rows[j - 1].y < Math.max(34, rows[j].size * 3.6))) j++;
    const part = rows.slice(i, j), multi = part.filter((r) => r.cells.length > 1);
    if (multi.length >= 2) { const cols = grid(part); const t = cols.length > 1 && { type: 'table', y: part[0].y, cols, rows: fill(part, cols) }; if (t && t.rows.filter((r) => r.filter((c) => c).length > 1).length >= 2) { out.push(t); i = j; continue; } }
    out.push({ type: 'line', row: rows[i] }); i++;
  }
  return out;
}
function grid(rows) { // the spans that pieces cover, merged where they overlap
  const c = []; const all = rows.flatMap((r) => (r.cells.length > 1 ? r.cells : [])).sort((a, b) => (a.x2 - a.x) - (b.x2 - b.x));
  for (const s of all) { const hit = c.filter((k) => Math.min(k.x2, s.x2) - Math.max(k.x, s.x) > Math.min(2, (s.x2 - s.x) * 0.3)); if (!hit.length) c.push({ x: s.x, x2: s.x2 }); else if (hit.length === 1) { hit[0].x = Math.min(hit[0].x, s.x); hit[0].x2 = Math.max(hit[0].x2, s.x2); } } return c.sort((a, b) => a.x - b.x);
}
function fill(rows, cols) {
  const out = []; let prev = null;
  for (const r of rows) { const line = cols.map(() => null); for (const s of r.cells) { let k = 0, best = -1e9; cols.forEach((c, i) => { const o = Math.min(c.x2, s.x2) - Math.max(c.x, s.x); if (o > best) { best = o; k = i; } }); line[k] = line[k] ? { ...line[k], text: line[k].text + ' ' + s.text, runs: [...line[k].runs, { ...s.runs[0], text: ' ' + s.runs[0].text }, ...s.runs.slice(1)] } : { text: s.text, runs: s.runs, x: s.x, x2: s.x2 }; }
    const wrap = prev && r.cells.length === 1 && !line[0] && r.y - prev.y < r.size * 1.5; // a cell that runs on to a second line
    if (wrap) { const k = line.findIndex((c) => c), p = out[out.length - 1]; p[k] = p[k] ? { ...p[k], text: p[k].text + ' ' + line[k].text, runs: [...p[k].runs, { ...line[k].runs[0], text: ' ' + line[k].runs[0].text }, ...line[k].runs.slice(1)] } : line[k]; } else out.push(line); prev = r; }
  return out;
}

const BULLET = /^([•◦▪●‣⁃·○■□➢✓–-])\s+(?=\S)/, NUMBER = /^((?:\d{1,3}|[a-zA-Z]|[ivxIVX]{1,5})[.)])\s+(?=\S)/;
function paragraphs(items, body, W) {
  const out = [], lines = items.filter((i) => i.type === 'line').flatMap((i) => i.row.cells), left = Math.min(...lines.map((l) => l.x), W), right = Math.max(...lines.map((l) => l.x2), 0); let cur = null, last = null;
  for (const it of items) {
    if (it.type !== 'line') { out.push(it); cur = null; continue; }
    const cells = it.row.cells, s = cells.length > 1 ? { ...cells[0], x2: cells[cells.length - 1].x2, text: cells.map((c) => c.text).join('   '), runs: cells.flatMap((c, i) => (i ? [{ ...c.runs[0], text: '\t' + c.runs[0].text }, ...c.runs.slice(1)] : c.runs)) } : cells[0];
    const bul = BULLET.exec(s.text), no = NUMBER.exec(s.text), gap = last ? s.y - last.y : 0, bold = s.runs.every((r) => r.b), prevBold = cur?.runs.every((r) => r.b), wide = last && last.x2 > right - Math.max(60, (right - left) * 0.18);
    const mid = Math.abs((s.x + s.x2) / 2 - (left + right) / 2) < 7 && s.x > left + 22, joins = cur && !bul && !no && cells.length === 1 && last && !last.tabs && gap > 0 && gap < s.size * 1.72 && Math.abs(s.size - last.size) < s.size * 0.12 && bold === prevBold && (cur.align === 'center' ? mid : wide && Math.abs(s.x - last.x) < 40 && s.x <= (cur.type === 'li' ? cur.textX + 16 : cur.x + 28));
    if (joins) { const tail = cur.runs[cur.runs.length - 1], head = s.runs[0]; if (/[a-zà-ÿ]-$/.test(tail.text.trimEnd()) && /^[a-zà-ÿ]/.test(head.text.trimStart())) tail.text = tail.text.trimEnd().slice(0, -1); else if (!/\s$/.test(tail.text)) tail.text += ' '; if (tail.b === head.b && tail.i === head.i && Math.abs(tail.size - head.size) < 0.6) { tail.text += head.text.trimStart(); cur.runs.push(...s.runs.slice(1).map((r) => ({ ...r }))); } else cur.runs.push(...s.runs.map((r) => ({ ...r }))); cur.lines++; cur.x = Math.min(cur.x, s.x); } else {
      cur = { type: 'p', y: s.y, x: s.x, size: s.size, runs: s.runs.map((r) => ({ ...r })), lines: 1, gap: last ? gap : 0, align: mid ? 'center' : s.x > left + (right - left) * 0.5 && s.x2 > right - 4 ? 'right' : 'left', bold };
      if (bul || no) { cur.type = 'li'; cur.ordered = !bul; cur.mark = (bul || no)[1]; let cut = (bul || no)[0].length; while (cut > 0 && cur.runs.length) { const r = cur.runs[0]; if (r.text.length <= cut) { cut -= r.text.length; cur.runs.shift(); } else { r.text = r.text.slice(cut); cut = 0; } } if (!cur.runs.length) cur.runs = [{ ...s.runs[0], text: '' }]; cur.runs[0].text = cur.runs[0].text.trimStart(); cur.level = s.x > left + 40 ? 1 : 0; cur.textX = s.x + s.size * 2.2; } out.push(cur); }
    last = { ...s, tabs: cells.length > 1 };
  }
  for (const p of out) { if (p.type !== 'p' && p.type !== 'li') continue; p.text = p.runs.map((r) => r.text).join('').replace(/[ \u00a0]+/g, ' ').trim(); const k = p.size / body; if (p.lines <= 2 && p.text.length < 120 && /[\p{L}\d]/u.test(p.text) && (k >= 1.18 || (p.bold && p.text.length < 80 && !/[.,;:]$/.test(p.text) && p.gap > p.size * 1.6 && p.type === 'p'))) p.head = k >= 1.55 ? 1 : k >= 1.18 ? 2 : 3; if (p.type === 'li' && p.head) { p.type = 'p'; if (p.mark) { p.runs.unshift({ ...p.runs[0], text: p.mark + ' ' }); p.text = p.mark + ' ' + p.text; } } }
  return out.filter((p) => p.type !== 'p' || p.text);
}

// The whole document. `reader` gives a text recognition worker for scanned pages, or is left out to skip them.
export async function readDoc(f, prog = () => {}, { reader = null, pictures = true } = {}) {
  const raw = [], tally = new Map(); let scanned = 0;
  for (let n = 1; n <= f.pages; n++) { prog((n - 1) / f.pages * 0.9, n, f.pages); const p = await piecesOn(f.pdf, n, reader); if (p.read) scanned++; p.pics = pictures && !p.read ? await picturesOn(f.pdf, n).catch(() => []) : []; for (const im of p.pics) { im.blob = im.w >= 12 && im.h >= 12 && im.w * im.h <= p.W * p.H * 0.92 ? await pictureBlob(im.canvas) : null; im.canvas.width = 0; delete im.canvas; } p.pics = p.pics.filter((im) => im.blob); raw.push(p); for (const s of p.segs) { const k = Math.round(s.size * 2) / 2; tally.set(k, (tally.get(k) || 0) + s.text.length); } }
  const body = [...tally].sort((a, b) => b[1] - a[1])[0]?.[0] || 11;
  const pages = raw.map((p) => { const blocks = columns(p.segs, p.W).flatMap((part) => paragraphs(tables(rowsOf(part)), body, p.W)); for (const im of p.pics) { const at = blocks.findIndex((b) => b.y > im.y + im.h * 0.5); blocks.splice(at < 0 ? blocks.length : at, 0, { type: 'img', ...im }); } return { W: p.W, H: p.H, blocks, segs: p.segs, read: p.read }; });
  // Lines that repeat at the top or bottom of most pages are headers and footers.
  if (pages.length > 2) { const count = {}; const key = (b) => b.text.replace(/\d+/g, '#').trim(); pages.forEach((p) => p.blocks.forEach((b) => { if (b.text && (b.y < p.H * 0.09 || b.y > p.H * 0.92)) count[key(b)] = (count[key(b)] || 0) + 1; })); pages.forEach((p) => p.blocks.forEach((b) => { if (b.text && (b.y < p.H * 0.09 || b.y > p.H * 0.92) && count[key(b)] >= Math.max(3, pages.length * 0.5)) b.edge = true; })); }
  return { pages, body, scanned };
}
export async function headings(f) { const d = await readDoc(f, undefined, { pictures: false }), out = []; d.pages.forEach((p, i) => p.blocks.forEach((b) => { if (b.head && !b.edge) out.push({ page: i + 1, title: b.text, head: b.head }); })); const lv = [...new Set(out.map((h) => h.head))].sort(); return out.slice(0, 400).map((h) => ({ ...h, level: lv.indexOf(h.head) })); }
// One text reader for a whole job, started only if a scanned page turns up.
export function lazyReader(lang) { let w = null; const get = () => (w ||= ocrWorker(lang)); get.end = async () => { if (w) await (await w).terminate(); }; return get; }
