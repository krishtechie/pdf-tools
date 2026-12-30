// Light and dark appearance. Loaded before the page paints so there is no flash.
// Stored choice: 'light', 'dark', 'day' (light by day, dark by night), or nothing to follow the device setting.
// Accessibility choices (text size, contrast, movement, links) are put on the page here too, so they are there from the first moment.
(function () {
  var KEY = 'pdftools.theme', mq = window.matchMedia('(prefers-color-scheme: dark)');
  function choice() { try { var v = localStorage.getItem(KEY); return v === 'light' || v === 'dark' || v === 'day' ? v : 'auto'; } catch (e) { return 'auto'; } }
  function night() { var h = new Date().getHours(); return h < 7 || h >= 19; }
  // Light and dark fade into each other. The first time (before the page is shown), on a hidden page and for people who want less movement it changes at once.
  var root = document.documentElement, fades = 0;
  function apply() {
    var c = choice(), dark = c === 'dark' || (c === 'day' ? night() : c === 'auto' && mq.matches), was = root.dataset.theme, now = dark ? 'dark' : 'light';
    function put() {
      root.dataset.theme = now;
      // On an iPhone's home screen the launch picture follows the phone, so our own launch screen does too: the two must look the same.
      root.dataset.splash = (navigator.standalone === true ? mq.matches : dark) ? 'dark' : 'light';
      root.dataset.paper = paper(); var m = document.querySelector('meta[name=theme-color]'); if (m) m.content = dark ? '#090c12' : '#0A1226';
      window.dispatchEvent(new CustomEvent('pdfmoosie:theme'));
    }
    if (!was || (was === now && root.dataset.paper === paper()) || document.hidden || !document.startViewTransition || window.PDFMoosieEase.calm()) { put(); return; }
    var id = ++fades, end = function () { if (id === fades) delete root.dataset.fading; };
    root.dataset.fading = ''; var move = document.startViewTransition(put); move.ready.catch(function () { /* a newer change took over */ }); move.finished.then(end, end);
  }
  // The page behind everything in the light theme: Fresh snow (the standard) or Lake mist. Chosen in Settings.
  function paper() { try { return localStorage.getItem('pdftools.paper') === 'mist' ? 'mist' : 'snow'; } catch (e) { return 'snow'; } }
  // Light by day, dark by night: look again when the page comes back and every few minutes.
  function tick() { if (choice() === 'day' && (document.documentElement.dataset.theme === 'dark') !== night()) apply(); }
  document.addEventListener('visibilitychange', function () { if (!document.hidden) tick(); }); setInterval(tick, 300000);
  var EASE = 'pdfmoosie.ease', calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  function ease() { try { var o = JSON.parse(localStorage.getItem(EASE) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }
  function applyEase() { var o = ease(), d = document.documentElement.dataset; ['text', 'contrast', 'motion', 'links'].forEach(function (k) { if (typeof o[k] === 'string' && o[k]) d[k] = o[k]; else delete d[k]; }); }
  window.PDFMoosieEase = {
    get: function (k) { return ease()[k] || ''; },
    set: function (k, v) { var o = ease(); if (v) o[k] = v; else delete o[k]; try { localStorage.setItem(EASE, JSON.stringify(o)); } catch (e) { /* storage unavailable */ } applyEase(); },
    calm: function () { return calm.matches || ease().motion === 'less'; }
  };
  applyEase();
  window.PDFMoosieTheme = {
    choice: choice, paper: paper,
    setPaper: function (v) { try { if (v === 'mist') localStorage.setItem('pdftools.paper', v); else localStorage.removeItem('pdftools.paper'); localStorage.removeItem('pdftools.warm'); } catch (e) { /* storage unavailable */ } apply(); },
    isDark: function () { return document.documentElement.dataset.theme === 'dark'; },
    set: function (v) { try { if (v === 'auto') localStorage.removeItem(KEY); else localStorage.setItem(KEY, v); } catch (e) { /* storage unavailable */ } apply(); }
  };
  if (mq.addEventListener) mq.addEventListener('change', apply); else if (mq.addListener) mq.addListener(apply);
  apply();
  // After a change of language the page comes back quietly: no launch screen, just a fade.
  try { if (sessionStorage.getItem('pdfmoosie.quiet') !== null) { root.dataset.quiet = 'in'; setTimeout(function () { delete root.dataset.quiet; }, 5000); } } catch (e) { /* storage unavailable */ }
  // In the installed app the logo comes with the page itself, so the launch screen is never seen without it. (Written here, before the page is shown.)
  var me = document.currentScript; if (me && document.readyState === 'loading' && (navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches)) document.write('<link rel="stylesheet" href="' + me.src.replace('src/theme.js', 'style/launch-' + document.documentElement.dataset.splash + '.css') + '">');
  // Until the app has started, the strip behind the clock belongs to the launch screen.
  var top = document.querySelector('meta[name=theme-color]'); if (top && window.innerWidth <= 860) top.content = document.documentElement.dataset.splash === 'dark' ? '#0a1a40' : '#fce9cf';
})();
