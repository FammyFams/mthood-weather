// The website owns the wire format. Copy it in so Metro can bundle it without
// reaching outside the app or importing Astro. src/model is generated: never edit it.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const out = new URL('../src/model/', import.meta.url);
mkdirSync(new URL('schema/', out), { recursive: true });
for (const file of ['envelope.ts', 'units.ts', 'skyline.ts', 'schema/conditions.ts',
  'schema/forecast.ts', 'schema/resort.ts', 'schema/snapshot.ts']) {
  const text = readFileSync(new URL('../../src/lib/' + file, import.meta.url), 'utf8');
  writeFileSync(new URL(file, out), text.replaceAll("'astro/zod'", "'zod'"));
}
