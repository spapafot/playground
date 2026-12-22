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
const PREFIX_PATTERN = /^\d{1,3}$/;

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
