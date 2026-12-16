// ITC Bulk Trader + Manual Trader: DTrader-style screens. Buttons place real Deriv contracts through ITC_TRADE (confirmation required).
(() => {
  'use strict';
  const E = window.ITC_SIGNAL_ENGINE;
  const bulk = document.getElementById('page-bulktrader'), man = document.getElementById('page-manualtrader');
  if (!E || !bulk || !man || !document.getElementById('tbPies')) return;
  const $ = id => document.getElementById(id);
  const toast = t => window.ITC_APP && window.ITC_APP.showToast(t);
  const PUBLIC_WS_URL = 'wss://api.derivws.com/trading/v1/options/ws/public';
  const NAMES = E.MARKETS, bySym = Object.fromEntries(NAMES.map(([n, s]) => [s, n]));
  const CT = { risefall: ['CALL', 'PUT'], evenodd: ['DIGITEVEN', 'DIGITODD'], overunder: ['DIGITOVER', 'DIGITUNDER'], matchesdiffers: ['DIGITMATCH', 'DIGITDIFF'], higherlower: ['CALL', 'PUT'], touch: ['ONETOUCH', 'NOTOUCH'] };
  const LBL = { CALL: 'Rise', PUT: 'Fall', DIGITEVEN: 'Even', DIGITODD: 'Odd', DIGITOVER: 'Over', DIGITUNDER: 'Under', DIGITMATCH: 'Matches', DIGITDIFF: 'Differs', ONETOUCH: 'Touch', NOTOUCH: 'No Touch' };
  const needsDigit = t => t === 'overunder' || t === 'matchesdiffers';
  const accBarrierQuotes = new Map(), accBarrierPending = new Map(), activeAccBarriers = new Map();
  let accBarrierSocket = null, accBarrierConnect = null, accBarrierRequestId = 40000, accBarrierDebounce = 0;
  const accBarrierKey = (symbol, growth) => symbol + '|' + Number(growth).toFixed(2);
  const accGrowth = () => Number($('mtGrowth').value) || 3;
  const estimateBarrierRatio = (sym, growth) => {
    const base = ({ 1: 0.04489, 2: 0.04061, 3: 0.03797, 4: 0.03603, 5: 0.03438 })[Math.round(growth)] || 0.03797;
    let m = /^(1HZ)?(\d+)V$/.exec(sym || ''), vol = 100, sec = 1;
    if (m) { vol = Number(m[2]); sec = m[1] ? 1 : 2; } else if ((m = /^R_(\d+)$/.exec(sym || ''))) { vol = Number(m[1]); sec = 2; }
    return base * (vol / 100) * Math.sqrt(sec) / 100; // approximate ratio; a live Deriv proposal replaces it when available
  };
  function handleAccBarrierMessage(event) {
    let message; try { message = JSON.parse(event.data); } catch (_) { return; }
    const reqId = Number(message.req_id), request = accBarrierPending.get(reqId);
    if (!request) return;
    clearTimeout(request.timer); accBarrierPending.delete(reqId);
    if (message.error) return;
    const proposal = message.proposal, details = proposal && proposal.contract_details;
    const ratio = Number(details && details.tick_size_barrier);
    if (!Number.isFinite(ratio) || ratio <= 0 || ratio >= 1) return;
    const percentText = String(details.tick_size_barrier_percentage || '');
    const meta = {
      symbol: request.symbol, growth: request.growth, ratio,
      percent: Number(percentText.replace('%', '')) || ratio * 100,
      quoteSpot: Number(proposal.spot),
      high: Number(details.high_barrier), low: Number(details.low_barrier),
      maxTicks: Number(details.maximum_ticks), maxPayout: Number(details.maximum_payout)
    };
    accBarrierQuotes.set(request.key, meta);
    if (request.key === accBarrierKey($('mtMarket').value, accGrowth())) schedule();
  }
  function connectAccBarrierSocket() {
    if (accBarrierSocket && accBarrierSocket.readyState === WebSocket.OPEN) return Promise.resolve(accBarrierSocket);
    if (accBarrierConnect) return accBarrierConnect;
    accBarrierConnect = new Promise((resolve, reject) => {
      let socket, settled = false, timeout;
      const finish = (error, value) => {
        if (settled) return;
        settled = true; clearTimeout(timeout);
        if (error) reject(error); else resolve(value);
      };
      try { socket = new WebSocket(PUBLIC_WS_URL); }
      catch (error) { finish(error); return; }
      accBarrierSocket = socket;
      timeout = setTimeout(() => { try { socket.close(); } catch (_) {} finish(new Error('Barrier preview connection timed out.')); }, 10000);
      socket.addEventListener('open', () => finish(null, socket), { once: true });
      socket.addEventListener('message', handleAccBarrierMessage);
      socket.addEventListener('error', () => finish(new Error('Deriv barrier preview is unavailable.')));
      socket.addEventListener('close', () => {
        if (accBarrierSocket === socket) accBarrierSocket = null;
        for (const request of accBarrierPending.values()) clearTimeout(request.timer);
        accBarrierPending.clear(); schedule();
        finish(new Error('Deriv barrier preview connection closed.'));
      });
    }).finally(() => { accBarrierConnect = null; });
    return accBarrierConnect;
  }
  function requestAccBarrierQuote() {
    if ($('mtType').value !== 'accumulator') return;
    const symbol = $('mtMarket').value, growth = accGrowth(), key = accBarrierKey(symbol, growth);
    if (accBarrierQuotes.has(key) || [...accBarrierPending.values()].some(request => request.key === key)) return;
    clearTimeout(accBarrierDebounce);
    accBarrierDebounce = setTimeout(async () => {
      try {
        const socket = await connectAccBarrierSocket();
        if (socket.readyState !== WebSocket.OPEN || key !== accBarrierKey($('mtMarket').value, accGrowth())) return;
        const account = window.ITC_DERIV_ACCOUNT && window.ITC_DERIV_ACCOUNT.getStatus().account;
        const currency = /^[A-Z0-9]{2,20}$/.test(String(account && account.currency || '')) ? account.currency : 'USD';
        const requestId = ++accBarrierRequestId;
        const timer = setTimeout(() => { accBarrierPending.delete(requestId); }, 10000);
        accBarrierPending.set(requestId, { key, symbol, growth, timer });
        socket.send(JSON.stringify({
          proposal: 1, amount: Math.max(0.35, Number($('mtStake').value) || 1), basis: 'stake',
          contract_type: 'ACCU', currency, underlying_symbol: symbol, growth_rate: growth / 100, req_id: requestId
        }));
      } catch (_) { schedule(); } // keep the local estimate if Deriv's preview socket is unavailable
    }, 180);
  }
  function latestActiveAccBarrier(symbol, growth) {
    let latest = null;
    activeAccBarriers.forEach(barrier => {
      if (barrier.symbol === symbol && barrier.growth === growth && (!latest || barrier.updatedAt > latest.updatedAt)) latest = barrier;
    });
    return latest;
  }
  // ---- Accumulators: buy, watch the live profit, sell any time (or let take profit close it) ----
  function accPanel() {
    let el = $('mtAccOpen');
    if (!el) { el = document.createElement('div'); el.id = 'mtAccOpen'; el.style.cssText = 'margin-top:10px;padding:8px 10px;border:1px solid #5e4a18;border-radius:10px;background:#120f05;color:#ffe9c7;font-size:12px;display:none;align-items:center;justify-content:space-between;gap:8px';
      $('mtBuy').insertAdjacentElement('afterend', el);
      el.addEventListener('click', e => { const b = e.target.closest('[data-sell]'); if (!b) return; b.disabled = true; window.ITC_TRADE.sell(b.dataset.sell).then(() => toast('Accumulator sold.')).catch(err => { b.disabled = false; toast('Sell failed: ' + (err.message || err)); try { window.ITC_DERIV_ACCOUNT.notice('Sell failed', String(err.message || err)); } catch (_) {} }); }); }
    return el;
  }
  function placeAccumulator() {
    const T = window.ITC_TRADE; if (!T) { toast('Trading module did not load. Reload the page.'); return; }
    const sym = $('mtMarket').value, growth = Number($('mtGrowth').value) || 3, tp = $('mtTP').checked ? Number($('mtTPValue').value) : 0, panel = accPanel();
    const params = { symbol: sym, symbolName: bySym[sym], contract_type: 'ACCU', amount: Number($('mtStake').value), growth_rate: growth / 100, take_profit: tp > 0 ? tp : undefined,
      onUpdate: c => {
        const p = Number(c.profit) || 0, f = p >= 0 ? '+' : '';
        const contractId = String(c.contract_id || '');
        const closed = c.is_sold || c.is_expired || c.status === 'won' || c.status === 'lost';
        const high = Number(c.current_spot_high_barrier), low = Number(c.current_spot_low_barrier), spot = Number(c.current_spot);
        if (closed) activeAccBarriers.delete(contractId);
        else if (contractId && Number.isFinite(high) && Number.isFinite(low) && Number.isFinite(spot) && spot > 0) {
          activeAccBarriers.set(contractId, { symbol: sym, growth, high, low, spot, ratio: Math.max(Math.abs(high - spot), Math.abs(spot - low)) / spot, updatedAt: Date.now() });
        }
        if (sym === $('mtMarket').value) schedule();
        if (closed) { panel.style.display = 'flex'; panel.innerHTML = '<span>Accumulator closed \u00B7 ' + f + p.toFixed(2) + '</span>'; return; }
        panel.style.display = 'flex'; panel.innerHTML = '<span>Accumulator open \u00B7 profit ' + f + p.toFixed(2) + (c.tick_count ? ' \u00B7 ' + c.tick_count + ' ticks' : '') + '</span><button type="button" class="button secondary" data-sell="' + c.contract_id + '" style="padding:4px 12px">Sell now</button>';
      } };
    T.execute(params, { count: 1, label: 'Accumulator ' + $('mtGrowth').value + '%', priority: true });
  }
  function place(kind, side, count) {
    if (!window.ITC_TRADE) { toast('Trading module did not load. Reload the page.'); return; }
    const man = kind === 'man', type = man ? $('mtType').value : $('tbType').value;
    if (man && type === 'accumulator') { placeAccumulator(); return; }
    const ct = CT[type] && CT[type][side];
    if (!ct) { toast('Accumulators are not available for trading in this version.'); return; }
    const sym = man ? $('mtMarket').value : $('tbMarket').value;
    const params = {
      symbol: sym, symbolName: bySym[sym], contract_type: ct,
      amount: Number(man ? $('mtStake').value : $('tbStake').value),
      duration: man ? parseInt($('mtDur').value, 10) || 5 : Math.max(1, Math.min(10, Math.floor(Number($('tbDur').value) || 1)))
    };
    if (needsDigit(type)) params.barrier = man ? $('mtPred').value : $('tbPredict').value;
    if (man && (type === 'higherlower' || type === 'touch')) params.barrier = ($('mtBar').value || '+0.25').trim();
    const label = LBL[ct] + (params.barrier !== undefined ? ' ' + params.barrier : '');
    window.ITC_TRADE.execute(params, { count, label, priority: true });
  }
  const active = () => bulk.classList.contains('active') ? 'bulk' : man.classList.contains('active') ? 'man' : '';
  const wantedSymbol = () => active() === 'bulk' ? $('tbMarket').value : $('mtMarket').value;
  const wantedCount = () => active() === 'bulk' ? Math.max(50, Math.min(5000, Number($('tbTicks').value) || 1000)) : (['evenodd', 'overunder', 'matchesdiffers'].includes($('mtType').value) ? 1000 : 300);

  // ---- fill selects ----
  const group = (label, list) => '<optgroup label="' + label + '">' + list.map(([n, s]) => '<option value="' + s + '">' + n + '</option>').join('') + '</optgroup>';
  const opts = group('Volatility Indices', NAMES.filter(m => m[0].startsWith('Volatility'))) + group('Jump Indices', NAMES.filter(m => m[0].startsWith('Jump')));
  $('tbMarket').innerHTML = opts; $('mtMarket').innerHTML = opts;
  $('tbMarket').value = '1HZ100V'; $('mtMarket').value = '1HZ100V';

  // ---- feed (shared live feed: ITC_FEED) ----
  const FEED = window.ITC_FEED, feeds = FEED ? FEED.feeds : {};
  function connect() { if (FEED && active() && !document.hidden) FEED.start(); }
  function disconnect() { if (FEED) FEED.stopLater(60000); }
  function request() { if (FEED && active() && !document.hidden) FEED.watch(wantedSymbol(), wantedCount()); }
  if (FEED) FEED.onUpdate(() => schedule());
  // LIVE badge next to the price so you can see the feed moving.
  function livePill(host) { if (!host || host.querySelector('.live-pill')) return; const s = document.createElement('span'); s.className = 'live-pill'; s.textContent = 'CONNECTING'; host.appendChild(s); return s; }
  const pills = [livePill($('tbPrice') && $('tbPrice').parentElement), livePill($('mtName') && $('mtName').parentElement)].filter(Boolean);
  setInterval(() => {
    if (!FEED || !active()) return; const s = FEED.status(), f = FEED.get(wantedSymbol());
    pills.forEach(p => { p.className = 'live-pill ' + (s.live ? 'on' : 'wait'); p.textContent = s.live ? 'LIVE · ' + (f ? f.n : 0) + ' ticks' : (s.open || s.mode === 'account' ? 'WAITING FOR TICKS' : 'CONNECTING'); });
  }, 1000);
  let raf = 0; const schedule = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; render(); }); };
  const fmt = (v, pip) => Number(v).toFixed(Math.max(0, Math.min(8, pip)));

  // ================= BULK TRADER =================
  const TYPES = {
    evenodd: { l: 'Even', r: 'Odd', pred: false }, overunder: { l: 'Over', r: 'Under', pred: true },
    matchesdiffers: { l: 'Matches', r: 'Differs', pred: true }, risefall: { l: 'Rise', r: 'Fall', pred: false }
  };
  const COLORS = { green: '#22d36b', blue: '#2a8cff', red: '#ff4a4a', orange: '#ff9f2e', '': '#8d969a' };
  $('tbPies').innerHTML = Array.from({ length: 10 }, (_, d) => '<div class="tb-pie" data-d="' + d + '"><b>' + d + '</b><span>0.00%</span></div>').join('');
  function renderBulk() {
    const f = feeds[$('tbMarket').value]; if (!f) return;
    const type = TYPES[$('tbType').value], n = Math.max(50, Math.min(5000, Number($('tbTicks').value) || 1000));
    const prices = f.prices.slice(-n), digits = prices.map(p => E.lastDigit(p, f.pip));
    $('tbPrice').textContent = fmt(f.last, f.pip);
    // sliding cursor under the digit of the latest tick (same idea as the Digit Circles), pulsing on every tick
    (() => {
      const host = $('tbPies'); if (!host) return;
      let cur = document.getElementById('tbCursor');
      if (!cur) { cur = document.createElement('div'); cur.id = 'tbCursor'; cur.className = 'tb-cursor'; cur.innerHTML = '<svg viewBox="0 0 28 22"><path d="M2 21h24L14 2z"/></svg>'; host.appendChild(cur); }
      const d = E.lastDigit(f.last, f.pip), pie = host.querySelector('.tb-pie[data-d="' + d + '"]');
      const hr = host.getBoundingClientRect(); if (!pie || !hr.width) return; const pr = pie.getBoundingClientRect();
      cur.style.transform = 'translate(' + Math.round(pr.left - hr.left + pr.width / 2 - 14) + 'px,' + Math.round(pr.bottom - hr.top + 1) + 'px)';
      cur.style.opacity = (window.ITC_FEED && ITC_FEED.status().live) ? '1' : '0.35';
      cur.classList.remove('tick'); void cur.offsetWidth; cur.classList.add('tick');
    })();
 $('tbPrice').style.color = f.prev == null ? '' : (f.last > f.prev ? '#22d36b' : f.last < f.prev ? '#ff5a5a' : '');
    const counts = Array(10).fill(0); digits.forEach(d => counts[d]++);
    const pct = counts.map(c => digits.length ? c / digits.length * 100 : 0), flags = E.rankDigits(counts);
    const cur = digits[digits.length - 1];
    document.querySelectorAll('#tbPies .tb-pie').forEach(el => {
      const d = Number(el.dataset.d), col = COLORS[flags[d]];
      el.style.setProperty('--p', pct[d].toFixed(2)); el.style.setProperty('--c', col);
      el.classList.toggle('current', d === cur); el.querySelector('span').textContent = pct[d].toFixed(2) + '%';
    });
    const b = Number($('tbPredict').value);
    const winsLeft = { evenodd: d => d % 2 === 0, overunder: d => d > b, matchesdiffers: d => d === b, risefall: null }[$('tbType').value];
    let left, right;
    if ($('tbType').value === 'risefall') {
      let up = 0, down = 0; for (let i = 1; i < prices.length; i++) { if (prices[i] > prices[i - 1]) up++; else if (prices[i] < prices[i - 1]) down++; }
      left = up + down ? up / (up + down) * 100 : 50; right = 100 - left;
      $('tbChips').innerHTML = prices.slice(-8).map((p, i, a) => i ? '<span class="' + (p >= a[i - 1] ? 'win' : 'lose') + '">' + (p >= a[i - 1] ? 'R' : 'F') + '</span>' : '').join('');
    } else {
      left = pct.reduce((s, v, d) => s + (winsLeft(d) ? v : 0), 0); right = 100 - left;
      if ($('tbType').value === 'overunder') right = pct.reduce((s, v, d) => s + (d < b ? v : 0), 0);
      $('tbChips').innerHTML = digits.slice(-8).map(d => '<span class="' + (winsLeft(d) ? 'win' : 'lose') + '">' + ($('tbType').value === 'evenodd' ? (d % 2 ? 'O' : 'E') : d) + '</span>').join('');
    }
    $('tbLeftPct').textContent = left.toFixed(2) + '%'; $('tbRightPct').textContent = right.toFixed(2) + '%';
  }
  function syncBulkLabels() {
    const t = TYPES[$('tbType').value], b = $('tbPredict').value;
    $('tbPredictWrap').classList.toggle('hidden', !t.pred); $('tbRow3').classList.toggle('four', t.pred);
    $('tbLeft').firstChild.textContent = t.l + (t.pred ? ' ' + b : ''); $('tbRight').firstChild.textContent = t.r + (t.pred ? ' ' + b : '');
    schedule();
  }
  ['tbType', 'tbPredict'].forEach(id => $(id).addEventListener('change', syncBulkLabels));
  $('tbMarket').addEventListener('change', () => { request(); schedule(); });
  $('tbTicks').addEventListener('change', () => { $('tbTicks').value = wantedCount(); request(); schedule(); });
  const bulkCount = () => Math.max(1, Math.min(50, Math.floor(Number($('tbTrades').value) || 1)));
  $('tbLeft').addEventListener('click', () => place('bulk', 0, bulkCount())); $('tbRight').addEventListener('click', () => place('bulk', 1, bulkCount()));
  syncBulkLabels();

  // ================= MANUAL TRADER (DTrader look) =================
  const MT = [['accumulator', 'Accumulators'], ['risefall', 'Rise/Fall'], ['evenodd', 'Even/Odd'], ['overunder', 'Over/Under'], ['matchesdiffers', 'Matches/Differs'], ['higherlower', 'Higher/Lower'], ['touch', 'Touch/No Touch']];
  $('mtType').innerHTML = MT.map(([v, l]) => '<option value="' + v + '">' + l + '</option>').join('');
  const mtCanvas = $('mtChart'), ctx = mtCanvas.getContext('2d');
  const MT_DIGIT_TYPES = ['evenodd', 'overunder', 'matchesdiffers'];
  // ---- Aviator-style jet for the Accumulators chart ----
  const PL = { x: null, y: 0, a: 0, tx: 0, ty: 0, ta: 0, t: 0, boomAt: 0, boomX: 0, boomY: 0, boomDir: 0, lastKey: '' }; let planeRaf = 0, lastF = null, k = 0;
  // Accumulator barriers reset around the previous tick; the growth rate sets a relative width.
  // Use Deriv's exact proposal ratio when available, with a local estimate only as an offline fallback.
  function runStats(prices, ratio) {   // current streak first, then earlier streaks, newest first
    const runs = []; let cur = 0;
    for (let i = 1; i < prices.length; i++) {
      const previous = prices[i - 1], upper = previous * (1 + ratio), lower = previous * (1 - ratio);
      if (prices[i] >= upper || prices[i] <= lower) { runs.push(cur); cur = 0; } else cur++;
    }
    return { cur, runs: runs.reverse().slice(0, 12) };
  }
  function drawPlane(c, x, y, ang, t) {   // JetX-style fighter jet: silver body, red delta wings, afterburner and vapour trail
    c.save(); c.translate(x, y); c.rotate(ang); c.scale(1.25, 1.25); c.translate(-25, 0);   // the nose (arrow head) sits exactly on the tip of the tick line
    const fl = 9 + Math.sin(t / 45) * 4, tr = c.createLinearGradient(-22, 0, -95, 0); tr.addColorStop(0, 'rgba(255,255,255,.55)'); tr.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = tr; c.beginPath(); c.moveTo(-20, -2.2); c.lineTo(-95, -5); c.lineTo(-95, 5); c.lineTo(-20, 2.2); c.closePath(); c.fill();   // vapour trail
    c.fillStyle = 'rgba(255,150,40,.95)'; c.beginPath(); c.moveTo(-19, -2.4); c.lineTo(-19 - fl * 1.3, 0); c.lineTo(-19, 2.4); c.closePath(); c.fill();   // afterburner
    c.fillStyle = '#9fd4ff'; c.beginPath(); c.moveTo(-19, -1.2); c.lineTo(-19 - fl * 0.7, 0); c.lineTo(-19, 1.2); c.closePath(); c.fill();
    c.shadowColor = 'rgba(255,59,92,.8)'; c.shadowBlur = 10;
    c.fillStyle = '#a3142d'; c.beginPath(); c.moveTo(4, -2); c.lineTo(-10, -10); c.lineTo(-14, -10); c.lineTo(-9, -2); c.closePath(); c.fill();   // far wing
    c.fillStyle = '#c9182f'; c.beginPath(); c.moveTo(-11, -3); c.lineTo(-18, -12); c.lineTo(-21, -12); c.lineTo(-19, -3); c.closePath(); c.fill();   // tail fin
    c.fillStyle = '#e8edf3'; c.beginPath(); c.moveTo(25, 0); c.quadraticCurveTo(14, -4.5, -14, -3.6); c.lineTo(-20, -2.4); c.lineTo(-20, 2.4); c.lineTo(-14, 3.6); c.quadraticCurveTo(14, 4.5, 25, 0); c.closePath(); c.fill();   // fuselage
    c.shadowBlur = 0; c.fillStyle = '#e5233d'; c.fillRect(-12, -0.7, 20, 1.4);   // stripe
    c.fillStyle = '#ff3b5c'; c.beginPath(); c.moveTo(6, 2); c.lineTo(-15, 14); c.lineTo(-19, 14); c.lineTo(-13, 2); c.closePath(); c.fill();   // near wing
    c.fillStyle = '#2a8cff'; c.beginPath(); c.ellipse(10, -1.6, 5, 2, 0, 0, Math.PI * 2); c.fill();   // cockpit
    c.restore();
  }
  let lastPlaneDraw = 0;
  function planeLoop() { planeRaf = 0; if (active() !== 'man' || document.hidden || $('mtType').value !== 'accumulator' || !lastF) return; const nw = performance.now(); if (nw - lastPlaneDraw < 30) { planeRaf = requestAnimationFrame(planeLoop); return; } lastPlaneDraw = nw; drawManual(lastF); }   // about 30 redraws a second is plenty for the jet and keeps the phone cool
  function drawManual(f) {
    lastF = f;
    const wrap = mtCanvas.parentElement, dpr = window.devicePixelRatio || 1, W = wrap.clientWidth, H = wrap.clientHeight; if (!W || !H) return;
    if (mtCanvas.width !== Math.round(W * dpr) || mtCanvas.height !== Math.round(H * dpr)) { mtCanvas.width = Math.round(W * dpr); mtCanvas.height = Math.round(H * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    if (!f.prices.length) { ctx.fillStyle = '#8d969a'; ctx.font = '600 13px Inter, Arial, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('Loading chart…', W / 2, H / 2 + 20); ctx.textAlign = 'left'; return; }
    const s = f.prices.slice(-70), last = s[s.length - 1], acc = $('mtType').value === 'accumulator';
    const symbol = $('mtMarket').value, growth = accGrowth(), quote = acc ? accBarrierQuotes.get(accBarrierKey(symbol, growth)) : null;
    const activeBarrier = acc ? latestActiveAccBarrier(symbol, growth) : null;
    const ratio = acc ? (activeBarrier?.ratio || quote?.ratio || estimateBarrierRatio(symbol, growth)) : 0;
    const pct = ratio * 100;
    const prevSpot = acc && s.length > 1 ? s[s.length - 2] : last;
    const prevHigh = prevSpot * (1 + ratio), prevLow = prevSpot * (1 - ratio);
    const out = acc && s.length > 1 ? (last >= prevHigh || last <= prevLow ? (last > prevSpot ? 1 : -1) : 0) : 0; // touching either prior-tick boundary is a knockout
    const bands = acc ? s.map(price => ({ high: price * (1 + ratio), low: price * (1 - ratio) })) : [];
    if (activeBarrier && bands.length) bands[bands.length - 1] = { high: activeBarrier.high, low: activeBarrier.low };
    const currentBand = activeBarrier ? { high: activeBarrier.high, low: activeBarrier.low } : (bands[bands.length - 1] || { high: last, low: last });
    let lo = Math.min(...s), hi = Math.max(...s);
    if (acc) {
      lo = Math.min(lo, currentBand.low, prevLow); hi = Math.max(hi, currentBand.high, prevHigh);
    }
    const pad = (hi - lo || 1) * 0.15; lo -= pad; hi += pad;
    if (acc) {   // steady vertical scale: only widen when the line needs room, only tighten when it uses under half of it, and ease there, so the barrier box does not breathe
      const scaleKey = symbol + '|' + growth; if (PL.sym !== scaleKey || PL.glo == null) { PL.sym = scaleKey; PL.glo = lo; PL.ghi = hi; PL.vlo = lo; PL.vhi = hi; }
      if (lo < PL.glo || hi > PL.ghi) { PL.glo = Math.min(lo, PL.glo); PL.ghi = Math.max(hi, PL.ghi); } else if ((hi - lo) < 0.5 * (PL.ghi - PL.glo)) { PL.glo = lo; PL.ghi = hi; }
      PL.vlo += (PL.glo - PL.vlo) * 0.06; PL.vhi += (PL.ghi - PL.vhi) * 0.06; lo = PL.vlo; hi = PL.vhi;
    }
    const R = 64, pw = W - R, X = i => 10 + i * (pw * 0.62) / (s.length - 1 || 1), botPad = MT_DIGIT_TYPES.includes($('mtType').value) ? Math.min(H * 0.45, ($('mtDigits').offsetHeight || 0) + 12) : (acc ? 34 : 14), Y = v => 66 + (hi - v) / (hi - lo) * (H - 66 - botPad);
    ctx.font = '11px Inter, Arial, sans-serif'; ctx.textAlign = 'left';
    for (let k = 0; k <= 3; k++) { const v = lo + (hi - lo) * k / 3, y = Y(v); ctx.strokeStyle = '#ffffff10'; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(pw, y); ctx.stroke(); ctx.fillStyle = '#9aa3a8'; ctx.fillText(fmt(v, f.pip), pw + 8, y + 4); }
    const x0 = X(s.length - 1), y0 = Y(last);
    if (acc) {
      // Deriv look: the barrier box starts at a tick and runs to the right, with a small triangle at the start of each barrier and a dotted zero line at that tick's price.
      // When a new tick lands it appears INSIDE the previous box (so you can see it move off the zero line toward the upper or lower barrier), then the box re-centres on the new tick.
      // If the new tick reached a barrier the box turns red until the next tick.
      const key = last + '|' + s[s.length - 2], nowT = performance.now();
      if (key !== PL.lastKey) PL.tickAt = nowT;
      const early = s.length > 1 && (out || nowT - (PL.tickAt || 0) < 700);
      const center = activeBarrier?.spot || last;
      const box = early ? { high: prevHigh, low: prevLow, spot: prevSpot, x: X(s.length - 2) } : { high: currentBand.high, low: currentBand.low, spot: center, x: x0 };
      const yH = Y(box.high), yL = Y(box.low), ySpot = Y(box.spot), col = out ? '#ff3b4a' : '#2a8cff';
      ctx.fillStyle = out ? 'rgba(255,59,74,.16)' : 'rgba(42,140,255,.11)'; ctx.fillRect(box.x, yH, pw - box.x, yL - yH);
      ctx.strokeStyle = col; ctx.lineWidth = 1.6; ctx.setLineDash([]);
      [yH, yL].forEach(y => { ctx.beginPath(); ctx.moveTo(box.x, y); ctx.lineTo(pw, y); ctx.stroke(); });
      ctx.fillStyle = col;   // start markers: upper points down, lower points up
      ctx.beginPath(); ctx.moveTo(box.x - 4, yH); ctx.lineTo(box.x + 4, yH); ctx.lineTo(box.x, yH + 6); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(box.x - 4, yL); ctx.lineTo(box.x + 4, yL); ctx.lineTo(box.x, yL - 6); ctx.closePath(); ctx.fill();
      ctx.setLineDash([2, 3]); ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(box.x, ySpot); ctx.lineTo(pw, ySpot); ctx.stroke(); ctx.setLineDash([]);   // zero line
      ctx.fillStyle = out ? '#ff3b4a' : activeBarrier ? '#f5c842' : '#2a8cff'; ctx.font = '600 11px Inter, Arial, sans-serif'; ctx.textAlign = 'right';
      ctx.fillText('+' + fmt(box.high - box.spot, f.pip), pw - 4, yH - 5);
      ctx.fillText('-' + fmt(box.spot - box.low, f.pip), pw - 4, yL + 13);
      ctx.textAlign = 'left'; ctx.font = '11px Inter, Arial, sans-serif';
      if (out && key !== PL.lastKey) { PL.boomAt = performance.now(); PL.boomX = x0; PL.boomY = y0; PL.boomDir = out; }
      PL.lastKey = key;
      // Show the live Deriv proposal ratio when available; otherwise label the offline fallback as an estimate.
      const sourceLabel = activeBarrier ? 'LIVE ' + activeBarrier.growth + '%' : quote ? 'DERIV' : 'EST.';
      mtCanvas.setAttribute('aria-label', 'Live price chart. Accumulator ' + sourceLabel.toLowerCase() + ' barriers ' + fmt(currentBand.low, f.pip) + ' to ' + fmt(currentBand.high, f.pip) + '; relative width ±' + pct.toFixed(5) + '% of the previous tick.');
      const stKey = f.prices.length + '|' + last + '|' + ratio + '|' + symbol, st = (PL.stKey === stKey && PL.st) ? PL.st : (PL.stKey = stKey, PL.st = runStats(f.prices.slice(-1000), ratio)), sy = H - 12;   // streak stats only change when a tick lands, not on every animation frame
       ctx.textBaseline = 'alphabetic';
      {   // big streak counter: bottom-right of the plot, in the empty space right of the tick line and above Stats (turns red with the final count when the price goes out)
        const n = out ? (st.runs[0] || 0) : st.cur, big = Math.max(36, Math.min(52, W * 0.105)), rx = pw - 10;
        ctx.save(); ctx.textAlign = 'right'; ctx.textBaseline = 'alphabetic';
        ctx.font = '700 11px Inter, Arial, sans-serif'; ctx.fillStyle = out ? 'rgba(255,106,106,.95)' : 'rgba(201,208,211,.75)'; ctx.fillText(out ? 'OUT after ' + n + ' ticks' : 'ticks inside barriers', rx, H - 34);
        ctx.font = '800 ' + big + 'px Inter, Arial, sans-serif'; ctx.fillStyle = out ? 'rgba(255,74,74,.9)' : 'rgba(31,191,160,.85)'; ctx.fillText('×' + n, rx, H - 34 - 15);
        ctx.restore();
      }
      ctx.fillStyle = '#8d969a'; ctx.font = '600 11px Inter, Arial, sans-serif'; ctx.fillText('Stats', 10, sy);
      let sx = 52; ctx.font = '700 12px Inter, Arial, sans-serif'; ctx.fillStyle = out ? '#ff6a6a' : '#1fbfa0'; ctx.fillText(String(st.cur), sx, sy); sx += ctx.measureText(String(st.cur)).width + 12;
      ctx.fillStyle = '#c9d0d3'; ctx.font = '12px Inter, Arial, sans-serif';
      for (const r of st.runs) { const t = String(r), w = ctx.measureText(t).width; if (sx + w > pw - 70) break; ctx.fillText(t, sx, sy); sx += w + 12; }
      ctx.textAlign = 'right'; ctx.fillStyle = activeBarrier ? '#f5c842' : quote ? '#8d969a' : '#c4a75d'; ctx.font = '600 10.5px Inter, Arial, sans-serif'; ctx.fillText(sourceLabel + ' ±' + pct.toFixed(5) + '%', W - 8, sy); ctx.textAlign = 'left'; ctx.font = '11px Inter, Arial, sans-serif';
    } else mtCanvas.setAttribute('aria-label', 'Live price chart');
    const grad = ctx.createLinearGradient(0, 0, 0, H); grad.addColorStop(0, 'rgba(255,255,255,.14)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.beginPath(); s.forEach((p, i) => i ? ctx.lineTo(X(i), Y(p)) : ctx.moveTo(X(i), Y(p))); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.6; ctx.lineJoin = 'round'; ctx.stroke(); ctx.shadowBlur = 0;
    ctx.lineTo(x0, H - botPad + 14); ctx.lineTo(X(0), H - botPad + 14); ctx.closePath(); ctx.fillStyle = grad; ctx.fill();
    ctx.setLineDash([5, 5]); ctx.strokeStyle = '#ffffffaa'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(pw, y0); ctx.stroke(); ctx.setLineDash([]);
    if (acc) {   // Aviator look: a small jet rides the end of the line, tilting up and down with the price
      const back = s[Math.max(0, s.length - 6)], stepX = (pw * 0.62) / (s.length - 1 || 1);
      PL.tx = x0; PL.ty = y0; PL.ta = Math.max(-0.75, Math.min(0.75, Math.atan2((y0 - Y(back)) * 0.7, Math.max(1, 5 * stepX * 3))));
      const now = performance.now(), dt = Math.min(64, now - (PL.t || now)); PL.t = now, k = 1 - Math.pow(0.001, dt / 1000);
      PL.x = PL.tx; PL.y = PL.ty; if (!Number.isFinite(PL.a)) PL.a = 0; PL.a += (PL.ta - PL.a) * k;   // the jet sits exactly on the tip of the tick line
      const boom = now - PL.boomAt, hit = boom < 1400;
      if (Number.isFinite(PL.x) && Number.isFinite(PL.y) && s.length > 2) drawPlane(ctx, PL.x, PL.y, PL.a, now);
      if (hit) {   // the plane flew out of the barrier: burst + label
        const q = boom / 1400, r = 10 + q * 34; ctx.save(); ctx.globalAlpha = 1 - q; ctx.strokeStyle = '#ffb02e'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(PL.boomX, PL.boomY, r, 0, 7); ctx.stroke();
        ctx.strokeStyle = '#ff2d2d'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(PL.boomX, PL.boomY, r * 0.6, 0, 7); ctx.stroke(); ctx.restore();
      }
      if (hit) { ctx.save(); ctx.font = '800 11px Inter, Arial, sans-serif'; ctx.fillStyle = '#ff6a6a'; ctx.textAlign = 'right'; ctx.fillText(PL.boomDir > 0 ? 'OUT ▲ upper barrier' : 'OUT ▼ lower barrier', Math.min(pw - 6, PL.boomX - 14), PL.boomY + (PL.boomDir > 0 ? -16 : 24)); ctx.restore(); }
      if (!planeRaf) planeRaf = requestAnimationFrame(planeLoop);
    } else { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x0, y0, 5, 0, 7); ctx.fill(); }
    ctx.fillStyle = '#fff'; ctx.fillRect(pw + 2, y0 - 12, R - 4, 24); ctx.fillStyle = '#111'; ctx.font = '700 12px Inter, Arial, sans-serif'; ctx.fillText(fmt(last, f.pip), pw + 6, y0 + 4);
  }
  // Digits 0-9 with the colour codes (green = most seen, blue = second, yellow = second least, red = least) for the digit trade types.
  $('mtDigits').innerHTML = '<div class="mtd-row" id="mtdRow">' + Array.from({ length: 10 }, (_, d) => '<div class="mtd" data-d="' + d + '"><b><em>' + d + '</em><span>0.0%</span></b><i></i></div>').join('') + '<div class="mt-cursor" id="mtCursor" aria-hidden="true"><svg viewBox="0 0 28 22"><path d="M2 21h24L14 2z"/></svg></div></div><div class="mtd-sum" id="mtdSum"></div>';
  function placeMtCursor(cur, n) {   // slide the yellow cursor under the circle of the latest digit
    requestAnimationFrame(() => {
      const row = $('mtdRow'), cursor = $('mtCursor'), el = row && cur >= 0 ? row.querySelector('.mtd[data-d="' + cur + '"]') : null; if (!cursor) return;
      if (!el) { cursor.style.opacity = '0'; return; }
      const r = row.getBoundingClientRect(), c = el.getBoundingClientRect();
      if (!r.width || !c.width) { if ((n || 0) < 8) setTimeout(() => placeMtCursor(cur, (n || 0) + 1), 200); return; }
      cursor.style.opacity = '1'; cursor.style.transform = 'translate(' + Math.round(c.left - r.left + c.width / 2 - 9) + 'px,0)';
    });
  }
  function renderDigits(f) {
    const t = $('mtType').value, host = $('mtDigits'); if (!MT_DIGIT_TYPES.includes(t)) return;
    const digits = f.prices.slice(-1000).map(p => E.lastDigit(p, f.pip)), counts = Array(10).fill(0); digits.forEach(d => counts[d]++);
    const pct = counts.map(c => digits.length ? c / digits.length * 100 : 0), flags = E.rankDigits(counts), cur = digits[digits.length - 1], b = Number($('mtPred').value);
    const side = d => t === 'evenodd' ? (d % 2 === 0 ? 'a' : 'b') : t === 'overunder' ? (d > b ? 'a' : d < b ? 'b' : 'n') : (d === b ? 'a' : 'b');   // a = wins for the first button, b = wins for the second
    host.querySelectorAll('.mtd').forEach(el => {
      const d = Number(el.dataset.d); el.style.setProperty('--c', COLORS[flags[d]]); el.classList.toggle('current', d === cur);
      el.querySelector('span').textContent = pct[d].toFixed(1) + '%'; el.querySelector('i').className = 's-' + side(d);
    });
    const A = pct.reduce((sum, v, d) => sum + (side(d) === 'a' ? v : 0), 0), B = pct.reduce((sum, v, d) => sum + (side(d) === 'b' ? v : 0), 0), L = MT_BTN[t];
    $('mtdSum').innerHTML = '<span class="a">' + L[0] + (t === 'evenodd' ? '' : ' ' + b) + ' ' + A.toFixed(1) + '%</span><em>last ' + digits.length + ' ticks</em><span class="b">' + L[1] + (t === 'evenodd' ? '' : ' ' + b) + ' ' + B.toFixed(1) + '%</span>';
    placeMtCursor(cur, 0);
  }
  function renderManual() {
    const f = feeds[$('mtMarket').value]; if (!f) return;
    const name = bySym[$('mtMarket').value], diff = f.last - (f.prev == null ? f.last : f.prev);
    $('mtName').textContent = name;
    const num = (name.match(/\d+/) || [''])[0], one = /\(1s\)/.test(name); $('mtBadge').textContent = num; $('mtBadge').nextElementSibling.style.visibility = one ? 'visible' : 'hidden';
    $('mtPrice').innerHTML = fmt(f.last, f.pip) + ' <span class="' + (diff >= 0 ? 'up' : 'down') + '">' + (diff >= 0 ? '+' : '') + fmt(diff, f.pip) + ' (' + (f.prev ? Math.abs(diff / f.prev * 100).toFixed(2) : '0.00') + '%) ' + (diff >= 0 ? '▲' : '▼') + '</span>';
    drawManual(f); renderDigits(f);
  }
  const MT_BTN = { risefall: ['Rise', 'Fall'], evenodd: ['Even', 'Odd'], overunder: ['Over', 'Under'], matchesdiffers: ['Matches', 'Differs'], higherlower: ['Higher', 'Lower'], touch: ['Touch', 'No Touch'] };
  function syncManual() {
    const t = $('mtType').value, acc = t === 'accumulator';
    $('mtGrowthBox').classList.toggle('hidden', !acc); $('mtDurBox').classList.toggle('hidden', acc);
    $('mtDigits').classList.toggle('hidden', !MT_DIGIT_TYPES.includes(t));
    $('mtAccInfo').classList.toggle('hidden', !acc); $('mtBarBox').classList.toggle('hidden', !(t === 'higherlower' || t === 'touch')); document.querySelector('#page-manualtrader .mt').classList.toggle('mt-digit-mode', MT_DIGIT_TYPES.includes(t)); setAccInfo(); setTypeLabel(); $('mtPredBox').classList.toggle('hidden', !(t === 'overunder' || t === 'matchesdiffers'));
    $('mtBuy').innerHTML = acc ? '<button type="button" class="mt-buy mt-teal" data-buy>⌁ Buy</button>' : '<button type="button" class="mt-buy mt-teal" data-buy>' + MT_BTN[t][0] + '</button><button type="button" class="mt-buy mt-red" data-buy>' + MT_BTN[t][1] + '</button>';
    schedule();
  }
  $('mtType').addEventListener('change', () => { syncManual(); request(); requestAccBarrierQuote(); setTimeout(fit, 30); }); $('mtPred').addEventListener('change', schedule); $('mtGrowth').addEventListener('change', () => { setAccInfo(); requestAccBarrierQuote(); schedule(); });
  $('mtMarket').addEventListener('change', () => { request(); requestAccBarrierQuote(); schedule(); });
  const stake = $('mtStake'), clampStake = v => Math.max(0.35, Math.min(2000, Math.round(v * 100) / 100));
  $('mtMinus').addEventListener('click', () => { stake.value = clampStake((Number(stake.value) || 10) - 1); });
  $('mtPlus').addEventListener('click', () => { stake.value = clampStake((Number(stake.value) || 10) + 1); });
  stake.addEventListener('change', () => { stake.value = clampStake(Number(stake.value) || 10); });
  $('mtTP').addEventListener('change', e => { $('mtTPWrap').classList.toggle('hidden', !e.target.checked); setTimeout(() => { fit(); schedule(); }, 30); });
  $('mtBuy').addEventListener('click', e => { const b = e.target.closest('[data-buy]'); if (b) place('man', Array.from($('mtBuy').children).indexOf(b), 1); });
  $('mtLearn').addEventListener('click', () => $('mtLearnText').classList.toggle('open'));

  // ---- Deriv-style trade types sheet, growth-rate modal, ITC tab strip ----

  // Deriv-style trade type symbols (red + grey pairs, copied from Deriv's own Options screen)
  const DR = '#ff444f', DG = '#85acb0';
  const dsv = b => '<svg viewBox="0 0 48 48" width="100%" height="100%" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + b + '</svg>';
  const dArrow = (x1, y1, x2, y2, hs, sw) => { const a = Math.atan2(y2 - y1, x2 - x1), h = hs || 6, W = sw || 2.6, p = d => [x2 - h * Math.cos(a + d), y2 - h * Math.sin(a + d)].map(n => n.toFixed(1)).join(','); return '<path d="M' + x1 + ',' + y1 + ' L' + x2 + ',' + y2 + '" stroke="' + DR + '" stroke-width="' + W + '"/><path d="M' + p(-0.5) + ' L' + x2 + ',' + y2 + ' L' + p(0.5) + '" stroke="' + DR + '" stroke-width="' + W + '"/>'; };
  const dLine = (x1, y1, x2, y2, w, dash) => '<path d="M' + x1 + ',' + y1 + ' L' + x2 + ',' + y2 + '" stroke="' + DG + '" stroke-width="' + (w || 2.6) + '"' + (dash ? ' stroke-dasharray="1.5 3.5"' : '') + '/>';
  const dTri = (cx, y, c) => '<path d="M' + cx + ',' + y + ' l5,9 h-10 z" fill="' + c + '" stroke="none"/>';
  const dSq = (x, y, c) => '<rect x="' + x + '" y="' + y + '" width="9" height="9" rx="1" fill="' + c + '" stroke="none"/>';
  const dConv = (cx, bar) => { const a = (x1, y1, x2, y2) => dArrow(x1, y1, x2, y2, 3.5, 1.8); return (bar ? dLine(cx, 12, cx, 36, 2.2) : dLine(cx, 12, cx, 21, 2.2) + dLine(cx, 27, cx, 36, 2.2)) + a(cx - 9, 24, cx - 3, 24) + a(cx + 9, 24, cx + 3, 24) + a(cx - 8, 15, cx - 3, 20) + a(cx + 8, 15, cx + 3, 20) + a(cx - 8, 33, cx - 3, 28) + a(cx + 8, 33, cx + 3, 28); };
  const DIC = {
    risefall: dsv(dLine(6, 27, 6, 37, 2, 1) + dLine(6, 37, 12, 37, 2, 1) + dArrow(8, 36, 22, 22) + dLine(26, 10, 32, 10, 2, 1) + dLine(26, 10, 26, 16, 2, 1) + dArrow(28, 12, 42, 28)),
    higherlower: dsv(dLine(5, 28, 23, 28) + dArrow(7, 34, 22, 19) + dLine(27, 17, 45, 17) + dArrow(29, 15, 43, 31)),
    matchesdiffers: dsv(dConv(12, true) + dConv(36, false)),
    evenodd: dsv(dSq(5, 11, DR) + dSq(15, 11, DG) + dSq(5, 22, DG) + dSq(15, 22, DR) + dTri(37, 11, DR) + dTri(30, 26, DG) + dTri(44, 26, DG)),
    accumulator: dsv(dLine(8, 11, 40, 11) + dLine(8, 37, 40, 37) + '<path d="M8,26 H15 L19,19 L24,30 L29,21 L33,25 H40" stroke="' + DR + '" stroke-width="2.6"/>'),
    overunder: dsv(dLine(5, 35, 21, 35) + dArrow(8, 31, 22, 17) + dLine(27, 15, 43, 15) + dArrow(31, 18, 43, 30)),
    multipliers: dsv(dLine(6, 8, 21, 38, 2.4) + dArrow(6, 38, 22, 20) + dLine(27, 38, 42, 12, 2.4) + dArrow(27, 14, 43, 32)),
    touch: dsv(dLine(5, 15, 23, 15) + dLine(5, 15, 5, 21, 2, 1) + dArrow(8, 36, 21, 19) + dLine(27, 15, 45, 15) + '<path d="M29,22 L35,28 L38,24" stroke="' + DR + '" stroke-width="2.6"/>' + dArrow(38, 24, 44, 31)),
    vanillas: dsv(dArrow(6, 38, 20, 22) + dLine(24, 26, 24, 38, 2.4, 1) + dLine(8, 38, 24, 38, 2.4) + dLine(28, 10, 44, 10, 2.4) + dLine(44, 10, 44, 22, 2.4, 1) + dArrow(28, 14, 42, 30)),
    turbos: dsv('<path d="M6,30 L12,24 L16,27 L24,17" stroke="' + DR + '" stroke-width="2.6"/>' + dArrow(20, 21, 24, 17) + dLine(6, 38, 20, 38, 2.4) + '<rect x="20" y="36" width="5" height="4" fill="' + DG + '" stroke="none"/>' + dLine(28, 12, 42, 12, 2.4) + '<rect x="42" y="10" width="4" height="4" fill="' + DG + '" stroke="none"/>' + '<path d="M28,18 L34,26 L37,22 L44,32" stroke="' + DR + '" stroke-width="2.6"/>')
  };
  const GROUPS = [['Accumulators', [['accumulator', 'Accumulators', DIC.accumulator]]], ['Digits', [['matchesdiffers', 'Matches/Differs', DIC.matchesdiffers], ['evenodd', 'Even/Odd', DIC.evenodd], ['overunder', 'Over/Under', DIC.overunder]]], ['Ups & Downs', [['risefall', 'Rise/Fall', DIC.risefall], ['higherlower', 'Higher/Lower', DIC.higherlower]]], ['Touch & No Touch', [['touch', 'Touch/No Touch', DIC.touch]]], ['Multipliers', [['', 'Multipliers', DIC.multipliers]]], ['Turbos', [['', 'Turbos', DIC.turbos]]], ['Vanillas', [['', 'Vanillas', DIC.vanillas]]]];
  const MAXT = { 1: 250, 2: 125, 3: 85, 4: 65, 5: 50 };
  const typeName = v => (MT.find(m => m[0] === v) || [0, ''])[1];
  function setTypeLabel() { const sel = $('mtType'), lab = sel.parentElement; let s = lab.querySelector('.mt-tname'); if (!s) { s = document.createElement('b'); s.className = 'mt-tname'; sel.insertAdjacentElement('beforebegin', s); } s.textContent = typeName(sel.value); const ic = lab.querySelector('.mt-ico'); if (ic && DIC[sel.value]) ic.innerHTML = DIC[sel.value]; }
  function setAccInfo() { const g = Number($('mtGrowth').value) || 3, i = $('mtAccInfo').querySelectorAll('b'); if (i[0]) i[0].textContent = '6,000.00 USD'; if (i[1]) i[1].textContent = MAXT[g] + ' ticks'; $('mtGrowthBox').querySelector('select').insertAdjacentHTML('beforebegin', ''); }
  const openOv = (el, on) => el.classList.toggle('hidden', !on);
  $('mtTypesList').innerHTML = GROUPS.map(([g, items]) => '<h4>' + g + '</h4>' + items.map(([v, l, ic]) => '<button type="button" class="mt-ov-item' + (v ? '' : ' soon') + '" data-type="' + v + '"><span class="mt-ov-ic">' + ic + '</span>' + l + (v ? '' : '<small>Soon</small>') + '</button>').join('')).join('');
  $('mtType').parentElement.addEventListener('click', e => { e.preventDefault(); $('mtTypesList').querySelectorAll('.mt-ov-item').forEach(b => b.classList.toggle('on', b.dataset.type === $('mtType').value)); openOv($('mtTypesSheet'), true); });
  $('mtTypesSheet').addEventListener('click', e => { if (e.target.closest('[data-close]')) return openOv($('mtTypesSheet'), false); const b = e.target.closest('[data-type]'); if (!b) return; if (!b.dataset.type) { toast(b.textContent.replace('Soon', '') + ' is coming soon.'); return; } $('mtType').value = b.dataset.type; $('mtType').dispatchEvent(new Event('change')); openOv($('mtTypesSheet'), false); });
  $('mtTypesLearn').addEventListener('click', () => { openOv($('mtTypesSheet'), false); $('mtLearnText').classList.add('open'); });
  $('mtGrowthList').innerHTML = [1, 2, 3, 4, 5].map(g => '<button type="button" class="mt-radio" data-g="' + g + '"><i></i>' + g + '%</button>').join('');
  $('mtGrowthBox').addEventListener('click', e => { e.preventDefault(); $('mtGrowthList').querySelectorAll('.mt-radio').forEach(b => b.classList.toggle('on', b.dataset.g === $('mtGrowth').value)); openOv($('mtGrowthModal'), true); });
  $('mtGrowthModal').addEventListener('click', e => { if (e.target === $('mtGrowthModal') || e.target.closest('[data-close]')) return openOv($('mtGrowthModal'), false); const b = e.target.closest('[data-g]'); if (!b) return; $('mtGrowth').value = b.dataset.g; $('mtGrowth').dispatchEvent(new Event('change')); setAccInfo(); openOv($('mtGrowthModal'), false); });
  const bar = $('mtBar'), stepBar = d => { const n = (parseFloat(bar.value) || 0) + d; bar.value = (n >= 0 ? '+' : '') + n.toFixed(2); };
  $('mtBarMinus').addEventListener('click', () => stepBar(-0.05)); $('mtBarPlus').addEventListener('click', () => stepBar(0.05));
  setTypeLabel(); setAccInfo();
  $('mtType').value = 'accumulator'; syncManual(); requestAccBarrierQuote();

  // ---- shared: risk disclaimer + lifecycle ----
  const RISK = 'Trading derivatives involves a high level of risk and you can lose your whole stake. Synthetic indices are random and past patterns do not predict the next result. Trades placed here use your selected Deriv account (demo or real) and need your confirmation.';
  document.querySelectorAll('[data-risk]').forEach(b => b.addEventListener('click', () => toast(RISK)));
  // Fit each page to the visible screen so nothing needs scrolling.
  function fit() {
    const p = active(); if (!p) return;
    const el = document.querySelector(p === 'bulk' ? '#page-bulktrader .tb' : '#page-manualtrader .mt'); if (!el) return;
    const top = el.getBoundingClientRect().top + window.scrollY;
    const dock = document.body.classList.contains('has-dock') ? ($('botDock') ? $('botDock').offsetHeight : 0) : 0;
    if (p === 'bulk') el.style.height = Math.max(400, window.innerHeight - top - dock - 8) + 'px'; else el.style.height = '';
    if (p === 'man') schedule();
  }
  function render() { if (active() === 'bulk') renderBulk(); else if (active() === 'man') renderManual(); }
  const refresh = () => { if (active() && !document.hidden) { connect(); request(); schedule(); } else disconnect(); };
  window.addEventListener('itc:page-shown', () => { setTimeout(refresh, 30); setTimeout(fit, 60); setTimeout(fit, 450); });
  window.addEventListener('orientationchange', () => setTimeout(fit, 200));
  if (window.visualViewport) window.visualViewport.addEventListener('resize', () => setTimeout(fit, 60));
  document.addEventListener('visibilitychange', refresh);
  window.addEventListener('resize', () => { fit(); schedule(); });
  // Load the default market in the background so the Deriv Trader chart is already there when the page opens.
  const warm = () => { if (FEED && !document.hidden && !active()) FEED.prewarm($('mtMarket').value, 300, 300000); };
  setTimeout(warm, 1200);
  document.addEventListener('pointerdown', e => { if (e.target.closest && e.target.closest('[data-page="manualtrader"]')) warm(); }, true);
  refresh();
})();
