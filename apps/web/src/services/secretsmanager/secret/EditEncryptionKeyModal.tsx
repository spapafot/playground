import FormField from '@cloudscape-design/components/form-field';
import { useState } from 'react';

import { useNotifications } from '../../../shell/notifications';
import { EncryptionKeySelect } from '../components/EncryptionKeySelect';
import { secretsManagerApi } from '../secretsmanager-api';
import { DEFAULT_KEY_ALIAS } from '../secretsmanager-format';
import { useEncryptionKeys, useSecretsManagerMutation } from '../secretsmanager-queries';
import type { EncryptionKey, SecretDetail } from '../secretsmanager-types';
import { SecretModal } from './SecretModal';

// UpdateSecret treats a missing KmsKeyId as "no change", so the default key goes by its alias
const DEFAULT_KEY_ALIAS_NAME = `alias/${DEFAULT_KEY_ALIAS}`;

/**
 * The select value for a stored KmsKeyId (an alias name, a key ARN or nothing): null for
 * aws/secretsmanager, the listed key's id for a known key, else the stored value as it is.
 */
export function selectableKeyId(
  kmsKeyId: string | null,
  keys: readonly EncryptionKey[],
): string | null {
  if (!kmsKeyId || kmsKeyId === DEFAULT_KEY_ALIAS_NAME) return null;
  const known = keys.find(
    (key) =>
      key.keyId === kmsKeyId ||
      key.keyArn === kmsKeyId ||
      (key.alias !== null && `alias/${key.alias}` === kmsKeyId),
  );
  if (!known) return kmsKeyId;
  return known.isDefault ? null : known.keyId;
}

interface EditEncryptionKeyModalProps {
  secret: SecretDetail;
  onDismiss: () => void;
}

export function EditEncryptionKeyModal({ secret, onDismiss }: EditEncryptionKeyModalProps) {
  const { notify } = useNotifications();
  const keys = useEncryptionKeys();
  // Undefined until the user picks a key, so a key list that loads late still selects the stored key
  const [chosenKeyId, setChosenKeyId] = useState<string | null | undefined>(undefined);
  const kmsKeyId =
    chosenKeyId === undefined ? selectableKeyId(secret.kmsKeyId, keys.data ?? []) : chosenKeyId;
  const update = useSecretsManagerMutation(
    (keyId: string) => secretsManagerApi.updateSecret(secret.name, { kmsKeyId: keyId }),
    () => [secret.name],
  );

  function save(): void {
    if (chosenKeyId === undefined) {
      onDismiss();
      return;
    }
    update.mutate(kmsKeyId ?? DEFAULT_KEY_ALIAS_NAME, {
      onSuccess: () => {
        notify({ type: 'success', content: `Encryption key of secret ${secret.name} updated.` });
        onDismiss();
      },
    });
  }

  return (
    <SecretModal
      header="Edit encryption key"
      primaryLabel="Save"
      loading={update.isPending}
      error={update.error}
      onPrimary={save}
      onDismiss={onDismiss}
    >
      <FormField
        label="Encryption key"
        description="You can encrypt using the KMS key that Secrets Manager creates or a customer managed KMS key that you create."
        stretch
      >
        <EncryptionKeySelect value={kmsKeyId} onChange={setChosenKeyId} offersNewKey />
      </FormField>
    </SecretModal>
  );
}
