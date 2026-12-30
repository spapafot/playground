import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Link from '@cloudscape-design/components/link';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { s3Paths } from '../../s3/s3-paths';
import { useOriginOptions } from '../cloudfront-queries';

interface BucketFieldProps {
  label: string;
  description?: string;
  bucketName: string;
  error?: string;
  onChange: (bucketName: string) => void;
}

/** The bucket that gets the logs. */
export function BucketField({ label, description, bucketName, error, onChange }: BucketFieldProps) {
  const buckets = useOriginOptions('s3', true);
  return (
    <FormField
      label={label}
      description={description}
      errorText={error}
      secondaryControl={
        <Button
          iconName="refresh"
          formAction="none"
          ariaLabel="Refresh the list of buckets"
          loading={buckets.isFetching && !buckets.isPending}
          onClick={() => void buckets.refetch()}
        />
      }
    >
      <SpaceBetween size="xxs">
        <Select
          // Also a stored bucket that isn't there any more
          selectedOption={bucketName ? { value: bucketName, label: bucketName } : null}
          options={(buckets.data ?? []).map(({ name }) => ({ value: name, label: name }))}
          placeholder="Choose a bucket"
          filteringType="auto"
          statusType={buckets.isPending ? 'loading' : buckets.isError ? 'error' : 'finished'}
          loadingText="Loading buckets"
          errorText="The buckets could not be loaded."
          recoveryText="Retry"
          onLoadItems={() => buckets.isError && void buckets.refetch()}
          empty="No buckets"
          noMatch="No matches"
          onChange={({ detail }) => onChange(detail.selectedOption.value ?? '')}
        />
        <Link external href={s3Paths.createBucket}>
          Create bucket
        </Link>
      </SpaceBetween>
    </FormField>
  );
}
