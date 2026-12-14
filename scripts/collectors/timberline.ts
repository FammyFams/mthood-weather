/**
 * Timberline Lodge: the server-rendered conditions page (timberlinelodge.com/conditions/).
 * No JSON feed exists. robots.txt asks for a 10 s crawl delay; this collector makes one
 * request per run (every ~15 min). The page feeds three blocks: report, operations, cams.
 *
 * Timberline publishes: since 5am, 24 h, 72 h, base depth at 6,000', season total,
 * lodge temp and wind. It does not publish overnight, 12 h, 48 h or 7-day snowfall;
 * those stay null ("not reported") and are never derived from depth changes.
 */
import { fetchText } from '../lib/http.ts';
import { clip, decodeEntities, htmlToParagraphs, htmlToText } from '../lib/text.ts';
import { parseLooseNumber } from '../../src/lib/units.ts';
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
  type Trail,
} from '../../src/lib/schema/resort.ts';

const ORIGIN = 'https://timberlinelodge.com';
export const TIMBERLINE_URL = `${ORIGIN}/conditions/`;
const CAMS_PAGE = `${ORIGIN}/webcams/`;

/** Timberline's status words -> ours. Words we have not seen become "unknown", never open. */
export function timberlineStatus(text: string): OpStatus {
  const t = text.toLowerCase();
  if (/^open\b/.test(t)) return 'open';
  if (/hold|delay|standby/.test(t)) return 'hold';
  if (/scheduled|expected|opening at/.test(t)) return 'scheduled';
  if (/closed|waiting for snow|coming soon|not available|season/.test(t)) return 'closed';
  return 'unknown';
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** UTC offset (minutes) of America/Los_Angeles at a given instant. */
function pacificOffsetMinutes(at: Date): number {
  const s = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', timeZoneName: 'shortOffset' })
    .formatToParts(at)
    .find((p) => p.type === 'timeZoneName')?.value;
  const m = s?.match(/GMT([+-]\d+)(?::(\d+))?/);
  if (!m) return -480;
  const h = Number(m[1]);
  return h * 60 + Math.sign(h) * Number(m[2] ?? 0);
}

/**
 * "December 13, 3:39pm" / "Dec 13, 7:36am" (Pacific, no year) -> ISO instant.
 * The year is the one that puts the time closest to `now` (a December stamp read in January is last year).
 */
export function parseTimberlineStamp(text: string, now = new Date()): string | null {
  const m = text.match(/([A-Za-z]{3,})\.?\s+(\d{1,2}),?\s+(\d{1,2})(?::(\d{2}))?\s*([ap])\.?m/i);
  if (!m) return null;
  const month = MONTHS.indexOf(m[1]!.slice(0, 3).toLowerCase());
  if (month < 0) return null;
  let hour = Number(m[3]) % 12;
  if (m[5]!.toLowerCase() === 'p') hour += 12;
  const minute = Number(m[4] ?? 0);
  const day = Number(m[2]);
  const candidates = [-1, 0, 1].map((dy) => {
    const y = now.getUTCFullYear() + dy;
    const guess = Date.UTC(y, month, day, hour, minute);
    const offset = pacificOffsetMinutes(new Date(guess));
    return new Date(guess - offset * 60_000);
  });
  candidates.sort((a, b) => Math.abs(a.getTime() - now.getTime()) - Math.abs(b.getTime() - now.getTime()));
  return candidates[0]!.toISOString();
}

/** Inner HTML of the table whose first header cell matches. */
function tableByFirstHeader(html: string, header: RegExp): string[][] | null {
  const tables = html.match(/<table[\s\S]*?<\/table>/gi) ?? [];
  for (const t of tables) {
    const firstTh = t.match(/<th[^>]*>([\s\S]*?)<\/th>/i)?.[1];
    if (!firstTh || !header.test(htmlToText(firstTh))) continue;
    const body = t.match(/<tbody>([\s\S]*?)<\/tbody>/i)?.[1] ?? '';
    return (body.match(/<tr[\s\S]*?<\/tr>/gi) ?? []).map((row) =>
      (row.match(/<td[^>]*>[\s\S]*?<\/td>/gi) ?? []).map((cell) => cell),
    );
  }
  return null;
}

/** Text of a cell, keeping only the first line (a nested <small> is a sub-note). */
const cellMain = (cell: string | undefined) => htmlToText((cell ?? '').replace(/<small[\s\S]*?<\/small>/gi, ''));
const cellSmall = (cell: string | undefined) => {
  const s = (cell ?? '').match(/<small[^>]*>([\s\S]*?)<\/small>/i)?.[1];
  return s ? htmlToText(s) : null;
};

function conditionsItems(html: string): Map<string, string> {
  const items = new Map<string, string>();
  const re = /<div class=conditions__item-data>([\s\S]*?)<\/div>\s*<div class=conditions__item-label>([\s\S]*?)<\/div>/gi;
  for (const m of html.matchAll(re)) items.set(htmlToText(m[2]!).toLowerCase(), m[1]!);
  return items;
}

function difficultyFrom(text: string): Difficulty | null {
  const t = text.toLowerCase();
  if (t.includes('double')) return 'double-black';
  if (t.includes('green')) return 'green';
  if (t.includes('blue')) return 'blue';
  if (t.includes('black')) return 'black';
  if (t.includes('park')) return 'park';
  return t ? 'other' : null;
}

function updatesSection(html: string, heading: RegExp): string | null {
  const re = /<h2 class=latest-updates-text-block__heading>([\s\S]*?)<\/h2>\s*<div class=latest-updates-text-block__text>([\s\S]*?)<\/div>/gi;
  for (const m of html.matchAll(re)) if (heading.test(htmlToText(m[1]!))) return m[2]!;
  return null;
}

export function parseTimberline(html: string, now = new Date()) {
  // ---- report ----
  const items = conditionsItems(html);
  const num = (label: string) => {
    const raw = items.get(label);
    return raw === undefined ? null : parseLooseNumber(htmlToText(raw));
  };
  const baseLabel = [...items.keys()].find((k) => k.startsWith('base depth'));
  if (items.size < 4 || !items.has('24 hours')) throw new Error('Timberline conditions block not found');
  const baseElev = baseLabel ? parseLooseNumber(baseLabel.replace(/^base depth at\s*/, '')) : null;

  const weatherUpdated = html.match(/<h2 class=conditions__heading>Weather<\/h2>\s*<p>([\s\S]*?)<\/p>/i)?.[1];
  const windRaw = items.get('wind (mph)');
  const windDir = windRaw?.match(/<span[^>]*>([A-Z]{1,3})<\/span>/)?.[1] ?? null;

  const updates = updatesSection(html, /latest updates/i);
  const roads = updatesSection(html, /road conditions/i);

  const report = ResortReport.parse({
    snow: {
      overnightIn: null,
      since5amIn: num('since 5am'),
      h12In: null,
      h24In: num('24 hours'),
      h48In: null,
      h72In: num('72 hours'),
      d7In: null,
      seasonIn: num('season total'),
      depths: baseLabel
        ? [{ label: 'Base depth', elevationFt: baseElev && baseElev > 1000 ? baseElev : null, inches: num(baseLabel) }]
        : [],
      surface: null,
      quality: null,
      lastSnowfallAt: null,
    },
    stations: [
      {
        name: 'Lodge',
        elevationFt: 5960,
        tempF: num('lodge temp'),
        windMph: windRaw ? parseLooseNumber(htmlToText(windRaw)) : null,
        gustMph: null,
        windDir,
        observedAt: weatherUpdated ? parseTimberlineStamp(htmlToText(weatherUpdated), now) : null,
      },
    ],
    bulletin: updates ? htmlToParagraphs(updates, 10).map((p) => clip(p, 400)) : [],
    roads: roads ? clip(htmlToText(roads), 300) : null,
    notices: [],
  });

  // ---- operations ----
  const liftRows = tableByFirstHeader(html, /^lifts$/i);
  if (!liftRows || liftRows.length === 0) throw new Error('Timberline lift table not found');
  const lifts: Lift[] = liftRows.map((c) => {
    const statusText = cellMain(c[1]);
    const hours = cellMain(c[3]);
    return {
      name: cellMain(c[0]),
      status: timberlineStatus(statusText),
      statusText,
      type: cellMain(c[2]) || null,
      hours: hours && !/^closed$/i.test(hours) ? hours : null,
      note: cellSmall(c[0]),
      updatedAt: null,
    };
  });

  const facility = (rows: string[][] | null): Facility[] =>
    (rows ?? []).map((c) => {
      const statusText = cellMain(c[1]);
      const note = [cellSmall(c[0]), cellMain(c[2])].filter((x) => x && !/^closed$/i.test(x)).join(' · ');
      return { name: cellMain(c[0]), status: timberlineStatus(statusText), statusText, note: note || null };
    });

  const groomingRows = tableByFirstHeader(html, /^trail$/i) ?? [];
  const trails: Trail[] = groomingRows.map((c) => {
    const grooming = cellMain(c[2]);
    const comments = cellMain(c[3]);
    return {
      name: cellMain(c[0]),
      area: null,
      difficulty: difficultyFrom(cellMain(c[1])),
      status: null,
      statusText: null,
      groomed: grooming ? !/ungroomed|not groomed/i.test(grooming) : null,
      grooming: grooming || null,
      night: null,
      note: comments || null,
    };
  });
  const groomUpdated = html.match(/grooming-table__updated>([\s\S]*?)<\/p>/i)?.[1];
  const hoursLine = updates ? htmlToParagraphs(updates, 10).find((p) => /^open (daily|weekends?)/i.test(p)) : undefined;

  const ops = Operations.parse({
    lifts,
    trails,
    trailsComplete: false,
    parks: facility(tableByFirstHeader(html, /^terrain parks$/i)),
    parking: facility(tableByFirstHeader(html, /parking/i)),
    hours: hoursLine ?? null,
    groomingUpdatedAt: groomUpdated ? parseTimberlineStamp(htmlToText(groomUpdated), now) : null,
  });

  // ---- cameras ----
  const cams: Camera[] = [];
  const camRe = /<h3 class=webcam-card__title>([\s\S]*?)<\/h3>[\s\S]*?<img src="([^"]+)"/gi;
  for (const m of html.matchAll(camRe)) {
    const name = htmlToText(m[1]!).replace(/\s+Camera$/i, '');
    const path = decodeEntities(m[2]!).split('?')[0]!;
    if (!path.startsWith('/snowcameras/')) continue;
    cams.push({
      id: `timberline-${path.replace(/^\/snowcameras\//, '').replace(/\.\w+$/, '').toLowerCase()}`,
      name,
      imageUrl: `${ORIGIN}${path}`,
      pageUrl: CAMS_PAGE,
      provider: 'Timberline Lodge',
      linkOnlyReason: null,
      // The bare JPEG paths carry a one-year cache header; the site itself adds ?nocache=.
      refresh: 'query',
    });
  }

  return {
    report,
    reportAt: report.stations[0]?.observedAt ?? null,
    ops,
    opsAt: ops.groomingUpdatedAt,
    cams: Cameras.parse(cams),
  };
}

export async function collectTimberline(): Promise<{
  report: CollectResult<ResortReport>;
  ops: CollectResult<Operations>;
  cams: CollectResult<Camera[]>;
}> {
  let html: string;
  try {
    html = await fetchText(TIMBERLINE_URL, { accept: 'text/html', retries: 0 });
  } catch (err) {
    const error = err instanceof Error ? err.message : 'Timberline request failed';
    return { report: { ok: false, error }, ops: { ok: false, error }, cams: { ok: false, error } };
  }
  // Parse each part on its own so one changed table does not take the others down.
  const part = <T>(fn: () => { data: T; at: string | null }): CollectResult<T> => {
    try {
      const { data, at } = fn();
      return { ok: true, data, sourceUpdatedAt: at };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Timberline page changed' };
    }
  };
  let parsed: ReturnType<typeof parseTimberline> | null = null;
  let parseError = 'Timberline page changed';
  try {
    parsed = parseTimberline(html);
  } catch (err) {
    parseError = err instanceof Error ? err.message : parseError;
  }
  if (!parsed) {
    return { report: { ok: false, error: parseError }, ops: { ok: false, error: parseError }, cams: { ok: false, error: parseError } };
  }
  const p = parsed;
  return {
    report: part(() => ({ data: p.report, at: p.reportAt })),
    ops: part(() => ({ data: p.ops, at: p.opsAt })),
    cams: part(() => {
      if (p.cams.length === 0) throw new Error('No Timberline cameras found on the page');
      return { data: p.cams, at: null };
    }),
  };
}
