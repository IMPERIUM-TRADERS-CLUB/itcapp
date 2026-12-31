// ITC Dashboard after login (v216): logo, a typing greeting, the four mottos, a short website message, the person's bots as a table
// (name · last modified · status · menu) with the four import tiles above it, then the partnership message. Before login nothing changes.
(() => {
  'use strict';
  const KEY = 'itc.dash.bots.v1', MAX = 8, DEFAULT = { id: 'my_phoenix', name: 'ITC Phoenix' };
  const $ = id => document.getElementById(id);
  const load = () => { try { const a = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(a) ? a : []; } catch (_) { return []; } };
  const nick = () => { try { return String((JSON.parse(localStorage.getItem('itc.profile.v1')) || {}).nick || '').trim(); } catch (_) { return ''; } };
  let rows = load().map(r => ({ id: r.id, name: r.name, at: r.at, own: Boolean(r.own) })), currentId = null;   // 'edited' (unsaved) is never stored: unsaved edits live on the canvas only
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(rows.map(r => ({ id: r.id, name: r.name, at: r.at, own: r.own })))); } catch (_) {} };
  const isSite = id => { try { return (window.ITC_BOT_LIST || []).some(b => b.id === id); } catch (_) { return false; } };
  const authorized = () => document.body.classList.contains('itc-account-authorized');
  const reduced = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---- typing greeting: types "Good evening, Trader J" (or "Good evening, <account number>" with no name), holds, deletes, types again ----
  let target = '', shown = 0, dir = 1, timer = null;
  function greetingText() {
    const h = new Date().getHours(), g = h >= 4 && h < 12 ? 'Good morning' : h >= 12 && h < 17 ? 'Good afternoon' : 'Good evening', n = nick();
    let who = n ? (/^trader/i.test(n) ? n : 'Trader ' + n) : '';
    if (!who) { const a = String(($('heroAccId') || {}).textContent || '').trim(); who = a && a !== '—' ? a : ''; }
    return who ? g + ', ' + who : g;
  }
  function draw() { const el = $('dashGreetText'); if (el) el.textContent = target.slice(0, shown); }
  function step() {
    clearTimeout(timer);
    if (!authorized()) { timer = setTimeout(step, 1200); return; }
    if (dir > 0) {
      if (shown < target.length) { shown++; draw(); timer = setTimeout(step, 75); }
      else { dir = -1; timer = setTimeout(step, 2400); }
    } else if (shown > 0) { shown--; draw(); timer = setTimeout(step, 38); }
    else { dir = 1; target = greetingText(); timer = setTimeout(step, 550); }
  }
  function refreshGreeting() {   // name, account or time of day changed
    const t = greetingText(), el = $('dashGreet'); if (el) el.setAttribute('aria-label', t);
    if (reduced()) { target = t; shown = t.length; draw(); return; }
    if (t !== target) { target = t; shown = Math.min(shown, t.length); if (shown === t.length) draw(); }
  }

  // ---- the bots table ----
  const ago = t => { const s = Math.max(0, Math.round((Date.now() - t) / 1000)); return s < 5 ? 'just now' : s < 60 ? s + 's ago' : s < 3600 ? Math.floor(s / 60) + 'm ago' : s < 86400 ? Math.floor(s / 3600) + 'h ago' : Math.floor(s / 86400) + 'd ago'; };
  const svg = (p, w) => '<svg viewBox="0 0 24 24" width="' + (w || 18) + '" height="' + (w || 18) + '" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>';
  const IC = {
    unsaved: svg('<path d="M6 3h9l4 4v14H6z"/><path d="M9 11h7M9 14.5h7M9 18h5"/>'),
    local: svg('<rect x="3" y="4" width="18" height="12" rx="1.5" fill="currentColor" stroke="none"/><path d="M9 20h6M12 16v4"/>'),
    library: svg('<path d="M9 3h6v4a2 2 0 1 0 0 4v3h-4a2 2 0 1 1-4 0H3V8h4a2 2 0 1 0 2-5z" transform="translate(2 3) scale(.85)"/>')
  };
  function statusOf(r) { return r.edited ? ['unsaved', 'Unsaved'] : r.own ? ['local', 'Local'] : ['library', 'Library']; }
  function paint() {
    const box = $('dashBotList'); if (!box) return;
    box.replaceChildren();
    rows.sort((a, b) => b.at - a.at);   // the bot you used or changed last is on top
    if (!rows.length) { const p = document.createElement('p'); p.className = 'dash-empty'; p.textContent = 'No bot loaded yet. Load one in the Bot Builder and it will show here.'; box.appendChild(p); return; }
    rows.forEach((r, i) => {
      const [k, label] = statusOf(r), row = document.createElement('div'); row.className = 'dash-trow' + (r.id === currentId ? ' is-current' : ''); row.dataset.i = String(i);
      row.innerHTML = '<button type="button" class="dash-cell dash-name" data-act="open"></button><span class="dash-cell dash-mod"></span><span class="dash-cell dash-stat s-' + k + '">' + IC[k] + '<span>' + label + '</span></span>'
        + '<button type="button" class="dash-kebab" data-act="menu" aria-label="Bot options">' + svg('<circle cx="12" cy="5" r="1.7" fill="currentColor"/><circle cx="12" cy="12" r="1.7" fill="currentColor"/><circle cx="12" cy="19" r="1.7" fill="currentColor"/>', 20) + '</button>'
        + '<div class="dash-menu" hidden>' + (r.edited && r.id === currentId ? '<button type="button" data-act="save">Save to My Bots</button>' : '') + '<button type="button" data-act="open">Open in Bot Builder</button><button type="button" class="danger" data-act="del">' + (r.own ? 'Delete bot' : 'Remove from list') + '</button></div>';
      row.querySelector('.dash-name').textContent = r.name || 'Bot'; row.querySelector('.dash-mod').textContent = ago(r.at);
      box.appendChild(row);
    });
  }
  function paintTimes() { document.querySelectorAll('#dashBotList .dash-trow').forEach(row => { const r = rows[Number(row.dataset.i)], m = row.querySelector('.dash-mod'); if (r && m) m.textContent = ago(r.at); }); }

  function onPicked(e) {
    const d = e && e.detail; if (!d || !d.id) return;
    rows.forEach(r => { r.edited = false; });   // loading another bot replaces the canvas, so earlier unsaved edits are gone
    currentId = d.id;
    const i = rows.findIndex(x => x.id === d.id);
    if (i >= 0) { rows[i].at = Date.now(); rows[i].name = d.name || rows[i].name; } else rows.push({ id: d.id, name: d.name, at: Date.now(), own: !isSite(d.id) && d.id !== '__forge' });
    rows.sort((a, b) => b.at - a.at); rows.length = Math.min(rows.length, MAX);
    save(); paint();
  }
  function onEdited(e) {
    const id = (e && e.detail && e.detail.id) || currentId, r = rows.find(x => x.id === id); if (!r) return;
    r.at = Date.now(); r.edited = true; save(); paint();
    clearTimeout(keepTimer); keepTimer = setTimeout(() => keep(id), 900);
  }
  function onSaved(e) {   // the edited bot was saved to My Bots: it becomes one of the person's own (Local) bots
    const d = e && e.detail; if (!d || !d.id) return;
    rows.forEach(r => { r.edited = false; });
    if (!rows.some(x => x.id === d.id)) rows.push({ id: d.id, name: d.name, at: Date.now(), own: true });
    rows.sort((a, b) => b.at - a.at); rows.length = Math.min(rows.length, MAX);
    save(); paint();
  }
  // The values you changed (market, stake, take profit, stop loss…) are kept, so the bot opens the way you left it.
  let keepTimer = 0;
  const XML = id => 'itc.dash.xml.' + id;
  const workspace = () => { try { return window.ITC_BLOCKLY && window.ITC_BLOCKLY.getWorkspace(); } catch (_) { return null; } };
  function keep(id) { const ws = workspace(); if (!ws || id !== currentId) return; try { localStorage.setItem(XML(id), window.Blockly.Xml.domToText(window.Blockly.Xml.workspaceToDom(ws))); } catch (_) {} }
  function openBot(r) {
    let text = null; try { text = localStorage.getItem(XML(r.id)); } catch (_) {}
    const same = r.id === currentId && r.edited;   // its changes are already on the canvas
    openBuilder(); if (same) return;
    try { window.ITC_APP.loadBot(r.id); } catch (_) {}
    if (!text) return;
    let tries = 0;
    const apply = () => {
      const ws = workspace();
      if (!ws || !window.Blockly || !ws.getAllBlocks(false).length) { if (++tries < 40) setTimeout(apply, 300); return; }
      try { const dom = (window.Blockly.utils.xml || window.Blockly.Xml).textToDom(text); ws.clear(); window.Blockly.Xml.domToWorkspace(dom, ws); window.ITC_BLOCKLY.resize(); } catch (_) {}
    };
    setTimeout(apply, 900);
  }
  const closeMenus = () => document.querySelectorAll('#dashBotList .dash-menu').forEach(m => { m.hidden = true; });
  const openBuilder = () => { try { window.ITC_APP && window.ITC_APP.openBuilder(); } catch (_) {} };
  function act(e) {
    const tile = e.target.closest('[data-go]');
    if (tile) {
      const go = tile.dataset.go;
      if (go === 'local' || go === 'drive') { const f = $('personalBotUpload'); if (f) f.click(); }   // the phone's file picker also lists Google Drive and other cloud storage
      else if (go === 'builder') openBuilder();
      else if (go === 'quick') { if (window.ITC_QUICK) window.ITC_QUICK.open(); else { openBuilder(); setTimeout(() => { const q = $('builderQuickStrategy'); if (q) q.click(); }, 250); } }
      return;
    }
    const b = e.target.closest('[data-act]'), row = e.target.closest('.dash-trow'); if (!b || !row) return;
    const r = rows[Number(row.dataset.i)]; if (!r) return;
    if (b.dataset.act === 'menu') { const m = row.querySelector('.dash-menu'), was = !m.hidden; closeMenus(); m.hidden = was; return; }
    closeMenus();
    if (b.dataset.act === 'open') openBot(r);
    else if (b.dataset.act === 'save') { openBuilder(); setTimeout(() => { const s = $('blocklyDownload'); if (s) s.click(); }, 250); }
    else if (b.dataset.act === 'del') {
      if (r.own) {   // the person's own bot (imported / saved / built) is deleted from My Bots. A bot that comes with the website is never deleted, only taken off this list.
        if (window.confirm && !window.confirm('Delete "' + (r.name || 'this bot') + '" from My Bots? This cannot be undone.')) return;
        try { window.ITC_BOTS && window.ITC_BOTS.remove && window.ITC_BOTS.remove(r.id); } catch (_) {}
      }
      rows.splice(rows.indexOf(r), 1); if (currentId === r.id) currentId = null; save(); paint();
    }
  }
  function init() {
    if (!rows.length) { rows.push({ id: DEFAULT.id, name: DEFAULT.name, at: Date.now(), own: false }); currentId = DEFAULT.id; save(); }   // Phoenix is the default bot
    else if (rows.some(r => r.id === DEFAULT.id)) currentId = DEFAULT.id;
    paint(); refreshGreeting();
    if (reduced()) { /* static greeting */ } else { target = greetingText(); shown = 0; step(); }
    setInterval(paintTimes, 15000); setInterval(refreshGreeting, 60000);
    window.addEventListener('itc:profile', refreshGreeting); window.addEventListener('focus', refreshGreeting);
    window.addEventListener('itc:bot-picked', onPicked); window.addEventListener('itc:bot-edited', onEdited); window.addEventListener('itc:bot-saved', onSaved);
    const acc = $('heroAccId'); if (acc && window.MutationObserver) new MutationObserver(refreshGreeting).observe(acc, { childList: true, characterData: true, subtree: true });
    const box = $('dashBots'); if (box) box.addEventListener('click', act);
    document.addEventListener('click', e => { if (!e.target.closest('.dash-kebab, .dash-menu')) closeMenus(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
