import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useState } from 'react';

import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { useNotifications } from '../../../shell/notifications';
import { changedFields } from '../../../utils/changed-fields';
import {
  DESCRIPTION_CONSTRAINT,
  NAME_CONSTRAINT,
  validatePromptDescription,
  validatePromptName,
} from './prompt-form';
import { useUpdatePrompt } from './prompt-queries';
import type { Prompt } from './prompt-types';

interface EditPromptModalProps {
  prompt: Prompt;
  onDismiss: () => void;
}

/** "Edit" of the Overview section: the name and the description. Mount it only while it is open. */
export function EditPromptModal({ prompt, onDismiss }: EditPromptModalProps) {
  const { notify } = useNotifications();
  const updatePrompt = useUpdatePrompt(prompt.id);
  // A refetch while the dialog is open must not count as what the user saw
  const [opened] = useState({ name: prompt.name, description: prompt.description ?? '' });
  const [name, setName] = useState(opened.name);
  const [description, setDescription] = useState(opened.description);
  const nameError = name === opened.name ? undefined : validatePromptName(name);
  const descriptionError =
    description === opened.description ? undefined : validatePromptDescription(description);

  function save(): void {
    if (nameError || descriptionError) return;
    const changes = changedFields(opened, { name, description });
    if (Object.keys(changes).length === 0) {
      onDismiss();
      return;
    }
    updatePrompt.mutate(changes, {
      onSuccess: (updated) => {
        notify({ type: 'success', content: `Prompt ${updated.name} updated.` });
        onDismiss();
      },
    });
  }

  return (
    <FormModal
      header="Edit prompt"
      saveLabel="Save"
      saving={updatePrompt.isPending}
      error={dialogFailure(updatePrompt.error, 'Failed to update prompt')}
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        <FormField label="Name" constraintText={NAME_CONSTRAINT} errorText={nameError}>
          <Input value={name} onChange={({ detail }) => setName(detail.value)} />
        </FormField>
        <FormField
          label={
            <>
              Description - <i>optional</i>
            </>
          }
          constraintText={DESCRIPTION_CONSTRAINT}
          errorText={descriptionError}
        >
          <Textarea value={description} onChange={({ detail }) => setDescription(detail.value)} />
        </FormField>
      </SpaceBetween>
    </FormModal>
  );
}
