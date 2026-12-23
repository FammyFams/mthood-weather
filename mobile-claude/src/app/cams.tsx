import { StatusBar } from 'expo-status-bar';
import { useIsFocused } from 'expo-router/react-navigation';
import { Screen } from '../kit';
import { Cams } from '../screens/cams';

export default function CamsTab() {
  const focused = useIsFocused();
  return (
    <>
      {focused && <StatusBar style="auto" />}
      <Screen title="Webcams">{report => <Cams report={report} />}</Screen>
    </>
  );
}
