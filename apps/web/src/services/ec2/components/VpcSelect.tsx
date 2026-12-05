import Select, { type SelectProps } from '@cloudscape-design/components/select';
import { useEffect } from 'react';

import type { VpcSummary } from '../shared/ec2-shared-types';
import { useVpcs } from '../shared/network-queries';
import { lookupStatusProps } from './network-select-status';

interface VpcSelectProps {
  selectedVpcId: string | null;
  onChange: (vpcId: string) => void;
  /** Reports the default VPC once the list loads while nothing is selected, as the console does. */
  selectDefault?: boolean;
  disabled?: boolean;
  invalid?: boolean;
  /** Pass the FormField's controlId so the label names the control. */
  controlId?: string;
  ariaLabel?: string;
}

export function toVpcOption(vpc: VpcSummary): SelectProps.Option {
  return {
    value: vpc.vpcId,
    label: vpc.isDefault ? `${vpc.vpcId} (default)` : vpc.vpcId,
    description: vpc.name ?? undefined,
    tags: vpc.cidrBlock ? [vpc.cidrBlock] : undefined,
  };
}

/** The VPC picker of the create forms and the launch form. Wrap it in a FormField. */
export function VpcSelect({
  selectedVpcId,
  onChange,
  selectDefault = false,
  disabled,
  invalid,
  controlId,
  ariaLabel,
}: VpcSelectProps) {
  const vpcs = useVpcs();
  const options = (vpcs.data ?? []).map(toVpcOption);
  const defaultVpcId = vpcs.data?.find((vpc) => vpc.isDefault)?.vpcId;

  useEffect(() => {
    if (selectDefault && selectedVpcId === null && defaultVpcId) onChange(defaultVpcId);
  }, [selectDefault, selectedVpcId, defaultVpcId, onChange]);

  return (
    <Select
      controlId={controlId}
      ariaLabel={ariaLabel}
      disabled={disabled}
      invalid={invalid}
      placeholder="Select a VPC"
      filteringType="auto"
      empty="No VPCs found"
      options={options}
      selectedOption={options.find((option) => option.value === selectedVpcId) ?? null}
      onChange={({ detail }) => onChange(detail.selectedOption.value ?? '')}
      {...lookupStatusProps(vpcs, 'Loading VPCs')}
    />
  );
}
