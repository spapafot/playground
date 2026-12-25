import { useState } from 'react';

import { useLoadedState } from '../../../api/use-loaded-state';
import { ChangedElsewhereAlert } from '../../../components/ChangedElsewhereAlert';
import { useNotifications } from '../../../shell/notifications';
import { isSameJson } from '../../../utils/json';
import { KeyValueEditor } from '../components/KeyValueEditor';
import {
  draftFromSecretString,
  emptySecretValueDraft,
  type SecretValueDraft,
  secretStringFromDraft,
  validateSecretValueDraft,
} from '../secret-value';
import { secretsManagerApi } from '../secretsmanager-api';
import { secretsManagerKeys, useSecretsManagerMutation } from '../secretsmanager-queries';
import type { SecretDetail, SecretValue } from '../secretsmanager-types';
import { SecretModal } from './SecretModal';

const CURRENT_STAGE = 'AWSCURRENT';

function currentVersionId(secret: SecretDetail): string | null {
  const current = Object.entries(secret.versionStages).find(([, stages]) =>
    stages.includes(CURRENT_STAGE),
  );
  return current?.[0] ?? null;
}

interface EditSecretValueModalProps {
  secret: SecretDetail;
  /** The value shown on the page. A binary one starts from an empty editor. */
  value: SecretValue;
  onDismiss: () => void;
  /** Closes the modal when the value on the page is no longer the stored one, to read it again. */
  onValueChanged: () => void;
}

export function EditSecretValueModal({
  secret,
  value: { secretString, versionId: openedVersionId },
  onDismiss,
  onValueChanged,
}: EditSecretValueModalProps) {
  const { notify } = useNotifications();
  const secretName = secret.name;
  const { hasChanged, reloadAfter } = useLoadedState(secretsManagerKeys.secret(secretName), secret);
  const [loadedVersionId, setLoadedVersionId] = useState(openedVersionId);
  const [draft, setDraft] = useState<SecretValueDraft>(() =>
    secretString === null ? emptySecretValueDraft() : draftFromSecretString(secretString),
  );
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const putValue = useSecretsManagerMutation(
    (newValue: string) =>
      secretsManagerApi.putSecretValue(secretName, {
        secretString: newValue,
        loaded: { versionId: loadedVersionId },
      }),
    () => [secretName],
  );

  function save(): void {
    setHasSubmitted(true);
    if (validateSecretValueDraft(draft) !== null) return;
    const newValue = secretStringFromDraft(draft);
    // The layout counts only for text that the user sees as text
    const isSameValue =
      newValue === secretString ||
      (draft.tab === 'key-value' && secretString !== null && isSameJson(newValue, secretString));
    // After a change elsewhere, even the value that the editor opened with is a new one
    if (isSameValue && !hasChanged) {
      onDismiss();
      return;
    }
    putValue.mutate(newValue, {
      onSuccess: () => {
        notify({ type: 'success', content: `Secret value of ${secretName} updated.` });
        onValueChanged();
      },
      onError: (error) =>
        void reloadAfter(error, (newSecret) => setLoadedVersionId(currentVersionId(newSecret))),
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
      onDismiss={hasChanged ? onValueChanged : onDismiss}
    >
      <KeyValueEditor draft={draft} onChange={setDraft} showErrors={hasSubmitted} />
      {hasChanged && (
        <ChangedElsewhereAlert setting="The secret value">
          Saving again replaces the whole new value with this one, and the new value stays as the
          previous version. To see the new value first, cancel: the page then retrieves it.
        </ChangedElsewhereAlert>
      )}
    </SecretModal>
  );
}
