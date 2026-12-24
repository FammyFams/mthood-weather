import { StatusBar } from 'expo-status-bar';
import { useIsFocused } from 'expo-router/react-navigation';
import { Screen } from '../kit';
import { Roads } from '../screens/roads';

export default function RoadsTab() {
  const focused = useIsFocused();
  return (
    <>
      {focused && <StatusBar style="auto" />}
      <Screen title="Roads">{report => <Roads report={report} />}</Screen>
    </>
  );
}
