import FormField from '@cloudscape-design/components/form-field';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { KmsKeyField } from '../../../components/KmsKeyField';
import { getTableEncryptionError, type TableEncryptionDraft } from './table-encryption-draft';

interface TableEncryptionFieldsProps {
  value: TableEncryptionDraft;
  onChange: (value: TableEncryptionDraft) => void;
  showErrors: boolean;
}

/** The encryption of one metadata table, which is fixed once the table exists. */
export function TableEncryptionFields({ value, onChange, showErrors }: TableEncryptionFieldsProps) {
  return (
    <SpaceBetween size="l">
      <FormField
        label="Server-side encryption"
        description="You can't change the encryption of a metadata table after it is created."
      >
        <RadioGroup
          value={value.type}
          items={[
            {
              value: 'default',
              label: "Don't specify encryption type",
              description: 'The table uses the encryption of the AWS managed table bucket.',
            },
            {
              value: 'AES256',
              label: 'Server-side encryption with Amazon S3 managed keys (SSE-S3)',
            },
            {
              value: 'aws:kms',
              label: 'Server-side encryption with AWS Key Management Service keys (SSE-KMS)',
            },
          ]}
          onChange={({ detail }) =>
            onChange({ ...value, type: detail.value as TableEncryptionDraft['type'] })
          }
        />
      </FormField>
      {value.type === 'aws:kms' && (
        <KmsKeyField
          value={value.kmsKeyArn}
          errorText={showErrors ? getTableEncryptionError(value) : undefined}
          onChange={(kmsKeyArn) => onChange({ ...value, kmsKeyArn })}
        />
      )}
    </SpaceBetween>
  );
}
