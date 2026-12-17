import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { useChangeBucketSetting } from '../use-save-bucket-setting';

interface DeleteConfigurationsModalProps {
  bucketName: string;
  /** With a capital letter, for example "Event notification". */
  itemLabel: string;
  names: string[];
  deleteItems: (names: string[]) => Promise<unknown>;
  onClose: () => void;
}

/** Asks before it deletes named configurations of a bucket. */
export function DeleteConfigurationsModal({
  bucketName,
  itemLabel,
  names,
  deleteItems,
  onClose,
}: DeleteConfigurationsModalProps) {
  const plural = names.length === 1 ? '' : 's';
  const { save, isSaving, errorText } = useChangeBucketSetting<string[]>({
    bucketName,
    save: deleteItems,
    successText: `${itemLabel}${plural} deleted: ${names.join(', ')}.`,
    onSaved: onClose,
  });

  return (
    <Modal
      visible
      header={`Delete ${itemLabel.toLowerCase()}${plural}?`}
      closeAriaLabel="Close"
      onDismiss={onClose}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onClose}>
              Cancel
            </Button>
            <Button variant="primary" loading={isSaving} onClick={() => save(names)}>
              Delete
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="m">
        <div>
          This permanently deletes <strong>{names.join(', ')}</strong> from the bucket.
        </div>
        {errorText && (
          <Alert type="error" header="Failed to delete">
            {errorText}
          </Alert>
        )}
      </SpaceBetween>
    </Modal>
  );
}
