/** Open-Meteo freezing-level forecast for the two resort reference points. */
import { z } from 'astro/zod';
import { fetchJson } from '../lib/http.ts';
import { mToFt } from '../../src/lib/units.ts';
import type { CollectResult } from '../../src/lib/envelope.ts';
import { FreezingForecast } from '../../src/lib/schema/conditions.ts';
import { RESORTS, RESORT_ORDER } from '../../src/lib/resorts.ts';

const API = 'https://api.open-meteo.com/v1/forecast';
const RawResponse = z.array(z.object({
  hourly: z.object({ time: z.array(z.string()), freezing_level_height: z.array(z.number().nullable()) }),
}));

/** `now` (ms) drops hours that have already passed; tests omit it to parse fixtures as-is. */
export function parseFreezing(raw: unknown, now?: number) {
  const fromHour = now === undefined ? -Infinity : Math.floor(now / 3_600_000) * 3_600_000;
  const points = RawResponse.parse(raw);
  if (points.length !== RESORT_ORDER.length) throw new Error('Open-Meteo did not return both resort forecast points');
  return FreezingForecast.parse(RESORT_ORDER.map((id, i) => {
    const hourly = points[i]!.hourly;
    if (hourly.time.length !== hourly.freezing_level_height.length) {
      throw new Error(`Open-Meteo returned mismatched hourly arrays for ${id}`);
    }
    const hours = hourly.time
      .map((time, hour) => {
        const iso = time.endsWith('Z') ? time : `${time}Z`;
        if (Number.isNaN(Date.parse(iso))) throw new Error(`Open-Meteo returned an invalid hour for ${id}`);
        return { time: iso, freezingLevelFt: mToFt(hourly.freezing_level_height[hour] ?? null) };
      })
      .filter((hour) => Date.parse(hour.time) >= fromHour)
      .slice(0, 72);
    if (hours.length === 0) throw new Error(`Open-Meteo returned no current or future hours for ${id}`);
    return { resortId: id, name: RESORTS[id].name, hours };
  }));
}

export async function collectFreezing(): Promise<CollectResult<unknown>> {
  try {
    const query = new URLSearchParams({
      latitude: RESORT_ORDER.map((id) => String(RESORTS[id].lat)).join(','),
      longitude: RESORT_ORDER.map((id) => String(RESORTS[id].lon)).join(','),
      hourly: 'freezing_level_height',
      // Starts at the current hour (forecast_days would start at midnight UTC, hours already past).
      forecast_hours: '72',
      timezone: 'UTC',
    });
    const data = parseFreezing(await fetchJson(`${API}?${query}`), Date.now());
    return { ok: true, data, sourceUpdatedAt: null };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Open-Meteo request failed' };
  }
}
