// ITC Lab: replays past ticks and ranks markets. Also keeps the screen and trading link alive during bot runs.
(() => {
  'use strict';
  const M = [...[10,25,50,75,100].map(n => ['V' + n, 'R_' + n]), ...[10,15,25,30,50,75,90,100].map(n => ['V' + n + ' (1s)', '1HZ' + n + 'V']), ...[10,25,50,75,100].map(n => ['Jump ' + n, 'JD' + n])];
  const T = [['Over 2', d => d > 2, 'o'], ['Under 7', d => d < 7, 'o'], ['Even', d => d % 2 === 0, 'e'], ['Odd', d => d % 2 === 1, 'e']];

  function history() {
    return new Promise((done, fail) => {
      const out = {}, ws = new WebSocket('wss://api.derivws.com/trading/v1/options/ws/public');
      let left = M.length;
      const end = () => { clearTimeout(timer); ws.onclose = null; ws.close(); Object.keys(out).length ? done(out) : fail(new Error('No ticks received. Check your internet and tap Test again.')); };
      const timer = setTimeout(end, 25000);
      ws.onopen = () => M.forEach(([, s], i) => setTimeout(() => ws.readyState === 1 && ws.send(JSON.stringify({ ticks_history: s, count: 5000, end: 'latest', style: 'ticks', req_id: i + 1 })), i * 150));
      ws.onmessage = e => {
        const m = JSON.parse(e.data);
        if (m.history && m.pip_size != null) out[m.echo_req.ticks_history] = m.history.prices.map(p => Number(Number(p).toFixed(m.pip_size).slice(-1)));
        if (!--left) end();
      };
      ws.onerror = ws.onclose = end;
    });
  }

  // One-tick trades, stake doubles after a loss on the same trade, a new session starts after take profit or stop loss.
  function replay(digits, win, c) {
    let stake = c.stake, pl = 0, net = 0, tp = 0, sl = 0, streak = 0, worst = 0;
    for (let i = 0; i < digits.length - 1; i++) {
      if (stake === c.stake && !win(digits[i])) continue;   // never start a normal trade on a losing digit
      if (win(digits[++i])) { pl += stake * c.pay; stake = c.stake; streak = 0; }
      else { pl -= stake; stake *= 2; worst = Math.max(worst, ++streak); }
      if (pl >= c.tp || pl <= -c.sl) { pl >= c.tp ? tp++ : sl++; net += pl; pl = 0; stake = c.stake; streak = 0; }
    }
    return { net: net + pl, tp, sl, worst };
  }

  const share = (a, f) => a.filter(f).length * 100 / a.length;
  let timer = null, lastTop = '';
  async function run(box) {
    const out = box.querySelector('output'), v = n => Math.max(0, Number(box.querySelector('[name=' + n + ']').value) || 0);
    const c = { stake: v('stake') || 1, tp: v('tp') || 10, sl: v('sl') || 20 };
    out.textContent = 'Testing 5,000 ticks on every market…';
    try {
      const data = await history(), rows = [];
      M.forEach(([name, s]) => data[s] && T.forEach(([label, win, kind]) => {
        const d = data[s];
        rows.push({ name, label, score: Math.min(share(d, win), share(d.slice(-500), win)) - (kind === 'o' ? 70 : 50), all: share(d, win), now: share(d.slice(-500), win), r: replay(d, win, { ...c, pay: v(kind) / 100 }) });
      }));
      rows.sort((a, b) => b.score - a.score);
      const top = rows.slice(0, 5);
      out.innerHTML = top.map(x => `<p><b>${x.name}, ${x.label}</b><br>${x.all.toFixed(1)}% of 5,000 ticks, ${x.now.toFixed(1)}% of last 500<br>Replay: ${x.r.net < 0 ? '−' : '+'}$${Math.abs(x.r.net).toFixed(2)} · take profit ${x.r.tp}, stop loss ${x.r.sl}, worst ${x.r.worst} losses in a row</p>`).join('') + '<small>Past ticks do not predict the next one.</small>';
      const key = top[0].name + ', ' + top[0].label;
      if (timer && lastTop && key !== lastTop && window.Notification?.permission === 'granted') navigator.serviceWorker?.ready.then(r => r.showNotification('ITC: new top market', { body: key }));
      lastTop = key;
    } catch (e) { out.textContent = e.message; }
  }

  function mount() {
    const page = document.getElementById('page-signals');
    if (!page) return;
    const box = document.createElement('details');
    box.className = 'panel itc-lab';
    const field = (n, label, val) => `<label>${label}<input name="${n}" type="number" inputmode="decimal" value="${val}"></label>`;
    box.innerHTML = '<summary>Strategy test and market ranking</summary><div>' + field('stake', 'Stake $', 1) + field('tp', 'Take profit $', 10) + field('sl', 'Stop loss $', 20) + field('o', 'Over 2 / Under 7 payout %', 39) + field('e', 'Even / Odd payout %', 95) + '</div><button type="button">Test</button> <label class="w"><input type="checkbox"> Recheck every 2 minutes</label><output></output>';
    page.appendChild(box);
    box.querySelector('button').onclick = () => run(box);
    box.querySelector('[type=checkbox]').onchange = e => {
      clearInterval(timer); timer = null;
      if (e.target.checked) { window.Notification?.requestPermission?.(); timer = setInterval(() => run(box), 120000); run(box); }
    };
    const css = document.createElement('style');
    css.textContent = '.itc-lab{margin-top:12px;padding:14px}.itc-lab summary{font-weight:700;cursor:pointer}.itc-lab div{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:10px 0}.itc-lab div input{display:block;width:100%;box-sizing:border-box;padding:8px;font-size:16px;color:inherit;background:transparent;border:1px solid currentColor;border-radius:6px}.itc-lab button{padding:10px 24px;background:#d4a934;color:#000;border:0;border-radius:6px;font-weight:700}.itc-lab output{display:block}';
    document.head.appendChild(css);
  }

  // Keep the run alive: screen stays on, and the trading link is reopened as soon as the phone is back.
  let lock = null;
  const running = () => Boolean(window.ITC_RUNNER?.running() || window.ITC_RUN?.running());
  async function keepAlive() {
    try {
      if (running() && !document.hidden && (!lock || lock.released)) lock = await navigator.wakeLock?.request('screen');
      else if (!running() && lock) { await lock.release(); lock = null; }
    } catch (_) {}
  }
  const relink = () => { keepAlive(); if (running()) window.ITC_DERIV_ACCOUNT?.ensureOpen?.()?.catch?.(() => {}); };
  setInterval(keepAlive, 4000);
  window.addEventListener('online', relink);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) relink(); });
  mount();
})();
