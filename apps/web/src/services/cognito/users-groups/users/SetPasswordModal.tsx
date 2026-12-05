import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Toggle from '@cloudscape-design/components/toggle';
import { useState } from 'react';

import type { ApiError } from '../../../../api/client';
import { useNotifications } from '../../../../shell/notifications';
import type { PasswordPolicy } from '../../cognito-types';
import { PasswordField } from '../components/PasswordField';
import { describePasswordPolicy, validatePassword } from '../password-policy';
import { useSetUserPassword } from '../users-groups-queries';

interface SetPasswordModalProps {
  poolId: string;
  userName: string;
  userLabel: string;
  policy: PasswordPolicy;
  onDismiss: () => void;
}

/** "Set password" (built without a capture): AdminSetUserPassword. Mount it while open. */
export function SetPasswordModal({
  poolId,
  userName,
  userLabel,
  policy,
  onDismiss,
}: SetPasswordModalProps) {
  const { notify } = useNotifications();
  const setPassword = useSetUserPassword(poolId, userName);
  const [password, setPasswordValue] = useState('');
  const [permanent, setPermanent] = useState(false);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  // The flash area sits behind the modal's overlay, so a refusal (a reused password, for
  // example) is shown inside the dialog
  const [failure, setFailure] = useState<ApiError | null>(null);
  const passwordError = hasSubmitted ? validatePassword(password, policy) : undefined;

  function save(): void {
    setHasSubmitted(true);
    if (validatePassword(password, policy)) return;
    setFailure(null);
    setPassword.mutate(
      { password, permanent },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Password for user ${userLabel} set.` });
          onDismiss();
        },
        onError: (error) => setFailure(error),
      },
    );
  }

  return (
    <Modal
      visible
      header="Set password"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={setPassword.isPending} onClick={save}>
              Set password
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="l">
        {failure && (
          <Alert type="error" header={`Failed to set the password of ${userLabel}`}>
            {failure.message}
          </Alert>
        )}
        <PasswordField
          label="Password"
          value={password}
          constraintText={describePasswordPolicy(policy)}
          errorText={passwordError}
          onChange={setPasswordValue}
        />
        <FormField
          label="Permanent password"
          description="A temporary password must be changed at the next sign-in. A permanent password confirms the user."
        >
          <Toggle checked={permanent} onChange={({ detail }) => setPermanent(detail.checked)}>
            Set as a permanent password
          </Toggle>
        </FormField>
      </SpaceBetween>
    </Modal>
  );
}
