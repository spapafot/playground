import { MISSING_VALUE } from '../../ec2/ec2-format';
import type { VpcIpv6CidrBlock, VpcSummary } from './vpcs-types';

/** Values the VPC list, details and split panel format the same way. */

export const DEFAULT_VPC_DELETE_REASON =
  'Playground does not delete the default VPC: the EC2 launch form and other pages use it.';

const ENCRYPTION_MODE_LABELS: Readonly<Record<string, string>> = {
  monitor: 'Monitor',
  enforce: 'Enforce',
};

/** "Monitor" / "Enforce" (convention, capitalised). */
export function formatEncryptionMode(mode: string | null | undefined): string {
  if (!mode) return MISSING_VALUE;
  return ENCRYPTION_MODE_LABELS[mode] ?? mode;
}

/** "<cidr> (<network border group>)", as the details page shows an IPv6 block. */
export function formatIpv6Block(block: VpcIpv6CidrBlock): string {
  return block.networkBorderGroup
    ? `${block.cidrBlock} (${block.networkBorderGroup})`
    : block.cidrBlock;
}

export function formatIpv6Pools(vpc: Pick<VpcSummary, 'ipv6CidrBlocks'>): string {
  const pools = [
    ...new Set(vpc.ipv6CidrBlocks.flatMap((block) => (block.pool ? [block.pool] : []))),
  ];
  return pools.length > 0 ? pools.join(', ') : MISSING_VALUE;
}

export function formatList(values: readonly string[]): string {
  return values.length > 0 ? values.join(', ') : MISSING_VALUE;
}

/** The split panel and Delete VPC name a VPC "<vpc id> / <name>" (convention). */
export function vpcTitle(vpc: Pick<VpcSummary, 'vpcId' | 'name'>): string {
  return vpc.name ? `${vpc.vpcId} / ${vpc.name}` : vpc.vpcId;
}

export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`;
}
