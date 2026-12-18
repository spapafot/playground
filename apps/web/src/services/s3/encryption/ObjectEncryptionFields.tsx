import Alert from '@cloudscape-design/components/alert';
import FormField from '@cloudscape-design/components/form-field';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { EncryptionFields } from './EncryptionFields';
import type { ObjectEncryptionDraft } from './object-encryption';

export const ENCRYPTION_DESCRIPTION = 'Server-side encryption protects data at rest.';
const BUCKET_DEFAULT = 'default';
const SPECIFIED = 'specified';

interface EncryptionWording {
  /** Completes "are used to encrypt ..." and "is used to encrypt ...". */
  storing: string;
  beforeStoring: string;
  /** Completes "when you ...". */
  action: string;
  failure: string;
}

const OBJECTS_WORDING: Pick<EncryptionWording, 'storing' | 'beforeStoring'> = {
  storing: 'objects when storing them',
  beforeStoring: 'objects before storing them',
};

/** The console words the same choice for what is being written. */
const WORDINGS: Record<'upload' | 'edit' | 'folder', EncryptionWording> = {
  upload: { ...OBJECTS_WORDING, action: 'upload objects', failure: 'uploads will fail' },
  edit: { ...OBJECTS_WORDING, action: 'edit objects', failure: 'the action will fail' },
  folder: {
    storing: 'the folder object when storing it',
    beforeStoring: 'the folder object before storing it',
    action: 'create a folder',
    failure: 'folder creation will fail',
  },
};

interface ObjectEncryptionFieldsProps {
  value: ObjectEncryptionDraft;
  onChange: (value: ObjectEncryptionDraft) => void;
  purpose: keyof typeof WORDINGS;
  showErrors: boolean;
  /** See EncryptionFields. */
  isDirectoryBucket: boolean;
}

/** "Server-side encryption" of objects: the bucket's default or an encryption key. */
export function ObjectEncryptionFields({
  value,
  onChange,
  purpose,
  showErrors,
  isDirectoryBucket,
}: ObjectEncryptionFieldsProps) {
  const wording = WORDINGS[purpose];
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
                `The bucket settings for default encryption are used to encrypt ${wording.storing} ` +
                'in Amazon S3.',
            },
            {
              value: SPECIFIED,
              label: 'Specify an encryption key',
              description:
                `The specified encryption key is used to encrypt ${wording.beforeStoring} in ` +
                'Amazon S3.',
            },
          ]}
          onChange={({ detail }) => onChange({ ...value, isSpecified: detail.value === SPECIFIED })}
        />
      </FormField>
      <Alert type="warning">
        If your bucket policy requires objects to be encrypted with a specific encryption key, you
        must specify the same encryption key when you {wording.action}. Otherwise, {wording.failure}
        .
      </Alert>
      {value.isSpecified && (
        <EncryptionFields
          value={value.encryption}
          onChange={(encryption) => onChange({ ...value, encryption })}
          showErrors={showErrors}
          isDirectoryBucket={isDirectoryBucket}
        />
      )}
    </SpaceBetween>
  );
}
