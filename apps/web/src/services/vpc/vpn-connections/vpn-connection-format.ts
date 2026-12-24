import { formatValue } from '../../ec2/ec2-format';
import type { TunnelBandwidth, VpnConnectionSummary } from './vpn-connections-api';

export const TUNNEL_BANDWIDTH_LABELS: Readonly<Record<TunnelBandwidth, string>> = {
  standard: 'Standard',
  large: 'Large',
};

export function formatTunnelBandwidth(bandwidth: string | null): string {
  return bandwidth === 'standard' || bandwidth === 'large'
    ? TUNNEL_BANDWIDTH_LABELS[bandwidth]
    : formatValue(bandwidth);
}

/** Private IPv4 shows for a connection that was made with another tool. */
const OUTSIDE_IP_ADDRESS_TYPE_LABELS: Readonly<Record<string, string>> = {
  PublicIpv4: 'Public IPv4',
  PrivateIpv4: 'Private IPv4',
  Ipv6: 'IPv6',
};

export function formatOutsideIpAddressType(type: string | null): string {
  return OUTSIDE_IP_ADDRESS_TYPE_LABELS[type ?? ''] ?? formatValue(type);
}

export function formatRouting({ staticRoutesOnly }: VpnConnectionSummary): string {
  return staticRoutesOnly ? 'Static' : 'Dynamic';
}
