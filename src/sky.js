// The sky behind the greeting on a phone's signed-in home. It follows the clock: cream morning, lake afternoon, dusk, then northern lights.
// One drawing holds every scene; the colours and which parts show come from body[data-sky] in the stylesheet.
const KEY = 'pdfmoosie.sky';
export const SKIES = [['auto', 'Follow the day'], ['morning', 'Morning'], ['afternoon', 'Lake'], ['evening', 'Dusk'], ['night', 'Northern lights'], ['plain', 'Plain navy']];
export function skyPick() { try { const v = localStorage.getItem(KEY); return SKIES.some(([id]) => id === v) ? v : 'auto'; } catch { return 'auto'; } }
export function setSkyPick(v) { try { if (v === 'auto') localStorage.removeItem(KEY); else localStorage.setItem(KEY, v); } catch { /* storage unavailable */ } }
export function skyNow(now = new Date()) { const pick = skyPick(); if (pick !== 'auto') return pick; const h = now.getHours(); return h >= 5 && h < 12 ? 'morning' : h >= 12 && h < 18 ? 'afternoon' : h >= 18 && h < 21 ? 'evening' : 'night'; }

const n = (v) => Math.round(v * 10) / 10;
const pine = (x, h) => { const k = (a) => n(h * a); return `M${n(x)} ${n(300 - h)}l${k(.2)} ${k(.4)}h${k(-.09)}l${k(.17)} ${k(.32)}h${k(-.1)}l${k(.18)} ${k(.3)}h${k(-.72)}l${k(.18)} ${k(-.3)}h${k(-.1)}l${k(.17)} ${k(-.32)}h${k(-.09)}z`; };
const row = (count, gap, from, low, a, b, step) => Array.from({ length: count }, (_, i) => pine(i * gap + from, low + (i * a % b) * step)).join('');
const stars = Array.from({ length: 30 }, (_, i) => `<circle cx="${(i * 97) % 415}" cy="${62 + (i * 41) % 110}" r="${i % 3 ? 0.9 : 1.5}"/>`).join('');

export function skyScene() {
  const box = document.createElement('div'); box.className = 'sky'; box.setAttribute('aria-hidden', 'true');
  // Static, bundled markup only.
  box.innerHTML = `<svg viewBox="0 0 415 300" preserveAspectRatio="xMidYMax slice"><defs><filter id="sky-soft" x="-20%" y="-60%" width="140%" height="220%"><feGaussianBlur stdDeviation="15"/></filter></defs>
<g class="sky-stars" fill="#fff" opacity=".65">${stars}</g>
<g class="sky-lights" filter="url(#sky-soft)" fill="none" stroke-width="28" opacity=".5"><path d="M-20 175C90 85 170 215 290 115S420 100 450 85" stroke="#36d6a0"/><path d="M-20 205C110 140 220 230 440 135" stroke="#4f7cf0"/></g>
<circle class="sky-sun" cx="356" cy="112" r="28"/><path class="sky-far" d="${row(13, 36, 6, 66, 37, 5, 12)}"/><path class="sky-near" d="${row(10, 50, -4, 44, 53, 4, 11)}"/></svg>`;
  return box;
}
