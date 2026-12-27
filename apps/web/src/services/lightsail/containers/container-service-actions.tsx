import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useCallback } from 'react';

import { DoubleClickGuard } from '../../../components/DoubleClickGuard';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { useDeleteContainerService, useUpdateContainerService } from './containers-queries';

/** What deleting a container service does, for the confirmation and the Delete tab. */
export const DELETE_CONTAINER_SERVICE_DESCRIPTION =
  'Deleting a container service removes it permanently, with every deployment version and its public domain.';

/** Disables or enables a service and reports the result as a flash message. */
export function useSetServiceDisabled(): {
  setDisabled: (name: string, isDisabled: boolean) => void;
  isPending: boolean;
} {
  const updateService = useUpdateContainerService();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const { mutate } = updateService;

  const setDisabled = useCallback(
    (name: string, isDisabled: boolean) => {
      mutate(
        { name, update: { isDisabled } },
        {
          onSuccess: () =>
            notify({
              type: 'success',
              content: `${isDisabled ? 'Disabling' : 'Enabling'} ${name}.`,
            }),
          onError: (error) =>
            reportError(error, `Failed to ${isDisabled ? 'disable' : 'enable'} ${name}`),
        },
      );
    },
    [mutate, notify, reportError],
  );

  return { setDisabled, isPending: updateService.isPending };
}

interface DeleteContainerServiceModalProps {
  /** The service to delete; null keeps the modal closed. */
  serviceName: string | null;
  onDismiss: () => void;
}

/** "Delete <name>?" confirmation of the Containers cards (built without a capture). */
export function DeleteContainerServiceModal({
  serviceName,
  onDismiss,
}: DeleteContainerServiceModalProps) {
  const deleteService = useDeleteContainerService();
  const { notify } = useNotifications();
  const reportError = useReportError();

  function confirm(): void {
    if (!serviceName) return;
    deleteService.mutate(serviceName, {
      onSuccess: () => {
        notify({ type: 'success', content: `Deleted the container service ${serviceName}.` });
        onDismiss();
      },
      onError: (error) => {
        reportError(error, `Failed to delete ${serviceName}`);
        onDismiss();
      },
    });
  }

  return (
    <Modal
      visible={serviceName !== null}
      header={`Delete ${serviceName ?? ''}?`}
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <DoubleClickGuard>
              <Button variant="primary" loading={deleteService.isPending} onClick={confirm}>
                Delete
              </Button>
            </DoubleClickGuard>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="s">
        <Box variant="p">
          Deleting <strong>{serviceName}</strong> is permanent and cannot be undone.
        </Box>
        <Box variant="p">{DELETE_CONTAINER_SERVICE_DESCRIPTION}</Box>
      </SpaceBetween>
    </Modal>
  );
}
