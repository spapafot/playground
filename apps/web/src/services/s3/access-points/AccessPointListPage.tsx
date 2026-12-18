import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';

import { AccessPointsTable } from './AccessPointsTable';

export function AccessPointListPage() {
  return (
    <ContentLayout header={<Header variant="h1">Access Points</Header>}>
      <AccessPointsTable />
    </ContentLayout>
  );
}
