/** Background snowfall. Base.astro supplies the next 24 hours of forecast snow in inches. */
const canvas = document.querySelector<HTMLCanvasElement>('canvas[data-snowfall]');
const motionOk = window.matchMedia('(prefers-reduced-motion: no-preference)');
const tau = Math.PI * 2;
const ice = '#6a96aa'; // Halfway between ice and glacier.

type Shape = 'speck' | 'star' | 'fork' | 'fern' | 'plate';

// Draw in a 24-unit square at 2x. Apply opacity to the finished sprite so
// intersections at the hub stay as pale as the ends of the branches.
function sprite(shape: Shape) {
  const image = document.createElement('canvas');
  image.width = image.height = 48;
  const pen = image.getContext('2d')!;
  pen.setTransform(2, 0, 0, 2, 24, 24);
  if (shape === 'speck') {
    const haze = pen.createRadialGradient(0, 0, 2, 0, 0, 11);
    haze.addColorStop(0, ice);
    haze.addColorStop(1, 'transparent');
    pen.fillStyle = haze;
    pen.fillRect(-12, -12, 24, 24);
    return image;
  }

  pen.strokeStyle = ice;
  pen.lineWidth = shape === 'star' ? 1.6 : 1.25;
  pen.lineCap = pen.lineJoin = 'round';
  function branches(y: number, length: number) {
    pen.moveTo(-length, y + length * 0.65);
    pen.lineTo(0, y);
    pen.lineTo(length, y + length * 0.65);
  }

  for (let arm = 0; arm < 6; arm++) {
    pen.moveTo(0, 0);
    pen.lineTo(0, 10);
    if (shape === 'fork') branches(5.5, 3.3);
    if (shape === 'fern') {
      branches(4, 2.4);
      branches(7, 2);
    }
    if (shape === 'plate') pen.lineTo(Math.sqrt(3) * 5, 5);
    pen.rotate(tau / 6);
  }
  pen.stroke();
  return image;
}

function snowfall(surface: HTMLCanvasElement, ctx: CanvasRenderingContext2D) {
  const speck = sprite('speck');
  const star = sprite('star');
  const fork = sprite('fork');
  const fern = sprite('fern');
  const plate = sprite('plate');
  const inches = Math.max(0, Number(surface.dataset['snowIn']) || 0);
  let w = 0;
  let h = 0;
  let dpr = 1;
  let last = 0;
  let raf = 0;
  let windPhase = 0;

  const far = { size: 3, spread: 3, alpha: 0.08, speed: 9, sway: 2 };
  const middle = { size: 12, spread: 4, alpha: 0.11, speed: 16, sway: 4 };
  const near = { size: 19, spread: 5, alpha: 0.15, speed: 25, sway: 4 };
  // Interleave depths so even a small, dry-day sample gets a few clear crystals.
  const depths = [far, middle, near, far, middle, middle, far, near, middle, far];
  function make(index: number) {
    const slot = index % depths.length;
    const layer = depths[slot]!;
    let image = speck;
    if (layer === near) image = Math.random() < 0.5 ? fern : fork;
    if (layer === middle) image = slot === 8 ? plate : slot === 4 ? fork : star;
    return {
      image,
      x: Math.random() * w,
      y: Math.random() * h,
      size: layer.size + Math.random() * layer.spread,
      alpha: layer.alpha + Math.random() * 0.03,
      speed: layer.speed + Math.random() * 6,
      angle: Math.random() * tau,
      spin: (Math.random() < 0.5 ? -1 : 1) * (0.05 + Math.random() * 0.14),
      phase: Math.random() * tau,
      frequency: 0.45 + Math.random() * 0.4,
      sway: layer.sway + Math.random() * 3,
    };
  }
  const flakes: ReturnType<typeof make>[] = [];

  function resize() {
    const oldW = w;
    const oldH = h;
    w = Math.max(1, window.innerWidth);
    h = Math.max(1, window.innerHeight);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    surface.width = Math.round(w * dpr);
    surface.height = Math.round(h * dpr);

    const area = Math.min(1.6, (w * h) / (1280 * 800));
    const target = Math.round((30 + Math.min(80, inches * 7)) * area);
    const count = Math.min(w < 640 ? 36 : 90, Math.max(12, target));
    // Preserve positions when a phone's address bar changes the viewport.
    flakes.length = Math.min(flakes.length, count);
    for (const f of flakes) {
      f.x *= w / oldW;
      f.y *= h / oldH;
    }
    while (flakes.length < count) flakes.push(make(flakes.length));
  }

  function frame(t: number) {
    const dt = Math.min(0.05, Math.max(0, t - last) / 1000);
    last = t;
    windPhase += dt * 0.22;
    const wind = 1.5 + 2 * Math.sin(windPhase);
    ctx.resetTransform();
    ctx.clearRect(0, 0, surface.width, surface.height);
    for (let i = 0; i < flakes.length; i++) {
      const f = flakes[i]!;
      const radius = f.size / 2;
      f.phase += dt * f.frequency;
      f.angle += dt * f.spin;
      f.x += dt * (wind + Math.sin(f.phase) * f.sway);
      f.y += dt * f.speed;
      if (f.y > h + radius) {
        f.y = -radius;
        f.x = Math.random() * w;
      }
      if (f.x < -radius) f.x = w + radius;
      else if (f.x > w + radius) f.x = -radius;

      ctx.globalAlpha = f.alpha;
      ctx.setTransform(dpr, 0, 0, dpr, f.x * dpr, f.y * dpr);
      if (f.image !== speck) ctx.rotate(f.angle);
      ctx.drawImage(f.image, -radius, -radius, f.size, f.size);
    }
    raf = requestAnimationFrame(frame);
  }

  function sync() {
    cancelAnimationFrame(raf);
    window.removeEventListener('resize', resize);
    if (!motionOk.matches) {
      ctx.resetTransform();
      ctx.clearRect(0, 0, surface.width, surface.height);
      return;
    }
    if (document.hidden) return;
    resize();
    window.addEventListener('resize', resize);
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }

  document.addEventListener('visibilitychange', sync);
  motionOk.addEventListener('change', sync);
  sync();
}

// Defer sprite creation until motion is both allowed and visible.
function init() {
  if (!canvas || !motionOk.matches || document.hidden) return;
  motionOk.removeEventListener('change', init);
  document.removeEventListener('visibilitychange', init);
  const ctx = canvas.getContext('2d');
  if (ctx) snowfall(canvas, ctx);
}
motionOk.addEventListener('change', init);
document.addEventListener('visibilitychange', init);
init();
