import { useIsFocused } from 'expo-router/react-navigation';
import { StatusBar } from 'expo-status-bar';
import { Scroller, WithReport } from '../kit';
import { skyAt } from '../mountain-math';
import { Today } from '../screens/today';
import { useReport } from '../store';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function TodayTab() {
  const { report, now } = useReport();
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  return (
    <>
      {focused && <StatusBar style={!report ? 'auto' : skyAt(now).ink === '#ffffff' ? 'light' : 'dark'} />}
      <Scroller top={report ? 0 : insets.top}>
        <WithReport>{r => <Today report={r} />}</WithReport>
      </Scroller>
    </>
  );
}
