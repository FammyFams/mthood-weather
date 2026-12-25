import { useEffect, useRef } from 'react';
import { ActivityIndicator, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { SHOW_MS, useReport } from './store';

/** The refresh arrow, turning while a check is on. */
export function RefreshMark({ color, turning }: { color: string; turning: boolean }) {
  const still = useReducedMotion();
  if (turning && still) return <ActivityIndicator color={color} />;
  return (
    <Animated.View style={turning ? { animationName: { from: { transform: [{ rotate: '0deg' }] }, to: { transform: [{ rotate: '360deg' }] } }, animationDuration: '1s', animationIterationCount: 'infinite', animationTimingFunction: 'linear' } : null}>
      <Svg width={24} height={24} viewBox="0 0 24 24" accessible={false}>
        <Path d="M20 12a8 8 0 1 1-2.34-5.66" stroke={color} strokeWidth={2} strokeLinecap="round" fill="none" />
        <Path d="M17.66 2.5v3.84h-3.84" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      </Svg>
    </Animated.View>
  );
}

/** Fills across the screen during a check. Slow sources hold it just short of the end until they answer. */
export function CheckBar({ color, style }: { color: string; style?: StyleProp<ViewStyle> }) {
  const { refreshing } = useReport();
  const ran = useRef(false);
  const filled = useSharedValue(0);
  const shown = useSharedValue(0);
  useEffect(() => {
    if (refreshing) {
      ran.current = true;
      shown.set(1);
      filled.set(0);
      filled.set(withTiming(0.92, { duration: SHOW_MS, easing: Easing.out(Easing.quad) }));
    } else if (ran.current) {
      filled.set(withTiming(1, { duration: 220 }));
      shown.set(withDelay(260, withTiming(0, { duration: 320 })));
    }
  }, [refreshing, filled, shown]);
  const track = useAnimatedStyle(() => ({ opacity: shown.get() }));
  const fill = useAnimatedStyle(() => ({ transform: [{ scaleX: filled.get() }] }));
  return (
    <Animated.View pointerEvents="none" style={[{ height: 3, overflow: 'hidden' }, style, track]}>
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: color, opacity: 0.25 }} />
      <Animated.View style={[{ height: 3, backgroundColor: color, transformOrigin: '0% 50%' }, fill]} />
    </Animated.View>
  );
}
