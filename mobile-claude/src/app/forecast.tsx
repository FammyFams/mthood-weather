import { StatusBar } from 'expo-status-bar';
import { useIsFocused } from 'expo-router/react-navigation';
import { Screen } from '../kit';
import { Forecast } from '../screens/forecast';

export default function ForecastTab() {
  const focused = useIsFocused();
  return (
    <>
      {focused && <StatusBar style="auto" />}
      <Screen title="Forecast">{report => <Forecast report={report} />}</Screen>
    </>
  );
}
