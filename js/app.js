import { SITE, HOME_URL } from './config.js';
import { el, icon, btn, download, fmtSize, getSetting, setSetting, recentList, recentDelete, recentClear, setPending, setNextTools, licensed } from './core.js';
import * as T from './tools.js';
import { organize } from './organize.js';
import { editor } from './editor.js';

const TOOLS = [
  { id: 'merge', group: 'Organize', name: 'Merge PDF', icon: 'combine', blurb: 'Combine several PDFs into one, in the order you want.', mount: T.merge },
  { id: 'split', group: 'Organize', name: 'Split PDF', icon: 'scissors', blurb: 'Pull out page ranges or break a PDF into separate files.', mount: T.split },
  { id: 'organize', group: 'Organize', name: 'Organize pages', icon: 'layout-grid', blurb: 'Reorder, rotate, duplicate and delete pages. Add blank pages.', mount: organize },
  { id: 'rotate', group: 'Organize', name: 'Rotate PDF', icon: 'rotate-cw', blurb: 'Turn all pages, or just the ones you choose.', mount: T.rotate },
  { id: 'crop', group: 'Organize', name: 'Crop PDF', icon: 'crop', blurb: 'Trim margins or keep just one area of each page.', mount: T.crop },
  { id: 'edit', group: 'Edit', name: 'Edit PDF', icon: 'square-pen', blurb: 'Change existing text, add notes, highlights, shapes and images.', mount: (r) => editor(r) },
  { id: 'sign', group: 'Edit', name: 'Sign PDF', icon: 'signature', blurb: 'Draw, type or upload your signature and place it.', mount: (r) => editor(r, { startSign: true }) },
  { id: 'forms', group: 'Edit', name: 'Fill and sign', icon: 'text-cursor-input', blurb: 'Type into form fields on the page, tick boxes, add dates and sign.', mount: (r) => editor(r, { mode: 'fill' }) },
  { id: 'watermark', group: 'Edit', name: 'Watermark', icon: 'stamp', blurb: 'Stamp text or a logo across your pages.', mount: T.watermark },
  { id: 'numbers', group: 'Edit', name: 'Page numbers', icon: 'hash', blurb: 'Add page numbers in the position and style you pick.', mount: T.pageNumbers },
  { id: 'header-footer', group: 'Edit', name: 'Header and footer', icon: 'panel-top', blurb: 'Add text, dates and page counts to the top or bottom of pages.', mount: T.headerFooter },
  { id: 'redact', group: 'Edit', name: 'Redact PDF', icon: 'eye-off', blurb: 'Black out sensitive content so it is gone for good.', mount: (r) => editor(r, { mode: 'redact' }) },
  { id: 'compress', group: 'Optimize', name: 'Compress PDF', icon: 'minimize-2', blurb: 'Make PDFs smaller for email and uploads.', mount: T.compress },
  { id: 'ocr', group: 'Optimize', name: 'OCR PDF', icon: 'scan-text', blurb: 'Turn scans into searchable, selectable text.', mount: T.ocr },
  { id: 'flatten', group: 'Optimize', name: 'Flatten PDF', icon: 'layers', blurb: 'Lock form answers, or turn pages into uneditable images.', mount: T.flatten },
  { id: 'jpg-to-pdf', group: 'Convert', name: 'Image to PDF', icon: 'image-plus', blurb: 'Turn JPG, PNG and other images into a PDF.', mount: (r) => T.imagesToPdf(r) },
  { id: 'scan', group: 'Convert', name: 'Scan to PDF', icon: 'camera', blurb: 'Photograph paper pages with your phone and save a PDF.', mount: (r) => T.imagesToPdf(r, { scan: true }) },
  { id: 'pdf-to-jpg', group: 'Convert', name: 'PDF to image', icon: 'images', blurb: 'Save each page as a JPG or PNG.', mount: T.pdfToImages },
  { id: 'pdf-to-text', group: 'Convert', name: 'PDF to text', icon: 'file-text', blurb: 'Extract all the text into a plain text file.', mount: T.pdfToText },
  { id: 'protect', group: 'Security', name: 'Protect PDF', icon: 'lock', blurb: 'Add a password with AES-256 encryption.', mount: T.protect },
  { id: 'metadata', group: 'Security', name: 'Remove metadata', icon: 'file-x', blurb: 'Strip author, software, dates and other hidden details.', mount: T.metadata },
  { id: 'unlock', group: 'Security', name: 'Unlock PDF', icon: 'lock-open', blurb: 'Remove the password from a PDF you can open.', mount: T.unlock },
];
const GROUPS = ['Organize', 'Edit', 'Optimize', 'Convert', 'Security'];
setNextTools(TOOLS.filter((t) => !['jpg-to-pdf', 'scan'].includes(t.id)).map((t) => ({ id: t.id, name: t.name })));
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
  const recentHost = el('div'); wrap.append(recentHost); renderRecent(recentHost);
  for (const g of GROUPS) {
    wrap.append(el('h2', { class: 'group-title', text: g }), el('div', { class: 'cards' }, TOOLS.filter((t) => t.group === g).map((t) =>
      el('a', { class: 'card', href: '#/' + t.id }, el('div', { class: 'card-icon' }, icon(t.icon, 22)), el('div', { class: 'card-name', text: t.name }), el('div', { class: 'card-blurb', text: t.blurb })))));
  }
  const toggle = (key, def, label, after) => { const c = el('input', { type: 'checkbox', checked: getSetting(key, def), onchange: () => { setSetting(key, c.checked); after?.(c.checked); } }); return el('label', { class: 'check' }, c, el('span', { text: label })); };
  wrap.append(el('h2', { class: 'group-title', text: 'Settings' }), el('div', { class: 'settings' },
    toggle('recent', true, 'Keep my recent files in this browser so I can download them again', async (on) => { if (!on) await recentClear(); renderRecent(recentHost); }),
    toggle('clean', false, 'Remove author, software and date details from every file I save')),
    el('p', { class: 'foot muted', text: 'Everything runs in your browser. Your files are processed on your own device and are never sent to a server. Recent files and settings are stored only in this browser.' }));
  return wrap;
}

const ago = (t) => { const m = Math.round((Date.now() - t) / 60000); if (m < 1) return 'just now'; if (m < 60) return m + ' min ago'; const h = Math.round(m / 60); if (h < 24) return h + ' h ago'; const d = Math.round(h / 24); return d + (d === 1 ? ' day ago' : ' days ago'); };
async function renderRecent(host) {
  const items = getSetting('recent', true) ? await recentList() : [];
  if (!items.length) { host.replaceChildren(); return; }
  host.replaceChildren(
    el('div', { class: 'group-head' }, el('h2', { class: 'group-title', text: 'Recent files' }),
      el('button', { type: 'button', class: 'linkbtn', text: 'Clear all', onclick: async () => { await recentClear(); renderRecent(host); } })),
    el('div', { class: 'recent' }, items.map((r) => {
      const tool = TOOLS.find((t) => t.id === r.tool); const isPdf = /\.pdf$/i.test(r.name);
      return el('div', { class: 'recent-row' }, el('div', { class: 'result-icon' }, icon(tool ? tool.icon : 'file', 20)),
        el('div', { class: 'result-meta' }, el('div', { class: 'result-name', text: r.name }), el('div', { class: 'muted', text: [tool?.name, fmtSize(r.size), ago(r.when)].filter(Boolean).join(', ') })),
        el('div', { class: 'recent-actions' },
          btn('Download', { class: 'ghost', icon: 'download', onclick: () => download(r.blob, r.name) }),
          isPdf ? btn('Edit', { class: 'ghost', icon: 'square-pen', title: 'Open in Edit PDF', onclick: () => { setPending(new File([r.blob], r.name, { type: 'application/pdf' })); location.hash = '#/edit'; } }) : null,
          btn('', { class: 'icon ghost danger', icon: 'trash-2', title: 'Remove from recent files', onclick: async () => { await recentDelete(r.id); renderRecent(host); } })));
    })));
}

function route() {
  closeMenu();
  if (!licensed()) {
    document.title = 'Unlicensed copy';
    main.replaceChildren(el('div', { class: 'tool' }, el('div', { class: 'panel unlicensed' }, el('h1', { text: 'This is an unlicensed copy' }),
      el('p', { class: 'muted', text: 'This site is running a copy of PDF Tools without permission from its owner. The original, free version is here:' }),
      el('p', {}, el('a', { class: 'btn primary', href: HOME_URL, text: HOME_URL.replace('https://', '') })))));
    return;
  }
  const id = location.hash.replace(/^#\/?/, '');
  const tool = TOOLS.find((t) => t.id === id);
  nav.querySelectorAll('.nav-link').forEach((a) => a.classList.toggle('on', a.dataset.id === id));
  main.replaceChildren();
  window.scrollTo(0, 0);
  if (!tool) { document.title = SITE.name; main.append(home()); return; }
  document.title = `${tool.name} · ${SITE.name}`;
  const host = el('div', { class: 'tool' + (['edit', 'sign', 'forms', 'redact', 'organize'].includes(tool.id) ? ' wide' : '') },
    el('a', { class: 'back', href: '#/' }, icon('arrow-left', 16), el('span', { text: 'All tools' })),
    el('div', { class: 'tool-head' }, el('div', { class: 'card-icon' }, icon(tool.icon, 24)), el('div', {}, el('h1', { text: tool.name }), el('p', { class: 'muted', text: tool.blurb }))));
  main.append(host);
  try { tool.mount(host); } catch (e) { console.error(e); }
}
window.addEventListener('hashchange', route);
route();

// Offline support. Only on a real site over HTTPS (or localhost while developing).
if (licensed() && 'serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
