// ITC Quick strategy: pick a staking strategy (Martingale, D'Alembert, Reverse Martingale, Reverse D'Alembert, Oscar's Grind, 1-3-2-6),
// fill in its settings and press Run. Opens from the Dashboard tile and from the Bot Builder's Quick strategy button.
(() => {
  'use strict';
  const LS = 'itc.qs.v1';
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const STRATS = [
    { id: 'martingale', name: 'Martingale', field: 'size', line: 'Multiply the stake after a loss, go back to normal after a win.',
      what: 'After a loss, your next stake is multiplied (usually by 2) so that one win can pay back the losses plus a small profit. After a win you return to your first stake.',
      ex: 'First stake 1, size 2: lose, stake 2. Lose again, stake 4. Win, and the win covers the earlier losses. Back to stake 1.',
      risk: 'Stakes grow very fast in a losing streak. Always set a Loss threshold.' },
    { id: 'dalembert', name: "D'Alembert", field: 'unit', line: 'Add one unit after a loss, remove one unit after a win.',
      what: "A gentler cousin of Martingale. After a loss you add one unit to your stake. After a win you take one unit off, but never go below your first stake. The unit is the dollar amount you type in the Unit box.",
      ex: 'First stake 1, unit 1 dollar: lose, stake 2. Lose, stake 3. Win, stake 2. Win, stake 1.',
      risk: 'Stakes grow slowly, so a bad streak hurts less than Martingale, but recovering takes longer.' },
    { id: 'rmartingale', name: 'Reverse Martingale', field: 'size', line: 'Multiply the stake after a win, go back to normal after a loss.',
      what: 'The opposite of Martingale. You risk the same small stake while losing, and you multiply your stake after each win to ride a winning streak. After any loss you go back to your first stake.',
      ex: 'First stake 1, size 2: win, stake 2. Win, stake 4. Lose, back to stake 1.',
      risk: 'One loss ends the streak and takes the bigger stake with it. Set a Profit threshold to lock gains in.' },
    { id: 'rdalembert', name: "Reverse D'Alembert", field: 'unit', line: 'Add one unit after a win, remove one unit after a loss.',
      what: "The opposite of D'Alembert. After a win you add one unit to the stake. After a loss you take one unit off, never going below your first stake.",
      ex: 'First stake 1, unit 1: win, stake 2. Win, stake 3. Lose, stake 2. Lose, stake 1.',
      risk: 'Grows stake during winning streaks only, so a long losing streak is cheap, but wins stay small.' },
    { id: 'oscar', name: "Oscar's Grind", field: 'unit', line: 'Aim for a small profit every cycle, slowly.',
      what: "You aim to finish each cycle with a profit of one unit (the dollar amount you type in the Unit box). After a loss the stake stays the same. After a win it goes up by one unit, but never higher than needed to reach the cycle's target. When the target is reached the cycle ends and you start again from your first stake.",
      ex: 'First stake 1, unit 1: lose 1, stake stays 1. Win, stake rises slightly. Win again and the cycle total reaches +1. The cycle ends and you restart at 1.',
      risk: 'Slow and steady, with no doubling. A long bad run can still keep a cycle open for a while.' },
    { id: 's1326', name: '1-3-2-6', field: null, line: 'A four-step plan for winning streaks: 1, 3, 2, 6 times the first stake.',
      what: 'The stake follows four steps: 1x, then 3x, 2x and 6x your first stake. Every win moves you to the next step. After the 4th win, or after any loss, you go back to step 1.',
      ex: 'First stake 1: win at 1, then stake 3. Win, then stake 2. Win, then stake 6. Win, and the cycle restarts at 1.',
      risk: 'Needs a streak of wins to pay well. Any loss sends you back to step 1.' }
  ];
  const CONTRACTS = {
    risefall: { label: 'Rise/Fall', sides: [['RISE', 'Rise'], ['FALL', 'Fall']], cond: 'Purchase condition', dur: true },
    overunder: { label: 'Over/Under', sides: [['OVER', 'Over'], ['UNDER', 'Under']], cond: 'Purchase condition', digit: 4 },
    evenodd: { label: 'Even/Odd', sides: [['EVEN', 'Even'], ['ODD', 'Odd']], cond: 'Purchase condition' },
    matchesdiffers: { label: 'Matches/Differs', sides: [['MATCH', 'Matches'], ['DIFFER', 'Differs']], cond: 'Purchase condition', digit: 5 }
  };
  const FALLBACK = [['Volatility 10 (1s) Index', '1HZ10V'], ['Volatility 25 (1s) Index', '1HZ25V'], ['Volatility 50 (1s) Index', '1HZ50V'], ['Volatility 75 (1s) Index', '1HZ75V'], ['Volatility 100 (1s) Index', '1HZ100V'], ['Volatility 10 Index', 'R_10'], ['Volatility 25 Index', 'R_25'], ['Volatility 50 Index', 'R_50'], ['Volatility 75 Index', 'R_75'], ['Volatility 100 Index', 'R_100']];
  const markets = () => { try { const m = window.ITC_MARKET_DATA.getMarkets().filter(x => x.symbol).map(x => [x.name, x.symbol]); if (m.length) return m; } catch (_) {} return FALLBACK; };
  const saved = () => { try { return JSON.parse(localStorage.getItem(LS)) || {}; } catch (_) { return {}; } };
  const keep = (id, v) => { try { const a = saved(); a[id] = v; localStorage.setItem(LS, JSON.stringify(a)); } catch (_) {} };

  const CSS = '#iq{position:fixed;inset:0;z-index:9000;display:none;flex-direction:column;background:#0c1013;color:#e8e8e8;font-family:inherit}#iq.on{display:flex}'
    + '.iq-head{display:flex;align-items:center;justify-content:space-between;padding:calc(14px + env(safe-area-inset-top,0px)) 16px 12px;font-weight:800;font-size:16px}.iq-x{background:none;border:0;color:#e8e8e8;font-size:26px;line-height:1;cursor:pointer;padding:0 4px}'
    + '.iq-bar{display:flex;gap:4px;padding:0 16px}.iq-bar i{flex:1;height:3px;border-radius:2px;background:#2a2f33}.iq-bar i.on{background:#d9a93f}'
    + '.iq-body{flex:1;overflow:auto;padding:14px 16px 24px}.iq-search{width:100%;box-sizing:border-box;padding:11px 14px;border-radius:10px;border:1px solid #2a2f33;background:#141a1e;color:#e8e8e8;font:inherit;font-size:14px;margin-bottom:6px}'
    + '.iq-row{display:flex;align-items:center;gap:10px;width:100%;padding:15px 2px;background:none;border:0;border-bottom:1px solid #20262a;color:#e8e8e8;font:inherit;font-size:15px;text-align:left;cursor:pointer}.iq-row b{flex:1;font-weight:600}.iq-row small{display:block;margin-top:3px;color:#8f969b;font-weight:400;font-size:12px}.iq-row .iq-ch{color:#8f969b}'
    + '.iq-i{flex:0 0 auto;display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:50%;border:1px solid #6a5a2a;background:none;color:#f0d18a;font:700 13px/1 Georgia,serif;cursor:pointer;padding:0}'
    + '.iq-card{background:#141a1e;border-radius:12px;padding:14px;margin-bottom:12px}.iq-sum{display:flex;justify-content:space-between;align-items:center;font-size:13px;color:#aeb4b8;padding:3px 0}.iq-sum b{color:#fff;display:inline-flex;align-items:center;gap:8px}'
    + '.iq-f{margin-bottom:14px}.iq-f label{display:block;margin-bottom:6px;font-size:12.5px;color:#aeb4b8}.iq-f input,.iq-f select{width:100%;box-sizing:border-box;padding:11px 12px;border-radius:9px;border:1px solid #2a2f33;background:#0c1013;color:#fff;font:inherit;font-size:15px}'
    + '.iq-f.bad input{border-color:#e5484d}.iq-e{display:none;margin-top:5px;font-size:12px;color:#ff8a80}.iq-f.bad .iq-e{display:block}.iq-h{margin-top:5px;font-size:11.5px;color:#7d858a;line-height:1.4}'
    + '.iq-seg{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:0;border-radius:9px;overflow:hidden;border:1px solid #2a2f33}.iq-seg button{padding:11px;background:#0c1013;border:0;color:#aeb4b8;font:inherit;font-size:14px;cursor:pointer}.iq-seg button.on{background:#d9a93f;color:#1a1304;font-weight:800}'
    + '.iq-note{font-size:12px;color:#aeb4b8;margin:4px 2px 0}.iq-err{color:#ff8a80;font-size:13px;margin:6px 2px 0}'
    + '.iq-foot{display:flex;gap:10px;padding:12px 16px calc(12px + env(safe-area-inset-bottom,0px));border-top:1px solid #20262a;background:#0c1013}.iq-foot button{flex:1;padding:13px;border-radius:10px;font:inherit;font-size:15px;font-weight:800;cursor:pointer}'
    + '.iq-back{background:none;border:1px solid #3a4146;color:#e8e8e8}.iq-run{border:0;background:linear-gradient(135deg,#ffe08a,#d9a93f);color:#1a1304}.iq-run[disabled]{opacity:.35;cursor:default}'
    + '#iqx{position:fixed;inset:0;z-index:9100;display:none;align-items:flex-end;background:rgba(0,0,0,.6)}#iqx.on{display:flex}'
    + '.iqx-sheet{width:100%;max-height:82vh;overflow:auto;box-sizing:border-box;padding:20px 18px calc(18px + env(safe-area-inset-bottom,0px));border-radius:18px 18px 0 0;background:#161c20}.iqx-sheet h3{margin:0 0 4px;font-size:19px;color:#fff}.iqx-sheet h4{margin:16px 0 4px;font-size:11.5px;letter-spacing:.12em;text-transform:uppercase;color:#c9b27a}.iqx-sheet p{margin:0;font-size:14px;line-height:1.55;color:#d8d8d8}'
    + '.iqx-btns{display:flex;gap:10px;margin-top:20px}.iqx-btns button{flex:1;padding:12px;border-radius:10px;font:inherit;font-size:14px;font-weight:800;cursor:pointer}';

  let root, xRoot, st = null, step = 1, query = '';
  const $ = (sel, el) => (el || root).querySelector(sel);
  function build() {
    if (root) return;
    const css = document.createElement('style'); css.textContent = CSS; document.head.appendChild(css);
    root = document.createElement('div'); root.id = 'iq'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); document.body.appendChild(root);
    xRoot = document.createElement('div'); xRoot.id = 'iqx'; document.body.appendChild(xRoot);
    xRoot.addEventListener('click', e => { if (e.target === xRoot || e.target.closest('[data-x="close"]')) { xRoot.classList.remove('on'); return; } const u = e.target.closest('[data-x="use"]'); if (u) { xRoot.classList.remove('on'); choose(u.dataset.id); } });
    root.addEventListener('click', onClick); root.addEventListener('input', onInput);
  }
  const strat = id => STRATS.find(s => s.id === id);
  function explain(id, canUse) {
    const s = strat(id); if (!s) return;
    xRoot.innerHTML = '<div class="iqx-sheet"><h3>' + esc(s.name) + '</h3><p style="color:#aeb4b8">' + esc(s.line) + '</p><h4>How it works</h4><p>' + esc(s.what) + '</p><h4>Example</h4><p>' + esc(s.ex) + '</p><h4>Watch out</h4><p>' + esc(s.risk) + ' No staking plan changes the odds of a single trade; it only changes how your stake moves.</p>'
      + '<div class="iqx-btns"><button type="button" class="iq-back" data-x="close">Got it</button>' + (canUse ? '<button type="button" class="iq-run" data-x="use" data-id="' + esc(id) + '">Use this strategy</button>' : '') + '</div></div>';
    xRoot.classList.add('on');
  }
  function head(t) { return '<div class="iq-head"><span>' + t + '</span><button type="button" class="iq-x" data-a="close" aria-label="Close">×</button></div><div class="iq-bar"><i class="on"></i><i class="' + (step === 2 ? 'on' : '') + '"></i></div>'; }
  function renderList() {
    step = 1; const q = query.trim().toLowerCase(), list = STRATS.filter(s => !q || s.name.toLowerCase().includes(q));
    root.innerHTML = head('Step 1/2: Choose your strategy') + '<div class="iq-body"><input class="iq-search" type="search" placeholder="Search" value="' + esc(query) + '" aria-label="Search strategies">'
      + list.map(s => '<div class="iq-row" role="button" tabindex="0" data-a="pick" data-id="' + s.id + '"><b>' + esc(s.name) + '<small>' + esc(s.line) + '</small></b><button type="button" class="iq-i" data-a="info" data-id="' + s.id + '" aria-label="What is ' + esc(s.name) + '?">i</button><span class="iq-ch">›</span></div>').join('')
      + (list.length ? '' : '<p class="iq-note">No strategy matches your search.</p>') + '</div>';
    const inp = $('.iq-search'); if (query) { inp.focus(); inp.setSelectionRange(query.length, query.length); }
  }
  function defaults(id) {
    const s = strat(id), m = markets(), sv = saved()[id] || {};
    return Object.assign({ sid: id, symbol: (m.find(x => x[1] === '1HZ100V') || m[0])[1], kind: 'risefall', side: 'RISE', digit: 4, stake: 1, dur: 5, tp: '', sl: '', size: 2, unit: 1 }, sv, { sid: id });
  }
  function choose(id) { st = defaults(id); renderForm(); }
  function renderForm() {
    step = 2; const s = strat(st.sid), c = CONTRACTS[st.kind], m = markets(), real = (() => { try { return window.ITC_DERIV_ACCOUNT.getStatus().account.account_type === 'real'; } catch (_) { return false; } })();
    if (!c.sides.some(x => x[0] === st.side)) st.side = c.sides[0][0];
    root.innerHTML = head('Step 2/2: Set up your strategy') + '<div class="iq-body"><div class="iq-card"><div class="iq-sum"><span>Trade type</span><b>Options</b></div><div class="iq-sum"><span>Strategy</span><b>' + esc(s.name) + ' <button type="button" class="iq-i" data-a="info" data-id="' + s.id + '" aria-label="What is ' + esc(s.name) + '?">i</button></b></div></div>'
      + '<div class="iq-card">'
      + '<div class="iq-f"><label>Asset</label><select data-k="symbol">' + m.map(x => '<option value="' + esc(x[1]) + '"' + (x[1] === st.symbol ? ' selected' : '') + '>' + esc(x[0]) + '</option>').join('') + '</select></div>'
      + '<div class="iq-f"><label>Contract type</label><select data-k="kind">' + Object.keys(CONTRACTS).map(k => '<option value="' + k + '"' + (k === st.kind ? ' selected' : '') + '>' + CONTRACTS[k].label + '</option>').join('') + '</select></div>'
      + '<div class="iq-f"><label>' + c.cond + '</label><div class="iq-seg">' + c.sides.map(x => '<button type="button" data-a="side" data-v="' + x[0] + '" class="' + (x[0] === st.side ? 'on' : '') + '">' + x[1] + '</button>').join('') + '</div></div>'
      + (c.digit !== undefined ? '<div class="iq-f" data-f="digit"><label>Prediction (last digit 0-9)</label><input type="number" inputmode="numeric" data-k="digit" value="' + esc(st.digit) + '"><div class="iq-e"></div></div>' : '')
      + '<div class="iq-f" data-f="stake"><label>Initial stake (USD)</label><input type="number" inputmode="decimal" step="0.01" data-k="stake" value="' + esc(st.stake) + '"><div class="iq-e"></div></div>'
      + (c.dur ? '<div class="iq-f" data-f="dur"><label>Duration (ticks)</label><input type="number" inputmode="numeric" data-k="dur" value="' + esc(st.dur) + '"><div class="iq-e"></div></div>' : '')
      + '</div><div class="iq-card">'
      + '<div class="iq-f" data-f="tp"><label>Profit threshold (USD)</label><input type="number" inputmode="decimal" step="0.01" data-k="tp" value="' + esc(st.tp) + '" placeholder="0.00"><div class="iq-e"></div><div class="iq-h">The bot stops when your total profit reaches this.</div></div>'
      + '<div class="iq-f" data-f="sl"><label>Loss threshold (USD)</label><input type="number" inputmode="decimal" step="0.01" data-k="sl" value="' + esc(st.sl) + '" placeholder="0.00"><div class="iq-e"></div><div class="iq-h">The bot stops when your total loss reaches this.</div></div>'
      + (s.field === 'size' ? '<div class="iq-f" data-f="size"><label>Size</label><input type="number" inputmode="decimal" step="0.1" data-k="size" value="' + esc(st.size) + '"><div class="iq-e"></div><div class="iq-h">How many times the stake is multiplied.</div></div>' : '')
      + (s.field === 'unit' ? '<div class="iq-f" data-f="unit"><label>Unit (USD)</label><input type="number" inputmode="decimal" step="0.1" data-k="unit" value="' + esc(st.unit) + '"><div class="iq-e"></div><div class="iq-h">' + (s.id === 'oscar' ? 'The profit you aim for in each cycle, in dollars. Type any amount, for example 1 or 0.50.' : 'The dollar amount added to the stake after a loss and taken off after a win. Type any amount, for example 0.50.') + '</div></div>' : '')
      + '</div><p class="iq-note">Runs on your selected ' + (real ? '<b style="color:#ff8a80">REAL</b>' : 'Demo') + ' account.</p><div class="iq-err" id="iqErr"></div></div>'
      + '<div class="iq-foot"><button type="button" class="iq-back" data-a="back">Back</button><button type="button" class="iq-run" data-a="run">Run</button></div>';
    validate(false);
  }
  const num = v => (v === '' || v == null ? NaN : Number(v));
  function validate(show) {
    const s = strat(st.sid), c = CONTRACTS[st.kind], err = {};
    if (!(num(st.stake) >= 0.35)) err.stake = 'Minimum stake is 0.35';
    if (st.tp === '' || !(num(st.tp) > 0)) err.tp = 'Field cannot be empty';
    if (st.sl === '' || !(num(st.sl) > 0)) err.sl = 'Field cannot be empty';
    if (c.dur && !(Number.isInteger(num(st.dur)) && num(st.dur) >= 1 && num(st.dur) <= 10)) err.dur = 'Enter 1 to 10 ticks';
    if (c.digit !== undefined) { const d = num(st.digit), lo = st.side === 'UNDER' ? 1 : 0, hi = st.side === 'OVER' ? 8 : 9; if (!Number.isInteger(d) || d < lo || d > hi) err.digit = 'Enter a digit from ' + lo + ' to ' + hi; }
    if (s.field === 'size' && !(num(st.size) >= 1)) err.size = 'Size must be 1 or more';
    if (s.field === 'unit' && !(num(st.unit) > 0)) err.unit = 'Unit must be more than 0';
    root.querySelectorAll('.iq-f[data-f]').forEach(f => { const k = f.dataset.f, bad = Boolean(err[k]); f.classList.toggle('bad', bad); const e = f.querySelector('.iq-e'); if (e) e.textContent = err[k] || ''; });
    const run = $('.iq-run'); if (run) run.disabled = Object.keys(err).length > 0;
    return Object.keys(err).length === 0;
  }
  function onInput(e) {
    if (e.target.classList.contains('iq-search')) { query = e.target.value; renderList(); return; }
    const k = e.target.dataset && e.target.dataset.k; if (!k || !st) return;
    st[k] = e.target.value;
    if (k === 'kind') { st.side = CONTRACTS[st.kind].sides[0][0]; if (CONTRACTS[st.kind].digit !== undefined) st.digit = CONTRACTS[st.kind].digit; renderForm(); return; }
    validate(false);
  }
  function onClick(e) {
    const a = e.target.closest('[data-a]'); if (!a) return;
    const act = a.dataset.a;
    if (act === 'close') close();
    else if (act === 'info') { e.stopPropagation(); explain(a.dataset.id, step === 1); }
    else if (act === 'pick') choose(a.dataset.id);
    else if (act === 'back') renderList();
    else if (act === 'side') { st.side = a.dataset.v; renderForm(); }
    else if (act === 'run') run();
  }
  function run() {
    if (!validate(true)) return;
    const s = strat(st.sid), c = CONTRACTS[st.kind], errEl = $('#iqErr');
    const o = { name: s.name + ' (Quick strategy)', symbol: st.symbol, contract: st.kind, side: st.side, barrier: c.digit !== undefined ? Number(st.digit) : undefined, duration: c.dur ? Number(st.dur) : undefined,
      stake: Number(st.stake), tp: Number(st.tp), sl: Number(st.sl), plan: { kind: s.id, size: Number(st.size) || 2, unit: Number(st.unit) || 1, label: s.name } };
    let res; try { res = window.ITC_APP.startQuick(o); } catch (ex) { res = { error: ex.message || 'Could not start.' }; }
    if (res && res.error) { if (errEl) errEl.textContent = res.error; return; }
    keep(st.sid, { symbol: st.symbol, kind: st.kind, side: st.side, digit: st.digit, stake: st.stake, dur: st.dur, tp: st.tp, sl: st.sl, size: st.size, unit: st.unit });
    close(); try { window.ITC_APP.openBuilder(); } catch (_) {}
  }
  function close() { if (root) root.classList.remove('on'); if (xRoot) xRoot.classList.remove('on'); document.documentElement.style.overflow = ''; }
  function open() { build(); query = ''; renderList(); root.classList.add('on'); document.documentElement.style.overflow = 'hidden'; }
  window.ITC_QUICK = { open, close };
})();
