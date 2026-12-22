import type { ReactNode } from 'react';
import { Alert, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import type { Block } from './model/envelope';

export const colors = {
  ink: '#202522', forest: '#203a32', snow: '#f4f5f0', ice: '#b4ced9',
  muted: '#52625e', blue: '#1f5d7a', line: '#c6ceca', warning: '#92370d',
};

const pacific = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Los_Angeles', month: 'short', day: 'numeric',
  hour: 'numeric', minute: '2-digit',
});

export function pt(time?: string | null) {
  const ms = time ? Date.parse(time) : NaN;
  return Number.isFinite(ms) ? pacific.format(ms) + ' PT' : 'Time unavailable';
}

export function fmt(value?: number | null, suffix = '') {
  return value == null ? 'Not reported' : value.toLocaleString('en-US') + suffix;
}

export function isOld(time?: string | null) {
  return !time || !(Date.now() - Date.parse(time) <= 90 * 60_000);
}

export function Heading({ children }: { children: ReactNode }) {
  return <Text accessibilityRole="header" style={styles.heading}>{children}</Text>;
}

export function Body({ children }: { children: ReactNode }) {
  return <Text selectable style={styles.body}>{children}</Text>;
}

export function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={[styles.body, { flex: 2 }]}>{label}</Text>
      <Text selectable style={[styles.body, styles.value]}>{value}</Text>
    </View>
  );
}

export function OutLink({ label, url }: { label: string; url: string }) {
  if (!url.startsWith('https://')) return <Body>{label}</Body>;
  return (
    <Pressable accessibilityRole="link" style={styles.link}
      onPress={() => Linking.openURL(url).catch(() => Alert.alert('Could not open this link.'))}>
      {({ pressed }) => <Text style={[styles.linkText, pressed && { opacity: 0.55 }]}>{label} ↗</Text>}
    </Pressable>
  );
}

export function Source({ block }: { block?: Block<unknown> }) {
  if (!block) return <Body>Source unavailable</Body>;
  const missing = block.status === 'unavailable' || block.data == null;
  const stale = block.status === 'stale' || isOld(block.collectedAt);
  const kind = { observed: 'Measured', reported: 'Resort report', forecast: 'Forecast' }[block.source.kind];
  return (
    <View style={{ marginBottom: 12 }}>
      <OutLink label={block.source.name} url={block.source.url} />
      <Text style={styles.meta}>
        {(missing || stale) && <Text style={styles.warning}>{missing ? 'Unavailable' : 'Stale'} · </Text>}
        {kind}{block.sourceUpdatedAt ? ' · Updated ' + pt(block.sourceUpdatedAt) : ''}
        {block.collectedAt ? '\nCollected ' + pt(block.collectedAt) : ''}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  heading: { marginTop: 22, marginBottom: 8, color: colors.forest, fontSize: 24, fontWeight: '700', letterSpacing: -0.6 },
  body: { color: colors.ink, fontSize: 16, lineHeight: 23, marginVertical: 4 },
  row: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.line, gap: 12, paddingVertical: 6 },
  value: { flex: 3, textAlign: 'right', fontWeight: '600', fontVariant: ['tabular-nums'] },
  link: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  linkText: { color: colors.blue, fontSize: 16, fontWeight: '600', paddingVertical: 6 },
  meta: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  warning: { color: colors.warning, fontWeight: '700' },
});
