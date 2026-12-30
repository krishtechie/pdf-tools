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
| Maple Red | The logo, the one main button on the public front page, and deleting for good. Also Sign out and errors. Never for something chosen, a progress bar or an icon: `test/red.cjs` checks every screen |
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
| `--bg` | #f5f7fb | #0d1117 | Page |
| `--card` | #fff | #161b24 | Cards, windows, menus |
| `--ink` | #0e2247 | #e6eaf2 | Main text |
| `--muted` | #56607a | #9aa5bb | Second text |
| `--line` | #dfe4ee | #273042 | Thin lines between parts, never the edge of a button or field |
| `--accent-soft` | #eaf0fb | #1c2433 | Soft fill behind icons |
| `--on` | #102B60 | #a9c0f0 | What is chosen: tabs, small icons, counts, focus. Never red |
| `--mark` | #2a5fc8 | same | Frames and handles on top of a page: crop, a selected item, a form field |
| `--ok` | #1b7a4c | #4cc38a | Success |
| `--danger` | #c2191c | #ff7b72 | Warnings |

**Page background, light theme:** Fresh snow is the standard (`--bg` above). People can pick Lake mist (#e4ecf6) in Settings. It only changes `--bg`, `--line` and `--accent-soft`, in one rule right after the token block. No cream.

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
**Icon only:** always a true circle. One value, `--ic`, sets width and height together: 44 px, 40 px in a toolbar on a computer, 36 px on page cards. A place that needs another size changes `--ic`, never a width or a height.
**In a toolbar:** icon buttons have no edge and no fill. The pointer or a press gives them `--glass-on`. Fields are capsules with the same `--field-e` edge as everywhere, and everything in a row has one height.
**Words:** say what happens. "Save PDF", not "Submit". "Select" to pick a file, "Open" for a file that is already there.

**Where buttons go**

- **The main button is always last, on the right.** In a bar it sits in the end group (`tb-end`) with undo, zoom and the like. The group moves to a new row as one piece, so Save never lands among the tools.
- **In a form:** Start over, then the main button, bottom right.
- **On a phone, documents:** Back, Undo, Redo, More and Save at the top. The tools are in the bar at the bottom.
- **On a phone, other bars:** tools first, then the last row holds the second button and the main button side by side.
- `test/shapes.cjs` measures this on every screen size.

## 4. Fields and messages

Every field has a label above it. The message goes **under** the field, in plain words, and the cursor goes to the first problem.

| Token | Light | Dark | Used for |
|---|---|---|---|
| `--field-e` | #7f8aa8 | #7083b3 | Field edge |
| `--field-hint` | #5f6a83 | #a3aec4 | Example text inside the field |
| `--bad` | #c2191c | #ff9a8f | Field edge when something is wrong |
| `--bad-t` | #b3161a | #ff9a8f | The message |
| `--tick` | #102B60 | #8fb0ff | Ticks and sliders |

**Search is one thing everywhere:** a capsule, 44 px high (40 px in a document bar on a computer), the magnifying glass on the left, the same edge as every field. In code: `el('div', { class: 'tsearch' }, icon('search', 18), input)`.

In code: `field('Your email', input)`. `src/check.js` does the checking for every form and tool. Add `input.need = 'Type your name.'` to require it, or `input.rule = (value) => 'what is wrong'` for a rule of its own.

## 5. Corners and spacing

| Token | Light | Dark | Used for |
|---|---|---|---|
| `--r-s` | 12px | same | Fields |
| `--r` | 22px | same | Cards |
| `--r-l` | 26px | same | Windows and large cards |

Buttons, labels, search boxes and the tab bar are capsules (`--r-btn`).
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
| Moving around | Floating side menu on the left | Glass tab bar at the bottom: Home, Files, Tools, Me, and a round plus |
| Top bar | Search, language, light or dark, bell, account | Menu, logo, bell |
| Home | Banner, last file, quick tools, recent files | Sky with Moosie, ask box, four quick tools, recent files |
| Windows | In the middle | Slide up from the bottom |
| Editor | Full toolbar | Undo and Save at the top, tools with names in a glass bar at the bottom |
| Page backgrounds | The sky follows the time of day. Settings can change it | Same |

### Large screens

Checked at 1280, 1440, 1920, 2560, 3440 and 3840 px wide, every time.

| Screen | What changes |
|---|---|
| 1800 px and wider | The front page gets a little wider, four tools in a row, text stays normal size |
| 1900 px and wider | All tools, Organize pages and Compare get wider |
| 3200 px and wider | The front page grows by 1.25, and by 1.4 from 3700 px |

- Pictures and scenes keep their shape. Wider screens show more at the sides, never a cropped top.
- No single word alone on the last line of a title.
- Reading pages, forms and the editor stay at a comfortable width.

## 8. Light and dark

Both are always done together. In dark mode nothing larger than a tick is white, except a page of a document and the "Open" button on the blue card.

- **Dark only changes token values.** Do not write a dark rule for a bar, menu, button or field. `test/dark-leftovers.py` refuses it.
- **Nothing moves.** A part has the same place and size in both. `test/feel.cjs` measures every part of every main screen.
- **It fades.** The switch is a 0.4 second fade of the whole page (`src/theme.js`). With "less motion" on it changes at once.
- **Language** changes the same calm way: the page fades, stays at the same place, and the launch screen is not shown.
- **Pointer on an icon tile:** the tile lifts a little and keeps its color.

## 9. Movement, sound and touch

- Short and calm, under 300 ms. Respect "less motion" on the device.
- A soft chime when a file is ready, and a small tick on main buttons. Both can be turned off in Settings.
- Holiday decorations come and go by date (`src/season-dates.js`).

## 10. Language and access

- English and French, always both. French lines are in `src/fr.js`.
- Plain, short, friendly. No long dashes. No blame: "That email does not look right", not "Invalid input".
- Text contrast 4.5 to 1 or better. Edges of buttons and fields 3 to 1 or better.
- Everything works with the keyboard, and the focus is always visible.

## 11. The glass layer

Glass is for things that **float above** the page: the header, tab bar, toolbars, menus and the round plus button. Pages, cards, lists, forms and documents stay solid, so words are always easy to read. This follows Apple's advice for Liquid Glass: controls only, and sparingly.

**Where to change it:** the values are in the token block of `style/app.css`. How they are used is in `style/glass.css`, in numbered parts. Do not write glass, tiles or bar styles anywhere else.

| Token | Light | Dark | Used for |
|---|---|---|---|
| `--glass` | rgba(255,255,255,.66) | rgba(48,58,80,.62) | The phone tab bar, over cards and lists |
| `--glass-thick` | rgba(255,255,255,.84) | rgba(27,34,48,.88) | Bars and menus with words, and anything over a white document |
| `--glass-e` | rgba(255,255,255,.85) | rgba(255,255,255,.17) | The light edge |
| `--glass-on` | rgba(16,43,96,.12) | rgba(255,255,255,.16) | The selected tab |
| `--r-btn` | 99px | same | Buttons are capsules |

**Icon tiles:** a solid color for each kind of tool, with a white drawing. The same tile is used on the front page, All tools and Home.

| Token | Light | Dark | Used for |
|---|---|---|---|
| `--t-read` | #2a5fc8 | same | Read and compare |
| `--t-pages` | #3b4f9e | same | Pages |
| `--t-edit` | #6d45c0 | same | Edit |
| `--t-forms` | #1f6fa8 | same | Forms |
| `--t-small` | #1b7a4c | same | Make smaller, repair |
| `--t-convert` | #b05f24 | same | Convert |
| `--t-images` | #b02a72 | same | Images |
| `--t-safe` | #0c7480 | same | Security |

**Solid when asked:** with "reduce transparency" or "increase contrast" on, or in a browser that cannot blur, every bar turns solid by itself.

**While the page scrolls under a bar:** nothing shows above the bar or beside its round corners. A page of a document has no frame around it, only a soft shadow (`--page-s`).

**Scrollbars:** slim, without a track, in `--thumb`. Something with round corners never scrolls as a whole: a part inside it does.

**The train ride on the front page:** `src/ride.js` (four numbered parts: land, stops, train, hands) and `style/ride.css`. Every color of the land is a value at the top of that file, with a light, a dark, a winter and a summer set. Winter is December to March. Only soft curves: no sharp corner anywhere in the picture.

## 12. One style for each thing

Changing a style means **replacing** the old rule, never adding a second one further down. A check refuses any update where the same selector sets the same thing twice.
