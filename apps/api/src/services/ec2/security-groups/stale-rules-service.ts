import {
  type EC2Client,
  RevokeSecurityGroupEgressCommand,
  RevokeSecurityGroupIngressCommand,
  type SecurityGroupRule,
  type StaleSecurityGroup,
  paginateDescribeSecurityGroupRules,
  paginateDescribeStaleSecurityGroups,
  paginateDescribeVpcPeeringConnections,
} from '@aws-sdk/client-ec2';
import {
  describeGroupNames,
  type RuleDirection,
  type SecurityGroupRuleSummary,
  toRuleSummary,
} from './security-groups-service.js';

/** An accepted peering connection is "provisioning" for a moment before it is active. */
const LIVE_PEERING_STATES: ReadonlySet<string> = new Set(['provisioning', 'active']);

/** A rule whose referenced group is deleted, or no longer reachable over VPC peering. */
export interface StaleRuleSummary extends SecurityGroupRuleSummary {
  direction: RuleDirection;
  groupId: string;
  groupName: string;
  peeringConnectionId: string | null;
}

export function createStaleRulesService(getClient: () => EC2Client) {
  async function describeStaleGroups(vpcId: string): Promise<StaleSecurityGroup[]> {
    const groups: StaleSecurityGroup[] = [];
    const pages = paginateDescribeStaleSecurityGroups({ client: getClient() }, { VpcId: vpcId });
    for await (const page of pages) {
      groups.push(...(page.StaleSecurityGroupSet ?? []));
    }
    return groups;
  }

  async function describeRulesOf(groupIds: string[]): Promise<SecurityGroupRule[]> {
    const rules: SecurityGroupRule[] = [];
    const pages = paginateDescribeSecurityGroupRules(
      { client: getClient() },
      { Filters: [{ Name: 'group-id', Values: groupIds }] },
    );
    for await (const page of pages) {
      rules.push(...(page.SecurityGroupRules ?? []));
    }
    return rules;
  }

  /** The VPCs with an accepted peering connection to this one. */
  async function describePeeredVpcIds(vpcId: string): Promise<Set<string>> {
    const peeredVpcIds = new Set<string>();
    const pages = paginateDescribeVpcPeeringConnections({ client: getClient() }, {});
    for await (const page of pages) {
      for (const connection of page.VpcPeeringConnections ?? []) {
        const requester = connection.RequesterVpcInfo?.VpcId;
        const accepter = connection.AccepterVpcInfo?.VpcId;
        if (!LIVE_PEERING_STATES.has(connection.Status?.Code ?? '')) continue;
        if (requester === vpcId && accepter) peeredVpcIds.add(accepter);
        if (accepter === vpcId && requester) peeredVpcIds.add(requester);
      }
    }
    return peeredVpcIds;
  }

  /**
   * The stale rules of a VPC's groups. The emulator also reports rules that still work, over an
   * accepted peering connection and with both groups in place, so those are left out here.
   */
  async function listStaleRules(vpcId: string): Promise<StaleRuleSummary[]> {
    const groups = await describeStaleGroups(vpcId);
    if (groups.length === 0) return [];
    const groupNames = new Map(groups.map((group) => [group.GroupId ?? '', group.GroupName ?? '']));
    const peeringRules = (await describeRulesOf([...groupNames.keys()])).filter(
      (rule) => rule.ReferencedGroupInfo?.VpcPeeringConnectionId,
    );
    const peeredVpcIds = await describePeeredVpcIds(vpcId);
    const referencedNames = await describeGroupNames(
      getClient(),
      peeringRules.flatMap((rule) => rule.ReferencedGroupInfo?.GroupId ?? []),
    );
    return peeringRules
      .filter(
        ({ ReferencedGroupInfo: reference }) =>
          !referencedNames.has(reference?.GroupId ?? '') ||
          !peeredVpcIds.has(reference?.VpcId ?? ''),
      )
      .map((rule) => ({
        ...toRuleSummary(rule, referencedNames),
        direction: rule.IsEgress ? 'outbound' : 'inbound',
        groupId: rule.GroupId ?? '',
        groupName: groupNames.get(rule.GroupId ?? '') ?? '',
        peeringConnectionId: rule.ReferencedGroupInfo?.VpcPeeringConnectionId ?? null,
      }));
  }

  async function revokeRules(
    groupId: string,
    direction: RuleDirection,
    ruleIds: string[],
  ): Promise<void> {
    const input = { GroupId: groupId, SecurityGroupRuleIds: ruleIds };
    if (direction === 'inbound') {
      await getClient().send(new RevokeSecurityGroupIngressCommand(input));
    } else {
      await getClient().send(new RevokeSecurityGroupEgressCommand(input));
    }
  }

  return { listStaleRules, revokeRules };
}
