// ITC Pro AI strategy. Kept in its own file so the Pro AI never shares rules with ITC AI, Market Hunter or the Bot Builder.
// pro-ai.js only draws the panel and places the trades; every decision about WHAT to trade lives here.
//  - A setup qualifies only with a win probability of 71% or more (share of the last 1,000 ticks on the winning side).
//  - Among qualifying markets it prefers one whose Even / Odd split is balanced (about 50 / 50, within 2%), because those alternate, which suits the OEOE / EOEO recovery; if none is balanced it takes the highest percentage.
//  - Over 2 / Under 7: the two most frequent digits (green + blue bars) must sit on the winning side. Even / Odd: the two top bars on that side.
//  - There is NO entry digit: once the best market is found, the Pro AI trades on every tick straight away.
//  - Recovery (martingale): the FIRST loss goes straight to Even / Odd on the SAME market (the main trade never flips from Over 2 to Under 7). It pauses for a quick look at the last 15 ticks and picks a pattern: EEE / OOO (strong lean), EOO / OEE (lean), or OEOE / EOEO (ticks alternating). It re-checks when a pattern is used up. Switching market is the very last option (see recoveryConfidence). (Older note: patterns, chosen from the market's recent Even/Odd behaviour:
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
  // minShare lets a caller re-check a market it is already locked onto with a lower bar (see stayShare below), so a
  // share hovering right at 71% does not get the market dropped and re-scanned on the very next tick before it can trade.
  function evaluate(digits, minShare) {
    const bar = Number.isFinite(minShare) ? minShare : MIN_SHARE;
    const ranked = getDigitCounts(digits).map((c, d) => ({ d, c })).sort((a, b) => b.c - a.c || a.d - b.d);
    const top = ranked.slice(0, 2).map(x => x.d), n = digits.length || 1, sh = f => digits.filter(f).length / n * 100, ev = sh(d => d % 2 === 0), od = 100 - ev;
    const opts = [];
    if (top.every(SETUP.over.top)) opts.push({ key: 'over', share: sh(SETUP.over.win) });
    if (top.every(SETUP.under.top)) opts.push({ key: 'under', share: sh(SETUP.under.win) });
    // Main trades are Over 2 and Under 7 only; Even / Odd is used only for the alternating recovery after three losses in a row.
    return opts.filter(o => o.share >= bar).map(o => Object.assign(o, { top, balanced: Math.abs(ev - 50) <= 2 }));
  }
  const STAY_SHARE = MIN_SHARE - 5;   // once locked onto a market, only drop it if the share falls meaningfully below the entry bar, not for a one-tick dip right at the edge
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

  // ---- v187 recovery: a quick look at the last 15 ticks (E = Even, O = Odd) ----
  // Strong lean (11 of 15 or more on one side): EEE / OOO. Ticks flipping a lot (9+ flips of 14): OEOE / EOEO, starting with the opposite of the last tick.
  // Otherwise the leading side decides: Odd leading -> EOO, Even leading -> OEE.
  function recoveryPlan(digits) {
    const all = digits.filter(Number.isInteger), eo = a => a.map(d => (d % 2 === 0 ? 'E' : 'O')), w = eo(all.slice(-15)), n = w.length || 1;
    const e = w.filter(x => x === 'E').length, o = w.length - e; let flips = 0; for (let i = 1; i < w.length; i++) if (w[i] !== w[i - 1]) flips++;
    let lead = e === o ? null : (e > o ? 'E' : 'O'); if (!lead) lead = leadingSide(all);
    const other = lead === 'E' ? 'O' : 'E', last = w[w.length - 1] || lead, opp = last === 'E' ? 'O' : 'E';
    let pattern, why;
    if (Math.max(e, o) >= Math.round(n * 0.73)) { pattern = lead.repeat(3); why = 'strong lean'; }
    else if (w.length >= 10 && flips >= Math.round((w.length - 1) * 0.64)) { pattern = opp + last + opp + last; why = 'ticks alternating'; }
    else { pattern = other + lead + lead; why = 'leaning ' + (lead === 'E' ? 'Even' : 'Odd'); }
    return { pattern, lead, e, o, flips, n: w.length, why };
  }
  // Honest estimate of the chance the better side (Even or Odd) wins the next tick: last 15 / 100 / 1,000 ticks blended, capped at 62%.
  function sideProb(digits) {
    const d = digits.filter(Number.isInteger), sh = a => (a.length ? a.filter(x => x % 2 === 0).length / a.length : 0.5);
    const pe = 0.3 * sh(d.slice(-15)) + 0.4 * sh(d.slice(-100)) + 0.3 * sh(d); return Math.min(0.62, Math.max(pe, 1 - pe));
  }
  // How sure a market is to recover: the chance of at least ONE win in the martingale steps the stop loss still pays for.
  function recoveryConfidence(digits, nextStake, remaining, mult, lossRun = 0) {
    let k = 0, cum = 0, st = nextStake; while (k < 10 && cum + st <= remaining + 1e-9) { cum += st; k++; if (lossRun + k < 1) st = Math.round(st * mult * 100) / 100; }   // only the first recovery multiplies; after that the stake stays fixed
    const p = sideProb(digits); return { p, k, conf: k ? 1 - Math.pow(1 - p, k) : 0 };
  }
  window.ITC_PRO_STRATEGY = { recoveryPlan, sideProb, recoveryConfidence, leadingSide, MIN_SHARE, STAY_SHARE, WINDOW, SETUP, getDigitCounts, is1s, marketPref, evaluate, recoveryPattern };
})();
