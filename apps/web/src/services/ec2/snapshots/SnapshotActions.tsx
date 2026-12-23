import Box from '@cloudscape-design/components/box';
import ButtonDropdown, {
  type ButtonDropdownProps,
} from '@cloudscape-design/components/button-dropdown';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import type { ApiError } from '../../../api/client';
import { TypedConfirmationModal } from '../../../components/TypedConfirmationModal';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { ManageTagsModal } from '../components/ManageTagsModal';
import { resourceTitle } from '../volumes/volume-format';
import { createVolumePath } from '../volumes/volumes-routes';
import { isTiering, useDeleteSnapshot } from './snapshots-queries';
import {
  ArchiveSnapshotModal,
  FastSnapshotRestoreModal,
  RestoreSnapshotModal,
  SnapshotLockModal,
} from './SnapshotSettingsModals';
import {
  copySnapshotPath,
  createImageFromSnapshotPath,
  createSnapshotPath,
  snapshotPermissionsPath,
} from './snapshots-routes';
import type { SnapshotSummary } from './snapshots-types';

const ARCHIVE_TIER = 'archive';
const NOT_OWNED_REASON = 'Only snapshots that you own can be changed.';

interface DeleteSnapshotsModalProps {
  snapshots: readonly SnapshotSummary[];
  onDismiss: () => void;
  onDeleted?: () => void;
}

/** Deletes the snapshots one by one; a failure gets its own red flash and the rest go ahead. */
export function DeleteSnapshotsModal({
  snapshots,
  onDismiss,
  onDeleted,
}: DeleteSnapshotsModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteSnapshot = useDeleteSnapshot();
  const plural = snapshots.length > 1;

  async function confirm(): Promise<void> {
    const deleted: string[] = [];
    for (const snapshot of snapshots) {
      try {
        await deleteSnapshot.mutateAsync(snapshot.snapshotId);
        deleted.push(snapshot.snapshotId);
      } catch (error) {
        reportError(error as ApiError, `Failed to delete snapshot ${snapshot.snapshotId}`);
      }
    }
    if (deleted.length > 0) {
      notify({
        type: 'success',
        content:
          deleted.length === 1
            ? `Successfully deleted snapshot ${deleted[0]}.`
            : `Successfully deleted ${deleted.length} snapshots.`,
      });
      onDeleted?.();
    }
    onDismiss();
  }

  return (
    <TypedConfirmationModal
      visible
      title={plural ? 'Delete snapshots' : 'Delete snapshot'}
      confirmationText="delete"
      fieldLabel="To confirm deletion, type delete in the field."
      confirmLabel="Delete"
      loading={deleteSnapshot.isPending}
      onConfirm={() => void confirm()}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="xs">
        <Box variant="p">
          {plural
            ? 'Are you sure that you want to delete the following snapshots?'
            : 'Are you sure that you want to delete the following snapshot?'}
        </Box>
        <ul>
          {snapshots.map((snapshot) => (
            <li key={snapshot.snapshotId}>{resourceTitle(snapshot.snapshotId, snapshot.name)}</li>
          ))}
        </ul>
      </SpaceBetween>
    </TypedConfirmationModal>
  );
}

type SettingAction = 'tags' | 'fast-restore' | 'lock' | 'archive' | 'restore';

/** An open modal keeps the snapshots it was opened for: a delete takes their rows away. */
type OpenModal =
  | { action: 'delete'; snapshots: readonly SnapshotSummary[] }
  | { action: SettingAction; snapshot: SnapshotSummary }
  | null;

interface SnapshotActionsProps {
  snapshots: readonly SnapshotSummary[];
  /** False for Amazon's snapshots (Public snapshots), which cannot be deleted or tagged. */
  owned: boolean;
  onDeleted?: () => void;
}

/** The console's Snapshots Actions menu, keeping only what the emulator supports. */
export function SnapshotActions({ snapshots, owned, onDeleted }: SnapshotActionsProps) {
  const navigate = useNavigate();
  const [openModal, setOpenModal] = useState<OpenModal>(null);
  const single = snapshots.length === 1 ? snapshots[0] : undefined;
  const ownedReason = owned ? undefined : NOT_OWNED_REASON;
  const isCompleted = single?.state === 'completed';
  const isArchived = single?.storageTier === ARCHIVE_TIER;
  const isMoving = single !== undefined && isTiering(single);
  // The tier reads standard for as long as a temporary restore lasts
  const isTemporarilyRestored = single?.tiering?.restoreExpiryTime != null;
  /** Everything but Copy and the create actions needs one completed snapshot of the account. */
  const ownAction = (id: string, text: string, disabled = !isCompleted) => ({
    id,
    text,
    disabled: disabled || !owned,
    disabledReason: single ? ownedReason : undefined,
  });

  const items: ButtonDropdownProps.ItemOrGroup[] = [
    { id: 'create', text: 'Create snapshot' },
    ownAction(
      'create-volume',
      'Create volume from snapshot',
      !isCompleted || (isArchived && !isTemporarilyRestored),
    ),
    ownAction('create-image', 'Create image from snapshot', !isCompleted || isArchived),
    { id: 'copy', text: 'Copy snapshot', disabled: !isCompleted },
    {
      id: 'delete',
      text: 'Delete snapshot',
      disabled: snapshots.length === 0 || !owned,
      disabledReason: snapshots.length > 0 ? ownedReason : undefined,
    },
    ownAction('tags', 'Manage tags', !single),
    {
      id: 'snapshot-settings',
      text: 'Snapshot settings',
      items: [
        ownAction('permissions', 'Modify permissions'),
        ownAction('fast-restore', 'Manage fast snapshot restore', !isCompleted || isArchived),
        ownAction('lock', 'Manage snapshot lock'),
      ],
    },
    {
      id: 'archiving',
      text: 'Archiving',
      items: [
        ownAction('archive', 'Archive snapshot', !isCompleted || isArchived || isMoving),
        ownAction(
          'restore',
          isTemporarilyRestored ? 'Change restore period' : 'Restore snapshot from archive',
          !(isArchived || isTemporarilyRestored) || isMoving,
        ),
      ],
    },
  ];

  function onItemClick(id: string): void {
    if (id === 'create') navigate(createSnapshotPath());
    if (id === 'delete') setOpenModal({ action: 'delete', snapshots });
    if (!single) return;
    switch (id) {
      case 'copy':
        navigate(copySnapshotPath(single.snapshotId));
        break;
      case 'create-volume':
        navigate(createVolumePath({ snapshotId: single.snapshotId }));
        break;
      case 'create-image':
        navigate(createImageFromSnapshotPath(single.snapshotId));
        break;
      case 'permissions':
        navigate(snapshotPermissionsPath(single.snapshotId));
        break;
      case 'tags':
      case 'fast-restore':
      case 'lock':
      case 'archive':
      case 'restore':
        setOpenModal({ action: id, snapshot: single });
        break;
    }
  }

  return (
    <>
      <ButtonDropdown items={items} onItemClick={({ detail }) => onItemClick(detail.id)}>
        Actions
      </ButtonDropdown>
      {openModal?.action === 'delete' && (
        <DeleteSnapshotsModal
          snapshots={openModal.snapshots}
          onDeleted={onDeleted}
          onDismiss={() => setOpenModal(null)}
        />
      )}
      {openModal?.action === 'tags' && (
        <ManageTagsModal
          resourceId={openModal.snapshot.snapshotId}
          tags={openModal.snapshot.tags}
          invalidates={['snapshots']}
          onDismiss={() => setOpenModal(null)}
        />
      )}
      {openModal?.action === 'fast-restore' && (
        <FastSnapshotRestoreModal
          snapshot={openModal.snapshot}
          onDismiss={() => setOpenModal(null)}
        />
      )}
      {openModal?.action === 'lock' && (
        <SnapshotLockModal snapshot={openModal.snapshot} onDismiss={() => setOpenModal(null)} />
      )}
      {openModal?.action === 'archive' && (
        <ArchiveSnapshotModal snapshot={openModal.snapshot} onDismiss={() => setOpenModal(null)} />
      )}
      {openModal?.action === 'restore' && (
        <RestoreSnapshotModal snapshot={openModal.snapshot} onDismiss={() => setOpenModal(null)} />
      )}
    </>
  );
}
