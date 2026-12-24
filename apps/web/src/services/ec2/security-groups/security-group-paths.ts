import { ec2Paths } from '../ec2-paths';

/** "Copy to new security group" opens the create form prefilled from this group. */
export const COPY_FROM_SEARCH_PARAM = 'copyFrom';

export function copySecurityGroupPath(groupId: string): string {
  const search = new URLSearchParams({ [COPY_FROM_SEARCH_PARAM]: groupId });
  return `${ec2Paths.createSecurityGroup}?${search.toString()}`;
}

export const STALE_RULES_PATH = `${ec2Paths.securityGroups}/stale-rules`;
/** The VPC of "Manage stale rules" is in the query string, so a reload keeps it. */
export const STALE_RULES_VPC_PARAM = 'vpcId';

export function staleRulesPath(vpcId?: string | null): string {
  if (!vpcId) return STALE_RULES_PATH;
  const search = new URLSearchParams({ [STALE_RULES_VPC_PARAM]: vpcId });
  return `${STALE_RULES_PATH}?${search.toString()}`;
}
