// ITC light theme colour keeper.
// The light theme flips the whole page with a filter (dark values become light). That also bends the colourful things: gold turns brown,
// green and red look burnt. So every element that carries a real colour (a gold button, a green badge, gold or green text...) gets the
// same flip once more, which cancels out and shows it in its original colour. Greys and backgrounds stay flipped. It only runs in the light theme.
(() => {
  'use strict';
  const root = document.documentElement, KEEP = 'itc-keep', LIGHT = 'itc-keep-light';
  const SKIP = new Set(['IMG', 'VIDEO', 'CANVAS', 'IFRAME', 'SCRIPT', 'STYLE', 'NOSCRIPT', 'BR', 'HR', 'INPUT', 'SELECT', 'TEXTAREA', 'svg', 'SVG', 'path', 'use', 'defs', 'g', 'circle', 'rect', 'line', 'polyline', 'polygon', 'text']);
  const parse = s => { const m = /rgba?\(([^)]+)\)/.exec(s || ''); if (!m) return null; const p = m[1].split(/[ ,\/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
  const sat = c => !!c && c.a >= .5 && Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b) >= 70 && Math.max(c.r, c.g, c.b) >= 90;
  const lum = c => .299 * c.r + .587 * c.g + .114 * c.b;
  const isLight = () => false;   // v257: the light theme is a real theme now (itc-design.css), nothing needs re-colouring any more
  let obs = null;

  function decide(el, cs) {   // 'keep' | 'text' | null
    const bg = parse(cs.backgroundColor);
    if (sat(bg)) return 'keep';
    const bi = cs.backgroundImage;
    if (bi && bi !== 'none' && !/conic/.test(bi) && (bi.match(/rgba?\([^)]*\)/g) || []).some(c => sat(parse(c)))) return 'keep';
    if (el.children.length === 0 && el.textContent.trim() && sat(parse(cs.color))) return 'text';
    return null;
  }
  function collect(el, inKeep, out) {   // reads only; the changes are applied afterwards so the page is not recalculated again and again
    if (el.nodeType !== 1 || SKIP.has(el.tagName) || el.matches('.pf-preview, .avatar, .top-avatar, .guest-login-button, .guest-signup-button')) return;
    const cs = getComputedStyle(el); if (cs.display === 'none') return;   // hidden parts are scanned when they are shown
    let child = inKeep || cs.filter !== 'none';
    if (!child) {
      let d = decide(el, cs);
      const clip = (cs.webkitBackgroundClip || cs.backgroundClip) === 'text';   // gold text painted with a gradient
      if (d === 'keep' && clip) d = 'text';
      if (d === 'keep' && el.getElementsByTagName('*').length > 14) d = null;   // big containers keep their flip; only buttons, badges and small pieces keep their colour
      if (d) { const bg = parse(cs.backgroundColor), bi = cs.backgroundImage; out.push({ el, col: parse(cs.color), dim: d === 'text' && (clip || lum(parse(cs.color)) > 150), light: d === 'text' && ((bg && bg.a >= .5 && lum(bg) < 120) || (bi && bi !== 'none')) }); child = true; }
    }
    for (const c of el.children) collect(c, child, out);
  }
  function stripUnder(el) { el.classList.remove(KEEP, LIGHT, 'itc-keep-dim'); el.querySelectorAll('.' + KEEP).forEach(n => n.classList.remove(KEEP, LIGHT, 'itc-keep-dim')); }
  function ancestorKept(el) {
    for (let a = el.parentElement; a && a !== root; a = a.parentElement) { if (a.classList.contains(KEEP)) return true; if (getComputedStyle(a).filter !== 'none') return true; }
    return false;
  }
  function run(el) {
    if (!el.isConnected) return;
    const had = el.classList.contains(KEEP) || !!el.querySelector('.' + KEEP);
    if (had) el.classList.add('itc-measuring');   // only this part, never the whole page (that made the phone lag)
    stripUnder(el); const inKeep = ancestorKept(el), out = []; collect(el, inKeep, out);
    out.forEach(o => { o.el.classList.add(KEEP); if (o.light) o.el.classList.add(LIGHT); if (o.dim) { o.el.classList.add('itc-keep-dim'); if (o.light && o.col) o.el.style.setProperty('--itc-dimc', 'rgb(' + [o.col.r, o.col.g, o.col.b].map(v => Math.round(v * .62)).join(',') + ')'); } });
    if (had) { void el.offsetWidth; el.classList.remove('itc-measuring'); }
  }
  let queue = new Set(), timer = 0;
  function flush() {
    timer = 0; if (!isLight()) { queue.clear(); return; }
    const items = [...queue]; queue.clear();
    items.filter(a => !items.some(b => b !== a && b.contains(a))).forEach(run);   // a parent already covers its children
    if (obs) obs.takeRecords();   // forget the changes made above
  }
  const schedule = () => { if (!timer) timer = requestAnimationFrame(() => setTimeout(flush, 120)); };
  function start() {
    if (!document.body) return;
    queue.add(document.body); schedule();
    if (obs) return;
    obs = new MutationObserver(recs => {
      if (!isLight()) return;
      for (const r of recs) {
        if (r.type === 'attributes') { if (r.target.getAttribute(r.attributeName) !== r.oldValue && r.target.nodeType === 1 && r.target !== document.body) queue.add(r.target); }
        else r.addedNodes.forEach(n => { if (n.nodeType === 1) queue.add(n); });
      }
      if (queue.size) schedule();
    });
    obs.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'style', 'hidden', 'open'], attributeOldValue: true });
  }
  new MutationObserver(() => { if (isLight()) start(); }).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  window.addEventListener('itc:page-shown', () => { if (isLight()) { document.querySelectorAll('.page.active, [id^="page-"]:not([hidden]), .workspace-switch.active').forEach(n => { if (n.offsetParent) queue.add(n); }); schedule(); } });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => { if (isLight()) start(); }); else if (isLight()) start();
  window.ITC_THEME_COLORS = { refresh: () => { if (isLight()) { queue.add(document.body); schedule(); } } };
})();
