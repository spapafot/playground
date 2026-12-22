/**
 * Just enough IPv4 CIDR arithmetic to check the "VPC and more" subnets before anything is
 * created: a typo would otherwise stop the workflow halfway with a VPC left behind.
 */

interface CidrRange {
  start: number;
  /** One past the last address. */
  end: number;
}

const BITS_PER_OCTET = 8;
const ADDRESS_BITS = 32;

/** The block's range; the address is aligned to the prefix as the emulator does. */
export function cidrRange(cidr: string): CidrRange {
  const [address = '', prefixText = ''] = cidr.split('/');
  const value = address
    .split('.')
    .reduce((sum, octet) => sum * 2 ** BITS_PER_OCTET + Number(octet), 0);
  const size = 2 ** (ADDRESS_BITS - Number(prefixText));
  const start = Math.floor(value / size) * size;
  return { start, end: start + size };
}

export function cidrContains(outer: string, inner: string): boolean {
  const outerRange = cidrRange(outer);
  const innerRange = cidrRange(inner);
  return innerRange.start >= outerRange.start && innerRange.end <= outerRange.end;
}

export function cidrsOverlap(first: string, second: string): boolean {
  const firstRange = cidrRange(first);
  const secondRange = cidrRange(second);
  return firstRange.start < secondRange.end && secondRange.start < firstRange.end;
}

const IPV6_GROUP_COUNT = 8;
/** The groups a /64 fixes; the VPC's /56 leaves the last two digits of the fourth one open. */
const IPV6_NETWORK_GROUPS = 4;

/** The nth /64 (from 0) of the VPC's /56 block: 2600:1f00:4:f00::/56 gives 2600:1f00:4:f02::/64. */
export function nthIpv6Subnet(vpcCidr: string, index: number): string {
  const [head = '', tail = ''] = (vpcCidr.split('/')[0] ?? '').split('::');
  const headGroups = head.split(':');
  const tailGroups = tail === '' ? [] : tail.split(':');
  const zeroCount = Math.max(0, IPV6_GROUP_COUNT - headGroups.length - tailGroups.length);
  const groups = [...headGroups, ...Array<string>(zeroCount).fill('0'), ...tailGroups];
  const network = groups.slice(0, IPV6_NETWORK_GROUPS);
  const lastGroup = Number.parseInt(network[IPV6_NETWORK_GROUPS - 1] ?? '0', 16) + index;
  return `${[...network.slice(0, -1), lastGroup.toString(16)].join(':')}::/64`;
}
