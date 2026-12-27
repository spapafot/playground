import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';

import { CopyableValue } from '../../../../components/CopyableValue';
import { DoubleClickGuard } from '../../../../components/DoubleClickGuard';
import { EmptyState } from '../../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../../config';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { formatDateTime } from '../../../../utils/format';
import { ResourceStateIndicator } from '../../components/ResourceStateIndicator';
import { useBucketAccessKeys, useCreateAccessKey, useDeleteAccessKey } from '../storage-queries';
import type { BucketAccessKey, CreatedBucketAccessKey } from '../storage-types';

/** Lightsail allows two access keys per bucket. */
export const MAX_ACCESS_KEYS = 2;

interface NewAccessKeyModalProps {
  accessKey: CreatedBucketAccessKey;
  onClose: () => void;
}

/** The one place the secret is shown; closing the dialog forgets it. */
function NewAccessKeyModal({ accessKey, onClose }: NewAccessKeyModalProps) {
  return (
    <Modal
      visible
      header="Access key created"
      onDismiss={onClose}
      footer={
        <Box float="right">
          <Button variant="primary" onClick={onClose}>
            Close
          </Button>
        </Box>
      }
    >
      <SpaceBetween size="m">
        <Alert type="warning">
          This is the only time the secret access key can be viewed. Copy it now and keep it
          somewhere safe; you can create a new key if it is lost.
        </Alert>
        <KeyValuePairs
          columns={1}
          items={[
            {
              label: 'Access key ID',
              value: <CopyableValue label="Access key ID" value={accessKey.accessKeyId} />,
            },
            {
              label: 'Secret access key',
              value: <CopyableValue label="Secret access key" value={accessKey.secretAccessKey} />,
            },
          ]}
        />
      </SpaceBetween>
    </Modal>
  );
}

function lastUsed(accessKey: BucketAccessKey): string {
  if (!accessKey.lastUsedAt) return EMPTY_VALUE;
  const where = [accessKey.lastUsedService, accessKey.lastUsedRegion].filter(Boolean).join(', ');
  return where
    ? `${formatDateTime(accessKey.lastUsedAt)} (${where})`
    : formatDateTime(accessKey.lastUsedAt);
}

/**
 * Access keys (built without a capture): at most two per bucket; the secret is shown once, in
 * the dialog that follows Create access key.
 */
export function AccessKeysSection({ bucketName }: { bucketName: string }) {
  const accessKeys = useBucketAccessKeys(bucketName);
  const createAccessKey = useCreateAccessKey(bucketName);
  const deleteAccessKey = useDeleteAccessKey(bucketName);
  const { notify } = useNotifications();
  const reportError = useReportError();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // Kept apart from the selection, which the refreshed list can drop before the dialog is done
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const items = accessKeys.data ?? [];
  const selected = items.find((accessKey) => accessKey.accessKeyId === selectedId);
  const isAtLimit = items.length >= MAX_ACCESS_KEYS;

  function create(): void {
    createAccessKey.mutate(undefined, {
      onError: (error) => reportError(error, 'Failed to create an access key'),
    });
  }

  function closeNewKey(): void {
    // reset() drops the answer, so the secret does not stay in memory after the dialog
    createAccessKey.reset();
  }

  function confirmDelete(): void {
    if (deletingId === null) return;
    deleteAccessKey.mutate(deletingId, {
      onSuccess: () => {
        notify({ type: 'success', content: `Deleted the access key ${deletingId}.` });
        setSelectedId(null);
        setDeletingId(null);
      },
      onError: (error) => {
        reportError(error, `Failed to delete the access key ${deletingId}`);
        setDeletingId(null);
      },
    });
  }

  return (
    <>
      <Table<BucketAccessKey>
        items={items}
        loading={accessKeys.isPending}
        loadingText="Loading access keys"
        trackBy="accessKeyId"
        selectionType="single"
        selectedItems={selected ? [selected] : []}
        onSelectionChange={({ detail }) =>
          setSelectedId(detail.selectedItems[0]?.accessKeyId ?? null)
        }
        variant="container"
        ariaLabels={{
          selectionGroupLabel: 'Access key selection',
          itemSelectionLabel: (_selection, accessKey) => `Select ${accessKey.accessKeyId}`,
          tableLabel: 'Access keys',
        }}
        header={
          <Header
            variant="h2"
            counter={accessKeys.data ? `(${items.length})` : undefined}
            description="Access keys let software outside Lightsail read and write the bucket. A bucket can have up to two keys."
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  disabled={!selected}
                  onClick={() => setDeletingId(selected?.accessKeyId ?? null)}
                >
                  Delete
                </Button>
                <DoubleClickGuard>
                  <Button
                    variant="primary"
                    disabled={isAtLimit || accessKeys.isPending}
                    disabledReason={
                      isAtLimit ? 'A bucket can have at most two access keys.' : undefined
                    }
                    loading={createAccessKey.isPending}
                    onClick={create}
                  >
                    Create access key
                  </Button>
                </DoubleClickGuard>
              </SpaceBetween>
            }
          >
            Access keys
          </Header>
        }
        columnDefinitions={[
          {
            id: 'accessKeyId',
            header: 'Access key ID',
            isRowHeader: true,
            cell: (accessKey) => accessKey.accessKeyId,
          },
          {
            id: 'status',
            header: 'Status',
            cell: (accessKey) => <ResourceStateIndicator state={accessKey.status} />,
          },
          {
            id: 'createdAt',
            header: 'Created',
            cell: (accessKey) => formatDateTime(accessKey.createdAt),
          },
          { id: 'lastUsed', header: 'Last used', cell: lastUsed },
        ]}
        empty={
          accessKeys.error ? (
            <ResourceErrorAlert
              error={accessKeys.error}
              resourceLabel="access keys"
              onRetry={() => void accessKeys.refetch()}
            />
          ) : (
            <EmptyState
              title="No access keys"
              description="Create an access key to reach the bucket from your own software."
            />
          )
        }
      />
      {createAccessKey.data && (
        <NewAccessKeyModal accessKey={createAccessKey.data} onClose={closeNewKey} />
      )}
      {deletingId !== null && (
        <Modal
          visible
          header={`Delete ${deletingId}?`}
          onDismiss={() => setDeletingId(null)}
          footer={
            <Box float="right">
              <SpaceBetween direction="horizontal" size="xs">
                <Button variant="link" onClick={() => setDeletingId(null)}>
                  Cancel
                </Button>
                <DoubleClickGuard>
                  <Button
                    variant="primary"
                    loading={deleteAccessKey.isPending}
                    onClick={confirmDelete}
                  >
                    Delete
                  </Button>
                </DoubleClickGuard>
              </SpaceBetween>
            </Box>
          }
        >
          Software that uses <strong>{deletingId}</strong> can no longer reach the bucket.
        </Modal>
      )}
    </>
  );
}
