// Builds the extension folder (and a zip) from src/ plus the site's own tool list, icons and logo, so the two never drift apart.
// usage: node build.mjs [base-url] [out-dir]
import fs from 'node:fs'; import path from 'node:path'; import { execSync } from 'node:child_process';
const here = path.dirname(new URL(import.meta.url).pathname), site = path.join(here, '..');
const BASE = (process.argv[2] || 'https://pdfmoosie.com').replace(/\/$/, ''), out = process.argv[3] || path.join(here, 'dist');
fs.rmSync(out, { recursive: true, force: true }); fs.cpSync(path.join(here, 'src'), out, { recursive: true });
const app = fs.readFileSync(path.join(site, 'src/app.js'), 'utf8'); const { SLUGS } = await import(path.join(site, 'src/routes.js')); const { ICONS } = await import(path.join(site, 'src/icons.js')); const frMap = (await import(path.join(site, 'src/fr.js'))).default.exact;
const tools = [...app.matchAll(/\{ id: '([^']+)', group: '([^']+)', name: '([^']+)', icon: '([^']+)'/g)].map(([, id, group, name, icon]) => ({ id, group, name, icon, slug: SLUGS[id], fr: frMap[name] || '' }));
if (tools.length < 25 || tools.some((t) => !t.slug || !ICONS[t.icon])) throw new Error('tool list could not be read from the site');
ICONS['external-link'] ||= '<path d="M15 3h6v6" /><path d="M10 14 21 3" /><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />';
const need = new Set([...tools.map((t) => t.icon), 'external-link', 'search', 'shield-check', 'file-text', 'upload']); const icons = {}; for (const n of need) { if (!ICONS[n]) throw new Error('missing icon ' + n); icons[n] = ICONS[n]; }
const STARTERS = ['forms', 'edit', 'merge', 'compress', 'word-to-pdf', 'jpg-to-pdf'];
fs.writeFileSync(path.join(out, 'tools.js'), `export const BASE = ${JSON.stringify(BASE)};\nexport const STARTERS = ${JSON.stringify(STARTERS)};\nexport const TOOLS = ${JSON.stringify(tools)};\nexport const ICONS = ${JSON.stringify(icons)};\n`);
for (const f of ['manifest.json', 'background.js']) fs.writeFileSync(path.join(out, f), fs.readFileSync(path.join(out, f), 'utf8').replaceAll('__BASE__', BASE));
fs.mkdirSync(path.join(out, 'icons')); for (const [n, f] of [[16, 'favicon-16'], [32, 'favicon-32'], [48, 'icon-48'], [128, 'icon-128']]) fs.copyFileSync(path.join(site, `assets/icons/${f}.png`), path.join(out, `icons/${n}.png`));
fs.copyFileSync(path.join(site, 'assets/brand/logo.webp'), path.join(out, 'logo.webp'));
if (!process.argv[3]) { const zip = path.join(here, 'pdfmoosie-extension.zip'); fs.rmSync(zip, { force: true }); execSync(`cd "${out}" && zip -qr "${zip}" .`); console.log('built', zip, tools.length, 'tools'); } else console.log('built', out, tools.length, 'tools');
