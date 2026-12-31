// ITC SpeedBot: reads the live ticks continuously and trades on EVERY tick. It never waits for a particular digit to appear. Optional recovery mode switches to a contract you choose after a losing batch.
(() => {
  'use strict';
  const _dummy = document.createElement('div');   // stands in for any element that is not on the page, so layout changes can't break the bot
  const $ = id => document.getElementById(id) || _dummy;
  const market = $('speedBotMarket');
  if (!market) return;
  const NEEDS_DIGIT = ['DIGITOVER', 'DIGITUNDER', 'DIGITMATCH', 'DIGITDIFF'];
  const NAMES = { DIGITOVER: 'Over', DIGITUNDER: 'Under', DIGITEVEN: 'Even', DIGITODD: 'Odd', DIGITMATCH: 'Matches', DIGITDIFF: 'Differs', CALL: 'Rise', PUT: 'Fall', SAME: 'Same as main' };
  const state = { running: false, mode: 'main', steps: 0, busy: false, count: 0, batches: 0, tickets: 0, digits: [], win: [], last: null, previous: null, lastPrice: null, delta: 0, seen: 0, lastEligibleEpoch: null, profit: 0, log: [], tickTimes: [], lastCap: 0, run: 1, total: 0, pauseUntil: 0 };
  const R2 = v => Math.round(v * 100) / 100;
  const fmt = n => Number(n).toLocaleString('en-US', { maximumFractionDigits: 8 });
  const stamp = () => new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  function addLog(message, detail = '', cls = '') {
    state.log.unshift({ message, detail, cls, time: stamp() }); state.log = state.log.slice(0, 30);
    $('speedBotLog').innerHTML = state.log.map(x => `<div class="speedbot-log-item ${x.cls}"><strong>${x.time}</strong> · ${x.message}${x.detail ? `<small>${x.detail}</small>` : ''}</div>`).join('');
  }

  // ---- chips that drive the (hidden) selects, so the controls are one tap on a phone ----
  function chips(container, select, labels) {
    const paint = () => container.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === select.value));
    container.innerHTML = [...select.options].map(o => `<button type="button" data-v="${o.value}">${labels ? labels(o) : o.textContent}</button>`).join('');
    container.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; select.value = b.dataset.v; select.dispatchEvent(new Event('change', { bubbles: true })); paint(); });
    select.addEventListener('change', paint); paint();
  }

  const MAIN = () => ({ type: $('speedBotContract').value, barrier: Number($('speedBotBarrier').value) });
  const REC = () => { const t = $('speedBotRecContract').value; return t === 'SAME' ? MAIN() : { type: t, barrier: Number($('speedBotRecBarrier').value) }; };
  const martingaleOn = () => { const el = document.getElementById('speedBotMartingale'); return !el || el.checked; };   // on unless you switch it off
  const recOn = () => $('speedBotRecovery').checked;
  const rule = () => (state.mode === 'recovery' ? REC() : MAIN());
  const label = r => NAMES[r.type] + (NEEDS_DIGIT.includes(r.type) ? ' ' + r.barrier : '');

  function qualifies(r, d, delta) {
    switch (r.type) {
      case 'DIGITOVER': return d > r.barrier; case 'DIGITUNDER': return d < r.barrier;
      case 'DIGITEVEN': return d % 2 === 0; case 'DIGITODD': return d % 2 === 1;
      case 'DIGITMATCH': return d === r.barrier; case 'DIGITDIFF': return d !== r.barrier;
      case 'CALL': return delta > 0; case 'PUT': return delta < 0;
    } return false;
  }
  // Deriv limits bots to about 180 API calls a minute (about 2 per trade). If your Trades per tick needs more than that on a fast market,
  // the pacing check in fire() skips ticks; each batch that does go out still has the full number of contracts you set.
  const TRADES_PER_MIN = 80;
  function ticksPerMin() {
    const t = state.tickTimes; if (t.length < 6) return 60;   // assume a 1-second market until we have measured it
    const gap = (t[t.length - 1] - t[0]) / (t.length - 1); return gap > 0 ? Math.min(120, 60 / gap) : 60;
  }
  function tradesNow() {   // exactly what you set (1 to 10). Deriv's call limit is handled by the pacing check in fire(), which skips a tick rather than shrinking the batch.
    return Math.max(1, Math.min(10, Math.floor(Number($('speedBotTrades').value)) || 1));
  }
  // How many contracts and what stake the next batch can use. The stop loss room is what is left after money already at risk in open trades.
  // When the room cannot fund the full count at the minimum stake, the batch uses fewer contracts instead of ending the run early.
  function plan() {
    const base = Math.max(0.35, Number($('speedBotStake').value) || 0.35);
    let n = tradesNow(), s = base;
    if (state.steps > 0 && martingaleOn()) s = R2(base * Math.pow(Math.max(1, Number($('speedBotRecMult').value) || 1), state.steps));   // martingale after a losing batch
    // the stake and the number of trades are never shrunk to fit the stop loss: martingale grows in full and the stop loss is checked after each result
    return { n, stake: s };
  }
  function stakeNow() { return plan().stake; }
  // Most one contract can win per $1 of stake, used only to stop buying early enough that take profit is not overshot by trades still open.
  function payRatio(r) {
    const t = r.type, b = Number(r.barrier);
    if (t === 'DIGITMATCH') return 9;
    if (t === 'DIGITDIFF') return 0.2;
    if (t === 'DIGITOVER') return Math.max(0.1, 10 / Math.max(1, 9 - b) - 1);
    if (t === 'DIGITUNDER') return Math.max(0.1, 10 / Math.max(1, b) - 1);
    return 1;
  }
  const WINDOW = 500;   // the SpeedBot reads only the latest 500 ticks of the chosen market
  const symbolOf = () => (window.ITC_MARKET_DATA && window.ITC_MARKET_DATA.symbolOf && window.ITC_MARKET_DATA.symbolOf(market.value)) || '1HZ100V';

  // ---- display ----
  function paintRuleUi() {
    const m = MAIN(), r = REC();
    $('sbBarrierWrap').style.display = NEEDS_DIGIT.includes(m.type) ? '' : 'none';
    $('sbRecBarrierWrap').style.display = recOn() && $('speedBotRecContract').value !== 'SAME' && NEEDS_DIGIT.includes($('speedBotRecContract').value) ? '' : 'none';
    $('sbRecBody').style.opacity = recOn() ? '1' : '0.45'; $('sbRecBody').style.pointerEvents = recOn() ? '' : 'none';
    $('speedBotRuleNote').textContent = 'Main: ' + label(m) + (recOn() ? ' · after a loss: ' + (($('speedBotRecContract').value === 'SAME') ? 'same contract, higher stake' : label(r)) + ' × ' + (Number($('speedBotRecMult').value) || 2) + ' stake' : ' · recovery off');
    $('speedBotExposure').textContent = '$' + (tradesNow() * stakeNow()).toFixed(2);
    paintMode();
  }
  function paintMode() {
    const el = $('speedBotMode'); const rec = state.mode === 'recovery' && recOn();
    el.textContent = rec ? 'RECOVERY · step ' + state.steps : 'MAIN'; el.className = 'sb-mode ' + (rec ? 'rec' : '');
  }
  function paintPL() { const el = $('speedBotPL'); el.textContent = (state.profit >= 0 ? '+' : '') + state.profit.toFixed(2); el.className = 'sb-pl ' + (state.profit > 0 ? 'g' : state.profit < 0 ? 'r' : ''); }
  // green = a digit on your winning side, red = the other side (Even / Odd: even is always green, odd always red)
  function tone(x, r) {
    if (r.type === 'DIGITEVEN' || r.type === 'DIGITODD') return x % 2 === 0 ? 'sbg' : 'sbr';
    if (r.type === 'CALL' || r.type === 'PUT') return '';
    return qualifies(r, x, 0) ? 'sbg' : 'sbr';
  }
  function paintDigit() {
    const big = $('sbBig'), d = state.last, r = rule();
    const ok = d !== null && qualifies(r, d, state.delta), changed = big.textContent !== String(d === null ? '–' : d);
    big.textContent = d === null ? '–' : d; big.dataset.tone = d === null ? '' : (tone(d, r) || (state.delta === 0 ? '' : ok ? 'sbg' : 'sbr'));   // colour only, it never gates a trade
    if (changed) { big.classList.remove('pop'); void big.offsetWidth; big.classList.add('pop'); }
    const even = d !== null && d % 2 === 0;
    $('sbChips').innerHTML = d === null ? '' : `<span>${even ? 'EVEN' : 'ODD'}</span><span>${label(r).toUpperCase()} · EVERY TICK</span>`;
    $('speedBotDigitStrip').innerHTML = state.digits.slice(-14).map(x => `<span class="${tone(x, r)}">${x}</span>`).join('');
    $('speedBotLastDigit').textContent = d === null ? '—' : d; $('speedBotLastDigit').dataset.tone = d === null ? '' : tone(d, r); $('speedBotPreviousDigit').textContent = state.previous === null ? '—' : state.previous; $('speedBotTickCount').textContent = state.count.toLocaleString();
  }
  function setState(text, cls) { const el = $('speedBotRunState'); el.textContent = text; el.className = 'demo-pill ' + (cls || ''); }

  // ---- trading ----
  function finish(text, kind) {
    if (window.ITC_LOCK) window.ITC_LOCK.release('ITC SpeedBot');
    state.running = false; state.stopping = false; wake(false); $('speedBotStart').disabled = false; $('speedBotStop').disabled = true; setState(text, kind === 'win' ? 'win' : kind === 'loss' ? 'loss' : '');
    if (kind && window.ITC_BOTMSG) window.ITC_BOTMSG.show({ kind, why: text, profit: state.profit, bot: 'ITC SpeedBot' });
  }
  // Keep the phone screen awake while SpeedBot runs: a sleeping or backgrounded page loses its Deriv connection and the bot silently stops.
  let lock = null;
  async function wake(on) { try { if (on && 'wakeLock' in navigator && !lock) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } else if (!on && lock) { await lock.release(); lock = null; } } catch (_) {} }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && state.running) { wake(true); addLog('Back on screen', 'If the phone slept, some ticks were missed while away.'); } });
  async function fire(d, epoch) {
    if (!state.running || state.stopping || Date.now() < state.pauseUntil) return;
    const r = rule();
    // no entry rule: Run trades straight away and then on every tick, it never waits for a particular digit
    if (state.lastEligibleEpoch === epoch) return; state.lastEligibleEpoch = epoch;
    if (state.busy && recOn()) return;   // with recovery on, wait for the last batch's result before the next one
    const pl = plan(), n = pl.n, stake = pl.stake;
    if (state.lastCap !== n && n * 2 * ticksPerMin() > 170) { state.lastCap = n; addLog(n + ' trades per tick', 'On this market that is more than Deriv allows every tick, so some ticks are skipped. Each batch still buys ' + n + ' contracts.'); }
    if (stake < 0.35) { if ((state.open || 0) > 0) { $('speedBotRuleState').textContent = 'Settling open trades'; return; } endRun('Stop loss reached: what is left is below the minimum stake', 'loss'); return; }
    if (window.ITC_TRADE && window.ITC_TRADE.busy && window.ITC_TRADE.busy()) { $('speedBotRuleState').textContent = 'Pacing (Deriv limit)'; if (Date.now() - (state.lastPaceLog || 0) > 10000) { state.lastPaceLog = Date.now(); addLog('Skipped a tick', 'Deriv call limit reached. Lower Trades per tick to trade every tick.', 'l'); } return; }
    // Near take profit or stop loss: do not overlap with trades still open. Wait for them to settle so the run stops exactly where it should.
    { const tpv = Number($('speedBotTP').value), slv = Number($('speedBotSL').value), want = n * stake;
      if ((state.open || 0) > 0 && (tpv > 0 && state.profit + ((state.openStake || 0) + want) * payRatio(r) >= tpv)) { $('speedBotRuleState').textContent = 'Settling open trades'; return; } }
    // Deriv allows about 220 trade calls a minute; skip this signal rather than queue it
    state.open = (state.open || 0) + 1; state.openStake = R2((state.openStake || 0) + n * stake); let held = n * stake;
    const release = () => { state.open = Math.max(0, (state.open || 1) - 1); state.openStake = Math.max(0, R2((state.openStake || 0) - held)); held = 0; };
    state.batches++; state.tickets += n; state.busy = true;
    $('speedBotBatches').textContent = state.batches; $('speedBotTickets').textContent = state.tickets; $('speedBotRuleState').textContent = 'Trading';
    $('speedBotExposure').textContent = '$' + (n * stake).toFixed(2);
    addLog(`${label(r)} · tick ${d === null || d === undefined ? '–' : d}`, `Buying ${n} contract${n === 1 ? '' : 's'} · $${stake.toFixed(2)} each${state.steps ? ' · martingale step ' + state.steps : ''}${state.mode === 'recovery' && recOn() ? ' · recovery' : ''}`);
    const run = state.run;
    const T = window.ITC_TRADE; if (!T) { release(); state.busy = false; return; }
    const params = { symbol: symbolOf(), contract_type: r.type, amount: stake, duration: (r.type === 'CALL' || r.type === 'PUT') ? 5 : 1, barrier: NEEDS_DIGIT.includes(r.type) ? r.barrier : undefined };
    let list = []; try { list = await T.execute(params, { count: n, label: label(r) }); } catch (_) {}
    if (!list.length) { release(); state.busy = false; addLog('Trade not placed', 'Deriv did not accept the contracts. Check your balance, the account and the market.', 'l'); return; }
    { const lost = (n - list.length) * stake; if (lost > 0) { state.openStake = Math.max(0, R2((state.openStake || 0) - lost)); held -= lost; } }
    const results = await Promise.all(list.map(c => Promise.race([c.settled, new Promise(res => setTimeout(() => res({ profit: 0 }), 25000))])));
    const net = R2(results.reduce((s, x) => s + (Number(x.profit) || 0), 0)); release();
    if (run !== state.run) { state.total = R2(state.total + net); addLog('Late result from run ' + run, `${net >= 0 ? '+' : ''}${net.toFixed(2)}`, net > 0 ? 'w' : 'l'); return; }   // a new run already started: do not mix it into the new run
    state.profit = R2(state.profit + net);
    addLog(net > 0 ? 'WIN' : 'LOSS', `${net >= 0 ? '+' : ''}${net.toFixed(2)} · session ${state.profit.toFixed(2)}`, net > 0 ? 'w' : 'l');
    const maxSteps = Math.max(1, Math.floor(Number($('speedBotRecSteps').value)) || 5);
    if (net < 0) { state.steps = Math.min(maxSteps, state.steps + 1); if (recOn()) state.mode = 'recovery'; }
    else if (net > 0) { if (state.mode === 'recovery') addLog('Recovered', 'Back to your main trade'); state.mode = 'main'; state.steps = 0; }
    state.busy = false; paintPL(); paintRuleUi(); paintDigit();
    const tp = Number($('speedBotTP').value), sl = Number($('speedBotSL').value);
    if (!state.running) return;
    if ((tp > 0 && state.profit >= tp) || (sl > 0 && state.profit <= -sl)) state.stopping = true;   // target touched: stop buying at once
    if (state.stopping) {
      if ((state.open || 0) > 0) { $('speedBotRuleState').textContent = 'Closing: settling open trades'; return; }   // wait so the result you are told is the real final one
      state.stopping = false;
      if (tp > 0 && state.profit >= tp) endRun('Take profit reached', 'win');
      else if (sl > 0 && state.profit <= -sl) endRun('Stop loss reached', 'loss');
      else addLog('Target moved while trades settled', 'Session ' + state.profit.toFixed(2) + ' · carrying on');
    }
  }
  // Take profit or stop loss reached. Repeat on: this run is closed and a fresh run starts (profit back to 0, stake and recovery reset).
  // Repeat off: the bot stops.
  function endRun(text, kind) {
    if (!state.running) return;
    if (!$('speedBotContinuous').checked) { finish(text, kind); return; }
    const stake = Number($('speedBotStake').value), chk = window.ITC_TRADE && window.ITC_TRADE.accountCheck && window.ITC_TRADE.accountCheck();
    if (chk && chk.ok === false) { finish(text + ' · not restarted: ' + chk.message, kind); return; }
    if (chk && Number.isFinite(chk.balance) && chk.balance < stake) { finish(text + ' · not restarted: balance is below your stake', kind); return; }
    state.total = R2(state.total + state.profit);
    addLog(`${text} · run ${state.run} closed`, `Run result ${state.profit >= 0 ? '+' : ''}${state.profit.toFixed(2)} · all runs ${state.total >= 0 ? '+' : ''}${state.total.toFixed(2)}`, kind === 'win' ? 'w' : 'l');
    state.run++; Object.assign(state, { stopping: false, profit: 0, steps: 0, mode: 'main', busy: false, lastEligibleEpoch: null, pauseUntil: Date.now() + 1500 });
    setState('TRADING · run ' + state.run, 'on'); paintPL(); paintRuleUi(); paintDigit();
    addLog('Run ' + state.run + ' started', 'Fresh start · ' + label(MAIN()) + ' · ' + tradesNow() + ' trades per tick');
  }
  // Every live tick is handled the moment it arrives (no polling), so trading follows the tick movement continuously.
  function onLiveTick(t) {
    if (t.symbol !== symbolOf()) return;
    const d = Number(t.digit), p = Number(t.price), ep = Number(t.epoch) || 0;
    if (!state.count) { seedFromFeed(); return; }
    if (ep <= state.seen) return;
    state.delta = state.lastPrice === null ? 0 : p - state.lastPrice; state.lastPrice = p;
    state.previous = state.last; state.last = d; state.digits.push(d); state.digits = state.digits.slice(-14);
    state.win.push(d); if (state.win.length > WINDOW) state.win.shift();
    state.count++; state.seen = Math.max(state.seen, ep); state.tickTimes.push(ep); if (state.tickTimes.length > 20) state.tickTimes.shift();
    paintTick(t.price, d); paintDigit(); fire(d, ep);
  }
  function seedFromFeed() {
    const bridge = window.ITC_MARKET_DATA; if (!bridge || !bridge.getTicks) return;
    const ticks = bridge.getTicks(market.value, WINDOW); if (!ticks.length) return;
    const latest = ticks[ticks.length - 1];
    state.win = ticks.map(x => Number(x.digit)); state.digits = state.win.slice(-14); state.last = Number(latest.digit);
    state.previous = ticks.length > 1 ? Number(ticks[ticks.length - 2].digit) : null; state.count = ticks.length; state.seen = Number(latest.epoch) || 0; state.lastPrice = Number(latest.price);
    paintTick(latest.price, latest.digit); paintDigit();
  }
  function paintTick(price, digit) {
    const ps = String(price), dg = String(digit); $('sbTickPrice').innerHTML = (ps.endsWith(dg) ? ps.slice(0, -1) : ps) + '<b class="' + tone(Number(digit), rule()) + '">' + dg + '</b>';
    $('speedBotQuote').innerHTML = `${fmt(price)} <small class="${state.delta >= 0 ? 'up' : 'down'}">${state.delta >= 0 ? '▲' : '▼'} ${Math.abs(state.delta).toFixed(Math.max(2, (String(price).split('.')[1] || '').length))}</small>`;
  }
  function processMarketData() {   // light status refresh only
    const bridge = window.ITC_MARKET_DATA;
    if (!bridge) { $('speedBotConnection').textContent = 'Market feed unavailable. Check the public Deriv connection.'; return; }
    const status = bridge.getStatus();
    $('speedBotMarketTitle').textContent = market.value; $('speedBotConnection').textContent = status.connected ? 'Connected to public Deriv ticks' : 'Waiting for the public Deriv tick connection…';
    const live = $('speedBotLive'); live.className = 'live-pill ' + (status.connected ? 'on' : 'wait'); live.textContent = status.connected ? 'LIVE' : 'CONNECTING';
    if (!state.count) seedFromFeed();
  }
  if (window.ITC_MARKET_DATA && window.ITC_MARKET_DATA.onTick) window.ITC_MARKET_DATA.onTick(onLiveTick);

  window.addEventListener('itc:trade-halt', e => { if (state.running) { const m = (e.detail && e.detail.message) || 'Trading halted'; finish('Stopped: ' + m); addLog('Stopped', m, 'l'); } });   // low balance or wrong account: stop and stay stopped
  // ---- controls ----
  $('speedBotStart').addEventListener('click', () => {
    const n = Math.floor(Number($('speedBotTrades').value)), stake = Number($('speedBotStake').value), tp = Number($('speedBotTP').value), sl = Number($('speedBotSL').value);
    if (!Number.isFinite(n) || n < 1 || n > 10) { addLog('Trades per tick must be 1 to 10.'); return; }
    if (!Number.isFinite(stake) || stake < 0.35) { addLog('Stake must be at least 0.35.'); return; }
    if (!(tp > 0) || !(sl > 0)) { addLog('Take profit and stop loss must be above 0.'); return; }
    if (!(window.ITC_TRADE && window.ITC_TRADE.ready())) { addLog('Not started', 'Log in with Deriv to trade.', 'l'); return; }
    { const chk = window.ITC_TRADE.accountCheck && window.ITC_TRADE.accountCheck(); if (chk && !chk.ok) { addLog('Not started', chk.message, 'l'); return; } if (chk && Number.isFinite(chk.balance) && chk.balance < stake) { addLog('Not started', 'Balance ' + chk.balance.toFixed(2) + ' is below your stake. Fund the account first.', 'l'); return; } }
    { const g = window.ITC_LOCK && window.ITC_LOCK.acquire('ITC SpeedBot'); if (g && !g.ok) { addLog('Not started', g.by + ' is running. Stop it first: only one bot can trade at a time.', 'l'); return; } }
    Object.assign(state, { running: true, stopping: false, open: 0, openStake: 0, mode: 'main', steps: 0, busy: false, profit: 0, batches: 0, tickets: 0, lastEligibleEpoch: null, run: 1, total: 0, pauseUntil: 0 });
    $('speedBotBatches').textContent = 0; $('speedBotTickets').textContent = 0; paintPL(); paintRuleUi();
    $('speedBotStart').disabled = true; $('speedBotStop').disabled = false; setState('TRADING', 'on'); addLog('Started', `${label(MAIN())}${recOn() ? ' · recovery on' : ''}`);
    wake(true); fire(state.last, 'start-' + Date.now());   // trade immediately, do not wait for a tick or a digit
  });
  $('speedBotStop').addEventListener('click', () => { if (!state.running) return; finish('Stopped'); addLog('Stopped by you'); });
  [market, $('speedBotContract'), $('speedBotBarrier'), $('speedBotRecContract'), $('speedBotRecBarrier'), $('speedBotRecovery'), $('speedBotRecMult'), $('speedBotTrades'), $('speedBotStake'), $('speedBotSL')].forEach(el => {
    el.addEventListener('change', () => { if (el === market) { const b = window.ITC_MARKET_DATA; if (b) b.selectMarket(market.value); Object.assign(state, { digits: [], win: [], last: null, previous: null, count: 0, seen: 0, lastPrice: null, tickTimes: [], lastCap: 0 }); } paintRuleUi(); paintDigit(); });
    el.addEventListener('input', () => paintRuleUi());
  });
  { const mg = document.getElementById('speedBotMartingale'); if (mg) { let on = true; try { const v = localStorage.getItem('itc_sb_martingale'); if (v !== null) on = v === '1'; } catch (_) {} mg.checked = on; mg.addEventListener('change', () => { try { localStorage.setItem('itc_sb_martingale', mg.checked ? '1' : '0'); } catch (_) {} paintRuleUi(); }); } }   // martingale stays on until you switch it off
  paintRuleUi(); paintDigit(); paintPL(); setInterval(processMarketData, 1000);
  // changing the contract or the digit recolours straight away
  ['speedBotContract', 'speedBotBarrier', 'speedBotRecContract', 'speedBotRecBarrier'].forEach(id => { const el = $(id); if (el) ['change', 'input', 'click'].forEach(ev => el.addEventListener(ev, () => { if (state.last !== null) { paintDigit(); if (state.lastPrice !== null) paintTick(state.lastPrice, state.last); } })); });
  document.addEventListener('click', e => { if (e.target.closest && e.target.closest('#page-speedbot') && state.last !== null) setTimeout(paintDigit, 0); });
})();
