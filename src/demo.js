// The front page document people can try before they open a file of their own: change the name, highlight a line, tick a box, sign.
// It is only a drawing of a document. Nothing is saved or sent, and it starts again on every visit.
import { el, btn, icon } from './core.js';
import { t } from './i18n.js';

export function tryIt(open) {
  const done = new Set(), tools = {}, SAY = {
    start: 'This is a sample you can use right now. Pick a tool below the page.', text: 'Type any name. Your signature follows it.', mark: 'Tap a line to highlight it. Tap again to remove it.',
    check: 'Ticked. It works the same in your own forms.', sign: 'Signed. You can draw your own signature too.', all: 'That is all there is to it.' };
  const say = el('p', { class: 'demo-say', role: 'status', text: SAY.start });
  const todo = Object.entries({ text: 'Change the name', mark: 'Highlight a line', check: 'Tick the box', sign: 'Sign it' }).map(([id, text]) => [id, el('li', {}, el('span', { class: 'demo-dot' }, icon('check', 16)), el('span', { text }))]);
  const tell = (k) => { if (k !== 'start') done.add(k); todo.forEach(([id, li]) => li.classList.toggle('got', done.has(id))); Object.entries(tools).forEach(([id, b]) => { b.classList.toggle('on', id === k); b.setAttribute('aria-pressed', String(id === k)); });
    if (done.size === 4) say.replaceChildren(el('span', { text: SAY.all }), btn('Now open your own', { class: 'primary', onclick: open })); else say.replaceChildren(document.createTextNode(t(SAY[k]))); };

  const name = el('input', { class: 'demo-name', type: 'text', value: 'Alex Morgan', maxLength: 28, 'aria-label': 'Tenant name', autocomplete: 'off', spellcheck: false, onfocus: () => tell('text'), oninput: () => { if (signed) write(false); } });
  const line = (text) => { const b = el('button', { type: 'button', class: 'demo-line', 'aria-pressed': 'false', text, onclick: () => paint(b) }); return b; };
  const paint = (b, on = !b.classList.contains('on')) => { b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); tell('mark'); };
  const rent = line('The rent is due on the first day of each month.'), keys = line('Keys are handed over once this is signed.');
  const box = el('button', { type: 'button', class: 'demo-tick', role: 'checkbox', 'aria-checked': 'false', 'aria-label': 'I have read the lease', onclick: () => tick() }, icon('check', 18));
  const tick = (on = !box.classList.contains('on')) => { box.classList.toggle('on', on); box.setAttribute('aria-checked', String(on)); tell('check'); };
  let signed = false; const sign = el('button', { type: 'button', class: 'demo-sign', text: 'Tap to sign', onclick: () => write(true) });
  const write = (fresh) => { signed = true; const who = name.value.trim() || 'Alex Morgan'; sign.classList.add('on'); sign.setAttribute('aria-label', t('Signature') + ': ' + who); const s = el('span'); s.textContent = who; if (!fresh) s.style.animation = 'none'; sign.replaceChildren(s); if (fresh) tell('sign'); };

  const tool = (id, ic, label, fn) => (tools[id] = el('button', { type: 'button', class: 'demo-tool', 'aria-pressed': 'false', onclick: fn }, icon(ic, 22), el('span', { text: label })));
  const bar = el('div', { class: 'demo-tools', role: 'group', 'aria-label': 'Try a tool' },
    tool('text', 'type', 'Text', () => { name.focus({ preventScroll: true }); name.select(); }), tool('mark', 'highlighter', 'Highlight', () => paint([rent, keys].find((b) => !b.classList.contains('on')) || rent)),
    tool('check', 'check', 'Check', () => tick()), tool('sign', 'signature', 'Sign', () => write(true)));
  const intro = el('div', { class: 'demo-intro' }, el('h2', { text: 'Try it right here' }), el('p', { text: 'A sample lease, ready to use. Nothing you do on it is saved or sent.' }), el('ul', { class: 'demo-todo' }, todo.map(([, li]) => li)));
  return el('div', { class: 'demo-wrap' }, intro, el('div', { class: 'demo' }, el('div', { class: 'demo-page', role: 'group', 'aria-label': 'Sample document' }, el('h2', { text: 'Lease agreement' }),
    el('div', { class: 'demo-row' }, el('span', { text: 'Tenant:' }), name), el('div', { class: 'demo-row' }, rent), el('div', { class: 'demo-row' }, keys),
    el('div', { class: 'demo-row' }, box, el('span', { text: 'I have read the lease' })), el('div', { class: 'demo-row' }, el('span', { text: 'Signed:' }), sign)), bar), say);
}
