import Multiselect, { type MultiselectProps } from '@cloudscape-design/components/multiselect';
import { useMemo } from 'react';

import { lookupStatusProps } from '../components/network-select-status';
import { formatValue } from '../ec2-format';
import type { InstanceTypeSummary } from '../shared/ec2-shared-types';
import { useInstanceTypes } from '../shared/instance-types-queries';

const TOKEN_LIMIT = 5;

interface InstanceTypesMultiselectProps {
  controlId: string;
  selectedTypes: readonly string[];
  onChange: (instanceTypes: string[]) => void;
  /** Leaves out types that the form cannot use. */
  isOffered?: (type: InstanceTypeSummary) => boolean;
  invalid?: boolean;
}

function toOption(type: InstanceTypeSummary): MultiselectProps.Option {
  return {
    value: type.instanceType,
    label: type.instanceType,
    description: `${formatValue(type.vcpus)} vCPU, ${formatValue(type.memoryGiB)} GiB Memory`,
  };
}

/** Several instance types, for requests that take capacity wherever it is. */
export function InstanceTypesMultiselect({
  controlId,
  selectedTypes,
  onChange,
  isOffered,
  invalid,
}: InstanceTypesMultiselectProps) {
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
    <Multiselect
      controlId={controlId}
      filteringType="auto"
      virtualScroll
      invalid={invalid}
      placeholder="Select instance types"
      empty="No instance types found"
      tokenLimit={TOKEN_LIMIT}
      i18nStrings={{ tokenLimitShowMore: 'Show more', tokenLimitShowFewer: 'Show fewer' }}
      deselectAriaLabel={(option) => `Remove ${option.label ?? ''}`}
      options={options}
      selectedOptions={selectedTypes.map((value) => ({ value, label: value }))}
      onChange={({ detail }) =>
        onChange(detail.selectedOptions.flatMap((option) => option.value ?? []))
      }
      {...lookupStatusProps(instanceTypes, 'Loading instance types')}
    />
  );
}
