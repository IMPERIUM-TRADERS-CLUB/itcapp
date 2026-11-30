// ITC Version 9.11 — public configuration only. Never put client secrets or access tokens here.
window.ITC_CONFIG = {
  // Optional legacy WebSocket app ID for older token/copy-trading tools. The current public
  // market feed and OAuth login do not need this; leave blank unless you have a legacy ID.
  DERIV_APP_ID: "",
  // OAuth 2.0 client ID of your registered Deriv application.
  DERIV_OAUTH_CLIENT_ID: "342Wd4IBGzV6S7LJ8MDkH",
  // Your Cloudflare Worker address (no trailing slash). Check it by opening this address plus /health in a browser.
  // This is the separate Cloudflare backend running worker/worker.js; V87 MT5 routes are hosted here too.
  // Do not point it at the Worker that serves the website.
  OAUTH_WORKER_URL: "https://itc-oauth-bridge.thuglarlevon.workers.dev",
  DERIV_OAUTH_REDIRECT_URI: "https://imperium-traders-club.github.io/itcapp/",
  // OPTIONAL: your own deployed copies of Deriv's official templates (see README-SETUP.md).
  // Leave empty to use the built-in canvas and Deriv's public trading page.
  DBOT_URL: "",      // e.g. "https://itc-dbot.pages.dev/"   (fork of deriv-com/trading-bot-template)
  DTRADER_URL: "",   // e.g. "https://itc-trader.pages.dev/" (your DTrader template deployment)
  // Community links shown in the side menu under "Join our community". Leave a link empty ("") and it stays hidden.
  SOCIAL: {
    telegram: "https://t.me/IMPTC",
    whatsappChannel: "https://whatsapp.com/channel/0029VbDzhr22kNFqcKauiy0l",
    youtube: "",    // add your YouTube channel link here later
    facebook: "",   // add your Facebook page or group link here later
    tiktok: "https://www.tiktok.com/@imperium_trader"
  },
  DEFAULT_SYMBOL: "1HZ100V",
  RECONNECT_MS: 3500,
  MAX_TICKS: 1200,
  // ITC EA for users' own MT5 ("Get the ITC EA" in the ITC EA tab). People join your community, the team gives them an authorization code, and the code unlocks the download.
  // The codes and the download link are NOT stored here (anyone could read them): set EA_AUTH_CODES and EA_DOWNLOAD_URL as secrets on your Cloudflare Worker.
  EA_COMMUNITY_URL: "",   // leave empty to use your Telegram link from SOCIAL above
  EA_FILE_NAME: "ITC-EA.ex5"
};
