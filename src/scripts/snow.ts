/**
 * Falling snow behind the page. Density follows the forecast: the <canvas data-snow-in>
 * attribute carries the next-24 h NWS snow total, so a dump looks busier than a dry day.
 * Off for prefers-reduced-motion, paused while the tab is hidden, never on top of content.
 */
const canvas = document.querySelector<HTMLCanvasElement>('canvas[data-snowfall]');
const motionOk = window.matchMedia('(prefers-reduced-motion: no-preference)');

interface Flake {
  x: number;
  y: number;
  r: number;
  vy: number;
  drift: number;
  phase: number;
}

if (canvas && motionOk.matches) {
  const ctx = canvas.getContext('2d');
  const inches = Number(canvas.dataset['snowIn'] ?? 0);
  let flakes: Flake[] = [];
  let w = 0;
  let h = 0;
  let raf = 0;
  let last = performance.now();

  const make = (anyY: boolean): Flake => ({
    x: Math.random() * w,
    y: anyY ? Math.random() * h : -6,
    r: 1 + Math.random() * 2.6,
    vy: 18 + Math.random() * 30, // px per second: slow
    drift: 6 + Math.random() * 14,
    phase: Math.random() * Math.PI * 2,
  });

  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = window.innerWidth;
    h = window.innerHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
    // 30 flakes on a dry day, up to ~110 when a foot is forecast; scaled to screen area.
    const target = Math.round((30 + Math.min(80, inches * 7)) * Math.min(1.6, (w * h) / (1280 * 800)));
    flakes = Array.from({ length: Math.max(12, target) }, () => make(true));
  };

  const frame = (t: number) => {
    const dt = Math.min(0.05, (t - last) / 1000);
    last = t;
    if (ctx) {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(31, 93, 122, 0.22)';
      for (const f of flakes) {
        f.phase += dt * 0.9;
        f.y += f.vy * dt;
        f.x += Math.sin(f.phase) * f.drift * dt;
        if (f.y > h + 6) Object.assign(f, make(false));
        if (f.x < -6) f.x = w + 6;
        else if (f.x > w + 6) f.x = -6;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    raf = requestAnimationFrame(frame);
  };

  const start = () => {
    cancelAnimationFrame(raf);
    last = performance.now();
    raf = requestAnimationFrame(frame);
  };

  resize();
  start();
  window.addEventListener('resize', resize);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) cancelAnimationFrame(raf);
    else start();
  });
  motionOk.addEventListener('change', (e) => {
    if (!e.matches) {
      cancelAnimationFrame(raf);
      ctx?.clearRect(0, 0, w, h);
    }
  });
}
