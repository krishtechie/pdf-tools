// Organize pages: reorder by dragging, rotate, delete, and combine pages from several PDFs.
import { setUnsaved, PDFLib, UserError, el, btn, icon, toast, rememberPdf, forgetPdf, dropzone, bindDrop, readPdf, libLoad, saveDoc, renderPage, progressView, resultsView, baseName, XFA_ONLY } from './core.js';

export function organize(root) {
  const st = { pages: [] };
  const body = el('div', { class: 'tool-body' });
  root.append(body);
  // The pages as they were when the first file was opened; anything different is work that leaving would lose.
  const plan = () => st.pages.map((p) => [p.blank ? '-' : p.doc.name, p.index, p.rot].join()).join('|'); let base = ''; setUnsaved(() => body.isConnected && !!body.querySelector('.pg-grid') && plan() !== base);
  const picker = el('input', { type: 'file', accept: 'application/pdf,.pdf', multiple: true, hidden: true, onchange: () => { const f = [...picker.files]; picker.value = ''; add(f); } });
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { io.unobserve(e.target); const p = e.target._page; if (p.blank) continue; renderPage(p.doc.pdf, p.index + 1, { width: 220 }).then((r) => { p.canvas = r.canvas; e.target.querySelector('.pg-thumb').replaceChildren(r.canvas); spin(p); }).catch(() => {}); }
  }, { rootMargin: '400px' });
  const spin = (p) => { if (p.canvas) p.canvas.style.transform = `rotate(${p.rot}deg)`; };

  async function add(files) {
    const prog = progressView('Reading…'), first = !st.pages.length; body.replaceChildren(prog.node);
    try { for (const f of files) { const d = await readPdf(f); if (d.xfa) throw new UserError(XFA_ONLY(d.name)); for (let i = 0; i < d.pages; i++) st.pages.push({ doc: d, index: i, rot: 0 }); rememberPdf(f); } } catch (e) { forgetPdf(); toast(e); }
    if (first) base = plan(); render();
  }
  function card(p) {
    const node = el('div', { class: 'pg-card' },
      el('div', { class: 'pg-thumb' }, p.blank ? el('div', { class: 'pg-blank', text: 'Blank' }) : null),
      el('div', { class: 'pg-label', text: p.blank ? 'Blank page' : `${p.index + 1}`, title: p.blank ? '' : p.doc.name }),
      el('div', { class: 'pg-actions' },
        btn('', { class: 'icon ghost', icon: 'copy', iconSize: 16, title: 'Duplicate page', onclick: () => { const c = { ...p, canvas: null }; st.pages.splice(st.pages.indexOf(p) + 1, 0, c); node.after(card(c)); count(); } }),
        btn('', { class: 'icon ghost', icon: 'rotate-cw', iconSize: 16, title: 'Rotate page', onclick: () => { p.rot = (p.rot + 90) % 360; spin(p); } }),
        btn('', { class: 'icon ghost danger', icon: 'trash-2', iconSize: 16, title: 'Delete page', onclick: () => { st.pages.splice(st.pages.indexOf(p), 1); node.remove(); count(); if (!st.pages.length) { forgetPdf(); render(); } } })));
    node._page = p; io.observe(node); return node;
  }
  let counter;
  const count = () => { if (counter) counter.textContent = `${st.pages.length} page${st.pages.length === 1 ? '' : 's'}`; };
  function render() {
    if (!st.pages.length) { body.replaceChildren(dropzone({ accept: 'application/pdf,.pdf', multiple: true, onFiles: add, label: 'Select PDFs' })); return; }
    const grid = gridNode = el('div', { class: 'pg-grid' }, st.pages.map(card));
    window.Sortable.create(grid, { animation: 150, delay: 120, delayOnTouchOnly: true, filter: '.btn', preventOnFilter: false, onEnd: () => { st.pages = [...grid.children].map((n) => n._page); } });
    counter = el('span', { class: 'muted' });
    const bar = el('div', { class: 'toolbar' }, picker,
      btn('Add PDFs', { class: 'ghost', icon: 'plus', onclick: () => picker.click() }),
      btn('Blank page', { class: 'ghost', icon: 'file-plus', title: 'Add a blank page at the end, then drag it into place', onclick: addBlank }),
      btn('Rotate all', { class: 'ghost', icon: 'rotate-cw', onclick: () => st.pages.forEach((p) => { p.rot = (p.rot + 90) % 360; spin(p); }) }),
      counter, el('div', { class: 'tb-end tb-acts' },
        btn('Start over', { class: 'ghost', onclick: () => { st.pages = []; forgetPdf(); render(); } }),
        btn('Save PDF', { class: 'primary run', onclick: save })));
    const panel = el('div', {}, bar, el('p', { class: 'muted', text: 'Drag pages to reorder them. On a phone, press and hold a page, then drag.' }), grid);
    bindDrop(panel, add); body.replaceChildren(panel); count();
  }
  let gridNode;
  async function addBlank() {
    const ref = st.pages.find((p) => !p.blank); let w = 595.28, h = 841.89;
    if (ref) { const pg = await ref.doc.pdf.getPage(ref.index + 1); const v = pg.getViewport({ scale: 1 }); w = v.width; h = v.height; }
    const b = { blank: true, w, h, rot: 0 }; st.pages.push(b); const c = card(b); gridNode.append(c); count(); c.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
  async function save() {
    const view = body.firstChild; const prog = progressView('Building your PDF…'); body.replaceChildren(prog.node);
    try {
      if (!st.pages.length) throw new UserError('There are no pages left to save.');
      const out = await PDFLib.PDFDocument.create(); const copies = new Map(), sources = new Map(), used = new Set();
      const real = st.pages.filter((p) => !p.blank);
      for (const d of new Set(real.map((p) => p.doc))) {
        const idx = [...new Set(real.filter((p) => p.doc === d).map((p) => p.index))];
        const src = await libLoad(d); sources.set(d, src); const cp = await out.copyPages(src, idx);
        copies.set(d, new Map(idx.map((i, k) => [i, cp[k]])));
      }
      for (const p of st.pages) {
        if (p.blank) { out.addPage([p.w, p.h]); continue; }
        let pg = copies.get(p.doc).get(p.index);
        if (used.has(pg)) [pg] = await out.copyPages(sources.get(p.doc), [p.index]); // a duplicated page needs its own copy
        used.add(pg); pg.setRotation(PDFLib.degrees((pg.getRotation().angle + p.rot) % 360)); out.addPage(pg);
      }
      const docs = new Set(real.map((p) => p.doc));
      const name = docs.size === 1 ? baseName([...docs][0].name) + '-organized.pdf' : 'organized.pdf';
      body.replaceChildren(resultsView([{ name, blob: await saveDoc(out) }], { onReset: () => { st.pages = []; forgetPdf(); render(); } }));
    } catch (e) { body.replaceChildren(view); toast(e); }
  }
  render();
}
