// Paperwork packs: a checklist for a rental, an upload or an application. Each line is filled by scanning or adding files, over days if needed,
// and the finished files come out in order, named, and small enough for the place they are going. Packs stay on this device only.
import { el, btn, icon, toast, modal, field, UserError, readPdf, libLoad, saveDoc, fmtSize, askName, progressView, resultsView, PDFLib, renderPage, t } from './core.js';
import { fitUnder } from './tools.js';

const DAYS = 30, DB = 'pdfmoosie-packs';
const db = () => new Promise((ok, no) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore('packs', { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const tx = async (mode, fn) => { const d = await db(); try { return await new Promise((ok, no) => { const q = d.transaction('packs', mode), r = fn(q.objectStore('packs')); q.oncomplete = () => ok(r?.result); q.onerror = q.onabort = () => no(q.error); }); } finally { d.close(); } };
export async function packList() { try { const all = await tx('readonly', (s) => s.getAll()), old = Date.now() - DAYS * 864e5; for (const p of all) if (p.when < old) await tx('readwrite', (s) => s.delete(p.id)); return all.filter((p) => p.when >= old).sort((a, b) => b.when - a.when); } catch { return []; } }
export const packsClear = async () => { try { await tx('readwrite', (s) => s.clear()); } catch { /* nothing kept */ } };
const code = () => Math.random().toString(36).slice(2, 10);
// name, icon, limit in MB, one file for everything or one for each line, the lines (a * marks the optional ones), and a note
export const KITS = {
  rental: ['Rental application', 'house', 10, 'one', ['Photo ID', 'Proof of income', 'Employment letter', 'Bank statement', 'References*', 'Credit report*'], 'Hide account numbers before you send a bank statement. Redact PDF finds them for you.'],
  immigration: ['Immigration upload', 'book-open', 4, 'each', ['Passport pages', 'Application form', 'Letter of acceptance or job offer', 'Proof of funds', 'Language test*', 'Other proof*'], 'Follow the document checklist in your own account. IRCC takes one file for each upload box. PDFMoosie is not connected to the Government of Canada.'],
  job: ['Job application', 'user', 2, 'one', ['Résumé', 'Cover letter', 'Certificates*', 'References*'], ''],
  school: ['School application', 'file-text', 5, 'each', ['Transcripts', 'Diploma or certificate', 'Photo ID', 'Personal statement', 'Language test*', 'References*'], ''],
  claim: ['Claim or refund', 'shield-check', 10, 'one', ['Claim form', 'Receipts', 'Photos*', 'Letters*'], ''],
  blank: ['My own list', 'list', 5, 'one', [], ''],
};
const ready = (i) => i.files.length > 0, needed = (p) => p.items.filter((i) => !i.extra || ready(i)), share = (p) => { const n = needed(p); return n.length ? n.filter(ready).length / n.length : 0; };

export function packTool(root) {
  const body = el('div', { class: 'tool-body packs' }); root.append(body); let pack = null;
  const save = async () => { pack.when = Date.now(); try { await tx('readwrite', (s) => s.put(pack)); } catch { toast('This browser would not keep the pack, for example in a private window. Finish it before you close the page.', 'info'); } };
  const ring = (f, size) => { const n = 100.5; return el('span', { class: 'pk-ring', style: { width: size + 'px', height: size + 'px' }, 'aria-hidden': 'true' }, (() => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 36 36'); s.innerHTML = `<circle cx="18" cy="18" r="16"/><circle cx="18" cy="18" r="16" class="on" stroke-dasharray="${f * n} ${n}"/>`; return s; })(), f >= 1 ? icon('check', size * 0.45) : null); };

  async function home() {
    pack = null; const list = await packList(); if (!body.isConnected) return;
    const start = (k) => { const [name, , limit, mode, lines] = KITS[k]; pack = { id: code(), kit: k, name: t(name), limit, mode, when: Date.now(), items: lines.map((l) => ({ id: code(), name: t(l.replace('*', '')), extra: l.endsWith('*'), files: [] })) }; save(); open(); };
    body.replaceChildren(...[list.length ? el('section', { class: 'pk-mine' }, el('h2', { text: 'Carry on' }), el('div', { class: 'pk-list' }, list.map((p) => { const n = needed(p); return el('button', { type: 'button', class: 'pk-row', onclick: () => { pack = p; open(); } }, ring(share(p), 44), el('span', { class: 'pk-tx' }, el('b', {}, document.createTextNode(p.name)), el('small', { text: `${n.filter(ready).length} of ${n.length} ready` })), icon('chevron-right', 20)); }))) : null,
      el('section', {}, el('h2', { text: list.length ? 'Start a new pack' : 'What are you getting ready?' }), el('div', { class: 'pk-kits' }, Object.entries(KITS).map(([k, [name, ic, limit, mode]]) => el('button', { type: 'button', class: 'pk-kit', onclick: () => start(k) }, el('span', { class: 'pk-ic' }, icon(ic, 24)), el('b', { text: name }), el('small', { text: k === 'blank' ? 'Add your own lines' : mode === 'each' ? `Separate files, under ${limit} MB` : `One file, under ${limit} MB` }))))),
      el('p', { class: 'muted pk-note' }, icon('shield-check', 16), el('span', { text: 'Packs stay in this browser on this device. Nothing is uploaded. A pack you do not touch for 30 days is deleted.' }))].filter(Boolean));
  }

  async function take(item, files, row) {
    const pics = files.filter((f) => /^image\//.test(f.type) || /\.(jpe?g|png|webp|heic|heif|tiff?)$/i.test(f.name)), docs = files.filter((f) => !pics.includes(f)); row?.classList.add('busy');
    for (const f of docs) try { const d = await readPdf(f); if (d.xfa) item.files.push({ name: d.name, size: d.size, pages: 0, form: true, blob: new Blob([d.bytes], { type: 'application/pdf' }) }); else { const clean = d.password ? await saveDoc(await libLoad(d)) : new Blob([d.bytes], { type: 'application/pdf' }); item.files.push({ name: d.name, size: clean.size, pages: d.pages, blob: clean }); } } catch (e) { toast(e); }
    if (pics.length) try { const { photosToPdf } = await import('./scan.js'), r = await photosToPdf(pics); item.files.push({ name: pics.length === 1 ? pics[0].name.replace(/\.[^.]+$/, '') + '.pdf' : `${item.name}.pdf`, size: r.blob.size, pages: r.pages, blob: r.blob }); } catch (e) { toast(e); }
    await save(); open(); if (ready(item)) { const { snap } = await import('./feel.js'); snap(); }
  }
  async function scan(item) { const { scanTool } = await import('./scan.js'), cardish = /\b(id|card|licen[cs]e|carte|pièce)\b/i.test(item.name); body.replaceChildren(el('h2', { class: 'pk-scanh' }, document.createTextNode(item.name))); const host = el('div'); body.append(host); const s = scanTool(host, { mode: cardish ? 'card' : 'doc', name: item.name, cancel: open, done: async (file) => { const d = await readPdf(file); item.files.push({ name: file.name, size: file.size, pages: d.pages, blob: file.slice(0, file.size, 'application/pdf') }); await save(); open(); } }); s.openCam(cardish ? 'card' : 'doc'); }

  function open() {
    if (!body.isConnected) return; const p = pack, note = KITS[p.kit]?.[5], n = needed(p), done = n.filter(ready).length, f = share(p);
    const line = (i) => { const pick = el('input', { type: 'file', multiple: true, hidden: true, accept: 'application/pdf,.pdf,.docx,.xlsx,.xls,image/*,.heic,.heif,.tif,.tiff', onchange: () => { const l = [...pick.files]; pick.value = ''; if (l.length) take(i, l, node); } });
      const pv = el('span', { class: 'pk-pv' }); if (i.files[0] && !i.files[0].form) face(i.files[0], pv); else pv.append(icon(i.files[0] ? 'file-text' : 'plus', 20));
      const node = el('li', { class: 'pk-item' + (ready(i) ? ' ok' : '') }, pick, pv, el('div', { class: 'pk-main' }, el('div', { class: 'pk-name' }, el('b', {}, document.createTextNode(i.name)), i.extra && !ready(i) ? el('small', { class: 'muted', text: 'if you have it' }) : null, ready(i) ? icon('circle-check', 18) : null),
        i.files.length ? el('ul', { class: 'pk-files' }, i.files.map((x) => el('li', {}, el('span', {}, document.createTextNode(x.name)), el('small', { class: 'muted' }, document.createTextNode(`${x.pages ? `${x.pages} p · ` : ''}${fmtSize(x.size)}`)), btn('', { class: 'icon ghost', icon: 'x', title: 'Remove ' + x.name, onclick: async () => { i.files.splice(i.files.indexOf(x), 1); await save(); open(); } })))) : null,
        el('div', { class: 'pk-acts' }, btn('Scan', { class: 'ghost', icon: 'camera', onclick: () => scan(i) }), btn('Add files', { class: 'ghost', icon: 'file-plus', onclick: () => pick.click() }), btn('', { class: 'icon ghost', icon: 'ellipsis', title: 'More options', onclick: () => edit(i) }))));
      node.addEventListener('dragover', (e) => { e.preventDefault(); node.classList.add('over'); }); node.addEventListener('dragleave', () => node.classList.remove('over')); node.addEventListener('drop', (e) => { e.preventDefault(); e.stopPropagation(); node.classList.remove('over'); const l = [...(e.dataTransfer?.files || [])]; if (l.length) take(i, l, node); }); return node; };
    const list = el('ol', { class: 'pk-items' }, p.items.map(line)); if (window.Sortable) window.Sortable.create(list, { animation: 150, handle: '.pk-pv', delay: 150, delayOnTouchOnly: true, onEnd: async (e) => { const [m] = p.items.splice(e.oldIndex, 1); p.items.splice(e.newIndex, 0, m); await save(); } });
    const own = el('input', { class: 'input', type: 'number', min: 0.1, step: 'any', inputMode: 'decimal', 'aria-label': t('Your own size in MB'), hidden: [1, 2, 4, 5, 10].includes(p.limit), value: p.limit, onchange: async () => { const v = parseFloat(own.value); if (v > 0) { p.limit = v; await save(); open(); } } });
    const chips = el('div', { class: 'size-row' }, [1, 2, 4, 5, 10].map((v) => el('button', { type: 'button', class: 'size-chip', 'aria-pressed': String(p.limit === v), text: `${v} MB`, onclick: async () => { p.limit = v; await save(); open(); } })), el('button', { type: 'button', class: 'size-chip', 'aria-pressed': String(!own.hidden), text: 'Other', onclick: () => { own.hidden = false; own.focus(); } }), own);
    const ways = el('div', { class: 'size-row' }, [['one', 'One file'], ['each', 'A file for each line']].map(([k, w]) => el('button', { type: 'button', class: 'size-chip', 'aria-pressed': String(p.mode === k), text: w, onclick: async () => { p.mode = k; await save(); open(); } })));
    body.replaceChildren(el('div', { class: 'pk-top' }, btn('', { class: 'icon ghost', icon: 'arrow-left', title: 'All packs', onclick: home }), ring(f, 56), el('div', { class: 'pk-tx' }, el('h2', {}, document.createTextNode(p.name)), el('p', { class: 'muted', role: 'status', text: f >= 1 ? 'Everything is here. Make your files.' : `${done} of ${n.length} ready` })), btn('', { class: 'icon ghost', icon: 'pencil', title: 'Rename', onclick: async () => { const v = await askName(p.name + '.pdf'); if (v) { p.name = v.replace(/\.pdf$/i, ''); await save(); open(); } } }), btn('', { class: 'icon ghost', icon: 'trash-2', title: 'Delete this pack', onclick: drop })),
      note ? el('p', { class: 'notice pk-tip' }, icon('info', 18), el('span', { text: note })) : el('span', { hidden: true }), list, btn('Add a line', { class: 'ghost', icon: 'plus', onclick: () => edit(null) }),
      el('div', { class: 'panel pk-set' }, el('div', { class: 'field', role: 'group', 'aria-label': t('Each file must be smaller than') }, el('span', { class: 'field-label', text: 'Each file must be smaller than' }), chips), el('div', { class: 'field', role: 'group', 'aria-label': t('Hand me') }, el('span', { class: 'field-label', text: 'Hand me' }), ways)),
      el('div', { class: 'pk-go' }, btn(done ? 'Make my files' : 'Add something first', { class: 'primary big run', icon: 'sparkles', disabled: !done, onclick: make })));
  }
  async function face(x, host) { try { const d = await PDFLibOpen(x.blob), r = await renderPage(d, 1, { width: 120 }); host.replaceChildren(r.canvas); d.loadingTask?.destroy?.(); } catch { host.replaceChildren(icon('file', 20)); } }
  const PDFLibOpen = async (blob) => { const { openPdfjs } = await import('./core.js'); return openPdfjs(new Uint8Array(await blob.arrayBuffer())); };
  async function edit(i) {
    const name = el('input', { class: 'input', type: 'text', maxLength: 60, value: i?.name || '' }), extra = el('input', { type: 'checkbox', checked: !!i?.extra });
    const r = await modal(i ? 'Change this line' : 'Add a line', el('div', {}, field('What is it?', name), el('label', { class: 'check' }, extra, el('span', { text: 'Only if I have it' }))), [...(i ? [{ label: 'Remove the line', value: () => 'gone' }] : [{ label: 'Cancel' }]), { label: 'Save', primary: true, value: () => { if (!name.value.trim()) { toast(new UserError('Give it a name.')); return undefined; } return 'ok'; } }]); if (!r) return;
    if (r === 'gone') pack.items.splice(pack.items.indexOf(i), 1); else if (i) { i.name = name.value.trim(); i.extra = extra.checked; } else pack.items.push({ id: code(), name: name.value.trim(), extra: extra.checked, files: [] }); await save(); open();
  }
  async function drop() { if (!await modal('Delete this pack?', el('p', { text: 'The list and the copies in it are removed from this device. Your original files are not touched.' }), [{ label: 'Keep it' }, { label: 'Delete', primary: true, value: () => true }])) return; try { await tx('readwrite', (s) => s.delete(pack.id)); } catch { /* already gone */ } home(); }
  async function joined(files, name) { const out = await PDFLib.PDFDocument.create(); for (const x of files) { const src = await libLoad(await readPdf(new File([x.blob], x.name, { type: 'application/pdf' }))); for (const pg of await out.copyPages(src, src.getPageIndices())) out.addPage(pg); } return readPdf(new File([await saveDoc(out)], name, { type: 'application/pdf' })); }
  async function make() {
    const p = pack, max = p.limit * 1e6, prog = progressView('Putting your pack together…'), have = p.items.filter(ready), results = [], over = [], forms = []; let flat = false; body.replaceChildren(prog.node); const tidy = (s) => s.replace(/[\\/:*?"<>|]+/g, ' ').trim();
    try {
      const jobs = p.mode === 'each' ? have.map((i, k) => [`${String(k + 1).padStart(2, '0')} ${tidy(i.name)}.pdf`, i.files]) : [[`${tidy(p.name)}.pdf`, have.flatMap((i) => i.files)]];
      for (const [k, [name, files]] of jobs.entries()) { const plain = files.filter((x) => !x.form); for (const x of files.filter((q) => q.form)) { results.push({ name: x.name, blob: x.blob }); forms.push(x.name); if (x.size > max) over.push(x.name); } if (!plain.length) continue; prog.set(k / jobs.length, name); const d = await joined(plain, name), r = await fitUnder(d, max, (fr, m) => prog.set((k + (fr || 0)) / jobs.length, m)); if (r.how === 'pages') flat = true; if (!r.fits) over.push(name); results.push({ name, blob: r.blob }); }
      const note = [over.length ? `Still over ${p.limit} MB: ${over.join(', ')}. Use fewer pages, or a file for each line.` : results.length > 1 ? `Every file fits under ${p.limit} MB.` : `It fits under ${p.limit} MB.`]; if (forms.length) note.push('Adobe forms are kept as they are, in their own file.'); if (flat) note.push('To fit, some pages were turned into pictures.');
      const res = resultsView(results, { note: note.map((x) => t(x)).join(' '), zipName: tidy(p.name) + '.zip', onReset: open }); const again = res.querySelector('.reset'); again?.replaceChildren(document.createTextNode(t('Back to the pack'))); res.querySelector('.next-tool')?.remove(); res.lastChild.append(btn('Finished, delete this pack', { class: 'ghost', icon: 'trash-2', onclick: drop })); body.replaceChildren(res);
    } catch (e) { toast(e); open(); }
  }
  home();
}
