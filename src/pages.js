// Privacy policy and terms. Plain-language drafts that describe what the site actually does.
import { el, lang } from './core.js';
import { VERSION } from './version.js';
import { SITE } from './config.js';

// Change this date whenever the privacy policy, terms or about page change.
const UPDATED = '2026-12-11';
const updated = () => new Date(UPDATED + 'T12:00:00').toLocaleDateString(lang() === 'fr' ? 'fr-CA' : 'en-CA', { year: 'numeric', month: 'long', day: 'numeric' });
const sec = (title, ...kids) => [el('h2', { text: title }), ...kids.map((k) => (typeof k === 'string' ? el('p', { text: k }) : k))];
const list = (...items) => el('ul', {}, items.map((t) => el('li', { text: t })));
const contact = () => (SITE.contact ? el('p', {}, 'Questions or requests: ', el('a', { class: 'inline', href: 'mailto:' + SITE.contact, text: SITE.contact }), '.') : el('p', { text: 'To use your privacy rights, sign in and open My account, where you can download or delete your data yourself.' }));
const page = (root, title, ...kids) => root.append(el('div', { class: 'tool-body' }, el('article', { class: 'panel legal' }, el('p', { class: 'muted legal-date' }, document.createTextNode((lang() === 'fr' ? 'Dernière mise à jour : ' : 'Last updated ') + updated())), kids.flat())));

export function privacyPage(root) {
  page(root, 'Privacy',
    sec('The short version', `${SITE.name} does its work inside your browser. The PDFs you open are processed on your own device and are not sent to us. We only receive a file if you choose to save it to an account. We show no ads, we never sell information about you, and we use no outside analytics or tracking services. To see how the site is used, we count visits ourselves, without cookies.`),
    sec('Who we are', `${SITE.name} is run from Canada and is responsible for the personal information described on this page.`, contact()),
    sec('Files you work on', 'When you use a tool, your file is read and changed in your browser\'s memory. It is not uploaded. This is true whether or not you have an account.',
      'The one exception is the "Save to my account" button. If you press it, that finished file is sent to our server and stored for you.'),
    sec('What an account stores', 'An account is optional. If you create one, we store:',
      list('Your email address, used to sign in and to send account emails such as confirmation and password reset links.',
        'Your password, stored only as a one-way hash. We cannot read it.',
        'Your first and last name, so the site can greet you. A profile picture if you choose to add one; it is shrunk to a small square on your device before it is saved.',
        'If you choose Continue with Google, Google tells us your email address, that it is confirmed, and your name. We do not take your Google profile picture or anything else from your Google account, and we never see your Google password.',
        'Sign-in history: the date and time, network (IP) address and browser of sign-ins, failed attempts, sign-outs and password changes. It is kept for 90 days so you can spot activity that is not yours.',
        'Documents you choose to save. They are encrypted on the server and deleted automatically 30 days after you save them, unless your account has been given permission to keep files. You can delete any of them sooner.',
        'Your saved signatures, settings and the list of tools you have used (for your trail and badges), so they are the same on each device you sign in on.',
        'When you last opened your notifications, so the bell shows the same thing on every device.')),
    sec('What stays on your device', 'Your recent files, settings, saved signatures, the list of tools you have used (for your trail and badges), the page you last read in a document and an offline copy of the app are kept in your browser\'s own storage on that device. You can clear recent files or turn the list off in Settings, and clearing your browser data removes all of it.', 'The app also keeps which notifications you have seen, the version you last used and, while you are signed in, your name and email address, so it still knows you when you are offline. Signing out removes your name and email address from the device.'),
    sec('What we count and what the app reports', list('A count of how often each tool produces a result, by tool and by day. It is not linked to you, your account or your file.',
      'Visitor numbers, without cookies: which page or tool is open, for how long, whether a tool finished, the kind of device, the language, the site you came from, and the country, province or state and city that Cloudflare works out from your network address. Your network address itself is never stored. Each visit is given a scrambled code that changes every day, so you are not followed from one day to the next. These records are deleted after 30 days; only daily totals are kept.',
      'Security events, to protect accounts and the service: failed and blocked sign-in attempts, sign-ins from a new device or country, password and account changes, and requests that did not come from the app. Each records the time, network (IP) address, browser and operating system, and country. If an attempt uses an email address that has no account, that address is stored partly hidden. These records are deleted after 90 days.',
      'If the app hits an unexpected error, it sends the error message and the page you were on, so it can be fixed. It never sends your file or its contents. Reports are deleted after 90 days.',
      'Feedback and requests you choose to send from your account, which are kept with your account until you delete it.',
      'A message you send through the contact form without an account, and your email address if you add one so we can reply. We use it for nothing else and delete it within a year.',
      'To stop abuse, the number of recent attempts from each network address (for example sign-ins or messages) is counted. These counts are deleted after one day.')),
    sec('Cookies', 'We use two cookies, only when they are needed, and neither is used for tracking:', list('pdfmoosie keeps you signed in. It is set when you sign in, lasts up to 30 days and is removed when you sign out.', 'pdfmoosie_g lasts 10 minutes while you sign in with Google. It checks that the answer from Google belongs to your sign-in.'), 'There are no advertising or analytics cookies, so there is no cookie banner.'),
    sec('Server logs', 'Like every website, our hosting provider records basic technical logs of requests, such as IP address, time and the page requested. These are used to keep the service running and secure.'),
    sec('Browser extension', 'The PDFMoosie browser extension is a shortcut to this site. It collects nothing and has no account or tracking of its own. When you choose Open in PDFMoosie, it fetches that one PDF and hands it to this site in your browser, where it is handled like any file you open here: on your device, not uploaded. It looks at the address of the tab you are on only to see whether it is a PDF, and it does not read the pages you visit.'),
    sec('Who we share data with', 'We do not sell or rent your data, and we do not share it for advertising. A few service providers handle it on our behalf, only to run the site:', list('Our hosting provider stores account details, saved documents and the records described above, and sends account emails. Its servers may be outside Canada, so your information may be subject to the laws of that country.', 'Cloudflare delivers the site and protects it from attacks. It sees your network address and the technical details of each request, and works out the approximate location we count.', 'Google, only if you choose Continue with Google. Google\'s own privacy policy applies to your Google account.'), 'We may disclose information if the law requires it.'),
    sec('How long we keep things', list('Account details, synced settings and signatures: until you delete your account.', 'Saved documents: 30 days, unless your account may keep files, or until you delete them.', 'Sign-in history and security events: 90 days.', 'Error reports: 90 days.', 'Visit records: 30 days, then only daily totals.', 'Counts of recent attempts used to stop abuse: one day.', 'Messages sent through the contact form: up to one year.', 'Feedback and requests from your account: until they are deleted or your account is deleted.')),
    sec('Your rights and choices', list('Use every tool without an account.', 'Download a copy of your account data from My account.', 'Delete your account at any time from My account. This removes your saved documents, synced data and sign-in history, and withdraws your consent.', 'Ask us what information we hold about you, or to correct or delete it. We answer within 30 days.'), 'If you are not satisfied with our answer, you can contact the Office of the Privacy Commissioner of Canada at priv.gc.ca.'),
    sec('Security', 'Connections use HTTPS, passwords are hashed, saved documents are encrypted on the server, and repeated failed sign-ins are slowed down. No online service can promise perfect security, so avoid saving documents you cannot afford to have exposed.'),
    sec('Children', `${SITE.name} is not directed at children under 13, and we do not knowingly collect their information.`),
    sec('Changes and contact', 'If this policy changes, we will update this page and its date. For important changes we will also tell you in the app\'s notifications.', contact()));
}

export function termsPage(root) {
  page(root, 'Terms',
    sec('Using PDFMoosie', `${SITE.name} gives you tools for working with PDF files. By using the site you agree to these terms. If you do not agree, please do not use it.`, 'How we handle personal information is explained in the privacy policy.'),
    sec('Who can use it', 'You must be at least 13 years old to use PDFMoosie. If you are under the age of majority where you live, a parent or guardian must agree to these terms for you.'),
    sec('Your files and content', 'Your files remain yours. We claim no rights over them. You are responsible for having the right to use, edit and sign the documents you work with.'),
    sec('Accounts', 'Keep your password private and tell us if you think someone else has used your account. Documents saved to an account are deleted automatically after 30 days unless your account has been given permission to keep files, so keep your own copies of anything important. You can close your account at any time from My account. We may suspend or close accounts that break these terms.'),
    sec('A free service', 'PDFMoosie is free to use. We may add, change or remove features, and we may pause the service for maintenance. We cannot promise that it will always be available or free of errors.'),
    sec('Acceptable use', 'Do not use the site to break the law, to infringe someone else\'s rights, to forge documents or signatures, to store or share harmful or illegal material, or to attack or overload the service.'),
    sec('Signatures', 'Signatures you add are images placed on the page. Whether such a signature is legally valid depends on your situation and local law. Check what is required before relying on it for an important document.'),
    sec('No warranty', 'The service is provided as it is, without warranties of any kind. Always check the result before sending or filing a document, and keep the original. To the extent the law allows, we are not liable for loss or damage arising from use of the site, including lost or altered files.'),
    sec('The software', 'The PDFMoosie name, artwork and app are protected by copyright. You may use the site, but you may not copy or redistribute the software without permission. The open-source libraries it uses remain under their own licences.'),
    sec('Other services', 'Continue with Google is provided by Google and is covered by Google\'s own terms and privacy policy.'),
    sec('Feedback', 'If you send us ideas or feedback, we may use them to improve PDFMoosie without owing you anything for them.'),
    sec('Changes', 'We may change the service or these terms. The date at the top shows when they were last updated, and we will tell you about important changes in the app. Using the site after a change means you accept the new terms. These terms are governed by the laws of Canada.'),
    sec('Contact', contact()));
}

export function aboutPage(root) {
  page(root, 'About',
    sec('What PDFMoosie is', `${SITE.name} is a set of PDF tools that run inside your web browser. You can edit text, sign, fill forms, merge, split, compress, convert and protect documents without installing anything.`,
      'It started from a simple annoyance: most PDF sites ask you to upload your contract, your tax form or your ID to a server you know nothing about, and the desktop alternative costs a subscription. We wanted the convenience of the first without the trade-off.'),
    sec('How it is different', list('Your files are opened and changed on your own device. Nothing is uploaded to use a tool.', 'Every tool is free, with no page limits and no account required.', 'Editing existing text keeps the document\'s own font, so a correction does not look pasted on.', 'It works offline after your first visit and can be installed like an app.', 'It is available in English and French.')),
    sec('Who makes it', `${SITE.name} is designed and built in Canada by a small independent team with a background in product design. There are no investors asking us to sell your data, and no advertising.`),
    sec('What it is built with', 'The app is written for the browser and uses well-known open-source libraries for reading and writing PDF files and for recognising text in scans. Those libraries are bundled with the site, so the tools do not call out to anyone else while you work.'),
    sec('Accounts and your data', 'An account is optional. It lets you keep finished files for 30 days and carries your signatures and settings to your other devices. The details are in the privacy policy.'),
    sec('Version', el('p', {}, document.createTextNode((lang() === 'fr' ? 'Version actuelle : v' : 'Current version: v') + VERSION + '. '), el('a', { class: 'inline', href: '#/settings', text: 'See what is new in Settings' }), '.')),
    sec('Get in touch', contact(), el('p', {}, 'You can also find us on ', ...Object.entries(SITE.social).flatMap(([name, url], n, all) => [el('a', { class: 'inline', href: url, target: '_blank', rel: 'noopener noreferrer' }, document.createTextNode(name)), n < all.length - 1 ? ' and ' : '.']))));
}
