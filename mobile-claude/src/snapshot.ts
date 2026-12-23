import { SCHEMA_VERSION, SnapshotBlocksSchema } from './model/schema/snapshot.ts';
import type { BlockKey, Snapshot, SnapshotBlocks } from './model/schema/snapshot.ts';

export type { BlockKey, Snapshot };
export const SNAPSHOT_URL = 'https://fammyfams.github.io/mthood-weather/data/snapshot.json';

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Read a report and fold it into the last one we had. Each block is checked on its own, so
 * one malformed or newer-format block cannot blank the other eleven. A block that fails or
 * disappears keeps its last good copy, marked stale. Nothing is ever turned into a zero.
 */
export function readSnapshot(input: unknown, previous: Snapshot | null, now: number): Snapshot {
  if (!isRecord(input) || !isRecord(input['blocks'])) throw new Error('Not a report');
  if (input['schemaVersion'] !== SCHEMA_VERSION) throw new Error('Unsupported report version');
  const generatedAt = String(input['generatedAt']);
  const made = Date.parse(generatedAt);
  if (!Number.isFinite(made) || made > now + 5 * 60_000) throw new Error('Bad report time');
  // A cache on the way can serve an older copy than the one on the phone.
  if (previous && made < Date.parse(previous.generatedAt)) return previous;

  const blocks: Record<string, unknown> = {};
  let usable = 0;
  for (const key of Object.keys(SnapshotBlocksSchema.shape) as BlockKey[]) {
    const parsed = SnapshotBlocksSchema.shape[key].safeParse(input['blocks'][key]);
    const incoming = parsed.success ? parsed.data : undefined;
    const saved = previous?.blocks[key];
    if (incoming && incoming.data !== null) {
      blocks[key] = incoming;
      usable++;
    } else if (saved && saved.data !== null) blocks[key] = { ...saved, status: 'stale' };
    else if (incoming) blocks[key] = incoming;
  }
  if (usable === 0) throw new Error('No usable data in the report');
  return { schemaVersion: SCHEMA_VERSION, generatedAt, blocks: blocks as SnapshotBlocks };
}
