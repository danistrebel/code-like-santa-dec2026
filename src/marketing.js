import i18n from './i18n.js';

document.addEventListener('DOMContentLoaded', async () => {
  // Initialize i18n
  await i18n.init();

  // Handle language selector
  const langSelector = document.getElementById('lang-selector');
  if (langSelector) {
    langSelector.value = i18n.locale;
    langSelector.addEventListener('change', (e) => {
      i18n.setLanguage(e.target.value);
    });
  }

  // --- Initialize Features ---
  initGlowEffects();
  initLiveDemo();
  initWaitlist();
  initScrollFallback();
});

// --- Mouse Glow Effects for Cards ---
function initGlowEffects() {
  const cards = document.querySelectorAll('.feature-card');
  cards.forEach(card => {
    card.addEventListener('mousemove', (e) => {
      const rect = card.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      
      card.style.setProperty('--mouse-x', `${x}px`);
      card.style.setProperty('--mouse-y', `${y}px`);
    });
  });
}

// --- Live Markdown Demo Renderer & Tab Switching ---
function initLiveDemo() {
  const textarea = document.getElementById('demo-editor');
  const preview = document.getElementById('demo-preview');
  const tabs = document.querySelectorAll('.demo-tab-btn');

  if (!textarea || !preview) return;

  const getPreset = (key) => {
    return i18n.t(`marketing.waitlist.presets.${key}`) || '';
  };

  // Simple Markdown Parser
  function parseMarkdown(md) {
    // Escape HTML to prevent basic script injection in client preview
    let html = md
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

    // Headings
    html = html.replace(/^### (.*?)$/gm, '<h3>$1</h3>');
    html = html.replace(/^## (.*?)$/gm, '<h2>$1</h2>');
    html = html.replace(/^# (.*?)$/gm, '<h1>$1</h1>');

    // Checkboxes
    html = html.replace(/^- \[x\] (.*?)$/gm, '<li><input type="checkbox" checked disabled> $1</li>');
    html = html.replace(/^- \[ \] (.*?)$/gm, '<li><input type="checkbox" disabled> $1</li>');

    // Lists (bullet points)
    html = html.replace(/^- (?!\[ \]|\[x\])(.*?)$/gm, '<li>$1</li>');

    // Code blocks
    html = html.replace(/```([\s\S]*?)```/g, '<pre><code>$1</code></pre>');

    // Inline code
    html = html.replace(/`([^`]+)`/g, '<code>$1</code>');

    // Bold & Italic
    html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    html = html.replace(/\*([^*]+)\*/g, '<em>$1</em>');

    // Structure lists and paragraphs
    const lines = html.split('\n');
    let parsed = '';
    let inList = false;

    lines.forEach(line => {
      const trimmed = line.trim();
      if (!trimmed) {
        if (inList) {
          parsed += '</ul>';
          inList = false;
        }
        return;
      }

      const isHeading = trimmed.startsWith('<h') || trimmed.startsWith('</h');
      const isCodeBlock = trimmed.startsWith('<pre') || trimmed.startsWith('</pre') || trimmed.startsWith('<code') || trimmed.startsWith('</code');
      const isListItem = trimmed.startsWith('<li>');

      if (isListItem) {
        if (!inList) {
          parsed += '<ul style="margin-left: 1.5rem; margin-bottom: 0.75rem;">';
          inList = true;
        }
        parsed += trimmed;
      } else {
        if (inList) {
          parsed += '</ul>';
          inList = false;
        }
        if (isHeading || isCodeBlock) {
          parsed += trimmed + '\n';
        } else {
          parsed += `<p>${trimmed}</p>`;
        }
      }
    });

    if (inList) {
      parsed += '</ul>';
    }

    return parsed;
  }

  // Update preview on input
  textarea.addEventListener('input', () => {
    preview.innerHTML = parseMarkdown(textarea.value);
  });

  // Tab switching
  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      tabs.forEach(t => t.classList.remove('active'));
      tab.classList.add('active');

      const presetKey = tab.getAttribute('data-preset');
      const presetContent = getPreset(presetKey);
      if (presetContent) {
        textarea.value = presetContent;
        preview.innerHTML = parseMarkdown(textarea.value);
      }
    });
  });

  // Initial load
  textarea.value = getPreset('guide');
  preview.innerHTML = parseMarkdown(textarea.value);

  // Listen for language changes to update presets if they are not dirty
  document.addEventListener('i18nLanguageChanged', () => {
    const activeTab = document.querySelector('.demo-tab-btn.active');
    if (activeTab) {
      const presetKey = activeTab.getAttribute('data-preset');
      textarea.value = getPreset(presetKey);
      preview.innerHTML = parseMarkdown(textarea.value);
    }
  });
}

// --- Waitlist Handler & Confetti Animation ---
function initWaitlist() {
  const form = document.getElementById('waitlist-form');
  const input = document.getElementById('waitlist-email');
  const msg = document.getElementById('waitlist-form-msg');
  const cardContent = document.querySelector('.waitlist-card-content');
  const successOverlay = document.querySelector('.success-overlay');

  if (!form || !input || !msg || !cardContent || !successOverlay) return;

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    
    const email = input.value.trim();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailRegex.test(email)) {
      msg.textContent = i18n.t('marketing.waitlist.error_email');
      msg.className = 'waitlist-form-msg error';
      input.focus();
      return;
    }

    msg.textContent = '';
    
    // Animate transition to Success state
    cardContent.style.opacity = '0';
    setTimeout(() => {
      cardContent.style.display = 'none';
      successOverlay.style.display = 'flex';
      triggerConfetti();
    }, 300);
  });
}

// Confetti Particle Engine using 2D Canvas
function triggerConfetti() {
  const canvas = document.getElementById('confetti-canvas');
  if (!canvas) return;

  const ctx = canvas.getContext('2d');
  const width = canvas.offsetWidth;
  const height = canvas.offsetHeight;
  canvas.width = width;
  canvas.height = height;

  const colors = ['#dc2626', '#16a34a', '#f59e0b', '#fef3c7', '#ffffff'];
  const particles = [];
  const particleCount = 80;

  for (let i = 0; i < particleCount; i++) {
    particles.push({
      x: width / 2,
      y: height - 50,
      radius: Math.random() * 4 + 3,
      color: colors[Math.floor(Math.random() * colors.length)],
      angle: Math.random() * Math.PI - Math.PI, // Shoot upwards
      speed: Math.random() * 12 + 6,
      gravity: 0.35,
      friction: 0.96,
      opacity: 1,
      decay: Math.random() * 0.015 + 0.01
    });
  }

  function draw() {
    ctx.clearRect(0, 0, width, height);

    let activeParticles = 0;

    particles.forEach(p => {
      if (p.opacity <= 0) return;

      activeParticles++;

      // Update particle physics
      p.speed *= p.friction;
      p.x += Math.cos(p.angle) * p.speed;
      p.y += Math.sin(p.angle) * p.speed + p.gravity;
      p.opacity -= p.decay;

      // Draw particle
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fillStyle = p.color;
      ctx.globalAlpha = p.opacity;
      ctx.fill();
    });

    if (activeParticles > 0) {
      requestAnimationFrame(draw);
    }
  }

  draw();
}

// --- Scroll Animation Fallback (IntersectionObserver) ---
function initScrollFallback() {
  // If CSS View Timelines are supported, we let CSS do the work natively.
  // Otherwise, we use IntersectionObserver to add the '.visible' trigger class.
  if (!CSS.supports('(animation-timeline: view()) and (animation-range: entry)')) {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('visible');
        }
      });
    }, {
      threshold: 0.15
    });

    document.querySelectorAll('.animate-on-scroll').forEach(el => {
      observer.observe(el);
    });
  }
}
