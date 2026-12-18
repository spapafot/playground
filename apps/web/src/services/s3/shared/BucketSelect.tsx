import Select from '@cloudscape-design/components/select';

import { useBuckets } from '../../../api/queries';

interface BucketSelectProps {
  value: string;
  onChange: (bucketName: string) => void;
  ariaLabel: string;
  invalid?: boolean;
}

/** Picks one of the account's general purpose buckets. Wrap it in a FormField. */
export function BucketSelect({ value, onChange, ariaLabel, invalid }: BucketSelectProps) {
  const { data: buckets, error, isPending, refetch } = useBuckets();

  return (
    <Select
      selectedOption={value ? { value, label: value } : null}
      options={(buckets ?? []).map(({ name }) => ({ value: name, label: name }))}
      onChange={({ detail }) => onChange(detail.selectedOption.value ?? '')}
      onLoadItems={() => {
        if (error) void refetch();
      }}
      placeholder="Choose a bucket"
      ariaLabel={ariaLabel}
      invalid={invalid}
      statusType={isPending ? 'loading' : error ? 'error' : 'finished'}
      loadingText="Loading buckets"
      errorText="The buckets could not be loaded."
      recoveryText="Retry"
      empty="No buckets"
      filteringType="auto"
      filteringAriaLabel="Find buckets"
    />
  );
}
