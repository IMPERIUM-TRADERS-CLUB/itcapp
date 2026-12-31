// ITC floating Digit Circles window for the Bot Builder.
// A "Digit Circles" button in the Blocks toolbox opens a small window you can drag anywhere. It shows the 0-9 circles (same colours as the Digit Circles page)
// and has a market picker. The market you pick here is the market the Bot Builder trades (it sets the Bot Builder's own market box).
(function () {
  'use strict';
  const page = document.getElementById('page-botbuilder'); if (!page) return;
  const KEY = 'itc_digit_win';
  // Up to two windows. wins[0] is always the BOT window: its market is the market the Bot Builder trades.
  // A second window is for viewing only. If the bot window is closed, the second one becomes the bot window.
  const MAX = 2;
  let wins = [], timer = 0;

  const mainSel = () => document.getElementById('marketSelect');          // the market the Bot Builder trades
  const feedSel = () => document.getElementById('analysisMarketSelect');   // list of markets + where the tick history comes from
  const saved = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (_) { return {}; } };
  const save = o => { try { localStorage.setItem(KEY, JSON.stringify(Object.assign(saved(), o))); } catch (_) {} };
  const has = (sel, v) => !!sel && [...sel.options].some(o => o.value === v);
  const isMain = w => wins[0] === w;
  const anSel = () => document.getElementById('analysisTickWindow');
  function shareTicks(n) {   // the Analysis Tool and every window count the same number of ticks
    const a = anSel(); if (!a) return;
    if (![...a.options].some(o => Number(o.value) === n)) a.add(new Option('Last ' + n.toLocaleString('en-US') + ' ticks', String(n)));
    if (Number(a.value) !== n) { a.value = String(n); a.dispatchEvent(new Event('change', { bubbles: true })); }
  }

  function build() {
    const el = document.createElement('div');
    el.className = 'itc-dwin'; el.setAttribute('role', 'dialog');
    el.innerHTML =
      '<div class="dw-bar"><span class="dw-grip" aria-hidden="true">⠿</span><b>Digits <em class="dw-role"></em></b><span class="dw-now" aria-label="Current digit">–</span>' +
      '<button type="button" class="dw-dup"></button><button type="button" class="dw-big" aria-label="Make bigger or smaller">⤢</button><button type="button" class="dw-x" aria-label="Close this window">✕</button></div>' +
      '<div class="dw-body"><div class="dw-picks"><label class="dw-mkt"><span>Market</span><select class="dw-market" aria-label="Market"></select></label>' +
      '<label class="dw-mkt dw-count"><span>Ticks</span><select class="dw-ticks" aria-label="Number of ticks">' + [20, 50, 100, 500, 1000, 2000, 5000].map(n => '<option value="' + n + '">' + n.toLocaleString('en-US') + ' ticks</option>').join('') + '</select></label>' +
      '<label class="dw-mkt dw-digit"><span>Digit</span><select class="dw-pick" aria-label="Digit for the percentage bars">' + [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => '<option' + (n === 2 ? ' selected' : '') + '>' + n + '</option>').join('') + '</select></label></div>' +
      '<ol class="dw-circles">' + '<li><b><span></span><small></small></b></li>'.repeat(10) + '</ol>' +
      '<div class="dw-streak" aria-label="Last digits, newest on the right"></div>' +
      '<div class="dw-bars">' + '<div class="dw-split"><p><span></span><span></span></p><i><b></b><u></u><s></s></i></div>'.repeat(3) + '</div>' +
      '<p class="dw-foot">Waiting for ticks…</p></div><span class="dw-size" aria-label="Drag to resize"></span>';
    document.body.appendChild(el);
    const w = { el, market: '', drag: null };
    el.querySelectorAll('.dw-circles li').forEach((li, d) => { li.querySelector('span').textContent = d; });
    el.querySelector('.dw-x').addEventListener('click', () => closeOne(w));
    el.querySelector('.dw-dup').addEventListener('click', duplicate);
    el.querySelector('.dw-big').addEventListener('click', () => size(w, el.offsetWidth > 360 ? 318 : 460));
    el.querySelector('.dw-market').addEventListener('change', e => setMarket(w, e.target.value));
    const ticks = el.querySelector('.dw-ticks');
    ticks.value = String((anSel() && Number(anSel().value)) || saved().ticks || 1000);
    ticks.addEventListener('change', () => { const n = Number(ticks.value); save({ ticks: n }); shareTicks(n); wins.forEach(o => { o.el.querySelector('.dw-ticks').value = String(n); }); paint(); });
    el.querySelector('.dw-pick').addEventListener('change', e => { paint(); e.target.closest('.itc-dwin').querySelector('.dw-circles').dataset.pick = e.target.value; if (isMain(w)) window.dispatchEvent(new CustomEvent('itc:window-digit', { detail: Number(e.target.value) })); });
    el.querySelector('.dw-bars').addEventListener('click', e => {
      const lab = e.target.closest('p span'); if (!lab || !isMain(w)) return;
      const bar = lab.closest('.dw-split'), i = [...bar.parentElement.children].indexOf(bar), right = lab === bar.querySelectorAll('p span')[1];
      const map = [['overunder', 'over', 'under'], ['evenodd', 'even', 'odd'], ['matchesdiffers', 'matches', 'differs']][i];
      window.dispatchEvent(new CustomEvent('itc:window-side', { detail: [map[0], right ? map[2] : map[1]] }));
      w.el.querySelectorAll('.dw-split p span').forEach(x => x.classList.toggle('chosen', x === lab));
    });
    el.addEventListener('pointerdown', () => { wins.forEach(o => { o.el.style.zIndex = o === w ? 9001 : 9000; }); });

    const bar = el.querySelector('.dw-bar');
    bar.addEventListener('pointerdown', e => {
      if (e.target.closest('button')) return;
      w.drag = { dx: e.clientX - el.offsetLeft, dy: e.clientY - el.offsetTop };
      try { bar.setPointerCapture(e.pointerId); } catch (_) {}
      el.classList.add('is-dragging'); e.preventDefault();
    });
    bar.addEventListener('pointermove', e => { if (w.drag) place(w, e.clientX - w.drag.dx, e.clientY - w.drag.dy); });
    const drop = () => { if (!w.drag) return; w.drag = null; el.classList.remove('is-dragging'); if (isMain(w)) save({ x: el.offsetLeft, y: el.offsetTop }); };
    bar.addEventListener('pointerup', drop); bar.addEventListener('pointercancel', drop);

    const grip = el.querySelector('.dw-size');
    grip.addEventListener('pointerdown', e => {
      e.preventDefault(); const x0 = e.clientX, w0 = el.offsetWidth;
      try { grip.setPointerCapture(e.pointerId); } catch (_) {}
      const move = v => size(w, w0 + v.clientX - x0);
      const up = () => { grip.removeEventListener('pointermove', move); grip.removeEventListener('pointerup', up); grip.removeEventListener('pointercancel', up); };
      grip.addEventListener('pointermove', move); grip.addEventListener('pointerup', up); grip.addEventListener('pointercancel', up);
    });
    return w;
  }

  // expand or shrink: everything inside scales with the width
  function size(w, px) {
    const v = Math.round(Math.max(250, Math.min(px, 560, window.innerWidth - 8)));
    w.el.style.width = v + 'px'; w.el.style.setProperty('--dw', v + 'px');
    place(w, w.el.offsetLeft, w.el.offsetTop); paint();
  }
  function place(w, x, y) {
    const wd = w.el.offsetWidth || 300;
    w.el.style.left = Math.min(Math.max(4, x), Math.max(4, window.innerWidth - wd - 4)) + 'px';
    w.el.style.top = Math.min(Math.max(4, y), Math.max(4, window.innerHeight - 48)) + 'px';
  }

  // only the bot window changes what the bot trades
  function setMarket(w, name) {
    if (!name) return;
    w.market = name;
    if (isMain(w)) {
      const ms = mainSel();
      if (has(ms, name)) { ms.value = name; ms.dispatchEvent(new Event('change', { bubbles: true })); }
      if (window.ITC_SHOW) window.ITC_SHOW(name);
    }
    paint();
  }

  // names, lock and badge follow each window's position in the list
  function roles() {
    wins.forEach((w, i) => {
      w.el.id = i ? 'itcDigitWin2' : 'itcDigitWin';
      w.el.setAttribute('aria-label', i ? 'Digit circles, view only' : 'Digit circles, linked to the bot');
      w.el.classList.toggle('is-bot', !i);
      w.el.querySelector('.dw-role').textContent = i ? 'View' : 'Bot';
      const d = w.el.querySelector('.dw-dup'), locked = wins.length >= MAX;
      d.textContent = locked ? '🔒' : '⧉'; d.disabled = locked;
      d.title = locked ? 'Only 2 windows allowed' : 'Duplicate this window'; d.setAttribute('aria-label', d.title);
    });
  }

  function paintOne(w) {
    const md = window.ITC_MARKET_DATA, dw = w.el.querySelector('.dw-market'), foot = w.el.querySelector('.dw-foot'), src = feedSel() || mainSel();
    if (src && dw.options.length !== src.options.length) dw.innerHTML = src.innerHTML;
    if (isMain(w)) w.market = (mainSel() && mainSel().value) || w.market || (src && src.value) || '';
    else if (!w.market) w.market = (src && src.value) || '';
    if (w.market && dw.value !== w.market && has(dw, w.market)) dw.value = w.market;
    const lis = [...w.el.querySelectorAll('.dw-circles li')], now = w.el.querySelector('.dw-now');
    if (!md || !w.market) { foot.textContent = 'Waiting for ticks…'; return; }
    const n = Number(w.el.querySelector('.dw-ticks').value) || 1000;
    if (md.deepen) md.deepen(w.market, n);
    let ticks = []; try { ticks = md.getTicks(w.market, n) || []; } catch (_) {}
    const counts = Array(10).fill(0); ticks.forEach(t => counts[t.digit]++);
    const total = ticks.length, last = total ? ticks[total - 1].digit : -1;
    // exactly the Analysis Tool's colour rule: most = green, 2nd = blue, least = red, 2nd least = yellow; equal counts share a colour
    const ranked = [...counts].sort((x, y) => y - x), top = ranked[0], second = ranked.find(v => v < top), bottom = ranked[9], second2 = [...ranked].reverse().find(v => v > bottom);
    const colour = {}; if (total) counts.forEach((c, d) => { colour[d] = c === top ? 'green' : (second !== undefined && c === second) ? 'blue' : (c === bottom && bottom !== top) ? 'red' : (second2 !== undefined && c === second2) ? 'yellow' : ''; });
    lis.forEach((li, d) => {
      const cls = (colour[d] || '') + (d === last ? ' now' : '');
      if (li.className !== cls) li.className = cls;
      const s = li.querySelector('small'), t = total ? (counts[d] / total * 100).toFixed(1) + '%' : '';
      if (s.textContent !== t) s.textContent = t;
    });
    // digit streak (one line, newest on the right) in the circles' colours
    const streak = w.el.querySelector('.dw-streak'), html = ticks.slice(-14).map(t => '<span class="' + (colour[t.digit] || '') + '">' + t.digit + '</span>').join('');
    if (streak.dataset.v !== html) { streak.dataset.v = html; streak.innerHTML = html; }
    // three bars out of 100: Over / Under the picked digit, Even / Odd, Matches / Differs
    const pick = Number(w.el.querySelector('.dw-pick').value), pc = v => total ? v / total * 100 : 0;
    const over = counts.reduce((a, c, d) => a + (d > pick ? c : 0), 0), under = counts.reduce((a, c, d) => a + (d < pick ? c : 0), 0), even = counts[0] + counts[2] + counts[4] + counts[6] + counts[8];
    [['Over ' + pick, pc(over), 'Under ' + pick, pc(under)], ['Even', pc(even), 'Odd', pc(total - even)], ['Matches ' + pick, pc(counts[pick]), 'Differs ' + pick, pc(total - counts[pick])]].forEach((r, i) => {
      const bar = w.el.querySelectorAll('.dw-split')[i], lab = bar.querySelectorAll('p span');
      const left = r[0] + '  ' + r[1].toFixed(1) + '%', right = r[3].toFixed(1) + '%  ' + r[2];
      if (lab[0].textContent !== left) lab[0].textContent = left;
      if (lab[1].textContent !== right) lab[1].textContent = right;
      bar.querySelector('b').style.width = r[1] + '%'; bar.querySelector('s').style.width = r[3] + '%';
    });
    const nt = last < 0 ? '–' : String(last), nc = 'dw-now ' + (colour[last] || '');
    if (now.textContent !== nt) now.textContent = nt;
    if (now.className !== nc) now.className = nc;
    const msg = !total ? 'Waiting for ticks…' : (total < n ? 'Loading ' + total + ' of ' + n : 'Last ' + total + ' ticks') + (isMain(w) ? ' · the bot trades this market' : ' · view only, the bot ignores it');
    if (foot.textContent !== msg) foot.textContent = msg;
  }
  function paint() {
    const a = anSel();
    if (a) wins.forEach(w => { const t = w.el.querySelector('.dw-ticks'); if (t.value !== a.value && [...t.options].some(o => o.value === a.value)) t.value = a.value; });
    wins.forEach(paintOne);
  }
  // repaint the moment a tick arrives, at the same time as the Analysis Tool
  let hooked = false, frame = 0;
  function hook() { const md = window.ITC_MARKET_DATA; if (hooked || !md || !md.onTick) return; hooked = true; md.onTick(() => { if (wins.length && !frame) frame = requestAnimationFrame(() => { frame = 0; paint(); }); }); }
  // the digit you enter on the bot is picked in the Bot window
  window.addEventListener('itc:bot-digit', e => { if (!wins.length || !Number.isInteger(e.detail)) return; wins[0].el.querySelector('.dw-pick').value = String(e.detail); paint(); });

  function open() {
    if (wins.length) return;
    hook();
    const w = build(); wins = [w]; roles();
    if (Number.isInteger(window.ITC_BOT_DIGIT)) w.el.querySelector('.dw-pick').value = String(window.ITC_BOT_DIGIT);
    shareTicks(Number(w.el.querySelector('.dw-ticks').value));
    const s = saved();
    const x = Number.isFinite(s.x) ? s.x : Math.max(8, window.innerWidth - (w.el.offsetWidth || 300) - 12);
    place(w, x, Number.isFinite(s.y) ? s.y : 120);
    paint(); clearInterval(timer); timer = setInterval(paint, 250);
    setBtn(true);
  }
  function duplicate() {
    if (wins.length >= MAX || !wins.length) return;
    const a = wins[0], b = build();
    b.market = a.market; b.el.querySelector('.dw-pick').value = a.el.querySelector('.dw-pick').value; b.el.querySelector('.dw-ticks').value = a.el.querySelector('.dw-ticks').value;
    wins.push(b); roles();
    size(a, Math.min(a.el.offsetWidth, 290)); size(b, a.el.offsetWidth);
    place(a, a.el.offsetLeft, 6);
    place(b, a.el.offsetLeft, Math.min(a.el.offsetTop + a.el.offsetHeight + 8, window.innerHeight - b.el.offsetHeight - 6));
    paint();
  }
  function closeOne(w) {
    const wasMain = isMain(w);
    wins = wins.filter(o => o !== w); w.el.remove();
    if (!wins.length) { clearInterval(timer); setBtn(false); return; }
    roles();
    if (wasMain) setMarket(wins[0], wins[0].market);   // the second window is now the bot window
    paint();
  }
  function close() { wins.slice().reverse().forEach(w => { wins = wins.filter(o => o !== w); w.el.remove(); }); clearInterval(timer); setBtn(false); }
  function toggle() { wins.length ? close() : open(); }
  window.addEventListener('resize', () => wins.forEach(w => place(w, w.el.offsetLeft, w.el.offsetTop)));
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && wins.length) closeOne(wins[wins.length - 1]); });

  // The button lives in the toolbox (the side menu with the block categories). Blockly builds that panel itself, a moment after the page loads,
  // so it is added as soon as the panel exists. A small icon on the toolbar does the same when the block menu is hidden.
  const ICON = '<svg class="dbot-ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="7" cy="8" r="3"/><circle cx="17" cy="8" r="3"/><circle cx="7" cy="17" r="3"/><circle cx="17" cy="17" r="3"/></svg>';
  function addToolboxButton() {
    const tb = document.querySelector('#page-botbuilder .blocklyToolboxDiv');
    if (!tb || tb.querySelector('.dw-toolbox-btn')) return;
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'dw-toolbox-btn'; b.setAttribute('aria-label', 'Open the floating digit circles'); b.setAttribute('aria-pressed', String(wins.length > 0));
    b.innerHTML = ICON + '<span>Digit Circles</span>';
    b.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); toggle(); });
    ['mousedown', 'pointerdown', 'touchstart'].forEach(ev => b.addEventListener(ev, x => x.stopPropagation(), { passive: true }));
    tb.appendChild(b);
  }
  function addToolbarButton() {
    const bar = document.querySelector('#page-botbuilder .dbot-tools');
    if (!bar || document.getElementById('dbotDigits')) return;
    const b = document.createElement('button');
    b.type = 'button'; b.id = 'dbotDigits'; b.className = 'dbot-tool dbot-digits-btn'; b.title = 'Digit circles (floating window)'; b.setAttribute('aria-label', 'Open the floating digit circles'); b.setAttribute('aria-pressed', 'false');
    b.innerHTML = ICON;
    const menu = document.getElementById('dbotMenu'); if (menu && menu.parentNode) menu.parentNode.insertBefore(b, menu.nextSibling); else bar.prepend(b);
    b.addEventListener('click', toggle);
  }
  function setBtn(on) {
    const t = document.getElementById('dbotDigits'); if (t) { t.classList.toggle('is-on', on); t.setAttribute('aria-pressed', String(on)); }
    document.querySelectorAll('.dw-toolbox-btn').forEach(x => { x.classList.toggle('is-on', on); x.setAttribute('aria-pressed', String(on)); });
  }
  addToolbarButton(); addToolboxButton();
  new MutationObserver(addToolboxButton).observe(page, { childList: true, subtree: true });   // the toolbox appears (and is rebuilt) after Blockly loads
  window.ITC_DIGIT_PAINT = paint;
  window.ITC_DIGIT_WIN = { open, close, toggle, duplicate };
})();
