// The Visitors view in the administrator page: who is here now, how many came, from where, and how they use the tools.
import { NAMES, el, icon, lang, t } from './core.js';

const LABELS = {
  bot_ua: 'Known bots and crawlers', bot_driver: 'Automated browsers', blk_contact_trap: 'Contact form: hidden field filled in', blk_contact_nopass: 'Contact form: sent without opening the form',
  blk_contact_fast: 'Contact form: sent too fast', blk_contact_stale: 'Contact form: form left open too long', blk_contact_links: 'Contact form: too many links',
  blk_limit_login: 'Sign-in: too many tries for one account', blk_limit_login_ip: 'Sign-in: too many tries from one network', blk_limit_signup: 'Sign-up: too many tries', blk_limit_forgot: 'Password reset: too many tries',
  blk_limit_forgot_ip: 'Password reset: too many tries from one network', blk_limit_resend: 'Confirmation email: too many resends', blk_limit_google: 'Google sign-in: too many tries', blk_limit_feedback: 'Feedback: too many messages',
  blk_limit_report: 'Error reports: too many', blk_limit_hit: 'Visitor counter: too many requests', blk_limit_use: 'Tool counter: too many requests', blk_limit_pwchange: 'Password change: too many tries',
};
const dur = (s) => { s = Math.round(s || 0); if (s < 60) return `${s}s`; const m = Math.floor(s / 60); return m < 60 ? `${m}m ${s % 60}s` : `${Math.floor(m / 60)}h ${m % 60}m`; };
const num = (n) => Number(n || 0).toLocaleString(lang() === 'fr' ? 'fr-CA' : 'en-CA');
let regionNames; const country = (c) => { if (!c) return t('Unknown'); try { regionNames = regionNames || new Intl.DisplayNames([lang() === 'fr' ? 'fr-CA' : 'en-CA'], { type: 'region' }); return regionNames.of(c) || c; } catch { return c; } };
const page = (p) => t(NAMES[p] || p || 'Home');
const plain = (v) => document.createTextNode(v == null ? '' : String(v));

export function visitorsView(box, api) {
  let days = 7, mine = false, data = null, timer = null;
  const range = el('div', { class: 'f-tabs', role: 'group', 'aria-label': 'Period' }, [[1, 'Today'], [7, '7 days'], [30, '30 days']].map(([d, label]) => el('button', { type: 'button', class: 'f-tab' + (d === days ? ' on' : ''), 'aria-pressed': String(d === days), 'data-days': d, text: label, onclick: (e) => { days = d; range.querySelectorAll('.f-tab').forEach((b) => { b.classList.toggle('on', b === e.currentTarget); b.setAttribute('aria-pressed', String(b === e.currentTarget)); }); load(); } })));
  const me = el('input', { type: 'checkbox', onchange: () => { mine = me.checked; load(); } });
  const head = el('div', { class: 'vis-head' }, range, el('label', { class: 'vis-mine' }, me, el('span', { text: 'Include my own visits' })));
  const out = el('div', { class: 'vis-body' });
  box.replaceChildren(head, out);
  const tile = (cls, ic, label, big, sub) => el('div', { class: 'dash-tile ' + cls }, el('div', { class: 'dt-top' }, el('span', { class: 'dt-ic' }, icon(ic, 20)), el('span', { class: 'dt-label', text: label })), el('div', { class: 'dt-big' }, plain(big)), sub ? el('p', { class: 'muted' }, plain(sub)) : null);
  const card = (title, rows, empty, wide) => el('section', { class: 'vis-card' + (wide ? ' wide' : '') }, el('h3', { text: title }), rows && rows.length ? rows : el('p', { class: 'muted', text: empty || 'Nothing yet.' }));
  const bars = (list, label, total) => { const max = Math.max(1, ...list.map((x) => +x.n)); return list.map((x) => el('div', { class: 'adm-bar' }, el('span', { class: 'adm-bar-name' }, plain(label(x))), el('span', { class: 'adm-bar-track' }, el('i', { style: { width: Math.max(2, (+x.n / max) * 100) + '%' } })), el('span', { class: 'adm-bar-n' }, plain(total ? `${num(x.n)} · ${Math.round((+x.n / total) * 100)}%` : num(x.n))))); };
  const hours = (h) => { const max = Math.max(1, ...h); const when = (i) => new Intl.DateTimeFormat(lang() === 'fr' ? 'fr-CA' : 'en-CA', { hour: 'numeric' }).format(new Date(2026, 0, 1, i));
    return el('section', { class: 'vis-card' }, el('h3', { text: 'Busiest hours' }), el('div', { class: 'vis-chart small', role: 'img', 'aria-label': t('Busiest hours') + ': ' + h.map((n, i) => `${when(i)} ${n}`).join(', ') }, h.map((n, i) => el('div', { class: 'vis-col', title: `${when(i)}: ${n}` }, el('i', { style: { height: Math.max(n ? 3 : 0, (n / max) * 100) + '%' } })))),
      el('div', { class: 'vis-axis' }, [0, 6, 12, 18, 23].map((i) => el('span', {}, plain(when(i))))), el('p', { class: 'muted vis-note', text: 'Visits started in each hour of the day.' })); };
  const lengths = (l, total) => card('Visit length', bars([['Under 10 seconds', l.a], ['10 to 60 seconds', l.b], ['1 to 5 minutes', l.c], ['5 to 15 minutes', l.d], ['Over 15 minutes', l.e]].map(([k, n]) => ({ k, n: +n || 0 })), (x) => t(x.k), total));
  const daily = (rows) => { const cols = [['day', 'Day'], ['visitors', 'Visitors'], ['visits', 'Visits'], ['finished', 'Tool results'], ['signups', 'Sign-ups'], ['saved', 'Files saved'], ['feedback', 'Feedback'], ['errors', 'Errors'], ['requests', 'Requests']];
    const csv = () => { const lines = [cols.map((c) => c[1]).join(','), ...rows.map((r) => cols.map((c) => r[c[0]]).join(','))]; const a = el('a', { href: URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' })), download: `pdfmoosie-daily-${rows[rows.length - 1].day}.csv` }); document.body.append(a); a.click(); a.remove(); };
    const shown = rows.slice().reverse().filter((r, i) => i < 14 || r.visitors || r.signups);
    return el('section', { class: 'vis-card wide' }, el('div', { class: 'vis-cardhead' }, el('h3', { text: 'Daily summary' }), el('button', { type: 'button', class: 'btn ghost', onclick: csv }, icon('download', 16), el('span', { text: 'Download 30 days (CSV)' }))),
      el('div', { class: 'table-wrap' }, el('table', { class: 'acct-table vis-daily' }, el('thead', {}, el('tr', {}, cols.map((c) => el('th', { text: c[1] })))),
        el('tbody', {}, shown.map((r) => el('tr', {}, cols.map(([k, label], i) => el('td', i ? { 'data-label': t(label) } : {}, plain(i ? num(r[k]) : r[k])))))))));
  };
  const draw = () => {
    const d = data, live = d.live.length, bots = Object.entries(d.counters).filter(([k]) => /^(bot|blk)_/.test(k)), botTotal = bots.reduce((a, [, n]) => a + n, 0);
    const avgDay = Math.round(d.visitor_days / Math.max(1, Math.min(days, d.chart.filter((x) => x.visitors).length || 1)));
    const tiles = el('div', { class: 'dash-tiles adm-tiles' },
      tile('t-live', 'users', 'Live now', live, live === 1 ? '1 person active in the last 5 minutes' : `${live} people active in the last 5 minutes`),
      tile('t-cloud', 'calendar', 'Visitors today', num(d.today), days > 1 ? `About ${num(avgDay)} a day over ${days} days` : 'Each person counted once a day'),
      tile('t-local', 'clock', days === 1 ? 'Visits today' : `Visits, ${days} days`, num(d.sessions), d.sessions ? `${dur(d.secs / d.sessions)} on average per visit` : 'No visits yet'),
      tile('t-trail', 'shield-check', days === 1 ? 'Bots stopped today' : `Bots stopped, ${days} days`, num(botTotal), 'Not counted as visitors'));
    const max = Math.max(1, ...d.chart.map((x) => x.visitors));
    const chart = el('section', { class: 'vis-card wide' }, el('h3', { text: 'Visitors per day, last 30 days' }),
      el('div', { class: 'vis-chart', role: 'img', 'aria-label': t('Visitors per day, last 30 days') + ': ' + d.chart.map((x) => `${x.day} ${x.visitors}`).join(', ') },
        d.chart.map((x) => el('div', { class: 'vis-col', title: `${x.day}: ${x.visitors} visitors, ${x.sessions} visits, ${x.requests} requests` }, el('i', { style: { height: Math.max(x.visitors ? 3 : 0, (x.visitors / max) * 100) + '%' } }))),
      ), el('div', { class: 'vis-axis' }, el('span', {}, plain(d.chart[0].day)), el('span', {}, plain(d.chart[d.chart.length - 1].day))));
    const total = d.sessions;
    const noPlace = d.sessions > 0 && !d.regions.length && !d.cities.length;
    const toolRows = d.tools.length ? [el('div', { class: 'table-wrap' }, el('table', { class: 'acct-table vis-tools' }, el('thead', {}, el('tr', {}, ['Tool', 'Opened', 'Finished', 'Finished %', 'Average time'].map((h) => el('th', { text: h })))),
      el('tbody', {}, d.tools.map((x) => el('tr', {}, el('td', {}, el('strong', {}, plain(page(x.tool)))), el('td', { 'data-label': t('Opened') }, plain(num(x.opens))), el('td', { 'data-label': t('Finished') }, plain(num(x.done))), el('td', { 'data-label': t('Finished %') }, plain(x.opens ? Math.min(100, Math.round((x.done / x.opens) * 100)) + '%' : '')), el('td', { 'data-label': t('Average time') }, plain(x.opens ? dur(x.secs / x.opens) : '')))))))] : null;
    const liveRows = live ? [el('div', { class: 'table-wrap' }, el('table', { class: 'acct-table vis-live' }, el('thead', {}, el('tr', {}, ['Where', 'Device', 'Now on', 'Time here', ''].map((h) => el('th', { text: h })))),
      el('tbody', {}, d.live.map((x) => el('tr', {}, el('td', {}, plain([x.city, x.region, country(x.country)].filter(Boolean).join(', '))), el('td', { 'data-label': t('Device') }, plain(t(x.device) + (+x.app ? ' · ' + t('installed app') : ''))), el('td', { 'data-label': t('Now on') }, plain(page(x.page))), el('td', { 'data-label': t('Time here') }, plain(dur(x.last - x.started))), el('td', {}, +x.signed ? el('span', { class: 'pill-s acct', text: 'Signed in' }) : null))))))] : null;
    const req = d.counters.req || 0;
    out.replaceChildren(tiles, el('div', { class: 'vis-grid' }, chart,
      card('Live now', liveRows, 'Nobody is using the site right now.', true),
      card('How the tools are used', toolRows, 'No tool has been opened yet in this period.', true),
      card('Countries', bars(d.countries, (x) => country(x.k), total)),
      card('Provinces and states', bars(d.regions, (x) => `${x.k}, ${country(x.c)}`, total), noPlace ? 'Turn on Cloudflare visitor location to see provinces and cities.' : 'No provinces or states yet.'),
      card('Cities', bars(d.cities, (x) => [x.k, x.r].filter(Boolean).join(', '), total), noPlace ? 'Turn on Cloudflare visitor location to see provinces and cities.' : 'No cities yet.'),
      card('Where they came from', bars(d.refs, (x) => x.k || t('Direct, bookmark or app'), total)),
      card('First page', bars(d.entries, (x) => page(x.k), total)),
      card('Devices', [...bars(d.devices, (x) => t(x.k), total), ...bars(d.apps.filter((x) => +x.k === 1), () => t('Installed app'), total)]),
      card('Languages', bars(d.langs, (x) => (x.k === 'fr' ? 'Français' : 'English'), total)),
      card('Browsers', bars(d.browsers, (x) => x.k || t('Other'), total)),
      card('Operating systems', bars(d.oses, (x) => x.k || t('Other'), total)),
      hours(d.hours), lengths(d.lengths, total),
      card('Accounts', [el('div', { class: 'vis-req' }, ...[[d.accounts.total, 'accounts'], [d.accounts.verified, 'confirmed'], [d.accounts.google, 'Google sign-in only'], [d.accounts.keep, 'keep files']].map(([n, l]) => el('div', {}, el('strong', {}, plain(num(n))), el('span', { text: l }))))]),
      daily(d.daily),
      card('Bots and abuse stopped', bots.length ? bars(bots.sort((a, b) => b[1] - a[1]).map(([k, n]) => ({ k, n })), (x) => t(LABELS[x.k] || x.k)) : null, 'Nothing stopped in this period.'),
      card('Requests to the server', [el('div', { class: 'vis-req' }, el('div', {}, el('strong', {}, plain(num(req))), el('span', { text: 'requests' })), el('div', {}, el('strong', {}, plain(num(d.counters.req_fail || 0))), el('span', { text: 'refused or invalid' })), el('div', {}, el('strong', {}, plain(num(d.counters.req_500 || 0))), el('span', { text: 'server errors' })))], null)),
      el('p', { class: 'muted vis-foot', text: `Counted without cookies. A visitor is one person on one device on one day, so the same person on a phone and a laptop counts twice. Detailed visits are kept for 30 days. Days end at midnight, ${d.tz} time.` }));
  };
  async function load() {
    try { data = await api('admin_stats', { query: `&days=${days}${mine ? '&mine=1' : ''}` }); draw(); } catch (e) { out.replaceChildren(el('p', { class: 'notice', text: e.message })); }
  }
  load();
  // The live list refreshes on its own while this view is open.
  timer = setInterval(() => { if (!box.isConnected) { clearInterval(timer); return; } if (document.visibilityState === 'visible') load(); }, 30000);
}
