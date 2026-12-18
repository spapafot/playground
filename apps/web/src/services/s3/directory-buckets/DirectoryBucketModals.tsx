import Alert from '@cloudscape-design/components/alert';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { TypedConfirmationModal } from '../../../components/TypedConfirmationModal';
import { useNotifications } from '../../../shell/notifications';
import { DeleteResourceModal } from '../shared/DeleteResourceModal';
import { useDeleteDirectoryBucket, useEmptyDirectoryBucket } from './directory-buckets-queries';

const EMPTY_CONFIRMATION = 'permanently delete';

interface DirectoryBucketModalProps {
  name: string;
  onDismiss: () => void;
  onDeleted?: () => void;
}

export function DeleteDirectoryBucketModal({
  name,
  onDismiss,
  onDeleted,
}: DirectoryBucketModalProps) {
  const deleteBucket = useDeleteDirectoryBucket();

  return (
    <DeleteResourceModal
      resourceType="bucket"
      resourceName={name}
      mutation={deleteBucket}
      input={name}
      onDismiss={onDismiss}
      onDeleted={onDeleted}
    >
      Only an empty bucket can be deleted. Deleting a bucket can&apos;t be undone.
    </DeleteResourceModal>
  );
}

export function EmptyDirectoryBucketModal({ name, onDismiss }: DirectoryBucketModalProps) {
  const { notify } = useNotifications();
  const emptyBucket = useEmptyDirectoryBucket();

  function confirm(): void {
    emptyBucket.mutate(name, {
      onSuccess: ({ deletedCount }) => {
        notify({
          type: 'success',
          content: `Successfully emptied bucket "${name}". Objects deleted: ${deletedCount}.`,
        });
        onDismiss();
      },
    });
  }

  return (
    <TypedConfirmationModal
      visible
      title="Empty bucket"
      confirmationText={EMPTY_CONFIRMATION}
      fieldLabel={`To confirm deletion of all objects, type ${EMPTY_CONFIRMATION} in the field.`}
      confirmLabel="Empty"
      loading={emptyBucket.isPending}
      onConfirm={confirm}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        <span>
          Emptying {name} deletes all its objects. Directory buckets keep no versions, so this
          can&apos;t be undone.
        </span>
        {emptyBucket.error && (
          <Alert type="error" header="Failed to empty bucket">
            {emptyBucket.error.message}
          </Alert>
        )}
      </SpaceBetween>
    </TypedConfirmationModal>
  );
}
