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
  function pickVoice() {
    if (!can) return null;
    const all = synth.getVoices().filter(v => /^en([-_]|$)/i.test(v.lang) && !MALE.test(v.name));
    if (!all.length) return (voice = null);
    const local = all.filter(v => v.localService), pools = local.length ? [local, all] : [all];   // voices stored on the device first: they always work, even offline
    for (const pool of pools) for (const re of PREF) { const v = pool.find(x => re.test(x.name)); if (v) return (voice = v); }
    return (voice = (local.find(v => /^en[-_](US|GB|KE|AU|ZA|IN)/i.test(v.lang)) || local[0]) || all.find(v => /^en[-_](US|GB|KE|AU|ZA|IN)/i.test(v.lang)) || all[0]);
  }
  if (can) { try { synth.cancel(); } catch (_) {} pickVoice(); try { synth.addEventListener('voiceschanged', pickVoice); } catch (_) { synth.onvoiceschanged = pickVoice; } }

  // ---- turning text into something that sounds right when spoken ----
  const clean = t => String(t == null ? '' : t)
    .replace(/<[^>]+>/g, ' ').replace(/https?:\/\/\S+/g, ' ')
    .replace(/[\p{Extended_Pictographic}\uFE0F\u200d\u2022\u25B6\u275A]/gu, ' ')
    .replace(/[*_`#>~|]/g, '').replace(/&/g, ' and ').replace(/\s*[→\u2192]\s*/g, ' to ').replace(/\s*[·\u00B7]\s*/g, ', ')
    .replace(/\s+\/\s+/g, ', ').replace(/\bITC\b/g, 'I T C').replace(/\bAI\b/g, 'A I').replace(/\bKES\b/g, 'K E S').replace(/\bTP\b/g, 'take profit').replace(/\bSL\b/g, 'stop loss')
    .replace(/\s+/g, ' ').trim();
  function chunks(t) {   // short pieces: long ones get cut off by some browsers
    const out = []; let cur = '';
    (t.match(/[^.!?\n]+[.!?]*\s*/g) || [t]).forEach(s => { if ((cur + s).length > 200 && cur) { out.push(cur.trim()); cur = ''; } cur += s; });
    if (cur.trim()) out.push(cur.trim()); return out.filter(Boolean);
  }
  let lastWarn = 0;
  const warn = m => { if (Date.now() - lastWarn > 15000) { lastWarn = Date.now(); try { window.ITC_APP && window.ITC_APP.showToast && window.ITC_APP.showToast(m); } catch (_) {} } };
  const WHY = { 'not-allowed': 'Your browser blocked the sound. Tap the speaker button again.', 'audio-busy': 'The phone speaker is busy. Close other audio and try again.', 'audio-hardware': 'No audio output found. Check the phone volume or headphones.' };
  function play(parts, useVoice, retry, cb) {
    let started = false, failed = false;
    const fail = code => {
      if (started || failed) return; failed = true;
      if (useVoice && voice && !retry) { try { synth.cancel(); } catch (_) {} setTimeout(() => play(parts, false, true, cb), 150); return; }   // second try: the device default voice
      if (cb) { cb(false); return; }
      if (WHY[code]) warn(WHY[code]); else helpDialog();   // silent engine: walk the person through switching text-to-speech on
    };
    parts.forEach((c, i) => {
      const u = new SpeechSynthesisUtterance(c); u.rate = 1.02; u.pitch = 1.1; u.volume = 1;
      if (useVoice && voice) { u.voice = voice; u.lang = voice.lang; } else u.lang = 'en-US';
      if (i === 0) { u.onstart = () => { started = true; if (cb) cb(true); }; }
      u.onerror = e => { if (e && e.error && !/^(canceled|interrupted)$/.test(e.error)) fail(e.error); };
      try { synth.speak(u); } catch (_) { fail('synthesis-failed'); }
    });
    setTimeout(() => { if (!started) fail(''); }, 2600);
  }
  function speak(text, key) {
    if (!can || (key && !S[key])) return;
    const t = clean(text); if (!t) return;
    if (!voice) pickVoice();
    try { synth.resume(); } catch (_) {}
    play(chunks(t), true, false);
  }
  const stop = () => { if (can) try { synth.cancel(); } catch (_) {} };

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
  // ---- "switch your phone's voice on" helper ----
  // A website cannot change phone settings or install a voice by itself, so this explains it in plain steps and gives one-tap shortcuts.
  const ANDROID = /Android/i.test(navigator.userAgent), IOS = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const SETTINGS_URL = 'intent:#Intent;action=com.android.settings.TTS_SETTINGS;end', STORE_URL = 'https://play.google.com/store/apps/details?id=com.google.android.tts';
  let lastHelp = 0;
  const go = u => { try { location.href = u; } catch (_) {} };
  function helpDialog() {
    if ($('itcVoiceHelp') || Date.now() - lastHelp < 60000) return; lastHelp = Date.now();
    const steps = ANDROID ? '<li>Tap <b>Open voice settings</b> below.</li><li>Choose <b>Speech Services by Google</b> as the preferred engine. If it is not in the list, tap <b>Get the voice engine</b> and install it.</li><li>Tap the gear next to it, then <b>Install voice data</b>, and download <b>English</b>.</li><li>Come back here and tap <b>Test voice</b>.</li>'
      : IOS ? '<li>Make sure the phone is not on silent and the volume is up.</li><li>Open <b>Settings, Accessibility, Spoken Content, Voices</b> and download an English voice.</li><li>Come back here and tap <b>Test voice</b>.</li>'
      : '<li>Check your volume and that this browser may play sound.</li><li>Install an English text-to-speech voice in your system settings.</li><li>Come back here and tap <b>Test voice</b>.</li>';
    const sec = 'style="margin-top:8px;background:#161b1e;color:#f1d99a;border:1px solid #5b4718"';
    const back = document.createElement('div'); back.className = 'itc-pop-back'; back.id = 'itcVoiceHelp'; back.setAttribute('role', 'dialog');
    back.innerHTML = '<div class="itc-pop"><div class="itc-pop-icon">\uD83D\uDD0A</div><h3>Let\u2019s switch the voice on</h3><p>Your phone\u2019s text-to-speech is switched off or has no voice yet. A website cannot change phone settings by itself, but it only takes a minute:</p><ol>' + steps + '</ol>'
      + (ANDROID ? '<button type="button" class="itc-pop-ok" data-v="settings">Open voice settings</button><button type="button" class="itc-pop-ok" ' + sec + ' data-v="store">Get the voice engine</button>' : '')
      + '<button type="button" class="itc-pop-ok"' + (ANDROID ? ' ' + sec : '') + ' data-v="test">Test voice</button><p class="itc-pop-note" id="itcVoiceHelpMsg" aria-live="polite"></p><button type="button" class="itc-pop-ok" ' + sec + ' data-v="close">Close</button></div>';
    const msg = t => { const m = $('itcVoiceHelpMsg'); if (m) m.textContent = t; };
    back.addEventListener('click', e => {
      const b = e.target.closest('[data-v]'), v = b && b.dataset.v;
      if (e.target === back || v === 'close') { back.remove(); return; }
      if (v === 'settings') { (window.ITC_VOICE.go || go)(SETTINGS_URL); setTimeout(() => msg('If nothing opened, go to Settings and search for \u201CText-to-speech output\u201D.'), 1800); }
      else if (v === 'store') { window.open(STORE_URL, '_blank', 'noopener'); }
      else if (v === 'test') { msg('Testing\u2026'); try { synth.cancel(); } catch (_) {} setTimeout(() => play(chunks('Voice test. This is Aria. Your voice is working.'), true, false, ok => { if (ok) { msg('I can speak! Your voice is working.'); setTimeout(() => { const d = $('itcVoiceHelp'); if (d) d.remove(); }, 2500); } else msg('Still silent. Follow the steps above, then tap Test voice again.'); }), 200); }
    });
    document.body.appendChild(back);
  }
  const toast = m => { try { window.ITC_APP && window.ITC_APP.showToast && window.ITC_APP.showToast(m); } catch (_) {} };
  function toggle(key, btn, onWords) {
    S[key] = !S[key]; save(); paintBtn(btn, key);
    if (!S[key]) { stop(); toast('Voice is off'); return; }
    // speaking straight inside the tap is what lets phones play the sound (no cancel first: that can swallow the new speech)
    if (!can) { toast('This browser cannot speak. Try Chrome or Safari.'); return; }
    speak(onWords, key); toast('Voice is on');
    lastHelp = 0; setTimeout(() => { try { if (!synth.getVoices().length) helpDialog(); } catch (_) {} }, 1200);
  }

  // ---- Aria: reads each reply she writes ----
  function initAria() {
    const msgs = $('ariaMsgs'), head = document.querySelector('#ariaPanel .ah'), clear = $('ariaClear'); if (!msgs || !head || $('ariaVoice')) return;
    const btn = document.createElement('button'); btn.id = 'ariaVoice'; btn.type = 'button'; btn.setAttribute('aria-label', 'Aria voice on or off');
    (clear ? clear.before(btn) : head.appendChild(btn)); paintBtn(btn, 'aria');
    btn.addEventListener('click', () => toggle('aria', btn, 'Hi, I am Aria. My voice is on.'));
    const t0 = Date.now(), seen = new WeakSet();
    new MutationObserver(list => list.forEach(r => r.addedNodes.forEach(n => {
      if (n.nodeType !== 1 || !n.classList.contains('am') || !n.classList.contains('bot') || n.classList.contains('typing') || seen.has(n)) return; seen.add(n);
      if (Date.now() - t0 < 1500) return;   // earlier chat restored on load: stay quiet
      const panel = $('ariaPanel'); if (!panel || !panel.classList.contains('open')) return;
      const c = n.cloneNode(true); c.querySelectorAll('button,.ago,.agos,.achips,small,form').forEach(x => x.remove());
      speak(c.textContent, 'aria');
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
    R.start = function (o) {
      const o2 = Object.assign({}, o, { done: why => { try { say(why); } catch (_) {} if (o && o.done) o.done(why); } });
      const res = orig.call(R, o2);
      try {
        if (res && res.ok) {
          const A = window.ITC_DERIV_ACCOUNT, st = A && A.getStatus && A.getStatus(), real = st && st.account && st.account.account_type === 'real';
          speak('Running ' + (o.name || 'your bot') + ' on ' + spokenMarket(o.symbol) + (st && st.account ? (real ? ', real account.' : ', demo account.') : '.'), 'builder');
        } else if (res && res.error) speak(res.error, 'builder');
      } catch (_) {}
      return res;
    };
    const say = why => {
      why = String(why || '');
      speak(/^Take profit/.test(why) ? 'Take profit reached. Bot stopped.' : /^Stop loss/.test(why) ? 'Stop loss reached. Bot stopped.' : /^Stopped by you/.test(why) ? 'Bot stopped.' : /^Consecutive losses/.test(why) ? 'Bot stopped after too many losses in a row.' : why, 'builder');
    };
    const tp = R.togglePause; if (typeof tp === 'function') R.togglePause = function () { const r = tp.apply(R, arguments); speak(r ? 'Bot paused.' : 'Bot resumed.', 'builder'); return r; };
    let lastResult = 0;
    window.addEventListener('itc:trade-result', e => {   // short result calls, never more than one every few seconds so fast bots do not pile up
      const d = e.detail || {}; if (!S.builder || !R.running() || synth.speaking || Date.now() - lastResult < 6000) return; lastResult = Date.now();
      const amt = Math.abs(Number(d.profit) || 0).toFixed(2);
      speak(d.won ? 'Win. Plus ' + amt + '.' : 'Loss. Minus ' + amt + '.', 'builder');
    });
  }

  const css = document.createElement('style');
  css.textContent = '#ariaVoice{margin-left:auto;background:none;border:0;color:#fff;font-size:17px;line-height:1;cursor:pointer;padding:4px 8px;opacity:.9}#ariaVoice.off{opacity:.55}#ariaVoice+#ariaClear{margin-left:0}'
    + '.itc-spk{font-size:17px;line-height:1}.itc-spk.off{opacity:.6}.itc-spk.on{background:rgba(34,211,107,.16);border-color:#22a45d}';
  document.head.appendChild(css);
  const init = () => { initAria(); initBuilder(); document.addEventListener('pointerdown', function once() { document.removeEventListener('pointerdown', once); if (can && (S.aria || S.builder)) { const u = new SpeechSynthesisUtterance('.'); u.volume = 0; try { synth.speak(u); } catch (_) {} } }, { once: true }); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  window.ITC_VOICE = { help: () => { lastHelp = 0; helpDialog(); }, speak, stop, isOn: k => Boolean(S[k]), spokenMarket, voiceName: () => (voice ? voice.name : '') };
})();
