// Small digit circles (0-9) with a market picker at the top of Bot Builder.
(function () {
  const page = document.getElementById('page-botbuilder'); if (!page) return;
  const box = document.createElement('div'); box.className = 'bb-digits';
  box.innerHTML = '<div class="bb-top"><select aria-label="Market for the digit circles"></select><output class="bb-now" aria-label="Current digit">–</output></div><ol>' + '<li><b><i></i><small></small></b></li>'.repeat(10) + '</ol><div class="bb-track"><span hidden></span></div>';
  page.prepend(box);
  const sel = box.querySelector('select'), items = [...box.querySelectorAll('li')];
  items.forEach((li, d) => { li.querySelector('i').textContent = d; });
  const tile = box.querySelector('.bb-now');
  const cursor = box.querySelector('.bb-track span');
  const main = () => document.getElementById('analysisMarketSelect');
  sel.addEventListener('change', () => { if (window.ITC_SHOW) window.ITC_SHOW(sel.value); paint(); });
  function paint() {
    const m = main(), md = window.ITC_MARKET_DATA;
    if (!page.classList.contains('active') || !m || !md) return;
    if (sel.options.length !== m.options.length) sel.innerHTML = m.innerHTML;
    sel.value = m.value;
    const n = Number(document.getElementById('analysisTickWindow')?.value) || 1000;
    const ticks = md.getTicks(m.value, n), colors = md.digitColors ? md.digitColors(m.value) : [];
    const counts = Array(10).fill(0); ticks.forEach(t => counts[t.digit]++);
    const now = ticks.length ? ticks[ticks.length - 1].digit : -1;
    items.forEach((li, d) => {
      const cls = (colors[d] || '') + (d === now ? ' now' : '');
      if (li.className !== cls) li.className = cls;
      li.querySelector('small').textContent = ticks.length ? (counts[d] / ticks.length * 100).toFixed(1) + '%' : '';
    });
    tile.textContent = now < 0 ? '–' : now;
    cursor.hidden = now < 0;
    if (now >= 0) cursor.style.transform = 'translateX(' + (items[now].offsetLeft - items[0].offsetLeft + items[now].offsetWidth / 2 - 7) + 'px)';
  }
  setInterval(paint, 200);
  setTimeout(() => window.dispatchEvent(new Event('resize')), 500);
})();
