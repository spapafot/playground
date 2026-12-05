import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';

import { InfoLink } from '../../../components/InfoLink';
import { DEFAULT_REGION } from '../../../config';
import { formatRegion } from '../../../utils/format';
import { BUCKET_NAME_CONSTRAINT } from './bucket-name-validation';

const GENERAL_PURPOSE_TYPE = 'general-purpose';
const GLOBAL_NAMESPACE = 'global';
const TILE_COLUMNS = 2;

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
        <FormField label="Bucket type" info={<InfoLink topic="Bucket type" />} stretch>
          <Tiles
            value={GENERAL_PURPOSE_TYPE}
            columns={TILE_COLUMNS}
            ariaLabel="Bucket type"
            items={[
              {
                value: GENERAL_PURPOSE_TYPE,
                label: 'General purpose',
                description:
                  'Recommended for most use cases and access patterns. General purpose ' +
                  'buckets are the original S3 bucket type. They allow a mix of storage ' +
                  'classes that redundantly store objects across multiple Availability Zones.',
              },
              {
                value: 'directory',
                label: 'Directory',
                description:
                  'Recommended for specialized low-latency use cases supported by AWS ' +
                  'Availability Zones or data residency use cases supported by AWS Local Zones.',
                disabled: true,
              },
            ]}
          />
        </FormField>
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
