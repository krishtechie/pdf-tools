// Clean web addresses for the tools and public pages, e.g. pdfmoosie.com/merge-pdf instead of pdfmoosie.com/#/merge.
// Search engines index these addresses; each has its own page with its own title, description and help text (see seo.js).
// Account pages (sign in, dashboard, settings) keep the #/ form: they are private and not meant for search results.

import { GUIDES } from './guides-data.js';

export const SLUGS = {
  read: 'read-pdf', compare: 'compare-pdf', merge: 'merge-pdf', split: 'split-pdf', organize: 'organize-pdf', rotate: 'rotate-pdf', crop: 'crop-pdf',
  'delete-pages': 'delete-pdf-pages', 'extract-pages': 'extract-pdf-pages', 'insert-pages': 'insert-pdf-pages',
  edit: 'edit-pdf', sign: 'sign-pdf', forms: 'fill-pdf-form', watermark: 'add-watermark-to-pdf', numbers: 'add-page-numbers-to-pdf',
  'header-footer': 'add-header-and-footer-to-pdf', redact: 'redact-pdf', compress: 'compress-pdf', 'compress-image': 'compress-image', 'compress-office': 'compress-word-powerpoint-excel', ocr: 'ocr-pdf', flatten: 'flatten-pdf',
  'jpg-to-pdf': 'jpg-to-pdf', scan: 'scan-to-pdf', pack: 'paperwork-pack', 'word-to-pdf': 'word-to-pdf', 'excel-to-pdf': 'excel-to-pdf', 'text-to-pdf': 'text-to-pdf', 'pdf-to-jpg': 'pdf-to-jpg', 'pdf-to-text': 'pdf-to-text',
  'pdf-to-ppt': 'pdf-to-powerpoint', protect: 'protect-pdf', metadata: 'remove-pdf-metadata', unlock: 'unlock-pdf',
  'listen': 'listen-to-pdf', 'search-many': 'search-multiple-pdfs', 'word-count': 'pdf-word-count', 'print-check': 'pdf-print-check', 'access-check': 'pdf-accessibility-checker', 'reverse': 'reverse-pdf-pages', 'nup': 'pdf-pages-per-sheet', 'booklet': 'pdf-booklet', 'resize-pages': 'resize-pdf-pages', 'margins': 'add-margins-to-pdf', 'split-half': 'split-pdf-pages-in-half', 'mix': 'mix-pdf-pages', 'split-size': 'split-pdf-by-size', 'split-stack': 'split-scanned-pdf', 'remove-blank': 'remove-blank-pages-from-pdf', 'remove-repeats': 'remove-duplicate-pages-from-pdf', 'flip': 'flip-pdf-pages', 'long-page': 'pdf-to-one-long-page', 'bookmarks': 'add-bookmarks-to-pdf', 'bates': 'bates-numbering', 'letterhead': 'add-letterhead-to-pdf', 'id-copy': 'watermark-id-copy', 'attach': 'attach-files-to-pdf', 'properties': 'edit-pdf-properties', 'remove-comments': 'remove-comments-from-pdf', 'form-maker': 'create-fillable-pdf', 'fill-many': 'fill-pdf-from-excel', 'form-answers': 'pdf-form-data-to-excel', 'copy-answers': 'copy-pdf-form-answers', 'grayscale': 'convert-pdf-to-grayscale', 'straighten': 'straighten-pdf', 'clean-scan': 'clean-scanned-pdf', 'repair': 'repair-pdf', 'pdf-to-word': 'pdf-to-word', 'pdf-to-excel': 'pdf-to-excel', 'pdf-to-epub': 'pdf-to-epub', 'pdf-to-markdown': 'pdf-to-markdown', 'extract-images': 'extract-images-from-pdf', 'extract-files': 'extract-attachments-from-pdf', 'email-to-pdf': 'eml-to-pdf', 'html-to-pdf': 'html-to-pdf', 'markdown-to-pdf': 'markdown-to-pdf', 'convert-image': 'convert-image', 'resize-image': 'resize-image', 'id-photo': 'id-photo-maker', 'hide-in-photo': 'blur-image', 'photo-details': 'remove-photo-location', 'image-to-text': 'image-to-text', 'signature-maker': 'transparent-signature', 'qr-code': 'qr-code-generator', 'digital-sign': 'digital-signature-pdf', 'check-signatures': 'verify-pdf-signature', 'safe-to-send': 'check-pdf-before-sending', 'remove-hidden': 'remove-hidden-data-from-pdf', 'fingerprint': 'file-checksum',
  about: 'about', privacy: 'privacy', terms: 'terms', guides: 'guides',
  ...Object.fromEntries(GUIDES.map((g) => ['guide-' + g.key, g.slug])),
};

// Extra addresses that open an existing tool, already set up for one kind of file.
export const ALIASES = {
  'png-to-pdf': { id: 'jpg-to-pdf', preset: { from: 'png' } },
  'webp-to-pdf': { id: 'jpg-to-pdf', preset: { from: 'webp' } },
  'gif-to-pdf': { id: 'jpg-to-pdf', preset: { from: 'gif' } },
  'bmp-to-pdf': { id: 'jpg-to-pdf', preset: { from: 'bmp' } },
  'tiff-to-pdf': { id: 'jpg-to-pdf', preset: { from: 'tiff' } },
  'heic-to-pdf': { id: 'jpg-to-pdf', preset: { from: 'heic' } },
  'pdf-to-png': { id: 'pdf-to-jpg', preset: { fmt: 'png' } },
};

const BY_SLUG = Object.fromEntries(Object.entries(SLUGS).map(([id, slug]) => [slug, { id, slug }]));
for (const [slug, a] of Object.entries(ALIASES)) BY_SLUG[slug] = { ...a, slug };

// The address for a route id ('' is the home page). Ids without a clean address use the #/ form.
export function pathFor(id, query = '') {
  if (!id) return '/';
  const slug = SLUGS[id];
  return slug && !query ? '/' + slug : '/#/' + id + (query ? '?' + query : '');
}

// Which route an address points to: the #/ part wins, then a clean path. Returns { id, query, preset, slug }.
export function routeOf(loc = location) {
  const h = loc.hash.replace(/^#\/?/, '');
  if (h || loc.hash.startsWith('#/')) { const [id, query = ''] = h.split('?'); return { id, query, preset: {}, slug: SLUGS[id] || '' }; }
  const slug = loc.pathname.replace(/^\/+|\/+$/g, '').toLowerCase();
  const hit = BY_SLUG[slug];
  return hit ? { id: hit.id, query: '', preset: hit.preset || {}, slug } : { id: '', query: '', preset: {}, slug: '' };
}

export const allSlugs = () => Object.keys(BY_SLUG);
export const slugInfo = (slug) => BY_SLUG[slug] || null;
