// Natural voices for listening: one download the person asks for, kept on their device, and nothing they read ever leaves it.
import { UserError } from './core.js';
const BASE = new URL('/voice/2/', location.origin).href, STORE = 'pm-voice-2', TRY = 'pdfmoosie.voicetry';
export const SIZE = 111; // MB
export const VOICES = [['maple', 'Maple', 0], ['willow', 'Willow', 2], ['cedar', 'Cedar', 5], ['birch', 'Birch', 7]];
const keep = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* storage unavailable */ } }, kept = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
// Needs a browser from about 2023 on, and a device with enough memory.
const SIMD = Uint8Array.of(0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11);
export const canUse = () => { try { return 'caches' in window && !!crypto.subtle && !!window.AudioContext && WebAssembly.validate(SIMD) && !(navigator.deviceMemory && navigator.deviceMemory < 3); } catch { return false; } };
// If the page was closed by the phone while the voice was starting, it is not started by itself again.
export const failedBefore = () => kept(TRY) === '1', forgive = () => keep(TRY, null);
export async function ready() { try { if (!canUse()) return false; const c = await caches.open(STORE), l = await c.match(BASE + 'list.json'); if (!l) return false; const list = await l.json(), have = new Set((await c.keys()).map((r) => r.url)); return list.files.every((f) => f[2].every((p) => have.has(BASE + p[0]))); } catch { return false; } }
export const remove = () => caches.delete(STORE);
export const started = async () => { try { return 'caches' in window && await caches.has(STORE); } catch { return false; } }; // some or all of it is on this device
const hex = (b) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('');
// Pieces already here are kept, so a dropped connection carries on where it stopped. Every piece is checked before it is used.
export async function install(onProgress, signal) {
  const cache = await caches.open(STORE); let res; try { res = await fetch(BASE + 'list.json', { cache: 'no-cache', signal }); } catch (e) { if (signal?.aborted) throw e; } if (!res?.ok) throw new UserError('The voices could not be downloaded. Check your connection and try again.');
  const text = await res.text(), list = JSON.parse(text), parts = list.files.flatMap((f) => f[2]), free = await navigator.storage?.estimate?.().catch(() => null); if (free?.quota && free.quota - free.usage < list.total * 1.2) throw new UserError('There is not enough free space on this device for the voices.');
  navigator.storage?.persist?.().catch(() => {}); let done = 0; const live = new Map(), tell = () => onProgress?.(Math.min(1, (done + [...live.values()].reduce((a, b) => a + b, 0)) / list.total));
  const one = async ([name, size, sum]) => {
    if (await cache.match(BASE + name)) { done += size; tell(); return; }
    for (let go = 0; go < 4; go++) { if (signal?.aborted) throw new DOMException('stopped', 'AbortError'); if (go) await new Promise((ok) => setTimeout(ok, 800 * go * go)); const stop = new AbortController(), off = () => stop.abort(); signal?.addEventListener('abort', off); let quiet = 0; const watch = () => { clearTimeout(quiet); quiet = setTimeout(off, 30000); };
      try { watch(); const r = await fetch(BASE + name + (go ? '?again=' + go : ''), { signal: stop.signal, cache: go ? 'reload' : 'default' }); if (!r.ok) continue; const reader = r.body.getReader(), buf = new Uint8Array(size); let at = 0; for (;;) { const { done: end, value } = await reader.read(); if (end) break; watch(); if (at + value.length > size) { at = -1; break; } buf.set(value, at); at += value.length; live.set(name, at); tell(); }
        if (at !== size || hex(await crypto.subtle.digest('SHA-256', buf)) !== sum) continue; await cache.put(BASE + name, new Response(buf, { headers: { 'Content-Type': 'application/octet-stream', 'Content-Length': String(size) } })); done += size; live.delete(name); tell(); return; }
      catch (e) { if (e?.name === 'QuotaExceededError') throw new UserError('There is not enough free space on this device for the voices.'); } finally { clearTimeout(quiet); signal?.removeEventListener('abort', off); live.delete(name); } }
    throw new UserError('The voices could not be downloaded. Check your connection and try again.'); };
  let next = 0; await Promise.all([0, 1, 2].map(async () => { while (next < parts.length) await one(parts[next++]); }));
  for (const f of ['ort.wasm.min.js', 'ort-wasm-simd-threaded.js']) { const r = await fetch(BASE + f, { signal }); if (!r.ok) throw new UserError('The voices could not be downloaded. Check your connection and try again.'); await cache.put(BASE + f, r); }
  await cache.put(BASE + 'list.json', new Response(text, { headers: { 'Content-Type': 'application/json' } })); // last, so it only counts as ready when everything is here
}
// Starts the voice. `say` gives back the sound for one sentence.
export function engine() {
  let w = new Worker(new URL('./voiceworker.js', import.meta.url), { type: 'module' }), n = 0, good = false; const waiting = new Map(), ask = (op, arg) => new Promise((ok, no) => { if (!w) return no(new Error('closed')); const id = ++n; waiting.set(id, [ok, no]); w.postMessage({ id, op, arg }); });
  w.onmessage = ({ data }) => { const x = waiting.get(data.id); waiting.delete(data.id); data.bad ? x?.[1](new Error(data.bad)) : x?.[0](data.out); }; const end = (e) => { for (const x of waiting.values()) x[1](new Error(e)); waiting.clear(); w?.terminate(); w = null; }; w.onerror = (e) => { e.preventDefault?.(); end(e.message || 'the voice stopped'); };
  keep(TRY, '1'); const began = ask('start', { base: BASE, store: STORE }).catch((e) => { keep(TRY, null); end('closed'); throw e; }); began.catch(() => {});
  return { get closed() { return !w; }, close() { if (!good) keep(TRY, null); end('closed'); }, async say(o) { await began; const out = await ask('say', o); if (!good) { good = true; keep(TRY, null); } return out; } };
}
// Text the way a person would read it out.
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'], MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
// French numbers are written out in words first: the voice reads the words correctly, but often stumbles on figures.
const U = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize', 'dix-sept', 'dix-huit', 'dix-neuf'], D = ['', '', 'vingt', 'trente', 'quarante', 'cinquante', 'soixante'];
export function enLettres(n) {
  const small = (x, end = true) => { if (x < 20) return U[x]; if (x < 70) { const d = Math.floor(x / 10), u = x % 10; return D[d] + (u === 1 ? ' et un' : u ? '-' + U[u] : ''); } if (x < 80) return x === 71 ? 'soixante et onze' : 'soixante-' + U[x - 60]; return x === 80 ? 'quatre-vingt' + (end ? 's' : '') : 'quatre-vingt-' + U[x - 80]; };
  const three = (x, end = true) => { const c = Math.floor(x / 100), r = x % 100; return ((c ? (c > 1 ? U[c] + ' cent' + (!r && end ? 's' : '') : 'cent') : '') + (r ? ' ' + small(r, end) : '')).trim(); };
  n = Math.floor(n); if (n === 0) return U[0]; if (n >= 1e9) return [...String(n)].map((c) => U[+c]).join(' '); const m = Math.floor(n / 1e6), k = Math.floor(n / 1000) % 1000, r = n % 1000;
  return [m ? three(m) + (m > 1 ? ' millions' : ' million') : '', k ? (k > 1 ? three(k, false) + ' ' : '') + 'mille' : '', r ? three(r) : ''].filter(Boolean).join(' ');
}
const lettres = (s) => s.replace(/\d+(?:-\d+){2,}/g, (a) => a.split('-').map((g) => [...g].map((c) => U[+c]).join(' ')).join(', ')).replace(/\d{10,}/g, (a) => [...a].map((c) => U[+c]).join(' ')).replace(/(\d+)(?:,(\d+))?/g, (a, x, y) => (x.length > 1 && x[0] === '0' ? [...x].map((c) => U[+c]).join(' ') : enLettres(+x)) + (y ? ' virgule ' + (y[0] === '0' || y.length > 3 ? [...y].map((c) => U[+c]).join(' ') : enLettres(+y)) : ''));
export function natural(s, fr = false) {
  const names = fr ? MOIS : MONTHS, day = (d, m, y) => (fr ? `${+d === 1 ? 'premier' : +d} ${names[m - 1]} ${y}` : `${names[m - 1]} ${+d}, ${y}`);
  s = s.replace(/[\u00a0\u202f\u2009]/g, ' ').replace(/[’‘]/g, '\'').replace(/[“”«»]/g, '"').replace(/\s*[–—]\s*/g, ', ');
  // Words in capitals are read as words when the line is a heading; short ones on their own (CRA, HST) stay as letters.
  const words = s.match(/\p{L}{2,}/gu) || [], loud = words.filter((w) => w === w.toUpperCase()); const calm = (w) => w[0] + w.slice(1).toLowerCase(); if (loud.length === words.length && (words.length > 1 || (words[0] || '').length > 5)) s = s.toLowerCase().replace(/^\P{L}*\p{L}/u, (x) => x.toUpperCase()); else s = s.replace(/[\p{L}\p{N}]+/gu, (w) => (/^\p{Lu}{6,}$/u.test(w) ? calm(w) : w));
  s = s.replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (a, y, m, d) => (+m >= 1 && +m <= 12 && +d >= 1 && +d <= 31 ? day(d, +m, y) : a)).replace(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/g, (a, x, z, y) => (+x > 12 && +x <= 31 && +z >= 1 && +z <= 12 ? day(x, +z, y) : +z > 12 && +z <= 31 && +x >= 1 && +x <= 12 ? day(z, +x, y) : `${+x}, ${+z}, ${y}`));
  s = s.replace(/\b([A-Z]\d[A-Z]) ?(\d[A-Z]\d)\b/g, (a, p, q) => [...p].join(' ') + ', ' + [...q].join(' ')).replace(/\b([A-Z]{1,3})-?(\d{3,})\b/g, (a, p, q) => p + ' ' + [...q].join(' '));
  s = fr ? s.replace(/(\d)[ ](?=\d{3}(?!\d))/g, '$1').replace(/\$\s?(\d[\d.,]*)|(\d[\d.,]*)\s?\$(?:\s?CA)?/g, (a, x, y) => { const [d, c] = (x || y).replace(/[.,]$/, '').split(/[.,](?=\d{2}$)/); return `${d.replace(/[.,]/g, '')} dollars${c && +c ? ` et ${+c} cents` : ''}${/[.,]$/.test(x || '') ? '.' : ''}`; }).replace(/(\d)\s?%/g, '$1 pour cent').replace(/\bM\.\s(?=\p{Lu})/gu, 'Monsieur ').replace(/\bMme\.?\s/g, 'Madame ').replace(/\bMlle\.?\s/g, 'Mademoiselle ').replace(/\b[nN][°o]s?\.?\s?(?=\d)/g, 'numéro ').replace(/\bapp?t?\.\s?(?=\d)/gi, 'appartement ').replace(/\s&\s/g, ' et ').replace(/\bpi²|\bpi2\b/g, 'pieds carrés').replace(/\b(\d{1,2}) ?h ?(\d{2})\b/g, '$1 heures $2').replace(/\b(\d{1,2}) h\b/g, '$1 heures').replace(/@/g, ' arobase ').replace(/\betc\./gi, 'et cetera')
    : s.replace(/\bNos?\.\s?(?=\d)/g, 'number ').replace(/#\s?(?=\d)/g, 'number ').replace(/\bsq\.? ?ft\b\.?/gi, 'square feet').replace(/\bapt\.\s?(?=\d)/gi, 'apartment ').replace(/\bapprox\./gi, 'approximately').replace(/\betc\./gi, 'et cetera').replace(/\be\.g\.,?/gi, 'for example,').replace(/\bi\.e\.,?/gi, 'that is,').replace(/\s&\s/g, ' and ').replace(/\bw\/o\b/gi, 'without').replace(/@/g, ' at ').replace(/(\d)\s?%/g, '$1 percent');
  s = s.replace(/(\d)\s?\((\p{L})\)/gu, '$1 $2').replace(/^\(?(\d{1,2}|\p{L})[.)]\s+(?=\p{L})/u, '$1, ').replace(/[()[\]{}<>=*~^\\]+/g, ' ').replace(/(\p{L})\/(?=\p{L})/gu, '$1 ' + (fr ? 'ou' : 'or') + ' ').replace(/:\s*$/, '.').replace(/\s*:\s+/g, ', ').replace(/([.!?])[.!?]+/g, '$1').replace(/\s+([,.;!?])/g, '$1').replace(/([,;])(?:\s*[,;])+/g, '$1').replace(/^[\s,;.]+/, '').replace(/\s+/g, ' ').trim();
  if (fr) s = lettres(s).replace(/(millions?) dollars/g, '$1 de dollars');
  return s && !/[.!?]["']?$/.test(s) ? s.replace(/[,;]$/, '') + '.' : s;
}
// Pieces the voice reads one at a time: one sentence each, very short ones joined with the next, very long ones cut at a comma.
export function pieces(parts, fr) {
  const out = []; for (let i = 0; i < parts.length; i++) { const list = [i]; let text = natural(parts[i].say, fr); while (text.length < 24 && i + 1 < parts.length && !parts[i + 1].first) { i++; list.push(i); text += ' ' + natural(parts[i].say, fr); } if (!/[\p{L}\p{N}]/u.test(text)) continue;
    const bits = []; let rest = text; while (rest.length > 230) { const part = rest.slice(0, 210), at = Math.max(part.lastIndexOf('; '), part.lastIndexOf(', ')), cut = at > 70 ? at + 1 : Math.max(part.lastIndexOf(' '), 100); bits.push(rest.slice(0, cut).trim()); rest = rest.slice(cut).trim(); } bits.push(rest);
    bits.forEach((b, k) => out.push({ text: b, list, gap: k < bits.length - 1 ? 0.12 : parts[i].head ? 0.6 : i + 1 >= parts.length || parts[i + 1].first ? 0.5 : 0.28 })); }
  return out;
}
export const FIRST = (lang) => BASE + (lang === 'fr' ? 'hello-fr.mp3' : 'hello-en.mp3');
