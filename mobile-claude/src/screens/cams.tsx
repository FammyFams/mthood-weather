import { Image, type ImageLoadEventData } from 'expo-image';
import { useIsFocused } from 'expo-router/react-navigation';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useState } from 'react';
import { AppState, Modal, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { OutLink, Segments, Source, T, TextButton, openLink, tap } from '../kit';
import { camColumns } from '../layout';
import type { Block } from '../model/envelope';
import type { Camera } from '../model/schema/resort';
import type { Snapshot } from '../snapshot';
import { useReport } from '../store';
import { GUTTER, useTheme } from '../theme';

type Group = 'timberline' | 'meadows' | 'roads';

const GROUPS: { id: Group; label: string }[] = [
  { id: 'timberline', label: 'Timberline' },
  { id: 'meadows', label: 'Meadows' },
  { id: 'roads', label: 'Roads' },
];

const REFRESH_MS = 5 * 60_000;
const DEFAULT_RATIO = 16 / 9;
const MIN_RATIO = 1;
const MAX_RATIO = 2.4;
const MAX_ZOOM = 4;
const DOUBLE_TAP_ZOOM = 2.5;
const SPRING = { duration: 400, dampingRatio: 1 };

function httpsUrl(url: string | null): string | null {
  return url && url.startsWith('https://') ? url : null;
}

function cameraUri(camera: Camera, stamp: number): string | null {
  const url = httpsUrl(camera.imageUrl);
  if (!url) return null;
  if (camera.refresh === 'none') return url;
  const hashIndex = url.indexOf('#');
  const base = hashIndex === -1 ? url : url.slice(0, hashIndex);
  const hash = hashIndex === -1 ? '' : url.slice(hashIndex);
  const sep = base.includes('?') ? '&' : '?';
  return `${base}${sep}t=${stamp}${hash}`;
}

export function Cams({ report }: { report: Snapshot }) {
  const { width } = useWindowDimensions();
  const columns = camColumns(width);
  const { now } = useReport();
  const focused = useIsFocused();
  const [group, setGroup] = useState<Group>('timberline');
  const [appActive, setAppActive] = useState(() => AppState.currentState === 'active');
  const [tick, setTick] = useState(0);
  const [tickStamp, setTickStamp] = useState(() => Math.floor(now / 1000));
  const [viewerCamera, setViewerCamera] = useState<Camera | null>(null);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => {
      setAppActive(state === 'active');
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (!focused || !appActive) return;
    const timer = setInterval(() => {
      setTick(t => t + 1);
      setTickStamp(Math.floor(Date.now() / 1000));
    }, REFRESH_MS);
    return () => clearInterval(timer);
  }, [focused, appActive]);

  const blocks = report.blocks;
  let block: Block<unknown> | undefined;
  let cameras: Camera[] | null | undefined;
  if (group === 'timberline') {
    block = blocks['cams.timberline'];
    cameras = blocks['cams.timberline']?.data;
  } else if (group === 'meadows') {
    block = blocks['cams.meadows'];
    cameras = blocks['cams.meadows']?.data;
  } else {
    block = blocks.roads;
    cameras = blocks.roads?.data?.cameras;
  }

  const cell = columns > 1 ? Math.floor((width - GUTTER * 2 - 20 * (columns - 1)) / columns) : undefined;

  return (
    <View>
      <Segments options={GROUPS} value={group} onChange={setGroup} />
      {!cameras || cameras.length === 0 ? (
        <View style={{ paddingHorizontal: GUTTER, paddingTop: 20 }}>
          <T tone="muted">These cameras are not in the report right now.</T>
        </View>
      ) : (
        <View
          style={
            columns > 1
              ? {
                  marginTop: 18,
                  flexDirection: 'row',
                  flexWrap: 'wrap',
                  rowGap: 24,
                  columnGap: 20,
                  paddingHorizontal: GUTTER,
                }
              : { marginTop: 18, gap: 24 }
          }
        >
          {cameras.map((camera, index) => (
            <View key={`${group}-${camera.id}`} style={{ width: cell }}>
              {httpsUrl(camera.imageUrl) ? (
                <CameraFrame
                  camera={camera}
                  focused={focused}
                  tick={tick}
                  tickStamp={tickStamp}
                  inset={columns > 1 ? 0 : GUTTER}
                  onOpen={setViewerCamera}
                />
              ) : (
                <LinkOnlyCamera
                  camera={camera}
                  first={index === 0 || columns > 1}
                  inset={columns > 1 ? 0 : GUTTER}
                />
              )}
            </View>
          ))}
        </View>
      )}
      <View style={{ paddingHorizontal: GUTTER, paddingTop: 20 }}>
        <Source block={block} />
      </View>
      <CameraViewer
        camera={viewerCamera}
        focused={focused}
        tick={tick}
        tickStamp={tickStamp}
        onClose={() => setViewerCamera(null)}
      />
    </View>
  );
}

function CameraFrame({
  camera,
  focused,
  tick,
  tickStamp,
  inset,
  onOpen,
}: {
  camera: Camera;
  focused: boolean;
  tick: number;
  tickStamp: number;
  inset: number;
  onOpen: (camera: Camera) => void;
}) {
  const c = useTheme();
  const [ratio, setRatio] = useState(DEFAULT_RATIO);
  const [attempt, setAttempt] = useState(0);
  const [retryStamp, setRetryStamp] = useState<number | null>(null);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  const stamp = retryStamp !== null && retryStamp > tickStamp ? retryStamp : tickStamp;
  const uri = cameraUri(camera, stamp);
  const loadKey = `${uri ?? ''}|${tick}|${attempt}`;
  const failed = errorKey === loadKey;
  const imageKey = camera.refresh === 'none' ? `${camera.id}-${tick}-${attempt}` : `${camera.id}-${attempt}`;

  const handleLoad = (event: ImageLoadEventData) => {
    const { width, height } = event.source;
    if (width > 0 && height > 0) {
      setRatio(Math.min(MAX_RATIO, Math.max(MIN_RATIO, width / height)));
    }
  };

  const handleRetry = () => {
    tap();
    setAttempt(a => a + 1);
    if (camera.refresh === 'query') {
      setRetryStamp(prev => Math.max(Math.floor(Date.now() / 1000), (prev ?? tickStamp) + 1));
    }
  };

  return (
    <View>
      {!focused || !uri ? (
        <View style={{ width: '100%', aspectRatio: ratio, backgroundColor: c.track }} />
      ) : failed ? (
        <View
          style={{
            width: '100%',
            aspectRatio: ratio,
            backgroundColor: c.track,
            paddingHorizontal: GUTTER,
            paddingVertical: 16,
            justifyContent: 'center',
            alignItems: 'center',
            gap: 4,
          }}
        >
          <T tone="muted" style={{ textAlign: 'center' }}>
            This camera is not answering.
          </T>
          <View>
            <TextButton label="Try again" onPress={handleRetry} />
          </View>
        </View>
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`View ${camera.name} full screen`}
          onPress={() => {
            tap();
            onOpen(camera);
          }}
          style={{ width: '100%', aspectRatio: ratio, backgroundColor: c.track }}
        >
          <Image
            key={imageKey}
            source={{ uri }}
            contentFit="cover"
            transition={150}
            cachePolicy="none"
            onLoad={handleLoad}
            onError={() => setErrorKey(loadKey)}
            style={{ width: '100%', height: '100%' }}
          />
        </Pressable>
      )}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'baseline',
          justifyContent: 'space-between',
          gap: 12,
          paddingHorizontal: inset,
          paddingTop: 8,
        }}
      >
        <T kind="strong" style={{ flex: 1 }}>
          {camera.name}
        </T>
        {camera.provider ? (
          <T kind="small" tone="muted" style={{ flexShrink: 1, textAlign: 'right' }}>
            {camera.provider}
          </T>
        ) : null}
      </View>
    </View>
  );
}

function LinkOnlyCamera({ camera, first, inset }: { camera: Camera; first: boolean; inset: number }) {
  const c = useTheme();
  return (
    <View
      style={{
        paddingHorizontal: inset,
        paddingTop: first ? 0 : 16,
        borderTopWidth: first ? 0 : StyleSheet.hairlineWidth,
        borderColor: c.line,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 }}>
        <T kind="strong" style={{ flex: 1 }}>
          {camera.name}
        </T>
        {camera.provider ? (
          <T kind="small" tone="muted" style={{ flexShrink: 1, textAlign: 'right' }}>
            {camera.provider}
          </T>
        ) : null}
      </View>
      {camera.linkOnlyReason ? (
        <T kind="small" tone="muted" style={{ marginTop: 4 }}>
          {camera.linkOnlyReason}
        </T>
      ) : null}
      <OutLink label="Open the camera page" url={camera.pageUrl} />
    </View>
  );
}

function CameraViewer({
  camera,
  focused,
  tick,
  tickStamp,
  onClose,
}: {
  camera: Camera | null;
  focused: boolean;
  tick: number;
  tickStamp: number;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const scale = useSharedValue(1);
  const savedScale = useSharedValue(1);
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const savedTx = useSharedValue(0);
  const savedTy = useSharedValue(0);
  const boxW = useSharedValue(0);
  const boxH = useSharedValue(0);

  const cameraId = camera?.id ?? null;

  useEffect(() => {
    scale.set(1);
    savedScale.set(1);
    tx.set(0);
    ty.set(0);
    savedTx.set(0);
    savedTy.set(0);
  }, [cameraId, scale, savedScale, tx, ty, savedTx, savedTy]);

  const gesture = useMemo(() => {
    const pinch = Gesture.Pinch()
      .onStart(() => {
        savedScale.set(scale.get());
        savedTx.set(tx.get());
        savedTy.set(ty.get());
      })
      .onUpdate(e => {
        const next = Math.min(MAX_ZOOM, Math.max(0.5, savedScale.get() * e.scale));
        scale.set(next);
        if (next <= 1) {
          tx.set(0);
          ty.set(0);
        } else {
          const maxX = ((next - 1) * boxW.get()) / 2;
          const maxY = ((next - 1) * boxH.get()) / 2;
          tx.set(Math.min(maxX, Math.max(-maxX, tx.get())));
          ty.set(Math.min(maxY, Math.max(-maxY, ty.get())));
        }
      })
      .onEnd(() => {
        const cur = scale.get();
        if (cur < 1) {
          scale.set(withSpring(1, SPRING));
          tx.set(withSpring(0, SPRING));
          ty.set(withSpring(0, SPRING));
          savedScale.set(1);
          savedTx.set(0);
          savedTy.set(0);
        } else {
          const clamped = Math.min(MAX_ZOOM, cur);
          if (clamped !== cur) scale.set(withSpring(clamped, SPRING));
          savedScale.set(clamped);
          const maxX = ((clamped - 1) * boxW.get()) / 2;
          const maxY = ((clamped - 1) * boxH.get()) / 2;
          const clampedX = Math.min(maxX, Math.max(-maxX, tx.get()));
          const clampedY = Math.min(maxY, Math.max(-maxY, ty.get()));
          if (clampedX !== tx.get()) tx.set(withSpring(clampedX, SPRING));
          if (clampedY !== ty.get()) ty.set(withSpring(clampedY, SPRING));
          savedTx.set(clampedX);
          savedTy.set(clampedY);
        }
      });

    const pan = Gesture.Pan()
      .minDistance(6)
      .onStart(() => {
        savedTx.set(tx.get());
        savedTy.set(ty.get());
      })
      .onUpdate(e => {
        const cur = scale.get();
        if (cur <= 1) return;
        const maxX = ((cur - 1) * boxW.get()) / 2;
        const maxY = ((cur - 1) * boxH.get()) / 2;
        tx.set(Math.min(maxX, Math.max(-maxX, savedTx.get() + e.translationX)));
        ty.set(Math.min(maxY, Math.max(-maxY, savedTy.get() + e.translationY)));
      })
      .onEnd(() => {
        if (scale.get() >= 1) {
          savedTx.set(tx.get());
          savedTy.set(ty.get());
        }
      });

    const doubleTap = Gesture.Tap()
      .numberOfTaps(2)
      .onEnd((e, success) => {
        if (!success) return;
        if (scale.get() > 1.05) {
          scale.set(withSpring(1, SPRING));
          tx.set(withSpring(0, SPRING));
          ty.set(withSpring(0, SPRING));
          savedScale.set(1);
          savedTx.set(0);
          savedTy.set(0);
        } else {
          const next = DOUBLE_TAP_ZOOM;
          const w = boxW.get();
          const h = boxH.get();
          const maxX = ((next - 1) * w) / 2;
          const maxY = ((next - 1) * h) / 2;
          const nextX = Math.min(maxX, Math.max(-maxX, (w / 2 - e.x) * (next - 1)));
          const nextY = Math.min(maxY, Math.max(-maxY, (h / 2 - e.y) * (next - 1)));
          scale.set(withSpring(next, SPRING));
          tx.set(withSpring(nextX, SPRING));
          ty.set(withSpring(nextY, SPRING));
          savedScale.set(next);
          savedTx.set(nextX);
          savedTy.set(nextY);
        }
      });

    return Gesture.Simultaneous(pinch, pan, doubleTap);
  }, [scale, savedScale, tx, ty, savedTx, savedTy, boxW, boxH]);

  const imageStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: tx.get() }, { translateY: ty.get() }, { scale: scale.get() }],
  }));

  const uri = camera && focused ? cameraUri(camera, tickStamp) : null;

  return (
    <Modal
      visible={camera !== null}
      animationType="fade"
      supportedOrientations={['portrait', 'landscape']}
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <GestureHandlerRootView style={{ flex: 1, backgroundColor: '#000' }}>
        {camera !== null ? (
          <>
            <StatusBar style="light" />
            <View
              style={{
                paddingTop: insets.top + 4,
                paddingRight: Math.max(GUTTER, insets.right),
                paddingLeft: Math.max(GUTTER, insets.left),
                alignItems: 'flex-end',
              }}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close"
                onPress={() => {
                  tap();
                  onClose();
                }}
                hitSlop={8}
                style={({ pressed }) => ({
                  minHeight: 44,
                  minWidth: 44,
                  justifyContent: 'center',
                  alignItems: 'flex-end',
                  opacity: pressed ? 0.55 : 1,
                })}
              >
                <T kind="label" style={{ color: '#ffffff' }}>
                  Close
                </T>
              </Pressable>
            </View>
            <GestureDetector gesture={gesture}>
              <View
                style={{ flex: 1, overflow: 'hidden', justifyContent: 'center', alignItems: 'center' }}
                onLayout={e => {
                  boxW.set(e.nativeEvent.layout.width);
                  boxH.set(e.nativeEvent.layout.height);
                }}
              >
                <Animated.View style={[{ width: '100%', height: '100%' }, imageStyle]}>
                  {uri ? (
                    <Image
                      key={camera.refresh === 'none' ? `${camera.id}-${tick}` : camera.id}
                      source={{ uri }}
                      contentFit="contain"
                      transition={150}
                      cachePolicy="none"
                      accessibilityLabel={camera.name}
                      style={{ width: '100%', height: '100%' }}
                    />
                  ) : null}
                </Animated.View>
              </View>
            </GestureDetector>
            <View
              style={{
                paddingTop: 12,
                paddingBottom: Math.max(16, insets.bottom + 8),
                paddingLeft: Math.max(GUTTER, insets.left),
                paddingRight: Math.max(GUTTER, insets.right),
              }}
            >
              <T kind="strong" style={{ color: '#ffffff' }}>
                {camera.name}
              </T>
              {camera.provider ? (
                <T kind="small" style={{ color: '#ffffff', opacity: 0.78, marginTop: 2 }}>
                  {camera.provider}
                </T>
              ) : null}
              {camera.pageUrl.startsWith('https://') ? (
                <Pressable
                  accessibilityRole="link"
                  accessibilityLabel="Open the camera page"
                  onPress={() => openLink(camera.pageUrl)}
                  hitSlop={6}
                  style={({ pressed }) => ({
                    minHeight: 44,
                    justifyContent: 'center',
                    alignSelf: 'flex-start',
                    opacity: pressed ? 0.55 : 1,
                  })}
                >
                  <T kind="label" style={{ color: '#ffffff', textDecorationLine: 'underline' }}>
                    Open the camera page
                  </T>
                </Pressable>
              ) : null}
            </View>
          </>
        ) : null}
      </GestureHandlerRootView>
    </Modal>
  );
}
