// Aria's recorded lines (her own voice, from sounds/aria-lines.mp3). They only play while Aria's speaker is ON.
// Played with the Web Audio engine, so the phone shows no music / media notification.
// A recorded line is used as the opener of a reply when the reply begins with exactly those words; the rest of the reply is read by the phone's voice.
(() => {
  'use strict';
  const FILES = ['sounds/aria-lines.mp3', 'sounds/aria-lines-2.mp3'];
  const R = {   // [from, to] in seconds inside the recording
    on: [0, 2.7], back: [25.726, 27.9], page: [28.227, 29.7], bye: [30.045, 33.2]
  };
  const LEADS = [   // the exact words of each recorded line, longest first
    ['I\u2019m sorry, I didn\u2019t quite catch that. Could you say it another way for me?', 13.642, 17.6],
    ['I\u2019d love to get this right for you. Could you tell me a little differently?', 17.986, 21.52],
    ['Is it one of these? Or tell me a bit more in your own words.', 21.934, 25.36],
    ['You\u2019re very welcome!', 3.016, 4.2], ['Anytime!', 4.449, 5.2], ['Happy to help!', 7.616, 8.5],
    ['Good question!', 8.843, 9.7], ['Let me help with that.', 10.007, 10.8], ['Of course!', 11.182, 12.04], ['Here\u2019s the idea.', 12.335, 13.2]
  ];
  const LEADS2 = [   // second recording (file 1)
    ['My pleasure!', 0, 1.09], ['I\u2019m doing well, thanks for asking!', 1.374, 3.18], ['Doing great, thank you!', 3.632, 5.3],
    ['That\u2019s really kind of you, thank you!', 5.732, 8.04], ['Thank you, that made my day!', 8.519, 10.58], ['Take care, and trade safe!', 11.005, 12.58],
    ['Bye for now!', 12.95, 13.68], ['No problem!', 14.116, 14.9], ['All good!', 15.244, 15.84], ['Glad that helped!', 16.205, 17.02],
    ['Great!', 17.472, 18.14], ['Perfect.', 18.545, 19.21], ['On it!', 19.577, 19.93], ['Sure thing.', 20.407, 21.03], ['Happy to explain.', 21.376, 22.43],
    ['Glad you asked.', 22.845, 23.67], ['Good morning!', 24.125, 24.76], ['Good afternoon!', 25.092, 25.86], ['Good evening!', 26.208, 26.86],
    ['How can I help you today?', 27.283, 28.37], ['What can I do for you?', 28.806, 29.77], ['Anything else I can help with?', 30.215, 31.33],
    ['Is there anything else you\u2019d like to know?', 31.881, 33.51], ['Come back any time you have a question.', 33.944, 35.88],
    ['I\u2019m here whenever you need me.', 36.196, 37.77], ['Brain break time!', 38.21, 39.32], ['I want to be sure I understand you, dear.', 39.798, 41.78],
    ['I\u2019m not quite sure yet, but let\u2019s find it together.', 42.248, 44.98], ['Forgive me, I\u2019m not sure I understood.', 45.42, 47.7],
    ['This one is really standing out right now!', 48.139, 50.55], ['Looking good, a standout market!', 50.989, 53.5]
  ];
  const norm = s => String(s).toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/[^a-z' ]/g, ' ').replace(/\s+/g, ' ').trim();
  const TABLE = LEADS.map(([t, a, b]) => ({ w: norm(t).split(' '), a, b, f: 0 })).concat(LEADS2.map(([t, a, b]) => ({ w: norm(t).split(' '), a, b, f: 1 }))).sort((x, y) => y.w.length - x.w.length);   // longest first
  const voiceOn = () => Boolean(window.ITC_VOICE && window.ITC_VOICE.isOn('aria'));
  let ctx = null, bytes = [], bufs = [], srcs = [], gen = 0;
  const ctxGet = () => { try { if (!ctx) { const C = window.AudioContext || window.webkitAudioContext; if (C) ctx = new C(); } if (ctx && ctx.state === 'suspended') ctx.resume(); } catch (_) {} return ctx; };
  const prefetch = f => { f = f || 0; if (!bytes[f]) bytes[f] = fetch(FILES[f]).then(r => r.arrayBuffer()).catch(() => null); return bytes[f]; };
  const prefetchAll = () => FILES.forEach((_, i) => prefetch(i));
  const decode = f => bufs[f] ? Promise.resolve(bufs[f]) : prefetch(f).then(b => new Promise((res, rej) => { const c = ctxGet(); if (!b || !c) return rej(); c.decodeAudioData(b.slice(0), x => res(bufs[f] = x), rej); }));
  function stop() { gen++; srcs.forEach(s => { try { s.onended = null; s.stop(); } catch (_) {} }); srcs = []; }
  // plays one part of the recording; resolves true when it was played, false when it could not be
  function range(a, b, f) {
    f = f || 0;
    if (!voiceOn()) return Promise.resolve(false);
    const my = gen; ctxGet();
    return decode(f).then(x => new Promise(res => {
      if (my !== gen || !voiceOn()) return res(false);
      const s = ctx.createBufferSource(); s.buffer = x; s.connect(ctx.destination); srcs.push(s);
      s.onended = () => { srcs = srcs.filter(q => q !== s); res(true); };
      s.start(0, Math.max(0, a - 0.04), Math.min(x.duration, b) - Math.max(0, a - 0.04));
    })).catch(() => false);
  }
  const say = name => R[name] ? range(R[name][0], R[name][1]) : Promise.resolve(false);
  // if the reply starts with a recorded line, play it and give back the rest of the text for the phone voice
  function lead(text) {
    if (!voiceOn()) return null;
    const toks = String(text).trim().split(/\s+/);
    for (const c of TABLE) {
      let i = 0, k = 0, ok = true;
      while (k < c.w.length && i < toks.length) { const t = norm(toks[i]); if (!t) { i++; continue; } for (const w of t.split(' ')) { if (w === c.w[k]) k++; else { ok = false; break; } } if (!ok) break; i++; }
      if (ok && k === c.w.length) return { rest: toks.slice(i).join(' '), done: range(c.a, c.b, c.f) };
    }
    return null;
  }
  window.ITC_ARIA_CLIPS = { lead, say, stop, prefetch: prefetchAll, ctxGet };
})();
