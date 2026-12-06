// Aria's abilities beyond answering questions: open a page, read the balance, convert USD/KES, list martingale stakes,
// plan a stake from an amount, switch theme and sound. aria.js calls window.ITC_ARIA_SKILLS.handle(text) with English text
// (anything written in another language has already been turned into English by aria-swahili.js). Returns null when it is not a skill request.
(() => {
  'use strict';
  const norm = t => ' ' + String(t || '').toLowerCase().replace(/[\u2019']/g, "'").replace(/,(?=\d{3})/g, '').replace(/[^a-z0-9'.$ ]+/g, ' ').replace(/\s+/g, ' ').trim() + ' ';
  const money = v => (Math.round(v * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const isHow = n => /^ (how|what|why|where|when|which|can i|do i|does|is there|are there) /.test(n);

  // ---------- open a page ----------
  const PAGES = [
    ['botbuilder', 'Bot Builder', ['bot builder', 'builder', 'canvas']], ['freebots', 'Free Bots', ['free bots', 'my bots', 'bot library', 'bots']],
    ['signals', 'the Analysis Tool', ['analysis tool', 'analysis', 'smart analysis', 'digit circles', 'scanner']], ['speedbot', 'SpeedBot', ['speedbot', 'speed bot']],
    ['bulktrader', 'Bulk Trader', ['bulk trader', 'bulk']], ['manualtrader', 'Deriv Trader', ['manual trader', 'deriv trader', 'manual trading', 'manual']],
    ['markethunter', 'Market Hunter', ['market hunter', 'hunter']], ['copytrading', 'Copy Trading', ['copy trading', 'copy']],
    ['sniper', 'ITC EA', ['itc ea', 'the ea', 'ea', 'sniper', 'mt5']], ['riskcalc', 'the Risk Calculator', ['risk calculator', 'calculator']],
    ['dtrader', 'Trading View', ['trading view', 'tradingview', 'charts', 'chart']], ['history', 'History', ['history', 'past trades', 'transactions']],
    ['settings', 'Settings', ['settings']], ['help', 'the Help centre', ['help centre', 'help center', 'help page', 'help']],
    ['dashboard', 'the Dashboard', ['dashboard', 'home page', 'home']], ['__ai', 'the AI', ['itc ai', 'pro ai', 'scan ai', 'the ai', 'ai button']]
  ];
  function navigate(n) {
    if (/^ (how|why|what|when|which) /.test(n) || !/ (open|take me|go to|go back to|show me|launch|bring up|switch to|navigate to|send me to|jump to) /.test(n)) return null;
    let best = null, len = 0;
    for (const [id, label, names] of PAGES) for (const k of names) if (n.includes(' ' + k + ' ') && k.length > len) { best = { id, label }; len = k.length; }
    if (!best) return null;
    return { text: 'Of course! \uD83C\uDF38 Opening ' + best.label + ' for you.', open: best.id };
  }

  // ---------- balance ----------
  function balance(n) {
    if (!/ (balance|how much (money )?do i have|how much is in my account) /.test(n) || / (low|too low|reset|minimum|top up|add) /.test(n)) return null;
    if (!/ (my|what|whats|what's|show|check|tell|read|current|how much) /.test(n) || isHow(n) && !/ (what|how much) /.test(n)) return null;
    const el = document.getElementById('headerBalanceValue'), badge = document.getElementById('headerModeBadge'), w = document.querySelector('.account-balance-widget');
    const txt = el && el.textContent ? el.textContent.trim() : '', shown = w && w.offsetParent !== null;
    if (!txt || !shown) return { text: 'I can only see your balance once you are logged in. \uD83C\uDF37 Log in with Deriv from **Settings** and ask me again.', go: [['settings', 'Open Settings']] };
    const real = badge && badge.classList.contains('real');
    return { text: 'Your balance is **' + txt + '** on your **' + (real ? 'Real' : 'Demo') + '** account. \uD83D\uDC9B Do check that the account selector matches before you run a bot.' };
  }

  // ---------- convert USD <-> KES ----------
  let rate = null, rateAt = 0;
  async function getRate() {
    if (rate && Date.now() - rateAt < 30 * 60 * 1000) return rate;
    try { const r = await fetch('https://open.er-api.com/v6/latest/USD', { cache: 'no-store' }); if (!r.ok) throw 0; const d = await r.json(); const v = Number(d && d.rates && d.rates.KES); if (!(v > 0)) throw 0; rate = v; rateAt = Date.now(); return v; } catch (_) { return null; }
  }
  const CUR = '(usd|us dollars?|dollars?|dollar|bucks|\\$|kes|ksh|kshs|shillings?|shilingi|bob)';
  const curOf = s => /^(kes|ksh|kshs|shillings?|shilingi|bob)$/.test(s) ? 'KES' : 'USD';
  async function convert(n) {
    let m = new RegExp(' \\$?([0-9]+(?:\\.[0-9]+)?) ?' + CUR + '?\\b.*? (?:to|in|into|into) ' + CUR + ' ').exec(n) ;
    let amt, from, to;
    if (m && m[2] !== undefined && m[3]) { amt = Number(m[1]); from = curOf(m[2]); to = curOf(m[3]); }
    else { const a = new RegExp(' \\$?([0-9]+(?:\\.[0-9]+)?) ?' + CUR + ' ').exec(n); if (!a || !/ (convert|conversion|exchange|worth|in kes|in usd|in ksh|in dollars|in shillings|to kes|to usd|to ksh|to dollars|to shillings|how much is|how much are|equal|equals) /.test(n)) return null; amt = Number(a[1]); from = curOf(a[2]); to = / (to|in|into) (kes|ksh|kshs|shillings?|shilingi|bob) /.test(n) ? 'KES' : / (to|in|into) (usd|dollars?|us dollars?) /.test(n) ? 'USD' : (from === 'USD' ? 'KES' : 'USD'); }
    if (!(amt >= 0) || from === to) return null;
    const r = await getRate();
    if (!r) return { text: 'I could not reach the exchange-rate service just now. \uD83C\uDF3C Please try again in a moment, or set the currency selector at the top to **KES** to see your balance converted.' };
    const out = from === 'USD' ? amt * r : amt / r;
    return { text: '**' + (from === 'USD' ? '$' + money(amt) : 'KES ' + money(amt)) + '** is about **' + (to === 'KES' ? 'KES ' + money(out) : '$' + money(out)) + '** at today\'s rate of about KES ' + money(r) + ' per US dollar. \uD83D\uDCB1 The rate moves a little during the day.', next: ['z_currency'] };
  }

  // ---------- martingale ladder ----------
  function ladder(n) {
    if (!/ (martingale|multiplier|multiply|x ?[0-9]|times|ladder|recovery) /.test(n + ' ') && !/ x ?[0-9]/.test(n)) return null;
    if (!/ (loss|losses|lose|lost|stake|stakes|ladder|sequence|calculate|work out|worst case) /.test(n)) return null;
    const nums = n.match(/[0-9]+(?:\.[0-9]+)?/g); if (!nums || nums.length < 2) return null;
    let stake = null, mult = null, losses = null, m;
    if ((m = /stake (?:of |is |= )?\$?([0-9]+(?:\.[0-9]+)?)/.exec(n))) stake = Number(m[1]);
    if ((m = /(?:multiplier|martingale|multiply(?: by)?|x|times) ?(?:of |is |= )?([0-9]+(?:\.[0-9]+)?)/.exec(n)) || (m = /([0-9]+(?:\.[0-9]+)?) ?x /.exec(n))) mult = Number(m[1]);
    if ((m = /([0-9]+) ?(?:losses|loss|lost|lose|times in a row|in a row)/.exec(n)) || (m = /(?:after|for|up to|until|through) ([0-9]+)/.exec(n))) losses = Number(m[1]);
    const rest = nums.map(Number);
    if (stake == null) stake = rest[0];
    if (mult == null) mult = rest.find(v => v !== stake && v >= 1.1 && v <= 10) || rest[1];
    if (losses == null) losses = 5;
    if (!(stake > 0) || !(mult > 1) || !(losses >= 1)) return null;
    losses = Math.min(Math.floor(losses), 10);
    let s = stake, total = 0, rows = ['Start: **$' + money(s) + '**'];
    total = s;
    for (let i = 1; i <= losses; i++) { s *= mult; total += s; rows.push('After loss ' + i + ': **$' + money(s) + '**'); }
    return { text: '\uD83E\uDDEE With a **$' + money(stake) + '** stake and a **x' + mult + '** multiplier, the stakes grow like this:\n' + rows.map(r => '\u2022 ' + r).join('\n') + '\nIf all ' + losses + ' losses happen in a row, you will have put **$' + money(total) + '** at risk in total, and the next stake would be **$' + money(s * mult) + '**. Please make sure your stop loss and your balance can carry that before you press Run. \uD83D\uDC9B', next: ['y_martingale_full', 'z_riskplan'] };
  }

  // ---------- plan a stake from an amount ----------
  function riskPlan(n) {
    if (!/ (plan|split|budget|risk|stake|invest|capital|have|deposit|deposited|put in) /.test(n) || !/ (plan|how much|how should|should i|split|budget|stake|safe|risk) /.test(n)) return null;
    if (/ (martingale|multiplier|losses|loss ladder) /.test(n)) return null;
    const m = /\$ ?([0-9]+(?:\.[0-9]+)?)|([0-9]+(?:\.[0-9]+)?) ?(?:usd|dollars?|bucks|\$)/.exec(n) || /(?:have|risk|budget|capital|deposited|put in|with) ([0-9]+(?:\.[0-9]+)?)/.exec(n);
    if (!m) return null; const amt = Number(m[1] || m[2]); if (!(amt > 0)) return null;
    return { text: '\uD83C\uDF3F If **$' + money(amt) + '** is the most you are willing to risk in total, a calm plan is:\n\u2022 **Stake (5%):** $' + money(amt * 0.05) + '\n\u2022 **Take profit (10%):** $' + money(amt * 0.10) + '\n\u2022 **Stop loss (20%):** $' + money(amt * 0.20) + '\nThat is the same rule the **Risk Calculator** uses. Try it on Demo first, and only risk money you can afford to lose. \uD83D\uDC9B', go: [['riskcalc', 'Open Risk Calculator']], next: ['z_ladder', 'risk'] };
  }

  // ---------- quick switches ----------
  function switches(n) {
    if (isHow(n)) return null;
    const th = /(dark|black|light|white)/.exec(n);
    if (th && / (mode|theme|screen|background|colours?|colors?) /.test(n) && (/ (switch|change|turn|set|use|go|make|put|enable|activate|want|give me|back to|on) /.test(n) || n.trim().split(' ').length <= 3)) {
      const want = /dark|black/.test(th[1]) ? 'dark' : 'light', btn = document.getElementById('themeToggle'), now = window.ITC_THEME ? window.ITC_THEME.get() : document.documentElement.dataset.theme;
      if (!btn) return null;
      if (btn.getAttribute('aria-disabled') === 'true' && want === 'light') return { text: 'This page is always dark, so the light theme will show on the other pages. \uD83C\uDF19' };
      if (now === want) return { text: 'It is already in **' + want + ' mode**. \uD83D\uDE0A' };
      btn.click(); return { text: 'Done! \u2728 Switched to **' + want + ' mode**.' };
    }
    const snd = document.getElementById('soundToggle');
    if (snd) {
      const isOn = snd.getAttribute('aria-pressed') !== 'false';
      if (/ (mute|silence|unmute) | (sound|sounds|audio|volume|noise) (off|down)| (turn|switch|put) (off|on) (the )?(sound|sounds|audio)| (sound|sounds|audio) (on|back)| (stop|disable|enable) (the )?(sound|sounds|audio)/.test(n)) {
        const off = / (mute|silence) | (sound|sounds|audio|volume|noise) (off|down)| off (the )?(sound|sounds|audio)|(stop|disable) (the )?(sound|sounds|audio)/.test(n) && !/ unmute /.test(n);
        if (off === !isOn) return { text: off ? 'The sounds are already off. \uD83D\uDD15' : 'The sounds are already on. \uD83D\uDD14' };
        snd.click(); return { text: off ? 'Okay, the sounds are off. \uD83D\uDD15 Say \u201Csounds on\u201D whenever you want them back.' : 'Lovely, the sounds are back on. \uD83D\uDD14' };
      }
    }
    return null;
  }

  async function handle(text) {
    const n = norm(text);
    return switches(n) || navigate(n) || balance(n) || ladder(n) || riskPlan(n) || await convert(n);
  }
  window.ITC_ARIA_SKILLS = { handle };
})();
