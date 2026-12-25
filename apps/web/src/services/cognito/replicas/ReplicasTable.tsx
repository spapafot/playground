import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator, {
  type StatusIndicatorProps,
} from '@cloudscape-design/components/status-indicator';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';

import { CopyableValue } from '../../../components/CopyableValue';
import { InfoLink } from '../../../components/InfoLink';
import { EMPTY_VALUE } from '../../../config';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { regionName as nameOfRegion } from '../../secretsmanager/replica-regions';
import { DeleteConfirmationModal } from '../components/DeleteConfirmationModal';
import { useDeleteReplica, useSetReplicaStatus } from './replicas-queries';
import type { ReplicaStatus, SettableReplicaStatus, UserPoolReplica } from './replicas-types';

const STATUS_DISPLAY: Record<ReplicaStatus, { type: StatusIndicatorProps.Type; text: string }> = {
  ACTIVE: { type: 'success', text: 'Active' },
  INACTIVE: { type: 'stopped', text: 'Inactive' },
  CREATING: { type: 'in-progress', text: 'Creating' },
  DELETING: { type: 'in-progress', text: 'Deleting' },
};
const ROLE_NAMES = { PRIMARY: 'Primary', SECONDARY: 'Secondary' } as const;

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<UserPoolReplica>[] = [
  {
    id: 'region',
    header: 'Region',
    cell: ({ regionName }) => `${nameOfRegion(regionName)} ${regionName}`,
    isRowHeader: true,
  },
  {
    id: 'role',
    header: 'Role',
    cell: ({ role }) => (role ? ROLE_NAMES[role] : EMPTY_VALUE),
  },
  {
    id: 'status',
    header: 'Status',
    cell: ({ status }) =>
      status ? (
        <StatusIndicator type={STATUS_DISPLAY[status].type}>
          {STATUS_DISPLAY[status].text}
        </StatusIndicator>
      ) : (
        EMPTY_VALUE
      ),
  },
  {
    id: 'arn',
    header: 'User pool ARN',
    cell: ({ userPoolArn }) =>
      userPoolArn ? <CopyableValue label="User pool ARN" value={userPoolArn} /> : EMPTY_VALUE,
  },
];

function DeleteReplicaModal({
  poolId,
  regionName,
  onDismiss,
}: {
  poolId: string;
  regionName: string;
  onDismiss: () => void;
}) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteReplica = useDeleteReplica(poolId);
  const name = nameOfRegion(regionName);

  function confirmDelete(): void {
    deleteReplica.mutate(regionName, {
      onSuccess: () =>
        notify({ type: 'success', content: `Deleting the replica user pool in ${name}.` }),
      onError: (error) => reportError(error, 'Failed to delete replica user pool'),
      onSettled: onDismiss,
    });
  }

  return (
    <DeleteConfirmationModal
      title="Delete replica user pool?"
      loading={deleteReplica.isPending}
      onConfirm={confirmDelete}
      onDismiss={onDismiss}
    >
      Delete the replica user pool in <b>{name}</b>? Users can no longer sign in there. The primary
      user pool stays.
    </DeleteConfirmationModal>
  );
}

/** Built without a capture: the saved page belongs to a pool without replicas. */
export function ReplicasTable({
  poolId,
  replicas,
  isRefreshing,
  onRefresh,
}: {
  poolId: string;
  replicas: UserPoolReplica[];
  isRefreshing: boolean;
  onRefresh: () => void;
}) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const setStatus = useSetReplicaStatus(poolId);
  const [selectedRegion, setSelectedRegion] = useState<string | null>(null);
  // Kept apart from the selection, which the refreshed list can drop before the dialog is done
  const [deletingRegion, setDeletingRegion] = useState<string | null>(null);
  const selected = replicas.find(({ regionName }) => regionName === selectedRegion);

  function changeStatus(status: SettableReplicaStatus): void {
    if (!selected) return;
    const { regionName } = selected;
    const isActivating = status === 'ACTIVE';
    setStatus.mutate(
      { regionName, status },
      {
        onSuccess: () =>
          notify({
            type: 'success',
            content: `Replica user pool in ${nameOfRegion(regionName)} ${
              isActivating ? 'activated' : 'deactivated'
            }.`,
          }),
        onError: (error) =>
          reportError(
            error,
            `Failed to ${isActivating ? 'activate' : 'deactivate'} replica user pool`,
          ),
      },
    );
  }

  return (
    <>
      <Table
        items={replicas}
        columnDefinitions={COLUMN_DEFINITIONS}
        variant="container"
        selectionType="single"
        trackBy="regionName"
        selectedItems={selected ? [selected] : []}
        // Cognito changes only secondary replicas
        isItemDisabled={({ role }) => role === 'PRIMARY'}
        onSelectionChange={({ detail }) =>
          setSelectedRegion(detail.selectedItems[0]?.regionName ?? null)
        }
        ariaLabels={{
          selectionGroupLabel: 'Replica selection',
          itemSelectionLabel: (_selection, { regionName }) => `Select ${regionName}`,
          tableLabel: 'Replicas',
        }}
        header={
          <Header
            variant="h2"
            counter={`(${replicas.length})`}
            info={<InfoLink topic="Replicas" />}
            description="Users can sign in to an active replica. Deactivate a replica before you delete it."
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh replicas table"
                  loading={isRefreshing}
                  onClick={onRefresh}
                />
                <Button
                  disabled={selected?.status !== 'INACTIVE'}
                  onClick={() => changeStatus('ACTIVE')}
                >
                  Activate
                </Button>
                <Button
                  disabled={selected?.status !== 'ACTIVE'}
                  onClick={() => changeStatus('INACTIVE')}
                >
                  Deactivate
                </Button>
                <Button
                  disabled={selected?.status !== 'INACTIVE'}
                  onClick={() => setDeletingRegion(selectedRegion)}
                >
                  Delete
                </Button>
              </SpaceBetween>
            }
          >
            Replicas
          </Header>
        }
      />
      {deletingRegion !== null && (
        <DeleteReplicaModal
          poolId={poolId}
          regionName={deletingRegion}
          onDismiss={() => setDeletingRegion(null)}
        />
      )}
    </>
  );
}
