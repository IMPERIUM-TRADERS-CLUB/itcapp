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
// It starts from the page you type (usually the landing page), then walks the site: sitemap, the pages that look like bot lists, the site's scripts and JSON data, and linked files.
// Every bot found is checked for completeness (all the Deriv root blocks and a balanced XML tree), so a half-built bot is flagged instead of being passed off as a good one.
// A Worker may only make a limited number of outside requests per call (50 on the free plan), so the walk keeps a budget and hands back what it did not reach ("Search more").
const EX_PAGE_MAX = 2500000, EX_XML_MAX = 600000, EX_BOTS_MAX = 60, EX_TOTAL_MAX = 8000000;
const EX_REQUIRED = ['trade_definition', 'trade_definition_market', 'trade_definition_tradetype', 'trade_definition_contracttype', 'trade_definition_candleinterval', 'trade_definition_restartbuysell', 'trade_definition_restartonerror', 'trade_definition_tradeoptions', 'before_purchase', 'purchase', 'during_purchase', 'after_purchase'];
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
async function exGet(u, max, ctx) {   // follows redirects by hand so every hop is checked again; every request is counted against the budget
  for (let hop = 0; hop < 4 && u; hop++) {
    if (ctx.budget <= 0) { ctx.exhausted = true; return null; }
    ctx.budget--;
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 8000);
    try {
      const res = await fetch(u.href, { redirect: 'manual', signal: ctl.signal, headers: { 'User-Agent': 'Mozilla/5.0 (compatible; ITC-BotExtractor/2.0)', 'Accept': 'text/html,application/xml,application/json,text/plain,*/*' } });
      const loc = res.headers.get('Location');
      if (res.status >= 300 && res.status < 400 && loc) { let next = null; try { next = exSafeUrl(new URL(loc, u).href); } catch { /* bad redirect */ } u = next; continue; }
      if (!res.ok) return null;
      ctx.fetched.add(u.href);
      const ct = (res.headers.get('Content-Type') || '').toLowerCase();
      if (/\.(zip|gz)(\?|$)/i.test(u.pathname) || /zip|gzip/.test(ct)) { const buf = new Uint8Array(await res.arrayBuffer()); return { url: u, text: '', bin: buf.length <= 6000000 ? buf : null }; }
      return { url: u, text: await exRead(res, max) };
    } catch { return null; } finally { clearTimeout(timer); }
  }
  return null;
}
// ---- text helpers: bots hide inside JavaScript strings, JSON and HTML, each escaped differently ----
const exJsUnescape = t => t.replace(/\\(u[0-9a-fA-F]{4}|x[0-9a-fA-F]{2}|[nrt"'\/\\`])/g, (m, c) => c[0] === 'u' || c[0] === 'x' ? String.fromCharCode(parseInt(c.slice(1), 16)) : c === 'n' ? '\n' : c === 't' ? '\t' : c === 'r' ? '' : c);
const exHtmlUnescape = t => t.replace(/&(lt|gt|quot|apos|amp|#\d+|#x[0-9a-fA-F]+);/g, (m, c) => c === 'lt' ? '<' : c === 'gt' ? '>' : c === 'quot' ? '"' : c === 'apos' ? "'" : c === 'amp' ? '&' : String.fromCharCode(c[1] === 'x' ? parseInt(c.slice(2), 16) : parseInt(c.slice(1), 10)));
function exVariants(text) {
  const out = [text];
  if (/\\(u003[cC]|x3[cC]|["'\/n])/.test(text) && /xml/i.test(text)) out.push(exJsUnescape(text));
  if (/&(lt|#60|#x3[cC]);\s*xml/i.test(text)) out.push(exHtmlUnescape(text));
  return out;
}
// ---- completeness: a real Deriv bot has every root block and a well-formed tree ----
function exCheck(xml) {
  const types = new Set(); let m; const re = /<block\b[^>]*?\btype\s*=\s*"([^"]+)"/g;
  while ((m = re.exec(xml))) types.add(m[1]);
  const missing = EX_REQUIRED.filter(t => !types.has(t));
  const stack = []; let ok = true, tag; const tre = /<(\/?)([A-Za-z_][\w:.-]*)\b[^>]*?(\/?)>/g;
  while ((tag = tre.exec(xml))) {
    if (tag[3]) continue;                                   // <field/> style: self-closing
    if (!tag[1]) stack.push(tag[2]);
    else if (stack.pop() !== tag[2]) { ok = false; break; }
  }
  if (stack.length) ok = false;
  const blocks = (xml.match(/<block\b/g) || []).length;
  return { complete: ok && !missing.length, wellFormed: ok, missing, blocks };
}
const exIsXmlBot = t => /<xml[\s>]/i.test(t) && /<\/xml>\s*$/i.test(t.trim()) && /<block[\s>]/i.test(t) && /trade_definition|before_purchase|is_dbot/i.test(t);
function exRefs(text) {   // every "something.xml" (or .json) written anywhere in a page, a script or a JSON file
  const out = new Set(), low = text.toLowerCase();
  for (const ext of ['.xml', '.json']) {
    let i = 0;
    while ((i = low.indexOf(ext, i)) !== -1 && out.size < 400) {
      const L = ext.length; let s = i; while (s > 0 && i - s < 300 && !/[\s"'`()<>=,;\\]/.test(text[s - 1])) s--;
      const q = Math.max(text.lastIndexOf('"', i), text.lastIndexOf("'", i), text.lastIndexOf('`', i));   // names with spaces: take everything after the opening quote
      if (q >= 0 && q < s && i - q < 200 && !/[<>=\n\r{}]/.test(text.slice(q + 1, i))) s = q + 1;
      let e = i + L; const next = text[e];
      if (next && /[A-Za-z0-9_-]/.test(next)) { i = e; continue; }
      if (next === '?') while (e < text.length && e - i < 200 && !/[\s"'`()<>\\]/.test(text[e])) e++;
      const ref = text.slice(s, e); i += L;
      if (ref.length > L && !/[{}$]/.test(ref) && !/^xmlns/i.test(ref) && !/^package(-lock)?\.json$|^manifest\.json$|^tsconfig|^composer\.json$/i.test(ref.split('/').pop())) out.add(ref);
    }
  }
  return [...out];
}
function exInline(text) {   // bots written straight into a page or script (plain, JS/JSON-escaped, HTML-escaped or base64)
  const found = []; let partial = 0;
  const scan = t => {
    let i = 0;
    while ((i = t.indexOf('<xml', i)) !== -1 && found.length < EX_BOTS_MAX) {
      if (!/[\s>]/.test(t[i + 4] || '')) { i += 4; continue; }
      const end = t.indexOf('</xml>', i); if (end === -1) { partial++; break; }
      const nextOpen = t.indexOf('<xml', i + 4);
      if (nextOpen !== -1 && nextOpen < end) { partial++; i = nextOpen; continue; }   // this one was cut off before its end
      const xml = t.slice(i, end + 6); i = end + 6;
      if (xml.length <= EX_XML_MAX && exIsXmlBot(xml)) found.push(xml);
    }
  };
  for (const v of exVariants(text)) scan(v);
  const b64 = /data:(?:application|text)\/xml(?:;[\w=-]+)*;base64,([A-Za-z0-9+\/=]{200,})/g; let m;
  while ((m = b64.exec(text)) && found.length < EX_BOTS_MAX) { try { const x = atob(m[1]); if (exIsXmlBot(x)) found.push(x); } catch { /* not base64 */ } }
  return { found, partial };
}
const exScripts = html => { const out = []; const re = /<script[^>]+src\s*=\s*["']([^"']+)["']/gi; let m; while ((m = re.exec(html)) && out.length < 40) out.push(m[1]); return out; };
const exChunks = js => { const out = new Set(); const re = /["'`]((?:\.{0,2}\/)?[\w@%.\/-]{3,140}\.js)["'`]/g; let m; while ((m = re.exec(js)) && out.size < 80) if (/bot|librar|data|strateg|free|xml|template|collection|catalog/i.test(m[1]) && !/node_modules|jquery|bootstrap|analytics|gtag|polyfill/i.test(m[1])) out.add(m[1]); return [...out]; };
function exInfo(xml, fallbackName) {
  const f = n => { const m = xml.match(new RegExp('name="' + n + '"[^>]*>([^<]*)<')); return m ? m[1].trim() : ''; };
  return { name: fallbackName, market: f('SYMBOL_LIST'), trade: f('TRADETYPE_LIST'), contract: f('TYPE_LIST') };
}
const exNameFrom = ref => { let n = ref.split('?')[0].split('/').pop() || 'bot.xml'; try { n = decodeURIComponent(n); } catch { /* keep */ } return n.replace(/\.(xml|json|js|html?)$/i, '').replace(/[_]+/g, ' ').trim().slice(0, 60) || 'Bot'; };
function exAnchors(html) {   // every link on a page, with its visible text
  const out = []; const re = /<a\b[^>]*?href\s*=\s*["']([^"'#]+)["'][^>]*>([\s\S]{0,160}?)<\/a>/gi; let m;
  while ((m = re.exec(html)) && out.length < 600) out.push({ href: m[1].trim().replace(/&amp;/g, '&'), text: m[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() });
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
const exWanted = t => /bot|xml|download|free|librar|strateg|dbot|template|robot|collection|catalog|store|market|premium|vip|signal|page[=\/-]?\d|p=\d/i.test(t);
const exNextPages = (html, base) => {   // rel=next, "Next", "›", and numbered pagination links of a list
  const out = []; for (const a of exAnchors(html)) { if (/^(next|older|more|load more|show more|›|»|>|\d{1,2})$/i.test(a.text) || /[?&\/](page|p|paged)[=\/-]?\d+/i.test(a.href)) { try { const u = exSafeUrl(new URL(a.href, base).href); if (u) out.push(u.href); } catch { /* skip */ } } }
  const rn = /<link[^>]+rel=["']next["'][^>]*href=["']([^"']+)["']/i.exec(html); if (rn) { try { const u = exSafeUrl(new URL(rn[1], base).href); if (u) out.unshift(u.href); } catch { /* skip */ } }
  return out.slice(0, 12);
};

// ---- smarter finding (v260): zip archives, compressed data, base64 / JSON-wrapped bots, and a site's own data calls ----
async function exInflate(bytes, format) {   // 'deflate-raw' for zip entries, 'gzip' for .gz
  const ds = new DecompressionStream(format), w = ds.writable.getWriter(); w.write(bytes); w.close();
  const reader = ds.readable.getReader(), parts = []; let n = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; n += value.length; if (n > 3000000) { try { await reader.cancel(); } catch { /* ignore */ } break; } parts.push(value); }
  const out = new Uint8Array(Math.min(n, 3000000)); let o = 0; for (const p of parts) { out.set(p.subarray(0, Math.min(p.length, out.length - o)), o); o += p.length; if (o >= out.length) break; }
  return out;
}
async function exUnzip(buf) {   // returns [{ name, text }] for every .xml / .json entry of a zip (stored or deflated)
  const b = new Uint8Array(buf), dv = new DataView(b.buffer, b.byteOffset, b.byteLength), out = [], dec = new TextDecoder();
  let eocd = -1; for (let i = b.length - 22; i >= Math.max(0, b.length - 70000); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) return out;
  let n = dv.getUint16(eocd + 10, true), p = dv.getUint32(eocd + 16, true);
  for (let k = 0; k < n && k < 120 && p + 46 <= b.length; k++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nlen = dv.getUint16(p + 28, true), elen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true), lho = dv.getUint32(p + 42, true);
    const name = dec.decode(b.subarray(p + 46, p + 46 + nlen)); p += 46 + nlen + elen + clen;
    if (!/\.(xml|json)$/i.test(name) || /^__MACOSX|\/\.|node_modules/.test(name) || csize > 1500000 || lho + 30 > b.length) continue;
    const lnl = dv.getUint16(lho + 26, true), lel = dv.getUint16(lho + 28, true), start = lho + 30 + lnl + lel, raw = b.subarray(start, start + csize);
    try { const data = method === 0 ? raw : method === 8 ? await exInflate(raw, 'deflate-raw') : null; if (data) out.push({ name: name.split('/').pop(), text: dec.decode(data) }); } catch { /* damaged entry */ }
  }
  return out;
}
function exDecodeB64(str) { try { const bin = atob(str.replace(/\s+/g, '')); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; } catch { return null; } }
async function exHidden(text) {   // bots hidden as base64 (plain or gzip) in strings and JSON values
  const found = [], re = /["'`]([A-Za-z0-9+\/]{180,}={0,2})["'`]/g; let m, tries = 0;
  while ((m = re.exec(text)) && found.length < 30 && tries < 40) {
    tries++; const u = exDecodeB64(m[1]); if (!u) continue;
    let t = ''; try { if (u[0] === 0x1f && u[1] === 0x8b) t = new TextDecoder().decode(await exInflate(u, 'gzip')); else t = new TextDecoder().decode(u); } catch { continue; }
    if (exIsXmlBot(t.trim())) found.push(t.trim());
  }
  return found;
}
function exJsonBots(text) {   // JSON lists like [{ "name": "Over 2", "xml": "<xml ...>" }]: keep the name the site gave each bot
  const out = []; let j; try { j = JSON.parse(text); } catch { return out; }
  const walk = (v, name, depth) => {
    if (out.length >= EX_BOTS_MAX || depth > 6 || v == null) return;
    if (typeof v === 'string') { const t = v.trim(); if (t.length > 300 && exIsXmlBot(t)) out.push({ name, xml: t }); return; }
    if (Array.isArray(v)) { v.forEach(x => walk(x, name, depth + 1)); return; }
    if (typeof v === 'object') { const nm = String(v.name || v.title || v.label || v.botName || v.bot_name || name || '').slice(0, 70); for (const k of Object.keys(v)) walk(v[k], nm || k, depth + 1); }
  };
  walk(j, '', 0); return out;
}
// a site's own data calls: addresses its scripts fetch, and api paths that usually list bots
function exApiCalls(js, base) {
  const out = new Set(), re = /(?:fetch|axios\.get|\.get|\.ajax|XMLHttpRequest[^;]{0,60}open)\s*\(\s*(?:["'`](?:GET|get)["'`]\s*,\s*)?["'`]((?:https?:)?\/[\w@%.\/\-?=&:]{2,160})["'`]/g; let m;
  while ((m = re.exec(js)) && out.size < 40) { const p = m[1]; if (/\.(png|jpe?g|gif|svg|css|woff2?|ico|map|mp4|mp3)(\?|$)/i.test(p) || /analytics|gtag|pixel|sentry|hotjar|facebook|google|doubleclick|telemetry|track/i.test(p)) continue; if (/bot|strateg|librar|catalog|download|file|asset|item|product|template|list|collection|data|content|post|api|json/i.test(p)) { try { const u = exSafeUrl(new URL(p, base).href); if (u) out.add(u.href); } catch { /* skip */ } } }
  return [...out];
}
const exAsset = p => /\.(png|jpe?g|gif|svg|webp|ico|css|js|pdf|mp4|mp3|zip|woff2?|ttf|map)(\?|$)/i.test(p);
const exNoise = u => /\/(sitemap|feed|rss|opensearch|crossdomain|browserconfig)[^/]*\.xml/i.test(u) || /\/(wp-json|xmlrpc|cdn-cgi)\b/i.test(u);
// EX_END
async function extractBots(request, env, headers) {
  if (!(await checkToken(request, env))) return json({ error: 'unauthorized' }, 401, headers);
  let body = {}; try { body = await request.json(); } catch { /* bad json */ }
  const start = exSafeUrl(typeof body.url === 'string' ? body.url.slice(0, 300) : '');
  if (!start) return json({ error: 'bad_url' }, 400, headers);
  const ctx = { budget: Math.max(10, Math.min(900, Number(env.EX_SUBREQUESTS) || 46)), exhausted: false, fetched: new Set() };
  const bots = [], keys = new Map(), pagesSeen = new Set(), queued = new Set(), todo = [];   // todo: absolute file/page urls still to look at
  let total = 0, partial = 0, scripts = 0, pageCount = 0;
  const addBot = (xml, name, from) => {
    xml = xml.trim(); const key = xml.length + ':' + xml.slice(0, 120) + xml.slice(-120), chk = exCheck(xml);
    if (keys.has(key) || bots.length >= EX_BOTS_MAX || total + xml.length > EX_TOTAL_MAX) return;
    const sig = xml.replace(/\s+/g, '').slice(0, 400);
    if (!chk.complete && bots.some(b => b.complete && b.xml.replace(/\s+/g, '').slice(0, 400) === sig)) return;
    keys.set(key, true); total += xml.length;
    bots.push({ ...exInfo(xml, name), file: name.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').slice(0, 60) + '.xml', from, size: xml.length, xml, complete: chk.complete, wellFormed: chk.wellFormed, missing: chk.missing });
  };
  const queue = (href, base, front) => { try { let u = exSafeUrl(new URL(href, base).href); if (!u) return; u = exRewrite(u); if (!u || exNoise(u.href) || queued.has(u.href) || ctx.fetched.has(u.href)) return; queued.add(u.href); front ? todo.unshift(u.href) : todo.push(u.href); } catch { /* skip */ } };
  const nameHints = new Map();   // absolute .xml url -> the words the site uses for that bot
  const hintNames = (text, base) => { for (const a of exAnchors(text)) { if (!/\.xml(\?|$)/i.test(a.href)) continue; const label = a.text.replace(/\b(download|free|xml|get|click here|bot file)\b/gi, ' ').replace(/\s+/g, ' ').trim(); if (label.length < 3 || label.length > 70) continue; try { const u = exSafeUrl(new URL(a.href, base).href); if (u) nameHints.set(u.href.split('?')[0], label); } catch { /* skip */ } } };
  const pending = [];   // async work (unzip, inflate, base64) started by handle(); awaited before the answer is built
  const handle = (src, text, bases, bin) => {
    if (bin) { pending.push((async () => { try { const u = new Uint8Array(bin); let files = [];
      if (u[0] === 0x50 && u[1] === 0x4b) files = await exUnzip(u);
      else if (u[0] === 0x1f && u[1] === 0x8b) files = [{ name: exNameFrom(src.pathname), text: new TextDecoder().decode(await exInflate(u, 'gzip')) }];
      files.forEach(f => { const t = f.text.trim(); if (exIsXmlBot(t)) addBot(t, f.name.replace(/\.xml$/i, '') || exNameFrom(src.pathname), src.hostname + ' (zip)'); else exJsonBots(t).forEach(b => addBot(b.xml, b.name || f.name, src.hostname + ' (zip)')); }); } catch { /* not a readable archive */ } })()); return; }
    pending.push(exHidden(text).then(list => list.forEach((x, i) => addBot(x, exNameFrom(src.pathname) + (list.length > 1 ? ' ' + (i + 1) : ''), src.hostname))).catch(() => {}));
    let jsonDone = false;
    if (/\.json(\?|$)/i.test(src.pathname) || /^\s*[\[{]/.test(text)) { const jb = exJsonBots(text); jb.forEach(b => addBot(b.xml, b.name || exNameFrom(src.pathname), src.hostname)); jsonDone = jb.length > 0; }
    if (/\.js(\?|$)/i.test(src.pathname)) exApiCalls(text, src.href).forEach(h => { if (todo.length < 400) queue(h, src.href); });
    hintNames(text, src.href);
    const t = text.trim();
    if (exIsXmlBot(t)) { addBot(t, nameHints.get(src.href.split('?')[0]) || exNameFrom(src.pathname), src.hostname); return; }
    if (jsonDone) { for (const ref of exRefs(text)) for (const b of bases) queue(ref, b, /\.xml(\?|$)/i.test(ref)); return; }
    const r = exInline(text); partial += r.partial;
    r.found.forEach((xml, i) => addBot(xml, exNameFrom(src.pathname) + (r.found.length > 1 ? ' ' + (i + 1) : ''), src.hostname));
    for (const ref of exRefs(text)) for (const b of bases) queue(ref, b, /\.xml(\?|$)/i.test(ref));
    for (const a of exAnchors(text)) if (/\.(zip|gz)(\?|$)/i.test(a.href)) for (const b of bases) queue(a.href, b, true);
  };
  // "Search more": the browser hands back the addresses that were not reached last time
  const given = Array.isArray(body.queue) ? body.queue.slice(0, 300).map(x => exSafeUrl(String(x))).filter(Boolean) : [];
  let origin = start.origin, landing = null;
  if (given.length) { given.forEach(u => queue(u.href, start.href)); }
  else {
    landing = await exGet(start, EX_PAGE_MAX, ctx);
    if (!landing) return json({ error: 'site_unreachable' }, 502, headers);
    origin = landing.url.origin; pagesSeen.add(landing.url.href); pageCount++;
    handle(landing.url, landing.text, [landing.url.href], landing.bin);
    // 1) the sitemap tells us every page on the site
    const sm = await exGet(exSafeUrl(origin + '/sitemap.xml'), 600000, ctx), smPages = [];
    if (sm && /<(urlset|sitemapindex)/i.test(sm.text)) {
      let locs = [...sm.text.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map(m => m[1].replace(/&amp;/g, '&'));
      if (/<sitemapindex/i.test(sm.text)) {
        const subs = locs.filter(l => /post|page|bot|download|product|free|strateg/i.test(l)).slice(0, 2);
        for (const s of subs) { const r = await exGet(exSafeUrl(s), 600000, ctx); if (r) locs = locs.concat([...r.text.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map(m => m[1].replace(/&amp;/g, '&'))); }
      }
      locs.forEach(l => { const u = exSafeUrl(l); if (u && u.origin === origin && exWanted(u.pathname) && !exAsset(u.pathname) && !exNoise(u.href)) smPages.push(u.href); });
    }
    // 2) the landing page's own links that look like bot lists, plus the sitemap's
    const pages = [];
    const addPage = (href, base) => { try { const u = exSafeUrl(new URL(href, base).href); if (u && u.origin === origin && !exAsset(u.pathname) && !pagesSeen.has(u.href) && !pages.includes(u.href) && pages.length < 24) pages.push(u.href); } catch { /* skip */ } };
    const hubs = [], repos = new Set();
    for (const a of exAnchors(landing.text)) {
      let u = null; try { u = exSafeUrl(new URL(a.href, landing.url.href).href); } catch { /* skip */ }
      if (!u) continue;
      if (u.origin === origin) { if (exWanted(a.href + ' ' + a.text)) addPage(a.href, landing.url.href); }
      else if (exHub(u.hostname.toLowerCase())) { const repo = exGithubRepo(u); if (repo) repos.add(repo.join('/')); else if (hubs.length < 40) hubs.push(u.href); }
    }
    smPages.slice(0, 10).forEach(l => addPage(l, origin));
    if (pages.length < 2) ['/free-bots', '/bots', '/freebots', '/downloads', '/deriv-bots', '/strategies'].forEach(p => addPage(p, origin));   // nothing obvious linked: try the usual places
    // 3) read those pages; their links lead one level further (page 2, 3 ... of a list, or a single bot's page)
    const got = (await Promise.all(pages.slice(0, 12).map(h => exGet(exSafeUrl(h), EX_PAGE_MAX, ctx)))).filter(Boolean), more = [];
    got.forEach(r => { pagesSeen.add(r.url.href); pageCount++; handle(r.url, r.text, [r.url.href], r.bin); for (const a of exAnchors(r.text)) { try { const u = exSafeUrl(new URL(a.href, r.url.href).href); if (!u) continue; if (u.origin === origin && exWanted(a.href + ' ' + a.text) && !exAsset(u.pathname) && !pagesSeen.has(u.href) && !pages.includes(u.href) && more.length < 8) more.push(u.href); else if (exHub(u.hostname.toLowerCase())) { const repo = exGithubRepo(u); if (repo) repos.add(repo.join('/')); else if (hubs.length < 60) hubs.push(u.href); } } catch { /* skip */ } } });
    pages.slice(12).concat(more).forEach(h => queue(h, origin));
    got.concat([landing]).forEach(r => exNextPages(r.text, r.url.href).forEach(h => { try { const u = exSafeUrl(h); if (u && u.origin === origin && !exAsset(u.pathname)) queue(h, origin); } catch { /* skip */ } }));
    // 4) scripts and JSON data of the pages read so far: modern sites keep their bot lists there
    const scriptSet = new Set(), allTexts = [landing, ...got];
    allTexts.forEach(r => exScripts(r.text).forEach(s => { try { const u = exSafeUrl(new URL(s, r.url.href).href); if (u && u.origin === origin) scriptSet.add(u.href); } catch { /* skip */ } }));
    ['bots.json', 'bots-src/bots.json', 'bots/index.json', 'api/bots', 'data/bots.json'].forEach(p => { const u = exSafeUrl(origin + '/' + p); if (u) scriptSet.add(u.href); });
    const sgot = (await Promise.all([...scriptSet].slice(0, 14).map(h => exGet(exSafeUrl(h), EX_PAGE_MAX, ctx)))).filter(Boolean), chunkUrls = [];
    sgot.forEach(r => { scripts++; handle(r.url, r.text, [r.url.href, landing.url.href], r.bin); if (/\.js(\?|$)/i.test(r.url.pathname)) exChunks(r.text).forEach(c => { try { const u = exSafeUrl(new URL(c, r.url.href).href); if (u && u.origin === origin && !scriptSet.has(u.href) && chunkUrls.length < 8) chunkUrls.push(u.href); } catch { /* skip */ } }); });
    (await Promise.all(chunkUrls.map(h => exGet(exSafeUrl(h), EX_PAGE_MAX, ctx)))).filter(Boolean).forEach(r => { scripts++; handle(r.url, r.text, [r.url.href, landing.url.href], r.bin); });
    // 5) GitHub repositories: list every .xml file in them
    for (const full of [...repos].slice(0, 3)) {
      const t = await exGet(exSafeUrl('https://api.github.com/repos/' + full + '/git/trees/HEAD?recursive=1'), EX_PAGE_MAX, ctx);
      if (!t) continue;
      try { (JSON.parse(t.text).tree || []).filter(f => /\.xml$/i.test(f.path) && f.type === 'blob').slice(0, 60).forEach(f => queue('https://raw.githubusercontent.com/' + full + '/HEAD/' + f.path.split('/').map(encodeURIComponent).join('/'), origin)); } catch { /* not json */ }
    }
    hubs.forEach(h => queue(h, origin));
  }
  // 6) fetch what was queued: bot files first, then pages and data files, in small parallel batches until the budget is used
  const rank = h => /\.(zip|gz)(\?|$)/i.test(h) ? -1 : /\.xml(\?|$)/i.test(h) ? 0 : /\.json(\?|$)/i.test(h) ? 1 : 2;
  while (todo.length && ctx.budget > 0 && bots.length < EX_BOTS_MAX) {
    todo.sort((a, b) => rank(a) - rank(b));
    const batch = todo.splice(0, Math.min(8, ctx.budget));
    const res = await Promise.all(batch.map(h => exGet(exSafeUrl(h), /\.xml(\?|$)/i.test(h) ? EX_XML_MAX : EX_PAGE_MAX, ctx)));
    res.forEach(r => { if (!r) return; const isPage = /\.(html?|php|aspx?)$|\/[^./]*$/i.test(r.url.pathname) && !/\.(xml|json)$/i.test(r.url.pathname); if (isPage) { pageCount++; if (r.url.origin === origin) exNextPages(r.text, r.url.href).forEach(h => { if (todo.length < 400) queue(h, origin); }); } handle(r.url, r.text, [r.url.href], r.bin); });
    await Promise.all(pending.splice(0));
  }
  await Promise.all(pending.splice(0));
  bots.sort((a, b) => Number(b.complete) - Number(a.complete));
  const remaining = todo.slice(0, 200);
  return json({ ok: true, site: origin, bots, remaining, exhausted: ctx.exhausted || remaining.length > 0, checked: { pages: pageCount, scripts, files: ctx.fetched.size, partial } }, 200, headers);
}

// ---- ITC EA download: the team gives a buyer an authorization code in the community; the right code unlocks the download link ----
// Set two secrets on the Worker: EA_AUTH_CODES (one or more codes, separated by commas or new lines) and EA_DOWNLOAD_URL (the https link to the EA package).
// Delete a code from EA_AUTH_CODES to stop it working. The link is only ever sent after a correct code, and wrong guesses are limited per person.
async function eaLicense(request, env, headers) {
  if (!env.EA_AUTH_CODES || !env.EA_DOWNLOAD_URL) return json({ error: 'not_ready' }, 503, headers);
  let body = {}; try { body = await request.json(); } catch { /* bad json */ }
  const code = typeof body.code === 'string' ? body.code.trim().slice(0, 64) : '';
  if (!code) return json({ error: 'missing_code' }, 400, headers);
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown', key = 'ea:lic:' + await mt5Sha(ip) + ':' + Math.floor(Date.now() / 600000);
  const tries = env.ITC_KV ? Number(await env.ITC_KV.get(key)) || 0 : 0;
  if (tries >= 8) return json({ error: 'too_many' }, 429, headers);
  const given = await mt5Sha(code); let ok = false;
  for (const v of String(env.EA_AUTH_CODES).split(/[\n,]+/).map(x => x.trim()).filter(Boolean)) if (await mt5Sha(v) === given) ok = true;   // compare fingerprints, never the codes themselves
  if (!ok) { if (env.ITC_KV) await env.ITC_KV.put(key, String(tries + 1), { expirationTtl: 700 }); return json({ error: 'wrong_code' }, 403, headers); }
  const link = String(env.EA_DOWNLOAD_URL).trim();
  if (!/^https:\/\//i.test(link)) return json({ error: 'not_ready' }, 503, headers);
  return json({ ok: true, url: link, file: String(env.EA_FILE_NAME || 'ITC-EA.ex5').slice(0, 80) }, 200, headers);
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
const ITC_MT5_ALLOWED_SYMBOLS = new Set(['XAUUSD', 'BTCUSD', 'ETHUSD', 'EURUSD', 'GBPUSD', 'USDJPY', 'Volatility 25 (1s) Index', 'Volatility 50 (1s) Index', 'Volatility 75 (1s) Index', 'Volatility 100 (1s) Index', 'Volatility 100 Index']);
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
      const riskPct = Math.min(30, Math.max(1, Number(q.riskPct) || 20)), tf = [300, 900, 1800, 3600].includes(Number(q.tf)) ? Number(q.tf) : 0;   // V122: 0 = Auto (the bot picks and sticks with the best timeframe), or the one the person chose
      const tpUser = Math.min(100, Math.max(0, Number(q.tpMoney) || 0)), slUser = Math.min(100, Math.max(0, Number(q.slMoney) || 0));   // optional dollar take profit / stop loss per trade (0 = automatic); the lot stays automatic
      const riskLevel = ['low', 'med', 'high'].includes(String(q.riskLevel)) ? String(q.riskLevel) : 'med', lotUser = Math.min(Number(env.MAX_LOT) || 1, Math.max(0, Number(q.lot) || 0));   // Low / Medium / High risk, or the person's own lot size (0 = the bot sizes it)
      const entry = q.entry === 'wait' ? 'wait' : 'instant';   // how the EA starts: right away, or only on a new signal
      const qz = q.quiet && Number.isFinite(Number(q.quiet.from)) && Number.isFinite(Number(q.quiet.to)) ? { from: Math.min(1439, Math.max(0, Math.round(Number(q.quiet.from)))), to: Math.min(1439, Math.max(0, Math.round(Number(q.quiet.to)))), tz: Math.min(840, Math.max(-840, Math.round(Number(q.quiet.tz) || 0))) } : null;   // quiet hours: no new trades in this window
      const newsList = (Array.isArray(q.news) ? q.news : []).slice(0, 20).map(e => ({ name: String((e && e.name) || 'News').replace(/[^\w .\-]/g, '').slice(0, 30) || 'News', at: Math.round(Number(e && e.at)) || 0, before: Math.min(240, Math.max(0, Math.round(Number(e && e.before)) || 15)), after: Math.min(240, Math.max(0, Math.round(Number(e && e.after)) || 15)) })).filter(e => e.at > Date.now() - 86400000);   // news pause (NFP, FOMC, CPI ...)
      const alertChat = /^-?\d{5,20}$/.test(String(q.alertChat || '').trim()) ? String(q.alertChat).trim() : '';   // optional Telegram chat for trade alerts
      const job = { v: 3, tf, tpUser, slUser, riskLevel, lotUser, entry, instDone: {}, quiet: qz, news: newsList, alertChat, events: [], known: {}, autoTf: {}, accountId, login: session.login, pairs, riskPct, status: 'running', startedAt: Date.now(), startEquity: 0, fails: 0, opened: 0, note: 'Scalper starting · ' + (tf ? EA_TF_NAME[tf] + ' timeframe' : 'Auto timeframe') + (tpUser || slUser ? ' · your take profit / stop loss' : '') + ' · the first check happens within a minute', bias: {}, specs: {}, snap: null, lastRun: 0, lockUntil: 0 };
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
      return json({ ok: true, status: job.status, note: eaStatusText(job), pairs: job.pairs, lastRun: job.lastRun || 0, opened: job.opened || 0, snap: job.snap || null, events: (job.events || []).slice(-30) }, 200, headers);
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
const EA_PAIRS = {   // the 24/7 server runner (USD/JPY stays in the app only: its yen quote needs its own risk maths)
  XAU: { sym: 'frxXAUUSD', mt5: 'XAUUSD', short: 'XAU/USD' }, BTC: { sym: 'cryBTCUSD', mt5: 'BTCUSD', short: 'BTC/USD' }, ETH: { sym: 'cryETHUSD', mt5: 'ETHUSD', short: 'ETH/USD' },
  EUR: { sym: 'frxEURUSD', mt5: 'EURUSD', short: 'EUR/USD' }, GBP: { sym: 'frxGBPUSD', mt5: 'GBPUSD', short: 'GBP/USD' },
  V25: { sym: '1HZ25V', mt5: 'Volatility 25 (1s) Index', short: 'V25 (1s)' }, V50: { sym: '1HZ50V', mt5: 'Volatility 50 (1s) Index', short: 'V50 (1s)' },
  V75: { sym: '1HZ75V', mt5: 'Volatility 75 (1s) Index', short: 'V75 (1s)' }, V100: { sym: '1HZ100V', mt5: 'Volatility 100 (1s) Index', short: 'V100 (1s)' }
};
const EA_TFS = [3600, 1800];                // jobs started before the timeframe picker used both of these
const EA_TF_CHOICES = [300, 900, 1800, 3600, 14400], EA_TF_NAME = { 300: '5m', 900: '15m', 1800: '30m', 3600: '1H', 14400: '4H' };   // a job now trades ONE timeframe, chosen by the person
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
  // QUALITY FILTER (v265), the same as the chart in the app: only trending markets give a signal (straight-line travel over 20 candles >= 0.30, and the 20-EMA leaning the signal's way by 0.08 ATR over 5 candles)
  if (sub.length > 30) {
    const n = 20, last = sub.length - 1; let path = 0; for (let i = last - n + 1; i <= last; i++) path += Math.abs(sub[i].c - sub[i - 1].c);
    const effRatio = path ? Math.abs(sub[last].c - sub[last - n].c) / path : 0;
    let e1 = sub[0].c, e0 = sub[0].c; const kk = 2 / 21; for (let i = 1; i <= last; i++) { e1 = sub[i].c * kk + e1 * (1 - kk); if (i === last - 5) e0 = e1; }
    const dirQ = aligned[0].side === 'BUY' ? 1 : -1;
    if (effRatio < 0.30 || dirQ * (e1 - e0) < 0.08 * atr) return null;
  }
  const best = aligned[0], buy = best.side === 'BUY', price = c.c;
  const d = Math.max(0.5 * atr, Math.min(2.5 * atr, Math.abs(price - best.sl)));
  return { ...best, sl: price - (buy ? 1 : -1) * d, i: j, t: c.t, price, atr };
}
function eaEma(cs, n) { const k = 2 / (n + 1); let e = cs[0].c; for (let i = 1; i < cs.length; i++) e = cs[i].c * k + e * (1 - k); return e; }
// Direction for one market on the chosen timeframe: the newest still-valid signal, else a clean EMA trend. null = wait for a better moment.
// `feeds` is a list of [candles, timeframe]; a new job passes exactly one, an old job still passes 1H then 30m.
function eaBias(feeds) {
  for (const [arr, tf] of feeds) {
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
  for (const [arr, tf] of feeds) {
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
// SCALP_BEGIN (generated from scalper-brain.js: edit that file, then paste it here again)
function makeScalper(D) {
  const atrOf = D.atrOf, signalAt = D.signalAt;
  const ENTRY = [60, 300, 900], CONFIRM = [1800, 3600, 14400], CW = { 300: 0.6, 900: 0.8, 1800: 1, 3600: 1.5, 14400: 1 };
  const TF_NAME = { 60: '1m', 300: '5m', 900: '15m', 1800: '30m', 3600: '1H', 14400: '4H' };
  const ema = (cs, n) => { const k = 2 / (n + 1); let e = cs[0].c; for (let i = 1; i < cs.length; i++) e = cs[i].c * k + e * (1 - k); return e; };

  // +1 up, -1 down, 0 unclear: EMA20 vs EMA50 and price vs EMA20 on closed candles
  function trendOf(arr) {
    if (!arr || arr.length < 55) return 0;
    const closed = arr.slice(0, -1), e20 = ema(closed, 20), e50 = ema(closed, 50), c = arr[arr.length - 1].c;
    if (c >= e20 && e20 >= e50) return 1; if (c <= e20 && e20 <= e50) return -1; return 0;
  }
  // Short-term momentum from -6 (strongly down) to +6 (strongly up)
  function momentum(arr, price) {
    const n = arr.length; if (n < 55) return { m: 0, atr: 0 };
    const atr = atrOf(arr.slice(0, n - 1)) || 1e-9; let e20 = arr[0].c, e50 = arr[0].c, prev = e20;
    for (let i = 1; i < n; i++) { prev = e20; e20 = arr[i].c * (2 / 21) + e20 * (1 - 2 / 21); e50 = arr[i].c * (2 / 51) + e50 * (1 - 2 / 51); }
    let m = (price > e20 ? 1 : -1) + (e20 > prev ? 1 : -1) + (e20 > e50 ? 1 : -1);
    const l1 = arr[n - 2], l2 = arr[n - 3], cu = arr[n - 1];
    if (Math.abs(l1.c - l1.o) >= 0.3 * atr) m += l1.c > l1.o ? 1 : -1;
    if (Math.abs(l2.c - l2.o) >= 0.3 * atr) m += l2.c > l2.o ? 1 : -1;
    if (Math.abs(price - cu.o) >= 0.25 * atr) m += price > cu.o ? 1 : -1;
    return { m, atr };
  }
  // Double bottom (BUY) / double top (SELL) with a fresh neckline break
  function doublePattern(arr) {
    const n = arr.length; if (n < 60) return null;
    const atr = atrOf(arr.slice(0, n - 1)); if (!atr) return null;
    const last = n - 2, tol = 0.35 * atr, minH = 1.0 * atr, hs = [], ls = [];
    for (let i = Math.max(3, n - 60); i <= last - 3; i++) {
      let hi = true, lo = true;
      for (let k = 1; k <= 3; k++) { if (arr[i].h <= arr[i - k].h || arr[i].h < arr[i + k].h) hi = false; if (arr[i].l >= arr[i - k].l || arr[i].l > arr[i + k].l) lo = false; }
      if (hi) hs.push({ i, p: arr[i].h }); if (lo) ls.push({ i, p: arr[i].l });
    }
    const freshBreak = (from, neck, up) => { let idx = -1; for (let j = from + 1; j <= last; j++) { if (up ? arr[j].c > neck : arr[j].c < neck) { idx = j; break; } } if (idx < 0 || last - idx > 2) return false; for (let j = idx; j <= last; j++) if (up ? arr[j].c <= neck : arr[j].c >= neck) return false; return true; };
    if (ls.length >= 2) {
      const b2 = ls[ls.length - 1], b1 = ls[ls.length - 2], gap = b2.i - b1.i, mid = hs.filter(h => h.i > b1.i && h.i < b2.i);
      if (Math.abs(b1.p - b2.p) <= tol && gap >= 6 && gap <= 40 && mid.length) { const neck = Math.max(...mid.map(h => h.p)); if (neck - Math.max(b1.p, b2.p) >= minH && freshBreak(b2.i, neck, true)) return { side: 'BUY', name: 'Double bottom', str: 3 }; }
    }
    if (hs.length >= 2) {
      const t2 = hs[hs.length - 1], t1 = hs[hs.length - 2], gap = t2.i - t1.i, mid = ls.filter(l => l.i > t1.i && l.i < t2.i);
      if (Math.abs(t1.p - t2.p) <= tol && gap >= 6 && gap <= 40 && mid.length) { const neck = Math.min(...mid.map(l => l.p)); if (Math.min(t1.p, t2.p) - neck >= minH && freshBreak(t2.i, neck, false)) return { side: 'SELL', name: 'Double top', str: 3 }; }
    }
    return null;
  }
  // newest still-valid support/resistance / trend-line signal in the last 5 closed candles (a scalp must not chase: price may have run at most 1.2 ATR)
  function freshSignal(arr) {
    if (!arr || arr.length < 55) return null;
    const price = arr[arr.length - 1].c, last = arr.length - 2;
    for (let j = last; j >= Math.max(40, last - 4); j--) {
      const s = signalAt(arr, j); if (!s) continue;
      const dir = s.side === 'BUY' ? 1 : -1, moved = (price - s.price) * dir;
      if (moved < -0.45 * s.atr || moved > 1.2 * s.atr) return null;
      if (dir > 0 ? price <= s.sl : price >= s.sl) return null;
      return { side: s.side, why: s.why, q: s.q || 1, atr: s.atr, price: s.price, t: s.t, age: last - j };
    }
    return null;
  }
  // ---- v266 additions ----
  // "Pullback ended": buy the dip inside an established uptrend / sell the rally inside a downtrend. On practice data this was right more often than the
  // plain support/resistance signals (63 to 69% against 61%). It only fires in a real trend (straight-line travel over 30 candles >= 0.40, EMA20 above/below EMA50 and leaning).
  function pullbackEntry(arr) {
    const n = arr.length; if (n < 60) return null; const j = n - 2, closed = arr.slice(0, j + 1), atr = atrOf(closed); if (!atr) return null;
    const c = arr[j], p = arr[j - 1], e20 = ema(closed, 20), e50 = ema(closed, 50), e5 = ema(closed, 5), e5p = ema(closed.slice(0, -1), 5), e20b = ema(closed.slice(0, -8), 20);
    let path = 0; for (let i = j - 29; i <= j; i++) path += Math.abs(arr[i].c - arr[i - 1].c);
    const eff = path ? Math.abs(arr[j].c - arr[j - 30].c) / path : 0; if (eff < 0.40) return null;
    const up = e20 > e50 && e20 - e20b > 0.15 * atr, dn = e20 < e50 && e20 - e20b < -0.15 * atr;
    const lo4 = Math.min(...arr.slice(j - 4, j).map(x => x.l)), hi4 = Math.max(...arr.slice(j - 4, j).map(x => x.h)), body = Math.abs(c.c - c.o);
    if (up && c.c > c.o && body >= 0.6 * atr && c.c > p.h && lo4 < e20 + 0.3 * atr && c.c > e20 && e5 > e5p) return { side: 'BUY', name: 'Pullback ended', sl: lo4 - 0.2 * atr, atr, price: arr[n - 1].c, t: c.t };
    if (dn && c.c < c.o && body >= 0.6 * atr && c.c < p.l && hi4 > e20 - 0.3 * atr && c.c < e20 && e5 < e5p) return { side: 'SELL', name: 'Rally ended', sl: hi4 + 0.2 * atr, atr, price: arr[n - 1].c, t: c.t };
    return null;
  }
  // News pause. events: [{ name, at (ms), before (min), after (min) }] typed in by the person (NFP, FOMC, CPI ...). Returns the event we are inside, or null.
  function newsBlock(events, now) {
    if (!Array.isArray(events)) return null;
    for (const e of events) { const at = Number(e && e.at); if (!at) continue; const b = Math.max(0, Number(e.before) || 15) * 60000, a = Math.max(0, Number(e.after) || 15) * 60000; if (now >= at - b && now <= at + a) return { name: String(e.name || 'News').slice(0, 30), at, until: at + a, starts: at - b }; }
    return null;
  }
  // Mode from drawdown (equity below its own peak): the bot gets smaller and pickier as the account goes negative.
  function riskMode(equity, peak, st, now) {
    const dd = peak > 0 ? Math.max(0, (peak - equity) / peak) : 0; st = st || {};
    if (dd < 0.1) st.cooled = false;
    if (dd >= 0.3) return { name: 'stop', dd, stop: true, riskMul: 0, minScore: 99, tpMul: 0.5, maxOpenMul: 0, confirmAll: true, note: 'Equity is ' + Math.round(dd * 100) + '% below its peak: new trades stopped to protect the account.' };
    if (dd >= 0.2 && !st.cooled) { if (!st.coolUntil || st.coolUntil < now) st.coolUntil = now + 30 * 60 * 1000; if (now < st.coolUntil) return { name: 'cool-off', dd, pause: true, riskMul: 0, minScore: 99, tpMul: 0.6, maxOpenMul: 0, confirmAll: true, note: 'Account is ' + Math.round(dd * 100) + '% down: resting new entries for a few minutes, then restarting smaller.' }; st.cooled = true; }
    if (dd >= 0.2) return { name: 'recovery', dd, riskMul: 0.35, minScore: 5, tpMul: 0.6, maxOpenMul: 0.34, confirmAll: true, note: 'Recovery mode: smallest trades, only the strongest confirmed setups.' };
    if (dd >= 0.1) return { name: 'recovery', dd, riskMul: 0.5, minScore: 4.2, tpMul: 0.7, maxOpenMul: 0.5, confirmAll: true, note: 'Recovery mode: smaller trades, only strongly confirmed setups.' };
    if (dd >= 0.05) return { name: 'careful', dd, riskMul: 0.7, minScore: 3.4, tpMul: 0.85, maxOpenMul: 0.67, confirmAll: false, note: 'Careful mode: a little smaller and pickier after a drawdown.' };
    return { name: 'normal', dd, riskMul: 1, minScore: 2.6, tpMul: 1, maxOpenMul: 1, confirmAll: false, note: '' };
  }
  // feeds: { [granularity seconds]: candles }. opts: { minScore, pen: {tf: penalty}, confirmAll }. Returns the best timeframe + side, or null (and `why`).
  function pick(feeds, opts) {
    opts = opts || {}; const minScore = opts.minScore || 2.6, pen = opts.pen || {};
    const only = opts.only || 0, auto = !!opts.auto && !only, ALLTF = [60, 300, 900, 1800, 3600, 14400], confs = only ? ALLTF.filter(t => t > only) : auto ? ALLTF.slice(1) : CONFIRM, entries = only ? [only] : auto ? [60, 300, 900, 1800, 3600] : ENTRY;
    const confsOf = tf => only || auto ? ALLTF.filter(t => t > tf) : CONFIRM;   // auto: every entry timeframe is confirmed by the bigger ones   // only: the one timeframe the person chose
    const confirmTrend = {}; confs.forEach(tf => { const a = feeds[tf]; if (a && a.length >= 55) { let t = trendOf(a); if (!t) { const s = freshSignal(a); if (s) t = s.side === 'BUY' ? 1 : -1; } confirmTrend[tf] = t; } });
    const haveConfirm = Object.keys(confirmTrend).length;
    let best = null; const table = [];
    entries.forEach((tf, ei) => {
      const arr = feeds[tf]; if (!arr || arr.length < 55) return;
      const price = arr[arr.length - 1].c, sig = freshSignal(arr), dp = doublePattern(arr), tr = trendOf(arr), mo = momentum(arr, price), pb = pullbackEntry(arr);
      let side = '', base = 0, why = '';
      if (sig) { side = sig.side; base = 3 + (sig.q >= 3 ? 0.5 : 0); why = sig.why; if (dp && dp.side === side) { base += 1; why += ' + ' + dp.name.toLowerCase(); } }
      else if (dp) { side = dp.side; base = 3.2; why = dp.name; }
      else if (pb) { side = pb.side; base = 3.1; why = pb.name; }
      else if (tr && Math.abs(mo.m) >= 3 && mo.m * tr > 0) { side = tr > 0 ? 'BUY' : 'SELL'; base = 2.3; why = 'Momentum with the trend'; }
      else if (Math.abs(mo.m) >= 4) { side = mo.m > 0 ? 'BUY' : 'SELL'; base = 2.1; why = 'Strong momentum'; }
      if (!side) return;
      const dir = side === 'BUY' ? 1 : -1; let score = base, cs = 0, agree = 0, against = 0;
      const mm = mo.m * dir; score += mm >= 4 ? 1.5 : mm >= 2 ? 1 : mm <= -3 ? -2 : 0;
      confsOf(tf).forEach(ct => { const t = confirmTrend[ct]; if (t === undefined) return; if (t === dir) { cs += CW[ct] || 0.8; agree++; } else if (t === -dir) { cs -= 1.2 * (CW[ct] || 0.8); against++; } });
      const up = !only && !auto && ENTRY[ei + 1] && feeds[ENTRY[ei + 1]] && trendOf(feeds[ENTRY[ei + 1]]);   // the next bigger entry timeframe also has a say
      if (up === dir) cs += 0.8; else if (up === -dir) cs -= 1;
      score += cs + [0.4, 0.3, 0.1][ei] || 0.1 - (pen[tf] || 0);
      const ok = opts.confirmAll ? (against === 0 && agree >= 1) : true;   // higher timeframes only raise or lower the score; they are required only while recovering from a drawdown
      const row = { tf, side, t: sig ? sig.t : arr[arr.length - 2].t, score: Number(score.toFixed(2)), why, atr: atrOf(arr.slice(0, -1)), price, conf: agree + '/' + haveConfirm + ' higher TFs agree', ok };
      table.push(row); if (ok && (!best || row.score > best.score)) best = row;
    });
    if (!best) return { ok: false, table, why: table.length ? 'Recovery mode: waiting for the higher timeframes to agree.' : (only ? 'No clear direction on the ' + TF_NAME[only] + ' timeframe yet.' : auto ? 'No clear direction on any timeframe yet.' : 'No clear direction on 1m, 5m or 15m yet.') };
    if (best.score < minScore) return { ok: false, table, why: 'Best setup (' + TF_NAME[best.tf] + ' ' + best.side + ') scores ' + best.score + ', needs ' + minScore + '.', best };
    return { ok: true, table, best };
  }
  // Auto lot / stop / target. Works from a $10 account: risk per trade shrinks to what the account can afford, and a market whose smallest lot is too big is skipped with a clear reason.
  function levelCfg(level) {   // Low / Medium / High risk: how big the lot is, how many trades may be open together, how picky the entry is, how fast it re-enters
    return level === 'low' ? { risk: 0.5, open: 0.67, score: 0.3, gap: 6000, name: 'Low' } : level === 'high' ? { risk: 2, open: 2, score: -0.5, gap: 2000, name: 'High' } : { risk: 1, open: 1, score: 0, gap: 4000, name: 'Medium' };
  }
  function entryGate(r, mode, ent) {   // how the bot starts: 'instant' = trade the current direction right away (once per market); 'wait' = only a brand-new signal that formed after Activate
    ent = ent || {};
    if (ent.mode === 'wait') { if (r.ok && r.best && !(r.best.t + r.best.tf > (ent.since || 0))) return { ok: false, table: r.table, best: r.best, why: 'Waiting for a new signal: the ' + r.best.side + ' already on the chart came before you pressed Activate.' }; if (!r.ok && !r.best && r.why) return { ...r, why: 'Waiting for the next signal. ' + r.why }; return r; }
    if (!r.ok && r.best && !ent.done && !mode.stop && !mode.pause) return { ok: true, table: r.table, best: r.best, instant: true };
    return r;
  }
  function maxOpenFor(equity, mode, opt) {
    const L = levelCfg(opt && opt.level), baseMax = equity < 50 ? 2 : equity < 200 ? 3 : 5;
    return Math.max(1, Math.round(baseMax * mode.maxOpenMul * L.open));
  }
  function minScoreFor(mode, opt) { return mode.name === 'normal' ? Math.max(2, mode.minScore + levelCfg(opt && opt.level).score) : mode.minScore; }   // High is more eager, Low pickier, only while the account is healthy
  function plan(sc, spec, equity, mode, fixed, opt) {
    opt = opt || {}; const L = levelCfg(opt.level);
    const atr = sc.atr * Math.min(1, Math.sqrt(300 / sc.tf)); if (!(atr > 0)) return { ok: false, why: 'Waiting for chart data to size the trade.' };
    if (opt.lot > 0) {   // the person typed their own lot size: that is the lot every trade opens with; the bot still decides the stop, the target and how many trades to hold
      const st = spec.step || 0.01; let lot = Math.floor(opt.lot / st + 1e-9) * st; lot = Number(Math.min(spec.max || 100, Math.max(spec.min || st, lot)).toFixed(3));
      const slD = fixed && fixed.sl > 0 ? fixed.sl / (lot * spec.size) : atr * 1.0, slMoney = lot * slD * spec.size;
      if (slMoney > Math.max(1, equity * 0.5)) return { ok: false, lot, why: 'Your lot size of ' + lot + ' would risk about $' + slMoney.toFixed(2) + ' per trade, more than half of this account. Lower the lot size.' };
      if ((opt.openRisk || 0) + slMoney > equity * 0.35) return { ok: false, lot, why: 'Holding enough trades at your lot size of ' + lot + '. New ones open as these close.' };
      const tpD = fixed && fixed.tp > 0 ? fixed.tp / (lot * spec.size) : atr * 0.5;
      return { ok: true, lot, slD, tpD, risk: slMoney, tpMoney: lot * tpD * spec.size, atr, fixedTp: !!(fixed && fixed.tp > 0), custom: true };
    }
    if (fixed && (fixed.tp > 0 || fixed.sl > 0)) {   // the person set the take profit and / or stop loss in dollars: the lot stays automatic and is sized to fit them
      const slM = fixed.sl > 0 ? fixed.sl : Math.max(0.1, fixed.tp * 1.5), tpM = fixed.tp > 0 ? fixed.tp : slM * 0.67, st = spec.step || 0.01;
      if (slM > Math.max(1, equity * 0.5)) return { ok: false, why: 'A $' + slM.toFixed(2) + ' stop loss is more than half of this account. Lower it.' };
      let lot = Math.floor(slM / (atr * spec.size) / st + 1e-9) * st; lot = Number(Math.min(spec.max || 100, Math.max(spec.min || st, lot)).toFixed(3));
      const slD = slM / (lot * spec.size), tpD = tpM / (lot * spec.size);
      if (slD < 0.25 * atr) return { ok: false, lot, why: 'Even the smallest lot is too big for a $' + slM.toFixed(2) + ' stop loss on this market right now. Raise the stop loss or try a cheaper market such as EUR/USD or V25.' };
      return { ok: true, lot, slD, tpD, risk: slM, tpMoney: tpM, atr, fixedTp: true };
    }
    const pct = equity < 30 ? 4 : equity < 100 ? 3 : 2, risk = Math.max(0.05, equity * pct / 100 * mode.riskMul * L.risk), step = spec.step || 0.01;
    const slD = atr * 1.0, cap = Math.min(spec.max || 100, Math.max(1, Math.floor(equity / 1000)) * (L.risk > 1 ? 2 : 1));
    const tpWant = Math.min(5 * L.risk, Math.max(0.2, equity * 0.03 * mode.tpMul * L.risk)), riskUse = Math.min(risk, tpWant * 1.6);   // a scalper keeps its stop close to its small target
    let lot = Math.floor(riskUse / (slD * spec.size) / step + 1e-9) * step; lot = Number(Math.min(cap, Math.max(spec.min || step, lot)).toFixed(3));
    const money = lot * slD * spec.size;
    if (money > Math.max(risk * 1.5, Math.min(equity * 0.06, risk * 3))) return { ok: false, lot, why: 'This account is too small for this market right now (the smallest lot would risk ' + money.toFixed(2) + '). Try ' + (opt.level === 'low' ? 'Medium risk or ' : '') + 'a cheaper market such as EUR/USD or V25.' };
    const tpMoney = tpWant;                                                       // about $2 on a $70 account, $3 on $100, $5 from about $170
    let tpD = tpMoney / (lot * spec.size); tpD = Math.min(0.8 * atr, Math.max(0.3 * atr, tpD));
    return { ok: true, lot, slD, tpD, risk, tpMoney: lot * tpD * spec.size, atr };
  }
  // True when the last closed candle (or the forming one) is turning hard against a position of direction dir (+1 buy / -1 sell)
  function reversal(arr, dir, atr, price) {
    const n = arr.length; if (n < 5 || !atr) return false;
    const c = arr[n - 2], p = arr[n - 3], cu = arr[n - 1], body = Math.abs(c.c - c.o), againstC = dir > 0 ? c.c < c.o : c.c > c.o;
    if (againstC && body >= 0.5 * atr && (dir > 0 ? c.c < p.o : c.c > p.o)) return true;                         // strong engulfing-type candle against us
    const formAgainst = dir > 0 ? cu.c < cu.o : cu.c > cu.o; if (formAgainst && Math.abs(cu.c - cu.o) >= 0.8 * atr) return true;
    const m = momentum(arr, price).m * dir; return m <= -3;
  }
  // Exit logic for one open position. pos: { side, entry, tpD, peak, chase, lock, ext }. Returns { peak, chase, lock, ext, action }
  // action: { type: 'close', why } | { type: 'tp', tpD } (move the profit target further out) | null. manage() also returns slTo: how far in profit the stop loss may trail to (forward only).
  function manage(pos, price, arr, atr) {
    const dir = pos.side === 'BUY' ? 1 : -1, fav = (price - pos.entry) * dir, out = { peak: Math.max(pos.peak || 0, fav), chase: !!pos.chase, lock: pos.lock || 0, ext: pos.ext || 0, slTo: null, action: null };
    const tpD = pos.tpD || 0.5 * atr, mo = momentum(arr, price).m * dir;
    // trailing stop loss: once the trade is half way to its target the stop moves to break-even and then follows the peak. It only ever moves in the trade's favour.
    if (out.peak >= 0.5 * tpD) out.slTo = Math.min(fav - 0.1 * atr, Math.max(0.1 * tpD, out.peak - Math.max(0.45 * atr, 0.6 * out.peak)));
    if (out.chase) {
      const gap = Math.max(0.3 * atr, 0.35 * out.peak);
      out.lock = Math.max(out.lock, out.peak - gap);                                                          // the profit lock only ever moves forward
      if (out.slTo !== null) out.slTo = Math.max(out.slTo, Math.min(out.lock, fav - 0.1 * atr));
      if (fav <= out.lock) out.action = { type: 'close', why: 'Profit lock · pulled back from the peak' };
      else if (reversal(arr, dir, atr, price)) out.action = { type: 'close', why: 'Reversal candle · profit banked' };
      else if (fav >= 0.85 * tpD && mo >= 3 && out.ext < 6) { out.ext++; out.action = { type: 'tp', tpD: fav + 0.6 * atr }; }
      return out;
    }
    if (fav >= 0.8 * tpD && mo >= 3 && fav < tpD * 1.05) { out.chase = true; out.lock = Math.max(0.5 * tpD, out.peak - Math.max(0.3 * atr, 0.35 * out.peak)); out.ext = 1; out.action = { type: 'tp', tpD: tpD + 0.6 * atr }; return out; }
    if (fav >= 0.4 * tpD && reversal(arr, dir, atr, price)) out.action = { type: 'close', why: 'Reversal candle · profit banked' };
    return out;
  }
  return { ENTRY, CONFIRM, TF_NAME, trendOf, momentum, doublePattern, freshSignal, pullbackEntry, newsBlock, riskMode, pick, plan, reversal, manage, levelCfg, maxOpenFor, minScoreFor, entryGate };
}
const ITC_SCALP = makeScalper({ atrOf: eaAtr, signalAt: eaSignalAt });
// SCALP_END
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
  const s = job.snap; return (job.note || 'Running') + (job.tf ? ' · ' + EA_TF_NAME[job.tf] + ' timeframe' : ' · Auto timeframe') + (s ? ' · equity ' + Number(s.equity).toFixed(2) + ' ' + (s.currency || '') + ' · ' + s.open + ' open' : '');
};
// ---- V113 scalper runner: the same brain as the app (scalper-brain.js). The bot picks its own timeframe per market (1m / 5m / 15m, 30m / 1H / 4H only strengthen a setup),
// sizes every trade itself, takes small profits, moves the profit target and trails the stop loss forward (never loosened) in strong momentum,
// and gets smaller and pickier when equity falls below its peak. A trade is only closed early when it is already in profit. ----
const EA_ALL_TFS = [60, 300, 900, 1800, 3600, 14400];
async function eaRunJob(env, job, feed, budget) {
  const meta = (p, b) => { budget.used++; return mt5Meta(env, job.accountId, p, b); };
  const trade = async body => { const r = await meta('/trade', body); if (![10008, 10009].includes(r.numericCode)) throw new Error((r.stringCode || 'Trade rejected') + ': ' + (r.message || '')); return r; };
  const [acct, posAll] = await Promise.all([meta('/account-information'), meta('/positions')]);
  const mine = (posAll || []).filter(itcMt5Mine), equity = Number(acct.equity), free = Number(acct.freeMargin), now = Date.now();
  job.snap = { equity, balance: Number(acct.balance), currency: acct.currency, open: mine.length, pnl: Number(mine.reduce((a, p) => a + (Number(p.profit) || 0), 0).toFixed(2)), t: now };
  if (!job.startEquity) job.startEquity = equity;
  job.peakEquity = Math.max(job.peakEquity || equity, equity);
  const mode = ITC_SCALP.riskMode(equity, job.peakEquity, job.risk || (job.risk = {}), now);
  if (mode.stop) { job.status = 'stopped'; job.note = mode.note + ' Open trades keep their own TP/SL.'; return; }
  const peaks = job.peaks || (job.peaks = {}), keys = job.keys || (job.keys = {}), specs = job.specs || (job.specs = {}), maxLot = Number(env.MAX_LOT) || 1;
  Object.keys(peaks).forEach(id => { if (!mine.some(p => String(p.id) === id)) delete peaks[id]; });
  Object.keys(keys).forEach(k => { if (now - keys[k] > 24 * 3600 * 1000) delete keys[k]; });
  const defOf = sym => Object.keys(EA_PAIRS).find(k => EA_PAIRS[k].mt5 === sym);
  const arrOf = (pair, tf) => feed[pair + ':' + tf];
  const atrFor = (arr, tf) => arr && arr.length > 20 ? eaAtr(arr.slice(0, -1)) * Math.min(1, Math.sqrt(300 / tf)) : 0;
  // V122: events for the app (journal + alerts) and optional Telegram messages. A trade that is no longer open is reported as closed.
  const events = job.events || (job.events = []), known = job.known || (job.known = {}); let tgLeft = 3;
  const cur = acct.currency ? ' ' + acct.currency : '';
  const emit = async ev => {
    ev.t = Date.now(); events.push(ev); if (events.length > 40) events.splice(0, events.length - 40);
    if (!job.alertChat || !env.TELEGRAM_BOT_TOKEN || tgLeft <= 0 || budget.used + 1 > budget.limit) return;
    tgLeft--; budget.used++;
    const sh = EA_PAIRS[ev.pair] ? EA_PAIRS[ev.pair].short : ev.pair, tfn = ev.tf ? ' on ' + EA_TF_NAME[ev.tf] : '';
    const text = ev.type === 'open' ? '📈 ITC EA opened ' + ev.side + ' ' + sh + tfn + (ev.why ? '\n' + ev.why : '') : (ev.pnl >= 0 ? '✅' : '❌') + ' ITC EA closed ' + ev.side + ' ' + sh + ': ' + (ev.pnl >= 0 ? '+' : '-') + Math.abs(ev.pnl).toFixed(2) + cur;
    try { await fetch('https://api.telegram.org/bot' + env.TELEGRAM_BOT_TOKEN + '/sendMessage', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ chat_id: job.alertChat, text }) }); } catch (_) { /* alerts are best effort */ }
  };
  for (const id of Object.keys(known)) { if (!mine.some(p => String(p.id) === id)) { const k = known[id]; delete known[id]; await emit({ type: 'close', id, pair: k.pair, side: k.side, tf: k.tf || 0, lot: k.lot, pnl: Number(k.pnl) || 0, why: 'CLOSE' }); } }
  mine.forEach(p => { const id = String(p.id), k = known[id] || (known[id] = { pair: defOf(p.symbol), side: /BUY/.test(p.type) ? 'BUY' : 'SELL', lot: Number(p.volume) || 0, tf: (peaks[id] || {}).tf || 0 }); k.pnl = Number(p.profit) || 0; });
  const quietNow = () => { const q = job.quiet; if (!q || q.from === q.to) return false; const m = (((Math.floor(now / 60000) + q.tz) % 1440) + 1440) % 1440; return q.from < q.to ? m >= q.from && m < q.to : m >= q.from || m < q.to; };
  // 1) manage open trades: profit target / profit lock / reversal. Only trades already in profit are ever closed by the EA; the stop loss is never touched.
  let managed = 0, noteParts = [];
  for (const p of mine) {
    if (budget.used + 4 > budget.limit) break;
    const pair = defOf(p.symbol); if (!pair) continue;
    const st = peaks[String(p.id)] || (peaks[String(p.id)] = { tf: 300 }), arr = arrOf(pair, st.tf), buy = /BUY/.test(p.type);
    if (!arr || arr.length < 55) continue;
    const price = Number(p.currentPrice) || arr[arr.length - 1].c, entry = Number(p.openPrice), dir = buy ? 1 : -1, atr = atrFor(arr, st.tf); if (!atr) continue;
    const tpD = st.tpD || (Number(p.takeProfit) > 0 ? Math.abs(Number(p.takeProfit) - entry) : 0.5 * atr);
    const o = ITC_SCALP.manage({ side: buy ? 'BUY' : 'SELL', entry, tpD, peak: st.peak, chase: st.chase, lock: st.lock, ext: st.ext }, price, arr, atr);
    st.peak = o.peak; st.chase = o.chase; st.lock = o.lock; st.ext = o.ext;
    const digits0 = (specs[pair] && specs[pair].digits !== undefined) ? specs[pair].digits : 5, curSL = Number(p.stopLoss) || 0;
    let newSL = null;   // trailing stop loss: only ever forward, and only when it moved a meaningful step
    if (o.slTo !== null && o.slTo > 0) { const lvl = Number((entry + dir * o.slTo).toFixed(digits0)); if ((!curSL || (lvl - curSL) * dir > 0.15 * atr) && (price - lvl) * dir > 0) newSL = lvl; }
    if (!o.action && newSL === null) continue;
    if (!o.action) { try { await trade({ actionType: 'POSITION_MODIFY', positionId: String(p.id), stopLoss: newSL, takeProfit: Number(p.takeProfit) || undefined }); managed++; } catch (e) { /* stop too close to price: try again next minute */ } continue; }
    const digits = (specs[pair] && specs[pair].digits !== undefined) ? specs[pair].digits : 5, rd = v => Number(v.toFixed(digits));
    try {
      if (o.action.type === 'tp') { if (st.fixedTp) continue; st.tpD = o.action.tpD; await trade({ actionType: 'POSITION_MODIFY', positionId: String(p.id), takeProfit: rd(entry + dir * o.action.tpD), stopLoss: newSL !== null ? newSL : (Number(p.stopLoss) || undefined) }); managed++; }
      else if (o.action.type === 'close' && Number(p.profit) > 0) { await trade({ actionType: 'POSITION_CLOSE_ID', positionId: String(p.id) }); managed++; noteParts.push(EA_PAIRS[pair].short + ': ' + o.action.why); delete peaks[String(p.id)]; }
    } catch (e) { noteParts.push(EA_PAIRS[pair].short + ': ' + String(e.message || e).slice(0, 80)); }
  }
  if (mode.pause) { job.note = mode.note; return; }
  if (quietNow()) { job.note = 'Quiet hours: no new trades right now · open trades are still managed'; return; }
  { const nb = ITC_SCALP.newsBlock(job.news, now); if (nb) { job.note = 'News pause (' + nb.name + '): no new trades until ' + new Date(nb.until).toISOString().slice(11, 16) + ' UTC · open trades are still managed'; return; } }
  if (Number.isFinite(free) && Number.isFinite(equity) && free < 0.25 * equity) { job.note = 'Waiting: free margin is low'; return; }
  // 2) entries: for every market, pick the best timeframe and trade it
  let opened = 0, waiting = [];
  const sizeOpt = { level: job.riskLevel || 'med', lot: Number(job.lotUser) || 0 }, maxOpen = ITC_SCALP.maxOpenFor(equity, mode, sizeOpt);
  for (const pair of job.pairs) {
    if (budget.used + 4 > budget.limit) break;
    const def = EA_PAIRS[pair], feeds = {}; EA_ALL_TFS.forEach(tf => { feeds[tf] = arrOf(pair, tf); });
    const f1 = feeds[60]; if (!f1 || f1.length < 55) { waiting.push(def.short + ' (no data)'); continue; }
    if (now / 1000 - f1[f1.length - 1].t > 20 * 60) { waiting.push(def.short + ' (market closed)'); continue; }
    const here = mine.filter(p => p.symbol === def.mt5);
    if (here.length >= maxOpen) { waiting.push(def.short + ' (holding ' + here.length + ')'); continue; }
    const r = ITC_SCALP.entryGate(ITC_SCALP.pick(feeds, { minScore: ITC_SCALP.minScoreFor(mode, sizeOpt), confirmAll: mode.confirmAll, only: job.tf || 0, auto: !job.tf }), mode, { mode: job.entry || 'instant', since: Math.floor((job.startedAt || 0) / 1000), done: !!(job.instDone || {})[pair] });
    if (!job.tf && r.ok && r.best) { const at = job.autoTf || (job.autoTf = {}), keep = at[pair], row = keep && r.table.find(x => x.tf === keep && x.ok); if (row && row.score >= r.best.score - 0.6) r.best = row; at[pair] = r.best.tf; }   // Auto sticks with its timeframe unless another is clearly better
    if (!r.ok) { waiting.push(def.short + (r.best ? ' (' + ITC_SCALP.TF_NAME[r.best.tf] + ' ' + r.best.side + ' ' + r.best.score + ')' : '')); continue; }
    const b = r.best;
    if (here.some(p => (/BUY/.test(p.type) ? 'BUY' : 'SELL') !== b.side)) { waiting.push(def.short + ' (finishing the open ' + (b.side === 'BUY' ? 'SELL' : 'BUY') + ')'); continue; }
    const key = pair + ':' + b.tf + ':' + b.side + ':' + b.t; if (keys[key]) { waiting.push(def.short + ' (signal already traded)'); continue; }
    if (!specs[pair] || now - specs[pair].at > 6 * 3600 * 1000) {
      try { const sp = await meta('/symbols/' + encodeURIComponent(def.mt5) + '/specification'); specs[pair] = { at: now, size: Number(sp.contractSize), min: Number(sp.minVolume), step: Number(sp.volumeStep), max: Number(sp.maxVolume), digits: sp.digits === undefined ? 5 : Number(sp.digits) }; }
      catch (e) { noteParts.push(def.short + ': ' + e.message); continue; }
    }
    const spec = specs[pair], pl = ITC_SCALP.plan(b, { size: spec.size, min: spec.min, step: spec.step, max: Math.min(spec.max, maxLot) }, equity, mode, { tp: job.tpUser, sl: job.slUser }, { ...sizeOpt, openRisk: here.reduce((a, p) => a + Math.abs((Number(p.openPrice) || 0) - (Number(p.stopLoss) || Number(p.openPrice) || 0)) * (Number(p.volume) || 0) * spec.size, 0) });
    if (!pl.ok) { noteParts.push(def.short + ': ' + pl.why); continue; }
    let price; try { price = await meta('/symbols/' + encodeURIComponent(def.mt5) + '/current-price'); } catch (e) { noteParts.push(def.short + ': ' + e.message); continue; }
    const bid = Number(price.bid), ask = Number(price.ask), spread = ask - bid; if (!(bid > 0) || !(ask >= bid)) continue;
    if (pl.slD <= spread * 2 || pl.tpD <= spread * 2.5) { noteParts.push(def.short + ': spread too wide for a scalp right now'); continue; }
    const buy = b.side === 'BUY', dir = buy ? 1 : -1, entry = buy ? ask : bid, rd = v => Number(v.toFixed(spec.digits));
    try {
      const res = await trade({ actionType: buy ? 'ORDER_TYPE_BUY' : 'ORDER_TYPE_SELL', symbol: def.mt5, volume: pl.lot, stopLoss: rd(entry - dir * pl.slD), takeProfit: rd(entry + dir * pl.tpD), comment: ITC_MT5_TAG, magic: ITC_MT5_MAGIC });
      opened++; job.fails = 0; job.opened = (job.opened || 0) + 1; keys[key] = now; (job.instDone || (job.instDone = {}))[pair] = true;
      if (res && res.positionId) { peaks[String(res.positionId)] = { tf: b.tf, tpD: pl.tpD, peak: 0, fixedTp: !!pl.fixedTp }; known[String(res.positionId)] = { pair, side: b.side, lot: pl.lot, tf: b.tf, pnl: 0 }; await emit({ type: 'open', id: String(res.positionId), pair, side: b.side, tf: b.tf, lot: pl.lot, why: b.why || '' }); }
      job.bias = Object.assign(job.bias || {}, { [pair]: { side: b.side, why: b.why, tf: b.tf } });
      noteParts.push('Opened ' + b.side + ' ' + def.short + ' on ' + ITC_SCALP.TF_NAME[b.tf] + ' (' + b.why + ')');
    } catch (e) {
      if (!/market is closed|market closed|spread|stops level|too close|invalid stops|requote|trade disabled|session/i.test(e.message)) {
        job.fails = (job.fails || 0) + 1;
        if (job.fails >= EA_FAIL_LIMIT) { job.status = 'stopped'; job.note = 'Stopped after ' + EA_FAIL_LIMIT + ' rejected orders: ' + e.message; return; }
      }
      noteParts.push(def.short + ': ' + e.message);
    }
  }
  job.snap.open += opened;
  job.note = [mode.note, noteParts.join(' · '), !opened && waiting.length ? 'Waiting on ' + waiting.join(', ') : ''].filter(Boolean).join(' · ') || 'Scalping';
}
async function eaRunAll(env, ctxLimit) {
  if (!env.ITC_KV || !env.METAAPI_TOKEN) return;
  const listed = await env.ITC_KV.list({ prefix: 'itc:ea:job:' });
  const jobs = [];
  for (const k of listed.keys.slice(0, 200)) { const j = await env.ITC_KV.get(k.name, 'json'); if (j && j.status === 'running' && !(j.lockUntil > Date.now())) jobs.push({ key: k.name, job: j }); }
  if (!jobs.length) return;
  jobs.sort((a, b) => (a.job.lastRun || 0) - (b.job.lastRun || 0));
  const need = new Map();
  jobs.forEach(({ job }) => job.pairs.forEach(p => EA_ALL_TFS.forEach(tf => need.set(p + ':' + tf, { key: p + ':' + tf, sym: EA_PAIRS[p].sym, gran: tf }))));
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


// ===================== ITC Trading Competition (shared leaderboard in KV) =====================
// A room has a 6-character code and one account type (Demo or Real) and currency. Players join with a nickname and are ranked by ACCOUNT BALANCE:
// the highest balance wins, so funding moves a player up and withdrawing moves them down. The balance is shown to the room's members only.
// Each player proves who they are with a private random key kept on their device; only its SHA-256 hash is stored.
const compSha = async t => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].map(b => b.toString(16).padStart(2, '0')).join('');
const compClean = (v, n) => String(v == null ? '' : v).replace(/[<>&"'`\u0000-\u001f]/g, '').trim().slice(0, n);
const compAvatar = v => (typeof v === 'string' && v.length <= 14000 && /^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/.test(v)) ? v : '';   // small 96px JPEG only
const compPhoto = v => (typeof v === 'string' && v.length <= 160000 && /^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/.test(v)) ? v : '';   // the full (uncropped) picture, up to ~640px, kept apart from the board so the board stays light
const compCode = c => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
const compNewCode = () => { const a = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; let o = ''; const r = crypto.getRandomValues(new Uint8Array(6)); for (const x of r) o += a[x % a.length]; return o; };
const COMP_DAY = 86400000, COMP_MAX_DAYS = 30, COMP_DEFAULT_DAYS = 7, COMP_MAX_PLAYERS = 20;
async function compBoard(room, myId) {
  const now = Date.now(), ended = now >= room.endsAt;
  const rows = Object.entries(room.players).map(([id, p]) => {
    const pct = p.startBal > 0 ? (p.curBal - p.startBal) / p.startBal * 100 : 0;
    return { id, nick: p.nick, avatar: p.avatar || '', hasPhoto: !!p.hasPhoto, balance: p.curBal, pct: Math.round(pct * 100) / 100, wins: p.wins || 0, losses: p.losses || 0, type: p.type, history: (p.history || []).slice(-40), updatedAt: p.updatedAt, me: id === myId, owner: id === room.ownerId };
  }).sort((a, b) => b.balance - a.balance || b.wins - a.wins);   // the highest balance wins: funding moves a player up, withdrawing moves them down
  rows.forEach((r, i) => { r.rank = i + 1; });
  return { code: room.code, name: room.name, startsAt: room.startedAt, endsAt: room.endsAt, days: Math.round((room.endsAt - room.startedAt) / COMP_DAY), maxDays: COMP_MAX_DAYS, currency: room.currency || 'USD', type: room.type || '', ended, msLeft: Math.max(0, room.endsAt - now), isOwner: myId === room.ownerId, players: rows };
}
async function compRoute(request, env, headers, url) {
  if (!env.ITC_KV) return json({ error: 'kv_missing', error_description: 'Bind the KV namespace named ITC_KV on the Worker to use competitions.' }, 503, headers);
  const path = url.pathname.slice(5);   // after /comp
  let b = {};
  if (request.method === 'POST') { try { b = await request.json(); } catch { return json({ error: 'invalid_json' }, 400, headers); } } else { b = Object.fromEntries(url.searchParams); }
  const key = String(b.key || ''); if (!/^[a-f0-9]{32,64}$/.test(key)) return json({ error: 'bad_key', error_description: 'Missing player key.' }, 400, headers);
  const me = (await compSha(key)).slice(0, 16);
  const load = async code => { const raw = await env.ITC_KV.get('itc:comp:' + code); return raw ? JSON.parse(raw) : null; };
  const save = (room, ttlDays) => env.ITC_KV.put('itc:comp:' + room.code, JSON.stringify(room), { expirationTtl: Math.max(3600, Math.ceil(ttlDays * 86400)) });
  const ttl = room => (room.endsAt - Date.now()) / 86400000 + 14;   // rooms stay readable 14 days after they end
  const num = v => { const n = Number(v); return Number.isFinite(n) && n >= 0 && n < 1e9 ? Math.round(n * 100) / 100 : null; };
  if (path === '/create' && request.method === 'POST') {
    const bal = num(b.balance); if (!(bal > 0)) return json({ error: 'no_balance', error_description: 'Your account balance must be above 0 to compete.' }, 400, headers);
    const days = Math.min(COMP_MAX_DAYS, Math.max(1, Math.floor(Number(b.days) || COMP_DEFAULT_DAYS)));
    let code = '', tries = 0; do { code = compNewCode(); tries++; } while (await load(code) && tries < 8);
    const now = Date.now();
    const room = { code, name: compClean(b.name, 40) || 'ITC Challenge', type: b.type === 'real' ? 'real' : 'demo', currency: compClean(b.currency, 6).toUpperCase() || 'USD', startedAt: now, endsAt: now + days * COMP_DAY, ownerId: me, players: {} };
    room.players[me] = { nick: compClean(b.nick, 20) || 'Trader', avatar: compAvatar(b.avatar), startBal: bal, curBal: bal, type: b.type === 'real' ? 'real' : 'demo', wins: 0, losses: 0, history: [bal], joinedAt: now, updatedAt: now };
    await save(room, ttl(room)); return json({ ok: true, board: await compBoard(room, me) }, 200, headers);
  }
  const code = compCode(b.code); if (code.length !== 6) return json({ error: 'bad_code', error_description: 'A competition code has 6 letters or numbers.' }, 400, headers);
  const room = await load(code); if (!room) return json({ error: 'not_found', error_description: 'No competition with that code.' }, 404, headers);
  if (path === '/board') { if (!room.players[me] && !b.peek) return json({ error: 'not_member', error_description: 'You are not in this competition.' }, 403, headers); return json({ ok: true, board: await compBoard(room, me) }, 200, headers); }
  if (path === '/join' && request.method === 'POST') {
    if (room.players[me]) return json({ ok: true, board: await compBoard(room, me) }, 200, headers);
    if (Date.now() >= room.endsAt) return json({ error: 'ended', error_description: 'This competition has ended.' }, 400, headers);
    if (Object.keys(room.players).length >= COMP_MAX_PLAYERS) return json({ error: 'full', error_description: 'This competition is full (20 players).' }, 400, headers);
    const bal = num(b.balance); if (!(bal > 0)) return json({ error: 'no_balance', error_description: 'Your account balance must be above 0 to compete.' }, 400, headers);
    if (room.type && (b.type === 'real' ? 'real' : 'demo') !== room.type) return json({ error: 'wrong_type', error_description: 'This is a ' + (room.type === 'real' ? 'REAL' : 'DEMO') + ' account competition. Join with a ' + (room.type === 'real' ? 'real' : 'demo') + ' account so it stays fair.' }, 400, headers);
    if (room.currency && compClean(b.currency, 6).toUpperCase() !== room.currency) return json({ error: 'wrong_currency', error_description: 'This competition counts balances in ' + room.currency + '. Join with a ' + room.currency + ' account.' }, 400, headers);
    const nick = compClean(b.nick, 20) || 'Trader'; if (Object.values(room.players).some(p => p.nick.toLowerCase() === nick.toLowerCase())) return json({ error: 'nick_taken', error_description: 'That nickname is already used in this competition.' }, 400, headers);
    const now = Date.now(); room.players[me] = { nick, avatar: compAvatar(b.avatar), startBal: bal, curBal: bal, type: b.type === 'real' ? 'real' : 'demo', wins: 0, losses: 0, history: [bal], joinedAt: now, updatedAt: now };
    await save(room, ttl(room)); return json({ ok: true, board: await compBoard(room, me) }, 200, headers);
  }
  const mine = room.players[me]; if (!mine) return json({ error: 'not_member', error_description: 'You are not in this competition.' }, 403, headers);
  if (path === '/avatar' && request.method === 'POST') {
    const av = compAvatar(b.avatar); if (av || b.avatar === '') mine.avatar = av;   // a bad or too-big picture is ignored; an empty one removes the photo
    await save(room, ttl(room)); return json({ ok: true, board: await compBoard(room, me) }, 200, headers);
  }
  if (path === '/photo' && request.method === 'POST') {
    const pk = 'itc:comp:photo:' + code + ':' + me, ph = compPhoto(b.photo), secs = Math.max(3600, Math.ceil(ttl(room) * 86400));
    if (ph) { await env.ITC_KV.put(pk, ph, { expirationTtl: secs }); mine.hasPhoto = true; } else if (b.photo === '') { await env.ITC_KV.delete(pk); mine.hasPhoto = false; }
    await save(room, ttl(room)); return json({ ok: true, board: await compBoard(room, me) }, 200, headers);
  }
  if (path === '/photo' && request.method === 'GET') {   // members only: the full picture of one player
    const pid = String(b.id || '').replace(/[^a-f0-9]/g, '').slice(0, 16); if (!room.players[pid]) return json({ error: 'not_found', error_description: 'No such player.' }, 404, headers);
    const photo = (await env.ITC_KV.get('itc:comp:photo:' + code + ':' + pid)) || ''; return json({ ok: true, photo }, 200, headers);
  }
  if (path === '/update' && request.method === 'POST') {
    const bal = num(b.balance);
    if (Date.now() < room.endsAt && bal !== null && Date.now() - (mine.updatedAt || 0) > 15000) {
      mine.curBal = bal; mine.wins = Math.max(0, Math.min(100000, Math.floor(Number(b.wins) || 0))); mine.losses = Math.max(0, Math.min(100000, Math.floor(Number(b.losses) || 0)));
      mine.history = (mine.history || []).concat([bal]).slice(-60); mine.updatedAt = Date.now();
      await save(room, ttl(room));
    }
    return json({ ok: true, board: await compBoard(room, me) }, 200, headers);
  }
  if (path === '/extend' && request.method === 'POST') {
    if (room.ownerId !== me) return json({ error: 'not_owner', error_description: 'Only the person who created the competition can extend it.' }, 403, headers);
    const want = Math.min(COMP_MAX_DAYS, Math.max(1, Math.floor(Number(b.days) || 0)));   // total length in days from the start
    const cur = Math.round((room.endsAt - room.startedAt) / COMP_DAY);
    if (Date.now() >= room.endsAt) return json({ error: 'ended', error_description: 'This competition has already ended.' }, 400, headers);
    if (want <= cur) return json({ error: 'not_longer', error_description: 'Choose more days than the current ' + cur + '.' }, 400, headers);
    room.endsAt = room.startedAt + want * COMP_DAY; await save(room, ttl(room)); return json({ ok: true, board: await compBoard(room, me) }, 200, headers);
  }
  if (path === '/leave' && request.method === 'POST') {
    delete room.players[me];
    if (!Object.keys(room.players).length) { await env.ITC_KV.delete('itc:comp:' + code); return json({ ok: true, left: true }, 200, headers); }
    if (room.ownerId === me) room.ownerId = Object.keys(room.players)[0];
    await save(room, ttl(room)); return json({ ok: true, left: true }, 200, headers);
  }
  return json({ error: 'not_found' }, 404, headers);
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
      return json({ ok: true, service: 'itc-oauth-bridge', version: 112, ea_runner: true, ea_store: Boolean(env.EA_AUTH_CODES && env.EA_DOWNLOAD_URL), reset_demo: true, allowed_origins: [...okSet], redirect_uri: isSet(env.REDIRECT_URI) ? env.REDIRECT_URI : '', client_id_set: isSet(env.DERIV_CLIENT_ID), configured: isSet(env.DERIV_CLIENT_ID) && isSet(env.REDIRECT_URI), admin: Boolean(env.ADMIN_PASSWORD), telegram: Boolean(env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_ID), kv: Boolean(env.ITC_KV), mt5: Boolean(env.METAAPI_TOKEN && env.ITC_KV), ai: isSet(env.ANTHROPIC_API_KEY) || Boolean(env.AI) }, 200, headers);
    }
    if (url.pathname.startsWith('/comp/')) return compRoute(request, env, headers, url);
    if (url.pathname.startsWith('/mt5/')) return mt5Route(request, env, headers, url.pathname.slice(4));
    if (url.pathname === '/ai/bot' && request.method === 'POST') return aiBot(request, env, headers);
    if (url.pathname === '/deriv/accounts' && request.method === 'GET') return derivProxy(request, headers, 'accounts');
    if (url.pathname === '/deriv/otp' && request.method === 'POST') return derivProxy(request, headers, 'otp');
    if (url.pathname === '/deriv/reset-demo' && request.method === 'POST') return derivProxy(request, headers, 'reset');
    if (url.pathname === '/admin/login' && request.method === 'POST') return adminLogin(request, env, headers);
    if (url.pathname === '/admin/send' && request.method === 'POST') return adminSend(request, env, headers);
    if (url.pathname === '/admin/extract' && request.method === 'POST') return extractBots(request, env, headers);
    if (url.pathname === '/ea/license' && request.method === 'POST') return eaLicense(request, env, headers);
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

// ===== END OF ITC WORKER (if you do not see this line at the very bottom of the editor, the paste was cut off) =====
