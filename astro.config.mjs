// @ts-check
import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';

// GitHub Pages: the deploy workflow passes the Pages origin and base path
// (from actions/configure-pages), so a custom domain or a /repo subpath both work.
const site = process.env.SITE_URL || 'https://fammyfams.github.io';
const base = process.env.BASE_PATH ?? '/mthood-weather';

export default defineConfig({
  site,
  base: base === '' ? '/' : base,
  trailingSlash: 'always',
  output: 'static',
  build: { format: 'directory' },
  vite: { plugins: [tailwindcss()] },
});
