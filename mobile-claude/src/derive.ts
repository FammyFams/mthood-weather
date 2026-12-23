import type { Block } from './model/envelope.ts';
import type { OpStatus } from './model/schema/resort.ts';

/** Pure helpers that turn the snapshot into what the screens say. No React, no Date.now(). */

export type ChainRule = 'required' | 'carry' | 'none' | 'unknown';
export type Freshness = 'fresh' | 'stale' | 'missing';
export type LiftCounts = Record<OpStatus, number> & { total: number };

/** Hours that have not finished yet. An hour runs for 60 minutes from its time. */
export function upcoming<T extends { time: string }>(hours: T[], now: number): T[] {
  return hours.filter(hour => Date.parse(hour.time) + 60 * 60_000 > now);
}

/** Snow over the first n hours, to a tenth of an inch. Null unless all n hours have a value. */
export function snowTotal(hours: { snowIn: number | null }[], n: number): number | null {
  const first = hours.slice(0, n);
  if (first.length < n) return null;
  let total = 0;
  for (const hour of first) {
    if (hour.snowIn === null) return null;
    total += hour.snowIn;
  }
  return Math.round(total * 10) / 10;
}

export function liftCounts(lifts: { status: OpStatus }[]): LiftCounts {
  const counts: LiftCounts = { open: 0, scheduled: 0, hold: 0, closed: 0, unknown: 0, total: lifts.length };
  for (const lift of lifts) counts[lift.status] += 1;
  return counts;
}

/** One line for the lifts: "2 of 3 open, 1 on hold". */
export function liftLine(lifts: { status: OpStatus }[] | null | undefined): string {
  if (!lifts || lifts.length === 0) return 'Not reported';
  const { open, scheduled, hold, unknown, total } = liftCounts(lifts);
  if (open === 0 && scheduled === 0 && hold === 0) {
    return unknown > 0 ? 'Not reported' : `All ${total} closed`;
  }
  if (open > 0) {
    return hold > 0 ? `${open} of ${total} open, ${hold} on hold` : `${open} of ${total} open`;
  }
  if (scheduled > 0) {
    return hold > 0 ? `${scheduled} of ${total} scheduled, ${hold} on hold` : `${scheduled} of ${total} scheduled`;
  }
  return `${hold} of ${total} on hold`;
}

/** Sorts ODOT's chain wording. Anything unclear is 'unknown', and the screen shows ODOT's own words. */
export function chainRule(text: string | null | undefined): ChainRule {
  if (text === null || text === undefined) return 'unknown';
  const lower = text.toLowerCase();
  if (lower.includes('not required')) return 'unknown';
  if (lower.includes('chains required')) return 'required';
  if (lower.includes('carry chains')) return 'carry';
  if (lower.includes('no chain restrictions') || lower.includes('no restrictions') || lower === 'none') return 'none';
  return 'unknown';
}

/** Stale when marked so, or when last collected over 90 minutes ago. */
export function freshness(block: Pick<Block<unknown>, 'status' | 'data' | 'collectedAt'> | undefined, now: number): Freshness {
  if (!block) return 'missing';
  if (block.status === 'unavailable' || block.data === null) return 'missing';
  if (block.status === 'stale') return 'stale';
  const collectedAt = block.collectedAt === null ? Number.NaN : Date.parse(block.collectedAt);
  if (Number.isNaN(collectedAt) || now - collectedAt > 90 * 60_000) return 'stale';
  return 'fresh';
}

export function agoText(time: string | null | undefined, now: number): string {
  if (time === null || time === undefined) return 'time unknown';
  const parsed = Date.parse(time);
  if (Number.isNaN(parsed)) return 'time unknown';
  const minutes = Math.floor((now - parsed) / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `${hours} h ago`;
  return `${Math.floor(hours / 24)} days ago`;
}

/** Top of the snow chart in inches: the largest value rounded up to an even number, at least 6. */
export function snowScale(values: (number | null)[]): number {
  let largest = 0;
  for (const value of values) {
    if (value !== null && value > largest) largest = value;
  }
  let top = Math.ceil(largest);
  if (top % 2 !== 0) top += 1;
  return Math.max(6, top);
}

/** "Today" or "Thu 24" for a YYYY-MM-DD date. */
export function dayLabel(date: string, today: string): string {
  if (date === today) return 'Today';
  const day = new Date(`${date}T12:00:00Z`);
  const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return `${names[day.getUTCDay()]} ${day.getUTCDate()}`;
}
