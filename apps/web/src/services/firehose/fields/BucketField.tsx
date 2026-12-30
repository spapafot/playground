import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { BucketBrowser } from '../../../components/S3LocationField';
import { s3Paths } from '../../s3/s3-paths';
import { FIREHOSE_SERVICE_ID } from '../firehose-queries';

interface BucketFieldProps {
  label: string;
  /** As "s3://bucket". */
  value: string;
  errorText?: string;
  onChange: (uri: string) => void;
}

export function BucketField({ label, value, errorText, onChange }: BucketFieldProps) {
  const [isBrowsing, setIsBrowsing] = useState(false);
  return (
    <FormField
      label={label}
      constraintText="Format: s3://bucket"
      errorText={errorText}
      secondaryControl={
        <SpaceBetween direction="horizontal" size="xs">
          <Button formAction="none" onClick={() => setIsBrowsing(true)}>
            Browse
          </Button>
          <Button href={s3Paths.createBucket} target="_blank" iconName="external" iconAlign="right">
            Create
          </Button>
          {isBrowsing && (
            <BucketBrowser
              serviceId={FIREHOSE_SERVICE_ID}
              onDismiss={() => setIsBrowsing(false)}
              onChoose={(uri) => {
                onChange(uri.replace(/\/$/, ''));
                setIsBrowsing(false);
              }}
            />
          )}
        </SpaceBetween>
      }
    >
      <Input
        value={value}
        placeholder="Choose a bucket or enter a bucket URI"
        ariaRequired
        onChange={({ detail }) => onChange(detail.value)}
      />
    </FormField>
  );
}
