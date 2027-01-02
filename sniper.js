// ITC EA V119 — SCALPER: you pick the timeframe (5m/15m/30m/1H) and the market (older note: the bot picked its own timeframe (1m/5m/15m, 30m/1H/4H only strengthen a setup), you pick the market, small profits with a profit-only trailing lock (the stop loss trails forward), auto lot, drawdown-aware risk. Brain: scalper-brain.js.
// (earlier note) V99 — indicator-directed micro-lot basket (one small position every ~second, each with its own TP/SL, refilled in the signal direction), real MT5 close tracking + activity log, richer chart.
// No candlestick-entry strategy. Chart markers show indicator BUY/SELL signals; EMA trend supplies an immediate START direction when no historical marker exists.
(() => {
  'use strict';
  const page = document.getElementById('page-sniper');
  if (!page) return;
  const WS_URL = 'wss://api.derivws.com/trading/v1/options/ws/public';
  // Public Deriv market-data symbols are separate from the exact MT5 Market Watch names.
  const PAIRS = {
    XAU:  { sym: 'frxXAUUSD', mt5: 'XAUUSD', name: 'XAU/USD · Gold', short: 'XAU/USD', sub: 'Gold', dec: 2, size: 100, cat: 'metal' },
    BTC:  { sym: 'cryBTCUSD', mt5: 'BTCUSD', name: 'BTC/USD · Bitcoin', short: 'BTC/USD', sub: 'Bitcoin', dec: 2, size: 1, cat: 'crypto' },
    ETH:  { sym: 'cryETHUSD', mt5: 'ETHUSD', name: 'ETH/USD · Ethereum', short: 'ETH/USD', sub: 'Ethereum', dec: 2, size: 1, cat: 'crypto' },
    EUR:  { sym: 'frxEURUSD', mt5: 'EURUSD', name: 'EUR/USD · Forex', short: 'EUR/USD', sub: 'Euro / US Dollar', dec: 5, size: 100000, cat: 'fx' },
    GBP:  { sym: 'frxGBPUSD', mt5: 'GBPUSD', name: 'GBP/USD · Forex', short: 'GBP/USD', sub: 'British Pound / US Dollar', dec: 5, size: 100000, cat: 'fx' },
    JPY:  { sym: 'frxUSDJPY', mt5: 'USDJPY', name: 'USD/JPY · Forex', short: 'USD/JPY', sub: 'US Dollar / Japanese Yen', dec: 3, size: 100000, cat: 'fx', jpy: true },
    V25:  { sym: '1HZ25V', mt5: 'Volatility 25 (1s) Index', name: 'Volatility 25 (1s)', short: 'V25 (1s)', sub: 'Volatility 25 (1s)', dec: 2, size: 1, cat: 'syn' },
    V50:  { sym: '1HZ50V', mt5: 'Volatility 50 (1s) Index', name: 'Volatility 50 (1s)', short: 'V50 (1s)', sub: 'Volatility 50 (1s)', dec: 2, size: 1, cat: 'syn' },
    V75:  { sym: '1HZ75V', mt5: 'Volatility 75 (1s) Index', name: 'Volatility 75 (1s)', short: 'V75 (1s)', sub: 'Volatility 75 (1s)', dec: 2, size: 1, cat: 'syn' },
    V100: { sym: '1HZ100V', mt5: 'Volatility 100 (1s) Index', name: 'Volatility 100 (1s)', short: 'V100 (1s)', sub: 'Volatility 100 (1s)', dec: 2, size: 1, cat: 'syn' }
  };
  const MKT_GROUPS = [['Metals & crypto', ['XAU', 'BTC', 'ETH']], ['Forex', ['EUR', 'GBP', 'JPY']], ['Volatility · runs 24/7', ['V25', 'V50', 'V75', 'V100']]];
  // forex and gold close for the weekend (about Friday 21:55 to Sunday 22:00 UTC); crypto and the volatility indices never close
  function schedClosed(pair) { const c = PAIRS[pair] && PAIRS[pair].cat; if (c !== 'fx' && c !== 'metal') return false; const d = new Date(), day = d.getUTCDay(), h = d.getUTCHours() + d.getUTCMinutes() / 60; return day === 6 || (day === 5 && h >= 21.9) || (day === 0 && h < 22); }
  const TFS = [['1m', 60], ['5m', 300], ['15m', 900], ['30m', 1800], ['1H', 3600], ['4H', 14400], ['1D', 86400]];
  const LS = 'itc.sniper.v1';
  const LEGACY_SIGNAL_DRAW = false;   // the old per-signal pills / outcome lines are replaced by the Swing indicator; set true to bring them back
  const ind = { on: (() => { try { return localStorage.getItem(LS + '.ind') !== '0'; } catch (_) { return true; } })() };
  const GREEN = '#22c55e', RED = '#ef4444', GOLD = '#f5c842';

  // ---------- page markup ----------
  page.innerHTML = `
<style>
#page-sniper{overflow-x:hidden}
#page-sniper{overflow-x:hidden;color:#172033}
#page-sniper .sn{display:grid;grid-template-columns:minmax(0,1fr);gap:12px;max-width:1180px;margin:0 auto;padding:10px 12px 90px;box-sizing:border-box}
#page-sniper .sn-hero{position:relative;overflow:hidden;padding:12px 16px;border:1px solid #302b20;border-radius:15px;background:radial-gradient(ellipse at 90% 0%,#70551e55,transparent 45%),linear-gradient(125deg,#101722,#1b2431 70%,#171b22);color:#fff;box-shadow:0 10px 26px #0f172a20}
#page-sniper .sn-hero:after{content:'ITC';position:absolute;right:14px;bottom:-18px;font:900 64px/1 system-ui;letter-spacing:-.08em;color:#f5c8420c;pointer-events:none}
#page-sniper .sn-eyebrow{font:850 9px system-ui;letter-spacing:.2em;color:#e7bd55}
#page-sniper .sn-hero h2{margin:5px 0 4px;font:900 clamp(21px,4vw,29px)/1.05 system-ui;letter-spacing:-.04em}
#page-sniper .sn-hero h2 span{color:#f5c842}
#page-sniper .sn-hero p{margin:0;color:#b6c0ce;font:11px/1.5 system-ui;max-width:640px}
#page-sniper .sn>*{min-width:0}
#page-sniper .sn-row{display:flex;flex-wrap:wrap;gap:7px;align-items:center}
#page-sniper .sn-chip{border:1px solid #d5dbe5;background:linear-gradient(180deg,#fff,#f1f4f8);color:#263247;border-radius:9px;padding:8px 12px;font:750 12px system-ui;cursor:pointer;line-height:1}
#page-sniper .sn-riskbtns{display:flex;gap:6px;flex-wrap:wrap;width:100%}#page-sniper .sn-riskbtns .sn-chip{flex:1 1 0;min-width:64px;text-align:center}#page-sniper #bCustomWrap{width:100%}#page-sniper #bCustomWrap[hidden]{display:none}
#page-sniper .sn-themebtn{width:34px;padding:6px 0;display:inline-flex;align-items:center;justify-content:center}#page-sniper .sn-piebtn{display:inline-flex;align-items:center;gap:5px;padding:6px 10px}#page-sniper .sn-wrap.cdark,#page-sniper .sn-wrap.cdark canvas{background:#131722!important;border-color:#2a2e39}#page-sniper .sn-wrap.clight,#page-sniper .sn-wrap.clight canvas{background:#fff!important;border-color:#dbe1e9}
#page-sniper .sn-piebox{position:absolute;right:10px;bottom:48px;z-index:6;width:min(270px,calc(100% - 20px));border-radius:14px;padding:12px 13px;font:600 12px/1.4 system-ui;box-shadow:0 12px 34px rgba(0,0,0,.35);border:1px solid #2a2e39}#page-sniper .sn-piebox[hidden]{display:none}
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

#page-sniper canvas{display:block;width:100%;height:min(62vh,540px);min-height:320px;touch-action:pan-y;cursor:crosshair;background:#fff}
#page-sniper .sn-ctl{position:absolute;bottom:28px;left:10px;display:flex;gap:5px;z-index:2}
#page-sniper .sn-ctl button{width:32px;height:30px;border-radius:8px;border:1px solid #d4dbe5;background:#ffffffed;color:#273449;font:850 15px system-ui;cursor:pointer;padding:0;line-height:1;box-shadow:0 2px 6px #0f172a12}
#page-sniper .sn-ctl button.wide{width:auto;padding:0 10px;font-size:11px}
#page-sniper .sn-side{display:none}
#page-sniper .sn-side button{width:34px;height:34px;border-radius:8px;border:1px solid #d4dbe5;background:#ffffffee;color:#434651;font:700 14px system-ui;cursor:pointer;padding:0;line-height:1;box-shadow:0 2px 6px #0f172a14}
#page-sniper .sn-side button.on{background:#2962ff;border-color:#2962ff;color:#fff}
#page-sniper .sn-pop{position:absolute;left:50px;top:66px;z-index:5;display:flex;flex-direction:column;min-width:176px;max-width:calc(100% - 64px);padding:5px;gap:2px;border:1px solid #d4dbe5;border-radius:10px;background:#fffffff5;box-shadow:0 10px 28px #0f172a30}
#page-sniper .sn-pop[hidden]{display:none}
#page-sniper .sn-pop button,#page-sniper .sn-pop label{display:flex;align-items:center;gap:8px;border:0;border-radius:6px;background:transparent;color:#131722;padding:9px 10px;text-align:left;font:650 12px system-ui;cursor:pointer;width:100%}
#page-sniper .sn-pop button.on{background:#e3ebff;color:#1d4ed8}
#page-sniper .sn-pop button:hover,#page-sniper .sn-pop label:hover{background:#f0f3fa}
#page-sniper .sn-pop input{width:16px;height:16px;accent-color:#2962ff}

#page-sniper .sn-wrap{display:flex;flex-direction:column}
#page-sniper .sn-top{display:flex;align-items:center;gap:8px;padding:9px 10px 7px}
#page-sniper .sn-mkt{flex:1;min-width:0;display:flex;align-items:center;gap:8px;height:38px;padding:0 11px;border:1px solid #d4dbe5;border-radius:10px;background:#f6f8fb;color:#131722;cursor:pointer;text-align:left}
#page-sniper .sn-mkt-sym{font:800 14px system-ui;white-space:nowrap}
#page-sniper .sn-mkt-nm{font:600 11px system-ui;color:#787b86;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
#page-sniper .sn-st{margin-left:auto;font:800 9px system-ui;letter-spacing:.04em;padding:3px 8px;border-radius:20px;background:#dcfce7;color:#15803d;white-space:nowrap}
#page-sniper .sn-st.closed{background:#fef3c7;color:#b45309}
#page-sniper .sn-caret{color:#787b86;font-size:11px}
#page-sniper .sn-tools{display:flex;gap:5px;flex:none}
#page-sniper .sn-tools button{width:38px;height:38px;border-radius:10px;border:1px solid #d4dbe5;background:#fff;color:#434651;font:700 15px system-ui;cursor:pointer;padding:0;line-height:1}
#page-sniper .sn-tools button.on{background:#2962ff;border-color:#2962ff;color:#fff}
#page-sniper .sn-tfs{display:flex;gap:4px;padding:2px 10px 8px;overflow-x:auto;scrollbar-width:none;-webkit-overflow-scrolling:touch;border-bottom:1px solid #eceff4}
#page-sniper .sn-tfs::-webkit-scrollbar{display:none}
#page-sniper .sn-tfs button{flex:1 0 auto;min-width:44px;height:32px;padding:0 10px;border:0;border-radius:8px;background:transparent;color:#787b86;font:750 12px system-ui;cursor:pointer}
#page-sniper .sn-tfs button.on{background:#2962ff;color:#fff;box-shadow:0 2px 8px #2962ff40}
#page-sniper .sn-bar{display:flex;align-items:center;gap:6px;padding:7px 10px;border-top:1px solid #eceff4}
#page-sniper .sn-bar-sp{flex:1}
#page-sniper .sn-bar button{min-width:34px;height:32px;border-radius:8px;border:1px solid #d4dbe5;background:#fff;color:#434651;font:750 13px system-ui;cursor:pointer;padding:0 10px}
#page-sniper .sn-bar button.chip{font-size:11px}
#page-sniper .sn-bar button#snInd.on{background:#16a34a;border-color:#16a34a;color:#fff}
#page-sniper .sn-sheet{position:absolute;z-index:6;left:8px;right:8px;top:52px;max-height:min(60vh,420px);overflow:auto;padding:6px;border:1px solid #d4dbe5;border-radius:12px;background:#fffffff7;box-shadow:0 14px 34px #0f172a33}
#page-sniper .sn-sheet[hidden]{display:none}
#page-sniper .sn-sheet .gh{padding:9px 10px 4px;font:800 10px system-ui;letter-spacing:.08em;text-transform:uppercase;color:#787b86}
#page-sniper .sn-sheet button{display:flex;align-items:center;gap:10px;width:100%;padding:10px;border:0;border-radius:8px;background:transparent;color:#131722;text-align:left;cursor:pointer}
#page-sniper .sn-sheet button.on{background:#e3ebff}
#page-sniper .sn-sheet button:hover{background:#f0f3fa}
#page-sniper .sn-sheet b{font:800 13px system-ui;min-width:78px}
#page-sniper .sn-sheet span{font:600 11px system-ui;color:#787b86;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#page-sniper .sn-sheet i{font:800 9px system-ui;font-style:normal;padding:3px 8px;border-radius:20px;background:#dcfce7;color:#15803d}
#page-sniper .sn-sheet i.closed{background:#fef3c7;color:#b45309}
#page-sniper .sn-sheet p{margin:6px 10px 4px;font:600 10.5px/1.4 system-ui;color:#787b86}
#page-sniper .sn-pop{left:auto;right:8px;top:52px}
html[data-theme="dark"] #page-sniper .sn-mkt{background:#1e222d;border-color:#2a2e39;color:#d1d4dc}
html[data-theme="dark"] #page-sniper .sn-st{background:rgba(74,222,128,.16);color:#4ade80}
html[data-theme="dark"] #page-sniper .sn-st.closed{background:rgba(251,191,36,.16);color:#fbbf24}
html[data-theme="dark"] #page-sniper .sn-tools button,html[data-theme="dark"] #page-sniper .sn-bar button{background:#1e222d;border-color:#2a2e39;color:#d1d4dc}
html[data-theme="dark"] #page-sniper .sn-tools button.on{background:#2962ff;border-color:#2962ff;color:#fff}
html[data-theme="dark"] #page-sniper .sn-bar button#snInd.on{background:#16a34a;border-color:#16a34a;color:#fff}
html[data-theme="dark"] #page-sniper .sn-tfs,html[data-theme="dark"] #page-sniper .sn-bar{border-color:#2a2e39}
html[data-theme="dark"] #page-sniper .sn-tfs button.on{background:#2962ff;color:#fff}
html[data-theme="dark"] #page-sniper .sn-sheet{background:#1e222df7;border-color:#2a2e39}
html[data-theme="dark"] #page-sniper .sn-sheet button{color:#d1d4dc}
html[data-theme="dark"] #page-sniper .sn-sheet button.on{background:#2a3a6a}
html[data-theme="dark"] #page-sniper .sn-sheet button:hover{background:#2a2e39}
html[data-theme="dark"] #page-sniper .sn-sheet i{background:rgba(74,222,128,.16);color:#4ade80}
html[data-theme="dark"] #page-sniper .sn-sheet i.closed{background:rgba(251,191,36,.16);color:#fbbf24}
@media(max-width:520px){#page-sniper .sn-mkt-nm{display:none}#page-sniper .sn-bar button.chip{padding:0 8px}}

.ea-modal{position:fixed;inset:0;z-index:99999;display:flex;align-items:flex-end;justify-content:center;background:rgba(2,6,23,.66);padding:0}
.ea-sheet{width:min(560px,100%);max-height:92vh;overflow:auto;background:#fff;color:#131722;border-radius:18px 18px 0 0;padding:18px 16px 22px;box-shadow:0 -10px 40px #0006;font-family:system-ui}
.ea-sheet h3{margin:0 0 2px;font:850 18px system-ui}.ea-sheet .ea-sub{margin:0 0 12px;font:600 12.5px/1.45 system-ui;color:#64748b}
.ea-step{display:grid;gap:8px;padding:13px;margin:10px 0;border:1px solid #e2e8f0;border-radius:14px;background:#f8fafc}
.ea-step b{font:800 14px system-ui}.ea-step p{margin:0;font:600 12.5px/1.5 system-ui;color:#475569}
.ea-step ol{margin:0;padding-left:20px;display:grid;gap:7px;font:600 12.5px/1.5 system-ui;color:#334155}
.ea-n{display:inline-grid;place-items:center;width:22px;height:22px;margin-right:8px;border-radius:50%;background:#2962ff;color:#fff;font:800 12px system-ui}
.ea-btn{display:block;text-align:center;text-decoration:none;border:0;border-radius:11px;padding:12px 14px;background:#2962ff;color:#fff;font:800 13px system-ui;cursor:pointer}
.ea-btn.alt{background:#fff;color:#2962ff;border:1px solid #2962ff}.ea-btn[aria-disabled="true"]{background:#cbd5e1;color:#475569;pointer-events:none}
.ea-warn{margin:12px 0 0;padding:10px 12px;border-radius:10px;background:#fef3c7;color:#92400e;font:650 11.5px/1.45 system-ui}
.ea-x{float:right;border:0;background:#eef2f7;color:#334155;width:34px;height:34px;border-radius:50%;font:800 16px system-ui;cursor:pointer}
html[data-theme="dark"] .ea-sheet{background:#1e222d;color:#d1d4dc}html[data-theme="dark"] .ea-sheet .ea-sub,html[data-theme="dark"] .ea-step p,html[data-theme="dark"] .ea-step ol{color:#9ca3af}
html[data-theme="dark"] .ea-step{background:#131722;border-color:#2a2e39}html[data-theme="dark"] .ea-x{background:#2a2e39;color:#d1d4dc}html[data-theme="dark"] .ea-btn.alt{background:transparent}
html[data-theme="dark"] .ea-warn{background:rgba(251,191,36,.14);color:#fbbf24}
#page-sniper .sn-hint{position:absolute;left:50%;bottom:64px;transform:translateX(-50%);z-index:4;display:none;max-width:86%;padding:7px 12px;border-radius:20px;background:#131722e6;color:#fff;font:700 11px system-ui;text-align:center;pointer-events:none}
html[data-theme="dark"] #page-sniper .sn-side button{background:#1e222d;border-color:#2a2e39;color:#d1d4dc}
html[data-theme="dark"] #page-sniper .sn-side button.on{background:#2962ff;border-color:#2962ff;color:#fff}
html[data-theme="dark"] #page-sniper .sn-pop{background:#1e222df5;border-color:#2a2e39}
html[data-theme="dark"] #page-sniper .sn-pop button,html[data-theme="dark"] #page-sniper .sn-pop label{color:#d1d4dc}
html[data-theme="dark"] #page-sniper .sn-pop button.on{background:#2a3a6a;color:#9db8ff}
html[data-theme="dark"] #page-sniper .sn-pop button:hover,html[data-theme="dark"] #page-sniper .sn-pop label:hover{background:#2a2e39}

#page-sniper .sn-ctl button#snInd{font-weight:900;color:#475569}#page-sniper .sn-ctl button#snInd.on{background:#16a34a;border-color:#16a34a;color:#fff}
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
html[data-theme="dark"] #page-sniper .sn-chip.on,#page-sniper #bTfRow .sn-chip.on{background:linear-gradient(135deg,#ffe58a,#d4a52c);color:#241a00;border-color:#c89516;font-weight:900}
html[data-theme="dark"] #page-sniper .sn-scanrow{background:#1f2937;border-color:#4b5563}
html[data-theme="dark"] #page-sniper .sn-scan-toggle,
html[data-theme="dark"] #page-sniper .sn-subhead,
html[data-theme="dark"] #page-sniper table{color:#e5e7eb}
html[data-theme="dark"] #page-sniper td,
html[data-theme="dark"] #page-sniper th{border-color:#374151}
html[data-theme="dark"] #page-sniper th{background:#1f2937;color:#cbd5e1}
html[data-theme="dark"] #page-sniper .sn-note,
html[data-theme="dark"] #page-sniper label.sn-f{color:#cbd5e1}
html[data-theme="dark"] #page-sniper .sn-wrap{background:#131722;border-color:#2a2e39}
html[data-theme="dark"] #page-sniper canvas{background:#131722}
html[data-theme="dark"] #page-sniper .sn-logbox{background:#0b1220;border-color:#374151;color:#e5e7eb}
html[data-theme="dark"] #page-sniper .sn-logbox>div{border-color:#1f2937}
html[data-theme="dark"] #page-sniper .sn-logbox .k-OPEN{color:#38bdf8}html[data-theme="dark"] #page-sniper .sn-logbox .k-TP{color:#4ade80}html[data-theme="dark"] #page-sniper .sn-logbox .k-CLOSE,html[data-theme="dark"] #page-sniper .sn-logbox .k-REVERSE,html[data-theme="dark"] #page-sniper .sn-logbox .k-INFO{color:#cbd5e1}
#bCard .sn-row:has(#bRun){flex-wrap:wrap;gap:10px}#bRun,#bStop,#bCloseAll,#bSettingsBtn{flex:1 1 45%;min-height:56px;font-size:16px;font-weight:900;border-radius:12px}
#bCard.sn-hide-set #bMode,#bCard.sn-hide-set #bRiskRow,#bCard.sn-hide-set .sn-settings,#bCard.sn-hide-set .sn-scanrow,#bCard.sn-hide-set #bBalWrap,#bCard.sn-hide-set details.sn-det{display:none!important}
#page-sniper .sn-wrap{border-radius:20px;border-color:#d4a52c66;box-shadow:0 16px 40px #0f172a1f}
#page-sniper .sn-wrap .sn-tfs button.on{background:linear-gradient(135deg,#ffe58a,#d4a52c);color:#241a00;box-shadow:none}
#page-sniper .sn-row2{flex-wrap:wrap}
#page-sniper .sn-side button.sn-xt{width:auto;min-width:38px;padding:0 8px;font-size:11px}
#page-sniper .sn-side button.on{background:#d4a52c;border-color:#d4a52c;color:#241a00}
html[data-theme="dark"] #page-sniper .sn-wrap,#page-sniper .sn-wrap.cdark,#page-sniper .sn-wrap.cdark canvas{background:#0d1424!important}
#snSide button#snBtnBB::after{content:"Bands"}#snSide button#snBtnRsi::after{content:"Momentum"}#snSide button#snBtnHL::after{content:"Range"}#snSide button#snBtnCsv::after{content:"Export"}
html body #page-sniper #snSide button#snBtnBB:not(#_a):not(#_b),html body #page-sniper #snSide button#snBtnRsi:not(#_a):not(#_b),html body #page-sniper #snSide button#snBtnMacd:not(#_a):not(#_b),html body #page-sniper #snSide button#snBtnSt:not(#_a):not(#_b),html body #page-sniper #snSide button#snBtnPv:not(#_a):not(#_b),html body #page-sniper #snSide button#snBtnLv:not(#_a):not(#_b),html body #page-sniper #snSide button#snBtnHL:not(#_a):not(#_b),html body #page-sniper #snSide button#snBtnMag:not(#_a):not(#_b),html body #page-sniper #snSide button#snBtnHide:not(#_a):not(#_b),html body #page-sniper #snSide button#snBtnLot:not(#_a):not(#_b){display:none!important}
#page-sniper #snPop{max-height:min(60vh,430px);overflow-y:auto}
@media(max-width:760px){html body #page-sniper .sn-row2 .sn-tools#snSide:not(#_a):not(#_b){grid-template-columns:repeat(2,minmax(0,1fr))!important}#snSide button#snBtnCsv{grid-column:1/-1}}
html body #page-sniper #snSide button#snBtnE200:not(#_a):not(#_b),html body #page-sniper #snSide button#snBtnDc:not(#_a):not(#_b),html body #page-sniper #snSide button#snBtnSum:not(#_a):not(#_b){display:none!important}
#snSide button#snBtnLong::after{content:"Long"}#snSide button#snBtnShort::after{content:"Short"}#snSide button#snBtnReset::after{content:"Latest"}
#snSide button#snBtnLong{color:#16a34a!important;-webkit-text-fill-color:#16a34a!important}#snSide button#snBtnShort{color:#dc2626!important;-webkit-text-fill-color:#dc2626!important}
@media(max-width:760px){html body #page-sniper .sn-row2 .sn-tools#snSide:not(#_a):not(#_b):not(#_c){grid-template-columns:repeat(5,minmax(0,1fr))!important}#snSide button#snBtnCsv{grid-column:auto!important}}
@media(min-width:761px){html body #page-sniper .sn-row2 .sn-tools#snSide:not(#_a):not(#_b):not(#_c){grid-template-columns:none!important;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr)}}
</style>
<div class="sn">
  
  <div class="sn-wrap">
    <div class="sn-top"><button class="sn-mkt" id="snMktBtn" type="button" aria-expanded="false" aria-label="Choose market"><span class="sn-mkt-sym" id="snMktSym">XAU/USD</span><span class="sn-mkt-nm" id="snMktNm">Gold</span><span class="sn-st" id="snMktSt">LIVE</span><span class="sn-caret">▾</span></button>
      <div class="sn-tools" id="snSide"><button id="snBtnDraw" type="button" title="Drawing tools" aria-label="Drawing tools">✎</button><button id="snBtnStyle" type="button" title="Chart style" aria-label="Chart style">▥</button><button id="snBtnFx" type="button" title="Indicators" aria-label="Indicators"><i style="font:italic 800 14px serif">fx</i></button></div></div>
    <div class="sn-tfs" id="snTfs" role="group" aria-label="Timeframe"></div>
    <div class="sn-sheet" id="snMktSheet" hidden></div><div class="sn-pop" id="snPop" hidden></div>
    <canvas id="snCanvas"></canvas><div class="sn-hint" id="snHint"></div><div class="sn-piebox" id="snPieBox" hidden></div>
    <div class="sn-bar"><button id="snInd" class="chip" type="button" aria-pressed="true">Indicator: ON</button><button id="snPie" class="chip sn-piebtn" type="button" aria-label="Indicator accuracy" title="How accurate the indicator is on this timeframe"><svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M12 3a9 9 0 1 0 9 9h-9z" fill="currentColor" opacity=".3"/><path d="M12 3v9h9a9 9 0 0 0-9-9z" fill="currentColor"/></svg><span>Accuracy</span></button><button id="snTheme" class="chip sn-themebtn" type="button" aria-label="Switch chart between dark and light" title="Chart dark / light"></button><span class="sn-bar-sp"></span><button id="snZm" type="button" aria-label="Zoom out">−</button><button id="snZp" type="button" aria-label="Zoom in">+</button><button id="snNow" class="chip" type="button">Latest</button></div></div>
  <div class="sn-card"><div class="sn-sig"><div class="sn-badge" id="snBadge">WAIT</div><div style="min-width:0"><div id="snWhy" style="font:750 13px system-ui;color:#243247">Loading the chart…</div><div class="sn-note" id="snPlan"></div></div></div>
    <div class="sn-note" id="snStatus"></div></div>
  <div class="sn-card sn-hide-set" id="bCard">
    <div class="sn-row"><b style="font:900 14px system-ui;color:#f5c842">ITC EA · Automated Trader</b><span class="sn-note" id="bState"></span></div>
    <div class="sn-row" id="bTfRow" style="flex-wrap:wrap"><b style="font:850 12px system-ui;width:100%">Timeframe</b></div><div class="sn-row" id="bMode"></div>
    <div class="sn-row sn-risk" id="bRiskRow" style="flex-wrap:wrap"><b style="font:850 12px system-ui;width:100%">Lot size · risk</b><div class="sn-riskbtns" id="bRiskBtns"></div><label class="sn-f" id="bCustomWrap" hidden>Your lot size<input id="bCustomLot" type="number" min="0.001" max="1" step="0.01" inputmode="decimal" placeholder="e.g. 0.05"></label><div class="sn-note" id="bRiskNote"></div></div>
    <div class="sn-grid sn-settings"><label class="sn-f" style="display:none">Lot size per position<input id="bLot" type="number" min="0.001" max="1.00" step="0.01" value="0.01"></label><label class="sn-f" style="display:none">Take profit per position<input id="bTPMoney" type="number" min="0.01" step="0.25" value="1"></label><label class="sn-f" style="display:none">Stop loss per position<input id="bSLMoney" type="number" min="0.01" step="0.25" value="3"></label><label class="sn-f">Take profit per trade ($) · empty = auto<input id="bTPUser" type="number" min="0.05" step="0.25" placeholder="Auto" inputmode="decimal"></label><label class="sn-f">Stop loss per trade ($) · empty = auto<input id="bSLUser" type="number" min="0.05" step="0.25" placeholder="Auto" inputmode="decimal"></label><label class="sn-f" style="display:none">Max open risk · % of equity<input id="bRisk" type="number" min="1" max="50" step="1" value="20"></label><label class="sn-f" style="display:none">Seconds between entries<input id="bGap" type="number" min="0.5" max="60" step="0.5" value="1"></label></div>
    <div class="sn-mpick"><span class="sn-mpick-l">Market the bot trades</span><button type="button" class="sn-mpick-btn" id="bMarketBtn" aria-expanded="false"></button><div class="sn-mpick-list" id="bMktList" hidden></div></div>
    <div class="sn-row sn-scanrow"><label class="sn-scan-toggle"><input id="bScan" type="checkbox"> <span class="sn-switch"></span> Scan & trade multiple markets</label><span class="sn-note">Off · the bot trades only the market chosen above. On · it scans every market.</span></div>
    <div class="sn-row sn-scanrow" style="display:none"><label class="sn-scan-toggle"><input id="bAdapt" type="checkbox"> <span class="sn-switch"></span> Smart switching · follow the side that is winning</label></div>
    <div class="sn-row sn-scanrow" style="display:none"><label class="sn-scan-toggle"><input id="bMix" type="checkbox"> <span class="sn-switch"></span> Mix both sides · pullback trades</label></div>
    <div class="sn-note" id="bAdaptNote" style="display:none">Smart switching reads candlestick patterns, momentum and its own recent losses. When the current side keeps losing and the other side is moving into profit, it cuts the losing trades, lets the winners run to take profit and switches. Mix both sides also opens short pullback trades against the main direction. Lot size never increases after a loss.</div>
    <div class="sn-grid" id="bBalWrap"><label class="sn-f">Practice balance ($)<input id="bBal" type="number" min="10" step="10" value="1500"></label></div>
    <div class="sn-row" id="bEntryRow" style="flex-wrap:wrap"><b style="font:850 12px system-ui;width:100%">When I press Activate</b><div class="sn-riskbtns" id="bEntryBtns"></div><div class="sn-note" id="bEntryNote" style="width:100%"></div></div>
    <div class="sn-row"><button class="sn-go" id="bRun" type="button">Activate</button><button class="sn-go stop" id="bStop" type="button" disabled>Stop</button><button class="sn-chip" id="bCloseAll" type="button">Close all</button><button class="sn-chip" id="bSettingsBtn" type="button" aria-expanded="false">⚙ Settings</button><button class="sn-chip" id="eaToolsBtn" type="button">📊 Tools</button></div><div class="sn-row" id="eaStoreRow"><button class="sn-chip" id="eaStoreBtn" type="button" style="width:100%;font-weight:800">🛒 Trade on your own MT5 · Get the ITC EA</button></div><div class="sn-row sn-scanrow" id="bCloud" style="display:none"><b style="font:850 12px system-ui">☁ 24/7 on server</b><button class="sn-chip" id="bCloudGo" type="button">Run 24/7</button><button class="sn-chip" id="bCloudStop" type="button" disabled>Stop server</button><span class="sn-note" id="bCloudNote" style="flex-basis:100%"></span></div><div id="bAlert" role="status" style="display:none;margin:8px 0 0;padding:9px 11px;border-radius:10px;font:700 12px/1.4 system-ui;border:1px solid #f59e0b55;background:#f59e0b18;color:#b45309"></div>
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
  const HTF = { 60: 3600, 300: 3600, 900: 3600, 1800: 14400, 3600: 14400, 14400: 86400 }, HNAME = { 3600: '1H', 14400: '4H', 86400: '1D' };
  let candlesH = [], subIdH = null, tokenH = 0; const sigsH = new Map();
  let zoom = 90, off = -12, lockScale = null, A = null, started = false, hover = null, mktClosed = false;   // mktClosed: the feed says the market is closed, so the chart shows its last session
  let magnet = false, hideDr = false, showLevels = false, riskPlan = null;
  // support and resistance: swing highs and lows of the last 250 candles, grouped where price turned more than once
  function keyLevels() {
    const B = candles.slice(-250); if (B.length < 30) return [];
    const atr = B.slice(-14).reduce((a, c) => a + (c.h - c.l), 0) / 14 || 1, turns = [];
    for (let i = 4; i < B.length - 4; i++) { const near = B.slice(i - 4, i + 5); if (B[i].h === Math.max(...near.map(c => c.h))) turns.push(B[i].h); if (B[i].l === Math.min(...near.map(c => c.l))) turns.push(B[i].l); }
    const groups = []; turns.sort((a, b) => a - b).forEach(p => { const g = groups[groups.length - 1]; if (g && p - g.p <= atr * .8) { g.p = (g.p * g.n + p) / (g.n + 1); g.n++; } else groups.push({ p, n: 1 }); });
    const now = B[B.length - 1].c, best = list => list.filter(g => g.n >= 2).sort((a, b) => Math.abs(a.p - now) - Math.abs(b.p - now)).slice(0, 2);
    return best(groups.filter(g => g.p > now)).map(g => ({ p: g.p, above: true })).concat(best(groups.filter(g => g.p <= now)).map(g => ({ p: g.p, above: false })));
  }
  const AK = () => LS + '.alerts.' + cur.pair;
  function alerts() { try { const l = JSON.parse(localStorage.getItem(AK()) || '[]'); return Array.isArray(l) ? l : []; } catch (_) { return []; } }
  let tool = 'cursor', dg = null, pend = null, selId = null;   // drawing tools
  const PENS = [['#2962ff', 'Blue'], ['#ef4444', 'Red'], ['#16a34a', 'Green'], ['#f59e0b', 'Orange']]; let penColor = '#2962ff';
  const STYLES = [['candles', 'Candles'], ['ha', 'Heikin Ashi'], ['line', 'Line'], ['area', 'Area'], ['hollow', 'Hollow candles'], ['bars', 'OHLC bars'], ['step', 'Step line'], ['trend', 'Trend colours']];
  const PALS = { teal: ['Teal / coral', '#12b8a6', '#f6465d'], classic: ['Green / red', '#16a34a', '#ef4444'], ocean: ['Blue / orange', '#2f7cf6', '#f59e0b'], royal: ['Gold / violet', '#d4a52c', '#8b5cf6'] };
  let pal = (() => { try { const v = localStorage.getItem(LS + '.pal'); return PALS[v] ? v : 'teal'; } catch (_) { return 'teal'; } })();
  let cstyle = (() => { try { const v = localStorage.getItem(LS + '.style'); return STYLES.some(x => x[0] === v) ? v : 'candles'; } catch (_) { return 'candles'; } })();
  const ov = (() => { try { return Object.assign({ ema20: false, ema50: false }, JSON.parse(localStorage.getItem(LS + '.ov2') || '{}')); } catch (_) { return { ema20: false, ema50: false }; } })();   // only the Swing indicator is on by default; EMAs are the person's choice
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
    candles = []; candles5 = []; sigs.clear(); off = -12; A = null; mktClosed = false; token = ++reqN; token5 = 0; status = 'Loading ' + PAIRS[cur.pair].name + '…'; paintInfo(); draw();
    const req = (g, id) => send({ ticks_history: PAIRS[cur.pair].sym, adjust_start_time: 1, count: 300, end: 'latest', style: 'candles', granularity: g, subscribe: 1, req_id: id });
    req(cur.tf, token);
    if (cur.tf === 60) { token5 = ++reqN; req(300, token5); }
    if (HTF[cur.tf]) { tokenH = ++reqN; req(HTF[cur.tf], tokenH); }
  }
  const mapC = list => (list || []).map(c => ({ t: Number(c.epoch), o: +c.open, h: +c.high, l: +c.low, c: +c.close }));
  function onMsg(m) {
    if (m.error) {
      if (m.echo_req && m.echo_req.ticks_history) {
        // a closed market refuses a live subscription: ask again without it, which returns the last session that was traded
        if (/closed|MarketIsClosed/i.test((m.error.message || '') + ' ' + (m.error.code || '')) && m.echo_req.subscribe) { mktClosed = true; const q = Object.assign({}, m.echo_req); delete q.subscribe; status = 'Market closed · loading its last session…'; paintInfo(); send(q); return; }
        status = 'Chart feed: ' + (m.error.message || 'error'); paintInfo();
      }
      return;
    }
    if (m.msg_type === 'candles' && m.echo_req) {
      const id = m.echo_req.req_id;
      if (id === tokenH && tokenH) { subIdH = (m.subscription && m.subscription.id) || null; candlesH = mapC(m.candles); rebuildH(); refresh(); return; }
      if (id === token) { subId = (m.subscription && m.subscription.id) || null; candles = mapC(m.candles); }
      else if (id === token5) { subId5 = (m.subscription && m.subscription.id) || null; candles5 = mapC(m.candles); }
      else return;
      if (candles.length && (cur.tf !== 60 || candles5.length)) { const lastT = candles[candles.length - 1].t; if (Date.now() / 1000 - lastT > Math.max(900, cur.tf * 3) && schedClosed(cur.pair)) mktClosed = true; status = mktClosed ? 'Market closed · showing the last session' : 'Live'; rebuildSigs(); refresh(); }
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
  const QUALITY_ON = true;   // set to false to go back to every signal (more signals, more of them in choppy markets)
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
    // QUALITY FILTER (v265): quality over quantity. A signal is only given when the market is really trending, not drifting sideways.
    //  1) trend strength: over the last 20 candles price must have travelled in a fairly straight line (efficiency 0.30 or more; 1 = straight, 0 = pure chop)
    //  2) the 20-EMA must be leaning the signal's way (BUY: rising, SELL: falling) by at least 0.08 ATR over the last 5 candles
    // On test data this removed about half of the signals (almost all of them from choppy, sideways markets) and raised the share that moved the right way.
    if (QUALITY_ON && sub.length > 30) {
      const n = 20, last = sub.length - 1; let path = 0; for (let i = last - n + 1; i <= last; i++) path += Math.abs(sub[i].c - sub[i - 1].c);
      const effRatio = path ? Math.abs(sub[last].c - sub[last - n].c) / path : 0;
      let e1 = sub[0].c, e0 = sub[0].c; const kk = 2 / 21; for (let i = 1; i <= last; i++) { e1 = sub[i].c * kk + e1 * (1 - kk); if (i === last - 5) e0 = e1; }
      const dirQ = aligned[0].side === 'BUY' ? 1 : -1;
      if (effRatio < 0.30 || dirQ * (e1 - e0) < 0.08 * atr) return null;
    }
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
  const geo = () => { const W = cv.clientWidth, H = cv.clientHeight, axis = 64, padT = 32, padB = 22, cw = W - axis, N = Math.max(15, Math.min(300, Math.round(zoom))), bw = (cw - 34) / N, n = candles.length, o = Math.max(-Math.round(N * 0.7), Math.min(off, Math.max(0, n - 10))), end = n - 1 - Math.max(0, o), start = n - 1 - o - N + 1; return { W, H, axis, padT, padB, cw, N, bw, n, end, start }; };
  const tfLabel = (t, step) => { const d = new Date(t * 1000); return step >= 86400 || (d.getHours() === 0 && d.getMinutes() === 0) ? d.toLocaleDateString([], { day: '2-digit', month: 'short' }) : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false }); };

  // ---------- ITC Swing indicator: straight zigzag lines joining swing highs / lows, SELL at a top, BUY at a bottom ----------
  // A swing is only confirmed after price has reversed by SWK x ATR from the extreme, using CLOSED candles only, so signals never repaint.
  // The tag is drawn on the swing bar; results are measured from the CLOSE of the candle that confirmed the swing (the first price you could really have traded) to the close that confirmed the next one.
  let SWK = (() => { try { const v = parseFloat(localStorage.getItem(LS + '.swk')); return v >= 0.5 && v <= 3 ? v : 1.5; } catch (_) { return 1.5; } })();   // reversal needed (in ATRs) to confirm a swing: smaller = faster signals, more false ones
  let swKey = '', swData = null;
  function buildSwing() {
    const B = base(), n = B.length; if (n < 30) return null;
    const lastC = B[n - 1], key = cur.pair + '|' + SWK + '|' + cur.tf + '|' + n + '|' + lastC.t + '|' + B[n - 2].c;   // closed candles only, so the key moves once per candle
    if (key === swKey) return swData;
    const tr = B.map((c, i) => i ? Math.max(c.h - c.l, Math.abs(c.h - B[i - 1].c), Math.abs(c.l - B[i - 1].c)) : c.h - c.l), atr = new Array(n).fill(0);
    let run = 0; for (let i = 0; i < n; i++) { run += tr[i]; if (i >= 14) run -= tr[i - 14]; atr[i] = run / Math.min(i + 1, 14); }
    const piv = []; let dir = 0, hi = B[0].h, hiI = 0, lo = B[0].l, loI = 0;
    const addP = (type, i, ci) => piv.push({ type, i, p: type === 'H' ? B[i].h : B[i].l, t: B[i].t, ci, cp: B[ci].c });
    for (let i = 1; i <= n - 2; i++) {   // n-1 is the forming candle: never used to confirm anything
      const c = B[i], thr = atr[i] * SWK; if (!(thr > 0)) continue;
      if (dir === 0) {
        if (c.h > hi) { hi = c.h; hiI = i; } if (c.l < lo) { lo = c.l; loI = i; }
        if (hiI < i && hi - c.l >= thr) { addP('H', hiI, i); dir = -1; lo = c.l; loI = i; }
        else if (loI < i && c.h - lo >= thr) { addP('L', loI, i); dir = 1; hi = c.h; hiI = i; }
      } else if (dir === 1) {
        if (c.h > hi) { hi = c.h; hiI = i; } else if (hi - c.l >= thr) { addP('H', hiI, i); dir = -1; lo = c.l; loI = i; }
      } else {
        if (c.l < lo) { lo = c.l; loI = i; } else if (c.h - lo >= thr) { addP('L', loI, i); dir = 1; hi = c.h; hiI = i; }
      }
    }
    let w = 0, l = 0;
    piv.forEach((q, k) => { const nx = piv[k + 1]; q.buy = q.type === 'L'; if (nx) { q.pl = (nx.cp - q.cp) * (q.buy ? 1 : -1); q.exitI = nx.i; if (q.pl >= 0) w++; else l++; } });
    const acc = { buy: { n: 0, w: 0 }, sell: { n: 0, w: 0 }, trend: { n: 0, w: 0 } };
    const e50 = []; B.forEach((c, i) => { e50[i] = i ? e50[i - 1] + (c.c - e50[i - 1]) * 2 / 51 : c.c; });   // hit rate per side: price moved 0.5 ATR the signal's way before moving 1 ATR against it (the same small-target / wider-stop shape the scalper trades)
    piv.forEach((q, k) => { const a = atr[q.ci]; if (!(a > 0)) return; const dir = q.buy ? 1 : -1, nx = piv[k + 1], end = nx ? nx.ci : n - 2, tp = q.cp + dir * 0.5 * a, sl = q.cp - dir * a; let res = 0;
      for (let j = q.ci + 1; j <= end && !res; j++) { const c = B[j], hitT = dir > 0 ? c.h >= tp : c.l <= tp, hitS = dir > 0 ? c.l <= sl : c.h >= sl; if (hitS) res = -1; else if (hitT) res = 1; }   // both touched in one candle: counted as a miss, to stay cautious
      if (!res) { if (nx) res = q.pl >= 0 ? 1 : -1; else return; }
      const sd = q.buy ? acc.buy : acc.sell; sd.n++; if (res > 0) sd.w++;
      if (q.ci >= 50 && (q.buy ? q.cp > e50[q.ci] : q.cp < e50[q.ci])) { acc.trend.n++; if (res > 0) acc.trend.w++; } });
    let early = null; { const lc = B[n - 2].c, hf = atr[n - 2] * SWK * 0.5; if (dir === 1 && hi - lc >= hf && hf > 0) early = 'SELL'; else if (dir === -1 && lc - lo >= hf && hf > 0) early = 'BUY'; }   // price has already given back half the confirmation distance: an early heads-up, not a confirmed signal
    swKey = key; swData = { piv, dir, early, ext: dir === 1 ? { i: hiI, p: hi, type: 'H' } : dir === -1 ? { i: loI, p: lo, type: 'L' } : null, w, l, acc, B };
    return swData;
  }

  // ---------- TradingView-style helpers: chart geometry shared with the touch handlers, drawings, Heikin Ashi ----------
  let frame = { start: 0, bw: 1, hi: 1, lo: 0, padT: 58, padB: 22, H: 300, cw: 300, n: 0 };
  const FXi = t => { const n = candles.length; if (!n) return 0; if (t >= candles[n - 1].t) return n - 1 + (t - candles[n - 1].t) / cur.tf; if (t <= candles[0].t) return (t - candles[0].t) / cur.tf; let a = 0, b = n - 1; while (b - a > 1) { const m = (a + b) >> 1; if (candles[m].t <= t) a = m; else b = m; } return a + (t - candles[a].t) / ((candles[b].t - candles[a].t) || cur.tf); };
  const FX = t => (FXi(t) - frame.start + 0.5) * frame.bw;
  const FY = p => frame.padT + (frame.hi - p) / (frame.hi - frame.lo) * (frame.H - frame.padT - frame.padB);
  const TX = x => { const n = candles.length, idx = x / frame.bw - 0.5 + frame.start; if (!n) return 0; if (idx >= n - 1) return candles[n - 1].t + (idx - (n - 1)) * cur.tf; if (idx <= 0) return candles[0].t + idx * cur.tf; const i = Math.floor(idx), f = idx - i; return candles[i].t + f * ((candles[i + 1].t - candles[i].t) || cur.tf); };
  const PY = y => frame.hi - (y - frame.padT) / (frame.H - frame.padT - frame.padB) * (frame.hi - frame.lo);
  const pointAt = l => {
    const q = { t: TX(l.x), p: PY(l.y) };
    if (magnet && tool !== 'pen' && tool !== 'erase' && candles.length) {   // snap to the nearest candle's open, high, low or close
      let c = candles[0]; for (const k of candles) if (Math.abs(k.t - q.t) < Math.abs(c.t - q.t)) c = k;
      return { t: c.t, p: [c.o, c.h, c.l, c.c].reduce((best, v) => (Math.abs(v - q.p) < Math.abs(best - q.p) ? v : best), c.o) };
    }
    return q;
  };
  const segDist = (px, py, ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy; let u = L ? ((px - ax) * dx + (py - ay) * dy) / L : 0; u = Math.max(0, Math.min(1, u)); return Math.hypot(px - (ax + u * dx), py - (ay + u * dy)); };
  let drPair = '', drList = [];
  try { if (!localStorage.getItem(LS + '.nofib291')) { Object.keys(localStorage).filter(k => k.indexOf(LS + '.dr.') === 0).forEach(k => { const l = JSON.parse(localStorage.getItem(k) || '[]'); if (Array.isArray(l)) localStorage.setItem(k, JSON.stringify(l.filter(d => d.k !== 'fib'))); }); localStorage.setItem(LS + '.nofib291', '1'); } } catch (_) {}
  const getDr = () => { if (drPair !== cur.pair) { drPair = cur.pair; try { drList = JSON.parse(localStorage.getItem(LS + '.dr.' + cur.pair) || '[]'); } catch (_) { drList = []; } if (!Array.isArray(drList)) drList = []; selId = null; } return drList; };
  const saveDr = () => { if (window.ITC_DRAW) window.ITC_DRAW.save(cur.pair, drList); };
  const undoDr = back => { if (!window.ITC_DRAW) return; const l = window.ITC_DRAW.step(cur.pair, back); if (l) { drPair = cur.pair; drList = l; selId = null; draw(); } };
  window.addEventListener('itc:drawings', e => { if (e.detail === cur.pair) { drPair = ''; getDr(); draw(); } });
  const addDrawing = d => { getDr(); d.id = Date.now() + Math.random(); drList.push(d); selId = d.id; saveDr(); };
  const FIBS = [[0, '#787b86'], [0.236, '#f23645'], [0.382, '#ff9800'], [0.5, '#4caf50'], [0.618, '#089981'], [0.786, '#00bcd4'], [1, '#787b86']];
  function rub(l) { getDr(); drList = window.ITC_DRAW ? window.ITC_DRAW.erase(drList, l, q => ({ x: FX(q.t), y: FY(q.p) }), 13, hitDrawing) : drList; draw(); }
  function hitDrawing(l) {
    const D = getDr(); if (l.x > frame.cw || l.y < frame.padT || l.y > frame.H - frame.padB) return null;   // only taps on the plot area can pick a drawing
    for (let i = D.length - 1; i >= 0; i--) {
      const d = D[i];
      if (d.k === 'long' || d.k === 'short') { const x = FX(d.a.t), x2 = Math.max(FX(d.b.t), x + 60), ys = [FY(d.b.p), FY(d.s)]; if (l.x >= x - 8 && l.x <= x2 + 8 && l.y >= Math.min(...ys) - 8 && l.y <= Math.max(...ys) + 8) return d.id; continue; }
      if (d.k === 'h') { if (Math.abs(FY(d.p) - l.y) < 10) return d.id; continue; }
      if (d.k === 'v') { if (Math.abs(FX(d.t) - l.x) < 10) return d.id; continue; }
      if (d.k === 'text') { const x = FX(d.a.t), y = FY(d.a.p); if (l.x >= x - 8 && l.x <= x + 8 + d.s.length * 8 && Math.abs(l.y - y) < 14) return d.id; continue; }
      if (d.k === 'ray' || d.k === 'arrow') { const x = FX(d.a.t), y = FY(d.a.p), x2 = FX(d.b.t), y2 = FY(d.b.p), k = d.k === 'ray' ? 200 : 1; if (segDist(l.x, l.y, x, y, x + (x2 - x) * k, y + (y2 - y) * k) < 10) return d.id; continue; }
      if (d.k === 'pen') { if (d.pts.some(q => Math.hypot(FX(q.t) - l.x, FY(q.p) - l.y) < 14)) return d.id; continue; }
      const ax = FX(d.a.t), ay = FY(d.a.p), bx = FX(d.b.t), by = FY(d.b.p);
      if (d.k === 'tl') { if (segDist(l.x, l.y, ax, ay, bx, by) < 10) return d.id; }
      else { const x1 = Math.min(ax, bx) - 8, x2 = Math.max(ax, bx) + 8, y1 = Math.min(ay, by) - 8, y2 = Math.max(ay, by) + 8; if (l.x >= x1 && l.x <= x2 && l.y >= y1 && l.y <= y2) return d.id; }
    }
    return null;
  }
  let haKey = '', haArr = [];
  function haSeries() {
    const n = candles.length, last = candles[n - 1], key = cur.pair + '|' + cur.tf + '|' + n + '|' + last.c + '|' + last.h + '|' + last.l; if (key === haKey) return haArr;
    const out = []; for (let i = 0; i < n; i++) { const c = candles[i], hc = (c.o + c.h + c.l + c.c) / 4, ho = i ? (out[i - 1].o + out[i - 1].c) / 2 : (c.o + c.c) / 2; out.push({ o: ho, c: hc, h: Math.max(c.h, ho, hc), l: Math.min(c.l, ho, hc) }); }
    haKey = key; haArr = out; return out;
  }
  // chart-only light / dark switch (the small ◐ button on the chart bar); 'auto' follows the site theme
  let chartPref = 'auto'; try { const v = localStorage.getItem(LS + '.chartTheme'); if (v === 'dark' || v === 'light') chartPref = v; } catch (_) {}
  const chartDark = () => chartPref === 'auto' ? document.documentElement.dataset.theme !== 'light' : chartPref === 'dark';
  const xt = (() => { try { return JSON.parse(localStorage.getItem(LS + '.extras')) || {}; } catch (_) { return {}; } })();
  function drawExtras(o) {
    const { X, Y, start, end, n, cw, H, padT, padB, dec, dark } = o, from = Math.max(0, start);
    ctx.save(); ctx.beginPath(); ctx.rect(0, padT, cw, H - padT - padB); ctx.clip(); ctx.setLineDash([]);
    if (xt.bb && n >= 20) {
      const up = [], mid = [], dn = [];
      for (let i = Math.max(19, from); i <= end; i++) { let sum = 0, sq = 0; for (let j = i - 19; j <= i; j++) { sum += candles[j].c; } const m = sum / 20; for (let j = i - 19; j <= i; j++) sq += (candles[j].c - m) ** 2; const d = 2 * Math.sqrt(sq / 20), x = X(i); up.push([x, Y(m + d)]); mid.push([x, Y(m)]); dn.push([x, Y(m - d)]); }
      const path = (pts, first) => pts.forEach(([x, y], i) => (i || !first ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      if (up.length) { ctx.beginPath(); path(up, true); path(dn.slice().reverse(), false); ctx.closePath(); ctx.fillStyle = 'rgba(139,92,246,.09)'; ctx.fill(); ctx.strokeStyle = '#8b5cf6'; ctx.lineWidth = 1; [up, mid, dn].forEach(p => { ctx.beginPath(); path(p, true); ctx.stroke(); }); }
    }
    if (xt.hl && end >= from) {
      let h = -Infinity, l = Infinity; for (let i = from; i <= end; i++) { h = Math.max(h, candles[i].h); l = Math.min(l, candles[i].l); }
      ctx.font = '700 10px system-ui'; ctx.setLineDash([6, 4]); ctx.lineWidth = 1;
      [[h, 'High ', '#12b8a6', -7], [l, 'Low ', '#f6465d', 9]].forEach(([v, t, col, dy]) => { ctx.strokeStyle = ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(0, Y(v)); ctx.lineTo(cw, Y(v)); ctx.stroke(); ctx.fillText(t + v.toFixed(dec), 8, Y(v) + dy); });
      ctx.setLineDash([]);
    }
    if (xt.rsi && n > 15) {
      const ph = (H - padT - padB) * (xt.macd ? 0.17 : 0.2), top = H - padB - ph * (xt.macd ? 2 : 1), ry = v => top + (100 - v) / 100 * ph, vals = [];
      let g = 0, ls = 0;
      for (let i = 1; i < n && i <= end; i++) { const d = candles[i].c - candles[i - 1].c, k = Math.min(i, 14); g = (g * (k - 1) + Math.max(d, 0)) / k; ls = (ls * (k - 1) + Math.max(-d, 0)) / k; if (i >= 14) vals[i] = ls ? 100 - 100 / (1 + g / ls) : (g ? 100 : 50); }
      ctx.fillStyle = dark ? 'rgba(148,163,184,.07)' : 'rgba(30,41,59,.05)'; ctx.fillRect(0, top, cw, ph);
      ctx.strokeStyle = 'rgba(148,163,184,.5)'; ctx.setLineDash([3, 3]); ctx.lineWidth = 1; [30, 70].forEach(v => { ctx.beginPath(); ctx.moveTo(0, ry(v)); ctx.lineTo(cw, ry(v)); ctx.stroke(); }); ctx.setLineDash([]);
      ctx.strokeStyle = '#d4a52c'; ctx.lineWidth = 1.5; ctx.beginPath(); let on = false; for (let i = from; i <= end; i++) { if (vals[i] === undefined) continue; if (on) ctx.lineTo(X(i), ry(vals[i])); else ctx.moveTo(X(i), ry(vals[i])); on = true; } ctx.stroke();
      const lv = vals[end]; if (lv !== undefined) { ctx.fillStyle = '#d4a52c'; ctx.font = '700 10px system-ui'; ctx.fillText('RSI 14  ' + lv.toFixed(1), 8, top + 10); }
    }
    if (xt.e200) { let e = candles[0].c; ctx.strokeStyle = '#f97316'; ctx.lineWidth = 1.6; ctx.beginPath(); let on = false; for (let i = 1; i <= end; i++) { e += (candles[i].c - e) * 2 / 201; if (i < from) continue; if (on) ctx.lineTo(X(i), Y(e)); else ctx.moveTo(X(i), Y(e)); on = true; } ctx.stroke(); }
    if (xt.dc && n > 20) { ctx.strokeStyle = '#0ea5e9'; ctx.lineWidth = 1; [['h', Math.max], ['l', Math.min]].forEach(([k, f]) => { ctx.beginPath(); let on = false; for (let i = Math.max(20, from); i <= end; i++) { let v = candles[i - 1][k]; for (let j = i - 20; j < i; j++) v = f(v, candles[j][k]); if (on) ctx.lineTo(X(i), Y(v)); else ctx.moveTo(X(i), Y(v)); on = true; } ctx.stroke(); }); }
    if (xt.sum && n > 50) {   // plain readings of the latest candles
      let a = candles[0].c, b = a, f = a, sl = a, sg = 0, g = 0, ls = 0;
      for (let i = 1; i < n; i++) { const c = candles[i].c, d = c - candles[i - 1].c, k = Math.min(i, 14); a += (c - a) * 2 / 13; b += (c - b) * 2 / 27; sg += (a - b - sg) * 0.2; f += (c - f) * 2 / 21; sl += (c - sl) * 2 / 51; g = (g * (k - 1) + Math.max(d, 0)) / k; ls = (ls * (k - 1) + Math.max(-d, 0)) / k; }
      const rsi = ls ? 100 - 100 / (1 + g / ls) : 100;
      [['Trend', f > sl ? 'Up' : 'Down', f > sl], ['Momentum', a - b > sg ? 'Rising' : 'Falling', a - b > sg], ['RSI', rsi.toFixed(0) + (rsi > 70 ? ' high' : rsi < 30 ? ' low' : ''), rsi >= 50]].forEach(([t, v, up], i) => { ctx.fillStyle = dark ? 'rgba(15,23,42,.88)' : 'rgba(255,255,255,.9)'; ctx.fillRect(6, padT + 30 + i * 17, 124, 16); ctx.font = '700 10px system-ui'; ctx.fillStyle = '#8b93a2'; ctx.fillText(t, 11, padT + 38 + i * 17); ctx.fillStyle = up ? '#12b8a6' : '#f6465d'; ctx.fillText(v, 74, padT + 38 + i * 17); });
    }
    if (xt.st && n > 11) {   // Supertrend, ATR 10 x 3
      let atr = 0, ub = 0, lb = 0, dir = 1, px = null, py = null; ctx.lineWidth = 2;
      for (let i = 1; i <= end; i++) {
        const c = candles[i], p = candles[i - 1], tr = Math.max(c.h - c.l, Math.abs(c.h - p.c), Math.abs(c.l - p.c)), k = Math.min(i, 10); atr = (atr * (k - 1) + tr) / k;
        const m = (c.h + c.l) / 2, u = m + 3 * atr, l = m - 3 * atr;
        ub = (i === 1 || u < ub || p.c > ub) ? u : ub; lb = (i === 1 || l > lb || p.c < lb) ? l : lb;
        const was = dir; if (c.c > ub) dir = 1; else if (c.c < lb) dir = -1;
        const x = X(i), y = Y(dir > 0 ? lb : ub);
        if (i >= from && i > 10 && px !== null && was === dir) { ctx.strokeStyle = dir > 0 ? '#12b8a6' : '#f6465d'; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(x, y); ctx.stroke(); }
        px = x; py = y;
      }
    }
    if (xt.pv && n > 1) {   // daily pivot points from the previous UTC day
      const day = t => Math.floor(t / 86400), today = day(candles[n - 1].t); let prev = null;
      for (let i = n - 1; i >= 0; i--) if (day(candles[i].t) < today) { prev = day(candles[i].t); break; }
      const d = candles.filter(c => day(c.t) === prev);
      ctx.font = '700 10px system-ui'; ctx.lineWidth = 1;
      if (d.length && day(candles[0].t) < prev || (d.length && cur.tf >= 86400)) {
        const h = Math.max(...d.map(c => c.h)), l = Math.min(...d.map(c => c.l)), P = (h + l + d[d.length - 1].c) / 3;
        [['R2', P + h - l, '#f6465d'], ['R1', 2 * P - l, '#f6465d'], ['Pivot', P, '#8b93a2'], ['S1', 2 * P - h, '#12b8a6'], ['S2', P - h + l, '#12b8a6']].forEach(([t, v, col]) => { ctx.strokeStyle = ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(0, Y(v)); ctx.lineTo(cw, Y(v)); ctx.stroke(); ctx.fillText(t + ' ' + v.toFixed(dec), cw - 90, Y(v) - 6); });
      } else { ctx.fillStyle = '#8b93a2'; ctx.fillText('Pivots need a full previous day: pick 15m or higher', 8, padT + 44); }
    }
    if (xt.macd && n > 35) {
      const ph = (H - padT - padB) * (xt.rsi ? 0.17 : 0.2), top = H - padB - ph, mac = [], sig = [];
      let a = candles[0].c, b = a, sg = 0;
      for (let i = 0; i <= end; i++) { const c = candles[i].c; a += (c - a) * 2 / 13; b += (c - b) * 2 / 27; mac[i] = a - b; sg += (mac[i] - sg) * 0.2; sig[i] = sg; }
      let mx = 0; for (let i = from; i <= end; i++) mx = Math.max(mx, Math.abs(mac[i]), Math.abs(sig[i]), Math.abs(mac[i] - sig[i]));
      const my = v => top + ph / 2 - v / (mx || 1) * ph * 0.46, bar = Math.max(1, (X(from + 1) - X(from)) * 0.6);
      ctx.fillStyle = dark ? 'rgba(148,163,184,.07)' : 'rgba(30,41,59,.05)'; ctx.fillRect(0, top, cw, ph - 1);
      for (let i = from; i <= end; i++) { const v = mac[i] - sig[i]; ctx.fillStyle = v >= 0 ? 'rgba(18,184,166,.6)' : 'rgba(246,70,93,.6)'; ctx.fillRect(X(i) - bar / 2, Math.min(my(0), my(v)), bar, Math.abs(my(v) - my(0))); }
      [[mac, '#3b82f6'], [sig, '#f59e0b']].forEach(([arr, col]) => { ctx.strokeStyle = col; ctx.lineWidth = 1.4; ctx.beginPath(); for (let i = from; i <= end; i++) { if (i === from) ctx.moveTo(X(i), my(arr[i])); else ctx.lineTo(X(i), my(arr[i])); } ctx.stroke(); });
      ctx.fillStyle = '#3b82f6'; ctx.font = '700 10px system-ui'; ctx.fillText('MACD 12 26 9', 8, top + 10);
    }
    ctx.restore();
  }
  function draw() {
    pruneSignals();
    const dpr = window.devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight; if (!W || !H) return;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    const TAGS = [];
    const darkTheme = chartDark(); { const bg = ctx.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, darkTheme ? '#111a2e' : '#ffffff'); bg.addColorStop(1, darkTheme ? '#0a0f1c' : '#f4f7fb'); ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H); }
    const TXT = '#787b86', GRID = darkTheme ? 'rgba(148,163,184,.10)' : 'rgba(30,41,59,.08)', UP = PALS[pal][1], DN = PALS[pal][2], BGC = darkTheme ? '#0d1424' : '#ffffff';
    const g = geo(), { axis, padT, padB, cw, N, bw, n, end, start } = g; ctx.textBaseline = 'middle';
    // watermark
    ctx.fillStyle = darkTheme ? 'rgba(120,123,134,.14)' : 'rgba(120,123,134,.12)'; ctx.font = '800 28px system-ui'; ctx.textAlign = 'center'; ctx.fillText(PAIRS[cur.pair].name, cw / 2, H / 2); ctx.textAlign = 'left';
    if (!n) { ctx.fillStyle = darkTheme ? '#9ca3af' : '#64748b'; ctx.font = '13px system-ui'; ctx.fillText(status, 14, 60); return; }
    let hi = -Infinity, lo = Infinity; for (let i = Math.max(0, start); i <= end; i++) { hi = Math.max(hi, candles[i].h); lo = Math.min(lo, candles[i].l); }
    const PB = positions().filter(p => p.pair === cur.pair), BK = {};
    ['BUY', 'SELL'].forEach(sd => { const G = PB.filter(p => p.side === sd); if (!G.length) return; const lots = G.reduce((a, p) => a + p.lot, 0), buy = sd === 'BUY', tps = G.map(p => p.tp).filter(v => v > 0), sls = G.map(p => p.sl).filter(v => v > 0), avg = G.reduce((a, p) => a + p.entry * p.lot, 0) / lots;
      BK[sd] = { G, avg, pnl: G.reduce((a, p) => a + (p.pnl || 0), 0), tpNear: tps.length ? (buy ? Math.min(...tps) : Math.max(...tps)) : 0, tpFar: tps.length ? (buy ? Math.max(...tps) : Math.min(...tps)) : 0, slNear: sls.length ? (buy ? Math.max(...sls) : Math.min(...sls)) : 0, slFar: sls.length ? (buy ? Math.min(...sls) : Math.max(...sls)) : 0 };
      [BK[sd].avg, BK[sd].tpNear, BK[sd].slNear].forEach(v => { if (v > 0) { hi = Math.max(hi, v); lo = Math.min(lo, v); } }); });
    getDr().forEach(d => { if ((d.k === 'long' || d.k === 'short') && FXi(d.b.t) >= start && FXi(d.a.t) <= start + N) { hi = Math.max(hi, d.b.p, d.s, d.a.p); lo = Math.min(lo, d.b.p, d.s, d.a.p); } });
    const padP = (hi - lo) * 0.1 || 1; hi += padP; lo -= padP; { const np = (xt.rsi ? 1 : 0) + (xt.macd ? 1 : 0); if (np) lo -= (hi - lo) * 0.3 * np; }
    if (lockScale) { hi = lockScale.hi; lo = lockScale.lo; }
    const X = i => (i - start + 0.5) * bw, Y = p => padT + (hi - p) / (hi - lo) * (H - padT - padB), dec = PAIRS[cur.pair].dec;
    frame = { start, bw, hi, lo, padT, padB, H, cw, n };
    // grid + price axis
    ctx.font = '11px system-ui'; ctx.lineWidth = 1;
    for (let k = 0; k <= 6; k++) { const p = lo + (hi - lo) * k / 6, y = Math.round(Y(p)) + .5; ctx.strokeStyle = GRID; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(cw, y); ctx.stroke(); ctx.fillStyle = TXT; ctx.fillText(p.toFixed(dec), cw + 6, y); }
    // time axis
    const need = (80 / bw) * cur.tf, step = [60, 300, 900, 1800, 3600, 7200, 14400, 21600, 43200, 86400, 172800, 604800].find(v => v >= need) || 604800; ctx.fillStyle = TXT; ctx.textAlign = 'center';
    for (let i = Math.max(0, start); i <= end; i++) if (candles[i].t % step === 0) { const x = X(i); ctx.strokeStyle = GRID; ctx.beginPath(); ctx.moveTo(x, padT); ctx.lineTo(x, H - padB); ctx.stroke(); ctx.fillText(tfLabel(candles[i].t, step), x, H - 9); }
    ctx.textAlign = 'left';
    ctx.strokeStyle = darkTheme ? '#2a2e39' : '#e0e3eb'; ctx.beginPath(); ctx.moveTo(cw + .5, padT); ctx.lineTo(cw + .5, H - padB); ctx.moveTo(0, H - padB + .5); ctx.lineTo(cw, H - padB + .5); ctx.stroke();
    // candles, in the chart style picked with the style button
    { const from = Math.max(0, start), ser = cstyle === 'ha' ? haSeries() : candles;
      if (cstyle === 'line' || cstyle === 'area' || cstyle === 'step') {
        ctx.save(); ctx.beginPath(); ctx.rect(0, padT, cw, H - padT - padB); ctx.clip(); ctx.beginPath();
        for (let i = from; i <= end; i++) { const x = X(i), y = Y(candles[i].c); if (i === from) ctx.moveTo(x, y); else { if (cstyle === 'step') ctx.lineTo(x, Y(candles[i - 1].c)); ctx.lineTo(x, y); } }
        ctx.strokeStyle = '#d4a52c'; ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.stroke();
        if (cstyle === 'area') { ctx.lineTo(X(end), H - padB); ctx.lineTo(X(from), H - padB); ctx.closePath(); const ag = ctx.createLinearGradient(0, padT, 0, H - padB); ag.addColorStop(0, 'rgba(212,165,44,.32)'); ag.addColorStop(1, 'rgba(212,165,44,0)'); ctx.fillStyle = ag; ctx.fill(); }
        ctx.restore();
      } else {
        const trend = []; if (cstyle === 'trend') { let f = candles[0].c, sl = f; for (let i = 0; i <= end; i++) { f += (candles[i].c - f) * 2 / 21; sl += (candles[i].c - sl) * 2 / 51; trend[i] = f >= sl; } }
        for (let i = from; i <= end; i++) {
          const c = ser[i], x = X(i), up = cstyle === 'trend' ? trend[i] : c.c >= c.o, col = up ? UP : DN, w = Math.max(1, Math.round(bw * 0.7)), y1 = Y(Math.max(c.o, c.c)), y2 = Y(Math.min(c.o, c.c)), bh = Math.max(1, y2 - y1), xl = Math.round(x - w / 2) + (w % 2 ? .5 : 0);
          ctx.strokeStyle = col; ctx.lineWidth = Math.max(1, Math.min(1.5, bw * 0.1)); ctx.beginPath(); ctx.moveTo(x, Y(c.h)); ctx.lineTo(x, Y(c.l)); ctx.stroke();
          if (cstyle === 'bars') { const t = Math.max(2, w / 2); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x - t, Y(c.o)); ctx.lineTo(x, Y(c.o)); ctx.moveTo(x, Y(c.c)); ctx.lineTo(x + t, Y(c.c)); ctx.stroke(); continue; }
          if (cstyle === 'hollow' && c.c >= c.o && w > 2) { ctx.fillStyle = BGC; ctx.fillRect(xl, y1, w, bh); ctx.strokeRect(xl, y1, w, bh); continue; }
          ctx.fillStyle = col; if (ctx.roundRect && w > 4) { ctx.beginPath(); ctx.roundRect(xl, y1, w, bh, Math.min(2.5, w / 4, bh / 2)); ctx.fill(); } else ctx.fillRect(xl, y1, w, bh);
        }
      } }
    // EMA 50 (blue) and EMA 20 (green) trend lines
    const emaLine = (len, col, w) => { const k = 2 / (len + 1); let e = candles[0].c, on = false; ctx.beginPath(); for (let i = 0; i < n; i++) { if (i) e = candles[i].c * k + e * (1 - k); if (i < start - 1 || i > end) continue; const x = X(i), y = Y(e); if (!on) { ctx.moveTo(x, y); on = true; } else ctx.lineTo(x, y); } ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineJoin = 'round'; ctx.stroke(); };
    ctx.save(); ctx.beginPath(); ctx.rect(0, padT, cw, H - padT - padB); ctx.clip(); if (ov.ema50) emaLine(50, 'rgba(56,189,248,.85)', 1.2); if (ov.ema20) emaLine(20, '#22c55e', 1.9); ctx.restore();
    drawExtras({ X, Y, start, end, n, cw, H, padT, padB, dec, dark: darkTheme });
    // open basket: profit / loss zones, average entry, nearest TP and SL, one dot per position
    const yy = v => Math.max(padT + 2, Math.min(H - padB - 2, Y(v)));
    Object.keys(BK).forEach(sd => {
      const b = BK[sd], buy = sd === 'BUY', col = buy ? '#16a34a' : '#dc2626'; ctx.save(); ctx.beginPath(); ctx.rect(0, padT, cw, H - padT - padB); ctx.clip();
      if (!TAGS.length) TAGS.push(padT + 16);   // keep clear of the status pill
      const t0 = Math.min(...b.G.map(p => p.t0 || p.openedAt || Infinity)), bx = Math.max(0, Math.min(cw - 90, isFinite(t0) ? FX(t0) : cw - 140)); if (b.tpFar) { ctx.fillStyle = 'rgba(34,197,94,.18)'; const y1 = yy(b.avg), y2 = yy(b.tpFar); ctx.fillRect(bx, Math.min(y1, y2), cw - bx, Math.abs(y2 - y1)); }
      if (b.slFar) { ctx.fillStyle = 'rgba(239,68,68,.18)'; const y1 = yy(b.avg), y2 = yy(b.slFar); ctx.fillRect(bx, Math.min(y1, y2), cw - bx, Math.abs(y2 - y1)); }
      const hl = (v, c, dash, lab) => { const y = Math.round(yy(v)) + .5; ctx.strokeStyle = c; ctx.lineWidth = 1.2; ctx.setLineDash(dash); ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(cw, y); ctx.stroke(); ctx.setLineDash([]); const text = lab + ' ' + v.toFixed(dec); ctx.font = '800 9px system-ui'; ctx.textAlign = 'left';
        let ty = y; for (let i = 0; i < 12 && TAGS.some(u => Math.abs(u - ty) < 15); i++) ty += 15; TAGS.push(ty);
        const tw = ctx.measureText(text).width + 10; ctx.fillStyle = c; ctx.fillRect(4, ty - 7, tw, 14); ctx.fillStyle = '#fff'; ctx.fillText(text, 9, ty + .5); };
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
    if (LEGACY_SIGNAL_DRAW) {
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
    }
    // ITC Swing indicator (the Indicator button): zigzag lines, BUY at swing lows, SELL at swing highs, and how each one closed
    if (ind.on) {
      const SW = buildSwing();
      if (SW && SW.piv.length) {
        const Bs = SW.B, direct = Bs === candles, lb = t0 => { let a = 0, b = n; while (a < b) { const m = (a + b) >> 1; if (candles[m].t < t0) a = m + 1; else b = m; } return a; };
        const loc = q => { if (direct) return q.i; let best = -1, bp = q.type === 'H' ? -Infinity : Infinity; for (let k = lb(q.t); k < n && candles[k].t < q.t + 300; k++) { if (q.type === 'H' ? candles[k].h > bp : candles[k].l < bp) { bp = q.type === 'H' ? candles[k].h : candles[k].l; best = k; } } return best; };
        const pts = SW.piv.map(q => ({ q, k: loc(q) })).filter(o => o.k >= 0);
        ctx.save(); ctx.beginPath(); ctx.rect(0, padT, cw, H - padT - padB); ctx.clip();
        ctx.strokeStyle = darkTheme ? 'rgba(229,231,235,.92)' : 'rgba(15,23,42,.92)'; ctx.lineWidth = 1.7; ctx.lineJoin = 'round'; ctx.beginPath();
        pts.forEach((o, j) => { const x = X(o.k), y = Y(o.q.p); if (!j) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
        const lp = pts[pts.length - 1], ex = SW.ext && (direct ? SW.ext.i : loc({ type: SW.ext.type, i: SW.ext.i, t: Bs[SW.ext.i].t }));
        ctx.stroke();
        if (lp && SW.ext && ex >= 0 && ex !== lp.k) { ctx.setLineDash([5, 4]); ctx.globalAlpha = .55; ctx.beginPath(); ctx.moveTo(X(lp.k), Y(lp.q.p)); ctx.lineTo(X(ex), Y(SW.ext.p)); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1; }   // forming leg, not confirmed yet
        if (SW.early && SW.ext && ex >= 0) { const eb = SW.early === 'BUY', x = X(ex), y = Y(SW.ext.p), pw = 44, ph = 17, py = eb ? y + 8 : y - 8 - ph, col = eb ? GREEN : RED; if (x > -40 && x < cw + 40) { ctx.save(); ctx.strokeStyle = col; ctx.fillStyle = darkTheme ? 'rgba(19,23,34,.92)' : 'rgba(255,255,255,.92)'; ctx.lineWidth = 1.4; ctx.setLineDash([3, 2]); ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x - pw / 2, py, pw, ph, 6) : ctx.rect(x - pw / 2, py, pw, ph); ctx.fill(); ctx.stroke(); ctx.setLineDash([]); ctx.fillStyle = col; ctx.font = '900 10px system-ui'; ctx.textAlign = 'center'; ctx.fillText(SW.early + '?', x, py + ph / 2 + .5); ctx.textAlign = 'left'; ctx.restore(); } }
        const placed = [], tagged = new Set();
        for (let j = pts.length - 1; j >= 0 && tagged.size < 7; j--) {
          const o = pts[j], x = X(o.k), y = Y(o.q.p), ty = o.q.buy ? y + 16 : y - 16; if (x < -40 || x > cw + 40) continue;
          if (!placed.some(u => Math.abs(u.x - x) < 42 && Math.abs(u.y - ty) < 21)) { placed.push({ x, y: ty }); tagged.add(j); }
        }
        pts.forEach((o, j) => {
          const q = o.q, x = X(o.k); if (x < -40 || x > cw + 40) return;
          if (!tagged.has(j)) { ctx.fillStyle = q.buy ? GREEN : RED; ctx.beginPath(); ctx.arc(x, Y(q.p), 3.5, 0, 7); ctx.fill(); return; }
          const buy = q.buy, col = buy ? GREEN : RED, y = Y(q.p), pw = 38, ph = 17, py = buy ? y + 8 : y - 8 - ph, latest = j === pts.length - 1;
          ctx.save(); ctx.shadowColor = col; ctx.shadowBlur = latest ? 14 : 5; ctx.fillStyle = col;
          ctx.beginPath(); ctx.moveTo(x, buy ? y + 2 : y - 2); ctx.lineTo(x - 5, buy ? y + 8 : y - 8); ctx.lineTo(x + 5, buy ? y + 8 : y - 8); ctx.closePath(); ctx.fill();
          ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x - pw / 2, py, pw, ph, 6) : ctx.rect(x - pw / 2, py, pw, ph); ctx.fill(); ctx.restore();
          ctx.fillStyle = '#fff'; ctx.font = '900 10px system-ui'; ctx.textAlign = 'center'; ctx.fillText(buy ? 'BUY' : 'SELL', x, py + ph / 2 + .5);
          const nx = pts[j + 1];   // how this signal ended: written at the next swing, like "Close long" in the reference chart
          if (nx && typeof q.pl === 'number' && X(nx.k) - x >= 70) { const nxX = X(nx.k), nyY = Y(nx.q.p), win = q.pl >= 0, nb = nx.q.type === 'L'; ctx.font = '800 9px system-ui'; ctx.fillStyle = win ? (darkTheme ? '#4ade80' : '#15803d') : (darkTheme ? '#f87171' : '#b91c1c'); ctx.fillText('Close ' + (buy ? 'long' : 'short') + ' ' + (q.pl >= 0 ? '+' : '') + q.pl.toFixed(dec), nxX, nb ? nyY + 8 + 17 + 12 : nyY - 8 - 17 - 8); }
          ctx.textAlign = 'left';
        });
        ctx.restore();
      }
    }
    // your drawings: trend line, horizontal line, rectangle, Fib retracement (anchored to time and price, so they stay put when you scroll, zoom or change timeframe)
    { const D = getDr(), tags = [];
      ctx.save(); ctx.beginPath(); ctx.rect(0, padT, cw, H - padT - padB); ctx.clip();
      const one = (d, sel, ghost) => {
        if (d.k === 'pen') { ctx.save(); ctx.strokeStyle = ctx.fillStyle = d.c || '#2962ff'; ctx.lineWidth = sel ? 3.4 : 2.4; ctx.lineCap = ctx.lineJoin = 'round'; ctx.beginPath(); d.pts.forEach((q, i) => { const x = FX(q.t), y = Y(q.p); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }); if (d.pts.length === 1) ctx.lineTo(FX(d.pts[0].t) + .1, Y(d.pts[0].p)); ctx.stroke(); ctx.restore(); return; }
        ctx.save(); if (ghost) ctx.globalAlpha = .6; ctx.lineWidth = sel ? 2.4 : 1.7; ctx.strokeStyle = '#2962ff'; ctx.fillStyle = '#2962ff';
        if (d.k === 'v') { const x = Math.round(FX(d.t)) + .5; ctx.beginPath(); ctx.moveTo(x, padT); ctx.lineTo(x, H - padB); ctx.stroke(); }
        else if (d.k === 'text') { const x = FX(d.a.t), y = Y(d.a.p); ctx.font = '700 12px system-ui'; ctx.textAlign = 'left'; const wd = ctx.measureText(d.s).width; ctx.globalAlpha = .12; ctx.fillRect(x - 5, y - 11, wd + 10, 22); ctx.globalAlpha = 1; ctx.fillText(d.s, x, y + 1); if (sel) ctx.strokeRect(x - 5, y - 11, wd + 10, 22); }
        else if (d.k === 'ray' || d.k === 'arrow' || d.k === 'measure') {
          const ax = FX(d.a.t), ay = Y(d.a.p), bx = FX(d.b.t), by = Y(d.b.p), ang = Math.atan2(by - ay, bx - ax);
          if (d.k === 'measure') {
            const up = d.b.p >= d.a.p, col = up ? '#089981' : '#f23645', diff = d.b.p - d.a.p, label = (diff >= 0 ? '+' : '') + diff.toFixed(dec) + '  (' + (diff >= 0 ? '+' : '') + (diff / d.a.p * 100).toFixed(2) + '%)  ' + Math.round(Math.abs(d.b.t - d.a.t) / cur.tf) + ' bars';
            ctx.fillStyle = col; ctx.globalAlpha = .13; ctx.fillRect(Math.min(ax, bx), Math.min(ay, by), Math.abs(bx - ax), Math.abs(by - ay)); ctx.globalAlpha = 1; ctx.font = '800 11px system-ui'; ctx.textAlign = 'center'; const wd = ctx.measureText(label).width, lx = (ax + bx) / 2, ly = up ? Math.min(ay, by) - 13 : Math.max(ay, by) + 13; ctx.fillRect(lx - wd / 2 - 7, ly - 10, wd + 14, 20); ctx.fillStyle = '#fff'; ctx.fillText(label, lx, ly + 1); ctx.strokeStyle = col;
          }
          const far = d.k === 'ray' ? 4000 : 0; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx + Math.cos(ang) * far, by + Math.sin(ang) * far); ctx.stroke();
          if (d.k !== 'ray') { ctx.beginPath(); ctx.moveTo(bx - 10 * Math.cos(ang - .45), by - 10 * Math.sin(ang - .45)); ctx.lineTo(bx, by); ctx.lineTo(bx - 10 * Math.cos(ang + .45), by - 10 * Math.sin(ang + .45)); ctx.stroke(); }
        }
        else if (d.k === 'h') { const y = Math.round(Y(d.p)) + .5; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(cw, y); ctx.stroke(); tags.push({ y, p: d.p }); }
        else {
          const ax = FX(d.a.t), ay = Y(d.a.p), bx = FX(d.b.t), by = Y(d.b.p);
          if (d.k === 'tl') { ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); }
          else if (d.k === 'rect') { ctx.globalAlpha = ghost ? .4 : .14; ctx.fillRect(Math.min(ax, bx), Math.min(ay, by), Math.abs(bx - ax), Math.abs(by - ay)); ctx.globalAlpha = ghost ? .6 : 1; ctx.strokeRect(Math.min(ax, bx), Math.min(ay, by), Math.abs(bx - ax), Math.abs(by - ay)); }
          else if (d.k === 'long' || d.k === 'short') {
            const buy = d.k === 'long', e = d.a.p, tp = d.b.p, sl = d.s, x2 = Math.max(bx, ax + 60), w = x2 - ax, ey = Y(e), ty = Y(tp), sy = Y(sl);
            ctx.fillStyle = 'rgba(34,197,94,.22)'; ctx.fillRect(ax, Math.min(ey, ty), w, Math.abs(ty - ey)); ctx.fillStyle = 'rgba(239,68,68,.22)'; ctx.fillRect(ax, Math.min(ey, sy), w, Math.abs(sy - ey));
            ctx.lineWidth = 1.5; [[ty, '#16a34a'], [ey, '#8b93a2'], [sy, '#dc2626']].forEach(([y, c]) => { ctx.strokeStyle = c; ctx.beginPath(); ctx.moveTo(ax, y); ctx.lineTo(x2, y); ctx.stroke(); ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x2, y, 5, 0, 6.283); ctx.fill(); });
            const risk = Math.abs(e - sl) || 1, rr = Math.abs(tp - e) / risk; let state = '', now = candles[candles.length - 1].c, xe = null, ye = null;
            for (let i = 0; i < candles.length; i++) { const c = candles[i]; if (c.t <= d.a.t) continue; const hitS = buy ? c.l <= sl : c.h >= sl, hitT = buy ? c.h >= tp : c.l <= tp; if (hitS || hitT) { state = hitS ? 'Stop hit' : 'Target hit'; now = hitS ? sl : tp; xe = FX(c.t); ye = Y(now); break; } }
            const r = (buy ? now - e : e - now) / risk; if (xe === null) { xe = FX(candles[candles.length - 1].t); ye = Y(now); }
            if (xe > ax) { ctx.strokeStyle = r >= 0 ? '#16a34a' : '#dc2626'; ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.moveTo(ax, ey); ctx.lineTo(xe, ye); ctx.stroke(); ctx.setLineDash([]); }
            ctx.font = '700 10px system-ui'; ctx.textAlign = 'left'; ctx.fillStyle = darkTheme ? '#e5e7eb' : '#111827';
            ctx.fillText('Target ' + tp.toFixed(dec), ax + 4, ty + (buy ? 11 : -11)); ctx.fillText('Stop ' + sl.toFixed(dec), ax + 4, sy + (buy ? -11 : 11));
            ctx.fillText((buy ? 'Long' : 'Short') + ' · 1:' + rr.toFixed(1) + ' · ' + (state || (r >= 0 ? '+' : '') + r.toFixed(2) + 'R'), ax + 4, ey - 8);
          }
          else if (d.k === 'fib') {
            const x1 = Math.min(ax, bx), x2 = Math.max(ax, bx); ctx.font = '700 10px system-ui'; ctx.textAlign = 'left';
            FIBS.forEach(([L, col], q) => { const pr = d.b.p + (d.a.p - d.b.p) * L, y = Y(pr), nx = FIBS[q + 1]; if (nx) { const y2 = Y(d.b.p + (d.a.p - d.b.p) * nx[0]); ctx.globalAlpha = .07; ctx.fillStyle = nx[1]; ctx.fillRect(x1, Math.min(y, y2), x2 - x1, Math.abs(y2 - y)); ctx.globalAlpha = ghost ? .6 : 1; }
              ctx.strokeStyle = col; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(x1, y); ctx.lineTo(x2, y); ctx.stroke(); ctx.fillStyle = col; ctx.fillText(L + ' (' + pr.toFixed(dec) + ')', x1 + 4, y - 6); });
            ctx.strokeStyle = '#787b86'; ctx.lineWidth = 1; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); ctx.setLineDash([]);
          }
          if (sel || ghost) [[ax, ay], [bx, by]].forEach(([hx, hy]) => { ctx.fillStyle = BGC; ctx.strokeStyle = '#2962ff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(hx, hy, 5, 0, 6.283); ctx.fill(); ctx.stroke(); });
        }
        ctx.restore();
      };
      if (!hideDr) D.forEach(d => one(d, d.id === selId, false));
      {
        const line = (p, col, text, dash) => { const y = Y(p); if (y < padT || y > H - padB) return; ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = 1.2; ctx.setLineDash(dash); ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(cw, y); ctx.stroke(); ctx.setLineDash([]); ctx.font = '800 9px system-ui'; ctx.textAlign = 'right'; const w = ctx.measureText(text).width + 10; ctx.fillStyle = col; ctx.fillRect(cw - w - 3, y - 7, w, 14); ctx.fillStyle = '#fff'; ctx.fillText(text, cw - 8, y + .5); ctx.restore(); };
        if (showLevels) keyLevels().forEach(v => line(v.p, v.above ? '#b45309' : '#0f766e', (v.above ? 'Resistance ' : 'Support ') + v.p.toFixed(dec), [2, 3]));
        alerts().forEach(a => line(a.p, '#7c3aed', '🔔 ' + a.p.toFixed(dec), [6, 4]));
        if (riskPlan && riskPlan.pair === cur.pair) { line(riskPlan.entry, '#2962ff', 'Entry ' + riskPlan.entry.toFixed(dec), [4, 4]); line(riskPlan.stop, '#dc2626', 'Stop ' + riskPlan.stop.toFixed(dec), [4, 4]); line(riskPlan.target, '#16a34a', 'Target ' + riskPlan.target.toFixed(dec), [4, 4]); }
      }
      if (dg && dg.pen) one({ k: 'pen', c: penColor, pts: dg.pen }, false, false);
      if (pend && tool !== 'cursor') { if (hover && hover.x < cw) one({ k: tool, a: pend, b: pointAt(hover) }, false, true); else { ctx.fillStyle = BGC; ctx.strokeStyle = '#2962ff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(FX(pend.t), Y(pend.p), 5, 0, 6.283); ctx.fill(); ctx.stroke(); } }
      ctx.restore();
      ctx.font = '700 10px system-ui'; tags.forEach(t => { if (t.y < padT || t.y > H - padB) return; ctx.fillStyle = '#2962ff'; ctx.fillRect(cw, t.y - 9, axis, 18); ctx.fillStyle = '#fff'; ctx.fillText(t.p.toFixed(dec), cw + 5, t.y + .5); }); }
    // live price line: always visible, even when you scroll back or change timeframe
    const last = candles[n - 1], lp = last.c, ly = Math.max(padT + 8, Math.min(H - padB - 8, Y(lp))), tcol = lp >= last.o ? UP : DN;
    ctx.strokeStyle = tcol; ctx.globalAlpha = .75; ctx.setLineDash([4, 3]); ctx.beginPath(); ctx.moveTo(0, ly); ctx.lineTo(cw, ly); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
    ctx.fillStyle = tcol; ctx.fillRect(cw, ly - 8, axis, 16); ctx.fillStyle = '#fff'; ctx.font = '800 10px system-ui'; ctx.fillText(lp.toFixed(dec), cw + 5, ly);
    const left = Math.max(0, last.t + cur.tf - Date.now() / 1000); if (left > 0 && cur.tf < 86400) { const mm = Math.floor(left / 60), ss = Math.floor(left % 60), tx = (mm >= 60 ? Math.floor(mm / 60) + 'h ' + (mm % 60) + 'm' : mm + ':' + String(ss).padStart(2, '0')); ctx.fillStyle = darkTheme ? '#374151' : '#e2e8f0'; ctx.fillRect(cw, ly + 8, axis, 14); ctx.fillStyle = darkTheme ? '#d1d5db' : '#334155'; ctx.font = '700 9px system-ui'; ctx.fillText(tx, cw + 5, ly + 15); }
    // higher-timeframe signals (outlined tags, e.g. "4H BUY")
    if (ind.on && LEGACY_SIGNAL_DRAW && HTF[cur.tf] && sigsH.size) { const hs = HTF[cur.tf], nm = HNAME[hs]; ctx.save(); ctx.beginPath(); ctx.rect(0, padT, cw, H - padT - padB); ctx.clip(); [...sigsH.values()].sort((a, b) => a.t - b.t).slice(-10).forEach(sg => { const ts = sg.t + hs; let i = -1; for (let k = n - 1; k >= 0; k--) if (candles[k].t <= ts) { i = k; break; } if (i < start || i > end) return; const buy = sg.side === 'BUY', col = buy ? '#16a34a' : '#dc2626', x = X(i), yb = buy ? Y(candles[i].l) + 30 : Y(candles[i].h) - 30; const lab = nm + ' ' + sg.side; ctx.font = '900 9.5px system-ui'; const w = ctx.measureText(lab).width + 14; ctx.fillStyle = darkTheme ? 'rgba(17,24,39,.9)' : 'rgba(255,255,255,.92)'; ctx.strokeStyle = col; ctx.lineWidth = 1.6; ctx.setLineDash([3, 2]); ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x - w / 2, yb - 9, w, 18, 9) : ctx.rect(x - w / 2, yb - 9, w, 18); ctx.fill(); ctx.stroke(); ctx.setLineDash([]); ctx.fillStyle = col; ctx.textAlign = 'center'; ctx.fillText(lab, x, yb + .5); ctx.beginPath(); ctx.moveTo(x, buy ? yb - 9 : yb + 9); ctx.lineTo(x, buy ? Y(candles[i].l) + 12 : Y(candles[i].h) - 12); ctx.strokeStyle = col; ctx.globalAlpha = .5; ctx.stroke(); ctx.globalAlpha = 1; }); ctx.restore(); ctx.textAlign = 'left'; }
    if (mktClosed || schedClosed(cur.pair)) { const t = 'MARKET CLOSED · LAST SESSION'; ctx.font = '800 9px system-ui'; const w = ctx.measureText(t).width + 16; ctx.fillStyle = 'rgba(245,158,11,.16)'; ctx.strokeStyle = 'rgba(245,158,11,.55)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(cw - w - 8, padT + 30, w, 18, 9) : ctx.rect(cw - w - 8, padT + 30, w, 18); ctx.fill(); ctx.stroke(); ctx.fillStyle = darkTheme ? '#fbbf24' : '#b45309'; ctx.textAlign = 'left'; ctx.fillText(t, cw - w, padT + 39.5); }
    // status pill: what the EA is doing right now
    { const cnt = PB.length, tot = PB.reduce((a, p) => a + (p.pnl || 0), 0), txt = 'ITC EA · ' + (bot.run ? (bot.activeBias || 'waiting') + ' · ' + cnt + ' open · ' + money(tot) : (cnt ? cnt + ' open · ' + money(tot) + ' · stopped' : 'stopped')); ctx.font = '800 10px system-ui'; const w = ctx.measureText(txt).width + 18; ctx.fillStyle = 'rgba(15,23,42,.84)'; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(8, padT + 6, w, 20, 10) : ctx.rect(8, padT + 6, w, 20); ctx.fill(); ctx.fillStyle = bot.run ? '#4ade80' : '#94a3b8'; ctx.beginPath(); ctx.arc(18, padT + 16, 3.2, 0, 6.283); ctx.fill(); ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.fillText(txt, 26, padT + 16.5); }
    // crosshair + readout
    let ro = last;
    if (hover && hover.x < cw && hover.y > padT && hover.y < H - padB) {
      const hi2 = Math.max(0, Math.min(n - 1, Math.round(hover.x / bw - 0.5 + start))); ro = candles[hi2];
      ctx.strokeStyle = darkTheme ? 'rgba(150,155,170,.55)' : 'rgba(80,90,110,.5)'; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(X(hi2), padT); ctx.lineTo(X(hi2), H - padB); ctx.moveTo(0, hover.y); ctx.lineTo(cw, hover.y); ctx.stroke(); ctx.setLineDash([]);
      const pv = hi - (hover.y - padT) / (H - padT - padB) * (hi - lo); ctx.fillStyle = darkTheme ? '#d1d5db' : '#334155'; ctx.fillRect(cw, hover.y - 8, axis, 16); ctx.fillStyle = '#fff'; ctx.font = '700 10px system-ui'; ctx.fillText(pv.toFixed(dec), cw + 5, hover.y);
      { const dd = new Date(candles[hi2].t * 1000), lab = dd.toLocaleDateString([], { day: '2-digit', month: 'short' }) + ' ' + dd.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false }); ctx.font = '700 10px system-ui'; const tw = ctx.measureText(lab).width + 14, bx = Math.max(0, Math.min(cw - tw, X(hi2) - tw / 2)); ctx.fillStyle = darkTheme ? '#363a45' : '#131722'; ctx.fillRect(bx, H - padB, tw, 18); ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.fillText(lab, bx + 7, H - padB + 9.5); }
    }
    const col = ro.c >= ro.o ? UP : DN; ctx.font = '700 11px system-ui'; ctx.fillStyle = darkTheme ? '#9ca3af' : '#64748b';
    const items = [['O', ro.o], ['H', ro.h], ['L', ro.l], ['C', ro.c]]; let tx = 10; ctx.fillStyle = '#9a6b0b'; ctx.fillText(PAIRS[cur.pair].short + ' · ' + (TFS.find(t => t[1] === cur.tf) || ['', ''])[0], tx, 17); tx += ctx.measureText(PAIRS[cur.pair].short + ' · 00m').width + 8;
    const legendX = () => { ctx.font = '800 9px system-ui'; ctx.fillStyle = '#22c55e'; ctx.fillText('EMA20', tx, 17); tx += ctx.measureText('EMA20 ').width + 3; ctx.fillStyle = '#38bdf8'; ctx.fillText('EMA50', tx, 17); ctx.font = '700 11px system-ui'; };
    items.forEach(([k, v]) => { ctx.fillStyle = darkTheme ? '#9ca3af' : '#64748b'; ctx.fillText(k, tx, 17); tx += ctx.measureText(k).width + 3; ctx.fillStyle = col; const t = v.toFixed(dec); ctx.fillText(t, tx, 17); tx += ctx.measureText(t).width + 8; });
    if (tx < cw - 170) { const ch = ro.c - ro.o, pc = ro.o ? ch / ro.o * 100 : 0, t = (ch >= 0 ? '+' : '') + ch.toFixed(dec) + ' (' + (pc >= 0 ? '+' : '') + pc.toFixed(2) + '%)'; ctx.fillStyle = col; ctx.fillText(t, tx, 17); tx += ctx.measureText(t).width + 10; }
    if (tx < cw - 110) legendX();
  }

  // ---------- panel ----------
  function paintInfo() {
    try { paintMkt(); } catch (_) {}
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
    const SWs = ind.on ? buildSwing() : null, swTxt = ind.on ? (SWs && SWs.piv.length ? 'Swing indicator: ' + SWs.piv.length + ' signals · closed in profit ' + SWs.w + ' · in loss ' + SWs.l + ' (measured from the candle that confirmed each swing; a swing is confirmed only after price turns, so a real entry comes a little after the tag). ' : 'Swing indicator: waiting for enough candles. ') : 'Indicator is OFF. ';
    $('#snStatus').textContent = swTxt + hTxt + (L.length ? 'Past signals on this chart: ' + L.length + ' · reached target ' + w + ' · stopped out ' + l + (o ? ' · still open ' + o : '') + '. ' : '') + (cur.tf === 60 ? '1m chart uses the 5m indicator. ' : '') + 'Feed: ' + status + '. Chart candles are reference data; MT5 orders use your account quotes.';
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
  const LOTS = { XAU: { min: 0.01, step: 0.01 }, BTC: { min: 0.01, step: 0.01 }, GBP: { min: 0.01, step: 0.01 }, V75: { min: 0.001, step: 0.001 }, V100: { min: 0.001, step: 0.001 }, ETH: { min: 0.01, step: 0.01 }, EUR: { min: 0.01, step: 0.01 }, JPY: { min: 0.01, step: 0.01 }, V25: { min: 0.001, step: 0.001 }, V50: { min: 0.001, step: 0.001 } };
  const TAG = 'ITC-Sniper';
  const bot = { mode: 'sim', scan: false, run: false, activeBias: null, bal: 1500, pnl: 0, w: 0, l: 0, pos: [], id: 0, last: 0, warn: '', note: '', lot: 0.01, tpMoney: 1, slMoney: 3, riskPct: 20, gapMs: 500, inflight: 0, growthStep: 0, baseLot: 0.01, start: 0, peak: 0, fails: 0, lastSignals: {}, sigLogged: 0, tf: 900, tpUser: 0, slUser: 0, market: '', peakEq: 0, riskLevel: 'med', customLot: 0, entryMode: 'instant', since: 0, instDone: {} };
  const mtf = {}, mtfPx = {};   // V113: candles per market and timeframe, and the latest price per market, for the scalper brain
  var cloud = { on: false, note: '', busy: false };   // the 24/7 runner on the ITC server
  const live = { session: '', login: '', server: '', derivId: '', ok: false, acct: null, pos: [], spec: null, specs: {}, loadingSpecs: new Set(), busy: 0, closed: 0, wins: 0, loss: 0, be: new Set(), gone: new Set(), err: '', syncing: false, pendingDeals: new Map() };
  try { const q = JSON.parse(localStorage.getItem(LS + '.bot2') || '{}'); if (Number(q.lot)>=0.001 && Number(q.lot)<=1) { bot.lot=Number(q.lot); bot.baseLot=bot.lot; } if (q.tf !== undefined && q.tf !== null && [0,300,900,1800,3600].includes(Number(q.tf))) bot.tf=Number(q.tf); if (q.entryMode === 'wait') bot.entryMode = 'wait'; if (Number(q.since) > 0) bot.since = Number(q.since); if (['low','med','high'].includes(q.riskLevel)) bot.riskLevel=q.riskLevel; if (Number(q.customLot)>0) bot.customLot=Number(q.customLot); if (Number(q.tpUser)>0) bot.tpUser=Number(q.tpUser); if (Number(q.slUser)>0) bot.slUser=Number(q.slUser); if (Number(q.tpMoney)>0) bot.tpMoney=Number(q.tpMoney); if (Number(q.slMoney)>0) bot.slMoney=Number(q.slMoney); if (Number(q.riskPct)>=1 && Number(q.riskPct)<=50) bot.riskPct=Number(q.riskPct); if (q.gapV===103 && Number(q.gapMs)>=500) bot.gapMs=Number(q.gapMs); bot.scan=q.scan===true; if (PAIRS[q.market]) bot.market = q.market; live.session = sessionStorage.getItem('ITC_MT5_SESSION') || ''; live.login = sessionStorage.getItem('ITC_MT5_LOGIN') || ''; live.server = sessionStorage.getItem('ITC_MT5_SERVER') || ''; live.derivId = sessionStorage.getItem('ITC_MT5_DERIV_ID') || ''; } catch (_) {}
  try { const r0 = JSON.parse(localStorage.getItem(LS + '.run') || 'null'); if (r0 && r0.mode === 'live' && !live.session) { const m0 = JSON.parse(localStorage.getItem(LS + '.mt5s') || 'null'); if (m0) { live.session = m0.s || ''; live.login = m0.l || ''; live.server = m0.v || ''; live.derivId = m0.d || ''; } } } catch (_) {}
  bot.adapt = true; bot.mix = true; bot.candle = true;
  try { const a = JSON.parse(localStorage.getItem(LS + '.adapt') || '{}'); if (typeof a.adapt === 'boolean') bot.adapt = a.adapt; if (typeof a.mix === 'boolean') bot.mix = a.mix; if (typeof a.candle === 'boolean') bot.candle = a.candle; } catch (_) {}
  bot.adapt = true; bot.mix = true; // built into Start: always on, no visible switches
  const saveAdapt = () => { try { localStorage.setItem(LS + '.adapt', JSON.stringify({ adapt: bot.adapt, mix: bot.mix, candle: bot.candle })); } catch (_) {} };
  const mixOn = () => bot.adapt && bot.mix;
  const saveBot = () => { try { localStorage.setItem(LS + '.bot2', JSON.stringify({ lot:bot.lot, tpMoney:bot.tpMoney, slMoney:bot.slMoney, riskPct:bot.riskPct, gapMs:bot.gapMs, gapV:103, scan:bot.scan, tf:bot.tf, tpUser:bot.tpUser, slUser:bot.slUser, market:bot.market, riskLevel:bot.riskLevel, customLot:bot.customLot, entryMode:bot.entryMode, since:bot.since })); } catch (_) {} };
  if (!bot.market) bot.market = cur.pair;
  $('#mLogin').value = live.login; $('#mServer').value = live.server;
  const workerUrl = () => String((window.ITC_CONFIG || {}).OAUTH_WORKER_URL || '').replace(/\/+$/, '');
  const derivAuth = () => window.ITC_DERIV_ACCOUNT && window.ITC_DERIV_ACCOUNT.getAccessToken ? window.ITC_DERIV_ACCOUNT.getAccessToken() : '';

  const money = v => (v < 0 ? '-' : '+') + ((live && live.acct && live.acct.currency) || 'USD') + ' ' + Math.abs(v).toFixed(2);
  const isLive = () => bot.mode === 'live';
  const liveSym = pair => PAIRS[pair || cur.pair].mt5;
  const specNow = (pair=cur.pair) => { const d=PAIRS[pair], l=LOTS[pair], v=isLive() && (live.specs[pair] || (pair===cur.pair?live.spec:null)); const jpyPx = d.jpy ? Math.max(1, mtfPx[pair] || ((pair === cur.pair ? candles : ((typeof scanData !== 'undefined' && scanData[pair] && scanData[pair].candles) || [])).slice(-1)[0] || {}).c || 150) : 1; return { size:((v&&v.contractSize)||d.size) / jpyPx, min:(v&&v.minVolume)||l.min, step:(v&&v.volumeStep)||l.step, max:(v&&v.maxVolume)||100 }; };
  // The practice account is remembered on this browser: it carries on from where you left it.
  const PAPER = LS + '.paper';
  try { const p = JSON.parse(localStorage.getItem(PAPER) || 'null'); if (p && Number.isFinite(p.bal) && p.bal >= 0) { bot.bal = p.bal; bot.pnl = Number(p.pnl) || 0; bot.w = Number(p.w) || 0; bot.l = Number(p.l) || 0; if (Array.isArray(p.pos) && p.pos.every(x => x && x.pair && Number.isFinite(x.entry))) { bot.pos = p.pos; bot.id = Number(p.id) || bot.id; } } } catch (_) {}
  const savePaper = () => { try { if (bot.mode !== 'live') localStorage.setItem(PAPER, JSON.stringify({ bal: bot.bal, pnl: bot.pnl, w: bot.w, l: bot.l, id: bot.id, pos: bot.pos })); } catch (_) {} };
  const showPaper = () => { const i = document.getElementById('bBal'); if (i && document.activeElement !== i) { const v = String(Math.round(bot.bal * 100) / 100); if (i.value !== v) i.value = v; } };
  setInterval(() => { savePaper(); showPaper(); }, 1000);
  window.addEventListener('pagehide', savePaper); document.addEventListener('visibilitychange', () => { if (document.hidden) savePaper(); });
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
  setInterval(() => { if (isLive()) liveSync().then(()=>{ if(bot.run) botStep(); paintBot(); }); else if(bot.run || bot.pos.length) botStep(); }, 1000);
  const loadSpec = (pair=cur.pair) => { if (!live.ok || live.specs[pair] || live.loadingSpecs.has(pair)) return; live.loadingSpecs.add(pair); bx('/spec', { symbol: liveSym(pair) }).then(j => { live.specs[pair]=j.spec; if(pair===cur.pair) live.spec=j.spec; live.err=''; paintBot(); processTradeQueue(); }).catch(e => { live.err='This Deriv MT5 account does not expose '+PAIRS[pair].short+' ('+liveSym(pair)+'): '+e.message; for(let i=pendingSignals.length-1;i>=0;i--)if(pendingSignals[i].pair===pair)pendingSignals.splice(i,1); paintBot(); processTradeQueue(); }).finally(()=>live.loadingSpecs.delete(pair)); };

  const MAGIC = 860086;
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmtP = (v, pair) => Number(v).toFixed(PAIRS[pair || cur.pair].dec);
  // ----- activity log (kept in this browser, newest last) -----
  const LOGKEY = LS + '.log';
  let eaLog = []; try { eaLog = JSON.parse(localStorage.getItem(LOGKEY) || '[]').slice(-300); } catch (_) {}
  let logDirty = false;
  function eaHook(e) { try { if (window.ITC_EA_BUS) window.ITC_EA_BUS(Object.assign({ t: Date.now() }, e)); } catch (_) {} }   // trade events for the journal, alerts and Aria (ea-extras.js)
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
    live.closed += profit; if (profit >= 0) live.wins++; else live.loss++; adRecord(p.pair, p.side, profit); maybeCompound(); eaHook({ type: 'close', mode: 'live', id: p.id, pair: p.pair, side: p.side, tf: p.tf || 0, lot: Number(p.lot), pnl: profit, why: kind, est: !!est });
    const t = time ? (Math.floor(Date.parse(time) / 1000) || Math.floor(Date.now() / 1000)) : Math.floor(Date.now() / 1000);
    logEv(kind, p.side + ' ' + Number(p.lot) + ' ' + PAIRS[p.pair].short + ' · in ' + fmtP(p.entry, p.pair) + ' → out ' + fmtP(price, p.pair) + ' · ' + money(profit) + (est ? ' (estimate: broker deal not available yet)' : '') + ' · #' + p.id, { pair: p.pair, price: Number(price), pnl: profit, t, side: p.side });
  }

  async function openPos(b, pl, price, pair=cur.pair) {
    bot.last = Date.now(); const dir = b.side === 'BUY' ? 1 : -1;
    if (!isLive()) {
      const id = ++bot.id; bot.pos.push({ id, pair, side: b.side, entry: price, lot: pl.lot, size: specNow(pair).size, sl: price - dir * pl.slD, tp: price + dir * pl.tpD, pnl: 0, t0: Math.floor(Date.now() / 1000), tpD: pl.tpD, tf: b.tf || 0, fixedTp: !!b.fixedTp, peak: 0, chase: false, lock: 0, ext: 0 });
      logEv('OPEN', b.side + ' ' + pl.lot + ' ' + PAIRS[pair].short + ' @ ' + fmtP(price, pair) + ' · TP ' + fmtP(price + dir * pl.tpD, pair) + ' · SL ' + fmtP(price - dir * pl.slD, pair) + ' · ' + (b.tf ? 'TF ' + SC.TF_NAME[b.tf] + ' · ' : '') + (b.why || '') + ' · practice #' + id); eaHook({ type: 'open', mode: 'practice', id, pair, side: b.side, tf: b.tf || 0, lot: pl.lot, why: b.why || '' }); return;
    }
    live.busy++;
    try {
      const r = await bx('/open', { symbol: liveSym(pair), side: b.side, volume: pl.lot, slDist: pl.slD, tpDist: pl.tpD }); bot.fails = 0; bot.warn = '';
      live.pos.push({ id: String(r.positionId), side: b.side, lot: pl.lot, entry: r.entry, sl: r.sl, tp: r.tp, pnl: 0, price: r.entry, pair, size: specNow(pair).size, fresh: true, at: Date.now(), openedAt: Math.floor(Date.now() / 1000) }); eaHook({ type: 'open', mode: 'live', id: String(r.positionId), pair, side: b.side, tf: b.tf || 0, lot: pl.lot, why: b.why || '' });
      logEv('OPEN', b.side + ' ' + pl.lot + ' ' + PAIRS[pair].short + ' @ ' + fmtP(r.entry, pair) + ' · TP ' + fmtP(r.tp, pair) + ' · SL ' + fmtP(r.sl, pair) + ' · MT5 #' + r.positionId);
      liveSync().then(paintBot);   // reconcile with the terminal straight away
    } catch (e) {
      bot.warn = 'MT5: ' + e.message; logEv('ERR', 'Order rejected: ' + e.message);
      if (!/spread|stops level|too close|invalid stops|market is closed|requote/i.test(e.message) && ++bot.fails >= 3) { bot.run = false; pendingSignals.length = 0; bot.warn += ' The bot stopped after 3 rejected orders.'; logEv('STOP', 'Stopped after 3 rejected orders in a row.'); }
    }
    finally { live.busy--; }
  }
  async function closePos(p, price, why='CLOSE') {
    if (!isLive()) { if (!bot.pos.includes(p)) return false; const pl = pnlOf(p, price); if (pl < 0) scAddPen(p.pair, p.tf); bot.pos = bot.pos.filter(x => x !== p); bot.pnl += pl; bot.bal += pl; if (pl >= 0) bot.w++; else bot.l++; adRecord(p.pair, p.side, pl); eaHook({ type: 'close', mode: 'practice', id: p.id, pair: p.pair, side: p.side, tf: p.tf || 0, lot: p.lot, pnl: pl, why }); maybeCompound(); logEv(why === 'TP' || why === 'SL' ? why : why, p.side + ' ' + p.lot + ' ' + PAIRS[p.pair].short + ' · in ' + fmtP(p.entry, p.pair) + ' → out ' + fmtP(price, p.pair) + ' · ' + money(pl) + ' · practice #' + p.id, { pair: p.pair, price: Number(price), pnl: pl, t: Math.floor(Date.now() / 1000), side: p.side }); return true; }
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
    if (!isLive()) { const n = bot.pos.length; bot.pos.slice().forEach(p => { const px = mtfPx[p.pair] || (p.pair === cur.pair ? price : ((scanData[p.pair]?.candles || []).slice(-1)[0]?.c || p.entry)); p.pnl = pnlOf(p, px); closePos(p, px, 'CLOSE ALL'); }); if (n) logEv('INFO', 'Close all: ' + n + ' practice position(s).'); return; }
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
    if (!tfOk()) { bot.note = 'Paused: the bot trades the ' + tfName(bot.tf) + ' timeframe you picked. Switch the chart back to ' + tfName(bot.tf) + '. Open positions keep their own TP/SL.'; return; }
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
  const BOT_TFS = [300, 900, 1800, 3600, 14400];      // the timeframes the person can pick: the bot trades ONE of them
  const tfName = t => ({ 300: '5m', 900: '15m', 1800: '30m', 3600: '1H', 14400: '4H' }[t] || '1H');
  const tfOk = () => true;   // V113: the bot picks its own timeframe, it no longer depends on the chart               // the chart must show the timeframe the bot trades (practice); the Live server runner does not depend on the chart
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
  function paintMarketPick() {
    const btn = $('#bMarketBtn'), list = $('#bMktList'); if (!btn || !list) return;
    const d = PAIRS[bot.market] || PAIRS.XAU, locked = bot.run || cloud.on || bot.scan;
    setHTML(btn, '<span class="sn-mpick-sym">' + d.short + '</span><span class="sn-mpick-nm">' + (bot.scan ? 'All markets (scanner on)' : d.sub) + '</span><span class="sn-mpick-car">' + (locked ? '🔒' : '▾') + '</span>');
    btn.disabled = locked; btn.setAttribute('aria-expanded', String(!list.hidden));
    if (locked) list.hidden = true;
    if (!list.hidden) setHTML(list, MKT_GROUPS.map(([title, keys]) => '<div class="gh">' + title + '</div><div class="grid">' + keys.map(k => '<button type="button" data-mk="' + k + '" class="' + (k === bot.market ? 'on' : '') + '"><b>' + PAIRS[k].short + '</b><span>' + PAIRS[k].sub + '</span></button>').join('') + '</div>').join(''));
  }
  (() => { const st = document.createElement('style'); st.textContent = '#page-sniper .sn-mpick{margin:2px 0 10px}#page-sniper .sn-mpick-l{display:block;font:800 10px system-ui;letter-spacing:.08em;text-transform:uppercase;color:#787b86;margin:0 0 5px 2px}#page-sniper .sn-mpick-btn{display:flex;align-items:center;gap:10px;width:100%;height:46px;padding:0 14px;border:1.5px solid #2962ff55;border-radius:12px;background:linear-gradient(180deg,#fff,#f3f6ff);color:#131722;cursor:pointer;text-align:left;box-shadow:0 2px 8px #2962ff14}#page-sniper .sn-mpick-btn:disabled{opacity:.75;cursor:not-allowed;border-color:#d4dbe5;box-shadow:none}#page-sniper .sn-mpick-sym{font:850 15px system-ui}#page-sniper .sn-mpick-nm{flex:1;min-width:0;font:600 12px system-ui;color:#787b86;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#page-sniper .sn-mpick-car{font-size:13px;color:#2962ff}#page-sniper .sn-mpick-list{margin-top:6px;padding:4px 8px 8px;border:1px solid #d4dbe5;border-radius:12px;background:#fff;box-shadow:0 10px 26px #0f172a22}#page-sniper .sn-mpick-list[hidden]{display:none}#page-sniper .sn-mpick-list .gh{padding:9px 4px 5px;font:800 10px system-ui;letter-spacing:.08em;text-transform:uppercase;color:#787b86}#page-sniper .sn-mpick-list .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(128px,1fr));gap:6px}#page-sniper .sn-mpick-list button{display:flex;flex-direction:column;align-items:flex-start;gap:1px;padding:9px 11px;border:1px solid #e0e5ec;border-radius:10px;background:#f8fafc;color:#131722;cursor:pointer;text-align:left}#page-sniper .sn-mpick-list button b{font:800 13px system-ui}#page-sniper .sn-mpick-list button span{font:600 11px system-ui;color:#787b86}#page-sniper .sn-mpick-list button.on{background:#e3ebff;border-color:#2962ff}html[data-theme="dark"] #page-sniper .sn-mpick-btn{background:linear-gradient(180deg,#1e222d,#171b26);color:#d1d4dc;border-color:#2962ff77}html[data-theme="dark"] #page-sniper .sn-mpick-list{background:#1e222d;border-color:#2a2e39}html[data-theme="dark"] #page-sniper .sn-mpick-list button{background:#252a37;border-color:#2a2e39;color:#d1d4dc}html[data-theme="dark"] #page-sniper .sn-mpick-list button.on{background:#1f3a8a55;border-color:#2962ff}'; document.head.appendChild(st); })();
  function botStep() { scalpStep(); }
  // ===== V113 · SCALPER ENGINE (practice) =====
  // The bot chooses its own timeframe per market. The person chooses the market (or switches multi-market scanning on).
  // Higher timeframes (30m / 1H / 4H) only confirm. Each trade gets a small take profit and a fixed stop loss; in strong momentum the
  // profit target moves out with a forward-only profit lock, the stop loss trails forward behind the price (never loosened), and a reversal candle banks the profit.
  const SC = window.ITCScalperBrain.makeScalper({ atrOf, signalAt });
  const SC_TFS = [60, 300, 900, 1800, 3600, 14400], scAutoTf = {};
  const tfLab = () => bot.tf ? SC.TF_NAME[bot.tf] + ' timeframe' : 'Auto timeframe';
  let scWs = null, scOpen = false, scQT = null, scReqN = 0, scTick = 0;
  const scQueue = [], scQueued = new Set(), scReq = {}, scFetched = {}, scSubbed = new Set(), scPen = {}, scRisk = {}, scKeys = {}, scLast = {}, scWhy = {}, scInfo = {};
  function scReset() { [scPen, scRisk, scKeys, scLast, scWhy, scInfo].forEach(o => Object.keys(o).forEach(k => delete o[k])); bot.peakEq = equityNow(); }
  const scPenNow = k => { const q = scPen[k]; return q ? Math.max(0, q.v - (Date.now() - q.t) / 60000 * 0.5) : 0; };   // a timeframe that just lost is trusted less for a while
  function scAddPen(pair, tf) { if (!tf) return; const k = pair + ':' + tf; scPen[k] = { v: scPenNow(k) + 1.5, t: Date.now() }; }
  function scWanted() { const s = new Set(bot.run ? (bot.scan ? Object.keys(PAIRS) : [bot.market]) : []); bot.pos.forEach(p => s.add(p.pair)); return [...s]; }
  const scReady = () => { const a = mtf[bot.market]; return !!(a && a[60] && a[60].length >= 55); };
  function startMtf() {
    if (scWs) return;
    try { scWs = new WebSocket(WS_URL); } catch (_) { bot.warn = 'Market data could not start.'; paintBot(); return; }
    scWs.onopen = () => { scOpen = true; scSubTicks(); scQueueAll(true); };
    scWs.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch (_) { return; } scMsg(m); };
    scWs.onclose = () => { scWs = null; scOpen = false; scSubbed.clear(); scQueued.clear(); scQueue.length = 0; if (bot.run || bot.pos.length) setTimeout(startMtf, 2500); };
    scWs.onerror = () => {};
    if (!scQT) scQT = setInterval(scPump, 150);
  }
  function stopMtf() { const w = scWs; scWs = null; scOpen = false; scSubbed.clear(); scQueue.length = 0; scQueued.clear(); if (scQT) { clearInterval(scQT); scQT = null; } if (w) { try { w.onclose = null; w.close(); } catch (_) {} } }
  function scSubTicks() { if (!scOpen) return; scWanted().forEach(pair => { if (!scSubbed.has(pair)) { scSubbed.add(pair); scWs.send(JSON.stringify({ ticks: PAIRS[pair].sym, subscribe: 1 })); } }); }
  function scQueueAll(force) {
    const now = Date.now();
    scWanted().forEach(pair => SC_TFS.forEach(tf => { const k = pair + ':' + tf, every = tf <= 900 ? 25000 : 120000; if (!scQueued.has(k) && (force || !scFetched[k] || now - scFetched[k] > every)) { scQueued.add(k); scQueue.push({ pair, tf, k }); } }));
  }
  function scPump() {   // one history request every 150 ms so a many-market scan never floods the feed
    if (!scOpen || !scQueue.length || !scWs || scWs.readyState !== 1) return;
    const r = scQueue.shift(); scQueued.delete(r.k); scFetched[r.k] = Date.now(); const id = ++scReqN; scReq[id] = r;
    scWs.send(JSON.stringify({ ticks_history: PAIRS[r.pair].sym, adjust_start_time: 1, count: 300, end: 'latest', style: 'candles', granularity: r.tf, req_id: id }));
  }
  function scMsg(m) {
    if (m.error) { const r = m.echo_req && scReq[m.echo_req.req_id]; if (r) { scWhy[r.pair] = PAIRS[r.pair].short + ': ' + (m.error.message || 'no data'); delete scReq[m.echo_req.req_id]; } return; }
    if (m.msg_type === 'candles' && m.echo_req) { const r = scReq[m.echo_req.req_id]; if (!r) return; delete scReq[m.echo_req.req_id]; (mtf[r.pair] || (mtf[r.pair] = {}))[r.tf] = mapC(m.candles); return; }
    if (m.msg_type === 'tick' && m.tick) {
      const pair = Object.keys(PAIRS).find(k => PAIRS[k].sym === m.tick.symbol); if (!pair) return;
      const px = +m.tick.quote, ep = Number(m.tick.epoch); mtfPx[pair] = px;
      SC_TFS.forEach(tf => { const arr = mtf[pair] && mtf[pair][tf]; if (!arr || !arr.length) return; const bk = Math.floor(ep / tf) * tf, last = arr[arr.length - 1]; if (bk > last.t) { arr.push({ t: bk, o: px, h: px, l: px, c: px }); if (arr.length > 400) arr.shift(); } else if (bk === last.t) { last.c = px; if (px > last.h) last.h = px; if (px < last.l) last.l = px; } });
    }
  }
  function scManage(p) {   // exits for one open practice trade; the stop loss is never moved
    const px = mtfPx[p.pair]; if (!px) return;
    p.pnl = pnlOf(p, px); const buy = p.side === 'BUY';
    if (buy ? px <= p.sl : px >= p.sl) { closePos(p, p.sl, 'SL'); return; }
    if (buy ? px >= p.tp : px <= p.tp) { closePos(p, p.tp, 'TP'); return; }
    const arr = mtf[p.pair] && mtf[p.pair][p.tf || 60]; if (!arr || arr.length < 55) return;
    const atr = atrOf(arr.slice(0, -1)) * Math.min(1, Math.sqrt(300 / (p.tf || 60)));
    const o = SC.manage(p, px, arr, atr); p.peak = o.peak; p.chase = o.chase; p.lock = o.lock; p.ext = o.ext;
    if (o.slTo !== null && o.slTo > 0) { const dir = buy ? 1 : -1, lvl = p.entry + dir * o.slTo; if ((lvl - p.sl) * dir > 0.15 * atr && (px - lvl) * dir > 0) { const first = !p.trailed; p.sl = lvl; p.trailed = true; if (first) logEv('TRAIL', PAIRS[p.pair].short + ' · stop loss moved to ' + fmtP(lvl, p.pair) + ' to protect profit · it only moves forward'); } }
    if (!o.action) return;
    if (o.action.type === 'tp') { if (p.fixedTp) return; p.tpD = o.action.tpD; p.tp = p.entry + (buy ? 1 : -1) * o.action.tpD; logEv('TRAIL', PAIRS[p.pair].short + ' · strong momentum: profit target moved to ' + fmtP(p.tp, p.pair) + ' · profit locked from ' + fmtP(p.entry + (buy ? 1 : -1) * p.lock, p.pair) + ' · stop loss trails behind'); }
    else if (o.action.type === 'close' && p.pnl > 0) closePos(p, px, o.action.why.indexOf('Reversal') === 0 ? 'REVERSAL' : 'LOCK');
  }
  function scEntry(pair, mode, eq) {
    if (window.ITC_EA_QUIET && window.ITC_EA_QUIET()) { scWhy[pair] = 'Quiet hours: no new trades right now (open trades are still managed).'; return; }
    { const nb = window.ITC_EA_NEWS && typeof SC !== 'undefined' && SC.newsBlock ? SC.newsBlock(window.ITC_EA_NEWS(), Date.now()) : null; if (nb) { scWhy[pair] = 'News pause (' + nb.name + '): no new trades until ' + new Date(nb.until).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + '.'; return; } }
    if (schedClosed(pair)) { scWhy[pair] = PAIRS[pair].short + ' is closed right now. Waiting for it to open.'; return; }
    const feeds = mtf[pair], px = mtfPx[pair];
    if (!feeds || !feeds[60] || feeds[60].length < 55 || !px) { scWhy[pair] = 'Loading ' + PAIRS[pair].short + ' data…'; return; }
    const open = bot.pos.filter(p => p.pair === pair), sizeOpt = { level: bot.riskLevel, lot: bot.customLot > 0 ? bot.customLot : 0 }, maxOpen = SC.maxOpenFor(eq, mode, sizeOpt);
    const now = Date.now(); if (now - (scLast[pair] || 0) < SC.levelCfg(bot.riskLevel).gap) return;
    if (open.length >= maxOpen) { scWhy[pair] = 'Holding ' + open.length + ' trade' + (open.length > 1 ? 's' : '') + ' on ' + PAIRS[pair].short + ' (limit for this account size).'; return; }
    const pen = {}; SC.ENTRY.forEach(tf => { pen[tf] = scPenNow(pair + ':' + tf); }); if (bot.tf) pen[bot.tf] = scPenNow(pair + ':' + bot.tf);
    const r = SC.entryGate(SC.pick(feeds, { minScore: SC.minScoreFor(mode, sizeOpt), confirmAll: mode.confirmAll, pen, only: bot.tf, auto: !bot.tf }), mode, { mode: bot.entryMode, since: bot.since, done: !!bot.instDone[pair] });
    if (!bot.tf && r.ok && r.best) { const keep = scAutoTf[pair], row = keep && r.table.find(x => x.tf === keep && x.ok); if (row && row.score >= r.best.score - 0.6) r.best = row; scAutoTf[pair] = r.best.tf; }   // Auto sticks with its timeframe unless another one is clearly better
    scInfo[pair] = r.best ? { tf: r.best.tf, side: r.best.side, score: r.best.score, conf: r.best.conf, ok: r.ok } : null;
    if (!r.ok) { scWhy[pair] = r.why; return; }
    const b = r.best, opp = open.find(p => p.side !== b.side);
    if (opp) { scWhy[pair] = 'Waiting for the open ' + opp.side + ' trade on ' + PAIRS[pair].short + ' to finish before trading ' + b.side + '.'; return; }
    const key = pair + ':' + b.tf + ':' + b.side + ':' + b.t;       // one entry per signal: after a profit it starts over with a signal of its own
    if (scKeys[key]) { scWhy[pair] = 'Taken ' + PAIRS[pair].short + ' ' + b.side + ' on ' + SC.TF_NAME[b.tf] + '. Waiting for the next signal.'; return; }
    const pl = SC.plan(b, specNow(pair), eq, mode, { tp: bot.tpUser, sl: bot.slUser }, { ...sizeOpt, openRisk: openRisk() });
    if (!pl.ok) { scWhy[pair] = pl.why; return; }
    scKeys[key] = now; scLast[pair] = now; scWhy[pair] = '';
    logEv('SIGNAL', (r.instant ? 'Instant start · ' : '') + PAIRS[pair].short + ' · ' + b.side + ' · ' + SC.TF_NAME[b.tf] + ' · ' + b.why + ' · ' + b.conf + ' · score ' + b.score + (mode.name !== 'normal' ? ' · ' + mode.name + ' mode' : ''));
    bot.instDone[pair] = true; openPos({ side: b.side, why: b.why, tf: b.tf, fixedTp: !!pl.fixedTp }, pl, px, pair);
  }
  function scalpStep() {
    if (isLive()) return;
    if (!scWs) startMtf(); else { scSubTicks(); if (Date.now() - scTick > 5000) { scTick = Date.now(); scQueueAll(); } }
    bot.pos.slice().forEach(scManage);
    if (!bot.run) { if (!bot.pos.length) stopMtf(); return; }
    const eq = equityNow(); bot.peakEq = Math.max(bot.peakEq || eq, eq);
    const mode = SC.riskMode(eq, bot.peakEq, scRisk, Date.now()); bot.scMode = mode;
    if (mode.stop) { bot.run = false; persistRun(false); logEv('STOP', mode.note); paintBot(); return; }
    if (mode.pause) return;
    const pairs = bot.scan ? Object.keys(PAIRS) : [bot.market], pair = pairs[scanRot++ % pairs.length];
    scEntry(pair, mode, eq);
  }
  function scStatus() {
    const m = bot.scMode, mn = m && m.note ? m.note + ' ' : '';
    if (bot.scan) { const ok = Object.keys(scInfo).filter(k => scInfo[k] && scInfo[k].ok).map(k => PAIRS[k].short + ' ' + SC.TF_NAME[scInfo[k].tf] + ' ' + scInfo[k].side); return mn + 'Scanning every market on ' + (bot.tf ? 'the ' + SC.TF_NAME[bot.tf] + ' timeframe you chose.' : 'the best timeframe for each (Auto).') + (ok.length ? ' Setups now: ' + ok.join(', ') + '.' : ' No confirmed setup yet.'); }
    const i = scInfo[bot.market], w = scWhy[bot.market];
    return mn + PAIRS[bot.market].short + ' · locked to this market, keeps trading while you view other charts · ' + tfLab() + (i ? ' · ' + (bot.tf ? '' : 'best now ' + SC.TF_NAME[i.tf] + ' · ') + i.side + ' (score ' + i.score + ', ' + i.conf + ')' : '') + (w ? ' · ' + w : '');
  }
  function scInfoText() {
    const eq = equityNow(), tp = Math.min(5, Math.max(0.2, eq * 0.03));
    return 'Scalper: you choose the market and the timeframe (5m, 15m, 30m or 1H). The bot trades only that timeframe and uses the bigger ones to strengthen or weaken a setup. Choose Auto and it picks the best timeframe itself and switches when another one is clearly better. It sizes the lot itself, and the stop loss and take profit are automatic (about ' + money(tp).replace('+', '') + ' take profit at the current equity) unless you type your own dollar amounts in Settings. It starts trading as soon as you press Activate. In strong momentum the profit target moves out, the stop loss trails forward behind the price (it never loosens) and a reversal candle banks the profit. After a profit it starts over with a new signal. It works from a ' + money(10).replace('+', '') + ' account and gets smaller and pickier when the account is in drawdown.' + (bot.scan ? ' Multi-market scanner ON.' : ' Trading ' + PAIRS[bot.market].short + ' only.') + (lv0() && live.err ? ' MT5: ' + live.err : '');
  }
  const lv0 = () => isLive();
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
    return;   // V113: entries now come from the scalper brain, not from the old per-signal scanner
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
    { const wt = bot.entryMode === 'wait';
      setHTML($('#bEntryBtns'), [['instant', '⚡ Trade instantly'], ['wait', '🎯 Wait for a signal']].map(k => '<button class="sn-chip' + ((wt ? 'wait' : 'instant') === k[0] ? ' on' : '') + '" data-em="' + k[0] + '"' + (bot.run || cloud.on ? ' disabled' : '') + ' type="button">' + k[1] + '</button>').join(''));
      $('#bEntryNote').textContent = wt ? 'The bot waits for a new BUY or SELL signal on your timeframe, then trades that direction. The signal already on the chart is not traded.' : 'The bot starts trading the moment you press Activate, in the direction the chart is leaning.';
    }
    { const lv = bot.riskLevel, cust = bot.customLot > 0;
      setHTML($('#bRiskBtns'), [['low', 'Low'], ['med', 'Medium'], ['high', 'High'], ['custom', 'My lot']].map(k => '<button class="sn-chip' + ((k[0] === 'custom' ? cust : (!cust && lv === k[0])) ? ' on' : '') + '" data-rl="' + k[0] + '" type="button">' + k[1] + '</button>').join(''));
      $('#bCustomWrap').hidden = !cust; if (A0 !== $('#bCustomLot')) $('#bCustomLot').value = cust ? String(bot.customLot) : '';
      $('#bRiskNote').textContent = cust ? 'Every trade opens with your lot size (' + bot.customLot + '). The bot still picks the stop loss, the take profit and how many trades to hold at once.' : lv === 'low' ? 'Low risk: the bot picks a small lot, holds fewer trades and waits for stronger setups.' : lv === 'high' ? 'High risk: the bot picks a bigger lot, holds more trades at once and acts on more setups. It still shrinks the lot if the account falls. Bigger wins and bigger losses.' : 'Medium risk: the bot picks a balanced lot and number of trades.';
    }
    if (A0 !== $('#bTPUser')) $('#bTPUser').value = bot.tpUser > 0 ? bot.tpUser : '';
    if (A0 !== $('#bSLUser')) $('#bSLUser').value = bot.slUser > 0 ? bot.slUser : '';
    $('#bScan').checked = bot.scan; $('#bAdapt').checked = bot.adapt; $('#bMix').checked = bot.mix; $('#bMix').disabled = !bot.adapt;
    setHTML($('#bTfRow'), '<b style="font:850 12px system-ui;width:100%">Timeframe the bot trades</b>' + [[300, '5m'], [900, '15m'], [1800, '30m'], [3600, '1H'], [0, 'Auto']].map(k => '<button class="sn-chip' + (bot.tf === k[0] ? ' on' : '') + '" data-btf="' + k[0] + '" type="button">' + k[1] + '</button>').join('') + '<span class="sn-note" style="width:100%">' + (bot.tf ? 'Trading the ' + { 300: '5m', 900: '15m', 1800: '30m', 3600: '1H' }[bot.tf] + ' timeframe' : 'Auto: the bot picks the best timeframe and sticks with it until another is clearly better') + (bot.run ? ' (new trades use it right away)' : '') + '</span>');
    paintMarketPick();
    $('#bRun').disabled = bot.run || cloud.on || cloud.busy; $('#bRun').textContent = cloud.on ? 'Running ✓' : 'Activate';
    $('#bStop').disabled = !(bot.run || cloud.on); $('#bBal').disabled = bot.run || P.length > 0; $('#bBalWrap').style.display = lv ? 'none' : '';
    { const al = $('#bAlert'); let msg = '', tone = 'warn';
      if (lv && !live.ok) msg = 'Live MT5 is not connected, so no trades can be placed. Open "Connect MT5" below and connect your Deriv MT5 account (the connection is forgotten when the app is closed), or switch to Practice.';
      else if (bot.warn) msg = bot.warn;
      else if (bot.run && lv && !live.specs[cur.pair] && !live.spec) msg = 'Started. Loading this market\u2019s details from MT5; the first trade opens as soon as they arrive.';
      else if (bot.run && bot.note && lv) msg = bot.note;
      else if (bot.run && !lv && !scReady() && !bot.scan) msg = 'Started. Loading market data for the timeframes; trading begins automatically.';
      else if (bot.run) { tone = 'ok'; msg = 'Running. ' + scStatus(); }
      if (al) { al.style.display = msg ? '' : 'none'; if (al._m !== msg) { al._m = msg; al.textContent = msg; } al.style.borderColor = tone === 'ok' ? '#22c55e55' : '#f59e0b55'; al.style.background = tone === 'ok' ? '#22c55e18' : '#f59e0b18'; al.style.color = tone === 'ok' ? '#15803d' : '#b45309'; } }
    $('#bInfo').textContent = scInfoText() + (bot.warn ? ' ' + bot.warn : '') + (lv && !live.ok ? ' Connect your Deriv MT5 account before live trading.' : '');
    const won = lv ? live.wins : bot.w, lost = lv ? live.loss : bot.l, closed = lv ? live.closed : bot.pnl, fl = P.reduce((a, p) => a + (p.pnl || 0), 0);
    setHTML($('#bStats'), '<span>Balance ' + money(balance()) + '</span><span>Equity ' + money(equityNow()) + '</span><span style="color:' + (closed >= 0 ? '#15803d' : '#dc2626') + '">Closed ' + money(closed) + '</span><span style="color:' + (fl >= 0 ? '#15803d' : '#dc2626') + '">Floating ' + money(fl) + '</span><span>Won ' + won + ' · Lost ' + lost + '</span><span>Open ' + P.length + ' · room for ' + availableTradeSlots() + ' more</span>');
    setHTML($('#bPos'), P.length ? P.slice(-40).reverse().map(p => { const k = p.pair || Object.keys(PAIRS).find(x => PAIRS[x].mt5 === p.symbol) || cur.pair, dp = PAIRS[k].dec; return '<tr><td>' + PAIRS[k].short + '</td><td class="' + (p.side === 'BUY' ? 'up' : 'dn') + '">' + p.side + '</td><td>' + Number(p.lot).toFixed(3) + '</td><td>' + Number(p.entry).toFixed(dp) + '</td><td>' + Number(p.sl || 0).toFixed(dp) + '</td><td>' + Number(p.tp || 0).toFixed(dp) + '</td><td class="' + (p.pnl >= 0 ? 'up' : 'dn') + '">' + money(p.pnl) + '</td></tr>'; }).join('') : '<tr><td colspan="7" style="color:#64748b">No open trades.</td></tr>');
    if (logDirty) { logDirty = false; }
  }
  $('#bMarketBtn').addEventListener('click',()=>{if($('#bMarketBtn').disabled)return;const l=$('#bMktList');l.hidden=!l.hidden;paintMarketPick();});
  $('#bMktList').addEventListener('click',e=>{const b=e.target.closest('[data-mk]');if(!b||bot.run||cloud.on)return;const v=b.dataset.mk;if(PAIRS[v]){bot.market=v;saveBot();bot.warn='';if(isLive())loadSpec(v);}$('#bMktList').hidden=true;paintBot();});
  $('#bMode').addEventListener('click',e=>{const b=e.target.closest('[data-m]');if(!b||bot.run)return;bot.mode=b.dataset.m;bot.warn='';if(isLive())loadSpec(cur.pair);paintBot();});
  $('#bLot').addEventListener('change',()=>{if(bot.run)return;const v=Number($('#bLot').value);if(Number.isFinite(v)&&v>=0.001&&v<=1){bot.lot=v;bot.baseLot=v;saveBot();}paintBot();});
  $('#bTPMoney').addEventListener('change',()=>{if(bot.run)return;const v=Number($('#bTPMoney').value);if(v>0)bot.tpMoney=v;saveBot();paintBot();});
  $('#bSLMoney').addEventListener('change',()=>{if(bot.run)return;const v=Number($('#bSLMoney').value);if(v>0)bot.slMoney=v;saveBot();paintBot();});
  $('#bTfRow').addEventListener('click', e => { const b = e.target.closest('[data-btf]'); if (!b) return; const v = Number(b.dataset.btf); if ([0, 300, 900, 1800, 3600].includes(v)) { bot.tf = v; saveBot(); bot.warn = ''; paintBot(); } });
  $('#bTPUser').addEventListener('change', () => { const v = Number($('#bTPUser').value); bot.tpUser = v > 0 ? v : 0; saveBot(); paintBot(); });
  $('#bSLUser').addEventListener('change', () => { const v = Number($('#bSLUser').value); bot.slUser = v > 0 ? v : 0; saveBot(); paintBot(); });
  $('#bEntryBtns').addEventListener('click', e => { const b = e.target.closest('[data-em]'); if (!b || bot.run || cloud.on) return; bot.entryMode = b.dataset.em === 'wait' ? 'wait' : 'instant'; saveBot(); paintBot(); });
  $('#bRiskBtns').addEventListener('click', e => { const b = e.target.closest('[data-rl]'); if (!b) return; const k = b.dataset.rl; if (k === 'custom') { if (!(bot.customLot > 0)) bot.customLot = Math.max(specNow().min || 0.01, 0.01); } else { bot.riskLevel = k; bot.customLot = 0; } saveBot(); if (cloud.on) bot.warn = 'Stop and press Run 24/7 again to use the new lot setting on the server.'; paintBot(); });
  $('#bCustomLot').addEventListener('change', () => { const sp = specNow(), v = Number($('#bCustomLot').value); if (Number.isFinite(v) && v > 0) { const st = sp.step || 0.01; bot.customLot = Number(Math.min(sp.max || 1, 1, Math.max(sp.min || st, Math.round(v / st) * st)).toFixed(3)); } else bot.customLot = 0; saveBot(); paintBot(); });
  $('#bRisk').addEventListener('change',()=>{const v=Number($('#bRisk').value);if(v>=1&&v<=50)bot.riskPct=v;saveBot();paintBot();});
  $('#bGap').addEventListener('change',()=>{const v=Number($('#bGap').value);if(v>=0.5&&v<=60)bot.gapMs=Math.round(v*1000);saveBot();paintBot();});
  $('#bSettingsBtn').addEventListener('click',()=>{const c=$('#bCard'),h=c.classList.toggle('sn-hide-set');$('#bSettingsBtn').setAttribute('aria-expanded',String(!h));$('#bSettingsBtn').textContent=h?'⚙ Settings':'✕ Hide settings';});
  $('#bAdapt').addEventListener('change',()=>{bot.adapt=$('#bAdapt').checked;saveAdapt();paintBot();});
  $('#bMix').addEventListener('change',()=>{bot.mix=$('#bMix').checked;saveAdapt();paintBot();});
  $('#bScan').addEventListener('change',()=>{if(cloud.on){$('#bScan').checked=bot.scan;return;}bot.scan=$('#bScan').checked;saveBot();if(bot.run){if(isLive())Object.keys(PAIRS).forEach(loadSpec);startMtf();scQueueAll(true);}paintBot();});
  $('#bBal').addEventListener('change',()=>{const v=Number($('#bBal').value);if(v>=10&&!bot.pos.length){bot.bal=v;bot.pnl=0;bot.w=0;bot.l=0;savePaper();}paintBot();});
  $('#bRun').addEventListener('click',()=>{
    if(cloud.on){bot.warn='The EA is already running on the ITC server. It keeps trading until you press Stop.';paintBot();return;}
    if(isLive()){   // Live: the server runs the EA, so it does not depend on this app, the chart market or the chart timeframe
      if(resumingNow){persistRun(false);return;}
      if(!live.ok||!live.acct){bot.warn='Live MT5 is not connected. Connect your Deriv MT5 account first (Connect MT5 below), or switch to Practice.';paintBot();return;}
      loadSpec(bot.market);cloudStart(true);return;
    }
    showPaper();
    if(!resumingNow){bot.since=Math.floor(Date.now()/1000);bot.instDone={};saveBot();}bot.run=true;bot.resumed=resumingNow;persistRun(true);bot.warn='';bot.note='';bot.fails=0;bot.inflight=0;bot.last=0;reversing=false;scanRot=0;pendingSignals.length=0;bot.lastSignals={};scReset();
    logEv('START','Practice scalper · '+(bot.scan?'all markets':PAIRS[bot.market].short)+' · ' + tfLab() + ' · equity '+money(equityNow()).replace('+',''));
    startMtf();scQueueAll(true);paintBot();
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
    try { const j = await bx('/ea/status'); cloud.on = j.status === 'running'; (j.events || []).forEach(ev => eaHook(Object.assign({ mode: 'cloud' }, ev))); cloud.note = j.status === 'none' ? '' : (j.note || ''); } catch (_) { /* keep the last status */ }
    cloudPaint();
  }
  async function cloudStart(fromActivate) {
    if (!isLive() || !live.ok || !live.acct) { bot.warn = 'Connect Live MT5 first, then press Activate.'; paintBot(); return; }
    if (!bot.scan && bot.market === 'JPY') { bot.warn = 'USD/JPY works in practice only. Pick another market for live trading.'; paintBot(); return; }
    if (!confirm('LIVE: the ITC server will place REAL trades on Deriv MT5 account ' + (live.acct.login || '') + ' (balance ' + live.acct.balance + ' ' + (live.acct.currency || '') + '). It keeps trading on its own, every minute, even if you switch the market or timeframe or close this app, until you press Stop. The EA only closes a trade early when it is already in profit (profit lock or reversal); a trade in loss stays until its own stop loss or take profit. Once a trade is in profit its stop loss trails forward to protect it and is never loosened. Start on a DEMO account first. Continue?')) return;
    if (bot.run) { bot.run = false; persistRun(false); bot.activeBias = null; pendingSignals.length = 0; }
    cloud.busy = true; cloudPaint(); paintBot();
    try { const j = await bx('/ea/start', { pairs: bot.scan ? [bot.market, ...['XAU', 'BTC', 'V75', 'ETH', 'V100', 'GBP', 'EUR', 'V50', 'V25'].filter(k => k !== bot.market)].filter(k => k !== 'JPY') : [bot.market], riskPct: bot.riskPct, riskLevel: bot.riskLevel, entry: bot.entryMode, lot: bot.customLot > 0 ? bot.customLot : 0, tf: bot.tf, tpMoney: bot.tpUser, slMoney: bot.slUser, quiet: window.ITC_EA_QUIETCFG ? window.ITC_EA_QUIETCFG() : null, news: window.ITC_EA_NEWS ? window.ITC_EA_NEWS() : [], alertChat: window.ITC_EA_ALERTCHAT ? window.ITC_EA_ALERTCHAT() : '', scalper: 1 }); cloud.on = true; cloud.note = j.note || 'Running'; bot.warn = ''; }
    catch (e) { cloud.note = /404|Unknown/i.test(e.message) ? 'The ITC server is out of date. Redeploy worker.js first.' : e.message; bot.warn = cloud.note; }
    cloud.busy = false; cloudPaint(); paintBot();
  }
  $('#bCloudGo').addEventListener('click', () => cloudStart(false));
  async function cloudStop() {
    cloud.busy = true; cloudPaint(); paintBot();
    try { await bx('/ea/stop', {}); cloud.on = false; cloud.note = 'Stopped · open positions keep their own TP/SL'; } catch (e) { cloud.note = e.message; }
    cloud.busy = false; cloudPaint(); paintBot();
  }
  $('#bCloudStop').addEventListener('click', cloudStop);

  // ---------- ITC EA on the user's own MT5: try it in demo, buy it, install it ----------
  function openEaStore() {
    const C = window.ITC_CONFIG || {}, S = C.SOCIAL || {}, community = String(C.EA_COMMUNITY_URL || S.telegram || S.whatsappChannel || ''), file = String(C.EA_FILE_NAME || 'ITC-EA.ex5');
    const old = document.getElementById('eaStoreModal'); if (old) old.remove();
    const m = document.createElement('div'); m.id = 'eaStoreModal'; m.className = 'ea-modal'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true');
    const safe = u => /^https:\/\//i.test(u) ? u.replace(/"/g, '%22') : '';
    const guide = f => '<ol><li>Download the package and unzip it. Inside is the EA file, <strong>' + f.replace(/[<>&"]/g, '') + '</strong>.</li>'
      + '<li>Open <strong>MetaTrader 5</strong> on your PC and log in to your Deriv MT5 account. Start with a <strong>Demo</strong> account.</li>'
      + '<li>Click <strong>File → Open Data Folder</strong>, open <strong>MQL5 → Experts</strong> and paste the EA file there.</li>'
      + '<li>Back in MT5, in the <strong>Navigator</strong> panel right-click <strong>Expert Advisors → Refresh</strong>. The ITC EA appears in the list.</li>'
      + '<li>Go to <strong>Tools → Options → Expert Advisors</strong> and tick <strong>Allow algorithmic trading</strong>, then OK.</li>'
      + '<li>Open a chart of your market (for example XAUUSD), on <strong>the one timeframe you chose</strong>, then drag the ITC EA from the Navigator onto the chart.</li>'
      + '<li>In the window that opens, tick <strong>Allow Algo Trading</strong> on the Common tab, set your options on the Inputs tab, then press OK.</li>'
      + '<li>Press the <strong>AutoTrading</strong> button at the top of MT5 so it turns green. A smiley face shows at the top right of the chart when the EA is running.</li>'
      + '<li>For 24/7 trading keep your PC on, or rent a VPS (MT5 has a built-in one under View → Toolbox).</li></ol>';
    m.innerHTML = '<div class="ea-sheet"><button class="ea-x" type="button" aria-label="Close" data-ea-x>×</button><h3>ITC EA for your own MT5</h3><p class="ea-sub">Run the ITC EA on your own Deriv MT5 account, on your PC or a VPS. It is a program you install in MT5, so it trades from your own terminal and trades one timeframe, the one you pick.</p>'
      + '<div class="ea-step"><b><span class="ea-n">1</span>Test it in demo first</b><p>Watch how the EA behaves with a practice balance. No real money, no MT5 needed.</p><button class="ea-btn alt" type="button" data-ea-demo>Start in Practice mode</button></div>'
      + '<div class="ea-step"><b><span class="ea-n">2</span>Join the community</b><p>Talk with the team, they will guide you and give you your <strong>authorization code</strong>.</p>' + (safe(community) ? '<a class="ea-btn" href="' + safe(community) + '" target="_blank" rel="noopener noreferrer">Join the community</a>' : '<span class="ea-btn" aria-disabled="true">Community link coming soon</span>') + '</div>'
      + '<div class="ea-step" id="eaCodeStep"><b><span class="ea-n">3</span>Enter your authorization code</b><p>Type the code exactly as the team gave it, then unlock your download and the install guide.</p><input id="eaCode" type="text" inputmode="text" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="Authorization code" style="width:100%;box-sizing:border-box;padding:12px;border:1px solid #cbd5e1;border-radius:10px;font:700 15px system-ui;background:inherit;color:inherit"><button class="ea-btn" type="button" data-ea-unlock>Unlock download</button><p id="eaMsg" role="status" style="min-height:0"></p></div>'
      + '<div class="ea-step" id="eaUnlocked" hidden><b><span class="ea-n">4</span>Download and install</b><a class="ea-btn" id="eaDl" href="#" target="_blank" rel="noopener noreferrer">Download the EA package</a><div id="eaGuide"></div></div>'
      + '<p class="ea-warn">Trading carries risk and the EA cannot promise profit. Test on a demo account first and only trade money you can afford to lose. MT5 on phones cannot run EAs, so use MT5 on a PC or a VPS.</p></div>';
    const say = (t, bad) => { const el = m.querySelector('#eaMsg'); el.textContent = t; el.style.color = bad ? '#dc2626' : '#16a34a'; };
    async function unlock() {
      const code = m.querySelector('#eaCode').value.trim(), btn = m.querySelector('[data-ea-unlock]');
      if (!code) { say('Type your authorization code first.', true); return; }
      btn.disabled = true; btn.textContent = 'Checking…'; say('');
      try {
        const r = await fetch(workerUrl() + '/ea/license', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code }) }), j = await r.json().catch(() => ({}));
        if (r.ok && j.ok && safe(j.url)) {
          const dl = m.querySelector('#eaDl'); dl.href = safe(j.url); m.querySelector('#eaGuide').innerHTML = guide(String(j.file || file));
          m.querySelector('#eaUnlocked').hidden = false; say('Code accepted. Your download is ready below. 🎉'); m.querySelector('#eaUnlocked').scrollIntoView({ behavior: 'smooth', block: 'start' });
        } else if (j.error === 'wrong_code') say('That code is not right. Check it with the team in the community.', true);
        else if (j.error === 'too_many') say('Too many tries. Please wait 10 minutes and try again.', true);
        else if (j.error === 'not_ready' || r.status === 404) say('Downloads are not open yet. Ask the team in the community.', true);
        else say('Something went wrong. Try again in a moment.', true);
      } catch (_) { say('Could not reach the ITC server. Check your connection.', true); }
      btn.disabled = false; btn.textContent = 'Unlock download';
    }
    m.addEventListener('click', e => {
      if (e.target === m || e.target.closest('[data-ea-x]')) { m.remove(); return; }
      if (e.target.closest('[data-ea-unlock]')) { unlock(); return; }
      if (e.target.closest('[data-ea-demo]')) { if (!bot.run && !cloud.on) { bot.mode = 'sim'; bot.warn = ''; paintBot(); } m.remove(); const c = $('#bCard'); if (c && c.scrollIntoView) c.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    });
    m.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target && e.target.id === 'eaCode') { e.preventDefault(); unlock(); } });
    document.body.appendChild(m);
  }
  $('#eaStoreBtn').addEventListener('click', openEaStore);
  setInterval(cloudRefresh, 15000); setTimeout(cloudRefresh, 4000);
  setTimeout(()=>resumeRun(0),2500);
  $('#bStop').addEventListener('click',()=>{if(cloud.on)cloudStop();bot.run=false;persistRun(false);bot.activeBias=null;pendingSignals.length=0;logEv('STOP','Stopped. No new entries; open trades keep managing themselves to their own take profit or stop loss (use Close all to exit them).');if(!bot.pos.some(p=>p.pair!==cur.pair)&&!live.pos.some(p=>p.pair!==cur.pair))stopScanner();paintBot();});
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
  const mktBtn = $('#snMktBtn'), sheet = $('#snMktSheet'), tfs = $('#snTfs');
  function paintMkt() {
    const d = PAIRS[cur.pair], st = $('#snMktSt'), cl = schedClosed(cur.pair) || mktClosed;
    $('#snMktSym').textContent = d.short; $('#snMktNm').textContent = d.sub; st.textContent = cl ? 'CLOSED' : 'LIVE'; st.classList.toggle('closed', cl);
  }
  const paintChips = () => {
    const now = (TFS.find(t => t[1] === cur.tf) || TFS[0])[0];
    tfs.innerHTML = '<button type="button" class="sn-tfbtn" aria-haspopup="true" aria-expanded="false">⏱ Timeframe <b>' + now + '</b> ▾</button><div class="sn-tfmenu" hidden>' + TFS.map(t => '<button type="button" class="' + (t[1] === cur.tf ? 'on' : '') + '" data-tf="' + t[1] + '">' + t[0] + '</button>').join('') + '</div>';
  };
  const closeSheet = () => { sheet.hidden = true; mktBtn.setAttribute('aria-expanded', 'false'); };
  function fillSheet() {
    setHTML(sheet, MKT_GROUPS.map(([title, keys]) => '<div class="gh">' + title + '</div>' + keys.map(k => { const d = PAIRS[k], cl = schedClosed(k) || (k === cur.pair && mktClosed); return '<button type="button" data-pair="' + k + '" class="' + (k === cur.pair ? 'on' : '') + '"><b>' + d.short + '</b><span>' + d.sub + '</span><i class="' + (cl ? 'closed' : '') + '">' + (cl ? 'CLOSED' : 'LIVE') + '</i></button>'; }).join('')).join('') + '<p>A closed market still shows its last session, so you can study it. BTC and ETH may need a Deriv Crypto MT5 account to trade.</p>');
  }
  function selectMarket(next) {
    closeSheet(); if (!PAIRS[next] || next === cur.pair) return;
    cur.pair = next; bot.activeBias = null; live.spec = null; save(); paintMkt(); load(); loadSpec(); paintBot(); if (bot.pos.length || live.pos.length || bot.scan) { stopScanner(); startScanner(); }   // positions left on the old market keep being watched
  }
  paintChips(); paintMkt();
  mktBtn.addEventListener('click', () => { const open = sheet.hidden; if (open) { closePop(); fillSheet(); } sheet.hidden = !open; mktBtn.setAttribute('aria-expanded', String(open)); });
  sheet.addEventListener('click', e => { const b = e.target.closest('[data-pair]'); if (b) selectMarket(b.dataset.pair); });
  const tfMenu = open => { const m = tfs.querySelector('.sn-tfmenu'), h = tfs.querySelector('.sn-tfbtn'); if (m) m.hidden = !open; if (h) h.setAttribute('aria-expanded', String(open)); };
  tfs.addEventListener('click', e => { if (e.target.closest('.sn-tfbtn')) { tfMenu(tfs.querySelector('.sn-tfmenu').hidden); return; } if (e.target.closest('[data-tf]')) tfMenu(false); });
  document.addEventListener('click', e => { if (!e.target.closest('#snTfs')) tfMenu(false); });
  tfs.addEventListener('click', e => { const b = e.target.closest('[data-tf]'); if (!b) return; const next = Number(b.dataset.tf); if (next === cur.tf) return; cur.tf = next; save(); paintChips(); load(); if (bot.scan || bot.pos.length || live.pos.length) { stopScanner(); startScanner(); } });
  document.addEventListener('click', e => {
    if (!sheet.hidden && !e.target.closest('#snMktSheet') && !e.target.closest('#snMktBtn')) closeSheet();
    if (typeof pop !== 'undefined' && !pop.hidden && !e.target.closest('#snPop') && !e.target.closest('#snSide')) closePop();
  });
  // a market that was closed may have reopened: look again now and then (only for forex and gold, which have a schedule)
  setInterval(() => { if (mktClosed && !schedClosed(cur.pair) && page.classList.contains('active')) load(); paintMkt(); }, 120000);
  const setZoom = z => { zoom = Math.max(15, Math.min(300, z)); save(); draw(); };
  $('#snZm').addEventListener('click', () => setZoom(zoom * 1.35));
  $('#snZp').addEventListener('click', () => setZoom(zoom / 1.35));
  $('#snNow').addEventListener('click', () => { off = -12; draw(); });
  const paintInd = () => { const b = $('#snInd'); b.textContent = 'Indicator: ' + (ind.on ? 'ON' : 'OFF'); b.classList.toggle('on', ind.on); b.setAttribute('aria-pressed', String(ind.on)); };
  // ---------- indicator accuracy pie: BUY vs SELL signals, and how often each side moved the right way ----------
  let pieKey = '', pieView = 'bot';   // 'bot' = the bot's real wins and losses, 'sig' = BUY vs SELL signal accuracy
  function paintPie(force) {
    const box = $('#snPieBox'); if (!box || box.hidden) return;
    const sw = buildSwing(), R0 = window.ITC_EA_RESULTS ? window.ITC_EA_RESULTS() : { n: 0 }, k = swKey + '|' + cur.pair + '|' + cur.tf + '|' + chartDark() + '|' + pieView + '|' + R0.n + ':' + R0.w; if (!force && k === pieKey) return; pieKey = k;
    const dk = chartDark(), fg = dk ? '#e5e7eb' : '#1f2937', mu = dk ? '#9ca3af' : '#64748b', tfn = (TFS.find(x => x[1] === cur.tf) || ['', 0])[0], BUYC = '#26a69a', SELLC = '#ef5350';
    box.style.background = dk ? '#1e222d' : '#ffffff'; box.style.color = fg; box.style.borderColor = dk ? '#2a2e39' : '#dbe1e9';
    const A = sw && sw.acc ? sw.acc : { buy: { n: 0, w: 0 }, sell: { n: 0, w: 0 } }, bn = A.buy.n, sn = A.sell.n, t = bn + sn;
    const head = '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><b style="font-size:13px">Indicator accuracy</b><button type="button" id="snPieX" aria-label="Close" style="border:0;background:transparent;color:' + mu + ';font-size:16px;cursor:pointer;line-height:1">✕</button></div><div style="color:' + mu + ';margin:2px 0 8px">' + PAIRS[cur.pair].short + ' · ' + tfn + ' timeframe</div>';
    const tabBtn = (v, label) => '<button type="button" data-pv="' + v + '" class="' + (pieView === v ? 'on' : '') + '" style="flex:1;border:1px solid ' + (dk ? '#2a2e39' : '#dbe1e9') + ';background:' + (pieView === v ? '#2962ff' : 'transparent') + ';color:' + (pieView === v ? '#fff' : fg) + ';font:700 11px system-ui;padding:5px 4px;border-radius:8px;cursor:pointer">' + label + '</button>';
    const tabs = '<div style="display:flex;gap:6px;margin:0 0 8px">' + tabBtn('bot', 'Bot results') + tabBtn('sig', 'Signals') + '</div>';
    const wire = () => { box.querySelectorAll('[data-pv]').forEach(b => b.addEventListener('click', () => { pieView = b.dataset.pv; paintPie(true); })); const x2 = $('#snPieX'); if (x2) x2.addEventListener('click', () => { box.hidden = true; $('#snPie').classList.remove('on'); }); };
    const WINC = '#16a34a', LOSSC = '#ef5350';
    const ring = (share, label) => { const R = 24, C = 2 * Math.PI * R; return '<svg viewBox="0 0 100 100" width="104" height="104" role="img" aria-label="' + label + '" style="flex:0 0 auto"><circle cx="50" cy="50" r="' + R + '" fill="none" stroke="' + LOSSC + '" stroke-width="48"/>' + (share > 0 ? '<circle cx="50" cy="50" r="' + R + '" fill="none" stroke="' + WINC + '" stroke-width="48" stroke-dasharray="' + (C * share).toFixed(2) + ' ' + C.toFixed(2) + '" transform="rotate(-90 50 50)"/>' : '') + '</svg>'; };
    const card = (share, pct, what, rows) => '<div style="display:flex;align-items:center;gap:12px">' + ring(share, pct + '% ' + what) + '<div style="min-width:0"><div style="font:900 24px system-ui;line-height:1">' + pct + '%</div><div style="color:' + mu + ';margin-bottom:6px;font-size:11px">' + what + '</div>' + rows + '</div></div>';
    const row = (col, label, value) => '<div><span style="color:' + col + '">\u25CF</span> <b>' + label + '</b> ' + value + '</div>';
    if (pieView === 'bot') {
      const none = { n: 0, w: 0, l: 0, win: 0, loss: 0, last20: { n: 0 } }, all = window.ITC_EA_RESULTS ? window.ITC_EA_RESULTS() : none, mine = window.ITC_EA_RESULTS ? window.ITC_EA_RESULTS(cur.pair) : none;
      const head2 = head.replace(' timeframe</div>', ' \u00B7 the bot\u2019s closed trades</div>');
      if (!all.n) { box.innerHTML = head2 + tabs + '<div style="color:' + mu + '">No closed bot trades yet. Every trade the bot closes is counted here.</div>'; wire(); return; }
      const here = '<div style="margin-top:8px">' + PAIRS[cur.pair].short + ' only: ' + (mine.n ? '<b>' + mine.win + '%</b> of ' + mine.n + ' trades' : 'no trades yet') + '</div>';
      const l20 = all.last20 && all.last20.n >= 5 ? '<div style="margin-top:4px">Last ' + all.last20.n + ' trades: <b>' + all.last20.win + '%</b> won</div>' : '';
      box.innerHTML = head2 + tabs + card(all.w / all.n, all.win, 'of all ' + all.n + ' trades won', row(WINC, 'WON', all.w) + row(LOSSC, 'LOST', all.l)) + here + l20;
      wire(); return;
    }
    if (t < 4) { box.innerHTML = head + tabs + '<div style="color:' + mu + '">Not enough finished signals on this timeframe yet. Scroll the chart back or try another timeframe.</div>'; wire(); return; }
    const hit = A.buy.w + A.sell.w, tot = Math.round(hit / t * 100), tr = A.trend || { n: 0, w: 0 };
    const filt = tr.n >= 4 ? '<div style="margin-top:8px">With the trend only: <b>' + Math.round(tr.w / tr.n * 100) + '%</b> of ' + tr.n + ' signals</div>' : '';
    box.innerHTML = head + tabs + card(hit / t, tot, 'indicator accuracy', row(WINC, 'Right', hit) + row(LOSSC, 'Wrong', t - hit)) + filt + '<div style="color:' + mu + ';font-size:11px;margin-top:6px">Measured on past candles of this chart. Around 50% is no better than a coin toss.</div>';
    wire();
  }
  $('#snPie').addEventListener('click', () => { const box = $('#snPieBox'); box.hidden = !box.hidden; $('#snPie').classList.toggle('on', !box.hidden); pieKey = ''; paintPie(true); });
  setInterval(() => paintPie(false), 1000);
  const paintChartTheme = () => { const w = $('#snCanvas').closest('.sn-wrap'); if (w) { w.classList.toggle('cdark', chartPref === 'dark'); w.classList.toggle('clight', chartPref === 'light'); } const tb = $('#snTheme'); if (tb) { tb.innerHTML = chartDark() ? '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>' : '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>'; tb.setAttribute('aria-label', chartDark() ? 'Switch chart to light' : 'Switch chart to dark'); tb.title = chartDark() ? 'Chart: switch to light' : 'Chart: switch to dark'; } };
  paintChartTheme(); $('#snTheme').addEventListener('click', () => { chartPref = chartDark() ? 'light' : 'dark'; try { localStorage.setItem(LS + '.chartTheme', chartPref); } catch (_) {} paintChartTheme(); draw(); });
  paintInd(); $('#snInd').addEventListener('click', () => { ind.on = !ind.on; try { localStorage.setItem(LS + '.ind', ind.on ? '1' : '0'); } catch (_) {} paintInd(); if (popKind === 'fx') fillPop(); draw(); paintInfo(); });
  // ---------- chart toolbar: drawing tools, chart style, indicators ----------
  const pop = $('#snPop'), hint = $('#snHint'); let popKind = '';
  const setHint = t => { hint.textContent = t || ''; hint.style.display = t ? 'block' : 'none'; };
  const closePop = () => { pop.hidden = true; popKind = ''; };
  const setTool = t => { tool = t; pend = null; dg = null; cv.style.touchAction = t === 'cursor' ? 'pan-y' : 'none'; $('#snBtnDraw').classList.toggle('on', t !== 'cursor'); setHint(t === 'cursor' ? '' : t === 'h' || t === 'v' ? 'Tap the chart to place the line' : t === 'text' ? 'Tap where the note goes' : t === 'pen' ? 'Draw with your finger. Pick Cursor to stop.' : 'Tap the first point, then the second (or drag)'); draw(); };
  const TOOLS = [['cursor', '↖  Cursor / select'], ['pen', '✏️  Pencil'], ['erase', '⌫  Eraser'], ['ray', '↗  Ray'], ['arrow', '➚  Arrow'], ['v', '┃  Vertical line'], ['measure', '📏  Measure'], ['text', 'T  Text note'], ['tl', '╱  Trend line'], ['h', '━  Horizontal line'], ['rect', '▭  Rectangle'], ['fib', '≣  Fib retracement']];
  function fillPop() {
    let h = '';
    if (popKind === 'draw') h = TOOLS.map(t => '<button type="button" data-tool="' + t[0] + '" class="' + (tool === t[0] ? 'on' : '') + '">' + t[1] + '</button>').join('') + '<div class="sn-pens" role="group" aria-label="Pencil colour">' + PENS.map(c => '<button type="button" data-pen="' + c[0] + '" aria-label="' + c[1] + ' pencil" title="' + c[1] + '" style="--pen:' + c[0] + '"' + (penColor === c[0] ? ' class="on"' : '') + '></button>').join('') + '</div><div class="sn-undo"><button type="button" data-act="undo">↶ Undo</button><button type="button" data-act="redo">↷ Redo</button></div>' + (window.ITC_DRAW ? window.ITC_DRAW.list(getDr()) : '');
    else if (popKind === 'style') h = STYLES.map(t => '<button type="button" data-style="' + t[0] + '" class="' + (cstyle === t[0] ? 'on' : '') + '">' + t[1] + '</button>').join('') + Object.keys(PALS).map(k => '<button type="button" data-pal="' + k + '" class="' + (pal === k ? 'on' : '') + '"><span style="color:' + PALS[k][1] + '">●</span><span style="color:' + PALS[k][2] + '">●</span> ' + PALS[k][0] + '</button>').join('');
    else if (popKind === 'fx') h = '<label><input type="checkbox" data-ov="swing"' + (ind.on ? ' checked' : '') + '> Swing signals · BUY / SELL</label><label><input type="checkbox" data-ov="ema20"' + (ov.ema20 ? ' checked' : '') + '> EMA 20 (green)</label><label><input type="checkbox" data-ov="ema50"' + (ov.ema50 ? ' checked' : '') + '> EMA 50 (blue)</label>' + '<div class="snSwk" style="padding:6px 4px 2px;font-size:12px;opacity:.9">Swing speed (faster = earlier, more false signals)</div>' + [['Fast', 1], ['Normal', 1.5], ['Slow', 2]].map(a => '<button type="button" data-swk="' + a[1] + '" class="' + (SWK === a[1] ? 'on' : '') + '">' + a[0] + '</button>').join('');
    const item = (id, name) => { const b = document.getElementById(id), on = b && b.classList.contains('on'); return '<button type="button" data-proxy="' + id + '" class="' + (on ? 'on' : '') + '" aria-pressed="' + !!on + '">' + (on ? '✓ ' : '') + name + '</button>'; };
    if (popKind === 'fx') h += [['snBtnSum', 'Market summary'], ['snBtnE200', 'EMA 200'], ['snBtnDc', 'Donchian channel'], ['snBtnBB', 'Bollinger Bands'], ['snBtnRsi', 'RSI'], ['snBtnMacd', 'MACD'], ['snBtnSt', 'Supertrend'], ['snBtnPv', 'Pivot points'], ['snBtnLv', 'Support / resistance'], ['snBtnHL', 'High / low range']].map(x => item(x[0], x[1])).join('');
    if (popKind === 'draw') h += item('snBtnMag', 'Snap drawings to candle prices') + item('snBtnHide', 'Hide my drawings');
    pop.innerHTML = h;
  }
  const showPop = k => { if (!sheet.hidden) closeSheet(); if (popKind === k && !pop.hidden) { closePop(); return; } popKind = k; fillPop(); pop.hidden = false; };
  $('#snBtnDraw').addEventListener('click', () => showPop('draw'));
  $('#snBtnStyle').addEventListener('click', () => showPop('style'));
  $('#snBtnFx').addEventListener('click', () => showPop('fx'));
  pop.addEventListener('click', e => {
    const px = e.target.closest('[data-proxy]'); if (px) { e.stopPropagation(); const b = document.getElementById(px.dataset.proxy), top = pop.scrollTop; if (b) b.click(); fillPop(); pop.scrollTop = top; return; }
    const t = e.target.closest('[data-tool]'), st = e.target.closest('[data-style]'), ac = e.target.closest('[data-act]'), sk = e.target.closest('[data-swk]');
    const pl = e.target.closest('[data-pal]'); if (pl) { pal = pl.dataset.pal; try { localStorage.setItem(LS + '.pal', pal); } catch (_) {} closePop(); draw(); return; }
    const pc = e.target.closest('[data-pen]'); if (pc) { penColor = pc.dataset.pen; setTool('pen'); closePop(); return; }
    if (sk) { SWK = parseFloat(sk.dataset.swk) || 1.5; try { localStorage.setItem(LS + '.swk', String(SWK)); } catch (_) {} swKey = ''; fillPop(); paintInfo(); draw(); }
    else if (t) { setTool(t.dataset.tool); closePop(); }
    else if (st) { cstyle = st.dataset.style; try { localStorage.setItem(LS + '.style', cstyle); } catch (_) {} closePop(); draw(); }
    else if (ac) {
      const act = ac.dataset.act; getDr();
      if (act === 'undo' || act === 'redo') undoDr(act === 'undo');
      else if (act === 'del' && ac.dataset.id) { drList = drList.filter(d => String(d.id) !== ac.dataset.id); selId = null; saveDr(); closePop(); draw(); }
      else if (act === 'delall' && drList.length && confirm('Delete every drawing on this market?')) { drList = []; saveDr(); closePop(); draw(); }
    }
  });
  pop.addEventListener('change', e => {
    const k = e.target && e.target.dataset && e.target.dataset.ov; if (!k) return;
    if (k === 'swing') { ind.on = e.target.checked; try { localStorage.setItem(LS + '.ind', ind.on ? '1' : '0'); } catch (_) {} paintInd(); paintInfo(); }
    else { ov[k] = e.target.checked; try { localStorage.setItem(LS + '.ov2', JSON.stringify({ ema20: ov.ema20, ema50: ov.ema50 })); } catch (_) {} }
    draw();
  });

  cv.addEventListener('wheel', e => { if (!(e.ctrlKey || e.metaKey)) return; e.preventDefault(); setZoom(zoom * (e.deltaY > 0 ? 1.12 : 0.89)); }, { passive: false });
  {
    const ptr = new Map(); let pan = null, pinch = null, moved = false;
    const local = e => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    cv.addEventListener('pointerdown', e => {
      cv.setPointerCapture(e.pointerId); ptr.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved = false;
      if (ptr.size === 1 && tool !== 'cursor') { const l = local(e); if (l.x < frame.cw && l.y > frame.padT && l.y < frame.H - frame.padB && candles.length) { dg = { p0: pointAt(l), l0: l, moved: false }; if (tool === 'pen') dg.pen = [dg.p0]; if (tool === 'erase') { dg.erase = true; rub(l); } return; } }
      if (ptr.size === 1) pan = { x: e.clientX, off }; else if (ptr.size === 2) { const [a, b] = [...ptr.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, zoom }; pan = null; hover = null; dg = null; }
    });
    cv.addEventListener('pointermove', e => {
      if (!ptr.has(e.pointerId)) { if (e.pointerType === 'mouse') { hover = local(e); draw(); } return; }
      ptr.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (dg && dg.erase && ptr.size === 1) { const l = local(e); rub(l); return; }
      if (dg && dg.pen && ptr.size === 1) { const l = local(e); if (Math.hypot(l.x - dg.l0.x, l.y - dg.l0.y) > 2) { dg.pen.push(pointAt(l)); dg.l0 = l; draw(); } return; }
      if (dg && ptr.size === 1) { const l = local(e); if (Math.hypot(l.x - dg.l0.x, l.y - dg.l0.y) > 6) dg.moved = true; hover = l; if (dg.moved && !pend && !['h', 'v', 'text'].includes(tool)) pend = dg.p0; draw(); return; }
      if (ptr.size >= 2 && pinch) { const [a, b] = [...ptr.values()]; zoom = Math.max(15, Math.min(300, pinch.zoom * pinch.d / (Math.hypot(a.x - b.x, a.y - b.y) || 1))); moved = true; draw(); return; }
      if (pan) { const dx = e.clientX - pan.x; if (Math.abs(dx) > 4) moved = true; if (moved) { hover = null; off = Math.max(-Math.round(zoom * 0.7), Math.min(Math.max(0, candles.length - 10), Math.round(pan.off + dx / geo().bw))); } else hover = local(e); draw(); }
    });
    const up = e => {
      const wasOne = ptr.size === 1; ptr.delete(e.pointerId);
      if (dg) {
        const g = dg; dg = null; const l = local(e), p1 = pointAt(l);
        if (g.erase) { saveDr(); draw(); return; }   // one undo step per rub
        if (g.pen) { addDrawing({ k: 'pen', c: penColor, pts: g.pen }); selId = null; draw(); return; }   // the pencil stays in your hand
        if (tool === 'h') { addDrawing({ k: 'h', p: p1.p }); setTool('cursor'); }
        else if (tool === 'v') { addDrawing({ k: 'v', t: p1.t }); setTool('cursor'); }
        else if (tool === 'text') { const note = (window.prompt('Write your note') || '').trim().slice(0, 60); if (note) addDrawing({ k: 'text', s: note, a: p1 }); setTool('cursor'); }
        else if (g.moved) { addDrawing({ k: tool, a: g.p0, b: p1 }); setTool('cursor'); }
        else if (!pend) { pend = g.p0; setHint('Now tap the second point'); }
        else { addDrawing({ k: tool, a: pend, b: g.p0 }); setTool('cursor'); }
        hover = null; draw(); return;
      }
      if (pinch) save(); if (ptr.size < 2) pinch = null;
      if (ptr.size === 0) { if (!moved && wasOne && e.type === 'pointerup') { const l = local(e), id = tool === 'cursor' && candles.length ? hitDrawing(l) : null; if (id) { selId = id; hover = null; } else { selId = null; hover = hover ? null : l; } } pan = null; draw(); }
    };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', e => { dg = null; up(e); });
    cv.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') { hover = null; draw(); } });
  }
  if (window.ResizeObserver) new ResizeObserver(() => draw()).observe(cv);
  // full screen, save a picture, and the time left on the current candle
  {
    const wrap = cv.closest('.sn-wrap'), side = $('#snSide');
    const btn = (id, label, title, fn) => { const b = document.createElement('button'); b.type = 'button'; b.id = id; b.textContent = label; b.title = title; b.setAttribute('aria-label', title); b.addEventListener('click', fn); side.appendChild(b); return b; };
    const full = on => { wrap.classList.toggle('sn-full', on); document.body.classList.toggle('sn-fulling', on); const b = $('#snBtnFull'); if (b) { b.textContent = on ? '✕' : '⛶'; b.classList.toggle('on', on); } draw(); };
    btn('snBtnShot', '📷', 'Save a picture of the chart', () => { const out = document.createElement('canvas'); out.width = cv.width; out.height = cv.height; const g = out.getContext('2d'); g.fillStyle = chartDark() ? '#131722' : '#ffffff'; g.fillRect(0, 0, out.width, out.height); g.drawImage(cv, 0, 0); const a = document.createElement('a'); a.download = 'ITC-' + cur.pair + '-' + Date.now() + '.png'; a.href = out.toDataURL('image/png'); a.click(); });
    btn('snBtnFull', '⛶', 'Full screen', () => full(!wrap.classList.contains('sn-full')));
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && wrap.classList.contains('sn-full')) full(false); });
    const tfs = $('#snTfs'), row = document.createElement('div'); row.className = 'sn-row2'; tfs.parentNode.insertBefore(row, tfs); row.appendChild(tfs); row.appendChild(side);
    const info = document.createElement('div'); info.className = 'sn-quote'; row.parentNode.insertBefore(info, row);
    const mg = btn('snBtnMag', '🧲', 'Magnet: drawings snap to candle prices', () => { magnet = !magnet; mg.classList.toggle('on', magnet); });
    const hd = btn('snBtnHide', '👁', 'Hide or show my drawings', () => { hideDr = !hideDr; hd.classList.toggle('on', hideDr); hd.textContent = hideDr ? '🙈' : '👁'; draw(); });
    const topRow = wrap.querySelector('.sn-top'); topRow.appendChild(tfs);   // timeframe sits beside the market
    const tool2 = (key, id, label, title) => { const b = btn(id, label, title, () => { xt[key] = !xt[key]; b.classList.toggle('on', !!xt[key]); b.setAttribute('aria-pressed', String(!!xt[key])); try { localStorage.setItem(LS + '.extras', JSON.stringify(xt)); } catch (_) {} draw(); }); b.classList.add('sn-xt'); b.classList.toggle('on', !!xt[key]); b.setAttribute('aria-pressed', String(!!xt[key])); };
    tool2('bb', 'snBtnBB', 'BB', 'Bollinger Bands');
    tool2('rsi', 'snBtnRsi', 'RSI', 'RSI strength line');
    tool2('hl', 'snBtnHL', 'H/L', 'High and low on screen');
    tool2('macd', 'snBtnMacd', 'MACD', 'MACD');
    tool2('st', 'snBtnSt', 'ST', 'Supertrend');
    tool2('pv', 'snBtnPv', 'PV', 'Pivot points');
    const addPos = kind => { const n = candles.length; if (n < 15) return; let atr = 0; for (let i = n - 14; i < n; i++) atr += candles[i].h - candles[i].l; atr /= 14; const e = candles[n - 1].c, dir = kind === 'long' ? 1 : -1, t = candles[Math.max(0, n - 4)].t, N = Math.round(zoom); off = Math.min(off, -Math.round(N * 0.35)); addDrawing({ k: kind, a: { t, p: e }, b: { t: t + cur.tf * Math.round(N * 0.35), p: e + dir * atr * 3 }, s: e - dir * atr * 1.5 }); draw(); };
    btn('snBtnLong', '▲', 'Long (buy) position box', () => addPos('long'));
    btn('snBtnShort', '▼', 'Short (sell) position box', () => addPos('short'));
    btn('snBtnReset', '⟲', 'Back to the latest candles', () => { zoom = 90; off = -12; hover = null; draw(); });
    {   // drag the handles for target, entry, stop and width, or drag inside the box to move all of it
      let grab = null;
      const at = e => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
      const find = l => { if (tool !== 'cursor' || !frame || l.x > frame.cw) return null; const D = getDr();
        for (let i = D.length - 1; i >= 0; i--) { const d = D[i]; if (d.k !== 'long' && d.k !== 'short') continue; const x = FX(d.a.t), x2 = Math.max(FX(d.b.t), x + 60);
          if (Math.abs(l.x - x2) <= 22) { const q = [['tp', d.b.p], ['e', d.a.p], ['s', d.s]].map(v => [v[0], Math.abs(FY(v[1]) - l.y)]).sort((m, n) => m[1] - n[1])[0]; if (q[1] <= 20) return { d, part: q[0] }; }
          const ys = [FY(d.b.p), FY(d.s)]; if (l.x >= x && l.x <= x2 && l.y >= Math.min(...ys) && l.y <= Math.max(...ys)) return { d, part: 'all' }; }
        return null; };
      cv.addEventListener('touchstart', e => { if (e.touches.length === 1 && find(at(e.touches[0]))) e.preventDefault(); }, { passive: false });
      wrap.addEventListener('pointerdown', e => { if (e.target !== cv) return; const l = at(e), h = find(l); if (!h) return; e.stopPropagation(); e.preventDefault(); const d = h.d; grab = { d, part: h.part, x: l.x, y: l.y, a: d.a.t, b: d.b.t, e: d.a.p, tp: d.b.p, s: d.s }; selId = d.id; lockScale = { hi: frame.hi, lo: frame.lo }; try { cv.setPointerCapture(e.pointerId); } catch (_) {} draw(); }, true);
      wrap.addEventListener('pointermove', e => { if (!grab) return; e.stopPropagation(); const l = at(e), d = grab.d, dir = d.k === 'long' ? 1 : -1, gap = (frame.hi - frame.lo) * 0.01,
          dp = -(l.y - grab.y) / (frame.H - frame.padT - frame.padB) * (frame.hi - frame.lo), dt = Math.round((l.x - grab.x) / frame.bw) * cur.tf;
        if (grab.part === 'all') { d.a.t = grab.a + dt; d.b.t = grab.b + dt; d.a.p = grab.e + dp; d.b.p = grab.tp + dp; d.s = grab.s + dp; }
        else { d.b.t = Math.max(d.a.t + cur.tf * 4, grab.b + dt);
          if (grab.part === 'tp') d.b.p = dir > 0 ? Math.max(d.a.p + gap, grab.tp + dp) : Math.min(d.a.p - gap, grab.tp + dp);
          else if (grab.part === 's') d.s = dir > 0 ? Math.min(d.a.p - gap, grab.s + dp) : Math.max(d.a.p + gap, grab.s + dp);
          else d.a.p = Math.max(Math.min(d.b.p, d.s) + gap, Math.min(Math.max(d.b.p, d.s) - gap, grab.e + dp)); }
        draw(); }, true);
      const drop = e => { if (!grab) return; e.stopPropagation(); grab = null; lockScale = null; saveDr(); draw(); };
      wrap.addEventListener('pointerup', drop, true); wrap.addEventListener('pointercancel', drop, true);
    }
    tool2('e200', 'snBtnE200', '200', 'EMA 200');
    tool2('dc', 'snBtnDc', 'DC', 'Donchian channel');
    tool2('sum', 'snBtnSum', 'Σ', 'Market summary');
    btn('snBtnCsv', 'CSV', 'Download these candles as a spreadsheet', () => { if (!candles.length) return; const rows = ['time,open,high,low,close'].concat(candles.map(c => [new Date(c.t * 1000).toISOString(), c.o, c.h, c.l, c.c].join(','))); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([rows.join('\n')], { type: 'text/csv' })); a.download = 'ITC-' + cur.pair + '-candles.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); }).classList.add('sn-xt');
    const lv = btn('snBtnLv', '≡', 'Support and resistance levels', () => { showLevels = !showLevels; lv.classList.toggle('on', showLevels); draw(); });
    const saveAlerts = l => { try { localStorage.setItem(AK(), JSON.stringify(l.slice(-8))); } catch (_) {} };
    const al = btn('snBtnAlert', '🔔', 'Price alert', () => {
      const last = candles[candles.length - 1]; if (!last) return;
      const dec = PAIRS[cur.pair].dec, have = alerts();
      const text = window.prompt('Alert me when ' + PAIRS[cur.pair].short + ' reaches this price.' + (have.length ? ' Active: ' + have.map(a => a.p.toFixed(dec)).join(', ') + '. Type 0 to remove all.' : ''), last.c.toFixed(dec));
      if (text === null) return; const p = Number(text);
      if (p === 0) saveAlerts([]); else if (p > 0) { saveAlerts(have.concat({ p, up: p >= last.c })); try { if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission(); } catch (_) {} }
      draw();
    });
    setInterval(() => {   // alerts are watched for the market on screen, while the app is open
      const last = candles[candles.length - 1]; if (!last) return; const l = alerts(); if (!l.length) return;
      const hit = l.filter(a => (a.up ? last.c >= a.p : last.c <= a.p)); if (!hit.length) return;
      saveAlerts(l.filter(a => !hit.includes(a)));
      hit.forEach(a => { const msg = '🔔 ' + PAIRS[cur.pair].short + ' reached ' + a.p.toFixed(PAIRS[cur.pair].dec); try { window.ITC_APP.showToast(msg); } catch (_) {} try { if ('Notification' in window && Notification.permission === 'granted') new Notification('ITC price alert', { body: msg }); } catch (_) {} try { navigator.vibrate && navigator.vibrate([200, 80, 200]); } catch (_) {} });
      draw();
    }, 1000);
    // lot size: how big a trade can be for the money you are ready to lose at your stop
    const box = document.createElement('div'); box.className = 'sn-lot'; box.hidden = true; wrap.appendChild(box);
    const lc = btn('snBtnLot', '⚖', 'Lot size and risk calculator', () => {
      box.hidden = !box.hidden; lc.classList.toggle('on', !box.hidden); const last = candles[candles.length - 1];
      if (box.hidden || !last) { riskPlan = null; draw(); return; }
      const dec = PAIRS[cur.pair].dec, atr = candles.slice(-14).reduce((a, c) => a + (c.h - c.l), 0) / 14;
      box.innerHTML = '<b>Lot size · ' + PAIRS[cur.pair].short + '</b><label>Money at risk (USD)<input type="number" class="lr" value="10" min="0" step="any"></label><label>Entry price<input type="number" class="le" value="' + last.c.toFixed(dec) + '" step="any"></label><label>Stop price<input type="number" class="ls" value="' + (last.c - atr * 1.5).toFixed(dec) + '" step="any"></label><label>Target = risk ×<input type="number" class="lm" value="2" min="0.5" step="0.5"></label><p class="lo"></p><button type="button" class="lx">Close</button>';
      const calc = () => {
        const v = k => Number(box.querySelector(k).value), risk = v('.lr'), entry = v('.le'), stop = v('.ls'), m = v('.lm'), dist = Math.abs(entry - stop), out = box.querySelector('.lo');
        if (!(risk > 0 && entry > 0 && stop > 0 && dist > 0)) { out.textContent = 'Fill in the risk, entry and stop.'; riskPlan = null; draw(); return; }
        const lot = risk / (dist * PAIRS[cur.pair].size / (PAIRS[cur.pair].jpy ? entry : 1)), buy = stop < entry, target = entry + (buy ? 1 : -1) * dist * m;
        riskPlan = { pair: cur.pair, entry, stop, target };
        out.innerHTML = '<b>' + (lot >= 0.01 ? (Math.floor(lot * 100) / 100).toFixed(2) + ' lot' : 'Below 0.01 lot') + '</b> ' + (buy ? 'BUY' : 'SELL') + ' · lose ' + risk.toFixed(2) + ' at the stop · make ' + (risk * m).toFixed(2) + ' at the target' + (lot < 0.01 ? '<br>The stop is too wide for this risk.' : '') + '<br><small>Estimate: check your broker\u2019s contract size and spread.</small>';
        draw();
      };
      box.querySelectorAll('input').forEach(i => i.addEventListener('input', calc)); calc();
      box.querySelector('.lx').addEventListener('click', () => { box.hidden = true; lc.classList.remove('on'); riskPlan = null; draw(); });
    });
    setInterval(() => {
      const n = candles.length; if (n < 2) { info.textContent = ''; return; }
      const dec = PAIRS[cur.pair].dec, last = candles[n - 1], prev = candles[n - 2].c, d = last.c - prev, col = d >= 0 ? '#16a34a' : '#ef5350';
      const html = '<b>' + last.c.toFixed(dec) + '</b><span style="color:' + col + '">' + (d >= 0 ? '\u25B2 +' : '\u25BC ') + d.toFixed(dec) + ' (' + (d >= 0 ? '+' : '') + (d / prev * 100).toFixed(2) + '%)</span>';
      const day = candles.filter(k => k.t >= last.t - 86400), range = day.length > 1 ? '<small class="sn-day">24h H ' + Math.max(...day.map(k => k.h)).toFixed(dec) + ' · L ' + Math.min(...day.map(k => k.l)).toFixed(dec) + '</small>' : '';
      if (info.dataset.v !== html + range) { info.dataset.v = html + range; info.innerHTML = html + range; }
    }, 500);
    const left = document.createElement('span'); left.className = 'sn-left'; left.setAttribute('aria-label', 'Time left on this candle'); wrap.appendChild(left);
    setInterval(() => {
      const last = candles[candles.length - 1], tfs = $('#snTfs'); if (!last) { left.hidden = true; return; }
      const s2 = Math.max(0, Math.round(last.t + cur.tf - Date.now() / 1000)); left.hidden = s2 > cur.tf || s2 <= 0 || mktClosed || schedClosed(cur.pair);
      const hh = Math.floor(s2 / 3600), mm = Math.floor(s2 % 3600 / 60), ss = s2 % 60, p = v => String(v).padStart(2, '0');
      left.textContent = 'Candle closes in ' + (hh ? hh + ':' : '') + p(mm) + ':' + p(ss); left.textContent = left.textContent.replace('Candle closes in ', '\u23F3 ');
      if (left.parentNode !== info) info.appendChild(left);
    }, 500);
  }

  // connect the first time the tab is opened
  const boot = () => { if (started || !page.classList.contains('active')) { if (started && page.classList.contains('active')) { draw(); paintInfo(); } return; } started = true; connect(); setTimeout(() => { draw(); paintInfo(); }, 50); };
  window.addEventListener('itc:page-shown', boot); boot();
  window.ITC_SNIPER = { analyze: () => A, signals: () => [...sigs.values()] };
  window.ITC_EA_API = { swk: () => SWK, PAIRS, SC, WS_URL, bot, specNow, scInfo: () => scInfo, mapC, tfName: tf => SC.TF_NAME[tf] || '' };
})();
