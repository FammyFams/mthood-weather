import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';
import { CheckBar } from './checking';
import { snowTotal, upcoming } from './derive';
import { RESORT_IDS, RESORT_NAME, RefreshButton, ReportAge, T, tap, TextButton, feet, type ResortId } from './kit';
import { peakHeight } from './layout';
import { SKYLINE } from './model/skyline';
import { pacificHour, pacificYmd } from './model/units';
import { alignHours, levelMeaning, measuredRange, sharedLevel, skyAt, snowLine, yOf, type Moment } from './mountain-math';
import type { Snapshot } from './snapshot';
import { useReport } from './store';
import { font, GUTTER, useTheme } from './theme';
import { dayDate } from './when';

const LON0 = -121.82, LON1 = -121.568;
const RESORT_LON: Record<ResortId, number> = { timberline: -121.711, meadows: -121.665 };
/** The town on US 26, at the elevation the U.S. Geological Survey gives. */
const TOWN = { name: 'Government Camp', lon: -121.7525, ft: 3891 };
const xOf = (lon: number, width: number) => ((lon - LON0) / (LON1 - LON0)) * width;
/** "Thu, Dec 24 at 4 PM", or "today at 4 PM". */
const hourOf = (time: string, now: number) => {
  const day = pacificYmd(time), today = pacificYmd(new Date(now));
  return `${day === today ? 'today' : dayDate(day, today)} at ${pacificHour(time)}`;
};
/** The one bright line in the picture, the same day and night so it always reads as the snow line. */
const LINE = '#38aee3', TAG_H = 38;
const EASE = { duration: 260, easing: Easing.out(Easing.cubic) };

/**
 * The app's one picture. Mt. Hood's real south skyline, both resorts at the elevations they
 * publish, Government Camp, and the forecast snow level across it. Drag the hours and the line moves.
 */
export function MountainHero({ report }: { report: Snapshot }) {
  const c = useTheme();
  const { now } = useReport();
  const { width, height: windowHeight } = useWindowDimensions();
  const height = peakHeight(width, windowHeight);
  const insets = useSafeAreaInsets();
  const [picked, setPicked] = useState<string | null>(null);

  const b = report.blocks;
  const moments = alignHours(upcoming(b['forecast.timberline']?.data?.hours ?? [], now), upcoming(b['forecast.meadows']?.data?.hours ?? [], now));
  const index = Math.max(0, moments.findIndex(m => m.time === picked));
  const moment = moments[index];
  const range = { timberline: measuredRange(b['report.timberline']?.data), meadows: measuredRange(b['report.meadows']?.data) };
  const level = sharedLevel([moment?.timberline?.snowLevelFt, moment?.meadows?.snowLevelFt]);
  const at = moment ? Math.max(Date.parse(moment.time), index === 0 ? now : 0) : now;
  const sky = skyAt(at);
  const meaning = levelMeaning(RESORT_IDS.map(id => ({ name: RESORT_NAME[id], level: moment?.[id]?.snowLevelFt, base: range[id]?.[0] })));
  const when = !moment ? '' : index === 0 ? 'right now' : hourOf(moment.time, now);
  const falling = Math.max(moment?.timberline?.snowIn ?? 0, moment?.meadows?.snowIn ?? 0);

  const line = level == null ? null : snowLine(level, height);
  const lineY = line?.y ?? height;
  const tagY = Math.min(height - TAG_H, Math.max(0, lineY - TAG_H / 2));
  const snowClip = useAnimatedStyle(() => ({ height: withTiming(lineY, EASE) }));
  const lineMove = useAnimatedStyle(() => ({ transform: [{ translateY: withTiming(lineY, EASE) }] }));
  const tagMove = useAnimatedStyle(() => ({ transform: [{ translateY: withTiming(tagY, EASE) }] }));

  const ridge = SKYLINE.map(([lon, ft], i) => `${i ? 'L' : 'M'}${xOf(lon, width).toFixed(1)} ${yOf(ft, height).toFixed(1)}`).join('');
  const ground = `${ridge}L${width} ${height}L0 ${height}Z`;
  // The shaded east faces: every stretch of ridge that falls away to the right.
  const shade = SKYLINE.slice(1).map(([lon, ft], i) => {
    const [lon0, ft0] = SKYLINE[i]!;
    return ft < ft0 ? `M${xOf(lon0, width)} ${yOf(ft0, height)}L${xOf(lon, width)} ${yOf(ft, height)}L${xOf(lon, width) - 26} ${height}L${xOf(lon0, width) - 26} ${height}Z` : '';
  }).join('');

  return (
    <View>
      <View style={{ paddingTop: insets.top + 10, backgroundColor: sky.low }}>
        <Svg style={StyleSheet.absoluteFill} viewBox="0 0 1 1" preserveAspectRatio="none">
          <Defs>
            <LinearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={sky.top} />
              <Stop offset="0.45" stopColor={sky.top} />
              <Stop offset="1" stopColor={sky.low} />
            </LinearGradient>
          </Defs>
          <Rect width={1} height={1} fill="url(#sky)" />
        </Svg>
        <View style={{ paddingHorizontal: GUTTER }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <ReportAge color={sky.ink} style={{ flex: 1 }} />
            <RefreshButton color={sky.ink} />
          </View>
          <CheckBar color={sky.ink} style={{ marginBottom: -3 }} />
          <View accessible accessibilityRole="header" accessibilityLabel={level == null ? 'Snow level not in the forecast' : `Forecast snow level about ${level} feet ${when}. ${meaning}`}>
            <T style={{ color: sky.ink, fontFamily: font.figure, fontSize: 52, lineHeight: 56, letterSpacing: -1.2, marginTop: 8, fontVariant: ['tabular-nums'] }}>
              {level == null ? 'No level' : feet(level)}
            </T>
            <T kind="strong" style={{ color: sky.ink }}>{level == null ? 'Snow level forecast' : `Snow level ${when}`}</T>
            <T style={{ color: sky.ink }}>{meaning}</T>
          </View>
        </View>
        <View style={{ height, marginTop: 6 }} accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <Svg width={width} height={height} style={{ position: 'absolute' }}>
            <Path d={ground} fill={sky.night ? '#2b3b3f' : '#6d7d79'} />
            <Path d={shade} fill={sky.night ? '#223135' : '#61716e'} />
          </Svg>
          {level != null && (
            <Animated.View style={[{ position: 'absolute', top: 0, left: 0, right: 0, overflow: 'hidden' }, snowClip]}>
              <Svg width={width} height={height}>
                <Path d={ground} fill={sky.night ? '#c3d3d8' : '#ffffff'} />
                <Path d={shade} fill={sky.night ? '#a5bac1' : '#dfe9ec'} />
              </Svg>
            </Animated.View>
          )}
          {line && !line.off && (
            <Animated.View style={[{ position: 'absolute', top: -1.5, left: 0, right: 0, height: 3, backgroundColor: LINE }, lineMove]} />
          )}
          <Marker name={TOWN.name} lon={TOWN.lon} range={[TOWN.ft, TOWN.ft]} width={width} height={height} />
          {RESORT_IDS.map(id => <Marker key={id} name={RESORT_NAME[id]} lon={RESORT_LON[id]} range={range[id]} left={id === 'timberline'} width={width} height={height} />)}
          {line && level != null && (
            <Animated.View style={[{ position: 'absolute', top: 0, right: 0, height: TAG_H, justifyContent: 'center', paddingLeft: 7, paddingRight: 8, backgroundColor: LINE, borderTopLeftRadius: 5, borderBottomLeftRadius: 5 }, tagMove]}>
              <T kind="label" maxFontSizeMultiplier={1} style={{ color: '#0c1315', fontSize: 14, lineHeight: 17 }}>Snow line</T>
              <T maxFontSizeMultiplier={1} style={{ color: '#0c1315', fontFamily: font.body, fontSize: 12, lineHeight: 15 }}>{line.off === 'below' ? '↓ ' : line.off === 'above' ? '↑ ' : ''}{feet(level)}</T>
            </Animated.View>
          )}
        </View>
        <Snowfall amount={falling} width={width} height={height} />
      </View>
      {moments.length > 1 && (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 48, paddingHorizontal: GUTTER, paddingTop: 4 }}>
          <T kind="small" tone="muted" style={{ flexShrink: 1 }}>{index === 0 ? 'Forecast snow by the hour. Drag to look ahead.' : 'Forecast snow by the hour'}</T>
          {index > 0 && <TextButton label="Back to now" onPress={() => { tap(); setPicked(null); }} />}
        </View>
      )}
      {moments.length > 1 && <Hours moments={moments} index={index} width={width - GUTTER * 2} now={now}
        onPick={i => setPicked(i === 0 ? null : moments[i]?.time ?? null)} />}
      {moment && (
        <View style={{ paddingHorizontal: GUTTER, paddingBottom: 4 }}>
          <View style={{ flexDirection: 'row', gap: 20 }}>
            {RESORT_IDS.map(id => <Reading key={id} id={id} moments={moments} index={index} />)}
          </View>
        </View>
      )}
      {!moment && <View style={{ padding: GUTTER }}><T tone="hold">The hourly forecast is not in the report right now.</T></View>}
      <View style={{ height: 1, backgroundColor: c.line, marginTop: 12 }} />
    </View>
  );
}

function Marker({ name, lon, range, left = false, width, height }: { name: string; lon: number; range: [number, number] | null; left?: boolean; width: number; height: number }) {
  if (!range) return null;
  const x = xOf(lon, width);
  const top = yOf(range[1], height), bottom = yOf(range[0], height);
  return (
    <>
      <View style={{ position: 'absolute', left: x - 5, top: top - 4, width: 10, height: Math.max(8, bottom - top + 8), borderRadius: 5, backgroundColor: '#172022', borderWidth: 2, borderColor: '#ffffff' }} />
      <View style={{ position: 'absolute', top: bottom - 20, ...(left ? { right: width - x + 10 } : { left: x + 10 }), backgroundColor: '#172022', paddingHorizontal: 7, paddingVertical: 3, borderRadius: 5 }}>
        <T kind="label" maxFontSizeMultiplier={1.2} style={{ color: '#ffffff', textAlign: left ? 'right' : 'left' }}>{name}</T>
        <T maxFontSizeMultiplier={1.2} style={{ color: '#ffffff', fontFamily: font.body, fontSize: 12, lineHeight: 15, textAlign: left ? 'right' : 'left' }}>{feet(range[0])}</T>
      </View>
    </>
  );
}

function Reading({ id, moments, index }: { id: ResortId; moments: Moment[]; index: number }) {
  const c = useTheme();
  const hour = moments[index]?.[id];
  const soFar = snowTotal(moments.map(m => ({ snowIn: m[id]?.snowIn ?? null })), index + 1);
  const wind = hour?.windMph == null ? 'Wind not given' : `Wind ${Math.round(hour.windMph)}${hour.gustMph == null ? '' : `, gusts ${Math.round(hour.gustMph)}`} mph`;
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
        <View style={{ width: 10, height: 10, backgroundColor: c[id] }} />
        <T kind="label" tone="muted">{RESORT_NAME[id]}</T>
      </View>
      <T kind="section" style={{ fontVariant: ['tabular-nums'] }}>{hour?.tempF == null ? 'No temp' : `${Math.round(hour.tempF)}°F`}</T>
      <T kind="small">{wind}</T>
      <T kind="small">{soFar == null ? 'Snow not given' : index === 0 ? (soFar === 0 ? 'No snow this hour' : `${soFar}″ of snow this hour`) : soFar === 0 ? 'No new snow by then' : `${soFar}″ of new snow by then`}</T>
    </View>
  );
}

const STRIP_H = 78, AXIS = 34, BAR = 28;

/** Seventy-two hours as snowfall bars, Timberline up and Meadows down, with a playhead to drag. */
function Hours({ moments, index, width, now, onPick }: { moments: Moment[]; index: number; width: number; now: number; onPick: (i: number) => void }) {
  const c = useTheme();
  const count = moments.length;
  const step = width / count;
  const most = Math.max(0.3, ...moments.flatMap(m => [m.timberline?.snowIn ?? 0, m.meadows?.snowIn ?? 0]));
  const last = useSharedValue(index);
  const pick = (i: number) => {
    tap();
    onPick(i);
  };
  const track = (x: number) => {
    'worklet';
    const i = Math.min(count - 1, Math.max(0, Math.floor(x / step)));
    if (i === last.get()) return;
    last.set(i);
    scheduleOnRN(pick, i);
  };
  const drag = Gesture.Pan().activeOffsetX([-6, 6]).failOffsetY([-14, 14]).onBegin(() => last.set(-1)).onUpdate(e => track(e.x));
  const touch = Gesture.Tap().onBegin(() => last.set(-1)).onEnd(e => track(e.x));
  const head = useAnimatedStyle(() => ({ transform: [{ translateX: withTiming((index + 0.5) * step, { duration: 90 }) }] }));
  const today = pacificYmd(new Date(now));
  const midnights = moments.flatMap((m, i) => (i > 0 && pacificYmd(m.time) !== pacificYmd(moments[i - 1]!.time) ? [{ i, label: dayDate(pacificYmd(m.time), today) }] : []));
  const spoken = index === 0 ? 'Now' : hourOf(moments[index]!.time, now);
  return (
    <GestureDetector gesture={Gesture.Exclusive(drag, touch)}>
      <View style={{ marginHorizontal: GUTTER, marginTop: 2, marginBottom: 8, height: STRIP_H + 18 }}
        accessible accessibilityRole="adjustable" accessibilityLabel="Forecast hour" accessibilityValue={{ text: spoken }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={e => pick(Math.min(count - 1, Math.max(0, index + (e.nativeEvent.actionName === 'increment' ? 1 : -1))))}>
        <Svg width={width} height={STRIP_H}>
          {midnights.map(({ i }) => <Rect key={i} x={i * step} y={2} width={1} height={STRIP_H - 10} fill={c.line} />)}
          <G>
            {moments.map((m, i) => {
              const up = ((m.timberline?.snowIn ?? 0) / most) * BAR;
              const down = ((m.meadows?.snowIn ?? 0) / most) * BAR;
              return (
                <G key={m.time}>
                  {up > 0 && <Rect x={i * step + 0.6} y={AXIS - 1 - up} width={step - 1.2} height={up} fill={c.timberline} />}
                  {down > 0 && <Rect x={i * step + 0.6} y={AXIS + 1} width={step - 1.2} height={down} fill={c.meadows} />}
                </G>
              );
            })}
          </G>
          <Rect x={0} y={AXIS - 0.5} width={width} height={1} fill={c.muted} />
        </Svg>
        <View style={{ position: 'absolute', top: STRIP_H - 6, left: 0, right: 0, height: 20 }}>
          <T kind="small" tone="muted" maxFontSizeMultiplier={1.2} style={{ position: 'absolute' }}>Now</T>
          {midnights.filter(({ i }) => i * step > 36 && width - i * step > 76).map(({ i, label }) => (
            <T key={i} kind="small" tone="muted" maxFontSizeMultiplier={1.2} style={{ position: 'absolute', left: i * step + 4 }}>{label}</T>
          ))}
        </View>
        <Animated.View style={[{ position: 'absolute', left: -9, top: 0, width: 18, alignItems: 'center' }, head]}>
          <View style={{ width: 2, height: STRIP_H - 8, backgroundColor: c.ink }} />
          <View style={{ position: 'absolute', top: AXIS - 9, width: 18, height: 18, borderRadius: 9, backgroundColor: c.ink, borderWidth: 3, borderColor: c.ground }} />
        </Animated.View>
      </View>
    </GestureDetector>
  );
}

/** Flakes only when the forecast hour has snow in it; more snow, more flakes. */
function Snowfall({ amount, width, height }: { amount: number; width: number; height: number }) {
  const still = useReducedMotion();
  if (still || amount <= 0) return null;
  const count = Math.min(36, 8 + Math.round(amount * 60));
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, overflow: 'hidden' }}>
      {Array.from({ length: count }, (_, i) => {
        const size = 2 + ((i * 7) % 4);
        return (
          <Animated.View key={i} style={{
            position: 'absolute', left: (i * 0.6180339 % 1) * width, top: -8, width: size, height: size, borderRadius: size / 2,
            backgroundColor: '#ffffff', opacity: 0.85,
            animationName: { from: { transform: [{ translateY: 0 }, { translateX: 0 }] }, to: { transform: [{ translateY: height + 224 }, { translateX: 24 - ((i * 13) % 40) }] } },
            animationDuration: `${7 + ((i * 5) % 6)}s`, animationDelay: `${-((i * 1.7) % 12)}s`,
            animationIterationCount: 'infinite', animationTimingFunction: 'linear',
          }} />
        );
      })}
    </View>
  );
}
