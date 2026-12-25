// The natural voice itself. It runs in the background, away from the screen, and only with files already kept on this device.
// The steps follow the sample code published with the model (MIT License, Copyright (c) 2025 Supertone Inc.).
const RATE = 44100, HOP = 3072, DIM = 144; let ort = null, S = null, idx = null, style = null;
// Phones refuse to set aside the 4 GB the engine asks for by default. It never needs more than a small part of that, so a smaller limit is asked for.
const Mem = WebAssembly.Memory; WebAssembly.Memory = function (o) { for (const max of [16384, 8192, 6144]) if (!o.maximum || o.maximum > max) try { return new Mem({ ...o, maximum: max }); } catch { /* try a smaller limit */ } return new Mem(o); }; WebAssembly.Memory.prototype = Mem.prototype;
const rng = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
async function start({ base, store }) {
  const cache = await caches.open(store), list = await (await cache.match(base + 'list.json')).json();
  const file = async (key) => { const [, size, parts] = list.files.find((f) => f[0] === key), out = new Uint8Array(size); let at = 0; for (const [name, n] of parts) { const r = await cache.match(base + name); if (!r) throw new Error('missing ' + name); const b = new Uint8Array(await r.arrayBuffer()); if (b.length !== n) throw new Error('short ' + name); out.set(b, at); at += n; } return out; };
  ort = await import(base + 'ort.wasm.min.js'); ort.env.wasm.numThreads = 1; ort.env.wasm.proxy = false; ort.env.logLevel = 'error'; ort.env.wasm.wasmPaths = { mjs: base + 'ort-wasm-simd-threaded.js' }; ort.env.wasm.wasmBinary = (await file('wasm')).buffer;
  S = {}; for (const k of ['ve', 'te', 'vo', 'dp']) S[k] = await ort.InferenceSession.create(await file(k), { executionProviders: ['wasm'], graphOptimizationLevel: 'all', enableCpuMemArena: false, enableMemPattern: false }); // one after another, so only one copy is ever in memory
  idx = new Int32Array((await file('idx')).buffer); style = (await file('style')).buffer; return true;
}
async function say({ text, lang, voice, steps, speed }) {
  const known = Array.from(text.normalize('NFKD')).filter((c) => (idx[c.codePointAt(0)] ?? -1) >= 0).join('').trim(); if (!/[\p{L}\p{N}]/u.test(known)) return { pcm: new Float32Array(RATE / 10), rate: RATE };
  const chars = Array.from(`<${lang}>${known}</${lang}>`), n = chars.length, T = (t, d, s) => new ort.Tensor(t, d, s), took = performance.now();
  const ids = T('int64', BigInt64Array.from(chars, (c) => BigInt(idx[c.codePointAt(0)] ?? -1)), [1, n]), mask = T('float32', new Float32Array(n).fill(1), [1, 1, n]);
  const ttl = T('float32', new Float32Array(style, 48 + voice * 51200, 12800).slice(), [1, 50, 256]), sdp = T('float32', new Float32Array(style, 48 + 512000 + voice * 512, 128).slice(), [1, 8, 16]);
  const secs = Math.min(40, Math.max(0.3, (await S.dp.run({ text_ids: ids, style_dp: sdp, text_mask: mask })).duration.data[0] / speed)), emb = (await S.te.run({ text_ids: ids, style_ttl: ttl, text_mask: mask })).text_emb;
  const len = Math.ceil((secs * RATE) / HOP), x = new Float32Array(DIM * len), r = rng(7); for (let i = 0; i < x.length; i++) x[i] = Math.sqrt(-2 * Math.log(Math.max(1e-4, r()))) * Math.cos(2 * Math.PI * r()); // always the same starting point, so a sentence always sounds the same
  let xt = T('float32', x, [1, DIM, len]); const lm = T('float32', new Float32Array(len).fill(1), [1, 1, len]), total = T('float32', Float32Array.of(steps), [1]);
  for (let i = 0; i < steps; i++) xt = (await S.ve.run({ noisy_latent: xt, text_emb: emb, style_ttl: ttl, latent_mask: lm, text_mask: mask, current_step: T('float32', Float32Array.of(i), [1]), total_step: total })).denoised_latent;
  const w = (await S.vo.run({ latent: xt })).wav_tts.data, pcm = w.slice(0, Math.min(w.length, Math.floor(secs * RATE)));
  // Same loudness for every sentence, no clicks at the ends.
  let sum = 0, top = 0; for (const v of pcm) { sum += v * v; const a = Math.abs(v); if (a > top) top = a; } if (!Number.isFinite(sum) || top < 1e-4) throw new Error('silent');
  const gain = Math.min(0.1 / Math.sqrt(sum / pcm.length), 0.92 / top, 6), fade = Math.min(400, pcm.length >> 2); for (let i = 0; i < pcm.length; i++) pcm[i] *= gain * Math.min(1, i / fade, (pcm.length - 1 - i) / fade);
  return { pcm, rate: RATE, load: (performance.now() - took) / 1000 / secs };
}
let line = Promise.resolve(); // one at a time
self.onmessage = ({ data: { id, op, arg } }) => { line = line.then(async () => { try { const out = op === 'start' ? await start(arg) : await say(arg); self.postMessage({ id, out }, out?.pcm ? [out.pcm.buffer] : []); } catch (e) { self.postMessage({ id, bad: String(e?.message || e) }); } }); };
