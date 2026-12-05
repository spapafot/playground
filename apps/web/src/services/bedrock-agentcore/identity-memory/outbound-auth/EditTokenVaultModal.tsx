import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { useNotifications, useReportError } from '../../../../shell/notifications';
import { useSetTokenVaultKey } from '../identity-memory-queries';
import type { TokenVault, TokenVaultKeyType } from '../identity-memory-types';

const KMS_KEY_ARN_PATTERN = /^arn:aws(-[^:]+)?:kms:[a-z0-9-]+:[0-9]{12}:key\/.+$/;

/** Built without a capture: the token vault's encryption key. Mount it only while it is open. */
export function EditTokenVaultModal({
  tokenVault,
  onDismiss,
}: {
  tokenVault: TokenVault;
  onDismiss: () => void;
}) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const setKey = useSetTokenVaultKey();
  const [keyType, setKeyType] = useState<TokenVaultKeyType>(
    tokenVault.keyType === 'CustomerManagedKey' ? 'CustomerManagedKey' : 'ServiceManagedKey',
  );
  const [kmsKeyArn, setKmsKeyArn] = useState(tokenVault.kmsKeyArn ?? '');
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const arnError =
    keyType === 'CustomerManagedKey' && !KMS_KEY_ARN_PATTERN.test(kmsKeyArn.trim())
      ? 'Enter a KMS key ARN, such as arn:aws:kms:us-east-1:<account id>:key/<key id>.'
      : null;

  function save(): void {
    setHasSubmitted(true);
    if (arnError) return;
    setKey.mutate(
      keyType === 'CustomerManagedKey'
        ? { keyType, kmsKeyArn: kmsKeyArn.trim() }
        : { keyType: 'ServiceManagedKey' },
      {
        onSuccess: () => {
          notify({ type: 'success', content: 'Token vault KMS key updated.' });
          onDismiss();
        },
        onError: (error) => reportError(error, 'Failed to update the token vault KMS key'),
      },
    );
  }

  return (
    <Modal
      visible
      header="Edit KMS key (Token vault)"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={setKey.isPending} onClick={save}>
              Save changes
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="l">
        <FormField label="Key type">
          <RadioGroup
            value={keyType}
            onChange={({ detail }) => setKeyType(detail.value as TokenVaultKeyType)}
            items={[
              {
                value: 'ServiceManagedKey',
                label: 'Use an AWS managed key',
                description: 'AWS owns and manages the key for your token vault.',
              },
              {
                value: 'CustomerManagedKey',
                label: 'Use a customer managed key',
                description: 'Encrypt the token vault with a key you manage in AWS KMS.',
              },
            ]}
          />
        </FormField>
        {keyType === 'CustomerManagedKey' && (
          <FormField label="AWS KMS key ARN" errorText={hasSubmitted ? arnError : null}>
            <Input
              value={kmsKeyArn}
              placeholder="arn:aws:kms:us-east-1:<account id>:key/<key id>"
              invalid={hasSubmitted && Boolean(arnError)}
              onChange={({ detail }) => setKmsKeyArn(detail.value)}
            />
          </FormField>
        )}
      </SpaceBetween>
    </Modal>
  );
}
