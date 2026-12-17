import RadioGroup from '@cloudscape-design/components/radio-group';
import FormField from '@cloudscape-design/components/form-field';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { KmsKeyField } from '../../../components/KmsKeyField';

export type EncryptionChoiceType = 'AES256' | 'aws:kms';

export interface EncryptionChoice {
  type: EncryptionChoiceType;
  /** A key ARN, ID or alias; empty when none was chosen. */
  kmsKeyId: string;
}

export const DEFAULT_ENCRYPTION: EncryptionChoice = { type: 'AES256', kmsKeyId: '' };

/** S3 Tables and S3 Vectors take no key ID or alias. */
export const KEY_ARN_ONLY_DESCRIPTION = 'Choose a key or enter its ARN.';

export function encryptionError(encryption: EncryptionChoice): string | undefined {
  return encryption.type === 'aws:kms' && !encryption.kmsKeyId.trim()
    ? 'Choose an AWS KMS key.'
    : undefined;
}

/** The choice as the S3 area APIs take it. */
export function toEncryptionInput({ type, kmsKeyId }: EncryptionChoice) {
  return type === 'aws:kms' ? { type, kmsKeyId: kmsKeyId.trim() } : { type };
}

interface EncryptionFieldsProps {
  value: EncryptionChoice;
  onChange: (value: EncryptionChoice) => void;
  errorText?: string;
  /** Replaces the hint of the key field, for services that take no alias. */
  kmsKeyDescription?: string;
}

/** "Encryption type" with SSE-S3 and SSE-KMS, for the bucket types beside general purpose. */
export function EncryptionFields({
  value,
  onChange,
  errorText,
  kmsKeyDescription,
}: EncryptionFieldsProps) {
  return (
    <SpaceBetween size="l">
      <FormField label="Encryption type">
        <RadioGroup
          value={value.type}
          onChange={({ detail }) =>
            onChange({ ...value, type: detail.value as EncryptionChoiceType })
          }
          items={[
            {
              value: 'AES256',
              label: 'Server-side encryption with Amazon S3 managed keys (SSE-S3)',
            },
            {
              value: 'aws:kms',
              label: 'Server-side encryption with AWS Key Management Service keys (SSE-KMS)',
            },
          ]}
        />
      </FormField>
      {value.type === 'aws:kms' && (
        <KmsKeyField
          value={value.kmsKeyId}
          onChange={(kmsKeyId) => onChange({ ...value, kmsKeyId })}
          errorText={errorText}
          {...(kmsKeyDescription ? { description: kmsKeyDescription } : {})}
        />
      )}
    </SpaceBetween>
  );
}
