/** The two TripCheck reporting stations relevant to driving to Mt. Hood. */
import { z } from 'astro/zod';
import { fetchText } from '../lib/http.ts';
import type { CollectResult } from '../../src/lib/envelope.ts';
import { RoadConditions, RoadEvent, RoadSegment, type RoadConditions as RoadConditionsType } from '../../src/lib/schema/conditions.ts';

export const TRIPCHECK_URL = 'https://www.tripcheck.com/DynamicReports/Report/RoadConditions';
const CAM_PAGE = 'https://www.tripcheck.com/roadcams/';

const RawRoad = z.object({ html: z.string() });

const decode = (s: string) =>
  s
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/\s+/g, ' ')
    .trim();

function hasClass(tag: string, className: string): boolean {
  const classes = tag.match(/\bclass\s*=\s*(['"])(.*?)\1/i)?.[2]?.split(/\s+/) ?? [];
  return classes.includes(className);
}

/** Return each published result block, including separately rendered closure alerts. */
function resultDetails(html: string): string[] {
  const openDiv = /<div\b[^>]*>/gi;
  const divTag = /<\/?div\b[^>]*>/gi;
  const details: string[] = [];
  let opening: RegExpExecArray | null;
  while ((opening = openDiv.exec(html))) {
    if (!hasClass(opening[0], 'result-detail')) continue;
    divTag.lastIndex = opening.index;
    let depth = 0;
    let tag: RegExpExecArray | null = null;
    while ((tag = divTag.exec(html))) {
      depth += tag[0].startsWith('</') ? -1 : 1;
      if (depth === 0) break;
    }
    if (!tag) throw new Error('TripCheck returned an unclosed result block');
    details.push(html.slice(opening.index, tag.index + tag[0].length));
    openDiv.lastIndex = tag.index + tag[0].length;
  }
  return details;
}

/** Reads only the dd immediately following this dt; it cannot borrow a later field's value. */
function dtValue(html: string, className: string): string | null {
  const dt = /<dt\b[^>]*>[\s\S]*?<\/dt>/gi;
  let match: RegExpExecArray | null;
  while ((match = dt.exec(html))) {
    if (!hasClass(match[0], className)) continue;
    const after = html.slice(match.index + match[0].length);
    const dd = after.match(/^\s*<dd\b[^>]*>([\s\S]*?)<\/dd>/i);
    return dd ? decode(dd[1] ?? '') || null : null;
  }
  return null;
}

/** The dd after a dt whose visible text matches (TripCheck's "Last Updated" dt has no class). */
function dtValueByText(html: string, label: RegExp): string | null {
  for (const m of html.matchAll(/<dt\b[^>]*>([\s\S]*?)<\/dt>\s*<dd\b[^>]*>([\s\S]*?)<\/dd>/gi)) {
    if (label.test(decode(m[1] ?? ''))) return decode(m[2] ?? '') || null;
  }
  return null;
}

function classText(html: string, tag: string, className: string): string | null {
  const elements = new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}>`, 'gi');
  let match: RegExpExecArray | null;
  while ((match = elements.exec(html))) {
    if (hasClass(match[0], className)) return decode(match[0].replace(new RegExp(`^<${tag}\\b[^>]*>|<\\/${tag}>$`, 'gi'), '')) || null;
  }
  return null;
}

function routeAndRange(location: string): { highway: 'US 26' | 'OR 35'; segment: string } | null {
  const route = location.match(/^\s*(US26|ORE35)\s*:/i)?.[1]?.toUpperCase();
  const highway = route === 'US26' ? 'US 26' : route === 'ORE35' ? 'OR 35' : null;
  if (!highway) return null;
  return { highway, segment: location };
}

function overlapsMtHoodApproach(highway: 'US 26' | 'OR 35', location: string): boolean {
  const range = location.match(/\bMP\s*(\d+(?:\.\d+)?)\s*(?:to|-)\s*(?:MP\s*)?(\d+(?:\.\d+)?)/i);
  const single = location.match(/\bMP\s*(\d+(?:\.\d+)?)/i);
  const start = Number(range?.[1] ?? single?.[1]);
  const end = Number(range?.[2] ?? single?.[1]);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return false;
  const [low, high] = [Math.min(start, end), Math.max(start, end)];
  const [wantedLow, wantedHigh] = highway === 'US 26' ? [40, 65] : [55, 80];
  return low <= wantedHigh && high >= wantedLow;
}

function closureFrom(detail: string) {
  const impact = classText(detail, 'h4', 'alert-title') ?? classText(detail, 'h5', 'roadCondition-impact');
  if (!impact || !/clos|restrict/i.test(impact)) return null;
  const location = classText(detail, 'h4', 'alert-location') ?? classText(detail, 'h4', 'roadCondition-location');
  if (!location) return null;
  const route = routeAndRange(location);
  if (!route || !overlapsMtHoodApproach(route.highway, location)) return null;
  return RoadEvent.parse({
    ...route,
    impact,
    details: dtValue(detail, 'roadCondition-comments') ?? dtValue(detail, 'roadCondition-details') ?? classText(detail, 'h5', 'alert-header'),
    updatedAt: tripCheckTime(
      dtValue(detail, 'updated') ?? dtValue(detail, 'roadCondition-timeStamp') ?? dtValueByText(detail, /last updated/i) ?? '',
    ),
  });
}

function headingText(detail: string): string | null {
  const heading = /<h4\b[^>]*>[\s\S]*?<\/h4>/gi;
  let match: RegExpExecArray | null;
  while ((match = heading.exec(detail))) if (hasClass(match[0], 'roadCondition-location')) return decode(match[0].replace(/^<h4\b[^>]*>|<\/h4>$/gi, ''));
  return null;
}

function stationText(detail: string): string {
  const heading = /<h4\b[^>]*>[\s\S]*?<\/h4>/gi;
  let match: RegExpExecArray | null;
  while ((match = heading.exec(detail))) {
    if (!hasClass(match[0], 'roadCondition-location')) continue;
    return decode(match[0].match(/<span\b[^>]*>([\s\S]*?)<\/span>/i)?.[1] ?? '');
  }
  return '';
}

function numeric(text: string | null): number | null {
  if (!text) return null;
  const match = text.match(/-?\d+(?:\.\d+)?/);
  return match ? Number(match[0]) : null;
}

/** Parse a source timestamp expressed in Pacific civil time, including DST. */
export function tripCheckTime(text: string): string | null {
  const m = text.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})\s*([AP]M)$/i);
  if (!m) return null;
  const month = Number(m[1]);
  const day = Number(m[2]);
  const year = Number(m[3]);
  let hour = Number(m[4]);
  const minute = Number(m[5]);
  if ([month, day, year, hour, minute].some((n) => !Number.isFinite(n)) || hour < 1 || hour > 12 || minute > 59) return null;
  if (m[6]?.toUpperCase() === 'PM' && hour !== 12) hour += 12;
  if (m[6]?.toUpperCase() === 'AM' && hour === 12) hour = 0;
  const target = { year, month, day, hour, minute };
  for (const offset of [-8, -7]) {
    const date = new Date(Date.UTC(year, month - 1, day, hour - offset, minute));
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Los_Angeles',
      year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23',
    }).formatToParts(date);
    const part = (type: string) => Number(parts.find((p) => p.type === type)?.value);
    if (part('year') === target.year && part('month') === target.month && part('day') === target.day && part('hour') === target.hour && part('minute') === target.minute) return date.toISOString();
  }
  return null;
}

function segmentFrom(detail: string): RoadSegment | null {
  const text = headingText(detail);
  if (!text) return null;
  const station = stationText(detail);
  const selected = /US26:/i.test(text) && /GOVERNMENT CAMP REPORTING STATION/i.test(station)
    ? 'US 26'
    : /ORE35:/i.test(text) && /BENNETT PASS\/MT HOOD MEADOWS REPORTING STATION/i.test(station)
      ? 'OR 35'
      : null;
  if (!selected) return null;
  return RoadSegment.parse({
    highway: selected,
    segment: text.replace(/\s*GOVERNMENT CAMP REPORTING STATION|\s*BENNETT PASS\/MT HOOD MEADOWS REPORTING STATION/i, '').trim(),
    station,
    pavement: dtValue(detail, 'pavementCondition'),
    chains: dtValue(detail, 'chainRestrictions'),
    airTempF: numeric(dtValue(detail, 'currentTemperature')),
    newSnowIn: numeric(dtValue(detail, 'snowFall')),
    roadsideSnowIn: numeric(dtValue(detail, 'snowDepth')),
    updatedAt: tripCheckTime(dtValue(detail, 'roadCondition-timeStamp') ?? ''),
  });
}

export function parseRoadsHtml(htmlRaw: unknown): RoadConditionsType {
  const html = RawRoad.parse({ html: htmlRaw }).html;
  const details = resultDetails(html);
  const segments = details.map(segmentFrom).filter((s): s is RoadSegment => s !== null);
  const expected = [
    { highway: 'US 26', station: 'GOVERNMENT CAMP REPORTING STATION' },
    { highway: 'OR 35', station: 'BENNETT PASS/MT HOOD MEADOWS REPORTING STATION' },
  ];
  for (const wanted of expected) {
    const matches = segments.filter((segment) => segment.highway === wanted.highway && segment.station === wanted.station);
    if (matches.length !== 1) throw new Error(`TripCheck must contain exactly one ${wanted.highway} ${wanted.station} report`);
    if ([matches[0]!.pavement, matches[0]!.chains, matches[0]!.airTempF, matches[0]!.newSnowIn, matches[0]!.roadsideSnowIn].every((value) => value === null)) {
      throw new Error(`TripCheck ${wanted.highway} report contained no observations`);
    }
  }
  return RoadConditions.parse({
    segments: expected.map((wanted) => segments.find((segment) => segment.highway === wanted.highway && segment.station === wanted.station)!),
    closureEvents: details.map(closureFrom).filter((event): event is NonNullable<ReturnType<typeof closureFrom>> => event !== null),
    cameras: [
      { id: 'odot-government-camp', name: 'Government Camp', imageUrl: 'https://www.tripcheck.com/roadcams/cams/GovernmentCamp_pid624.jpg', pageUrl: CAM_PAGE, provider: 'ODOT', linkOnlyReason: null, refresh: 'none' },
      { id: 'odot-ore35-meadows', name: 'OR 35 at Meadows Drive southbound', imageUrl: 'https://www.tripcheck.com/roadcams/cams/ORE35%20at%20Meadows%20Dr%20SB_pid3874.jpg', pageUrl: CAM_PAGE, provider: 'ODOT', linkOnlyReason: null, refresh: 'none' },
    ],
  });
}

export async function collectRoads(): Promise<CollectResult<RoadConditionsType>> {
  try {
    const data = parseRoadsHtml(await fetchText(TRIPCHECK_URL));
    const sourceUpdatedAt = [...data.segments.map((segment) => segment.updatedAt), ...data.closureEvents.map((event) => event.updatedAt)]
      .filter((time): time is string => time !== null)
      .sort()
      .at(-1) ?? null;
    return { ok: true, data, sourceUpdatedAt };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'TripCheck request failed' };
  }
}
