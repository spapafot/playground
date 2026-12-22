import {
  CreateNetworkAclCommand,
  CreateNetworkAclEntryCommand,
  type CreateNetworkAclEntryCommandInput,
  DeleteNetworkAclCommand,
  DeleteNetworkAclEntryCommand,
  DescribeNetworkAclsCommand,
  type EC2Client,
  type NetworkAcl,
  type NetworkAclEntry,
  ReplaceNetworkAclAssociationCommand,
  ReplaceNetworkAclEntryCommand,
  type RuleAction,
} from '@aws-sdk/client-ec2';
import { type Ec2Tag, nameFromTags, toTags } from '../../ec2/ec2-mappers.js';
import { invalidInputError, notFoundError, VpcRequestError } from '../vpc-errors.js';
import { listNetworkAcls } from '../vpc-lookups.js';
import { nameTagSpecifications } from '../vpc-tags.js';
import { describeSubnet } from '../subnets/subnets-service.js';

/** The highest number a rule can have; the final deny rules come after it. */
export const MAX_RULE_NUMBER = 32_766;

export type RuleDirection = 'inbound' | 'outbound';

export interface NetworkAclRule {
  ruleNumber: number;
  /** The IP protocol number, or "-1" for all protocols. */
  protocol: string;
  action: RuleAction;
  cidrBlock: string | null;
  ipv6CidrBlock: string | null;
  portRange: { from: number; to: number } | null;
  icmp: { type: number; code: number } | null;
}

export interface NetworkAclSummary {
  networkAclId: string;
  name: string | null;
  vpcId: string | null;
  isDefault: boolean;
  ownerId: string | null;
  subnetIds: string[];
  /** In rule order, the final deny rule last. */
  inboundRules: NetworkAclRule[];
  outboundRules: NetworkAclRule[];
  tags: Ec2Tag[];
}

export interface CreateNetworkAclInput {
  vpcId: string;
  name?: string;
  tags: Ec2Tag[];
}

function toRule(entry: NetworkAclEntry): NetworkAclRule {
  const { PortRange: ports, IcmpTypeCode: icmp } = entry;
  return {
    ruleNumber: entry.RuleNumber ?? 0,
    protocol: entry.Protocol ?? '-1',
    action: entry.RuleAction ?? 'deny',
    cidrBlock: entry.CidrBlock ?? null,
    ipv6CidrBlock: entry.Ipv6CidrBlock ?? null,
    // The emulator answers an empty object for a rule without ports or an ICMP type
    portRange:
      ports?.From !== undefined && ports.To !== undefined
        ? { from: ports.From, to: ports.To }
        : null,
    icmp:
      icmp?.Type !== undefined && icmp.Code !== undefined
        ? { type: icmp.Type, code: icmp.Code }
        : null,
  };
}

function rulesOf(acl: NetworkAcl, egress: boolean): NetworkAclRule[] {
  return (acl.Entries ?? [])
    .filter((entry) => (entry.Egress ?? false) === egress)
    .map(toRule)
    .sort((left, right) => left.ruleNumber - right.ruleNumber);
}

export function toNetworkAclSummary(acl: NetworkAcl): NetworkAclSummary {
  return {
    networkAclId: acl.NetworkAclId ?? '',
    name: nameFromTags(acl.Tags),
    vpcId: acl.VpcId ?? null,
    isDefault: acl.IsDefault ?? false,
    ownerId: acl.OwnerId ?? null,
    subnetIds: (acl.Associations ?? []).flatMap(({ SubnetId }) => (SubnetId ? [SubnetId] : [])),
    inboundRules: rulesOf(acl, false),
    outboundRules: rulesOf(acl, true),
    tags: toTags(acl.Tags),
  };
}

export async function listNetworkAclSummaries(
  client: EC2Client,
  vpcId?: string,
): Promise<NetworkAclSummary[]> {
  return (await listNetworkAcls(client, vpcId)).map(toNetworkAclSummary);
}

export async function getNetworkAcl(
  client: EC2Client,
  networkAclId: string,
): Promise<NetworkAclSummary> {
  const { NetworkAcls } = await client.send(
    new DescribeNetworkAclsCommand({ NetworkAclIds: [networkAclId] }),
  );
  const acl = NetworkAcls?.[0];
  if (!acl) throw notFoundError('InvalidNetworkAclID.NotFound', 'network ACL', networkAclId);
  return toNetworkAclSummary(acl);
}

export async function createNetworkAcl(
  client: EC2Client,
  input: CreateNetworkAclInput,
): Promise<NetworkAclSummary> {
  const { NetworkAcl: created } = await client.send(
    new CreateNetworkAclCommand({
      VpcId: input.vpcId,
      TagSpecifications: nameTagSpecifications('network-acl', input.name, input.tags),
    }),
  );
  return toNetworkAclSummary(created ?? {});
}

export async function deleteNetworkAcl(client: EC2Client, networkAclId: string): Promise<void> {
  await client.send(new DeleteNetworkAclCommand({ NetworkAclId: networkAclId }));
}

function toEntryInput(
  networkAclId: string,
  egress: boolean,
  rule: NetworkAclRule,
): CreateNetworkAclEntryCommandInput {
  return {
    NetworkAclId: networkAclId,
    Egress: egress,
    RuleNumber: rule.ruleNumber,
    Protocol: rule.protocol,
    RuleAction: rule.action,
    CidrBlock: rule.cidrBlock ?? undefined,
    Ipv6CidrBlock: rule.ipv6CidrBlock ?? undefined,
    PortRange: rule.portRange ? { From: rule.portRange.from, To: rule.portRange.to } : undefined,
    IcmpTypeCode: rule.icmp ? { Type: rule.icmp.type, Code: rule.icmp.code } : undefined,
  };
}

function isSameRule(left: NetworkAclRule, right: NetworkAclRule): boolean {
  return (
    left.protocol === right.protocol &&
    left.action === right.action &&
    left.cidrBlock === right.cidrBlock &&
    left.ipv6CidrBlock === right.ipv6CidrBlock &&
    left.portRange?.from === right.portRange?.from &&
    left.portRange?.to === right.portRange?.to &&
    left.icmp?.type === right.icmp?.type &&
    left.icmp?.code === right.icmp?.code
  );
}

/**
 * Makes the rules of one direction match the wanted ones, with one call per difference. A rule
 * is identified by its number, so a changed rule is replaced and never missing in between.
 */
export async function saveRules(
  client: EC2Client,
  networkAclId: string,
  direction: RuleDirection,
  wanted: readonly NetworkAclRule[],
): Promise<void> {
  const egress = direction === 'outbound';
  const acl = await getNetworkAcl(client, networkAclId);
  const current = new Map(
    (egress ? acl.outboundRules : acl.inboundRules)
      .filter((rule) => rule.ruleNumber <= MAX_RULE_NUMBER)
      .map((rule) => [rule.ruleNumber, rule]),
  );
  const wantedNumbers = new Set(wanted.map((rule) => rule.ruleNumber));

  for (const rule of wanted) {
    const existing = current.get(rule.ruleNumber);
    if (existing && !isSameRule(existing, rule)) {
      await client.send(
        new ReplaceNetworkAclEntryCommand(toEntryInput(networkAclId, egress, rule)),
      );
    }
  }
  for (const ruleNumber of current.keys()) {
    if (wantedNumbers.has(ruleNumber)) continue;
    await client.send(
      new DeleteNetworkAclEntryCommand({
        NetworkAclId: networkAclId,
        Egress: egress,
        RuleNumber: ruleNumber,
      }),
    );
  }
  for (const rule of wanted) {
    if (current.has(rule.ruleNumber)) continue;
    await client.send(new CreateNetworkAclEntryCommand(toEntryInput(networkAclId, egress, rule)));
  }
}

/** Subnet ID to the association that ties it to its current network ACL. */
function associationIds(acls: readonly NetworkAcl[]): Map<string, string> {
  return new Map(
    acls
      .flatMap((acl) => acl.Associations ?? [])
      .map((association) => [
        association.SubnetId ?? '',
        association.NetworkAclAssociationId ?? '',
      ]),
  );
}

async function moveSubnets(
  client: EC2Client,
  acls: readonly NetworkAcl[],
  subnetIds: readonly string[],
  networkAclId: string,
): Promise<void> {
  const associations = associationIds(acls);
  const missing = subnetIds.find((subnetId) => !associations.has(subnetId));
  // Checked before the first move, so a wrong ID changes nothing
  if (missing) throw invalidInputError(`The subnet '${missing}' is not in the network ACL's VPC`);
  for (const subnetId of subnetIds) {
    await client.send(
      new ReplaceNetworkAclAssociationCommand({
        AssociationId: associations.get(subnetId),
        NetworkAclId: networkAclId,
      }),
    );
  }
}

/**
 * Makes exactly these subnets use the ACL. A subnet always has an ACL, so the ones that leave
 * move to the VPC's default ACL, and the default ACL itself cannot let any go.
 */
export async function saveSubnetAssociations(
  client: EC2Client,
  networkAclId: string,
  subnetIds: readonly string[],
): Promise<void> {
  const acl = await getNetworkAcl(client, networkAclId);
  const acls = await listNetworkAcls(client, acl.vpcId ?? undefined);
  const joining = subnetIds.filter((subnetId) => !acl.subnetIds.includes(subnetId));
  const leaving = acl.subnetIds.filter((subnetId) => !subnetIds.includes(subnetId));
  if (leaving.length > 0 && acl.isDefault) {
    throw new VpcRequestError(
      'OperationNotPermitted',
      'Subnets leave the default network ACL only by joining another one',
    );
  }
  await moveSubnets(client, acls, joining, networkAclId);
  if (leaving.length === 0) return;
  const defaultAcl = acls.find((candidate) => candidate.IsDefault);
  await moveSubnets(client, acls, leaving, defaultAcl?.NetworkAclId ?? '');
}

/** Replaces the network ACL of one subnet. */
export async function setSubnetNetworkAcl(
  client: EC2Client,
  subnetId: string,
  networkAclId: string,
): Promise<void> {
  const subnet = await describeSubnet(client, subnetId);
  const acls = await listNetworkAcls(client, subnet.VpcId);
  await moveSubnets(client, acls, [subnetId], networkAclId);
}
