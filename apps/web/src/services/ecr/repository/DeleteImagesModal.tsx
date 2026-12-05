import Box from '@cloudscape-design/components/box';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { TypedConfirmationModal } from '../../../components/TypedConfirmationModal';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { formatImageTags, shortDigest } from '../ecr-format';
import { useDeleteImages } from '../ecr-queries';
import type { ImageSummary } from '../ecr-types';

const CONFIRMATION_TEXT = 'delete';

interface DeleteImagesModalProps {
  repositoryName: string;
  images: readonly ImageSummary[];
  onDismiss: () => void;
  onDeleted: () => void;
}

function imageLabel(image: ImageSummary): string {
  return image.tags.length > 0 ? formatImageTags(image.tags) : shortDigest(image.digest);
}

/** Built without a capture, from console conventions. Mount it only while it is open. */
export function DeleteImagesModal({
  repositoryName,
  images,
  onDismiss,
  onDeleted,
}: DeleteImagesModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteImages = useDeleteImages(repositoryName);
  const count = images.length;

  function confirmDelete(): void {
    deleteImages.mutate(
      images.map((image) => image.digest),
      {
        onSuccess: (result) => {
          if (result.deleted.length > 0) {
            const noun = result.deleted.length === 1 ? 'image' : 'images';
            notify({
              type: 'success',
              content: `Successfully deleted ${result.deleted.length} ${noun} from ${repositoryName}.`,
            });
          }
          for (const failure of result.failures) {
            notify({
              type: 'error',
              header: `Failed to delete image ${shortDigest(failure.digest)}`,
              content: `${failure.code}: ${failure.reason}`,
            });
          }
          onDeleted();
        },
        onError: (error) => reportError(error, 'Failed to delete images'),
        onSettled: onDismiss,
      },
    );
  }

  return (
    <TypedConfirmationModal
      visible
      title={count === 1 ? 'Delete image' : `Delete ${count} images`}
      confirmationText={CONFIRMATION_TEXT}
      fieldLabel={`To confirm deletion, type "${CONFIRMATION_TEXT}" in the field.`}
      confirmLabel="Delete"
      loading={deleteImages.isPending}
      onConfirm={confirmDelete}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="xs">
        <Box>
          Deleting images removes them from <b>{repositoryName}</b>. You can&apos;t undo this
          action.
        </Box>
        <ul>
          {images.map((image) => (
            <li key={image.digest}>{imageLabel(image)}</li>
          ))}
        </ul>
      </SpaceBetween>
    </TypedConfirmationModal>
  );
}
