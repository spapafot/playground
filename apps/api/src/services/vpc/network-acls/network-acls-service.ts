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
import { applyAllOrNothing, type Change } from '../all-or-nothing.js';
import { assertUnchanged } from '../stale-edits.js';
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

/** The same text for two rules that do the same. */
function ruleKey(rule: NetworkAclRule): string {
  const { ruleNumber, protocol, action, cidrBlock, ipv6CidrBlock, portRange, icmp } = rule;
  return JSON.stringify([
    ruleNumber,
    protocol,
    action,
    cidrBlock,
    ipv6CidrBlock,
    portRange && [portRange.from, portRange.to],
    icmp && [icmp.type, icmp.code],
  ]);
}

/**
 * Makes the rules of one direction match the wanted ones, with one call per difference. A rule
 * is identified by its number, so a changed rule is replaced and never missing in between.
 * `previous` holds the rules that the page showed when it opened.
 */
export async function saveRules(
  client: EC2Client,
  networkAclId: string,
  direction: RuleDirection,
  wanted: readonly NetworkAclRule[],
  previous: readonly NetworkAclRule[],
): Promise<void> {
  const egress = direction === 'outbound';
  const acl = await getNetworkAcl(client, networkAclId);
  const saved = (egress ? acl.outboundRules : acl.inboundRules).filter(
    (rule) => rule.ruleNumber <= MAX_RULE_NUMBER,
  );
  assertUnchanged(
    `The ${direction} rules of ${networkAclId}`,
    saved.map(ruleKey),
    previous.map(ruleKey),
  );
  const current = new Map(saved.map((rule) => [rule.ruleNumber, rule]));
  const wantedNumbers = new Set(wanted.map((rule) => rule.ruleNumber));

  const create = (rule: NetworkAclRule) =>
    client.send(new CreateNetworkAclEntryCommand(toEntryInput(networkAclId, egress, rule)));
  const replace = (rule: NetworkAclRule) =>
    client.send(new ReplaceNetworkAclEntryCommand(toEntryInput(networkAclId, egress, rule)));
  const remove = ({ ruleNumber }: NetworkAclRule) =>
    client.send(
      new DeleteNetworkAclEntryCommand({
        NetworkAclId: networkAclId,
        Egress: egress,
        RuleNumber: ruleNumber,
      }),
    );

  const replaced = wanted.flatMap((rule): Change[] => {
    const existing = current.get(rule.ruleNumber);
    if (!existing || ruleKey(existing) === ruleKey(rule)) return [];
    return [
      async () => {
        await replace(rule);
        return () => replace(existing);
      },
    ];
  });
  const removed = saved
    .filter((rule) => !wantedNumbers.has(rule.ruleNumber))
    .map((rule): Change => async () => {
      await remove(rule);
      return () => create(rule);
    });
  const added = wanted
    .filter((rule) => !current.has(rule.ruleNumber))
    .map((rule): Change => async () => {
      await create(rule);
      return () => remove(rule);
    });
  await applyAllOrNothing([...replaced, ...removed, ...added]);
}

interface CurrentAssociation {
  associationId: string;
  networkAclId: string;
}

/** Subnet ID to the association that ties it to its current network ACL. */
function currentAssociations(acls: readonly NetworkAcl[]): Map<string, CurrentAssociation> {
  return new Map(
    acls.flatMap(({ NetworkAclId: networkAclId = '', Associations = [] }) =>
      Associations.map(({ SubnetId = '', NetworkAclAssociationId: associationId = '' }) => [
        SubnetId,
        { associationId, networkAclId },
      ]),
    ),
  );
}

interface SubnetMove {
  subnetId: string;
  toNetworkAclId: string;
}

async function moveSubnets(
  client: EC2Client,
  acls: readonly NetworkAcl[],
  moves: readonly SubnetMove[],
): Promise<void> {
  const associations = currentAssociations(acls);
  const replace = async (associationId: string | undefined, networkAclId: string) => {
    const { NewAssociationId } = await client.send(
      new ReplaceNetworkAclAssociationCommand({
        AssociationId: associationId,
        NetworkAclId: networkAclId,
      }),
    );
    return NewAssociationId;
  };
  // Every ID is looked up before the first move, so a wrong one changes nothing
  const changes = moves.map(({ subnetId, toNetworkAclId }): Change => {
    const association = associations.get(subnetId);
    if (!association) {
      throw invalidInputError(`The subnet '${subnetId}' is not in the network ACL's VPC`);
    }
    return async () => {
      const newId = await replace(association.associationId, toNetworkAclId);
      return () => replace(newId, association.networkAclId);
    };
  });
  await applyAllOrNothing(changes);
}

/**
 * Makes exactly these subnets use the ACL. A subnet always has an ACL, so the ones that leave
 * move to the VPC's default ACL, and the default ACL itself cannot let any go. `previousIds` are
 * the subnets that the page showed when it opened.
 */
export async function saveSubnetAssociations(
  client: EC2Client,
  networkAclId: string,
  subnetIds: readonly string[],
  previousIds: readonly string[],
): Promise<void> {
  const acl = await getNetworkAcl(client, networkAclId);
  assertUnchanged(`The subnet associations of ${networkAclId}`, acl.subnetIds, previousIds);
  const acls = await listNetworkAcls(client, acl.vpcId ?? undefined);
  const joining = subnetIds.filter((subnetId) => !acl.subnetIds.includes(subnetId));
  const leaving = acl.subnetIds.filter((subnetId) => !subnetIds.includes(subnetId));
  if (leaving.length > 0 && acl.isDefault) {
    throw new VpcRequestError(
      'OperationNotPermitted',
      'Subnets leave the default network ACL only by joining another one',
    );
  }
  const defaultAclId = acls.find((candidate) => candidate.IsDefault)?.NetworkAclId ?? '';
  await moveSubnets(client, acls, [
    ...joining.map((subnetId) => ({ subnetId, toNetworkAclId: networkAclId })),
    ...leaving.map((subnetId) => ({ subnetId, toNetworkAclId: defaultAclId })),
  ]);
}

/** Replaces the network ACL of one subnet. */
export async function setSubnetNetworkAcl(
  client: EC2Client,
  subnetId: string,
  networkAclId: string,
): Promise<void> {
  const subnet = await describeSubnet(client, subnetId);
  const acls = await listNetworkAcls(client, subnet.VpcId);
  await moveSubnets(client, acls, [{ subnetId, toNetworkAclId: networkAclId }]);
}
