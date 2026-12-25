# PDFMoosie design system

One look for the public site, the web app and the mobile app. They are the same code, so a change here reaches all of them.

**How to change something**
1. Open `style/app.css` and find **DESIGN TOKENS** near the top.
2. Change the value there. Do not write colors inside other rules.
3. Run `node tools/design-md.mjs` so the tables below follow.
4. Check light and dark, phone and computer.

Example: to make every main button a different blue, change `--btn`, `--btn-h` and `--btn-e`. Nothing else.

## 1. Brand

| Part | Rule |
|---|---|
| Logo | Always the full logo: Moosie, the maple leaf and the name. Files in `assets/brand/` |
| Smallest size | 36 px high on phones |
| Maple Red | The logo, the one main button on the public front page, and deleting for good |
| Navy | Headings and every main button inside the app |
| Moose Brown | Small highlights, such as "Pick up where you left off" |
| Moosie | Friendly helper. Never in error messages about lost files or security |

| Token | Light | Dark | Used for |
|---|---|---|---|
| `--red` | #E52427 | same | Maple Red |
| `--navy` | #102B60 | #e9edf6 | Navy **words and icons**. It turns light in dark mode, so never use it as a button fill |
| `--brown` | #B96A32 | same | Moose Brown |
| `--cream` | #fff6ec | #12161e | Warm page background |

## 2. Page colors

| Token | Light | Dark | Used for |
|---|---|---|---|
| `--bg` | #f7f8fc | #0d1117 | Page |
| `--card` | #fff | #161b24 | Cards, windows, menus |
| `--ink` | #0e2247 | #e6eaf2 | Main text |
| `--muted` | #56607a | #9aa5bb | Second text |
| `--line` | #e1e5ef | #273042 | Thin lines between parts, never the edge of a button or field |
| `--accent-soft` | #eaf0fb | #1c2433 | Soft fill behind icons |
| `--ok` | #1b7a4c | #4cc38a | Success |
| `--danger` | #c2191c | #ff7b72 | Warnings |

## 3. Buttons

One main button on each screen. Everything else is a second button.

| Kind | Class | When |
|---|---|---|
| Main | `btn primary` | The one thing to do next: Merge PDFs, Sign in, Send |
| Main, large | `btn primary big` | The front page, sign in and sign up. Inside a tool it is the same size as every other button |
| Second | `btn ghost` | Start over, Cancel, Add more files |
| Icon only | `btn icon ghost` | Close, download. Always give it a `title` |
| Delete for good | `danger: true` in a window | Red. Always asks first |
| Public front page | `btn primary` inside `.v2` | Red, only there |

Inside a tool every button is 44 px high with 14 px words. The main one stands out by its color, never by being bigger than the buttons beside it.

| Token | Light | Dark | Used for |
|---|---|---|---|
| `--btn` | #102B60 | #2a4a8c | Main button |
| `--btn-h` | #1b3a7a | #3558a3 | Main button, pointer on it |
| `--btn-e` | #102B60 | #7083b3 | Main button edge |
| `--btn-t` | #fff | #fff | Words on the main button |
| `--btn2` | #e8edf8 | #243049 | Second button |
| `--btn2-h` | #d8e1f4 | #2f3e60 | Second button, pointer on it |
| `--btn2-e` | #7f8cb0 | #7083b3 | Second button edge |
| `--btn2-t` | #102B60 | #e3eaff | Words on the second button |
| `--public` | #E52427 | same | Main button on the public front page |
| `--del` | #c2191c | same | Delete for good |

**Sizes:** 44 px high, 52 px for large. Never under 36 px on a phone.
**Words:** say what happens. "Save PDF", not "Submit". "Select" to pick a file, "Open" for a file that is already there.

## 4. Fields and messages

Every field has a label above it. The message goes **under** the field, in plain words, and the cursor goes to the first problem.

| Token | Light | Dark | Used for |
|---|---|---|---|
| `--field-e` | #7f8aa8 | #7083b3 | Field edge |
| `--field-hint` | #5f6a83 | #a3aec4 | Example text inside the field |
| `--bad` | #c2191c | #ff9a8f | Field edge when something is wrong |
| `--bad-t` | #b3161a | #ff9a8f | The message |
| `--tick` | #102B60 | #8fb0ff | Ticks and sliders |

In code: `field('Your email', input)`. `src/check.js` does the checking for every form and tool. Add `input.need = 'Type your name.'` to require it, or `input.rule = (value) => 'what is wrong'` for a rule of its own.

## 5. Corners and spacing

| Token | Light | Dark | Used for |
|---|---|---|---|
| `--r-s` | 9px | same | Buttons and fields |
| `--r-m` | 12px | same | Large buttons, sign-in fields |
| `--r` | 14px | same | Cards |
| `--r-l` | 16px | same | Windows and large cards |

Pills (99 px) are for labels, search boxes and the tab bar's plus only.
Spacing goes in steps: 4, 8, 12, 16, 24, 32 px.

## 6. Text

| Use | Size | Weight |
|---|---|---|
| Page title | 28 to 34 px | 700 |
| Section title | 18 to 20 px | 700 |
| Body | 15 to 16 px | 400 |
| Buttons | 14 px, large 16.5 px | 600 |
| Labels | 13 to 14 px | 600 |
| Small notes | 12.5 px, never smaller | 400 |

Font: the device's own (San Francisco on Apple, Segoe on Windows), with Inter as the spare.

## 7. Web app and mobile app

| Part | Computer (861 px and wider) | Phone (860 px and narrower) |
|---|---|---|
| Moving around | Side menu on the left | Tab bar at the bottom: Home, Files, plus, Tools, Me |
| Top bar | Search, language, light or dark, bell, account | Menu, logo, bell |
| Home | Banner, last file, quick tools, recent files | Sky with Moosie, ask box, four quick tools, recent files |
| Windows | In the middle | Slide up from the bottom |
| Editor | Full toolbar | Slim toolbar |
| Page backgrounds | The sky follows the time of day. Settings can change it | Same |

### Large screens

Checked at 1280, 1440, 1920, 2560, 3440 and 3840 px wide, every time.

| Screen | What changes |
|---|---|
| 1800 px and wider | The front page grows by 1.1, tools in five columns |
| 1900 px and wider | All tools, Organize pages and Compare get wider |
| 2400 px and wider | The front page grows by 1.3 |
| 3200 px and wider | The front page grows by 1.6 |

- Pictures and scenes keep their shape. Wider screens show more at the sides, never a cropped top.
- No single word alone on the last line of a title.
- Reading pages, forms and the editor stay at a comfortable width.

## 8. Light and dark

Both are always done together. In dark mode nothing larger than a tick is white, except a page of a document and the "Open" button on the blue card.

## 9. Movement, sound and touch

- Short and calm, under 300 ms. Respect "less motion" on the device.
- A soft chime when a file is ready, and a small tick on main buttons. Both can be turned off in Settings.
- Holiday decorations come and go by date (`src/season-dates.js`).

## 10. Language and access

- English and French, always both. French lines are in `src/fr.js`.
- Plain, short, friendly. No long dashes. No blame: "That email does not look right", not "Invalid input".
- Text contrast 4.5 to 1 or better. Edges of buttons and fields 3 to 1 or better.
- Everything works with the keyboard, and the focus is always visible.
