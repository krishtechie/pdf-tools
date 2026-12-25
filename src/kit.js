// Small helpers shared by the page, document, form and picture tools.
import { PDFLib, UserError, el, btn, field, saveDoc, renderPage, canvasBlob, blobBytes, pageView, baseName, toast, t, icon, readPdf, libLoad } from './core.js';
const { PDFDocument, degrees } = PDFLib;
// The look of these tools comes with them, so other pages stay light.
await new Promise((done) => { const l = el('link', { rel: 'stylesheet', href: 'style/tools2.css' }); l.onload = l.onerror = done; setTimeout(done, 5000); document.head.append(l); });
export { PDFDocument };
export const num = (input, def, min, max) => { const v = parseFloat(input.value); return Math.min(max, Math.max(min, Number.isFinite(v) ? v : def)); };
export const text = (ph, val = '') => el('input', { class: 'input', type: 'text', placeholder: ph, value: val, ...(/^All pages$|^e\.g\. 1-3/.test(ph) ? { 'data-pages': '' } : {}) });
export const number = (val, min, max, step = 1) => el('input', { class: 'input', type: 'number', value: val, min, max, step, inputMode: 'decimal' });
export const color = (val) => el('input', { class: 'input color', type: 'color', value: val });
export const check = (label, on) => { const c = el('input', { type: 'checkbox', checked: on }); return { node: el('label', { class: 'check' }, c, el('span', { text: label })), input: c }; };
export const grid = (...kids) => el('div', { class: 'opt-grid' }, kids);
export const say = (s) => el('p', { class: 'muted', text: s });
export const pdfResult = async (doc, name) => ({ name, blob: await saveDoc(doc) });
export const pages = (n) => `${n} page${n === 1 ? '' : 's'}`;
export const N = (k) => PDFLib.PDFName.of(k);
export const PAPERS = { letter: [612, 792], a4: [595.28, 841.89], legal: [612, 1008], a5: [419.53, 595.28], a3: [841.89, 1190.55], tabloid: [792, 1224] };
export const PAPER_NAMES = [['letter', 'US Letter'], ['a4', 'A4'], ['legal', 'US Legal'], ['a5', 'A5'], ['a3', 'A3'], ['tabloid', 'Tabloid (11 x 17)']];

// A button that asks for one more file (a letterhead, a certificate, a spreadsheet) next to the options.
export function filePick(label, accept, onpick = () => {}) {
  const input = el('input', { type: 'file', accept, hidden: true, onchange: () => { const f = input.files[0]; input.value = ''; if (f) { st.file = f; name.textContent = f.name; onpick(f); } } }), name = el('span', { class: 'muted fp-name' }), st = { file: null };
  st.node = el('div', { class: 'row fp' }, input, btn(label, { class: 'ghost', icon: 'file-up', onclick: () => input.click() }), name); st.input = input; return st;
}

// Form answers and notes are drawn onto the page first, so they are not lost when a page is placed on another sheet.
export function settle(doc) { try { const f = doc.getForm(); if (f.getFields().length) f.flatten(); } catch { /* an unusual form stays as it is */ } }
export async function embed(out, page) { const b = page.getCropBox(); return out.embedPage(page, { left: b.x, bottom: b.y, right: b.x + b.width, top: b.y + b.height }); }
// Draws an embedded page into a box, the right way up, keeping its shape.
export function place(target, emb, src, x, y, w, h, { fit = true } = {}) {
  const v = pageView(src), z = fit ? Math.min(w / v.vw, h / v.vh) : 1, W = v.vw * z, H = v.vh * z, bx = x + (w - W) / 2, by = y + (h - H) / 2;
  const at = { 0: [bx, by], 90: [bx, by + H], 180: [bx + W, by + H], 270: [bx + W, by] }[v.R];
  target.drawPage(emb, { x: at[0], y: at[1], width: v.w * z, height: v.h * z, rotate: degrees(-v.R) }); return { x: bx, y: by, w: W, h: H };
}
export async function copyOut(src, list) { const out = await PDFDocument.create(); (await out.copyPages(src, list)).forEach((p) => out.addPage(p)); return out; }
// A page drawn only to be measured or copied. The picture before the last one is emptied, so a long document never piles up in memory (iPhones close a page that does).
const shots = []; export async function shot(pdf, n, o) { const r = await renderPage(pdf, n, o); shots.push(r.canvas); while (shots.length > 2) { const c = shots.shift(); c.width = c.height = 0; } return r; }
export async function addPicture(doc, canvas, w, h, q = 0.85) { const im = await doc.embedJpg(await blobBytes(await canvasBlob(canvas, 'image/jpeg', q))), p = doc.addPage([w, h]); p.drawImage(im, { x: 0, y: 0, width: w, height: h }); return p; }
export async function wordsOn(pdf, n) { const p = await pdf.getPage(n), c = await p.getTextContent(); return c.items.map((i) => (i.str ?? '') + (i.hasEOL ? '\n' : '')).join(''); }
export async function each(f, prog, fn, label = 'Page') { for (let n = 1; n <= f.pages; n++) { prog((n - 1) / f.pages, `${t(label)} ${n} / ${f.pages}`); await fn(n); if (n % 4 === 0) await new Promise((r) => setTimeout(r)); } }
export const listOf = (a) => { const out = []; for (let i = 0; i < a.length; i++) { let j = i; while (j + 1 < a.length && a[j + 1] === a[j] + 1) j++; out.push(i === j ? `${a[i]}` : `${a[i]}-${a[j]}`); i = j; } return out.join(', '); };
export const csvCell = (v) => { v = String(v ?? ''); if (/^[=+@\t\r]/.test(v) || (/^-/.test(v) && !/^-?[\d.,]+$/.test(v))) v = "'" + v; return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
export const csvBlob = (rows) => new Blob(['\ufeff' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n')], { type: 'text/csv' });
// A report made of lines with a tick or a warning, used by the checking tools.
// What a file carries, as short lines under its name: [label, value]. Empty values are left out; `none` is said when nothing is there.
// Some programs write "(unspecified)" for an empty detail. That says nothing, so it is left out.
export const factList = (rows, none) => { const l = rows.map(([k, v]) => [k, typeof v === 'string' ? v.replace(/\((unspecified|anonymous)\)(, )?/gi, '').replace(/, $/, '').trim() : v]).filter(([, v]) => v); return el('div', { class: 'ph-has', role: 'status' }, l.length ? el('dl', {}, l.map(([k, v]) => el('div', {}, el('dt', { text: k }), el('dd', {}, document.createTextNode(v))))) : el('p', { text: none })); };
export const niceDate = (y, mo, d, h, mi) => new Date(+y, mo - 1, +d, +h || 0, +mi || 0).toLocaleString(document.documentElement.lang === 'fr' ? 'fr-CA' : 'en-CA', { dateStyle: 'long', timeStyle: 'short' });
export const finding = (ok, title, detail) => el('li', { class: 'fd ' + (ok === true ? 'ok' : ok === false ? 'bad' : 'info') }, icon(ok === true ? 'circle-check' : ok === false ? 'circle-alert' : 'info', 20), el('div', {}, el('b', { text: title }), detail ? el('p', { text: detail }) : null));
export { UserError, el, btn, field, toast, t, icon, baseName, readPdf, libLoad, renderPage, canvasBlob, blobBytes, saveDoc, pageView, PDFLib };
