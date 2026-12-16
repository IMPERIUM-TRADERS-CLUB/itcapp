// ITC Pro AI strategy. Kept in its own file so the Pro AI never shares rules with ITC AI, Market Hunter or the Bot Builder.
// pro-ai.js only draws the panel and places the trades; every decision about WHAT to trade lives here.
//  - A setup qualifies only with a win probability of 71% or more (share of the last 1,000 ticks on the winning side).
//  - Among qualifying markets it prefers one whose Even / Odd split is balanced (about 50 / 50, within 2%), because those alternate, which suits the OEOE / EOEO recovery; if none is balanced it takes the highest percentage.
//  - Over 2 / Under 7: the two most frequent digits (green + blue bars) must sit on the winning side. Even / Odd: the two top bars on that side.
//  - There is NO entry digit: once the best market is found, the Pro AI trades on every tick straight away.
//  - Recovery (martingale) stays on the SAME market. Losses 1 and 2: the SAME trade again (Over 2 stays Over 2). After the third loss in a row: Even / Odd alternating, starting on the side that is leading now. (Older note: patterns, chosen from the market's recent Even/Odd behaviour:
//      EO, OE, EE, OOO, EEE, EEEO, OOOE, OEOE, EOEO. When a recovery trade wins, it goes back to what it was trading (Over 2 / Under 7 / Even / Odd).
(() => {
  'use strict';
  const MIN_SHARE = 71, WINDOW = 1000;
  const SETUP = {
    under: { label: 'Under 7', ct: 'DIGITUNDER', barrier: 7, top: d => d <= 4, win: d => d <= 6 },
    over: { label: 'Over 2', ct: 'DIGITOVER', barrier: 2, top: d => d >= 5, win: d => d >= 3 }
  };
  const getDigitCounts = digits => { const c = new Array(10).fill(0); digits.forEach(d => { if (d >= 0 && d <= 9) c[d]++; }); return c; };
  const is1s = name => /^Volatility \d+ \(1s\) Index$/.test(name || '');
  const marketPref = () => { try { return localStorage.getItem('itc_scan_markets') || '1s-first'; } catch (_) { return '1s-first'; } };
  // what one market qualifies as right now: [{ key: 'over'|'under'|'even'|'odd', share, top }]
  function evaluate(digits) {
    const ranked = getDigitCounts(digits).map((c, d) => ({ d, c })).sort((a, b) => b.c - a.c || a.d - b.d);
    const top = ranked.slice(0, 2).map(x => x.d), n = digits.length || 1, sh = f => digits.filter(f).length / n * 100, ev = sh(d => d % 2 === 0), od = 100 - ev;
    const opts = [];
    if (top.every(SETUP.over.top)) opts.push({ key: 'over', share: sh(SETUP.over.win) });
    if (top.every(SETUP.under.top)) opts.push({ key: 'under', share: sh(SETUP.under.win) });
    // Main trades are Over 2 and Under 7 only; Even / Odd is used only for the alternating recovery after three losses in a row.
    return opts.filter(o => o.share >= MIN_SHARE).map(o => Object.assign(o, { top, balanced: Math.abs(ev - 50) <= 2 }));
  }
  // Recovery pattern from the market's recent Even/Odd behaviour (the last 1,000 digits). E = Even, O = Odd.
  // All of these are valid: EO, OE, EE, OOO, EEE, EEEO, OOOE, OEOE, EOEO.
  //  - flips (alternation 52%+), or balanced with no clear lean (48-52%): follow the flip, starting with the opposite of the last digit: OEOE / EOEO. After a very clear flip it may use the short OE / EO.
  //  - repeats in runs (flip rate 48% or less): start with the last digit's side. Average run of about 3 or more: EEE / OOO; about 2.4-3: EEEO / OOOE (a run of three, then the flip); shorter: EE (after Even) or OOO (after Odd).
  function recoveryPattern(digits) {
    const p = digits.filter(Number.isInteger).map(d => (d % 2 === 0 ? 'E' : 'O'));
    if (p.length < 20) return 'EOEO';
    let flips = 0; for (let i = 1; i < p.length; i++) if (p[i] !== p[i - 1]) flips++;
    const alt = flips / (p.length - 1) * 100, last = p[p.length - 1], other = last === 'E' ? 'O' : 'E', avgRun = p.length / (flips + 1);
    if (alt > 48) return alt >= 60 ? other + last : other + last + other + last;
    if (avgRun >= 3) return last.repeat(3);
    if (avgRun >= 2.4) return last.repeat(3) + other;
    return last === 'E' ? 'EE' : 'OOO';
  }
  // Which side (Even or Odd) is leading RIGHT NOW: the recent ticks decide (last 100), the longer window only breaks a tie.
  function leadingSide(digits) {
    const d = digits.filter(Number.isInteger), ev = a => a.filter(x => x % 2 === 0).length;
    const r = d.slice(-100), re = ev(r), ro = r.length - re;
    if (re !== ro) return re > ro ? 'E' : 'O';
    const le = ev(d); return le >= d.length - le ? 'E' : 'O';
  }
  window.ITC_PRO_STRATEGY = { leadingSide, MIN_SHARE, WINDOW, SETUP, getDigitCounts, is1s, marketPref, evaluate, recoveryPattern };
})();
