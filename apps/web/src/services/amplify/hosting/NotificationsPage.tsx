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
import { AMPLIFY_DOCS } from './amplify-docs';
import { AppPage, type AppPageContentProps } from './AppPage';
import { useBuildNotifications } from './hosting-queries';
import { ALL_BRANCHES_LABEL, type BuildNotification } from './hosting-types';

const PAGE_SIZE = 15;

const COLUMNS: readonly AmplifyTableColumn<BuildNotification>[] = [
  {
    id: 'branch',
    header: 'Branch',
    cell: (item) => item.branch ?? ALL_BRANCHES_LABEL,
    sortValue: (item) => item.branch ?? ALL_BRANCHES_LABEL,
  },
  {
    id: 'email',
    header: 'Deliver to',
    cell: (item) => item.email,
    sortValue: (item) => item.email,
  },
  { id: 'status', header: 'Status', cell: (item) => item.status, sortValue: (item) => item.status },
];

/** Build notifications (capture 17): one row per email and branch. */
export function NotificationsPage() {
  return <AppPage crumbs={[{ text: 'Hosting: Notifications' }]} content={Notifications} />;
}

function Notifications({ app }: AppPageContentProps) {
  const appId = app.appId;
  const navigate = useNavigate();
  const notifications = useBuildNotifications(appId);

  return (
    <div className="pg-amh-stack">
      <PageHeading
        title="Build notifications"
        description={
          <>
            Add email notifications to notify stakeholders when a build succeeds or fails.{' '}
            <ExternalLink href={AMPLIFY_DOCS.notifications}>Learn more</ExternalLink>
          </>
        }
        actions={
          <Button
            variation="primary"
            onClick={() => void navigate(amplifyPaths.editNotifications(appId))}
          >
            <Icon name="settings" size={16} />
            Manage notifications
          </Button>
        }
      />
      {notifications.isError ? (
        <ErrorState
          heading="Failed to load notifications"
          error={notifications.error}
          onRetry={() => void notifications.refetch()}
        />
      ) : (
        <AmplifyTable<BuildNotification>
          look="mrt"
          ariaLabel="Build notifications"
          columns={COLUMNS}
          items={notifications.data ?? []}
          getRowId={(item) => `${item.branch ?? ''}\n${item.email}`}
          loading={notifications.isPending}
          loadingText="Loading notifications"
          defaultPageSize={PAGE_SIZE}
        />
      )}
    </div>
  );
}
