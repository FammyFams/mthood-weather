import type { ForecastHour } from './model/schema/forecast.ts';
import type { ResortReport } from './model/schema/resort.ts';

const LAT = 45.3311, LON = -121.69;
const RAD = Math.PI / 180;

/** Height of the sun over Mt. Hood in degrees; negative is below the horizon. Good to about half a degree. */
export function sunAltitude(ms: number): number {
  const d = ms / 86_400_000 + 2440587.5 - 2451545;
  const g = (357.529 + 0.98560028 * d) * RAD;
  const lon = (280.459 + 0.98564736 * d + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD;
  const tilt = 23.439 * RAD;
  const dec = Math.asin(Math.sin(tilt) * Math.sin(lon));
  const ra = Math.atan2(Math.cos(tilt) * Math.sin(lon), Math.cos(lon));
  const hourAngle = (280.46062 + 360.98564737 * d + LON) * RAD - ra;
  return Math.asin(Math.sin(LAT * RAD) * Math.sin(dec) + Math.cos(LAT * RAD) * Math.cos(dec) * Math.cos(hourAngle)) / RAD;
}

type Rgb = [number, number, number];
const SKY: { alt: number; top: Rgb; low: Rgb }[] = [
  { alt: -14, top: [11, 21, 26], low: [31, 52, 61] },
  { alt: -6, top: [24, 44, 58], low: [104, 104, 108] },
  { alt: -1, top: [52, 84, 102], low: [212, 160, 126] },
  { alt: 6, top: [112, 158, 178], low: [230, 210, 188] },
  { alt: 16, top: [134, 180, 199], low: [214, 228, 231] },
];
const css = (c: Rgb) => `rgb(${c.map(Math.round).join(', ')})`;
const light = (c: Rgb) => {
  const [r, g, b] = c.map(v => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** Sky colours for a moment, and whichever ink reads better on the top of it. */
export function skyAt(ms: number): { top: string; low: string; ink: string; night: boolean } {
  const alt = sunAltitude(ms);
  const next = SKY.findIndex(s => s.alt > alt);
  const b = SKY[next === -1 ? SKY.length - 1 : next]!;
  const a = SKY[next === -1 ? SKY.length - 1 : Math.max(0, next - 1)]!;
  const t = a === b ? 0 : (alt - a.alt) / (b.alt - a.alt);
  const mix = (x: Rgb, y: Rgb) => x.map((v, i) => v + (y[i]! - v) * t) as Rgb;
  const top = mix(a.top, b.top);
  return { top: css(top), low: css(mix(a.low, b.low)), ink: light(top) > 0.19 ? '#0c1315' : '#ffffff', night: alt < -4 };
}

/** One shared forecast level for the picture: the mean of the two grid cells to the nearest 100 ft. */
export function sharedLevel(levels: (number | null | undefined)[]): number | null {
  const known = levels.filter((v): v is number => v != null);
  return known.length ? Math.round(known.reduce((a, b) => a + b, 0) / known.length / 100) * 100 : null;
}

/** Bottom and top of the picture in feet. The bottom is well below the foot of the mountain, because winter snow levels are. */
export const FLOOR_FT = 2000, TOP_FT = 11700;

/** Points from the top of a picture `height` tall. */
export const yOf = (ft: number, height: number) => height - ((ft - FLOOR_FT) / (TOP_FT - FLOOR_FT)) * height;

/** Where the snow line is drawn. Outside the picture it waits at the edge and `off` says which way it went. */
export function snowLine(level: number, height: number): { y: number; off: 'above' | 'below' | null } {
  return { y: Math.min(height, Math.max(0, yOf(level, height))), off: level > TOP_FT ? 'above' : level < FLOOR_FT ? 'below' : null };
}

/** Lowest and highest places the resort itself publishes a reading for. */
export function measuredRange(report: ResortReport | null | undefined): [number, number] | null {
  const ft = [...(report?.stations ?? []), ...(report?.snow.depths ?? [])].map(p => p.elevationFt).filter((v): v is number => v != null);
  return ft.length ? [Math.min(...ft), Math.max(...ft)] : null;
}

/** What the snow level means for the two bases, in words. */
export function levelMeaning(sites: { name: string; level: number | null | undefined; base: number | null | undefined }[]): string {
  const known = sites.filter((s): s is { name: string; level: number; base: number } => s.level != null && s.base != null);
  if (known.length === 0) {
    return sites.some(s => s.level != null) ? 'No resort elevation to compare it with right now' : 'Snow level not in the forecast for this hour';
  }
  const of = (name: string) => name + (name.endsWith('s') ? '’' : '’s');
  const rain = known.filter(s => s.level > s.base).map(s => s.name);
  if (rain.length === 0) return known.length > 1 ? 'Below both bases: cold enough for snow' : `Below ${of(known[0]!.name)} base: cold enough for snow`;
  return rain.length === known.length && known.length > 1 ? 'Above both bases: too warm for snow there' : `Above ${of(rain[0]!)} base: too warm for snow there`;
}

export type Moment = { time: string; timberline: ForecastHour | null; meadows: ForecastHour | null };

/** Line up the two forecasts by clock time, so a missing hour in one never shifts the other. */
export function alignHours(timberline: ForecastHour[], meadows: ForecastHour[]): Moment[] {
  const at = new Map<number, Moment>();
  const add = (hours: ForecastHour[], key: 'timberline' | 'meadows') => {
    for (const h of hours) {
      const ms = Date.parse(h.time);
      const moment = at.get(ms) ?? { time: h.time, timberline: null, meadows: null };
      moment[key] = h;
      at.set(ms, moment);
    }
  };
  add(timberline, 'timberline');
  add(meadows, 'meadows');
  return [...at.entries()].sort((a, b) => a[0] - b[0]).map(([, m]) => m);
}
