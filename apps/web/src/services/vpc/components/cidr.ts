/**
 * IPv4 CIDR arithmetic for the Create VPC and Create subnet forms: validation, the console's
 * stepper buttons, IP counts and the "VPC and more" default subnet layout. Addresses are
 * unsigned 32-bit numbers; JavaScript numbers hold them exactly.
 */

export interface Ipv4Cidr {
  /** The block's first address as an unsigned 32-bit number. */
  address: number;
  /** The prefix length, 0 to 32. */
  prefix: number;
}

/** The sizes AWS allows for VPC and subnet IPv4 blocks. */
export const MIN_PREFIX = 16;
export const MAX_PREFIX = 28;

const ADDRESS_SPACE = 2 ** 32;
const OCTET_COUNT = 4;
const OCTET_MAX = 255;
const BITS_PER_OCTET = 8;
/** Without leading zeros, which the API refuses in the address and in the prefix length. */
const CIDR_PATTERN =
  /^(0|[1-9]\d{0,2})\.(0|[1-9]\d{0,2})\.(0|[1-9]\d{0,2})\.(0|[1-9]\d{0,2})\/(0|[1-9]\d?)$/;
/** "VPC and more" subnets are 16 times smaller than the VPC (a /20 in a /16), as captured. */
const DEFAULT_SUBNET_PREFIX_OFFSET = 4;

export const CIDR_FORMAT_ERROR = 'Enter a CIDR block in the format 10.0.0.0/16.';
export const CIDR_SIZE_ERROR = 'CIDR block size must be between /16 and /28.';

export function blockSize(prefix: number): number {
  return 2 ** (32 - prefix);
}

/** Parses "a.b.c.d/n"; null for anything else. The address may have host bits set. */
export function parseIpv4Cidr(text: string): Ipv4Cidr | null {
  const match = CIDR_PATTERN.exec(text.trim());
  if (!match) return null;
  const octets = match.slice(1, OCTET_COUNT + 1).map(Number);
  const prefix = Number(match[OCTET_COUNT + 1]);
  if (octets.some((octet) => octet > OCTET_MAX) || prefix > 32) return null;
  const address = octets.reduce((sum, octet) => sum * 2 ** BITS_PER_OCTET + octet, 0);
  return { address, prefix };
}

/** The address as an unsigned 32-bit number; null for text that is not an IPv4 address. */
export function parseIpv4Address(text: string): number | null {
  return parseIpv4Cidr(`${text.trim()}/32`)?.address ?? null;
}

export function formatIpv4Address(address: number): string {
  const octets: number[] = [];
  let rest = address;
  for (let index = 0; index < OCTET_COUNT; index += 1) {
    octets.unshift(rest % 2 ** BITS_PER_OCTET);
    rest = Math.floor(rest / 2 ** BITS_PER_OCTET);
  }
  return octets.join('.');
}

export function formatIpv4Cidr(cidr: Ipv4Cidr): string {
  return `${formatIpv4Address(cidr.address)}/${cidr.prefix}`;
}

/** The block with its host bits cleared: 10.0.1.5/16 becomes 10.0.0.0/16. */
export function alignCidr(cidr: Ipv4Cidr): Ipv4Cidr {
  const size = blockSize(cidr.prefix);
  return { address: Math.floor(cidr.address / size) * size, prefix: cidr.prefix };
}

export function isAligned(cidr: Ipv4Cidr): boolean {
  return cidr.address % blockSize(cidr.prefix) === 0;
}

/** "65,536 IPs", as the console counts a block (the reserved addresses included). */
export function formatIpCount(prefix: number): string {
  return `${blockSize(prefix).toLocaleString('en-US')} IPs`;
}

export function containsCidr(outer: Ipv4Cidr, inner: Ipv4Cidr): boolean {
  const outerStart = alignCidr(outer).address;
  const innerStart = alignCidr(inner).address;
  return (
    inner.prefix >= outer.prefix &&
    innerStart >= outerStart &&
    innerStart + blockSize(inner.prefix) <= outerStart + blockSize(outer.prefix)
  );
}

export function cidrsOverlap(first: Ipv4Cidr, second: Ipv4Cidr): boolean {
  const firstStart = alignCidr(first).address;
  const secondStart = alignCidr(second).address;
  return (
    firstStart < secondStart + blockSize(second.prefix) &&
    secondStart < firstStart + blockSize(first.prefix)
  );
}

/** The error text for a VPC or subnet block, or null when it is valid. */
export function validateCidr(text: string): string | null {
  const cidr = parseIpv4Cidr(text);
  if (!cidr) return CIDR_FORMAT_ERROR;
  if (cidr.prefix < MIN_PREFIX || cidr.prefix > MAX_PREFIX) return CIDR_SIZE_ERROR;
  return null;
}

/** The limits a stepper keeps a block within: the address space, or the VPC's block. */
export interface CidrBounds {
  /** The enclosing block; the whole IPv4 space when left out. */
  within?: Ipv4Cidr;
  minPrefix: number;
  maxPrefix: number;
}

function boundsRange(bounds: CidrBounds): { start: number; end: number } {
  if (!bounds.within) return { start: 0, end: ADDRESS_SPACE };
  const start = alignCidr(bounds.within).address;
  return { start, end: start + blockSize(bounds.within.prefix) };
}

/** "Previous address" (-1) and "Next address" (+1): the neighbouring block of the same size. */
export function stepAddress(
  cidr: Ipv4Cidr,
  direction: 1 | -1,
  bounds: CidrBounds,
): Ipv4Cidr | null {
  const size = blockSize(cidr.prefix);
  const address = alignCidr(cidr).address + direction * size;
  const { start, end } = boundsRange(bounds);
  if (address < start || address + size > end) return null;
  return { address, prefix: cidr.prefix };
}

/**
 * "Next CIDR mask" (-1, a larger block) and "Previous CIDR mask" (+1, a smaller block), as
 * captured: Next CIDR mask is disabled at /16. The address is realigned to the new size.
 */
export function stepPrefix(cidr: Ipv4Cidr, direction: 1 | -1, bounds: CidrBounds): Ipv4Cidr | null {
  const prefix = cidr.prefix + direction;
  const minPrefix = Math.max(bounds.minPrefix, bounds.within?.prefix ?? 0);
  if (prefix < minPrefix || prefix > bounds.maxPrefix) return null;
  const stepped = alignCidr({ address: cidr.address, prefix });
  const { start, end } = boundsRange(bounds);
  if (stepped.address < start || stepped.address + blockSize(prefix) > end) return null;
  return stepped;
}

export interface SubnetLayout {
  publicCidrs: string[];
  privateCidrs: string[];
}

/**
 * The "VPC and more" default blocks: subnets 4 bits smaller than the VPC (at most /28), the
 * public ones from the VPC's first address and the private ones from its second half, as
 * captured (10.0.0.0/16 gives public 10.0.0.0/20, 10.0.16.0/20 and private 10.0.128.0/20,
 * 10.0.144.0/20). Null when the subnets do not fit.
 */
export function defaultSubnetLayout(
  vpcCidr: Ipv4Cidr,
  publicCount: number,
  privateCount: number,
): SubnetLayout | null {
  const vpc = alignCidr(vpcCidr);
  const subnetPrefix = Math.min(vpc.prefix + DEFAULT_SUBNET_PREFIX_OFFSET, MAX_PREFIX);
  const size = blockSize(subnetPrefix);
  const half = blockSize(vpc.prefix) / 2;
  if (publicCount * size > half || privateCount * size > half) return null;
  const block = (offset: number, index: number) =>
    formatIpv4Cidr({ address: vpc.address + offset + index * size, prefix: subnetPrefix });
  return {
    publicCidrs: Array.from({ length: publicCount }, (_, index) => block(0, index)),
    privateCidrs: Array.from({ length: privateCount }, (_, index) => block(half, index)),
  };
}

/** AWS keeps the first four addresses of a subnet and its last one. */
const RESERVED_AT_START = 4;
const RESERVED_AT_END = 1;

/** Whether a resource can take this address in the subnet. */
export function isAssignableAddress(addressText: string, subnetCidr: string): boolean {
  const address = parseIpv4Address(addressText);
  const subnet = parseIpv4Cidr(subnetCidr);
  if (address === null || subnet === null) return false;
  const offset = address - alignCidr(subnet).address;
  return offset >= RESERVED_AT_START && offset < blockSize(subnet.prefix) - RESERVED_AT_END;
}

/** The message for an address that a resource cannot take in its subnet. */
export function validatePrivateAddress(
  address: string,
  subnetCidr: string | null,
): string | undefined {
  if (parseIpv4Address(address) === null) return 'Enter an IPv4 address such as 10.0.0.10.';
  if (subnetCidr && !isAssignableAddress(address, subnetCidr)) {
    return `Enter a free IPv4 address in the subnet's range ${subnetCidr}. AWS reserves the first four addresses and the last one.`;
  }
  return undefined;
}
