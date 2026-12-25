# Security policy

## Supported versions

| Version | Supported |
| :--- | :--- |
| Latest (live at pdfmoosie.com) | Yes |
| Older releases | No, the site updates itself |

## How PDFMoosie protects files

- **The tools run on your device.** Files you open in a tool are never sent to a server.
- **Accounts are optional.** A file is sent to the server only when a signed-in person presses Save to my account.
- **Saved files are encrypted** with AES-256-GCM. If a saved file is changed on the server, it is refused and the change is logged.
- **Strict Content Security Policy.** The page may only talk to its own site.
- **Every field is checked twice,** on the page and again on the server, and typed text is never run as code.
- **Delete all, in Settings,** clears the files, packs and voices kept on a device.
- **No secrets in this repository.** Keys and settings live outside the published code.

## Reporting a vulnerability

Please report security problems privately to **hello@pdfmoosie.com**, not in a public issue.

Include what you found, the steps to see it, and what an attacker could do with it. You will get a reply within a few days. Please give us reasonable time to fix the problem before talking about it publicly.

Thank you for helping keep PDFMoosie safe.
