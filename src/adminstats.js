// The Visitors view in the administrator page: who is here now, how many came, from where, and how they use the tools.
import { NAMES, btn, el, icon, lang, t } from './core.js';

const LABELS = {
  nohuman: 'Never tapped, clicked or scrolled (likely bots, left out of visitors)', bot_ua: 'Other bots (no name given)', bot_driver: 'Scripted browsers (Selenium, Puppeteer or similar)', blk_contact_trap: 'Contact form: hidden field filled in', blk_contact_nopass: 'Contact form: sent without opening the form',
  blk_contact_fast: 'Contact form: sent too fast', blk_contact_stale: 'Contact form: form left open too long', blk_contact_links: 'Contact form: too many links',
  blk_limit_login: 'Sign-in: too many tries for one account', blk_limit_login_ip: 'Sign-in: too many tries from one network', blk_limit_signup: 'Sign-up: too many tries', blk_limit_forgot: 'Password reset: too many tries',
  blk_limit_forgot_ip: 'Password reset: too many tries from one network', blk_limit_resend: 'Confirmation email: too many resends', blk_limit_google: 'Google sign-in: too many tries', blk_limit_feedback: 'Feedback: too many messages',
  blk_limit_report: 'Error reports: too many', blk_limit_hit: 'Visitor counter: too many requests', blk_limit_use: 'Tool counter: too many requests', blk_limit_pwchange: 'Password change: too many tries',
};
// What each named bot is, so the Visitors page says who visited, not just "bots".
const BOTS = { google: 'Googlebot (Google search)', bing: 'Bingbot (Bing search)', apple: 'Applebot (Apple search and Siri)', duckduckgo: 'DuckDuckBot (DuckDuckGo search)', yandex: 'YandexBot (Yandex search)', baidu: 'Baiduspider (Baidu search)', petal: 'PetalBot (Huawei search)',
  openai: 'GPTBot (OpenAI)', anthropic: 'ClaudeBot (Anthropic)', perplexity: 'PerplexityBot (Perplexity)', commoncrawl: 'CCBot (Common Crawl)', bytedance: 'Bytespider (ByteDance)', ahrefs: 'AhrefsBot (SEO tool)', semrush: 'SemrushBot (SEO tool)', majestic: 'MJ12bot (Majestic SEO)', moz: 'DotBot (Moz SEO)',
  facebook: 'Facebook link preview', x: 'X (Twitter) link preview', linkedin: 'LinkedIn link preview', slack: 'Slack link preview', discord: 'Discord link preview', whatsapp: 'WhatsApp link preview', telegram: 'Telegram link preview', reddit: 'Reddit link preview',
  lighthouse: 'Google Lighthouse (speed test)', headless: 'Headless Chrome (automated testing or scraping)', uptime: 'Uptime monitor (checks the site is online)', curl: 'curl (command-line tool)', wget: 'wget (command-line tool)', python: 'Python script', go: 'Go script', java: 'Java script', scrapy: 'Scrapy (scraper)', noname: 'No browser name (scripts)', other: 'Other bots' };
const dur = (s) => { s = Math.round(s || 0); if (s < 60) return `${s}s`; const m = Math.floor(s / 60); return m < 60 ? `${m}m ${s % 60}s` : `${Math.floor(m / 60)}h ${m % 60}m`; };
const num = (n) => Number(n || 0).toLocaleString(lang() === 'fr' ? 'fr-CA' : 'en-CA');
let regionNames; const country = (c) => { if (!c) return t('Unknown'); try { regionNames = regionNames || new Intl.DisplayNames([lang() === 'fr' ? 'fr-CA' : 'en-CA'], { type: 'region' }); return regionNames.of(c) || c; } catch { return c; } };
const page = (p) => t(NAMES[p] || p || 'Home');
const plain = (v) => document.createTextNode(v == null ? '' : String(v));

// ---- small drawing helpers (plain SVG, nothing loaded from outside) ----
const NS = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs = {}, ...kids) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) if (v != null) n.setAttribute(k, v); n.append(...kids.flat().filter(Boolean)); return n; };
// A smooth line through the points (Catmull-Rom turned into curves), so charts read as trends rather than jagged steps.
const smooth = (pts) => pts.length < 2 ? (pts.length ? `M${pts[0][0]},${pts[0][1]}` : '') : pts.reduce((d, p, i, a) => { if (!i) return `M${p[0]},${p[1]}`; const p0 = a[i - 2] || a[i - 1], p1 = a[i - 1], p2 = p, p3 = a[i + 1] || p; const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6], c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6]; return `${d} C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`; }, '');
let gid = 0;
function spark(values, color) {
  const w = 120, h = 44, max = Math.max(1, ...values), pts = values.map((v, i) => [values.length < 2 ? w : (i / (values.length - 1)) * w, h - 4 - (v / max) * (h - 10)]), id = 'sg' + (++gid), line = smooth(pts);
  return svg('svg', { class: 'spark', viewBox: `0 0 ${w} ${h}`, 'aria-hidden': 'true', preserveAspectRatio: 'none' }, svg('defs', {}, svg('linearGradient', { id, x1: 0, y1: 0, x2: 0, y2: 1 }, svg('stop', { offset: '0', 'stop-color': color, 'stop-opacity': '.22' }), svg('stop', { offset: '1', 'stop-color': color, 'stop-opacity': '0' }))),
    line ? svg('path', { d: `${line} L${w},${h} L0,${h} Z`, fill: `url(#${id})` }) : null, line ? svg('path', { d: line, fill: 'none', stroke: color, 'stroke-width': 2.2, 'stroke-linecap': 'round', 'vector-effect': 'non-scaling-stroke' }) : null);
}
const trend = (cur, prev) => { if (!prev && !cur) return null; if (!prev) return el('span', { class: 'trend up', text: 'New' }); const p = ((cur - prev) / prev) * 100, r = Math.abs(p) < 10 ? p.toFixed(1) : Math.round(p);
  return el('span', { class: 'trend ' + (p >= 0 ? 'up' : 'down'), title: t('Compared with the period before') }, plain((p >= 0 ? '+' : '') + String(r).replace('.0', '') + '%')); };
// Plain names for where a visit came from.
const APPS = { instagram: 'Instagram', facebook: 'Facebook', linkedin: 'LinkedIn', tiktok: 'TikTok', snapchat: 'Snapchat', pinterest: 'Pinterest', reddit: 'Reddit', line: 'LINE', google: 'Google' };
const PKGS = { 'com.google.android.gm': 'Gmail', 'com.google.android.googlequicksearchbox': 'Google', 'com.linkedin.android': 'LinkedIn', 'com.slack': 'Slack', 'org.telegram.messenger': 'Telegram', 'com.whatsapp': 'WhatsApp', 'com.microsoft.office.outlook': 'Outlook', 'com.facebook.katana': 'Facebook', 'com.instagram.android': 'Instagram' };
const SITES = { 'google.com': 'Google search', 'google.ca': 'Google search', 'bing.com': 'Bing search', 'duckduckgo.com': 'DuckDuckGo search', 'search.yahoo.com': 'Yahoo search', 'chatgpt.com': 'ChatGPT', 'claude.ai': 'Claude', 'facebook.com': 'Facebook', 'm.facebook.com': 'Facebook', 'l.facebook.com': 'Facebook', 'lm.facebook.com': 'Facebook', 'instagram.com': 'Instagram', 'l.instagram.com': 'Instagram', 't.co': 'X (Twitter)', 'linkedin.com': 'LinkedIn', 'lnkd.in': 'LinkedIn', 'reddit.com': 'Reddit', 'krishdesigns.com': 'krishdesigns.com' };
const source = (k) => !k ? t('Typed in or bookmarked') : k === 'app:installed' ? t('PDFMoosie app on the home screen') : k.startsWith('inapp:') ? `${APPS[k.slice(6)] || k.slice(6)} ${t('app')}` : k.startsWith('link:') ? `${t('Tagged link')}: ${k.slice(5)}` : PKGS[k] ? `${PKGS[k]} ${t('app')}` : SITES[k] || k;
const fmtSize = (n) => n < 1048576 ? `${Math.round(n / 1024)} KB` : n < 1073741824 ? `${(n / 1048576).toFixed(1)} MB` : `${(n / 1073741824).toFixed(2)} GB`;
const flag = (c) => /^[A-Z]{2}$/.test(c || '') ? String.fromCodePoint(...[...c].map((x) => 127397 + x.charCodeAt(0))) : '🌐';

export function visitorsView(box, api, go = () => {}) {
  let days = 7, mine = false, data = null, timer = null, metric = 'visitors', place = 'countries';
  const range = el('div', { class: 'f-tabs', role: 'group', 'aria-label': 'Period' }, [[1, 'Today'], [7, '7 days'], [30, '30 days']].map(([d, label]) => el('button', { type: 'button', class: 'f-tab' + (d === days ? ' on' : ''), 'aria-pressed': String(d === days), 'data-days': d, text: label, onclick: (e) => { days = d; range.querySelectorAll('.f-tab').forEach((b) => { b.classList.toggle('on', b === e.currentTarget); b.setAttribute('aria-pressed', String(b === e.currentTarget)); }); load(true); } })));
  const me = el('input', { type: 'checkbox', onchange: () => { mine = me.checked; load(true); } });
  const livePill = el('span', { class: 'live-pill', role: 'status' });
  const head = el('div', { class: 'vis-head' }, range, livePill, el('label', { class: 'vis-mine' }, me, el('span', { text: 'Include my own visits' })));
  const out = el('div', { class: 'vis-body' });
  box.replaceChildren(head, out);
  const card = (title, kids, opts = {}) => el('section', { class: 'vis-card' + (opts.cls ? ' ' + opts.cls : '') }, el('div', { class: 'vis-cardhead' }, el('h3', { text: title }), opts.tool || null), ...(kids && [].concat(kids).filter(Boolean).length ? [].concat(kids) : [el('p', { class: 'muted vis-empty', text: opts.empty || 'Nothing yet.' })]));
  const bars = (list, label, total, color) => { const max = Math.max(1, ...list.map((x) => +x.n)); return list.map((x) => el('div', { class: 'pbar' }, el('div', { class: 'pbar-top' }, el('span', { class: 'pbar-name' }, plain(label(x))), el('span', { class: 'pbar-n' }, plain(total ? `${num(x.n)} · ${Math.round((+x.n / total) * 100)}%` : num(x.n)))), el('span', { class: 'pbar-track' }, el('i', { style: { width: Math.max(2, (+x.n / (total || max)) * 100) + '%', ...(color ? { background: color } : {}) } })))); };
  const pick = (opts, value, onchange, label) => { const s = el('select', { class: 'vis-select', 'aria-label': t(label), onchange: (e) => onchange(e.target.value) }, opts.map(([v, l]) => el('option', { value: v, text: l }))); s.value = value; return s; };

  // The big chart: one metric over 30 days as a smooth line with a soft fill. Hover or tap a day to see its numbers.
  let shownDay = null; // the day whose numbers are open, kept when the live refresh draws the chart again
  function overview(series) {
    // On a phone the chart is drawn at phone size, so its labels stay readable instead of shrinking with it.
    const narrow = (out.clientWidth || innerWidth) < 560, rows = series.slice(-30), W = narrow ? 340 : 720, H = narrow ? 220 : 250, L = narrow ? 30 : 34, B = 28, T = 12, vals = rows.map((r) => metric === 'secs' ? Math.round(r.secs / Math.max(1, r.visits)) : r[metric]);
    const max = Math.max(4, ...vals), step = Math.pow(10, Math.floor(Math.log10(max))), top = Math.ceil(max / step) * step;
    const x = (i) => L + (i / (rows.length - 1)) * (W - L - 8), y = (v) => T + (1 - v / top) * (H - T - B), pts = vals.map((v, i) => [x(i), y(v)]), line = smooth(pts), id = 'ov' + (++gid);
    const tip = el('div', { class: 'ov-tip', hidden: true }), dot = svg('circle', { r: 5, class: 'ov-dot', visibility: 'hidden' }), guide = svg('line', { class: 'ov-guide', y1: T, y2: H - B, visibility: 'hidden' });
    const fmt = (v) => metric === 'secs' ? dur(v) : num(v);
    const show = (i) => { shownDay = rows[i].day; const [px, py] = pts[i], prev = i ? vals[i - 1] : null; dot.setAttribute('cx', px); dot.setAttribute('cy', py); dot.setAttribute('visibility', 'visible'); guide.setAttribute('x1', px); guide.setAttribute('x2', px); guide.setAttribute('visibility', 'visible');
      const ch = prev ? Math.round(((vals[i] - prev) / prev) * 100) : null; tip.replaceChildren(el('span', {}, plain(new Date(rows[i].day + 'T12:00').toLocaleDateString(lang() === 'fr' ? 'fr-CA' : 'en-CA', { month: 'short', day: 'numeric' }))), el('strong', {}, plain(fmt(vals[i]))), ch != null && isFinite(ch) ? el('span', { class: 'trend ' + (ch >= 0 ? 'up' : 'down') }, plain((ch >= 0 ? '+' : '') + ch + '%')) : null);
      tip.hidden = false; tip.style.left = (px / W) * 100 + '%'; tip.style.top = (py / H) * 100 + '%'; };
    const hide = () => { shownDay = null; tip.hidden = true; dot.setAttribute('visibility', 'hidden'); guide.setAttribute('visibility', 'hidden'); };
    const grid = [0, 0.25, 0.5, 0.75, 1].map((f) => [svg('line', { class: 'ov-grid', x1: L, x2: W - 8, y1: y(top * f), y2: y(top * f) }), svg('text', { class: 'ov-y', x: L - 8, y: y(top * f) + 4 }, metric === 'secs' ? dur(top * f) : num(Math.round(top * f)))]);
    const ticks = rows.map((r, i) => (i % (narrow ? 10 : 5) === 0 || i === rows.length - 1) ? svg('text', { class: 'ov-x', x: x(i), y: H - 6 }, new Date(r.day + 'T12:00').toLocaleDateString(lang() === 'fr' ? 'fr-CA' : 'en-CA', { month: 'short', day: 'numeric' })) : null);
    const hits = rows.map((r, i) => svg('rect', { x: x(i) - (W - L) / rows.length / 2, y: T, width: (W - L) / rows.length, height: H - T - B, fill: 'transparent', onmouseenter: null }));
    hits.forEach((h, i) => { h.addEventListener('mouseenter', () => show(i)); h.addEventListener('click', () => show(i)); });
    const chart = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'ov-svg', role: 'img', 'aria-label': `${t(metricLabel())}: ` + rows.map((r, i) => `${r.day} ${fmt(vals[i])}`).join(', ') },
      svg('defs', {}, svg('linearGradient', { id, x1: 0, y1: 0, x2: 0, y2: 1 }, svg('stop', { offset: '0', 'stop-color': '#E52427', 'stop-opacity': '.20' }), svg('stop', { offset: '1', 'stop-color': '#E52427', 'stop-opacity': '0' }))),
      grid, ticks, svg('path', { d: `${line} L${x(rows.length - 1)},${H - B} L${L},${H - B} Z`, fill: `url(#${id})` }), svg('path', { d: line, class: 'ov-line' }), guide, dot, hits);
    chart.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') hide(); }); // a finger lifting is not a mouse leaving
    const again = rows.findIndex((r) => r.day === shownDay); if (again >= 0) show(again);
    return el('div', { class: 'ov-wrap' }, chart, tip);
  }
  const metricLabel = () => ({ visitors: 'Visitors', visits: 'Visits', finished: 'Tool results', secs: 'Average time' })[metric];

  // Busiest hours: the peak hour stands out in brand red, the rest stay quiet.
  function hoursChart(h) {
    const max = Math.max(1, ...h), peak = h.indexOf(Math.max(...h)), when = (i) => new Intl.DateTimeFormat(lang() === 'fr' ? 'fr-CA' : 'en-CA', { hour: 'numeric' }).format(new Date(2026, 0, 1, i));
    return [el('div', { class: 'hr-top' }, el('strong', {}, plain(h.some(Boolean) ? when(peak) : '-')), el('span', { class: 'muted', text: 'busiest hour' })),
      el('div', { class: 'hr-chart', role: 'img', 'aria-label': t('Busiest hours') + ': ' + h.map((n, i) => `${when(i)} ${n}`).join(', ') }, h.map((n, i) => el('div', { class: 'hr-col' + (i === peak && n ? ' peak' : ''), title: `${when(i)}: ${n}` }, el('i', { style: { height: Math.max(6, (n / max) * 100) + '%' } })))),
      el('div', { class: 'vis-axis' }, [0, 6, 12, 18, 23].map((i) => el('span', {}, plain(when(i)))))];
  }
  // Devices as a ring with the total in the middle, and a bar for each kind.
  function devices(list, apps, total) {
    const colors = { desktop: '#102B60', phone: '#E52427', tablet: '#B96A32' }, R = 54, C = 2 * Math.PI * R; let off = 0;
    const rings = list.map((x) => { const len = total ? (+x.n / total) * C : 0, seg = svg('circle', { r: R, cx: 70, cy: 70, fill: 'none', stroke: colors[x.k] || '#8a93a8', 'stroke-width': 16, 'stroke-dasharray': `${Math.max(0, len - 3)} ${C}`, 'stroke-dashoffset': -off, transform: 'rotate(-90 70 70)', 'stroke-linecap': 'round' }); off += len; return seg; });
    const inst = (apps.find((x) => +x.k === 1) || {}).n || 0, lead = list[0];
    return el('div', { class: 'dev-wrap' }, el('div', { class: 'dev-ring' }, svg('svg', { viewBox: '0 0 140 140', 'aria-hidden': 'true' }, svg('circle', { r: R, cx: 70, cy: 70, fill: 'none', class: 'dev-bg', 'stroke-width': 16 }), rings), el('div', { class: 'dev-mid' }, el('span', { text: 'Total' }), el('strong', {}, plain(num(total))))),
      el('div', { class: 'dev-list' }, bars(list, (x) => t(x.k), total, null).map((b, i) => { b.querySelector('i').style.background = colors[list[i].k] || '#8a93a8'; return b; }),
        el('p', { class: 'muted vis-note' }, plain(lead ? `${t('Most visits come from')} ${t(lead.k === 'phone' ? 'phones' : lead.k === 'tablet' ? 'tablets' : 'computers')}${inst ? `, ${num(inst)} ${t('from the installed app')}` : ''}.` : ''))));
  }
  function locations(d, total) {
    const list = d[place], label = place === 'countries' ? (x) => country(x.k) : place === 'regions' ? (x) => `${x.k}, ${country(x.c)}` : (x) => [x.k, x.r].filter(Boolean).join(', ');
    if (!list.length) return [el('p', { class: 'muted vis-empty', text: place !== 'countries' && d.sessions ? (mine ? '' : 'Your own visits are left out. ') + 'Provinces and cities appear for visits made after Cloudflare visitor location headers were turned on.' : 'Nothing yet.' }), place !== 'countries' ? geoCheck() : null];
    return list.map((x) => { const code = place === 'countries' ? x.k : x.c, b = bars([x], label, total)[0]; return el('div', { class: 'loc' }, el('span', { class: 'loc-flag', 'aria-hidden': 'true' }, plain(flag(code))), b); });
  }

  // Asks the server what Cloudflare sent with this request, and says in plain words what is missing.
  function geoCheck() {
    const out = el('div', { class: 'geo-check' });
    const run = async () => { out.replaceChildren(el('p', { class: 'muted', text: 'Checking…' })); let g; try { g = await api('admin_geo'); } catch (e) { out.replaceChildren(el('p', { class: 'notice', text: e.message })); return; }
      const row = (yes, label) => el('li', { class: yes ? 'yes' : 'no' }, icon(yes ? 'check' : 'x', 16), el('span', { text: label }));
      const verdict = !g.cloudflare ? 'This request did not come through Cloudflare. Check that the orange cloud (Proxied) is on for pdfmoosie.com in Cloudflare DNS.'
        : !g.trusted ? 'Cloudflare is sending the location, but the server cannot confirm the request came from Cloudflare, so it is ignored. Send this screenshot to your developer.'
        : !g.region && !g.city ? 'Cloudflare is not sending the province or city yet. In Cloudflare, open Rules, then Settings, then Managed Transforms, and make sure "Add visitor location headers" is on. It can take a few minutes, then make a new visit.'
        : 'Everything is in place. New visits will show their province and city.';
      out.replaceChildren(el('ul', { class: 'geo-list' }, row(g.cloudflare, 'Request came through Cloudflare'), row(g.trusted, 'Server trusts the location it was sent'), row(g.country, 'Country received'), row(g.region, 'Province or state received'), row(g.city, 'City received')), el('p', { class: 'muted', text: verdict })); };
    out.append(btn('Check what Cloudflare sends', { class: 'ghost', icon: 'shield-check', onclick: run })); return out;
  }

  const draw = () => {
    const d = data, live = d.live.length, bots = (() => { const c = d.counters, named = Object.entries(c).filter(([k]) => k.startsWith('botn_')), namedSum = named.reduce((a, [, n]) => a + n, 0);
      const rest = Math.max(0, (c.bot_ua || 0) - namedSum); return [...named, ...(rest ? [['bot_ua', rest]] : []), ...Object.entries(c).filter(([k]) => k === 'bot_driver' || k.startsWith('blk_')), ...(d.nohuman ? [['nohuman', d.nohuman]] : [])]; })(), botTotal = bots.reduce((a, [, n]) => a + n, 0), total = d.sessions;
    livePill.replaceChildren(el('i'), plain(live === 1 ? t('1 live now') : `${live} ${t('live now')}`)); livePill.classList.toggle('none', !live);
    const cur = d.series.slice(-days), prev = d.series.slice(-2 * days, -days), sum = (rows, k) => rows.reduce((a, r) => a + r[k], 0);
    const avg = (rows) => { const v = sum(rows, 'visits'); return v ? sum(rows, 'secs') / v : 0; };
    const spanLabel = days === 1 ? t('vs yesterday') : `${t('vs previous')} ${days} ${t('days')}`;
    const kpi = (cls, label, value, curV, prevV, sub, key, color) => el('div', { class: 'kpi ' + cls }, el('div', { class: 'kpi-top' }, el('span', { class: 'kpi-label', text: label }), trend(curV, prevV)),
      el('div', { class: 'kpi-row' }, el('div', { class: 'kpi-big' }, plain(value)), spark(d.series.slice(-Math.max(days, 7)).map((r) => key === 'secs' ? (r.visits ? r.secs / r.visits : 0) : r[key]), color)), el('div', { class: 'muted kpi-sub' }, plain(sub)));
    const kpis = el('div', { class: 'kpis adm-tiles' },
      kpi('t-visitors', days === 1 ? t('Visitors today') : t('Visitors'), num(days === 1 ? d.today : sum(cur, 'visitors')), sum(cur, 'visitors'), sum(prev, 'visitors'), days === 1 ? spanLabel : `${t(`About ${(() => { const a = sum(cur, 'visitors') / days; return a >= 1 || !a ? num(Math.round(a)) : a.toLocaleString(lang() === 'fr' ? 'fr-CA' : 'en-CA', { maximumFractionDigits: 1 }); })()} a day`)} · ${spanLabel}`, 'visitors', '#E52427'),
      kpi('t-visits', t('Visits'), num(d.sessions), sum(cur, 'visits'), sum(prev, 'visits'), `${num(d.hits)} ${t('actions')} · ${spanLabel}`, 'visits', '#102B60'),
      kpi('t-time', t('Average visit'), dur(total ? d.secs / total : 0), avg(cur), avg(prev), spanLabel, 'secs', '#B96A32'),
      kpi('t-results', t('Tool results'), num(sum(cur, 'finished')), sum(cur, 'finished'), sum(prev, 'finished'), `${num(botTotal)} ${t('bots stopped')}`, 'finished', '#12824a'));
    const toolRows = d.tools.length ? [el('div', { class: 'table-wrap' }, el('table', { class: 'acct-table vis-tools' }, el('thead', {}, el('tr', {}, ['Tool', 'Opened', 'Finished', 'Finished %', 'Average time'].map((h) => el('th', { text: h })))),
      el('tbody', {}, d.tools.map((x) => { const pc = x.opens ? Math.min(100, Math.round((x.done / x.opens) * 100)) : 0; return el('tr', {}, el('td', {}, el('strong', {}, plain(page(x.tool)))), el('td', { 'data-label': t('Opened') }, plain(num(x.opens))), el('td', { 'data-label': t('Finished') }, plain(num(x.done))),
        el('td', { 'data-label': t('Finished %') }, el('span', { class: 'rate' }, el('span', { class: 'rate-track' }, el('i', { style: { width: pc + '%' } })), plain(x.opens ? pc + '%' : ''))), el('td', { 'data-label': t('Average time') }, plain(x.opens ? dur(x.secs / x.opens) : ''))); }))))] : null;
    const liveRows = live ? [el('div', { class: 'table-wrap' }, el('table', { class: 'acct-table vis-live' }, el('thead', {}, el('tr', {}, ['Where', 'Device', 'Now on', 'Time here', ''].map((h) => el('th', { text: h })))),
      el('tbody', {}, d.live.map((x) => el('tr', {}, el('td', {}, plain(`${flag(x.country)} ` + [x.city, x.region, country(x.country)].filter(Boolean).join(', '))), el('td', { 'data-label': t('Device') }, plain(t(x.device) + (+x.app ? ' · ' + t('installed app') : ''))), el('td', { 'data-label': t('Now on') }, plain(page(x.page))), el('td', { 'data-label': t('Time here') }, plain(dur(x.last - x.started))), el('td', {}, +x.signed ? el('span', { class: 'pill-s acct', text: 'Signed in' }) : null))))))] : null;
    const req = d.counters.req || 0;
    const ovSel = pick([['visitors', t('Visitors')], ['visits', t('Visits')], ['finished', t('Tool results')], ['secs', t('Average time')]], metric, (v) => { metric = v; draw(); }, 'Show');
    const locSel = pick([['countries', t('Countries')], ['regions', t('Provinces and states')], ['cities', t('Cities')]], place, (v) => { place = v; draw(); }, 'Show');
    const h = d.health, used = h.quota ? Math.min(100, (h.bytes / h.quota) * 100) : 0;
    const hcard = (cls, ic, label, big, sub, target, extra) => el('button', { type: 'button', class: 'hcard ' + cls, onclick: () => target && go(target), disabled: !target }, el('span', { class: 'hc-ic' }, icon(ic, 20)), el('span', { class: 'hc-body' }, el('span', { class: 'hc-label', text: label }), el('strong', {}, plain(big)), el('span', { class: 'muted hc-sub' }, plain(sub)), extra || null), target ? icon('chevron-right', 18) : null);
    const health = el('div', { class: 'health' },
      hcard('h-acc', 'users', t('Accounts'), num(d.accounts.total), `+${num(h.new7)} ${t('in the last 7 days')}`, 'accounts'),
      hcard('h-store', 'cloud-upload', t('Storage used'), `${Math.round(used)}%`, `${num(h.docs)} ${t('files')} · ${fmtSize(h.bytes)} / ${fmtSize(h.quota)}`, null, el('span', { class: 'pbar-track' }, el('i', { style: { width: Math.max(used ? 2 : 0, used) + '%' } }))),
      hcard('h-req', 'mail', t('Open requests'), num(h.open), `${num(h.errors7)} ${t(h.errors7 === 1 ? 'error in 7 days' : 'errors in 7 days')}`, h.open ? 'requests' : 'errors'),
      hcard('h-sec' + (h.alerts7 ? ' alert' : h.warn7 ? ' warn' : ''), 'shield-check', t('Security'), h.alerts7 ? `${num(h.alerts7)} ${t(h.alerts7 === 1 ? 'alert' : 'alerts')}` : t('All clear'), `${num(h.warn7)} ${t(h.warn7 === 1 ? 'warning in 7 days' : 'warnings in 7 days')}`, 'security'));
    out.replaceChildren(kpis, health, el('div', { class: 'vis-grid' },
      card('Overview, last 30 days', [overview(d.series)], { cls: 'span2 ov-card', tool: ovSel }),
      card('Busiest hours', hoursChart(d.hours), { cls: 'hr-card' }),
      card('Top locations', locations(d, total), { cls: 'span-half', tool: locSel }),
      card('Visits by device', total ? [devices(d.devices, d.apps, total)] : null, { cls: 'span-half', empty: 'No visits yet.' }),
      card('How the tools are used', toolRows, { cls: 'span3', empty: 'No tool has been opened yet in this period.' }),
      card('Live now', liveRows, { cls: 'span3', empty: 'Nobody is using the site right now.' }),
      card('Where they came from', bars(d.refs, (x) => source(x.k), total)),
      card('First page', bars(d.entries, (x) => page(x.k), total)),
      card('Visit length', bars([['Under 10 seconds', d.lengths.a], ['10 to 60 seconds', d.lengths.b], ['1 to 5 minutes', d.lengths.c], ['5 to 15 minutes', d.lengths.d], ['Over 15 minutes', d.lengths.e]].map(([k, n]) => ({ k, n: +n || 0 })), (x) => t(x.k), total, '#B96A32')),
      card('Browsers', bars(d.browsers, (x) => x.k || t('Other'), total, '#102B60')),
      card('Operating systems', bars(d.oses, (x) => x.k || t('Other'), total, '#102B60')),
      card('Languages', bars(d.langs, (x) => (x.k === 'fr' ? 'Français' : 'English'), total)),
      card('Bots and abuse stopped', bots.length ? bars(bots.sort((a, b) => b[1] - a[1]).map(([k, n]) => ({ k, n })), (x) => t(LABELS[x.k] || BOTS[x.k.slice(5)] || x.k.replace(/^botn_/, '')), 0, '#8a93a8') : null, { empty: 'Nothing stopped in this period.' }),
      card('Requests to the server', [el('div', { class: 'vis-req' }, ...[[req, 'requests'], [d.counters.req_fail || 0, 'refused or invalid'], [d.counters.req_500 || 0, 'server errors']].map(([n, l]) => el('div', {}, el('strong', {}, plain(num(n))), el('span', { text: l }))))]),
      card('Accounts', [el('div', { class: 'vis-req' }, ...[[d.accounts.total, 'accounts'], [d.accounts.verified, 'confirmed'], [d.accounts.google, 'Google sign-in only'], [d.accounts.keep, 'keep files']].map(([n, l]) => el('div', {}, el('strong', {}, plain(num(n))), el('span', { text: l }))))]),
      daily(d.daily)),
      el('p', { class: 'muted vis-foot', text: `Counted without cookies. A visitor is one person on one device on one day, so the same person on a phone and a laptop counts twice. Detailed visits are kept for 30 days. Days end at midnight, ${d.tz} time.` }));
  };
  const daily = (rows) => { const cols = [['day', 'Day'], ['visitors', 'Visitors'], ['visits', 'Visits'], ['finished', 'Tool results'], ['signups', 'Sign-ups'], ['saved', 'Files saved'], ['feedback', 'Feedback'], ['errors', 'Errors'], ['requests', 'Requests']];
    const csv = () => { const lines = [cols.map((c) => c[1]).join(','), ...rows.map((r) => cols.map((c) => r[c[0]]).join(','))]; const a = el('a', { href: URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' })), download: `pdfmoosie-daily-${rows[rows.length - 1].day}.csv` }); document.body.append(a); a.click(); a.remove(); };
    const busy = (r) => cols.slice(1).some(([k]) => r[k]), shown = rows.slice().reverse().filter((r, i) => !i || busy(r));
    return card('Daily summary', [el('p', { class: 'muted vis-note', text: 'Days with no activity are left out here. The download has all 30 days.' }), el('div', { class: 'table-wrap' }, el('table', { class: 'acct-table vis-daily' }, el('thead', {}, el('tr', {}, cols.map((c) => el('th', { text: c[1] })))),
      el('tbody', {}, shown.map((r) => el('tr', {}, cols.map(([k, label], i) => el('td', i ? { 'data-label': t(label) } : {}, plain(i ? num(r[k]) : r[k]))))))))], { cls: 'span3', tool: el('button', { type: 'button', class: 'btn ghost csv-btn', onclick: csv }, icon('download', 16), el('span', { text: 'Download 30 days (CSV)' })) });
  };
  async function load(force) {
    try { const j = await api('admin_stats', { query: `&days=${days}${mine ? '&mine=1' : ''}` }); const same = data && JSON.stringify(j) === JSON.stringify(data); data = j; if (same && !force) return;
      const y = window.scrollY; draw(); window.scrollTo(0, y); } catch (e) { out.replaceChildren(el('p', { class: 'notice', text: e.message })); } // a refresh with nothing new changes nothing, and never moves the page
  }
  load(true);
  // Live numbers refresh on their own while this view is open.
  timer = setInterval(() => { if (!box.isConnected) { clearInterval(timer); return; } if (document.visibilityState === 'visible') load(); }, window.__pdfmoosieRefreshMs || 30000);
}

// The security log: who tried to get in, what was blocked, and which account changes happened.
export function securityView(box, api) {
  let days = 7, level = '', timer = null;
  const LEVELS = { info: ['Routine', 'good'], warn: ['Worth a look', 'warnp'], alert: ['Alert', 'bad'] };
  const head = el('div', { class: 'vis-head' },
    el('div', { class: 'f-tabs', role: 'group', 'aria-label': 'Period' }, [[1, 'Today'], [7, '7 days'], [30, '30 days'], [90, '90 days']].map(([d, label]) => el('button', { type: 'button', class: 'f-tab' + (d === days ? ' on' : ''), 'data-days': d, 'aria-pressed': String(d === days), text: label, onclick: (e) => { days = d; e.currentTarget.parentNode.querySelectorAll('.f-tab').forEach((b) => { b.classList.toggle('on', b === e.currentTarget); b.setAttribute('aria-pressed', String(b === e.currentTarget)); }); load(); } }))),
    el('div', { class: 'f-tabs', role: 'group', 'aria-label': 'Show' }, [['', 'Everything'], ['warn', 'Warnings and alerts'], ['alert', 'Alerts only']].map(([v, label]) => el('button', { type: 'button', class: 'f-tab' + (v === level ? ' on' : ''), 'data-level': v, 'aria-pressed': String(v === level), text: label, onclick: (e) => { level = v; e.currentTarget.parentNode.querySelectorAll('.f-tab').forEach((b) => { b.classList.toggle('on', b === e.currentTarget); b.setAttribute('aria-pressed', String(b === e.currentTarget)); }); load(true); } }))));
  const out = el('div', { class: 'vis-body' }); box.replaceChildren(head, out);
  const when = (s) => new Date(s * 1000).toLocaleString(lang() === 'fr' ? 'fr-CA' : 'en-CA', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  async function load(jump = false) {
    let d; try { d = await api('admin_security', { query: `&days=${days}&level=${level}` }); } catch (e) { out.replaceChildren(el('p', { class: 'notice', text: e.message })); return; }
    const span = days === 1 ? t('last 24 hours') : `${t('last')} ${days} ${t('days')}`;
    const shown = level === 'alert' ? t('Showing alerts only') : level === 'warn' ? t('Showing warnings and alerts') : t('Showing everything');
    const s = d.summary, tile = (cls, label, n, sub) => el('div', { class: 'kpi sec-kpi ' + cls }, el('span', { class: 'kpi-label', text: label }), el('div', { class: 'kpi-big' }, plain(num(n))), el('div', { class: 'muted kpi-sub', text: sub }));
    const y = window.scrollY;
    out.replaceChildren(el('div', { class: 'kpis' },
        tile(s.failed24 ? 'warnp' : '', t('Failed sign-ins'), s.failed24, span), tile(s.blocked24 ? 'bad' : '', t('Blocked after too many tries'), s.blocked24, span),
        tile(s.newdev7 ? 'warnp' : '', t('Sign-ins from a new device'), s.newdev7, span), tile(s.alerts7 ? 'bad' : '', t('Alerts'), s.alerts7, `${span} · ${num(s.warns)} ${t('warnings')} · ${num(s.pw7)} ${t('password changes or resets')}`)),
      d.top.length ? el('section', { class: 'vis-card sec-top' }, el('div', { class: 'vis-cardhead' }, el('h3', { text: 'Network addresses with the most warnings' }), el('span', { class: 'muted', text: span })),
        d.top.map((x) => el('div', { class: 'sec-ip' }, el('code', {}, plain(x.ip || t('Unknown'))), el('span', { class: 'muted' }, plain(`${num(x.n)} ${t(x.n === 1 ? 'event' : 'events')} · ${t('last')} ${when(x.last)}`))))) : null,
      el('section', { class: 'vis-card sec-logcard' }, el('div', { class: 'vis-cardhead' }, el('h3', { text: 'Security log' }), el('span', { class: 'muted sec-shown', text: `${shown} · ${num(d.events.length)} ${t(d.events.length === 1 ? 'event' : 'events')} · ${span}` })),
        d.events.length ? el('div', { class: 'table-wrap' }, el('table', { class: 'acct-table sec-log' }, el('thead', {}, el('tr', {}, ['When', 'Level', 'What happened', 'Account', 'Device', 'Place', 'Network address'].map((x) => el('th', { text: x })))),
          el('tbody', {}, d.events.map((e) => el('tr', { class: 'lv-' + e.level }, el('td', {}, plain(when(e.at))), el('td', { class: 'sec-lv' }, el('span', { class: 'pill-s ' + LEVELS[e.level][1], text: LEVELS[e.level][0] })),
            el('td', {}, el('strong', {}, plain(t(e.kind))), e.detail ? el('span', { class: 'muted sec-detail' }, plain(' ' + e.detail)) : null), el('td', { class: 'sec-who', 'data-label': t('Account') }, plain(e.email || e.who || '-')),
            el('td', { 'data-label': t('Device') }, plain(e.device || '')), el('td', { 'data-label': t('Place') }, plain(e.country ? `${flag(e.country)} ${country(e.country)}` : '')), el('td', { 'data-label': t('Network address') }, el('code', {}, plain(e.ip || ''))))))))
          : el('p', { class: 'muted vis-empty', text: 'Nothing recorded in this period.' })),
      el('p', { class: 'muted vis-foot', text: 'Failed and blocked sign-ins, sign-ins from a device or country an account has not used before, password and account changes, administrator actions, and requests that did not come from the app. Addresses typed by people without an account are partly hidden.' }));
    // A filter changes the log, which is far down on a phone: bring it into view so the change can be seen.
    if (jump) out.querySelector('.sec-logcard')?.scrollIntoView({ block: 'start', behavior: 'smooth' }); else window.scrollTo(0, y);
  }
  load();
  timer = setInterval(() => { if (!box.isConnected) { clearInterval(timer); return; } if (document.visibilityState === 'visible') load(); }, 60000);
}
