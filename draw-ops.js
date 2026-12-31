// Drawing actions shared by the main chart and the split chart: saving with undo / redo, the eraser and the delete list.
// Drawings are kept per market as { id, k: 'pen' | 'h' | 'trend' | 'rect' | 'fib', c, pts | a, b } with points { t: time, p: price }.
(function () {
  'use strict';
  const key = pair => 'itc.sniper.v1.dr.' + pair, undo = {}, redo = {};
  let KEY = key;
  const read = pair => { try { const l = JSON.parse(localStorage.getItem(KEY(pair)) || '[]'); return Array.isArray(l) ? l : []; } catch (_) { return []; } };
  const write = (pair, text) => { try { localStorage.setItem(KEY(pair), text); } catch (_) {} };
  function save(pair, list) {
    const before = JSON.stringify(read(pair)), after = JSON.stringify(list.slice(-60)); if (before === after) return;
    (undo[pair] = undo[pair] || []).push(before); if (undo[pair].length > 40) undo[pair].shift(); redo[pair] = []; write(pair, after);
  }
  function step(pair, back) {
    const from = (back ? undo : redo)[pair], to = back ? redo : undo; if (!from || !from.length) return null;
    (to[pair] = to[pair] || []).push(JSON.stringify(read(pair))); write(pair, from.pop()); return read(pair);
  }
  // rub out only what is under the finger: pencil strokes are cut into pieces, other shapes are removed when touched
  function erase(list, at, project, radius, hit) {
    let out = []; let n = 0;
    const touched = hit ? hit(at) : null;
    list.forEach(d => {
      if (d.k !== 'pen') { if (touched === null || touched === undefined || d.id !== touched) out.push(d); return; }
      const dense = [];
      d.pts.forEach((q, i) => {
        const prev = d.pts[i - 1];
        if (prev) { const a = project(prev), b = project(q), parts = Math.min(40, Math.floor(Math.hypot(b.x - a.x, b.y - a.y) / 5)); for (let j = 1; j < parts; j++) dense.push({ t: prev.t + (q.t - prev.t) * j / parts, p: prev.p + (q.p - prev.p) * j / parts }); }
        dense.push(q);
      });
      if (!dense.some(q => { const s = project(q); return Math.hypot(s.x - at.x, s.y - at.y) < radius; })) { out.push(d); return; }
      let run = [];
      const flush = () => { if (run.length > 1) out.push(Object.assign({}, d, { id: Date.now() + Math.random() + (n++), pts: run })); run = []; };
      dense.forEach(q => { const s = project(q); if (Math.hypot(s.x - at.x, s.y - at.y) < radius) flush(); else run.push(q); });
      flush();
    });
    return out;
  }
  const NAMES = { pen: 'Pencil', h: 'Horizontal line', tl: 'Trend line', ray: 'Ray', arrow: 'Arrow', v: 'Vertical line', measure: 'Measure', text: 'Text note', rect: 'Rectangle', fib: 'Fib retracement' };
  const COLOURS = { '#2962ff': 'blue', '#ef4444': 'red', '#16a34a': 'green', '#f59e0b': 'orange' };
  function list(drawings) {
    if (!drawings.length) return '';
    const seen = {};
    return '<div class="sn-drlist"><b>Delete a drawing</b>' + drawings.map(d => { seen[d.k] = (seen[d.k] || 0) + 1; return '<button type="button" data-act="del" data-id="' + d.id + '">✕  ' + (NAMES[d.k] || 'Drawing') + ' ' + seen[d.k] + (COLOURS[d.c] ? ' (' + COLOURS[d.c] + ')' : '') + '</button>'; }).join('') + '<button type="button" data-act="delall">🗑  Delete all</button></div>';
  }
  window.ITC_DRAW = { read, save, step, erase, list, use: f => { KEY = f || key; } };
})();
