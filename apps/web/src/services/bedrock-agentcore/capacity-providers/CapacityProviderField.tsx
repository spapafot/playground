import FormField from '@cloudscape-design/components/form-field';
import Select from '@cloudscape-design/components/select';

import { CAPACITY_LIMITATION, capacityProviderId } from './capacity-format';
import { useCapacityProviders } from './capacity-queries';

interface CapacityProviderFieldProps {
  /** The ARN, or empty for none. */
  value: string;
  onChange: (arn: string) => void;
}

const NO_PROVIDER = { value: '', label: 'No capacity provider' };

/** Built without a capture: the capacity provider that an agent runs on. */
export function CapacityProviderField({ value, onChange }: CapacityProviderFieldProps) {
  const { data = [], isPending, error } = useCapacityProviders();
  const options = [
    NO_PROVIDER,
    ...data.map(({ id, arn, name }) => ({ value: arn, label: name, description: id })),
  ];

  return (
    <FormField label="Capacity provider" description={CAPACITY_LIMITATION}>
      <Select
        ariaLabel="Capacity provider"
        // A stored one stays shown when it is gone or not loaded yet
        selectedOption={
          options.find((option) => option.value === value) ?? {
            value,
            label: capacityProviderId(value),
          }
        }
        options={options}
        statusType={isPending ? 'loading' : error ? 'error' : 'finished'}
        loadingText="Loading capacity providers"
        errorText="The capacity providers could not be loaded."
        onChange={({ detail }) => onChange(detail.selectedOption.value ?? '')}
      />
    </FormField>
  );
}
