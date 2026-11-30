import { SITE, HOME_URL } from './config.js';
import { el, icon, btn, download, fmtSize, getSetting, setSetting, recentList, recentDelete, recentClear, setPending, setNextTools, licensed, themeButton, select, langButton, segmented, setLanguage, LANGUAGES, lang, t } from './core.js';
import * as T from './tools.js';
import { organize } from './organize.js';
import { editor } from './editor.js';
import { reader } from './reader.js';
import { initAccount, accountLink, authButtons, loginPage, signupPage, forgotPage, resetPage, verifyPage, accountPage, adminPage } from './account.js';
import { privacyPage, termsPage } from './pages.js';

const TOOLS = [
  { id: 'read', group: 'Read', name: 'Read PDF', icon: 'book-open', blurb: 'A clean reader with search, thumbnails, bookmarks, night mode and print.', mount: reader },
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
// Pages that are not tools: accounts and the legal pages.
const PAGES = { login: ['Sign in', loginPage, 'user'], signup: ['Create your account', signupPage, 'user'], forgot: ['Forgot password', forgotPage, 'key-round'], reset: ['Choose a new password', resetPage, 'key-round'], verify: ['Confirming your email', verifyPage, 'check'],
  account: ['My account', accountPage, 'user'], settings: ['Settings', settingsPage, 'settings'], admin: ['Manage accounts', adminPage, 'users'], privacy: ['Privacy policy', privacyPage, 'shield-check'], terms: ['Terms of use', termsPage, 'file-text'] };
const GROUPS = ['Read', 'Organize', 'Edit', 'Optimize', 'Convert', 'Security'];
setNextTools(TOOLS.filter((t) => !['jpg-to-pdf', 'scan'].includes(t.id)).map((t) => ({ id: t.id, name: t.name })));
const main = document.getElementById('main'), nav = document.getElementById('nav'), side = document.getElementById('side');

for (const g of GROUPS) {
  nav.append(el('div', { class: 'nav-group', text: g }));
  for (const t of TOOLS.filter((x) => x.group === g)) nav.append(el('a', { class: 'nav-link', href: '#/' + t.id, 'data-id': t.id }, icon(t.icon, 17), el('span', { text: t.name })));
}
const closeMenu = () => document.body.classList.remove('menu-open');
document.getElementById('menu').addEventListener('click', () => document.body.classList.toggle('menu-open'));
document.getElementById('scrim').addEventListener('click', closeMenu);
// Stop the browser from opening a PDF dropped outside a drop area.
for (const ev of ['dragover', 'drop']) window.addEventListener(ev, (e) => e.preventDefault());

const scrollTo = (id) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
const openInEditor = (file) => { if (!file) return; setPending(file); location.hash = '#/edit'; };

// Moosie as a 3D die-cut standee: stacked copies of the artwork give it thickness, and the leaf,
// sparks and labels sit at different depths so everything shifts as it turns toward the pointer.
function moosieStage() {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const moose = el('div', { class: 'moose' });
  for (let i = 9; i >= 0; i--) { const img = el('img', { src: 'assets/brand/moosie.webp', alt: '', draggable: false, class: i ? 'edge' : '' }); img.style.transform = `translateZ(${-i * 2.4}px)`; moose.append(img); }
  const chip = (cls, ic, text) => el('div', { class: 'chip ' + cls }, icon(ic, 18), el('span', { text }));
  const bubble = el('div', { class: 'bubble', text: "Hi, I'm Moosie!" });
  const standee = el('div', { class: 'standee' }, el('div', { class: 'floor' }),
    el('div', { class: 'leaf3d' }, el('img', { src: 'assets/brand/leaf.webp', alt: '', draggable: false })), moose,
    el('div', { class: 'spark3d' }, el('img', { src: 'assets/brand/sparks.webp', alt: '', draggable: false })),
    chip('c1', 'signature', 'Signed in seconds'), chip('c2', 'shield-check', 'Nothing uploaded'), chip('c3', 'combine', '3 files merged'), bubble);
  const stage = el('div', { class: 'stage3d', role: 'img', 'aria-label': 'Moosie the moose holding a PDF. Drag to turn him, or drop a PDF on him to edit it.' },
    el('div', { class: 'float' }, standee), el('div', { class: 'stage-hint', text: 'Drag to spin Moosie, or drop a PDF on him' }));
  const tips = ['Drop a PDF on me to edit it.', 'Your files never leave your device.', 'I can sign in five handwriting styles.', 'I work offline too, eh.', "Hi, I'm Moosie!"]; let tip = 0, hideTip;
  const say = (text) => { bubble.textContent = text; bubble.classList.add('show'); clearTimeout(hideTip); hideTip = setTimeout(() => bubble.classList.remove('show'), 3200); };
  let tx = 0, ty = 0, cx = 0, cy = 0, idle = true, wake, drag = null;
  const rest = () => { clearTimeout(wake); wake = setTimeout(() => { idle = true; }, 2200); };
  const frame = (t) => {
    if (!stage.isConnected) return;
    if (idle && !reduce) { tx = Math.sin(t / 1700) * 10; ty = Math.sin(t / 2300) * 3; }
    cx += (tx - cx) * 0.09; cy += (ty - cy) * 0.09; standee.style.transform = `rotateX(${cy.toFixed(2)}deg) rotateY(${cx.toFixed(2)}deg)`;
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  const look = (e) => { if (drag || reduce) return; const r = stage.getBoundingClientRect(); idle = false; tx = Math.max(-1, Math.min(1, (e.clientX - r.left - r.width / 2) / (r.width / 2))) * 22; ty = -Math.max(-1, Math.min(1, (e.clientY - r.top - r.height / 2) / (r.height / 2))) * 9; rest(); };
  stage.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, base: cx, moved: false }; idle = false; clearTimeout(wake); stage.classList.add('dragging'); stage.setPointerCapture(e.pointerId); });
  stage.addEventListener('pointermove', (e) => { if (!drag) return; const dx = e.clientX - drag.x; if (Math.abs(dx) > 4) drag.moved = true; tx = Math.max(-70, Math.min(70, drag.base + dx * 0.45)); ty = 0; });
  const release = () => { if (!drag) return; const moved = drag.moved; drag = null; stage.classList.remove('dragging'); tx = 0; ty = 0; rest(); if (!moved) { moose.classList.remove('hop'); void moose.offsetWidth; moose.classList.add('hop'); say(tips[tip++ % tips.length]); } };
  stage.addEventListener('pointerup', release); stage.addEventListener('pointercancel', release);
  stage.addEventListener('dragover', (e) => { e.preventDefault(); stage.classList.add('dropping'); });
  stage.addEventListener('dragleave', () => stage.classList.remove('dropping'));
  stage.addEventListener('drop', (e) => { e.preventDefault(); stage.classList.remove('dropping'); const f = [...(e.dataTransfer?.files || [])].find((x) => /pdf$/i.test(x.type) || /\.pdf$/i.test(x.name)); if (f) openInEditor(f); else say('That is not a PDF. Try another file.'); });
  setTimeout(() => { if (stage.isConnected) say("Hi, I'm Moosie!"); }, 900);
  return { stage, look };
}

// Settings: appearance, language and the two privacy switches. Kept on this device.
function settingsPage(root) {
  const T = window.PDFMoosieTheme; const theme = segmented([['auto', 'Match my device', 'monitor'], ['light', 'Light', 'sun'], ['dark', 'Dark', 'moon']], T.choice(), (v) => T.set(v), 'Appearance'); window.addEventListener('pdfmoosie:theme', () => theme.set(T.choice()));
  const toggle = (key, def, label, hint, after) => { const c = el('input', { type: 'checkbox', checked: getSetting(key, def), onchange: () => { setSetting(key, c.checked); after?.(c.checked); } }); return el('label', { class: 'check set-row' }, c, el('span', {}, el('strong', { text: label }), el('span', { class: 'muted', text: hint }))); };
  root.append(el('div', { class: 'tool-body' }, el('section', { class: 'panel set-card' },
    el('div', { class: 'set-line' }, el('div', {}, el('strong', { text: 'Appearance' }), el('span', { class: 'muted', text: 'Light, dark, or whatever your device is set to.' })), theme),
    el('div', { class: 'set-line' }, el('div', {}, el('strong', { text: 'Language' }), el('span', { class: 'muted', text: 'The page reloads in the language you pick.' })), segmented(LANGUAGES.map(([v, n]) => [v, n, null, true]).map(([v, n]) => [v, v.toUpperCase(), null]), lang(), (v) => setLanguage(v), 'Language')),
    toggle('recent', true, 'Keep my recent files in this browser', 'Turning this off also clears the list.', async (on) => { if (!on) await recentClear(); }),
    toggle('clean', false, 'Remove author, software and date details from every file I save', 'Useful before sharing a document outside your organisation.'),
    el('p', { class: 'muted set-note', text: 'These settings are kept on this device. Signed-in accounts also carry the two switches to other devices.' }))));
}

function home() {
  const { stage, look } = moosieStage();
  const pick = el('input', { type: 'file', accept: 'application/pdf,.pdf', hidden: true, onchange: () => openInEditor(pick.files[0]) });
  const readPick = el('input', { type: 'file', accept: 'application/pdf,.pdf', hidden: true, onchange: () => { if (readPick.files[0]) { setPending(readPick.files[0]); location.hash = '#/read'; } } });
  const navBtn = (label, id) => el('a', { href: '#/', text: label, onclick: (e) => { e.preventDefault(); scrollTo(id); } });
  const logo = (src) => el('a', { class: 'brand', href: '#/', 'aria-label': SITE.name + ' home' }, el('img', { src, alt: SITE.name }));
  const hero = el('section', { class: 'hero', onpointermove: look }, el('div', { class: 'wrap' },
    el('div', { class: 'hero-copy' },
      el('h1', {}, 'Every PDF job, ', el('em', { text: 'handled by Moosie.' })),
      el('p', { class: 'lede', text: SITE.tagline }),
      el('div', { class: 'hero-cta' }, pick, readPick, btn('Edit a PDF', { class: 'primary xl', icon: 'upload', iconSize: 20, onclick: () => pick.click() }), btn('Read a PDF', { class: 'navy xl', icon: 'book-open', iconSize: 20, onclick: () => readPick.click() })),
      el('div', { class: 'hero-facts' }, ['No uploads', 'No sign-up', 'No file limits'].map((b) => el('span', {}, icon('check', 16), el('span', { text: b }))))),
    stage));
  const recentHost = el('div', { class: 'wrap' }); renderRecent(recentHost);
  const tools = el('section', { class: 'section', id: 'tools' }, el('div', { class: 'wrap' }, el('h2', { class: 'big', text: 'Pick a tool' }), el('p', { class: 'sub', text: 'Every tool is free and runs on your own device.' }),
    GROUPS.map((g) => [el('h3', { class: 'group-title', text: g }), el('div', { class: 'cards' }, TOOLS.filter((t) => t.group === g).map((t) =>
      el('a', { class: 'card', href: '#/' + t.id }, el('div', { class: 'card-icon' }, icon(t.icon, 22)), el('div', {}, el('div', { class: 'card-name', text: t.name }), el('div', { class: 'card-blurb', text: t.blurb })))))])));
  const why = el('section', { class: 'section tint', id: 'why' }, el('div', { class: 'wrap' }, el('h2', { class: 'big', text: 'Why people trust Moosie with their files' }),
    el('div', { class: 'why' }, [['shield-check', 'Your files stay with you', 'Moosie does the work inside your browser. Your PDFs are not uploaded unless you choose to save one to your account.'],
      ['check', 'Free, with no account', 'No sign-up, no trial that runs out, no page limits. Open a tool and get on with it.'],
      ['download', 'Works without internet', 'After your first visit the tools keep working offline, and you can install PDFMoosie like an app.']].map(([ic, h, p]) => el('div', {}, el('div', { class: 'card-icon' }, icon(ic, 26)), el('h3', { text: h }), el('p', { text: p }))))));
  const how = el('section', { class: 'section', id: 'how' }, el('div', { class: 'wrap' }, el('h2', { class: 'big', text: 'Three steps, start to finish' }),
    el('div', { class: 'steps' }, [['Pick a tool', 'Merge, sign, compress, edit: choose what you need.'], ['Add your PDF', 'Drop it in, or tap to choose a file from your device.'], ['Download the result', 'Save it, or pass it straight to another tool.']].map(([h, p]) => el('div', {}, el('h3', { text: h }), el('p', { text: p }))))));
  const faq = el('section', { class: 'section tint', id: 'faq' }, el('div', { class: 'wrap' }, el('h2', { class: 'big', text: 'Good questions' }),
    el('div', { class: 'faq' }, [['Is it really private?', 'Yes. The tools run in your browser, so your files are opened and changed on your own device. A file only reaches our server if you choose to save it to your account. There are no ads or trackers.'],
      ['Do I need to pay or sign up?', 'No. Every tool is free to use without an account. A free account is optional: it lets you save finished files for 30 days and keeps your signatures and settings on every device.'],
      ['Does it work on my phone?', 'Yes. PDFMoosie works in modern browsers on phones, tablets and computers. Very large files depend on how much memory your device has.'],
      ['What can it not do?', 'It does not convert PDFs to Word, Excel or PowerPoint, and it cannot send a document to someone else for signing. Editing existing text keeps the original font and works one line at a time.'],
      ['Where are my recent files kept?', 'Only in this browser, on this device. You can clear them or turn the list off in Settings.']].map(([q, a]) => el('details', {}, el('summary', { text: q }), el('p', { text: a }))))));
  // Phone menu: the section links, account buttons and settings in one sheet under the header.
  const menu = el('div', { class: 'site-menu', hidden: true }, el('div', { class: 'wrap' },
    [['Tools', 'tools'], ['Why Moosie', 'why'], ['How it works', 'how'], ['Questions', 'faq']].map(([label, id]) => el('a', { href: '#/', text: label, onclick: (e) => { e.preventDefault(); shut(); scrollTo(id); } })),
    el('a', { href: '#/settings', text: 'Settings' }), el('div', { class: 'menu-row' }, el('span', { text: 'Language' }), langButton()), el('div', { class: 'menu-row' }, el('span', { text: 'Appearance' }), themeButton()),
    el('a', { class: 'btn primary big', href: '#/signup', text: 'Create a free account' })));
  const menuBtn = el('button', { type: 'button', class: 'menu-btn', 'aria-label': 'Menu', 'aria-expanded': 'false', onclick: () => { menu.hidden = !menu.hidden; menuBtn.setAttribute('aria-expanded', String(!menu.hidden)); } }, icon('menu', 24));
  const shut = () => { menu.hidden = true; menuBtn.setAttribute('aria-expanded', 'false'); };
  const foot = el('footer', { class: 'sitefoot' }, el('div', { class: 'wrap' },
    el('div', {}, el('img', { src: 'assets/brand/logo-dark.webp', alt: SITE.name }), el('p', { text: 'Friendly PDF tools that keep your files on your own device. Made in Canada.' })),
    el('div', {}, el('h4', { text: 'Popular tools' }), ['read', 'edit', 'sign', 'forms', 'merge', 'compress'].map((id) => { const t = TOOLS.find((x) => x.id === id); return el('a', { href: '#/' + id, text: t.name }); })),
    el('div', {}, el('h4', { text: 'PDFMoosie' }), el('a', { href: '#/settings', text: 'Settings' }), el('a', { href: '#/account', text: 'My account' }), el('a', { href: '#/privacy', text: 'Privacy' }), el('a', { href: '#/terms', text: 'Terms' })),
    el('div', { class: 'fine' }, el('span', { text: '© 2026 PDFMoosie. All rights reserved. Files are processed on your own device unless you save one to your account.' }), el('span', { class: 'fine-links' }, langButton(), themeButton()))));
  return el('div', { class: 'home' },
    el('header', { class: 'sitebar' }, el('div', { class: 'wrap' }, logo('assets/brand/logo.webp'), el('nav', { class: 'sitenav', 'aria-label': 'Sections' }, navBtn('Tools', 'tools'), navBtn('Why Moosie', 'why'), navBtn('How it works', 'how'), navBtn('Questions', 'faq')),
      langButton('site-lang'), themeButton('site-theme'), authButtons(), menuBtn), menu),
    hero, recentHost, tools, why, how, faq, foot);
}

const ago = (t) => { const m = Math.round((Date.now() - t) / 60000); if (m < 1) return 'just now'; if (m < 60) return m + ' min ago'; const h = Math.round(m / 60); if (h < 24) return h + ' h ago'; const d = Math.round(h / 24); return d + (d === 1 ? ' day ago' : ' days ago'); };
async function renderRecent(host) {
  const items = getSetting('recent', true) ? await recentList() : [];
  if (!items.length) { host.replaceChildren(); host.style.padding = ''; return; }
  host.style.padding = '34px 28px 0';
  host.replaceChildren(
    el('div', { class: 'group-head' }, el('h2', { class: 'group-title', text: 'Recent files' }),
      el('button', { type: 'button', class: 'linkbtn', text: 'Clear all', onclick: async () => { await recentClear(); renderRecent(host); } })),
    el('div', { class: 'recent' }, (host.dataset.all ? items : items.slice(0, 4)).map((r) => {
      const tool = TOOLS.find((t) => t.id === r.tool); const isPdf = /\.pdf$/i.test(r.name);
      return el('div', { class: 'recent-row' }, el('div', { class: 'result-icon' }, icon(tool ? tool.icon : 'file', 20)),
        el('div', { class: 'result-meta' }, el('div', { class: 'result-name', text: r.name }), el('div', { class: 'muted', text: [tool?.name, fmtSize(r.size), ago(r.when)].filter(Boolean).join(', ') })),
        el('div', { class: 'recent-actions' },
          btn('Download', { class: 'ghost', icon: 'download', onclick: () => download(r.blob, r.name) }),
          isPdf ? btn('Edit', { class: 'ghost', icon: 'square-pen', title: 'Open in Edit PDF', onclick: () => { setPending(new File([r.blob], r.name, { type: 'application/pdf' })); location.hash = '#/edit'; } }) : null,
          btn('', { class: 'icon ghost danger', icon: 'trash-2', title: 'Remove from recent files', onclick: async () => { await recentDelete(r.id); renderRecent(host); } })));
    })),
    items.length > 4 && !host.dataset.all ? el('button', { type: 'button', class: 'linkbtn more', text: `Show all ${items.length} recent files`, onclick: () => { host.dataset.all = '1'; renderRecent(host); } }) : null);
}

function route() {
  closeMenu();
  if (!licensed()) {
    document.title = 'Unlicensed copy';
    main.replaceChildren(el('div', { class: 'tool' }, el('div', { class: 'panel unlicensed' }, el('h1', { text: 'This is an unlicensed copy' }),
      el('p', { class: 'muted', text: 'This site is running a copy of PDFMoosie without permission from its owner. The original, free version is here:' }),
      el('p', {}, el('a', { class: 'btn primary', href: HOME_URL, text: HOME_URL.replace('https://', '') })))));
    return;
  }
  const [id, query = ''] = location.hash.replace(/^#\/?/, '').split('?'); const params = new URLSearchParams(query);
  const pg = PAGES[id]; const tool = TOOLS.find((t) => t.id === id) || (pg ? { id, name: pg[0], icon: pg[2], blurb: '', mount: (r) => pg[1](r, params), page: true } : null);
  nav.querySelectorAll('.nav-link').forEach((a) => a.classList.toggle('on', a.dataset.id === id));
  main.replaceChildren();
  const bare = !!tool && ['login', 'signup', 'forgot', 'reset', 'verify'].includes(tool.id);
  document.body.classList.toggle('landing', !tool); document.body.classList.toggle('bare', bare);
  document.body.classList.remove('reading-focus');
  window.scrollTo(0, 0);
  if (!tool) { document.title = SITE.name; main.append(home()); return; }
  document.title = `${t(tool.name)} · ${SITE.name}`;
  const host = el('div', { class: 'tool' + (['read', 'edit', 'sign', 'forms', 'redact', 'organize'].includes(tool.id) ? ' wide' : '') },
    el('a', { class: 'back', href: '#/' }, icon('arrow-left', 16), el('span', { text: 'All tools' })),
    el('div', { class: 'tool-head' }, el('div', { class: 'card-icon' }, icon(tool.icon, 24)), el('div', {}, el('h1', { text: tool.name }), tool.blurb ? el('p', { class: 'muted', text: tool.blurb }) : null)));
  if (bare) host.replaceChildren();
  main.append(host);
  try { tool.mount(host); } catch (e) { console.error(e); }
}
initAccount();
document.querySelector('.side-foot').replaceChildren(t('Private by design.'), el('br'), t('Files stay on your device unless you save them.'));
document.querySelector('.side-foot').before(el('div', { class: 'side-acct' }, accountLink(), langButton(), themeButton()));
document.querySelector('.side-foot').append(el('div', { class: 'side-legal' }, el('a', { href: '#/settings', text: 'Settings' }), el('a', { href: '#/privacy', text: 'Privacy' }), el('a', { href: '#/terms', text: 'Terms' })));
window.addEventListener('hashchange', route);
route();
{ const sp = document.getElementById('splash'); if (sp) { sp.classList.add('gone'); setTimeout(() => sp.remove(), 300); } }

// Offline support. Only on a real site over HTTPS (or localhost while developing).
if (licensed() && 'serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}

// Pull down from the top to refresh. Only in the installed app, where browsers do not provide the gesture themselves.
if (window.matchMedia('(display-mode: standalone)').matches || navigator.standalone) {
  const tip = el('div', { id: 'ptr', 'aria-hidden': 'true' }, icon('refresh-cw', 22)); document.body.append(tip); let y0 = null, pull = 0;
  window.addEventListener('touchstart', (e) => { y0 = window.scrollY <= 0 && e.touches.length === 1 && !e.target.closest('.ed-stage, .rd-stage, .stage3d, .modal, .crop-stage, input, textarea, select, [contenteditable]') ? e.touches[0].clientY : null; pull = 0; }, { passive: true });
  window.addEventListener('touchmove', (e) => { if (y0 === null) return; pull = Math.max(0, e.touches[0].clientY - y0); if (window.scrollY > 0) { y0 = null; pull = 0; } tip.style.transform = `translate(-50%, ${Math.min(90, pull * 0.5) - 60}px) rotate(${pull * 2}deg)`; tip.classList.toggle('ready', pull > 150); }, { passive: true });
  window.addEventListener('touchend', () => { if (pull > 150) { tip.classList.add('spin'); location.reload(); } else tip.style.transform = ''; y0 = null; pull = 0; });
}
