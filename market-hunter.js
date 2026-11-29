// ITC Market Hunter. You set only the take profit and the stop loss: the hunter sizes its own stake.
//  - It scans the markets for the best Over 1, Over 2, Under 8 or Under 7 setup (the same rules as the ITC AI scanner).
//  - When it finds a good market it LOCKS on that market and its setup, and stays on it until take profit, stop loss or you press Stop.
//  - Recovery after a loss: Over 1 recovers on Over 2, Over 2 stays on Over 2, Under 8 recovers on Under 7, Under 7 stays on Under 7.
//    After a win that earns the loss back it returns to the starting contract.
// Martingale (stays on until you switch it off) raises the stake after a loss, but the stake is always capped so that a loss can never go past your stop loss.
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  if (!$('page-markethunter')) return;
  const store = { get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (_) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} } };
  const R2 = v => Math.round(v * 100) / 100, ceil2 = v => Math.ceil(v * 100 - 1e-9) / 100;
  const CT = { over: 'DIGITOVER', under: 'DIGITUNDER' };
  const recFor = (side, base) => side === 'over' ? Math.max(base, 2) : Math.min(base, 7);   // Over 1 -> Over 2, Over 2 -> Over 2, Under 8 -> Under 7, Under 7 -> Under 7
  const kOf = s => s.contract_type + (s.barrier !== undefined ? s.barrier : '');
  const RATIO0 = { DIGITOVER1: 0.19, DIGITOVER2: 0.37, DIGITUNDER8: 0.19, DIGITUNDER7: 0.37 };   // first guess of profit per 1 staked; replaced by the real payout after a win
  const WIN_MIN = { over1: 0.75, over2: 0.65, under8: 0.75, under7: 0.65 };   // the last 100 ticks must also be at least this often winning digits for the setup
  const STAKE_PARTS = 4;                                  // the starting stake is the stop loss divided by this (never below 0.35)
  const S = { mode: 'ud', hedge: null, pairedN: 0, splitN: 0, martingale: store.get('itc_mh_martingale', true), running: false, plan: null, net: 0, cycle: 0, wins: 0, losses: 0, trades: 0,
    lastStake: 0, lastWon: false, lastKey: undefined, ratios: {}, lock: null, cool: new Map(), dots: [], lastEpoch: {}, errors: 0, currency: 'USD', scan: [] };

  const isPair = () => S.mode === 'ud' || S.mode === 'hl';
  const stakeMode = () => S.mode === 'hedge' || S.mode === 'eo' || isPair();   // both strategies take a stake on each side from you
  const HL_BARRIER = '+5', HL_TICKS = 5;   // Higher + Lower: the SAME barrier (+5) on both contracts, 5 ticks
  const ticksVal = () => { if (S.mode === 'hl') return HL_TICKS; const n = Math.floor(Number($('mhTicks') && $('mhTicks').value) || 2); return Math.max(2, Math.min(5, n)); };
  const tpVal = () => Number($('mhTP').value) || 0, slVal = () => Number($('mhSL').value) || 0;
  function planFor(tp = tpVal(), sl = slVal()) {
    if (stakeMode()) { const stake = R2(Number($('mhStake') && $('mhStake').value) || 0); return { tp: R2(tp), sl: R2(sl), base: stake, ticks: ticksVal(), ok: tp > 0 && sl >= 0.35 && stake >= 0.35 && (!isPair() || sl >= 0.7) }; }
    const base = Math.max(0.35, Math.floor(sl / STAKE_PARTS * 100) / 100);
    return { tp: R2(tp), sl: R2(sl), base, ok: tp > 0 && sl >= 0.35 };
  }
  const acct = () => (window.ITC_DERIV_ACCOUNT && window.ITC_DERIV_ACCOUNT.getStatus().account) || null;
  const authed = () => Boolean(window.ITC_DERIV_ACCOUNT && window.ITC_DERIV_ACCOUNT.getStatus().authorized && acct());
  const canTrade = () => Boolean(window.ITC_TRADE && window.ITC_TRADE.ready && window.ITC_TRADE.ready());   // needs a logged-in Deriv account: there is no practice mode
  let balance = NaN;
  window.addEventListener('itc:deriv-balance', e => { const d = e.detail || {}, a = acct(); if (a && d.loginId === a.loginid && Number.isFinite(Number(d.balance))) balance = Number(d.balance); paintAcct(); });   // only the balance of the connected account counts

  function paintAcct() {
    const el = $('mhAcct'); if (!el) return; const a = acct();
    if (!authed()) { el.className = 'mh-acct off'; el.textContent = 'Log in with Deriv to start hunting'; return; }
    const real = a.account_type === 'real'; S.currency = a.currency || 'USD';
    const chk = window.ITC_TRADE && window.ITC_TRADE.accountCheck && window.ITC_TRADE.accountCheck();
    if (chk && !chk.ok) { el.className = 'mh-acct real'; el.innerHTML = '<b>CHECK ACCOUNT</b> · ' + chk.message; return; }
    el.className = 'mh-acct ' + (real ? 'real' : 'demo'); el.innerHTML = '<b>' + (real ? 'REAL' : 'DEMO') + '</b> account · ' + a.loginid + (Number.isFinite(balance) ? ' · balance ' + balance.toFixed(2) + ' ' + S.currency : '');
  }
  function paintPlan() {
    const p = planFor(); if (!S.running) S.plan = p;
    if (S.mode === 'eo') {
      if (!p.ok) { $('mhPlan').textContent = 'Enter a stake of at least 0.35 per side, a take profit above 0 and a stop loss of at least 0.35. Each side has its own take profit and stop loss.'; return; }
      $('mhPlan').innerHTML = `<div><span>Stake (Even side and Odd side)</span><b>${p.base.toFixed(2)}</b></div><div><span>Staked per round</span><b>${(2 * p.base).toFixed(2)}</b></div><div><span>Take profit (each side)</span><b class="g">+${p.tp.toFixed(2)}</b></div><div><span>Stop loss (each side)</span><b class="r">-${p.sl.toFixed(2)}</b></div>`; return;
    }
    if (stakeMode()) {
      if (!p.ok) { $('mhPlan').textContent = isPair() ? 'Enter a stake of at least 0.35 per side, a take profit above 0 and a stop loss of at least 0.70 (both sides can lose together).' : 'Enter a stake of at least 0.35, a take profit above 0 and a stop loss of at least 0.35.'; return; }
      $('mhPlan').innerHTML = `<div><span>Stake on each side</span><b>${p.base.toFixed(2)}</b></div><div><span>Staked per round</span><b>${(2 * p.base).toFixed(2)}</b></div><div><span>Take profit</span><b class=\"g\">+${p.tp.toFixed(2)}</b></div><div><span>Stop loss</span><b class=\"r\">-${p.sl.toFixed(2)}</b></div>${S.mode === 'hl' ? '<small style=\"grid-column:1/-1;opacity:.75;line-height:1.5\">Take profit and stop loss count both sides together. Profit is not guaranteed and a round can lose.</small>' : ''}`; return;
    }
    if (!p.ok) { $('mhPlan').textContent = 'Set a take profit above 0 and a stop loss of at least 0.35. The stake is chosen for you.'; return; }
    const note = 'Take profit and stop loss decide when the run ends.';
    $('mhPlan').innerHTML = `<div><span>Starting stake (auto)</span><b>${p.base.toFixed(2)}</b></div><div><span>Martingale</span><b>${S.martingale ? 'ON · recovers after a loss' : 'OFF · flat stake'}</b></div><div><span>Take profit</span><b class=\"g\">+${p.tp.toFixed(2)}</b></div><div><span>Stop loss</span><b class=\"r\">-${p.sl.toFixed(2)}</b></div>`
      + `<small style=\"grid-column:1/-1;opacity:.75;line-height:1.5\">${note} The stake never lets one loss pass your stop loss.${p.sl < 0.35 * STAKE_PARTS ? ' With this stop loss the smallest stake (0.35) already uses a big part of it.' : ''}</small>`;
  }
  function paintResults() {
    const pl = $('mhPL'); pl.textContent = (S.net >= 0 ? '+' : '') + S.net.toFixed(2) + ' ' + S.currency; pl.className = 'mh-pl ' + (S.net > 0 ? 'g' : S.net < 0 ? 'r' : '');
    $('mhW').textContent = S.wins; $('mhL').textContent = S.losses; $('mhT').textContent = S.trades;
    $('mhRate').textContent = S.wins + S.losses ? Math.round(S.wins / (S.wins + S.losses) * 100) + '%' : '-';
    const p = S.running ? S.plan : planFor();
    if (stakeMode()) { $('mhStakeNow').textContent = p.ok ? p.base.toFixed(2) : '-'; $('mhDots').innerHTML = S.dots.slice(-16).map(d => `<i class="${d ? 'w' : 'l'}"></i>`).join(''); return; }
    $('mhStakeNow').textContent = S.running || S.trades ? nextStake(upcomingKey()).toFixed(2) : (p.ok ? p.base.toFixed(2) : '-');
    $('mhDots').innerHTML = S.dots.slice(-16).map(d => `<i class="${d ? 'w' : 'l'}"></i>`).join('');
  }
  const status = (t, cls) => { const el = $('mhStatus'); el.textContent = t; el.className = 'mh-status ' + (cls || ''); };
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  // The contract the hunter trades next on its locked market: the starting one, or the recovery one after a loss.
  function upcoming() {
    const L = S.lock; if (!L) return null;
    const rec = S.martingale && S.cycle < 0, over = L.side === 'over' ? !rec : rec, barrier = over ? 2 : 7;   // the scanner picks Over 2 or Under 7; recovery is the other one
    return { contract_type: over ? 'DIGITOVER' : 'DIGITUNDER', barrier, rec, label: (over ? 'Over 2' : 'Under 7') + (rec ? ' (recovery)' : '') };
  }
  const upcomingKey = () => { const u = upcoming(); return u ? kOf(u) : undefined; };
  // Stake for the next trade, chosen by the hunter. After a loss it raises the stake so that one win earns the loss back.
  // After a win it returns to the starting stake once the loss is recovered. It is always capped by what is left before the stop loss.
  function nextStake(key) {
    const p = S.plan || planFor(), base = p.base, ratio = S.ratios[key] || RATIO0[key] || 0.5;
    let st = base;
    if (S.martingale && S.cycle < 0 && S.lastStake) st = Math.max(base, ceil2(S.lastStake * 1.5));   // martingale x1.5 after each loss
    return Math.max(0.35, Math.min(R2(st), R2(p.sl + S.net)));   // a loss can never go past the stop loss
  }

  // ---- background scanner: the same rules as the ITC AI scanner (Over 1 / Over 2 / Under 8 / Under 7) ----
  function candidates() {
    const md = window.ITC_MARKET_DATA, R = window.ITC_AI_RULES; if (!md || !R) return [];
    const out = [];
    for (const mk of md.getMarkets(1000)) {
      if (/^Jump /.test(mk.name || '')) continue;   // Jump indices are slow and make recovery hard
      const t = mk.ticks || []; if (t.length < 300) continue;
      const last100 = t.slice(-100).map(x => x.digit);
      const best = R.scanMarket(mk, 'overunder', 1000).filter(x => x.eligible && x.side && x.target !== undefined).map(x => {
        const win = last100.filter(d => x.side === 'over' ? d > x.target : d < x.target).length / (last100.length || 1);
        return { market: mk.name, symbol: mk.symbol, side: x.side, target: x.target, entry: x.entry, rules: x.rules || 1, score: x.score, label: x.label, ok: win >= WIN_MIN[x.side + x.target] };
      }).filter(x => x.ok).sort((a, b) => b.rules - a.rules || b.score - a.score)[0];
      if (best) out.push(best);
    }
    return out;
  }
  let scanTimer = null;
  const rescan = () => { S.scan = candidates(); };
  function pick() {   // the best market right now (only used while nothing is locked yet)
    const R = window.ITC_AI_RULES, now = Date.now(), one = x => (R && R.is1s && R.is1s(x.market)) ? 1 : 0;
    const pref = '1s-only';   // the Market Hunter trades 1-second volatilities only
    const pool = S.scan.filter(x => !(S.cool.get(x.market) > now) && (pref !== '1s-only' || one(x)));
    pool.sort((a, b) => (pref === '1s-first' ? one(b) - one(a) : 0) || b.rules - a.rules || b.score - a.score);
    return pool[0] || null;
  }
  const latest = sym => { const md = window.ITC_MARKET_DATA, t = md && md.getTicks ? md.getTicks(sym, 1) : []; return t.length ? t[0].epoch : 0; };

  async function round(setup) {
    const T = window.ITC_TRADE, stake = nextStake(kOf(setup));
    const params = { symbol: setup.symbol, symbolName: setup.market, contract_type: setup.contract_type, amount: stake, duration: 1 };
    if (setup.barrier !== undefined) params.barrier = setup.barrier;
    const c = await T.trade(params);
    S.lastStake = stake; S.lastKey = kOf(setup);
    return Promise.race([c.settled, sleep(25000).then(() => ({ profit: 0, timeout: true }))]);
  }
  // Decides what to trade next, or returns null while it is still looking for a market.
  // Once a market is found it is locked: the hunter stays on it (and on its Over / Under setup) until the run ends.
  function nextSetup() {
    if (!S.lock) {
      const p = pick(); if (!p) { status('Scanning for the best market…'); return null; }
      S.lock = { market: p.market, symbol: p.symbol, side: p.side, base: p.target, rec: recFor(p.side, p.target), entry: p.entry, why: p.label };
      S.lastEpoch[p.symbol] = latest(p.symbol); status('Found ' + p.market + '. Staying on this market.');
    }
    const L = S.lock, u = upcoming();
    return { market: L.market, symbol: L.symbol, contract_type: u.contract_type, barrier: u.barrier, label: u.label, text: L.market + ' · ' + u.label + ' · ' + L.why };
  }
  async function loop() {
    const md = window.ITC_MARKET_DATA;
    while (S.running) {
      if (!canTrade()) { stop('Log in with Deriv to trade.'); return; }
      const setup = nextSetup();
      if (!setup) { await sleep(150); continue; }
      const ticks = md.getTicks(setup.symbol, 1), last = ticks[ticks.length - 1];
      if (!last || last.epoch <= (S.lastEpoch[setup.symbol] || 0)) { await sleep(25); continue; }   // one trade per new tick
      S.lastEpoch[setup.symbol] = last.epoch;
      $('mhNow').textContent = setup.market + ' · trading';
      status('Trading on ' + setup.market);
      let r;
      try { r = await round(setup); S.errors = 0; }
      catch (e) {
        if (!S.running || e.halt) return;   // stopped by a safety halt (low balance / wrong account): do not retry
        const msg = String(e.message || e);
        if (/no return|ContractBuyValidation|not offered|not available|suspended|market is closed|unavailable/i.test(msg)) {   // Deriv will not sell this contract right now: try the next best market
          S.cool.set(setup.market, Date.now() + 120000); S.lock = null; S.errors++;
          status('Skipped ' + setup.market + ': ' + msg, 'warn');
          if (S.errors >= 12) { stop('Stopped: Deriv refused the available contracts. ' + msg); return; }
          await sleep(300); continue;
        }
        S.errors++; status('Retrying… ' + msg, 'warn'); if (S.errors >= 4) { stop('Stopped: ' + msg); return; } await sleep(1200); continue;
      }
      const profit = Number(r.profit) || 0, won = profit > 0;
      S.net = R2(S.net + profit); S.cycle = R2(S.cycle + profit); S.trades++; S.dots.push(won); S.lastWon = won;
      if (won) { S.wins++; if (r.price > 0) S.ratios[kOf(setup)] = Math.max(0.05, R2(profit / r.price * 1000) / 1000); if (S.cycle >= 0) S.cycle = 0; }   // learn the real payout
      else S.losses++;
      paintResults();
      if (S.net >= S.plan.tp) { stop('Take profit reached', 'win'); return; }
      if (S.net <= -S.plan.sl) { stop('Stop loss reached', 'loss'); return; }
      if (R2(S.plan.sl + S.net) < 0.35) { stop('Stop loss reached: what is left before it is below the smallest stake (0.35).', 'loss'); return; }
      if (Number.isFinite(balance) && nextStake(upcomingKey()) > balance + 1e-9) { stop('Stopped: the next stake (' + nextStake(upcomingKey()).toFixed(2) + ') is more than your balance.', 'loss'); return; }
      await sleep(20);
    }
  }
  // ---- HEDGE (alternating Even / Odd) ----
  // It scans the 1-second markets with the ITC AI Even / Odd rules, locks the market with the highest probability for one side and starts on that side.
  // A win keeps the same side; a loss switches to the other side (Even -> Odd -> Even ...). Flat stake, until take profit or stop loss.
  function bestEvenOdd() {
    const md = window.ITC_MARKET_DATA, R = window.ITC_AI_RULES; if (!md || !R) return null; let best = null;
    for (const mk of md.getMarkets(1000)) {
      if (/^Jump /.test(mk.name || '') || !(R.is1s && R.is1s(mk.name)) || (mk.ticks || []).length < 300 || S.cool.get(mk.name) > Date.now()) continue;
      const c = R.scanMarket(mk, 'evenodd', 1000).find(x => x.eligible && x.side); if (!c) continue;
      const cand = { market: mk.name, symbol: mk.symbol, side: c.side, official: c.side, rules: c.rules || 1, score: c.score, why: c.label };
      if (!best || cand.rules > best.rules || (cand.rules === best.rules && cand.score > best.score)) best = cand;
    }
    return best;
  }
  const sideName = x => (x === 'even' ? 'Even' : 'Odd');
  // ITC AI Even/Odd entry: to trade EVEN wait for the least-seen ODD digit, then another odd, then the first even is the entry (mirrored for Odd).
  async function waitEvenOddEntry(H) {
    const md = window.ITC_MARKET_DATA, par = d => (d % 2 === 0 ? 'even' : 'odd'), opp = par(H.official === 'even' ? 1 : 0);
    const cnt = Array(10).fill(0); (md.getTicks(H.symbol, 1000) || []).forEach(t => { if (Number.isInteger(t.digit)) cnt[t.digit]++; });
    let least = -1; for (let d = 0; d < 10; d++) if (par(d) === opp && (least < 0 || cnt[d] < cnt[least])) least = d;
    let seen = latest(H.symbol), step = 0;
    while (S.running) {
      const t = md.getTicks(H.symbol, 1), k = t[t.length - 1];
      if (k && k.epoch > seen) { seen = k.epoch; const p = par(k.digit);
        if (step === 0) { if (k.digit === least) step = 1; } else if (step === 1) { if (p === opp) step = 2; else step = 0; } else { if (p === H.official) return true; step = p === opp ? 2 : 0; } }
      await sleep(30);
    }
    return false;
  }
  async function loopHedge() {
    const md = window.ITC_MARKET_DATA, T = window.ITC_TRADE;
    while (S.running) {
      if (!canTrade()) { stop('Log in with Deriv to trade.'); return; }
      if (!S.hedge) {
        const b = bestEvenOdd(); if (!b) { status('Scanning for the best market…'); await sleep(300); continue; }
        S.hedge = b; S.lastEpoch[b.symbol] = latest(b.symbol); status('Found ' + b.market + '. Staying on this market.');
      }
      const H = S.hedge;
      if (!H.entered) { status('Waiting for the entry on ' + H.market + '…'); if (!(await waitEvenOddEntry(H))) return; H.entered = true; }
      const ticks = md.getTicks(H.symbol, 1), last = ticks[ticks.length - 1];
      if (!last || last.epoch <= (S.lastEpoch[H.symbol] || 0)) { await sleep(25); continue; }   // one trade per new tick
      S.lastEpoch[H.symbol] = last.epoch;
      const stake = Math.max(0.35, Math.min(S.plan.base, R2(S.plan.sl + S.net)));   // never risks more than what is left before the stop loss
      if (Number.isFinite(balance) && stake > balance + 1e-9) { stop('Stopped: the stake (' + stake.toFixed(2) + ') is more than your balance.', 'loss'); return; }
      $('mhNow').textContent = H.market + ' · trading';
      status('Trading on ' + H.market);
      let r;
      try { const c = await T.trade({ symbol: H.symbol, symbolName: H.market, contract_type: H.side === 'even' ? 'DIGITEVEN' : 'DIGITODD', amount: stake, duration: 1 }); S.lastStake = stake; r = await Promise.race([c.settled, sleep(25000).then(() => ({ profit: 0, timeout: true }))]); S.errors = 0; }
      catch (e) {
        if (!S.running || e.halt) return;
        const msg = String(e.message || e);
        if (/no return|ContractBuyValidation|not offered|not available|suspended|market is closed|unavailable|barrier|payout|OfferingsValidation|InvalidOfferings/i.test(msg)) { S.cool.set(H.market, Date.now() + 120000); S.hedge = null; S.errors++; status('Skipped ' + H.market + ': ' + msg, 'warn'); if (S.errors >= 12) { stop('Stopped: Deriv refused the available contracts. ' + msg); return; } await sleep(300); continue; }
        S.errors++; status('Retrying… ' + msg, 'warn'); if (S.errors >= 4) { stop('Stopped: ' + msg); return; } await sleep(1200); continue;
      }
      const profit = Number(r.profit) || 0, won = profit > 0;
      S.net = R2(S.net + profit); S.cycle = S.net; S.trades++; S.dots.push(won); S.lastWon = won;
      if (won) { S.wins++; H.side = H.official; } else { S.losses++; H.side = H.official === 'even' ? 'odd' : 'even'; }   // ITC AI recovery: after a loss the opposite side goes in at once until a win, then back to the official side
      paintResults();
      if (S.net >= S.plan.tp) { stop('Take profit reached', 'win'); return; }
      if (S.net <= -S.plan.sl) { stop('Stop loss reached', 'loss'); return; }
      if (R2(S.plan.sl + S.net) < 0.35) { stop('Stop loss reached: what is left before it is below the smallest stake (0.35).', 'loss'); return; }
      await sleep(20);
    }
  }

  // ---- DUAL SYNC (Over 5 + Under 5 on the same tick) ----
  // Two digit contracts are bought together on the same tick and held for the ticks you set (5 by default):
  // Under 5 wins when the last digit is 0-4, Over 5 wins when it is 6-9, so one side wins and the other loses. A 5 loses both.
  // It picks the 1-second market where the digit 5 has shown least in the last 1,000 ticks, stays on it, and keeps a flat stake on each side.
  function bestDual() {
    const md = window.ITC_MARKET_DATA, R = window.ITC_AI_RULES; if (!md || !R) return null; let best = null;
    for (const mk of md.getMarkets(1000)) {
      if (/^Jump /.test(mk.name || '') || !(R.is1s && R.is1s(mk.name)) || S.cool.get(mk.name) > Date.now()) continue;
      const d = (mk.ticks || []).slice(-1000).map(t => t.digit).filter(x => Number.isInteger(x) && x >= 0 && x <= 9); if (d.length < 300) continue;
      const px = (mk.ticks || []).slice(-300).map(t => t.price).filter(Number.isFinite); if (px.length < 100) continue;
      let mv = 0, same = 0; for (let i = 1; i < px.length; i++) { mv += Math.abs(px[i] - px[i - 1]); if (i > 1 && Math.sign(px[i] - px[i - 1]) === Math.sign(px[i - 1] - px[i - 2])) same++; }
      const cand = { market: mk.name, symbol: mk.symbol, score: S.mode === 'hl' ? mv / px.length : same / px.length };
      if (!best || cand.score > best.score) best = cand;
    }
    return best;
  }
  // Higher + Lower: the +5 barrier has to be accepted by Deriv, so it tries Volatility 100 first, then the other Volatility markets.
  function bestHL() {
    const md = window.ITC_MARKET_DATA; if (!md) return null; let best = null;
    const rank = mk => mk.symbol === 'R_100' ? 0 : /^R_/.test(mk.symbol || '') ? 1 : /^1HZ/.test(mk.symbol || '') ? 2 : 9;
    for (const mk of md.getMarkets(1000)) {
      if (rank(mk) > 2 || S.cool.get(mk.name) > Date.now()) continue;
      if (!best || rank(mk) < best.rank) best = { market: mk.name, symbol: mk.symbol, rank: rank(mk) };
    }
    return best;
  }
  const PAIR = { ud: { a: 'RUNHIGH', b: 'RUNLOW', name: 'Only Ups + Only Downs' }, hl: { a: 'CALL', b: 'PUT', name: 'Higher + Lower' } };
  async function loopDual() {
    const md = window.ITC_MARKET_DATA, T = window.ITC_TRADE;
    while (S.running) {
      if (!canTrade()) { stop('Log in with Deriv to trade.'); return; }
      if (!S.hedge) {
        const b = S.mode === 'hl' ? bestHL() : bestDual();
        if (!b && S.mode === 'hl' && [...S.cool.values()].some(t => t > Date.now())) { stop('Stopped: Deriv did not accept the +5 barrier on any Volatility market right now. Try again in a few minutes.', 'loss'); return; }
        if (!b) { status(S.mode === 'hl' ? 'Waiting for market data…' : 'Scanning the 1-second markets…'); await sleep(300); continue; }
        S.hedge = b; S.lastEpoch[b.symbol] = latest(b.symbol); status('Found ' + b.market + '. Staying on this market.');
      }
      const H = S.hedge, ticks = md.getTicks(H.symbol, 1), last = ticks[ticks.length - 1];
      if (!last || last.epoch <= (S.lastEpoch[H.symbol] || 0)) { await sleep(25); continue; }   // a new round starts on a new tick
      S.lastEpoch[H.symbol] = last.epoch;
      const room = R2((S.plan.sl + S.net) / 2);   // both sides can lose, so each side may risk only half of what is left before the stop loss
      if (room < 0.35) { stop('Stop loss reached: what is left before it is below the smallest stake for both sides.', 'loss'); return; }
      const stake = Math.max(0.35, Math.min(S.plan.base, room)), n = S.plan.ticks || 1;
      if (Number.isFinite(balance) && 2 * stake > balance + 1e-9) { stop('Stopped: the stake for both sides (' + (2 * stake).toFixed(2) + ') is more than your balance.', 'loss'); return; }
      const P = PAIR[S.mode], hl = S.mode === 'hl';
      $('mhNow').textContent = H.market + ' · ' + stake.toFixed(2) + ' each side';
      status('Trading on ' + H.market);
      let profit = 0;
      try {
        const base = { symbol: H.symbol, symbolName: H.market, amount: stake, duration: n };
        let settled;
        if (hl) {   // both contracts get the SAME barrier; the real payout of each side comes from its own price
          const r = await T.tradeHedge({ ...base, contract_type: 'CALL', barrier: HL_BARRIER }, { ...base, contract_type: 'PUT', barrier: HL_BARRIER });
          settled = r.settled; $('mhNow').textContent = H.market + ' · ' + stake.toFixed(2) + ' each side · Higher pays ' + r.payouts[0].toFixed(2) + ' · Lower pays ' + r.payouts[1].toFixed(2);
        } else settled = await T.tradePair({ ...base, contract_type: P.a }, { ...base, contract_type: P.b });   // one shared slot: both buys leave together, so both enter on the same tick and exit on the same tick
        const placed = settled.filter(x => x.status === 'fulfilled').map(x => x.value); if (!placed.length) throw settled[0].reason;
        S.lastStake = stake;
        const res = await Promise.all(placed.map(c => Promise.race([c.settled, sleep(25000 + n * 2000).then(() => ({ profit: 0, timeout: true }))])));
        profit = res.reduce((a, x) => a + (Number(x.profit) || 0), 0); S.errors = 0;
        if (res.length === 2 && res[0].entryTick !== undefined && res[1].entryTick !== undefined && String(res[0].entryTick) !== String(res[1].entryTick)) status('Warning: the two contracts entered on different ticks (' + res[0].entryTick + ' / ' + res[1].entryTick + ').', 'warn');
      } catch (e) {
        if (!S.running || e.halt) return;
        const msg = String(e.message || e);
        if (/no return|ContractBuyValidation|not offered|not available|suspended|market is closed|unavailable/i.test(msg)) { S.cool.set(H.market, Date.now() + 120000); S.hedge = null; S.errors++; status('Skipped ' + H.market + ': ' + msg, 'warn'); if (S.errors >= 12) { stop('Stopped: Deriv refused the available contracts. ' + msg); return; } await sleep(300); continue; }
        S.errors++; status('Retrying… ' + msg, 'warn'); if (S.errors >= 4) { stop('Stopped: ' + msg); return; } await sleep(1200); continue;
      }
      profit = R2(profit); const won = profit > 0;
      S.net = R2(S.net + profit); S.cycle = S.net; S.trades++; S.dots.push(won); S.lastWon = won; if (won) S.wins++; else S.losses++;
      paintResults();
      if (S.net >= S.plan.tp) { stop('Take profit reached', 'win'); return; }
      if (S.net <= -S.plan.sl) { stop('Stop loss reached', 'loss'); return; }
      await sleep(20);
    }
  }

  // ---- EVEN / ODD DUAL SYNC ----
  // Like trading Even on one phone and Odd on another. Both sides trade together on every tick, each with its OWN take profit and stop loss.
  // When one side reaches its take profit it stops; the other side keeps trading until it reaches its own take profit. The run ends when both are finished.
  // Best market: the one where Even and Odd are closest to 50 / 50 and the bars split: green and blue on different sides, red and yellow on different sides.
  function bestEO() {
    const md = window.ITC_MARKET_DATA, R = window.ITC_AI_RULES; if (!md || !R) return null; let best = null;
    const par = d => d % 2;
    for (const mk of md.getMarkets(1000)) {
      if (/^Jump /.test(mk.name || '') || !(R.is1s && R.is1s(mk.name)) || S.cool.get(mk.name) > Date.now()) continue;
      const d = (mk.ticks || []).slice(-1000).map(t => t.digit).filter(x => Number.isInteger(x) && x >= 0 && x <= 9); if (d.length < 300) continue;
      const cnt = Array(10).fill(0); d.forEach(x => cnt[x]++);
      const order = cnt.map((c, i) => i).sort((a, b) => cnt[b] - cnt[a] || a - b);    // most seen first
      const green = order[0], blue = order[1], yellow = order[8], red = order[9];       // green/blue = top two, yellow/red = bottom two
      if (par(green) === par(blue) || par(yellow) === par(red)) continue;                // the bars must split between Even and Odd
      const even = cnt.reduce((a, c, i) => a + (i % 2 === 0 ? c : 0), 0) / d.length * 100, gap = Math.abs(even - (100 - even));
      if (gap > 5) continue;                                                             // keep it close to 50 / 50
      const cand = { market: mk.name, symbol: mk.symbol, gap, even };
      if (!best || cand.gap < best.gap) best = cand;
    }
    return best;
  }
  const eoText = () => { const E = S.eo; if (!E) return ''; const f = k => { const x = E[k]; return (k === 'even' ? 'Even ' : 'Odd ') + (x.net >= 0 ? '+' : '') + x.net.toFixed(2) + (x.done === 'tp' ? ' ✓ take profit' : x.done === 'sl' ? ' ✗ stop loss' : ''); }; return f('even') + ' · ' + f('odd'); };
  async function loopEO() {
    const md = window.ITC_MARKET_DATA, T = window.ITC_TRADE;
    while (S.running) {
      if (!canTrade()) { stop('Log in with Deriv to trade.'); return; }
      if (!S.hedge) {
        const b = bestEO(); if (!b) { status('Scanning for a 50 / 50 Even / Odd market…'); await sleep(300); continue; }
        S.hedge = b; S.lastEpoch[b.symbol] = latest(b.symbol); status('Found ' + b.market + ' (Even ' + b.even.toFixed(1) + '% · Odd ' + (100 - b.even).toFixed(1) + '%). Staying on this market.');
      }
      const H = S.hedge, E = S.eo, ticks = md.getTicks(H.symbol, 1), last = ticks[ticks.length - 1];
      if (!last || last.epoch <= (S.lastEpoch[H.symbol] || 0)) { await sleep(25); continue; }   // one round per new tick
      S.lastEpoch[H.symbol] = last.epoch;
      const live = ['even', 'odd'].filter(k => !E[k].done);
      const stakes = {};
      for (const k of live) {   // a side never risks more than what is left before its own stop loss
        const room = R2(S.plan.sl + E[k].net);
        if (room < 0.35) { E[k].done = 'sl'; continue; }
        stakes[k] = Math.max(0.35, Math.min(S.plan.base, room));
      }
      const go = live.filter(k => !E[k].done);
      if (!go.length) { finishEO(); return; }
      const need = go.reduce((a, k) => a + stakes[k], 0);
      if (Number.isFinite(balance) && need > balance + 1e-9) { stop('Stopped: the stake (' + need.toFixed(2) + ') is more than your balance.', 'loss'); return; }
      $('mhNow').textContent = H.market + ' · ' + eoText();
      status('Trading ' + go.map(k => k === 'even' ? 'Even' : 'Odd').join(' + ') + ' on ' + H.market);
      const mk = k => ({ symbol: H.symbol, symbolName: H.market, contract_type: k === 'even' ? 'DIGITEVEN' : 'DIGITODD', amount: stakes[k], duration: 1 });
      let placed = [];
      try {
        let settled;
        if (go.length === 2) settled = await T.tradePair(mk('even'), mk('odd'));   // both leave together, so both enter on the same tick
        else settled = await Promise.allSettled([T.trade(mk(go[0]))]);
        settled.forEach((x, i) => { if (x.status === 'fulfilled') placed.push({ k: go[i], c: x.value }); });
        if (!placed.length) throw settled[0].reason;
        S.lastStake = stakes[go[0]];
        const res = await Promise.all(placed.map(x => Promise.race([x.c.settled, sleep(25000).then(() => ({ profit: 0, timeout: true }))])));
        placed.forEach((x, i) => { const profit = R2(Number(res[i].profit) || 0), won = profit > 0; E[x.k].net = R2(E[x.k].net + profit); S.net = R2(S.net + profit); S.trades++; S.dots.push(won); if (won) S.wins++; else S.losses++; S.lastWon = won; });
        S.errors = 0;
      } catch (e) {
        if (!S.running || e.halt) return;
        const msg = String(e.message || e);
        if (/no return|ContractBuyValidation|not offered|not available|suspended|market is closed|unavailable|payout|OfferingsValidation|InvalidOfferings/i.test(msg)) { S.cool.set(H.market, Date.now() + 120000); S.hedge = null; S.errors++; status('Skipped ' + H.market + ': ' + msg, 'warn'); if (S.errors >= 12) { stop('Stopped: Deriv refused the available contracts. ' + msg); return; } await sleep(300); continue; }
        S.errors++; status('Retrying… ' + msg, 'warn'); if (S.errors >= 4) { stop('Stopped: ' + msg); return; } await sleep(1200); continue;
      }
      S.cycle = S.net;
      ['even', 'odd'].forEach(k => { if (!E[k].done) { if (E[k].net >= S.plan.tp) E[k].done = 'tp'; else if (E[k].net <= -S.plan.sl) E[k].done = 'sl'; } });
      paintResults(); $('mhNow').textContent = H.market + ' · ' + eoText();
      if (E.even.done && E.odd.done) { finishEO(); return; }
      await sleep(20);
    }
  }
  function finishEO() {
    const E = S.eo, both = E.even.done === 'tp' && E.odd.done === 'tp';
    stop((both ? 'Both sides reached take profit. ' : 'Finished. ') + eoText(), both || S.net > 0 ? 'win' : 'loss');
  }
  const lockUi = on => { ['mhTP', 'mhSL', 'mhMartingale', 'mhStake', 'mhMode', 'mhTicks'].forEach(id => { if ($(id)) $(id).disabled = on; }); };
  function start() {
    if (S.running) return;
    { const chk = window.ITC_TRADE && window.ITC_TRADE.accountCheck && window.ITC_TRADE.accountCheck(); if (chk && !chk.ok) { status(chk.message, 'warn'); paintAcct(); return; } if (chk && Number.isFinite(chk.balance) && chk.balance < 0.35) { status('Balance too low to trade (' + chk.balance.toFixed(2) + '). Fund the account first.', 'warn'); return; } }
    if (!canTrade()) { status('Log in with Deriv to start hunting.', 'warn'); return; }
    const plan = planFor(); if (!plan.ok) { status('Set a take profit above 0 and a stop loss of at least 0.35.', 'warn'); return; }
    { const g = window.ITC_LOCK && window.ITC_LOCK.acquire('Market Hunter'); if (g && !g.ok) { status(g.by + ' is running. Stop it first: only one bot can trade at a time.', 'warn'); return; } }
    if (Number.isFinite(balance) && balance < plan.base) { if (window.ITC_LOCK) window.ITC_LOCK.release('Market Hunter'); status('Balance ' + balance.toFixed(2) + ' is below the starting stake of ' + plan.base.toFixed(2) + '. Lower the stop loss or fund the account.', 'warn'); return; }
    store.set('itc_mh_tp', plan.tp); store.set('itc_mh_sl', plan.sl); if (stakeMode()) { store.set('itc_mh_stake', plan.base); store.set('itc_mh_ticks3', plan.ticks); }
    Object.assign(S, { eo: { even: { net: 0, done: '' }, odd: { net: 0, done: '' } }, hedge: null, pairedN: 0, splitN: 0, running: true, plan, net: 0, cycle: 0, wins: 0, losses: 0, trades: 0, lastStake: 0, lastWon: false, lastKey: undefined, lock: null, errors: 0, dots: [], lastEpoch: {} });
    clearInterval(scanTimer); scanTimer = null;
    if (S.mode === 'ou') { rescan(); scanTimer = setInterval(rescan, 500); }   // keeps hunting for a better market even while a trade is open
    $('mhStart').disabled = true; $('mhStop').disabled = false; lockUi(true);
    paintResults(); status(S.mode === 'hedge' || S.mode === 'eo' ? 'Starting…' : isPair() ? 'Starting…' : 'Hunting…'); (S.mode === 'eo' ? loopEO : S.mode === 'hedge' ? loopHedge : isPair() ? loopDual : loop)();
  }
  function stop(why, kind) {
    if (window.ITC_LOCK) window.ITC_LOCK.release('Market Hunter');
    clearInterval(scanTimer); scanTimer = null;
    S.running = false; $('mhStart').disabled = false; $('mhStop').disabled = true; lockUi(false);
    $('mhNow').textContent = '';
    status(why || 'Stopped', kind === 'win' ? 'win' : kind === 'loss' ? 'loss' : '');
    if (kind && window.ITC_BOTMSG) window.ITC_BOTMSG.show({ kind, why, profit: S.net, bot: 'Market Hunter' });
    paintResults();
  }
  // ---- wiring ----
  $('mhTP').value = store.get('itc_mh_tp', 5); $('mhSL').value = store.get('itc_mh_sl', 10); paintPlan(); paintResults(); paintAcct();
  const mgEl = $('mhMartingale'); if (mgEl) { mgEl.checked = S.martingale; mgEl.addEventListener('change', () => { S.martingale = mgEl.checked; store.set('itc_mh_martingale', S.martingale); paintPlan(); }); }   // stays on until you switch it off
  ['mhTP', 'mhSL'].forEach(id => $(id).addEventListener('input', () => { paintPlan(); paintResults(); }));
  $('mhStart').addEventListener('click', start); $('mhStop').addEventListener('click', () => stop('Stopped by you'));
  ['itc:deriv-accounts', 'itc:oauth-authorized'].forEach(ev => window.addEventListener(ev, () => { paintAcct(); paintPlan(); }));
  window.addEventListener('itc:trade-halt', e => { if (S.running) stop((e.detail && e.detail.message) || 'Stopped: trading halted.'); });
  document.getElementById('headerAccountMode')?.addEventListener('change', () => setTimeout(paintAcct, 600));
  // ---- strategy switch: Hedge (Even + Odd) or the Over / Under hunter ----
  const INTRO_OU = $('mhIntro') ? $('mhIntro').textContent : '';
  const INTRO = {
    hedge: 'Set your stake, take profit and stop loss. The hunter finds the 1-second market with the highest probability for Even or Odd and starts on that side. A win keeps the same side; a loss switches to the other side. It keeps going until take profit or stop loss.',
    ud: 'Only Ups + Only Downs buys both contracts together on the same tick. Set the stake for each side, the ticks, take profit and stop loss. The stake stays flat (no martingale).',
  };
  const NOTE_UD = '<b>How it works</b> Only Ups wins when every tick rises and Only Downs wins when every tick falls, so both lose whenever the ticks go mixed, which is most rounds. The high payout reflects that low chance, so results are not guaranteed and long runs can lose.';
  const NOTE_HEDGE = $('mhHedgeNote') ? $('mhHedgeNote').innerHTML : '';
  function applyModeUi() {
    const sm = stakeMode(), mg = $('mhMartingale') && $('mhMartingale').closest('.mh-row');
    $('mhMode').value = S.mode; $('mhStakeBox').style.display = sm ? '' : 'none';  if (mg) mg.style.display = sm ? 'none' : '';
    if ($('mhTicksBox')) $('mhTicksBox').style.display = S.mode === 'ud' ? '' : 'none'; if ($('mhBarBox')) $('mhBarBox').style.display = 'none';
    
    if ($('mhIntro')) $('mhIntro').textContent = S.mode === 'eo' ? 'Even / Odd Dual Sync trades Even and Odd together, like two phones. Each side has its own take profit: when one side reaches it, that side stops and the other keeps trading until it reaches its own. It looks for a market that is close to 50 / 50.' : 'Set your stake, take profit and stop loss, then press start.';
    { const tl = document.querySelector('label[for=mhTP]'), sl = document.querySelector('label[for=mhSL]'); if (tl && sl) { tl.textContent = S.mode === 'eo' ? 'Take profit on each side (USD)' : 'Take profit (USD)'; sl.textContent = S.mode === 'eo' ? 'Stop loss on each side (USD)' : 'Stop loss (USD)'; } }
  }
  $('mhStake').value = store.get('itc_mh_stake', 1); if ($('mhTicks')) { $('mhTicks').value = String(Math.max(2, Math.min(5, store.get('itc_mh_ticks3', 2)))); $('mhTicks').addEventListener('change', () => { paintPlan(); }); }
  $('mhMode').addEventListener('change', () => { if (S.running) { $('mhMode').value = S.mode; return; } S.mode = ['ou', 'ud', 'hl', 'eo'].includes($('mhMode').value) ? $('mhMode').value : 'hedge'; applyModeUi(); S.plan = planFor(); paintPlan(); paintResults(); });
  $('mhStake').addEventListener('input', () => { paintPlan(); paintResults(); });
  applyModeUi(); paintPlan(); paintResults();
  window.ITC_HUNTER = { planFor, state: S, pick, candidates };
})();
