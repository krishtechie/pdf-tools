<p>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./assets/brand/logo-dark.webp" />
    <img src="./assets/brand/logo.webp" alt="PDFMoosie logo: Moosie the moose with a maple leaf" width="300" />
  </picture>
</p>

# PDFMoosie

**Free PDF tools that work on your own device. Your files are never uploaded.**

[![Website](https://img.shields.io/badge/Website-pdfmoosie.com-E52427?style=for-the-badge&logo=googlechrome&logoColor=white)](https://pdfmoosie.com)
[![Chrome extension](https://img.shields.io/badge/Chrome-Add%20the%20extension-102B60?style=for-the-badge&logo=googlechrome&logoColor=white)](https://chromewebstore.google.com/detail/jjgccgndmokcijanjjdodglhkhahooad)
[![Release notes](https://img.shields.io/badge/Release%20notes-Changelog-B96A32?style=for-the-badge)](./CHANGELOG.md)
[![License](https://img.shields.io/badge/License-Source%20available-6b7280?style=for-the-badge)](./LICENSE)

| Language | Link |
| :--- | :--- |
| English | [pdfmoosie.com](https://pdfmoosie.com) |
| Français | [pdfmoosie.com](https://pdfmoosie.com), then FR at the top of the page |

<img src="./assets/shots/edit.webp" alt="Editing a PDF in PDFMoosie" width="720" />

## Why PDFMoosie?

Most online PDF sites upload your document to their servers to work on it. That is a real risk for contracts, IDs, bank statements and medical forms.

**PDFMoosie works differently:**

- **Nothing is uploaded.** Every tool runs inside your browser, on your phone or computer.
- **Free, no sign-up.** Download the finished file straight away. No watermark, no paywall at the download step.
- **Works offline.** Once the site has loaded, the tools keep working without internet, and it can be installed as an app.
- **Made in Canada.** English and French, Canadian spelling, and privacy written in plain words.
- **An account only if you want one.** Sign in to keep finished files for 30 days and carry your signatures to every device. Saved files are encrypted on the server and sealed against tampering.

## Tools

89 free tools, all of them on your own device.

| Group | Tools |
| :--- | :--- |
| Read (7) | Read PDF, Compare PDFs, Listen to a PDF, Search many PDFs, Word count, Print check, Accessibility check |
| Organize (23) | Merge PDF, Split PDF, Organize pages, Rotate PDF, Crop PDF, Delete pages, Extract pages, Insert pages, Paperwork pack, Reverse pages, Pages per sheet, Make a booklet, Resize pages, Add margins, Split pages in half, Mix two PDFs, Split by size, Split a scanned stack, Remove blank pages, Remove repeated pages, Flip pages, One long page, Bookmarks |
| Edit (12) | Edit PDF, Sign PDF, Watermark, Page numbers, Header and footer, Redact PDF, Bates numbering, Add a letterhead, Mark an ID copy, Attach files, Edit details, Remove comments |
| Forms (5) | Fill and sign, Form maker, Fill for many people, Form answers to Excel, Copy old answers |
| Optimize (8) | Compress PDF, Compress Office files, OCR PDF, Flatten PDF, Remove colour, Straighten scans, Clean up a scan, Repair PDF |
| Convert (17) | Image to PDF, Scan to PDF, Word to PDF, Excel to PDF, Text to PDF, PDF to image, PDF to text, PDF to PowerPoint, PDF to Word, PDF to Excel, PDF to e-book, PDF to Markdown, Get the pictures, Get attached files, Email to PDF, Web page to PDF, Markdown to PDF |
| Images (9) | Compress image, Convert image, Resize image, ID photo, Hide part of a picture, Remove photo location, Image to text, Signature picture, QR code |
| Security (8) | Protect PDF, Remove metadata, Unlock PDF, Digital signature, Check signatures, Safe to send?, Remove hidden data, File fingerprint |

**A few that stand out**

- **Listen to a PDF** with natural voices in English and French. They run on your device and work offline after one download.
- **Digital signature** seals a PDF with a certificate, and **Check signatures** tells you if a signed file was changed.
- **Paperwork packs** give you a checklist for a rental, a job or an immigration upload, and put everything into one file.
- **Safe to send?** and **Remove hidden data** show what a file gives away before you send it.
- **Signatures** in twelve handwriting styles, or drawn so they look like real ink.
- **Scan to PDF** finds the edges of the paper and straightens the page with your phone's camera.

<img src="./assets/shots/sign.webp" alt="Signing a PDF" width="360" /> <img src="./assets/shots/organize.webp" alt="Organizing pages" width="360" />

## How your files stay private

```mermaid
graph TD
    You["You"] -->|1. Choose a file| App["PDFMoosie in your browser"]
    subgraph Device ["Your device"]
        App -->|2. Work on it| Engine["PDF engine: pdf-lib and PDF.js"]
        Engine -->|3. Finished file| App
    end
    App -->|4. Download, share or print| You
    Site["pdfmoosie.com"] -->|0. Sends the app itself, never your files| App
    App -.->|Only if you sign in and press Save| Vault["Your account: encrypted and sealed, kept 30 days by default"]
    style Device fill:#fff6ec,stroke:#B96A32,stroke-width:2px
```

- **Front end:** plain JavaScript modules, no build step, no tracking scripts.
- **PDF engine:** [pdf-lib](https://pdf-lib.js.org/) and [PDF.js](https://mozilla.github.io/pdf.js/), with [Tesseract.js](https://tesseract.projectnaptha.com/) for text recognition, [ONNX Runtime Web](https://onnxruntime.ai/) for the natural voices, [ExcelJS](https://github.com/exceljs/exceljs) and [SheetJS](https://sheetjs.com/) for spreadsheets.
- **Accounts (optional):** a small PHP and SQLite service. Files saved to an account are encrypted with AES-256-GCM, so a changed file is refused and logged.
- **Security:** a strict Content Security Policy that only lets the page talk to its own site.
- **Testing:** more than 50 Playwright suites covering every tool, phones, dark mode, French, accessibility, and wrong entries in every field.
- **Design:** every color, corner and edge comes from one block of tokens. See [DESIGN.md](./DESIGN.md).

## Chrome extension

Open any PDF from a browser tab in PDFMoosie with one click, or right-click a link to a PDF. [Add it from the Chrome Web Store](https://chromewebstore.google.com/detail/jjgccgndmokcijanjjdodglhkhahooad).

## Run it locally

You need any static web server. PHP 8 is needed only for accounts.

```bash
git clone https://github.com/krishtechie/pdf-tools.git
cd pdf-tools
php -S 127.0.0.1:8080        # or: python3 -m http.server 8080
```

Then open http://127.0.0.1:8080. After changing text or tools, run `node tools/seo-pages.mjs` to rebuild the search pages, the sitemap and this repository's changelog. After changing colors or corners in `style/app.css`, run `node tools/design-md.mjs`.

## Contributing

Ideas and bug reports are welcome. See [CONTRIBUTING.md](./CONTRIBUTING.md). For security problems, see [SECURITY.md](./SECURITY.md).

## License

The source is published so it can be read and checked. It is not open source. See [LICENSE](./LICENSE).

Other people's work keeps its own licence. That includes the libraries in `vendor/` and the natural voices in `voice/2/`: the Supertonic 2 voice model by Supertone Inc. (BigScience Open RAIL-M) and ONNX Runtime by Microsoft (MIT). See [voice/2/NOTICE.txt](./voice/2/NOTICE.txt).

## Who runs it

PDFMoosie is a product of [HanLynx Inc.](https://hanlynx.com), a Canadian corporation.

## About the name

Moosie is a moose, the most Canadian animal there is, carrying a maple leaf. PDFMoosie is a friendly, homegrown alternative to the big PDF sites.
