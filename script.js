(() => {
  const menuButton = document.querySelector('.menu-toggle');
  const nav = document.querySelector('.nav');
  if (menuButton && nav) menuButton.addEventListener('click', () => nav.classList.toggle('open'));
  document.querySelectorAll('#year').forEach(el => el.textContent = new Date().getFullYear());

  // Replace the old falling-rain layers with the floating particles used on
  // the English-learning homepage. Create the canvas on pages that do not
  // already provide one, so the shared effect works consistently.
  const style = document.createElement('style');
  style.id = 'apokolips-floating-particles-style';
  style.textContent = `
    body::before, body::after { display: none !important; }
    #rain {
      position: fixed; inset: 0; width: 100%; height: 100%;
      z-index: 2; pointer-events: none; opacity: .78; display: block;
    }
  `;
  if (!document.getElementById(style.id)) document.head.appendChild(style);

  let canvas = document.getElementById('rain');
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.id = 'rain';
    canvas.setAttribute('aria-hidden', 'true');
    document.body.prepend(canvas);
  }
  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) return;

  const reduceMotion = window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let width = 0;
  let height = 0;
  let particles = [];
  let frame = 0;

  function makeParticle(randomY = true) {
    return {
      x: Math.random() * width,
      y: randomY ? Math.random() * height : height + Math.random() * 30,
      radius: .65 + Math.random() * 1.05,
      speed: .18 + Math.random() * .48,
      drift: (Math.random() - .5) * .22,
      phase: Math.random() * Math.PI * 2,
      pulse: .18 + Math.random() * .58
    };
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const count = Math.max(45, Math.min(85, Math.floor(width / 9)));
    particles = Array.from({ length: count }, () => makeParticle());
    if (reduceMotion) draw();
  }

  function draw() {
    ctx.clearRect(0, 0, width, height);
    for (const p of particles) {
      const shimmer = .62 + Math.sin(p.phase) * .22;
      const alpha = Math.max(.08, Math.min(.85, p.pulse * shimmer));
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(226, 241, 255, ' + alpha + ')';
      ctx.shadowColor = 'rgba(150, 205, 255, ' + (alpha * .9) + ')';
      ctx.shadowBlur = 5 + p.radius * 3;
      ctx.fill();
      ctx.shadowBlur = 0;

      if (!reduceMotion) {
        p.y -= p.speed;
        p.x += p.drift + Math.sin(p.phase) * .08;
        p.phase += .012;
        if (p.y < -8) Object.assign(p, makeParticle(false));
        if (p.x < -8) p.x = width + 8;
        if (p.x > width + 8) p.x = -8;
      }
    }
    if (!reduceMotion) frame = requestAnimationFrame(draw);
  }

  resize();
  window.addEventListener('resize', resize, { passive: true });
  if (!reduceMotion) {
    if (frame) cancelAnimationFrame(frame);
    draw();
  }
})();
