/**
 * Mt. Hood Meadows: the JSON its own mountain-report page loads (skihood.com/api/weather/*).
 * Keyless, robots.txt allows all. Three requests per run: report, lifts/POI, trails;
 * plus the camera directory. Field meanings are in the vault note
 * "Mt Hood Weather - Data Sources".
 */
import { fetchJson } from '../lib/http.ts';
import { clip, htmlToParagraphs, htmlToText } from '../lib/text.ts';
import type { CollectResult } from '../../src/lib/envelope.ts';
import {
  Cameras,
  Operations,
  ResortReport,
  type Camera,
  type Difficulty,
  type Facility,
  type Lift,
  type OpStatus,
  type StationReading,
  type Trail,
} from '../../src/lib/schema/resort.ts';

const API = 'https://www.skihood.com/api/weather';
export const MEADOWS_URLS = {
  report: `${API}/report?includeResortInfo=true&includeSnowInfo=true`,
  poi: `${API}/poi?include=Nordic%20Center,Lifts,Parking%20Lots,Access%20Gates,TERRAIN_PARKS`,
  trails: `${API}/trails`,
  webcam: `${API}/webcam`,
};
const CAMS_PAGE = 'https://www.skihood.com/mountain-report/mountain-cams';

// ---------- shared shapes (only the fields we read) ----------
interface Measure {
  countryValue?: number | null;
  countryUnit?: string;
}
interface Localized {
  data?: { language?: string; data?: string }[];
}
const en = (l: Localized | undefined): string =>
  l?.data?.find((d) => d.language === 'en_US')?.data ?? l?.data?.[0]?.data ?? '';
const inch = (m: Measure | undefined | null): number | null =>
  m && typeof m.countryValue === 'number' && Number.isFinite(m.countryValue) ? m.countryValue : null;

/** Meadows status codes -> ours. Unknown codes stay visible as "unknown", never open. */
export function meadowsStatus(code: string | undefined): OpStatus {
  switch ((code ?? '').toUpperCase()) {
    case 'OPEN':
      return 'open';
    case 'FORECAST':
    case 'SCHEDULED':
      return 'scheduled';
    case 'DELAYED':
    case 'HOLD':
    case 'ON_HOLD':
    case 'STANDBY':
    case 'PENDING':
      return 'hold';
    case 'CLOSED':
    case 'OUT_OF_PERIOD':
    case 'CLOSED_FOR_SEASON':
      return 'closed';
    default:
      return 'unknown';
  }
}
const STATUS_WORDS: Record<OpStatus, string> = {
  open: 'Open',
  scheduled: 'Scheduled',
  hold: 'On hold',
  closed: 'Closed',
  unknown: 'Unknown',
};
const statusText = (code: string | undefined) => {
  const s = meadowsStatus(code);
  if (code?.toUpperCase() === 'OUT_OF_PERIOD') return 'Closed for now';
  return s === 'unknown' ? (code ?? 'Unknown') : STATUS_WORDS[s];
};

function difficulty(level: string | undefined): Difficulty | null {
  switch (level) {
    case 'GREEN_CIRCLE':
      return 'green';
    case 'BLUE_SQUARE':
      return 'blue';
    case 'BLACK_DIAMOND':
      return 'black';
    case 'DOUBLE_BLACK_DIAMOND':
      return 'double-black';
    case 'TERRAIN_PARKS':
      return 'park';
    case undefined:
    case null:
      return null;
    default:
      return 'other';
  }
}

const COMPASS_WORDS: Record<string, string> = { NORTH: 'N', SOUTH: 'S', EAST: 'E', WEST: 'W' };
/** "SOUTH_WEST" -> "SW" */
function compass(dir: string | undefined): string | null {
  if (!dir) return null;
  const parts = dir.toUpperCase().split('_').map((p) => COMPASS_WORDS[p]);
  return parts.every(Boolean) ? parts.join('') : null;
}

const titleCase = (s: string) =>
  s.toLowerCase().replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());

// ---------- report ----------
interface SnowZone {
  name: string;
  altitude?: Measure;
  snowQuality?: string;
  snowTotalDepth?: Measure;
  overnight?: Measure;
  freshSnowFallDepth12H?: Measure;
  freshSnowFallDepth24H?: Measure;
  freshSnowFallDepth48H?: Measure;
  freshSnowFallDepth72H?: Measure;
  freshSnowFallDepth7D?: Measure;
  snowFallDepthCompleteSeason?: Measure;
  lastSnowFallDateTime?: string;
  lastModified?: string;
}
interface WeatherZone {
  name: string;
  altitude?: Measure;
  weatherInfos?: {
    current?: {
      lastModified?: string;
      temperature?: Measure;
      wind?: { value?: Measure; valueMax?: Measure; direction?: string };
    };
  }[];
}
interface ReportJson {
  data: {
    snow: { snowZones: SnowZone[] };
    resort: { resortInfos?: ({ title?: string } & Localized)[] };
    weather: {
      weatherZones?: WeatherZone[];
      weatherSkyInfos?: ({ type?: string; title?: string } & Localized)[];
      weatherPreviews?: ({ title?: string } & Localized)[];
    };
  };
}

const NOTICE_TITLES = ['Avalanche Report', 'Vista', 'Cascade', 'Heather Canyon', 'Private Reserve', 'Nordic Center'];

export function parseMeadowsReport(json: ReportJson): { report: ResortReport; updatedAt: string | null } {
  const zones = json.data.snow.snowZones ?? [];
  if (zones.length === 0) throw new Error('Meadows report had no snow zones');
  const base = zones.find((z) => /base/i.test(z.name)) ?? zones[0]!;
  const infos = json.data.resort.resortInfos ?? [];
  const info = (title: string) => infos.find((i) => i.title?.trim().toLowerCase() === title.toLowerCase());

  const stations: StationReading[] = (json.data.weather.weatherZones ?? []).map((z) => {
    const cur = z.weatherInfos?.[0]?.current;
    return {
      name: z.name.trim(),
      elevationFt: inch(z.altitude),
      tempF: inch(cur?.temperature),
      windMph: inch(cur?.wind?.value) === null ? null : Math.round(inch(cur?.wind?.value)!),
      gustMph: inch(cur?.wind?.valueMax) === null ? null : Math.round(inch(cur?.wind?.valueMax)!),
      windDir: compass(cur?.wind?.direction),
      observedAt: cur?.lastModified ?? null,
    };
  });

  const bulletinHtml =
    en(json.data.weather.weatherSkyInfos?.find((s) => s.type === 'WEATHER_BULLETIN_OF_THE_DAY')) ||
    en(json.data.weather.weatherSkyInfos?.[0]);
  const surface = htmlToText(en(info('Surface Conditions')));
  const roads = htmlToText(en(info('Road Conditions')));

  const report = ResortReport.parse({
    snow: {
      overnightIn: inch(base.overnight),
      since5amIn: null,
      h12In: inch(base.freshSnowFallDepth12H),
      h24In: inch(base.freshSnowFallDepth24H),
      h48In: inch(base.freshSnowFallDepth48H),
      h72In: inch(base.freshSnowFallDepth72H),
      d7In: inch(base.freshSnowFallDepth7D),
      seasonIn: inch(base.snowFallDepthCompleteSeason),
      depths: zones
        .map((z) => ({ label: z.name.trim(), elevationFt: inch(z.altitude), inches: inch(z.snowTotalDepth) }))
        .sort((a, b) => (a.elevationFt ?? 0) - (b.elevationFt ?? 0)),
      surface: surface ? clip(surface, 400) : null,
      quality: base.snowQuality ?? null,
      lastSnowfallAt: base.lastSnowFallDateTime ?? null,
    },
    stations,
    bulletin: htmlToParagraphs(bulletinHtml, 6).map((p) => clip(p, 600)),
    roads: roads ? clip(roads, 300) : null,
    notices: NOTICE_TITLES.map((t) => ({ title: t, text: clip(htmlToText(en(info(t))), 300) })).filter(
      (n) => n.text.length > 0,
    ),
  });
  return { report, updatedAt: base.lastModified ?? null };
}

// ---------- operations ----------
interface PoiItem {
  name: string;
  openingStatus?: string;
  lastModified?: string;
  messagePoi?: Localized;
  openingTimesReal?: { beginTime?: string; endTime?: string }[];
  liftType?: string;
}
interface PoiJson {
  data: { name: string; lifts?: PoiItem[]; others?: PoiItem[]; trails?: PoiItem[] }[];
}
interface TrailItem extends PoiItem {
  trailType?: string;
  trailLevel?: string;
  groomingStatus?: string;
  nightSkiing?: boolean;
}
interface TrailsJson {
  data: { name: string; trails?: TrailItem[] }[];
}

const hhmm = (t: string | undefined) => {
  if (!t) return null;
  const [h, m] = t.split(':').map(Number);
  if (h === undefined || !Number.isFinite(h)) return null;
  const ampm = h >= 12 ? 'pm' : 'am';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return m ? `${h12}:${String(m).padStart(2, '0')}${ampm}` : `${h12}${ampm}`;
};

export function parseMeadowsOps(poi: PoiJson, trailsJson: TrailsJson): { ops: Operations; updatedAt: string | null } {
  const sector = (name: string) => poi.data.find((s) => s.name === name);
  const liftItems = sector('Lifts')?.lifts ?? [];
  if (liftItems.length === 0) throw new Error('Meadows POI had no lifts');

  const lifts: Lift[] = liftItems.map((l) => {
    const t = l.openingTimesReal?.[0];
    const note = htmlToText(en(l.messagePoi));
    return {
      name: l.name.trim(),
      status: meadowsStatus(l.openingStatus),
      statusText: statusText(l.openingStatus),
      type: l.liftType ? titleCase(l.liftType) : null,
      hours: t?.beginTime && t.endTime ? `${hhmm(t.beginTime)}–${hhmm(t.endTime)}` : null,
      // "Closed" / "Scheduled 9AM-4PM" repeat the status and hours columns; drop them.
      note: note && !/^(closed\.?|scheduled\s+\d{1,2}(:\d{2})?\s*[ap]m\s*-\s*\d{1,2}(:\d{2})?\s*[ap]m)$/i.test(note) ? clip(note, 160) : null,
      updatedAt: l.lastModified ?? null,
    };
  });

  const trails: Trail[] = [];
  const parks: Facility[] = [];
  for (const s of trailsJson.data ?? []) {
    for (const t of s.trails ?? []) {
      if (t.trailType !== 'DOWNHILL_SKIING') continue; // gates and Nordic tracks are a different count
      const note = htmlToText(en(t.messagePoi));
      if (t.trailLevel === 'TERRAIN_PARKS') {
        parks.push({
          name: t.name.trim(),
          status: meadowsStatus(t.openingStatus),
          statusText: statusText(t.openingStatus),
          note: note ? clip(note, 160) : null,
        });
        continue;
      }
      trails.push({
        name: t.name.trim(),
        area: s.name,
        difficulty: difficulty(t.trailLevel),
        status: meadowsStatus(t.openingStatus),
        statusText: statusText(t.openingStatus),
        groomed: t.groomingStatus === 'GROOMED' ? true : t.groomingStatus === 'NOT_GROOMED' ? false : null,
        grooming: t.groomingStatus === 'GROOMED' ? 'Groomed' : null,
        night: typeof t.nightSkiing === 'boolean' ? t.nightSkiing : null,
        note: note ? clip(note, 160) : null,
      });
    }
  }
  if (trails.length === 0) throw new Error('Meadows trails feed had no downhill runs');

  const parking: Facility[] = (sector('Parking Lots')?.others ?? []).map((p) => ({
    name: p.name.trim(),
    // `operating` is true even for closed lots; the opening status is what counts.
    status: meadowsStatus(p.openingStatus),
    statusText: statusText(p.openingStatus),
    note: htmlToText(en(p.messagePoi)) || null,
  }));

  const latest = [...liftItems, ...(sector('Parking Lots')?.others ?? [])]
    .map((l) => l.lastModified)
    .filter((x): x is string => !!x)
    .sort((a, b) => Date.parse(b) - Date.parse(a))[0];

  return {
    ops: Operations.parse({
      lifts,
      trails,
      trailsComplete: true,
      parks,
      parking,
      hours: null,
      groomingUpdatedAt: null,
    }),
    updatedAt: latest ?? null,
  };
}

// ---------- cameras ----------
interface WebcamJson {
  data: { name?: string; image?: string; url?: string }[];
}

export function parseMeadowsCams(json: WebcamJson): Camera[] {
  return Cameras.parse(
    (json.data ?? [])
      .filter((c) => c.name)
      .map((c, i) => {
        const img = c.image ?? null;
        const host = img ? new URL(img).host : '';
        // HD Relay's terms forbid redistribution without permission: link only.
        const hdRelay = /hdrelay\.com$/i.test(host);
        return {
          id: `meadows-${i}-${(c.name ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
          name: c.name!,
          imageUrl: hdRelay ? null : img,
          pageUrl: CAMS_PAGE,
          provider: hdRelay ? 'HD Relay' : /wetmet\.net$/i.test(host) ? 'WMVision' : host || null,
          linkOnlyReason: hdRelay ? "The camera vendor's terms don't allow showing it elsewhere." : null,
          refresh: 'none',
        };
      }),
  );
}

// ---------- collector ----------
export async function collectMeadows(): Promise<{
  report: CollectResult<ResortReport>;
  ops: CollectResult<Operations>;
  cams: CollectResult<Camera[]>;
}> {
  const settle = async <T>(fn: () => Promise<{ data: T; at: string | null }>): Promise<CollectResult<T>> => {
    try {
      const { data, at } = await fn();
      return { ok: true, data, sourceUpdatedAt: at };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Meadows request failed' };
    }
  };
  const [report, ops, cams] = await Promise.all([
    settle(async () => {
      const { report, updatedAt } = parseMeadowsReport(await fetchJson<ReportJson>(MEADOWS_URLS.report));
      return { data: report, at: updatedAt };
    }),
    settle(async () => {
      const [poi, trails] = await Promise.all([
        fetchJson<PoiJson>(MEADOWS_URLS.poi),
        fetchJson<TrailsJson>(MEADOWS_URLS.trails),
      ]);
      const { ops, updatedAt } = parseMeadowsOps(poi, trails);
      return { data: ops, at: updatedAt };
    }),
    settle(async () => ({ data: parseMeadowsCams(await fetchJson<WebcamJson>(MEADOWS_URLS.webcam)), at: null })),
  ]);
  return { report, ops, cams };
}
