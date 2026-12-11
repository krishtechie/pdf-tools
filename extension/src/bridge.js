// Runs only on PDFMoosie's own pages. If this tab was opened by the extension with a PDF, it hands that PDF to the page. Nothing else is read or changed.
(async () => {
  let info; try { info = await chrome.runtime.sendMessage({ type: 'pending' }); } catch { return; }
  if (!info || !info.count) return;
  const chunks = []; let size = 0;
  for (let i = 0; i < info.count; i++) { const b64 = await chrome.runtime.sendMessage({ type: 'part', i }); if (typeof b64 !== 'string') return; const bin = atob(b64); const u = new Uint8Array(bin.length); for (let j = 0; j < bin.length; j++) u[j] = bin.charCodeAt(j); chunks.push(u); size += u.length; }
  const all = new Uint8Array(size); let at = 0; for (const c of chunks) { all.set(c, at); at += c.length; }
  // The page says when it is ready to take a file; until then, keep offering.
  let done = false, tries = 0;
  const offer = () => { if (done || tries++ > 60) return; window.postMessage({ type: 'pdfmoosie-ext:hello' }, location.origin); setTimeout(offer, 250); };
  window.addEventListener('message', (e) => { if (e.source !== window || e.origin !== location.origin || done || !e.data || e.data.type !== 'pdfmoosie-ext:ready') return; done = true; const buf = all.buffer; window.postMessage({ type: 'pdfmoosie-ext:file', name: info.name, mime: info.type, buffer: buf }, location.origin, [buf]); });
  offer();
})();
