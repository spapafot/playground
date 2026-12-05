import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';

interface DeleteTagsModalProps {
  tagKeys: string[];
  isDeleting: boolean;
  onDismiss: () => void;
  onConfirm: () => void;
}

export function DeleteTagsModal({
  tagKeys,
  isDeleting,
  onDismiss,
  onConfirm,
}: DeleteTagsModalProps) {
  return (
    <Modal
      visible
      header={tagKeys.length === 1 ? 'Delete tag?' : 'Delete tags?'}
      closeAriaLabel="Close"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={isDeleting} onClick={onConfirm}>
              Delete
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      The following tags will be removed from this bucket: <strong>{tagKeys.join(', ')}</strong>
    </Modal>
  );
}
