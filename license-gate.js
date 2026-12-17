// ITC licence gate. Imperium Traders Club (ITC) is proprietary software. All rights reserved. See LICENSE.
// The app only runs on the domains listed in ALLOWED. When ITC licenses the app to someone with their own branding and domain,
// add that domain here (e.g. 'their-site.com'); a copy on any other address shows the lock screen below and does not start.
// Note: this is a deterrent, not an unbreakable lock. Keep the repository PRIVATE and do not publish the source anywhere.
(function () {
  'use strict';
  var ALLOWED = ['imperium-traders-club.github.io'];
  var host = String(location.hostname || '').toLowerCase();
  var local = !host || host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
  var ok = local || ALLOWED.some(function (d) { return host === d || host.slice(-(d.length + 1)) === '.' + d; });
  // also refuse to run inside someone else's page (frame or embed)
  var framed = false;
  try { framed = window.top !== window.self && String(window.top.location.hostname).toLowerCase() !== host; } catch (_) { framed = true; }
  if (ok && !framed) {
    try { console.log('%cImperium Traders Club', 'color:#d9a51b;font-size:18px;font-weight:700', '\nProprietary software. Copying, hosting or reselling it without a licence from ITC is prohibited and will be pursued.'); } catch (_) {}
    return;
  }
  var html = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Unlicensed copy</title></head>'
    + '<body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#0a0a0a;color:#f5e6b8;font-family:system-ui,sans-serif;text-align:center;padding:24px">'
    + '<div style="max-width:420px"><div style="font-size:54px">&#128274;</div><h1 style="color:#d9a51b;font-size:24px;margin:10px 0">Unlicensed copy</h1>'
    + '<p style="line-height:1.6">This software is the proprietary property of <b>Imperium Traders Club</b>. It is not licensed to run on this address.</p>'
    + '<p style="line-height:1.6;color:#d6c48c">Copying, hosting, reselling or redistributing it without a written licence is prohibited and may lead to legal action.</p>'
    + '<p style="margin-top:22px"><a href="https://t.me/IMPTC" style="color:#111;background:#d9a51b;padding:11px 20px;border-radius:10px;text-decoration:none;font-weight:700">Contact ITC to get a licence</a></p></div></body></html>';
  try { document.open(); document.write(html); document.close(); } catch (_) { document.documentElement.innerHTML = html; }
  try { window.stop(); } catch (_) {}
  throw new Error('ITC: unlicensed copy');
})();
