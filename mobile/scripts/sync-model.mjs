// Keep a single version of the wire format. Metro can bundle the local copy
// without importing Astro or looking outside the app's dependency tree.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const model = new URL('../src/model/', import.meta.url);
mkdirSync(new URL('schema/', model), { recursive: true });
for (const file of ['envelope.ts', 'schema/conditions.ts', 'schema/forecast.ts',
  'schema/resort.ts', 'schema/snapshot.ts', 'skyline.ts']) {
  const source = new URL('../../src/lib/' + file, import.meta.url);
  const contents = readFileSync(source, 'utf8').replace("'astro/zod'", "'zod'");
  writeFileSync(new URL(file, model), contents);
}
