import {
  DeleteInternetGatewayCommand,
  DeleteNatGatewayCommand,
  DeleteSecurityGroupCommand,
  DeleteSubnetCommand,
  DeleteVpcCommand,
  DeleteVpcEndpointsCommand,
  DetachInternetGatewayCommand,
  type EC2Client,
} from '@aws-sdk/client-ec2';
import { DEFAULT_VPC_PROTECTED, VpcRequestError } from '../vpc-errors.js';
import { deleteEncryptionControls } from './encryption-controls.js';
import {
  listActiveInstances,
  listAttachedInternetGateways,
  listLiveNatGateways,
  listLiveVpcEndpoints,
  listNonDefaultSecurityGroups,
  listOtherNetworkInterfaces,
  listVpcSubnets,
} from './vpc-dependencies.js';
import { describeVpc } from './vpcs-service.js';
import { waitUntil, type WaitOptions } from './wait.js';

const DEPENDENCY_VIOLATION = 'DependencyViolation';
const DELETING_STATE = 'deleting';

export const DEFAULT_VPC_PROTECTED_MESSAGE =
  'Playground does not delete the default VPC: the EC2 launch form and other pages use it.';
export const INSTANCES_IN_VPC_MESSAGE = 'Terminate the instances in this VPC first.';
export const INTERFACES_IN_VPC_MESSAGE = 'Delete the network interfaces in this VPC first.';

function isDependencyViolation(error: unknown): boolean {
  return error instanceof Error && error.name === DEPENDENCY_VIOLATION;
}

/** Refuses the default VPC and VPCs with instances or interfaces Playground cannot remove. */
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
}

async function deleteEndpoints(client: EC2Client, vpcId: string): Promise<void> {
  const endpoints = await listLiveVpcEndpoints(client, vpcId);
  if (endpoints.length === 0) return;
  const output = await client.send(
    new DeleteVpcEndpointsCommand({
      VpcEndpointIds: endpoints.map((endpoint) => endpoint.VpcEndpointId ?? ''),
    }),
  );
  const failure = output.Unsuccessful?.[0];
  if (failure) {
    throw new VpcRequestError(
      failure.Error?.Code ?? DEPENDENCY_VIOLATION,
      failure.Error?.Message ?? `Could not delete the VPC endpoint ${failure.ResourceId ?? ''}.`,
    );
  }
}

/** Deletes the NAT gateways and waits until they read "deleted"; their Elastic IPs are kept. */
async function deleteNatGateways(
  client: EC2Client,
  vpcId: string,
  waitOptions: WaitOptions,
): Promise<void> {
  const gateways = await listLiveNatGateways(client, vpcId);
  if (gateways.length === 0) return;
  for (const gateway of gateways.filter((candidate) => candidate.State !== DELETING_STATE)) {
    await client.send(new DeleteNatGatewayCommand({ NatGatewayId: gateway.NatGatewayId }));
  }
  await waitUntil(
    async () => (await listLiveNatGateways(client, vpcId)).length === 0,
    'the NAT gateways to be deleted',
    waitOptions,
  );
}

async function deleteInternetGateways(client: EC2Client, vpcId: string): Promise<void> {
  for (const gateway of await listAttachedInternetGateways(client, vpcId)) {
    const internetGatewayId = gateway.InternetGatewayId;
    await client.send(
      new DetachInternetGatewayCommand({ InternetGatewayId: internetGatewayId, VpcId: vpcId }),
    );
    await client.send(new DeleteInternetGatewayCommand({ InternetGatewayId: internetGatewayId }));
  }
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
 * follows what DeleteVpc and DeleteSubnet refuse on; route tables, the default network ACL
 * and the default security group go with the VPC. The encryption control is deleted before
 * the VPC because the emulator keeps it listed otherwise.
 */
export async function deleteVpc(
  client: EC2Client,
  vpcId: string,
  waitOptions: WaitOptions = {},
): Promise<void> {
  await assertDeletable(client, vpcId);
  await deleteEndpoints(client, vpcId);
  await deleteNatGateways(client, vpcId, waitOptions);
  await deleteInternetGateways(client, vpcId);
  await deleteSubnets(client, vpcId);
  await deleteSecurityGroups(client, vpcId);
  await deleteEncryptionControls(client, vpcId);
  await client.send(new DeleteVpcCommand({ VpcId: vpcId }));
}
