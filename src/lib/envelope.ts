/**
 * The envelope every collected block travels in.
 *
 * A block is one source's contribution to the snapshot (Meadows' snow report,
 * the NWS forecast for Timberline, a SNOTEL station...). Collectors run
 * independently; one failing never blanks the others. When a collector fails,
 * the previous block is kept and marked stale instead of being dropped or
 * zeroed.
 */
import { z } from 'astro/zod';

/** Who published the number. Resort-reported and third-party figures are never mixed. */
export const Publisher = z.enum(['resort', 'government', 'nonprofit', 'third-party']);
export type Publisher = z.infer<typeof Publisher>;

/** Observed (measured), reported (a resort's own report), or forecast. */
export const DataKind = z.enum(['observed', 'reported', 'forecast']);
export type DataKind = z.infer<typeof DataKind>;

export const SourceMeta = z.object({
  id: z.string(),
  /** Display name, e.g. "Mt. Hood Meadows snow report". */
  name: z.string(),
  publisher: Publisher,
  kind: DataKind,
  /** Human page to link to for attribution and "see the source". */
  url: z.url(),
});
export type SourceMeta = z.infer<typeof SourceMeta>;

export const BlockStatus = z.enum([
  /** Collected this run and validated. */
  'ok',
  /** This run failed; `data` is the last good copy. */
  'stale',
  /** Never collected successfully (or source does not publish it now). */
  'unavailable',
]);
export type BlockStatus = z.infer<typeof BlockStatus>;

export function blockSchema<T extends z.ZodType>(data: T) {
  return z.object({
    source: SourceMeta,
    status: BlockStatus,
    /** ISO time the source says the data is from (report time, observation time). Null if it gives none. */
    sourceUpdatedAt: z.string().nullable(),
    /** ISO time the collector last fetched and validated this block. */
    collectedAt: z.string().nullable(),
    /** ISO time of the last attempt, successful or not. */
    attemptedAt: z.string(),
    /** Short, user-safe reason the last attempt failed. */
    error: z.string().nullable(),
    data: data.nullable(),
  });
}

export type Block<T> = {
  source: SourceMeta;
  status: BlockStatus;
  sourceUpdatedAt: string | null;
  collectedAt: string | null;
  attemptedAt: string;
  error: string | null;
  data: T | null;
};

/** What a collector returns for one block on one run. */
export type CollectResult<T> =
  | { ok: true; data: T; sourceUpdatedAt: string | null }
  | { ok: false; error: string };

/**
 * Combine this run's result with the previous block (last known good).
 * Failures keep the previous data and say so; they never produce zeros.
 */
export function mergeBlock<T>(
  source: SourceMeta,
  result: CollectResult<T>,
  previous: Block<T> | undefined,
  now: string,
): Block<T> {
  if (result.ok) {
    return {
      source,
      status: 'ok',
      sourceUpdatedAt: result.sourceUpdatedAt,
      collectedAt: now,
      attemptedAt: now,
      error: null,
      data: result.data,
    };
  }
  if (previous && previous.data !== null) {
    return {
      ...previous,
      source,
      status: 'stale',
      attemptedAt: now,
      error: result.error,
    };
  }
  return {
    source,
    status: 'unavailable',
    sourceUpdatedAt: null,
    collectedAt: null,
    attemptedAt: now,
    error: result.error,
    data: null,
  };
}
