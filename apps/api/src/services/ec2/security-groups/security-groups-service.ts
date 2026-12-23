import {
  AuthorizeSecurityGroupEgressCommand,
  AuthorizeSecurityGroupIngressCommand,
  CreateSecurityGroupCommand,
  DeleteSecurityGroupCommand,
  DescribeSecurityGroupsCommand,
  type EC2Client,
  type IpPermission,
  type ManagedPrefixList,
  ModifySecurityGroupRulesCommand,
  RevokeSecurityGroupEgressCommand,
  RevokeSecurityGroupIngressCommand,
  type SecurityGroup,
  type SecurityGroupRule,
  type SecurityGroupRuleRequest,
  paginateDescribeManagedPrefixLists,
  paginateDescribeSecurityGroupRules,
  paginateDescribeSecurityGroups,
} from '@aws-sdk/client-ec2';
import { type Ec2Tag, nameFromTags, toTags } from '../ec2-mappers.js';
import { ec2Error, toTagSpecifications } from './network-security-helpers.js';

const ALL_PROTOCOLS = '-1';
/** EC2 answers 400 for a missing group: InvalidGroup.NotFound, which the mapper makes a 404. */
const HTTP_BAD_REQUEST = 400;

export type RuleDirection = 'inbound' | 'outbound';

export interface SecurityGroupSummary {
  groupId: string;
  groupName: string;
  /** The "Name" tag, or null. */
  name: string | null;
  description: string;
  vpcId: string | null;
  ownerId: string | null;
  arn: string | null;
  /** Permission entries: one per source of a rule, as the console counts them. */
  inboundRuleCount: number;
  outboundRuleCount: number;
  tags: Ec2Tag[];
}

/** One rule as DescribeSecurityGroupRules returns it. Exactly one source field is set. */
export interface SecurityGroupRuleSummary {
  ruleId: string;
  name: string | null;
  /** '-1' (all), 'tcp', 'udp', 'icmp', 'icmpv6' or a protocol number. */
  ipProtocol: string;
  fromPort: number | null;
  toPort: number | null;
  cidrIpv4: string | null;
  cidrIpv6: string | null;
  prefixListId: string | null;
  referencedGroupId: string | null;
  referencedGroupName: string | null;
  description: string | null;
  tags: Ec2Tag[];
}

/** A rule in the list of the rules of every group. */
export interface GroupRuleSummary extends SecurityGroupRuleSummary {
  groupId: string;
  direction: RuleDirection;
}

export interface SecurityGroupDetail extends SecurityGroupSummary {
  inboundRules: SecurityGroupRuleSummary[];
  outboundRules: SecurityGroupRuleSummary[];
}

/** A rule of the editor. Rules with a ruleId are existing rules, the others are new. */
export interface RuleInput {
  ruleId?: string;
  ipProtocol: string;
  fromPort: number | null;
  toPort: number | null;
  cidrIpv4?: string;
  cidrIpv6?: string;
  prefixListId?: string;
  referencedGroupId?: string;
  description?: string;
}

export interface CreateSecurityGroupInput {
  groupName: string;
  description: string;
  vpcId?: string;
  inboundRules: RuleInput[];
  outboundRules: RuleInput[];
  tags: Ec2Tag[];
}

export interface PrefixListSummary {
  prefixListId: string;
  prefixListName: string;
  addressFamily: string | null;
}

function countEntries(permissions: readonly IpPermission[] | undefined): number {
  return (permissions ?? []).reduce(
    (count, permission) =>
      count +
      (permission.IpRanges?.length ?? 0) +
      (permission.Ipv6Ranges?.length ?? 0) +
      (permission.PrefixListIds?.length ?? 0) +
      (permission.UserIdGroupPairs?.length ?? 0),
    0,
  );
}

export function toSecurityGroupSummary(group: SecurityGroup): SecurityGroupSummary {
  return {
    groupId: group.GroupId ?? '',
    groupName: group.GroupName ?? '',
    name: nameFromTags(group.Tags),
    description: group.Description ?? '',
    vpcId: group.VpcId ?? null,
    ownerId: group.OwnerId ?? null,
    arn: group.SecurityGroupArn ?? null,
    inboundRuleCount: countEntries(group.IpPermissions),
    outboundRuleCount: countEntries(group.IpPermissionsEgress),
    tags: toTags(group.Tags),
  };
}

/** Ports mean nothing for "all protocols", where EC2 reports -1 or leaves them out. */
function portOf(protocol: string, port: number | undefined): number | null {
  return protocol === ALL_PROTOCOLS || port === undefined ? null : port;
}

export function toRuleSummary(
  rule: SecurityGroupRule,
  groupNames: ReadonlyMap<string, string>,
): SecurityGroupRuleSummary {
  const ipProtocol = rule.IpProtocol ?? ALL_PROTOCOLS;
  const referencedGroupId = rule.ReferencedGroupInfo?.GroupId ?? null;
  return {
    ruleId: rule.SecurityGroupRuleId ?? '',
    name: nameFromTags(rule.Tags),
    ipProtocol,
    fromPort: portOf(ipProtocol, rule.FromPort),
    toPort: portOf(ipProtocol, rule.ToPort),
    cidrIpv4: rule.CidrIpv4 ?? null,
    cidrIpv6: rule.CidrIpv6 ?? null,
    prefixListId: rule.PrefixListId ?? null,
    referencedGroupId,
    referencedGroupName: referencedGroupId ? (groupNames.get(referencedGroupId) ?? null) : null,
    description: rule.Description || null,
    tags: toTags(rule.Tags),
  };
}

export function toPrefixListSummary(prefixList: ManagedPrefixList): PrefixListSummary {
  return {
    prefixListId: prefixList.PrefixListId ?? '',
    prefixListName: prefixList.PrefixListName ?? '',
    addressFamily: prefixList.AddressFamily ?? null,
  };
}

type SourceKind = 'cidrIpv4' | 'cidrIpv6' | 'prefixListId' | 'referencedGroupId';

const SOURCE_KINDS: readonly SourceKind[] = [
  'cidrIpv4',
  'cidrIpv6',
  'prefixListId',
  'referencedGroupId',
];

/** What an existing rule and an editor rule have in common. */
type RuleFields = Pick<RuleInput, 'ipProtocol' | 'fromPort' | 'toPort'> &
  Partial<Record<SourceKind | 'description', string | null>>;

function sourceKindOf(rule: RuleFields): SourceKind | undefined {
  return SOURCE_KINDS.find((kind) => rule[kind]);
}

function normalizedPorts(rule: RuleFields): [number | null, number | null] {
  if (rule.ipProtocol === ALL_PROTOCOLS) return [null, null];
  return [rule.fromPort ?? null, rule.toPort ?? null];
}

/** Same protocol, ports and source; the description is compared separately. */
function sameTarget(first: RuleFields, second: RuleFields): boolean {
  const [firstFrom, firstTo] = normalizedPorts(first);
  const [secondFrom, secondTo] = normalizedPorts(second);
  return (
    first.ipProtocol.toLowerCase() === second.ipProtocol.toLowerCase() &&
    firstFrom === secondFrom &&
    firstTo === secondTo &&
    SOURCE_KINDS.every((kind) => (first[kind] ?? null) === (second[kind] ?? null))
  );
}

function sameDescription(first: RuleFields, second: RuleFields): boolean {
  return (first.description ?? '') === (second.description ?? '');
}

function toIpPermission(rule: RuleInput): IpPermission {
  const [fromPort, toPort] = normalizedPorts(rule);
  const description = rule.description || undefined;
  return {
    IpProtocol: rule.ipProtocol,
    FromPort: fromPort ?? undefined,
    ToPort: toPort ?? undefined,
    IpRanges: rule.cidrIpv4 ? [{ CidrIp: rule.cidrIpv4, Description: description }] : undefined,
    Ipv6Ranges: rule.cidrIpv6 ? [{ CidrIpv6: rule.cidrIpv6, Description: description }] : undefined,
    PrefixListIds: rule.prefixListId
      ? [{ PrefixListId: rule.prefixListId, Description: description }]
      : undefined,
    UserIdGroupPairs: rule.referencedGroupId
      ? [{ GroupId: rule.referencedGroupId, Description: description }]
      : undefined,
  };
}

function toRuleRequest(rule: RuleInput): SecurityGroupRuleRequest {
  const [fromPort, toPort] = normalizedPorts(rule);
  return {
    IpProtocol: rule.ipProtocol,
    FromPort: fromPort ?? undefined,
    ToPort: toPort ?? undefined,
    CidrIpv4: rule.cidrIpv4 || undefined,
    CidrIpv6: rule.cidrIpv6 || undefined,
    PrefixListId: rule.prefixListId || undefined,
    ReferencedGroupId: rule.referencedGroupId || undefined,
    Description: rule.description ?? '',
  };
}

export interface RuleChanges {
  revokeRuleIds: string[];
  modify: Array<{ ruleId: string; rule: RuleInput }>;
  authorize: RuleInput[];
}

/**
 * What saving the editor's rules takes. Kept rules that changed are modified, so their IDs stay;
 * a changed source kind (IPv4 to IPv6, CIDR to group, ...) cannot be modified in the emulator,
 * so that rule is revoked and authorized again. A new rule that matches a removed one reuses it.
 */
export function planRuleChanges(
  current: readonly SecurityGroupRuleSummary[],
  desired: readonly RuleInput[],
): RuleChanges {
  const currentById = new Map(current.map((rule) => [rule.ruleId, rule]));
  const claimedIds = new Set(
    desired.flatMap((rule) => (rule.ruleId && currentById.has(rule.ruleId) ? [rule.ruleId] : [])),
  );
  const changes: RuleChanges = { revokeRuleIds: [], modify: [], authorize: [] };

  for (const rule of desired) {
    const existing = rule.ruleId ? currentById.get(rule.ruleId) : undefined;
    if (existing) {
      if (sameTarget(existing, rule) && sameDescription(existing, rule)) continue;
      if (sourceKindOf(existing) === sourceKindOf(rule)) {
        changes.modify.push({ ruleId: existing.ruleId, rule });
      } else {
        changes.revokeRuleIds.push(existing.ruleId);
        changes.authorize.push(rule);
      }
      continue;
    }
    const match = current.find(
      (candidate) => !claimedIds.has(candidate.ruleId) && sameTarget(candidate, rule),
    );
    if (match) {
      claimedIds.add(match.ruleId);
      if (!sameDescription(match, rule)) changes.modify.push({ ruleId: match.ruleId, rule });
      continue;
    }
    changes.authorize.push(rule);
  }

  const removed = current.filter((rule) => !claimedIds.has(rule.ruleId));
  changes.revokeRuleIds.unshift(...removed.map((rule) => rule.ruleId));
  return changes;
}

/** What "Save rules" would do, as the console's "Preview changes" lists it. */
export interface RuleChangesPreview {
  /** New rules; their ruleId is empty until they are saved. */
  added: SecurityGroupRuleSummary[];
  modified: Array<{ before: SecurityGroupRuleSummary; after: SecurityGroupRuleSummary }>;
  deleted: SecurityGroupRuleSummary[];
}

function toPreviewRule(
  rule: RuleInput,
  existing: SecurityGroupRuleSummary | undefined,
  groupNames: ReadonlyMap<string, string>,
): SecurityGroupRuleSummary {
  const [fromPort, toPort] = normalizedPorts(rule);
  const referencedGroupId = rule.referencedGroupId ?? null;
  return {
    ruleId: existing?.ruleId ?? '',
    name: existing?.name ?? null,
    ipProtocol: rule.ipProtocol,
    fromPort,
    toPort,
    cidrIpv4: rule.cidrIpv4 ?? null,
    cidrIpv6: rule.cidrIpv6 ?? null,
    prefixListId: rule.prefixListId ?? null,
    referencedGroupId,
    referencedGroupName: referencedGroupId ? (groupNames.get(referencedGroupId) ?? null) : null,
    description: rule.description || null,
    tags: existing?.tags ?? [],
  };
}

/** Names of the groups that rules reference; a filter, so a missing group is no error. */
export async function describeGroupNames(
  client: EC2Client,
  groupIds: readonly string[],
): Promise<Map<string, string>> {
  const names = new Map<string, string>();
  if (groupIds.length === 0) return names;
  const pages = paginateDescribeSecurityGroups(
    { client },
    { Filters: [{ Name: 'group-id', Values: [...new Set(groupIds)] }] },
  );
  for await (const page of pages) {
    for (const group of page.SecurityGroups ?? []) {
      if (group.GroupId) names.set(group.GroupId, group.GroupName ?? '');
    }
  }
  return names;
}

export function createSecurityGroupsService(getClient: () => EC2Client) {
  async function listSecurityGroups(): Promise<SecurityGroupSummary[]> {
    const groups: SecurityGroupSummary[] = [];
    for await (const page of paginateDescribeSecurityGroups({ client: getClient() }, {})) {
      groups.push(...(page.SecurityGroups ?? []).map(toSecurityGroupSummary));
    }
    return groups;
  }

  async function describeGroup(groupId: string): Promise<SecurityGroup> {
    const response = await getClient().send(
      new DescribeSecurityGroupsCommand({ GroupIds: [groupId] }),
    );
    const group = response.SecurityGroups?.[0];
    if (!group) {
      throw ec2Error(
        'InvalidGroup.NotFound',
        `The security group '${groupId}' does not exist`,
        HTTP_BAD_REQUEST,
      );
    }
    return group;
  }

  /** The rules of one group, or of every group. */
  async function describeRules(groupId?: string): Promise<SecurityGroupRule[]> {
    const rules: SecurityGroupRule[] = [];
    const pages = paginateDescribeSecurityGroupRules(
      { client: getClient() },
      groupId ? { Filters: [{ Name: 'group-id', Values: [groupId] }] } : {},
    );
    for await (const page of pages) {
      rules.push(...(page.SecurityGroupRules ?? []));
    }
    return rules;
  }

  async function listRules(groupId: string, direction: RuleDirection) {
    const isEgress = direction === 'outbound';
    const rules = (await describeRules(groupId)).filter(
      (rule) => (rule.IsEgress ?? false) === isEgress,
    );
    return rules.map((rule) => toRuleSummary(rule, new Map()));
  }

  async function listAllRules(): Promise<GroupRuleSummary[]> {
    const rules = await describeRules();
    const referencedIds = rules.flatMap((rule) => rule.ReferencedGroupInfo?.GroupId ?? []);
    const names = await describeGroupNames(getClient(), referencedIds);
    return rules.map((rule) => ({
      groupId: rule.GroupId ?? '',
      direction: rule.IsEgress ? 'outbound' : 'inbound',
      ...toRuleSummary(rule, names),
    }));
  }

  async function getSecurityGroup(groupId: string): Promise<SecurityGroupDetail> {
    const group = await describeGroup(groupId);
    const rules = await describeRules(groupId);
    const referencedIds = rules.flatMap((rule) => rule.ReferencedGroupInfo?.GroupId ?? []);
    const names = await describeGroupNames(getClient(), referencedIds);
    const summaries = rules.map((rule) => ({
      isEgress: rule.IsEgress ?? false,
      rule: toRuleSummary(rule, names),
    }));
    return {
      ...toSecurityGroupSummary(group),
      inboundRules: summaries.filter((entry) => !entry.isEgress).map((entry) => entry.rule),
      outboundRules: summaries.filter((entry) => entry.isEgress).map((entry) => entry.rule),
    };
  }

  async function listPrefixLists(): Promise<PrefixListSummary[]> {
    const prefixLists: PrefixListSummary[] = [];
    for await (const page of paginateDescribeManagedPrefixLists({ client: getClient() }, {})) {
      prefixLists.push(...(page.PrefixLists ?? []).map(toPrefixListSummary));
    }
    return prefixLists;
  }

  async function applyRuleChanges(
    groupId: string,
    direction: RuleDirection,
    changes: RuleChanges,
  ): Promise<void> {
    const client = getClient();
    const isInbound = direction === 'inbound';
    if (changes.revokeRuleIds.length > 0) {
      const revoke = { GroupId: groupId, SecurityGroupRuleIds: changes.revokeRuleIds };
      if (isInbound) await client.send(new RevokeSecurityGroupIngressCommand(revoke));
      else await client.send(new RevokeSecurityGroupEgressCommand(revoke));
    }
    if (changes.modify.length > 0) {
      await client.send(
        new ModifySecurityGroupRulesCommand({
          GroupId: groupId,
          SecurityGroupRules: changes.modify.map(({ ruleId, rule }) => ({
            SecurityGroupRuleId: ruleId,
            SecurityGroupRule: toRuleRequest(rule),
          })),
        }),
      );
    }
    if (changes.authorize.length > 0) {
      const authorize = { GroupId: groupId, IpPermissions: changes.authorize.map(toIpPermission) };
      if (isInbound) await client.send(new AuthorizeSecurityGroupIngressCommand(authorize));
      else await client.send(new AuthorizeSecurityGroupEgressCommand(authorize));
    }
  }

  /** Makes the group's rules of one direction match the editor's list. */
  async function saveRules(
    groupId: string,
    direction: RuleDirection,
    desired: readonly RuleInput[],
  ): Promise<void> {
    const current = await listRules(groupId, direction);
    await applyRuleChanges(groupId, direction, planRuleChanges(current, desired));
  }

  /** The changes that saveRules would make, without making them. */
  async function previewRules(
    groupId: string,
    direction: RuleDirection,
    desired: readonly RuleInput[],
  ): Promise<RuleChangesPreview> {
    const group = await getSecurityGroup(groupId);
    const current = direction === 'inbound' ? group.inboundRules : group.outboundRules;
    const currentById = new Map(current.map((rule) => [rule.ruleId, rule]));
    const changes = planRuleChanges(current, desired);
    const names = await describeGroupNames(
      getClient(),
      desired.flatMap((rule) => rule.referencedGroupId ?? []),
    );
    return {
      added: changes.authorize.map((rule) => toPreviewRule(rule, undefined, names)),
      modified: changes.modify.flatMap(({ ruleId, rule }) => {
        const before = currentById.get(ruleId);
        return before ? [{ before, after: toPreviewRule(rule, before, names) }] : [];
      }),
      deleted: changes.revokeRuleIds.flatMap((ruleId) => currentById.get(ruleId) ?? []),
    };
  }

  async function deleteSecurityGroup(groupId: string): Promise<void> {
    await getClient().send(new DeleteSecurityGroupCommand({ GroupId: groupId }));
  }

  /**
   * Creates the group with its rules. A refused rule deletes the new group again, so the console
   * form never leaves a half-made group behind.
   */
  async function createSecurityGroup(
    input: CreateSecurityGroupInput,
  ): Promise<{ groupId: string }> {
    const created = await getClient().send(
      new CreateSecurityGroupCommand({
        GroupName: input.groupName,
        Description: input.description,
        VpcId: input.vpcId,
        TagSpecifications: toTagSpecifications('security-group', input.tags),
      }),
    );
    const groupId = created.GroupId ?? '';
    try {
      await saveRules(groupId, 'inbound', input.inboundRules);
      await saveRules(groupId, 'outbound', input.outboundRules);
    } catch (error) {
      await deleteSecurityGroup(groupId);
      throw error;
    }
    return { groupId };
  }

  return {
    listSecurityGroups,
    getSecurityGroup,
    listAllRules,
    listPrefixLists,
    createSecurityGroup,
    saveRules,
    previewRules,
    deleteSecurityGroup,
  };
}

export type SecurityGroupsService = ReturnType<typeof createSecurityGroupsService>;
