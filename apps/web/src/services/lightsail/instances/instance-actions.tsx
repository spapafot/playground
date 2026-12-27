import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useCallback } from 'react';

import { DoubleClickGuard } from '../../../components/DoubleClickGuard';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { useDeleteInstance, useInstanceAction } from './instances-queries';
import type { InstanceAction } from './instances-types';

const ACTION_TEXTS: Record<InstanceAction, { done: string; failed: string }> = {
  start: { done: 'Starting', failed: 'Failed to start' },
  stop: { done: 'Stopping', failed: 'Failed to stop' },
  reboot: { done: 'Rebooting', failed: 'Failed to reboot' },
};

/** What deleting an instance does, for the confirmation and the Delete tab. */
export const DELETE_INSTANCE_DESCRIPTION =
  'Deleting an instance removes it permanently. Its attached disks and static IP are detached and kept. Its automatic snapshots are deleted, its manual snapshots are kept.';

/** Starts, stops or reboots an instance and reports the result as a flash message. */
export function useRunInstanceAction(): {
  run: (name: string, action: InstanceAction) => void;
  isPending: boolean;
} {
  const instanceAction = useInstanceAction();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const { mutate } = instanceAction;

  const run = useCallback(
    (name: string, action: InstanceAction) => {
      mutate(
        { name, action },
        {
          onSuccess: () =>
            notify({ type: 'success', content: `${ACTION_TEXTS[action].done} ${name}.` }),
          onError: (error) => reportError(error, `${ACTION_TEXTS[action].failed} ${name}`),
        },
      );
    },
    [mutate, notify, reportError],
  );

  return { run, isPending: instanceAction.isPending };
}

interface DeleteInstanceModalProps {
  /** The instance to delete; null keeps the modal closed. */
  instanceName: string | null;
  onDismiss: () => void;
  onDeleted?: (instanceName: string) => void;
}

/** "Delete instance?" confirmation (built without a capture). */
export function DeleteInstanceModal({
  instanceName,
  onDismiss,
  onDeleted,
}: DeleteInstanceModalProps) {
  const deleteInstance = useDeleteInstance();
  const { notify } = useNotifications();
  const reportError = useReportError();

  function confirm(): void {
    if (!instanceName) return;
    deleteInstance.mutate(instanceName, {
      onSuccess: () => {
        notify({ type: 'success', content: `Deleted the instance ${instanceName}.` });
        onDismiss();
        onDeleted?.(instanceName);
      },
      onError: (error) => {
        reportError(error, `Failed to delete ${instanceName}`);
        onDismiss();
      },
    });
  }

  return (
    <Modal
      visible={instanceName !== null}
      header={`Delete ${instanceName ?? ''}?`}
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <DoubleClickGuard>
              <Button variant="primary" loading={deleteInstance.isPending} onClick={confirm}>
                Delete
              </Button>
            </DoubleClickGuard>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="s">
        <Box variant="p">
          Deleting <strong>{instanceName}</strong> is permanent and cannot be undone.
        </Box>
        <Box variant="p">{DELETE_INSTANCE_DESCRIPTION}</Box>
      </SpaceBetween>
    </Modal>
  );
}
