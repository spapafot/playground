const ACTIVE_CIDR_STATES: ReadonlySet<string> = new Set(['associating', 'associated']);

/**
 * Whether a VPC or subnet still has the block. EC2 keeps removed blocks in its answers as
 * "disassociated".
 */
export function isActiveCidrState(state: string | undefined): boolean {
  return state !== undefined && ACTIVE_CIDR_STATES.has(state);
}

const OCTET_BITS = 8;
const GROUP_BITS = 16;
const GROUP_COUNT = 8;

/** The part of one octet or group that belongs to the network of a block. */
function networkPartOf(value: number, index: number, bits: number, size: number): number {
  const networkBits = Math.min(Math.max(size - index * bits, 0), bits);
  return value - (value % 2 ** (bits - networkBits));
}

/**
 * The network of an IPv4 block: "10.1.0.5/16" becomes "10.1.0.0/16", as EC2 stores it. Without
 * it a block with host bits looks like a new entry next to its own saved one.
 */
export function alignIpv4Cidr(cidr: string): string {
  const [address = '', size = ''] = cidr.split('/');
  const octets = address
    .split('.')
    .map((octet, index) => networkPartOf(Number(octet), index, OCTET_BITS, Number(size)));
  return `${octets.join('.')}/${size}`;
}

/** One spelling for equal IPv6 addresses, the one EC2 stores: "2001:0DB8:0:0::1" is 2001:db8::1. */
export function normalizeIpv6Address(address: string): string {
  // The URL parser writes IPv6 hosts in the usual short form
  const url = `http://[${address.trim()}]/`;
  return URL.canParse(url) ? new URL(url).hostname.slice(1, -1) : address.trim();
}

/** The network of an IPv6 block in one spelling, as EC2 stores it. */
export function normalizeIpv6Cidr(cidr: string): string {
  const [address = '', size = ''] = cidr.trim().split('/');
  const [head = '', tail = ''] = normalizeIpv6Address(address).split('::');
  const toGroups = (text: string) => (text ? text.split(':') : []);
  const zeros = Array<string>(GROUP_COUNT - toGroups(head).length - toGroups(tail).length);
  const groups = [...toGroups(head), ...zeros.fill('0'), ...toGroups(tail)].map((group, index) =>
    networkPartOf(Number.parseInt(group, 16), index, GROUP_BITS, Number(size)).toString(16),
  );
  return `${normalizeIpv6Address(groups.join(':'))}/${size}`;
}
