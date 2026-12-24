import { Archivo_400Regular, Archivo_500Medium, Archivo_600SemiBold } from '@expo-google-fonts/archivo';
import { ArchivoNarrow_600SemiBold, ArchivoNarrow_700Bold } from '@expo-google-fonts/archivo-narrow';
import { useFonts } from 'expo-font';
import { Tabs } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { tap } from '../kit';
import { ReportProvider } from '../store';
import { TabIcon, type TabName } from '../tab-icons';
import { font, useTheme } from '../theme';

void SplashScreen.preventAutoHideAsync();

const tabs: { name: TabName; title: string }[] = [
  { name: 'index', title: 'Today' },
  { name: 'forecast', title: 'Forecast' },
  { name: 'resorts', title: 'Resorts' },
  { name: 'cams', title: 'Cams' },
  { name: 'roads', title: 'Roads' },
];

export default function Layout() {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const [loaded, failed] = useFonts({ Archivo_400Regular, Archivo_500Medium, Archivo_600SemiBold, ArchivoNarrow_600SemiBold, ArchivoNarrow_700Bold });
  const ready = loaded || failed !== null;
  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);
  if (!ready) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: c.ground }}>
      <ReportProvider>
        {/* A plain solid bar on purpose: the system's glass bar cannot be styled. */}
        <Tabs screenListeners={{ tabPress: tap }} screenOptions={{
          headerShown: false, animation: 'none', sceneStyle: { backgroundColor: c.ground },
          tabBarActiveTintColor: c.ink, tabBarInactiveTintColor: c.muted,
          tabBarLabelStyle: { fontFamily: font.label, fontSize: 12, lineHeight: 15 },
          tabBarStyle: { height: 56 + insets.bottom, paddingTop: 4, backgroundColor: c.bar, borderTopColor: c.line, borderTopWidth: StyleSheet.hairlineWidth, elevation: 0 },
        }}>
          {tabs.map(({ name, title }) => (
            <Tabs.Screen key={name} name={name} options={{ title, tabBarIcon: ({ color }) => <TabIcon name={name} color={String(color)} /> }} />
          ))}
        </Tabs>
      </ReportProvider>
    </GestureHandlerRootView>
  );
}
