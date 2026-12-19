// ITC voice: Aria can read her replies aloud, and the Bot Builder announces what the bot is doing (running, paused, stopped, wins and losses).
// Uses the speech engine already built into the phone or browser (no Worker, no cost). One female English voice is picked for both.
// Each place has its own switch (the speaker button in Aria's header, and the speaker button in the Bot Builder canvas menu).
// Both are OFF when the site opens and only speak once the person taps them on. The choice is remembered.
(() => {
  'use strict';
  const LS = 'itc_voice_v2';   // v2: both voices start OFF and only speak after the person taps their switch
  const S = Object.assign({ aria: false, builder: false }, (() => { try { return JSON.parse(localStorage.getItem(LS)) || {}; } catch (_) { return {}; } })());
  const save = () => { try { localStorage.setItem(LS, JSON.stringify(S)); } catch (_) {} };
  const synth = window.speechSynthesis, can = Boolean(synth) && 'SpeechSynthesisUtterance' in window;
  const $ = id => document.getElementById(id);
  let voice = null;

  // ---- a clear female English voice ----
  const MALE = /(?<!fe)male\b|\b(daniel|david|mark|alex|fred|guy|james|george|rishi|thomas|ryan|oliver|arthur|lee|aaron|gordon|bruce)\b/i;
  const PREF = [/google uk english female/i, /microsoft (aria|jenny|sonia|libby|zira)/i, /google us english/i, /samantha|karen|moira|tessa|serena|victoria|fiona|allison|ava\b|susan|hazel|catherine|female/i];
  // Android voices often have no gender in the name, only a code such as en-us-x-tpf-local: these codes are known to be female / male
  const FEM_CODE = /-(tpf|tpc|iob|sfg|gba|gbc|fis|aua|afn|ena)-/i, MALE_CODE = /-(iol|iom|tpd|gbb|gbd|rjs|aub|auc|end)-/i;
  const englishVoices = () => { try { return synth.getVoices().filter(v => /^en([-_]|$)/i.test(v.lang)); } catch (_) { return []; } };
  const rank = v => (MALE.test(v.name) || MALE_CODE.test(v.voiceURI || '') ? 4 : 0) + (FEM_CODE.test(v.voiceURI || '') || PREF.some(re => re.test(v.name)) ? 0 : 2) + (v.localService ? 0 : 1);
  const voiceList = () => englishVoices().sort((a, b) => rank(a) - rank(b) || String(a.voiceURI).localeCompare(String(b.voiceURI)));
  function pickVoice() {
    if (!can) return null;
    const all = voiceList(); if (!all.length) return (voice = null);
    const saved = S.voiceURI && all.find(v => v.voiceURI === S.voiceURI);
    return (voice = saved || all[0]);   // the person's own choice first, otherwise the most female-sounding voice on this device
  }
  // 'next voice': each tap tries the next English voice on the phone and says a sample, so the person can keep the one that sounds right
  function nextVoice() {
    const all = voiceList(); if (!all.length) { toast('No voice found on this phone.'); return; }
    const i = all.findIndex(v => voice && v.voiceURI === voice.voiceURI);
    voice = all[(i + 1) % all.length]; S.voiceURI = voice.voiceURI; save(); try { synth.cancel(); } catch (_) {}
    toast('Voice ' + (((i + 1) % all.length) + 1) + ' of ' + all.length);
    setTimeout(() => play(chunks('Hi, I am Aria. How does this voice sound?'), true, false), 150);
  }
  if (can) { try { synth.cancel(); } catch (_) {} pickVoice(); try { synth.addEventListener('voiceschanged', pickVoice); } catch (_) { synth.onvoiceschanged = pickVoice; } }

  // ---- turning text into something that sounds right when spoken ----
  const clean = t => String(t == null ? '' : t)
    .replace(/<[^>]+>/g, ' ').replace(/https?:\/\/\S+/g, ' ')
    .replace(/[\p{Extended_Pictographic}\uFE0F\u200d\u2022\u25B6\u275A]/gu, ' ')
    .replace(/[*_`#>~|]/g, '').replace(/&/g, ' and ').replace(/\s*[→\u2192]\s*/g, ' to ').replace(/\s*[·\u00B7]\s*/g, ', ')
    .replace(/\s+\/\s+/g, ', ').replace(/\bITC\b/g, 'I T C').replace(/\bAI\b/g, 'A I').replace(/\bKES\b/g, 'K E S').replace(/\bTP\b/g, 'take profit').replace(/\bSL\b/g, 'stop loss')
    .replace(/\(1s\)/gi, ' one second').replace(/([^.!?:;,\n])[ \t]*\n+[ \t]*/g, '$1. ').replace(/\n+/g, ' ')
    .replace(/\s+/g, ' ').trim();
  function chunks(t) {   // short pieces (about 170 characters): long ones get cut off by some phones
    const out = [];
    String(t).split(/(?<=[.!?])\s+/).forEach(sent => {
      sent = sent.trim();
      while (sent.length > 170) { let cut = sent.lastIndexOf(', ', 170); if (cut < 60) cut = sent.lastIndexOf(' ', 170); if (cut < 20) cut = 170; out.push(sent.slice(0, cut + 1).trim()); sent = sent.slice(cut + 1).trim(); }
      if (sent) out.push(sent);
    });
    const merged = []; out.forEach(x => { const last = merged[merged.length - 1]; if (last && (last + ' ' + x).length <= 170) merged[merged.length - 1] = last + ' ' + x; else merged.push(x); });
    return merged;
  }
  let lastWarn = 0;
  const warn = m => { if (Date.now() - lastWarn > 15000) { lastWarn = Date.now(); try { window.ITC_APP && window.ITC_APP.showToast && window.ITC_APP.showToast(m); } catch (_) {} } };
  const WHY = { 'not-allowed': 'Your browser blocked the sound. Tap the speaker button again.', 'audio-busy': 'The phone speaker is busy. Close other audio and try again.', 'audio-hardware': 'No audio output found. Check the phone volume or headphones.' };
  // One piece at a time: the next piece starts when the last one ends. Queuing every piece at once (or letting the browser lose track of one)
  // makes phones skip lines in the middle of a long reply.
  const Q = []; let cur = null, keepRef = null, okEver = false;
  function drain() {
    if (cur || !Q.length) return;
    const item = (cur = Q.shift()); let started = false, ended = false, wd = 0, safety = 0;
    const done = () => { if (cur !== item || ended) return; ended = true; clearTimeout(wd); clearTimeout(safety); cur = null; keepRef = null; setTimeout(drain, 30); };
    const failFirst = code => {
      if (cur !== item || ended) return; ended = true; clearTimeout(wd); clearTimeout(safety); cur = null; keepRef = null;
      if (okEver) { setTimeout(drain, 30); return; }   // the engine works: just skip this piece
      if (item.useVoice && voice && !item.retried) { try { synth.cancel(); } catch (_) {} Q.unshift(Object.assign({}, item, { useVoice: false, retried: true })); setTimeout(drain, 150); return; }   // second try: the device default voice
      Q.length = 0; if (item.cb) item.cb(false); else warn(WHY[code] || 'The speech engine did not start. Check the phone volume and that a text-to-speech voice is installed (Settings > Language > Text-to-speech).');
    };
    const u = keepRef = new SpeechSynthesisUtterance(item.text); u.rate = 1.0; u.pitch = 1.2; u.volume = 1;   // normal speed (the slower setting felt too slow)
    if (item.useVoice && voice) { u.voice = voice; u.lang = voice.lang; } else u.lang = 'en-US';
    u.onstart = () => { started = true; okEver = true; clearTimeout(wd); if (item.cb) item.cb(true); };
    u.onend = done;
    u.onerror = e => { const code = e && e.error; if (/^(canceled|interrupted)$/.test(code || '')) return; if (!started) failFirst(code); else done(); };
    wd = setTimeout(() => { if (!started) failFirst(''); }, 3000);
    safety = setTimeout(done, 5000 + item.text.length * 110);   // if the phone never says a piece has finished, move on
    try { synth.speak(u); } catch (_) { failFirst('synthesis-failed'); }
  }
  function play(parts, useVoice, retry, cb) { parts.forEach((t, i) => Q.push({ text: t, useVoice, cb: i === 0 ? cb : null })); try { synth.resume(); } catch (_) {} drain(); }
  function speak(text, key) {
    if (!can || (key && !S[key])) return;
    const t = clean(text); if (!t) return;
    if (!voice) pickVoice();
    play(chunks(t), true, false);
  }
  const stop = () => { Q.length = 0; cur = null; keepRef = null; try { window.ITC_ARIA_CLIPS && window.ITC_ARIA_CLIPS.stop(); } catch (_) {} if (can) try { synth.cancel(); } catch (_) {} };

  // ---- market names read the way a person says them ----
  function spokenMarket(sym) {
    sym = String(sym || '');
    let m;
    if ((m = sym.match(/^1HZ(\d+)V$/))) return 'Volatility ' + m[1] + ', one second index';
    if ((m = sym.match(/^R_(\d+)$/))) return 'Volatility ' + m[1] + ' index';
    if ((m = sym.match(/^JD(\d+)$/))) return 'Jump ' + m[1] + ' index';
    if ((m = sym.match(/^(BOOM|CRASH)(\d+)/))) return m[1].charAt(0) + m[1].slice(1).toLowerCase() + ' ' + m[2] + ' index';
    if (/^stpRNG/i.test(sym)) return 'Step index';
    return sym ? sym.replace(/_/g, ' ') : 'the selected market';
  }

  // ---- switch buttons ----
  const icon = on => on ? '\uD83D\uDD0A' : '\uD83D\uDD07';
  function paintBtn(btn, key) { if (!btn) return; btn.textContent = icon(S[key]); btn.setAttribute('aria-pressed', String(Boolean(S[key]))); btn.title = (S[key] ? 'Voice on' : 'Voice off') + ' (tap to switch)'; btn.classList.toggle('off', !S[key]); btn.classList.toggle('on', Boolean(S[key])); }
  const toast = m => { try { window.ITC_APP && window.ITC_APP.showToast && window.ITC_APP.showToast(m); } catch (_) {} };
  function toggle(key, btn, onWords) {
    S[key] = !S[key]; save(); paintBtn(btn, key);
    { const ev = { key, on: S[key], handled: false }; try { window.dispatchEvent(new CustomEvent('itc:voice', { detail: ev })); } catch (_) {} if (ev.handled) { if (!S[key]) stop(); toast(S[key] ? 'Voice is on' : 'Voice is off'); return; } }   // Aria's welcome plays her recording instead of reading a line
    if (!S[key]) { stop(); toast('Voice is off'); return; }
    // speaking straight inside the tap is what lets phones play the sound (no cancel first: that can swallow the new speech)
    if (!can) { toast('This browser cannot speak. Try Chrome or Safari.'); return; }
    if (key === 'aria' && window.ITC_ARIA_CLIPS) { toast('Voice is on'); window.ITC_ARIA_CLIPS.say('on').then(ok => { if (!ok) speak(onWords, key); }); return; }
    speak(onWords, key); toast('Voice is on');
    setTimeout(() => { try { if (!synth.getVoices().length) toast('No voice found on this phone. Install a text-to-speech voice in Settings.'); } catch (_) {} }, 1200);
  }

  // ---- Aria: reads each reply she writes ----
  function initAria() {
    const msgs = $('ariaMsgs'), head = document.querySelector('#ariaPanel .ah'), clear = $('ariaClear'); if (!msgs || !head || $('ariaVoice')) return;
    const btn = document.createElement('button'); btn.id = 'ariaVoice'; btn.type = 'button'; btn.setAttribute('aria-label', 'Aria voice on or off');
    (clear ? clear.before(btn) : head.appendChild(btn)); paintBtn(btn, 'aria');
    btn.addEventListener('click', () => { toggle('aria', btn, 'Hi, I am Aria. My voice is on.'); });
    const t0 = Date.now(), seen = new WeakSet();
    new MutationObserver(list => list.forEach(r => r.addedNodes.forEach(n => {
      if (n.nodeType !== 1 || !n.classList.contains('am') || !n.classList.contains('bot') || n.classList.contains('typing') || seen.has(n)) return; seen.add(n);
      if (Date.now() - t0 < 1500) return;   // earlier chat restored on load: stay quiet
      if (n.dataset && n.dataset.welcome) return;   // the welcome has its own recorded voice
      const panel = $('ariaPanel'); if (!panel || !panel.classList.contains('open')) return;
      const c = n.cloneNode(true); c.querySelectorAll('button,.ago,.agos,.achips,small,form').forEach(x => x.remove());
      c.querySelectorAll('br').forEach(x => x.replaceWith('\n')); c.querySelectorAll('p,li,div,h1,h2,h3,tr').forEach(x => x.append('\n'));   // keep line breaks so every line is read
      { const txt = c.textContent, K = window.ITC_ARIA_CLIPS, ld = K && K.lead(txt);   // a recorded line of her own voice opens the reply, the phone voice reads the rest
        if (ld) ld.done.then(ok => { if (S.aria) speak(ok ? ld.rest : txt, 'aria'); }); else speak(txt, 'aria'); }
    }))).observe(msgs, { childList: true });
    ['ariaClose', 'ariaClear'].forEach(id => { const b = $(id); if (b) b.addEventListener('click', stop); });
    const form = $('ariaForm'); if (form) form.addEventListener('submit', stop);
    const chips = $('ariaChips'); if (chips) chips.addEventListener('click', stop);
  }

  // ---- Bot Builder: announces run, pause, stop and results ----
  function initBuilder() {
    const bar = document.querySelector('.dbot-tools');
    if (bar && !$('builderVoice')) {   // the small speaker button in the canvas side menu
      const btn = document.createElement('button'); btn.id = 'builderVoice'; btn.type = 'button'; btn.className = 'dbot-tool itc-spk'; btn.setAttribute('aria-label', 'Bot Builder voice on or off');
      paintBtn(btn, 'builder');
      const anchor = $('dbotSpeed'); (anchor ? anchor.after(btn) : bar.appendChild(btn)); paintBtn(btn, 'builder');
      btn.addEventListener('click', () => toggle('builder', btn, 'Bot Builder voice is on.'));
    }
    const R = window.ITC_RUNNER; if (!R || R.__voice) return; R.__voice = true;
    const orig = R.start;
    const money = () => { const A = window.ITC_DERIV_ACCOUNT, st = A && A.getStatus && A.getStatus(), c = st && st.account && st.account.currency; return !c || c === 'USD' ? 'dollars' : c; };
    const totalText = p => (Math.abs(p) < 0.005 ? 'Break even.' : 'Total ' + (p > 0 ? 'profit ' : 'loss ') + Math.abs(p).toFixed(2) + ' ' + money() + '.');
    R.start = function (o) {
      const tot = { profit: 0, n: 0 }; let spokeFinal = false, lastCall = 0, market = spokenMarket(o.symbol);
      const o2 = Object.assign({}, o, {
        log: (m, lvl) => {
          try {
            m = String(m || '');
            let g;
            if (lvl === 'STOPPED') {   // "Take profit reached · 12 runs · P/L 3.45": say why it stopped and the final total
              g = m.match(/^(.*?) · (\d+) runs · P\/L (-?[\d.]+)$/);
              if (g) { spokeFinal = true; const p = Number(g[3]), n = Number(g[2]); stop(); setTimeout(() => speak(g[1] + '. Bot stopped on ' + market + '. ' + (n ? n + (n === 1 ? ' trade. ' : ' trades. ') + totalText(p) : 'No trades were made.'), 'builder'), 300); }
            } else if ((g = m.match(/^(WIN|LOSS) (-?[\d.]+) · ([^·]+) ·/))) {   // a finished trade: market, result and the running total
              const win = g[1] === 'WIN', amt = Math.abs(Number(g[2]) || 0); tot.profit += win ? amt : -amt; tot.n++; market = g[3].trim();
              if (S.builder && !cur && !Q.length && Date.now() - lastCall > 8000) { lastCall = Date.now(); speak(market + '. ' + (win ? 'Win ' : 'Loss ') + amt.toFixed(2) + '. ' + totalText(tot.profit), 'builder'); }
            }
          } catch (_) {}
          if (o.log) o.log(m, lvl);
        },
        onResult: (r, st) => { try { if (st && Number.isFinite(st.profit)) { tot.profit = st.profit; tot.n = st.n; } } catch (_) {} if (o.onResult) o.onResult(r, st); },
        done: why => { try { if (!spokeFinal) say(why); } catch (_) {} if (o && o.done) o.done(why); }
      });
      const res = orig.call(R, o2);
      try {
        if (res && res.ok) {
          const A = window.ITC_DERIV_ACCOUNT, st = A && A.getStatus && A.getStatus(), real = st && st.account && st.account.account_type === 'real';
          speak('Running ' + (o.name || 'your bot') + ' on ' + market + (st && st.account ? (real ? ', real account.' : ', demo account.') : '.'), 'builder');
        } else if (res && res.error) speak(res.error, 'builder');
      } catch (_) {}
      return res;
    };
    const say = why => {
      why = String(why || '');
      speak(/^Take profit/.test(why) ? 'Take profit reached. Bot stopped.' : /^Stop loss/.test(why) ? 'Stop loss reached. Bot stopped.' : /^Stopped by you/.test(why) ? 'Bot stopped.' : /^Consecutive losses/.test(why) ? 'Bot stopped after too many losses in a row.' : why, 'builder');
    };
    const tp = R.togglePause; if (typeof tp === 'function') R.togglePause = function () { const r = tp.apply(R, arguments); speak(r ? 'Bot paused.' : 'Bot resumed.', 'builder'); return r; };
  }

  const css = document.createElement('style');
  css.textContent = '#ariaVoiceNext{margin-left:auto;background:none;border:0;font-size:16px;line-height:1;cursor:pointer;padding:4px 6px}#ariaVoiceNext+#ariaVoice{margin-left:0}#ariaVoice{margin-left:auto;background:none;border:0;color:#fff;font-size:17px;line-height:1;cursor:pointer;padding:4px 8px;opacity:.9}#ariaVoice.off{opacity:.55}#ariaVoice+#ariaClear{margin-left:0}'
    + '.itc-spk{font-size:17px;line-height:1}.itc-spk.off{opacity:.6}.itc-spk.on{background:rgba(34,211,107,.16);border-color:#22a45d}';
  document.head.appendChild(css);
  const init = () => { initAria(); initBuilder(); document.addEventListener('pointerdown', function once() { document.removeEventListener('pointerdown', once); if (can && (S.aria || S.builder)) { const u = new SpeechSynthesisUtterance('.'); u.volume = 0; try { synth.speak(u); } catch (_) {} } }, { once: true }); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  window.ITC_VOICE = { speak, stop, isOn: k => Boolean(S[k]), spokenMarket, voiceName: () => (voice ? voice.name : '') };
})();
