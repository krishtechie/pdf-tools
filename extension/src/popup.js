// The toolbar panel: a banner when the open tab is a PDF, a search box, and links to the tools. Tools open on PDFMoosie's own site.
import { BASE, TOOLS, ICONS, STARTERS } from './tools.js';
const $ = (id) => document.getElementById(id), m = (k, ...a) => chrome.i18n.getMessage(k, a);
const fr = chrome.i18n.getUILanguage().toLowerCase().startsWith('fr');
const svg = (name, size = 18) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) s.setAttribute(k, v);
  s.innerHTML = ICONS[name] || ''; return s; }; // icon drawings are bundled with the extension, never fetched
const go = (path) => { chrome.tabs.create({ url: BASE + '/' + path }); window.close(); };
const label = (t) => (fr && t.fr) || t.name;

$('site').append(svg('external-link')); $('site').title = m('openSite'); $('site').setAttribute('aria-label', m('openSite')); $('site').onclick = () => go('');
$('search-ic').append(svg('search', 16)); $('q').placeholder = m('find'); $('q').setAttribute('aria-label', m('find'));
$('shield').append(svg('shield-check', 15)); $('private').textContent = m('private');
$('all').textContent = m('all', String(TOOLS.length)); $('all').onclick = () => go('?go=tools');
$('tab-ic').append(svg('file-text', 22)); $('tab-h').textContent = m('tabIsPdf'); $('open').append(svg('upload', 16), document.createTextNode(m('openIn')));

// The closest name first: starts with the words typed, then has them in the name, then in the address.
const plain = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''), rank = (t, q) => { const at = plain(label(t)).indexOf(plain(q)); return at === 0 ? 0 : at > 0 ? 1 : 2; };
const draw = () => {
  const q = $('q').value.trim().toLowerCase(); const fold = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const list = q ? TOOLS.filter((t) => fold(label(t) + ' ' + t.name + ' ' + t.slug.replace(/-/g, ' ')).includes(fold(q))).sort((a, b) => rank(a, q) - rank(b, q)) : STARTERS.map((id) => TOOLS.find((t) => t.id === id)).filter(Boolean);
  $('label').textContent = q ? m('results') : m('mostUsed'); $('none').hidden = !!list.length; $('none').textContent = m('none'); $('label').hidden = !list.length;
  $('tools').replaceChildren(...list.map((t) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'tool'; b.dataset.slug = t.slug; const c = document.createElement('span'); c.className = 'chip'; c.dataset.group = t.group; c.append(svg(t.icon, 16)); const s = document.createElement('span'); s.textContent = label(t); b.append(c, s); b.onclick = () => go(t.slug); return b; }));
};
$('q').addEventListener('input', draw); $('q').addEventListener('keydown', (e) => { if (e.key === 'Enter') document.querySelector('.tool')?.click(); }); draw(); $('q').focus();

// Is the tab the person is looking at a PDF? An address ending in .pdf says so. Other addresses (an email attachment, a download link) are asked
// for their file type only, which the tab already allows because the person opened this panel on it; the content is not read here.
const fileName = (res, path) => { const cd = res && res.headers.get('content-disposition'); const f = cd && /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(cd); let n = ''; try { n = decodeURIComponent(f ? f[1] : path.split('/').pop()); } catch { n = ''; } return n.trim() || m('tabIsPdf'); };
const isPdf = async (url) => { const stop = new AbortController(); const t = setTimeout(() => stop.abort(), 6000);
  try { const res = await fetch(url, { credentials: 'include', cache: 'force-cache', signal: stop.signal }); const pdf = res.ok && /application\/(x-)?pdf/i.test(res.headers.get('content-type') || ''); stop.abort(); return pdf ? res : null; } catch { return null; } finally { clearTimeout(t); } };
chrome.tabs.query({ active: true, currentWindow: true }).then(async ([tab]) => {
  const url = tab && tab.url || ''; let path = ''; try { path = new URL(url).pathname; } catch { return; } const proto = new URL(url).protocol;
  if (proto === 'file:' && /\.pdf$/i.test(path)) { // a PDF on this computer: an extension may not read it, so the person picks it on the site instead
    $('tab-h').textContent = m('localH'); $('tab-name').textContent = m('localP'); $('tab-name').classList.add('wrap'); $('open').replaceChildren(svg('upload', 16), document.createTextNode(m('openSite'))); $('open').onclick = () => go('read-pdf'); $('tab').hidden = false; return; }
  if (!/^https?:$/.test(proto)) return;
  let name; if (/\.pdf$/i.test(path)) name = fileName(null, path); else { const res = await isPdf(url); if (!res) return; name = fileName(res, ''); }
  $('tab-name').textContent = name; $('tab').hidden = false;
  $('open').onclick = async () => { $('open').disabled = true; await chrome.runtime.sendMessage({ type: 'open', url }); window.close(); };
}).catch(() => {});
