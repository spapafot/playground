import {
  DeleteSecurityGroupCommand,
  DeleteSubnetCommand,
  DeleteVpcCommand,
  type EC2Client,
  paginateDescribeSecurityGroupRules,
  RevokeSecurityGroupEgressCommand,
  RevokeSecurityGroupIngressCommand,
  type SecurityGroup,
  type SecurityGroupRule,
} from '@aws-sdk/client-ec2';
import { addToMessage, DEFAULT_VPC_PROTECTED, VpcRequestError } from '../vpc-errors.js';
import { assertNoClientVpnTargetNetworks } from '../client-vpn/endpoints-service.js';
import { assertNoRouteServerEndpoints } from '../route-servers/route-server-endpoints-service.js';
import { deleteEncryptionControls } from '../encryption-controls/encryption-controls-service.js';
import { collect } from '../vpc-pages.js';
import { type RemovedResources, removeNetworkConnections } from './network-connection-removal.js';
import { listDeletionBlockers } from './vpc-delete-blockers.js';
import { isDefaultSecurityGroup, listSecurityGroups, listVpcSubnets } from './vpc-dependencies.js';
import { describeVpc } from './vpcs-service.js';
import type { WaitOptions } from './wait.js';

export const DEFAULT_VPC_PROTECTED_MESSAGE =
  'Playground does not delete the default VPC: the EC2 launch form and other pages use it.';

/** Refuses the default VPC and VPCs with something in them that Playground does not remove. */
async function assertDeletable(client: EC2Client, vpcId: string): Promise<void> {
  const vpc = await describeVpc(client, vpcId);
  if (vpc.IsDefault) {
    throw new VpcRequestError(DEFAULT_VPC_PROTECTED, DEFAULT_VPC_PROTECTED_MESSAGE);
  }
  const blockers = await listDeletionBlockers(client, vpcId);
  if (blockers.length > 0) throw new VpcRequestError('DependencyViolation', blockers.join(' '));
  await assertNoRouteServerEndpoints(client, 'VPC', vpcId);
  await assertNoClientVpnTargetNetworks(client, 'VPC', { vpcId });
}

async function deleteSubnets(
  client: EC2Client,
  vpcId: string,
  removed: RemovedResources,
): Promise<void> {
  for (const { SubnetId } of await listVpcSubnets(client, vpcId)) {
    await client.send(new DeleteSubnetCommand({ SubnetId }));
    removed.push(SubnetId);
  }
}

/** Whether a rule of the group names another group. */
function namesAnotherGroup(group: SecurityGroup): boolean {
  return [...(group.IpPermissions ?? []), ...(group.IpPermissionsEgress ?? [])].some((permission) =>
    permission.UserIdGroupPairs?.some((pair) => pair.GroupId !== group.GroupId),
  );
}

async function revokeRules(
  client: EC2Client,
  GroupId: string | undefined,
  rules: readonly SecurityGroupRule[],
): Promise<void> {
  const idsOf = (isEgress: boolean) =>
    rules
      .filter((rule) => (rule.IsEgress ?? false) === isEgress)
      .map((rule) => rule.SecurityGroupRuleId ?? '');
  const [inbound, outbound] = [idsOf(false), idsOf(true)];
  if (inbound.length > 0) {
    await client.send(
      new RevokeSecurityGroupIngressCommand({ GroupId, SecurityGroupRuleIds: inbound }),
    );
  }
  if (outbound.length > 0) {
    await client.send(
      new RevokeSecurityGroupEgressCommand({ GroupId, SecurityGroupRuleIds: outbound }),
    );
  }
}

/**
 * Revokes the rules in which a group of the VPC names another one: EC2 keeps a group that is
 * named, and two groups can name each other. The default group can name others too.
 */
async function revokeRulesBetween(
  client: EC2Client,
  groups: readonly SecurityGroup[],
  removed: RemovedResources,
): Promise<void> {
  const groupIds = new Set(groups.map((group) => group.GroupId));
  for (const { GroupId } of groups.filter(namesAnotherGroup)) {
    const Filters = [{ Name: 'group-id', Values: [GroupId ?? ''] }];
    const rules = (
      await collect(
        paginateDescribeSecurityGroupRules({ client }, { Filters }),
        (page) => page.SecurityGroupRules,
      )
    ).filter(({ ReferencedGroupInfo: named }) => {
      return named?.GroupId !== GroupId && groupIds.has(named?.GroupId);
    });
    await revokeRules(client, GroupId, rules);
    removed.push(...rules.map((rule) => rule.SecurityGroupRuleId));
  }
}

async function deleteSecurityGroups(
  client: EC2Client,
  vpcId: string,
  removed: RemovedResources,
): Promise<void> {
  const groups = await listSecurityGroups(client, vpcId);
  await revokeRulesBetween(client, groups, removed);
  for (const { GroupId } of groups.filter((group) => !isDefaultSecurityGroup(group))) {
    await client.send(new DeleteSecurityGroupCommand({ GroupId }));
    removed.push(GroupId);
  }
}

/**
 * Delete VPC as the console does it: every resource the VPC holds, then the VPC. The order
 * follows what DeleteVpc and DeleteSubnet refuse on; route tables, network ACLs and the default
 * security group go with the VPC. The encryption control is deleted before the VPC because the
 * emulator keeps it listed otherwise. What the user has to remove is looked for before the first
 * removal; when a later step fails all the same, the message says what is gone.
 */
export async function deleteVpc(
  client: EC2Client,
  vpcId: string,
  waitOptions: WaitOptions = {},
): Promise<void> {
  await assertDeletable(client, vpcId);
  const removed: RemovedResources = [];
  try {
    await removeNetworkConnections(client, vpcId, removed, waitOptions);
    await deleteSubnets(client, vpcId, removed);
    await deleteSecurityGroups(client, vpcId, removed);
    await deleteEncryptionControls(client, vpcId, removed);
    await client.send(new DeleteVpcCommand({ VpcId: vpcId }));
  } catch (error) {
    if (removed.length > 0) {
      addToMessage(error, `The VPC is still there. Already removed: ${removed.join(', ')}.`);
    }
    throw error;
  }
}
