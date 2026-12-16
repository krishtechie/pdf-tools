// Writes the plain HTML page that search engines read for every tool address (p/<address>.html),
// refreshes the home page's own search text and tool list in index.html, and rewrites sitemap.xml.
// Run after changing src/seo.js, src/routes.js or the tool list:  node tools/seo-pages.mjs
// The test suite fails if these files are out of date.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PAGES, INFO_PAGES, commonFaq, RELATED } from '../src/seo.js';
import { SLUGS, ALIASES } from '../src/routes.js';
import { RELEASES } from '../src/version.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ORIGIN = 'https://pdfmoosie.com';
const LASTMOD = '2026-12-15'; // change when page text changes
// With --check nothing is written: it only reports whether the files are up to date (used by the tests).
const CHECK = process.argv.includes('--check'); const stale = [];
// Every release's program files get their own addresses: r/3.7/src/app.js and so on. The release part is only a label (the server and the
// offline helper both hand back the current file), but it means a browser has no older copy in memory to reuse after an update.
const RELEASE = /\{ v: '([^']+)'/.exec(fs.readFileSync(path.join(ROOT, 'src/version.js'), 'utf8'))[1];
// The server marks labelled files "keep for good", so they are answered from the delivery network's copy near each visitor. That is only
// safe once every file of the release is in place, so a marker file is written for the release: zz-release/3.9.txt. It sorts last, so an
// update on the server writes it after all the program files, and until it exists the server keeps answering with "check before reuse".
// The marker holds a fingerprint of the program files. If they change, the release number must change too, or visitors would keep the old copy.
import crypto from 'node:crypto'; import { execSync } from 'node:child_process';
const fingerprint = () => { const h = crypto.createHash('sha256'); const walk = (dir) => { for (const n of fs.readdirSync(dir).sort()) { const f = path.join(dir, n); if (fs.statSync(f).isDirectory()) walk(f); else { h.update(path.relative(ROOT, f) + '\0'); h.update(fs.readFileSync(f)); } } }; for (const d of ['src', 'style', 'vendor', 'assets']) walk(path.join(ROOT, d)); return h.digest('hex').slice(0, 32); };
const stamp = (html) => html.replace(/\b(href|src)="(?:r\/[\d.]+\/)?((?:src|style|vendor)\/)/g, `$1="r/${RELEASE}/$2`);
const write = (file, text) => { if (file.endsWith('.html')) text = stamp(text); if (CHECK) { if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== text) stale.push(path.relative(ROOT, file)); } else fs.writeFileSync(file, text); };
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const json = (o) => JSON.stringify(o).replace(/</g, '\\u003c');
const between = (html, a, b, inner) => { const i = html.indexOf(a), j = html.indexOf(b); if (i < 0 || j < 0) throw new Error('Marker missing: ' + a); return html.slice(0, i + a.length) + '\n' + inner + '\n' + html.slice(j); };

// The tool list, in the app's order, read from app.js so the two never disagree.
const appJs = fs.readFileSync(path.join(ROOT, 'src/app.js'), 'utf8');
const TOOLS = [...appJs.slice(appJs.indexOf('const TOOLS = ['), appJs.indexOf('];', appJs.indexOf('const TOOLS = ['))).matchAll(/id: '([^']+)', group: '([^']+)', name: '([^']+)', icon: '[^']+', blurb: '([^']+)'/g)].map((m) => ({ id: m[1], group: m[2], name: m[3], blurb: m[4].replace(/\\'/g, "'") }));
if (TOOLS.length < 20) throw new Error('Could not read the tool list from app.js');
const nameOfSlug = (slug) => { const id = SLUGS[slug] ? slug : null; const t = TOOLS.find((x) => SLUGS[x.id] === slug); return t ? t.name : PAGES[slug]?.h1 || id; };
const toolList = () => '<h2>All PDF tools</h2>\n<ul class="seo-tools">\n' + TOOLS.map((x) => `<li><a href="/${SLUGS[x.id]}">${esc(x.name)}</a>: ${esc(x.blurb)}</li>`).join('\n') + '\n</ul>';

const template = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

function head(html, { title, desc, url, ld }) {
  const block = [
    `<title>${esc(title)}</title>`,
    `<meta name="description" content="${esc(desc)}">`,
    `<link rel="canonical" href="${url}">`,
    `<meta property="og:type" content="website">`, `<meta property="og:site_name" content="PDFMoosie">`, `<meta property="og:locale" content="en_CA">`, `<meta property="og:locale:alternate" content="fr_CA">`,
    `<meta property="og:title" content="${esc(title)}">`, `<meta property="og:description" content="${esc(desc)}">`, `<meta property="og:url" content="${url}">`, `<meta property="og:image" content="${ORIGIN}/assets/og.png">`,
    `<meta name="twitter:card" content="summary_large_image">`, `<meta name="twitter:title" content="${esc(title)}">`, `<meta name="twitter:description" content="${esc(desc)}">`, `<meta name="twitter:image" content="${ORIGIN}/assets/og.png">`,
    ...ld.map((o) => `<script type="application/ld+json">${json(o)}</script>`),
  ].join('\n');
  return between(html, '<!-- seo-head:start -->', '<!-- seo-head:end -->', block);
}
const org = { '@context': 'https://schema.org', '@type': 'Organization', name: 'PDFMoosie', url: ORIGIN + '/', logo: ORIGIN + '/assets/icons/icon-512.png', email: 'hello@pdfmoosie.com' };
const faqLd = (qa) => ({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: qa.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) });
const crumbs = (name, url) => ({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'PDFMoosie', item: ORIGIN + '/' }, { '@type': 'ListItem', position: 2, name, item: url }] });
const app = (name, url, desc, features) => ({ '@context': 'https://schema.org', '@type': 'WebApplication', name, url, applicationCategory: 'BusinessApplication', operatingSystem: 'Any (web browser)', browserRequirements: 'Requires JavaScript', inLanguage: ['en', 'fr'], description: desc, isAccessibleForFree: true, offers: { '@type': 'Offer', price: '0', priceCurrency: 'CAD' }, ...(features ? { featureList: features } : {}), image: ORIGIN + '/assets/og.png', provider: { '@type': 'Organization', name: 'PDFMoosie', url: ORIGIN + '/' } });

// The help text shown under a tool. The app draws the same thing from the same data (seoSection in app.js).
export function body(slug) {
  const p = PAGES[slug]; const faq = [...p.faq, ...commonFaq(p)];
  return [`<article class="seo-page">`, `<h1>${esc(p.h1)}</h1>`, `<p class="seo-intro">${esc(p.intro)}</p>`,
    `<h2>How to ${esc(p.kw)}</h2>`, `<ol class="seo-steps">${p.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>`,
    `<h2>Why use PDFMoosie</h2>`, `<ul class="seo-why">${p.why.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>`,
    `<h2>Questions and answers</h2>`, faq.map(([q, a]) => `<h3>${esc(q)}</h3>\n<p>${esc(a)}</p>`).join('\n'),
    `<h2>Related tools</h2>`, `<ul class="seo-related">${(RELATED[slug] || []).map((r) => `<li><a href="/${r}">${esc(nameOfSlug(r))}</a></li>`).join('')}</ul>`,
    `</article>`, toolList()].join('\n');
}

const out = path.join(ROOT, 'p'); if (!CHECK) { fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out); }
const urls = [{ loc: ORIGIN + '/', pri: '1.0' }];
const toolSlugs = [...TOOLS.map((x) => SLUGS[x.id]), ...Object.keys(ALIASES)];
for (const slug of toolSlugs) {
  const p = PAGES[slug]; if (!p) throw new Error('No page text in seo.js for ' + slug);
  const url = `${ORIGIN}/${slug}`, faq = [...p.faq, ...commonFaq(p)];
  let html = head(template, { title: p.title, desc: p.desc, url, ld: [app(p.h1 + ' by PDFMoosie', url, p.desc), faqLd(faq), crumbs(p.h1, url), org] });
  html = between(html, '<!-- seo:start -->', '<!-- seo:end -->', `<div class="prerender">\n${body(slug)}\n</div>`);
  write(path.join(out, slug + '.html'), html); urls.push({ loc: url, pri: ALIASES[slug] ? '0.7' : '0.9' });
}
for (const [slug, info] of Object.entries(INFO_PAGES)) {
  const url = `${ORIGIN}/${slug}`;
  let html = head(template, { title: info.title, desc: info.desc, url, ld: [crumbs(info.title.split(' | ')[0], url), org] });
  html = between(html, '<!-- seo:start -->', '<!-- seo:end -->', `<div class="prerender">\n<h1>${esc(info.title.split(' | ')[0])}</h1>\n<p>${esc(info.desc)}</p>\n${toolList()}\n</div>`);
  write(path.join(out, slug + '.html'), html); urls.push({ loc: url, pri: '0.4' });
}

// The home page keeps its own text, with the tool list and structured data brought up to date.
const n = TOOLS.length;
const homeTitle = 'PDFMoosie: free PDF editor, sign, merge and compress online';
const homeDesc = `Free online PDF editor. Edit, sign, fill forms, merge, split, compress, convert and protect PDFs with ${n} tools in your browser. No upload, no account.`;
const homeFaq = [['Is PDFMoosie really private?', 'Yes. The tools run in your browser, so your files are opened and changed on your own device. A file only reaches our server if you choose to save it to your account. There are no ads.'],
  ['Do I need to pay or sign up?', 'No. Every tool is free to use without an account. A free account is optional: it lets you save finished files for 30 days and keeps your signatures and settings on every device.'],
  ['Does it work on my phone?', 'Yes. PDFMoosie works in modern browsers on phones, tablets and computers, and can be installed like an app. Very large files depend on how much memory your device has.'],
  ['Can I edit the existing text in a PDF?', 'Yes. Tap a line of text to change it. The document keeps its own embedded font, so the edit matches the rest of the page.']];
let home = head(template, { title: homeTitle, desc: homeDesc, url: ORIGIN + '/', ld: [app('PDFMoosie', ORIGIN + '/', `Free PDF editor that runs in your browser: edit, sign, merge, split, compress, convert and protect PDF files without uploading them.`, TOOLS.map((x) => x.name)), faqLd(homeFaq), org] });
home = between(home, '<!-- seo:start -->', '<!-- seo:end -->', `<div class="prerender">\n<h1>PDFMoosie: free PDF editor that works in your browser</h1>\n<p>Edit, sign, organize, convert and protect PDF documents with ${n} free tools. Your files are processed on your own device, so nothing is uploaded unless you choose to save it. No account needed. Available in English and French.</p>\n${toolList()}\n<h2>Common questions</h2>\n${homeFaq.map(([q, a]) => `<h3>${esc(q)}</h3>\n<p>${esc(a)}</p>`).join('\n')}\n</div>`);
write(path.join(ROOT, 'index.html'), home);

write(path.join(ROOT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${u.loc}</loc><lastmod>${LASTMOD}</lastmod><priority>${u.pri}</priority></url>`).join('\n')}\n</urlset>\n`);
// The release marker, and a guard against changing program files without a new release number.
{ const dir = path.join(ROOT, 'zz-release'), file = path.join(dir, RELEASE + '.txt'), text = `PDFMoosie ${RELEASE}\n${fingerprint()}\n`;
  if (!CHECK) { fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir); }
  write(file, text);
  if (CHECK && fs.existsSync(dir) && fs.readdirSync(dir).length !== 1) stale.push('zz-release/ (old markers)');
  let pushed = ''; try { pushed = execSync(`git show HEAD:zz-release/${RELEASE}.txt`, { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] }).toString(); } catch { /* this release has not been committed yet */ }
  if (pushed && pushed !== text) { console.log(`Program files changed since ${RELEASE} was committed. Give the change a new release number in src/version.js and sw.js.`); process.exit(1); } }
// CHANGELOG.md for the GitHub page, written from the same release notes the app shows: grouped by month, newest first,
// with "New tool:" and similar openings in bold so the big changes stand out.
{ const d = (x) => new Date(x + 'T12:00:00Z'); const opt = (o) => ({ ...o, timeZone: 'UTC' });
  const month = (x) => d(x).toLocaleDateString('en-CA', opt({ year: 'numeric', month: 'long' })); const short = (x) => d(x).toLocaleDateString('en-CA', opt({ month: 'short', day: 'numeric' }));
  const line = (t) => '- ' + t.replace(/^(New tool|New tools|New|Five new tools|Seven new [a-z ]+styles|Fixed|Faster)(:)?/, (m, a, b) => `**${a}${b || ''}**`);
  let md = `# Changelog\n\nWhat changed in [PDFMoosie](https://pdfmoosie.com), newest first. The same notes appear in the app under What's new.\n\n**Latest:** v${RELEASES[0].v}, ${d(RELEASES[0].date).toLocaleDateString('en-CA', opt({ year: 'numeric', month: 'long', day: 'numeric' }))}\n`;
  let cur = '';
  for (const r of RELEASES) { const m = month(r.date); if (m !== cur) { md += `\n## ${m}\n`; cur = m; } md += `\n### v${r.v} · ${short(r.date)}\n\n${r.items.map(line).join('\n')}\n`; }
  write(path.join(ROOT, 'CHANGELOG.md'), md); }
if (CHECK) { if (fs.readdirSync(out).length !== urls.length - 1) stale.push('p/ (extra or missing pages)'); console.log(stale.length ? 'Out of date, run node tools/seo-pages.mjs: ' + stale.join(', ') : 'Search pages are up to date.'); process.exit(stale.length ? 1 : 0); }
console.log(`Wrote ${urls.length - 1} pages, index.html and sitemap.xml (${urls.length} addresses).`);
