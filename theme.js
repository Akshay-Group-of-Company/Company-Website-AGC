/* Apply the theme before the first paint. Only the appearance preference is stored. */
(() => {
  'use strict';
  const root = document.documentElement;
  const storageKey = 'akshay-theme';
  const system = window.matchMedia('(prefers-color-scheme: dark)');
  const isTheme = value => value === 'light' || value === 'dark';
  let preference;
  try { preference = localStorage.getItem(storageKey); } catch { /* Storage can be unavailable. */ }

  function applyTheme() {
    const theme = isTheme(preference) ? preference : (system.matches ? 'dark' : 'light');
    root.dataset.theme = theme;
    const action = theme === 'dark' ? 'light' : 'dark';
    document.querySelectorAll('[data-theme-toggle]').forEach(button => {
      const label = `Switch to ${action} theme`;
      button.setAttribute('aria-label', label);
      button.title = label;
      button.querySelector('[data-theme-label]').textContent = action === 'light' ? 'Light' : 'Dark';
    });
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = theme === 'dark' ? '#0b1120' : '#faf7f0';
  }

  applyTheme();
  document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('[data-theme-toggle]').forEach(button => {
      button.hidden = false;
      button.addEventListener('click', () => {
        preference = root.dataset.theme === 'dark' ? 'light' : 'dark';
        try { localStorage.setItem(storageKey, preference); } catch { /* Keep working in this tab. */ }
        applyTheme();
      });
    });
    applyTheme();
  }, { once: true });

  if (system.addEventListener) system.addEventListener('change', applyTheme);
  else system.addListener(applyTheme);
  window.addEventListener('storage', event => {
    if (event.key === storageKey || event.key === null) {
      preference = event.newValue;
      applyTheme();
    }
  });
})();
