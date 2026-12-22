import { Resorts } from '../resorts';
import { ReportPage } from '../weather';

export default function ResortsScreen() {
  return (
    <ReportPage title="Resorts">
      {snapshot => <Resorts snapshot={snapshot} />}
    </ReportPage>
  );
}
