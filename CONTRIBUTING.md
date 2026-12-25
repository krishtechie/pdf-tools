# Contributing to PDFMoosie

Thank you for wanting to help.

## Ways to help

- **Report a bug.** Open an issue with the bug report form. Say which tool, which device and browser, and what happened.
- **Suggest a tool or feature.** Open an issue with the feature request form. Tell us what you were trying to do.
- **Report a security problem** privately to hello@pdfmoosie.com. See [SECURITY.md](./SECURITY.md).

Please never attach a private document to an issue. If a bug needs a file, make a sample that has nothing personal in it.

## Code

The source is published so it can be read and checked, but it is not open source (see [LICENSE](./LICENSE)). Pull requests are reviewed case by case; please open an issue first to talk about the change.

When you do change code:

- Keep everything working on the device. No file may be sent anywhere unless the person chooses to save it to their account.
- No new outside scripts, fonts or trackers.
- Run `node tools/seo-pages.mjs` after changing text or tools.
- Follow [DESIGN.md](./DESIGN.md): change colors and corners in the token block of `style/app.css`, then run `node tools/design-md.mjs`.
- Every field needs a label and a clear message when something is wrong (`src/check.js`).
- Write in plain, friendly English with Canadian spelling, and add the French text too.
