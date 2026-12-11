// PDFMoosie extension. It opens PDFMoosie and, when asked, hands it the PDF the person chose. It reads no page content and sends nothing anywhere else.
const BASE = '__BASE__';
const LIMIT = 60 * 1024 * 1024; // larger files are better downloaded first
const waiting = new Map(); // tab id -> { name, type, parts } for the PDFMoosie tab that was just opened

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    const pdf = ['*://*/*.pdf', '*://*/*.pdf?*', '*://*/*.PDF', '*://*/*.PDF?*'];
    chrome.contextMenus.create({ id: 'open-link', title: chrome.i18n.getMessage('openIn'), contexts: ['link'], targetUrlPatterns: pdf });
    chrome.contextMenus.create({ id: 'open-page', title: chrome.i18n.getMessage('openIn'), contexts: ['page', 'frame'], documentUrlPatterns: pdf });
  });
});

const nameOf = (url, res) => {
  const cd = res && res.headers.get('content-disposition'); const m = cd && /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(cd);
  let n = ''; try { n = decodeURIComponent(m ? m[1] : new URL(url).pathname.split('/').pop() || ''); } catch { n = ''; }
  n = n.replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').trim().slice(0, 120) || 'document.pdf'; return /\.pdf$/i.test(n) ? n : n + '.pdf';
};
const fail = (why) => chrome.tabs.create({ url: chrome.runtime.getURL('failed.html') + '?why=' + encodeURIComponent(why) });

async function openPdf(url) {
  if (!/^https?:/i.test(url)) return fail('local');
  // First as the person's own browser would ask for it. A link to another site is often only readable without sign-in details, so that is tried next.
  let res; for (const credentials of ['include', 'omit']) { try { res = await fetch(url, { credentials, cache: credentials === 'include' ? 'force-cache' : 'default' }); if (res.ok) break; } catch { res = null; } }
  if (!res || !res.ok) return fail('blocked');
  if (+res.headers.get('content-length') > LIMIT) return fail('large');
  const bytes = new Uint8Array(await res.arrayBuffer()); if (bytes.length > LIMIT) return fail('large');
  if (String.fromCharCode(...bytes.subarray(0, 1024)).indexOf('%PDF-') < 0) return fail('notpdf');
  // Sent to the PDFMoosie tab in pieces, as text, because that is the only form a message between the two can take.
  const parts = []; const STEP = 3 * 256 * 1024;
  for (let i = 0; i < bytes.length; i += STEP) { let s = ''; const piece = bytes.subarray(i, i + STEP); for (let j = 0; j < piece.length; j += 0x8000) s += String.fromCharCode.apply(null, piece.subarray(j, j + 0x8000)); parts.push(btoa(s)); }
  const tab = await chrome.tabs.create({ url: BASE + '/' });
  waiting.set(tab.id, { name: nameOf(url, res), type: 'application/pdf', parts });
}

chrome.contextMenus.onClicked.addListener((info) => { openPdf(info.menuItemId === 'open-link' ? info.linkUrl : (info.frameUrl || info.pageUrl)); });
chrome.tabs.onRemoved.addListener((id) => waiting.delete(id));

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (msg && msg.type === 'open' && typeof msg.url === 'string' && !sender.tab) { openPdf(msg.url); reply({ ok: true }); return; }
  // Only the PDFMoosie tab this extension opened is given the file.
  if (!sender.tab || !sender.url || !sender.url.startsWith(BASE + '/')) return;
  const w = waiting.get(sender.tab.id);
  if (msg && msg.type === 'pending') { reply(w ? { name: w.name, type: w.type, count: w.parts.length } : null); return; }
  if (msg && msg.type === 'part' && w) { reply(w.parts[msg.i] || null); if (msg.i >= w.parts.length - 1) waiting.delete(sender.tab.id); return; }
  reply(null);
});
