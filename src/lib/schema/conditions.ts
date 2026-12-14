import { z } from 'astro/zod';
import { Cameras } from './resort.ts';

const num = z.number().nullable();

/** Hourly NRCS measurements for one SNOTEL site. */
export const SnotelStation = z.object({
  name: z.string(),
  triplet: z.string(),
  elevationFt: z.number(),
  snowDepthIn: num,
  sweIn: num,
  airTempF: num,
  /** Source times belong to each independently reported measurement, not collection time. */
  snowDepthObservedAt: z.string().nullable(),
  sweObservedAt: z.string().nullable(),
  airTempObservedAt: z.string().nullable(),
  /** Change in measured depth over 24 hours; this is not snowfall. */
  depthChange24hIn: num,
  medianSwePct: num,
  /** AWDB's daily local date and daily SWE value used to calculate the median percentage. */
  medianSweDailyDate: z.string().nullable(),
  medianSweDailyIn: num,
});
export type SnotelStation = z.infer<typeof SnotelStation>;
export const SnotelStations = z.array(SnotelStation);

export const RoadSegment = z.object({
  highway: z.string(),
  segment: z.string(),
  station: z.string(),
  pavement: z.string().nullable(),
  /** ODOT's words, retained without rewriting. */
  chains: z.string().nullable(),
  airTempF: num,
  newSnowIn: num,
  roadsideSnowIn: num,
  updatedAt: z.string().nullable(),
});
export type RoadSegment = z.infer<typeof RoadSegment>;

/** A TripCheck closure, conditional-closure, or restriction event affecting the Mt. Hood approach. */
export const RoadEvent = z.object({
  highway: z.string(),
  segment: z.string(),
  impact: z.string(),
  /** ODOT's event wording, decoded from the published HTML without rewriting. */
  details: z.string().nullable(),
  updatedAt: z.string().nullable(),
});
export type RoadEvent = z.infer<typeof RoadEvent>;

export const RoadConditions = z.object({
  segments: z.array(RoadSegment),
  closureEvents: z.array(RoadEvent),
  cameras: Cameras,
});
export type RoadConditions = z.infer<typeof RoadConditions>;

export const FreezingPoint = z.object({
  resortId: z.enum(['timberline', 'meadows']),
  name: z.string(),
  hours: z.array(z.object({ time: z.string(), freezingLevelFt: num })),
});
export type FreezingPoint = z.infer<typeof FreezingPoint>;
export const FreezingForecast = z.array(FreezingPoint);
