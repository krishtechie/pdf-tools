// Compress image and Compress Word, PowerPoint or Excel. Everything happens on the person's device.
// Images are redrawn at a smaller size or quality; Office files are zip folders, so the pictures inside them are made lighter and the rest is packed tighter.
import { UserError, el, field, select, fileTool, canvasBlob, fmtSize, baseName, loadScript, vendorUrl } from './core.js';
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
export function compressImage(root) {
  let level, size, format;
  fileTool(root, {
    kind: 'image', multiple: true, accept: 'image/*,.heic,.heif,.tif,.tiff', action: 'Compress', pickLabel: 'Select images',
    options() {
      level = select([['balanced', 'Recommended: good quality, smaller file'], ['best', 'Light: best quality'], ['small', 'Strong: smallest file']], 'balanced');
      size = select([['0', 'Keep the same size'], ['2560', 'Large (2560 pixels)'], ['1920', 'Medium (1920 pixels)'], ['1280', 'Small (1280 pixels)']], '0');
      format = select([['keep', 'Same as the original'], ['jpg', 'JPG'], ...(canWebp() ? [['webp', 'WebP (smallest)']] : [])], 'keep');
      return grid(field('Compression level', level), field('Largest side', size, 'Smaller pictures make much smaller files.'), field('Save as', format, 'Location and camera details are removed from the saved copy.'));
    },
    async run(files, prog) {
      const results = []; let before = 0, after = 0;
      for (const [i, f] of files.entries()) {
        prog(i / files.length, f.name);
        let bmp; try { bmp = await decodeImage(f.file); } catch { throw new UserError(`"${f.name}" is not an image this browser can open.`); }
        const clear = seeThrough(bmp); const ext = (f.name.match(/\.([a-z0-9]+)$/i)?.[1] || '').toLowerCase();
        let type = format.value === 'jpg' ? 'image/jpeg' : format.value === 'webp' ? 'image/webp' : ({ png: 'image/png', webp: 'image/webp', gif: 'image/png', bmp: 'image/png' }[ext] || 'image/jpeg');
        if (type === 'image/jpeg' && clear) type = canWebp() ? 'image/webp' : 'image/png'; // keep see-through parts
        const c = drawn(bmp, +size.value, type === 'image/jpeg'); bmp.close?.();
        let blob = await canvasBlob(c, type, QUALITY[level.value]);
        const outExt = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[type];
        // Same type and no resize, but not smaller: give back the original rather than a bigger copy.
        const sameKind = (outExt === ext || (outExt === 'jpg' && ext === 'jpeg'));
        if (!blob || (blob.size >= f.size && sameKind)) blob = f.file;
        before += f.size; after += blob.size;
        results.push({ name: baseName(f.name) + '-compressed.' + (blob === f.file ? ext : outExt), blob });
      }
      return { results, zipName: 'compressed-images.zip', note: savedNote(before, after, files.length > 1 ? 'These images are' : 'This image is') };
    },
  });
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
        results.push({ name: baseName(f.name) + '-compressed.' + ext, blob });
      }
      return { results, zipName: 'compressed-documents.zip', note: savedNote(before, after, files.length > 1 ? 'These files are' : 'This file is') };
    },
  });
}
