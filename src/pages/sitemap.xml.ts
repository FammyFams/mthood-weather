import type { APIRoute } from 'astro';
const pageModules = import.meta.glob('./*/index.astro');
const pages = ['', ...Object.keys(pageModules).map((path) => `${path.slice(2, -'/index.astro'.length)}/`)];
export const GET: APIRoute = ({ site }) => { const origin = site ?? new URL('http://localhost'); const base = import.meta.env.BASE_URL.replace(/^\//, '').replace(/\/?$/, '/'); const urls = pages.map((page) => `<url><loc>${new URL(`${base}${page}`, origin).href}</loc></url>`).join(''); return new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`, { headers: { 'Content-Type': 'application/xml' } }); };
