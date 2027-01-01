// ITC EA split view (PC / laptop only): a second live candle chart beside the main one, with its own market and timeframe.
// It shows the BUY / SELL indicator and the bot's open trades for its market, and has the same drawing tools.
(function () {
  'use strict';
  const page = document.getElementById('page-sniper'); if (!page) return;
  const TF = [['1m', 60], ['5m', 300], ['15m', 900], ['30m', 1800], ['1H', 3600], ['4H', 14400], ['1D', 86400]];
  let box = null, ws = null, candles = [], pair = 'BTC', tf = 3600, retry = 0, ro = null;
  const api = () => window.ITC_EA_API;
  let tool = 'cursor', color = '#2962ff', indicator = true, drag = null, geo = null, timer = 0;

  // the main chart's swing rule: straight lines joining swing highs / lows, SELL at a top, BUY at a bottom (closed candles only)
  function swings() {
    const B = candles, n = B.length; if (n < 30) return [];
    const k = (api().swk && api().swk()) || 1.5, atr = []; let run = 0; const tr = B.map((c, i) => i ? Math.max(c.h - c.l, Math.abs(c.h - B[i - 1].c), Math.abs(c.l - B[i - 1].c)) : c.h - c.l);
    for (let i = 0; i < n; i++) { run += tr[i]; if (i >= 14) run -= tr[i - 14]; atr[i] = run / Math.min(i + 1, 14); }
    const piv = []; let dir = 0, hi = B[0].h, hiI = 0, lo = B[0].l, loI = 0; const add = (type, i) => piv.push({ type, i, p: type === 'H' ? B[i].h : B[i].l });
    for (let i = 1; i <= n - 2; i++) {
      const c = B[i], thr = atr[i] * k; if (!(thr > 0)) continue;
      if (dir === 0) { if (c.h > hi) { hi = c.h; hiI = i; } if (c.l < lo) { lo = c.l; loI = i; } if (hiI < i && hi - c.l >= thr) { add('H', hiI); dir = -1; lo = c.l; loI = i; } else if (loI < i && c.h - lo >= thr) { add('L', loI); dir = 1; hi = c.h; hiI = i; } }
      else if (dir === 1) { if (c.h > hi) { hi = c.h; hiI = i; } else if (hi - c.l >= thr) { add('H', hiI); dir = -1; lo = c.l; loI = i; } }
      else { if (c.l < lo) { lo = c.l; loI = i; } else if (c.h - lo >= thr) { add('L', loI); dir = 1; hi = c.h; hiI = i; } }
    }
    return piv;
  }
  const idx = t => { const n = candles.length; if (t >= candles[n - 1].t) return n - 1 + (t - candles[n - 1].t) / tf; if (t <= candles[0].t) return (t - candles[0].t) / tf; let a = 0, b = n - 1; while (b - a > 1) { const m = (a + b) >> 1; if (candles[m].t <= t) a = m; else b = m; } return a + (t - candles[a].t) / ((candles[b].t - candles[a].t) || 1); };
  const X = t => (idx(t) - geo.start + .5) * geo.bw, Yp = p => 8 + (geo.hi - p) / (geo.hi - geo.lo) * (geo.H - 28);
  const point = l => { const i = l.x / geo.bw - .5 + geo.start, n = candles.length, a = Math.max(0, Math.min(n - 2, Math.floor(i))); const t = i >= n - 1 ? candles[n - 1].t + (i - n + 1) * tf : i <= 0 ? candles[0].t + i * tf : candles[a].t + (i - a) * (candles[a + 1].t - candles[a].t); return { t, p: geo.hi - (l.y - 8) / (geo.H - 28) * (geo.hi - geo.lo) }; };
  const drawings = () => (window.ITC_DRAW ? window.ITC_DRAW.read(pair) : []);
  const changed = () => window.dispatchEvent(new CustomEvent('itc:drawings', { detail: pair }));
  const segDist = (p, a, b) => { const dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy; let u = L ? ((p.x - a.x) * dx + (p.y - a.y) * dy) / L : 0; u = Math.max(0, Math.min(1, u)); return Math.hypot(p.x - a.x - u * dx, p.y - a.y - u * dy); };
  const hit = list => l => { for (let i = list.length - 1; i >= 0; i--) { const d = list[i]; if (d.k === 'pen') continue; if (d.k === 'h') { if (Math.abs(Yp(d.p !== undefined ? d.p : d.a.p) - l.y) < 12) return d.id; continue; } if (d.k === 'v') { if (Math.abs(X(d.t) - l.x) < 12) return d.id; continue; } if (d.k === 'text') { if (Math.abs(Yp(d.a.p) - l.y) < 14 && l.x >= X(d.a.t) - 8 && l.x <= X(d.a.t) + 8 + d.s.length * 8) return d.id; continue; } const a = { x: X(d.a.t), y: Yp(d.a.p) }, b = { x: X(d.b.t), y: Yp(d.b.p) }; if (d.k === 'tl' || d.k === 'ray' || d.k === 'arrow') { if (segDist(l, a, b) < 12) return d.id; } else if (l.x >= Math.min(a.x, b.x) - 8 && l.x <= Math.max(a.x, b.x) + 8 && l.y >= Math.min(a.y, b.y) - 8 && l.y <= Math.max(a.y, b.y) + 8) return d.id; } return null; };

  function shape(c, d, pw) {
    c.strokeStyle = d.c || '#2962ff'; c.fillStyle = d.c || '#2962ff'; c.lineWidth = 2; c.lineCap = c.lineJoin = 'round';
    if (d.k === 'pen') { c.beginPath(); d.pts.forEach((q, i) => (i ? c.lineTo(X(q.t), Yp(q.p)) : c.moveTo(X(q.t), Yp(q.p)))); c.stroke(); return; }
    if (d.k === 'h') { const y = Yp(d.p !== undefined ? d.p : d.a.p); c.beginPath(); c.moveTo(0, y); c.lineTo(pw, y); c.stroke(); return; }
    if (d.k === 'v') { c.beginPath(); c.moveTo(X(d.t), 0); c.lineTo(X(d.t), geo.H); c.stroke(); return; }
    if (d.k === 'text') { c.font = '700 12px system-ui'; c.fillText(d.s, X(d.a.t), Yp(d.a.p) + 4); return; }
    const x1 = X(d.a.t), y1 = Yp(d.a.p), x2 = X(d.b.t), y2 = Yp(d.b.p);
    if (d.k === 'tl' || d.k === 'arrow' || d.k === 'ray' || d.k === 'measure') { const k = d.k === 'ray' ? 200 : 1; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x1 + (x2 - x1) * k, y1 + (y2 - y1) * k); c.stroke(); if (d.k === 'measure') { c.font = '800 11px system-ui'; const diff = d.b.p - d.a.p; c.fillText((diff >= 0 ? '+' : '') + diff.toFixed(2) + ' (' + (diff / d.a.p * 100).toFixed(2) + '%)', x2 + 6, y2); } }
    else if (d.k === 'rect') c.strokeRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
    else [0, .236, .382, .5, .618, .786, 1].forEach(f => { const y = y1 + (y2 - y1) * f; c.beginPath(); c.moveTo(Math.min(x1, x2), y); c.lineTo(Math.max(x1, x2), y); c.stroke(); });
  }
  function overlay(c, pw, start, bw, dec) {
    c.save(); c.beginPath(); c.rect(0, 0, pw, geo.H); c.clip();
    if (indicator) {
      const piv = swings(), x = i => (i - start + .5) * bw;
      c.strokeStyle = '#7b8494'; c.lineWidth = 1.5; c.beginPath(); piv.forEach((q, i) => (i ? c.lineTo(x(q.i), Yp(q.p)) : c.moveTo(x(q.i), Yp(q.p)))); c.stroke();
      c.font = '800 9px system-ui'; c.textAlign = 'center';
      piv.forEach(q => { if (q.i < start - 1) return; const buy = q.type === 'L', y = Yp(q.p) + (buy ? 14 : -14); c.fillStyle = buy ? '#22c55e' : '#ef4444'; c.fillRect(x(q.i) - 15, y - 8, 30, 16); c.fillStyle = '#fff'; c.fillText(buy ? 'BUY' : 'SELL', x(q.i), y); });
      c.textAlign = 'left';
    }
    drawings().forEach(d => shape(c, d, pw));
    if (drag && drag.shape) shape(c, drag.shape, pw);
    // the bot's open trades on this market: entry, take profit and stop loss
    ((api().bot && api().bot.pos) || []).filter(p => p.pair === pair).forEach(p => {
      [[p.entry, '#2962ff', String(p.side || '').toUpperCase() + ' ' + (p.lot || '') + '  ' + (p.pnl >= 0 ? '+' : '') + Number(p.pnl || 0).toFixed(2)], [p.tp, '#22c55e', 'TP'], [p.sl, '#ef4444', 'SL']].forEach(r => {
        if (!Number.isFinite(r[0])) return; const y = Yp(r[0]); c.strokeStyle = c.fillStyle = r[1]; c.lineWidth = 1.3; c.setLineDash([5, 4]); c.beginPath(); c.moveTo(0, y); c.lineTo(pw, y); c.stroke(); c.setLineDash([]); c.font = '700 10px system-ui'; c.fillText(r[2], 6, y - 6); });
    });
    c.restore();
  }

  function bindDrawing(cv) {
    const at = e => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    cv.addEventListener('pointerdown', e => {
      if (tool === 'cursor' || !geo || !window.ITC_DRAW) return; e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (_) {}
      const l = at(e), p = point(l);
      if (tool === 'erase') { drag = { list: drawings() }; drag.list = window.ITC_DRAW.erase(drag.list, l, q => ({ x: X(q.t), y: Yp(q.p) }), 13, hit(drag.list)); return; }
      drag = { p, shape: tool === 'pen' ? { k: 'pen', c: color, pts: [p] } : { k: tool, c: color, a: p, b: p } };
    });
    cv.addEventListener('pointermove', e => {
      if (!drag) return; const l = at(e), p = point(l);
      if (drag.list) drag.list = window.ITC_DRAW.erase(drag.list, l, q => ({ x: X(q.t), y: Yp(q.p) }), 13, hit(drag.list));
      else if (drag.shape.k === 'pen') drag.shape.pts.push(p); else drag.shape.b = p;
      if (drag.list) { const keep = drag; drag = null; const real = window.ITC_DRAW.read; window.ITC_DRAW.read = () => keep.list; draw(); window.ITC_DRAW.read = real; drag = keep; } else draw();
    });
    const up = () => {
      if (!drag) return; const d = drag; drag = null;
      if (d.list) window.ITC_DRAW.save(pair, d.list);
      else { if (d.shape.k === 'h') d.shape = { k: 'h', c: d.shape.c, p: d.shape.b.p }; d.shape.id = Date.now() + Math.random(); window.ITC_DRAW.save(pair, drawings().concat(d.shape)); }
      changed(); draw();
    };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  }
  function bindTools() {
    const bar = box.querySelector('.sp-tools');
    bar.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.t) tool = b.dataset.t;
      else if (b.dataset.c) color = b.dataset.c;
      else if (b.dataset.a === 'ind') indicator = !indicator;
      else if (window.ITC_DRAW) { if (window.ITC_DRAW.step(pair, b.dataset.a === 'undo')) changed(); }
      marks(); draw();
    });
    marks();
  }
  function marks() {
    const bar = box.querySelector('.sp-tools');
    bar.querySelectorAll('[data-t]').forEach(b => b.classList.toggle('on', b.dataset.t === tool));
    bar.querySelectorAll('[data-c]').forEach(b => b.classList.toggle('on', b.dataset.c === color));
    bar.querySelector('[data-a="ind"]').classList.toggle('on', indicator);
    box.querySelector('canvas').style.touchAction = tool === 'cursor' ? 'auto' : 'none';
    box.querySelector('canvas').style.cursor = tool === 'cursor' ? 'default' : 'crosshair';
  }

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
    geo = { start: candles.length - n, bw, lo, hi, H };
    c.font = '11px system-ui'; c.textBaseline = 'middle';
    for (let i = 0; i <= 5; i++) { const p = lo + (hi - lo) * i / 5, y = Y(p); c.strokeStyle = dark ? '#ffffff12' : '#0000000f'; c.beginPath(); c.moveTo(0, y); c.lineTo(pw, y); c.stroke(); c.fillStyle = dark ? '#9aa4b2' : '#5b6472'; c.fillText(p.toFixed(dec), pw + 6, y); }
    list.forEach((k, i) => { const x = i * bw + bw / 2, up = k.c >= k.o; c.strokeStyle = c.fillStyle = up ? '#16a34a' : '#ef5350'; c.beginPath(); c.moveTo(x, Y(k.h)); c.lineTo(x, Y(k.l)); c.stroke(); c.fillRect(x - bw * .35, Math.min(Y(k.o), Y(k.c)), bw * .7, Math.max(1, Math.abs(Y(k.o) - Y(k.c)))); });
    overlay(c, pw, geo.start, bw, dec);
    const last = list[list.length - 1], y = Y(last.c), col = last.c >= last.o ? '#16a34a' : '#ef5350';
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
    box.innerHTML = '<div class="sp-top"><select class="sp-mkt" aria-label="Second chart market">' + Object.keys(A.PAIRS).map(k => '<option value="' + k + '">' + A.PAIRS[k].name + '</option>').join('') + '</select><select class="sp-tf" aria-label="Second chart timeframe">' + TF.map(t => '<option value="' + t[1] + '">' + t[0] + '</option>').join('') + '</select><button type="button" class="sp-x" aria-label="Close split view">✕</button></div><div class="sp-tools" role="toolbar" aria-label="Second chart tools">' +
      [['cursor', '↖', 'Cursor'], ['pen', '✏️', 'Pencil'], ['tl', '╱', 'Trend line'], ['h', '━', 'Horizontal line'], ['rect', '▭', 'Rectangle'], ['fib', '≣', 'Fib retracement'], ['erase', '⌫', 'Eraser']].map(t => '<button type="button" data-t="' + t[0] + '" title="' + t[2] + '" aria-label="' + t[2] + '">' + t[1] + '</button>').join('') +
      ['#2962ff', '#ef4444', '#16a34a', '#f59e0b'].map(c => '<button type="button" class="sp-dot" data-c="' + c + '" style="--pen:' + c + '" aria-label="Colour"></button>').join('') +
      '<button type="button" data-a="undo" title="Undo" aria-label="Undo">↶</button><button type="button" data-a="redo" title="Redo" aria-label="Redo">↷</button><button type="button" data-a="ind" title="BUY / SELL indicator">Indicator</button></div><div class="sp-body"><canvas></canvas><span class="sp-msg">Loading the chart…</span></div>';
    grid.appendChild(box);
    const m = box.querySelector('.sp-mkt'), t = box.querySelector('.sp-tf'); m.value = pair; t.value = String(tf);
    m.addEventListener('change', () => { pair = m.value; load(); }); t.addEventListener('change', () => { tf = Number(t.value); load(); });
    box.querySelector('.sp-x').addEventListener('click', close);
    if (window.ResizeObserver) { ro = new ResizeObserver(draw); ro.observe(box.querySelector('.sp-body')); }
    bindTools(); bindDrawing(box.querySelector('canvas')); timer = setInterval(draw, 1000);
    window.addEventListener('itc:drawings', draw);
    mark(true); load();
  }
  function close() {
    if (!box) return; stop(); clearInterval(timer); if (ro) ro.disconnect(); window.removeEventListener('itc:drawings', draw);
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
