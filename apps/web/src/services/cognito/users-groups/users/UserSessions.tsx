import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';

import { EmptyState } from '../../../../components/EmptyState';
import { InfoLink } from '../../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../../config';
import { applicationsPaths } from '../../applications/applications-paths';
import { useSessionTracking } from '../../authentication/authentication-queries';
import { formatCognitoDateTime } from '../../cognito-format';
import { findSelectedRow } from '../../selected-row';
import { useUserSessions } from '../users-groups-queries';
import type { UserSession } from '../users-groups-types';
import { RevokeSessionModal } from './RevokeSessionModal';

const TYPE_LABELS: Record<UserSession['type'], string> = {
  SSO: 'SSO session',
  TOKEN: 'Token session',
};

function columnDefinitions(poolId: string): TableProps.ColumnDefinition<UserSession>[] {
  return [
    {
      id: 'sessionId',
      header: 'Session ID',
      cell: ({ sessionId }) => sessionId,
      isRowHeader: true,
    },
    { id: 'type', header: 'Type', cell: ({ type }) => TYPE_LABELS[type] },
    {
      id: 'clientId',
      header: 'App client ID',
      cell: ({ clientId }) =>
        clientId ? (
          <RouterLink href={applicationsPaths.appClient(poolId, clientId)}>{clientId}</RouterLink>
        ) : (
          EMPTY_VALUE
        ),
    },
    {
      id: 'createdDate',
      header: 'Created time',
      cell: ({ createdDate }) => formatCognitoDateTime(createdDate),
    },
    {
      id: 'lastActiveDate',
      header: 'Last active',
      cell: ({ lastActiveDate }) => formatCognitoDateTime(lastActiveDate),
    },
  ];
}

interface UserSessionsProps {
  poolId: string;
  userName: string;
}

interface UserSessionsTableProps extends UserSessionsProps {
  /** Reads the setting again too: the list fails once tracking was turned off elsewhere. */
  onRefresh: () => void;
}

function UserSessionsTable({ poolId, userName, onRefresh }: UserSessionsTableProps) {
  const sessions = useUserSessions(poolId, userName);
  // Kept apart from the selection, which the refreshed list can drop before the dialog is done
  const [revokingSession, setRevokingSession] = useState<UserSession | null>(null);
  const { items, actions, collectionProps } = useCollection(sessions.data ?? [], {
    selection: { trackBy: 'sessionId' },
  });
  const selectedSession = findSelectedRow(
    sessions.data,
    collectionProps.selectedItems,
    'sessionId',
  );

  function refresh(): void {
    void sessions.refetch();
    onRefresh();
  }

  // The dialog sits next to either of them, so a failed read of the list doesn't close it
  return (
    <>
      {sessions.error ? (
        <ResourceErrorAlert error={sessions.error} resourceLabel="sessions" onRetry={refresh} />
      ) : (
        <Table
          {...collectionProps}
          items={items}
          columnDefinitions={columnDefinitions(poolId)}
          variant="container"
          selectionType="single"
          trackBy="sessionId"
          wrapLines
          loading={sessions.isPending}
          loadingText="Loading sessions"
          ariaLabels={{
            selectionGroupLabel: 'Items selection',
            itemSelectionLabel: (_selection, session) => `Select ${session.sessionId}`,
            tableLabel: 'Sessions',
          }}
          empty={
            <EmptyState
              title="No sessions"
              description="The user has no active sessions. Only sign-ins since session tracking was enabled are listed."
            />
          }
          header={
            <Header
              variant="h2"
              counter={`(${sessions.data?.length ?? 0})`}
              info={<InfoLink topic="Sessions" />}
              description="The active sessions of the user, across all devices and app clients."
              actions={
                <SpaceBetween direction="horizontal" size="xs">
                  <Button
                    iconName="refresh"
                    ariaLabel="Refresh sessions"
                    loading={sessions.isFetching}
                    onClick={refresh}
                  />
                  <Button
                    disabled={!selectedSession}
                    onClick={() => setRevokingSession(selectedSession ?? null)}
                  >
                    Revoke
                  </Button>
                </SpaceBetween>
              }
            >
              Sessions
            </Header>
          }
        />
      )}
      {revokingSession && (
        <RevokeSessionModal
          poolId={poolId}
          userName={userName}
          session={revokingSession}
          onDismiss={() => setRevokingSession(null)}
          onRevoked={() => {
            setRevokingSession(null);
            actions.setSelectedItems([]);
          }}
        />
      )}
    </>
  );
}

/**
 * The active sessions of a user, built without a capture. Nothing while the pool doesn't track
 * sessions: AdminListUserSessions fails then.
 */
export function UserSessions({ poolId, userName }: UserSessionsProps) {
  const { data: sessionTracking, error, refetch } = useSessionTracking(poolId);
  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="session tracking"
        onRetry={() => void refetch()}
      />
    );
  }
  return sessionTracking?.isEnabled ? (
    <UserSessionsTable poolId={poolId} userName={userName} onRefresh={() => void refetch()} />
  ) : null;
}
