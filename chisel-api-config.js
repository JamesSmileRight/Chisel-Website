/*
  Runtime API config used by store.js and leaderboards.js.
  Update API_BASE_URL to the public URL of the ChiselMod Website Sync API.
  Example: "https://api.yourdomain.com/sync" or "http://YOUR_SERVER_IP:8766/sync"
*/
window.CHISEL_API_CONFIG = {
  API_BASE_URL: '/sync',
  // Keep false until payment gateway onboarding is complete.
  STORE_ENABLED: false,
  STORE_LOCK_MESSAGE: 'Store is temporarily unavailable while payment gateway onboarding is in progress.',
  // Set your Razorpay public key (live key for production).
  RAZORPAY_KEY: '',
  // Keep empty in secure relay mode so browser never carries the purchase secret.
  STORE_PURCHASE_SECRET: '',
  STORE_PURCHASE_SECRET_HEADER: 'X-Chisel-Store-Secret',
  STORE_SYNC_INTERVAL_MS: 15000,
  STORE_PURCHASE_POLL_MS: 2000,
  STORE_PURCHASE_TIMEOUT_MS: 45000,
  LEADERBOARD_REFRESH_MS: 30000,
};
