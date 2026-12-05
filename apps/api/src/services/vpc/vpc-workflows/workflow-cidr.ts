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
