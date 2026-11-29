// ITC Version 6.3 OAuth code-exchange bridge for Cloudflare Workers.
// Configure DERIV_CLIENT_ID and REDIRECT_URI as Worker variables.
// Deriv's Authorization Code + PKCE exchange uses the public client ID and does
// not require a client secret.
const json = (data, status, headers) => new Response(JSON.stringify(data), { status, headers });


// ===================== ITC auto signal scanner (runs on a schedule, even when nobody has the site open) =====================
// ITC signal engine — shared rules for the website scanner and the Cloudflare Worker.
(function (root) {
  'use strict';
  const MARKETS = [['Volatility 10 Index','R_10'],['Volatility 25 Index','R_25'],['Volatility 50 Index','R_50'],['Volatility 75 Index','R_75'],['Volatility 100 Index','R_100'],['Volatility 10 (1s) Index','1HZ10V'],['Volatility 15 (1s) Index','1HZ15V'],['Volatility 25 (1s) Index','1HZ25V'],['Volatility 30 (1s) Index','1HZ30V'],['Volatility 50 (1s) Index','1HZ50V'],['Volatility 75 (1s) Index','1HZ75V'],['Volatility 90 (1s) Index','1HZ90V'],['Volatility 100 (1s) Index','1HZ100V'],['Jump 10 Index','JD10'],['Jump 25 Index','JD25'],['Jump 50 Index','JD50'],['Jump 75 Index','JD75'],['Jump 100 Index','JD100']];
  const lastDigit = (price, pip) => Number(Number(price).toFixed(Math.max(0, Math.min(8, Number(pip) || 2))).replace('.', '').replace('-', '').slice(-1));
  // Colour ranks with ties: every digit sharing the highest count is green, the next distinct count is blue,
  // the lowest count is red and the next-lowest distinct count is orange.
  function rankDigits(counts) {
    const sorted = [...counts].sort((a, b) => b - a), top = sorted[0], bottom = sorted[sorted.length - 1];
    const second = sorted.find(v => v < top), secondBottom = [...sorted].reverse().find(v => v > bottom);
    return counts.map(c => c === top ? 'green' : (second !== undefined && c === second ? 'blue' : (c === bottom && bottom !== top ? 'red' : (secondBottom !== undefined && c === secondBottom ? 'orange' : ''))));
  }
  // opts: { eoMin: 60 (% dominance for Even/Odd), maxPct: 10 (each losing digit must be below this %) }
  function analyse(digits, opts) {
    const o = Object.assign({ eoMin: 60, maxPct: 10 }, opts || {});
    const n = digits.length, counts = Array(10).fill(0);
    digits.forEach(d => { counts[d]++; });
    const pct = counts.map(c => n ? c / n * 100 : 0), flags = rankDigits(counts), signals = [];
    if (!n) return { n, counts, pct, flags, signals };
    const evenPct = [0, 2, 4, 6, 8].reduce((s, d) => s + pct[d], 0), oddPct = 100 - evenPct;
    if (evenPct >= o.eoMin) signals.push({ type: 'EVEN', winPct: evenPct, score: evenPct, reason: 'Even is ' + evenPct.toFixed(1) + '% of the last ' + n + ' ticks (needs ' + o.eoMin + '%+).' });
    if (oddPct >= o.eoMin) signals.push({ type: 'ODD', winPct: oddPct, score: oddPct, reason: 'Odd is ' + oddPct.toFixed(1) + '% of the last ' + n + ' ticks (needs ' + o.eoMin + '%+).' });
    const clean = set => set.every(d => pct[d] < o.maxPct && flags[d] !== 'green' && flags[d] !== 'blue');
    const describe = set => set.map(d => d + ' = ' + pct[d].toFixed(1) + '%').join(', ');
    for (const b of [3, 2, 1]) { // Over b loses on digits 0..b
      const set = Array.from({ length: b + 1 }, (_, i) => i);
      if (clean(set)) { signals.push({ type: 'OVER', barrier: b, winPct: 100 - set.reduce((a, d) => a + pct[d], 0), loseMax: Math.max(...set.map(d => pct[d])), score: o.maxPct - Math.max(...set.map(d => pct[d])), reason: 'Losing digits (' + describe(set) + ') are all under ' + o.maxPct + '% and none is a top-2 digit.' }); break; }
    }
    for (const b of [6, 7, 8]) { // Under b loses on digits b..9
      const set = Array.from({ length: 10 - b }, (_, i) => b + i);
      if (clean(set)) { signals.push({ type: 'UNDER', barrier: b, winPct: 100 - set.reduce((a, d) => a + pct[d], 0), loseMax: Math.max(...set.map(d => pct[d])), score: o.maxPct - Math.max(...set.map(d => pct[d])), reason: 'Losing digits (' + describe(set) + ') are all under ' + o.maxPct + '% and none is a top-2 digit.' }); break; }
    }
    signals.forEach(sg => { sg.n = n; const base = sg.type === 'OVER' ? (9 - sg.barrier) * 10 : sg.type === 'UNDER' ? sg.barrier * 10 : 50; sg.edge = sg.winPct - base; });   // edge = how far above the normal share of that contract
    return { n, counts, pct, flags, signals };
  }
  const label = s => s.type + (s.barrier !== undefined ? ' ' + s.barrier : '');
  const purchaseCode = s => ({ EVEN: 'DIGITEVEN', ODD: 'DIGITODD', OVER: 'DIGITOVER', UNDER: 'DIGITUNDER' })[s.type];
  const VALID_MIN = 10;
  const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const nice = s => s.type === 'EVEN' ? 'Even' : s.type === 'ODD' ? 'Odd' : s.type === 'OVER' ? 'Over ' + s.barrier : 'Under ' + s.barrier;
  const dot = s => s.type === 'OVER' ? '🟢' : s.type === 'UNDER' ? '🔴' : s.type === 'EVEN' ? '🔵' : '🟣';
  // The "load" link: the website reads these parameters and opens a screen where the person sets stake, take profit and stop loss.
  function link(sig, siteUrl, ts) {
    const base = String(siteUrl || '').split('#')[0].split('?')[0];
    return base + '?signal=' + sig.type + (sig.barrier !== undefined ? '&barrier=' + sig.barrier : '') + '&market=' + encodeURIComponent(sig.symbol) + '&ts=' + (ts || Date.now());
  }
  // What the audience sees. Every number is something that really happened in the scanned ticks (not a promise).
  const pctText = sig => Number(sig.winPct !== undefined ? sig.winPct : sig.score).toFixed(0) + '%';
  const ticksText = sig => 'last ' + (sig.n || 1000) + ' ticks';
  function messageHtml(sig) {   // what the Telegram channel shows (HTML)
    return '🚀 <b>ITC AI SIGNAL</b> 🚀\n━━━━━━━━━━━━━━━━━━\n\n'
      + dot(sig) + ' <b>' + esc(nice(sig)) + '</b>\n📍 <b>Market:</b> ' + esc(sig.market) + '\n\n'
      + '🔥 <b>Strength:</b> ' + pctText(sig) + ' <i>(' + ticksText(sig) + ')</i>\n⏱ <b>Timeframe:</b> ' + VALID_MIN + ' minutes\n\n'
      + '🛡 <b>Risk checklist</b>\n<i>Set stake, take profit, stop loss and martingale before running.</i>';
  }
  function message(sig, siteUrl) {   // plain text with the link (works everywhere, also as the fallback)
    return '🚀 ITC AI SIGNAL 🚀\n━━━━━━━━━━━━━━━━━━\n\n' + dot(sig) + ' ' + nice(sig) + '\n📍 Market: ' + sig.market + '\n\n'
      + '🔥 Strength: ' + pctText(sig) + ' (' + ticksText(sig) + ')\n⏱ Timeframe: ' + VALID_MIN + ' minutes\n\n'
      + '🛡 Risk checklist\nSet stake, take profit, stop loss and martingale before running.\n\n📲 Load the signal in ITC:\n' + link(sig, siteUrl);
  }
  root.ITC_SIGNAL_ENGINE = { MARKETS, lastDigit, rankDigits, analyse, label, purchaseCode, message, messageHtml, link, VALID_MIN };
})(typeof window !== 'undefined' ? window : globalThis);

async function fetchHistories(env, count) {
  const E = globalThis.ITC_SIGNAL_ENGINE;
  const resp = await fetch('https://api.derivws.com/trading/v1/options/ws/public', { headers: { Upgrade: 'websocket' } });
  const sock = resp.webSocket;
  if (!sock) throw new Error('Deriv WebSocket upgrade failed');
  sock.accept();
  const out = {};
  await new Promise(resolve => {
    const timer = setTimeout(resolve, 20000);
    const finish = () => { clearTimeout(timer); resolve(); };
    sock.addEventListener('message', ev => {
      let m; try { m = JSON.parse(ev.data); } catch { return; }
      if (m.msg_type === 'history' && m.echo_req) {
        out[m.echo_req.ticks_history] = { pip: m.pip_size, prices: m.history.prices };
        if (Object.keys(out).length >= E.MARKETS.length) finish();
      }
    });
    sock.addEventListener('close', finish);
    E.MARKETS.forEach(([, sym]) => sock.send(JSON.stringify({ ticks_history: sym, count, end: 'latest', style: 'ticks' })));
  });
  try { sock.close(); } catch { /* already closed */ }
  return out;
}
async function findSignals(env) {
  const E = globalThis.ITC_SIGNAL_ENGINE;
  const windowSize = Math.max(50, Math.min(1000, Number(env.SCAN_WINDOW) || 100));
  const opts = { eoMin: Number(env.EO_MIN) || 60, maxPct: Number(env.MAX_PCT) || 10 };
  const hist = await fetchHistories(env, windowSize);
  const found = [];
  E.MARKETS.forEach(([name, sym]) => {
    const h = hist[sym]; if (!h) return;
    const digits = h.prices.map(p => E.lastDigit(p, h.pip));
    if (digits.length < Math.round(windowSize * 0.8)) return;
    E.analyse(digits, opts).signals.forEach(s => found.push({ ...s, symbol: sym, market: name }));
  });
  return found.sort((a, b) => b.edge - a.edge);   // furthest above the normal share first
}
async function runScan(env) {
  const E = globalThis.ITC_SIGNAL_ENGINE;
  if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_CHAT_ID) { console.log('Scanner skipped: set TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID.'); return; }
  if (!env.ITC_KV) { console.log('Scanner skipped: bind a KV namespace named ITC_KV (it prevents repeat signals).'); return; }
  const cooldown = Math.max(60, (Number(env.COOLDOWN_MIN) || 30) * 60);
  const maxPerRun = Math.max(1, Number(env.MAX_PER_RUN) || 1);
  const site = env.SITE_URL || 'https://imperium-traders-club.github.io/itcapp/';
  let sent = 0;
  for (const sig of await findSignals(env)) {
    if (sent >= maxPerRun) break;
    const key = 'sig:' + sig.symbol + ':' + E.label(sig);
    if (await env.ITC_KV.get(key)) continue;
    const text = E.messageHtml(sig), url = E.link(sig, site);
    const res = await fetch('https://api.telegram.org/bot' + env.TELEGRAM_BOT_TOKEN + '/sendMessage', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: env.TELEGRAM_CHAT_ID, text, parse_mode: 'HTML', disable_web_page_preview: true, reply_markup: { inline_keyboard: [[{ text: '📲 Load Signal in ITC', url }]] } })
    });
    if (!res.ok) { console.log('Telegram error ' + res.status); continue; }
    await env.ITC_KV.put(key, '1', { expirationTtl: cooldown });
    sent++;
    // Optional: forward the same text to any service you use for WhatsApp (see README-SETUP.md).
    if (env.FORWARD_WEBHOOK_URL) { try { await fetch(env.FORWARD_WEBHOOK_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: E.message(sig, site), signal: sig }) }); } catch { /* ignore */ } }
  }
}

// ---- Admin auth (password stays on the server as a Worker secret) ----
const enc = new TextEncoder();
async function hmacHex(secret, msg) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(msg));
  return [...new Uint8Array(sig)].map(b => b.toString(16).padStart(2, '0')).join('');
}
const safeEq = (a, b) => { if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; };
const tokenKey = env => env.ADMIN_TOKEN_SECRET || env.ADMIN_PASSWORD || '';
async function issueToken(env) { const exp = Date.now() + 8 * 3600 * 1000; return exp + '.' + await hmacHex(tokenKey(env), String(exp)); }
async function checkToken(request, env) {
  if (!tokenKey(env)) return false;
  const h = request.headers.get('Authorization') || '';
  const [exp, sig] = (h.startsWith('Bearer ') ? h.slice(7) : '').split('.');
  if (!exp || !sig || !(Number(exp) > Date.now())) return false;
  return safeEq(sig, await hmacHex(tokenKey(env), exp));
}
async function adminLogin(request, env, headers) {
  if (!env.ADMIN_PASSWORD) return json({ error: 'admin_not_configured' }, 503, headers);
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown', failKey = 'fail:' + ip;
  if (env.ITC_KV && (Number(await env.ITC_KV.get(failKey)) || 0) >= 5) return json({ error: 'too_many_attempts' }, 429, headers);
  let body = {}; try { body = await request.json(); } catch { /* bad json */ }
  const given = typeof body.password === 'string' ? body.password.slice(0, 200) : '';
  const ok = safeEq(await hmacHex('cmp', given), await hmacHex('cmp', env.ADMIN_PASSWORD));
  if (!ok) {
    if (env.ITC_KV) await env.ITC_KV.put(failKey, String((Number(await env.ITC_KV.get(failKey)) || 0) + 1), { expirationTtl: 900 });
    await new Promise(r => setTimeout(r, 700));
    return json({ error: 'invalid_password' }, 401, headers);
  }
  if (env.ITC_KV) await env.ITC_KV.delete(failKey);
  return json({ ok: true, token: await issueToken(env) }, 200, headers);
}
async function adminSend(request, env, headers) {
  if (!(await checkToken(request, env))) return json({ error: 'unauthorized' }, 401, headers);
  if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_CHAT_ID) return json({ error: 'telegram_not_configured' }, 503, headers);
  let body = {}; try { body = await request.json(); } catch { /* bad json */ }
  const rich = typeof body.htmlText === 'string' ? body.htmlText : '';   // formatted version; "text" stays as the plain fallback
  const text = (rich || (typeof body.text === 'string' ? body.text : '')).slice(0, 3500);
  if (!text) return json({ error: 'empty_message' }, 400, headers);
  const payload = { chat_id: env.TELEGRAM_CHAT_ID, text, disable_web_page_preview: true };
  if (rich || body.html === true) payload.parse_mode = 'HTML';
  // Optional "Open Signal" button under the message. Only links to your own website are accepted.
  const site = String(env.SITE_URL || env.REDIRECT_URI || '').split('#')[0].split('?')[0];
  const b = body.button;
  if (b && typeof b.url === 'string' && typeof b.text === 'string' && site && b.url.startsWith(site + '?') && b.url.length < 500) {
    payload.reply_markup = { inline_keyboard: [[{ text: b.text.slice(0, 60), url: b.url }]] };
  }
  const res = await fetch('https://api.telegram.org/bot' + env.TELEGRAM_BOT_TOKEN + '/sendMessage', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
  return json({ ok: res.ok, v: 3 }, res.ok ? 200 : 502, headers);   // v: worker version, so the website can tell when it is out of date
}

// ---- Admin: bot extractor (Signals tab). Reads a trader's public website and returns the Deriv bot XML files it links or embeds. ----
// EX_BEGIN
const EX_PAGE_MAX = 2500000, EX_XML_MAX = 400000, EX_BOTS_MAX = 40, EX_TOTAL_MAX = 6000000;
function exSafeUrl(raw) {   // only public http(s) sites; no localhost, IP numbers, ports or logins in the address
  let u; try { u = new URL(/^https?:\/\//i.test(String(raw).trim()) ? String(raw).trim() : 'https://' + String(raw).trim()); } catch { return null; }
  const h = u.hostname.toLowerCase();
  if (!/^https?:$/.test(u.protocol) || u.username || u.password || u.port) return null;
  if (!h.includes('.') || h === 'localhost' || /\.(local|internal|localhost|lan|home)$/.test(h) || /^[\d.]+$/.test(h) || h.includes(':') || h.startsWith('[')) return null;
  return u;
}
async function exRead(res, max) {
  const reader = res.body && res.body.getReader(); if (!reader) return '';
  const dec = new TextDecoder(); let out = '', n = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; n += value.length; out += dec.decode(value, { stream: true }); if (n > max) { try { await reader.cancel(); } catch { /* ignore */ } break; } }
  return out;
}
async function exGet(u, max) {   // follows redirects by hand so every hop is checked again
  for (let hop = 0; hop < 5 && u; hop++) {
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 8000);
    try {
      const res = await fetch(u.href, { redirect: 'manual', signal: ctl.signal, headers: { 'User-Agent': 'Mozilla/5.0 (compatible; ITC-BotExtractor/1.0)', 'Accept': 'text/html,application/xml,application/json,text/plain,*/*' } });
      const loc = res.headers.get('Location');
      if (res.status >= 300 && res.status < 400 && loc) { let next = null; try { next = exSafeUrl(new URL(loc, u).href); } catch { /* bad redirect */ } u = next; continue; }
      if (!res.ok) return null;
      return { url: u, text: await exRead(res, max) };
    } catch { return null; } finally { clearTimeout(timer); }
  }
  return null;
}
const exLooksLikeBot = t => /<xml[\s>]/i.test(t) && /<block[\s>]/i.test(t) && /<\/xml>\s*$/i.test(t.trim()) && /trade_definition|before_purchase|is_dbot/i.test(t);
function exRefs(text) {   // every "something.xml" written anywhere in a page, a script or a JSON file
  const out = new Set(), low = text.toLowerCase(); let i = 0;
  while ((i = low.indexOf('.xml', i)) !== -1 && out.size < 300) {
    let s = i; while (s > 0 && i - s < 300 && !/[\s"'`()<>=,;\\]/.test(text[s - 1])) s--;
    const q = Math.max(text.lastIndexOf('"', i), text.lastIndexOf("'", i), text.lastIndexOf('`', i));   // names with spaces: take everything after the opening quote
    if (q >= 0 && q < s && i - q < 200 && !/[<>=\n\r{}]/.test(text.slice(q + 1, i))) s = q + 1;
    let e = i + 4; const next = text[e];
    if (next && /[A-Za-z0-9_-]/.test(next)) { i = e; continue; }
    if (next === '?') while (e < text.length && e - i < 200 && !/[\s"'`()<>\\]/.test(text[e])) e++;
    const ref = text.slice(s, e); i += 4;
    if (ref.length > 4 && !/[{}$]/.test(ref) && !/^xmlns/i.test(ref)) out.add(ref);
  }
  return [...out];
}
function exInline(text) {   // bots written straight into a page or script (also inside JavaScript strings)
  const found = []; let i = 0;
  while ((i = text.indexOf('<xml', i)) !== -1 && found.length < EX_BOTS_MAX) {
    const end = text.indexOf('</xml>', i); if (end === -1) break;
    let xml = text.slice(i, end + 6); i = end + 6;
    if (xml.length > EX_XML_MAX) continue;
    if (/\\["'\/\\]|\\n/.test(xml)) xml = xml.replace(/\\(["'\/])/g, '$1').replace(/\\n/g, '\n').replace(/\\t/g, '\t').replace(/\\r/g, '').replace(/\\\\/g, '\\');
    if (exLooksLikeBot(xml)) found.push(xml);
  }
  return found;
}
function exLinks(html) {   // script files of a page
  const out = []; const re = /<script[^>]+src\s*=\s*["']([^"']+)["']/gi; let m;
  while ((m = re.exec(html)) && out.length < 12) out.push(m[1]);
  return out;
}
function exInfo(xml, fallbackName) {
  const f = n => { const m = xml.match(new RegExp('name="' + n + '"[^>]*>([^<]*)<')); return m ? m[1].trim() : ''; };
  return { name: fallbackName, market: f('SYMBOL_LIST'), trade: f('TRADETYPE_LIST'), contract: f('TYPE_LIST') };
}
const exNameFrom = ref => { let n = ref.split('?')[0].split('/').pop() || 'bot.xml'; try { n = decodeURIComponent(n); } catch { /* keep */ } return n.replace(/\.xml$/i, '').replace(/[_]+/g, ' ').trim().slice(0, 60) || 'Bot'; };
function exAnchors(html) {   // every link on a page, with its visible text
  const out = []; const re = /<a\b[^>]*?href\s*=\s*["']([^"'#]+)["'][^>]*>([\s\S]{0,120}?)<\/a>/gi; let m;
  while ((m = re.exec(html)) && out.length < 400) out.push({ href: m[1].trim(), text: m[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() });
  return out;
}
function exRewrite(u) {   // turn share/preview links into direct file links
  const h = u.hostname.toLowerCase(); let m;
  if (h === 'github.com' && (m = /^\/([^/]+)\/([^/]+)\/blob\/(.+)$/.exec(u.pathname))) return exSafeUrl('https://raw.githubusercontent.com/' + m[1] + '/' + m[2] + '/' + m[3]);
  if (h === 'drive.google.com' && (m = /\/file\/d\/([\w-]+)/.exec(u.pathname) || /[?&]id=([\w-]+)/.exec(u.search))) return exSafeUrl('https://drive.google.com/uc?export=download&id=' + m[1]);
  if (h.endsWith('dropbox.com')) { const d = new URL(u.href); d.searchParams.set('dl', '1'); return exSafeUrl(d.href); }
  return u;
}
const exGithubRepo = u => { const m = u.hostname.toLowerCase() === 'github.com' && /^\/([\w.-]+)\/([\w.-]+)\/?$/.exec(u.pathname); return m ? [m[1], m[2]] : null; };
const exHub = h => /(^|\.)(github\.com|githubusercontent\.com|drive\.google\.com|dropbox\.com|gitlab\.com|bitbucket\.org)$/.test(h);
const exWanted = t => /bot|xml|download|free|librar|strateg|dbot|deriv|template|robot/i.test(t);
// EX_END
async function extractBots(request, env, headers) {
  if (!(await checkToken(request, env))) return json({ error: 'unauthorized' }, 401, headers);
  let body = {}; try { body = await request.json(); } catch { /* bad json */ }
  const start = exSafeUrl(typeof body.url === 'string' ? body.url.slice(0, 300) : '');
  if (!start) return json({ error: 'bad_url' }, 400, headers);
  const page = await exGet(start, EX_PAGE_MAX);
  if (!page) return json({ error: 'site_unreachable' }, 502, headers);
  const bots = [], seen = new Set(), cands = new Map();   // cands: absolute url -> true
  let total = 0, scripts = 0;
  const addBot = (xml, name, from) => {
    const key = xml.length + ':' + xml.slice(0, 80) + xml.slice(-80);
    if (seen.has(key) || bots.length >= EX_BOTS_MAX || total + xml.length > EX_TOTAL_MAX) return;
    seen.add(key); total += xml.length; bots.push({ ...exInfo(xml, name), file: name.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').slice(0, 60) + '.xml', from, size: xml.length, xml });
  };
  const addRefs = (text, bases) => {
    for (const ref of exRefs(text)) for (const base of bases) {
      try { const u = exSafeUrl(new URL(ref, base).href); if (u) cands.set(u.href, true); } catch { /* skip */ }
    }
  };
  const handle = (src, text, bases) => {
    if (exLooksLikeBot(text.trim())) { addBot(text.trim(), exNameFrom(src.pathname), src.hostname); return; }
    exInline(text).forEach((xml, i) => addBot(xml, exNameFrom(src.pathname) + ' ' + (i + 1), src.hostname));
    addRefs(text, bases);
  };
  handle(page.url, page.text, [page.url.href]);
  // same-site scripts and the usual bot lists: bots are often written into app scripts or listed in a JSON file
  const origin = page.url.origin, extra = [];
  for (const s of exLinks(page.text)) { try { const u = exSafeUrl(new URL(s, page.url.href).href); if (u && u.origin === origin) extra.push(u); } catch { /* skip */ } }
  for (const p of ['bots.json', 'bots-src/bots.json', 'bots/index.json', 'api/bots']) { try { const u = exSafeUrl(new URL(p, page.url.href).href); if (u && u.origin === origin) extra.push(u); } catch { /* skip */ } }
  const got = await Promise.all(extra.slice(0, 16).map(u => exGet(u, EX_PAGE_MAX)));
  got.forEach(r => { if (r) { scripts++; handle(r.url, r.text, [r.url.href, page.url.href]); } });
  // follow the page's own links that look like bot pages (one level deep), and pick up links to GitHub, Google Drive and Dropbox
  const anchors = exAnchors(page.text), pages = [], hubs = [], repos = new Set();
  for (const a of anchors) {
    let u = null; try { u = exSafeUrl(new URL(a.href, page.url.href).href); } catch { /* skip */ }
    if (!u) continue;
    if (u.origin === origin && exWanted(a.href + ' ' + a.text) && !/\.(png|jpe?g|gif|svg|webp|css|js|pdf|mp4|zip)(\?|$)/i.test(u.pathname) && pages.length < 8 && !pages.some(p => p.href === u.href) && u.href !== page.url.href) pages.push(u);
    else if (exHub(u.hostname.toLowerCase()) && hubs.length < 40) {
      const repo = exGithubRepo(u); if (repo) repos.add(repo.join('/')); else hubs.push(exRewrite(u));
    }
  }
  (await Promise.all(pages.map(u => exGet(u, EX_PAGE_MAX)))).forEach(r => { if (r) { scripts++; handle(r.url, r.text, [r.url.href]); } });
  for (const full of [...repos].slice(0, 3)) {   // a GitHub repository: list every .xml file in it
    const t = await exGet(exSafeUrl('https://api.github.com/repos/' + full + '/git/trees/HEAD?recursive=1'), EX_PAGE_MAX);
    if (!t) continue;
    try { (JSON.parse(t.text).tree || []).filter(f => /\.xml$/i.test(f.path) && f.type === 'blob').slice(0, 40).forEach(f => cands.set('https://raw.githubusercontent.com/' + full + '/HEAD/' + f.path.split('/').map(encodeURIComponent).join('/'), true)); } catch { /* not json */ }
  }
  hubs.forEach(u => { if (u) cands.set(u.href, true); });
  // fetch every .xml file that was found and keep the ones that are Deriv bots
  const list = [...cands.keys()].map(k => { const u = exSafeUrl(k); const r = u && exRewrite(u); return r ? r.href : null; }).filter(Boolean).filter(u => !/\/(sitemap|feed|rss|opensearch|crossdomain|browserconfig)[^/]*\.xml/i.test(u)).slice(0, 120);
  for (let i = 0; i < list.length; i += 8) {
    const files = await Promise.all(list.slice(i, i + 8).map(u => exGet(exSafeUrl(u), EX_XML_MAX)));
    files.forEach(r => { if (r && exLooksLikeBot(r.text.trim())) addBot(r.text.trim(), exNameFrom(r.url.pathname), r.url.hostname); });
  }
  return json({ ok: true, site: page.url.origin, bots, checked: { files: list.length, scripts } }, 200, headers);
}

// ---- Deriv API proxy: the browser talks to this Worker, never directly to api.derivws.com (avoids CORS problems) ----
async function derivProxy(request, headers, kind) {
  const auth = request.headers.get('Authorization') || '';
  if (!/^Bearer [A-Za-z0-9._~+\/-]{10,4096}=*$/.test(auth)) return json({ error: 'unauthorized' }, 401, headers);
  const init = { method: 'GET', headers: { 'Authorization': auth, 'Accept': 'application/json' } };
  let target = 'https://api.derivws.com/trading/v1/options/accounts';
  if (kind === 'otp' || kind === 'reset') {
    let body = {}; try { body = await request.json(); } catch { /* bad json */ }
    const id = String(body.accountId || '');
    if (!/^[A-Za-z0-9_-]{3,40}$/.test(id)) return json({ error: 'invalid_account' }, 400, headers);
    target += '/' + encodeURIComponent(id) + (kind === 'reset' ? '/reset-demo-balance' : '/otp'); init.method = 'POST';
  }
  try {
    const up = await fetch(target, init); // the token is passed through, never stored or logged
    if (kind === 'reset' && up.ok) return json({ ok: true }, 200, headers);   // Deriv answers 200 with no body
    let data; try { data = await up.json(); } catch { return json({ error: 'upstream_unreadable' }, 502, headers); }
    return json(data, up.status, headers);
  } catch { return json({ error: 'upstream_unreachable' }, 502, headers); }
}
const isSet = v => Boolean(v) && !/REPLACE/i.test(String(v));



// ---- ITC Bot Forge: turns a plain-language request into a bot spec (the website builds the blocks from it) ----
const FORGE_PROMPT = `You are the ITC Bot Forge, an expert trading-bot designer built into a Deriv bot website for synthetic indices (Volatility and Jump indices). You understand what traders mean even when they write casually, misspell words, or describe a strategy in a story ("when it loses, switch to a safer digit and wait for a calm moment").
Turn the user's idea into a bot spec that the website compiles into real Deriv DBot blocks. Reply with ONLY one JSON object, no markdown: {"reply": string, "spec": object or null}.
Rules for "reply": 1-3 short, friendly sentences in plain words. Say what the bot will do in simple terms and mention any assumption you made (for example "I used Volatility 100 because you did not name a market"). Never promise profit and never give financial advice.
If the request is unclear, impossible with these building blocks, or off-topic, ask ONE short question (or explain what is possible) and set "spec" to null.
When the user asks to change an existing bot, start from "Current bot spec" and change only what they asked for; keep everything else the same. If they ask a question about the bot, answer it and set "spec" to null.
Spec fields (omit anything the user did not mention):
- name: short catchy bot name, max 40 characters
- symbol: one of R_10 R_25 R_50 R_75 R_100 1HZ10V 1HZ15V 1HZ25V 1HZ30V 1HZ50V 1HZ75V 1HZ90V 1HZ100V JD10 JD25 JD50 JD75 JD100 (default R_100; "1s" markets use the 1HZ symbols; "V75" means R_75; "jump 25" means JD25)
- contract: "overunder" | "evenodd" | "matchesdiffers" | "risefall"
- side: overunder -> OVER or UNDER; evenodd -> EVEN or ODD; matchesdiffers -> MATCH or DIFFER; risefall -> RISE or FALL
- barrier: digit 0-9 for overunder/matchesdiffers (OVER max 8, UNDER min 1)
- randomBarrier: {"from":0-9,"to":0-9}: pick a random digit in that range for every trade instead of a fixed barrier
- recovery: {"side": optional, "barrier": optional digit}: after a loss, trade this side/digit until a win, then go back to the normal trade. The side may differ from the normal side (for example normal OVER, recovery UNDER; or EVEN then recovery ODD). Works for overunder, evenodd and matchesdiffers.
- entry: when the bot is allowed to trade. {"kind":"digit","digit":0-9} = only when the latest digit equals it. {"kind":"streak","count":2-6,"test":"above"|"below"|"even"|"odd","threshold":0-9,"then":"even"|"odd" (optional)} = the last "count" digits all pass the test; with "then", the latest digit must be even/odd right after "count" digits that pass the test.
- recoveryEntry: same shape as entry, used only while in recovery mode (for example "wait for 3 digits above 4 before recovery").
- stake, takeProfit, stopLoss (money amounts), martingale (stake multiplier after a loss, 1 = off, default 2), losses (number of consecutive losses before the bot stops, default 3), duration (ticks)
Defaults when unspecified: stake 1, takeProfit 5, stopLoss 20, martingale 2, losses 3.
Examples:
"over 1 recovery over 3" -> {"contract":"overunder","side":"OVER","barrier":1,"recovery":{"barrier":3}}
"even, and if I lose go odd" -> {"contract":"evenodd","side":"EVEN","recovery":{"side":"ODD"}}
"under 7 8 or 9 randomly, recovery under 6, stop after 2 losses in a row" -> {"contract":"overunder","side":"UNDER","barrier":8,"randomBarrier":{"from":7,"to":9},"recovery":{"barrier":6},"losses":2}
"wait for 3 odd digits then an even digit and trade even" -> {"contract":"evenodd","side":"EVEN","entry":{"kind":"streak","count":3,"test":"odd","then":"even"}}`;
// The AI sometimes returns "reply" as an object (or the whole answer already parsed): always turn it into plain text so the Forge never shows "[object Object]".
const replyText = v => typeof v === 'string' ? v : (v && typeof v === 'object' ? String(v.text || v.message || v.reply || v.content || '') : '');
async function aiBot(request, env, headers) {
  if (!isSet(env.ANTHROPIC_API_KEY) && !env.AI) return json({ error: 'ai_not_configured' }, 503, headers);
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown', key = 'ai:' + ip + ':' + Math.floor(Date.now() / 3600000);
  const limit = Number(env.AI_PER_HOUR) || 30;
  if (env.ITC_KV) {
    const used = Number(await env.ITC_KV.get(key)) || 0;
    if (used >= limit) return json({ error: 'rate_limited' }, 429, headers);
    await env.ITC_KV.put(key, String(used + 1), { expirationTtl: 4000 });
  } else {   // no KV bound: simple in-memory limit (resets when the Worker restarts)
    globalThis.__aiUse = globalThis.__aiUse || new Map();
    const used = globalThis.__aiUse.get(key) || 0;
    if (used >= limit) return json({ error: 'rate_limited' }, 429, headers);
    globalThis.__aiUse.set(key, used + 1);
    if (globalThis.__aiUse.size > 5000) globalThis.__aiUse.clear();
  }
  let body = {}; try { body = await request.json(); } catch { return json({ error: 'bad_request' }, 400, headers); }
  const msgs = (Array.isArray(body.messages) ? body.messages : []).slice(-10)
    .filter(m => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
    .map(m => ({ role: m.role, content: m.content.slice(0, 1500) }));
  while (msgs.length && msgs[0].role !== 'user') msgs.shift();
  if (!msgs.length || msgs[msgs.length - 1].role !== 'user') return json({ error: 'bad_request' }, 400, headers);
  const cur = body.currentSpec && typeof body.currentSpec === 'object' ? JSON.stringify(body.currentSpec).slice(0, 3000) : '';
  if (!isSet(env.ANTHROPIC_API_KEY) && env.AI) {   // free option: Cloudflare Workers AI (no API key needed)
    try {
      const out = await env.AI.run(env.CF_AI_MODEL || '@cf/meta/llama-3.1-8b-instruct-fp8-fast', { messages: [{ role: 'system', content: FORGE_PROMPT + (cur ? '\nCurrent bot spec: ' + cur : '') }, ...msgs], max_tokens: 900 });
      const raw = typeof out === 'string' ? out : (out && (out.response !== undefined && out.response !== null ? out.response : (out.result && out.result.response)));
      let parsed;
      if (raw && typeof raw === 'object') parsed = raw;   // Workers AI already parsed the JSON for us
      else {
        const text = String(raw || '');
        const s = text.indexOf('{'), e = text.lastIndexOf('}');
        try { parsed = s >= 0 && e > s ? JSON.parse(text.slice(s, e + 1)) : { reply: text.slice(0, 400), spec: null }; } catch { parsed = { reply: text.slice(0, 400), spec: null }; }
      }
      return json({ reply: replyText(parsed.reply).slice(0, 600), spec: parsed.spec && typeof parsed.spec === 'object' ? parsed.spec : null }, 200, headers);
    } catch { return json({ error: 'ai_failed' }, 502, headers); }
  }
  try {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: env.AI_MODEL || 'claude-sonnet-5-5', max_tokens: 1200, system: FORGE_PROMPT + (cur ? '\nCurrent bot spec: ' + cur : ''), messages: msgs })
    });
    if (!res.ok) return json({ error: 'ai_failed' }, 502, headers);
    const data = await res.json();
    const text = ((data.content || []).find(c => c.type === 'text') || {}).text || '';
    const a = text.indexOf('{'), z = text.lastIndexOf('}');
    const parsed = a >= 0 && z > a ? JSON.parse(text.slice(a, z + 1)) : { reply: text.slice(0, 400), spec: null };
    return json({ reply: replyText(parsed.reply).slice(0, 600), spec: parsed.spec && typeof parsed.spec === 'object' ? parsed.spec : null }, 200, headers);
  } catch { return json({ error: 'ai_failed' }, 502, headers); }
}

const DEFAULT_ORIGIN = 'https://imperium-traders-club.github.io';
// ALLOWED_ORIGIN may be typed with a path or a trailing slash; only the origin part is used. The default GitHub Pages site is always allowed.
function normOrigin(v) { try { return new URL(String(v || '').trim()).origin; } catch { return ''; } }
function allowedOrigins(env) { const s = new Set([DEFAULT_ORIGIN]); const e = normOrigin(env.ALLOWED_ORIGIN); if (e && e !== 'null') s.add(e); return s; }

// ---------------- ITC Sniper V87: Deriv-only, customer-isolated MT5 bridge ----------------
// MT5 passwords are forwarded to MetaApi over HTTPS and are never written to KV or logs.
const ITC_MT5_TAG = 'ITC-Sniper';
const ITC_MT5_MAGIC = 860086;
// Strict allow-list: the client can select only these Deriv CFD instruments.
const ITC_MT5_ALLOWED_SYMBOLS = new Set(['XAUUSD', 'BTCUSD', 'GBPUSD', 'Volatility 75 (1s) Index', 'Volatility 100 Index']);
const itcMt5SpecCache = new Map();
// A position/deal belongs to ITC EA if it carries our magic number or our comment tag (brokers sometimes rewrite one of them).
const itcMt5Mine = x => Number(x && x.magic) === ITC_MT5_MAGIC || String((x && x.comment) || '').startsWith(ITC_MT5_TAG);
const mt5Sha = async value => {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(value)));
  return [...new Uint8Array(digest)].map(x => x.toString(16).padStart(2, '0')).join('');
};
const mt5Token = () => {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
};
const mt5ProvisionBase = 'https://mt-provisioning-api-v1.agiliumtrade.agiliumtrade.ai/users/current/accounts';
const mt5Region = env => String(env.METAAPI_REGION || 'new-york').toLowerCase().replace(/[^a-z0-9-]/g, '');
function mt5ClientBase(env, accountId) {
  return 'https://mt-client-api-v1.' + mt5Region(env) + '.agiliumtrade.ai/users/current/accounts/' + encodeURIComponent(accountId);
}
async function mt5Meta(env, accountId, path, body) {
  const r = await fetch(mt5ClientBase(env, accountId) + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'auth-token': env.METAAPI_TOKEN, 'content-type': 'application/json', accept: 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const raw = await r.text(); let data;
  try { data = raw ? JSON.parse(raw) : {}; } catch { data = { message: raw }; }
  if (!r.ok) throw new Error((data && (data.message || data.error)) || ('MetaApi request failed (' + r.status + ')'));
  return data;
}
async function mt5DerivCustomer(request, derivAccountId) {
  const auth = request.headers.get('Authorization') || '';
  if (!/^Bearer [A-Za-z0-9._~+\/-]{10,4096}=*$/.test(auth)) throw Object.assign(new Error('Sign in to ITC with your Deriv account first.'), { status: 401 });
  const r = await fetch('https://api.derivws.com/trading/v1/options/accounts', { headers: { Authorization: auth, Accept: 'application/json' } });
  let data = {}; try { data = await r.json(); } catch {}
  if (!r.ok) throw Object.assign(new Error('Deriv could not verify your ITC login. Please sign in again.'), { status: 401 });
  const raw = Array.isArray(data.data) ? data.data : (data.data && typeof data.data === 'object' ? (Array.isArray(data.data.accounts) ? data.data.accounts : [data.data]) : (Array.isArray(data.accounts) ? data.accounts : []));
  const ids = raw.map(a => String(a.account_id || a.accountId || a.loginid || a.login_id || a.id || '')).filter(Boolean);
  if (!derivAccountId || !ids.includes(String(derivAccountId))) throw Object.assign(new Error('The selected Deriv account does not belong to this login session.'), { status: 403 });
  return String(derivAccountId);
}
async function mt5AccountKey(customerId, login) {
  return 'itc:mt5:account:' + await mt5Sha(customerId + ':' + login);
}
async function mt5CreateSession(env, mappingKey, mapping) {
  const token = mt5Token(), tokenKey = 'itc:mt5:session:' + await mt5Sha(token);
  await env.ITC_KV.put(tokenKey, JSON.stringify({ mappingKey, accountId: mapping.accountId, login: mapping.login, server: mapping.server, customerId: mapping.customerId, region: mt5Region(env) }), { expirationTtl: 43200 });
  return token;
}
async function mt5GetSession(request, env) {
  const token = request.headers.get('x-itc-mt5-session') || '';
  if (token.length < 30 || token.length > 200) throw Object.assign(new Error('Your ITC MT5 session has expired. Connect again.'), { status: 401 });
  const key = 'itc:mt5:session:' + await mt5Sha(token), value = await env.ITC_KV.get(key);
  if (!value) throw Object.assign(new Error('Your ITC MT5 session has expired. Connect again.'), { status: 401 });
  return { tokenKey: key, session: JSON.parse(value) };
}
async function mt5Route(request, env, headers, path) {
  if (path === '/health' && request.method === 'GET') return json({ ok: true, service: 'itc-sniper-deriv-mt5', broker: 'Deriv', configured: Boolean(env.METAAPI_TOKEN && env.ITC_KV), kv: Boolean(env.ITC_KV), metaapi: Boolean(env.METAAPI_TOKEN) }, 200, headers);
  if (!env.ITC_KV) return json({ ok: false, error: 'ITC_KV is not configured on the Cloudflare Worker. Add the KV namespace binding named ITC_KV.' }, 503, headers);
  if (!env.METAAPI_TOKEN) return json({ ok: false, error: 'The ITC backend is not configured for MT5 yet. The site owner must add the METAAPI_TOKEN Worker secret.' }, 503, headers);

  if (path === '/connect' && request.method === 'POST') {
    let q = {}; try { q = await request.json(); } catch {}
    if (q.broker !== 'Deriv') return json({ ok: false, error: 'ITC Sniper supports Deriv MT5 only.' }, 400, headers);
    const login = String(q.login || '').trim(), server = String(q.server || '').trim(), password = String(q.password || '');
    if (!/^\d{4,20}$/.test(login)) return json({ ok: false, error: 'Enter a valid Deriv MT5 account number.' }, 400, headers);
    if (!/^Deriv[A-Za-z0-9-]{1,48}$/.test(server)) return json({ ok: false, error: 'Only Deriv MT5 server names are supported. Use the exact server shown in Deriv Trader’s Hub.' }, 400, headers);
    if (password.length > 256) return json({ ok: false, error: 'The MT5 password is too long.' }, 400, headers);
    try {
      const customerId = await mt5DerivCustomer(request, String(q.derivAccountId || ''));
      const mappingKey = await mt5AccountKey(customerId, login);
      let mapping = await env.ITC_KV.get(mappingKey, 'json');
      if (mapping && mapping.accountId) {
        if (mapping.server !== server) return json({ ok: false, error: 'This MT5 login is already linked using ' + mapping.server + '. Remove the old connection before changing servers.' }, 409, headers);
        const sessionToken = await mt5CreateSession(env, mappingKey, mapping);
        return json({ ok: true, sessionToken, login, server, reused: true }, 200, headers);
      }
      if (!password) return json({ ok: false, error: 'Enter your Deriv MT5 master trading password for the first connection.' }, 400, headers);
      const attemptKey = 'itc:mt5:connect-attempts:' + await mt5Sha(customerId + ':' + login);
      const attempts = Number(await env.ITC_KV.get(attemptKey) || 0);
      if (attempts >= 5) return json({ ok: false, error: 'Too many MT5 connection attempts. Wait one hour before trying again; verify the exact server and master password first.' }, 429, headers);
      await env.ITC_KV.put(attemptKey, String(attempts + 1), { expirationTtl: 3600 });
      const transactionId = mapping && mapping.transactionId ? mapping.transactionId : crypto.randomUUID().replace(/-/g, '');
      const createBody = {
        name: 'ITC Sniper Deriv MT5 ' + login,
        login,
        password,
        server,
        platform: 'mt5',
        type: 'cloud-g2',
        region: mt5Region(env),
        magic: ITC_MT5_MAGIC,
        keywords: ['Deriv'],
        manualTrades: false,
        quoteStreamingIntervalInSeconds: 1
      };
      const r = await fetch(mt5ProvisionBase, { method: 'POST', headers: { 'auth-token': env.METAAPI_TOKEN, 'transaction-id': transactionId, 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify(createBody) });
      let data = {}; try { data = await r.json(); } catch {}
      if (r.status === 202 || (!r.ok && r.status === 429)) {
        await env.ITC_KV.put(mappingKey, JSON.stringify({ customerId, login, server, transactionId, pending: true }), { expirationTtl: 86400 });
        return json({ ok: false, pending: true, error: 'Deriv MT5 server detection is still processing. Wait about 60 seconds, then tap Connect again and re-enter your MT5 password.' }, 202, headers);
      }
      if (!r.ok || !data.id) {
        const msg = String(data.message || data.error || 'MetaApi could not connect this Deriv MT5 account. Check the account number, master password and exact server name.');
        return json({ ok: false, error: msg.slice(0, 500) }, r.status >= 400 && r.status < 600 ? r.status : 502, headers);
      }
      mapping = { customerId, login, server, accountId: String(data.id), region: mt5Region(env), state: String(data.state || 'DEPLOYED'), createdAt: Date.now() };
      await env.ITC_KV.put(mappingKey, JSON.stringify(mapping));
      await env.ITC_KV.delete(attemptKey);
      const sessionToken = await mt5CreateSession(env, mappingKey, mapping);
      return json({ ok: true, sessionToken, login, server, state: mapping.state }, 200, headers);
    } catch (e) { return json({ ok: false, error: e.message || 'Could not connect Deriv MT5.' }, e.status || 502, headers); }
  }

  if (request.method !== 'POST') return json({ ok: false, error: 'POST only' }, 405, headers);
  let auth; try { auth = await mt5GetSession(request, env); } catch (e) { return json({ ok: false, error: e.message }, e.status || 401, headers); }
  const { session, tokenKey } = auth, accountId = session.accountId;
  const meta = (route, body) => mt5Meta(env, accountId, route, body);
  const specOf = async sym => { const k = accountId + ':' + sym, c = itcMt5SpecCache.get(k); if (c && Date.now() - c.at < 300000) return c.value; const v = await meta('/symbols/' + encodeURIComponent(sym) + '/specification'); itcMt5SpecCache.set(k, { at: Date.now(), value: v }); return v; };
  const trade = async body => { const result = await meta('/trade', body); if (![10008, 10009].includes(result.numericCode)) throw new Error((result.stringCode || 'Trade rejected') + ': ' + (result.message || '')); return result; };
  try {
    if (path === '/status') {
      const [a, positions] = await Promise.all([meta('/account-information'), meta('/positions')]);
      return json({ ok: true, account: { balance: a.balance, equity: a.equity, margin: a.margin, freeMargin: a.freeMargin, currency: a.currency, leverage: a.leverage, name: a.name, login: a.login, server: a.server }, positions: (positions || []).map(x => ({ id: String(x.id), symbol: x.symbol, side: /BUY/.test(x.type) ? 'BUY' : 'SELL', lot: x.volume, entry: x.openPrice, price: x.currentPrice, sl: x.stopLoss || 0, tp: x.takeProfit || 0, profit: x.profit, comment: x.comment || '', magic: x.magic || 0, time: x.time || '' })) }, 200, headers);
    }
    if (path === '/spec') {
      const q = await request.json(); if (!ITC_MT5_ALLOWED_SYMBOLS.has(String(q.symbol || ''))) throw new Error('This instrument is not in the ITC Deriv CFDs market list.');
      const spec = await specOf(q.symbol);
      return json({ ok: true, spec: { symbol: spec.symbol, contractSize: spec.contractSize, minVolume: spec.minVolume, maxVolume: spec.maxVolume, volumeStep: spec.volumeStep, digits: spec.digits, tickSize: spec.tickSize } }, 200, headers);
    }
    if (path === '/open') {
      const q = await request.json(), lot = Number(q.volume), sl = Number(q.slDist), tp = Number(q.tpDist), buy = q.side === 'BUY';
      if (!ITC_MT5_ALLOWED_SYMBOLS.has(String(q.symbol || '')) || !['BUY', 'SELL'].includes(q.side)) throw new Error('Choose one of the supported ITC Deriv CFD markets and a BUY/SELL side.');
      if (!(lot > 0) || lot > (Number(env.MAX_LOT) || 1)) throw new Error('The requested volume is invalid or above the ITC MAX_LOT limit.');
      if (!(sl > 0)) throw new Error('A stop loss is required. ITC will not open an unprotected order.');
      const [price, spec] = await Promise.all([meta('/symbols/' + encodeURIComponent(q.symbol) + '/current-price'), specOf(q.symbol)]);
      if (Number.isFinite(Number(spec.minVolume)) && lot < Number(spec.minVolume) - 1e-9) throw new Error('Lot ' + lot + ' is below this market’s minimum volume (' + spec.minVolume + ').');
      if (Number.isFinite(Number(spec.maxVolume)) && lot > Number(spec.maxVolume) + 1e-9) throw new Error('Lot ' + lot + ' is above this market’s maximum volume (' + spec.maxVolume + ').');
      const bid = Number(price.bid), ask = Number(price.ask), spread = Math.max(0, ask - bid);
      if (!Number.isFinite(bid) || !Number.isFinite(ask) || !(ask >= bid)) throw new Error('Deriv returned an invalid bid/ask quote. No order was opened.');
      // A stop closer than the current spread can already be beyond the executable side of the market.
      // Reject rather than silently widening the user's fixed monetary loss target.
      if (sl <= spread) throw new Error('Current spread is wider than the selected monetary stop-loss distance for this CFD. No trade was opened; wait for a tighter spread or adjust the stop-loss amount.');
      const entry = buy ? ask : bid, digits = spec.digits === undefined ? 5 : spec.digits, round = v => Number(v.toFixed(digits));
      const order = { actionType: buy ? 'ORDER_TYPE_BUY' : 'ORDER_TYPE_SELL', symbol: q.symbol, volume: lot, stopLoss: round(entry + (buy ? -sl : sl)), comment: ITC_MT5_TAG, magic: ITC_MT5_MAGIC };
      if (tp > 0) order.takeProfit = round(entry + (buy ? tp : -tp));
      const result = await trade(order);
      return json({ ok: true, positionId: result.positionId || result.orderId, orderId: result.orderId, entry, sl: order.stopLoss, tp: order.takeProfit || 0 }, 200, headers);
    }
    if (path === '/modify' || path === '/close') {
      const q = await request.json(); if (!q.positionId) throw new Error('A position ID is required.');
      const positions = await meta('/positions');
      const owned = (positions || []).find(x => String(x.id) === String(q.positionId) && itcMt5Mine(x));
      if (!owned) throw new Error('ITC Sniper can only manage positions opened by ITC Sniper.');
      if (path === '/close') await trade({ actionType: 'POSITION_CLOSE_ID', positionId: String(q.positionId) });
      else { const order = { actionType: 'POSITION_MODIFY', positionId: String(q.positionId) }; if (q.sl !== undefined) order.stopLoss = Number(q.sl); if (q.tp !== undefined) order.takeProfit = Number(q.tp); await trade(order); }
      return json({ ok: true }, 200, headers);
    }
    if (path === '/closeall') {
      const q = await request.json().catch(() => ({})), positions = await meta('/positions');
      const mine = (positions || []).filter(x => itcMt5Mine(x) && (!q.symbol || x.symbol === q.symbol) && (!q.side || (/BUY/.test(x.type) ? 'BUY' : 'SELL') === q.side));
      const results = await Promise.allSettled(mine.map(x => trade({ actionType: 'POSITION_CLOSE_ID', positionId: String(x.id) })));
      const failed = results.find(x => x.status === 'rejected');
      return json({ ok: !failed, closed: results.filter(x => x.status === 'fulfilled').length, error: failed ? failed.reason.message : undefined }, 200, headers);
    }
    if (path === '/deals') {
      // Real results of closed positions (true profit incl. commission and swap, and whether TP or SL closed it).
      const q = await request.json().catch(() => ({})), ids = (Array.isArray(q.positionIds) ? q.positionIds : []).map(String).filter(x => /^\d{1,20}$/.test(x)).slice(0, 20), out = {};
      await Promise.all(ids.map(async id => {
        try {
          const raw = await meta('/history-deals/position/' + encodeURIComponent(id)), list = Array.isArray(raw) ? raw : ((raw && raw.deals) || []);
          if (!list.some(itcMt5Mine)) { out[id] = { closed: false, error: 'not an ITC EA position (or history not ready)' }; return; }
          const exit = list.filter(d => /ENTRY_OUT|ENTRY_INOUT/.test(String(d.entryType || ''))).pop();
          if (!exit) { out[id] = { closed: false }; return; }
          const profit = list.reduce((a, d) => a + (Number(d.profit) || 0) + (Number(d.commission) || 0) + (Number(d.swap) || 0), 0);
          out[id] = { closed: true, profit: Number(profit.toFixed(2)), price: exit.price, time: exit.time || '', reason: String(exit.reason || '') };
        } catch (e) { out[id] = { closed: false, error: String(e.message || e) }; }
      }));
      return json({ ok: true, deals: out }, 200, headers);
    }
    if (path === '/ea/start') {
      const q = await request.json().catch(() => ({}));
      const pairs = [...new Set((Array.isArray(q.pairs) ? q.pairs : ['XAU']).map(String).filter(x => EA_PAIRS[x]))].slice(0, 5);
      if (!pairs.length) throw new Error('Choose at least one market for the 24/7 EA.');
      const riskPct = Math.min(30, Math.max(1, Number(q.riskPct) || 20));
      const job = { v: 1, accountId, login: session.login, pairs, riskPct, status: 'running', startedAt: Date.now(), startEquity: 0, fails: 0, opened: 0, note: 'Starting · the first check happens within a minute', bias: {}, specs: {}, snap: null, lastRun: 0, lockUntil: 0 };
      await env.ITC_KV.put(await eaJobKey(session.mappingKey), JSON.stringify(job));
      return json({ ok: true, status: 'running', note: eaStatusText(job), pairs }, 200, headers);
    }
    if (path === '/ea/stop') {
      const q = await request.json().catch(() => ({})), key = await eaJobKey(session.mappingKey), job = await env.ITC_KV.get(key, 'json');
      if (job) { job.status = 'stopped'; job.note = q.closeAll ? 'Stopped · all EA positions closed' : 'Stopped · open positions keep their own TP/SL'; job.lockUntil = 0; await env.ITC_KV.put(key, JSON.stringify(job)); }
      let closed = 0;
      if (q.closeAll) { const positions = await meta('/positions'), mineP = (positions || []).filter(itcMt5Mine); const rs = await Promise.allSettled(mineP.map(x => trade({ actionType: 'POSITION_CLOSE_ID', positionId: String(x.id) }))); closed = rs.filter(x => x.status === 'fulfilled').length; }
      return json({ ok: true, status: 'stopped', closed }, 200, headers);
    }
    if (path === '/ea/status') {
      const job = await env.ITC_KV.get(await eaJobKey(session.mappingKey), 'json');
      if (!job) return json({ ok: true, status: 'none', note: '' }, 200, headers);
      return json({ ok: true, status: job.status, note: eaStatusText(job), pairs: job.pairs, lastRun: job.lastRun || 0, opened: job.opened || 0, snap: job.snap || null }, 200, headers);
    }
    if (path === '/disconnect') {
      const positions = await meta('/positions');
      const mine = (positions || []).filter(itcMt5Mine);
      if (mine.length) throw new Error('Close all ITC Sniper positions before removing this connection. There are ' + mine.length + ' open ITC Sniper position(s).');
      const r = await fetch(mt5ProvisionBase + '/' + encodeURIComponent(accountId), { method: 'DELETE', headers: { 'auth-token': env.METAAPI_TOKEN, accept: 'application/json' } });
      if (!r.ok && r.status !== 404) throw new Error('MetaApi could not remove the cloud connection (' + r.status + ').');
      await env.ITC_KV.delete(session.mappingKey); await env.ITC_KV.delete(tokenKey);
      return json({ ok: true }, 200, headers);
    }
    return json({ ok: false, error: 'Unknown ITC MT5 route.' }, 404, headers);
  } catch (e) { return json({ ok: false, error: e.message || String(e) }, 200, headers); }
}
// ---------------- end V87 MT5 bridge ----------------


// ---------------- ITC EA 24/7 server runner (checks every minute from the Worker's cron) ----------------
// The app stores one job per MT5 account in KV. Every minute the Worker reads 1H and 30m candles, finds the direction the
// indicator wants, and opens small positions (each with its own TP and SL) inside the risk budget. Positions are never
// closed by the runner: they stay until their own take profit / stop loss, or until you press Close all.
// EA_BEGIN
const EA_PAIRS = {
  XAU: { sym: 'frxXAUUSD', mt5: 'XAUUSD', short: 'XAU/USD' }, BTC: { sym: 'cryBTCUSD', mt5: 'BTCUSD', short: 'BTC/USD' },
  GBP: { sym: 'frxGBPUSD', mt5: 'GBPUSD', short: 'GBP/USD' }, V75: { sym: '1HZ75V', mt5: 'Volatility 75 (1s) Index', short: 'V75 (1s)' },
  V100: { sym: 'R_100', mt5: 'Volatility 100 Index', short: 'V100' }
};
const EA_TFS = [3600, 1800];                // the bot trades on 1H and 30m signals only
const EA_MAX_OPEN_PER_RUN = 6, EA_FAIL_LIMIT = 3, EA_MAX_DRAWDOWN = 25;
const eaAtr = (cs, n = 14) => { let s = 0, k = 0; for (let i = Math.max(1, cs.length - n); i < cs.length; i++) { const p = cs[i - 1], c = cs[i]; s += Math.max(c.h - c.l, Math.abs(c.h - p.c), Math.abs(c.l - p.c)); k++; } return k ? s / k : 0; };
function eaPivots(cs, k = 3) {
  const out = [];
  for (let i = k; i < cs.length - k; i++) {
    let hi = true, lo = true;
    for (let j = 1; j <= k; j++) { if (cs[i].h <= cs[i - j].h || cs[i].h <= cs[i + j].h) hi = false; if (cs[i].l >= cs[i - j].l || cs[i].l >= cs[i + j].l) lo = false; }
    if (hi) out.push({ i, p: cs[i].h, t: 'H' }); if (lo) out.push({ i, p: cs[i].l, t: 'L' });
  }
  return out;
}
function eaZones(cs, piv, atr) {
  const pts = piv.filter(x => x.i >= cs.length - 220).sort((a, b) => a.p - b.p), tol = atr * 0.6, cl = [];
  for (const x of pts) { const z = cl[cl.length - 1]; if (z && x.p - z.hi <= tol) { z.hi = x.p; z.n++; } else cl.push({ lo: x.p, hi: x.p, n: 1 }); }
  const pad = atr * 0.15, min = atr * 0.3;
  return cl.filter(z => z.n >= 2).map(z => { let lo = z.lo - pad, hi = z.hi + pad; if (hi - lo < min) { const m = (hi + lo) / 2; lo = m - min / 2; hi = m + min / 2; } return { lo, hi, n: z.n }; });
}
const eaLineAt = (l, i) => l.p1 + l.s * (i - l.i1);
function eaTrendLine(cs, pv, type, atr) {
  pv = pv.filter(x => x.t === type && x.i >= cs.length - 150);
  for (let a = pv.length - 1; a > 0; a--) for (let b = a - 1; b >= Math.max(0, a - 3); b--) {
    const p1 = pv[b], p2 = pv[a]; if (p2.i - p1.i < 6) continue;
    const s = (p2.p - p1.p) / (p2.i - p1.i); let ok = true;
    for (let i = p1.i; i < cs.length; i++) { const v = p1.p + s * (i - p1.i); if (type === 'L' ? cs[i].c < v - atr * 0.25 : cs[i].c > v + atr * 0.25) { ok = false; break; } }
    if (ok) return { i1: p1.i, p1: p1.p, s };
  }
  return null;
}
function eaAnalyze(cs) { const atr = eaAtr(cs), piv = eaPivots(cs); return { atr, zones: eaZones(cs, piv, atr), sup: eaTrendLine(cs, piv, 'L', atr), res: eaTrendLine(cs, piv, 'H', atr) }; }
function eaSignalAt(cs, j) {   // the same BUY/SELL signal as the chart in the app
  const sub = cs.slice(0, j + 1); if (sub.length < 40) return null;
  const a = eaAnalyze(sub), c = sub[j], p = sub[j - 1], atr = a.atr; if (!atr) return null;
  const tol = atr * 0.35, rng = c.h - c.l || 1e-9, body = Math.abs(c.c - c.o), out = [];
  const bull = c.c > c.o && (c.c - c.l) / rng >= 0.6, bear = c.c < c.o && (c.h - c.c) / rng >= 0.6;
  if (bull) {
    a.zones.forEach(z => { if (z.n >= 3 && c.l <= z.hi + tol && c.l >= z.lo - tol * 1.5 && c.c > z.lo) out.push({ side: 'BUY', why: 'Bounce off support zone', q: z.n, sl: Math.min(c.l, z.lo) - atr * 0.2 }); });
    if (a.sup && a.sup.s >= -atr * 0.02) { const v = eaLineAt(a.sup, j); if (c.l <= v + tol && c.l >= v - tol * 1.5 && c.c > v) out.push({ side: 'BUY', why: 'Bounce off rising trend line', q: 2, sl: Math.min(c.l, v) - atr * 0.2 }); }
  }
  if (bear) {
    a.zones.forEach(z => { if (z.n >= 3 && c.h >= z.lo - tol && c.h <= z.hi + tol * 1.5 && c.c < z.hi) out.push({ side: 'SELL', why: 'Rejection at resistance zone', q: z.n, sl: Math.max(c.h, z.hi) + atr * 0.2 }); });
    if (a.res && a.res.s <= atr * 0.02) { const v = eaLineAt(a.res, j); if (c.h >= v - tol && c.h <= v + tol * 1.5 && c.c < v) out.push({ side: 'SELL', why: 'Rejection at falling trend line', q: 2, sl: Math.max(c.h, v) + atr * 0.2 }); }
  }
  if (body >= atr * 0.6) a.zones.filter(z => z.n >= 3).forEach(z => {
    if (c.c > c.o && c.c > z.hi + atr * 0.1 && p.c <= z.hi) out.push({ side: 'BUY', why: 'Breakout above resistance', q: z.n, sl: z.lo });
    if (c.c < c.o && c.c < z.lo - atr * 0.1 && p.c >= z.lo) out.push({ side: 'SELL', why: 'Breakdown below support', q: z.n, sl: z.hi });
  });
  let ema = sub[0].c; const kEma = 2 / 21; for (let i = 1; i < sub.length; i++) ema = sub[i].c * kEma + ema * (1 - kEma);
  const aligned = out.filter(x => x.side === 'BUY' ? c.c >= ema : c.c <= ema);
  if (!aligned.length) return null; aligned.sort((x, y) => y.q - x.q);
  const best = aligned[0], buy = best.side === 'BUY', price = c.c;
  const d = Math.max(0.5 * atr, Math.min(2.5 * atr, Math.abs(price - best.sl)));
  return { ...best, sl: price - (buy ? 1 : -1) * d, i: j, t: c.t, price, atr };
}
function eaEma(cs, n) { const k = 2 / (n + 1); let e = cs[0].c; for (let i = 1; i < cs.length; i++) e = cs[i].c * k + e * (1 - k); return e; }
// Direction for one market: the newest still-valid 1H signal, else 30m, else a clean EMA trend. null = wait for a better moment.
function eaBias(feed1h, feed30) {
  for (const [arr, tf] of [[feed1h, 3600], [feed30, 1800]]) {
    if (!arr || arr.length < 45) continue;
    const price = arr[arr.length - 1].c, last = arr.length - 2;
    for (let j = last; j >= Math.max(40, last - 5); j--) {
      const s = eaSignalAt(arr, j); if (!s) continue;
      const dir = s.side === 'BUY' ? 1 : -1, moved = (price - s.price) * dir;
      if (moved < -0.45 * s.atr || moved > 2 * s.atr) break;                       // broken, or price already ran away
      if (dir > 0 ? price <= s.sl : price >= s.sl) break;
      return { side: s.side, why: s.why, tf, t: s.t, atr: s.atr, price };
    }
  }
  for (const [arr, tf] of [[feed1h, 3600], [feed30, 1800]]) {
    if (!arr || arr.length < 55) continue;
    const closed = arr.slice(0, -1), c = arr[arr.length - 1].c, e20 = eaEma(closed, 20), e50 = eaEma(closed, 50), atr = eaAtr(closed);
    if (!atr) continue;
    if (c >= e20 && e20 >= e50) return { side: 'BUY', why: 'EMA trend', tf, t: 0, atr, price: c };
    if (c <= e20 && e20 <= e50) return { side: 'SELL', why: 'EMA trend', tf, t: 0, atr, price: c };
  }
  return null;
}
// Lot size: risk 0.5% of equity per position at a stop loss of 1 ATR (scaled like a 5m candle); TP1 = 0.25 ATR, TP2 = 0.5 ATR.
function eaPlan(bias, spec, equity, tp2, maxLot) {
  const atr = bias.atr * Math.min(1, Math.sqrt(300 / bias.tf));
  const risk = Math.max(0.5, Math.max(0, equity) * 0.005), step = spec.step || 0.01;
  let lot = Math.floor(risk / (atr * spec.size) / step + 1e-9) * step; lot = Math.min(maxLot, spec.max, Math.max(spec.min, lot)); lot = Number(lot.toFixed(3));
  const money = lot * atr * spec.size;
  if (money > Math.max(risk * 3, equity * 0.03)) return { ok: false, why: 'account too small to trade this market safely' };
  return { ok: true, lot, slD: atr, tpD: atr * (tp2 ? 0.5 : 0.25), risk };
}
// EA_END
async function eaFeed(requests) {   // one public Deriv connection for every market and timeframe that any running job needs
  const out = {}; if (!requests.length) return out;
  const resp = await fetch('https://api.derivws.com/trading/v1/options/ws/public', { headers: { Upgrade: 'websocket' } });
  const ws = resp.webSocket; if (!ws) throw new Error('chart feed unavailable');
  ws.accept();
  await new Promise(resolve => {
    let left = requests.length; const timer = setTimeout(resolve, 12000);
    const done = () => { clearTimeout(timer); resolve(); };
    ws.addEventListener('message', ev => {
      let m; try { m = JSON.parse(ev.data); } catch { return; }
      const r = m.echo_req && requests[Number(m.echo_req.req_id) - 1]; if (!r || r.key in out) return;
      if (Array.isArray(m.candles)) out[r.key] = m.candles.map(c => ({ t: Number(c.epoch), o: +c.open, h: +c.high, l: +c.low, c: +c.close }));
      else if (m.error) out[r.key] = null; else return;
      if (--left <= 0) done();
    });
    ws.addEventListener('close', done); ws.addEventListener('error', done);
    requests.forEach((r, i) => ws.send(JSON.stringify({ ticks_history: r.sym, adjust_start_time: 1, count: 300, end: 'latest', style: 'candles', granularity: r.gran, req_id: i + 1 })));
  });
  try { ws.close(); } catch { /* ignore */ }
  return out;
}
const eaJobKey = async mappingKey => 'itc:ea:job:' + await mt5Sha(mappingKey);
const eaStatusText = job => {
  if (job.status !== 'running') return job.note || 'Stopped';
  const s = job.snap; return (job.note || 'Running') + (s ? ' · equity ' + Number(s.equity).toFixed(2) + ' ' + (s.currency || '') + ' · ' + s.open + ' open' : '');
};
async function eaRunJob(env, job, feed, budget) {
  const meta = (p, b) => { budget.used++; return mt5Meta(env, job.accountId, p, b); };
  const trade = async body => { const r = await meta('/trade', body); if (![10008, 10009].includes(r.numericCode)) throw new Error((r.stringCode || 'Trade rejected') + ': ' + (r.message || '')); return r; };
  const [acct, posAll] = await Promise.all([meta('/account-information'), meta('/positions')]);
  const mine = (posAll || []).filter(itcMt5Mine), equity = Number(acct.equity), free = Number(acct.freeMargin);
  job.snap = { equity, balance: Number(acct.balance), currency: acct.currency, open: mine.length, pnl: Number(mine.reduce((a, p) => a + (Number(p.profit) || 0), 0).toFixed(2)), t: Date.now() };
  if (!job.startEquity) job.startEquity = equity;
  if (equity < job.startEquity * (1 - EA_MAX_DRAWDOWN / 100)) { job.status = 'stopped'; job.note = 'Stopped: equity fell ' + EA_MAX_DRAWDOWN + '% below where the runner started. Open positions keep their own TP/SL.'; return; }
  if (Number.isFinite(free) && Number.isFinite(equity) && free < 0.25 * equity) { job.note = 'Waiting: free margin is low'; return; }
  const maxLot = Number(env.MAX_LOT) || 1;
  const specs = job.specs || (job.specs = {});
  let opened = 0, waiting = [], noteParts = [];
  for (const pair of job.pairs) {
    if (opened >= EA_MAX_OPEN_PER_RUN || budget.used + 4 > budget.limit) break;
    const def = EA_PAIRS[pair], f1 = feed[pair + ':3600'], f30 = feed[pair + ':1800'];
    const bias = eaBias(f1, f30);
    if (!bias) { waiting.push(def.short); continue; }
    if (!specs[pair] || Date.now() - specs[pair].at > 6 * 3600 * 1000) {
      try { const sp = await meta('/symbols/' + encodeURIComponent(def.mt5) + '/specification'); specs[pair] = { at: Date.now(), size: Number(sp.contractSize), min: Number(sp.minVolume), step: Number(sp.volumeStep), max: Number(sp.maxVolume), digits: sp.digits === undefined ? 5 : Number(sp.digits) }; }
      catch (e) { noteParts.push(def.short + ': ' + e.message); continue; }
    }
    const spec = specs[pair], buy = bias.side === 'BUY', dir = buy ? 1 : -1;
    const here = mine.filter(p => p.symbol === def.mt5);
    const riskOf = p => (/BUY/.test(p.type) ? Math.max(0, p.openPrice - p.stopLoss) : Math.max(0, p.stopLoss - p.openPrice)) * p.volume * (spec.size || 1);
    const planA = eaPlan(bias, spec, equity, false, maxLot); if (!planA.ok) { noteParts.push(def.short + ': ' + planA.why); continue; }
    const committed = mine.reduce((a, p) => a + (EA_PAIRS[pair].mt5 === p.symbol ? riskOf(p) : 0), 0) + opened * planA.risk;
    let slots = Math.floor((equity * (job.riskPct / 100) / job.pairs.length - committed + 1e-8) / planA.risk);
    const sameSide = here.filter(p => (/BUY/.test(p.type) ? 'BUY' : 'SELL') === bias.side).sort((a, b) => String(b.time).localeCompare(String(a.time)));
    for (; slots > 0 && opened < EA_MAX_OPEN_PER_RUN && budget.used + 3 <= budget.limit; slots--) {
      let price;
      try { price = await meta('/symbols/' + encodeURIComponent(def.mt5) + '/current-price'); } catch (e) { noteParts.push(def.short + ': ' + e.message); break; }
      const bid = Number(price.bid), ask = Number(price.ask), spread = ask - bid;
      if (!(bid > 0) || !(ask >= bid)) break;
      const ref = sameSide[0], tp2 = ref ? ((buy ? bid : ask) - Number(ref.openPrice)) * dir >= 0.5 * planA.slD : false;
      const pl = tp2 ? eaPlan(bias, spec, equity, true, maxLot) : planA; if (!pl.ok) break;
      if (pl.slD <= spread) { noteParts.push(def.short + ': spread too wide'); break; }
      const entry = buy ? ask : bid, rd = v => Number(v.toFixed(spec.digits));
      try {
        const r = await trade({ actionType: buy ? 'ORDER_TYPE_BUY' : 'ORDER_TYPE_SELL', symbol: def.mt5, volume: pl.lot, stopLoss: rd(entry - dir * pl.slD), takeProfit: rd(entry + dir * pl.tpD), comment: ITC_MT5_TAG, magic: ITC_MT5_MAGIC });
        opened++; job.fails = 0; job.opened = (job.opened || 0) + 1;
        sameSide.unshift({ openPrice: entry, time: new Date().toISOString() });
        if (r && r.positionId) { /* position id is not needed: TP and SL close it */ }
      } catch (e) {
        if (!/market is closed|market closed|spread|stops level|too close|invalid stops|requote|trade disabled|session/i.test(e.message)) {
          job.fails = (job.fails || 0) + 1;
          if (job.fails >= EA_FAIL_LIMIT) { job.status = 'stopped'; job.note = 'Stopped after ' + EA_FAIL_LIMIT + ' rejected orders: ' + e.message; return; }
        }
        noteParts.push(def.short + ': ' + e.message); break;
      }
    }
    job.bias = Object.assign(job.bias || {}, { [pair]: { side: bias.side, why: bias.why, tf: bias.tf } });
  }
  job.snap.open += opened;
  const sides = Object.entries(job.bias || {}).filter(([p]) => job.pairs.includes(p)).map(([p, b]) => EA_PAIRS[p].short + ' ' + b.side).join(', ');
  job.note = noteParts.length ? noteParts.join(' · ') : (opened ? 'Opened ' + opened + ' · ' + sides : (waiting.length ? 'Waiting for a good signal on ' + waiting.join(', ') + (sides ? ' · ' + sides : '') : (sides ? 'Following ' + sides : 'Running')));
}
async function eaRunAll(env, ctxLimit) {
  if (!env.ITC_KV || !env.METAAPI_TOKEN) return;
  const listed = await env.ITC_KV.list({ prefix: 'itc:ea:job:' });
  const jobs = [];
  for (const k of listed.keys.slice(0, 200)) { const j = await env.ITC_KV.get(k.name, 'json'); if (j && j.status === 'running' && !(j.lockUntil > Date.now())) jobs.push({ key: k.name, job: j }); }
  if (!jobs.length) return;
  jobs.sort((a, b) => (a.job.lastRun || 0) - (b.job.lastRun || 0));
  const need = new Map();
  jobs.forEach(({ job }) => job.pairs.forEach(p => EA_TFS.forEach(tf => need.set(p + ':' + tf, { key: p + ':' + tf, sym: EA_PAIRS[p].sym, gran: tf }))));
  let feed = {}; try { feed = await eaFeed([...need.values()]); } catch (e) { console.log('EA feed failed: ' + e.message); }
  const budget = { used: 1, limit: Number(env.EA_SUBREQUESTS) || 45 };
  for (const item of jobs) {
    if (budget.used + 8 > budget.limit) break;
    const { key, job } = item;
    job.lockUntil = Date.now() + 55000; await env.ITC_KV.put(key, JSON.stringify(job));
    try { await eaRunJob(env, job, feed, budget); } catch (e) { job.note = 'Waiting: ' + String(e.message || e).slice(0, 140); }
    job.lastRun = Date.now(); job.lockUntil = 0;
    const fresh = await env.ITC_KV.get(key, 'json');   // the person may have pressed Stop while this run was working
    if (fresh && fresh.status === 'stopped' && job.status === 'running') { job.status = 'stopped'; job.note = fresh.note || 'Stopped'; }
    await env.ITC_KV.put(key, JSON.stringify(job));
  }
}

const itcWorker = {
  async scheduled(event, env, ctx) {
    // The cron now fires every minute for the 24/7 EA; the Telegram signal scanner still runs every 5 minutes.
    if (new Date(event.scheduledTime || Date.now()).getUTCMinutes() % 5 === 0) ctx.waitUntil(runScan(env));
    ctx.waitUntil(eaRunAll(env).catch(e => console.log('EA run failed: ' + (e && e.message))));
  },
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const okSet = allowedOrigins(env);
    const allowed = okSet.has(origin) ? origin : (normOrigin(env.ALLOWED_ORIGIN) || DEFAULT_ORIGIN);
    const headers = {
      'Access-Control-Allow-Origin': allowed,
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-ITC-MT5-Session',
      'Vary': 'Origin',
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store, max-age=0',
      'Pragma': 'no-cache',
      'X-Content-Type-Options': 'nosniff'
    };
    if (origin && !okSet.has(origin)) return json({ error: 'origin_not_allowed', origin, allowed: [...okSet] }, 403, headers);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    const url = new URL(request.url);
    if (url.pathname === '/' && request.method === 'GET') return json({ ok: true, service: 'itc-oauth-bridge', message: 'ITC backend is running. Open /health for details.' }, 200, headers);
    if (url.pathname === '/health' && request.method === 'GET') {
      return json({ ok: true, service: 'itc-oauth-bridge', version: 109, ea_runner: true, reset_demo: true, allowed_origins: [...okSet], redirect_uri: isSet(env.REDIRECT_URI) ? env.REDIRECT_URI : '', client_id_set: isSet(env.DERIV_CLIENT_ID), configured: isSet(env.DERIV_CLIENT_ID) && isSet(env.REDIRECT_URI), admin: Boolean(env.ADMIN_PASSWORD), telegram: Boolean(env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_ID), kv: Boolean(env.ITC_KV), mt5: Boolean(env.METAAPI_TOKEN && env.ITC_KV), ai: isSet(env.ANTHROPIC_API_KEY) || Boolean(env.AI) }, 200, headers);
    }
    if (url.pathname.startsWith('/mt5/')) return mt5Route(request, env, headers, url.pathname.slice(4));
    if (url.pathname === '/ai/bot' && request.method === 'POST') return aiBot(request, env, headers);
    if (url.pathname === '/deriv/accounts' && request.method === 'GET') return derivProxy(request, headers, 'accounts');
    if (url.pathname === '/deriv/otp' && request.method === 'POST') return derivProxy(request, headers, 'otp');
    if (url.pathname === '/deriv/reset-demo' && request.method === 'POST') return derivProxy(request, headers, 'reset');
    if (url.pathname === '/admin/login' && request.method === 'POST') return adminLogin(request, env, headers);
    if (url.pathname === '/admin/send' && request.method === 'POST') return adminSend(request, env, headers);
    if (url.pathname === '/admin/extract' && request.method === 'POST') return extractBots(request, env, headers);
    if (url.pathname === '/signals' && request.method === 'GET') {
      if (!(await checkToken(request, env))) return json({ error: 'unauthorized' }, 401, headers);
      try { return json({ ok: true, signals: await findSignals(env) }, 200, headers); } catch { return json({ error: 'scan_failed' }, 502, headers); }
    }
    if (url.pathname !== '/oauth/token' || request.method !== 'POST') return json({ error: 'not_found' }, 404, headers);
    if (!isSet(env.DERIV_CLIENT_ID) || !isSet(env.REDIRECT_URI)) return json({ error: 'worker_not_configured', error_description: 'Set DERIV_CLIENT_ID and REDIRECT_URI in Worker settings.' }, 500, headers);
    let input;
    try { input = await request.json(); } catch { return json({ error: 'invalid_json' }, 400, headers); }
    if (!input || typeof input.code !== 'string' || typeof input.code_verifier !== 'string' || typeof input.redirect_uri !== 'string') {
      return json({ error: 'invalid_request', error_description: 'Authorization code, PKCE verifier and redirect URI are required.' }, 400, headers);
    }
    if (!input.code.trim() || input.code.length > 4096 || !/^[A-Za-z0-9._~-]{43,128}$/.test(input.code_verifier)) {
      return json({ error: 'invalid_request', error_description: 'Authorization code or PKCE verifier is invalid.' }, 400, headers);
    }
    if (input.redirect_uri !== env.REDIRECT_URI) return json({ error: 'redirect_uri_mismatch', error_description: 'The redirect URI must exactly match the configured registered URI.' }, 400, headers);
    try {
      const form = new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: env.DERIV_CLIENT_ID,
        code: input.code,
        redirect_uri: input.redirect_uri,
        code_verifier: input.code_verifier
      });
      const upstream = await fetch('https://auth.deriv.com/oauth2/token', {
        method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Accept': 'application/json' }, body: form.toString()
      });
      let data;
      try { data = await upstream.json(); } catch { return json({ error: 'invalid_upstream_response', error_description: 'Deriv token endpoint returned an unreadable response.' }, 502, headers); }
      // Do not log or persist authorization codes, verifiers, secrets, or tokens.
      return json(data, upstream.status, headers);
    } catch {
      return json({ error: 'exchange_failed', error_description: 'Could not reach Deriv token endpoint. Check Worker connectivity and configuration; do not share credentials.' }, 502, headers);
    }
  }
};

// Public settings with safe defaults, so the login still works if a dashboard variable is missing, misspelled or not deployed yet.
// (A client ID and a redirect address are public by design. Real secrets such as ADMIN_PASSWORD are never defaulted.)
const PUBLIC_DEFAULTS = { DERIV_CLIENT_ID: '342Wd4IBGzV6S7LJ8MDkH', REDIRECT_URI: 'https://imperium-traders-club.github.io/itcapp/', SITE_URL: 'https://imperium-traders-club.github.io/itcapp/', ALLOWED_ORIGIN: 'https://imperium-traders-club.github.io', TELEGRAM_CHAT_ID: '@IMPTC' };
const withDefaults = env => { const e = Object.assign({}, env); for (const k in PUBLIC_DEFAULTS) if (!isSet(e[k])) e[k] = PUBLIC_DEFAULTS[k]; return e; };
export default {
  scheduled(event, env, ctx) { return itcWorker.scheduled(event, withDefaults(env), ctx); },
  async fetch(request, env, ctx) {
    try { return await itcWorker.fetch(request, withDefaults(env), ctx); }
    catch (e) {
      const allowed = DEFAULT_ORIGIN;
      return new Response(JSON.stringify({ error: 'worker_error', error_description: String((e && e.message) || e) }), { status: 500, headers: { 'Access-Control-Allow-Origin': allowed, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
    }
  }
};
