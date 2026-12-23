import type { Block } from './model/envelope.ts';
import type { OpStatus } from './model/schema/resort.ts';

/** Pure helpers that turn the snapshot into what the screens say. No React, no Date.now(). */

export type ChainRule = 'required' | 'carry' | 'none' | 'unknown';
export type Freshness = 'fresh' | 'stale' | 'missing';
export type LiftCounts = Record<OpStatus, number> & { total: number };

const todo = (): never => { throw new Error('not implemented'); };

/** Hours that have not finished yet. An hour runs for 60 minutes from its time. */
export function upcoming<T extends { time: string }>(hours: T[], now: number): T[] { return todo(); }

/** Snow over the first n hours, to a tenth of an inch. Null unless all n hours have a value. */
export function snowTotal(hours: { snowIn: number | null }[], n: number): number | null { return todo(); }

export function liftCounts(lifts: { status: OpStatus }[]): LiftCounts { return todo(); }

/** One line for the lifts: "2 of 3 open, 1 on hold". */
export function liftLine(lifts: { status: OpStatus }[] | null | undefined): string { return todo(); }

/** Sorts ODOT's chain wording. Anything unclear is 'unknown', and the screen shows ODOT's own words. */
export function chainRule(text: string | null | undefined): ChainRule { return todo(); }

/** Stale when marked so, or when last collected over 90 minutes ago. */
export function freshness(block: Pick<Block<unknown>, 'status' | 'data' | 'collectedAt'> | undefined, now: number): Freshness { return todo(); }

export function agoText(time: string | null | undefined, now: number): string { return todo(); }

/** Top of the snow chart in inches: the largest value rounded up to an even number, at least 6. */
export function snowScale(values: (number | null)[]): number { return todo(); }

/** "Today" or "Thu 24" for a YYYY-MM-DD date. */
export function dayLabel(date: string, today: string): string { return todo(); }
