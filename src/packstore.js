// Where paperwork packs are kept: in this browser only. A file of its own, so signing out and freeing up space can clear them without loading the PDF engine.
const DAYS = 30, DB = 'pdfmoosie-packs';
const db = () => new Promise((ok, no) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore('packs', { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
export const tx = async (mode, fn) => { const d = await db(); try { return await new Promise((ok, no) => { const q = d.transaction('packs', mode), r = fn(q.objectStore('packs')); q.oncomplete = () => ok(r?.result); q.onerror = q.onabort = () => no(q.error); }); } finally { d.close(); } };
export async function packList() { try { const all = await tx('readonly', (s) => s.getAll()), old = Date.now() - DAYS * 864e5; for (const p of all) if (p.when < old) await tx('readwrite', (s) => s.delete(p.id)); return all.filter((p) => p.when >= old).sort((a, b) => b.when - a.when); } catch { return []; } }
export const packsClear = async () => { try { await tx('readwrite', (s) => s.clear()); } catch { /* nothing kept */ } };
