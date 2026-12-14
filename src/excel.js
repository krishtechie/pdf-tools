// Excel (.xlsx) to PDF, on the device. Each sheet is rebuilt as a table the way Excel would print it (fonts, fills, borders,
// merged cells, number and date formats, column widths, pictures), laid out by the browser, then copied to PDF pages as real text.
import { UserError, el, dropzone, loadScript, vendorUrl, progressView, resultsView, toast } from './core.js';
import { stage, layoutToPdf } from './word.js';

export const SHEET_FILE = /\.(xlsx|xlsm|xls|xlsb|ods|csv)$/i;
export const isXlsx = (file) => SHEET_FILE.test(file.name || '') || /spreadsheetml\.sheet|ms-excel|opendocument\.spreadsheet/.test(file.type || '');
// Older and other spreadsheet kinds (.xls, .xlsb, .ods, .csv, and web tables saved with an .xls name, as many banks export them) are first
// rewritten as .xlsx on the device. Values, number formats, merged cells and column widths come across; fonts and colours do not, so light grid lines are added.
async function modernise(bytes, name) {
  // A file that is neither a known spreadsheet container nor readable text (a picture or other binary with the wrong name) is refused, not printed as gibberish.
  const u = new Uint8Array(bytes.slice(0, 4096)); const zip = u[0] === 0x50 && u[1] === 0x4b, ole = u[0] === 0xd0 && u[1] === 0xcf && u[2] === 0x11 && u[3] === 0xe0; const utf16 = (u[0] === 0xff && u[1] === 0xfe) || (u[0] === 0xfe && u[1] === 0xff);
  if (!zip && !ole && !utf16 && u.some((b) => b === 0)) throw new Error('not a spreadsheet');
  await loadScript(vendorUrl('sheetjs.min.js')); const X = window.XLSX;
  const wb = X.read(bytes, { type: 'array', cellNF: true, cellStyles: true, raw: !zip && !ole }); // text files (.csv, web tables) are shown exactly as written, not reinterpreted as dates or numbers if (!wb.SheetNames.length) throw new Error('empty');
  for (const n of wb.SheetNames) { const sh = wb.Sheets[n]; if (!sh['!ref'] || sh['!cols']) continue; const rg = X.utils.decode_range(sh['!ref']); const cols = [];
    for (let c = rg.s.c; c <= Math.min(rg.e.c, rg.s.c + 200); c++) { let w = 6; for (let r = rg.s.r; r <= Math.min(rg.e.r, rg.s.r + 400); r++) { const cell = sh[X.utils.encode_cell({ r, c })]; if (cell && cell.v != null) w = Math.max(w, Math.min(48, String(cell.w ?? cell.v).length + 2)); } cols[c] = { wch: w }; } sh['!cols'] = cols; }
  let looks = null; if (ole) { try { const stream = X.CFB.find(X.CFB.read(new Uint8Array(bytes), { type: 'array' }), 'Workbook') || X.CFB.find(X.CFB.read(new Uint8Array(bytes), { type: 'array' }), 'Book'); if (stream && stream.content) looks = xlsLooks(stream.content instanceof Uint8Array ? stream.content : new Uint8Array(stream.content)); } catch { looks = null; } }
  return { bytes: X.write(wb, { type: 'array', bookType: 'xlsx' }), looks };
}

// The look of an older .xls file: fonts, colours, fills, borders, alignment and row heights. The library used for reading old files
// does not report these, so they are read here straight from the file's own records (the BIFF8 layout Excel 97 to 2003 wrote).
function xlsLooks(u) {
  const dv = new DataView(u.buffer, u.byteOffset, u.byteLength); const fonts = [], xfs = [], sheets = []; let palette = INDEXED.slice(), depth = 0, sheet = null, first = true, pos = 0; const art = []; let last = 0; // drawing records: the workbook's picture store, then each sheet's placements
  const colourOf = (i) => (i >= 8 && i < 64 ? palette[i] : i < 8 ? INDEXED[i] : '');
  const LINES = ['', 'thin', 'medium', 'dashed', 'dotted', 'thick', 'double', 'hair', 'mediumDashed', 'dashDot', 'mediumDashDot', 'dashDotDot', 'mediumDashDotDot', 'slantDashDot'];
  while (pos + 4 <= u.length) {
    const id = dv.getUint16(pos, true), len = dv.getUint16(pos + 2, true), at = pos + 4; pos = at + len; if (pos > u.length) break;
    // Pictures: the store (0x00EB) and each sheet's placements (0x00EC) can run on into "continue" records (0x003C).
    if (id === 0x00eb || id === 0x00ec || (id === 0x003c && last)) { if (id !== 0x003c) last = id; const to = last === 0x00eb ? art : sheet && (sheet.art = sheet.art || []); if (to) to.push(u.subarray(at, at + len)); continue; } if (id !== 0x005d && id !== 0x01b6) last = 0;
    if (id === 0x0809) { depth++; if (depth === 1) { if (first) first = false; else { const kind = dv.getUint16(at + 2, true); sheet = kind === 0x0010 ? { cells: new Map(), rows: new Map() } : null; if (sheet) sheets.push(sheet); } } continue; }
    if (id === 0x000a) { depth--; if (depth === 0) sheet = null; continue; }
    if (id === 0x002f) return null; // protected with a password: the records cannot be read
    if (!sheets.length && !sheet) { // workbook-wide records come first
      if (id === 0x0031 && len >= 16) { const flags = dv.getUint16(at + 2, true), n = u[at + 14], wide = u[at + 15] & 1; let name = ''; for (let i = 0; i < n; i++) name += String.fromCharCode(wide ? dv.getUint16(at + 16 + i * 2, true) : u[at + 16 + i]);
        if (fonts.length === 4) fonts.push(null); /* position 4 is never used */ fonts.push({ name, size: dv.getUint16(at, true) / 20, bold: dv.getUint16(at + 6, true) >= 600, italic: !!(flags & 2), strike: !!(flags & 8), underline: u[at + 10] !== 0, colour: dv.getUint16(at + 4, true) }); }
      else if (id === 0x00e0 && len >= 20) { const al = u[at + 6], b1 = dv.getUint32(at + 10, true), b2 = dv.getUint32(at + 14, true), fc = dv.getUint16(at + 18, true);
        xfs.push({ font: dv.getUint16(at, true), h: al & 7, wrap: !!(al & 8), v: (al >> 4) & 7, indent: u[at + 8] & 15, line: { left: b1 & 15, right: (b1 >> 4) & 15, top: (b1 >> 8) & 15, bottom: (b1 >> 12) & 15 }, ink: { left: (b1 >> 16) & 127, right: (b1 >> 23) & 127, top: b2 & 127, bottom: (b2 >> 7) & 127 }, pattern: (b2 >>> 26) & 63, fore: fc & 127, back: (fc >> 7) & 127 }); }
      else if (id === 0x0092 && len >= 2) { const n = dv.getUint16(at, true); for (let i = 0; i < n && at + 2 + i * 4 + 3 <= pos; i++) palette[8 + i] = [0, 1, 2].map((k) => u[at + 2 + i * 4 + k].toString(16).padStart(2, '0')).join('').toUpperCase(); }
      continue;
    }
    if (!sheet || depth !== 1) continue;
    if ([0x0201, 0x0203, 0x0204, 0x0205, 0x0006, 0x027e, 0x00fd].includes(id) && len >= 6) sheet.cells.set(dv.getUint16(at, true) + ':' + dv.getUint16(at + 2, true), dv.getUint16(at + 4, true));
    else if (id === 0x00bd && len >= 6) { const r = dv.getUint16(at, true), c0 = dv.getUint16(at + 2, true); for (let i = 0, p = at + 4; p + 6 <= at + len - 2; i++, p += 6) sheet.cells.set(r + ':' + (c0 + i), dv.getUint16(p, true)); }
    else if (id === 0x00be && len >= 6) { const r = dv.getUint16(at, true), c0 = dv.getUint16(at + 2, true); for (let i = 0, p = at + 4; p + 2 <= at + len - 2; i++, p += 2) sheet.cells.set(r + ':' + (c0 + i), dv.getUint16(p, true)); }
    else if (id === 0x0208 && len >= 16) { const h = dv.getUint16(at + 6, true), flags = dv.getUint16(at + 12, true); if (!(h & 0x8000) && (flags & 0x40)) sheet.rows.set(dv.getUint16(at, true), (h & 0x7fff) / 20); }
  }
  if (!xfs.length || !fonts.length) return null;
  // Pictures are kept in "Office drawing" containers: a header of 8 bytes (kind and length), then either more containers or data.
  const join = (parts) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out; };
  const walk = (b, from, to, fn) => { const d = new DataView(b.buffer, b.byteOffset, b.byteLength); for (let p = from; p + 8 <= to;) { const ver = d.getUint16(p, true), type = d.getUint16(p + 2, true), n = d.getUint32(p + 4, true), body = p + 8, end = Math.min(to, body + n); if ((ver & 15) === 15) { fn(type, ver >> 4, body, end, true); walk(b, body, end, fn); } else fn(type, ver >> 4, body, end, false); p = body + n; } };
  const pictures = []; try { if (art.length) { const b = join(art); walk(b, 0, b.length, (type, inst, body, end, box) => { if (type !== 0xf007 || box) return; const d = new DataView(b.buffer, b.byteOffset, b.byteLength); let p = body + 36 + b[body + 33]; // a store entry: 36 bytes of description, an optional name, then the picture itself
        if (p + 8 > end) { pictures.push(null); return; } const kind = d.getUint16(p + 2, true), ins = d.getUint16(p, true) >> 4; p += 8; const two = [0x46b, 0x6e3, 0x6e1, 0x7a9].includes(ins); p += 16 + (two ? 16 : 0) + 1;
        pictures.push(kind === 0xf01e ? { extension: 'png', data: b.slice(p, end) } : kind === 0xf01d || kind === 0xf02a ? { extension: 'jpeg', data: b.slice(p, end) } : null); }); } } catch { pictures.length = 0; }
  for (const sh of sheets) { sh.pictures = []; if (!sh.art || !pictures.length) continue; try { const b = join(sh.art), d = new DataView(b.buffer, b.byteOffset, b.byteLength); let cur = null;
      walk(b, 0, b.length, (type, inst, body, end, box) => { if (type === 0xf004 && box) { cur = {}; sh.pictures.push(cur); return; } if (!cur) return;
        if (type === 0xf00b) { for (let i = 0; i < inst && body + i * 6 + 6 <= end; i++) { const pid = d.getUint16(body + i * 6, true) & 0x3fff; if (pid === 0x0104) cur.pic = pictures[d.getUint32(body + i * 6 + 2, true) - 1]; } }
        else if (type === 0xf010 && end - body >= 18) cur.at = { c1: d.getUint16(body + 2, true), r1: d.getUint16(body + 6, true), c2: d.getUint16(body + 10, true), dx2: d.getUint16(body + 12, true), r2: d.getUint16(body + 14, true), dy2: d.getUint16(body + 16, true) }; });
      sh.pictures = sh.pictures.filter((x) => x.pic && x.at); } catch { sh.pictures = []; } }
  const H = ['', 'left', 'center', 'right', 'fill', 'justify', 'centerContinuous', 'distributed'], V = ['top', 'middle', 'bottom', 'justify', 'distributed'];
  const style = (ix) => { const x = xfs[ix]; if (!x) return null; const f = fonts[x.font] || fonts[0]; const out = { alignment: { horizontal: H[x.h] || undefined, vertical: V[x.v] || 'bottom', wrapText: x.wrap, indent: x.indent || undefined } };
    if (f) { const ink = f.colour === 0x7fff ? '' : colourOf(f.colour); out.font = { name: f.name, size: f.size, bold: f.bold, italic: f.italic, strike: f.strike, underline: f.underline, color: ink ? { argb: 'FF' + ink } : undefined }; }
    if (x.pattern === 1) { const bg = colourOf(x.fore); if (bg) out.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF' + bg } }; }
    const border = {}; for (const side of ['left', 'right', 'top', 'bottom']) if (x.line[side]) border[side] = { style: LINES[x.line[side]] || 'thin', color: { argb: 'FF' + (colourOf(x.ink[side]) || '000000') } }; if (Object.keys(border).length) out.border = border;
    return out; };
  return { sheets, style };
}
const MAX_ROWS = 5000, MAX_COLS = 120; // beyond this a PDF stops being useful, and a phone runs out of memory

// Colours. Excel stores some as a position in the workbook theme plus a tint, and some as a position in an old fixed palette.
const THEME = ['FFFFFF', '000000', 'E7E6E6', '44546A', '4472C4', 'ED7D31', 'A5A5A5', 'FFC000', '5B9BD5', '70AD47'];
const INDEXED = ['000000', 'FFFFFF', 'FF0000', '00FF00', '0000FF', 'FFFF00', 'FF00FF', '00FFFF', '000000', 'FFFFFF', 'FF0000', '00FF00', '0000FF', 'FFFF00', 'FF00FF', '00FFFF', '800000', '008000', '000080', '808000', '800080', '008080', 'C0C0C0', '808080',
  '9999FF', '993366', 'FFFFCC', 'CCFFFF', '660066', 'FF8080', '0066CC', 'CCCCFF', '000080', 'FF00FF', 'FFFF00', '00FFFF', '800080', '800000', '008080', '0000FF', '00CCFF', 'CCFFFF', 'CCFFCC', 'FFFF99', '99CCFF', 'FF99CC', 'CC99FF', 'FFCC99',
  '3366FF', '33CCCC', '99CC00', 'FFCC00', 'FF9900', 'FF6600', '666699', '969696', '003366', '339966', '003300', '333300', '993300', '993366', '333399', '333333'];
function colour(c) {
  if (!c) return '';
  let hex = '';
  if (c.argb) hex = c.argb.length === 8 ? c.argb.slice(2) : c.argb;
  else if (c.theme != null) hex = THEME[c.theme] || '';
  else if (c.indexed != null) hex = INDEXED[c.indexed] || '';
  if (!/^[0-9a-f]{6}$/i.test(hex)) return '';
  if (c.tint) { const t = c.tint; hex = [0, 2, 4].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16); return Math.round(t < 0 ? v * (1 + t) : v + (255 - v) * t).toString(16).padStart(2, '0'); }).join(''); }
  return '#' + hex;
}

// Number and date formats, the common ones. Anything unusual falls back to the plain value.
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'], DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const plain = (n) => { if (!Number.isFinite(n)) return String(n); const s = String(Number(n.toPrecision(10))); return /e/.test(s) ? n.toExponential(5).replace(/\.?0+e/, 'E').replace('E+', 'E+') : s; };
const clean = (f) => f.replace(/\[(?!\$)[^\]]*\]/g, '').replace(/\[\$([^\]-]*)[^\]]*\]/g, '$1').replace(/_.?/g, ' ').replace(/\*.?/g, '');
function fmtDate(d, fmt) {
  const f = clean(fmt || '') || 'yyyy-mm-dd'; const pm = /am\/pm|a\/p/i.test(f); const H = d.getUTCHours(), two = (n) => String(n).padStart(2, '0'); let lastWasHour = false;
  return f.replace(/"([^"]*)"|\\(.)|am\/pm|a\/p|y+|m+|d+|h+|s+(\.0+)?/gi, (tok, quoted, esc) => {
    if (quoted != null) return quoted; if (esc != null) return esc; const k = tok.toLowerCase();
    if (k === 'am/pm') return H < 12 ? 'AM' : 'PM'; if (k === 'a/p') return H < 12 ? 'A' : 'P';
    if (k[0] === 'y') return k.length <= 2 ? two(d.getUTCFullYear() % 100) : String(d.getUTCFullYear());
    if (k[0] === 'd') return k.length === 1 ? String(d.getUTCDate()) : k.length === 2 ? two(d.getUTCDate()) : k.length === 3 ? DAYS[d.getUTCDay()].slice(0, 3) : DAYS[d.getUTCDay()];
    if (k[0] === 'h') { lastWasHour = true; const h = pm ? (H % 12 || 12) : H; return k.length === 1 ? String(h) : two(h); }
    if (k[0] === 's') { lastWasHour = false; return k.length === 1 ? String(d.getUTCSeconds()) : two(d.getUTCSeconds()); }
    // "m" is minutes right after hours or right before seconds, otherwise the month
    const at = f.indexOf(tok); const minutes = lastWasHour || /^[^a-z]*s/i.test(f.slice(at + tok.length)); lastWasHour = false;
    if (minutes) return k.length === 1 ? String(d.getUTCMinutes()) : two(d.getUTCMinutes());
    return k.length === 1 ? String(d.getUTCMonth() + 1) : k.length === 2 ? two(d.getUTCMonth() + 1) : k.length === 3 ? MONTHS[d.getUTCMonth()].slice(0, 3) : k.length === 5 ? MONTHS[d.getUTCMonth()][0] : MONTHS[d.getUTCMonth()];
  });
}
export function fmtNumber(v, fmt) {
  if (!fmt || /^general$/i.test(fmt) || fmt === '@') return plain(v);
  const parts = fmt.split(/;(?=(?:[^"]*"[^"]*")*[^"]*$)/); let sec = parts[0], n = v;
  if (v < 0 && parts[1] != null) { sec = parts[1]; n = -v; } else if (v === 0 && parts[2] != null) sec = parts[2];
  sec = clean(sec); if (!/[0#?]/.test(sec.replace(/"[^"]*"/g, ''))) return sec.replace(/"([^"]*)"/g, '$1').replace(/\\(.)/g, '$1').replace(/@/g, plain(v)); // text only, such as "-" for zero
  if (/[0#?]\s*\/\s*[0#?\d]/.test(sec)) return plain(v); // fractions
  const lit = []; const body = sec.replace(/"([^"]*)"|\\(.)/g, (_, q, e) => { lit.push(q != null ? q : e); return '\u0001'; });
  const first = body.search(/[0#?]/), last = Math.max(body.lastIndexOf('0'), body.lastIndexOf('#'), body.lastIndexOf('?')); const core = body.slice(first, last + 1);
  const put = (x) => x.replace(/\u0001/g, () => lit.shift() ?? ''); const pre = body.slice(0, first); let post = body.slice(last + 1);
  if (/%/.test(body)) n *= 100;
  const scale = (post.match(/^,+/) || [''])[0].length; if (scale) { n /= 1000 ** scale; post = post.slice(scale); } // a comma after the last digit place shows thousands
  if (/E[+-]/i.test(body)) { const dec = (core.split('.')[1] || '').replace(/E.*/i, '').replace(/[^0#?]/g, '').length; return put(pre) + n.toExponential(dec).replace('e', 'E').replace(/E([+-])(\d)$/, 'E$10$2') + put(post.replace(/E[+-]?[0#?]*/i, '')); }
  const [ip, dp = ''] = core.split('.'); const dec = dp.replace(/[^0#?]/g, '').length, minDec = (dp.match(/0/g) || []).length; const minInt = (ip.match(/0/g) || []).length;
  let out = Math.abs(n).toFixed(dec); let [a, b = ''] = out.split('.'); while (b.length > minDec && b.endsWith('0')) b = b.slice(0, -1);
  a = a.padStart(minInt, '0'); if (!minInt && a === '0' && b) a = ''; if (/[0#?],[0#?]/.test(ip)) a = a.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const neg = n < 0 && +out !== 0 ? '-' : '';
  return neg + put(pre) + a + (b ? '.' + b : '') + put(post);
}
// A format can ask for a colour, most often red for negative numbers: "#,##0;[Red](#,##0)".
const NAMED = { red: '#ff0000', blue: '#0000ff', green: '#008000', yellow: '#ffff00', magenta: '#ff00ff', cyan: '#00ffff', white: '#ffffff', black: '#000000' };
const fmtColour = (v, fmt) => { if (!fmt) return ''; const parts = fmt.split(/;(?=(?:[^"]*"[^"]*")*[^"]*$)/); const sec = v < 0 && parts[1] != null ? parts[1] : v === 0 && parts[2] != null ? parts[2] : parts[0]; const m = /\[(red|blue|green|yellow|magenta|cyan|white|black)\]/i.exec(sec); return m ? NAMED[m[1].toLowerCase()] : ''; };
const isDateFmt = (f) => !!f && /[ymdhs]/i.test(clean(f).replace(/"[^"]*"/g, '').replace(/\\./g, '')) && !/^general$/i.test(f);

// What a cell shows: an array of { text, font } runs plus what kind of value it is (for the default alignment).
function shown(cell) {
  let v = cell.value; const f = cell.numFmt;
  if (v && typeof v === 'object' && !(v instanceof Date)) {
    if (v.richText) return { kind: 'text', runs: v.richText.map((r) => ({ text: String(r.text ?? ''), font: r.font })) };
    if (v.formula != null || v.sharedFormula != null) v = v.result;
    else if (v.hyperlink != null) v = v.text && typeof v.text === 'object' && v.text.richText ? v.text.richText.map((r) => r.text).join('') : v.text;
    else if (v.error) return { kind: 'error', runs: [{ text: String(v.error) }] };
    if (v && typeof v === 'object' && !(v instanceof Date)) { if (v.error) return { kind: 'error', runs: [{ text: String(v.error) }] }; v = v.richText ? v.richText.map((r) => r.text).join('') : v.text ?? ''; }
  }
  if (v == null || v === '') return { kind: 'empty', runs: [] };
  if (v instanceof Date) return { kind: 'number', runs: [{ text: fmtDate(v, isDateFmt(f) ? f : 'yyyy-mm-dd') }] };
  if (typeof v === 'number') { if (isDateFmt(f)) return { kind: 'number', runs: [{ text: fmtDate(new Date(Math.round((v - 25569) * 86400000)), f) }] }; let text; try { text = fmtNumber(v, f); } catch { text = plain(v); } const tint = fmtColour(v, f); return { kind: 'number', runs: [{ text }], tint }; }
  if (typeof v === 'boolean') return { kind: 'bool', runs: [{ text: v ? 'TRUE' : 'FALSE' }] };
  return { kind: 'text', runs: [{ text: String(v) }] };
}

const LINE = { thin: [1, 'solid'], hair: [1, 'dotted'], dotted: [1, 'dotted'], dashed: [1, 'dashed'], dashDot: [1, 'dashed'], dashDotDot: [1, 'dashed'], medium: [2, 'solid'], mediumDashed: [2, 'dashed'], mediumDashDot: [2, 'dashed'], mediumDashDotDot: [2, 'dashed'], slantDashDot: [2, 'dashed'], thick: [3, 'solid'], double: [3, 'double'] };
const PAPER = { 1: [8.5, 11], 5: [8.5, 14], 8: [11.69, 16.54], 9: [8.27, 11.69], 11: [5.83, 8.27], 3: [11, 17] }; // inches

export async function xlsxToPdf(file, onProgress = () => {}) {
  await loadScript(vendorUrl('exceljs.min.js'));
  onProgress(0.05, 'Reading the workbook');
  let wb = new window.ExcelJS.Workbook(); const bytes = await file.arrayBuffer(); let plainLook = false;
  const sorry = () => new UserError(`"${file.name}" could not be read as a spreadsheet. It may be damaged or protected with a password.`);
  if (/\.(xlsx|xlsm)$/i.test(file.name || '')) { try { await wb.xlsx.load(bytes); } catch { /* not really an .xlsx inside: try it as an older kind */ plainLook = true; } } else plainLook = true;
  if (plainLook) { wb = new window.ExcelJS.Workbook(); let old; try { old = await modernise(bytes, file.name || ''); await wb.xlsx.load(old.bytes); } catch { throw sorry(); }
    // An .xls file's own fonts, colours, borders and alignment are put back onto the cells. If they cannot be read, the plain look with grid lines stays.
    const looks = old.looks; if (looks && looks.sheets.length === wb.worksheets.length) { try { const made = new Map();
      wb.worksheets.forEach((ws, i) => { const from = looks.sheets[i]; for (const [key, ix] of from.cells) { const [r, c] = key.split(':').map(Number); if (r >= MAX_ROWS || c >= MAX_COLS) continue; if (!made.has(ix)) made.set(ix, looks.style(ix)); const st = made.get(ix); if (!st) continue; const cell = ws.getCell(r + 1, c + 1); cell.style = { numFmt: cell.numFmt, ...st }; } // a new style each time: cells read from one file share theirs
        for (const [r, h] of from.rows) if (r < MAX_ROWS) ws.getRow(r + 1).height = h;
        for (const pic of from.pictures || []) { try { const id = wb.addImage({ buffer: pic.pic.data, extension: pic.pic.extension }); ws.addImage(id, { tl: { col: pic.at.c1, row: pic.at.r1 }, br: { col: pic.at.c2 + (pic.at.dx2 ? 1 : 0), row: pic.at.r2 + (pic.at.dy2 ? 1 : 0) }, editAs: 'oneCell' }); } catch { /* a picture that cannot be placed is left out */ } } });
      plainLook = false; } catch { plainLook = true; } } }
  const { host, holder } = stage(); const style = document.createElement('style');
  style.textContent = '.pm-doc table{border-collapse:collapse;table-layout:fixed;border-spacing:0} .pm-doc td{padding:0 3px;overflow:visible;white-space:nowrap;vertical-align:bottom;box-sizing:border-box} .pm-doc td.wrap{white-space:pre-wrap;overflow-wrap:anywhere} .pm-doc td.clip{overflow:hidden} .pm-doc header{font:9pt Calibri;color:#666}';
  holder.before(style); let any = false, cut = false;
  try {
    for (const ws of wb.worksheets) {
      if (ws.state && ws.state !== 'visible') continue;
      const setup = ws.pageSetup || {};
      // The area to print: the print area if one is set, otherwise everything that holds a value, a fill, a border or a picture.
      let r1 = Infinity, c1 = Infinity, r2 = 0, c2 = 0; const area = /^\$?([A-Z]+)\$?(\d+):\$?([A-Z]+)\$?(\d+)/.exec(String(setup.printArea || '').split(/[,&]/)[0] || '');
      const colNo = (s) => [...s].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
      if (area) { c1 = colNo(area[1]); r1 = +area[2]; c2 = colNo(area[3]); r2 = +area[4]; }
      else { ws.eachRow({ includeEmpty: false }, (row, r) => row.eachCell({ includeEmpty: false }, (cell, c) => { const st = cell.style || {}; const has = shown(cell).kind !== 'empty' || (st.fill && st.fill.type === 'pattern' && st.fill.pattern !== 'none') || (st.border && Object.values(st.border).some((b) => b && b.style)); if (!has) return; r1 = Math.min(r1, r); r2 = Math.max(r2, r); c1 = Math.min(c1, c); c2 = Math.max(c2, c); }));
        for (const im of ws.getImages()) { const tl = im.range.tl, br = im.range.br; r1 = Math.min(r1, Math.floor(tl.nativeRow) + 1); c1 = Math.min(c1, Math.floor(tl.nativeCol) + 1); r2 = Math.max(r2, Math.floor((br || tl).nativeRow) + 1); c2 = Math.max(c2, Math.floor((br || tl).nativeCol) + 1); }
        if (r2) { r1 = 1; c1 = 1; } } // Excel prints from the top left corner of the sheet
      if (!r2) continue;
      if (r2 - r1 + 1 > MAX_ROWS) { r2 = r1 + MAX_ROWS - 1; cut = true; } if (c2 - c1 + 1 > MAX_COLS) { c2 = c1 + MAX_COLS - 1; cut = true; }
      const cols = []; for (let c = c1; c <= c2; c++) { const col = ws.getColumn(c); if (!col.hidden) cols.push({ c, w: Math.round(((col.width || ws.properties.defaultColWidth || 8.43) * 7) + 5) }); }
      const rows = []; for (let r = r1; r <= r2; r++) { const row = ws.getRow(r); if (!row.hidden) rows.push({ r, h: row.height || ws.properties.defaultRowHeight || 15, set: !!row.height }); }
      if (!cols.length || !rows.length) continue;
      // Merged cells, as ranges. Each group of columns works out its own share of a merge further down.
      const merges = []; for (const m of ws.model.merges || []) { const q = /^\$?([A-Z]+)\$?(\d+):\$?([A-Z]+)\$?(\d+)$/.exec(m); if (q) merges.push({ c1: colNo(q[1]), r1: +q[2], c2: colNo(q[3]), r2: +q[4] }); }
      // Paper, margins and scale. A sheet too wide for the page is turned sideways and shrunk to fit, down to half size; past that its columns continue on further pages.
      const paper = PAPER[setup.paperSize] || PAPER[1]; const mg = setup.margins || {}; const inch = 96; const M = { l: (mg.left ?? 0.7) * inch, r: (mg.right ?? 0.7) * inch, t: (mg.top ?? 0.75) * inch, b: (mg.bottom ?? 0.75) * inch };
      const total = cols.reduce((n, c) => n + c.w, 0); const room = (land) => (land ? paper[1] : paper[0]) * inch - M.l - M.r;
      let land = setup.orientation === 'landscape'; let k = Math.min(1, Math.max(0.1, (setup.scale || 100) / 100));
      if (setup.fitToPage && (setup.fitToWidth ?? 1) >= 1) k = Math.min(1, room(land) / total);
      else if (total * k > room(land)) { land = true; k = Math.max(0.6, Math.min(k, room(true) / total)); }
      const W = (land ? paper[1] : paper[0]) * inch, H = (land ? paper[0] : paper[1]) * inch, avail = W - M.l - M.r;
      const groups = [[]]; let run = 0; for (const c of cols) { const w = c.w * k; if (run + w > avail + 0.5 && groups[groups.length - 1].length) { groups.push([]); run = 0; } groups[groups.length - 1].push(c); run += w; }
      const grid = setup.showGridLines || plainLook ? `${Math.max(0.75, k)}px solid #d0d0d0` : '';
      const centre = setup.horizontalCentered;
      for (const [gi, group] of groups.entries()) {
        const sec = document.createElement('section'); sec.className = 'docx'; sec.style.cssText = `padding:${M.t}px ${M.r}px ${M.b}px ${M.l}px;width:${W}px;min-height:${H}px`;
        if (wb.worksheets.filter((x) => !x.state || x.state === 'visible').length > 1 || groups.length > 1) { const head = document.createElement('header'); head.textContent = ws.name + (groups.length > 1 ? ` (${gi + 1}/${groups.length})` : ''); head.style.fontSize = '9pt'; sec.append(head); }
        const art = document.createElement('article'); const table = document.createElement('table'); const tw = group.reduce((n, c) => n + c.w * k, 0); table.style.width = tw + 'px'; if (centre) table.style.margin = '0 auto';
        const cg = document.createElement('colgroup'); for (const c of group) { const col = document.createElement('col'); col.style.width = c.w * k + 'px'; cg.append(col); } table.append(cg);
        const cells = [];
        // The top left cell of a merge that is visible in this group of columns spans the rest of it; the others are left out.
        const span = new Map(), covered = new Set();
        for (const m of merges) { const gc = group.filter((c) => c.c >= m.c1 && c.c <= m.c2), gr = rows.filter((x) => x.r >= m.r1 && x.r <= m.r2); if (!gc.length || !gr.length) continue; span.set(gr[0].r + ':' + gc[0].c, { rows: gr.length, cols: gc.length, from: [m.r1, m.c1] }); for (const x of gr) for (const c of gc) if (x !== gr[0] || c !== gc[0]) covered.add(x.r + ':' + c.c); }
        for (const row of rows) {
          const tr = document.createElement('tr'); tr.style.height = row.h * (96 / 72) * k + 'px'; const xr = ws.getRow(row.r);
          for (const c of group) {
            const key = row.r + ':' + c.c; if (covered.has(key)) continue;
            const sp = span.get(key); const cell = sp ? ws.getCell(sp.from[0], sp.from[1]) : xr.getCell(c.c), st = cell.style || {}, td = document.createElement('td'); td.dataset.r = row.r; td.dataset.c = c.c;
            if (sp) { if (sp.rows > 1) td.rowSpan = sp.rows; if (sp.cols > 1) td.colSpan = sp.cols; }
            const { kind, runs, tint } = shown(cell); const font = st.font || {}, al = st.alignment || {};
            td.style.fontFamily = `"${(font.name || 'Calibri').replace(/"/g, '')}"`; td.style.fontSize = (font.size || 11) * (96 / 72) * k + 'px'; if (font.bold) td.style.fontWeight = '700'; if (font.italic) td.style.fontStyle = 'italic';
            const deco = [font.underline ? 'underline' : '', font.strike ? 'line-through' : ''].filter(Boolean).join(' '); const ink = colour(font.color);
            if (st.fill && st.fill.type === 'pattern' && st.fill.pattern === 'solid') { const bg = colour(st.fill.fgColor); if (bg) td.style.background = bg; }
            for (const [side, b] of Object.entries(st.border || {})) { if (!b || !b.style || !['top', 'left', 'bottom', 'right'].includes(side)) continue; const [w, kindOf] = LINE[b.style] || LINE.thin; td.style['border' + side[0].toUpperCase() + side.slice(1)] = `${Math.max(0.75, w * k)}px ${kindOf} ${colour(b.color) || '#000'}`; }
            if (grid) for (const side of ['Top', 'Left', 'Bottom', 'Right']) if (!td.style['border' + side]) td.style['border' + side] = grid;
            const h = al.horizontal; td.style.textAlign = h === 'center' || h === 'centerContinuous' ? 'center' : h === 'right' ? 'right' : h === 'left' || h === 'justify' || h === 'fill' ? 'left' : kind === 'number' ? 'right' : kind === 'bool' || kind === 'error' ? 'center' : 'left';
            td.style.verticalAlign = al.vertical === 'top' ? 'top' : al.vertical === 'middle' || al.vertical === 'center' ? 'middle' : 'bottom'; if (al.indent) td.style[td.style.textAlign === 'right' ? 'paddingRight' : 'paddingLeft'] = 3 + al.indent * 9 * k + 'px';
            if (al.wrapText || runs.some((x) => /\n/.test(x.text))) td.classList.add('wrap');
            for (const run of runs) { const s = document.createElement('span'); s.textContent = run.text; const f = run.font; const c0 = tint || (f && colour(f.color)) || ink; if (c0) s.style.color = c0;
              const d = f ? [f.underline ? 'underline' : '', f.strike ? 'line-through' : ''].filter(Boolean).join(' ') : deco; if (d) s.style.textDecoration = d;
              if (f) { if (f.bold) s.style.fontWeight = '700'; if (f.italic) s.style.fontStyle = 'italic'; if (f.name) s.style.fontFamily = `"${f.name.replace(/"/g, '')}"`; if (f.size) s.style.fontSize = f.size * (96 / 72) * k + 'px'; if (f.vertAlign === 'superscript' || f.vertAlign === 'subscript') { s.style.fontSize = '0.7em'; s.style.verticalAlign = f.vertAlign === 'superscript' ? 'super' : 'sub'; } }
              td.append(s); }
            cells.push({ td, kind, empty: kind === 'empty' && !td.style.background }); tr.append(td);
          }
          table.append(tr);
        }
        art.append(table); sec.append(art); holder.append(sec); any = true;
        // Text longer than its cell runs on over empty neighbours, as in Excel. Where the neighbour holds something, the text is cut at the cell edge instead.
        const byRow = new Map(); for (const x of cells) { const r = x.td.dataset.r; if (!byRow.has(r)) byRow.set(r, []); byRow.get(r).push(x); }
        for (const list of byRow.values()) for (const [i, x] of list.entries()) { if (x.empty || x.td.classList.contains('wrap') || x.td.scrollWidth <= x.td.clientWidth + 1) continue;
          const right = list[i + 1], left = list[i - 1], a = x.td.style.textAlign; const blocked = a === 'left' ? right && !right.empty : a === 'right' ? left && !left.empty : (right && !right.empty) || (left && !left.empty); if (!blocked) continue;
          if (plainLook && x.kind === 'text') { x.td.classList.add('wrap'); continue; } // an older file has lost its wrap settings: wrap, so no words are lost
          if (x.kind === 'number') { x.td.replaceChildren(Object.assign(document.createElement('span'), { textContent: '#'.repeat(Math.max(1, Math.floor((x.td.clientWidth - 6) / (parseFloat(x.td.style.fontSize) * 0.55)))) })); continue; }
          const s = x.td.lastElementChild; if (!s) continue; const full = s.textContent; let lo = 0, hi = full.length; while (lo < hi) { const mid = (lo + hi + 1) >> 1; s.textContent = full.slice(0, mid); if (x.td.scrollWidth <= x.td.clientWidth + 1) lo = mid; else hi = mid - 1; } s.textContent = full.slice(0, lo); x.td.classList.add('clip'); }
        // Pictures placed on the sheet, anchored to the cell they start in.
        for (const im of ws.getImages()) { const tl = im.range.tl; const cellAt = sec.querySelector(`td[data-r="${Math.floor(tl.nativeRow) + 1}"][data-c="${Math.floor(tl.nativeCol) + 1}"]`); if (!cellAt) continue; let media; try { media = wb.getImage(+im.imageId); } catch { continue; } if (!media || !media.buffer || !/^(png|jpe?g|gif)$/i.test(media.extension || '')) continue;
          const img = document.createElement('img'); img.src = URL.createObjectURL(new Blob([media.buffer], { type: 'image/' + (/jpe?g/i.test(media.extension) ? 'jpeg' : media.extension.toLowerCase()) })); await new Promise((d) => { img.onload = img.onerror = d; }); if (!img.naturalWidth) continue;
          const sr = sec.getBoundingClientRect(), cr = cellAt.getBoundingClientRect(); let w, h; if (im.range.ext) { w = im.range.ext.width * k; h = im.range.ext.height * k; } else { const brc = im.range.br && sec.querySelector(`td[data-r="${Math.floor(im.range.br.nativeRow) + 1}"][data-c="${Math.floor(im.range.br.nativeCol) + 1}"]`); const br = brc ? brc.getBoundingClientRect() : null; w = br ? br.left - cr.left : img.naturalWidth * k; h = br ? br.top - cr.top : img.naturalHeight * k; if (w < 4 || h < 4) { w = img.naturalWidth * k; h = img.naturalHeight * k; } }
          img.style.cssText = `position:absolute;left:${cr.left - sr.left}px;top:${cr.top - sr.top}px;width:${w}px;height:${h}px`; sec.append(img); }
      }
    }
    if (!any) throw new UserError(`"${file.name}" has no cells to print.`);
    const out = await layoutToPdf(holder, file, (f, label) => onProgress(0.1 + f * 0.9, label)); out.cut = cut; out.plainLook = plainLook; return out;
  } finally { for (const i of holder.querySelectorAll('img[src^="blob:"]')) URL.revokeObjectURL(i.src); host.remove(); }
}

// The Excel to PDF tool.
export function excelToPdf(root) {
  const body = el('div', { class: 'tool-body' }); root.append(body);
  const start = () => body.replaceChildren(dropzone({ accept: '.xlsx,.xlsm,.xls,.xlsb,.ods,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv', label: 'Select an Excel workbook', onFiles: async ([file]) => {
    if (!file) return; if (!isXlsx(file)) { toast(new UserError(`"${file.name}" is not a spreadsheet. Excel to PDF opens .xlsx, .xls and .csv files.`)); return; }
    const prog = progressView('Turning your workbook into a PDF…'); body.replaceChildren(prog.node);
    try { const out = await xlsxToPdf(file, (f, label) => prog.set(f, label)); window.dispatchEvent(new CustomEvent('pdfmoosie:used'));
      body.replaceChildren(resultsView([{ name: out.name, blob: out }], { onReset: start, note: out.cut ? 'This workbook is very large, so only the first 5,000 rows and 120 columns of each sheet were converted.' : out.plainLook ? 'This kind of spreadsheet file carries no fonts or colours of its own, so light grid lines were added to keep it readable.' : 'Each sheet starts on a new page. Wide sheets are turned sideways and shrunk to fit. Charts are not included.' })); }
    catch (e) { start(); toast(e); }
  } }), el('p', { class: 'muted word-note', text: 'Works with .xlsx, .xls and .csv files. The workbook is converted on your device and is never uploaded.' }));
  start();
}
