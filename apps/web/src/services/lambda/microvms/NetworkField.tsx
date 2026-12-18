import FormField from '@cloudscape-design/components/form-field';
import Select, { type SelectProps } from '@cloudscape-design/components/select';

import { useNetworkConnectors } from '../network-connectors/network-connectors-api';

const INTERNET: SelectProps.Option = {
  value: '',
  label: 'Internet',
  description: 'The AWS managed internet egress',
};

interface NetworkFieldProps {
  /** A network connector ARN, or empty for internet access. */
  value: string;
  onChange: (networkConnectorArn: string) => void;
  description: string;
}

/**
 * Where a MicroVM's outbound traffic goes: the internet or an active VPC egress connector that
 * serves MicroVMs.
 */
export function NetworkField({ value, onChange, description }: NetworkFieldProps) {
  const connectors = useNetworkConnectors('MicroVm');
  const options: SelectProps.Option[] = [
    INTERNET,
    ...(connectors.data ?? [])
      .filter((connector) => connector.state === 'ACTIVE')
      .map((connector) => ({
        value: connector.arn,
        label: connector.name,
        description: connector.id,
      })),
  ];
  if (value && !options.some((option) => option.value === value)) {
    options.push({ value, label: value });
  }
  return (
    <FormField label="Outbound network" description={description}>
      <Select
        ariaLabel="Outbound network"
        statusType={connectors.isPending ? 'loading' : 'finished'}
        selectedOption={options.find((option) => option.value === value) ?? INTERNET}
        options={options}
        onChange={({ detail }) => onChange(detail.selectedOption.value ?? '')}
      />
    </FormField>
  );
}
