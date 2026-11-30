# PDFMoosie

A free, private set of PDF tools that runs entirely in the browser. Files are processed on the visitor's own device and are never uploaded, so the site is plain static files and works on any shared hosting.

## Tools

| Group | Tools |
| --- | --- |
| Read | Reader with page thumbnails, bookmarks, search, selectable text, working links, zoom, rotation, night mode, focus mode, print, and it reopens at the page you left |
| Organize | Merge, Split, Organize pages (reorder, rotate, duplicate, delete, blank pages), Rotate, Crop |
| Edit | Edit (change existing text, 15 embedded document fonts, notes, highlights, shapes, arrows, images, drawing, cover-up), Sign (draw, type in five styles, upload, saved signatures), Fill and sign (live form fields on the page, check, cross, dot and date stamps), Watermark, Page numbers, Header and footer, Redact |
| Optimize | Compress, OCR (English, French, Spanish), Flatten |
| Convert | Image to PDF, Scan to PDF (phone camera), PDF to image, PDF to text |
| Security | Protect (AES-256), Unlock, Remove metadata |

Password-protected PDFs can be opened in any tool by entering the password.

A finished file can be passed straight to another tool, recent files are kept in the visitor's own browser (this can be turned off), and the site can be installed as an app and used offline. Nothing is stored on the server.

## Deploy (cPanel)

1. Create a subdomain, for example `pdf.yourdomain.com`.
2. In cPanel Git Version Control, clone this repository into the subdomain's document root (or upload the files there).
3. Make sure HTTPS is on. The camera button and some browser features need it.

There is no build step, database or server code. The `.htaccess` file sets a strict Content Security Policy that only allows requests to the site itself.

## Icons and launch screens

Favicons, app icons, iOS launch screens, the link preview image and the app manifest live in `assets/`. The `assets/.htaccess` file keeps that folder readable without a password, because phones fetch icons without signing in when the site is added to a home screen.

## Customise

- Site name and tagline: `src/config.js` (also the `<title>` in `index.html`).
- Licensed domains: `LICENSED_HOSTS` in `src/config.js`. The app only runs on the domains listed there.
- Logo: replace `assets/logo.svg`.
- Colours: the variables at the top of `style/app.css`.
- More OCR languages: add `<lang>.traineddata.gz` files to `vendor/tesseract/lang/` and change `'eng'` in `src/tools.js`.

## Limits worth knowing

- Office conversions (PDF to Word, Excel, PowerPoint and back) are not included. Doing them well needs server software that shared hosting cannot run.
- Editing existing text covers the original line and retypes it in the document's own embedded font, matching size, colour and position. Characters that font does not contain (embedded fonts usually hold only the letters the document used) fall back to the closest of the 15 bundled fonts. Editing works line by line and does not reflow paragraphs. The original characters stay inside the file underneath, so use Redact for anything sensitive.
- Compression works by optimising images, so scans and photo-heavy files shrink a lot and text-only files shrink a little.
- Very large files are limited by the memory of the visitor's device.

## Licence

This code is published for review, not for reuse. All rights are reserved. Using, copying, modifying or hosting it needs written permission, and paid licences are available on request. See `LICENSE` for the terms and how to ask.

## Credits

Built on open source libraries, all served locally from `vendor/`:
pdf-lib (Cantoo fork, MIT), fontkit (MIT), PDF.js (Apache-2.0), Tesseract.js and tesseract.js-core (Apache-2.0), JSZip (MIT), SortableJS (MIT), Lucide icons (ISC), and the Space Grotesk, Inter, Caveat, Dancing Script, Great Vibes and Sacramento fonts (OFL-1.1) and Homemade Apple (Apache-2.0). Document fonts in `vendor/fonts/doc/` (Arimo, Tinos, Cousine, Carlito, Caladea, Gelasio, EB Garamond, Roboto, Open Sans, Lato, Montserrat, Source Sans 3, Noto Sans, Noto Serif, Merriweather) are under OFL-1.1 or Apache-2.0.
