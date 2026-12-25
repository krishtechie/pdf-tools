import { SITE, HOME_URL } from './config.js';
import { changed, NAMES, el, icon, btn, toast, modal, zipFiles, download, fmtSize, getSetting, setSetting, recentList, recentDelete, recentRename, askName, recentClear, setPending, pendingFile, isReady, prepareDoc, waitFor, showOpening, setNextTools, licensed, themeButton, select, langButton, segmented, setLanguage, LANGUAGES, lang, t } from './core.js';
import { routeOf, pathFor, slugInfo } from './routes.js';
import { keepAccountPage } from './account.js';
import { auth, sendFeedback, signOut, signedIn, savedDocs, docsNow, fetchDoc, deleteDoc, renameDoc, setDocExpiry, uploadDoc, askToKeep, countUse, contactLink, userMenu, avatar, initAccount, accountLink, authButtons, loginPage, signupPage, forgotPage, resetPage, verifyPage, accountPage, adminPage } from './account.js';
import { privacyPage, termsPage, aboutPage } from './pages.js';
import { guidesPage, guidePage, guideHead } from './guides.js';
import { GUIDES } from './guides-data.js';
import * as trail from './trail.js';
import { trackPage } from './stats.js';
import { nextLine } from './says.js';
import { skyNow, skyScene, skyPick, setSkyPick, SKIES } from './sky.js';
import { watchFields } from './check.js';
import { sureToDelete, parseRanges, openPdfjs, renderPage, picGet, picPut, picKeep, engine, canTick } from './core.js';
import { finish, decorate } from './feel.js';
import { when } from './season-dates.js';
import { bell, initNotify, whatsNew, checkForUpdate, versionInfo } from './notify.js';
import { VERSION as APP_VERSION } from './version.js';

// The page may already have finished loading by the time this runs (French words or decorations are fetched first), so waiting for the event alone is not enough.
const onceLoaded = (fn) => { if (document.readyState === 'complete') fn(); else window.addEventListener('load', fn, { once: true }); };
// Holiday decorations are fetched only in the weeks they are up, and never when they are switched off.
let season = when() && getSetting('season', true) ? await Promise.race([import('./season.js').catch(() => null), new Promise((r) => setTimeout(r, 2500, null))]) : null; decorate(season);
const skyShown = () => (season?.now() && skyPick() === 'auto' ? 'night' : skyNow());
// A tool's code and the PDF engine are fetched when the tool is opened, with one more try if the connection dropped for a moment.
// Once fetched, the tool is drawn straight away.
const later = (get, fn, ...more) => {
  let mod = null; const load = () => (mod ? Promise.resolve(mod) : engine().then(() => get().catch(() => new Promise((r) => setTimeout(r, 900)).then(get))).then((m) => (mod = m)));
  const mount = (root) => { const draw = (m) => { m[fn](root, ...more); }; if (mod) { draw(mod); return null; }
    const wait = el('div', { class: 'spinner late', role: 'status', 'aria-label': 'Loading…' }); root.append(wait);
    return load().then((m) => { wait.remove(); if (root.isConnected) draw(m); }, (e) => { wait.remove(); if (root.isConnected) root.append(el('p', { class: 'notice', text: 'This tool could not be loaded. Check your connection and open it again.' })); console.warn(e); }); };
  mount.load = load; return mount;
};
const S = { tools: () => import('./tools.js'), page: () => import('./pagetools.js'), editor: () => import('./editor.js'), shrink: () => import('./shrink.js') };
const TOOLS = [
  { id: 'read', group: 'Read', name: 'Read PDF', icon: 'book-open', blurb: 'A clean reader with search, thumbnails, bookmarks, night mode and print.', mount: later(() => import('./reader.js'), 'reader') },
  { id: 'compare', group: 'Read', name: 'Compare PDFs', icon: 'columns', blurb: 'See what changed between two versions of a document.', mount: later(() => import('./compare.js'), 'comparePdf') },
  { id: 'listen', group: 'Read', name: 'Listen to a PDF', icon: 'volume-2', blurb: 'Have a PDF read aloud. Tap a sentence to start there.', mount: later(() => import('./docs2.js'), 'listen') },
  { id: 'search-many', group: 'Read', name: 'Search many PDFs', icon: 'search', blurb: 'Find a word, a name or an amount in all your files at once.', mount: later(() => import('./docs2.js'), 'searchMany') },
  { id: 'word-count', group: 'Read', name: 'Word count', icon: 'hash', blurb: 'Count the words, characters and reading time.', mount: later(() => import('./docs2.js'), 'wordCount') },
  { id: 'print-check', group: 'Read', name: 'Print check', icon: 'printer', blurb: 'Sizes, fonts, blurry pictures and edges, before you print.', mount: later(() => import('./docs2.js'), 'printCheck') },
  { id: 'access-check', group: 'Read', name: 'Accessibility check', icon: 'accessibility', blurb: 'See if a screen reader can read your PDF, and what to fix.', mount: later(() => import('./docs2.js'), 'accessCheck') },
  { id: 'merge', group: 'Organize', name: 'Merge PDF', icon: 'combine', blurb: 'Combine several PDFs into one, in the order you want.', mount: later(S.tools, 'merge') },
  { id: 'split', group: 'Organize', name: 'Split PDF', icon: 'scissors', blurb: 'Pull out page ranges or break a PDF into separate files.', mount: later(S.tools, 'split') },
  { id: 'organize', group: 'Organize', name: 'Organize pages', icon: 'layout-grid', blurb: 'Reorder, rotate, duplicate and delete pages. Add blank pages.', mount: later(() => import('./organize.js'), 'organize') },
  { id: 'rotate', group: 'Organize', name: 'Rotate PDF', icon: 'rotate-cw', blurb: 'Turn all pages, or just the ones you choose.', mount: later(S.tools, 'rotate') },
  { id: 'crop', group: 'Organize', name: 'Crop PDF', icon: 'crop', blurb: 'Trim margins or keep just one area of each page.', mount: later(S.tools, 'crop') },
  { id: 'delete-pages', group: 'Organize', name: 'Delete pages', icon: 'file-minus', blurb: 'Remove the pages you do not need by tapping them.', mount: later(S.page, 'deletePages') },
  { id: 'extract-pages', group: 'Organize', name: 'Extract pages', icon: 'file-up', blurb: 'Save just the pages you pick as a new PDF.', mount: later(S.page, 'extractPages') },
  { id: 'insert-pages', group: 'Organize', name: 'Insert pages', icon: 'file-plus', blurb: 'Add blank pages or pages from another PDF anywhere.', mount: later(S.page, 'insertPages') },
  { id: 'pack', group: 'Organize', name: 'Paperwork pack', icon: 'list', blurb: 'A checklist for a rental, an upload or an application. Scan or add each paper, get files that fit.', mount: later(() => import('./packs.js'), 'packTool') },
  { id: 'reverse', group: 'Organize', name: 'Reverse pages', icon: 'arrow-down-up', blurb: 'Put the last page first.', mount: later(() => import('./pages2.js'), 'reverse') },
  { id: 'nup', group: 'Organize', name: 'Pages per sheet', icon: 'grid-2x2', blurb: 'Put 2, 4, 6 or more pages on one sheet of paper.', mount: later(() => import('./pages2.js'), 'nup') },
  { id: 'booklet', group: 'Organize', name: 'Make a booklet', icon: 'book-open', blurb: 'Print on both sides, fold, and read it like a book.', mount: later(() => import('./pages2.js'), 'booklet') },
  { id: 'resize-pages', group: 'Organize', name: 'Resize pages', icon: 'scaling', blurb: 'Change the page size to Letter, A4, Legal and more.', mount: later(() => import('./pages2.js'), 'resize') },
  { id: 'margins', group: 'Organize', name: 'Add margins', icon: 'frame', blurb: 'More white space for notes, binding or printing.', mount: later(() => import('./pages2.js'), 'margins') },
  { id: 'split-half', group: 'Organize', name: 'Split pages in half', icon: 'columns-2', blurb: 'Turn a scan of two book pages into two pages.', mount: later(() => import('./pages2.js'), 'splitHalf') },
  { id: 'mix', group: 'Organize', name: 'Mix two PDFs', icon: 'shuffle', blurb: 'Fronts from one file, backs from the other, in the right order.', mount: later(() => import('./pages2.js'), 'mix') },
  { id: 'split-size', group: 'Organize', name: 'Split by size', icon: 'file-stack', blurb: 'Break a large PDF into files under the size you need.', mount: later(() => import('./pages2.js'), 'splitSize') },
  { id: 'split-stack', group: 'Organize', name: 'Split a scanned stack', icon: 'layers', blurb: 'Scan many papers at once with a blank sheet between them.', mount: later(() => import('./pages2.js'), 'splitStack') },
  { id: 'remove-blank', group: 'Organize', name: 'Remove blank pages', icon: 'file-x', blurb: 'Find the empty pages and take them out.', mount: later(() => import('./pages2.js'), 'removeBlank') },
  { id: 'remove-repeats', group: 'Organize', name: 'Remove repeated pages', icon: 'copy', blurb: 'Find pages that appear twice and keep one.', mount: later(() => import('./pages2.js'), 'removeRepeats') },
  { id: 'flip', group: 'Organize', name: 'Flip pages', icon: 'flip-horizontal-2', blurb: 'Mirror pages left to right or top to bottom.', mount: later(() => import('./pages2.js'), 'flip') },
  { id: 'long-page', group: 'Organize', name: 'One long page', icon: 'scroll-text', blurb: 'Join all pages into one tall page for easy scrolling.', mount: later(() => import('./pages2.js'), 'longPage') },
  { id: 'bookmarks', group: 'Organize', name: 'Bookmarks', icon: 'bookmark', blurb: 'Add a clickable list of chapters. Headings are found for you.', mount: later(() => import('./pages2.js'), 'bookmarks') },
  { id: 'edit', group: 'Edit', name: 'Edit PDF', icon: 'square-pen', blurb: 'Change existing text, add notes, highlights, shapes and images.', mount: later(S.editor, 'editor') },
  { id: 'sign', group: 'Edit', name: 'Sign PDF', icon: 'signature', blurb: 'Draw, type or upload your signature and place it.', mount: later(S.editor, 'editor', { startSign: true }) },
  { id: 'watermark', group: 'Edit', name: 'Watermark', icon: 'stamp', blurb: 'Stamp text or a logo across your pages.', mount: later(S.tools, 'watermark') },
  { id: 'numbers', group: 'Edit', name: 'Page numbers', icon: 'hash', blurb: 'Add page numbers in the position and style you pick.', mount: later(S.tools, 'pageNumbers') },
  { id: 'header-footer', group: 'Edit', name: 'Header and footer', icon: 'panel-top', blurb: 'Add text, dates and page counts to the top or bottom of pages.', mount: later(S.tools, 'headerFooter') },
  { id: 'redact', group: 'Edit', name: 'Redact PDF', icon: 'eye-off', blurb: 'Black out sensitive content so it is gone for good.', mount: later(S.editor, 'editor', { mode: 'redact' }) },
  { id: 'bates', group: 'Edit', name: 'Bates numbering', icon: 'list-ordered', blurb: 'Stamp a number on every page, across many files.', mount: later(() => import('./pages2.js'), 'bates') },
  { id: 'letterhead', group: 'Edit', name: 'Add a letterhead', icon: 'panel-top', blurb: 'Put your document on your company paper.', mount: later(() => import('./pages2.js'), 'letterhead') },
  { id: 'id-copy', group: 'Edit', name: 'Mark an ID copy', icon: 'badge-check', blurb: 'Write what a copy is for right across it, so it cannot be reused.', mount: later(() => import('./pages2.js'), 'idCopy') },
  { id: 'attach', group: 'Edit', name: 'Attach files', icon: 'paperclip', blurb: 'Put a spreadsheet or any other file inside a PDF.', mount: later(() => import('./docs2.js'), 'attachFiles') },
  { id: 'properties', group: 'Edit', name: 'Edit details', icon: 'info', blurb: 'Change the title, author, subject and keywords.', mount: later(() => import('./docs2.js'), 'properties') },
  { id: 'remove-comments', group: 'Edit', name: 'Remove comments', icon: 'message-square-x', blurb: 'Take out notes, highlights and review marks.', mount: later(() => import('./docs2.js'), 'removeComments') },
  { id: 'forms', group: 'Forms', name: 'Fill and sign', icon: 'text-cursor-input', blurb: 'Type into form fields on the page, tick boxes, add dates and sign.', mount: later(S.editor, 'editor', { mode: 'fill' }) },
  { id: 'form-maker', group: 'Forms', name: 'Form maker', icon: 'layout-list', blurb: 'Turn any PDF into a form people can fill in.', mount: later(() => import('./forms2.js'), 'formMaker') },
  { id: 'fill-many', group: 'Forms', name: 'Fill for many people', icon: 'users', blurb: 'One form and one spreadsheet make a filled PDF for each person.', mount: later(() => import('./forms2.js'), 'fillMany') },
  { id: 'form-answers', group: 'Forms', name: 'Form answers to Excel', icon: 'table-2', blurb: 'Collect the answers from many filled forms in one table.', mount: later(() => import('./forms2.js'), 'formAnswers') },
  { id: 'copy-answers', group: 'Forms', name: 'Copy old answers', icon: 'history', blurb: 'Move your answers from an old form to the new one.', mount: later(() => import('./forms2.js'), 'copyAnswers') },
  { id: 'compress', group: 'Optimize', name: 'Compress PDF', icon: 'minimize-2', blurb: 'Make PDFs smaller for email and uploads.', mount: later(S.tools, 'compress') },
  { id: 'compress-office', group: 'Optimize', name: 'Compress Office files', icon: 'file-down', blurb: 'Make Word, PowerPoint and Excel files smaller.', mount: later(S.shrink, 'compressOffice') },
  { id: 'ocr', group: 'Optimize', name: 'OCR PDF', icon: 'scan-text', blurb: 'Turn scans into searchable, selectable text.', mount: later(S.tools, 'ocr') },
  { id: 'flatten', group: 'Optimize', name: 'Flatten PDF', icon: 'layers', blurb: 'Lock form answers, or turn pages into uneditable images.', mount: later(S.tools, 'flatten') },
  { id: 'grayscale', group: 'Optimize', name: 'Remove colour', icon: 'contrast', blurb: 'Grey or black and white, for cheaper printing.', mount: later(() => import('./pages2.js'), 'grayscale') },
  { id: 'straighten', group: 'Optimize', name: 'Straighten scans', icon: 'ruler', blurb: 'Turn crooked scanned pages back to straight.', mount: later(() => import('./pages2.js'), 'straighten') },
  { id: 'clean-scan', group: 'Optimize', name: 'Clean up a scan', icon: 'sparkles', blurb: 'White paper again: no shadows, no yellow, no grey.', mount: later(() => import('./pages2.js'), 'cleanScan') },
  { id: 'repair', group: 'Optimize', name: 'Repair PDF', icon: 'wrench', blurb: 'Save what can be saved from a damaged file.', mount: later(() => import('./pages2.js'), 'repair') },
  { id: 'jpg-to-pdf', group: 'Convert', name: 'Image to PDF', icon: 'image-plus', blurb: 'Turn JPG, PNG and other images into a PDF.', mount: later(S.tools, 'imagesToPdf') },
  { id: 'scan', group: 'Convert', name: 'Scan to PDF', icon: 'camera', blurb: 'Point your camera at a page. It is found, straightened and cleaned.', mount: later(() => import('./scan.js'), 'scanTool') },
  { id: 'word-to-pdf', group: 'Convert', name: 'Word to PDF', icon: 'file-type', blurb: 'Turn a Word document into a PDF, ready to fill and sign.', mount: later(() => import('./word.js'), 'wordToPdf') },
  { id: 'excel-to-pdf', group: 'Convert', name: 'Excel to PDF', icon: 'sheet', blurb: 'Turn an Excel workbook into a clean PDF, one sheet after another.', mount: later(() => import('./excel.js'), 'excelToPdf') },
  { id: 'text-to-pdf', group: 'Convert', name: 'Text to PDF', icon: 'file-text', blurb: 'Turn typed or pasted text, or a .txt file, into a neat PDF.', mount: later(S.page, 'textToPdf') },
  { id: 'pdf-to-jpg', group: 'Convert', name: 'PDF to image', icon: 'images', blurb: 'Save each page as a JPG or PNG.', mount: later(S.tools, 'pdfToImages') },
  { id: 'pdf-to-text', group: 'Convert', name: 'PDF to text', icon: 'file-text', blurb: 'Extract all the text into a plain text file.', mount: later(S.tools, 'pdfToText') },
  { id: 'pdf-to-ppt', group: 'Convert', name: 'PDF to PowerPoint', icon: 'presentation', blurb: 'Turn each page into a slide in a .pptx presentation.', mount: later(S.page, 'pdfToPpt') },
  { id: 'pdf-to-word', group: 'Convert', name: 'PDF to Word', icon: 'file-type', blurb: 'Turn a PDF into a Word document you can edit.', mount: later(() => import('./convert2.js'), 'toWord') },
  { id: 'pdf-to-excel', group: 'Convert', name: 'PDF to Excel', icon: 'sheet', blurb: 'Pull the tables out of a PDF into a spreadsheet.', mount: later(() => import('./convert2.js'), 'toExcel') },
  { id: 'pdf-to-epub', group: 'Convert', name: 'PDF to e-book', icon: 'book', blurb: 'An EPUB that fits your phone or e-reader screen.', mount: later(() => import('./convert2.js'), 'toEpub') },
  { id: 'pdf-to-markdown', group: 'Convert', name: 'PDF to Markdown', icon: 'file-code', blurb: 'Clean text with headings and tables, for notes and AI chats.', mount: later(() => import('./convert2.js'), 'toMarkdown') },
  { id: 'extract-images', group: 'Convert', name: 'Get the pictures', icon: 'images', blurb: 'Save the photos and logos inside a PDF at full size.', mount: later(() => import('./convert2.js'), 'extractImages') },
  { id: 'extract-files', group: 'Convert', name: 'Get attached files', icon: 'paperclip', blurb: 'Take out the files that travel inside a PDF.', mount: later(() => import('./docs2.js'), 'detachFiles') },
  { id: 'email-to-pdf', group: 'Convert', name: 'Email to PDF', icon: 'mail', blurb: 'Turn a saved email and its attachments into one PDF.', mount: later(() => import('./convert2.js'), 'emailToPdf') },
  { id: 'html-to-pdf', group: 'Convert', name: 'Web page to PDF', icon: 'globe', blurb: 'Turn a saved web page (.html) into a PDF.', mount: later(() => import('./convert2.js'), 'htmlFileToPdf') },
  { id: 'markdown-to-pdf', group: 'Convert', name: 'Markdown to PDF', icon: 'file-code', blurb: 'Headings, lists, tables and code, neatly laid out.', mount: later(() => import('./convert2.js'), 'markdownToPdf') },
  { id: 'compress-image', group: 'Images', name: 'Compress image', icon: 'image-down', blurb: 'Make JPG, PNG and WebP pictures smaller.', mount: later(S.shrink, 'compressImage') },
  { id: 'convert-image', group: 'Images', name: 'Convert image', icon: 'refresh-cw', blurb: 'HEIC, PNG, WebP and TIFF to JPG, PNG or WebP.', mount: later(() => import('./images2.js'), 'convertImage') },
  { id: 'resize-image', group: 'Images', name: 'Resize image', icon: 'scaling', blurb: 'Make pictures smaller by pixels or percent.', mount: later(() => import('./images2.js'), 'resizeImage') },
  { id: 'id-photo', group: 'Images', name: 'ID photo', icon: 'scan-face', blurb: 'Crop to the right size with a head guide, and print a sheet.', mount: later(() => import('./images2.js'), 'idPhoto') },
  { id: 'hide-in-photo', group: 'Images', name: 'Hide part of a picture', icon: 'eye-off', blurb: 'Cover a face, a plate or a number before you share it.', mount: later(() => import('./images2.js'), 'hideInPhoto') },
  { id: 'photo-details', group: 'Images', name: 'Remove photo location', icon: 'map-pin-off', blurb: 'Take out where and when a photo was taken.', mount: later(() => import('./images2.js'), 'photoDetails') },
  { id: 'image-to-text', group: 'Images', name: 'Image to text', icon: 'scan-text', blurb: 'Copy the words from a photo or a screenshot.', mount: later(() => import('./images2.js'), 'imageToText') },
  { id: 'signature-maker', group: 'Images', name: 'Signature picture', icon: 'signature', blurb: 'Draw or photograph your signature and remove the background.', mount: later(() => import('./images2.js'), 'signatureMaker') },
  { id: 'qr-code', group: 'Images', name: 'QR code', icon: 'qr-code', blurb: 'For a link, your Wi-Fi or a phone number. It never expires.', mount: later(() => import('./images2.js'), 'qrCode') },
  { id: 'protect', group: 'Security', name: 'Protect PDF', icon: 'lock', blurb: 'Add a password with AES-256 encryption.', mount: later(S.tools, 'protect') },
  { id: 'metadata', group: 'Security', name: 'Remove metadata', icon: 'file-x', blurb: 'Strip author, software, dates and other hidden details.', mount: later(S.tools, 'metadata') },
  { id: 'unlock', group: 'Security', name: 'Unlock PDF', icon: 'lock-open', blurb: 'Remove the password from a PDF you can open.', mount: later(S.tools, 'unlock') },
  { id: 'digital-sign', group: 'Security', name: 'Digital signature', icon: 'file-badge', blurb: 'Seal a PDF with a certificate, so any change shows.', mount: later(() => import('./digisign.js'), 'digitalSign') },
  { id: 'check-signatures', group: 'Security', name: 'Check signatures', icon: 'shield-check', blurb: 'See who signed a PDF and if it was changed after.', mount: later(() => import('./digisign.js'), 'checkSignatures') },
  { id: 'safe-to-send', group: 'Security', name: 'Safe to send?', icon: 'send', blurb: 'Check a PDF for private numbers and hidden data before you send it.', mount: later(() => import('./docs2.js'), 'safeToSend') },
  { id: 'remove-hidden', group: 'Security', name: 'Remove hidden data', icon: 'brush-cleaning', blurb: 'Take out scripts, attached files, notes and other hidden parts.', mount: later(() => import('./docs2.js'), 'removeHidden') },
  { id: 'fingerprint', group: 'Security', name: 'File fingerprint', icon: 'fingerprint', blurb: 'Prove two files are exactly the same, or see that one changed.', mount: later(() => import('./docs2.js'), 'fingerprint') },
];
// Pages that are not tools: accounts and the legal pages.
const PAGES = { login: ['Sign in', loginPage, 'user'], signup: ['Create your account', signupPage, 'user'], forgot: ['Forgot password', forgotPage, 'key-round'], 'keep-account': ['Keep your account', keepAccountPage, 'shield-check'], reset: ['Choose a new password', resetPage, 'key-round'], verify: ['Confirming your email', verifyPage, 'check'],
  account: ['My account', accountPage, 'user'], files: ['Your files', (root) => root.append(filesPage()), 'folder'], tools: ['All tools', toolsPage, 'layout-grid'], settings: ['Settings', settingsPage, 'settings'], check: ['Check this device', later(() => import('./checkup.js'), 'checkPage'), 'shield-check'], me: ['Me', mePage, 'user'], admin: ['Administrator', adminPage, 'users'], about: ['About PDFMoosie', (root) => aboutPage(root, TOOLS), 'book-open'], privacy: ['Privacy policy', privacyPage, 'shield-check'], terms: ['Terms of use', termsPage, 'file-text'],
  guides: ['PDF guides', guidesPage, 'book-open'], ...Object.fromEntries(GUIDES.map((g) => ['guide-' + g.key, [g.title, (r) => guidePage(r, g.key), 'book-open']])) };
const GROUPS = ['Read', 'Organize', 'Edit', 'Forms', 'Optimize', 'Convert', 'Images', 'Security'];
// Tools that do not start from a PDF, so they are not offered for one.
const NOT_PDF = ['pack', 'jpg-to-pdf', 'scan', 'text-to-pdf', 'word-to-pdf', 'excel-to-pdf', 'compare', 'compress-image', 'compress-office', 'email-to-pdf', 'html-to-pdf', 'markdown-to-pdf', 'convert-image', 'resize-image', 'id-photo', 'hide-in-photo', 'photo-details', 'image-to-text', 'signature-maker', 'qr-code', 'fingerprint'];
Object.assign(NAMES, { home: 'Home' }, Object.fromEntries(TOOLS.map((x) => [x.id, x.name])), Object.fromEntries(Object.entries(PAGES).map(([k, v]) => [k, v[0]])));
setNextTools(TOOLS.filter((t) => !NOT_PDF.includes(t.id)).map((t) => ({ id: t.id, name: t.name })));
const main = document.getElementById('main'), nav = document.getElementById('nav'), side = document.getElementById('side');

const NAVKEY = 'pdftools.navopen';
const navOpen = (() => { try { const v = JSON.parse(localStorage.getItem(NAVKEY) || '[]'); return new Set(Array.isArray(v) ? v : []); } catch { return new Set(); } })();
function setNav(g, open, keep = true) {
  if (open) navOpen.add(g); else navOpen.delete(g);
  if (keep) try { localStorage.setItem(NAVKEY, JSON.stringify([...navOpen])); } catch { /* storage unavailable */ }
  const head = nav.querySelector(`.nav-group[data-group="${g}"]`); if (!head) return; head.setAttribute('aria-expanded', String(open)); head.nextElementSibling.hidden = !open;
}
nav.append(el('a', { class: 'nav-link nav-home', href: '#/', 'data-id': '' }, icon('layout-grid', 17), el('span', { text: 'Home' })), el('a', { class: 'nav-link nav-files', href: '#/files', 'data-id': 'files' }, icon('folder', 17), el('span', { text: 'Your files' })), el('a', { class: 'nav-link', href: '#/guides', 'data-id': 'guides' }, icon('book-open', 17), el('span', { text: 'Guides' })));
for (const g of GROUPS) {
  // Each kind of tool is a section that folds away, so the menu stays short. Open sections are remembered on this device.
  const items = el('div', { class: 'nav-items', id: 'nav-' + g.toLowerCase(), hidden: !navOpen.has(g) }, TOOLS.filter((x) => x.group === g).map((x) => el('a', { class: 'nav-link', href: '#/' + x.id, 'data-id': x.id }, icon(x.icon, 17), el('span', { text: x.name }))));
  const head = el('button', { type: 'button', class: 'nav-group', 'data-group': g, 'aria-expanded': String(navOpen.has(g)), 'aria-controls': items.id, onclick: () => setNav(g, items.hidden) }, el('span', { text: g }), icon('chevron-down', 16));
  nav.append(head, items);
}
const closeMenu = () => document.body.classList.remove('menu-open');
document.getElementById('menu').addEventListener('click', () => document.body.classList.toggle('menu-open'));
document.getElementById('scrim').addEventListener('click', closeMenu);
// Stop the browser from opening a PDF dropped outside a drop area.
for (const ev of ['dragover', 'drop']) window.addEventListener(ev, (e) => e.preventDefault());

const scrollTo = (id) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
// The PDFMoosie extension in the Chrome Web Store. It is only offered where it can be installed: Chrome, Edge and similar browsers on a computer.
const EXT_URL = 'https://chromewebstore.google.com/detail/jjgccgndmokcijanjjdodglhkhahooad';
const canAddExtension = () => { const ua = navigator.userAgent; const brands = (navigator.userAgentData?.brands || []).map((b) => b.brand).join(' '); return !/Mobi|Android|iPhone|iPad|iPod/i.test(ua) && !navigator.userAgentData?.mobile && (/Chromium|Google Chrome|Microsoft Edge/i.test(brands) || (/Chrome\//.test(ua) && !/OPR\/|Firefox/.test(ua))); };
const extLink = (text, cls) => el('a', { class: cls, href: EXT_URL, target: '_blank', rel: 'noopener', 'data-ext': '1', text });
// The "Open with" picker: every tool that can take the file.
function chooseTool(name, isPdf) {
  const list = isPdf ? TOOLS.filter((y) => !NOT_PDF.includes(y.id)) : TOOLS.filter((y) => y.id === 'jpg-to-pdf' || y.group === 'Images' && !['signature-maker', 'qr-code'].includes(y.id));
  return modal('Open with', el('div', { class: 'ow-box' }, el('p', { class: 'muted' }, document.createTextNode(name)),
    GROUPS.filter((g) => list.some((y) => y.group === g)).map((g) => el('div', { class: 'ow-group' }, el('h4', { text: g }), el('div', { class: 'ow-grid' }, list.filter((y) => y.group === g).map((y) => el('button', { type: 'button', class: 'ow-tool', 'data-tool': y.id, 'data-group': y.group }, el('span', { class: 'f-ic', 'data-group': y.group }, icon(y.icon, 18)), el('span', { text: y.name }))))))),
    [{ label: 'Cancel' }], (close) => queueMicrotask(() => document.querySelectorAll('.modal .ow-tool').forEach((b) => b.addEventListener('click', () => close(b.dataset.tool)))));
}
// Files handed to the installed app: "Open with PDFMoosie" on a computer, or Share on a phone. Nothing leaves the device.
// A PDF opened from the computer itself (double-click, or Open with) goes straight to the reader, like any other PDF app. Shared files and
// files from the browser extension still ask which tool to use.
async function incoming(files, fromComputer = false) {
  const docs = files.filter((f) => /\.(pdf|docx|xlsx|xlsm|xls|xlsb|ods|csv)$/i.test(f.name) || f.type === 'application/pdf'), pics = files.filter((f) => /^image\//.test(f.type) || /\.(jpe?g|png|webp|gif|bmp|heic|heif|tiff?)$/i.test(f.name));
  if (!docs.length && !pics.length) { if (files.length) toast('PDFMoosie opens PDF files, Word and Excel documents and pictures.', 'info'); return; }
  if (!docs.length) { setPending(pics); location.hash = '#/jpg-to-pdf'; return; }
  if (docs.length > 1) { setPending(docs); location.hash = '#/merge'; return; }
  const isPdf = /\.pdf$/i.test(docs[0].name) || docs[0].type === 'application/pdf';
  const go = fromComputer && isPdf ? 'read' : await chooseTool(docs[0].name, true); if (!go) return; setPending(docs[0]); location.hash = '#/' + go;
}
window.pdfmoosieIncoming = incoming;
if ('launchQueue' in window) window.launchQueue.setConsumer(async (p) => { if (p.files?.length) incoming(await Promise.all(p.files.map((h) => h.getFile())), true); });
// The PDFMoosie browser extension hands over a PDF the person chose to open. It arrives from this same window, never from another site.
window.addEventListener('message', (e) => {
  if (e.source !== window || e.origin !== location.origin || !e.data || typeof e.data.type !== 'string') return;
  if (e.data.type === 'pdfmoosie-ext:hello') { window.postMessage({ type: 'pdfmoosie-ext:ready' }, location.origin); return; }
  if (e.data.type !== 'pdfmoosie-ext:file' || !(e.data.buffer instanceof ArrayBuffer) || !e.data.buffer.byteLength) return;
  const name = String(e.data.name || 'document.pdf').replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').trim().slice(0, 120) || 'document.pdf';
  incoming([new File([e.data.buffer], /\.pdf$/i.test(name) ? name : name + '.pdf', { type: 'application/pdf' })]);
});
// A link straight to the list of tools on the home page.
function jumpToTools() { if (new URLSearchParams(location.search).get('go') !== 'tools') return; history.replaceState(null, '', location.pathname); setTimeout(() => document.getElementById('tools')?.scrollIntoView({ block: 'start' }), 60); }
// Shared from another app on a phone: the offline helper keeps the files on the device for a moment, and they are picked up here.
async function takeShared() {
  if (!new URLSearchParams(location.search).has('shared')) return; history.replaceState(null, '', location.pathname);
  try { const c = await caches.open('pm-share'); const keys = await c.keys(); const files = [];
    for (const k of keys) { const r = await c.match(k); files.push(new File([await r.blob()], decodeURIComponent(r.headers.get('x-name') || 'file'), { type: r.headers.get('content-type') || '' })); await c.delete(k); }
    if (files.length) incoming(files); } catch { /* nothing to pick up */ }
}
const openInEditor = (file) => { if (!file) return; setPending(file); location.hash = '#/edit'; };

// Moosie as a 3D die-cut standee: stacked copies of the artwork give it thickness, and the leaf,
// sparks and labels sit at different depths so everything shifts as it turns toward the pointer.
function moosieStage() {
  const reduce = !!window.PDFMoosieEase?.calm();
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
  const tips = ['Drop a PDF on me to edit it.', 'Your files never leave your device.', 'I can write your signature in twelve handwriting styles.', 'I work offline too, eh.', "Hi, I'm Moosie!"]; let tip = 0, hideTip;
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
  const T = window.PDFMoosieTheme; const LOOKS = [['auto', 'Like my device', 'monitor'], ['day', 'Day and night', 'sun-moon'], ['light', 'Light', 'sun'], ['dark', 'Dark', 'moon']], look = el('span', { class: 'muted one-line', 'aria-live': 'polite' });
  const theme = segmented(LOOKS, T.choice(), (v) => T.set(v), 'Appearance'), named = () => { theme.set(T.choice()); look.textContent = t(LOOKS.find(([v]) => v === T.choice())[1]); }; named(); window.addEventListener('pdfmoosie:theme', named);
  const toggle = (key, def, label, hint, after) => { const c = el('input', { type: 'checkbox', checked: getSetting(key, def), onchange: () => { setSetting(key, c.checked); after?.(c.checked); } }); return el('label', { class: 'check set-row' }, c, el('span', {}, el('strong', { text: label }), el('span', { class: 'muted', text: hint }))); };
  // The sky on the phone's home screen: follow the clock, or always the same one.
  const skies = el('div', { class: 'sky-picks', role: 'group', 'aria-label': 'Home screen sky' });
  const skyName = el('span', { class: 'muted', 'aria-live': 'polite' });
  const drawSkies = () => { skyName.textContent = t(SKIES.find(([id]) => id === skyPick())[1]); skies.replaceChildren(...SKIES.map(([id, name]) => el('button', { type: 'button', class: 'sky-pick' + (skyPick() === id ? ' on' : ''), 'data-pick': id, title: name, 'aria-pressed': String(skyPick() === id), onclick: () => { setSkyPick(id); drawSkies(); skies.querySelector(`[data-pick="${id}"]`)?.focus(); } }, el('span', { class: 'sky-dot', 'aria-hidden': 'true' }), el('span', { class: 'sky-name', text: name })))); }; drawSkies();
  const E = window.PDFMoosieEase, easy = (key, on, label, hint) => { const c = el('input', { type: 'checkbox', checked: E.get(key) === on, 'data-ease': key, onchange: () => E.set(key, c.checked ? on : '') }); return el('label', { class: 'check set-row' }, c, el('span', {}, el('strong', { text: label }), el('span', { class: 'muted', text: hint }))); };
  const size = segmented([['', 'Normal'], ['large', 'Large'], ['xlarge', 'Largest']], E.get('text'), (v) => E.set('text', v), 'Text size');
  root.append(el('div', { class: 'tool-body' }, el('section', { class: 'panel set-card' },
    el('div', { class: 'set-line' }, el('div', {}, el('strong', { text: 'Appearance' }), look), theme),
    el('div', { class: 'set-line sky-line' }, el('div', {}, el('strong', { text: 'Home screen sky' }), skyName), skies),
    el('div', { class: 'set-line' }, el('div', {}, el('strong', { text: 'Language' }), el('span', { class: 'muted', text: 'The page reloads in the language you pick.' })), segmented(LANGUAGES.map(([v, n]) => [v, n, null, true]).map(([v, n]) => [v, v.toUpperCase(), null]), lang(), (v) => setLanguage(v), 'Language')),
    toggle('recent', true, 'Keep my recent files in this browser', 'Turning this off also clears the list.', async (on) => { if (!on) await recentClear(); }),
    el('div', { class: 'set-line' }, el('div', {}, el('strong', { text: 'Free up space' }), el('span', { class: 'muted', text: 'Delete the files, packs and voices kept on this device. Your account files stay.' })), btn('Delete all', { class: 'ghost set-free', icon: 'trash-2', onclick: clearDevice })),
    toggle('trail', true, 'Show my trail and badges', 'A bit of fun that remembers which tools you have used. Kept on this device, and with your account when you are signed in.'),
    toggle('sounds', true, 'Sounds', 'A soft wooden chime when a document is ready, and a click when a page is scanned.'),
    navigator.vibrate ? toggle('buzz', true, 'Taps', 'A light buzz when you press a main button and when a document is ready.') : canTick ? toggle('buzz', true, 'Taps', 'A light tick when you press a main button.') : null,
    toggle('sparkle', true, 'Moosie and falling leaves', 'A small celebration when a document is ready.'),
    toggle('season', true, 'Holiday decorations', 'Snow and lights at Christmas, fireworks at New Year. They go away by themselves.'),
    toggle('warm', true, 'Warmer evenings', 'After 8 pm the light theme turns a little warmer. Your documents keep their own colours.', () => window.PDFMoosieTheme?.warm()),
    toggle('clean', false, 'Remove author, software and date details from every file I save', 'Useful before sharing a document outside your organization.'),
    el('p', { class: 'muted set-note', text: 'These settings are kept on this device. Signed-in accounts also carry the two switches to other devices.' })),
    el('section', { class: 'panel set-card ease-card' }, el('h2', { class: 'set-h', text: 'Accessibility' }),
      el('div', { class: 'set-line' }, el('div', {}, el('strong', { text: 'Text size' }), el('span', { class: 'muted', text: 'Makes words and buttons bigger. The page editor keeps its own zoom.' })), size),
      easy('contrast', 'more', 'Stronger contrast', 'Darker words and clearer outlines.'),
      easy('motion', 'less', 'Less movement', 'Turns off animations and sliding panels.'),
      easy('links', 'line', 'Underline links', 'Makes links easy to spot without relying on colour.')),
    (() => { const v = versionInfo(), when = new Date(v.released + 'T12:00:00').toLocaleDateString(lang() === 'fr' ? 'fr-CA' : 'en-CA', { year: 'numeric', month: 'long', day: 'numeric' });
      return el('section', { class: 'panel set-card about-app' }, el('h2', { class: 'set-h', text: 'About this app' }),
        el('div', { class: 'set-line' }, el('span', { class: 'muted', text: 'Version' }), el('strong', { class: 'app-version' }, document.createTextNode('v' + v.version))),
        el('div', { class: 'set-line' }, el('span', { class: 'muted', text: 'Released' }), el('span', {}, document.createTextNode(when))),
        canAddExtension() ? el('div', { class: 'set-line ext-line' }, el('span', { class: 'muted', text: 'Open any PDF from a browser tab' }), extLink('Add to Chrome', 'btn ghost')) : null,
        el('div', { class: 'about-acts' }, btn('Check for updates', { class: 'ghost', icon: 'refresh-cw', onclick: checkForUpdate }), btn("What's new", { class: 'ghost', icon: 'sparkles', onclick: whatsNew })),
        el('p', { class: 'upd-status', role: 'status', 'aria-live': 'polite', hidden: true })); })()));
}

// One card per tool with what it does, and chips to narrow by kind. Used on the home page and the dashboard.
function toolGrid(aic) {
  const grid = el('div', { class: 'tool-grid' }, TOOLS.map((x) => el('a', { class: 'card v2-link tool-card', href: '#/' + x.id, 'data-tool': x.id, 'data-group': x.group },
    el('span', { class: 'tc-head' }, el('span', { class: 'tc-ic' }, aic(x.icon, 22)), el('span', { class: 'card-name', text: x.name }), el('span', { class: 'done-dot', title: 'You have used this tool' }, icon('check', 12))),
    el('span', { class: 'card-blurb', text: x.blurb }))));
  const chips = el('div', { class: 'tool-filter', role: 'group', 'aria-label': 'Show tools for' }, ['All', ...GROUPS].map((g, n) => el('button', { type: 'button', class: 'tf-chip' + (n ? '' : ' on'), 'aria-pressed': String(!n), text: g, onclick: (e) => {
    chips.querySelectorAll('.tf-chip').forEach((b) => { b.classList.toggle('on', b === e.currentTarget); b.setAttribute('aria-pressed', String(b === e.currentTarget)); });
    grid.querySelectorAll('.tool-card').forEach((c) => { c.hidden = g !== 'All' && c.dataset.group !== g; }); } })));
  return [chips, grid];
}

const ic = (name, size) => el('span', { class: 'aic', 'data-ic': name }, icon(name, size));
// Your files: every file in one list, with search, sort, selection and, on phones, swipe for Share or Delete.
function filesPage() {
  const grid = el('div'); // the tools grid now lives on the Tools page
  const st = { q: '', sort: 'new', where: 'all', shown: 8, items: [], ready: false, sel: new Set(), menu: null };
  const tiles = el('div', { class: 'dash-tiles' }), soon = el('div', { class: 'dash-soon', hidden: true }), rows = el('div', { class: 'ftable', role: 'table', 'aria-label': 'Your files' });
  const daysLeft = (x) => x.expires ? Math.max(1, Math.ceil((x.expires - Date.now() / 1000) / 86400)) : null;
  const act = (title, name, fn, cls = '') => btn('', { class: 'icon ghost ' + cls, icon: name, title, onclick: async () => { try { await fn(); } catch (e) { toast(e); } } });
  const pdf = (x) => /\.pdf$/i.test(x.name);
  const getFile = async (x, text = 'Opening…') => x.kind === 'local' ? new File([x.blob], x.name, { type: x.blob.type || 'application/pdf' }) : new File([await waitFor(text, fetchDoc(x.doc))], x.name, { type: x.doc.mime });
  // Choose how long one saved file stays in the account.
  const keepFor = async (x) => {
    const u = auth.user || {}, max = u.retention_days || 30, opts = [[1, '1 day'], [7, '7 days'], [30, '30 days'], [90, '90 days'], [365, '1 year']].filter(([n]) => n <= max || u.keeps_files); if (!opts.some(([n]) => n === max) && !u.keeps_files) opts.push([max, `${max} days`]);
    if (u.keeps_files) opts.push([0, 'Until I delete it']);
    const box = el('div', { class: 'keep-box' }, el('p', { class: 'muted', text: u.keeps_files ? 'Counted from today. The file is deleted automatically when the time is up.' : `Counted from today, up to ${max} days. The file is deleted automatically when the time is up.` }),
      u.keeps_files ? null : el('button', { type: 'button', class: 'linkbtn keep-ask', text: 'Need longer? Ask the administrator', onclick: async (e) => { const b = e.currentTarget; try { await askToKeep('Asked from the file list for ' + x.name); b.replaceWith(el('p', { class: 'muted', text: 'Request sent. You will keep files longer once it is approved.' })); } catch (err) { toast(err); } } }),
      opts.map(([n, label], i) => el('label', { class: 'keep-opt' }, el('input', { type: 'radio', name: 'keep', value: String(n), checked: x.expires ? n === Math.max(...opts.map((o) => o[0]).filter((v) => v > 0 && v <= Math.max(1, Math.ceil((x.expires - Date.now() / 1000) / 86400)))) : n === 0 }), el('span', { text: label }))));
    const pick = await modal('Keep this file for', box, [{ label: 'Cancel' }, { label: 'Save', primary: true, value: () => Number((box.querySelector('input:checked') || {}).value ?? -1) }]);
    if (pick === null || pick < 0) return;
    try { x.expires = await waitFor('Saving…', setDocExpiry(x.doc.id, pick)); draw(); toast(x.expires ? 'Updated. The file will be deleted when the time is up.' : 'Updated. The file is kept until you delete it.', 'ok'); } catch (e) { toast(e); }
  };
  // Send a listed file straight into any tool that can take it.
  const openWith = async (x) => {
    const go = await chooseTool(x.name, pdf(x));
    if (!go) return;
    try { setPending(await getFile(x)); location.hash = '#/' + go; } catch (e) { toast(e); }
  };
  const up = el('input', { type: 'file', accept: 'application/pdf,.pdf,image/jpeg,image/png,.txt', multiple: true, hidden: true, onchange: async () => {
    const files = [...up.files]; up.value = ''; let added = 0, dup = 0;
    for (const f of files) { try { if (f.size > 2 * 1048576) toast(`Uploading ${f.name}…`, 'info'); const j = await uploadDoc(f); if (j.duplicate) dup++; else added++; } catch (e) { toast(e); } }
    if (added) toast(added === 1 ? 'Uploaded to your account.' : `${added} files uploaded to your account.`, 'ok'); if (dup) toast(dup === 1 ? 'This file is already in your saved documents.' : `${dup} files were already in your saved documents.`, 'info');
    if (added || dup) load(); } });
  const bulk = el('div', { class: 'f-bulk', hidden: true, role: 'region', 'aria-label': 'Selected files' });
  document.addEventListener('click', (e) => { if (st.menu && rows.isConnected && !e.target.closest('.f-morewrap')) { st.menu = null; draw(); } }); document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && st.menu && rows.isConnected) { st.menu = null; draw(); } });
  const drawTiles = () => {
    const set = trail.used(), n = [...set].filter((id) => TOOLS.some((x) => x.id === id)).length, total = TOOLS.length, lv = trail.level(n);
    const nextTool = TOOLS.find((x) => !set.has(x.id) && ['edit', 'sign', 'merge', 'compress', 'organize', 'read', 'protect'].includes(x.id)) || TOOLS.find((x) => !set.has(x.id));
    const cloud = st.items.filter((x) => x.kind === 'cloud'), local = st.items.filter((x) => x.kind === 'local'), use = auth.usage;
    const bar = (v, max, label) => el('div', { class: 'trail-bar', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(max), 'aria-valuenow': String(v), 'aria-label': label }, el('i', { style: { width: Math.max(v ? 4 : 0, Math.min(100, (v / max) * 100)) + '%' } }));
    const tile = (cls, name, label, big, ...more) => el('div', { class: 'dash-tile ' + cls }, el('div', { class: 'dt-top' }, el('span', { class: 'dt-ic' }, icon(name, 20)), el('span', { class: 'dt-label', text: label })), el('div', { class: 'dt-big' }, document.createTextNode(big)), more);
    tiles.replaceChildren(
      tile('t-cloud', 'cloud-upload', 'In your account', String(cloud.length), use ? bar(use.bytes, use.quota, 'Storage used') : null, el('p', { class: 'muted', text: use ? `${fmtSize(use.bytes)} of ${fmtSize(use.quota)} used` : 'Encrypted on the server' })),
      tile('t-local', 'monitor', 'On this device', String(local.length), el('p', { class: 'muted', text: local.length ? `${fmtSize(local.reduce((n, x) => n + x.size, 0))}. Kept only in this browser.` : 'Recent results, kept only in this browser' }), local.length ? btn('Delete all', { class: 'ghost dt-free', icon: 'trash-2', onclick: async () => { if (await clearDevice()) load(); } }) : null),
      getSetting('trail', true) ? tile('t-trail', 'layers', 'Your trail', `${n} / ${total}`, bar(n, total, 'Tools used'), el('p', { class: 'muted dt-trail' }, el('span', { class: 'trail-rank', text: lv.name }), nextTool ? el('a', { class: 'inline', href: '#/' + nextTool.id }, el('span', { text: 'Next stop:' }), ' ', el('span', { text: nextTool.name })) : null)) : null);
    grid.querySelectorAll('.v2-link[data-tool]').forEach((a) => a.classList.toggle('used', set.has(a.dataset.tool)));
  };
  const draw = () => {
    drawTiles();
    const due = st.items.filter((x) => x.kind === 'cloud' && x.expires && daysLeft(x) <= 7).sort((a, b) => a.expires - b.expires).slice(0, 3);
    soon.hidden = !due.length;
    soon.replaceChildren(el('h2', {}, icon('clock', 18), el('span', { text: 'Deleting soon' })), el('div', { class: 'soon-list' }, due.map((x) => el('div', { class: 'soon-item' }, el('span', { class: 'f-ic' }, icon('file', 18)), el('span', { class: 'soon-name' }, document.createTextNode(x.name)), el('span', { class: 'pill-s bad', text: daysLeft(x) === 1 ? '1 day left' : `${daysLeft(x)} days left` }), act('Download ' + x.name, 'download', async () => download(await getFile(x, 'Getting your file…'), x.name))))));
    const q = st.q.trim().toLowerCase();
    let list = st.items.filter((x) => (st.where === 'all' || x.kind === st.where) && (!q || x.name.toLowerCase().includes(q)));
    list.sort(st.sort === 'name' ? (a, b) => a.name.localeCompare(b.name) : st.sort === 'size' ? (a, b) => b.size - a.size : (a, b) => b.when - a.when);
    const visible = list.slice(0, st.shown); for (const x of [...st.sel]) if (!st.items.includes(x)) st.sel.delete(x);
    const allOn = visible.length > 0 && visible.every((x) => st.sel.has(x));
    const head = el('div', { class: 'frow fhead', role: 'row' }, el('label', { class: 'f-allwrap', role: 'columnheader' }, el('input', { type: 'checkbox', class: 'f-check', 'aria-label': 'Select all files shown', checked: allOn, onchange: (e) => { visible.forEach((x) => e.target.checked ? st.sel.add(x) : st.sel.delete(x)); draw(); } }), el('span', { class: 'f-all', text: 'Select all' })),
      ['Name', 'Kept in', 'Size', 'Status', 'Changed', ''].map((h) => el('span', { role: 'columnheader', text: h })));
    const chosen = [...st.sel];
    bulk.hidden = !chosen.length;
    bulk.replaceChildren(el('strong', {}, document.createTextNode(chosen.length === 1 ? t('1 file selected') : t(`${chosen.length} files selected`))),
      btn('Download', { class: 'ghost', icon: 'download', onclick: async () => { try { if (chosen.length === 1) download(await getFile(chosen[0], 'Getting your file…'), chosen[0].name); else { const files = [], seen = new Map(); for (const x of chosen) { const k = seen.get(x.name) || 0; seen.set(x.name, k + 1); files.push({ name: k ? x.name.replace(/(\.[^.]+)?$/, ` (${k + 1})$1`) : x.name, blob: await getFile(x, 'Getting your files…') }); } download(await zipFiles(files), 'pdfmoosie-files.zip'); } } catch (e) { toast(e); } } }),
      btn('Delete', { class: 'ghost danger', icon: 'trash-2', onclick: async () => { const ok = await modal(chosen.length === 1 ? 'Delete 1 file?' : `Delete ${chosen.length} files?`, el('p', { class: 'muted', text: 'Files in your account are deleted for good. Files on this device are removed from the list.' }), [{ label: 'Cancel' }, { label: 'Delete', danger: true, value: () => true }]); if (!ok) return;
        let n = 0; for (const x of chosen) { try { await waitFor('Deleting…', x.del()); st.items = st.items.filter((y) => y !== x); n++; } catch (e) { toast(e); } } st.sel.clear(); draw(); if (n) toast(n === 1 ? '1 file deleted.' : `${n} files deleted.`, 'ok'); } }),
      el('button', { type: 'button', class: 'linkbtn', text: 'Clear selection', onclick: () => { st.sel.clear(); draw(); } }));
    const empty = !st.ready ? 'Loading your files…' : st.items.length ? 'No files match.' : 'No files yet. Use any tool and the result shows up here. Press the cloud button on a result to keep it in your account.';
    rows.replaceChildren(...[head, ...(list.length ? visible.map((x) => {
      const tool = TOOLS.find((y) => y.id === x.tool), d = daysLeft(x);
      const item = (label, name, fn, cls = '') => el('button', { type: 'button', class: 'umenu-item ' + cls, role: 'menuitem', onclick: async () => { st.menu = null; draw(); try { await fn(); } catch (e) { toast(e); } } }, icon(name, 18), el('span', { text: label }));
      const rowEl = el('div', { class: 'frow' + (st.sel.has(x) ? ' picked' : ''), role: 'row' },
        el('span', { role: 'cell' }, el('input', { type: 'checkbox', class: 'f-check', 'aria-label': 'Select ' + x.name, checked: st.sel.has(x), onchange: (e) => { if (e.target.checked) st.sel.add(x); else st.sel.delete(x); draw(); } })),
        el('div', { class: 'f-name', role: 'cell' }, el('span', { class: 'f-ic', 'data-group': tool ? tool.group : '' }, icon(tool ? tool.icon : 'file', 18)), el('div', {}, el('div', { class: 'result-name' }, document.createTextNode(x.name)), tool ? el('div', { class: 'muted', text: tool.name }) : null)),
        el('span', { role: 'cell' }, el('span', { class: 'pill-s ' + (x.kind === 'cloud' ? 'acct' : 'dev') }, icon(x.kind === 'cloud' ? 'cloud-upload' : 'monitor', 14), el('span', { text: x.kind === 'cloud' ? 'Account' : 'This device' }))),
        el('span', { class: 'f-size', role: 'cell' }, document.createTextNode(fmtSize(x.size))),
        el('span', { role: 'cell' }, x.kind === 'local' ? el('span', { class: 'pill-s', text: 'Until cleared' }) : el('button', { type: 'button', class: 'pill-s pill-btn ' + (d !== null && d <= 7 ? 'bad' : 'good'), title: 'Change how long this file is kept', onclick: () => keepFor(x) }, el('span', { text: d === null ? 'Kept' : d === 1 ? '1 day left' : `${d} days left` }), icon('chevron-down', 14))),
        el('span', { class: 'f-when muted', role: 'cell', text: ago(x.when) }),
        el('div', { class: 'f-acts', role: 'cell' }, act('Download ' + x.name, 'download', async () => download(await getFile(x, 'Getting your file…'), x.name)),
          el('div', { class: 'f-morewrap' }, btn('', { class: 'icon ghost f-more', icon: 'ellipsis', title: 'More actions for ' + x.name, 'aria-haspopup': 'menu', 'aria-expanded': String(st.menu === x), onclick: (e) => { e.stopPropagation(); st.menu = st.menu === x ? null : x; draw(); } }),
            st.menu === x ? el('div', { class: 'f-menu', role: 'menu' },
              pdf(x) ? item('Read', 'book-open', async () => { setPending(await getFile(x)); location.hash = '#/read'; }) : null,
              pdf(x) ? item('Edit', 'square-pen', async () => { setPending(await getFile(x)); location.hash = '#/edit'; }) : null,
              pdf(x) || /\.(jpe?g|png)$/i.test(x.name) ? item('Open with…', 'layout-grid', () => openWith(x), 'open-with') : null,
              item('Rename', 'pencil', async () => { const n = await askName(x.name); if (!n) return; x.name = await waitFor('Saving…', x.rename(n)); draw(); toast('File renamed.', 'ok'); }, 'rename'),
              x.kind === 'cloud' ? item('Keep for…', 'clock', () => keepFor(x), 'keep') : item('Save to my account', 'cloud-upload', async () => { const j = await waitFor('Saving to your account…', uploadDoc(await getFile(x))); toast(j.duplicate ? 'This file is already in your saved documents.' : 'Uploaded to your account.', j.duplicate ? 'info' : 'ok'); load(); }, 'to-cloud'),
              el('div', { class: 'umenu-sep' }),
              item(x.kind === 'cloud' ? 'Delete' : 'Remove', 'trash-2', async () => { if (x.kind === 'cloud' && !(await sureToDelete(x.name))) return; await waitFor('Deleting…', x.del()); st.items = st.items.filter((y) => y !== x); draw(); toast(x.kind === 'cloud' ? 'Deleted from your account.' : 'Removed from this device.', 'ok'); }, 'umenu-out danger')) : null))); rowEl._item = x; return rowEl;
    }) : [el('p', { class: 'muted f-empty', text: empty })]),
      list.length > st.shown ? el('button', { type: 'button', class: 'linkbtn more', text: `Show ${Math.min(8, list.length - st.shown)} more`, onclick: () => { st.shown += 8; draw(); } }) : null].filter(Boolean));
    swipeable();
  };
  // Phones: swipe a file to the left for Share and Delete, like a mail app.
  const share = async (x) => { const f = await getFile(x, 'Getting your file…'); if (navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f], title: x.name }); } catch { /* closed */ } } else download(f, x.name); };
  const swipeable = () => {
    if (!matchMedia('(pointer: coarse)').matches) return;
    rows.querySelectorAll('.frow:not(.fhead)').forEach((row, n) => {
      const x = row._item; if (!x || row.querySelector('.f-swipe')) return;
      row.append(el('div', { class: 'f-swipe', 'aria-hidden': 'true' },
        el('button', { type: 'button', class: 'sw-share', tabindex: '-1', onclick: (e) => { e.stopPropagation(); share(x).catch((er) => toast(er)); } }, icon('share-2', 18), el('span', { text: 'Share' })),
        el('button', { type: 'button', class: 'sw-del', tabindex: '-1', onclick: async (e) => { e.stopPropagation();
          if (x.kind === 'cloud' && !(await sureToDelete(x.name))) { row.style.transform = ''; return; }
          try { await waitFor('Deleting…', x.del()); st.items = st.items.filter((y) => y !== x); draw(); toast(x.kind === 'cloud' ? 'Deleted from your account.' : 'Removed from this device.', 'ok'); } catch (er) { toast(er); } } }, icon('trash-2', 18), el('span', { text: x.kind === 'cloud' ? 'Delete' : 'Remove' }))));
      let sx = 0, sy = 0, dx = 0, on = false;
      row.addEventListener('touchstart', (e) => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; dx = 0; on = null; rows.querySelectorAll('.frow.swiped').forEach((r) => { if (r !== row) { r.classList.remove('swiped'); r.style.transform = ''; } }); }, { passive: true });
      row.addEventListener('touchmove', (e) => { const mx = e.touches[0].clientX - sx, my = e.touches[0].clientY - sy; if (on === null) on = Math.abs(mx) > Math.abs(my) + 4; if (!on) return; dx = Math.max(-150, Math.min(0, mx + (row.classList.contains('swiped') ? -150 : 0))); row.style.transition = 'none'; row.style.transform = `translateX(${dx}px)`; }, { passive: true });
      row.addEventListener('touchend', () => { if (!on) return; row.style.transition = ''; const open = dx < -60; row.classList.toggle('swiped', open); row.style.transform = open ? 'translateX(-150px)' : ''; });
    });
  };
  const load = async () => {
    const rec = getSetting('recent', true) ? await recentList().catch(() => []) : []; const now = st.ready ? null : docsNow();
    const paint = (docs) => { st.items = [...rec.map((r) => ({ kind: 'local', name: r.name, size: r.size, when: r.when, tool: r.tool, blob: r.blob, rename: async (n) => { await recentRename(r.id, n); return n; }, del: () => recentDelete(r.id) })),
      ...docs.map((d) => ({ kind: 'cloud', name: d.name, size: d.size, when: d.created * 1000, tool: d.tool, expires: d.expires, doc: d, rename: (n) => renameDoc(d.id, n), del: () => deleteDoc(d.id) }))];
    st.ready = true; draw(); };
    // The list from last time shows at once; the fresh one replaces it only if something changed.
    if (now) paint(now); let docs = []; try { docs = await savedDocs(); } catch { /* offline or signed out: device files only */ }
    if (!now || JSON.stringify(now) !== JSON.stringify(docs)) paint(docs); else drawTiles();
  };
  const search = el('input', { class: 'input f-search', type: 'search', placeholder: 'Search files', 'aria-label': 'Search files', oninput: () => { st.q = search.value; st.shown = 8; draw(); } });
  const sort = select([['new', 'Newest first'], ['name', 'Name (A to Z)'], ['size', 'Largest first']], 'new'); sort.setAttribute('aria-label', 'Sort files'); sort.addEventListener('change', () => { st.sort = sort.value; draw(); });
  const where = el('div', { class: 'f-tabs', role: 'group', 'aria-label': 'Show files kept in' }, [['all', 'All'], ['cloud', 'Account'], ['local', 'This device']].map(([v, label]) => el('button', { type: 'button', class: 'f-tab' + (v === 'all' ? ' on' : ''), 'aria-pressed': String(v === 'all'), text: label, onclick: (e) => { st.where = v; st.shown = 8; where.querySelectorAll('.f-tab').forEach((b) => { b.classList.toggle('on', b === e.currentTarget); b.setAttribute('aria-pressed', String(b === e.currentTarget)); }); draw(); } })));
  window.addEventListener('pdfmoosie:trail', () => { if (tiles.isConnected) drawTiles(); });
  const page = el('div', { class: 'dash-files-page' },
    tiles, soon,
    el('section', { class: 'dash-files panel' }, el('div', { class: 'f-bar' }, el('h2', { text: 'Your files' }), where, el('div', { class: 'f-tools' }, search, sort, up, btn('Upload', { class: 'f-up', icon: 'cloud-upload', title: 'Upload a file from this device to your account', onclick: () => up.click() }))), bulk, auth.offline ? el('p', { class: 'notice info f-offline', text: 'You are offline, so only files on this device are listed. Your account files will appear when you reconnect.' }) : null, rows));
  let was = !!auth.offline; const onAuth = () => { if (!page.isConnected) { window.removeEventListener('pdfmoosie:auth', onAuth); return; } if (!signedIn()) { location.hash = '#/'; return; } if (was !== !!auth.offline) { was = !!auth.offline; route(); } };
  setTimeout(() => window.addEventListener('pdfmoosie:auth', onAuth));
  draw(); load(); queueMicrotask(() => watchIcons(page));
  return page;
}

// Words people type in "Type what you want", matched to a tool. The first match wins, so the more specific ones come first.
const ASK = [[/\bpdf (to|en) (word|docx?)\b\b/, 'pdf-to-word'], [/\bpdf (to|en) (excel|xlsx?|csv)\b/, 'pdf-to-excel'], [/(e-?book|epub|kindle)/, 'pdf-to-epub'], [/(digital(ly)? sign|certificate|signature num[eé]rique)/, 'digital-sign'], [/(check|verify|validate|v[eé]rifier).*signatures?/, 'check-signatures'], [/(blank|empty|vides?) pages?|pages vides/, 'remove-blank'], [/(repair|corrupt|damaged|r[eé]parer|ab[iî]m)/, 'repair'], [/(read aloud|listen|[eé]couter)/, 'listen'], [/(passport|id|visa) photos?|photo d.identit/, 'id-photo'], [/\bqr\b/, 'qr-code'], [/(booklet|livret)/, 'booklet'], [/(create|make|build|cr[eé]er).*(form|formulaire)/, 'form-maker'], [/\bsafe to send\b/, 'safe-to-send'], [/\bheic\b/, 'convert-image'], [/\bbates\b/, 'bates'], [/\b(rent(al)?|apartment|ircc|immigration|visa|application|checklist|package|location|logement|demande|candidature)\b(?!.*\bform)/, 'pack'], [/\b(jpe?g|png|image|picture|photo)s? (to|en) pdf\b/, 'jpg-to-pdf'], [/\bpdf (to|en) (jpe?g|png|image|picture|photo)/, 'pdf-to-jpg'], [/\b(delete|remove|supprimer|retirer)\b.*\bpages?\b/, 'delete-pages'], [/\bpage numbers?\b|\bnum[eé]ros? de page/, 'numbers'], [/\bunlock|d[eé]verrouill/, 'unlock'],
  [/\b(fill|forms?|formulaire|remplir)\b/, 'forms'], [/\bsign/, 'forms'], [/\b(smaller|shrink|compress|reduce|size|r[eé]duire|all[eé]ger)/, 'compress'], [/\b(merge|combine|join|fusionner|combiner)\b/, 'merge'], [/\b(split|diviser|s[eé]parer)\b/, 'split'], [/\b(rotat|pivoter|tourner)/, 'rotate'],
  [/\b(edit|change|fix|modifier|corriger)\b/, 'edit'], [/\b(read|view|open|look|lire|ouvrir)\b/, 'read'], [/\b(scan|num[eé]riser)/, 'scan'], [/\b(password|protect|lock|prot[eé]ger|mot de passe)\b/, 'protect'], [/\b(watermark|stamp)\b/, 'watermark'],
  [/\b(redact|black out|hide)\b/, 'redact'], [/\b(ocr|searchable)\b/, 'ocr'], [/\bcrop\b/, 'crop'],
  [/\bword\b/, 'word-to-pdf'], [/\bexcel\b/, 'excel-to-pdf'], [/\b(powerpoint|ppt|slides)\b/, 'pdf-to-ppt'], [/\bcompare\b/, 'compare']];

// A small picture of a file's first page. Files on this device always; saved files up to 3 MB, or 1 MB on a phone and never with Data Saver on.
// Each picture is made once and kept in this browser, so next time it shows at once.
const previews = new Map();
let previewLine = Promise.resolve();
const picKey = (x) => x.kind === 'cloud' ? 'c' + x.doc.id + '.' + x.size : 'l' + x.when + x.name;
function preview(x, box, fileOf) {
  const key = picKey(x), put = (src) => { if (src && box.isConnected) box.replaceChildren(el('img', { src, alt: '' })), box.classList.add('has'), box.classList.toggle('photo', /\.(jpe?g|png|webp|gif)$/i.test(x.name)); };
  if (previews.has(key)) { queueMicrotask(() => put(previews.get(key))); return; }
  const picture = /\.(jpe?g|png|webp|gif)$/i.test(x.name); if (!picture && !/\.pdf$/i.test(x.name)) return;
  picGet(key).then((kept) => { if (kept !== null) { previews.set(key, kept); put(kept); return; } makePreview(x, box, fileOf, key, put, picture); });
}
function makePreview(x, box, fileOf, key, put, picture) {
  if (x.size > 25e6 || (x.kind === 'cloud' && (x.size > (matchMedia('(max-width:860px)').matches ? 1e6 : 3e6) || navigator.connection?.saveData))) return;
  previewLine = previewLine.then(async () => {
    if (!box.isConnected) return; if (previews.has(key)) return put(previews.get(key));
    let src = null, got = false; try { const f = await fileOf(x), c = document.createElement('canvas'); got = true;
      if (picture) { const b = await createImageBitmap(f), k = Math.min(1, 360 / b.width); c.width = b.width * k; c.height = b.height * k; c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); src = c.toDataURL('image/webp', 0.8); }
      else { const pdf = await openPdfjs(new Uint8Array(await f.arrayBuffer())); try { src = (await renderPage(pdf, 1, { width: 360 })).canvas.toDataURL('image/webp', 0.8); } finally { pdf.destroy?.(); } } } catch { /* locked, damaged or offline: the drawn page stays */ }
    previews.set(key, src); put(src); if (got) picPut(key, src || ''); // an empty one means: no picture can be made, do not fetch it again
  });
}

// The page someone stopped on in the reader, when this browser knows it.
function readAt(x) { try { const k = x.name + '.' + x.size, at = +localStorage.getItem('pdftools.read.' + k) || 0, of = +localStorage.getItem('pdftools.readof.' + k) || 0; return at > 0 && of > 1 && at <= of ? { at, of } : null; } catch { return null; } }

const SHORT = { 'photo-details': 'Photo location', fingerprint: 'Fingerprint', 'split-stack': 'Split a stack', 'remove-repeats': 'Remove repeats', 'form-answers': 'Form to Excel', 'search-many': 'Search PDFs', 'split-half': 'Split in half', 'remove-blank': 'Remove blanks', 'fill-many': 'Fill for many', 'compress-office': 'Compress Office', 'extract-files': 'Attached files', 'hide-in-photo': 'Hide in picture', 'remove-hidden': 'Hidden data', pack: 'Paperwork', scan: 'Scan', split: 'Split', protect: 'Protect', compress: 'Compress', merge: 'Merge', edit: 'Edit' };
const QUICK = { pack: 'A checklist that fills itself', 'jpg-to-pdf': 'Photos into one PDF', scan: 'Paper to PDF', split: 'Take a PDF apart', protect: 'Add a password', forms: 'Complete and sign a form', compress: 'Smaller for email', merge: 'Several files into one', edit: 'Change text and images' };

let lastSay = null; // the line on screen: a quick redraw of the same visit keeps it
// Signed-in home: a greeting, "Type what you want", one card for what matters most right now, a few recent files and quick tools.
function dashHome() {
  const u = auth.user || {}, h = new Date().getHours(), hello = h >= 5 && h < 12 ? 'Good morning' : h >= 12 && h < 18 ? 'Good afternoon' : 'Good evening';
  const pick = el('input', { type: 'file', accept: 'application/pdf,.pdf,image/*,.heic,.docx,.xlsx', multiple: true, hidden: true, onchange: () => { const f = [...pick.files]; pick.value = ''; incoming(f, true); } });
  const st = { items: [] };
  const isPdf = (x) => /\.pdf$/i.test(x.name);
  const fileOf = async (x) => x.kind === 'local' ? new File([x.blob], x.name, { type: x.blob.type || 'application/pdf' }) : new File([await fetchDoc(x.doc)], x.name, { type: x.doc.mime });
  const openIn = async (x, id) => { const done = showOpening(); try { setPending(await fileOf(x)); location.hash = '#/' + id; } catch (e) { toast(e); } done(); };
  const open = async (x) => { if (isPdf(x)) return openIn(x, 'read'); const go = await chooseTool(x.name, false); if (go) openIn(x, go); };
  const days = (x) => x.expires ? Math.max(1, Math.ceil((x.expires - Date.now() / 1000) / 86400)) : null;
  const fileIcon = (x) => { const tl = TOOLS.find((y) => y.id === x.tool); return icon(tl ? tl.icon : isPdf(x) ? 'file-text' : 'file', 18); };
  const hero = el('section', { class: 'hc', 'aria-live': 'polite' }), recent = el('div', { class: 'hm-recent' }), quick = el('div', { class: 'hm-quick' });
  const lines = () => [el('i'), el('i'), el('i'), el('i', { class: 'short' })];
  const thumb = (x) => { const b = el('div', { class: 'hc-page' + (x ? '' : ' empty'), 'aria-hidden': 'true' }, x ? lines() : icon('file-plus', 26)); if (x) preview(x, b, fileOf); return b; };
  const drawHero = () => {
    const items = st.items, due = items.filter((x) => x.kind === 'cloud' && x.expires && days(x) <= 3).sort((a, b) => a.expires - b.expires)[0], last = items[0];
    if (!st.ready) { hero.className = 'hc'; hero.replaceChildren(el('p', { class: 'hc-meta', text: 'Loading your files…' })); return; }
    if (!items.length) {
      hero.className = 'hc start'; hero.replaceChildren(thumb(), el('span', { class: 'hc-pill', text: 'Start here' }), el('h2', { class: 'hc-title', text: 'Open your first PDF' }), el('p', { class: 'hc-meta', text: 'It opens on your device. Nothing is uploaded.' }),
        el('div', { class: 'hc-acts' }, el('button', { type: 'button', class: 'hc-cta', onclick: () => pick.click() }, icon('plus', 18), el('span', { text: 'Select a file' })))); return;
    }
    if (due) {
      const max = u.keeps_files ? 0 : (u.retention_days || 30);
      hero.className = 'hc due'; hero.replaceChildren(thumb(due), el('span', { class: 'hc-pill', text: days(due) === 1 ? 'Deleted tomorrow' : `Deleted in ${days(due)} days` }), el('h2', { class: 'hc-title' }, document.createTextNode(due.name)), el('p', { class: 'hc-meta' }, el('span', { text: 'Saved in your account' }), document.createTextNode(' · ' + fmtSize(due.size))),
        el('div', { class: 'hc-acts' }, el('button', { type: 'button', class: 'hc-cta', onclick: async () => { try { due.expires = await setDocExpiry(due.doc.id, max); toast(max ? `Kept for ${max} more days.` : 'Kept until you delete it.', 'ok'); drawHero(); } catch (e) { toast(e); } } }, icon('clock', 18), el('span', { text: 'Keep it' })),
          el('button', { type: 'button', class: 'hc-link', text: 'Open', onclick: () => open(due) }))); return;
    }
    const rd = readAt(last), tl = rd ? { name: `Page ${rd.at} of ${rd.of}` } : TOOLS.find((y) => y.id === last.tool), fresh = Date.now() - last.when < 86400000;
    hero.className = 'hc';
    hero.replaceChildren(thumb(last), el('span', { class: 'hc-pill', text: fresh ? 'Pick up where you left off' : 'Last file' }), el('h2', { class: 'hc-title' }, document.createTextNode(last.name)),
      el('p', { class: 'hc-meta' }, [tl ? tl.name : null, fmtSize(last.size), ago(last.when)].filter(Boolean).flatMap((v, n) => [n ? document.createTextNode(' · ') : null, el('span', { text: v })]).filter(Boolean)),
      rd ? el('div', { class: 'hc-bar', 'aria-hidden': 'true' }, el('i', { style: { width: Math.max(4, Math.round(rd.at / rd.of * 100)) + '%' } })) : null,
      el('div', { class: 'hc-acts' }, el('button', { type: 'button', class: 'hc-cta', onclick: () => open(last) }, icon(isPdf(last) ? 'book-open' : 'arrow-up-right', 18), el('span', { text: 'Open' })),
        isPdf(last) ? el('button', { type: 'button', class: 'hc-link', text: 'Sign', onclick: () => openIn(last, 'forms') }) : null,
        isPdf(last) ? el('button', { type: 'button', class: 'hc-link', text: 'Shrink', onclick: () => openIn(last, 'compress') }) : null,
        el('button', { type: 'button', class: 'hc-link', text: 'More', onclick: async () => { const go = await chooseTool(last.name, isPdf(last)); if (go) openIn(last, go); } })));
  };
  const drawRecent = () => {
    if (!st.ready) { recent.replaceChildren(); return; }
    const rest = st.items.slice(1, 6), n = st.items.length ? rest.length : 2;
    recent.replaceChildren(el('div', { class: 'hm-head' }, el('h2', { text: st.items.length ? 'Recent' : 'Or try' }), st.items.length ? el('a', { href: '#/files', class: 'hm-all', text: 'All files' }) : null),
      el('div', { class: 'hm-cards' }, st.items.length ? rest.map((x) => { const pv = el('span', { class: 'hm-pv', 'aria-hidden': 'true' }, el('span', { class: 'hm-sheet' }, lines())); preview(x, pv.firstChild, fileOf);
        return el('button', { type: 'button', class: 'hm-card', title: x.name, onclick: () => open(x) }, pv, el('span', { class: 'hm-ic' }, fileIcon(x)), el('span', { class: 'hm-name' }, document.createTextNode(x.name)), el('span', { class: 'hm-when', text: ago(x.when) })); })
        : [['scan', 'camera', 'Scan paper', 'With your camera'], ['jpg-to-pdf', 'image', 'Photo to PDF', 'From your pictures']].map(([id, ic2, a, b]) => el('a', { class: 'hm-card try', href: '#/' + id }, el('span', { class: 'hm-pv big', 'aria-hidden': 'true' }, icon(ic2, 34)), el('span', { class: 'hm-ic' }, icon(ic2, 18)), el('span', { class: 'hm-name', text: a }), el('span', { class: 'hm-when', text: b }))),
        el('button', { type: 'button', class: 'hm-drop' + (n >= 3 ? ' f4' : '') + (n >= 5 ? ' f6' : ''), onclick: () => pick.click() }, icon('file-plus', 28), el('span', { class: 'hm-dt', text: 'Drop a file here' }), el('span', { class: 'hm-when', text: 'or click to select one' }))));
    recent.style.setProperty('--n4', String(Math.min(n, 3) + 1)); recent.style.setProperty('--n6', String(Math.min(n, 5) + 1));
  };
  const drawQuick = () => {
    const seen = []; for (const x of st.items) if (x.tool && !seen.includes(x.tool) && TOOLS.some((y) => y.id === x.tool)) seen.push(x.tool);
    const ids = [...seen.slice(0, 4), 'edit', 'forms', 'compress', ...(matchMedia('(max-width:860px)').matches ? ['scan', 'merge'] : ['merge', 'scan']), 'pack', 'jpg-to-pdf', 'split', 'protect'].filter((v, i, a) => a.indexOf(v) === i).slice(0, 8);
    quick.replaceChildren(el('div', { class: 'hm-head' }, el('h2', { text: 'Quick tools' }), el('a', { href: '#/tools', class: 'hm-all' }, document.createTextNode(`${t('All tools')} (${TOOLS.length})`))),
      el('div', { class: 'hm-tools' }, ids.map((id) => { const x = TOOLS.find((y) => y.id === id); return el('a', { class: 'hm-tool', href: '#/' + id, 'data-tool': id, 'data-group': x.group }, el('span', { class: 'hm-tic' }, icon(x.icon, 24)), el('span', { class: 'hm-tx' }, el('span', { class: 'hm-tn', text: SHORT[id] || x.name }), el('span', { class: 'hm-tb', text: QUICK[id] || x.blurb }))); })));
  };
  // Type what you want: tools and files that match, as a short list. Enter opens the first one.
  const ask = el('input', { class: 'hm-ask-in', type: 'search', autocomplete: 'off', placeholder: t('Type what you want, like "sign the lease"'), 'aria-label': 'Type what you want to do', 'aria-controls': 'hm-sug' });
  const sug = el('div', { class: 'hm-sug', id: 'hm-sug', role: 'listbox', hidden: true });
  const suggest = () => {
    const q = ask.value.trim().toLowerCase(); if (!q) { sug.hidden = true; sug.replaceChildren(); return []; }
    const words = q.split(/\s+/).filter((w) => w.length > 2 && !['the', 'and', 'for', 'this', 'that', 'my', 'want', 'make', 'into', 'with', 'pdf', 'file', 'files'].includes(w));
    const tool = (ASK.find(([re]) => re.test(q)) || [])[1];
    const byName = TOOLS.filter((x) => words.some((w) => x.name.toLowerCase().includes(w)));
    const file = st.items.find((x) => words.some((w) => x.name.toLowerCase().includes(w)));
    const out = [];
    if (tool && file && (isPdf(file) || tool === 'compress')) out.push({ label: `${t(TOOLS.find((y) => y.id === tool).name)}: ${file.name}`, ic: TOOLS.find((y) => y.id === tool).icon, go: () => openIn(file, tool) });
    if (tool) out.push({ label: t(TOOLS.find((y) => y.id === tool).name), ic: TOOLS.find((y) => y.id === tool).icon, go: () => { location.hash = '#/' + tool; } });
    for (const x of byName) if (x.id !== tool) out.push({ label: t(x.name), ic: x.icon, go: () => { location.hash = '#/' + x.id; } });
    for (const x of st.items.filter((y) => words.some((w) => y.name.toLowerCase().includes(w))).slice(0, 3)) out.push({ label: x.name, ic: 'file-text', file: true, go: () => open(x) });
    const list = out.slice(0, 6);
    sug.replaceChildren(...(list.length ? list.map((o, n) => el('button', { type: 'button', role: 'option', class: 'hm-opt' + (n ? '' : ' first'), onclick: () => o.go() }, icon(o.ic, 18), o.file ? el('span', {}, document.createTextNode(o.label)) : el('span', { text: o.label }))) : [el('p', { class: 'muted hm-noopt', text: 'No tool matches. Try words like sign, shrink, merge or scan.' })]));
    sug.hidden = false; return list;
  };
  ask.addEventListener('input', suggest);
  ask.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); const l = suggest(); if (l[0]) l[0].go(); } else if (e.key === 'Escape') { ask.value = ''; suggest(); } });
  ask.addEventListener('blur', () => setTimeout(() => { sug.hidden = true; }, 200));
  const slash = (e) => { if (!ask.isConnected) { removeEventListener('keydown', slash); return; } if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '') && !document.activeElement?.isContentEditable) { e.preventDefault(); ask.focus(); } };
  addEventListener('keydown', slash);
  const load = async () => {
    const rec = getSetting('recent', true) ? await recentList().catch(() => []) : []; const now = docsNow();
    const paint = (docs, sure) => { st.items = [...rec.map((r) => ({ kind: 'local', name: r.name, size: r.size, when: r.when, tool: r.tool, blob: r.blob })), ...docs.map((d) => ({ kind: 'cloud', name: d.name, size: d.size, when: d.created * 1000, tool: d.tool, expires: d.expires, doc: d }))].sort((a, b) => b.when - a.when);
    if (sure) picKeep(new Set(st.items.map(picKey)));
    st.ready = true; if (!st.items.length && !usedN) setSays(0); drawHero(); drawRecent(); drawQuick(); };
    if (now) paint(now); let docs = [], sure = false; try { docs = await savedDocs(); sure = true; } catch { /* offline: device files only */ }
    if (!now || JSON.stringify(now) !== JSON.stringify(docs)) paint(docs, sure);
  };
  // Moosie's line: plain words, a different one each time the home opens. Which one comes next is remembered in this browser.
  const set = trail.used(), usedN = TOOLS.filter((x) => set.has(x.id)).length, line = el('h1', { class: 'say-line' });
  // On phones the line always takes two lines of room, so nothing below it moves; a long one is set a little smaller to fit.
  const setSays = (files) => { if (!lastSay || Date.now() - lastSay.when > 4000 || !files) lastSay = { when: Date.now(), o: nextLine({ used: usedN, total: TOOLS.length, phone: matchMedia('(max-width:860px)').matches, first: !files }) }; const o = lastSay.o;
    line.replaceChildren(document.createTextNode(lang() === 'fr' ? o.fr : o.en)); line.style.fontSize = ''; requestAnimationFrame(() => { if (!line.isConnected || !matchMedia('(max-width:860px)').matches) return; for (let px = 19; px >= 15; px--) { const st = getComputedStyle(line), rg = document.createRange(); rg.selectNodeContents(line); if (rg.getBoundingClientRect().height <= parseFloat(st.lineHeight) * 2.2) break; line.style.fontSize = px + 'px'; } }); };
  const page = el('div', { class: 'dash hm' }, pick,
    el('div', { class: 'hm-top' }, skyScene(), el('div', { class: 'hm-hello' }, el('p', { class: 'say-who' }, document.createTextNode(t(hello) + (u.first_name ? ', ' + u.first_name : '')), auth.offline ? el('span', { class: 'pill-s off-pill', text: 'Offline' }) : null), line),
    el('div', { class: 'hm-row' }, el('div', { class: 'hm-ask' }, icon('sparkles', 18), ask, el('kbd', { class: 'hm-kbd', text: '/' }), sug), el('button', { type: 'button', class: 'btn primary hm-open', onclick: () => pick.click() }, icon('plus', 18), el('span', { text: 'Open a PDF' })))),
    hero, quick, recent);
  season?.dressHome(page); setSays(1);
  let over = 0; const drops = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
  page.addEventListener('dragenter', (e) => { if (drops(e)) { e.preventDefault(); over++; page.classList.add('dropping'); } }); page.addEventListener('dragover', (e) => { if (drops(e)) e.preventDefault(); });
  page.addEventListener('dragleave', () => { if (over && !--over) page.classList.remove('dropping'); }); page.addEventListener('drop', (e) => { if (!drops(e)) return; e.preventDefault(); over = 0; page.classList.remove('dropping'); incoming([...e.dataTransfer.files], true); });
  drawHero(); drawRecent(); drawQuick(); load();
  return page;
}

// The Tools page: every tool, with chips to narrow by kind.
const SHELF = { Read: 'Read and compare', Organize: 'Pages: merge, split, reorder', Edit: 'Write, sign and mark up', Forms: 'Make and fill forms', Optimize: 'Smaller and searchable', Convert: 'To and from PDF', Images: 'Pictures and photos', Security: 'Lock, sign and stay private' };
const USES = 'pdfmoosie.uses';
const uses = () => { try { const o = JSON.parse(localStorage.getItem(USES) || '{}'); return o && typeof o === 'object' ? o : {}; } catch { return {}; } };
// Everyday words people type that are not in a tool's name.
const ALSO = { 'jpg-to-pdf': 'photo picture jpg jpeg png heic', scan: 'photo picture paper camera id card receipt', pack: 'rental immigration ircc visa job school application checklist upload', 'compress-image': 'photo picture', 'pdf-to-jpg': 'photo picture jpg png', compress: 'reduce shrink email', protect: 'encrypt lock', metadata: 'author private details', redact: 'hide black out', edit: 'change text', forms: 'fill form tick', 'word-to-pdf': 'docx', 'excel-to-pdf': 'xlsx spreadsheet', 'pdf-to-ppt': 'slides', ocr: 'searchable copy text', organize: 'reorder move', 'listen': 'read aloud voice speak audio', 'search-many': 'find word all files', 'word-count': 'count characters pages', 'print-check': 'preflight dpi fonts', 'access-check': 'aoda wcag tagged screen reader', 'reverse': 'backwards order', 'nup': 'n-up 2 up save paper handout', 'booklet': 'fold brochure print', 'resize-pages': 'letter a4 paper size scale', 'margins': 'border space notes binding', 'split-half': 'book scan a3 spread', 'mix': 'alternate interleave duplex fronts backs', 'split-size': 'mb limit email parts', 'split-stack': 'separator batch scan blank', 'remove-blank': 'empty delete', 'remove-repeats': 'duplicate same', 'flip': 'mirror transfer', 'long-page': 'single continuous', 'bookmarks': 'outline contents chapters', 'bates': 'legal stamp case evidence', 'letterhead': 'background logo overlay', 'id-copy': 'passport licence copy for watermark fraud', 'attach': 'embed attachment', 'properties': 'title author metadata', 'remove-comments': 'annotations notes highlights', 'form-maker': 'fillable fields create', 'fill-many': 'mail merge excel batch certificates', 'form-answers': 'export data collect csv', 'copy-answers': 'carry forward yearly', 'grayscale': 'grayscale black white ink', 'straighten': 'deskew crooked tilt', 'clean-scan': 'shadow background whiten', 'repair': 'broken corrupt damaged fix', 'pdf-to-word': 'docx editable', 'pdf-to-excel': 'xlsx csv table statement', 'pdf-to-epub': 'epub kindle kobo ebook', 'pdf-to-markdown': 'md ai chatgpt notes', 'extract-images': 'photos logos save', 'extract-files': 'attachment embedded', 'email-to-pdf': 'eml message proof', 'html-to-pdf': 'html website', 'markdown-to-pdf': 'md readme', 'convert-image': 'heic to jpg png webp iphone', 'resize-image': 'pixels dimensions', 'id-photo': 'passport visa 2x2 35x45', 'hide-in-photo': 'blur pixelate censor face', 'photo-details': 'exif gps metadata', 'image-to-text': 'ocr screenshot copy', 'signature-maker': 'transparent png sign', 'qr-code': 'wifi link barcode', 'digital-sign': 'certificate p12 pfx sign seal', 'check-signatures': 'validate verify signed', 'safe-to-send': 'leak check sin private hidden', 'remove-hidden': 'sanitize scripts clean', 'fingerprint': 'sha-256 hash checksum compare' };
const brief = (x) => lang() === 'fr' || x.group === 'Convert' ? x.name : x.name.replace(/ PDFs?$/, '');
// Tools on shelves by what they are for, the ones used most first, and a box that understands plain words such as "smaller".
function toolsPage(root) {
  const count = uses(), mine = TOOLS.filter((x) => count[x.id] > 0).sort((a, b) => count[b.id] - count[a.id]).slice(0, 4), first = mine.length ? [...mine, ...['edit', 'forms', 'compress', 'merge'].map((id) => TOOLS.find((x) => x.id === id))].filter((x, n, a) => a.indexOf(x) === n).slice(0, 4) : ['edit', 'forms', 'compress', 'merge'].map((id) => TOOLS.find((x) => x.id === id));
  const card = (x) => el('a', { class: 'card v2-link tool-card', href: '#/' + x.id, 'data-tool': x.id, 'data-group': x.group, 'aria-label': t(x.name) },
    el('span', { class: 'tc-head' }, el('span', { class: 'tc-ic' }, icon(x.icon, 22)), el('span', { class: 'card-name' }, el('span', { class: 'cn-full', text: x.name }), el('span', { class: 'cn-short', 'aria-hidden': 'true', text: brief(x) })), el('span', { class: 'done-dot', title: 'You have used this tool' }, icon('check', 12))), el('span', { class: 'card-blurb', text: x.blurb }));
  const shelf = (title, list, cls = '') => el('section', { class: 'shelf ' + cls }, el('h2', { text: title }), el('div', { class: 'tool-grid' }, list.map(card)));
  const find = el('input', { class: 'hm-ask-in', type: 'search', autocomplete: 'off', placeholder: t('Find a tool, like "smaller" or "sign"'), 'aria-label': 'Find a tool' }), none = el('p', { class: 'muted shelf-none', hidden: true, text: 'No tool matches. Try words like sign, shrink, merge or scan.' });
  const box = el('div', { class: 'tools-page' }, el('div', { class: 'hm-ask tools-find' }, icon('search', 18), find), shelf(mine.length ? 'You use these most' : 'Good to start with', first, 'most'), GROUPS.map((g) => shelf(SHELF[g], TOOLS.filter((x) => x.group === g))), none);
  const hits = () => { const q = find.value.trim().toLowerCase(), said = (ASK.find(([re]) => re.test(q)) || [])[1], words = q.split(/\s+/).filter((w) => w.length > 1 && w !== 'pdf'); let n = 0;
    box.querySelectorAll('.shelf').forEach((sh) => { const top = sh.classList.contains('most'); let some = false; sh.querySelectorAll('.tool-card').forEach((c) => { const x = TOOLS.find((y) => y.id === c.dataset.tool), on = !q || (!top && (x.id === said || (words.length > 0 && words.every((w) => t(x.name).toLowerCase().includes(w) || t(x.blurb).toLowerCase().includes(w) || (ALSO[x.id] || '').includes(w))))); c.hidden = !on; if (on) { some = true; n++; } }); sh.hidden = !some; }); none.hidden = n > 0; };
  find.addEventListener('input', hits); find.addEventListener('keydown', (e) => { if (e.key === 'Enter') { const c = box.querySelector('.shelf:not([hidden]) .tool-card:not([hidden])'); if (c && find.value.trim()) c.click(); } });
  root.append(box); const set = trail.used(); box.querySelectorAll('.tool-card').forEach((c) => c.classList.toggle('used', set.has(c.dataset.tool)));
}

// Me: one place for everything about the person. On phones it replaces the menu behind the picture.
async function mePage(root) {
  const body = el('div', { class: 'tool-body me-page' }); root.append(body);
  const draw = () => {
    const u = auth.user; if (!u || !body.isConnected) return; const use = auth.usage, name = [u.first_name, u.last_name].filter(Boolean).join(' ');
    const inner = (ic2, title, sub, cls) => [el('span', { class: 'me-ic' + (cls || '') }, icon(ic2, 20)), el('span', { class: 'me-tx' }, el('span', { class: 'me-t', text: title }), sub ? el('span', { class: 'me-s' }, typeof sub === 'string' ? el('span', { text: sub }) : sub) : null)];
    const link = (href, ic2, title, sub) => el('a', { class: 'me-row', href }, inner(ic2, title, sub), icon('chevron-right', 18)), act = (ic2, title, sub, fn, cls = '') => el('button', { type: 'button', class: 'me-row ' + cls, onclick: fn }, inner(ic2, title, sub), cls ? null : icon('chevron-right', 18));
    body.replaceChildren(...[
      el('a', { class: 'me-card me-who', href: '#/account' }, avatar(u, 60), el('span', { class: 'me-tx' }, el('span', { class: 'me-name' }, document.createTextNode(name || u.email)), name ? el('span', { class: 'me-s' }, document.createTextNode(u.email)) : null), el('span', { class: 'me-edit', text: 'Edit' })),
      auth.offline ? el('p', { class: 'notice me-off', text: 'You are offline. Account features return when you reconnect.' }) : null,
      el('div', { class: 'me-card' }, link('#/account', 'user', 'Account', 'Name, picture, password'), link('#/files', 'folder', 'Storage', use ? document.createTextNode(`${fmtSize(use.bytes)} ${t('of')} ${fmtSize(use.quota)}`) : 'Files saved in your account'), link('#/settings', 'settings', 'Settings', 'Look, sky, language, accessibility'), u.admin ? link('#/admin', 'users', 'Administrator', 'Visitors and accounts') : null),
      el('div', { class: 'me-card' }, act('sparkles', "What's new", document.createTextNode(`Version ${versionInfo().version}`), whatsNew), act('mail', 'Send feedback', null, sendFeedback)),
      el('div', { class: 'me-card' }, act('log-out', 'Sign out', null, signOut, 'out')),
      el('div', { class: 'me-legal' }, [['about', 'About'], ['privacy', 'Privacy'], ['terms', 'Terms']].map(([h, x]) => el('a', { href: '#/' + h, text: x })))].filter(Boolean));
  };
  draw(); await auth.ready; if (!auth.user) { location.hash = '#/login'; return; } draw();
  const again = () => { if (body.isConnected) draw(); else window.removeEventListener('pdfmoosie:auth', again); }; window.addEventListener('pdfmoosie:auth', again);
}

// Phones, signed in: a tab bar at the bottom, like an app. The middle button opens a file from anywhere.
const tabPick = el('input', { type: 'file', accept: 'application/pdf,.pdf,image/*,.heic,.docx,.xlsx', multiple: true, hidden: true, onchange: () => { const f = [...tabPick.files]; tabPick.value = ''; incoming(f, true); } });
const tabbar = el('nav', { class: 'tabbar', 'aria-label': 'Main' }, tabPick,
  [['', 'house', 'Home'], ['files', 'folder', 'Files'], [null], ['tools', 'layout-grid', 'Tools'], ['me', 'user', 'Me']].map(([id, ic2, label]) => id === null
    ? el('button', { type: 'button', class: 'tab-add', 'aria-label': 'Open a file', onclick: () => tabPick.click() }, icon('plus', 26))
    : el('a', { class: 'tab', href: '#/' + id, 'data-id': id }, icon(ic2, 21), el('span', { text: label }))));
document.body.append(tabbar);
const TAB_PAGES = ['', 'files', 'tools', 'me', 'account', 'settings'], UNDER_ME = ['account', 'settings'];
function syncTabbar(id) { const on = signedIn() && TAB_PAGES.includes(id || ''); document.body.classList.toggle('has-tabbar', on); document.body.classList.toggle('is-signed', signedIn()); tabbar.querySelectorAll('.tab').forEach((a) => a.classList.toggle('on', a.dataset.id === (UNDER_ME.includes(id) ? 'me' : id || ''))); drawMeTab(); }
// The Me tab shows the person's own picture or initials.
let meTab = '';
function drawMeTab() { const u = auth.user, key = u ? [u.first_name, u.last_name, (u.avatar || '').length, u.email].join('|') : ''; if (key === meTab) return; meTab = key; const a = tabbar.querySelector('[data-id=me]'); a.replaceChildren(u ? avatar(u, 24) : icon('user', 21), el('span', { text: 'Me' })); }

// The site footer, shared by the home page and the guides.
function siteFoot() {
  const promise = (ic, text) => el('li', {}, icon(ic, 22), el('span', { text }));
  return el('footer', { class: 'sitefoot v2-foot slimfoot' }, el('div', { class: 'wrap' },
    el('ul', { class: 'trust', 'aria-label': 'Why PDFMoosie' }, promise('lock', 'Files stay on your device'), promise('gift', 'Free, no ads'), promise('maple', 'Made in Canada')),
    el('nav', { class: 'foot-links', 'aria-label': 'Company' }, el('a', { href: '#/guides', text: 'Guides' }), el('a', { href: '#/about', text: 'About us' }), el('a', { href: '#/privacy', text: 'Privacy' }), el('a', { href: '#/terms', text: 'Terms' }), contactLink('Contact'), canAddExtension() ? extLink('Chrome extension', '') : null),
    el('div', { class: 'fine' }, el('span', { text: '© 2026 PDFMoosie' }), el('span', { class: 'fine-links' }, langButton(), themeButton()))));
}

function home() {
  const { stage, look } = moosieStage();
  const aic = ic;
  const pick = el('input', { type: 'file', accept: 'application/pdf,.pdf', hidden: true, onchange: () => openInEditor(pick.files[0]) });
  const readPick = el('input', { type: 'file', accept: 'application/pdf,.pdf', hidden: true, onchange: () => { if (readPick.files[0]) { setPending(readPick.files[0]); location.hash = '#/read'; } } });
  const navBtn = (label, id) => el('a', { href: '#/', text: label, onclick: (e) => { e.preventDefault(); scrollTo(id); } });
  const logo = (src) => el('a', { class: 'brand', href: '#/', 'aria-label': SITE.name + ' home' }, el('img', { src, alt: SITE.name }));
  const tool = (id) => TOOLS.find((x) => x.id === id);

  // Product showcase: real screens of the app, switched with tabs.
  const SHOTS = [['edit', 'Edit', 'Change the words already on the page. The document keeps its own font.'], ['sign', 'Sign', 'Draw your signature, type it in one of 12 handwriting styles or upload it, then place it on any page.'], ['organize', 'Organize', 'Drag pages into order, rotate, duplicate or remove them.'], ['read', 'Read', 'A calm reader with search, thumbnails, bookmarks and night mode.']];
  const shotImg = el('img', { class: 'shot-img', src: 'assets/shots/edit.webp', alt: 'The PDFMoosie editor with a document open', width: 1600, height: 965 });
  // The other screens are fetched quietly once the page has settled, or as soon as a pointer nears the tabs, so switching shows them at once.
  const shots = {}; let shotNow = 'edit';
  const getShot = (id) => shots[id] ||= (() => { const im = new Image(); im.src = `assets/shots/${id}.webp`; return im.decode().then(() => im.src).catch(() => { delete shots[id]; return `assets/shots/${id}.webp`; }); })();
  const showShot = (id) => { shotNow = id; getShot(id).then((src) => { if (shotNow === id) shotImg.src = src; }); };
  const warmShots = () => { for (const [id] of SHOTS) getShot(id); };
  if (!navigator.connection?.saveData) { const soon = () => setTimeout(() => { if (shotImg.isConnected) warmShots(); }, 1200); if (document.readyState === 'complete') soon(); else window.addEventListener('load', soon, { once: true }); }
  const shotNote = el('p', { class: 'shot-note', text: SHOTS[0][2] });
  const tabs = el('div', { class: 'shot-tabs', role: 'tablist', 'aria-label': 'Product tour', onpointerenter: () => warmShots() }, SHOTS.map(([id, label, note], n) => el('button', { type: 'button', role: 'tab', class: 'shot-tab' + (n ? '' : ' on'), 'aria-selected': String(!n), text: label,
    onclick: (e) => { tabs.querySelectorAll('.shot-tab').forEach((b) => { b.classList.toggle('on', b === e.currentTarget); b.setAttribute('aria-selected', String(b === e.currentTarget)); }); showShot(id); shotNote.textContent = t(note); } })));

  const hero = el('section', { class: 'v2-hero' }, el('div', { class: 'wrap' },
    el('h1', { text: 'Every PDF task, in one private workspace' }),
    el('p', { class: 'v2-lede', text: `Edit, sign, organize, convert and protect documents with ${TOOLS.length} tools. Your files are processed on your own device, so nothing is uploaded unless you choose to save it.` }),
    el('div', { class: 'v2-cta' }, pick, readPick, btn('Open a PDF', { class: 'primary xl', icon: 'upload', iconSize: 20, onclick: () => pick.click() }), btn('Read a PDF', { class: 'xl v2-main2', icon: 'book-open', iconSize: 20, onclick: () => readPick.click() })),
    el('p', { class: 'v2-free' }, 'Free to use. No account needed. ', el('a', { class: 'inline', href: '#/', text: `See all ${TOOLS.length} tools`, onclick: (e) => { e.preventDefault(); scrollTo('tools'); } })),
    el('div', { class: 'v2-show' }, tabs, el('div', { class: 'shot-frame' }, el('div', { class: 'shot-bar', 'aria-hidden': 'true' }, el('i'), el('i'), el('i'), el('span', { text: 'pdfmoosie.com' })), shotImg), shotNote)));
  season?.dressHero(hero, () => route());

  const recentHost = el('div', { class: 'wrap' }); renderRecent(recentHost);

  // Your trail: which tools you have used, a level, and badges. Kept in this browser only.
  const trailBox = el('div', { class: 'trail-info' });
  const drawTrail = () => {
    const set = trail.used(), n = [...set].filter((id) => tool(id)).length, total = TOOLS.length, lv = trail.level(n), have = new Set(trail.earned(set, total).map((b) => b.id));
    const nextTool = TOOLS.find((x) => !set.has(x.id) && ['edit', 'sign', 'merge', 'compress', 'organize', 'read', 'protect'].includes(x.id)) || TOOLS.find((x) => !set.has(x.id));
    trailBox.replaceChildren(
      el('p', { class: 'trail-level' }, el('span', { class: 'trail-rank', text: lv.name }), el('span', { class: 'trail-count' }, document.createTextNode(`${n} / ${total}`))),
      el('h2', { text: n ? 'Your trail so far' : 'Start your trail' }),
      el('p', { class: 'v2-sub', text: n ? 'Every tool you use is marked on your trail. Collect them all to become a Full Moose.' : 'Use a tool and Moosie marks it on your trail. Collect badges as you go.' }),
      el('div', { class: 'trail-bar', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(total), 'aria-valuenow': String(n), 'aria-label': 'Tools used' }, el('i', { style: { width: Math.max(n ? 4 : 0, (n / total) * 100) + '%' } })),
      el('ul', { class: 'badges' }, trail.BADGES.map((b) => el('li', { class: 'badge' + (have.has(b.id) ? ' got' : ''), title: b.hint }, el('span', { class: 'badge-ic' }, aic(have.has(b.id) ? b.icon : 'lock', 20)), el('strong', { text: b.name }), el('span', { text: b.hint })))),
      nextTool ? el('p', { class: 'trail-next' }, el('span', { text: n ? 'Next stop:' : 'Good first stop:' }), ' ', el('a', { class: 'btn v2-ghost', href: '#/' + nextTool.id }, icon(nextTool.icon, 18), el('span', { text: nextTool.name }))) : el('p', { class: 'trail-next' }, el('strong', { text: 'You have used every tool. Moosie is impressed.' })));
    document.querySelectorAll('.v2-link[data-tool]').forEach((a) => a.classList.toggle('used', set.has(a.dataset.tool)));
  };
  const trailSec = el('section', { class: 'v2-sec v2-trail', id: 'trail', hidden: !getSetting('trail', true), onpointermove: look }, el('div', { class: 'wrap v2-split' }, el('div', { class: 'trail-moosie' }, stage), trailBox));
  window.addEventListener('pdfmoosie:trail', () => { if (trailBox.isConnected) drawTrail(); });

  const features = el('section', { class: 'v2-sec', id: 'why' }, el('div', { class: 'wrap' },
    el('h2', { text: 'Built for real paperwork' }), el('p', { class: 'v2-sub', text: 'The things people open Acrobat for, without the install, the subscription or the upload.' }),
    el('div', { class: 'v2-grid' }, [
      ['shield-check', 'Runs on your device', 'Files are opened and changed in your browser. There is no upload step and no waiting on a server.'],
      ['square-pen', 'Edits keep the original font', 'Fix a typo or a date in existing text and it still looks like the rest of the document.'],
      ['signature', 'Fill and sign like on paper', 'Type into forms, tick boxes, add dates and place a signature you can reuse. Word and Excel files open too.'],
      ['lock', 'Strong protection', 'Lock a PDF with AES-256 encryption, redact for good, and strip hidden details before sharing.'],
      ['download', 'Works offline', 'After the first visit the tools keep working without internet, and install like an app.'],
      ['user', 'An account only if you want one', 'Sign in to keep finished files for 30 days and carry your signatures to every device.'],
    ].map(([ic, h, p]) => el('div', { class: 'v2-feat' }, el('div', { class: 'v2-ic' }, aic(ic, 24)), el('h3', { text: h }), el('p', { text: p }))))));

  const [chips, grid] = toolGrid(aic);
  const tools = el('section', { class: 'v2-sec v2-soft', id: 'tools' }, el('div', { class: 'wrap' },
    el('h2', { text: `One workspace, ${TOOLS.length} tools` }), el('p', { class: 'v2-sub', text: 'Pick a tool to start. A file you open follows you from one tool to the next.' }), chips, grid));

  const security = el('section', { class: 'v2-sec v2-ink', id: 'security' }, el('div', { class: 'wrap v2-split' },
    el('div', {}, el('h2', { text: 'Private by design' }), el('p', { class: 'v2-sub', text: 'Most PDF sites work by taking your file. PDFMoosie does the work where the file already is.' }),
      el('div', { class: 'v2-cta' }, el('a', { class: 'btn v2-ghost', href: '#/privacy', text: 'Read the privacy policy' }), el('a', { class: 'btn v2-ghost', href: '#/signup', text: 'Create a free account' }))),
    el('ul', { class: 'v2-checks' }, [['No upload to use a tool', 'Processing happens in your browser, signed in or not.'], ['Saved files are encrypted', 'If you save to your account, the file is encrypted on the server and deleted after 30 days.'], ['No ads, no trackers', 'One cookie, only when you sign in, and it is not used to follow you.'], ['You can see every sign-in', 'Your account lists the date, device and network of each sign-in.']].map(([h, p]) => el('li', {}, el('span', { class: 'v2-tick' }, aic('check', 16)), el('div', {}, el('strong', { text: h }), el('span', { text: p })))))));

  const how = el('section', { class: 'v2-sec', id: 'how' }, el('div', { class: 'wrap' }, el('h2', { text: 'Three steps, start to finish' }),
    el('ol', { class: 'v2-steps' }, [['Pick a tool', 'Merge, sign, compress, edit: choose what you need.'], ['Select your PDF', 'Drop it in, or choose a file from your device. Word and Excel files work too.'], ['Download the result', 'Save it, share it, or pass it straight to another tool.']].map(([h, p], n) => el('li', {}, el('span', { class: 'v2-stepic' }, aic(['layout-grid', 'upload', 'download'][n], 26)), el('span', { class: 'v2-num', text: String(n + 1) }), el('h3', { text: h }), el('p', { text: p }))))));

  const faq = el('section', { class: 'v2-sec v2-soft', id: 'faq' }, el('div', { class: 'wrap v2-split v2-faq' }, el('div', {}, el('h2', { text: 'Questions people ask first' }), el('p', { class: 'v2-sub' }, 'Something else? Write to ', el('a', { class: 'inline', href: 'mailto:' + SITE.contact }, document.createTextNode(SITE.contact)), '.')),
    el('div', { class: 'faq' }, [['Is it really private?', 'Yes. The tools run in your browser, so your files are opened and changed on your own device. A file only reaches our server if you choose to save it to your account. There are no ads or trackers.'],
      ['Do I need to pay or sign up?', 'No. Every tool is free to use without an account. A free account is optional: it lets you save finished files for 30 days and keeps your signatures and settings on every device.'],
      ['Does it work on my phone?', 'Yes. PDFMoosie works in modern browsers on phones, tablets and computers. Very large files depend on how much memory your device has.'],
      ['What can it not do?', 'It does not convert PDFs to Word or Excel, and it cannot send a document to someone else for signing. Charts in Excel files are not carried into the PDF. Editing existing text keeps the original font and works one line at a time.'],
      ['Where are my recent files kept?', 'Only in this browser, on this device. You can clear them or turn the list off in Settings.']].map(([q, a]) => el('details', {}, el('summary', { text: q }), el('p', { text: a }))))));

  const closer = el('section', { class: 'v2-close' }, el('div', { class: 'wrap' }, el('div', {}, el('h2', { text: 'Start with your next PDF' }), el('p', { text: 'Open a file and it is ready to edit in seconds.' }),
    el('div', { class: 'v2-cta' }, btn('Open a PDF', { class: 'primary xl', icon: 'upload', iconSize: 20, onclick: () => pick.click() }), el('a', { class: 'btn xl v2-ghost', href: '#/signup', text: 'Create a free account' }))), el('div', { class: 'v2-moosie' }, el('img', { class: 'v2-leaf', src: 'assets/brand/leaf.webp', alt: '' }), el('img', { src: 'assets/brand/moosie.webp', alt: '' }))));

  const menu = el('div', { class: 'site-menu', hidden: true }, el('div', { class: 'wrap' },
    [['Tools', 'tools'], ['Your trail', 'trail'], ['Features', 'why'], ['Security', 'security'], ['Questions', 'faq']].map(([label, id]) => el('a', { href: '#/', text: label, onclick: (e) => { e.preventDefault(); shut(); scrollTo(id); } })),
    el('a', { href: '#/about', text: 'About us' }), contactLink('Contact us'),
    el('a', { href: '#/settings', text: 'Settings' }), el('div', { class: 'menu-row' }, el('span', { text: 'Language and appearance' }), el('span', { class: 'umenu-pair' }, langButton(), themeButton())),
    el('a', { class: 'btn primary big', href: '#/signup', text: 'Create a free account' })));
  const menuBtn = el('button', { type: 'button', class: 'menu-btn', 'aria-label': 'Menu', 'aria-expanded': 'false', onclick: () => { menu.hidden = !menu.hidden; menuBtn.setAttribute('aria-expanded', String(!menu.hidden)); document.body.classList.toggle('sitemenu-open', !menu.hidden); } }, icon('menu', 24));
  const shut = () => { menu.hidden = true; menuBtn.setAttribute('aria-expanded', 'false'); document.body.classList.remove('sitemenu-open'); };
  menu.addEventListener('click', (e) => { if (e.target.closest('a')) shut(); });

  // A short footer that repeats why people choose PDFMoosie. Tools live in the menu and on every tool page; sign-in is at the top.
  // Facebook and Instagram links return here once those pages exist (SITE.social).
  const foot = siteFoot();

  const page = el('div', { class: 'home v2' },
    el('header', { class: 'sitebar' }, el('div', { class: 'wrap' }, logo('assets/brand/logo.webp'), el('nav', { class: 'sitenav', 'aria-label': 'Sections' }, navBtn('Tools', 'tools'), navBtn('Features', 'why'), el('a', { href: '/guides', text: 'Guides' }), navBtn('Security', 'security'), navBtn('Questions', 'faq')),
      langButton('site-lang'), themeButton('site-theme'), authButtons(), menuBtn), menu),
    hero, recentHost, trailSec, features, tools, security, how, faq, closer, foot);
  drawTrail(); queueMicrotask(() => { drawTrail(); watchIcons(page); });
  return page;
}

// Icons draw themselves in the first time they scroll into view.
function watchIcons(root) {
  const list = root.querySelectorAll('.aic');
  if (!('IntersectionObserver' in window) || window.PDFMoosieEase?.calm()) return;
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.remove('pre'); e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.4 });
  list.forEach((n) => { n.classList.add('pre'); io.observe(n); });
}

const ago = (t) => { const m = Math.round((Date.now() - t) / 60000); if (m < 1) return 'just now'; if (m < 60) return m + ' min ago'; const h = Math.round(m / 60); if (h < 24) return h + ' h ago'; const d = Math.round(h / 24); return d + (d === 1 ? ' day ago' : ' days ago'); };
// Frees up this device: everything this site keeps in the browser, in one window, with its size. Files in the account are never touched here.
async function clearDevice() {
  const [P, V] = await Promise.all([import('./packstore.js'), import('./voice.js')]), [files, packs, voices] = await Promise.all([recentList(), P.packList(), V.started()]);
  const sum = (l) => l.reduce((n, x) => n + (x.size || 0), 0), papers = packs.flatMap((p) => p.items.flatMap((i) => i.files)), kinds = [];
  if (files.length) kinds.push({ on: true, name: 'Files', hint: `${files.length === 1 ? t('1 file') : t(`${files.length} files`)}, ${fmtSize(sum(files))}`, size: sum(files), go: async () => { await recentClear(); previews.clear(); try { for (const k of Object.keys(localStorage)) if (/^pdftools\.read(of)?\./.test(k)) localStorage.removeItem(k); } catch { /* storage unavailable */ } } });
  if (packs.length) kinds.push({ name: 'Paperwork packs', hint: `${packs.map((p) => p.name).slice(0, 3).join(', ')}${packs.length > 3 ? '…' : ''}, ${fmtSize(sum(papers))}`, size: sum(papers), go: P.packsClear });
  if (voices) kinds.push({ name: 'Natural voices', hint: `${V.SIZE} ${t('MB')}. ${t('You can download them again.')}`, size: V.SIZE * 1048576, go: V.remove });
  if (!kinds.length) { toast('Nothing is kept on this device.', 'info'); return false; }
  for (const k of kinds) k.box = el('input', { type: 'checkbox', checked: !!k.on || kinds.length === 1 });
  const ok = await modal('Delete files on this device?', el('div', {}, el('p', { class: 'muted', text: 'They are deleted for good. Download anything you still need first. Files in your account stay.' }), kinds.map((k) => el('label', { class: 'check free-row' }, k.box, el('span', {}, el('strong', { text: k.name }), el('span', { class: 'muted' }, document.createTextNode(k.hint)))))),
    [{ label: 'Cancel' }, { label: 'Delete', danger: true, value: () => { if (kinds.some((k) => k.box.checked)) return true; toast('Pick what to delete first.', 'info'); return undefined; } }]); if (!ok) return false;
  const chosen = kinds.filter((k) => k.box.checked); await waitFor('Deleting…', (async () => { for (const k of chosen) await k.go(); })()); toast(`${fmtSize(sum(chosen))} deleted from this device.`, 'ok'); changed(); return true;
}
async function renderRecent(host) {
  const items = getSetting('recent', true) ? await recentList() : [];
  if (!items.length) { host.replaceChildren(); host.style.padding = ''; return; }
  host.style.padding = host.dataset.flat ? '0' : '34px 28px 0';
  host.replaceChildren(...[
    el('div', { class: 'group-head' }, el('h2', { class: 'group-title', text: 'Recent files' }),
      el('button', { type: 'button', class: 'linkbtn', text: 'Clear all', onclick: async () => { if (await clearDevice()) renderRecent(host); } })),
    el('div', { class: 'recent' }, (host.dataset.all ? items : items.slice(0, 4)).map((r) => {
      const tool = TOOLS.find((t) => t.id === r.tool); const isPdf = /\.pdf$/i.test(r.name);
      return el('div', { class: 'recent-row' }, el('div', { class: 'result-icon' }, icon(tool ? tool.icon : 'file', 20)),
        el('div', { class: 'result-meta' }, el('div', { class: 'result-name', text: r.name }), el('div', { class: 'muted', text: [tool?.name, fmtSize(r.size), ago(r.when)].filter(Boolean).join(', ') })),
        el('div', { class: 'recent-actions' },
          btn('Download', { class: 'ghost', icon: 'download', onclick: () => download(r.blob, r.name) }),
          isPdf ? btn('Edit', { class: 'ghost', icon: 'square-pen', title: 'Open in Edit PDF', onclick: () => { setPending(new File([r.blob], r.name, { type: 'application/pdf' })); location.hash = '#/edit'; } }) : null,
          btn('', { class: 'icon ghost danger', icon: 'trash-2', title: 'Remove from recent files', onclick: async () => { await recentDelete(r.id); renderRecent(host); } })));
    })),
    items.length > 4 && !host.dataset.all ? el('button', { type: 'button', class: 'linkbtn more', text: `Show all ${items.length} recent files`, onclick: () => { host.dataset.all = '1'; renderRecent(host); } }) : null].filter(Boolean));
}

let homeKind = '';
// Signing in or out while on the home page swaps the landing page and the dashboard.
let homeWho = '';
const whoKey = () => auth.user ? [auth.user.email, auth.user.first_name, (auth.user.avatar || '').length, auth.offline ? 'off' : 'on'].join('|') : '';
window.addEventListener('pdfmoosie:auth', () => { if (homeKind && (homeKind !== (signedIn() ? 'dash' : 'land') || (homeKind === 'dash' && homeWho !== whoKey()))) route(); });
// Which sky the phone's signed-in home shows. Changes by itself when the app is opened again at another time of day.
const topColour = document.querySelector('meta[name=theme-color]');
function setSky(on) {
  if (on) document.body.dataset.sky = skyShown(); else delete document.body.dataset.sky;
  if (topColour) topColour.content = on && matchMedia('(max-width:860px)').matches ? getComputedStyle(document.body).getPropertyValue('--sky1').trim() || '#0A1226' : window.PDFMoosieTheme?.isDark() ? '#090c12' : '#0A1226';
}
window.addEventListener('pdfmoosie:theme', () => setSky(homeKind === 'dash'));
// No strip of the page showing between the top bar and a tool's bar once it sticks.
window.addEventListener('scroll', () => { const b = main.querySelector('.toolbar'); if (b) b.classList.toggle('stuck', b.getBoundingClientRect().top <= parseFloat(getComputedStyle(b).top) + 1); }, { passive: true });
// The decorations follow the date: they come up, change and go away by themselves, also in a page that was left open.
let seasonKey = when()?.key || '';
async function seasonTurn() { const k = when()?.key || ''; if (k === seasonKey) return; seasonKey = k; if (k && !season && getSetting('season', true)) { season = await import('./season.js').catch(() => null); decorate(season); } if (homeKind && !document.querySelector('.hm-ask-in')?.value) { const y = scrollY; route(); window.scrollTo(0, y); } }
window.addEventListener('pdfmoosie:season', seasonTurn); document.addEventListener('visibilitychange', () => { if (!document.hidden) seasonTurn(); }); setInterval(seasonTurn, 60000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && homeKind === 'dash' && document.body.dataset.sky !== skyShown() && !document.querySelector('.hm-ask-in')?.value) route(); });
// A document picked on another screen: that screen stays until the document is ready, then the two change places once.
let turn = 0, holding = null; const DOC_TOOLS = ['read', 'edit', 'sign', 'forms', 'redact'];
async function openThen(f, id) {
  const mine = turn, done = showOpening(); holding = f;
  try { await Promise.all([prepareDoc(f, id), TOOLS.find((x) => x.id === id).mount.load()]); } catch (e) { done(); if (mine === turn) { setPending(null); route(); toast(e); } return; }
  if (mine !== turn) { done(); if (holding !== f && pendingFile() === f) setPending(null); return; }
  done(); route();
}
function route() {
  closeMenu(); document.body.classList.remove('sitemenu-open', 'umenu-open');
  if (!licensed()) {
    document.title = 'Unlicensed copy';
    main.replaceChildren(el('div', { class: 'tool' }, el('div', { class: 'panel unlicensed' }, el('h1', { text: 'This is an unlicensed copy' }),
      el('p', { class: 'muted', text: 'This site is running a copy of PDFMoosie without permission from its owner. The original, free version is here:' }),
      el('p', {}, el('a', { class: 'btn primary', href: HOME_URL, text: HOME_URL.replace('https://', '') })))));
    return;
  }
  const r = routeOf(); const { id, query } = r; const params = new URLSearchParams(query); lastUrl = location.pathname + location.search + location.hash;
  // A #/ address becomes the clean one (pdfmoosie.com/merge-pdf), so what people copy and share is the address search engines know.
  if (location.hash && licensed()) { const clean = pathFor(id, query); if (clean !== location.pathname + location.hash) { history.replaceState(history.state, '', clean); lastUrl = location.pathname + location.search + location.hash; } }
  turn++; holding = null; { const f = pendingFile(); if (f && DOC_TOOLS.includes(id) && !isReady(f) && main.childElementCount) { openThen(f, id); return; } }
  trackPage(id || 'home', TOOLS.some((x) => x.id === id));
  const pg = PAGES[id]; const tool = TOOLS.find((t) => t.id === id) || (pg ? { id, name: pg[0], icon: pg[2], blurb: '', mount: (r) => pg[1](r, params), page: true } : null);
  nav.querySelectorAll('.nav-link').forEach((a) => a.classList.toggle('on', a.dataset.id === id));
  { const cur = TOOLS.find((x) => x.id === id); if (cur && !navOpen.has(cur.group)) setNav(cur.group, true, false); } // the section holding the open tool is always unfolded
  main.replaceChildren();
  const bare = !!tool && ['login', 'signup', 'forgot', 'reset', 'verify'].includes(tool.id);
  const dash = !tool && signedIn(); homeKind = tool ? '' : dash ? 'dash' : 'land';
  document.body.classList.toggle('landing', !tool && !dash); document.body.classList.toggle('bare', bare);
  document.body.classList.remove('reading-focus', 'reading-doc'); // the reader hides the top bar; leaving it always brings the bar back
  window.scrollTo(0, 0);
  homeWho = whoKey();
  syncTabbar(id); setSky(dash);
  delete document.body.dataset.page;
  if (dash) { setHead(`${t('Home')} · ${SITE.name}`); main.append(dashHome()); return; }
  if (!tool) { setHead(t('PDFMoosie: free PDF editor, sign, merge and compress online'), HOME_DESC, '/'); main.append(home()); return; }
  const me = turn, at = r.slug ? '/' + r.slug : null, words = slugWords(r.slug); { const g = guideHead(id); setHead(g && lang() === 'en' ? g.title : `${t(tool.name)} · ${SITE.name}`, g?.desc, at); }
  // The title, description and help text of each address are fetched on their own, after the tool.
  const about = r.slug && !id.startsWith('guide') ? import('./seo.js').catch(() => null).then((S2) => { if (!S2 || me !== turn) return null; const p = S2.PAGES[r.slug] || null, info = S2.INFO_PAGES[id]; if (p || info) setHead(lang() === 'en' ? (p || info).title : `${t(tool.name)} · ${SITE.name}`, (p || info).desc, at); return p && { p, S2 }; }) : null;
  if (id === 'guides' || id.startsWith('guide-')) {
    document.body.classList.add('landing'); const body = el('div', { class: 'gd-main' });
    const bar = el('header', { class: 'sitebar gd-bar' }, el('div', { class: 'wrap' }, el('a', { class: 'brand', href: '#/', 'aria-label': SITE.name + ' home' }, el('img', { src: 'assets/brand/logo.webp', alt: SITE.name })),
      el('nav', { class: 'gd-nav', 'aria-label': 'Site' }, el('a', { href: '/', text: 'All tools' }), el('a', { href: '/guides', class: id === 'guides' ? 'on' : '', text: 'Guides' })), langButton('site-lang'), themeButton('site-theme')));
    main.append(el('div', { class: 'home v2 gd-shell' }, bar, body, siteFoot())); try { tool.mount(body); } catch (e) { console.error(e); } return;
  }
  document.body.dataset.page = id;
  const host = el('div', { class: 'tool' + (['read', 'edit', 'sign', 'forms', 'redact', 'organize'].includes(tool.id) ? ' wide' : '') + (tool.page && !['admin', 'files', 'tools'].includes(tool.id) ? ' narrow' : '') + (['files', 'tools'].includes(tool.id) ? ' roomy' : '') },
    el('a', { class: 'back', href: '#/' }, icon('arrow-left', 16), el('span', { text: 'Home' })), // every page has this link, in the same place, and it says where it goes
    el('div', { class: 'tool-head' }, el('div', { class: 'card-icon' }, icon(tool.icon, 24)), el('div', {}, el('h1', { text: Object.keys(r.preset).length && lang() === 'en' ? words : tool.name }), tool.blurb ? el('p', { class: 'muted', text: tool.blurb }) : null)));
  if (bare) host.replaceChildren();
  main.append(host);
  let drawn = null; try { drawn = tool.mount(host); } catch (e) { console.error(e); }
  openTool = host; openTool.isPage = !!tool.page; if (!drawn?.then) dressTool(); else { host.waiting = true; drawn.then(() => { host.waiting = false; if (me === turn) dressTool(); }); }
  if (about && lang() === 'en') Promise.all([about, drawn]).then(([x]) => { if (!x || me !== turn) return; main.append(seoSection(r.slug, x.p, x.S2)); if (host.classList.contains('pick-page')) { const h = main.querySelector(':scope > .seo-help'); foldHelp(h); host.append(h); } });
}

// A tool page is drawn before the server has said who is signed in, so its signed-in layout can also be put on a moment later.
let openTool = null;
function dressTool() {
  const host = openTool; if (!host?.isConnected || host.waiting || !signedIn() || host.classList.contains('pick-page')) return;
  const back = host.querySelector('.back span'), up = UNDER_ME.includes(routeOf().id) && document.body.classList.contains('has-tabbar') && matchMedia('(max-width:720px)').matches; if (back) { back.textContent = t(up ? 'Me' : 'Home'); back.parentElement.setAttribute('href', up ? '#/me' : '#/'); }
  if (host.isPage) return;
  host.classList.add('pick-page');
  const help = main.querySelector(':scope > .seo-help'); if (help) { foldHelp(help); host.append(help); }
  addRecentPicker(host);
}
window.addEventListener('pdfmoosie:auth', () => { syncTabbar(routeOf().id); dressTool(); });

// Signed in: the help folds into one line, with related tools beside it. Visitors see it in full.
function foldHelp(help) {
  const rel = help.querySelector('.seo-related'); help.classList.add('folded');
  const more = el('details', { class: 'help-more' }, el('summary', { text: 'How it works and questions' }), el('div', { class: 'help-in' }, [...help.children].filter((x) => x !== rel)));
  help.replaceChildren(...[rel, more].filter(Boolean));
}

// Signed in: recent files this tool can open, beside the place to choose a file. One tap opens the file here.
async function addRecentPicker(host) {
  const input = host.querySelector('.dropzone input[type=file]:not([capture])'); if (!input) return;
  const types = input.accept.toLowerCase().split(',').map((x) => x.trim()), fits = (x) => types.some((a) => a[0] === '.' ? x.name.toLowerCase().endsWith(a) : a === 'image/*' && /\.(jpe?g|png|webp|gif)$/i.test(x.name));
  const rec = getSetting('recent', true) ? await recentList().catch(() => []) : []; let docs = docsNow(); if (docs) { const was = JSON.stringify(docs); savedDocs().then((d) => { if (JSON.stringify(d) !== was && host.isConnected && host.querySelector('.dropzone')) { addRecentPicker(host); /* the old list stays until the new one is ready */ } }).catch(() => {}); } else { docs = []; try { docs = await savedDocs(); } catch { /* offline: device files only */ } }
  const seen = new Set(), list = [...rec.map((r) => ({ kind: 'local', name: r.name, size: r.size, when: r.when, blob: r.blob })), ...docs.map((d) => ({ kind: 'cloud', name: d.name, size: d.size, when: d.created * 1000, doc: d }))]
    .sort((a, b) => b.when - a.when).filter((x) => fits(x) && !seen.has(x.name + x.size) && seen.add(x.name + x.size)).slice(0, 4);
  if (!host.isConnected || !host.querySelector('.dropzone')) return;
  if (!list.length) { host.querySelector('.pick-recent')?.remove(); host.classList.remove('has-recent'); return; }
  const fileOf = async (x) => x.kind === 'local' ? new File([x.blob], x.name, { type: x.blob.type || 'application/pdf' }) : new File([await fetchDoc(x.doc)], x.name, { type: x.doc.mime });
  const box = el('section', { class: 'pick-recent', 'aria-label': 'Recent files' }, el('div', { class: 'hm-head' }, el('h2', { text: 'Or pick a recent file' }), el('a', { href: '#/files', class: 'hm-all', text: 'All files' })),
    list.map((x) => { const pic = el('span', { class: 'pr-page', 'aria-hidden': 'true' }, [el('i'), el('i'), el('i'), el('i', { class: 'short' })]), rd = readAt(x);
      const b = el('button', { type: 'button', class: 'pr-row', title: x.name, onclick: async () => { b.disabled = true; try { const f = await waitFor('Opening…', fileOf(x)); if (!host.isConnected) return; setPending(f); route(); } catch (e) { b.disabled = false; toast(e); } } }, pic,
        el('span', { class: 'pr-tx' }, el('span', { class: 'pr-name' }, document.createTextNode(x.name)), el('span', { class: 'pr-when' }, rd ? el('span', { text: `Page ${rd.at} of ${rd.of}` }) : null, rd ? document.createTextNode(' · ') : null, el('span', { text: ago(x.when) }))));
      queueMicrotask(() => preview(x, pic, fileOf)); return b; }));
  host.querySelector('.pick-recent')?.remove(); host.querySelector('.tool-body').after(box); host.classList.add('has-recent');
}

// The page title, description and address that a shared link or a browser tab shows. The plain HTML pages carry the same for search engines.
const HOME_DESC = document.querySelector('meta[name=description]')?.content || '';
function setHead(title, desc, path) {
  document.title = title; const m = document.querySelector('meta[name=description]'); if (m && desc) m.content = desc;
  const c = document.querySelector('link[rel=canonical]'); if (c && path) c.href = 'https://pdfmoosie.com' + path;
}
// Help under each tool: how to use it, why, questions and answers, and related tools. Same text as the plain page search engines read (tools/seo-pages.mjs).
const slugWords = (slug) => { const w = String(slug || '').replace(/-/g, ' ').replace(/\b(pdf|png|gif|bmp|heic|tiff)\b/g, (x) => x.toUpperCase()).replace('webp', 'WebP'); return w.charAt(0).toUpperCase() + w.slice(1); };
function seoSection(slug, p, { PAGES: SEO, RELATED, commonFaq }) {
  const related = (RELATED[slug] || []).map((s) => { const hit = slugInfo(s); const tl = hit && TOOLS.find((x) => x.id === hit.id); return { s, name: SEO[s]?.h1 || tl?.name || s }; });
  return el('section', { class: 'seo-help', 'aria-label': 'About this tool' },
    el('p', { class: 'seo-intro', text: p.intro }),
    el('div', { class: 'seo-cols' },
      el('div', {}, el('h2', { text: `How to ${p.kw}` }), el('ol', { class: 'seo-steps' }, p.steps.map((x) => el('li', { text: x })))),
      el('div', {}, el('h2', { text: 'Why use PDFMoosie' }), el('ul', { class: 'seo-why' }, p.why.map((x) => el('li', { text: x }))))),
    el('h2', { text: 'Questions and answers' }),
    el('div', { class: 'seo-faq' }, [...p.faq, ...commonFaq(p)].map(([q, a]) => el('details', {}, el('summary', { text: q }), el('p', { text: a })))),
    related.length ? el('nav', { class: 'seo-related', 'aria-label': 'Related tools' }, el('h2', { text: 'Related tools' }), el('div', { class: 'seo-chips' }, related.map((x) => el('a', { class: 'chip', href: '/' + x.s, text: x.name })))) : null);
}
// A tool counts as used once it has produced something: a download, a share, a print, or a document opened to read.
window.addEventListener('pdfmoosie:used', () => {
  const id = routeOf().id; if (!TOOLS.some((x) => x.id === id)) return;
  countUse(id); try { const o = uses(); o[id] = (o[id] || 0) + 1; localStorage.setItem(USES, JSON.stringify(o)); } catch { /* storage unavailable */ }
  const count = () => [...trail.used()].filter((x) => TOOLS.some((y) => y.id === x)).length;
  const before = count(), was = trail.level(before).name; const fresh = trail.mark(id, TOOLS.length); const now = count(), lv = trail.level(now).name;
  if (!getSetting('trail', true) || now === before) return;
  // One note for the step itself (or the new level when it tips over), then one for each badge earned.
  const notes = [lv !== was ? ['New level reached', lv, 'arrow-up-right'] : ['Trail progress', `${now} of ${TOOLS.length} tools used`, 'check'], ...fresh.map((b) => ['Badge earned', b.name, b.icon])];
  if (matchMedia('(max-width:720px)').matches) notes.length = 1; // on a phone a second note would cover the Download button
  notes.forEach(([label, strong, ic], n) => setTimeout(() => {
    const card = el('div', { class: 'badge-pop', role: 'status' }, el('img', { src: 'assets/brand/moosie.webp', alt: '' }), el('div', {}, el('span', { text: label }), el('strong', { text: strong })), el('span', { class: 'badge-ic' }, icon(ic, 20)));
    card.style.bottom = (24 + (document.querySelectorAll('.badge-pop').length) * 84) + 'px';
    document.body.append(card); setTimeout(() => card.classList.add('bye'), 4600); setTimeout(() => card.remove(), 5200);
  }, 600 + n * 900));
});
initAccount();
// Once the page is up and quiet, the parts most people need next are fetched, unless the connection is slow or data is being saved.
{ const net = navigator.connection || {}, soon = window.requestIdleCallback ? (fn) => requestIdleCallback(fn, { timeout: 6000 }) : (fn) => setTimeout(fn, 2500); if (!net.saveData && !/2g|3g/.test(net.effectiveType || '')) onceLoaded(() => setTimeout(() => soon(() => { engine().then(() => Promise.all([S.tools(), S.editor(), import('./reader.js')])).catch(() => {}); }), 1500)); }
// iPhones zoom the whole page when a small text box is tapped, which blows the editor up. This stops that; pinch to zoom still works there.
if (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) { const vp = document.querySelector('meta[name=viewport]'); if (vp) vp.setAttribute('content', 'width=device-width, initial-scale=1, maximum-scale=1'); }
// The logo and Home link always do something: on the home page they scroll back to the top.
document.addEventListener('click', (e) => {
  const a = e.target.closest && e.target.closest('a.brand, a.nav-home, a.back'); if (!a || !['#/', '/'].includes(a.getAttribute('href'))) return;
  document.querySelectorAll('.menu-btn[aria-expanded=true]').forEach((b) => b.click()); // the website's own menu closes too, on Home as well
  if (routeOf().id === '') { e.preventDefault(); closeMenu(); window.scrollTo({ top: 0, behavior: window.PDFMoosieEase?.calm() ? 'auto' : 'smooth' }); }
});
// The foot of the side menu stays small: trail progress, and for signed-out visitors the legal links.
const sideFoot = document.querySelector('.side-foot');
function drawSideFoot() {
  const set = trail.used(), n = [...set].filter((id) => TOOLS.some((x) => x.id === id)).length, lv = trail.level(n);
  sideFoot.replaceChildren(...[
    getSetting('trail', true) ? el('a', { class: 'side-trail', href: '#/', title: 'See your trail and badges', onclick: (e) => { e.preventDefault(); closeMenu(); if (routeOf().id !== '') location.hash = '#/'; setTimeout(() => { const to = document.querySelector('#trail:not([hidden]), .t-trail'); if (to) to.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 120); } }, el('span', { class: 'st-top' }, el('strong', { text: lv.name }), el('span', {}, document.createTextNode(`${n} / ${TOOLS.length}`))), el('span', { class: 'trail-bar', 'aria-hidden': 'true' }, el('i', { style: { width: Math.max(n ? 4 : 0, (n / TOOLS.length) * 100) + '%' } }))) : null,
    signedIn() ? null : el('div', { class: 'side-legal' }, el('a', { href: '#/about', text: 'About' }), el('a', { href: '#/settings', text: 'Settings' }), el('a', { href: '#/privacy', text: 'Privacy' }), el('a', { href: '#/terms', text: 'Terms' }), contactLink('Contact'))].filter(Boolean));
  sideFoot.hidden = !sideFoot.children.length;
}
drawSideFoot(); ['pdfmoosie:trail', 'pdfmoosie:auth'].forEach((ev) => window.addEventListener(ev, drawSideFoot));
// Top bar: find a tool, switch language or theme, and the account menu. On phones the account button sits in the existing header.
{
  const box = el('div', { class: 'tsearch' }); const list = el('div', { class: 'tsearch-list', role: 'listbox', hidden: true });
  const find = el('input', { class: 'input', type: 'search', placeholder: 'Search tools', 'aria-label': 'Search tools', autocomplete: 'off' });
  const show = () => { const q = find.value.trim().toLowerCase(); const hits = q ? TOOLS.filter((x) => (t(x.name) + ' ' + x.name + ' ' + t(x.blurb) + ' ' + x.blurb).toLowerCase().includes(q)).slice(0, 6) : [];
    list.hidden = !q; list.replaceChildren(...(hits.length ? hits.map((x) => el('a', { class: 'tsearch-hit', role: 'option', href: '#/' + x.id, onclick: () => { find.value = ''; list.hidden = true; } }, icon(x.icon, 18), el('span', { text: x.name }))) : [el('p', { class: 'muted', text: 'No tool matches.' })])); };
  find.addEventListener('input', show); find.addEventListener('keydown', (e) => { if (e.key === 'Enter') { const a = list.querySelector('a'); if (a) a.click(); } if (e.key === 'Escape') { find.value = ''; list.hidden = true; } });
  document.addEventListener('click', (e) => { if (!box.contains(e.target)) list.hidden = true; });
  box.append(icon('search', 18), find, list);
  document.getElementById('main').before(el('header', { id: 'bar' }, box, el('div', { class: 'bar-right' }, langButton(), themeButton(), bell(), userMenu())));
  document.getElementById('top').append(el('div', { class: 'top-right' }, bell(), userMenu())); initNotify();
}
// Moving between pages: #/ links, clean links and the back button all end up here, once per change.
let lastUrl = '';
const reroute = () => { if (location.pathname + location.search + location.hash !== lastUrl) route(); };
window.addEventListener('hashchange', reroute); window.addEventListener('popstate', reroute);
// Clean links to the app's own pages open without reloading the page.
document.addEventListener('click', (e) => {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const a = e.target.closest && e.target.closest('a[href]'); if (!a || a.target === '_blank' || a.hasAttribute('download')) return;
  const href = a.getAttribute('href'); if (!href.startsWith('/') || href.startsWith('//') || href.startsWith('/api/')) return;
  const hit = href === '/' ? { id: '' } : slugInfo(href.slice(1).replace(/\/$/, '')); if (!hit) return;
  e.preventDefault(); if (href === location.pathname && !location.hash) { window.scrollTo(0, 0); return; }
  history.pushState(null, '', href); route();
});
// A restart after an update goes to a new address (the same page with a one-time marker), not a plain reload: on iPhone a plain reload can bring back the page it already had in memory.
window.pdfmoosieRestart = () => { const u = new URL(location.href); u.searchParams.set('fresh', Date.now().toString(36)); location.replace(u.href); };
if (new URLSearchParams(location.search).has('fresh')) { const u = new URL(location.href); u.searchParams.delete('fresh'); history.replaceState(history.state, '', u.pathname + u.search + u.hash); }
route(); takeShared(); jumpToTools();
window.addEventListener('pdfmoosie:finish', (e) => requestAnimationFrame(() => { if (e.detail?.isConnected) finish(e.detail); }));
// The launch screen stays still and fades away over the finished page. Nothing slides or grows.
{ const sp = document.getElementById('splash'); if (sp) {
  const off = () => sp.remove(); sp.classList.add('gone');
  if (window.PDFMoosieEase?.calm() || !sp.animate) off(); else { sp.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 240, easing: 'ease-out', fill: 'forwards' }).onfinish = off; setTimeout(off, 600); }
} }

// Offline support. Only on a real site over HTTPS (or localhost while developing).
watchFields({ toast, ranges: parseRanges });
if (licensed() && 'serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  onceLoaded(() => navigator.serviceWorker.register('sw.js').catch(() => {}));
  // Lets the offline helper know this page started properly (it reloads pages that did not after an update).
  navigator.serviceWorker.addEventListener('message', (e) => { if (e.data && e.data.type === 'ping' && e.ports[0]) e.ports[0].postMessage('alive'); });
  // An installed app is rarely closed, so it would never notice a new release. Check whenever it comes back to the front.
  const check = () => navigator.serviceWorker.getRegistration().then((r) => r && r.update()).catch(() => {});
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
  // When a new release takes over, refresh straight away if the person is on the home page; otherwise wait until they go back to it, so no work is lost.
  const had = !!navigator.serviceWorker.controller; let fresh = false;
  const atHome = () => routeOf().id === '';
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!had) return; if (window.pdfmoosieChecking) return; // Check for updates is running: it reports and restarts itself
    if (atHome()) window.pdfmoosieRestart(); else { fresh = true; readyNote(); } });
  // Away from the home page, a short note offers the restart instead of doing it, so work in progress is not lost.
  // Only for signed-in people, and never over a sign-in or password form: a restart there would lose what was typed. Others get the new release the next time they open the home page.
  function readyNote() { if (document.querySelector('.ready-note') || !auth.user || ['login', 'signup', 'forgot', 'reset', 'verify', 'keep-account'].includes(routeOf().id)) return; let host = document.getElementById('toasts'); if (!host) { host = el('div', { id: 'toasts', role: 'status', 'aria-live': 'polite' }); document.body.append(host); }
    const note = el('div', { class: 'toast info update-note ready-note' }, icon('sparkles', 20), el('span', { class: 'un-text' }, el('strong', { text: 'A new version of PDFMoosie is ready.' }), el('button', { type: 'button', class: 'linkbtn', text: 'Restart now', onclick: () => window.pdfmoosieRestart() })),
      el('button', { type: 'button', class: 'un-close', 'aria-label': t('Close'), onclick: () => note.remove() }, icon('x', 16)));
    host.append(note); }
  window.addEventListener('hashchange', () => { if (fresh && atHome()) window.pdfmoosieRestart(); });
  // Checks for a newer release and waits for it to finish installing. Then asks the offline helper which release it holds:
  // a release can already have arrived in the background (when the app came back to the front) while this page still runs the older code.
  const swVersion = (w) => new Promise((done) => { if (!w) return done(''); const ch = new MessageChannel(); const t = setTimeout(() => done(''), 2000); ch.port1.onmessage = (e) => { clearTimeout(t); done(String(e.data || '')); }; try { w.postMessage({ type: 'version' }, [ch.port2]); } catch { clearTimeout(t); done(''); } });
  window.pdfmoosieUpdate = async (onDownload) => {
    const r = await navigator.serviceWorker.getRegistration(); if (!r) return { newer: false };
    // Some browsers (iPhone) only answer this once the new release has finished downloading, so it gets a time limit of its own.
    await Promise.race([r.update().catch(() => {}), new Promise((d) => setTimeout(d, 60000))]); const w = r.installing || r.waiting;
    if (w) onDownload?.();
    if (w) await new Promise((done) => { const t = setTimeout(done, 45000); w.addEventListener('statechange', () => { if (w.state === 'activated' || w.state === 'redundant') { clearTimeout(t); done(); } }); });
    const held = await swVersion(r.active || navigator.serviceWorker.controller);
    return { newer: !!held && held !== 'v' + APP_VERSION, version: held };
  };
  // Pull to refresh asks for the newest release first, then reloads.
  window.pdfmoosieRefresh = async () => { try { await window.pdfmoosieUpdate(); } catch { /* offline: reload what we have */ } window.pdfmoosieRestart(); };
}

// Pull down from the top to refresh. Only in the installed app, where browsers do not provide the gesture themselves.
if (window.matchMedia('(display-mode: standalone)').matches || navigator.standalone) {
  document.documentElement.classList.add('app-pull');
  const tip = el('div', { id: 'ptr', 'aria-hidden': 'true' }, icon('refresh-cw', 22)); document.body.append(tip); let y0 = null, pull = 0;
  // A swipe that starts on something that scrolls sideways (tab bars, wide tables), or that moves more sideways than down, is never a pull.
  const sideways = (n) => { for (; n && n !== document.body; n = n.parentElement) { if (n.scrollWidth > n.clientWidth + 2 && /auto|scroll/.test(getComputedStyle(n).overflowX)) return true; } return false; };
  let x0 = 0, locked = false;
  window.addEventListener('touchstart', (e) => { y0 = window.scrollY <= 0 && e.touches.length === 1 && !e.target.closest('.ed-stage, .rd-stage, .stage3d, .modal, .crop-stage, input, textarea, select, [contenteditable]') && !sideways(e.target) ? e.touches[0].clientY : null; x0 = e.touches[0]?.clientX || 0; locked = false; pull = 0; }, { passive: true });
  window.addEventListener('touchmove', (e) => { if (y0 === null) return; const dx = Math.abs(e.touches[0].clientX - x0), dy = e.touches[0].clientY - y0;
    if (!locked) { if (dx < 10 && Math.abs(dy) < 10) return; if (dx > Math.abs(dy) * 0.7 || dy < 0) { y0 = null; pull = 0; tip.style.transform = ''; return; } locked = true; }
    pull = Math.max(0, dy); if (window.scrollY > 0) { y0 = null; pull = 0; } tip.style.transform = `translate(-50%, ${Math.min(90, pull * 0.5) - 60}px) rotate(${pull * 2}deg)`; tip.classList.toggle('ready', pull > 150); }, { passive: true });
  window.addEventListener('touchcancel', () => { y0 = null; pull = 0; tip.style.transform = ''; tip.classList.remove('ready'); });
  window.addEventListener('touchend', () => { if (pull > 150) { tip.classList.add('spin'); (window.pdfmoosieRefresh || (() => location.reload()))(); } else tip.style.transform = ''; y0 = null; pull = 0; });
}
