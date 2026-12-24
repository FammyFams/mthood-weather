import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { openLink, OutLink, RESORT_IDS, RESORT_NAME, Section, Source, T, tap, TextButton, type ResortId } from '../kit';
import { NEWS_PAGE } from '../live/news';
import type { Block } from '../model/envelope';
import { pacificYmd } from '../model/units';
import type { Snapshot } from '../snapshot';
import { useReport } from '../store';
import { useTheme } from '../theme';
import { dayDate, stamp } from '../when';

const MEADOWS_REPORT = 'https://www.skihood.com/mountain-report';
const DAY_MS = 86_400_000;

/** Meadows gives a time for its snow report but none for this text, so say when it was read. */
function postTime(id: ResortId, block: Block<unknown> | undefined): string {
  if (!block?.data) return 'No post right now';
  return id === 'timberline' && block.sourceUpdatedAt ? `Posted ${stamp(block.sourceUpdatedAt)}` : `Read ${stamp(block.collectedAt)}`;
}

/** A post can be from an earlier year. */
const postDay = (date: string, today: string) =>
  date.slice(0, 4) === today.slice(0, 4) ? dayDate(date, today) : `${dayDate(date, today)}, ${date.slice(0, 4)}`;

function isRecent(date: string | null, today: string): date is string {
  if (!date) return false;
  const age = Date.parse(`${today}T12:00:00Z`) - Date.parse(`${date}T12:00:00Z`);
  return Number.isFinite(age) && age < 45 * DAY_MS;
}

export function ResortNews({ report, id }: { report: Snapshot; id: ResortId }) {
  const c = useTheme();
  const { news, now } = useReport();
  const today = pacificYmd(new Date(now));
  const block = report.blocks[`report.${id}`];
  const data = block?.data;
  const bulletin = data?.bulletin ?? [];
  const notices = data?.notices ?? [];
  const items = id === 'timberline' ? (news?.items ?? []).slice(0, 4) : [];

  return (
    <Section title="News">
      <T kind="label">From the mountain</T>
      <T kind="small" tone="muted">{postTime(id, block)}</T>
      {bulletin.length > 0 ? (
        <View style={{ gap: 8, marginTop: 6 }}>
          {bulletin.map((p, i) => <T key={i} selectable>{p}</T>)}
        </View>
      ) : (
        <T tone="muted" style={{ marginTop: 6 }}>No daily post right now.</T>
      )}

      {notices.length > 0 && (
        <View style={{ marginTop: 14 }}>
          {notices.map((n, i) => (
            <View key={`${n.title}-${i}`} style={{ paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.line }}>
              <T kind="strong">{n.title}</T>
              <T>{n.text}</T>
            </View>
          ))}
        </View>
      )}

      {id === 'timberline' && (
        <View style={{ marginTop: 14 }}>
          {items.length > 0 && (
            <>
              <T kind="label">From the news page</T>
              <View style={{ marginTop: 4 }}>
                {items.map((item, i) => (
                  <Pressable
                    key={`${item.url}-${i}`}
                    accessibilityRole="link"
                    accessibilityLabel={item.date ? `${item.title}. ${postDay(item.date, today)}` : item.title}
                    onPress={() => { tap(); openLink(item.url); }}
                    style={({ pressed }) => ({
                      minHeight: 44,
                      justifyContent: 'center',
                      paddingVertical: 10,
                      borderTopWidth: i ? StyleSheet.hairlineWidth : 0,
                      borderColor: c.line,
                      opacity: pressed ? 0.6 : 1,
                    })}>
                    <T kind="strong">{item.title}</T>
                    {item.date ? <T kind="small" tone="muted">{postDay(item.date, today)}</T> : null}
                    {item.summary ? <T style={{ marginTop: 2 }}>{item.summary}</T> : null}
                  </Pressable>
                ))}
              </View>
            </>
          )}
          <OutLink label="All Timberline news" url={NEWS_PAGE} />
        </View>
      )}

      {id === 'meadows' && (
        <View style={{ marginTop: 8 }}>
          <OutLink label="Meadows mountain report" url={MEADOWS_REPORT} />
        </View>
      )}

      <Source block={block} />
    </Section>
  );
}

export function LatestNews({ report }: { report: Snapshot }) {
  const c = useTheme();
  const { news, now } = useReport();
  const today = pacificYmd(new Date(now));

  return (
    <Section title="News from the resorts">
      {RESORT_IDS.map((id, i) => {
        const block = report.blocks[`report.${id}`];
        const paragraphs = (block?.data?.bulletin ?? []).slice(0, 2);
        const newest = id === 'timberline' ? news?.items[0] : undefined;
        return (
          <View key={id} style={{ paddingTop: i ? 14 : 0, paddingBottom: 10, borderTopWidth: i ? StyleSheet.hairlineWidth : 0, borderColor: c.line }}>
            <T kind="strong">{RESORT_NAME[id]}</T>
            <T kind="small" tone="muted">{postTime(id, block)}</T>
            {paragraphs.length > 0 ? (
              <View style={{ gap: 6, marginTop: 4 }}>
                {paragraphs.map((p, j) => <T key={j} numberOfLines={4}>{p}</T>)}
              </View>
            ) : (
              <T tone="muted" style={{ marginTop: 4 }}>No daily post right now.</T>
            )}
            {newest && isRecent(newest.date, today) && (
              <Pressable
                accessibilityRole="link"
                accessibilityLabel={`${newest.title}. ${postDay(newest.date, today)}`}
                onPress={() => { tap(); openLink(newest.url); }}
                style={({ pressed }) => ({
                  minHeight: 44,
                  flexDirection: 'row',
                  alignItems: 'baseline',
                  gap: 10,
                  paddingVertical: 10,
                  marginTop: 6,
                  borderTopWidth: StyleSheet.hairlineWidth,
                  borderColor: c.line,
                  opacity: pressed ? 0.6 : 1,
                })}>
                <T kind="label" tone="link" style={{ flex: 1, textDecorationLine: 'underline' }}>{newest.title}</T>
                <T kind="small" tone="muted" style={{ flexShrink: 0 }}>{postDay(newest.date, today)}</T>
              </Pressable>
            )}
            <TextButton label={`More from ${RESORT_NAME[id]}`} onPress={() => { tap(); router.navigate({ pathname: '/resorts', params: { id } }); }} />
          </View>
        );
      })}
      <T kind="small" tone="muted" style={{ marginTop: 4 }}>Unofficial and not connected to either resort. Conditions change between reports.</T>
    </Section>
  );
}
