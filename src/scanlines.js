// Turns what the text recognizer saw on a scanned page into lines that can be edited: junk from icons and logos is left out,
// and every line gets the font, weight, size and colour that look most like the ones in the picture.
const FAMILIES = ['Arimo', 'Tinos', 'Cousine'];
const alnum = (s) => (s.match(/[\p{L}\p{N}]/gu) || []).length;
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };
const hex = (c) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');

// Splits recognized lines at wide gaps (columns) and drops what is not really text.
export function cleanRuns(data) {
  const all = []; for (const b of data.blocks || []) for (const q of b.paragraphs || []) for (const l of q.lines || []) all.push({ box: l.bbox, words: (l.words || []).filter((w) => w.text.trim()) });
  const tallOf = (w) => w.bbox.y1 - w.bbox.y0, usual = median(all.flatMap((l) => l.words).filter((w) => w.confidence > 80 && alnum(w.text) > 2).map(tallOf)) || 0;
  const junk = (w) => !alnum(w.text) || (w.confidence < 65 && alnum(w.text) <= 2) || (usual && tallOf(w) > usual * 2.1 && w.confidence < 88);
  const runs = [];
  for (const l of all) {
    const gap = Math.max(1, Math.min(l.box.y1 - l.box.y0, usual ? usual * 1.6 : Infinity)) * 1.9; let run = [];
    const flush = () => {
      while (run.length && junk(run[0])) run.shift(); while (run.length && junk(run[run.length - 1])) run.pop(); if (!run.length) return;
      const str = run.map((w) => w.text).join(' '), sure = run.reduce((s, w) => s + w.confidence * w.text.length, 0) / run.reduce((s, w) => s + w.text.length, 0), n = alnum(str); const keep = n === 1 ? sure > 90 : n < 4 ? sure > 55 : sure > 22; if (keep) runs.push({ str, sure, words: run }); run = [];
    };
    for (const w of l.words) { if (run.length && w.bbox.x0 - run[run.length - 1].bbox.x1 > gap) { flush(); run = []; } run.push(w); } flush();
  }
  return runs;
}

const pad = document.createElement('canvas'), g = pad.getContext('2d', { willReadFrequently: true });
// The writing inside a box as shades from 0 (paper) to 1 (ink), with the paper and ink colours.
function inkOf(canvas, x, y, w, h, W, H) {
  pad.width = W; pad.height = H; g.imageSmoothingQuality = 'high'; g.drawImage(canvas, x, y, w, h, 0, 0, W, H); const d = g.getImageData(0, 0, W, H).data, bins = new Map();
  for (let i = 0; i < d.length; i += 4) { const k = (d[i] >> 4) << 8 | (d[i + 1] >> 4) << 4 | (d[i + 2] >> 4), b = bins.get(k) || [0, 0, 0, 0]; b[0] += d[i]; b[1] += d[i + 1]; b[2] += d[i + 2]; b[3]++; bins.set(k, b); }
  const top = [...bins.values()].reduce((a, b) => (b[3] > a[3] ? b : a)), bg = [top[0] / top[3], top[1] / top[3], top[2] / top[3]]; const far = new Float32Array(W * H); let max = 1;
  for (let i = 0; i < far.length; i++) { const o = i * 4; far[i] = Math.abs(d[o] - bg[0]) + Math.abs(d[o + 1] - bg[1]) + Math.abs(d[o + 2] - bg[2]); if (far[i] > max) max = far[i]; }
  const strong = [...far].sort((a, b) => b - a)[Math.min(far.length - 1, Math.floor(far.length * 0.02))] || max, fg = [0, 0, 0]; let n = 0;
  for (let i = 0; i < far.length; i++) { if (far[i] >= Math.max(strong, max * 0.8) - 1) { fg[0] += d[i * 4]; fg[1] += d[i * 4 + 1]; fg[2] += d[i * 4 + 2]; n++; } far[i] = Math.min(1, far[i] / strong); }
  return { ink: far, bg, fg: n ? fg.map((v) => v / n) : [17, 24, 39], contrast: max };
}
const alike = (a, b) => { let sa = 0, sb = 0; for (let i = 0; i < a.length; i++) { sa += a[i]; sb += b[i]; } sa /= a.length; sb /= b.length; let ab = 0, aa = 0, bb = 0; for (let i = 0; i < a.length; i++) { const x = a[i] - sa, y = b[i] - sb; ab += x * y; aa += x * x; bb += y * y; } return aa && bb ? ab / Math.sqrt(aa * bb) : 0; };

// A light blur, so a sharp drawn word can be compared fairly with a soft photographed one.
function soften(a, W, H, r) {
  if (!r) return a; const k = [Math.exp(-4 / (2 * r * r)), Math.exp(-1 / (2 * r * r)), 1], n = 2 * (k[0] + k[1]) + 1; let src = a;
  for (const [step, len, lines, jump] of [[1, W, H, W], [W, H, W, 1]]) { const out = new Float32Array(a.length); for (let l = 0; l < lines; l++) for (let i = 0; i < len; i++) { let v = 0; for (let d = -2; d <= 2; d++) { const q = Math.min(len - 1, Math.max(0, i + d)); v += src[l * jump + q * step] * k[2 - Math.abs(d)]; } out[l * jump + i * step] = v / n; } src = out; }
  return src;
}
// How thick the strokes are: ink divided by edge. It comes out the same for pale and for dark text.
function stroke(a, W, H) { let ink = 0, edge = 0; for (let y = 0; y < H - 1; y++) for (let x = 0; x < W - 1; x++) { const o = y * W + x; ink += a[o]; edge += Math.hypot(a[o + 1] - a[o], a[o + W] - a[o]); } return edge ? (2 * ink) / edge : 0; }
const rows = (a, W, H) => { const r = new Float32Array(H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) r[y] += a[y * W + x]; return r; };

// Draws the words in each candidate font at the size that fills the same width, finds the height where they sit, and scores how much they look like the picture.
function match(run, canvas) {
  const x0 = run.words[0].bbox.x0, x1 = run.words[run.words.length - 1].bbox.x1, y0 = Math.min(...run.words.map((w) => w.bbox.y0)) - 2, y1 = Math.max(...run.words.map((w) => w.bbox.y1)) + 2; const w = x1 - x0, h = y1 - y0;
  const k = Math.min(1, 40 / h, 900 / w), W = Math.max(4, Math.round(w * k)), H = Math.max(6, Math.round(h * k)); const seen = inkOf(canvas, x0, y0, w, h, W, H), look = rows(seen.ink, W, H), thick = stroke(seen.ink, W, H); const tries = [];
  for (const family of FAMILIES) for (const bold of [false, true]) {
    const font = (px) => `${bold ? 700 : 400} ${px}px "Doc ${family}", ${family}, sans-serif`; g.font = font(100); const m = g.measureText(run.str), up = m.actualBoundingBoxAscent, down = m.actualBoundingBoxDescent; const px = (100 * w) / Math.max(1, m.width), z = (px * k) / 100, tall = Math.ceil((up + down) * z) + 1;
    const HH = Math.max(H, tall); pad.width = W; pad.height = HH; g.fillStyle = '#000'; g.font = font(100); g.setTransform(z, 0, 0, z, 0, 0); g.fillText(run.str, 0, up); g.setTransform(1, 0, 0, 1, 0, 0);
    const d = g.getImageData(0, 0, W, HH).data, base = new Float32Array(W * HH); for (let i = 0; i < base.length; i++) base[i] = d[i * 4 + 3] / 255; const prof = rows(base, W, HH);
    let dy = 0, top = -2; for (let s = Math.min(0, H - tall) - 1; s <= Math.max(0, H - tall) + 1; s++) { const moved = new Float32Array(H); for (let y = 0; y < H; y++) moved[y] = prof[y - s] || 0; const c = alike(look, moved); if (c > top) { top = c; dy = s; } }
    const put = new Float32Array(W * H); for (let y = 0; y < H; y++) { const from = y - dy; if (from >= 0 && from < HH) put.set(base.subarray(from * W, from * W + W), y * W); }
    let score = -1, soft = 0; for (const r of [0, 0.6, 1, 1.5]) { const c = alike(seen.ink, soften(put, W, H, r)); if (c > score) { score = c; soft = r; } }
    const off = Math.log(thick / (stroke(soften(put, W, H, soft), W, H) || thick || 1));
    tries.push({ family, bold, px, off, score: score - 0.35 * Math.abs(off), line: y0 + (dy + up * z) / k });
  }
  return { x0, x1, y0, y1, w, h, seen, tries };
}

export async function linesFromScan(data, canvas, scale) {
  await Promise.all(FAMILIES.flatMap((f) => [400, 700].map((n) => document.fonts.load(`${n} 20px "Doc ${f}"`).catch(() => {}))));
  const got = cleanRuns(data).map((run) => ({ run, m: match(run, canvas) }));
  // Most pages use one family. A line only gets another one when it is clearly a better match.
  const votes = Object.fromEntries(FAMILIES.map((f) => [f, 0])); for (const { run, m } of got) for (const f of FAMILIES) votes[f] += Math.max(...m.tries.filter((t) => t.family === f).map((t) => t.score)) * Math.min(40, run.str.length);
  const main = FAMILIES.reduce((a, b) => (votes[b] > votes[a] ? b : a)); const worth = (t) => t.score + (t.family === main ? 0.07 : 0);
  const out = got.map(({ run, m }) => {
    const best = m.tries.reduce((a, b) => (worth(b) > worth(a) ? b : a)), pair = m.tries.filter((t) => t.family === best.family), plain = pair.find((t) => !t.bold), heavy = pair.find((t) => t.bold), pick = plain.off + heavy.off > -0.12 ? heavy : plain; // the weight goes by how thick the strokes are, halfway between the two
    return { x: m.x0 / scale, w: m.w / scale, y: pick.line / scale, fh: pick.px / scale, top: (m.y0 + 1) / scale, tall: (m.h - 2) / scale, str: run.str, sure: run.sure, family: pick.family, bold: pick.bold, italic: false, fg: hex(m.seen.fg), bg: hex(m.seen.bg), font: 'scan' };
  });
  // A misread word makes the width, and so the size, come out wrong. Text far bigger or smaller than its own height allows is brought back.
  for (const l of out) { const most = l.tall * 1.5, least = l.tall * 0.72; l.fh = Math.max(least, Math.min(most, l.fh)); }
  return out;
}
