// ITC bot extractor (Signals tab, admin only). Type a trader's website, press Extract, and the bots found there
// can be downloaded as XML files or added to My Bots. The lookup runs on your Worker and needs the admin login.
(() => {
  'use strict';
  const page = document.getElementById('page-signalalerts');
  if (!page) return;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const toast = t => window.ITC_APP && window.ITC_APP.showToast && window.ITC_APP.showToast(t);
  let found = [];

  const panel = document.createElement('article');
  panel.className = 'panel extract-panel'; panel.id = 'botExtractPanel';
  panel.innerHTML = '<div class="panel-heading"><div><div class="panel-overline">BOT EXTRACTOR</div><h2>Extract bots</h2></div></div>'
    + '<form class="ex-form" id="exForm" autocomplete="off"><input id="exUrl" class="regular-input" type="text" inputmode="url" placeholder="Trader website, e.g. dbtraders.com" aria-label="Trader website" autocapitalize="off" spellcheck="false"><button class="button primary" id="exGo" type="submit">Extract</button></form>'
    + '<p class="ex-status" id="exStatus" role="status"></p><div class="ex-list" id="exList"></div>';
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

  function render() {
    const list = $('exList');
    if (!found.length) { list.innerHTML = ''; return; }
    list.innerHTML = '<div class="ex-bar"><strong>' + found.length + ' bot' + (found.length === 1 ? '' : 's') + ' found</strong><button type="button" class="button secondary" data-ex-all>Download all</button></div>'
      + found.map((b, i) => '<div class="ex-card"><div class="ex-info"><strong>' + esc(b.name) + '</strong><small>'
        + esc([MARKET(b.market), TRADE[b.trade] || b.trade, Math.max(1, Math.round(b.size / 1024)) + ' KB'].filter(Boolean).join(' · '))
        + '</small></div><div class="ex-actions"><button type="button" class="button primary" data-ex-dl="' + i + '">Download XML</button><button type="button" class="button secondary" data-ex-add="' + i + '">Add to My Bots</button></div></div>').join('');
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
      for (const b of found) { download(b); await new Promise(r => setTimeout(r, 450)); }
      toast('Downloaded ' + found.length + ' files.');
    }
  });

  $('exForm').addEventListener('submit', async e => {
    e.preventDefault();
    const admin = window.ITC_ADMIN, url = $('exUrl').value.trim();
    if (!url) { status('Type the trader\u2019s website first.', true); return; }
    if (!admin || !admin.canSend()) { status('Extract needs the admin login and your Worker. Log in again, and make sure the Worker is deployed.', true); return; }
    const btn = $('exGo'); btn.disabled = true; btn.textContent = 'Extracting…'; found = []; render(); status('Looking for bots on that website…');
    try {
      const res = await fetch(admin.workerUrl + '/admin/extract', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + admin.token() }, body: JSON.stringify({ url }) });
      const data = await res.json().catch(() => ({}));
      if (res.status === 404) status('Your Worker is out of date. Deploy the new worker.js from this version, then try again.', true);
      else if (res.status === 401) status('Your admin login expired. Lock and log in again.', true);
      else if (data.error === 'bad_url') status('That does not look like a public website address.', true);
      else if (data.error === 'site_unreachable') status('Could not open that website.', true);
      else if (!res.ok || !data.ok) status('Extract failed. Try again in a moment.', true);
      else {
        found = Array.isArray(data.bots) ? data.bots : [];
        status(found.length ? '' : 'No downloadable bots found on that page. Try the page where the trader lists their bots.', !found.length);
        render();
      }
    } catch (_) { status('Could not reach your Worker. Check your connection.', true); }
    btn.disabled = false; btn.textContent = 'Extract';
  });

  // locking the Signals desk (or an expired session) clears everything that was extracted
  window.addEventListener('itc:admin-changed', () => { if (!document.body.classList.contains('itc-admin')) { found = []; render(); status(''); $('exUrl').value = ''; } });
})();
