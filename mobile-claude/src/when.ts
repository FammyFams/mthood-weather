import { pacificDay, pacificTime } from './model/units.ts';
import { agoText } from './derive.ts';

/** Dates and times as the app writes them. Always Oregon time. */

/** "Wed, Dec 23, 1:11 AM". */
export function stamp(time: string | null | undefined): string {
  if (!time || Number.isNaN(Date.parse(time))) return 'Time unknown';
  return `${pacificDay(time)}, ${pacificTime(time)}`;
}

/** "Wed, Dec 23, 1:11 AM (7 h ago)". */
export function stampAgo(time: string | null | undefined, now: number): string {
  const text = stamp(time);
  return text === 'Time unknown' ? text : `${text} (${agoText(time, now)})`;
}

/** A calendar day "2026-12-24" as "Thu, Dec 24", or "Today, Wed, Dec 23" when it equals `today`. */
export function dayDate(date: string, today: string): string {
  // Noon UTC is early morning in Oregon on the same date.
  const day = pacificDay(`${date}T12:00:00Z`);
  return date === today ? `Today, ${day}` : day;
}
