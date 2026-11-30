// Light and dark appearance. Loaded before the page paints so there is no flash.
// Stored choice: 'light', 'dark', or nothing to follow the device setting.
(function () {
  var KEY = 'pdftools.theme', mq = window.matchMedia('(prefers-color-scheme: dark)');
  function choice() { try { var v = localStorage.getItem(KEY); return v === 'light' || v === 'dark' ? v : 'auto'; } catch (e) { return 'auto'; } }
  function apply() {
    var c = choice(), dark = c === 'dark' || (c === 'auto' && mq.matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    var m = document.querySelector('meta[name=theme-color]'); if (m) m.content = dark ? '#090c12' : '#0A1226';
    window.dispatchEvent(new CustomEvent('pdfmoosie:theme'));
  }
  window.PDFMoosieTheme = {
    choice: choice,
    isDark: function () { return document.documentElement.dataset.theme === 'dark'; },
    set: function (v) { try { if (v === 'auto') localStorage.removeItem(KEY); else localStorage.setItem(KEY, v); } catch (e) { /* storage unavailable */ } apply(); }
  };
  if (mq.addEventListener) mq.addEventListener('change', apply); else if (mq.addListener) mq.addListener(apply);
  apply();
})();
