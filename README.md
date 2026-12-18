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

| Group | Tools |
| :--- | :--- |
| Read | Read PDF, Compare PDFs |
| Organize | Merge PDF, Split PDF, Organize pages, Rotate PDF, Crop PDF, Delete pages, Extract pages, Insert pages |
| Edit | Edit PDF, Sign PDF, Fill and sign, Watermark, Page numbers, Header and footer, Redact PDF |
| Optimize | Compress PDF, Compress image, Compress Office files (Word, PowerPoint, Excel), OCR PDF, Flatten PDF |
| Convert | Image to PDF, Scan to PDF, Word to PDF, Excel to PDF, Text to PDF, PDF to image, PDF to text, PDF to PowerPoint |
| Security | Protect PDF, Remove metadata, Unlock PDF |

Also: twelve handwriting styles for typed signatures, drawn signatures that look like real ink, a reader with night mode and search, password-protected PDFs in every tool, and Word and Excel files opened directly by the PDF tools.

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
- **PDF engine:** [pdf-lib](https://pdf-lib.js.org/) and [PDF.js](https://mozilla.github.io/pdf.js/), with [Tesseract.js](https://tesseract.projectnaptha.com/) for OCR, [ExcelJS](https://github.com/exceljs/exceljs) and [SheetJS](https://sheetjs.com/) for spreadsheets.
- **Accounts (optional):** a small PHP and SQLite service. Files saved to an account are encrypted with AES-256-GCM, so a changed file is refused and logged.
- **Security:** a strict Content Security Policy that only lets the page talk to its own site.
- **Testing:** more than 40 Playwright suites covering every tool, phones, dark mode, French and accessibility.

## Chrome extension

Open any PDF from a browser tab in PDFMoosie with one click, or right-click a link to a PDF. [Add it from the Chrome Web Store](https://chromewebstore.google.com/detail/jjgccgndmokcijanjjdodglhkhahooad).

## Run it locally

You need any static web server. PHP 8 is needed only for accounts.

```bash
git clone https://github.com/krishtechie/pdf-tools.git
cd pdf-tools
php -S 127.0.0.1:8080        # or: python3 -m http.server 8080
```

Then open http://127.0.0.1:8080. After changing text or tools, run `node tools/seo-pages.mjs` to rebuild the search pages, the sitemap and this repository's changelog.

## Contributing

Ideas and bug reports are welcome. See [CONTRIBUTING.md](./CONTRIBUTING.md). For security problems, see [SECURITY.md](./SECURITY.md).

## License

The source is published so it can be read and checked. It is not open source. See [LICENSE](./LICENSE).

## About the name

Moosie is a moose, the most Canadian animal there is, carrying a maple leaf. PDFMoosie is a friendly, homegrown alternative to the big PDF sites.
