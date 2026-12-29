// Light theme = WHITE. Every gold / cream / brown colour in the app's style sheets is swapped for white, grey or black while the
// light theme is on, and put back exactly as it was for the dark theme.
(function () {
  'use strict';
  const root = document.documentElement, done = new Map();
  const KEEP = /openBotForge|notice-bar|itc-keep|itcSpin|digit-cursor|circle-ai|\.am\.|\.am$|big-digit|dw-now|li\.now::after|dock-switch|knob|-track|blockly|run-board|dbot-|qs-overlay|backdrop|yellow|rank-second-bottom|orange|flag|mode-badge|splash|loader|boot|license|aria|circle-ai|ci-|cai-fab|pro-ai-fab|logo/i;
  const hsl = (r, g, b) => { r /= 255; g /= 255; b /= 255; const M = Math.max(r, g, b), m = Math.min(r, g, b), l = (M + m) / 2, d = M - m; if (!d) return [0, 0, l]; const s = d / (1 - Math.abs(2 * l - 1)); let h = M === r ? ((g - b) / d) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4; return [(h * 60 + 360) % 360, s, l]; };
  function parse(t) {
    if (t[0] === '#') { let h = t.slice(1); if (h.length < 5) h = [...h].map(c => c + c).join(''); return [0, 2, 4].map(i => parseInt(h.substr(i, 2), 16)).concat(h.length === 8 ? parseInt(h.substr(6), 16) / 255 : 1); }
    const n = (t.match(/[\d.]+%?/g) || []).map(x => x.endsWith('%') ? parseFloat(x) / 100 : Number(x)); return [n[0], n[1], n[2], n[3] === undefined ? 1 : n[3]];
  }
  function swap(token, prop) {
    const [r, g, b, a] = parse(token), [h, s, l] = hsl(r, g, b);
    // any near-black surface (black, navy, dark green) also turns white
    if (/^background|^--.*(bg|card|surface|panel)/.test(prop) && l < 0.2 && a > 0.85) return '#ffffff';
    if (!(h >= 20 && h <= 68 && s > 0.1)) return token;
    const out = (hex) => a >= 1 ? hex : 'rgba(' + parse(hex).slice(0, 3).join(',') + ',' + a + ')';
    if (/shadow/.test(prop)) return 'rgba(0,0,0,' + Math.min(a, 0.14) + ')';
    if (/^(color|fill|stroke|caret-color|-webkit-text-fill-color)$|text|ink/.test(prop)) return out('#111418');
    if (/border|outline|line/.test(prop)) return out('#cfd4da');
    if (/^--/.test(prop) && !/bg|card|surface|panel/.test(prop)) return l > 0.8 ? out('#ffffff') : out('#2b3036');
    return out(l > 0.45 && l < 0.75 && s > 0.6 ? '#e9ecef' : '#ffffff');
  }
  const DECL = /([-\w]+)(\s*:\s*)((?:url\((?:"[^"]*"|'[^']*'|[^)]*)\)|"[^"]*"|'[^']*'|[^;"'])+)/g;
  const whiten = css => css.replace(DECL, (all, prop, sep, val) => prop + sep + val.replace(/#[0-9a-fA-F]{3,8}\b|rgba?\([^()]*\)/g, t => swap(t, prop)));
  function walk(rules) {
    for (const rule of rules) {
      if (rule.cssRules && rule.cssRules.length) walk(rule.cssRules);
      if (!rule.style || done.has(rule) || KEEP.test(rule.selectorText || '')) continue;
      const before = rule.style.cssText, after = whiten(before);
      done.set(rule, before);
      if (after !== before) rule.style.cssText = after;
    }
  }
  function apply() {
    if (root.dataset.theme !== 'light') { done.forEach((css, rule) => { rule.style.cssText = css; }); done.clear(); return; }
    for (const sheet of document.styleSheets) { try { walk(sheet.cssRules); } catch (_) {} }
  }
  const fixed = new Set();
  const rgb = c => (c.match(/[\d.]+/g) || [0, 0, 0, 0]).map(Number);
  const lum = c => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  // the colour really behind a piece of text (gradients are averaged)
  function behind(e) {
    for (; e; e = e.parentElement) {
      const c = getComputedStyle(e);
      if (c.backgroundImage.includes('gradient')) {
        const stops = (c.backgroundImage.match(/rgba?\([^)]+\)/g) || []).map(rgb).filter(v => v[3] === undefined || v[3] > 0.5);
        if (stops.length) return [0, 1, 2].map(i => stops.reduce((t, v) => t + v[i], 0) / stops.length);
      } else if (c.backgroundImage !== 'none') return null;
      const v = rgb(c.backgroundColor); if (v[3] === undefined || v[3] > 0.5) return v;
    }
    return [255, 255, 255];
  }
  const ratio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  // faint text on a light surface: keep green/red/blue as a deeper shade of the same colour, everything else becomes near-black
  function deeper(c, y) {
    if (Math.max(c[0], c[1], c[2]) - Math.min(c[0], c[1], c[2]) < 60) return '#1f242a';
    let v = c.slice(0, 3);
    for (let i = 0; i < 12 && ratio(y, lum(v)) < 4.5; i++) v = v.map(x => Math.round(x * 0.85));
    return 'rgb(' + v.join(',') + ')';
  }
  function readable() {
    if (root.dataset.theme !== 'light') { fixed.forEach(e => (e.style.removeProperty('color'), e.style.removeProperty('-webkit-text-fill-color'))); fixed.clear(); return; }
    document.querySelectorAll('body *').forEach(e => {
      if (e.closest('svg, script, style, .blocklySvg, .itc-dwin, #splash, .big-digit') || ![...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) return;
      if (!e.offsetParent && getComputedStyle(e).position !== 'fixed') return;
      if (fixed.has(e)) { (e.style.removeProperty('color'), e.style.removeProperty('-webkit-text-fill-color')); fixed.delete(e); }
      const bg = behind(e); if (!bg) return;
      const cs = getComputedStyle(e), col = rgb(cs.webkitTextFillColor || cs.color), y = lum(bg);
      if (y > 0.55 && ratio(y, lum(col)) < 3.2) { const d = deeper(col, y); e.style.setProperty('color', d, 'important'); e.style.setProperty('-webkit-text-fill-color', d, 'important'); fixed.add(e); }
    });
  }
  let r = 0; const soon = () => { if (!r) r = setTimeout(() => { r = 0; readable(); }, 500); };
  new MutationObserver(soon).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'hidden'] });
  new MutationObserver(soon).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  soon();
  let t = 0; const later = () => { clearTimeout(t); t = setTimeout(apply, 60); };
  new MutationObserver(apply).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  new MutationObserver(list => { if (list.some(m => [...m.addedNodes].some(n => n.nodeName === 'STYLE' || n.nodeName === 'LINK'))) later(); }).observe(root, { childList: true, subtree: true });
  window.addEventListener('load', later); apply(); setTimeout(apply, 1500);
})();
