import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import Toggle from '@cloudscape-design/components/toggle';
import { useState } from 'react';

import { useNotifications, useReportError } from '../../../shell/notifications';
import { validateApiKeyDescription, validateApiKeyName } from './api-key-form-model';
import { useUpdateApiKey } from './api-keys-queries';
import type { ApiKey } from './api-keys-types';

/** Built without a capture: the console's Edit API key dialog. Mount it only while open. */
export function EditApiKeyModal({ apiKey, onDismiss }: { apiKey: ApiKey; onDismiss: () => void }) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const update = useUpdateApiKey(apiKey.id);
  const [name, setName] = useState(apiKey.name);
  const [description, setDescription] = useState(apiKey.description ?? '');
  const [enabled, setEnabled] = useState(apiKey.enabled);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const nameError = validateApiKeyName(name);
  const descriptionError = validateApiKeyDescription(description);

  function save(): void {
    setHasSubmitted(true);
    if (nameError || descriptionError) return;
    update.mutate(
      { name: name.trim(), description, enabled },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Successfully updated API key ${name.trim()}.` });
          onDismiss();
        },
        onError: (error) => reportError(error, `Failed to update API key ${apiKey.name}`),
      },
    );
  }

  return (
    <Modal
      visible
      header="Edit API key"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={update.isPending} onClick={save}>
              Save changes
            </Button>
          </SpaceBetween>
        </Box>
      }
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
    </Modal>
  );
}
