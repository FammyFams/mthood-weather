/** NRCS AWDB SNOTEL observations. Station timestamps are fixed UTC-8. */
import { z } from 'astro/zod';
import { fetchJson } from '../lib/http.ts';
import type { CollectResult } from '../../src/lib/envelope.ts';
import { SnotelStation, SnotelStations, type SnotelStation as SnotelStationType } from '../../src/lib/schema/conditions.ts';

const API = 'https://wcc.sc.egov.usda.gov/awdbRestApi/services/v1/data';
const TRIPLETS = '651:OR:SNTL,712:OR:SNTL';
const STATIONS: Record<string, Pick<SnotelStationType, 'name' | 'triplet' | 'elevationFt'>> = {
  '651:OR:SNTL': { name: 'Mt Hood Test Site', triplet: '651:OR:SNTL', elevationFt: 5380 },
  '712:OR:SNTL': { name: 'Red Hill', triplet: '712:OR:SNTL', elevationFt: 4410 },
};

const Value = z.object({ date: z.string(), value: z.number().nullable(), median: z.number().nullable().optional() });
const Response = z.array(
  z.object({
    stationTriplet: z.string(),
    data: z.array(z.object({ stationElement: z.object({ elementCode: z.string() }), values: z.array(Value) })),
  }),
);

/** AWDB calls these local times, but its SNOTEL clock does not switch for daylight saving. */
export function snotelTime(date: string): string | null {
  const match = date.match(/^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2})$/);
  if (!match) return null;
  const parsed = new Date(`${match[1]}T${match[2]}:00-08:00`);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

function latest(values: z.infer<typeof Value>[]) {
  return [...values].sort((a, b) => a.date.localeCompare(b.date)).at(-1) ?? null;
}

function hasObservation(station: SnotelStationType): boolean {
  return [station.snowDepthIn, station.sweIn, station.airTempF].some((value) => value !== null);
}

function numberAt(values: z.infer<typeof Value>[], date: string): number | null {
  return values.find((v) => v.date === date)?.value ?? null;
}

export function medianPct(swe: number | null, median: number | null): number | null {
  if (swe === null || median === null || median <= 0) return null;
  return Math.round((100 * swe * 10) / median) / 10;
}

export function parseSnotel(hourlyRaw: unknown, dailyRaw: unknown): SnotelStationType[] {
  const hourly = Response.parse(hourlyRaw);
  const daily = Response.parse(dailyRaw);
  const dailyByTriplet = new Map(daily.map((station) => [station.stationTriplet, station]));
  const out: SnotelStationType[] = [];
  for (const station of hourly) {
    const info = STATIONS[station.stationTriplet];
    if (!info) continue;
    const values = (code: string) => station.data.find((d) => d.stationElement.elementCode === code)?.values ?? [];
    const snow = values('SNWD');
    const swe = values('WTEQ');
    const temp = values('TOBS');
    const snowLatest = latest(snow);
    const sweLatest = latest(swe);
    const tempLatest = latest(temp);
    // Format the prior instant back on AWDB's fixed UTC-8 clock before matching its date strings.
    const date24h = snowLatest ? new Date(Date.parse(snotelTime(snowLatest.date) ?? '') - 86_400_000 - 8 * 3_600_000) : null;
    const expected24h = date24h
      ? `${date24h.getUTCFullYear()}-${String(date24h.getUTCMonth() + 1).padStart(2, '0')}-${String(date24h.getUTCDate()).padStart(2, '0')} ${String(date24h.getUTCHours()).padStart(2, '0')}:${String(date24h.getUTCMinutes()).padStart(2, '0')}`
      : null;
    const priorDepth = expected24h ? numberAt(snow, expected24h) : null;
    const dailySwe = dailyByTriplet.get(station.stationTriplet)?.data.find((d) => d.stationElement.elementCode === 'WTEQ')?.values ?? [];
    const dailyLatest = latest(dailySwe);
    out.push(
      SnotelStation.parse({
        ...info,
        snowDepthIn: snowLatest?.value ?? null,
        sweIn: sweLatest?.value ?? null,
        airTempF: tempLatest?.value ?? null,
        snowDepthObservedAt: snowLatest ? snotelTime(snowLatest.date) : null,
        sweObservedAt: sweLatest ? snotelTime(sweLatest.date) : null,
        airTempObservedAt: tempLatest ? snotelTime(tempLatest.date) : null,
        depthChange24hIn: snowLatest?.value !== null && snowLatest?.value !== undefined && priorDepth !== null ? snowLatest.value - priorDepth : null,
        medianSwePct: medianPct(dailyLatest?.value ?? null, dailyLatest?.median ?? null),
        medianSweDailyDate: dailyLatest?.date ?? null,
        medianSweDailyIn: dailyLatest?.value ?? null,
      }),
    );
  }
  for (const triplet of Object.keys(STATIONS)) {
    const count = hourly.filter((station) => station.stationTriplet === triplet).length;
    if (count !== 1) throw new Error(`NRCS response must contain exactly one ${triplet} station`);
  }
  if (out.length !== Object.keys(STATIONS).length || out.some((station) => !hasObservation(station))) {
    throw new Error('NRCS response did not contain observations for both Mt. Hood SNOTEL stations');
  }
  return SnotelStations.parse(out);
}

export async function collectSnotel(): Promise<CollectResult<SnotelStationType[]>> {
  try {
    const base = `stationTriplets=${encodeURIComponent(TRIPLETS)}&elements=SNWD,WTEQ,TOBS&duration=HOURLY&beginDate=-26&endDate=0`; // relative units are hours for HOURLY: 26 h covers a 24 h change;
    const median = `stationTriplets=${encodeURIComponent(TRIPLETS)}&elements=WTEQ&duration=DAILY&beginDate=-3&endDate=0&centralTendencyType=MEDIAN`;
    const [hourly, daily] = await Promise.all([fetchJson(`${API}?${base}`), fetchJson(`${API}?${median}`)]);
    const data = parseSnotel(hourly, daily);
    const sourceUpdatedAt = data
      .flatMap((station) => [station.snowDepthObservedAt, station.sweObservedAt, station.airTempObservedAt])
      .filter((time): time is string => time !== null)
      .sort()
      .at(-1) ?? null;
    return { ok: true, data, sourceUpdatedAt };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'NRCS SNOTEL request failed' };
  }
}
