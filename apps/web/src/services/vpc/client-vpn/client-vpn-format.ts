import { MISSING_VALUE } from '../../ec2/ec2-format';
import type { ClientVpnEndpointSummary } from './client-vpn-api';

const IP_ADDRESS_TYPE_LABELS: Readonly<Record<string, string>> = {
  ipv4: 'IPv4',
  ipv6: 'IPv6',
  'dual-stack': 'Dual-stack',
};

export function formatIpAddressType(type: string | null): string {
  return type === null ? MISSING_VALUE : (IP_ADDRESS_TYPE_LABELS[type] ?? type);
}

export function formatAuthentication({
  clientCertificateArn,
  samlProviderArn,
}: Pick<ClientVpnEndpointSummary, 'clientCertificateArn' | 'samlProviderArn'>): string {
  const methods = [
    ...(clientCertificateArn ? ['Mutual authentication'] : []),
    ...(samlProviderArn ? ['Federated authentication'] : []),
  ];
  // Active Directory, which only the API can set, has no field of its own
  return methods.join(', ') || MISSING_VALUE;
}
