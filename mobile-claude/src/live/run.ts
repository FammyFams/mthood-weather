import { SnapshotBlocksSchema, type BlockKey, type SnapshotBlocks } from '../model/schema/snapshot.ts';
import { mergeBlock, type Block, type CollectResult, type SourceMeta } from '../model/envelope.ts';

/** The part of a website collector the app uses. */
export type Reader<N extends string = string> = {
  name: N;
  blocks: Partial<Record<BlockKey, SourceMeta>>;
  run(): Promise<Partial<Record<BlockKey, CollectResult<unknown>>>>;
};

/**
 * Run every reader at the same time. As each one ends, call `onDone` once with the blocks that came
 * back good (status 'ok', checked against the schema) and whether all of its blocks were good.
 * A reader that throws, sends bad data or takes longer than `timeoutMs` never affects the others,
 * and an answer that arrives after its timeout is ignored. Resolves when all have ended; never rejects.
 */
export async function runReaders<N extends string>(readers: Reader<N>[], options: {
  now: () => number;
  timeoutMs: number;
  onDone: (name: N, blocks: Partial<SnapshotBlocks>, ok: boolean) => void;
}): Promise<void> {
  await Promise.all(readers.map(reader => oneReader(reader, options.now, options.timeoutMs, options.onDone)));
}

/** One reader on its own: race its run against the clock, merge what came back, then hand it over. */
async function oneReader<N extends string>(
  reader: Reader<N>,
  now: () => number,
  timeoutMs: number,
  onDone: (name: N, blocks: Partial<SnapshotBlocks>, ok: boolean) => void,
): Promise<void> {
  const time = new Date(now()).toISOString();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timedOut = new Promise<'timeout'>(resolve => { timer = setTimeout(() => resolve('timeout'), timeoutMs); });
  let results: Partial<Record<BlockKey, CollectResult<unknown>>> | undefined;
  try {
    const outcome = await Promise.race([reader.run(), timedOut]);
    if (outcome !== 'timeout') results = outcome;
  } catch {
    // A reader that throws, even before its first await, simply has no answer.
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }

  const blocks: { [K in BlockKey]?: Block<unknown> } = {};
  let ok = results !== undefined;
  if (results !== undefined) {
    for (const key of Object.keys(reader.blocks) as BlockKey[]) {
      const source = reader.blocks[key];
      const result = results[key];
      if (!source || !result) { ok = false; continue; }
      const merged = mergeBlock(source, result, undefined, time);
      if (merged.status !== 'ok' || !SnapshotBlocksSchema.shape[key].safeParse(merged).success) { ok = false; continue; }
      blocks[key] = merged;
    }
  }

  try {
    onDone(reader.name, blocks as Partial<SnapshotBlocks>, ok);
  } catch {
    // A listener that falls over must not stop the other readers.
  }
}
