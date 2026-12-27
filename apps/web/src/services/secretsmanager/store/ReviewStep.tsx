import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { JsonBlock } from '../../../components/JsonBlock';
import { EMPTY_VALUE } from '../../../config';
import { formatRotationDraftSchedule } from '../rotation-form';
import { formatJsonForDisplay } from '../secret-value';
import {
  formatEncryptionKey,
  lambdaFunctionName,
  secretNameFromArn,
} from '../secretsmanager-format';
import { useEncryptionKeys } from '../secretsmanager-queries';
import {
  adminSecretArnOf,
  formatDescription,
  formatReplicationLines,
  formatTagLines,
  secretTypeLabel,
  type StoreSecretForm,
} from './store-secret-model';

const REVIEW_COLUMNS = 2;
export const REVIEW_CONTAINER_TEST_ID = 'review-container';

function Lines({ lines }: { lines: readonly string[] }) {
  if (lines.length === 0) return <>{EMPTY_VALUE}</>;
  return (
    <SpaceBetween size="xxxs">
      {lines.map((line) => (
        <Box key={line} variant="span" display="block">
          {line}
        </Box>
      ))}
    </SpaceBetween>
  );
}

/** Step 4 as captured (10), each value "-" when unset; the console's sample code is left out. */
export function ReviewStep({ form }: { form: StoreSecretForm }) {
  const { data: keys } = useEncryptionKeys();
  const { rotation } = form;
  const adminSecretArn = adminSecretArnOf(form);

  return (
    <SpaceBetween size="l">
      <Container
        data-testid={REVIEW_CONTAINER_TEST_ID}
        header={<Header variant="h2">Secret type</Header>}
      >
        <KeyValuePairs
          columns={REVIEW_COLUMNS}
          items={[
            { label: 'Secret type', value: secretTypeLabel(form.secretType) },
            { label: 'Encryption key', value: formatEncryptionKey(form.kmsKeyId, keys) },
          ]}
        />
      </Container>
      <Container
        data-testid={REVIEW_CONTAINER_TEST_ID}
        header={<Header variant="h2">Secret configuration</Header>}
      >
        <KeyValuePairs
          columns={REVIEW_COLUMNS}
          items={[
            { label: 'Secret name', value: form.name.trim() },
            { label: 'Description', value: formatDescription(form.description) },
            { label: 'Tags', value: <Lines lines={formatTagLines(form.tags)} /> },
            {
              label: 'Resource permissions',
              value: form.policy ? (
                <JsonBlock text={formatJsonForDisplay(form.policy)} label="Resource permissions" />
              ) : (
                EMPTY_VALUE
              ),
            },
            {
              label: 'Secret replication',
              value: <Lines lines={formatReplicationLines(form.replicas)} />,
            },
          ]}
        />
      </Container>
      <Container
        data-testid={REVIEW_CONTAINER_TEST_ID}
        header={<Header variant="h2">Rotation schedule</Header>}
      >
        <KeyValuePairs
          columns={REVIEW_COLUMNS}
          items={[
            { label: 'Automatic rotation', value: rotation.enabled ? 'Enabled' : 'Disabled' },
            { label: 'Rotation schedule', value: formatRotationDraftSchedule(rotation) },
          ]}
        />
      </Container>
      <Container
        data-testid={REVIEW_CONTAINER_TEST_ID}
        header={<Header variant="h2">Rotation function</Header>}
      >
        <KeyValuePairs
          columns={REVIEW_COLUMNS}
          items={[
            {
              label: 'Lambda rotation function',
              value: rotation.enabled ? lambdaFunctionName(rotation.lambdaArn) : EMPTY_VALUE,
            },
            {
              label: 'Secret that performs rotation',
              value: adminSecretArn ? secretNameFromArn(adminSecretArn) : EMPTY_VALUE,
            },
          ]}
        />
      </Container>
    </SpaceBetween>
  );
}
