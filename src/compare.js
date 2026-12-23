// Compare PDFs: two versions of a document side by side, with removed words marked on the original and added words on the changed one.
// Pages are compared in order (page 1 with page 1). Pages whose words match are also checked by eye, so a swapped picture is noticed too.
import { PDFLib, UserError, el, btn, icon, readPdf, renderPage, canvasBlob, blobBytes, saveDoc, baseName, download, bindDrop, progressView, pdfjs, toast, t } from './core.js';

const { PDFDocument, StandardFonts, rgb } = PDFLib;
const RED = 'rgba(229,36,39,.30)', GREEN = 'rgba(15,122,67,.30)', AMBER = 'rgba(224,160,64,.35)';

const mctx = document.createElement('canvas').getContext('2d'); mctx.font = '20px Helvetica, Arial, sans-serif';
const measure = (str) => mctx.measureText(str).width;

// The words on a page, each with its place on the page in PDF units (top-left origin, scale 1).
async function pageWords(pdf, n) {
  const lib = await pdfjs(); const page = await pdf.getPage(n); const vp = page.getViewport({ scale: 1 }); const tc = await page.getTextContent(); const out = [];
  for (const it of tc.items) {
    if (!it.str || !it.str.trim()) continue;
    const m = lib.Util.transform(vp.transform, it.transform); const h = Math.hypot(m[2], m[3]) || it.height || 10; const x0 = m[4], y0 = m[5] - h, w = it.width || 0; const len = it.str.length || 1;
    // Where each word sits inside its line is worked out from letter widths (an i is narrower than an m), not from letter counts.
    const full = measure(it.str) || len;
    for (const mm of it.str.matchAll(/\S+/g)) out.push({ w: mm[0], x: x0 + (measure(it.str.slice(0, mm.index)) / full) * w, y: y0, wd: Math.max(2, (measure(mm[0]) / full) * w), ht: h * 1.15 });
  }
  page.cleanup(); return out;
}

// Which words were removed (in a only) and added (in b only). Common starts and ends are skipped first, so long documents with small edits stay fast.
export function diffWords(a, b) {
  let s = 0; while (s < a.length && s < b.length && a[s] === b[s]) s++;
  let ea = a.length, eb = b.length; while (ea > s && eb > s && a[ea - 1] === b[eb - 1]) { ea--; eb--; }
  const n = ea - s, m = eb - s, removed = [], added = [];
  if (!n || !m || n * m > 6e6) { for (let i = s; i < ea; i++) removed.push(i); for (let j = s; j < eb; j++) added.push(j); return { removed, added }; }
  const W = m + 1, L = new Uint16Array((n + 1) * W);
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i * W + j] = a[s + i] === b[s + j] ? L[(i + 1) * W + j + 1] + 1 : Math.max(L[(i + 1) * W + j], L[i * W + j + 1]);
  let i = 0, j = 0;
  while (i < n && j < m) { if (a[s + i] === b[s + j]) { i++; j++; } else if (L[(i + 1) * W + j] >= L[i * W + j + 1]) removed.push(s + i++); else added.push(s + j++); }
  while (i < n) removed.push(s + i++); while (j < m) added.push(s + j++);
  return { removed, added };
}

// Pages with the same words can still look different (a new picture, a moved logo). Both are drawn small and compared square by square.
async function looksDifferent(pa, pb, na, nb) {
  const [ra, rb] = await Promise.all([renderPage(pa, na, { width: 160 }), renderPage(pb, nb, { width: 160 })]);
  const w = Math.min(ra.canvas.width, rb.canvas.width), h = Math.min(ra.canvas.height, rb.canvas.height);
  if (Math.abs(ra.canvas.height - rb.canvas.height) > 6) return [{ x: 0, y: 0, w: 1, h: 1 }];
  const da = ra.canvas.getContext('2d').getImageData(0, 0, w, h).data, db = rb.canvas.getContext('2d').getImageData(0, 0, w, h).data;
  const G = 16, cw = w / G, ch = h / G, hits = new Uint16Array(G * G);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = (y * w + x) * 4; if (Math.abs(da[k] - db[k]) + Math.abs(da[k + 1] - db[k + 1]) + Math.abs(da[k + 2] - db[k + 2]) > 90) hits[Math.min(G - 1, Math.floor(y / ch)) * G + Math.min(G - 1, Math.floor(x / cw))]++; }
  const boxes = []; for (let c = 0; c < G * G; c++) if (hits[c] > cw * ch * 0.04) boxes.push({ x: (c % G) / G, y: Math.floor(c / G) / G, w: 1 / G, h: 1 / G });
  return boxes;
}

export function comparePdf(root) {
  const body = el('div', { class: 'tool-body' }); root.append(body); const docs = [null, null];
  const slot = (i, title, hint) => {
    const info = el('div', { class: 'cmp-info' }); const pick = el('input', { type: 'file', accept: 'application/pdf,.pdf', hidden: true, onchange: () => { const f = [...pick.files]; pick.value = ''; take(i, f); } });
    const card = el('div', { class: 'cmp-slot', 'data-slot': i }, el('h3', { text: title }), el('p', { class: 'muted', text: hint }), info, pick, btn('Select a PDF', { class: 'ghost', icon: 'file-plus', onclick: () => pick.click() }));
    bindDrop(card, (f) => take(i, f));
    card.paint = () => { const d = docs[i]; info.replaceChildren(d ? el('div', { class: 'cmp-file' }, icon('file-text', 20), el('span', {}, el('strong', {}, document.createTextNode(d.name)), el('span', { class: 'muted' }, document.createTextNode(` · ${d.pages} ${t(d.pages === 1 ? 'page' : 'pages')}`)))) : null); card.classList.toggle('filled', !!d); };
    return card;
  };
  const slots = [slot(0, 'Original', 'The earlier version.'), slot(1, 'Changed', 'The newer version.')];
  const go = btn('Compare', { class: 'primary big run', onclick: run });
  const panel = el('div', { class: 'panel' }, el('div', { class: 'cmp-slots' }, slots), el('div', { class: 'row gap end' }, go));
  body.append(panel);
  // Dropping or choosing two files at once fills both places.
  async function take(i, files) { const list = files.filter((f) => /pdf$/i.test(f.type) || /\.pdf$/i.test(f.name)).slice(0, 2); if (!list.length) return;
    for (const [k, f] of list.entries()) { const at = k === 0 ? i : 1 - i; try { docs[at] = await readPdf(f); } catch (e) { docs[at] = null; toast(e); } slots[at].paint(); } }

  async function run() {
    if (!docs[0] || !docs[1]) return toast(new UserError('Choose both PDFs first: the original and the changed one.'));
    const [A, B] = docs; const prog = progressView('Comparing…'); body.replaceChildren(prog.node);
    try {
      const total = Math.max(A.pages, B.pages), pages = [];
      for (let n = 1; n <= total; n++) {
        prog.set((n - 1) / total, `${t('Page')} ${n}`);
        if (n > A.pages || n > B.pages) { pages.push({ n, only: n > A.pages ? 'b' : 'a' }); continue; }
        const [wa, wb] = await Promise.all([pageWords(A.pdf, n), pageWords(B.pdf, n)]); const d = diffWords(wa.map((x) => x.w), wb.map((x) => x.w));
        const p = { n, removed: d.removed.map((k) => wa[k]), added: d.added.map((k) => wb[k]), visual: [] };
        if (!p.removed.length && !p.added.length) p.visual = await looksDifferent(A.pdf, B.pdf, n, n);
        pages.push(p);
      }
      window.dispatchEvent(new CustomEvent('pdfmoosie:used'));
      body.replaceChildren(results(A, B, pages));
    } catch (e) { body.replaceChildren(panel); toast(e); }
  }

  const changed = (p) => p.only || p.removed.length || p.added.length || p.visual.length;
  const describe = (p) => p.only ? t(p.only === 'a' ? 'Only in the original' : 'Only in the changed version')
    : p.removed.length || p.added.length ? `${p.removed.length} ${t(p.removed.length === 1 ? 'word removed' : 'words removed')}, ${p.added.length} ${t(p.added.length === 1 ? 'word added' : 'words added')}`
    : p.visual.length ? t('Same words, but the page looks different') : t('No changes');

  // One side of a page, drawn with its marks.
  async function side(doc, n, marks, colour, width) {
    const r = await renderPage(doc.pdf, n, { width, maxPixels: 4e6 }); const ctx = r.canvas.getContext('2d'), s = r.scale; ctx.fillStyle = colour;
    for (const m of marks) { if (m.wd != null) ctx.fillRect(m.x * s - 1, m.y * s, m.wd * s + 2, m.ht * s); else ctx.fillRect(m.x * r.canvas.width, m.y * r.canvas.height, m.w * r.canvas.width, m.h * r.canvas.height); }
    return r.canvas;
  }
  const blank = (label) => el('div', { class: 'cmp-none' }, el('span', { class: 'muted', text: label }));

  function results(A, B, pages) {
    const diff = pages.filter(changed), words = pages.reduce((s, p) => s + (p.removed?.length || 0) + (p.added?.length || 0), 0);
    let onlyChanged = diff.length > 0;
    const list = el('div', { class: 'cmp-pages' });
    const io = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { io.unobserve(e.target); draw(e.target); } }, { rootMargin: '500px' });
    async function draw(row) {
      const p = pages[+row.dataset.i], w = Math.min(900, Math.max(360, Math.round(row.clientWidth * (window.innerWidth < 700 ? 1 : 0.5) * Math.min(2, window.devicePixelRatio || 1))));
      try {
        const left = p.only === 'b' ? blank('No page here in the original') : await side(A, p.n, p.only ? [] : p.removed.length ? p.removed : p.visual, p.removed?.length ? RED : AMBER, w);
        const right = p.only === 'a' ? blank('No page here in the changed version') : await side(B, p.n, p.only ? [] : p.added.length ? p.added : p.visual, p.added?.length ? GREEN : AMBER, w);
        row.querySelector('.cmp-pair').replaceChildren(el('figure', {}, el('figcaption', { text: 'Original' }), left), el('figure', {}, el('figcaption', { text: 'Changed' }), right));
      } catch { /* a page that will not draw is left empty */ }
    }
    const paint = () => { io.disconnect(); const show = pages.map((p, i) => [p, i]).filter(([p]) => !onlyChanged || changed(p));
      list.replaceChildren(...show.map(([p, i]) => { const row = el('section', { class: 'cmp-row' + (changed(p) ? ' diff' : ''), 'data-i': i }, el('h3', {}, document.createTextNode(`${t('Page')} ${p.n}`), el('span', { class: 'cmp-what' }, document.createTextNode(describe(p)))), el('div', { class: 'cmp-pair' })); io.observe(row); return row; })); };
    const toggle = el('input', { type: 'checkbox', checked: onlyChanged, onchange: () => { onlyChanged = toggle.checked; paint(); } });
    const report = btn('Download report', { class: 'primary', icon: 'download', onclick: async () => { report.disabled = true; try { download(await buildReport(A, B, diff), `${baseName(A.name)}-compared.pdf`); } catch (e) { toast(e); } report.disabled = false; } });
    paint();
    return el('div', { class: 'cmp-results' },
      el('div', { class: 'panel cmp-summary' },
        el('div', {}, el('h2', { class: 'cmp-head' }, document.createTextNode(diff.length ? `${diff.length} ${t(diff.length === 1 ? 'page has changes' : 'pages have changes')}` : t('No differences found'))),
          el('p', { class: 'muted' }, document.createTextNode(diff.length ? `${words} ${t(words === 1 ? 'word changed' : 'words changed')} · ${pages.length} ${t(pages.length === 1 ? 'page compared' : 'pages compared')}` : t('The words and the look of every page match.'))),
          el('p', { class: 'cmp-legend' }, el('span', { class: 'lg red', text: 'Removed' }), el('span', { class: 'lg green', text: 'Added' }), el('span', { class: 'lg amber', text: 'Looks different' }))),
        el('div', { class: 'cmp-acts' }, diff.length ? el('label', { class: 'check' }, toggle, el('span', { text: 'Only pages with changes' })) : null, diff.length ? report : null, btn('Compare other files', { class: 'ghost', icon: 'refresh-cw', onclick: () => { docs[0] = docs[1] = null; slots.forEach((s) => s.paint()); body.replaceChildren(panel); } }))),
      list);
  }

  // A PDF to keep or send: each changed page with the original on the left and the changed version on the right.
  async function buildReport(A, B, diff) {
    const doc = await PDFDocument.create(); const font = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold);
    const safe = (s) => [...s].map((c) => (c.charCodeAt(0) < 256 ? c : '?')).join('');
    const PW = 842, PH = 595, M = 28, colW = (PW - M * 3) / 2, top = PH - 64;
    for (const p of diff) {
      const pg = doc.addPage([PW, PH]);
      pg.drawText(safe(`${t('Page')} ${p.n}: ${describe(p)}`), { x: M, y: PH - 34, size: 13, font: bold, color: rgb(0.06, 0.17, 0.38) });
      pg.drawText(safe(`${t('Original')}: ${A.name}`).slice(0, 70), { x: M, y: PH - 52, size: 9, font, color: rgb(0.35, 0.4, 0.5) });
      pg.drawText(safe(`${t('Changed')}: ${B.name}`).slice(0, 70), { x: M * 2 + colW, y: PH - 52, size: 9, font, color: rgb(0.35, 0.4, 0.5) });
      const put = async (canvas, x) => { const img = await doc.embedJpg(await blobBytes(await canvasBlob(canvas, 'image/jpeg', 0.85))); const k = Math.min(colW / img.width, (top - M) / img.height); pg.drawImage(img, { x: x + (colW - img.width * k) / 2, y: top - img.height * k, width: img.width * k, height: img.height * k }); canvas.width = 0; };
      if (p.only !== 'b') await put(await side(A, p.n, p.only ? [] : p.removed.length ? p.removed : p.visual, p.removed?.length ? RED : AMBER, 900), M);
      if (p.only !== 'a') await put(await side(B, p.n, p.only ? [] : p.added.length ? p.added : p.visual, p.added?.length ? GREEN : AMBER, 900), M * 2 + colW);
    }
    doc.setTitle(safe(`${baseName(A.name)} compared`));
    return saveDoc(doc);
  }
}
