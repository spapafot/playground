import Box from '@cloudscape-design/components/box';
import FormField from '@cloudscape-design/components/form-field';
import Select, { type SelectProps } from '@cloudscape-design/components/select';

import type { NetworkInterfaceSummary } from './network-interface-types';

const CONTROL_ID = 'network-interface-choice';

function toInterfaceOption(networkInterface: NetworkInterfaceSummary): SelectProps.Option {
  return {
    value: networkInterface.networkInterfaceId,
    label: networkInterface.networkInterfaceId,
    description: networkInterface.description || undefined,
    tags: networkInterface.privateIpAddress ? [networkInterface.privateIpAddress] : undefined,
  };
}

interface InterfaceChoiceFieldProps {
  networkInterfaces: readonly NetworkInterfaceSummary[];
  selected: NetworkInterfaceSummary;
  onSelect: (networkInterfaceId: string) => void;
}

/** The interface a dialog changes: its ID, or a select when an instance has several. */
export function InterfaceChoiceField({
  networkInterfaces,
  selected,
  onSelect,
}: InterfaceChoiceFieldProps) {
  if (networkInterfaces.length === 1) {
    return (
      <FormField label="Network interface ID">
        <Box>{selected.networkInterfaceId}</Box>
      </FormField>
    );
  }
  return (
    <FormField
      label="Network interface"
      description="Changes apply to one network interface at a time."
      controlId={CONTROL_ID}
    >
      <Select
        controlId={CONTROL_ID}
        options={networkInterfaces.map(toInterfaceOption)}
        selectedOption={toInterfaceOption(selected)}
        onChange={({ detail }) => onSelect(detail.selectedOption.value ?? '')}
      />
    </FormField>
  );
}
