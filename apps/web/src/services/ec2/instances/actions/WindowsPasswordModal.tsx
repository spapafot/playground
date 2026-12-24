import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FileInput from '@cloudscape-design/components/file-input';
import FormField from '@cloudscape-design/components/form-field';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Spinner from '@cloudscape-design/components/spinner';
import Textarea from '@cloudscape-design/components/textarea';
import { useState, type ReactNode } from 'react';

import { CopyableValue } from '../../../../components/CopyableValue';
import { formatValue } from '../../ec2-format';
import { usePasswordData } from '../instances-queries';
import type { InstanceSummary } from '../instances-types';
import { decryptWindowsPassword } from '../windows-password';

const HEADER = 'Get Windows password';
const PRIVATE_KEY_ROWS = 8;
const ADMINISTRATOR_NAME = 'Administrator';

interface WindowsPasswordModalProps {
  instance: InstanceSummary;
  onDismiss: () => void;
}

function PasswordModalFrame({
  action,
  dismissLabel,
  onDismiss,
  children,
}: {
  action?: ReactNode;
  dismissLabel: string;
  onDismiss: () => void;
  children: ReactNode;
}) {
  return (
    <Modal
      visible
      header={HEADER}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant={action ? 'link' : 'primary'} onClick={onDismiss}>
              {dismissLabel}
            </Button>
            {action}
          </SpaceBetween>
        </Box>
      }
    >
      {children}
    </Modal>
  );
}

interface PrivateKeyFormProps extends WindowsPasswordModalProps {
  encryptedPassword: string;
  onDecrypted: (password: string) => void;
}

function PrivateKeyForm({
  instance,
  encryptedPassword,
  onDecrypted,
  onDismiss,
}: PrivateKeyFormProps) {
  const [files, setFiles] = useState<File[]>([]);
  const [privateKey, setPrivateKey] = useState('');
  const [error, setError] = useState<string>();

  async function chooseFile(chosen: File[]): Promise<void> {
    setFiles(chosen);
    const [file] = chosen;
    if (!file) return;
    setPrivateKey(await file.text());
    setError(undefined);
  }

  function decrypt(): void {
    try {
      onDecrypted(decryptWindowsPassword(encryptedPassword, privateKey));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Failed to decrypt the password.');
    }
  }

  return (
    <PasswordModalFrame
      dismissLabel="Cancel"
      onDismiss={onDismiss}
      action={
        <Button variant="primary" onClick={decrypt}>
          Decrypt password
        </Button>
      }
    >
      <SpaceBetween size="l">
        <KeyValuePairs
          columns={2}
          items={[
            { label: 'Instance ID', value: instance.instanceId },
            { label: 'Key pair associated with this instance', value: instance.keyName },
          ]}
        />
        <FormField
          label="Private key"
          description="Choose the private key file of the key pair, or paste its contents."
          constraintText="The key is used in this browser only. It is not sent or saved."
          errorText={error}
          controlId="windows-password-private-key"
        >
          <SpaceBetween size="xs">
            {/* Without a field of its own, the input would take the ID of the text area */}
            <FormField>
              <FileInput
                value={files}
                accept=".pem"
                ariaLabel="Choose a private key file"
                onChange={({ detail }) => void chooseFile(detail.value)}
              >
                Upload private key file
              </FileInput>
            </FormField>
            <Textarea
              controlId="windows-password-private-key"
              value={privateKey}
              rows={PRIVATE_KEY_ROWS}
              placeholder="-----BEGIN RSA PRIVATE KEY-----"
              spellcheck={false}
              autoComplete={false}
              onChange={({ detail }) => {
                setPrivateKey(detail.value);
                setError(undefined);
              }}
            />
          </SpaceBetween>
        </FormField>
      </SpaceBetween>
    </PasswordModalFrame>
  );
}

/** "Get Windows password": the password is decrypted here with the key pair's private key. */
export function WindowsPasswordModal({ instance, onDismiss }: WindowsPasswordModalProps) {
  const passwordData = usePasswordData(instance.instanceId);
  const [password, setPassword] = useState<string>();
  const encryptedPassword = passwordData.data?.encryptedPassword;

  if (password !== undefined) {
    return (
      <PasswordModalFrame dismissLabel="Close" onDismiss={onDismiss}>
        <SpaceBetween size="l">
          <Alert type="success">Password decrypted.</Alert>
          <KeyValuePairs
            columns={2}
            items={[
              { label: 'Instance ID', value: instance.instanceId },
              { label: 'Private IP address', value: formatValue(instance.privateIpAddress) },
              {
                label: 'User name',
                value: <CopyableValue label="User name" value={ADMINISTRATOR_NAME} />,
              },
              { label: 'Password', value: <CopyableValue label="Password" value={password} /> },
            ]}
          />
        </SpaceBetween>
      </PasswordModalFrame>
    );
  }
  if (encryptedPassword) {
    return (
      <PrivateKeyForm
        instance={instance}
        encryptedPassword={encryptedPassword}
        onDecrypted={setPassword}
        onDismiss={onDismiss}
      />
    );
  }
  return (
    <PasswordModalFrame dismissLabel="Close" onDismiss={onDismiss}>
      {passwordData.isPending && (
        <Box textAlign="center">
          <Spinner size="large" />
        </Box>
      )}
      {passwordData.error && (
        <Alert type="error" header="Failed to get the Windows password">
          {passwordData.error.message}
        </Alert>
      )}
      {passwordData.data && (
        <Alert type="info">
          {instance.keyName
            ? 'The password is not available yet. Wait a few minutes after the launch, then try again.'
            : 'The instance was launched without a key pair, so it has no password to decrypt.'}
        </Alert>
      )}
    </PasswordModalFrame>
  );
}
