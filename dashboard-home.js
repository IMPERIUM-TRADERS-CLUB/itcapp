// ITC Dashboard after login: greeting, the selected account (shown by account-display.js), the bots loaded so far as slim rows,
// a small Import button, and the partnership message. Before login the Dashboard is unchanged (this panel is hidden by CSS).
(() => {
  'use strict';
  const KEY = 'itc.dash.bots.v1', MAX = 8;
  const $ = id => document.getElementById(id);
  const load = () => { try { const a = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(a) ? a : []; } catch (_) { return []; } };
  const nick = () => { try { return String((JSON.parse(localStorage.getItem('itc.profile.v1')) || {}).nick || '').trim(); } catch (_) { return ''; } };
  let rows = load().map(r => ({ id: r.id, name: r.name, at: r.at, own: Boolean(r.own) })), currentId = null;   // 'edited' is never stored: unsaved edits live on the canvas only
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(rows.map(r => ({ id: r.id, name: r.name, at: r.at, own: r.own })))); } catch (_) {} };
  const isSite = id => { try { return (window.ITC_BOT_LIST || []).some(b => b.id === id); } catch (_) { return false; } };

  function greeting() {
    const h = new Date().getHours(), g = h >= 4 && h < 12 ? 'Good morning' : h >= 12 && h < 17 ? 'Good afternoon' : 'Good evening', n = nick();
    return n ? g + ', ' + (/^trader/i.test(n) ? n : 'Trader ' + n) : g;
  }
  function paintGreeting() { const el = $('dashGreet'); if (el) el.textContent = greeting(); }

  function when(t) {
    const d = new Date(t), now = new Date();
    return d.toDateString() === now.toDateString() ? d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : d.toLocaleDateString([], { day: 'numeric', month: 'short' });
  }
  const svg = p => '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>';
  const SAVE = svg('<path d="M5 3h11l3 3v15H5z"/><path d="M8 3v5h7V3"/><circle cx="12" cy="15" r="2.4"/>'), TRASH = svg('<path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1 13h10l1-13"/><path d="M10 11v6M14 11v6"/>');

  function paint() {
    const box = $('dashBotList'); if (!box) return;
    box.replaceChildren();
    if (!rows.length) { const p = document.createElement('p'); p.className = 'dash-empty'; p.textContent = 'No bot loaded yet. Load one in the Bot Builder and it will show here.'; box.appendChild(p); return; }
    rows.forEach((r, i) => {
      const row = document.createElement('div'); row.className = 'dash-row' + (r.id === currentId ? ' is-current' : ''); row.dataset.i = String(i);
      const nm = document.createElement('button'); nm.type = 'button'; nm.className = 'dash-row-name'; nm.dataset.act = 'open';
      const t = document.createElement('span'); t.className = 'dash-row-title'; t.textContent = r.name || 'Bot'; nm.appendChild(t);
      if (r.edited) { const g = document.createElement('em'); g.className = 'dash-tag edit'; g.textContent = 'Edited'; nm.appendChild(g); }
      else if (r.own) { const g = document.createElement('em'); g.className = 'dash-tag mine'; g.textContent = 'Mine'; nm.appendChild(g); }
      const tm = document.createElement('span'); tm.className = 'dash-row-time'; tm.textContent = when(r.at);
      row.append(nm, tm);
      if (r.edited && r.id === currentId) { const b = document.createElement('button'); b.type = 'button'; b.className = 'dash-ico save'; b.dataset.act = 'save'; b.title = 'Save this bot to My Bots'; b.setAttribute('aria-label', 'Save this bot'); b.innerHTML = SAVE; row.appendChild(b); }
      const d = document.createElement('button'); d.type = 'button'; d.className = 'dash-ico del'; d.dataset.act = 'del'; d.title = r.own ? 'Delete this bot' : 'Remove from this list'; d.setAttribute('aria-label', d.title); d.innerHTML = TRASH; row.appendChild(d);
      box.appendChild(row);
    });
  }
  function onPicked(e) {
    const d = e && e.detail; if (!d || !d.id) return;
    rows.forEach(r => { r.edited = false; });   // switching bots replaces the canvas, so earlier unsaved edits are gone
    currentId = d.id;
    const i = rows.findIndex(x => x.id === d.id);
    if (i >= 0) { rows[i].at = Date.now(); rows[i].name = d.name || rows[i].name; } else rows.push({ id: d.id, name: d.name, at: Date.now(), own: !isSite(d.id) && d.id !== '__forge' });
    while (rows.length > MAX) rows.shift();
    save(); paint();
  }
  function onEdited(e) {
    const id = (e && e.detail && e.detail.id) || currentId, r = rows.find(x => x.id === id); if (!r || r.edited) return;
    r.edited = true; paint();
  }
  function onSaved(e) {   // the edited bot was saved to My Bots: it becomes one of the person's own bots
    const d = e && e.detail; if (!d || !d.id) return;
    rows.forEach(r => { r.edited = false; });
    if (!rows.some(x => x.id === d.id)) rows.push({ id: d.id, name: d.name, at: Date.now(), own: true });
    while (rows.length > MAX) rows.shift();
    save(); paint();
  }
  function act(e) {
    const imp = e.target.closest('#dashImport'); if (imp) { const f = $('personalBotUpload'); if (f) f.click(); return; }
    const b = e.target.closest('[data-act]'), row = e.target.closest('.dash-row'); if (!b || !row) return;
    const r = rows[Number(row.dataset.i)]; if (!r) return;
    if (b.dataset.act === 'open') { try { window.ITC_APP && window.ITC_APP.openBuilder(); } catch (_) {} }
    else if (b.dataset.act === 'save') { try { window.ITC_APP && window.ITC_APP.openBuilder(); setTimeout(() => { const s = $('blocklyDownload'); if (s) s.click(); }, 250); } catch (_) {} }
    else if (b.dataset.act === 'del') {
      if (r.own) {   // the person's own bot (imported / saved / built): deleting removes it from My Bots. Bots that come with the website are never deleted, only taken off this list.
        if (window.confirm && !window.confirm('Delete "' + (r.name || 'this bot') + '" from My Bots? This cannot be undone.')) return;
        try { window.ITC_BOTS && window.ITC_BOTS.remove && window.ITC_BOTS.remove(r.id); } catch (_) {}
      }
      rows.splice(rows.indexOf(r), 1); if (currentId === r.id) currentId = null; save(); paint();
    }
  }
  function init() {
    paintGreeting(); paint(); setInterval(paintGreeting, 60000);
    window.addEventListener('itc:profile', paintGreeting); window.addEventListener('focus', paintGreeting);
    window.addEventListener('itc:bot-picked', onPicked); window.addEventListener('itc:bot-edited', onEdited); window.addEventListener('itc:bot-saved', onSaved);
    const box = $('dashBots'); if (box) box.addEventListener('click', act);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
