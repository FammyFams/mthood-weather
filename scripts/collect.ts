/**
 * Runs every collector once and writes the snapshot the site is built from.
 *
 *   node scripts/collect.ts [--previous <file-or-url>] [--out <file>]
 *
 * - Each collector runs on its own; a failure keeps that block's last good data
 *   (marked stale) and never blanks the rest.
 * - The previous snapshot (last known good) is read from --previous, which the
 *   workflow points at the live site's /data/snapshot.json, so no data is ever
 *   committed to git.
 * - Every block is validated against its schema before it is written.
 * - Exit code is 0 even when sources fail (stale data is still a valid site);
 *   it is 1 only if the snapshot itself could not be produced.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { mergeBlock, type Block, type CollectResult, type SourceMeta } from '../src/lib/envelope.ts';
import { Snapshot, SCHEMA_VERSION, type BlockKey, type SnapshotBlocks } from '../src/lib/schema/snapshot.ts';
import { COLLECTORS } from './collectors/index.ts';
import { USER_AGENT } from './lib/http.ts';

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : undefined;
}

async function loadPrevious(from: string | undefined): Promise<Partial<SnapshotBlocks>> {
  if (!from) return {};
  try {
    const text = /^https?:\/\//.test(from)
      ? await (
          await fetch(from, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(15_000) })
        ).text()
      : await readFile(from, 'utf8');
    const parsed = Snapshot.safeParse(JSON.parse(text));
    if (!parsed.success) {
      console.warn(`previous snapshot ignored: does not match schema v${SCHEMA_VERSION}`);
      return {};
    }
    return parsed.data.blocks;
  } catch (err) {
    console.warn(`previous snapshot unavailable (${err instanceof Error ? err.message : err}); starting fresh`);
    return {};
  }
}

async function main() {
  const out = arg('out') ?? 'src/data/snapshot.json';
  const previous = await loadPrevious(arg('previous') ?? out);
  const now = new Date().toISOString();

  const perCollector = await Promise.all(
    COLLECTORS.map(async (c) => {
      const started = Date.now();
      let results: Partial<Record<BlockKey, CollectResult<unknown>>>;
      try {
        results = await c.run();
      } catch (err) {
        results = {};
        console.warn(`${c.name} crashed: ${err instanceof Error ? err.message : err}`);
      }
      const ms = Date.now() - started;
      return (Object.entries(c.blocks) as [BlockKey, SourceMeta][]).map(([key, source]) => {
        const result = results[key] ?? { ok: false as const, error: `${c.name} returned nothing` };
        const block = mergeBlock(source, result, previous[key] as Block<unknown> | undefined, now);
        console.log(`${block.status.padEnd(11)} ${key.padEnd(22)} ${ms}ms${block.error ? `  (${block.error})` : ''}`);
        return [key, block] as const;
      });
    }),
  );
  const entries = perCollector.flat();

  const snapshot = Snapshot.parse({
    schemaVersion: SCHEMA_VERSION,
    generatedAt: now,
    blocks: Object.fromEntries(entries),
  });

  await mkdir(dirname(out), { recursive: true });
  await writeFile(out, JSON.stringify(snapshot, null, 1) + '\n');
  const ok = entries.filter(([, b]) => b.status === 'ok').length;
  console.log(`wrote ${out}: ${ok}/${entries.length} blocks fresh`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
