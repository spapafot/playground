import FormField from '@cloudscape-design/components/form-field';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { VpcFields } from '../settings/VpcFields';
import type { ConnectorErrors, ConnectorSettingsDraft, ResourceTypeChoice } from './connector-form';
import type { NetworkProtocol } from './network-connectors-api';

const PROTOCOLS = [
  { value: 'IPv4', label: 'IPv4' },
  { value: 'DualStack', label: 'Dual-stack', description: 'IPv4 and IPv6.' },
];
const RESOURCE_TYPES = [
  { value: 'any', label: 'MicroVMs and Web Functions' },
  { value: 'MicroVm', label: 'MicroVMs only' },
  { value: 'WebFunction', label: 'Web Functions only' },
];

interface ConnectorSettingsFieldsProps {
  value: ConnectorSettingsDraft;
  errors: ConnectorErrors;
  onChange: (changes: Partial<ConnectorSettingsDraft>) => void;
}

/** The VPC egress settings of Create and Edit network connector. */
export function ConnectorSettingsFields({ value, errors, onChange }: ConnectorSettingsFieldsProps) {
  return (
    <SpaceBetween size="l">
      <VpcFields
        value={value.vpc}
        errors={errors}
        description="Outbound traffic leaves through network interfaces in these subnets."
        onChange={(vpc) => onChange({ vpc })}
        isRequired
      />
      <FormField label="Network protocol">
        <RadioGroup
          ariaLabel="Network protocol"
          value={value.networkProtocol}
          items={PROTOCOLS}
          onChange={({ detail }) => onChange({ networkProtocol: detail.value as NetworkProtocol })}
        />
      </FormField>
      <FormField
        label="Associated compute resource type"
        description="The resources that can use this connector."
      >
        <RadioGroup
          ariaLabel="Associated compute resource type"
          value={value.resourceType}
          items={RESOURCE_TYPES}
          onChange={({ detail }) => onChange({ resourceType: detail.value as ResourceTypeChoice })}
        />
      </FormField>
    </SpaceBetween>
  );
}
