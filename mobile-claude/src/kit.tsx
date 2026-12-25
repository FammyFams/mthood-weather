import * as Haptics from 'expo-haptics';
import { useFocusEffect, useScrollToTop } from 'expo-router/react-navigation';
import { useCallback, useRef, useState, type ReactNode } from 'react';
import { Alert, Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View, type ScrollViewInstance, type TextProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { CheckBar, RefreshMark } from './checking';
import { freshness } from './derive';
import type { Block } from './model/envelope';
import type { Difficulty, OpStatus } from './model/schema/resort';
import { useReport } from './store';
import type { BlockKey, Snapshot } from './snapshot';
import { font, GUTTER, useTheme } from './theme';
import { stamp, stampAgo } from './when';

export type ResortId = 'timberline' | 'meadows';
export const RESORT_IDS: ResortId[] = ['timberline', 'meadows'];
export const RESORT_NAME: Record<ResortId, string> = { timberline: 'Timberline', meadows: 'Meadows' };

export const tap = () => {
  if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
};

type Kind = 'body' | 'small' | 'strong' | 'title' | 'section' | 'figure' | 'label';
const kinds = StyleSheet.create({
  body: { fontFamily: font.body, fontSize: 16, lineHeight: 23 },
  small: { fontFamily: font.body, fontSize: 14, lineHeight: 19 },
  strong: { fontFamily: font.strong, fontSize: 16, lineHeight: 22 },
  title: { fontFamily: font.figure, fontSize: 34, lineHeight: 38, letterSpacing: -0.4 },
  section: { fontFamily: font.figure, fontSize: 22, lineHeight: 26, letterSpacing: -0.2 },
  figure: { fontFamily: font.figure, fontSize: 19, lineHeight: 23, fontVariant: ['tabular-nums'] },
  label: { fontFamily: font.label, fontSize: 15, lineHeight: 19 },
});

/** All text goes through here so it takes the theme's ink and the app's faces. */
export function T({ kind = 'body', tone = 'ink', style, ...rest }: TextProps & { kind?: Kind; tone?: 'ink' | 'muted' | 'hold' | 'good' | 'link' }) {
  const c = useTheme();
  return <Text maxFontSizeMultiplier={1.6} style={[kinds[kind], { color: c[tone] }, style]} {...rest} />;
}

export function RefreshButton({ color }: { color?: string }) {
  const c = useTheme();
  const { refreshing, refresh } = useReport();
  const stroke = color ?? c.link;
  return (
    <Pressable
      disabled={refreshing}
      accessibilityRole="button"
      accessibilityLabel={refreshing ? 'Refreshing' : 'Refresh'}
      accessibilityState={{ busy: refreshing, disabled: refreshing }}
      onPress={() => {
        tap();
        void refresh();
      }}
      style={({ pressed }) => ({ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.55 : 1 })}>
      <RefreshMark color={stroke} turning={refreshing} />
    </Pressable>
  );
}

/** A tab's frame: title, how old the report is, pull to refresh, and the loading and empty states. */
export function Screen({ title, children }: { title: string; children: (report: Snapshot) => ReactNode }) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Scroller top={insets.top + 12}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: GUTTER }}>
        <T kind="title" accessibilityRole="header" style={{ flex: 1 }}>{title}</T>
        <RefreshButton />
      </View>
      <ReportAge style={{ paddingHorizontal: GUTTER, paddingBottom: 14 }} />
      <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.line }} />
      <CheckBar color={c.link} style={{ marginBottom: -3 }} />
      <WithReport>{children}</WithReport>
    </Scroller>
  );
}

/**
 * The scroll view behind every tab. Once `coverAfter` points have scrolled by, a plain strip sits
 * under the clock and battery so the content does not run through them.
 */
export function Scroller({ top = 0, coverAfter = 0, onCover, children }: { top?: number; coverAfter?: number; onCover?: (covered: boolean) => void; children: ReactNode }) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const [covered, setCovered] = useState(false);
  const { refresh } = useReport();
  const [pulled, setPulled] = useState(false);
  const scroll = useRef<ScrollViewInstance>(null);
  useScrollToTop(scroll);
  useFocusEffect(
    useCallback(() => {
      return () => {
        scroll.current?.scrollTo({ y: 0, animated: false });
        setCovered(false);
        onCover?.(false);
      };
    }, [onCover])
  );
  return (
    <View style={{ flex: 1, backgroundColor: c.ground }}>
      <ScrollView ref={scroll} style={{ flex: 1 }} contentInsetAdjustmentBehavior="never" scrollEventThrottle={32}
        onScroll={e => {
          const next = e.nativeEvent.contentOffset.y > coverAfter;
          if (next === covered) return;
          setCovered(next);
          onCover?.(next);
        }}
        contentContainerStyle={{ paddingTop: top, paddingBottom: 40 }}
        refreshControl={
          <RefreshControl refreshing={pulled} tintColor={c.muted} progressViewOffset={top}
            onRefresh={() => {
              setPulled(true);
              void refresh().finally(() => setPulled(false));
            }} />
        }>
        {children}
      </ScrollView>
      {covered && <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: insets.top, backgroundColor: c.ground }} />}
    </View>
  );
}

export function WithReport({ children }: { children: (report: Snapshot) => ReactNode }) {
  const { report, loading, refresh } = useReport();
  if (report) return <>{children(report)}</>;
  return (
    <View style={{ padding: GUTTER, paddingTop: 32, gap: 12, alignItems: 'flex-start' }}>
      <T kind="section">{loading ? 'Getting the mountain report…' : 'No report on this phone yet'}</T>
      {!loading && <T tone="muted">The report could not be reached. Once one loads, it stays here for when you lose signal.</T>}
      {!loading && <TextButton label="Try again" onPress={() => void refresh()} />}
    </View>
  );
}

export function ReportAge({ style, color }: { style?: TextProps['style']; color?: string }) {
  const { report, offline, refreshing, now } = useReport();
  if (!report) return null;
  const age = stampAgo(report.generatedAt, now);
  const old = now - Date.parse(report.generatedAt) > 90 * 60_000;
  return (
    <T kind="small" tone={!refreshing && (offline || old) ? 'hold' : 'muted'} accessibilityLiveRegion="polite" style={[style, color ? { color } : null]}>
      {refreshing ? 'Checking the mountain…' : offline ? `No connection. Saved report from ${age}` : old ? `Last good report ${age}` : `Checked ${age}`}
    </T>
  );
}

export function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <View style={{ paddingHorizontal: GUTTER, paddingTop: 28 }}>
      <T kind="section" accessibilityRole="header">{title}</T>
      {note ? <T kind="small" tone="muted" style={{ marginTop: 2 }}>{note}</T> : null}
      <View style={{ marginTop: 8 }}>{children}</View>
    </View>
  );
}

/** A ruled row: label on the left, value on the right. */
export function Line({ label, value, first }: { label: string; value: string; first?: boolean }) {
  const c = useTheme();
  return (
    <View accessible accessibilityLabel={`${label}: ${value}`}
      style={{ flexDirection: 'row', gap: 16, paddingVertical: 10, borderTopWidth: first ? 0 : StyleSheet.hairlineWidth, borderColor: c.line }}>
      <T tone="muted" style={{ flexShrink: 0, maxWidth: '55%' }}>{label}</T>
      <T kind="strong" selectable style={{ flex: 1, textAlign: 'right' }}>{value}</T>
    </View>
  );
}

export function Segments<K extends string>({ options, value, onChange }: { options: { id: K; label: string }[]; value: K; onChange: (id: K) => void }) {
  const c = useTheme();
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', marginHorizontal: GUTTER, marginTop: 14, padding: 3, borderRadius: 10, borderCurve: 'continuous', backgroundColor: c.track }}>
      {options.map(o => {
        const on = o.id === value;
        return (
          <Pressable key={o.id} accessibilityRole="tab" accessibilityState={{ selected: on }}
            onPress={() => {
              if (!on) tap();
              onChange(o.id);
            }}
            style={{ flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 8, borderCurve: 'continuous', backgroundColor: on ? c.raised : 'transparent' }}>
            <T kind="label" tone={on ? 'ink' : 'muted'}>{o.label}</T>
          </Pressable>
        );
      })}
    </View>
  );
}

export function TextButton({ label, onPress, role = 'button' }: { label: string; onPress: () => void; role?: 'button' | 'link' }) {
  return (
    <Pressable accessibilityRole={role} onPress={onPress} hitSlop={6}
      style={({ pressed }) => ({ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start', opacity: pressed ? 0.55 : 1 })}>
      <T kind="label" tone="link" style={{ textDecorationLine: 'underline' }}>{label}</T>
    </Pressable>
  );
}

export function openLink(url: string) {
  if (!url.startsWith('https://')) return;
  Linking.openURL(url).catch(() => Alert.alert('Could not open that page', 'Check your connection and try again.'));
}

export function OutLink({ label, url }: { label: string; url: string }) {
  return url.startsWith('https://') ? <TextButton role="link" label={label} onPress={() => openLink(url)} /> : null;
}

const KIND = {
  observed: { dated: 'Measured', plain: 'Measured' },
  reported: { dated: 'Reported by the resort', plain: 'Reported by the resort' },
  forecast: { dated: 'Forecast issued', plain: 'Forecast' },
};

/** Who said it, what kind of figure it is and how old it is. Goes under every group of figures. */
export function Source({ block }: { block: Block<unknown> | undefined }) {
  const { report, now } = useReport();
  if (!block) return <T kind="small" tone="hold" style={{ marginTop: 8 }}>This source is not in the report right now.</T>;
  const state = freshness(block, now);
  const key = report && (Object.keys(report.blocks) as BlockKey[]).find(k => report.blocks[k] === block);
  const fromSite = Boolean(key && report.from[key] === 'site');
  const said = KIND[block.source.kind];
  const line = block.sourceUpdatedAt ? `${said.dated} ${stampAgo(block.sourceUpdatedAt, now)}` : `${said.plain}. Checked ${stampAgo(block.collectedAt, now)}`;
  return (
    <View style={{ marginTop: 6 }}>
      <T kind="small" tone={state === 'fresh' ? 'muted' : 'hold'}>
        {state === 'missing' ? 'Not available right now' : `${state === 'stale' ? 'Old copy. ' : ''}${line}${fromSite ? '. From our website’s copy.' : ''}`}
      </T>
      {state !== 'missing' && block.sourceUpdatedAt && block.collectedAt ? <T kind="small" tone="muted">Checked {stamp(block.collectedAt)}</T> : null}
      <OutLink label={block.source.name} url={block.source.url} />
    </View>
  );
}

export const STATUS_WORD: Record<OpStatus, string> = { open: 'Open', scheduled: 'Scheduled', hold: 'On hold', closed: 'Closed', unknown: 'Unknown' };

/** Status by shape as well as colour: filled, ring, bar, cross, dot. Always sits beside its word. */
export function StatusMark({ status }: { status: OpStatus }) {
  const c = useTheme();
  return (
    <Svg width={16} height={16} viewBox="0 0 16 16" accessible={false}>
      {status === 'open' && <Circle cx={8} cy={8} r={6} fill={c.good} />}
      {status === 'scheduled' && <Circle cx={8} cy={8} r={5} stroke={c.good} strokeWidth={2} fill="none" />}
      {status === 'hold' && <Path d="M4.5 3v10M11.5 3v10" stroke={c.hold} strokeWidth={3} />}
      {status === 'closed' && <Path d="M4 4l8 8M12 4l-8 8" stroke={c.muted} strokeWidth={2} />}
      {status === 'unknown' && <Circle cx={8} cy={8} r={2} fill={c.muted} />}
    </Svg>
  );
}

/** North American trail signs. */
export function TrailMark({ difficulty }: { difficulty: Difficulty | null }) {
  const c = useTheme();
  const black = c.ink;
  return (
    <Svg width={difficulty === 'double-black' ? 26 : 16} height={16} viewBox={difficulty === 'double-black' ? '0 0 26 16' : '0 0 16 16'} accessible={false}>
      {difficulty === 'green' && <Circle cx={8} cy={8} r={6} fill="#3f8f5b" />}
      {difficulty === 'blue' && <Rect x={2.5} y={2.5} width={11} height={11} fill="#3b7fc4" />}
      {difficulty === 'black' && <Path d="M8 1l7 7-7 7-7-7z" fill={black} />}
      {difficulty === 'double-black' && <Path d="M7 1.5l6 6.5-6 6.5L1 8zM19 1.5l6 6.5-6 6.5L13 8z" fill={black} />}
      {difficulty === 'park' && <Rect x={1} y={4} width={14} height={8} rx={4} fill="#d0702a" />}
      {(difficulty === 'other' || difficulty === null) && <Circle cx={8} cy={8} r={5} stroke={c.muted} strokeWidth={1.5} fill="none" />}
    </Svg>
  );
}

export const inches = (v: number | null | undefined) => (v == null ? 'Not reported' : `${v}″`);
export const feet = (v: number) => `${v.toLocaleString('en-US')} ft`;
