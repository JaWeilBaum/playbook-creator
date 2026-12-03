// Sets the `dark` class on <html> before first paint, so the page never flashes the wrong theme.
// Loaded as an external file because the production CSP (script-src 'self') blocks inline scripts.
// Keep the storage key and values in sync with src/hooks/useTheme.ts.
(function () {
  var theme = 'system';
  try {
    var stored = localStorage.getItem('theme');
    if (stored === 'light' || stored === 'dark' || stored === 'system') theme = stored;
  } catch (e) { /* storage blocked: fall back to system */ }
  var dark = theme === 'dark' ||
    (theme === 'system' && typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', dark);
})();
