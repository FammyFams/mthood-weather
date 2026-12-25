import { File, Paths } from 'expo-file-system';
import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { fetchJson } from './live/http';
import { NEWS_URL, parseNews, type NewsItem } from './live/news';
import { fold, type Origin, type Report } from './live/pick';
import { runReaders } from './live/run';
import { due, type SourceName, type Tries } from './live/schedule';
import { COLLECTORS } from './model/collectors/index';
import type { SnapshotBlocks } from './model/schema/snapshot';
import { readSaved, readSnapshot, SNAPSHOT_URL } from './snapshot';

const HOUR = 60 * 60_000;
/** The slowest reader makes two requests in a row, ten seconds each at most. */
const READER_TIMEOUT = 25_000;
/** A refresh stays on screen at least this long, so an instant one still looks like it did something. */
export const SHOW_MS = 2800;
const canSave = process.env.EXPO_OS !== 'web';
// Documents, not Caches: iOS empties Caches when space runs low, and this copy is for the drive up.
const reportFile = () => new File(Paths.document, 'last-report.json');
const newsFile = () => new File(Paths.document, 'last-news.json');

export type News = { items: NewsItem[]; checkedAt: string };

async function load<T>(file: File, read: (value: unknown) => T): Promise<T | null> {
  try {
    return file.exists ? read(JSON.parse(await file.text())) : null;
  } catch {
    return null;
  }
}

function save(file: File, value: unknown) {
  try {
    file.write(JSON.stringify(value));
  } catch {
    // What is on screen is still good; the next refresh tries again.
  }
}

type Store = {
  report: Report | null;
  news: News | null;
  /** First load has not settled yet, so an empty screen would be a lie. */
  loading: boolean;
  refreshing: boolean;
  /** Nothing could be reached the last time we tried. */
  offline: boolean;
  /** Moves every minute so ages on screen stay true. */
  now: number;
  refresh: () => Promise<void>;
};
const Context = createContext<Store | null>(null);

export function ReportProvider({ children }: { children: ReactNode }) {
  const [report, setReport] = useState<Report | null>(null);
  const [news, setNews] = useState<News | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [offline, setOffline] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const latest = useRef<Report | null>(null);
  const running = useRef<Promise<void> | null>(null);
  const showing = useRef<Promise<void> | null>(null);
  const tries = useRef<Tries>({});
  const siteTry = useRef(0);
  const newsTry = useRef(0);

  const check = useCallback((asked: boolean) => {
    running.current ??= (async () => {
      const started = Date.now();
      const names = due(tries.current, started, asked);
      if (names.length === 0) return;
      const show = (blocks: Partial<SnapshotBlocks>, origin: Origin) => {
        latest.current = fold(latest.current, blocks, origin, Date.now());
        setReport(latest.current);
        setNow(Date.now());
        setLoading(false);
      };
      let reached = false;
      const readSite = async () => {
        siteTry.current = started;
        try {
          show(readSnapshot(await fetchJson(`${SNAPSHOT_URL}?t=${started}`), Date.now()).blocks, 'site');
          reached = true;
        } catch {
          // The website is only a backup. The sources decide what is on screen.
        }
      };
      const readNews = async () => {
        newsTry.current = started;
        try {
          const next = { items: parseNews(await fetchJson(NEWS_URL)), checkedAt: new Date().toISOString() };
          setNews(next);
          if (canSave) save(newsFile(), next);
        } catch {
          // Old news stays up with its own dates.
        }
      };

      const first = siteTry.current === 0;
      const extra = first ? [readSite()] : [];
      if (started - newsTry.current >= HOUR) extra.push(readNews());
      await runReaders(COLLECTORS.filter(c => names.includes(c.name as SourceName)), {
        now: Date.now,
        timeoutMs: READER_TIMEOUT,
        onDone: (name, blocks, ok) => {
          tries.current[name as SourceName] = { at: started, ok };
          if (Object.keys(blocks).length === 0) return;
          reached = true;
          show(blocks, 'live');
        },
      });
      await Promise.all(extra);
      if (!first && names.some(name => !tries.current[name]?.ok)) await readSite();
      setOffline(!reached);
      if (canSave && reached && latest.current) save(reportFile(), latest.current);
    })().finally(() => {
      running.current = null;
      setLoading(false);
      setNow(Date.now());
    });
    return running.current;
  }, []);

  /** A check the person can see. The one-a-minute checks stay quiet. */
  const checkInView = useCallback((asked: boolean) => {
    setRefreshing(true);
    showing.current ??= Promise.all([check(asked), new Promise(done => setTimeout(done, SHOW_MS))])
      .then(() => undefined)
      .finally(() => {
        showing.current = null;
        setRefreshing(false);
      });
    return showing.current;
  }, [check]);

  useEffect(() => {
    let gone = false;
    void (async () => {
      if (canSave) {
        const [saved, savedNews] = await Promise.all([
          load(reportFile(), value => readSaved(value, Date.now())),
          load(newsFile(), value => value as News),
        ]);
        if (gone) return;
        latest.current = saved;
        setReport(saved);
        setNews(savedNews);
      }
      await checkInView(false);
    })();
    const minute = setInterval(() => {
      if (AppState.currentState !== 'active') return;
      setNow(Date.now());
      void check(false);
    }, 60_000);
    const resumed = AppState.addEventListener('change', state => {
      if (state !== 'active') return;
      setNow(Date.now());
      if (due(tries.current, Date.now(), false).length > 0) void checkInView(false);
    });
    return () => {
      gone = true;
      clearInterval(minute);
      resumed.remove();
    };
  }, [check, checkInView]);

  const refresh = useCallback(() => checkInView(true), [checkInView]);
  const value = useMemo(() => ({ report, news, loading, refreshing, offline, now, refresh }),
    [report, news, loading, refreshing, offline, now, refresh]);
  return <Context value={value}>{children}</Context>;
}

export function useReport(): Store {
  const store = use(Context);
  if (!store) throw new Error('useReport needs ReportProvider');
  return store;
}
