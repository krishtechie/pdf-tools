// Compress image and Compress Word, PowerPoint or Excel. Everything happens on the person's device.
// Images are redrawn at a smaller size or quality; Office files are zip folders, so the pictures inside them are made lighter and the rest is packed tighter.
import { UserError, el, field, select, fileTool, canvasBlob, fmtSize, baseName, loadScript, vendorUrl, icon, toast } from './core.js';
import { decodeImage } from './tools.js';

const grid = (...kids) => el('div', { class: 'opt-grid' }, kids);
const QUALITY = { small: 0.6, balanced: 0.75, best: 0.86 };
const savedNote = (before, after, what) => {
  const saved = Math.round((1 - after / before) * 100);
  return saved > 0 ? `${saved}% smaller: ${fmtSize(before)} down to ${fmtSize(after)}.` : `${what} already well optimized, so it could not be made smaller at this level.`;
};

// Draw a picture onto a canvas no wider or taller than max (0 keeps its size).
function drawn(bmp, max, flatten) {
  const k = max ? Math.min(1, max / Math.max(bmp.width, bmp.height)) : 1;
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
  const g = c.getContext('2d'); if (flatten) { g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); }
  g.imageSmoothingQuality = 'high'; g.drawImage(bmp, 0, 0, c.width, c.height); return c;
}
// Does the picture use see-through parts? Those would turn white in a JPG, so it stays a PNG or WebP.
function seeThrough(bmp) {
  const k = Math.min(1, 400 / Math.max(bmp.width, bmp.height)); const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(bmp, 0, 0, c.width, c.height); const d = g.getImageData(0, 0, c.width, c.height).data;
  for (let i = 3; i < d.length; i += 4) if (d[i] < 250) return true; return false;
}
const canWebp = (() => { let v; return () => (v ??= document.createElement('canvas').toDataURL('image/webp').startsWith('data:image/webp')); })();

/* ---------- Compress image ---------- */
// Levels: lossless keeps every pixel (JPG: only hidden details are removed; PNG: packed tighter), the others redraw the picture.
const LEVELS = { lossless: null, light: { q: 86, colours: 256 }, balanced: { q: 75, colours: 256 }, small: { q: 60, colours: 128 } };
const shown = (f) => /\.(jpe?g|png|webp|gif|avif|bmp)$/i.test(f.name); // pictures a browser can show as they are
const fileExt = (name) => (name.match(/\.([a-z0-9]+)$/i)?.[1] || '').toLowerCase();

// JPG without hidden details: camera, location and editing data are dropped, the colour profile and the way up are kept, every pixel stays the same.
function jpegOrientation(app1) {
  if (app1.length < 14 || String.fromCharCode(...app1.subarray(0, 4)) !== 'Exif') return 1;
  const t = app1.subarray(6), le = t[0] === 0x49, u16 = (o) => (le ? t[o] | (t[o + 1] << 8) : (t[o] << 8) | t[o + 1]), u32 = (o) => (le ? (t[o] | (t[o + 1] << 8) | (t[o + 2] << 16) | (t[o + 3] << 24)) >>> 0 : ((t[o] << 24) | (t[o + 1] << 16) | (t[o + 2] << 8) | t[o + 3]) >>> 0);
  try { const ifd = u32(4), n = u16(ifd); for (let i = 0; i < n; i++) { const e = ifd + 2 + i * 12; if (u16(e) === 0x0112) return u16(e + 8) || 1; } } catch { /* unreadable: treat as upright */ }
  return 1;
}
function jpegLossless(bytes) {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  const keep = [bytes.subarray(0, 2)]; let i = 2, turn = 1;
  while (i + 4 <= bytes.length) {
    if (bytes[i] !== 0xff) return null; const m = bytes[i + 1];
    if (m === 0xda) { keep.push(bytes.subarray(i)); break; } // the picture itself: kept exactly
    const len = (bytes[i + 2] << 8) | bytes[i + 3], seg = bytes.subarray(i, i + 2 + len);
    if (m === 0xe1) turn = Math.max(turn, jpegOrientation(seg.subarray(4)));
    else if (!(m === 0xfe || m === 0xed || (m >= 0xe3 && m <= 0xef && m !== 0xee))) keep.push(seg); // drop comments and app data, keep JFIF, colour profile and Adobe colour info
    i += 2 + len;
  }
  if (turn !== 1) { // keep only which way is up, so the photo is not shown sideways
    const exif = [0x45, 0x78, 0x69, 0x66, 0, 0, 0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, turn, 0, 0, 0, 0, 0, 0];
    keep.splice(1, 0, new Uint8Array([0xff, 0xe1, 0, exif.length + 2, ...exif]));
  }
  return new Blob(keep, { type: 'image/jpeg' });
}
async function upng() { await loadScript(vendorUrl('pako.min.js')); await loadScript(vendorUrl('upng.js')); return window.UPNG; }
const pngOf = async (c, colours) => { const U = await upng(); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; return new Blob([U.encode([d.buffer], c.width, c.height, colours)], { type: 'image/png' }); };

// Make one picture smaller. how: { mode: 'lossless' | 'lossy', q (10-100), colours (2-256, 0 = all), max, format }.
async function shrinkOne(f, how) {
  const ext = fileExt(f.name);
  if (how.mode === 'lossless' && /^(jpe?g|png)$/.test(ext)) {
    const bytes = new Uint8Array(await f.file.arrayBuffer());
    let blob = null;
    if (ext === 'png') { const U = await upng(); const img = U.decode(bytes.buffer); blob = new Blob([U.encode(U.toRGBA8(img), img.width, img.height, 0, img.frames.map((x) => x.delay))], { type: 'image/png' }); }
    else blob = jpegLossless(bytes);
    if (!blob || blob.size >= f.size) return { blob: f.file, ext, tag: 'original kept' };
    return { blob, ext, tag: 'lossless' };
  }
  let bmp; try { bmp = await decodeImage(f.file); } catch { throw new UserError(`"${f.name}" is not an image this browser can open.`); }
  const clear = seeThrough(bmp);
  let type = how.format === 'jpg' ? 'image/jpeg' : how.format === 'webp' ? 'image/webp' : ({ png: 'image/png', webp: 'image/webp', gif: 'image/png', bmp: 'image/png' }[ext] || 'image/jpeg');
  if (type === 'image/jpeg' && clear) type = canWebp() ? 'image/webp' : 'image/png'; // keep see-through parts
  const c = drawn(bmp, how.max, type === 'image/jpeg'); bmp.close?.();
  const blob = type === 'image/png' ? await pngOf(c, how.colours >= 256 ? 256 : how.colours) : await canvasBlob(c, type, how.q / 100);
  const outExt = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[type];
  const same = outExt === ext || (outExt === 'jpg' && ext === 'jpeg');
  if (!blob || (blob.size >= f.size && same && !how.max)) return { blob: f.file, ext, tag: 'original kept' }; // never hand back a bigger copy of the same kind
  return { blob, ext: outExt, tag: type === 'image/png' ? `${how.colours >= 256 ? 256 : how.colours} colours` : `${how.q}% quality` };
}

export function compressImage(root) {
  let level, size, format;
  fileTool(root, {
    kind: 'image', multiple: true, accept: 'image/*,.heic,.heif,.tif,.tiff', action: 'Compress', pickLabel: 'Select images',
    options() {
      level = select([['balanced', 'Recommended: good quality, smaller file'], ['light', 'Light: best quality'], ['small', 'Strong: smallest file'], ['lossless', 'Lossless: no visible change']], 'balanced');
      size = select([['0', 'Keep the same size'], ['2560', 'Large (2560 pixels)'], ['1920', 'Medium (1920 pixels)'], ['1280', 'Small (1280 pixels)']], '0');
      format = select([['keep', 'Same as the original'], ['jpg', 'JPG'], ...(canWebp() ? [['webp', 'WebP (smallest)']] : [])], 'keep');
      const sync = () => { const ll = level.value === 'lossless'; size.disabled = format.disabled = ll; if (ll) { size.value = '0'; format.value = 'keep'; } };
      level.addEventListener('change', sync);
      return grid(field('Compression level', level, 'Lossless works on JPG and PNG. You can fine-tune each picture after.'), field('Largest side', size, 'Smaller pictures make much smaller files.'), field('Save as', format, 'Location and camera details are removed from the saved copy.'));
    },
    async run(files, prog) {
      const results = []; let before = 0, after = 0;
      for (const [i, f] of files.entries()) {
        prog(i / files.length, f.name);
        const L = LEVELS[level.value]; const ll = !L && /^(jpe?g|png)$/.test(fileExt(f.name));
        const how = ll ? { mode: 'lossless', q: 100, colours: 0, max: 0, format: 'keep' } : { mode: 'lossy', q: (L || LEVELS.light).q, colours: (L || LEVELS.light).colours, max: L ? +size.value : 0, format: L ? format.value : 'keep' };
        const out = await shrinkOne(f, how);
        before += f.size; after += out.blob.size;
        results.push({ name: baseName(f.name) + '-compressed.' + out.ext, blob: out.blob, src: f, how, tag: out.tag });
      }
      return { results, zipName: 'compressed-images.zip', note: savedNote(before, after, files.length > 1 ? 'These images are' : 'This image is'), decorate: (view) => imageResults(view, results) };
    },
  });
}

// The results screen: a before and after slider, each picture's sizes and saving, and a control to fine-tune one picture.
function imageResults(view, results) {
  const urls = new Set(); const url = (b) => { const u = URL.createObjectURL(b); urls.add(u); return u; };
  window.addEventListener('hashchange', () => urls.forEach((u) => URL.revokeObjectURL(u)), { once: true });
  const pct = (r) => Math.round((1 - r.blob.size / r.src.size) * 100);
  const total = () => { const a = results.reduce((n, r) => n + r.src.size, 0), b = results.reduce((n, r) => n + r.blob.size, 0); const p = view.querySelector('.done-head p'); if (p) p.textContent = savedNote(a, b, results.length > 1 ? 'These images are' : 'This image is'); };
  const origUrl = new Map(); const original = async (r) => { if (!origUrl.has(r)) { let b = r.src.file; if (!shown(r.src)) { const bmp = await decodeImage(r.src.file); b = await canvasBlob(drawn(bmp, 2400, true), 'image/jpeg', 0.92); bmp.close?.(); } origUrl.set(r, url(b)); } return origUrl.get(r); };

  // Before and after
  const before = el('img', { class: 'cmp-img', alt: 'Original' }), afterImg = el('img', { class: 'cmp-img', alt: 'Compressed' });
  const afterBox = el('div', { class: 'cmp-after' }, afterImg), handle = el('div', { class: 'cmp-bar' }, el('span', { class: 'cmp-knob' }, icon('chevrons-left-right', 18)));
  const tagA = el('span', { class: 'cmp-tag a' }), tagB = el('span', { class: 'cmp-tag b' });
  const stage = el('div', { class: 'cmp-stage' }, before, afterBox, handle, tagA, tagB);
  const range = el('input', { type: 'range', min: '0', max: '100', value: '50', step: '1', class: 'cmp-range', 'aria-label': 'Compare the original and the compressed picture' });
  const at = (v) => { v = Math.max(0, Math.min(100, v)); range.value = String(Math.round(v)); afterBox.style.clipPath = `inset(0 0 0 ${v}%)`; handle.style.left = v + '%'; };
  range.addEventListener('input', () => at(+range.value));
  const drag = (e) => { const b = stage.getBoundingClientRect(); at(((e.clientX - b.left) / b.width) * 100); };
  stage.addEventListener('pointerdown', (e) => { stage.setPointerCapture(e.pointerId); drag(e); stage.onpointermove = drag; });
  stage.addEventListener('pointerup', () => { stage.onpointermove = null; });
  const caption = el('div', { class: 'muted cmp-cap' });

  // Fine-tune one picture
  const tuneLabel = el('span'), tuneVal = el('span', { class: 'tune-val' });
  const tune = el('input', { type: 'range', step: '1', class: 'tune-range' });
  const tuneHint = el('div', { class: 'muted small' });
  const tuneBox = el('div', { class: 'cmp-tune' }, el('div', { class: 'tune-top' }, tuneLabel, tuneVal), tune, tuneHint);
  let cur = null, busy = Promise.resolve();
  const isPng = (r) => r.blob.type === 'image/png' || (/\.png$/i.test(r.name));
  const tuneShow = () => {
    const r = cur, png = isPng(r), canLossless = /^(jpe?g|png)$/.test(fileExt(r.src.name));
    tuneLabel.textContent = png ? `Colours for ${r.src.name}` : `Quality for ${r.src.name}`;
    tune.min = png ? '8' : '10'; tune.max = png ? (canLossless ? '257' : '256') : (canLossless ? '101' : '100');
    tune.value = String(r.how.mode === 'lossless' ? tune.max : png ? r.how.colours || 256 : r.how.q);
    const lossless = r.how.mode === 'lossless';
    tuneVal.textContent = lossless ? 'Lossless' : png ? `${tune.value} colours` : `${tune.value}%`;
    tuneHint.textContent = canLossless ? 'Drag to change this picture only. All the way to the right is lossless.' : 'Drag to change this picture only.';
  };
  tune.addEventListener('input', () => { const png = isPng(cur), top = +tune.value > (png ? 256 : 100); tuneVal.textContent = top ? 'Lossless' : png ? `${tune.value} colours` : `${tune.value}%`; });
  tune.addEventListener('change', () => { const r = cur, png = isPng(r), v = +tune.value, top = v > (png ? 256 : 100);
    const how = top ? { mode: 'lossless', q: 100, colours: 0, max: 0, format: 'keep' } : { ...r.how, mode: 'lossy', q: png ? r.how.q : v, colours: png ? v : r.how.colours };
    tuneBox.classList.add('busy');
    busy = busy.then(async () => { const out = await shrinkOne(r.src, how); r.how = how; r.blob = out.blob; r.tag = out.tag; r.name = baseName(r.src.name) + '-compressed.' + out.ext; paint(r); total(); if (cur === r) await pick(r); })
      .catch((e) => toast(e)).finally(() => tuneBox.classList.remove('busy')); });

  // Each row: thumbnail, sizes, saving; tapping a row shows it in the slider
  const rows = [...view.querySelectorAll('.result-row')];
  const paint = (r) => { const row = r.row; const p = pct(r);
    row.querySelector('.result-name').textContent = r.name;
    row.querySelector('.result-meta .muted').textContent = `${fmtSize(r.src.size)} → ${fmtSize(r.blob.size)} · ${r.tag}`;
    const badge = row.querySelector('.save-badge'); badge.textContent = p > 0 ? `−${p}%` : '0%'; badge.classList.toggle('none', p <= 0);
    row.querySelector('.thumb-img').src = url(r.blob); };
  results.forEach((r, i) => { const row = rows[i]; if (!row) return; r.row = row; row.classList.add('pickable');
    row.querySelector('.result-icon').replaceChildren(el('img', { class: 'thumb-img', alt: '' }));
    row.querySelector('.result-meta').after(el('span', { class: 'save-badge' }));
    row.addEventListener('click', (e) => { if (!e.target.closest('button')) pick(r); });
    paint(r); });
  async function pick(r) { cur = r; rows.forEach((x) => x.classList.toggle('picked', x === r.row));
    before.src = await original(r); afterImg.src = url(r.blob);
    tagA.textContent = `Original ${fmtSize(r.src.size)}`; tagB.textContent = `Compressed ${fmtSize(r.blob.size)}`;
    caption.textContent = results.length > 1 ? `${r.src.name}. Tap another picture below to compare it.` : r.src.name; tuneShow(); }
  const panel = el('div', { class: 'cmp' }, stage, range, caption, tuneBox);
  view.querySelector('.done-head').after(panel); at(50); pick(results[0]);
}

/* ---------- Compress Word, PowerPoint or Excel ---------- */
const OFFICE = /\.(docx|pptx|xlsx|docm|pptm|xlsm)$/i;
export function compressOffice(root) {
  let level, size;
  fileTool(root, {
    kind: 'office', multiple: true, accept: '.docx,.pptx,.xlsx,.docm,.pptm,.xlsm', action: 'Compress', pickLabel: 'Select Word, PowerPoint or Excel files',
    options() {
      level = select([['balanced', 'Recommended: good quality, smaller file'], ['best', 'Light: best quality'], ['small', 'Strong: smallest file']], 'balanced');
      size = select([['1920', 'Medium (1920 pixels)'], ['2560', 'Large (2560 pixels)'], ['1280', 'Small (1280 pixels)'], ['0', 'Keep the same size']], '1920');
      return grid(field('Compression level', level, 'Pictures inside the file are made lighter. Text, tables and layout are not changed.'), field('Largest picture side', size));
    },
    async run(files, prog) {
      await loadScript(vendorUrl('jszip.min.js'));
      const results = []; let before = 0, after = 0;
      for (const [i, f] of files.entries()) {
        if (!OFFICE.test(f.name)) throw new UserError(`"${f.name}" is not a Word, PowerPoint or Excel file. Older .doc, .ppt and .xls files cannot be compressed here: save them in the newer format first.`);
        let zip; try { zip = await window.JSZip.loadAsync(f.file); } catch { throw new UserError(`"${f.name}" could not be opened. It may be damaged or protected with a password.`); }
        if (!zip.file('[Content_Types].xml')) throw new UserError(`"${f.name}" could not be opened. It may be damaged or protected with a password.`);
        const media = Object.keys(zip.files).filter((p) => /^(word|ppt|xl)\/media\/[^/]+\.(jpe?g|png)$/i.test(p));
        const renamed = []; // pictures turned from PNG into JPG, whose references must follow
        for (const [n, p] of media.entries()) {
          prog((i + n / Math.max(1, media.length)) / files.length, `${f.name}: picture ${n + 1} of ${media.length}`);
          const bytes = await zip.file(p).async('uint8array'); if (bytes.length < 40000) continue; // small pictures gain nothing
          let bmp; try { bmp = await createImageBitmap(new Blob([bytes])); } catch { continue; }
          const png = /\.png$/i.test(p); const clear = png && seeThrough(bmp);
          const c = drawn(bmp, +size.value, !clear); bmp.close?.();
          const blob = await canvasBlob(c, clear ? 'image/png' : 'image/jpeg', QUALITY[level.value]); if (!blob) continue;
          const out = new Uint8Array(await blob.arrayBuffer());
          if (out.length >= bytes.length * 0.9) continue; // not worth it: keep the original picture
          if (png && !clear) { const to = p.replace(/\.png$/i, '.jpeg'); if (zip.file(to)) continue; zip.remove(p); zip.file(to, out); renamed.push([p.split('/').pop(), to.split('/').pop()]); }
          else zip.file(p, out);
        }
        if (renamed.length) {
          for (const r of Object.keys(zip.files).filter((x) => /\.rels$/i.test(x))) {
            let xml = await zip.file(r).async('string'); const was = xml;
            for (const [a, b] of renamed) xml = xml.split(`media/${a}"`).join(`media/${b}"`);
            if (xml !== was) zip.file(r, xml);
          }
          let ct = await zip.file('[Content_Types].xml').async('string');
          if (!/Extension="jpeg"/i.test(ct)) ct = ct.replace(/<Types([^>]*)>/, '<Types$1><Default Extension="jpeg" ContentType="image/jpeg"/>');
          for (const [a] of renamed) ct = ct.replace(new RegExp(`<Override[^>]*PartName="[^"]*/media/${a.replace(/\./g, '\\.')}"[^>]*/>`, 'g'), '');
          zip.file('[Content_Types].xml', ct);
        }
        let blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 9 }, mimeType: f.file.type || 'application/octet-stream' });
        if (blob.size >= f.size) blob = f.file;
        before += f.size; after += blob.size;
        const ext = f.name.match(OFFICE)[1].toLowerCase();
        results.push({ name: baseName(f.name) + '-compressed.' + ext, blob, src: f });
      }
      return { results, zipName: 'compressed-documents.zip', note: savedNote(before, after, files.length > 1 ? 'These files are' : 'This file is'), decorate: (view) => sizeRows(view, results) };
    },
  });
}

// Office results: each file's size before and after, and the saving.
function sizeRows(view, results) {
  [...view.querySelectorAll('.result-row')].forEach((row, i) => { const r = results[i]; if (!r) return; const p = Math.round((1 - r.blob.size / r.src.size) * 100);
    row.querySelector('.result-meta .muted').textContent = `${fmtSize(r.src.size)} → ${fmtSize(r.blob.size)}`;
    row.querySelector('.result-meta').after(el('span', { class: 'save-badge' + (p > 0 ? '' : ' none'), text: p > 0 ? `−${p}%` : '0%' })); });
}
