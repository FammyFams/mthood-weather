import { newerReport } from '../lib/refresh.ts';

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
  // The banner carries the snapshot time on every page (Base.astro).
  const banner = document.getElementById('page-age');
  const iso = banner?.dataset['checked'];
  if (!iso || !banner) return;
  const check = () => {
    const mins = (Date.now() - Date.parse(iso)) / 60_000;
    if (mins <= STALE_PAGE_MIN) return;
    const h = Math.round(mins / 60);
    banner.textContent = `These numbers were last checked ${h < 2 ? 'over an hour' : `${h} hours`} ago. Reload, or check the resorts' own pages.`;
    banner.hidden = false;
  };
  check();
  // A tab left open overnight must still warn: recheck every minute and on return.
  setInterval(check, 60_000);
  let pending = false;
  const poll = async () => {
    if (pending || document.hidden || document.querySelector('dialog[open]')) return;
    pending = true;
    try {
      const base = import.meta.env.BASE_URL.replace(/\/?$/, '/');
      const response = await fetch(base + 'data/checked.json?t=' + Math.floor(Date.now() / REFRESH_MS), {
        cache: 'no-store', signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) return;
      const { generatedAt } = await response.json();
      if (!newerReport(iso, generatedAt) || document.hidden || document.querySelector('dialog[open]')) return;
      const url = new URL(location.href);
      url.searchParams.set('checked', String(Date.parse(generatedAt)));
      if (url.href !== location.href) location.replace(url);
    } catch {
      // Keep the current report and its age warning while offline.
    } finally {
      pending = false;
    }
  };
  setInterval(poll, REFRESH_MS);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      check();
      void poll();
    }
  });
}

/**
 * Instagram: each resort's own profile embed (instagram.com/<handle>/embed/) shows its newest
 * posts, served by Instagram. Nothing loads until the visitor asks; the choice is remembered.
 */
function initInstagram() {
  const button = document.querySelector<HTMLButtonElement>('[data-ig-load]');
  const note = document.querySelector<HTMLElement>('[data-ig-note]');
  const slots = [...document.querySelectorAll<HTMLElement>('[data-ig]')];
  if (!button || slots.length === 0) return;
  const KEY = 'mthw-instagram';
  const load = () => {
    for (const slot of slots) {
      if (slot.querySelector('iframe')) continue;
      const frame = document.createElement('iframe');
      frame.src = `https://www.instagram.com/${slot.dataset['ig']}/embed/`;
      frame.title = `Latest Instagram posts from ${slot.dataset['igName'] ?? 'the resort'}`;
      frame.loading = 'lazy';
      frame.referrerPolicy = 'no-referrer-when-downgrade';
      frame.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox');
      frame.className = 'block w-full h-[640px] border-0';
      slot.append(frame);
      slot.hidden = false;
    }
    button.hidden = true;
    if (note) note.textContent = 'Latest posts from Instagram. Tap a post to open it there.';
  };
  button.addEventListener('click', () => {
    try {
      localStorage.setItem(KEY, '1');
    } catch {
      /* private mode: load anyway, just don't remember */
    }
    load();
  });
  try {
    if (localStorage.getItem(KEY) === '1') load();
  } catch {
    /* storage blocked: wait for the button */
  }
}

initCams();
initInstagram();
initCarousels();
initPageAge();
