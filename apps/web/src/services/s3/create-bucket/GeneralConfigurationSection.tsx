import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { InfoLink } from '../../../components/InfoLink';
import { DEFAULT_REGION } from '../../../config';
import { formatRegion } from '../../../utils/format';
import { BUCKET_NAME_CONSTRAINT } from './bucket-name-validation';
import { BucketTypeTiles } from './BucketTypeTiles';

const GLOBAL_NAMESPACE = 'global';

interface GeneralConfigurationSectionProps {
  bucketName: string;
  bucketNameError: string | null;
  onBucketNameChange: (bucketName: string) => void;
  onBucketNameBlur: () => void;
}

export function GeneralConfigurationSection({
  bucketName,
  bucketNameError,
  onBucketNameChange,
  onBucketNameBlur,
}: GeneralConfigurationSectionProps) {
  return (
    <Container header={<Header variant="h2">General configuration</Header>}>
      <SpaceBetween size="l">
        <FormField label="AWS Region">{formatRegion(DEFAULT_REGION)}</FormField>
        <BucketTypeTiles value="general-purpose" />
        <FormField
          label="Bucket namespace"
          description="Choose the namespace where you want to create your bucket."
        >
          <RadioGroup
            value={GLOBAL_NAMESPACE}
            ariaLabel="Bucket namespace"
            items={[
              {
                value: GLOBAL_NAMESPACE,
                label: 'Global namespace',
                description:
                  'By default, S3 creates general purpose buckets in the global namespace.',
                disabled: true,
              },
              {
                value: 'account-regional',
                label: 'Account Regional namespace (recommended)',
                description:
                  'General purpose buckets created in your account Regional namespace are ' +
                  'unique to your account. These buckets can never be created by another AWS ' +
                  'account.',
                disabled: true,
              },
            ]}
          />
        </FormField>
        <FormField
          label="Bucket name"
          info={<InfoLink topic="Bucket name" />}
          constraintText={BUCKET_NAME_CONSTRAINT}
          errorText={bucketNameError}
        >
          <Input
            value={bucketName}
            placeholder="amzn-s3-demo-bucket"
            ariaRequired
            autoComplete={false}
            spellcheck={false}
            onChange={({ detail }) => onBucketNameChange(detail.value)}
            onBlur={onBucketNameBlur}
          />
        </FormField>
        <FormField
          label={
            <>
              Copy settings from existing bucket - <i>optional</i>
            </>
          }
          description="Only the bucket settings in the following configuration are copied."
          constraintText="Format: s3://bucket/prefix"
        >
          <Button disabled>Choose bucket</Button>
        </FormField>
      </SpaceBetween>
    </Container>
  );
}
