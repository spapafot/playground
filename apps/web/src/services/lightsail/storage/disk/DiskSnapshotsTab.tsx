import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { DoubleClickGuard } from '../../../../components/DoubleClickGuard';
import { EmptyState } from '../../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../../config';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { formatDateTime } from '../../../../utils/format';
import { AutomaticSnapshots } from '../../auto-snapshots/AutomaticSnapshots';
import { ResourceStateIndicator } from '../../components/ResourceStateIndicator';
import { lightsailPaths } from '../../lightsail-paths';
import type { DiskSummary } from '../../lightsail-types';
import { defaultSnapshotName, formatDiskSize, resourceNameError } from '../storage-format';
import { useCreateDiskSnapshot, useDeleteDiskSnapshot, useDiskSnapshots } from '../storage-queries';
import type { DiskSnapshotSummary } from '../storage-types';

interface CreateSnapshotModalProps {
  diskName: string;
  onDismiss: () => void;
}

function CreateSnapshotModal({ diskName, onDismiss }: CreateSnapshotModalProps) {
  const [snapshotName, setSnapshotName] = useState(() => defaultSnapshotName(diskName));
  const [isSubmitted, setSubmitted] = useState(false);
  const createSnapshot = useCreateDiskSnapshot();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const nameError = resourceNameError(snapshotName.trim(), 'snapshot');

  function confirm(): void {
    setSubmitted(true);
    if (nameError) return;
    createSnapshot.mutate(
      { diskName, snapshotName: snapshotName.trim() },
      {
        onSuccess: (snapshot) => {
          notify({ type: 'success', content: `Creating the snapshot ${snapshot.name}.` });
          onDismiss();
        },
        onError: (error) => reportError(error, `Failed to create a snapshot of ${diskName}`),
      },
    );
  }

  return (
    <Modal
      visible
      header="Create snapshot"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <DoubleClickGuard>
              <Button variant="primary" loading={createSnapshot.isPending} onClick={confirm}>
                Create
              </Button>
            </DoubleClickGuard>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="m">
        <Box variant="p">
          A snapshot is a backup of the disk. You can create new disks from it, in any zone of the
          Region and at least as large as the disk.
        </Box>
        <FormField
          label="Snapshot name"
          constraintText="Letters, numbers, underscores and hyphens."
          errorText={isSubmitted ? nameError : null}
        >
          <Input value={snapshotName} onChange={({ detail }) => setSnapshotName(detail.value)} />
        </FormField>
      </SpaceBetween>
    </Modal>
  );
}

/** This disk's snapshots with Create snapshot, Create new disk (from a completed one) and Delete. */
function ManualSnapshots({ diskName }: { diskName: string }) {
  const snapshots = useDiskSnapshots();
  const deleteSnapshot = useDeleteDiskSnapshot();
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const [selectedName, setSelectedName] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  // Kept apart from the selection, which the refreshed list can drop before the dialog is done
  const [deletingName, setDeletingName] = useState<string | null>(null);
  const items = (snapshots.data ?? []).filter((snapshot) => snapshot.fromDiskName === diskName);
  const selected = items.find((snapshot) => snapshot.name === selectedName);

  function confirmDelete(): void {
    if (deletingName === null) return;
    deleteSnapshot.mutate(deletingName, {
      onSuccess: () => {
        notify({ type: 'success', content: `Deleted the snapshot ${deletingName}.` });
        setSelectedName(null);
        setDeletingName(null);
      },
      onError: (error) => {
        reportError(error, `Failed to delete ${deletingName}`);
        setDeletingName(null);
      },
    });
  }

  return (
    <>
      <Table<DiskSnapshotSummary>
        items={items}
        loading={snapshots.isPending}
        loadingText="Loading snapshots"
        trackBy="name"
        selectionType="single"
        selectedItems={selected ? [selected] : []}
        onSelectionChange={({ detail }) => setSelectedName(detail.selectedItems[0]?.name ?? null)}
        ariaLabels={{
          selectionGroupLabel: 'Snapshot selection',
          itemSelectionLabel: (_selection, snapshot) => `Select ${snapshot.name}`,
          tableLabel: 'Disk snapshots',
        }}
        header={
          <Header
            variant="h2"
            counter={`(${items.length})`}
            description="Snapshots you create of this disk. Create new disks from a completed snapshot."
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  disabled={!selected}
                  onClick={() => setDeletingName(selected?.name ?? null)}
                >
                  Delete
                </Button>
                <Button
                  disabled={selected?.state !== 'completed'}
                  onClick={() => selected && navigate(lightsailPaths.createDiskFrom(selected.name))}
                >
                  Create new disk
                </Button>
                <Button variant="primary" onClick={() => setIsCreating(true)}>
                  Create snapshot
                </Button>
              </SpaceBetween>
            }
          >
            Manual snapshots
          </Header>
        }
        columnDefinitions={[
          { id: 'name', header: 'Name', cell: (snapshot) => snapshot.name, isRowHeader: true },
          {
            id: 'createdAt',
            header: 'Created',
            cell: (snapshot) => formatDateTime(snapshot.createdAt),
          },
          {
            id: 'size',
            header: 'Size',
            cell: (snapshot) =>
              snapshot.sizeInGb === null ? EMPTY_VALUE : formatDiskSize(snapshot.sizeInGb),
          },
          {
            id: 'state',
            header: 'State',
            cell: (snapshot) => <ResourceStateIndicator state={snapshot.state} />,
          },
          {
            id: 'progress',
            header: 'Progress',
            cell: (snapshot) => snapshot.progress ?? EMPTY_VALUE,
          },
        ]}
        empty={
          snapshots.error ? (
            <ResourceErrorAlert
              error={snapshots.error}
              resourceLabel="snapshots"
              onRetry={() => void snapshots.refetch()}
            />
          ) : (
            <EmptyState
              title="No snapshots"
              description="You have not created a snapshot of this disk."
              action={<Button onClick={() => setIsCreating(true)}>Create snapshot</Button>}
            />
          )
        }
      />
      {isCreating && (
        <CreateSnapshotModal diskName={diskName} onDismiss={() => setIsCreating(false)} />
      )}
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
                    loading={deleteSnapshot.isPending}
                    onClick={confirmDelete}
                  >
                    Delete
                  </Button>
                </DoubleClickGuard>
              </SpaceBetween>
            </Box>
          }
        >
          Deleting <strong>{deletingName}</strong> is permanent. Disks created from it are kept.
        </Modal>
      )}
    </>
  );
}

/**
 * Snapshots (built without a capture): automatic and manual snapshots, laid out like those of an
 * instance. AWS has automatic snapshots of disks in its API only, not in its console.
 */
export function DiskSnapshotsTab({ disk }: { disk: DiskSummary }) {
  return (
    <SpaceBetween size="l">
      <AutomaticSnapshots
        source={{ collection: 'disks', name: disk.name }}
        addOns={disk.addOns}
        description="Automatic snapshots run on a daily schedule to create a backup of your disk."
      />
      <ManualSnapshots diskName={disk.name} />
    </SpaceBetween>
  );
}
