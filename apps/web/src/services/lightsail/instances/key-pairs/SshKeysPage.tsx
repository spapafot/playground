import { useCollection } from '@cloudscape-design/collection-hooks';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';

import { DoubleClickGuard } from '../../../../components/DoubleClickGuard';
import { EmptyState } from '../../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { formatDateTime } from '../../../../utils/format';
import { useRegion } from '../../lightsail-queries';
import { orDash } from '../instances-format';
import { useDeleteKeyPair, useDownloadDefaultKeyPair, useKeyPairs } from '../instances-queries';
import type { KeyPairSummary } from '../instances-types';
import { defaultKeyFileName, downloadPrivateKey } from './download-private-key';
import { CreateKeyPairModal, UploadKeyPairModal } from './KeyPairModals';

type OpenModal = 'create' | 'upload' | null;

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<KeyPairSummary>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: (keyPair) => (keyPair.isDefault ? `${keyPair.name} (default)` : keyPair.name),
    sortingField: 'name',
    isRowHeader: true,
  },
  {
    id: 'fingerprint',
    header: 'Fingerprint',
    cell: (keyPair) => <Box variant="code">{orDash(keyPair.fingerprint)}</Box>,
  },
  {
    id: 'createdAt',
    header: 'Created',
    cell: (keyPair) => formatDateTime(keyPair.createdAt),
    sortingField: 'createdAt',
  },
];

/**
 * SSH keys (built without a capture; the console's "Manage SSH keys" page): the account's key
 * pairs with Create, Upload, "Download default key" and Delete.
 */
export function SshKeysPage() {
  const keyPairs = useKeyPairs();
  const region = useRegion();
  const deleteKeyPair = useDeleteKeyPair();
  const downloadDefault = useDownloadDefaultKeyPair();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const [openModal, setOpenModal] = useState<OpenModal>(null);
  // Kept apart from the selection, which the refreshed list can drop before the dialog is done
  const [deletingName, setDeletingName] = useState<string | null>(null);

  const { items, collectionProps } = useCollection(keyPairs.data ?? [], {
    sorting: { defaultState: { sortingColumn: { sortingField: 'name' } } },
    selection: { trackBy: 'name' },
  });
  const selected = collectionProps.selectedItems?.[0];

  function downloadDefaultKey(): void {
    downloadDefault.mutate(undefined, {
      onSuccess: ({ privateKey }) => {
        const fileName = defaultKeyFileName(region.data?.name ?? 'us-east-1');
        downloadPrivateKey(fileName, privateKey);
        notify({ type: 'success', content: `Downloaded the default key as ${fileName}.` });
      },
      onError: (error) => reportError(error, 'Failed to download the default key'),
    });
  }

  function confirmDelete(): void {
    if (deletingName === null) return;
    deleteKeyPair.mutate(deletingName, {
      onSuccess: () => {
        notify({ type: 'success', content: `Deleted the key pair ${deletingName}.` });
        setDeletingName(null);
      },
      onError: (error) => {
        reportError(error, `Failed to delete ${deletingName}`);
        setDeletingName(null);
      },
    });
  }

  return (
    <SpaceBetween size="m">
      {keyPairs.error && (
        <ResourceErrorAlert
          error={keyPairs.error}
          resourceLabel="SSH keys"
          onRetry={() => void keyPairs.refetch()}
        />
      )}
      <Table
        {...collectionProps}
        items={items}
        columnDefinitions={COLUMN_DEFINITIONS}
        variant="full-page"
        selectionType="single"
        trackBy="name"
        loading={keyPairs.isPending}
        loadingText="Loading SSH keys"
        ariaLabels={{
          selectionGroupLabel: 'SSH key selection',
          itemSelectionLabel: (_selection, keyPair) => `Select ${keyPair.name}`,
          tableLabel: 'SSH keys',
        }}
        header={
          <Header
            variant="awsui-h1-sticky"
            counter={keyPairs.data ? `(${keyPairs.data.length})` : undefined}
            description="Key pairs let you connect to your instances with your own SSH client. Lightsail keeps only the public key."
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh SSH keys"
                  loading={keyPairs.isFetching && !keyPairs.isPending}
                  onClick={() => void keyPairs.refetch()}
                />
                <Button
                  disabled={!selected}
                  onClick={() => setDeletingName(selected?.name ?? null)}
                >
                  Delete
                </Button>
                <DoubleClickGuard>
                  <Button loading={downloadDefault.isPending} onClick={downloadDefaultKey}>
                    Download default key
                  </Button>
                </DoubleClickGuard>
                <Button onClick={() => setOpenModal('upload')}>Upload key</Button>
                <Button variant="primary" onClick={() => setOpenModal('create')}>
                  Create key
                </Button>
              </SpaceBetween>
            }
          >
            SSH keys
          </Header>
        }
        empty={
          <EmptyState
            title="No SSH keys"
            description="Create or upload a key pair to connect to your instances."
            action={<Button onClick={() => setOpenModal('create')}>Create key</Button>}
          />
        }
      />
      {openModal === 'create' && <CreateKeyPairModal onDismiss={() => setOpenModal(null)} />}
      {openModal === 'upload' && <UploadKeyPairModal onDismiss={() => setOpenModal(null)} />}
      {deletingName !== null && (
        <Modal
          visible
          header={`Delete ${deletingName}?`}
          onDismiss={() => setDeletingName(null)}
          footer={
            <Box float="right">
              <SpaceBetween direction="horizontal" size="xs">
                <Button variant="link" onClick={() => setDeletingName(null)}>
                  Cancel
                </Button>
                <DoubleClickGuard>
                  <Button
                    variant="primary"
                    loading={deleteKeyPair.isPending}
                    onClick={confirmDelete}
                  >
                    Delete
                  </Button>
                </DoubleClickGuard>
              </SpaceBetween>
            </Box>
          }
        >
          Deleting <strong>{deletingName}</strong> removes its public key from Lightsail. Instances
          created with it keep it, so you can still connect to them with the private key.
        </Modal>
      )}
    </SpaceBetween>
  );
}
