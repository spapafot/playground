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
const KMS_KEY_ARN_PATTERN = /^arn:aws[a-z-]*:kms:[a-z0-9-]+:\d{12}:key\/[A-Za-z0-9-]+$/;

/** isKeyArnOnly is for S3 Tables and S3 Vectors, which refuse an alias or a key ID. */
export function encryptionError(
  encryption: EncryptionChoice,
  isKeyArnOnly = false,
): string | undefined {
  if (encryption.type !== 'aws:kms') return undefined;
  const keyId = encryption.kmsKeyId.trim();
  if (!keyId) return 'Choose an AWS KMS key.';
  if (isKeyArnOnly && !KMS_KEY_ARN_PATTERN.test(keyId)) {
    return "Enter the ARN of the key. An alias or a key ID isn't accepted here.";
  }
  return undefined;
}

/** The choice as the S3 area APIs take it. */
export function toEncryptionInput({ type, kmsKeyId }: EncryptionChoice) {
  return type === 'aws:kms' ? { type, kmsKeyId: kmsKeyId.trim() } : { type };
}

interface EncryptionFieldsProps {
  value: EncryptionChoice;
  onChange: (value: EncryptionChoice) => void;
  errorText?: string;
  /** For services that take a key by its ARN only, which the key field's hint then says. */
  isKeyArnOnly?: boolean;
}

/** "Encryption type" with SSE-S3 and SSE-KMS, for the bucket types beside general purpose. */
export function EncryptionFields({
  value,
  onChange,
  errorText,
  isKeyArnOnly = false,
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
          {...(isKeyArnOnly ? { description: KEY_ARN_ONLY_DESCRIPTION } : {})}
        />
      )}
    </SpaceBetween>
  );
}
