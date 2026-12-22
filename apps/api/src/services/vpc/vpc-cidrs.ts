const ACTIVE_CIDR_STATES: ReadonlySet<string> = new Set(['associating', 'associated']);

/**
 * Whether a VPC or subnet still has the block. EC2 keeps removed blocks in its answers as
 * "disassociated".
 */
export function isActiveCidrState(state: string | undefined): boolean {
  return state !== undefined && ACTIVE_CIDR_STATES.has(state);
}
