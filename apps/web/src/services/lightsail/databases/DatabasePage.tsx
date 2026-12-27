import Button from '@cloudscape-design/components/button';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';
import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { DoubleClickGuard } from '../../../components/DoubleClickGuard';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { DeleteResourceTab } from '../components/DeleteResourceTab';
import { ResourceStateIndicator } from '../components/ResourceStateIndicator';
import { ResourceTagsTab } from '../components/ResourceTagsTab';
import { formatLocation } from '../lightsail-format';
import { lightsailPaths, TAB_SEARCH_PARAM } from '../lightsail-paths';
import { lightsailQueryKeys, useRegion } from '../lightsail-queries';
import { ConnectTab } from './ConnectTab';
import {
  deletedMessage,
  finalSnapshotError,
  initialFinalSnapshot,
  isStateActionAllowed,
  startOrStop,
  stateActionLabel,
  toDeleteOptions,
  useDatabaseStateActions,
} from './database-actions';
import { formatDatabasePlan, formatEngine } from './databases-format';
import { useDatabase, useDeleteDatabase } from './databases-queries';
import type { DatabaseSummary } from './databases-types';
import { FinalSnapshotField } from './FinalSnapshotField';
import { LogsTab } from './LogsTab';
import { NetworkingTab } from './NetworkingTab';
import { SnapshotsBackupsTab } from './SnapshotsBackupsTab';
import { LightsailNotFound } from '../components/LightsailNotFound';

const TAB_IDS = ['connect', 'networking', 'snapshots', 'logs', 'tags', 'delete'] as const;
type DatabaseTabId = (typeof TAB_IDS)[number];

function readTab(searchParams: URLSearchParams): DatabaseTabId {
  const tab = searchParams.get(TAB_SEARCH_PARAM);
  return TAB_IDS.find((id) => id === tab) ?? 'connect';
}

function DatabaseHeaderActions({ database }: { database: DatabaseSummary }) {
  const stateActions = useDatabaseStateActions();
  const toggleAction = startOrStop(database.state);
  const pendingAction = stateActions.isPending ? stateActions.pending?.action : undefined;

  return (
    <SpaceBetween direction="horizontal" size="xs">
      <DoubleClickGuard>
        <Button
          disabled={!isStateActionAllowed(toggleAction, database.state)}
          loading={pendingAction === toggleAction}
          onClick={() => stateActions.run(database.name, toggleAction)}
        >
          {stateActionLabel(toggleAction)}
        </Button>
      </DoubleClickGuard>
      <DoubleClickGuard>
        <Button
          disabled={!isStateActionAllowed('reboot', database.state)}
          loading={pendingAction === 'reboot'}
          onClick={() => stateActions.run(database.name, 'reboot')}
        >
          {stateActionLabel('reboot')}
        </Button>
      </DoubleClickGuard>
    </SpaceBetween>
  );
}

/** The database page (built without a capture), with its tabs in ?tab=. */
export function DatabasePage() {
  const { name = '' } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const region = useRegion();
  const deleteDatabase = useDeleteDatabase();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const [finalSnapshot, setFinalSnapshot] = useState(() => initialFinalSnapshot(name));
  const [isDeleteSubmitted, setDeleteSubmitted] = useState(false);
  const activeTab = readTab(searchParams);
  // A deleted database answers 404: stop reading it and keep the page until it navigates away
  const isBeingDeleted = deleteDatabase.isPending || deleteDatabase.isSuccess;
  const database = useDatabase(name, !isBeingDeleted);

  function confirmDelete(): void {
    setDeleteSubmitted(true);
    if (finalSnapshotError(finalSnapshot)) return;
    deleteDatabase.mutate(
      { name, options: toDeleteOptions(finalSnapshot) },
      {
        onSuccess: () => {
          notify({ type: 'success', content: deletedMessage(name, finalSnapshot) });
          navigate(lightsailPaths.databases);
        },
        onError: (error) => reportError(error, `Failed to delete database ${name}`),
      },
    );
  }

  if (isNotFound(database.error) && !isBeingDeleted) {
    return (
      <LightsailNotFound
        title="Database not found"
        message={`The database ${name} does not exist in this Region.`}
        backHref={lightsailPaths.databases}
        backText="Go to Databases"
      />
    );
  }

  const data = database.data;

  function renderContent() {
    if (database.error && !isBeingDeleted) {
      return (
        <ResourceErrorAlert
          error={database.error}
          resourceLabel="database"
          onRetry={() => void database.refetch()}
        />
      );
    }
    if (!data) return <LoadingState text="Loading database" />;
    return (
      <Tabs
        activeTabId={activeTab}
        onChange={({ detail }) =>
          navigate(lightsailPaths.database(name, detail.activeTabId), { replace: true })
        }
        tabs={[
          { id: 'connect', label: 'Connect', content: <ConnectTab database={data} /> },
          { id: 'networking', label: 'Networking', content: <NetworkingTab database={data} /> },
          {
            id: 'snapshots',
            label: 'Snapshots & backups',
            content: <SnapshotsBackupsTab database={data} />,
          },
          { id: 'logs', label: 'Logs', content: <LogsTab databaseName={name} /> },
          {
            id: 'tags',
            label: 'Tags',
            content: (
              <ResourceTagsTab
                resourceName={name}
                tags={data.tags}
                invalidates={[lightsailQueryKeys.databases]}
              />
            ),
          },
          {
            id: 'delete',
            label: 'Delete',
            content: (
              <DeleteResourceTab
                resourceType="database"
                resourceName={name}
                description="Deleting the database removes it and its data for good. Create a final snapshot to keep a copy that you can create a new database from."
                confirmationContent={
                  <FinalSnapshotField
                    value={finalSnapshot}
                    onChange={setFinalSnapshot}
                    errorText={isDeleteSubmitted ? finalSnapshotError(finalSnapshot) : null}
                  />
                }
                isDeleting={deleteDatabase.isPending}
                onDelete={confirmDelete}
              />
            ),
          },
        ]}
      />
    );
  }

  return (
    <ContentLayout
      header={
        <SpaceBetween size="xs">
          <Header
            variant="h1"
            description={
              data
                ? [
                    formatEngine(data.engine, data.engineVersion),
                    formatDatabasePlan(data),
                    formatLocation(
                      data.location,
                      region.data?.displayName ?? data.location.regionName,
                    ),
                  ].join(' · ')
                : undefined
            }
            actions={data ? <DatabaseHeaderActions database={data} /> : undefined}
          >
            {name}
          </Header>
          {data && <ResourceStateIndicator state={data.state} />}
        </SpaceBetween>
      }
    >
      {renderContent()}
    </ContentLayout>
  );
}
