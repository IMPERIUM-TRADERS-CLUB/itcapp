// Aria's extra knowledge: more topics and many more ways of asking them. Loaded before aria.js.
window.ITC_ARIA_EXTRA = [
{
"id": "x_forgotpw",
"q": "I forgot my Deriv password",
"keys": [
"forgot password",
"forgot my password",
"reset password",
"reset my password",
"cant remember password",
"lost my password",
"password reset"
],
"a": "Your Deriv password is handled by **Deriv**, not ITC. On Deriv's login page tap **Forgot password** and follow their steps. ITC never sees or stores your password. 🔐",
"go": [
[
"settings",
"Open Settings"
]
],
"next": [
"login",
"safe"
]
},
{
"id": "x_noaccount",
"q": "I don't have a Deriv account",
"keys": [
"no deriv account",
"dont have deriv",
"do not have deriv",
"create deriv account",
"open deriv account",
"register deriv",
"sign up deriv",
"how to register",
"create account",
"new account",
"open an account"
],
"a": "You need a free **Deriv** account to trade here. Tap **Login** in Settings, and on Deriv's page choose **Sign up**. Once you have it, log in and you will see your Demo and Real accounts in the top selector. Start on Demo. 🎮",
"go": [
[
"settings",
"Open Settings"
]
],
"next": [
"login",
"demo"
]
},
{
"id": "x_loginfail",
"q": "Login does not work",
"keys": [
"login not working",
"cant login",
"cannot login",
"cant log in",
"cannot log in",
"login failed",
"login error",
"login problem",
"stuck on login",
"login loop",
"keeps logging out",
"logs me out",
"keep logging out"
],
"a": "Try these in order:\n1. Check your internet and refresh the page.\n2. Open the site in your **default browser** (Chrome or Safari), not inside another app's built-in browser.\n3. Log out in **Settings**, then log in again.\n4. If you installed the app, close it fully and reopen.\nYou stay logged in for up to **3 days**, after that you log in again. If it still fails, message the team on {COMMUNITY}.",
"go": [
[
"settings",
"Open Settings"
]
],
"next": [
"login",
"fix",
"contact"
]
},
{
"id": "x_switchacct",
"q": "How do I switch between Demo and Real?",
"keys": [
"switch account",
"change account",
"switch to real",
"switch to demo",
"real account",
"demo account selector",
"account selector",
"which account",
"change to real"
],
"a": "Use the **account selector at the top** of the app. Pick **Demo** to practise with virtual money or **Real** to trade with your own money. Trades always go on the account that is selected, so check it before you press Run. ✅",
"next": [
"demo",
"safe"
]
},
{
"id": "x_resetdemo",
"q": "How do I reset my demo balance?",
"keys": [
"reset demo",
"reset demo balance",
"demo balance",
"refill demo",
"demo money",
"demo ran out",
"demo finished",
"top up demo"
],
"a": "Next to the **Demo** account selector there is a small **rotating-arrows button**. Tap it to reset your demo balance back to the starting amount. It only affects Demo, never your Real account. 🔄",
"next": [
"demo",
"x_switchacct"
]
},
{
"id": "x_multidevice",
"q": "Can I use ITC on two devices?",
"keys": [
"two devices",
"another phone",
"another device",
"new phone",
"change phone",
"laptop and phone",
"pc and phone",
"use on laptop",
"use on pc",
"different device"
],
"a": "Yes. Open ITC on any device and log in with Deriv. Your login is kept **on that device** for up to 3 days, and your passcode and saved bots live in that browser, so on a new device you set them up again. Do not run bots on two devices at once on the same account.",
"next": [
"login",
"savedbots"
]
},
{
"id": "x_tokenask",
"q": "Is it safe to give my Deriv token?",
"keys": [
"deriv token",
"api token",
"share token",
"give token",
"send token",
"token safe"
],
"a": "**Never share your Deriv token or password with anyone**, even someone who says they are an admin. ITC logs you in through Deriv's own page, so you never need to send a token to a person. If someone asks for it, it is a scam. 🚫",
"next": [
"safe",
"password"
]
},
{
"id": "x_whoseaccount",
"q": "Whose money does ITC trade with?",
"keys": [

"whose money",
"trade with my money",
"does itc hold my money",
"itc balance",
"where is my money",
"who holds my money"
],
"a": "ITC never holds your money. Trades go straight to **your own Deriv account**, and your balance stays with Deriv. ITC is a workspace of tools that sends the trades you set up.",
"next": [
"safe",
"pay"
]
},
{
"id": "x_deposit",
"q": "How do I deposit?",
"keys": [
"how to deposit",
"how do i deposit",
"deposit money",
"add money",
"add funds",
"fund my account",
"top up account",
"put money",
"deposit button",
"make a deposit",
"deposit funds"
],
"a": "Tap the **Deposit** button at the top. Deposits and withdrawals on ITC go through **AbePay**: it opens in a new tab, you choose the amount and follow the steps, and the money arrives in your Deriv account. Make sure you are on the right account, and start small. 💳",
"go": [
[
"__abepay",
"Open AbePay"
]
],
"next": [
"x_withdraw",
"pay"
]
},
{
"id": "x_withdraw",
"q": "How do I withdraw?",
"keys": [
"how to withdraw","can i withdraw","how can i withdraw",
"how do i withdraw",
"withdraw money",
"cash out",
"take out money",
"withdrawal",
"withdraw button",
"get my money out",
"payout my money"
],
"a": "Tap the button that alternates **Deposit / Withdraw** at the top, then choose withdraw on **AbePay** and follow the steps. Withdrawals are also done through AbePay, not the Deriv cashier. Check the amount and details carefully before you confirm. 💸",
"go": [
[
"__abepay",
"Open AbePay"
]
],
"next": [
"x_deposit",
"pay"
]
},
{
"id": "x_paytime",
"q": "How long do deposits or withdrawals take?",
"keys": [
"how long deposit","how long does a withdrawal","how long does withdrawal","withdrawal take","deposit take",
"how long withdraw",
"deposit delay",
"withdrawal delay",
"deposit pending",
"withdrawal pending",
"money not arrived",
"not received",
"deposit not showing",
"not reflecting",
"has not arrived"
],
"a": "Times depend on the payment method and AbePay's processing. If your deposit or withdrawal is taking longer than expected, keep your payment reference and message the team on {COMMUNITY} so they can check it with you. Please do not pay twice while waiting.",
"go": [
[
"__abepay",
"Open AbePay"
]
],
"next": [
"x_deposit",
"contact"
]
},
{
"id": "x_mindeposit",
"q": "What is the minimum deposit?",
"keys": [
"minimum deposit",
"min deposit",
"smallest deposit",
"least deposit",
"how much to start",
"how much to deposit",
"how much do i need"
],
"a": "The minimum is set by the payment method on **AbePay**, so check it on their page when you start a deposit. You can practise on Demo for free first, and when you go Real, start with a small stake you are comfortable losing.",
"go": [
[
"__abepay",
"Open AbePay"
]
],
"next": [
"x_deposit",
"stakehelp"
]
},
{
"id": "x_payfees",
"q": "Are there fees?",
"keys": [
"fees",
"any fees",
"charges",
"is it free",
"does itc charge",
"subscription",
"monthly fee",
"cost to use",
"price to use"
],
"a": "The ITC tools are free to use. Payment providers such as AbePay, and Deriv's own trading, can have their own fees or spreads, which you will see on their pages before you confirm. ITC does not take a cut of your trades.",
"next": [
"price",
"x_deposit"
]
},
{
"id": "x_loadbot",
"q": "How do I load a free bot?",
"keys": [
"load a bot",
"load bot",
"open a bot",
"use a free bot",
"free bot",
"how to load",
"pick a bot",
"choose a bot"
],
"a": "Open **Free Bots**, pick a bot from **My Bots** or **ITC AI Bots**, and tap it to load it into the **Bot Builder**. Check the stake, take profit and stop loss, then press **Run** at the bottom. 🤖",
"go": [
[
"freebots",
"Open Free Bots"
]
],
"next": [
"x_runbot",
"builder"
]
},
{
"id": "x_runbot",
"q": "How do I run a bot?",
"keys": [
"run a bot",
"run bot",
"start a bot",
"start bot",
"press run",
"run button",
"how to run",
"launch bot"
],
"a": "1. Load a bot or build one.\n2. Set **market, trade type, stake, take profit and stop loss**.\n3. Check the top selector shows the account you want.\n4. Press **Run** in the bar at the bottom. The **Board** shows the summary, transactions and journal while it works.\nPress **Pause/Stop** any time to end the run. ▶️",
"go": [
[
"botbuilder",
"Open Bot Builder"
]
],
"next": [
"x_stopbot",
"x_board"
]
},
{
"id": "x_stopbot",
"q": "How do I stop a bot?",
"keys": [
"stop a bot",
"stop bot",
"stop the bot",
"pause bot",
"bot wont stop",
"bot will not stop",
"end the bot",
"halt bot",
"kill the bot"
],
"a": "Press **Pause/Stop** in the bottom Run bar. A trade already placed will still finish and settle, but no new trades start. Only one bot trades at a time on ITC, so stopping the running one frees the others.",
"go": [
[
"botbuilder",
"Open Bot Builder"
]
],
"next": [
"x_runbot",
"multibot"
]
},
{
"id": "x_board",
"q": "What is the Board?",
"keys": [
"board",
"what is the board",
"summary transactions journal",
"open board",
"bot board",
"transactions tab",
"journal tab"
],
"a": "The **Board** shows your run in three tabs: **Summary** (profit, wins, losses), **Transactions** (every contract placed, scroll to see all) and **Journal** (what the bot did step by step). Open it with the small arrow in the Run bar. 📋",
"next": [
"x_runbot",
"history"
]
},
{
"id": "x_botnotrade",
"q": "My bot is running but not trading",
"keys": [
"bot not trading",
"bot is not trading",
"bot not placing",
"not buying",
"no trades",
"not executing",
"nothing happens",
"run does nothing",
"bot idle",
"bot stuck",
"bot not starting"
],
"a": "Check these:\n• Are you **logged in** and is the right account selected?\n• Is your **balance** enough for the stake?\n• Is another bot (ITC AI, Market Hunter, SpeedBot) already running? Only one can trade at a time.\n• Is the market **open** and offered for that contract type?\n• Did you already reach your **take profit or stop loss**?\nThe **Journal** in the Board tells you exactly why it waited.",
"go": [
[
"botbuilder",
"Open Bot Builder"
]
],
"next": [
"fix",
"x_runbot"
]
},
{
"id": "x_botlosses",
"q": "Why does my bot keep losing?",
"keys": [
"bot keeps losing",
"bot losing",
"losing streak",
"lost everything",
"keep losing",
"always losing",
"lose a lot",
"losses",
"why do i lose"
],
"a": "Every trade can lose, and no bot or scanner predicts the next tick. Losing streaks happen, and martingale can make them bigger fast. Things that help: a **small stake**, a **stop loss you can afford**, take profit often, and practise on **Demo** first. Please never chase losses. 🛡️",
"next": [
"whyloss",
"martingale",
"safe"
]
},
{
"id": "x_editbot",
"q": "Can I change a bot's settings?",
"keys": [
"change bot settings",
"edit bot",
"edit a bot",
"modify bot",
"change the market",
"change contract",
"change prediction",
"change barrier",
"customise bot",
"customize bot"
],
"a": "Yes. After loading a bot in the **Bot Builder**, change the **market, trade type, side and prediction digit** in the Trade parameters, and edit blocks like Initial Stake or Take Profit right on the canvas. **Run** trades what you see there.",
"go": [
[
"botbuilder",
"Open Bot Builder"
]
],
"next": [
"builder",
"x_runbot"
]
},
{
"id": "x_importbot",
"q": "Can I import my own XML bot?",
"keys": [
"import bot",
"import xml",
"upload bot",
"load xml",
"xml file",
"deriv bot xml",
"bring my bot",
"my own bot",
"import my bot",
"upload my bot"
],
"a": "Yes. In the **Bot Builder** use the **import / open file** option and pick your Deriv Bot **.xml** file. It loads onto the canvas, and you can then edit the market, stake, take profit and stop loss before you run it.",
"go": [
[
"botbuilder",
"Open Bot Builder"
]
],
"next": [
"builder",
"savedbots"
]
},
{
"id": "x_exportbot",
"q": "How do I save or export a bot?",
"keys": [
"save my bot",
"export bot",
"download bot",
"backup bot",
"save bot as xml",
"save as xml",
"keep my bot",
"store my bot"
],
"a": "In the **Bot Builder** use **Save** to keep it in your browser and **Download/Export** if you want the .xml file as a backup or to share. Saved bots stay on that device and browser.",
"go": [
[
"botbuilder",
"Open Bot Builder"
]
],
"next": [
"savedbots",
"x_importbot"
]
},
{
"id": "x_deletebot",
"q": "How do I delete a bot?",
"keys": [
"delete bot",
"remove bot",
"delete a bot",
"remove a bot",
"get rid of bot",
"clear saved bots"
],
"a": "Open your saved bots in the **Bot Builder** or **Free Bots > My Bots** and use the delete option on the bot you do not want. The built-in ITC bots can be reloaded any time.",
"go": [
[
"freebots",
"Open Free Bots"
]
],
"next": [
"savedbots",
"x_loadbot"
]
},
{
"id": "x_botnames",
"q": "What do the ITC bots do?",
"keys": [
"itc phoenix",
"under shield",
"over shield",
"even odd bot",
"entry digit bot",
"scanner bot",
"bulk trader bot",
"what do the bots do",
"bot descriptions",
"bot names",
"which bots are there"
],
"a": "**My Bots** has ITC Phoenix, ITC Even Odd Bot, ITC Under 987 Switcher, ITC Over 012 Switcher and the ITC Bulk Trader Bot. **ITC AI Bots** has ITC Rocket Rebound (Over 1 Recovery 3), ITC Meteor Drop (Under 8 Recovery 7), ITC Crosshair (Entry Digit) and ITC Sentinel (Scanner). Load any one and read its blocks in the Bot Builder to see exactly what it does. Always test on Demo first.",
"go": [
[
"freebots",
"Open Free Bots"
]
],
"next": [
"whichbot",
"x_loadbot"
]
},
{
"id": "x_bulkbot",
"q": "How does the Bulk Trader work?",
"keys": [
"bulk trader",
"bulk trade",
"bulk",
"many trades",
"multiple trades at once",
"number of trades",
"trades toggle"
],
"a": "The **Bulk Trader** lets you pick market, contract type, trade type, stake, take profit and stop loss, plus an on/off **number of trades** setting. Off: it trades until take profit or stop loss. On: it places the number you set. Start with a tiny stake.",
"go": [
[
"bulktrader",
"Open Bulk Trader"
]
],
"next": [
"bulkq",
"stakehelp"
]
},
{
"id": "x_botsafe",
"q": "Is it safe to run a bot all day?",
"keys": [
"run all day",
"leave bot running",
"24/7",
"overnight",
"sleep bot",
"run while sleeping",
"unattended",
"leave it running",
"run for hours"
],
"a": "Please do not leave a bot unattended for long. Markets change, your phone can sleep or lose signal, and losses can add up. Always set a **stop loss**, keep an eye on the Board, and only risk money you can afford to lose.",
"next": [
"tpsl",
"safe"
]
},
{
"id": "x_blocks",
"q": "What are blocks?",
"keys": [
"what are blocks",
"blocks mean",
"blockly",
"drag blocks",
"block",
"canvas blocks",
"connect blocks"
],
"a": "Blocks are the building pieces of a bot, like Lego. You drag them onto the **canvas** and snap them together: the trade setup, the stake, what to do after a win or loss, and when to stop. Tap the **Help centre** for short guides, or load a ready bot to see how the blocks fit.",
"go": [
[
"botbuilder",
"Open Bot Builder"
]
],
"next": [
"builder",
"helpcentre"
]
},
{
"id": "x_zoomcanvas",
"q": "How do I zoom the canvas?",
"keys": [
"zoom",
"zoom in",
"zoom out",
"pinch",
"canvas too small",
"canvas too big",
"move canvas",
"scroll canvas",
"reset canvas",
"center blocks",
"centre blocks"
],
"a": "Use the **+ and − icons** in the Bot Builder toolbar to zoom, or pinch on your phone. The Bot Builder canvas is the only page where pinch-zoom works. Use the centre/reset icon to bring your blocks back into view.",
"go": [
[
"botbuilder",
"Open Bot Builder"
]
],
"next": [
"builder",
"zoomq"
]
},
{
"id": "x_undo",
"q": "How do I undo a change?",
"keys": [
"undo",
"redo",
"undo block",
"went wrong",
"mistake in blocks",
"revert"
],
"a": "Use the **undo / redo arrows** in the Bot Builder toolbar. To start over, load the bot again from **Free Bots**.",
"go": [
[
"botbuilder",
"Open Bot Builder"
]
],
"next": [
"builder"
]
},
{
"id": "x_initialstake",
"q": "Where do I set the stake?",
"keys": [
"initial stake",
"where is stake",
"set stake",
"change stake",
"stake box",
"stake block",
"how much to stake"
],
"a": "In the Bot Builder set it in **Trade parameters** or the **Initial Stake** block. On Pro AI, Market Hunter, ITC AI and SpeedBot you set it in their own panels. The minimum stake is usually **0.35 USD**.",
"go": [
[
"botbuilder",
"Open Bot Builder"
]
],
"next": [
"stakehelp",
"tpsl"
]
},
{
"id": "x_contractdur",
"q": "How long does a trade last?",
"keys": [
"trade duration",
"how long is a trade",
"duration",
"ticks duration",
"1 tick",
"5 ticks",
"how many ticks",
"trade length",
"contract length"
],
"a": "Digit trades like Over/Under and Even/Odd usually last **1 tick**, so they settle in about a second on a 1-second market. Rise/Fall, Only Ups/Only Downs and similar use **a few ticks** (for example 5). You choose it in the trade parameters.",
"next": [
"ticks",
"contracts"
]
},
{
"id": "x_smart",
"q": "What is Smart Analysis?",
"keys": [
"smart analysis",
"smart scan",
"analysis scan",
"scan markets",
"automatic scan",
"auto scan",
"what is the scan"
],
"a": "**Smart Analysis** checks **every market** (Volatility, 1-second and **Jump** indices) using the last **1,000 ticks**. Press **Scan markets** and a green **radar** sweeps through the markets one by one with the **sonar** sound, for about **30 seconds**. When it has been through them all it **stops** and shows you the **best 5** signals, and they stay exactly as they are so you can read each one in peace. Press **Scan markets** again for a fresh pass. The percentage is how often that side appeared recently, **not a promise** for the next trade.",
"go": [
[
"signals",
"Open the Analysis Tool"
]
],
"next": [
"best_all",
"scancompare"
]
},
{
"id": "x_digitcircles",
"q": "What are the Digit Circles?",
"keys": [
"digit circles",
"digit circle",
"digits 0-9",
"digit stats",
"last digit",
"digit tracker",
"circles"
],
"a": "**Digit Circles** shows digits 0 to 9 with live percentages and a moving cursor on the latest digit. Colours mark the most and least frequent digits (the green, blue, yellow and red bars). Tap the small arrow to open manual settings for the market you are trading.",
"go": [
[
"signals",
"Open the Analysis Tool"
]
],
"next": [
"analysis",
"x_colourbars"
]
},
{
"id": "x_colourbars",
"q": "What do the green, blue, yellow and red bars mean?",
"keys": [
"green bar",
"blue bar",
"yellow bar",
"red bar",
"bar colours",
"bar colors",
"colour code",
"color code",
"what do the colours mean",
"what do the colors mean",
"highest digit",
"lowest digit"
],
"a": "In the digit statistics, **green** is the most frequent digit, **blue** the second most, and **yellow** and **red** the least frequent ones. Scanners read these to see where the digits are leaning. It describes the past ticks, not the next one.",
"go": [
[
"signals",
"Open the Analysis Tool"
]
],
"next": [
"x_digitcircles",
"analysis"
]
},
{
"id": "x_percentwhat",
"q": "What does the percentage mean?",
"keys": [
"what does percent mean",
"what does percentage mean",
"percentage meaning",
"what is 60%",
"win probability",
"chance of winning",
"is it accurate",
"how accurate",
"accuracy",
"probability"
],
"a": "It is how often that outcome showed up in the **last 1,000 ticks**. It is a snapshot of history, not a win probability, and markets are random, so any trade can lose.",
"next": [
"x_smart",
"safe"
]
},
{
"id": "x_tickwindow",
"q": "What is the tick window?",
"keys": [
"tick window",
"1000 ticks",
"1,000 ticks",
"how many ticks scanned",
"window size",
"ticks scanned",
"scan window",
"sample size"
],
"a": "The tick window is how many recent ticks the scan reads. ITC uses **1,000 ticks** by default. A bigger window is steadier, a smaller one reacts faster to a change.",
"next": [
"x_smart",
"ticks"
]
},
{
"id": "x_scanrate",
"q": "How often does the scan refresh?",
"keys": [
"how often scan",
"scan every",
"scan interval",
"scan refresh",
"scan time",
"automatic signal",
"every 2 minutes",
"auto signal"
],
"a": "The automatic scan for signals runs every **2 minutes** and shows the best market for each type without repeating the same one. Tap **Scan** in the Analysis Tool any time for a fresh look.",
"go": [
[
"signals",
"Open the Analysis Tool"
]
],
"next": [
"x_smart",
"signals"
]
},
{
"id": "x_matchesdiffers",
"q": "What are Matches and Differs?",
"keys": [
"matches",
"differs",
"match differ",
"matches differs",
"what is differs",
"what is matches",
"digit matches",
"digit differs"
],
"a": "**Matches**: you win if the last digit equals the digit you pick. **Differs**: you win if it does not. Differs wins often but pays little, Matches pays a lot but wins rarely. Both can lose, so keep the stake small.",
"next": [
"contracts",
"whyloss"
]
},
{
"id": "x_evenoddq",
"q": "What are Even and Odd?",
"keys": [
"what is even odd",
"what is even",
"what is odd",
"even or odd",
"even odd trade",
"even odd contract",
"how does even odd work"
],
"a": "**Even**: you win if the last digit is 0, 2, 4, 6 or 8. **Odd**: 1, 3, 5, 7 or 9. It is close to 50/50, so the payout is a little under 2x your stake.",
"next": [
"best_eo",
"contracts"
]
},
{
"id": "x_overunderq",
"q": "What are Over and Under?",
"keys": [
"what is over under",
"what is over",
"what is under",
"over under trade",
"over under contract",
"how does over under work",
"barrier digit",
"prediction digit",
"what does over 2 mean",
"what does under 7 mean"
],
"a": "**Over 2**: you win if the last digit is 3 to 9. **Under 7**: you win if it is 0 to 6. The digit you pick is the **barrier**. The wider your winning range, the smaller the payout, and the narrower, the bigger the payout.",
"next": [
"best_ou",
"contracts"
]
},
{
"id": "x_risefallq",
"q": "What are Rise and Fall?",
"keys": [
"rise fall",
"rise or fall",
"higher lower",
"what is rise",
"what is fall",
"up down trade",
"higher or lower",
"what is higher"
],
"a": "**Rise** wins if the price at the end is higher than at the start, **Fall** if it is lower. **Higher/Lower** compare against a barrier you set. They run for a few ticks.",
"go": [
[
"manualtrader",
"Open Deriv Trader"
]
],
"next": [
"contracts",
"trader"
]
},
{
"id": "x_onlyups",
"q": "What are Only Ups and Only Downs?",
"keys": [
"only ups",
"only downs",
"only up",
"only down",
"ups and downs",
"ups downs"
],
"a": "**Only Ups** wins if every tick in the trade goes up, **Only Downs** if every tick goes down, over a few ticks (2 to 5). They pay more than Rise/Fall because it is harder to win.",
"next": [
"contracts",
"x_risefallq"
]
},
{
"id": "x_accumq",
"q": "What are Accumulators?",
"keys": [
"what are accumulators",
"how do accumulators work",
"accumulator",
"growth rate",
"accumulators explained",
"knock out",
"knocked out",
"barrier accumulator"
],
"a": "With **Accumulators** you choose a **growth rate** (like 1% to 5%). Your payout grows each tick while the price stays inside the barriers. If the price exits a barrier, you lose the stake, so you can cash out any time. The big **×N** counter shows how many ticks it has stayed inside.",
"go": [
[
"manualtrader",
"Open Deriv Trader"
]
],
"next": [
"accum",
"risk"
]
},
{
"id": "x_multq",
"q": "What are Multipliers, Turbos and Vanillas?",
"keys": [
"multipliers",
"multiplier",
"turbos",
"turbo",
"vanillas",
"vanilla",
"touch no touch",
"touch",
"no touch",
"options types"
],
"a": "**Multipliers** magnify gains and losses on a price move. **Turbos** pay if the price stays on the right side of a barrier. **Vanillas** are options with a strike price. **Touch/No Touch** pays if the price touches a level or not. They are all in the **Deriv Trader** trade types. They can lose fast, so go small.",
"go": [
[
"manualtrader",
"Open Deriv Trader"
]
],
"next": [
"x_accumq",
"safe"
]
},
{
"id": "x_payoutq",
"q": "How is the payout calculated?",
"keys": [
"payout",
"how much will i win",
"potential profit",
"how much profit",
"return",
"profit per trade",
"what do i win",
"payout percentage"
],
"a": "The payout depends on the contract type, the barrier and the market, and Deriv shows it before you buy. A wider winning range pays less and a narrower one pays more. Your profit is the payout minus your stake.",
"next": [
"stakehelp",
"contracts"
]
},
{
"id": "x_volidx",
"q": "What are Volatility indices?",
"keys": [
"volatility index",
"volatility indices",
"vol 100",
"volatility 100",
"v100",
"r_100",
"what is volatility",
"1hz",
"1 second market",
"1s market",
"synthetic index",
"synthetic"
],
"a": "Volatility indices are **synthetic markets** made by Deriv that run 24/7 and are not linked to real-world events. The number (10, 25, 50, 75, 100) is the volatility level, and **(1s)** versions tick every second. 1-second markets give the fastest results.",
"next": [
"markets",
"ticks"
]
},
{
"id": "x_jumpidx",
"q": "What are Jump indices?",
"keys": [
"jump index",
"jump indices",
"jump 10",
"jump 25",
"jump 50",
"jump 75",
"jump 100"
],
"a": "**Jump indices** are Deriv synthetic markets that move normally and then make a sudden jump now and then. They are available in the Deriv Trader and Smart Analysis. Jumps can hit hard, so use a small stake and a stop loss.",
"next": [
"x_volidx",
"markets"
]
},
{
"id": "x_marketclosed",
"q": "Why is a market unavailable?",
"keys": [
"market closed",
"market unavailable",
"market not available",
"market suspended",
"not offered",
"cant trade this market",
"market not offered",
"suspended market"
],
"a": "Deriv sometimes suspends a market or does not offer a contract type on it for a while. The bot or scanner will skip it, then try another market. Synthetic indices are usually open 24/7, so try again shortly or pick a different market.",
"next": [
"markets",
"fix"
]
},
{
"id": "x_martingaleq",
"q": "What is martingale?",
"keys": [
"what is martingale",
"martingale mean",
"martingale explained",
"double stake",
"multiplier stake",
"stake multiplier",
"recovery stake",
"increase stake after loss"
],
"a": "**Martingale** raises your stake after a loss so one win can recover the losses. It can work in short streaks but grows stakes fast, and a long losing streak can wipe your balance. Use it with a **stop loss** you can afford. On Pro AI the stake is automatic: each step is between 1.0x and 2.0x, sized to win back the loss without overshooting your take profit, and the toggle turns it on or off.",
"next": [
"martingale",
"tpsl",
"safe"
]
},
{
"id": "x_stoplossq",
"q": "What are take profit and stop loss?",
"keys": [
"take profit",
"stop loss",
"what is take profit",
"what is stop loss",
"tp sl",
"tp and sl",
"how to set take profit",
"how to set stop loss",
"how much stop loss"
],
"a": "**Take profit** stops the bot when your total profit reaches the amount you set. **Stop loss** stops it when your total loss reaches that amount. Both count all trades of the run together. A common habit is a stop loss you can really afford to lose. 🛑",
"next": [
"tpsl",
"tpresult"
]
},
{
"id": "x_whatistick",
"q": "What is a tick?",
"keys": [
"what is a tick",
"what is tick",
"tick meaning",
"price tick",
"tick chart",
"ticks mean"
],
"a": "A **tick** is one price update of a market. On 1-second indices that is one tick per second. The **last digit** of the price at each tick is what digit trades use.",
"next": [
"ticks",
"x_contractdur"
]
},
{
"id": "x_mhwhat",
"q": "What is Market Hunter?",
"keys": [
"what is market hunter",
"market hunter",
"hunter page",
"hunter bot"
],
"a": "**Market Hunter** scans the 1-second markets, locks on a market and trades the strategy you pick. You set the **take profit and stop loss**, and the stake is handled for you. You can choose between its strategies on the page, and only one bot trades at a time.",
"go": [
[
"markethunter",
"Open Market Hunter"
]
],
"next": [
"hunter",
"hunterstrat"
]
},
{
"id": "x_mhstake",
"q": "Why can't I set the stake in Market Hunter?",
"keys": [
"market hunter stake",
"hunter stake",
"automatic stake",
"auto stake",
"stake automatic",
"why no stake"
],
"a": "In Market Hunter the stake is chosen automatically to match your take profit and stop loss, so you only set those two. If you want to choose the stake yourself, use the **Bot Builder**, **ITC AI** or **SpeedBot**.",
"go": [
[
"markethunter",
"Open Market Hunter"
]
],
"next": [
"x_mhwhat",
"stakehelp"
]
},
{
"id": "x_mhstop",
"q": "How does Market Hunter stop?",
"keys": [
"hunter stops",
"market hunter stop",
"when does hunter stop",
"hunter ends",
"hunter finish"
],
"a": "It stops when your **take profit** or **stop loss** is reached, when you press Stop, or if your balance is too low to trade. It does not restart by itself after a low-balance stop.",
"go": [
[
"markethunter",
"Open Market Hunter"
]
],
"next": [
"x_mhwhat",
"tpresult"
]
},
{
"id": "x_speedtrades",
"q": "What does \"trades per tick\" mean in SpeedBot?",
"keys": [
"trades per tick",
"speedbot trades",
"speed bot trades",
"trades each tick",
"speedbot repeat",
"repeat option",
"speedbot restart"
],
"a": "**Trades per tick** is how many contracts SpeedBot places on each tick. Deriv limits how many requests per minute you can send, so ITC caps it so it trades every tick without hitting the limit. **Repeat** means: when take profit or stop loss is reached it starts afresh; off means it stops there.",
"go": [
[
"speedbot",
"Open SpeedBot"
]
],
"next": [
"speedbot",
"limits"
]
},
{
"id": "x_speedstop",
"q": "SpeedBot did not stop at my take profit",
"keys": [
"speedbot take profit",
"speedbot not stopping",
"speedbot overshoot",
"speed bot over take profit",
"passed take profit",
"went past take profit",
"tp not working"
],
"a": "Because SpeedBot places trades very quickly, a few already-placed contracts can still settle after the target is reached, so the final profit can differ slightly. Use a **stop loss** you can afford and a lower trades-per-tick if you want it tighter.",
"go": [
[
"speedbot",
"Open SpeedBot"
]
],
"next": [
"speedbot",
"tpresult"
]
},
{
"id": "x_tradingview",
"q": "What is the Trading View page?",
"keys": [
"trading view",
"tradingview",
"chart page",
"charts",
"price chart",
"candles",
"candlestick",
"deriv chart"
],
"a": "**Trading View** shows a live chart of Deriv markets (including Volatility indices). The small **Trade** button inside the chart opens a window to set market, contract type (Rise, Fall, Only Ups, Only Downs), stake, take profit and stop loss. The same settings carry over to the **Bot Builder**.",
"go": [
[
"dtrader",
"Open Trading View"
]
],
"next": [
"tvparams",
"charts"
]
},
{
"id": "x_manualq",
"q": "How do I place a manual trade?",
"keys": [
"manual trade",
"manual trader",
"trade manually",
"buy contract",
"place a trade",
"how to trade",
"buy a contract",
"deriv trader",
"dtrader",
"single trade"
],
"a": "Open **Deriv Trader**, choose the **trade type** (Accumulators, Digits, Ups & Downs, Touch/No Touch, Multipliers, Turbos, Vanillas), the market, stake and duration, then tap **Buy**. The tick chart, digit circles and growth rate are right there on the page.",
"go": [
[
"manualtrader",
"Open Deriv Trader"
]
],
"next": [
"trader",
"x_accumq"
]
},
{
"id": "x_cashout",
"q": "How do I cash out an accumulator early?",
"keys": [
"cash out",
"cashout",
"close early",
"sell early",
"close trade",
"sell contract",
"take profit accumulator",
"exit early"
],
"a": "While your accumulator is open, tap **Close / Cash out** on the trade panel to take the current value before the price exits a barrier. If the tick exits first, the stake is lost.",
"go": [
[
"manualtrader",
"Open Deriv Trader"
]
],
"next": [
"x_accumq",
"accum"
]
},
{
"id": "x_planeq",
"q": "What is the plane on the accumulator chart?",
"keys": [
"plane",
"jet",
"aeroplane",
"airplane",
"aviator",
"jetx",
"the plane",
"plane chart"
],
"a": "The little jet rides the tip of the tick line, so you can see the price moving between the **upper and lower barriers**. If the tick exits a barrier, the round ends. It is just a visual for the live price. ✈️",
"go": [
[
"manualtrader",
"Open Deriv Trader"
]
],
"next": [
"x_accumq",
"accum"
]
},
{
"id": "x_growthrate",
"q": "What growth rate should I pick?",
"keys": [
"growth rate",
"3%",
"5%",
"1% growth",
"2% growth",
"4% growth",
"which growth rate",
"best growth rate"
],
"a": "Lower rates (1–2%) make the barriers wider, so the price stays inside longer but your payout grows slowly. Higher rates (4–5%) grow fast but the barriers are tighter and a knock-out comes sooner. There is no safe choice, so start low with a small stake.",
"go": [
[
"manualtrader",
"Open Deriv Trader"
]
],
"next": [
"x_accumq",
"safe"
]
},
{
"id": "x_signalswhat",
"q": "What are signals?",
"keys": [
"what are signals",
"signals",
"signal page",
"signal alerts",
"telegram signal",
"trade signals",
"signal meaning"
],
"a": "A signal is a **market and contract idea** that the scanner found from the last 1,000 ticks, for example \"Over 3, 91%\". Signals are shared on our channels and on the **Signals** page. They describe past ticks and are **not guaranteed**. Always set your own take profit and stop loss.",
"go": [
[
"signals",
"Open Signals"
]
],
"next": [
"signals",
"safe"
]
},
{
"id": "x_signalbutton",
"q": "What does the button on a Telegram signal do?",
"keys": [
"signal button",
"telegram button",
"open itc from telegram",
"signal link",
"link in telegram",
"activate signal",
"run signal",
"open signal"
],
"a": "The button opens **ITC in your default browser** (so you stay logged in to Deriv). You then set **your own take profit and stop loss** and activate the signal to run it. If Telegram opens it in its own mini browser, use \"Open in browser\".",
"go": [
[
"signalalerts",
"Open Signal Alerts"
]
],
"next": [
"x_signalswhat",
"login"
]
},
{
"id": "x_community",
"q": "Where can I join the community?",
"keys": [
"join community",
"telegram channel",
"whatsapp channel",
"tiktok",
"social media",
"follow you",
"join group",
"community links",
"where are you on",
"youtube",
"facebook",
"instagram"
],
"a": "You will find our **Telegram, WhatsApp channel and TikTok** links in the side menu. Join to get signals, updates and help from the team. Here: {COMMUNITY}",
"next": [
"contact",
"updates"
]
},
{
"id": "x_feedback",
"q": "How do I send feedback or report a bug?",
"keys": [
"feedback",
"report a bug",
"bug",
"suggestion",
"suggest",
"complain",
"complaint",
"report problem",
"report issue",
"idea",
"improve"
],
"a": "Send a message to the team on {COMMUNITY} with what you did, what you expected and what happened (a screenshot helps). We read the suggestions, thank you! 💛",
"next": [
"contact",
"fix"
]
},
{
"id": "x_copyq",
"q": "How does copy trading work?",
"keys": [
"copy trading",
"copy trade",
"follow trader",
"copy a trader",
"copy another",
"copytrading"
],
"a": "**Copy Trading** lets you follow a trader and copy their trades on your account. Results are never guaranteed and you can lose money, so check the trader's history and set your own limits before you start.",
"go": [
[
"copytrading",
"Open Copy Trading"
]
],
"next": [
"copy",
"copydetail"
]
},
{
"id": "x_riskcalcq",
"q": "What is the Risk Calculator?",
"keys": [
"risk calculator",
"calculator",
"position size",
"how much to risk",
"lot size",
"risk page",
"risk percent",
"risk management"
],
"a": "The **Risk Calculator** shows your **balance** first. Then you use the number pad to enter **how much you are willing to risk in total**, and it gives you a **stake of 5%**, a **take profit of 10%** and a **stop loss of 20%** of that amount. With **martingale** on (x2 by default) it lists the stake after each loss and shows your **maximum risk exposure**, so you can see the worst case before you trade. It is a planning estimate; real payouts vary. 🧮",
"go": [
[
"riskcalc",
"Open Risk Calculator"
]
],
"next": [
"riskfields",
"risk"
]
},
{
"id": "x_theme",
"q": "How do I change dark or light mode?",
"keys": [
"dark mode",
"light mode",
"theme",
"change theme",
"night mode",
"white mode",
"black mode",
"background colour",
"background color"
],
"a": "Use the **theme switch** at the top or in the side menu to flip between dark and light. The Bot Builder canvas, boards and charts follow the theme too. 🌗",
"next": [
"themeq",
"settings"
]
},
{
"id": "x_passcodeq",
"q": "How do I set a passcode?",
"keys": [
"set passcode",
"set a passcode",
"passcode",
"pin code",
"lock the app",
"lock app",
"4 digit",
"app lock",
"app password",
"forgot passcode",
"change passcode",
"remove passcode"
],
"a": "Go to **Settings** and switch on **Passcode**, then choose **4 digits**. It is stored in your browser on that device, so only you can open the app there. To change or remove it, turn it off in Settings and set a new one. If you forget it, log out and clear the site's data, then set it up again.",
"go": [
[
"settings",
"Open Settings"
]
],
"next": [
"passcode",
"logout"
]
},
{
"id": "x_installq",
"q": "How do I install the app?",
"keys": [
"install app",
"install the app",
"add to home screen",
"download app",
"get the app",
"app store",
"play store",
"pwa",
"install itc",
"installable"
],
"a": "ITC is a web app, so you install it from your browser. Tap the **Install the app** button when it appears (or the browser menu, then **Add to Home Screen** / **Install**). Then it opens like a normal app with the ITC icon. 📲",
"next": [
"install",
"menu"
]
},
{
"id": "x_offline",
"q": "Does it work offline?",
"keys": [
"offline",
"no internet",
"without internet",
"no network",
"data usage",
"how much data",
"data saver"
],
"a": "No. The live markets, scans and trading need an **internet connection**. If the connection drops, the feed reconnects by itself when it returns. If a bot was running, check the Board before starting again.",
"next": [
"conn",
"fix"
]
},
{
"id": "x_slow",
"q": "The app is slow or laggy",
"keys": [
"slow",
"lag",
"laggy",
"freezing",
"frozen",
"hang",
"hangs",
"takes long",
"loading forever",
"not loading",
"keeps loading",
"white screen",
"blank screen"
],
"a": "Try: close extra tabs and apps, refresh the page, make sure your internet is steady, and update your browser. Clearing the site data in your browser settings can also help (you will log in again). A very old phone may struggle with many live charts open at once.",
"next": [
"fix",
"conn"
]
},
{
"id": "x_notifications",
"q": "Can I get notifications?",
"keys": [
"notification",
"notifications",
"alert me",
"alerts",
"push",
"sound",
"notify me",
"sound alert"
],
"a": "The strong-setup alerts are a **private admin tool**: they only work on the device where the ITC admin has unlocked the **Signals** tab with the admin password and switched **Alerts** on, so other users do not get them. When one appears, the admin taps **View** to open the Digit Circles and **Use this signal** to send it to the Bot Builder. Sounds only play while the app is open on that device.",
"go": [
[
"signalalerts",
"Open Signal Alerts"
]
],
"next": [
"x_signalswhat",
"settings"
]
},
{
"id": "x_language",
"q": "Can I change the language?",
"keys": [
"language",
"change language",
"english",
"french",
"swahili",
"spanish",
"translate",
"portuguese"
],
"a": "ITC is currently in **English**. You can ask your browser to translate the page if you need another language. Tell the team which language you would like on {COMMUNITY}.",
"next": [
"x_feedback"
]
},
{
"id": "x_clearcache",
"q": "How do I clear the cache or refresh?",
"keys": [
"clear cache",
"refresh",
"reload",
"hard refresh",
"update app",
"get latest",
"old version",
"new version",
"not updated",
"cache"
],
"a": "Pull down or press refresh. If you still see an old version, close the app fully and reopen it, or clear the site data in your browser settings. The app updates itself in the background when you open it online.",
"next": [
"updates",
"fix"
]
},
{
"id": "x_privacy",
"q": "What does ITC do with my data?",
"keys": [
"privacy",
"my data",
"personal data",
"data safe",
"is my data safe",
"what do you collect",
"cookies",
"tracking",
"store my data"
],
"a": "Your Deriv login stays on **your device** and ITC never sees your Deriv password. Saved bots, passcode and settings live in your own browser. Trades are sent straight to your Deriv account.",
"next": [
"safe",
"login"
]
},
{
"id": "x_ariaoff",
"q": "How do I hide Aria?",
"keys": [
"hide aria",
"turn off aria",
"switch off aria",
"remove aria",
"disable aria",
"get rid of aria",
"stop aria",
"close aria"
],
"a": "Switch **Aria** off with the toggle in the side menu (by Settings) or in **Settings**. She disappears from every page until you switch her back on. You can also drag me anywhere on screen. 😊",
"go": [
[
"settings",
"Open Settings"
]
],
"next": [
"ariacan",
"settings"
]
},
{
"id": "x_arianame",
"q": "Who is Aria?",
"keys": [
"who is aria",
"what is aria",
"tell me about aria",
"who are you aria",
"about aria",
"your name"
],
"a": "I'm **Aria**, your ITC assistant. 😊 I'm a digital assistant built into this site: I explain how things work, point you to the right page and check the live market picks for you. I'm here whenever you tap my picture.",
"next": [
"ariacan",
"start"
]
},
{
"id": "x_ariasecret",
"q": "Will you tell me the strategy rules?",
"keys": [
"strategy rules",
"secret strategy",
"how do the bots decide",
"what is the strategy",
"reveal strategy",
"show me the strategy",
"algorithm",
"how does the scanner decide"
],
"a": "I keep the exact strategy rules private, that is part of what makes ITC special. 😉 What I can tell you is what each tool does, how to set it up, and how to trade it safely. You can also open any bot in the Bot Builder and read its blocks.",
"next": [
"bots",
"ai"
]
},
{
"id": "x_ariaprofit",
"q": "Can you guarantee profit?",
"keys": [
"guarantee profit",
"sure win",
"sure profit",
"guaranteed",
"can i make money",
"will i make money",
"get rich",
"make money fast",
"how much can i earn",
"how much will i make",
"daily profit",
"profit per day",
"is it legit",
"scam",
"is this a scam"
],
"a": "No, and nobody honestly can. Trading carries real risk and you can lose your stake. ITC gives you tools, scanners and bots, but none of them predict the next tick. Practise on Demo, use a small stake and a stop loss, and only risk money you can afford to lose. 💛",
"next": [
"safe",
"whyloss"
]
},
{
"id": "x_rude",
"q": "You are not helpful",
"keys": [
"you are useless",
"not helpful",
"useless",
"stupid",
"you suck",
"bad assistant",
"you dont understand",
"not working help",
"this is rubbish",
"rubbish"
],
"a": "I'm sorry I haven't helped yet. 💛 Tell me what you are trying to do in a few words, and I'll do my best. If I can't solve it, the team on {COMMUNITY} can help.",
"next": [
"contact",
"start"
]
},
{
"id": "x_whichmarket",
"q": "Which market should I choose?",
"keys": [
"which market is best",
"best volatility",
"which index",
"choose a market",
"what market should i trade",
"pick a market",
"which volatility"
],
"a": "For fast digit trades, **1-second Volatility indices** are the common choice. For a steadier pace pick a normal index like Volatility 100. The scanners (Smart Analysis, ITC AI, Market Hunter) can pick for you. No market is safe, so keep the stake small.",
"go": [
[
"signals",
"Open the Analysis Tool"
]
],
"next": [
"best_all",
"x_volidx"
]
},
{
"id": "x_howmuchstake",
"q": "How much should I stake?",
"keys": [
"how much should i stake",
"how much stake",
"what stake",
"stake size",
"best stake",
"safe stake",
"how much to trade with",
"what amount"
],
"a": "A good habit is a **small stake** compared with your balance (many traders keep it to around 1 to 2 percent). Set a stop loss you can really afford. The Risk Calculator can help you work it out.",
"go": [
[
"riskcalc",
"Open Risk Calculator"
]
],
"next": [
"stakehelp",
"x_riskcalcq"
]
},
{
"id": "x_beginner",
"q": "I am a total beginner, what now?",
"keys": [
"total beginner",
"i am new to trading",
"new to trading",
"never traded",
"first trade",
"teach me",
"learn trading",
"how to learn",
"no experience",
"trading basics",
"trading for beginners"
],
"a": "Welcome! 🌟 A simple path:\n1. Log in and choose **Demo**.\n2. Try **Even/Odd** or **Over/Under** on a 1-second market with the smallest stake.\n3. Watch the **Digit Circles** to see what the digits do.\n4. Set a **stop loss** on every run.\n5. Only move to Real when you understand the risk.",
"go": [
[
"freebots",
"Open Free Bots"
]
],
"next": [
"start",
"demo",
"safe"
]
},
{
"id": "x_losingmoney",
"q": "I lost money, what do I do?",
"keys": [
"i lost money",
"lost my money",
"lost my balance",
"lost everything",
"blew my account",
"burnt my account",
"lost all","lost all my money",
"wiped out",
"how to recover losses",
"recover my losses",
"get my money back"
],
"a": "I'm really sorry. 💛 Please step away for a bit, don't trade to win it back, and don't increase the stake to \"recover\". If you can, review what happened on Demo with a smaller stake and a firm stop loss. Trading is risky, so only use money you can afford to lose. If trading is stressing you, talking to someone you trust can help.",
"next": [
"safe",
"whyloss"
]
},
{
"id": "x_payoutlimit",
"q": "Why is my payout small?",
"keys": [
"small payout",
"low payout",
"payout too low",
"payout is low",
"why payout small",
"low return"
],
"a": "Digit payouts depend on how likely your side is to win. A wide winning range (like Under 8) pays little, a narrow one pays more. Deriv shows the payout before you buy.",
"next": [
"x_payoutq",
"contracts"
]
},
{
"id": "x_minstake",
"q": "What is the minimum stake?",
"keys": [
"minimum stake",
"min stake",
"lowest stake",
"smallest stake",
"0.35",
"least stake"
],
"a": "The minimum stake on Deriv is usually **0.35 USD**, so ITC bots ask for at least that. If your stop loss is smaller than the stake, the bot will warn you.",
"next": [
"stakehelp",
"x_initialstake"
]
},
{
"id": "x_balancelow",
"q": "Balance too low message",
"keys": [
"balance too low",
"not enough balance",
"insufficient balance",
"low balance",
"no funds",
"insufficient funds",
"not enough money"
],
"a": "The bot stopped because your balance is not enough for the next stake (especially with martingale). **Fund the account** or lower the stake, then press Run again. Bots do not auto-resume after a low-balance stop, on purpose.",
"go": [
[
"__abepay",
"Open AbePay"
]
],
"next": [
"x_deposit",
"x_martingaleq"
]
},
{
"id": "x_wrongaccount",
"q": "The trade went on the wrong account",
"keys": [
"wrong account",
"traded on real",
"traded on demo",
"real instead of demo",
"demo instead of real",
"which account is it trading"
],
"a": "Trades always go on the account selected in the **top selector**. Check it before every run. If you traded on the wrong one by mistake, stop the bot and message the team on {COMMUNITY}.",
"next": [
"x_switchacct",
"safe"
]
},
{
"id": "x_traderlimits",
"q": "Deriv says rate limit or too many requests",
"keys": [
"rate limit",
"too many requests",
"request limit",
"limit reached",
"too fast",
"you have reached the rate limit"
],
"a": "Deriv limits how many requests per minute can be sent. On a very fast bot or SpeedBot, lower **Trades per tick** or use a slower market. The bot waits briefly and continues, or press Stop and run again after a minute.",
"next": [
"limits",
"speedq"
]
},
{
"id": "x_timeq",
"q": "What time zone are the trades in?",
"keys": [
"time zone",
"timezone",
"what time",
"server time",
"gmt",
"utc",
"market hours",
"trading hours",
"open hours",
"when is the market open"
],
"a": "Synthetic indices (Volatility, Jump) run **24 hours a day, 7 days a week**. Times in your trade history show in your device's local time.",
"next": [
"markets",
"history"
]
},
{
"id": "x_iframe",
"q": "Why does the site open in Telegram's browser?",
"keys": [
"telegram browser",
"in app browser",
"inside telegram",
"opens in telegram",
"not logged in telegram",
"logged out in telegram"
],
"a": "Telegram's built-in browser does not share your logins. Use the menu in Telegram and tap **Open in browser** (Chrome or Safari) so your Deriv login is there, then ITC works normally.",
"next": [
"x_signalbutton",
"login"
]
},
{
"id": "x_support",
"q": "How do I talk to a real person?",
"keys": [
"real person",
"talk to someone",
"talk to a human",
"speak to an agent",
"customer care",
"customer service",
"admin",
"call you",
"phone number",
"email",
"support team",
"live chat"
],
"a": "Message the team on {COMMUNITY}. For payment or account issues give them the details (what you did, the time, any reference) so they can help faster. I can handle most how-to questions right here too. 💬",
"next": [
"contact",
"x_feedback"
]
},
{
"id": "x_thanks2",
"q": "Compliments",
"keys": [
"you are the best",
"love you",
"i love this",
"great app",
"nice app",
"good app",
"amazing app",
"great site",
"good job",
"well done",
"you are amazing"
],
"a": "Thank you, that really makes my day! 😊💛 If there is anything you would like to see improved, tell the team on {COMMUNITY}. What else can I help you with?",
"next": [
"start"
]
},
{
"id": "x_itcea",
"q": "What is ITC EA?",
"keys": [
"itc ea",

"expert advisor",
"sniper",
"itc sniper",
"what is itc ea",
"gold chart",
"xauusd",
"mt5 bot",
"cfd bot",
"cfd trading"
],
"a": "**ITC EA** is our CFD chart page for **10 popular, fast markets: XAU/USD (Gold), BTC/USD, ETH/USD, EUR/USD, GBP/USD, USD/JPY and the volatility indices V25, V50, V75 and V100 (1s)**. 📈 The bot is a **scalper**: you choose the **market**, and it chooses its own **timeframe** (1m, 5m or 15m), sizes the trade itself, takes small profits and trails them when momentum is strong. The chart shows the **swing BUY / SELL signals** (on by default); the EMAs are yours to turn on. Connect your **Deriv MT5** account to trade live. It is not a guarantee of profit, so start in **Practice** first. 🎮",
"go": [
[
"sniper",
"Open ITC EA"
]
],
"next": [
"x_itcea_start",
"x_itcea_mt5"
]
},
{
"id": "x_itcea_start",
"q": "How do I start and stop the ITC EA?",
"keys": [
"start ea",
"stop ea",
"let it run",
"run the ea",
"how does the ea start",
"ea not trading",
"ea not starting",
"ea does nothing",
"close all",
"restart ea",
"start again"
],
"a": "Open the bot settings, tap the **market box** to choose the market you want the bot to trade, then tap **Activate**. 🚀 Just above **Activate** you choose how it starts: **⚡ Trade instantly** (it begins the moment you press Activate, in the direction the chart is leaning) or **🎯 Wait for a signal** (it waits for a brand-new BUY or SELL signal on your timeframe and then trades that way). It sizes the trade itself (auto lot), takes a small profit and then looks for its next signal. The market box locks while the bot runs. Turn on **Scan & trade multiple markets** if you want it to look at every market instead.\n**Stop** means no new trades (open ones keep managing themselves to their own take profit or stop loss). **Close all** exits them. If it seems idle, read the message under the buttons: it tells you what the bot is waiting for. ⏰",
"go": [
[
"sniper",
"Open ITC EA"
]
],
"next": [
"x_itcea_risk",
"x_itcea_mt5"
]
},
{
"id": "x_itcea_mt5",
"q": "How do I connect MT5 to ITC EA?",
"keys": [
"connect mt5",
"mt5",
"metatrader",
"deriv mt5",
"mt5 password",
"master password",
"mt5 login",
"mt5 server",
"live mt5",
"practice mode ea"
],
"a": "Open **ITC EA**, scroll to **Connect MT5 · Deriv CFD account**. Enter your **Deriv MT5 login number**, the **exact server** shown in Deriv Trader's Hub, and your **MT5 master trading password** (not your Deriv password). Tap **Connect / test**, then switch the mode to **Live MT5**. 🔌\nTip: try a **demo MT5** account first. You can tap **Remove connection** any time, and your MT5 account itself stays untouched. 🔐",
"go": [
[
"sniper",
"Open ITC EA"
]
],
"next": [
"x_itcea_start",
"x_itcea_risk"
]
},
{
"id": "x_itcea_risk",
"q": "How much does the ITC EA risk?",
"keys": [
"ea risk",
"max open risk",
"lot size ea",
"ea lot",
"ea take profit",
"ea stop loss",
"how many trades ea",
"seconds between entries",
"ea capacity",
"how many positions"
],
"a": "In **Settings** you pick the **lot size · risk**: **Low** (smaller lots, fewer trades, pickier), **Medium** (balanced) or **High** (bigger lots, more trades at once, more eager, so bigger wins and bigger losses), or tap **My lot** and type your own lot size. With **My lot** every trade opens with your lot, and the bot still decides the stop loss, the take profit and how many trades to hold. 🎚️ Whatever you pick, the bot does its **own risk management**. 🛡️ It sizes each trade from your equity (smaller on small accounts, so it can work from about **$10**), keeps a small **take profit** (around $2 to $5 as the account grows) and a fixed **stop loss**, and limits how many trades it holds at once. If your account falls below its recent peak it gets **smaller and pickier**, rests for a while if the drawdown gets deep, and stops at a 30% drawdown to protect what is left. On a very small account some markets (like Gold) need a bigger minimum lot than the account can safely risk; the bot tells you and suggests a cheaper market. Test on demo first. ⚖️",
"go": [
[
"sniper",
"Open ITC EA"
]
],
"next": [
"x_itcea_start",
"x_itcea_chart"
]
},
{
"id": "x_itcea_chart",
"q": "How do I read the ITC EA chart?",
"keys": [
"ea chart",
"buy sell signals chart",
"timeframe",
"higher timeframe",
"4h signal",
"moving average",
"ema",
"chart markers",
"what are the diamonds",
"signal tags"
],
"a": "Tap the **clock** for the timeframe (1m, 5m, 30m, 1H, 4H, 1D) and the **CFDs** button for the market. Each choice applies as soon as you tap it. 👆\nGreen **BUY** and red **SELL** tags are the indicator signals. The **green line** is the EMA 20 and the **blue line** the EMA 50. Outlined tags like **4H BUY** are signals from the **higher timeframe**, so you can see the bigger picture on a smaller chart. Your open trades show as an average-entry line with TP and SL, and closed trades as small diamonds with their result. 💎",
"go": [
[
"sniper",
"Open ITC EA"
]
],
"next": [
"x_itcea",
"x_itcea_start"
]
},
{
 "id": "x_jokes",
 "q": "Do you have a sense of humour?",
 "keys": [
  "sense of humour",
  "sense of humor",
  "are you funny",
  "do you joke",
  "can you joke",
  "tell jokes"
 ],
 "a": "Absolutely! 😄 I take your trading seriously, but not myself. Just say **\"tell me a joke\"** and I'll give you one. Ask for **\"another\"** and I'll keep them coming. 😉",
 "go": [],
 "next": [
  "ariacan",
  "start"
 ]
},
{
 "id": "x_itcea_everyone",
 "q": "Do I need my own MetaApi token for MT5?",
 "keys": [
  "metaapi",
  "meta api",
  "metaapi token",
  "my own token mt5",
  "api token mt5",
  "need a token for mt5",
  "create a token mt5",
  "mt5 token"
 ],
 "a": "No, you never need to create a token. 🙌 ITC's backend handles the connection for everyone. You only enter your own **Deriv MT5 login number**, the **exact server** and your **MT5 master trading password** in **ITC EA > Connect MT5**, and you must be **signed in to Deriv** on ITC with the same Deriv account. Each person's connection is kept separate from everybody else's. 🔐",
 "go": [
  [
   "sniper",
   "Open ITC EA"
  ]
 ],
 "next": [
  "x_itcea_mt5",
  "x_itcea_pwsafe"
 ]
},
{
 "id": "x_itcea_pwsafe",
 "q": "Is my MT5 password safe on ITC?",
 "keys": [
  "mt5 password safe",
  "is my mt5 password safe",
  "mt5 password stored",
  "do you store my mt5 password",
  "master password safe",
  "share mt5 password"
 ],
 "a": "Your MT5 password is sent over a secure (HTTPS) connection to the service that links your MT5 account. ITC does **not** save it in the website or in its own database. Use only the **master trading password**, never your main Deriv password, and you can tap **Remove connection** any time or change the password in Deriv. 🔐\nAs with any trading tool, only connect an account you are comfortable with, and try a **demo MT5** first. 🎮",
 "go": [
  [
   "sniper",
   "Open ITC EA"
  ]
 ],
 "next": [
  "x_itcea_mt5",
  "x_itcea_start"
 ]
},
{
 "id": "x_itcea_practice",
 "q": "Is there a practice mode in ITC EA?",
 "keys": [
  "ea practice",
  "practice mode",
  "ea demo",
  "simulated trades ea",
  "practice balance",
  "test the ea"
 ],
 "a": "Yes! 🎮 **Practice** mode runs the EA with a simulated balance and places no real trades, so you can watch how it behaves first. Switch to **Live MT5** only after you have connected your MT5 account and feel comfortable. Results in practice are not a promise of live results. ⚖️",
 "go": [
  [
   "sniper",
   "Open ITC EA"
  ]
 ],
 "next": [
  "x_itcea_start",
  "x_itcea_risk"
 ]
},
{
 "id": "x_itcea_acc",
 "q": "How reliable are the ITC EA signals?",
 "keys": [
  "ea accurate",
  "ea signals accurate",
  "are the signals accurate",
  "signal accuracy",
  "ea win rate",
  "is the ea profitable",
  "past signals",
  "signal results"
 ],
 "a": "No signal is guaranteed, and I won't pretend otherwise. 😊 The chart shows **past BUY / SELL signals with how they ended**, so you can judge how the indicator behaved on that market and timeframe before you trust it. Higher timeframes give fewer, slower signals. Always use a stop loss and a small lot. 🛡️",
 "go": [
  [
   "sniper",
   "Open ITC EA"
  ]
 ],
 "next": [
  "x_itcea_chart",
  "x_itcea_risk"
 ]
},
{
 "id": "x_proai_set",
 "q": "What do I set in Pro AI?",
 "keys": [
  "what do i set in pro ai",
  "pro ai settings",
  "pro ai stake",
  "pro ai number of trades",
  "pro ai martingale",
  "how to use pro ai",
  "pro ai take profit"
 ],
 "a": "You set your **stake, take profit and stop loss**. Two optional extras: **Number of trades** (off = it runs until take profit or stop loss, on = it stops after that many trades) and the **Martingale** switch. Then tap **Scan & Run** and Pro AI looks for a market and trades one contract at a time on the account selected at the top. 🤖\nThe **percentages** it shows are how often the winning side appeared in the **last 1,000 ticks**. They describe the past and are not a promise for the next tick. 📊",
 "go": [
  [
   "__ai",
   "Open the AI"
  ]
 ],
 "next": [
  "proai",
  "tpsl",
  "martingale"
 ]
},
{
 "id": "x_proai_stop",
 "q": "How do I stop Pro AI?",
 "keys": [
  "stop pro ai",
  "pro ai wont stop",
  "pro ai will not stop",
  "how to stop pro ai",
  "cancel pro ai"
 ],
 "a": "Open the AI button and tap the red **■ Stop** button. It also stops by itself at your **take profit**, your **stop loss**, or after your chosen number of trades. 🛑 Only one bot can trade at a time, so stop Pro AI before starting another bot.",
 "go": [
  [
   "__ai",
   "Open the AI"
  ]
 ],
 "next": [
  "proai",
  "multibot"
 ]
},
{
 "id": "x_devices",
 "q": "Does ITC work on phone, tablet and PC?",
 "keys": [
  "works on pc",
  "works on laptop",
  "works on computer",
  "works on tablet",
  "works on phone",
  "desktop version",
  "laptop version",
  "which devices"
 ],
 "a": "Yes! 📱💻 ITC works in the browser on phones, tablets and computers, and you can **install it as an app** from your browser menu. Your layout adapts to the screen, so use whatever you have in your hand. 😊",
 "go": [],
 "next": [
  "install",
  "start"
 ]
},
{
 "id": "x_habits",
 "q": "How do I trade more safely day to day?",
 "keys": [
  "trading habits",
  "trade safely",
  "daily routine",
  "how to avoid big losses",
  "protect my account",
  "good habits",
  "risk management tips",
  "trading tips"
 ],
 "a": "A few habits that help most people: 🛡️\n- Start on a **Demo** account and keep the **stake small**.\n- Always set a **stop loss** you can really afford, and a **take profit** you will honestly stop at.\n- Take a **break after a losing streak** instead of chasing it.\n- Use one bot at a time and check how it behaves before raising the stake.\nNo bot or signal can remove risk, so trade only what you can afford to lose. 💛",
 "go": [],
 "next": [
  "tpsl",
  "stakehelp",
  "safe"
 ]
},
{
 "id": "x_closedmkt",
 "q": "Can I see a market that is closed?",
 "keys": [
  "closed market",
  "market closed",
  "weekend chart",
  "market is closed",
  "chart when market closed",
  "last session",
  "forex closed"
 ],
 "a": "Yes! 📈 A closed market (forex and gold close for the weekend) still shows its **last session** on the ITC EA chart, marked **MARKET CLOSED · LAST SESSION**, so you can study it and draw on it. The EA can't place trades on a closed market. Crypto and the **volatility indices run 24/7**. 😊",
 "go": [
  [
   "sniper",
   "Open ITC EA"
  ]
 ],
 "next": [
  "x_itcea_start",
  "x_habits"
 ]
},
{
 "id": "x_ea_ownmt5",
 "q": "Can I use the ITC EA on my own MT5?",
 "keys": [
  "ea on my own mt5",
  "buy the ea",
  "purchase the ea",
  "install the ea",
  "ea package",
  "install ea in mt5",
  "get the ea",
  "own mt5 ea",
  "ea download"
 ],
 "a": "Yes! 🛒 In the **ITC EA** tab tap **Get the ITC EA**. The steps are: **1)** test it in **Practice mode**, **2)** **join our community** and talk with the team, **3)** type the **authorization code** the team gives you, and your **download and install guide unlock straight away**. Then you install it in MetaTrader 5 on your PC (File → Open Data Folder → MQL5 → Experts, refresh the Navigator, allow algorithmic trading, drag it onto your chart, press AutoTrading). MT5 on phones can't run EAs, so use a PC or a VPS. Test on demo first. 💛",
 "go": [
  [
   "sniper",
   "Open ITC EA"
  ]
 ],
 "next": [
  "x_itcea_practice",
  "x_itcea_pwsafe"
 ]
},
{
 "id": "x_ea_keeps",
 "q": "Does the EA keep trading when I close the app or switch markets?",
 "keys": [
  "ea keeps trading",
  "close the app ea",
  "ea stops when i switch",
  "switch market ea",
  "ea after closing",
  "does the ea stop",
  "24/7 ea",
  "run 24/7"
 ],
 "a": "In **Live MT5**, **Activate runs the EA on the ITC server**, so it keeps trading when you switch the chart market or close the app, until you press **Stop**. ⏱️ The EA closes a trade by itself only when it is **already in profit** (a profit lock or a reversal candle). A trade in loss stays until its own stop loss or take profit. Once a trade is in profit, its **stop loss trails forward** to protect it, and it is never loosened. **Close all** exits everything. Practice mode only runs while the app is open. The server checks about once a minute, so Live trailing is a little less sharp than Practice.",
 "go": [
  [
   "sniper",
   "Open ITC EA"
  ]
 ],
 "next": [
  "x_itcea_start",
  "x_itcea_risk"
 ]
},
{
 "id": "x_ea_code",
 "q": "How do I get the authorization code for the EA?",
 "keys": [
  "authorization code",
  "authorisation code",
  "ea code",
  "unlock code",
  "unlock the ea",
  "code for the ea",
  "where do i get the code",
  "download code",
  "ea password"
 ],
 "a": "Join our **community** (Get the ITC EA > Join the community) and talk with the team. They give you your **authorization code**. Type it exactly as given (capital letters matter), tap **Unlock download**, and your download and install guide appear right away. 🔑 Too many wrong tries pause the box for 10 minutes, so double check the code first.",
 "go": [
  [
   "sniper",
   "Open ITC EA"
  ]
 ],
 "next": [
  "x_ea_ownmt5",
  "x_ea_tf"
 ]
},
{
 "id": "x_ea_tf",
 "q": "Which timeframe does the EA trade?",
 "keys": [
  "ea timeframe",
  "which timeframe ea",
  "bot timeframe",
  "pick a timeframe",
  "one timeframe",
  "ea trades which timeframe",
  "timeframe for the bot",
  "change the bot timeframe"
 ],
 "a": "You do **not** pick a timeframe any more. 🎯 The bot chooses its own: it looks at **1m, 5m and 15m** and trades the one with the best setup. The higher timeframes (30m, 1H, 4H) only make a setup stronger or weaker, they never stop the bot from trading. You only choose the **market** (or switch on multi-market scanning).",
 "go": [
  [
   "sniper",
   "Open ITC EA"
  ]
 ],
 "next": [
  "x_ea_keeps",
  "x_itcea_start"
 ]
},
{
 "id": "x_chart_tools",
 "q": "What can I do on the ITC EA chart?",
 "keys": [
  "chart tools",
  "drawing tools",
  "draw on the chart",
  "trend line",
  "fibonacci",
  "fib retracement",
  "chart style",
  "heikin ashi",
  "candle style",
  "hollow candles",
  "line chart",
  "area chart",
  "indicators menu",
  "ema on chart",
  "rectangle tool",
  "horizontal line"
 ],
 "a": "The chart works like a trading platform. 📈 Along the top: the **market button** (pick from 10 markets), the **drawing tools ✎** (trend line, horizontal line, rectangle, Fib retracement), the **style ▥** (Candles, Hollow, Heikin Ashi, Line, Area) and **fx** (the **swing indicator is on by default**; EMA 20 and EMA 50 are off until you turn them on). Under it are the **timeframe buttons**, and below the chart you have **Indicator ON/OFF**, zoom and **Latest**. Tap a drawing to select it, and delete it from the ✎ menu. Swipe up or down to scroll the page; swipe sideways to move the chart.",
 "go": [
  [
   "sniper",
   "Open ITC EA"
  ]
 ],
 "next": [
  "x_swing",
  "x_markets10"
 ]
},
{
 "id": "x_swing",
 "q": "What are the swing BUY and SELL signals?",
 "keys": [
  "swing signals",
  "swing indicator",
  "zigzag",
  "zig zag",
  "straight lines on chart",
  "buy sell on chart",
  "close long",
  "close short",
  "what is the line on the chart",
  "indicator on off"
 ],
 "a": "The **swing indicator** joins the market's swing highs and lows with straight lines. A **BUY** tag sits at a swing bottom and a **SELL** tag at a swing top, and at the next swing you see how that trade ended (like \"Close long +12.30\"). 📈 A swing is only confirmed after price turns, and only closed candles are used, so signals never repaint, but a real entry comes a little after the tag. Use **Indicator: ON/OFF** to show or hide it. No signal is guaranteed. 🛡️",
 "go": [
  [
   "sniper",
   "Open ITC EA"
  ]
 ],
 "next": [
  "x_itcea_acc",
  "x_chart_tools"
 ]
},
{
 "id": "x_markets10",
 "q": "Which markets can I see on the ITC EA?",
 "keys": [
  "which markets",
  "what markets",
  "markets on ea",
  "ten markets",
  "10 markets",
  "eth usd",
  "eur usd",
  "usd jpy",
  "v25",
  "v50",
  "volatility 25",
  "volatility 50",
  "list of markets"
 ],
 "a": "**10 popular, fast markets**: XAU/USD (Gold), BTC/USD, ETH/USD, EUR/USD, GBP/USD, USD/JPY and the volatility indices **V25, V50, V75 and V100 (1s)**. 🌍 Tap the market button at the top of the chart to switch. Each shows **LIVE** or **CLOSED**: forex and gold close for the weekend, while crypto and the volatility indices run 24/7. A closed market still shows its last session.",
 "go": [
  [
   "sniper",
   "Open ITC EA"
  ]
 ],
 "next": [
  "x_closedmkt",
  "x_chart_tools"
 ]
},
{
 "id": "x_cheer",
 "q": "Can you cheer me up?",
 "keys": [
  "cheer me up",
  "i feel down",
  "i am sad",
  "brighten my day",
  "make me smile",
  "i need a laugh",
  "motivate me",
  "positive vibes"
 ],
 "a": "Of course! 🌈 Remember: every expert was once a beginner, and every small step still counts. Say **\"tell me a joke\"** and I'll get a smile out of you. 😄 You're doing better than you think. 💛",
 "go": [],
 "next": [
  "ariacan",
  "start"
 ]
},
{
"id": "x_ea_trail",
"q": "How does the EA trail profit and the stop loss?",
"keys": [
"trailing stop",
"trailing profit",
"trail the stop loss",
"trailing stop loss",
"trail profit",
"lock profit",
"profit lock",
"reversal"
],
"a": "When a trade moves in your favour, the EA first moves the **stop loss to break-even** and then keeps it **behind the price**, so it only ever moves forward and is **never loosened**. 🔒 In strong momentum it also pushes the **take profit further out** and keeps a **profit lock**. If a strong **reversal candle** appears while the trade is in profit, it banks the profit and then waits for its next signal.",
"go": [
[
"sniper",
"Open ITC EA"
]
],
"next": [
"x_itcea_risk",
"x_ea_keeps"
]
},
{
"id": "x_ea_market",
"q": "How do I choose the market the EA trades?",
"keys": [
"choose market for bot",
"select market for bot",
"which market does the bot trade",
"market box",
"bot market",
"trade only one market",
"multi scan",
"scan multiple markets"
],
"a": "In the ITC EA settings tap the **market box** (under the chart) and pick one market. The bot then trades **only that market**, even if you browse other markets on the chart. 🎯 Switch on **Scan & trade multiple markets** if you want it to scan all of them instead. The box locks while the bot is running, so press **Stop** first to change it.",
"go": [
[
"sniper",
"Open ITC EA"
]
],
"next": [
"x_itcea_start"
]
},
{
"id": "x_ea_instant",
"q": "Does the EA wait before it starts trading?",
"keys": [
"wait for confirmation",
"does it wait",
"trade instantly",
"start instantly",
"why not trading yet",
"not trading"
],
"a": "No. 🚀 Tap **Activate** and the EA starts looking for a trade right away using the best setup it sees on 1m, 5m or 15m. Higher timeframes only add or remove strength, they are not a gate. After a profit it starts over with a new signal. If it is quiet, the message under the buttons says why (for example the market is closed, or it is holding the maximum trades for your account size).",
"go": [
[
"sniper",
"Open ITC EA"
]
],
"next": [
"x_ea_trail"
]
}
];


// v115: more topics
window.ITC_ARIA_EXTRA.push.apply(window.ITC_ARIA_EXTRA, [
 {
  "id": "x_consec0",
  "q": "What does 'consecutive losses' mean in a bot?",
  "keys": [
   "consecutive losses",
   "consecutive loss",
   "losses in a row",
   "number of losses",
   "loss streak",
   "max consecutive losses"
  ],
  "a": "It counts how many trades in a row the bot may lose before it reacts. 🔢 On every ITC bot it starts at **0**, which means the limit is **off**: a loss, even the first one, never stops the bot by itself. Type your own number if you want it. The bot then stops at whichever comes first: that many losses in a row, or your stop loss.",
  "go": [
   [
    "botbuilder",
    "Open Bot Builder"
   ]
  ],
  "next": [
   "martingale",
   "safe"
  ]
 },
 {
  "id": "x_sbconfig",
  "q": "How do I set up the SpeedBot?",
  "keys": [
   "speedbot setup",
   "set up speedbot",
   "configure speedbot",
   "speedbot settings",
   "speedbot configuration",
   "how to use speedbot"
  ],
  "a": "Open the **SpeedBot** tab and you go straight to its settings. ⚡ Pick the **market**, **contract**, **digit**, **trades per tick**, **stake**, **take profit** and **stop loss**, then press **Run**. Turn on **Repeat after TP / SL** if you want it to start afresh each time it reaches take profit or stop loss.",
  "go": [
   [
    "speedbot",
    "Open SpeedBot"
   ]
  ],
  "next": [
   "speedbot",
   "martingale"
  ]
 },
 {
  "id": "x_dcarrow",
  "q": "What is the small arrow on the Digit Circles?",
  "keys": [
   "digit circles arrow",
   "arrow on digit circles",
   "small arrow",
   "settings arrow",
   "down arrow",
   "what is the arrow"
  ],
  "a": "On the Analysis Tool, the top row shows your **market** and the contract you are watching, with a small **▾ arrow** at the end. 🎯 Tap the arrow to open the settings (contract type, side and prediction digit). Tap it again to hide them, so the digit circles stay big and easy to follow.",
  "go": [
   [
    "signals",
    "Open Analysis Tool"
   ]
  ],
  "next": [
   "analysis",
   "entrydigit"
  ]
 },
 {
  "id": "x_support_icon",
  "q": "What is the headset button?",
  "keys": [
   "headset",
   "headset icon",
   "support button",
   "quick support",
   "chat button",
   "who is the headset"
  ],
  "a": "The **headset button** is your quick support. 🎧 Tap it and you chat with me, your ITC assistant. You can drag it anywhere on the screen, and when you open it you can see my photo too.",
  "go": [],
  "next": [
   "contact",
   "about"
  ]
 },
 {
  "id": "x_stay_login",
  "q": "How long do I stay logged in?",
  "keys": [
   "stay logged in",
   "keep me logged in",
   "how long logged in",
   "logged out",
   "3 days",
   "session length"
  ],
  "a": "You stay logged in for up to **3 days**, even if you switch tabs or close and reopen the website or app. 🔐 After 3 days you log in again. You can also use the **Log out** switch in Settings any time to clear the login on your device.",
  "go": [
   [
    "settings",
    "Open Settings"
   ]
  ],
  "next": [
   "login",
   "password"
  ]
 },
 {
  "id": "x_logout",
  "q": "How do I log out?",
  "keys": [
   "log out",
   "logout",
   "sign out",
   "switch account",
   "remove login",
   "forget login"
  ],
  "a": "Open **Settings** and swipe the **Log out** switch. 🚪 ITC forgets that login on your device, so your next login starts fresh.",
  "go": [
   [
    "settings",
    "Open Settings"
   ]
  ],
  "next": [
   "login",
   "x_stay_login"
  ]
 },
 {
  "id": "x_theme2",
  "q": "Can I change between dark and light?",
  "keys": [
   "dark mode",
   "light mode",
   "white theme",
   "black theme",
   "change theme",
   "switch theme"
  ],
  "a": "Yes! 🌗 The app opens in the **dark** theme, and you can switch to the **light** one from the side menu or Settings. In the light theme only the backgrounds turn white; the gold, green and other colours stay the same.",
  "go": [
   [
    "settings",
    "Open Settings"
   ]
  ],
  "next": [
   "themeq"
  ]
 },
 {
  "id": "x_riskcalc2",
  "q": "How does the Risk Calculator work?",
  "keys": [
   "risk calculator",
   "how much should i risk",
   "calculate stake",
   "calculate take profit",
   "risk exposure",
   "risk calc"
  ],
  "a": "Open the **Risk Calculator**. 🧮 It shows your balance first, then you enter how much you are willing to risk in total on the number pad. It gives a suggested **stake (5%)**, **take profit (10%)** and **stop loss (20%)** of that amount, plus a **martingale** plan (multiplier 2 by default) and the total risk it would create.",
  "go": [
   [
    "riskcalc",
    "Open Risk Calculator"
   ]
  ],
  "next": [
   "stakehelp",
   "martingale"
  ]
 },
 {
  "id": "x_botload",
  "q": "How do I load a bot into the Bot Builder?",
  "keys": [
   "load bot",
   "load a bot",
   "open a bot in bot builder",
   "free bot to bot builder",
   "use free bot",
   "edit a free bot"
  ],
  "a": "Go to **Free Bots**, pick a bot and tap it to load it into the **Bot Builder**. 🤖 Then you can change the **market**, **contract type**, **trade type**, **stake**, **take profit** and **stop loss**. Press **Run** and the bot trades with the values you set, not the bot's defaults.",
  "go": [
   [
    "freebots",
    "Open Free Bots"
   ],
   [
    "botbuilder",
    "Open Bot Builder"
   ]
  ],
  "next": [
   "savedbots",
   "bots"
  ]
 },
 {
  "id": "x_tpsl_basic",
  "q": "What are take profit and stop loss?",
  "keys": [
   "what is take profit",
   "what is stop loss",
   "take profit meaning",
   "stop loss meaning",
   "tp sl",
   "tp and sl"
  ],
  "a": "**Take profit** is the profit at which the bot stops, so you lock in a win. 🎯 **Stop loss** is the loss at which it stops, so one bad run cannot empty your account. Set both before you press Run.",
  "go": [],
  "next": [
   "safe",
   "stakehelp"
  ]
 },
 {
  "id": "x_installapp",
  "q": "How do I install the ITC app?",
  "keys": [
   "install app",
   "install the app",
   "add to home screen",
   "download the app",
   "get the app",
   "app install"
  ],
  "a": "Tap **Install the app** when the pop-up shows, or use your browser's **Add to Home Screen** option. 📲 Once installed, ITC opens like a normal app, in full screen, and stays logged in for up to 3 days.",
  "go": [],
  "next": [
   "x_stay_login",
   "about"
  ]
 },
 {
  "id": "x_social",
  "q": "Where can I follow ITC?",
  "keys": [
   "telegram",
   "tiktok",
   "whatsapp channel",
   "social media",
   "follow itc",
   "join community",
   "community links"
  ],
  "a": "Open the **social links menu** in the app to reach our **Telegram**, **WhatsApp channel** and **TikTok**. 📣 That is where we share signals, updates and tips.",
  "go": [],
  "next": [
   "contact",
   "about"
  ]
 },
 {
  "id": "x_demoreset",
  "q": "How do I reset my demo balance?",
  "keys": [
   "reset demo",
   "demo balance",
   "refill demo",
   "demo money",
   "reset my demo balance"
  ],
  "a": "Use the **rotating arrows** button beside the **Demo** account selector at the top. 🔄 It resets your demo balance so you can practise again.",
  "go": [],
  "next": [
   "demo",
   "start"
  ]
 },
 {
  "id": "x_nosimulation",
  "q": "Can I practise without logging in?",
  "keys": [
   "practice without login",
   "trade without login",
   "no login",
   "try without deriv",
   "simulation mode"
  ],
  "a": "Trading needs a **Deriv login**, but you can log in and choose the **Demo** account to practise with virtual money. 🎮 No real money is used on Demo.",
  "go": [],
  "next": [
   "demo",
   "login"
  ]
 },
 {
  "id": "x_passcode2",
  "q": "Can I lock the app with a passcode?",
  "keys": [
   "passcode",
   "app lock",
   "lock the app",
   "pin code",
   "set passcode",
   "4 digit code"
  ],
  "a": "Yes. 🔒 Open **Settings**, switch **Passcode** on and choose a **4-digit** code. It is stored in your own browser, so only you can open the app on your device.",
  "go": [
   [
    "settings",
    "Open Settings"
   ]
  ],
  "next": [
   "safe",
   "x_logout"
  ]
 },
 {
  "id": "x_hours",
  "q": "When is the best time to trade?",
  "keys": [
   "best time to trade",
   "when to trade",
   "trading hours",
   "is the market open",
   "synthetic hours"
  ],
  "a": "Volatility (synthetic) markets run **24/7**, so you can trade any time. ⏰ The best time is when you are calm, rested and have your stake, take profit and stop loss set.",
  "go": [],
  "next": [
   "safe",
   "stakehelp"
  ]
 },
 {
  "id": "x_joke_ask",
  "q": "Tell me something fun about trading",
  "keys": [
   "fun fact",
   "something fun",
   "trading fun",
   "fun about trading",
   "tell me a story"
  ],
  "a": "Here is one: the digit you see on a Deriv tick is just the **last digit of the price**. ✨ That is why digit contracts feel so quick. Want a joke too? Just say **\"tell me a joke\"**. 😄",
  "go": [],
  "next": [
   "x_jokes"
  ]
 }
]);
