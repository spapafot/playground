import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Link from '@cloudscape-design/components/link';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { CAPACITY_LIMITATION, capacityProviderId } from './capacity-format';
import { capacityPaths } from './capacity-paths';
import { useCapacityProviders } from './capacity-queries';

interface CapacityProviderFieldProps {
  /** The ARN, or empty while none is chosen. */
  value: string;
  onChange: (arn: string) => void;
  errorText?: string | null;
}

/** The capacity provider whose instances an agent runs on. */
export function CapacityProviderField({ value, onChange, errorText }: CapacityProviderFieldProps) {
  const { data = [], isPending, isFetching, error, refetch } = useCapacityProviders();
  const options = data.map(({ id, arn, name }) => ({ value: arn, label: name, description: id }));

  return (
    <FormField
      label="Capacity provider"
      description={
        <>
          Select an existing capacity provider, or{' '}
          <Link external variant="primary" fontSize="inherit" href={capacityPaths.create}>
            create new
          </Link>
          . {CAPACITY_LIMITATION}
        </>
      }
      errorText={errorText}
      secondaryControl={
        <SpaceBetween direction="horizontal" size="xs">
          <Button
            formAction="none"
            iconName="refresh"
            ariaLabel="Refresh capacity providers"
            loading={isFetching}
            onClick={() => void refetch()}
          />
          <Button
            formAction="none"
            iconName="external"
            iconAlign="right"
            ariaLabel="View the capacity provider"
            disabled={!value}
            target="_blank"
            href={value ? capacityPaths.provider(capacityProviderId(value)) : undefined}
          >
            View
          </Button>
        </SpaceBetween>
      }
    >
      <Select
        ariaLabel="Capacity provider"
        // A stored one stays shown when it is gone or not loaded yet
        selectedOption={
          value
            ? (options.find((option) => option.value === value) ?? {
                value,
                label: capacityProviderId(value),
              })
            : null
        }
        placeholder="Choose capacity provider"
        empty="No capacity providers"
        invalid={Boolean(errorText)}
        options={options}
        statusType={isPending ? 'loading' : error ? 'error' : 'finished'}
        loadingText="Loading capacity providers"
        errorText="The capacity providers could not be loaded."
        onChange={({ detail }) => onChange(detail.selectedOption.value ?? '')}
      />
    </FormField>
  );
}
