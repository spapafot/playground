import Box from '@cloudscape-design/components/box';
import FormField from '@cloudscape-design/components/form-field';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useState } from 'react';

import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { useNotifications } from '../../../shell/notifications';
import { validatePromptDescription } from './prompt-form';
import { useCreatePromptVersion } from './prompt-queries';

interface CreatePromptVersionModalProps {
  prompt: { id: string; name: string };
  onDismiss: () => void;
}

/** Built without a capture. Mount it only while it is open. */
export function CreatePromptVersionModal({ prompt, onDismiss }: CreatePromptVersionModalProps) {
  const { notify } = useNotifications();
  const createVersion = useCreatePromptVersion(prompt.id);
  const [description, setDescription] = useState('');
  const descriptionError = validatePromptDescription(description);

  function create(): void {
    if (descriptionError) return;
    createVersion.mutate(description.trim(), {
      onSuccess: ({ version }) => {
        notify({ type: 'success', content: `Version ${version} of ${prompt.name} created.` });
        onDismiss();
      },
    });
  }

  return (
    <FormModal
      header="Create version"
      saveLabel="Create version"
      saving={createVersion.isPending}
      error={dialogFailure(createVersion.error, 'Failed to create version')}
      onSave={create}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        <Box>A version is a snapshot of the saved draft that applications can use.</Box>
        <FormField
          label={
            <>
              Description - <i>optional</i>
            </>
          }
          constraintText="The description can have up to 200 characters."
          errorText={descriptionError}
        >
          <Textarea value={description} onChange={({ detail }) => setDescription(detail.value)} />
        </FormField>
      </SpaceBetween>
    </FormModal>
  );
}
