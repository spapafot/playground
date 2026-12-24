import { useState } from 'react';

import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { useNotifications } from '../../../shell/notifications';
import { useUpdateCacheRuleCredentials, type CacheRule } from './cache-rules-queries';
import { CredentialSecretField } from './CredentialSecretField';

interface EditCredentialsModalProps {
  rule: CacheRule;
  onDismiss: () => void;
}

/** Built without a capture. Mount it only while it is open. */
export function EditCredentialsModal({ rule, onDismiss }: EditCredentialsModalProps) {
  const { notify } = useNotifications();
  const updateCredentials = useUpdateCacheRuleCredentials(rule.cachePrefix);
  const [secretArn, setSecretArn] = useState(rule.credentialArn);
  const [hasSubmitted, setHasSubmitted] = useState(false);

  function save(): void {
    setHasSubmitted(true);
    if (secretArn === null) return;
    updateCredentials.mutate(secretArn, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `Successfully updated the credentials of cache rule ${rule.cachePrefix}.`,
        });
        onDismiss();
      },
    });
  }

  return (
    <FormModal
      header={`Edit credentials of ${rule.cachePrefix}`}
      saveLabel="Save"
      saving={updateCredentials.isPending}
      error={dialogFailure(updateCredentials.error, 'Failed to update cache rule')}
      onSave={save}
      onDismiss={onDismiss}
    >
      <CredentialSecretField
        secretArn={secretArn}
        error={hasSubmitted && secretArn === null ? 'Choose a secret.' : null}
        onChange={setSecretArn}
      />
    </FormModal>
  );
}
