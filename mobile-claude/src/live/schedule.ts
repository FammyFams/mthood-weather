/** Which sources are due for a check. Pure: no timers, no Date.now(). */

export type SourceName = 'timberline' | 'meadows' | 'nws-timberline' | 'nws-meadows' | 'nws-alerts' | 'snotel' | 'roads' | 'freezing';
/** The last try of one source: when it started (ms) and whether it gave good data. */
export type Tries = Partial<Record<SourceName, { at: number; ok: boolean }>>;

const MIN = 60_000;
/** Check each source at most this often while the app is open. */
export const EVERY: Record<SourceName, number> = {
  'nws-alerts': 5 * MIN, roads: 10 * MIN, timberline: 15 * MIN, meadows: 15 * MIN,
  'nws-timberline': 15 * MIN, 'nws-meadows': 15 * MIN, snotel: 30 * MIN, freezing: 60 * MIN,
};
/** After a failure, wait this long. */
export const RETRY_AFTER = 5 * MIN;
/** Even when the person asks, no source is checked more often than this. Timberline asks for 10 seconds between requests. */
export const MIN_GAP = 15_000;

/** `asked` is true for a pull or a tap on Refresh. Keeps the order of EVERY. */
export function due(tries: Tries, now: number, asked: boolean): SourceName[] {
  return (Object.keys(EVERY) as SourceName[]).filter(name => {
    const last = tries[name];
    // A last try in the future means the phone's clock was moved.
    if (!last || last.at > now) return true;
    const wait = !last.ok ? RETRY_AFTER : asked ? MIN_GAP : EVERY[name];
    return now - last.at >= wait;
  });
}
