import type { ForecastDay, ForecastHour } from './model/schema/forecast.ts';

/** The one kind of weather a day's picture shows. */
export type Sky = 'snow' | 'mix' | 'rain' | 'wind' | 'cloud' | 'partly' | 'sun';

/**
 * Picks the picture for a day from that day's hours. First match wins:
 *   mix    snow of 0.5 in or more AND rain of 0.1 in or more
 *   snow   snow of 0.5 in or more
 *   rain   rain of 0.05 in or more
 *   wind   gusts of 40 mph or more, or steady wind of 25 mph or more
 *   cloud  average cloud cover of 70% or more
 *   partly average cloud cover of 30% or more
 *   sun    anything less
 * Rain is precipIn added up over the hours that have no snow (snowIn is 0). Snow is day.snowIn.
 * Cloud cover uses only the daylight hours in `daylight` when there are any, else every hour.
 * Missing numbers are skipped, never read as zero. With no cloud figures and nothing above matched, null: no picture.
 */
export function skyOf(day: Pick<ForecastDay, 'snowIn' | 'gustMaxMph' | 'windMaxMph'>,
  hours: Pick<ForecastHour, 'snowIn' | 'precipIn' | 'skyCoverPct'>[],
  daylight: Pick<ForecastHour, 'skyCoverPct'>[]): Sky | null {
  const snow = day.snowIn ?? 0;
  const rain = hours.reduce((sum, h) => sum + (h.snowIn === 0 ? h.precipIn ?? 0 : 0), 0);
  if (snow >= 0.5) return rain >= 0.1 ? 'mix' : 'snow';
  if (rain >= 0.05) return 'rain';
  if ((day.gustMaxMph ?? 0) >= 40 || (day.windMaxMph ?? 0) >= 25) return 'wind';

  const covers = (list: Pick<ForecastHour, 'skyCoverPct'>[]) => list.flatMap(h => h.skyCoverPct ?? []);
  const bright = covers(daylight);
  const cover = bright.length ? bright : covers(hours);
  if (!cover.length) return null;
  const average = cover.reduce((sum, v) => sum + v, 0) / cover.length;
  return average >= 70 ? 'cloud' : average >= 30 ? 'partly' : 'sun';
}

/**
 * The same choice for a day past the end of the hourly forecast, from the forecaster's words, such as
 * "Slight Chance Light Snow then Mostly Cloudy". A chance of snow too small to add up counts as cloud.
 */
export function skyInWords(day: Pick<ForecastDay, 'snowIn' | 'gustMaxMph' | 'windMaxMph'>, words: string): Sky | null {
  const rain = /\b(rain|drizzle)\b/i.test(words) && !/slight chance/i.test(words);
  if ((day.snowIn ?? 0) >= 0.5) return rain ? 'mix' : 'snow';
  if (rain) return 'rain';
  if ((day.gustMaxMph ?? 0) >= 40 || (day.windMaxMph ?? 0) >= 25) return 'wind';
  if (/partly|mostly (sunny|clear)/i.test(words)) return 'partly';
  if (/cloudy|snow|rain|showers|fog|sleet/i.test(words)) return 'cloud';
  if (/sunny|clear/i.test(words)) return 'sun';
  return null;
}

export const SKY_WORD: Record<Sky, string> = {
  snow: 'Snow', mix: 'Rain and snow', rain: 'Rain', wind: 'Windy', cloud: 'Cloudy', partly: 'Partly cloudy', sun: 'Sunny',
};
