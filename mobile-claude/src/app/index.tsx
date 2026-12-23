import { useIsFocused } from 'expo-router/react-navigation';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { Scroller, WithReport } from '../kit';
import { skyAt } from '../mountain-math';
import { Today } from '../screens/today';
import { useReport } from '../store';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function TodayTab() {
  const { report, now } = useReport();
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const [covered, setCovered] = useState(false);
  return (
    <>
      {focused && <StatusBar style={!report || covered ? 'auto' : skyAt(now).ink === '#ffffff' ? 'light' : 'dark'} />}
      <Scroller top={report ? 0 : insets.top} coverAfter={report ? 330 : 0} onCover={setCovered}>
        <WithReport>{r => <Today report={r} />}</WithReport>
      </Scroller>
    </>
  );
}
