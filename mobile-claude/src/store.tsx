import { File, Paths } from 'expo-file-system';
import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { readSnapshot, SNAPSHOT_URL, type Snapshot } from './snapshot';

const EVERY = 5 * 60_000;
const canSave = process.env.EXPO_OS !== 'web';
// Documents, not Caches: iOS empties Caches when space runs low, and this copy is for the drive up.
const savedFile = () => new File(Paths.document, 'last-report.json');

async function loadSaved(): Promise<Snapshot | null> {
  try {
    const file = savedFile();
    return file.exists ? readSnapshot(JSON.parse(await file.text()), null, Date.now()) : null;
  } catch {
    return null;
  }
}

function save(report: Snapshot) {
  try {
    savedFile().write(JSON.stringify(report));
  } catch {
    // The report on screen is still good; the next refresh tries again.
  }
}

type Store = {
  report: Snapshot | null;
  /** First load has not settled yet, so an empty screen would be a lie. */
  loading: boolean;
  refreshing: boolean;
  /** The last attempt failed and we are showing the saved copy (or nothing). */
  offline: boolean;
  /** Moves every minute so ages on screen stay true. */
  now: number;
  refresh: () => Promise<void>;
};
const Context = createContext<Store | null>(null);

export function ReportProvider({ children }: { children: ReactNode }) {
  const [report, setReport] = useState<Snapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [offline, setOffline] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const latest = useRef<Snapshot | null>(null);
  const running = useRef<Promise<void> | null>(null);
  const lastTry = useRef(0);

  const refresh = useCallback(() => {
    running.current ??= (async () => {
      lastTry.current = Date.now();
      setRefreshing(true);
      const abort = new AbortController();
      const deadline = setTimeout(() => abort.abort(), 15_000);
      try {
        const response = await fetch(`${SNAPSHOT_URL}?t=${Date.now()}`, { signal: abort.signal });
        if (!response.ok) throw new Error(String(response.status));
        const next = readSnapshot(await response.json(), latest.current, Date.now());
        latest.current = next;
        setReport(next);
        setOffline(false);
        if (canSave) save(next);
      } catch {
        setOffline(true);
      } finally {
        clearTimeout(deadline);
        running.current = null;
        setRefreshing(false);
        setLoading(false);
        setNow(Date.now());
      }
    })();
    return running.current;
  }, []);

  useEffect(() => {
    let gone = false;
    void (async () => {
      const saved = canSave ? await loadSaved() : null;
      if (gone) return;
      if (saved && !latest.current) {
        latest.current = saved;
        setReport(saved);
      }
      await refresh();
    })();
    const minute = setInterval(() => {
      if (AppState.currentState !== 'active') return;
      setNow(Date.now());
      if (Date.now() - lastTry.current >= EVERY) void refresh();
    }, 60_000);
    const resumed = AppState.addEventListener('change', state => {
      if (state !== 'active') return;
      setNow(Date.now());
      if (Date.now() - lastTry.current > 30_000) void refresh();
    });
    return () => {
      gone = true;
      clearInterval(minute);
      resumed.remove();
    };
  }, [refresh]);

  const value = useMemo(() => ({ report, loading, refreshing, offline, now, refresh }),
    [report, loading, refreshing, offline, now, refresh]);
  return <Context value={value}>{children}</Context>;
}

export function useReport(): Store {
  const store = use(Context);
  if (!store) throw new Error('useReport needs ReportProvider');
  return store;
}
