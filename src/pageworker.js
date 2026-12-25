// Runs the page finding and cleaning away from the screen, so the camera picture and the buttons never stutter.
import { greyOf, findPage, sharpen, shapeOf, flatten, tidy } from './pagefind.js';
export function work(m) {
  const img = m.img;
  if (m.op === 'find') { const r = findPage(greyOf(img), m.want); return r && { quad: r.quad.map((p) => [p[0] / img.width, p[1] / img.height]), score: r.score }; }
  if (m.op === 'sharpen') { const q = sharpen(greyOf(img), m.quad.map((p) => [p[0] * img.width, p[1] * img.height])); return q.map((p) => [Math.max(0, Math.min(1, p[0] / img.width)), Math.max(0, Math.min(1, p[1] / img.height))]); }
  const q = m.quad.map((p) => [p[0] * img.width, p[1] * img.height]), s = shapeOf(q, img.width, img.height), wide = Math.max(Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]), Math.hypot(q[2][0] - q[3][0], q[2][1] - q[3][1]));
  let w = wide, h = wide * s.ratio; const k = Math.min(1, m.max / Math.max(w, h)); w = Math.max(8, Math.round(w * k)); h = Math.max(8, Math.round(h * k));
  return { img: tidy(flatten(img, q, w, h), m.look), name: s.name };
}
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) self.onmessage = (e) => { let out = null, bad = ''; try { out = work(e.data); } catch (x) { bad = String(x?.message || x); } const img = out?.img; self.postMessage({ id: e.data.id, out, bad }, img ? [img.data.buffer] : []); };
