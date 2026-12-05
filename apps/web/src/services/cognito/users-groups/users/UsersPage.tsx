import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useParams } from 'react-router-dom';

import { InfoLink } from '../../../../components/InfoLink';
import { ImportJobsTable } from '../import-jobs/ImportJobsTable';
import { UsersTable } from './UsersTable';

/** The pool's "Users" page: the users table, then the user import jobs. */
export function UsersPage() {
  const { poolId = '' } = useParams();
  return (
    <ContentLayout
      header={
        <Header variant="h1" info={<InfoLink topic="Users" />}>
          Users
        </Header>
      }
    >
      <SpaceBetween size="l">
        <UsersTable poolId={poolId} />
        <ImportJobsTable poolId={poolId} />
      </SpaceBetween>
    </ContentLayout>
  );
}
