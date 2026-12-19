(() => {
  'use strict';
  const $ = (s, root = document) => root.querySelector(s);
  const money = n => '$' + Number(n || 0).toLocaleString('en-US', {minimumFractionDigits:2, maximumFractionDigits:2});

  // Risk calculator: shows the balance, takes the total amount to risk on a dial pad, and gives stake 5% / take profit 10% / stop loss 20% of it,
  // with the martingale (default x2) risk exposure. It estimates only; real payouts vary.
  (() => {
    const MIN_STAKE = 0.35, STAKE_PCT = 5, TP_PCT = 10, SL_PCT = 20, MAX_ROWS = 12;
    const st = { amt: '', mult: 2 };
    const balEl = document.getElementById('headerBalanceValue');
    const curSym = () => { const t = (balEl && balEl.textContent || '').trim(), m = t.match(/^[^0-9\-.]*/), p = m ? m[0].trim() : ''; return /^(connect|no real|log)/i.test(t) ? '$' : (p || '$'); };
    const num = v => Number(String(v).replace(/[^0-9.]/g, '')) || 0;
    const fmt = n => curSym() + Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    function paintBalance() {
      const t = (balEl && balEl.textContent || '').trim(), note = document.getElementById('headerBalanceNote') || document.querySelector('.account-balance-widget small');
      const has = /[0-9]/.test(t);
      $('#rcBalance').textContent = has ? t : '—';
      $('#rcBalNote').textContent = has ? ((note && note.textContent.trim()) || '') : 'Log in with Deriv to see your balance.';
      $('#rcCur').textContent = curSym();
    }
    function calc() {
      const amt = num(st.amt), mart = $('#riskMartingale').checked, mult = st.mult;
      $('#rcAmount').textContent = st.amt === '' ? '0' : st.amt;
      $('#rcMultRow').style.opacity = mart ? '1' : '.4';
      const out = id => $(id), warn = $('#rcWarn');
      if (amt <= 0) { ['#rcStake', '#rcTP', '#rcSL', '#rcExposure', '#rcExpPct', '#rcSteps'].forEach(i => { out(i).textContent = '—'; }); $('#rcTable').innerHTML = ''; warn.textContent = 'Enter an amount to see your plan.'; warn.classList.remove('risk-danger-text'); return; }
      let stake = amt * STAKE_PCT / 100, raised = false; if (stake < MIN_STAKE) { stake = MIN_STAKE; raised = true; }
      const tp = amt * TP_PCT / 100, sl = amt * SL_PCT / 100, rows = []; let cum = 0, hit = -1;
      for (let i = 0; i < MAX_ROWS; i++) { const s = stake * (mart ? Math.pow(mult, i) : 1); cum += s; rows.push({ s, cum }); if (cum >= sl) { hit = i; break; } }
      const exposure = rows[rows.length - 1].cum, pct = exposure / amt * 100;
      $('#rcStake').textContent = fmt(stake); $('#rcTP').textContent = fmt(tp); $('#rcSL').textContent = fmt(sl);
      $('#rcExposure').textContent = fmt(exposure); $('#rcExpPct').textContent = pct.toFixed(0) + '%'; $('#rcSteps').textContent = hit >= 0 ? String(rows.length) : rows.length + '+';
      $('#rcExpPct').classList.toggle('risk-danger', pct > 100);
      $('#rcTable').innerHTML = '<div class="h"><span>Trade</span><span>Stake</span><span>Lost so far</span></div>' + rows.map((r, i) => '<div class="' + (i === hit ? 'hit' : '') + '"><span>' + (i === 0 ? 'Start' : 'After loss ' + i) + '</span><span>' + fmt(r.s) + '</span><span>' + fmt(r.cum) + (i === hit ? ' · stop loss' : '') + '</span></div>').join('');
      const bal = num(balEl && balEl.textContent), msgs = [];
      if (raised) msgs.push('Stake raised to the ' + fmt(MIN_STAKE) + ' minimum (5% was lower).');
      if (mart && exposure > sl) msgs.push('The last martingale stake carries the loss past your ' + fmt(sl) + ' stop loss, to ' + fmt(exposure) + '.');
      if (pct > 100) msgs.push('Warning: this sequence can lose more than the ' + fmt(amt) + ' you planned to risk. Do not assume martingale will recover losses.');
      if (bal > 0 && amt > bal) msgs.push('That amount is more than your balance.');
      warn.textContent = msgs.length ? msgs.join(' ') : 'If every trade in the list loses you lose ' + fmt(exposure) + ' (' + pct.toFixed(0) + '% of what you planned to risk). Estimate only; payouts vary.';
      warn.classList.toggle('risk-danger-text', pct > 100 || (bal > 0 && amt > bal));
    }
    function press(k) {
      let a = st.amt;
      if (k === 'del') a = a.slice(0, -1);
      else if (k === '.') { if (!a.includes('.')) a = (a || '0') + '.'; }
      else { if (a.includes('.') && a.split('.')[1].length >= 2) return; if (a.replace('.', '').length >= 9) return; a = (a === '0' ? '' : a) + k; }
      st.amt = a; calc();
    }
    $('#rcPad')?.addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (b) press(b.dataset.k); });
    $('#rcClear')?.addEventListener('click', () => { st.amt = ''; calc(); });
    $('#rcUseBal')?.addEventListener('click', () => { const b = num(balEl && balEl.textContent); if (b > 0) { st.amt = String(Math.floor(b * 100) / 100); calc(); } });
    $('#rcMultMinus')?.addEventListener('click', () => { st.mult = Math.max(1, Math.round((st.mult - 0.5) * 10) / 10); $('#rcMult').textContent = st.mult; calc(); });
    $('#rcMultPlus')?.addEventListener('click', () => { st.mult = Math.min(10, Math.round((st.mult + 0.5) * 10) / 10); $('#rcMult').textContent = st.mult; calc(); });
    $('#riskMartingale')?.addEventListener('change', calc);
    document.addEventListener('keydown', e => { const pg = document.getElementById('page-riskcalc'); if (!pg || !pg.classList.contains('active') || e.ctrlKey || e.metaKey || /INPUT|TEXTAREA|SELECT/.test((e.target.tagName || ''))) return; if (/^[0-9.]$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') press('del'); });
    if (balEl) new MutationObserver(() => { paintBalance(); calc(); }).observe(balEl, { childList: true, characterData: true, subtree: true });
    setInterval(paintBalance, 3000); paintBalance(); calc();
  })();

  // Smart Scanner ranks only observed recent ticks, and never claims to predict the next result.
  // ---- Smart Analysis: continuous scan. Keeps scanning (with a clock tick) until you press Stop; shows the best 5 right now ----
  const SCAN_STEP = 1500, TOP_N = 5;
  // The scan sound plays only while the Smart Analysis view itself is on screen (silent on Digit Circles and other pages).
  const smartViewShowing = () => { const pg = document.querySelector('#page-signals.active'), panel = pg && pg.querySelector('.scanner-panel'); return !!panel && !panel.hidden && panel.getBoundingClientRect().height > 0; };
  let scanTimer = null, scanT0 = 0, lastSig = '';
  const rankNow = (family, windowSize) => window.ITC_AI_RULES?.scanAll ? window.ITC_AI_RULES.scanAll(family, windowSize) : [];
  // best setup per market, strongest first
  function topGood(list) {
    const best = new Map();
    list.filter(m => m.eligible === true && Number.isFinite(m.score)).forEach(m => { const k = m.name || m.market; if (!best.has(k) || m.score > best.get(k).score) best.set(k, { ...m, name: k }); });
    return [...best.values()].sort(window.ITC_AI_RULES?.sortSetups || ((a, b) => (b.rules || 0) - (a.rules || 0) || b.score - a.score)).slice(0, TOP_N);
  }
  function rowsHtml(list) {
    return list.map((m, i) => { const eds = (m.entryDigits || []).map(x => x.digit), ed = eds.join(' · ');
      const attrs = `data-send-bot="1" data-market="${m.name}" data-symbol="${m.symbol || ''}" data-family="${m.family || ''}" data-side="${m.side || ''}" data-target="${m.target === undefined ? '' : m.target}" data-entry="${m.entry || ''}" data-entry-digits="${eds.join(',')}"`;
      return `<div class="scanner-result-row pop" style="--i:${i}"><span class="scanner-rank">${i + 1}</span><div class="scanner-market"><strong>${m.name}</strong><small>${m.symbol} · ${m.sample || 0} ticks checked</small><button class="use-market-button" type="button" ${attrs}>▶ Send to bot</button></div><div class="scanner-entry"><small>Trade</small><strong>${m.entry || '—'} <span class="rules-badge r${Math.min(m.rules || 1, 3)}">${m.rules || 1} rule${(m.rules || 1) > 1 ? 's' : ''} met</span></strong><span>${m.label}</span>${ed ? `<span class="entry-digits">Entry digits: <b>${ed}</b></span>` : ''}</div><div class="scanner-score"><strong>${m.score.toFixed(1)}%</strong><div><i style="width:${Math.max(0, Math.min(100, m.score))}%"></i></div><small>seen in last ${m.sample || 0} ticks</small></div></div>`; }).join('');
  }
  function stopScan(btn) { if (scanTimer) clearTimeout(scanTimer); scanTimer = null; window.ITC_SOUND?.stopScan?.('smart'); const b = btn || $('#runScanner'); if (b) { b.textContent = '⌕ Scan markets'; b.classList.remove('is-scanning'); } }
  function showResults(ranked, note) {
    const r = $('#scannerResults'), good = topGood(ranked);
    r.innerHTML = good.length ? `<div class="scan-found">${good.length} market${good.length > 1 ? 's' : ''} qualified${note ? ' · ' + note : ''}</div>` + rowsHtml(good)
      : '<div class="scanner-empty">No market qualified right now. Try scanning again in a moment.</div>';
  }
  // One scan = one pass through every market (the Volatility, 1-second and Jump indices), then it stops on the best 5 and leaves them still,
  // so nothing changes under your finger while you read. Press Scan markets again for a fresh pass.
  const SCAN_TOTAL_MS = 30000;
  function runScanner() {
    const btn = $('#runScanner'), result = $('#scannerResults');
    const family = $('#scannerContract')?.value || 'overunder', windowSize = Number($('#scannerWindow')?.value || 1000);
    if (scanTimer) { stopScan(btn); result.innerHTML = '<div class="scanner-empty">Scan stopped. Press Scan markets to start a fresh pass.</div>'; return; }
    let markets = window.ITC_MARKET_DATA?.getMarkets?.() || [];
    if (window.ITC_AI_RULES?.marketPref?.() === '1s-only') markets = markets.filter(m => window.ITC_AI_RULES.is1s(m.name));   // only if you chose "1-second markets only" in Settings
    if (!markets.length) { result.innerHTML = '<div class="scanner-empty">Market data is not available yet. Wait a moment for the live feed and try again.</div>'; return; }
    const total = markets.length, found = [], pace = Math.min(2000, Math.max(400, Math.round(SCAN_TOTAL_MS / total))); let i = 0, hits = 0; scanT0 = Date.now();   // one scan takes about 30 seconds, so the sonar keeps pinging the whole way
    btn.textContent = '■ Stop scan'; btn.classList.add('is-scanning');
    result.innerHTML = '<div class="scan-stage"><div class="scan-radar" id="scanRadar" aria-hidden="true"><i class="rg r1"></i><i class="rg r2"></i><i class="rg r3"></i><i class="rsweep"></i><i class="rdot"></i></div><div class="scan-info"><small>Checking market</small><strong id="scanNow">…</strong><div class="scan-bar"><i id="scanBar"></i></div><span id="scanCount">0 / ' + total + ' markets · 0 qualify</span><em id="scanSnd" class="scan-snd"></em></div></div>';
    window.ITC_SOUND?.startScan?.('smart', smartViewShowing);
    const finish = () => {
      stopScan(btn);
      const good = topGood(found), secs = Math.max(1, Math.round((Date.now() - scanT0) / 1000));
      result.innerHTML = good.length
        ? `<div class="scan-found scan-done">Best ${good.length} signal${good.length > 1 ? 's' : ''} · ${total} markets scanned in ${secs}s</div>${rowsHtml(good)}<div class="scan-again">Scan complete. These stay as they are. Press <b>Scan markets</b> for a fresh pass.</div>`
        : `<div class="scanner-empty">${total} markets scanned. None qualifies right now. Press Scan markets to try again in a moment.</div>`;
    };
    const step = () => {
      const now = $('#scanNow'), bar = $('#scanBar'), cnt = $('#scanCount'), radar = $('#scanRadar');
      if (!now || !bar) { stopScan(btn); return; }
      const m = markets[i]; now.textContent = m.name;
      let res = []; try { res = window.ITC_AI_RULES?.scanMarket?.(m, family, windowSize) || []; } catch (_) { res = []; }
      found.push(...res);
      if (res.some(x => x.eligible === true && Number.isFinite(x.score))) { hits++; if (radar) { const ang = ((i * 137.5) % 360) * Math.PI / 180, rad = 22 + ((i * 29) % 24), p = document.createElement('b'); p.className = 'blip'; p.style.left = (50 + Math.cos(ang) * rad).toFixed(1) + '%'; p.style.top = (50 + Math.sin(ang) * rad).toFixed(1) + '%'; radar.appendChild(p); } }
      { const sn = $('#scanSnd'), st = window.ITC_SOUND?.sonarStatus?.() || ''; if (sn) sn.textContent = st.startsWith('fallback') && Date.now() - scanT0 > 2500 ? '🔇 Sonar sound did not load (' + st.slice(10) + ')' : ''; }
      i++; bar.style.width = (i / total * 100).toFixed(1) + '%'; cnt.textContent = i + ' / ' + total + ' markets · ' + hits + ' qualify';
      if (i < total) scanTimer = setTimeout(step, pace); else scanTimer = setTimeout(finish, 450);
    };
    scanTimer = setTimeout(step, 250);
  }
  // changing the contract type or tick sample while a scan is running cancels it; press Scan markets again to use the new choice
  ['scannerContract', 'scannerWindow'].forEach(id => $('#' + id)?.addEventListener('change', () => { if (scanTimer) { stopScan($('#runScanner')); $('#scannerResults').innerHTML = '<div class="scanner-empty">Settings changed. Press Scan markets to scan again.</div>'; } }));
  $('#scannerResults')?.addEventListener('click', event => {
    const b = event.target.closest('[data-send-bot]'); if (!b) return;
    const eds = (b.dataset.entryDigits || '').split(',').filter(Boolean).map(Number);
    window.ITC_APP?.sendToScannerBot?.({ market: b.dataset.market, symbol: b.dataset.symbol, family: b.dataset.family, side: b.dataset.side, target: b.dataset.target === '' ? undefined : Number(b.dataset.target), entry: b.dataset.entry, entryDigits: eds });
  });
  window.ITC_SCANNER = { showResults };
  $('#runScanner')?.addEventListener('click', runScanner);
  $('#scannerResults')?.addEventListener('click', event => {
    const button = event.target.closest('[data-use-market]');
    if (!button) return;
    const name = button.dataset.useMarket;
    window.ITC_MARKET_DATA?.selectMarket?.(name);
    const select = $('#analysisMarketSelect'); if (select && [...select.options].some(option => option.value === name || option.textContent.trim() === name)) select.value = name;
    const marketSelect = $('#marketSelect'); if (marketSelect && [...marketSelect.options].some(option => option.value === name || option.textContent.trim() === name)) marketSelect.value = name;
    const badge = $('#sharedMarketBadge'); if (badge) badge.textContent = `SELECTED · ${name}`;
    const status = $('#blocklyFootnote'); if (status) status.textContent = `Shared market set to ${name}. This changes the selected symbol, not the strategy's execution logic.`;
  });
  $('#scannerContract')?.addEventListener('change', () => {
    const target = $('#scannerTarget');
    const side = $('#scannerSide');
    if (side) { side.disabled = $('#scannerContract').value !== 'overunder'; side.closest('div').style.opacity = side.disabled ? '.45' : '1'; }
    target.disabled = $('#scannerContract').value === 'evenodd';
    target.closest('div').style.opacity = target.disabled ? '.45' : '1';
  });

  // Blockly-powered visual editor. The supplied Deriv DBot XML is imported as a visual structure.
  // Deriv-specific block definitions are not supplied by Blockly, so unknown block types are represented
  // with editable fields and the original named value/statement connections where present.
  let blocklyWorkspace = null;
  function prepareImportedDobotDefinitions(xmlText) {
    if (!window.Blockly || !xmlText) return false;
    const parsed = new DOMParser().parseFromString(xmlText, 'application/xml');
    if (parsed.querySelector('parsererror')) throw new Error('The supplied bot XML is not valid XML.');
    const schemas = new Map();
    const nodes = [...parsed.querySelectorAll('block, shadow')];
    nodes.forEach(node => {
      const type = node.getAttribute('type');
      if (!type || Blockly.Blocks[type]) return;
      let schema = schemas.get(type);
      if (!schema) { schema = { fields: new Set(), values: new Set(), statements: new Set(), usage: 'statement' }; schemas.set(type, schema); }
      const parent = node.parentElement?.tagName?.toLowerCase();
      if (parent === 'value') schema.usage = 'output';
      for (const field of node.children) {
        const tag = field.tagName.toLowerCase();
        if (tag === 'field' && field.getAttribute('name')) schema.fields.add(field.getAttribute('name'));
        if (tag === 'value' && field.getAttribute('name')) schema.values.add(field.getAttribute('name'));
        if (tag === 'statement' && field.getAttribute('name')) schema.statements.add(field.getAttribute('name'));
      }
    });
    schemas.forEach((schema, type) => {
      if (Blockly.Blocks[type]) return;
      Blockly.Blocks[type] = {
        init() {
          this.appendDummyInput().appendField(type);
          schema.fields.forEach(name => {
            this.appendDummyInput().appendField(`${name}:`).appendField(new Blockly.FieldTextInput(''), name);
          });
          schema.values.forEach(name => this.appendValueInput(name).appendField(name));
          schema.statements.forEach(name => this.appendStatementInput(name).appendField(name));
          if (schema.usage === 'output') this.setOutput(true);
          else { this.setPreviousStatement(true); this.setNextStatement(true); }
          const hue = type.startsWith('math_') ? 230 : type.startsWith('text') ? 20 : type.startsWith('logic_') ? 210 : type.startsWith('variables_') ? 330 : '#22ff7a';
          this.setColour(hue);
          this.setTooltip(`Imported DBot block type: ${type}. Field values and named connections are displayed for inspection.`);
          this.setInputsInline(false);
        }
      };
    });
    return true;
  }
  // Responsive canvas: smaller blocks on phones, larger on PC, re-applied when the screen size class changes.
  const BP_SCALE = { phone: 0.7, tablet: 0.85, desktop: 0.95 };   // a little bigger so the parameters on the blocks are easy to tap and key in
  const screenClass = () => window.innerWidth < 760 ? 'phone' : window.innerWidth < 1100 ? 'tablet' : 'desktop';
  let lastScreenClass = '';
  function fitContent() {
    const ws = blocklyWorkspace; if (!ws) return;
    try {
      const cls = screenClass();
      const bb = ws.getBlocksBoundingBox();
      const cw = bb.right - bb.left;
      let scale = BP_SCALE[cls];
      if (cw > 0 && cls !== 'desktop') scale = Math.max(0.58, Math.min(scale, ws.getMetrics().viewWidth / (cw + 60)));   // never shrinks below 0.58: wide bots scroll sideways instead of getting tiny
      ws.setScale(scale);
      if (cw > 0) ws.scroll(24 - bb.left * ws.scale, 24 - bb.top * ws.scale);
    } catch (_) { /* layout not ready yet; the next resize will retry */ }
  }
  function applyResponsiveScale(force) {
    if (!blocklyWorkspace) return;
    const cls = screenClass();
    if (!force && cls === lastScreenClass) return;
    lastScreenClass = cls;
    Blockly.svgResize(blocklyWorkspace);
    fitContent();
  }
  // Trade parameters stays open; Before purchase, Sell conditions and After purchase start collapsed. Tap a collapsed block to open it.
  // "Run once at start" inside Trade parameters: the five settings people edit come first (Initial Stake, Target Profit,
  // Stop Loss, Prediction, Consecutive Loss Limit); every other variable (Stake, Consecutive Losses, Multiplier...) is
  // folded away and opens with a tap. The Bulk Trading switch, the Bulk Trades count and the Entry Digit stay open too.
  const START_ORDER = { 'initial stake': 0, 'target profit': 1, 'take profit': 1, 'stop loss': 2, 'bulk trading': 2.1, 'bulk trades': 2.2, 'entry digit': 2.5, 'prediction': 3, 'consecutive loss limit': 4 };
  function tidyStartBlocks() {
    const ws = blocklyWorkspace; if (!ws || !window.Blockly) return;
    ws.getTopBlocks(false).filter(b => b.type === 'trade_definition').forEach(td => {
      const inp = td.getInput && td.getInput('INITIALIZATION'); if (!inp || !inp.connection) return;
      const chain = []; let b = inp.connection.targetBlock(); while (b) { chain.push(b); b = b.getNextBlock(); }
      if (!chain.length) return;
      const nameOf = x => { try { const f = x.getField('VAR'); let n = String((f && (f.getText ? f.getText() : f.getValue())) || '').trim().toLowerCase(); if (!(n in START_ORDER) && n) n = n.replace(/^var_/, '').replace(/_/g, ' '); return n; } catch (_) { return ''; } };
      const rank = x => (nameOf(x) in START_ORDER ? START_ORDER[nameOf(x)] : 99);
      const sorted = chain.map((x, i) => ({ x, i, r: rank(x) })).sort((a, c) => a.r - c.r || a.i - c.i).map(o => o.x);
      if (sorted.some((x, i) => x !== chain[i])) {
        Blockly.Events.disable();
        try {
          for (let i = chain.length - 1; i >= 0; i--) chain[i].unplug(false);
          inp.connection.connect(sorted[0].previousConnection);
          for (let i = 1; i < sorted.length; i++) sorted[i - 1].nextConnection.connect(sorted[i].previousConnection);
        } finally { Blockly.Events.enable(); }
      }
      sorted.forEach(x => { const want = rank(x) === 99; if (x.isCollapsed() !== want) x.setCollapsed(want); });
    });
  }
  function collapseSections() {
    if (!blocklyWorkspace) return;
    try { tidyStartBlocks(); } catch (e) { console.warn('ITC: could not tidy the start blocks', e); }
    try {
      blocklyWorkspace.getTopBlocks(false).forEach(b => {
        if (b.type === 'trade_definition') { if (b.isCollapsed()) b.setCollapsed(false); }
        else if (/^(before_purchase|during_purchase|after_purchase)$/.test(b.type) && !b.isCollapsed()) b.setCollapsed(true);
      });
      blocklyWorkspace.cleanUp();
    } catch (_) {}
  }
  function importSuppliedBotXml(xmlText) {
    if (!blocklyWorkspace || !window.Blockly) throw new Error('Blockly is not ready yet. Open the Blockly Editor tab and try again.');
    if (typeof xmlText !== 'string' || !xmlText.trim()) throw new Error('The bundled original DBot XML is missing.');
    prepareImportedDobotDefinitions(xmlText);
    const xml = Blockly.utils.xml.textToDom(xmlText);
    blocklyWorkspace.clear();
    Blockly.Xml.domToWorkspace(xml, blocklyWorkspace);
    // Imported DBot positions were made for another renderer and overlap here; stack the sections in a clean column.
    collapseSections();
    try { blocklyWorkspace.cleanUp(); } catch (_) {}
    const status = $('#blocklyStatus');
    if (status) { status.textContent = 'IMPORTED XML · VIEW / EDIT'; status.classList.remove('blockly-unavailable'); }
    const footnote = $('#blocklyFootnote');
    if (footnote) footnote.textContent = 'Original supplied XML loaded into Blockly. Unsupported Deriv DBot block types are shown using generic editable wrappers that preserve their field values and named connections. Tap a collapsed block to open it.';
    if (window.ITC_MARKET_DATA?.getStatus) {
      const chosen = window.ITC_MARKET_DATA.getStatus().selected;
      const symbolBlock = blocklyWorkspace.getAllBlocks(false).find(block => block.type === 'trade_definition_market');
      const field = symbolBlock?.getField('SYMBOL_LIST');
      const hit = window.ITC_MARKET_DATA?.getMarkets().find(m => m.name === chosen);
      if (field && hit) field.setValue(hit.symbol);
    }
    Blockly.svgResize(blocklyWorkspace);
    setTimeout(fitContent, 60);
    setTimeout(() => { collapseSections(); paintLightBlocks(); window.dispatchEvent(new CustomEvent('itc:bot-loaded')); }, 90);
    return true;
  }
  // Scrolls the canvas to the "Run once at start" block (Initial Stake, Target Profit, Stop Loss, Prediction...) and highlights the Prediction block.
  function focusStartBlock() {
    const ws = blocklyWorkspace; if (!ws || !window.Blockly) return false;
    try {
      Blockly.svgResize(ws);
      const td = ws.getTopBlocks(false).find(b => b.type === 'trade_definition'); if (!td) return false;
      const inp = td.getInput && td.getInput('INITIALIZATION'); let pred = null;
      if (inp && inp.connection) { let b = inp.connection.targetBlock(); while (b) { try { const f = b.getField('VAR'); const n = String((f && (f.getText ? f.getText() : f.getValue())) || '').toLowerCase().replace(/^var_/, ''); if (n === 'prediction') { pred = b; break; } } catch (_) {} b = b.getNextBlock(); } }
      const target = pred || td;
      if (target.select) target.select();
      if (ws.centerOnBlock) ws.centerOnBlock(target.id); else { const bb = target.getBoundingRectangle ? target.getBoundingRectangle() : null; if (bb) ws.scroll(24 - bb.left * ws.scale, 24 - bb.top * ws.scale); }
      return true;
    } catch (e) { console.warn('ITC: could not focus the start block', e); return false; }
  }
  window.ITC_BLOCKLY = { focusStart: focusStartBlock, importXml: importSuppliedBotXml, getWorkspace: () => blocklyWorkspace, resize: () => { if (blocklyWorkspace) { Blockly.svgResize(blocklyWorkspace); applyResponsiveScale(false); } } };

  // ===== Real DBot block set (so Imperium / Deriv XML bots look and edit like DBot) =====
  const DBOT_NAVY = '#22ff7a', DBOT_LIGHT = '#ffffff';
  const SYMBOLS = [['Volatility 10 Index','R_10'],['Volatility 25 Index','R_25'],['Volatility 50 Index','R_50'],['Volatility 75 Index','R_75'],['Volatility 100 Index','R_100'],['Volatility 10 (1s) Index','1HZ10V'],['Volatility 15 (1s) Index','1HZ15V'],['Volatility 25 (1s) Index','1HZ25V'],['Volatility 30 (1s) Index','1HZ30V'],['Volatility 50 (1s) Index','1HZ50V'],['Volatility 75 (1s) Index','1HZ75V'],['Volatility 90 (1s) Index','1HZ90V'],['Volatility 100 (1s) Index','1HZ100V'],['Bear Market Index','RDBEAR'],['Bull Market Index','RDBULL'],['Jump 10 Index','JD10'],['Jump 25 Index','JD25'],['Jump 50 Index','JD50'],['Jump 75 Index','JD75'],['Jump 100 Index','JD100'],['Crash 300 Index','CRASH300N'],['Crash 500 Index','CRASH500'],['Crash 1000 Index','CRASH1000'],['Boom 300 Index','BOOM300N'],['Boom 500 Index','BOOM500'],['Boom 1000 Index','BOOM1000']];
  const CONTRACTS = [['Both','both'],['Rise','CALL'],['Fall','PUT'],['Matches','DIGITMATCH'],['Differs','DIGITDIFF'],['Even','DIGITEVEN'],['Odd','DIGITODD'],['Over','DIGITOVER'],['Under','DIGITUNDER']];
  const dd = (opts) => new Blockly.FieldDropdown(opts);
  // Contract choices follow the trade type: Over/Under shows Over and Under, Even/Odd shows Even and Odd, and so on.
  const SIDE_BY_TRADE = { runs: ['RUNHIGH', 'RUNLOW'], evenodd: ['DIGITEVEN', 'DIGITODD'], overunder: ['DIGITOVER', 'DIGITUNDER'], matchesdiffers: ['DIGITMATCH', 'DIGITDIFF'], risefall: ['CALL', 'PUT'] };
  const SIDE_LABEL = { RUNHIGH: 'Only Ups', RUNLOW: 'Only Downs', both: 'Both', CALL: 'Rise', PUT: 'Fall', DIGITMATCH: 'Matches', DIGITDIFF: 'Differs', DIGITEVEN: 'Even', DIGITODD: 'Odd', DIGITOVER: 'Over', DIGITUNDER: 'Under' };
  const ALL_SIDES = ['RUNHIGH', 'RUNLOW', 'CALL', 'PUT', 'DIGITMATCH', 'DIGITDIFF', 'DIGITEVEN', 'DIGITODD', 'DIGITOVER', 'DIGITUNDER'];
  const firstOf = (ws, type) => ws && ws.getAllBlocks(false).find(b => b.type === type);
  const tradeTypeOf = ws => { const b = firstOf(ws, 'trade_definition_tradetype'); return b ? b.getFieldValue('TRADETYPE_LIST') : ''; };
  function sideOptions(field, withSingle) {
    const block = field.getSourceBlock && field.getSourceBlock();
    const cur = field.getValue ? field.getValue() : null;
    let codes = null;
    if (block && block.workspace) {
      codes = SIDE_BY_TRADE[tradeTypeOf(block.workspace)] || null;
      if (codes && withSingle) { const c = firstOf(block.workspace, 'trade_definition_contracttype'); const v = c && c.getFieldValue('TYPE_LIST'); if (v && v !== 'both' && codes.includes(v)) codes = [v]; else if (v === 'both' && tradeTypeOf(block.workspace) === 'runs') codes = ['both'].concat(codes); }   // Only Ups / Only Downs with contract type Both: the purchase can be Both (buys the two together)
    }
    if (!codes) codes = ALL_SIDES.slice();
    if (cur && !codes.includes(cur)) codes = [cur].concat(codes);
    return codes.map(c => [SIDE_LABEL[c] || c, c]);
  }
  const sideDropdown = withSingle => new Blockly.FieldDropdown(function () { return sideOptions(this, withSingle); });
  // Menus that only SHOW the choices that fit the one before them (Market > Trade Type > Contract Type), like the Deriv Bot builder.
  // The full list stays valid underneath, so older bots and saved XML still load exactly as they were.
  function filteredMenu(all, show) {
    const f = new Blockly.FieldDropdown(function () { return this._filtering ? (show(this) || all) : all; });
    const open = f.showEditor_;
    f.showEditor_ = function (e) { this._filtering = true; try { return open.call(this, e); } finally { this._filtering = false; this.generatedOptions = null; this.generatedOptions_ = null; } };   // forget the short list again so loading any saved bot still validates against the full one
    return f;
  }
  const TT_ALL = [['Rise/Fall','risefall'],['Only Ups/Only Downs','runs'],['Higher/Lower','higherlower'],['Even/Odd','evenodd'],['Over/Under','overunder'],['Matches/Differs','matchesdiffers'],['Ends Between/Outside','endsinout'],['Stays Between/Goes Outside','staysinout'],['Asians','asians'],['Touch/No Touch','touchnotouch']];
  const TT_BY_CAT = { callput: ['risefall', 'runs', 'higherlower'], digits: ['evenodd', 'overunder', 'matchesdiffers'], inout: ['endsinout', 'staysinout'], asian: ['asians'], touchnotouch: ['touchnotouch'] };
  const SYM_BY_SUB = { random_index: /^Volatility/, random_daily: /^(Bear|Bull)/, crash_index: /^(Crash|Boom)/, jump_index: /^Jump/ };
  const tradeTypeDropdown = () => filteredMenu(TT_ALL, f => { const b = f.getSourceBlock(), codes = b && TT_BY_CAT[b.getFieldValue('TRADETYPECAT_LIST')]; return codes ? TT_ALL.filter(o => codes.includes(o[1])) : null; });
  const contractTypeDropdown = () => {
    const all = [['Both', 'both']].concat(ALL_SIDES.map(c => [SIDE_LABEL[c] || c, c]));
    return filteredMenu(all, f => { const b = f.getSourceBlock(), codes = b && b.workspace && SIDE_BY_TRADE[tradeTypeOf(b.workspace)]; return codes ? [['Both', 'both']].concat(codes.map(c => [SIDE_LABEL[c] || c, c])) : null; });
  };
  const symbolDropdown = () => filteredMenu(SYMBOLS, f => { const b = f.getSourceBlock(), re = b && SYM_BY_SUB[b.getFieldValue('SUBMARKET_LIST')]; return re ? SYMBOLS.filter(o => re.test(o[0])) : null; });

  function registerDbotBlocks() {
    const inner = (name, build) => { if (Blockly.Blocks[name]) return; Blockly.Blocks[name] = { init() { build.call(this); this.setPreviousStatement(true, null); this.setNextStatement(true, null); this.setColour(DBOT_LIGHT); this.dbotLight = true; } }; };
    const outer = (name, build) => { if (Blockly.Blocks[name]) return; Blockly.Blocks[name] = { init() { build.call(this); this.setColour(DBOT_NAVY); } }; };
    outer('trade_definition', function () {
      this.appendDummyInput().appendField('1. Trade parameters');
      this.appendStatementInput('TRADE_OPTIONS');
      this.appendStatementInput('INITIALIZATION').appendField('Run once at start:');
      this.appendStatementInput('SUBMARKET').appendField('Trade options:');
    });
    inner('trade_definition_market', function () { this.appendDummyInput().appendField('Market:').appendField(dd([['Derived','synthetic_index']]), 'MARKET_LIST').appendField('>').appendField(dd([['Continuous Indices','random_index'],['Daily Reset Indices','random_daily'],['Crash/Boom Indices','crash_index'],['Jump Indices','jump_index']]), 'SUBMARKET_LIST').appendField('>').appendField(symbolDropdown(), 'SYMBOL_LIST'); });
    inner('trade_definition_tradetype', function () { this.appendDummyInput().appendField('Trade Type:').appendField(dd([['Up/Down','callput'],['Digits','digits'],['In/Out','inout'],['Asians','asian'],['Touch/No Touch','touchnotouch']]), 'TRADETYPECAT_LIST').appendField('>').appendField(tradeTypeDropdown(), 'TRADETYPE_LIST'); });
    inner('trade_definition_contracttype', function () { this.appendDummyInput().appendField('Contract Type:').appendField(contractTypeDropdown(), 'TYPE_LIST'); });
    inner('trade_definition_candleinterval', function () { this.appendDummyInput().appendField('Default Candle Interval:').appendField(dd([['1 minute','60'],['2 minutes','120'],['3 minutes','180'],['5 minutes','300'],['10 minutes','600'],['15 minutes','900'],['30 minutes','1800'],['1 hour','3600'],['2 hours','7200'],['4 hours','14400'],['8 hours','28800'],['1 day','86400']]), 'CANDLEINTERVAL_LIST'); });
    inner('trade_definition_restartbuysell', function () { this.appendDummyInput().appendField('Restart buy/sell on error (disable for better performance):').appendField(new Blockly.FieldCheckbox('FALSE'), 'TIME_MACHINE_ENABLED'); });
    inner('trade_definition_restartonerror', function () { this.appendDummyInput().appendField('Restart last trade on error (bot ignores the unsuccessful trade):').appendField(new Blockly.FieldCheckbox('TRUE'), 'RESTARTONERROR'); });
    inner('trade_definition_tradeoptions', function () {
      this.appendDummyInput().appendField('Duration:').appendField(dd([['Ticks','t'],['Seconds','s'],['Minutes','m'],['Hours','h'],['Days','d']]), 'DURATIONTYPE_LIST');
      this.appendValueInput('DURATION');
      this.appendDummyInput().appendField('Stake:').appendField(dd([['USD','USD']]), 'CURRENCY_LIST');
      this.appendValueInput('AMOUNT');
      this.appendValueInput('PREDICTION').appendField('Prediction:');
      this.setInputsInline(true);
    });
    outer('before_purchase', function () { this.appendDummyInput().appendField('2. Purchase conditions'); this.appendStatementInput('BEFOREPURCHASE_STACK'); });
    inner('purchase', function () { this.appendDummyInput().appendField('Purchase').appendField(sideDropdown(true), 'PURCHASE_LIST'); });
    outer('during_purchase', function () { this.appendDummyInput().appendField('3. Sell conditions'); this.appendStatementInput('DURING_PURCHASE_STACK'); });
    outer('after_purchase', function () { this.appendDummyInput().appendField('4. Restart trading conditions'); this.appendStatementInput('AFTERPURCHASE_STACK'); });
    inner('trade_again', function () { this.appendDummyInput().appendField('Trade again'); });
  }
  const DBOT_STARTER = '<xml xmlns="https://developers.google.com/blockly/xml">'
    + '<block type="trade_definition" x="20" y="20"><statement name="TRADE_OPTIONS"><block type="trade_definition_market"><field name="MARKET_LIST">synthetic_index</field><field name="SUBMARKET_LIST">random_index</field><field name="SYMBOL_LIST">1HZ10V</field><next><block type="trade_definition_tradetype"><field name="TRADETYPECAT_LIST">callput</field><field name="TRADETYPE_LIST">risefall</field><next><block type="trade_definition_contracttype"><field name="TYPE_LIST">both</field><next><block type="trade_definition_candleinterval"><field name="CANDLEINTERVAL_LIST">60</field><next><block type="trade_definition_restartbuysell"><field name="TIME_MACHINE_ENABLED">FALSE</field><next><block type="trade_definition_restartonerror"><field name="RESTARTONERROR">TRUE</field></block></next></block></next></block></next></block></next></block></next></block></statement>'
    + '<statement name="SUBMARKET"><block type="trade_definition_tradeoptions"><field name="DURATIONTYPE_LIST">t</field><field name="CURRENCY_LIST">USD</field><value name="DURATION"><shadow type="math_number"><field name="NUM">1</field></shadow></value><value name="AMOUNT"><shadow type="math_number"><field name="NUM">1</field></shadow></value></block></statement></block>'
    + '<block type="before_purchase" x="20" y="320"><statement name="BEFOREPURCHASE_STACK"><block type="purchase"><field name="PURCHASE_LIST">CALL</field></block></statement></block>'
    + '<block type="during_purchase" x="20" y="460"></block>'
    + '<block type="after_purchase" x="20" y="560"><statement name="AFTERPURCHASE_STACK"><block type="trade_again"></block></statement></block></xml>';
  // Dark text on the light inner blocks (DBot look).
  function paintLightBlocks() {
    if (!blocklyWorkspace) return;
    const GREENS = ['#22ff7a', '#7dffab'];
    blocklyWorkspace.getAllBlocks(false).forEach(b => {
      let colour = ''; try { colour = String(b.getColour() || '').toLowerCase(); } catch (_) {}
      const light = b.dbotLight || /^(variable|math|logic|text|loop|list|procedure)/.test((b.getStyleName && b.getStyleName()) || '') || colour === '#ffffff';
      if (!(light || GREENS.includes(colour))) return;
      b.inputList.forEach(i => i.fieldRow.forEach(f => {
        try {
          const t = f.getTextElement && f.getTextElement(); if (t) { t.style.setProperty('fill', '#04210f', 'important'); t.style.fontWeight = '800'; }
          const root = f.getSvgRoot && f.getSvgRoot(); if (root) root.querySelectorAll('.blocklyArrow,.blocklyDropdownArrow').forEach(n => { n.style.fill = '#04210f'; });
        } catch (_) { /* cosmetic only */ }
      }));
    });
  }
  const defaultBotXml = () => (window.ITC_BOT_XML && (window.ITC_BOT_XML.my_phoenix || null)) || null;
  function loadDbotStarter() {
    if (!blocklyWorkspace) return;
    const dx = defaultBotXml();
    if (dx) { importSuppliedBotXml(dx); const n = $('#dbotBotName'); if (n) n.textContent = 'ITC Phoenix'; return; }
    blocklyWorkspace.clear();
    Blockly.Xml.domToWorkspace(Blockly.utils.xml.textToDom(DBOT_STARTER), blocklyWorkspace);
    try { blocklyWorkspace.cleanUp(); } catch (_) {}
    paintLightBlocks(); setTimeout(fitContent, 60);
  }

  function initBlockly() {
    const status = $('#blocklyStatus');
    const host = $('#blocklyWorkspace');
    if (!host) return;
    if (!window.Blockly) {
      status.textContent = 'EDITOR UNAVAILABLE';
      status.classList.add('blockly-unavailable');
      $('#blocklyFootnote').textContent = 'Blockly could not load, likely because the browser is offline or the CDN is blocked. Use the Blocks / Workspace tabs above; those remain available offline.';
      return;
    }
    registerDbotBlocks();
    const definitions = {
      itc_start: {init() { this.appendDummyInput().appendField('When bot starts'); this.setNextStatement(true); this.setColour(275); this.setTooltip('Starts the strategy flow.'); }},
      itc_tick: {init() { this.appendDummyInput().appendField('On each new tick'); this.setPreviousStatement(true); this.setNextStatement(true); this.setColour(210); }},
      itc_contract: {init() { this.appendDummyInput().appendField('Contract type').appendField(new Blockly.FieldDropdown([['Even / Odd','EVEN_ODD'],['Over / Under','OVER_UNDER'],['Matches / Differs','MATCHES_DIFFERS'],['Rise / Fall','RISE_FALL']]), 'TYPE'); this.setPreviousStatement(true); this.setNextStatement(true); this.setColour(195); }},
      itc_digit: {init() { this.appendDummyInput().appendField('Check last digit').appendField(new Blockly.FieldDropdown([['equals','EQ'],['differs from','NEQ'],['over','GT'],['under','LT']]), 'OP').appendField(new Blockly.FieldNumber(5,0,9,1), 'DIGIT'); this.setPreviousStatement(true); this.setNextStatement(true); this.setColour(215); }},
      itc_stake: {init() { this.appendDummyInput().appendField('Set stake to $').appendField(new Blockly.FieldNumber(0.35,0.35,10000,0.01), 'STAKE'); this.setPreviousStatement(true); this.setNextStatement(true); this.setColour(145); }},
      itc_risk: {init() { this.appendDummyInput().appendField('Stop if take profit / stop loss reached'); this.setPreviousStatement(true); this.setNextStatement(true); this.setColour(40); }},
      itc_market: {init() { this.appendDummyInput().appendField('Market').appendField(new Blockly.FieldDropdown([['Volatility 10 Index','R_10'],['Volatility 25 Index','R_25'],['Volatility 50 Index','R_50'],['Volatility 75 Index','R_75'],['Volatility 100 Index','R_100'],['Volatility 10 (1s)','1HZ10V'],['Volatility 25 (1s)','1HZ25V'],['Volatility 50 (1s)','1HZ50V']]), 'SYMBOL'); this.setPreviousStatement(true); this.setNextStatement(true); this.setColour(205); }},
      itc_restart: {init() { this.appendDummyInput().appendField('Trade again after each run'); this.setPreviousStatement(true); this.setNextStatement(true); this.setColour(25); }},
      itc_notify: {init() { this.appendValueInput('MSG').appendField('Notify'); this.setPreviousStatement(true); this.setNextStatement(true); this.setColour(300); }},
      itc_last_digit: {init() { this.appendDummyInput().appendField('Last digit of latest tick'); this.setOutput(true, 'Number'); this.setColour(120); }},
      itc_tick_value: {init() { this.appendDummyInput().appendField('Latest tick price'); this.setOutput(true, 'Number'); this.setColour(120); }},
      itc_balance: {init() { this.appendDummyInput().appendField('Account balance'); this.setOutput(true, 'Number'); this.setColour(60); }},
      itc_profit: {init() { this.appendDummyInput().appendField('Total profit / loss'); this.setOutput(true, 'Number'); this.setColour(60); }},
      itc_purchase: {init() { this.appendDummyInput().appendField('Purchase demo contract'); this.setPreviousStatement(true); this.setNextStatement(true); this.setColour(145); }},
    };
    Object.entries(definitions).forEach(([name, definition]) => {
      if (Blockly.Blocks[name]) return;
      const init = definition.init;
      Blockly.Blocks[name] = { init() { init.call(this); this.setColour(this.outputConnection ? '#7dffab' : '#22ff7a'); } };
    });
    const toolbox = `<xml xmlns="https://developers.google.com/blockly/xml"><category name="Trade parameters" colour="#19e06f"><block type="trade_definition"></block><block type="trade_definition_market"></block><block type="trade_definition_tradetype"></block><block type="trade_definition_contracttype"></block><block type="trade_definition_candleinterval"></block><block type="trade_definition_restartbuysell"></block><block type="trade_definition_restartonerror"></block><block type="trade_definition_tradeoptions"></block></category><category name="Purchase conditions" colour="#1f9d6b"><block type="before_purchase"></block><block type="purchase"></block><block type="controls_if"></block></category><category name="Sell conditions" colour="#c9772b"><block type="during_purchase"></block><block type="itc_risk"></block></category><category name="Restart trading conditions" colour="#b5651d"><block type="after_purchase"></block><block type="trade_again"></block></category><category name="Analysis" colour="#5aa02c"><block type="itc_last_digit"></block><block type="itc_tick_value"></block><block type="itc_balance"></block><block type="itc_profit"></block></category><category name="Utility" colour="#a64ca6"><block type="itc_notify"></block></category><sep></sep><category name="Math" colour="#5b67a5"><block type="math_number"></block><block type="math_arithmetic"></block><block type="math_modulo"></block><block type="math_random_int"></block><block type="math_round"></block></category><category name="Text" colour="#5ba58c"><block type="text"></block><block type="text_join"></block><block type="text_length"></block></category><category name="Logic" colour="#5b80a5"><block type="controls_if"></block><block type="logic_compare"></block><block type="logic_operation"></block><block type="logic_negate"></block><block type="logic_boolean"></block><block type="logic_ternary"></block></category><category name="Loops" colour="#5ba55b"><block type="controls_repeat_ext"></block><block type="controls_whileUntil"></block></category><category name="Lists" colour="#745ba5"><block type="lists_create_with"></block><block type="lists_length"></block><block type="lists_getIndex"></block></category><category name="Variables" colour="#a55b80" custom="VARIABLE"></category><category name="Functions" colour="#995ba5" custom="PROCEDURE"></category></xml>`;
    try {
      blocklyWorkspace = Blockly.inject(host, {toolbox, renderer:'zelos', theme: (() => { try { return Blockly.Theme.defineTheme('dbot', { name:'dbot', base: Blockly.Themes.Classic, blockStyles:{variable_blocks:{colourPrimary:'#ffffff',colourSecondary:'#ffffff',colourTertiary:'#0fbf5a'},variable_dynamic_blocks:{colourPrimary:'#ffffff',colourSecondary:'#ffffff',colourTertiary:'#0fbf5a'},math_blocks:{colourPrimary:'#ffffff',colourSecondary:'#ffffff',colourTertiary:'#0fbf5a'},logic_blocks:{colourPrimary:'#ffffff',colourSecondary:'#ffffff',colourTertiary:'#0fbf5a'},text_blocks:{colourPrimary:'#ffffff',colourSecondary:'#ffffff',colourTertiary:'#0fbf5a'},loop_blocks:{colourPrimary:'#ffffff',colourSecondary:'#ffffff',colourTertiary:'#0fbf5a'},list_blocks:{colourPrimary:'#ffffff',colourSecondary:'#ffffff',colourTertiary:'#0fbf5a'},procedure_blocks:{colourPrimary:'#ffffff',colourSecondary:'#ffffff',colourTertiary:'#0fbf5a'}}, componentStyles:{ workspaceBackgroundColour:'#ffffff', toolboxBackgroundColour:'#f4f6f8', flyoutBackgroundColour:'#f3f5f7', flyoutOpacity:.98, scrollbarColour:'#c5ccd3' }, fontStyle:{ family:'Inter, Arial, sans-serif', weight:'700', size:13 } }); } catch (_) { return Blockly.Themes?.Classic; } })(), grid:{spacing:25,length:3,colour:'#d5dbe3',snap:true}, zoom:{controls:false,wheel:true,startScale:0.85,maxScale:1.4,minScale:0.3,scaleSpeed:1.1}, trashcan:true, move:{scrollbars:true,drag:true,wheel:true}, sounds:false});
      const dx0 = defaultBotXml();
      if (dx0) { importSuppliedBotXml(dx0); const n0 = $('#dbotBotName'); if (n0) n0.textContent = 'ITC Phoenix'; }
      else { Blockly.Xml.domToWorkspace(Blockly.utils.xml.textToDom(DBOT_STARTER), blocklyWorkspace); try { blocklyWorkspace.cleanUp(); } catch (_) {} }
      // Changing the trade type resets the contract to a valid choice for it.
      blocklyWorkspace.addChangeListener(ev => {
        // Picking one contract (for example Under) makes the Purchase block use the same one.
        if (ev.type === Blockly.Events.BLOCK_CHANGE && ev.name === 'TYPE_LIST' && ev.newValue && ev.newValue !== 'both') {
          blocklyWorkspace.getAllBlocks(false).forEach(b => { const f = b.getField('PURCHASE_LIST'); if (f && f.getValue() !== ev.newValue) { try { f.setValue(ev.newValue); } catch (_) {} } });
          return;
        }
        // Contract type set to Both on Only Ups / Only Downs: the Purchase block says Both too
        if (ev.type === Blockly.Events.BLOCK_CHANGE && ev.name === 'TYPE_LIST' && ev.newValue === 'both' && tradeTypeOf(blocklyWorkspace) === 'runs') {
          blocklyWorkspace.getAllBlocks(false).forEach(b => { const f = b.getField('PURCHASE_LIST'); if (f && f.getValue() !== 'both') { try { f.setValue('both'); } catch (_) {} } });
          return;
        }
        // Market group changed (Continuous / Daily Reset / Crash-Boom / Jump): pick the first market that belongs to it
        if (ev.type === Blockly.Events.BLOCK_CHANGE && ev.name === 'SUBMARKET_LIST' && ev.newValue && SYM_BY_SUB[ev.newValue]) {
          const mb = blocklyWorkspace.getBlockById(ev.blockId), sf = mb && mb.getField('SYMBOL_LIST');
          if (sf && !SYM_BY_SUB[ev.newValue].test((SYMBOLS.find(o => o[1] === sf.getValue()) || [''])[0])) { const first = SYMBOLS.find(o => SYM_BY_SUB[ev.newValue].test(o[0])); if (first) { try { sf.setValue(first[1]); } catch (_) {} } }
          return;
        }
        // Trade type group changed (Up/Down, Digits...): pick the first trade type that belongs to it
        if (ev.type === Blockly.Events.BLOCK_CHANGE && ev.name === 'TRADETYPECAT_LIST' && ev.newValue && TT_BY_CAT[ev.newValue]) {
          const tb = blocklyWorkspace.getBlockById(ev.blockId), tf = tb && tb.getField('TRADETYPE_LIST');
          if (tf && !TT_BY_CAT[ev.newValue].includes(tf.getValue())) { try { tf.setValue(TT_BY_CAT[ev.newValue][0]); } catch (_) {} }
          return;
        }
        if (ev.type !== Blockly.Events.BLOCK_CHANGE || ev.name !== 'TRADETYPE_LIST' || !ev.newValue) return;
        const codes = SIDE_BY_TRADE[ev.newValue]; if (!codes) return;
        blocklyWorkspace.getAllBlocks(false).forEach(b => { ['TYPE_LIST', 'PURCHASE_LIST'].forEach(f => { const fld = b.getField(f); if (fld && !codes.includes(fld.getValue()) && !(f === 'TYPE_LIST' && fld.getValue() === 'both') && !(fld.getValue() === 'both' && ev.newValue === 'runs')) { try { fld.setValue(codes[0]); } catch (_) {} } }); });
      });
      blocklyWorkspace.addChangeListener(ev => { if (ev.type === Blockly.Events.BLOCK_CREATE || ev.type === Blockly.Events.FINISHED_LOADING || ev.type === Blockly.Events.BLOCK_CHANGE) requestAnimationFrame(paintLightBlocks); });
      blocklyWorkspace.addChangeListener(ev => {
        if (ev.type !== (Blockly.Events.CLICK || 'click') || !ev.blockId) return;
        const blk = blocklyWorkspace.getBlockById(ev.blockId);
        if (!blk || blk.getParent() || !blk.isCollapsed()) return;
        blk.setCollapsed(false);
        try { blocklyWorkspace.cleanUp(); } catch (_) {}
      });
      paintLightBlocks();
      applyResponsiveScale(true);
      $('#resetBot')?.addEventListener('click', loadDbotStarter);
      status.textContent = 'READY · DRAFT ONLY';
      window.dispatchEvent(new CustomEvent('itc:blockly-ready'));
      $('#blocklyFootnote').textContent = 'Build and inspect a draft here. Loading an imported bot replaces this draft with the supplied DBot XML structure. No live trades are executed.';
    } catch (e) {
      console.warn('Blockly initialization failed', e);
      status.textContent = 'EDITOR ERROR';
      $('#blocklyFootnote').textContent = 'The Blockly editor failed to initialize in this browser. The original visual block builder is still available.';
    }
  }
  $('#blocklyClear')?.addEventListener('click', () => { if (blocklyWorkspace) blocklyWorkspace.clear(); });
  $('#blocklyToLog')?.addEventListener('click', () => {
    if (!blocklyWorkspace) { $('#blocklyFootnote').textContent = 'Blockly is not available. Try opening this website with an internet connection, or use the original Blocks tab.'; return; }
    const count = blocklyWorkspace.getAllBlocks(false).length;
    const top = blocklyWorkspace.getTopBlocks(true).length;
    $('#blocklyFootnote').textContent = count >= 2 && top > 0 ? `Draft validated: ${count} blocks in ${top} flow(s). This is a structural check only; no trading logic is executed.` : 'Add at least a start block and one additional block to build a meaningful draft.';
  });
  window.addEventListener('itc:market-change', event => {
    const symbol = event.detail?.symbol;
    if (!blocklyWorkspace || !symbol) return;
    const marketBlock = blocklyWorkspace.getAllBlocks(false).find(block => block.type === 'trade_definition_market');
    const field = marketBlock?.getField('SYMBOL_LIST');
    if (field) {
      try { field.setValue(symbol); } catch (_) { /* Generic imported text fields should accept this value. */ }
    }
  });
  // Initialize only after page markup is ready. Resize Blockly when its tab is opened.
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initBlockly); else initBlockly();
  window.addEventListener('resize', () => { applyResponsiveScale(false); if (blocklyWorkspace && !$('#blocklyPanel')?.classList.contains('hidden')) Blockly.svgResize(blocklyWorkspace); });
})();

// shared "Markets" preference for Smart Analysis and the ITC AI
(() => {
  const ids = ['scannerMarkets', 'circleAIMarkets', 'hunterMarkets'], key = 'itc_scan_markets';
  const get = () => { try { return localStorage.getItem(key) || '1s-first'; } catch (_) { return '1s-first'; } };
  const paint = () => ids.forEach(id => { const el = document.getElementById(id); if (el) el.value = get(); });
  ids.forEach(id => document.getElementById(id)?.addEventListener('change', e => { try { localStorage.setItem(key, e.target.value); } catch (_) {} paint(); document.getElementById('scannerContract')?.dispatchEvent(new Event('change', { bubbles: true })); }));
  paint();
})();

// Keep the active tab in view when the tab bar is too narrow to show every tab on one row.
(function () {
  const bar = document.getElementById('workspaceSwitcher'); if (!bar) return;
  const show = () => { if (bar.classList.contains('arranging')) return; const a = bar.querySelector('.workspace-switch.active');   // never pull the bar back to the open tab while the person is arranging
    if (a && bar.scrollWidth > bar.clientWidth) bar.scrollTo({ left: a.offsetLeft - (bar.clientWidth - a.offsetWidth) / 2, behavior: 'smooth' }); };
  new MutationObserver(show).observe(bar, { subtree: true, attributes: true, attributeFilter: ['class'] });
  setTimeout(show, 600);
})();
