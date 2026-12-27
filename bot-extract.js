// ITC bot extractor (Signals tab, admin only). Type a trader's website, press Extract, and the bots found there
// can be downloaded as XML files or added to My Bots. The lookup runs on your Worker and needs the admin login.
(() => {
  'use strict';
  const page = document.getElementById('page-signalalerts');
  if (!page) return;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const toast = t => window.ITC_APP && window.ITC_APP.showToast && window.ITC_APP.showToast(t);
  let found = [], remaining = [], lastUrl = '';
  const keyOf = b => b.size + ':' + String(b.xml).slice(0, 100) + String(b.xml).slice(-100);
  const nice = t => t.replace(/^trade_definition_?/, 'trade ').replace(/_/g, ' ').trim();

  const panel = document.createElement('article');
  panel.className = 'panel extract-panel'; panel.id = 'botExtractPanel';
  panel.innerHTML = '<div class="panel-heading"><div><div class="panel-overline">BOT EXTRACTOR</div><h2>Extract bots</h2></div></div>'
    + '<form class="ex-form" id="exForm" autocomplete="off"><input id="exUrl" class="regular-input" type="text" inputmode="url" placeholder="Trader website, e.g. dbtraders.com" aria-label="Trader website" autocapitalize="off" spellcheck="false"><button class="button primary" id="exGo" type="submit">Extract</button></form>'
    + '<p class="ex-hint">Type the site\u2019s address. The landing page is fine: I look through its pages, scripts and files for every bot, and check that each one is complete.</p><p class="ex-status" id="exStatus" role="status"></p><div class="ex-list" id="exList"></div>';
  const heading = page.querySelector('.page-heading');
  if (heading) heading.after(panel); else page.appendChild(panel);
  const $ = id => panel.querySelector('#' + id);

  const MARKET = code => {
    let m;
    if ((m = /^R_(\d+)$/.exec(code))) return 'Volatility ' + m[1] + ' Index';
    if ((m = /^1HZ(\d+)V$/.exec(code))) return 'Volatility ' + m[1] + ' (1s) Index';
    if ((m = /^JD(\d+)$/.exec(code))) return 'Jump ' + m[1] + ' Index';
    return code || 'Volatility 100 (1s) Index';
  };
  const TRADE = { overunder: 'Over / Under', evenodd: 'Even / Odd', matchesdiffers: 'Matches / Differs', callput: 'Rise / Fall', higherlower: 'Higher / Lower', asian: 'Asians', updown: 'Ups & Downs', accumulator: 'Accumulators', multiplier: 'Multipliers' };
  const status = (t, bad) => { const el = $('exStatus'); el.textContent = t || ''; el.classList.toggle('bad', Boolean(bad)); };

  function download(bot) {
    const blob = new Blob([bot.xml], { type: 'application/xml' }), url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = bot.file || 'bot.xml'; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }


  // ---- one zip with every complete bot (a small built-in zip writer: no outside library, nothing is uploaded) ----
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = b => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  function makeZip(files) {
    const enc = new TextEncoder(), parts = [], central = []; let offset = 0;
    const u16 = v => [v & 255, (v >> 8) & 255], u32 = v => [v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >>> 24) & 255];
    const d = new Date(), time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    files.forEach(f => {
      const name = enc.encode(f.name), data = enc.encode(f.text), crc = crc32(data);
      const head = new Uint8Array([0x50, 0x4B, 3, 4, ...u16(20), ...u16(0x0800), ...u16(0), ...u16(time), ...u16(date), ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(name.length), ...u16(0)]);
      parts.push(head, name, data);
      central.push(new Uint8Array([0x50, 0x4B, 1, 2, ...u16(20), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(time), ...u16(date), ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(name.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(offset)]), name);
      offset += head.length + name.length + data.length;
    });
    const cdSize = central.reduce((n, a) => n + a.length, 0);
    const end = new Uint8Array([0x50, 0x4B, 5, 6, ...u16(0), ...u16(0), ...u16(files.length), ...u16(files.length), ...u32(cdSize), ...u32(offset), ...u16(0)]);
    return new Blob([...parts, ...central, end], { type: 'application/zip' });
  }
  function downloadZip(list) {
    const used = new Set(), files = list.map(b => { let n = (b.file || 'bot.xml').replace(/[\\/:*?"<>|]+/g, ''), k = 2; const base = n.replace(/\.xml$/i, ''); while (used.has(n.toLowerCase())) n = base + '-' + (k++) + '.xml'; used.add(n.toLowerCase()); return { name: n, text: b.xml }; });
    const blob = makeZip(files), url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = 'extracted-bots.zip'; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  const card = (b, i, ok) => '<div class="ex-card' + (ok ? '' : ' ex-bad') + '"><div class="ex-info"><strong>' + esc(b.name) + '</strong> <span class="ex-badge ' + (ok ? 'ok' : 'warn') + '">' + (ok ? 'Complete' : 'Incomplete') + '</span><small>'
    + esc([MARKET(b.market), TRADE[b.trade] || b.trade, Math.max(1, Math.round(b.size / 1024)) + ' KB'].filter(Boolean).join(' · '))
    + '</small>' + (ok ? '' : '<small class="ex-miss">' + (b.wellFormed === false ? 'The file is cut off or broken. ' : '') + (b.missing && b.missing.length ? 'Missing: ' + esc(b.missing.map(nice).join(', ')) : '') + '</small>') + '</div><div class="ex-actions"><button type="button" class="button ' + (ok ? 'primary' : 'secondary') + '" data-ex-dl="' + i + '">' + (ok ? 'Download XML' : 'Download anyway') + '</button>' + (ok ? '<button type="button" class="button secondary" data-ex-add="' + i + '">Add to My Bots</button>' : '') + '</div></div>';

  function render() {
    const list = $('exList');
    if (!found.length && !remaining.length) { list.innerHTML = ''; return; }
    const good = found.map((b, i) => [b, i]).filter(x => x[0].complete !== false), bad = found.map((b, i) => [b, i]).filter(x => x[0].complete === false);
    list.innerHTML = '<div class="ex-bar"><strong>' + good.length + ' complete bot' + (good.length === 1 ? '' : 's') + ' found' + (bad.length ? ' · ' + bad.length + ' incomplete' : '') + '</strong>' + (good.length ? '<button type="button" class="button secondary" data-ex-all>Download all as zip</button>' : '') + '</div>'
      + good.map(x => card(x[0], x[1], true)).join('')
      + (bad.length ? '<p class="ex-sub">Incomplete bots are missing blocks, so they would not run properly. They are kept apart so you do not upload them by mistake.</p>' + bad.map(x => card(x[0], x[1], false)).join('') : '')
      + (remaining.length ? '<div class="ex-more"><button type="button" class="button secondary" data-ex-more>Search more (' + remaining.length + ' places left)</button></div>' : '');
  }

  panel.addEventListener('click', async e => {
    const dl = e.target.closest('[data-ex-dl]');
    if (dl) { const b = found[Number(dl.dataset.exDl)]; if (b) { download(b); toast('Downloaded ' + b.file); } return; }
    const add = e.target.closest('[data-ex-add]');
    if (add) {
      const b = found[Number(add.dataset.exAdd)]; if (!b || !window.ITC_BOTS) return;
      const id = window.ITC_BOTS.addCustom({ name: b.name, xml: b.xml, market: MARKET(b.market), contract: TRADE[b.trade] || 'Over / Under', description: 'Extracted from ' + b.from + '.' });
      if (id) { add.textContent = 'Added ✓'; add.disabled = true; toast(b.name + ' added to My Bots.'); }
      return;
    }
    if (e.target.closest('[data-ex-all]')) {
      const ok = found.filter(b => b.complete !== false);
      if (!ok.length) return;
      downloadZip(ok); toast('Zip with ' + ok.length + ' bot' + (ok.length === 1 ? '' : 's') + ' downloaded.');
      return;
    }
    if (e.target.closest('[data-ex-more]')) { run(lastUrl, true); }
  });

  let stopFlag = false, running = false;
  async function callOnce(url, more) {
    const admin = window.ITC_ADMIN;
    const res = await fetch(admin.workerUrl + '/admin/extract', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + admin.token() }, body: JSON.stringify(more ? { url, queue: remaining } : { url }) });
    return { res, data: await res.json().catch(() => ({})) };
  }
  // One press of Extract keeps going by itself: each round reads the next batch of pages and files the Worker did not reach,
  // and stops when the whole site is covered, when 3 rounds in a row find nothing new, after 12 rounds, or when you press Stop.
  async function run(url, more) {
    const admin = window.ITC_ADMIN;
    if (running) { stopFlag = true; status('Stopping after this round…'); return; }
    if (!url) { status('Type the trader\u2019s website first.', true); return; }
    if (!admin || !admin.canSend()) { status('Extract needs the admin login and your Worker. Log in again, and make sure the Worker is deployed.', true); return; }
    running = true; stopFlag = false;
    const btn = $('exGo'); btn.textContent = 'Stop'; if (!more) { found = []; remaining = []; } render();
    let rounds = 0, idle = 0, pages = 0, scripts = 0, files = 0, failed = false;
    const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's'), goodCount = () => found.filter(b => b.complete !== false).length;
    try {
      for (;;) {
        rounds++; status((rounds === 1 && !more ? 'Opening the landing page and following its links' : 'Round ' + rounds + ': searching ' + plural(remaining.length, 'more place')) + ' · ' + plural(goodCount(), 'complete bot') + ' so far…');
        const { res, data } = await callOnce(url, more || rounds > 1);
        if (res.status === 404) { status('Your Worker is out of date. Deploy the new worker.js from this version, then try again.', true); failed = true; break; }
        if (res.status === 401) { status('Your admin login expired. Lock and log in again.', true); failed = true; break; }
        if (data.error === 'bad_url') { status('That does not look like a public website address.', true); failed = true; break; }
        if (data.error === 'site_unreachable') { status('Could not open that website.', true); failed = true; break; }
        if (!res.ok || !data.ok) { status('Extract failed. Try again in a moment.', true); failed = true; break; }
        const before = found.length, have = new Set(found.map(keyOf));
        (Array.isArray(data.bots) ? data.bots : []).forEach(b => { if (!have.has(keyOf(b))) { have.add(keyOf(b)); found.push(b); } });
        found.sort((x, y) => Number(y.complete !== false) - Number(x.complete !== false));
        remaining = Array.isArray(data.remaining) ? data.remaining : [];
        const c = data.checked || {}; pages += c.pages || 0; scripts += c.scripts || 0; files += c.files || 0;
        render();
        idle = found.length > before ? 0 : idle + 1;
        if (!remaining.length || stopFlag || rounds >= 12 || idle >= 3) break;
      }
      const ok = goodCount();
      if (!failed) {
        if (found.length && !ok) status('Found ' + plural(found.length, 'bot file') + ', but none is complete. They are listed below as incomplete.', true);
        else if (found.length) status('Done. ' + plural(ok, 'complete bot') + ' from ' + plural(pages, 'page') + ', ' + plural(scripts, 'script') + ' and ' + plural(files, 'file') + (remaining.length ? '. Some places were left unread: press Search more to continue.' : '. The whole site was covered.'));
        else status('No downloadable bots found on that website. They may need a login or a payment, which I do not go around.', true);
      }
    } catch (_) { status('Could not reach your Worker. Check your connection.', true); }
    running = false; btn.disabled = false; btn.textContent = 'Extract'; render();
  }
  $('exForm').addEventListener('submit', e => { e.preventDefault(); lastUrl = $('exUrl').value.trim(); run(lastUrl, false); });

  // locking the Signals desk (or an expired session) clears everything that was extracted
  window.addEventListener('itc:admin-changed', () => { if (!document.body.classList.contains('itc-admin')) { found = []; remaining = []; render(); status(''); $('exUrl').value = ''; } });
})();
