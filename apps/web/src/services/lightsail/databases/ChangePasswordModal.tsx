import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { DoubleClickGuard } from '../../../components/DoubleClickGuard';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { passwordConstraint, passwordError, type DatabaseEngine } from './databases-format';
import { useUpdateDatabase } from './databases-queries';

type PasswordChoice = 'generate' | 'specify';

interface ChangePasswordModalProps {
  databaseName: string;
  engine: DatabaseEngine;
  onClose: () => void;
}

/** "Change password" on the Connect tab (built without a capture): rotate or set a password. */
export function ChangePasswordModal({ databaseName, engine, onClose }: ChangePasswordModalProps) {
  const [choice, setChoice] = useState<PasswordChoice>('generate');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [isSubmitted, setSubmitted] = useState(false);
  const updateDatabase = useUpdateDatabase();
  const { notify } = useNotifications();
  const reportError = useReportError();

  const isSpecified = choice === 'specify';
  const passwordProblem = isSpecified ? passwordError(password, engine) : null;
  const confirmationProblem =
    isSpecified && confirmation !== password ? "The passwords don't match." : null;

  function save(): void {
    setSubmitted(true);
    if (passwordProblem || confirmationProblem) return;
    updateDatabase.mutate(
      {
        name: databaseName,
        changes: isSpecified
          ? { masterUserPassword: password }
          : { rotateMasterUserPassword: true },
      },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Changed the password of ${databaseName}.` });
          onClose();
        },
        onError: (error) => reportError(error, `Failed to change the password of ${databaseName}`),
      },
    );
  }

  return (
    <Modal
      visible
      header="Change password"
      onDismiss={onClose}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onClose}>
              Cancel
            </Button>
            <DoubleClickGuard>
              <Button variant="primary" loading={updateDatabase.isPending} onClick={save}>
                Change password
              </Button>
            </DoubleClickGuard>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="m">
        <RadioGroup
          value={choice}
          onChange={({ detail }) => setChoice(detail.value as PasswordChoice)}
          items={[
            {
              value: 'generate',
              label: 'Create a strong password for me',
              description: 'Lightsail replaces the password with a new random one.',
            },
            { value: 'specify', label: 'Specify a new password' },
          ]}
        />
        {isSpecified && (
          <SpaceBetween size="m">
            <FormField
              label="New password"
              constraintText={passwordConstraint(engine)}
              errorText={isSubmitted ? passwordProblem : null}
            >
              <Input
                type="password"
                value={password}
                onChange={({ detail }) => setPassword(detail.value)}
              />
            </FormField>
            <FormField
              label="Confirm new password"
              errorText={isSubmitted ? confirmationProblem : null}
            >
              <Input
                type="password"
                value={confirmation}
                onChange={({ detail }) => setConfirmation(detail.value)}
              />
            </FormField>
          </SpaceBetween>
        )}
      </SpaceBetween>
    </Modal>
  );
}
