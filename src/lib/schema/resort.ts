import { z } from 'astro/zod';

const inches = z.number().min(0).max(2000).nullable();

/** Resort-reported snow. Null means the resort did not publish that figure (never 0 by default). */
export const SnowReport = z.object({
  overnightIn: inches,
  /** Timberline publishes "since 5am" instead of an overnight figure. */
  since5amIn: inches,
  h12In: inches,
  h24In: inches,
  h48In: inches,
  h72In: inches,
  d7In: inches,
  seasonIn: inches,
  /** Settled depth by measuring site, low to high. */
  depths: z.array(
    z.object({
      label: z.string(),
      elevationFt: z.number().nullable(),
      inches,
    }),
  ),
  /** The resort's own short surface description. */
  surface: z.string().nullable(),
  /** Resort quality code where one exists (e.g. EARLY_SEASON). */
  quality: z.string().nullable(),
  lastSnowfallAt: z.string().nullable(),
});
export type SnowReport = z.infer<typeof SnowReport>;

/** A resort weather station reading, each with its own observation time. */
export const StationReading = z.object({
  name: z.string(),
  elevationFt: z.number().nullable(),
  tempF: z.number().nullable(),
  windMph: z.number().nullable(),
  gustMph: z.number().nullable(),
  windDir: z.string().nullable(),
  observedAt: z.string().nullable(),
});
export type StationReading = z.infer<typeof StationReading>;

export const ResortReport = z.object({
  snow: SnowReport,
  stations: z.array(StationReading),
  /** The day's report from the resort, plain text paragraphs. */
  bulletin: z.array(z.string()),
  /** Road note as the resort words it. */
  roads: z.string().nullable(),
  /** Other dated notices (avalanche control, gates, Nordic...). */
  notices: z.array(z.object({ title: z.string(), text: z.string() })),
});
export type ResortReport = z.infer<typeof ResortReport>;

export const OpStatus = z.enum(['open', 'scheduled', 'hold', 'closed', 'unknown']);
export type OpStatus = z.infer<typeof OpStatus>;

export const Difficulty = z.enum(['green', 'blue', 'black', 'double-black', 'park', 'other']);
export type Difficulty = z.infer<typeof Difficulty>;

export const Lift = z.object({
  name: z.string(),
  status: OpStatus,
  /** The resort's own words for the status, kept verbatim. */
  statusText: z.string(),
  type: z.string().nullable(),
  hours: z.string().nullable(),
  note: z.string().nullable(),
  updatedAt: z.string().nullable(),
});
export type Lift = z.infer<typeof Lift>;

export const Trail = z.object({
  name: z.string(),
  /** Lift or area it hangs off, when the resort groups runs that way. */
  area: z.string().nullable(),
  difficulty: Difficulty.nullable(),
  /** Null where the resort publishes grooming only, with no open/closed field. */
  status: OpStatus.nullable(),
  statusText: z.string().nullable(),
  groomed: z.boolean().nullable(),
  grooming: z.string().nullable(),
  night: z.boolean().nullable(),
  note: z.string().nullable(),
});
export type Trail = z.infer<typeof Trail>;

export const Facility = z.object({
  name: z.string(),
  status: OpStatus,
  statusText: z.string(),
  note: z.string().nullable(),
});
export type Facility = z.infer<typeof Facility>;

export const Operations = z.object({
  lifts: z.array(Lift),
  /** Every run the resort lists (Timberline lists groomed runs only). */
  trails: z.array(Trail),
  /** True when `trails` is the resort's complete run list with open/closed status. */
  trailsComplete: z.boolean(),
  parks: z.array(Facility),
  parking: z.array(Facility),
  /** Resort-stated hours for the day, verbatim. */
  hours: z.string().nullable(),
  groomingUpdatedAt: z.string().nullable(),
});
export type Operations = z.infer<typeof Operations>;

export const Camera = z.object({
  id: z.string(),
  name: z.string(),
  /** Still image served by the resort or its camera vendor. Null = link out only. */
  imageUrl: z.string().nullable(),
  /** Where the camera lives on the official site (and any live player). */
  pageUrl: z.string(),
  provider: z.string().nullable(),
  /** Why the image is link-only, when it is. */
  linkOnlyReason: z.string().nullable(),
  /** Cache-busting style the image host needs to refresh. */
  refresh: z.enum(['query', 'none']),
});
export type Camera = z.infer<typeof Camera>;
export const Cameras = z.array(Camera);
