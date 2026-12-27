// ITC Lab: keeps the screen and the trading link alive during bot runs. (The "Strategy test and market ranking" panel on the Digit Circles was removed in v261.)
(() => {
  'use strict';
  // Keep the run alive: screen stays on, and the trading link is reopened as soon as the phone is back.
  let lock = null;
  const running = () => Boolean(window.ITC_RUNNER?.running() || window.ITC_RUN?.running());
  async function keepAlive() {
    try {
      if (running() && !document.hidden && (!lock || lock.released)) lock = await navigator.wakeLock?.request('screen');
      else if (!running() && lock) { await lock.release(); lock = null; }
    } catch (_) {}
  }
  const relink = () => { keepAlive(); if (running()) window.ITC_DERIV_ACCOUNT?.ensureOpen?.()?.catch?.(() => {}); };
  setInterval(keepAlive, 4000);
  window.addEventListener('online', relink);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) relink(); });
})();
