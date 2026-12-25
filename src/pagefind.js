// Finding a sheet of paper in a photo, flattening it and cleaning it up. Written for PDFMoosie: plain arithmetic on pixels, nothing is sent anywhere.
// All corner lists are [[x, y] top left, top right, bottom right, bottom left].

export function greyOf(img) { // ImageData-like {data, width, height} -> one byte per pixel
  const { data, width: w, height: h } = img, g = new Uint8Array(w * h); for (let i = 0, j = 0; j < g.length; i += 4, j++) g[j] = (data[i] * 77 + data[i + 1] * 150 + data[i + 2] * 29) >> 8; return { d: g, w, h };
}
function blur(g) { // 5 wide in each direction, twice as gentle as a box
  const { w, h } = g, t = new Float32Array(w * h), o = new Float32Array(w * h), K = [1, 4, 6, 4, 1];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0; for (let k = -2; k <= 2; k++) s += g.d[y * w + Math.max(0, Math.min(w - 1, x + k))] * K[k + 2]; t[y * w + x] = s / 16; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0; for (let k = -2; k <= 2; k++) s += t[Math.max(0, Math.min(h - 1, y + k)) * w + x] * K[k + 2]; o[y * w + x] = s / 16; }
  return o;
}
function edges(b, w, h) {
  const mag = new Float32Array(w * h), ang = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x;
    const gx = b[i - w + 1] + 2 * b[i + 1] + b[i + w + 1] - b[i - w - 1] - 2 * b[i - 1] - b[i + w - 1], gy = b[i + w - 1] + 2 * b[i + w] + b[i + w + 1] - b[i - w - 1] - 2 * b[i - w] - b[i - w + 1];
    mag[i] = Math.hypot(gx, gy) / 8; ang[i] = Math.atan2(gy, gx); }
  return { mag, ang };
}
const cross = (l, m) => { const d = l.c * m.s - m.c * l.s; return Math.abs(d) < 1e-6 ? null : [(l.r * m.s - m.r * l.s) / d, (l.c * m.r - m.c * l.r) / d]; };
export const areaOf = (q) => Math.abs(q.reduce((s, p, i) => { const n = q[(i + 1) % 4]; return s + p[0] * n[1] - n[0] * p[1]; }, 0)) / 2;
export function inOrder(q) { // clockwise, starting at the corner nearest the top left
  const cx = q.reduce((s, p) => s + p[0], 0) / 4, cy = q.reduce((s, p) => s + p[1], 0) / 4, s = [...q].sort((a, b) => Math.atan2(a[1] - cy, a[0] - cx) - Math.atan2(b[1] - cy, b[0] - cx));
  let k = 0; for (let i = 1; i < 4; i++) if (s[i][0] + s[i][1] < s[k][0] + s[k][1]) k = i; return [0, 1, 2, 3].map((i) => s[(k + i) % 4]);
}
export function convex(q) { let sign = 0; for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4], c = q[(i + 2) % 4], z = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]); if (!z || (sign && Math.sign(z) !== sign)) return false; sign = Math.sign(z); } return true; }

// Looks for the sheet in a small copy of the picture (about 260 pixels on the long side). Returns { quad, score } or null.
export function findPage(grey, want = '') { // want 'card': an ID card is expected, so its shape is preferred
  const { w, h } = grey, b = blur(grey), { mag, ang } = edges(b, w, h);
  const hist = new Uint32Array(256); for (let i = 0; i < mag.length; i++) hist[Math.min(255, mag[i] | 0)]++;
  let n = 0, thr = 255; while (thr > 3 && n < mag.length * 0.09) n += hist[thr--]; thr = Math.max(4, thr);
  const A = 180, R = Math.ceil(Math.hypot(w, h)), votes = new Float32Array(A * (2 * R + 1)), C = new Float32Array(A), S = new Float32Array(A);
  for (let a = 0; a < A; a++) { C[a] = Math.cos(a * Math.PI / A); S[a] = Math.sin(a * Math.PI / A); }
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x, m = mag[i]; if (m < thr) continue;
    const dx = Math.abs(Math.cos(ang[i])) > 0.7 ? 1 : 0; if (dx ? mag[i - 1] > m || mag[i + 1] > m : mag[i - w] > m || mag[i + w] > m) continue; // keep the ridge only
    const a0 = Math.round((ang[i] < 0 ? ang[i] + Math.PI : ang[i]) * A / Math.PI), v = Math.min(m, 40) + 12;
    for (let k = -4; k <= 4; k++) { const a = ((a0 + k) % A + A) % A; votes[a * (2 * R + 1) + Math.round(x * C[a] + y * S[a]) + R] += v * (1 - Math.abs(k) / 7); } }
  const lines = [], W = 2 * R + 1;
  for (let k = 0; k < 26; k++) { let best = 0, at = -1; for (let i = 0; i < votes.length; i++) if (votes[i] > best) { best = votes[i]; at = i; } if (at < 0 || (lines.length && best < lines[0].v * 0.12)) break;
    const a = Math.floor(at / W), r = at % W - R; lines.push({ a, r, c: C[a], s: S[a], v: best });
    for (let da = -7; da <= 7; da++) { let aa = a + da, rr = r; if (aa < 0) { aa += A; rr = -r; } else if (aa >= A) { aa -= A; rr = -r; } for (let dr = -5; dr <= 5; dr++) { const q = rr + dr + R; if (q >= 0 && q < W) votes[aa * W + q] = 0; } } }
  // How much of the straight line from p to q is a real edge running the same way.
  const support = (p, q) => { const L = Math.hypot(q[0] - p[0], q[1] - p[1]), N = Math.max(12, Math.min(48, L / 4 | 0)), dir = Math.atan2(q[1] - p[1], q[0] - p[0]); let ok = 0, seen = 0;
    for (let k = 1; k < N; k++) { const x = p[0] + (q[0] - p[0]) * k / N, y = p[1] + (q[1] - p[1]) * k / N; if (x < 2 || y < 2 || x > w - 3 || y > h - 3) { continue; } seen++; let hit = 0;
      const nx = -Math.sin(dir), ny = Math.cos(dir); for (let d = -2; d <= 2 && !hit; d++) { const i = Math.round(y + ny * d) * w + Math.round(x + nx * d); if (mag[i] >= thr * 0.6 && Math.abs(Math.sin(ang[i] - dir)) > 0.86) hit = 1; } ok += hit; }
    return seen < N * 0.5 ? 0.35 : ok / seen; };
  const pairs = []; const diff = (a, b2) => { const d = Math.abs(a - b2); return Math.min(d, A - d); };
  for (let i = 0; i < lines.length; i++) for (let j = i + 1; j < lines.length; j++) { const l = lines[i], m = lines[j]; if (diff(l.a, m.a) > 28) continue;
    const mid = [w / 2, h / 2], dl = l.r - (mid[0] * l.c + mid[1] * l.s), dm = (Math.abs(l.a - m.a) > 90 ? -1 : 1) * (m.r - (mid[0] * m.c + mid[1] * m.s)); if (Math.abs(dl - dm) < Math.min(w, h) * 0.2) continue; pairs.push([l, m]); }
  let best = null; const good = [], pad = Math.max(w, h) * 0.03;
  for (let i = 0; i < pairs.length; i++) for (let j = i + 1; j < pairs.length; j++) { const [a, c] = pairs[i], [d, e] = pairs[j]; if (diff(a.a, d.a) < 50 || diff(c.a, e.a) < 50) continue;
    const q0 = [cross(a, d), cross(a, e), cross(c, e), cross(c, d)]; if (q0.some((p) => !p || p[0] < -pad || p[1] < -pad || p[0] > w + pad || p[1] > h + pad)) continue;
    const q = inOrder(q0), ar = areaOf(q) / (w * h); if (ar < 0.1 || !convex(q)) continue;
    const sides = [0, 1, 2, 3].map((k) => Math.hypot(q[(k + 1) % 4][0] - q[k][0], q[(k + 1) % 4][1] - q[k][1])); if (Math.min(...sides) < Math.min(w, h) * 0.18 || Math.max(sides[0], sides[2]) > 2.4 * Math.min(sides[0], sides[2]) || Math.max(sides[1], sides[3]) > 2.4 * Math.min(sides[1], sides[3])) continue;
    const su = [0, 1, 2, 3].map((k) => support(q[k], q[(k + 1) % 4])), low = Math.min(...su), avg = (su[0] + su[1] + su[2] + su[3]) / 4; if (low < 0.3 || avg < 0.55) continue;
    // The sheet is a step in brightness all the way round: inside and outside of each side differ the same way.
    let step = 0, same = 0; for (let k = 0; k < 4; k++) { const p = q[k], r = q[(k + 1) % 4], cx = (q[0][0] + q[2][0]) / 2, cy = (q[0][1] + q[2][1]) / 2; let s = 0, m = 0;
      for (let u = 1; u < 10; u++) { const x = p[0] + (r[0] - p[0]) * u / 10, y = p[1] + (r[1] - p[1]) * u / 10, L = Math.hypot(cx - x, cy - y) || 1, at = (d2) => { const X = Math.round(x + (cx - x) / L * d2), Y = Math.round(y + (cy - y) / L * d2); return X < 0 || Y < 0 || X >= w || Y >= h ? null : b[Y * w + X]; }, A1 = at(5), B1 = at(-5); if (A1 != null && B1 != null) { s += A1 - B1; m++; } }
      if (m) { s /= m; step += Math.min(40, Math.abs(s)); same += Math.sign(s) * (Math.abs(s) > 3); } }
    const score = (want === 'card' && shapeOf(q, w, h).name === 'card' ? 1.5 : 1) * (avg * 0.65 + low * 0.35) * (0.55 + 0.45 * Math.sqrt(ar)) * (0.8 + 0.2 * Math.abs(same) / 4) * (0.85 + 0.15 * Math.min(1, step / 80));
    const hit = { quad: q, score, low, avg, sides: [a, c, d, e], ar }; if (low > 0.72 && avg > 0.85) good.push(hit);
    if (!best || score > best.score) best = hit; }
  // A coloured band or a photo box on a card also makes a neat rectangle inside it. If what was found is not the shape of any paper or card,
  // but a larger rectangle sharing two of its sides is, that one is the sheet.
  const known = (g) => shapeOf(g.quad, w, h).name; if (best && !known(best)) { const out = good.filter((g) => g.ar > best.ar * 1.04 && g.ar < best.ar * 2.6 && g.sides.filter((l) => best.sides.includes(l)).length >= 2 && known(g)).sort((x, y) => y.score * y.low - x.score * x.low)[0]; if (out) best = out; }
  return best && best.score > 0.5 ? { quad: best.quad, score: Math.min(1, best.score) } : null;
}
// Moves each side onto the exact edge in a larger copy (about 1000 pixels), then meets the sides again at the corners.
export const sharpen = (grey, quad) => settle(grey, settle(grey, quad, 40), 125);
function settle(grey, quad, part) {
  const { w, h } = grey, b = blur(grey), at = (x, y) => b[Math.max(0, Math.min(h - 1, Math.round(y))) * w + Math.max(0, Math.min(w - 1, Math.round(x)))], reach = Math.max(6, Math.round(Math.max(w, h) / part)), sides = [];
  for (let k = 0; k < 4; k++) { const p = quad[k], q = quad[(k + 1) % 4], L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, nx = -(q[1] - p[1]) / L, ny = (q[0] - p[0]) / L; let pts = [];
    for (let u = 3; u <= 57; u++) { const x = p[0] + (q[0] - p[0]) * u / 60, y = p[1] + (q[1] - p[1]) * u / 60; let top = 0, off = 0; for (let d = -reach; d <= reach; d++) { const g = Math.abs(at(x + nx * (d + 2), y + ny * (d + 2)) - at(x + nx * (d - 2), y + ny * (d - 2))) * (1 - Math.abs(d) / reach * 0.35); if (g > top) { top = g; off = d; } } if (top > 5) pts.push([u / 60, off]); }
    let m = 0, c = 0; if (pts.length > 14) for (let round = 0; round < 4; round++) { const N = pts.length, sx = pts.reduce((s, v) => s + v[0], 0), sy = pts.reduce((s, v) => s + v[1], 0), sxx = pts.reduce((s, v) => s + v[0] * v[0], 0), sxy = pts.reduce((s, v) => s + v[0] * v[1], 0), D = N * sxx - sx * sx; if (Math.abs(D) < 1e-9) break; m = (N * sxy - sx * sy) / D; c = (sy - m * sx) / N;
      const res = pts.map((v) => Math.abs(v[1] - m * v[0] - c)), cut = Math.max(1, [...res].sort((x, y) => x - y)[Math.floor(N * 0.7)]); const next = pts.filter((_, i) => res[i] <= cut); if (next.length < 12) break; pts = next; }
    if (Math.abs(c) > reach || Math.abs(m + c) > reach) m = c = 0; const P = [p[0] + nx * c, p[1] + ny * c], Q = [q[0] + nx * (m + c), q[1] + ny * (m + c)], l = Math.hypot(Q[0] - P[0], Q[1] - P[1]) || 1, C = -(Q[1] - P[1]) / l, S = (Q[0] - P[0]) / l; sides.push({ c: C, s: S, r: P[0] * C + P[1] * S }); }
  const out = [0, 1, 2, 3].map((k) => cross(sides[(k + 3) % 4], sides[k]) || quad[k]); return out.every((p, i) => Math.hypot(p[0] - quad[i][0], p[1] - quad[i][1]) < reach * 3) && convex(out) ? out : quad;
}
// True height divided by width of the sheet, worked out from how the photo leans (after Zhang and He's whiteboard method), then snapped to a real paper size when it is close.
export const PAPER = [[11 / 8.5, 'letter'], [297 / 210, 'a4'], [14 / 8.5, 'legal'], [85.6 / 53.98, 'card']];
export function shapeOf(q, W, H, snap = true) {
  const u = W / 2, v = H / 2, [a, b, d, c] = q.map((p) => [p[0] - u, p[1] - v, 1]); // a tl, b tr, c bl, d br
  const X = (p, r) => [p[1] * r[2] - p[2] * r[1], p[2] * r[0] - p[0] * r[2], p[0] * r[1] - p[1] * r[0]], dot = (p, r) => p[0] * r[0] + p[1] * r[1] + p[2] * r[2];
  const flat = (Math.hypot(q[3][0] - q[0][0], q[3][1] - q[0][1]) + Math.hypot(q[2][0] - q[1][0], q[2][1] - q[1][1])) / (Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]) + Math.hypot(q[2][0] - q[3][0], q[2][1] - q[3][1]));
  const k2 = dot(X(a, d), c) / dot(X(b, d), c), k3 = dot(X(a, d), b) / dot(X(c, d), b), n2 = b.map((x, i) => k2 * x - a[i]), n3 = c.map((x, i) => k3 * x - a[i]); let r = flat;
  if (Math.abs(n2[2]) > 0.02 && Math.abs(n3[2]) > 0.02) { const f2 = -(n2[0] * n3[0] + n2[1] * n3[1]) / (n2[2] * n3[2]); if (f2 > (Math.max(W, H) * 0.4) ** 2 && f2 < (Math.max(W, H) * 4) ** 2) r = Math.sqrt((n3[0] ** 2 / f2 + n3[1] ** 2 / f2 + n3[2] ** 2) / (n2[0] ** 2 / f2 + n2[1] ** 2 / f2 + n2[2] ** 2)); }
  else { const f2 = (Math.max(W, H) * 0.85) ** 2; r = Math.sqrt((n3[0] ** 2 / f2 + n3[1] ** 2 / f2 + n3[2] ** 2) / (n2[0] ** 2 / f2 + n2[1] ** 2 / f2 + n2[2] ** 2)); }
  if (!(r > 0.2 && r < 5)) r = flat; let name = ''; if (snap) { const tall = r >= 1 ? r : 1 / r; let gap = 0.045; for (const [p, n] of PAPER) if (Math.abs(tall / p - 1) < gap) { gap = Math.abs(tall / p - 1); name = n; r = r >= 1 ? p : 1 / p; } }
  return { ratio: r, name };
}
// The picture inside the four corners, laid flat as w by h pixels.
export function flatten(img, q, w, h) {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q, dx1 = x1 - x2, dx2 = x3 - x2, sx = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, sy = y0 - y1 + y2 - y3, det = dx1 * dy2 - dx2 * dy1, g = (sx * dy2 - dx2 * sy) / det, k = (dx1 * sy - sx * dy1) / det;
  const a = x1 - x0 + g * x1, b = x3 - x0 + k * x3, d = y1 - y0 + g * y1, e = y3 - y0 + k * y3, src = img.data, W = img.width, H = img.height, out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0, o = 0; y < h; y++) { const v = (y + 0.5) / h; for (let x = 0; x < w; x++, o += 4) { const u = (x + 0.5) / w, z = g * u + k * v + 1; let X = (a * u + b * v + x0) / z - 0.5, Y = (d * u + e * v + y0) / z - 0.5;
    X = X < 0 ? 0 : X > W - 1.001 ? W - 1.001 : X; Y = Y < 0 ? 0 : Y > H - 1.001 ? H - 1.001 : Y; const xi = X | 0, yi = Y | 0, fx = X - xi, fy = Y - yi, i = (yi * W + xi) * 4, j = i + W * 4, p = (1 - fx) * (1 - fy), r = fx * (1 - fy), s = (1 - fx) * fy, t = fx * fy;
    out[o] = src[i] * p + src[i + 4] * r + src[j] * s + src[j + 4] * t; out[o + 1] = src[i + 1] * p + src[i + 5] * r + src[j + 1] * s + src[j + 5] * t; out[o + 2] = src[i + 2] * p + src[i + 6] * r + src[j + 2] * s + src[j + 6] * t; out[o + 3] = 255; } }
  return { data: out, width: w, height: h };
}
// Evens out the light so paper is white and shadows go. look: 'clean' (colour), 'grey', 'bw' or 'photo' (left alone).
export function tidy(img, look) {
  if (look === 'photo') return img; const { data, width: w, height: h } = img, step = Math.max(6, Math.round(Math.max(w, h) / 120)), gw = Math.ceil(w / step), gh = Math.ceil(h / step), bg = [0, 1, 2].map(() => new Float32Array(gw * gh)), hist = new Uint16Array(256);
  for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) for (let c = 0; c < 3; c++) { hist.fill(0); let n = 0; for (let y = gy * step; y < Math.min(h, (gy + 1) * step); y++) for (let x = gx * step; x < Math.min(w, (gx + 1) * step); x += 2) { hist[data[(y * w + x) * 4 + c]]++; n++; } let left = n * 0.12, v = 255; while (v > 0 && left > 0) left -= hist[v--]; bg[c][gy * gw + gx] = v; }
  const near = (src, rad, fn) => { const o = new Float32Array(src.length); for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { const list = []; for (let j = -rad; j <= rad; j++) for (let i = -rad; i <= rad; i++) { const X = x + i, Y = y + j; if (X >= 0 && Y >= 0 && X < gw && Y < gh) list.push(src[Y * gw + X]); } o[y * gw + x] = fn(list); } return o; };
  const mean = (l) => l.reduce((s, v) => s + v, 0) / l.length, most = (l) => { let m = 0; for (const v of l) if (v > m) m = v; return m; }, least = (l) => { let m = 255; for (const v of l) if (v < m) m = v; return m; }; const maps = bg.map((m) => { const all = [...m].sort((p, q) => q - p), top = all[Math.floor(all.length * 0.15)] || 200; return near(near(near(m, 3, most), 3, least), 1, mean).map((v) => Math.max(v, top * 0.5, 24)); }); // words and lines are filled in, shadows keep their exact edge
  const out = new Uint8ClampedArray(data.length), curve = new Uint8ClampedArray(1024), black = look === 'clean' ? 34 : 44, white = look === 'clean' ? 236 : 228;
  for (let i = 0; i < 1024; i++) { const v = i / 1023 * 255 * 1.02; let z = Math.max(0, Math.min(1, (v - black) / (white - black))); if (look === 'bw') { z = Math.max(0, Math.min(1, (v - 128) / 62)); } else z = z * z * (3 - 2 * z) * 0.35 + z * 0.65; curve[i] = z * 255; }
  for (let y = 0; y < h; y++) { const gy = Math.max(0, Math.min(gh - 1.001, (y + 0.5) / step - 0.5)), y0 = gy | 0, fy = gy - y0, y1 = Math.min(gh - 1, y0 + 1);
    for (let x = 0; x < w; x++) { const gx = Math.max(0, Math.min(gw - 1.001, (x + 0.5) / step - 0.5)), x0 = gx | 0, fx = gx - x0, x1 = Math.min(gw - 1, x0 + 1), i = (y * w + x) * 4; let r = 0;
      const v = [0, 0, 0]; for (let c = 0; c < 3; c++) { const m = maps[c], b = (m[y0 * gw + x0] * (1 - fx) + m[y0 * gw + x1] * fx) * (1 - fy) + (m[y1 * gw + x0] * (1 - fx) + m[y1 * gw + x1] * fx) * fy; v[c] = Math.min(1023, data[i + c] * 1023 / b); }
      if (look === 'clean') { out[i] = curve[v[0] | 0]; out[i + 1] = curve[v[1] | 0]; out[i + 2] = curve[v[2] | 0]; } else { r = curve[(v[0] * 0.3 + v[1] * 0.59 + v[2] * 0.11) | 0]; out[i] = out[i + 1] = out[i + 2] = r; } out[i + 3] = 255; } }
  return { data: out, width: w, height: h };
}
