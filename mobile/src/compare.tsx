import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path, Line, Rect, ClipPath, Defs, G } from 'react-native-svg';
import type { Snapshot } from './model/schema/snapshot';
import { SKYLINE } from './model/skyline';
import { colors, Heading, Source, fmt, isOld, pt } from './ui';

const W = 284, H = 80, MIN_LON = -121.82, MAX_LON = -121.568, MIN_FT = 3000, MAX_FT = 11800;
const x = (l: number) => ((l - MIN_LON) / (MAX_LON - MIN_LON)) * W;
const y = (f: number) => H - ((f - MIN_FT) / (MAX_FT - MIN_FT)) * H;

function profile(slFt: number | null) {
  const pts = SKYLINE.map(([lon, ft]) => `${x(lon).toFixed(1)},${y(ft).toFixed(1)}`).join(' ');
  const snow = slFt == null ? null : Math.max(0, Math.min(H, y(slFt)));
  return { pts, snow };
}

function Mountain({ slFt, hour }: { slFt: number | null; hour: string | null }) {
  const { pts, snow } = profile(slFt);
  const forest = `M0,${H} ${pts} ${W},${H} Z`;
  const clipY = snow != null ? snow : 0;
  return (
    <View style={s.mtnWrap}>
      <Svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H}>
        <Rect x={0} y={0} width={W} height={H} fill={colors.ice} />
        <Path d={forest} fill={colors.forest} />
        {snow != null && (
          <Defs>
            <ClipPath id="snowClip">
              <Rect x={0} y={0} width={W} height={clipY} />
            </ClipPath>
          </Defs>
        )}
        {snow != null && (
          <G clipPath="url(#snowClip)">
            <Path d={forest} fill={colors.snow} />
          </G>
        )}
        {snow != null && (
          <Line x1={0} y1={snow} x2={W} y2={snow} stroke={colors.blue}
            strokeDasharray="4 3" strokeWidth={1} />
        )}
      </Svg>
      <Text style={s.mtnLabel}>
        {hour ? `Timberline snow level ${fmt(slFt, ' ft')} · ${hour}` : 'Snow level unavailable'}
      </Text>
    </View>
  );
}

function Big({ label, val }: { label: string; val: string }) {
  return (
    <View style={s.big}>
      <Text style={s.bigNum}>{val}</Text>
      <Text style={s.bigLbl}>{label}</Text>
    </View>
  );
}

function cap(n: 'timberline' | 'meadows') {
  return n.charAt(0).toUpperCase() + n.slice(1);
}

function Resort({ name, snap }: { name: 'timberline' | 'meadows'; snap: Snapshot }) {
  const r = snap.blocks[`report.${name}` as const];
  const ops = snap.blocks[`ops.${name}` as const];
  const sn = r?.data?.snow;
  const st = !r || r.status !== 'ok' || isOld(r.collectedAt);
  const liftsOpen = ops?.data?.lifts?.filter((l) => l.status === 'open').length;
  return (
    <View style={s.col}>
      <Text style={s.colTitle}>{cap(name)}</Text>
      {st && <Text style={s.warn}>Stale or missing</Text>}
      <Big label="12h" val={fmt(sn?.h12In, '"')} />
      <Big label="24h" val={fmt(sn?.h24In, '"')} />
      <Text style={s.sm}>48h: {fmt(sn?.h48In, '"')}</Text>
      <Text style={s.sm}>72h: {fmt(sn?.h72In, '"')}</Text>
      {sn?.depths?.[0] && <Text style={s.sm}>Depth: {fmt(sn.depths[0].inches, '"')}</Text>}
      {liftsOpen != null && <Text style={s.sm}>Lifts open: {liftsOpen}</Text>}
      <Text style={s.sm}>
        {name === 'timberline'
          ? `Since 5am: ${fmt(sn?.since5amIn, '"')}`
          : `Overnight: ${fmt(sn?.overnightIn, '"')}`}
      </Text>
    </View>
  );
}

function nwsSum(hours: { snowIn: number | null }[] | undefined) {
  if (!hours || hours.length < 24) return null;
  const slice = hours.slice(0, 24);
  if (slice.some(h => h.snowIn == null)) return null;
  return slice.reduce((a, h) => a + (h.snowIn ?? 0), 0);
}

function Nws24({ snap }: { snap: Snapshot }) {
  const t = snap.blocks['forecast.timberline'];
  const m = snap.blocks['forecast.meadows'];
  const tSum = nwsSum(t?.data?.hours);
  const mSum = nwsSum(m?.data?.hours);
  return (
    <View style={s.nwsRow}>
      <View style={s.col}>
        <Text style={s.colTitle}>Timberline</Text>
        <Text style={s.bigNum}>{tSum != null ? fmt(tSum, '"') : 'Not reported'}</Text>
      </View>
      <View style={s.col}>
        <Text style={s.colTitle}>Meadows</Text>
        <Text style={s.bigNum}>{mSum != null ? fmt(mSum, '"') : 'Not reported'}</Text>
      </View>
    </View>
  );
}

export function Compare({ snapshot }: { snapshot: Snapshot }) {
  const tf = snapshot.blocks['forecast.timberline'];
  const h0 = tf?.data?.hours?.[0];
  const hourLabel = h0?.time ? pt(h0.time) : null;
  return (
    <View style={{ backgroundColor: colors.snow }}>
      <Mountain slFt={h0?.snowLevelFt ?? null} hour={hourLabel} />
      <Heading>Resort reports</Heading>
      <View style={s.row}>
        <Resort name="timberline" snap={snapshot} />
        <Resort name="meadows" snap={snapshot} />
      </View>
      <Heading>NWS snow forecast · 24 hours</Heading>
      <Nws24 snap={snapshot} />
      <Heading>Sources</Heading>
      <Source block={tf} />
      <Source block={snapshot.blocks['forecast.meadows']} />
      <Source block={snapshot.blocks['report.timberline']} />
      <Source block={snapshot.blocks['ops.timberline']} />
      <Source block={snapshot.blocks['report.meadows']} />
      <Source block={snapshot.blocks['ops.meadows']} />
    </View>
  );
}

const s = StyleSheet.create({
  mtnWrap: { alignItems: 'center', marginVertical: 6 },
  mtnLabel: { color: colors.muted, fontSize: 13, marginTop: 2 },
  row: { flexDirection: 'row', gap: 10, paddingHorizontal: 10 },
  col: { flex: 1, alignItems: 'center', marginBottom: 8 },
  colTitle: { color: colors.forest, fontSize: 16, fontWeight: '700', marginBottom: 2 },
  big: { alignItems: 'center', marginVertical: 2 },
  bigNum: { color: colors.ink, fontSize: 26, fontWeight: '800' },
  bigLbl: { color: colors.muted, fontSize: 12, fontWeight: '600' },
  sm: { color: colors.ink, fontSize: 14, marginVertical: 1 },
  warn: { color: colors.warning, fontSize: 13, fontWeight: '700', marginBottom: 4 },
  nwsRow: { flexDirection: 'row', gap: 10, paddingHorizontal: 10, marginBottom: 8 },
});