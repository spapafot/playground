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

const PAIR_COLUMNS = 2;

/** "Password" reads "password" mid-sentence, while an acronym such as "API key" stays. */
function inSentence(label: string): string {
  return /^[A-Z]{2}/.test(label) ? label : label.charAt(0).toLowerCase() + label.slice(1);
}

interface NewCredentialModalProps {
  title: string;
  /** The label of the user name, or null for an API key, which has none. */
  userNameLabel: string | null;
  userName: string;
  secretLabel: string;
  secret: string;
  fileName: string;
  onDismiss: () => void;
}

/** Shows a generated password or API key once (built without a capture); it is not kept. */
export function NewCredentialModal({
  title,
  userNameLabel,
  userName,
  secretLabel,
  secret,
  fileName,
  onDismiss,
}: NewCredentialModalProps) {
  const csvColumns = userNameLabel
    ? { [userNameLabel]: userName, [secretLabel]: secret }
    : { [secretLabel]: secret };
  return (
    <Modal
      visible
      header={title}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              iconName="download"
              onClick={() =>
                downloadTextFile(fileName, buildCredentialsCsv(csvColumns), 'text/csv')
              }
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
          This is the only time that the {inSentence(secretLabel)} can be viewed or downloaded. You
          cannot recover it later. However, you can reset or create new credentials at any time.
        </Alert>
        <KeyValuePairs
          columns={PAIR_COLUMNS}
          items={[
            ...(userNameLabel
              ? [
                  {
                    label: userNameLabel,
                    value: <CopyableValue label={userNameLabel} value={userName} />,
                  },
                ]
              : []),
            { label: secretLabel, value: <SecretValue label={secretLabel} value={secret} /> },
          ]}
        />
      </SpaceBetween>
    </Modal>
  );
}
