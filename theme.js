// ITC theme toggle (side menu). Dark (black) is the default and light works on every page. The Bot Builder canvas, its Board, the Trading View chart
// and the Bulk Trader run bar are white by design, so theme.css flips them to follow the chosen theme (dark theme = dark, light theme = white).
(() => {
  'use strict';
  const KEY = 'itc_theme', DARK_ONLY = [];
  const root = document.documentElement, btn = document.getElementById('themeToggle');
  let saved = null; try { const v = localStorage.getItem(KEY); saved = v === 'light' || v === 'dark' ? v : null; } catch (_) {}   // null = the person has not chosen: follow the phone's own theme
  const mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: light)') : null, sys = () => (mq && mq.matches ? 'light' : 'dark');
  const pageNow = () => { const p = document.querySelector('.page.active'); return p ? p.id.replace(/^page-/, '') : 'dashboard'; };
  const lockedNow = () => DARK_ONLY.includes(pageNow());
  const effective = () => (lockedNow() ? 'dark' : (saved || sys()));
  function paint() {
    const mode = effective(), locked = lockedNow();
    root.dataset.theme = mode;
    const meta = document.querySelector('meta[name="theme-color"]'); if (meta) meta.setAttribute('content', mode === 'light' ? '#e7e5df' : '#050607');
    if (!btn) return;
    btn.setAttribute('aria-checked', String(mode === 'light'));
    btn.setAttribute('aria-disabled', String(locked));
    btn.classList.toggle('is-light', mode === 'light'); btn.classList.toggle('is-locked', locked);
    btn.querySelector('.tt-icon').textContent = mode === 'light' ? '☀' : '☾';
    btn.querySelector('.tt-label').textContent = locked ? 'Dark (this page)' : 'Switch to ' + (mode === 'light' ? 'dark' : 'light');
    btn.title = locked ? 'This page is always dark' : 'Switch to ' + (mode === 'light' ? 'dark' : 'light') + ' theme';
  }
  if (btn) btn.addEventListener('click', () => {
    if (lockedNow()) return;   // nothing to change on a dark-only page
    saved = effective() === 'light' ? 'dark' : 'light';
    try { localStorage.setItem(KEY, saved); } catch (_) {}
    paint();
  });
  if (mq && mq.addEventListener) mq.addEventListener('change', () => { if (!saved) paint(); });   // the phone's theme changed and you have not chosen one
  window.addEventListener('itc:page-shown', paint);   // app.js fires this after every page change
  window.ITC_THEME = { get: () => root.dataset.theme, darkOnly: DARK_ONLY };
  paint();
})();
