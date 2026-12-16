// The app's version and its release notes.
// Numbering: 1.0, 1.1 … 1.9, then 2.0. Every release goes up by one step.
// Only releases with announce: true are shown to people (in the bell and once after updating). Small fixes only change the number.
// Newest first. Keep "items" short and written for people using the app, not for developers.
export const RELEASES = [
  { v: '5.0', date: '2026-12-16', announce: false, items: ['A clearer project page on GitHub, with a changelog, security policy and issue forms.'] },
  { v: '4.9', date: '2026-12-16', announce: false, items: ['Pop-up windows keep a close button at the top, so long ones never need scrolling to close.', 'Edit PDF and Fill and sign can save a file without changes, for example to keep it in your account.'] },
  { v: '4.8', date: '2026-12-16', announce: true, items: ['Save a PDF to your account straight from Read PDF.', 'Saving an edited copy of a saved file asks whether to replace it or keep both.', 'Each tool now opens fresh, without the last file.', 'Tool help hides once a file is open.', 'Saved files can now be up to 50 MB.'] },
  { v: '4.7', date: '2026-12-16', announce: false, items: ['Files over the saving limit are refused at once with a clear message.'] },
  { v: '4.6', date: '2026-12-16', announce: false, items: ['Files with names like "file (1).pdf" upload and rename again.'] },
  { v: '4.5', date: '2026-12-16', announce: false, items: ['A saved file that was changed on the server now shows a clear message, and the change is logged.'] },
  { v: '4.4', date: '2026-12-15', announce: false, items: ['Uploading and saving files to your account works again.'] },
  { v: '4.3', date: '2026-12-15', announce: false, items: ['Wording and grammar tidied up across the site.'] },
  { v: '4.2', date: '2026-12-15', announce: false, items: ['The editor asks before closing a file you have added to.'] },
  { v: '4.1', date: '2026-12-14', announce: false, items: ['A PDF opened from your computer now goes straight to the reader.'] },
  { v: '4.0', date: '2026-12-14', announce: false, items: ['Signing in with Google works again.'] },
  { v: '3.9', date: '2026-12-14', announce: false, items: ['Faster first visits and faster updates: program files are now delivered from a copy near you. Updates no longer give up on large files over a slow connection.'] },
  { v: '3.8', date: '2026-12-14', announce: false, items: ['Fixed the logo not showing in dark mode. The home page text is up to date again: 12 signature styles, Word and Excel files.'] },
  { v: '3.7', date: '2026-12-14', announce: false, items: ['After an update the app now switches to the new version when it restarts, on iPhone too, with no need to close and reopen it.'] },
  { v: '3.6', date: '2026-12-14', announce: false, items: ['Check for updates can no longer get stuck spinning. A slow or stalled download is given up and tried again later.'] },
  { v: '3.5', date: '2026-12-14', announce: false, items: ['The bell now clears properly when you read a release note on the day it comes out.'] },
  { v: '3.4', date: '2026-12-14', announce: true, items: ['New: the PDFMoosie extension for Chrome. Open a PDF from any tab with one click, or right-click a PDF link. Find it in Settings or the page footer on a computer.'] },
  { v: '3.3', date: '2026-12-13', announce: false, items: ['Older .xls files now keep their fonts, colours, borders, text wrapping and pictures when converted to PDF.'] },
  { v: '3.2', date: '2026-12-13', announce: false, items: ['Excel to PDF now opens older .xls files, .csv files and the spreadsheets that banks and portals export.'] },
  { v: '3.1', date: '2026-12-13', announce: true, items: ['New tool: Excel to PDF turns an .xlsx workbook into a PDF on your device, with wide sheets fitted to the page.', 'Read PDF, Merge, Protect and the other PDF tools now open Excel workbooks directly.'] },
  { v: '3.0', date: '2026-12-11', announce: false, items: ['Updates now take effect straight away on iPhone, instead of staying on the older version after a restart.'] },
  { v: '2.9', date: '2026-12-11', announce: false, items: ['Read PDF on a phone: a slim bar gives the page the screen. The other tools are behind Tools, and the bar slides away while you read.'] },
  { v: '2.8', date: '2026-12-11', announce: false, items: ['Ready for the PDFMoosie browser extension: a PDF opened from the extension goes straight to the tool picker.'] },
  { v: '2.7', date: '2026-12-11', announce: false, items: ['Your profile shows the moment the app opens, with no Sign in button first.'] },
  { v: '2.6', date: '2026-12-10', announce: true, items: ['The installed app can open files directly: choose Open with PDFMoosie on a computer, or Share to PDFMoosie on an Android phone.', 'Edit PDF and Fill and sign: bring to front, send to back, and remove everything you added in one step.'] },
  { v: '2.5', date: '2026-12-08', announce: true, items: ['New tool: Word to PDF turns a .docx document into a PDF on your device.', 'Fill and sign, Edit PDF and the other PDF tools now open Word documents directly, so you can fill in and sign a Word form.', 'Copy a text box, signature, picture or mark in Edit PDF and Fill and sign with the new copy button, or with Ctrl+C and Ctrl+V.'] },
  { v: '2.4', date: '2026-12-08', announce: false, items: ['Files that arrive with a damaged built-in font are repaired when saved, so Adobe Reader no longer warns about them.'] },
  { v: '2.3', date: '2026-12-08', announce: false, items: ['Check for updates shows what it is doing at each step, and restarts once without a second message.'] },
  { v: '2.2', date: '2026-12-08', announce: false, items: ['Anything already printed under an empty form field, like an earlier signature, stays visible while you fill and sign.'] },
  { v: '2.1', date: '2026-12-08', announce: false, items: ['Filled forms no longer show a faint second copy behind the answers, and answers locked by another app can be unlocked and changed.'] },
  { v: '2.0', date: '2026-12-08', announce: true, items: [
    'Seven new handwritten signature styles that look like real signatures.',
    'Typed signatures always show your full name, however long it is.',
    'Drawn signatures look like real ink: the line gets thinner when you move quickly, and a stylus uses your pressure.',
    'Tick boxes in forms keep the look the form gives them.',
  ] },
  { v: '1.9', date: '2026-12-08', announce: false, items: ['Fixed text boxes missing from forms in Fill and sign and Edit PDF in version 1.8.'] },
  { v: '1.8', date: '2026-12-08', announce: false, items: ['Tick boxes in forms look like the form draws them, instead of turning into circles.'] },
  { v: '1.7', date: '2026-12-06', announce: false, items: ['Check for updates in Settings now installs a new version and restarts the app, without closing it first.'] },
  { v: '1.6', date: '2026-12-05', announce: true, items: [
    'New tool: Compare PDFs shows what changed between two versions of a document, side by side.',
    'Image to PDF now takes HEIC photos from iPhones on every browser.',
  ] },
  { v: '1.5', date: '2026-12-05', announce: false, items: ['A shorter footer: our three promises, four links, language and theme.'] },
  { v: '1.4', date: '2026-12-05', announce: false, items: ['Dropdown arrows line up the same way everywhere, and the bell only shows when you are signed in.'] },
  { v: '1.3', date: '2026-12-05', announce: false, items: ['Edit PDF on phones: tapping a line now opens it with the keyboard, repeated taps no longer open it twice, and scrolling over text no longer starts an edit.', 'Fixed the This device label in your file list on phones.'] },
  { v: '1.2', date: '2026-12-04', announce: true, items: [
    'Five new tools: Delete pages, Extract pages, Insert pages, Text to PDF and PDF to PowerPoint.',
    'Image to PDF now also takes TIFF files, including multi-page scans, as well as GIF, BMP and WebP.',
    'Every tool has its own web address, like pdfmoosie.com/merge-pdf, with tips and answers to common questions.',
  ] },
  { v: '1.1', date: '2026-12-04', announce: true, items: [
    'We updated our privacy policy and terms to explain more clearly what we keep, for how long, and who helps us run the site.',
    'The About page now shows the current version.',
  ] },
  { v: '1.0', date: '2026-12-04', announce: true, items: [
    'PDFMoosie is now version 1.0, our first stable release.',
    'The app opens much faster, even on a slow connection.',
    'Locked PDFs keep their title, author and form answers readable in every PDF reader.',
    'A bell next to your profile shows what is new, files about to expire and replies to your requests.',
  ] },
];
export const VERSION = RELEASES[0].v;
export const RELEASED = RELEASES[0].date;
