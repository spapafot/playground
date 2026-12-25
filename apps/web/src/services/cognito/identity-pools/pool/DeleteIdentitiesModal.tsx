import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { dialogFailure } from '../../../../components/dialog-failure';
import { DialogError } from '../../../../components/DialogError';
import { useNotifications } from '../../../../shell/notifications';
import { useDeleteIdentities } from '../identity-pools-queries';

/** One DeleteIdentities request takes this many. */
const MAX_IDENTITIES_PER_REQUEST = 60;

interface DeleteIdentitiesModalProps {
  poolId: string;
  identityIds: string[];
  onDismiss: () => void;
  onDeleted: () => void;
}

/** Built without a capture. Mount it only while it is open. */
export function DeleteIdentitiesModal({
  poolId,
  identityIds,
  onDismiss,
  onDeleted,
}: DeleteIdentitiesModalProps) {
  const { notify } = useNotifications();
  const deleteIdentities = useDeleteIdentities(poolId);
  const failure = dialogFailure(deleteIdentities.error, 'Failed to delete identities');
  const count = identityIds.length;
  const isOverLimit = count > MAX_IDENTITIES_PER_REQUEST;
  const title = count === 1 ? 'Delete identity?' : `Delete ${count} identities?`;

  function confirm(): void {
    deleteIdentities.mutate(identityIds, {
      onSuccess: (unprocessedIds) => {
        notify(
          unprocessedIds.length > 0
            ? {
                type: 'error',
                header: 'Some identities were not deleted',
                content: unprocessedIds.join(', '),
              }
            : {
                type: 'success',
                content: count === 1 ? 'Identity deleted.' : `${count} identities deleted.`,
              },
        );
        onDeleted();
      },
    });
  }

  return (
    <Modal
      visible
      header={title}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={isOverLimit}
              loading={deleteIdentities.isPending}
              onClick={confirm}
            >
              Delete
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="m">
        <Box variant="p">
          {count === 1 ? <b>{identityIds[0]}</b> : 'The selected identities'} will be deleted
          permanently. A user who signs in again gets a new identity ID, so data that your app
          stores under the old one is no longer linked to the user.
        </Box>
        {isOverLimit && (
          <Box color="text-status-error">
            Select up to {MAX_IDENTITIES_PER_REQUEST} identities at a time.
          </Box>
        )}
        {failure && <DialogError error={failure} />}
      </SpaceBetween>
    </Modal>
  );
}
