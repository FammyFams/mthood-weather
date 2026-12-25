import { Image } from 'expo-image';
import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Columns, useWide } from '../columns';
import { freshness, upcoming } from '../derive';
import { feet, inches, Line, OutLink, RESORT_IDS, RESORT_NAME, Section, Segments, Source, T, tap, type ResortId } from '../kit';
import type { ForecastDay, PointForecast } from '../model/schema/forecast';
import { pacificDay, pacificHour, pacificOffsetMinutes, pacificYmd } from '../model/units';
import { SKY_WORD, skyInWords, skyOf, type Sky } from '../sky';
import { RAIN_CREDIT, SKY_PHOTO } from '../sky-photos';
import type { Snapshot } from '../snapshot';
import { useReport } from '../store';
import { GUTTER, useTheme } from '../theme';
import { dayDate, stamp } from '../when';

export function Forecast({ report }: { report: Snapshot }) {
  const [resort, setResort] = useState<ResortId>('timberline');
  const wide = useWide();
  return (
    <Columns
      left={
        <>
          <SnowByDay report={report} />
          {wide && <Snotel report={report} />}
        </>
      }
      right={
        <>
          <DayByDay report={report} resort={resort} onResort={setResort} />
          <Next24 report={report} resort={resort} />
          <Words report={report} resort={resort} />
          <FreezingLevel report={report} resort={resort} />
          {!wide && <Snotel report={report} />}
        </>
      }
    />
  );
}

/** Under each date, both resorts on a photo of that day's weather. */
function SnowByDay({ report }: { report: Snapshot }) {
  const wide = useWide();
  const { now } = useReport();
  const today = pacificYmd(new Date(now));
  const forecasts = RESORT_IDS.flatMap(id => {
    const data = report.blocks[`forecast.${id}`]?.data;
    return data ? [{ id, data }] : [];
  });
  const dates = [...new Set(forecasts.flatMap(f => f.data.days.map(d => d.date)))].sort();

  return (
    <View style={{ paddingTop: 28 }}>
      <View style={{ paddingHorizontal: GUTTER }}>
        <T kind="section" accessibilityRole="header">Snow by day</T>
        <T kind="small" tone="muted" style={{ marginTop: 2 }}>Inches in the National Weather Service forecast</T>
        {dates.length === 0 && <T style={{ marginTop: 8 }}>Not in the report right now.</T>}
      </View>
      {dates.map((date, i) => {
        const rows = forecasts.flatMap(({ id, data }) => {
          const day = data.days.find(d => d.date === date);
          return day ? [{ id, day, sky: skyFor(day, data, today) }] : [];
        });
        const label = dayDate(date, today);
        // One photo for the day when both resorts have the same weather.
        const shared = rows.every(r => r.sky === rows[0]?.sky);
        return (
          <View key={date}>
            <T kind="label" style={{ marginHorizontal: GUTTER, marginTop: 14, marginBottom: 6 }}>
              {rows.every(r => r.day.complete) ? label : `${label} (part of the day)`}
            </T>
            <View style={{ gap: 2, marginHorizontal: wide ? GUTTER : 0 }}>
              {(shared ? [rows] : rows.map(r => [r])).map(group => (
                <Photo key={group[0]?.id} sky={group[0]?.sky ?? null} turn={i}>
                  {group.map(r => <Row key={r.id} {...r} label={label} />)}
                </Photo>
              ))}
            </View>
          </View>
        );
      })}
      <View style={{ paddingHorizontal: GUTTER, paddingTop: 8 }}>
        {RESORT_IDS.map(id => <Source key={id} block={report.blocks[`forecast.${id}`]} />)}
        <OutLink label={RAIN_CREDIT.label} url={RAIN_CREDIT.url} />
      </View>
    </View>
  );
}

const pacificHours = (time: string) => {
  const at = new Date(time);
  return new Date(at.getTime() + pacificOffsetMinutes(at) * 60_000).getUTCHours();
};

/** Hour by hour while the hourly forecast covers the day, then the forecaster's words. */
function skyFor(day: ForecastDay, data: PointForecast, today: string): Sky | null {
  const hours = data.hours.filter(h => pacificYmd(h.time) === day.date);
  const daylight = hours.filter(h => pacificHours(h.time) >= 8 && pacificHours(h.time) < 17);
  if (day.date === today || daylight.length === 9) return skyOf(day, hours, daylight);
  const period = data.periods.find(p => p.isDaytime && pacificYmd(p.startTime) === day.date);
  return skyInWords(day, period?.shortForecast ?? '');
}

function Photo({ sky, turn, children }: { sky: Sky | null; turn: number; children: ReactNode }) {
  const photos = sky ? SKY_PHOTO[sky] : [];
  return (
    <View style={{ overflow: 'hidden', backgroundColor: '#26343a' }}>
      {photos.length > 0 && <Image source={photos[turn % photos.length]} contentFit="cover" style={StyleSheet.absoluteFill} />}
      {photos.length > 0 && <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(14,22,24,0.45)' }]} />}
      {children}
    </View>
  );
}

function Row({ id, day, sky, label }: { id: ResortId; day: ForecastDay; sky: Sky | null; label: string }) {
  const temps = tempLine(day);
  const detail = sky ? `${SKY_WORD[sky]}. ${temps}` : temps;
  const snow = day.snowIn == null ? 'Snow not reported' : `${inches(day.snowIn)} of snow`;
  return (
    <View accessible accessibilityLabel={`${label}. ${RESORT_NAME[id]}. ${detail}. ${snow}`}
      style={{ minHeight: 76, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: GUTTER, paddingVertical: 12 }}>
      <View style={{ flex: 1 }}>
        <T kind="strong" style={{ color: '#ffffff' }}>{RESORT_NAME[id]}</T>
        <T kind="small" style={{ color: '#ffffff' }}>{detail}</T>
      </View>
      <T kind="figure" style={{ color: '#ffffff', fontSize: 34, lineHeight: 38 }}>{day.snowIn == null ? '–' : inches(day.snowIn)}</T>
    </View>
  );
}

const us = (v: number) => v.toLocaleString('en-US');

const tempLine = (d: ForecastDay) => {
  const parts: string[] = [];
  if (d.highF != null) parts.push(`High ${Math.round(d.highF)}°`);
  if (d.lowF != null) parts.push(`low ${Math.round(d.lowF)}°`);
  return parts.length ? parts.join(', ') : 'Temperature not reported';
};

const detailParts = (d: ForecastDay): string[] => {
  const parts: string[] = [];
  if (d.gustMaxMph != null) parts.push(`Gusts to ${Math.round(d.gustMaxMph)} mph.`);
  if (d.snowLevelMinFt != null && d.snowLevelMaxFt != null) {
    parts.push(d.snowLevelMinFt === d.snowLevelMaxFt
      ? `Snow level ${us(d.snowLevelMinFt)} ft.`
      : `Snow level ${us(d.snowLevelMinFt)} to ${us(d.snowLevelMaxFt)} ft.`);
  } else if (d.snowLevelMinFt != null) {
    parts.push(`Snow level ${us(d.snowLevelMinFt)} ft.`);
  } else if (d.snowLevelMaxFt != null) {
    parts.push(`Snow level up to ${us(d.snowLevelMaxFt)} ft.`);
  }
  return parts;
};

/** The day-by-day view for one resort, with the switch between them. */
function DayByDay({ report, resort, onResort }: { report: Snapshot; resort: ResortId; onResort: (id: ResortId) => void }) {
  const c = useTheme();
  const { now } = useReport();
  const today = pacificYmd(new Date(now));
  const block = report.blocks[`forecast.${resort}`];
  const days = freshness(block, now) === 'missing' ? null : (block?.data?.days ?? null);
  return (
    <>
      <View style={{ paddingHorizontal: GUTTER, paddingTop: 28 }}>
        <T kind="section" accessibilityRole="header">Day by day</T>
      </View>
      <Segments options={RESORT_IDS.map(id => ({ id, label: RESORT_NAME[id] }))} value={resort} onChange={onResort} />
      <View style={{ paddingHorizontal: GUTTER, paddingTop: 8 }}>
        {days == null ? (
          <T>Not in the report right now.</T>
        ) : (
          days.map((d, i) => {
            const details = detailParts(d);
            return (
              <View key={d.date} style={{ paddingVertical: 10, borderTopWidth: i ? StyleSheet.hairlineWidth : 0, borderColor: c.line }}>
                <T kind="strong">{dayDate(d.date, today)}</T>
                <T>{tempLine(d)}</T>
                {details.length > 0 ? <T kind="small" tone="muted">{details.join(' ')}</T> : null}
              </View>
            );
          })
        )}
        <Source block={block} />
      </View>
    </>
  );
}

/** The next day of hours as a strip of columns, edge to edge. */
function Next24({ report, resort }: { report: Snapshot; resort: ResortId }) {
  const { now } = useReport();
  const block = report.blocks[`forecast.${resort}`];
  const data = block?.data ?? null;
  const hours = freshness(block, now) === 'missing' || data == null ? null : upcoming(data.hours, now).slice(0, 24);
  return (
    <View style={{ paddingTop: 28 }}>
      <View style={{ paddingHorizontal: GUTTER }}>
        <T kind="section" accessibilityRole="header">Next 24 hours</T>
        <T kind="small" tone="muted">Temperature, new snow, then wind and gusts in mph</T>
      </View>
      {hours == null || hours.length === 0 ? (
        <View style={{ paddingHorizontal: GUTTER, paddingTop: 8 }}>
          <T>Not in the report right now.</T>
          <Source block={block} />
        </View>
      ) : (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ paddingTop: 8 }}
            contentContainerStyle={{ flexDirection: 'row', gap: 10, paddingHorizontal: GUTTER }}>
            {hours.map((h, i) => {
              const newDay = i === 0 || pacificYmd(h.time) !== pacificYmd(hours[i - 1].time);
              return (
                <View key={h.time} style={{ width: newDay ? 84 : 62, gap: 2 }}>
                  <T kind="small" tone="muted">{newDay ? pacificDay(h.time) : ' '}</T>
                  <T kind="small" tone="muted">{pacificHour(h.time)}</T>
                  <T kind="figure">{h.tempF == null ? '–' : `${Math.round(h.tempF)}°`}</T>
                  <T kind="small" tone="link">{h.snowIn != null && h.snowIn > 0 ? `${h.snowIn}″` : ' '}</T>
                  <T kind="label">{h.windMph == null ? '–' : `${Math.round(h.windMph)}`}</T>
                  {h.gustMph != null ? <T kind="small" tone="muted">gust {Math.round(h.gustMph)}</T> : null}
                </View>
              );
            })}
          </ScrollView>
        </>
      )}
    </View>
  );
}

/** The forecaster's own text periods, each row opening its detail. */
function Words({ report, resort }: { report: Snapshot; resort: ResortId }) {
  const c = useTheme();
  const { now } = useReport();
  const block = report.blocks[`forecast.${resort}`];
  const periods = freshness(block, now) === 'missing' ? null : (block?.data?.periods ?? []).slice(0, 6);
  const [open, setOpen] = useState<string | null>(null);
  return (
    <Section title="In the forecaster’s words" note="Tap a line for the full text">
      {periods == null || periods.length === 0 ? (
        <T>Not in the report right now.</T>
      ) : (
        periods.map((p, i) => (
          <Pressable key={p.name} accessibilityRole="button" accessibilityLabel={`${p.name}. ${p.shortForecast}`} accessibilityState={{ expanded: open === p.name }}
            onPress={() => { tap(); setOpen(open === p.name ? null : p.name); }}
            style={({ pressed }) => ({ minHeight: 44, justifyContent: 'center', paddingVertical: 10, borderTopWidth: i ? StyleSheet.hairlineWidth : 0, borderColor: c.line, opacity: pressed ? 0.6 : 1 })}>
            <T kind="strong">{p.name}</T>
            <T>{p.shortForecast}</T>
            {open === p.name && p.detailedForecast ? <T kind="small" tone="muted">{p.detailedForecast}</T> : null}
          </Pressable>
        ))
      )}
      <Source block={block} />
    </Section>
  );
}

/** Where the freezing level sits now and later, for the chosen resort. */
function FreezingLevel({ report, resort }: { report: Snapshot; resort: ResortId }) {
  const { now } = useReport();
  const block = report.blocks.freezing;
  const points = freshness(block, now) === 'missing' ? null : (block?.data ?? null);
  const point = points?.find(p => p.resortId === resort) ?? null;
  const hours = point ? upcoming(point.hours, now) : [];
  const rows = [0, 6, 12, 24].map(offset => {
    const h = hours[offset];
    const label = offset === 0 ? 'Now' : h ? stamp(h.time) : `+${offset} h`;
    const value = h?.freezingLevelFt != null ? feet(h.freezingLevelFt) : 'Not reported';
    return { offset, label, value };
  });
  return (
    <Section title="Freezing level">
      {point && hours.length > 0
        ? rows.map((r, i) => <Line key={r.offset} first={i === 0} label={r.label} value={r.value} />)
        : <T>Not in the report right now.</T>}
      <Source block={block} />
    </Section>
  );
}

const signedInches = (v: number | null | undefined) =>
  v == null ? 'Not reported' : v > 0 ? `+${v}″` : v < 0 ? `−${Math.abs(v)}″` : '0″';

/** What the automatic sensors on the mountain measured. */
function Snotel({ report }: { report: Snapshot }) {
  const { now } = useReport();
  const block = report.blocks.snotel;
  const stations = freshness(block, now) === 'missing' ? null : (block?.data ?? null);
  return (
    <Section title="Measured on the mountain" note="Automatic snow sensors, not resort figures">
      {stations == null || stations.length === 0 ? (
        <T>Not in the report right now.</T>
      ) : (
        stations.map(s => (
          <View key={s.triplet} style={{ paddingBottom: 14 }}>
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', alignItems: 'baseline' }}>
              <T kind="strong">{s.name}</T>
              <T kind="small" tone="muted">{feet(s.elevationFt)}</T>
            </View>
            <Line first label="Snow depth" value={inches(s.snowDepthIn)} />
            <Line label="Depth change, 24 h" value={signedInches(s.depthChange24hIn)} />
            <Line label="Air temperature" value={s.airTempF == null ? 'Not reported' : `${Math.round(s.airTempF)}°F`} />
            {s.snowDepthObservedAt ? <T kind="small" tone="muted" style={{ marginTop: 6 }}>Read {stamp(s.snowDepthObservedAt)}</T> : null}
          </View>
        ))
      )}
      <Source block={block} />
    </Section>
  );
}
