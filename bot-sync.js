// The Bot Builder's digit and contract are followed by the Analysis Tool and the floating window.
(function () {
  'use strict';
  let last = '';
  const SIDE = { OVER: ['overunder', 'over'], UNDER: ['overunder', 'under'], EVEN: ['evenodd', 'even'], ODD: ['evenodd', 'odd'], MATCH: ['matchesdiffers', 'matches'], DIFFER: ['matchesdiffers', 'differs'] };
  function tick() {
    let s = null; try { s = window.ITC_CANVAS_SPEC && window.ITC_CANVAS_SPEC(); } catch (_) {}
    const md = window.ITC_MARKET_DATA; if (!s || s.error || !md || !md.setAnalysis) return;
    const pick = SIDE[s.side]; if (!pick) return;
    if (waiting !== null) { const n = waiting; waiting = null; window.dispatchEvent(new CustomEvent('itc:window-digit', { detail: n })); return; }
    const barrier = Number.isInteger(s.barrier) ? s.barrier : null, key = pick.join() + '|' + barrier;
    if (key === last) return; last = key;   // only when you change it on the bot
    md.setAnalysis({ mode: pick[0], side: pick[1], threshold: barrier, silent: true });   // silent: it is not written back to your blocks
    if (barrier !== null) set(barrier);
  }
  // the chosen digit is marked on the Digit Circles and in the floating window
  function mark(n) {
    const p = document.getElementById('liveDigitPanel'); if (p) { if (Number.isInteger(n)) p.dataset.pick = String(n); else delete p.dataset.pick; }
    document.querySelectorAll('.itc-dwin').forEach(w => { const s = w.querySelector('.dw-pick'), c = w.querySelector('.dw-circles'); if (s && c && c.dataset.pick !== s.value) c.dataset.pick = s.value; });
  }
  let digit = null, waiting = null;   // waiting: a digit tapped before the bot's blocks were ready
  const set = n => { digit = n; window.ITC_BOT_DIGIT = n; window.dispatchEvent(new CustomEvent('itc:bot-digit', { detail: n })); mark(n); };
  // picked on the Analysis Tool
  window.addEventListener('itc:analysis-choice', e => { const d = e.detail || {}; if (d.mode !== 'evenodd' && Number.isInteger(d.barrier)) set(d.barrier); });
  // picked in the floating window: it goes to the bot and the Digit Circles as well
  window.addEventListener('itc:window-digit', e => {
    let s = null; try { s = window.ITC_CANVAS_SPEC && window.ITC_CANVAS_SPEC(); } catch (_) {}
    const pick = s && !s.error && SIDE[s.side], n = e.detail;
    if (pick && pick[0] !== 'evenodd') { window.ITC_MARKET_DATA.setAnalysis({ mode: pick[0], side: pick[1], threshold: n, silent: true }); window.dispatchEvent(new CustomEvent('itc:analysis-choice', { detail: { mode: pick[0], side: pick[1], barrier: n } })); }
    else { set(n); if (!s || s.error) waiting = n; }
  });
  setInterval(() => mark(digit), 500);
  // tap a digit on the Digit Circles or in the Bot window: it is typed into the bot
  document.addEventListener('click', e => {
    const c = e.target.closest && e.target.closest('#liveDigitPanel > .live-digit, #itcDigitWin .dw-circles > li'); if (!c) return;
    const n = [...c.parentElement.children].indexOf(c); if (n < 0 || n > 9) return;
    const s2 = document.querySelector('#itcDigitWin .dw-pick'); if (s2) s2.value = String(n);
    window.dispatchEvent(new CustomEvent('itc:window-digit', { detail: n })); if (window.ITC_DIGIT_PAINT) window.ITC_DIGIT_PAINT();
  });
  // tap a side under the bars in the Bot window: the bot takes that contract
  window.addEventListener('itc:window-side', e => {
    const [mode, side] = e.detail, pick = document.querySelector('#itcDigitWin .dw-pick'), barrier = pick ? Number(pick.value) : digit;
    window.ITC_MARKET_DATA.setAnalysis({ mode, side, threshold: mode === 'evenodd' ? null : barrier, silent: true });
    window.dispatchEvent(new CustomEvent('itc:analysis-choice', { detail: { mode, side, barrier: mode === 'evenodd' ? null : barrier } }));
  });
  setInterval(tick, 300);
})();
