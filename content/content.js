// ─── WCAG 2.2 Content Script ──────────────────────────────────────────────────
// Lightweight sentinel — engine is injected on demand by the service worker.
// This file is kept minimal to avoid any side-effects on page load.

(function() {
  if (window.__WCAG22_LOADED) return;
  window.__WCAG22_LOADED = true;
})();
