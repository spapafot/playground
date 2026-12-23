const ACTIVE_CIDR_STATES: ReadonlySet<string> = new Set(['associating', 'associated']);

/**
 * Whether a VPC or subnet still has the block. EC2 keeps removed blocks in its answers as
 * "disassociated".
 */
export function isActiveCidrState(state: string | undefined): boolean {
  return state !== undefined && ACTIVE_CIDR_STATES.has(state);
}

const OCTET_BITS = 8;

/**
 * The network of an IPv4 block: "10.1.0.5/16" becomes "10.1.0.0/16", as EC2 stores it. Without
 * it a block with host bits looks like a new entry next to its own saved one.
 */
export function alignIpv4Cidr(cidr: string): string {
  const [address = '', size = ''] = cidr.split('/');
  const octets = address.split('.').map((octet, index) => {
    const networkBits = Math.min(Math.max(Number(size) - index * OCTET_BITS, 0), OCTET_BITS);
    const hostValues = 2 ** (OCTET_BITS - networkBits);
    return Number(octet) - (Number(octet) % hostValues);
  });
  return `${octets.join('.')}/${size}`;
}
