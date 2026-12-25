import { useIsFocused } from 'expo-router/react-navigation';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { useWindowDimensions } from 'react-native';
import { CheckBar } from '../checking';
import { Scroller, WithReport } from '../kit';
import { peakHeight } from '../layout';
import { skyAt } from '../mountain-math';
import { Today } from '../screens/today';
import { useReport } from '../store';
import { useTheme } from '../theme';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function TodayTab() {
  const c = useTheme();
  const { report, now } = useReport();
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const { width, height } = useWindowDimensions();
  const [covered, setCovered] = useState(false);
  return (
    <>
      {focused && <StatusBar style={!report || covered ? 'auto' : skyAt(now).ink === '#ffffff' ? 'light' : 'dark'} />}
      <Scroller top={report ? 0 : insets.top} coverAfter={report ? peakHeight(width, height) + 94 : 0} onCover={setCovered}>
        {!report && <CheckBar color={c.link} />}
        <WithReport>{r => <Today report={r} />}</WithReport>
      </Scroller>
    </>
  );
}
