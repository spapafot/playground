import FormField from '@cloudscape-design/components/form-field';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { InfoLink } from '../../../components/InfoLink';
import { KmsKeyField } from '../../../components/KmsKeyField';
import { formatEncryptionType } from '../s3-format';
import type { EncryptionType } from '../s3-types';
import {
  AWS_MANAGED_KEY,
  DSSE_KMS,
  type EncryptionDraft,
  getKmsKeyError,
  SSE_KMS,
  SSE_S3,
} from './encryption-draft';

const ENCRYPTION_TYPES: EncryptionType[] = [SSE_S3, SSE_KMS, DSSE_KMS];
const ENCRYPTION_TYPE_DESCRIPTION =
  'Secure your objects with two separate layers of encryption by choosing DSSE-KMS.';
const BUCKET_KEY_DESCRIPTION =
  'Using an S3 Bucket Key for SSE-KMS reduces encryption costs by lowering calls to AWS KMS. ' +
  "S3 Bucket Keys aren't supported for DSSE-KMS.";
const BUCKET_KEY_ENABLED = 'enable';
const BUCKET_KEY_DISABLED = 'disable';

interface EncryptionFieldsProps {
  value: EncryptionDraft;
  onChange: (value: EncryptionDraft) => void;
  /** Off until the form was submitted once. */
  showErrors: boolean;
}

/** Encryption type, AWS KMS key and Bucket Key, for buckets and for objects. */
export function EncryptionFields({ value, onChange, showErrors }: EncryptionFieldsProps) {
  return (
    <SpaceBetween size="l">
      <FormField
        label="Encryption type"
        info={<InfoLink topic="Encryption type" />}
        description={ENCRYPTION_TYPE_DESCRIPTION}
      >
        <RadioGroup
          value={value.type}
          ariaLabel="Encryption type"
          items={ENCRYPTION_TYPES.map((type) => ({
            value: type,
            label: formatEncryptionType(type),
          }))}
          onChange={({ detail }) => onChange({ ...value, type: detail.value as EncryptionType })}
        />
      </FormField>
      {value.type !== SSE_S3 && (
        <KmsKeyField
          value={value.kmsKeyId}
          awsManagedKey={AWS_MANAGED_KEY}
          errorText={showErrors ? getKmsKeyError(value) : undefined}
          onChange={(kmsKeyId) => onChange({ ...value, kmsKeyId })}
        />
      )}
      {value.type === SSE_KMS && (
        <FormField label="Bucket Key" description={BUCKET_KEY_DESCRIPTION}>
          <RadioGroup
            value={value.bucketKeyEnabled ? BUCKET_KEY_ENABLED : BUCKET_KEY_DISABLED}
            ariaLabel="Bucket Key"
            items={[
              { value: BUCKET_KEY_DISABLED, label: 'Disable' },
              { value: BUCKET_KEY_ENABLED, label: 'Enable' },
            ]}
            onChange={({ detail }) =>
              onChange({ ...value, bucketKeyEnabled: detail.value === BUCKET_KEY_ENABLED })
            }
          />
        </FormField>
      )}
    </SpaceBetween>
  );
}
