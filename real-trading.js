// ITC real trading: instant proposal -> buy on the authorised Deriv session. No confirmation screens.
(() => {
  'use strict';
  const toast = t => window.ITC_APP && window.ITC_APP.showToast ? window.ITC_APP.showToast(t) : console.log(t);
  const money = (v, c) => (Number.isFinite(Number(v)) ? Number(v).toFixed(2) : '-') + (c ? ' ' + c : '');
  const acct = () => (window.ITC_DERIV_ACCOUNT && window.ITC_DERIV_ACCOUNT.getStatus().account) || null;
  const authed = () => { const A = window.ITC_DERIV_ACCOUNT; return Boolean(A && A.getStatus().authorized && acct()); };
  // No practice / simulation mode: every trade goes to the logged-in Deriv account. Not logged in = nothing trades.
  const simulated = () => false;
  // ---- safety: never trade with too little balance, never on a different account than the one the selector shows ----
  let bal = { id: '', value: NaN };
  window.addEventListener('itc:deriv-balance', e => { const d = e.detail || {}; if (d.loginId && Number.isFinite(Number(d.balance))) bal = { id: String(d.loginId), value: Number(d.balance) }; });
  const LOW_RE = /insufficient|not enough|balance (is )?(too )?low|exceeds? (your )?(account )?balance|lack of funds|no funds/i;
  function halt(message, reason) {   // tells every bot to stop; nothing restarts until you press Run / Start yourself
    const e = new Error(message); e.halt = true; e.reason = reason;
    try { window.dispatchEvent(new CustomEvent('itc:trade-halt', { detail: { reason, message } })); } catch (_) {}
    return e;
  }
  function accountCheck() {
    const a = acct(); if (!authed() || !a) return { ok: false, reason: 'login', message: 'Log in with Deriv to trade. There is no practice mode.' };
    const sel = document.getElementById('headerAccountMode'), shown = sel ? sel.value : '', conn = a.account_type;
    if (shown && conn && shown !== conn) return { ok: false, reason: 'account', type: conn, message: 'The account selector shows ' + shown.toUpperCase() + ' but the connection is on your ' + conn.toUpperCase() + ' account. Nothing was traded. Check the account switch at the top, then start again.' };
    return { ok: true, type: conn, id: a.loginid, balance: bal.id === a.loginid ? bal.value : NaN };
  }
  // The remembered balance can be old (late or missed update). Before a bot is stopped for "low balance", ask Deriv for the real figure and trust that.
  async function freshBalance() {
    try { const A = window.ITC_DERIV_ACCOUNT, a = acct(), b = await A.request({ balance: 1 }, 6000); const v = b && b.balance && Number(b.balance.balance); if (Number.isFinite(v) && a) { bal = { id: String(a.loginid), value: v }; return v; } } catch (_) {}
    return NaN;
  }
  const ready = () => authed();

  function proposalReq(p, currency) {
    if (p.contract_type === 'ACCU') {
      const q = { proposal: 1, amount: Number(p.amount), basis: 'stake', contract_type: 'ACCU', currency, underlying_symbol: p.symbol, growth_rate: Number(p.growth_rate) || 0.03 };
      if (Number(p.take_profit) > 0) q.limit_order = { take_profit: Number(p.take_profit) };
      return q;
    }
    const r = { proposal: 1, amount: Number(p.amount), basis: 'stake', contract_type: p.contract_type, currency, underlying_symbol: p.symbol, duration: Number(p.duration) || 1, duration_unit: 't' };
    if (p.barrier !== undefined && p.barrier !== null && p.barrier !== '') r.barrier = String(p.barrier);
    return r;
  }
  // Deriv's shared budget for proposal / buy / proposal_open_contract / sell is 360 per minute and 14,400 per hour
  // (about 240 per minute sustained). One trade uses 3 of these calls (price, buy, follow result).
  // Two lanes: YOUR manual trades (Deriv Trader, Bulk, ITC AI run) go first and may use up to 220 calls a minute;
  // bots (SpeedBot, Market Hunter, bot runner) use at most 150, so a manual trade never waits behind a bot.
  const sleep = ms => new Promise(res => setTimeout(res, ms));
  const HARD = 220, BOT = 180, hi = [], lo = [], stamps = []; let slot = 0, pumping = false;
  const trim = now => { while (stamps.length && stamps[0] <= now - 60000) stamps.shift(); };
  async function pump() {
    if (pumping) return; pumping = true;
    try {
      while (hi.length || lo.length) {
        const now = Date.now(); trim(now);
        const useHi = hi.length > 0, cap = useHi ? HARD : BOT;
        if (stamps.length >= cap) { await sleep(80); continue; }
        if (slot > now) { await sleep(Math.min(slot - now, 80)); continue; }
        const go = (useHi ? hi : lo).shift(); const t = Date.now(); slot = t + (useHi ? 120 : 180); stamps.push(t); go();
      }
    } finally { pumping = false; }
  }
  const pace = manual => new Promise(res => { (manual ? hi : lo).push(res); pump(); });
  // true when a bot's new trade would have to wait: bots skip the signal instead of queueing stale trades
  function busy() { const now = Date.now(); trim(now); return stamps.length >= BOT - 9 || lo.length > 3 || slot - now > 2000; }
  async function limited(fn, manual, skip) {
    for (let i = 0; ; i++) {
      if (!skip) await pace(manual);
      try { return await fn(); }
      catch (e) { if (e && e.halt) throw e; if (LOW_RE.test(String(e && e.message || e))) throw halt('Not enough balance for this trade (' + String(e && e.message || e) + '). Bot stopped. Fund the account, then start it again yourself.', 'balance'); if (i < 8 && /rate ?limit/i.test(String(e && e.message || e))) { const w = 400 * (i + 1); try { window.ITC_APP && window.ITC_APP.addLog && window.ITC_APP.addLog('Deriv rate limit: retrying in ' + (w / 1000).toFixed(1) + 's', 'LIVE'); window.dispatchEvent(new CustomEvent('itc:trade-wait', { detail: { message: 'Deriv rate limit: waiting ' + (w / 1000).toFixed(1) + 's before the next trade' } })); } catch (_) {} await sleep(w); continue; } throw e; }
    }
  }
  // Sells an open contract at the market price (used by Accumulators).
  async function sell(id) { const A = window.ITC_DERIV_ACCOUNT; return limited(() => A.request({ sell: Number(id), price: 0 }), true); }
  // Buys one contract and resolves with the final result when it settles.
  let directOk = true;
  // Deriv refuses any single contract whose payout is above its limit (5000 on most accounts). Instead of stopping the bot, buy the biggest stake Deriv allows.
  const PAYOUT_RE = /maximum payout of (\d+(?:\.\d+)?)\D+current payout is (\d+(?:\.\d+)?)/i;
  async function trade(p, manual) {
    try { return await tradeOnce(p, manual); }
    catch (e) {
      const m = PAYOUT_RE.exec(String(e && e.message || e));
      if (m && !p._capped && !(e && e.halt)) {
        const cap = Number(m[1]), cur = Number(m[2]), amt = Math.floor(Number(p.amount) * cap / cur * 100) / 100;
        if (cap > 0 && cur > cap && amt >= 0.35 && amt < Number(p.amount)) {
          const msg = 'Stake lowered from ' + Number(p.amount).toFixed(2) + ' to ' + amt.toFixed(2) + ' because Deriv allows a maximum payout of ' + cap.toFixed(2) + ' per contract. Trading on.';
          try { window.ITC_APP && window.ITC_APP.addLog && window.ITC_APP.addLog(msg, 'LIVE'); } catch (_) {}
          try { window.dispatchEvent(new CustomEvent('itc:trade-wait', { detail: { message: msg } })); } catch (_) {}
          return tradeOnce({ ...p, amount: amt, _capped: true }, manual);
        }
      }
      throw e;
    }
  }
  // The digit circles follow the market being traded.
  window.ITC_SHOW = name => { const s = document.getElementById('analysisMarketSelect'); if (!s || !name || s.value === name || ![...s.options].some(o => o.value === name)) return; s.value = name; s.dispatchEvent(new Event('change', { bubbles: true })); };
  // Resolves on the next price tick of a market (or after 5 s if the feed is quiet).
  window.ITC_NEXT_TICK = sym => new Promise(done => { const md = window.ITC_MARKET_DATA; let off, to; const end = () => { clearTimeout(to); if (off) off(); done(); }; to = setTimeout(end, 5000); if (md && md.onTick) off = md.onTick(t => { if (t.symbol === sym) end(); }); });
  async function tradeOnce(p, manual) {
    if (p.symbolName) window.ITC_SHOW(p.symbolName);
    if (!ready()) throw new Error('Log in with Deriv to trade.');
    const A = window.ITC_DERIV_ACCOUNT, a = acct(), cur = a.currency || 'USD';
    const chk = accountCheck(); if (!chk.ok) throw halt(chk.message, chk.reason);
    if (Number.isFinite(chk.balance) && Number(p.amount) > chk.balance + 1e-9) { const fb = await freshBalance(); if (Number.isFinite(fb) && Number(p.amount) > fb + 1e-9) throw halt('Balance too low: ' + fb.toFixed(2) + ' ' + cur + ' available, ' + Number(p.amount).toFixed(2) + ' needed. Bot stopped. Fund the account, then start it again yourself.', 'balance'); }
    if (false) throw halt('Balance too low: ' + chk.balance.toFixed(2) + ' ' + cur + ' available, ' + Number(p.amount).toFixed(2) + ' needed. Bot stopped. Fund the account, then start it again yourself.', 'balance');
    let bought = null;
    if (directOk && !p._proposal) {   // fastest path: buy straight away without asking for a price first
      const prm = { ...proposalReq(p, cur) }; delete prm.proposal;
      try { bought = await limited(() => A.request({ buy: 1, price: Number(p.amount), parameters: prm }), manual, p._noPace); if (!bought || !bought.buy) bought = null; }
      catch (e) { if (e && e.halt) throw e; const m = String(e && e.message || e); if (/rate ?limit|balance|insufficient|maximum payout|minimum stake/i.test(m)) throw e; if (/validation|invalid|parameter|schema|unexpected|required|unrecognis/i.test(m)) directOk = false; bought = null; }
    }
    if (!bought) {
      const prop = p._proposal ? { proposal: p._proposal } : await limited(() => A.request(proposalReq(p, cur)), manual, p._noPace);   // a hedge pair brings the price it already asked for
      if (!prop.proposal || !prop.proposal.id) throw new Error('No price returned for this trade.');
      bought = await limited(() => A.request({ buy: prop.proposal.id, price: Number(prop.proposal.ask_price) }), manual, p._noPace);
    }
    if (!bought.buy) throw new Error('Purchase was not confirmed.');
    if (window.ITC_COPY) { try { window.ITC_COPY.mirror(p); } catch (_) {} }
    const info = { id: bought.buy.contract_id, payout: Number(bought.buy.payout) || 0, time: Date.now(), price: Number(bought.buy.buy_price), ref: bought.buy.transaction_id, currency: cur, real: a.account_type === 'real', symbol: p.symbol, type: p.contract_type, barrier: p.barrier };
    try { window.dispatchEvent(new CustomEvent('itc:trade-placed', { detail: { ...info } })); } catch (_) {}
    if (!p._noPace) { const nw = Date.now(); trim(nw); stamps.push(nw); }   // the follow-the-result call still counts toward the budget, but the bot no longer waits for a slot
    // Entry / exit spots: Deriv sends them under different names and not always in the final message, so keep the
    // best value seen across every update, and fetch the finished contract once more if something is still missing.
    const spots = { entry: '', exit: '' }, has = v => v !== undefined && v !== null && v !== '';
    const pickSpots = c => {
      if (!c) return;
      const e = [c.entry_tick_display_value, c.entry_spot_display_value, c.entry_tick, c.entry_spot].find(has); if (has(e)) spots.entry = e;
      const x = [c.exit_tick_display_value, c.exit_spot_display_value, c.exit_tick, c.exit_spot].find(has); if (has(x)) spots.exit = x;
      const t = c.audit_details && c.audit_details.all_ticks;
      if (Array.isArray(t) && t.length) {
        const st = Number(c.date_start || c.purchase_time) || 0, disp = k => (has(k.tick_display_value) ? k.tick_display_value : k.tick);
        if (!has(spots.entry)) { const k = t.find(q => Number(q.epoch) > st); if (k && has(disp(k))) spots.entry = disp(k); }
        if (!has(spots.exit) && (c.is_sold || c.is_expired || c.status === 'won' || c.status === 'lost')) { const k = t[t.length - 1]; if (k && has(disp(k))) spots.exit = disp(k); }
      }
      if (!has(spots.exit) && (c.is_sold || c.is_expired) && has(c.current_spot_display_value)) spots.exit = c.current_spot_display_value;
    };
    let resolveSettled, finished = false;
    const settled = new Promise(rs => { resolveSettled = rs; });
    const onMsg = m => {
      if (finished) return true;   // report each result once, so counts never double and the feed is released
      const c = m.proposal_open_contract; if (c) pickSpots(c); if (c && p.onUpdate) { try { p.onUpdate(c); } catch (_) {} }
      if (!c || !(c.is_sold || c.is_expired || c.status === 'won' || c.status === 'lost')) return false;
      const out = { ...info, sell: Number(c.sell_price) || 0, profit: Number(c.profit), won: Number(c.profit) > 0, entryTick: has(spots.entry) ? spots.entry : undefined, exitTick: has(spots.exit) ? spots.exit : undefined };
      finished = true; window.dispatchEvent(new CustomEvent('itc:trade-result', { detail: out })); resolveSettled(out);
      if (!has(spots.entry) || !has(spots.exit)) {   // fill the gaps afterwards, without slowing the bot down
        const fetchTicks = n => A.request({ proposal_open_contract: 1, contract_id: info.id }).then(r => {
          pickSpots(r && r.proposal_open_contract);
          if (has(spots.entry) && has(spots.exit)) window.dispatchEvent(new CustomEvent('itc:trade-ticks', { detail: { id: info.id, entryTick: spots.entry, exitTick: spots.exit } }));
          else if (n < 3) setTimeout(() => fetchTicks(n + 1), 900 * (n + 1));
          else window.dispatchEvent(new CustomEvent('itc:trade-ticks', { detail: { id: info.id, entryTick: has(spots.entry) ? spots.entry : undefined, exitTick: has(spots.exit) ? spots.exit : undefined } }));
        }).catch(() => { if (n < 3) setTimeout(() => fetchTicks(n + 1), 900 * (n + 1)); });
        setTimeout(() => fetchTicks(0), 400);
      }
      return true;
    };
    A.subscribe({ proposal_open_contract: 1, contract_id: info.id, subscribe: 1 }, onMsg);
    // Watchdog: if Deriv's 'finished' message is late, ask for the contract directly every 1.5 s instead of leaving the bot waiting.
    (async () => {
      await sleep(3500 + 1200 * Math.max(0, (Number(p.duration) || 1) - 1));
      for (let n = 0; !finished && n < 40; n++) {
        try { const q = await A.request({ proposal_open_contract: 1, contract_id: info.id }, 6000); if (q && q.proposal_open_contract) onMsg({ proposal_open_contract: q.proposal_open_contract }); } catch (_) {}
        if (finished) break; await sleep(1500);
      }
    })();
    info.settled = settled; return info;
  }
  // Two contracts that must start on the SAME tick (Dual Sync): they share one pacing slot and both buy requests leave in the same instant.
  async function tradePair(pa, pb, manual) {
    await pace(manual); stamps.push(Date.now());
    return Promise.allSettled([trade({ ...pa, _noPace: true }, manual), trade({ ...pb, _noPace: true }, manual)]);
  }
  // Higher + Lower with the SAME barrier: ask Deriv for both prices first (the real payouts are known and a refused barrier is caught
  // before any money moves), then buy both back-to-back so they start on the same tick.
  async function tradeHedge(pa, pb, manual) {
    if (!ready()) throw new Error('Log in with Deriv to trade.');
    const A = window.ITC_DERIV_ACCOUNT, a = acct(), cur = a.currency || 'USD';
    const chk = accountCheck(); if (!chk.ok) throw halt(chk.message, chk.reason);
    const need = Number(pa.amount) + Number(pb.amount);
    if (Number.isFinite(chk.balance) && need > chk.balance + 1e-9) { const fb = await freshBalance(); if (Number.isFinite(fb) && need > fb + 1e-9) throw halt('Balance too low: ' + fb.toFixed(2) + ' ' + cur + ' available, ' + need.toFixed(2) + ' needed for both sides. Bot stopped. Fund the account, then start it again yourself.', 'balance'); }
    if (false) throw halt('Balance too low: ' + chk.balance.toFixed(2) + ' ' + cur + ' available, ' + need.toFixed(2) + ' needed for both sides. Bot stopped. Fund the account, then start it again yourself.', 'balance');
    await pace(manual); stamps.push(Date.now());
    const props = await Promise.all([pa, pb].map(p => limited(() => A.request(proposalReq(p, cur)), manual, true)));
    if (props.some(r => !r || !r.proposal || !r.proposal.id)) throw new Error('No price returned for this trade.');
    const settled = await Promise.allSettled([trade({ ...pa, _noPace: true, _proposal: props[0].proposal }, manual), trade({ ...pb, _noPace: true, _proposal: props[1].proposal }, manual)]);
    return { settled, payouts: props.map(r => Number(r.proposal.payout) || 0), asks: props.map(r => Number(r.proposal.ask_price) || 0) };
  }
  // Manual / bulk buttons: places `count` trades one after another, immediately.
  async function execute(p, opts = {}) {
    const count = Math.max(1, Math.min(50, Math.floor(opts.count || 1))), label = opts.label || p.contract_type, done = [];
    for (let i = 0; i < count; i++) {
      try {
        const c = await trade(p, Boolean(opts.priority)); done.push(c);
        toast((c.real ? 'REAL ' : 'DEMO ') + label + ' ' + (i + 1) + '/' + count + ' bought · ' + money(c.price, c.currency));
        c.settled.then(r => toast((r.won ? 'WON +' : 'LOST ') + money(r.profit, r.currency) + ' · ' + label));
      } catch (e) { toast('Not placed: ' + (e.message || e)); try { window.ITC_DERIV_ACCOUNT.notice('Trade not placed', String(e.message || e)); } catch (_) {} break; }
      if (i < count - 1) await new Promise(r => setTimeout(r, 150));
    }
    return done;
  }
  // ---- one bot at a time: only the bot you started may trade; every other bot refuses to start until it stops ----
  let lockOwner = '';
  window.ITC_LOCK = {
    acquire(name) { if (lockOwner && lockOwner !== name) return { ok: false, by: lockOwner }; lockOwner = name; return { ok: true }; },
    release(name) { if (lockOwner === name) lockOwner = ''; },
    owner: () => lockOwner
  };
  window.ITC_TRADE = { accountCheck, execute, trade, tradePair, tradeHedge, sell, ready, simulated, proposalReq, busy, budgetPerMinute: HARD };
})();
