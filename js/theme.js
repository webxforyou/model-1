const THEME_KEY = 'webxforyou-theme';
const VALID = ['light', 'dark'];

export function initTheme() {
  const toggle = document.getElementById('theme-toggle');
  const icon = toggle?.querySelector('.theme-icon');
  const mq = window.matchMedia('(prefers-color-scheme: dark)');

  function readStored() {
    try {
      const v = localStorage.getItem(THEME_KEY);
      return VALID.includes(v) ? v : null;
    } catch {
      return null;
    }
  }

  function apply(theme, persist) {
    document.documentElement.setAttribute('data-theme', theme);
    if (icon) icon.textContent = theme === 'dark' ? '☀️' : '🌙';
    if (toggle) toggle.setAttribute('aria-pressed', String(theme === 'dark'));
    if (persist) {
      try {
        localStorage.setItem(THEME_KEY, theme);
      } catch {
        /* storage blocked: theme still applies for this visit */
      }
    }
  }

  apply(readStored() ?? (mq.matches ? 'dark' : 'light'), false);

  toggle?.addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-theme');
    apply(current === 'dark' ? 'light' : 'dark', true);
  });

  // Follow the OS only while the visitor has not chosen a theme explicitly.
  mq.addEventListener('change', (e) => {
    if (!readStored()) apply(e.matches ? 'dark' : 'light', false);
  });
}
