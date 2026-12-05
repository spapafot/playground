import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs, {
  type KeyValuePairsProps,
} from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../../config';
import { formatDateTime } from '../../../../utils/format';
import { RdsStatusIndicator } from '../../components/RdsStatusIndicator';
import { formatStatus } from '../../rds-format';
import { type DatabaseKind, rdsPaths } from '../../rds-paths';
import type { DbCluster, DbInstance } from '../../rds-types';
import {
  formatBackupRetention,
  formatEnabled,
  formatPendingValue,
  formatWindow,
  pendingModificationLabel,
} from '../databases-format';
import { useDatabaseSnapshots, usePendingMaintenanceActions } from '../databases-queries';

function PendingModifications({ values }: { values: Record<string, string | number | boolean> }) {
  const entries = Object.entries(values);
  if (entries.length === 0) return <>None</>;
  return (
    <SpaceBetween size="xxxs">
      {entries.map(([name, value]) => (
        <Box key={name}>
          {pendingModificationLabel(name)}: {formatPendingValue(value)}
        </Box>
      ))}
    </SpaceBetween>
  );
}

function PendingMaintenanceTable({ kind, id }: { kind: DatabaseKind; id: string }) {
  const { data: actions, error, isPending, refetch } = usePendingMaintenanceActions(kind, id);

  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="pending maintenance"
        onRetry={() => void refetch()}
      />
    );
  }

  return (
    <Table
      variant="container"
      items={actions ?? []}
      loading={isPending}
      loadingText="Loading pending maintenance"
      trackBy="action"
      header={
        <Header counter={actions ? `(${actions.length})` : undefined}>Pending maintenance</Header>
      }
      empty={
        <EmptyState
          title="No pending maintenance"
          description="There is no pending maintenance for this database."
        />
      }
      columnDefinitions={[
        { id: 'action', header: 'Action', cell: (action) => action.action, isRowHeader: true },
        {
          id: 'description',
          header: 'Description',
          cell: (action) => action.description ?? EMPTY_VALUE,
        },
        {
          id: 'optIn',
          header: 'Opt-in status',
          cell: (action) => action.optInStatus ?? EMPTY_VALUE,
        },
        {
          id: 'autoApply',
          header: 'Auto apply after',
          cell: (action) => formatDateTime(action.autoAppliedAfterDate),
        },
        {
          id: 'forcedApply',
          header: 'Forced apply date',
          cell: (action) => formatDateTime(action.forcedApplyDate),
        },
      ]}
    />
  );
}

function SnapshotsTable({ kind, id }: { kind: DatabaseKind; id: string }) {
  const navigate = useNavigate();
  const { data: snapshots, error, isPending, refetch } = useDatabaseSnapshots(kind, id);
  const kindLabel = kind === 'instance' ? 'DB instance' : 'DB cluster';

  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="snapshots" onRetry={() => void refetch()} />
    );
  }

  return (
    <Table
      variant="container"
      items={snapshots ?? []}
      loading={isPending}
      loadingText="Loading snapshots"
      trackBy="id"
      header={
        <Header
          counter={snapshots ? `(${snapshots.length})` : undefined}
          actions={
            <Button onClick={() => navigate(rdsPaths.takeSnapshotOf(kind, id))}>
              Take snapshot
            </Button>
          }
        >
          Snapshots
        </Header>
      }
      empty={
        <EmptyState title="No snapshots" description={`This ${kindLabel} has no snapshots.`} />
      }
      columnDefinitions={[
        {
          id: 'id',
          header: 'Snapshot name',
          cell: (snapshot) => (
            <RouterLink href={rdsPaths.snapshot(kind, snapshot.id)}>{snapshot.id}</RouterLink>
          ),
          isRowHeader: true,
        },
        {
          id: 'status',
          header: 'Status',
          cell: (snapshot) => <RdsStatusIndicator status={snapshot.status} />,
        },
        {
          id: 'created',
          header: 'Snapshot creation time',
          cell: (snapshot) => formatDateTime(snapshot.createTime),
        },
        {
          id: 'type',
          header: 'Type',
          cell: (snapshot) => (snapshot.type ? formatStatus(snapshot.type) : EMPTY_VALUE),
        },
      ]}
    />
  );
}

interface MaintenanceBackupsTabProps {
  kind: DatabaseKind;
  id: string;
  maintenance: KeyValuePairsProps.Pair[];
  backup: KeyValuePairsProps.Pair[];
}

function MaintenanceBackupsTab({ kind, id, maintenance, backup }: MaintenanceBackupsTabProps) {
  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">Maintenance</Header>}>
        <KeyValuePairs columns={3} items={maintenance} />
      </Container>
      <PendingMaintenanceTable kind={kind} id={id} />
      <Container header={<Header variant="h2">Backup</Header>}>
        <KeyValuePairs columns={3} items={backup} />
      </Container>
      <SnapshotsTable kind={kind} id={id} />
    </SpaceBetween>
  );
}

/** The instance's "Maintenance & backups" tab, built without a capture. */
export function InstanceMaintenanceBackupsTab({ instance }: { instance: DbInstance }) {
  return (
    <MaintenanceBackupsTab
      kind="instance"
      id={instance.id}
      maintenance={[
        {
          label: 'Auto minor version upgrade',
          value: formatEnabled(instance.autoMinorVersionUpgrade),
        },
        { label: 'Maintenance window', value: formatWindow(instance.preferredMaintenanceWindow) },
        {
          label: 'Pending modifications',
          value: <PendingModifications values={instance.pendingModifiedValues} />,
        },
      ]}
      backup={[
        {
          label: 'Automated backups',
          value: formatBackupRetention(instance.backupRetentionPeriod),
        },
        { label: 'Copy tags to snapshots', value: formatEnabled(instance.copyTagsToSnapshot) },
        { label: 'Backup window', value: formatWindow(instance.preferredBackupWindow) },
        { label: 'Latest restorable time', value: formatDateTime(instance.latestRestorableTime) },
      ]}
    />
  );
}

/** The cluster's "Maintenance & backups" tab, built without a capture. */
export function ClusterMaintenanceBackupsTab({ cluster }: { cluster: DbCluster }) {
  return (
    <MaintenanceBackupsTab
      kind="cluster"
      id={cluster.id}
      maintenance={[
        { label: 'Maintenance window', value: formatWindow(cluster.preferredMaintenanceWindow) },
      ]}
      backup={[
        { label: 'Automated backups', value: formatBackupRetention(cluster.backupRetentionPeriod) },
        { label: 'Copy tags to snapshots', value: formatEnabled(cluster.copyTagsToSnapshot) },
        { label: 'Backup window', value: formatWindow(cluster.preferredBackupWindow) },
        {
          label: 'Earliest restorable time',
          value: formatDateTime(cluster.earliestRestorableTime),
        },
        { label: 'Latest restorable time', value: formatDateTime(cluster.latestRestorableTime) },
      ]}
    />
  );
}
