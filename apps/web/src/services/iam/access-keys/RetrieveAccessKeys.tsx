import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';

import { CopyableValue } from '../../../components/CopyableValue';
import { InfoLink } from '../../../components/InfoLink';
import type { CreatedAccessKey } from '../iam-types';
import { accessKeysCsvFileName, buildAccessKeysCsv } from './access-key-model';

const MASKED_SECRET = '****************';
const BEST_PRACTICES = [
  'Never store your access key in plain text, in a code repository, or in code.',
  'Disable or delete access key when no longer needed.',
  'Enable least-privilege permissions.',
  'Rotate access keys regularly.',
];

function downloadCsv(accessKey: CreatedAccessKey): void {
  const blob = new Blob([buildAccessKeysCsv(accessKey)], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = accessKeysCsvFileName(accessKey.userName);
  anchor.click();
  URL.revokeObjectURL(url);
}

function SecretCell({ secretAccessKey }: { secretAccessKey: string }) {
  const [isShown, setIsShown] = useState(false);
  return (
    <SpaceBetween direction="horizontal" size="xs">
      <CopyableValue label="Secret access key" value={secretAccessKey}>
        {isShown ? secretAccessKey : MASKED_SECRET}
      </CopyableValue>
      <Button variant="inline-link" onClick={() => setIsShown((shown) => !shown)}>
        {isShown ? 'Hide' : 'Show'}
      </Button>
    </SpaceBetween>
  );
}

interface RetrieveAccessKeysProps {
  accessKey: CreatedAccessKey;
  onDone: () => void;
}

/**
 * Step 3 of Create access key (built without a capture). The secret exists only in this
 * component's props: it is shown once and never stored.
 */
export function RetrieveAccessKeys({ accessKey, onDone }: RetrieveAccessKeysProps) {
  return (
    <Form
      header={
        <Header variant="h1" info={<InfoLink topic="Retrieve access keys" />}>
          Retrieve access keys
        </Header>
      }
      actions={
        <SpaceBetween direction="horizontal" size="xs">
          <Button iconName="download" onClick={() => downloadCsv(accessKey)}>
            Download .csv file
          </Button>
          <Button variant="primary" onClick={onDone}>
            Done
          </Button>
        </SpaceBetween>
      }
    >
      <SpaceBetween size="l">
        <Alert type="success" header="Access key created">
          This is the only time that the secret access key can be viewed or downloaded. You cannot
          recover it later. However, you can create a new access key any time.
        </Alert>
        <Table
          variant="container"
          header={<Header variant="h2">Access key</Header>}
          items={[accessKey]}
          trackBy="accessKeyId"
          columnDefinitions={[
            {
              id: 'accessKeyId',
              header: 'Access key',
              cell: (key) => <CopyableValue label="Access key" value={key.accessKeyId} />,
            },
            {
              id: 'secretAccessKey',
              header: 'Secret access key',
              cell: (key) => <SecretCell secretAccessKey={key.secretAccessKey} />,
            },
          ]}
        />
        <Container header={<Header variant="h2">Access key best practices</Header>}>
          <Box variant="div">
            <ul>
              {BEST_PRACTICES.map((practice) => (
                <li key={practice}>{practice}</li>
              ))}
            </ul>
          </Box>
        </Container>
      </SpaceBetween>
    </Form>
  );
}
