import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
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
import {
  formatEncryptionKey,
  formatReplicaStatus,
  formatUtcDate,
  replicaArn,
} from '../secretsmanager-format';
import { useEncryptionKeys } from '../secretsmanager-queries';
import type { ReplicaStatus, SecretDetail, SecretReplica } from '../secretsmanager-types';
import { AddReplicasModal, RemoveReplicasModal } from './ReplicaModals';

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

function ReplicaStatusCell({ status, statusMessage }: SecretReplica) {
  if (!status) return <>{EMPTY_VALUE}</>;
  return (
    <>
      <StatusIndicator type={STATUS_TYPES[status]}>{formatReplicaStatus(status)}</StatusIndicator>
      {status === 'Failed' && statusMessage && (
        <Box variant="small" color="text-body-secondary" display="block">
          {statusMessage}
        </Box>
      )}
    </>
  );
}

interface ReplicationTabProps {
  secret: SecretDetail;
  /** Must keep its identity between renders: the replication poll restarts when it changes. */
  onRefresh: () => void;
}

export function ReplicationTab({ secret, onRefresh }: ReplicationTabProps) {
  const keys = useEncryptionKeys();
  const [selectedRegions, setSelectedRegions] = useState<string[]>([]);
  const [openModal, setOpenModal] = useState<'add' | 'remove' | null>(null);
  const { replicas } = secret;
  useRefreshWhileReplicating(replicas, onRefresh);
  // Replicas removed elsewhere drop out of the selection
  const selectedItems = replicas.filter((replica) => selectedRegions.includes(replica.region));
  const removeReason = selectedItems.length === 0 ? 'Select a replica.' : undefined;

  return (
    <SpaceBetween size="l">
      <SingleRegionAlert />
      <Container
        header={
          <Header
            variant="h2"
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button iconName="refresh" ariaLabel="Refresh replicas" onClick={onRefresh} />
                {replicas.length > 0 && (
                  <Button
                    disabled={removeReason !== undefined}
                    disabledReason={removeReason}
                    onClick={() => setOpenModal('remove')}
                  >
                    Remove replicas
                  </Button>
                )}
                <Button onClick={() => setOpenModal('add')}>
                  Replicate secret to other Regions
                </Button>
              </SpaceBetween>
            }
          >
            Replicate secret
          </Header>
        }
      >
        <SpaceBetween size="l">
          <KeyValuePairs
            items={[
              {
                label: 'Replication status',
                value:
                  replicas.length > 0 ? (
                    <StatusIndicator type="success">Enabled</StatusIndicator>
                  ) : (
                    <StatusIndicator type="stopped">Disabled</StatusIndicator>
                  ),
              },
            ]}
          />
          <Table
            variant="embedded"
            items={replicas}
            trackBy="region"
            selectionType="multi"
            selectedItems={selectedItems}
            onSelectionChange={({ detail }) =>
              setSelectedRegions(detail.selectedItems.map((replica) => replica.region))
            }
            ariaLabels={{
              tableLabel: 'Replicated Secrets Table',
              selectionGroupLabel: 'Replica selection',
              allItemsSelectionLabel: () => 'Select all replicas',
              itemSelectionLabel: (_selection, replica) => `Select ${regionName(replica.region)}`,
            }}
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
                cell: (replica) => <ReplicaStatusCell {...replica} />,
              },
              {
                id: 'arn',
                header: 'Secret ARN',
                cell: (replica) => replicaArn(secret.arn, replica.region),
              },
              {
                id: 'kmsKeyId',
                header: 'Encryption key',
                cell: (replica) => formatEncryptionKey(replica.kmsKeyId, keys.data),
              },
              {
                id: 'lastAccessedDate',
                header: 'Last accessed date (UTC)',
                cell: (replica) => formatUtcDate(replica.lastAccessedDate),
              },
            ]}
            empty={
              <EmptyState
                title="No replicas"
                description="This secret is not replicated to other Regions."
              />
            }
          />
        </SpaceBetween>
      </Container>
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
