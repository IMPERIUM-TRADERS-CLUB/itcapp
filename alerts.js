// ITC strong-setup alerts. The switch is in the side menu (Alerts: On / Off, with an Alert options row). While the site (or the installed app) is open, the live markets are checked every few
// seconds with the same signal rules as the Signals scanner (ITC_SIGNAL_ENGINE: Even / Odd 55%+, Over / Under with clean losing digits, last 1,000 ticks).
// When a NEW strong setup appears you get a chime, a vibration, a banner and (if allowed) a phone notification. OFF until the person taps it on.
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const LS = 'itc_alerts_v1';
  const S = Object.assign({ on: false, eo: true, ou: true, sound: true, vibrate: true, notify: true }, (() => { try { return JSON.parse(localStorage.getItem(LS)) || {}; } catch (_) { return {}; } })());
  const save = () => { try { localStorage.setItem(LS, JSON.stringify(S)); } catch (_) {} };
  const EO_MIN = 55, MAX_PCT = 10, WINDOW = 1000, SCAN_EVERY = 5000, SAME_SETUP_MS = 10 * 60 * 1000, ANY_ALERT_MS = 30 * 1000;
  const E = () => window.ITC_SIGNAL_ENGINE;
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
    if (!S.on) return;
    const top = scan(), keys = new Set(top.map(s => s.symbol + niceType(s))), now = Date.now();
    const fresh = top.filter(s => { const k = s.symbol + niceType(s); return !seen.has(k) && now - (lastFor[k] || 0) > SAME_SETUP_MS; });
    seen = keys;
    if (fresh.length && now - lastAny > ANY_ALERT_MS) { const s = fresh[0]; lastFor[s.symbol + niceType(s)] = now; lastAny = now; fire(s); }
  }

  // ---- telling the person ----
  function banner(title, body, market) {
    let b = $('itcAlertBanner'); if (!b) { b = document.createElement('div'); b.id = 'itcAlertBanner'; b.setAttribute('role', 'alert'); document.body.appendChild(b); }
    b.innerHTML = '<span class="ia-bell">\uD83D\uDD14</span><div class="ia-text"><b></b><small></small></div><button type="button" class="ia-view">View</button><button type="button" class="ia-x" aria-label="Close">\u00D7</button>';
    b.querySelector('b').textContent = title; b.querySelector('small').textContent = body;
    b.querySelector('.ia-x').onclick = () => b.classList.remove('show');
    b.querySelector('.ia-view').onclick = () => { b.classList.remove('show'); try { window.ITC_MARKET_DATA && market && window.ITC_MARKET_DATA.selectMarket && window.ITC_MARKET_DATA.selectMarket(market); } catch (_) {} const nav = document.querySelector('.nav-link[data-page="markethunter"]'); if (nav) nav.click(); };
    b.classList.add('show'); clearTimeout(bannerTimer); bannerTimer = setTimeout(() => b.classList.remove('show'), 15000);
  }
  function systemNotice(title, body, tag) {
    if (!S.notify || !('Notification' in window) || Notification.permission !== 'granted') return;
    const opts = { body, tag, icon: 'icons/itc-192.png', badge: 'icons/itc-192.png', vibrate: [200, 100, 200], renotify: true };
    if (navigator.serviceWorker && navigator.serviceWorker.getRegistration) navigator.serviceWorker.getRegistration().then(r => { if (r && r.showNotification) r.showNotification(title, opts); else try { new Notification(title, opts); } catch (_) {} }).catch(() => {});
    else try { new Notification(title, opts); } catch (_) {}
  }
  function fire(s) {
    const title = 'Strong setup: ' + niceType(s), body = s.market + ' \u00B7 ' + Number(s.winPct).toFixed(0) + '% of the last ' + (s.n || WINDOW) + ' ticks';
    if (S.sound) chime();
    if (S.vibrate && navigator.vibrate) try { navigator.vibrate([200, 100, 200]); } catch (_) {}
    banner(title, body, s.market);
    if (document.hidden) systemNotice(title, body, s.symbol + niceType(s));
  }
  function test() {
    const s = { type: 'EVEN', winPct: 61.4, market: 'Volatility 100 (1s) Index', symbol: 'TEST', n: 1000 };
    if (S.sound) chime(); if (S.vibrate && navigator.vibrate) try { navigator.vibrate([200, 100, 200]); } catch (_) {}
    banner('Test alert: ' + niceType(s), 'This is how a strong setup will look.', '');
    if (S.notify && 'Notification' in window && Notification.permission === 'granted') systemNotice('Test alert', 'Alerts are working on this phone.', 'itc-test');
  }

  // ---- bell + settings panel ----
  const paint = () => {   // side-menu row: label, switch position and the options row
    const n = $('alertsToggleNav'); if (n) { n.classList.toggle('aria-on', S.on); n.setAttribute('aria-checked', String(S.on)); const l = n.querySelector('.tt-label'); if (l) l.textContent = 'Alerts: ' + (S.on ? 'On' : 'Off'); }
    const o = $('alertsOptionsNav'); if (o) o.hidden = !S.on;
  };
  function start() { clearInterval(timer); seen = new Set(scan().map(s => s.symbol + niceType(s))); timer = setInterval(check, SCAN_EVERY); }   // setups already showing are not announced again
  function setOn(v) {
    S.on = v; save(); paint(); const sw = $('itcAlertOn'); if (sw) sw.checked = v;
    if (v) { audio(); start(); if (S.notify && 'Notification' in window && Notification.permission === 'default') { try { Notification.requestPermission(); } catch (_) {} } if (window.ITC_APP && window.ITC_APP.showToast) window.ITC_APP.showToast('Alerts are on. You will hear a chime for a strong setup.'); }
    else { clearInterval(timer); timer = 0; if (window.ITC_APP && window.ITC_APP.showToast) window.ITC_APP.showToast('Alerts are off.'); }
  }
  function panel() {
    let p = $('itcAlertPanel'); if (p) { p.classList.toggle('open'); return; }
    p = document.createElement('div'); p.id = 'itcAlertPanel'; p.className = 'open';
    const row = (id, label, on) => '<div class="ia-row"><span>' + label + '</span><label class="switch"><input type="checkbox" id="' + id + '"' + (on ? ' checked' : '') + '><span></span></label></div>';
    p.innerHTML = '<div class="ia-head"><b>Strong setup alerts</b><button type="button" id="itcAlertClose" aria-label="Close">\u00D7</button></div>'
      + row('itcAlertOn', 'Alerts', S.on) + '<div class="ia-sub">Tell me about</div>' + row('itcAlertEO', 'Even / Odd', S.eo) + row('itcAlertOU', 'Over / Under', S.ou)
      + '<div class="ia-sub">How</div>' + row('itcAlertSound', 'Chime', S.sound) + row('itcAlertVib', 'Vibrate', S.vibrate) + row('itcAlertNotif', 'Phone notification', S.notify)
      + '<button type="button" class="ia-test" id="itcAlertTest">Test alert</button>'
      + '<p class="ia-note">Alerts work while ITC is open in your browser or installed app. A strong setup is a pattern in the recent ticks, not a promise that the next trade wins.</p>';
    document.body.appendChild(p);
    const bind = (id, key) => $(id).addEventListener('change', e => { S[key] = e.target.checked; save(); if (key === 'notify' && S.notify && 'Notification' in window && Notification.permission === 'default') { try { Notification.requestPermission(); } catch (_) {} } });
    $('itcAlertOn').addEventListener('change', e => setOn(e.target.checked)); bind('itcAlertEO', 'eo'); bind('itcAlertOU', 'ou'); bind('itcAlertSound', 'sound'); bind('itcAlertVib', 'vibrate'); bind('itcAlertNotif', 'notify');
    $('itcAlertTest').addEventListener('click', () => { audio(); test(); }); $('itcAlertClose').addEventListener('click', () => p.classList.remove('open'));
    document.addEventListener('pointerdown', e => { if (p.classList.contains('open') && !p.contains(e.target) && !e.target.closest('#alertsOptionsNav')) p.classList.remove('open'); });
  }
  const closeMenu = () => { const c = $('sidebarClose'); if (c) c.click(); };
  function init() {
    const tg = $('alertsToggleNav'), op = $('alertsOptionsNav'); if (!tg || tg.dataset.ready) return; tg.dataset.ready = '1';
    paint();
    tg.addEventListener('click', () => setOn(!S.on));
    if (op) op.addEventListener('click', () => { closeMenu(); setTimeout(panel, 250); });
    document.addEventListener('pointerdown', function once() { document.removeEventListener('pointerdown', once); if (S.on) audio(); }, { once: true });   // lets the chime play after a page reload
    if (S.on) { let tries = 0; const w = setInterval(() => { if (E() && window.ITC_MARKET_DATA || ++tries > 30) { clearInterval(w); if (S.on) start(); } }, 1000); }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  window.ITC_ALERTS = { test, isOn: () => S.on, scan };
})();
