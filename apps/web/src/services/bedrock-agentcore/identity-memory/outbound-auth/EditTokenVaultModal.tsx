import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { saveFailure, useLoadedState } from '../../../../api/use-loaded-state';
import { ChangedElsewhereAlert } from '../../../../components/ChangedElsewhereAlert';
import { FormModal } from '../../../../components/FormModal';
import { useNotifications } from '../../../../shell/notifications';
import { identityMemoryKeys, useSetTokenVaultKey } from '../identity-memory-queries';
import type { TokenVault, TokenVaultKeyType } from '../identity-memory-types';

const KMS_KEY_ARN_PATTERN = /^arn:aws(-[^:]+)?:kms:[a-z0-9-]+:[0-9]{12}:key\/.+$/;

function keyTypeOf(tokenVault: TokenVault): TokenVaultKeyType {
  return tokenVault.keyType === 'CustomerManagedKey' ? 'CustomerManagedKey' : 'ServiceManagedKey';
}

/** Built without a capture: the token vault's encryption key. Mount it only while it is open. */
export function EditTokenVaultModal({
  tokenVault,
  onDismiss,
}: {
  tokenVault: TokenVault;
  onDismiss: () => void;
}) {
  const { notify } = useNotifications();
  const setKey = useSetTokenVaultKey();
  const {
    state: opened,
    hasChanged,
    reloadAfter,
  } = useLoadedState(identityMemoryKeys.tokenVault, tokenVault);
  const [keyType, setKeyType] = useState(() => keyTypeOf(opened));
  const [kmsKeyArn, setKmsKeyArn] = useState(opened.kmsKeyArn ?? '');
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const isSameArn = kmsKeyArn.trim() === (opened.kmsKeyArn ?? '');
  const isUnchanged =
    keyType === keyTypeOf(opened) && (keyType === 'ServiceManagedKey' || isSameArn);
  const arnError =
    keyType === 'CustomerManagedKey' && !KMS_KEY_ARN_PATTERN.test(kmsKeyArn.trim())
      ? 'Enter a KMS key ARN, such as arn:aws:kms:us-east-1:<account id>:key/<key id>.'
      : null;

  function save(): void {
    setHasSubmitted(true);
    if (isUnchanged) {
      onDismiss();
      return;
    }
    if (arnError) return;
    const loaded = { keyType: opened.keyType, kmsKeyArn: opened.kmsKeyArn };
    setKey.mutate(
      keyType === 'CustomerManagedKey'
        ? { keyType, kmsKeyArn: kmsKeyArn.trim(), loaded }
        : { keyType: 'ServiceManagedKey', loaded },
      {
        onSuccess: () => {
          notify({ type: 'success', content: 'Token vault KMS key updated.' });
          onDismiss();
        },
        onError: (error) => reloadAfter(error),
      },
    );
  }

  return (
    <FormModal
      header="Edit KMS key (Token vault)"
      saving={setKey.isPending}
      onSave={save}
      onDismiss={onDismiss}
      error={saveFailure(setKey.error, 'Failed to update the token vault KMS key')}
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
        {hasChanged && (
          <ChangedElsewhereAlert setting="The KMS key">
            The token vault now uses{' '}
            {opened.kmsKeyArn ? `the key ${opened.kmsKeyArn}` : 'an AWS managed key'}. Save again to
            use the key that you chose here instead.
          </ChangedElsewhereAlert>
        )}
      </SpaceBetween>
    </FormModal>
  );
}
