// ITC bot library: cards for Free Bots + the Load bot list. Bots are bundled in bots-data.js and only open inside the Bot Builder.
// Bots can be imported from Deriv-style XML files (Import). Exporting is intentionally not offered.
(() => {
  'use strict';
  const grid = document.getElementById('botGrid');
  if (!grid) return;
  const LS = 'itc.myBots.v2';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const toast = t => window.ITC_APP && window.ITC_APP.showToast(t);
  const store = () => (window.ITC_BOT_XML = window.ITC_BOT_XML || {});
  let library = [], custom = [];
  let customIdSequence = 0;
  const readCustom = () => { try { return JSON.parse(localStorage.getItem(LS)) || []; } catch (_) { return []; } };
  const writeCustom = () => { try { localStorage.setItem(LS, JSON.stringify(custom)); return true; } catch (_) { return false; } };

  const finiteOrNull = value => value === null || value === undefined || value === '' ? null : (Number.isFinite(Number(value)) ? Number(value) : null);
  const symbolNames = {
    R_10: 'Volatility 10 Index', R_25: 'Volatility 25 Index', R_50: 'Volatility 50 Index',
    R_75: 'Volatility 75 Index', R_100: 'Volatility 100 Index',
    '1HZ10V': 'Volatility 10 (1s) Index', '1HZ25V': 'Volatility 25 (1s) Index',
    '1HZ50V': 'Volatility 50 (1s) Index', '1HZ100V': 'Volatility 100 (1s) Index'
  };
  const contractByType = {
    DIGITOVER: ['Over / Under', 'OVER'], DIGITUNDER: ['Over / Under', 'UNDER'],
    DIGITMATCH: ['Matches / Differs', 'MATCH'], DIGITDIFF: ['Matches / Differs', 'DIFFER'],
    DIGITEVEN: ['Even / Odd', 'EVEN'], DIGITODD: ['Even / Odd', 'ODD'],
    CALL: ['Rise / Fall', 'RISE'], PUT: ['Rise / Fall', 'FALL'],
    RUNHIGH: ['Only Ups / Only Downs', 'RUNHIGH'], RUNLOW: ['Only Ups / Only Downs', 'RUNLOW'],
    BOTH: ['Only Ups / Only Downs', 'BOTH']
  };
  function parseXmlSettings(xml) {
    if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw new Error('XML with document or entity declarations is not accepted.');
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    if (!doc.documentElement || doc.documentElement.localName !== 'xml' || doc.getElementsByTagName('parsererror').length) {
      throw new Error('This file is not valid Blockly XML.');
    }
    const blocks = Array.from(doc.getElementsByTagName('block'));
    if (!blocks.length) throw new Error('This XML has no Blockly blocks.');
    const field = (block, name) => block && Array.from(block.children).find(child => child.localName === 'field' && child.getAttribute('name') === name) || null;
    const fieldText = (block, name) => { const el = field(block, name); return el ? el.textContent.trim() : ''; };
    const valueBlock = (block, name) => {
      if (!block) return null;
      const value = Array.from(block.children).find(child => child.localName === 'value' && child.getAttribute('name') === name);
      if (!value) return null;
      return Array.from(value.children).find(child => child.localName === 'block') ||
        Array.from(value.children).find(child => child.localName === 'shadow') || null;
    };
    const first = type => blocks.find(block => block.getAttribute('type') === type) || null;
    const symbolBlock = first('trade_definition_market');
    const typeBlock = first('trade_definition_contracttype');
    const optionBlock = first('trade_definition_tradeoptions');
    const symbol = fieldText(symbolBlock, 'SYMBOL_LIST');
    const tradeType = fieldText(typeBlock, 'TYPE_LIST').toUpperCase();
    const [contract, side] = contractByType[tradeType] || [null, null];
    const tradeDefinition = first('trade_definition');
    const init = tradeDefinition && Array.from(tradeDefinition.children).find(child => child.localName === 'statement' && child.getAttribute('name') === 'INITIALIZATION');
    const variables = new Map(Array.from(doc.getElementsByTagName('variable')).map(v => [v.getAttribute('id') || v.textContent.trim(), v.textContent.trim()]));
    const assignments = new Map();
    if (init) {
      Array.from(init.getElementsByTagName('block')).filter(b => b.getAttribute('type') === 'variables_set').forEach(b => {
        const target = field(b, 'VAR');
        const key = target && (target.getAttribute('id') || target.textContent.trim());
        if (key && !assignments.has(key)) assignments.set(key, valueBlock(b, 'VALUE'));
      });
    }
    const resolveNumber = (block, seen = new Set()) => {
      if (!block) return null;
      const type = block.getAttribute('type');
      if (type === 'math_number') return finiteOrNull(fieldText(block, 'NUM'));
      if (type === 'variables_get') {
        const variable = field(block, 'VAR');
        const key = variable && (variable.getAttribute('id') || variable.textContent.trim());
        if (!key || seen.has(key) || !assignments.has(key)) return null;
        const next = new Set(seen); next.add(key);
        return resolveNumber(assignments.get(key), next);
      }
      if (type === 'math_arithmetic') {
        const a = resolveNumber(valueBlock(block, 'A'), seen), b = resolveNumber(valueBlock(block, 'B'), seen);
        if (a === null || b === null) return null;
        switch (fieldText(block, 'OP')) {
          case 'ADD': return a + b;
          case 'MINUS': return a - b;
          case 'MULTIPLY': return a * b;
          case 'DIVIDE': return b === 0 ? null : a / b;
          case 'POWER': return a ** b;
          default: return null;
        }
      }
      if (type === 'math_single') {
        const value = resolveNumber(valueBlock(block, 'NUM'), seen);
        if (value === null) return null;
        if (fieldText(block, 'OP') === 'NEG') return -value;
        if (fieldText(block, 'OP') === 'ABS') return Math.abs(value);
      }
      return null;
    };
    const normalize = text => String(text || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const namedValue = names => {
      const wanted = names.map(normalize);
      for (const [key, label] of variables) {
        if (wanted.includes(normalize(label)) && assignments.has(key)) {
          const value = resolveNumber(assignments.get(key));
          if (value !== null) return value;
        }
      }
      return null;
    };
    const amountBlock = valueBlock(optionBlock, 'AMOUNT');
    const durationBlock = valueBlock(optionBlock, 'DURATION');
    const predictionBlock = valueBlock(optionBlock, 'PREDICTION');
    const stake = resolveNumber(amountBlock) ?? namedValue(['initial stake', 'stake']);
    const takeProfit = namedValue(['target profit', 'take profit', 'profit target']);
    const stopLoss = namedValue(['stop loss', 'maximum loss']);
    const losses = namedValue(['consecutive loss limit', 'maximum consecutive losses', 'max losses', 'loss limit']);
    const multiplier = namedValue(['loss multiplier', 'martingale multiplier', 'multiplier']);
    const entryDigit = namedValue(['entry digit', 'entry']);
    const prediction = resolveNumber(predictionBlock);
    const duration = resolveNumber(durationBlock);
    const durationType = fieldText(optionBlock, 'DURATIONTYPE_LIST').toLowerCase();
    const durationUnit = ({ t: 'ticks', s: 'seconds', m: 'minutes', h: 'hours', d: 'days' })[durationType] || durationType;
    const multiplierKey = Array.from(variables).find(([, label]) => ['loss multiplier', 'martingale multiplier', 'multiplier'].includes(normalize(label)))?.[0];
    const hasMultiplierRule = multiplierKey && blocks.some(block => {
      if (block.getAttribute('type') !== 'math_arithmetic' || fieldText(block, 'OP') !== 'MULTIPLY') return false;
      return Array.from(block.getElementsByTagName('block')).some(n => {
        if (n.getAttribute('type') !== 'variables_get') return false;
        const v = field(n, 'VAR');
        return v && (v.getAttribute('id') || v.textContent.trim()) === multiplierKey;
      });
    });
    const martingale = multiplier === null ? null : (hasMultiplierRule ? multiplier > 1 : null);
    const currency = fieldText(optionBlock, 'CURRENCY_LIST');
    const detected = [];
    if (symbol) detected.push('market ' + (symbolNames[symbol] || symbol));
    if (contract) detected.push('contract ' + contract + (side ? ' (' + side.toLowerCase() + ')' : ''));
    if (stake !== null) detected.push('stake ' + stake + (currency ? ' ' + currency : ''));
    if (duration !== null) detected.push('duration ' + duration + (durationUnit ? ' ' + durationUnit : ''));
    if (prediction !== null) detected.push('prediction ' + prediction);
    if (takeProfit !== null) detected.push('take profit ' + takeProfit);
    if (stopLoss !== null) detected.push('stop loss ' + stopLoss);
    if (losses !== null) detected.push('loss limit ' + losses);
    if (martingale !== null) detected.push(martingale ? 'martingale ×' + multiplier : 'martingale off');
    const notIdentified = [];
    if (!symbol) notIdentified.push('market');
    if (!contract) notIdentified.push('contract type');
    if (stake === null) notIdentified.push('stake');
    if (duration === null) notIdentified.push('duration');
    if (predictionBlock && prediction === null) notIdentified.push('dynamic prediction rule');
    if (takeProfit === null) notIdentified.push('take-profit value');
    if (stopLoss === null) notIdentified.push('stop-loss value');
    if (losses === null) notIdentified.push('loss limit');
    if (multiplier === null || martingale === null) notIdentified.push('martingale setting');
    const settingsSummary = (detected.length ? 'Detected: ' + detected.join('; ') + '. ' : 'No common settings were identified automatically. ') +
      (notIdentified.length ? 'Not identified automatically: ' + [...new Set(notIdentified)].join(', ') + '. ' : '') +
      'The original XML is preserved. Review the strategy; ITC does not live-execute arbitrary imported XML.';
    return {
      symbol, market: symbolNames[symbol] || '',
      contract, side, stake, tp: takeProfit, sl: stopLoss, losses,
      martingale, multiplier, digit: prediction, entryDigit,
      duration, durationUnit, currency, settingsSummary
    };
  }

  function register(bot) {
    if (!window.ITC_APP || !window.ITC_APP.bots) return;
    const importedXml = bot.importedXml === true;
    const numberOr = (value, fallback) => {
      if (value === null) return null;
      const number = finiteOrNull(value);
      return number === null ? fallback : number;
    };
    window.ITC_APP.bots[bot.id] = {
      name: bot.name,
      market: importedXml ? (bot.market || '') : (bot.market || 'Volatility 100 (1s) Index'),
      contract: importedXml ? (bot.contract || '') : (bot.contract || 'Over / Under'),
      stake: numberOr(bot.stake, importedXml ? null : 1),
      tp: numberOr(bot.tp, importedXml ? null : 10),
      sl: numberOr(bot.sl, importedXml ? null : 10),
      losses: numberOr(bot.losses, importedXml ? null : 0),
      martingale: importedXml ? (typeof bot.martingale === 'boolean' ? bot.martingale : null) : Boolean(bot.martingale),
      multiplier: numberOr(bot.multiplier, importedXml ? null : 2),
      symbol: bot.symbol || '', prediction: bot.description || '', side: bot.side || '',
      digit: finiteOrNull(bot.digit), entryDigit: finiteOrNull(bot.entryDigit),
      duration: finiteOrNull(bot.duration), durationUnit: bot.durationUnit || '',
      importedXml, settingsSummary: bot.settingsSummary || '', sourceFile: bot.sourceFile || '',
      xml: bot.xml || ''
    };
  }

  // ---- card design: colourful, hoverable, only a Load bot button ----
  const PALETTE = [['#f5c842', '#ff8a00'], ['#22d3ee', '#2a8cff'], ['#a78bfa', '#ec4899'], ['#34d399', '#14b8a6'], ['#fb7185', '#f97316'], ['#60a5fa', '#8b5cf6']];
  function card(bot, i) {
    const [c1, c2] = PALETTE[(i || 0) % PALETTE.length];
    return '<article class="itc-bot" data-id="' + esc(bot.id) + '" style="--a1:' + c1 + ';--a2:' + c2 + '">'
      + '<header><span class="itc-bot-icon" aria-hidden="true">' + esc(bot.icon || '🤖') + '</span><h3>' + esc(bot.name) + '</h3></header>'
      + '<p class="itc-bot-desc">' + esc(bot.description || 'Ready to load on the Bot Builder canvas.') + '</p>'
      + (bot.importedXml ? '<p class="itc-bot-desc"><strong>Imported XML:</strong> full file saved; check detected settings before use.</p>' : '')
      + '<div class="itc-bot-chips"><span>' + esc(bot.market || '') + '</span><span>' + esc(bot.contract || '') + '</span></div>'
      + '<footer><button class="itc-load" type="button" data-bot-load="' + esc(bot.id) + '">Load bot</button>' + (bot.custom ? '<button class="itc-remove" type="button" data-bot-rm="' + esc(bot.id) + '" aria-label="Remove bot">✕</button>' : '') + '</footer>'
      + '<div class="itc-bot-progress" aria-hidden="true"><i></i></div></article>';
  }
  const compact = (bot, id) => '<button type="button" class="picker-item itc-pick" data-pick="' + esc(id) + '"><span class="itc-bot-icon" aria-hidden="true">' + esc(bot.icon || '🤖') + '</span><span><strong>' + esc(bot.name) + '</strong><small>' + esc(bot.market) + ' · ' + esc(bot.contract) + '</small></span></button>';

  function render() {
    const FIRST = ['my_phoenix', 'itc_automax', 'my_evenodd', 'itc_under', 'itc_over'], rank = b => { const i = FIRST.indexOf(b.id); return i < 0 ? 99 : i; };
    const mine = library.filter(b => b.section !== 'ai').sort((a, b) => rank(a) - rank(b)).concat(custom), ai = library.filter(b => b.section === 'ai');
    grid.innerHTML = mine.map((b, i) => card(b, i)).join('');
    const aiGrid = document.getElementById('aiBotGrid'); if (aiGrid) aiGrid.innerHTML = ai.map((b, i) => card(b, i)).join('');
    const c1 = document.querySelector('[data-mybots-tab="mine"] span'); if (c1) c1.textContent = String(mine.length);
    const c2 = document.querySelector('[data-mybots-tab="ai"] span'); if (c2) c2.textContent = String(ai.length);
  }


  // ---- export / import (Deriv Bot XML files) ----

  // A zip of bots (like the one the Extractor gives) can be imported directly: every .xml inside becomes its own bot, named after its file.
  async function unzipXmlFiles(file) {
    const buf = new Uint8Array(await file.arrayBuffer()), dv = new DataView(buf.buffer), dec = new TextDecoder(), out = [];
    let eocd = -1; for (let i = buf.length - 22; i >= Math.max(0, buf.length - 70000); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) return out;
    let n = dv.getUint16(eocd + 10, true), p = dv.getUint32(eocd + 16, true);
    for (let k = 0; k < n && k < 60 && p + 46 <= buf.length; k++) {
      if (dv.getUint32(p, true) !== 0x02014b50) break;
      const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nlen = dv.getUint16(p + 28, true), elen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true), lho = dv.getUint32(p + 42, true);
      const name = dec.decode(buf.subarray(p + 46, p + 46 + nlen)).split('/').pop(); p += 46 + nlen + elen + clen;
      if (!/\.xml$/i.test(name) || /^\./.test(name) || csize > 600000) continue;
      const start = lho + 30 + dv.getUint16(lho + 26, true) + dv.getUint16(lho + 28, true), raw = buf.subarray(start, start + csize);
      try {
        let data = null;
        if (method === 0) data = raw;
        else if (method === 8 && typeof DecompressionStream === 'function') { const ds = new DecompressionStream('deflate-raw'), w = ds.writable.getWriter(); w.write(raw); w.close(); data = new Uint8Array(await new Response(ds.readable).arrayBuffer()); }
        if (data) out.push(new File([data], name, { type: 'application/xml' }));
      } catch (_) { /* skip a damaged entry */ }
    }
    return out;
  }

  function downloadXml(name, xml) {
    const safe = String(name || 'bot').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').slice(0, 60) || 'bot';
    const blob = new Blob([xml], { type: 'application/xml' }), url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = safe + '.xml'; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    toast('Exported ' + safe + '.xml');
  }
  document.getElementById('dbotExport')?.addEventListener('click', () => { return; /* export is not offered */
    const ws = window.ITC_BLOCKLY && window.ITC_BLOCKLY.getWorkspace && window.ITC_BLOCKLY.getWorkspace();
    if (!ws || !window.Blockly || !ws.getAllBlocks(false).length) { toast('Load or build a bot on the canvas first.'); return; }
    const dom = window.Blockly.Xml.workspaceToDom(ws); dom.setAttribute('is_dbot', 'true'); dom.setAttribute('collection', 'false');
    downloadXml((document.getElementById('dbotBotName') || {}).textContent || 'my-bot', window.Blockly.Xml.domToText(dom));
  });
  document.getElementById('dbotImport')?.addEventListener('click', () => { const f = document.getElementById('personalBotUpload'); if (f) f.click(); });

  // ---- actions ----
  const onClick = async e => {
    const load = e.target.closest('[data-bot-load]');
    if (load) {
      const bot = library.concat(custom).find(b => b.id === load.dataset.botLoad); if (!bot) return;
      const el = load.closest('.itc-bot'); el.classList.add('is-loading'); load.disabled = true; load.textContent = 'Loading…';
      await new Promise(r => setTimeout(r, 650));
      el.classList.remove('is-loading'); load.disabled = false; load.textContent = 'Load bot';
      if (!store()[bot.id]) { toast('Could not load this bot.'); return; }
      register(bot); window.ITC_APP.loadBot(bot.id); return;
    }
    const ex = null; /* export is not offered */
    if (ex) { const bot = library.concat(custom).find(x => x.id === ex.dataset.botExport), xml = bot && store()[bot.id]; if (!xml) { toast('Could not export this bot.'); return; } downloadXml(bot.name, xml); return; }
    const rm = e.target.closest('[data-bot-rm]');
    if (rm) { custom = custom.filter(b => b.id !== rm.dataset.botRm); delete store()[rm.dataset.botRm]; if (window.ITC_APP) delete window.ITC_APP.bots[rm.dataset.botRm]; writeCustom(); render(); toast('Bot removed from this browser.'); return; }
    if (e.target.closest('[data-open-ai]') && window.ITC_AI) window.ITC_AI.open();
  };
  grid.addEventListener('click', onClick);
  const aiGridEl = document.getElementById('aiBotGrid'); if (aiGridEl) aiGridEl.addEventListener('click', onClick);
  document.getElementById('openBotPicker')?.addEventListener('click', () => {
    const list = document.getElementById('botPickerList'); if (!list || !window.ITC_APP) return;
    list.innerHTML = Object.entries(window.ITC_APP.bots).map(([id, b]) => compact(b, id)).join('');
  });

  // Used by the AI Bot Maker and the Save button: keeps a bot inside this browser only.
  window.ITC_BOTS = {
    remove(id) { custom = custom.filter(b => b.id !== id); delete store()[id]; if (window.ITC_APP) delete window.ITC_APP.bots[id]; writeCustom(); render(); },
    clearCustom() { custom.forEach(c => { delete store()[c.id]; if (window.ITC_APP) delete window.ITC_APP.bots[c.id]; }); custom = []; writeCustom(); render(); },
    addCustom(bot) {
      if (custom.length >= 20) { toast('You can keep up to 20 bots. Remove one first.'); return false; }
      const entry = { icon: '🤖', market: 'Volatility 100 (1s) Index', contract: 'Over / Under', description: 'Built with the ITC AI Bot Maker.', ...bot, id: 'my_' + Date.now().toString(36) + '_' + (++customIdSequence).toString(36), custom: true };
      store()[entry.id] = entry.xml; custom.push(entry);
      if (!writeCustom()) { custom.pop(); delete store()[entry.id]; toast('Your browser has no space left to save this bot.'); return false; }
      register(entry); render(); return entry.id;
    },
    async importXmlFiles(files) {
      const imported = [], skipped = [];
      const expanded = [];
      for (const f of Array.from(files || [])) { if (/\.zip$/i.test(f.name || '')) { const inside = await unzipXmlFiles(f).catch(() => []); if (inside.length) expanded.push(...inside); else skipped.push((f.name || 'Zip') + ': no bot files found inside.'); } else expanded.push(f); }
      for (const file of expanded) {
        if (custom.length >= 20) { skipped.push('The browser bot library is full (20 saved bots). Remove one and retry.'); break; }
        if (!/\.xml$/i.test(file.name || '')) { skipped.push((file.name || 'File') + ': only .xml files are supported.'); continue; }
        if (file.size > 512 * 1024) { skipped.push(file.name + ': file is over the 512 KB import limit.'); continue; }
        try {
          const xml = await file.text();
          const settings = parseXmlSettings(xml);
          const name = String(file.name || 'Imported bot').replace(/\.xml$/i, '').trim().slice(0, 60) || 'Imported bot';
          const description = 'Imported from ' + file.name + '. ' + settings.settingsSummary;
          const id = this.addCustom({
            ...settings, name, description, sourceFile: file.name,
            settingsSummary: settings.settingsSummary, importedXml: true, icon: '📄', xml
          });
          if (!id) { skipped.push(file.name + ': could not save it in this browser.'); continue; }
          imported.push({ id, name, sourceFile: file.name, settingsSummary: settings.settingsSummary });
        } catch (error) {
          skipped.push((file.name || 'File') + ': ' + (error && error.message || 'could not import this XML.'));
        }
      }
      render();
      return { imported, skipped };
    }
  };

  // ---- start ----
  library = (Array.isArray(window.ITC_BOT_LIST) ? window.ITC_BOT_LIST : []).map(b => ({ ...b }));
  custom = readCustom().map(b => ({ ...b, custom: true }));
  const boot = () => {
    if (window.ITC_APP && window.ITC_APP.bots) {
      Object.keys(window.ITC_APP.bots).forEach(k => delete window.ITC_APP.bots[k]);
      library.concat(custom).forEach(register);
    }
    custom.forEach(b => { if (b.xml) store()[b.id] = b.xml; });
    render();
  };
  boot();
})();
