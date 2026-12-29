// Aria: the ITC website helper. A fixed round button at the bottom right (it never moves; her profile picture turns to the next one every 2 minutes) opens a small chat.
// People tap a common question or type their own; Aria shows "typing" for about 5 seconds, then answers from the list below.
// She explains what the site does and how to use it. She never reveals strategy rules and never promises profit.
(() => {
  'use strict';
  if (document.getElementById('ariaLauncher')) return;
  const NAME = 'Aria', PAUSE_MIN = 2000, PAUSE_MAX = 3000;   // after a message is sent Aria is quiet for 2-3 s, then shows "typing" for a while, then answers
  const cfg = () => (window.ITC_CONFIG && window.ITC_CONFIG.SOCIAL) || {};
  const community = () => {
    const c = cfg(), out = [];
    if (c.telegram) out.push('[Telegram](' + c.telegram + ')'); if (c.whatsappChannel) out.push('[WhatsApp channel](' + c.whatsappChannel + ')'); if (c.tiktok) out.push('[TikTok](' + c.tiktok + ')');
    if (c.youtube) out.push('[YouTube](' + c.youtube + ')'); if (c.facebook) out.push('[Facebook](' + c.facebook + ')');
    return out.length ? out.join(' · ') : 'the community links in the side menu';
  };

  // ---------- on / off (side menu + Settings). On by default; if a person switches her off she disappears from every page until switched on again ----------
  const AKEY = 'itc.aria.on', ariaOn = () => { try { return localStorage.getItem(AKEY) !== '0'; } catch (_) { return true; } };
  document.documentElement.classList.toggle('aria-off', !ariaOn());
  const offCss = document.createElement('style');
  offCss.textContent = 'html.aria-off #ariaLauncher,html.aria-off #ariaPanel{display:none!important}#ariaToggleNav.aria-on .tt-track{background:#5b4510;border-color:#d9a51b}#ariaToggleNav.aria-on .tt-track i{transform:translateX(16px);background:#f5c842}';
  document.head.appendChild(offCss);

  // ---------- knowledge ----------
  // keys: words or phrases to look for in the question (longer phrases count for more). go: buttons that open a page. next: follow-up questions.
  const KB = [
    { id: 'about', q: 'What is ITC?', keys: ['what is itc', 'about itc', 'imperium traders club', 'imperium', 'who are you', 'what is this site', 'what is this website', 'what is this', 'itc'],
      a: 'ITC stands for **Imperium Traders Club**, a trading workspace built around Deriv. You get ready-made bots, a Bot Builder, live market scanners and charts, signals, a manual trader and risk tools in one place. Our motto: *Trade Smart, Trade Together.*\nTrading involves risk and nothing here guarantees profit.', next: ['start', 'login', 'safe'] },
    { id: 'start', q: 'Where do I start?', keys: ['where do i start', 'get started', 'getting started', 'new here', 'how to use', 'how do i use', 'beginner', 'first time', 'tutorial', 'guide', 'start'],
      a: '1. **Log in** with Deriv from Settings.\n2. Check the **account selector** at the top: Demo or Real. Practise on Demo first.\n3. Open **Free Bots**, load a bot, set a small stake, a take profit and a stop loss, then press Run.\n4. Use the **Analysis Tool** to watch the markets while you learn.\nGo slowly and never trade money you cannot afford to lose.', go: [['freebots', 'Open Free Bots'], ['settings', 'Open Settings']], next: ['login', 'demo', 'bots'] },
    { id: 'login', q: 'How do I log in?', keys: ['log in', 'login', 'sign in', 'logged out', 'connect deriv', 'connect my account', 'authorize', 'authorise', 'stay logged'],
      a: 'Tap **Join Deriv / Log In** on the dashboard, or open **Settings** and log in with Deriv. You approve access on Deriv\u2019s own page, so your Deriv password never reaches this site.\nOnce logged in you stay logged in for up to 3 days, then you log in again. Trading on ITC needs a logged-in Deriv account.', go: [['settings', 'Open Settings']], next: ['account', 'demo', 'fix'] },
    { id: 'account', q: 'How do I get a Deriv account?', keys: ['create account', 'open an account', 'open account', 'sign up', 'signup', 'register', 'deriv account', 'new account', 'join deriv'],
      a: 'You need a Deriv account to trade here. Tap **Join Deriv / Log In** on the dashboard to create one, then come back and log in. Deposits and withdrawals on ITC go through **AbePay**, not the Deriv cashier (use the **Deposit** button at the top).', go: [['dashboard', 'Open Dashboard']], next: ['login', 'demo'] },
    { id: 'demo', q: 'Demo or Real account?', keys: ['demo', 'real account', 'real money', 'switch account', 'account selector', 'virtual', 'reset demo', 'practice', 'practise'],
      a: 'The **account selector** at the top shows whether you are on Demo or Real. Every trade goes on the account selected there, so check it before you run anything. If the selector and the connected account do not match, trading is blocked until you fix it.\nThere is no separate practice mode on the site: use your Deriv **Demo** account to practise. On a connected Demo account a small reset button next to the selector refills your demo balance.', next: ['start', 'fix', 'safe'] },
    { id: 'bots', q: 'How do the bots work?', keys: ['bot builder', 'build a bot', 'load bot', 'load a bot', 'my bots', 'free bots', 'run a bot', 'save bot', 'save my bot', 'bot library', 'blocks', 'canvas', 'bots', 'bot'],
      a: '**Free Bots** has ready-made bots in two tabs: *My Bots* and *ITC AI Bots*. Pick one and press **Load bot**; it opens on the **Bot Builder** canvas.\nThere you choose the market, trade type, stake, take profit, stop loss, martingale and number of runs, then press **Run**. Runs trade live on your selected account. Use the \uD83D\uDCBE button to keep your own bot in My Bots.', go: [['freebots', 'Open Free Bots'], ['botbuilder', 'Open Bot Builder']], next: ['forge', 'tpsl', 'fix'] },
    { id: 'forge', q: 'What is Bot Forge?', keys: ['bot forge', 'forge', 'describe the bot', 'create my own bot', 'custom bot', 'make my own bot', 'own strategy'],
      a: '**Bot Forge** builds a bot from your idea. Type or speak what you want, for example \u201COver 1 with recovery Over 3\u201D, and it builds the blocks. Then you can test it, change it or save it. Open it from **Free Bots**. The badge shows whether it is in Online AI or Basic mode.', go: [['freebots', 'Open Free Bots']], next: ['bots', 'tpsl'] },
    { id: 'hunter', q: 'What is Market Hunter?', keys: ['market hunter', 'hunter'],
      a: '**Market Hunter** scans the markets for you and trades the one it picks. Choose a strategy, enter your take profit and stop loss (and a stake where it asks), then press Start. It stops by itself when take profit or stop loss is reached, and it will not start if you are logged out or another bot is already running.', go: [['markethunter', 'Open Market Hunter']], next: ['ai', 'speedbot', 'tpsl'] },
    { id: 'ai', q: 'What is the SCAN AI button?', keys: ['scan button', 'itc ai', 'pro ai', 'ai button', 'floating button', 'floating ai', 'round button', 'best market', 'scan for', 'ai'],
      a: 'The round **SCAN** button on the side of the screen opens the **ITC AI**. It has two tabs:\n\u2022 **ITC AI** scans the markets for the best setup and trades it until your take profit or stop loss is reached.\n\u2022 **Pro AI**: set your stake, take profit and stop loss and tap **Scan & Run**. It does the rest by itself.\nBoth use your stake, take profit and stop loss. A scan reads past ticks; it cannot predict the next one.', go: [['__ai', 'Open the AI']], next: ['safe', 'martingale', 'tpsl'] },
    { id: 'speedbot', q: 'What is SpeedBot?', keys: ['speedbot', 'speed bot', 'every tick', 'trades per tick', 'repeat after'],
      a: '**ITC SpeedBot** places trades continuously, tick after tick. Choose the market and contract, set trades per tick, stake, take profit and stop loss. Turn on *Repeat after TP / SL* if you want it to start a fresh run after reaching a target; leave it off and it stops. It keeps itself within Deriv\u2019s request limits, so on a fast market with many trades per tick it skips some ticks. Keep the screen on while it runs: it asks the phone to stay awake, because a sleeping phone loses the connection.', go: [['speedbot', 'Open SpeedBot']], next: ['martingale', 'tpsl', 'safe'] },
    { id: 'analysis', q: 'What do the digit colours mean?', keys: ['analysis tool', 'analysis', 'digit circles', 'digit circle', 'circles', 'smart analysis', 'digit colour', 'digit color', 'colours', 'colors', 'green bar', 'blue bar', 'red bar', 'orange bar', 'yellow bar', 'bars', 'statistics', 'smart scanner', 'scanner', 'percentage', 'percentages'],
      a: 'The **Analysis Tool** shows live digit statistics for each market. **Green** is the digit that appears most, **blue** the second most, **red** the least and **orange** (yellow) the second least.\nThe percentages are what was seen in recent ticks, for example the last 1,000. They are observations, not a win probability. The Smart Scanner compares markets so you can spot setups.\nThe tool has two views: **Digit Circles** (how often each digit 0\u20139 appears) and **Smart Analysis** (the scanner and summaries, where you pick a contract type and how many ticks to compare).', go: [['signals', 'Open Analysis Tool']], next: ['ai', 'contracts', 'safe'] },
    { id: 'charts', q: 'Can I see charts?', keys: ['trading view', 'tradingview', 'chart', 'charts', 'candle', 'candles', 'indicator', 'indicators', 'drawing tools'],
      a: '**Trading View** gives you advanced TradingView charts with indicators and drawing tools. Open it from the menu.', go: [['dtrader', 'Open Trading View']], next: ['trader', 'analysis'] },
    { id: 'trader', q: 'Can I trade manually?', keys: ['deriv trader', 'manual trade', 'manual trader', 'manually', 'bulk trader', 'bulk', 'buy a contract', 'place a trade', 'place trades'],
      a: '**Deriv Trader** is for placing trades by hand, such as Accumulators and digit contracts, with live digit statistics. **Bulk Trader** places several trades at once on the contract you set. Trades go on the account selected at the top.', go: [['manualtrader', 'Open Deriv Trader'], ['bulktrader', 'Open Bulk Trader']], next: ['demo', 'contracts', 'tpsl'] },
    { id: 'signals', q: 'How do signals work?', keys: ['signal', 'signals', 'telegram signal', 'alert', 'alerts'],
      a: 'The **Signals** desk scans markets and shows signals. They are also shared on our Telegram channel. Tap the signal\u2019s button to open ITC, set your **own** take profit and stop loss, then run it.\nSignals are patterns in random synthetic markets, not guarantees. You can lose your whole stake.', go: [['signalalerts', 'Open Signals']], next: ['safe', 'tpsl', 'contact'] },
    { id: 'copy', q: 'What is Copy Trading?', keys: ['copy trading', 'copy', 'mirror', 'clients', 'client token', 'token'],
      a: '**Copy Trading** mirrors trades you place on your **Demo** account to your **Real** account, and to your clients\u2019 accounts if you add them. It only copies while the switch is ON.\nA client creates a token in their own Deriv account with **Trade** access only, never Admin or Payments, and can delete it any time to stop copying. Only add a token someone has knowingly given you.', go: [['copytrading', 'Open Copy Trading']], next: ['demo', 'safe'] },
    { id: 'risk', q: 'What is the Risk Calculator?', keys: ['risk calculator', 'calculator', 'exposure', 'capital at risk', 'how much can i lose'],
      a: 'The **Risk Calculator** shows your **balance** first, then you use the number pad to enter how much you are willing to risk in total. It gives you a **stake of 5%**, a **take profit of 10%** and a **stop loss of 20%** of that amount, and with martingale on (x2 by default) it shows your maximum risk exposure. It is a planning estimate only; real Deriv payouts vary.', go: [['riskcalc', 'Open Risk Calculator']], next: ['martingale', 'tpsl'] },
    { id: 'martingale', q: 'What is martingale?', keys: ['martingale', 'multiplier', 'recovery', 'double my stake'],
      a: '**Martingale** raises the stake after a loss, hoping the next win makes it back. It can make losses grow very quickly and it does not guarantee recovery. Many ITC tools cap the stake so one loss cannot go past your stop loss, but the risk is real. Check the worst case in the Risk Calculator first, and you can switch it off any time.', go: [['riskcalc', 'Open Risk Calculator']], next: ['tpsl', 'safe'] },
    { id: 'tpsl', q: 'What are take profit and stop loss?', keys: ['take profit', 'stop loss', 'tp', 'sl', 'target', 'limit'],
      a: '**Take profit**: the bot stops once your total profit reaches that amount.\n**Stop loss**: the bot stops once your total loss reaches that amount.\nSet both before you press Run so a session always has an end.', next: ['martingale', 'stake', 'bots'] },
    { id: 'stake', q: 'Minimum stake and balance?', keys: ['minimum stake', 'min stake', 'stake', 'balance', 'insufficient', 'low balance'],
      a: 'The minimum stake is **$0.35**. If your balance is too low, bots stop and stay stopped until you fund the account and start again yourself. To add funds, use the **Deposit** button at the top (it opens **AbePay**).', next: ['pay', 'fix', 'tpsl'] },
    { id: 'pay', q: 'How do I deposit or withdraw?', keys: ['deposit', 'deposits', 'withdraw', 'withdrawal', 'withdrawals', 'cashier', 'abepay', 'abipay', 'abe pay', 'abi pay', 'payment', 'payments', 'cash out', 'top up', 'add money', 'add funds', 'fund my', 'fund account', 'send money', 'how do i pay'],
      a: 'Deposits and withdrawals on ITC are handled through **AbePay**, not the Deriv cashier.\nTap the gold **Deposit** button at the top of the page (or **Deposit / Withdraw** in the side menu) and AbePay opens in a new tab: {abepay}\nFollow the steps inside AbePay. For amounts, fees, processing time or a payment that has not arrived, ask the team on {community} so they can check it with you.', next: ['demo', 'stake', 'contact'] },
    { id: 'accum', q: 'How do Accumulators work?', keys: ['accumulator', 'accumulators', 'growth rate', 'knocked out', 'knockout', 'barrier', 'barriers', 'ticks inside', 'counter', 'tick counter', 'x counter', 'streak', 'jet', 'plane', 'zero line', 'dotted line'],
      a: 'In **Deriv Trader** pick **Accumulators**, choose a growth rate (1% to 5%), set your stake and an optional take profit, then press **Buy**. Your contract keeps growing while the price stays between the two barriers.\nOn the chart the blue barriers start at the latest tick, the dotted line is the spot price, and the big **\u00D7** number counts how many ticks in a row the price has stayed inside. If a tick reaches a barrier the box turns red and the contract is knocked out.\nA higher growth rate means narrower barriers. Accumulators can lose the whole stake quickly, so keep your stake small.', go: [['manualtrader', 'Open Deriv Trader']], next: ['trader', 'tpsl', 'safe'] },
    { id: 'dock', q: 'What is the bar at the bottom?', keys: ['run bar', 'bottom bar', 'bar at the bottom', 'the bottom', 'dock', 'run button', 'pause', 'board', 'journal', 'transactions', 'summary', 'execution speed', 'fast switch', 'fast toggle', 'smooth mode'],
      a: 'On the bot pages the bar at the bottom has **Run** (starts the bot), **Pause** (while a bot is running), **Board** (opens the summary, transactions and journal) and the **Execution Speed** switch.\n**FAST** places trades as quickly as possible and **Smooth** is gentler. You can also change the speed in Settings. Only one bot can trade at a time.', go: [['settings', 'Open Settings']], next: ['bots', 'martingale', 'fix'] },
    { id: 'menu', q: 'What is in the menu?', keys: ['menu', 'pages', 'sections', 'features', 'what can i do', 'what does the site', 'everything', 'overview', 'tour', 'navigate', 'where is'],
      a: 'Here is what you will find:\n\u2022 **Dashboard**: your home screen.\n\u2022 **Bot Builder** and **Free Bots**: build, load and run bots.\n\u2022 **Analysis Tool**: live digit statistics and the Smart Scanner.\n\u2022 **ITC SpeedBot**: trades tick after tick.\n\u2022 **Bulk Trader** and **Deriv Trader**: place trades by hand.\n\u2022 **Market Hunter**: scans and trades the best market.\n\u2022 **Copy Trading**, **Risk Calculator**, **Trading View** charts, **Signals**, **Trade History**, **Settings** and the **Help centre**.\nAsk me about any of them.', next: ['start', 'bots', 'trader'] },
    { id: 'contracts', q: 'What do Over, Under, Even and Odd mean?', keys: ['over', 'under', 'even', 'odd', 'matches', 'differs', 'rise', 'fall', 'only ups', 'only downs', 'contract type', 'trade type', 'digit contract', 'last digit'],
      a: '\u2022 **Over / Under**: wins if the last digit is above / below the number you pick.\n\u2022 **Even / Odd**: wins if the last digit is even / odd.\n\u2022 **Matches / Differs**: wins if the last digit equals / is different from your digit.\n\u2022 **Rise / Fall**: wins if the price is higher / lower after the ticks you choose.\n\u2022 **Only Ups / Only Downs**: wins if every tick rises / falls.', next: ['analysis', 'trader'] },
    { id: 'markets', q: 'Which markets can I trade?', keys: ['which market', 'markets', 'market', 'volatility', 'synthetic', '1s', 'jump'],
      a: 'ITC works with Deriv\u2019s synthetic **Volatility** indices: Volatility 10, 25, 50, 75 and 100, and their 1-second (1s) versions. Jump indices are left out of the scanners.', next: ['analysis', 'ai'] },
    { id: 'safe', q: 'Is it safe? Can I win?', keys: ['is it safe', 'safe', 'scam', 'legit', 'guarantee', 'guaranteed', 'profit', 'win rate', 'sure win', 'make money', 'lose', 'risk'],
      a: 'Trading synthetic markets is risky. No tool here, whether bots, scanners, the AI or signals, can guarantee profit or predict the next tick, and you can lose your whole stake.\nStart small, always set a stop loss, practise on Demo, and never trade money you cannot afford to lose. Your Deriv password never reaches this site: you approve access on Deriv\u2019s own page.', next: ['tpsl', 'demo', 'risk'] },
    { id: 'fix', q: 'My bot will not start', keys: ['not starting', 'will not start', 'wont start', "won't start", 'not working', 'does not work', 'doesnt work', 'error', 'not trading', 'stuck', 'not placed', 'cannot run', "can't run", 'problem', 'issue', 'bug', 'failed'],
      a: 'Check these in order:\n1. You are **logged in** with Deriv.\n2. The **account selector** matches the account you connected.\n3. Your **balance** covers the stake (minimum $0.35).\n4. **Only one bot** can trade at a time, so stop any other bot, AI or SpeedBot first.\n5. Take profit is above 0, and stop loss is at least your stake.\n6. Refresh the page and try again.\nStill stuck? Message us on ' + '{community}.', next: ['login', 'contact'] },
    { id: 'install', q: 'How do I install the app?', keys: ['install', 'home screen', 'download', 'pwa', 'mobile app', 'android', 'iphone', 'ios', 'app'],
      a: 'ITC installs like an app. Tap the **Install the app** prompt when it appears, or go to **Settings \u2192 Install the app**.\nOn iPhone use Share \u2192 *Add to Home Screen*. On Android / Chrome use the browser menu \u2192 *Install app*.', go: [['settings', 'Open Settings']], next: ['login', 'start'] },
    { id: 'history', q: 'Where are my past trades?', keys: ['history', 'past trades', 'my trades', 'journal', 'results'],
      a: '**Trade History** lists the contracts bought from this site during your current browser session, and a bot\u2019s journal logs each run while it works. Your full record is also on your Deriv account statement.', go: [['history', 'Open Trade History']], next: ['bots', 'settings'] },
    { id: 'settings', q: 'What can I change in Settings?', keys: ['settings', 'preferences', 'clear saved bots', 'execution speed', 'fast', 'smooth', 'reset session', 'default market'],
      a: 'In **Settings** you can log in with Deriv, set an app **passcode**, log out with one swipe, choose your starting market, switch execution speed (Fast / Smooth), turn animations on or off, clear your saved bots, reset the session, install the app and see the connection status.', go: [['settings', 'Open Settings']], next: ['login', 'install'] },
    { id: 'price', q: 'Is there a fee?', keys: ['price', 'cost', 'free', 'subscription', 'membership', 'fee', 'fees', 'how much', 'pay'],
      a: 'I do not have details about fees or membership. Deriv\u2019s own contract payouts apply to your trades. For anything about prices or joining the club, please ask the team on {community}.', next: ['contact', 'about'] },
    { id: 'logout', q: 'How do I log out?', keys: ['log out', 'logout', 'sign out', 'signout', 'forget me', 'forget my login', 'switch account login'],
      a: 'Open **Settings**, find **Privacy & login** and swipe the **Log out** switch. ITC forgets that login on this device, and the next time you tap **Login** you start fresh with Deriv.', go: [['settings', 'Open Settings']], next: ['login', 'passcode', 'account'] },
    { id: 'passcode', q: 'Can I lock the app with a passcode?', keys: ['passcode', 'pass code', 'pin', 'lock the app', 'lock app', 'app lock', 'lock my app', '4 digit', 'four digit', 'forgot passcode', 'forgot my passcode', 'password for the app'],
      a: 'Yes, you can lock ITC with a **4-digit passcode**. Tap **Set passcode** in the side menu (or go to **Settings \u2192 Privacy & login**), choose your 4 digits and confirm them.\nFrom then on ITC asks for it whenever you open the app. It is saved on this device only, and you can change it or turn it off in Settings.\nIf you forget it, tap **Forgot passcode?** on the lock screen. That logs you out and removes the passcode so you can start again.', go: [['settings', 'Open Settings']], next: ['logout', 'login', 'safe'] },
    { id: 'contact', q: 'Contact the team', keys: ['contact', 'support', 'help me', 'talk to', 'human', 'owner', 'admin', 'telegram', 'whatsapp', 'tiktok', 'community', 'channel', 'group', 'join'],
      a: 'You can reach the team and join the community on {community}. The **Help centre** in the menu also has quick answers for every part of the platform.', go: [['help', 'Open Help centre']], next: ['start', 'fix'] },
    { id: 'proai', q: 'How does Pro AI work?', keys: ['pro ai', 'proai', 'how does pro ai', 'what is pro ai', 'pro ai work', 'scan and run', 'scan & run'],
      a: '**Pro AI** is the simple one: you set only your **stake, take profit and stop loss**, then tap **Scan & Run**. It looks through the markets by itself, picks what to trade and where, and stops when your take profit or stop loss is reached. \uD83D\uDE0A\nHow it decides is kept private, that is part of what makes ITC special. A scan reads past digits and cannot predict the next tick, so a run can lose. Practise on Demo first and keep the stake small.', go: [['__ai', 'Open the AI']], next: ['martingale', 'tpsl', 'safe'] },
    { id: 'recovery', q: 'How does recovery work?', keys: ['recovery', 'recover', 'after a loss', 'after loss', 'how does recovery work'],
      a: '**Recovery** is what a bot does after a losing trade. Each bot has its own way, and with **martingale** on the stake also rises so one win can win back the losses. How each bot decides is kept private. Because losses can grow quickly, always use a stop loss you can really afford. \uD83D\uDEE1\uFE0F', go: [['__ai', 'Open the AI']], next: ['martingale', 'proai'] },
    { id: 'moveai', q: 'Can I move the round buttons?', keys: ['move', 'drag', 'reposition', 'position', 'round button', 'aria button', 'scan button', 'in the way'],
      a: 'Yes. You can **drag** both round buttons, the **SCAN** AI button and me, to any spot on the screen. A quick tap opens them. The ITC AI button remembers where you left it. I always start in my original corner when you open the app, and you can move me from there.', next: ['ai', 'menu'] },
    { id: 'limits', q: 'Why did my bot skip ticks or stop?', keys: ['skipped a tick', 'skip', 'skipping', 'pacing', 'deriv limit', 'rate limit', 'call limit', 'stops by itself', 'stopped by itself', 'keeps stopping', 'phone sleep', 'screen off', 'background', 'only one bot', 'one bot'],
      a: 'A few common reasons:\n\u2022 **Deriv limits how many requests per minute** a bot can send. With many trades per tick on a 1-second market, SpeedBot skips ticks. Lower *Trades per tick* or use a slower market.\n\u2022 **A sleeping or backgrounded phone loses the connection.** Keep the app open with the screen on. SpeedBot asks the phone to stay awake while it runs.\n\u2022 **Only one bot can trade at a time.** Stop the running one first.\n\u2022 **Low balance or the wrong account** stops every bot. Fix it, then start again yourself.', go: [['speedbot', 'Open SpeedBot']], next: ['fix', 'speedbot', 'stake'] },
    { id: 'tpresult', q: 'What happens at take profit or stop loss?', keys: ['take profit reached', 'stop loss reached', 'profit dropped', 'final profit', 'final result', 'overshoot', 'target reached'],
      a: 'When **SpeedBot** touches your take profit or stop loss it **stops buying straight away**, waits for the trades still open to settle, and then shows the **real final result**. Trades already placed cannot be cancelled, so the final number can differ a little from the moment the target was touched. If those last trades bring it back inside your targets, it carries on.', next: ['tpsl', 'limits'] },
    { id: 'builder', q: 'Can I change a library bot before Run?', keys: ['bot builder', 'builder run', 'library bot', 'change market', 'change digit', 'prediction digit', 'trade type', 'contract type', 'change the bot'],
      a: 'Yes. Load a library bot in the **Bot Builder**, then change the **market, trade type** (Over/Under, Even/Odd, Rise/Fall, Matches/Differs), **side** and **prediction digit** in the Trade parameters boxes. **Run** trades what the boxes show. Stake, take profit, stop loss, martingale and multiplier follow the boxes too. A bot you build on the canvas runs what its blocks say, and the Market and trade type boxes stay in step with them.', go: [['botbuilder', 'Open Bot Builder']], next: ['bots', 'forge', 'martingale'] },
    { id: 'whyloss', q: 'Why do I keep losing?', keys: ['why do i lose', 'why am i losing', 'why does the bot lose', 'why did the bot lose', 'losing trades', 'why lose', 'why did i lose'],
      a: 'Honest answer: these markets are random, and every tool here reads **past** ticks, so none of them can see the next one. A scan can show what happened recently, not what will happen.\nWhat usually makes losses bigger: a high stake, **martingale** growing the stake after each loss, and chasing a loss right away.\nWhat helps: a small stake, a real stop loss, taking a break after a loss, and practising on **Demo** first.', go: [['riskcalc', 'Open Risk Calculator']], next: ['martingale', 'stakehelp', 'safe'] },
    { id: 'stakehelp', q: 'How much should I stake?', keys: ['how much should i stake', 'how much to stake', 'what stake', 'stake size', 'how much to trade with', 'bankroll', 'how much should i trade'],
      a: 'The minimum stake is **$0.35**. I can\u2019t tell you the right amount for your money, but a common rule is to keep the stake a very small part of your balance, and to set a stop loss that you could lose without it hurting you.\nIf martingale is on, remember the stake grows after losses. The **Risk Calculator** shows the worst case before you run.\nThis is general information, not financial advice.', go: [['riskcalc', 'Open Risk Calculator']], next: ['martingale', 'tpsl', 'whyloss'] },
    { id: 'tvparams', q: 'What is the Trade button on Trading View?', keys: ['trade button', 'trading view trade', 'tv params', 'trade from the chart', 'trade window', 'chart trade', 'set trade on chart'],
      a: 'On **Trading View** there is a small **Trade** button at the top right of the chart. It opens a small window where you choose the market, contract type (**Rise, Fall, Only Ups or Only Downs**), ticks, stake, take profit and stop loss.\nThe same settings carry over to the **Bot Builder**, so pressing Run there places the same trades.', go: [['dtrader', 'Open Trading View'], ['botbuilder', 'Open Bot Builder']], next: ['charts', 'bots', 'contracts'] },
    { id: 'multibot', q: 'Can I run two bots at once?', keys: ['two bots', 'run two', 'at the same time', 'same time', 'multiple bots', 'more than one bot', 'run together'],
      a: 'No. Only **one bot trades at a time**: ITC AI, Pro AI, Market Hunter, SpeedBot and the Bot Builder never trade together. Stop the running one first, then start the next. This keeps your balance and your take profit / stop loss easy to follow.', next: ['fix', 'limits', 'bots'] },
    { id: 'themeq', q: 'Dark or light mode?', keys: ['dark mode', 'light mode', 'theme', 'dark theme', 'light theme', 'night mode', 'too bright', 'too dark', 'switch theme'],
      a: 'Use the **Theme** switch in the side menu to change between dark and light. The Bot Builder canvas, the boards and the Trading View chart follow it: dark in dark theme, white in light theme.', next: ['menu', 'settings'] },
    { id: 'zoomq', q: 'Can I zoom the screen?', keys: ['zoom', 'pinch', 'pinch zoom', 'zoom in', 'zoom out', 'make it bigger', 'text too small'],
      a: 'On the phone, pinch-zoom is switched off so pages stay steady while you tap. The **Bot Builder canvas** is the exception: you can pinch it, and its toolbar also has zoom in / zoom out buttons.', go: [['botbuilder', 'Open Bot Builder']], next: ['bots', 'menu'] },
    { id: 'updates', q: 'How do I get the latest version?', keys: ['latest version', 'new version', 'old version', 'not updating', 'update the app', 'updated', 'update', 'refresh', 'cache', 'looks old'],
      a: 'ITC updates itself when you open it. If something still looks old:\n1. Close the app completely and open it again.\n2. On the website, refresh the page.\n3. Still old? Remove the installed app and install it again from **Settings \u2192 Install the app**.', go: [['settings', 'Open Settings']], next: ['install', 'fix'] },
    { id: 'conn', q: 'It says reconnecting', keys: ['reconnecting', 'connection lost', 'disconnected', 'offline', 'no internet', 'network', 'no data', 'no ticks', 'feed'],
      a: 'The live market feed reconnects by itself. Check your internet, give it a few seconds, and if it does not come back refresh the page.\nIf a bot was running, open the **Board** or **Trade History** to see exactly what was placed before you start it again.', go: [['history', 'Open Trade History']], next: ['fix', 'limits'] },
    { id: 'hunterstrat', q: 'Which strategies does Market Hunter have?', keys: ['hunter strategy', 'hunter strategies', 'market hunter strategy', 'dual sync', 'hedge', 'strategies', 'strategy'],
      a: 'Market Hunter comes with a few ready strategies and you pick one on its page. The way each one decides is kept private, so you only set the things that are yours: **stake (where asked), take profit and stop loss**.\nIt scans, picks a market and stops by itself when a target is reached.', go: [['markethunter', 'Open Market Hunter']], next: ['hunter', 'tpsl', 'safe'] },
    { id: 'ariacan', q: 'What can you help me with?', keys: ['what can you do', 'what can you help', 'what do you know', 'your features', 'abilities', 'how can you help', 'what do you do'],
      a: 'Quite a lot! \uD83D\uDE0A\n\u2022 Explain any page or tool on the site.\n\u2022 Show the **best market for any Over or Under digit, Even, Odd, Matches or Differs** right now from Smart Analysis. Just ask, for example *best market for Over 3* or *best Under 6*.\n\u2022 Help you fix a bot that will not start.\n\u2022 Open a page for you with one tap.\nI can\u2019t place trades for you or promise profit, and I only know ITC. If I can\u2019t answer something, the team can.', next: ['best_all', 'start', 'menu'] },
    { id: 'ticks', q: 'What are ticks and duration?', keys: ['what is a tick', 'what are ticks', 'tick duration', 'contract duration', 'duration', 'how long does a trade last', 'trade length'],
      a: 'A **tick** is one price update. The 1-second markets (1s) tick every second and the other Volatility markets about every 2 seconds. **Duration** is how many ticks a contract lasts: digit contracts are usually 1 tick, while Rise / Fall and Only Ups / Only Downs use the ticks you choose.', next: ['contracts', 'markets'] },
    { id: 'whichbot', q: 'Which bot is best for a beginner?', keys: ['best bot', 'which bot', 'beginner bot', 'recommend a bot', 'easiest bot', 'good bot', 'which one should i use'],
      a: 'I can\u2019t honestly call one bot the best, because none of them can promise results. A gentle way to begin:\n1. Switch to your **Demo** account.\n2. Open **Free Bots** and read the bot names; load one and watch it with a small stake.\n3. Try the **ITC AI** or **Market Hunter** if you would rather let the scanner pick the market.\n4. Always set take profit and stop loss.', go: [['freebots', 'Open Free Bots'], ['__ai', 'Open the AI']], next: ['demo', 'tpsl', 'safe'] },
    { id: 'dash', q: 'What is on the Dashboard?', keys: ['dashboard', 'home page', 'home screen page', 'welcome page', 'front page'],
      a: 'The **Dashboard** is your home page. It welcomes you to Imperium Traders Club, shows the account you are on, and has the **Join Deriv / Log In** button and the **Become a Deriv Partner** link. From there use the side menu to reach every other page.', go: [['dashboard', 'Open Dashboard']], next: ['menu', 'login', 'partner'] },
    { id: 'partner', q: 'How do I become a Deriv partner?', keys: ['deriv partner', 'become a partner', 'partner', 'referral', 'referrals', 'affiliate', 'earn commission', 'commission'],
      a: 'Tap **Become a Deriv Partner** on the Dashboard to see Deriv\u2019s partner programme. Eligibility and referral rewards are set by **Deriv\u2019s own terms**, so I can\u2019t promise any amount. Read their conditions on their page before you decide.', go: [['dashboard', 'Open Dashboard']], next: ['account', 'contact'] },
    { id: 'startmarket', q: 'Can I change the starting market?', keys: ['starting market', 'start market', 'default market', 'change my market', 'first market', 'default symbol'],
      a: 'Yes. In **Settings \u2192 Preferences** pick your **Starting market**. It is the market used first on the charts and analysis pages. You can still switch markets on each page.', go: [['settings', 'Open Settings']], next: ['markets', 'settings'] },
    { id: 'speedq', q: 'What does Fast or Smooth mean?', keys: ['fast or smooth', 'smooth animations', 'animations', 'fast mode', 'smooth mode', 'speed switch', 'execution speed switch', 'bot speed'],
      a: '**Execution Speed** has two settings: **Fast** and **Smooth**. Bots always start on Fast. You can change it with the switch on the Run bar at the bottom, or in **Settings**. Separately, *Smooth animations* in Settings turns animated numbers and transitions on or off.', go: [['settings', 'Open Settings']], next: ['dock', 'settings'] },
    { id: 'savedbots', q: 'Where are my saved bots kept?', keys: ['saved bots', 'my saved bot', 'lost my bot', 'bot disappeared', 'bot is gone', 'clear saved bots', 'bots saved', 'save bot where', 'cleared my bots'],
      a: 'Bots you build or save stay **in this browser on this device only**. If you clear your browser data, use **Clear my saved bots** or **Reset session** in Settings, or open ITC on another phone, they will not be there. Keep a note of the settings of any bot you care about.', go: [['settings', 'Open Settings'], ['freebots', 'Open Free Bots']], next: ['bots', 'settings'] },
    { id: 'speedrec', q: 'How does SpeedBot recovery work?', keys: ['speedbot recovery', 'speed bot recovery', 'recovery contract', 'same as main', 'recovery digit'],
      a: 'In **SpeedBot** the **Recovery** section lets you choose what to trade after a losing batch: *Same as main*, or another contract such as Over, Under, Even, Odd, Differs or Matches with its own digit. With **Martingale** on, the stake also rises after a losing batch. Use it carefully, because losses can grow quickly.', go: [['speedbot', 'Open SpeedBot']], next: ['martingale', 'speedbot', 'tpresult'] },
    { id: 'bulkq', q: 'How does Bulk Trader work?', keys: ['bulk trader', 'bulk trade', 'number of trades', 'no of trades', 'many trades at once', 'batch of trades'],
      a: '**Bulk Trader** lets you choose the market, trade type (Even/Odd, Over/Under, Matches/Differs or Rise/Fall), number of ticks, stake, number of trades and the prediction digit. It shows live digit statistics and the current tick next to your settings. Trades go on the account selected at the top.', go: [['bulktrader', 'Open Bulk Trader']], next: ['trader', 'tpsl', 'safe'] },
    { id: 'huntermore', q: 'What can I set in Market Hunter?', keys: ['hunter settings', 'hunter ticks', 'hunt button', 'stake on each side', 'market hunter settings', 'hunter stop', 'hunter martingale'],
      a: 'In **Market Hunter** you pick the **strategy**, how many **ticks** each round runs (1 to 10), the **stake on each side** where it asks, **take profit** and **stop loss**. **Martingale** stays on until you switch it off yourself. It only looks at the **1-second volatility** markets. Press **Hunt** to start and **Stop** to end it.', go: [['markethunter', 'Open Market Hunter']], next: ['hunter', 'hunterstrat', 'martingale'] },
    { id: 'aiopts', q: 'What can I set in ITC AI?', keys: ['what is a tick sample', 'what is the tick sample', 'itc ai settings', 'ai settings', 'tick sample', 'sample size', 'markets option', '1s volatilities only', 'scan for best market', 'scan rule'],
      a: 'In **ITC AI** you choose the contract (**Over / Under, Even / Odd, Matches or Differs**), the **tick sample** (100, 500 or 1,000 ticks) and which **markets** to look at (1-second first, 1-second only or all). Then set stake, take profit, stop loss and martingale and press **Scan for best market**. A bigger sample is steadier but reacts more slowly. The scan shows what happened, not what comes next.', go: [['__ai', 'Open the AI']], next: ['ai', 'analysis', 'tpsl'] },
    { id: 'entrydigit', q: 'What is the entry digit or threshold?', keys: ['entry digit', 'threshold', 'prediction digit', 'which digit', 'digit to pick', 'pick a digit'],
      a: 'It is the **digit your contract is based on**. For **Over / Under** it is the number the last digit must land above or below. For **Matches / Differs** it is the digit that must (or must not) match. On the Analysis Tool, ITC AI and SpeedBot you pick it from the row of digits 0 to 9.', next: ['contracts', 'analysis'] },
    { id: 'quickrun', q: 'Can I run a bot from the Analysis Tool?', keys: ['run a bot from the analysis tool', 'run a bot from analysis', 'run a loaded bot', 'quick execution', 'edit parameters', 'run from analysis', 'loaded bot', 'run bot from analysis'],
      a: 'Yes. At the top of the **Analysis Tool** there is a **Quick Execution** panel. Choose a bot that is already loaded in the Bot Builder, press **Run bot**, or tap **Edit parameters** to change it first. You can watch the live digit statistics while it works.', go: [['signals', 'Open Analysis Tool']], next: ['analysis', 'bots', 'dock'] },
    { id: 'scancompare', q: 'How does the Smart Scanner compare markets?', keys: ['ticks to compare', 'compare markets', 'market comparison', 'scanner compare', 'smart scanner options', 'compare recent'],
      a: 'The **Smart Scanner** in the Analysis Tool compares recent digit patterns across the synthetic markets. You choose the **contract type** (Over/Under, Even/Odd, Matches or Differs), the side, the entry digit and **how many ticks to compare** (100, 500 or 1,000). It lists observations from past ticks, not predictions.', go: [['signals', 'Open Analysis Tool']], next: ['analysis', 'best_all', 'safe'] },
    { id: 'riskfields', q: 'How do I use the Risk Calculator?', keys: ['how do i use the risk calculator', 'how to use the risk calculator', 'use the risk calculator', 'loss steps', 'number pad', 'dial pad', 'keypad', 'how much to risk', 'risk exposure', 'capital at risk', 'risk setup', 'calculate risk', 'stake sequence', 'base stake'],
      a: 'Look at your **balance** at the top, then tap the **number pad** to enter how much you are willing to risk in total. The calculator gives your **stake (5%)**, **take profit (10%)** and **stop loss (20%)** of that amount. Keep **Martingale** on to see the stake after each loss (the multiplier starts at x2, use + and - to change it) and the **risk exposure**: the most you can lose before the stop loss is reached. It assumes every listed stake is lost, so real results can differ.', go: [['riskcalc', 'Open Risk Calculator']], next: ['martingale', 'stakehelp', 'tpsl'] },
    { id: 'copydetail', q: 'How does Copy Trading copy my trades?', keys: ['real stake', 'copy log', 'demo to real', 'copy to real', 'copy clients', 'add client', 'copy multiplier', 'stake multiplier copy'],
      a: 'With the switch **ON**, every trade you place on your **Demo** account is also placed on your **Real** account, with the **Real stake \u00D7** multiplier you set. It applies to manual trades, Bulk Trader, bots and SpeedBot. Each client you add is copied too, and the **Copy log** lists what was copied. Client tokens are stored on this device only.', go: [['copytrading', 'Open Copy Trading']], next: ['copy', 'safe', 'demo'] },
    { id: 'password', q: 'Is my Deriv password safe?', keys: ['my password', 'deriv password', 'password safe', 'is my account safe', 'hack', 'hacked', 'steal', 'my token', 'privacy'],
      a: 'You log in on **Deriv\u2019s own page**, so your Deriv password never reaches ITC. Your login is kept on your device for up to 3 days, and you can turn on a **4-digit passcode** or swipe **Log out** in Settings. Never share your Deriv token or password with anyone, including people claiming to be admins.', go: [['settings', 'Open Settings']], next: ['passcode', 'logout', 'login'] },
    { id: 'helpcentre', q: 'Where is the Help centre?', keys: ['help centre', 'help center', 'documentation', 'user guide', 'manual', 'faq'],
      a: 'Open **Help** in the side menu. It has a short card for each part of the platform: Bot Builder, Bot Forge, Analysis Tool, Trading View, Bulk and Deriv Trader, and account safety, each with a button that takes you there.', go: [['help', 'Open Help centre']], next: ['menu', 'start'] },
    { id: 'best_all', q: 'Best markets right now', live: 'all', keys: ['best markets', 'best market', 'top markets', 'top market', 'market picks', 'which market', 'smart analysis picks', 'what market', 'good market', 'market percentages'],
      a: '', go: [['signals', 'Open the Analysis Tool'], ['__ai', 'Open the AI']], next: ['best_eo', 'best_ou', 'ai', 'hunter', 'safe'] },
    { id: 'best_eo', q: 'Best Even / Odd market', live: 'eo', keys: ['best even odd', 'best even', 'best odd', 'even odd market', 'even or odd market', 'which even', 'which odd', 'strongest even', 'strongest odd', 'even odd percentage', 'even odd percent'],
      a: '', go: [['signals', 'Open the Analysis Tool'], ['markethunter', 'Open Market Hunter']], next: ['best_ou', 'best_all', 'hunter', 'ai', 'safe'] },
    { id: 'best_ou', q: 'Best Over / Under market', live: 'ou', keys: ['best over under', 'best over', 'best under', 'over under market', 'over or under market', 'which over', 'which under', 'strongest over', 'strongest under', 'over under percentage', 'over under percent'],
      a: '', go: [['signals', 'Open the Analysis Tool'], ['__ai', 'Open the AI']], next: ['best_eo', 'best_all', 'ai', 'hunter', 'safe'] }
  ];
  // extra topics (aria-knowledge.js): {COMMUNITY} turns into the live community links
  if (Array.isArray(window.ITC_ARIA_EXTRA)) window.ITC_ARIA_EXTRA.forEach(e => { const raw = e.a; Object.defineProperty(e, 'a', { get: () => String(typeof raw === 'function' ? raw() : raw).split('{COMMUNITY}').join(community()), enumerable: true }); KB.push(e); });
  const START = ['best_all', 'best_eo', 'best_ou', 'learn', 'start', 'login', 'demo', 'pay', 'bots', 'ai', 'proai', 'hunter', 'speedbot', 'accum', 'analysis', 'tvparams', 'whichbot', 'whyloss', 'stakehelp', 'multibot', 'themeq', 'dash', 'savedbots', 'bulkq', 'huntermore', 'aiopts', 'entrydigit', 'quickrun', 'riskfields', 'copydetail', 'password', 'helpcentre', 'updates', 'safe', 'contact'];
  const GREET = /^(hi|hello|hey|hii+|yo|good (morning|afternoon|evening)|howdy|sup|salut|hola)\b/;
  const THANKS = /\b(thanks|thank you|thx|cheers|appreciate)\b/;
  const abepay = () => { const a = document.querySelector('.deposit-button'), u = (a && a.href) || 'https://app.abepayy.com/?ref=LEVON'; return '[Open AbePay](' + u + ')'; };
  const byId = id => KB.find(e => e.id === id);
  const norm = t => ' ' + String(t || '').toLowerCase().replace(/[\u2019']/g, "'").replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim() + ' ';
  // she understands typos and loose wording: (1) exact keys, (2) the same after fixing small spelling mistakes, (3) overlap of the important words
  const STOP = new Set('a an the is are am was be do does did i me my we you your it its to of in on at for and or but with about how what when where why which who can could would should will please tell show give need want like just so this that these those there here if as by from up out into than then too very really some any'.split(' '));
  let VOC = null;
  const vocab = () => { if (VOC) return VOC; VOC = new Set(); KB.forEach(e => (e.keys.concat([e.q])).forEach(k => norm(k).trim().split(' ').forEach(w => { if (w.length >= 4) VOC.add(w); }))); return VOC; };
  const near = (a, b) => { if (Math.abs(a.length - b.length) > 2) return false; const lim = a.length >= 8 ? 2 : 1; const m = a.length, n = b.length; let prev = Array.from({ length: n + 1 }, (_, k) => k); for (let x = 1; x <= m; x++) { const cur = [x]; let lo = x; for (let y = 1; y <= n; y++) { const v = Math.min(prev[y] + 1, cur[y - 1] + 1, prev[y - 1] + (a[x - 1] === b[y - 1] ? 0 : 1)); cur.push(v); if (v < lo) lo = v; } if (lo > lim) return false; prev = cur; } return prev[n] <= lim; };
  function fixTypos(n) {
    const V = vocab(); return ' ' + n.trim().split(' ').map(w => { if (w.length < 5 || V.has(w)) return w; let best = null; for (const v of V) if (v[0] === w[0] && near(w, v)) { best = v; break; } return best || w; }).join(' ') + ' ';
  }
  function score(n) {
    let best = null, top = 0;
    for (const e of KB) {
      let s = 0;
      for (const k of e.keys) { const hit = k.length <= 2 || !k.includes(' ') && k.length <= 3 ? n.includes(' ' + k + ' ') : n.includes(' ' + k); if (hit) s += k.length; }
      if (s > top) { top = s; best = e; }
    }
    return { best, top };
  }
  function overlap(n) {
    const qw = new Set(n.trim().split(' ').filter(w => w.length >= 3 && !STOP.has(w)));
    if (qw.size < 1) return null; let best = null, top = 0;
    for (const e of KB) {
      const ew = new Set(); e.keys.concat([e.q]).forEach(k => norm(k).trim().split(' ').forEach(w => { if (w.length >= 3 && !STOP.has(w)) ew.add(w); }));
      let hits = 0, len = 0; qw.forEach(w => { if (ew.has(w)) { hits++; len += w.length; } });
      const s = len * (hits >= 2 ? 1.4 : 1) / Math.sqrt(1 + Math.max(0, qw.size - hits));
      if (s > top) { top = s; best = e; }
    }
    return top >= 7 ? best : null;
  }
  function suggest(n0) {   // the three closest topics when nothing matches clearly, so she can ask what the person meant
    const qw = new Set(fixTypos(norm(n0)).trim().split(' ').filter(w => w.length >= 3 && !STOP.has(w))); if (!qw.size) return [];
    const sc = KB.filter(e => !e.live).map(e => { const ew = new Set(); e.keys.concat([e.q]).forEach(k => norm(k).trim().split(' ').forEach(w => { if (w.length >= 3 && !STOP.has(w)) ew.add(w); })); let s = 0; qw.forEach(w => { if (ew.has(w)) s += w.length; }); return { e, s }; }).filter(x => x.s >= 4).sort((a, b) => b.s - a.s).slice(0, 3);
    return sc.map(x => x.e);
  }
  function match(text) {
    const n = norm(text), f = fixTypos(n); let r = score(n); if (f !== n) { const r2 = score(f); if (r2.top > r.top) r = r2; }
    if (r.top >= 8) return r.best;   // a clear match
    const o = overlap(f); if (o) return o;   // loose wording: the topic that shares the most important words
    return r.top >= 3 ? r.best : null;
  }

  // ---------- look ----------
  const PICS = ['aria.jpg', 'aria-2.jpg', 'aria-3.jpg', 'aria-4.jpg', 'aria-5.jpg'], ROTATE_MS = 120000, PKEY = 'itc.aria.pic';
  let picIdx = 0; try { picIdx = ((Number(localStorage.getItem(PKEY)) || 0) + 1) % PICS.length; localStorage.setItem(PKEY, String(picIdx)); } catch (_) {}   // each time the site opens she shows the next photo, so all 5 get their turn   // her profile picture rotates to the next one every 2 minutes
  const AVATAR = '<img class="ariaPic" src="' + PICS[picIdx] + '" alt="' + NAME + '" width="96" height="96" draggable="false">';
  const css = document.createElement('style');
  css.textContent = '#ariaLauncher{position:fixed;right:12px;bottom:calc(32px + env(safe-area-inset-bottom,0px));width:54px;height:54px;padding:0;border-radius:50%;border:2px solid #f5c842;background:#14101f;box-shadow:0 4px 14px #000a;z-index:9000;cursor:pointer;overflow:visible;-webkit-tap-highlight-color:transparent}'
    + '#ariaLauncher img,#ariaPanel .ah .av img{width:100%;height:100%;border-radius:50%;display:block;object-fit:cover;pointer-events:none}#ariaLauncher .dot{position:absolute;right:0;bottom:0;width:11px;height:11px;border-radius:50%;background:#22c55e;border:2px solid #14101f}#ariaLauncher[aria-expanded="true"]{visibility:hidden}'
    + '#ariaPanel{position:fixed;right:10px;bottom:10px;width:min(380px,calc(100vw - 20px));height:min(580px,calc(100vh - 20px));display:none;flex-direction:column;background:#0f1115;color:#eef0f4;border:1px solid #f5c84299;border-radius:18px;box-shadow:0 10px 40px #000c;z-index:9001;overflow:hidden;font:14px/1.45 Inter,Arial,sans-serif}#ariaPanel.open{display:flex}'
    + '#ariaPanel .ah{display:flex;align-items:center;gap:10px;padding:10px 12px;background:linear-gradient(135deg,#2a1d4d,#14101f);border-bottom:1px solid #f5c84244}#ariaPanel .ah .av{width:56px;height:56px;flex:none;cursor:zoom-in}#ariaPanel .ah .av img{border:2px solid #f5c842}'
    + '#ariaPanel .ah b{display:block;font-size:15px}#ariaPanel .ah small{opacity:.75;font-size:12px}#ariaPanel .ah small i{display:inline-block;width:7px;height:7px;border-radius:50%;background:#22c55e;margin-right:5px}#ariaClose{margin-left:auto;background:none;border:0;color:#fff;font-size:24px;line-height:1;cursor:pointer;padding:4px 8px}'
    + '#ariaMsgs{flex:1;overflow-y:auto;padding:12px;display:flex;flex-direction:column;gap:9px;overscroll-behavior:contain}.am{max-width:86%;padding:9px 12px;border-radius:14px;word-wrap:break-word}.am.bot{align-self:flex-start;background:#1e222b;border-bottom-left-radius:4px}.am.me{align-self:flex-end;background:linear-gradient(135deg,#f5c842,#ff8a00);color:#111;border-bottom-right-radius:4px;font-weight:600}'
    + '.am a{color:#f5c842;text-decoration:underline}.am.me a{color:#111}.am p{margin:0 0 6px}.am p:last-child{margin:0}.ago{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}.ago button{background:#f5c84222;color:#f5c842;border:1px solid #f5c84266;border-radius:999px;padding:5px 11px;font:700 12px Inter,Arial,sans-serif;cursor:pointer}'
    + '.typing{display:flex;align-items:center;gap:8px;color:#aab}.typing span.d{display:inline-flex;gap:3px}.typing span.d i{width:6px;height:6px;border-radius:50%;background:#f5c842;opacity:.35;animation:ariaDot 1s infinite}.typing span.d i:nth-child(2){animation-delay:.2s}.typing span.d i:nth-child(3){animation-delay:.4s}@keyframes ariaDot{0%,100%{opacity:.25}50%{opacity:1}}'
    + '#ariaChips{display:flex;flex-wrap:wrap;gap:6px;padding:8px 12px;max-height:112px;overflow-y:auto;border-top:1px solid #ffffff14}#ariaChips button{background:#1e222b;color:#eef0f4;border:1px solid #f5c84255;border-radius:999px;padding:6px 11px;font:600 12px Inter,Arial,sans-serif;cursor:pointer}#ariaChips button:disabled,#ariaSend:disabled{opacity:.45;cursor:not-allowed}'
    + '#ariaForm{display:flex;gap:8px;padding:10px 12px;border-top:1px solid #ffffff14;background:#0b0d11}#ariaInput{flex:1;min-width:0;background:#1e222b;color:#fff;border:1px solid #ffffff22;border-radius:12px;padding:10px 12px;font:14px Inter,Arial,sans-serif}#ariaSend{background:linear-gradient(135deg,#f5c842,#ff8a00);color:#111;border:0;border-radius:12px;padding:0 16px;font:800 13px Inter,Arial,sans-serif;cursor:pointer}';
  css.textContent += '.ariaPic{transition:transform .45s ease;transform:perspective(260px) rotateY(0deg);backface-visibility:hidden}.ariaPic.flip{transform:perspective(260px) rotateY(90deg)}@media(prefers-reduced-motion:reduce){.ariaPic{transition:none}}';
  css.textContent += '#ariaLight{position:absolute;inset:0;z-index:5;display:none;align-items:center;justify-content:center;padding:14px;background:rgba(5,6,10,.94);cursor:zoom-out}#ariaLight.open{display:flex}#ariaLight img{max-width:100%;max-height:100%;border-radius:14px;border:2px solid #f5c842;object-fit:contain;box-shadow:0 8px 30px #000c}#ariaLight small{position:absolute;bottom:10px;left:0;right:0;text-align:center;color:#aab;font-size:11px}';

  css.textContent += '#ariaPanel #ariaChips{display:block;max-height:215px;overflow-y:auto;padding:8px 10px 10px;background:#0b0d11;overscroll-behavior:contain}#ariaPanel #ariaChips .chipHead{display:flex;align-items:center;justify-content:space-between;font:800 12px Inter,Arial,sans-serif;color:#f5c842;margin-bottom:4px}#ariaPanel #ariaChips .chipHead button{background:none;border:0;color:#aab;font:700 12px Inter,Arial,sans-serif;padding:4px 6px;cursor:pointer;border-radius:8px}'
    + '#ariaPanel #ariaChips .chipTitle{font:800 10px Inter,Arial,sans-serif;letter-spacing:.1em;opacity:.65;margin:8px 2px 5px}#ariaPanel #ariaChips .chipGrid{display:grid;grid-template-columns:1fr 1fr;gap:7px}#ariaPanel #ariaChips .chipCard{display:flex;align-items:center;gap:8px;text-align:left;border-radius:12px;border:1px solid #f5c84244;background:linear-gradient(135deg,#1e222b,#171a22);color:#eef0f4;padding:9px 10px;font:700 12px/1.25 Inter,Arial,sans-serif;cursor:pointer;-webkit-tap-highlight-color:transparent}'
    + '#ariaPanel #ariaChips .chipCard.wide{grid-column:1/-1}#ariaPanel #ariaChips .chipCard:active{transform:scale(.98);border-color:#f5c842}#ariaPanel #ariaChips .chipCard:disabled{opacity:.5}#ariaPanel #ariaChips .chipCard .ci{font-size:14px;line-height:1;flex:none;width:24px;height:24px;display:flex;align-items:center;justify-content:center;overflow:hidden;border-radius:50%;background:#ffffff10}#ariaPanel #ariaChips .chipCard{overflow:hidden}#ariaPanel #ariaChips .chipCard .ct{flex:1;min-width:0}';
  css.textContent += '#ariaPanel #ariaChips.shut{max-height:none;overflow:visible;padding-bottom:6px}#ariaPanel #ariaChips.shut .chipHead{margin-bottom:0}'
    + '#ariaClear{margin-left:auto;background:none;border:0;color:#fff;font-size:17px;line-height:1;cursor:pointer;padding:4px 8px;opacity:.8}#ariaClear+#ariaClose{margin-left:0}';
  // red story-style ring that glows on and off like a siren, on her round button and on her photo inside the chat
  css.textContent += '@keyframes ariaSiren{0%,100%{box-shadow:0 0 0 2px #ff1f3d,0 0 5px 1px #ff1f3d66}50%{box-shadow:0 0 0 2px #ff3b55,0 0 18px 7px #ff1f3dcc}}'
    + '@keyframes ariaSirenImg{0%,100%{box-shadow:0 0 0 1px #ff1f3d,0 0 4px 1px #ff1f3d66}50%{box-shadow:0 0 0 1px #ff3b55,0 0 14px 5px #ff1f3dcc}}'
    + '#ariaLauncher{border:3px solid #ff1f3d;animation:ariaSiren 1.2s ease-in-out infinite}#ariaPanel .ah .av img{border:3px solid #ff1f3d;animation:ariaSirenImg 1.2s ease-in-out infinite}#ariaLight img{border-color:#ff1f3d;box-shadow:0 0 22px 4px #ff1f3d99}'
    + '#ariaLauncher{display:grid;place-items:center}#ariaLauncher .ariaHeadset{display:block;pointer-events:none}'
    + '@media(prefers-reduced-motion:reduce){#ariaLauncher,#ariaPanel .ah .av img{animation:none;box-shadow:0 0 10px 3px #ff1f3d99}}';
  document.head.appendChild(css);
  const launcher = document.createElement('button'); launcher.id = 'ariaLauncher'; launcher.type = 'button'; launcher.setAttribute('aria-label', 'Chat with ' + NAME + ', your ITC assistant'); launcher.setAttribute('aria-expanded', 'false');
  const HEADSET = '<svg class="ariaHeadset" viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="#f5c842" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="2.5" y="13" width="4" height="6" rx="1.6"/><rect x="17.5" y="13" width="4" height="6" rx="1.6"/><path d="M19.5 19v.5a2.5 2.5 0 0 1-2.5 2.5h-3.5"/><rect x="11" y="20.2" width="3.5" height="3" rx="1.2" fill="#f5c842"/></svg>';
  launcher.innerHTML = HEADSET + '<span class="dot"></span>';
  const panel = document.createElement('section'); panel.id = 'ariaPanel'; panel.setAttribute('aria-label', NAME + ' \u00B7 ITC assistant');
  panel.innerHTML = '<div class="ah"><div class="av">' + AVATAR + '</div><div><b>' + NAME + '</b><small><i></i>ITC Assistant \u00B7 online</small></div><button id="ariaClear" type="button" aria-label="Start a new chat" title="New chat">\u21BB</button><button id="ariaClose" type="button" aria-label="Close chat">\u00D7</button></div>'
    + '<div id="ariaMsgs" aria-live="polite"></div><div id="ariaChips"></div><div id="ariaLight" role="dialog" aria-label="Photo"><img alt="' + NAME + '"><small>Tap anywhere to close</small></div>'
    + '<form id="ariaForm" autocomplete="off"><input id="ariaInput" type="text" maxlength="200" placeholder="Ask about the website\u2026 bots, markets, deposits" aria-label="Your question"><button id="ariaSend" type="submit">Send</button></form>';
  document.body.appendChild(launcher); document.body.appendChild(panel);
  document.body.appendChild(document.getElementById('ariaLight'));   // the photo opens over the whole screen
  const $ = id => document.getElementById(id), msgs = $('ariaMsgs'), chips = $('ariaChips'), input = $('ariaInput'), send = $('ariaSend');

  // ---------- rotating profile ----------
  { PICS.forEach(src => { const im = new Image(); im.src = src; });
    // three transitions only, picked at random: a flip (rotation), a fade and a spin. No sliding.
    const FX = [
      [[{ transform: 'perspective(260px) rotateY(0deg)' }, { transform: 'perspective(260px) rotateY(90deg)' }], [{ transform: 'perspective(260px) rotateY(-90deg)' }, { transform: 'perspective(260px) rotateY(0deg)' }]],
      [[{ opacity: 1 }, { opacity: 0 }], [{ opacity: 0 }, { opacity: 1 }]],
      [[{ transform: 'rotate(0deg)', opacity: 1 }, { transform: 'rotate(180deg)', opacity: 0 }], [{ transform: 'rotate(-180deg)', opacity: 0 }, { transform: 'rotate(0deg)', opacity: 1 }]]
    ];
    let fxIdx = -1, lastChange = Date.now();
    function change() {
      lastChange = Date.now(); picIdx = (picIdx + 1) % PICS.length; try { localStorage.setItem(PKEY, String(picIdx)); } catch (_) {}
      const imgs = document.querySelectorAll('.ariaPic'), reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
      const set = () => imgs.forEach(im => { im.src = PICS[picIdx]; });
      if (reduce || document.hidden || !imgs.length || !imgs[0].animate) { set(); return; }
      let k; do { k = Math.floor(Math.random() * FX.length); } while (k === fxIdx && FX.length > 1); fxIdx = k;
      const [outK, inK] = FX[k];
      imgs.forEach(im => { const o = im.animate(outK, { duration: 450, easing: 'ease-in', fill: 'forwards' }); o.onfinish = () => { im.src = PICS[picIdx]; const n = im.animate(inK, { duration: 500, easing: 'ease-out' }); n.onfinish = () => o.cancel(); }; });
    }
    setInterval(change, ROTATE_MS);
    document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - lastChange >= ROTATE_MS) change(); });   // a phone pauses timers in the background, so she changes photo when you come back
  }


  // ---------- live market picks (same engine and settings as Smart Analysis) ----------
  const ICONS = { learn: '🎓', best_all: '📊', best_eo: '🔵', best_ou: '🟢', start: '🚀', login: '🔑', demo: '🎮', pay: '💳', bots: '🤖', ai: '🧠', accum: '📈', hunter: '🎯', safe: '🛡️', contact: '💬', about: '🏛️', proai: '⚡', speedbot: '🚀', analysis: '🎨', tvparams: '📉', whichbot: '🧭', whyloss: '❓', stakehelp: '💰', multibot: '1️⃣', themeq: '🌗', updates: '🔄', conn: '📶', zoomq: '🔍', hunterstrat: '🏹', ariacan: '✨', ticks: '⏱️', recovery: '♻️', martingale: '📐', tpsl: '🎯', charts: '📉', trader: '🖐️', signals: '📡', copy: '👥', risk: '🧮', forge: '🛠️', menu: '🗺️', logout: '🚪', passcode: '🔒', install: '📲', history: '🧾', settings: '⚙️', price: '🏷️', limits: '⏳', tpresult: '🏁', builder: '🧩', dock: '⬇️', markets: '🌐', contracts: '🔢', stake: '💵', fix: '🔧', dash: '🏠', partner: '🤝', startmarket: '📍', speedq: '⚡', savedbots: '💾', speedrec: '♻️', bulkq: '📦', huntermore: '🎛️', aiopts: '🎚️', entrydigit: '🔢', quickrun: '▶️', scancompare: '🔬', riskfields: '🧮', copydetail: '👥', password: '🔑', helpcentre: '📖' };
  function liveReport(kind) {
    const md = window.ITC_MARKET_DATA, E = window.ITC_SIGNAL_ENGINE; if (!md || !E) return '⏳ The live market feed is not ready yet. Give it a few seconds and ask me again.';
    let win = 1000, eoMin = 55, maxPct = 10; try { const c = JSON.parse(localStorage.getItem('itc.autoScan.v2')); if (c) { if (Number(c.window) >= 30) win = Number(c.window); if (Number(c.eoMin)) eoMin = Number(c.eoMin); if (Number(c.maxPct)) maxPct = Number(c.maxPct); } } catch (_) {}
    let even = null, odd = null, over = null, under = null, ready = 0;
    for (const mk of md.getMarkets(1000)) {
      const d = (mk.ticks || []).map(t => t.digit).filter(x => Number.isInteger(x) && x >= 0 && x <= 9).slice(-win);
      if (d.length < Math.max(30, Math.round(win * 0.8))) continue; ready++;
      const r = E.analyse(d, { eoMin: 0.0001, maxPct });   // eoMin tiny so the Even and Odd shares of every market are always returned
      const ev = r.pct.reduce((a, v, k) => a + (k % 2 === 0 ? v : 0), 0), od = 100 - ev;
      if (!even || ev > even.pct) even = { pct: ev, name: mk.name };
      if (!odd || od > odd.pct) odd = { pct: od, name: mk.name };
      r.signals.forEach(sg => {
        if (sg.type === 'OVER' && (!over || sg.edge > over.edge)) over = { pct: sg.winPct, edge: sg.edge, name: mk.name, b: sg.barrier };
        if (sg.type === 'UNDER' && (!under || sg.edge > under.edge)) under = { pct: sg.winPct, edge: sg.edge, name: mk.name, b: sg.barrier };
      });
    }
    if (!ready) return '⏳ I am still collecting ticks from the markets. Give it a minute and ask me again.';
    const eo = (icon, label, x) => x.pct >= eoMin ? icon + ' **Best ' + label + ':** ' + x.name + ' · **' + x.pct.toFixed(1) + '%** ✅' : icon + ' **' + label + ':** ' + x.name + ' · **' + x.pct.toFixed(1) + '%**';   // below the person's own rule she just shows the percentage the market has right now
    const ou = (icon, label, x) => x ? icon + ' **Best ' + label + ' ' + x.b + ':** ' + x.name + ' · **' + x.pct.toFixed(1) + '%** wins ✅' : icon + ' **' + label + ':** no market fits the rule right now 😴';
    const out = ['📊 **Smart Analysis · last ' + win + ' ticks · ' + ready + ' markets**'];
    if (kind !== 'ou') { out.push(eo('🔵', 'Even', even)); out.push(eo('🟣', 'Odd', odd)); }
    if (kind !== 'eo') { out.push(ou('🟢', 'Over', over)); out.push(ou('🔴', 'Under', under)); }
    out.push('🛡️ Small stake, firm stop loss, and trade smart!');
    return out.join('\n');
  }

  // ---------- "best market for Over 3 / Under 6 / Even / Matches 5 ..." typed in her own words: she checks the same live ticks Smart Analysis uses ----------
  const NUMW = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9 };
  const digitsIn = t => t.replace(/\b(zero|one|two|three|four|five|six|seven|eight|nine)\b/g, w => NUMW[w]);
  function parseScan(n0) {
    const n = digitsIn(n0);
    const strong = /\b(best|top|strong\w*|safest|highest|recommend\w*|market\w*|scan|find|pick)\b/.test(n);
    const weak = /\b(give|show|get|any|is there|check|looking for|available|right now|currently)\b/.test(n) && !/\b(how (do|to|can|does)|what (is|are|does)|explain|mean|meaning|bot builder)\b/.test(n);
    if (!strong && !weak) return null;
    const out = [], seen = new Set(), add = (k, d) => { const id = k + d; if (!seen.has(id) && out.length < 4) { seen.add(id); out.push({ k, d }); } };
    const re = /\b(over|above|higher than|under|below|lower than|matches?|differs?)\s*(?:than\s*)?([0-9])\b/g; let m;
    while ((m = re.exec(n))) { const w = m[1]; add(/^(over|above|higher)/.test(w) ? 'OVER' : /^(under|below|lower)/.test(w) ? 'UNDER' : /^match/.test(w) ? 'MATCH' : 'DIFFER', Number(m[2])); }
    if (/\beven\b/.test(n)) add('EVEN', ''); if (/\bodd\b/.test(n)) add('ODD', '');
    return out.length ? out : null;
  }
  // "best Over / Under / Matches / Differs" asked without a digit: she asks which digit (a two-way chat)
  function needsDigit(n0) {
    const n = digitsIn(n0); if (/[0-9]/.test(n)) return null;
    if (!/\b(best|top|strong\w*|safest|market\w*|scan|find|pick|give|show)\b/.test(n)) return null;
    const m = /\b(over|above|under|below|matches?|differs?)\b/.exec(n); if (!m) return null;
    const w = m[1]; return /^(over|above)/.test(w) ? 'OVER' : /^(under|below)/.test(w) ? 'UNDER' : /^match/.test(w) ? 'MATCH' : 'DIFFER';
  }
  const LABELS = { OVER: 'Over', UNDER: 'Under', EVEN: 'Even', ODD: 'Odd', MATCH: 'Matches', DIFFER: 'Differs' };
  const reqLabel = r => LABELS[r.k] + (r.d === '' ? '' : ' ' + r.d);
  // one market per request, and only when it really stands out from pure chance; otherwise she says there is none right now
  function liveCustom(reqs, skip) {
    const md = window.ITC_MARKET_DATA; if (!md) return { text: '⏳ The live market feed is not ready yet. Give me a few seconds and ask again.', none: [], found: [] };
    let win = 1000, eoMin = 54; try { const c = JSON.parse(localStorage.getItem('itc.autoScan.v2')); if (c) { if (Number(c.window) >= 30) win = Number(c.window); if (Number(c.eoMin)) eoMin = Number(c.eoMin); } } catch (_) {}
    const bad = [], good = [];
    reqs.forEach(r => {
      if (r.k === 'OVER' && r.d > 8) bad.push('Over ' + r.d + ' can never win, because the last digit stops at 9. Over works from 0 to 8.');
      else if (r.k === 'UNDER' && r.d < 1) bad.push('Under ' + r.d + ' can never win, because no digit is below 0. Under works from 1 to 9.');
      else good.push(r);
    });
    const rows = good.map(r => ({ r, list: [] })); let ready = 0;
    for (const mk of md.getMarkets(1000)) {
      const d = (mk.ticks || []).map(t => t.digit).filter(x => Number.isInteger(x) && x >= 0 && x <= 9).slice(-win);
      if (d.length < Math.max(30, Math.round(win * 0.8))) continue; ready++;
      const cnt = Array(10).fill(0); d.forEach(x => { cnt[x]++; }); const pc = cnt.map(c => c * 100 / d.length);
      rows.forEach(row => { const r = row.r; let p;
        if (r.k === 'OVER') p = pc.reduce((a, v, k) => a + (k > r.d ? v : 0), 0); else if (r.k === 'UNDER') p = pc.reduce((a, v, k) => a + (k < r.d ? v : 0), 0);
        else if (r.k === 'MATCH') p = pc[r.d]; else if (r.k === 'DIFFER') p = 100 - pc[r.d]; else if (r.k === 'EVEN') p = pc.reduce((a, v, k) => a + (k % 2 === 0 ? v : 0), 0); else p = pc.reduce((a, v, k) => a + (k % 2 === 1 ? v : 0), 0);
        row.list.push({ name: mk.name, p }); });
    }
    if (!ready && good.length) return { text: '⏳ I am still collecting ticks from the markets. Give me a minute and ask again.', none: [], found: [] };
    const ICON = { OVER: '🟢', UNDER: '🔴', EVEN: '🔵', ODD: '🟣', MATCH: '🎯', DIFFER: '🚫' };
    const chance = r => ({ OVER: (9 - r.d) * 10, UNDER: r.d * 10, EVEN: 50, ODD: 50, MATCH: 10, DIFFER: 90 }[r.k]);
    const need = r => r.k === 'EVEN' || r.k === 'ODD' ? eoMin - 50 : r.k === 'MATCH' ? 2.5 : r.k === 'DIFFER' ? 1.5 : Math.max(1, Math.min(5, 99 - chance(r)));   // points above pure chance it must reach
    const out = [], none = [], found = [], shown = [];
    rows.forEach(({ r, list }) => {
      list.sort((a, b) => b.p - a.p); const top = list.find(x => !(skip && skip.has(reqLabel(r) + '|' + x.name))); const again = Boolean(skip && skip.size);
      if (!top) { none.push(r); out.push('😴 There is no other market for **' + reqLabel(r) + '** at the moment. Markets change quickly, so ask me again in a minute. 🔄'); return; }
      const edge = top.p - chance(r);
      if (edge >= need(r)) {
        found.push(r); shown.push(reqLabel(r) + '|' + top.name);
        const praise = edge >= need(r) * 2 ? pick(['🔥 This one is really standing out right now!', '💎 A strong gap above the usual chance.', '🚀 Looking good, a standout market!']) : pick(['👍 A decent edge over the usual chance.', '✨ A good one to keep an eye on.', '🌟 Worth a look right now.']);
        out.push(ICON[r.k] + ' **Best ' + reqLabel(r) + ' right now** ✨\n📍 **' + top.name + '**\n📈 **' + top.p.toFixed(1) + '%** of the last ' + win + ' ticks went that way (' + chance(r) + '% is pure chance)\n' + praise);
      } else { none.push(r); out.push(again ? '😴 There is no other market for **' + reqLabel(r) + '** that stands out right now. Markets change quickly, so ask me again in a minute. 🔄' : '😴 Right now there is **no best market for ' + reqLabel(r) + '**. Nothing is standing out above the usual chance. Markets change quickly, so ask me again in a minute. 🔄'); }
    });
    bad.forEach(b => out.push('⚠️ ' + b));
    if (found.length) out.push('🛡️ Small stake, firm stop loss, and trade smart!');
    return { text: out.join('\n'), none, found, shown };
  }

  // ---------- chat ----------
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmt = t => t.split(/\n/).map(l => '<p>' + esc(l).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\*(.+?)\*/g, '<i>$1</i>').replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>') + '</p>').join('');
  const scroll = () => { msgs.scrollTop = msgs.scrollHeight; };
  function add(who, html, go) {
    const d = document.createElement('div'); d.className = 'am ' + who; d.innerHTML = html;
    if (go && go.length) { const g = document.createElement('div'); g.className = 'ago'; go.forEach(([page, label]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.addEventListener('click', () => open_(page)); g.appendChild(b); }); d.appendChild(g); }
    msgs.appendChild(d); scroll(); return d;
  }
  function open_(page) {
    noBye = true; setOpen(false); noBye = false; if (voiceOn() && window.ITC_ARIA_CLIPS) window.ITC_ARIA_CLIPS.say('page');
    if (page === '__abepay') { const a = document.querySelector('.deposit-button'); window.open((a && a.href) || 'https://app.abepayy.com/?ref=LEVON', '_blank', 'noopener'); return; }
    if (page === '__ai') { const b = document.getElementById('circleAILauncher'); if (b) b.click(); return; }
    const link = document.querySelector('.nav-link[data-page="' + page + '"]') || document.querySelector('[data-page="' + page + '"]'); if (link) link.click();
  }
  let chipsOpen = false, lastIds = [];   // the question cards stay hidden until the person taps Show
  function showChips(ids) {   // question cards in rows: live market picks first, then help topics
    lastIds = ids; chips.innerHTML = '';
    const head = document.createElement('div'); head.className = 'chipHead';
    head.innerHTML = '<span>✨ Questions</span><button type="button" aria-label="Show or hide the questions" aria-expanded="' + chipsOpen + '">' + (chipsOpen ? '▾ Hide' : '▸ Show') + '</button>';
    head.querySelector('button').addEventListener('click', () => { chipsOpen = !chipsOpen; showChips(lastIds); if (chipsOpen) chips.scrollTop = 0; });
    chips.appendChild(head); chips.classList.toggle('shut', !chipsOpen); if (!chipsOpen) return;
    const box = document.createElement('div'); chips.appendChild(box);
    const draw = () => {
      box.innerHTML = ''; const list = ids.map(byId).filter(Boolean);
      const group = (title, items) => {
        if (!items.length) return; const t = document.createElement('div'); t.className = 'chipTitle'; t.textContent = title; box.appendChild(t);
        const g = document.createElement('div'); g.className = 'chipGrid';
        items.forEach((e, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'chipCard' + (e.live === 'all' || (items.length % 2 === 1 && i === items.length - 1) ? ' wide' : ''); b.disabled = busy; b.innerHTML = '<span class="ci">' + (ICONS[e.id] || '💡') + '</span><span class="ct">' + esc(e.q) + '</span>'; b.addEventListener('click', () => { if (busy) return; chipsOpen = false; showChips(lastIds); ask(e.q, e); }); g.appendChild(b); });
        box.appendChild(g);
      };
      group('📡 LIVE PICKS FROM SMART ANALYSIS', list.filter(e => e.live)); group('💬 HELP & HOW-TO', list.filter(e => !e.live));
    };
    draw();
  }
  let busy = false, welcomed = false;
  const setBusy = on => { busy = on; send.disabled = on; input.disabled = on; chips.querySelectorAll('button').forEach(b => { b.disabled = on; }); };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  // ---------- a more human voice ----------
  const pick = a => a[Math.floor(Math.random() * a.length)];
  let lastLead = '', lastEntry = null;
  const part = () => { const h = new Date().getHours(); return h < 5 ? 'night' : h < 12 ? 'morning' : h < 18 ? 'afternoon' : 'evening'; };
  const hello = () => part() === 'night' ? 'Hi, you\u2019re up late! \uD83C\uDF19' : 'Good ' + part() + '! \uD83D\uDC4B';
  const welcomeText = () => {
    const opener = pick([
      hello() + ' Welcome to **Imperium Traders Club**! \uD83C\uDF1F I\u2019m **' + NAME + '**, your ITC assistant.',
      hello() + ' So glad you\u2019re here! \uD83D\uDC9B I\u2019m **' + NAME + '**, your ITC assistant.',
      hello() + ' Welcome in! \u2728 I\u2019m **' + NAME + '**, and I know this website inside out.'
    ]);
    const offer = pick([
      'Bots, markets, deposits, settings or a quick best-market check: ask me in your own words.',
      'Ask me anything about the site, from your first login to your first bot. I\u2019ll keep it simple.',
      'Tell me what you want to do and I\u2019ll point you to the right place.'
    ]);
    const fun = pick([
      'And yes, I do jokes. Say \u201Ctell me a joke\u201D any time. \uD83D\uDE04',
      'I take your trading seriously, but not myself. Ask for a joke when you need a smile. \uD83D\uDE09',
      'Need a break from the charts? Say \u201Ctell me a joke\u201D. \uD83D\uDE0E'
    ]);
    return opener + '\n' + offer + '\n' + fun + '\nTap **Show** under the chat to see topics.';
  };
  const LEADS = ['Sure thing.', 'Good question!', 'Happy to explain.', 'Of course!', 'Glad you asked.', 'Let me help with that.', 'Here\u2019s the idea.'];
  const LIST_LEADS = ['Sure, here\u2019s the quick version:', 'Here\u2019s how it goes:', 'Okay, step by step:'];
  const LEAD_BY = { safe: ['I\u2019ll be straight with you.'], fix: ['Don\u2019t worry, this is usually quick to sort out.', 'Let\u2019s work through it together.'], pay: ['Easy one.', 'Sure thing.'], about: ['Happy to tell you about us!'], martingale: ['Good thing to ask about before you use it.'] };
  const OUTRO_GO = ['Want me to take you there?', 'I can open it for you if you like.', 'Tap below and I\u2019ll take you straight there.'];
  const OUTRO = ['Does that make sense?', 'Anything else you\u2019d like to know?', 'Tell me if you want me to go over any part again.'];
  const lines = e => e.a.replace(/\{community\}/g, community()).replace(/\{abepay\}/g, abepay());
  // turns a knowledge entry into one or two chat bubbles with a friendly lead-in and a gentle follow-up
  function compose(e) {
    const body = lines(e), rows = body.split('\n'), isList = /^(\d\.|\u2022)/.test(rows[0]);
    let lead = ''; if (Math.random() < 0.8) { const pool = (LEAD_BY[e.id] || (isList ? LIST_LEADS : LEADS)).filter(l => l !== lastLead); lead = pick(pool.length ? pool : LEADS); lastLead = lead; }
    const outro = Math.random() < 0.65 ? pick(e.go && e.go.length ? OUTRO_GO : OUTRO) : '';
    if (body.length < 260) return [fmt([lead, body, outro].filter(Boolean).join(isList ? '\n' : ' ').replace(/\n/g, '\n'))];
    if (isList) return [fmt(lead || pick(LIST_LEADS)), fmt(body + (outro ? '\n' + outro : ''))];
    return [fmt((lead ? lead + ' ' : '') + rows[0]), fmt(rows.slice(1).join('\n') + (outro ? '\n' + outro : ''))].filter(x => x !== '');
  }
  let swLead = null;   // one short greeting line (only ever after a greeting in another language), followed by the normal English answer
  async function say(parts, go, nextIds, open) {
    if (swLead && parts.length) { parts = parts.slice(); parts[0] = fmt(swLead) + parts[0]; } swLead = null;
    await wait(PAUSE_MIN + Math.random() * (PAUSE_MAX - PAUSE_MIN));   // nothing shown yet: she has not "seen" it
    for (let i = 0; i < parts.length; i++) {
      const plain = parts[i].replace(/<[^>]+>/g, '');
      const ms = (i === 0 ? Math.max(2500, Math.min(5000, 1500 + plain.length * 14)) : Math.max(1500, Math.min(3500, 900 + plain.length * 12))) + Math.random() * 600;
      const t = document.createElement('div'); t.className = 'am bot typing'; t.innerHTML = '<span>' + NAME + ' is typing</span><span class="d"><i></i><i></i><i></i></span>'; msgs.appendChild(t); scroll();
      await wait(ms); t.remove(); add('bot', parts[i], i === parts.length - 1 ? go : null);
    }
    if (open) chipsOpen = true;
    showChips(nextIds); setBusy(false); if (panel.classList.contains('open') && window.innerWidth > 700) input.focus();
  }
  const say1 = (text, go, next, open) => say([fmt(text)], go, next, open);
  // small talk and feelings: she answers these like a person would, before looking for a topic
  const JOKES = ["Why don't scientists trust atoms? Because they make up everything! ⚛️", "I told my plants they were doing great. They've been growing on me ever since. 🌱", "Why did the scarecrow win an award? He was outstanding in his field! 🌾", "What do you call a fake noodle? An impasta! 🍝", "Why did the bicycle fall over? It was two-tired! 🚲", "I asked my phone for motivation. It said \"1% battery\" and still gave its best. 🔋", "Fun fact: you have survived 100% of your bad days so far. That's a perfect record! 💪", "Today's forecast: a 100% chance of you being awesome, with scattered moments of genius. 🌈", "Why did the sun go to school? To get a little brighter! ☀️", "I'm reading a book about anti-gravity. It's impossible to put down! 📚", "What did the ocean say to the beach? Nothing, it just waved. 🌊", "Why was the math book sad? Too many problems. Good thing you're great at solving them! ➗", "Two muffins are in an oven. One says, \"It's getting hot in here!\" The other says, \"Whoa, a talking muffin!\" 🧁", "Why did the tomato blush? It saw the salad dressing! 🍅", "Why do bees have sticky hair? Because they use honeycombs! 🐝", "My bed and I have a strong relationship. It's the hardest thing to leave every morning. 🛏️", "What do you call a bear with no teeth? A gummy bear! 🐻", "Why did the coffee file a police report? It got mugged! ☕", "I used to hate facial hair, but then it grew on me. 😄", "What's orange and sounds like a parrot? A carrot! 🥕", "Why did the cookie go to the doctor? It felt crumby. 🍪 Don't worry, you're not crumby, you're a whole cookie!", "I would tell you a construction joke, but I'm still working on it. 🏗️", "Why did the picture go to jail? It was framed! 🖼️", "Remember: even the moon has bad days, and it still shows up every night. 🌙", "What do you call a sleeping dinosaur? A dino-snore! 🦕", "Positivity tip: if life gives you lemons, ask for the salt and tequila. Or just make lemonade. 🍋 (Lemonade is wiser.)", "Why did the music teacher need a ladder? To reach the high notes! 🎵", "I'm so good at sleeping that I can do it with my eyes closed. 😴", "Why did the trader bring a ladder to the market? Because someone told them prices were going up! 🪜", "Patience is the only indicator that never repaints. 🧘", "I told my stop loss a secret. It said, \"Don't worry, I know exactly when to leave.\" 😎", "Why is Take Profit such a good friend? It knows when it's time to go home happy. 🏠💰", "Even and Odd walked into a café. The waiter asked, \"Who's paying?\" They said, \"It's 50/50.\" ☕", "A tick walked into a market and left before I could finish the story. ⏱️"];
  const JOKES_TRADE = ["Why did the trader bring a ladder to the market? Because someone told them prices were going up! 🪜", "Patience is the only indicator that never repaints. 🧘", "I told my stop loss a secret. It said, \"Don't worry, I know exactly when to leave.\" 😎", "Why is Take Profit such a good friend? It knows when it's time to go home happy. 🏠💰", "Even and Odd walked into a café. The waiter asked, \"Who's paying?\" They said, \"It's 50/50.\" ☕", "A tick walked into a market and left before I could finish the story. ⏱️"];
  JOKES.push("My wallet and I have a lot in common: we both look better when green. 💚", "Why did the candlestick go to therapy? Too many ups and downs. 🕯️", "I tried to catch a falling knife once. Now I only watch it from a safe distance. 🔪😅", "What is a trader's favourite kind of music? Anything with a good run. 🎶", "Why don't traders play hide and seek? Good luck hiding when the market is always watching. 👀", "I asked the market for advice. It said, \"Wait.\" Then it moved without me. 😂", "Why did the digit 7 stay calm? It knew it was lucky. 🍀", "A trader's best exercise? Jumping to conclusions is not it. Stretching the stop loss is worse. 🏋️", "Zero is the only digit that can say it has nothing to lose. 😄", "Why did the stake go to school? To get a little more value. 🎓", "What did the demo account say to the real one? Don't worry, I'll show you how it's done. 🎮");
  JOKES_TRADE.push("Why do traders love coffee? Because it's the only thing that goes up 5 times a day. ☕", "My take profit and I are in a relationship. It always knows when to say enough. 💍", "What's a trader's favourite number? The one after the take profit. 🎯", "Risk management is just saying 'no' to yourself, politely, with numbers. 🧮");
  let jokeBag = [], lastJoke = false;
  const nextJoke = (trading) => { if (trading) return pick(JOKES_TRADE) + '\n' + pick(['Want another one? 😄', 'Say "another" for more!']); if (!jokeBag.length) jokeBag = JOKES.slice().sort(() => Math.random() - 0.5); return jokeBag.pop() + '\n' + pick(['Want another one? 😄', 'I have plenty more, just say "another". 😉', 'Smile on! 😊 Ask me anything when you are ready.']); };
  const cheer = () => pick(['Here is a little sunshine for you: ', 'Sprinkling some good vibes: ', 'Brain break time! ', 'Because you deserve a smile: ']) + nextJoke();
  function human(n) {
    const t = n.trim().replace(/'/g, ''), words = t ? t.split(' ').length : 0, C = community();   // apostrophes dropped: i'm -> im, don't -> dont
    if (/\b(i lost|i just lost|lost (all|my|so much|everything)|blew|blown|wiped out|losing (a lot|so much|again)|keep losing|keeps losing|lost again)\b/.test(t))
      return { text: 'Oh no, I\u2019m really sorry. \uD83D\uDC9B That\u2019s a horrible feeling, and I won\u2019t pretend it doesn\u2019t sting.\nLosses are part of trading these markets and no tool here can prevent them. If I were you I\u2019d take a break before trading again. When you come back, keep the stake small, always set a stop loss, and practise on Demo first.\nIf trading ever starts to feel out of control, please talk to someone you trust. And if a bot did something you did not expect, tell me what happened and I\u2019ll help you check it.', next: ['safe', 'tpsl', 'fix'] };
    if (/\b(i ?m (so |really )?(angry|upset|frustrated|annoyed|stressed|sad|tired of)|so frustrated|this is (rubbish|trash|useless|annoying|frustrating))\b/.test(t))
      return { text: 'I\u2019m sorry you\u2019re feeling that way. \uD83D\uDC9B Tell me what\u2019s going wrong and I\u2019ll do my best to help. If I can\u2019t fix it, the team on ' + C + ' can step in.', next: ['fix', 'contact'] };
    if (/\b(stupid|useless|dumb|idiot|shut up|you suck|worst)\b/.test(t))
      return { text: 'I\u2019m sorry I let you down. Tell me what you\u2019re trying to do and I\u2019ll try again, or the team on ' + C + ' can help you directly.', next: ['fix', 'contact'] };
    if (/\b(joke|jokes|funny|make me laugh|something funny|cheer me up|cheer up|humou?r|i am bored|im bored|bored)\b/.test(t) || (lastJoke && /^(another( one)?|one more|more|again|next( one)?|go on|more jokes?)$/.test(t))) { lastJoke = true; return { text: nextJoke(/\b(trad(e|er|ing)|market|forex|chart|bot|stake)\b/.test(t)), next: ['best_all', 'proai', 'ariacan'] }; }
    lastJoke = false;
    if (/\b(are you (a |an )?(real|human|person|robot|bot|ai|girl|woman|man)|is this (a |an )?(bot|ai|robot|human|real person)|who made you|who built you|who created you|who are you|what are you|your name|who is aria|real person|talking to a (bot|human|person))\b/.test(t))
      return { text: 'I\u2019m **Aria**, your ITC assistant. \uD83D\uDE0A No coffee breaks, no days off: I\u2019m ITC\u2019s digital assistant, made of code, charts and a lot of love for this site. I know every corner of it, and I\u2019ll always be honest when I don\u2019t know something.\nFor anything that needs a real human, the team is on ' + C + '.', next: ['about', 'start', 'contact'] };
    if (/\b(how are you|how r u|how are u|how is it going|how ?s it going|how do you do|what ?s up|wassup|you good)\b/.test(t))
      return { text: pick(['I\u2019m doing well, thanks for asking! \uD83D\uDE0A How about you? What can I help you with?', 'Doing great, thank you! It\u2019s always nice when someone stops by. What can I do for you?']), next: START };
    if (/\b(love you|i like you|marry me|be my (girlfriend|friend))\b/.test(t))
      return { text: 'Aww, that\u2019s sweet of you! \uD83D\uDE0A I\u2019m just your ITC assistant, but I\u2019m glad I\u2019ve been useful. What can I help you with next?', next: START };
    if (/\b(you are|you ?re|u r|ur) (so |very |really |such a )?(nice|great|good|cute|sweet|beautiful|pretty|smart|amazing|helpful|awesome|lovely|kind|clever)\b/.test(t))
      return { text: pick(['That\u2019s really kind of you, thank you! \uD83D\uDE0A', 'Thank you, that made my day! \uD83D\uDE0A']) + ' What else can I help you with?', next: START };
    if (/\b(bye|goodbye|see you|cya|good night|goodnight|take care|talk later|gotta go)\b/.test(t))
      return { text: pick(['Take care, and trade safe! \uD83D\uDC4B I\u2019m here whenever you need me.', 'Bye for now! \uD83D\uDC4B Come back any time you have a question.']), next: START };
    if (/\b(i dont understand|dont understand|didnt get|did not get|not clear|im confused|confused|explain (it )?(better|simply|again|more)|what do you mean|say that again|more simply|simpler)\b/.test(t))
      return lastEntry ? { text: 'No worries, let me put it more simply.\n' + lines(lastEntry).split('\n')[0].split(/(?<=[.!?])\s+/)[0] + '\nTell me which part is confusing and I\u2019ll go through it with you.', go: lastEntry.go, next: lastEntry.next || START, keep: true }
                       : { text: 'Sorry about that! Tell me which part is confusing and I\u2019ll explain it step by step.', next: START };
    if (/^(yes|yeah|yep|yup|sure|please|ok please|okay please|go ahead|do it|take me|take me there|show me|open it|yes please|sure please)$/.test(t)) {
      if (lastEntry && lastEntry.go && lastEntry.go.length) { const g = lastEntry.go[0]; return { text: pick(['On it! Opening ', 'Sure, opening ', 'Opening ']) + g[1].replace(/^Open\s+/i, '') + ' for you.', open: g[0], next: lastEntry.next || START }; }
      return { text: 'Great! What would you like to know?', next: START };
    }
    if (/^(no|nope|nah|nothing|no thanks|no thank you|that ?s all|that is all|i ?m good|all good)$/.test(t))
      return { text: pick(['No problem! I\u2019m here if you think of anything else. \uD83D\uDE0A', 'All good! Just tap me any time you need a hand.']), next: START };
    if (/^(more|tell me more|go on|and|continue|what else)$/.test(t))
      return { text: lastEntry ? 'Sure! Here are a few things people ask next:' : 'Sure! Here are some things I can help with:', next: lastEntry && lastEntry.next ? lastEntry.next : START, keep: true };
    if (words <= 3 && /^(ok|okay|k|kk|cool|nice|alright|great|got it|i see|understood|sounds good|noted|perfect|awesome|wow|oh|oh ok|oh okay|hmm|hmmm)$/.test(t))
      return { text: pick(['Glad that helped! \uD83D\uDE0A Anything else?', 'Great! Let me know if you want to know anything else.', 'Perfect. I\u2019m here if you need more.']), next: START };
    if (/^(are you there|you there|anyone there|anybody there|hello\?|hi\?|hey\?|aria)$/.test(t))
      return { text: 'I\u2019m here! \uD83D\uDE0A What can I help you with?', next: START };
    return null;
  }
  // after a scan answer she suggests something close, as a question
  function scanOffer(res) {
    if (res.none && res.none.length) {
      const r = res.none[0], alt = r.k === 'OVER' ? [{ k: 'OVER', d: Math.max(0, r.d - 1) }, { k: 'OVER', d: Math.min(8, r.d + 1) }] : r.k === 'UNDER' ? [{ k: 'UNDER', d: Math.max(1, r.d - 1) }, { k: 'UNDER', d: Math.min(9, r.d + 1) }] : [{ k: 'EVEN', d: '' }, { k: 'ODD', d: '' }];
      const uniq = alt.filter((a, i) => alt.findIndex(b => b.k === a.k && b.d === a.d) === i && !(a.k === r.k && a.d === r.d));
      if (uniq.length) return { scan: uniq, ask: 'Would you like me to check ' + uniq.map(reqLabel).join(' and ') + ' instead? \uD83D\uDE0A' };
    }
    if (res.found && res.found.length) { const r = res.found[0], alt = r.k === 'EVEN' || r.k === 'ODD' ? [{ k: 'OVER', d: 2 }, { k: 'UNDER', d: 7 }] : [{ k: 'EVEN', d: '' }, { k: 'ODD', d: '' }]; return { scan: alt, ask: 'Want me to check ' + alt.map(reqLabel).join(' and ') + ' as well? \uD83D\uDE0A' }; }
    return null;
  }
  let lastScan = null;   // the last market search, so "look for another market" carries on from it
  async function scanReply(reqs, more) {
    const skip = more && lastScan ? new Set(lastScan.skip) : new Set();
    const res = liveCustom(reqs, skip); (res.shown || []).forEach(k => skip.add(k)); lastScan = { reqs, skip };
    lastEntry = { id: 'custom_scan', go: [['signals', 'Open the Analysis Tool'], ['__ai', 'Open the AI']], next: ['best_all', 'best_eo', 'best_ou', 'ai', 'safe'] };
    offer = scanOffer(res);
    await say([fmt(res.text + (offer ? '\n' + offer.ask : '\n' + pick(['Want me to check another one for you? 😊', 'Shall I look at another market type?'])))], lastEntry.go, lastEntry.next);
  }
  let offer = null;   // what she just asked the person, so a short "yes" or a digit carries on the conversation
  const YES = /^(yes|yeah|yep|yup|sure|ok|okay|please|yes please|go ahead|do it|why not|alright|sure thing)$/;
  // "How did my bots do today?" is answered from the person's own saved trades (ea-extras.js keeps the journal).
  const resultsIntent = n => {
    const mine = /\b(my|our)\b/.test(n) && /\b(bot|bots|ea|trades?|results?|profits?|performance|win ?rate|journal|wins|losses)\b/.test(n);
    const how = /\b(how (did|is|are|was|have|has)|what (is|was|were|are)|show|tell me|any)\b/.test(n) && /\b(bot|bots|ea|trades?|results?|profits?|performance|win ?rate)\b/.test(n) && /\b(today|week|so far|doing|did|done|made|earned|lost|results?|profit|performance|overall|total|all time)\b/.test(n);
    if (!(mine || how)) return null;
    if (/\b(how (do|can|to)|why|what is a|what are the)\b/.test(n) && !/\bmy\b/.test(n)) return null;
    return /\b(week|7 days|seven days)\b/.test(n) ? 'week' : /\b(all time|overall|total|ever|since the start)\b/.test(n) ? 'all' : 'today';
  };
  async function ask(text, entry) {
    if (busy) return; const q = String(text || '').trim(); if (!q) return;
    add('me', esc(q)); input.value = ''; setBusy(true);
    let qe = q; swLead = null;   // qe = the question in the English wording her topics know (aria-swahili.js reads other-language questions quietly)
    if (!entry && window.ITC_ARIA_SW) { try { const s = window.ITC_ARIA_SW.read(q); if (s) {
      if (s.kind === 'greet') { await say1(s.swReply + ' ' + pick(['How can I help you today?', 'What can I do for you?', 'I\u2019m ' + NAME + ', your ITC assistant. What would you like to know?']), null, START, true); return; }
      if (s.kind === 'thanks') { await say1(s.swReply + ' ' + pick(['Anything else I can help with?', 'Is there anything else you\u2019d like to know?']), null, START); return; }
      if (s.kind === 'bye') { await say1(s.swReply + ' ' + pick(['Come back any time you have a question.', 'I\u2019m here whenever you need me.']), null, START); return; }
      if (s.text) qe = s.text; swLead = s.swReply || null; } } catch (_) {} }
    const n = norm(qe).trim(); const pending = offer; offer = null;
    if (!entry && pending) {
      if (pending.digitFor) { const dm = /^\D*([0-9])\D*$/.exec(digitsIn(n)); if (dm) { await scanReply([{ k: pending.digitFor, d: Number(dm[1]) }]); return; } }
      else if (YES.test(n)) {
        if (pending.scan) { await scanReply(pending.scan); return; }
        if (pending.entry) entry = pending.entry;
      }
    }
    if (!entry) {
      const h = human(n);
      if (h) { if (!h.keep) lastEntry = null; if (h.open) setTimeout(() => open_(h.open), 3500); await say1(h.text, h.go, h.next || START); return; }
    }
    if (!entry && window.ITC_ARIA_SKILLS) { let k = null; try { k = await window.ITC_ARIA_SKILLS.handle(qe); } catch (_) {} if (k) { if (k.open) setTimeout(() => open_(k.open), 3000); await say1(k.text, k.go, k.next || START); return; } }
    if (!entry) { const rs = resultsIntent(n); if (rs) { const r = window.ITC_EA_STATS ? window.ITC_EA_STATS(rs) : null; await say1(r ? r.text + (r.empty ? '' : '\nOpen **Tools** on the ITC EA for every trade, the backtest and the market ranking.') : 'Open the ITC EA once and I will start keeping track of your trades.', [['sniper', 'Open ITC EA']], START); return; } }
    const sc = !entry && parseScan(n);
    if (sc) { await scanReply(sc); return; }
    if (!entry && lastScan && /\b(another|other|next|different|else|more)\b.*\b(market|markets|one|ones|option|options)\b|\b(try|check|look|scan|search|find)\b.*\b(again|another|other|different|next)\b|^(again|another|another one|next|next one|something else|any other|what about another)$|\bsomething else\b/.test(n)) {
      await scanReply(lastScan.reqs, !/\b(again|refresh|recheck)\b/.test(n)); return;   // "another market" shows the next best one; "again" looks afresh
    }
    const nd = !entry && needsDigit(n);
    if (nd) { offer = { digitFor: nd }; await say1(pick(['Sure! 😊 Which digit would you like for ' + LABELS[nd] + '?', 'Happy to check! Which ' + LABELS[nd] + ' digit are you thinking of?']) + (nd === 'OVER' ? ' (any from 0 to 8)' : nd === 'UNDER' ? ' (any from 1 to 9)' : ' (0 to 9)'), null, ['best_all', 'best_eo', 'best_ou']); return; }
    const e = entry || match(qe);
    if (e) {
      lastEntry = e; const parts = e.live ? [fmt(liveReport(e.live))] : compose(e);
      if (!e.live && !/^learn/.test(e.id) && e.next && e.next.length && Math.random() < 0.7 && !/\?\s*$/.test(parts[parts.length - 1].replace(/<[^>]+>/g, ''))) {   // keep the chat two-way: she offers the next topic as a question
        const nx = e.next.map(byId).find(x => x && !x.live);
        if (nx) { parts[parts.length - 1] += fmt(pick(['Curious about \u201C', 'Shall we look at \u201C', 'Would you like to hear about \u201C']) + nx.q.replace(/\?$/, '') + '\u201D next? \uD83D\uDE0A'); offer = { entry: nx }; }
      }
      if (!e.live && Math.random() < 0.16 && !/^learn|loss|lose|risk|martingale|stoploss|tpsl|safe|habit|password|login|pay|deposit|withdraw|abepay|fix|contact|help/i.test(e.id) && parts.length) parts[parts.length - 1] += fmt('\n\n😄 ' + nextJoke());   // a light moment now and then, never on money or problem topics
      if (!e.live && !offer && !picksOffered && !/^learn|^best_|^custom|^y_top|loss|lose|risk|safe|password|login|pay|deposit|withdraw|abepay|fix|contact|help|about|hello|bye/i.test(e.id) && parts.length && byId('best_all')) {   // after a real question she softly asks if they would like to see the strongest markets
        picksOffered = true; offer = { entry: byId('best_all') };
        parts[parts.length - 1] += fmt('\n\n\uD83D\uDCE1 ' + pick(['By the way, would you like me to check which markets look strongest right now?', 'Would you like me to look at which markets are strongest at the moment?', 'Shall I check the live markets for you and show the strongest ones?']));
      }
      await say(parts, e.go, e.next || START); return;
    }
    if (GREET.test(n)) { await say1(hello() + ' I\u2019m ' + NAME + ', your ITC assistant. Ask me anything about the website, as softly or as plainly as you like, or tap a question below. \uD83C\uDF37', null, START, true); return; }
    if (THANKS.test(n)) { await say1(pick(['You\u2019re very welcome! \uD83D\uDE0A', 'Anytime!', 'Happy to help!', 'My pleasure!', 'Anytime! I only accept payment in good vibes. \uD83D\uDE04', 'You\u2019re welcome! I\u2019d wave, but I\u2019m just a chat bubble. \uD83D\uDC4B']) + ' Anything else I can help with?', null, START); return; }
    { const c = suggest(n); if (c.length) { await say1(pick(['I want to be sure I understand you, dear. \uD83C\uDF38 Did you mean one of these?', 'I\u2019m not quite sure yet, but let\u2019s find it together. \uD83C\uDF3C Is it one of these?']) + '\nOr tell me a bit more in your own words.', null, c.map(x => x.id), true); return; } }
    await say1(pick(['I\u2019m sorry, I didn\u2019t quite catch that. Could you say it another way for me? \uD83C\uDF37', 'Forgive me, I\u2019m not sure I understood. Would you try different words? \uD83C\uDF3C', 'I\u2019d love to get this right for you. Could you tell me a little differently? \uD83C\uDF38']) + '\nI can help with logging in, bots, Market Hunter, the SCAN AI, passcode, settings and risk. For anything else, the team on ' + community() + ' will be glad to help.', null, START, true);
  }
  // ---- Aria's welcome: the words appear line after line, in step with her recorded voice ----
  // The text always shows. The recorded voice plays only while Aria's speaker is ON (turn it on or off at any time and it joins in or stops).
  // It is played with the Web Audio engine, not an <audio> tag, so the phone does not show a music / media notification for it.
  const WELCOME = [
    ['Hi, and welcome to ITC, the Imperium Traders Club!', 'I\u2019m Aria, your trading assistant.'],
    ['Here you can scan the markets with our AI tools, find the best market to trade, and watch every digit move live on the Analysis Tool.'],
    ['You can build your own bots on the Bot Builder, or use our ready-made bots.', 'You can set up Auto Trades, get alerts when a strong setup appears, and even copy other traders.'],
    ['I\u2019m here to answer your questions, open pages for you, and help you plan your stakes and your risk.', 'Trade smart, stay disciplined, and never risk more than you can afford to lose.'],
    ['So, what would you like to do first?']
  ];
  const WSEG = [[0, 4.0], [4.46, 6.36], [6.79, 14.7], [15.25, 19.06], [19.52, 25.19], [25.73, 31.33], [31.82, 36.3], [36.78, 38.84]];   // when each sentence is spoken in the recording
  const WEND = 38.9;
  let noBye = false, byeSaid = false, closedAt = 0;
  let wel = null, actx = null, abytes = null, abuf = null, asrc = null;
  const voiceOn = () => Boolean(window.ITC_VOICE && window.ITC_VOICE.isOn('aria'));
  const ctxGet = () => { try { if (!actx) { const C = window.AudioContext || window.webkitAudioContext; if (C) actx = new C(); } if (actx && actx.state === 'suspended') actx.resume(); } catch (_) {} return actx; };
  const prefetch = () => { if (!abytes) abytes = fetch('sounds/aria-welcome.mp3').then(r => r.arrayBuffer()).catch(() => null); return abytes; };
  const decode = () => abuf ? Promise.resolve(abuf) : prefetch().then(b => new Promise((res, rej) => { const c = ctxGet(); if (!b || !c) return rej(); c.decodeAudioData(b.slice(0), x => res(abuf = x), rej); }));
  function stopVoice() { if (asrc) { try { asrc.onended = null; asrc.stop(); } catch (_) {} asrc = null; } }
  const wpos = () => (performance.now() - wel.base) / 1000;
  function playVoice() {   // starts the recording at the point the words have reached
    if (!wel || wel.done || asrc || !voiceOn()) return;
    ctxGet();
    decode().then(buf => {
      if (!wel || wel.done || asrc || !voiceOn()) return;
      const p = wpos(); if (p >= buf.duration - 0.1) return;
      const src = actx.createBufferSource(); src.buffer = buf; src.connect(actx.destination);
      src.onended = () => { if (asrc === src) asrc = null; }; src.start(0, p); asrc = src;
    }).catch(() => {});
  }
  function stopWelcome() { stopVoice(); }
  function welcomeHtml() {
    return WELCOME.map(line => '<p>' + line.map(sent => '<span class="aw-s">' + sent.split(' ').map(w => '<span class="aw">' + esc(w) + '</span>').join(' ') + '</span>').join(' ') + '</p>').join('');
  }
  // auto-follow: the chat slowly scrolls down with the new words; if the person swipes, it follows their hand instead (and follows again once they are back at the bottom)
  let follow = true, lastSet = -1;
  msgs.addEventListener('scroll', () => { if (Math.abs(msgs.scrollTop - lastSet) < 2) return; follow = msgs.scrollHeight - msgs.clientHeight - msgs.scrollTop < 40; }, { passive: true });
  function followDown() {
    if (!follow) return;
    const d = msgs.scrollHeight - msgs.clientHeight - msgs.scrollTop;
    if (d > 1) { msgs.scrollTop = msgs.scrollTop + Math.max(1, d * 0.14); lastSet = msgs.scrollTop; }
  }
  function startWelcome(bubble, onDone) {
    if (wel) { cancelAnimationFrame(wel.raf); stopVoice(); }
    const sents = [...bubble.querySelectorAll('.aw-s')], words = [];
    sents.forEach((el, i) => {
      const ws = [...el.querySelectorAll('.aw')], seg = WSEG[i] || WSEG[WSEG.length - 1];
      const wt = ws.map(w => w.textContent.length + (/[,]$/.test(w.textContent) ? 3 : 0) + (/[.!?]$/.test(w.textContent) ? 5 : 0)), tot = wt.reduce((a, b) => a + b, 0);
      let cum = 0; ws.forEach((w, k) => { words.push({ el: w, p: w.closest('p'), t: seg[0] + (seg[1] - seg[0]) * cum / tot }); cum += wt[k]; });
      el._s = seg[0]; el._e = seg[1];
    });
    bubble.querySelectorAll('p').forEach(p => { p.style.display = 'none'; });   // a line only exists once its first word is spoken: the reply grows as she speaks, it is not a blank page waiting to be filled
    const show = w => { if (!w.el.classList.contains('on')) { w.el.classList.add('on'); if (w.p && w.p.style.display === 'none') w.p.style.display = ''; } };
    follow = true;
    const st = wel = { base: performance.now(), done: false, raf: 0 };
    const tick = () => {
      if (wel !== st) return; const p = wpos();
      words.forEach(w => { if (w.t <= p) show(w); });
      sents.forEach(el => el.classList.toggle('cur', p >= el._s - 0.05 && p <= el._e + 0.35));
      followDown();
      if (p > WEND) { words.forEach(show); sents.forEach(el => el.classList.remove('cur')); st.done = true; stopVoice(); followDown(); if (onDone) onDone(); return; }
      st.raf = requestAnimationFrame(tick);
    };
    prefetch(); if (window.ITC_ARIA_CLIPS) window.ITC_ARIA_CLIPS.prefetch(); tick();
    if (voiceOn()) playVoice();
  }
  window.addEventListener('itc:voice', e => {   // the speaker button was tapped while the welcome is still running
    const d = e.detail; if (!d || d.key !== 'aria' || !wel || wel.done) return;
    d.handled = true; if (d.on) playVoice(); else stopVoice();
  });
  const WELCOME_TEXT = 'Hello! \uD83D\uDC4B Welcome to **Imperium Traders Club**. I\u2019m **Aria**, and I know this place inside out.\n'
    + '\uD83D\uDD0D Find the best market to trade\n'
    + '\uD83E\uDD16 Build your own bots or use ready-made ones\n'
    + '\u26A1 Auto Trades, strong-setup alerts and copy trading\n'
    + '\uD83D\uDCCA Watch every digit move live\n'
    + 'Ask me anything, or pick a topic below. And remember: trade smart, and never risk more than you can afford to lose. \uD83D\uDC9B';
  let picksOffered = false;   // she offers the live market picks once per visit, and only after the person has asked her something
  function setOpen(on) {
    panel.classList.toggle('open', on); launcher.setAttribute('aria-expanded', String(on)); if (!on) { const lb = document.getElementById('ariaLight'); if (lb) lb.classList.remove('open'); stopWelcome(); if (!noBye && welcomed && (!wel || wel.done) && !byeSaid && voiceOn() && window.ITC_ARIA_CLIPS) { byeSaid = true; setTimeout(() => window.ITC_ARIA_CLIPS.say('bye'), 80); } if (welcomed) closedAt = Date.now(); }
    if (on && !welcomed) {
      welcomed = true;
      if (voiceOn()) { ctxGet(); const b = add('bot', welcomeHtml()); b.dataset.welcome = '1'; startWelcome(b, () => { chipsOpen = false; showChips(START); }); }   // speaker ON: she speaks and the words appear in step with her voice
      else {   // speaker OFF: the whole welcome is there to read at your own pace, nothing moves or scrolls
        const b = add('bot', fmt(WELCOME_TEXT)); b.dataset.welcome = '1'; chipsOpen = false; showChips(START);
        requestAnimationFrame(() => { msgs.scrollTop = Math.max(0, b.getBoundingClientRect().top - msgs.getBoundingClientRect().top + msgs.scrollTop - 8); });   // start reading from the first line
      }
    }
    else if (on && wel && !wel.done && voiceOn()) playVoice();
    else if (on && welcomed && (!wel || wel.done) && voiceOn() && closedAt && Date.now() - closedAt > 300000 && window.ITC_ARIA_CLIPS) { closedAt = 0; window.ITC_ARIA_CLIPS.say('back'); }   // opened again after a while
    if (on) { scroll(); }
  }
  const light = $('ariaLight'), lightImg = light.querySelector('img'), avBox = panel.querySelector('.ah .av');
  avBox.setAttribute('role', 'button'); avBox.setAttribute('aria-label', 'Enlarge photo');
  avBox.addEventListener('click', () => { lightImg.src = PICS[picIdx]; light.classList.add('open'); }); light.addEventListener('click', () => light.classList.remove('open'));

  // ---- Drag me anywhere. I always start in my original corner when the app opens (nothing is saved); a tap still opens the chat. ----
  { let dragging = false, moved = false, sx = 0, sy = 0, ox = 0, oy = 0;
    const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
    const place = (l, t) => { l = clamp(l, 4, window.innerWidth - launcher.offsetWidth - 4); t = clamp(t, 4, window.innerHeight - launcher.offsetHeight - 4); launcher.style.setProperty('left', l + 'px', 'important'); launcher.style.setProperty('top', t + 'px', 'important'); launcher.style.setProperty('right', 'auto', 'important'); launcher.style.setProperty('bottom', 'auto', 'important'); };
    launcher.style.touchAction = 'none';
    launcher.addEventListener('pointerdown', e => { if (e.button > 0) return; const r = launcher.getBoundingClientRect(); sx = e.clientX; sy = e.clientY; ox = r.left; oy = r.top; dragging = true; moved = false; try { launcher.setPointerCapture(e.pointerId); } catch (_) {} });
    launcher.addEventListener('pointermove', e => { if (!dragging) return; const dx = e.clientX - sx, dy = e.clientY - sy; if (!moved && Math.hypot(dx, dy) < 6) return; moved = true; place(ox + dx, oy + dy); });
    const end = () => { dragging = false; };
    launcher.addEventListener('pointerup', end); launcher.addEventListener('pointercancel', end);
    launcher.addEventListener('click', e => { if (moved) { e.stopImmediatePropagation(); e.preventDefault(); moved = false; } }, true);   // a drag must not also open the chat
    window.addEventListener('resize', () => { if (launcher.style.left) { const r = launcher.getBoundingClientRect(); place(r.left, r.top); } });
  }
  $('ariaClear').addEventListener('click', () => { if (busy) return; msgs.innerHTML = ''; lastEntry = null; chipsOpen = false; welcomed = false; setOpen(true); });
  { const nav = document.getElementById('ariaToggleNav'), sw = document.getElementById('ariaSwitch');
    const apply = on => { try { localStorage.setItem(AKEY, on ? '1' : '0'); } catch (_) {}
      document.documentElement.classList.toggle('aria-off', !on); if (!on) setOpen(false);
      if (nav) { nav.classList.toggle('aria-on', on); nav.setAttribute('aria-checked', String(on)); const l = nav.querySelector('.tt-label'); if (l) l.textContent = 'Aria: ' + (on ? 'On' : 'Off'); }
      if (sw) sw.checked = on; };
    if (nav) nav.addEventListener('click', () => apply(!ariaOn())); if (sw) sw.addEventListener('change', () => apply(sw.checked));
    apply(ariaOn()); }
  launcher.addEventListener('click', () => setOpen(true)); $('ariaClose').addEventListener('click', () => setOpen(false));
  $('ariaForm').addEventListener('submit', ev => { ev.preventDefault(); ask(input.value); });
  document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && panel.classList.contains('open')) { if (light.classList.contains('open')) light.classList.remove('open'); else setOpen(false); } });

})();
