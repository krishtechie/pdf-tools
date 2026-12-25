// One checker for every field on the site: tools, windows, sign-in, account and Contact us. It runs when someone leaves a field and again when they
// press the main button. The message appears under the field, is read out by screen readers, and nothing goes ahead until it is put right.
// The server checks everything again by itself; this is only so people find out early and in plain words.
import { t } from './i18n.js';
let toast = () => {}, ranges = () => []; let n = 0; const shown = (c) => c.getClientRects().length > 0, SKIP = /^(file|checkbox|radio|range|color|submit|button|hidden|search|reset)$/;
export const EMAIL = /^[^\s@<>()[\]\\,;:"]+@(?:[\p{L}\p{N}](?:[\p{L}\p{N}-]*[\p{L}\p{N}])?\.)+[\p{L}]{2,}$/u;
// What is wrong with a field, or nothing. A field can add its own rule with `c.rule = (value) => message or ''` and its own words for "empty" with `c.need`.
export function problem(c) {
  if (c.disabled || c.readOnly || !shown(c)) return ''; const raw = c.value || '', v = c.type === 'password' ? raw : raw.trim(); if (SKIP.test(c.type)) return c.rule?.(v) || '';
  if (c.type === 'number') {
    const lo = c.min === '' ? null : +c.min, hi = c.max === '' ? null : +c.max, span = lo !== null && hi !== null ? `${t('Type a number from')} ${lo} ${t('to')} ${hi}.` : t('Type a number.');
    if (c.validity.badInput || (!v && (c.required || c.dataset.optional === undefined))) return span; if (v) { const x = +v; if (!Number.isFinite(x) || (lo !== null && x < lo) || (hi !== null && x > hi)) return span; if (c.inputMode === 'numeric' && !Number.isInteger(x)) return 'Type a whole number.'; } return c.rule?.(v) || ''; }
  if (!v) return c.required || c.need ? c.need || (c.type === 'email' ? 'Type your email address.' : c.type === 'password' ? 'Type your password.' : 'Fill this in.') : c.rule?.('') || '';
  if (c.type === 'email' && (v.length > 254 || !EMAIL.test(v))) return 'That email does not look right. It should look like name@example.com.';
  if (c.minLength > 0 && raw.length < c.minLength) return `${t('Use at least')} ${c.minLength} ${t('characters.')}`;
  if (c.dataset.pages !== undefined) { const pages = c.closest('.tool-body')?.pagesHere?.(); if (pages) try { ranges(v, pages); } catch (e) { return e.message; } }
  return c.rule?.(v) || '';
}
const hostOf = (c) => c.closest('.field') || c.closest('.check') || null;
export function clearProblem(c) { c.classList.remove('bad'); c.removeAttribute('aria-invalid'); const m = c.errorNote; if (m) { const d = (c.getAttribute('aria-describedby') || '').split(' ').filter((x) => x && x !== m.id).join(' '); d ? c.setAttribute('aria-describedby', d) : c.removeAttribute('aria-describedby'); m.remove(); c.errorNote = null; } }
export function showProblem(c, text) {
  const say = t(text), host = hostOf(c); if (c.errorNote?.isConnected && c.errorNote.textContent === say) return; clearProblem(c); c.classList.add('bad'); c.setAttribute('aria-invalid', 'true');
  if (!host) { toast(text); return; } const m = document.createElement('span'); m.className = 'field-error'; m.id = 'fe' + ++n; m.setAttribute('role', 'alert'); m.textContent = say; if (host.matches('.check')) host.after(m); else host.append(m); c.errorNote = m; c.setAttribute('aria-describedby', [c.getAttribute('aria-describedby'), m.id].filter(Boolean).join(' '));
}
// Checks everything inside `box`, marks what is wrong, puts the cursor in the first one, and says whether all is well.
export function checkAll(box) { let first = null; for (const c of box.querySelectorAll('input,textarea,select')) { const p = problem(c); if (p) { showProblem(c, p); first ||= c; } else if (c.errorNote) clearProblem(c); } if (first) { first.focus({ preventScroll: true }); (first.errorNote || first).scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); } return !first; }
export function watchFields(tools) {
  ({ toast, ranges } = tools); const isField = (c) => c?.matches?.('input,textarea,select');
  // Leaving a field checks it, an empty one too when it has to be filled in. The message waits until the finger or mouse button is up,
  // so nothing moves under a tap, and it stays away when the person is leaving for a link, another window or a way out of the form.
  let press = false, went = null; document.addEventListener('pointerdown', (e) => { press = true; went = e.target; }, true); for (const k of ['pointerup', 'pointercancel']) document.addEventListener(k, () => { press = false; }, true); document.addEventListener('keydown', () => { went = null; }, true);
  document.addEventListener('focusout', (e) => { const c = e.target; if (!isField(c) || !hostOf(c)) return; let tries = 0;
    const look = () => { if (!c.isConnected || document.activeElement === c) return; if (press && tries++ < 40) { setTimeout(look, 80); return; }
      if (!(c.value || '').trim() && (!document.hasFocus() || went?.closest?.('a,.btn:not(.primary),.linkbtn,[role=button],.gbtn') || !c.closest('.boxed,.acct-form,.modal'))) return;
      const p = problem(c); if (p) showProblem(c, p); else clearProblem(c); };
    setTimeout(look, 120); });
  const live = (e) => { const c = e.target; if (isField(c) && (c.errorNote || c.classList.contains('bad'))) { const p = problem(c); if (!p) clearProblem(c); else if (c.errorNote) showProblem(c, p); } }; document.addEventListener('input', live); document.addEventListener('change', live);
  const stop = (e, box) => { if (box && !checkAll(box)) { e.preventDefault(); e.stopImmediatePropagation(); } };
  document.addEventListener('click', (e) => { const b = e.target.closest?.('.btn.primary'); if (b && !b.disabled && b.type !== 'submit' && b.dataset.nocheck === undefined) stop(e, b.closest('.modal,form,.tool-body')); }, true);
  document.addEventListener('submit', (e) => stop(e, e.target), true);
}
