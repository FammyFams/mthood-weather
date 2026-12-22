import { Snapshot } from './model/schema/snapshot.ts';

import type { Snapshot as SnapshotType, BlockKey } from './model/schema/snapshot.ts';
export { Snapshot };

const MAX_FUTURE_MS = 5 * 60 * 1000;

export function parseReport(input: unknown, now = Date.now()): SnapshotType {
  const snapshot = Snapshot.parse(input);

  const generatedMs = new Date(snapshot.generatedAt).getTime();
  if (isNaN(generatedMs)) {
    throw new Error('Invalid generatedAt timestamp');
  }
  if (generatedMs > now + MAX_FUTURE_MS) {
    throw new Error('generatedAt is more than 5 minutes in the future');
  }

  const entries = Object.entries(snapshot.blocks) as [BlockKey, Record<string, unknown> | undefined][];
  const knownBlocks = entries.filter(([, block]) => block != null);
  if (knownBlocks.length === 0) {
    throw new Error('Snapshot contains zero known blocks');
  }

  for (const [, block] of knownBlocks) {
    if (block == null) continue;
    const source = block['source'] as { url: string } | undefined;
    if (source && !source.url.startsWith('https://')) {
      throw new Error(`Source URL does not start with https://: ${source.url}`);
    }
    const status = block['status'] as string;
    const data = block['data'];
    if (status === 'ok' && data == null) {
      throw new Error('Block with status "ok" must have non-null data');
    }
    if (status === 'unavailable' && data != null) {
      throw new Error('Block with status "unavailable" must have null data');
    }
  }

  return snapshot;
}

export function chooseReport(previous: SnapshotType | null, candidate: SnapshotType): SnapshotType {
  if (previous == null) {
    return candidate;
  }

  const candidateTime = new Date(candidate.generatedAt).getTime();
  const previousTime = new Date(previous.generatedAt).getTime();
  if (candidateTime < previousTime) {
    return previous;
  }

  const blocks = { ...candidate.blocks };

  const prevEntries = Object.entries(previous.blocks) as [BlockKey, Record<string, unknown> | undefined][];
  for (const [key, prevBlock] of prevEntries) {
    if (prevBlock == null) continue;
    const prevData = prevBlock['data'];
    if (prevData == null) continue;

    const incoming = blocks[key] as Record<string, unknown> | undefined;

    if (incoming == null) {
      Object.assign(blocks, { [key]: { ...prevBlock, status: 'stale' } });
    } else if (incoming['data'] == null) {
      Object.assign(blocks, { [key]: { ...prevBlock, status: 'stale' } });
    } else if (
      incoming['status'] === 'stale' &&
      incoming['collectedAt'] != null &&
      prevBlock['collectedAt'] != null &&
      (incoming['collectedAt'] as string) < (prevBlock['collectedAt'] as string)
    ) {
      Object.assign(blocks, { [key]: { ...prevBlock, status: 'stale' } });
    }
  }

  return { ...candidate, blocks };
}

export async function fetchReport(signal: AbortSignal): Promise<SnapshotType> {
  const response = await fetch(
    'https://fammyfams.github.io/mthood-weather/data/snapshot.json?t=' + Date.now(),
    { signal },
  );
  if (!response.ok) {
    throw new Error(`fetchReport failed: ${response.status} ${response.statusText}`);
  }
  const json: unknown = await response.json();
  return parseReport(json);
}