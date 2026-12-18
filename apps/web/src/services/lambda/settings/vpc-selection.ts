import type { FunctionVpc } from '../lambda-types';

/** The VPC fields of a form; an empty VPC ID means "no VPC". */
export interface VpcSelection {
  vpcId: string;
  subnetIds: string[];
  securityGroupIds: string[];
}

export interface VpcSelectionErrors {
  vpcId?: string;
  subnetIds?: string;
  securityGroupIds?: string;
}

export const NO_VPC: VpcSelection = { vpcId: '', subnetIds: [], securityGroupIds: [] };

export function toVpcSelection(vpc: FunctionVpc | null): VpcSelection {
  return vpc ?? NO_VPC;
}

export function validateVpcSelection(selection: VpcSelection): VpcSelectionErrors {
  if (!selection.vpcId) return {};
  return {
    subnetIds: selection.subnetIds.length === 0 ? 'Choose at least one subnet.' : undefined,
    securityGroupIds:
      selection.securityGroupIds.length === 0 ? 'Choose at least one security group.' : undefined,
  };
}

export function isVpcSelectionValid(selection: VpcSelection): boolean {
  return Object.values(validateVpcSelection(selection)).every((error) => error === undefined);
}

/** The settings request: null leaves the VPC. */
export function toVpcInput(selection: VpcSelection): Omit<FunctionVpc, 'vpcId'> | null {
  if (!selection.vpcId) return null;
  return { subnetIds: selection.subnetIds, securityGroupIds: selection.securityGroupIds };
}
