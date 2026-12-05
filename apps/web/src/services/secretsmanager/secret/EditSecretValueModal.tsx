import { useState } from 'react';

import { useNotifications } from '../../../shell/notifications';
import { KeyValueEditor } from '../components/KeyValueEditor';
import {
  draftFromSecretString,
  emptySecretValueDraft,
  type SecretValueDraft,
  secretStringFromDraft,
  validateSecretValueDraft,
} from '../secret-value';
import { secretsManagerApi } from '../secretsmanager-api';
import { useSecretsManagerMutation } from '../secretsmanager-queries';
import { SecretModal } from './SecretModal';

interface EditSecretValueModalProps {
  secretName: string;
  /** The value shown on the page; null for a binary secret, which starts from an empty editor. */
  secretString: string | null;
  onDismiss: () => void;
  /** Called once the new value is stored, so the page can retrieve it again. */
  onSaved: () => void;
}

export function EditSecretValueModal({
  secretName,
  secretString,
  onDismiss,
  onSaved,
}: EditSecretValueModalProps) {
  const { notify } = useNotifications();
  const [draft, setDraft] = useState<SecretValueDraft>(() =>
    secretString === null ? emptySecretValueDraft() : draftFromSecretString(secretString),
  );
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const putValue = useSecretsManagerMutation(
    (value: string) => secretsManagerApi.putSecretValue(secretName, value),
    () => [secretName],
  );

  function save(): void {
    setHasSubmitted(true);
    if (validateSecretValueDraft(draft) !== null) return;
    putValue.mutate(secretStringFromDraft(draft), {
      onSuccess: () => {
        notify({ type: 'success', content: `Secret value of ${secretName} updated.` });
        onSaved();
      },
    });
  }

  return (
    <SecretModal
      size="large"
      header="Edit secret value"
      primaryLabel="Save"
      loading={putValue.isPending}
      error={putValue.error}
      onPrimary={save}
      onDismiss={onDismiss}
    >
      <KeyValueEditor draft={draft} onChange={setDraft} showErrors={hasSubmitted} />
    </SecretModal>
  );
}
