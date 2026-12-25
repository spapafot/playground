import Multiselect, { type MultiselectProps } from '@cloudscape-design/components/multiselect';

import type { SubnetSummary } from '../../../ec2/shared/ec2-shared-types';

export interface SubnetChoice {
  all: readonly SubnetSummary[];
  selectedIds: readonly string[];
  isLoading: boolean;
}

interface SubnetMultiselectProps {
  subnets: SubnetChoice;
  onChange: (subnetIds: string[]) => void;
}

/** The subnets of a proxy or of one of its endpoints. Wrap it in a FormField. */
export function SubnetMultiselect({ subnets, onChange }: SubnetMultiselectProps) {
  const options: MultiselectProps.Option[] = subnets.all.map((subnet) => ({
    value: subnet.subnetId,
    label: subnet.subnetId,
    description: [subnet.name, subnet.availabilityZone].filter(Boolean).join(' - ') || undefined,
    labelTag: subnet.cidrBlock ?? undefined,
  }));
  return (
    <Multiselect
      placeholder="Choose subnets"
      empty="No subnets"
      deselectAriaLabel={(option) => `Remove ${option.label ?? ''}`}
      statusType={subnets.isLoading ? 'loading' : 'finished'}
      loadingText="Loading subnets"
      options={options}
      selectedOptions={options.filter((option) => subnets.selectedIds.includes(option.value ?? ''))}
      onChange={({ detail }) =>
        onChange(detail.selectedOptions.map((option) => option.value ?? ''))
      }
    />
  );
}
