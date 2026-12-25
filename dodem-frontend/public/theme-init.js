// Runs before the app renders so a saved dark theme never flashes light. External file because the CSP forbids inline scripts.
(function () {
  try {
    var saved = localStorage.getItem('dd-theme');
    var dark = saved === 'dark' || (saved !== 'light' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    if (dark) document.documentElement.setAttribute('data-theme', 'dark');
  } catch (e) { /* storage blocked: stay on the light theme */ }
})();
