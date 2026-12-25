// Which holiday it is, by the date on the person's own device. Small on purpose: it is the only part of the decorations that is loaded all year.
// To see a day early, open the site with ?season=christmas, boxing, holidays, eve or newyear (?season=off goes back to the real date).
const LOOK = { christmas: [11, 25, 19], boxing: [11, 26, 12], holidays: [11, 28, 19], eve: [11, 31], newyear: [0, 1, 11] }, KEY = 'pdfmoosie.lookahead';
let ahead = ''; try { const q = new URLSearchParams(location.search).get('season'); if (q) { if (LOOK[q]) sessionStorage.setItem(KEY, q); else sessionStorage.removeItem(KEY); } ahead = sessionStorage.getItem(KEY) || ''; } catch { /* no page around, or storage unavailable */ }
export function when(d = null) {
  const real = new Date(); let x = d || real; if (!d && LOOK[ahead]) { const [m, day, h = real.getHours()] = LOOK[ahead]; x = new Date(real.getFullYear() + (m === 0 && real.getMonth() === 11 ? 1 : 0), m, day, h, real.getMinutes(), real.getSeconds()); }
  const m = x.getMonth(), day = x.getDate(), y = x.getFullYear(), make = (id, en, fr, more = {}) => ({ id, en, fr, key: id + day, hi: ['Happy holidays', 'Joyeuses fêtes'], ...more });
  if (m === 11 && day >= 15 && day <= 23) return make('christmas', 'Happy holidays from Moosie', 'Joyeuses fêtes de la part de Moosie');
  if (m === 11 && day === 24) return make('christmas', 'It\'s Christmas Eve. Cocoa first, then paperwork.', 'C\'est la veille de Noël. Un chocolat chaud, puis la paperasse.', { hi: ['Merry Christmas Eve', 'Joyeuse veille de Noël'] });
  if (m === 11 && day === 25) return make('christmas', 'Merry Christmas from Moosie', 'Joyeux Noël de la part de Moosie', { hi: ['Merry Christmas', 'Joyeux Noël'] });
  if (m === 11 && day === 26) return make('christmas', 'Happy Boxing Day. Leftovers and pond hockey.', 'Bon lendemain de Noël. Des restes et du hockey.', { hi: ['Happy Boxing Day', 'Bon lendemain de Noël'] });
  if (m === 11 && day >= 27 && day <= 30) return make('holidays', 'Happy holidays from Moosie', 'Joyeuses fêtes de la part de Moosie');
  if (m === 11 && day === 31) return make('newyear', `Goodbye ${y}, hello ${y + 1}`, `Au revoir ${y}, bonjour ${y + 1}`, { hi: [`Almost ${y + 1}`, `Bientôt ${y + 1}`], fire: true, year: y + 1, midnight: real.getTime() + new Date(y + 1, 0, 1).getTime() - x.getTime() });
  if (m === 0 && day <= 2) return make('newyear', day === 1 ? `Happy New Year ${y}! Time for a polar bear dip.` : `Happy New Year ${y} from Moosie`, day === 1 ? `Bonne année ${y}! C'est l'heure du bain polaire.` : `Bonne année ${y} de la part de Moosie`, { hi: ['Happy New Year', 'Bonne année'], fire: true, year: y, dip: day === 1 });
  return null;
}
