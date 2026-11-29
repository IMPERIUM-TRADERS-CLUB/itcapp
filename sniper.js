// ITC EA V99 — indicator-directed micro-lot basket (one small position every ~second, each with its own TP/SL, refilled in the signal direction), real MT5 close tracking + activity log, richer chart.
// No candlestick-entry strategy. Chart markers show indicator BUY/SELL signals; EMA trend supplies an immediate START direction when no historical marker exists.
(() => {
  'use strict';
  const page = document.getElementById('page-sniper');
  if (!page) return;
  const WS_URL = 'wss://api.derivws.com/trading/v1/options/ws/public';
  // Public Deriv market-data symbols are separate from the exact MT5 Market Watch names.
  const PAIRS = {
    XAU:  { sym: 'frxXAUUSD', mt5: 'XAUUSD', name: 'XAU/USD · Gold', short: 'XAU/USD', dec: 2, size: 100 },
    BTC:  { sym: 'cryBTCUSD', mt5: 'BTCUSD', name: 'BTC/USD · Bitcoin', short: 'BTC/USD', dec: 2, size: 1 },
    GBP:  { sym: 'frxGBPUSD', mt5: 'GBPUSD', name: 'GBP/USD · Forex', short: 'GBP/USD', dec: 5, size: 100000 },
    V75:  { sym: '1HZ75V', mt5: 'Volatility 75 (1s) Index', name: 'Volatility 75 (1s)', short: 'V75 (1s)', dec: 2, size: 1 },
    V100: { sym: 'R_100', mt5: 'Volatility 100 Index', name: 'Volatility 100', short: 'V100', dec: 2, size: 1 }
  };
  const TFS = [['1D', 86400], ['4H', 14400], ['1H', 3600], ['30m', 1800], ['5m', 300], ['1m', 60]];
  const LS = 'itc.sniper.v1';
  const GREEN = '#22c55e', RED = '#ef4444', GOLD = '#f5c842';

  // ---------- page markup ----------
  page.innerHTML = `
<style>
#page-sniper{overflow-x:hidden}
#page-sniper{overflow-x:hidden;color:#172033}
#page-sniper .sn{display:grid;grid-template-columns:minmax(0,1fr);gap:12px;max-width:1180px;margin:0 auto;padding:10px 12px 90px;box-sizing:border-box}
#page-sniper .sn-hero{position:relative;overflow:hidden;padding:17px 18px;border:1px solid #302b20;border-radius:15px;background:radial-gradient(ellipse at 90% 0%,#70551e55,transparent 45%),linear-gradient(125deg,#101722,#1b2431 70%,#171b22);color:#fff;box-shadow:0 10px 26px #0f172a20}
#page-sniper .sn-hero:after{content:'ITC';position:absolute;right:14px;bottom:-18px;font:900 64px/1 system-ui;letter-spacing:-.08em;color:#f5c8420c;pointer-events:none}
#page-sniper .sn-eyebrow{font:850 9px system-ui;letter-spacing:.2em;color:#e7bd55}
#page-sniper .sn-hero h2{margin:5px 0 4px;font:900 clamp(21px,4vw,29px)/1.05 system-ui;letter-spacing:-.04em}
#page-sniper .sn-hero h2 span{color:#f5c842}
#page-sniper .sn-hero p{margin:0;color:#b6c0ce;font:11px/1.5 system-ui;max-width:640px}
#page-sniper .sn>*{min-width:0}
#page-sniper .sn-row{display:flex;flex-wrap:wrap;gap:7px;align-items:center}
#page-sniper .sn-chip{border:1px solid #d5dbe5;background:linear-gradient(180deg,#fff,#f1f4f8);color:#263247;border-radius:9px;padding:8px 12px;font:750 12px system-ui;cursor:pointer;line-height:1}
#page-sniper .sn-chip.on{background:linear-gradient(135deg,#ffe58a,#d4a52c);color:#241a00;border-color:#c89516;box-shadow:0 3px 12px #a77c2430}
#page-sniper .sn-marketbar{padding:9px 11px;border:1px solid #e0e5ec;border-radius:12px;background:#fff;box-shadow:0 3px 12px #0f172a0a}
#page-sniper .sn-cfd-toggle{background:#172338;color:#fff;border:0;border-radius:9px;padding:10px 15px;font:850 12px system-ui;cursor:pointer}
#page-sniper .sn-market-select{min-width:190px;max-width:100%;padding:9px 12px;border:1px solid #cbd5e1;border-radius:9px;background:#fff;color:#172033;font:750 12px system-ui}
#page-sniper .sn-wrap{position:relative;border:1px solid #dbe1e9;border-radius:16px;overflow:hidden;background:#fff;box-shadow:0 12px 34px #0f172a12,inset 0 0 0 1px #ffffff}
#page-sniper .sn-chartbar{position:absolute;z-index:4;top:9px;left:10px;right:10px;display:flex;align-items:center;gap:7px;pointer-events:none}
#page-sniper .sn-chartbar>*{pointer-events:auto}
#page-sniper .sn-chartmarket{position:relative}
#page-sniper .sn-cfd-toggle{padding:8px 11px;font-size:11px;box-shadow:0 2px 8px #0f172a18}
#page-sniper .sn-chartmenu,#page-sniper .sn-tfmenu{position:absolute;top:39px;left:0;z-index:8;padding:6px;background:#fff;border:1px solid #d6deea;border-radius:10px;box-shadow:0 8px 24px #0f172a24;min-width:170px}
#page-sniper .sn-chartmenu[hidden],#page-sniper .sn-tfmenu[hidden]{display:none}
#page-sniper .sn-market-select{min-width:185px;border:0;padding:8px;font-size:11px}
#page-sniper .sn-clock{border:1px solid #d5dce7;border-radius:9px;background:#fff;color:#1e293b;padding:8px 10px;font:850 11px system-ui;box-shadow:0 2px 8px #0f172a18;cursor:pointer}
#page-sniper .sn-tfmenu{left:0;min-width:75px;display:grid;gap:3px}
#page-sniper .sn-tfmenu button{border:0;border-radius:6px;background:#fff;color:#263247;padding:7px 12px;text-align:left;font:750 11px system-ui}
#page-sniper .sn-tfmenu button.on{background:#f7df91;color:#241a00}
#page-sniper .sn-chart-marketname{margin-left:auto;padding:6px 9px;border-radius:7px;background:#ffffffeb;color:#475569;font:750 10px system-ui;max-width:45%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#page-sniper .sn-settings{grid-template-columns:repeat(3,minmax(0,1fr))}
#page-sniper .sn-scanrow{padding:9px 10px;border:1px solid #e2e8f0;border-radius:10px;background:#f8fafc}
#page-sniper .sn-scan-toggle{display:inline-flex;align-items:center;gap:8px;font:800 11px system-ui;color:#263247;cursor:pointer}
#page-sniper .sn-scan-toggle input{position:absolute;opacity:0;width:1px;height:1px}
#page-sniper .sn-switch{width:34px;height:19px;border-radius:20px;background:#cbd5e1;position:relative;transition:.15s}
#page-sniper .sn-switch:after{content:'';position:absolute;top:3px;left:3px;width:13px;height:13px;border-radius:50%;background:white;transition:.15s}
#page-sniper .sn-scan-toggle input:checked+.sn-switch{background:#16a34a}
#page-sniper .sn-scan-toggle input:checked+.sn-switch:after{left:18px}

#page-sniper canvas{display:block;width:100%;height:min(66vh,560px);min-height:340px;touch-action:none;cursor:crosshair;background:#fff}
#page-sniper .sn-ctl{position:absolute;bottom:28px;left:10px;display:flex;gap:5px;z-index:2}
#page-sniper .sn-ctl button{width:32px;height:30px;border-radius:8px;border:1px solid #d4dbe5;background:#ffffffed;color:#273449;font:850 15px system-ui;cursor:pointer;padding:0;line-height:1;box-shadow:0 2px 6px #0f172a12}
#page-sniper .sn-ctl button.wide{width:auto;padding:0 10px;font-size:11px}
#page-sniper .sn-card{border:1px solid #e0e5ec;border-radius:14px;background:linear-gradient(180deg,#fff,#f8fafc);padding:12px 14px;display:grid;gap:8px;box-shadow:0 4px 16px #0f172a08}
#page-sniper .sn-sig{display:flex;gap:10px;align-items:center}
#page-sniper .sn-badge{min-width:78px;text-align:center;border-radius:10px;padding:10px 11px;font:900 15px system-ui;background:#e9edf3;color:#334155;flex:none}
#page-sniper .sn-badge.buy{background:linear-gradient(135deg,#22c55e,#15803d);color:#fff;box-shadow:0 3px 12px #22c55e30}
#page-sniper .sn-badge.sell{background:linear-gradient(135deg,#ef4444,#b91c1c);color:#fff;box-shadow:0 3px 12px #ef444430}
#page-sniper .sn-note{font:12px/1.45 system-ui;color:#64748b}
#page-sniper .sn-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:9px}
#page-sniper label.sn-f{display:grid;gap:4px;font:750 11px system-ui;color:#475569}
#page-sniper .sn-f input{background:#fff;border:1px solid #cbd5e1;border-radius:8px;color:#172033;padding:9px 10px;font:650 13px system-ui;width:100%;box-sizing:border-box}
#page-sniper .sn-go{border:0;border-radius:10px;padding:11px 16px;font:900 13px system-ui;cursor:pointer;color:#fff;background:linear-gradient(135deg,#22c55e,#15803d)}
#page-sniper .sn-go.stop{background:linear-gradient(135deg,#ef4444,#b91c1c)}
#page-sniper .sn-go:disabled{opacity:.45}
#page-sniper .sn-det{border:1px solid #dbe2ec;border-radius:11px;background:linear-gradient(180deg,#fff,#f8fafc);padding:8px 10px;margin-top:5px}#page-sniper .sn-det summary{cursor:pointer;list-style:none;display:inline-flex;align-items:center;gap:8px;border:1px solid #d5dce7;border-radius:9px;padding:8px 11px;background:#f8fafc;color:#243247;font:850 11px system-ui}#page-sniper .sn-det summary::-webkit-details-marker{display:none}#page-sniper .sn-det summary:before{content:'＋';display:inline-grid;place-items:center;width:18px;height:18px;border-radius:6px;background:#172338;color:#f5c842;font-size:13px}#page-sniper .sn-det[open] summary:before{content:'−'}#page-sniper .sn-card{border-color:#d7dee9;box-shadow:0 8px 24px #14213b0d}#page-sniper .sn-card:first-of-type{border-top:2px solid #d4a52c}#page-sniper .sn-marketbar{box-shadow:0 5px 18px #0f172a0d}#page-sniper .sn-chip{transition:transform .15s ease,box-shadow .15s ease}#page-sniper .sn-chip:active,#page-sniper .sn-go:active{transform:translateY(1px)}#page-sniper .sn-subhead{display:flex;align-items:center;gap:8px}#page-sniper .sn-subhead:before{content:'';width:4px;height:15px;border-radius:3px;background:#d4a52c}
#page-sniper .sn-trades-scroll{width:100%;overflow-x:auto;overscroll-behavior-x:contain;border:1px solid #e2e8f0;border-radius:10px;background:#fff}
#page-sniper table{width:100%;min-width:720px;border-collapse:collapse;font:12px system-ui;color:#263247;white-space:nowrap}
#page-sniper td,#page-sniper th{padding:9px 10px;text-align:left;border-bottom:1px solid #e8edf3}
#page-sniper th{position:sticky;top:0;background:#f1f5f9;color:#475569;font-size:10px;text-transform:uppercase;letter-spacing:.05em}
#page-sniper .up{color:#15803d}#page-sniper .dn{color:#dc2626}
#page-sniper .sn-subhead{font:850 13px system-ui;color:#243247}
#page-sniper .sn-logh{display:flex;align-items:center;justify-content:space-between;gap:8px}
#page-sniper .sn-logh .sn-chip{padding:5px 9px;font-size:10.5px}
#page-sniper .sn-logbox{max-height:280px;overflow:auto;border:1px solid #e2e8f0;border-radius:10px;background:#fff;padding:4px 9px;font:11.5px/1.45 ui-monospace,Menlo,Consolas,monospace;color:#263247;-webkit-overflow-scrolling:touch}
#page-sniper .sn-logbox>div{padding:4px 0;border-bottom:1px solid #eef2f6;word-break:break-word}
#page-sniper .sn-logbox>div:last-child{border-bottom:0}
#page-sniper .sn-logbox .lt{color:#94a3b8;margin-right:6px}
#page-sniper .sn-logbox .lk{display:inline-block;min-width:54px;font-weight:800;margin-right:6px}
#page-sniper .sn-logbox .k-OPEN{color:#0369a1}#page-sniper .sn-logbox .k-TP{color:#15803d}#page-sniper .sn-logbox .k-SL,#page-sniper .sn-logbox .k-ERR{color:#dc2626}
#page-sniper .sn-logbox .k-SIGNAL,#page-sniper .sn-logbox .k-START,#page-sniper .sn-logbox .k-STOP{color:#a16207}#page-sniper .sn-logbox .k-WARN{color:#c2410c}
#page-sniper .sn-logbox .k-CLOSE,#page-sniper .sn-logbox .k-REVERSE,#page-sniper .sn-logbox .k-INFO{color:#475569}
@media(max-width:520px){#page-sniper .sn{padding-left:8px;padding-right:8px}#page-sniper canvas{height:54vh;min-height:310px}#page-sniper .sn-settings{grid-template-columns:1fr 1fr}#page-sniper .sn-settings label:last-child{grid-column:1/-1}#page-sniper .sn-chart-marketname{font-size:9px;max-width:38%}}

/* ITC EA follows the site's selected theme. The light theme uses the app-wide light inversion. */
html[data-theme="dark"] #page-sniper{color:#e5e7eb}
html[data-theme="dark"] #page-sniper .sn-marketbar,
html[data-theme="dark"] #page-sniper .sn-card,
html[data-theme="dark"] #page-sniper .sn-det,
html[data-theme="dark"] #page-sniper .sn-trades-scroll{background:#111827;border-color:#374151;color:#e5e7eb}
html[data-theme="dark"] #page-sniper .sn-chip,
html[data-theme="dark"] #page-sniper .sn-clock,
html[data-theme="dark"] #page-sniper .sn-chartmenu,
html[data-theme="dark"] #page-sniper .sn-tfmenu,
html[data-theme="dark"] #page-sniper .sn-tfmenu button{background:#1f2937;border-color:#4b5563;color:#e5e7eb}
html[data-theme="dark"] #page-sniper .sn-market-select,
html[data-theme="dark"] #page-sniper .sn-f input{background:#0b1220;border-color:#4b5563;color:#f3f4f6}
html[data-theme="dark"] #page-sniper .sn-scanrow{background:#1f2937;border-color:#4b5563}
html[data-theme="dark"] #page-sniper .sn-scan-toggle,
html[data-theme="dark"] #page-sniper .sn-subhead,
html[data-theme="dark"] #page-sniper table{color:#e5e7eb}
html[data-theme="dark"] #page-sniper td,
html[data-theme="dark"] #page-sniper th{border-color:#374151}
html[data-theme="dark"] #page-sniper th{background:#1f2937;color:#cbd5e1}
html[data-theme="dark"] #page-sniper .sn-note,
html[data-theme="dark"] #page-sniper label.sn-f{color:#cbd5e1}
html[data-theme="dark"] #page-sniper .sn-wrap{background:#111827;border-color:#374151}
html[data-theme="dark"] #page-sniper canvas{background:#111827}
html[data-theme="dark"] #page-sniper .sn-logbox{background:#0b1220;border-color:#374151;color:#e5e7eb}
html[data-theme="dark"] #page-sniper .sn-logbox>div{border-color:#1f2937}
html[data-theme="dark"] #page-sniper .sn-logbox .k-OPEN{color:#38bdf8}html[data-theme="dark"] #page-sniper .sn-logbox .k-TP{color:#4ade80}html[data-theme="dark"] #page-sniper .sn-logbox .k-CLOSE,html[data-theme="dark"] #page-sniper .sn-logbox .k-REVERSE,html[data-theme="dark"] #page-sniper .sn-logbox .k-INFO{color:#cbd5e1}
#bCard .sn-row:has(#bRun){flex-wrap:wrap;gap:10px}#bRun,#bStop,#bCloseAll,#bSettingsBtn{flex:1 1 45%;min-height:56px;font-size:16px;font-weight:900;border-radius:12px}
#bCard.sn-hide-set #bMode,#bCard.sn-hide-set .sn-settings,#bCard.sn-hide-set .sn-scanrow,#bCard.sn-hide-set #bBalWrap,#bCard.sn-hide-set details.sn-det{display:none!important}
</style>
<div class="sn">
  <header class="sn-hero"><div class="sn-eyebrow">IMPERIUM TRADERS CLUB · CFD TERMINAL · BUILD 109</div><h2>ITC <span>EA.</span></h2><p>Use the chart as your trading guide. Its indicator signals help you identify where BUY and SELL opportunities may be forming across the selected timeframe. Study the direction, signal history and market structure before deciding whether to enter a trade.</p><p style="margin-top:8px;color:#f3d98f;max-width:760px">Prefer hands-free execution? The ITC EA can place and manage trades on your behalf through your connected, authorised MetaTrader 5 account. It follows the chart indicator direction, manages every position with its own take-profit and stop-loss, and continuously looks to refill available trade capacity while the signal remains valid. You stay in control: press Start to activate it or Stop to prevent new entries. Trading carries risk; signals are not guarantees. Test on a DEMO account before using real funds.</p></header>
  <div class="sn-wrap"><canvas id="snCanvas"></canvas>
    <div class="sn-chartbar"><div class="sn-chartmarket"><button class="sn-cfd-toggle" id="snCfdToggle" type="button" aria-expanded="false">CFDs ▾</button><div id="snCfdMenu" class="sn-chartmenu" hidden><select class="sn-market-select" id="snMarket" aria-label="Select CFD market"><option value="XAU">XAU/USD · Gold</option><option value="BTC">BTC/USD · Bitcoin</option><option value="GBP">GBP/USD</option><option value="V75">Volatility 75 (1-second)</option><option value="V100">Volatility 100</option></select></div></div><button class="sn-clock" id="snTfToggle" type="button" aria-label="Choose chart timeframe" aria-expanded="false">◷ <span id="snTfLabel">1H</span></button><div id="snTfMenu" class="sn-tfmenu" hidden></div><span class="sn-chart-marketname" id="snMarketHint">XAU/USD · Gold</span></div>
    <div class="sn-ctl"><button id="snZm" type="button" aria-label="Zoom out">−</button><button id="snZp" type="button" aria-label="Zoom in">+</button><button id="snNow" class="wide" type="button">Latest</button></div></div>
  <div class="sn-card"><div class="sn-sig"><div class="sn-badge" id="snBadge">WAIT</div><div style="min-width:0"><div id="snWhy" style="font:750 13px system-ui;color:#243247">Loading the chart…</div><div class="sn-note" id="snPlan"></div></div></div>
    <div class="sn-note" id="snStatus"></div></div>
  <div class="sn-card sn-hide-set" id="bCard">
    <div class="sn-row"><b style="font:900 14px system-ui;color:#f5c842">ITC EA · Automated Trader</b><span class="sn-note" id="bState"></span></div>
    <div class="sn-row" id="bMode"></div>
    <div class="sn-grid sn-settings"><label class="sn-f" style="display:none">Lot size per position<input id="bLot" type="number" min="0.001" max="1.00" step="0.01" value="0.01"></label><label class="sn-f" style="display:none">Take profit per position<input id="bTPMoney" type="number" min="0.01" step="0.25" value="1"></label><label class="sn-f" style="display:none">Stop loss per position<input id="bSLMoney" type="number" min="0.01" step="0.25" value="3"></label><label class="sn-f">Max open risk · % of equity<input id="bRisk" type="number" min="1" max="50" step="1" value="20"></label><label class="sn-f">Seconds between entries<input id="bGap" type="number" min="0.5" max="60" step="0.5" value="1"></label></div>
    <div class="sn-row sn-scanrow"><label class="sn-scan-toggle"><input id="bScan" type="checkbox"> <span class="sn-switch"></span> Scan & trade multiple markets</label><span class="sn-note">Off by default · scans all supported CFDs when enabled</span></div>
    <div class="sn-row sn-scanrow" style="display:none"><label class="sn-scan-toggle"><input id="bAdapt" type="checkbox"> <span class="sn-switch"></span> Smart switching · follow the side that is winning</label></div>
    <div class="sn-row sn-scanrow" style="display:none"><label class="sn-scan-toggle"><input id="bMix" type="checkbox"> <span class="sn-switch"></span> Mix both sides · pullback trades</label></div>
    <div class="sn-note" id="bAdaptNote" style="display:none">Smart switching reads candlestick patterns, momentum and its own recent losses. When the current side keeps losing and the other side is moving into profit, it cuts the losing trades, lets the winners run to take profit and switches. Mix both sides also opens short pullback trades against the main direction. Lot size never increases after a loss.</div>
    <div class="sn-grid" id="bBalWrap"><label class="sn-f">Practice balance ($)<input id="bBal" type="number" min="10" step="10" value="1500"></label></div>
    <div class="sn-row"><button class="sn-go" id="bRun" type="button">Activate</button><button class="sn-go stop" id="bStop" type="button" disabled>Stop</button><button class="sn-chip" id="bCloseAll" type="button">Close all</button><button class="sn-chip" id="bSettingsBtn" type="button" aria-expanded="false">⚙ Settings</button></div><div class="sn-row sn-scanrow" id="bCloud" style="display:none"><b style="font:850 12px system-ui">☁ 24/7 on server</b><button class="sn-chip" id="bCloudGo" type="button">Run 24/7</button><button class="sn-chip" id="bCloudStop" type="button" disabled>Stop server</button><span class="sn-note" id="bCloudNote" style="flex-basis:100%"></span></div><div id="bAlert" role="status" style="display:none;margin:8px 0 0;padding:9px 11px;border-radius:10px;font:700 12px/1.4 system-ui;border:1px solid #f59e0b55;background:#f59e0b18;color:#b45309"></div>
    <div class="sn-note" id="bInfo" style="display:none"></div><div class="sn-note" id="bCapacityNote" style="display:none">How many positions the EA may hold = (Max open risk % × equity) ÷ stop loss per position. It grows as equity grows and shrinks as it falls. Positions are opened one at a time, spaced by the entry interval, never all at once.</div>
    <div class="sn-row" id="bStats" style="font:800 13px system-ui;color:#243247"></div>
    <div class="sn-subhead">Open trades · swipe horizontally to see all details</div>
    <div class="sn-trades-scroll" tabindex="0" aria-label="Scrollable open trades table"><table><thead><tr><th>Market</th><th>Side</th><th>Lot size</th><th>Entry</th><th>Stop loss</th><th>Take profit</th><th>Floating P/L</th></tr></thead><tbody id="bPos"></tbody></table></div>
    <details class="sn-det"><summary>Connect MT5 · Deriv CFD account</summary>
      <div class="sn-note" style="margin:6px 0">Supported broker: <b>Deriv only</b>. In Deriv Trader’s Hub, open CFDs, create your MT5 account, then copy the MT5 login ID and exact server shown under Account details. Use the separate MT5 master trading password — not your main Deriv website password. ITC sends it securely to the backend for the MT5 connection and does not save it in the website.</div>
      <div class="sn-grid">
        <label class="sn-f">Broker<input id="mBroker" type="text" value="Deriv" readonly></label>
        <label class="sn-f">Deriv MT5 account number / login<input id="mLogin" type="text" inputmode="numeric" autocomplete="off" placeholder="MT5 login ID"></label>
        <label class="sn-f">Deriv MT5 server<input id="mServer" type="text" list="derivMt5Servers" autocomplete="off" placeholder="Exact server from Trader’s Hub"></label>
        <datalist id="derivMt5Servers"><option value="Deriv-Demo"></option><option value="Deriv-Server"></option><option value="Deriv-Server-02"></option><option value="Deriv-Server-03"></option><option value="DerivBVI-Demo"></option><option value="DerivBVI-Server"></option><option value="DerivBVI-Server-02"></option><option value="DerivBVI-Server-03"></option><option value="DerivFX-Demo"></option><option value="DerivFX-Server"></option><option value="DerivFX-Server-02"></option><option value="DerivFX-Server-03"></option><option value="DerivMU-Demo"></option><option value="DerivMU-Server"></option><option value="DerivSVG-Demo"></option><option value="DerivSVG-Server"></option><option value="DerivSVG-Server-02"></option><option value="DerivSVG-Server-03"></option><option value="DerivVU-Demo"></option><option value="DerivVU-Server"></option><option value="DerivVU-Server-02"></option><option value="DerivVU-Server-03"></option><option value="DerivKY-Demo"></option><option value="DerivKY-Server"></option><option value="DerivKY-Server-02"></option><option value="DerivKY-Server-03"></option><option value="DerivMT-Demo"></option><option value="DerivMT-Server"></option><option value="DerivMT-Server-02"></option><option value="DerivMT-Server-03"></option><option value="DerivUAE-Demo"></option><option value="DerivUAE-Server"></option><option value="DerivUAE-Server-02"></option><option value="DerivUAE-Server-03"></option></datalist>
        <label class="sn-f">MT5 master trading password<input id="mPassword" type="password" autocomplete="new-password" placeholder="Your separate MT5 password"></label>
      </div>
      <div class="sn-row" style="margin-top:8px"><button class="sn-chip" id="mTest" type="button">Connect / test Deriv MT5</button><button class="sn-chip" id="mDisconnect" type="button">Remove connection</button><span class="sn-note" id="mMsg" role="status"></span></div>
    </details>
  </div>
</div>`;

  const $ = s => page.querySelector(s);
  const cv = $('#snCanvas'), ctx = cv.getContext('2d');
  const num = (id, d) => { const v = Number($(id).value); return Number.isFinite(v) && v > 0 ? v : d; };

  // ---------- state ----------
  let cur = { pair: 'XAU', tf: 3600 }, candles = [], candles5 = [], ws = null, subId = null, subId5 = null, token = 0, token5 = 0, reqN = 0, status = 'Connecting…';
  const HTF = { 60: 3600, 300: 3600, 1800: 14400, 3600: 14400, 14400: 86400 }, HNAME = { 3600: '1H', 14400: '4H', 86400: '1D' };
  let candlesH = [], subIdH = null, tokenH = 0; const sigsH = new Map();
  let zoom = 90, off = 0, A = null, started = false, hover = null;
  const base = () => (cur.tf === 60 ? candles5 : candles);   // the 1m chart trades the 5m indicator
  const sigs = new Map();                        // candle open time -> signal found on that closed candle
  try {
    const s = JSON.parse(localStorage.getItem(LS) || '{}');
    if (PAIRS[s.pair]) cur.pair = s.pair; if (TFS.some(t => t[1] === s.tf)) cur.tf = s.tf; if (s.zoom >= 15 && s.zoom <= 300) zoom = s.zoom;
  } catch (_) {}
  const save = () => { try { localStorage.setItem(LS, JSON.stringify({ pair: cur.pair, tf: cur.tf, zoom })); } catch (_) {} };

  // ---------- chart feed (own public connection) ----------
  const send = o => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); };
  function connect() {
    try { ws = new WebSocket(WS_URL); } catch (_) { status = 'Chart feed unavailable.'; paintInfo(); return; }
    ws.onopen = () => { status = 'Live'; load(); };
    ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch (_) { return; } onMsg(m); };
    ws.onclose = () => { status = 'Reconnecting…'; paintInfo(); setTimeout(connect, 2500); };
    ws.onerror = () => {};
  }
  function load() {
    if (!ws || ws.readyState !== 1) return;
    if (subId) { send({ forget: subId }); subId = null; }
    if (subId5) { send({ forget: subId5 }); subId5 = null; }
    if (subIdH) { send({ forget: subIdH }); subIdH = null; }
    candlesH = []; sigsH.clear(); tokenH = 0;
    candles = []; candles5 = []; sigs.clear(); off = 0; A = null; token = ++reqN; token5 = 0; status = 'Loading ' + PAIRS[cur.pair].name + '…'; paintInfo(); draw();
    const req = (g, id) => send({ ticks_history: PAIRS[cur.pair].sym, adjust_start_time: 1, count: 300, end: 'latest', style: 'candles', granularity: g, subscribe: 1, req_id: id });
    req(cur.tf, token);
    if (cur.tf === 60) { token5 = ++reqN; req(300, token5); }
    if (HTF[cur.tf]) { tokenH = ++reqN; req(HTF[cur.tf], tokenH); }
  }
  const mapC = list => (list || []).map(c => ({ t: Number(c.epoch), o: +c.open, h: +c.high, l: +c.low, c: +c.close }));
  function onMsg(m) {
    if (m.error) { if (m.echo_req && m.echo_req.ticks_history) { status = 'Chart feed: ' + (m.error.message || 'error'); paintInfo(); } return; }
    if (m.msg_type === 'candles' && m.echo_req) {
      const id = m.echo_req.req_id;
      if (id === tokenH && tokenH) { subIdH = (m.subscription && m.subscription.id) || null; candlesH = mapC(m.candles); rebuildH(); refresh(); return; }
      if (id === token) { subId = (m.subscription && m.subscription.id) || null; candles = mapC(m.candles); }
      else if (id === token5) { subId5 = (m.subscription && m.subscription.id) || null; candles5 = mapC(m.candles); }
      else return;
      if (candles.length && (cur.tf !== 60 || candles5.length)) { status = 'Live'; rebuildSigs(); refresh(); }
      return;
    }
    if (m.msg_type === 'ohlc' && m.ohlc) {
      const o = m.ohlc; if (o.symbol !== PAIRS[cur.pair].sym) return; const g = Number(o.granularity);
      const upd = (arr, onNew) => {
        if (!arr.length) return; const t = Number(o.open_time), c = { t, o: +o.open, h: +o.high, l: +o.low, c: +o.close }, last = arr[arr.length - 1];
        if (t === last.t) arr[arr.length - 1] = c; else if (t > last.t) { arr.push(c); if (arr.length > 400) arr.shift(); if (onNew) onNew(); }
      };
      if (g === cur.tf) upd(candles, cur.tf === 60 ? null : addClosedSignal);
      else if (cur.tf === 60 && g === 300) upd(candles5, addClosedSignal);
      if (HTF[cur.tf] && g === HTF[cur.tf]) upd(candlesH, rebuildH);
      refresh();
    }
  }

  // ---------- analysis: pivots, support/resistance zones, trend lines, signals ----------
  const atrOf = (cs, n = 14) => { let s = 0, k = 0; for (let i = Math.max(1, cs.length - n); i < cs.length; i++) { const p = cs[i - 1], c = cs[i]; s += Math.max(c.h - c.l, Math.abs(c.h - p.c), Math.abs(c.l - p.c)); k++; } return k ? s / k : 0; };
  function pivots(cs, k = 3) {
    const out = [];
    for (let i = k; i < cs.length - k; i++) {
      let hi = true, lo = true;
      for (let j = 1; j <= k; j++) { if (cs[i].h <= cs[i - j].h || cs[i].h <= cs[i + j].h) hi = false; if (cs[i].l >= cs[i - j].l || cs[i].l >= cs[i + j].l) lo = false; }
      if (hi) out.push({ i, p: cs[i].h, t: 'H' }); if (lo) out.push({ i, p: cs[i].l, t: 'L' });
    }
    return out;
  }
  function zonesOf(cs, piv, atr) {
    const pts = piv.filter(x => x.i >= cs.length - 220).sort((a, b) => a.p - b.p), tol = atr * 0.6, cl = [];
    for (const x of pts) { const z = cl[cl.length - 1]; if (z && x.p - z.hi <= tol) { z.hi = x.p; z.n++; } else cl.push({ lo: x.p, hi: x.p, n: 1 }); }
    const pad = atr * 0.15, min = atr * 0.3;
    return cl.filter(z => z.n >= 2).map(z => { let lo = z.lo - pad, hi = z.hi + pad; if (hi - lo < min) { const m = (hi + lo) / 2; lo = m - min / 2; hi = m + min / 2; } return { lo, hi, n: z.n }; });
  }
  const lineAt = (l, i) => l.p1 + l.s * (i - l.i1);
  function trendLine(cs, pv, type, atr) {
    pv = pv.filter(x => x.t === type && x.i >= cs.length - 150);
    for (let a = pv.length - 1; a > 0; a--) for (let b = a - 1; b >= Math.max(0, a - 3); b--) {
      const p1 = pv[b], p2 = pv[a]; if (p2.i - p1.i < 6) continue;
      const s = (p2.p - p1.p) / (p2.i - p1.i); let ok = true;
      for (let i = p1.i; i < cs.length; i++) { const v = p1.p + s * (i - p1.i); if (type === 'L' ? cs[i].c < v - atr * 0.25 : cs[i].c > v + atr * 0.25) { ok = false; break; } }
      if (ok) return { i1: p1.i, p1: p1.p, s };
    }
    return null;
  }
  function analyze(cs) {
    const atr = atrOf(cs), piv = pivots(cs);
    return { atr, zones: zonesOf(cs, piv, atr), sup: trendLine(cs, piv, 'L', atr), res: trendLine(cs, piv, 'H', atr) };
  }
  function signalAt(cs, j) {
    const sub = cs.slice(0, j + 1); if (sub.length < 40) return null;
    const a = analyze(sub), c = sub[j], p = sub[j - 1], atr = a.atr; if (!atr) return null;
    const tol = atr * 0.35, rng = c.h - c.l || 1e-9, body = Math.abs(c.c - c.o), out = [];
    const bull = c.c > c.o && (c.c - c.l) / rng >= 0.6, bear = c.c < c.o && (c.h - c.c) / rng >= 0.6;
    if (bull) {
      a.zones.forEach(z => { if (z.n >= 3 && c.l <= z.hi + tol && c.l >= z.lo - tol * 1.5 && c.c > z.lo) out.push({ side: 'BUY', why: 'Bounce off support zone', q: z.n, sl: Math.min(c.l, z.lo) - atr * 0.2 }); });
      if (a.sup && a.sup.s >= -atr * 0.02) { const v = lineAt(a.sup, j); if (c.l <= v + tol && c.l >= v - tol * 1.5 && c.c > v) out.push({ side: 'BUY', why: 'Bounce off rising trend line', q: 2, sl: Math.min(c.l, v) - atr * 0.2 }); }
    }
    if (bear) {
      a.zones.forEach(z => { if (z.n >= 3 && c.h >= z.lo - tol && c.h <= z.hi + tol * 1.5 && c.c < z.hi) out.push({ side: 'SELL', why: 'Rejection at resistance zone', q: z.n, sl: Math.max(c.h, z.hi) + atr * 0.2 }); });
      if (a.res && a.res.s <= atr * 0.02) { const v = lineAt(a.res, j); if (c.h >= v - tol && c.h <= v + tol * 1.5 && c.c < v) out.push({ side: 'SELL', why: 'Rejection at falling trend line', q: 2, sl: Math.max(c.h, v) + atr * 0.2 }); }
    }
    if (body >= atr * 0.6) a.zones.filter(z => z.n >= 3).forEach(z => {
      if (c.c > c.o && c.c > z.hi + atr * 0.1 && p.c <= z.hi) out.push({ side: 'BUY', why: 'Breakout above resistance', q: z.n, sl: z.lo });
      if (c.c < c.o && c.c < z.lo - atr * 0.1 && p.c >= z.lo) out.push({ side: 'SELL', why: 'Breakdown below support', q: z.n, sl: z.hi });
    });
    // Hidden EMA 20 is a directional filter: BUY signals must be above it; SELL signals below it.
    let ema = sub[0].c; const kEma = 2 / 21; for (let i = 1; i < sub.length; i++) ema = sub[i].c * kEma + ema * (1 - kEma);
    const aligned = out.filter(x => x.side === 'BUY' ? c.c >= ema : c.c <= ema);
    if (!aligned.length) return null; aligned.sort((x, y) => y.q - x.q);
    const best = aligned[0], buy = best.side === 'BUY', price = c.c;
    const z = buy ? a.zones.filter(z => z.n >= 2 && z.lo > price + atr * 0.8).sort((x, y) => x.lo - y.lo)[0] : a.zones.filter(z => z.n >= 2 && z.hi < price - atr * 0.8).sort((x, y) => y.hi - x.hi)[0];
    const tgt = z ? (buy ? z.lo : z.hi) : price + (buy ? 1 : -1) * 1.5 * atr, d = Math.max(0.5 * atr, Math.min(2.5 * atr, Math.abs(price - best.sl)));
    return { ...best, sl: price - (buy ? 1 : -1) * d, tgt, i: j, t: c.t, price, atr };
  }
  const selectedSignal = (cs,j) => signalAt(cs,j);

  // a signal is only kept if it is strong, and never closer than 8 candles to the previous one
  const markT = t => (cur.tf === 60 ? t + 240 : t);
  function rebuildSigs() { sigs.clear(); const B = base(); let lastJ = -99; for (let j = 40; j <= B.length - 2; j++) { if (j - lastJ < 8) continue; const s = selectedSignal(B, j); if (s) { s.mt = markT(s.t); sigs.set(s.t, s); lastJ = j; } } }
  // Higher-timeframe indicator: the same BUY/SELL logic run on the next higher chart (shown on the lower chart as outlined tags)
  function rebuildH() { sigsH.clear(); if (candlesH.length < 45) return; let lastJ = -99; for (let j = 40; j <= candlesH.length - 2; j++) { if (j - lastJ < 8) continue; const sg = signalAt(candlesH, j); if (sg) { sigsH.set(sg.t, sg); lastJ = j; } } }
  const lastH = () => { let b = null; sigsH.forEach(x => { if (!b || x.t > b.t) b = x; }); return b; };
  function addClosedSignal() { const B = base(), j = B.length - 2; if (j < 40) return; const l = lastSignal(), li = l ? B.findIndex(c => c.t === l.t) : -99; if (j - li < 8) return; const s = selectedSignal(B, j); if (s) { s.mt = markT(s.t); sigs.set(s.t, s); } }
  const lastSignal = () => { let b = null; sigs.forEach(s => { if (!b || s.t > b.t) b = s; }); return b; };
  // Immediate START fallback: derive a direction from the selected timeframe's EMA trend
  // when the loaded history has no explicit support/resistance signal. This avoids a
  // 'waiting for signal' dead-end while keeping entry logic indicator-based (not candle patterns).
  function currentTrendBias() {
    const B = base(), j = B.length - 2; if (j < 40) return null;
    let e20 = B[0].c, e50 = B[0].c, prev20 = e20, prev50 = e50;
    const k20 = 2 / 21, k50 = 2 / 51;
    for (let i = 1; i <= j; i++) {
      prev20 = e20; prev50 = e50;
      e20 = B[i].c * k20 + e20 * (1 - k20);
      e50 = B[i].c * k50 + e50 * (1 - k50);
    }
    const c = B[j], buy = (e20 >= e50 && e20 >= prev20) || (c.c >= e20);
    const side = buy ? 'BUY' : 'SELL', atr = atrOf(B.slice(0, j + 1));
    if (!atr) return null;
    return { side, why: 'Immediate START · EMA trend direction', q: 1, price: c.c, atr, sl: c.c + (buy ? -1 : 1) * atr, tgt: c.c + (buy ? 1 : -1) * atr * 1.5, i: j, t: c.t, mt: markT(c.t) };
  }
  function pruneSignals() {
    // Keep historical BUY/SELL markers visible. Only cap memory for very long sessions;
    // old signals remain valid directional references for START until a newer signal appears.
    const keys=[...sigs.keys()].sort((a,b)=>a-b);
    if(keys.length>250) keys.slice(0,keys.length-250).forEach(k=>sigs.delete(k));
  }

  // what happened after a signal: did price reach its target first, or its stop?
  function outcome(s) {
    if (s.out && s.out.done) return s.out;
    const i0 = candles.findIndex(c => c.t === s.mt); if (i0 < 0) return null; const buy = s.side === 'BUY';
    let r = { done: false, i: candles.length - 1, p: candles[candles.length - 1].c, hit: null };
    for (let i = i0 + 1; i < candles.length; i++) {
      const c = candles[i], tg = buy ? c.h >= s.tgt : c.l <= s.tgt, st = buy ? c.l <= s.sl : c.h >= s.sl;
      if (st) { r = { done: true, i, p: s.sl, hit: false, reason: 'stop' }; break; }
      if (tg) { r = { done: true, i, p: s.tgt, hit: true, reason: 'target' }; break; }
      // Remove a setup early when price closes decisively against its direction.
      const invalid = buy ? c.c <= s.price - 0.45 * s.atr : c.c >= s.price + 0.45 * s.atr;
      if (invalid) { r = { done: true, i, p: c.c, hit: false, reason: 'invalidated' }; break; }
      if (i - i0 >= 12) { r = { done: true, i, p: c.c, hit: false, reason: 'stale' }; break; }
    }
    s.out = r; return r;
  }
  // the signal that is still worth trading: recent, price has not broken its stop and has not run away from it
  function activeBias() {
    const s = lastSignal(), B = base(), n = B.length; if (!s || !n || !candles.length) return null; const result = outcome(s); if (result && result.done) return null;
    const idx = B.findIndex(c => c.t === s.t), price = candles[candles.length - 1].c; if (idx < 0 || (n - 2) - idx > 6) return null;
    if (s.side === 'BUY') return price > s.sl && price < s.price + 2 * s.atr ? s : null;
    return price < s.sl && price > s.price - 2 * s.atr ? s : null;
  }

  // ---------- drawing ----------
  const fmt = v => Number(v).toFixed(PAIRS[cur.pair].dec);
  const geo = () => { const W = cv.clientWidth, H = cv.clientHeight, axis = 64, padT = 58, padB = 22, cw = W - axis, N = Math.max(15, Math.min(300, Math.round(zoom))), bw = (cw - 34) / N, n = candles.length, end = n - 1 - Math.max(0, Math.min(off, Math.max(0, n - 10))), start = end - N + 1; return { W, H, axis, padT, padB, cw, N, bw, n, end, start }; };
  const tfLabel = (t, step) => { const d = new Date(t * 1000); return step >= 86400 || (d.getHours() === 0 && d.getMinutes() === 0) ? d.toLocaleDateString([], { day: '2-digit', month: 'short' }) : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false }); };
  function draw() {
    pruneSignals();
    const dpr = window.devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight; if (!W || !H) return;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    const darkTheme = document.documentElement.dataset.theme !== 'light'; ctx.fillStyle = darkTheme ? '#111827' : '#ffffff'; ctx.fillRect(0, 0, W, H);
    const g = geo(), { axis, padT, padB, cw, N, bw, n, end, start } = g; ctx.textBaseline = 'middle';
    // watermark
    ctx.fillStyle = 'rgba(180,135,30,.075)'; ctx.font = '900 34px system-ui'; ctx.textAlign = 'center'; ctx.fillText(PAIRS[cur.pair].name, cw / 2, H / 2); ctx.textAlign = 'left';
    if (!n) { ctx.fillStyle = darkTheme ? '#9ca3af' : '#64748b'; ctx.font = '13px system-ui'; ctx.fillText(status, 14, 58); return; }
    let hi = -Infinity, lo = Infinity; for (let i = Math.max(0, start); i <= end; i++) { hi = Math.max(hi, candles[i].h); lo = Math.min(lo, candles[i].l); }
    const PB = positions().filter(p => p.pair === cur.pair), BK = {};
    ['BUY', 'SELL'].forEach(sd => { const G = PB.filter(p => p.side === sd); if (!G.length) return; const lots = G.reduce((a, p) => a + p.lot, 0), buy = sd === 'BUY', tps = G.map(p => p.tp).filter(v => v > 0), sls = G.map(p => p.sl).filter(v => v > 0), avg = G.reduce((a, p) => a + p.entry * p.lot, 0) / lots;
      BK[sd] = { G, avg, pnl: G.reduce((a, p) => a + (p.pnl || 0), 0), tpNear: tps.length ? (buy ? Math.min(...tps) : Math.max(...tps)) : 0, tpFar: tps.length ? (buy ? Math.max(...tps) : Math.min(...tps)) : 0, slNear: sls.length ? (buy ? Math.max(...sls) : Math.min(...sls)) : 0, slFar: sls.length ? (buy ? Math.min(...sls) : Math.max(...sls)) : 0 };
      [BK[sd].avg, BK[sd].tpNear, BK[sd].slNear].forEach(v => { if (v > 0) { hi = Math.max(hi, v); lo = Math.min(lo, v); } }); });
    const padP = (hi - lo) * 0.1 || 1; hi += padP; lo -= padP;
    const X = i => (i - start + 0.5) * bw, Y = p => padT + (hi - p) / (hi - lo) * (H - padT - padB), dec = PAIRS[cur.pair].dec;
    // grid + price axis
    ctx.font = '10px system-ui'; ctx.lineWidth = 1;
    for (let k = 0; k <= 6; k++) { const p = lo + (hi - lo) * k / 6, y = Math.round(Y(p)) + .5; ctx.strokeStyle = 'rgba(51,65,85,.11)'; ctx.setLineDash([2, 4]); ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(cw, y); ctx.stroke(); ctx.setLineDash([]); ctx.fillStyle = darkTheme ? '#9ca3af' : '#64748b'; ctx.fillText(p.toFixed(dec), cw + 6, y); }
    // time axis
    const need = (80 / bw) * cur.tf, step = [60, 300, 900, 1800, 3600, 7200, 14400, 21600, 43200, 86400, 172800, 604800].find(v => v >= need) || 604800; ctx.fillStyle = darkTheme ? '#9ca3af' : '#64748b'; ctx.textAlign = 'center';
    for (let i = Math.max(0, start); i <= end; i++) if (candles[i].t % step === 0) { const x = X(i); ctx.strokeStyle = 'rgba(51,65,85,.07)'; ctx.beginPath(); ctx.moveTo(x, padT); ctx.lineTo(x, H - padB); ctx.stroke(); ctx.fillText(tfLabel(candles[i].t, step), x, H - 9); }
    ctx.textAlign = 'left';
    // candles
    for (let i = Math.max(0, start); i <= end; i++) {
      const c = candles[i], x = X(i), up = c.c >= c.o, col = up ? GREEN : RED, w = Math.max(1, bw * 0.66), y1 = Y(Math.max(c.o, c.c)), y2 = Y(Math.min(c.o, c.c)), bh = Math.max(1, y2 - y1);
      ctx.strokeStyle = col; ctx.lineWidth = Math.max(1, Math.min(1.6, bw * 0.12)); ctx.beginPath(); ctx.moveTo(x, Y(c.h)); ctx.lineTo(x, Y(c.l)); ctx.stroke();
      const gr = ctx.createLinearGradient(0, y1, 0, y1 + bh); gr.addColorStop(0, up ? '#34d673' : '#f46060'); gr.addColorStop(1, up ? '#169a4c' : '#c22f2f'); ctx.fillStyle = gr; ctx.fillRect(x - w / 2, y1, w, bh);
    }
    // EMA 50 (blue) and EMA 20 (green) trend lines
    const emaLine = (len, col, w) => { const k = 2 / (len + 1); let e = candles[0].c, on = false; ctx.beginPath(); for (let i = 0; i < n; i++) { if (i) e = candles[i].c * k + e * (1 - k); if (i < start - 1 || i > end) continue; const x = X(i), y = Y(e); if (!on) { ctx.moveTo(x, y); on = true; } else ctx.lineTo(x, y); } ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineJoin = 'round'; ctx.stroke(); };
    ctx.save(); ctx.beginPath(); ctx.rect(0, padT, cw, H - padT - padB); ctx.clip(); emaLine(50, 'rgba(56,189,248,.85)', 1.2); emaLine(20, '#22c55e', 1.9); ctx.restore();
    // open basket: profit / loss zones, average entry, nearest TP and SL, one dot per position
    const yy = v => Math.max(padT + 2, Math.min(H - padB - 2, Y(v)));
    Object.keys(BK).forEach(sd => {
      const b = BK[sd], buy = sd === 'BUY', col = buy ? '#16a34a' : '#dc2626'; ctx.save(); ctx.beginPath(); ctx.rect(0, padT, cw, H - padT - padB); ctx.clip();
      if (b.tpFar) { ctx.fillStyle = 'rgba(34,197,94,.075)'; const y1 = yy(b.avg), y2 = yy(b.tpFar); ctx.fillRect(0, Math.min(y1, y2), cw, Math.abs(y2 - y1)); }
      if (b.slFar) { ctx.fillStyle = 'rgba(239,68,68,.065)'; const y1 = yy(b.avg), y2 = yy(b.slFar); ctx.fillRect(0, Math.min(y1, y2), cw, Math.abs(y2 - y1)); }
      const hl = (v, c, dash, lab) => { const y = Math.round(yy(v)) + .5; ctx.strokeStyle = c; ctx.lineWidth = 1.2; ctx.setLineDash(dash); ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(cw, y); ctx.stroke(); ctx.setLineDash([]); ctx.fillStyle = c; ctx.font = '800 9px system-ui'; ctx.textAlign = 'left'; ctx.fillText(lab + ' ' + v.toFixed(dec), 6, y + (lab === 'TP' ? (buy ? -7 : 8) : (buy ? 8 : -7))); };
      if (b.tpNear) hl(b.tpNear, '#16a34a', [3, 3], 'TP'); if (b.slNear) hl(b.slNear, '#dc2626', [3, 3], 'SL'); hl(b.avg, col, [7, 3], 'AVG');
      b.G.forEach(p => { const ts = p.t0 || p.openedAt; if (!ts) return; let i = -1; for (let k = n - 1; k >= 0; k--) if (candles[k].t <= ts) { i = k; break; } if (i < start || i > end) return; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(X(i), Y(p.entry), 2.8, 0, 6.283); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.stroke(); });
      ctx.restore();
      const lab = sd + ' ×' + b.G.length + ' · ' + money(b.pnl), tw = ctx.measureText(lab).width + 14, yl = Math.max(padT + 9, Math.min(H - padB - 9, Y(b.avg))); ctx.font = '800 10px system-ui'; const tw2 = ctx.measureText(lab).width + 14;
      ctx.fillStyle = b.pnl >= 0 ? '#15803d' : '#b91c1c'; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(cw - tw2 - 6, yl - 9, tw2, 18, 6) : ctx.rect(cw - tw2 - 6, yl - 9, tw2, 18); ctx.fill(); ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.fillText(lab, cw - tw2 + 1, yl + .5);
    });
    // closed trades from the activity log: where each one exited and what it made
    { const done = eaLog.filter(e => e.pair === cur.pair && e.price && e.t && typeof e.pnl === 'number').slice(-40); ctx.save(); ctx.beginPath(); ctx.rect(0, padT, cw, H - padT - padB); ctx.clip();
      done.forEach((e, q) => { let i = -1; for (let k = n - 1; k >= 0; k--) if (candles[k].t <= e.t) { i = k; break; } if (i < start || i > end) return; const x = X(i), y = Y(e.price), w = e.pnl >= 0; ctx.fillStyle = w ? '#0ea5e9' : '#ef4444'; ctx.beginPath(); ctx.moveTo(x, y - 4.5); ctx.lineTo(x + 4.5, y); ctx.lineTo(x, y + 4.5); ctx.lineTo(x - 4.5, y); ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.stroke(); if (q >= done.length - 14) { ctx.font = '800 8.5px system-ui'; ctx.textAlign = 'center'; ctx.fillStyle = w ? '#0284c7' : '#dc2626'; ctx.fillText((e.pnl >= 0 ? '+' : '') + e.pnl.toFixed(2), x, y - 10); } }); ctx.restore(); ctx.textAlign = 'left'; }
    // BUY / SELL signals (past ones included) with a line to where each one ended
    const act = activeBias(), list = [...sigs.values()].sort((a, b) => a.t - b.t);
    list.forEach(s => {
      const i0 = candles.findIndex(c => c.t === s.mt); if (i0 < 0 || i0 > end) return; const r = outcome(s); if (!r || r.i < start) return;
      const x1 = X(i0), y1 = Y(s.price), x2 = X(Math.min(r.i, end)), y2 = r.i > end ? y1 + (Y(r.p) - y1) * (end - i0) / Math.max(1, r.i - i0) : Y(r.p);
      ctx.save(); ctx.lineWidth = 1.8;
      if (r.hit === true) { ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 2; } else if (r.hit === false) { ctx.strokeStyle = 'rgba(239,68,68,.8)'; ctx.setLineDash([4, 3]); } else { ctx.strokeStyle = 'rgba(200,210,235,.5)'; ctx.setLineDash([2, 4]); }
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.setLineDash([]);
      // Entry and exit pins make the signal's full trade path readable at a glance.
      ctx.fillStyle = s.side === 'BUY' ? '#16a34a' : '#dc2626'; ctx.beginPath(); ctx.arc(x1, y1, 4.2, 0, 6.283); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(x1, y1, 4.2, 0, 6.283); ctx.stroke();
      if (r.done && r.i <= end) {
        const exCol = r.hit === true ? '#0284c7' : r.hit === false ? '#dc2626' : '#64748b';
        ctx.fillStyle = exCol; ctx.beginPath(); ctx.arc(x2, y2, 4.5, 0, 6.283); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.4; ctx.stroke();
        ctx.font = '800 9px system-ui'; ctx.textAlign = 'center'; ctx.fillStyle = exCol; ctx.fillText(r.hit === true ? 'TP EXIT' : r.hit === false ? 'SL EXIT' : 'EXIT', x2, Math.max(padT + 9, Math.min(H - padB - 9, y2 - 10)));
      }
      ctx.font = '800 9px system-ui'; ctx.textAlign = 'left'; ctx.fillStyle = s.side === 'BUY' ? '#15803d' : '#b91c1c';
      if (x1 >= 0 && x1 <= cw - 44) ctx.fillText('ENTRY', x1 + 6, Math.max(padT + 8, Math.min(H - padB - 8, y1 - 10)));
      ctx.restore();
    });
    list.forEach(s => {
      const i = candles.findIndex(c => c.t === s.mt); if (i < start || i > end) return;
      const x = X(i), buy = s.side === 'BUY', col = buy ? GREEN : RED, pw = 38, ph = 17, yb = buy ? Y(candles[i].l) + 9 : Y(candles[i].h) - 9, py = buy ? yb + 6 : yb - 6 - ph;
      ctx.save(); ctx.shadowColor = col; ctx.shadowBlur = act && act.t === s.t ? 16 : 7; ctx.fillStyle = col;
      ctx.beginPath(); ctx.moveTo(x, yb); ctx.lineTo(x - 5, buy ? yb + 6 : yb - 6); ctx.lineTo(x + 5, buy ? yb + 6 : yb - 6); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x - pw / 2, py, pw, ph, 6) : ctx.rect(x - pw / 2, py, pw, ph); ctx.fill(); ctx.restore();
      ctx.fillStyle = '#fff'; ctx.font = '900 10px system-ui'; ctx.textAlign = 'center'; ctx.fillText(s.side, x, py + ph / 2 + .5); ctx.textAlign = 'left';
    });
    // entry price of the live signal (dotted gold line)
    if (act) { const i0 = candles.findIndex(c => c.t === act.mt), ey = Math.max(padT + 6, Math.min(H - padB - 6, Y(act.price))); ctx.save(); ctx.strokeStyle = GOLD; ctx.lineWidth = 1.3; ctx.setLineDash([2, 3]); ctx.beginPath(); ctx.moveTo(i0 >= 0 ? Math.max(0, X(i0)) : 0, ey); ctx.lineTo(cw, ey); ctx.stroke(); ctx.restore(); ctx.fillStyle = GOLD; ctx.font = '800 9px system-ui'; ctx.fillText('ENTRY ' + act.price.toFixed(dec), cw - 98, ey - 7); }
    // live price line: always visible, even when you scroll back or change timeframe
    const last = candles[n - 1], lp = last.c, ly = Math.max(padT + 8, Math.min(H - padB - 8, Y(lp))), tcol = lp >= last.o ? GREEN : RED;
    ctx.strokeStyle = tcol; ctx.globalAlpha = .75; ctx.setLineDash([4, 3]); ctx.beginPath(); ctx.moveTo(0, ly); ctx.lineTo(cw, ly); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
    ctx.fillStyle = tcol; ctx.fillRect(cw, ly - 8, axis, 16); ctx.fillStyle = '#fff'; ctx.font = '800 10px system-ui'; ctx.fillText(lp.toFixed(dec), cw + 5, ly);
    const left = Math.max(0, last.t + cur.tf - Date.now() / 1000); if (left > 0 && cur.tf < 86400) { const mm = Math.floor(left / 60), ss = Math.floor(left % 60), tx = (mm >= 60 ? Math.floor(mm / 60) + 'h ' + (mm % 60) + 'm' : mm + ':' + String(ss).padStart(2, '0')); ctx.fillStyle = darkTheme ? '#374151' : '#e2e8f0'; ctx.fillRect(cw, ly + 8, axis, 14); ctx.fillStyle = darkTheme ? '#d1d5db' : '#334155'; ctx.font = '700 9px system-ui'; ctx.fillText(tx, cw + 5, ly + 15); }
    // higher-timeframe signals (outlined tags, e.g. "4H BUY")
    if (HTF[cur.tf] && sigsH.size) { const hs = HTF[cur.tf], nm = HNAME[hs]; ctx.save(); ctx.beginPath(); ctx.rect(0, padT, cw, H - padT - padB); ctx.clip(); [...sigsH.values()].sort((a, b) => a.t - b.t).slice(-10).forEach(sg => { const ts = sg.t + hs; let i = -1; for (let k = n - 1; k >= 0; k--) if (candles[k].t <= ts) { i = k; break; } if (i < start || i > end) return; const buy = sg.side === 'BUY', col = buy ? '#16a34a' : '#dc2626', x = X(i), yb = buy ? Y(candles[i].l) + 30 : Y(candles[i].h) - 30; const lab = nm + ' ' + sg.side; ctx.font = '900 9.5px system-ui'; const w = ctx.measureText(lab).width + 14; ctx.fillStyle = darkTheme ? 'rgba(17,24,39,.9)' : 'rgba(255,255,255,.92)'; ctx.strokeStyle = col; ctx.lineWidth = 1.6; ctx.setLineDash([3, 2]); ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x - w / 2, yb - 9, w, 18, 9) : ctx.rect(x - w / 2, yb - 9, w, 18); ctx.fill(); ctx.stroke(); ctx.setLineDash([]); ctx.fillStyle = col; ctx.textAlign = 'center'; ctx.fillText(lab, x, yb + .5); ctx.beginPath(); ctx.moveTo(x, buy ? yb - 9 : yb + 9); ctx.lineTo(x, buy ? Y(candles[i].l) + 12 : Y(candles[i].h) - 12); ctx.strokeStyle = col; ctx.globalAlpha = .5; ctx.stroke(); ctx.globalAlpha = 1; }); ctx.restore(); ctx.textAlign = 'left'; }
    // status pill: what the EA is doing right now
    { const cnt = PB.length, tot = PB.reduce((a, p) => a + (p.pnl || 0), 0), txt = 'ITC EA · ' + (bot.run ? (bot.activeBias || 'waiting') + ' · ' + cnt + ' open · ' + money(tot) : (cnt ? cnt + ' open · ' + money(tot) + ' · stopped' : 'stopped')); ctx.font = '800 10px system-ui'; const w = ctx.measureText(txt).width + 18; ctx.fillStyle = 'rgba(15,23,42,.84)'; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(8, padT + 6, w, 20, 10) : ctx.rect(8, padT + 6, w, 20); ctx.fill(); ctx.fillStyle = bot.run ? '#4ade80' : '#94a3b8'; ctx.beginPath(); ctx.arc(18, padT + 16, 3.2, 0, 6.283); ctx.fill(); ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.fillText(txt, 26, padT + 16.5); }
    // crosshair + readout
    let ro = last;
    if (hover && hover.x < cw && hover.y > padT && hover.y < H - padB) {
      const hi2 = Math.max(0, Math.min(n - 1, Math.round(hover.x / bw - 0.5 + start))); ro = candles[hi2];
      ctx.strokeStyle = 'rgba(51,65,85,.35)'; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(X(hi2), padT); ctx.lineTo(X(hi2), H - padB); ctx.moveTo(0, hover.y); ctx.lineTo(cw, hover.y); ctx.stroke(); ctx.setLineDash([]);
      const pv = hi - (hover.y - padT) / (H - padT - padB) * (hi - lo); ctx.fillStyle = darkTheme ? '#d1d5db' : '#334155'; ctx.fillRect(cw, hover.y - 8, axis, 16); ctx.fillStyle = '#fff'; ctx.font = '700 10px system-ui'; ctx.fillText(pv.toFixed(dec), cw + 5, hover.y);
    }
    const col = ro.c >= ro.o ? GREEN : RED; ctx.font = '700 11px system-ui'; ctx.fillStyle = darkTheme ? '#9ca3af' : '#64748b';
    const items = [['O', ro.o], ['H', ro.h], ['L', ro.l], ['C', ro.c]]; let tx = 10; ctx.fillStyle = '#9a6b0b'; ctx.fillText(PAIRS[cur.pair].short + ' · ' + (TFS.find(t => t[1] === cur.tf) || ['', ''])[0], tx, 43); tx += ctx.measureText(PAIRS[cur.pair].short + ' · 00m').width + 8;
    const legendX = () => { ctx.font = '800 9px system-ui'; ctx.fillStyle = '#22c55e'; ctx.fillText('EMA20', tx, 43); tx += ctx.measureText('EMA20 ').width + 3; ctx.fillStyle = '#38bdf8'; ctx.fillText('EMA50', tx, 43); ctx.font = '700 11px system-ui'; };
    items.forEach(([k, v]) => { ctx.fillStyle = darkTheme ? '#9ca3af' : '#64748b'; ctx.fillText(k, tx, 43); tx += ctx.measureText(k).width + 3; ctx.fillStyle = col; const t = v.toFixed(dec); ctx.fillText(t, tx, 43); tx += ctx.measureText(t).width + 8; });
    if (tx < cw - 110) legendX();
  }

  // ---------- panel ----------
  function paintInfo() {
    pruneSignals();
    const n = candles.length, price = n ? candles[n - 1].c : null, b = lastSignal(), ls = lastSignal(), badge = $('#snBadge'), why = $('#snWhy'), plan = $('#snPlan');
    badge.className = 'sn-badge' + (b ? (b.side === 'BUY' ? ' buy' : ' sell') : ''); badge.textContent = b ? b.side : 'WAIT';
    if (b) { why.textContent = b.why + ' · ' + PAIRS[cur.pair].short; plan.textContent = 'Entry ' + fmt(b.price) + ' · Fixed TP ' + money(bot.tpMoney) + ' · Fixed SL ' + money(-bot.slMoney); }
    else if (A && price !== null) {
      const z = A.zones.find(z => z.n >= 3 && price >= z.lo - A.atr * 0.2 && price <= z.hi + A.atr * 0.2), mid = z && (z.lo + z.hi) / 2;
      why.textContent = z ? (mid < price ? 'Near support · latest indicator direction remains available' : 'Near resistance · latest indicator direction remains available') : 'Showing the latest indicator direction; execution does not wait for a new setup';
      plan.textContent = ls ? 'Last signal: ' + ls.side + ' (' + ls.why + ')' : 'No signal in the recent candles yet.';
    } else { why.textContent = /closed/i.test(status) ? 'This market is closed right now. Try V75 (1s), it runs 24/7.' : status; plan.textContent = ''; }
    const L = [...sigs.values()].filter(x => candles.findIndex(c => c.t === x.mt) >= 0); let w = 0, l = 0, o = 0;
    L.forEach(x => { const r = outcome(x); if (!r || !r.done || r.hit === null) o++; else if (r.hit) w++; else l++; });
    const lh = lastH(), hTxt = HTF[cur.tf] ? (lh ? 'Higher timeframe (' + HNAME[HTF[cur.tf]] + ') last signal: ' + lh.side + '. ' : 'Higher timeframe (' + HNAME[HTF[cur.tf]] + ') loading… ') : '';
    $('#snStatus').textContent = hTxt + (L.length ? 'Past signals on this chart: ' + L.length + ' · reached target ' + w + ' · stopped out ' + l + (o ? ' · still open ' + o : '') + '. ' : '') + (cur.tf === 60 ? '1m chart uses the 5m indicator. ' : '') + 'Feed: ' + status + '. Chart candles are reference data; MT5 orders use your account quotes.';
    paintBot();
  }
  let raf = 0;
  function refresh() {
    const B = base(); if (B.length > 40) A = analyze(B);
    botStep();
    if (!raf) raf = requestAnimationFrame(() => { raf = 0; if (page.classList.contains('active')) { draw(); paintInfo(); } });
  }
  setInterval(() => { if (page.classList.contains('active') && candles.length) draw(); }, 1000);   // candle countdown

  // ---------- Sniper Bot: fixed-money scalping and optional multi-market scan ----------
  const LOTS = { XAU: { min: 0.01, step: 0.01 }, BTC: { min: 0.01, step: 0.01 }, GBP: { min: 0.01, step: 0.01 }, V75: { min: 0.001, step: 0.001 }, V100: { min: 0.001, step: 0.001 } };
  const TAG = 'ITC-Sniper';
  const bot = { mode: 'sim', scan: false, run: false, activeBias: null, bal: 1500, pnl: 0, w: 0, l: 0, pos: [], id: 0, last: 0, warn: '', note: '', lot: 0.01, tpMoney: 1, slMoney: 3, riskPct: 20, gapMs: 500, inflight: 0, growthStep: 0, baseLot: 0.01, start: 0, peak: 0, fails: 0, lastSignals: {}, sigLogged: 0 };
  var cloud = { on: false, note: '', busy: false };   // the 24/7 runner on the ITC server
  const live = { session: '', login: '', server: '', derivId: '', ok: false, acct: null, pos: [], spec: null, specs: {}, loadingSpecs: new Set(), busy: 0, closed: 0, wins: 0, loss: 0, be: new Set(), gone: new Set(), err: '', syncing: false, pendingDeals: new Map() };
  try { const q = JSON.parse(localStorage.getItem(LS + '.bot2') || '{}'); if (Number(q.lot)>=0.001 && Number(q.lot)<=1) { bot.lot=Number(q.lot); bot.baseLot=bot.lot; } if (Number(q.tpMoney)>0) bot.tpMoney=Number(q.tpMoney); if (Number(q.slMoney)>0) bot.slMoney=Number(q.slMoney); if (Number(q.riskPct)>=1 && Number(q.riskPct)<=50) bot.riskPct=Number(q.riskPct); if (q.gapV===103 && Number(q.gapMs)>=500) bot.gapMs=Number(q.gapMs); bot.scan=q.scan===true; live.session = sessionStorage.getItem('ITC_MT5_SESSION') || ''; live.login = sessionStorage.getItem('ITC_MT5_LOGIN') || ''; live.server = sessionStorage.getItem('ITC_MT5_SERVER') || ''; live.derivId = sessionStorage.getItem('ITC_MT5_DERIV_ID') || ''; } catch (_) {}
  try { const r0 = JSON.parse(localStorage.getItem(LS + '.run') || 'null'); if (r0 && r0.mode === 'live' && !live.session) { const m0 = JSON.parse(localStorage.getItem(LS + '.mt5s') || 'null'); if (m0) { live.session = m0.s || ''; live.login = m0.l || ''; live.server = m0.v || ''; live.derivId = m0.d || ''; } } } catch (_) {}
  bot.adapt = true; bot.mix = true; bot.candle = true;
  try { const a = JSON.parse(localStorage.getItem(LS + '.adapt') || '{}'); if (typeof a.adapt === 'boolean') bot.adapt = a.adapt; if (typeof a.mix === 'boolean') bot.mix = a.mix; if (typeof a.candle === 'boolean') bot.candle = a.candle; } catch (_) {}
  bot.adapt = true; bot.mix = true; // built into Start: always on, no visible switches
  const saveAdapt = () => { try { localStorage.setItem(LS + '.adapt', JSON.stringify({ adapt: bot.adapt, mix: bot.mix, candle: bot.candle })); } catch (_) {} };
  const mixOn = () => bot.adapt && bot.mix;
  const saveBot = () => { try { localStorage.setItem(LS + '.bot2', JSON.stringify({ lot:bot.lot, tpMoney:bot.tpMoney, slMoney:bot.slMoney, riskPct:bot.riskPct, gapMs:bot.gapMs, gapV:103, scan:bot.scan })); } catch (_) {} };
  $('#mLogin').value = live.login; $('#mServer').value = live.server;
  const workerUrl = () => String((window.ITC_CONFIG || {}).OAUTH_WORKER_URL || '').replace(/\/+$/, '');
  const derivAuth = () => window.ITC_DERIV_ACCOUNT && window.ITC_DERIV_ACCOUNT.getAccessToken ? window.ITC_DERIV_ACCOUNT.getAccessToken() : '';

  const money = v => (v < 0 ? '-' : '+') + ((live && live.acct && live.acct.currency) || 'USD') + ' ' + Math.abs(v).toFixed(2);
  const isLive = () => bot.mode === 'live';
  const liveSym = pair => PAIRS[pair || cur.pair].mt5;
  const specNow = (pair=cur.pair) => { const d=PAIRS[pair], l=LOTS[pair], v=isLive() && (live.specs[pair] || (pair===cur.pair?live.spec:null)); return { size:(v&&v.contractSize)||d.size, min:(v&&v.minVolume)||l.min, step:(v&&v.volumeStep)||l.step, max:(v&&v.maxVolume)||100 }; };
  const balance = () => (isLive() ? (live.acct ? Number(live.acct.balance) : 0) : bot.bal);
  const equityNow = () => (isLive() ? (live.acct ? Number(live.acct.equity) : 0) : bot.bal + bot.pos.reduce((a, p) => a + p.pnl, 0));
  const positions = () => (isLive() ? live.pos : bot.pos);
  const pnlOf = (p, price) => (price - p.entry) * (p.side === 'BUY' ? 1 : -1) * p.lot * p.size;
  // risk still on the table for a trade = distance to its stop on the losing side (0 once the stop is at break-even or better)
  const riskOf = p => (p.side === 'BUY' ? Math.max(0, p.entry - p.sl) : Math.max(0, p.sl - p.entry)) * p.lot * (p.size || specNow().size);
  const openRisk = () => positions().reduce((a, p) => a + riskOf(p), 0);

  async function bx(path, body) {
    if (!live.session) throw new Error('Connect your Deriv MT5 account first.');
    const authState = window.ITC_DERIV_ACCOUNT && window.ITC_DERIV_ACCOUNT.getStatus ? window.ITC_DERIV_ACCOUNT.getStatus() : {};
    if (!authState.authorized || !authState.account || !live.derivId || authState.account.loginid !== live.derivId) throw new Error('Sign in with the same Deriv account used to connect this MT5 account.');
    let r; try { r = await fetch(workerUrl() + '/mt5' + path, { method: 'POST', headers: { 'content-type': 'application/json', 'x-itc-mt5-session': live.session }, body: JSON.stringify(body || {}) }); } catch (_) { throw new Error('Could not reach the ITC backend. Check your internet connection.'); }
    const j = await r.json().catch(() => ({ ok: false, error: 'The ITC backend returned an unexpected response.' })); if (r.status === 401) { live.session = ''; live.ok = false; try { sessionStorage.removeItem('ITC_MT5_SESSION'); sessionStorage.removeItem('ITC_MT5_DERIV_ID');localStorage.removeItem(LS+'.mt5s'); } catch (_) {} } if (!r.ok || !j.ok) throw new Error(j.error || 'MT5 request failed'); return j;
  }
  async function liveSync() {
    if (!live.ok || !live.session || live.syncing) return; live.syncing = true;
    try {
      const j = await bx('/status'); live.acct = j.account;
      const mine = (j.positions || []).filter(p => (String(p.comment || '').indexOf(TAG) === 0 || Number(p.magic) === MAGIC) && !live.gone.has(String(p.id))).map(p => { const pair = Object.keys(PAIRS).find(k => PAIRS[k].mt5 === p.symbol) || cur.pair; return { id: String(p.id), pair, symbol: p.symbol, side: p.side, lot: p.lot, entry: p.entry, sl: p.sl, tp: p.tp, pnl: Number(p.profit) || 0, price: p.price, size: (specNow(pair).size), openedAt: p.time ? Math.floor(Date.parse(p.time) / 1000) || 0 : 0 }; });
      const ids = new Set(mine.map(p => p.id)), keep = live.pos.filter(p => p.fresh && Date.now() - p.at < 4000 && !ids.has(p.id) && !live.gone.has(p.id));
      live.pos.forEach(p => { if (!ids.has(p.id) && !keep.includes(p) && !live.gone.has(p.id)) trackClosed(p, 'AUTO'); });   // closed by MT5 (take profit, stop loss, or by you in the MT5 app)
      live.pos = mine.concat(keep); live.err = '';
    } catch (e) { live.err = e.message; if (!live.session) live.ok = false; } finally { live.syncing = false; }
    resolveDeals();
  }
  setInterval(() => { if (isLive()) liveSync().then(()=>{ if(bot.run) botStep(); paintBot(); }); else if(bot.run) botStep(); }, 1000);
  const loadSpec = (pair=cur.pair) => { if (!live.ok || live.specs[pair] || live.loadingSpecs.has(pair)) return; live.loadingSpecs.add(pair); bx('/spec', { symbol: liveSym(pair) }).then(j => { live.specs[pair]=j.spec; if(pair===cur.pair) live.spec=j.spec; live.err=''; paintBot(); processTradeQueue(); }).catch(e => { live.err='This Deriv MT5 account does not expose '+PAIRS[pair].short+' ('+liveSym(pair)+'): '+e.message; for(let i=pendingSignals.length-1;i>=0;i--)if(pendingSignals[i].pair===pair)pendingSignals.splice(i,1); paintBot(); processTradeQueue(); }).finally(()=>live.loadingSpecs.delete(pair)); };

  const MAGIC = 860086;
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmtP = (v, pair) => Number(v).toFixed(PAIRS[pair || cur.pair].dec);
  // ----- activity log (kept in this browser, newest last) -----
  const LOGKEY = LS + '.log';
  let eaLog = []; try { eaLog = JSON.parse(localStorage.getItem(LOGKEY) || '[]').slice(-300); } catch (_) {}
  let logDirty = false;
  function logEv(k, m, extra) { eaLog.push(Object.assign({ ts: Date.now(), k, m }, extra || {})); if (eaLog.length > 400) eaLog.shift(); try { localStorage.setItem(LOGKEY, JSON.stringify(eaLog.slice(-300))); } catch (_) {} logDirty = true; }
  function paintLog() {
    const el = $('#bLog'); if (!el) return;
    const rows = eaLog.slice(-150).reverse().map(e => { const d = new Date(e.ts), hh = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') + ':' + String(d.getSeconds()).padStart(2, '0'); return '<div><span class="lt">' + hh + '</span><span class="lk k-' + esc(String(e.k).split(' ')[0]) + '">' + esc(e.k) + '</span>' + esc(e.m) + '</div>'; });
    setHTML(el, rows.length ? rows.join('') : '<div style="color:#64748b">Nothing yet. Opens, closes, signals and MT5 messages will appear here.</div>');
  }
  // ----- real MT5 results: after a position disappears, ask the broker for its closing deal (true profit incl. commission/swap, and whether TP or SL did it) -----
  function trackClosed(p, why) { if (!p || live.pendingDeals.has(p.id)) return; live.pendingDeals.set(p.id, { p, why, tries: 0 }); }
  let resolving = false;
  async function resolveDeals() {
    if (resolving || !live.pendingDeals.size || !live.session) return; resolving = true;
    try {
      const ids = [...live.pendingDeals.keys()].slice(0, 20); let deals = {};
      try { const j = await bx('/deals', { positionIds: ids }); deals = j.deals || {}; } catch (_) {}
      ids.forEach(id => {
        const rec = live.pendingDeals.get(id), d = deals[id]; if (!rec) return; rec.tries++;
        if (d && d.closed) { finalizeClose(rec.p, rec.why, Number(d.profit) || 0, d.price, d.reason, d.time, false); live.pendingDeals.delete(id); }
        else if (rec.tries >= 10) { finalizeClose(rec.p, rec.why, rec.p.pnl || 0, rec.p.price || rec.p.entry, '', 0, true); live.pendingDeals.delete(id); }
      });
    } finally { resolving = false; }
  }
  function finalizeClose(p, why, profit, price, reason, time, est) {
    const r = String(reason || ''), kind = /_TP/.test(r) ? 'TP' : /_SL/.test(r) ? 'SL' : (why === 'AUTO' ? 'CLOSE' : why);
    live.closed += profit; if (profit >= 0) live.wins++; else live.loss++; adRecord(p.pair, p.side, profit); maybeCompound();
    const t = time ? (Math.floor(Date.parse(time) / 1000) || Math.floor(Date.now() / 1000)) : Math.floor(Date.now() / 1000);
    logEv(kind, p.side + ' ' + Number(p.lot) + ' ' + PAIRS[p.pair].short + ' · in ' + fmtP(p.entry, p.pair) + ' → out ' + fmtP(price, p.pair) + ' · ' + money(profit) + (est ? ' (estimate: broker deal not available yet)' : '') + ' · #' + p.id, { pair: p.pair, price: Number(price), pnl: profit, t, side: p.side });
  }

  async function openPos(b, pl, price, pair=cur.pair) {
    bot.last = Date.now(); const dir = b.side === 'BUY' ? 1 : -1;
    if (!isLive()) {
      const id = ++bot.id; bot.pos.push({ id, pair, side: b.side, entry: price, lot: pl.lot, size: specNow(pair).size, sl: price - dir * pl.slD, tp: price + dir * pl.tpD, pnl: 0, t0: Math.floor(Date.now() / 1000) });
      logEv('OPEN', b.side + ' ' + pl.lot + ' ' + PAIRS[pair].short + ' @ ' + fmtP(price, pair) + ' · TP ' + fmtP(price + dir * pl.tpD, pair) + ' · SL ' + fmtP(price - dir * pl.slD, pair) + ' · practice #' + id); return;
    }
    live.busy++;
    try {
      const r = await bx('/open', { symbol: liveSym(pair), side: b.side, volume: pl.lot, slDist: pl.slD, tpDist: pl.tpD }); bot.fails = 0; bot.warn = '';
      live.pos.push({ id: String(r.positionId), side: b.side, lot: pl.lot, entry: r.entry, sl: r.sl, tp: r.tp, pnl: 0, price: r.entry, pair, size: specNow(pair).size, fresh: true, at: Date.now(), openedAt: Math.floor(Date.now() / 1000) });
      logEv('OPEN', b.side + ' ' + pl.lot + ' ' + PAIRS[pair].short + ' @ ' + fmtP(r.entry, pair) + ' · TP ' + fmtP(r.tp, pair) + ' · SL ' + fmtP(r.sl, pair) + ' · MT5 #' + r.positionId);
      liveSync().then(paintBot);   // reconcile with the terminal straight away
    } catch (e) {
      bot.warn = 'MT5: ' + e.message; logEv('ERR', 'Order rejected: ' + e.message);
      if (!/spread|stops level|too close|invalid stops|market is closed|requote/i.test(e.message) && ++bot.fails >= 3) { bot.run = false; pendingSignals.length = 0; bot.warn += ' The bot stopped after 3 rejected orders.'; logEv('STOP', 'Stopped after 3 rejected orders in a row.'); }
    }
    finally { live.busy--; }
  }
  async function closePos(p, price, why='CLOSE') {
    if (!isLive()) { const pl = pnlOf(p, price); bot.pos = bot.pos.filter(x => x !== p); bot.pnl += pl; bot.bal += pl; if (pl >= 0) bot.w++; else bot.l++; adRecord(p.pair, p.side, pl); maybeCompound(); logEv(why === 'TP' || why === 'SL' ? why : why, p.side + ' ' + p.lot + ' ' + PAIRS[p.pair].short + ' · in ' + fmtP(p.entry, p.pair) + ' → out ' + fmtP(price, p.pair) + ' · ' + money(pl) + ' · practice #' + p.id, { pair: p.pair, price: Number(price), pnl: pl, t: Math.floor(Date.now() / 1000), side: p.side }); return true; }
    if (p.closing) return false; p.closing = true;
    try { await bx('/close', { positionId: p.id }); live.gone.add(p.id); live.pos = live.pos.filter(x => x !== p); trackClosed(p, why); return true; }
    catch (e) { p.closing = false; bot.warn = 'MT5: ' + e.message; logEv('ERR', 'Close #' + p.id + ' failed: ' + e.message); return false; }
  }
  // close every ITC position of one side on one market (used when the indicator flips)
  async function closeSide(pair, side, why) {
    const list = positions().filter(p => p.pair === pair && p.side === side); if (!list.length) return true;
    const latest = pair === cur.pair ? (candles[candles.length - 1]?.c || list[0].entry) : ((scanData[pair]?.candles || []).slice(-1)[0]?.c || list[0].entry);
    if (!isLive()) { list.forEach(p => { p.pnl = pnlOf(p, latest); closePos(p, latest, why); }); return true; }
    try { await bx('/closeall', { symbol: liveSym(pair), side }); list.forEach(p => { live.gone.add(p.id); trackClosed(p, why); }); live.pos = live.pos.filter(p => !list.includes(p)); logEv('INFO', 'Sent close for ' + list.length + ' ' + side + ' position(s) on ' + PAIRS[pair].short + ' (' + why + ').'); return true; }
    catch (e) { bot.warn = 'MT5: ' + e.message; logEv('ERR', 'Could not close the ' + side + ' positions: ' + e.message); liveSync(); return false; }
  }
  async function botCloseAll() {
    const price = candles.length ? candles[candles.length - 1].c : 0;
    if (!isLive()) { const n = bot.pos.length; bot.pos.slice().forEach(p => { const px = p.pair === cur.pair ? price : ((scanData[p.pair]?.candles || []).slice(-1)[0]?.c || p.entry); p.pnl = pnlOf(p, px); closePos(p, px, 'CLOSE ALL'); }); if (n) logEv('INFO', 'Close all: ' + n + ' practice position(s).'); return; }
    const list = live.pos.slice();
    try { await bx('/closeall', {}); list.forEach(p => { live.gone.add(p.id); trackClosed(p, 'CLOSE ALL'); }); live.pos = []; logEv('INFO', 'Close all sent to MT5 for ' + list.length + ' position(s).'); }
    catch (e) { bot.warn = 'MT5: ' + e.message; logEv('ERR', 'Close all: ' + e.message); liveSync(); }   // do not hide positions that may still be open; the next sync shows the truth
  }
  const pendingSignals = [], scanBias = {}; let queueRunning = false, reversing = false, scanRot = 0;
  // Fixed money exits are converted to price distances using the selected market's contract size.
  // Lot size is whatever you set (default 0.01 micro-lot). The EA stacks many small positions instead of one big one.
  // BUILD 105: the EA sizes every contract itself. Stop loss = 1 x ATR, take profit = 0.25 x ATR (small and fast),
  // lot = risk per position (0.5% of equity) / stop-loss distance. Re-computed for every new position, so each contract has its own TP and SL.
  function autoParams(pair, tp2) {
    const arr = (bot.scan || pair !== cur.pair) ? (scanData[pair] && scanData[pair].candles) : base(); if (!arr || arr.length < 45) return null;
    const atr0 = atrOf(arr.slice(0, arr.length - 1)); if (!atr0) return null;
    const atr = atr0 * Math.min(1, Math.sqrt(300 / (cur.tf || 3600)));   // 30m/1H candles are far bigger than scalping needs: size the stops like a 5m candle
    const mo = adMomentum(arr, arr[arr.length - 1].c), tpMul = tp2 ? 0.5 : 0.25;   // TP1 = 0.25 x ATR (small, fast) · TP2 continuation order = 0.5 x ATR
    const risk = Math.max(0.5, Math.max(0, equityNow()) * 0.005);
    bot.slMoney = risk; bot.tpMoney = risk * tpMul;
    return { slD: atr, tpD: atr * tpMul, risk };
  }
  function plan(b, price, pair=cur.pair) {
    const sp = specNow(pair), step = sp.step || .01, au = autoParams(pair, b && b.tp2);
    if (!au) return { allowed: false, lot: 0, reason: 'Waiting for chart data to size the trade.' };
    const cap = Math.min(sp.max, 1);
    let lot = Math.floor(au.risk / (au.slD * sp.size) / step + 1e-9) * step; lot = Math.min(cap, Math.max(sp.min, lot)); lot = Number(lot.toFixed(3));
    const money = lot * au.slD * sp.size;
    if (money > Math.max(au.risk * 3, equityNow() * 0.03)) return { allowed: false, lot, reason: 'Account is too small to trade ' + PAIRS[pair].short + ' safely right now (smallest lot risks ' + money.toFixed(2) + '). Waiting.' };
    return { allowed: true, lot, slD: au.slD, tpD: au.tpD };
  }
  // optional: raise the lot by one volume step per growthStep of realised profit (off by default; basket size already grows with equity)
  function maybeCompound() {
    if (!(bot.growthStep > 0)) return;
    const realised = isLive() ? live.closed : bot.pnl, next = Number((bot.baseLot + Math.floor(Math.max(0, realised) / bot.growthStep) * (specNow().step || .01)).toFixed(3));
    if (next > bot.lot && next <= 1) { bot.lot = next; saveBot(); }
  }

  // ===== BUILD 105 · adaptive direction: smart switching, pullback mix, candlestick patterns =====
  const AD = {}, adHist = {}, adStreak = {};
  const adS = pair => AD[pair] || (AD[pair] = { flips: [], lastFlip: 0, sigT: 0, pat: null, patName: '', score: 0, pull: null, pullUntil: 0, alt: false, last: '' });
  function adRecord(pair, side, profit) { if (profit > 0 && bot.run) adS(pair).follow = { side, t: Date.now() }; const k = pair + side, q = adStreak[k] || (adStreak[k] = { loss: 0, win: 0 }); if (profit < 0) { q.loss++; q.win = 0; } else { q.win++; q.loss = 0; } }

  // Double bottom (BUY) / double top (SELL): two swing lows (highs) at about the same price, a neckline between them, and a fresh close through the neckline.
  function doublePattern(arr) {
    const n = arr.length; if (n < 60) return null;
    const atr = atrOf(arr.slice(0, n - 1)); if (!atr) return null;
    const last = n - 2, tol = 0.35 * atr, minH = 1.0 * atr, hs = [], ls = [];
    for (let i = Math.max(3, n - 60); i <= last - 3; i++) {
      let hi = true, lo = true;
      for (let k = 1; k <= 3; k++) { if (arr[i].h <= arr[i - k].h || arr[i].h < arr[i + k].h) hi = false; if (arr[i].l >= arr[i - k].l || arr[i].l > arr[i + k].l) lo = false; }
      if (hi) hs.push({ i, p: arr[i].h }); if (lo) ls.push({ i, p: arr[i].l });
    }
    const freshBreak = (from, neck, up) => { let idx = -1; for (let j = from + 1; j <= last; j++) { if (up ? arr[j].c > neck : arr[j].c < neck) { idx = j; break; } } if (idx < 0 || last - idx > 2) return false; for (let j = idx; j <= last; j++) if (up ? arr[j].c <= neck : arr[j].c >= neck) return false; return true; };
    if (ls.length >= 2) {
      const b2 = ls[ls.length - 1], b1 = ls[ls.length - 2], gap = b2.i - b1.i, mid = hs.filter(h => h.i > b1.i && h.i < b2.i);
      if (Math.abs(b1.p - b2.p) <= tol && gap >= 6 && gap <= 40 && mid.length) { const neck = Math.max(...mid.map(h => h.p)); if (neck - Math.max(b1.p, b2.p) >= minH && freshBreak(b2.i, neck, true)) return { side: 'BUY', name: 'Double bottom', str: 3 }; }
    }
    if (hs.length >= 2) {
      const t2 = hs[hs.length - 1], t1 = hs[hs.length - 2], gap = t2.i - t1.i, mid = ls.filter(l => l.i > t1.i && l.i < t2.i);
      if (Math.abs(t1.p - t2.p) <= tol && gap >= 6 && gap <= 40 && mid.length) { const neck = Math.min(...mid.map(l => l.p)); if (Math.min(t1.p, t2.p) - neck >= minH && freshBreak(t2.i, neck, false)) return { side: 'SELL', name: 'Double top', str: 3 }; }
    }
    return null;
  }
  // Short-term momentum from -6 (strongly down) to +6 (strongly up): price vs EMA20, EMA20 slope, EMA20 vs EMA50, last two closed candles, the forming candle.
  function adMomentum(arr, price) {
    const n = arr.length; if (n < 55) return { m: 0, atr: 0 };
    const atr = atrOf(arr.slice(0, n - 1)) || 1e-9; let e20 = arr[0].c, e50 = arr[0].c, prev = e20;
    for (let i = 1; i < n; i++) { prev = e20; e20 = arr[i].c * (2 / 21) + e20 * (1 - 2 / 21); e50 = arr[i].c * (2 / 51) + e50 * (1 - 2 / 51); }
    let m = (price > e20 ? 1 : -1) + (e20 > prev ? 1 : -1) + (e20 > e50 ? 1 : -1);
    const l1 = arr[n - 2], l2 = arr[n - 3], cu = arr[n - 1];
    if (Math.abs(l1.c - l1.o) >= 0.3 * atr) m += l1.c > l1.o ? 1 : -1;
    if (Math.abs(l2.c - l2.o) >= 0.3 * atr) m += l2.c > l2.o ? 1 : -1;
    if (Math.abs(price - cu.o) >= 0.25 * atr) m += price > cu.o ? 1 : -1;
    return { m, atr };
  }
  // cut the losing positions of one side; winners keep running to their own take profit
  function cutLosers(pair, side) {
    return;   // BUILD 105: an opened position is never closed by the bot; it stays until its own take profit or stop loss (or you press Close all)
    const list = positions().filter(p => p.pair === pair && p.side === side && (p.pnl || 0) < 0); if (!list.length) return;
    const arr = bot.scan ? (scanData[pair] && scanData[pair].candles) : candles, px = arr && arr.length ? arr[arr.length - 1].c : list[0].entry;
    logEv('INFO', 'Cutting ' + list.length + ' losing ' + side + ' position(s) on ' + PAIRS[pair].short + '; winners keep running to take profit.');
    (async () => { for (const q of list) await closePos(q, px, 'SWITCH'); paintBot(); })();
  }
  // Decide, every second, whether the current side should flip, and whether a short pullback trade on the other side is allowed.
  function adaptTick(pair, arr, price) {
    const s = adS(pair), now = Date.now(), h = adHist[pair] || (adHist[pair] = []);
    h.push({ t: now, p: price }); while (h.length && now - h[0].t > 120000) h.shift();
    s.pull = null; if (!bot.adapt || !arr || arr.length < 45) return;
    const cur = bot.scan ? scanBias[pair] : bot.activeBias; if (!cur) return;
    const opp = cur === 'BUY' ? 'SELL' : 'BUY', dir = x => (x === 'BUY' ? 1 : -1);
    const pat = doublePattern(arr), mo = adMomentum(arr, price);
    s.pat = pat; s.patName = pat ? pat.name + ' (' + pat.side + ')' : '';
    const ref = h.find(x => now - x.t <= 60000) || h[0], against = (ref.p - price) * dir(cur) / (mo.atr || 1e-9);   // + = price moved against our side in the last minute
    const q = adStreak[pair + cur] || { loss: 0 }, fl = positions().filter(x => x.pair === pair && x.side === cur).reduce((a, x) => a + (x.pnl || 0), 0);
    let sc = 0;
    if (pat && pat.side === opp) sc += pat.str >= 3 ? 3 : pat.str;
    if (pat && pat.side === cur) sc -= 1;
    const mOpp = mo.m * dir(opp); sc += mOpp >= 4 ? 2 : mOpp >= 2 ? 1 : 0; if (mo.m * dir(cur) >= 3) sc -= 1;
    if (against >= 0.3) sc++; if (against >= 0.6) sc++;
    if (q.loss >= 2) sc++; if (q.loss >= 3) sc++;
    if (fl < -bot.slMoney) sc++;
    s.score = sc;
    const distress = q.loss >= 2 || fl < -bot.slMoney * 0.5, flipAt = distress ? 4 : 5;
    const recent = s.flips.filter(t => now - t < 300000).length, canFlip = now - s.lastFlip >= 25000 && recent < 6;
    if (sc >= flipAt && canFlip) {
      s.flips.push(now); s.lastFlip = now; s.sigT = s.sigT;
      adStreak[pair + cur] = { loss: 0, win: 0 }; adStreak[pair + opp] = { loss: 0, win: 0 };
      if (bot.scan) scanBias[pair] = opp; else bot.activeBias = opp;
      s.last = cur + ' → ' + opp + ' at ' + new Date(now).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
      logEv('SWITCH', PAIRS[pair].short + ' · ' + cur + ' → ' + opp + ' · score ' + sc + (pat ? ' · ' + pat.name : '') + ' · momentum ' + mo.m + (q.loss >= 2 ? ' · ' + q.loss + ' losses in a row' : ''));
      if (mixOn()) cutLosers(pair, cur);   // switch-only mode closes the old side through the normal reversal step
      return;
    }
    if (mixOn() && sc >= 2 && (adStreak[pair + opp] || { loss: 0 }).loss < 2) { s.pull = opp; s.pullUntil = now + 15000; }
  }
  // Main entry point: let the engine decide the side, then open one position (main side, or a pullback trade on alternate seconds).
  function adaptiveFill(pair, arr, price, signal) {
    if (!(bot.scan ? scanBias[pair] : bot.activeBias)) return;
    if (!tfOk()) { bot.note = 'Paused: the bot trades on the 30m and 1H signals. Switch the chart to 30m or 1H (1D is manual only).'; return; }
    autoParams(pair); adaptTick(pair, arr, price);
    const side = bot.scan ? scanBias[pair] : bot.activeBias, s = adS(pair), keep = mixOn();
    // Activate does not mean "trade this very second": the first entry on a market waits for a good moment (a new signal, or momentum agreeing with the direction).
    if (!s.ok) {
      if (bot.resumed || positions().some(p => p.pair === pair)) s.ok = true;
      else if (adMomentum(arr, price).m * (side === 'BUY' ? 1 : -1) >= 2 || (doublePattern(arr) || {}).side === side) { s.ok = true; logEv('INFO', PAIRS[pair].short + ' · good moment found, starting ' + side); }
      else { bot.note = 'Not a good moment to enter ' + PAIRS[pair].short + ' yet. The EA is active and will start by itself when a good signal appears.'; return; }
    }
    // TP2: a contract just hit its small take profit (TP1). If price is still moving the same way, place the next order straight away
    // (no waiting for the entry timer) with a bigger target (TP2 = 0.5 x ATR).
    const f = s.follow; s.follow = null;
    if (f && Date.now() - f.t < 8000 && f.side === side) {
      const mo = adMomentum(arr, price), now = Date.now(); s.fl2 = (s.fl2 || []).filter(t => now - t < 30000);
      if (mo.m * (side === 'BUY' ? 1 : -1) >= 2 && s.fl2.length < 6) {
        s.fl2.push(now); bot.last = 0;
        fillPositionSlots(pair, side, price, { side, why: 'TP2 · ' + side + ' still moving, adding the next order', q: 1, price, t: now, sl: 0, tgt: 0, tp2: true }, keep); return;
      }
    }
    if (keep && s.pull && now0() < s.pullUntil && (s.alt = !s.alt)) {
      const slots = Math.floor(Math.max(0, equityNow()) * bot.riskPct / 100 / Math.max(0.01, bot.slMoney)), cap = Math.max(1, Math.floor(slots * 0.4));
      if (positions().filter(p => p.pair === pair && p.side === s.pull).length < cap) { fillPositionSlots(pair, s.pull, price, { side: s.pull, why: 'Pullback · ' + (s.patName || 'momentum'), q: 1, price, t: Date.now(), sl: 0, tgt: 0 }, true); return; }
    }
    fillPositionSlots(pair, side, price, signal, keep);
  }
  const now0 = () => Date.now();
  function adaptStatus() {
    if (!bot.adapt) return '';
    const s = AD[bot.scan ? Object.keys(scanBias)[0] : cur.pair]; if (!s) return ' Smart switching on.';
    return ' Smart switching on' + (s.last ? ' · last switch: ' + s.last : '') + (s.pull && now0() < s.pullUntil ? ' · pullback trades: ' + s.pull : '') + '.';
  }

  // ===== BUILD 105 =====
  const BOT_TFS = [1800, 3600];                       // the bot trades on 30m and 1H signals only (1D is manual only)
  const tfOk = () => BOT_TFS.includes(cur.tf);
  let resumingNow = false;
  const savedRun = () => { try { return JSON.parse(localStorage.getItem(LS + '.run') || 'null'); } catch (_) { return null; } };
  function persistRun(on) {
    try {
      if (on) { localStorage.setItem(LS + '.run', JSON.stringify({ mode: bot.mode, scan: bot.scan, t: Date.now() })); if (bot.mode === 'live' && live.session) localStorage.setItem(LS + '.mt5s', JSON.stringify({ s: live.session, l: live.login, v: live.server, d: live.derivId })); }
      else { localStorage.removeItem(LS + '.run'); localStorage.removeItem(LS + '.mt5s'); }
    } catch (_) {}
  }
  // After the app was closed and opened again: pick the EA up again unless the person pressed Stop / Close all.
  function resumeRun(tries) {
    const r = savedRun(); if (!r || bot.run) return;
    const ready = started && candles.length && (r.mode !== 'live' || (live.ok && live.acct));
    if (!ready) { if (tries < 400) setTimeout(() => resumeRun(tries + 1), 1500); else if (r.mode === 'live') { bot.warn = 'The EA could not resume by itself: reconnect MT5 and press Activate.'; paintBot(); } return; }
    bot.mode = r.mode === 'live' ? 'live' : 'sim'; bot.scan = r.scan === true; resumingNow = true; try { $('#bRun').click(); } finally { resumingNow = false; }
    logEv('START', 'EA resumed after the app was reopened.'); paintBot();
  }
  function botStep() {
    if (bot.scan) { scanStep(); return; }   // the optional scanner has its own market streams
    const n = candles.length; if (!n) return; const price = candles[n - 1].c;
    // Practice exits use the live price only (a candle's old high/low can pre-date the entry and would fake a win).
    if (!isLive()) bot.pos.filter(p => p.pair === cur.pair).slice().forEach(p => { p.pnl = pnlOf(p, price); const buy = p.side === 'BUY', hitSL = buy ? price <= p.sl : price >= p.sl, hitTP = buy ? price >= p.tp : price <= p.tp; if (hitSL) closePos(p, p.sl, 'SL'); else if (hitTP) closePos(p, p.tp, 'TP'); });
    if (!bot.run) return;
    // A NEW structure signal changes the direction. Between signals the adaptive engine may switch sides by itself (see adaptTick).
    const latest = lastSignal(), st0 = adS(cur.pair);
    if (latest && latest.t !== st0.sigT) {
      st0.sigT = latest.t; st0.ok = true; logEv('SIGNAL', latest.side + ' · ' + latest.why + ' @ ' + fmtP(latest.price));
      if (bot.activeBias && bot.activeBias !== latest.side && mixOn()) cutLosers(cur.pair, bot.activeBias);
      if (bot.activeBias !== latest.side) st0.lastFlip = Date.now();
      bot.activeBias = latest.side;
    }
    if (!bot.activeBias) { const seed = currentTrendBias(); if (seed) bot.activeBias = seed.side; }
    if (!bot.activeBias) return;
    adaptiveFill(cur.pair, base(), price, latest || currentTrendBias());
  }
  // Scan mode: on START every market resumes in the direction of its latest signal (or its EMA trend), no need to wait for a brand-new one.
  function pairBias(arr) {
    if (!arr || arr.length < 45) return null;
    for (let j = arr.length - 2, k = 0; j >= 40 && k < 160; j--, k++) { const sg = signalAt(arr, j); if (sg) return sg.side; }
    let e20 = arr[0].c, e50 = arr[0].c; for (let i = 1; i < arr.length - 1; i++) { e20 = arr[i].c * (2 / 21) + e20 * (1 - 2 / 21); e50 = arr[i].c * (2 / 51) + e50 * (1 - 2 / 51); }
    return e20 >= e50 ? 'BUY' : 'SELL';
  }
  function seedScanBias() { Object.keys(PAIRS).forEach(pair => { const sd = pairBias(scanData[pair] && scanData[pair].candles); if (sd) scanBias[pair] = sd; }); }
  function scanStep() {
    if (bot.run && !Object.keys(scanBias).length) seedScanBias();
    if (!bot.run) return; const pairs = Object.keys(scanBias); if (!pairs.length) return;
    const pair = pairs[scanRot++ % pairs.length], arr = scanData[pair] && scanData[pair].candles; if (!arr || !arr.length) return;
    adaptiveFill(pair, arr, arr[arr.length - 1].c, null);
  }
  // Capacity: (max open risk % × equity − stop-loss risk already on the table − orders in flight) ÷ stop loss per position.
  function availableTradeSlots() {
    const eq = Math.max(0, equityNow()), budget = eq * (bot.riskPct / 100), per = Math.max(0.01, bot.slMoney);
    const committed = openRisk() + (bot.inflight + pendingSignals.length) * per;
    return Math.max(0, Math.floor((budget - committed + 1e-8) / per));
  }
  function queueEntry(pair, b, price) {
    if (!bot.run || !b || !b.side) return;
    if (availableTradeSlots() <= 0) return;
    pendingSignals.push({ pair, b: { ...b, side: b.side }, price, key: 'basket:' + pair + ':' + Date.now() });
    processTradeQueue();
  }
  // One new position at a time, spaced by the entry interval, in the active direction. Called every second and on every price update.
  function fillPositionSlots(pair, side, price, signal, keepOpp) {
    if (!bot.run || !side) return;
    const opp = positions().filter(p => p.pair === pair && p.side !== side);
    if (false && opp.length) { if (!reversing) { reversing = true; logEv('REVERSE', 'Indicator is now ' + side + ': closing ' + opp.length + ' ' + opp[0].side + ' position(s) on ' + PAIRS[pair].short + ' first.'); closeSide(pair, opp[0].side, 'REVERSE').finally(() => { reversing = false; paintBot(); }); } return; }
    if (reversing || queueRunning || pendingSignals.length || bot.inflight) return;
    if (Date.now() - bot.last < bot.gapMs) return;
    if (availableTradeSlots() <= 0) { const o = positions().length; bot.note = o ? 'Waiting: the ' + o + ' open position(s) already use the full ' + bot.riskPct + '% risk budget. New entries start as they close, or raise the risk % / lower the stop loss.' : 'Waiting: equity is too small for even one position at this stop loss and risk %. Lower the stop loss or raise the risk %.'; return; }
    bot.note = '';
    const b = signal && signal.side === side ? signal : { side, why: 'Continuous indicator-direction execution', q: 1, price, t: Date.now(), sl: 0, tgt: 0 };
    queueEntry(pair, b, price);
  }
  function executeSignal(pair, b, price) {
    if (!bot.run) return;
    const key = pair + ':' + b.t + ':' + b.side; if (bot.lastSignals[key]) return;
    bot.lastSignals[key] = true; const prevSide = scanBias[pair]; bot.activeBias = b.side; scanBias[pair] = b.side; adS(pair).lastFlip = Date.now(); adS(pair).ok = true; if (prevSide && prevSide !== b.side && mixOn()) cutLosers(pair, prevSide);
    logEv('SIGNAL', PAIRS[pair].short + ' · ' + b.side + ' · ' + (b.why || 'indicator') + ' @ ' + fmtP(b.price || price, pair));
    fillPositionSlots(pair, b.side, price, b, mixOn());
  }
  async function processTradeQueue() {
    if (queueRunning) return; queueRunning = true;
    try {
      while (pendingSignals.length && bot.run) {
        const item = pendingSignals[0], { pair, b, price } = item;
        if (isLive() && !live.specs[pair] && !(pair === cur.pair && live.spec)) { loadSpec(pair); break; }
        if (!mixOn() && positions().some(p => p.pair === pair && p.side !== b.side)) { pendingSignals.shift(); continue; }   // the reversal logic in fillPositionSlots closes these first
        const pl = plan(b, price, pair);
        if (!pl.allowed) { bot.warn = pl.reason; logEv('WARN', pl.reason); pendingSignals.shift(); paintBot(); continue; }
        if (isLive() && live.acct && Number(live.acct.freeMargin) < 0.25 * Number(live.acct.equity)) { bot.warn = 'Free margin is low. Waiting rather than opening another position.'; pendingSignals.length = 0; paintBot(); break; }
        pendingSignals.shift(); bot.inflight++;
        try { await openPos(b, pl, price, pair); } finally { bot.inflight--; }
        maybeCompound(); paintBot();
      }
    } finally { queueRunning = false; }
  }
  const setHTML = (el, h) => { if (el._h !== h) { el._h = h; el.innerHTML = h; } };   // only redraw when it changed, so taps are never lost
  function paintBot() {
    const lv = isLive(), P = positions(), A0 = document.activeElement;
    cloudPaint();
    $('#bState').textContent = (lv ? 'Live MT5' : 'Practice') + ' · ' + (bot.run ? 'running' : 'stopped');
    setHTML($('#bMode'), [['sim', 'Practice'], ['live', 'Live MT5']].map(k => '<button class="sn-chip' + (bot.mode === k[0] ? ' on' : '') + '" data-m="' + k[0] + '" type="button">' + k[1] + '</button>').join(''));
    if (A0 !== $('#bLot')) $('#bLot').value = String(Number(bot.lot.toFixed(3)));
    if (A0 !== $('#bTPMoney')) $('#bTPMoney').value = bot.tpMoney;
    if (A0 !== $('#bSLMoney')) $('#bSLMoney').value = bot.slMoney;
    if (A0 !== $('#bRisk')) $('#bRisk').value = bot.riskPct;
    if (A0 !== $('#bGap')) $('#bGap').value = bot.gapMs / 1000;
    $('#bScan').checked = bot.scan; $('#bAdapt').checked = bot.adapt; $('#bMix').checked = bot.mix; $('#bMix').disabled = !bot.adapt;
    $('#bRun').disabled = bot.run;
    $('#bStop').disabled = !bot.run; $('#bBal').disabled = bot.run || P.length > 0; $('#bBalWrap').style.display = lv ? 'none' : '';
    { const al = $('#bAlert'); let msg = '', tone = 'warn';
      if (lv && !live.ok) msg = 'Live MT5 is not connected, so no trades can be placed. Open "Connect MT5" below and connect your Deriv MT5 account (the connection is forgotten when the app is closed), or switch to Practice.';
      else if (bot.warn) msg = bot.warn;
      else if (bot.run && lv && !live.specs[cur.pair] && !live.spec) msg = 'Started. Loading this market\u2019s details from MT5; the first trade opens as soon as they arrive.';
      else if (bot.run && bot.note) msg = bot.note;
      else if (bot.run && !candles.length) msg = 'Started. Waiting for chart data to load; trading begins automatically.';
      else if (bot.run) { tone = 'ok'; msg = 'Running. ' + (bot.activeBias ? 'Direction: ' + bot.activeBias + '.' : 'Choosing a direction.') + adaptStatus(); }
      if (al) { al.style.display = msg ? '' : 'none'; if (al._m !== msg) { al._m = msg; al.textContent = msg; } al.style.borderColor = tone === 'ok' ? '#22c55e55' : '#f59e0b55'; al.style.background = tone === 'ok' ? '#22c55e18' : '#f59e0b18'; al.style.color = tone === 'ok' ? '#15803d' : '#b45309'; } }
    $('#bInfo').textContent = 'How it trades: START follows the latest BUY/SELL signal (or the EMA trend if none yet). It opens one small ' + Number(bot.lot.toFixed(3)) + '-lot position about every ' + (bot.gapMs / 1000) + 's, each with its own broker-side take profit ' + money(bot.tpMoney) + ' and stop loss ' + money(-bot.slMoney) + '. When a position closes, the next one opens in the same direction. A new opposite signal closes the basket and reverses.' + (bot.adapt ? ' Smart switching is ON: it can also switch sides on its own when candle patterns and momentum turn and the current side keeps losing' + (mixOn() ? ', and it opens short pullback trades against the main direction' : '') + '.' : '') + ' Up to ' + bot.riskPct + '% of equity is risked at once (room for ' + availableTradeSlots() + ' more right now). ' + (bot.scan ? 'Multi-market scanner ON.' : 'Trading the selected chart market only.') + (bot.run && bot.note ? ' ' + bot.note : '') + (bot.warn ? ' ' + bot.warn : '') + (lv && live.err ? ' MT5: ' + live.err : '') + (lv && !live.ok ? ' Connect your Deriv MT5 account before live trading.' : '');
    const won = lv ? live.wins : bot.w, lost = lv ? live.loss : bot.l, closed = lv ? live.closed : bot.pnl, fl = P.reduce((a, p) => a + (p.pnl || 0), 0);
    setHTML($('#bStats'), '<span>Balance ' + money(balance()) + '</span><span>Equity ' + money(equityNow()) + '</span><span style="color:' + (closed >= 0 ? '#15803d' : '#dc2626') + '">Closed ' + money(closed) + '</span><span style="color:' + (fl >= 0 ? '#15803d' : '#dc2626') + '">Floating ' + money(fl) + '</span><span>Won ' + won + ' · Lost ' + lost + '</span><span>Open ' + P.length + ' · room for ' + availableTradeSlots() + ' more</span>');
    setHTML($('#bPos'), P.length ? P.slice(-40).reverse().map(p => { const k = p.pair || Object.keys(PAIRS).find(x => PAIRS[x].mt5 === p.symbol) || cur.pair, dp = PAIRS[k].dec; return '<tr><td>' + PAIRS[k].short + '</td><td class="' + (p.side === 'BUY' ? 'up' : 'dn') + '">' + p.side + '</td><td>' + Number(p.lot).toFixed(3) + '</td><td>' + Number(p.entry).toFixed(dp) + '</td><td>' + Number(p.sl || 0).toFixed(dp) + '</td><td>' + Number(p.tp || 0).toFixed(dp) + '</td><td class="' + (p.pnl >= 0 ? 'up' : 'dn') + '">' + money(p.pnl) + '</td></tr>'; }).join('') : '<tr><td colspan="7" style="color:#64748b">No open trades.</td></tr>');
    if (logDirty) { logDirty = false; }
  }
  $('#bMode').addEventListener('click',e=>{const b=e.target.closest('[data-m]');if(!b||bot.run)return;bot.mode=b.dataset.m;bot.warn='';if(isLive())loadSpec(cur.pair);paintBot();});
  $('#bLot').addEventListener('change',()=>{if(bot.run)return;const v=Number($('#bLot').value);if(Number.isFinite(v)&&v>=0.001&&v<=1){bot.lot=v;bot.baseLot=v;saveBot();}paintBot();});
  $('#bTPMoney').addEventListener('change',()=>{if(bot.run)return;const v=Number($('#bTPMoney').value);if(v>0)bot.tpMoney=v;saveBot();paintBot();});
  $('#bSLMoney').addEventListener('change',()=>{if(bot.run)return;const v=Number($('#bSLMoney').value);if(v>0)bot.slMoney=v;saveBot();paintBot();});
  $('#bRisk').addEventListener('change',()=>{const v=Number($('#bRisk').value);if(v>=1&&v<=50)bot.riskPct=v;saveBot();paintBot();});
  $('#bGap').addEventListener('change',()=>{const v=Number($('#bGap').value);if(v>=0.5&&v<=60)bot.gapMs=Math.round(v*1000);saveBot();paintBot();});
  $('#bSettingsBtn').addEventListener('click',()=>{const c=$('#bCard'),h=c.classList.toggle('sn-hide-set');$('#bSettingsBtn').setAttribute('aria-expanded',String(!h));$('#bSettingsBtn').textContent=h?'⚙ Settings':'✕ Hide settings';});
  $('#bAdapt').addEventListener('change',()=>{bot.adapt=$('#bAdapt').checked;saveAdapt();paintBot();});
  $('#bMix').addEventListener('change',()=>{bot.mix=$('#bMix').checked;saveAdapt();paintBot();});
  $('#bScan').addEventListener('change',()=>{bot.scan=$('#bScan').checked;saveBot();if(bot.scan&&bot.run){if(isLive())Object.keys(PAIRS).forEach(loadSpec);startScanner();}else if(!bot.scan&&!bot.pos.some(p=>p.pair!==cur.pair)&&!live.pos.some(p=>p.pair!==cur.pair))stopScanner();paintBot();});
  $('#bBal').addEventListener('change',()=>{const v=Number($('#bBal').value);if(v>=10&&!bot.pos.length)bot.bal=v;paintBot();});
  $('#bRun').addEventListener('click',()=>{
    if(cloud.on){bot.warn='The 24/7 server runner is active, so the app does not trade at the same time. Press Stop server first to run the EA here.';paintBot();return;}
    if(!tfOk()){bot.warn=cur.tf===86400?'The 1D chart is for manual trading only. Switch the chart to 30m or 1H to let the bot trade.':'The bot trades on the 30m and 1H signals. Switch the chart to 30m or 1H, then press Activate.';paintBot();return;}
    if(isLive()){if(!live.ok||!live.acct){bot.warn='Live MT5 is not connected. Connect your Deriv MT5 account first (Connect MT5 below), or switch to Practice.';paintBot();return;}loadSpec(cur.pair);if(!resumingNow&&!confirm('LIVE: ITC EA will place REAL trades on Deriv MT5 account '+(live.acct.login||'')+' (balance '+live.acct.balance+' '+(live.acct.currency||'')+'). It stacks many small positions in one direction (with Mix both sides on, some on the other side as pullback trades), so the risk adds up. Start on a DEMO account first. Continue?'))return;}
    else{const v=Number($('#bBal').value);if(!bot.pos.length&&v>=10)bot.bal=v;}
    bot.run=true;bot.resumed=resumingNow;persistRun(true);bot.warn='';bot.note='';bot.fails=0;bot.inflight=0;bot.last=0;reversing=false;scanRot=0;pendingSignals.length=0;bot.lastSignals={};bot.activeBias=null;bot.sigLogged=0;Object.keys(AD).forEach(k=>delete AD[k]);Object.keys(adStreak).forEach(k=>delete adStreak[k]);Object.keys(adHist).forEach(k=>delete adHist[k]);adS(cur.pair).sigT=(lastSignal()||{}).t||0;Object.keys(scanBias).forEach(k=>delete scanBias[k]);
    logEv('START',(isLive()?'Live MT5':'Practice')+' · lot '+bot.lot+' · TP '+money(bot.tpMoney)+' · SL '+money(-bot.slMoney)+' · max open risk '+bot.riskPct+'% · one entry every '+(bot.gapMs/1000)+'s');
    const seed=lastSignal() || currentTrendBias();
    if(!seed){bot.warn='Chart data is still loading. START is armed; the engine will select a direction as soon as timeframe data is available.';}
    else if(!bot.scan){bot.activeBias=seed.side;bot.sigLogged=seed.t;logEv('SIGNAL','Direction: '+seed.side+' · '+seed.why+' · waiting for a good moment to enter');}
    if(bot.scan){if(isLive())Object.keys(PAIRS).forEach(loadSpec);startScanner();seedScanBias();}
    paintBot();
  });
  // ---- 24/7 server runner: the ITC server checks the 1H and 30m signals every minute and trades your connected MT5 account, even when this app is closed ----
  function cloudPaint() {
    const row = $('#bCloud'); if (!row || !cloud) return;
    row.style.display = isLive() && live.ok ? '' : 'none';
    $('#bCloudGo').disabled = cloud.on || cloud.busy; $('#bCloudStop').disabled = !cloud.on || cloud.busy;
    $('#bCloudGo').textContent = cloud.on ? 'Running 24/7 ✓' : 'Run 24/7';
    $('#bCloudNote').textContent = cloud.note || '';
  }
  async function cloudRefresh() {
    if (!isLive() || !live.ok || !live.session || cloud.busy) return;
    try { const j = await bx('/ea/status'); cloud.on = j.status === 'running'; cloud.note = j.status === 'none' ? '' : (j.note || ''); } catch (_) { /* keep the last status */ }
    cloudPaint();
  }
  $('#bCloudGo').addEventListener('click', async () => {
    if (!isLive() || !live.ok || !live.acct) { bot.warn = 'Connect Live MT5 first, then press Run 24/7.'; paintBot(); return; }
    if (!confirm('LIVE 24/7: the ITC server will place REAL trades on Deriv MT5 account ' + (live.acct.login || '') + ' (balance ' + live.acct.balance + ' ' + (live.acct.currency || '') + '), every minute, even when this app is closed, until you press Stop server. Positions keep their own TP and SL. Start on a DEMO account first. Continue?')) return;
    if (bot.run) { bot.run = false; persistRun(false); bot.activeBias = null; pendingSignals.length = 0; }
    cloud.busy = true; cloudPaint();
    try { const j = await bx('/ea/start', { pairs: bot.scan ? Object.keys(PAIRS) : [cur.pair], riskPct: bot.riskPct }); cloud.on = true; cloud.note = j.note || 'Running'; }
    catch (e) { cloud.note = /404|Unknown/i.test(e.message) ? 'The ITC server is out of date. Redeploy worker.js first.' : e.message; }
    cloud.busy = false; cloudPaint(); paintBot();
  });
  $('#bCloudStop').addEventListener('click', async () => {
    cloud.busy = true; cloudPaint();
    try { await bx('/ea/stop', {}); cloud.on = false; cloud.note = 'Stopped · open positions keep their own TP/SL'; } catch (e) { cloud.note = e.message; }
    cloud.busy = false; cloudPaint();
  });
  setInterval(cloudRefresh, 15000); setTimeout(cloudRefresh, 4000);
  setTimeout(()=>resumeRun(0),2500);
  $('#bStop').addEventListener('click',()=>{bot.run=false;persistRun(false);bot.activeBias=null;pendingSignals.length=0;logEv('STOP','Stopped. No new entries; open positions keep their own TP/SL (use Close all to exit them).');if(!bot.pos.some(p=>p.pair!==cur.pair)&&!live.pos.some(p=>p.pair!==cur.pair))stopScanner();paintBot();});
  $('#bCloseAll').addEventListener('click',()=>{if(cloud.on){cloud.on=false;cloud.note='Stopped · closing all EA positions';bx('/ea/stop',{}).catch(()=>{});}persistRun(false);pendingSignals.length=0;botCloseAll().then(()=>{paintBot();draw();});});
  $('#mTest').addEventListener('click', async () => {
    const msg = $('#mMsg'), login = $('#mLogin').value.trim(), server = $('#mServer').value.trim(), password = $('#mPassword').value;
    saveBot();
    try {
      if (live.session && (login !== live.login || server !== live.server)) throw new Error('Remove the current connection before switching to another MT5 account or server.');
      if (live.session && window.ITC_DERIV_ACCOUNT?.getStatus?.().account?.loginid !== live.derivId) throw new Error('Sign in with the same Deriv account used for this MT5 connection.');
      if (!live.session) {
        const token = derivAuth(), authState = window.ITC_DERIV_ACCOUNT && window.ITC_DERIV_ACCOUNT.getStatus ? window.ITC_DERIV_ACCOUNT.getStatus() : {};
        if (!token || !authState.authorized || !authState.account || !authState.account.loginid) throw new Error('Please sign in to ITC with your Deriv account first.');
        if (!/^\d{4,20}$/.test(login)) throw new Error('Enter your Deriv MT5 account number.');
        if (!/^Deriv[A-Za-z0-9-]{1,48}$/.test(server)) throw new Error('Choose the exact Deriv MT5 server shown in Trader’s Hub.');
        if (!password && !live.session) throw new Error('Enter your MT5 master trading password for the first connection.');
        msg.textContent = 'Verifying Deriv login and connecting MT5…';
        const r = await fetch(workerUrl() + '/mt5/connect', { method: 'POST', headers: { 'content-type': 'application/json', 'authorization': 'Bearer ' + token }, body: JSON.stringify({ broker: 'Deriv', derivAccountId: authState.account.loginid, login, server, password }) });
        const j = await r.json().catch(() => ({}));
        if (!r.ok || !j.ok) throw new Error(j.error || (j.pending ? 'Deriv MT5 is still being prepared. Wait 60 seconds and try again.' : 'Could not connect this Deriv MT5 account.'));
        live.session = j.sessionToken; live.login = login; live.server = server; live.derivId = authState.account.loginid;
        try { sessionStorage.setItem('ITC_MT5_SESSION', live.session); sessionStorage.setItem('ITC_MT5_LOGIN', login); sessionStorage.setItem('ITC_MT5_SERVER', server); sessionStorage.setItem('ITC_MT5_DERIV_ID', live.derivId); } catch (_) {}
      }
      $('#mPassword').value = ''; $('#mLogin').value = live.login || login; $('#mServer').value = live.server || server;
      msg.textContent = 'Checking the Deriv MT5 terminal…';
      const j = await bx('/status'); live.acct = j.account; live.ok = true; live.err = ''; bot.warn = ''; Object.keys(PAIRS).forEach(loadSpec);
      msg.textContent = 'Connected · Deriv MT5 ' + (j.account.login || live.login) + ' · ' + (j.account.server || live.server) + ' · ' + j.account.balance + ' ' + (j.account.currency || '') + ' balance'; paintMt5Summary();
    } catch (e) { live.ok = false; msg.textContent = 'Not connected: ' + e.message; }
    finally { $('#mPassword').value = ''; }
    paintBot();
  });
  $('#mDisconnect').addEventListener('click', async () => {
    if (!live.session) { msgClear(); return; }
    if (!confirm('Remove this ITC Sniper connection? Close all ITC Sniper trades first. Your Deriv MT5 account itself will not be closed.')) return;
    const msg = $('#mMsg'); msg.textContent = 'Removing the ITC connection…';
    try { await bx('/disconnect'); } catch (e) { msg.textContent = 'Could not remove connection: ' + e.message; return; }
    live.session = ''; live.ok = false; live.acct = null; live.pos = []; live.login = ''; live.server = ''; live.derivId = '';
    try { sessionStorage.removeItem('ITC_MT5_SESSION'); sessionStorage.removeItem('ITC_MT5_LOGIN'); sessionStorage.removeItem('ITC_MT5_SERVER'); sessionStorage.removeItem('ITC_MT5_DERIV_ID');localStorage.removeItem(LS+'.mt5s'); } catch (_) {}
    msg.textContent = 'ITC MT5 connection removed. Your Deriv MT5 account remains open.'; paintMt5Summary(); paintBot();
  });
  function msgClear(){ $('#mMsg').textContent = 'No active ITC MT5 connection.'; }
  function paintMt5Summary(){ const el = page.querySelector('.sn-det summary'); if (el) el.textContent = live.ok ? 'MT5 connected · ' + (live.login || 'Deriv account') : 'Connect MT5 · Deriv CFD account'; }
  paintMt5Summary();
  if (live.session) { bx('/status').then(j => { live.acct = j.account; live.ok = true; paintMt5Summary(); Object.keys(PAIRS).forEach(loadSpec); paintBot(); }).catch(e => { live.ok = false; live.err = e.message; paintMt5Summary(); $('#mMsg').textContent = 'Reconnect required: ' + e.message; paintBot(); }); }

  // ---------- optional multi-market candle scanner ----------
  let scanWs=null, scanReq={}, scanData={}, scanLast={}, scanConnected=false;
  function stopScanner(){if(scanWs){try{Object.values(scanData).forEach(x=>{if(x.sub)scanWs.send(JSON.stringify({forget:x.sub}));});scanWs.close();}catch(_){}scanWs=null;}scanConnected=false;}
  function startScanner(){
    if((!bot.scan&&!bot.pos.some(p=>p.pair!==cur.pair)&&!live.pos.some(p=>p.pair!==cur.pair))||scanWs||!started)return;
    try{scanWs=new WebSocket(WS_URL);}catch(e){bot.warn='Multi-market scanner could not start.';paintBot();return;}
    scanWs.onopen=()=>{scanConnected=true;Object.keys(PAIRS).forEach((pair,i)=>{scanData[pair]={candles:[],sub:null};const id=7000+i;scanReq[id]=pair;scanWs.send(JSON.stringify({ticks_history:PAIRS[pair].sym,adjust_start_time:1,count:300,end:'latest',style:'candles',granularity:cur.tf,subscribe:1,req_id:id}));});};
    scanWs.onmessage=e=>{let m;try{m=JSON.parse(e.data);}catch(_){return;}if(m.error)return;
      if(m.msg_type==='candles'&&m.echo_req){const pair=scanReq[m.echo_req.req_id];if(!pair)return;scanData[pair].candles=mapC(m.candles);scanData[pair].sub=m.subscription?.id||null;if(bot.run&&bot.scan){const a=scanData[pair].candles,j=a.length-2;if(j>=40){const sig=signalAt(a,j);if(sig){sig.mt=markT(sig.t);const key=pair+':'+sig.t+':'+sig.side;if(!scanLast[key]){scanLast[key]=true;executeSignal(pair,sig,a[a.length-1].c);}}}}return;}
      if(m.msg_type==='ohlc'&&m.ohlc){const pair=Object.keys(PAIRS).find(k=>PAIRS[k].sym===m.ohlc.symbol);if(!pair||!scanData[pair])return;const arr=scanData[pair].candles,o=m.ohlc,t=Number(o.open_time),c={t,o:+o.open,h:+o.high,l:+o.low,c:+o.close};if(!arr.length)return;const last=arr[arr.length-1];if(t===last.t)arr[arr.length-1]=c;else if(t>last.t){arr.push(c);if(arr.length>400)arr.shift();const closed=arr[arr.length-2],j=arr.length-2;if(closed&&j>=25){const sig=signalAt(arr,j);if(sig){sig.mt=markT(sig.t);const key=pair+':'+sig.t+':'+sig.side;if(!scanLast[key]){scanLast[key]=true;const price=arr[arr.length-1].c;if(bot.scan)executeSignal(pair,sig,price);}}}}
        const liveBar=arr[arr.length-1];if(!isLive())bot.pos.filter(p=>p.pair===pair).slice().forEach(p=>{p.pnl=pnlOf(p,liveBar.c);const buy=p.side==='BUY',hitSL=buy?liveBar.c<=p.sl:liveBar.c>=p.sl,hitTP=buy?liveBar.c>=p.tp:liveBar.c<=p.tp;if(hitSL)closePos(p,p.sl,'SL');else if(hitTP)closePos(p,p.tp,'TP');});
      }
    };
    scanWs.onclose=()=>{scanWs=null;scanConnected=false;if((bot.scan||bot.pos.some(p=>p.pair!==cur.pair)||live.pos.some(p=>p.pair!==cur.pair))&&page.classList.contains('active'))setTimeout(startScanner,3000);};
    scanWs.onerror=()=>{};
  }

  // ---------- controls ----------
  const marketSelect = $('#snMarket'), cfdMenu = $('#snCfdMenu'), cfdToggle = $('#snCfdToggle'), tfMenu = $('#snTfMenu'), tfToggle = $('#snTfToggle');
  const paintChips = () => { tfMenu.innerHTML = TFS.map(t => '<button class="' + (t[1] === cur.tf ? 'on' : '') + '" data-tf="' + t[1] + '" type="button">' + t[0] + '</button>').join(''); const t=TFS.find(x=>x[1]===cur.tf); $('#snTfLabel').textContent=t?t[0]:'1H'; };
  marketSelect.value = cur.pair; paintChips();
  cfdToggle.addEventListener('click', () => { const open = cfdMenu.hidden; cfdMenu.hidden = !open; cfdToggle.setAttribute('aria-expanded', String(open)); });
  tfToggle.addEventListener('click', () => { const open=tfMenu.hidden; tfMenu.hidden=!open; tfToggle.setAttribute('aria-expanded',String(open)); });
  marketSelect.addEventListener('change', () => { const next = marketSelect.value; cfdMenu.hidden = true; cfdToggle.setAttribute('aria-expanded', 'false'); if (!PAIRS[next] || next === cur.pair) return; cur.pair = next; bot.activeBias = null; live.spec=null; save(); $('#snMarketHint').textContent = next === 'BTC' ? 'BTC/USD may require a Deriv Crypto MT5 account' : PAIRS[next].name; load(); loadSpec(); paintBot(); });
  tfMenu.addEventListener('click', e => { const b = e.target.closest('[data-tf]'); if (!b) return; tfMenu.hidden = true; tfToggle.setAttribute('aria-expanded', 'false'); if (Number(b.dataset.tf) === cur.tf) return; cur.tf = Number(b.dataset.tf); save(); paintChips(); load(); if(bot.scan){stopScanner();startScanner();} });
  document.addEventListener('click', e => { if (!cfdMenu.hidden && !e.target.closest('.sn-chartmarket')) { cfdMenu.hidden = true; cfdToggle.setAttribute('aria-expanded', 'false'); } if (!tfMenu.hidden && !e.target.closest('#snTfMenu') && !e.target.closest('#snTfToggle')) { tfMenu.hidden = true; tfToggle.setAttribute('aria-expanded', 'false'); } });
  const setZoom = z => { zoom = Math.max(15, Math.min(300, z)); save(); draw(); };
  $('#snZm').addEventListener('click', () => setZoom(zoom * 1.35));
  $('#snZp').addEventListener('click', () => setZoom(zoom / 1.35));
  $('#snNow').addEventListener('click', () => { off = 0; draw(); });
  cv.addEventListener('wheel', e => { e.preventDefault(); setZoom(zoom * (e.deltaY > 0 ? 1.12 : 0.89)); }, { passive: false });
  {
    const ptr = new Map(); let pan = null, pinch = null, moved = false;
    const local = e => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    cv.addEventListener('pointerdown', e => {
      cv.setPointerCapture(e.pointerId); ptr.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved = false;
      if (ptr.size === 1) pan = { x: e.clientX, off }; else if (ptr.size === 2) { const [a, b] = [...ptr.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, zoom }; pan = null; hover = null; }
    });
    cv.addEventListener('pointermove', e => {
      if (!ptr.has(e.pointerId)) { if (e.pointerType === 'mouse') { hover = local(e); draw(); } return; }
      ptr.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (ptr.size >= 2 && pinch) { const [a, b] = [...ptr.values()]; zoom = Math.max(15, Math.min(300, pinch.zoom * pinch.d / (Math.hypot(a.x - b.x, a.y - b.y) || 1))); moved = true; draw(); return; }
      if (pan) { const dx = e.clientX - pan.x; if (Math.abs(dx) > 4) moved = true; if (moved) { hover = null; off = Math.max(0, Math.min(Math.max(0, candles.length - 10), Math.round(pan.off + dx / geo().bw))); } else hover = local(e); draw(); }
    });
    const up = e => { const wasOne = ptr.size === 1; ptr.delete(e.pointerId); if (pinch) save(); if (ptr.size < 2) pinch = null; if (ptr.size === 0) { if (!moved && wasOne && e.type === 'pointerup') { hover = hover ? null : local(e); } pan = null; draw(); } };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') { hover = null; draw(); } });
  }
  if (window.ResizeObserver) new ResizeObserver(() => draw()).observe(cv);
  $('#snMarketHint').textContent = cur.pair === 'BTC' ? 'BTC/USD · may require a Deriv Crypto MT5 account' : PAIRS[cur.pair].name;

  // connect the first time the tab is opened
  const boot = () => { if (started || !page.classList.contains('active')) { if (started && page.classList.contains('active')) { draw(); paintInfo(); } return; } started = true; connect(); setTimeout(() => { draw(); paintInfo(); }, 50); };
  window.addEventListener('itc:page-shown', boot); boot();
  window.ITC_SNIPER = { analyze: () => A, signals: () => [...sigs.values()] };
})();
