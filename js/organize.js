// Organize pages: reorder by dragging, rotate, delete, and combine pages from several PDFs.
import { PDFLib, UserError, el, btn, icon, toast, dropzone, bindDrop, readPdf, libLoad, saveDoc, renderPage, progressView, resultsView, baseName } from './core.js';

export function organize(root) {
  const st = { pages: [] };
  const body = el('div', { class: 'tool-body' });
  root.append(body);
  const picker = el('input', { type: 'file', accept: 'application/pdf,.pdf', multiple: true, hidden: true, onchange: () => { const f = [...picker.files]; picker.value = ''; add(f); } });
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { io.unobserve(e.target); const p = e.target._page; renderPage(p.doc.pdf, p.index + 1, { width: 220 }).then((r) => { p.canvas = r.canvas; e.target.querySelector('.pg-thumb').replaceChildren(r.canvas); spin(p); }).catch(() => {}); }
  }, { rootMargin: '400px' });
  const spin = (p) => { if (p.canvas) p.canvas.style.transform = `rotate(${p.rot}deg)`; };

  async function add(files) {
    const prog = progressView('Reading…'); body.replaceChildren(prog.node);
    try { for (const f of files) { const d = await readPdf(f); for (let i = 0; i < d.pages; i++) st.pages.push({ doc: d, index: i, rot: 0 }); } } catch (e) { toast(e); }
    render();
  }
  function card(p) {
    const node = el('div', { class: 'pg-card' },
      el('div', { class: 'pg-thumb' }),
      el('div', { class: 'pg-label', text: `${p.index + 1}`, title: p.doc.name }),
      el('div', { class: 'pg-actions' },
        btn('', { class: 'icon ghost', icon: 'rotate-cw', iconSize: 16, title: 'Rotate page', onclick: () => { p.rot = (p.rot + 90) % 360; spin(p); } }),
        btn('', { class: 'icon ghost danger', icon: 'trash-2', iconSize: 16, title: 'Delete page', onclick: () => { st.pages.splice(st.pages.indexOf(p), 1); node.remove(); count(); if (!st.pages.length) render(); } })));
    node._page = p; io.observe(node); return node;
  }
  let counter;
  const count = () => { if (counter) counter.textContent = `${st.pages.length} page${st.pages.length === 1 ? '' : 's'}`; };
  function render() {
    if (!st.pages.length) { body.replaceChildren(dropzone({ accept: 'application/pdf,.pdf', multiple: true, onFiles: add, label: 'Select PDF files' })); return; }
    const grid = el('div', { class: 'pg-grid' }, st.pages.map(card));
    window.Sortable.create(grid, { animation: 150, delay: 120, delayOnTouchOnly: true, filter: '.btn', preventOnFilter: false, onEnd: () => { st.pages = [...grid.children].map((n) => n._page); } });
    counter = el('span', { class: 'muted' });
    const bar = el('div', { class: 'toolbar' }, picker,
      btn('Add PDF', { class: 'ghost', icon: 'plus', onclick: () => picker.click() }),
      btn('Rotate all', { class: 'ghost', icon: 'rotate-cw', onclick: () => st.pages.forEach((p) => { p.rot = (p.rot + 90) % 360; spin(p); }) }),
      counter, el('div', { class: 'spacer' }),
      btn('Start over', { class: 'ghost', onclick: () => { st.pages = []; render(); } }),
      btn('Save PDF', { class: 'primary run', onclick: save }));
    const panel = el('div', {}, bar, el('p', { class: 'muted', text: 'Drag pages to reorder them. On a phone, press and hold a page, then drag.' }), grid);
    bindDrop(panel, add); body.replaceChildren(panel); count();
  }
  async function save() {
    const view = body.firstChild; const prog = progressView('Building your PDF…'); body.replaceChildren(prog.node);
    try {
      if (!st.pages.length) throw new UserError('There are no pages left to save.');
      const out = await PDFLib.PDFDocument.create(); const copies = new Map();
      for (const d of new Set(st.pages.map((p) => p.doc))) {
        const idx = [...new Set(st.pages.filter((p) => p.doc === d).map((p) => p.index))];
        const src = await libLoad(d); const cp = await out.copyPages(src, idx);
        copies.set(d, new Map(idx.map((i, k) => [i, cp[k]])));
      }
      for (const p of st.pages) { const pg = copies.get(p.doc).get(p.index); pg.setRotation(PDFLib.degrees((pg.getRotation().angle + p.rot) % 360)); out.addPage(pg); }
      const name = new Set(st.pages.map((p) => p.doc)).size === 1 ? baseName(st.pages[0].doc.name) + '-organized.pdf' : 'organized.pdf';
      body.replaceChildren(resultsView([{ name, blob: await saveDoc(out) }], { onReset: () => { st.pages = []; render(); } }));
    } catch (e) { body.replaceChildren(view); toast(e); }
  }
  render();
}
