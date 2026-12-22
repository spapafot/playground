import ButtonDropdown, {
  type ButtonDropdownProps,
} from '@cloudscape-design/components/button-dropdown';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { ManageTagsModal } from '../components/ManageTagsModal';
import { ec2Paths } from '../ec2-paths';
import { createSnapshotPath } from '../snapshots/snapshots-routes';
import { canDetach } from './volume-format';
import { AutoEnabledIoModal, DeleteVolumesModal, DetachVolumeModal } from './VolumeModals';
import { attachVolumePath, copyVolumePath, modifyVolumePath } from './volumes-routes';
import type { VolumeSummary } from './volumes-types';

const ROOT_DETACH_REASON =
  'The root volume of an instance that is not stopped cannot be detached: the emulator would leave the instance without block devices.';

/** An open modal keeps the volumes it was opened for: a delete takes their rows away. */
type OpenModal =
  | { action: 'delete'; volumes: readonly VolumeSummary[] }
  | { action: 'detach' | 'force-detach' | 'tags' | 'auto-enable-io'; volume: VolumeSummary }
  | null;

interface VolumeActionsProps {
  /** The selected volumes; most actions need exactly one. */
  volumes: readonly VolumeSummary[];
  /** Called after a delete, for example to leave the detail page. */
  onDeleted?: () => void;
}

function detachState(volume: VolumeSummary | undefined): { disabled: boolean; reason?: string } {
  const attachment = volume?.attachments.length === 1 ? volume.attachments[0] : undefined;
  if (!attachment || attachment.state !== 'attached') return { disabled: true };
  return canDetach(attachment)
    ? { disabled: false }
    : { disabled: true, reason: ROOT_DETACH_REASON };
}

/** The console's Actions menu of Volumes, keeping only what the emulator supports. */
export function VolumeActions({ volumes, onDeleted }: VolumeActionsProps) {
  const navigate = useNavigate();
  const [openModal, setOpenModal] = useState<OpenModal>(null);
  const single = volumes.length === 1 ? volumes[0] : undefined;
  const detach = detachState(single);
  const isSettled = single?.state === 'available' || single?.state === 'in-use';

  const items: ButtonDropdownProps.ItemOrGroup[] = [
    { id: 'create', text: 'Create volume' },
    { id: 'modify', text: 'Modify volume', disabled: !isSettled },
    { id: 'copy', text: 'Copy volume', disabled: !isSettled },
    { id: 'delete', text: 'Delete volume', disabled: volumes.length === 0 },
    {
      id: 'attachment',
      text: 'Attachment',
      items: [
        { id: 'attach', text: 'Attach volume', disabled: single?.state !== 'available' },
        {
          id: 'detach',
          text: 'Detach volume',
          disabled: detach.disabled,
          disabledReason: detach.reason,
        },
        {
          id: 'force-detach',
          text: 'Force detach volume',
          disabled: detach.disabled,
          disabledReason: detach.reason,
        },
      ],
    },
    {
      id: 'fault-tolerance',
      text: 'Fault tolerance',
      items: [{ id: 'create-snapshot', text: 'Create snapshot', disabled: !isSettled }],
    },
    {
      id: 'settings',
      text: 'Settings',
      items: [
        { id: 'manage-tags', text: 'Manage tags', disabled: !single },
        { id: 'auto-enable-io', text: 'Manage auto-enabled I/O', disabled: !isSettled },
      ],
    },
  ];

  function onItemClick(id: string): void {
    if (id === 'create') navigate(ec2Paths.createVolume);
    if (id === 'delete') setOpenModal({ action: 'delete', volumes });
    if (!single) return;
    switch (id) {
      case 'modify':
        navigate(modifyVolumePath(single.volumeId));
        break;
      case 'copy':
        navigate(copyVolumePath(single.volumeId));
        break;
      case 'attach':
        navigate(attachVolumePath({ volumeId: single.volumeId }));
        break;
      case 'create-snapshot':
        navigate(createSnapshotPath({ volumeId: single.volumeId }));
        break;
      case 'detach':
      case 'force-detach':
      case 'auto-enable-io':
        setOpenModal({ action: id, volume: single });
        break;
      case 'manage-tags':
        setOpenModal({ action: 'tags', volume: single });
        break;
    }
  }

  return (
    <>
      <ButtonDropdown items={items} onItemClick={({ detail }) => onItemClick(detail.id)}>
        Actions
      </ButtonDropdown>
      {openModal?.action === 'delete' && (
        <DeleteVolumesModal
          volumes={openModal.volumes}
          onDeleted={onDeleted}
          onDismiss={() => setOpenModal(null)}
        />
      )}
      {(openModal?.action === 'detach' || openModal?.action === 'force-detach') && (
        <DetachVolumeModal
          volume={openModal.volume}
          force={openModal.action === 'force-detach'}
          onDismiss={() => setOpenModal(null)}
        />
      )}
      {openModal?.action === 'tags' && (
        <ManageTagsModal
          resourceId={openModal.volume.volumeId}
          tags={openModal.volume.tags}
          invalidates={['volumes']}
          onDismiss={() => setOpenModal(null)}
        />
      )}
      {openModal?.action === 'auto-enable-io' && (
        <AutoEnabledIoModal volume={openModal.volume} onDismiss={() => setOpenModal(null)} />
      )}
    </>
  );
}
