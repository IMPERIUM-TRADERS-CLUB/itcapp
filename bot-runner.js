// ITC bot runner: executes bots with real Deriv contracts on the selected account, driven by live ticks.
(() => {
  'use strict';
  const O = (side, barrier, extra) => ({ contract: 'overunder', side, barrier, ...extra });
  // Strategy specs for the bundled bots (same rules as their descriptions).
  const SPECS = {
    itc_runs: { contract: 'runs', hedge: true, side: 'RUNHIGH', duration: 2, kindLock: true },
    itc_diff: { contract: 'matchesdiffers', side: 'DIFFER', randomBarrier: [0, 9], kindLock: true },
    itc_under: O('UNDER', 8, { randomBarrier: [7, 9], recovery: { barrier: 7 } }),
    itc_over: O('OVER', 1, { randomBarrier: [0, 2], recovery: { barrier: 2 } }),
    itc_over_recovery: O('OVER', 2, { recovery: { barrier: 3 }, recoveryEntry: { kind: 'streak', count: 3, test: 'above', threshold: 3 } }),
    signal_autobot: { contract: 'evenodd', side: 'EVEN', entry: { kind: 'streak', count: 3, test: 'odd', then: 'even' } },
    // ITC Over Under Destroyer: Over 1 and Under 8 in blocks of 2 or 3 trades per side; after a loss it alternates Even, Odd, Even... until one wins, then goes back to the blocks.
    itc_destroyer: { contract: 'overunder', side: 'OVER', barrier: 1, locked: true, cycle: { seq: [{ side: 'OVER', barrier: 1 }, { side: 'UNDER', barrier: 8 }], perSide: [2, 3] }, recovery: { alternate: ['EVEN', 'ODD'] } },
    // ITC Even Odd Destroyer: 3 Even, then 3 Odd, then 3 Even... one trade after another (martingale on a loss, no side switch).
    itc_even_destroyer: { contract: 'evenodd', side: 'EVEN', locked: true, cycle: { seq: [{ side: 'EVEN' }, { side: 'ODD' }], perSide: 3 } },
    // ITC Apex Strike: no entry condition. Press Run and it trades at once. Every trade is a 2-tick contract: the entry is one tick and the NEXT tick is the exit that decides the win (on Deriv a 1-tick contract has the same entry and exit spot, so 2 ticks is what gives a different exit);
    // the next trade only starts on a fresh tick AFTER the last exit, so a trade's entry is never the previous trade's exit tick.
    itc_echo: O('OVER', 2, { echo: true, duration: 2, ui: ['side', 'digit'] }),
    itc_automax: O('OVER', 2, { locked: true, recovery: { barrier: 3 }, scan: { digit: 2, min: 72, window: 100 } }),
    my_phoenix: O('OVER', 1, {}),
    my_over1: O('OVER', 1, { recovery: { barrier: 3 } }),
    my_under8: O('UNDER', 8, { recovery: { barrier: 7 } }),
    my_evenodd: { contract: 'evenodd', side: 'EVEN', kindLock: true },
    my_entry: O('UNDER', 8, { entry: { kind: 'digit', digit: 9 }, ui: ['side', 'digit', 'entry'] }),
    my_scannerbot: { contract: 'overunder', side: 'OVER', barrier: 2, ui: ['side', 'digit', 'bulk'], bulkN: 3, bulkDefault: false },
    my_markettype: { contract: 'overunder', side: 'OVER', barrier: 1, ui: ['side', 'digit', 'bulk'], bulkN: 2, bulkDefault: true }
  };
  const KIND = { 'Even / Odd': 'evenodd', 'Over / Under': 'overunder', 'Rise / Fall': 'risefall', 'Matches / Differs': 'matchesdiffers' };
  const CT = { OVER: 'DIGITOVER', UNDER: 'DIGITUNDER', EVEN: 'DIGITEVEN', ODD: 'DIGITODD', MATCH: 'DIGITMATCH', DIFFER: 'DIGITDIFF', RISE: 'CALL', FALL: 'PUT' };
  // Full market name for the journal, e.g. 1HZ100V -> Volatility 100 (1s) Index
  const mname = s => { s = String(s || ''); let m;
    if ((m = s.match(/^1HZ(\d+)V$/))) return 'Volatility ' + m[1] + ' (1s) Index'; if ((m = s.match(/^R_(\d+)$/))) return 'Volatility ' + m[1] + ' Index';
    if ((m = s.match(/^JD(\d+)$/))) return 'Jump ' + m[1] + ' Index'; if ((m = s.match(/^BOOM(\d+)N?$/))) return 'Boom ' + m[1] + ' Index'; if ((m = s.match(/^CRASH(\d+)N?$/))) return 'Crash ' + m[1] + ' Index';
    if ((m = s.match(/^stpRNG(\d*)$/))) return 'Step ' + (m[1] ? m[1] + ' ' : '') + 'Index'; return s; };
  const custom = {};
  let run = null;

  // Market type / side the person changed on the builder (boxes or canvas blocks) apply to EVERY bot, not only the two scanner bots.
  const SIDE_KIND = { RUNHIGH: 'runs', RUNLOW: 'runs', BOTH: 'runs', OVER: 'overunder', UNDER: 'overunder', EVEN: 'evenodd', ODD: 'evenodd', MATCH: 'matchesdiffers', DIFFER: 'matchesdiffers', RISE: 'risefall', FALL: 'risefall' };
  const FIRST_SIDE = { runs: 'RUNHIGH', overunder: 'OVER', evenodd: 'EVEN', risefall: 'RISE', matchesdiffers: 'MATCH' };
  const MIRROR = { OVER: 'UNDER', UNDER: 'OVER', EVEN: 'ODD', ODD: 'EVEN' };
  function applyOverride(spec, ov) {
    if (!ov) return;
    if (ov.kind === 'runs') {   // Only Ups / Only Downs (or both together)
      spec.contract = 'runs'; ['recovery', 'recoveryEntry', 'randomBarrier', 'entry', 'barrier'].forEach(k => { delete spec[k]; });
      spec.hedge = ov.side === 'BOTH'; spec.side = ov.side === 'RUNLOW' ? 'RUNLOW' : 'RUNHIGH'; spec.duration = Math.max(2, Math.min(5, Math.floor(spec.duration) || 5)); return;
    }
    if (spec.contract === 'runs' && !(ov.kind && FIRST_SIDE[ov.kind])) return;
    const m9 = d => 9 - d;
    if (ov.kind && ov.kind !== spec.contract && FIRST_SIDE[ov.kind]) {   // different market type: start clean for that type
      spec.contract = ov.kind;
      ['recovery', 'recoveryEntry', 'randomBarrier', 'hedge', 'cycle'].forEach(k => { delete spec[k]; });
      if (spec.entry && spec.entry.kind !== 'digit') delete spec.entry;
      spec.side = ov.side && SIDE_KIND[ov.side] === ov.kind ? ov.side : FIRST_SIDE[ov.kind];
      spec.duration = ov.kind === 'risefall' ? 5 : (spec.echo ? 2 : 1);
      spec.barrier = ov.kind === 'overunder' ? (spec.side === 'UNDER' ? 8 : 1) : ov.kind === 'matchesdiffers' ? 5 : undefined;
      if (Number.isFinite(ov.digit) && (ov.kind === 'overunder' || ov.kind === 'matchesdiffers')) spec.barrier = ov.kind === 'overunder' ? (spec.side === 'UNDER' ? Math.max(1, Math.min(9, ov.digit)) : Math.max(0, Math.min(8, ov.digit))) : Math.max(0, Math.min(9, ov.digit));   // the prediction digit you picked, not the default
      return;
    }
    if (!spec.cycle && ov.side && SIDE_KIND[ov.side] === spec.contract && ov.side !== spec.side) {   // same type, other side (Over <-> Under, Even <-> Odd): mirror the bot's digits
      if (MIRROR[ov.side] === spec.side) {
        if (Number.isFinite(spec.barrier)) spec.barrier = m9(spec.barrier);
        if (Array.isArray(spec.randomBarrier)) spec.randomBarrier = [m9(spec.randomBarrier[1]), m9(spec.randomBarrier[0])];
        if (spec.recovery && Number.isFinite(spec.recovery.barrier)) spec.recovery = { ...spec.recovery, barrier: m9(spec.recovery.barrier) };
        if (spec.recoveryEntry) spec.recoveryEntry = { ...spec.recoveryEntry, test: spec.recoveryEntry.test === 'above' ? 'below' : spec.recoveryEntry.test === 'below' ? 'above' : spec.recoveryEntry.test, threshold: Number.isFinite(spec.recoveryEntry.threshold) ? m9(spec.recoveryEntry.threshold) : spec.recoveryEntry.threshold };
        if (spec.entry && spec.entry.kind === 'digit') spec.entry = { ...spec.entry, digit: m9(spec.entry.digit) };
        if (spec.entry && spec.entry.kind === 'streak' && spec.contract === 'evenodd') { const f = t => (t === 'odd' ? 'even' : t === 'even' ? 'odd' : t); spec.entry = { ...spec.entry, test: f(spec.entry.test), then: spec.entry.then ? f(spec.entry.then) : spec.entry.then }; }
      }
      spec.side = ov.side;
    }
    if (Number.isFinite(ov.digit) && (spec.contract === 'overunder' || spec.contract === 'matchesdiffers')) {   // the digit you typed is the one that trades
      const d = Math.floor(ov.digit);
      spec.barrier = spec.contract === 'overunder' ? (spec.side === 'UNDER' ? Math.max(1, Math.min(9, d)) : Math.max(0, Math.min(8, d))) : Math.max(0, Math.min(9, d));
      delete spec.randomBarrier;
    }
  }

  function entryOk(e, digits) {
    if (!e) return true;
    const last = digits[digits.length - 1];
    if (e.kind === 'digit') return last === e.digit;
    if (e.kind === 'streak') {
      const n = e.count, then = e.then, need = then ? n + 1 : n;
      if (digits.length < need) return false;
      const seq = then ? digits.slice(-need, -1) : digits.slice(-need);
      const pass = d => e.test === 'above' ? d > e.threshold : e.test === 'below' ? d < e.threshold : e.test === 'odd' ? d % 2 === 1 : d % 2 === 0;
      if (!seq.every(pass)) return false;
      return !then || (then === 'even' ? last % 2 === 0 : last % 2 === 1);
    }
    return true;
  }

  // ---- Quick strategy staking plans: how the next stake is worked out after a win or a loss ----
  const r2 = x => Math.max(0.35, Math.round(x * 100) / 100);
  function planStep(st, plan, won, profit, stakeUsed) {
    const b = st.base, size = Math.max(1, Number(plan.size) || 2), unit = Math.max(0.01, Number(plan.unit) || 1);
    switch (plan.kind) {
      case 'martingale': st.stake = won ? b : r2(st.stake * size); break;                       // double (x size) after a loss, back to the first stake after a win
      case 'rmartingale': st.stake = won ? r2(st.stake * size) : b; break;                      // the opposite: grow after a win, back to the first stake after a loss
      case 'dalembert': st.stake = won ? r2(Math.max(b, st.stake - unit)) : r2(st.stake + unit); break;       // unit = the dollar amount you typed
      case 'rdalembert': st.stake = won ? r2(st.stake + unit) : r2(Math.max(b, st.stake - unit)); break;
      case 'oscar': {   // aim for a profit of one unit per cycle: same stake after a loss, one unit more after a win (never more than needed), reset when the cycle target is reached
        const target = unit; st.cyc = (st.cyc || 0) + profit;
        if (st.cyc >= target - 1e-9) { st.cyc = 0; st.stake = b; }
        else if (won) { const rate = stakeUsed > 0 ? profit / stakeUsed : 0, need = target - st.cyc, cap = rate > 0 ? need / rate : st.stake + target; st.stake = r2(Math.max(b, Math.min(st.stake + target, cap))); }
        break;
      }
      case 's1326': { const seq = [1, 3, 2, 6]; st.step = won ? ((st.step || 0) + 1) % 4 : 0; st.stake = r2(b * seq[st.step]); break; }   // 1 -> 3 -> 2 -> 6 on a winning streak, back to 1 after a loss or after the 4th win
    }
  }
  function start(o) {
    const T = window.ITC_TRADE, A = window.ITC_DERIV_ACCOUNT;
    if (run) return { error: 'A bot is already running.' };
    if (!T || !T.ready()) return { error: 'Log in with Deriv to run a bot.' };
    const base = SPECS[o.botId] || custom[o.botId]; if (base && base.locked) { o = { ...o, side: undefined, digit: undefined, prediction: undefined, predictionRange: undefined, recoveryPrediction: undefined, contract: undefined, override: undefined }; }
    // Even Odd Bot, Twin Strike and Differs Smart Cycle keep their own market type (and Differs Smart Cycle its random digit 0-9) on the first click; they only change when YOU change the contract type or the digit.
    // Without a change from you, none of the side / digit / prediction / contract boxes or canvas values can alter these bots.
    if (base && base.kindLock && !(o.override && (o.override.userKind || o.override.userDigit))) { o = { ...o, side: undefined, digit: undefined, prediction: undefined, predictionRange: undefined, recoveryPrediction: undefined, contract: undefined }; }
    if (base && base.kindLock && o.override && !o.override.userKind) { const ovr = o.override; o = { ...o, override: { sym: ovr.sym, kind: ovr.kind === base.contract ? ovr.kind : undefined, side: SIDE_KIND[ovr.side] === base.contract ? ovr.side : undefined, digit: ovr.userDigit ? ovr.digit : undefined } }; }
    const spec = base ? { ...base } : null;
    if (!spec) return { error: 'This bot is imported XML. It can be viewed but not executed. Use a library bot or build one with the AI bot maker.' };
    if (o.botId === 'my_markettype' || o.botId === 'my_scannerbot') {
      const k = KIND[o.contract] || 'evenodd'; spec.contract = k; spec.side = o.side || spec.side;
      spec.barrier = (k === 'overunder' || k === 'matchesdiffers') ? Number(o.digit) : undefined; spec.duration = k === 'risefall' ? 5 : 1;
    } else if (o.side && spec.ui && spec.ui.includes('side')) { spec.side = o.side; if (o.digit !== undefined) spec.barrier = Number(o.digit); }
    // The two Destroyer bots trade exactly as programmed (Even/Odd blocks, or Over 1 / Under 8 blocks): the market type, side and digit boxes never change them.
    if (o.override && spec.locked) { o.override = { sym: o.override.sym }; }
    else if (o.override && o.botId !== 'my_markettype' && o.botId !== 'my_scannerbot') applyOverride(spec, o.override);
    if (spec.locked) { o.side = undefined; o.digit = undefined; o.prediction = undefined; o.predictionRange = undefined; o.recoveryPrediction = undefined; }
    // Prediction digits you changed on the canvas (normal and recovery) replace the bot's built-in ones.
    if (Array.isArray(o.predictionRange) && (spec.contract === 'overunder' || spec.contract === 'matchesdiffers')) { spec.randomBarrier = [o.predictionRange[0], o.predictionRange[1]]; }
    if (Number.isFinite(o.prediction) && (spec.contract === 'overunder' || spec.contract === 'matchesdiffers')) { spec.barrier = o.prediction; delete spec.randomBarrier; }
    if (Number.isFinite(o.recoveryPrediction) && spec.recovery) spec.recovery = { ...spec.recovery, barrier: o.recoveryPrediction };
    if (o.entryDigit !== undefined && spec.entry && spec.entry.kind === 'digit') spec.entry = { ...spec.entry, digit: Number(o.entryDigit) };
    if (Number.isFinite(o.duration)) { if (spec.contract === 'risefall') spec.duration = Math.max(1, Math.min(10, Math.floor(o.duration))); else if (spec.contract === 'runs') spec.duration = Math.max(2, Math.min(5, Math.floor(o.duration))); }
    const bulkN = o.bulk ? Math.max(2, Math.min(10, Math.floor(o.bulkN) || 3)) : 1;
    const rb = spec.randomBarrier; if (rb && !Array.isArray(rb)) spec.randomBarrier = [rb.from, rb.to];
    let sym = o.symbol || spec.symbol || '1HZ100V';
    const st = { spec, base: Math.max(0.35, Number(o.stake) || 1), mult: (o.martingale === false || spec.contract === 'runs') ? 1 : (Number(o.multiplier) || spec.martingale || 2), entered: false, maxLosses: o.maxLosses == null ? 0 : Math.max(0, Math.floor(Number(o.maxLosses)) || 0), lossRun: 0, tp: Number(o.tp) || 0, sl: Number(o.sl) || 0, stake: 0, profit: 0, n: 0, recovering: false, busy: false, stopped: false, digits: [] };
    st.stake = st.base;
    const log = (m, s) => o.log && o.log(m, s || 'LIVE');
    const finish = why => {
      if (st.stopped) return; st.stopped = true; run = null; window.removeEventListener('itc:trade-halt', st.haltFn); if (window.ITC_LOCK) window.ITC_LOCK.release('Bot Runner');
      clearInterval(st.watch); window.removeEventListener('itc:trade-wait', st.waitFn);
      if (st.subId) try { A.request({ forget: st.subId }); } catch (_) {}
      log(why + ' · ' + st.n + ' runs · P/L ' + st.profit.toFixed(2), 'STOPPED'); o.done && o.done(why);
      const kind = /^Take profit/.test(why) ? 'win' : /^Stop loss/.test(why) ? 'loss' : (/^Consecutive losses/.test(why) ? 'loss' : '');
      if (kind && window.ITC_BOTMSG) window.ITC_BOTMSG.show({ kind, why, profit: st.profit, bot: o.name || '' });
    };
    // A trade that never reports back used to freeze the bot (busy forever, Run did nothing). Wait for the normal result; if it is late, ask Deriv for the contract directly.
    const settleSafe = c => new Promise((resolve, reject) => {
      let done = false; const end = (fn, v) => { if (done) return; done = true; clearInterval(iv); clearTimeout(to); fn(v); };
      c.settled.then(v => end(resolve, v), e => end(reject, e));
      const t0 = Date.now(); let asking = false;
      const iv = setInterval(async () => {
        if (done || st.stopped || Date.now() - t0 < 6000 || asking) return; asking = true;
        try {
          const r = await A.request({ proposal_open_contract: 1, contract_id: c.id }), q = r && r.proposal_open_contract;
          if (q && (q.is_sold || q.is_expired || q.status === 'won' || q.status === 'lost')) end(resolve, { ...c, sell: Number(q.sell_price) || 0, profit: Number(q.profit), won: Number(q.profit) > 0 });
        } catch (_) {} asking = false;
      }, 2500);
      const to = setTimeout(() => end(reject, new Error('Deriv did not report the result of a trade in time. Check Transactions on Deriv, then press Run again.')), 90000);
    });
    const blockLen = c => { const a = c.perSide; return Array.isArray(a) ? a[Math.floor(Math.random() * a.length)] : (Number(a) || 2); };
    const pick = () => {
      const sp = st.spec, rec = st.recovering && sp.recovery;
      st.pickedRec = Boolean(rec);
      if (rec && Array.isArray(sp.recovery.alternate)) { const a = sp.recovery.alternate; return { side: a[(st.recIdx || 0) % a.length], barrier: undefined }; }
      if (sp.cycle && sp.contract === 'evenodd') { if (st.blockLen == null) { st.cycSide = 0; st.cycN = 0; st.blockLen = blockLen(sp.cycle); } return { side: sp.cycle.seq[st.cycSide === 0 ? 0 : 1].side, barrier: undefined }; }
      if (sp.cycle) { if (st.blockLen == null) { st.cycSide = 0; st.cycN = 0; st.blockLen = blockLen(sp.cycle); } const c = sp.cycle.seq[st.cycSide === 0 ? 0 : 1]; return { side: c.side, barrier: c.barrier }; }
      let b = rec && sp.recovery.barrier !== undefined ? sp.recovery.barrier : sp.barrier;
      if (!rec && sp.randomBarrier) b = sp.randomBarrier[0] + Math.floor(Math.random() * (sp.randomBarrier[1] - sp.randomBarrier[0] + 1));
      const side = rec && sp.recovery.side ? sp.recovery.side : sp.side;
      return { side, barrier: b };
    };
    async function onTick(msg) {
      if (st.stopped) return true;
      const t = msg.tick; if (!t) return false;
      st.subId = st.subId || (msg.subscription && msg.subscription.id); st.ticks = (st.ticks || 0) + 1; st.lastTick = Date.now(); st.retries = 0;
      if (t.symbol && t.symbol !== sym) return false;
      const dg = Number(Number(t.quote).toFixed(t.pip_size).slice(-1));
      st.digits.push(dg); st.digits = st.digits.slice(-20);
      if (st.spec.scan && st.win) { st.win.push(dg); st.win = st.win.slice(-st.spec.scan.window); }
      return attempt();
    }
    const share = list => 100 * list.filter(d => d > st.spec.scan.digit).length / (list.length || 1);
    // Automax: look through the markets, starting with the current one, and move to the first that meets the condition
    async function hunt() {
      if (st.hunting || st.stopped || Date.now() < (st.nextHunt || 0)) return;
      st.hunting = true;
      const all = ['R_10', 'R_25', 'R_50', 'R_75', 'R_100', '1HZ10V', '1HZ25V', '1HZ50V', '1HZ75V', '1HZ100V'], k = Math.max(0, all.indexOf(sym)), cfg = st.spec.scan;
      try {
        for (const s of all.slice(k).concat(all.slice(0, k))) {
          const r = await A.request({ ticks_history: s, count: cfg.window, end: 'latest', style: 'ticks' });
          if (st.stopped) return;
          const h = r && r.history; if (!h || !h.prices) continue;
          const pip = Number.isFinite(r.pip_size) ? r.pip_size : 2, list = h.prices.map(p => Number(Number(p).toFixed(pip).slice(-1))), pct = share(list);
          if (pct < cfg.min) continue;
          st.win = list; st.digits = list.slice(-20); log(mname(s) + ': ' + pct.toFixed(0) + '% over ' + cfg.digit + '. Trading here.', 'LIVE');
          if (s !== sym) { const old = st.subId; if (old) A.request({ forget: old }).catch(() => {}); sym = s; st.lastTick = Date.now(); if (window.ITC_SHOW) window.ITC_SHOW(mname(sym)); listen(); }
          return;
        }
        st.win = null; log('No market is at ' + cfg.min + '% over ' + cfg.digit + ' yet. Scanning again shortly.', 'LIVE');
      } catch (err) { log('Market scan failed: ' + (err.message || err) + '. Trying again.', 'ERROR'); }
      finally { st.hunting = false; st.nextHunt = Date.now() + 3000; }
    }
    async function attempt() {
      if (st.stopped) return true;
      if (st.paused) return false;   // paused: no new trades; a contract that is already open still finishes
      // Bot Builder bots trade ONE contract at a time (the next stake depends on the last result), whatever the Fast/Slow switch says.
      // Fast: the next trade goes in the moment the last one has settled (no waiting for another tick). Slow: one tick is let pass first.
      // (Only SpeedBot and the Bulk Trader bot place several trades at once.)
      if (st.busy) return false;   // no gap: the next trade goes in as soon as the last result is in (still at most one buy per tick)
      // One buy per price tick at most; wait while the connection is coming back, or for a few seconds after Deriv says "rate limit".
      if (st.lastBuyTick === st.ticks || Date.now() < (st.holdUntil || 0) || !T.ready()) return false;
      if (st.slowSkip > 0 && (st.spec.echo || (window.ITC_SPEED && window.ITC_SPEED() === 'slow'))) { st.slowSkip--; return false; }
      const sp = st.spec, e = st.recovering ? (sp.recoveryEntry || null) : (sp.entry || null);
      if (sp.scan && (!st.win || share(st.win) < sp.scan.min)) { hunt(); return false; }
      if (e && e.kind === 'digit' && !st.recovering && !e.each) {
        // Entry digit is a one-time trigger: the moment it appears the bot starts trading and keeps trading.
        if (!st.entered) { if (st.digits[st.digits.length - 1] !== e.digit) return false; st.entered = true; log('Entry digit ' + e.digit + ' appeared. Trading now.', 'LIVE'); }
      } else if (!entryOk(e, st.digits)) return false;
      st.busy = true; st.open = (st.open || 0) + 1; st.lastBuyTick = st.ticks;
      const { side, barrier } = pick();
      try {
        // Only Ups / Only Downs: both contracts (5 ticks) are bought together right after a tick; the round ends when both have finished.
        const runSides = sp.contract === 'runs' ? (sp.hedge ? ['RUNHIGH', 'RUNLOW'] : [sp.side]) : null, runDur = Math.max(2, Math.min(5, Math.floor(sp.duration) || 5));
        const params = { symbol: sym, contract_type: CT[side], amount: st.stake, duration: sp.duration || 1, barrier: sp.contract === 'evenodd' || sp.contract === 'risefall' || side === 'EVEN' || side === 'ODD' ? undefined : barrier };
        const tBuy = Date.now();
        const settled = runSides ? (runSides.length > 1 && T.tradePair ? await T.tradePair({ symbol: sym, contract_type: runSides[0], amount: st.stake, duration: runDur }, { symbol: sym, contract_type: runSides[1], amount: st.stake, duration: runDur }) : await Promise.allSettled(runSides.map(ct => T.trade({ symbol: sym, contract_type: ct, amount: st.stake, duration: runDur })))) : await Promise.allSettled(Array.from({ length: bulkN }, () => T.trade(params)));
        const placed = settled.filter(x => x.status === 'fulfilled').map(x => x.value);
        if (!placed.length) throw settled[0].reason;
        if (runSides && runSides.length > 1 && placed.length < runSides.length) { const bad = settled.map((x, i) => x.status === 'rejected' ? (runSides[i] === 'RUNHIGH' ? 'Only Ups' : 'Only Downs') + ': ' + ((x.reason && x.reason.message) || x.reason || 'rejected') : null).filter(Boolean); log('Only ' + placed.length + ' of ' + runSides.length + ' contracts could be bought this round \u00B7 ' + bad.join(' \u00B7 '), 'ERROR'); }
        if (Date.now() - tBuy > 2500) log('Deriv took ' + ((Date.now() - tBuy) / 1000).toFixed(1) + 's to confirm the buy (slow connection or Deriv rate limit)', 'LIVE');
        const results = await Promise.all(placed.map(c => settleSafe(c)));
        const runProfit = results.reduce((s, x) => s + x.profit, 0), won = runProfit > 0;
        if (st.stopped) { log('Late result after stop: ' + (won ? 'WIN ' : 'LOSS ') + runProfit.toFixed(2) + ' · ' + mname(sym) + ' (this trade was already open when the run ended)', won ? 'WON' : 'LOST'); o.onResult && o.onResult(results[0], st); st.open = Math.max(0, (st.open || 1) - 1); return true; }
        if (won) st.estWin = Math.max(runProfit, st.estWin || 0);
        st.n++; st.profit += runProfit;
        log((won ? 'WIN ' : 'LOSS ') + runProfit.toFixed(2) + ' · ' + mname(sym) + ' · ' + (runSides ? (runSides.length > 1 ? 'Only Ups + Only Downs · ' + runDur + ' ticks' : (runSides[0] === 'RUNHIGH' ? 'Only Ups' : 'Only Downs')) : side + (sp.contract === 'evenodd' || sp.contract === 'risefall' || side === 'EVEN' || side === 'ODD' ? '' : ' ' + barrier)) + (bulkN > 1 ? ' · bulk ' + placed.length + '/' + bulkN : '') + ' · stake ' + st.stake.toFixed(2) + ' · total ' + st.profit.toFixed(2) + ' · run ' + st.n, won ? 'WON' : 'LOST');
        if (st.pickedRec && sp.recovery && Array.isArray(sp.recovery.alternate)) st.recIdx = won ? 0 : (st.recIdx || 0) + 1;   // Even, Odd, Even... until a win
        else if (sp.cycle) { st.cycN = (st.cycN || 0) + 1; if (st.cycN >= st.blockLen) { st.cycSide = st.cycSide === 0 ? 1 : 0; st.cycN = 0; st.blockLen = blockLen(sp.cycle); const nx = sp.cycle.seq[st.cycSide === 0 ? 0 : 1]; log('Block done \u00B7 switching to ' + nx.side + (nx.barrier !== undefined ? ' ' + nx.barrier : '') + ' for the next ' + st.blockLen + ' trades', 'LIVE'); } if (!won) st.recIdx = 0; }
        if (sp.plan) { const used = st.stake; planStep(st, sp.plan, won, runProfit, used); st.lossRun = won ? 0 : st.lossRun + 1; }
        else if (won) { st.stake = st.base; st.recovering = false; st.lossRun = 0; } else { st.lossRun++; st.stake = Math.round(st.stake * st.mult * 100) / 100; st.recovering = Boolean(sp.recovery) || st.recovering; }
        o.onResult && o.onResult(results[0], st);
        if (st.tp && st.profit >= st.tp) return finish('Take profit reached'), true;
        if (st.sl && st.profit <= -st.sl) return finish('Stop loss reached'), true;
        if (sp.contract !== 'runs' && st.maxLosses > 0 && st.lossRun >= st.maxLosses) return finish('Consecutive losses limit reached (' + st.maxLosses + ' in a row)'), true;
      } catch (err) { log('Error: ' + (err.message || err), 'ERROR'); try { window.ITC_APP && window.ITC_APP.showToast && window.ITC_APP.showToast('Bot stopped: ' + String(err.message || err).slice(0, 160)); } catch (_) {} finish('Stopped on error'); return true; }
      st.open = Math.max(0, (st.open || 1) - 1); st.busy = st.open > 0; st.waitTick = 0; st.slowSkip = 0;   // no one-tick gap after a result
      // Fast, with no entry condition to wait for: buy again right away instead of waiting up to a second for the next tick
      const slow = st.spec.echo || (window.ITC_SPEED && window.ITC_SPEED() === 'slow'), needsEntry = st.recovering ? st.spec.recoveryEntry : st.spec.entry;
      if (!slow && !needsEntry && !st.stopped && !st.paused && !st.busy) setTimeout(attempt, 0);
      return false;
    }
    { const g = window.ITC_LOCK && window.ITC_LOCK.acquire('Bot Runner'); if (g && !g.ok) return { error: g.by + ' is running. Stop it first: only one bot can trade at a time.' }; }
    st.haltFn = e => finish('Stopped: ' + ((e.detail && e.detail.message) || 'trading halted.'));   // low balance or wrong account: stop and stay stopped
    window.addEventListener('itc:trade-halt', st.haltFn);
    { const chk = T.accountCheck && T.accountCheck(); if (chk && !chk.ok) { window.removeEventListener('itc:trade-halt', st.haltFn); if (window.ITC_LOCK) window.ITC_LOCK.release('Bot Runner'); return { error: chk.message }; } }
    // why no trade has gone in, in plain words (read by run-watch.js)
    const why = () => {
      if (!T.ready()) return { code: 'offline', text: 'the Deriv connection is not signed in. Reconnecting; if it stays, log out and log in again.' };
      if (!st.ticks || Date.now() - st.lastTick > 6000) return { code: 'noprice', text: 'no live prices are arriving for ' + mname(sym) + '. Check your internet or pick another market.' };
      if (st.busy) return { code: 'buying', text: 'waiting for Deriv to confirm the last buy or its result.' };
      if (Date.now() < (st.holdUntil || 0)) return { code: 'limit', text: 'Deriv asked us to slow down (rate limit). It will continue by itself.' };
      const e = st.recovering ? st.spec.recoveryEntry : st.spec.entry;
      if (e && !st.entered) return { code: 'entry', text: 'this bot is waiting for its entry signal' + (e.kind === 'digit' ? ' (digit ' + e.digit + ')' : '') + '.' };
      return { code: 'other', text: 'the bot is waiting for the next price.' };
    };
    run = { why, stop: () => finish('Stopped by you'), paused: () => Boolean(st.paused), togglePause: () => { st.paused = !st.paused; log(st.paused ? 'Paused \u00B7 no new trades until you resume' : 'Resumed \u00B7 trading again', 'LIVE'); return st.paused; } };
    // The price feed is tied to one Deriv connection. If that connection drops or goes silent, ask for the feed again (it used to stay "Bot running" with no trades).
    const listen = () => {
      const gen = st.gen = (st.gen || 0) + 1; st.subId = null;
      A.subscribe({ ticks: sym, subscribe: 1 }, m => {
        if (gen !== st.gen) return true;
        if (m && m.error && gen > 1) { log('Price feed not back yet: ' + (m.error.message || 'error'), 'ERROR'); return true; }
        if (m && m.error) { log('Deriv refused the tick feed for ' + sym + ': ' + (m.error.message || 'error'), 'ERROR'); try { window.ITC_APP && window.ITC_APP.showToast && window.ITC_APP.showToast('No price feed for ' + mname(sym) + ': ' + (m.error.message || 'error')); } catch (_) {} finish('Stopped: no price feed'); return true; }
        onTick(m); return st.stopped;
      });
    };
    const revive = async () => {
      if (st.stopped || st.paused || st.busy || st.reviving || Date.now() - st.lastTick < 6000) return;
      st.reviving = true; st.retries = (st.retries || 0) + 1; st.lastTick = Date.now();
      try {
        if (st.retries > 10) { finish('Stopped: no prices from Deriv. Check your connection, then press Run again'); return; }
        log('No new price for 6 seconds. Reconnecting the price feed\u2026', 'LIVE');
        const old = st.subId; if (old) A.request({ forget: old }).catch(() => {});
        if (st.retries > 2 && A.reconnect) await A.reconnect(); else if (A.ensureOpen) await A.ensureOpen();
        if (!st.stopped) listen();
      } catch (_) { /* offline: the next check tries again */ } finally { st.reviving = false; }
    };
    try {
      st.lastTick = Date.now(); if (window.ITC_SHOW) window.ITC_SHOW(mname(sym)); listen(); st.watch = setInterval(revive, 2000);
      st.waitFn = e => { if (/rate limit/i.test((e.detail && e.detail.message) || '')) st.holdUntil = Date.now() + 5000; };
      window.addEventListener('itc:trade-wait', st.waitFn);
      setTimeout(() => { if (!st.stopped && !st.ticks) log('Waiting for prices on ' + mname(sym) + ' (' + sym + '). No tick has arrived yet. If this stays, check your connection or pick another market.', 'ERROR'); }, 8000);
    }
    catch (e) { run = null; if (window.ITC_LOCK) window.ITC_LOCK.release('Bot Runner'); return { error: e.message || String(e) }; }
    const desc = spec.cycle ? spec.cycle.seq.map(c => c.side + (c.barrier !== undefined ? ' ' + c.barrier : '')).join(' / ') + ' in blocks of ' + (Array.isArray(spec.cycle.perSide) ? spec.cycle.perSide.join(' or ') : spec.cycle.perSide) + (spec.recovery && spec.recovery.alternate ? ' (recovery Even / Odd alternating)' : '') : spec.contract === 'runs' ? 'Only Ups / Downs' : spec.side + (spec.contract === 'overunder' || spec.contract === 'matchesdiffers' ? ' ' + (spec.randomBarrier ? spec.randomBarrier[0] + '-' + spec.randomBarrier[1] : spec.barrier) + (spec.recovery && spec.recovery.barrier !== undefined ? ' (recovery ' + spec.recovery.barrier + ')' : '') : '');
    log('Running ' + (o.name || o.botId) + ' on ' + sym + ' · ' + desc + ' with ' + (A.getStatus().account.account_type === 'real' ? 'REAL account' : 'DEMO account') + ' · stake ' + st.base + ' · take profit ' + (st.tp || 'off') + ' · stop loss ' + (st.sl || 'off'), 'LIVE');
    return { ok: true };
  }
  window.ITC_RUNNER = { start, stop: () => run && run.stop(), running: () => Boolean(run), why: () => (run ? run.why() : null), togglePause: () => (run ? run.togglePause() : false), paused: () => Boolean(run && run.paused()), specs: SPECS, custom };
})();

// ---- Win / loss messages shown by every bot ----
(() => {
  const WIN = [
    'Great discipline. You hit your target. Lock it in and keep earning in dollars, one smart trade at a time.',
    'Target reached. This is what a plan looks like. Stay patient, stay consistent and keep building.',
    'Profit secured. Consistency beats luck. Well done, and trade again when you are ready.'
  ];
  const LOSS = [
    'Losing rounds are part of trading. Take a breath, review your settings and come back stronger.',
    'You stayed in control and the stop loss did its job. Reset, adjust and try again when you are ready.',
    'Not this time. Every trader has these rounds. Keep your discipline and try again.'
  ];
  function show(d) {
    const A = window.ITC_DERIV_ACCOUNT, acc = A && A.getStatus().account, cur = (acc && acc.currency) || 'USD';
    const win = d.kind === 'win', amt = (d.profit >= 0 ? '+' : '-') + Math.abs(d.profit).toFixed(2) + ' ' + cur;
    const title = win ? (/^Take profit/.test(d.why) ? 'Take profit reached!' : 'Run complete: you are in profit!') : (/^Stop loss/.test(d.why) ? 'Stop loss reached' : /^Consecutive losses/.test(d.why) ? 'Stopped after ' + (d.why.match(/\((\d+)/) || [0, 3])[1] + ' losses in a row' : 'Run complete');
    const lines = win ? WIN : LOSS, msg = lines[Math.floor(Math.random() * lines.length)];
    if (window.ITC_APP && window.ITC_APP.addLog) window.ITC_APP.addLog(title + ' ' + amt, win ? 'WON' : 'LOST');
    if (document.getElementById('itcBotMsg')) document.getElementById('itcBotMsg').remove();
    const back = document.createElement('div'); back.className = 'itc-pop-back'; back.id = 'itcBotMsg'; back.setAttribute('role', 'dialog');
    back.innerHTML = '<div class="itc-pop itc-msg ' + (win ? 'win' : 'loss') + '"><div class="itc-pop-icon">' + (win ? '🎉' : '💪') + '</div><h3>' + title + '</h3><div class="itc-msg-amt">' + amt + '</div>' + (d.bot ? '<p class="itc-pop-note">' + d.bot.replace(/[<>&]/g, '') + '</p>' : '') + '<p>' + msg + '</p><button type="button" class="itc-pop-ok">' + (win ? 'Awesome' : 'Okay') + '</button></div>';
    if (win && d.profit > 0 && window.ITC_SHARE) {   // a win can be shared as a picture
      const ok = back.querySelector('.itc-pop-ok'), sb = document.createElement('button'); sb.type = 'button'; sb.className = 'itc-pop-share'; sb.textContent = '\uD83D\uDCE4 Share my win';
      sb.addEventListener('click', () => { try { window.ITC_SHARE.card({ title, profit: d.profit, bot: d.bot }); } catch (_) {} });
      if (ok) ok.parentNode.insertBefore(sb, ok);
    }
    back.addEventListener('click', e => { if (e.target === back || e.target.classList.contains('itc-pop-ok')) back.remove(); });
    document.body.appendChild(back);
    if (window.ITC_SOUND) setTimeout(() => (win ? window.ITC_SOUND.fanfare() : window.ITC_SOUND.sad()), 500);
  }
  window.ITC_BOTMSG = { show };
})();
