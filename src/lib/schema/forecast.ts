import { z } from 'astro/zod';

const num = z.number().nullable();

/** One forecast hour from the NWS gridpoint data. Accumulations are prorated into the hour. */
export const ForecastHour = z.object({
  time: z.string(),
  tempF: num,
  feelsLikeF: num,
  windMph: num,
  gustMph: num,
  windDeg: num,
  popPct: num,
  humidityPct: num,
  visibilityMi: num,
  skyCoverPct: num,
  snowLevelFt: num,
  snowIn: num,
  precipIn: num,
  weather: z.string().nullable(),
});
export type ForecastHour = z.infer<typeof ForecastHour>;

/** A Pacific-time calendar day rolled up from the hours. */
export const ForecastDay = z.object({
  date: z.string(),
  highF: num,
  lowF: num,
  snowIn: num,
  precipIn: num,
  popMaxPct: num,
  windMaxMph: num,
  gustMaxMph: num,
  snowLevelMinFt: num,
  snowLevelMaxFt: num,
  /** True when the grid covers the whole day; partial days are labelled on the page. */
  complete: z.boolean(),
});
export type ForecastDay = z.infer<typeof ForecastDay>;

/** The forecaster's text periods ("Tonight", "Monday"...). */
export const ForecastPeriod = z.object({
  name: z.string(),
  startTime: z.string(),
  endTime: z.string(),
  isDaytime: z.boolean(),
  tempF: num,
  windText: z.string().nullable(),
  popPct: num,
  shortForecast: z.string(),
  detailedForecast: z.string(),
});
export type ForecastPeriod = z.infer<typeof ForecastPeriod>;

export const PointForecast = z.object({
  gridId: z.string(),
  /** Elevation of the 2.5 km grid cell the forecast is for, which is not the resort's base or summit. */
  gridElevationFt: num,
  hours: z.array(ForecastHour),
  days: z.array(ForecastDay),
  periods: z.array(ForecastPeriod),
});
export type PointForecast = z.infer<typeof PointForecast>;

export const WeatherAlert = z.object({
  id: z.string(),
  event: z.string(),
  headline: z.string().nullable(),
  severity: z.string().nullable(),
  onset: z.string().nullable(),
  ends: z.string().nullable(),
  areaDesc: z.string().nullable(),
  url: z.string().nullable(),
});
export type WeatherAlert = z.infer<typeof WeatherAlert>;
export const WeatherAlerts = z.array(WeatherAlert);
