// ITC Pro AI: a second assistant under the same floating AI button.
//  - You set stake, take profit and stop loss (and, if you switch it on, a number of trades), then press Scan & Run.
//  - Every scan is VISIBLE (radar, market by market). It looks at Over 2, Under 7, Even and Odd on every market and picks the ONE setup with the HIGHEST percentage, and only if that is 71% or more.
//  - NO entry: the moment the best market is found it trades on every tick. It stays on that market while it still qualifies.
//  - After a loss (martingale on) it goes straight to Even / Odd on the SAME market with a pattern (EOO, OEE, OOO, EEE, OEOE, EOEO) chosen from a quick look at the last 15 ticks; the main trade never flips (Over 2 never becomes Under 7). A market change in recovery is the last resort and only to a market that is 75%+ sure to recover. On the first win it returns to its main trade.
//  - ONE contract at a time. Number of trades switch: off = runs until take profit or stop loss; on = stops after that many trades.
//  - All strategy rules live in pro-ai-strategy.js (kept separate from ITC AI); this file is the panel and the trade loop.
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const drawer = $('#circleAIDrawer'); if (!drawer) return;
  const PS = window.ITC_PRO_STRATEGY; if (!PS) return;
  const store = { get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (_) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} } };
  const R2 = v => Math.round(v * 100) / 100, sleep = ms => new Promise(r => setTimeout(r, ms));
  const SETUP = PS.SETUP;
  const KINDS = ['over', 'under', 'even', 'odd'];
    const S = { run: null, net: 0, wins: 0, losses: 0, cool: new Map() };

  // ---- UI: tabs + panel inside the existing drawer ----
  const css = document.createElement('style');
  css.textContent = '.pro-ai-tabs{display:flex;gap:6px;margin:10px 0 4px}.pro-ai-tabs button{flex:1;padding:9px 6px;border-radius:10px;border:1px solid #f5c84255;background:transparent;color:inherit;font:700 13px Inter,Arial,sans-serif;cursor:pointer;opacity:.7}.pro-ai-tabs button.active{background:linear-gradient(135deg,#f5c842,#ff8a00);color:#111;opacity:1;border-color:transparent}.pro-ai-tabs button i{display:inline-block;width:7px;height:7px;border-radius:50%;background:#22c55e;margin-left:6px;vertical-align:middle}'
    + '#proAIPanel{display:none}.circle-ai-drawer.pro-on>*:not(.circle-ai-head):not(.pro-ai-tabs):not(#proAIPanel){display:none!important}.circle-ai-drawer.pro-on #proAIPanel{display:block}.circle-ai-drawer.ai-pick #aiChoose{display:block!important}'
    + '#proAIPanel .pro-runs{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:8px 0}#proAIPanel .pro-runs button,#proAIStop{padding:13px 8px;border-radius:12px;border:3px solid transparent;font:800 14px Inter,Arial,sans-serif;cursor:pointer;color:#fff}#proRunUnder{background:linear-gradient(135deg,#7c5cff,#2f7cff)}#proRunOver{background:linear-gradient(135deg,#16a34a,#0d9488)}#proAIPanel button:disabled{opacity:.35;cursor:not-allowed}#proAIPanel .pro-runs button.is-on:disabled{opacity:1;border-color:#fff;box-shadow:0 0 0 2px #f5c842}#proAIStop{width:100%;margin:8px 0;background:#ef4444;color:#fff}'
    + '#proAIPanel .pro-stats{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin:8px 0;text-align:center}#proAIPanel .pro-stats div{border:1px solid #ffffff1f;border-radius:10px;padding:7px 4px}#proAIPanel .pro-stats span{display:block;font-size:11px;opacity:.7}#proAIPanel .pro-stats b{font-size:15px}#proAIPanel .g{color:#22c55e}#proAIPanel .r{color:#ef4444}';
  css.textContent += '#aiChoose{display:none;padding:6px 2px 14px}.pro-ai-tabs button[data-pro-tab]:not(.active){display:none!important}.pro-ai-tabs button[data-pro-tab].active{pointer-events:none;flex:1 1 auto}.circle-ai-drawer.ai-pick{overflow-y:auto!important;-webkit-overflow-scrolling:touch}.circle-ai-drawer.ai-pick>*:not(.circle-ai-head):not(#aiChoose){display:none!important}.circle-ai-drawer.ai-pick #aiChoose{display:block}'
    + '#aiChoose .ai-pick-title{text-align:center;font:800 12px Inter,Arial,sans-serif;letter-spacing:.14em;opacity:.7;margin:6px 2px 10px}#aiChoose .ai-card{position:relative;display:block;width:100%;max-width:300px;padding:0;margin:0 auto 12px;border:2px solid #f5c84299;border-radius:18px;overflow:hidden;background:#05080c;cursor:pointer;box-shadow:0 10px 28px #0008;-webkit-tap-highlight-color:transparent;transition:transform .15s,border-color .15s}#aiChoose .ai-card:active{transform:scale(.985);border-color:#ffe47a}#aiChoose .ai-card img{display:block;width:100%;aspect-ratio:16/9;object-fit:cover;object-position:50% 22%}'
    + '#aiChoose .ai-card span{position:absolute;left:0;right:0;bottom:0;padding:22px 12px 9px;background:linear-gradient(transparent,#000d);color:#fff;text-align:left;font:800 15px Inter,Arial,sans-serif}#aiChoose .ai-card small{display:block;font:600 12px Inter,Arial,sans-serif;opacity:.8;margin-top:2px}.pro-ai-tabs .ai-back{flex:0 0 auto;padding:9px 12px}';
  document.head.appendChild(css);
  const head = $('.circle-ai-head', drawer);
  const tabs = document.createElement('div'); tabs.className = 'pro-ai-tabs';
  tabs.innerHTML = '<button type="button" class="ai-back" data-ai-back="1" aria-label="Back to the AI choice">‹ Back</button><button type="button" data-pro-tab="itc" class="active">ITC AI</button><button type="button" data-pro-tab="pro" id="proAITab">Pro AI</button>';
  head.insertAdjacentElement('afterend', tabs);
  const panel = document.createElement('div'); panel.id = 'proAIPanel';
  panel.innerHTML = '<div class="circle-ai-section-label">01 / TRADE SETTINGS</div>'
    + '<div class="circle-ai-form-grid">'
    + '<div><label for="proStake">Stake (USD)</label><input id="proStake" class="regular-input" type="number" min="0.35" step="0.01" inputmode="decimal"></div>'
    + '<div><label for="proTP">Take profit (USD)</label><input id="proTP" class="regular-input" type="number" min="0.01" step="0.01" inputmode="decimal"></div>'
    + '<div><label for="proSL">Stop loss (USD)</label><input id="proSL" class="regular-input" type="number" min="0.35" step="0.01" inputmode="decimal"></div>'
    + '</div><div class="circle-ai-inline-toggle"><div><strong>Number of trades</strong><small>Off: runs until take profit or stop loss. On: stops after the number you set</small></div><label class="switch"><input id="proCnt" type="checkbox"><span></span></label></div>'
    + '<div id="proCntRow" hidden><label for="proCntN">Trades to place</label><input id="proCntN" class="regular-input" type="number" min="1" max="100" step="1" inputmode="numeric"></div>'
    + '<div hidden><input id="proMult" type="number"></div>'
        + '<div class="circle-ai-inline-toggle"><div><strong>Martingale</strong><small>1st loss: same trade again. After 2 losses in a row: Even / Odd patterns (EOO, OEE, OOO, EEE, OEOE) from the last 15 ticks. Stake ×2 for the first two recoveries, then it stays fixed</small></div><label class="switch"><input id="proMart" type="checkbox"><span></span></label></div>'
        + '<div class="circle-ai-inline-toggle" style="display:none"><div><strong>Recover on the same trade</strong><small>On: after a loss it stays on Over 2 / Under 7 and doubles the stake (×2). One win may not recover all earlier losses. Off: the Even / Odd patterns above.</small></div><label class="switch"><input id="proRecSame" type="checkbox"><span></span></label></div>'
    + '<div class="circle-ai-section-label">02 / SCAN & RUN</div>'
    + '<div class="pro-runs" style="grid-template-columns:1fr"><button type="button" id="proScan">Scan &amp; Run</button></div>'
    + '<button type="button" id="proAIStop" style="display:none">■ Stop</button>'
    + '<div class="pro-stats"><div><span>Net</span><b id="proNet">0.00</b></div><div><span>Wins</span><b id="proW">0</b></div><div><span>Losses</span><b id="proL">0</b></div></div>'
    + '<div id="proAIStatus" class="circle-ai-status" aria-live="polite">Press Scan & Run. It checks Over 2 and Under 7 on every market and trades the one with the highest percentage (71% or more) straight away. After one loss it repeats the same trade. After two losses in a row it recovers on Even / Odd on the same market, then goes back to its main trade. It only changes market as a last resort.</div>'
    + '<p class="circle-ai-footnote">It reads past digits and cannot predict the next tick. Profit is not guaranteed and a run can lose. Trades go on the account selected in the top bar.</p>';
  drawer.appendChild(panel);
  const g = id => $('#' + id);
  g('proStake').value = store.get('itc_pro_stake', 1); g('proTP').value = store.get('itc_pro_tp', 5); g('proSL').value = store.get('itc_pro_sl', 20);
  g('proCnt').checked = store.get('itc_pro_cnt_on', false); g('proCntN').value = store.get('itc_pro_cnt', 10); g('proCntRow').hidden = !g('proCnt').checked; g('proCnt').addEventListener('change', () => { g('proCntRow').hidden = !g('proCnt').checked; }); g('proMult').value = store.get('itc_pro_mult', 2); g('proMart').checked = store.get('itc_pro_mart', true);
  g('proRecSame').checked = store.get('itc_pro_recsame', true);   // recovery stays on Over 2 / Under 7 unless you switch it off
  const INPUTS = ['proStake', 'proTP', 'proSL', 'proCnt', 'proCntN', 'proMult', 'proMart', 'proRecSame', 'proScan'];
  const status = (t, kind) => { const el = g('proAIStatus'); el.className = 'circle-ai-status' + (kind === 'ok' ? ' success' : kind === 'err' ? ' error' : ''); el.textContent = t; };
  const radarScan = (sub) => { const el = g('proAIStatus'); if (!window.ITC_RADAR) { status('Scanning the markets… ' + sub); return; } el.className = 'circle-ai-status radar'; window.ITC_RADAR.set(el, { kick: 'Pro AI · scanning every market', name: 'Finding the highest percentage', sub, pct: null }); };
  const paint = () => {
    const n = g('proNet'); n.textContent = (S.net >= 0 ? '+' : '') + S.net.toFixed(2); n.className = S.net > 0 ? 'g' : S.net < 0 ? 'r' : '';
    g('proW').textContent = S.wins; g('proL').textContent = S.losses;
  };
  const lockUi = (on) => { const b = g('proScan'); b.classList.toggle('is-on', Boolean(on)); b.textContent = on ? '▶ Scanning / trading…' : 'Scan & Run'; INPUTS.forEach(id => { g(id).disabled = on; }); g('proAIStop').style.display = on ? '' : 'none'; const t = g('proAITab'); t.querySelector('i')?.remove(); if (on) t.insertAdjacentHTML('beforeend', '<i></i>'); };
  const showTab = which => { const pro = which === 'pro'; drawer.classList.toggle('pro-on', pro); tabs.querySelectorAll('button').forEach(b => b.classList.toggle('active', b.dataset.proTab === which)); };
  tabs.addEventListener('click', e => { if (e.target.closest('[data-ai-back]')) { showPick(true); return; } const b = e.target.closest('button[data-pro-tab]'); if (b) showTab(b.dataset.proTab); });
  // ---- front look: two pictures stacked top to bottom; tap one to open that AI ----
  const choose = document.createElement('div'); choose.id = 'aiChoose';
  choose.innerHTML = '<div class="ai-pick-title">CHOOSE YOUR AI</div>'
    + '<button type="button" class="ai-card" data-ai-go="itc" aria-label="Open ITC AI"><img src="ai-itc.jpg" alt="ITC AI" loading="lazy"><span>ITC AI<small>Scan the markets and trade the best setup</small></span></button>'
    + '<button type="button" class="ai-card" data-ai-go="pro" aria-label="Open Pro AI"><img src="ai-pro.jpg" alt="Pro AI" loading="lazy"><span>Pro AI<small>Set stake, take profit and stop loss, then Scan &amp; Run</small></span></button>';
  tabs.insertAdjacentElement('afterend', choose);
  function showPick(on) { if (on) { drawer.classList.remove('pro-on'); tabs.querySelectorAll('button[data-pro-tab]').forEach(b => b.classList.toggle('active', b.dataset.proTab === 'itc')); } drawer.classList.toggle('ai-pick', on); drawer.scrollTop = 0; }
  choose.addEventListener('click', e => { const c = e.target.closest('[data-ai-go]'); if (!c) return; showTab(c.dataset.aiGo); showPick(false); });
  new MutationObserver(() => {   // every time the drawer opens it starts on the front look, unless one of the AIs is already running
    const open = drawer.classList.contains('open'); if (open === wasOpen) return; wasOpen = open; if (!open) return;
    const owner = window.ITC_LOCK && window.ITC_LOCK.owner && window.ITC_LOCK.owner();
    if (owner === 'Pro AI') { showTab('pro'); showPick(false); } else if (owner === 'ITC AI') { showTab('itc'); showPick(false); } else { showTab('itc'); showPick(true); }
  }).observe(drawer, { attributes: true, attributeFilter: ['class'] });
  let wasOpen = drawer.classList.contains('open'); showPick(true);

  // ---- market choice ----
  const marketsWithDigits = () => {
    const md = window.ITC_MARKET_DATA, R = PS; if (!md) return [];
    const pref = R.marketPref ? R.marketPref() : '1s-first', out = [];
    for (const mk of md.getMarkets(1000)) {
      if (S.cool.get(mk.name) > Date.now()) continue;   // Jump indices are scanned like the others
      const one = Boolean(R.is1s(mk.name) || /^Jump \d+ Index$/.test(mk.name || ''));   // Jump indices tick every second, like the 1s volatilities
      if (pref === '1s-only' && !one) continue;
      const digits = (mk.ticks || []).slice(-1000).map(t => t.digit).filter(d => Number.isInteger(d) && d >= 0 && d <= 9); if (digits.length < 300) continue;
      out.push({ mk, one, digits, pref, R });
    }
    return out;
  };
  // what one market qualifies as right now (Over 2 / Under 7 / Even / Odd), each with the share of the last 1,000 ticks on its winning side
  const labelOf = key => SETUP[key] ? SETUP[key].label : key === 'even' ? 'Even' : 'Odd';
  function evalMarket({ mk, one, digits }) {
    return PS.evaluate(digits).map(o => ({ key: o.key, share: o.share, market: mk.name, symbol: mk.symbol, one, top: o.top, balanced: o.balanced }));
  }
  // does the market we are locked on still meet its rule right now? Uses the lower "stay" bar so a share sitting
  // right at the entry line does not get dropped and re-scanned on the very next tick before a trade can go in.
  const stillOk = mk => { const e = marketsWithDigits().find(x => x.mk.symbol === mk.symbol); return Boolean(e) && PS.evaluate(e.digits, PS.STAY_SHARE).some(o => o.key === mk.key); };
  // ONE visible scan: goes through every market one by one (radar + progress), then picks the setup with the HIGHEST percentage
  async function scanVisible(r) {
    const list = marketsWithDigits(), total = list.length, el = g('proAIStatus');
    if (!total) { radarScan('Waiting for market data…'); await sleep(1000); return null; }
    try { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (_) {}
    let best = null;
    for (let i = 0; i < total; i++) {
      if (r.stop) return null;
      const e = list[i]; let improved = false;
      for (const o of evalMarket(e)) if (!best || (o.balanced && !best.balanced) || (o.balanced === best.balanced && o.share > best.share)) { best = o; improved = true; }   // balanced Even / Odd markets first, then the highest percentage
      const sub = 'Checked ' + (i + 1) + ' of ' + total + (best ? ' · best so far: ' + best.market + ' · ' + labelOf(best.key) + ' ' + best.share.toFixed(0) + '%' : ' · nothing qualifies yet');
      if (window.ITC_RADAR) { el.className = 'circle-ai-status radar'; window.ITC_RADAR.set(el, { kick: 'Pro AI · scanning ' + total + ' markets', name: e.mk.name, sub, pct: (i + 1) / total * 100 }); if (improved) window.ITC_RADAR.blip(el); }
      else status('Scanning ' + e.mk.name + ' · ' + sub);
      await sleep(40);
    }
    if (r.stop) return null;
    if (!best) return null;
    if (window.ITC_RADAR) window.ITC_RADAR.set(el, { kick: 'Pro AI · scan complete', name: best.market + ' · ' + labelOf(best.key), sub: best.share.toFixed(0) + '% of the last 1,000 ticks on the winning side · ' + (best.balanced ? 'balanced Even / Odd market' : 'the highest found'), pct: 100 });
    await sleep(250);
    return r.stop ? null : best;
  }
  const digitsOf = symbol => { const m = (window.ITC_MARKET_DATA.getMarkets(1000) || []).find(x => x.symbol === symbol); return ((m && m.ticks) || []).slice(-1000).map(t => t.digit).filter(Number.isInteger); };
  const latest = symbol => { const t = window.ITC_MARKET_DATA.getTicks(symbol, 1) || []; return t[t.length - 1]; };

  // ---- trading ----
  function finish(why, kind) {
    const r = S.run; if (!r) return; r.stop = true; S.run = null;
    if (window.ITC_LOCK) window.ITC_LOCK.release('Pro AI');
    lockUi(false); status(why, kind === 'win' ? 'ok' : kind === 'loss' || kind === 'halt' ? 'err' : '');
    if ((kind === 'win' || kind === 'loss') && window.ITC_BOTMSG) { try { window.ITC_BOTMSG.show({ kind, why, profit: S.net, bot: 'Pro AI' }); } catch (_) {} }
  }
  async function run() {
    if (S.run) return;
    const T = window.ITC_TRADE;
    const base = R2(Number(g('proStake').value)), tp = R2(Number(g('proTP').value)), sl = R2(Number(g('proSL').value));
    const cntOn = g('proCnt').checked, limit = Math.max(1, Math.min(100, Math.floor(Number(g('proCntN').value)) || 1)), mult = 2, mart = g('proMart').checked, recSame = g('proRecSame').checked;   // the martingale multiplier is fixed at 2; the toggle switches it on or off
    if (!(base >= 0.35)) { status('Enter a stake of at least 0.35.', 'err'); return; }
    if (!(tp > 0)) { status('Enter a take profit above 0.', 'err'); return; }
    if (!(sl >= base)) { status('Stop loss must be at least the stake.', 'err'); return; }
    if (!T || !T.ready || !T.ready()) { status('Log in with Deriv to trade. There is no practice mode.', 'err'); return; }
    { const chk = T.accountCheck && T.accountCheck(); if (chk && !chk.ok) { status(chk.message, 'err'); return; } if (chk && Number.isFinite(chk.balance) && chk.balance < 0.35) { status('Balance too low to trade (' + chk.balance.toFixed(2) + '). Fund the account first.', 'err'); return; } }
    { const lk = window.ITC_LOCK && window.ITC_LOCK.acquire('Pro AI'); if (lk && !lk.ok) { status(lk.by + ' is running. Stop it first: only one bot can trade at a time.', 'err'); return; } }
    store.set('itc_pro_stake', base); store.set('itc_pro_tp', tp); store.set('itc_pro_sl', sl); store.set('itc_pro_mart', mart); store.set('itc_pro_recsame', recSame); store.set('itc_pro_cnt_on', cntOn); store.set('itc_pro_cnt', limit);
    const r = { stop: false }; S.run = r; Object.assign(S, { net: 0, wins: 0, losses: 0 }); paint(); lockUi(true);
    let stake = base, inRec = false, recPat = null, recStep = 0, mk = null, seen = 0, errors = 0, count = 0, lossRun = 0, recNote = '', recLoss = 0;
    // Changing market in recovery is the LAST option: only when recovery here looks hard (low confidence, or a long losing run) and another market is 75%+ sure to recover.
    const trySwitch = force => {
      const remaining = R2(sl + S.net), cur = PS.recoveryConfidence(digitsOf(mk.symbol), stake, remaining, mult, lossRun);
      if (!force && !(cur.conf < 0.60 || lossRun >= 6)) return false;
      let best = null;
      for (const e of marketsWithDigits()) { if (e.mk.symbol === mk.symbol) continue; const c = PS.recoveryConfidence(e.digits, stake, remaining, mult, lossRun); if (c.conf >= 0.75 && (force || c.conf > cur.conf) && (!best || c.conf > best.c.conf)) best = { e, c }; }
      if (!best) return false;
      status('Recovery on ' + mk.market + ' looks hard (' + Math.round(cur.conf * 100) + '% sure) · moving to ' + best.e.mk.name + ' (' + Math.round(best.c.conf * 100) + '% sure to recover)', '');
      mk = Object.assign({}, mk, { market: best.e.mk.name, symbol: best.e.mk.symbol, one: best.e.one, balanced: false }); recPat = null; recStep = 0; seen = 0; return true;
    };
    radarScan('Starting the scan…');
    while (!r.stop) {
      if (!mk) {
        mk = await scanVisible(r); if (r.stop) return;
        if (!mk) { radarScan('No market meets the rules right now · scanning again · net ' + (S.net >= 0 ? '+' : '') + S.net.toFixed(2)); await sleep(1500); continue; }
        seen = 0;   // no entry: trade on the very next pass, not after waiting for another tick
        status('Found ' + mk.market + ' · ' + (SETUP[mk.key] ? SETUP[mk.key].label : mk.key === 'even' ? 'Even' : 'Odd') + ' · ' + mk.share.toFixed(0) + '% of the last 1,000 ticks on the winning side (' + (mk.balanced ? 'balanced Even / Odd market' : 'the highest found') + '). Trading now.', 'ok');
      }
      const t = latest(mk.symbol); if (!t || t.epoch <= seen) { await sleep(25); continue; }
      seen = t.epoch; const d = t.digit;
      const rec = inRec && mart && lossRun >= 2, recSameNow = inRec && mart && !rec;   // 1st loss: same trade again. 2 losses in a row: the Even / Odd strategies
      const params = { duration: 1, symbol: mk.symbol, symbolName: mk.market }; let label;
      if (!rec && !recSameNow && !stillOk(mk)) { status(mk.market + ' no longer meets the rules · scanning all markets again', ''); mk = null; continue; }   // never trade a market that has stopped qualifying
      const eo = side => { params.contract_type = side === 'even' ? 'DIGITEVEN' : 'DIGITODD'; return side === 'even' ? 'Even' : 'Odd'; };
      if (rec && lossRun >= 2 && trySwitch(false)) continue;   // last resort only
      if (rec) {   // RECOVERY: Even / Odd on the same market; a quick look at the last 15 ticks picks the pattern (no waiting)
        if (!recPat || recStep >= recPat.length) { const plan = PS.recoveryPlan(digitsOf(mk.symbol)); recPat = plan.pattern; recStep = 0; recNote = 'last 15 ticks: ' + plan.e + ' Even / ' + plan.o + ' Odd, ' + plan.why; }
        const side = recPat[recStep];
        label = eo(side === 'E' ? 'even' : 'odd') + ' on ' + mk.market + ' (recovery ' + recPat + ' ' + (recStep + 1) + '/' + recPat.length + ' · ' + recNote + ')';
      }
      else {   // normal trade: Over 2 stays Over 2, Under 7 stays Under 7
        const setup = SETUP[mk.key];
        params.contract_type = setup.ct; params.barrier = setup.barrier; label = setup.label + ' on ' + mk.market + (recSameNow ? ' (recovery: lost so far ' + recLoss.toFixed(2) + ')' : '');
        // Entry rule: Over N only starts on a digit ABOVE N, Under N only starts on a digit BELOW N (so Over 2 never starts on 0, 1 or 2; Under 7 never starts on 7, 8 or 9).
        if (setup.ct === 'DIGITOVER' && d <= setup.barrier) { status('Waiting for a digit above ' + setup.barrier + ' to start (last digit ' + d + ') · ' + setup.label + ' on ' + mk.market, ''); continue; }
        if (setup.ct === 'DIGITUNDER' && d >= setup.barrier) { status('Waiting for a digit below ' + setup.barrier + ' to start (last digit ' + d + ') · ' + setup.label + ' on ' + mk.market, ''); continue; }
      }
      const n = 1;   // one contract at a time
      const s = Math.floor(stake * 100) / 100;   // full martingale stake, never shrunk to fit the stop loss
      if (s < 0.35) { finish('Stop loss reached. Net ' + S.net.toFixed(2), 'loss'); return; }
      if (!rec) {   // one last look at the newest tick: never start Over N on a digit of N or below, or Under N on a digit of N or above
        const f = latest(mk.symbol), sp = SETUP[mk.key];
        if (f && sp && ((sp.ct === 'DIGITOVER' && f.digit <= sp.barrier) || (sp.ct === 'DIGITUNDER' && f.digit >= sp.barrier))) { seen = f.epoch; continue; }
      }
      params.amount = s;
      status('Trading ' + label + ' · stake ' + s.toFixed(2) + ' · net ' + (S.net >= 0 ? '+' : '') + S.net.toFixed(2), 'ok');
      const settled = await Promise.allSettled([T.trade(params, true)]);
      if (r.stop) return;
      const placed = settled.filter(x => x.status === 'fulfilled').map(x => x.value);
      if (!placed.length) {
        const e = settled[0].reason; if (e && e.halt) return;   // low balance / wrong account: the halt event stops everything
        const msg = String((e && e.message) || e); errors++;
        if (/not offered|not available|suspended|market is closed|unavailable|no return/i.test(msg)) { if (!rec) { S.cool.set(mk.market, Date.now() + 120000); mk = null; } else if (trySwitch(true)) { errors = 0; continue; } }   // in recovery a market is only left when it cannot be traded at all, and only for one that is 75%+ sure to recover
        if (errors >= 4) { finish('Stopped: ' + msg, 'loss'); return; }
        status('Retrying… ' + msg, 'err'); await sleep(1200); continue;
      }
      errors = 0;
      const res = await Promise.all(placed.map(c => Promise.race([c.settled, sleep(15000).then(() => ({ profit: 0, timeout: true }))])));
      if (r.stop) return;
      const profit = R2(res.reduce((a, x) => a + (Number(x.profit) || 0), 0)); S.net = R2(S.net + profit);
      count++;
      if (profit > 0) { S.wins++; stake = base; inRec = false; recPat = null; recStep = 0; lossRun = 0; recLoss = 0; } else if (profit < 0) { S.losses++; lossRun++; recLoss = R2(recLoss + Math.abs(profit)); if (mart) { if (lossRun <= 2) stake = R2(stake * mult); if (rec) recStep++; inRec = true; } }   // the first two recoveries multiply the stake; from the third recovery on it stays fixed (fewer losses)
      paint(); seen = 0;   // next trade straight away
      try { window.ITC_APP && window.ITC_APP.addLog && window.ITC_APP.addLog('Pro AI ' + (rec ? 'STRATEGY RECOVERY · ' : recSameNow ? 'recovery, same trade · ' : '') + label + ' · ' + (profit >= 0 ? '+' : '') + profit.toFixed(2), 'LIVE'); } catch (_) {}
      if (S.net >= tp) { finish('Take profit reached. Net +' + S.net.toFixed(2), 'win'); return; }
      if (S.net <= -sl) { finish('Stop loss reached. Net ' + S.net.toFixed(2), 'loss'); return; }
      if (cntOn && count >= limit) { finish(count + ' trades done. Net ' + (S.net >= 0 ? '+' : '') + S.net.toFixed(2), S.net > 0 ? 'win' : S.net < 0 ? 'loss' : ''); return; }
      await sleep(20);
    }
  }
  window.addEventListener('itc:trade-wait', e => { if (S.run && e.detail && e.detail.message) status(e.detail.message, 'err'); });
  g('proScan').addEventListener('click', () => run().catch(e => finish('Pro AI stopped by an error: ' + ((e && e.message) || e), 'halt')));
  g('proAIStop').addEventListener('click', () => finish('Stopped by you. Net ' + S.net.toFixed(2)));
  window.addEventListener('itc:trade-halt', e => { if (S.run) finish('Stopped: ' + ((e.detail && e.detail.message) || 'trading halted.'), 'halt'); });
})();
