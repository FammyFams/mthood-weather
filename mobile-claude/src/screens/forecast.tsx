import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { dayLabel, freshness, snowScale, upcoming } from '../derive';
import { feet, inSentence, inches, Line, RESORT_IDS, RESORT_NAME, Section, Segments, Source, T, tap, type ResortId } from '../kit';
import type { ForecastDay } from '../model/schema/forecast';
import { pacificHour, pacificWeekday, pacificYmd } from '../model/units';
import type { Snapshot } from '../snapshot';
import { useReport } from '../store';
import { GUTTER, useTheme } from '../theme';

export function Forecast({ report }: { report: Snapshot }) {
  const [resort, setResort] = useState<ResortId>('timberline');
  return (
    <>
      <SnowByDay report={report} />
      <DayByDay report={report} resort={resort} onResort={setResort} />
      <Next24 report={report} resort={resort} />
      <Words report={report} resort={resort} />
      <FreezingLevel report={report} resort={resort} />
      <Snotel report={report} />
    </>
  );
}

/** Both resorts side by side, one row per date, bars scaled together. */
function SnowByDay({ report }: { report: Snapshot }) {
  const c = useTheme();
  const { now } = useReport();
  const today = pacificYmd(new Date(now));
  const tBlock = report.blocks['forecast.timberline'];
  const mBlock = report.blocks['forecast.meadows'];
  const tDays = freshness(tBlock, now) === 'missing' ? null : (tBlock?.data?.days ?? null);
  const mDays = freshness(mBlock, now) === 'missing' ? null : (mBlock?.data?.days ?? null);
  const all = [...(tDays ?? []), ...(mDays ?? [])];
  const dates = [...new Set(all.map(d => d.date))].sort();
  const scale = snowScale(all.map(d => d.snowIn));

  const words = (v: number | null) => (v == null ? 'not reported' : `${v} inches`);
  const bar = (v: number | null, color: string) =>
    v == null ? <View style={{ height: 19 }} /> : (
      <View style={{ height: 19, justifyContent: 'center' }}>
        <View style={{ height: 10, width: v === 0 ? 2 : `${(v / scale) * 100}%`, backgroundColor: color }} />
      </View>
    );

  return (
    <Section title="Snow by day" note="Inches in the National Weather Service forecast">
      {tDays == null && mDays == null ? (
        <T>Not in the report right now.</T>
      ) : (
        <>
          <View style={{ flexDirection: 'row', gap: 16, marginBottom: 6 }}>
            {RESORT_IDS.map(id => (
              <View key={id} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <View style={{ width: 10, height: 10, backgroundColor: id === 'timberline' ? c.timberline : c.meadows }} />
                <T kind="small" tone="muted">{RESORT_NAME[id]}</T>
              </View>
            ))}
          </View>
          {dates.map((date, i) => {
            const td = tDays?.find(d => d.date === date) ?? null;
            const md = mDays?.find(d => d.date === date) ?? null;
            const partial = (td != null && !td.complete) || (md != null && !md.complete);
            return (
              <View key={date} accessible accessibilityLabel={`${dayLabel(date, today)}. Timberline ${words(td?.snowIn ?? null)}, Meadows ${words(md?.snowIn ?? null)}`}
                style={{ flexDirection: 'row', gap: 12, paddingVertical: 10, borderTopWidth: i ? StyleSheet.hairlineWidth : 0, borderColor: c.line }}>
                <View style={{ width: 64 }}>
                  <T kind="label">{dayLabel(date, today)}</T>
                  {partial ? <T kind="small" tone="muted">part day</T> : null}
                </View>
                <View style={{ flex: 1, justifyContent: 'center', gap: 3 }}>
                  {bar(td?.snowIn ?? null, c.timberline)}
                  {bar(md?.snowIn ?? null, c.meadows)}
                </View>
                <View style={{ width: 64, alignItems: 'flex-end', justifyContent: 'center', gap: 3 }}>
                  <T kind="label">{td?.snowIn == null ? '–' : `${td.snowIn}″`}</T>
                  <T kind="label">{md?.snowIn == null ? '–' : `${md.snowIn}″`}</T>
                </View>
              </View>
            );
          })}
        </>
      )}
      <Source block={tBlock} />
      <Source block={mBlock} />
    </Section>
  );
}

const us = (v: number) => v.toLocaleString('en-US');

const tempLine = (d: ForecastDay) => {
  const parts: string[] = [];
  if (d.highF != null) parts.push(`High ${Math.round(d.highF)}°`);
  if (d.lowF != null) parts.push(`low ${Math.round(d.lowF)}°`);
  return parts.length ? parts.join(', ') : 'Not reported';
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
                <T kind="strong">{dayLabel(d.date, today)}</T>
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
            {hours.map(h => (
              <View key={h.time} style={{ width: 62, gap: 2 }}>
                <T kind="small" tone="muted">{pacificHour(h.time)}</T>
                <T kind="figure">{h.tempF == null ? '–' : `${Math.round(h.tempF)}°`}</T>
                <T kind="small" tone="link">{h.snowIn != null && h.snowIn > 0 ? `${h.snowIn}″` : ' '}</T>
                <T kind="label">{h.windMph == null ? '–' : `${Math.round(h.windMph)}`}</T>
                {h.gustMph != null ? <T kind="small" tone="muted">gust {Math.round(h.gustMph)}</T> : null}
              </View>
            ))}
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
    const label = offset === 0 ? 'Now' : h ? `${pacificWeekday(h.time)} ${pacificHour(h.time)}` : `+${offset} h`;
    const value = h?.freezingLevelFt != null ? feet(h.freezingLevelFt) : 'Not reported';
    return { label, value };
  });
  return (
    <Section title="Freezing level">
      {point && hours.length > 0
        ? rows.map((r, i) => <Line key={r.label} first={i === 0} label={r.label} value={r.value} />)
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
            {s.snowDepthObservedAt ? <T kind="small" tone="muted" style={{ marginTop: 6 }}>Read {inSentence(s.snowDepthObservedAt, now)}</T> : null}
          </View>
        ))
      )}
      <Source block={block} />
    </Section>
  );
}