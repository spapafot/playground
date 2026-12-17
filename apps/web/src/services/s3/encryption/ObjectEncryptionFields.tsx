import Alert from '@cloudscape-design/components/alert';
import FormField from '@cloudscape-design/components/form-field';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { EncryptionFields } from './EncryptionFields';
import type { ObjectEncryptionDraft } from './object-encryption';

export const ENCRYPTION_DESCRIPTION = 'Server-side encryption protects data at rest.';
const BUCKET_DEFAULT = 'default';
const SPECIFIED = 'specified';

interface ObjectEncryptionFieldsProps {
  value: ObjectEncryptionDraft;
  onChange: (value: ObjectEncryptionDraft) => void;
  /** What is being written, for example "upload objects". */
  writeAction: string;
  showErrors: boolean;
}

/** "Server-side encryption" of objects: the bucket's default or an encryption key. */
export function ObjectEncryptionFields({
  value,
  onChange,
  writeAction,
  showErrors,
}: ObjectEncryptionFieldsProps) {
  return (
    <SpaceBetween size="l">
      <FormField label="Server-side encryption">
        <RadioGroup
          value={value.isSpecified ? SPECIFIED : BUCKET_DEFAULT}
          items={[
            {
              value: BUCKET_DEFAULT,
              label: "Don't specify an encryption key",
              description:
                'The bucket settings for default encryption are used to encrypt objects when ' +
                'storing them in Amazon S3.',
            },
            {
              value: SPECIFIED,
              label: 'Specify an encryption key',
              description:
                'The specified encryption key is used to encrypt objects before storing them in ' +
                'Amazon S3.',
            },
          ]}
          onChange={({ detail }) => onChange({ ...value, isSpecified: detail.value === SPECIFIED })}
        />
      </FormField>
      <Alert type="warning">
        If your bucket policy requires objects to be encrypted with a specific encryption key, you
        must specify the same encryption key when you {writeAction}. Otherwise, the action will
        fail.
      </Alert>
      {value.isSpecified && (
        <EncryptionFields
          value={value.encryption}
          onChange={(encryption) => onChange({ ...value, encryption })}
          showErrors={showErrors}
        />
      )}
    </SpaceBetween>
  );
}
