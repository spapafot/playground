import type { NetworkInterfaceSummary } from './network-interface-types';

export type PublicHostnameType =
  'public-dual-stack-dns-name' | 'public-ipv4-dns-name' | 'public-ipv6-dns-name';

export const PUBLIC_HOSTNAME_TYPES: ReadonlyArray<{
  value: PublicHostnameType;
  label: string;
  description: string;
}> = [
  {
    value: 'public-dual-stack-dns-name',
    label: 'Dual-stack - IP based name',
    description:
      'A dual-stack public hostname. Requests from within the VPC resolve to both the private IPv4 address and the IPv6 address of the network interface. Requests from the internet resolve to both the public IPv4 and the IPv6 address.',
  },
  {
    value: 'public-ipv4-dns-name',
    label: 'IPv4 - IP based name',
    description:
      'An IPv4-enabled public hostname. Requests from within the VPC resolve to the primary private IPv4 address of the network interface. Requests from the internet resolve to its public IPv4 address.',
  },
  {
    value: 'public-ipv6-dns-name',
    label: 'IPv6 - IP based name',
    description:
      'An IPv6-enabled public hostname. Requests from within the VPC or from the internet resolve to the IPv6 address of the network interface.',
  },
];

type InterfaceAddresses = Pick<NetworkInterfaceSummary, 'publicIp' | 'ipv6Addresses'>;

/** A hostname can only stand for addresses that the interface has. */
export function isHostnameTypeAvailable(
  type: PublicHostnameType,
  { publicIp, ipv6Addresses }: InterfaceAddresses,
): boolean {
  const hasIpv4 = publicIp !== null;
  const hasIpv6 = ipv6Addresses.length > 0;
  if (type === 'public-dual-stack-dns-name') return hasIpv4 && hasIpv6;
  return type === 'public-ipv4-dns-name' ? hasIpv4 : hasIpv6;
}

export function publicHostnameTypeLabel(type: string | null): string | null {
  return PUBLIC_HOSTNAME_TYPES.find(({ value }) => value === type)?.label ?? type;
}
