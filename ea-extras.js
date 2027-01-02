// ITC EA extras (V122): trade journal, alerts, quiet hours, quick backtest, best-market ranking, and a results summary for Aria.
// It listens to trade events sent by sniper.js (window.ITC_EA_BUS) and reads shared helpers from window.ITC_EA_API.
(() => {
  'use strict';
  const JK = 'itc.ea.journal.v1', AK = 'itc.ea.alerts.v1', MAXJ = 600;
  const $ = (s, r = document) => r.querySelector(s);
  const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (_) { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) { /* storage full or blocked */ } };
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const TFN = { 60: '1m', 300: '5m', 900: '15m', 1800: '30m', 3600: '1H', 14400: '4H' };
  const tfLab = tf => TFN[tf] || '—';
  const cash = v => (v < 0 ? '-$' : '+$') + Math.abs(Number(v) || 0).toFixed(2);
  const api = () => window.ITC_EA_API || null;
  const pairName = p => { const A = api(); return A && A.PAIRS[p] ? A.PAIRS[p].short : String(p || '—'); };

  // ---------------- stored data ----------------
  let journal = load(JK, []); if (!Array.isArray(journal)) journal = [];
  const cfg = Object.assign({ notify: false, tg: '', quiet: { on: false, from: '22:00', to: '06:00' }, news: [] }, load(AK, {}));
  if (!Array.isArray(cfg.news)) cfg.news = [];
  cfg.quiet = Object.assign({ on: false, from: '22:00', to: '06:00' }, cfg.quiet || {});
  const seen = new Set(journal.map(j => j.key));
  const persistJ = () => { if (journal.length > MAXJ) journal = journal.slice(-MAXJ); save(JK, journal); };
  const persistC = () => save(AK, cfg);

  // ---------------- quiet hours ----------------
  const mins = hhmm => { const p = String(hhmm || '0:0').split(':').map(Number); return (p[0] || 0) * 60 + (p[1] || 0); };
  const quietNow = (d = new Date()) => { const q = cfg.quiet; if (!q.on) return false; const n = d.getHours() * 60 + d.getMinutes(), a = mins(q.from), b = mins(q.to); if (a === b) return false; return a < b ? n >= a && n < b : n >= a || n < b; };
  window.ITC_EA_QUIET = () => quietNow();
  // News pause (NFP, FOMC, CPI ...): typed in by the person. Past events are dropped; the rest go to the bot and to the 24/7 server.
  window.ITC_EA_NEWS = () => cfg.news.filter(e => e && e.at && e.at + (Number(e.after) || 15) * 60000 > Date.now()).slice(0, 20).map(e => ({ name: String(e.name || 'News').slice(0, 30), at: e.at, before: Number(e.before) || 15, after: Number(e.after) || 15 }));
  window.ITC_EA_QUIETCFG = () => cfg.quiet.on ? { from: mins(cfg.quiet.from), to: mins(cfg.quiet.to), tz: -new Date().getTimezoneOffset() } : null;
  window.ITC_EA_ALERTCHAT = () => String(cfg.tg || '').trim();

  // ---------------- alerts ----------------
  function toast(msg) { try { if (window.ITC_APP && window.ITC_APP.showToast) window.ITC_APP.showToast(msg); } catch (_) { /* ignore */ } }
  function notify(title, body, tag) {
    toast(title + ' · ' + body);
    if (!cfg.notify || !('Notification' in window) || Notification.permission !== 'granted') return;
    const opts = { body, tag: tag || 'itc-ea', icon: 'icons/itc-192.png', badge: 'icons/itc-192.png' };
    try {
      if (navigator.serviceWorker && navigator.serviceWorker.getRegistration) navigator.serviceWorker.getRegistration().then(r => { if (r && r.showNotification) r.showNotification(title, opts); else new Notification(title, opts); }).catch(() => { try { new Notification(title, opts); } catch (_) { /* ignore */ } });
      else new Notification(title, opts);
    } catch (_) { /* ignore */ }
  }
  function describe(e) {
    const side = e.side || '', where = pairName(e.pair), tf = e.tf ? ' · ' + tfLab(e.tf) : '';
    if (e.type === 'open') return { title: 'Trade opened', body: side + ' ' + where + tf + (e.why ? ' · ' + e.why : '') };
    const why = String(e.why || '').toUpperCase(), kind = why === 'TP' ? 'Take profit hit' : why === 'SL' ? (e.pnl >= 0 ? 'Trailing stop hit (profit locked)' : 'Stop loss hit') : e.pnl >= 0 ? 'Trade closed in profit' : 'Trade closed in loss';
    return { title: kind, body: side + ' ' + where + tf + ' · ' + cash(e.pnl) };
  }

  // ---------------- event bus from sniper.js ----------------
  // A running total of EVERY closed bot trade. The journal keeps the latest 600 only; this never drops any.
  const TK = 'itc.ea.tally.v1';
  const tally = (() => {
    try { const t = JSON.parse(localStorage.getItem(TK) || 'null'); if (t && t.all && t.pair) return t; } catch (_) {}
    const t = { all: { n: 0, w: 0, net: 0 }, pair: {} };   // first time: start from what the journal already has
    journal.forEach(j => { [t.all, t.pair[j.pair] = t.pair[j.pair] || { n: 0, w: 0, net: 0 }].forEach(r => { r.n++; if (j.pnl >= 0) r.w++; r.net += j.pnl; }); });
    return t;
  })();
  function count(pair, pnl) {
    [tally.all, tally.pair[pair] = tally.pair[pair] || { n: 0, w: 0, net: 0 }].forEach(r => { r.n++; if (pnl >= 0) r.w++; r.net = Math.round((r.net + pnl) * 100) / 100; });
    try { localStorage.setItem(TK, JSON.stringify(tally)); } catch (_) {}
  }

  window.ITC_EA_BUS = function (e) {
    if (!e || (e.type !== 'open' && e.type !== 'close')) return;
    const key = [e.mode || 'x', e.id == null ? e.t : e.id, e.type].join(':');
    if (e.type === 'close') {
      if (seen.has(key)) return; seen.add(key);
      journal.push({ key, t: Number(e.t) || Date.now(), pair: e.pair, side: e.side, tf: e.tf || 0, lot: Number(e.lot) || 0, pnl: Number(e.pnl) || 0, why: String(e.why || ''), mode: e.mode || 'practice', est: !!e.est, note: '' });
      count(e.pair, Number(e.pnl) || 0); persistJ();
    } else { if (seen.has(key)) return; seen.add(key); }
    if (modal && !modal.hidden && tab === 'journal') render();
    if (Date.now() - (Number(e.t) || Date.now()) > 10 * 60 * 1000) return;   // an old server event is journaled, not announced again
    const d = describe(e); notify(d.title, d.body, 'itc-ea-' + key);
    if (e.type === 'close' && e.mode === 'cloud' && window.ITC_SOUND) { try { (e.pnl >= 0 ? (String(e.why).toUpperCase() === 'TP' ? window.ITC_SOUND.fanfare : window.ITC_SOUND.win) : window.ITC_SOUND.loss)(); } catch (_) { /* ignore */ } }
  };

  // ---------------- stats (also used by Aria) ----------------
  const startOfDay = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); };
  function sum(list) { const n = list.length, w = list.filter(x => x.pnl >= 0).length, net = list.reduce((a, x) => a + x.pnl, 0); return { n, w, l: n - w, win: n ? Math.round(100 * w / n) : 0, net }; }
  function groupBy(list, fn) { const m = {}; list.forEach(x => { const k = fn(x); (m[k] || (m[k] = [])).push(x); }); return Object.keys(m).map(k => Object.assign({ k }, sum(m[k]))); }
  window.ITC_EA_STATS = function (range) {
    const since = range === 'week' ? Date.now() - 7 * 864e5 : range === 'all' ? 0 : startOfDay();
    const list = journal.filter(j => j.t >= since), s = sum(list), label = range === 'week' ? 'the last 7 days' : range === 'all' ? 'all time' : 'today';
    if (!s.n) return { empty: true, text: 'No closed bot trades ' + (range === 'all' ? 'saved yet' : label + ' yet') + '. Once the EA closes trades, I can summarise them for you.' };
    const markets = groupBy(list, x => x.pair).sort((a, b) => b.net - a.net), tfs = groupBy(list.filter(x => x.tf), x => x.tf).sort((a, b) => b.net - a.net);
    let t = 'For ' + label + ': **' + s.n + ' trades**, **' + s.w + ' won** and ' + s.l + ' lost (' + s.win + '% win rate), net **' + cash(s.net) + '**.';
    if (markets.length) t += '\nBest market: ' + pairName(markets[0].k) + ' (' + cash(markets[0].net) + ', ' + markets[0].win + '% wins)' + (markets.length > 1 ? '; weakest: ' + pairName(markets[markets.length - 1].k) + ' (' + cash(markets[markets.length - 1].net) + ').' : '.');
    if (tfs.length) t += '\nBest timeframe: ' + tfLab(Number(tfs[0].k)) + ' (' + cash(tfs[0].net) + ', ' + tfs[0].win + '% wins).';
    return { empty: false, text: t, summary: s };
  };

  // ---------------- backtest ----------------
  const PRESET = { 0: 'Auto', 300: '5m', 900: '15m', 1800: '30m', 3600: '1H' };
  function fetchFeeds(pair) {
    const A = api(), sym = A.PAIRS[pair].sym, tfs = [60, 300, 900, 1800, 3600, 14400];
    return new Promise((resolve, reject) => {
      let ws; try { ws = new WebSocket(A.WS_URL); } catch (e) { reject(new Error('Market data could not start.')); return; }
      const out = {}, map = {}; let need = tfs.length, id = 0, done = false;
      const finish = (err) => { if (done) return; done = true; clearTimeout(timer); try { ws.close(); } catch (_) { /* ignore */ } err ? reject(err) : resolve(out); };
      const timer = setTimeout(() => finish(Object.keys(out).length >= 3 ? null : new Error('Market data did not answer. Check your connection and try again.')), 25000);
      ws.onopen = () => tfs.forEach(tf => { id++; map[id] = tf; ws.send(JSON.stringify({ ticks_history: sym, adjust_start_time: 1, count: 1000, end: 'latest', style: 'candles', granularity: tf, req_id: id })); });
      ws.onmessage = ev => { let m; try { m = JSON.parse(ev.data); } catch (_) { return; } if (!m.echo_req || map[m.echo_req.req_id] == null) return; if (m.msg_type === 'candles') out[map[m.echo_req.req_id]] = A.mapC(m.candles); need--; if (need <= 0) finish(null); };
      ws.onerror = () => { /* the timeout reports it */ };
    });
  }
  const upper = (arr, tfSec, ts) => { let lo = 0, hi = arr.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (arr[mid].t + tfSec <= ts) lo = mid + 1; else hi = mid; } return lo; };   // how many candles are already closed at ts

  async function backtest(o, progress) {
    const A = api(), SC = A.SC, spec = A.specNow(o.pair), feeds = await fetchFeeds(o.pair);
    const base = o.tf || 300, B = feeds[base]; if (!B || B.length < 120) throw new Error('Not enough ' + (tfLab(base)) + ' history for this market right now.');
    const mode = { riskMul: 1, minScore: 2.6, tpMul: 1, maxOpenMul: 1, confirmAll: false };
    const fixed = { tp: o.tp, sl: o.sl }, trades = [], keys = {};
    const first = Math.max(60, B.length - 520); let busyUntil = 0;
    for (let i = first; i < B.length - 2; i++) {
      const ts = B[i].t + base;
      if (ts < busyUntil) continue;
      const slice = {}; let ok = true;
      [60, 300, 900, 1800, 3600, 14400].forEach(tf => { const a = feeds[tf]; if (!a) return; const c = upper(a, tf, ts); if (c >= 30) slice[tf] = a.slice(Math.max(0, c - 300), c); });
      if (!o.tf && (!slice[60] || slice[60].length < 55)) ok = false;   // Auto looks at 1m too, so it needs 1m history (about the last 16 hours)
      if (!ok) { if (i % 40 === 0 && progress) { progress(Math.round(100 * (i - first) / (B.length - first))); await new Promise(r => setTimeout(r, 0)); } continue; }
      let r; try { r = SC.pick(slice, { minScore: mode.minScore, confirmAll: false, pen: {}, only: o.tf, auto: !o.tf }); } catch (_) { continue; }
      if (r && r.ok && r.best) {
        const b = r.best, key = b.tf + ':' + b.side + ':' + b.t;
        if (!keys[key]) {
          keys[key] = 1;
          const pl = SC.plan(b, spec, o.equity, mode, { tp: o.tp, sl: o.sl });
          if (pl && pl.ok) {
            const S = feeds[b.tf], dir = b.side === 'BUY' ? 1 : -1; let k = S.findIndex(c => c.t >= ts);
            if (k >= 0 && k < S.length - 1) {
              const entry = S[k].o, sl = entry - dir * pl.slD, tp = entry + dir * pl.tpD, unit = pl.lot * spec.size; let res = null;
              for (let j = k; j < Math.min(S.length, k + 60); j++) {
                const c = S[j], hitSL = dir > 0 ? c.l <= sl : c.h >= sl, hitTP = dir > 0 ? c.h >= tp : c.l <= tp;
                if (hitSL) { res = { pnl: -pl.slD * unit, end: c.t + b.tf, why: 'SL' }; break; }
                if (hitTP) { res = { pnl: pl.tpD * unit, end: c.t + b.tf, why: 'TP' }; break; }
              }
              if (!res && k + 60 <= S.length) { const j = k + 59; res = { pnl: (S[j].c - entry) * dir * unit, end: S[j].t + b.tf, why: 'TIME' }; }
              if (res) { trades.push({ t: ts, tf: b.tf, side: b.side, pnl: res.pnl, why: res.why }); busyUntil = res.end; }
            }
          }
        }
      }
      if (i % 12 === 0) { if (progress) progress(Math.round(100 * (i - first) / (B.length - first))); await new Promise(r => setTimeout(r, 0)); }
    }
    const s = sum(trades), wins = trades.filter(t => t.pnl >= 0), losses = trades.filter(t => t.pnl < 0);
    let streak = 0, worst = 0; trades.forEach(t => { if (t.pnl < 0) { streak++; worst = Math.max(worst, streak); } else streak = 0; });
    const hours = Math.max(1, Math.round((B[B.length - 1].t - B[first].t) / 3600));
    return { trades, s, avgWin: wins.length ? wins.reduce((a, t) => a + t.pnl, 0) / wins.length : 0, avgLoss: losses.length ? losses.reduce((a, t) => a + t.pnl, 0) / losses.length : 0, worst, hours, byTf: groupBy(trades, t => t.tf).sort((a, b) => b.n - a.n), spec };
  }

  // ---------------- window (Tools) ----------------
  let modal = null, tab = 'journal', btState = null;
  function css() {
    if ($('#eaXCss')) return;
    const s = document.createElement('style'); s.id = 'eaXCss';
    s.textContent = `
#eaXBack{position:fixed;inset:0;z-index:99990;background:rgba(0,0,0,.66);display:flex;align-items:flex-end;justify-content:center}
#eaXBack[hidden]{display:none}
#eaX{width:min(560px,100%);max-height:92vh;display:flex;flex-direction:column;background:#10131c;color:#e8eaf0;border:1px solid #3a3320;border-radius:18px 18px 0 0;box-shadow:0 -10px 40px #000a;font:500 14px system-ui,sans-serif}
#eaX header{display:flex;align-items:center;justify-content:space-between;padding:12px 14px;border-bottom:1px solid #2a2f3d}
#eaX header b{font:900 16px system-ui;color:#f6d37b}
#eaX .eaXclose{border:0;background:#1b2030;color:#e8eaf0;width:34px;height:34px;border-radius:10px;font-size:18px;cursor:pointer}
#eaX nav{display:flex;gap:6px;padding:8px 10px;overflow-x:auto;border-bottom:1px solid #2a2f3d}
#eaX nav button{flex:0 0 auto;border:1px solid #3a3f50;background:#171b27;color:#cfd3df;border-radius:999px;padding:7px 12px;font:800 12px system-ui;cursor:pointer}
#eaX nav button.on{background:linear-gradient(135deg,#ffe58a,#d4a52c);color:#241a00;border-color:#c89516}
#eaXBody{padding:12px 14px 22px;overflow-y:auto;-webkit-overflow-scrolling:touch}
#eaX .eaCards{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:10px}
#eaX .eaCard{background:#171b27;border:1px solid #2a2f3d;border-radius:12px;padding:9px 6px;text-align:center}
#eaX .eaCard b{display:block;font:900 16px system-ui}#eaX .eaCard span{font-size:11px;opacity:.7}
#eaX .pos{color:#22c55e}#eaX .neg{color:#ef4444}
#eaX table{width:100%;border-collapse:collapse;font-size:12.5px}#eaX th,#eaX td{padding:7px 4px;border-bottom:1px solid #232838;text-align:left}#eaX th{font-size:11px;opacity:.7;font-weight:700}
#eaX .eaRow{display:flex;gap:8px;flex-wrap:wrap;margin:8px 0}
#eaX label{display:flex;flex-direction:column;gap:4px;font-size:11.5px;opacity:.9;flex:1 1 120px}
#eaX input,#eaX select{background:#0c0f17;border:1px solid #3a3f50;color:#e8eaf0;border-radius:10px;padding:9px;font:600 14px system-ui;min-width:0}
#eaX .eaBtn{border:0;border-radius:12px;padding:11px 14px;font:900 13px system-ui;cursor:pointer;background:linear-gradient(135deg,#ffe58a,#d4a52c);color:#241a00}
#eaX .eaBtn.alt{background:#1b2030;color:#e8eaf0;border:1px solid #3a3f50}
#eaX .eaNote{font-size:12px;opacity:.75;line-height:1.45;margin:6px 0}
#eaX .eaBar{height:8px;border-radius:6px;background:#1b2030;overflow:hidden;margin:8px 0}#eaX .eaBar i{display:block;height:100%;background:linear-gradient(90deg,#d4a52c,#ffe58a);width:0}
#eaX .eaNoteIn{width:100%;margin-top:4px;font-size:12px;padding:6px 8px}
#eaX .eaTog{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:9px 0;border-bottom:1px solid #232838}
#eaX .eaTog input{width:22px;height:22px;flex:0 0 auto}
`;
    document.head.appendChild(s);
  }
  function ensureModal() {
    if (modal) return modal; css();
    modal = document.createElement('div'); modal.id = 'eaXBack'; modal.hidden = true;
    modal.innerHTML = '<div id="eaX" role="dialog" aria-modal="true" aria-label="ITC EA tools"><header><b>📊 EA tools</b><button class="eaXclose" type="button" aria-label="Close">✕</button></header><nav><button data-t="journal">Journal</button><button data-t="backtest">Backtest</button><button data-t="markets">Markets</button><button data-t="alerts">Alerts &amp; hours</button></nav><div id="eaXBody"></div></div>';
    document.body.appendChild(modal);
    modal.addEventListener('click', e => { if (e.target === modal || e.target.closest('.eaXclose')) { modal.hidden = true; return; } const t = e.target.closest('nav [data-t]'); if (t) { tab = t.dataset.t; render(); } });
    return modal;
  }
  function open(t) { ensureModal(); if (t) tab = t; modal.hidden = false; render(); }
  function render() {
    if (!modal) return;
    modal.querySelectorAll('nav [data-t]').forEach(b => b.classList.toggle('on', b.dataset.t === tab));
    const body = $('#eaXBody', modal), keep = body.scrollTop;
    ({ journal: rJournal, backtest: rBacktest, markets: rMarkets, alerts: rAlerts }[tab] || rJournal)(body);
    if (tab === 'journal') body.scrollTop = keep;
  }
  const card = (v, l, cls) => '<div class="eaCard"><b class="' + (cls || '') + '">' + v + '</b><span>' + l + '</span></div>';
  const cls = v => v > 0 ? 'pos' : v < 0 ? 'neg' : '';

  function rJournal(body) {
    const t = sum(journal.filter(j => j.t >= startOfDay())), w = sum(journal.filter(j => j.t >= Date.now() - 7 * 864e5)), a = sum(journal);
    const rows = journal.slice(-50).reverse().map(j => '<tr><td>' + new Date(j.t).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) + '</td><td>' + esc(pairName(j.pair)) + ' ' + esc(j.side) + (j.tf ? ' · ' + tfLab(j.tf) : '') + '<div class="eaNote" style="margin:2px 0">' + esc(j.mode) + (j.why ? ' · ' + esc(j.why) : '') + '</div><input class="eaNoteIn" data-k="' + esc(j.key) + '" placeholder="Add a note…" value="' + esc(j.note || '') + '" maxlength="140"></td><td class="' + cls(j.pnl) + '"><b>' + cash(j.pnl) + '</b></td></tr>').join('');
    body.innerHTML = '<div class="eaCards">' + card(cash(t.net), 'Today · ' + t.n + ' trades', cls(t.net)) + card(cash(w.net), '7 days · ' + w.win + '% wins', cls(w.net)) + card(cash(a.net), 'All · ' + a.n + ' trades', cls(a.net)) + '</div>'
      + '<div class="eaRow"><button class="eaBtn alt" id="eaCsv" type="button">Export CSV</button><button class="eaBtn alt" id="eaClr" type="button">Clear journal</button></div>'
      + (rows ? '<table><thead><tr><th>When</th><th>Trade</th><th>Result</th></tr></thead><tbody>' + rows + '</tbody></table>' : '<p class="eaNote">Nothing here yet. Every closed EA trade (practice, live, or from the 24/7 server) is saved here automatically, with its market, timeframe and result.</p>');
    body.querySelectorAll('.eaNoteIn').forEach(i => i.addEventListener('change', () => { const j = journal.find(x => x.key === i.dataset.k); if (j) { j.note = i.value.slice(0, 140); persistJ(); } }));
    $('#eaCsv', body).addEventListener('click', exportCsv);
    const clr = $('#eaClr', body); let armed = false; clr.addEventListener('click', () => { if (!armed) { armed = true; clr.textContent = 'Tap again to clear all'; setTimeout(() => { armed = false; clr.textContent = 'Clear journal'; }, 3500); return; } journal = []; seen.clear(); persistJ(); render(); });
  }
  function exportCsv() {
    const head = 'time,market,side,timeframe,lot,result,reason,mode,note', q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
    const csv = [head].concat(journal.map(j => [new Date(j.t).toISOString(), pairName(j.pair), j.side, tfLab(j.tf), j.lot, j.pnl.toFixed(2), j.why, j.mode, j.note].map(q).join(','))).join('\n');
    try { const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })), a = document.createElement('a'); a.href = url; a.download = 'itc-ea-journal.csv'; document.body.appendChild(a); a.click(); setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 500); toast('Journal exported.'); }
    catch (_) { try { navigator.clipboard.writeText(csv); toast('Journal copied to the clipboard.'); } catch (__) { toast('Could not export on this device.'); } }
  }

  function rBacktest(body) {
    const A = api(); if (!A) { body.innerHTML = '<p class="eaNote">Open the ITC EA first.</p>'; return; }
    const st = btState || (btState = { pair: A.bot.market || 'XAU', tf: A.bot.tf || 0, equity: 100, tp: A.bot.tpUser || '', sl: A.bot.slUser || '', res: null, run: false, pct: 0, err: '' });
    const pairs = Object.keys(A.PAIRS).map(k => '<option value="' + k + '"' + (k === st.pair ? ' selected' : '') + '>' + esc(A.PAIRS[k].short) + '</option>').join('');
    const tfs = Object.keys(PRESET).map(k => '<option value="' + k + '"' + (Number(k) === Number(st.tf) ? ' selected' : '') + '>' + PRESET[k] + '</option>').join('');
    let out = '';
    if (st.run) out = '<div class="eaBar"><i style="width:' + st.pct + '%"></i></div><p class="eaNote">Testing… ' + st.pct + '%</p>';
    else if (st.err) out = '<p class="eaNote neg">' + esc(st.err) + '</p>';
    else if (st.res) {
      const r = st.res, s = r.s;
      out = '<div class="eaCards">' + card(s.n, 'trades') + card(s.n ? s.win + '%' : '—', 'win rate', s.win >= 50 ? 'pos' : 'neg') + card(cash(s.net), 'net on $' + st.equity, cls(s.net)) + card(cash(r.avgWin), 'average win', 'pos') + card(cash(r.avgLoss), 'average loss', 'neg') + card(r.worst, 'worst loss streak') + '</div>'
        + (st.tf ? '' : '<table><thead><tr><th>Timeframe</th><th>Trades</th><th>Win%</th><th>Net</th></tr></thead><tbody>' + r.byTf.map(g => '<tr><td>' + tfLab(Number(g.k)) + '</td><td>' + g.n + '</td><td>' + g.win + '%</td><td class="' + cls(g.net) + '">' + cash(g.net) + '</td></tr>').join('') + '</tbody></table>')
        + '<p class="eaNote">Tested on about the last ' + (r.hours >= 48 ? Math.round(r.hours / 24) + ' days' : r.hours + ' hours') + ' of ' + esc(pairName(st.pair)) + ' candles. Past results do not guarantee future results. Trades are checked candle by candle with the bot\'s own entry rules and lot sizing; the trailing profit lock is not simulated, and a stop loss wins when both levels sit in one candle (the cautious choice).</p>';
    }
    body.innerHTML = '<p class="eaNote">Replays the bot\'s signals on recent candles to estimate the win rate before you trade. Pick a market and timeframe.</p>'
      + '<div class="eaRow"><label>Market<select id="btPair">' + pairs + '</select></label><label>Timeframe<select id="btTf">' + tfs + '</select></label></div>'
      + '<div class="eaRow"><label>Account size ($)<input id="btEq" type="number" min="5" step="5" value="' + esc(st.equity) + '" inputmode="decimal"></label><label>Take profit $ (optional)<input id="btTp" type="number" min="0" step="0.25" placeholder="Auto" value="' + esc(st.tp) + '" inputmode="decimal"></label><label>Stop loss $ (optional)<input id="btSl" type="number" min="0" step="0.25" placeholder="Auto" value="' + esc(st.sl) + '" inputmode="decimal"></label></div>'
      + '<div class="eaRow"><button class="eaBtn" id="btGo" type="button"' + (st.run ? ' disabled' : '') + '>' + (st.run ? 'Testing…' : 'Run backtest') + '</button></div>' + out;
    const sync = () => { st.pair = $('#btPair', body).value; st.tf = Number($('#btTf', body).value); st.equity = Math.max(5, Number($('#btEq', body).value) || 100); st.tp = Number($('#btTp', body).value) || ''; st.sl = Number($('#btSl', body).value) || ''; };
    ['#btPair', '#btTf', '#btEq', '#btTp', '#btSl'].forEach(id => $(id, body).addEventListener('change', sync));
    $('#btGo', body).addEventListener('click', async () => {
      sync(); st.run = true; st.err = ''; st.res = null; st.pct = 0; render();
      try { st.res = await backtest({ pair: st.pair, tf: st.tf, equity: st.equity, tp: Number(st.tp) || 0, sl: Number(st.sl) || 0 }, p => { st.pct = p; const bar = $('#eaXBody .eaBar i'); if (bar) bar.style.width = p + '%'; }); }
      catch (e) { st.err = String((e && e.message) || e); }
      st.run = false; if (tab === 'backtest') render();
    });
  }

  function rMarkets(body) {
    const A = api(); if (!A) { body.innerHTML = '<p class="eaNote">Open the ITC EA first.</p>'; return; }
    const info = A.scInfo() || {};
    const rows = Object.keys(A.PAIRS).map(k => { const g = sum(journal.filter(j => j.pair === k)), i = info[k]; return { k, g, now: i && i.score ? i : null }; })
      .sort((a, b) => (b.g.n >= 3) - (a.g.n >= 3) || (b.g.n >= 3 ? b.g.win - a.g.win || b.g.net - a.g.net : (b.now ? b.now.score : -1) - (a.now ? a.now.score : -1)));
    body.innerHTML = '<p class="eaNote">Markets ranked by your own results (win rate, from 3 trades up), then by how strong the bot\'s setup looks right now. "Setup now" fills in for the markets the bot is watching.</p>'
      + '<table><thead><tr><th>Market</th><th>Trades</th><th>Win%</th><th>Net</th><th>Setup now</th></tr></thead><tbody>' + rows.map((r, n) => '<tr><td>' + (n === 0 && r.g.n >= 3 ? '🏆 ' : '') + esc(A.PAIRS[r.k].short) + '</td><td>' + r.g.n + '</td><td>' + (r.g.n ? r.g.win + '%' : '—') + '</td><td class="' + cls(r.g.net) + '">' + (r.g.n ? cash(r.g.net) : '—') + '</td><td>' + (r.now ? esc(r.now.side || '') + ' ' + esc(tfLab(r.now.tf)) + ' · ' + esc(r.now.score) : '—') + '</td></tr>').join('') + '</tbody></table>';
  }

  function rAlerts(body) {
    const perm = 'Notification' in window ? Notification.permission : 'unsupported', q = cfg.quiet;
    body.innerHTML = '<div class="eaTog"><div><b>Phone / browser alerts</b><div class="eaNote" style="margin:2px 0">Trade opened, take profit, stop loss, loss closed. ' + (perm === 'denied' ? 'Notifications are blocked in your browser settings.' : perm === 'unsupported' ? 'This browser does not support notifications. In-app messages still show.' : 'Works while the app is open or in the background.') + '</div></div><input type="checkbox" id="alOn"' + (cfg.notify && perm === 'granted' ? ' checked' : '') + '></div>'
      + '<div class="eaTog" style="display:block"><b>Telegram alerts for the 24/7 server</b><div class="eaNote" style="margin:2px 0">The server runs while your phone is off, so it can message you on Telegram. Open Telegram, start the ITC bot, then send your numeric chat ID here (get it from @userinfobot). Leave empty to turn off.</div><div class="eaRow"><label style="flex:1 1 100%">Telegram chat ID<input id="alTg" inputmode="numeric" placeholder="e.g. 123456789" value="' + esc(cfg.tg) + '" maxlength="24"></label></div><div class="eaNote">Applies the next time you press Run 24/7.</div></div>'
      + '<div class="eaTog" style="display:block"><div style="display:flex;justify-content:space-between;align-items:center"><b>Quiet hours</b><input type="checkbox" id="qhOn"' + (q.on ? ' checked' : '') + '></div><div class="eaNote" style="margin:2px 0">No new trades in this window (your local time). Open trades are still managed, so their take profit and stop loss keep working.</div><div class="eaRow"><label>From<input type="time" id="qhFrom" value="' + esc(q.from) + '"></label><label>To<input type="time" id="qhTo" value="' + esc(q.to) + '"></label></div><div class="eaNote" id="qhState"></div></div>'
      + '<div class="eaTog" style="display:block"><b>News pause (NFP, FOMC, CPI ...)</b><div class="eaNote" style="margin:2px 0">Big news makes price jump and signals unreliable. Add an event and the bot opens no new trades from before it until after it (your local time). Open trades are still managed. Check the exact date and time of each release yourself, they change.</div><div class="eaRow"><label style="flex:1 1 100%">Event<select id="nwName"><option>NFP</option><option>FOMC</option><option>CPI</option><option>Other</option></select></label></div><div class="eaRow"><label>Date<input type="date" id="nwDate"></label><label>Time<input type="time" id="nwTime" value="15:30"></label></div><div class="eaRow"><label>Pause before (min)<input type="number" id="nwBefore" value="15" min="0" max="240" inputmode="numeric"></label><label>Pause after (min)<input type="number" id="nwAfter" value="30" min="0" max="240" inputmode="numeric"></label></div><div class="eaRow"><button class="eaBtn" id="nwAdd" type="button">Add event</button></div><div id="nwList"></div><div class="eaNote" id="nwState"></div></div>';
    const state = () => { const el = $('#qhState', body); if (el) el.textContent = q.on ? (quietNow() ? 'Quiet hours are active now: no new trades.' : 'Not in quiet hours right now: the bot can trade.') : 'Quiet hours are off.'; };
    state();
    $('#alOn', body).addEventListener('change', async e => {
      if (!e.target.checked) { cfg.notify = false; persistC(); return; }
      if (!('Notification' in window)) { e.target.checked = false; toast('Notifications are not supported here.'); return; }
      let p = Notification.permission; if (p === 'default') { try { p = await Notification.requestPermission(); } catch (_) { p = 'denied'; } }
      cfg.notify = p === 'granted'; e.target.checked = cfg.notify; persistC(); if (!cfg.notify) toast('Notifications were not allowed.'); else notify('Alerts are on', 'You will be told when the EA opens or closes trades.', 'itc-ea-test');
    });
    $('#alTg', body).addEventListener('change', e => { cfg.tg = e.target.value.replace(/[^0-9-]/g, '').slice(0, 24); e.target.value = cfg.tg; persistC(); });
    $('#qhOn', body).addEventListener('change', e => { q.on = e.target.checked; persistC(); state(); });
    $('#qhFrom', body).addEventListener('change', e => { q.from = e.target.value || '22:00'; persistC(); state(); });
    $('#qhTo', body).addEventListener('change', e => { q.to = e.target.value || '06:00'; persistC(); state(); });
    const nwDraw = () => {
      cfg.news = cfg.news.filter(e => e && e.at && e.at + (Number(e.after) || 15) * 60000 > Date.now()).sort((a, b) => a.at - b.at); persistC();
      const L = $('#nwList', body); if (!L) return;
      L.innerHTML = cfg.news.map((e, i) => '<div class="eaRow" style="align-items:center;justify-content:space-between;margin:4px 0"><span><b>' + esc(e.name) + '</b> · ' + new Date(e.at).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) + ' · pause ' + (Number(e.before) || 15) + ' min before, ' + (Number(e.after) || 15) + ' after</span><button class="eaBtn alt" type="button" data-nw="' + i + '">Remove</button></div>').join('');
      L.querySelectorAll('[data-nw]').forEach(b => b.addEventListener('click', () => { cfg.news.splice(Number(b.dataset.nw), 1); persistC(); nwDraw(); }));
      const st = $('#nwState', body), now = Date.now(), act = cfg.news.find(e => now >= e.at - (Number(e.before) || 15) * 60000 && now <= e.at + (Number(e.after) || 15) * 60000);
      if (st) st.textContent = act ? 'News pause is active now (' + act.name + '): no new trades.' : cfg.news.length ? 'Next pause: ' + cfg.news[0].name + '.' : 'No events added.';
    };
    $('#nwAdd', body).addEventListener('click', () => {
      const name = $('#nwName', body).value, d = $('#nwDate', body).value, t = $('#nwTime', body).value || '15:30';
      if (!d) { toast('Pick the date of the event first.'); return; }
      const at = new Date(d + 'T' + t).getTime(); if (!Number.isFinite(at)) { toast('That date or time is not valid.'); return; }
      if (at < Date.now() - 3600000) { toast('That event is already in the past.'); return; }
      cfg.news.push({ name, at, before: Math.min(240, Math.max(0, Number($('#nwBefore', body).value) || 0)), after: Math.min(240, Math.max(0, Number($('#nwAfter', body).value) || 0)) }); persistC(); nwDraw(); toast(name + ' added. The bot will stay out around it.');
    });
    nwDraw();
  }

  // ---------------- wire the Tools button ----------------
  document.addEventListener('click', e => { if (e.target.closest('#eaToolsBtn')) open(); });
  window.ITC_EA_RESULTS = function (pair) {   // the bot's own closed trades: wins and losses out of 100, for all pairs or one pair
    const list = pair ? journal.filter(j => j.pair === pair) : journal;
    let t = pair ? tally.pair[pair] || { n: 0, w: 0, net: 0 } : tally.all, n = t.n, w = t.w;
    // the practice account counts its own wins and losses: if it has seen more than the tally, use those
    const bot = !pair && window.ITC_EA_API && window.ITC_EA_API.bot; if (bot && bot.mode !== 'live' && (bot.w || 0) + (bot.l || 0) > n) { n = bot.w + bot.l; w = bot.w; }
    const win = n ? Math.round(w / n * 100) : 0; return { n, w, l: n - w, win, loss: n ? 100 - win : 0, net: t.net, last20: sum(list.slice(-20)) };
  };
  window.ITC_EA_TOOLS = { open, journal: () => journal.slice() };
})();
