/**
 * The site's only client script.
 * - Webcams: enlarge in a <dialog>, show an error line if an image fails, and refresh
 *   visible stills every 5 minutes (only while the tab is visible and the cam on screen).
 * - Page age: if this static page is older than it should be (the scheduled job stalled
 *   or the browser kept an old copy), say so at the top.
 */
const REFRESH_MS = 5 * 60_000;
const STALE_PAGE_MIN = 90;

function bust(url: string): string {
  const u = new URL(url);
  u.searchParams.set('nocache', String(Math.floor(Date.now() / 60_000)));
  return u.toString();
}

function initCams() {
  const visible = new Set<HTMLElement>();
  const io =
    'IntersectionObserver' in window
      ? new IntersectionObserver((entries) => {
          for (const e of entries) {
            const el = e.target as HTMLElement;
            if (e.isIntersecting) visible.add(el);
            else visible.delete(el);
          }
        })
      : null;

  document.querySelectorAll<HTMLElement>('figure.cam').forEach((fig) => {
    const img = fig.querySelector<HTMLImageElement>('button img');
    const err = fig.querySelector<HTMLElement>('.cam-error');
    if (img && err) {
      img.addEventListener('error', () => {
        err.classList.remove('hidden');
        img.style.visibility = 'hidden';
      });
      img.addEventListener('load', () => {
        err.classList.add('hidden');
        img.style.visibility = '';
      });
    }
    io?.observe(fig);
    const open = fig.querySelector<HTMLButtonElement>('[data-open]');
    const dialog = open ? document.getElementById(open.dataset['open'] ?? '') : null;
    if (open && dialog instanceof HTMLDialogElement) {
      open.addEventListener('click', () => {
        const big = dialog.querySelector<HTMLImageElement>('img[data-full]');
        if (big) big.src = img?.src ?? big.dataset['full'] ?? '';
        dialog.showModal();
      });
      dialog.addEventListener('click', (e) => {
        if (e.target === dialog) dialog.close();
      });
    }
  });

  setInterval(() => {
    if (document.visibilityState !== 'visible') return;
    for (const fig of visible) {
      const src = fig.dataset['src'];
      const img = fig.querySelector<HTMLImageElement>('button img');
      if (!src || !img) continue;
      // Only hosts known to need a query to bypass long caches get one; others reload as-is.
      img.src = fig.dataset['refresh'] === 'query' ? bust(src) : src;
    }
  }, REFRESH_MS);

  // First load of query-refresh cams that are on screen: bypass the host's year-long cache.
  document.querySelectorAll<HTMLElement>('figure.cam[data-refresh="query"]').forEach((fig) => {
    if (!fig.closest('[data-slide][hidden]')) freshen(fig);
  });
}

/** Give a long-cached still a fresh URL once, the first time it is shown. */
function freshen(fig: HTMLElement) {
  if (fig.dataset['refresh'] !== 'query' || fig.dataset['fresh']) return;
  const img = fig.querySelector<HTMLImageElement>('button img');
  const src = fig.dataset['src'];
  if (img && src) img.src = bust(src);
  fig.dataset['fresh'] = '1';
}

function initCarousels() {
  document.querySelectorAll<HTMLElement>('[data-carousel]').forEach((root) => {
    const slides = [...root.querySelectorAll<HTMLElement>('[data-slide]')];
    const count = root.querySelector<HTMLElement>('[data-count]');
    if (slides.length < 2) return;
    let index = 0;
    const show = (next: number) => {
      index = (next + slides.length) % slides.length;
      slides.forEach((s, i) => (s.hidden = i !== index));
      const fig = slides[index]?.querySelector<HTMLElement>('figure.cam');
      if (fig) freshen(fig);
      if (count) count.textContent = String(index + 1);
    };
    root.querySelector('[data-prev]')?.addEventListener('click', () => show(index - 1));
    root.querySelector('[data-next]')?.addEventListener('click', () => show(index + 1));
    root.addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLElement && e.target.closest('dialog')) return;
      if (e.key === 'ArrowLeft') show(index - 1);
      else if (e.key === 'ArrowRight') show(index + 1);
      else return;
      e.preventDefault();
    });
  });
}

function initPageAge() {
  const el = document.querySelector<HTMLElement>('[data-checked]');
  const banner = document.getElementById('page-age');
  const iso = el?.dataset['checked'];
  if (!iso || !banner) return;
  const mins = (Date.now() - Date.parse(iso)) / 60_000;
  if (mins > STALE_PAGE_MIN) {
    const h = Math.round(mins / 60);
    banner.textContent = `These numbers were last checked ${h < 2 ? 'over an hour' : `${h} hours`} ago. Reload, or check the resorts' own pages.`;
    banner.hidden = false;
  }
}

initCams();
initCarousels();
initPageAge();
