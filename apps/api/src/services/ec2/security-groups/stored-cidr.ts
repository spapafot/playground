import { isIPv4, isIPv6 } from 'node:net';

const IPV4_BITS = 32;
const IPV6_BITS = 128;
const BITS_PER_OCTET = 8n;
const BITS_PER_GROUP = 16n;
const OCTET_MASK = 0xffn;
const GROUP_MASK = 0xffffn;
const GROUP_COUNT = 8;
const PREFIX_PATTERN = /^\d{1,3}$/;

function alignToPrefix(address: bigint, bits: number, prefix: number): bigint {
  const hostBits = BigInt(bits - prefix);
  return (address >> hostBits) << hostBits;
}

function parseIpv4(address: string): bigint {
  return address.split('.').reduce((value, octet) => (value << BITS_PER_OCTET) | BigInt(octet), 0n);
}

function formatIpv4(address: bigint): string {
  return [24n, 16n, 8n, 0n].map((shift) => (address >> shift) & OCTET_MASK).join('.');
}

/** The URL parser writes an IPv6 address in lower case with its longest run of zeros left out. */
function shortIpv6(address: string): string {
  return new URL(`http://[${address}]/`).hostname.slice(1, -1);
}

function parseIpv6(address: string): bigint {
  const [head = '', tail] = shortIpv6(address).split('::');
  const groupsOf = (text: string) => (text ? text.split(':') : []);
  const first = groupsOf(head);
  const last = groupsOf(tail ?? '');
  const zeros = Array<string>(GROUP_COUNT - first.length - last.length).fill('0');
  return [...first, ...zeros, ...last].reduce(
    (value, group) => (value << BITS_PER_GROUP) | BigInt(`0x${group}`),
    0n,
  );
}

function formatIpv6(address: bigint): string {
  const groups = Array.from({ length: GROUP_COUNT }, (_unused, index) =>
    ((address >> (BITS_PER_GROUP * BigInt(GROUP_COUNT - 1 - index))) & GROUP_MASK).toString(16),
  );
  return shortIpv6(groups.join(':'));
}

/**
 * The block as EC2 stores it: "10.50.0.7/16" becomes "10.50.0.0/16", and an IPv6 address gets its
 * short form. A malformed block stays as it is for EC2 to refuse, and so does an IPv6 address with
 * an IPv4 part, which EC2 keeps in that notation.
 */
export function toStoredCidr(cidr: string): string {
  const [address = '', prefixText = '', ...rest] = cidr.split('/');
  if (rest.length > 0 || !PREFIX_PATTERN.test(prefixText)) return cidr;
  const prefix = Number(prefixText);
  if (isIPv4(address) && prefix <= IPV4_BITS) {
    return `${formatIpv4(alignToPrefix(parseIpv4(address), IPV4_BITS, prefix))}/${prefix}`;
  }
  const isPlainIpv6 = isIPv6(address) && !address.includes('.') && !address.includes('%');
  if (isPlainIpv6 && prefix <= IPV6_BITS) {
    return `${formatIpv6(alignToPrefix(parseIpv6(address), IPV6_BITS, prefix))}/${prefix}`;
  }
  return cidr;
}
