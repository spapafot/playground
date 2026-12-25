import FormField from '@cloudscape-design/components/form-field';
import Textarea from '@cloudscape-design/components/textarea';
import { useState } from 'react';

import { useNotifications } from '../../../shell/notifications';
import { secretsManagerApi } from '../secretsmanager-api';
import { useSecretsManagerMutation } from '../secretsmanager-queries';
import type { SecretDetail } from '../secretsmanager-types';
import { SecretModal } from './SecretModal';

// The console's limit; the emulator itself accepts longer descriptions
const MAX_DESCRIPTION_LENGTH = 250;

interface EditDescriptionModalProps {
  secret: SecretDetail;
  onDismiss: () => void;
}

export function EditDescriptionModal({ secret, onDismiss }: EditDescriptionModalProps) {
  const { notify } = useNotifications();
  const [opened] = useState(secret.description);
  const [description, setDescription] = useState(opened);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const update = useSecretsManagerMutation(
    (value: string) => secretsManagerApi.updateSecret(secret.name, { description: value }),
    () => [secret.name],
  );
  const tooLong = description.length > MAX_DESCRIPTION_LENGTH;

  function save(): void {
    if (description === opened) {
      onDismiss();
      return;
    }
    setHasSubmitted(true);
    if (tooLong) return;
    update.mutate(description, {
      onSuccess: () => {
        notify({ type: 'success', content: `Description of secret ${secret.name} updated.` });
        onDismiss();
      },
    });
  }

  return (
    <SecretModal
      header="Edit description"
      primaryLabel="Save"
      loading={update.isPending}
      error={update.error}
      onPrimary={save}
      onDismiss={onDismiss}
    >
      <FormField
        label="Description"
        constraintText="Maximum 250 characters."
        errorText={
          hasSubmitted && tooLong
            ? `The description can have at most ${MAX_DESCRIPTION_LENGTH} characters.`
            : undefined
        }
        stretch
      >
        <Textarea value={description} onChange={({ detail }) => setDescription(detail.value)} />
      </FormField>
    </SecretModal>
  );
}
