import { Button } from '@aws-amplify/ui-react';
import { useNavigate } from 'react-router-dom';

import { amplifyPaths } from '../amplify-paths';
import {
  AmplifyTable,
  ErrorState,
  ExternalLink,
  Icon,
  PageHeading,
  type AmplifyTableColumn,
} from '../ui';
import { accessRows, type AccessRow } from './access-model';
import { AMPLIFY_DOCS } from './amplify-docs';
import { AppPage, type AppPageContentProps } from './AppPage';
import { useAccessControl } from './hosting-queries';

const COLUMNS: readonly AmplifyTableColumn<AccessRow>[] = [
  {
    id: 'branchName',
    header: 'Branch',
    cell: (row) => row.branchName,
    sortValue: (row) => row.branchName,
  },
  {
    id: 'setting',
    header: 'Access setting',
    cell: (row) => row.setting,
    sortValue: (row) => row.setting,
  },
  { id: 'user', header: 'Username', cell: (row) => row.username, sortValue: (row) => row.username },
  {
    id: 'password',
    header: 'Password',
    cell: (row) => row.password,
    sortValue: (row) => row.password,
  },
];

/** Access control (capture 15): the access setting of every branch. */
export function AccessControlPage() {
  return <AppPage crumbs={[{ text: 'Security: Access control' }]} content={AccessControl} />;
}

function AccessControl({ app }: AppPageContentProps) {
  const appId = app.appId;
  const navigate = useNavigate();
  const accessControl = useAccessControl(appId);

  return (
    <div className="pg-amh-stack">
      <PageHeading
        title="Manage access control"
        description={
          <>
            Restrict access to your branches with a username and password.{' '}
            <ExternalLink href={AMPLIFY_DOCS.accessControl}>Learn more</ExternalLink>
          </>
        }
        actions={
          <Button
            variation="primary"
            onClick={() => void navigate(amplifyPaths.editAccessControl(appId))}
          >
            <Icon name="pencil" size={16} />
            Manage access
          </Button>
        }
      />
      {accessControl.isError ? (
        <ErrorState
          heading="Failed to load access control"
          error={accessControl.error}
          onRetry={() => void accessControl.refetch()}
        />
      ) : (
        <AmplifyTable<AccessRow>
          look="tanstack"
          ariaLabel="Access control"
          columns={COLUMNS}
          items={accessControl.data ? accessRows(accessControl.data) : []}
          getRowId={(row) => row.branchName}
          loading={accessControl.isPending}
          loadingText="Loading access control"
          emptyText="No branches"
        />
      )}
    </div>
  );
}
