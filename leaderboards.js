/* ============================================================
  CHISELCRAFT CIVILIZATION SMP — leaderboards.js
  Live leaderboard engine backed by Website Sync API
  ============================================================ */

'use strict';

const RUNTIME = window.CHISEL_API_CONFIG ?? {};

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

const API_BASE = normalizeApiBase(RUNTIME.API_BASE_URL || '/sync');

// ─── CONFIGURATION ───────────────────────────────────────────
const CONFIG = {
  SERVER_IP: 'play.chiselcraft.net',
  AVATAR_BASE: 'https://minotar.net/avatar/',
  TOP_COUNT: 10,
  REFRESH_INTERVAL_MS: Number(RUNTIME.LEADERBOARD_REFRESH_MS ?? 30_000),

  API_PLAYERS:   `${API_BASE}/leaderboard/players`,
  API_KINGDOMS:  `${API_BASE}/leaderboard/kingdoms`,
};

// Kingdom emblems (cycled by rank)
const KINGDOM_EMBLEMS = ['⚔️','🏰','👑','🛡️','🔱','⚡','🗺️','🏹','🔥','🌙'];

// ─── STATE ───────────────────────────────────────────────────
const State = {
  activeTab: 'players',
  playerData: [],
  kingdomData: [],
  refreshTimer: null,
  isLoading: false,
};

// ─── INIT ─────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  initNavbar();
  initParticles();
  loadPlayerLeaderboard();
  loadKingdomLeaderboard();
  startAutoRefresh();
});

function initNavbar() {
  window.addEventListener('scroll', () => {
    const nav = document.getElementById('navbar');
    if (nav) nav.classList.toggle('scrolled', window.scrollY > 50);
  });
}

// ─── TAB SWITCHING ────────────────────────────────────────────
function switchTab(tab) {
  State.activeTab = tab;

  // Update tab button styles
  document.getElementById('tab-players').classList.toggle('lb-tab-active', tab === 'players');
  document.getElementById('tab-kingdoms').classList.toggle('lb-tab-active', tab === 'kingdoms');

  // Show/hide panels
  document.getElementById('panel-players').classList.toggle('hidden', tab !== 'players');
  document.getElementById('panel-kingdoms').classList.toggle('hidden', tab !== 'kingdoms');

  // Re-render podium for the active tab
  renderPodium(tab === 'players' ? State.playerData : State.kingdomData, tab);
}

// ─── LOAD PLAYER LEADERBOARD ─────────────────────────────────
/**
 * Fetches player leaderboard data from Website Sync API.
 * Expected response format:
 *   [{ "name": "PlayerName", "bounty": 9000, "skinUrl": "https://textures.minecraft.net/..." }, ...]
 */
async function loadPlayerLeaderboard() {
  showLoadingRows('players');

  try {
    const res = await fetch(CONFIG.API_PLAYERS, {
      headers: { 'Accept': 'application/json' },
      cache: 'no-cache',
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();

    // Validate and cap at TOP_COUNT
    State.playerData = sanitizeLeaderboardData(data).slice(0, CONFIG.TOP_COUNT);
    renderPlayerRows(State.playerData);

    if (State.activeTab === 'players') {
      renderPodium(State.playerData, 'players');
    }
    updateLastRefreshed();

  } catch (err) {
    console.warn('[Chiselcraft Leaderboards] Player API error:', err.message);
    State.playerData = [];
    renderPlayerRows([]);
  }
}

// ─── LOAD KINGDOM LEADERBOARD ─────────────────────────────────
/**
 * Fetches kingdom leaderboard data from Website Sync API.
 * Expected response format:
 *   [{ "name": "Kingdom Name", "bounty": 42000 }, ...]
 */
async function loadKingdomLeaderboard() {
  showLoadingRows('kingdoms');

  try {
    const res = await fetch(CONFIG.API_KINGDOMS, {
      headers: { 'Accept': 'application/json' },
      cache: 'no-cache',
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();

    State.kingdomData = sanitizeLeaderboardData(data).slice(0, CONFIG.TOP_COUNT);
    renderKingdomRows(State.kingdomData);

    if (State.activeTab === 'kingdoms') {
      renderPodium(State.kingdomData, 'kingdoms');
    }
    updateLastRefreshed();

  } catch (err) {
    console.warn('[Chiselcraft Leaderboards] Kingdom API error:', err.message);
    State.kingdomData = [];
    renderKingdomRows([]);
  }
}

// ─── RENDER: SKELETON LOADING ROWS ───────────────────────────
function showLoadingRows(type) {
  const tbody = document.getElementById(type === 'players' ? 'players-tbody' : 'kingdoms-tbody');
  if (!tbody) return;

  let html = '';
  for (let i = 1; i <= CONFIG.TOP_COUNT; i++) {
    const rowClass = getRankRowClass(i);
    if (type === 'players') {
      html += `
        <div class="lb-row lb-row-players ${rowClass}">
          <div>${renderRankBadge(i)}</div>
          <div class="player-cell">
            <div class="player-head-skeleton"></div>
            <div class="player-name-loading"></div>
          </div>
          <div class="bounty-cell"><div class="bounty-loading"></div></div>
        </div>`;
    } else {
      html += `
        <div class="lb-row lb-row-kingdoms ${rowClass}">
          <div>${renderRankBadge(i)}</div>
          <div class="kingdom-cell">
            <div class="kingdom-emblem" style="opacity:0.3">${KINGDOM_EMBLEMS[i-1] || '🏰'}</div>
            <div class="player-name-loading"></div>
          </div>
          <div class="bounty-cell"><div class="bounty-loading"></div></div>
        </div>`;
    }
  }
  tbody.innerHTML = html;
}

// ─── RENDER: PLAYER ROWS ─────────────────────────────────────
function renderPlayerRows(data) {
  const tbody = document.getElementById('players-tbody');
  const empty = document.getElementById('players-empty');
  if (!tbody) return;

  if (!data || data.length === 0) {
    tbody.innerHTML = '';
    empty?.classList.remove('hidden');
    return;
  }
  empty?.classList.add('hidden');

  const html = data.map((entry, index) => {
    const rank = index + 1;
    const rowClass = getRankRowClass(rank);
    const isLoading = !entry.bounty && entry.name === 'Loading...';
    const avatarUrl = isLoading ? '' : getAvatarUrl(entry);

    return `
      <div class="lb-row lb-row-players ${rowClass}">
        <div>${renderRankBadge(rank)}</div>
        <div class="player-cell">
          ${isLoading
            ? `<div class="player-head-skeleton"></div><div class="player-name-loading"></div>`
            : `<img
                  class="player-head"
                  src="${avatarUrl}"
                  alt="${esc(entry.name)}"
                  loading="lazy"
                  onerror="this.style.opacity='0.3'"
                />
               <span class="player-name">${esc(entry.name)}</span>`
          }
        </div>
        <div class="bounty-cell">
          ${isLoading
            ? `<div class="bounty-loading"></div>`
            : renderBounty(entry.bounty)
          }
        </div>
      </div>`;
  }).join('');

  tbody.innerHTML = html;
}

// ─── RENDER: KINGDOM ROWS ────────────────────────────────────
function renderKingdomRows(data) {
  const tbody = document.getElementById('kingdoms-tbody');
  const empty = document.getElementById('kingdoms-empty');
  if (!tbody) return;

  if (!data || data.length === 0) {
    tbody.innerHTML = '';
    empty?.classList.remove('hidden');
    return;
  }
  empty?.classList.add('hidden');

  const html = data.map((entry, index) => {
    const rank = index + 1;
    const rowClass = getRankRowClass(rank);
    const isLoading = !entry.bounty && entry.name === 'Loading...';
    const emblem = KINGDOM_EMBLEMS[(rank - 1) % KINGDOM_EMBLEMS.length];

    return `
      <div class="lb-row lb-row-kingdoms ${rowClass}">
        <div>${renderRankBadge(rank)}</div>
        <div class="kingdom-cell">
          ${isLoading
            ? `<div class="kingdom-emblem" style="opacity:0.25">${emblem}</div><div class="player-name-loading"></div>`
            : `<div class="kingdom-emblem">${emblem}</div>
               <span class="kingdom-name">${esc(entry.name)}</span>`
          }
        </div>
        <div class="bounty-cell">
          ${isLoading
            ? `<div class="bounty-loading"></div>`
            : renderBounty(entry.bounty)
          }
        </div>
      </div>`;
  }).join('');

  tbody.innerHTML = html;
}

// ─── RENDER: PODIUM (top 3) ───────────────────────────────────
function renderPodium(data, type) {
  const wrap = document.getElementById('podium-section');
  if (!wrap) return;

  // Need at least 3 valid entries for podium
  const valid = data.filter(e => e.name !== 'Loading...' && e.bounty !== null);
  if (valid.length < 3) {
    wrap.innerHTML = '';
    return;
  }

  const top3 = valid.slice(0, 3);

  // Medals
  const medals = ['🥇', '🥈', '🥉'];
  const glows  = ['podium-glow-1', 'podium-glow-2', 'podium-glow-3'];
  const cards  = ['podium-card-1', 'podium-card-2', 'podium-card-3'];
  // Display order: 2nd, 1st, 3rd
  const order  = [1, 0, 2];

  let html = '';
  order.forEach(i => {
    const entry = top3[i];
    const rank  = i + 1;
    const delay = i * 0.12;

    if (type === 'players') {
      const avatarUrl = getAvatarUrl(entry);
      html += `
        <div class="podium-card ${cards[i]}" style="animation-delay:${delay}s">
          <div class="podium-glow ${glows[i]}"></div>
          <div class="podium-medal" style="animation-delay:${delay + 0.3}s">${medals[i]}</div>
          <img class="podium-avatar" src="${avatarUrl}" alt="${esc(entry.name)}"
               loading="lazy" onerror="this.style.opacity='0.3'"/>
          <div class="podium-name">${esc(entry.name)}</div>
          <div class="podium-bounty">${formatBounty(entry.bounty)}</div>
        </div>`;
    } else {
      const emblem = KINGDOM_EMBLEMS[i];
      html += `
        <div class="podium-card ${cards[i]}" style="animation-delay:${delay}s">
          <div class="podium-glow ${glows[i]}"></div>
          <div class="podium-medal" style="animation-delay:${delay + 0.3}s">${medals[i]}</div>
          <div class="podium-kingdom-icon">${emblem}</div>
          <div class="podium-name">${esc(entry.name)}</div>
          <div class="podium-bounty">${formatBounty(entry.bounty)}</div>
        </div>`;
    }
  });

  wrap.innerHTML = html;
}

// ─── HELPERS ─────────────────────────────────────────────────

function getRankRowClass(rank) {
  if (rank === 1) return 'lb-row-rank1';
  if (rank === 2) return 'lb-row-rank2';
  if (rank === 3) return 'lb-row-rank3';
  return '';
}

function renderRankBadge(rank) {
  const cls = rank <= 3 ? `rank-badge-${rank}` : 'rank-badge-other';
  return `<div class="rank-badge ${cls}">${rank}</div>`;
}

function renderBounty(value) {
  if (value === null || value === undefined) {
    return `<span class="bounty-dash">—</span>`;
  }
  return `
    <div class="bounty-cell">
      <span class="bounty-icon">⚡</span>
      <span class="bounty-value">${formatBounty(value)}</span>
    </div>`;
}

function formatBounty(value) {
  if (!value && value !== 0) return '—';
  if (value >= 1_000_000) return (value / 1_000_000).toFixed(1) + 'M';
  if (value >= 1_000)     return value.toLocaleString();
  return String(value);
}

function sanitizeLeaderboardData(data) {
  if (!Array.isArray(data)) return [];
  return data.map(item => ({
    name:   String(item.name   ?? item.username ?? item.kingdom ?? 'Unknown'),
    bounty: typeof item.bounty === 'number' ? item.bounty : null,
    skinUrl: normalizeSkinUrl(item.skinUrl ?? item.skin_url ?? item.skin ?? null),
  }));
}

function getAvatarUrl(entry) {
  const directSkin = normalizeSkinUrl(entry?.skinUrl);
  if (directSkin) {
    return directSkin;
  }

  return `${CONFIG.AVATAR_BASE}${encodeURIComponent(entry.name)}`;
}

function normalizeSkinUrl(rawUrl) {
  if (!rawUrl) return null;
  const value = String(rawUrl).trim();
  if (!value) return null;

  if (value.startsWith('https://') || value.startsWith('http://')) {
    return value;
  }

  return null;
}

function updateLastRefreshed() {
  const el = document.getElementById('last-updated');
  if (!el) return;
  const now = new Date();
  const time = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  el.textContent = `Last updated: ${time}`;
}

function esc(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// ─── AUTO REFRESH ─────────────────────────────────────────────
function startAutoRefresh() {
  clearInterval(State.refreshTimer);
  State.refreshTimer = setInterval(refreshAll, CONFIG.REFRESH_INTERVAL_MS);
}

async function refreshAll() {
  await Promise.all([
    loadPlayerLeaderboard(),
    loadKingdomLeaderboard(),
  ]);
}

// ─── PARTICLES ────────────────────────────────────────────────
function initParticles() {
  const canvas = document.getElementById('lb-particles');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  let particles = [];
  let W, H;

  const COLORS = ['rgba(212,160,23,', 'rgba(232,98,26,', 'rgba(91,156,246,', 'rgba(160,174,192,'];

  function resize() {
    W = canvas.width  = window.innerWidth;
    H = canvas.height = window.innerHeight;
  }

  function createParticle() {
    return {
      x: Math.random() * W,
      y: Math.random() * H,
      vx: (Math.random() - 0.5) * 0.25,
      vy: -Math.random() * 0.4 - 0.08,
      size:  Math.random() * 1.8 + 0.4,
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
      alpha: Math.random() * 0.5 + 0.1,
      life: 0,
      maxLife: Math.random() * 280 + 180,
    };
  }

  function init() {
    particles = [];
    const count = Math.min(Math.floor(W / 14), 80);
    for (let i = 0; i < count; i++) {
      const p = createParticle();
      p.life = Math.random() * p.maxLife;
      particles.push(p);
    }
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    particles.forEach((p, i) => {
      const ratio = p.life / p.maxLife;
      const fade  = ratio < 0.1 ? ratio * 10 * p.alpha
                  : ratio > 0.8 ? (1 - (ratio - 0.8) * 5) * p.alpha
                  : p.alpha;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fillStyle = p.color + fade + ')';
      ctx.fill();
      p.x += p.vx;
      p.y += p.vy;
      p.life++;
      if (p.life >= p.maxLife) { particles[i] = createParticle(); particles[i].y = H + 5; }
    });
    requestAnimationFrame(draw);
  }

  window.addEventListener('resize', () => { resize(); init(); });
  resize(); init(); draw();
}

// ─── NAVBAR / GLOBAL ─────────────────────────────────────────
function toggleMenu() {
  document.getElementById('mobile-menu')?.classList.toggle('hidden');
}

function copyIP() {
  navigator.clipboard.writeText(CONFIG.SERVER_IP).then(() => {
    showToast('✓ ' + CONFIG.SERVER_IP + ' copied!');
  }).catch(() => {
    const el = document.createElement('textarea');
    el.value = CONFIG.SERVER_IP;
    document.body.appendChild(el);
    el.select();
    document.execCommand('copy');
    document.body.removeChild(el);
    showToast('✓ IP Copied!');
  });
}

function showToast(message) {
  const toast = document.getElementById('toast');
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => toast.classList.remove('show'), 2500);
}

// ─── EXPOSE GLOBALS ───────────────────────────────────────────
window.switchTab              = switchTab;
window.loadPlayerLeaderboard  = loadPlayerLeaderboard;
window.loadKingdomLeaderboard = loadKingdomLeaderboard;
window.toggleMenu             = toggleMenu;
window.copyIP                 = copyIP;
