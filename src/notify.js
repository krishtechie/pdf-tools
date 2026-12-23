// The bell next to the profile picture: what is new in the app, saved files about to expire, replies to requests,
// and for the administrator, new messages and security alerts. Also the one-time message after an update.
import { el, icon, t, lang, modal, toast } from './core.js';
import { auth, api } from './account.js';
import { RELEASES, VERSION, RELEASED } from './version.js';

const SEEN = 'pdfmoosie.notes.seen', LAST = 'pdfmoosie.version', READ = 'pdfmoosie.notes.release';
const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } } };
const day = (iso) => new Date(iso + 'T12:00:00').getTime();
const when = (ms) => { const d = Math.floor((Date.now() - ms) / 86400000); return d <= 0 ? t('Today') : d === 1 ? t('Yesterday') : new Date(ms).toLocaleDateString(lang() === 'fr' ? 'fr-CA' : 'en-CA', { month: 'short', day: 'numeric' }); };
const announced = () => RELEASES.filter((r) => r.announce);

// Someone opening the app for the very first time has nothing to catch up on. Someone who used it before sees the newest notes.
(() => { if (store.get(SEEN) !== null) return; let used = false; try { used = Object.keys(localStorage).some((k) => k.startsWith('pdftools') || k.startsWith('pdfmoosie')); } catch { /* ignore */ } store.set(SEEN, String(used ? 0 : Math.max(Date.now(), ...RELEASES.map((r) => day(r.date))) + 1)); if (!used) store.set(READ, RELEASES[0].v); })();

let server = { items: [], seen: 0 }; const bells = new Set();
const releaseItems = () => announced().map((r) => ({ v: r.v, id: 'rel-' + r.v, kind: 'release', at: day(r.date), title: `${t('Updated to')} v${r.v}`, body: t(r.items[0]), local: true, open: () => whatsNew() }));
const all = () => [...releaseItems(), ...server.items.map((x) => ({ ...x, at: x.at * 1000 }))].sort((a, b) => b.at - a.at).slice(0, 12);
// Release notes are marked read on this device; account items (files, requests, alerts) are marked read on the account, so every device agrees.
// A release note is read once the bell has been opened on that release or a later one. This goes by release number, not by the clock:
// a note is stamped with the middle of its release day, so on the morning of a release "read at 9 am" used to count as older than the note, and the dot never cleared.
// Release numbers have two or three parts: 7.6 is a release worth talking about, 7.6.1 a small fix after it.
export const num = (v) => String(v).split('.').concat(0, 0).slice(0, 3).reduce((a, b) => a * 1000 + (Number(b) || 0), 0);
const later = (a, b) => num(a) > num(b);
const isNew = (x) => (x.local ? (store.get(READ) ? later(x.v, store.get(READ)) : x.at > (+store.get(SEEN) || 0)) : x.at > (server.seen || 0) * 1000);
const unread = () => all().filter(isNew).length;
async function fetchServer() { if (!auth.user || auth.offline) { server = { items: [], seen: 0 }; return; } try { server = await api('notifications'); } catch { /* keep what we had */ } }
function markRead() { store.set(SEEN, String(Date.now())); store.set(READ, RELEASES[0].v); if (auth.user && !auth.offline) api('notifications', { method: 'POST', body: {} }).catch(() => {}); server.seen = Math.floor(Date.now() / 1000); bells.forEach((b) => b.paint()); }

const ICONS = { release: 'sparkles', expiry: 'clock', request: 'message-circle', inbox: 'mail', security: 'shield-check' };
export function bell() {
  const wrap = el('div', { class: 'bell' }); let open = false, pop = null, scrim = null;
  const btnEl = el('button', { type: 'button', class: 'bell-btn', 'aria-haspopup': 'true', 'aria-expanded': 'false', onclick: (e) => { e.stopPropagation(); open ? shut() : show(); } }, icon('bell', 20), el('span', { class: 'bell-dot', hidden: true }));
  const shut = () => { if (!open) return; open = false; btnEl.setAttribute('aria-expanded', 'false'); pop?.remove(); scrim?.remove(); pop = scrim = null; document.body.classList.remove('bell-open'); };
  function show() {
    const list = all(), fresh = new Set(list.filter(isNew)); open = true; btnEl.setAttribute('aria-expanded', 'true'); document.body.classList.add('bell-open');
    pop = el('div', { class: 'bell-pop', role: 'dialog', 'aria-label': t('Notifications') },
      el('div', { class: 'bell-head' }, el('strong', { text: 'Notifications' }), fresh.size ? el('button', { type: 'button', class: 'linkbtn', text: 'Mark all as read', onclick: () => { markRead(); pop.querySelectorAll('.bell-item.new').forEach((n) => n.classList.remove('new')); } }) : null),
      list.length ? el('div', { class: 'bell-list' }, list.map((x) => el('button', { type: 'button', class: 'bell-item' + (fresh.has(x) ? ' new' : ''), onclick: () => { shut(); if (x.open) x.open(); else if (x.href) location.hash = x.href; } },
        el('span', { class: 'bi-ic bi-' + x.kind }, icon(ICONS[x.kind] || 'info', 17)), el('span', { class: 'bi-text' }, el('span', { class: 'bi-title' }, document.createTextNode(x.title)), x.body ? el('span', { class: 'bi-body' }, document.createTextNode(x.body)) : null, el('span', { class: 'bi-when' }, document.createTextNode(when(x.at)))))))
        : el('p', { class: 'muted bell-empty', text: 'You are all caught up.' }),
      el('button', { type: 'button', class: 'linkbtn bell-foot', text: "See what's new in PDFMoosie", onclick: () => { shut(); whatsNew(); } }));
    scrim = el('div', { class: 'bell-scrim', onclick: (e) => { e.stopPropagation(); shut(); } }); wrap.append(scrim, pop); markRead();
  }
  // Only signed-in people get a bell: notifications are about their account, files and requests.
  wrap.paint = () => { wrap.hidden = !auth.user; if (wrap.hidden) shut(); const n = unread(), dot = btnEl.querySelector('.bell-dot'); dot.hidden = !n; dot.textContent = n > 9 ? '9+' : String(n); btnEl.setAttribute('aria-label', n ? `${t('Notifications')}, ${n} ${t(n === 1 ? 'new' : 'new ones')}` : t('Notifications')); };
  wrap.append(btnEl); bells.add(wrap); wrap.paint();
  document.addEventListener('click', (e) => { if (open && !wrap.contains(e.target)) shut(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') shut(); });
  window.addEventListener('hashchange', shut);
  return wrap;
}
async function refresh() { bells.forEach((b) => b.isConnected && b.paint()); await fetchServer(); bells.forEach((b) => { if (b.isConnected) b.paint(); else bells.delete(b); }); }

// Every announced release with its notes, newest first.
export function whatsNew() {
  const fmt = (iso) => new Date(iso + 'T12:00:00').toLocaleDateString(lang() === 'fr' ? 'fr-CA' : 'en-CA', { year: 'numeric', month: 'long', day: 'numeric' });
  modal(t("What's new in PDFMoosie"), el('div', { class: 'whatsnew' }, announced().map((r) => el('section', {}, el('h4', {}, document.createTextNode(`v${r.v}`), el('span', { class: 'muted' }, document.createTextNode(' · ' + fmt(r.date)))), el('ul', {}, r.items.map((i) => el('li', { text: i })))))), [{ label: 'Close', primary: true }]);
}

// Checks for a newer release now. If there is one, it is fetched and the app restarts on it.
// The button spins and a line under it says what is happening at each step, so there is never a silent wait.
export async function checkForUpdate(e) {
  const b = e?.currentTarget, label = b?.querySelector('span:last-child'), was = label?.textContent;
  const line = b?.closest('.about-app')?.querySelector('.upd-status'); const say = (text, kind = '') => { if (line) { line.hidden = false; line.className = 'upd-status ' + kind; line.textContent = t(text); } else toast(text, kind === 'bad' ? 'error' : kind === 'ok' ? 'ok' : 'info'); };
  if (b) { b.disabled = true; b.classList.add('busy'); if (label) label.textContent = t('Checking…'); }
  window.pdfmoosieChecking = true; let restarting = false;
  try {
    if (!window.pdfmoosieUpdate || !navigator.serviceWorker) { say(`${t('You have the newest version.')} (v${VERSION})`, 'ok'); return; }
    say('Checking for updates…');
    // Never left spinning: if no answer comes in two minutes, say so and say what helps.
    const res = await Promise.race([window.pdfmoosieUpdate(() => say('A new version was found. Downloading it…')), new Promise((d) => setTimeout(() => d('slow'), 120000))]);
    if (res === 'slow') { say('This is taking too long. Check your connection, then close the app completely and open it again.', 'bad'); return; }
    if (!res.newer) { try { sessionStorage.removeItem('pm.upd'); } catch { /* private mode */ } say(`${t('You have the newest version.')} (v${VERSION})`, 'ok'); return; }
    // If a restart onto this same release was just tried and the app is still on the older one, restarting again would only repeat it. Say what helps instead.
    let tried = ''; try { tried = sessionStorage.getItem('pm.upd') || ''; } catch { /* private mode */ }
    if (tried === res.version) { say('The update is downloaded, but this device is still holding the older files. Close the app completely and open it again.', 'bad'); return; }
    try { sessionStorage.setItem('pm.upd', res.version); } catch { /* private mode */ }
    restarting = true; say(`${t('Updating to')} ${res.version}. ${t('Restarting…')}`, 'ok'); setTimeout(() => (window.pdfmoosieRestart || (() => location.reload()))(), 1200);
  } catch { say('Could not check for updates. Check your connection and try again.', 'bad'); }
  finally { if (!restarting) { window.pdfmoosieChecking = false; if (b) { b.disabled = false; b.classList.remove('busy'); if (label) label.textContent = was; } } }
}
export const versionInfo = () => ({ version: VERSION, released: RELEASED });

// After an update: one short message, only when a release in between was announced, and only for signed-in people.
// Only for signed-in people: a visitor who just uses a tool does not need update news.
async function afterUpdate() {
  const last = store.get(LAST); store.set(LAST, VERSION); if (!last || last === VERSION) return;
  for (let i = 0; !auth.ready && i < 50; i++) await new Promise((r) => setTimeout(r, 100)); // the account check starts a moment after the page
  try { await auth.ready; } catch { /* not signed in */ } if (!auth.user) return;
  if (!RELEASES.some((r) => r.announce && num(r.v) > num(last) && num(r.v) <= num(VERSION))) return;
  let host = document.getElementById('toasts'); if (!host) { host = el('div', { id: 'toasts', role: 'status', 'aria-live': 'polite' }); document.body.append(host); }
  const note = el('div', { class: 'toast info update-note' }, icon('sparkles', 20), el('span', { class: 'un-text' }, el('strong', {}, document.createTextNode(`${t('PDFMoosie was updated to')} v${VERSION}`)), el('button', { type: 'button', class: 'linkbtn', text: "See what's new", onclick: () => { note.remove(); whatsNew(); } })),
    el('button', { type: 'button', class: 'un-close', 'aria-label': t('Close'), onclick: () => note.remove() }, icon('x', 16)));
  host.append(note); setTimeout(() => note.remove(), 12000);
}

export function initNotify() {
  if (!store.get(LAST)) store.set(LAST, VERSION); else afterUpdate();
  window.addEventListener('pdfmoosie:auth', refresh); auth.ready?.then(refresh);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refresh(); });
  setInterval(() => { if (document.visibilityState === 'visible') refresh(); }, 5 * 60000);
}
