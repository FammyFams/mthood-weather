import { Roads } from '../roads';
import { ReportPage } from '../weather';

export default function RoadsScreen() {
  return (
    <ReportPage title="Road conditions">
      {snapshot => <Roads snapshot={snapshot} />}
    </ReportPage>
  );
}
