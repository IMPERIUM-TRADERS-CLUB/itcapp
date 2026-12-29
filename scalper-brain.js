// ITC EA scalper brain (V113). One brain, used by the app (practice mode) and by the 24/7 server runner (worker.js carries the same text between SCALP_BEGIN / SCALP_END).
// It decides: which timeframe to scalp (the bot picks, the higher timeframes only confirm), how big (auto lot), how much to risk
// (works from a $10 account, gets careful after losses), and how to take profit (small targets + a profit-only trailing lock).
// The stop loss starts fixed and, once a trade is in profit, only ever trails forward (break-even, then behind the peak); it is never loosened.
(function (root) {
  'use strict';
  function makeScalper(D) {
    const atrOf = D.atrOf, signalAt = D.signalAt;
    const ENTRY = [60, 300, 900], CONFIRM = [1800, 3600, 14400], CW = { 300: 0.6, 900: 0.8, 1800: 1, 3600: 1.5, 14400: 1 };
    const TF_NAME = { 60: '1m', 300: '5m', 900: '15m', 1800: '30m', 3600: '1H', 14400: '4H' };
    const ema = (cs, n) => { const k = 2 / (n + 1); let e = cs[0].c; for (let i = 1; i < cs.length; i++) e = cs[i].c * k + e * (1 - k); return e; };

    // +1 up, -1 down, 0 unclear: EMA20 vs EMA50 and price vs EMA20 on closed candles
    function trendOf(arr) {
      if (!arr || arr.length < 55) return 0;
      const closed = arr.slice(0, -1), e20 = ema(closed, 20), e50 = ema(closed, 50), c = arr[arr.length - 1].c;
      if (c >= e20 && e20 >= e50) return 1; if (c <= e20 && e20 <= e50) return -1; return 0;
    }
    // Short-term momentum from -6 (strongly down) to +6 (strongly up)
    function momentum(arr, price) {
      const n = arr.length; if (n < 55) return { m: 0, atr: 0 };
      const atr = atrOf(arr.slice(0, n - 1)) || 1e-9; let e20 = arr[0].c, e50 = arr[0].c, prev = e20;
      for (let i = 1; i < n; i++) { prev = e20; e20 = arr[i].c * (2 / 21) + e20 * (1 - 2 / 21); e50 = arr[i].c * (2 / 51) + e50 * (1 - 2 / 51); }
      let m = (price > e20 ? 1 : -1) + (e20 > prev ? 1 : -1) + (e20 > e50 ? 1 : -1);
      const l1 = arr[n - 2], l2 = arr[n - 3], cu = arr[n - 1];
      if (Math.abs(l1.c - l1.o) >= 0.3 * atr) m += l1.c > l1.o ? 1 : -1;
      if (Math.abs(l2.c - l2.o) >= 0.3 * atr) m += l2.c > l2.o ? 1 : -1;
      if (Math.abs(price - cu.o) >= 0.25 * atr) m += price > cu.o ? 1 : -1;
      return { m, atr };
    }
    // Double bottom (BUY) / double top (SELL) with a fresh neckline break
    function doublePattern(arr) {
      const n = arr.length; if (n < 60) return null;
      const atr = atrOf(arr.slice(0, n - 1)); if (!atr) return null;
      const last = n - 2, tol = 0.35 * atr, minH = 1.0 * atr, hs = [], ls = [];
      for (let i = Math.max(3, n - 60); i <= last - 3; i++) {
        let hi = true, lo = true;
        for (let k = 1; k <= 3; k++) { if (arr[i].h <= arr[i - k].h || arr[i].h < arr[i + k].h) hi = false; if (arr[i].l >= arr[i - k].l || arr[i].l > arr[i + k].l) lo = false; }
        if (hi) hs.push({ i, p: arr[i].h }); if (lo) ls.push({ i, p: arr[i].l });
      }
      const freshBreak = (from, neck, up) => { let idx = -1; for (let j = from + 1; j <= last; j++) { if (up ? arr[j].c > neck : arr[j].c < neck) { idx = j; break; } } if (idx < 0 || last - idx > 2) return false; for (let j = idx; j <= last; j++) if (up ? arr[j].c <= neck : arr[j].c >= neck) return false; return true; };
      if (ls.length >= 2) {
        const b2 = ls[ls.length - 1], b1 = ls[ls.length - 2], gap = b2.i - b1.i, mid = hs.filter(h => h.i > b1.i && h.i < b2.i);
        if (Math.abs(b1.p - b2.p) <= tol && gap >= 6 && gap <= 40 && mid.length) { const neck = Math.max(...mid.map(h => h.p)); if (neck - Math.max(b1.p, b2.p) >= minH && freshBreak(b2.i, neck, true)) return { side: 'BUY', name: 'Double bottom', str: 3 }; }
      }
      if (hs.length >= 2) {
        const t2 = hs[hs.length - 1], t1 = hs[hs.length - 2], gap = t2.i - t1.i, mid = ls.filter(l => l.i > t1.i && l.i < t2.i);
        if (Math.abs(t1.p - t2.p) <= tol && gap >= 6 && gap <= 40 && mid.length) { const neck = Math.min(...mid.map(l => l.p)); if (Math.min(t1.p, t2.p) - neck >= minH && freshBreak(t2.i, neck, false)) return { side: 'SELL', name: 'Double top', str: 3 }; }
      }
      return null;
    }
    // newest still-valid support/resistance / trend-line signal in the last 5 closed candles (a scalp must not chase: price may have run at most 1.2 ATR)
    function freshSignal(arr) {
      if (!arr || arr.length < 55) return null;
      const price = arr[arr.length - 1].c, last = arr.length - 2;
      for (let j = last; j >= Math.max(40, last - 4); j--) {
        const s = signalAt(arr, j); if (!s) continue;
        const dir = s.side === 'BUY' ? 1 : -1, moved = (price - s.price) * dir;
        if (moved < -0.45 * s.atr || moved > 1.2 * s.atr) return null;
        if (dir > 0 ? price <= s.sl : price >= s.sl) return null;
        return { side: s.side, why: s.why, q: s.q || 1, atr: s.atr, price: s.price, t: s.t, age: last - j };
      }
      return null;
    }
    // ---- v266 additions ----
    // "Pullback ended": buy the dip inside an established uptrend / sell the rally inside a downtrend. On practice data this was right more often than the
    // plain support/resistance signals (63 to 69% against 61%). It only fires in a real trend (straight-line travel over 30 candles >= 0.40, EMA20 above/below EMA50 and leaning).
    function pullbackEntry(arr) {
      const n = arr.length; if (n < 60) return null; const j = n - 2, closed = arr.slice(0, j + 1), atr = atrOf(closed); if (!atr) return null;
      const c = arr[j], p = arr[j - 1], e20 = ema(closed, 20), e50 = ema(closed, 50), e5 = ema(closed, 5), e5p = ema(closed.slice(0, -1), 5), e20b = ema(closed.slice(0, -8), 20);
      let path = 0; for (let i = j - 29; i <= j; i++) path += Math.abs(arr[i].c - arr[i - 1].c);
      const eff = path ? Math.abs(arr[j].c - arr[j - 30].c) / path : 0; if (eff < 0.40) return null;
      const up = e20 > e50 && e20 - e20b > 0.15 * atr, dn = e20 < e50 && e20 - e20b < -0.15 * atr;
      const lo4 = Math.min(...arr.slice(j - 4, j).map(x => x.l)), hi4 = Math.max(...arr.slice(j - 4, j).map(x => x.h)), body = Math.abs(c.c - c.o);
      if (up && c.c > c.o && body >= 0.6 * atr && c.c > p.h && lo4 < e20 + 0.3 * atr && c.c > e20 && e5 > e5p) return { side: 'BUY', name: 'Pullback ended', sl: lo4 - 0.2 * atr, atr, price: arr[n - 1].c, t: c.t };
      if (dn && c.c < c.o && body >= 0.6 * atr && c.c < p.l && hi4 > e20 - 0.3 * atr && c.c < e20 && e5 < e5p) return { side: 'SELL', name: 'Rally ended', sl: hi4 + 0.2 * atr, atr, price: arr[n - 1].c, t: c.t };
      return null;
    }
    // News pause. events: [{ name, at (ms), before (min), after (min) }] typed in by the person (NFP, FOMC, CPI ...). Returns the event we are inside, or null.
    function newsBlock(events, now) {
      if (!Array.isArray(events)) return null;
      for (const e of events) { const at = Number(e && e.at); if (!at) continue; const b = Math.max(0, Number(e.before) || 15) * 60000, a = Math.max(0, Number(e.after) || 15) * 60000; if (now >= at - b && now <= at + a) return { name: String(e.name || 'News').slice(0, 30), at, until: at + a, starts: at - b }; }
      return null;
    }
    // Mode from drawdown (equity below its own peak): the bot gets smaller and pickier as the account goes negative.
    function riskMode(equity, peak, st, now) {
      const dd = peak > 0 ? Math.max(0, (peak - equity) / peak) : 0; st = st || {};
      if (dd < 0.1) st.cooled = false;
      if (dd >= 0.3) return { name: 'stop', dd, stop: true, riskMul: 0, minScore: 99, tpMul: 0.5, maxOpenMul: 0, confirmAll: true, note: 'Equity is ' + Math.round(dd * 100) + '% below its peak: new trades stopped to protect the account.' };
      if (dd >= 0.2 && !st.cooled) { if (!st.coolUntil || st.coolUntil < now) st.coolUntil = now + 30 * 60 * 1000; if (now < st.coolUntil) return { name: 'cool-off', dd, pause: true, riskMul: 0, minScore: 99, tpMul: 0.6, maxOpenMul: 0, confirmAll: true, note: 'Account is ' + Math.round(dd * 100) + '% down: resting new entries for a few minutes, then restarting smaller.' }; st.cooled = true; }
      if (dd >= 0.2) return { name: 'recovery', dd, riskMul: 0.35, minScore: 5, tpMul: 0.6, maxOpenMul: 0.34, confirmAll: true, note: 'Recovery mode: smallest trades, only the strongest confirmed setups.' };
      if (dd >= 0.1) return { name: 'recovery', dd, riskMul: 0.5, minScore: 4.2, tpMul: 0.7, maxOpenMul: 0.5, confirmAll: true, note: 'Recovery mode: smaller trades, only strongly confirmed setups.' };
      if (dd >= 0.05) return { name: 'careful', dd, riskMul: 0.7, minScore: 3.4, tpMul: 0.85, maxOpenMul: 0.67, confirmAll: false, note: 'Careful mode: a little smaller and pickier after a drawdown.' };
      return { name: 'normal', dd, riskMul: 1, minScore: 2.6, tpMul: 1, maxOpenMul: 1, confirmAll: false, note: '' };
    }
    // feeds: { [granularity seconds]: candles }. opts: { minScore, pen: {tf: penalty}, confirmAll }. Returns the best timeframe + side, or null (and `why`).
    function pick(feeds, opts) {
      opts = opts || {}; const minScore = opts.minScore || 2.6, pen = opts.pen || {};
      const only = opts.only || 0, auto = !!opts.auto && !only, ALLTF = [60, 300, 900, 1800, 3600, 14400], confs = only ? ALLTF.filter(t => t > only) : auto ? ALLTF.slice(1) : CONFIRM, entries = only ? [only] : auto ? [60, 300, 900, 1800, 3600] : ENTRY;
      const confsOf = tf => only || auto ? ALLTF.filter(t => t > tf) : CONFIRM;   // auto: every entry timeframe is confirmed by the bigger ones   // only: the one timeframe the person chose
      const confirmTrend = {}; confs.forEach(tf => { const a = feeds[tf]; if (a && a.length >= 55) { let t = trendOf(a); if (!t) { const s = freshSignal(a); if (s) t = s.side === 'BUY' ? 1 : -1; } confirmTrend[tf] = t; } });
      const haveConfirm = Object.keys(confirmTrend).length;
      let best = null; const table = [];
      entries.forEach((tf, ei) => {
        const arr = feeds[tf]; if (!arr || arr.length < 55) return;
        const price = arr[arr.length - 1].c, sig = freshSignal(arr), dp = doublePattern(arr), tr = trendOf(arr), mo = momentum(arr, price), pb = pullbackEntry(arr);
        let side = '', base = 0, why = '';
        if (sig) { side = sig.side; base = 3 + (sig.q >= 3 ? 0.5 : 0); why = sig.why; if (dp && dp.side === side) { base += 1; why += ' + ' + dp.name.toLowerCase(); } }
        else if (dp) { side = dp.side; base = 3.2; why = dp.name; }
        else if (pb) { side = pb.side; base = 3.1; why = pb.name; }
        else if (tr && Math.abs(mo.m) >= 3 && mo.m * tr > 0) { side = tr > 0 ? 'BUY' : 'SELL'; base = 2.3; why = 'Momentum with the trend'; }
        else if (Math.abs(mo.m) >= 4) { side = mo.m > 0 ? 'BUY' : 'SELL'; base = 2.1; why = 'Strong momentum'; }
        if (!side) return;
        const dir = side === 'BUY' ? 1 : -1; let score = base, cs = 0, agree = 0, against = 0;
        const mm = mo.m * dir; score += mm >= 4 ? 1.5 : mm >= 2 ? 1 : mm <= -3 ? -2 : 0;
        confsOf(tf).forEach(ct => { const t = confirmTrend[ct]; if (t === undefined) return; if (t === dir) { cs += CW[ct] || 0.8; agree++; } else if (t === -dir) { cs -= 1.2 * (CW[ct] || 0.8); against++; } });
        const up = !only && !auto && ENTRY[ei + 1] && feeds[ENTRY[ei + 1]] && trendOf(feeds[ENTRY[ei + 1]]);   // the next bigger entry timeframe also has a say
        if (up === dir) cs += 0.8; else if (up === -dir) cs -= 1;
        score += cs + [0.4, 0.3, 0.1][ei] || 0.1 - (pen[tf] || 0);
        const ok = opts.confirmAll ? (against === 0 && agree >= 1) : true;   // higher timeframes only raise or lower the score; they are required only while recovering from a drawdown
        const row = { tf, side, t: sig ? sig.t : arr[arr.length - 2].t, score: Number(score.toFixed(2)), why, atr: atrOf(arr.slice(0, -1)), price, conf: agree + '/' + haveConfirm + ' higher TFs agree', ok };
        table.push(row); if (ok && (!best || row.score > best.score)) best = row;
      });
      if (!best) return { ok: false, table, why: table.length ? 'Recovery mode: waiting for the higher timeframes to agree.' : (only ? 'No clear direction on the ' + TF_NAME[only] + ' timeframe yet.' : auto ? 'No clear direction on any timeframe yet.' : 'No clear direction on 1m, 5m or 15m yet.') };
      if (best.score < minScore) return { ok: false, table, why: 'Best setup (' + TF_NAME[best.tf] + ' ' + best.side + ') scores ' + best.score + ', needs ' + minScore + '.', best };
      return { ok: true, table, best };
    }
    // Auto lot / stop / target. Works from a $10 account: risk per trade shrinks to what the account can afford, and a market whose smallest lot is too big is skipped with a clear reason.
    function levelCfg(level) {   // Low / Medium / High risk: how big the lot is, how many trades may be open together, how picky the entry is, how fast it re-enters
      return level === 'low' ? { risk: 0.5, open: 0.67, score: 0.3, gap: 6000, name: 'Low' } : level === 'high' ? { risk: 2, open: 2, score: -0.5, gap: 2000, name: 'High' } : { risk: 1, open: 1, score: 0, gap: 4000, name: 'Medium' };
    }
    function entryGate(r, mode, ent) {   // how the bot starts: 'instant' = trade the current direction right away (once per market); 'wait' = only a brand-new signal that formed after Activate
      ent = ent || {};
      if (ent.mode === 'wait') { if (r.ok && r.best && !(r.best.t + r.best.tf > (ent.since || 0))) return { ok: false, table: r.table, best: r.best, why: 'Waiting for a new signal: the ' + r.best.side + ' already on the chart came before you pressed Activate.' }; if (!r.ok && !r.best && r.why) return { ...r, why: 'Waiting for the next signal. ' + r.why }; return r; }
      if (!r.ok && r.best && !ent.done && !mode.stop && !mode.pause) return { ok: true, table: r.table, best: r.best, instant: true };
      return r;
    }
    function maxOpenFor(equity, mode, opt) {
      const L = levelCfg(opt && opt.level), baseMax = equity < 50 ? 2 : equity < 200 ? 3 : 5;
      return Math.max(1, Math.round(baseMax * mode.maxOpenMul * L.open));
    }
    function minScoreFor(mode, opt) { return mode.name === 'normal' ? Math.max(2, mode.minScore + levelCfg(opt && opt.level).score) : mode.minScore; }   // High is more eager, Low pickier, only while the account is healthy
    function plan(sc, spec, equity, mode, fixed, opt) {
      opt = opt || {}; const L = levelCfg(opt.level);
      const atr = sc.atr * Math.min(1, Math.sqrt(300 / sc.tf)); if (!(atr > 0)) return { ok: false, why: 'Waiting for chart data to size the trade.' };
      if (opt.lot > 0) {   // the person typed their own lot size: that is the lot every trade opens with; the bot still decides the stop, the target and how many trades to hold
        const st = spec.step || 0.01; let lot = Math.floor(opt.lot / st + 1e-9) * st; lot = Number(Math.min(spec.max || 100, Math.max(spec.min || st, lot)).toFixed(3));
        const slD = fixed && fixed.sl > 0 ? fixed.sl / (lot * spec.size) : atr * 1.0, slMoney = lot * slD * spec.size;
        if (slMoney > Math.max(1, equity * 0.5)) return { ok: false, lot, why: 'Your lot size of ' + lot + ' would risk about $' + slMoney.toFixed(2) + ' per trade, more than half of this account. Lower the lot size.' };
        if ((opt.openRisk || 0) + slMoney > equity * 0.35) return { ok: false, lot, why: 'Holding enough trades at your lot size of ' + lot + '. New ones open as these close.' };
        const tpD = fixed && fixed.tp > 0 ? fixed.tp / (lot * spec.size) : atr * 0.5;
        return { ok: true, lot, slD, tpD, risk: slMoney, tpMoney: lot * tpD * spec.size, atr, fixedTp: !!(fixed && fixed.tp > 0), custom: true };
      }
      if (fixed && (fixed.tp > 0 || fixed.sl > 0)) {   // the person set the take profit and / or stop loss in dollars: the lot stays automatic and is sized to fit them
        const slM = fixed.sl > 0 ? fixed.sl : Math.max(0.1, fixed.tp * 1.5), tpM = fixed.tp > 0 ? fixed.tp : slM * 0.67, st = spec.step || 0.01;
        if (slM > Math.max(1, equity * 0.5)) return { ok: false, why: 'A $' + slM.toFixed(2) + ' stop loss is more than half of this account. Lower it.' };
        let lot = Math.floor(slM / (atr * spec.size) / st + 1e-9) * st; lot = Number(Math.min(spec.max || 100, Math.max(spec.min || st, lot)).toFixed(3));
        const slD = slM / (lot * spec.size), tpD = tpM / (lot * spec.size);
        if (slD < 0.25 * atr) return { ok: false, lot, why: 'Even the smallest lot is too big for a $' + slM.toFixed(2) + ' stop loss on this market right now. Raise the stop loss or try a cheaper market such as EUR/USD or V25.' };
        return { ok: true, lot, slD, tpD, risk: slM, tpMoney: tpM, atr, fixedTp: true };
      }
      const pct = equity < 30 ? 4 : equity < 100 ? 3 : 2, risk = Math.max(0.05, equity * pct / 100 * mode.riskMul * L.risk), step = spec.step || 0.01;
      const slD = atr * 1.0, cap = Math.min(spec.max || 100, Math.max(1, Math.floor(equity / 1000)) * (L.risk > 1 ? 2 : 1));
      const tpWant = Math.min(5 * L.risk, Math.max(0.2, equity * 0.03 * mode.tpMul * L.risk)), riskUse = Math.min(risk, tpWant * 1.6);   // a scalper keeps its stop close to its small target
      let lot = Math.floor(riskUse / (slD * spec.size) / step + 1e-9) * step; lot = Number(Math.min(cap, Math.max(spec.min || step, lot)).toFixed(3));
      const money = lot * slD * spec.size;
      if (money > Math.max(risk * 1.5, Math.min(equity * 0.06, risk * 3))) return { ok: false, lot, why: 'This account is too small for this market right now (the smallest lot would risk ' + money.toFixed(2) + '). Try ' + (opt.level === 'low' ? 'Medium risk or ' : '') + 'a cheaper market such as EUR/USD or V25.' };
      const tpMoney = tpWant;                                                       // about $2 on a $70 account, $3 on $100, $5 from about $170
      let tpD = tpMoney / (lot * spec.size); tpD = Math.min(0.8 * atr, Math.max(0.3 * atr, tpD));
      return { ok: true, lot, slD, tpD, risk, tpMoney: lot * tpD * spec.size, atr };
    }
    // True when the last closed candle (or the forming one) is turning hard against a position of direction dir (+1 buy / -1 sell)
    function reversal(arr, dir, atr, price) {
      const n = arr.length; if (n < 5 || !atr) return false;
      const c = arr[n - 2], p = arr[n - 3], cu = arr[n - 1], body = Math.abs(c.c - c.o), againstC = dir > 0 ? c.c < c.o : c.c > c.o;
      if (againstC && body >= 0.5 * atr && (dir > 0 ? c.c < p.o : c.c > p.o)) return true;                         // strong engulfing-type candle against us
      const formAgainst = dir > 0 ? cu.c < cu.o : cu.c > cu.o; if (formAgainst && Math.abs(cu.c - cu.o) >= 0.8 * atr) return true;
      const m = momentum(arr, price).m * dir; return m <= -3;
    }
    // Exit logic for one open position. pos: { side, entry, tpD, peak, chase, lock, ext }. Returns { peak, chase, lock, ext, action }
    // action: { type: 'close', why } | { type: 'tp', tpD } (move the profit target further out) | null. manage() also returns slTo: how far in profit the stop loss may trail to (forward only).
    function manage(pos, price, arr, atr) {
      const dir = pos.side === 'BUY' ? 1 : -1, fav = (price - pos.entry) * dir, out = { peak: Math.max(pos.peak || 0, fav), chase: !!pos.chase, lock: pos.lock || 0, ext: pos.ext || 0, slTo: null, action: null };
      const tpD = pos.tpD || 0.5 * atr, mo = momentum(arr, price).m * dir;
      // trailing stop loss: once the trade is half way to its target the stop moves to break-even and then follows the peak. It only ever moves in the trade's favour.
      if (out.peak >= 0.5 * tpD) out.slTo = Math.min(fav - 0.1 * atr, Math.max(0.1 * tpD, out.peak - Math.max(0.45 * atr, 0.6 * out.peak)));
      if (out.chase) {
        const gap = Math.max(0.3 * atr, 0.35 * out.peak);
        out.lock = Math.max(out.lock, out.peak - gap);                                                          // the profit lock only ever moves forward
        if (out.slTo !== null) out.slTo = Math.max(out.slTo, Math.min(out.lock, fav - 0.1 * atr));
        if (fav <= out.lock) out.action = { type: 'close', why: 'Profit lock · pulled back from the peak' };
        else if (reversal(arr, dir, atr, price)) out.action = { type: 'close', why: 'Reversal candle · profit banked' };
        else if (fav >= 0.85 * tpD && mo >= 3 && out.ext < 6) { out.ext++; out.action = { type: 'tp', tpD: fav + 0.6 * atr }; }
        return out;
      }
      if (fav >= 0.8 * tpD && mo >= 3 && fav < tpD * 1.05) { out.chase = true; out.lock = Math.max(0.5 * tpD, out.peak - Math.max(0.3 * atr, 0.35 * out.peak)); out.ext = 1; out.action = { type: 'tp', tpD: tpD + 0.6 * atr }; return out; }
      if (fav >= 0.4 * tpD && reversal(arr, dir, atr, price)) out.action = { type: 'close', why: 'Reversal candle · profit banked' };
      return out;
    }
    return { ENTRY, CONFIRM, TF_NAME, trendOf, momentum, doublePattern, freshSignal, pullbackEntry, newsBlock, riskMode, pick, plan, reversal, manage, levelCfg, maxOpenFor, minScoreFor, entryGate };
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = { makeScalper };
  else root.ITCScalperBrain = { makeScalper };
})(typeof window !== 'undefined' ? window : globalThis);
