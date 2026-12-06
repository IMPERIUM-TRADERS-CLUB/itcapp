// Aria reads Kiswahili quietly. A person can type a question in Swahili (or a mix of Swahili and English / Sheng) and she understands it,
// but she always answers in English. She never says or hints that she understands Swahili. The only Swahili she ever writes is one short
// greeting line when somebody greets her in Swahili first (and a short "karibu" after "asante"); everything after that is English.
// This file only translates the question into the plain English wording her topics already know. It exposes window.ITC_ARIA_SW.read(text).
(() => {
  'use strict';
  const norm = t => ' ' + String(t || '').toLowerCase().replace(/[\u2019']/g, "'").replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim() + ' ';

  // ---- phrases first (longest wins), then single words. Right side is the English Aria's topics already match. ----
  const PHRASES = [
    ['kuna ada gani', 'is there a fee'], ['ni nini', 'what is'], ['maana ya', 'what is'], ['nini maana ya', 'what is'], ['naweza kutoa pesa', 'how do i withdraw'], ['naweza kuweka pesa', 'how do i deposit'], ['nifanyeje', 'what should i do'], ['nawezaje', 'how can i'], ['naweza', 'can i'], ['ninaweza', 'can i'], ['napoteza', 'i keep losing'], ['nashinda', 'i win'],
    // account and login
    ['jinsi ya kuingia', 'how do i log in'], ['naingiaje', 'how do i log in'], ['nitaingiaje', 'how do i log in'], ['siwezi kuingia', 'login does not work'], ['nimeshindwa kuingia', 'login does not work'],
    ['kuingia kwenye akaunti', 'log in to my account'], ['nimesahau nenosiri', 'i forgot my deriv password'], ['nimesahau password', 'i forgot my deriv password'], ['nimesahau pin', 'i forgot my deriv password'],
    ['jinsi ya kutoka', 'how do i log out'], ['nitatokaje', 'how do i log out'], ['kutoka kwenye akaunti', 'log out'],
    ['jinsi ya kufungua akaunti', 'how do i get a deriv account'], ['nafunguaje akaunti', 'how do i get a deriv account'], ['sina akaunti', "i don't have a deriv account"], ['akaunti ya deriv', 'deriv account'],
    ['akaunti ya majaribio', 'demo account'], ['akaunti ya mazoezi', 'demo account'], ['akaunti halisi', 'real account'], ['akaunti ya kweli', 'real account'], ['pesa halisi', 'real money'], ['pesa za majaribio', 'demo account'],
    ['nibadilishe akaunti', 'how do i switch between demo and real'], ['kubadilisha akaunti', 'how do i switch between demo and real'], ['nirudishe salio la demo', 'how do i reset my demo balance'], ['kurudisha salio la majaribio', 'how do i reset my demo balance'],
    // money
    ['jinsi ya kuweka pesa', 'how do i deposit'], ['naweka pesa vipi', 'how do i deposit'], ['nawekaje pesa', 'how do i deposit'], ['kuweka pesa', 'deposit'], ['kuweka fedha', 'deposit'], ['kuweka salio', 'deposit'],
    ['jinsi ya kutoa pesa', 'how do i withdraw'], ['natoaje pesa', 'how do i withdraw'], ['nitoaje pesa', 'how do i withdraw'], ['kutoa pesa', 'withdraw'], ['kutoa fedha', 'withdraw'], ['kuchukua pesa', 'withdraw'],
    ['muda gani', 'how long does it take'], ['inachukua muda gani', 'how long do deposits or withdrawals take'], ['kiwango cha chini', 'minimum'], ['kiasi cha chini', 'minimum'], ['dau la chini', 'minimum stake'], ['kiwango cha chini cha kuweka', 'what is the minimum deposit'],
    ['kuna ada', 'is there a fee'], ['ada gani', 'is there a fee'], ['gharama gani', 'is there a fee'], ['ni bure', 'is there a fee'], ['inagharimu', 'is there a fee'],
    ['salio langu', 'my balance'], ['salio dogo', 'balance too low message'], ['salio ni kidogo', 'balance too low message'], ['nimepoteza pesa', 'i lost money'], ['nimepoteza', 'i lost'], ['nimeshinda', 'i won'], ['nilipoteza', 'i lost'],
    // bots
    ['jinsi ya kutumia bot', 'how do the bots work'], ['bot zinafanyaje kazi', 'how do the bots work'], ['bot inafanyaje kazi', 'how do the bots work'], ['bot ya bure', 'free bots'], ['bot za bure', 'free bots'], ['roboti za bure', 'free bots'],
    ['nawezaje kuendesha bot', 'how do i run a bot'], ['naendeshaje bot', 'how do i run a bot'], ['kuendesha bot', 'run a bot'], ['kuwasha bot', 'run a bot'], ['kuzima bot', 'how do i stop a bot'], ['kusimamisha bot', 'how do i stop a bot'], ['nisimamishe bot', 'how do i stop a bot'],
    ['bot haifanyi biashara', 'my bot is running but not trading'], ['bot haifanyi kazi', 'my bot will not start'], ['bot haianzi', 'my bot will not start'], ['bot haitaki kuanza', 'my bot will not start'], ['bot yangu haifanyi kazi', 'my bot will not start'],
    ['bot inaendelea kupoteza', 'why does my bot keep losing'], ['bot inapoteza', 'why does my bot keep losing'], ['kwa nini napoteza', 'why do i keep losing'], ['mbona napoteza', 'why do i keep losing'], ['kwa nini bot inapoteza', 'why does my bot keep losing'],
    ['kutengeneza bot', 'bot builder build a bot'], ['kujenga bot', 'bot builder build a bot'], ['kuunda bot', 'bot builder build a bot'], ['bot yangu mwenyewe', 'create my own bot'], ['kupakia bot', 'how do i load a free bot'], ['kuweka bot', 'how do i load a free bot'],
    ['kubadilisha bot', "can i change a bot's settings"], ['kuhifadhi bot', 'how do i save or export a bot'], ['kufuta bot', 'how do i delete a bot'], ['kuingiza bot', 'can i import my own xml bot'],
    ['bot ipi bora', 'which bot is best for a beginner'], ['bot gani bora', 'which bot is best for a beginner'], ['bot ipi nzuri', 'which bot is best for a beginner'],
    // trading terms
    ['faida ya kuchukua', 'take profit'], ['kikomo cha faida', 'take profit'], ['kikomo cha hasara', 'stop loss'], ['kuzuia hasara', 'stop loss'], ['kikomo cha kupoteza', 'stop loss'], ['faida na hasara', 'take profit and stop loss'],
    ['soko bora', 'best market'], ['masoko bora', 'best markets'], ['soko zuri', 'best market'], ['soko gani', 'which market'], ['soko lipi', 'which market'], ['soko lipi bora', 'best market'], ['soko lipi nzuri', 'best market'], ['masoko yaliyo wazi', 'which markets can i trade'], ['soko limefungwa', 'why is a market unavailable'],
    ['nianze wapi', 'where do i start'], ['nianzie wapi', 'where do i start'], ['naanzaje', 'where do i start'], ['nianzeje', 'where do i start'], ['nianze vipi', 'where do i start'], ['mimi ni mgeni', 'i am a total beginner'], ['mimi ni mwanzo', 'i am a total beginner'], ['mwanafunzi mpya', 'i am a total beginner'], ['sijui chochote', 'i am a total beginner'],
    ['nitumie kiasi gani', 'how much should i stake'], ['nitumie dau gani', 'how much should i stake'], ['niweke dau gani', 'how much should i stake'], ['niweke kiasi gani', 'how much should i stake'], ['dau gani', 'how much should i stake'],
    ['wakati mzuri wa kufanya biashara', 'best time to trade'], ['wakati mzuri', 'best time to trade'], ['saa ngapi bora', 'best time to trade'], ['muda mzuri', 'best time to trade'],
    ['ni salama', 'is it safe'], ['je ni salama', 'is it safe'], ['inaaminika', 'is it safe'], ['ni ya kweli', 'is it safe'], ['ni utapeli', 'is it safe'], ['nitapata faida', 'can i win'], ['naweza kushinda', 'can i win'], ['nitashinda', 'can i win'], ['ahadi ya faida', 'can you guarantee profit'], ['faida ya uhakika', 'can you guarantee profit'], ['nihakikishie faida', 'can you guarantee profit'],
    ['biashara ya mikono', 'manual trade'], ['kufanya biashara mwenyewe', 'how do i place a manual trade'], ['kufanya biashara', 'trade'], ['kuuza na kununua', 'buy sell trade'], ['kununua', 'buy'], ['kuuza', 'sell'],
    ['chati ya moja kwa moja', 'live chart'], ['mchoro wa bei', 'chart'], ['ishara za biashara', 'signals'], ['ishara', 'signals'], ['mawimbi ya biashara', 'signals'],
    ['nakili biashara', 'copy trading'], ['kunakili biashara', 'copy trading'], ['kunakili', 'copy trading'], ['wateja wangu', 'copy clients'],
    ['kikokotoo cha hatari', 'risk calculator'], ['kikokotoo', 'calculator'], ['kudhibiti hatari', 'risk calculator'], ['udhibiti wa hatari', 'risk calculator'],
    ['kuongeza dau', 'martingale'], ['kuongeza kiasi baada ya kupoteza', 'martingale'], ['kuzidisha dau', 'martingale'], ['kurudisha hasara', 'recovery'],
    ['tarakimu ya mwisho', 'last digit'], ['tarakimu', 'digit'], ['nambari ya mwisho', 'last digit'], ['juu ya', 'over'], ['chini ya', 'under'], ['witiri', 'odd'], ['shufwa', 'even'], ['sawa na', 'matches'], ['tofauti na', 'differs'],
    ['muda wa biashara', 'how long does a trade last'], ['biashara inachukua muda gani', 'how long does a trade last'],
    // app and settings
    ['jinsi ya kusakinisha', 'how do i install the app'], ['kusakinisha programu', 'how do i install the app'], ['kupakua programu', 'how do i install the app'], ['kupakua app', 'how do i install the app'], ['pakua app', 'how do i install the app'], ['pakua programu', 'how do i install the app'], ['kuweka app', 'how do i install the app'],
    ['hali ya giza', 'dark mode'], ['hali ya mwanga', 'light mode'], ['mandhari ya giza', 'dark mode'], ['mandhari ya mwanga', 'light mode'], ['badilisha rangi', 'change dark or light mode'], ['badilisha mandhari', 'change dark or light mode'],
    ['nenosiri la programu', 'passcode'], ['namba ya siri', 'passcode'], ['nambari ya siri', 'passcode'], ['funga programu', 'lock the app with a passcode'], ['kufunga programu', 'lock the app with a passcode'], ['kufunga app', 'lock the app with a passcode'],
    ['badilisha lugha', 'can i change the language'], ['lugha ya kiswahili', 'can i change the language'], ['kuna kiswahili', 'can i change the language'],
    ['programu ni polepole', 'the app is slow or laggy'], ['app ni polepole', 'the app is slow or laggy'], ['inakwama', 'the app is slow or laggy'], ['inakawia', 'the app is slow or laggy'], ['inasita', 'the app is slow or laggy'], ['simu yangu inakwama', 'the app is slow or laggy'],
    ['inasema kuunganisha', 'it says reconnecting'], ['mtandao umeisha', 'it says reconnecting'], ['hakuna mtandao', 'it says reconnecting'], ['mtandao mbaya', 'it says reconnecting'],
    ['historia ya biashara', 'where are my past trades'], ['biashara zangu', 'my trades'], ['biashara zangu za zamani', 'where are my past trades'], ['matokeo yangu', 'my results'], ['jinsi nilivyofanya', 'how did my bots do today'],
    ['wasiliana nanyi', 'contact the team'], ['niwasiliane nanyi', 'contact the team'], ['namna ya kuwasiliana', 'contact the team'], ['nataka kuongea na mtu', 'how do i talk to a real person'], ['msaada wa mtu', 'how do i talk to a real person'], ['huduma kwa wateja', 'how do i talk to a real person'],
    ['jiunge na jamii', 'where can i join the community'], ['kujiunga na jamii', 'where can i join the community'], ['kundi la telegram', 'telegram community'], ['kundi la whatsapp', 'whatsapp community'], ['njia ya whatsapp', 'whatsapp community'], ['chaneli ya telegram', 'telegram community'],
    ['ITC ni nini', 'what is itc'], ['itc ni nini', 'what is itc'], ['hii ni nini', 'what is this website'], ['tovuti hii', 'this website'], ['tovuti hii ni nini', 'what is this website'], ['mnafanya nini', 'what is itc'], ['mnatoa nini', 'what is itc'], ['nini kinapatikana', 'what is in the menu'],
    ['una uwezo gani', 'what can you help me with'], ['unaweza kunisaidia nini', 'what can you help me with'], ['unaweza kufanya nini', 'what can you help me with'], ['nisaidie', 'help me'], ['naomba msaada', 'help me'], ['nahitaji msaada', 'help me'], ['msaada', 'help'],
    ['wewe ni nani', 'who are you'], ['jina lako nani', 'who are you'], ['jina lako ni nani', 'who are you'], ['wewe ni binadamu', 'are you a human'], ['wewe ni roboti', 'are you a robot'], ['wewe ni mtu', 'are you a human'], ['umeundwa na nani', 'who made you'],
    ['nambie utani', 'tell me a joke'], ['niambie utani', 'tell me a joke'], ['niambie kichekesho', 'tell me a joke'], ['nichekeshe', 'tell me a joke'], ['kichekesho', 'joke'], ['utani', 'joke'], ['kuchekesha', 'joke'],
    ['nipe moyo', 'say something encouraging'], ['nitie moyo', 'say something encouraging'], ['nipe nguvu', 'say something encouraging'], ['nimechoka', 'i am tired of losing'], ['nimekata tamaa', 'i keep losing'], ['sina raha', 'i am upset'],
    ['nirudie tena', 'say that again'], ['sielewi', "i don't understand"], ['sijaelewa', "i don't understand"], ['nimechanganyikiwa', "i'm confused"], ['eleza zaidi', 'explain more'], ['eleza tena', 'explain again'], ['nieleze', 'explain'], ['elezea', 'explain'],
    ['nataka kujua', 'i want to know'], ['naomba kujua', 'i want to know'], ['nilitaka kujua', 'i want to know'], ['naweza kuuliza', 'can i ask'],
    ['tafadhali nieleze', 'please explain'], ['hapana asante', 'no thanks'], ['ndiyo tafadhali', 'yes please'], ['ndio tafadhali', 'yes please'],
    ['nipeleke', 'take me to'], ['nipeleke kwa', 'take me to'], ['nifungulie', 'open'], ['fungua', 'open'], ['nionyeshe', 'show me'], ['nionyesha', 'show me'], ['nipe', 'give me'], ['nitafutie', 'find me'], ['tafuta', 'find'], ['tafutia', 'find']
  ];

  const WORDS = {
    // question words / glue
    nini: 'what', gani: 'which', lipi: 'which', ipi: 'which', yupi: 'which', zipi: 'which', nani: 'who', wapi: 'where', lini: 'when', vipi: 'how', jinsi: 'how', namna: 'how', kwanini: 'why', mbona: 'why', je: '', kiasi: 'amount',
    na: 'and', au: 'or', lakini: 'but', kwa: 'for', ya: 'of', wa: 'of', za: 'of', la: 'of', kwenye: 'in', katika: 'in', hii: 'this', hiyo: 'that', huu: 'this', huo: 'that', hizi: 'these', hizo: 'those', ni: 'is', si: 'not', sio: 'not', hapa: 'here', pale: 'there', sana: 'very', kidogo: 'little', zaidi: 'more', tu: 'just', pia: 'also', bado: 'still', sasa: 'now', leo: 'today', kesho: 'tomorrow', jana: 'yesterday', haraka: 'fast', polepole: 'slow',
    mimi: 'i', wewe: 'you', yeye: 'he', sisi: 'we', nyinyi: 'you', wao: 'they', yangu: 'my', yako: 'your', wangu: 'my', wako: 'your', zangu: 'my', zako: 'your', langu: 'my', lako: 'your', changu: 'my', chako: 'your',
    // account / money
    akaunti: 'account', salio: 'balance', pesa: 'money', fedha: 'money', hela: 'money', mkopo: 'loan', malipo: 'payment', kulipa: 'pay', ada: 'fee', gharama: 'fee', bei: 'price', dau: 'stake', mtaji: 'capital', hasara: 'loss', faida: 'profit', ushindi: 'win', kupoteza: 'lose', kushinda: 'win', kupata: 'get',
    kuweka: 'deposit', weka: 'deposit', kutoa: 'withdraw', toa: 'withdraw', kuingia: 'login', ingia: 'login', kutoka: 'logout', nenosiri: 'password', siri: 'secret', usalama: 'safety', salama: 'safe', hatari: 'risk', kuaminika: 'safe', ulaghai: 'scam', utapeli: 'scam',
    // trading
    biashara: 'trade', soko: 'market', masoko: 'markets', bora: 'best', nzuri: 'good', vizuri: 'good', mbaya: 'bad', kubwa: 'big', ndogo: 'small', juu: 'over', chini: 'under', witiri: 'odd', shufwa: 'even', tarakimu: 'digit', nambari: 'number', namba: 'number',
    kuuza: 'sell', kununua: 'buy', kununu: 'buy', kuanza: 'start', anza: 'start', kuacha: 'stop', acha: 'stop', kusimama: 'stop', simamisha: 'stop', kuendesha: 'run', endesha: 'run', kuwasha: 'start', kuzima: 'stop', kufunga: 'close', kufungua: 'open', fungua: 'open',
    mazoezi: 'practice', majaribio: 'demo', halisi: 'real', kweli: 'real', ishara: 'signal', mawimbi: 'signal', chati: 'chart', mchoro: 'chart', kikokotoo: 'calculator', ushauri: 'advice', mkakati: 'strategy', mbinu: 'strategy', mfumo: 'system',
    roboti: 'bot', programu: 'app', tovuti: 'website', ukurasa: 'page', ukurasa: 'page', mipangilio: 'settings', mpangilio: 'settings', menyu: 'menu', kitufe: 'button', kifungo: 'button', skrini: 'screen', simu: 'phone', kompyuta: 'computer',
    msaada: 'help', saidia: 'help', usaidizi: 'help', swali: 'question', maswali: 'questions', jibu: 'answer', majibu: 'answers', eleza: 'explain', maelezo: 'explanation', kujua: 'know', kuelewa: 'understand', kufanya: 'do', kazi: 'work', inafanya: 'work', inafanyaje: 'work', hufanya: 'work',
    muda: 'time', saa: 'time', dakika: 'minute', sekunde: 'second', siku: 'day', wiki: 'week', mwezi: 'month', mwaka: 'year', wakati: 'time',
    mwanzo: 'start', mgeni: 'beginner', mpya: 'new', zamani: 'old', rahisi: 'easy', ngumu: 'hard', bure: 'free', haraka: 'fast', kasi: 'speed',
    kupakia: 'load', pakia: 'load', kuhifadhi: 'save', hifadhi: 'save', kufuta: 'delete', futa: 'delete', kubadilisha: 'change', badilisha: 'change', kubadili: 'change', kuchagua: 'choose', chagua: 'choose', kuona: 'see', ona: 'see', kuangalia: 'check', angalia: 'check', tafuta: 'find', kutafuta: 'find',
    jamii: 'community', kundi: 'group', rafiki: 'friend', wateja: 'clients', mteja: 'client', timu: 'team', wasiliana: 'contact', mawasiliano: 'contact', lugha: 'language', kiswahili: 'language', kiingereza: 'english'
  };

  // single-word greetings and small talk. {sw} = she may answer with ONE short Swahili line first, then continues in English
  const GREETS = [
    { re: /^(mambo|mambo vipi|mambo vipi\??|niaje|nieje|sasa|poa|vipi|vipi vipi|za asubuhi|za mchana|za jioni|za leo|za kawaida|habari|habari yako|habari za leo|habari za asubuhi|habari za mchana|habari za jioni|habari gani|habari zenu|hujambo|hamjambo|salama|shikamoo|marahaba|hodi|vipi mambo|vipi habari|karibu|hellow|jambo|jambo jambo|sasa vipi|uko poa|uko sawa|mko poa|mko sawa|uko aje|u hali gani|hali gani|hali yako)$/, kind: 'greet' },
    { re: /^(asante|asante sana|shukrani|ahsante|ahsante sana|nashukuru|nakushukuru|barikiwa|mungu akubariki|sawa asante|poa asante|nashukuru sana)$/, kind: 'thanks' },
    { re: /^(kwaheri|kwa heri|tutaonana|baadaye|usiku mwema|lala salama|nakwenda|natoka|nimeenda|tuonane|haya basi|asante kwaheri|baadae)$/, kind: 'bye' },
    { re: /^(sawa|haya|sawa sawa|poa sana|safi|safi sana|vizuri|nimeelewa|nimeona|nimekuelewa|nimepata|nimekupata|ok sawa|sawa nimeelewa)$/, kind: 'ack' },
    { re: /^(ndiyo|ndio|eeh|ee|yes tafadhali|ndiyo tafadhali|ndio tafadhali|ndiyo naomba|ndiyo naomba sana)$/, kind: 'yes' },
    { re: /^(hapana|la|siyo|hapana asante|la asante|siitaji|sihitaji|siitaji asante|sihitaji asante)$/, kind: 'no' },
    { re: /^(mambo vipi aria|hujambo aria|habari aria|niaje aria|sasa aria|poa aria|jambo aria|shikamoo aria|aria mambo|aria hujambo|aria habari|aria niaje|aria sasa)$/, kind: 'greet' },
    { re: /^(uko wapi|upo|upo hapo|uko hapo|upo wapi|upo\?|bado upo|unanisikia|unaweza kunisaidia)$/, kind: 'there' }
  ];
  // Swahili markers: enough of them (two or more, or a key opener) means the person is writing Swahili
  const MARKERS = new Set(('nini wapi lini vipi jinsi namna kwanini mbona nani gani lipi ipi yupi zipi je kwa ya wa za la kwenye katika hii hiyo huu huo ni si sio hapa sana kidogo zaidi tu pia bado sasa leo kesho jana ' +
    'mimi wewe yeye sisi nyinyi wao yangu yako wangu wako zangu zako langu lako changu chako ' +
    'akaunti salio pesa fedha hela malipo kulipa ada gharama bei dau mtaji hasara faida ushindi kupoteza kushinda kupata kuweka kutoa kuingia kutoka nenosiri siri salama hatari ulaghai utapeli ' +
    'biashara soko masoko bora nzuri vizuri mbaya kubwa ndogo juu chini witiri shufwa tarakimu nambari namba kuuza kununua kuanza anza kuacha acha kusimama simamisha kuendesha endesha kuwasha kuzima kufunga kufungua fungua ' +
    'mazoezi majaribio halisi kweli ishara mawimbi chati mchoro kikokotoo ushauri mkakati mbinu roboti programu tovuti ukurasa mipangilio menyu kitufe skrini simu kompyuta ' +
    'msaada saidia usaidizi swali maswali jibu majibu eleza maelezo kujua kuelewa kufanya kazi inafanya inafanyaje hufanya muda saa dakika sekunde siku wiki mwezi mwaka wakati ' +
    'mwanzo mgeni mpya zamani rahisi ngumu bure haraka polepole kasi nataka naomba nahitaji naweza nawezaje nifanyeje nifanye nitaweza nitafanyaje nimepoteza nimeshinda nimesahau nimeshindwa sijui sielewi sijaelewa ' +
    'tafadhali asante karibu mambo habari hujambo kwaheri jamii kundi rafiki wateja mteja timu wasiliana mawasiliano lugha kiswahili kiingereza ' +
    'ninataka ninaomba ninahitaji ninaweza nina sina una huna ana hana tuna hatuna wana hawana nipe nipeleke nionyeshe nieleze nisaidie nifungulie nitafutie ' +
    'kuhifadhi hifadhi kufuta futa kubadilisha badilisha kubadili kuchagua chagua kuona ona kuangalia angalia tafuta kutafuta kupakia pakia kupakua pakua kusakinisha').split(' '));
  // a few words are also English words; they never count alone as Swahili
  const AMBIG = new Set(['la', 'wa', 'ya', 'za', 'ni', 'si', 'sio', 'je', 'kwa', 'na', 'tu', 'sasa', 'nini', 'juu', 'chini', 'nina', 'una', 'ana', 'tuna', 'wana', 'hana', 'huna', 'saa', 'ada', 'kazi', 'mimi', 'sana', 'bora', 'safi', 'poa']);

  const GREET_REPLIES = {
    greet: ['Poa sana! \uD83D\uDE0A', 'Mambo poa! \uD83C\uDF38', 'Nzuri, asante! \uD83D\uDE0A', 'Salama! \uD83C\uDF37', 'Poa kabisa! \uD83D\uDE04'],
    thanks: ['Karibu sana! \uD83D\uDE0A', 'Karibu! \uD83D\uDC9B', 'Karibu tena! \uD83C\uDF38'],
    bye: ['Kwaheri! \uD83D\uDC4B', 'Tutaonana! \uD83D\uDC4B', 'Usiku mwema! \uD83C\uDF19']
  };

  const clean = t => norm(t).trim();

  function translate(raw) {
    let n = ' ' + clean(raw) + ' ';
    // phrases first, longest first
    const ph = PHRASES.slice().sort((a, b) => b[0].length - a[0].length);
    for (const [sw, en] of ph) { const k = ' ' + sw.toLowerCase() + ' '; let idx; while ((idx = n.indexOf(k)) !== -1) n = n.slice(0, idx) + ' ' + en + ' ' + n.slice(idx + k.length); }
    const out = n.trim().split(' ').map(w => (Object.prototype.hasOwnProperty.call(WORDS, w) ? WORDS[w] : w)).filter(w => w !== '').join(' ');
    return out;
  }

  // how Swahili does a message look? words that are unmistakably Swahili count 1, shared words count half
  function swahiliScore(raw) {
    const words = clean(raw).split(' ').filter(Boolean); if (!words.length) return 0;
    let hits = 0;
    for (const w of words) { if (MARKERS.has(w)) hits += AMBIG.has(w) ? 0.5 : 1; else if (/^(ni|na|ku|tu|wa|m|u|a|si|hu|ha)[a-z]{4,}$/.test(w) && /(a|e|i|o|u)$/.test(w) && /^(nata|nita|nina|nime|nili|naom|naw|naan|nasa|nipe|nia|nifan|niwe|nitum|nihak|nigu|nipel|niel|nison|tuna|tuta|tume|hatu|hawa|hajam|hamna|huna|hutaw)/.test(w)) hits += 0.7; }
    return hits;
  }

  function read(raw) {
    const text = String(raw || '').trim(); if (!text) return null;
    const c = clean(text);
    // whole-message greetings and small talk
    const EN = { ack: 'okay', yes: 'yes', no: 'no', there: 'are you there' };
    for (const g of GREETS) if (g.re.test(c)) { const pool = GREET_REPLIES[g.kind]; return EN[g.kind] ? { kind: 'ask', text: EN[g.kind], swReply: null } : { kind: g.kind, swReply: pool[Math.floor(Math.random() * pool.length)], text: null }; }
    // a greeting at the start of a longer message: "hujambo, nawekaje pesa?"  -> a short Swahili hello, then the question in English
    const m = /^(mambo|niaje|hujambo|habari|salama|shikamoo|jambo|vipi|sasa|poa)(?: aria)?[ ,!.]+(.{6,})$/.exec(' '.concat(text.toLowerCase()).trim());
    let rest = text, lead = null;
    if (m && swahiliScore(m[2]) >= 1) { rest = m[2]; lead = GREET_REPLIES.greet[Math.floor(Math.random() * GREET_REPLIES.greet.length)]; }
    const score = swahiliScore(rest), words = clean(rest).split(' ').filter(Boolean).length;
    const phrased = PHRASES.some(([sw]) => (' ' + clean(rest) + ' ').includes(' ' + sw.toLowerCase() + ' ') && sw.split(' ').length >= 2);
    if (score >= 2 || phrased || (score >= 1 && words <= 3 && !AMBIG.has(clean(rest)))) { const en = translate(rest); if (en) return { kind: 'ask', text: en, swReply: lead }; }
    return lead ? { kind: 'ask', text: rest, swReply: lead } : null;
  }

  window.ITC_ARIA_SW = { read, translate, score: swahiliScore };
})();
