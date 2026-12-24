import { MISSING_VALUE } from '../../ec2/ec2-format';
import type { EncryptionExclusionType, EncryptionMode } from './encryption-controls-api';

export const ENCRYPTION_CONTROLS_TITLE = 'VPC encryption controls';
export const MODIFY_ENCRYPTION_CONTROL_TITLE = 'Modify encryption control';
export const MODIFY_ENCRYPTION_CONTROL_SEGMENT = 'modify';

const MODE_LABELS: Readonly<Record<string, string>> = {
  monitor: 'Monitor',
  enforce: 'Enforce',
};

/** "Monitor" / "Enforce" (convention, capitalised). */
export function formatEncryptionMode(mode: string | null | undefined): string {
  if (!mode) return MISSING_VALUE;
  return MODE_LABELS[mode] ?? mode;
}

/** The two modes as tiles, on Create VPC and on Modify encryption control. */
export const ENCRYPTION_MODE_TILES: Array<{
  value: EncryptionMode;
  label: string;
  description: string;
}> = [
  {
    value: 'monitor',
    label: 'Monitor mode',
    description:
      'See which resources in your VPC are unencrypted but allow the creation of unencrypted resources.',
  },
  {
    value: 'enforce',
    label: 'Enforce mode',
    description:
      'Requires all resources, except exclusions, in your VPC to be encryption-capable and blocks creation of unencrypted resources.',
  },
];

export const EXCLUSION_LABELS: Readonly<Record<EncryptionExclusionType, string>> = {
  'internet-gateway': 'Internet gateway',
  'egress-only-internet-gateway': 'Egress-only internet gateway',
  'nat-gateway': 'NAT gateway',
  'virtual-private-gateway': 'Virtual private gateway',
  'vpc-peering': 'VPC peering',
  lambda: 'Lambda',
  'vpc-lattice': 'VPC Lattice',
  'elastic-file-system': 'Elastic File System',
  'global-accelerator': 'Global Accelerator',
  'api-gateway': 'API Gateway',
};
