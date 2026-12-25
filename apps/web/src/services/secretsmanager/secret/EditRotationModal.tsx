import { useState } from 'react';

import { useEditForm } from '../../../api/use-edit-form';
import { ChangedFieldsAlert } from '../../../components/ChangedFieldsAlert';
import { useNotifications } from '../../../shell/notifications';
import { RotationFields } from '../components/RotationFields';
import {
  describeRotation,
  draftFromRotation,
  hasRotationErrors,
  reapplyRotation,
  toRotationChanges,
  validateRotationEdit,
} from '../rotation-form';
import { secretsManagerApi } from '../secretsmanager-api';
import { secretsManagerKeys, useSecretsManagerMutation } from '../secretsmanager-queries';
import type { RotationInput, SecretDetail } from '../secretsmanager-types';
import { SecretModal } from './SecretModal';

interface EditRotationModalProps {
  secret: SecretDetail;
  onDismiss: () => void;
}

/** The step 3 fields. On: RotateSecret with the changed settings. Off: CancelRotateSecret. */
export function EditRotationModal({ secret, onDismiss }: EditRotationModalProps) {
  const { notify } = useNotifications();
  const form = useEditForm(
    secretsManagerKeys.secret(secret.name),
    secret,
    ({ rotation }) => draftFromRotation(rotation),
    { reapply: reapplyRotation, describe: describeRotation },
  );
  const { opened, values: draft } = form;
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = hasSubmitted ? validateRotationEdit(opened, draft) : {};
  const saveRotation = useSecretsManagerMutation(
    (changes: RotationInput | null) =>
      changes
        ? secretsManagerApi.configureRotation(secret.name, changes)
        : secretsManagerApi.cancelRotation(secret.name),
    () => [secret.name],
  );

  const { rotation } = form.state;
  const changes = draft.enabled ? toRotationChanges(rotation, opened, draft) : null;

  function save(): void {
    setHasSubmitted(true);
    if (hasRotationErrors(validateRotationEdit(opened, draft))) return;
    // Rotation that stays as it is needs no request
    if (changes === null && draft.enabled === opened.enabled) {
      onDismiss();
      return;
    }
    saveRotation.mutate(changes, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: draft.enabled
            ? `Rotation configuration of secret ${secret.name} updated.`
            : `Automatic rotation of secret ${secret.name} turned off.`,
        });
        onDismiss();
      },
      onError: (error) => void form.reloadAfter(error),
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
      <RotationFields draft={draft} onChange={form.change} errors={errors} />
      {form.hasChanged && <ChangedFieldsAlert setting="The rotation" replaced={form.replaced} />}
    </SecretModal>
  );
}
