import FormField from '@cloudscape-design/components/form-field';
import Select from '@cloudscape-design/components/select';
import { useQuery } from '@tanstack/react-query';

import type { ApiError } from '../../../../api/client';
import {
  listS3BucketOptions,
  type S3BucketOption,
  s3BucketsQueryKey,
} from '../../../../components/s3-location';
import { AGENTCORE_SERVICE_ID } from '../../agentcore-api';

interface BucketSelectProps {
  value: string;
  onChange: (bucket: string) => void;
  errorText?: string | null;
}

/** One bucket of the account. */
export function BucketSelect({ value, onChange, errorText }: BucketSelectProps) {
  const {
    data: buckets = [],
    isPending,
    error,
  } = useQuery<S3BucketOption[], ApiError>({
    queryKey: s3BucketsQueryKey(AGENTCORE_SERVICE_ID),
    queryFn: () => listS3BucketOptions(AGENTCORE_SERVICE_ID),
  });
  return (
    <FormField label="S3 bucket" errorText={errorText}>
      <Select
        ariaLabel="S3 bucket"
        selectedOption={value ? { value, label: value } : null}
        options={buckets.map(({ name }) => ({ value: name, label: name }))}
        placeholder="Choose a bucket"
        filteringType="auto"
        statusType={isPending ? 'loading' : error ? 'error' : 'finished'}
        loadingText="Loading buckets"
        errorText="The buckets could not be loaded."
        empty="No buckets. Create one in S3 first."
        invalid={Boolean(errorText)}
        onChange={({ detail }) => onChange(detail.selectedOption.value ?? '')}
      />
    </FormField>
  );
}
