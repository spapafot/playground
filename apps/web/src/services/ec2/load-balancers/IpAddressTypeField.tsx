import FormField from '@cloudscape-design/components/form-field';
import RadioGroup from '@cloudscape-design/components/radio-group';

import { InfoLink } from '../../../components/InfoLink';
import type { LoadBalancerIpAddressType, LoadBalancerType } from './load-balancer-types';

const IP_ADDRESS_TYPES: ReadonlyArray<{
  value: LoadBalancerIpAddressType;
  label: string;
  description: string;
}> = [
  { value: 'ipv4', label: 'IPv4', description: 'Includes only IPv4 addresses.' },
  { value: 'dualstack', label: 'Dualstack', description: 'Includes IPv4 and IPv6 addresses.' },
  {
    value: 'dualstack-without-public-ipv4',
    label: 'Dualstack without public IPv4',
    description:
      'Includes a public IPv6 address, and private IPv4 and IPv6 addresses. Compatible with internet-facing load balancers only.',
  },
];

export function ipAddressTypeLabel(type: LoadBalancerIpAddressType): string {
  return IP_ADDRESS_TYPES.find((candidate) => candidate.value === type)?.label ?? type;
}

/** Only an internet-facing Application Load Balancer can go without public IPv4 addresses. */
export function canOmitPublicIpv4(type: LoadBalancerType, scheme: string | null): boolean {
  return type === 'application' && scheme === 'internet-facing';
}

interface IpAddressTypeFieldProps {
  description: string;
  type: LoadBalancerType;
  scheme: string | null;
  value: LoadBalancerIpAddressType;
  onChange: (value: LoadBalancerIpAddressType) => void;
  /** Why the two dualstack types can't be chosen. */
  dualstackDisabledReason?: string;
}

export function IpAddressTypeField({
  description,
  type,
  scheme,
  value,
  onChange,
  dualstackDisabledReason,
}: IpAddressTypeFieldProps) {
  const items = IP_ADDRESS_TYPES.filter(
    (item) => item.value !== 'dualstack-without-public-ipv4' || canOmitPublicIpv4(type, scheme),
  ).map((item) => {
    const isDisabled = item.value !== 'ipv4' && dualstackDisabledReason !== undefined;
    return {
      ...item,
      disabled: isDisabled,
      description: isDisabled ? `${item.description} ${dualstackDisabledReason}` : item.description,
    };
  });
  return (
    <FormField
      label="Load balancer IP address type"
      info={<InfoLink topic="Load balancer IP address type" />}
      description={description}
    >
      <RadioGroup
        ariaLabel="Load balancer IP address type"
        value={value}
        items={items}
        onChange={({ detail }) => onChange(detail.value as LoadBalancerIpAddressType)}
      />
    </FormField>
  );
}
