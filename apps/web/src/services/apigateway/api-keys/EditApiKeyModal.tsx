import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import Toggle from '@cloudscape-design/components/toggle';
import { useState } from 'react';

import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { changedFields } from '../../../utils/changed-fields';
import { useFormFlash } from '../../../shell/use-form-flash';
import { validateApiKeyDescription, validateApiKeyName } from './api-key-form-model';
import { useUpdateApiKey } from './api-keys-queries';
import type { ApiKey } from './api-keys-types';

/** Built without a capture: the console's Edit API key dialog. Mount it only while open. */
export function EditApiKeyModal({ apiKey, onDismiss }: { apiKey: ApiKey; onDismiss: () => void }) {
  const flash = useFormFlash('apigateway-api-keys-edit-api-key-modal');
  const update = useUpdateApiKey(apiKey.id);
  // The API key can be read again while the dialog is open
  const [opened] = useState(() => ({
    name: apiKey.name,
    description: apiKey.description ?? '',
    enabled: apiKey.enabled,
  }));
  const [name, setName] = useState(opened.name);
  const [description, setDescription] = useState(opened.description);
  const [enabled, setEnabled] = useState(opened.enabled);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const nameError = validateApiKeyName(name);
  const descriptionError = validateApiKeyDescription(description);

  function save(): void {
    setHasSubmitted(true);
    if (nameError || descriptionError) return;
    const changes = changedFields(opened, { name: name.trim(), description, enabled });
    if (Object.keys(changes).length === 0) {
      onDismiss();
      return;
    }
    update.mutate(changes, {
      onSuccess: () => {
        flash.reportSuccess(`Successfully updated API key ${name.trim()}.`);
        onDismiss();
      },
    });
  }

  return (
    <FormModal
      header="Edit API key"
      saving={update.isPending}
      error={dialogFailure(update.error, `Failed to update API key ${opened.name}`)}
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <FormField label="Name" errorText={hasSubmitted ? nameError : undefined}>
          <Input value={name} ariaLabel="Name" onChange={({ detail }) => setName(detail.value)} />
        </FormField>
        <FormField
          label={
            <>
              Description - <i>optional</i>
            </>
          }
          errorText={hasSubmitted ? descriptionError : undefined}
        >
          <Textarea
            value={description}
            ariaLabel="Description"
            onChange={({ detail }) => setDescription(detail.value)}
          />
        </FormField>
        <FormField
          label="Status"
          description="A disabled key is refused on every stage, but stays in its usage plans."
        >
          <Toggle checked={enabled} onChange={({ detail }) => setEnabled(detail.checked)}>
            Enabled
          </Toggle>
        </FormField>
      </SpaceBetween>
    </FormModal>
  );
}
