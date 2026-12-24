import FormField from '@cloudscape-design/components/form-field';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Toggle from '@cloudscape-design/components/toggle';
import { useState } from 'react';

import { dialogFailure } from '../../../../components/dialog-failure';
import { FormModal } from '../../../../components/FormModal';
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
  const passwordError = hasSubmitted ? validatePassword(password, policy) : undefined;

  function save(): void {
    setHasSubmitted(true);
    if (validatePassword(password, policy)) return;
    setPassword.mutate(
      { password, permanent },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Password for user ${userLabel} set.` });
          onDismiss();
        },
      },
    );
  }

  return (
    <FormModal
      header="Set password"
      saveLabel="Set password"
      saving={setPassword.isPending}
      error={dialogFailure(setPassword.error, `Failed to set the password of ${userLabel}`)}
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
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
    </FormModal>
  );
}
