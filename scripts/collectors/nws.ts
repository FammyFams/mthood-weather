/**
 * National Weather Service (api.weather.gov), Portland office (PQR).
 * Public domain, no key. The API asks for an identifying User-Agent.
 *
 * Two requests per point: the raw gridpoint (numbers, ISO-duration series) and
 * the text forecast (the forecaster's words). The hourly-forecast endpoint is
 * skipped because the gridpoint already holds everything it has, and more.
 */
import { fetchJson } from '../lib/http.ts';
import { fromUnitCode, mToFt, pacificYmd } from '../../src/lib/units.ts';
import type { CollectResult } from '../../src/lib/envelope.ts';
import {
  PointForecast,
  WeatherAlerts,
  type ForecastDay,
  type ForecastHour,
  type ForecastPeriod,
  type WeatherAlert,
} from '../../src/lib/schema/forecast.ts';

const API = 'https://api.weather.gov';
const HOUR = 3_600_000;
/** Hours kept at hourly resolution on the page. Days use the full grid (about 7 days). */
const KEEP_HOURS = 72;

interface GridSeries {
  uom?: string;
  values: { validTime: string; value: unknown }[];
}

/** "PT1H" / "P1DT6H" / "PT30M" -> milliseconds. */
export function isoDurationMs(d: string): number {
  const m = d.match(/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?$/);
  if (!m) return HOUR;
  const [, days, hours, mins] = m;
  return (Number(days ?? 0) * 24 + Number(hours ?? 0)) * HOUR + Number(mins ?? 0) * 60_000;
}

/**
 * Spread a gridpoint series onto hour starts. Intensive values (temperature,
 * wind) repeat across their interval; accumulations (snow, rain) are divided
 * evenly across it so daily sums stay correct.
 */
export function expandSeries(
  series: GridSeries | undefined,
  mode: 'repeat' | 'accumulate',
): Map<number, number> {
  const out = new Map<number, number>();
  if (!series) return out;
  for (const { validTime, value } of series.values) {
    if (typeof value !== 'number' || !Number.isFinite(value)) continue;
    const [startIso, dur = 'PT1H'] = validTime.split('/');
    const start = Date.parse(startIso ?? '');
    if (!Number.isFinite(start)) continue;
    const hours = Math.max(1, Math.round(isoDurationMs(dur) / HOUR));
    const v = fromUnitCode(value, series.uom);
    if (v === null) continue;
    for (let h = 0; h < hours; h++) {
      out.set(start + h * HOUR, mode === 'accumulate' ? v / hours : v);
    }
  }
  return out;
}

interface WeatherCond {
  coverage: string | null;
  weather: string | null;
  intensity: string | null;
}

function describeWeather(value: unknown): string | null {
  if (!Array.isArray(value)) return null;
  const parts = (value as WeatherCond[])
    .filter((w) => w && w.weather)
    .map((w) => {
      const kind = (w.weather ?? '').replace(/_/g, ' ');
      const intensity = w.intensity && w.intensity !== 'none' ? `${w.intensity.replace(/_/g, ' ')} ` : '';
      return `${intensity}${kind}`;
    });
  if (parts.length === 0) return null;
  const s = [...new Set(parts)].join(', ');
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function weatherByHour(series: GridSeries | undefined): Map<number, string> {
  const out = new Map<number, string>();
  if (!series) return out;
  for (const { validTime, value } of series.values) {
    const [startIso, dur = 'PT1H'] = validTime.split('/');
    const start = Date.parse(startIso ?? '');
    const text = describeWeather(value);
    if (!Number.isFinite(start) || !text) continue;
    const hours = Math.max(1, Math.round(isoDurationMs(dur) / HOUR));
    for (let h = 0; h < hours; h++) out.set(start + h * HOUR, text);
  }
  return out;
}

const r1 = (v: number | null | undefined) => (v == null ? null : Math.round(v * 10) / 10);
const r0 = (v: number | null | undefined) => (v == null ? null : Math.round(v));
const r2 = (v: number | null | undefined) => (v == null ? null : Math.round(v * 100) / 100);

export function buildHours(props: Record<string, GridSeries | undefined>, now: number): ForecastHour[] {
  const temp = expandSeries(props['temperature'], 'repeat');
  const feels = expandSeries(props['apparentTemperature'], 'repeat');
  const wind = expandSeries(props['windSpeed'], 'repeat');
  const gust = expandSeries(props['windGust'], 'repeat');
  const dir = expandSeries(props['windDirection'], 'repeat');
  const pop = expandSeries(props['probabilityOfPrecipitation'], 'repeat');
  const rh = expandSeries(props['relativeHumidity'], 'repeat');
  const vis = expandSeries(props['visibility'], 'repeat'); // feet after conversion
  const sky = expandSeries(props['skyCover'], 'repeat');
  const snowLevel = expandSeries(props['snowLevel'], 'repeat');
  const snow = expandSeries(props['snowfallAmount'], 'accumulate');
  const qpf = expandSeries(props['quantitativePrecipitation'], 'accumulate');
  const wx = weatherByHour(props['weather']);

  const startHour = Math.floor(now / HOUR) * HOUR;
  const times = [...temp.keys()].filter((t) => t >= startHour).sort((a, b) => a - b);
  return times.map((t) => {
    const visFt = vis.get(t);
    return {
      time: new Date(t).toISOString(),
      tempF: r0(temp.get(t)),
      feelsLikeF: r0(feels.get(t)),
      windMph: r0(wind.get(t)),
      gustMph: r0(gust.get(t)),
      windDeg: r0(dir.get(t)),
      popPct: r0(pop.get(t)),
      humidityPct: r0(rh.get(t)),
      visibilityMi: visFt == null ? null : r1(visFt / 5280),
      skyCoverPct: r0(sky.get(t)),
      snowLevelFt: snowLevel.has(t) ? Math.round((snowLevel.get(t) ?? 0) / 100) * 100 : null,
      // Unrounded here so daily sums are exact; roundHour() rounds for storage.
      snowIn: snow.has(t) ? (snow.get(t) ?? null) : null,
      precipIn: qpf.has(t) ? (qpf.get(t) ?? null) : null,
      weather: wx.get(t) ?? null,
    };
  });
}

/** Round accumulations for storage, after days have been summed from the exact values. */
export const roundHour = (h: ForecastHour): ForecastHour => ({ ...h, snowIn: r2(h.snowIn), precipIn: r2(h.precipIn) });

function maxOf(xs: (number | null)[]): number | null {
  const v = xs.filter((x): x is number => x !== null);
  return v.length ? Math.max(...v) : null;
}
function minOf(xs: (number | null)[]): number | null {
  const v = xs.filter((x): x is number => x !== null);
  return v.length ? Math.min(...v) : null;
}
function sumOf(xs: (number | null)[]): number | null {
  const v = xs.filter((x): x is number => x !== null);
  return v.length ? Math.round(v.reduce((a, b) => a + b, 0) * 10) / 10 : null;
}

export function buildDays(hours: ForecastHour[]): ForecastDay[] {
  const byDay = new Map<string, ForecastHour[]>();
  for (const h of hours) {
    const key = pacificYmd(h.time);
    const list = byDay.get(key) ?? [];
    list.push(h);
    byDay.set(key, list);
  }
  return [...byDay.entries()].map(([date, hs]) => ({
    date,
    highF: maxOf(hs.map((h) => h.tempF)),
    lowF: minOf(hs.map((h) => h.tempF)),
    snowIn: sumOf(hs.map((h) => h.snowIn)),
    precipIn: sumOf(hs.map((h) => h.precipIn)),
    popMaxPct: maxOf(hs.map((h) => h.popPct)),
    windMaxMph: maxOf(hs.map((h) => h.windMph)),
    gustMaxMph: maxOf(hs.map((h) => h.gustMph)),
    snowLevelMinFt: minOf(hs.map((h) => h.snowLevelFt)),
    snowLevelMaxFt: maxOf(hs.map((h) => h.snowLevelFt)),
    complete: hs.length >= 23,
  }));
}

interface NwsPeriod {
  name: string;
  startTime: string;
  endTime: string;
  isDaytime: boolean;
  temperature: number | null;
  temperatureUnit: string;
  windSpeed: string | null;
  windDirection: string | null;
  probabilityOfPrecipitation?: { value: number | null };
  shortForecast: string;
  detailedForecast: string;
}

function buildPeriods(periods: NwsPeriod[]): ForecastPeriod[] {
  return periods.map((p) => ({
    name: p.name,
    startTime: p.startTime,
    endTime: p.endTime,
    isDaytime: p.isDaytime,
    tempF:
      p.temperature == null ? null : p.temperatureUnit === 'C' ? Math.round((p.temperature * 9) / 5 + 32) : p.temperature,
    windText: p.windSpeed ? `${p.windDirection ?? ''} ${p.windSpeed}`.trim() : null,
    popPct: p.probabilityOfPrecipitation?.value ?? null,
    shortForecast: p.shortForecast,
    detailedForecast: p.detailedForecast,
  }));
}

export async function collectPointForecast(
  office: string,
  x: number,
  y: number,
  now = Date.now(),
): Promise<CollectResult<PointForecast>> {
  try {
    const base = `${API}/gridpoints/${office}/${x},${y}`;
    const grid = await fetchJson<{
      properties: Record<string, unknown> & { updateTime?: string; elevation?: { value: number } };
    }>(base, { accept: 'application/geo+json' });
    const text = await fetchJson<{ properties: { periods: NwsPeriod[]; updated?: string } }>(`${base}/forecast`, {
      accept: 'application/geo+json',
    });
    const props = grid.properties as Record<string, GridSeries | undefined>;
    const allHours = buildHours(props, now);
    if (allHours.length < 24) return { ok: false, error: 'NWS grid returned less than a day of hours' };
    const data = PointForecast.parse({
      gridId: `${office}/${x},${y}`,
      gridElevationFt: mToFt(grid.properties.elevation?.value),
      hours: allHours.slice(0, KEEP_HOURS).map(roundHour),
      days: buildDays(allHours),
      periods: buildPeriods(text.properties.periods ?? []),
    });
    return { ok: true, data, sourceUpdatedAt: grid.properties.updateTime ?? text.properties.updated ?? null };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'NWS request failed' };
  }
}

export async function collectAlerts(lat: number, lon: number): Promise<CollectResult<WeatherAlert[]>> {
  try {
    const res = await fetchJson<{ updated?: string; features: { properties: Record<string, unknown> }[] }>(
      `${API}/alerts/active?point=${lat},${lon}`,
      { accept: 'application/geo+json' },
    );
    const str = (v: unknown) => (typeof v === 'string' && v.length ? v : null);
    const alerts = WeatherAlerts.parse(
      res.features.map(({ properties: p }) => ({
        id: String(p['id'] ?? ''),
        event: String(p['event'] ?? 'Alert'),
        headline: str(p['headline']),
        severity: str(p['severity']),
        onset: str(p['onset']) ?? str(p['effective']),
        ends: str(p['ends']) ?? str(p['expires']),
        areaDesc: str(p['areaDesc']),
        url: str(p['@id']) ?? str(p['id']),
      })),
    );
    return { ok: true, data: alerts, sourceUpdatedAt: res.updated ?? null };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'NWS alerts request failed' };
  }
}
