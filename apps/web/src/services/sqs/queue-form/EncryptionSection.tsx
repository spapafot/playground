import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { InfoLink } from '../../../components/InfoLink';
import { DEFAULT_KMS_KEY_ID, type EncryptionKeyType } from './queue-form-model';
import type { QueueFormSectionProps } from './queue-form-types';
import { DISABLED, ENABLED, ENABLED_DISABLED_ITEMS } from './radio-options';

const KEY_TYPE_ITEMS = [
  {
    value: 'sse-sqs',
    label: 'Amazon SQS key (SSE-SQS)',
    description: 'An encryption key that Amazon SQS creates, manages, and uses for you.',
  },
  {
    value: 'sse-kms',
    label: 'AWS Key Management Service key (SSE-KMS)',
    description: 'An encryption key protected by AWS Key Management Service (AWS KMS).',
  },
];

export function EncryptionSection({ values, errors, onChange }: QueueFormSectionProps) {
  const usesKmsKey = values.encryptionEnabled && values.encryptionKeyType === 'sse-kms';

  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic="Encryption" />}
          description={
            'Amazon SQS provides in-transit encryption by default. To add at-rest encryption ' +
            'to your queue, enable server-side encryption.'
          }
        >
          Encryption
        </Header>
      }
    >
      <SpaceBetween size="l">
        <FormField label="Server-side encryption">
          <RadioGroup
            ariaLabel="Server-side encryption"
            value={values.encryptionEnabled ? ENABLED : DISABLED}
            items={ENABLED_DISABLED_ITEMS}
            onChange={({ detail }) => onChange({ encryptionEnabled: detail.value === ENABLED })}
          />
        </FormField>
        {values.encryptionEnabled && (
          <FormField label="Encryption key type">
            <RadioGroup
              ariaLabel="Encryption key type"
              value={values.encryptionKeyType}
              items={KEY_TYPE_ITEMS}
              onChange={({ detail }) =>
                onChange({ encryptionKeyType: detail.value as EncryptionKeyType })
              }
            />
          </FormField>
        )}
        {usesKmsKey && (
          <FormField
            label="KMS key"
            description="Enter a KMS key alias, key ID or key ARN."
            errorText={errors.kmsKeyId}
          >
            <Input
              value={values.kmsKeyId}
              placeholder={DEFAULT_KMS_KEY_ID}
              onChange={({ detail }) => onChange({ kmsKeyId: detail.value })}
            />
          </FormField>
        )}
      </SpaceBetween>
    </Container>
  );
}
