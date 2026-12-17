import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';

import { FileSystemsTable } from './FileSystemsTable';

export function FileSystemListPage() {
  return (
    <ContentLayout header={<Header variant="h1">File systems</Header>}>
      <FileSystemsTable />
    </ContentLayout>
  );
}
