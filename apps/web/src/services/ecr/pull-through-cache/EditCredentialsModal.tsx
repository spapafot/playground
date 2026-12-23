import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { useNotifications, useReportError } from '../../../shell/notifications';
import { useUpdateCacheRuleCredentials, type CacheRule } from './cache-rules-queries';
import { CredentialSecretField } from './CredentialSecretField';

interface EditCredentialsModalProps {
  rule: CacheRule;
  onDismiss: () => void;
}

/** Built without a capture. Mount it only while it is open. */
export function EditCredentialsModal({ rule, onDismiss }: EditCredentialsModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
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
      onError: (error) => reportError(error, 'Failed to update cache rule'),
    });
  }

  return (
    <Modal
      visible
      header={`Edit credentials of ${rule.cachePrefix}`}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={updateCredentials.isPending} onClick={save}>
              Save
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <CredentialSecretField
        secretArn={secretArn}
        error={hasSubmitted && secretArn === null ? 'Choose a secret.' : null}
        onChange={setSecretArn}
      />
    </Modal>
  );
}
