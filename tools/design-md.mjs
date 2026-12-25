// Fills the values in DESIGN.md from the token block in style/app.css, so the guide always shows what the site really uses.
// node tools/design-md.mjs writes it; node tools/design-md.mjs --check only says whether it is up to date.
import fs from 'fs';
const css = fs.readFileSync('style/app.css', 'utf8'), block = css.slice(css.indexOf('DESIGN TOKENS'), css.indexOf('END OF DESIGN TOKENS')), cut = block.indexOf('html[data-theme=dark]');
const read = (s) => Object.fromEntries([...s.matchAll(/(--[\w-]+):([^;}]+)/g)].map((m) => [m[1], m[2].trim()])), light = read(block.slice(0, cut)), dark = read(block.slice(cut)), was = fs.readFileSync('DESIGN.md', 'utf8');
const now = was.replace(/^\| `(--[\w-]+)` \| ([^|]*) \| ([^|]*) \|/gm, (row, name) => { if (!light[name]) throw new Error('DESIGN.md lists ' + name + ', which is not in style/app.css'); return `| \`${name}\` | ${light[name]} | ${dark[name] || 'same'} |`; });
if (process.argv.includes('--check')) { if (now !== was) { console.log('DESIGN.md does not match style/app.css. Run: node tools/design-md.mjs'); process.exit(1); } console.log('DESIGN.md is up to date.'); } else { fs.writeFileSync('DESIGN.md', now); console.log('DESIGN.md written.'); }
