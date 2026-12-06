// Live watercolor brushstroke reveal-on-hover + lush resting botanical frame + center paper veil.
// Pass 1 (outer botanical ring) and Pass 2 (elliptical paper veil behind text) render even under
// prefers-reduced-motion: reduce; only cursor brushstroke dots are disabled when reduced motion is set.

const root = document.documentElement;

export function initHeroReveal() {
  const hero = document.querySelector('.hero');
  const canvas = hero?.querySelector('.hero-mask');
  if (!hero || !canvas) return { refresh() {} };

  const ctx = canvas.getContext('2d');
  if (!ctx) return { refresh() {} };

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const dots = [];
  let w = 0;
  let h = 0;
  let raf = 0;
  let last = null;

  const isDark = () => root.dataset.theme === 'dark' || (!root.dataset.theme && matchMedia('(prefers-color-scheme: dark)').matches);
  const getBg = () => getComputedStyle(root).getPropertyValue('--bg').trim() || (isDark() ? '#171511' : '#F3EFE6');

  function paintBase() {
    if (!w || !h) return;
    const dark = isDark();
    const bg = getBg();
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Pass 1: Lush botanical outer ring framing the hero
    const cx = w * 0.5;
    const cy = h * 0.43;
    const rx = Math.max(250, w * 0.54);
    const ry = Math.max(220, h * 0.46);
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    if (dark) {
      g.addColorStop(0, 'rgba(0,0,0,0.44)');
      g.addColorStop(0.50, 'rgba(0,0,0,0.72)');
      g.addColorStop(0.80, 'rgba(0,0,0,0.46)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
    } else {
      g.addColorStop(0, 'rgba(0,0,0,0.34)');
      g.addColorStop(0.50, 'rgba(0,0,0,0.58)');
      g.addColorStop(0.80, 'rgba(0,0,0,0.34)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
    }
    ctx.fillStyle = g;
    ctx.fillRect(-rx, -rx, rx * 2, rx * 2);
    ctx.restore();

    // Pass 2: Soft elliptical paper veil behind the vertical text stack for >= 7:1 contrast
    const vx = Math.min(390, w * 0.48);
    const vy = Math.min(260, h * 0.36);
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.translate(w * 0.5, h * 0.48);
    ctx.scale(1, vy / vx);
    const v = ctx.createRadialGradient(0, 0, 0, 0, 0, vx);
    if (dark) {
      v.addColorStop(0, 'rgba(23,21,17,0.62)');
      v.addColorStop(0.58, 'rgba(23,21,17,0.44)');
      v.addColorStop(1, 'rgba(23,21,17,0)');
    } else {
      v.addColorStop(0, 'rgba(243,239,230,0.68)');
      v.addColorStop(0.58, 'rgba(243,239,230,0.48)');
      v.addColorStop(1, 'rgba(243,239,230,0)');
    }
    ctx.fillStyle = v;
    ctx.fillRect(-vx, -vx, vx * 2, vx * 2);
    ctx.restore();
  }

  function resize() {
    const r = hero.getBoundingClientRect();
    const dpr = Math.min(devicePixelRatio || 1, 2);
    w = r.width;
    h = r.height;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    paintBase();
  }

  function tick(now) {
    paintBase();
    ctx.globalCompositeOperation = 'destination-out';
    for (let i = dots.length - 1; i >= 0; i -= 1) {
      const d = dots[i];
      const t = (now - d.t0) / 1400;
      if (t >= 1) { dots.splice(i, 1); continue; }
      const radius = 10 + d.maxR * Math.sin(t * Math.PI * 0.5);
      const alpha = (1 - t) * 0.88;
      const g = ctx.createRadialGradient(d.x, d.y, 0, d.x, d.y, radius);
      g.addColorStop(0, `rgba(0,0,0,${alpha})`);
      g.addColorStop(0.65, `rgba(0,0,0,${alpha * 0.55})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(d.x, d.y, radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
    if (dots.length) raf = requestAnimationFrame(tick);
    else raf = 0;
  }

  hero.addEventListener('pointermove', (e) => {
    if (reducedMotion.matches || e.pointerType !== 'mouse') return;
    const r = hero.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    if (last && Math.hypot(x - last.x, y - last.y) < 12) return;
    last = { x, y };
    dots.push({ x, y, t0: performance.now(), maxR: 110 + Math.random() * 70 });
    if (dots.length > 180) dots.shift();
    if (!raf) raf = requestAnimationFrame(tick);
  });

  hero.addEventListener('pointerleave', () => { last = null; });
  new ResizeObserver(resize).observe(hero);
  window.addEventListener('resize', resize);
  reducedMotion.addEventListener('change', () => {
    if (reducedMotion.matches) {
      dots.length = 0;
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      paintBase();
    }
  });

  resize();
  document.fonts?.ready.then(resize);

  return {
    refresh() {
      paintBase();
      requestAnimationFrame(paintBase);
    },
  };
}
