/**
 * assets/static/softcloud-theme-init.js
 * Synchronous early pre-paint theme initialization in <head> to prevent FOUC (WA-005, WA-THEME-001).
 * Immediately applies canonical Web Awesome theme classes: wa-dark or wa-light,
 * and installs the idempotent thebe console.debug suppression filter.
 */
(function () {
  if (typeof window !== 'undefined' && !window.__thebe_debug_filtered) {
    window.__thebe_debug_filtered = true;
    var origDebug = console.debug;
    if (origDebug) {
      console.debug = function () {
        var first = arguments[0];
        if (
          typeof first === 'string' &&
          (first.indexOf('thebe-core') !== -1 ||
            first.indexOf('thebe-react') !== -1 ||
            first.indexOf('thebe-lite') !== -1)
        ) {
          return;
        }
        return origDebug.apply(console, arguments);
      };
    }
  }

  try {
    var stored = localStorage.getItem('myst:theme') || localStorage.getItem('softcloud-theme');
    var isDark = false;
    if (stored === 'dark') {
      isDark = true;
    } else if (stored === 'light') {
      isDark = false;
    } else {
      isDark = Boolean(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    }

    var root = document.documentElement;
    var targetTheme = isDark ? 'dark' : 'light';
    var targetWaClass = isDark ? 'wa-dark' : 'wa-light';
    var removeWaClass = isDark ? 'wa-light' : 'wa-dark';
    var metaContent = stored === 'dark' || stored === 'light' ? stored : 'light dark';

    root.setAttribute('data-theme', targetTheme);
    root.style.colorScheme = targetTheme;
    root.classList.add(targetTheme);
    root.classList.remove(isDark ? 'light' : 'dark');
    root.classList.add(targetWaClass);
    root.classList.remove(removeWaClass);
    root.classList.remove('wa-theme-dark', 'wa-theme-light');

    // Update an existing <meta name="color-scheme"> without appending into <head> on MyST pages.
    var meta = document.querySelector('meta[name="color-scheme"]');
    if (meta && meta.content !== metaContent) {
      meta.content = metaContent;
    }
  } catch (e) {
    // Non-fatal if localStorage is restricted
  }
})();
