// If a bot is running but no trade goes in, say why (status line and Journal) and try to get it going again.
(function () {
  'use strict';
  let since = 0, told = '', tries = 0;
  const mark = () => { since = Date.now(); told = ''; tries = 0; };
  window.addEventListener('itc:trade-placed', mark); window.addEventListener('itc:trade-result', mark);
  setInterval(() => {
    const R = window.ITC_RUNNER; if (!R || !R.running() || R.paused()) { since = 0; told = ''; tries = 0; return; }
    if (!since) { since = Date.now(); return; }
    const quiet = Date.now() - since; if (quiet < 10000) return;
    const w = R.why ? R.why() : null; if (!w) return;
    const text = 'No trade yet after ' + Math.round(quiet / 1000) + 's: ' + w.text;
    if (told !== w.code) {
      told = w.code;
      try { window.ITC_APP.addLog(text, 'ERROR'); } catch (_) {}
      try { window.ITC_APP.showToast(text); } catch (_) {}
    }
    const hint = document.getElementById('dbotHint'); if (hint) hint.textContent = text;
    // a lost connection is reopened (nothing is bought twice: this only reconnects)
    if ((w.code === 'offline' || w.code === 'noprice') && tries < 3 && quiet > 12000 * (tries + 1)) { tries++; const A = window.ITC_DERIV_ACCOUNT; if (A && A.reconnect) Promise.resolve(A.reconnect()).catch(() => {}); }
  }, 2000);
})();
