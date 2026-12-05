import { MISSING_VALUE } from '../ec2-format';
import type { InstanceSecurityGroupRule } from './instances-types';

const ALL_PROTOCOLS = '-1';
/** ICMP rules use -1 for "every type". */
const ALL_PORTS = -1;
const PROTOCOL_LABELS: Readonly<Record<string, string>> = {
  [ALL_PROTOCOLS]: 'All',
  tcp: 'TCP',
  udp: 'UDP',
  icmp: 'ICMP',
  icmpv6: 'ICMPv6',
};
const INTERFACE_TYPE_LABELS: Readonly<Record<string, string>> = {
  interface: 'Elastic network interface',
  efa: 'Elastic Fabric Adapter',
};

/** "Enabled" / "Disabled", as the instance details word booleans. */
export function formatEnabled(value: boolean | null | undefined): string {
  if (value === null || value === undefined) return MISSING_VALUE;
  return value ? 'Enabled' : 'Disabled';
}

/** "Yes" / "No", as the block device and network interface tables word booleans. */
export function formatYesNo(value: boolean | null | undefined): string {
  if (value === null || value === undefined) return MISSING_VALUE;
  return value ? 'Yes' : 'No';
}

export function formatProtocol(ipProtocol: string | null): string {
  if (!ipProtocol) return MISSING_VALUE;
  return PROTOCOL_LABELS[ipProtocol.toLowerCase()] ?? ipProtocol;
}

/** "22", "1024 - 2048", or "All" for every port. */
export function formatPortRange(
  rule: Pick<InstanceSecurityGroupRule, 'ipProtocol' | 'fromPort' | 'toPort'>,
): string {
  if (rule.ipProtocol === ALL_PROTOCOLS) return 'All';
  if (rule.fromPort === null || rule.toPort === null) return MISSING_VALUE;
  if (rule.fromPort === ALL_PORTS || rule.toPort === ALL_PORTS) return 'All';
  return rule.fromPort === rule.toPort
    ? String(rule.fromPort)
    : `${rule.fromPort} - ${rule.toPort}`;
}

/** The rule's other end: a CIDR, a prefix list or a security group. */
export function formatRulePeer(rule: InstanceSecurityGroupRule): string {
  return (
    rule.cidrIpv4 ?? rule.cidrIpv6 ?? rule.prefixListId ?? rule.referencedGroupId ?? MISSING_VALUE
  );
}

export function formatInterfaceType(interfaceType: string | null): string {
  if (!interfaceType) return MISSING_VALUE;
  return INTERFACE_TYPE_LABELS[interfaceType] ?? interfaceType;
}

/** Several values in one cell: "a, b", or "-" when there are none. */
export function formatList(values: readonly string[]): string {
  return values.length > 0 ? values.join(', ') : MISSING_VALUE;
}
