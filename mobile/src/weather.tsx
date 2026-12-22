import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, AppState, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { File, Paths } from 'expo-file-system';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { chooseReport, fetchReport, parseReport, type Snapshot } from './report';
import { Body, colors, isOld, OutLink, pt } from './ui';

const cache = new File(Paths.cache, 'hood-weather-v1.json');
const site = 'https://fammyfams.github.io/mthood-weather/';
const interval = 5 * 60_000;

async function loadSaved() {
  try {
    return cache.exists ? parseReport(JSON.parse(await cache.text())) : null;
  } catch {
    return null;
  }
}

function useWeather() {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [refreshing, setRefreshing] = useState(true);
  const [failed, setFailed] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const active = useRef<AbortController | null>(null);
  const latest = useRef<Snapshot | null>(null);
  const lastTry = useRef(0);

  const refresh = useCallback(async () => {
    if (active.current) return;
    const request = new AbortController();
    active.current = request;
    lastTry.current = Date.now();
    setRefreshing(true);
    if (!latest.current) {
      const saved = await loadSaved();
      if (request.signal.aborted) return;
      latest.current = saved;
      setSnapshot(saved);
    }
    const deadline = setTimeout(() => request.abort(), 15_000);
    try {
      const incoming = await fetchReport(request.signal);
      if (request.signal.aborted) throw new Error('Refresh cancelled');
      const next = chooseReport(latest.current, incoming);
      latest.current = next;
      setSnapshot(next);
      setFailed(Date.parse(incoming.generatedAt) < Date.parse(next.generatedAt));
      try {
        await cache.write(JSON.stringify(next));
        setSaveFailed(false);
      } catch {
        setSaveFailed(true);
      }
    } catch {
      if (active.current === request) setFailed(true);
    } finally {
      clearTimeout(deadline);
      if (active.current === request) {
        active.current = null;
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    let disposed = false;
    Promise.resolve().then(() => {
      if (!disposed) void refresh();
    });
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') void refresh();
    }, interval);
    const listener = AppState.addEventListener('change', state => {
      if (state === 'active' && Date.now() - lastTry.current > 30_000) void refresh();
    });
    return () => {
      disposed = true;
      clearInterval(timer);
      listener.remove();
      active.current?.abort();
      active.current = null;
    };
  }, [refresh]);

  return { snapshot, refreshing, failed, saveFailed, refresh };
}

const Weather = createContext<ReturnType<typeof useWeather> | null>(null);

export function WeatherProvider({ children }: { children: ReactNode }) {
  return <Weather.Provider value={useWeather()}>{children}</Weather.Provider>;
}

export function ReportPage({ title, children }: { title: string; children: (snapshot: Snapshot) => ReactNode }) {
  const { snapshot, refreshing, failed, saveFailed, refresh } = useContext(Weather)!;
  const insets = useSafeAreaInsets();
  const old = snapshot && isOld(snapshot.generatedAt);
  return (
    <View style={styles.page}>
      <View style={[styles.head, { paddingTop: insets.top + 8 }]}>
        <View style={{ flex: 1 }}>
          <Text accessibilityRole="header" style={styles.title}>{title}</Text>
          {snapshot && <Text style={styles.time}>Checked {pt(snapshot.generatedAt)}</Text>}
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Refresh report" disabled={refreshing}
          style={styles.refresh} onPress={refresh}>
          {refreshing ? <ActivityIndicator color={colors.snow} /> : <Text style={styles.refreshText}>Refresh</Text>}
        </Pressable>
      </View>
      {(failed || old || saveFailed) && snapshot && (
        <Text accessibilityLiveRegion="polite" style={styles.notice}>
          {failed ? 'Refresh failed. Showing the last saved report. ' : ''}
          {old ? 'Report is over 90 minutes old. Check official sources.' : ''}
          {saveFailed ? ' Could not save for offline use.' : ''}
        </Text>
      )}
      <ScrollView contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: 36 + insets.bottom }}
        refreshControl={<RefreshControl refreshing={refreshing && !!snapshot} onRefresh={refresh} tintColor={colors.forest} />}>
        {snapshot ? children(snapshot) : (
          <View style={{ paddingVertical: 32 }}>
            <Body>{refreshing ? 'Checking the mountain report…' : 'No saved report yet. Check your connection and tap Refresh.'}</Body>
          </View>
        )}
        <View style={styles.footer}>
          <Body>Unofficial report. Conditions can change between updates. Check the resorts and TripCheck before driving.</Body>
          <OutLink label="Sources and methods" url={site + 'about/'} />
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.snow },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.forest, paddingHorizontal: 18, paddingBottom: 12 },
  title: { color: colors.snow, fontWeight: '700', fontSize: 25, letterSpacing: -0.6 },
  time: { color: '#d2e2e1', fontSize: 14, marginTop: 3 },
  refresh: { minWidth: 60, minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  refreshText: { fontWeight: '600', color: colors.snow, fontSize: 16 },
  notice: { paddingVertical: 10, paddingHorizontal: 18, fontSize: 15, color: colors.warning, backgroundColor: '#fff0de', fontWeight: '600' },
  footer: { marginTop: 32, paddingTop: 12, borderTopColor: colors.line, borderTopWidth: 1 },
});
