/**
 * Unit conversion and Pacific-time formatting shared by collectors and pages.
 * Everything is stored in US customary units (inches, °F, mph, feet), the units
 * both resorts and the NWS Portland office publish in, so most values pass
 * through unconverted. Null stays null: a missing value is never turned into 0.
 */

export const TZ = 'America/Los_Angeles';

type N = number | null | undefined;

const round = (v: number, places: number) => {
  const f = 10 ** places;
  return Math.round(v * f) / f;
};

export const cToF = (c: N): number | null => (c == null || !Number.isFinite(c) ? null : round((c * 9) / 5 + 32, 1));
export const mmToIn = (mm: N): number | null => (mm == null || !Number.isFinite(mm) ? null : round(mm / 25.4, 2));
export const cmToIn = (cm: N): number | null => (cm == null || !Number.isFinite(cm) ? null : round(cm / 2.54, 1));
export const mToFt = (m: N): number | null => (m == null || !Number.isFinite(m) ? null : Math.round(m * 3.28084));
export const kmhToMph = (k: N): number | null => (k == null || !Number.isFinite(k) ? null : round(k / 1.609344, 1));
export const msToMph = (ms: N): number | null => (ms == null || !Number.isFinite(ms) ? null : round(ms * 2.236936, 1));

/** Convert a value expressed in a WMO / NWS unit code (e.g. "wmoUnit:degC") to our storage unit. */
export function fromUnitCode(value: N, unitCode: string | undefined): number | null {
  if (value == null || !Number.isFinite(value)) return null;
  const code = (unitCode ?? '').replace(/^wmoUnit:/, '');
  switch (code) {
    case 'degC':
      return cToF(value);
    case 'degF':
      return round(value, 1);
    case 'mm':
      return mmToIn(value);
    case 'cm':
      return cmToIn(value);
    case 'm':
      return mToFt(value);
    case 'km_h-1':
      return kmhToMph(value);
    case 'm_s-1':
      return msToMph(value);
    case 'percent':
    case 'degree_(angle)':
      return round(value, 0);
    default:
      return value;
  }
}

/** Parse a number out of loosely formatted resort text: '12"', '12 in', '-', 'N/A'. */
export function parseLooseNumber(input: unknown): number | null {
  if (typeof input === 'number') return Number.isFinite(input) ? input : null;
  if (typeof input !== 'string') return null;
  const m = input.replace(/,/g, '').match(/-?\d+(?:\.\d+)?/);
  if (!m) return null;
  const v = Number(m[0]);
  return Number.isFinite(v) ? v : null;
}

const COMPASS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
export function degreesToCompass(deg: N): string | null {
  if (deg == null || !Number.isFinite(deg)) return null;
  return COMPASS[Math.round((((deg % 360) + 360) % 360) / 22.5) % 16] ?? null;
}

// ---------- Pacific time ----------

/** Minutes from UTC in Oregon at an instant: -420 in daylight time, -480 in standard time. US rules since 2007, no Intl, because phones differ. */
export function pacificOffsetMinutes(at: Date): number {
  const year = at.getUTCFullYear();
  // Day-of-month of the nth Sunday of a UTC month (month is 0-based).
  const sunday = (month: number, n: number) => 1 + ((7 - new Date(Date.UTC(year, month, 1)).getUTCDay()) % 7) + (n - 1) * 7;
  const daylightFrom = Date.UTC(year, 2, sunday(2, 2), 10); // Second Sunday of March, 10:00 UTC.
  const daylightTo = Date.UTC(year, 10, sunday(10, 1), 9); // First Sunday of November, 09:00 UTC.
  const t = at.getTime();
  return t >= daylightFrom && t < daylightTo ? -420 : -480;
}

const fmt = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-US', { timeZone: TZ, ...opts });
const timeFmt = fmt({ hour: 'numeric', minute: '2-digit' });
const dayFmt = fmt({ weekday: 'short', month: 'short', day: 'numeric' });
const weekdayFmt = fmt({ weekday: 'short' });
const hourFmt = fmt({ hour: 'numeric' });
const ymdFmt = fmt({ year: 'numeric', month: '2-digit', day: '2-digit' });

const toDate = (iso: string | Date) => (iso instanceof Date ? iso : new Date(iso));

/** "5:40 AM" */
export const pacificTime = (iso: string | Date) => timeFmt.format(toDate(iso));
/** "Sun, Dec 13" */
export const pacificDay = (iso: string | Date) => dayFmt.format(toDate(iso));
/** "Sun" */
export const pacificWeekday = (iso: string | Date) => weekdayFmt.format(toDate(iso));
/** "5 AM" */
export const pacificHour = (iso: string | Date) => hourFmt.format(toDate(iso));
/** "2026-12-13" in Pacific time, for grouping by local day. */
export function pacificYmd(iso: string | Date): string {
  const parts = ymdFmt.formatToParts(toDate(iso));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

/** "Sun, Dec 13, 5:40 AM", or "Today, 5:40 AM" / "Yesterday, ..." relative to `now`. */
export function pacificStamp(iso: string | Date, now: Date = new Date()): string {
  const d = toDate(iso);
  const day = pacificYmd(d);
  const today = pacificYmd(now);
  const yesterday = pacificYmd(new Date(now.getTime() - 86_400_000));
  const label = day === today ? 'Today' : day === yesterday ? 'Yesterday' : pacificDay(d);
  return `${label}, ${pacificTime(d)}`;
}

/** "12 min ago", "3 h ago", "2 days ago". */
export function ago(iso: string | Date, now: Date = new Date()): string {
  const mins = Math.round((now.getTime() - toDate(iso).getTime()) / 60_000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 48) return `${hours} h ago`;
  return `${Math.round(hours / 24)} days ago`;
}
