import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator, {
  type StatusIndicatorProps,
} from '@cloudscape-design/components/status-indicator';
import Table from '@cloudscape-design/components/table';
import { useEffect, useState } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { EMPTY_VALUE } from '../../../config';
import { SingleRegionAlert } from '../components/ReplicaRegionsEditor';
import { regionName } from '../replica-regions';
import { formatEncryptionKey, formatReplicaStatus } from '../secretsmanager-format';
import { useEncryptionKeys } from '../secretsmanager-queries';
import type { ReplicaStatus, SecretDetail, SecretReplica } from '../secretsmanager-types';
import { AddReplicasModal, RemoveReplicasModal } from './ReplicaModals';
import type { SecretRestrictions } from './secret-restrictions';

// The emulator moves a new replica from InProgress to InSync after about a second
const REPLICATION_POLL_MS = 1500;
const MAX_REPLICATION_POLLS = 5;

const STATUS_TYPES: Readonly<Record<ReplicaStatus, StatusIndicatorProps.Type>> = {
  InSync: 'success',
  InProgress: 'in-progress',
  Failed: 'error',
};

/** Refreshes the secret a few times while a replica is still being created. */
function useRefreshWhileReplicating(replicas: readonly SecretReplica[], refresh: () => void) {
  const isReplicating = replicas.some((replica) => replica.status === 'InProgress');

  useEffect(() => {
    if (!isReplicating) return undefined;
    let polls = 0;
    const timer = setInterval(() => {
      polls += 1;
      refresh();
      if (polls >= MAX_REPLICATION_POLLS) clearInterval(timer);
    }, REPLICATION_POLL_MS);
    return () => clearInterval(timer);
  }, [isReplicating, refresh]);
}

interface ReplicationTabProps {
  secret: SecretDetail;
  restrictions: SecretRestrictions;
  /** Must keep its identity between renders: the replication poll restarts when it changes. */
  onRefresh: () => void;
}

export function ReplicationTab({ secret, restrictions, onRefresh }: ReplicationTabProps) {
  const keys = useEncryptionKeys();
  const [selectedRegions, setSelectedRegions] = useState<string[]>([]);
  const [openModal, setOpenModal] = useState<'add' | 'remove' | null>(null);
  const { replicas } = secret;
  // The emulator replicates a managed secret too (probed), so only a pending deletion blocks it
  const reason = restrictions.deletionReason;
  useRefreshWhileReplicating(replicas, onRefresh);
  // Replicas removed elsewhere drop out of the selection
  const selectedItems = replicas.filter((replica) => selectedRegions.includes(replica.region));
  const removeReason = reason ?? (selectedItems.length === 0 ? 'Select a replica.' : undefined);

  return (
    <SpaceBetween size="l">
      <SingleRegionAlert />
      <Table
        items={replicas}
        trackBy="region"
        selectionType="multi"
        selectedItems={selectedItems}
        onSelectionChange={({ detail }) =>
          setSelectedRegions(detail.selectedItems.map((replica) => replica.region))
        }
        ariaLabels={{
          selectionGroupLabel: 'Replica selection',
          allItemsSelectionLabel: () => 'Select all replicas',
          itemSelectionLabel: (_selection, replica) => `Select ${regionName(replica.region)}`,
        }}
        header={
          <Header
            counter={`(${replicas.length})`}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button iconName="refresh" ariaLabel="Refresh replicas" onClick={onRefresh} />
                <Button
                  disabled={removeReason !== undefined}
                  disabledReason={removeReason}
                  onClick={() => setOpenModal('remove')}
                >
                  Remove replicas
                </Button>
                <Button
                  disabled={reason !== undefined}
                  disabledReason={reason}
                  onClick={() => setOpenModal('add')}
                >
                  Add Region
                </Button>
              </SpaceBetween>
            }
          >
            Replicate secret
          </Header>
        }
        columnDefinitions={[
          {
            id: 'region',
            header: 'Region',
            cell: (replica) => regionName(replica.region),
            isRowHeader: true,
          },
          {
            id: 'status',
            header: 'Replication status',
            cell: (replica) =>
              replica.status ? (
                <StatusIndicator type={STATUS_TYPES[replica.status]}>
                  {formatReplicaStatus(replica.status)}
                </StatusIndicator>
              ) : (
                EMPTY_VALUE
              ),
          },
          {
            id: 'statusMessage',
            header: 'Status message',
            cell: (replica) => replica.statusMessage || EMPTY_VALUE,
          },
          {
            id: 'kmsKeyId',
            header: 'Encryption key',
            cell: (replica) => formatEncryptionKey(replica.kmsKeyId, keys.data),
          },
        ]}
        empty={
          <EmptyState
            title="No replicas"
            description="This secret is not replicated to other Regions."
          />
        }
      />
      {openModal === 'add' && (
        <AddReplicasModal
          secretName={secret.name}
          existingRegions={replicas.map((replica) => replica.region)}
          onDismiss={() => setOpenModal(null)}
        />
      )}
      {openModal === 'remove' && (
        <RemoveReplicasModal
          secretName={secret.name}
          regions={selectedItems.map((replica) => replica.region)}
          onDismiss={() => setOpenModal(null)}
          onRemoved={() => {
            setSelectedRegions([]);
            setOpenModal(null);
          }}
        />
      )}
    </SpaceBetween>
  );
}
