/**
 * The collector registry. A collector makes its own requests once and may fill
 * several blocks (Timberline's one conditions page feeds its report, operations
 * and cameras). If a collector throws, every block it owns fails on its own and
 * keeps its last good data.
 */
import type { CollectResult, SourceMeta } from '../../src/lib/envelope.ts';
import type { BlockKey } from '../../src/lib/schema/snapshot.ts';
import { RESORTS } from '../../src/lib/resorts.ts';
import { collectAlerts, collectPointForecast } from './nws.ts';
import { collectMeadows } from './meadows.ts';
import { collectTimberline } from './timberline.ts';
import { collectSnotel } from './snotel.ts';
import { collectRoads, TRIPCHECK_URL } from './roads.ts';
import { collectFreezing } from './freezing.ts';

export interface Collector {
  name: string;
  blocks: Partial<Record<BlockKey, SourceMeta>>;
  run(): Promise<Partial<Record<BlockKey, CollectResult<unknown>>>>;
}

const nwsSource = (id: string, name: string, url: string): SourceMeta => ({
  id,
  name,
  publisher: 'government',
  kind: 'forecast',
  url,
});

const forecastCollector = (id: 'timberline' | 'meadows'): Collector => {
  const r = RESORTS[id];
  const key = `forecast.${id}` as const;
  return {
    name: `nws-${id}`,
    blocks: {
      [key]: nwsSource(
        `nws-${id}`,
        `National Weather Service forecast, grid ${r.nws.office} ${r.nws.x},${r.nws.y}`,
        `https://forecast.weather.gov/MapClick.php?lat=${r.lat}&lon=${r.lon}`,
      ),
    },
    run: async () => ({ [key]: await collectPointForecast(r.nws.office, r.nws.x, r.nws.y) }),
  };
};

const resortSource = (
  id: string,
  name: string,
  url: string,
  kind: SourceMeta['kind'] = 'reported',
): SourceMeta => ({ id, name, publisher: 'resort', kind, url });

const timberline: Collector = {
  name: 'timberline',
  blocks: {
    'report.timberline': resortSource('timberline-report', 'Timberline Lodge conditions', RESORTS.timberline.reportUrl),
    'ops.timberline': resortSource('timberline-ops', 'Timberline Lodge operations status', RESORTS.timberline.reportUrl),
    'cams.timberline': resortSource('timberline-cams', 'Timberline Lodge webcams', RESORTS.timberline.camsUrl, 'observed'),
  },
  run: async () => {
    const r = await collectTimberline();
    return { 'report.timberline': r.report, 'ops.timberline': r.ops, 'cams.timberline': r.cams };
  },
};

const meadows: Collector = {
  name: 'meadows',
  blocks: {
    'report.meadows': resortSource('meadows-report', 'Mt. Hood Meadows mountain report', RESORTS.meadows.reportUrl),
    'ops.meadows': resortSource('meadows-ops', 'Mt. Hood Meadows lifts and runs', RESORTS.meadows.reportUrl),
    'cams.meadows': resortSource('meadows-cams', 'Mt. Hood Meadows mountain cams', RESORTS.meadows.camsUrl, 'observed'),
  },
  run: async () => {
    const r = await collectMeadows();
    return { 'report.meadows': r.report, 'ops.meadows': r.ops, 'cams.meadows': r.cams };
  },
};

export const COLLECTORS: Collector[] = [
  timberline,
  meadows,
  forecastCollector('timberline'),
  forecastCollector('meadows'),
  {
    name: 'nws-alerts',
    blocks: {
      alerts: nwsSource('nws-alerts', 'National Weather Service alerts', 'https://alerts.weather.gov/'),
    },
    run: async () => ({ alerts: await collectAlerts(45.3311, -121.69) }),
  },
  {
    name: 'snotel',
    blocks: {
      snotel: { id: 'nrcs-snotel', name: 'USDA NRCS SNOTEL', publisher: 'government', kind: 'observed', url: 'https://wcc.sc.egov.usda.gov/nwcc/site?sitenum=651' },
    },
    run: async () => ({ snotel: await collectSnotel() }),
  },
  {
    name: 'roads',
    blocks: {
      roads: { id: 'odot-tripcheck-roads', name: 'ODOT TripCheck road conditions', publisher: 'government', kind: 'observed', url: TRIPCHECK_URL },
    },
    run: async () => ({ roads: await collectRoads() }),
  },
  {
    name: 'freezing',
    blocks: {
      freezing: { id: 'open-meteo-freezing', name: 'Weather data by Open-Meteo.com, CC BY 4.0', publisher: 'third-party', kind: 'forecast', url: 'https://open-meteo.com/' },
    },
    run: async () => ({ freezing: await collectFreezing() }),
  },
];
