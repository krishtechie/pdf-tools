import { BASE } from './tools.js';
const m = (k) => chrome.i18n.getMessage(k); const why = new URLSearchParams(location.search).get('why');
document.getElementById('h').textContent = m(why === 'large' ? 'failLargeH' : why === 'notpdf' ? 'failNotPdfH' : 'failH');
document.getElementById('p').textContent = m(why === 'large' ? 'failLargeP' : why === 'notpdf' ? 'failNotPdfP' : why === 'local' ? 'failLocalP' : 'failP');
const b = document.getElementById('go'); b.textContent = m('openSite'); b.onclick = () => { location.href = BASE + '/'; };
