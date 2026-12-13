// ITC Auto Trades: sits on the Digit Circles page, under the Strength panel. You set a rule (digits or a pattern) and what to trade; once you press Start it
// watches the market you have selected on the Digit Circles by itself and places the trade the moment the rule is met. Own file, no shared logic with the AIs or bots.
(() => {
  'use strict';
  const KEY = 'itc_auto_trades_v1';
  const $ = (s, r = document) => r.querySelector(s);
  const R2 = v => Math.round(v * 100) / 100, sleep = ms => new Promise(r => setTimeout(r, ms));
  const DEF = { mode: 'digits', n: 2, cmp: 'lt', cd: 2, pat: '9 8', trade: 'over', td: 2, stake: 1, tp: 10, sl: 10, mart: true, mult: 2, cont: true };
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (_) { return {}; } };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (_) {} };
  let cfg = Object.assign({}, DEF, load()); cfg.mart = true; if (!(Number(cfg.mult) >= 1)) cfg.mult = 2;   // martingale is on (x2) every time Auto Trades opens; you can still switch it off
  const S = { run: false, busy: false, net: 0, wins: 0, losses: 0, trades: 0, stake: 0, errors: 0 };
  const CT = { over: 'DIGITOVER', under: 'DIGITUNDER', even: 'DIGITEVEN', odd: 'DIGITODD' };
  const CMP = { lt: '<', gt: '>', le: '\u2264', ge: '\u2265', eq: '=', even: 'even', odd: 'odd', green: 'green', blue: 'blue', yellow: 'yellow', red: 'red' };
  const COLORS = ['green', 'blue', 'yellow', 'red'], NEEDS_DIGIT = ['lt', 'gt', 'le', 'ge', 'eq'];
  const CWORD = { g: 'green', green: 'green', b: 'blue', blue: 'blue', y: 'yellow', yellow: 'yellow', r: 'red', red: 'red' };

  // ---- the rule: a list of tests on the latest digits, oldest first ----
  function tokens() {
    if (cfg.mode === 'digits') {
      const n = Math.max(1, Math.min(6, Math.floor(Number(cfg.n)) || 1)), d = Math.max(0, Math.min(9, Math.floor(Number(cfg.cd)) || 0));
      const c = cfg.cmp, f = c === 'lt' ? x => x < d : c === 'gt' ? x => x > d : c === 'le' ? x => x <= d : c === 'ge' ? x => x >= d : c === 'eq' ? x => x === d : c === 'even' ? x => x % 2 === 0 : c === 'odd' ? x => x % 2 === 1 : (x, cl) => cl[x] === c;
      return { ok: true, tests: Array.from({ length: n }, () => f), text: 'the last ' + n + (n === 1 ? ' digit is ' : ' digits are ') + (NEEDS_DIGIT.includes(c) ? CMP[c] + ' ' + d : CMP[c]) };
    }
    let raw = String(cfg.pat || '').trim(); if (!raw) return { ok: false, error: 'Type a pattern, for example 9 8 or O O O.' };
    let parts = raw.split(/[\s,]+/).filter(Boolean);
    if (parts.length === 1 && /^[0-9eobgyrEOBGYR]{2,8}$/.test(parts[0])) parts = parts[0].split('');
    if (parts.length > 8) return { ok: false, error: 'A pattern can have up to 8 digits.' };
    // one test on a single digit; "R+O" joins two with AND (a red digit that is also odd)
    const atom = q => {
      if (/^[0-9]$/.test(q)) { const d = Number(q); return [x => x === d, q]; }
      if (/^(e|even)$/i.test(q)) return [x => x % 2 === 0, 'even'];
      if (/^(o|odd)$/i.test(q)) return [x => x % 2 === 1, 'odd'];
      if (CWORD[q.toLowerCase()]) { const c = CWORD[q.toLowerCase()]; return [(x, cl) => cl[x] === c, c]; }
      const m = /^(<=|>=|<|>|=|\u2264|\u2265)([0-9])$/.exec(q); if (m) { const op = m[1].replace('<=', '\u2264').replace('>=', '\u2265'), d = Number(m[2]); return [op === '<' ? x => x < d : op === '>' ? x => x > d : op === '\u2264' ? x => x <= d : op === '\u2265' ? x => x >= d : x => x === d, op + ' ' + d]; }
      return null;
    };
    const tests = [], shown = [];
    for (const p of parts) {
      const subs = p.split(/[+&]/).filter(Boolean), fns = [], labels = [];
      for (const q of subs) { const a = atom(q); if (!a) return { ok: false, error: '"' + p + '" is not allowed. Use digits 0-9, E (even), O (odd), G B Y R (green, blue, yellow, red), symbols like <3, >6, =5, \u22642, or join two with + like R+O (a red digit that is odd).' }; fns.push(a[0]); labels.push(a[1]); }
      if (!fns.length) return { ok: false, error: 'Check the pattern: "' + p + '".' };
      tests.push((x, cl) => fns.every(f => f(x, cl))); shown.push(labels.join(' and '));
    }
    return { ok: true, tests, text: 'the last ' + tests.length + (tests.length === 1 ? ' digit is ' : ' digits are ') + shown.join(', then ') };
  }
  function tradeInfo() {
    const t = cfg.trade; let d = Math.floor(Number(cfg.td)); if (!Number.isFinite(d)) d = t === 'under' ? 7 : 2;
    if (t === 'over') d = Math.max(0, Math.min(8, d)); if (t === 'under') d = Math.max(1, Math.min(9, d));
    return { ct: CT[t], barrier: t === 'over' || t === 'under' ? d : undefined, label: t === 'over' ? 'Over ' + d : t === 'under' ? 'Under ' + d : t === 'even' ? 'Even' : 'Odd' };
  }
  const selected = () => { const md = window.ITC_MARKET_DATA; if (!md) return null; const name = md.getStatus && md.getStatus().selected, sym = name && md.symbolOf(name); return sym ? { name, sym } : null; };

  // ---- panel ----
  let box = null, off = null;
  const g = id => $('#' + id, box);
  function build() {
    box = document.createElement('div'); box.id = 'autoTradesBox'; box.className = 'at-box';
    box.innerHTML = '<button type="button" class="at-open" id="atOpen" aria-expanded="false">\u26A1 Auto trades <span class="at-chip" id="atChip">Off</span></button>'
      + '<div class="at-card at-hide" id="atCard">'
      + '<div class="at-follow" id="atFollow">Following: \u2014</div>'
      + '<div class="at-seg" role="group" aria-label="Rule type"><button type="button" data-at-mode="digits">Digits</button><button type="button" data-at-mode="pattern">Pattern</button></div>'
      + '<div class="at-rule" id="atRuleDigits"><span>If the last</span><select id="atN" class="dark-select">' + [1, 2, 3, 4, 5, 6].map(n => '<option>' + n + '</option>').join('') + '</select><span>digits are</span><select id="atCmp" class="dark-select"><option value="lt">&lt;</option><option value="gt">&gt;</option><option value="le">\u2264</option><option value="ge">\u2265</option><option value="eq">=</option><option value="even">Even</option><option value="odd">Odd</option><option value="green">\uD83D\uDFE2 Green</option><option value="blue">\uD83D\uDD35 Blue</option><option value="yellow">\uD83D\uDFE1 Yellow</option><option value="red">\uD83D\uDD34 Red</option></select><input id="atCd" class="regular-input at-num" type="number" min="0" max="9" step="1"></div>'
      + '<div class="at-rule at-hide" id="atRulePattern"><label for="atPat">If the last digits are (oldest first)</label><input id="atPat" class="regular-input" type="text" maxlength="24" autocomplete="off" spellcheck="false" placeholder="9 8"><div class="at-ex"><button type="button" data-at-ex="9 8">9 8</button><button type="button" data-at-ex="O O O">O O O</button><button type="button" data-at-ex="Y R">\uD83D\uDFE1 \uD83D\uDD34</button><button type="button" data-at-ex="R+O O R+E">\uD83D\uDD34odd, odd, \uD83D\uDD34even</button><button type="button" data-at-ex="R+E E R+O">\uD83D\uDD34even, even, \uD83D\uDD34odd</button><button type="button" data-at-ex="B">\uD83D\uDD35</button><button type="button" data-at-ex="<2 <2">&lt;2 &lt;2</button></div><small>Digits 0-9, E = even, O = odd, G / B / Y / R = green / blue / yellow / red digit, symbols &lt; &gt; = \u2264 \u2265 with a digit (&lt;3, &gt;6, =5). Join two with + : R+O is a red digit that is odd.</small></div>'
      + '<div class="at-rule"><span>then trade</span><select id="atTrade" class="dark-select"><option value="over">Over</option><option value="under">Under</option><option value="even">Even</option><option value="odd">Odd</option></select><input id="atTd" class="regular-input at-num" type="number" min="0" max="9" step="1"></div>'
      + '<div class="at-preview" id="atPreview"></div>'
      + '<div class="at-grid"><div><label for="atStake">Stake</label><input id="atStake" class="regular-input" type="number" min="0.35" step="0.01"></div><div><label for="atTp">Take profit</label><input id="atTp" class="regular-input" type="number" min="0" step="0.01"></div><div><label for="atSl">Stop loss</label><input id="atSl" class="regular-input" type="number" min="0" step="0.01"></div></div>'
      + '<div class="toggle-row"><div><strong>Martingale</strong><small>Raise the next stake after a loss</small></div><label class="switch"><input id="atMart" type="checkbox"><span></span></label></div>'
      + '<div id="atMultWrap" class="at-hide"><label for="atMult">Multiplier</label><input id="atMult" class="regular-input" type="number" min="1" max="10" step="0.1"></div>'
      + '<div class="toggle-row"><div><strong>Keep trading</strong><small>Once the rule is met, keep trading non-stop until take profit, stop loss or Stop. Off: trade once, then watch for the rule again</small></div><label class="switch"><input id="atCont" type="checkbox"><span></span></label></div>'
      + '<div class="at-btns"><button type="button" class="at-start" id="atStart">\u25B6 Start auto trades</button><button type="button" class="at-stop at-hide" id="atStop">\u25A0 Stop</button></div>'
      + '<div class="at-status" id="atStatus" aria-live="polite">Set your rule, then press Start. It watches the market you selected above and trades the moment the rule is met.</div>'
      + '<p class="at-note">Trades are placed live on the account selected in the top bar, one contract at a time. A pattern in random ticks is not a guarantee: you can lose your stake.</p></div>';
    box.addEventListener('click', onClick); box.addEventListener('input', onInput); box.addEventListener('change', onInput);
    paintInputs();
  }
  function paintInputs() {
    g('atN').value = String(cfg.n); g('atCmp').value = cfg.cmp; g('atCd').value = cfg.cd; g('atPat').value = cfg.pat; g('atTrade').value = cfg.trade; g('atTd').value = cfg.td;
    g('atStake').value = cfg.stake; g('atTp').value = cfg.tp; g('atSl').value = cfg.sl; g('atMart').checked = Boolean(cfg.mart); g('atMult').value = cfg.mult; g('atCont').checked = cfg.cont !== false; paintLayout();
  }
  function paintLayout() {
    box.querySelectorAll('[data-at-mode]').forEach(b => b.classList.toggle('on', b.dataset.atMode === cfg.mode));
    g('atRuleDigits').classList.toggle('at-hide', cfg.mode !== 'digits'); g('atRulePattern').classList.toggle('at-hide', cfg.mode !== 'pattern');
    g('atCd').classList.toggle('at-hide', !NEEDS_DIGIT.includes(cfg.cmp)); g('atTd').classList.toggle('at-hide', cfg.trade === 'even' || cfg.trade === 'odd');
    g('atMultWrap').classList.toggle('at-hide', !cfg.mart);
    const r = tokens(), t = tradeInfo(); g('atPreview').className = 'at-preview' + (r.ok ? '' : ' bad'); g('atPreview').textContent = r.ok ? 'If ' + r.text + ', then trade ' + t.label + '.' : r.error;
  }
  function onClick(e) {
    const m = e.target.closest('[data-at-mode]'); if (m && !S.run) { cfg.mode = m.dataset.atMode; save(); paintLayout(); return; }
    const x = e.target.closest('[data-at-ex]'); if (x && !S.run) { cfg.pat = x.dataset.atEx; g('atPat').value = cfg.pat; save(); paintLayout(); return; }
    if (e.target.closest('#atOpen')) { const c = g('atCard'), open = c.classList.toggle('at-hide') === false; g('atOpen').setAttribute('aria-expanded', open ? 'true' : 'false'); if (open) paintFollow(); return; }
    if (e.target.closest('#atStart')) { start(); return; }
    if (e.target.closest('#atStop')) { finish('Stopped by you. Net ' + (S.net >= 0 ? '+' : '') + S.net.toFixed(2), ''); }
  }
  function onInput() {
    if (S.run) return;
    cfg.n = Number(g('atN').value) || 2; cfg.cmp = g('atCmp').value; cfg.cd = g('atCd').value === '' ? 0 : Number(g('atCd').value); cfg.pat = g('atPat').value; cfg.trade = g('atTrade').value;
    cfg.td = g('atTd').value === '' ? (cfg.trade === 'under' ? 7 : 2) : Number(g('atTd').value);
    cfg.stake = g('atStake').value; cfg.tp = g('atTp').value; cfg.sl = g('atSl').value; cfg.mart = g('atMart').checked; cfg.mult = g('atMult').value; cfg.cont = g('atCont').checked; save(); paintLayout();
  }
  const paintFollow = () => { if (!box) return; const s = selected(); g('atFollow').textContent = 'Following: ' + (s ? s.name : '\u2014') + '  (switch market above and Auto trades follows)'; };
  const status = (t, kind) => { const el = g('atStatus'); if (!el) return; el.className = 'at-status' + (kind ? ' ' + kind : ''); el.textContent = t; };
  const chip = (t, on) => { const c = g('atChip'); if (!c) return; c.textContent = t; c.classList.toggle('on', Boolean(on)); };
  const lockUi = on => { box.querySelectorAll('input,select').forEach(i => { i.disabled = on; }); box.querySelectorAll('[data-at-mode],[data-at-ex]').forEach(b => { b.disabled = on; }); g('atStart').classList.toggle('at-hide', on); g('atStop').classList.toggle('at-hide', !on); };
  const addLog = (m, k) => { try { window.ITC_APP && window.ITC_APP.addLog && window.ITC_APP.addLog(m, k || 'LIVE'); } catch (_) {} };

  // ---- run ----
  function start() {
    if (S.run) return;
    const T = window.ITC_TRADE, md = window.ITC_MARKET_DATA;
    if (!T || !T.ready || !T.ready()) { status('Log in with Deriv to run auto trades.', 'err'); return; }
    if (!md) { status('The market feed is still loading. Try again in a moment.', 'err'); return; }
    const r = tokens(); if (!r.ok) { status(r.error, 'err'); return; }
    const base = R2(Number(cfg.stake)), tp = R2(Number(cfg.tp)), sl = R2(Number(cfg.sl));
    if (!(base >= 0.35)) { status('Enter a stake of at least 0.35.', 'err'); return; }
    if (!(tp > 0) || !(sl > 0)) { status('Enter a take profit and a stop loss above 0.', 'err'); return; }
    { const chk = T.accountCheck && T.accountCheck(); if (chk && !chk.ok) { status(chk.message, 'err'); return; } if (chk && Number.isFinite(chk.balance) && chk.balance < 0.35) { status('Balance too low to trade (' + chk.balance.toFixed(2) + '). Fund the account first.', 'err'); return; } }
    { const lk = window.ITC_LOCK && window.ITC_LOCK.acquire('Auto Trades'); if (lk && !lk.ok) { status(lk.by + ' is running. Stop it first: only one bot can trade at a time.', 'err'); return; } }
    S.run = { base, tp, sl, mult: Math.max(1, Number(cfg.mult) || 2), mart: Boolean(cfg.mart), cont: cfg.cont !== false, live: false, r, t: tradeInfo() }; S.net = 0; S.wins = 0; S.losses = 0; S.trades = 0; S.errors = 0; S.busy = false; S.stake = base;
    lockUi(true); chip('Watching', true); paintFollow();
    addLog('Auto Trades started \u00B7 if ' + r.text + ', then trade ' + S.run.t.label + ' \u00B7 stake ' + base + ' \u00B7 take profit ' + tp + ' \u00B7 stop loss ' + sl, 'LIVE');
    off = md.onTick(onTick); watching(null);
  }
  function finish(why, kind) {
    const run = S.run; if (!run) return; S.run = null; if (off) { off(); off = null; }
    if (window.ITC_LOCK) window.ITC_LOCK.release('Auto Trades');
    lockUi(false); chip('Off', false); status(why, kind === 'win' ? 'ok' : kind === 'loss' || kind === 'halt' ? 'err' : ''); addLog('Auto Trades \u00B7 ' + why, kind === 'win' ? 'WON' : kind === 'loss' ? 'LOST' : 'STOPPED');
    if ((kind === 'win' || kind === 'loss') && window.ITC_BOTMSG) { try { window.ITC_BOTMSG.show({ kind, why, profit: S.net, bot: 'Auto Trades' }); } catch (_) {} }
  }
  const stats = () => S.trades + ' trades \u00B7 ' + S.wins + 'W ' + S.losses + 'L \u00B7 net ' + (S.net >= 0 ? '+' : '') + S.net.toFixed(2);
  function watching(digits) {
    const s = selected(); paintFollow();
    status('Watching ' + (s ? s.name : 'the selected market') + (digits && digits.length ? ' \u00B7 last digits ' + digits.join(' ') : '') + ' \u00B7 waiting for: if ' + S.run.r.text + ', then trade ' + S.run.t.label + ' \u00B7 ' + stats(), 'ok');
  }
  function onTick(t) {
    const run = S.run; if (!run || S.busy) return;
    const s = selected(); if (!s || t.symbol !== s.sym) return;   // only the market selected on the Digit Circles
    if (run.live) { fire(s, ['non-stop']); return; }   // rule already met: keep trading, no more waiting
    const md = window.ITC_MARKET_DATA, need = run.r.tests.length, tk = md.getTicks(s.sym, Math.max(need, 6)), digits = tk.map(x => x.digit), cl = md.digitColors ? md.digitColors(s.sym) : Array(10).fill('');
    watching(digits.slice(-6));
    if (digits.length < need) return;
    const tail = digits.slice(-need); if (!run.r.tests.every((f, i) => f(tail[i], cl))) return;
    fire(s, tail);
  }
  async function fire(s, tail) {
    const run = S.run, T = window.ITC_TRADE; if (!run || S.busy) return; S.busy = true;
    if (run.cont && !run.live) { run.live = true; addLog('Auto Trades \u00B7 rule met on ' + s.name + ' (' + tail.join(' ') + '). Trading non-stop until take profit, stop loss or Stop', 'LIVE'); }
    const amount = Math.floor(S.stake * 100) / 100;
    try {
      if (amount < 0.35) { finish('Stop loss reached. ' + stats(), 'loss'); return; }
      const params = { duration: 1, symbol: s.sym, symbolName: s.name, contract_type: run.t.ct, amount }; if (run.t.barrier !== undefined) params.barrier = run.t.barrier;
      status((run.live ? 'Trading non-stop on ' + s.name : 'Rule met on ' + s.name + ' (' + tail.join(' ') + '). Trading') + ' \u00B7 ' + run.t.label + ' \u00B7 stake ' + amount.toFixed(2) + ' \u00B7 ' + stats(), 'ok');
      let c; try { c = await T.trade(params, true); } catch (e) {
        if (!S.run) return; if (e && e.halt) { finish('Stopped: ' + (e.message || 'trading halted.'), 'halt'); return; }
        S.errors++; if (S.errors >= 4) { finish('Stopped: ' + String((e && e.message) || e), 'loss'); return; }
        status('Could not place the trade, still watching\u2026 ' + String((e && e.message) || e), 'err'); return;
      }
      S.errors = 0;
      const res = await Promise.race([c.settled, sleep(25000).then(() => ({ profit: 0, timeout: true }))]); if (!S.run) return;
      const profit = R2(Number(res && res.profit) || 0); S.net = R2(S.net + profit); S.trades++;
      if (profit > 0) { S.wins++; S.stake = run.base; } else if (profit < 0) { S.losses++; if (run.mart) S.stake = R2(S.stake * run.mult); }
      addLog((profit > 0 ? 'WIN ' : profit < 0 ? 'LOSS ' : 'DONE ') + profit.toFixed(2) + ' \u00B7 ' + s.name + ' \u00B7 ' + run.t.label + ' \u00B7 ' + (tail[0] === 'non-stop' ? 'non-stop' : 'rule met on ' + tail.join(' ')) + ' \u00B7 stake ' + amount.toFixed(2) + ' \u00B7 net ' + S.net.toFixed(2), profit > 0 ? 'WON' : profit < 0 ? 'LOST' : 'LIVE');
      if (S.net >= run.tp) { finish('Take profit reached. Net +' + S.net.toFixed(2), 'win'); return; }
      if (S.net <= -run.sl) { finish('Stop loss reached. Net ' + S.net.toFixed(2), 'loss'); return; }
      if (run.live) { setTimeout(() => { const sel = selected(); if (S.run === run && !S.busy && sel) fire(sel, ['non-stop']); }, 0); }   // next trade right after this one settles
      else watching(null);
    } finally { S.busy = false; }
  }
  window.addEventListener('itc:trade-halt', e => { if (S.run) finish('Stopped: ' + ((e.detail && e.detail.message) || 'trading halted.'), 'halt'); });
  window.addEventListener('itc:analysis-choice', () => { if (box) paintFollow(); });

  // ---- put it under the Strength panel (and keep it there) ----
  function ensure() {
    const anchor = document.getElementById('strengthPanel'); if (!anchor) return;
    if (!box) build();
    if (box.previousElementSibling !== anchor || !document.body.contains(box)) anchor.insertAdjacentElement('afterend', box);
    if (!S.run) paintFollow();
  }
  setInterval(ensure, 1500); ensure();
  window.ITC_AUTOTRADES = { running: () => Boolean(S.run), stop: () => finish('Stopped by you. Net ' + (S.net >= 0 ? '+' : '') + S.net.toFixed(2), '') };
})();
