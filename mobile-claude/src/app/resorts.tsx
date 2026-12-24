import { StatusBar } from 'expo-status-bar';
import { useIsFocused } from 'expo-router/react-navigation';
import { Screen } from '../kit';
import { Resorts } from '../screens/resorts';

export default function ResortsTab() {
  const focused = useIsFocused();
  return (
    <>
      {focused && <StatusBar style="auto" />}
      <Screen title="Resorts">{report => <Resorts report={report} />}</Screen>
    </>
  );
}
