import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { EmulatorLimitAlert } from '../components/EmulatorLimitAlert';
import { getPrivateDnsError, type PrivateDnsDraft } from './endpoint-service-form';
import type { ServiceIpAddressType } from './endpoint-services-api';

const ADDRESS_TYPE_ITEMS: ReadonlyArray<{
  value: ServiceIpAddressType;
  label: string;
  description: string;
}> = [
  { value: 'ipv4', label: 'IPv4', description: 'The service accepts IPv4 requests.' },
  { value: 'ipv6', label: 'IPv6', description: 'The service accepts IPv6 requests.' },
];

interface AcceptanceFieldProps {
  isRequired: boolean;
  onChange: (isRequired: boolean) => void;
}

export function AcceptanceField({ isRequired, onChange }: AcceptanceFieldProps) {
  return (
    <FormField
      label="Require acceptance for endpoint"
      description="Accept or reject each connection request yourself. Otherwise they are accepted automatically."
    >
      <Checkbox checked={isRequired} onChange={({ detail }) => onChange(detail.checked)}>
        Acceptance required
      </Checkbox>
    </FormField>
  );
}

interface PrivateDnsFieldsProps {
  value: PrivateDnsDraft;
  showErrors: boolean;
  onChange: (value: PrivateDnsDraft) => void;
}

export function PrivateDnsFields({ value, showErrors, onChange }: PrivateDnsFieldsProps) {
  return (
    <SpaceBetween size="s">
      <FormField
        label="Enable private DNS name"
        description="Endpoints reach the service by this name once you prove that you own the domain."
      >
        <Checkbox
          checked={value.isEnabled}
          onChange={({ detail }) => onChange({ ...value, isEnabled: detail.checked })}
        >
          Associate a private DNS name with the service
        </Checkbox>
      </FormField>
      {value.isEnabled && <EmulatorLimitAlert limit="domain-verification" />}
      {value.isEnabled && (
        <FormField
          label="Private DNS name"
          errorText={showErrors ? getPrivateDnsError(value) : undefined}
        >
          <Input
            value={value.name}
            placeholder="service.example.com"
            onChange={({ detail }) => onChange({ ...value, name: detail.value })}
          />
        </FormField>
      )}
    </SpaceBetween>
  );
}

interface AddressTypesFieldProps {
  values: readonly ServiceIpAddressType[];
  errorText?: string;
  onChange: (values: ServiceIpAddressType[]) => void;
}

export function AddressTypesField({ values, errorText, onChange }: AddressTypesFieldProps) {
  return (
    <FormField label="Supported IP address types" errorText={errorText}>
      <SpaceBetween size="xs">
        {ADDRESS_TYPE_ITEMS.map(({ value, label, description }) => (
          <Checkbox
            key={value}
            checked={values.includes(value)}
            description={description}
            onChange={({ detail }) =>
              onChange(
                detail.checked ? [...values, value] : values.filter((other) => other !== value),
              )
            }
          >
            {label}
          </Checkbox>
        ))}
      </SpaceBetween>
    </FormField>
  );
}
