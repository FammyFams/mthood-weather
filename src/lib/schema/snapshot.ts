import { z } from 'astro/zod';
import { blockSchema } from '../envelope.ts';
import { PointForecast, WeatherAlerts } from './forecast.ts';
import { ResortReport, Operations, Cameras } from './resort.ts';
import { FreezingForecast, RoadConditions, SnotelStations } from './conditions.ts';

export const SCHEMA_VERSION = 1;

/** Every block the site knows about. Optional: a new block may not exist in an older snapshot. */
export const SnapshotBlocksSchema = z.object({
  'forecast.timberline': blockSchema(PointForecast).optional(),
  'forecast.meadows': blockSchema(PointForecast).optional(),
  alerts: blockSchema(WeatherAlerts).optional(),
  'report.timberline': blockSchema(ResortReport).optional(),
  'ops.timberline': blockSchema(Operations).optional(),
  'cams.timberline': blockSchema(Cameras).optional(),
  'report.meadows': blockSchema(ResortReport).optional(),
  'ops.meadows': blockSchema(Operations).optional(),
  'cams.meadows': blockSchema(Cameras).optional(),
  snotel: blockSchema(SnotelStations).optional(),
  roads: blockSchema(RoadConditions).optional(),
  freezing: blockSchema(FreezingForecast).optional(),
});
export type SnapshotBlocks = z.infer<typeof SnapshotBlocksSchema>;
export type BlockKey = keyof SnapshotBlocks;

export const Snapshot = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION),
  generatedAt: z.string(),
  blocks: SnapshotBlocksSchema,
});
export type Snapshot = z.infer<typeof Snapshot>;
