// The website owns the wire format and the readers for each source. Copy them in so Metro can
// bundle them without reaching outside the app or importing Astro. src/model is generated: never edit it.
// The readers' network code is the app's own, src/live/http.ts.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../../', import.meta.url);
const out = new URL('../src/model/', import.meta.url);
const copies = [
  ...['envelope.ts', 'units.ts', 'skyline.ts', 'resorts.ts', 'schema/conditions.ts', 'schema/forecast.ts',
    'schema/resort.ts', 'schema/snapshot.ts'].map(file => ['src/lib/' + file, file]),
  ['scripts/lib/text.ts', 'lib/text.ts'],
  ...['index', 'freezing', 'meadows', 'nws', 'roads', 'snotel', 'timberline']
    .map(name => [`scripts/collectors/${name}.ts`, `collectors/${name}.ts`]),
];
for (const folder of ['schema/', 'lib/', 'collectors/']) mkdirSync(new URL(folder, out), { recursive: true });
for (const [from, to] of copies) {
  const text = readFileSync(new URL(from, root), 'utf8');
  writeFileSync(new URL(to, out), text
    .replaceAll("'astro/zod'", "'zod'")
    .replaceAll("'../../src/lib/", "'../")
    .replaceAll("'../lib/http.ts'", "'../../live/http.ts'"));
}
