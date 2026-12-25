// Small moments: a soft wooden chime, a light buzz and falling maple leaves when a document is ready. Each can be turned off in Settings.
import { getSetting } from './core.js';
let ac = null, season = null; export const decorate = (m) => { season = m; }; // the holiday decorations, while they are up
const calm = () => window.PDFMoosieEase?.calm();
const audio = () => { if (!getSetting('sounds', true)) return null; try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); return ac; } catch { return null; } };
// Sound may only start after a tap, so it is made ready on the first one.
if (typeof document !== 'undefined') document.addEventListener('pointerdown', () => { audio(); }, { once: true, passive: true });
function wood(a, at, hz, loud) { for (const [m, g, d] of [[1, 1, 0.42], [3.93, 0.22, 0.09]]) { const o = a.createOscillator(), k = a.createGain(); o.frequency.value = hz * m; k.gain.setValueAtTime(0, at); k.gain.linearRampToValueAtTime(loud * g, at + 0.004); k.gain.exponentialRampToValueAtTime(0.0001, at + d); o.connect(k).connect(a.destination); o.start(at); o.stop(at + d + 0.03); } }
const play = (notes) => { const a = audio(); if (a && a.state !== 'closed') { const t = a.currentTime + 0.02; for (const [d, hz, v] of notes) wood(a, t + d, hz, v); } };
export const chime = () => play([[0, 293.66, 0.1], [0.13, 369.99, 0.11], [0.26, 440, 0.12], [0.44, 587.33, 0.13], ...(season?.now() ? season.BELLS.map(([d, h, v]) => [d + 0.5, h, v]) : [])]);
export const snap = () => { play([[0, 440, 0.08], [0.06, 660, 0.06]]); buzz(12); };
export const buzz = (p) => { if (getSetting('buzz', true)) try { navigator.vibrate?.(p); } catch { /* not offered here */ } };
export function leaves(n = 14) {
  if (calm() || !getSetting('sparkle', true) || !document.body.animate) return;
  for (let i = 0; i < n; i++) { const e = new Image(); e.src = (i % 3 && season?.falling()) || 'assets/brand/leaf.webp'; e.alt = ''; e.className = 'leaf-fall'; const x = innerWidth * (0.05 + 0.9 * Math.random()), s = 0.5 + 0.8 * Math.random(), w = 30 + 50 * Math.random(), k = [];
    for (let j = 0; j <= 8; j++) { const p = j / 8; k.push({ transform: `translate(${x + Math.sin(p * 7 + i) * w}px,${-40 + p * innerHeight * 0.9}px) rotate(${Math.sin(p * 6 + i) * 70}deg) scale(${s})`, opacity: p < 0.75 ? 1 : (1 - p) * 4 }); }
    document.body.append(e); e.animate(k, { duration: 2400 + 1500 * Math.random(), delay: 500 * Math.random(), easing: 'linear', fill: 'both' }).onfinish = () => e.remove(); setTimeout(() => e.remove(), 5000); }
}
// The finish: called once when a result appears.
export function finish(node) {
  chime(); buzz([10, 60, 18]); leaves(); if (!node || calm() || !getSetting('sparkle', true)) return;
  const m = new Image(); m.src = season?.now() ? season.MOOSE : 'assets/brand/moosie.webp'; m.alt = ''; m.className = 'done-moosie'; m.width = 170; m.height = 167; node.classList.add('has-moosie'); node.prepend(m);
}
// A small answer to the finger on the main buttons (Android; iPhones have their own way, see btn in core.js).
if (typeof document !== 'undefined') document.addEventListener('click', (e) => { if (e.isTrusted && e.target.closest?.('.btn.primary:not(:disabled)')) buzz(9); }, { capture: true, passive: true });
