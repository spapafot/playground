import Box from '@cloudscape-design/components/box';
import ButtonDropdown, {
  type ButtonDropdownProps,
} from '@cloudscape-design/components/button-dropdown';
import Checkbox from '@cloudscape-design/components/checkbox';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { dialogFailure } from '../../../components/dialog-failure';
import { DialogError } from '../../../components/DialogError';
import { useFollowLink } from '../../../components/RouterLink';
import { TypedConfirmationModal } from '../../../components/TypedConfirmationModal';
import { useNotifications } from '../../../shell/notifications';
import { ManageTagsModal } from '../components/ManageTagsModal';
import { ec2Paths } from '../ec2-paths';
import { resourceTitle } from '../volumes/volume-format';
import { isDisabledImage, isOwnImage } from './ami-rules';
import { isImagePending, useDeregisterImage } from './images-queries';
import type { DeletedSnapshotResult, ImageSummary } from './images-types';
import { ManageDeprecationModal } from './ManageDeprecationModal';
import { SetAmiEnabledModal } from './SetAmiEnabledModal';

const NOT_OWNED_REASON = 'Only AMIs that you own can be changed.';
const PENDING_REASON = 'This action is available when the AMI is available.';
const SHARE_DISABLED_REASON = "A disabled AMI can't be shared. Enable it first.";
const ALREADY_DISABLED_REASON = 'The AMI is disabled.';
const NOT_DISABLED_REASON = 'This action is available when the AMI is disabled.';
const SUCCESS_CODE = 'success';
/** Why a snapshot stayed, by the return code of DeregisterImage. */
const KEPT_SNAPSHOT_REASONS: Readonly<Record<string, string>> = {
  skipped: 'another AMI uses it',
  'missing-permissions': 'the permission to delete snapshots is missing',
};

function snapshotIdsOf(image: ImageSummary): string[] {
  return image.blockDevices.flatMap((device) => (device.snapshotId ? [device.snapshotId] : []));
}

function keptSnapshotMessage({ snapshotId, returnCode }: DeletedSnapshotResult): string {
  const reason = KEPT_SNAPSHOT_REASONS[returnCode] ?? `the answer was ${returnCode}`;
  return `Snapshot ${snapshotId} was not deleted because ${reason}.`;
}

function deregisteredMessage(imageId: string, results: readonly DeletedSnapshotResult[]): string {
  const deleted = results
    .filter((result) => result.returnCode === SUCCESS_CODE)
    .map((result) => result.snapshotId);
  if (deleted.length === 0) return `Successfully deregistered AMI ${imageId}.`;
  return `Successfully deregistered AMI ${imageId} and deleted ${deleted.length === 1 ? 'snapshot' : 'snapshots'} ${deleted.join(', ')}.`;
}

interface DeregisterAmiModalProps {
  image: ImageSummary;
  onDismiss: () => void;
  onDeregistered?: () => void;
}

/** Deregisters one AMI and, when chosen, deletes its snapshots in the same call. */
export function DeregisterAmiModal({ image, onDismiss, onDeregistered }: DeregisterAmiModalProps) {
  const { notify } = useNotifications();
  const deregister = useDeregisterImage();
  const [deleteSnapshots, setDeleteSnapshots] = useState(false);
  const snapshotIds = snapshotIdsOf(image);
  const failure = dialogFailure(deregister.error, `Failed to deregister AMI ${image.imageId}`);

  function confirm(): void {
    deregister.mutate(
      { imageId: image.imageId, deleteSnapshots },
      {
        onSuccess: (results) => {
          notify({ type: 'success', content: deregisteredMessage(image.imageId, results) });
          for (const result of results.filter((item) => item.returnCode !== SUCCESS_CODE)) {
            notify({ type: 'warning', content: keptSnapshotMessage(result) });
          }
          onDismiss();
          onDeregistered?.();
        },
      },
    );
  }

  return (
    <TypedConfirmationModal
      visible
      title="Deregister AMI"
      confirmationText="deregister"
      fieldLabel="To confirm deregistration, type deregister in the field."
      confirmLabel="Deregister AMI"
      loading={deregister.isPending}
      onConfirm={confirm}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="s">
        <Box variant="p">
          Are you sure that you want to deregister the following AMI? You can&apos;t launch new
          instances from a deregistered AMI.
        </Box>
        <ul>
          <li>{resourceTitle(image.imageId, image.name)}</li>
        </ul>
        {snapshotIds.length > 0 && (
          <Checkbox
            checked={deleteSnapshots}
            description={`Also deletes ${snapshotIds.join(', ')}. Otherwise the snapshots stay and keep their storage.`}
            onChange={({ detail }) => setDeleteSnapshots(detail.checked)}
          >
            Delete associated snapshots
          </Checkbox>
        )}
        {failure && <DialogError error={failure} />}
      </SpaceBetween>
    </TypedConfirmationModal>
  );
}

type AmiModalId = 'deregister' | 'deprecation' | 'disable' | 'enable' | 'manage-tags';

/** The dialog keeps its AMI, as the list drops a deregistered one before the dialog is done. */
interface OpenAmiModal {
  id: AmiModalId;
  image: ImageSummary;
}

interface AmiActionsProps {
  /** The selected AMI, or undefined when nothing is selected. */
  image: ImageSummary | undefined;
  onDeregistered?: () => void;
}

/** The console's AMIs Actions menu, with the items the emulator supports. */
export function AmiActions({ image, onDeregistered }: AmiActionsProps) {
  const followLink = useFollowLink();
  const [openModal, setOpenModal] = useState<OpenAmiModal | null>(null);
  const isOwned = image !== undefined && isOwnImage(image);
  const isPending = image !== undefined && isImagePending(image);
  const isDisabled = image !== undefined && isDisabledImage(image);
  const ownedReason = image && !isOwned ? NOT_OWNED_REASON : undefined;
  const canShare = isOwned && !isDisabled;
  const pendingReason = isPending ? PENDING_REASON : undefined;

  const items: ButtonDropdownProps.Item[] = [
    {
      id: 'edit-permissions',
      text: 'Edit AMI permissions',
      disabled: !canShare,
      disabledReason: ownedReason ?? (isDisabled ? SHARE_DISABLED_REASON : undefined),
      href: image && canShare ? ec2Paths.amiPermissions(image.imageId) : undefined,
    },
    {
      id: 'copy',
      text: 'Copy AMI',
      disabled: !image || isPending,
      disabledReason: pendingReason,
      href: image && !isPending ? ec2Paths.copyAmi(image.imageId) : undefined,
    },
    {
      id: 'deprecation',
      text: 'Manage AMI deprecation',
      disabled: !isOwned,
      disabledReason: ownedReason,
    },
    {
      id: 'disable',
      text: 'Disable AMI',
      disabled: !isOwned || isPending || isDisabled,
      disabledReason:
        ownedReason ?? pendingReason ?? (isDisabled ? ALREADY_DISABLED_REASON : undefined),
    },
    {
      id: 'enable',
      text: 'Enable AMI',
      disabled: !isOwned || !isDisabled,
      disabledReason: ownedReason ?? (image && !isDisabled ? NOT_DISABLED_REASON : undefined),
    },
    {
      id: 'deregister',
      text: 'Deregister AMI',
      disabled: !isOwned,
      disabledReason: ownedReason,
    },
    {
      id: 'manage-tags',
      text: 'Manage tags',
      disabled: !isOwned,
      disabledReason: ownedReason,
    },
  ];

  return (
    <>
      <ButtonDropdown
        items={items}
        onItemClick={({ detail }) => {
          if (!detail.href && image) setOpenModal({ id: detail.id as AmiModalId, image });
        }}
        onItemFollow={followLink}
      >
        Actions
      </ButtonDropdown>
      {openModal?.id === 'deregister' && (
        <DeregisterAmiModal
          image={openModal.image}
          onDeregistered={onDeregistered}
          onDismiss={() => setOpenModal(null)}
        />
      )}
      {openModal?.id === 'deprecation' && (
        <ManageDeprecationModal image={openModal.image} onDismiss={() => setOpenModal(null)} />
      )}
      {(openModal?.id === 'disable' || openModal?.id === 'enable') && (
        <SetAmiEnabledModal
          image={openModal.image}
          enable={openModal.id === 'enable'}
          onDismiss={() => setOpenModal(null)}
        />
      )}
      {openModal?.id === 'manage-tags' && (
        <ManageTagsModal
          resourceId={openModal.image.imageId}
          tags={openModal.image.tags}
          invalidates={['images']}
          onDismiss={() => setOpenModal(null)}
        />
      )}
    </>
  );
}
