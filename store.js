/* ============================================================
   CHISELCRAFT CIVILIZATION SMP — store.js
   Store logic: SQL-gated login, live lives sync, purchases -> plugin API
   ============================================================ */

'use strict';

// ─── RUNTIME CONFIG ──────────────────────────────────────────
const RUNTIME = window.CHISEL_API_CONFIG ?? {};

function parseBoolean(value, fallback = false) {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (['1', 'true', 'yes', 'on'].includes(normalized)) return true;
    if (['0', 'false', 'no', 'off', ''].includes(normalized)) return false;
  }
  return fallback;
}

function normalizeApiBase(input) {
  const raw = String(input ?? '').trim();
  if (!raw) {
    return '/sync';
  }

  if (raw === '/') {
    return '';
  }

  return raw.endsWith('/') ? raw.slice(0, -1) : raw;
}

function apiUrl(path) {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${CONFIG.API_BASE}${normalizedPath}`;
}

// ─── CONFIGURATION ───────────────────────────────────────────
const CONFIG = {
  STORE_ENABLED: parseBoolean(RUNTIME.STORE_ENABLED, false),
  STORE_LOCK_MESSAGE: String(
    RUNTIME.STORE_LOCK_MESSAGE ??
    'Store is temporarily unavailable while payment gateway onboarding is in progress.'
  ),
  SERVER_IP: 'play.chiselcraft.net',
  MAX_LIVES: 15,
  DEFAULT_LIVES: 10,
  RAZORPAY_KEY: String(RUNTIME.RAZORPAY_KEY ?? '').trim(),
  AVATAR_URL: 'https://minotar.net/avatar/',
  API_BASE: normalizeApiBase(RUNTIME.API_BASE_URL || '/sync'),
  API_PLAYER_ENDPOINT: '/store/player',
  API_PURCHASE_ENDPOINT: '/store/purchase',
  API_JOB_STATUS_ENDPOINT: '/job/status',
  PURCHASE_SECRET: String(RUNTIME.STORE_PURCHASE_SECRET ?? ''),
  PURCHASE_SECRET_HEADER: String(RUNTIME.STORE_PURCHASE_SECRET_HEADER ?? 'X-Chisel-Store-Secret'),
  SYNC_INTERVAL_MS: Number(RUNTIME.STORE_SYNC_INTERVAL_MS ?? 15_000),
  PURCHASE_STATUS_POLL_MS: Number(RUNTIME.STORE_PURCHASE_POLL_MS ?? 2_000),
  PURCHASE_STATUS_TIMEOUT_MS: Number(RUNTIME.STORE_PURCHASE_TIMEOUT_MS ?? 45_000),
};

// ─── STATE ───────────────────────────────────────────────────
const State = {
  username: null,
  uuid: null,
  lives: CONFIG.DEFAULT_LIVES,
  pendingPurchase: null,
  syncTimer: null,
};

// ─── INIT ────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  initNavbar();
  if (!CONFIG.STORE_ENABLED) {
    applyStoreLockdown();
    return;
  }
  void checkExistingSession();
});

function applyStoreLockdown() {
  stopPlayerSync();

  document.getElementById('login-section')?.classList.add('hidden');
  document.getElementById('store-content')?.classList.add('hidden');

  const main = document.querySelector('main');
  if (!main || document.getElementById('store-disabled-notice')) {
    return;
  }

  const section = document.createElement('section');
  section.id = 'store-disabled-notice';
  section.className = 'py-14';

  const card = document.createElement('div');
  card.className = 'max-w-2xl mx-auto rounded-xl border border-gold/40 bg-slate/60 p-8 text-center';

  const badge = document.createElement('div');
  badge.className = 'inline-block font-heading text-xs tracking-[0.35em] uppercase text-gold/80 mb-3';
  badge.textContent = 'Store Offline';

  const title = document.createElement('h2');
  title.className = 'font-display text-2xl text-white mb-3';
  title.textContent = 'Store Temporarily Closed';

  const text = document.createElement('p');
  text.className = 'font-body text-mist/70 italic';
  text.textContent = CONFIG.STORE_LOCK_MESSAGE;

  card.appendChild(badge);
  card.appendChild(title);
  card.appendChild(text);
  section.appendChild(card);

  const firstElement = main.firstElementChild;
  if (firstElement) {
    main.insertBefore(section, firstElement);
  } else {
    main.appendChild(section);
  }
}

function ensureStoreEnabledOrNotify() {
  if (CONFIG.STORE_ENABLED) {
    return true;
  }

  showToast('Store is currently offline until payment gateway onboarding is complete.', 'toast-error');
  return false;
}

function initNavbar() {
  window.addEventListener('scroll', () => {
    const nav = document.getElementById('navbar');
    if (!nav) return;
    nav.classList.toggle('scrolled', window.scrollY > 50);
  });
}

async function checkExistingSession() {
  const savedUsername = sessionStorage.getItem('chiselcraft_username');
  if (!savedUsername) {
    return;
  }

  try {
    const profile = await fetchPlayerProfile(savedUsername);
    applyPlayerProfile(profile);
    showStore();
  } catch (err) {
    clearSessionState();
    showLoginError('Session expired. Please log in again.');
  }
}

// ─── MOBILE MENU ─────────────────────────────────────────────
function toggleMenu() {
  document.getElementById('mobile-menu')?.classList.toggle('hidden');
}

// ─── COPY IP ─────────────────────────────────────────────────
function copyIP() {
  navigator.clipboard.writeText(CONFIG.SERVER_IP).then(() => {
    showToast('✓ ' + CONFIG.SERVER_IP + ' copied!', 'toast-info');
  }).catch(() => {
    const el = document.createElement('textarea');
    el.value = CONFIG.SERVER_IP;
    document.body.appendChild(el);
    el.select();
    document.execCommand('copy');
    document.body.removeChild(el);
    showToast('✓ IP Copied!', 'toast-info');
  });
}

// ─── LOGIN ───────────────────────────────────────────────────
async function attemptLogin() {
  if (!ensureStoreEnabledOrNotify()) {
    return;
  }

  const input = document.getElementById('username-input');
  const errorEl = document.getElementById('login-error');
  const btnText = document.getElementById('login-btn-text');
  const username = String(input?.value ?? '').trim();

  if (!isUsernameValid(username)) {
    return;
  }

  errorEl?.classList.add('hidden');
  if (btnText) {
    btnText.textContent = 'Checking account...';
  }

  try {
    const profile = await fetchPlayerProfile(username);
    applyPlayerProfile(profile);
    showStore();
  } catch (err) {
    const code = String(err?.code ?? '');
    if (code === 'PLAYER_NOT_FOUND') {
      showLoginError('This username is not in the server database. Join the server once, then try again.');
    } else if (code === 'INVALID_USERNAME') {
      showLoginError('Invalid username format.');
    } else {
      showLoginError('Could not reach store sync API. Please try again in a moment.');
    }
  } finally {
    if (btnText) {
      btnText.textContent = 'Access Store →';
    }
  }
}

function isUsernameValid(username) {
  if (!username) {
    showLoginError('Please enter your Minecraft username.');
    return false;
  }

  if (username.length < 3) {
    showLoginError('Username must be at least 3 characters.');
    return false;
  }

  if (username.length > 16) {
    showLoginError('Username cannot exceed 16 characters.');
    return false;
  }

  if (!/^[a-zA-Z0-9_]+$/.test(username)) {
    showLoginError('Only letters, numbers, and underscores allowed.');
    return false;
  }

  return true;
}

function showLoginError(msg) {
  const el = document.getElementById('login-error');
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('hidden');
}

function applyPlayerProfile(profile) {
  State.username = profile.username;
  State.uuid = profile.uuid;
  State.lives = Number(profile.lives ?? CONFIG.DEFAULT_LIVES);

  sessionStorage.setItem('chiselcraft_username', State.username);
  sessionStorage.setItem('chiselcraft_uuid', State.uuid ?? '');
}

function clearSessionState() {
  State.username = null;
  State.uuid = null;
  State.lives = CONFIG.DEFAULT_LIVES;
  stopPlayerSync();
  sessionStorage.removeItem('chiselcraft_username');
  sessionStorage.removeItem('chiselcraft_uuid');
}

function logout() {
  clearSessionState();

  document.getElementById('store-content')?.classList.add('hidden');
  document.getElementById('login-section')?.classList.remove('hidden');

  const input = document.getElementById('username-input');
  if (input) {
    input.value = '';
  }
}

// ─── API: PLAYER PROFILE ─────────────────────────────────────
async function fetchPlayerProfile(username) {
  if (!username || !/^[a-zA-Z0-9_]{3,16}$/.test(username)) {
    const invalid = new Error('Invalid username');
    invalid.code = 'INVALID_USERNAME';
    throw invalid;
  }

  const endpoint = `${apiUrl(CONFIG.API_PLAYER_ENDPOINT)}?username=${encodeURIComponent(username)}`;
  const response = await fetch(endpoint, {
    method: 'GET',
    headers: { 'Accept': 'application/json' },
    cache: 'no-cache',
  });

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (response.status === 404) {
    const notFound = new Error('Player not found');
    notFound.code = 'PLAYER_NOT_FOUND';
    throw notFound;
  }

  if (!response.ok || !payload?.ok || !payload?.player) {
    const generic = new Error(payload?.message || `HTTP ${response.status}`);
    generic.code = 'API_ERROR';
    throw generic;
  }

  return {
    uuid: String(payload.player.uuid ?? ''),
    username: String(payload.player.username ?? username),
    lives: Number(payload.player.lives ?? CONFIG.DEFAULT_LIVES),
    maxLives: Number(payload.player.maxLives ?? CONFIG.MAX_LIVES),
    rank: String(payload.player.rank ?? 'none'),
  };
}

async function refreshPlayerData(silent = false) {
  if (!State.username) {
    return;
  }

  try {
    const profile = await fetchPlayerProfile(State.username);
    const previousLives = State.lives;

    applyPlayerProfile(profile);

    if (previousLives !== State.lives) {
      renderLivesUI();
      updateProductAvailability();
      updateRevivalState();
    }
  } catch (err) {
    const code = String(err?.code ?? '');

    if (code === 'PLAYER_NOT_FOUND') {
      logout();
      showLoginError('This player is no longer available in the server database.');
      return;
    }

    if (!silent) {
      showToast('Sync error: could not refresh live player data.', 'toast-error');
    }
  }
}

function startPlayerSync() {
  stopPlayerSync();
  if (!State.username) {
    return;
  }

  State.syncTimer = window.setInterval(() => {
    void refreshPlayerData(true);
  }, Math.max(CONFIG.SYNC_INTERVAL_MS, 5_000));
}

function stopPlayerSync() {
  if (State.syncTimer !== null) {
    clearInterval(State.syncTimer);
    State.syncTimer = null;
  }
}

// ─── SHOW STORE ──────────────────────────────────────────────
function showStore() {
  document.getElementById('login-section')?.classList.add('hidden');
  const storeContent = document.getElementById('store-content');
  storeContent?.classList.remove('hidden');

  renderPlayerProfile();
  renderLivesUI();
  updateProductAvailability();
  updateRevivalState();

  startPlayerSync();
  void refreshPlayerData(true);
}

// ─── RENDER PROFILE ──────────────────────────────────────────
function renderPlayerProfile() {
  if (!State.username) return;

  const avatarUrl = CONFIG.AVATAR_URL + encodeURIComponent(State.username);

  const bannerAvatar = document.getElementById('player-avatar');
  const bannerName = document.getElementById('player-name-display');
  if (bannerAvatar) bannerAvatar.src = avatarUrl;
  if (bannerName) bannerName.textContent = State.username;

  const statsAvatar = document.getElementById('stats-avatar');
  const statsName = document.getElementById('stats-name');
  if (statsAvatar) statsAvatar.src = avatarUrl;
  if (statsName) statsName.textContent = State.username;

  const modalPlayerName = document.getElementById('modal-player-name');
  if (modalPlayerName) modalPlayerName.textContent = State.username;
}

// ─── RENDER LIVES UI ─────────────────────────────────────────
function renderLivesUI() {
  const lives = Number(State.lives ?? CONFIG.DEFAULT_LIVES);
  const max = CONFIG.MAX_LIVES;
  const ratio = max <= 0 ? 0 : lives / max;

  const livesCount = document.getElementById('lives-count');
  if (livesCount) livesCount.textContent = String(lives);

  const bar = document.getElementById('lives-bar-fill');
  if (bar) {
    bar.style.width = `${Math.max(0, Math.min(100, ratio * 100))}%`;
    bar.classList.remove('warning', 'critical');

    if (lives === 0) {
      bar.classList.add('critical');
      bar.style.width = '0%';
    } else if (lives <= 3) {
      bar.classList.add('critical');
    } else if (lives <= 5) {
      bar.classList.add('warning');
    }
  }

  const heartGrid = document.getElementById('heart-grid');
  if (heartGrid) {
    heartGrid.innerHTML = '';
    for (let i = 0; i < max; i++) {
      const heart = document.createElement('span');
      heart.className = 'heart' + (i >= lives ? ' empty' : '');
      heart.textContent = i < lives ? '❤️' : '🖤';
      heartGrid.appendChild(heart);
    }
  }

  const badge = document.getElementById('status-badge');
  const statusText = document.getElementById('status-text');
  const warningMsg = document.getElementById('lives-warning');
  const eliminatedMsg = document.getElementById('eliminated-msg');

  if (lives === 0) {
    badge?.classList.replace('status-badge-alive', 'status-badge-eliminated');
    badge?.classList.remove('status-badge-warning');
    if (badge) badge.textContent = 'Eliminated';
    if (statusText) {
      statusText.textContent = 'Eliminated';
      statusText.className = 'text-red-400';
    }
    warningMsg?.classList.add('hidden');
    eliminatedMsg?.classList.remove('hidden');
  } else if (lives <= 3) {
    badge?.classList.remove('status-badge-alive', 'status-badge-eliminated');
    badge?.classList.add('status-badge-warning');
    if (badge) badge.textContent = '⚠ Warning';
    if (statusText) {
      statusText.textContent = 'Warning';
      statusText.className = 'text-yellow-400';
    }
    warningMsg?.classList.remove('hidden');
    eliminatedMsg?.classList.add('hidden');
  } else {
    badge?.classList.remove('status-badge-eliminated', 'status-badge-warning');
    badge?.classList.add('status-badge-alive');
    if (badge) badge.textContent = 'Alive';
    if (statusText) {
      statusText.textContent = 'Alive';
      statusText.className = 'text-emerald-400';
    }
    warningMsg?.classList.add('hidden');
    eliminatedMsg?.classList.add('hidden');
  }
}

// ─── PRODUCT AVAILABILITY ────────────────────────────────────
function updateProductAvailability() {
  const lives = Number(State.lives ?? CONFIG.DEFAULT_LIVES);
  const max = CONFIG.MAX_LIVES;
  const remaining = max - lives;
  const maxMsg = document.getElementById('max-lives-msg');

  if (lives >= max) {
    maxMsg?.classList.remove('hidden');
  } else {
    maxMsg?.classList.add('hidden');
  }

  const eliminated = lives === 0;
  const lifePacks = [
    { id: 'card-1life', lives: 1 },
    { id: 'card-5lives', lives: 5 },
    { id: 'card-10lives', lives: 10 },
  ];

  lifePacks.forEach(pack => {
    const card = document.getElementById(pack.id);
    if (!card) return;

    const btn = card.querySelector('.product-btn');
    const unavailText = card.querySelector('.product-unavail');
    const canBuy = !eliminated && remaining >= pack.lives;

    if (!canBuy) {
      card.classList.add('unavailable');
      if (btn) btn.classList.add('hidden');
      if (unavailText) unavailText.classList.remove('hidden');
    } else {
      card.classList.remove('unavailable');
      if (btn) btn.classList.remove('hidden');
      if (unavailText) unavailText.classList.add('hidden');
    }
  });
}

function updateRevivalState() {
  const revivalCard = document.getElementById('card-revival');
  if (!revivalCard) return;

  if (State.lives === 0) {
    revivalCard.classList.add('highlighted');
  } else {
    revivalCard.classList.remove('highlighted');
  }
}

// ─── PURCHASE FLOW ───────────────────────────────────────────
function handleBuy(btn) {
  if (!ensureStoreEnabledOrNotify()) {
    return;
  }

  const card = btn.closest('[data-product]');
  if (!card) return;
  if (card.classList.contains('unavailable')) return;

  const product = String(card.dataset.product || '').trim();
  const lives = parseInt(card.dataset.lives || '0', 10);
  const price = parseInt(card.dataset.price || '0', 10);
  const displayPrice = String(card.dataset.displayPrice || '$0.00');
  const label = String(card.dataset.label || 'Store Item');

  if (product.startsWith('rank_') === false && product !== 'revival') {
    const newTotal = Number(State.lives) + lives;
    if (newTotal > CONFIG.MAX_LIVES) {
      showToast('⚠ Purchase would exceed maximum lives (15).', 'toast-error');
      return;
    }
  }

  State.pendingPurchase = { product, lives, price, displayPrice, label };
  openConfirmModal({ product, lives, price, displayPrice, label });
}

function openConfirmModal({ product, displayPrice, label }) {
  const modal = document.getElementById('confirm-modal');
  if (!modal) return;

  const icons = {
    '1_life': '❤️',
    '5_lives': '💛',
    '10_lives': '💜',
    'revival': '💀',
    'rank_gold': '👑',
    'rank_diamond': '💎',
    'rank_netherite': '🔱',
  };

  const descs = {
    '1_life': 'Add 1 life to your character.',
    '5_lives': 'Add 5 lives to your character.',
    '10_lives': 'Add 10 lives to your character.',
    'revival': 'Revive your character with 5 lives.',
    'rank_gold': 'Unlock Gold rank perks permanently.',
    'rank_diamond': 'Unlock Diamond rank perks permanently.',
    'rank_netherite': 'Unlock Netherite rank perks permanently.',
  };

  document.getElementById('modal-icon').textContent = icons[product] || '🛒';
  document.getElementById('modal-title').textContent = 'Confirm Purchase';
  document.getElementById('modal-product-name').textContent = label;
  document.getElementById('modal-player-name').textContent = State.username || 'Unknown';
  document.getElementById('modal-price').textContent = displayPrice;
  document.getElementById('modal-desc').textContent = descs[product] || 'Complete your purchase.';

  modal.classList.remove('hidden');
}

function closeModal() {
  document.getElementById('confirm-modal')?.classList.add('hidden');
  State.pendingPurchase = null;
}

function closeSuccessModal() {
  document.getElementById('success-modal')?.classList.add('hidden');
}

function proceedToPayment() {
  if (!ensureStoreEnabledOrNotify()) {
    return;
  }

  const purchase = State.pendingPurchase;
  if (!purchase || !State.username) {
    return;
  }

  closeModal();

  if (!CONFIG.RAZORPAY_KEY) {
    showToast('Payment key is not configured yet. Contact server staff.', 'toast-error');
    return;
  }

  if (typeof Razorpay === 'undefined') {
    showToast('⚠ Payment system unavailable right now.', 'toast-error');
    return;
  }

  const options = {
    key: CONFIG.RAZORPAY_KEY,
    amount: purchase.price,
    currency: 'INR',
    name: 'Chiselcraft Civilization SMP',
    description: purchase.label,
    image: CONFIG.AVATAR_URL + encodeURIComponent(State.username),
    prefill: {
      name: State.username,
    },
    notes: {
      username: State.username,
      product: purchase.product,
      uuid: State.uuid || '',
    },
    theme: {
      color: '#9b59f5',
    },
    handler(response) {
      void onPaymentSuccess(response, purchase);
    },
    modal: {
      ondismiss() {
        showToast('Payment cancelled.', 'toast-error');
      },
    },
  };

  try {
    const rzp = new Razorpay(options);
    rzp.open();
    rzp.on('payment.failed', (response) => {
      const reason = response?.error?.description || 'Unknown error';
      showToast('Payment failed: ' + reason, 'toast-error');
    });
  } catch (err) {
    showToast('⚠ Could not open payment window.', 'toast-error');
  }
}

async function onPaymentSuccess(razorpayResponse, purchase) {
  const payload = {
    username: State.username,
    uuid: State.uuid,
    product: purchase.product,
    amount: purchase.price,
    payment_id: razorpayResponse?.razorpay_payment_id || '',
  };

  try {
    const queued = await callPurchaseAPI(payload);
    const result = await waitForPurchaseCompletion(queued, purchase);

    await refreshPlayerData(true);
    renderLivesUI();
    updateProductAvailability();
    updateRevivalState();

    const successMessage = String(result?.message || buildSuccessMessage(purchase));
    showSuccessModal(successMessage);
  } catch (err) {
    const errorText = String(err?.message || 'Could not apply purchase in-game.');
    showToast(errorText, 'toast-error');
  }
}

function buildSuccessMessage(purchase) {
  if (purchase.product === 'revival') {
    return `Revival submitted for ${State.username}. Your account will be restored shortly.`;
  }
  if (purchase.product.startsWith('rank_')) {
    return `${purchase.label} purchase accepted. Your rank will update in-game shortly.`;
  }
  return `${purchase.label} purchase accepted. Your lives are syncing from the server now.`;
}

async function waitForPurchaseCompletion(queueResult, purchase) {
  const jobId = Number(queueResult?.jobId ?? 0);
  if (!Number.isFinite(jobId) || jobId <= 0) {
    return queueResult;
  }

  const deadline = Date.now() + Math.max(CONFIG.PURCHASE_STATUS_TIMEOUT_MS, 10_000);
  const pollEvery = Math.max(CONFIG.PURCHASE_STATUS_POLL_MS, 1_000);

  while (Date.now() < deadline) {
    const status = await fetchPurchaseJobStatus(jobId);
    const normalized = String(status?.job?.status || '').toLowerCase();

    if (normalized === 'processed') {
      return {
        ok: true,
        message: buildSuccessMessage(purchase),
      };
    }

    if (normalized === 'failed') {
      const reason = String(status?.job?.errorMessage || 'Purchase processing failed.');
      throw new Error(reason);
    }

    await sleep(pollEvery);
  }

  return {
    ok: true,
    message: 'Payment received. Purchase is queued and should apply in-game shortly.',
  };
}

async function fetchPurchaseJobStatus(jobId) {
  const endpoint = `${apiUrl(CONFIG.API_JOB_STATUS_ENDPOINT)}?id=${encodeURIComponent(String(jobId))}`;
  const response = await fetch(endpoint, {
    method: 'GET',
    headers: { 'Accept': 'application/json' },
    cache: 'no-cache',
  });

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok || !data?.ok) {
    throw new Error(data?.message || `Job status API returned HTTP ${response.status}`);
  }

  return data;
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function callPurchaseAPI(payload) {
  const headers = {
    'Content-Type': 'application/json',
    'Accept': 'application/json',
  };

  if (CONFIG.PURCHASE_SECRET) {
    headers[CONFIG.PURCHASE_SECRET_HEADER] = CONFIG.PURCHASE_SECRET;
  }

  const response = await fetch(apiUrl(CONFIG.API_PURCHASE_ENDPOINT), {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok || !data?.ok) {
    throw new Error(data?.message || `Purchase API returned HTTP ${response.status}`);
  }

  return data;
}

function showSuccessModal(message) {
  const msg = document.getElementById('success-msg');
  if (msg) {
    msg.textContent = message;
  }
  document.getElementById('success-modal')?.classList.remove('hidden');
}

// ─── TOAST ───────────────────────────────────────────────────
function showToast(message, type = '') {
  const toast = document.getElementById('toast');
  if (!toast) return;

  toast.textContent = message;
  toast.className = 'toast fixed bottom-8 left-1/2 z-[300] font-heading text-xs tracking-widest uppercase px-6 py-3 rounded transition-all duration-300';
  if (type) toast.classList.add(type);
  toast.classList.add('show');

  clearTimeout(toast._timeout);
  toast._timeout = setTimeout(() => {
    toast.classList.remove('show');
  }, 3000);
}

// ─── GLOBALS ─────────────────────────────────────────────────
window.attemptLogin = attemptLogin;
window.logout = logout;
window.handleBuy = handleBuy;
window.closeModal = closeModal;
window.closeSuccessModal = closeSuccessModal;
window.proceedToPayment = proceedToPayment;
window.toggleMenu = toggleMenu;
window.copyIP = copyIP;

window.ChiselStore = {
  async refreshNow() {
    await refreshPlayerData(false);
    renderLivesUI();
    updateProductAvailability();
    updateRevivalState();
  },
  getState() {
    return { ...State };
  },
};
