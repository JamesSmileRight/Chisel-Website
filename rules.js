/* ============================================================
   CHISELCRAFT CIVILIZATION SMP — rules.js
   Rules page: data, rendering, scroll-reveal, particles
   ============================================================ */

'use strict';

// ─── SERVER CONFIG ────────────────────────────────────────────
const SERVER_IP = 'play.chiselcraft.net';

// ─── RULES DATA ───────────────────────────────────────────────
/**
 * Each rule object:
 *  id         – anchor slug
 *  number     – display number
 *  icon       – emoji icon
 *  accent     – color key: violet | gold | ember | rune | green | red
 *  title      – card title
 *  body       – opening paragraph (optional)
 *  allowed    – array of allowed items (shown in green)
 *  prohibited – array of prohibited items (shown in red)
 *  neutral    – array of neutral bullet items
 *  infobox    – optional footnote / tip text
 *  full       – if true, card spans full width
 */
const RULES = [
  {
    id: 'respect',
    number: 'Rule 01',
    icon: '🤝',
    accent: 'violet',
    title: 'Respect Other Players',
    body: 'Treat all players with respect. Friendly rivalry and political drama are welcome parts of civilization gameplay.',
    prohibited: [
      'Harassment or hate speech of any kind',
      'Racism or discrimination',
      'Real-life insults targeting other players',
      'Targeted personal attacks outside of gameplay context',
    ],
    infobox: { text: 'Political drama, betrayal, and rivalries inside the game are all encouraged — just keep it in-game.', type: 'violet' },
  },
  {
    id: 'cheating',
    number: 'Rule 02',
    icon: '🚫',
    accent: 'red',
    title: 'No Cheating or Unfair Advantages',
    body: 'Keeping the playing field fair is essential for a civilization server. The following are strictly prohibited:',
    prohibited: [
      'Hacked clients of any kind',
      'X-ray texture packs or mods',
      'Auto-clickers or macros',
      'Combat hacks (kill-aura, reach, etc.)',
      'Duplication glitches',
      'Exploiting any server bug for gain',
    ],
    infobox: { text: '🐛 Found a bug? Report it to staff instead of abusing it. Bug reporters may be rewarded.', type: 'green' },
  },
  {
    id: 'griefing',
    number: 'Rule 03',
    icon: '⚔️',
    accent: 'ember',
    title: 'Griefing Rules',
    body: 'This is a civilization server — wars and conflicts are a core part of gameplay. However, not all destruction is permitted.',
    allowed: [
      'Raiding enemy kingdom territory during declared wars',
      'PvP combat during active declared conflicts',
      'Strategic sabotage during wars',
      'Capturing or destroying enemy structures in wartime',
    ],
    prohibited: [
      'Random griefing with no war declaration',
      'Destroying builds outside of active wars',
      'Spawn or public area griefing',
      'Harassment-driven griefing targeting specific players',
    ],
    full: true,
  },
  {
    id: 'war',
    number: 'Rule 04',
    icon: '🏹',
    accent: 'gold',
    title: 'War & Conflict',
    body: 'Wars are a feature of Chiselcraft — but they must be conducted with honour and fairness.',
    neutral: [
      'Declare war formally before attacking another kingdom',
      'Spawn and designated public areas are permanent safe zones',
      'Do not repeatedly target a player after they have been eliminated',
      'Keep wars strategic — avoid targeting players with no lives left',
      'War declarations must be visible to server staff',
    ],
    infobox: { text: 'Undeclared attacks on kingdoms will be treated as griefing and punished accordingly.', type: 'gold' },
  },
  {
    id: 'lives',
    number: 'Rule 05',
    icon: '❤️',
    accent: 'rune',
    title: 'Life System Rules',
    body: 'Chiselcraft runs a hardcore-style life system. Every death has consequences.',
    neutral: [
      'Every player starts with 10 lives',
      'Each death costs 1 life',
      'Reaching 0 lives results in server elimination',
      'Eliminated players may only return via a purchased Revival',
      'Maximum lives allowed is 15 — cannot be exceeded',
    ],
    infobox: { text: 'Extra lives and Revival are available in the Server Store. Revival restores 5 lives.', type: 'violet' },
  },
  {
    id: 'kingdoms',
    number: 'Rule 06',
    icon: '👑',
    accent: 'gold',
    title: 'Kingdom Rules',
    body: 'Kingdoms are the heart of Chiselcraft. Build them, lead them, and fight for them.',
    allowed: [
      'Forming diplomatic alliances between kingdoms',
      'Creating and negotiating treaties',
      'Declaring war on other kingdoms',
      'Betraying alliances (in-game political betrayal is valid gameplay)',
    ],
    prohibited: [
      'Real-life harassment of any kingdom member',
      'Doxxing or sharing personal information of players',
      'Forcing players to join or stay in kingdoms under threats',
    ],
  },
  {
    id: 'lagmachines',
    number: 'Rule 07',
    icon: '⚡',
    accent: 'red',
    title: 'No Lag Machines',
    body: 'Server performance affects everyone. Intentionally degrading it will result in immediate action.',
    prohibited: [
      'Lag machines of any design',
      'Redstone systems engineered to crash or slow the server',
      'Excessive unmanaged entity farms or mob spawners',
      'Intentional chunk-loading abuse',
    ],
    infobox: { text: 'Staff may remove any build found to be causing server lag, with or without prior warning.', type: 'red' },
  },
  {
    id: 'content',
    number: 'Rule 08',
    icon: '🎬',
    accent: 'violet',
    title: 'Content & Recording',
    body: 'Chiselcraft is a YouTuber Civilization SMP. By joining and playing on the server you agree to the following:',
    neutral: [
      'Your gameplay and in-game actions may appear in YouTube videos',
      'Your builds and creations may be recorded and featured',
      'Major server events, wars, and betrayals may be content',
      'Players may be highlighted or featured in episodes',
      'Joining the server constitutes consent to being recorded in-game',
    ],
    infobox: { text: 'All content remains in-game. Real-life information about players will never be published.', type: 'green' },
  },
  {
    id: 'staff',
    number: 'Rule 09',
    icon: '🛡️',
    accent: 'rune',
    title: 'Staff Decisions',
    body: 'The staff team works to keep Chiselcraft fair and enjoyable for everyone.',
    neutral: [
      'Staff decisions are final and must be respected',
      'Where a rule is ambiguous, staff will make a fair judgement call',
      'Do not aggressively argue with staff in public chats',
      'Appeal decisions respectfully through the Discord ticket system',
      'Impersonating staff members is a bannable offence',
    ],
  },
  {
    id: 'fun',
    number: 'Rule 10',
    icon: '🌟',
    accent: 'green',
    title: 'Have Fun',
    body: 'Above all else, Chiselcraft is a server about building civilizations, forging alliances, fighting wars, and creating unforgettable stories.',
    neutral: [
      'Play with sportsmanship and good faith',
      'Make the server a better place for others',
      'Engage with the story — your actions become history',
      'Create legends worth telling',
    ],
    infobox: { text: '"Play fair and enjoy the experience." — The Chiselcraft Team', type: 'violet' },
    full: true,
  },
];

// ─── INIT ──────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  initNavbar();
  buildQuickNav();
  buildRuleCards();
  initScrollReveal();
  initParticles();
});

// ─── NAVBAR ────────────────────────────────────────────────────
function initNavbar() {
  window.addEventListener('scroll', () => {
    const nav = document.getElementById('navbar');
    if (nav) nav.classList.toggle('scrolled', window.scrollY > 50);
  });
}

// ─── QUICK NAV ─────────────────────────────────────────────────
function buildQuickNav() {
  const container = document.getElementById('quicknav');
  if (!container) return;

  RULES.forEach(rule => {
    const pill = document.createElement('button');
    pill.className = 'quicknav-pill';
    pill.textContent = rule.title;
    pill.setAttribute('aria-label', `Jump to ${rule.title}`);
    pill.addEventListener('click', () => {
      const target = document.getElementById('rule-' + rule.id);
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
    container.appendChild(pill);
  });
}

// ─── BUILD RULE CARDS ──────────────────────────────────────────
function buildRuleCards() {
  const grid = document.getElementById('rules-grid');
  if (!grid) return;

  RULES.forEach((rule, index) => {
    const card = createRuleCard(rule, index);
    grid.appendChild(card);
  });
}

function createRuleCard(rule, index) {
  const card = document.createElement('div');
  card.className = 'rule-card' + (rule.full ? ' rule-card-full' : '');
  card.setAttribute('data-accent', rule.accent);
  card.setAttribute('id', 'rule-' + rule.id);
  card.style.animationDelay = (index * 0.07) + 's';

  card.innerHTML = `
    <div class="rule-card-glow"></div>
    <div class="rule-card-inner">

      <!-- Header -->
      <div class="rule-card-header">
        <div class="rule-icon-wrap rule-icon-${rule.accent}">
          ${rule.icon}
        </div>
        <div class="flex-1 min-w-0">
          <div class="rule-number rule-number-${rule.accent}">${rule.number}</div>
          <div class="rule-title">${esc(rule.title)}</div>
        </div>
      </div>

      <div class="rule-divider"></div>

      <!-- Body -->
      ${rule.body ? `<p class="rule-body">${esc(rule.body)}</p>` : ''}

      <!-- Allowed list -->
      ${rule.allowed ? buildList(rule.allowed, 'allowed') : ''}

      <!-- Prohibited list -->
      ${rule.prohibited ? buildList(rule.prohibited, 'prohibited') : ''}

      <!-- Neutral list -->
      ${rule.neutral ? buildList(rule.neutral, 'neutral') : ''}

      <!-- Infobox -->
      ${rule.infobox ? buildInfobox(rule.infobox) : ''}

    </div>`;

  return card;
}

function buildList(items, type) {
  if (!items || items.length === 0) return '';

  let label = '';
  let bulletClass = '';
  let bulletSymbol = '';

  if (type === 'allowed') {
    label = `<div class="rule-list-label rule-list-label-green">✓ Allowed</div>`;
    bulletClass = 'bullet-allowed';
    bulletSymbol = '✦';
  } else if (type === 'prohibited') {
    label = `<div class="rule-list-label rule-list-label-red">✕ Not Allowed</div>`;
    bulletClass = 'bullet-prohibited';
    bulletSymbol = '✕';
  } else {
    bulletClass = 'bullet-neutral';
    bulletSymbol = '◆';
  }

  const rows = items.map(item => `
    <div class="rule-list-item">
      <span class="${bulletClass}">${bulletSymbol}</span>
      <span>${esc(item)}</span>
    </div>`).join('');

  return `<div class="rule-list">${label}${rows}</div>`;
}

function buildInfobox({ text, type }) {
  return `<div class="rule-infobox rule-infobox-${type}">${esc(text)}</div>`;
}

// ─── SCROLL REVEAL ─────────────────────────────────────────────
function initScrollReveal() {
  // Rule cards
  const cardObs = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('visible');
        cardObs.unobserve(entry.target);
      }
    });
  }, { threshold: 0.1, rootMargin: '0px 0px -40px 0px' });

  document.querySelectorAll('.rule-card').forEach(el => cardObs.observe(el));

  // Generic reveal-up elements
  const revealObs = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('visible');
        revealObs.unobserve(entry.target);
      }
    });
  }, { threshold: 0.15 });

  document.querySelectorAll('.reveal-up').forEach(el => revealObs.observe(el));
}

// ─── PARTICLES ─────────────────────────────────────────────────
function initParticles() {
  const canvas = document.getElementById('rules-particles');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  let particles = [];
  let W, H;

  const COLORS = [
    'rgba(155,89,245,',
    'rgba(212,160,23,',
    'rgba(232,98,26,',
    'rgba(91,156,246,',
  ];

  function resize() {
    W = canvas.width  = window.innerWidth;
    H = canvas.height = window.innerHeight;
  }

  function createParticle() {
    return {
      x: Math.random() * W,
      y: Math.random() * H,
      vx: (Math.random() - 0.5) * 0.22,
      vy: -Math.random() * 0.38 - 0.06,
      size: Math.random() * 1.6 + 0.4,
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
      alpha: Math.random() * 0.45 + 0.08,
      life: 0,
      maxLife: Math.random() * 300 + 180,
    };
  }

  function init() {
    particles = [];
    const count = Math.min(Math.floor(W / 14), 75);
    for (let i = 0; i < count; i++) {
      const p = createParticle();
      p.life = Math.random() * p.maxLife;
      particles.push(p);
    }
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    particles.forEach((p, i) => {
      const r = p.life / p.maxLife;
      const a = r < 0.1 ? r * 10 * p.alpha
              : r > 0.8 ? (1 - (r - 0.8) * 5) * p.alpha
              : p.alpha;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fillStyle = p.color + a + ')';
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

// ─── GLOBAL HELPERS ────────────────────────────────────────────
function toggleMenu() {
  document.getElementById('mobile-menu')?.classList.toggle('hidden');
}

function copyIP() {
  navigator.clipboard.writeText(SERVER_IP).then(() => {
    showToast('✓ ' + SERVER_IP + ' copied!');
  }).catch(() => {
    const el = document.createElement('textarea');
    el.value = SERVER_IP;
    document.body.appendChild(el);
    el.select();
    document.execCommand('copy');
    document.body.removeChild(el);
    showToast('✓ IP Copied!');
  });
}

function showToast(message, type = 'toast-info') {
  const toast = document.getElementById('toast');
  if (!toast) return;
  toast.textContent = message;
  toast.className = `rules-toast fixed bottom-8 left-1/2 z-[300] font-heading text-xs tracking-widest uppercase px-6 py-3 rounded transition-all duration-300 ${type}`;
  toast.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => toast.classList.remove('show'), 2600);
}

function esc(str) {
  return String(str)
    .replace(/&/g,  '&amp;')
    .replace(/</g,  '&lt;')
    .replace(/>/g,  '&gt;')
    .replace(/"/g,  '&quot;');
}

// ─── EXPOSE GLOBALS ─────────────────────────────────────────────
window.toggleMenu = toggleMenu;
window.copyIP     = copyIP;
