// Reading mode: a full PDF reader with page thumbnails, bookmarks, search, selectable text,
// working links, zoom, rotation, night mode, focus mode and print. Nothing is uploaded.
import { easy, findIn, filledIn, pinchZoom, swapPicture, el, btn, icon, select, toast, dropzone, pdfjs, readPdf, rememberPdf, forgetPdf, setPending, download, printPdf, canShare, shareFile, saveToAccount, pinnedScrollbar, dragToPan, prepareDoc, isReady, firstPictures, showOpening } from './core.js';

const phone = matchMedia('(pointer:coarse)').matches, KEEP = phone ? 6 : 14; // pages kept rendered at once, so long documents stay light on memory
const CSS_UNITS = 96 / 72;

export function reader(root) {
  const body = el('div', { class: 'tool-body' });
  root.append(body);
  const st = { f: null, pages: [], zoom: 'width', scale: 1, rot: 0, cur: 1, rendered: new Set(), find: { q: '', hits: [], at: -1, text: [] }, nav: 0, hold: 0, panel: window.innerWidth > 900 };
  let ui = {}, stage, panel, io, thumbIo, lib;

  body.append(dropzone({ accept: 'application/pdf,.pdf,.docx,.xlsx,.xls', label: 'Select a PDF', onFiles: async ([file]) => {
    let done = () => {};
    try { if (!isReady(file)) { done = showOpening(body.querySelector('.dropzone')); await prepareDoc(file, 'read'); } if (!body.isConnected) return; st.f = await readPdf(file); st.pics = firstPictures(file); rememberPdf(file); st.savedId = file.savedId || null;
      if (st.f.xfa) { done(); const { xfaView } = await import('./xfa.js'); await xfaView(body, st.f, { toolId: 'read', again: () => { forgetPdf(); body.remove(); reader(root); } }); window.dispatchEvent(new CustomEvent('pdfmoosie:used')); return; }
      lib = await pdfjs(); await build(); done(); window.dispatchEvent(new CustomEvent('pdfmoosie:used')); } catch (e) { done(); document.body.classList.remove('reading-doc'); forgetPdf(); toast(e); body.remove(); reader(root); }
  } }));

  const posKey = () => 'pdftools.read.' + st.f.name + '.' + st.f.size;
  const total = () => st.f.pages;

  async function build() {
    const pdf = st.f.pdf;
    // toolbar
    ui.page = el('input', { class: 'input rd-pageno', type: 'number', min: 1, max: total(), value: 1, title: 'Page number', 'aria-label': 'Page number', onchange: () => { goTo(+ui.page.value); ui.page.blur(); }, onblur: () => { ui.page.value = st.cur; } });
    ui.zoom = select([['width', 'Fit width'], ['page', 'Fit page'], ['0.5', '50%'], ['0.75', '75%'], ['1', '100%'], ['1.25', '125%'], ['1.5', '150%'], ['2', '200%'], ['3', '300%']], 'width'); ui.zoom.title = 'Zoom'; ui.zoom.classList.add('rd-zoom');
    ui.zoom.addEventListener('change', () => { rezoom(() => { st.zoom = ui.zoom.value; }); });
    ui.q = el('input', { class: 'input rd-q', type: 'search', placeholder: 'Find in document', 'aria-label': 'Find in document' });
    ui.count = el('span', { class: 'rd-count' });
    let typing; ui.q.addEventListener('input', () => { clearTimeout(typing); typing = setTimeout(() => find(ui.q.value), 250); });
    ui.q.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); step(e.shiftKey ? -1 : 1); } });
    const setTools = (open) => { bar.classList.toggle('open', open); ui.tools.setAttribute('aria-expanded', String(open)); try { localStorage.setItem('pdftools.read.tools', open ? '1' : ''); } catch { /* private mode */ } measure(); };
    ui.tools = btn('Tools', { class: 'ghost rd-phone rd-toolsbtn', icon: 'chevron-down', title: 'Show or hide the tools', 'aria-expanded': 'false', onclick: () => setTools(!bar.classList.contains('open')) });
    ui.tools.setAttribute('aria-expanded', 'false');
    const bar = el('div', { class: 'toolbar rd-bar' },
      el('a', { class: 'btn icon ghost rd-phone rd-back', href: '#/', title: 'Back', 'aria-label': 'Back' }, icon('arrow-left', 18)),
      btn('', { class: 'icon ghost rd-more', icon: 'panel-left', title: 'Pages and bookmarks', onclick: () => { st.panel = !st.panel; wrap.classList.toggle('with-panel', st.panel); layout(true); } }),
      el('div', { class: 'rd-nav' }, btn('', { class: 'icon ghost', icon: 'chevron-up', title: 'Previous page', onclick: () => goTo(st.cur - 1) }), ui.page, el('span', { class: 'rd-of', text: 'of ' + total() }), btn('', { class: 'icon ghost', icon: 'chevron-down', title: 'Next page', onclick: () => goTo(st.cur + 1) })),
      el('div', { class: 'rd-zoomgrp rd-more' }, btn('', { class: 'icon ghost', icon: 'zoom-out', title: 'Zoom out', onclick: () => nudge(1 / 1.2) }), ui.zoom, btn('', { class: 'icon ghost', icon: 'zoom-in', title: 'Zoom in', onclick: () => nudge(1.2) })),
      el('div', { class: 'rd-find rd-more rd-findrow' }, icon('search', 16), ui.q, ui.count, btn('', { class: 'icon ghost', icon: 'chevron-up', title: 'Previous match', onclick: () => step(-1) }), btn('', { class: 'icon ghost', icon: 'chevron-down', title: 'Next match', onclick: () => step(1) })),
      el('div', { class: 'tb-end' }, ...[btn('', { class: 'icon ghost rd-phone rd-searchbtn', icon: 'search', title: 'Find', onclick: () => { const on = !bar.classList.contains('finding'); bar.classList.toggle('finding', on); measure(); if (on) ui.q.focus(); } }),
      btn('', { class: 'icon ghost rd-more rd-rot', icon: 'rotate-cw', title: 'Rotate view', onclick: () => { st.rot = (st.rot + 90) % 360; layout(true); } }),
      btn('', { class: 'icon ghost rd-night', icon: 'moon', title: 'Night mode', onclick: () => stage.classList.toggle('night') }),
      btn('', { class: 'icon ghost rd-more rd-focus', icon: 'maximize', title: 'Focus mode', onclick: focus }),
      btn('', { class: 'icon ghost rd-more', icon: 'printer', title: 'Print', onclick: print }),
      canShare(new Blob([st.f.bytes], { type: 'application/pdf' }), st.f.name) ? btn('', { class: 'icon ghost rd-more', icon: 'share-2', title: 'Share', onclick: () => shareFile(new Blob([st.f.bytes], { type: 'application/pdf' }), st.f.name) }) : null,
      btn('', { class: 'icon ghost rd-more', icon: 'download', title: 'Download', onclick: () => download(new Blob([st.f.bytes], { type: 'application/pdf' }), st.f.name) }),
      btn('', { class: 'icon ghost rd-more save-acct', icon: 'cloud-upload', title: 'Save to my account', onclick: (e) => { st.saveRec = st.saveRec || { name: st.f.name, blob: new Blob([st.f.bytes], { type: 'application/pdf' }) }; saveToAccount(st.saveRec, 'read', e.currentTarget); } }),
      btn('', { class: 'icon ghost rd-more', icon: 'file-plus', title: 'Open another file', onclick: () => { forgetPdf(); cleanup(); body.remove(); reader(root); } }),
      btn('Edit', { class: 'primary rd-more rd-edit', icon: 'square-pen', title: 'Edit this PDF', onclick: () => { const f = new File([st.f.bytes], st.f.name, { type: 'application/pdf' }); if (st.savedId) f.savedId = st.savedId; setPending(f); location.hash = '#/edit'; } }),
      ui.tools].filter(Boolean)));
    ui.bar = bar; bar.addEventListener('pointerdown', () => { st.barHold = Date.now() + 900; }); bar.addEventListener('focusin', () => { st.barHold = Date.now() + 900; bar.classList.remove('away'); });
    try { if (localStorage.getItem('pdftools.read.tools')) { bar.classList.add('open'); ui.tools.setAttribute('aria-expanded', 'true'); } } catch { /* private mode */ }
    document.body.classList.add('reading-doc');
    // side panel: thumbnails and bookmarks
    const thumbs = el('div', { class: 'rd-thumbs' }); const outlineBox = el('div', { class: 'rd-outline', hidden: true });
    const tabs = el('div', { class: 'tabs rd-tabs' });
    const showTab = (which) => { thumbs.hidden = which !== 'pages'; outlineBox.hidden = which !== 'marks'; [...tabs.children].forEach((b) => b.classList.toggle('on', b.dataset.t === which)); };
    panel = el('aside', { class: 'rd-panel', 'aria-label': 'Pages and bookmarks' }, tabs, thumbs, outlineBox);
    stage = el('div', { class: 'rd-stage' });
    const wrap = el('div', { class: 'rd' + (st.panel ? ' with-panel' : '') }, panel, stage);
    stage.addEventListener('copy', onCopy); stage.addEventListener('cut', onCopy);
    body.replaceChildren(bar, wrap); pinnedScrollbar(stage, wrap); dragToPan(stage, (n) => !n.closest('.rd-link, .textLayer span')); pinch();

    for (let n = 1; n <= total(); n++) {
      const page = await pdf.getPage(n);
      const p = { n, page, box: el('div', { class: 'rd-page', 'data-n': n, role: 'group', 'aria-label': 'Page ' + n }), thumb: el('button', { type: 'button', class: 'rd-thumb', title: 'Page ' + n, onclick: () => goTo(n) }, el('div', { class: 'rd-thumb-img' }), el('span', { text: n })) };
      p.box._p = p; p.thumb._p = p; st.pages.push(p); stage.append(p.box); thumbs.append(p.thumb);
    }
    io = new IntersectionObserver((es) => { for (const e of es) { const p = e.target._p; p.near = e.isIntersecting; if (p.near) paint(p); else p.task?.cancel(); } }, { rootMargin: '900px 0px' });
    thumbIo = new IntersectionObserver((es) => { for (const e of es) { const q = e.target._p; if (!e.isIntersecting || q.thumbDone) minis.delete(q); else { minis.add(q); pump(); } } }, { root: panel, rootMargin: '300px' });

    const b1 = btn('Pages', { class: 'tab', onclick: () => showTab('pages') }); b1.dataset.t = 'pages'; tabs.append(b1);
    try { const outline = st.f.outline || await pdf.getOutline(); if (outline && outline.length) { const b2 = btn('Bookmarks', { class: 'tab', onclick: () => showTab('marks') }); b2.dataset.t = 'marks'; tabs.append(b2); outlineBox.append(outlineList(outline)); } } catch { /* no bookmarks */ }
    showTab('pages');

    layout(false);
    for (const { n, canvas } of st.pics || []) { canvas.classList.add('rd-canvas'); st.pages[n - 1]?.box.append(canvas); } st.pics = null;
    st.pages.forEach((p) => { io.observe(p.box); thumbIo.observe(p.thumb); }); // observe only once pages have their real size
    window.addEventListener('scroll', onScroll, { passive: true }); window.addEventListener('resize', onResize); document.addEventListener('keydown', onKey);
    let saved = 0; try { saved = +localStorage.getItem(posKey()) || 0; } catch { /* storage unavailable */ }
    // Opened from a search result: straight to that page, with the words marked.
    const go = st.f.file?.found; if (go) { delete st.f.file.found; goTo(go.page, true); ui.q.value = go.q; st.find.pick = [go.page, go.nth]; find(go.q); return; }
    if (saved > 1 && saved <= total()) { goTo(saved, true); toast(`Picked up where you left off, on page ${saved}.`, 'info'); }
  }

  const alive = () => stage && stage.isConnected;
  function cleanup() { window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onResize); document.removeEventListener('keydown', onKey); if (!document.querySelector('.rd-stage')) document.body.classList.remove('reading-focus', 'reading-doc'); /* another document may already be open */ io?.disconnect(); thumbIo?.disconnect(); }
  function onKey(e) {
    if (!alive()) return cleanup();
    const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') { e.preventDefault(); ui.q.focus(); ui.q.select(); }
    else if (e.key === 'Escape' && document.body.classList.contains('reading-focus')) focus();
    else if (!typing && (e.key === '+' || e.key === '=')) nudge(1.2);
    else if (!typing && e.key === '-') nudge(1 / 1.2);
    else if (!typing && (e.key === 'ArrowRight' || e.key === 'PageDown')) { e.preventDefault(); goTo(st.cur + 1); }
    else if (!typing && (e.key === 'ArrowLeft' || e.key === 'PageUp')) { e.preventDefault(); goTo(st.cur - 1); }
  }
  let rz, wide = window.innerWidth; function onResize() { if (!alive()) return cleanup(); if (window.innerWidth === wide && st.zoom === 'width') return; /* only the phone's address bar moved */ wide = window.innerWidth; clearTimeout(rz); rz = setTimeout(() => { if (st.zoom === 'width' || st.zoom === 'page') layout(true); }, 150); }
  let ticking = false;
  function onScroll() {
    { const y = window.scrollY; if (Math.abs(y - (st.flingY ?? y)) > window.innerHeight * 0.6) st.fling = Date.now() + 230; st.flingY = y; }
    // On a phone the slim bar slides away while reading down and comes back on the way up, unless it is being used.
    if (ui.bar && matchMedia('(max-width:700px)').matches) { const y = window.scrollY, d = y - (st.lastY ?? y); st.lastY = y; const busy = Date.now() < (st.barHold || 0) || ui.bar.classList.contains('open') || ui.bar.classList.contains('finding') || st.panel || (ui.bar.contains(document.activeElement) && /^(INPUT|SELECT)$/.test(document.activeElement.tagName));
      if (busy || y < 80 || d < -6) ui.bar.classList.remove('away'); else if (d > 6) ui.bar.classList.add('away'); }
    else ui.bar?.classList.remove('away');
    if (!alive()) return cleanup(); if (ticking) return; ticking = true;
    requestAnimationFrame(() => {
      ticking = false; if (Date.now() < st.hold) return; // mid-glide: the target page is already the current one
      const mid = window.innerHeight * 0.4; let cur = st.cur;
      for (const p of st.pages) { const r = p.box.getBoundingClientRect(); if (r.top <= mid && r.bottom > mid) { cur = p.n; break; } }
      if (cur !== st.cur) setCur(cur);
    });
  }
  function setCur(n) {
    st.cur = n; if (document.activeElement !== ui.page) ui.page.value = n; // never overwrite a page number while it is being typed
    try { localStorage.setItem(posKey(), n); localStorage.setItem(posKey().replace('.read.', '.readof.'), total()); } catch { /* storage unavailable */ }
    for (const p of st.pages) p.thumb.classList.toggle('on', p.n === n);
    const t = st.pages[n - 1].thumb; if (st.panel && panel.offsetParent) { const pr = panel.getBoundingClientRect(), tr = t.getBoundingClientRect(); if (tr.top < pr.top + 40 || tr.bottom > pr.bottom) panel.scrollTop += tr.top - pr.top - pr.height / 2; }
  }
  function goTo(n, instant) {
    st.nav++; n = Math.max(1, Math.min(total(), Math.round(n) || 1)); const p = st.pages[n - 1];
    // Glide only to the neighbouring page. Longer jumps are instant, so pages in between are not drawn for nothing.
    const smooth = !instant && Math.abs(n - st.cur) <= 1; st.hold = smooth ? Date.now() + 700 : 0;
    const y = p.box.getBoundingClientRect().top + window.scrollY - barHeight() - 8; window.scrollTo({ top: y, behavior: smooth ? 'smooth' : 'auto' }); if (!smooth) st.flingY = window.scrollY; /* a jump made here is not a fling: the page is drawn at once */ setCur(n);
  }
  const barHeight = () => { const b = body.querySelector('.rd-bar'); const r = b.getBoundingClientRect(); return r.bottom > 0 ? r.bottom : r.height; };
  // Files joined together can have pages of very different sizes, such as a letter and a large photo. A page wider than the first one is shown at the first one's
  // width, so every page fits the screen when zoomed out. On a computer an ordinary sideways page keeps its size.
  const plainVp = (p, scale) => p.page.getViewport({ scale, rotation: (p.page.rotate + st.rot) % 360 });
  const vp = (p, scale) => { const first = plainVp(st.pages[0], 1).width, w = plainVp(p, 1).width; return plainVp(p, w > first * (small() ? 1.01 : 1.5) ? scale * first / w : scale); };

  // Where the side panel starts: just under the toolbar, whatever its height is at the moment.
  function measure() { const tb = body.querySelector('.rd-bar'); if (tb) body.style.setProperty('--rd-top', tb.offsetHeight + parseFloat(getComputedStyle(tb).top || 8) + 10 + 'px'); }
  function layout(keepPage) {
    measure();
    const here = st.cur; const first = vp(st.pages[0], 1); const avail = Math.max(200, stage.clientWidth - 20);
    if (st.zoom === 'width') st.scale = avail / first.width;
    else if (st.zoom === 'page') st.scale = Math.min(avail / first.width, (window.innerHeight - barHeight() - 30) / first.height);
    else st.scale = +st.zoom * CSS_UNITS;
    for (const p of st.pages) { const v = vp(p, st.scale); p.box.style.width = Math.floor(v.width) + 'px'; p.box.style.height = Math.floor(v.height) + 'px'; p.stale = true; }
    for (const p of st.pages) if (p.near) paint(p);
    if (keepPage) goTo(here, true);
  }
  // Zoom to an exact size and show it in the zoom list ("138%"), or back to fit width.
  function setZoom(z) { st.zoom = z === 'width' ? z : String(z); if (z !== 'width' && ![...ui.zoom.options].some((o) => o.value === st.zoom)) { let o = ui.zoom.querySelector('[data-custom]'); if (!o) { o = el('option', { 'data-custom': '1' }); ui.zoom.append(o); } o.value = st.zoom; o.textContent = Math.round(z * 100) + '%'; } ui.zoom.value = st.zoom; }
  function nudge(k) { rezoom(() => setZoom(Math.max(0.25, Math.min(5, (st.scale / CSS_UNITS) * k)))); }
  // Zooming from the buttons, the list or the keyboard leaves the screen where it is: what is at the top stays at the top, and the sides grow evenly.
  function rezoom(change) { const s = stage.getBoundingClientRect(), x = s.left + s.width / 2, y = Math.max(barHeight() + 8, st.pages[0].box.getBoundingClientRect().top), g = pinchStart(x, y); st.nav++; st.hold = st.barHold = Date.now() + 400; change(); layout(false); keepSpot(g, x, y); if (st.zoom === 'page' && g.fy > 0.02) goTo(g.p.n, true); }

  /* ----- pinch to zoom: two fingers on a phone or tablet, or a pinch on a laptop trackpad ----- */
  const fitScale = () => Math.max(200, stage.clientWidth - 20) / vp(st.pages[0], 1).width;
  function pinchStart(x, y) { return { ...spotAt(x, y), from: st.scale, fit: fitScale(), sizes: st.pages.map((p) => { const v = vp(p, 1); return [v.width, v.height]; }) }; }
  // The same way Edit PDF does it, which is known to work on iPhones: only the finger positions are used, and the pages themselves grow and shrink.
  // Each step starts from where the page is at that moment, never from where the pinch began, so a phone that scrolls a little by itself is not fought (that looked like jumping).
  function pinchTo(g, scale, x, y) {
    const to = Math.max(small() ? Math.min(g.fit, g.from) : CSS_UNITS * 0.25, Math.min(CSS_UNITS * 5, scale)); if (to === st.scale) return;
    st.scale = to; st.hold = st.barHold = Date.now() + 400; const spot = spotAt(x, y);
    st.pages.forEach((p, i) => { p.box.style.width = Math.floor(g.sizes[i][0] * st.scale) + 'px'; p.box.style.height = Math.floor(g.sizes[i][1] * st.scale) + 'px'; p.stale = true; });
    keepSpot(spot, x, y);
  }
  // The point of the document that is at x, y right now.
  function spotAt(x, y) {
    let best = null, gap = Infinity, box = null; for (const p of st.pages) { const r = p.box.getBoundingClientRect(), d = Math.max(r.top - y, y - r.bottom, 0); if (d < gap) { gap = d; best = p; box = r; } if (!d) break; }
    return { p: best, fx: (x - box.left) / box.width, fy: (y - box.top) / box.height };
  }
  const small = () => stage.clientWidth < 700;
  function keepSpot(g, x, y) { const r = g.p.box.getBoundingClientRect(); stage.scrollLeft += r.left + g.fx * r.width - x; window.scrollBy({ top: r.top + g.fy * r.height - y, behavior: 'instant' }); }
  function pinchEnd(g, x, y) { stage.classList.remove('pinching'); st.pinching = false; const spot = spotAt(x, y); setZoom(small() && st.scale <= g.fit * 1.01 ? 'width' : st.scale / CSS_UNITS); layout(false); keepSpot(spot, x, y); }
  function pinch() {
    let g = null, x = 0, y = 0, want = 0, raf = 0;
    const begin = () => { g = pinchStart(x, y); stage.classList.add('pinching'); st.pinching = true; };
    const end = () => { if (!g) return; cancelAnimationFrame(raf); raf = 0; if (want) pinchTo(g, want, x, y); pinchEnd(g, x, y); g = null; want = 0; };
    const draw = () => { raf = 0; if (g) pinchTo(g, want, x, y); };
    // Fingers: the shared pinch, which only stretches the pages until the fingers lift. The trackpad pinch further down resizes them step by step.
    let rest = 0; const fingers = pinchZoom(stage, { boxes: () => st.pages.map((p) => p.box), scale: () => st.scale, limits: (now) => [small() ? Math.min(fitScale(), now) : CSS_UNITS * 0.25, CSS_UNITS * 5], start: () => { clearTimeout(rest); st.pinching = true; st.nav++; st.hold = st.barHold = Date.now() + 1e5; },
      commit: (to) => { st.hold = st.barHold = Date.now() + 400; setZoom(small() && to <= fitScale() * 1.01 ? 'width' : to / CSS_UNITS); layout(false); clearTimeout(rest); rest = setTimeout(() => { st.pinching = false; pump(); onScroll(); }, 140); } });
    // Zoomed in, one finger moves the page in any direction. Phones lock a drag to straight up or straight across here, so slanted drags are moved by hand, with a glide at the end.
    let drag = null, glide = 0; const move = (dx, dy) => { stage.scrollLeft -= dx; window.scrollBy({ top: -dy, behavior: 'instant' }); };
    stage.addEventListener('touchstart', (e) => { cancelAnimationFrame(glide); const t = e.touches[0]; drag = e.touches.length === 1 && stage.scrollWidth > stage.clientWidth + 4 ? { x: t.clientX, y: t.clientY, on: null, vx: 0, vy: 0, t: e.timeStamp } : null; }, { passive: true });
    stage.addEventListener('touchmove', (e) => {
      if (e.touches.length !== 1 || g || fingers.active || !drag) { drag = null; return; } const t = e.touches[0], dx = t.clientX - drag.x, dy = t.clientY - drag.y;
      if (drag.on === null) { const a = Math.abs(dx), b = Math.abs(dy); if (a + b < 3) return; drag.on = e.cancelable && Math.min(a, b) > Math.max(a, b) * 0.2 && !String(getSelection()); }
      if (!drag.on) return; if (e.cancelable) e.preventDefault(); const dt = Math.max(1, e.timeStamp - drag.t); drag.vx = 0.6 * drag.vx + 0.4 * dx / dt; drag.vy = 0.6 * drag.vy + 0.4 * dy / dt; drag.x = t.clientX; drag.y = t.clientY; drag.t = e.timeStamp; move(dx, dy);
    }, { passive: false });
    stage.addEventListener('touchend', (e) => { const d = drag; drag = null; if (!d?.on || e.touches.length || e.timeStamp - d.t > 80) return; let last = performance.now(); const step = (now) => { const dt = Math.min(40, now - last); last = now; const f = Math.pow(0.997, dt); d.vx *= f; d.vy *= f; if (Math.hypot(d.vx, d.vy) < 0.03 || !alive()) return; move(d.vx * dt, d.vy * dt); glide = requestAnimationFrame(step); }; glide = requestAnimationFrame(step); });
    let pad; stage.addEventListener('wheel', (e) => { if (!e.ctrlKey) return; e.preventDefault(); x = e.clientX; y = e.clientY; if (!g) { begin(); want = st.scale; } want *= Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) / 120); want = Math.max(CSS_UNITS * 0.2, Math.min(CSS_UNITS * 5, want)); raf ||= requestAnimationFrame(draw); clearTimeout(pad); pad = setTimeout(end, 180); }, { passive: false });
  }

  // Pages wait their turn, the one on screen first, and a page scrolled past before it was finished is dropped, so a fast scroll through a heavy scan never leaves a blank page.
  const turn = new Set(), minis = new Set(); let drawing = 0;
  function paint(p) { if (p.busy || (!p.stale && st.rendered.has(p))) return; turn.add(p); pump(); }
  function pump() {
    if (st.pinching) return; // a page is never redrawn under the fingers: the phone would lose track of them. It is redrawn when they lift.
    const rest = (st.fling || 0) - Date.now(); if (rest > 0) { clearTimeout(st.later); st.later = setTimeout(pump, rest + 5); return; } // mid-fling: wait until it settles instead of decoding every picture that flies past
    while (drawing < 1 && turn.size) {
      const mid = window.innerHeight / 2, away = (q) => { const r = q.box.getBoundingClientRect(); return Math.max(r.top - mid, mid - r.bottom, 0); };
      const near = [...turn].filter((q) => q.near); if (!near.length) { turn.clear(); break; }
      const next = near.reduce((a, b) => (away(b) < away(a) ? b : a)); turn.delete(next); drawing++; paintNow(next).finally(() => { drawing--; pump(); });
    }
    // The small pictures in the side panel come last, one at a time, the ones in view first.
    if (!drawing && minis.size && alive()) { const seen = [...minis].filter((q) => { const r = q.thumb.getBoundingClientRect(); return r.height && r.bottom > -300 && r.top < window.innerHeight + 300; }); const q = seen[0]; if (!q) return; minis.delete(q); drawing++; paintThumb(q).finally(() => { drawing--; pump(); }); }
  }
  async function paintNow(p) {
    p.busy = true; p.stale = false; const scale = st.scale;
    try {
      const v = vp(p, scale); const dpr = Math.min(2.5, window.devicePixelRatio || 1); const k = Math.min(dpr, Math.sqrt((phone ? 5e6 : 9e6) / (v.width * v.height)));
      const canvas = el('canvas', { class: 'rd-canvas' }); canvas.width = Math.floor(v.width * k); canvas.height = Math.floor(v.height * k);
      const ctx = canvas.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
      p.task = p.page.render({ canvasContext: ctx, viewport: vp(p, scale * k) }); try { await p.task.promise; } finally { p.task = null; }
      const textBox = el('div', { class: 'textLayer' }); textBox.style.setProperty('--scale-factor', v.scale);
      const tl = new lib.TextLayer({ textContentSource: p.page.streamTextContent({ includeMarkedContent: false }), container: textBox, viewport: v });
      await tl.render(); p.divs = tl.textDivs; p.strs = tl.textContentItemsStr;
      const links = el('div', { class: 'rd-links' });
      for (const a of await p.page.getAnnotations()) {
        if (a.subtype !== 'Link' || !a.rect || !(a.url || a.dest)) continue;
        const [x1, y1, x2, y2] = v.convertToViewportRectangle(a.rect);
        const link = el('a', { class: 'rd-link', title: a.url || 'Go to page', style: { left: Math.min(x1, x2) + 'px', top: Math.min(y1, y2) + 'px', width: Math.abs(x2 - x1) + 'px', height: Math.abs(y2 - y1) + 'px' } });
        if (a.url && /^(https?:|mailto:)/i.test(a.url)) { link.href = a.url; link.target = '_blank'; link.rel = 'noopener noreferrer'; } else if (a.dest) { link.href = '#'; link.addEventListener('click', (e) => { e.preventDefault(); toDest(a.dest); }); } else continue;
        links.append(link);
      }
      while (st.pinching && alive()) await new Promise((ok) => setTimeout(ok, 60)); // never swapped under the fingers
      if (scale !== st.scale) { p.stale = true; } // zoom changed while drawing
      swapPicture(p.box, canvas, [textBox, links]); st.rendered.add(p); markPage(p); trim();
    } catch { p.stale = true; }
    p.busy = false; if (p.stale && p.near) paint(p);
  }
  function trim() {
    if (st.rendered.size <= KEEP) return;
    const far = [...st.rendered].filter((p) => !p.near).sort((a, b) => Math.abs(b.n - st.cur) - Math.abs(a.n - st.cur));
    for (const p of far.slice(0, st.rendered.size - KEEP)) { for (const c of p.box.querySelectorAll('canvas')) c.width = c.height = 0; p.box.replaceChildren(); p.divs = null; st.rendered.delete(p); p.stale = true; }
  }
  async function paintThumb(p) {
    p.thumbDone = true; const drawn = !st.rot && !p.stale && p.box.querySelector('.rd-canvas'); if (drawn && drawn.width) { const c = el('canvas'); c.width = 180; c.height = Math.round(180 * drawn.height / drawn.width); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(drawn, 0, 0, c.width, c.height); p.thumb.firstChild.replaceChildren(c); return; }
    try { const v = p.page.getViewport({ scale: 1 }); const s = 120 / v.width; const v2 = p.page.getViewport({ scale: s * 1.5 }); const c = el('canvas'); c.width = Math.floor(v2.width); c.height = Math.floor(v2.height); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); await p.page.render({ canvasContext: g, viewport: v2 }).promise; p.thumb.firstChild.replaceChildren(c); } catch { /* thumbnail is optional */ }
  }

  /* ----- bookmarks and internal links ----- */
  async function toDest(dest) {
    try { const d = typeof dest === 'string' ? await st.f.pdf.getDestination(dest) : dest; if (!d) return; const ref = d[0]; const idx = typeof ref === 'object' ? await st.f.pdf.getPageIndex(ref) : ref; goTo(idx + 1); } catch { /* broken link in the document */ }
  }
  function outlineList(items) {
    return el('ul', {}, items.map((it) => el('li', {}, el('button', { type: 'button', class: 'rd-mark', text: it.title, onclick: () => (it.dest ? toDest(it.dest) : it.url && /^https?:/i.test(it.url) ? window.open(it.url, '_blank', 'noopener') : null) }), it.items && it.items.length ? outlineList(it.items) : null)));
  }

  /* ----- search ----- */
  async function pageText(i) {
    if (!st.find.text[i]) {
      const p = st.pages[i]; const items = (await p.page.getTextContent()).items.filter((x) => x.str !== undefined);
      const strs = items.map((x) => x.str); const eol = items.map((x) => x.hasEOL);
      // one string per page, remembering where each text piece starts so matches can be mapped back onto the page
      let s = ''; const starts = []; strs.forEach((t, k) => { starts.push(s.length); s += t; if (eol[k] && !/\s$/.test(t)) s += ' '; });
      // What is typed into form boxes and added as text notes is not part of the page's own text, so it is read separately.
      st.find.text[i] = { e: easy(s), starts, lens: strs.map((t) => t.length), fields: await filledIn(p.page) };
    }
    return st.find.text[i];
  }
  async function find(q) {
    q = q.trim(); const f = st.find; f.q = q; f.hits = []; f.at = -1; const token = (f.token = {});
    if (q.length < 2) { ui.count.textContent = ''; st.pages.forEach(markPage); return; }
    ui.count.textContent = 'Searching…';
    for (let i = 0; i < total(); i++) { const t = await pageText(i); if (f.token !== token) return; for (const [at, end] of findIn(t.e, q)) f.hits.push({ page: i, at, end }); t.fields.forEach((x, k) => { if (findIn(x.e, q).length) f.hits.push({ page: i, field: k }); }); }
    if (!f.hits.length) { ui.count.textContent = 'No matches'; st.pages.forEach(markPage); return; }
    const from = f.pick ? ((i) => (i < 0 ? -1 : f.hits[i + f.pick[1]]?.page === f.pick[0] - 1 ? i + f.pick[1] : i))(f.hits.findIndex((h) => h.page === f.pick[0] - 1)) : f.hits.findIndex((h) => h.page >= st.cur - 1); f.pick = null; f.at = from < 0 || !f.hits[from] ? 0 : from; show();
  }
  function step(d) { const f = st.find; if (!f.hits.length) { if (ui.q.value.trim().length >= 2 && f.q !== ui.q.value.trim()) find(ui.q.value); return; } f.at = (f.at + d + f.hits.length) % f.hits.length; show(); }
  function show() {
    const f = st.find; const h = f.hits[f.at]; ui.count.textContent = `${f.at + 1} of ${f.hits.length}`; st.pages.forEach(markPage);
    const p = st.pages[h.page]; const mine = ++st.nav; const reveal = (tries) => { if (st.nav !== mine) return; /* the reader has moved on since */ const m = p.box.querySelector('.rd-hit.cur'); if (m) { const r = m.getBoundingClientRect(); window.scrollTo({ top: r.top + window.scrollY - barHeight() - window.innerHeight * 0.25, behavior: 'smooth' }); } else if (tries > 0) setTimeout(() => reveal(tries - 1), 150); };
    if (!p.divs) { goTo(h.page + 1, true); st.nav = mine; } reveal(20);
  }
  // Wrap the matched characters of a rendered page in highlight spans.
  function markPage(p) {
    if (!p.divs) return; const f = st.find; const t = st.find.text[p.n - 1];
    p.divs.forEach((d, k) => { if (d.dataset.marked) { d.textContent = p.strs[k]; delete d.dataset.marked; } });
    p.box.querySelectorAll('.rd-field').forEach((n) => n.remove()); if (!f.q || !t) return;
    const cur = f.hits[f.at], v = vp(p, st.scale);
    f.hits.forEach((h) => { if (h.page !== p.n - 1 || h.field === undefined) return; for (const [k, box] of t.fields[h.field].rects.entries()) { const [x1, y1, x2, y2] = v.convertToViewportRectangle(box); p.box.append(el('div', { class: 'rd-hit rd-field' + (h === cur && !k ? ' cur' : ''), style: { left: Math.min(x1, x2) + 'px', top: Math.min(y1, y2) + 'px', width: Math.abs(x2 - x1) + 'px', height: Math.abs(y2 - y1) + 'px' } })); } });
    if (t.starts.length !== p.divs.length) return;
    f.hits.forEach((h) => {
      if (h.page !== p.n - 1 || h.field !== undefined) return; const a = h.at, b = h.end;
      t.starts.forEach((s0, k) => { const s1 = s0 + t.lens[k]; if (s1 <= a || s0 >= b) return; (p.divs[k]._r ||= []).push([Math.max(a, s0) - s0, Math.min(b, s1) - s0, h === cur]); });
    });
    p.divs.forEach((d, k) => {
      if (!d._r) return; const str = p.strs[k]; const parts = []; let at = 0;
      for (const [a, b, c] of d._r.sort((x, y) => x[0] - y[0])) { if (a > at) parts.push(str.slice(at, a)); parts.push(el('span', { class: 'rd-hit' + (c ? ' cur' : ''), text: str.slice(a, b) })); at = b; }
      if (at < str.length) parts.push(str.slice(at)); d.replaceChildren(...parts); d.dataset.marked = '1'; d._r = null;
    });
  }

  /* ----- focus mode and print ----- */
  function focus() {
    const on = !document.body.classList.contains('reading-focus'); document.body.classList.toggle('reading-focus', on);
    if (on) document.documentElement.requestFullscreen?.().catch(() => {}); else if (document.fullscreenElement) document.exitFullscreen?.();
    setTimeout(() => layout(true), 200);
  }
  const LOCKED = (what) => [what, 'info', ['Unlock PDF', () => { setPending(new File([st.f.bytes], st.f.name, { type: 'application/pdf' })); location.hash = '#/unlock'; }]];
  const print = () => st.f.noPrint ? toast(...LOCKED('Printing is switched off in this protected file.')) : printPdf(st.f.bytes, st.f.password);
  const onCopy = (e) => { if (!st.f.noCopy || !String(getSelection())) return; e.preventDefault(); toast(...LOCKED('Copying text is switched off in this protected file.')); };
}
