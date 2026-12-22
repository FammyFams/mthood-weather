import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { Snapshot } from './model/schema/snapshot';
import { Source, Heading, Body, Row, OutLink, colors, pt, fmt } from './ui';

type ResortId = 'meadows' | 'timberline';

const maxSnow = 12;

export function Forecast({ snapshot }: { snapshot: Snapshot }) {
  const [id, setId] = useState<ResortId>('timberline');
  const b = snapshot.blocks;
  const alerts = b.alerts?.data;
  const block = b[`forecast.${id}` as const];
  const days = block?.data?.days ?? [];
  const hours = block?.data?.hours ?? [];
  const freeze = b.freezing?.data?.find((f) => f.resortId === id)?.hours[0];

  return (
    <View>
      {alerts?.map((a) => (
        <View key={a.id}>
          <Row label="Event" value={a.event} />
          {a.headline != null && <Row label="Headline" value={a.headline} />}
          {a.severity != null && <Row label="Severity" value={a.severity} />}
          {a.onset != null && <Row label="Onset" value={pt(a.onset)} />}
          {a.ends != null && <Row label="Ends" value={pt(a.ends)} />}
          {a.areaDesc != null && <Row label="Area" value={a.areaDesc} />}
          {a.url != null && <OutLink label="Alert details" url={a.url} />}
        </View>
      ))}
      {alerts && alerts.length > 0 && <Source block={b.alerts} />}

      {!block?.data && <View style={{ paddingVertical: 24, alignItems: 'center' }}><Text style={{ color: colors.muted }}>No forecast data available</Text></View>}

      <View style={{ flexDirection: 'row', gap: 12, marginBottom: 12 }}>
        {(['timberline', 'meadows'] as const).map((r) => (
          <Pressable
            key={r}
            accessibilityRole="button"
            accessibilityState={{ selected: id === r }}
            onPress={() => setId(r)}
            style={{
              paddingVertical: 10,
              paddingHorizontal: 16,
              borderBottomWidth: id === r ? 2 : 0,
              borderColor: colors.forest,
            }}
          >
            <Text
              style={{
                color: colors.forest,
                fontSize: 16,
                fontWeight: id === r ? '700' : '400',
              }}
            >
              {r.charAt(0).toUpperCase() + r.slice(1)}
            </Text>
          </Pressable>
        ))}
      </View>

      {days.length > 0 && (
        <>
          <Heading>7-Day Snow</Heading>
          {days.map((d) => (
            <View key={d.date} style={{ marginBottom: 8 }}>
              <Row label={d.date} value={`${fmt(d.snowIn, '"')} snow${!d.complete ? ' (partial)' : ''}`} />
              <View
                style={{
                  height: 8,
                  backgroundColor: colors.line,
                  borderRadius: 4,
                  overflow: 'hidden',
                }}
              >
                <View
                  style={{
                    height: 8,
                    width: `${Math.min(((d.snowIn ?? 0) / maxSnow) * 100, 100)}%`,
                    backgroundColor: colors.forest,
                    borderRadius: 4,
                  }}
                />
              </View>
            </View>
          ))}
          <Source block={block} />
        </>
      )}

      {days.length > 0 && (
        <>
          <Heading>7-Day Detail</Heading>
          {days.map((d) => (
            <View key={d.date}>
              <Row label="Date" value={d.date} />
              <Row label="High" value={fmt(d.highF, '°F')} />
              <Row label="Low" value={fmt(d.lowF, '°F')} />
              <Row label="Wind" value={fmt(d.windMaxMph, ' mph')} />
              {!d.complete && <Body>Partial day</Body>}
            </View>
          ))}
          <Source block={block} />
        </>
      )}

      {hours.length > 0 && (
        <>
          <Heading>12-Hour Detail</Heading>
          {hours.slice(0, 12).map((h) => (
            <View key={h.time}>
              <Row label="Time" value={pt(h.time)} />
              <Row label="Temp" value={fmt(h.tempF, '°F')} />
              <Row label="Wind" value={fmt(h.windMph, ' mph')} />
              <Row label="Gusts" value={fmt(h.gustMph, ' mph')} />
              <Row label="Weather" value={h.weather ?? 'Not reported'} />
              <Row label="Snow Level" value={fmt(h.snowLevelFt, ' ft')} />
            </View>
          ))}
          <Source block={block} />
        </>
      )}

      {freeze && (
        <>
          <Heading>Freezing Level</Heading>
          <Row label="Time" value={pt(freeze.time)} />
          <Row label="Level" value={fmt(freeze.freezingLevelFt, ' ft')} />
          <Source block={b.freezing} />
        </>
      )}
    </View>
  );
}