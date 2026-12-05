import Select, { type SelectProps } from '@cloudscape-design/components/select';

import { useInstances } from '../lightsail-queries';
import type { InstanceSummary } from '../lightsail-types';

interface InstanceSelectProps {
  value: string | null;
  onChange: (instanceName: string) => void;
  /** Leaves out instances that cannot be picked here (another zone, already attached ...). */
  filter?: (instance: InstanceSummary) => boolean;
  ariaLabel?: string;
  placeholder?: string;
  invalid?: boolean;
}

/** Picks one of the account's instances, for attach, target and origin forms. */
export function InstanceSelect({
  value,
  onChange,
  filter = () => true,
  ariaLabel = 'Instance',
  placeholder = 'Choose an instance',
  invalid,
}: InstanceSelectProps) {
  const instances = useInstances();
  const options: SelectProps.Option[] = (instances.data ?? []).filter(filter).map((instance) => ({
    value: instance.name,
    label: instance.name,
    description: instance.location.availabilityZone,
  }));

  return (
    <Select
      selectedOption={options.find((option) => option.value === value) ?? null}
      onChange={({ detail }) => onChange(detail.selectedOption.value ?? '')}
      options={options}
      ariaLabel={ariaLabel}
      placeholder={placeholder}
      invalid={invalid}
      statusType={instances.isPending ? 'loading' : instances.isError ? 'error' : 'finished'}
      loadingText="Loading instances"
      errorText="The instances could not be loaded."
      recoveryText="Retry"
      onLoadItems={() => void instances.refetch()}
      empty="No instances"
    />
  );
}
