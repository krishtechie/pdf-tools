// Page tools (delete, extract, insert pages), Text to PDF and PDF to PowerPoint.
import { PDFLib, UserError, el, btn, icon, field, select, fileTool, libLoad, saveDoc, renderPage, canvasBlob, blobBytes, baseName, pad,
  pagesFromInput, loadScript, vendorUrl, readPdf, progressView, resultsView, dropzone, toast, t } from './core.js';

const { PDFDocument } = PDFLib;
const grid = (...kids) => el('div', { class: 'opt-grid' }, kids);
const pdfResult = async (doc, name) => ({ name, blob: await saveDoc(doc) });

// Every page as a small picture; tap to mark it. The text box and the pictures always agree.
function pagePicker(f, { verb, mark }) {
  const chosen = new Set(); const cells = [];
  const box = el('input', { class: 'input', type: 'text', placeholder: t('e.g. 2, 5-7'), inputMode: 'numeric', 'data-pages': '' }); box.need = 'Choose at least one page.';
  const count = el('p', { class: 'muted pp-count', 'aria-live': 'polite' });
  const paint = () => { cells.forEach((c, i) => { const on = chosen.has(i); c.classList.toggle('on', on); c.setAttribute('aria-pressed', String(on)); });
    count.textContent = chosen.size ? `${chosen.size} ${t(chosen.size === 1 ? 'page' : 'pages')} ${t(verb)}` : t('No pages chosen yet. Tap a page or type page numbers.'); };
  const toText = () => { const a = [...chosen].sort((x, y) => x - y), out = []; for (let i = 0; i < a.length; i++) { let j = i; while (j + 1 < a.length && a[j + 1] === a[j] + 1) j++; out.push(i === j ? `${a[i] + 1}` : `${a[i] + 1}-${a[j] + 1}`); i = j; } box.value = out.join(', '); };
  box.addEventListener('input', () => { chosen.clear(); if (box.value.trim()) { try { pagesFromInput(box.value, f.pages).forEach((i) => chosen.add(i)); } catch { /* still typing */ } } paint(); });
  const io = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { io.unobserve(e.target); const i = +e.target.dataset.i; renderPage(f.pdf, i + 1, { width: 150 }).then((r) => e.target.querySelector('.pp-img').replaceChildren(r.canvas)).catch(() => {}); } }, { rootMargin: '300px' });
  const gridEl = el('div', { class: 'pp-grid ' + mark }, Array.from({ length: f.pages }, (_, i) => {
    const c = el('button', { type: 'button', class: 'pp-cell', 'data-i': i, 'aria-pressed': 'false', 'aria-label': `${t('Page')} ${i + 1}`, onclick: () => { chosen.has(i) ? chosen.delete(i) : chosen.add(i); toText(); paint(); } },
      el('span', { class: 'pp-img' }), el('span', { class: 'pp-num', text: String(i + 1) }));
    cells.push(c); io.observe(c); return c;
  }));
  paint();
  return { node: el('div', { class: 'pp' }, field('Pages', box, `${t('This document has')} ${f.pages} ${t(f.pages === 1 ? 'page' : 'pages')}.`), count, gridEl), chosen };
}

export function deletePages(root) {
  let pick;
  fileTool(root, {
    action: 'Delete pages',
    options([f]) { pick = pagePicker(f, { verb: 'will be removed', mark: 'pp-del' }); return pick.node; },
    async run([f], prog) {
      if (!pick.chosen.size) throw new UserError('Select at least one page to delete.');
      if (pick.chosen.size >= f.pages) throw new UserError('A PDF needs at least one page. Leave at least one page unmarked.');
      prog(0.2, 'Removing pages');
      const src = await libLoad(f); const keep = [...Array(f.pages).keys()].filter((i) => !pick.chosen.has(i));
      const out = await PDFDocument.create(); (await out.copyPages(src, keep)).forEach((p) => out.addPage(p));
      return [await pdfResult(out, baseName(f.name) + '-pages-removed.pdf')];
    },
  });
}

export function extractPages(root) {
  let pick, how;
  fileTool(root, {
    action: 'Extract pages',
    options([f]) { pick = pagePicker(f, { verb: 'will be kept', mark: 'pp-keep' }); how = select([['one', 'All chosen pages in one PDF'], ['each', 'One file per page']], 'one'); return el('div', {}, grid(field('Save as', how)), pick.node); },
    async run([f], prog) {
      if (!pick.chosen.size) throw new UserError('Select at least one page to extract.');
      const src = await libLoad(f); const pages = [...pick.chosen].sort((a, b) => a - b); const base = baseName(f.name);
      if (how.value === 'one') { const out = await PDFDocument.create(); (await out.copyPages(src, pages)).forEach((p) => out.addPage(p)); return [await pdfResult(out, base + '-extracted.pdf')]; }
      const results = [];
      for (const [k, i] of pages.entries()) { prog(k / pages.length, `${t('Page')} ${i + 1}`); const out = await PDFDocument.create(); const [p] = await out.copyPages(src, [i]); out.addPage(p); results.push(await pdfResult(out, `${base}-page-${pad(i + 1, f.pages)}.pdf`)); }
      return { results, zipName: base + '-pages.zip' };
    },
  });
}

export function insertPages(root) {
  let what, count, where, after, other = null, otherName;
  fileTool(root, {
    action: 'Insert pages',
    options([f]) {
      what = select([['blank', 'Blank pages'], ['pdf', 'Pages from another PDF']], 'blank');
      count = el('input', { class: 'input', type: 'number', value: 1, min: 1, max: 200, step: 1, inputMode: 'numeric' });
      where = select([['end', 'At the end'], ['start', 'At the start'], ['after', 'After a page']], 'end');
      after = el('input', { class: 'input', type: 'number', value: Math.min(1, f.pages), min: 1, max: f.pages, step: 1, inputMode: 'numeric' });
      other = null; otherName = el('span', { class: 'ins-name', text: 'Select a PDF' }); // a new document starts with no second PDF
      const otherPick = el('input', { type: 'file', accept: 'application/pdf,.pdf', hidden: true, onchange: async () => { const file = otherPick.files[0]; otherPick.value = ''; if (!file) return;
        try { other = await readPdf(file); otherName.textContent = other.name; pickBtn.title = other.name; pickBtn.classList.add('has'); otherHint.textContent = `${other.pages} ${t(other.pages === 1 ? 'page' : 'pages')}`; } catch (e) { toast(e); } } });
      const fc = field('How many blank pages', count), fa = field('After page', after, `${t('This document has')} ${f.pages} ${t(f.pages === 1 ? 'page' : 'pages')}.`);
      const otherHint = el('span', { class: 'field-hint', text: 'All its pages go in.' });
      const pickBtn = el('button', { type: 'button', class: 'input ins-pick', 'aria-label': t('Select a PDF to insert'), onclick: () => otherPick.click() }, icon('file-plus', 18), otherName);
      const fo = el('div', { class: 'field ins-other' }, el('span', { class: 'field-label', text: 'PDF to insert' }), otherPick, pickBtn, otherHint);
      const sync = () => { fc.hidden = what.value !== 'blank'; fo.hidden = what.value !== 'pdf'; fa.hidden = where.value !== 'after'; };
      what.addEventListener('change', sync); where.addEventListener('change', sync); sync();
      return grid(field('Insert', what), fc, fo, field('Where', where), fa);
    },
    async run([f], prog) {
      const at = where.value === 'start' ? 0 : where.value === 'end' ? f.pages : Math.min(f.pages, Math.max(1, Math.round(+after.value || 1)));
      const src = await libLoad(f); const out = await PDFDocument.create();
      const mine = await out.copyPages(src, [...Array(f.pages).keys()]);
      let added;
      if (what.value === 'pdf') { if (!other) throw new UserError('Select the PDF to insert first.'); prog(0.3, 'Adding pages'); const o = await libLoad(other); added = await out.copyPages(o, [...Array(other.pages).keys()]); }
      else { const n = Math.min(200, Math.max(1, Math.round(+count.value || 1))); const ref = mine[Math.max(0, at - 1)] || mine[0]; let { width, height } = ref.getSize(); if (ref.getRotation().angle % 180) [width, height] = [height, width]; // a blank page faces the same way as the page beside it
        added = Array.from({ length: n }, () => [width, height]); }
      [...mine.slice(0, at), ...added, ...mine.slice(at)].forEach((p) => out.addPage(p));
      return [await pdfResult(out, baseName(f.name) + '-pages-inserted.pdf')];
    },
  });
}

/* ---------- Text to PDF ---------- */
const FONTS = { sans: ['Sans-serif (Noto Sans)', 'noto-sans'], serif: ['Serif (Tinos)', 'tinos'], mono: ['Monospaced (Cousine)', 'cousine'] };
export function textToPdf(root) {
  const body = el('div', { class: 'tool-body' }); root.append(body);
  const area = el('textarea', { class: 'input txt-area', rows: 12, placeholder: t('Type or paste your text here'), 'aria-label': t('Text') });
  const pick = el('input', { type: 'file', accept: '.txt,.text,.md,.csv,.log,text/plain', hidden: true, onchange: async () => { const file = pick.files[0]; pick.value = ''; if (!file) return; area.value = await file.text(); area.dataset.name = baseName(file.name); } });
  const font = select(Object.entries(FONTS).map(([k, [label]]) => [k, label]), 'sans');
  const size = el('input', { class: 'input', type: 'number', value: 11, min: 6, max: 36, step: 1, inputMode: 'numeric' });
  const page = select([['a4', 'A4'], ['letter', 'US Letter']], 'letter'), margin = select([['36', 'Narrow'], ['54', 'Normal'], ['72', 'Wide']], '54');
  const panel = el('div', { class: 'panel' }, el('div', { class: 'row' }, pick, btn('Select a text file', { class: 'ghost', icon: 'file-text', onclick: () => pick.click() })), area,
    el('div', { class: 'options' }, grid(field('Font', font), field('Text size', size), field('Page size', page), field('Margins', margin))),
    el('div', { class: 'row gap end' }, btn('Create PDF', { class: 'primary big run', onclick: run })));
  body.append(panel);
  async function run() {
    const text = area.value.replace(/\r\n?/g, '\n').replace(/\t/g, '    ');
    if (!text.trim()) return toast(new UserError('Type or paste some text first.'));
    const prog = progressView('Creating your PDF…'); body.replaceChildren(prog.node);
    try {
      await loadScript(vendorUrl('fontkit.min.js'));
      const doc = await PDFDocument.create(); doc.registerFontkit(window.fontkit);
      const fnt = await doc.embedFont(new Uint8Array(await (await fetch(vendorUrl(`fonts/doc/${FONTS[font.value][1]}-400.ttf`))).arrayBuffer()), { subset: false }); // subsetting breaks on these fonts in fontkit
      const fs = Math.min(36, Math.max(6, +size.value || 11)), lh = fs * 1.35, m = +margin.value;
      const [pw, ph] = page.value === 'a4' ? [595.28, 841.89] : [612, 792]; const maxW = pw - m * 2;
      const have = new Set(fnt.getCharacterSet()); const safe = (s) => [...s].map((ch) => (have.has(ch.codePointAt(0)) || ch === ' ' ? ch : '?')).join('');
      const lines = [];
      for (const raw of text.split('\n')) {
        const para = safe(raw); if (!para) { lines.push(''); continue; }
        let cur = '';
        for (const word of para.split(/(\s+)/)) {
          const tryLine = cur + word;
          if (fnt.widthOfTextAtSize(tryLine, fs) <= maxW) { cur = tryLine; continue; }
          if (cur.trim()) { lines.push(cur.trimEnd()); cur = word.trimStart(); } else cur = word;
          while (fnt.widthOfTextAtSize(cur, fs) > maxW) { let k = cur.length; while (k > 1 && fnt.widthOfTextAtSize(cur.slice(0, k), fs) > maxW) k--; lines.push(cur.slice(0, k)); cur = cur.slice(k); }
        }
        lines.push(cur.trimEnd());
      }
      const per = Math.max(1, Math.floor((ph - m * 2) / lh));
      for (let i = 0; i < lines.length; i += per) {
        prog.set(i / lines.length, `${t('Page')} ${Math.floor(i / per) + 1}`);
        const p = doc.addPage([pw, ph]);
        lines.slice(i, i + per).forEach((ln, k) => { if (ln) p.drawText(ln, { x: m, y: ph - m - fs - k * lh, size: fs, font: fnt }); });
      }
      doc.setTitle(area.dataset.name || 'Text');
      body.replaceChildren(resultsView([{ name: (area.dataset.name || 'text') + '.pdf', blob: await saveDoc(doc) }], { onReset: () => body.replaceChildren(panel) }));
    } catch (e) { body.replaceChildren(panel); toast(e); }
  }
}

/* ---------- PDF to PowerPoint ---------- */
export function pdfToPpt(root) {
  let quality;
  fileTool(root, {
    action: 'Convert to PowerPoint',
    options() { quality = select([['1.5', 'Good (smaller file)'], ['2.5', 'High (sharper slides)']], '2.5'); return grid(field('Slide quality', quality, 'Each page becomes a slide showing the page as an image.')); },
    async run([f], prog) {
      await loadScript(vendorUrl('jszip.min.js')); await loadScript(vendorUrl('pptxgen.min.js'));
      const first = await f.pdf.getPage(1); const vp = first.getViewport({ scale: 1 });
      const W = 10, H = Math.round((W * vp.height / vp.width) * 1000) / 1000; // slide size in inches, shaped like the first page
      const pres = new window.PptxGenJS(); pres.defineLayout({ name: 'PDF', width: W, height: H }); pres.layout = 'PDF';
      pres.title = baseName(f.name); pres.company = 'PDFMoosie';
      for (let n = 1; n <= f.pages; n++) {
        prog((n - 1) / f.pages, `${t('Page')} ${n}`);
        const r = await renderPage(f.pdf, n, { scale: +quality.value, maxPixels: 12e6 });
        const pw = r.canvas.width, ph = r.canvas.height; const k = Math.min(W / pw, H / ph); const w = pw * k, h = ph * k;
        const data = 'data:image/jpeg;base64,' + btoa(Array.from(await blobBytes(await canvasBlob(r.canvas, 'image/jpeg', 0.9)), (c) => String.fromCharCode(c)).join(''));
        pres.addSlide().addImage({ data, x: (W - w) / 2, y: (H - h) / 2, w, h }); r.canvas.width = 0;
      }
      prog(0.98, 'Saving');
      const blob = await pres.write({ outputType: 'blob' });
      return [{ name: baseName(f.name) + '.pptx', blob: new Blob([blob], { type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' }) }];
    },
  });
}
