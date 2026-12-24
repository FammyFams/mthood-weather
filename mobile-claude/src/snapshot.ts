import { SCHEMA_VERSION, SnapshotBlocksSchema } from './model/schema/snapshot.ts';
import type { BlockKey, Snapshot, SnapshotBlocks } from './model/schema/snapshot.ts';
import { CLOCK_SLACK, type Report } from './live/pick.ts';

export type { BlockKey, Snapshot };
export const SNAPSHOT_URL = 'https://fammyfams.github.io/mthood-weather/data/snapshot.json';

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Reads the website's copy. Each block is checked on its own, so one broken block cannot blank the other eleven. */
export function readSnapshot(input: unknown, now: number): Snapshot {
  if (!isRecord(input) || !isRecord(input['blocks'])) throw new Error('Not a report');
  if (input['schemaVersion'] !== SCHEMA_VERSION) throw new Error('Unsupported report version');
  const generatedAt = String(input['generatedAt']);
  const made = Date.parse(generatedAt);
  if (!Number.isFinite(made) || made > now + CLOCK_SLACK) throw new Error('Bad report time');

  const blocks: Record<string, unknown> = {};
  for (const key of Object.keys(SnapshotBlocksSchema.shape) as BlockKey[]) {
    const parsed = SnapshotBlocksSchema.shape[key].safeParse(input['blocks'][key]);
    if (parsed.success && parsed.data) blocks[key] = parsed.data;
  }
  if (!Object.values(blocks).some(b => (b as { data: unknown }).data !== null)) throw new Error('No usable data in the report');
  return { schemaVersion: SCHEMA_VERSION, generatedAt, blocks: blocks as SnapshotBlocks };
}

/** Reads the report saved on this phone. Version 1.0 saved the website's copy without `from`. */
export function readSaved(input: unknown, now: number): Report {
  const snapshot = readSnapshot(input, now);
  const saved = isRecord(input) && isRecord(input['from']) ? input['from'] : {};
  const from: Report['from'] = {};
  for (const key of Object.keys(snapshot.blocks) as BlockKey[]) from[key] = saved[key] === 'live' ? 'live' : 'site';
  return { ...snapshot, from };
}
