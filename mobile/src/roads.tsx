import { Fragment } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import type { Snapshot } from './model/schema/snapshot';
import { Source, Heading, Row, OutLink, colors, pt, fmt } from './ui';

export function Roads({ snapshot }: { snapshot: Snapshot }) {
  const data = snapshot.blocks.roads?.data;
  const segments = data?.segments;
  const events = data?.closureEvents;

  return (
    <Fragment>
      <Heading>Check TripCheck before driving</Heading>
      <OutLink label="TripCheck" url="https://www.tripcheck.com/" />
      <Source block={snapshot.blocks.roads} />

      {events && events.length > 0 && (
        <View style={styles.section}>
          {events.map((e, i) => (
            <Fragment key={i}>
              <Text style={styles.eventText}>{e.highway} {e.segment} — {e.impact}: {e.details || 'No details'}</Text>
              <Text style={styles.timestamp}>{pt(e.updatedAt)}</Text>
              <View style={styles.rule} />
            </Fragment>
          ))}
        </View>
      )}

      {segments && segments.length > 0 && (
        <View style={styles.section}>
          {segments.map((s, i) => (
            <Fragment key={i}>
              <Text style={styles.segmentTitle}>{s.highway} {s.segment} ({s.station})</Text>
              <Text style={styles.timestamp}>{pt(s.updatedAt)}</Text>
              <Row label="Pavement" value={s.pavement || 'Not reported'} />
              <Row label="Chains" value={s.chains || 'Not reported'} />
              <Row label="Temperature" value={fmt(s.airTempF, '°F')} />
              <Row label="New Snow" value={fmt(s.newSnowIn, ' in')} />
              <Row label="Roadside Snow" value={fmt(s.roadsideSnowIn, ' in')} />
              <View style={styles.rule} />
            </Fragment>
          ))}
        </View>
      )}
    </Fragment>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: 12 },
  eventText: { color: colors.ink, fontSize: 16, fontWeight: '500' },
  timestamp: { color: colors.muted, fontSize: 12, marginBottom: 4 },
  segmentTitle: { color: colors.forest, fontSize: 17, fontWeight: '700', marginTop: 12 },
  rule: { height: StyleSheet.hairlineWidth, backgroundColor: colors.line, marginVertical: 8 },
});