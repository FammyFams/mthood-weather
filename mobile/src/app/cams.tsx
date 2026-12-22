import { Cams } from '../cams';
import { ReportPage } from '../weather';

export default function CamsScreen() {
  return (
    <ReportPage title="Mountain cams">
      {snapshot => <Cams snapshot={snapshot} />}
    </ReportPage>
  );
}
