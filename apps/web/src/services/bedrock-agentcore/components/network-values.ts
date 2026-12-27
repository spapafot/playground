import type { KeyValuePairsProps } from '@cloudscape-design/components/key-value-pairs';

import { EMPTY_VALUE } from '../../../config';
import type { FieldTexts } from '../../../utils/edited-form';
import { formatList } from './value-lists';
import {
  NO_VPC_ERRORS,
  validateVpc,
  type VpcErrors,
  type VpcSettings,
  type VpcValues,
  vpcValues,
} from './vpc-values';

export type NetworkMode = 'PUBLIC' | 'VPC';

/** The network of an agent or a harness, as its route answers it. */
export interface NetworkSettings {
  networkMode: string | null;
  /** Set in network mode VPC. */
  vpc: VpcSettings | null;
}

export type NetworkInput = { mode: 'PUBLIC' } | ({ mode: 'VPC' } & VpcSettings);

export interface NetworkValues extends VpcValues {
  mode: NetworkMode;
}

export const PUBLIC_NETWORK: NetworkValues = { mode: 'PUBLIC', ...vpcValues(null) };

const NETWORK_MODE_LABELS: Record<NetworkMode, string> = { PUBLIC: 'Public', VPC: 'VPC' };

export function formatNetworkMode(mode: string | null): string {
  if (!mode) return EMPTY_VALUE;
  return NETWORK_MODE_LABELS[mode as NetworkMode] ?? mode;
}

export function networkValues({ networkMode, vpc }: NetworkSettings): NetworkValues {
  return { mode: networkMode === 'VPC' ? 'VPC' : 'PUBLIC', ...vpcValues(vpc) };
}

export function validateNetwork(values: NetworkValues): VpcErrors {
  return values.mode === 'VPC' ? validateVpc(values) : NO_VPC_ERRORS;
}

export function toNetwork({ mode, subnetIds, securityGroupIds }: NetworkValues): NetworkInput {
  return mode === 'VPC' ? { mode, subnetIds, securityGroupIds } : { mode };
}

/** What the fields say, to name the stored values that a save replaces. */
export function describeNetwork({ mode, subnetIds, securityGroupIds }: NetworkValues): FieldTexts {
  const isInVpc = mode === 'VPC';
  return {
    'Network mode': formatNetworkMode(mode),
    Subnets: isInVpc ? subnetIds.join(', ') : '',
    'Security groups': isInVpc ? securityGroupIds.join(', ') : '',
  };
}

export function networkItems({ networkMode, vpc }: NetworkSettings): KeyValuePairsProps.Item[] {
  return [
    { label: 'Network mode', value: formatNetworkMode(networkMode) },
    ...(vpc
      ? [
          { label: 'Subnets', value: formatList(vpc.subnetIds) },
          { label: 'Security groups', value: formatList(vpc.securityGroupIds) },
        ]
      : []),
  ];
}
