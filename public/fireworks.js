'use strict';

(function initFireworksModule() {
  const canvas = document.getElementById('fireworks-canvas');
  if (!canvas) return;

  const ctx = canvas.getContext('2d');
  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

  const PALETTE = [
    '#fde68a',
    '#fbbf24',
    '#f59e0b',
    '#fb7185',
    '#c084fc',
    '#38bdf8',
    '#fffbeb'
  ];

  let width = 0;
  let height = 0;
  let dpr = 1;
  let stars = [];
  let rockets = [];
  let particles = [];
  let running = !reducedMotionQuery.matches;
  let rafId = null;
  let lastFrame = 0;
  let nextAutoLaunch = 1200;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    buildStars();
    if (!running) {
      drawStaticNightSky();
    }
  }

  function buildStars() {
    const count = Math.min(95, Math.max(36, Math.floor((width * height) / 16000)));
    stars = [];
    for (let i = 0; i < count; i += 1) {
      stars.push({
        x: Math.random() * width,
        y: Math.random() * height * 0.82,
        r: 0.7 + Math.random() * 1.5,
        phase: Math.random() * Math.PI * 2,
        speed: 0.001 + Math.random() * 0.0015,
        gold: Math.random() > 0.55
      });
    }
  }

  function drawStaticNightSky(time = 0) {
    ctx.clearRect(0, 0, width, height);
    for (const star of stars) {
      const alpha = running
        ? 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(time * star.speed + star.phase))
        : 0.45;
      ctx.beginPath();
      ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2);
      ctx.fillStyle = star.gold
        ? `rgba(253, 230, 138, ${alpha.toFixed(3)})`
        : `rgba(226, 232, 240, ${(alpha * 0.8).toFixed(3)})`;
      ctx.fill();
    }
  }

  function launchRocket(targetX, targetY) {
    const startX = width * (0.15 + Math.random() * 0.7);
    const tx = typeof targetX === 'number' ? targetX : width * (0.12 + Math.random() * 0.76);
    const ty = typeof targetY === 'number' ? targetY : height * (0.14 + Math.random() * 0.38);
    const color = PALETTE[Math.floor(Math.random() * PALETTE.length)];

    rockets.push({
      x: startX,
      y: height + 10,
      tx,
      ty,
      vx: (tx - startX) / 34,
      vy: (ty - (height + 10)) / 34,
      life: 0,
      maxLife: 34,
      color
    });
  }

  function explode(x, y, baseColor, burstSize = 36) {
    const secondary = PALETTE[Math.floor(Math.random() * PALETTE.length)];
    for (let i = 0; i < burstSize; i += 1) {
      const angle = (Math.PI * 2 * i) / burstSize + (Math.random() - 0.5) * 0.2;
      const speed = 1.2 + Math.random() * 3.6;
      particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        alpha: 1,
        decay: 0.011 + Math.random() * 0.012,
        size: 1.4 + Math.random() * 1.8,
        color: i % 3 === 0 ? secondary : baseColor
      });
    }
  }

  function tick(now) {
    if (!running) return;
    const dt = lastFrame ? Math.min(40, now - lastFrame) : 16;
    lastFrame = now;

    drawStaticNightSky(now);

    nextAutoLaunch -= dt;
    if (nextAutoLaunch <= 0 && rockets.length < 3 && particles.length < 180) {
      launchRocket();
      nextAutoLaunch = 2400 + Math.random() * 2600;
    }

    // Update rockets
    for (let i = rockets.length - 1; i >= 0; i -= 1) {
      const r = rockets[i];
      r.x += r.vx;
      r.y += r.vy;
      r.life += 1;

      ctx.beginPath();
      ctx.arc(r.x, r.y, 2.2, 0, Math.PI * 2);
      ctx.fillStyle = r.color;
      ctx.fill();

      if (r.life >= r.maxLife) {
        explode(r.x, r.y, r.color);
        rockets.splice(i, 1);
      }
    }

    // Update particles
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vx *= 0.982;
      p.vy = p.vy * 0.982 + 0.032;
      p.alpha -= p.decay;

      if (p.alpha <= 0.02) {
        particles.splice(i, 1);
        continue;
      }

      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.globalAlpha = Math.max(0, p.alpha);
      ctx.fillStyle = p.color;
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    rafId = window.requestAnimationFrame(tick);
  }

  function start() {
    if (running && rafId) return;
    running = true;
    lastFrame = 0;
    rafId = window.requestAnimationFrame(tick);
  }

  function stop() {
    running = false;
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    rockets = [];
    particles = [];
    drawStaticNightSky();
  }

  function celebrate() {
    if (!running) return;
    for (let i = 0; i < 5; i += 1) {
      window.setTimeout(() => {
        if (!running) return;
        launchRocket(
          width * (0.15 + i * 0.175 + (Math.random() - 0.5) * 0.06),
          height * (0.16 + Math.random() * 0.25)
        );
      }, i * 240);
    }
  }

  window.addEventListener('resize', resize);
  reducedMotionQuery.addEventListener('change', (e) => {
    if (e.matches) {
      stop();
    } else {
      start();
    }
    window.dispatchEvent(new CustomEvent('fireworks:statechange', { detail: { running } }));
  });

  resize();
  if (running) {
    start();
  }

  window.SilvesterFireworks = {
    start,
    stop,
    celebrate,
    isRunning: () => running
  };
})();
