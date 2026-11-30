import { SITE } from './config.js';
import { el, icon } from './core.js';
import * as T from './tools.js';
import { organize } from './organize.js';
import { editor } from './editor.js';

const TOOLS = [
  { id: 'merge', group: 'Organize', name: 'Merge PDF', icon: 'combine', blurb: 'Combine several PDFs into one, in the order you want.', mount: T.merge },
  { id: 'split', group: 'Organize', name: 'Split PDF', icon: 'scissors', blurb: 'Pull out page ranges or break a PDF into separate files.', mount: T.split },
  { id: 'organize', group: 'Organize', name: 'Organize pages', icon: 'layout-grid', blurb: 'Reorder, rotate and delete pages. Mix pages from several PDFs.', mount: organize },
  { id: 'rotate', group: 'Organize', name: 'Rotate PDF', icon: 'rotate-cw', blurb: 'Turn all pages, or just the ones you choose.', mount: T.rotate },
  { id: 'crop', group: 'Organize', name: 'Crop PDF', icon: 'crop', blurb: 'Trim margins or keep just one area of each page.', mount: T.crop },
  { id: 'edit', group: 'Edit', name: 'Edit PDF', icon: 'square-pen', blurb: 'Change existing text, and add text, images and drawings.', mount: (r) => editor(r) },
  { id: 'sign', group: 'Edit', name: 'Sign PDF', icon: 'signature', blurb: 'Draw, type or upload your signature and place it.', mount: (r) => editor(r, { startSign: true }) },
  { id: 'forms', group: 'Edit', name: 'Fill forms', icon: 'text-cursor-input', blurb: 'Complete fillable PDF forms and lock the answers.', mount: T.forms },
  { id: 'watermark', group: 'Edit', name: 'Watermark', icon: 'stamp', blurb: 'Stamp text or a logo across your pages.', mount: T.watermark },
  { id: 'numbers', group: 'Edit', name: 'Page numbers', icon: 'hash', blurb: 'Add page numbers in the position and style you pick.', mount: T.pageNumbers },
  { id: 'redact', group: 'Edit', name: 'Redact PDF', icon: 'eye-off', blurb: 'Black out sensitive content so it is gone for good.', mount: (r) => editor(r, { mode: 'redact' }) },
  { id: 'compress', group: 'Optimize', name: 'Compress PDF', icon: 'minimize-2', blurb: 'Make PDFs smaller for email and uploads.', mount: T.compress },
  { id: 'ocr', group: 'Optimize', name: 'OCR PDF', icon: 'scan-text', blurb: 'Turn scans into searchable, selectable text.', mount: T.ocr },
  { id: 'jpg-to-pdf', group: 'Convert', name: 'Image to PDF', icon: 'image-plus', blurb: 'Turn JPG, PNG and other images into a PDF.', mount: (r) => T.imagesToPdf(r) },
  { id: 'scan', group: 'Convert', name: 'Scan to PDF', icon: 'camera', blurb: 'Photograph paper pages with your phone and save a PDF.', mount: (r) => T.imagesToPdf(r, { scan: true }) },
  { id: 'pdf-to-jpg', group: 'Convert', name: 'PDF to image', icon: 'images', blurb: 'Save each page as a JPG or PNG.', mount: T.pdfToImages },
  { id: 'pdf-to-text', group: 'Convert', name: 'PDF to text', icon: 'file-text', blurb: 'Extract all the text into a plain text file.', mount: T.pdfToText },
  { id: 'protect', group: 'Security', name: 'Protect PDF', icon: 'lock', blurb: 'Add a password with AES-256 encryption.', mount: T.protect },
  { id: 'unlock', group: 'Security', name: 'Unlock PDF', icon: 'lock-open', blurb: 'Remove the password from a PDF you can open.', mount: T.unlock },
];
const GROUPS = ['Organize', 'Edit', 'Optimize', 'Convert', 'Security'];
const main = document.getElementById('main'), nav = document.getElementById('nav'), side = document.getElementById('side');

document.querySelectorAll('[data-brand]').forEach((n) => { n.textContent = SITE.name; });
for (const g of GROUPS) {
  nav.append(el('div', { class: 'nav-group', text: g }));
  for (const t of TOOLS.filter((x) => x.group === g)) nav.append(el('a', { class: 'nav-link', href: '#/' + t.id, 'data-id': t.id }, icon(t.icon, 17), el('span', { text: t.name })));
}
const closeMenu = () => document.body.classList.remove('menu-open');
document.getElementById('menu').addEventListener('click', () => document.body.classList.toggle('menu-open'));
document.getElementById('scrim').addEventListener('click', closeMenu);
// Stop the browser from opening a PDF dropped outside a drop area.
for (const ev of ['dragover', 'drop']) window.addEventListener(ev, (e) => e.preventDefault());

function home() {
  const wrap = el('div', { class: 'home' },
    el('div', { class: 'hero' }, el('h1', {}, 'Fix any PDF. ', el('mark', { text: 'Nothing leaves your device.' })), el('p', { text: SITE.tagline }),
      el('div', { class: 'hero-facts' }, ['No uploads', 'No sign-up', 'No file limits'].map((b) => el('span', {}, icon('check', 15), el('span', { text: b }))))));
  for (const g of GROUPS) {
    wrap.append(el('h2', { class: 'group-title', text: g }), el('div', { class: 'cards' }, TOOLS.filter((t) => t.group === g).map((t) =>
      el('a', { class: 'card', href: '#/' + t.id }, el('div', { class: 'card-icon' }, icon(t.icon, 22)), el('div', { class: 'card-name', text: t.name }), el('div', { class: 'card-blurb', text: t.blurb })))));
  }
  wrap.append(el('p', { class: 'foot muted', text: 'Everything runs in your browser. Your files are processed on your own device and are never sent to a server.' }));
  return wrap;
}

function route() {
  closeMenu();
  const id = location.hash.replace(/^#\/?/, '');
  const tool = TOOLS.find((t) => t.id === id);
  nav.querySelectorAll('.nav-link').forEach((a) => a.classList.toggle('on', a.dataset.id === id));
  main.replaceChildren();
  window.scrollTo(0, 0);
  if (!tool) { document.title = SITE.name; main.append(home()); return; }
  document.title = `${tool.name} · ${SITE.name}`;
  const host = el('div', { class: 'tool' + (['edit', 'sign', 'redact', 'organize'].includes(tool.id) ? ' wide' : '') },
    el('a', { class: 'back', href: '#/' }, icon('arrow-left', 16), el('span', { text: 'All tools' })),
    el('div', { class: 'tool-head' }, el('div', { class: 'card-icon' }, icon(tool.icon, 24)), el('div', {}, el('h1', { text: tool.name }), el('p', { class: 'muted', text: tool.blurb }))));
  main.append(host);
  try { tool.mount(host); } catch (e) { console.error(e); }
}
window.addEventListener('hashchange', route);
route();
