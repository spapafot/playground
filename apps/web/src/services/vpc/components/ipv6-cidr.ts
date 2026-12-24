/**
 * IPv6 CIDR arithmetic for the forms: validation, and stepping through the /64 blocks of a VPC.
 * Addresses are 128-bit numbers, which only a BigInt holds exactly.
 */

export interface Ipv6Cidr {
  address: bigint;
  /** The prefix length, 0 to 128. */
  prefix: number;
}

const ADDRESS_BITS = 128;
const GROUP_COUNT = 8;
const GROUP_BITS = 16n;
const GROUP_MASK = 0xffffn;
const GROUP_PATTERN = /^[0-9a-f]{1,4}$/i;
/** Without leading zeros, which the API refuses. */
const PREFIX_PATTERN = /^(?:0|[1-9]\d{0,2})$/;

export const IPV6_CIDR_FORMAT_ERROR = 'Enter an IPv6 CIDR block such as 2001:db8::/64.';

function parseGroups(text: string): string[] | null {
  const groups = text === '' ? [] : text.split(':');
  return groups.every((group) => GROUP_PATTERN.test(group)) ? groups : null;
}

/** Parses an IPv6 address, "::" included; null for anything else. */
export function parseIpv6Address(text: string): bigint | null {
  const halves = text.trim().split('::');
  if (halves.length > 2) return null;
  const [head, tail] = halves.map(parseGroups);
  if (!head || tail === null) return null;
  const missingCount = GROUP_COUNT - head.length - (tail?.length ?? 0);
  // "::" stands for at least one group of zeros; without it all eight are needed
  if (tail === undefined ? missingCount !== 0 : missingCount < 1) return null;
  const groups = [...head, ...Array<string>(missingCount).fill('0'), ...(tail ?? [])];
  return groups.reduce((sum, group) => (sum << GROUP_BITS) | BigInt(`0x${group}`), 0n);
}

/** Parses "<address>/<prefix>"; null for anything else. The address may have host bits set. */
export function parseIpv6Cidr(text: string): Ipv6Cidr | null {
  const [addressText = '', prefixText = '', ...rest] = text.trim().split('/');
  const address = parseIpv6Address(addressText);
  if (rest.length > 0 || address === null || !PREFIX_PATTERN.test(prefixText)) return null;
  const prefix = Number(prefixText);
  return prefix <= ADDRESS_BITS ? { address, prefix } : null;
}

/** The shortest usual spelling: lower case, with the longest run of zero groups as "::". */
export function formatIpv6Address(address: bigint): string {
  const groups = Array.from({ length: GROUP_COUNT }, (_group, index) =>
    ((address >> (GROUP_BITS * BigInt(GROUP_COUNT - 1 - index))) & GROUP_MASK).toString(16),
  );
  let longest = { start: 0, length: 0 };
  let start = 0;
  for (let index = 0; index <= GROUP_COUNT; index += 1) {
    if (groups[index] === '0') continue;
    if (index - start > longest.length) longest = { start, length: index - start };
    start = index + 1;
  }
  // A single zero group is written out
  if (longest.length < 2) return groups.join(':');
  const head = groups.slice(0, longest.start).join(':');
  const tail = groups.slice(longest.start + longest.length).join(':');
  return `${head}::${tail}`;
}

export function formatIpv6Cidr({ address, prefix }: Ipv6Cidr): string {
  return `${formatIpv6Address(address)}/${prefix}`;
}

/** The size of every subnet's IPv6 block. */
export const SUBNET_IPV6_PREFIX = 64;

export const IPV6_SUBNET_SIZE_ERROR = 'The size of an IPv6 subnet CIDR block must be /64.';

function ipv6BlockSize(prefix: number): bigint {
  return 1n << BigInt(ADDRESS_BITS - prefix);
}

/** The block with its host bits cleared: 2001:db8::1/64 becomes 2001:db8::/64. */
export function alignIpv6Cidr({ address, prefix }: Ipv6Cidr): Ipv6Cidr {
  const size = ipv6BlockSize(prefix);
  return { address: (address / size) * size, prefix };
}

/** One spelling for equal blocks, without host bits; text that is not a block stays as it is. */
export function normalizeIpv6Cidr(text: string): string {
  const cidr = parseIpv6Cidr(text);
  return cidr ? formatIpv6Cidr(alignIpv6Cidr(cidr)) : text.trim();
}

export function containsIpv6Cidr(outer: Ipv6Cidr, inner: Ipv6Cidr): boolean {
  return (
    inner.prefix >= outer.prefix &&
    alignIpv6Cidr({ address: inner.address, prefix: outer.prefix }).address ===
      alignIpv6Cidr(outer).address
  );
}

/** The error text for a subnet's IPv6 block, or null when it is a /64 of the VPC's block. */
export function validateSubnetIpv6Cidr(text: string, vpcCidr: string): string | null {
  const cidr = parseIpv6Cidr(text);
  if (!cidr) return IPV6_CIDR_FORMAT_ERROR;
  if (cidr.prefix !== SUBNET_IPV6_PREFIX) return IPV6_SUBNET_SIZE_ERROR;
  const vpc = parseIpv6Cidr(vpcCidr);
  return vpc && !containsIpv6Cidr(vpc, cidr)
    ? `The subnet CIDR block must be within the VPC CIDR block ${vpcCidr}.`
    : null;
}

/** The neighbouring /64 in the VPC's block; null at its ends or while the text is not a /64. */
export function stepIpv6Subnet(text: string, direction: 1 | -1, vpcCidr: string): string | null {
  const cidr = parseIpv6Cidr(text);
  const vpc = parseIpv6Cidr(vpcCidr);
  if (!cidr || !vpc || cidr.prefix !== SUBNET_IPV6_PREFIX) return null;
  const address = alignIpv6Cidr(cidr).address + BigInt(direction) * ipv6BlockSize(cidr.prefix);
  const next = { address, prefix: cidr.prefix };
  return address >= 0n && containsIpv6Cidr(vpc, next) ? formatIpv6Cidr(next) : null;
}

/** The first /64 of the VPC's block that no other subnet uses, or null when all are taken. */
export function firstFreeIpv6Subnet(vpcCidr: string, usedCidrs: readonly string[]): string | null {
  const vpc = parseIpv6Cidr(vpcCidr);
  if (!vpc || vpc.prefix > SUBNET_IPV6_PREFIX) return null;
  const used = new Set(
    usedCidrs.flatMap((text) => {
      const cidr = parseIpv6Cidr(text);
      return cidr ? [alignIpv6Cidr(cidr).address] : [];
    }),
  );
  const start = alignIpv6Cidr(vpc).address;
  const end = start + ipv6BlockSize(vpc.prefix);
  const size = ipv6BlockSize(SUBNET_IPV6_PREFIX);
  for (let address = start; address < end; address += size) {
    if (!used.has(address)) return formatIpv6Cidr({ address, prefix: SUBNET_IPV6_PREFIX });
  }
  return null;
}
