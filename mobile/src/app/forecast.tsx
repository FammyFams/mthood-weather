import { Forecast } from '../forecast';
import { ReportPage } from '../weather';

export default function ForecastScreen() {
  return (
    <ReportPage title="Forecast">
      {snapshot => <Forecast snapshot={snapshot} />}
    </ReportPage>
  );
}
