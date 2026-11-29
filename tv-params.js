// Trading View: small "Trade" button (top right) that opens a window for the trading parameters (market, Rise/Fall, stake,
// take profit, stop loss). Everything you set here is written to the Bot Builder (Trade parameters boxes AND the blocks on the
// canvas), so pressing Run in the Bot Builder places the same Rise/Fall trades you set up while looking at the chart.
(() => {
  'use strict';
  const page = document.getElementById('page-dtrader'); if (!page) return;
  const $ = id => document.getElementById(id);
  page.insertAdjacentHTML('afterbegin',
    '<button type="button" id="tvParamsBtn" class="tv-params-btn" aria-label="Trading parameters" aria-expanded="false" aria-controls="tvParams">\u2699 Trade</button>' +
    '<div class="tv-params hidden" id="tvParams" role="dialog" aria-label="Trading parameters">' +
      '<div class="tv-params-head"><strong>Trading parameters</strong><button type="button" id="tvParamsClose" aria-label="Close">\u00D7</button></div>' +
      '<label for="tvpMarket">Market</label><select id="tvpMarket"></select>' +
      '<label for="tvpSide">Contract type</label><select id="tvpSide"><option value="RISE">Rise</option><option value="FALL">Fall</option><option value="RUNHIGH">Only Ups</option><option value="RUNLOW">Only Downs</option><option value="BOTH">Both (Only Ups + Only Downs)</option></select>' +
      '<label for="tvpTicks" id="tvpTicksLabel">Duration (ticks)</label><select id="tvpTicks"></select>' +
      '<label for="tvpStake">Stake (USD)</label><input id="tvpStake" type="number" min="0.35" step="0.01">' +
      '<div class="tv-params-two"><div><label for="tvpTP">Take profit</label><input id="tvpTP" type="number" min="0" step="0.01"></div>' +
      '<div><label for="tvpSL">Stop loss</label><input id="tvpSL" type="number" min="0" step="0.01"></div></div>' +
      '<p class="tv-params-note" id="tvpNote">Rise/Fall: 1 to 5 ticks. Only Ups / Only Downs: 2 to 5 ticks. These are the same settings as the Bot Builder: open it and press Run to trade them.</p>' +
    '</div>');
  const btn = $('tvParamsBtn'), box = $('tvParams'), mk = $('tvpMarket'), sd = $('tvpSide'), tk = $('tvpTicks'), st = $('tvpStake'), tp = $('tvpTP'), sl = $('tvpSL');
  const fire = (el, evs) => { if (el) evs.forEach(e => el.dispatchEvent(new Event(e, { bubbles: true }))); };
  const setNum = (id, v) => { const el = $(id); if (!el) return; el.value = String(v); fire(el, ['input', 'change']); };

  // ---- read: Bot Builder boxes -> this window (so it always opens showing what the Bot Builder holds) ----
  function fillMarkets() {
    const src = $('marketSelect'); if (!src) return;
    const cur = src.value; mk.innerHTML = [...src.options].map(o => '<option value="' + (o.value || o.textContent) + '">' + o.textContent + '</option>').join(''); mk.value = cur;
  }
  const KIND = v => (v === 'RISE' || v === 'FALL' ? 'Rise / Fall' : 'Only Ups / Only Downs');
  function fillTicks(keep) {   // Rise / Fall: 1 to 5 ticks. Only Ups / Only Downs: 2 to 5 ticks.
    const lo = KIND(sd.value) === 'Rise / Fall' ? 1 : 2, prev = Number(keep || tk.value) || 5;
    tk.innerHTML = Array.from({ length: 6 - lo }, (_, i) => '<option value="' + (lo + i) + '">' + (lo + i) + '</option>').join('');
    tk.value = String(Math.max(lo, Math.min(5, prev)));
  }
  function readBoxes() {
    fillMarkets();
    const cs = $('contractSelect'), xs = $('xSide'), xd = $('xDuration'), ok = { 'Rise / Fall': ['RISE', 'FALL'], 'Only Ups / Only Downs': ['RUNHIGH', 'RUNLOW', 'BOTH'] };
    sd.value = cs && ok[cs.value] && xs && ok[cs.value].includes(xs.value) ? xs.value : 'RUNHIGH';   // default contract type: Only Ups
    if (!window.__tvpDefaulted && sd.value === 'RUNHIGH' && !(cs && ok[cs.value] && xs && ok[cs.value].includes(xs.value))) { window.__tvpDefaulted = true; setTimeout(() => { try { pushContract(); } catch (_) {} }, 0); }   // first open: make the Bot Builder use Only Ups too
    fillTicks(xd && xd.value);
    st.value = ($('stakeInput') || {}).value || ''; tp.value = ($('takeProfitInput') || {}).value || ''; sl.value = ($('stopLossInput') || {}).value || '';
  }

  // ---- write: this window -> Bot Builder boxes + canvas blocks ----
  const ws = () => { try { return window.ITC_BLOCKLY && window.ITC_BLOCKLY.getWorkspace && window.ITC_BLOCKLY.getWorkspace(); } catch (_) { return null; } };
  const varName = b => { try { return String(b.getField('VAR').getText()).trim().toLowerCase(); } catch (_) { return ''; } };
  function setBlockNumber(w, block, input, v) {
    try {
      const inp = block.getInput(input); if (!inp || !inp.connection) return;
      let t = inp.connection.targetBlock();
      if (!t) { t = w.newBlock('math_number'); t.initSvg(); t.render(); inp.connection.connect(t.outputConnection); }
      if (t.type === 'math_number') { const f = t.getField('NUM'); if (f && String(f.getValue()) !== String(v)) f.setValue(String(v)); }
    } catch (_) {}
  }
  function pushVar(w, names, v) {   // Initial Stake / Target Profit / Stop Loss variable blocks on the canvas
    if (!Number.isFinite(v)) return;
    w.getAllBlocks(false).filter(b => b.type === 'variables_set' && names.includes(varName(b)) && b.getRootBlock().type === 'trade_definition').forEach(b => setBlockNumber(w, b, 'VALUE', v));
  }
  function pushCanvas(what) {
    const w = ws(); if (!w) return;
    try {
      if (what === 'stake') { const v = Number(st.value); pushVar(w, ['initial stake'], v); const op = w.getAllBlocks(false).find(b => b.type === 'trade_definition_tradeoptions'); if (op && Number.isFinite(v) && v >= 0.35) setBlockNumber(w, op, 'AMOUNT', v); }
      if (what === 'tp') pushVar(w, ['target profit', 'take profit'], Number(tp.value));
      if (what === 'sl') pushVar(w, ['stop loss'], Number(sl.value));
    } catch (_) {}
  }
  function pushMarket() {
    const ms = $('marketSelect'); if (!ms) return;
    if (![...ms.options].some(o => o.value === mk.value || o.textContent.trim() === mk.value)) ms.add(new Option(mk.value, mk.value));
    ms.value = mk.value; fire(ms, ['change']);   // the Bot Builder writes it onto the canvas market block and remembers it for Run
  }
  function pushContract() {
    const cs = $('contractSelect'), xs = $('xSide'), xd = $('xDuration'); if (!cs || !xs) return;
    fillTicks();
    cs.value = KIND(sd.value); fire(cs, ['change']);   // switches the Bot Builder to this contract type and fills its Side and Duration boxes
    if ([...xs.options].some(o => o.value === sd.value)) { xs.value = sd.value; fire(xs, ['change']); }   // Rise, Fall, Only Ups, Only Downs or Both -> boxes + canvas blocks
    pushTicks();
  }
  function pushTicks() {
    const xd = $('xDuration'); if (!xd) return;
    if (![...xd.options].some(o => o.value === tk.value)) return;
    xd.value = tk.value; fire(xd, ['change']);   // the Bot Builder writes it onto the canvas Duration block
  }
  mk.addEventListener('change', pushMarket);
  sd.addEventListener('change', pushContract);
  tk.addEventListener('change', pushTicks);
  [['stake', st, 'stakeInput'], ['tp', tp, 'takeProfitInput'], ['sl', sl, 'stopLossInput']].forEach(([k, el, id]) => {
    el.addEventListener('change', () => { if (el.value === '') return; setNum(id, el.value); pushCanvas(k); });
  });

  // ---- open / close ----
  const open = () => { readBoxes(); box.classList.remove('hidden'); btn.setAttribute('aria-expanded', 'true'); };
  const close = () => { box.classList.add('hidden'); btn.setAttribute('aria-expanded', 'false'); };
  btn.addEventListener('click', () => (box.classList.contains('hidden') ? open() : close()));
  $('tvParamsClose').addEventListener('click', close);
  window.addEventListener('itc:page-shown', () => { if (!document.body.classList.contains('on-tv')) close(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
})();
