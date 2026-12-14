/** Small presentation helpers. Everything here is pure and derived from the snapshot. */
import type { Block } from './envelope.ts';
import type { OpStatus, Operations, Trail } from './schema/resort.ts';
import type { PointForecast } from './schema/forecast.ts';
import { snapshot } from './data.ts';

/** A block older than this (since its last successful collection) is flagged even if "ok". */
export const STALE_AFTER_MIN = 90;

export type Freshness = 'fresh' | 'stale' | 'unavailable';

export function freshness(block: Block<unknown> | undefined, now = new Date(snapshot.generatedAt)): Freshness {
  if (!block || block.data === null) return 'unavailable';
  if (block.status === 'stale') return 'stale';
  if (block.collectedAt && now.getTime() - Date.parse(block.collectedAt) > STALE_AFTER_MIN * 60_000) return 'stale';
  return 'fresh';
}

export function count<T extends { status: OpStatus | null }>(items: T[], status: OpStatus): number {
  return items.filter((i) => i.status === status).length;
}

export interface OpsSummary {
  liftsOpen: number;
  liftsScheduled: number;
  liftsHold: number;
  liftsTotal: number;
  /** Null when the resort does not publish run status. */
  runsOpen: number | null;
  runsTotal: number | null;
  groomed: number;
}

export function summarizeOps(ops: Operations): OpsSummary {
  const statusRuns = ops.trailsComplete ? ops.trails : null;
  return {
    liftsOpen: count(ops.lifts, 'open'),
    liftsScheduled: count(ops.lifts, 'scheduled'),
    liftsHold: count(ops.lifts, 'hold'),
    liftsTotal: ops.lifts.length,
    runsOpen: statusRuns ? count(statusRuns, 'open') : null,
    runsTotal: statusRuns ? statusRuns.length : null,
    groomed: ops.trails.filter((t: Trail) => t.groomed === true).length,
  };
}

/** Snow forecast for the next n hours, only when every requested hour has a snowfall value. */
export function snowNextHours(f: PointForecast, hours: number): number | null {
  const vals = f.hours.slice(0, hours).map((h) => h.snowIn);
  if (vals.length !== hours) return null;
  let total = 0;
  for (const value of vals) {
    if (value === null) return null;
    total += value;
  }
  return Math.round(total * 10) / 10;
}

export function snowLevelRange(f: PointForecast, hours: number): [number, number] | null {
  const v = f.hours
    .slice(0, hours)
    .map((h) => h.snowLevelFt)
    .filter((x): x is number => x !== null);
  return v.length ? [Math.min(...v), Math.max(...v)] : null;
}

export const fmtFt = (n: number) => `${n.toLocaleString('en-US')}`;

export const STATUS_LABEL: Record<OpStatus, string> = {
  open: 'Open',
  scheduled: 'Scheduled',
  hold: 'On hold',
  closed: 'Closed',
  unknown: 'Unknown',
};
