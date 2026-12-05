// ITC scan radar: the circling green sweep shown while any AI is scanning the markets (ITC AI, Pro AI).
// It is built once and then only its words and bar are updated, so the sweep never restarts or jumps.
(function () {
  'use strict';
  const STAGE = '<div class="scan-stage" data-radar><div class="scan-radar" aria-hidden="true"><i class="rg r1"></i><i class="rg r2"></i><i class="rg r3"></i><i class="rsweep"></i><i class="rdot"></i></div>'
    + '<div class="scan-info"><small data-r="kick"></small><strong data-r="name"></strong><div class="scan-bar" data-r="track"><i data-r="bar"></i></div><span data-r="sub"></span></div></div>';
  const q = (el, k) => el.querySelector('[data-r="' + k + '"]');
  function show(el) { if (el && !el.querySelector(':scope > [data-radar]')) el.innerHTML = STAGE; return el; }
  // opts: kick (small caps line), name (market being looked at), sub (small line under the bar), pct (0-100, or null for a moving bar)
  function set(el, o) {
    if (!el) return; show(el); o = o || {};
    const kick = q(el, 'kick'), name = q(el, 'name'), sub = q(el, 'sub'), bar = q(el, 'bar'), track = q(el, 'track');
    if (kick && o.kick !== undefined && kick.textContent !== o.kick) kick.textContent = o.kick;
    if (name && o.name !== undefined && name.textContent !== o.name) { name.textContent = o.name; name.style.animation = 'none'; void name.offsetWidth; name.style.animation = ''; }
    if (sub && o.sub !== undefined && sub.textContent !== o.sub) sub.textContent = o.sub;
    if (track && bar) { const moving = !(Number.isFinite(o.pct)); track.classList.toggle('ind', moving); bar.style.width = moving ? '' : Math.max(2, Math.min(100, o.pct)).toFixed(1) + '%'; }
  }
  // a gold blip pops up on the radar (a market that looks good was found)
  function blip(el) {
    const r = el && el.querySelector('.scan-radar'); if (!r) return;
    const n = r.querySelectorAll('.blip').length, ang = ((n * 137.5 + 40) % 360) * Math.PI / 180, rad = 22 + ((n * 29) % 24), p = document.createElement('b');
    p.className = 'blip'; p.style.left = (50 + Math.cos(ang) * rad).toFixed(1) + '%'; p.style.top = (50 + Math.sin(ang) * rad).toFixed(1) + '%';
    if (n >= 6) r.querySelector('.blip')?.remove(); r.appendChild(p);
  }
  window.ITC_RADAR = { show, set, blip };
})();
