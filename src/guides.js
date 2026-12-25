// The Guides list and each guide page in the app. The words come from guides-data.js, which the page generator
// also uses for the plain pages search engines read, so both always match.
import { el, icon } from './core.js';
import { GUIDES, GUIDES_INFO, readMinutes, guideBySlug, prettyDate } from './guides-data.js';
import { SLUGS } from './routes.js';

const cover = (g, cls) => el('img', { class: cls, src: `assets/guides/${g.slug}.svg`, alt: '', width: 800, height: 420, loading: cls === 'gd-hero' ? 'eager' : 'lazy', decoding: 'async', fetchpriority: cls === 'gd-hero' ? 'high' : 'auto' });
const meta = (g) => el('p', { class: 'gd-meta' }, el('span', { class: 'gd-cat', text: g.cat }), el('span', { text: `${prettyDate(g.date)} · ${readMinutes(g)} min read` }));

// What the browser tab and a shared link show for a guide page.
export function guideHead(id) {
  if (id === 'guides') return GUIDES_INFO;
  const g = GUIDES.find((x) => 'guide-' + x.key === id);
  return g ? { title: `${g.title} | PDFMoosie`, desc: g.desc } : null;
}

export function guidesPage(root) {
  const cats = ['All', ...new Set(GUIDES.map((g) => g.cat))]; let on = 'All';
  const list = el('div', { class: 'gd-list' });
  const draw = () => list.replaceChildren(...GUIDES.filter((g) => on === 'All' || g.cat === on).map((g) =>
    el('a', { class: 'gd-card', href: '/' + g.slug }, cover(g, 'gd-cover'), el('div', { class: 'gd-card-body' }, meta(g), el('h2', { text: g.title }), el('p', { class: 'muted', text: g.desc })))));
  const chips = el('div', { class: 'gd-chips', role: 'group', 'aria-label': 'Filter guides' }, cats.map((c) => el('button', { type: 'button', class: 'gd-chip' + (c === on ? ' on' : ''), 'aria-pressed': String(c === on), text: c,
    onclick: (e) => { on = c; chips.querySelectorAll('.gd-chip').forEach((b) => { const yes = b === e.currentTarget; b.classList.toggle('on', yes); b.setAttribute('aria-pressed', String(yes)); }); draw(); } })));
  draw();
  root.append(el('div', { class: 'gd gd-index' }, el('a', { class: 'back', href: '#/' }, icon('arrow-left', 16), el('span', { text: 'Home' })), el('header', { class: 'gd-head' }, el('h1', { text: 'PDF guides' }), el('p', { class: 'gd-lead', text: 'Step-by-step help for everyday documents. Every tool works on your own device, so your files are never uploaded.' })), chips, list));
}

export function guidePage(root, key) {
  const g = GUIDES.find((x) => x.key === key); if (!g) return;
  const toolSlug = SLUGS[g.tool];
  const tryIt = () => el('aside', { class: 'gd-try' }, el('div', {}, el('p', { class: 'gd-try-title', text: 'Try it now' }), el('p', { class: 'gd-try-sub', text: 'Free, no sign-up, and your file stays on your device.' })),
    el('a', { class: 'btn primary', href: '/' + toolSlug }, el('span', { text: 'Open the tool' }), icon('chevron-right', 16)));
  const go = (i) => (e) => { e.preventDefault(); document.getElementById('gd-s' + i)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  const toc = el('nav', { class: 'gd-toc', 'aria-label': 'On this page' }, el('p', { class: 'gd-toc-title', text: 'On this page' }),
    el('ol', {}, [...g.sections.map((s, i) => el('li', {}, el('a', { href: '#', text: s.h, onclick: go(i) }))), el('li', {}, el('a', { href: '#', text: 'Questions and answers', onclick: go('faq') }))]));
  const secs = g.sections.map((s, i) => el('section', { id: 'gd-s' + i },
    el('h2', { text: s.h }), ...(s.p || []).map((t) => el('p', { text: t })), s.list ? el('ul', {}, s.list.map((t) => el('li', { text: t }))) : null,
    s.steps ? el('ol', { class: 'gd-steps' }, s.steps.map((t) => el('li', { text: t }))) : null, s.tip ? el('p', { class: 'gd-tip' }, icon('sparkles', 16), el('span', { text: s.tip })) : null));
  const half = Math.ceil(secs.length / 2);
  const related = g.related.map(guideBySlug).filter(Boolean);
  root.append(el('div', { class: 'gd gd-page' },
    el('header', { class: 'gd-head' }, el('a', { class: 'back', href: '/guides' }, icon('arrow-left', 16), el('span', { text: 'Guides' })),
      el('h1', { text: g.title }), el('p', { class: 'gd-byline', text: `PDFMoosie team · ${prettyDate(g.date)} · ${readMinutes(g)} min read` })),
    cover(g, 'gd-hero'),
    el('div', { class: 'gd-cols' }, toc, el('article', { class: 'gd-article' }, el('p', { class: 'gd-intro', text: g.intro }),
      ...secs.slice(0, half), tryIt(), ...secs.slice(half),
      el('section', { id: 'gd-sfaq' }, el('h2', { text: 'Questions and answers' }), el('div', { class: 'seo-faq' }, g.faq.map(([q, a]) => el('details', {}, el('summary', { text: q }), el('p', { text: a }))))),
      tryIt())),
    related.length ? el('section', { class: 'gd-related' }, el('h2', { text: 'Related guides' }), el('div', { class: 'gd-list' }, related.map((r) => el('a', { class: 'gd-card', href: '/' + r.slug }, cover(r, 'gd-cover'), el('div', { class: 'gd-card-body' }, meta(r), el('h3', { text: r.title })))))) : null));
}
