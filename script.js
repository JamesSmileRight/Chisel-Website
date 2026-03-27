/* ============================================================
   CHISELCRAFT CIVILIZATION SMP — script.js
   ============================================================ */

const SERVER_IP = 'play.chiselcraft.net';

// ─── COPY IP ────────────────────────────────────────────────
function copyIP() {
  navigator.clipboard.writeText(SERVER_IP).then(() => {
    showToast();
    pulseButton();
  }).catch(() => {
    // Fallback for older browsers
    const el = document.createElement('textarea');
    el.value = SERVER_IP;
    document.body.appendChild(el);
    el.select();
    document.execCommand('copy');
    document.body.removeChild(el);
    showToast();
    pulseButton();
  });
}

function showToast() {
  const toast = document.getElementById('toast');
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 2500);
}

function pulseButton() {
  const btn = document.getElementById('copy-btn');
  if (!btn) return;
  const orig = btn.textContent;
  btn.textContent = '✓ Copied!';
  btn.style.borderColor = 'rgba(52,211,153,0.6)';
  btn.style.color = '#34d399';
  setTimeout(() => {
    btn.textContent = orig;
    btn.style.borderColor = '';
    btn.style.color = '';
  }, 2000);
}

// ─── MOBILE MENU ─────────────────────────────────────────────
function toggleMenu() {
  const menu = document.getElementById('mobile-menu');
  menu.classList.toggle('hidden');
}

// ─── NAVBAR SCROLL ───────────────────────────────────────────
window.addEventListener('scroll', () => {
  const nav = document.getElementById('navbar');
  if (window.scrollY > 50) {
    nav.classList.add('scrolled');
  } else {
    nav.classList.remove('scrolled');
  }
});

// ─── REVEAL ON SCROLL ────────────────────────────────────────
const revealObserver = new IntersectionObserver((entries) => {
  entries.forEach(entry => {
    if (entry.isIntersecting) {
      entry.target.classList.add('visible');
      // Don't unobserve — keeps animation clean
    }
  });
}, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });

document.querySelectorAll('.reveal-up, .reveal-left, .reveal-right').forEach(el => {
  revealObserver.observe(el);
});

// ─── STAT COUNTER ANIMATION ──────────────────────────────────
const counterObserver = new IntersectionObserver((entries) => {
  entries.forEach(entry => {
    if (entry.isIntersecting) {
      const target = parseInt(entry.target.dataset.target, 10);
      animateCounter(entry.target, target);
      counterObserver.unobserve(entry.target);
    }
  });
}, { threshold: 0.5 });

document.querySelectorAll('.stat-number').forEach(el => {
  counterObserver.observe(el);
});

function animateCounter(el, target) {
  const duration = 1800;
  const startTime = performance.now();
  const easeOut = t => 1 - Math.pow(1 - t, 3);

  function update(currentTime) {
    const elapsed = currentTime - startTime;
    const progress = Math.min(elapsed / duration, 1);
    const value = Math.round(easeOut(progress) * target);
    el.textContent = value + (target >= 100 ? '+' : '');
    if (progress < 1) requestAnimationFrame(update);
  }
  requestAnimationFrame(update);
}

// ─── PARTICLE SYSTEM ─────────────────────────────────────────
(function initParticles() {
  const canvas = document.getElementById('particles');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');

  let particles = [];
  let width, height;

  const COLORS = [
    'rgba(212,160,23,',   // gold
    'rgba(232,98,26,',    // ember
    'rgba(91,156,246,',   // rune
    'rgba(160,174,192,'   // mist
  ];

  function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
  }

  function createParticle() {
    return {
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.3,
      vy: -Math.random() * 0.5 - 0.1,
      size: Math.random() * 2 + 0.5,
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
      alpha: Math.random() * 0.6 + 0.1,
      life: 0,
      maxLife: Math.random() * 300 + 200,
    };
  }

  function initParticleArray() {
    particles = [];
    const count = Math.min(Math.floor(width / 12), 90);
    for (let i = 0; i < count; i++) {
      const p = createParticle();
      p.life = Math.random() * p.maxLife;
      particles.push(p);
    }
  }

  function drawParticles() {
    ctx.clearRect(0, 0, width, height);
    particles.forEach((p, i) => {
      const lifeRatio = p.life / p.maxLife;
      const fadeAlpha = lifeRatio < 0.1
        ? lifeRatio * 10 * p.alpha
        : lifeRatio > 0.8
          ? (1 - (lifeRatio - 0.8) * 5) * p.alpha
          : p.alpha;

      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fillStyle = p.color + fadeAlpha + ')';
      ctx.fill();

      p.x += p.vx;
      p.y += p.vy;
      p.life++;

      if (p.life >= p.maxLife) {
        particles[i] = createParticle();
        particles[i].y = height + 10;
      }
    });
    requestAnimationFrame(drawParticles);
  }

  window.addEventListener('resize', () => { resize(); initParticleArray(); });
  resize();
  initParticleArray();
  drawParticles();
})();

// ─── ACTIVE NAV LINK HIGHLIGHT ────────────────────────────────
const sections = ['home', 'about', 'mods', 'kingdoms', 'youtube', 'join'];

const sectionObserver = new IntersectionObserver((entries) => {
  entries.forEach(entry => {
    if (entry.isIntersecting) {
      const id = entry.target.id;
      document.querySelectorAll('.nav-link').forEach(link => {
        link.classList.remove('text-gold');
        link.classList.add('text-mist');
        if (link.getAttribute('href') === '#' + id) {
          link.classList.remove('text-mist');
          link.classList.add('text-gold');
        }
      });
    }
  });
}, { threshold: 0.4 });

sections.forEach(id => {
  const el = document.getElementById(id);
  if (el) sectionObserver.observe(el);
});

// ─── SMOOTH HOVER TILT ON MOD CARDS ──────────────────────────
document.querySelectorAll('.mod-card').forEach(card => {
  card.addEventListener('mousemove', (e) => {
    const rect = card.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = (e.clientX - cx) / (rect.width / 2);
    const dy = (e.clientY - cy) / (rect.height / 2);
    card.style.transform = `translateY(-6px) rotateX(${-dy * 4}deg) rotateY(${dx * 4}deg)`;
  });
  card.addEventListener('mouseleave', () => {
    card.style.transform = '';
  });
});

// ─── LORE ENTRIES STAGGER ────────────────────────────────────
const loreObserver = new IntersectionObserver((entries) => {
  entries.forEach(entry => {
    if (entry.isIntersecting) {
      const items = entry.target.querySelectorAll('.lore-entry');
      items.forEach((item, i) => {
        item.style.opacity = '0';
        item.style.transform = 'translateX(20px)';
        setTimeout(() => {
          item.style.transition = 'opacity 0.5s ease, transform 0.5s ease';
          item.style.opacity = '1';
          item.style.transform = 'translateX(0)';
        }, i * 150 + 300);
      });
      loreObserver.unobserve(entry.target);
    }
  });
}, { threshold: 0.3 });

const aboutPanel = document.querySelector('.about-panel');
if (aboutPanel) loreObserver.observe(aboutPanel);

// ─── INIT LOG ────────────────────────────────────────────────
console.log(
  '%c⚔ CHISELCRAFT CIVILIZATION SMP ⚔',
  'color: #d4a017; font-size: 16px; font-weight: bold; font-family: serif; padding: 8px;'
);
console.log('%cBuild Kingdoms. Rule Nations. Create History.', 'color: #e8621a; font-style: italic;');
