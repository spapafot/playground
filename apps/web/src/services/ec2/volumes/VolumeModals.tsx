import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Toggle from '@cloudscape-design/components/toggle';
import { useState } from 'react';

import type { ApiError } from '../../../api/client';
import { LoadingState } from '../../../components/LoadingState';
import { TypedConfirmationModal } from '../../../components/TypedConfirmationModal';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { FormModal } from '../components/FormModal';
import { attachmentText, resourceTitle } from './volume-format';
import {
  useAutoEnableIo,
  useDeleteVolume,
  useDetachVolume,
  useSetAutoEnableIo,
} from './volumes-queries';
import type { VolumeSummary } from './volumes-types';

const FORCE_DETACH_WARNING =
  'Force detaching a volume can lead to data loss or a corrupted file system. Use this option only as a last resort to detach a volume from a failed instance, or if you are detaching a volume with the intention of deleting it.';

interface DeleteVolumesModalProps {
  volumes: readonly VolumeSummary[];
  onDismiss: () => void;
  onDeleted?: () => void;
}

/** Deletes the volumes one by one; a failure gets its own red flash and the rest go ahead. */
export function DeleteVolumesModal({ volumes, onDismiss, onDeleted }: DeleteVolumesModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteVolume = useDeleteVolume();
  const plural = volumes.length > 1;

  async function confirm(): Promise<void> {
    const deleted: string[] = [];
    for (const volume of volumes) {
      try {
        await deleteVolume.mutateAsync(volume.volumeId);
        deleted.push(volume.volumeId);
      } catch (error) {
        reportError(error as ApiError, `Failed to delete volume ${volume.volumeId}`);
      }
    }
    if (deleted.length > 0) {
      notify({
        type: 'success',
        content:
          deleted.length === 1
            ? `Successfully deleted volume ${deleted[0]}.`
            : `Successfully deleted ${deleted.length} volumes.`,
      });
      onDeleted?.();
    }
    onDismiss();
  }

  return (
    <TypedConfirmationModal
      visible
      title={plural ? 'Delete volumes' : 'Delete volume'}
      confirmationText="delete"
      fieldLabel="To confirm deletion, type delete in the field."
      confirmLabel="Delete"
      loading={deleteVolume.isPending}
      onConfirm={() => void confirm()}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="xs">
        <Box variant="p">
          {plural
            ? 'Are you sure you want to delete the following volumes?'
            : 'Are you sure you want to delete the following volume?'}
        </Box>
        <ul>
          {volumes.map((volume) => (
            <li key={volume.volumeId}>{resourceTitle(volume.volumeId, volume.name)}</li>
          ))}
        </ul>
      </SpaceBetween>
    </TypedConfirmationModal>
  );
}

interface DetachVolumeModalProps {
  volume: VolumeSummary;
  force: boolean;
  onDismiss: () => void;
}

export function DetachVolumeModal({ volume, force, onDismiss }: DetachVolumeModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const detachVolume = useDetachVolume();
  const attachment = volume.attachments[0];

  function confirm(): void {
    detachVolume.mutate(
      { volumeId: volume.volumeId, force },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Successfully detached volume ${volume.volumeId}.` });
          onDismiss();
        },
        onError: (error) => reportError(error, `Failed to detach volume ${volume.volumeId}`),
      },
    );
  }

  return (
    <Modal
      visible
      header={force ? 'Force detach volume' : 'Detach volume'}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={detachVolume.isPending} onClick={confirm}>
              {force ? 'Force detach' : 'Detach'}
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="m">
        <Box variant="p">Are you sure you want to detach this volume?</Box>
        <Box variant="p">
          <Box variant="strong">{resourceTitle(volume.volumeId, volume.name)}</Box>
          {attachment && <> - {attachmentText(attachment)}</>}
        </Box>
        {force && <Alert type="warning">{FORCE_DETACH_WARNING}</Alert>}
      </SpaceBetween>
    </Modal>
  );
}

function AutoEnabledIoForm({
  volume,
  current,
  onDismiss,
}: {
  volume: VolumeSummary;
  current: boolean;
  onDismiss: () => void;
}) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const save = useSetAutoEnableIo(volume.volumeId);
  const [isEnabled, setIsEnabled] = useState(current);
  return (
    <FormModal
      header="Manage auto-enabled I/O"
      saving={save.isPending}
      onDismiss={onDismiss}
      onSave={() =>
        save.mutate(isEnabled, {
          onSuccess: () => {
            notify({
              type: 'success',
              content: `Successfully updated auto-enabled I/O of volume ${volume.volumeId}.`,
            });
            onDismiss();
          },
          onError: (error) =>
            reportError(error, `Failed to update auto-enabled I/O of volume ${volume.volumeId}`),
        })
      }
    >
      <SpaceBetween size="m">
        <Box variant="p">
          EBS stops I/O to a volume when its data may be inconsistent. With auto-enabled I/O, it
          turns I/O of {resourceTitle(volume.volumeId, volume.name)} on again by itself.
        </Box>
        <Alert type="info">
          The emulator stores this setting, but it never stops the I/O of a volume, so the setting
          has no effect here.
        </Alert>
        <Toggle checked={isEnabled} onChange={({ detail }) => setIsEnabled(detail.checked)}>
          Auto-enable volume I/O
        </Toggle>
      </SpaceBetween>
    </FormModal>
  );
}

export function AutoEnabledIoModal({
  volume,
  onDismiss,
}: {
  volume: VolumeSummary;
  onDismiss: () => void;
}) {
  const autoEnableIo = useAutoEnableIo(volume.volumeId);
  if (autoEnableIo.data === undefined) {
    return (
      <FormModal
        header="Manage auto-enabled I/O"
        saving={!autoEnableIo.error}
        onSave={onDismiss}
        onDismiss={onDismiss}
      >
        {autoEnableIo.error ? (
          <Alert type="error">{autoEnableIo.error.message}</Alert>
        ) : (
          <LoadingState text="Loading" />
        )}
      </FormModal>
    );
  }
  return <AutoEnabledIoForm volume={volume} current={autoEnableIo.data} onDismiss={onDismiss} />;
}
