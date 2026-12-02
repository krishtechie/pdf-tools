// Adobe dynamic forms (XFA): the kind that shows "Please wait..." in most apps. Many government forms are built this way.
// The form's real pages are drawn as live HTML fields by the PDF engine, can be filled in, and are saved back into the same file.
import { el, icon, btn, toast, pdfjs, download, baseName, recentAdd } from './core.js';

let cssLoaded;
const loadCss = () => cssLoaded || (cssLoaded = new Promise((done) => { const l = el('link', { rel: 'stylesheet', href: 'style/xfa.css' }); l.onload = l.onerror = done; document.head.append(l); }));

export async function xfaView(body, f, { again, toolId = 'forms' } = {}) {
  const lib = await pdfjs(), doc = f.xfa; await loadCss();
  const pages = []; let scale = 1, maxW = 612;
  const stage = el('div', { class: 'xfa-stage' });
  const fit = () => Math.max(0.3, Math.min(1.6, (stage.clientWidth - 18) / maxW));
  const label = el('button', { type: 'button', class: 'zoom-label', title: 'Fit the page to the screen', onclick: () => zoomTo(fit()) });
  const layout = () => { label.textContent = Math.round(scale * 100) + '%'; for (const p of pages) { p.wrap.style.width = p.w * scale + 'px'; p.wrap.style.height = p.h * scale + 'px'; p.layer.style.transform = `scale(${scale})`; } };
  function zoomTo(s) { scale = Math.max(0.3, Math.min(4, s)); layout(); }
  const save = async () => {
    try {
      const bytes = await doc.saveDocument(); const name = baseName(f.name) + '-filled.pdf', blob = new Blob([bytes], { type: 'application/pdf' });
      await recentAdd(name, blob, toolId, f); download(blob, name); window.dispatchEvent(new CustomEvent('pdfmoosie:used'));
      toast('Saved. Your answers are stored inside the form, ready to open in Adobe Acrobat Reader.', 'ok');
    } catch (e) { console.error(e); toast('This form could not be saved here. Please fill it in with Adobe Acrobat Reader.', 'error'); }
  };
  const print = () => {
    const before = scale; zoomTo(96 / 72); document.body.classList.add('xfa-print');
    const done = () => { document.body.classList.remove('xfa-print'); zoomTo(before); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done); setTimeout(() => window.print(), 60);
  };
  const bar = el('div', { class: 'toolbar xfa-bar' }, el('span', { class: 'xfa-kind' }, icon('file-text', 18), el('span', { text: 'Adobe dynamic form' })), el('div', { class: 'spacer' }),
    again ? btn('', { class: 'icon ghost', icon: 'file-plus', title: 'Open another file', onclick: again }) : null,
    btn('', { class: 'icon ghost', icon: 'zoom-out', title: 'Zoom out', onclick: () => zoomTo(scale / 1.2) }), label, btn('', { class: 'icon ghost', icon: 'zoom-in', title: 'Zoom in', onclick: () => zoomTo(scale * 1.2) }),
    btn('', { class: 'icon ghost xfa-printbtn', icon: 'printer', title: 'Print, or save as an ordinary PDF', onclick: print }), btn('Save form', { class: 'primary run', onclick: save }));
  const note = el('div', { class: 'notice info xfa-note' }, el('p', { text: 'This is an Adobe dynamic form, the kind many apps show as "Please wait...". You can read it and fill it in here, then save it.' }),
    el('p', { class: 'muted', text: 'Buttons inside the form that run Adobe scripts, such as Validate, do not work here. If the form must be validated, finish that step in Adobe Acrobat Reader. To use the other tools on it, print it and choose Save as PDF.' }));
  body.replaceChildren(bar, note, stage);
  // Links inside the form open in a new tab; the form itself never navigates this page.
  const linkService = { addLinkAttributes(a, url) { a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer nofollow'; }, getDestinationHash: () => '#', getAnchorUrl: () => '#', externalLinkEnabled: true };
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n), vp = page.getViewport({ scale: 1 }), layer = el('div', { class: 'xfaLayer' }), wrap = el('div', { class: 'xfa-page', 'aria-label': `Page ${n}` }, layer);
    maxW = Math.max(maxW, vp.width); pages.push({ wrap, layer, w: vp.width, h: vp.height }); stage.append(wrap);
    const xfaHtml = await page.getXfa(); if (!xfaHtml) continue;
    lib.XfaLayer.render({ viewport: vp.clone({ dontFlip: true }), div: layer, xfaHtml, annotationStorage: doc.annotationStorage, linkService, intent: 'display' });
  }
  scale = fit(); layout();
  // Two fingers zoom the form, the same as in the editor.
  let p0 = null; const gap = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  stage.addEventListener('touchstart', (e) => { if (e.touches.length === 2) { p0 = { d: gap(e.touches), s: scale }; e.preventDefault(); } }, { passive: false });
  stage.addEventListener('touchmove', (e) => { if (p0 && e.touches.length === 2) { e.preventDefault(); zoomTo(p0.s * gap(e.touches) / p0.d); } }, { passive: false });
  ['touchend', 'touchcancel'].forEach((ev) => stage.addEventListener(ev, (e) => { if (e.touches.length < 2) p0 = null; }));
}
