import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useState } from 'react';

import { useNotifications } from '../../../shell/notifications';
import { useUpdateKeyDescription } from '../kms-queries';

// AWS's limit for a key description
const MAX_DESCRIPTION_LENGTH = 8192;

interface EditDescriptionModalProps {
  keyId: string;
  description: string;
  onDismiss: () => void;
}

/** Built without a capture. Mount it only while it is open. */
export function EditDescriptionModal({ keyId, description, onDismiss }: EditDescriptionModalProps) {
  const { notify } = useNotifications();
  const updateDescription = useUpdateKeyDescription(keyId);
  // A refetch while the dialog is open must not count as what the user saw
  const [loaded] = useState(description);
  const [text, setText] = useState(loaded);
  const tooLong = text.trim().length > MAX_DESCRIPTION_LENGTH;

  function save(): void {
    if (tooLong) return;
    if (text.trim() === loaded) {
      onDismiss();
      return;
    }
    updateDescription.mutate(text.trim(), {
      onSuccess: () => {
        notify({ type: 'success', content: `Updated the description of ${keyId}.` });
        onDismiss();
      },
    });
  }

  return (
    <Modal
      visible
      header="Edit description"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={updateDescription.isPending} onClick={save}>
              Save changes
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="m">
        <FormField
          label={
            <span>
              Description - <i>optional</i>
            </span>
          }
          constraintText={`Up to ${MAX_DESCRIPTION_LENGTH} characters. Clear it to remove the description.`}
          errorText={tooLong ? `Use ${MAX_DESCRIPTION_LENGTH} characters or fewer.` : undefined}
          stretch
        >
          <Textarea
            value={text}
            placeholder="Description of the key"
            onChange={({ detail }) => setText(detail.value)}
          />
        </FormField>
        {updateDescription.error && (
          <Alert type="error" header="Failed to update the description">
            {updateDescription.error.message}
          </Alert>
        )}
      </SpaceBetween>
    </Modal>
  );
}
