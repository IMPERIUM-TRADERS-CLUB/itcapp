(() => {
  'use strict';

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const pageNames = {
    dashboard: 'Dashboard', botbuilder: 'Bot Builder', freebots: 'Free Bots',
    dtrader: 'Trading View', speedbot: 'ITC SpeedBot', manualtrader: 'Deriv Trader', bulktrader: 'Bulk Trader', trading: 'Trading View', signals: 'Analysis Tool', history: 'Trade History',
    settings: 'Settings', help: 'Help centre', riskcalc: 'Risk Calculator', signalalerts: 'Signals', copytrading: 'Copy Trading', markethunter: 'Market Hunter', sniper: 'ITC Sniper'
  };
  const prices = {
    'Volatility 100 (1s) Index': { price: 1000, change: 0, short: 'Volatility 100 (1s)', code: 'V100 (1s)' },
    'Volatility 75 Index': { price: 4582.64, change: 0.42, short: 'Volatility 75', code: 'V75' },
    'Volatility 50 Index': { price: 3291.18, change: -0.18, short: 'Volatility 50', code: 'V50' },
    'Volatility 100 Index': { price: 8107.53, change: 0.86, short: 'Volatility 100', code: 'V100' },
    'Volatility 25 Index': { price: 1746.09, change: -0.24, short: 'Volatility 25', code: 'V25' },
    'Volatility 10 Index': { price: 963.44, change: 0.11, short: 'Volatility 10', code: 'V10' },
    'Volatility 25 (1s) Index': { price: 2500, change: 0, short: 'Volatility 25 (1s)', code: 'V25 (1s)' },
    'Volatility 10 (1s) Index': { price: 1000, change: 0, short: 'Volatility 10 (1s)', code: 'V10 (1s)' }
  };
  let currentMarket = 'Volatility 100 (1s) Index';
  let currentPage = 'dashboard';
  let noticeVisible = true;
  let chartAnimation = true;
  let toastTimer = null;
  let ticketHistory = [];
  let runCount = 0;
  let activeFilter = 'all';
  let currentTf = '5m';
  let currentDtraderTf = '5m';
  let demoRunStake = 2;
  let loadedImportedBot = null;
  const importedBots = {
    itc_diff: { name: "ITC Differs Smart Cycle", market: "Volatility 100 (1s) Index", contract: "Matches / Differs", stake: 1, tp: 5, sl: 20, losses: 0, martingale: false, multiplier: 1, symbol: "1HZ100V", prediction: "Trades Differs. Each contract picks a new random digit 0\u20139 and wins if the last digit is anything else.", xml: "bots/ITC Ghost Cycle.xml" },
    itc_destroyer: { name: "ITC Over Under Destroyer", market: "Volatility 100 (1s) Index", contract: "Over / Under", stake: 1, tp: 5, sl: 20, losses: 0, martingale: true, multiplier: 2, symbol: "1HZ100V", prediction: "Trades Over 1 and Under 8 in turns of 2 or 3 trades per side. After a loss it recovers on Even, Odd, Even, Odd until one wins.", xml: "bots/ITC Over Under Destroyer.xml" },
    itc_even_destroyer: { name: "ITC Even Odd Destroyer", market: "Volatility 100 (1s) Index", contract: "Even / Odd", stake: 1, tp: 5, sl: 20, losses: 0, martingale: true, multiplier: 2, symbol: "1HZ100V", prediction: "Trades 3 Even, then 3 Odd, in turns. Martingale doubles the stake after each loss.", xml: "bots/ITC Even Odd Destroyer.xml" },
    itc_echo: { name: "ITC Apex Strike", market: "Volatility 100 (1s) Index", contract: "Over / Under", stake: 1, tp: 5, sl: 20, losses: 0, martingale: true, multiplier: 2, symbol: "1HZ100V", prediction: "Press Run and it trades straight away. Over or Under with your digit, 1 tick per trade; the exit tick wins and the next trade starts on a fresh tick.", xml: "bots/ITC Apex Strike.xml" },
    itc_under: { name: "ITC Under 987 Switcher", market: "Volatility 100 (1s) Index", contract: "Over / Under", stake: 1, tp: 5, sl: 20, losses: 0, martingale: true, multiplier: 2.8, symbol: "1HZ100V", prediction: "Trades Under with a random 7, 8 or 9. After a loss it switches to recovery Under 7 until it wins.", xml: "bots/ITC Under Shield.xml" },
    itc_over: { name: "ITC Over 012 Switcher", market: "Volatility 100 (1s) Index", contract: "Over / Under", stake: 1, tp: 5, sl: 20, losses: 0, martingale: true, multiplier: 2.1, symbol: "1HZ100V", prediction: "Trades Over with a random 0, 1 or 2. After a loss it switches to recovery Over 2 until it wins.", xml: "bots/ITC Over Shield.xml" },
    itc_over_recovery: { name: "ITC Over Recovery Sniper", market: "Volatility 100 (1s) Index", contract: "Over / Under", stake: 1, tp: 5, sl: 20, losses: 0, martingale: true, multiplier: 2.1, symbol: "1HZ100V", prediction: "Trades Over 2. After a loss it waits until the last 3 digits are all above 3, then trades recovery Over 3, and checks again after every recovery loss.", xml: "bots/ITC Over Recovery Sniper.xml" },
    signal_autobot: { name: "ITC Signal Hawk", market: "Volatility 100 (1s) Index", contract: "Even / Odd", stake: 1, tp: 5, sl: 20, losses: 0, martingale: true, multiplier: 2.1, symbol: "1HZ100V", prediction: "Fast 1-tick bot. Waits for 3 odd digits then an even digit and trades Even (set Side to Odd for the reverse). Has take profit, stop loss and martingale.", xml: "bots/ITC Signal Hawk.xml" },
    my_normal: { name: "ITC Normal Bot", market: "Volatility 100 (1s) Index", contract: "Rise / Fall", stake: 1, tp: 5, sl: 20, losses: 0, martingale: true, multiplier: 2, symbol: "1HZ100V", prediction: "A simple bot with take profit, stop loss and martingale. Works with any market and any contract type: pick them in the first blocks.", xml: "bots/ITC Normal Bot.xml" },
    itc_automax: { name: "ITC Automax V2", market: "Volatility 100 (1s) Index", contract: "Over / Under", stake: 1, tp: 5, sl: 20, losses: 0, martingale: true, multiplier: 2, symbol: "1HZ100V", prediction: "Scans the Volatility markets itself and trades Over 2 where at least 72% of the last 100 digits are above 2. It moves on when the market drops below 72%. After a loss it recovers with Over 3.", xml: "bots/ITC Automax V2.xml" },
    my_over1: { name: "ITC Rocket Rebound", market: "Volatility 100 (1s) Index", contract: "Over / Under", stake: 1, tp: 5, sl: 20, losses: 0, martingale: true, multiplier: 2.5, symbol: "1HZ100V", prediction: "Trades Over 1. The moment it loses, it switches to recovery Over 3, then goes back to Over 1 after a win. No conditions.", xml: "bots/ITC Rocket Rebound.xml" },
    my_under8: { name: "ITC Meteor Drop", market: "Volatility 100 (1s) Index", contract: "Over / Under", stake: 1, tp: 5, sl: 20, losses: 0, martingale: true, multiplier: 3, symbol: "1HZ100V", prediction: "Trades Under 8. The moment it loses, it switches to recovery Under 7, then goes back to Under 8 after a win. No conditions.", xml: "bots/ITC Meteor Drop.xml" },
    my_evenodd: { name: "ITC Even Odd Bot", market: "Volatility 100 (1s) Index", contract: "Even / Odd", stake: 1, tp: 5, sl: 20, losses: 0, martingale: true, multiplier: 2.1, symbol: "1HZ100V", prediction: "Trades Even or Odd, your choice. Press run and it trades straight away. No conditions.", xml: "bots/ITC Pulse Shift.xml" },
    my_entry: { name: "ITC Crosshair", market: "Volatility 100 (1s) Index", contract: "Over / Under", stake: 1, tp: 5, sl: 20, losses: 0, martingale: true, multiplier: 2.5, symbol: "1HZ100V", prediction: "Set your own entry digit. The bot waits for that digit, then trades Over or Under. Choose the side and the digit in the first blocks.", xml: "bots/ITC Crosshair.xml" }
  };

  const canvasData = new Map();
  const formatPrice = value => value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const money = value => '$' + Number(value || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const dateTime = () => new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

  // The small gold pop-up is OFF by default: it only appears for errors (or when "Pop-up messages" is switched on in the side menu).
  // Loading a bot, "trading this", "alerts on" and similar messages stay silent (they are still in the Journal).
  const ERROR_TOAST = /error|could not|couldn't|can't|cannot|failed|fail\b|refused|not started|not ready|no price feed|too low|not enough|insufficient|log in|login|enter |invalid|unable|wrong|expired|missing|must be|must have|already running|is running|stop it first|no market|did not|not supported|unavailable|offline|denied|blocked|try again|check your|bot stopped|stopped:|describe the bot|demo safety|not allowed|only one bot/i;
  function showToast(message) {
    let all = false; try { all = localStorage.getItem('itc_popups') === '1'; } catch (_) {}
    if (!all && !ERROR_TOAST.test(String(message || ''))) return;
    const toast = $('#toast');
    toast.textContent = message;
    toast.classList.add('show');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove('show'), 2800);
  }

  function showModal(title, body) {
    $('#modalTitle').textContent = title;
    $('#modalBody').textContent = body;
    $('#modalBackdrop').classList.remove('hidden');
  }

  function closeModal() { $('#modalBackdrop').classList.add('hidden'); }

  function navigate(page) {
    if (page === 'trading') page = 'dtrader';
    if (!pageNames[page]) return;
    currentPage = page;
    $$('.page').forEach(el => el.classList.toggle('active', el.id === `page-${page}`));
    $$('.nav-link[data-page]').forEach(el => {
      const selected = el.dataset.page === page;
      el.classList.toggle('active', selected);
      if (selected) el.setAttribute('aria-current', 'page');
      else el.removeAttribute('aria-current');
    });
    $$('.workspace-switch[data-page]').forEach(el => {
      const selected = el.dataset.page === page;
      el.classList.toggle('active', selected);
      el.setAttribute('aria-pressed', String(selected));
    });
    $('#pageCrumb').textContent = pageNames[page];
    setSidebar(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    document.body.classList.toggle('on-builder', page === 'botbuilder');
    document.body.classList.toggle('on-bulk', page === 'bulktrader');
    document.body.classList.toggle('on-manual', page === 'manualtrader');
    document.body.classList.toggle('on-tv', page === 'dtrader');
    setTimeout(() => window.dispatchEvent(new Event('itc:page-shown')), 0);
    if (page === 'botbuilder') { setTimeout(() => { if (typeof fitDbot === 'function') fitDbot(); }, 120); setTimeout(() => { if (typeof fitDbot === 'function') fitDbot(); }, 500); }
    if (page === 'dashboard') drawCanvas($('#marketChart'), currentMarket, currentTf);
    if (page === 'dtrader') {
      const f = $('#tvDerivIframe');
      if (f && !f.getAttribute('src') && $('#tvDerivFrame') && !$('#tvDerivFrame').hidden) f.setAttribute('src', f.dataset.src);
    }
    if (page === 'manualtrader') drawCanvas($('#manualChart'), currentMarket, '1m');
  }

  function updateInstrumentLabels() {
    const info = prices[currentMarket];
    if (info) {
      const main = $('#mainPrice'); if (main) main.textContent = formatPrice(info.price);
      const change = $('#priceChange');
      if (change) {
        change.textContent = `${info.change >= 0 ? '+' : '−'}${Math.abs(info.change).toFixed(2)}%`;
        change.classList.toggle('positive', info.change >= 0);
        change.classList.toggle('negative', info.change < 0);
      }
      const dtraderInstrument = $('#dtraderInstrument'); if (dtraderInstrument) dtraderInstrument.textContent = currentMarket;
      const dtraderPrice = $('#dtraderPrice'); if (dtraderPrice) dtraderPrice.textContent = formatPrice(info.price);
      const dtraderChange = $('#dtraderChange');
      if (dtraderChange) {
        dtraderChange.textContent = `${info.change >= 0 ? '+' : '−'}${Math.abs(info.change).toFixed(2)}%`;
        dtraderChange.classList.toggle('positive', info.change >= 0);
        dtraderChange.classList.toggle('negative', info.change < 0);
      }
      const ticketMarket = $('#ticketMarket'); if (ticketMarket) ticketMarket.textContent = info.short;
    } else {
      // Do not show another market's price when 1HZ50V is selected but has no quote yet.
      ['mainPrice','dtraderPrice','dtraderChange','priceChange'].forEach(id => { const el = $('#'+id); if (el) el.textContent = '—'; });
      const dtraderInstrument = $('#dtraderInstrument'); if (dtraderInstrument) dtraderInstrument.textContent = currentMarket;
      const ticketMarket = $('#ticketMarket'); if (ticketMarket) ticketMarket.textContent = currentMarket;
    }
    const h2 = $('#page-dashboard .chart-panel .panel-heading h2');
    if (h2) h2.innerHTML = `${currentMarket} <span class="select-chevron">⌄</span>`;
    $$('.market-row').forEach(row => row.classList.toggle('selected-market', row.dataset.market === currentMarket));
    ['dtraderMarket','settingsMarket','analysisMarketSelect','marketSelect','manualMarket','bulkMarket'].forEach(id => {
      const control = $('#'+id);
      if (control && [...control.options].some(option => option.value === currentMarket || option.textContent.trim() === currentMarket)) control.value = currentMarket;
    });
    const symbol = $$('.market-row').find(row => row.dataset.market === currentMarket)?.querySelector('.market-symbol');
    const orderSymbol = $('.order-market-name .market-symbol');
    if (symbol && orderSymbol) orderSymbol.textContent = symbol.textContent;
    if (info) $$('.market-row').forEach(row => {
      const name = row.dataset.market;
      const priceEl = $('.market-price', row);
      const changeEl = $('.market-change', row);
      if (priceEl && prices[name]) priceEl.textContent = formatPrice(prices[name].price);
      if (changeEl && prices[name]) {
        const change = prices[name].change;
        changeEl.textContent = `${change >= 0 ? '+' : '−'}${Math.abs(change).toFixed(2)}%`;
        changeEl.classList.toggle('up', change >= 0);
        changeEl.classList.toggle('down', change < 0);
      }
    });
    if (currentPage === 'dashboard') drawCanvas($('#marketChart'), currentMarket, currentTf);
    if (currentPage === 'dtrader') drawCanvas($('#dtraderChart'), currentMarket, currentDtraderTf);
    updatePotentialPayout();
  }

  function setSharedMarket(name) {
    if (!name) return;
    currentMarket = name;
    const marketControl = $('#marketSelect');
    if (marketControl && [...marketControl.options].some(option => option.value === name || option.textContent.trim() === name)) marketControl.value = name;
    const bridge = window.ITC_MARKET_DATA;
    if (bridge && typeof bridge.selectMarket === 'function') bridge.selectMarket(name);
    else updateInstrumentLabels();
  }

  function seedCandles(market, tf, count = 54) {
    const base = (prices[market] || prices['Volatility 100 (1s) Index']).price;
    const seed = Array.from(`${market}${tf}`).reduce((a, ch) => a + ch.charCodeAt(0), 0);
    let x = base * 0.995;
    const candles = [];
    for (let i = 0; i < count; i++) {
      const noise1 = Math.sin((i + seed) * 0.84) * base * 0.0008;
      const noise2 = Math.cos((i + seed) * 1.57) * base * 0.00055;
      const drift = Math.sin((i + seed) * 0.18) * base * 0.00018;
      const open = x;
      const close = Math.max(base * 0.9, open + noise1 + noise2 + drift);
      const wick = base * (0.0002 + (Math.abs(Math.sin(i * 1.37 + seed)) * 0.00055));
      candles.push({ open, close, high: Math.max(open, close) + wick, low: Math.min(open, close) - wick * 0.85 });
      x = close;
    }
    const offset = base - candles[candles.length - 1].close;
    return candles.map(c => ({ open: c.open + offset, close: c.close + offset, high: c.high + offset, low: c.low + offset }));
  }

  function drawCanvas(canvas, market, tf) {
    if (!canvas || !canvas.isConnected) return;
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(260, rect.width || 500);
    const height = Math.max(180, rect.height || 230);
    const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const isLarge = canvas.id === 'dtraderChart';
    const pad = { left: 7, right: isLarge ? 54 : 45, top: 14, bottom: 22 };
    const chartW = width - pad.left - pad.right;
    const chartH = height - pad.top - pad.bottom;
    if (chartW <= 0 || chartH <= 0) return;
    ctx.font = '9px "DM Mono", monospace';
    ctx.lineWidth = 1;
    ctx.strokeStyle = '#202838';
    for (let i = 0; i <= 4; i++) {
      const y = pad.top + chartH * i / 4;
      ctx.beginPath(); ctx.moveTo(pad.left, y); ctx.lineTo(width - pad.right + 2, y); ctx.stroke();
    }
    for (let i = 0; i <= 6; i++) {
      const x = pad.left + chartW * i / 6;
      ctx.beginPath(); ctx.moveTo(x, pad.top); ctx.lineTo(x, pad.top + chartH); ctx.stroke();
    }

    const candles = seedCandles(market, tf, Math.max(34, Math.floor(chartW / (isLarge ? 9 : 7))));
    const lo = Math.min(...candles.map(c => c.low));
    const hi = Math.max(...candles.map(c => c.high));
    const range = hi - lo || 1;
    const y = value => pad.top + ((hi - value) / range) * chartH;
    const step = chartW / candles.length;
    const candleW = Math.max(2, Math.min(isLarge ? 9 : 7, step * .6));

    // Low-opacity volume-like bars at the bottom are decorative demo data.
    candles.forEach((c, i) => {
      const x = pad.left + i * step + step / 2;
      const rising = c.close >= c.open;
      const tone = rising ? '#55d8b0' : '#ff718a';
      ctx.strokeStyle = tone; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x, y(c.high)); ctx.lineTo(x, y(c.low)); ctx.stroke();
      const top = y(Math.max(c.open, c.close));
      const bodyHeight = Math.max(1.7, Math.abs(y(c.open) - y(c.close)));
      ctx.fillStyle = tone;
      ctx.fillRect(x - candleW / 2, top, candleW, bodyHeight);
      ctx.globalAlpha = .22;
      ctx.fillRect(x - candleW / 2, pad.top + chartH - (4 + (i * 7 % 15)), candleW, 4 + (i * 7 % 15));
      ctx.globalAlpha = 1;
    });

    const latest = candles[candles.length - 1].close;
    const currentY = y(latest);
    ctx.save(); ctx.setLineDash([4, 4]); ctx.strokeStyle = '#8e7bec8a'; ctx.beginPath();
    ctx.moveTo(pad.left, currentY); ctx.lineTo(width - pad.right + 2, currentY); ctx.stroke(); ctx.restore();
    ctx.fillStyle = '#9d8bfa'; ctx.fillRect(width - pad.right + 5, currentY - 8, pad.right - 7, 16);
    ctx.fillStyle = '#0b1018'; ctx.font = '8px "DM Mono", monospace'; ctx.textAlign = 'center'; ctx.fillText(formatPrice(latest), width - pad.right / 2 + 2, currentY + 3);
    ctx.fillStyle = '#59667e'; ctx.font = '8px "DM Mono", monospace'; ctx.textAlign = 'right';
    for (let i = 0; i <= 4; i++) {
      const value = hi - range * i / 4;
      ctx.fillText(formatPrice(value), width - 4, pad.top + chartH * i / 4 + 3);
    }
    ctx.textAlign = 'left';
    const labels = tf === '1m' ? ['−30m', '−20m', '−10m', 'Now'] : tf === '15m' ? ['−6h', '−4h', '−2h', 'Now'] : tf === '1h' ? ['−24h', '−16h', '−8h', 'Now'] : tf === '4h' ? ['−4d', '−3d', '−2d', 'Now'] : ['−5h', '−3h', '−1h', 'Now'];
    const positions = [0, .34, .67, 1];
    labels.forEach((label, i) => ctx.fillText(label, pad.left + chartW * positions[i] - (i === 3 ? 17 : 0), height - 5));
    canvasData.set(canvas.id, { candles, market, tf });
  }

  function redrawCharts() {
    drawCanvas($('#marketChart'), currentMarket, currentTf);
    drawCanvas($('#dtraderChart'), currentMarket, currentDtraderTf);
  }

  function updatePotentialPayout() {
    const stake = Math.max(0, Number($('#ticketStake')?.value || 0));
    const payout = $('#potentialPayout'); if (payout) payout.textContent = money(stake * 1.9);
    const preview = $('#ticketStakePreview'); if (preview) preview.textContent = money(stake);
  }

  function addLog(message, state = 'SIMULATED') {
    const log = $('#logContent');
    const empty = $('.log-empty', log);
    if (empty) empty.remove();
    const line = document.createElement('div');
    line.className = 'log-line';
    const time = document.createElement('time'); time.textContent = dateTime();
    const text = document.createElement('span'); text.textContent = message;
    const badge = document.createElement('span'); badge.className = 'log-state'; badge.textContent = state;
    if (state === 'NOTICE') badge.classList.add('warning');
    line.append(time, text, badge); log.prepend(line);
    while ($$('.log-line', log).length > 16) $('.log-line:last-child', log).remove();
  }

  function classifyBlock(name) {
    const lower = name.toLowerCase();
    if (lower.includes('start') || lower.includes('tick')) return 'START';
    if (lower.includes('digit') || lower.includes('compare')) return 'CONDITION';
    return 'ACTION';
  }

  function createLogicBlock(name, type = classifyBlock(name)) {
    const div = document.createElement('div');
    div.className = `logic-block ${type === 'START' ? 'start-logic' : type === 'CONDITION' ? 'condition-logic' : 'action-logic'}`;
    const typeSpan = document.createElement('span'); typeSpan.className = 'logic-type'; typeSpan.textContent = type;
    const strong = document.createElement('strong'); strong.textContent = name;
    const remove = document.createElement('button'); remove.type = 'button'; remove.setAttribute('aria-label', `Remove ${name}`); remove.textContent = '×';
    remove.addEventListener('click', () => { div.remove(); normalizeBlocks(); showToast('Block removed from workspace.'); });
    div.append(typeSpan, strong, remove);
    return div;
  }

  function normalizeBlocks() {
    const workspace = $('#workspaceBlocks');
    $$('.logic-connector', workspace).forEach(node => node.remove());
    const blocks = $$('.logic-block', workspace);
    blocks.forEach((block, index) => {
      if (index < blocks.length - 1) {
        const connector = document.createElement('div'); connector.className = 'logic-connector';
        block.after(connector);
      }
    });
    $('#workspaceEmpty').classList.toggle('visible', blocks.length === 0);
    $('#blockCount').textContent = `${blocks.length} block${blocks.length === 1 ? '' : 's'}`;
  }

  function addBlock(name) {
    const workspace = $('#workspaceBlocks');
    const block = createLogicBlock(name);
    const existing = $$('.logic-block', workspace);
    if (existing.length) {
      const last = existing[existing.length - 1];
      const connector = document.createElement('div'); connector.className = 'logic-connector';
      last.after(connector, block);
    } else workspace.append(block);
    $('#workspaceEmpty').classList.remove('visible');
    normalizeBlocks();
    showToast(`Added “${name}” to your strategy.`);
  }

  function resetWorkspace() {
    const workspace = $('#workspaceBlocks');
    workspace.replaceChildren();
    const blocks = [
      ['When bot is run', 'START'],
      ['Check last digit', 'CONDITION'],
      ['Purchase demo contract', 'ACTION']
    ];
    blocks.forEach(([label, type], i) => {
      if (i) { const connector = document.createElement('div'); connector.className = 'logic-connector'; workspace.append(connector); }
      workspace.append(createLogicBlock(label, type));
    });
    normalizeBlocks();
  }

  let execSpeed = 'fast'; // the bots always start on Fast
  window.ITC_SPEED = () => execSpeed;   // read by the bot runner: Fast trades on every tick, Slow waits for each trade to finish
  function runSimulation(cycle = 1, total = 1) {
    if (typeof cycle !== 'number') { cycle = 1; total = 1; }
    const stake = Number($('#stakeInput').value);
    const maxLosses = Number($('#maxRunsInput').value);
    const tp = Number($('#takeProfitInput').value || 0);
    const sl = Number($('#stopLossInput').value || 0);
    const count = (window.ITC_BLOCKLY?.getWorkspace()?.getAllBlocks(false).length) || $$('.logic-block', $('#workspaceBlocks')).length;
    if (!Number.isFinite(stake) || stake < 0.35) { showToast('Enter a demo stake of at least $0.35.'); return false; }
    if (!Number.isInteger(maxLosses) || maxLosses < 0 || maxLosses > 100) { showToast('Consecutive losses must be between 0 and 100 (0 means off).'); return false; }
    if (!count) { showToast('Add at least one block before running a simulation.'); return false; }
    demoRunStake = stake; runCount++;
    $('#historyRunCount').textContent = String(runCount).padStart(2, '0');
    if (cycle > 1) { addLog(`Cycle ${cycle} of ${total} · speed ${execSpeed.toUpperCase()} · simulated only, no orders sent`, 'SIMULATED'); return true; }
    const activeBot = importedBots[loadedImportedBot];
    addLog(`Simulation started · ${activeBot ? activeBot.name : 'Current Builder strategy'} · ${$('#marketSelect').value} · ${$('#contractSelect').value} · stake ${money(stake)} · ${count} summary blocks`, 'STARTED');
    if (activeBot) addLog(`Imported XML is displayed for inspection; this simulation does not interpret or execute the original DBot program.`, 'NOTICE');
    addLog(`Settings loaded · take profit ${money(tp)} · stop loss ${money(sl)} · stop after ${maxLosses} losses in a row`, 'READY');
    if ($('#martingaleToggle').checked) {
      addLog(`Martingale enabled for interface test; multiplier ${Number($('#multiplierInput').value || 2)} · not executed against a broker`, 'NOTICE');
    }
    addLog(`Sample cycle complete · no orders transmitted · no live performance calculated`, 'SIMULATED');
    if (total === 1) showToast('Simulation complete. No Deriv order was sent.');
    return true;
  }

  function exportStrategy() {
    const strategy = {
      project: 'Imperium Traders Club',
      format: 'demo-strategy-configuration',
      exportedAt: new Date().toISOString(),
      simulationOnly: true,
      blocks: $$('.logic-block', $('#workspaceBlocks')).map((b, index) => ({ order: index + 1, type: $('.logic-type', b).textContent, label: $('strong', b).textContent })),
      parameters: {
        market: $('#marketSelect').value,
        contractType: $('#contractSelect').value,
        stake: Number($('#stakeInput').value),
        takeProfit: Number($('#takeProfitInput').value),
        stopLoss: Number($('#stopLossInput').value),
        maxRuns: Number($('#maxRunsInput').value),   // now means: stop after this many losses in a row
        martingaleEnabled: $('#martingaleToggle').checked,
        martingaleMultiplier: Number($('#multiplierInput').value || 2)
      }
    };
    const save = $('#blocklyDownload'); if (save) save.click(); else showToast('Use Save to My Bots to keep your bot in this browser.');
  }

  function openTemplate(name) {
    const templates = {
      'Even / Odd Starter': { market: 'Volatility 75 Index', contract: 'Even / Odd', blocks: [['When bot is run', 'START'], ['Check last digit', 'CONDITION'], ['Purchase demo contract', 'ACTION']] },
      'Rise / Fall Observer': { market: 'Volatility 50 Index', contract: 'Rise / Fall', blocks: [['On every new tick', 'START'], ['Compare tick direction', 'CONDITION'], ['Check risk limits', 'ACTION'], ['Purchase demo contract', 'ACTION']] },
      'TP / SL Guard': { market: 'Volatility 25 Index', contract: 'Over / Under', blocks: [['When bot is run', 'START'], ['Check take profit / stop loss', 'ACTION']] },
      'Digit Watchlist': { market: 'Volatility 100 Index', contract: 'Even / Odd', blocks: [['On every new tick', 'START'], ['Check last digit', 'CONDITION']] },
      'Flat Stake Practice': { market: 'Volatility 75 Index', contract: 'Even / Odd', blocks: [['When bot is run', 'START'], ['Check last digit', 'CONDITION'], ['Purchase demo contract', 'ACTION'], ['Check risk limits', 'ACTION']] }
    };
    const template = templates[name];
    if (!template) return;
    $('#workspaceBlocks').replaceChildren();
    template.blocks.forEach(([label, type], index) => {
      if (index) { const connector = document.createElement('div'); connector.className = 'logic-connector'; $('#workspaceBlocks').append(connector); }
      $('#workspaceBlocks').append(createLogicBlock(label, type));
    });
    normalizeBlocks(); $('#marketSelect').value = template.market; $('#contractSelect').value = template.contract;
    navigate('botbuilder'); setBB('itc'); showToast(`${name} loaded into the Bot Builder. Review its settings before testing.`);
  }

  function loadImportedBotSettingsOnly(id) {
    const bot = importedBots[id];
    if (!bot) return;
    loadedImportedBot = id; try { resetParamSync(); } catch (_) {}
    $('#marketSelect').value = bot.market ?? '';
    $('#contractSelect').value = bot.contract ?? '';
    setSharedMarket(bot.market);
    $('#stakeInput').value = bot.stake ?? '';
    $('#takeProfitInput').value = bot.tp ?? '';
    $('#stopLossInput').value = bot.sl ?? '';
    $('#maxRunsInput').value = bot.losses ?? '';
    $('#martingaleToggle').checked = bot.martingale === true;
    $('#martingaleOptions').classList.toggle('hidden', !bot.martingale);
    $('#multiplierInput').value = bot.multiplier ?? '';
    $('#analysisBotSelect').value = id;
    try { updateExtras(); } catch (_) {}
    try { window.dispatchEvent(new CustomEvent('itc:bot-picked', { detail: { id, name: bot.name, market: bot.market, contract: bot.contract } })); } catch (_) {}
  }

  function loadImportedBot(id, navigateToBuilder = true, preserveSharedMarket = false) {
    if (window.ITC_RUNNER) window.ITC_RUNNER.forced = null;
    const bot = importedBots[id];
    if (!bot) return;
    loadedImportedBot = id; try { resetParamSync(); } catch (_) {}
    const desiredMarket = preserveSharedMarket ? ($('#analysisMarketSelect')?.value || $('#marketSelect').value) : bot.market;
    $('#marketSelect').value = desiredMarket ?? '';
    $('#contractSelect').value = bot.contract ?? '';
    setSharedMarket(desiredMarket);
    $('#stakeInput').value = bot.stake ?? '';
    $('#takeProfitInput').value = bot.tp ?? '';
    $('#stopLossInput').value = bot.sl ?? '';
    $('#maxRunsInput').value = bot.losses ?? '';
    $('#martingaleToggle').checked = bot.martingale === true;
    $('#martingaleOptions').classList.toggle('hidden', !bot.martingale);
    $('#multiplierInput').value = bot.multiplier ?? '';
    $('#analysisBotSelect').value = id;
    try { updateExtras(); } catch (_) {}
    if (bot.side && $('#xSide')) $('#xSide').value = bot.side;
    if (bot.digit !== null && bot.digit !== undefined && $('#xDigit')) $('#xDigit').value = String(bot.digit);
    if (bot.entryDigit !== null && bot.entryDigit !== undefined && $('#xEntry')) $('#xEntry').value = String(bot.entryDigit);
    if (bot.duration !== null && bot.duration !== undefined && $('#xDuration') && [...$('#xDuration').options].some(option => option.value === String(bot.duration))) $('#xDuration').value = String(bot.duration);
    const blocks = [
      ['When bot is run', 'START'],
      ['Check last digit / original XML conditions', 'CONDITION'],
      ['Purchase contract', 'ACTION'],
      ['Check take profit / stop loss', 'ACTION']
    ];
    $('#workspaceBlocks').replaceChildren();
    blocks.forEach(([label, type], i) => {
      if (i) { const connector = document.createElement('div'); connector.className = 'logic-connector'; $('#workspaceBlocks').append(connector); }
      $('#workspaceBlocks').append(createLogicBlock(label, type));
    });
    normalizeBlocks();
    const log = $('#logContent');
    if (log && log.querySelector('.log-empty')) log.innerHTML = '';
    let visualImported = false;
    try { visualImported = Boolean(window.ITC_BLOCKLY?.importXml(window.ITC_BOT_XML?.[id])); } catch (error) { console.error('Blockly XML import failed', error); }
    { const n = $('#dbotBotName'); if (n) n.textContent = bot.name; }
    try { window.dispatchEvent(new CustomEvent('itc:bot-picked', { detail: { id, name: bot.name, market: bot.market, contract: bot.contract } })); } catch (_) {}
    addLog(`Loaded ${bot.name} · source symbol ${bot.symbol} · original XML ${visualImported ? 'imported into visual Blockly workspace' : 'retained in bundled source'}`, 'LOADED');
    if (navigateToBuilder) {
      navigate('botbuilder'); setBB('itc'); setBuilderMode();
    }
    showToast(bot.importedXml
      ? (visualImported ? `${bot.name} loaded. Its full XML is saved, but ITC does not live-execute arbitrary imported XML; review all settings first.` : `${bot.name} is saved, but Blockly could not load this XML. ITC does not live-execute arbitrary imported XML.`)
      : (visualImported ? `${bot.name} loaded into Blockly. Inspect the imported blocks before testing.` : `${bot.name} settings loaded. The XML remains bundled; Blockly import needs attention.`));
  }

  function applyBotFilters() {
    if (!$('#botsGrid')) return;   // the template catalogue was removed from Free Bots
    const query = ($('#botSearch').value || '').trim().toLowerCase();
    let shown = 0;
    $$('.bot-card[data-kind]').forEach(card => {
      const matchesFilter = activeFilter === 'all' || card.dataset.kind === activeFilter;
      const matchesSearch = card.dataset.title.toLowerCase().includes(query) || card.textContent.toLowerCase().includes(query);
      const visible = matchesFilter && matchesSearch;
      card.classList.toggle('hidden', !visible);
      if (visible) shown++;
    });
    const customVisible = (activeFilter === 'all' && !query) || (query.length > 0 && 'build your own'.includes(query));
    $('.custom-card').classList.toggle('hidden', !customVisible);
    const visibleCards = $$('.bot-card:not(.hidden)').length;
    $('#emptyBots').classList.toggle('hidden', visibleCards > 0);
  }

  function addTicket(side) {
    if (!$('#ticketStake') || !$('#ticketDuration') || !$('#ticketType')) { showToast('The old DTrader ticket form is not part of this workspace build. Use Deriv Trader for practice ticket previews.'); return; }
    const stake = Math.max(0, Number($('#ticketStake').value || 0));
    if (!Number.isFinite(stake) || stake < 0.35) { showToast('Enter a valid demo stake of at least $0.35.'); return; }
    const duration = $('#ticketDuration').selectedOptions[0].textContent;
    const contract = $('#ticketType').value;
    const ticket = { time: dateTime(), market: currentMarket, side, stake, duration, contract, id: Date.now() + Math.random() };
    ticketHistory.unshift(ticket);
    const ticketMessage = $('#ticketMessage'); if (ticketMessage) ticketMessage.textContent = `Local practice ticket recorded: ${side} · ${contract} · ${money(stake)}. No order was sent.`;
    $('#historyTicketCount').textContent = String(ticketHistory.length).padStart(2, '0');
    renderTickets(); showToast('Practice ticket added to local history.');
  }

  window.addEventListener('itc:trade-result', e => {
    const r = e.detail || {};
    ticketHistory.unshift({ time: dateTime(), market: r.symbol || '-', side: (r.type || '').replace('DIGIT', '') + (r.barrier !== undefined && r.barrier !== '' ? ' ' + r.barrier : ''), stake: r.price, duration: r.real ? 'REAL' : 'DEMO', contract: 'ref ' + r.ref + (r.who ? ' · ' + r.who : ''), status: (r.won ? 'WON +' : 'LOST ') + Number(r.profit).toFixed(2), id: r.id });
    const n = $('#historyTicketCount'); if (n) n.textContent = String(ticketHistory.length).padStart(2, '0');
    renderTickets();
  });
  function renderTickets() {
    const tbody = $('#ticketHistoryBody');
    tbody.replaceChildren();
    if (!ticketHistory.length) {
      const tr = document.createElement('tr'); tr.className = 'empty-table-row'; const td = document.createElement('td'); td.colSpan = 6; td.textContent = 'No practice tickets yet. Open DTrader and create a demo ticket to see it here.'; tr.append(td); tbody.append(tr); return;
    }
    ticketHistory.forEach(ticket => {
      const tr = document.createElement('tr');
      [ticket.time, ticket.market, ticket.side, money(ticket.stake), `${ticket.duration} · ${ticket.contract}`, ticket.status || 'LOCAL DEMO'].forEach((value, index) => {
        const td = document.createElement('td');
        if (index === 2) { const span = document.createElement('span'); span.className = ticket.side === 'BUY' ? 'bias-up' : 'bias-down'; span.textContent = value; td.append(span); }
        else if (index === 5) { const span = document.createElement('span'); span.className = 'table-status'; span.textContent = value; td.append(span); }
        else td.textContent = value;
        tr.append(td);
      }); tbody.append(tr);
    });
  }

  function simulateTickDrift() {
    if (!chartAnimation) return;
    Object.entries(prices).forEach(([name, info], i) => {
      const factor = Math.sin(Date.now() / 4200 + i * 1.3) * (info.price * .000025);
      info.price = Math.max(.01, info.price + factor);
      info.change = Math.max(-2.5, Math.min(2.5, info.change + Math.sin(Date.now() / 8000 + i) * 0.002));
      if (!Number.isFinite(info.price)) info.price = 1000;
    });
    updateInstrumentLabels();
  }

  // Navigation, delegated so cards/buttons can reuse data-page.
  document.addEventListener('click', event => {
    const pageLink = event.target.closest('[data-page]');
    if (pageLink) { navigate(pageLink.dataset.page); setSidebar(false); return; }
    const libraryBlock = event.target.closest('[data-block]');
    if (libraryBlock) { addBlock(libraryBlock.dataset.block); return; }
    const marketRow = event.target.closest('.market-row');
    if (marketRow) { setSharedMarket(marketRow.dataset.market); return; }
    const importedBot = event.target.closest('.load-imported-bot');
    if (importedBot) { loadImportedBot(importedBot.dataset.importedBot); return; }
    const template = event.target.closest('.use-template');
    if (template) { openTemplate(template.dataset.template); return; }
    const signal = event.target.closest('.inspect-signal');
    if (signal) { showModal('Example signal detail', `${signal.dataset.signal}. This is static prototype content, not a live signal or a prediction. No trading action is recommended.`); return; }
    const order = event.target.closest('[data-order]');
    if (order) { addTicket(order.dataset.order); return; }
  });

  $$('.timeframes [data-tf]').forEach(button => button.addEventListener('click', () => {
    currentTf = button.dataset.tf;
    $$('.timeframes [data-tf]').forEach(b => b.classList.toggle('selected', b === button));
    drawCanvas($('#marketChart'), currentMarket, currentTf);
  }));
  $$('.dtrader-timeframes [data-dtf]').forEach(button => button.addEventListener('click', () => {
    currentDtraderTf = button.dataset.dtf;
    $$('.dtrader-timeframes [data-dtf]').forEach(b => b.classList.toggle('selected', b === button));
    drawCanvas($('#dtraderChart'), currentMarket, currentDtraderTf);
  }));

  $('#dtraderMarket')?.addEventListener('change', event => setSharedMarket(event.target.value));
  $('#settingsMarket')?.addEventListener('change', event => { setSharedMarket(event.target.value); showToast(`Selected market set to ${currentMarket}.`); });
  $('#marketSelect')?.addEventListener('change', event => setSharedMarket(event.target.value));
  $('#analysisMarketSelect')?.addEventListener('change', event => setSharedMarket(event.target.value));
  window.addEventListener('itc:market-change', event => { const name = event.detail?.name; if (name) { currentMarket = name; updateInstrumentLabels(); const badge = $('#sharedMarketBadge'); if (badge) badge.textContent = `SELECTED · ${name}`; } });
  $('#ticketStake')?.addEventListener('input', updatePotentialPayout);
  $('#ticketType')?.addEventListener('change', () => { const msg = $('#ticketMessage'); if (msg) msg.textContent = `Practice contract selected: ${$('#ticketType').value}. No order has been placed.`; });
  $('#analysisBotSelect').addEventListener('change', event => {
    const id = event.target.value;
    if (id === 'custom') { loadedImportedBot = null; showToast('Current Builder strategy selected.'); return; }
    showToast(`${importedBots[id].name} selected. Use Edit parameters to load or adjust it.`);
  });
  $('#analysisRunBot').addEventListener('click', () => runFrom('analysis'));
  $('#analysisStopBot')?.addEventListener('click', stopBot);
  $('#analysisEditBot').addEventListener('click', () => {
    const id = $('#analysisBotSelect').value;
    if (id !== 'custom') loadImportedBot(id, true, true); else { navigate('botbuilder'); setBB('itc'); }
  });
  $('#resetBot').addEventListener('click', () => { resetWorkspace(); $('#logContent').innerHTML = '<div class="log-empty">No simulation has been run yet. Press <b>Run simulation</b> to create a sample log.</div>'; showToast('Workspace reset to the starter flow.'); });
  $('#clearWorkspace').addEventListener('click', () => { $('#workspaceBlocks').replaceChildren(); normalizeBlocks(); showToast('Workspace cleared.'); });
  $('#exportStrategy').addEventListener('click', exportStrategy);
  $('#parametersForm').addEventListener('submit', event => {
    event.preventDefault();
    const stake = Number($('#stakeInput').value);
    if (!Number.isFinite(stake) || stake < 0.35) { showToast('Please enter a stake of at least $0.35.'); return; }
    showToast('Trade parameters saved for local simulation.');
    addLog(`Parameters saved · ${$('#marketSelect').value} · ${$('#contractSelect').value} · stake ${money(stake)}`, 'SAVED');
  });
  $('#martingaleToggle').addEventListener('change', event => $('#martingaleOptions').classList.toggle('hidden', !event.target.checked));
  // ---- DBot-style full-screen builder ----
  function fitDbot() {
    const d = $('#dbot');
    if (!d || !$('#page-botbuilder').classList.contains('active')) return;
    const top = d.getBoundingClientRect().top + window.scrollY;
    const dockH = document.body.classList.contains('has-dock') ? ($('#botDock')?.offsetHeight || 0) : 0;
    d.style.height = Math.max(440, window.innerHeight - top - dockH) + 'px';
    window.ITC_BLOCKLY?.resize?.();
  }
  function setBuilderMode() { setTimeout(fitDbot, 80); }
  window.addEventListener('resize', () => setTimeout(fitDbot, 60));
  function updateRunSummary() {
    if (window.ITC_RUNPANEL) return;   // run-panel.js keeps the Summary numbers
    $('#sumStake').textContent = Number($('#stakeInput').value || 0).toFixed(2);
    $('#sumRuns').textContent = String(Number($('#historyRunCount')?.textContent || 0));
  }
  function showRunPane(name) {
    $$('.dbot-run-tabs button').forEach(x => x.classList.toggle('active', x.dataset.runTab === name));
    $$('[data-run-pane]').forEach(x => x.classList.toggle('hidden', x.dataset.runPane !== name));
  }
  function openRunPanel(name) { updateRunSummary(); $('#dbotRunPanel').classList.remove('hidden'); $('#dbot').classList.add('panel-open'); $('#dbotRunOpen').setAttribute('aria-expanded', 'true'); $('#dbotRunClose').setAttribute('aria-expanded', 'true'); showRunPane(name); setTimeout(() => window.ITC_BLOCKLY?.resize?.(), 60); }
  $('.dbot-run-tabs').addEventListener('click', e => { const b = e.target.closest('[data-run-tab]'); if (b) showRunPane(b.dataset.runTab); });
  $('#dbotRunClose').addEventListener('click', () => { $('#dbotRunPanel').classList.add('hidden'); $('#dbot').classList.remove('panel-open'); $('#dbotRunOpen').setAttribute('aria-expanded', 'false'); $('#dbotRunClose').setAttribute('aria-expanded', 'false'); setTimeout(() => window.ITC_BLOCKLY?.resize?.(), 60); });
  $('#dbotRunOpen').addEventListener('click', () => openRunPanel('summary'));
  $('#builderQuickStrategy').addEventListener('click', () => { if (window.ITC_QUICK) window.ITC_QUICK.open(); else $('#openBotPicker').click(); });
  $('#dbotOpen').addEventListener('click', () => { if (window.ITC_AI) window.ITC_AI.open(); else showToast('The bot builder AI is loading. Try again in a moment.'); });
  const setBotStatus = (running, text) => { $('#dbotStatus').textContent = text; $('#dbot').classList.toggle('is-running', running); };
  $('#resetBot').addEventListener('click', () => { setBotStatus(false, 'Bot is not running'); $('#dbotHint').textContent = 'Build a strategy with blocks or choose Quick strategy, then press Run.'; });
  $('#dbotSearch').addEventListener('keydown', e => {
    if (e.key !== 'Enter') return;
    const q = e.target.value.trim().toLowerCase(); if (!q) return;
    const tb = window.ITC_BLOCKLY?.getWorkspace()?.getToolbox?.();
    const item = tb?.getToolboxItems?.().find(i => (i.getName?.() || '').toLowerCase().includes(q));
    if (item) { try { tb.setSelectedItem(item); } catch (_) {} } else showToast('No block category matches “' + e.target.value.trim() + '”.');
  });
  let mobileRunPanel = window.innerWidth < 760;
  if (mobileRunPanel) { $('#dbotRunPanel').classList.add('hidden'); $('#dbot').classList.remove('panel-open'); $('#dbotRunOpen').setAttribute('aria-expanded', 'false'); }
  else { $('#dbot').classList.add('panel-open'); $('#dbotRunOpen').setAttribute('aria-expanded', 'true'); }
  $('#dbotParams').addEventListener('click', () => $('#dbotDrawer').classList.toggle('hidden'));
  $('#dbotDrawerClose').addEventListener('click', () => $('#dbotDrawer').classList.add('hidden'));
  const wsDo = fn => { const ws = window.ITC_BLOCKLY?.getWorkspace(); if (ws) fn(ws); };
  $('#dbotUndo').addEventListener('click', () => wsDo(ws => ws.undo(false)));
  $('#dbotRedo').addEventListener('click', () => wsDo(ws => ws.undo(true)));
  $('#dbotZoomIn').addEventListener('click', () => wsDo(ws => ws.zoomCenter(1)));
  $('#dbotZoomOut').addEventListener('click', () => wsDo(ws => ws.zoomCenter(-1)));
  $('#dbotSort').addEventListener('click', () => wsDo(ws => ws.cleanUp()));
  // Phones, laptops and PCs: the block menu (where you pick variables, numbers, conditions) starts hidden so only the bot, Run and the transactions panel show; the "Blocks" button shows it.
  const dbotEl = $('#dbot');
  const syncMenuForScreen = () => {};
  dbotEl.classList.add('toolbox-collapsed');
  $('#dbotMenu').addEventListener('click', () => {
    dbotEl.classList.toggle('toolbox-collapsed');
    setTimeout(() => window.ITC_BLOCKLY?.resize?.(), 50);
  });
  window.addEventListener('resize', () => {
    syncMenuForScreen();
    const isMobile = window.innerWidth < 760;
    if (isMobile !== mobileRunPanel) {
      mobileRunPanel = isMobile;
      $('#dbotRunPanel').classList.toggle('hidden', isMobile);
      dbotEl.classList.toggle('panel-open', !isMobile);
      $('#dbotRunOpen').setAttribute('aria-expanded', String(!isMobile));
      $('#dbotRunClose').setAttribute('aria-expanded', String(!isMobile));
    }
  });
  setBuilderMode();
  // Load-bot picker: opens the chosen bot straight onto the white canvas.
  const pickerBackdrop = $('#botPickerBackdrop');
  const closePicker = () => pickerBackdrop.classList.add('hidden');
  $('#openBotPicker').addEventListener('click', () => {
    $('#botPickerList').innerHTML = Object.entries(importedBots).map(([id, b]) => `<button type="button" class="picker-item" data-pick="${id}"><strong>${b.name}</strong><small>${b.market} · ${b.contract} · stake $${b.stake}</small></button>`).join('');
    pickerBackdrop.classList.remove('hidden');
  });
  $('#botPickerClose').addEventListener('click', closePicker);
  pickerBackdrop.addEventListener('click', e => { if (e.target === pickerBackdrop) closePicker(); });
  $('#botPickerList').addEventListener('click', e => { const b = e.target.closest('[data-pick]'); if (!b) return; closePicker(); loadImportedBot(b.dataset.pick, true); });
  $('#clearLog').addEventListener('click', () => { $('#logContent').innerHTML = '<div class="log-empty">Simulation log cleared.</div>'; showToast('Run log cleared.'); });
  $('#botSearch')?.addEventListener('input', applyBotFilters);
  $$('.chip[data-filter]').forEach(chip => chip.addEventListener('click', () => {
    activeFilter = chip.dataset.filter;
    $$('.chip[data-filter]').forEach(c => c.classList.toggle('selected', c === chip));
    applyBotFilters();
  }));
  function setSidebar(open) { $('#sidebar').classList.toggle('mobile-open', open); document.body.classList.toggle('sidebar-open', open); }
  $('#menuToggle').addEventListener('click', () => setSidebar(!$('#sidebar').classList.contains('mobile-open')));
  $('#sidebarBackdrop')?.addEventListener('click', () => setSidebar(false));
  $('#sidebarClose')?.addEventListener('click', () => setSidebar(false));
  (() => {
    let x0 = 0, y0 = 0, t0 = 0, tracking = false;
    document.addEventListener('touchstart', e => { const t = e.touches[0]; x0 = t.clientX; y0 = t.clientY; t0 = Date.now(); tracking = e.touches.length === 1; }, { passive: true });
    document.addEventListener('touchend', e => {
      if (!tracking || window.innerWidth > 700) return; tracking = false;
      const t = e.changedTouches[0], dx = t.clientX - x0, dy = Math.abs(t.clientY - y0), open = $('#sidebar').classList.contains('mobile-open');
      if (open && dx < -50 && dy < 70) setSidebar(false);                 // swipe left closes
      else if (!open && x0 < 22 && dx > 70 && dy < 70 && Date.now() - t0 < 700) setSidebar(true); // swipe right from the edge opens
    }, { passive: true });
  })();
  $('#helpButton').addEventListener('click', () => showModal('Imperium Traders Club', 'This workspace can show public live tick data when the Deriv feed is connected, inspect supplied DBot XML in Blockly, and authorize a private account session from Settings. The imported XML is not yet executable as a live strategy, and Run remains simulation-only.'));
  $('#dismissNotice')?.addEventListener('click', () => { $('.notice-bar')?.classList.add('hidden'); noticeVisible = false; });
  $('#modalClose').addEventListener('click', closeModal);
  $('#modalOk').addEventListener('click', closeModal);
  $('#modalBackdrop').addEventListener('click', event => { if (event.target.id === 'modalBackdrop') closeModal(); });
  $('#expandChart')?.addEventListener('click', () => showModal('Chart prototype', 'This build uses the real public Deriv tick feed where a live tick chart is available; the third-party TradingView embed remains separate.'));
  $('#chartMenu')?.addEventListener('click', () => showModal('Chart options', 'Analysis tools summarize observed ticks only. No market pattern guarantees the next outcome.'));
  $('#clearTickets').addEventListener('click', () => { ticketHistory = []; renderTickets(); $('#historyTicketCount').textContent = '00'; showToast('Practice ticket history cleared.'); });
  $('#resetSession').addEventListener('click', () => {
    ticketHistory = []; runCount = 0; renderTickets(); $('#historyTicketCount').textContent = '00'; $('#historyRunCount').textContent = '00'; resetWorkspace();
    $('#logContent').innerHTML = '<div class="log-empty">Session reset. No simulation has been run yet.</div>';
    showToast('Local session data reset.');
  });
  $('#animationToggle').addEventListener('change', event => { chartAnimation = event.target.checked; showToast(chartAnimation ? 'Demo chart animation enabled.' : 'Demo chart animation paused.'); });

  // Deriv Trader: a local ticket preview only; never sends a broker order.
  const manualMarket = $('#manualMarket');
  const manualSummary = () => {
    const contract = $('#manualContract').value, direction = $('#manualDirection').value;
    const ticks = Math.max(1, Number($('#manualDuration').value) || 1);
    const stake = Math.max(0, Number($('#manualStake').value) || 0);
    $('#manualTicketSummary').textContent = `${contract} · ${direction} · ${ticks} ticks · ${money(stake)}`;
    $('#manualMarketTitle').textContent = manualMarket.value;
    const info = prices[manualMarket.value] || prices['Volatility 100 (1s) Index'];
    $('#manualPrice').textContent = formatPrice(info.price) + ' · illustrative';
  };
  ['manualMarket','manualContract','manualDirection','manualDuration','manualStake'].forEach(id => { const el = $('#'+id); if(el) el.addEventListener('change', manualSummary); });
  $('#manualPreview')?.addEventListener('click', () => { manualSummary(); $('#manualPreviewResult').textContent = 'Practice ticket preview created locally. No Deriv order was placed and no payout is verified.'; showToast('Practice ticket preview ready'); });

  // Bulk Trader: create a bounded batch preview, not real trades.
  let bulkPaused = false, bulkStopped = false;
  function updateBulkPreview() {
    const count = Math.min(50, Math.max(1, Number($('#bulkCount').value) || 1));
    const stake = Math.max(0.35, Number($('#bulkStake').value) || 0.35);
    const ticks = Math.max(1, Number($('#bulkTicks').value) || 1);
    const total = count * stake, cap = Math.max(0, Number($('#bulkMaxExposure').value) || 0);
    $('#bulkMetricCount').textContent = String(count);
    $('#bulkMetricStake').textContent = money(total);
    $('#bulkMetricExposure').textContent = money(total);
    $('#bulkProgressBar').style.width = '0%';
    $('#bulkProgressText').textContent = total > cap ? `Exposure limit exceeded: ${money(total)} planned against ${money(cap)} maximum. Reduce count or stake.` : `Preview ready: ${count} practice tickets × ${ticks} ticks. No orders will be submitted.`;
    $('#bulkStatus').textContent = total > cap ? 'LIMIT EXCEEDED' : 'PREVIEW READY';
    $('#bulkRows').innerHTML = Array.from({length:count}, (_,i) => `<tr><td>${i+1}</td><td>${$('#bulkMarket').value}</td><td>${$('#bulkType').value}</td><td>${money(stake)}</td><td><span class="table-status">Planned</span></td></tr>`).join('');
    $('#bulkPause').disabled = total > cap; $('#bulkStop').disabled = false;
    bulkPaused = false; bulkStopped = false; $('#bulkPause').textContent = 'Pause';
  }
  $('#bulkPreview')?.addEventListener('click', updateBulkPreview);
  $('#bulkPause')?.addEventListener('click', () => { bulkPaused = !bulkPaused; $('#bulkPause').textContent = bulkPaused ? 'Resume' : 'Pause'; $('#bulkStatus').textContent = bulkPaused ? 'PAUSED' : 'PREVIEW READY'; $('#bulkProgressText').textContent = bulkPaused ? 'Batch preview paused. This is not a live execution queue.' : 'Batch preview resumed. No broker orders are sent.'; });
  $('#bulkStop')?.addEventListener('click', () => { bulkStopped = true; $('#bulkStatus').textContent = 'STOPPED'; $('#bulkProgressBar').style.width = '0%'; $('#bulkProgressText').textContent = 'Batch preview stopped locally. No trades were placed.'; $('#bulkPause').disabled = true; $('#bulkStop').disabled = true; });
  ['bulkCount','bulkStake','bulkTicks','bulkMaxExposure','bulkMarket','bulkType'].forEach(id => $('#'+id)?.addEventListener('change', updateBulkPreview));
  manualSummary();

  window.addEventListener('resize', () => requestAnimationFrame(redrawCharts));
  window.addEventListener('keydown', event => { if (event.key === 'Escape') { closeModal(); setSidebar(false); } });

  // Workspace tabs: drag to reorder and save the user's preferred start page locally.
  const switcher = $('#workspaceSwitcher');
  const arrangeButton = $('#arrangeTabs');
  
  let arrangingTabs = false;
  const validWorkspacePages = ['dashboard','botbuilder','freebots','signals','speedbot','bulktrader','manualtrader','markethunter','copytrading','riskcalc','dtrader','signalalerts'];
  const defaultWorkspaceOrder = ['dashboard','botbuilder','freebots','signals','dtrader','manualtrader','bulktrader','trading','riskcalc'];
  function restoreWorkspacePreferences() {
    try {
      const savedOrder = JSON.parse(localStorage.getItem('imperium.workspace.order.v4') || '[]');
      if (Array.isArray(savedOrder) && savedOrder.length) {
        const tabs = new Map($$('.workspace-switch[data-page]', switcher).map(tab => [tab.dataset.page, tab]));
        savedOrder.forEach(page => { if (tabs.has(page)) switcher.insertBefore(tabs.get(page), switcher.querySelector('.switcher-tools')); });
      }
    } catch (_) { /* Private browsing or storage restrictions: keep usable defaults. */ }
  }
  // A big floating tick stays on screen while arranging, so the tab bar can be swiped to any side and the tick is always one tap away.
  let doneBtn = null;
  function arrangeDoneButton() {
    if (doneBtn) return doneBtn;
    doneBtn = document.createElement('button'); doneBtn.type = 'button'; doneBtn.id = 'arrangeDone'; doneBtn.className = 'arrange-done hidden';
    doneBtn.setAttribute('aria-label', 'Finish arranging tabs'); doneBtn.innerHTML = '<span>✓</span><em>Done arranging</em>';
    doneBtn.addEventListener('click', () => setArrangeMode(false)); document.body.appendChild(doneBtn); return doneBtn;
  }
  function setArrangeMode(enabled) {
    arrangingTabs = enabled;
    arrangeButton.setAttribute('aria-pressed', String(enabled)); switcher.classList.toggle('arranging', enabled); if (!enabled) { endDrag(false); cancelHold(); $$('.workspace-switch.arrange-sel', switcher).forEach(t => t.classList.remove('arrange-sel')); }
    arrangeButton.textContent = enabled ? '✓' : '☷';
    arrangeButton.title = enabled ? 'Finish arranging tabs' : 'Customize tab order';
    arrangeButton.setAttribute('aria-label', arrangeButton.title);
    arrangeDoneButton().classList.toggle('hidden', !enabled);
    $$('.workspace-switch', switcher).forEach(tab => {
      tab.title = enabled ? 'Tap a tab to select it, hold and drag it to a new position' : 'Open ' + tab.textContent.trim();
    });
    if (enabled) showToast('Swipe the tabs to any side. Tap any tab to select it (it turns yellow), hold it to lift it, and drop it where you want. Then tap ✓.');
  }
  restoreWorkspacePreferences();
  arrangeButton.addEventListener('click', () => setArrangeMode(!arrangingTabs));
  // Arranging works with finger or mouse (pointer events). While a tab is held it never scrolls the bar by itself:
  // the bar only moves, slowly and steadily, when the held tab is near its left or right edge.
  const saveWorkspaceOrder = () => { try { localStorage.setItem('imperium.workspace.order.v4', JSON.stringify($$('.workspace-switch', switcher).map(item => item.dataset.page))); } catch (_) {} };
  const tabsNow = () => $$('.workspace-switch', switcher);
  let drag = null;
  // Layout position of a tab on screen, ignoring any transform (so sliding tabs never confuse the swap test).
  const layoutLeft = t => t.offsetLeft - drag.sw.scroll + drag.sw.left;
  function floatHeld() {   // the picked-up tab floats under the finger (transform only, no layout work)
    const dx = drag.x - drag.grab - layoutLeft(drag.tab);
    drag.tab.style.transform = `translate3d(${dx}px,-3px,0) scale(1.07)`;
  }
  function slideApart(change) {   // reorder, then let the displaced tab glide into place (compositor-only animation)
    const held = drag.tab, list = tabsNow(), at = list.indexOf(held);
    const near = [list[at - 1], list[at + 1]].filter(Boolean), before = near.map(t => t.offsetLeft);
    change();
    near.forEach((t, k) => { const d = before[k] - t.offsetLeft; if (d && t.animate) t.animate([{ transform: `translate3d(${d}px,0,0)` }, { transform: 'translate3d(0,0,0)' }], { duration: 170, easing: 'cubic-bezier(.2,.8,.3,1)' }); });
  }
  function moveHeldTab(x) {   // swap with the next tab once the finger passes its middle (only the two neighbours are checked)
    const held = drag.tab; let guard = 4;
    while (guard--) {
      const next = held.nextElementSibling, prev = held.previousElementSibling; let moved = false;
      if (next && next.classList.contains('workspace-switch') && x > layoutLeft(next) + next.offsetWidth / 2) { slideApart(() => switcher.insertBefore(held, next.nextSibling)); moved = true; }
      else if (prev && prev.classList.contains('workspace-switch') && x < layoutLeft(prev) + prev.offsetWidth / 2) { slideApart(() => switcher.insertBefore(held, prev)); moved = true; }
      if (!moved) break; drag.moved = true;
    }
    floatHeld();
  }
  function autoScroll() {   // runs once per frame: scrolls near the edges, swaps tabs and floats the held one
    if (!drag) return;
    const r = switcher.getBoundingClientRect(), zone = 56, x = drag.x;
    let v = 0; if (x < r.left + zone) v = -Math.ceil((r.left + zone - x) / zone * 5); else if (x > r.right - zone) v = Math.ceil((x - (r.right - zone)) / zone * 5);   // at most 5px a frame
    if (v) switcher.scrollLeft += v;
    drag.sw = { left: r.left + switcher.clientLeft, scroll: switcher.scrollLeft };
    moveHeldTab(x);
    drag.raf = requestAnimationFrame(autoScroll);
  }
  function endDrag(save) {
    if (!drag) return; cancelAnimationFrame(drag.raf);
    drag.tab.classList.remove('dragging'); drag.tab.style.transform = ''; switcher.classList.remove('is-dragging');
    try { drag.tab.releasePointerCapture(drag.id); } catch (_) {}
    const moved = drag.moved; drag = null;
    if (save && moved) { saveWorkspaceOrder(); showToast('Tab order saved on this device.'); }
  }
  // Mouse: picks a tab up straight away. Finger: swiping scrolls the bar freely; the tab is picked up after a short press-and-hold.
  let hold = null;
  const HOLD_MS = 280;
  function cancelHold() { if (hold) { clearTimeout(hold.timer); hold = null; } }
  function selectTab(tab) {   // the tapped tab turns yellow and the previous one goes back to normal
    $$('.workspace-switch.arrange-sel', switcher).forEach(t => { if (t !== tab) t.classList.remove('arrange-sel'); }); tab.classList.add('arrange-sel');
  }
  function startDrag(tab, pointerId, x) {
    selectTab(tab);
    const r0 = switcher.getBoundingClientRect(); drag = { tab, id: pointerId, x, grab: 0, moved: false, raf: 0, sw: { left: r0.left + switcher.clientLeft, scroll: switcher.scrollLeft } };
    drag.grab = x - layoutLeft(tab);
    try { tab.setPointerCapture(pointerId); } catch (_) {}
    tab.classList.add('dragging'); switcher.classList.add('is-dragging');
    drag.raf = requestAnimationFrame(autoScroll);
  }
  switcher.addEventListener('pointerdown', event => {
    if (!arrangingTabs || (event.pointerType === 'mouse' && event.button !== 0)) return;
    const tab = event.target.closest('.workspace-switch'); if (!tab) return;
    if (event.pointerType === 'mouse') { event.preventDefault(); startDrag(tab, event.pointerId, event.clientX); return; }
    selectTab(tab);   // a tap picks any tab straight away, not only the open one
    cancelHold();
    hold = { tab, id: event.pointerId, x: event.clientX, y: event.clientY, timer: setTimeout(() => {
      const h = hold; hold = null; if (!h || !arrangingTabs) return;
      startDrag(h.tab, h.id, h.x); try { navigator.vibrate && navigator.vibrate(18); } catch (_) {}
    }, HOLD_MS) };
  });
  // once a tab is held, the finger must not scroll the page or the bar; before that it can swipe freely
  document.addEventListener('touchmove', event => { if (drag && event.cancelable) event.preventDefault(); }, { passive: false });
  switcher.addEventListener('contextmenu', event => { if (arrangingTabs) event.preventDefault(); });
  switcher.addEventListener('pointermove', event => {
    if (hold && event.pointerId === hold.id && Math.hypot(event.clientX - hold.x, event.clientY - hold.y) > 8) cancelHold();   // the finger is swiping, so let the bar scroll
    if (!drag || event.pointerId !== drag.id) return; event.preventDefault(); drag.x = event.clientX;   // the frame loop does the work, once per frame
  });
  switcher.addEventListener('pointerup', event => { cancelHold(); if (drag && event.pointerId === drag.id) endDrag(true); });
  switcher.addEventListener('pointercancel', () => { cancelHold(); endDrag(true); });
  switcher.addEventListener('click', event => { if (arrangingTabs && event.target.closest('.workspace-switch')) { event.preventDefault(); event.stopPropagation(); } }, true);   // while arranging, tapping a tab must not open it
  switcher.addEventListener('keydown', event => {   // keyboard: arrow keys move the focused tab while arranging
    if (!arrangingTabs || !/^Arrow(Left|Right)$/.test(event.key)) return;
    const tab = event.target.closest('.workspace-switch'); if (!tab) return; event.preventDefault();
    const sib = event.key === 'ArrowLeft' ? tab.previousElementSibling : tab.nextElementSibling;
    if (!sib || !sib.classList.contains('workspace-switch')) return;
    switcher.insertBefore(tab, event.key === 'ArrowLeft' ? sib : sib.nextSibling); tab.focus(); saveWorkspaceOrder();
  });

  // Initialize demo-only widgets.
  const today = new Date();
  const todayLabel = $('#todayLabel'); if (todayLabel) todayLabel.textContent = today.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  $('#martingaleOptions').classList.toggle('hidden', !$('#martingaleToggle').checked);
  resetWorkspace(); updateInstrumentLabels(); updatePotentialPayout(); renderTickets();
  requestAnimationFrame(redrawCharts);
  // Simulated drift disabled: live market module owns quote updates.

  // My Bots / AI Bots library controls; personal XML files are never overwritten.
  document.addEventListener('click', event => {
    const tab = event.target.closest('[data-mybots-tab]');
    if (tab) {
      const mine = tab.dataset.mybotsTab === 'mine';
      $$('.mybots-tab').forEach(button => { const active = button === tab; button.classList.toggle('active', active); button.setAttribute('aria-selected', String(active)); });
      $('#myBotsContent')?.classList.toggle('hidden', !mine);
      $('#aiBotsContent')?.classList.toggle('hidden', mine);
      return;
    }
    const load = event.target.closest('[data-load-personal-bot]');
    if (load) { loadImportedBot(load.dataset.loadPersonalBot, true); return; }
  });
  $('#personalBotUpload')?.addEventListener('change', async event => {
    const files = Array.from(event.target.files || []);
    if (!files.length) return;
    try {
      if (!window.ITC_BOTS || !window.ITC_BOTS.importXmlFiles) throw new Error('The bot library is still loading. Try importing again in a moment.');
      const result = await window.ITC_BOTS.importXmlFiles(files);
      const imported = result && result.imported || [];
      const skipped = result && result.skipped || [];
      if (imported.length) {
        window.ITC_APP.loadBot(imported[0].id);
        addLog(`Saved ${imported.length} XML bot${imported.length === 1 ? '' : 's'} to My Bots · first bot: ${imported[0].name}`, 'IMPORTED');
      }
      if (!imported.length && skipped.length) showToast(`No bots were imported. ${skipped[0]}`);
      else if (imported.length && skipped.length) showToast(`${imported.length} bot${imported.length === 1 ? '' : 's'} saved to My Bots; ${skipped.length} file${skipped.length === 1 ? '' : 's'} skipped. ${skipped[0]}`);
      else if (imported.length) showToast(`${imported.length} XML bot${imported.length === 1 ? '' : 's'} saved to My Bots. Full XML preserved; review the detected settings before use.`);
    } catch (err) { showToast(err.message || 'Could not import the selected XML files.'); }
    event.target.value = '';
  });

  // ===== Shared Run / Execution Speed dock (Analysis Tool + Bot Builder) =====
  let botTimer = null, botCycles = 0;
  const speedMs = () => execSpeed === 'fast' ? 900 : 2800;
  function paintPause(paused) {
    const dp = $('#dockPause'), pb = $('#pauseBot');
    if (dp) { dp.classList.toggle('is-paused', paused); dp.querySelector('b').textContent = paused ? 'Resume' : 'Pause'; dp.querySelector('.dock-pause-icon').textContent = paused ? '▶' : '❚❚'; }
    if (pb) pb.textContent = paused ? '▶ Resume' : '❚❚ Pause';
  }
  function togglePauseBot() {
    const R = window.ITC_RUNNER; if (!R || !R.running()) return;
    const paused = R.togglePause(); paintPause(paused); showToast(paused ? 'Paused. No new trades until you resume.' : 'Resumed.');
  }
  function paintRunUi(running) {
    const dockRun = $('#dockRun'), top = $('#runBot');
    if (dockRun) { dockRun.classList.toggle('is-running', running); dockRun.querySelector('b').textContent = running ? 'Stop' : 'Run'; dockRun.querySelector('.dock-run-icon').textContent = running ? '■' : '▶'; }
    if (top) top.textContent = running ? '■ Stop' : '▶ Run';
    { const dp = $('#dockPause'), pb = $('#pauseBot'); [dp, pb].forEach(b => { if (!b) return; b.classList.toggle('hidden', !running); if (!running) paintPause(false); }); }
    setBotStatus(running, running ? 'Bot running…' : 'Bot is not running');
    try { document.body.classList.toggle('bot-is-running', running); window.dispatchEvent(new CustomEvent('itc:run-state', { detail: { running } })); } catch (_) {}
    const ar = $('#analysisRunBot'), as = $('#analysisStopBot');
    if (ar) ar.textContent = running ? '■ Stop' : '▶ Run bot';
    if (as) as.disabled = !running;
    const st = document.querySelector('#digitCircleAnalysisPanel .analysis-bot-compact .panel-overline');
    if (st) st.textContent = running ? 'BOT CONTROL · RUNNING' : 'BOT CONTROL';
  }
  function paintSpeedUi() {
    const label = $('#dockSpeedLabel'); if (label) label.textContent = execSpeed.toUpperCase();
    $('#dockSpeed')?.classList.toggle('is-fast', execSpeed === 'fast');
    $('#dockSpeed')?.setAttribute('aria-pressed', String(execSpeed === 'fast'));
  }

  // ---- extra bot settings (side / digit / entry digit / bulk) shown per bot ----
  const SIDES = { 'Even / Odd': [['EVEN', 'Even'], ['ODD', 'Odd']], 'Over / Under': [['OVER', 'Over'], ['UNDER', 'Under']], 'Rise / Fall': [['RISE', 'Rise'], ['FALL', 'Fall']], 'Only Ups / Only Downs': [['RUNHIGH', 'Only Ups'], ['RUNLOW', 'Only Downs'], ['BOTH', 'Both (Ups + Downs)']], 'Matches / Differs': [['MATCH', 'Matches'], ['DIFFER', 'Differs']] };
  const DIGIT_TYPES = ['Over / Under', 'Matches / Differs'];
  // Rise / Fall (1-5 ticks) and Only Ups / Only Downs (2-5 ticks): the Side and Duration boxes are always shown so you can see and pick the contract.
  const FORCE_SIDE = ['Rise / Fall', 'Only Ups / Only Downs'];
  function fillDuration() {
    const sel = $('#xDuration'), cs = $('#contractSelect'); if (!sel || !cs) return;
    const lo = cs.value === 'Only Ups / Only Downs' ? 2 : 1, prev = Number(sel.value) || (cs.value === 'Only Ups / Only Downs' ? 2 : 5);
    sel.innerHTML = Array.from({ length: 6 - lo }, (_, i) => `<option value="${lo + i}">${lo + i}</option>`).join('');
    sel.value = String(Math.max(lo, Math.min(5, prev)));
  }
  function applyForceSide() {
    const cs = $('#contractSelect'); if (!cs) return; const force = FORCE_SIDE.includes(cs.value);
    if (force) { $('#botExtras')?.classList.remove('hidden'); }
    document.querySelectorAll('#parametersForm [data-x="side"], #parametersForm [data-x="duration"]').forEach(el => { if (force) el.classList.remove('hidden'); else if (el.dataset.x === 'duration') el.classList.add('hidden'); });
  }
  function fillSides(keep) {
    const sel = $('#xSide'); if (!sel) return; const list = SIDES[$('#contractSelect').value] || [];
    const prev = keep || sel.value; sel.innerHTML = list.map(([v, t]) => `<option value="${v}">${t}</option>`).join('');
    if (list.some(([v]) => v === prev)) sel.value = prev;
    try { fillDuration(); applyForceSide(); } catch (_) {}
    const dg = document.querySelector('#parametersForm [data-x="digit"]'); if (dg) { const showDg = DIGIT_TYPES.includes($('#contractSelect').value); dg.classList.toggle('hidden', !showDg); if (showDg) $('#botExtras')?.classList.remove('hidden'); }
  }
  function currentUi() {
    const R = window.ITC_RUNNER; if (!R) return [];
    const spec = R.specs[R.forced || loadedImportedBot] || R.custom[R.forced || loadedImportedBot]; if (!spec) return [];
    if (spec.ui) return spec.ui;
    const ui = spec.entry && spec.entry.kind === 'digit' ? ['entry'] : [];
    if (!R.forced && spec.contract && spec.contract !== 'runs') ui.push('side');   // Side (Over/Under, Even/Odd...) can be changed on any library bot
    return ui;
  }
  function updateExtras() {
    try { setTimeout(() => document.dispatchEvent(new CustomEvent('itc:bot-loaded')), 0); } catch (_) {}
    const box = $('#botExtras'); if (!box) return;
    const R = window.ITC_RUNNER, id = R && (R.forced || loadedImportedBot), spec = R && (R.specs[id] || R.custom[id]), ui = currentUi();
    box.classList.toggle('hidden', !ui.some(k => ['side', 'digit', 'entry'].includes(k)));
    ['side', 'digit', 'entry', 'bulk', 'bulkn'].forEach(k => { const el = document.querySelector(`#parametersForm [data-x="${k}"]`); if (el) el.classList.toggle('hidden', !(ui.includes(k) || (k === 'bulkn' && ui.includes('bulk')))); });
    applyForceSide();
    try { const dg0 = document.querySelector('#parametersForm [data-x="digit"]'); if (dg0 && DIGIT_TYPES.includes($('#contractSelect').value)) { dg0.classList.remove('hidden'); box.classList.remove('hidden'); } } catch (_) {}
    if (!spec || !ui.length) return;
    fillSides(spec.side);
    if (spec.barrier !== undefined && spec.barrier !== null) $('#xDigit').value = String(spec.barrier);
    if (spec.entry && spec.entry.kind === 'digit') $('#xEntry').value = String(spec.entry.digit);
    if (ui.includes('bulk')) { $('#xBulkN').value = spec.bulkN || 3; $('#xBulk').checked = Boolean(spec.bulkDefault); }
    fillSides(spec.side);
  }
  document.addEventListener('change', e => { if (e.target && e.target.id === 'contractSelect') fillSides(); });


  // Scanner -> bot: loads the ITC Sentinel and sets market, contract, side and prediction digit from the scanned setup.
  // Canvas XML for the scanned setup: market, trade type, contract type and prediction digit are written into the blocks.
  function scannerBotXml(pick) {
    const store = window.ITC_BOT_XML = window.ITC_BOT_XML || {};
    const sym = pick.symbol || importedBotSymbol(pick.market);
    if (pick.family === 'evenodd') {
      const t = store.my_evenodd; if (!t) return null;
      return t.replace(/(<field name="SYMBOL_LIST">)[^<]*/, '$1' + sym).replace(/(<field name="TYPE_LIST">)[^<]*/, '$1' + (pick.side === 'odd' ? 'DIGITODD' : 'DIGITEVEN'));
    }
    const t = store.my_phoenix; if (!t) return null;   // digits template with a Prediction variable
    const family = pick.family === 'matches' || pick.family === 'differs' ? 'matchesdiffers' : 'overunder';
    const type = { over: 'DIGITOVER', under: 'DIGITUNDER', matches: 'DIGITMATCH', differs: 'DIGITDIFF' }[pick.side] || 'DIGITOVER';
    let xml = t.replace(/(<field name="SYMBOL_LIST">)[^<]*/, '$1' + sym).replace(/(<field name="TRADETYPE_LIST">)[^<]*/, '$1' + family).replace(/(<field name="TYPE_LIST">)[^<]*/, '$1' + type);
    if (pick.target !== undefined && pick.target !== '') xml = xml.replace(/(<field name="VAR" id="var_Prediction">Prediction<\/field><value name="VALUE"><block type="math_number" id="[^"]*"><field name="NUM">)\d+/, '$1' + Number(pick.target));
    return xml;
  }
  function importedBotSymbol(name) { try { const m = window.ITC_MARKET_DATA.getMarkets().find(x => x.name === name); return (m && m.symbol) || '1HZ100V'; } catch (_) { return '1HZ100V'; } }
  function sendToScannerBot(pick) {
    try { const xml = scannerBotXml(pick); if (xml) (window.ITC_BOT_XML = window.ITC_BOT_XML || {}).my_scannerbot = xml; } catch (e) { console.warn('scanner bot canvas:', e); }
    loadImportedBot('my_scannerbot', true);
    setTimeout(() => {
      const kind = { overunder: 'Over / Under', evenodd: 'Even / Odd', matches: 'Matches / Differs', differs: 'Matches / Differs' }[pick.family] || 'Over / Under';
      const ms = $('#marketSelect'); if (ms) { ms.value = pick.market; ms.dispatchEvent(new Event('change', { bubbles: true })); }
      const cs = $('#contractSelect'); if (cs) { cs.value = kind; cs.dispatchEvent(new Event('change', { bubbles: true })); }
      try { fillSides(); } catch (_) {}
      const sideVal = { over: 'OVER', under: 'UNDER', even: 'EVEN', odd: 'ODD', matches: 'MATCH', differs: 'DIFFER' }[pick.side];
      if (sideVal && $('#xSide')) $('#xSide').value = sideVal;
      if (pick.target !== undefined && pick.target !== '' && $('#xDigit')) $('#xDigit').value = String(pick.target);
      try { document.dispatchEvent(new CustomEvent('itc:bot-loaded')); } catch (_) {}
      // Same setup on the Digit Circles (market, Over/Under or Even/Odd, side and prediction digit).
      try { window.ITC_MARKET_DATA?.setAnalysis?.({ market: pick.market, mode: { overunder: 'overunder', evenodd: 'evenodd', matches: 'matchesdiffers', differs: 'matchesdiffers' }[pick.family], side: pick.side, threshold: pick.target }); } catch (_) {}
      const ed = (pick.entryDigits || []).length ? ' Entry digits: ' + pick.entryDigits.join(' · ') + '.' : '';
      showToast(`Scanner Bot ready: ${pick.market} · ${pick.entry}.${ed} Press Run to trade it. Digit Circles are set to the same setup.`);
      addLog(`Scanner Bot set to ${pick.market} · ${pick.entry}.${ed}`, 'LIVE');
    }, 150);
  }
  let realRun = false;
  // ---- Trade parameters <-> canvas blocks ----
  // Whatever you change last wins: edit a number block on the canvas (Initial Stake, Target Profit, Stop Loss,
  // Consecutive Loss Limit, Multiplier, Entry Digit) and the matching Trade parameters box follows it at once;
  // edit a box and the bot trades that value. Run always reads the boxes after a final sync, so nothing is ignored.
  const touchedBox = { stake: false, tp: false, sl: false, losses: false, mult: false, mart: false, entry: false, bulkN: false, bulkOn: false }, lastBlock = {}, predEdit = {};
  // What you changed for the market, market type (contract type) and side, from the boxes OR the canvas blocks: the last change wins and is what the bot trades.
  const ov = { kind: null, side: null, sym: null, user: false, at: 0 }; let ovMute = false; let touchedDigit = false;
  const PARAM_BOX = { stake: '#stakeInput', tp: '#takeProfitInput', sl: '#stopLossInput', losses: '#maxRunsInput', mult: '#multiplierInput', entry: '#xEntry', bulkN: '#xBulkN' };
  Object.keys(PARAM_BOX).forEach(k => { const el = $(PARAM_BOX[k]); if (!el) return; ['input', 'change'].forEach(ev => el.addEventListener(ev, () => { touchedBox[k] = true; })); });
  { const mt = $('#martingaleToggle'); if (mt) mt.addEventListener('change', () => { touchedBox.mart = true; }); }
  { const bk = $('#xBulk'); if (bk) bk.addEventListener('change', () => { touchedBox.bulkOn = true; }); }
  function resetParamSync() { try { baseSpec = null; } catch (_) {} touchedDigit = false; Object.keys(touchedBox).forEach(k => { touchedBox[k] = false; }); Object.keys(lastBlock).forEach(k => { delete lastBlock[k]; }); Object.keys(predEdit).forEach(k => { delete predEdit[k]; }); ov.kind = null; ov.side = null; ov.sym = null; ov.user = false; ov.at = Date.now(); }
  const symbolToMarket = sym => { try { const m = window.ITC_MARKET_DATA.getMarkets().find(x => x.symbol === sym); return m && m.name; } catch (_) { return null; } };
  const marketToSymbol = name => { try { const m = window.ITC_MARKET_DATA.getMarkets().find(x => x.name === name); return m && m.symbol; } catch (_) { return null; } };
  function syncFromBlocks(baselineOnly) {
    const P = window.ITC_CANVAS_PARAMS && window.ITC_CANVAS_PARAMS(); if (!P) return;
    Object.keys(PARAM_BOX).forEach(k => {
      const v = P[k]; if (!Number.isFinite(v)) return;
      const el = $(PARAM_BOX[k]);
      if (baselineOnly) { lastBlock[k] = v; return; }
      if (lastBlock[k] === undefined) {   // first time we see this block: take it unless you already typed in the box
        lastBlock[k] = v; if (el && !touchedBox[k]) el.value = String(v); return;
      }
      if (v !== lastBlock[k]) {   // you edited the block on the canvas: the box follows it
        lastBlock[k] = v; if (el) el.value = String(v); touchedBox[k] = true;
        try { if (k === 'mult') { const m = $('#martingaleToggle'); if (m && !m.checked) { m.checked = true; $('#martingaleOptions').classList.remove('hidden'); touchedBox.mart = true; } } } catch (_) {}
      }
    });
    // Bulk trading switch (the true / false block): same rule as the numbers, the last change wins.
    if (Number.isFinite(P.bulkOn)) {
      const el = $('#xBulk'), v = P.bulkOn ? 1 : 0;
      if (baselineOnly) lastBlock.bulkOn = v;
      else if (lastBlock.bulkOn === undefined) { lastBlock.bulkOn = v; if (el && !touchedBox.bulkOn) el.checked = Boolean(v); }
      else if (v !== lastBlock.bulkOn) { lastBlock.bulkOn = v; if (el) el.checked = Boolean(v); touchedBox.bulkOn = true; }
    }
    // Prediction digits (normal and recovery): every Prediction block on the canvas is watched (a number or a random range);
    // the one you change is remembered and the bot trades it.
    ['predList', 'recList'].forEach(k => {
      const cur = P[k]; if (!Array.isArray(cur)) return;
      const base = lastBlock[k];
      if (baselineOnly || base === undefined || base.length !== cur.length) { lastBlock[k] = cur; return; }
      let at = -1; for (let i = 0; i < cur.length; i++) { if (JSON.stringify(cur[i]) !== JSON.stringify(base[i])) { at = i; break; } }
      if (at < 0) return;
      lastBlock[k] = cur; const v = cur[at], norm = k === 'predList' ? 'pred' : 'rec';
      if (Array.isArray(v)) {
        if (v[0] === v[1]) { predEdit[norm] = v[0]; if (norm === 'pred') delete predEdit.range; }
        else if (norm === 'pred') { predEdit.range = v; delete predEdit.pred; }
      } else if (Number.isFinite(v)) { predEdit[norm] = v; if (norm === 'pred') delete predEdit.range; }
      if (norm === 'pred' && Number.isFinite(predEdit.pred)) { const xd = $('#xDigit'); if (xd && currentUi().includes('digit')) xd.value = String(predEdit.pred); }
    });
    // Market: the market block on the canvas and the Market box in Trade parameters follow each other; the last change wins.
    if (P.symbol) {
      if (baselineOnly || lastBlock.symbol === undefined) { lastBlock.symbol = P.symbol; return; }
      if (P.symbol !== lastBlock.symbol) {
        lastBlock.symbol = P.symbol;
        const name = symbolToMarket(P.symbol), ms = $('#marketSelect');
        if (name && ms && ms.value !== name) { ms.value = name; try { setSharedMarket(name); } catch (_) {} }
      }
    }
  }
  // Market box changed by you: write it onto the canvas market block too (so the blocks and the box always agree).
  function pushMarketToBlock() {
    try {
      const ws = window.ITC_BLOCKLY && window.ITC_BLOCKLY.getWorkspace && window.ITC_BLOCKLY.getWorkspace(); if (!ws) return;
      const sym = marketToSymbol($('#marketSelect').value); if (!sym) return;
      const mk = ws.getAllBlocks(false).find(b => b.type === 'trade_definition_market'); const f = mk && mk.getField('SYMBOL_LIST');
      lastBlock.symbol = sym; if (f && f.getValue() !== sym) f.setValue(sym);
    } catch (_) {}
  }
  { const ms = $('#marketSelect'); if (ms) ms.addEventListener('change', () => setTimeout(pushMarketToBlock, 0)); }
  const KIND_LABEL = { overunder: 'Over / Under', evenodd: 'Even / Odd', risefall: 'Rise / Fall', runs: 'Only Ups / Only Downs', matchesdiffers: 'Matches / Differs' };
  const LABEL_KIND = { 'Over / Under': 'overunder', 'Even / Odd': 'evenodd', 'Rise / Fall': 'risefall', 'Only Ups / Only Downs': 'runs', 'Matches / Differs': 'matchesdiffers' };
  const TT_KIND = { overunder: 'overunder', evenodd: 'evenodd', matchesdiffers: 'matchesdiffers', risefall: 'risefall', callput: 'risefall', runs: 'runs' };
  const CODE_INFO = { both: ['BOTH', 'runs'], RUNHIGH: ['RUNHIGH', 'runs'], RUNLOW: ['RUNLOW', 'runs'], DIGITOVER: ['OVER', 'overunder'], DIGITUNDER: ['UNDER', 'overunder'], DIGITEVEN: ['EVEN', 'evenodd'], DIGITODD: ['ODD', 'evenodd'], DIGITMATCH: ['MATCH', 'matchesdiffers'], DIGITDIFF: ['DIFFER', 'matchesdiffers'], CALL: ['RISE', 'risefall'], PUT: ['FALL', 'risefall'] };
  function showKindInBox(kind, side) {   // canvas -> boxes
    const cs = $('#contractSelect'); if (!cs) return;
    try {
      if (KIND_LABEL[kind] && cs.value !== KIND_LABEL[kind]) cs.value = KIND_LABEL[kind];
      fillSides(side);
      const xs = $('#xSide'); if (side && xs && [...xs.options].some(o => o.value === side)) xs.value = side;
    } catch (_) {}
  }
  function pushKindToBlocks(kind, side) {   // boxes -> canvas blocks (so the blocks show what will trade)
    try {
      const ws = window.ITC_BLOCKLY && window.ITC_BLOCKLY.getWorkspace && window.ITC_BLOCKLY.getWorkspace(); if (!ws) return;
      const blocks = ws.getAllBlocks(false), tt = blocks.find(b => b.type === 'trade_definition_tradetype');
      if (tt && (kind === 'risefall' || kind === 'runs')) setField(tt, 'TRADETYPECAT_LIST', 'callput');
      if (tt && kind) setField(tt, 'TRADETYPE_LIST', kind);
      if (kind === 'runs' && side === 'BOTH') { blocks.forEach(b => { if (b.type === 'trade_definition_contracttype') setField(b, 'TYPE_LIST', 'both'); else if (b.type === 'purchase') setField(b, 'PURCHASE_LIST', 'both'); }); return; }
      const code = Object.keys(CODE_INFO).find(c => CODE_INFO[c][0] === side && CODE_INFO[c][1] === kind);
      if (code) blocks.forEach(b => { if (b.type === 'trade_definition_contracttype') setField(b, 'TYPE_LIST', code); else if (b.type === 'purchase') setField(b, 'PURCHASE_LIST', code); });
    } catch (_) {}
  }
  function onCanvasField(ev, ws) {
    if (ovMute || ev.element !== 'field') return;
    const b = ws.getBlockById(ev.blockId); if (!b) return; const nv = ev.newValue;
    if (b.type === 'trade_definition_tradetype' && ev.name === 'TRADETYPE_LIST' && TT_KIND[nv]) { ov.kind = TT_KIND[nv]; ov.side = null; if (Date.now() - ov.at > 2500) ov.user = true; showKindInBox(ov.kind); }
    else if (((b.type === 'trade_definition_contracttype' && ev.name === 'TYPE_LIST') || (b.type === 'purchase' && ev.name === 'PURCHASE_LIST')) && CODE_INFO[nv]) { ov.side = CODE_INFO[nv][0]; ov.kind = CODE_INFO[nv][1]; if (Date.now() - ov.at > 2500) ov.user = true; showKindInBox(ov.kind, ov.side); }
    else if (b.type === 'trade_definition_market' && ev.name === 'SYMBOL_LIST' && nv) {
      ov.sym = nv;   // trade exactly the market picked on the block, even if the Market box does not list it
      try {
        const f = b.getField('SYMBOL_LIST'), ms = $('#marketSelect'), name = symbolToMarket(nv) || (f && f.getText());
        if (ms && name) { if (![...ms.options].some(o => o.value === name || o.textContent.trim() === name)) ms.add(new Option(name, name)); ms.value = name; try { setSharedMarket(name); } catch (_) {} }
      } catch (_) {}
    }
  }
  { const ms = $('#marketSelect'); if (ms) ms.addEventListener('change', () => { ov.sym = marketToSymbol(ms.value) || null; }); }
  window.addEventListener('itc:market-change', e => { const s = e.detail && e.detail.symbol; if (s) ov.sym = s; });
  { const cs = $('#contractSelect'); if (cs) cs.addEventListener('change', () => {
      const kind = LABEL_KIND[cs.value]; if (!kind) return;
      ov.kind = kind; ov.side = null; if (Date.now() - ov.at > 1500) ov.user = true;
      try {
        fillSides();
        const R = window.ITC_RUNNER, id = R && (R.forced || loadedImportedBot), spec = R && (R.specs[id] || R.custom[id]), xs = $('#xSide');
        if (spec && spec.contract === kind && xs && [...xs.options].some(o => o.value === spec.side)) xs.value = spec.side;   // back to the bot's own type: show its own side again
        pushKindToBlocks(kind, xs && xs.value);
      } catch (_) {}
    }); }
  { const xs = $('#xSide'); if (xs) xs.addEventListener('change', () => { const kind = LABEL_KIND[$('#contractSelect').value] || ov.kind; ov.side = xs.value; if (kind) ov.kind = kind; if (Date.now() - ov.at > 1500) ov.user = true; pushKindToBlocks(kind, xs.value); }); }
  { const xd = $('#xDigit'); if (xd) { const t = () => { touchedDigit = true; }; xd.addEventListener('change', t); xd.addEventListener('input', t); } }
  let touchedDur = false;
  { const xd = $('#xDuration'); if (xd) xd.addEventListener('change', () => {
      touchedDur = true;
      try { const ws = window.ITC_BLOCKLY?.getWorkspace(), op = ws && ws.getAllBlocks(false).find(b => b.type === 'trade_definition_tradeoptions'); if (op) setBlockNumber(ws, op, 'DURATION', Number(xd.value)); } catch (_) {}
    }); }
  // Tells the Dashboard that the loaded bot was changed by the person (market, contract type, side, digit, stake, blocks...), so it can offer to save it.
  const editedPing = () => { try { if (loadedImportedBot && Date.now() - ov.at > 2500) window.dispatchEvent(new CustomEvent('itc:bot-edited', { detail: { id: loadedImportedBot } })); } catch (_) {} };
  ['#stakeInput', '#takeProfitInput', '#stopLossInput', '#maxRunsInput', '#multiplierInput', '#marketSelect', '#contractSelect', '#xSide', '#xDigit', '#xEntry', '#xDuration', '#martingaleToggle'].forEach(sel => { const el = $(sel); if (el) el.addEventListener('change', editedPing); });
  let paramWs = null, paramTimer = null;
  function hookParamSync() {
    const ws = window.ITC_BLOCKLY && window.ITC_BLOCKLY.getWorkspace && window.ITC_BLOCKLY.getWorkspace();
    if (!ws || ws === paramWs || !ws.addChangeListener) return;
    paramWs = ws;
    ws.addChangeListener(ev => {
      if (!ev || ev.isUiEvent || (ev.type !== 'change' && ev.type !== 'var_rename')) return;
      try { onCanvasField(ev, ws); } catch (_) {}
      editedPing();
      clearTimeout(paramTimer); paramTimer = setTimeout(() => { try { syncFromBlocks(false); } catch (_) {} }, 120);
    });
  }
  // after a bot is loaded onto the canvas: remember its starting values, then start listening for your edits
  let baseSpec = null;   // what the canvas showed the moment the library bot finished loading; anything different at Run time is YOUR edit
  const sideOfSpec = c => (c && c.contract === 'runs' ? (c.hedge ? 'BOTH' : c.side) : c && c.side);
  const liveCanvasSpec = () => { try { const c = window.ITC_CANVAS_SPEC && window.ITC_CANVAS_SPEC(); return c && !c.error ? c : null; } catch (_) { return null; } };
  const onBotLoadedParams = () => setTimeout(() => { try { touchedDigit = false; hookParamSync(); syncFromBlocks(true); ov.kind = null; ov.side = null; ov.sym = null; ov.user = false; ov.at = Date.now(); baseSpec = liveCanvasSpec(); } catch (_) {} }, 150);
  document.addEventListener('itc:bot-loaded', onBotLoadedParams); window.addEventListener('itc:bot-loaded', onBotLoadedParams);
  function stopBot() { if (window.ITC_RUNNER && window.ITC_RUNNER.running()) window.ITC_RUNNER.stop(); }
  function symbolFromMarket(name) { try { const m = window.ITC_MARKET_DATA.getMarkets().find(x => x.name === name); return m && m.symbol; } catch (_) { return null; } }
  function startBot() {
    const R = window.ITC_RUNNER; if (!R || R.running()) return;
    let id = R.forced || loadedImportedBot, canvas = null;
    if (!(R.specs[id] || R.custom[id])) {   // not a library bot: run what is on the canvas
      const cs = window.ITC_CANVAS_SPEC ? window.ITC_CANVAS_SPEC() : null;
      if (cs && cs.error) { showToast(cs.error); try { setBotStatus(false, 'Not started: ' + cs.error); const h = $('#dbotHint'); if (h) h.textContent = 'Not started: ' + cs.error; addLog('Not started: ' + cs.error, 'ERROR'); } catch (_) {} return; }
      if (cs) { R.custom.__canvas = cs; id = '__canvas'; canvas = cs; }
    }
    const bot = importedBots[id] || (canvas ? { name: 'Canvas bot' } : {}), ui = currentUi(), forged = Boolean(R.forced) || Boolean(canvas);
    // Stake, take profit, stop loss, loss limit, multiplier: pick up any block you edited on the canvas, then trade
    // exactly what the Trade parameters boxes show (they are what you set, from either place).
    try { syncFromBlocks(false); } catch (_) {}
    // Library bots: read the canvas RIGHT NOW and compare with how it looked on load. Whatever you changed (market, trade type,
    // contract type, prediction digit) trades, even if the app missed the change event.
    const live = !forged ? liveCanvasSpec() : null, dd = {};
    if (live && baseSpec) {
      if (live.contract !== baseSpec.contract) { dd.kind = live.contract; dd.side = sideOfSpec(live); }
      else if (sideOfSpec(live) !== sideOfSpec(baseSpec)) dd.side = sideOfSpec(live);
      if (Number.isFinite(live.barrier) && live.barrier !== baseSpec.barrier) dd.digit = live.barrier;
      if (live.symbol && live.symbol !== baseSpec.symbol) dd.sym = live.symbol;
    }
    const runStake = Number($('#stakeInput').value), runTp = Number($('#takeProfitInput').value || 0), runSl = Number($('#stopLossInput').value || 0);
    const useBoxMart = !forged || touchedBox.mart || touchedBox.mult;   // library bots always follow the boxes; forged/canvas bots keep their own unless you changed them
    if (!Number.isFinite(runStake) || runStake < 0.35) { showToast('Enter a stake of at least $0.35 in Trade parameters.'); return; }
    const res = R.start({
      botId: id, name: bot.name || 'Bot', symbol: forged ? undefined : (() => { const boxSym = symbolFromMarket($('#marketSelect').value); return dd.sym && (ov.sym ? ov.sym === dd.sym : (!boxSym || (baseSpec && boxSym === baseSpec.symbol))) ? dd.sym : (boxSym || ov.sym || dd.sym || bot.symbol); })(), stake: runStake, maxLosses: (v => v === '' ? 0 : Math.max(0, Math.floor(Number(v)) || 0))($('#maxRunsInput').value),
      tp: runTp, sl: runSl,
      martingale: useBoxMart ? $('#martingaleToggle').checked : undefined, multiplier: useBoxMart ? (Number($('#multiplierInput').value) || 2) : bot.multiplier,
      prediction: !ui.includes('digit') && !canvas ? predEdit.pred : undefined, recoveryPrediction: !canvas ? predEdit.rec : undefined,
      predictionRange: !ui.includes('digit') && !canvas ? predEdit.range : undefined,
      override: forged ? undefined : (() => {
        // Read what the Trade parameters boxes show right now (trade type, side, prediction digit), so Run trades exactly that even if an
        // earlier change event was lost or reset when the bot loaded.
        const sp = R.specs[id] || R.custom[id] || {}, bk = LABEL_KIND[$('#contractSelect').value] || null;
        const k = ov.kind || dd.kind || (bk && bk !== sp.contract ? bk : null) || (touchedDigit ? bk : null);
        const xs = $('#xSide'), xd = $('#xDigit'), dv = xd && xd.value !== '' ? Number(xd.value) : NaN;
        const side = ov.side || dd.side || (xs && xs.value && (k || xs.value !== sp.side) ? xs.value : null);
        const digitChanged = touchedDigit || Boolean(ov.kind) || (Number.isFinite(dv) && sp.barrier !== undefined && !sp.randomBarrier && dv !== sp.barrier);
        const digit = digitChanged && Number.isFinite(dv) ? dv : (dd.digit !== undefined ? dd.digit : undefined);
        return { kind: k, side, digit, userKind: ov.user, userDigit: touchedDigit };
      })(), duration: touchedDur ? Number($('#xDuration').value) : undefined,
      contract: $('#contractSelect').value, side: ui.includes('side') ? $('#xSide').value : undefined, digit: ui.includes('digit') ? Number($('#xDigit').value) : undefined,
      entryDigit: ui.includes('entry') ? Number($('#xEntry').value) : undefined, bulk: ui.includes('bulk') && $('#xBulk').checked, bulkN: Number($('#xBulkN').value) || 3,
      log: (m, s) => addLog(m, s),
      done: () => { realRun = false; paintRunUi(false); }
    });
    if (res.error) {   // show WHY it did not start where it stays visible (status line + journal), not only in a short pop-up
      showToast(res.error);
      try { setBotStatus(false, 'Not started: ' + res.error); const h = $('#dbotHint'); if (h) h.textContent = 'Not started: ' + res.error; addLog('Not started: ' + res.error, 'ERROR'); } catch (_) {}
      return;
    }
    realRun = true; paintRunUi(true);
  }
  // Starts a digit signal straight from the bot runner (no Blockly builder needed). Returns { ok } or { error }.
  function startSignal(o) {
    const R = window.ITC_RUNNER; if (!R) return { error: 'The bot runner is still loading. Try again in a moment.' };
    if (R.running()) return { error: 'A bot is already running. Stop it first, then activate the signal.' };
    const overUnder = o.type === 'OVER' || o.type === 'UNDER';
    const res = R.start({
      botId: 'my_markettype', name: 'ITC signal', symbol: o.symbol, stake: Number(o.stake), maxLosses: (v => v === '' ? 50 : Math.max(0, Math.floor(Number(v)) || 0))($('#maxRunsInput').value),
      tp: Number(o.tp || 0), sl: Number(o.sl || 0), martingale: Boolean(o.martingale), multiplier: Number(o.multiplier) || 2,
      contract: overUnder ? 'Over / Under' : 'Even / Odd', side: o.type, digit: overUnder ? Number(o.barrier) : undefined, bulk: false,
      log: (m, s) => addLog(m, s),
      done: () => { realRun = false; paintRunUi(false); }
    });
    if (res.error) return { error: res.error };
    realRun = true; paintRunUi(true); return { ok: true };
  }
  // Quick strategy: runs the chosen staking plan (Martingale, D'Alembert, ...) straight from the bot runner on the market and contract picked in the panel.
  function startQuick(o) {
    const R = window.ITC_RUNNER; if (!R) return { error: 'The bot runner is still loading. Try again in a moment.' };
    if (R.running()) return { error: 'A bot is already running. Stop it first.' };
    const spec = { contract: o.contract, side: o.side, plan: o.plan, locked: true };
    if (Number.isFinite(o.barrier)) spec.barrier = o.barrier;
    if (Number.isFinite(o.duration)) spec.duration = o.duration;
    R.custom.__quick = spec;
    const res = R.start({
      botId: '__quick', name: o.name || 'Quick strategy', symbol: o.symbol, stake: Number(o.stake), maxLosses: 0,
      tp: Number(o.tp || 0), sl: Number(o.sl || 0), martingale: false,
      log: (m, s) => addLog(m, s),
      done: () => { realRun = false; paintRunUi(false); }
    });
    if (res.error) return { error: res.error };
    try { addLog('Quick strategy: ' + (o.plan && o.plan.label || '') + ' · stake plan follows each win or loss', 'LIVE'); } catch (_) {}
    realRun = true; paintRunUi(true); return { ok: true };
  }
  const toggleBot = () => { if ($('#page-bulktrader').classList.contains('active')) { showToast('On the Bulk Trader, tap the Even/Odd (or other) button to place trades.'); return; } if (realRun) stopBot(); else startBot(); };
  // One controller for every Run button: Builder, Digit Circles (Analysis Tool) and the Charts / Signals dock.
  // Any of them starts the same live bot immediately, and any of them stops it; all labels stay in sync.
  let runFromBusy = false;
  async function runFrom(source) {
    if ($('#page-bulktrader').classList.contains('active')) { showToast('On the Bulk Trader, tap the Even/Odd (or other) button to place trades.'); return; }
    if (realRun) { stopBot(); return; }
    if (runFromBusy) return;
    { const A = window.ITC_DERIV_ACCOUNT;   // the Deriv connection can be closed even while you are logged in: reopen it before starting
      if (A && A.ensureOpen) { runFromBusy = true; try { await A.ensureOpen(); } catch (e) { const m = 'Not started: ' + (e.message || e); try { showToast(m); setBotStatus(false, m); addLog(m, 'ERROR'); } catch (_) {} runFromBusy = false; return; } runFromBusy = false; } }
    if (source === 'builder') openRunPanel('summary');
    else {   // Digit Circles and Charts run the bot chosen in the bot selector (same bot the Builder has loaded)
      const id = $('#analysisBotSelect').value;
      if (id === 'custom') { loadedImportedBot = null; if (window.ITC_RUNNER) window.ITC_RUNNER.forced = null; }
      else if (loadedImportedBot !== id) loadImportedBot(id, false, true);
      const am = $('#analysisMarketSelect'), ms = $('#marketSelect'); if (am && am.value && ms) { ms.value = am.value; ms.dispatchEvent(new Event('change', { bubbles: true })); }   // Run trades the market you picked
    }
    startBot();
    if (source === 'dock' && realRun && window.ITC_RUNBOARD) window.ITC_RUNBOARD.open('summary');   // Analysis Tool / Charts: show Summary, Transactions and Journal as soon as Run is pressed
  }
  window.ITC_RUN = { toggle: runFrom, running: () => realRun };
  $('#runBot').addEventListener('click', () => runFrom('builder'));
  $('#dockRun').addEventListener('click', () => runFrom('dock'));
  $('#dockPause')?.addEventListener('click', togglePauseBot); $('#pauseBot')?.addEventListener('click', togglePauseBot);
  $('#dockSpeed').addEventListener('click', () => {
    execSpeed = execSpeed === 'fast' ? 'slow' : 'fast';
    paintSpeedUi();
    if (botTimer) { clearInterval(botTimer); const total = 20; botTimer = setInterval(() => { botCycles++; runSimulation(botCycles, total); if (botCycles >= total) stopBot('finished'); }, speedMs()); }
    showToast(`Execution speed: ${execSpeed.toUpperCase()}`);
  });
  paintSpeedUi();
  function placeDock() {
    const dock = $('#botDock'), main = $('.main-area'); if (!dock || !main) return;
    dock.style.left = main.getBoundingClientRect().left + 'px';
    const show = ['#page-signals', '#page-dtrader'].some(s => $(s).classList.contains('active'));
    dock.classList.toggle('hidden', !show);
    document.body.classList.toggle('has-dock', show);
    if (window.ITC_RUNBOARD) window.ITC_RUNBOARD.sync(show);
  }
  window.addEventListener('resize', placeDock);
  window.addEventListener('itc:page-shown', placeDock);

  // ===== Analysis Tool choices -> Bot Builder =====
  const SIDE_CODE = { over: 'DIGITOVER', under: 'DIGITUNDER', even: 'DIGITEVEN', odd: 'DIGITODD', matches: 'DIGITMATCH', differs: 'DIGITDIFF' };
  const MODE_LEGACY = { overunder: 'Over / Under', evenodd: 'Even / Odd', matchesdiffers: 'Matches / Differs' };
  const HAS_BARRIER = { overunder: true, matchesdiffers: true, evenodd: false };
  const pending = { symbol: null, name: null, mode: null, side: null, barrier: null };
  function setField(block, name, value) { const f = block.getField(name); if (f && f.getValue() !== value) { try { f.setValue(value); return true; } catch (_) {} } return false; }
  function setBlockNumber(ws, block, inputName, value) {
    const inp = block.getInput(inputName); if (!inp || !inp.connection) return false;
    let t = inp.connection.targetBlock();
    if (!t) { t = ws.newBlock('math_number'); t.initSvg(); t.render(); inp.connection.connect(t.outputConnection); }
    if (t.type !== 'math_number') return false;
    return setField(t, 'NUM', String(value));
  }
  const varName = b => { try { return String(b.getField('VAR').getText()).trim().toLowerCase(); } catch (_) { return ''; } };
  const valueBlock = (b, name) => { const i = b.getInput(name); return i && i.connection && i.connection.targetBlock(); };
  const predSets = blocks => blocks.filter(b => b.type === 'variables_set' && varName(b) === 'prediction');
  // A bot that picks its own digit (random), or buys different contracts in different branches, ignores what you tap.
  function ownProgram(blocks) {
    if (predSets(blocks).some(b => { const v = valueBlock(b, 'VALUE'); return v && v.type === 'math_random_int' && b.getRootBlock().type === 'trade_definition'; })) return true;
    const codes = new Set(blocks.filter(b => b.type === 'purchase').map(b => b.getFieldValue('PURCHASE_LIST')));
    return codes.size > 1;
  }
  // Your digit goes into the bot: its Prediction box, its starting Prediction, and the "after a win" Prediction.
  // Recovery digits (set after a loss) and random-digit bots are not touched.
  function writePrediction(ws, blocks, n) {
    const sets = predSets(blocks), start = sets.filter(b => b.getRootBlock().type === 'trade_definition');
    blocks.forEach(b => { if (b.type !== 'trade_definition_tradeoptions') return; const v = valueBlock(b, 'PREDICTION'); if (!v || v.type === 'math_number') setBlockNumber(ws, b, 'PREDICTION', n); });
    if (ownProgram(blocks)) return;
    const first = start.map(b => valueBlock(b, 'VALUE')).find(v => v && v.type === 'math_number'), old = first ? Number(first.getFieldValue('NUM')) : null;
    start.forEach(b => { const v = valueBlock(b, 'VALUE'); if (v && v.type === 'math_number') setBlockNumber(ws, b, 'VALUE', n); });
    if (old !== null) sets.filter(b => b.getRootBlock().type !== 'trade_definition').forEach(b => { const v = valueBlock(b, 'VALUE'); if (v && v.type === 'math_number' && Number(v.getFieldValue('NUM')) === old) setBlockNumber(ws, b, 'VALUE', n); });
  }
  function applyToBuilder(notify) {
    const ws = window.ITC_BLOCKLY?.getWorkspace(); let changed = 0;
    if (pending.name) { const sel = $('#marketSelect'); if (sel && [...sel.options].some(o => o.value === pending.name || o.textContent.trim() === pending.name)) sel.value = pending.name; }
    if (pending.mode && $('#contractSelect')) $('#contractSelect').value = MODE_LEGACY[pending.mode] || $('#contractSelect').value;
    if (ws) {
      const blocks = ws.getAllBlocks(false), code = SIDE_CODE[pending.side];
      if (pending.symbol) blocks.forEach(b => { if (setField(b, 'SYMBOL_LIST', pending.symbol)) changed++; if (setField(b, 'SYMBOL', pending.symbol)) changed++; });
      if (pending.mode && !ownProgram(blocks)) {   // a bot with its own programming is left as it is
        blocks.forEach(b => { if (setField(b, 'TRADETYPECAT_LIST', 'digits')) changed++; if (setField(b, 'TRADETYPE_LIST', pending.mode)) changed++; }); // pass 1: trade type
        if (code) {
          blocks.forEach(b => { if (setField(b, 'TYPE_LIST', code)) changed++; });     // pass 2: the one contract picked (not "both")
          blocks.forEach(b => { if (setField(b, 'PURCHASE_LIST', code)) changed++; }); // pass 3: purchase follows
        }
        if (HAS_BARRIER[pending.mode] && Number.isInteger(pending.barrier)) writePrediction(ws, blocks, pending.barrier);
      }
    }
    if (notify && changed && $('#page-signals').classList.contains('active')) showToast('Your bot now uses this market and contract.');
  }
  let userActive = false;
  ['pointerdown', 'keydown', 'touchstart'].forEach(ev => document.addEventListener(ev, () => { userActive = true; }, { once: true, capture: true }));
  window.addEventListener('itc:market-change', e => { if (!userActive) return; pending.symbol = e.detail?.symbol || pending.symbol; pending.name = e.detail?.name || pending.name; applyToBuilder(true); });
  window.addEventListener('itc:analysis-choice', e => { const d = e.detail || {}; pending.mode = d.mode; pending.side = d.side; pending.barrier = Number.isInteger(d.barrier) ? d.barrier : null; applyToBuilder(true); });
  const scannerMap = { matches: ['matchesdiffers', 'matches'], differs: ['matchesdiffers', 'differs'], evenodd: ['evenodd', 'even'], overunder: ['overunder', null] };
  const onScanner = () => { const pick = scannerMap[$('#scannerContract')?.value]; if (!pick) return; pending.mode = pick[0]; pending.side = pick[1] || ($('#scannerSide')?.value === 'under' ? 'under' : 'over'); applyToBuilder(true); };
  $('#scannerContract')?.addEventListener('change', onScanner);
  $('#scannerSide')?.addEventListener('change', () => { if ($('#scannerContract')?.value === 'overunder') onScanner(); });
  placeDock();

  function setBB(mode) { document.dispatchEvent(new CustomEvent('itc:builder-mode', { detail: mode })); }

  window.ITC_APP = { addLog, sendToScannerBot, navigate, bots: importedBots, loadBot: id => loadImportedBot(id, true), startBot, startSignal, startQuick, stopBot, showToast, openBuilder: () => { navigate('botbuilder'); setBB('itc'); setBuilderMode(); } };
})();


// ===== Run board: Summary, Transactions and Journal above the Run bar on the Analysis Tool and Charts pages =====
(() => {
  const src = document.getElementById('dbotRunPanel'), dock = document.getElementById('botDock'); if (!src || !dock) return;
  const board = document.createElement('aside'); board.id = 'runBoard'; board.className = 'run-board hidden'; board.setAttribute('aria-label', 'Run board');
  board.innerHTML = '<div class="run-board-controls"><button class="run-board-x" type="button" aria-label="Close run board" aria-expanded="true">⌄</button><button class="run-board-reset" type="button" aria-label="Reset run summary">Reset</button></div><div class="run-board-bar"><div class="run-board-tabs" role="tablist"><button class="active" data-t="summary" role="tab">Summary</button><button data-t="transactions" role="tab">Transactions</button><button data-t="journal" role="tab">Journal</button></div></div><div class="run-board-body"></div>';
  const handle = document.createElement('button'); handle.id = 'runBoardHandle'; handle.type = 'button'; handle.className = 'run-board-handle hidden'; handle.setAttribute('aria-label', 'Open run board: summary, transactions and journal'); handle.setAttribute('aria-expanded', 'false'); document.body.appendChild(handle);
  document.body.appendChild(board);
  const body = board.querySelector('.run-board-body'), btn = document.getElementById('dockBoard');
  let tab = 'summary', want = false, onPage = false, timer = null, lastHtml = '', lastTab = '';
  // "What's this?" on the board: the board shows a copy of the panel (ids removed), so the button is wired here and remembers whether it is open
  let whatsOpen = false;
  function applyWhats() { const w = body.querySelector('.dbot-whats'), t = body.querySelector('.dbot-whats-text'); if (!t) return; t.hidden = !whatsOpen; if (w) w.setAttribute('aria-expanded', String(whatsOpen)); }
  body.addEventListener('click', e => { if (!e.target.closest('.dbot-whats')) return; whatsOpen = !whatsOpen; applyWhats(); if (whatsOpen) { const t = body.querySelector('.dbot-whats-text'); if (t && t.scrollIntoView) t.scrollIntoView({ block: 'nearest' }); } });
  function paint() {
    const pane = src.querySelector('[data-run-pane="' + tab + '"]'); if (!pane) return;
    const c = pane.cloneNode(true); c.classList.remove('hidden'); c.querySelectorAll('[id]').forEach(n => n.removeAttribute('id')); c.querySelectorAll('.dbot-journal-head').forEach(n => n.remove());   // the Summary keeps its six numbers, exactly like the Bot Builder
    const html = c.innerHTML; if (html === lastHtml && tab === lastTab) return;   // nothing new: leave the list (and your scroll position) alone
    const keep = tab === lastTab ? body.scrollTop : 0;
    body.replaceChildren(c); body.scrollTop = keep; lastHtml = html; lastTab = tab; applyWhats();
  }
  function apply() {
    const show = want && onPage; board.classList.toggle('hidden', !show); if (btn) btn.setAttribute('aria-expanded', String(show));
    const main = document.querySelector('.main-area'); if (main) board.style.left = main.getBoundingClientRect().left + 'px';
    // open FULL: from just under the top bars down to the top of the Run bar
    const topH = (document.querySelector('.topbar')?.offsetHeight || 0) + (document.querySelector('.workspace-switcher')?.offsetHeight || 0), dockEl = document.getElementById('botDock');
    const wsEl = document.querySelector('.workspace-switcher'), tabsBottom = wsEl ? Math.max(0, Math.round(wsEl.getBoundingClientRect().bottom)) : topH;   // touches the tabs even when the page behind is scrolled
    board.style.top = tabsBottom + 'px'; board.style.bottom = ((dockEl && !dockEl.classList.contains('hidden')) ? dockEl.offsetHeight : 0) + 'px';
    const dk = document.getElementById('botDock'), dockOn = Boolean(dk && !dk.classList.contains('hidden'));
    handle.classList.toggle('hidden', !(onPage && dockOn && !show)); handle.setAttribute('aria-expanded', String(show));
    handle.style.left = (main ? main.getBoundingClientRect().left : 0) + 'px'; handle.style.bottom = (dockOn ? dk.offsetHeight : 0) + 'px';
    document.body.classList.toggle('has-board-handle', !handle.classList.contains('hidden'));
    clearInterval(timer); if (show) { lastHtml = ''; paint(); timer = setInterval(paint, 500); }
  }
  board.querySelector('.run-board-tabs').addEventListener('click', e => { const b = e.target.closest('button[data-t]'); if (!b) return; tab = b.dataset.t; board.querySelectorAll('.run-board-tabs button').forEach(x => x.classList.toggle('active', x === b)); paint(); });
  board.querySelector('.run-board-x').addEventListener('click', () => { want = false; apply(); });
  if (btn) btn.addEventListener('click', () => { want = !want; apply(); });
  handle.addEventListener('click', () => { want = true; apply(); });
  board.querySelector('.run-board-reset').addEventListener('click', () => { const r = src.querySelector('.dbot-run-reset'); if (r) r.click(); lastHtml = ''; paint(); });
  try { new MutationObserver(apply).observe(dock, { attributes: true, attributeFilter: ['class'], subtree: true }); } catch (_) {}
  window.addEventListener('resize', apply);
  let sRaf = 0; window.addEventListener('scroll', () => { if (board.classList.contains('hidden') || sRaf) return; sRaf = requestAnimationFrame(() => { sRaf = 0; const w = document.querySelector('.workspace-switcher'); if (w) board.style.top = Math.max(0, Math.round(w.getBoundingClientRect().bottom)) + 'px'; }); }, { passive: true });
  window.ITC_RUNBOARD = { open(t) { if (t) { tab = t; board.querySelectorAll('.run-board-tabs button').forEach(x => x.classList.toggle('active', x.dataset.t === tab)); } want = true; apply(); }, close() { want = false; apply(); }, sync(show) { onPage = Boolean(show); apply(); } };
})();

// Small call-log style icon next to WORKSPACE: opens the social links list in the side menu.
document.addEventListener('click', (e) => {
  if (!e.target.closest?.('#communityQuick')) return;
  const toggle = document.getElementById('socialToggle'), list = document.getElementById('socialList'), menu = document.getElementById('socialMenu');
  if (!toggle || !list || !menu || menu.hidden) return;
  if (list.hidden) toggle.click();
  setTimeout(() => menu.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60);
});

document.addEventListener('click', (e) => { if (e.target.closest?.('#tvMenuBtn')) document.getElementById('menuToggle')?.click(); });

// Trading View: size the chart to exactly the space under the top bar and swipe tabs.
(function () {
  function fitTv() {
    const f = document.getElementById('tvDerivFrame'); if (!f) return;
    if (!document.body.classList.contains('on-tv')) { f.style.removeProperty('height'); return; }
    const top = (document.querySelector('.topbar')?.offsetHeight || 0) + (document.querySelector('.workspace-switcher')?.offsetHeight || 0);
    const dock = document.body.classList.contains('has-dock') ? (document.getElementById('botDock')?.offsetHeight || 0) : 0;
    f.style.setProperty('height', Math.max(300, window.innerHeight - top - dock) + 'px', 'important');
  }
  window.addEventListener('resize', fitTv); window.addEventListener('orientationchange', () => setTimeout(fitTv, 200));
  window.addEventListener('itc:page-shown', () => setTimeout(fitTv, 30));
  setTimeout(fitTv, 300);
})();


// Run bar status box ("Bot is not running" / "Bot is running"), mirroring the Bot Builder's one.
(() => {
  const box = document.getElementById('dockStatusBox'), txt = document.getElementById('dockStatus'), src = document.getElementById('dbotStatus'), dbot = document.getElementById('dbot');
  if (!box || !txt) return;
  const sync = () => {
    const running = document.body.classList.contains('bot-is-running') || Boolean(dbot && dbot.classList.contains('is-running'));
    const paused = Boolean(document.querySelector('#dockPause.is-paused'));
    txt.textContent = running ? (paused ? 'Bot is paused' : (src && /running/i.test(src.textContent) && !/not/i.test(src.textContent) ? src.textContent : 'Bot is running')) : (src && src.textContent.trim() ? src.textContent : 'Bot is not running');
    box.classList.toggle('is-running', running && !paused);
  };
  const watch = (el, opts) => { if (el) try { new MutationObserver(sync).observe(el, opts); } catch (_) {} };
  watch(src, { childList: true, characterData: true, subtree: true }); watch(dbot, { attributes: true, attributeFilter: ['class'] });
  watch(document.body, { attributes: true, attributeFilter: ['class'] }); watch(document.getElementById('dockPause'), { attributes: true, attributeFilter: ['class'] });
  window.addEventListener('itc:run-state', sync); sync();
})();
