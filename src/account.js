// Accounts: sign up, sign in, saved documents, synced settings and signatures, sign-in history, admin.
// Files only reach the server when the person presses "Save to my account".
import { waitFor, sureToDelete, el, btn, icon, field, toast, modal, UserError, fmtSize, download, recentClear, setPending, setSaver, getSetting, themeButton, t, lang, langButton } from './core.js';
import * as trail from './trail.js';
import { SITE } from './config.js';
import { privacyPage, termsPage } from './pages.js';
import { routeOf } from './routes.js';

// If a cached older copy of the dashboard code is served (it can happen for a few minutes after an update), load it again fresh.
const freshStats = async () => { const m = await import('./adminstats.js'); return m.securityView ? m : import('./adminstats.js?fresh=' + Date.now()); };
export const auth = { user: null, usage: null, ready: null, google: false };
const HINT = 'pdftools.signed';
const ME = 'pdftools.me';
// The last known profile is kept on this device so the app can still show who is signed in when there is no connection. It is removed on sign-out.
const announce = () => { try { if (auth.user?.admin) localStorage.setItem('pdfmoosie.owner', '1'); /* this device belongs to the site owner: its visits stay out of the numbers, even signed out */ if (auth.user) { localStorage.setItem(HINT, '1'); if (!auth.offline) localStorage.setItem(ME, JSON.stringify(auth.user)); } else { localStorage.removeItem(HINT); localStorage.removeItem(ME); } } catch { /* storage unavailable */ } window.dispatchEvent(new CustomEvent('pdfmoosie:auth')); };
const keptProfile = () => { try { if (localStorage.getItem(HINT) !== '1') return null; const u = JSON.parse(localStorage.getItem(ME) || 'null'); return u && typeof u.email === 'string' ? { first_name: '', last_name: '', avatar: '', ...u } : null; } catch { return null; } };
// Until the server answers, go by how the last visit ended, so signed-in people do not see the public page flash by.
export function signedIn() { if (auth.user) return true; if (auth.settled) return false; try { return localStorage.getItem(HINT) === '1'; } catch { return false; } }

export async function api(a, { method = 'GET', body, raw, form, query = '' } = {}) {
  let res;
  try {
    res = await fetch(`api/?a=${a}${query}`, { method, credentials: 'same-origin', cache: 'no-store', headers: { 'X-PDFMoosie': '1', ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: form ?? raw ?? (body ? JSON.stringify(body) : undefined) });
  } catch { const e = new UserError('You are offline. This will work again when you reconnect.'); e.kind = 'offline'; throw e; }
  if (a === 'doc' && method === 'GET' && res.ok) return res.blob();
  let j = null; try { j = await res.json(); } catch { /* not JSON */ }
  if (!res.ok || !j || j.ok === false) { const e = new UserError(j?.message || (res.status === 403 ? 'The server\'s firewall turned this request away (403). Please tell us which file and what you did.' : `The account service is not available right now (${res.status}).`)); e.kind = j?.error || 'server'; if (e.kind === 'signed_out') { auth.user = null; acctSeen = null; keepDocs(null); announce(); } throw e; }
  if (method === 'POST') docsChanged(a, body);
  return j;
}

// The list of saved files as it was last seen, kept in this browser so pages open with it at once and refresh behind.
// Only names, sizes and dates; never the files. It belongs to one account and is cleared on sign-out.
const DOCS = 'pdfmoosie.docs'; let kept = null, docsTurn = 0;
try { kept = JSON.parse(localStorage.getItem(DOCS) || 'null'); } catch { /* storage unavailable */ }
const keepDocs = (v) => { kept = v; try { if (v) localStorage.setItem(DOCS, JSON.stringify(v)); else localStorage.removeItem(DOCS); } catch { /* storage unavailable */ } };
export const docsNow = () => kept && auth.user && !auth.offline && kept.who === auth.user.email && Array.isArray(kept.docs) ? kept.docs : null;
function docsChanged(a, body) {
  if (a === 'doc_delete') { docsTurn++; if (kept) keepDocs({ ...kept, docs: kept.docs.filter((d) => d.id !== body?.id) }); } else if (['doc', 'doc_rename', 'doc_expiry'].includes(a)) { docsTurn++; keepDocs(null); setTimeout(() => { if (auth.user && !kept) savedDocs().catch(() => {}); }, 300); }
}
window.addEventListener('pdfmoosie:auth', () => { if (auth.settled && !auth.user) { keepDocs(null); acctSeen = null; lastPushed = ''; try { localStorage.removeItem(AGREED); localStorage.removeItem('pdftools.chosen'); } catch { /* storage unavailable */ } } });
let acctSeen = null; // My account as last loaded in this visit, so going back to it is instant

export function initAccount() {
  // Asks the server who is signed in. With no connection, the person stays signed in as far as this device knows, marked offline.
  const check = () => api('me').then(async (j) => { await claim(j.user); auth.user = j.user; auth.usage = j.usage; auth.google = !!j.google; auth.settled = true; auth.offline = false; announce(); if (auth.user) sync(); })
    .catch((e) => { if (e.kind !== 'offline') return; /* otherwise: no account service on this host */ const kept = auth.user || keptProfile(); if (kept) { auth.user = kept; auth.offline = true; announce(); } });
  // Someone who was signed in on this device sees their own picture and menu straight away, from the copy kept here, while the server confirms it. If the server says they are signed out, the Sign in button comes back.
  const before = keptProfile(); if (before && !auth.user) { auth.user = before; auth.early = true; }
  auth.ready = check().finally(() => { auth.early = false; });
  // The moment the connection drops or returns, the app says so and catches up by itself.
  window.addEventListener('offline', () => { if (auth.user && !auth.offline) { auth.offline = true; announce(); } });
  window.addEventListener('online', () => { if (auth.offline || !auth.settled) { auth.ready = check(); } });
  ['pdfmoosie:data', 'pdfmoosie:trail'].forEach((ev) => window.addEventListener(ev, () => { clearTimeout(pushTimer); pushTimer = setTimeout(push, 1200); }));
  setSaver(async (r, tool, b) => {
    await auth.ready;
    if (!auth.user) { toast('Sign in to save files to your account. Your file is still here and in Recent files.', 'info'); return; }
    if (b && b.classList.contains('busy')) return;
    const mark = (done) => { if (!b) return; b.classList.toggle('busy', !done && done !== null); if (done) { b.classList.add('saved'); b.replaceChildren(icon('circle-check', 18)); b.title = t('Saved to your account'); b.setAttribute('aria-label', b.title); } };
    if (r.savedId) { toast('This file is already in your saved documents.', 'info'); return; }
    // An edited copy of a file that is already saved: replace that saved file, or keep both.
    let replace = null;
    if (r.replaces) {
      const pick = await modal('Save your changes', el('p', { class: 'muted', text: `You opened ${r.replacesName} from your saved files.` }), [{ label: 'Cancel' }, { label: 'Save as a new file', value: () => 'new' }, { label: 'Replace the saved file', primary: true, value: () => 'replace' }]);
      if (!pick) return; if (pick === 'replace') replace = r.replaces;
    }
    mark(false);
    try {
      const j = await api('doc', { method: 'POST', form: fileForm(r.blob, replace ? r.replacesName : r.name), query: `&tool=${encodeURIComponent(tool || '')}` }); auth.usage = j.usage; r.savedId = j.id; mark(true);
      if (replace && !j.duplicate && j.id !== replace) { try { await api('doc_delete', { method: 'POST', body: { id: replace } }); } catch { /* the new copy is saved either way */ } toast(`Saved. ${r.replacesName} now has your changes.`, 'ok'); return; }
      if (j.duplicate) toast('This file is already in your saved documents.', 'info');
      else toast(j.expires ? `Saved to your account. It will be deleted automatically on ${day(j.expires)}.` : 'Saved to your account. It is kept until you delete it.', 'ok');
    } catch (e) { mark(null); toast(e); }
  });
}

/* ----- keep signatures and settings the same on every signed-in device ----- */
let pushTimer, lastPushed = '';
const localData = () => { let sigs = []; try { sigs = JSON.parse(localStorage.getItem('pdftools.sigs') || '[]'); } catch { /* none */ } return { signatures: sigs, settings: { recent: getSetting('recent', true), clean: getSetting('clean', false) }, trail: [...trail.used()].sort() }; };
// A short mark of what this device and the account last agreed on, so a change made here a moment ago is never undone by the older copy in the account.
const AGREED = 'pdftools.agreed';
const markOf = (v) => { const s = JSON.stringify(v); let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return s.length + '.' + h; };
const agreed = () => { try { const a = JSON.parse(localStorage.getItem(AGREED) || 'null'); return a && a.who === markOf(auth.user?.email) ? a : null; } catch { return null; } };
const agree = (d) => { try { if (auth.user) localStorage.setItem(AGREED, JSON.stringify({ who: markOf(auth.user.email), sigs: markOf(d.signatures), set: markOf(d.settings) })); if (markOf(localData().settings) === markOf(d.settings)) localStorage.removeItem('pdftools.chosen'); } catch { /* storage unavailable */ } };
async function push() {
  if (!auth.user) return; const d = localData(); const sig = JSON.stringify(d); if (sig === lastPushed) return; lastPushed = sig;
  try { await api('data', { method: 'POST', body: { key: 'signatures', value: d.signatures } }); await api('data', { method: 'POST', body: { key: 'settings', value: d.settings } }); await api('data', { method: 'POST', body: { key: 'trail', value: d.trail } }); agree(d); } catch { lastPushed = ''; }
}
async function sync() {
  try {
    const { data } = await api('data'); const mine = localData(), last = agreed(); const sigsHere = last && last.sigs !== markOf(mine.signatures), setHere = localStorage.getItem('pdftools.chosen') || (last && last.set !== markOf(mine.settings));
    const sigs = sigsHere ? mine.signatures : last && Array.isArray(data.signatures) ? data.signatures.filter((s) => typeof s === 'string' && s.startsWith('data:image/')).slice(0, 4) : [...new Set([...(Array.isArray(data.signatures) ? data.signatures : []), ...mine.signatures])].filter((s) => typeof s === 'string' && s.startsWith('data:image/')).slice(0, 4);
    try { localStorage.setItem('pdftools.sigs', JSON.stringify(sigs)); if (data.settings && !setHere) for (const k of ['recent', 'clean']) if (typeof data.settings[k] === 'boolean') localStorage.setItem('pdftools.' + k, data.settings[k] ? '1' : '0'); } catch { /* storage unavailable */ }
    trail.merge(data.trail); // tools used on your other devices count here too
    await push();
  } catch { /* sync is best effort */ }
}

/* ----- small helpers ----- */
const day = (t) => new Date(t * 1000).toLocaleDateString(lang() === 'fr' ? 'fr-CA' : undefined, { year: 'numeric', month: 'short', day: 'numeric' });
const when = (t) => new Date(t * 1000).toLocaleString(lang() === 'fr' ? 'fr-CA' : undefined, { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
function device(ua) {
  const b = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox' : /CriOS|Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
  const o = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Mac OS X/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : '';
  return o ? `${b} on ${o}` : b;
}
const card = (title, ...kids) => el('section', { class: 'panel acct-card' }, title ? el('h2', { text: title }) : null, kids);
const input = (type, auto, ph) => el('input', { class: 'input', type, autocomplete: auto, placeholder: ph || '', required: true, ...(auto === 'new-password' ? { minLength: 10 } : {}), maxLength: type === 'email' ? 254 : type === 'password' ? 200 : 60 });
function form(fields, label, onsubmit, extra) {
  const go = btn(label, { class: 'primary big' }); go.type = 'submit'; const note = el('p', { class: 'form-note', role: 'status' });
  const f = el('form', { class: 'acct-form', novalidate: true }, fields, go, note, extra || null);
  f.addEventListener('submit', async (e) => { e.preventDefault(); go.disabled = true; note.textContent = ''; note.className = 'form-note'; try { const msg = await onsubmit(); if (msg) { note.textContent = t(msg); note.classList.add('good'); } } catch (err) { note.textContent = t(err instanceof UserError ? err.message : 'Something went wrong. Please try again.'); note.classList.add('bad'); if (!(err instanceof UserError)) console.error(err); } go.disabled = false; });
  return f;
}
const link = (text, href) => el('a', { class: 'inline', href, text });
const narrow = (root, ...kids) => { const b = el('div', { class: 'tool-body acct-narrow' }, kids); root.append(b); return b; };
// An input with a leading icon. Password boxes also get a show or hide button.
function boxed(name, inp) {
  const kids = [icon(name, 18), inp];
  if (inp.type === 'password') { const eye = el('button', { type: 'button', class: 'peek', title: 'Show password', 'aria-label': 'Show password', 'aria-pressed': 'false' }, icon('eye', 18)); eye.onclick = () => { const show = inp.type === 'password'; inp.type = show ? 'text' : 'password'; eye.title = show ? 'Hide password' : 'Show password'; eye.setAttribute('aria-label', eye.title); eye.setAttribute('aria-pressed', String(show)); eye.replaceChildren(icon(show ? 'eye-off' : 'eye', 18)); }; kids.push(eye); }
  return el('span', { class: 'boxed' }, kids);
}
const PERKS = [['cloud-upload', 'Keep finished files', 'Save a result to your account and open it again on any device for 30 days.'], ['signature', 'Your signature, everywhere', 'Saved signatures and settings follow you from laptop to phone.'], ['history', 'See every sign-in', 'A dated history of sign-ins so you can spot anything that is not you.']];
// Full-screen layout for the sign-in pages: the form on the left, Moosie and what an account gives you on the right.
function shell(root, title, lead, ...kids) {
  const up = /forgot|reset/.test(routeOf().id) ? ['#/login', 'Sign in'] : ['#/', 'Home'];
  const box = el('div', { class: 'auth-box' }, el('a', { class: 'back', href: up[0] }, icon('arrow-left', 16), el('span', { text: up[1] })), el('h1', { text: title }), lead ? el('p', { class: 'muted auth-lead', text: lead }) : null, kids);
  root.append(el('div', { class: 'auth' },
    el('div', { class: 'auth-main' }, el('div', { class: 'auth-top' }, el('a', { class: 'brand', href: '#/', 'aria-label': 'PDFMoosie home' }, el('img', { src: 'assets/brand/logo.webp', alt: 'PDFMoosie' })), el('span', { class: 'auth-tools' }, langButton(), themeButton())), box,
      el('p', { class: 'auth-foot muted' }, legalLink('Privacy', 'privacy'), legalLink('Terms', 'terms'), link('All tools', '#/'))),
    el('aside', { class: 'auth-side' }, el('img', { class: 'auth-moosie', src: 'assets/brand/moosie.webp', alt: '' }), el('h2', { text: 'One account for every PDF job' }),
      el('ul', { class: 'perks' }, PERKS.map(([i, t, d]) => el('li', {}, el('span', { class: 'perk-icon' }, icon(i, 20)), el('div', {}, el('strong', { text: t }), el('span', { text: d }))))),
      el('p', { class: 'auth-note', text: 'Every tool still works without an account.' }))));
  return box;
}

// "Continue with Google", shown only when the server has Google sign-in switched on.
const NOTICES = { google_failed: 'Google sign-in did not finish. Please try again.', google_cancelled: 'Google sign-in was cancelled.', google_unverified: 'Google has not confirmed that email address yet, so it cannot be used to sign in.', google_off: 'Google sign-in is not switched on for this site.' };
function googleBlock() {
  const box = el('div', { class: 'alt-signin', hidden: true }, el('a', { class: 'btn big google-btn', href: 'api/google.php' }, SITE.googleIcon ? el('img', { class: 'g-icon', src: SITE.googleIcon, alt: '', width: 20, height: 20 }) : null, el('span', { text: 'Continue with Google' })), el('div', { class: 'or', text: 'or use your email' }));
  const show = () => { box.hidden = !auth.google; }; show(); if (auth.ready) auth.ready.then(show);
  return box;
}

// Shown after a form sends an email: says where it went and offers to send it again.
function sentPanel(box, email, title, lead, note, again) {
  const status = el('p', { class: 'form-note', role: 'status' });
  const resend = btn('Send it again', { class: 'ghost', icon: 'refresh-cw', onclick: async () => { resend.disabled = true; status.className = 'form-note'; status.textContent = ''; try { await again(); status.textContent = t('Sent again. It can take a minute to arrive.'); status.classList.add('good'); } catch (e) { status.textContent = t(e instanceof UserError ? e.message : 'Something went wrong. Please try again.'); status.classList.add('bad'); } setTimeout(() => { resend.disabled = false; }, 20000); } });
  box.replaceChildren(el('div', { class: 'sent-panel' }, el('div', { class: 'sent-icon' }, icon('mail', 30)), el('h1', { text: title }), el('p', { class: 'muted auth-lead' }, lead, ' ', el('strong', { class: 'sent-to' }, document.createTextNode(email)), '.'), el('p', { class: 'muted', text: note }),
    el('div', { class: 'sent-actions' }, resend, el('a', { class: 'btn primary', href: '#/login' }, el('span', { text: 'Back to sign in' }))), status,
    el('p', { class: 'muted sent-tip', text: 'Nothing after a few minutes? Check your spam or junk folder, and that the address above is spelled correctly.' })));
}
// Privacy and terms open in a window on top of the page, so a half-filled form is not lost.
function legalLink(text, kind) {
  return el('button', { type: 'button', class: 'linkbtn inline-btn', text, onclick: () => { const body = el('div', { class: 'legal-modal' }); (kind === 'privacy' ? privacyPage : termsPage)(body); modal(kind === 'privacy' ? 'Privacy policy' : 'Terms of use', body, [{ label: 'Close', primary: true, value: () => true }]); } });
}

/* ----- pages ----- */
export function loginPage(root, params) {
  const email = input('email', 'username', 'you@example.com'), pass = input('password', 'current-password', 'Your password');
  const resend = el('p', { class: 'muted', hidden: true }); const why = NOTICES[params?.get('notice')];
  shell(root, 'Sign in to PDFMoosie', 'Welcome back. Your saved files and signatures are waiting.', why ? el('p', { class: 'form-note bad auth-notice', role: 'alert', text: why }) : null, googleBlock(), form([field('Email', boxed('mail', email)), field('Password', boxed('lock', pass)), el('p', { class: 'forgot' }, link('Forgot your password?', '#/forgot'))], 'Sign in', async () => {
    try { const j = await api('login', { method: 'POST', body: { email: email.value, password: pass.value } }); await claim(j.user); auth.user = j.user; auth.usage = j.usage; announce(); sync(); location.hash = '#/'; }
    catch (e) { if (e.kind === 'unverified') { resend.hidden = false; resend.replaceChildren('Did not get the email? ', el('button', { type: 'button', class: 'linkbtn', text: 'Send the confirmation link again', onclick: async () => { try { await api('resend', { method: 'POST', body: { email: email.value, lang: lang() } }); toast('We sent the confirmation link again. Check your inbox and spam folder.', 'info'); } catch (x) { toast(x); } } })); } throw e; }
  }, resend), el('p', { class: 'muted acct-alt' }, 'New to PDFMoosie? ', link('Create an account', '#/signup')));
}
export function signupPage(root) {
  const first = input('text', 'given-name', ''), last = input('text', 'family-name', ''); first.required = last.required = true; first.need = 'Type your first name.'; last.need = 'Type your last name.'; first.maxLength = last.maxLength = 60;
  const email = input('email', 'username', 'you@example.com'), pass = input('password', 'new-password', 'At least 10 characters'), agree = el('input', { type: 'checkbox', 'aria-label': 'I agree to the Terms and have read the Privacy policy.' }); agree.rule = () => (agree.checked ? '' : 'Please agree to the terms and privacy policy first.');
  const box = shell(root, 'Create your account', 'Free, and it takes a minute.', googleBlock(),
    form([el('div', { class: 'name-row' }, field('First name', boxed('user', first)), field('Last name', boxed('user', last))), field('Email', boxed('mail', email)), field('Password', boxed('lock', pass)), el('label', { class: 'check' }, agree, el('span', {}, 'I agree to the ', legalLink('Terms', 'terms'), ' and have read the ', legalLink('Privacy policy', 'privacy'), '.'))], 'Create account', async () => {
      if (!agree.checked) throw new UserError('Please agree to the terms and privacy policy first.');
      const to = email.value.trim(); await api('signup', { method: 'POST', body: { email: to, password: pass.value, first_name: first.value.trim(), last_name: last.value.trim(), lang: lang() } });
      sentPanel(box, to, 'Check your inbox', 'We sent a confirmation link to', 'Open it and type your password to finish creating your account. The link works for 48 hours.', () => api('resend', { method: 'POST', body: { email: to, lang: lang() } }));
    }), el('p', { class: 'muted acct-alt' }, 'Already have an account? ', link('Sign in', '#/login')));
}
export function forgotPage(root) {
  const email = input('email', 'username', 'you@example.com');
  const box = shell(root, 'Forgot your password?', 'Enter your email and we will send a link to choose a new one.', form([field('Email', boxed('mail', email))], 'Send reset link', async () => { const to = email.value.trim(); const send = () => api('forgot', { method: 'POST', body: { email: to, lang: lang() } }); await send(); sentPanel(box, to, 'Check your inbox', 'We sent an email to', 'It has a link to choose a new password, which works for one hour.', send); }), el('p', { class: 'muted acct-alt' }, link('Back to sign in', '#/login')));
}
export function resetPage(root, params) {
  const pass = input('password', 'new-password', 'At least 10 characters');
  shell(root, 'Choose a new password', 'You will be signed out on your other devices.', form([field('New password', boxed('lock', pass))], 'Save new password', async () => { await api('reset', { method: 'POST', body: { token: params.get('token') || '', password: pass.value } }); auth.user = null; announce(); setTimeout(() => { location.hash = '#/login'; }, 1200); return 'Password changed. Taking you to sign in…'; }));
}
// From the "Is this your account?" email. A short press-and-hold keeps simple bots, which just open links, from answering for the owner.
export function keepAccountPage(root, params) {
  const tok = params.get('t') || ''; let timer = null, done = false;
  const msg = el('p', { class: 'form-note', role: 'status' });
  const hold = el('button', { type: 'button', class: 'btn primary keep-hold', text: 'Press and hold: keep my account' });
  const fill = el('i', { class: 'keep-fill', 'aria-hidden': 'true' }); hold.prepend(fill);
  const stop = () => { clearTimeout(timer); hold.classList.remove('holding'); };
  const start = (e) => { if (done) return; e.preventDefault(); hold.classList.add('holding'); timer = setTimeout(async () => { done = true; hold.disabled = true; stop();
    try { await api('keep_account', { method: 'POST', body: { t: tok } }); msg.className = 'form-note ok'; msg.textContent = 'Thank you. Your account is kept and nothing will be deleted.'; hold.remove(); }
    catch (err) { done = false; hold.disabled = false; msg.className = 'form-note bad'; msg.textContent = err.message; } }, 1500); };
  hold.addEventListener('pointerdown', start); ['pointerup', 'pointerleave', 'pointercancel'].forEach((n) => hold.addEventListener(n, stop));
  hold.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) start(e); }); hold.addEventListener('keyup', stop);
  shell(root, 'Keep your account', 'We asked to check that a person owns this account. Press and hold the button for a moment to keep it.', el('div', { class: 'keep-box' }, hold, msg));
}

// From the confirmation email. The password chosen at sign-up is asked for, so nobody can confirm an account that a stranger started with their address.
export function verifyPage(root, params) {
  const token = params.get('token') || '', pass = input('password', 'current-password', 'Your password'); let box = null;
  const done = (title, text, label) => { box.replaceChildren(el('h1', { text: title, tabIndex: -1 }), el('p', { class: 'muted auth-lead', text }), el('p', {}, el('a', { class: 'btn primary big', href: '#/login', text: label }))); box.querySelector('h1').focus({ preventScroll: true }); };
  const gone = (text) => done('That link did not work', text, 'Go to sign in');
  box = shell(root, 'Confirm your email', 'Type the password you chose when you signed up.', form([field('Password', boxed('lock', pass)), el('p', { class: 'forgot' }, link('Forgot your password?', '#/forgot'))], 'Confirm', async () => {
    try { await api('verify', { method: 'POST', body: { token, password: pass.value } }); done('Email confirmed', 'Your account is ready.', 'Sign in'); }
    catch (e) { if (e.kind === 'bad_token') { gone(e.message); return; } if (e.kind === 'bad_password') { pass.focus(); pass.select(); } throw e; }
  }));
  if (!token) gone('This confirmation link has expired or was already used. Ask for a new one from the sign-in page.');
}

// Saved documents for the dashboard's file list.
export async function savedDocs() { const turn = docsTurn, j = await api('docs'); auth.usage = j.usage; if (turn === docsTurn && auth.user) keepDocs({ who: auth.user.email, docs: j.docs }); return j.docs; }
export const fetchDoc = async (d) => new File([await api('doc', { query: '&id=' + d.id })], d.name, { type: d.mime });
export async function renameDoc(id, name) { return (await api('doc_rename', { method: 'POST', body: { id, n: b64name(name) } })).name; }
export async function setDocExpiry(id, days) { return (await api('doc_expiry', { method: 'POST', body: { id, days } })).expires; }
// Puts a file from this device straight into the account. Returns what the server says, including whether it was already there.
// Files go to the server as an ordinary form upload. The hosting company's firewall refuses PUT requests and raw file bodies.
// The file name is sent encoded: the firewall also turns away some ordinary names, such as "file (1).pdf".
const b64name = (s) => btoa(String.fromCharCode(...new TextEncoder().encode(s || 'document'))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fileForm = (blob, name) => { const f = new FormData(); f.append('n', b64name(name)); f.append('file', blob, 'upload'); return f; };
export async function uploadDoc(file) {
  // Checked here first, so a file over the limit is refused at once instead of being sent for minutes and then turned away.
  const max = auth.usage?.max_file; if (max && file.size > max) { const e = new UserError(`${file.name} is ${fmtSize(file.size)}. The largest file you can save to your account is ${fmtSize(max)}.`); e.kind = 'too_big'; throw e; }
  const j = await api('doc', { method: 'POST', form: fileForm(file, file.name), query: '&tool=' }); auth.usage = j.usage; return j; }
export async function deleteDoc(id) { const r = await api('doc_delete', { method: 'POST', body: { id } }); auth.usage = r.usage; }
// Signing out clears what this browser kept for the person: recent files, saved signatures and the trail. Signatures and the trail come back from the account at the next sign-in.
// Feedback from a signed-in person, and a request to keep files longer. Both land in the administrator's view.
export async function sendFeedback() {
  const box = el('textarea', { class: 'input', rows: '5', maxlength: '2000', placeholder: 'What is working, what is not, or what you wish it did' });
  // Visitors can add an email if they want an answer. The extra hidden field stays empty for people and catches automated senders.
  const mail = auth.user ? null : el('input', { class: 'input', type: 'email', autocomplete: 'email', placeholder: 'you@example.com', maxlength: '200' }), trap = auth.user ? null : el('input', { type: 'text', name: 'website', tabindex: '-1', autocomplete: 'off', class: 'fb-trap', 'aria-hidden': 'true' });
  // The pass is fetched when the form opens; the server only accepts a visitor's message that carries one.
  let pass = auth.user ? null : api('fb_token').catch(() => null);
  box.need = 'Please write a few words first.'; box.rule = (v) => (v.length < 5 ? 'Please write a few words first.' : !auth.user && (v.match(/https?:\/\/|www\./gi) || []).length > 2 ? 'Please remove some of the links and send again.' : '');
  const left = el('span', { class: 'fb-left muted', text: '0 / 2000' }), note = el('p', { class: 'form-note', role: 'alert' }); box.addEventListener('input', () => { left.textContent = `${box.value.length} / 2000`; });
  // The window stays open until the message has really gone, so a problem on the way never loses what was written.
  const send = async (again = false) => { note.textContent = ''; note.className = 'form-note'; try { await api('feedback', { method: 'POST', body: { kind: 'feedback', message: box.value.trim(), page: (location.pathname + location.hash).slice(0, 60), ...(mail ? { email: mail.value.trim(), website: trap.value, ...(await pass || {}) } : {}) } }); return true; }
    catch (e) { if (e.kind === 'stale' && !again) { pass = api('fb_token').catch(() => null); await pass; await new Promise((ok) => setTimeout(ok, 3300)); return send(true); } // the pass was too old or too new: a new one is fetched and the message goes out by itself
      note.textContent = t(e instanceof UserError ? e.message : 'Your message was not sent. Check your connection and try again.'); note.classList.add('bad'); return undefined; } };
  const go = await modal(auth.user ? 'Send feedback' : 'Contact us', el('div', { class: 'fb-box' }, el('p', { class: 'muted', text: 'This goes to the people who run the site. Please do not include passwords or private documents.' }), field('Your message', box), left,
    mail ? field('Your email (optional)', mail, 'Only used to reply to you.') : null, trap, note), [{ label: 'Cancel' }, { label: 'Send', primary: true, value: () => send() }]);
  if (go) toast(auth.user ? 'Thank you. Your feedback was sent.' : 'Thank you. Your message was sent.', 'ok');
}
// A Contact link that opens the message form when the account service is there, and falls back to email when it is not.
export function contactLink(text = 'Contact', cls = '') { return el('a', { class: cls, href: 'mailto:' + SITE.contact, text, onclick: (e) => { if (!auth.settled) return; e.preventDefault(); sendFeedback(); } }); }
export async function askToKeep(note = '') { await api('feedback', { method: 'POST', body: { kind: 'keep', message: note, page: (location.pathname + location.hash).slice(0, 60) } }); }
// Unexpected errors are reported (message and page only) so they can be fixed. Never more than a few per visit.
let reports = 0;
function report(message) { if (!auth.settled || reports >= 5 || !message) return; reports++; api('report', { method: 'POST', body: { message: String(message).slice(0, 500), page: (location.pathname + location.hash).slice(0, 60) } }).catch(() => {}); }
window.addEventListener('pdfmoosie:error', (e) => report(e.detail));
window.addEventListener('error', (e) => report(e.message + (e.filename ? ' @ ' + e.filename.split('/').pop() + ':' + e.lineno : '')));
window.addEventListener('unhandledrejection', (e) => { const r = e.reason; if (r && !(r instanceof UserError)) report((r && r.message) || String(r)); });
// Counts which tool produced a result. No name, no account, no file: just the tool and the day.
export function countUse(tool) { if (auth.settled) api('use', { method: 'POST', body: { tool } }).catch(() => {}); }
// Everything this browser keeps for a person: recent files, their pictures and reading places, papers, signatures and the trail.
async function wipe() {
  lastPushed = ''; clearTimeout(pushTimer); trail.reset(); keepDocs(null); acctSeen = null; await recentClear(); try { await (await import('./packstore.js')).packsClear(); } catch { /* none here */ }
  try { for (const k of Object.keys(localStorage)) if (['pdftools.sigs', AGREED, 'pdftools.chosen', MINE].includes(k) || (/^pdftools\.read(of)?\./.test(k) && k !== 'pdftools.read.tools')) localStorage.removeItem(k); } catch { /* storage unavailable */ }
}
// Remembers whose things this browser holds. When somebody else signs in, also without the first person signing out, those things are cleared first, so they never show up in or reach the other account.
// Work done before anyone signed in belongs to the person who then signs in, and the same person coming back keeps everything.
const MINE = 'pdfmoosie.holder';
async function claim(user) {
  if (!user) return; const me = markOf(String(user.email).toLowerCase()); let was = null;
  try { was = localStorage.getItem(MINE) || JSON.parse(localStorage.getItem(AGREED) || 'null')?.who || null; } catch { /* storage unavailable */ }
  if (was && was !== me) await wipe(); try { localStorage.setItem(MINE, me); } catch { /* storage unavailable */ }
}
export async function signOut() { if (auth.offline) { toast('You are offline. Connect to the internet to sign out, so the server signs you out too.', 'info'); return; } clearTimeout(pushTimer); await push(); try { await api('logout', { method: 'POST', body: {} }); } catch { /* already signed out */ } auth.user = null; await wipe(); announce(); location.hash = '#/'; }

// The round account button in the top bar. Signed in, it opens a small menu; signed out, it is a Sign in link.
export function userMenu() {
  const wrap = el('div', { class: 'umenu' }); let open = false;
  const lock = (on) => document.body.classList.toggle('umenu-open', on);
  const shut = () => { if (!open) return; open = false; lock(false); const b = wrap.querySelector('.umenu-btn'), pop = wrap.querySelector('.umenu-pop'); if (b) b.setAttribute('aria-expanded', 'false'); if (pop) pop.hidden = true; const sc = wrap.querySelector('.umenu-scrim'); if (sc) sc.hidden = true; };
  const draw = () => {
    open = false; lock(false); const u = auth.user;
    if (!u) { wrap.replaceChildren(el('a', { class: 'btn ghost umenu-in', href: '#/login' }, icon('user', 18), el('span', { text: 'Sign in' }))); return; }
    const link = (href, ic, text) => el('a', { class: 'umenu-item', href, role: 'menuitem', onclick: shut }, icon(ic, 18), el('span', { text }));
    const pop = el('div', { class: 'umenu-pop', role: 'menu', hidden: true },
      el('div', { class: 'umenu-who' }, avatar(u, 40), el('div', {}, displayName(u) ? el('strong', {}, document.createTextNode(displayName(u))) : null, el('span', {}, document.createTextNode(u.email)))),
      auth.offline ? el('p', { class: 'umenu-offline' }, icon('info', 16), el('span', { text: 'You are offline. Account features return when you reconnect.' })) : null,
      link('#/account', 'user', 'My account'), link('#/settings', 'settings', 'Settings'), u.admin ? link('#/admin', 'users', 'Administrator') : null,
      el('div', { class: 'umenu-row' }, el('span', { text: 'Language and appearance' }), el('span', { class: 'umenu-pair' }, langButton(), themeButton())),
      el('button', { type: 'button', class: 'umenu-item umenu-fb', role: 'menuitem', onclick: () => { shut(); sendFeedback(); } }, icon('mail', 18), el('span', { text: 'Send feedback' })),
      el('div', { class: 'umenu-sep' }), el('button', { type: 'button', class: 'umenu-item umenu-out', role: 'menuitem', onclick: signOut }, icon('log-out', 18), el('span', { text: 'Sign out' })),
      el('div', { class: 'umenu-legal' }, ['about', 'privacy', 'terms'].map((h) => el('a', { href: '#/' + h, role: 'menuitem', text: h[0].toUpperCase() + h.slice(1), onclick: shut }))));
    const b = el('button', { type: 'button', class: 'umenu-btn' + (auth.offline ? ' off' : ''), 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'aria-label': auth.offline ? 'Account menu, offline' : 'Account menu', onclick: (e) => { e.stopPropagation(); open = !open; lock(open); b.setAttribute('aria-expanded', String(open)); pop.hidden = !open; scrim.hidden = !open; } }, avatar(u, 36));
    const scrim = el('div', { class: 'umenu-scrim', hidden: true, onclick: shut }); scrim.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
    wrap.replaceChildren(b, scrim, pop);
  };
  draw(); window.addEventListener('pdfmoosie:auth', () => { if (wrap.isConnected) draw(); }); if (auth.ready) auth.ready.then(draw);
  document.addEventListener('click', (e) => { if (open && !wrap.contains(e.target)) shut(); }); document.addEventListener('keydown', (e) => { if (e.key === 'Escape') shut(); }); window.addEventListener('hashchange', shut);
  return wrap;
}
function profileCard(u) {
  const first = input('text', 'given-name', ''), last = input('text', 'family-name', ''); first.value = u.first_name || ''; last.value = u.last_name || ''; last.required = false; first.need = 'Type your first name.'; first.maxLength = last.maxLength = 60;
  let photo; const face = el('div', { class: 'profile-face' }); const show = () => face.replaceChildren(avatar({ ...u, first_name: first.value, last_name: last.value, avatar: photo === undefined ? u.avatar : photo }, 72));
  const pick = el('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp', hidden: true, onchange: async () => { try { if (pick.files[0]) { photo = await squarePhoto(pick.files[0]); show(); remove.hidden = false; } } catch (e) { if (e.message !== 'Picture not changed.') toast(e); } pick.value = ''; } });
  const remove = btn('Remove', { class: 'ghost', onclick: () => { photo = ''; show(); remove.hidden = true; } }); remove.hidden = !u.avatar; show();
  return el('section', { class: 'panel acct-card profile-card' }, el('h2', { text: 'Profile' }),
    el('div', { class: 'profile-pic' }, face, el('div', {}, el('div', { class: 'row gap' }, pick, btn('Change picture', { class: 'ghost', icon: 'camera', onclick: () => pick.click() }), remove), el('p', { class: 'muted', text: 'Optional. The picture is shrunk on your device before it is saved.' }))),
    form([el('div', { class: 'name-row' }, field('First name', first), field('Last name', last))], 'Save profile', async () => {
      const j = await api('profile', { method: 'POST', body: { first_name: first.value.trim(), last_name: last.value.trim(), ...(photo === undefined ? {} : { avatar: photo }) } });
      Object.assign(u, j.user); auth.user = j.user; photo = undefined; remove.hidden = !u.avatar; show(); announce(); toast('Profile saved.', 'ok'); return 'Profile saved.'; }));
}
export async function accountPage(root) {
  const body = el('div', { class: 'tool-body' }, el('div', { class: 'progress' }, el('div', { class: 'spinner' }), el('div', { text: 'Loading your account…' }))); root.append(body);
  await auth.ready; if (!auth.user) { location.hash = '#/login'; return; }
  const fetchAll = async () => { const turn = docsTurn, r = await Promise.all([api('docs'), api('activity')]); acctSeen = { who: auth.user?.email, r }; if (turn === docsTurn && auth.user) keepDocs({ who: auth.user.email, docs: r[0].docs }); return r; };
  let j, act; try { const now = docsNow(); if (now && auth.usage && acctSeen?.who === auth.user.email) { j = { docs: now, usage: auth.usage, user: auth.user }; act = acctSeen.r[1]; fetchAll().catch(() => {}); } else [j, act] = await fetchAll(); } catch (e) { if (e.kind === 'signed_out') { location.hash = '#/login'; return; } body.replaceChildren(el('p', { class: 'notice', text: e.message })); return; }
  auth.user = j.user; auth.usage = j.usage; const u = j.user;
  const docsBox = el('div', { class: 'recent' }); const usageLine = el('p', { class: 'muted' });
  const drawUsage = (use) => { usageLine.textContent = `${use.count} saved, using ${fmtSize(use.bytes)} of ${fmtSize(use.quota)}. Largest file you can save: ${fmtSize(use.max_file)}.`; };
  const fetchFile = async (d, text = 'Opening…') => { const f = new File([await waitFor(text, api('doc', { query: '&id=' + d.id }))], d.name, { type: d.mime }); f.savedId = d.id; return f; };
  const drawDocs = (docs) => docsBox.replaceChildren(...(docs.length ? docs.map((d) => {
    const left = d.expires ? Math.max(0, Math.ceil((d.expires - Date.now() / 1000) / 86400)) : null; const isPdf = d.mime === 'application/pdf';
    const row = el('div', { class: 'recent-row' }, el('div', { class: 'result-icon' }, icon('file', 20)),
      el('div', { class: 'result-meta' }, el('div', { class: 'result-name', text: d.name }), el('div', { class: 'muted', text: `${fmtSize(d.size)}, saved ${day(d.created)}. ${left === null ? 'Kept until you delete it.' : left <= 1 ? 'Deleted within a day.' : `Deleted in ${left} days.`}` })),
      el('div', { class: 'recent-actions' },
        btn('Download', { class: 'ghost', icon: 'download', onclick: async () => { try { download(await fetchFile(d, 'Getting your file…'), d.name); } catch (e) { toast(e); } } }),
        isPdf ? btn('Read', { class: 'ghost', icon: 'book-open', onclick: async () => { try { setPending(await fetchFile(d)); location.hash = '#/read'; } catch (e) { toast(e); } } }) : null,
        isPdf ? btn('Edit', { class: 'ghost', icon: 'square-pen', onclick: async () => { try { setPending(await fetchFile(d)); location.hash = '#/edit'; } catch (e) { toast(e); } } }) : null,
        btn('', { class: 'icon ghost danger', icon: 'trash-2', title: 'Delete ' + d.name, onclick: async () => { if (!(await sureToDelete(d.name))) return; try { const r = await waitFor('Deleting…', api('doc_delete', { method: 'POST', body: { id: d.id } })); row.remove(); drawUsage(r.usage); if (!docsBox.children.length) drawDocs([]); } catch (e) { toast(e); } } })));
    return row;
  }) : [el('p', { class: 'muted', text: 'Nothing saved yet. After using any tool, press the cloud button next to Download to keep a copy here.' })]));
  drawDocs(j.docs); drawUsage(j.usage);
  const cur = input('password', 'current-password'), neu = input('password', 'new-password');
  body.replaceChildren(
    profileCard(u),
    card('Your account', el('p', {}, el('strong', { text: u.email }), u.admin ? el('span', { class: 'pill', text: 'Administrator' }) : u.keeps_files ? el('span', { class: 'pill', text: 'Keeps files' }) : null), el('p', { class: 'muted', text: `Member since ${day(u.created)}.` }),
      el('div', { class: 'row gap' }, u.admin ? el('a', { class: 'btn ghost', href: '#/admin' }, icon('users', 18), el('span', { text: 'Manage accounts' })) : null,
        btn('Sign out', { class: 'ghost signout', icon: 'log-out', onclick: signOut }))),
    card('Saved documents', el('p', { class: 'muted', text: u.keeps_files ? 'Your saved documents are kept until you delete them.' : `Saved documents are deleted automatically ${u.retention_days} days after you save them. They are encrypted on the server.` }), usageLine, docsBox),
    card('Sign-in history', el('p', { class: 'muted', text: `Recent activity on your account, kept for ${act.kept_days} days. If you see something you do not recognize, change your password.` }),
      el('div', { class: 'table-wrap' }, el('table', { class: 'acct-table hist' }, el('thead', {}, el('tr', {}, ['When', 'What happened', 'Device', 'Network address'].map((h) => el('th', { text: h })))), el('tbody', {}, act.activity.map((a) => el('tr', {}, el('td', { text: when(a.at) }), el('td', { text: a.kind }), el('td', { text: device(a.ua || '') }), el('td', { text: a.ip || '' }))))))),
    u.has_password ? card('Password', form([field('Current password', cur), field('New password', neu, 'At least 10 characters. Changing it signs you out on your other devices.')], 'Change password', async () => { await api('password', { method: 'POST', body: { current: cur.value, password: neu.value } }); cur.value = neu.value = ''; return 'Password changed.'; }))
      : card('Password', el('p', { class: 'muted', text: 'You sign in with Google, so this account has no password. Add one if you also want to sign in with your email.' }), form([field('New password', neu, 'At least 10 characters.')], 'Add a password', async () => { await api('password', { method: 'POST', body: { current: '', password: neu.value } }); neu.value = ''; u.has_password = true; return 'Password added. You can now sign in with your email too.'; })),
    card('Your data', el('p', { class: 'muted', text: 'Download everything PDFMoosie holds about your account, or delete the account and all of its saved documents.' }),
      el('div', { class: 'row gap' }, btn('Download my data', { class: 'ghost', icon: 'download', onclick: async () => { try { const r = await fetch('api/?a=export', { credentials: 'same-origin', cache: 'no-store' }); download(await r.blob(), 'pdfmoosie-account-data.json'); } catch { toast(new UserError('Your data could not be downloaded right now.')); } } }),
        btn('Delete my account', { class: 'ghost danger-btn', icon: 'trash-2', onclick: async () => {
          const pw = u.has_password ? input('password', 'current-password') : input('email', 'off', u.email); const ok = await modal('Delete your account?', el('div', {}, el('p', { class: 'muted', text: 'This permanently deletes your account, saved documents, synced signatures and sign-in history. It cannot be undone.' }), field(u.has_password ? 'Enter your password to confirm' : 'Type your email address to confirm', pw)), [{ label: 'Cancel', value: () => null }, { label: 'Delete everything', danger: true, value: () => pw.value || undefined }]);
          if (!ok) return; try { await api('delete_account', { method: 'POST', body: u.has_password ? { password: ok } : { confirm: ok } }); auth.user = null; await wipe(); announce(); toast('Your account and everything in it have been deleted.', 'info'); location.hash = '#/'; } catch (e) { toast(e); }
        } }))));
}

export async function adminPage(root) {
  const body = el('div', { class: 'tool-body' }, el('div', { class: 'progress' }, el('div', { class: 'spinner' }), el('div', { text: 'Loading accounts…' }))); root.append(body);
  await auth.ready; if (!auth.user) { location.hash = '#/login'; return; }
  // Ask the owner to confirm (the account is deleted if nobody answers in 48 hours), cancel that, or delete the account now.
  const hoursLeft = (u) => Math.max(1, Math.round((u.review_until - Date.now() / 1000) / 3600));
  const acts = (u) => { const box = el('div', { class: 'adm-actbox' }); const row = el('div', { class: 'adm-btns' }); const draw = () => { const waiting = u.review_until > Date.now() / 1000;
    box.replaceChildren(waiting ? el('span', { class: 'pill soft warnp adm-state', text: `Waiting · deletes in ${hoursLeft(u)} h` }) : u.review_kept ? el('span', { class: 'pill soft okp adm-state', title: 'The owner pressed Keep my account', text: `Confirmed · ${new Date(u.review_kept * 1000).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}` }) : null, row);
    row.replaceChildren(
      u.review_until > Date.now() / 1000 ? btn('Cancel', { class: 'ghost small', onclick: async () => { try { await api('admin_user_review', { method: 'POST', body: { id: u.id, cancel: 1 } }); u.review_until = 0; draw(); toast(`Review cancelled for ${u.email}.`, 'info'); } catch (e) { toast(e); } } })
        : btn('Ask to confirm', { class: 'ghost small', onclick: async () => { const ok = await modal('Ask this person to confirm?', el('p', { class: 'muted', text: `We'll email ${u.email} and ask them to press Keep my account within 48 hours. If nobody does, the account and its saved files are deleted automatically.` }), [{ label: 'Cancel' }, { label: 'Send the email', primary: true, value: () => true }]); if (!ok) return;
          try { const r = await api('admin_user_review', { method: 'POST', body: { id: u.id } }); u.review_until = r.review_until; draw(); toast(r.sent ? `Email sent to ${u.email}. Deletes in 48 hours unless they confirm.` : `Review started, but the email could not be sent to ${u.email}.`, r.sent ? 'ok' : 'info'); } catch (e) { toast(e); } } }),
      btn('Delete', { class: 'ghost small danger', onclick: async () => { const ok = await modal('Delete this account now?', el('p', { class: 'muted', text: `${u.email} and its ${u.docs} saved file${u.docs === 1 ? '' : 's'} will be deleted. This cannot be undone.` }), [{ label: 'Cancel' }, { label: 'Delete account', danger: true, value: () => true }]); if (!ok) return;
        try { await api('admin_user_delete', { method: 'POST', body: { id: u.id } }); j.users = j.users.filter((x) => x !== u); box.closest('tr')?.remove(); toast(`${u.email} was deleted.`, 'ok'); } catch (e) { toast(e); } } })); };
    draw(); return box; };
  let j; const load = async () => { j = await api('admin_overview'); };
  try { await load(); } catch (e) { body.replaceChildren(el('p', { class: 'notice', text: e.message })); return; }
  let tab = 'visitors', q = '';
  const table = (heads, rows, empty) => rows.length ? el('div', { class: 'table-wrap' }, el('table', { class: 'acct-table' }, el('thead', {}, el('tr', {}, heads.map((h) => el('th', { text: h })))), el('tbody', {}, rows))) : el('p', { class: 'muted', text: empty });
  const soon = (t) => { const d = new Date(t * 1000); return d.toLocaleString(undefined, { ...(d.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }), month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); }; // the year only when it is not this one
  const small = (v) => el('span', { class: 'adm-small' }, plain(v)), rowBtns = (...b) => el('td', { class: 'adm-acts' }, el('div', { class: 'adm-btns' }, b));
  const plain = (v) => document.createTextNode(v == null ? '' : String(v));
  const device = (ua) => { ua = ua || ''; const os = /iPhone|iPad/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : /Mac OS X/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : ''; const br = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : ''; return [br, os].filter(Boolean).join(', ') || 'Unknown'; };
  const setNote = async (n, status) => { try { await api('admin_note', { method: 'POST', body: { id: n.id, status } }); if (status === 'delete') j.notes = j.notes.filter((x) => x !== n); else n.status = status; draw(); } catch (e) { toast(e); } };
  const setNotes = async (list, status) => { try { for (const n of list) { await api('admin_note', { method: 'POST', body: { id: n.id, status } }); n.status = status; } } catch (e) { toast(e); } draw(); };
  const views = {
    visitors: () => { const box = el('div', { class: 'vis' }, el('div', { class: 'progress' }, el('div', { class: 'spinner' }), el('div', { text: 'Loading visitor numbers…' }))); freshStats().then((m) => m.visitorsView(box, api, (id) => { tab = id; q = find.value = ''; draw(); window.scrollTo({ top: 0 }); })).catch((e) => box.replaceChildren(el('p', { class: 'notice', text: e.message }))); return box; },
    accounts: () => { const list = j.users.filter((u) => !q || (u.email + ' ' + u.first_name + ' ' + u.last_name).toLowerCase().includes(q));
      return table(['Person', 'Last sign-in', 'Saved files', ''], list.map((u) => {
        const t = el('input', { type: 'checkbox', checked: !!u.keep_files || u.admin, disabled: u.admin, 'aria-label': 'Keep files for ' + u.email, onchange: async () => { try { await api('admin_keep', { method: 'POST', body: { id: u.id, keep: t.checked } }); u.keep_files = t.checked ? 1 : 0; toast(t.checked ? `${u.email} can now keep files.` : `${u.email} is back to the ${j.retention_days}-day limit.`, 'info'); } catch (e) { t.checked = !t.checked; toast(e); } } });
        return el('tr', {}, el('td', {}, el('div', { class: 'adm-who' }, avatar(u, 32), el('div', {}, el('strong', {}, plain(displayName(u) || u.email)), displayName(u) ? el('span', { class: 'muted' }, plain(u.email)) : null)), u.admin ? el('span', { class: 'pill', text: 'Admin' }) : !u.verified ? el('span', { class: 'pill soft', text: 'Unconfirmed' }) : null, u.google_only ? el('span', { class: 'pill soft', text: 'Google' }) : null),
          el('td', { class: 'nw' }, plain(u.last_seen ? soon(u.last_seen) : 'Never'), small('Joined ' + day(u.created))), el('td', { class: 'nw' }, plain(`${u.docs} (${fmtSize(u.bytes)})`), el('label', { class: 'adm-keep' }, t, el('span', { text: 'Keep files' }))), el('td', { class: 'adm-acts' }, u.admin ? null : acts(u))); }), 'No accounts match.'); },
    requests: () => { const list = j.notes.filter((n) => n.kind !== 'error' && (!q || ((n.email || '') + ' ' + (n.contact || '') + ' ' + n.message).toLowerCase().includes(q)));
      return table(['When', 'From', 'Message', ''], list.map((n) => { const u = j.users.find((x) => x.id === n.user_id);
        return el('tr', { class: n.status === 'done' ? 'adm-done' : '' }, el('td', { class: 'nw', text: soon(n.created) }), el('td', { class: 'adm-mail', title: n.email || n.contact || '' }, plain(n.email || n.contact || (n.user_id ? 'Deleted account' : 'Visitor, no email'))), el('td', { class: 'adm-msg' }, plain(n.message || (n.kind === 'keep' ? 'No note added.' : '')), small((n.kind === 'keep' ? 'Asks to keep files longer' : 'Feedback') + (n.status === 'done' ? ', done' : ''))),
          rowBtns(
            n.kind === 'keep' && n.status === 'open' && u && !u.keep_files ? btn('Allow', { class: 'primary', onclick: async () => { try { await api('admin_keep', { method: 'POST', body: { id: u.id, keep: true } }); u.keep_files = 1; await setNote(n, 'done'); toast(`${u.email} can now keep files.`, 'ok'); } catch (e) { toast(e); } } }) : null,
            btn(n.status === 'done' ? 'Reopen' : 'Mark done', { class: 'ghost', onclick: () => setNote(n, n.status === 'done' ? 'open' : 'done') }),
            btn('', { class: 'icon ghost danger adm-del', icon: 'trash-2', title: 'Delete this message', onclick: () => setNote(n, 'delete') }))); }), 'No requests or feedback yet.'); },
    // The same error on the same device is one line with a count. The button acts on all of its reports.
    errors: () => { const groups = new Map(); for (const n of j.notes) { if (n.kind !== 'error' || (q && !(n.message + ' ' + (n.page || '')).toLowerCase().includes(q))) continue; const key = [n.status === 'done', n.message, device(n.ua), n.email].join('|'); if (!groups.has(key)) groups.set(key, []); groups.get(key).push(n); } for (const g of groups.values()) g.sort((a, b) => b.created - a.created);
      return table(['When', 'What went wrong', 'Who', ''], [...groups.values()].sort((a, b) => (a[0].status === 'done') - (b[0].status === 'done') || b[0].created - a[0].created).map((g) => { const n = g[0], done = n.status === 'done', pages = [...new Set(g.map((x) => x.page || ''))].filter(Boolean);
        return el('tr', { class: done ? 'adm-done' : '' }, el('td', { class: 'nw' }, plain(soon(n.created)), g.length > 1 ? small(`${g.length} times`) : null), el('td', { class: 'adm-msg' }, plain(n.message), small([...pages, device(n.ua)].join(' · '))), el('td', { class: 'adm-mail', title: n.email || '' }, plain(n.email || 'Visitor')),
          rowBtns(btn(done ? 'Reopen' : 'Mark fixed', { class: 'ghost', onclick: () => setNotes(g, done ? 'open' : 'done') }))); }), q ? 'No errors match.' : 'No errors reported. Reports older than 90 days are removed.'); },
    security: () => { const box = el('div', { class: 'vis sec' }, el('div', { class: 'progress' }, el('div', { class: 'spinner' }), el('div', { text: 'Loading the security log…' }))); freshStats().then((m) => m.securityView(box, api)).catch((e) => box.replaceChildren(el('p', { class: 'notice', text: e.message }))); return box; },
    activity: () => { const list = j.activity.filter((a) => !q || ((a.email || '') + ' ' + a.kind + ' ' + (a.ip || '')).toLowerCase().includes(q));
      return table(['When', 'Account', 'What happened', 'Device'], list.map((a) => el('tr', {}, el('td', { class: 'nw', text: soon(a.at) }), el('td', { class: 'adm-mail', title: a.email || '' }, plain(a.email || 'Deleted account')), el('td', { text: a.kind }), el('td', { class: 'nw' }, plain(device(a.ua)), small(a.ip || '')))), 'Nothing recorded yet.'); },
    tools: () => { const max = Math.max(1, ...j.tools.map((x) => +x.month));
      return j.tools.length ? el('div', { class: 'adm-bars' }, j.tools.map((x) => el('div', { class: 'adm-bar' }, el('span', { class: 'adm-bar-name' }, plain(x.tool)), el('span', { class: 'adm-bar-track' }, el('i', { style: { width: Math.max(2, (+x.month / max) * 100) + '%' } })), el('span', { class: 'adm-bar-n' }, plain(`${x.month} · ${x.total}`)))),
        el('p', { class: 'muted', text: 'Results produced in the last 30 days, then all time. Counted without knowing who used the tool.' })) : el('p', { class: 'muted', text: 'No tool use counted yet. Counting started when this view was added.' }); },
  };
  const tabs = [['visitors', 'Visitors'], ['security', 'Security'], ['accounts', 'Accounts'], ['requests', 'Requests and feedback'], ['errors', 'Errors'], ['activity', 'Activity'], ['tools', 'Top tools']];
  const view = el('div', { class: 'adm-view' }), strip = el('div', { class: 'f-tabs adm-tabs', role: 'group', 'aria-label': 'Administrator views' });
  const find = el('input', { class: 'input', type: 'search', placeholder: 'Filter this list', 'aria-label': 'Filter this list', oninput: () => { q = find.value.trim().toLowerCase(); view.replaceChildren(views[tab]()); } });
  const tiles = el('div', { class: 'dash-tiles adm-tiles' });
  const draw = () => {
    const s = j.stats, open = j.notes.filter((n) => n.status === 'open' && n.kind !== 'error').length;
    const tile = (label, big, sub) => el('div', { class: 'dash-tile' }, el('div', { class: 'dt-top' }, el('span', { class: 'dt-label', text: label })), el('div', { class: 'dt-big' }, plain(big)), el('p', { class: 'muted' }, plain(sub)));
    tiles.replaceChildren(tile('Accounts', s.users, `${s.new7} new and ${s.active7} signed in during the last 7 days`), tile('Saved files', s.docs, `${fmtSize(s.bytes)} of ${fmtSize(s.quota)} used`), tile('Open requests', open, s.errors7 === 1 ? '1 error reported in the last 7 days' : `${s.errors7} errors reported in the last 7 days`), tile('Tool results, 30 days', s.uses30, 'Counted anonymously'));
    find.parentElement.hidden = ['visitors', 'security', 'tools'].includes(tab); tiles.hidden = true; // the summary now lives in the Visitors tab, so switching tabs never shifts the page
    strip.replaceChildren(...tabs.map(([id, label]) => el('button', { type: 'button', class: 'f-tab' + (id === tab ? ' on' : ''), 'aria-pressed': String(id === tab), 'data-tab': id, onclick: () => { tab = id; q = find.value = ''; const above = strip.getBoundingClientRect().top < 70; draw(); if (above) strip.closest('.adm-panel').scrollIntoView({ block: 'start' }); } }, el('span', { text: label }), id === 'requests' && open ? el('span', { class: 'adm-count' }, plain(open)) : null)));
    const on = strip.querySelector('.on'); strip.scrollLeft = on.offsetLeft - (strip.clientWidth - on.offsetWidth) / 2; // the chosen tab is always in sight
    view.replaceChildren(views[tab]());
  };
  body.replaceChildren(tiles, el('section', { class: 'panel adm-panel' }, el('div', { class: 'f-bar adm-head' }, strip, btn('', { class: 'icon ghost adm-refresh', icon: 'refresh-cw', title: 'Refresh', onclick: async () => { try { await load(); const y = window.scrollY; view.style.minHeight = view.offsetHeight + 'px'; draw(); window.scrollTo(0, y); setTimeout(() => { view.style.minHeight = ''; }, 2500); } catch (e) { toast(e); } } }), el('div', { class: 'tsearch' }, icon('search', 18), find)), view,
    el('p', { class: 'muted adm-foot', text: `Saved documents are deleted after ${j.retention_days} days unless "Keep files" is on. Administrators always keep files. You cannot open other people's files from here.` })));
  draw();
}

// The button shown in the page header and sidebar: "Sign in" or the account.
// Header buttons: Sign in and Sign up for visitors, My account once signed in.
// A round picture for the signed-in person: their photo, or their initials when they have not added one.
export const displayName = (u) => (u && [u.first_name, u.last_name].filter(Boolean).join(' ')) || '';
export function avatar(u, size = 32) {
  const letters = ((u.first_name || '').slice(0, 1) + (u.last_name || '').slice(0, 1)) || (u.email || '?').slice(0, 1);
  return el('span', { class: 'avatar', style: { width: size + 'px', height: size + 'px', fontSize: Math.round(size * 0.4) + 'px' }, 'aria-hidden': 'true' }, u.avatar ? el('img', { src: u.avatar, alt: '' }) : document.createTextNode(letters.toUpperCase()));
}
// Lets the person place their photo inside the round frame: drag to move, slide to zoom. Only the small finished picture is ever sent.
async function squarePhoto(file) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new UserError('Please choose a JPG or PNG photo.');
  const img = await createImageBitmap(file).catch(() => { throw new UserError('That picture could not be opened. Please try another one.'); });
  const V = 260, base = Math.max(V / img.width, V / img.height); let zoom = 1, ox = 0, oy = 0;
  const cv = el('canvas', { class: 'crop-view', width: V * 2, height: V * 2, tabindex: '0', role: 'img', 'aria-label': 'Your picture. Drag it, or use the arrow keys, to choose the part to show.' });
  const clamp = () => { const w = img.width * base * zoom, h = img.height * base * zoom; ox = Math.min((w - V) / 2, Math.max(-(w - V) / 2, ox)); oy = Math.min((h - V) / 2, Math.max(-(h - V) / 2, oy)); };
  const paint = (c, size) => { const k = size / V, w = img.width * base * zoom * k, h = img.height * base * zoom * k, g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, size, size); g.imageSmoothingQuality = 'high'; g.drawImage(img, size / 2 - w / 2 + ox * k, size / 2 - h / 2 + oy * k, w, h); };
  const draw = () => { clamp(); paint(cv, V * 2); };
  let drag = null;
  cv.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, ox, oy }; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', (e) => { if (!drag) return; ox = drag.ox + (e.clientX - drag.x); oy = drag.oy + (e.clientY - drag.y); draw(); });
  ['pointerup', 'pointercancel'].forEach((ev) => cv.addEventListener(ev, () => { drag = null; }));
  cv.addEventListener('keydown', (e) => { const d = { ArrowLeft: [12, 0], ArrowRight: [-12, 0], ArrowUp: [0, 12], ArrowDown: [0, -12] }[e.key]; if (!d) return; e.preventDefault(); ox += d[0]; oy += d[1]; draw(); });
  const slider = el('input', { type: 'range', min: '1', max: '4', step: '0.01', value: '1', class: 'crop-zoom', 'aria-label': 'Zoom', oninput: () => { zoom = +slider.value; draw(); } });
  draw();
  const out = await modal('Position your picture', el('div', { class: 'crop-box' }, cv, el('div', { class: 'crop-row' }, icon('zoom-out', 18), slider, icon('zoom-in', 18)), el('p', { class: 'muted', text: 'Drag the picture to move it. Slide to zoom.' })),
    [{ label: 'Cancel' }, { label: 'Use this picture', primary: true, value: () => { const c = el('canvas', { width: 160, height: 160 }); paint(c, 160); return c.toDataURL('image/jpeg', 0.88); } }]);
  if (!out) throw new UserError('Picture not changed.');
  return out;
}
export function authButtons(cls = '') {
  const box = el('span', { class: 'auth-btns ' + cls });
  const draw = () => box.replaceChildren(...(auth.user ? [el('a', { class: 'btn ghost acct-btn', href: '#/account', title: 'My account' }, avatar(auth.user, 28), auth.user.first_name ? el('span', {}, document.createTextNode(auth.user.first_name)) : el('span', { text: 'My account' }))]
    : [el('a', { class: 'btn ghost signin-btn', href: '#/login' }, el('span', { text: 'Sign in' })), el('a', { class: 'btn signup-btn', href: '#/signup' }, el('span', { text: 'Sign up' }))]));
  draw(); window.addEventListener('pdfmoosie:auth', () => { if (box.isConnected) draw(); }); if (auth.ready) auth.ready.then(draw);
  return box;
}
export function accountLink(cls = '') {
  const a = el('a', { class: 'btn ghost acct-link ' + cls });
  const draw = () => { a.href = auth.user ? '#/account' : '#/login'; a.replaceChildren(auth.user ? avatar(auth.user, 26) : icon('user', 18), auth.user && displayName(auth.user) ? el('span', { class: 'acct-name' }, document.createTextNode(displayName(auth.user))) : el('span', { text: auth.user ? 'My account' : 'Sign in' })); };
  draw(); window.addEventListener('pdfmoosie:auth', () => { if (a.isConnected) draw(); });
  if (auth.ready) auth.ready.then(draw);
  return a;
}
