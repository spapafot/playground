import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { CopyableValue } from '../../../components/CopyableValue';
import { downloadTextFile } from '../../../utils/download-text-file';
import { SecretValue } from '../components/SecretValue';
import { buildCredentialsCsv } from './credentials-model';

const SIGN_IN_DETAIL_COLUMNS = 2;

export function downloadConsoleCredentials(userName: string, password: string): void {
  downloadTextFile(
    `${userName}_credentials.csv`,
    buildCredentialsCsv({ 'User name': userName, Password: password }),
    'text/csv',
  );
}

/** "User name" and the masked "Console password". */
export function ConsoleSignInPairs({ userName, password }: { userName: string; password: string }) {
  return (
    <KeyValuePairs
      columns={SIGN_IN_DETAIL_COLUMNS}
      items={[
        { label: 'User name', value: <CopyableValue label="User name" value={userName} /> },
        {
          label: 'Console password',
          value: <SecretValue label="Console password" value={password} />,
        },
      ]}
    />
  );
}

interface ConsoleSignInDetailsModalProps {
  userName: string;
  password: string;
  onDismiss: () => void;
}

/** Shown once after a password is set (built without a capture); the password is not kept. */
export function ConsoleSignInDetailsModal({
  userName,
  password,
  onDismiss,
}: ConsoleSignInDetailsModalProps) {
  return (
    <Modal
      visible
      header="Console sign-in details"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              iconName="download"
              onClick={() => downloadConsoleCredentials(userName, password)}
            >
              Download .csv file
            </Button>
            <Button variant="primary" onClick={onDismiss}>
              Close
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="l">
        <Alert type="info">
          This is the only time that the password can be viewed or downloaded. You can set a new
          password at any time.
        </Alert>
        <ConsoleSignInPairs userName={userName} password={password} />
      </SpaceBetween>
    </Modal>
  );
}
