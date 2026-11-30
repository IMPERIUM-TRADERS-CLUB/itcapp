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

  const card = (b, i, ok) => '<div class="ex-card' + (ok ? '' : ' ex-bad') + '"><div class="ex-info"><strong>' + esc(b.name) + '</strong> <span class="ex-badge ' + (ok ? 'ok' : 'warn') + '">' + (ok ? 'Complete' : 'Incomplete') + '</span><small>'
    + esc([MARKET(b.market), TRADE[b.trade] || b.trade, Math.max(1, Math.round(b.size / 1024)) + ' KB'].filter(Boolean).join(' · '))
    + '</small>' + (ok ? '' : '<small class="ex-miss">' + (b.wellFormed === false ? 'The file is cut off or broken. ' : '') + (b.missing && b.missing.length ? 'Missing: ' + esc(b.missing.map(nice).join(', ')) : '') + '</small>') + '</div><div class="ex-actions"><button type="button" class="button ' + (ok ? 'primary' : 'secondary') + '" data-ex-dl="' + i + '">' + (ok ? 'Download XML' : 'Download anyway') + '</button>' + (ok ? '<button type="button" class="button secondary" data-ex-add="' + i + '">Add to My Bots</button>' : '') + '</div></div>';

  function render() {
    const list = $('exList');
    if (!found.length && !remaining.length) { list.innerHTML = ''; return; }
    const good = found.map((b, i) => [b, i]).filter(x => x[0].complete !== false), bad = found.map((b, i) => [b, i]).filter(x => x[0].complete === false);
    list.innerHTML = '<div class="ex-bar"><strong>' + good.length + ' complete bot' + (good.length === 1 ? '' : 's') + ' found' + (bad.length ? ' · ' + bad.length + ' incomplete' : '') + '</strong>' + (good.length ? '<button type="button" class="button secondary" data-ex-all>Download all</button>' : '') + '</div>'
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
      for (const b of ok) { download(b); await new Promise(r => setTimeout(r, 450)); }
      toast('Downloaded ' + ok.length + ' files.');
      return;
    }
    if (e.target.closest('[data-ex-more]')) { run(lastUrl, true); }
  });

  async function run(url, more) {
    const admin = window.ITC_ADMIN;
    if (!url) { status('Type the trader\u2019s website first.', true); return; }
    if (!admin || !admin.canSend()) { status('Extract needs the admin login and your Worker. Log in again, and make sure the Worker is deployed.', true); return; }
    const btn = $('exGo'); btn.disabled = true; btn.textContent = 'Extracting…'; if (!more) { found = []; remaining = []; } render(); status(more ? 'Searching the rest of the site…' : 'Looking through the website for bots…');
    try {
      const res = await fetch(admin.workerUrl + '/admin/extract', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + admin.token() }, body: JSON.stringify(more ? { url, queue: remaining } : { url }) });
      const data = await res.json().catch(() => ({}));
      if (res.status === 404) status('Your Worker is out of date. Deploy the new worker.js from this version, then try again.', true);
      else if (res.status === 401) status('Your admin login expired. Lock and log in again.', true);
      else if (data.error === 'bad_url') status('That does not look like a public website address.', true);
      else if (data.error === 'site_unreachable') status('Could not open that website.', true);
      else if (!res.ok || !data.ok) status('Extract failed. Try again in a moment.', true);
      else {
        const have = new Set(found.map(keyOf)); (Array.isArray(data.bots) ? data.bots : []).forEach(b => { if (!have.has(keyOf(b))) { have.add(keyOf(b)); found.push(b); } });
        found.sort((x, y) => Number(y.complete !== false) - Number(x.complete !== false));
        remaining = Array.isArray(data.remaining) ? data.remaining : [];
        const c = data.checked || {}, ok = found.filter(b => b.complete !== false).length;
        status(found.length ? 'Looked through ' + (c.pages || 0) + ' page' + (c.pages === 1 ? '' : 's') + ', ' + (c.scripts || 0) + ' script' + (c.scripts === 1 ? '' : 's') + ' and ' + (c.files || 0) + ' file' + (c.files === 1 ? '' : 's') + (remaining.length ? '. There is more to search, press Search more.' : '.') : (remaining.length ? 'Nothing yet, but there is more of the site to search. Press Search more.' : 'No downloadable bots found. Try the page where the trader lists their bots, or the site\u2019s Free Bots page.'), !found.length && !remaining.length);
        if (found.length && !ok) status('Found ' + found.length + ' bot file' + (found.length === 1 ? '' : 's') + ', but none is complete. They are listed below as incomplete.', true);
        render();
      }
    } catch (_) { status('Could not reach your Worker. Check your connection.', true); }
    btn.disabled = false; btn.textContent = 'Extract';
  }
  $('exForm').addEventListener('submit', e => { e.preventDefault(); lastUrl = $('exUrl').value.trim(); run(lastUrl, false); });

  // locking the Signals desk (or an expired session) clears everything that was extracted
  window.addEventListener('itc:admin-changed', () => { if (!document.body.classList.contains('itc-admin')) { found = []; remaining = []; render(); status(''); $('exUrl').value = ''; } });
})();
