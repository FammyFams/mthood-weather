import { StyleSheet, View } from 'react-native';
import { chainRule, freshness, type ChainRule } from '../derive';
import { Columns } from '../columns';
import { inches, Line, OutLink, RESORT_IDS, RESORT_NAME, Section, Source, T } from '../kit';
import type { Snapshot } from '../snapshot';
import { useReport } from '../store';
import { GUTTER, useTheme } from '../theme';
import { stamp } from '../when';

const VERDICT: Record<ChainRule, { text: string; tone: 'hold' | 'good' | 'ink' }> = {
  required: { text: 'Chains required', tone: 'hold' },
  carry: { text: 'Carry chains or traction tires', tone: 'hold' },
  none: { text: 'No chain restrictions', tone: 'good' },
  unknown: { text: 'Chain rule not clear', tone: 'ink' },
};

/** A friendly place for the section note: the station ODOT publishes under, or the segment text. */
const friendlyPlace = (station: string, segment: string) =>
  station.includes('GOVERNMENT CAMP') ? 'Government Camp'
    : station.includes('BENNETT PASS') ? 'Bennett Pass and Meadows'
      : segment;

export function Roads({ report }: { report: Snapshot }) {
  const c = useTheme();
  const { now } = useReport();
  const block = report.blocks.roads;
  const roads = block?.data;
  const events = roads?.closureEvents ?? [];

  return (
    <>
      {freshness(block, now) === 'stale' && (
        <View style={{ paddingHorizontal: GUTTER, paddingTop: 14 }}>
          <T kind="small" tone="hold">This road report is an old copy. Check TripCheck before you drive.</T>
        </View>
      )}

      {events.length > 0 && (
        <View style={{ backgroundColor: c.notice, paddingHorizontal: GUTTER, paddingVertical: 14 }}>
          {events.map((e, i) => (
            <View key={`${e.highway}-${e.segment}-${i}`} style={i ? { paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.line } : undefined}>
              <T kind="strong" style={{ color: c.noticeInk }}>{e.impact}</T>
              <T kind="small" style={{ color: c.noticeInk }}>{e.highway}, {e.segment}</T>
              {e.details ? <T kind="small" style={{ color: c.noticeInk }}>{e.details}</T> : null}
              {e.updatedAt ? <T kind="small" style={{ color: c.noticeInk }}>ODOT updated {stamp(e.updatedAt)}</T> : null}
            </View>
          ))}
        </View>
      )}

      <Columns
        left={
          <>
            {roads?.segments.map(s => {
              const verdict = VERDICT[chainRule(s.chains)];
              return (
                <Section key={`${s.highway}-${s.station}`} title={s.highway} note={friendlyPlace(s.station, s.segment)}>
                  <T kind="section" tone={verdict.tone}>{verdict.text}</T>
                  {s.chains
                    ? <T kind="body" style={{ marginTop: 4 }}>{s.chains}</T>
                    : <T kind="body" style={{ marginTop: 4 }}>ODOT has not reported a chain rule here.</T>}
                  <View style={{ marginTop: 8 }}>
                    <Line first label="Pavement" value={s.pavement ?? 'Not reported'} />
                    <Line label="Air temperature" value={s.airTempF == null ? 'Not reported' : `${Math.round(s.airTempF)}°F`} />
                    <Line label="New snow" value={inches(s.newSnowIn)} />
                    <Line label="Snow at the roadside" value={inches(s.roadsideSnowIn)} />
                  </View>
                  <T kind="small" tone="muted" style={{ marginTop: 8 }}>
                    {s.updatedAt ? `ODOT updated ${stamp(s.updatedAt)}` : 'ODOT gave no update time.'}
                  </T>
                </Section>
              );
            })}

            {!roads && (
              <Section title="Road report">
                <T>The ODOT road report is not available right now. Check TripCheck before you drive.</T>
              </Section>
            )}
          </>
        }
        right={
          <>
            <Section title="What the resorts say">
              {RESORT_IDS.map(id => {
                const text = report.blocks[`report.${id}`]?.data?.roads;
                return (
                  <View key={id} style={{ marginBottom: 14 }}>
                    <T kind="strong">{RESORT_NAME[id]}</T>
                    <T tone={text ? 'ink' : 'muted'}>{text || 'Not reported'}</T>
                  </View>
                );
              })}
            </Section>

            <Section title="Before you leave">
              <Source block={block} />
              <T style={{ marginTop: 10 }}>Conditions change faster than this report. Check TripCheck last.</T>
              <OutLink label="Open TripCheck" url="https://www.tripcheck.com/" />
            </Section>
          </>
        }
      />
    </>
  );
}
