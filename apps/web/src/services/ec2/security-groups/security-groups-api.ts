import { request } from '../../../api/client';
import type {
  CreateSecurityGroupInput,
  GroupRule,
  PrefixListSummary,
  RelatedResource,
  RuleChanges,
  RuleDirection,
  RuleInput,
  SecurityGroupDetail,
  SecurityGroupSummary,
  StaleRule,
  VpcAssociation,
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

  /** The rules of every group. */
  listRules: async (): Promise<GroupRule[]> =>
    (await request<{ securityGroupRules: GroupRule[] }>(`${SECURITY_GROUPS_API_PATH}/rules`))
      .securityGroupRules,

  listPrefixLists: async (): Promise<PrefixListSummary[]> =>
    (
      await request<{ prefixLists: PrefixListSummary[] }>(
        `${SECURITY_GROUPS_API_PATH}/prefix-lists`,
      )
    ).prefixLists,

  listStaleRules: async (vpcId: string): Promise<StaleRule[]> =>
    (
      await request<{ staleRules: StaleRule[] }>(
        `${SECURITY_GROUPS_API_PATH}/stale-rules?${new URLSearchParams({ vpcId }).toString()}`,
      )
    ).staleRules,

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

  /** The changes that saveRules would make. */
  previewRules: async (
    groupId: string,
    direction: RuleDirection,
    rules: RuleInput[],
  ): Promise<RuleChanges> =>
    (
      await request<{ ruleChanges: RuleChanges }>(`${groupPath(groupId)}/rule-changes`, {
        method: 'POST',
        body: { direction, rules },
      })
    ).ruleChanges,

  revokeRules: (groupId: string, direction: RuleDirection, ruleIds: string[]): Promise<void> =>
    request<void>(`${groupPath(groupId)}/revoke-rules`, {
      method: 'POST',
      body: { direction, ruleIds },
    }),

  listRelatedResources: async (groupId: string): Promise<RelatedResource[]> =>
    (
      await request<{ relatedResources: RelatedResource[] }>(
        `${groupPath(groupId)}/related-resources`,
      )
    ).relatedResources,

  listVpcAssociations: async (groupId: string): Promise<VpcAssociation[]> =>
    (await request<{ vpcAssociations: VpcAssociation[] }>(`${groupPath(groupId)}/vpc-associations`))
      .vpcAssociations,

  associateVpc: async (groupId: string, vpcId: string): Promise<void> => {
    await request(`${groupPath(groupId)}/vpc-associations`, { method: 'POST', body: { vpcId } });
  },

  disassociateVpc: (groupId: string, vpcId: string): Promise<void> =>
    request<void>(`${groupPath(groupId)}/vpc-associations/${encodeURIComponent(vpcId)}`, {
      method: 'DELETE',
    }),

  deleteSecurityGroup: (groupId: string): Promise<void> =>
    request<void>(groupPath(groupId), { method: 'DELETE' }),
};
