import React, { useState } from 'react';
import { View, Text, Pressable, useWindowDimensions } from 'react-native';
import type { Snapshot } from './model/schema/snapshot';
import { Source, Heading, Body, Row, colors, pt, fmt } from './ui';

type Resort = 'timberline' | 'meadows';

const RESORTS: { id: Resort; label: string }[] = [
  { id: 'timberline', label: 'Timberline' },
  { id: 'meadows', label: 'Meadows' },
];

const DIFF_SHAPES: Record<string, string> = {
  green: '🟢',
  blue: '🔵',
  black: '⬛',
  'double-black': '⬛⬛',
  park: '🟩',
  other: '⚪',
};

const STATUS_WORDS: Record<string, string> = {
  open: 'Open',
  closed: 'Closed',
  hold: 'Hold',
  scheduled: 'Scheduled',
  unknown: 'Unknown',
};

function clip(text: string, max = 180): string {
  if (text.length <= max) return text;
  return text.slice(0, max - 1).trimEnd() + '…';
}

function TabRow({
  active,
  onSelect,
}: {
  active: Resort;
  onSelect: (r: Resort) => void;
}) {
  const { width } = useWindowDimensions();
  const tabWidth = (width - 36) / RESORTS.length;
  return (
    <View
      style={{
        flexDirection: 'row',
        borderBottomWidth: 1,
        borderBottomColor: colors.line,
        marginBottom: 12,
      }}
      accessibilityRole="tablist"
    >
      {RESORTS.map((r) => {
        const isActive = r.id === active;
        return (
          <Pressable
            key={r.id}
            accessibilityRole="tab"
            accessibilityState={{ selected: isActive }}
            onPress={() => onSelect(r.id)}
            style={{
              width: tabWidth,
              minHeight: 44,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Text
              style={{
                fontSize: 16,
                color: isActive ? colors.ink : colors.muted,
                textDecorationLine: isActive ? 'underline' : 'none',
                fontWeight: isActive ? '600' : '400',
              }}
            >
              {r.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function Stations({
  block,
}: {
  block: Snapshot['blocks']['report.timberline'];
}) {
  if (!block?.data) return null;
  const { stations } = block.data;
  if (!stations || stations.length === 0) return null;
  return (
    <View style={{ marginBottom: 16 }}>
      <Heading>Weather Stations</Heading>
      {stations.map((s, i) => (
        <View key={i} style={{ marginBottom: 10 }}>
          <Text style={{ fontSize: 15, fontWeight: '600', color: colors.ink }}>
            {s.name}
            {s.elevationFt != null ? ` · ${s.elevationFt}′` : ''}
          </Text>
          <Row label="Observed" value={pt(s.observedAt) ?? 'Not reported'} />
          <Row label="Temp" value={fmt(s.tempF, '°F')} />
          <Row
            label="Wind"
            value={
              s.windMph != null
                ? `${s.windMph} mph${s.gustMph != null ? ` gust ${s.gustMph}` : ''}${s.windDir ? ` ${s.windDir}` : ''}`
                : 'Not reported'
            }
          />
        </View>
      ))}
      <Source block={block} />
    </View>
  );
}

function Snow({
  block,
}: {
  block: Snapshot['blocks']['report.timberline'];
}) {
  if (!block?.data) return null;
  const { snow } = block.data;
  return (
    <View style={{ marginBottom: 16 }}>
      <Heading>Snow</Heading>
      <Row label="Depth" value={fmt(snow.seasonIn, '" season')} />
      <Row label="Surface" value={snow.surface ?? 'Not reported'} />
      {snow.overnightIn != null && (
        <Row label="Overnight" value={fmt(snow.overnightIn, '"')} />
      )}
      {snow.since5amIn != null && (
        <Row label="Since 5am" value={fmt(snow.since5amIn, '"')} />
      )}
      {snow.h24In != null && (
        <Row label="24 hr" value={fmt(snow.h24In, '"')} />
      )}
      {snow.h48In != null && (
        <Row label="48 hr" value={fmt(snow.h48In, '"')} />
      )}
      {snow.d7In != null && (
        <Row label="7 day" value={fmt(snow.d7In, '"')} />
      )}
      {snow.depths &&
        snow.depths.map((d, i) => (
          <Row
            key={i}
            label={`Depth${d.elevationFt != null ? ` ${d.elevationFt}′` : ''}`}
            value={fmt(d.inches, '"')}
          />
        ))}
      <Source block={block} />
    </View>
  );
}

function Bulletin({
  block,
}: {
  block: Snapshot['blocks']['report.timberline'];
}) {
  if (!block?.data) return null;
  const { bulletin } = block.data;
  if (!bulletin || bulletin.length === 0) return null;
  const text = clip(bulletin.join(' '));
  return (
    <View style={{ marginBottom: 16 }}>
      <Heading>Bulletin</Heading>
      <Body>{text}</Body>
      <Source block={block} />
    </View>
  );
}

function Lifts({
  block,
}: {
  block: Snapshot['blocks']['ops.timberline'];
}) {
  if (!block?.data) return null;
  const { lifts } = block.data;
  if (!lifts || lifts.length === 0) return null;
  return (
    <View style={{ marginBottom: 16 }}>
      <Heading>Lifts</Heading>
      {lifts.map((l, i) => (
        <View
          key={i}
          style={{
            borderBottomWidth: i < lifts.length - 1 ? 1 : 0,
            borderBottomColor: colors.line,
            paddingVertical: 6,
          }}
        >
          <Text style={{ fontSize: 15, fontWeight: '600', color: colors.ink }}>
            {l.name}
          </Text>
          <Row
            label="Status"
            value={
              l.statusText || STATUS_WORDS[l.status] || 'Unknown'
            }
          />
          {l.hours && <Row label="Hours" value={l.hours} />}
          {l.note && <Row label="Note" value={l.note} />}
        </View>
      ))}
      <Source block={block} />
    </View>
  );
}

function Runs({
  block,
}: {
  block: Snapshot['blocks']['ops.timberline'];
}) {
  const [expanded, setExpanded] = useState(false);
  if (!block?.data) return null;
  const { trails, trailsComplete } = block.data;
  if (!trails || trails.length === 0) return null;

  const show = expanded ? trails : trails.slice(0, 8);

  return (
    <View style={{ marginBottom: 16 }}>
      <Heading>{trailsComplete ? 'Runs' : 'Groomed runs'}</Heading>
      {show.map((t, i) => {
        const shape = t.difficulty ? DIFF_SHAPES[t.difficulty] ?? '' : '';
        const status = t.statusText || (t.status ? STATUS_WORDS[t.status] : null);
        return (
          <View
            key={i}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              paddingVertical: 5,
              borderBottomWidth: i < show.length - 1 ? 1 : 0,
              borderBottomColor: colors.line,
            }}
          >
            {shape ? (
              <Text style={{ fontSize: 13, marginRight: 6 }}>{shape}</Text>
            ) : null}
            <Text
              style={{ flex: 1, fontSize: 15, color: colors.ink }}
              numberOfLines={1}
            >
              {t.name}
            </Text>
            {status && (
              <Text style={{ fontSize: 13, color: colors.muted, marginLeft: 6 }}>
                {status}
              </Text>
            )}
          </View>
        );
      })}
      {trails.length > 8 && (
        <Pressable
          accessibilityRole="button"
          onPress={() => setExpanded((v) => !v)}
          style={{ minHeight: 44, justifyContent: 'center', alignItems: 'center' }}
        >
          <Text style={{ fontSize: 15, color: colors.blue, textDecorationLine: 'underline' }}>
            {expanded ? 'Show less' : `Show all ${trails.length} runs`}
          </Text>
        </Pressable>
      )}
      <Source block={block} />
    </View>
  );
}

export function Resorts({ snapshot }: { snapshot: Snapshot }) {
  const [resort, setResort] = useState<Resort>('timberline');

  const reportBlock =
    resort === 'timberline'
      ? snapshot.blocks['report.timberline']
      : snapshot.blocks['report.meadows'];

  const opsBlock =
    resort === 'timberline'
      ? snapshot.blocks['ops.timberline']
      : snapshot.blocks['ops.meadows'];

  return (
    <View>
      <TabRow active={resort} onSelect={setResort} />
      <Stations block={reportBlock} />
      <Snow block={reportBlock} />
      <Bulletin block={reportBlock} />
      <Lifts block={opsBlock} />
      <Runs block={opsBlock} />
    </View>
  );
}