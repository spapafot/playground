import FormField from '@cloudscape-design/components/form-field';
import Select, { type SelectProps } from '@cloudscape-design/components/select';

import { lookupStatusProps } from '../../ec2/components/network-select-status';
import { toVpcOption } from '../../ec2/components/VpcSelect';
import { useVpcs } from '../../ec2/shared/network-queries';
import { useVpcFilter } from './use-vpc-filter';
import { setVpcFilter } from './vpc-filter-store';

const CONTROL_ID = 'vpc-filter';
const ALL_VPCS: SelectProps.Option = { value: '', label: 'All VPCs' };

/** "Filter by VPC" at the top of the side navigation: every VPC list shows that VPC only. */
export function VpcFilterSelect() {
  const vpcs = useVpcs();
  const vpcId = useVpcFilter();
  const options = (vpcs.data ?? []).map(toVpcOption);
  return (
    <FormField label="Filter by VPC" controlId={CONTROL_ID}>
      <Select
        controlId={CONTROL_ID}
        placeholder="Choose a VPC"
        filteringType="auto"
        expandToViewport
        options={vpcId === null ? options : [ALL_VPCS, ...options]}
        selectedOption={options.find((option) => option.value === vpcId) ?? null}
        empty="No VPCs found"
        onChange={({ detail }) => setVpcFilter(detail.selectedOption.value || null)}
        {...lookupStatusProps(vpcs, 'Loading VPCs')}
      />
    </FormField>
  );
}
