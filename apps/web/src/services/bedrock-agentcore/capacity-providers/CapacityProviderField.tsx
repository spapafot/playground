import FormField from '@cloudscape-design/components/form-field';
import Select from '@cloudscape-design/components/select';

import { CAPACITY_LIMITATION, capacityProviderId } from './capacity-format';
import { useCapacityProviders } from './capacity-queries';

interface CapacityProviderFieldProps {
  /** The ARN, or empty while none is chosen. */
  value: string;
  onChange: (arn: string) => void;
  errorText?: string | null;
}

/** Built without a capture: the capacity provider whose instances an agent runs on. */
export function CapacityProviderField({ value, onChange, errorText }: CapacityProviderFieldProps) {
  const { data = [], isPending, error } = useCapacityProviders();
  const options = data.map(({ id, arn, name }) => ({ value: arn, label: name, description: id }));

  return (
    <FormField label="Capacity provider" description={CAPACITY_LIMITATION} errorText={errorText}>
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
        placeholder="Choose a capacity provider"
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
