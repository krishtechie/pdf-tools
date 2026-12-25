// "Your trail": a light bit of fun that remembers which tools you have used and awards badges.
// Everything here stays in this browser. Nothing about it is sent anywhere.
const KEY = 'pdftools.trailmap'; // not 'pdftools.trail': that name holds the on/off setting
export const LEVELS = [[0, 'New on the trail'], [1, 'Explorer'], [5, 'Pathfinder'], [10, 'Trail guide'], [20, 'Wilderness expert'], [40, 'Full Moose']];
// Each badge: id, name, how to earn it, icon, and a test over the set of tool ids used.
export const BADGES = [
  ['first', 'First steps', 'Finish a job with any tool.', 'check', (s) => s.size >= 1],
  ['signed', 'Signed and sealed', 'Sign a PDF or fill in a form.', 'signature', (s) => s.has('sign') || s.has('forms')],
  ['tidy', 'Tidy pages', 'Use three of the Organize tools.', 'layout-grid', (s) => ['merge', 'split', 'organize', 'rotate', 'crop'].filter((x) => s.has(x)).length >= 3],
  ['keeper', 'Privacy keeper', 'Protect, redact or clean a PDF.', 'shield-check', (s) => ['protect', 'redact', 'metadata', 'unlock'].some((x) => s.has(x))],
  ['five', 'Pathfinder', 'Use five different tools.', 'layers', (s) => s.size >= 5],
  ['ten', 'Trail guide', 'Use ten different tools.', 'book-open', (s) => s.size >= 10],
  ['sealed', 'Red seal', 'Sign a PDF with a certificate.', 'shield-check', (s) => s.has('digital-sign')],
  ['all', 'Full Moose', 'Use forty different tools.', 'stamp', (s) => s.size >= 40],
].map(([id, name, hint, icon, test]) => ({ id, name, hint, icon, test }));

export function used() { try { const v = JSON.parse(localStorage.getItem(KEY) || '[]'); return new Set(Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []); } catch { return new Set(); } }
export function level(n) { let name = LEVELS[0][1], next = null; for (const [min, label] of LEVELS) { if (n >= min) name = label; else if (next === null) next = min; } return { name, next }; }
export function earned(set, total) { return BADGES.filter((b) => b.test(set, total)); }
// Records that a tool was used. Returns the badges this earned for the first time.
export function mark(id, total) {
  const set = used(); if (set.has(id)) return [];
  const before = new Set(earned(set, total).map((b) => b.id)); set.add(id);
  try { localStorage.setItem(KEY, JSON.stringify([...set])); } catch { /* storage unavailable */ }
  window.dispatchEvent(new CustomEvent('pdfmoosie:trail'));
  return earned(set, total).filter((b) => !before.has(b.id));
}
// Adds tools used on another device (from the signed-in account) to this one.
export function merge(ids) { const set = used(); let grew = false; for (const id of Array.isArray(ids) ? ids : []) if (typeof id === 'string' && id.length < 40 && !set.has(id)) { set.add(id); grew = true; }
  if (grew) { try { localStorage.setItem(KEY, JSON.stringify([...set])); } catch { /* storage unavailable */ } window.dispatchEvent(new CustomEvent('pdfmoosie:trail')); } }
export function reset() { try { localStorage.removeItem(KEY); } catch { /* storage unavailable */ } window.dispatchEvent(new CustomEvent('pdfmoosie:trail')); }
