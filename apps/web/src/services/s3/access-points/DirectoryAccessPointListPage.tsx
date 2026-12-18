import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';

import { AccessPointsTable } from './AccessPointsTable';

export function DirectoryAccessPointListPage() {
  return (
    <ContentLayout header={<Header variant="h1">Access points for directory buckets</Header>}>
      <AccessPointsTable bucketType="directory" />
    </ContentLayout>
  );
}
