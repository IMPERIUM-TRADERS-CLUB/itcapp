// The Bot Builder's digit and contract are followed by the Analysis Tool and the floating window.
(function () {
  'use strict';
  let last = '';
  const SIDE = { OVER: ['overunder', 'over'], UNDER: ['overunder', 'under'], EVEN: ['evenodd', 'even'], ODD: ['evenodd', 'odd'], MATCH: ['matchesdiffers', 'matches'], DIFFER: ['matchesdiffers', 'differs'] };
  function tick() {
    let s = null; try { s = window.ITC_CANVAS_SPEC && window.ITC_CANVAS_SPEC(); } catch (_) {}
    const md = window.ITC_MARKET_DATA; if (!s || s.error || !md || !md.setAnalysis) return;
    const pick = SIDE[s.side]; if (!pick) return;
    const barrier = Number.isInteger(s.barrier) ? s.barrier : null, key = pick.join() + '|' + barrier;
    if (key === last) return; last = key;   // only when you change it on the bot
    md.setAnalysis({ mode: pick[0], side: pick[1], threshold: barrier, silent: true });   // silent: it is not written back to your blocks
    window.ITC_BOT_DIGIT = barrier;
    window.dispatchEvent(new CustomEvent('itc:bot-digit', { detail: barrier }));
  }
  setInterval(tick, 300);
})();
