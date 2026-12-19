// Aria's lessons: "Learn with Aria". Six short lessons, each followed by a one-question check. Every answer is a tappable card.
// Loaded before aria.js so these topics are part of her knowledge. Nothing here promises profit: it only explains how the contracts and the tools work.
window.ITC_ARIA_EXTRA = window.ITC_ARIA_EXTRA || [];
(() => {
  const LESSONS = [
 {
  "id": "learn_1",
  "t": "How digit trades work",
  "ic": "🎯",
  "body": "On ITC you trade Deriv’s synthetic markets, like Volatility 100 (1s). They make a new price tick again and again, and every price ends in a **last digit from 0 to 9**. A digit contract asks you to predict something about that last digit on the next tick: **Even or Odd**, **Over or Under** a number, or **Matches or Differs**. Be right and you win a payout; be wrong and you lose your stake.",
  "q": "Which part of the price do digit contracts use?",
  "o": [
   [
    "The last digit",
    1,
    "The last digit of the price decides every digit contract."
   ],
   [
    "The first digit",
    0,
    "It is the **last** digit of the price that counts."
   ],
   [
    "The whole price number",
    0,
    "Only the **last digit** matters, not the whole number."
   ]
  ]
 },
 {
  "id": "learn_2",
  "t": "Over and Under",
  "ic": "↕️",
  "body": "You pick a digit as the barrier. **Over 2** wins when the next last digit is **3 to 9** (7 of the 10 digits). **Under 7** wins on **0 to 6**. The more digits that win, the **lower the payout**, so a win pays less than a loss costs. Every tick is independent: no digit is ever “due”.",
  "q": "Over 2 wins when the next last digit is…",
  "o": [
   [
    "3 to 9",
    1,
    "Over 2 means higher than 2, so 3, 4, 5, 6, 7, 8 or 9."
   ],
   [
    "0 to 2",
    0,
    "That would be Under 3. Over 2 needs a digit **higher** than 2."
   ],
   [
    "2 to 9",
    0,
    "The barrier digit itself (2) does not win. Over 2 needs **3 to 9**."
   ]
  ]
 },
 {
  "id": "learn_3",
  "t": "Even and Odd",
  "ic": "🔵",
  "body": "**Even** wins on 0, 2, 4, 6 and 8. **Odd** wins on 1, 3, 5, 7 and 9. Each side is close to **50 / 50**, and the payout is a little under double your stake. The percentages ITC shows are what happened in the **last ticks**, not a promise about the next one, and a streak of one side does not change the next tick.",
  "q": "Even came 6 times in a row. The next tick is…",
  "o": [
   [
    "Still about 50 / 50",
    1,
    "Each tick is independent, so a streak does not change the next one."
   ],
   [
    "Odd is due",
    0,
    "No side is ever due. Each tick starts fresh."
   ],
   [
    "Even is guaranteed",
    0,
    "Nothing is guaranteed. Each tick is a fresh, independent draw."
   ]
  ]
 },
 {
  "id": "learn_4",
  "t": "What martingale does",
  "ic": "📈",
  "body": "Martingale **raises your stake after every loss** (for example ×2: 2, 4, 8, 16) so one win can win back the earlier losses. It can work in a short run, but the stakes grow **very fast**, and a long losing streak can wipe out a balance. It **never changes your odds**. That is why a stop loss matters so much.",
  "q": "What does martingale change?",
  "o": [
   [
    "The size of your next stake",
    1,
    "It only changes how much you stake next, never the odds."
   ],
   [
    "Your chance of winning",
    0,
    "The odds stay exactly the same. Only the stake changes."
   ],
   [
    "Nothing, it only works on demo",
    0,
    "It works the same on every account, and the risk is the same too."
   ]
  ]
 },
 {
  "id": "learn_5",
  "t": "Take profit and stop loss",
  "ic": "🛑",
  "body": "**Take profit** stops the bot once you are up by an amount you choose, and **stop loss** stops it once you are down by an amount you choose. Decide both **before you start**, keep your stakes small, and only trade money you can afford to lose. The bot cannot know when you have had enough, so you have to tell it.",
  "q": "When should you choose your stop loss?",
  "o": [
   [
    "Before you start",
    1,
    "Setting it first keeps your decisions calm and your losses limited."
   ],
   [
    "After a few losses",
    0,
    "By then emotions are in charge. Choose it **before** you start."
   ],
   [
    "Never, the bot knows",
    0,
    "The bot only knows the limit you give it. Set it yourself, first."
   ]
  ]
 },
 {
  "id": "learn_6",
  "t": "Practice on Demo first",
  "ic": "🎮",
  "body": "A **Demo account** uses virtual money with real market ticks, so you can try every bot and tool without risking a cent. You can reset the demo balance with the round arrow beside the account selector. Move to a **Real** account only when you understand how a bot behaves and are comfortable losing the stake.",
  "q": "Where should you try a new bot first?",
  "o": [
   [
    "On a Demo account",
    1,
    "Demo uses virtual money, so you learn without risk."
   ],
   [
    "On Real with a big stake",
    0,
    "Please don’t. Learn the bot on **Demo** first."
   ],
   [
    "From a signal in a group chat",
    0,
    "Test it yourself on **Demo** first. Nobody else’s tip replaces that."
   ]
  ]
 }
];
  const E = [];
  E.push({ id: 'learn', q: '\uD83C\uDF93 Learn with Aria', keys: ['learn with aria', 'learn', 'learning', 'lesson', 'lessons', 'teach me', 'teach me to trade', 'tutorial', 'tutorials', 'quiz', 'quiz me', 'academy', 'beginner', 'beginners', 'new to trading', 'trading basics', 'the basics', 'how do i learn', 'trading lessons'],
    a: 'Welcome to **Learn with Aria**! \uD83C\uDF93 Six short lessons, each with one quick question, so you understand how digit trading and the tools work **before** you risk a cent. Tap a lesson to begin. I never promise profit; I just want you to trade with your eyes open. \uD83D\uDE0A', next: LESSONS.map(l => l.id) });
  LESSONS.forEach((l, i) => {
    const next = LESSONS[i + 1] ? LESSONS[i + 1].id : null;
    E.push({ id: l.id, q: l.ic + ' Lesson ' + (i + 1) + ': ' + l.t, keys: ['zzlearn' + (i + 1) + 'lesson'], a: l.body + '\n\n\uD83E\uDDE0 **Quick check:** ' + l.q, next: l.o.map((o, k) => l.id + '_o' + k) });
    l.o.forEach((o, k) => E.push({ id: l.id + '_o' + k, q: o[0], keys: ['zzlearn' + (i + 1) + 'opt' + k],
      a: o[1] ? '\u2705 **Correct!** ' + o[2] + (next ? '\nReady for the next lesson?' : '\n\uD83C\uDF89 You finished all six lessons! You now know how digit trades, barriers, martingale, take profit, stop loss and Demo work. Keep stakes small, keep your stop loss firm, and trade smart.')
                : '\u274C **Not quite.** ' + o[2] + '\nTap the lesson to read it again, or try another answer.',
      next: o[1] ? (next ? [next] : ['learn', 'best_all', 'start']) : [l.id] }));
  });
  window.ITC_ARIA_EXTRA.push.apply(window.ITC_ARIA_EXTRA, E);
})();
window.ITC_ARIA_EXTRA.push.apply(window.ITC_ARIA_EXTRA, [
 { id: 'y_share_win', q: 'Can I share my win?', keys: ['share my win', 'share win', 'win card', 'share profit', 'share my profit', 'share result', 'share my result', 'screenshot my win', 'show my friends', 'post my win', 'share on whatsapp', 'share on telegram'],
  a: 'Yes! \uD83C\uDF89 When a run ends on **take profit**, the pop-up has a **Share my win** button. It makes a neat ITC picture with your profit, whether it was a **Demo or Real** account, and the date, then opens your phone\u2019s share sheet (WhatsApp, Telegram and more). Only wins show the button, and the picture always carries a reminder that trading involves risk.', next: ['learn', 'start', 'safe'] },
 { id: 'y_top_picks', q: 'What are today\u2019s top picks?', keys: ['top picks', 'todays top picks', 'today picks', 'strongest market of the day', 'market of the day'],
  a: 'Ask me for the **best markets** any time and I check the same live ticks Smart Analysis uses: the strongest Even, Odd, Over and Under markets right now, with their percentages. The percentages describe the **last ticks**, not the next one, so use them as a guide, never a promise. You can also ask for a digit, like **best market for Over 3**.', go: [['signals', 'Open the Analysis Tool']], next: ['best_all', 'learn', 'safe'] }
]);
