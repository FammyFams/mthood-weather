import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { chainRule, freshness, liftLine, snowTotal, upcoming } from '../derive';
import { openLink, RESORT_IDS, RESORT_NAME, Section, T, tap, TextButton, type ResortId } from '../kit';
import { pacificStamp } from '../model/units';
import { MountainHero } from '../mountain';
import type { Snapshot } from '../snapshot';
import { useReport } from '../store';
import { font, GUTTER, useTheme } from '../theme';

const ALERTS_PAGE = 'https://forecast.weather.gov/MapClick.php?lat=45.3311&lon=-121.711';

export function Today({ report }: { report: Snapshot }) {
  return (
    <>
      <MountainHero report={report} />
      <Alerts report={report} />
      <Roads report={report} />
      <Compare report={report} />
      <Words report={report} />
    </>
  );
}

function Alerts({ report }: { report: Snapshot }) {
  const c = useTheme();
  const { now } = useReport();
  const block = report.blocks.alerts;
  const alerts = (block?.data ?? []).filter(a => !a.ends || Date.parse(a.ends) > now);
  if (freshness(block, now) === 'missing') {
    return <View style={{ padding: GUTTER }}><T kind="small" tone="hold">Weather alerts could not be checked. See weather.gov before you go.</T></View>;
  }
  return alerts.map(a => {
    const starts = a.onset && Date.parse(a.onset) > now ? `From ${pacificStamp(a.onset, new Date(now))}` : 'In effect now';
    return (
      <Pressable key={a.id} accessibilityRole="link" onPress={() => openLink(ALERTS_PAGE)}
        style={({ pressed }) => ({ backgroundColor: c.notice, paddingHorizontal: GUTTER, paddingVertical: 14, opacity: pressed ? 0.7 : 1 })}>
        <T kind="strong" style={{ color: c.noticeInk }}>{a.event}</T>
        <T kind="small" style={{ color: c.noticeInk }}>{starts}{a.ends ? ` until ${pacificStamp(a.ends, new Date(now))}` : ''}. Read it at weather.gov</T>
      </Pressable>
    );
  });
}

const RULE = { required: 'Chains required', carry: 'Carry chains or traction tires', none: 'No chain restrictions', unknown: 'Read ODOT’s note' };

function Roads({ report }: { report: Snapshot }) {
  const c = useTheme();
  const { now } = useReport();
  const block = report.blocks.roads;
  const roads = block?.data;
  const old = freshness(block, now) !== 'fresh';
  return (
    <Pressable accessibilityRole="button" accessibilityHint="Opens the Roads tab" onPress={() => { tap(); router.navigate('/roads'); }}
      style={({ pressed }) => ({ paddingHorizontal: GUTTER, paddingTop: 22, opacity: pressed ? 0.6 : 1 })}>
      <T kind="section">The drive up</T>
      {!roads && <T tone="hold" style={{ marginTop: 6 }}>Road report not available. Check TripCheck before you leave.</T>}
      {roads && roads.closureEvents.length > 0 && <T kind="strong" tone="hold" style={{ marginTop: 6 }}>{roads.closureEvents.length === 1 ? '1 closure or restriction' : `${roads.closureEvents.length} closures or restrictions`} on the way</T>}
      {roads?.segments.map((s, i) => {
        const rule = chainRule(s.chains);
        return (
          <View key={s.highway} style={{ flexDirection: 'row', gap: 12, paddingVertical: 10, marginTop: i ? 0 : 6, borderTopWidth: i ? StyleSheet.hairlineWidth : 0, borderColor: c.line }}>
            <T kind="figure" style={{ width: 58 }}>{s.highway}</T>
            <View style={{ flex: 1 }}>
              <T kind="strong" tone={rule === 'required' || rule === 'carry' ? 'hold' : 'ink'}>{RULE[rule]}</T>
              <T kind="small" tone="muted">{s.pavement ?? 'Pavement not reported'}{s.airTempF == null ? '' : `, ${Math.round(s.airTempF)}°F`}</T>
            </View>
          </View>
        );
      })}
      {roads && old && <T kind="small" tone="hold">This road report is an old copy.</T>}
    </Pressable>
  );
}

function Compare({ report }: { report: Snapshot }) {
  const c = useTheme();
  const { now } = useReport();
  const b = report.blocks;
  const snow = (id: ResortId) => b[`report.${id}`]?.data?.snow;
  const depth = (id: ResortId) => snow(id)?.depths.reduce<{ inches: number | null; elevationFt: number | null } | null>((low, d) =>
    d.inches != null && (low == null || (d.elevationFt ?? 0) < (low.elevationFt ?? 0)) ? d : low, null);
  const rows: { label: string; value: (id: ResortId) => string | null; words?: boolean }[] = [
    { label: '12 hours', value: id => figure(snow(id)?.h12In) },
    { label: '48 hours', value: id => figure(snow(id)?.h48In) },
    { label: '72 hours', value: id => figure(snow(id)?.h72In) },
    { label: 'Base depth', value: id => figure(depth(id)?.inches) },
    { label: 'Season', value: id => figure(snow(id)?.seasonIn) },
    { label: 'Forecast, next 24 h', value: id => figure(snowTotal(upcoming(b[`forecast.${id}`]?.data?.hours ?? [], now), 24)) },
    { label: 'Lifts', words: true, value: id => liftLine(b[`ops.${id}`]?.data?.lifts) },
  ];
  const stale = RESORT_IDS.filter(id => freshness(b[`report.${id}`], now) !== 'fresh');
  return (
    <View style={{ paddingHorizontal: GUTTER, paddingTop: 30 }}>
      <T kind="section" accessibilityRole="header">New snow, last 24 hours</T>
      <View style={{ flexDirection: 'row', gap: 20, marginTop: 10, paddingBottom: 14 }}>
        {RESORT_IDS.map(id => {
          const v = snow(id)?.h24In;
          const since = id === 'timberline' ? snow(id)?.since5amIn : snow(id)?.overnightIn;
          return (
            <Pressable key={id} accessibilityRole="button" accessibilityLabel={`${RESORT_NAME[id]}: ${v == null ? '24 hour snow not reported' : `${v} inches in 24 hours`}`}
              accessibilityHint="Opens this resort" onPress={() => { tap(); router.navigate({ pathname: '/resorts', params: { id } }); }}
              style={({ pressed }) => ({ flex: 1, opacity: pressed ? 0.6 : 1 })}>
              <T kind="strong">{RESORT_NAME[id]}</T>
              <T maxFontSizeMultiplier={1.15} adjustsFontSizeToFit numberOfLines={1}
                style={{ fontFamily: font.figure, fontSize: v == null ? 24 : 76, lineHeight: 80, letterSpacing: v == null ? 0 : -2.5, fontVariant: ['tabular-nums'], color: v == null ? c.muted : c.ink }}>
                {figure(v) ?? 'Not reported'}
              </T>
              <T kind="small" tone="muted">{since == null ? ' ' : `${since}″ ${id === 'timberline' ? 'since 5 AM' : 'overnight'}`}</T>
            </Pressable>
          );
        })}
      </View>
      {rows.map(r => (
        <View key={r.label} accessible accessibilityLabel={`${r.label}. ${RESORT_IDS.map(id => `${RESORT_NAME[id]}: ${r.value(id) ?? 'not reported'}`).join('. ')}`}
          style={{ borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.line, paddingVertical: 9 }}>
          <T kind="small" tone="muted">{r.label}</T>
          <View style={{ flexDirection: 'row', gap: 20 }}>
            {RESORT_IDS.map(id => {
              const v = r.value(id);
              return <T key={id} kind={v == null || r.words ? 'strong' : 'section'} tone={v == null ? 'muted' : 'ink'} style={{ flex: 1, fontVariant: ['tabular-nums'] }}>{v ?? 'Not reported'}</T>;
            })}
          </View>
        </View>
      ))}
      <T kind="small" tone="muted" style={{ marginTop: 8 }}>Snow, depth and lifts are what each resort reports. The forecast is from the National Weather Service.</T>
      {stale.length > 0 && <T kind="small" tone="hold" style={{ marginTop: 4 }}>{stale.map(id => RESORT_NAME[id]).join(' and ')}: old copy of the resort’s report.</T>}
    </View>
  );
}

const figure = (v: number | null | undefined) => (v == null ? null : `${v}″`);

function Words({ report }: { report: Snapshot }) {
  return (
    <Section title="In the resorts’ own words">
      {RESORT_IDS.map(id => {
        const text = report.blocks[`report.${id}`]?.data?.bulletin.join(' ');
        return (
          <View key={id} style={{ marginBottom: 14 }}>
            <T kind="strong">{RESORT_NAME[id]}</T>
            <T numberOfLines={4} tone={text ? 'ink' : 'muted'}>{text || 'Not reported'}</T>
            {text ? <TextButton label={`More from ${RESORT_NAME[id]}`} onPress={() => { tap(); router.navigate({ pathname: '/resorts', params: { id } }); }} /> : null}
          </View>
        );
      })}
      <T kind="small" tone="muted">Unofficial and not connected to either resort. Conditions change between reports.</T>
    </Section>
  );
}
