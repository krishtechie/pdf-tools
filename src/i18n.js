// Languages. English is the source text; other languages are lookups from the English wording.
// Anything without a translation is shown in English, so a missing line never breaks a page.
const KEY = 'pdftools.lang';
export const LANGS = [['en', 'English'], ['fr', 'Français']];
const TABLES = { fr: true };
let cur = null; try { cur = localStorage.getItem(KEY); } catch { /* storage unavailable */ }
if (!TABLES[cur] && cur !== 'en') cur = TABLES[(navigator.language || 'en').slice(0, 2).toLowerCase()] ? (navigator.language || 'en').slice(0, 2).toLowerCase() : 'en';
if (cur === 'fr') TABLES.fr = (await import('./fr.js')).default; // only fetched by people who read French
document.documentElement.lang = cur;
export const lang = () => cur;
export function setLang(v) { try { localStorage.setItem(KEY, v); } catch { /* storage unavailable */ }
  // The page fades out, loads in the other language and fades in at the same place, without the launch screen (src/theme.js and the end of src/app.js).
  try { sessionStorage.setItem('pdfmoosie.quiet', String(Math.round(scrollY))); } catch { location.reload(); return; }
  document.documentElement.dataset.quiet = 'out'; setTimeout(() => location.reload(), window.PDFMoosieEase?.calm() ? 0 : 170); }
export const missing = new Set(); // English lines seen without a translation, for the test that checks coverage
export function t(s) {
  if (cur === 'en' || typeof s !== 'string') return s;
  const k = s.trim(); if (!k) return s;
  const T = TABLES[cur]; const hit = T.exact[k];
  if (hit !== undefined) return s.replace(k, hit);
  for (const [re, fn] of T.patterns) { const m = k.match(re); if (m) return s.replace(k, fn(...m.slice(1).map((x) => t(x)))); }
  if (/[A-Za-z]{3}/.test(k)) missing.add(k);
  return s;
}
if (cur !== 'en') window.__missing = missing;
