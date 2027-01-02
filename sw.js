const CACHE_NAME = 'itc-build-294';
const SOUNDS = ['./sounds/sonar.mp3', './sounds/win.mp3', './sounds/loss.mp3', './sounds/aria-welcome.mp3', './sounds/aria-lines.mp3', './sounds/aria-lines-2.mp3'];   // kept on the phone so the sonar and the win / loss sounds always play
const APP_SHELL = [
  './', './index.html', './style.css', './itc-theme.css', './itc-design.css', './aria-knowledge-5.js?v=5', './aria-skills-2.js', './digit-window.js?v=285', './light-white.js?v=288', './itc-light-fix.css?v=289', './aria-perf.js?v=282', './split-chart.js?v=286', './bot-sync.js?v=285', './run-watch.js?v=286', './draw-ops.js?v=285', './license-gate.js', './competition.css', './voice.js', './alerts.css', './alerts.js', './competition.js', './app.js?v=294', './config.js?v=9.11', './market-live.js', './charts-live.js', './signal-engine.js', './auto-signals.js', './admin-gate.js', './bot-extract.js', './bots-library.js', './deriv-trader.js', './bot-maker.js', './settings-page.js', './security.js?v=1', './security.css?v=1', './trade-icons.js?v=5', './trader-ui.js?v=273', './dbot-template.js', './speedbot.js', './sniper.js?v=292', './scalper-brain.js?v=3', './quick-strategy.js', './run-panel.js', './social-links.js', './signal-link.js', './canvas-spec.js',
  './enhancements.js', './ea-extras.js?v=287', './scan-radar.js', './lab.js?v=2', './profile.js', './dashboard-home.js', './itc-quick-plans.js', './deriv-account.js?v=87', './account-display.js?v=284', './real-trading.js?v=252', './bot-runner.js?v=293', './canvas-info.js?v=1', './copy-trading.js', './market-hunter.js', './pro-ai-strategy.js?v=6', './pro-ai.js?v=283', './auto-trades.js?v=252', './auto-trades.css?v=1', './theme-colors.js', './aria-knowledge.js', './aria-knowledge-2.js', './aria-knowledge-3.js?v=281', './aria-knowledge-4.js?v=3', './aria-swahili.js', './aria-skills.js', './ai-itc.jpg', './ai-pro.jpg', './aria-clips.js', './aria-learn.js', './share-card.js', './aria.js', './ui-polish.js', './aria.jpg', './aria-2.jpg', './aria-3.jpg', './aria-4.jpg', './aria-5.jpg', './live-feed.js', './sound.js', './circle-ai.js?v=284', './tv-params.js', './install-app.js?v=294', './signal-alerts.js', './bots-data.js', './theme.css', './theme.js', './manifest.webmanifest',
  './imperium-logo.jpg', './imperium-logo.svg', './icons/itc-192.png', './icons/itc-512.png'
];
self.addEventListener('install', event => {
  // each file is saved on its own, so one slow or missing file can no longer stop the whole app from being saved for offline use
  event.waitUntil(caches.open(CACHE_NAME).then(cache => Promise.all(APP_SHELL.concat(SOUNDS).map(u => cache.add(new Request(u, { cache: 'reload' })).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
const BLOCKLY_URL = 'https://unpkg.com/blockly@12.3.1/blockly.min.js';
self.addEventListener('install', event => {
  // Keep the Bot Builder engine for offline use (best effort; the app still installs if this fails).
  event.waitUntil(caches.open(CACHE_NAME).then(cache => fetch(BLOCKLY_URL, { mode: 'no-cors' }).then(res => cache.put(BLOCKLY_URL, res)).catch(() => {})));
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (request.url === BLOCKLY_URL) {
    event.respondWith(caches.match(request).then(cached => cached || fetch(request).then(res => { const copy = res.clone(); caches.open(CACHE_NAME).then(c => c.put(request, copy)); return res; })));
    return;
  }
  if (url.origin !== self.location.origin) return;
  if (/\/sounds\/[\w.-]+\.mp3$/.test(url.pathname)) {   // sound files never change: serve them from the phone first
    event.respondWith(caches.match(request).then(cached => cached || fetch(request).then(res => { if (res && res.ok) { const copy = res.clone(); caches.open(CACHE_NAME).then(c => c.put(request, copy)); } return res; })));
    return;
  }
  // Network-first so updates show immediately. Offline (or on a connection that is connected but dead) the saved copy is used instead:
  // it is found WITHOUT the ?v=12 number on the end, so the styles and scripts are never missed just because their version number changed.
  const saved = () => caches.match(request, { ignoreSearch: true }).then(c => c || (request.mode === 'navigate' ? caches.match('./index.html', { ignoreSearch: true }) : undefined));
  // 'no-cache' = always ask the server if the file changed (a quick 304 when it did not), so a new upload shows straight away instead of after the host's ~10 minute copy expires
  const net = (request.mode === 'navigate' ? fetch(request.url, { cache: 'no-cache', credentials: 'same-origin' }) : fetch(request, { cache: 'no-cache' })).then(response => {
    if (response && response.ok) {
      const copy = response.clone(), tag = r => r && (r.headers.get('etag') || r.headers.get('last-modified') || r.headers.get('content-length'));
      caches.open(CACHE_NAME).then(async cache => {
        let changed = false; try { const old = await cache.match(request); changed = Boolean(old) && tag(old) !== tag(response); } catch (_) {}
        await cache.put(request, copy);
        // a newer app file arrived in the background (slow connection showed the saved copy first): tell the open page so it can offer a refresh
        if (changed && /(\.(js|css|html)|\/)$/.test(url.pathname)) self.clients.matchAll().then(list => list.forEach(c => c.postMessage({ type: 'itc-update' })));
      });
    }
    return response;
  });
  const slow = new Promise(resolve => setTimeout(() => resolve(saved()), request.mode === 'navigate' ? 25000 : 3500));   // no answer in 3.5 s: show the saved copy instead of a blank, unstyled page
  event.respondWith(Promise.race([
    net.catch(() => saved().then(c => c || Response.error())),   // never hand the app page to a script or sound that could not load
    slow.then(c => c || net)
  ]));
});

// tapping a strong-setup notification brings the ITC app to the front
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => { for (const c of list) { if ('focus' in c) return c.focus(); } return self.clients.openWindow('./index.html'); }));
});
