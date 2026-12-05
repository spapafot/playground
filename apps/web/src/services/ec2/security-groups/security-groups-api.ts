import { request } from '../../../api/client';
import type {
  CreateSecurityGroupInput,
  PrefixListSummary,
  RuleDirection,
  RuleInput,
  SecurityGroupDetail,
  SecurityGroupSummary,
} from './security-group-types';

const SECURITY_GROUPS_API_PATH = '/ec2/security-groups';

function groupPath(groupId: string): string {
  return `${SECURITY_GROUPS_API_PATH}/${encodeURIComponent(groupId)}`;
}

export const securityGroupsApi = {
  listSecurityGroups: async (): Promise<SecurityGroupSummary[]> =>
    (await request<{ securityGroups: SecurityGroupSummary[] }>(SECURITY_GROUPS_API_PATH))
      .securityGroups,

  getSecurityGroup: async (groupId: string): Promise<SecurityGroupDetail> =>
    (await request<{ securityGroup: SecurityGroupDetail }>(groupPath(groupId))).securityGroup,

  listPrefixLists: async (): Promise<PrefixListSummary[]> =>
    (
      await request<{ prefixLists: PrefixListSummary[] }>(
        `${SECURITY_GROUPS_API_PATH}/prefix-lists`,
      )
    ).prefixLists,

  createSecurityGroup: async (input: CreateSecurityGroupInput): Promise<{ groupId: string }> =>
    (
      await request<{ securityGroup: { groupId: string } }>(SECURITY_GROUPS_API_PATH, {
        method: 'POST',
        body: input,
      })
    ).securityGroup,

  /** Replaces the rules of one direction; the API works out what to revoke, modify and add. */
  saveRules: (groupId: string, direction: RuleDirection, rules: RuleInput[]): Promise<void> =>
    request<void>(`${groupPath(groupId)}/${direction}-rules`, { method: 'PUT', body: { rules } }),

  deleteSecurityGroup: (groupId: string): Promise<void> =>
    request<void>(groupPath(groupId), { method: 'DELETE' }),
};
