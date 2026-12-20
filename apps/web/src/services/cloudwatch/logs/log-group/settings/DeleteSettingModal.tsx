import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { UseMutationResult } from '@tanstack/react-query';

import type { ApiError } from '../../../../../api/client';
import { useNotifications, useReportError } from '../../../../../shell/notifications';

interface DeleteSettingModalProps {
  /** For example "data protection policy". */
  setting: string;
  logGroupName: string;
  deletion: Pick<UseMutationResult<void, ApiError, void>, 'mutate' | 'isPending'>;
  onDismiss: () => void;
}

/** A plain confirmation: these settings belong to the group and have no name to type. */
export function DeleteSettingModal({
  setting,
  logGroupName,
  deletion,
  onDismiss,
}: DeleteSettingModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const title = `Delete ${setting}`;

  function confirm(): void {
    deletion.mutate(undefined, {
      onSuccess: () =>
        notify({
          type: 'success',
          content: `The ${setting} of ${logGroupName} was deleted.`,
        }),
      onError: (error) => reportError(error, `Failed to delete the ${setting}`),
      onSettled: onDismiss,
    });
  }

  return (
    <Modal
      visible
      header={title}
      closeAriaLabel="Close modal"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button onClick={onDismiss}>Cancel</Button>
            <Button variant="primary" loading={deletion.isPending} onClick={confirm}>
              Delete
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      Delete the {setting} of <b>{logGroupName}</b>? You can&apos;t undo this action.
    </Modal>
  );
}
