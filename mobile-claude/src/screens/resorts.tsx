import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Columns, useWide } from '../columns';
import { liftLine } from '../derive';
import type { Block } from '../model/envelope';
import type { Facility, OpStatus, Operations, ResortReport, SnowReport, StationReading, Trail } from '../model/schema/resort';
import {
  feet,
  inches,
  Line,
  RESORT_IDS,
  RESORT_NAME,
  Section,
  Segments,
  Source,
  STATUS_WORD,
  StatusMark,
  T,
  tap,
  TextButton,
  TrailMark,
  type ResortId,
} from '../kit';
import type { Snapshot } from '../snapshot';
import { useReport } from '../store';
import { GUTTER, useTheme } from '../theme';
import { stamp } from '../when';
import { ResortNews } from './news';

/** The order lifts are listed in, best to worst. The resort's own order is kept inside a group. */
const LIFT_ORDER: OpStatus[] = ['open', 'hold', 'scheduled', 'unknown', 'closed'];

/** The line every section without data falls back to. The source still gets credit. */
function NotInReport({ block }: { block: Block<unknown> | undefined }) {
  return (
    <>
      <T>Not in the report right now.</T>
      <Source block={block} />
    </>
  );
}

export function Resorts({ report }: { report: Snapshot }) {
  const params = useLocalSearchParams<{ id?: string }>();
  const id: ResortId = params.id === 'meadows' ? 'meadows' : 'timberline';
  const wide = useWide();

  if (wide) {
    return (
      <Columns
        left={
          <>
            <T kind="title" accessibilityRole="header" style={{ paddingHorizontal: GUTTER, paddingTop: 20 }}>{RESORT_NAME.timberline}</T>
            <Resort report={report} id="timberline" />
          </>
        }
        right={
          <>
            <T kind="title" accessibilityRole="header" style={{ paddingHorizontal: GUTTER, paddingTop: 20 }}>{RESORT_NAME.meadows}</T>
            <Resort report={report} id="meadows" />
          </>
        }
      />
    );
  }

  return (
    <>
      <Segments
        options={RESORT_IDS.map(resort => ({ id: resort, label: RESORT_NAME[resort] }))}
        value={id}
        onChange={next => router.setParams({ id: next })}
      />
      <Resort report={report} id={id} />
    </>
  );
}

function Resort({ report, id }: { report: Snapshot; id: ResortId }) {
  const ops = report.blocks[`ops.${id}`];
  const rep = report.blocks[`report.${id}`];
  const data = rep?.data;
  const parks = ops?.data?.parks ?? [];
  const parking = ops?.data?.parking ?? [];

  return (
    <>
      <ResortNews report={report} id={id} />
      <Lifts ops={ops?.data ?? null} block={ops} />
      <Snow id={id} snow={data?.snow ?? null} block={rep} />
      <Stations stations={data?.stations ?? null} block={rep} />
      <Runs key={id} ops={ops?.data ?? null} block={ops} />
      {parks.length > 0 && <FacilityList title="Terrain parks" items={parks} />}
      {parking.length > 0 && <FacilityList title="Parking" items={parking} />}
    </>
  );
}

function Lifts({ ops, block }: { ops: Operations | null; block: Block<Operations> | undefined }) {
  const c = useTheme();
  const lifts = ops
    ? [...ops.lifts].sort((a, b) => LIFT_ORDER.indexOf(a.status) - LIFT_ORDER.indexOf(b.status))
    : [];
  return (
    <Section title="Lifts" note={liftLine(ops?.lifts)}>
      {ops
        ? lifts.map((l, i) => (
          <View key={l.name} style={{ flexDirection: 'row', gap: 10, paddingVertical: 10, borderTopWidth: i === 0 ? 0 : StyleSheet.hairlineWidth, borderColor: c.line }}>
            <StatusMark status={l.status} />
            <View style={{ flex: 1 }}>
              <T kind="strong">{l.name}</T>
              {l.hours ? <T kind="small" tone="muted">{l.hours}</T> : null}
              {l.note ? <T kind="small" tone="muted">{l.note}</T> : null}
            </View>
            <T kind="label" tone={l.status === 'hold' ? 'hold' : 'ink'} style={{ alignSelf: 'center', textAlign: 'right' }}>
              {l.statusText || STATUS_WORD[l.status]}
            </T>
          </View>
        ))
        : <NotInReport block={block} />}
      {ops && <Source block={block} />}
    </Section>
  );
}

function Snow({ id, snow, block }: { id: ResortId; snow: SnowReport | null; block: Block<ResortReport> | undefined }) {
  if (!snow) {
    return (
      <Section title="Snow">
        <NotInReport block={block} />
      </Section>
    );
  }
  const rows: { label: string; value: string }[] = [];
  if (id === 'meadows') rows.push({ label: 'Overnight', value: inches(snow.overnightIn) });
  if (id === 'timberline') rows.push({ label: 'Since 5 AM', value: inches(snow.since5amIn) });
  rows.push(
    { label: '12 hours', value: inches(snow.h12In) },
    { label: '24 hours', value: inches(snow.h24In) },
    { label: '48 hours', value: inches(snow.h48In) },
    { label: '72 hours', value: inches(snow.h72In) },
  );
  if (snow.d7In != null) rows.push({ label: '7 days', value: inches(snow.d7In) });
  rows.push({ label: 'Season', value: inches(snow.seasonIn) });
  for (const d of snow.depths) {
    rows.push({
      label: d.elevationFt == null ? d.label : `${d.label} at ${feet(d.elevationFt)}`,
      value: inches(d.inches),
    });
  }
  return (
    <Section title="Snow">
      {rows.map((r, i) => <Line key={r.label} first={i === 0} label={r.label} value={r.value} />)}
      {snow.surface ? <T style={{ marginTop: 10 }}>{snow.surface}</T> : null}
      <Source block={block} />
    </Section>
  );
}

function Stations({ stations, block }: { stations: StationReading[] | null; block: Block<ResortReport> | undefined }) {
  const c = useTheme();
  const { now } = useReport();
  return (
    <Section title="At the weather stations">
      {!stations ? (
        <NotInReport block={block} />
      ) : (
        <>
          {stations.map((s, i) => {
            const readAt = s.observedAt == null ? null : stamp(s.observedAt);
            const old = s.observedAt != null && now - Date.parse(s.observedAt) > 3 * 60 * 60_000;
            const detail = [
              s.elevationFt == null ? null : feet(s.elevationFt),
              readAt == null ? null : `Read ${readAt}`,
            ].filter((part): part is string => part != null).join(', ');
            const wind = s.windMph == null
              ? 'Wind not reported'
              : `Wind${s.windDir == null ? '' : ` ${s.windDir}`} ${s.windMph} mph${s.gustMph == null ? '' : `, gusts ${s.gustMph}`}`;
            return (
              <View key={`${s.name}-${i}`} style={{ flexDirection: 'row', gap: 16, paddingVertical: 10, borderTopWidth: i === 0 ? 0 : StyleSheet.hairlineWidth, borderColor: c.line }}>
                <View style={{ flex: 1 }}>
                  <T kind="strong">{s.name}</T>
                  {detail ? (
                    <T kind="small" tone={old ? 'hold' : 'muted'}>{old ? `${detail}, old reading` : detail}</T>
                  ) : null}
                  <T kind="small" tone="muted">{wind}</T>
                </View>
                <T kind="section" tone={s.tempF == null ? 'muted' : 'ink'} style={{ alignSelf: 'center' }}>
                  {s.tempF == null ? 'Not reported' : `${Math.round(s.tempF)}°F`}
                </T>
              </View>
            );
          })}
          {stations.length === 0 && <T>Not reported</T>}
          <Source block={block} />
        </>
      )}
    </Section>
  );
}

type TrailFilter = 'open' | 'all';

function Runs({ ops, block }: { ops: Operations | null; block: Block<Operations> | undefined }) {
  const [filter, setFilter] = useState<TrailFilter>('open');
  const trails = ops?.trails ?? [];
  const complete = ops != null && ops.trailsComplete;
  const open = trails.filter(t => t.status === 'open').length;
  const withArea = trails.filter(t => t.area != null).length;
  const grouped = withArea * 2 > trails.length;
  const visible = complete
    ? filter === 'open'
      ? trails.filter(t => t.status === 'open')
      : [...trails.filter(t => t.status === 'open'), ...trails.filter(t => t.status !== 'open')]
    : trails;
  return (
    <Section
      title={complete ? 'Runs' : 'Groomed runs'}
      note={
        complete
          ? `${open} of ${trails.length} open`
          : ops ? 'This resort lists groomed runs only, not which runs are open.' : undefined
      }>
      {ops ? (
        <>
          {complete && (
            <View style={{ flexDirection: 'row', gap: 20, marginBottom: 4 }}>
              {(['open', 'all'] as const).map(f => {
                const on = filter === f;
                return (
                  <Pressable
                    key={f}
                    accessibilityRole="button"
                    accessibilityLabel={f === 'open' ? 'Show open runs' : 'Show all runs'}
                    accessibilityState={{ selected: on }}
                    onPress={() => {
                      if (!on) {
                        tap();
                        setFilter(f);
                      }
                    }}
                    style={{ height: 44, justifyContent: 'center' }}>
                    <T kind="label" tone={on ? 'ink' : 'muted'} style={on ? { textDecorationLine: 'underline' } : undefined}>
                      {f === 'open' ? 'Open' : 'All'}
                    </T>
                  </Pressable>
                );
              })}
            </View>
          )}
          <RunList key={filter} trails={visible} grouped={grouped} />
        </>
      ) : (
        <NotInReport block={block} />
      )}
    </Section>
  );
}

/** Keyed by resort and filter, so a new choice always starts back at 12 rows. */
function RunList({ trails, grouped }: { trails: Trail[]; grouped: boolean }) {
  const c = useTheme();
  const [shownAll, setShownAll] = useState(false);
  if (trails.length === 0) return <T>No runs are listed as open right now.</T>;
  const visible = shownAll ? trails : trails.slice(0, 12);
  const groups: { area: string | null; trails: Trail[] }[] = [];
  if (grouped) {
    for (const t of visible) {
      const g = groups.find(group => group.area === t.area);
      if (g) g.trails.push(t);
      else groups.push({ area: t.area, trails: [t] });
    }
  } else {
    groups.push({ area: null, trails: visible });
  }
  return (
    <>
      {groups.map((g, gi) => (
        <View key={g.area ?? 'no area'}>
          {grouped && g.area != null && <T kind="label" tone="muted" style={{ marginTop: 14 }}>{g.area}</T>}
          {g.trails.map((t, ti) => {
            const closed = t.status != null && t.status !== 'open';
            const words = [
              t.groomed === true ? 'Groomed' : null,
              closed && t.status !== null ? (t.statusText || STATUS_WORD[t.status]) : null,
            ].filter((w): w is string => w != null);
            return (
              <View
                key={`${t.name}-${ti}`}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 10,
                  paddingVertical: 10,
                  borderTopWidth: ti === 0 && (gi === 0 || (grouped && g.area != null)) ? 0 : StyleSheet.hairlineWidth,
                  borderColor: c.line,
                }}>
                <TrailMark difficulty={t.difficulty} />
                <T kind="strong" tone={closed ? 'muted' : undefined} style={{ flex: 1 }}>{t.name}</T>
                {words.length > 0 && <T kind="small" tone="muted">{words.join(', ')}</T>}
              </View>
            );
          })}
        </View>
      ))}
      {trails.length > 12 && (
        <TextButton
          label={shownAll ? 'Show fewer' : `Show all ${trails.length} runs`}
          onPress={() => {
            tap();
            setShownAll(v => !v);
          }}
        />
      )}
    </>
  );
}

function FacilityList({ title, items }: { title: string; items: Facility[] }) {
  const c = useTheme();
  return (
    <Section title={title}>
      {items.map((f, i) => (
        <View key={f.name} style={{ flexDirection: 'row', gap: 10, paddingVertical: 10, borderTopWidth: i === 0 ? 0 : StyleSheet.hairlineWidth, borderColor: c.line }}>
          <StatusMark status={f.status} />
          <View style={{ flex: 1 }}>
            <T kind="strong">{f.name}</T>
            {f.note ? <T kind="small" tone="muted">{f.note}</T> : null}
          </View>
          <T kind="label" tone={f.status === 'hold' ? 'hold' : 'ink'} style={{ alignSelf: 'center', textAlign: 'right' }}>
            {f.statusText || STATUS_WORD[f.status]}
          </T>
        </View>
      ))}
    </Section>
  );
}