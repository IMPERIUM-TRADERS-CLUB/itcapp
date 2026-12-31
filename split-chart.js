// ITC EA split view (PC / laptop only): a second live candle chart beside the main one, with its own market and timeframe.
// View only: the bot, the signals and the drawings stay on the main chart.
(function () {
  'use strict';
  const page = document.getElementById('page-sniper'); if (!page) return;
  const TF = [['1m', 60], ['5m', 300], ['15m', 900], ['30m', 1800], ['1H', 3600], ['4H', 14400], ['1D', 86400]];
  let box = null, ws = null, candles = [], pair = 'BTC', tf = 3600, retry = 0, ro = null;
  const api = () => window.ITC_EA_API;

  function draw() {
    if (!box) return;
    const cv = box.querySelector('canvas'), W = cv.clientWidth, H = cv.clientHeight, dpr = window.devicePixelRatio || 1; if (!W || !H) return;
    cv.width = W * dpr; cv.height = H * dpr; const c = cv.getContext('2d'); c.scale(dpr, dpr);
    const dark = document.documentElement.dataset.theme !== 'light';
    c.fillStyle = dark ? '#131722' : '#ffffff'; c.fillRect(0, 0, W, H);
    const msg = box.querySelector('.sp-msg'); if (!candles.length) { msg.hidden = false; return; } msg.hidden = true;
    const axis = 68, pw = W - axis, n = Math.min(candles.length, Math.max(20, Math.floor(pw / 8))), list = candles.slice(-n);
    let lo = Math.min(...list.map(k => k.l)), hi = Math.max(...list.map(k => k.h)); const pad = (hi - lo) * .08 || 1; lo -= pad; hi += pad;
    const Y = p => 8 + (hi - p) / (hi - lo) * (H - 28), bw = pw / n, dec = api().PAIRS[pair].dec;
    c.font = '11px system-ui'; c.textBaseline = 'middle';
    for (let i = 0; i <= 5; i++) { const p = lo + (hi - lo) * i / 5, y = Y(p); c.strokeStyle = dark ? '#ffffff12' : '#0000000f'; c.beginPath(); c.moveTo(0, y); c.lineTo(pw, y); c.stroke(); c.fillStyle = dark ? '#9aa4b2' : '#5b6472'; c.fillText(p.toFixed(dec), pw + 6, y); }
    list.forEach((k, i) => { const x = i * bw + bw / 2, up = k.c >= k.o; c.strokeStyle = c.fillStyle = up ? '#26a69a' : '#ef5350'; c.beginPath(); c.moveTo(x, Y(k.h)); c.lineTo(x, Y(k.l)); c.stroke(); c.fillRect(x - bw * .35, Math.min(Y(k.o), Y(k.c)), bw * .7, Math.max(1, Math.abs(Y(k.o) - Y(k.c)))); });
    const last = list[list.length - 1], y = Y(last.c), col = last.c >= last.o ? '#26a69a' : '#ef5350';
    c.setLineDash([4, 4]); c.strokeStyle = col; c.beginPath(); c.moveTo(0, y); c.lineTo(pw, y); c.stroke(); c.setLineDash([]);
    c.fillStyle = col; c.fillRect(pw, y - 10, axis, 20); c.fillStyle = '#fff'; c.fillText(last.c.toFixed(dec), pw + 6, y);
  }

  function stop() { clearTimeout(retry); if (ws) { ws.onclose = ws.onmessage = null; try { ws.close(); } catch (_) {} ws = null; } }
  function load() {
    stop(); candles = []; draw(); if (!box || !api()) return;
    const A = api(); ws = new WebSocket(A.WS_URL);
    ws.onopen = () => ws.send(JSON.stringify({ ticks_history: A.PAIRS[pair].sym, adjust_start_time: 1, count: 300, end: 'latest', style: 'candles', granularity: tf, subscribe: 1 }));
    ws.onmessage = ev => {
      let m; try { m = JSON.parse(ev.data); } catch (_) { return; }
      if (m.candles) candles = A.mapC(m.candles);
      else if (m.ohlc) { const o = m.ohlc, k = { t: Number(o.open_time), o: +o.open, h: +o.high, l: +o.low, c: +o.close }; if (candles.length && candles[candles.length - 1].t === k.t) candles[candles.length - 1] = k; else candles.push(k); if (candles.length > 500) candles.shift(); }
      else return;
      draw();
    };
    ws.onclose = () => { retry = setTimeout(load, 4000); };
  }

  function open() {
    const A = api(), wrap = page.querySelector('.sn-wrap'); if (!A || !wrap || box) return;
    const grid = document.createElement('div'); grid.className = 'sp-grid'; wrap.parentNode.insertBefore(grid, wrap); grid.appendChild(wrap);
    box = document.createElement('div'); box.className = 'sp-pane';
    box.innerHTML = '<div class="sp-top"><select class="sp-mkt" aria-label="Second chart market">' + Object.keys(A.PAIRS).map(k => '<option value="' + k + '">' + A.PAIRS[k].name + '</option>').join('') + '</select><select class="sp-tf" aria-label="Second chart timeframe">' + TF.map(t => '<option value="' + t[1] + '">' + t[0] + '</option>').join('') + '</select><button type="button" class="sp-x" aria-label="Close split view">✕</button></div><div class="sp-body"><canvas></canvas><span class="sp-msg">Loading the chart…</span></div>';
    grid.appendChild(box);
    const m = box.querySelector('.sp-mkt'), t = box.querySelector('.sp-tf'); m.value = pair; t.value = String(tf);
    m.addEventListener('change', () => { pair = m.value; load(); }); t.addEventListener('change', () => { tf = Number(t.value); load(); });
    box.querySelector('.sp-x').addEventListener('click', close);
    if (window.ResizeObserver) { ro = new ResizeObserver(draw); ro.observe(box.querySelector('.sp-body')); }
    mark(true); load();
  }
  function close() {
    if (!box) return; stop(); if (ro) ro.disconnect();
    const grid = box.parentNode, wrap = grid.querySelector('.sn-wrap'); grid.parentNode.insertBefore(wrap, grid); grid.remove(); box = null; mark(false);
  }
  const mark = on => { const b = document.getElementById('snBtnSplit'); if (b) { b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); } };

  function addButton() {
    const tools = document.getElementById('snSide'); if (!tools || document.getElementById('snBtnSplit')) return;
    const b = document.createElement('button'); b.type = 'button'; b.id = 'snBtnSplit'; b.title = 'Split the window: two charts'; b.setAttribute('aria-label', b.title); b.setAttribute('aria-pressed', 'false'); b.textContent = '◫';
    b.addEventListener('click', () => (box ? close() : open())); tools.appendChild(b);
  }
  addButton(); new MutationObserver(addButton).observe(page, { childList: true, subtree: true });
  new MutationObserver(draw).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  window.matchMedia('(max-width:899px)').addEventListener('change', e => { if (e.matches) close(); });
})();
