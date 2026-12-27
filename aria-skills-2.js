// Aria v2 skills (v258): she keeps today's tally from real trade results, does stake/payout maths, explains the digit contracts,
// switches Demo/Real and Fast/Slow, and opens a bot by name. Wraps ITC_ARIA_SKILLS.handle so every older skill still works first-come.
(() => {
  'use strict';
  const norm = t => ' ' + String(t || '').toLowerCase().replace(/[\u2019']/g, "'").replace(/,(?=\d{3})/g, '').replace(/[^a-z0-9'.$%+\- ]+/g, ' ').replace(/\s+/g, ' ').trim() + ' ';
  const money = v => (Math.round(v * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const isHow = n => /^ (how|what|why|where|when|which|can i|do i|does|is there|are there) /.test(n);
  const rnd = a => a[Math.floor(Math.random() * a.length)];

  // ---------- today's tally (kept on this phone, per day) ----------
  const KEY = 'itc.aria.tally.v1', day = () => new Date().toISOString().slice(0, 10);
  const load = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); return v && v.day === day() ? v : { day: day(), w: 0, l: 0, p: 0, best: 0, worst: 0, seen: [] }; } catch (_) { return { day: day(), w: 0, l: 0, p: 0, best: 0, worst: 0, seen: [] }; } };
  const save = t => { try { localStorage.setItem(KEY, JSON.stringify(t)); } catch (_) {} };
  window.addEventListener('itc:trade-result', e => {
    const d = e.detail || {}; if (!Number.isFinite(Number(d.profit))) return;
    const t = load(), id = String(d.id || ''); if (id && t.seen.includes(id)) return;   // each contract counts once
    const p = Number(d.profit); if (p > 0) t.w++; else if (p < 0) t.l++; else return;
    t.p = Math.round((t.p + p) * 100) / 100; t.best = Math.max(t.best, p); t.worst = Math.min(t.worst, p);
    if (id) { t.seen.push(id); t.seen = t.seen.slice(-300); } save(t);
  });
  function today(n) {
    if (!/ (today|so far|session|how am i doing|how'?s my day|my results|my profit|my p ?l|am i up|am i down|my wins|my losses|my win rate) /.test(n) && !/ (how|what) .*(did i|am i|have i) .*(win|lose|make|doing|trade)/.test(n)) return null;
    if (/ (bot|scan|market|signal|strategy|digit) /.test(n) && !/ my /.test(n)) return null;
    const t = load(), tot = t.w + t.l;
    if (!tot) return { text: 'Nothing traded on this phone yet today. \uD83C\uDF31 Once your first trade settles I will keep count for you.' };
    const rate = Math.round(t.w / tot * 100), up = t.p >= 0;
    return { text: (up ? '\uD83D\uDCC8 You are **up $' + money(t.p) + '** today.' : '\uD83D\uDCC9 You are **down $' + money(-t.p) + '** today.') + '\n\u2022 **' + tot + '** trades: **' + t.w + '** won, **' + t.l + '** lost (' + rate + '% won)\n\u2022 Best single trade **+$' + money(t.best) + '**, worst **-$' + money(-t.worst) + '**\n' + (up ? 'Nice and steady. \uD83D\uDC9B Protecting a good day is also a win, so think about your take profit.' : 'Easy does it. \uD83C\uDF3F A calm stop loss beats chasing. Nothing here is a promise of what comes next.') };
  }

  // ---------- stake / payout maths ----------
  function stakeMath(n) {
    const st = /(?:stake|start(?:ing)?(?: stake)?|initial|base) (?:of |is |at |= )?\$?([0-9]+(?:\.[0-9]+)?)/.exec(n), mu = /(?:martingale|multiplier|x|times) (?:of |is |at |= )?([0-9]+(?:\.[0-9]+)?)/.exec(n) || /([0-9]+(?:\.[0-9]+)?) ?x /.exec(n);
    const nth = /(\d+)(?:st|nd|rd|th) (?:stake|trade|loss|step)|(?:after|on) (\d+) losses?/.exec(n);
    if (!st || !mu || !nth || !/ (stake|trade|loss|step|martingale) /.test(n)) return null;
    const s = Number(st[1]), m = Number(mu[1]), k = Math.min(30, Number(nth[1] || nth[2])); if (!(s > 0) || !(m > 0) || !(k > 0)) return null;
    let cur = s, sum = 0; for (let i = 1; i <= k; i++) { sum += cur; if (i < k) cur = Math.round(cur * m * 100) / 100; }
    return { text: '\uD83E\uDDEE Starting at **$' + money(s) + '** with a multiplier of **' + m + '**, the **' + k + (k === 1 ? 'st' : k === 2 ? 'nd' : k === 3 ? 'rd' : 'th') + '** stake is **$' + money(cur) + '**. If every trade before it lost, you would have put in **$' + money(sum) + '** in total by then. \uD83C\uDF3F Check that your balance can carry that before you run.' };
  }
  function payout(n) {
    if (!/ (payout|pay out|how much (will|would|do) i (win|get|make)|profit if i win|return) /.test(n)) return null;
    const st = /\$?([0-9]+(?:\.[0-9]+)?) ?(?:usd|dollars?|stake|\$)?/.exec(n.replace(/over|under|even|odd|matches|differs/g, '')); if (!st) return null;
    return { text: 'The payout is set by **Deriv** for each contract, so the exact number is the one shown when you pick the contract (it changes with the barrier and the market). \uD83D\uDCB5 As a rule of thumb: the safer the contract (like **Over 0**), the smaller the payout; the riskier (like **Matches**), the bigger. I do not want to guess a figure for your **$' + money(Number(st[1])) + '** stake. \uD83D\uDC9B' };
  }

  // ---------- digit contracts, in plain words ----------
  const DIG = {
    over: 'Pick a digit; you win if the **last digit** of the price is **higher** than it. Over 0 wins on 1 to 9, so it wins a lot but pays little. Over 8 wins only on 9 and pays more.',
    under: 'The mirror of Over: you win if the last digit is **lower** than your pick. Under 9 wins on 0 to 8 (small payout); Under 1 wins only on 0 (big payout).',
    even: 'You win if the last digit is **0, 2, 4, 6 or 8**. Five digits out of ten, so it is close to a coin flip, and the payout is a little under double.',
    odd: 'You win if the last digit is **1, 3, 5, 7 or 9**. Same idea as Even, other side.',
    matches: 'You win only if the last digit **equals** your pick: one chance in ten, so the payout is large.',
    differs: 'You win if the last digit is **anything but** your pick: nine chances in ten, so the payout is small.'
  };
  function digits(n) {
    if (!/ (explain|what is|what's|what does|meaning of|how does|how do|tell me about|difference between) /.test(n)) return null;
    if (/ (best|good|strong|strongest|top|which|find|scan|market|markets|signal|percent|percentage|chance|volatility|index) /.test(n) || /[0-9]/.test(n)) return null;   // those are for her best-market skill, not an explanation
    const hit = Object.keys(DIG).filter(k => n.includes(' ' + k + ' ') || n.includes(' ' + k + 's '));
    if (!hit.length || / (bot|ai|scan|hunter|builder|speedbot) /.test(n)) return null;
    return { text: '\uD83C\uDFAF ' + hit.slice(0, 3).map(k => '**' + k[0].toUpperCase() + k.slice(1) + '**: ' + DIG[k]).join('\n\n') + '\n\nNo contract is a sure thing; the payout always reflects the chance. \uD83C\uDF3F' };
  }

  // ---------- Demo / Real, Fast / Slow ----------
  function accountAndSpeed(n) {
    if (isHow(n)) return null;
    const sp = /\b(fast|slow)\b/.exec(n);
    if (sp && / (speed|mode|trading|trades|execution|run) /.test(n) && / (switch|change|set|turn|make|put|go|use|want) /.test(n)) {
      const want = sp[1], cur = window.ITC_SPEED ? window.ITC_SPEED() : null, b = document.getElementById('dockSpeed');
      if (!b) return { text: 'The **Fast / Slow** switch lives in the Run bar at the bottom of the Bot Builder, the Analysis Tool and the Trading View. \uD83C\uDF3F Open one of those and ask me again.' };
      if (cur === want) return { text: 'It is already on **' + want.toUpperCase() + '**. \uD83D\uDE0A' };
      b.click(); return { text: 'Done! \u26A1 Speed is now **' + want.toUpperCase() + '**.' + (want === 'fast' ? ' Trades follow each other right after every result.' : ' Each trade waits for a fresh tick first.') };
    }
    const ac = /\b(demo|real)\b/.exec(n);
    if (ac && / (account|mode) /.test(n) && / (switch|change|go|use|move|take me) /.test(n)) {
      return { text: 'To switch to your **' + (ac[1] === 'real' ? 'Real' : 'Demo') + '** account, tap the little **arrow under your balance** at the top and pick it. \uD83D\uDD04 I do not switch money accounts for you on purpose: that one should always be your own tap. \uD83D\uDC9B' };
    }
    return null;
  }

  // ---------- start / open a bot by name ----------
  const BOTS = [['phoenix', 'ITC Phoenix'], ['even odd', 'ITC Even Odd Bot'], ['under shield', 'ITC Under Shield'], ['over shield', 'ITC Over Shield'], ['apex', 'ITC Apex Strike'], ['twin strike', 'ITC Twin Strike'], ['destroyer', 'a Destroyer bot'], ['scanner bot', 'ITC Scanner Bot'], ['entry digit', 'ITC Entry Digit Bot'], ['bulk trader', 'ITC Bulk Trader Bot'], ['recovery', 'a Recovery bot']];
  function botByName(n) {
    if (isHow(n) || !/ (open|find|show|load|get|where is|take me to) /.test(n)) return null;
    const b = BOTS.find(x => n.includes(' ' + x[0] + ' ') || n.includes(' ' + x[0] + 's '));
    if (!b) return null;
    return { text: 'You will find **' + b[1] + '** in **Free Bots**. \uD83E\uDD16 Tap **Load**, check the market, stake, take profit and stop loss, then press **Run**. I will take you there now. \u2728', go: [['freebots', 'Open Free Bots']], open: 'freebots' };
  }

  const prev = window.ITC_ARIA_SKILLS && window.ITC_ARIA_SKILLS.handle;
  async function handle(text) {
    const n = norm(text);
    const mine = today(n) || stakeMath(n) || accountAndSpeed(n) || digits(n) || botByName(n) || payout(n);
    if (mine) return mine;
    return prev ? prev(text) : null;
  }
  window.ITC_ARIA_SKILLS = Object.assign({}, window.ITC_ARIA_SKILLS, { handle, tally: load });
})();
