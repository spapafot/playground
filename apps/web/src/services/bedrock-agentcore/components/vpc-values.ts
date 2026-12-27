import type { SubnetOption } from './network-options';

const MAX_NETWORK_IDS = 16;

/** The subnets and security groups that AgentCore stores. */
export interface VpcSettings {
  subnetIds: string[];
  securityGroupIds: string[];
}

export interface VpcValues extends VpcSettings {
  /** What the user chose. AgentCore stores no VPC, so it is empty for a stored setting. */
  vpcId: string;
}

export interface VpcErrors {
  vpcId: string | null;
  subnetIds: string | null;
  securityGroupIds: string | null;
}

export const NO_VPC_ERRORS: VpcErrors = { vpcId: null, subnetIds: null, securityGroupIds: null };

export function vpcValues(vpc: VpcSettings | null): VpcValues {
  return {
    vpcId: '',
    subnetIds: vpc?.subnetIds ?? [],
    securityGroupIds: vpc?.securityGroupIds ?? [],
  };
}

/** The chosen VPC, or the one that the stored subnets belong to. */
export function vpcIdOf(values: VpcValues, subnets: readonly SubnetOption[]): string {
  if (values.vpcId) return values.vpcId;
  return subnets.find(({ subnetId }) => values.subnetIds.includes(subnetId))?.vpcId ?? '';
}

function countError(ids: readonly string[], one: string, many: string): string | null {
  if (ids.length === 0) return `Choose at least one ${one}.`;
  return ids.length > MAX_NETWORK_IDS ? `Choose up to ${MAX_NETWORK_IDS} ${many}.` : null;
}

export function validateVpc(values: VpcValues): VpcErrors {
  if (!values.vpcId && values.subnetIds.length === 0) {
    return { ...NO_VPC_ERRORS, vpcId: 'Choose a VPC.' };
  }
  return {
    vpcId: null,
    subnetIds: countError(values.subnetIds, 'subnet', 'subnets'),
    securityGroupIds: countError(values.securityGroupIds, 'security group', 'security groups'),
  };
}
