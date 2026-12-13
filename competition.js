// ITC Trading Competition: friends compete on a shared leaderboard in the Copy Trading tab.
// Players are ranked by account BALANCE (highest wins; funding moves you up, withdrawing moves you down), with the change since joining shown as a % beside it.
  // The balance is read from the connected Deriv account, not typed in. Everyone in a room uses the same account type (Demo or Real) and currency.
// Rooms live on your Cloudflare Worker (/comp/*, needs the ITC_KV binding). Default length 7 days, maximum 30.
(() => {
  'use strict';
  const cfg = window.ITC_CONFIG || {};
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const toast = t => window.ITC_APP && window.ITC_APP.showToast ? window.ITC_APP.showToast(t) : console.log(t);
  const LS = 'itc_comp_v1', MAX_DAYS = 30, DEFAULT_DAYS = 7;
  const read = () => { try { return JSON.parse(localStorage.getItem(LS)) || {}; } catch (_) { return {}; } };
  const write = () => { try { localStorage.setItem(LS, JSON.stringify(S)); } catch (_) {} };
  const S = Object.assign({ key: '', nick: '', rooms: {}, active: '' }, read());
  if (!/^[a-f0-9]{32}$/.test(S.key)) { S.key = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join(''); write(); }
  const boards = {}, fetchedAt = {}, liveBal = {};
  let mode = '', busy = false;   // mode: '' | 'new' | 'join'
  const draw = () => { if (!mode) render(); };   // never redraw while a form is open (it would erase what is being typed)
  const workerUrl = () => String(cfg.OAUTH_WORKER_URL || '').trim().replace(/\/+$/, '');

  async function api(path, body) {
    if (!workerUrl()) throw new Error('Set OAUTH_WORKER_URL in config.js first.');
    const init = { method: body ? 'POST' : 'GET', headers: { 'Accept': 'application/json' } };
    let url = workerUrl() + '/comp' + path;
    if (body) { init.headers['Content-Type'] = 'application/json'; init.body = JSON.stringify({ ...body, key: S.key }); }
    else url += (path.includes('?') ? '&' : '?') + 'key=' + S.key;
    const res = await fetch(url, init); let data = {}; try { data = await res.json(); } catch (_) {}
    if (!res.ok || data.error) throw new Error(data.error_description || data.error || ('Request failed (' + res.status + ')'));
    return data;
  }
  const accounts = () => { const A = window.ITC_DERIV_ACCOUNT, st = A && A.getStatus && A.getStatus(); return st && st.authorized ? (st.accounts || []).map(a => ({ id: String(a.id || a.loginid || ''), type: String(a.type || a.account_type || '').toLowerCase(), currency: a.currency || 'USD', balance: liveBal[a.id || a.loginid] != null ? liveBal[a.id || a.loginid] : Number(a.balance) })) : []; };
  const acc = id => accounts().find(a => a.id === id);
  const money = (n, c) => Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + (c ? ' ' + c : '');
  const pctText = p => (p > 0 ? '▲ +' : p < 0 ? '▼ ' : '') + (Math.abs(p) < 0.005 ? '0.00' : p.toFixed(2)) + '%';
  const pctCls = p => p > 0.004 ? 'up' : p < -0.004 ? 'down' : 'flat';
  const leftText = ms => { if (ms <= 0) return 'Finished'; const d = Math.floor(ms / 864e5), h = Math.floor(ms % 864e5 / 36e5), m = Math.floor(ms % 36e5 / 6e4); return d ? d + 'd ' + h + 'h left' : h ? h + 'h ' + m + 'm left' : m + 'm left'; };
  const msLeft = b => Math.max(0, b.msLeft - (Date.now() - (fetchedAt[b.code] || Date.now())));
  const initial = n => esc(String(n || '?').trim().charAt(0).toUpperCase());
  function spark(h, cls) {
    h = (h && h.length > 1) ? h : [0, 0]; const w = 84, ht = 26, mn = Math.min(...h), mx = Math.max(...h), rg = (mx - mn) || 1;
    const pts = h.map((v, i) => (i / (h.length - 1) * w).toFixed(1) + ',' + (ht - 3 - (v - mn) / rg * (ht - 6)).toFixed(1)).join(' ');
    return '<svg class="comp-spark ' + cls + '" viewBox="0 0 ' + w + ' ' + ht + '" aria-hidden="true"><polyline points="' + pts + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  }
  // ---- profile photos on the board ----
  const SAFE_IMG = /^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/;
  const myPhoto = () => (window.ITC_PROFILE && window.ITC_PROFILE.getPhoto && window.ITC_PROFILE.getPhoto()) || '';
  const thumb = src => new Promise(res => {   // a small 96px copy with the whole picture in it: it is what the other players download
    if (!src) return res('');
    const im = new Image();
    im.onload = () => { const S = 96, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), k = S / Math.max(im.width, im.height), w = im.width * k, h = im.height * k; g.fillStyle = '#0a0b0a'; g.fillRect(0, 0, S, S); g.imageSmoothingQuality = 'high'; g.drawImage(im, (S - w) / 2, (S - h) / 2, w, h); try { res(c.toDataURL('image/jpeg', 0.8)); } catch (_) { res(''); } };   // the WHOLE picture fits inside the square (no cropping)
    im.onerror = () => res(''); im.src = src;
  });
  const bigPhoto = src => new Promise(res => {   // the whole picture, not cropped, up to 640px: what players see when they tap a photo
    if (!src) return res('');
    const im = new Image();
    im.onload = () => { const k = Math.min(1, 640 / Math.max(im.width, im.height)), w = Math.max(1, Math.round(im.width * k)), h = Math.max(1, Math.round(im.height * k)), c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, w, h); try { res(c.toDataURL('image/jpeg', 0.82)); } catch (_) { res(''); } };
    im.onerror = () => res(''); im.src = src;
  });
  const hash = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return String(h); };
  const avHtml = (p, sm) => {
    const has = p.avatar && SAFE_IMG.test(p.avatar);
    const img = has ? '<img src="' + p.avatar + '" alt="">' : initial(p.nick);
    const act = has ? ' data-act="view" data-pid="' + (p.id || '') + '" data-fp="' + (p.hasPhoto ? 1 : 0) + '" role="button" title="View photo"' : (p.me ? ' data-act="photo" role="button" title="Add your photo"' : '');
    return '<span class="comp-av' + (sm ? ' sm' : '') + (has ? ' has-img' : '') + (p.me ? ' mine' : '') + (has ? ' viewable' : '') + '"' + act + '>' + img + (p.me ? '<span class="cam"' + (has ? ' data-act="photo" role="button" title="Change your photo"' : '') + ' aria-hidden="true">\uD83D\uDCF7</span>' : '') + '</span>';
  };
  // tap a photo to see it full size; your own photo has a Change photo button inside the viewer
  function viewPhoto(el) {
    const mine = el.classList.contains('mine'), im = el.querySelector('img'), src = (mine && myPhoto()) || (im && im.getAttribute('src')) || ''; if (!src || !SAFE_IMG.test(src)) return;
    const old = $('compPhotoView'); if (old) old.remove();
    const v = document.createElement('div'); v.id = 'compPhotoView'; v.className = 'comp-photo-view'; v.setAttribute('role', 'dialog'); v.setAttribute('aria-label', 'Photo');
    v.innerHTML = '<button type="button" class="cpv-x" aria-label="Close">\u00D7</button><img alt="">' + (mine ? '<button type="button" class="button secondary cpv-change">Change photo</button>' : '');
    const vim = v.querySelector('img'); vim.src = src;
    if (mine) vim.addEventListener('load', () => { if (vim.naturalWidth && vim.naturalWidth <= 260 && !v.querySelector('.cpv-note')) { const n = document.createElement('p'); n.className = 'cpv-note'; n.textContent = 'This is an older, small copy that was cropped when it was saved. Tap Change photo and pick the picture again to save the whole thing, sharp.'; v.appendChild(n); } });
    if (!mine && el.dataset.fp === '1' && el.dataset.pid && S.active) {   // others: show the small one at once, then swap in their full photo
      const note = document.createElement('p'); note.className = 'cpv-note'; note.textContent = 'Loading the full photo\u2026'; v.appendChild(note);
      api('/photo?code=' + encodeURIComponent(S.active) + '&id=' + encodeURIComponent(el.dataset.pid)).then(d => { if (!document.body.contains(v)) return; if (d && d.photo && SAFE_IMG.test(d.photo)) { vim.src = d.photo; note.remove(); } else note.textContent = 'This player has not shared a full photo yet.'; }).catch(() => { note.textContent = 'Could not load the full photo.'; });
    } else if (!mine && el.dataset.fp !== '1') {
      const note = document.createElement('p'); note.className = 'cpv-note'; note.textContent = 'This player has not shared a full photo yet.'; v.appendChild(note);
    }
    const close = () => v.remove();
    v.addEventListener('click', e => { if (e.target.closest('.cpv-change')) { close(); pickPhoto(); } else if (!e.target.closest('img')) close(); });
    document.body.appendChild(v);
  }
  const meHtml = () => { const ph = myPhoto(); return '<div class="comp-me">' + avHtml({ nick: S.nick || 'Me', avatar: ph, me: true }) + '<span>' + (ph ? 'Your ITC profile photo shows on the board. Tap it to view it full size, or tap the camera to change it.' : 'Add your photo so your friends can see you on the board.') + '</span></div>'; };
  async function syncAvatar(code, force) {   // keep my photo on the board up to date
    const r = S.rooms[code], ph = myPhoto(); if (!r || !ph) return;
    const t = await thumb(ph); if (!t) return; const h = hash(t);
    if (force || r.av !== h) { try { const d = await api('/avatar', { code, avatar: t }); r.av = h; write(); boards[code] = d.board; fetchedAt[code] = Date.now(); if (code === S.active) draw(); } catch (_) {} }
    const ph2 = hash(ph); if (force || r.ph !== ph2) { const big = await bigPhoto(ph); if (!big) return; try { const d = await api('/photo', { code, photo: big }); r.ph = ph2; write(); if (d.board) { boards[code] = d.board; fetchedAt[code] = Date.now(); if (code === S.active) draw(); } } catch (_) {} }   // the full picture, for when others tap it
  }
  function pickPhoto() {
    let inp = $('compPhotoIn');
    if (!inp) { inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*'; inp.id = 'compPhotoIn'; inp.style.display = 'none'; inp.addEventListener('change', onPhoto); document.body.appendChild(inp); }
    inp.value = ''; inp.click();
  }
  async function onPhoto(e) {
    const f = e.target.files && e.target.files[0]; if (!f) return;
    try {
      const P = window.ITC_PROFILE; if (!P || !P.toSquare) throw new Error('The profile is not ready yet. Try again.');
      const sq = await P.toSquare(f); if (!P.setPhoto(sq)) throw new Error('Could not save the photo on this phone.');
      toast('Photo saved. It now shows on the board and on your ITC profile.'); render();
      Object.keys(S.rooms).forEach(c => syncAvatar(c, true));
    } catch (err) { toast(err.message || 'Could not use that photo.'); }
  }
  const accOptions = (sel) => { const l = accounts(); return l.length ? l.map(a => '<option value="' + esc(a.id) + '"' + (a.id === sel ? ' selected' : '') + '>' + esc(a.id) + ' · ' + (a.type === 'real' ? 'REAL' : 'DEMO') + '</option>').join('') : '<option value="">Log in with Deriv first</option>'; };
  const dayOptions = (sel, min) => [3, 7, 14, 21, 30].filter(d => d > (min || 0)).map(d => '<option value="' + d + '"' + (d === sel ? ' selected' : '') + '>' + d + ' days' + (d === DEFAULT_DAYS ? ' (default)' : d === MAX_DAYS ? ' (max)' : '') + '</option>').join('');

  function boardHtml(b) {
    const me = b.players.find(p => p.me), left = msLeft(b), total = b.days * 864e5, used = Math.min(100, Math.max(0, (1 - left / total) * 100));
    const top = b.players.slice(0, 3), rest = b.players.slice(3), medals = ['🥇', '🥈', '🥉'];
    const order = top.length === 3 ? [top[1], top[0], top[2]] : top;
    const podium = b.players.length >= 2 ? '<div class="comp-podium n' + top.length + '">' + order.map(p => '<div class="comp-pod r' + p.rank + ' ' + pctCls(p.pct) + (p.me ? ' me' : '') + '"><span class="comp-medal">' + medals[p.rank - 1] + '</span>' + avHtml(p) + '<b>' + esc(p.nick) + (p.me ? ' <i>YOU</i>' : '') + '</b><strong class="comp-amt">' + money(p.balance) + '</strong><span class="comp-delta ' + pctCls(p.pct) + '">' + pctText(p.pct) + '</span><small>' + p.wins + 'W · ' + p.losses + 'L</small></div>').join('') + '</div>' : '';
    const row = p => '<div class="comp-row ' + pctCls(p.pct) + (p.me ? ' me' : '') + '"><span class="comp-rank">' + p.rank + '</span>' + avHtml(p, true) + '<span class="comp-who"><b>' + esc(p.nick) + (p.me ? ' <i>YOU</i>' : '') + (p.owner ? ' <em title="Host">★</em>' : '') + '</b><small>' + p.wins + 'W · ' + p.losses + 'L · ' + (p.type === 'real' ? 'Real' : 'Demo') + '</small></span>' + spark(p.history, pctCls(p.pct)) + '<span class="comp-end"><strong class="comp-amt">' + money(p.balance) + '</strong><span class="comp-delta ' + pctCls(p.pct) + '">' + pctText(p.pct) + '</span></span></div>';
    const list = (b.players.length >= 2 ? rest : b.players).map(row).join('');
    const champ = b.ended && top[0] ? '<div class="comp-champ">👑 Winner: <b>' + esc(top[0].nick) + '</b> · ' + money(top[0].balance, b.currency) + '</div>' : '';
    const ext = b.isOwner && !b.ended && b.days < b.maxDays ? '<div class="comp-extend"><span>Extend the competition</span><select id="compExtDays" class="cp-in">' + dayOptions(Math.min(b.maxDays, b.days + 7), b.days) + '</select><button type="button" class="cp-btn" data-act="extend">Extend</button></div>' : '';
    return '<div class="comp-board">' +
      '<div class="comp-bhead"><div><h3>' + esc(b.name) + '</h3><div class="comp-meta"><button type="button" class="comp-code" data-act="copycode" title="Copy invite link">' + esc(b.code) + ' <span>⧉ invite</span></button><span class="comp-left" data-left="' + esc(b.code) + '">' + leftText(left) + '</span></div></div><span class="comp-len">' + b.days + '-day · ' + (b.type === 'real' ? 'Real' : 'Demo') + ' · ' + esc(b.currency || 'USD') + '</span></div>' +
      '<div class="comp-bar"><span data-bar="' + esc(b.code) + '" style="width:' + used.toFixed(1) + '%"></span></div>' + champ +
      (me ? '<div class="comp-you ' + pctCls(me.pct) + '"><span>Your position</span><b>#' + me.rank + ' of ' + b.players.length + '</b><strong>' + money(me.balance) + '</strong></div>' : '') +
      podium + '<div class="comp-list">' + (list || (b.players.length < 2 ? '<div class="muted-text comp-empty">You are the only one here. Share the invite code and let your friends join.</div>' : '')) + '</div>' + ext +
      '<div class="comp-foot"><span class="cp-fine">Ranked by account balance: the highest balance wins. Funding your account moves you up, withdrawing moves you down. Balances are visible to everyone in this competition.</span><button type="button" class="cp-btn cp-danger" data-act="leave">Leave</button></div></div>';
  }
  function render() {
    const mount = $('compMount'); if (!mount) return;
    const codes = Object.keys(S.rooms), act = codes.includes(S.active) ? S.active : (codes[0] || ''); S.active = act;
    const first = accounts()[0] ? accounts()[0].id : '';
    const form = mode === 'new' ? '<div class="comp-form">' + meHtml() + '<input id="compName" class="cp-in" maxlength="40" placeholder="Competition name, e.g. Friday Fighters"><input id="compNick" class="cp-in" maxlength="20" placeholder="Your nickname" value="' + esc(S.nick) + '"><select id="compAcc" class="cp-in">' + accOptions(first) + '</select><select id="compDays" class="cp-in">' + dayOptions(DEFAULT_DAYS) + '</select><button type="button" class="cp-btn comp-go" data-act="docreate">Start competition</button><p class="cp-fine">Runs 7 days by default. Pick up to ' + MAX_DAYS + ' days, and extend later, never beyond ' + MAX_DAYS + '. The highest account balance wins. Everyone joins with the same account type (Demo or Real) and currency as you, and your balance is visible to the players in this competition.</p></div>'
      : mode === 'join' ? '<div class="comp-form">' + meHtml() + '<input id="compCode" class="cp-in" maxlength="6" placeholder="Invite code" autocapitalize="characters" value="' + esc(S.pendingCode || '') + '"><input id="compNick" class="cp-in" maxlength="20" placeholder="Your nickname" value="' + esc(S.nick) + '"><select id="compAcc" class="cp-in">' + accOptions(first) + '</select><button type="button" class="cp-btn comp-go" data-act="dojoin">Join competition</button><p class="cp-fine">Your balance will be visible to the players in this competition. Use the same account type (Demo or Real) as the host.</p></div>' : '';
    const tabs = codes.length > 1 ? '<div class="comp-tabs">' + codes.map(c => '<button type="button" class="comp-tab' + (c === act ? ' on' : '') + '" data-tab="' + esc(c) + '">' + esc((boards[c] && boards[c].name) || c) + '</button>').join('') + '</div>' : '';
    const body = act ? (boards[act] ? boardHtml(boards[act]) : '<div class="muted-text comp-empty">Loading the board…</div>') : '<div class="comp-hero"><div class="comp-trophy">🏆</div><b>Challenge your friends</b><p>Create a competition, share the code and see who grows their account the most. Everyone sees the same live board.</p></div>';
    mount.innerHTML = '<article class="panel comp-card"><div class="comp-top"><div><div class="comp-kicker">TRADING COMPETITION</div><h2>Compete with friends</h2></div><div class="comp-actions"><button type="button" class="cp-btn' + (mode === 'new' ? ' on' : '') + '" data-act="new">+ Create</button><button type="button" class="cp-btn' + (mode === 'join' ? ' on' : '') + '" data-act="join">Join</button></div></div>' + form + tabs + body + '</article>';
  }
  const board = code => boards[code];
  async function refresh(code, silent) {
    try { const d = await api('/board?code=' + code); boards[code] = d.board; fetchedAt[code] = Date.now(); if (code === S.active || !S.active) draw(); }
    catch (e) { if (/not in this competition|No competition/i.test(e.message)) { delete S.rooms[code]; delete boards[code]; if (S.active === code) S.active = ''; write(); draw(); } else if (!silent) toast(e.message); }
  }
  async function push(code) {
    const r = S.rooms[code], a = r && acc(r.loginid); if (!r || !a || !(a.balance > 0)) return refresh(code, true);
    try { const d = await api('/update', { code, balance: a.balance, wins: r.w || 0, losses: r.l || 0 }); boards[code] = d.board; fetchedAt[code] = Date.now(); if (code === S.active) draw(); } catch (_) {}
  }
  const pushAll = () => Object.keys(S.rooms).forEach(push);
  async function submit(kind) {
    if (busy) return; const nick = ($('compNick').value || '').trim(), accId = $('compAcc').value, a = acc(accId);
    if (!nick) return toast('Choose a nickname.'); if (!a || !(a.balance > 0)) return toast('Log in with Deriv and pick an account with a balance above 0.');
    busy = true; const btn = document.querySelector('.comp-go'); if (btn) btn.disabled = true;
    try {
      const photo = await thumb(myPhoto());
      const base = { nick, balance: a.balance, type: a.type, currency: a.currency, avatar: photo };
      const d = kind === 'new' ? await api('/create', { ...base, name: ($('compName').value || '').trim(), days: Number($('compDays').value) || DEFAULT_DAYS }) : await api('/join', { ...base, code: ($('compCode').value || '').trim().toUpperCase() });
      const b = d.board; S.nick = nick; S.rooms[b.code] = { loginid: a.id, type: a.type, w: 0, l: 0, av: photo ? hash(photo) : '' }; S.active = b.code; delete S.pendingCode; boards[b.code] = b; fetchedAt[b.code] = Date.now(); write(); mode = '';
      syncAvatar(b.code, true);
      toast(kind === 'new' ? 'Competition started. Share code ' + b.code + ' with your friends.' : 'You joined ' + b.name + '.'); render();
    } catch (e) { toast(e.message); if (btn) btn.disabled = false; }
    busy = false;
  }
  async function extend() {
    const code = S.active, days = Number(($('compExtDays') || {}).value); if (!code || !days) return;
    try { const d = await api('/extend', { code, days }); boards[code] = d.board; fetchedAt[code] = Date.now(); toast('Competition extended to ' + d.board.days + ' days.'); render(); } catch (e) { toast(e.message); }
  }
  async function leave() {
    const code = S.active; if (!code || !confirm('Leave this competition? Your place on the board is removed.')) return;
    try { await api('/leave', { code }); } catch (e) { toast(e.message); return; }
    delete S.rooms[code]; delete boards[code]; S.active = ''; write(); render(); toast('You left the competition.');
  }
  function invite(code) {
    const link = location.origin + location.pathname + '?comp=' + code, text = 'Join my ITC trading competition. Code: ' + code + ' ' + link;
    if (navigator.share) { navigator.share({ title: 'ITC Trading Competition', text }).catch(() => {}); return; }
    (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(() => toast('Invite copied. Send it to your friends.')).catch(() => toast('Invite code: ' + code));
  }
  function onClick(e) {
    const t = e.target.closest('[data-act],[data-tab]'); if (!t || !$('compMount') || !$('compMount').contains(t)) return;
    if (t.dataset.tab) { S.active = t.dataset.tab; write(); render(); refresh(S.active, true); return; }
    const a = t.dataset.act;
    if (a === 'new' || a === 'join') { mode = mode === a ? '' : a; render(); }
    else if (a === 'docreate') submit('new'); else if (a === 'dojoin') submit('join');
    else if (a === 'photo') pickPhoto();
    else if (a === 'view') viewPhoto(t.closest('.comp-av') || t);
    else if (a === 'extend') extend(); else if (a === 'leave') leave(); else if (a === 'copycode') invite(S.active);
  }
  // wins / losses on the account that joined (own real mirror trades count, other people’s client trades do not)
  window.addEventListener('itc:trade-result', e => {
    const d = e.detail || {}; if (d.who && !/^My real/.test(String(d.who))) return;
    let hit = false;
    Object.keys(S.rooms).forEach(c => { const r = S.rooms[c], b = boards[c]; if (b && b.ended) return; if ((r.type === 'real') !== Boolean(d.real)) return; if (d.won) r.w = (r.w || 0) + 1; else r.l = (r.l || 0) + 1; hit = true; });
    if (hit) { write(); clearTimeout(onClick.t); onClick.t = setTimeout(pushAll, 4000); }
  });
  window.addEventListener('itc:deriv-balance', e => { const d = e.detail || {}; if (d.loginId) liveBal[d.loginId] = Number(d.balance); clearTimeout(onClick.b); onClick.b = setTimeout(pushAll, 20000); });
  ['itc:deriv-accounts', 'itc:oauth-authorized'].forEach(ev => window.addEventListener(ev, () => { const sel = $('compAcc'); if (sel && !sel.value) render(); }));
  const pageOpen = () => { const p = $('page-copytrading'), v = $('cpTabComp'); return p && p.classList.contains('active') && v && !v.hidden && !document.hidden; };
  // Copy Trading | Competition switch (Copy Trading is the default view every time the tab is opened)
  function showTab(which) { const c = $('cpTabCopy'), k = $('cpTabComp'); if (!c || !k) return; c.hidden = which === 'comp'; k.hidden = which !== 'comp'; document.querySelectorAll('.cp-seg-btn').forEach(b => { const on = b.dataset.cpTab === which; b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); }); if (which === 'comp' && S.active) { refresh(S.active, true); syncAvatar(S.active); } }
  function tick() {
    document.querySelectorAll('[data-left]').forEach(el => { const b = boards[el.dataset.left]; if (!b) return; const l = msLeft(b); el.textContent = leftText(l); const bar = document.querySelector('[data-bar="' + el.dataset.left + '"]'); if (bar) bar.style.width = Math.min(100, Math.max(0, (1 - l / (b.days * 864e5)) * 100)).toFixed(1) + '%'; });
  }
  function init() {
    if (!$('compMount')) return;
    $('compMount').addEventListener('click', onClick); render();
    document.querySelectorAll('.cp-seg-btn').forEach(b => b.addEventListener('click', () => showTab(b.dataset.cpTab)));
    document.querySelectorAll('.nav-link[data-page="copytrading"],.workspace-switch[data-page="copytrading"]').forEach(n => n.addEventListener('click', () => showTab(S.pendingCode ? 'comp' : 'copy')));
    const q = new URLSearchParams(location.search).get('comp');
    if (q && /^[A-Za-z0-9]{6}$/.test(q) && !S.rooms[q.toUpperCase()]) { S.pendingCode = q.toUpperCase(); mode = 'join'; const nav = document.querySelector('.nav-link[data-page="copytrading"]'); if (nav) setTimeout(() => { nav.click(); showTab('comp'); }, 400); render(); }
    Object.keys(S.rooms).forEach(c => { refresh(c, true); syncAvatar(c); });
    setInterval(() => { if (pageOpen() && S.active) refresh(S.active, true); }, 45000);
    setInterval(() => { if (!document.hidden) pushAll(); }, 120000);
    setInterval(tick, 30000);
    document.querySelectorAll('[data-page="copytrading"]').forEach(n => n.addEventListener('click', () => setTimeout(() => { if (S.active) refresh(S.active, true); }, 300)));
  }
  window.ITC_COMP = { show: showTab, refresh: () => Object.keys(S.rooms).forEach(c => refresh(c, true)) };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
