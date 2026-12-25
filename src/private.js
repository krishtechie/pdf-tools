// Finds personal details in the words of a PDF, so they can be blacked out. Everything is matched on this device.
const digits = (s) => s.replace(/\D/g, '');
export const luhn = (s) => { let sum = 0; const d = digits(s); for (let i = 0; i < d.length; i++) { let n = +d[d.length - 1 - i]; if (i % 2) { n *= 2; if (n > 9) n -= 9; } sum += n; } return d.length > 0 && sum % 10 === 0; };
const NAMED = /\b(sin|nas|s\.i\.n|social insurance|assurance sociale)\b/i;
const MONTH = '(?:jan|feb|fév|mar|apr|avr|may|mai|jun|juin|jul|juil|aug|août|sep|oct|nov|dec|déc)[a-zé]*\\.?';
// Each kind: what it is called, how it looks, and a check that rules out look-alikes.
export const KINDS = [
  ['sin', 'Social Insurance Numbers', /\b\d{3}[ -]?\d{3}[ -]?\d{3}\b/g, (m, line, before) => NAMED.test(line) || (luhn(m) && (/[ -]/.test(m) || NAMED.test(before)))],
  ['card', 'Bank card numbers', /\b(?:\d[ -]?){12,18}\d\b/g, (m) => { const d = digits(m); return d.length >= 13 && d.length <= 19 && /^[2-6]/.test(d) && luhn(m); }],
  ['bank', 'Bank account numbers', /\b\d{5}[ -]\d{3}[ -]\d{7,12}\b/g, () => true],
  ['email', 'Email addresses', /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, () => true],
  ['phone', 'Phone numbers', /(?:\+?1[ .-]?)?(?:\(\d{3}\)|\b\d{3})[ .-]?\d{3}[ .-]\d{4}\b/g, (m) => { const d = digits(m); return d.length === 10 || (d.length === 11 && d[0] === '1'); }],
  ['postal', 'Postal codes', /\b[ABCEGHJ-NPRSTVXY]\d[ABCEGHJ-NPRSTV-Z][ -]?\d[ABCEGHJ-NPRSTV-Z]\d\b/gi, (m) => /[A-Z]/.test(m) || / /.test(m)],
  ['date', 'Dates (such as a birth date)', new RegExp(`\\b(?:19|20)\\d{2}[-/. ](?:0?[1-9]|1[0-2])[-/. ](?:0?[1-9]|[12]\\d|3[01])\\b|\\b(?:0?[1-9]|[12]\\d|3[01])[-/.](?:0?[1-9]|[12]\\d|3[01])[-/.](?:19|20)\\d{2}\\b|\\b${MONTH} \\d{1,2},? (?:19|20)\\d{2}\\b|\\b\\d{1,2} ${MONTH},? (?:19|20)\\d{2}\\b`, 'gi'), () => true],
  ['us', 'US Social Security numbers', /\b(?!000|666|9)\d{3}-(?!00)\d{2}-(?!0000)\d{4}\b/g, () => true],
];
// Words on one line, joined in reading order. Each keeps where its letters sit, so a match can be turned into a box.
export function linesOf(content, vp) {
  const rows = [], c = document.createElement('canvas').getContext('2d');
  for (const it of content.items) { if (!it.str || !it.str.trim()) continue; const m = it.transform, size = Math.hypot(m[2], m[3]) || Math.hypot(m[0], m[1]) || 10, a = vp.convertToViewportPoint(m[4], m[5]), ang = Math.atan2(m[1], m[0]), b = vp.convertToViewportPoint(m[4] + Math.cos(ang) * it.width, m[5] + Math.sin(ang) * it.width);
    const flat = Math.abs(a[1] - b[1]) < size * 0.4 && b[0] >= a[0]; const w = { str: it.str, x0: a[0], x1: b[0], y: a[1], yb: b[1], size, flat, face: content.styles?.[it.fontName]?.fontFamily || 'sans-serif' }; if (!flat) { rows.push([w]); continue; }
    const r = rows.find((q) => q[0].flat && Math.abs(q[0].y - w.y) < Math.min(size, q[0].size) * 0.45); r ? r.push(w) : rows.push([w]); }
  return rows.map((r) => { r.sort((p, q) => p.x0 - q.x0); let text = ''; const at = []; r.forEach((w, i) => { if (i) { const gap = w.x0 - r[i - 1].x1; if (gap > w.size * 0.14 && !/\s$/.test(text)) { text += gap > w.size * 2.5 ? '   ' : ' '; while (at.length < text.length) at.push(null); } }
      c.font = '20px ' + w.face; const full = c.measureText(w.str).width || 1; for (let k = 0; k < w.str.length; k++) { const p = c.measureText(w.str.slice(0, k)).width / full, q = c.measureText(w.str.slice(0, k + 1)).width / full; at.push({ x0: w.x0 + (w.x1 - w.x0) * p, x1: w.x0 + (w.x1 - w.x0) * q, w }); } text += w.str; }); return { text, at }; });
}
export function matchIn(lines, kinds, own = []) {
  const hits = [];
  for (const [n, l] of lines.entries()) {
    const before = lines[n - 1]?.text || '', taken = [];
    const add = (kind, from, len) => { if (taken.some(([a, b]) => from < b && from + len > a)) return; const g = l.at.slice(from, from + len).filter(Boolean); if (!g.length) return; taken.push([from, from + len]); const size = Math.max(...g.map((q) => q.w.size)), ys = g.flatMap((q) => [q.w.y, q.w.yb]), pad = size * 0.12;
      hits.push({ kind, text: l.text.substr(from, len), x: Math.min(...g.map((q) => Math.min(q.x0, q.x1))) - pad, y: Math.min(...ys) - size * 0.95, w: Math.max(...g.map((q) => Math.max(q.x0, q.x1))) - Math.min(...g.map((q) => Math.min(q.x0, q.x1))) + pad * 2, h: Math.max(...ys) - Math.min(...ys) + size * 1.25 }); };
    for (const word of own) { const w = word.trim().toLowerCase(); if (w.length < 2) continue; const low = l.text.toLowerCase(); for (let i = low.indexOf(w); i >= 0; i = low.indexOf(w, i + w.length)) add('own', i, w.length); }
    for (const [key, , re, ok] of KINDS) { if (!kinds.includes(key)) continue; for (const m of l.text.matchAll(re)) if (ok(m[0], l.text, before)) { const lead = m[0].length - m[0].trimStart().length; add(key, m.index + lead, m[0].trim().length); } }
  }
  return hits;
}
