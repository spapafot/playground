import { ec2Paths } from '../ec2-paths';

/** "Copy to new security group" opens the create form prefilled from this group. */
export const COPY_FROM_SEARCH_PARAM = 'copyFrom';

export function copySecurityGroupPath(groupId: string): string {
  const search = new URLSearchParams({ [COPY_FROM_SEARCH_PARAM]: groupId });
  return `${ec2Paths.createSecurityGroup}?${search.toString()}`;
}
