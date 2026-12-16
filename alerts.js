// ITC strong-setup alerts. The Alerts switch is on the Signals tab. How you are told (chime, vibration, phone notification) is chosen under Sound in the side menu, all on by default. While the site (or the installed app) is open, the live markets are checked every few
// seconds with the same signal rules as the Signals scanner (ITC_SIGNAL_ENGINE: Even / Odd 55%+, Over / Under with clean losing digits, last 1,000 ticks).
// When a NEW strong setup appears you get a chime, a vibration, a banner and (if allowed) a phone notification. OFF until the person taps it on.
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const LS = 'itc_alerts_v1';
  const S = Object.assign({ on: false, eo: true, ou: true }, (() => { try { return JSON.parse(localStorage.getItem(LS)) || {}; } catch (_) { return {}; } })());
  const save = () => { try { localStorage.setItem(LS, JSON.stringify({ on: S.on, eo: S.eo, ou: S.ou })); } catch (_) {} };
  // chime / vibration / phone notification: chosen under Sound in the side menu, all ON by default
  const FXK = 'itc_alert_fx_v1';
  const FX = Object.assign({ chime: true, vibrate: true, notify: true }, (() => { try { return JSON.parse(localStorage.getItem(FXK)) || {}; } catch (_) { return {}; } })());
  const saveFx = () => { try { localStorage.setItem(FXK, JSON.stringify(FX)); } catch (_) {} };
  const soundOn = () => { try { return !window.ITC_SOUND || window.ITC_SOUND.isOn(); } catch (_) { return true; } };
  const EO_MIN = 55, MAX_PCT = 10, WINDOW = 1000, SCAN_EVERY = 5000, SAME_SETUP_MS = 10 * 60 * 1000, ANY_ALERT_MS = 30 * 1000;
  const E = () => window.ITC_SIGNAL_ENGINE;
  // Alerts are for the ITC admin only: they run only while the Signals tab is unlocked with the admin password.
  const isAdmin = () => document.body.classList.contains('itc-admin');
  let timer = 0, seen = new Set(), lastFor = {}, lastAny = 0, ctx = null, bannerTimer = 0;

  // ---- sound: a short two-note chime made in the browser (no file needed) ----
  function audio() { try { ctx = ctx || new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === 'suspended') ctx.resume(); } catch (_) {} return ctx; }
  function chime() {
    const c = audio(); if (!c) return;
    [[880, 0], [1320, 0.16], [880, 0.46], [1320, 0.62]].forEach(([f, t]) => {
      const o = c.createOscillator(), g = c.createGain(), t0 = c.currentTime + t;
      o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.25, t0 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.28);
      o.connect(g); g.connect(c.destination); o.start(t0); o.stop(t0 + 0.3);
    });
  }

  // ---- finding strong setups ----
  const niceType = s => s.type === 'EVEN' ? 'Even' : s.type === 'ODD' ? 'Odd' : (s.type === 'OVER' ? 'Over ' : 'Under ') + s.barrier;
  function scan() {
    const eng = E(), md = window.ITC_MARKET_DATA; if (!eng || !md || !md.getMarkets) return [];
    const out = [];
    (md.getMarkets(WINDOW) || []).forEach(m => {
      if (/^Jump /.test(m.name || '')) return;
      const digits = (m.ticks || []).slice(-WINDOW).map(t => t.digit).filter(d => Number.isInteger(d) && d >= 0 && d <= 9);
      if (digits.length < Math.round(WINDOW * 0.8)) return;
      eng.analyse(digits, { eoMin: EO_MIN, maxPct: MAX_PCT }).signals.forEach(s => out.push(Object.assign({}, s, { market: m.name, symbol: m.symbol, n: digits.length })));
    });
    out.sort((a, b) => b.edge - a.edge);
    const types = new Set();   // only the best market for each kind (Even, Odd, Over, Under), like the Signals scanner: no repeats
    return out.filter(s => !((s.type === 'EVEN' || s.type === 'ODD') ? !S.eo : !S.ou) && (types.has(s.type) ? false : (types.add(s.type), true)));
  }
  function check() {
    if (!S.on || !isAdmin()) return;
    const top = scan(), keys = new Set(top.map(s => s.symbol + niceType(s))), now = Date.now();
    const fresh = top.filter(s => { const k = s.symbol + niceType(s); return !seen.has(k) && now - (lastFor[k] || 0) > SAME_SETUP_MS; });
    seen = keys;
    if (fresh.length && now - lastAny > ANY_ALERT_MS) { const s = fresh[0]; lastFor[s.symbol + niceType(s)] = now; lastAny = now; fire(s); }
  }

  // ---- Use this signal: sends the alert's market, contract and digit to the Bot Builder and opens its Trade parameters, so only stake / take profit / stop loss are left to key in ----
  let useBar = null, useTimer = 0;
  function hideUse() { if (useBar) { useBar.remove(); useBar = null; } clearInterval(useTimer); useTimer = 0; }
  function showUse(sig) {
    hideUse(); if (!sig || !sig.market || !isAdmin()) return;
    const eo = sig.type === 'EVEN' || sig.type === 'ODD';
    useBar = document.createElement('div'); useBar.id = 'itcUseSignal'; useBar.setAttribute('role', 'region'); useBar.setAttribute('aria-label', 'Use this signal');
    useBar.innerHTML = '<div class="us-text"><b></b><small></small></div><button type="button" class="us-go">Use this signal</button><button type="button" class="us-x" aria-label="Close">\u00D7</button>';
    useBar.querySelector('b').textContent = niceType(sig); useBar.querySelector('small').textContent = sig.market;
    useBar.querySelector('.us-x').onclick = hideUse;
    useBar.querySelector('.us-go').onclick = () => {
      const A = window.ITC_APP; hideUse(); if (!A || !A.sendToScannerBot) return;
      A.sendToScannerBot({ market: sig.market, symbol: sig.symbol, family: eo ? 'evenodd' : 'overunder', side: String(sig.type).toLowerCase(), target: eo ? undefined : sig.barrier, entry: niceType(sig) });
      // Opens the bot itself (the canvas) at its "Run once at start" block: only the prediction is filled in; stake, take profit and stop loss are left for the person to key in
      const d = $('dbotDrawer'); if (d) d.classList.add('hidden');
      [450, 900, 1500].forEach(ms => setTimeout(() => { const dd = $('dbotDrawer'); if (dd) dd.classList.add('hidden'); try { window.ITC_BLOCKLY && window.ITC_BLOCKLY.focusStart(); } catch (_) {} }, ms));
    };
    document.body.appendChild(useBar);
    useTimer = setInterval(() => { const pg = $('page-signals'); if (!isAdmin() || !pg || !pg.classList.contains('active')) hideUse(); }, 800);
  }

  // ---- View: open the Analysis Tool on Digit Circles, on the alert's market and setup, so the person can check it ----
  function openCircles(sig) {
    try { window.ITC_APP && window.ITC_APP.navigate && window.ITC_APP.navigate('signals'); } catch (_) {}
    setTimeout(() => {
      const v = document.querySelector('#analysisViewChooser [data-analysis-view="digits"]'); if (v) v.click();
      const md = window.ITC_MARKET_DATA;
      if (md && sig && sig.market && md.setAnalysis) {
        const eo = sig.type === 'EVEN' || sig.type === 'ODD';
        try { md.setAnalysis({ market: sig.market, mode: eo ? 'evenodd' : 'overunder', side: String(sig.type).toLowerCase(), threshold: eo ? null : sig.barrier }); } catch (_) {}
      }
      showUse(sig);
    }, 160);
  }

  // ---- telling the person ----
  function banner(title, body, sig) {
    let b = $('itcAlertBanner'); if (!b) { b = document.createElement('div'); b.id = 'itcAlertBanner'; b.setAttribute('role', 'alert'); document.body.appendChild(b); }
    b.innerHTML = '<span class="ia-bell">\uD83D\uDD14</span><div class="ia-text"><b></b><small></small></div><button type="button" class="ia-view">View</button><button type="button" class="ia-x" aria-label="Close">\u00D7</button>';
    b.querySelector('b').textContent = title; b.querySelector('small').textContent = body;
    b.querySelector('.ia-x').onclick = () => b.classList.remove('show');
    b.querySelector('.ia-view').onclick = () => { b.classList.remove('show'); openCircles(sig); };
    b.classList.add('show'); clearTimeout(bannerTimer); bannerTimer = setTimeout(() => b.classList.remove('show'), 15000);
  }
  function systemNotice(title, body, tag) {
    if (!FX.notify || !('Notification' in window) || Notification.permission !== 'granted') return;
    const opts = { body, tag, icon: 'icons/itc-192.png', badge: 'icons/itc-192.png', vibrate: [200, 100, 200], renotify: true };
    if (navigator.serviceWorker && navigator.serviceWorker.getRegistration) navigator.serviceWorker.getRegistration().then(r => { if (r && r.showNotification) r.showNotification(title, opts); else try { new Notification(title, opts); } catch (_) {} }).catch(() => {});
    else try { new Notification(title, opts); } catch (_) {}
  }
  function effects() { if (!soundOn()) return; if (FX.chime) chime(); if (FX.vibrate && navigator.vibrate) try { navigator.vibrate([200, 100, 200]); } catch (_) {} }
  const askPermission = () => { if (isAdmin() && soundOn() && FX.notify && 'Notification' in window && Notification.permission === 'default') { try { Notification.requestPermission(); } catch (_) {} } };
  function fire(s) {
    if (!isAdmin()) return;
    const title = 'Strong setup: ' + niceType(s), body = s.market + ' \u00B7 ' + Number(s.winPct).toFixed(0) + '% of the last ' + (s.n || WINDOW) + ' ticks';
    effects();
    banner(title, body, s);
    if (document.hidden && soundOn() && FX.notify) systemNotice(title, body, s.symbol + niceType(s));
  }
  function test() {
    if (!isAdmin()) return;
    const s = { type: 'EVEN', winPct: 61.4, market: 'Volatility 100 (1s) Index', symbol: 'TEST', n: 1000 };
    effects();
    banner('Test alert: ' + niceType(s), 'This is how a strong setup will look.', null);
    if (soundOn() && FX.notify && 'Notification' in window && Notification.permission === 'granted') systemNotice('Test alert', 'Alerts are working on this phone.', 'itc-test');
  }

  // ---- the switch on the Signals tab, and the sound options in the side menu ----
  let fxOpen = false;   // the sound options stay folded away until the arrow is tapped
  const paint = () => {
    const sw = $('itcAlertOn'); if (sw) sw.checked = S.on;
    const eo = $('itcAlertEO'), ou = $('itcAlertOU'); if (eo) eo.checked = S.eo; if (ou) ou.checked = S.ou;
    const st = $('itcAlertState'); if (st) st.textContent = S.on ? 'On' : 'Off';
    const fx = $('soundOptions'), ar = $('soundArrow'); if (ar) ar.hidden = !soundOn(); if (fx) fx.hidden = !soundOn() || !fxOpen;
    [['itcFxChime', 'chime'], ['itcFxVibrate', 'vibrate'], ['itcFxNotify', 'notify']].forEach(([id, k]) => { const el = $(id); if (el) el.checked = FX[k]; });
  };
  function start() { clearInterval(timer); seen = new Set(scan().map(s => s.symbol + niceType(s))); timer = setInterval(check, SCAN_EVERY); }   // setups already showing are not announced again
  function setOn(v) {
    S.on = v; save(); paint();
    if (v && !isAdmin()) { S.on = false; save(); paint(); return; }
    if (v) { audio(); start(); askPermission(); if (window.ITC_APP && window.ITC_APP.showToast) window.ITC_APP.showToast('Alerts are on. You will be told when a strong setup appears.'); }
    else { clearInterval(timer); timer = 0; if (window.ITC_APP && window.ITC_APP.showToast) window.ITC_APP.showToast('Alerts are off.'); }
  }
  { const pp = () => $('itcPopups'); const wire = () => { const el = pp(); if (!el || el.dataset.ready) return; el.dataset.ready = '1'; try { el.checked = localStorage.getItem('itc_popups') === '1'; } catch (_) {} el.addEventListener('change', e => { try { localStorage.setItem('itc_popups', e.target.checked ? '1' : '0'); } catch (_) {} }); }; wire(); document.addEventListener('DOMContentLoaded', wire); setTimeout(wire, 1500); }
  function init() {
    const sw = $('itcAlertOn'); if (!sw || sw.dataset.ready) return; sw.dataset.ready = '1';
    paint();
    sw.addEventListener('change', e => setOn(e.target.checked));
    [['itcAlertEO', 'eo'], ['itcAlertOU', 'ou']].forEach(([id, k]) => { const el = $(id); if (el) el.addEventListener('change', e => { S[k] = e.target.checked; save(); }); });
    [['itcFxChime', 'chime'], ['itcFxVibrate', 'vibrate'], ['itcFxNotify', 'notify']].forEach(([id, k]) => { const el = $(id); if (el) el.addEventListener('change', e => { FX[k] = e.target.checked; saveFx(); if (k === 'notify') askPermission(); if (e.target.checked) { audio(); if (k === 'chime') chime(); else if (k === 'vibrate' && navigator.vibrate) try { navigator.vibrate(120); } catch (_) {} } }); });
    const arrow = $('soundArrow'); if (arrow) arrow.addEventListener('click', () => { fxOpen = !fxOpen; arrow.setAttribute('aria-expanded', String(fxOpen)); arrow.setAttribute('aria-label', fxOpen ? 'Hide sound options' : 'Show sound options'); paint(); });
    const t = $('itcAlertTest'); if (t) t.addEventListener('click', () => { audio(); test(); });
    window.addEventListener('itc:sound-changed', paint);
    document.addEventListener('pointerdown', function once() { document.removeEventListener('pointerdown', once); if (S.on) audio(); }, { once: true });   // lets the chime play after a page reload
    const begin = () => { let tries = 0; const w = setInterval(() => { if (E() && window.ITC_MARKET_DATA || ++tries > 30) { clearInterval(w); if (S.on && isAdmin()) start(); } }, 1000); };
    if (S.on && isAdmin()) begin();
    // unlocking the Signals tab resumes the alerts; locking it (or the admin session ending) stops them and hides any banner
    window.addEventListener('itc:admin-changed', () => {
      if (isAdmin()) { if (S.on) begin(); }
      else { hideUse(); clearInterval(timer); timer = 0; clearTimeout(bannerTimer); const b = $('itcAlertBanner'); if (b) b.classList.remove('show'); }
      paint();
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  window.ITC_ALERTS = { test, isOn: () => S.on, scan };
})();
