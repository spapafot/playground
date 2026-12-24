import Select, { type SelectProps } from '@cloudscape-design/components/select';
import { useMemo } from 'react';

import { formatValue } from '../ec2-format';
import type { InstanceTypeSummary } from '../shared/ec2-shared-types';
import { useInstanceTypes } from '../shared/instance-types-queries';
import { lookupStatusProps } from './network-select-status';

interface InstanceTypeSelectProps {
  controlId: string;
  selectedType: string | null;
  onChange: (instanceType: string) => void;
  /** Leaves out types that the form cannot use. */
  isOffered?: (type: InstanceTypeSummary) => boolean;
  disabled?: boolean;
  invalid?: boolean;
}

function toOption(type: InstanceTypeSummary): SelectProps.Option {
  return {
    value: type.instanceType,
    label: type.instanceType,
    description: `${formatValue(type.vcpus)} vCPU, ${formatValue(type.memoryGiB)} GiB Memory`,
  };
}

/** Every instance type of the Region with its size, for forms that need nothing else of it. */
export function InstanceTypeSelect({
  controlId,
  selectedType,
  onChange,
  isOffered,
  disabled,
  invalid,
}: InstanceTypeSelectProps) {
  const instanceTypes = useInstanceTypes();
  const types = instanceTypes.data?.instanceTypes;
  const options = useMemo(
    () =>
      (types ?? [])
        .filter((type) => !isOffered || isOffered(type))
        .sort((a, b) => a.instanceType.localeCompare(b.instanceType, undefined, { numeric: true }))
        .map(toOption),
    [types, isOffered],
  );

  return (
    <Select
      controlId={controlId}
      filteringType="auto"
      virtualScroll
      disabled={disabled}
      invalid={invalid}
      placeholder="Select an instance type"
      empty="No instance types found"
      options={options}
      selectedOption={options.find((option) => option.value === selectedType) ?? null}
      onChange={({ detail }) => onChange(detail.selectedOption.value ?? '')}
      {...lookupStatusProps(instanceTypes, 'Loading instance types')}
    />
  );
}
