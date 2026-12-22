import type { Snapshot } from './model/schema/snapshot';
import type { Camera } from './model/schema/resort';
import { Source, Heading, Body, OutLink, colors } from './ui';
import { useIsFocused } from 'expo-router/react-navigation';
import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

function appendTimestamp(url: string, generatedAt: string): string {
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}_t=${encodeURIComponent(generatedAt)}`;
}

function CameraCard({ cam, generatedAt }: { cam: Camera; generatedAt: string }) {
  const [errored, setErrored] = useState(false);
  const hasUrl = cam.imageUrl != null && cam.imageUrl.startsWith('https://');
  const src = hasUrl && cam.refresh === 'query'
    ? appendTimestamp(cam.imageUrl!, generatedAt)
    : cam.imageUrl!;

  return (
    <View style={card.container}>
      <Heading>{cam.name}</Heading>
      <OutLink label="Official camera" url={cam.pageUrl} />
      {hasUrl && !errored ? (
        <Image
          source={{ uri: src }}
          style={card.image}
          resizeMode="contain"
          onError={() => setErrored(true)}
        />
      ) : (
        <Body>{cam.linkOnlyReason ?? 'Camera image unavailable'}</Body>
      )}
    </View>
  );
}

type Tab = 'timberline' | 'meadows' | 'roads';

export function Cams({ snapshot }: { snapshot: Snapshot }) {
  const [tab, setTab] = useState<Tab>('timberline');
  const focused = useIsFocused();
  const b = snapshot.blocks;
  const block = tab === 'roads' ? b.roads : b[`cams.${tab}` as const];
  const cameras = tab === 'roads'
    ? b.roads?.data?.cameras
    : b[`cams.${tab}` as const]?.data;

  const tabs: Tab[] = ['timberline', 'meadows', 'roads'];

  return (
    <View>
      <View style={card.tabRow}>
        {tabs.map((t) => (
          <Pressable
            key={t}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === t }}
            style={[card.tab, tab === t && card.tabActive]}
            onPress={() => setTab(t)}
          >
            {({ pressed }) => (
              <Text
                style={[
                  card.tabText,
                  tab === t && card.tabTextActive,
                  pressed && { opacity: 0.6 },
                ]}
              >
                {t.charAt(0).toUpperCase() + t.slice(1)}
              </Text>
            )}
          </Pressable>
        ))}
      </View>
      {focused && <Source block={block} />}
      {focused &&
        cameras?.map((cam) => (
          <CameraCard
            key={`${cam.id}-${snapshot.generatedAt}`}
            cam={cam}
            generatedAt={snapshot.generatedAt}
          />
        ))}
    </View>
  );
}

const card = StyleSheet.create({
  container: { marginBottom: 16 },
  tabRow: {
    flexDirection: 'row',
    backgroundColor: colors.snow,
    borderRadius: 8,
    overflow: 'hidden',
    marginBottom: 12,
  },
  tab: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabActive: {
    borderBottomWidth: 3,
    borderBottomColor: colors.forest,
  },
  tabText: {
    color: colors.ink,
    fontSize: 15,
    fontWeight: '600',
  },
  tabTextActive: {
    color: colors.forest,
  },
  image: {
    width: '100%',
    aspectRatio: 16 / 9,
    marginTop: 8,
    borderRadius: 6,
  },
});