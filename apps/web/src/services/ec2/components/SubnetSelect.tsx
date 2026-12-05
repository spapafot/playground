import Select, { type SelectProps } from '@cloudscape-design/components/select';

import type { SubnetSummary } from '../shared/ec2-shared-types';
import { useSubnets } from '../shared/network-queries';
import { lookupStatusProps } from './network-select-status';

/** The value of the "No preference" option; the API picks a default subnet for it. */
const NO_PREFERENCE_VALUE = '';
export const NO_PREFERENCE_LABEL = 'No preference';

interface SubnetSelectProps {
  /** Lists only this VPC's subnets; all subnets when left out. */
  vpcId?: string;
  /** null is "No preference" when allowNoPreference is set, otherwise nothing selected. */
  selectedSubnetId: string | null;
  onChange: (subnetId: string | null) => void;
  /** Adds the console's first option "No preference", reported as null. */
  allowNoPreference?: boolean;
  disabled?: boolean;
  invalid?: boolean;
  controlId?: string;
  ariaLabel?: string;
}

export function toSubnetOption(subnet: SubnetSummary): SelectProps.Option {
  const details = [
    subnet.vpcId && `VPC: ${subnet.vpcId}`,
    subnet.availabilityZone && `Availability Zone: ${subnet.availabilityZone}`,
    subnet.availableIpAddressCount !== null &&
      `IP addresses available: ${subnet.availableIpAddressCount}`,
    subnet.cidrBlock && `CIDR: ${subnet.cidrBlock}`,
  ].filter(Boolean);
  return {
    value: subnet.subnetId,
    label: subnet.subnetId,
    labelTag: subnet.name ?? undefined,
    description: details.join(' '),
  };
}

/** The subnet picker of the launch form and the network interface form. Wrap it in a FormField. */
export function SubnetSelect({
  vpcId,
  selectedSubnetId,
  onChange,
  allowNoPreference = false,
  disabled,
  invalid,
  controlId,
  ariaLabel,
}: SubnetSelectProps) {
  const subnets = useSubnets(vpcId);
  const noPreference: SelectProps.Option = {
    value: NO_PREFERENCE_VALUE,
    label: NO_PREFERENCE_LABEL,
  };
  const options = [
    ...(allowNoPreference ? [noPreference] : []),
    ...(subnets.data ?? []).map(toSubnetOption),
  ];
  const selectedValue = selectedSubnetId ?? (allowNoPreference ? NO_PREFERENCE_VALUE : undefined);

  return (
    <Select
      controlId={controlId}
      ariaLabel={ariaLabel}
      disabled={disabled}
      invalid={invalid}
      placeholder="Select subnet"
      filteringType="auto"
      empty="No subnets found"
      options={options}
      selectedOption={options.find((option) => option.value === selectedValue) ?? null}
      onChange={({ detail }) => onChange(detail.selectedOption.value || null)}
      {...lookupStatusProps(subnets, 'Loading subnets')}
    />
  );
}
