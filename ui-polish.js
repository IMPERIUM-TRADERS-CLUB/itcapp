// UI polish: Deposit / Withdraw button alternates, Aria's pictures change with varied transitions, and the two round helpers never sit on top of each other.
(function () {
  'use strict';
  const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  // 1) Deposit <-> Withdraw every 45 seconds (same link: both are done on the same page)
  (function () {
    const words = ['Deposit', 'Withdraw']; let i = 0;
    setInterval(() => {
      const b = document.querySelector('.deposit-button'); if (!b) return;
      i = (i + 1) % words.length;
      const swap = () => { b.textContent = words[i]; b.setAttribute('title', words[i] + ' (Deposit or withdraw)'); };
      if (reduce || !b.animate) { swap(); return; }
      const out = b.animate([{ opacity: 1, transform: 'translateY(0)' }, { opacity: 0, transform: 'translateY(-6px)' }], { duration: 220, easing: 'ease-in', fill: 'forwards' });
      out.onfinish = () => { swap(); const back = b.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'translateY(0)' }], { duration: 260, easing: 'ease-out' }); back.onfinish = () => { out.cancel(); }; };
    }, 45000);
  })();

  // 2) Keep the two round helpers apart (about one inch). Only while the ITC AI button has not been dragged by you.
  (function () {
    const KEY = 'itc_ai_launcher_pos'; let timer = null;
    function arrange() {
      const a = document.getElementById('ariaLauncher'), c = document.getElementById('circleAILauncher'); if (!a || !c) return;
      try { if (localStorage.getItem(KEY)) return; } catch (_) {}   // you moved it yourself: respect that spot
      const ar = a.getBoundingClientRect(); if (!ar.width || getComputedStyle(c).display === 'none') return;
      const gap = window.innerWidth >= 900 ? 96 : 28;   // 96px is one inch on a screen; closer on phones
      const w = c.offsetWidth || 46, h = c.offsetHeight || 46;
      let left = ar.left + (ar.width - w) / 2, top = ar.top - gap - h;
      if (top < 4) top = 4;
      left = Math.max(4, Math.min(left, window.innerWidth - w - 4));
      c.style.setProperty('left', left + 'px', 'important'); c.style.setProperty('top', top + 'px', 'important');
      c.style.setProperty('right', 'auto', 'important'); c.style.setProperty('bottom', 'auto', 'important');
    }
    const later = () => { clearTimeout(timer); timer = setTimeout(arrange, 120); };
    window.addEventListener('resize', later); window.addEventListener('load', later);
    [200, 800, 2000, 4000].forEach(ms => setTimeout(arrange, ms));
    try { new MutationObserver(later).observe(document.body, { attributes: true, attributeFilter: ['class'] }); } catch (_) {}
  })();

  // 3) The Aria button and the ITC AI button can never sit on top of each other: if one is dragged onto the other it slides to the nearest free spot beside it.
  (function () {
    const GAP = 10; let hooked = false;
    function apart(mover, other) {
      if (!mover || !other || getComputedStyle(mover).display === 'none' || getComputedStyle(other).display === 'none') return;
      const m = mover.getBoundingClientRect(), o = other.getBoundingClientRect(); if (!m.width || !o.width) return;
      const ox = Math.min(m.right, o.right) - Math.max(m.left, o.left) + GAP, oy = Math.min(m.bottom, o.bottom) - Math.max(m.top, o.top) + GAP;
      if (ox <= 0 || oy <= 0) return;   // already apart
      const W = window.innerWidth, H = window.innerHeight;
      const cand = [[o.left - m.width - GAP, m.top], [o.right + GAP, m.top], [m.left, o.top - m.height - GAP], [m.left, o.bottom + GAP]]
        .map(([l, t]) => [l, t, Math.hypot(l - m.left, t - m.top)]).filter(([l, t]) => l >= 4 && t >= 4 && l <= W - m.width - 4 && t <= H - m.height - 4).sort((a, b) => a[2] - b[2]);
      let l, t;
      if (cand.length) { l = cand[0][0]; t = cand[0][1]; }
      else { l = Math.max(4, Math.min(W - m.width - 4, m.left)); t = Math.max(4, Math.min(H - m.height - 4, o.top - m.height - GAP < 4 ? o.bottom + GAP : o.top - m.height - GAP)); }
      mover.style.setProperty('left', l + 'px', 'important'); mover.style.setProperty('top', t + 'px', 'important');
      mover.style.setProperty('right', 'auto', 'important'); mover.style.setProperty('bottom', 'auto', 'important');
    }
    function hook() {
      if (hooked) return; const a = document.getElementById('ariaLauncher'), c = document.getElementById('circleAILauncher'); if (!a || !c) return; hooked = true;
      ['pointermove', 'pointerup'].forEach(ev => { a.addEventListener(ev, () => apart(a, c)); c.addEventListener(ev, () => apart(c, a)); });   // added after their own drag code, so it runs after each move
      const fix = () => { apart(c, a); };
      window.addEventListener('resize', () => setTimeout(fix, 150));
    }
    [300, 1000, 2500, 5000].forEach(ms => setTimeout(hook, ms)); window.addEventListener('load', hook);
  })();
})();
