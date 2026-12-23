import FormField from '@cloudscape-design/components/form-field';
import type { SelectProps } from '@cloudscape-design/components/select';

import { LookupSelect } from '../components/LookupSelect';
import { NO_DHCP_OPTION_SET, NO_DHCP_OPTION_SET_LABEL } from '../components/network-links';
import type { DhcpOptionSetSummary } from './dhcp-option-sets-api';
import { useDhcpOptionSets } from './dhcp-option-sets-queries';

const CONTROL_ID = 'vpc-dhcp-option-set';

interface DhcpOptionSetFieldProps {
  /** A set's ID, or "default" for none. */
  dhcpOptionsId: string;
  onChange: (dhcpOptionsId: string) => void;
}

function toOption({ dhcpOptionsId, name, domainName }: DhcpOptionSetSummary): SelectProps.Option {
  return {
    value: dhcpOptionsId,
    label: dhcpOptionsId,
    description: name ?? domainName ?? undefined,
  };
}

/** "DHCP option set" of Edit VPC settings. */
export function DhcpOptionSetField({ dhcpOptionsId, onChange }: DhcpOptionSetFieldProps) {
  const optionSets = useDhcpOptionSets();
  return (
    <FormField
      label="DHCP option set"
      description="Instances take the new settings when they renew their DHCP lease."
      controlId={CONTROL_ID}
    >
      <LookupSelect
        controlId={CONTROL_ID}
        lookup={optionSets}
        options={[
          { value: NO_DHCP_OPTION_SET, label: NO_DHCP_OPTION_SET_LABEL },
          ...(optionSets.data ?? []).map(toOption),
        ]}
        selectedValue={dhcpOptionsId}
        onChange={onChange}
        resourceLabel="DHCP option sets"
        placeholder="Select a DHCP option set"
      />
    </FormField>
  );
}
