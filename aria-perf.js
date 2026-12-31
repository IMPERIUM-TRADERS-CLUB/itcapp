// Aria keeps the last 24 hours of your trades on this device and reports on them (options trades or ITC EA).
(function () {
  'use strict';
  const KEY = 'itc_aria_trades_24h', DAY = 864e5;
  const load = () => { try { const v = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(v) ? v : []; } catch (_) { return []; } };
  const fresh = l => l.filter(x => Date.now() - x.t < DAY).slice(-3000);   // anything older than 24 hours is forgotten
  const save = l => { try { localStorage.setItem(KEY, JSON.stringify(fresh(l))); } catch (_) {} };
  const balance = () => { const e = document.getElementById('headerBalanceValue'), n = e ? Number(e.textContent.replace(/[^0-9.]/g, '')) : NaN; return n > 0 ? n : null; };
  save(load()); setInterval(() => save(load()), 300000);

  window.addEventListener('itc:trade-placed', e => { const d = e.detail || {}; if (d.id === undefined) return; const l = load(); l.push({ id: d.id, t: Date.now(), stake: Number(d.price) || 0, real: !!d.real, sym: d.symbol || '', cur: d.currency || 'USD', bal: balance(), pl: null }); save(l); });
  window.addEventListener('itc:trade-result', e => { const d = e.detail || {}, l = load(), r = l.find(x => x.id === d.id); if (!r || d.timeout) return; r.pl = Number(d.profit) || 0; save(l); });

  const mktName = sym => { try { const m = window.ITC_MARKET_DATA.getMarkets(); const hit = (Array.isArray(m) ? m : Object.entries(m).map(([name, v]) => Object.assign({ name }, v))).find(x => x.symbol === sym); return hit ? hit.name : sym; } catch (_) { return sym; } };
  const money = (v, c) => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(2) + ' ' + c;
  const span = h => h < 1 ? Math.round(h * 60) + ' minutes' : h === 1 ? 'hour' : h + ' hours';

  function block(list, label, currency) {
    const done = list.filter(x => x.pl !== null), open = list.length - done.length;
    const net = done.reduce((a, x) => a + x.pl, 0), wins = done.filter(x => x.pl > 0), losses = done.filter(x => x.pl < 0);
    const staked = list.reduce((a, x) => a + x.stake, 0), start = list.find(x => x.bal), by = {};
    let run = 0, worst = 0; done.forEach(x => { run = x.pl < 0 ? run + 1 : 0; worst = Math.max(worst, run); by[x.sym] = (by[x.sym] || 0) + x.pl; });
    const m = Object.entries(by).sort((a, b) => b[1] - a[1]);
    let t = label + '\n';
    if (start) t += '💼 Capital at the start: **' + start.bal.toFixed(2) + ' ' + currency + '**\n';
    t += '🎯 Trades: **' + list.length + '**' + (open ? ' (' + open + ' still open or unconfirmed)' : '') + '\n';
    t += '✅ Won ' + wins.length + '   ❌ Lost ' + losses.length + (done.length ? '   (' + Math.round(100 * wins.length / done.length) + '% wins)' : '') + '\n';
    t += '🔁 Total staked: ' + staked.toFixed(2) + ' ' + currency + '\n';
    t += (net >= 0 ? '📈 Profit' : '📉 Loss') + ': **' + money(net, currency) + '**' + (start ? ' (' + (net >= 0 ? '+' : '−') + Math.abs(100 * net / start.bal).toFixed(1) + '% of your capital)' : '');
    if (m.length) t += '\n🏆 Best market: ' + mktName(m[0][0]) + ' (' + money(m[0][1], currency) + ')' + (m.length > 1 ? '\n🧊 Toughest: ' + mktName(m[m.length - 1][0]) + ' (' + money(m[m.length - 1][1], currency) + ')' : '');
    if (worst >= 3) t += '\n⚠️ Longest losing run: ' + worst + ' in a row';
    return { t, net };
  }
  function options(h) {
    const list = fresh(load()).filter(x => Date.now() - x.t <= h * 3600000);
    if (!list.length) return '🗒️ I have no options trades for the last ' + span(h) + ' on this device. I record them while ITC is open here, and keep 24 hours.';
    const parts = [true, false].map(real => list.filter(x => x.real === real)).map((l, i) => l.length ? block(l, i ? '🧪 **Demo account**' : '💵 **Real account**', l[0].cur) : null).filter(Boolean);
    const net = parts.reduce((a, p) => a + p.net, 0);
    const mood = parts.length > 1 ? '' : net > 0 ? '\n\nNicely done 👏 Protecting a good session is a win too.' : net < 0 ? '\n\nA tough patch 🤍 A short break and a smaller stake beat chasing it back.' : '\n\nDead level. You are still in the game. ⚖️';
    return '📊 **Your options trading, last ' + span(h) + '**\n\n' + parts.map(p => p.t).join('\n\n') + mood;
  }
  function ea(h) {
    let j = []; try { j = window.ITC_EA_TOOLS.journal(); } catch (_) {}
    const list = j.filter(x => Date.now() - x.t <= h * 3600000);
    if (!list.length) return '🤖 No closed ITC EA trades in the last ' + span(h) + ' in this phone’s journal.';
    const out = ['live', 'practice'].map(kind => {
      const l = list.filter(x => (x.mode === 'practice') === (kind === 'practice')); if (!l.length) return null;
      const net = l.reduce((a, x) => a + x.pnl, 0), w = l.filter(x => x.pnl >= 0).length, by = {}; l.forEach(x => { by[x.pair] = (by[x.pair] || 0) + x.pnl; });
      const best = Object.entries(by).sort((a, b) => b[1] - a[1])[0];
      return (kind === 'live' ? '💵 **MT5 / server**' : '🧪 **Practice**') + '\n🎯 Closed trades: **' + l.length + '**\n✅ Won ' + w + '   ❌ Lost ' + (l.length - w) + '   (' + Math.round(100 * w / l.length) + '% wins)\n' + (net >= 0 ? '📈 Profit' : '📉 Loss') + ': **' + money(net, 'USD') + '**\n🏆 Best market: ' + best[0] + ' (' + money(best[1], 'USD') + ')';
    }).filter(Boolean);
    return '🤖 **ITC EA, last ' + span(h) + '**\n\n' + out.join('\n\n');
  }

  let waiting = null;   // she asked "options or EA?" and is waiting for the answer
  function hours(q) {
    let m = q.match(/(\d+)\s*(?:h\b|hr|hrs|hour)/); if (m) return Math.min(24, Math.max(1, Number(m[1])));
    m = q.match(/(\d+)\s*min/); if (m) return Math.min(1440, Math.max(1, Number(m[1]))) / 60;
    if (/half (an )?hour/.test(q)) return 0.5;
    if (/(last|past|an|one|this|within) (an |the )?hour/.test(q)) return 1;
    if (/today|24|a day|yesterday/.test(q)) return 24;
    return null;
  }
  const kind = q => /\bea\b|itc ?ea|mt5|expert advisor/.test(q) ? 'ea' : /option|digit|deriv|\bbots?\b/.test(q) ? 'options' : null;
  const asks = q => /\b(my|i|me)\b/.test(q) && /(perform|how (did|have|am|was) (i|my)|(my|i) .*(trades?|trading|results?|profit|loss|losses|capital|p ?\/ ?l|won|lost|made))|how much (did|have) i|trades (did i|have i|i)/.test(q) && !/take profit|stop loss|how (do|can|should) i|set (a|my)/.test(q);

  function perf(text) {
    const q = String(text || '').toLowerCase();
    if (waiting) {
      const k = kind(q) || (/both/.test(q) ? 'both' : null), w = waiting; waiting = null;
      if (k && q.split(/\s+/).length <= 6) { const h = hours(q) || w.h; return k === 'both' ? options(h) + '\n\n' + ea(h) : k === 'ea' ? ea(h) : options(h); }
    }
    if (!asks(q)) return null;
    const h = hours(q) || 24, k = kind(q);
    if (k) return k === 'ea' ? ea(h) : options(h);
    waiting = { h };
    return '🔎 Happy to check the last ' + span(h) + '! Is it your **options** trades or **ITC EA**? (Or say **both**.)';
  }
  const prev = window.ITC_ARIA_SKILLS && window.ITC_ARIA_SKILLS.handle;
  const handle = async text => { const r = perf(text); if (r) return { text: r }; return prev ? prev(text) : null; };
  window.ITC_ARIA_SKILLS = Object.assign({}, window.ITC_ARIA_SKILLS, { handle });
})();
