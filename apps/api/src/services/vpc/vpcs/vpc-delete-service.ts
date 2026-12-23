import {
  DeleteSecurityGroupCommand,
  DeleteSubnetCommand,
  DeleteVpcCommand,
  type EC2Client,
} from '@aws-sdk/client-ec2';
import { DEFAULT_VPC_PROTECTED, VpcRequestError } from '../vpc-errors.js';
import { assertNoClientVpnTargetNetworks } from '../client-vpn/endpoints-service.js';
import { assertNoRouteServerEndpoints } from '../route-servers/route-server-endpoints-service.js';
import { deleteEncryptionControls } from '../encryption-controls/encryption-controls-service.js';
import { removeNetworkConnections } from './network-connection-removal.js';
import {
  listActiveInstances,
  listNonDefaultSecurityGroups,
  listOtherNetworkInterfaces,
  listVpcSubnets,
} from './vpc-dependencies.js';
import { describeVpc } from './vpcs-service.js';
import type { WaitOptions } from './wait.js';

const DEPENDENCY_VIOLATION = 'DependencyViolation';

export const DEFAULT_VPC_PROTECTED_MESSAGE =
  'Playground does not delete the default VPC: the EC2 launch form and other pages use it.';
export const INSTANCES_IN_VPC_MESSAGE = 'Terminate the instances in this VPC first.';
export const INTERFACES_IN_VPC_MESSAGE = 'Delete the network interfaces in this VPC first.';

function isDependencyViolation(error: unknown): boolean {
  return error instanceof Error && error.name === DEPENDENCY_VIOLATION;
}

/** Refuses the default VPC and VPCs with something in them that Playground does not remove. */
async function assertDeletable(client: EC2Client, vpcId: string): Promise<void> {
  const vpc = await describeVpc(client, vpcId);
  if (vpc.IsDefault) {
    throw new VpcRequestError(DEFAULT_VPC_PROTECTED, DEFAULT_VPC_PROTECTED_MESSAGE);
  }
  const [instances, networkInterfaces] = await Promise.all([
    listActiveInstances(client, vpcId),
    listOtherNetworkInterfaces(client, vpcId),
  ]);
  if (instances.length > 0) {
    throw new VpcRequestError(DEPENDENCY_VIOLATION, INSTANCES_IN_VPC_MESSAGE);
  }
  if (networkInterfaces.length > 0) {
    throw new VpcRequestError(DEPENDENCY_VIOLATION, INTERFACES_IN_VPC_MESSAGE);
  }
  await assertNoRouteServerEndpoints(client, 'VPC', vpcId);
  await assertNoClientVpnTargetNetworks(client, 'VPC', { vpcId });
}

async function deleteSubnets(client: EC2Client, vpcId: string): Promise<void> {
  for (const subnet of await listVpcSubnets(client, vpcId)) {
    await client.send(new DeleteSubnetCommand({ SubnetId: subnet.SubnetId }));
  }
}

/**
 * Groups can reference each other in their rules, which blocks deleting the referenced one
 * first. Each pass deletes what it can and retries the rest, until a pass makes no progress.
 */
async function deleteSecurityGroups(client: EC2Client, vpcId: string): Promise<void> {
  let remaining = (await listNonDefaultSecurityGroups(client, vpcId)).map(
    (group) => group.GroupId ?? '',
  );
  while (remaining.length > 0) {
    const blocked: Array<{ groupId: string; error: unknown }> = [];
    for (const groupId of remaining) {
      try {
        await client.send(new DeleteSecurityGroupCommand({ GroupId: groupId }));
      } catch (error) {
        if (!isDependencyViolation(error)) throw error;
        blocked.push({ groupId, error });
      }
    }
    if (blocked.length === remaining.length) throw blocked[0]?.error;
    remaining = blocked.map(({ groupId }) => groupId);
  }
}

/**
 * Delete VPC as the console does it: every resource the VPC holds, then the VPC. The order
 * follows what DeleteVpc and DeleteSubnet refuse on; route tables, network ACLs and the default
 * security group go with the VPC. The encryption control is deleted before the VPC because the
 * emulator keeps it listed otherwise.
 */
export async function deleteVpc(
  client: EC2Client,
  vpcId: string,
  waitOptions: WaitOptions = {},
): Promise<void> {
  await assertDeletable(client, vpcId);
  await removeNetworkConnections(client, vpcId, waitOptions);
  await deleteSubnets(client, vpcId);
  await deleteSecurityGroups(client, vpcId);
  await deleteEncryptionControls(client, vpcId);
  await client.send(new DeleteVpcCommand({ VpcId: vpcId }));
}
