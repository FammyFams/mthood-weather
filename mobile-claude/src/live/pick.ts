import type { Block } from '../model/envelope.ts';
import type { BlockKey, Snapshot, SnapshotBlocks } from '../model/schema/snapshot.ts';

/** Where a block on screen came from: the source itself, or the website's copy. */
export type Origin = 'live' | 'site';
/** What the app shows. The same shape as the website's report, plus where each block came from. */
export type Report = Snapshot & { from: Partial<Record<BlockKey, Origin>> };

/** A phone clock can be a little off. Anything further in the future than this is not trusted. */
export const CLOCK_SLACK = 5 * 60_000;

/** True when `next` should replace `current`. Data beats no data; then the newer collectedAt wins; a tie keeps `current`. */
export function isBetter(next: Block<unknown> | undefined, current: Block<unknown> | undefined, now: number): boolean {
  if (next === undefined) return false;
  if (current === undefined) return true;
  const nextHasData = next.data !== null;
  const currentHasData = current.data !== null;
  if (nextHasData !== currentHasData) return nextHasData;
  const nextTime = collectedTime(next, now);
  if (nextTime === null) return false;
  const currentTime = collectedTime(current, now);
  if (currentTime === null) return true;
  return nextTime > currentTime;
}

/**
 * Fold new blocks into the report on screen, one block at a time. A block with no data never
 * replaces one that has some. generatedAt becomes the newest collectedAt of any block with data,
 * or stays as it was when there is none. Never changes its inputs.
 */
export function fold(current: Report | null, blocks: Partial<SnapshotBlocks>, origin: Origin, now: number): Report {
  const merged: { [K in BlockKey]?: Block<unknown> } = { ...current?.blocks };
  const from: Report['from'] = { ...current?.from };

  for (const key of Object.keys(blocks) as BlockKey[]) {
    const incoming = blocks[key];
    if (incoming === undefined) continue;
    if (isBetter(incoming, merged[key], now)) {
      merged[key] = incoming;
      from[key] = origin;
    }
  }

  let newest: number | null = null;
  for (const block of Object.values(merged)) {
    if (block === undefined || block.data === null) continue;
    const time = collectedTime(block, now);
    if (time !== null && (newest === null || time > newest)) newest = time;
  }

  return {
    schemaVersion: current?.schemaVersion ?? 1,
    generatedAt: newest !== null ? new Date(newest).toISOString() : current?.generatedAt ?? new Date(now).toISOString(),
    blocks: merged as SnapshotBlocks,
    from,
  };
}

/** When the block was collected, in ms. Null when missing, unreadable or too far in the future to trust. */
function collectedTime(block: Block<unknown>, now: number): number | null {
  if (block.collectedAt === null) return null;
  const time = Date.parse(block.collectedAt);
  if (Number.isNaN(time) || time > now + CLOCK_SLACK) return null;
  return time;
}
