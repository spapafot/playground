import { useState } from 'react';

import { useNotifications } from '../../../shell/notifications';
import { RotationFields } from '../components/RotationFields';
import {
  draftFromRotation,
  hasRotationErrors,
  type RotationDraft,
  toRotationInput,
  validateRotationDraft,
} from '../rotation-form';
import { secretsManagerApi } from '../secretsmanager-api';
import { useSecretsManagerMutation } from '../secretsmanager-queries';
import type { SecretDetail } from '../secretsmanager-types';
import { SecretModal } from './SecretModal';

interface EditRotationModalProps {
  secret: SecretDetail;
  onDismiss: () => void;
}

/** The step 3 fields. On: RotateSecret with the new settings. Off: CancelRotateSecret. */
export function EditRotationModal({ secret, onDismiss }: EditRotationModalProps) {
  const { notify } = useNotifications();
  const [draft, setDraft] = useState<RotationDraft>(() => draftFromRotation(secret.rotation));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = hasSubmitted ? validateRotationDraft(draft) : {};
  const saveRotation = useSecretsManagerMutation(
    (next: RotationDraft) =>
      next.enabled
        ? secretsManagerApi.configureRotation(secret.name, toRotationInput(next))
        : secretsManagerApi.cancelRotation(secret.name),
    () => [secret.name],
  );

  function save(): void {
    setHasSubmitted(true);
    if (hasRotationErrors(validateRotationDraft(draft))) return;
    // Rotation that stays off needs no request
    if (!draft.enabled && !secret.rotation.enabled) {
      onDismiss();
      return;
    }
    saveRotation.mutate(draft, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: draft.enabled
            ? `Rotation configuration of secret ${secret.name} updated.`
            : `Automatic rotation of secret ${secret.name} turned off.`,
        });
        onDismiss();
      },
    });
  }

  return (
    <SecretModal
      size="large"
      header="Edit rotation"
      primaryLabel="Save"
      loading={saveRotation.isPending}
      error={saveRotation.error}
      onPrimary={save}
      onDismiss={onDismiss}
    >
      <RotationFields draft={draft} onChange={setDraft} errors={errors} />
    </SecretModal>
  );
}
