import { parseIpv4Cidr } from '../components/cidr';
import { parseIpv6Cidr } from '../components/ipv6-cidr';
import type { InsideIpVersion, VpnNetworkCidrs } from './vpn-connections-api';

/** What both sides may reach when a field stays empty: everything. */
export const ANY_NETWORK: Readonly<Record<InsideIpVersion, string>> = {
  ipv4: '0.0.0.0/0',
  ipv6: '::/0',
};
export const EMPTY_NETWORK_CIDRS: VpnNetworkCidrs = { localNetworkCidr: '', remoteNetworkCidr: '' };

function networkCidrError(text: string, version: InsideIpVersion): string | undefined {
  if (!text) return undefined;
  if (version === 'ipv6') {
    return parseIpv6Cidr(text) ? undefined : 'Enter an IPv6 CIDR block such as fd00:20::/48.';
  }
  return parseIpv4Cidr(text) ? undefined : 'Enter a CIDR block in the format 10.0.0.0/16.';
}

export function validateNetworkCidrs(
  draft: VpnNetworkCidrs,
  version: InsideIpVersion,
): Partial<VpnNetworkCidrs> {
  return {
    localNetworkCidr: networkCidrError(draft.localNetworkCidr.trim(), version),
    remoteNetworkCidr: networkCidrError(draft.remoteNetworkCidr.trim(), version),
  };
}

/** Null while a field is invalid. */
export function toNetworkCidrs(
  draft: VpnNetworkCidrs,
  version: InsideIpVersion,
): VpnNetworkCidrs | null {
  if (Object.values(validateNetworkCidrs(draft, version)).some(Boolean)) return null;
  return {
    localNetworkCidr: draft.localNetworkCidr.trim() || ANY_NETWORK[version],
    remoteNetworkCidr: draft.remoteNetworkCidr.trim() || ANY_NETWORK[version],
  };
}
