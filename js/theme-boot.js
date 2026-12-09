// Classic (non-module) script loaded in <head> so the theme is applied before first paint.
// Kept as an external file so the Content-Security-Policy does not need 'unsafe-inline'.
(function () {
  try {
    var t = localStorage.getItem('webxforyou-theme');
    if (t !== 'dark' && t !== 'light') {
      t = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    document.documentElement.setAttribute('data-theme', t);
  } catch (e) {
    /* storage blocked: CSS defaults apply */
  }
})();
