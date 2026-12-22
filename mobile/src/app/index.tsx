import { Compare } from '../compare';
import { ReportPage } from '../weather';

export default function CompareScreen() {
  return (
    <ReportPage title="Mt Hood Weather">
      {snapshot => <Compare snapshot={snapshot} />}
    </ReportPage>
  );
}
