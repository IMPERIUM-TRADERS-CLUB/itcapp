// "Share my win": a branded picture of a take-profit result, made on the phone and handed to the share sheet (WhatsApp, Telegram...).
// It only appears for wins, always says whether the account was Demo or Real when that is known, and always carries a risk reminder.
(() => {
  'use strict';
  const W = 1080, H = 1350;
  const logo = new Image(); let logoOk = false; logo.onload = () => { logoOk = true; }; logo.src = 'icons/itc-512.png';
  const rr = (c, x, y, w, h, r) => { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); };
  function accountKind() {
    try {
      const A = window.ITC_DERIV_ACCOUNT, a = A && A.getStatus().account; if (!a) return '';
      const t = String(a.account_type || '').toLowerCase(), id = String(a.loginid || '');
      if (/demo|virtual/.test(t) || /^VR/i.test(id)) return 'DEMO ACCOUNT';
      if (/real/.test(t) || /^CR/i.test(id)) return 'REAL ACCOUNT';
    } catch (_) {}
    return '';
  }
  function draw(d) {
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d');
    const bg = c.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#0a0e0f'); bg.addColorStop(1, '#1c1506'); c.fillStyle = bg; c.fillRect(0, 0, W, H);
    const glow = c.createRadialGradient(W / 2, 640, 40, W / 2, 640, 620); glow.addColorStop(0, 'rgba(34,211,107,.28)'); glow.addColorStop(1, 'rgba(34,211,107,0)'); c.fillStyle = glow; c.fillRect(0, 0, W, H);
    c.strokeStyle = '#d4a82b'; c.lineWidth = 6; rr(c, 36, 36, W - 72, H - 72, 44); c.stroke();
    c.textAlign = 'center'; c.textBaseline = 'alphabetic';
    if (logoOk) { c.save(); rr(c, W / 2 - 90, 100, 180, 180, 40); c.clip(); c.drawImage(logo, W / 2 - 90, 100, 180, 180); c.restore(); }
    c.fillStyle = '#f1d99a'; c.font = '700 40px system-ui, -apple-system, Segoe UI, Roboto, sans-serif'; c.fillText('IMPERIUM TRADERS CLUB', W / 2, 360);
    c.fillStyle = '#9aa6ab'; c.font = '600 34px system-ui, -apple-system, Segoe UI, Roboto, sans-serif'; c.fillText(d.title.toUpperCase(), W / 2, 470);
    c.fillStyle = '#22d36b'; c.font = '800 168px system-ui, -apple-system, Segoe UI, Roboto, sans-serif'; c.fillText('+' + d.amount, W / 2, 680);
    c.fillStyle = '#c4ccd0'; c.font = '700 54px system-ui, -apple-system, Segoe UI, Roboto, sans-serif'; c.fillText(d.currency, W / 2, 760);
    let y = 860;
    if (d.kind) { c.font = '700 36px system-ui, -apple-system, Segoe UI, Roboto, sans-serif'; const w = c.measureText(d.kind).width + 80; c.fillStyle = d.kind.startsWith('DEMO') ? 'rgba(122,167,255,.18)' : 'rgba(212,168,43,.2)'; rr(c, W / 2 - w / 2, y - 48, w, 72, 36); c.fill(); c.fillStyle = d.kind.startsWith('DEMO') ? '#9bbcff' : '#f1d99a'; c.fillText(d.kind, W / 2, y); y += 100; }
    c.fillStyle = '#e8edef'; c.font = '600 44px system-ui, -apple-system, Segoe UI, Roboto, sans-serif'; if (d.bot) { c.fillText(d.bot, W / 2, y); y += 70; }
    c.fillStyle = '#9aa6ab'; c.font = '500 36px system-ui, -apple-system, Segoe UI, Roboto, sans-serif'; c.fillText(d.date, W / 2, y);
    c.fillStyle = '#d4a82b'; c.font = '700 38px system-ui, -apple-system, Segoe UI, Roboto, sans-serif'; c.fillText(d.site, W / 2, 1170);
    c.fillStyle = '#7d878c'; c.font = '500 28px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
    c.fillText('Trading involves risk. Past results do not guarantee future results.', W / 2, 1230); c.fillText('Only trade money you can afford to lose.', W / 2, 1270);
    return cv;
  }
  function preview(blob, name) {
    const url = URL.createObjectURL(blob), back = document.createElement('div'); back.className = 'itc-pop-back'; back.style.zIndex = 100001;
    back.innerHTML = '<div class="itc-pop itc-msg" style="max-width:420px"><img alt="Your win card" src="' + url + '" style="width:100%;border-radius:12px;display:block;margin-bottom:12px"><a class="itc-pop-ok" style="display:block;text-decoration:none;text-align:center;margin-bottom:8px" download="' + name + '" href="' + url + '">Save picture</a><button type="button" class="itc-pop-share itc-close">Close</button></div>';
    back.addEventListener('click', e => { if (e.target === back || e.target.classList.contains('itc-close')) { back.remove(); URL.revokeObjectURL(url); } });
    document.body.appendChild(back);
  }
  async function card(info) {
    const A = window.ITC_DERIV_ACCOUNT, acc = A && A.getStatus().account, cur = (acc && acc.currency) || info.currency || 'USD';
    const d = { title: info.title || 'Take profit reached', amount: Math.abs(Number(info.profit) || 0).toFixed(2), currency: cur, kind: accountKind(), bot: String(info.bot || '').replace(/[<>&]/g, '').slice(0, 40),
      date: new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }), site: location.host + location.pathname.replace(/\/index\.html$/, '').replace(/\/$/, '') };
    if (!logoOk) await new Promise(r => setTimeout(r, 250));
    const cv = draw(d), blob = await new Promise(r => cv.toBlob(r, 'image/png')); if (!blob) return;
    const file = new File([blob], 'itc-win.png', { type: 'image/png' }), url = location.origin + location.pathname;
    try {
      if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: 'My ITC result', text: 'Take profit reached on Imperium Traders Club \uD83C\uDF89 ' + url }); return; }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    preview(blob, 'itc-win.png');
  }
  window.ITC_SHARE = { card, draw };
})();
