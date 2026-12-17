import Box from '@cloudscape-design/components/box';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';

import '../s3-pages.css';

import { InfoLink } from '../../../components/InfoLink';
import type { BucketNamespace } from '../s3-types';
import { REGIONAL_NAME_SUFFIX } from './bucket-draft';
import { BUCKET_NAME_CONSTRAINT } from './bucket-name-validation';

const REGIONAL_NAME_CONSTRAINT =
  'S3 adds your account ID and the Region to the prefix. The whole name must be 3 to 63 ' +
  'characters and begin with a letter or number. Valid characters are a-z, 0-9, periods (.), ' +
  'and hyphens (-).';

export interface BucketNameFieldsProps {
  namespace: BucketNamespace;
  onNamespaceChange: (namespace: BucketNamespace) => void;
  bucketName: string;
  bucketNameError: string | null;
  onBucketNameChange: (bucketName: string) => void;
  onBucketNameBlur: () => void;
}

/** "Bucket namespace" and the name, which is a prefix in the account Regional namespace. */
export function BucketNameFields({
  namespace,
  onNamespaceChange,
  bucketName,
  bucketNameError,
  onBucketNameChange,
  onBucketNameBlur,
}: BucketNameFieldsProps) {
  const isRegional = namespace === 'account-regional';
  const label = isRegional ? 'Bucket name prefix' : 'Bucket name';
  return (
    <SpaceBetween size="l">
      <FormField
        label="Bucket namespace"
        description="Choose the namespace where you want to create your bucket."
      >
        <RadioGroup
          value={namespace}
          ariaLabel="Bucket namespace"
          items={[
            {
              value: 'global',
              label: 'Global namespace',
              description:
                'By default, S3 creates general purpose buckets in the global namespace.',
            },
            {
              value: 'account-regional',
              label: 'Account Regional namespace (recommended)',
              description:
                'General purpose buckets created in your account Regional namespace are unique ' +
                'to your account. These buckets can never be created by another AWS account.',
            },
          ]}
          onChange={({ detail }) => onNamespaceChange(detail.value as BucketNamespace)}
        />
      </FormField>
      <FormField
        label={label}
        info={<InfoLink topic="Bucket name" />}
        constraintText={isRegional ? REGIONAL_NAME_CONSTRAINT : BUCKET_NAME_CONSTRAINT}
        errorText={bucketNameError}
      >
        <div className="s3-suffixed-input">
          <div className="s3-suffixed-input__field">
            <Input
              value={bucketName}
              ariaLabel={label}
              placeholder="amzn-s3-demo-bucket"
              ariaRequired
              autoComplete={false}
              spellcheck={false}
              onChange={({ detail }) => onBucketNameChange(detail.value)}
              onBlur={onBucketNameBlur}
            />
          </div>
          {isRegional && <Box color="text-body-secondary">{REGIONAL_NAME_SUFFIX}</Box>}
        </div>
      </FormField>
    </SpaceBetween>
  );
}
