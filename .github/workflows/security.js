// ITC security: optional 4-digit app passcode (stored as a salted hash in this browser only) and a Log out switch in Settings.
(() => {
  'use strict';
  const HASH_KEY = 'itc_pass_hash', SALT_KEY = 'itc_pass_salt', FAIL_KEY = 'itc_pass_fail_until';
  const GRACE_MS = 30000;   // coming back to the app after longer than this locks it again
  const $ = id => document.getElementById(id);
  const ls = {
    get: k => { try { return localStorage.getItem(k); } catch (_) { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch (_) {} },
    del: k => { try { localStorage.removeItem(k); } catch (_) {} }
  };
  const toast = msg => { if (window.ITC_APP && window.ITC_APP.showToast) window.ITC_APP.showToast(msg); };
  const enabled = () => Boolean(ls.get(HASH_KEY));

  // ---------- hashing ----------
  async function hash(pin, salt) {
    const data = new TextEncoder().encode(salt + ':' + pin);
    if (window.crypto && crypto.subtle) {
      const buf = await crypto.subtle.digest('SHA-256', data);
      return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
    }
    let h = 5381; for (const b of data) h = ((h << 5) + h + b) >>> 0; return 'x' + h.toString(16);
  }
  const newSalt = () => [...crypto.getRandomValues(new Uint8Array(12))].map(b => b.toString(16).padStart(2, '0')).join('');
  async function savePin(pin) { const salt = newSalt(); ls.set(SALT_KEY, salt); ls.set(HASH_KEY, await hash(pin, salt)); }
  async function checkPin(pin) { return (await hash(pin, ls.get(SALT_KEY) || '')) === ls.get(HASH_KEY); }

  // ---------- one keypad used by the lock screen and by the set-up dialogs ----------
  function buildCard(host, withLogo) {
    host.innerHTML = '<div class="itc-pass-card" role="dialog" aria-modal="true">' + (withLogo ? '<img class="itc-pass-logo" src="imperium-logo.jpg" alt="">' : '') +
      '<h2></h2><p aria-live="polite"></p><div class="itc-dots" aria-hidden="true"><i></i><i></i><i></i><i></i></div>' +
      '<div class="itc-pad">' + [1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => '<button type="button" data-k="' + n + '" aria-label="' + n + '">' + n + '</button>').join('') +
      '<button type="button" class="ghost" data-k="clear" aria-label="Clear">Clear</button><button type="button" data-k="0" aria-label="0">0</button><button type="button" class="ghost" data-k="back" aria-label="Delete">⌫</button></div>' +
      '<div class="itc-pass-extra"></div></div>';
    return { card: host.firstElementChild, title: host.querySelector('h2'), msg: host.querySelector('p'), dots: host.querySelector('.itc-dots'), extra: host.querySelector('.itc-pass-extra') };
  }
  // asks for 4 digits, resolves with the digits (or null if cancelled)
  function askPin(ui, { title, hint, onDigits }) {
    return new Promise(resolve => {
      let pin = '';
      ui.title.textContent = title; ui.msg.textContent = hint || ''; ui.msg.classList.remove('err');
      const paint = () => ui.dots.querySelectorAll('i').forEach((d, i) => d.classList.toggle('on', i < pin.length));
      const done = v => { document.removeEventListener('keydown', onKey, true); ui.card.removeEventListener('click', onClick); resolve(v); };
      const push = async d => {
        if (pin.length >= 4) return; pin += d; paint();
        if (pin.length === 4) { const v = pin; await new Promise(r => setTimeout(r, 120)); const keep = onDigits ? await onDigits(v) : true; if (keep === false) { pin = ''; paint(); return; } done(v); }
      };
      const onClick = ev => {
        const b = ev.target.closest('[data-k]'); if (!b) return; const k = b.dataset.k;
        if (k === 'back') { pin = pin.slice(0, -1); paint(); } else if (k === 'clear') { pin = ''; paint(); } else push(k);
      };
      const onKey = ev => {
        if (/^[0-9]$/.test(ev.key)) { ev.preventDefault(); ev.stopPropagation(); push(ev.key); }
        else if (ev.key === 'Backspace') { ev.preventDefault(); ev.stopPropagation(); pin = pin.slice(0, -1); paint(); }
        else if (ev.key === 'Escape' && ui.cancel) { ev.preventDefault(); ev.stopPropagation(); done(null); }
      };
      ui.card.addEventListener('click', onClick); document.addEventListener('keydown', onKey, true);
      ui.cancelNow = () => done(null); paint();
    });
  }
  const shake = ui => { ui.dots.classList.remove('shake'); void ui.dots.offsetWidth; ui.dots.classList.add('shake'); };
  const error = (ui, text) => { ui.msg.textContent = text; ui.msg.classList.add('err'); shake(ui); };

  // ---------- dialog for set / change / turn off ----------
  const modal = document.createElement('div'); modal.id = 'itcPassModal'; document.body.appendChild(modal);
  async function dialog(run) {
    const ui = buildCard(modal, false); ui.cancel = true;
    const cancel = document.createElement('div'); cancel.className = 'itc-pass-links'; cancel.innerHTML = '<button type="button">Cancel</button>'; cancel.style.justifyContent = 'center';
    ui.extra.appendChild(cancel); cancel.firstElementChild.addEventListener('click', () => ui.cancelNow && ui.cancelNow());
    modal.classList.add('open');
    try { return await run(ui); } finally { modal.classList.remove('open'); modal.innerHTML = ''; }
  }
  async function verifyCurrent(ui, title) {
    let ok = false;
    const pin = await askPin(ui, { title, hint: 'Enter your current passcode', onDigits: async v => { if (await checkPin(v)) { ok = true; return true; } error(ui, 'That is not your passcode. Try again.'); return false; } });
    return pin !== null && ok;
  }
  async function createFlow(ui, title) {
    for (;;) {
      const first = await askPin(ui, { title, hint: 'Choose 4 digits you will remember' }); if (first === null) return false;
      let match = false;
      const second = await askPin(ui, { title: 'Confirm passcode', hint: 'Enter the same 4 digits again', onDigits: v => { if (v === first) { match = true; return true; } error(ui, 'They did not match. Start again.'); return false; } });
      if (second === null) return false; if (match) { await savePin(first); return true; }
    }
  }
  async function turnOn() { const ok = await dialog(ui => createFlow(ui, 'Set passcode')); if (ok) toast('Passcode is on. ITC will ask for it when you open the app.'); refresh(); return ok; }
  async function turnOff() {
    const ok = await dialog(async ui => verifyCurrent(ui, 'Turn off passcode'));
    if (ok) { ls.del(HASH_KEY); ls.del(SALT_KEY); ls.del(FAIL_KEY); toast('Passcode is off.'); }
    refresh(); return ok;
  }
  async function change() {
    const ok = await dialog(async ui => (await verifyCurrent(ui, 'Change passcode')) && createFlow(ui, 'New passcode'));
    if (ok) toast('Your passcode was changed.');
    return ok;
  }

  // ---------- lock screen ----------
  const lock = document.createElement('div'); lock.id = 'itcLock'; document.body.appendChild(lock);
  let locking = false, hiddenAt = 0;
  async function showLock() {
    if (locking || !enabled()) { document.documentElement.classList.remove('itc-locked'); return; }
    locking = true; document.documentElement.classList.add('itc-locked');
    const ui = buildCard(lock, true); lock.classList.add('open');
    const links = document.createElement('div'); links.className = 'itc-pass-links'; links.style.justifyContent = 'center';
    links.innerHTML = '<button type="button" id="itcForgot">Forgot passcode?</button>'; ui.extra.appendChild(links);
    links.firstElementChild.addEventListener('click', forgot);
    for (;;) {
      const until = Number(ls.get(FAIL_KEY) || 0);
      if (until > Date.now()) { await waitOut(ui, until); continue; }
      let ok = false, misses = Number(sessionStorage.getItem('itc_pass_miss') || 0);
      const pin = await askPin(ui, { title: 'Welcome back', hint: 'Enter your 4-digit passcode', onDigits: async v => {
        if (await checkPin(v)) { ok = true; return true; }
        misses++; try { sessionStorage.setItem('itc_pass_miss', String(misses)); } catch (_) {}
        if (misses >= 5) { ls.set(FAIL_KEY, String(Date.now() + 30000)); try { sessionStorage.setItem('itc_pass_miss', '0'); } catch (_) {} error(ui, 'Too many tries.'); return true; }
        error(ui, 'Wrong passcode. ' + (5 - misses) + (5 - misses === 1 ? ' try left.' : ' tries left.')); return false;
      } });
      if (!enabled()) break;   // removed through "Forgot passcode"
      if (pin !== null && ok) { try { sessionStorage.setItem('itc_pass_miss', '0'); } catch (_) {} break; }
    }
    lock.classList.remove('open'); lock.innerHTML = ''; document.documentElement.classList.remove('itc-locked'); locking = false;
  }
  async function waitOut(ui, until) {
    ui.title.textContent = 'Please wait'; ui.dots.querySelectorAll('i').forEach(d => d.classList.remove('on'));
    ui.card.querySelectorAll('.itc-pad button').forEach(b => { b.disabled = true; });
    while (Date.now() < until) { ui.msg.classList.add('err'); ui.msg.textContent = 'Too many wrong tries. Try again in ' + Math.ceil((until - Date.now()) / 1000) + 's.'; await new Promise(r => setTimeout(r, 500)); }
    ui.card.querySelectorAll('.itc-pad button').forEach(b => { b.disabled = false; }); ls.del(FAIL_KEY);
  }
  function forgot() {
    if (!window.confirm('If you forgot your passcode, ITC will log you out on this device and remove the passcode. You can log in with Deriv and set a new one afterwards. Continue?')) return;
    ls.del(HASH_KEY); ls.del(SALT_KEY); ls.del(FAIL_KEY);
    logout(true);
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { hiddenAt = Date.now(); return; }
    if (enabled() && hiddenAt && Date.now() - hiddenAt > GRACE_MS) showLock();
  });
  window.addEventListener('pageshow', e => { if (e.persisted && enabled()) showLock(); });

  // ---------- log out (forget this device) ----------
  function loggedIn() { return document.body.classList.contains('itc-account-authorized') || Boolean(window.ITC_DERIV_ACCOUNT && window.ITC_DERIV_ACCOUNT.getStatus().authorized) || Boolean(ls.get('itc_deriv_access_token')); }
  function logout(silent) {
    try { if (window.ITC_DERIV_ACCOUNT) window.ITC_DERIV_ACCOUNT.disconnect(true); } catch (_) {}
    try {
      for (const k of Object.keys(localStorage)) if (/^itc_(deriv|oauth|auto_login)/i.test(k)) localStorage.removeItem(k);
      sessionStorage.clear();
    } catch (_) {}
    ls.set('itc_force_login', '1');   // the next Login asks Deriv for the details again instead of reusing the old session
    if (!silent) toast('You are logged out. ITC has forgotten this login.');
    setTimeout(() => window.location.reload(), silent ? 100 : 900);
  }

  // ---------- Settings page + side menu wiring ----------
  const navBtn = $('passcodeNav'), passSwitch = $('passcodeToggle'), passChange = $('passcodeChange'), outSwitch = $('logoutToggle'), outNote = $('logoutNote');
  function refresh() {
    const on = enabled();
    if (passSwitch) passSwitch.checked = on;
    if (passChange) passChange.hidden = !on;
    if (navBtn) { navBtn.setAttribute('aria-pressed', String(on)); navBtn.lastChild.textContent = on ? ' Passcode: On' : ' Set passcode'; }
    const li = loggedIn();
    if (outSwitch) { outSwitch.checked = false; outSwitch.disabled = !li; }
    if (outNote) outNote.textContent = li ? '' : 'Not logged in';
  }
  if (passSwitch) passSwitch.addEventListener('change', async () => { const want = passSwitch.checked; passSwitch.checked = !want; if (want) await turnOn(); else await turnOff(); refresh(); });
  if (passChange) passChange.addEventListener('click', change);
  if (navBtn) navBtn.addEventListener('click', async () => {
    if (!enabled()) { await turnOn(); return; }
    if (window.ITC_APP && window.ITC_APP.navigate) window.ITC_APP.navigate('settings');
    setTimeout(() => { const p = $('securityPanel'); if (p) p.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 200);
  });
  if (outSwitch) outSwitch.addEventListener('change', () => { if (outSwitch.checked) { if (!loggedIn()) { outSwitch.checked = false; return; } logout(false); } });
  window.addEventListener('itc:oauth-authorized', refresh); window.addEventListener('itc:deriv-disconnected', refresh); window.addEventListener('itc:page-shown', refresh);
  new MutationObserver(refresh).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  window.ITC_SECURITY = { enabled, logout: () => logout(false) };
  refresh(); showLock();
})();
