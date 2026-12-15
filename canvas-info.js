// Bot Builder canvas: "Strategy card" under the bot name. Shows, in plain words, what the loaded bot will do when you press Run,
// the numbers it will really trade (the Trade parameters), the worst-case losing streak, and anything that would stop it from starting.
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const money = n => (Math.round(n * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  const mname = s => { s = String(s || ''); let m;
    if ((m = s.match(/^1HZ(\d+)V$/))) return 'Volatility ' + m[1] + ' (1s)'; if ((m = s.match(/^R_(\d+)$/))) return 'Volatility ' + m[1];
    if ((m = s.match(/^JD(\d+)$/))) return 'Jump ' + m[1]; if ((m = s.match(/^BOOM(\d+)N?$/))) return 'Boom ' + m[1]; if ((m = s.match(/^CRASH(\d+)N?$/))) return 'Crash ' + m[1];
    if ((m = s.match(/^stpRNG(\d*)$/))) return 'Step ' + (m[1] || ''); return s || 'market'; };
  const SIDE = { OVER: 'Over', UNDER: 'Under', EVEN: 'Even', ODD: 'Odd', MATCH: 'Matches', DIFFER: 'Differs', RISE: 'Rise', FALL: 'Fall', RUNHIGH: 'Only Ups', RUNLOW: 'Only Downs' };

  // How many losses in a row until the stop loss is hit, with the stake doubling (or x multiplier) after every loss and never shrinking.
  function ladder(stake, mult, sl) {
    if (!(stake > 0) || !(sl > 0)) return null;
    const stakes = []; let lost = 0, s = stake;
    for (let i = 0; i < 40; i++) { stakes.push(s); lost += s; if (lost >= sl) return { n: i + 1, stakes, lost, last: s }; s = Math.round(s * (mult > 1 ? mult : 1) * 100) / 100; }
    return { n: stakes.length, stakes, lost, last: s, capped: true };
  }

  function botInfo() {
    const name = ($('dbotBotName') || {}).textContent || '';
    const list = window.ITC_BOT_LIST || [], R = window.ITC_RUNNER;
    const b = list.find(x => x.name === name);
    return { name, b, spec: b && R && R.specs ? R.specs[b.id] : null };
  }
  function num(id) { const el = $(id); if (!el || el.value === '') return NaN; return Number(el.value); }

  function build() {
    const { name, b, spec } = botInfo();
    const stake = num('stakeInput'), tp = num('takeProfitInput'), sl = num('stopLossInput'), mult = num('multiplierInput');
    const mart = $('martingaleToggle') ? $('martingaleToggle').checked : true, lossLimit = num('maxRunsInput');
    let cs = null; try { cs = window.ITC_CANVAS_SPEC ? window.ITC_CANVAS_SPEC() : null; } catch (_) {}
    const sideTxt = cs && !cs.error ? (SIDE[cs.side] || cs.side) + (cs.barrier !== undefined && cs.contract !== 'evenodd' ? ' ' + cs.barrier : '') : (spec ? (SIDE[spec.side] || spec.side) : '—');
    const sym = cs && !cs.error ? mname(cs.symbol) : '';
    let acct = ''; try { const a = window.ITC_DERIV_ACCOUNT.getStatus().account; if (a) acct = a.account_type === 'real' ? 'REAL' : 'DEMO'; } catch (_) {}
    const speed = (window.ITC_SPEED && window.ITC_SPEED()) === 'slow' ? 'slow' : 'fast';
    const m = mart ? (mult > 1 ? mult : 2) : 1, L = ladder(stake, m, sl);

    const chips = [];
    chips.push('<b>' + esc(sideTxt) + '</b>');
    if (sym) chips.push(esc(sym));
    if (Number.isFinite(stake)) chips.push('Stake ' + money(stake));
    chips.push('TP ' + (tp > 0 ? money(tp) : 'off'));
    chips.push('SL ' + (sl > 0 ? money(sl) : 'off'));
    chips.push(mart ? 'Martingale ×' + m : 'Martingale off');
    if (acct) chips.push('<span class="ci-acct ' + (acct === 'REAL' ? 'real' : 'demo') + '">' + acct + '</span>');

    const rows = [];
    rows.push(['What it does', esc(b ? b.description : (name && name !== 'Untitled bot' ? 'Your own strategy. Run trades what the blocks and the Trade parameters show.' : 'Load a bot from Free Bots, or build one with the blocks. Run trades what the blocks and the Trade parameters show.'))]);
    if (spec) {
      if (spec.cycle) rows.push(['Pattern', esc(spec.cycle.seq.map(c => (SIDE[c.side] || c.side) + (c.barrier !== undefined ? ' ' + c.barrier : '')).join(' → ') + ', ' + (Array.isArray(spec.cycle.perSide) ? spec.cycle.perSide.join(' or ') : spec.cycle.perSide) + ' trades on each side')]);
      if (spec.entry && spec.entry.kind === 'digit') rows.push(['Entry', 'Waits once for digit <b>' + spec.entry.digit + '</b>, then trades every tick.']);
      if (spec.entry && spec.entry.kind === 'streak') rows.push(['Entry', 'Waits for ' + spec.entry.count + ' ' + spec.entry.test + ' digits' + (spec.entry.then ? ' then an ' + spec.entry.then + ' digit' : '') + '.']);
      if (spec.recovery) rows.push(['After a loss', Array.isArray(spec.recovery.alternate) ? 'Recovers on Even, Odd, Even… until one wins, then returns to the pattern.' : 'Recovery ' + (SIDE[spec.recovery.side || spec.side] || '') + ' <b>' + spec.recovery.barrier + '</b>' + (spec.recoveryEntry ? ' (waits for ' + spec.recoveryEntry.count + ' digits ' + spec.recoveryEntry.test + ' ' + spec.recoveryEntry.threshold + ' first)' : ', then back to the normal digit after a win.')]);
    }
    if (L) {
      const sh = L.stakes.slice(0, 7).map(money).join(' → ') + (L.stakes.length > 7 ? ' …' : '');
      rows.push(['Worst streak', L.capped ? 'More than ' + L.n + ' losses in a row would be needed to hit your stop loss.' : 'Stop loss is hit after <b>' + L.n + ' loss' + (L.n > 1 ? 'es' : '') + ' in a row</b> (stakes ' + sh + '). The last stake never shrinks, so one win can still recover. Money lost in that streak: <b>' + money(L.lost) + '</b>.']);
    }
    rows.push(['Limits', 'Consecutive-loss limit: ' + (lossLimit > 0 ? '<b>' + lossLimit + '</b> in a row' : 'off') + '. Take profit ' + (tp > 0 ? money(tp) : 'off') + ', stop loss ' + (sl > 0 ? money(sl) : 'off') + '.']);
    rows.push(['Speed', speed === 'fast' ? 'Fast: the next trade goes in the moment the last one finishes.' : 'Slow: waits one tick between trades.']);

    const warn = [];
    if (cs && cs.error) warn.push('Not ready to run: ' + esc(cs.error));
    if (!(sl > 0)) warn.push('No stop loss is set, so the bot only stops when you press Stop.');
    if (!(tp > 0)) warn.push('No take profit is set.');
    if (Number.isFinite(stake) && stake < 0.35) warn.push('Stake is below the 0.35 minimum.');
    if (mart && L && L.n <= 2) warn.push('With this stake, multiplier and stop loss the bot stops after only ' + L.n + ' loss' + (L.n > 1 ? 'es' : '') + '. Raise the stop loss or lower the stake if that is too tight.');
    if (acct === 'REAL') warn.push('Run trades on your REAL account.');
    return { chips, rows, warn };
  }

  let last = '';
  function paint() {
    const host = $('ciCard'); if (!host || !host.offsetParent) return;
    let d; try { d = build(); } catch (_) { return; }
    const html = '<summary><span class="ci-chips">' + d.chips.join('<i>·</i>') + '</span><span class="ci-more">Details</span></summary>' +
      (d.warn.length ? '<div class="ci-warn">' + d.warn.map(w => '<p>⚠ ' + w + '</p>').join('') + '</div>' : '') +
      '<dl>' + d.rows.map(r => '<dt>' + r[0] + '</dt><dd>' + r[1] + '</dd>').join('') + '</dl>';
    if (html === last) return; last = html;
    const open = host.open; host.innerHTML = html; host.open = open;
  }

  function mount() {
    const bar = document.querySelector('.dbot-namebar'); if (!bar || $('ciCard')) return;
    const st = document.createElement('style');
    st.textContent = '.ci-card{margin:6px 10px 0;border:1px solid rgba(127,127,127,.3);border-radius:10px;background:rgba(127,127,127,.08);font-size:12.5px;line-height:1.4}' +
      '.ci-card summary{display:flex;align-items:center;gap:8px;padding:7px 10px;cursor:pointer;list-style:none}.ci-card summary::-webkit-details-marker{display:none}' +
      '.ci-chips{flex:1;display:flex;flex-wrap:wrap;gap:2px 6px;align-items:center}.ci-chips i{opacity:.45;font-style:normal}' +
      '.ci-more{opacity:.7;font-size:11.5px;white-space:nowrap}.ci-card[open] .ci-more::after{content:" ▴"}.ci-card:not([open]) .ci-more::after{content:" ▾"}' +
      '.ci-acct{padding:0 6px;border-radius:6px;font-weight:700;font-size:11px}.ci-acct.demo{background:rgba(60,160,255,.2)}.ci-acct.real{background:rgba(255,80,80,.25)}' +
      '.ci-warn{padding:0 10px 4px}.ci-warn p{margin:3px 0;color:#d98a00}' +
      '.ci-card dl{display:grid;grid-template-columns:auto 1fr;gap:4px 10px;margin:0;padding:2px 10px 9px}.ci-card dt{opacity:.65;white-space:nowrap}.ci-card dd{margin:0}';
    document.head.appendChild(st);
    const d = document.createElement('details'); d.id = 'ciCard'; d.className = 'ci-card'; bar.insertAdjacentElement('afterend', d);
    paint();
    ['input', 'change', 'click'].forEach(ev => document.addEventListener(ev, () => setTimeout(paint, 120), true));
    document.addEventListener('itc:bot-loaded', () => setTimeout(paint, 400));
    setInterval(paint, 1500);
  }
  window.ITC_CANVAS_INFO = { ladder, build };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
})();
