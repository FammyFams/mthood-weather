/** Static facts about the two resorts and where their forecasts come from. */

export type ResortId = 'meadows' | 'timberline';

export interface Resort {
  id: ResortId;
  name: string;
  shortName: string;
  /** Page path segment. */
  slug: string;
  officialUrl: string;
  reportUrl: string;
  camsUrl: string;
  /** Side of the mountain, used to place it on the drawn ridge (west on the left). */
  aspect: 'east' | 'south';
  /** Representative point and NWS grid cell. */
  lat: number;
  lon: number;
  nws: { office: string; x: number; y: number };
}

export const RESORTS: Record<ResortId, Resort> = {
  timberline: {
    id: 'timberline',
    name: 'Timberline Lodge',
    shortName: 'Timberline',
    slug: 'timberline',
    officialUrl: 'https://www.timberlinelodge.com/',
    reportUrl: 'https://www.timberlinelodge.com/conditions/',
    camsUrl: 'https://www.timberlinelodge.com/webcams/',
    aspect: 'south',
    lat: 45.3311,
    lon: -121.711,
    nws: { office: 'PQR', x: 142, y: 89 },
  },
  meadows: {
    id: 'meadows',
    name: 'Mt. Hood Meadows',
    shortName: 'Meadows',
    slug: 'meadows',
    officialUrl: 'https://www.skihood.com/',
    reportUrl: 'https://www.skihood.com/mountain-report',
    camsUrl: 'https://www.skihood.com/mountain-report/mountain-cams',
    aspect: 'east',
    lat: 45.3311,
    lon: -121.665,
    nws: { office: 'PQR', x: 144, y: 88 },
  },
};

/** West to east, the order they sit on the mountain and on every comparison. */
export const RESORT_ORDER: ResortId[] = ['timberline', 'meadows'];
