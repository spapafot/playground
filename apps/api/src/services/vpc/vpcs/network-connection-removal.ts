import {
  DeleteCarrierGatewayCommand,
  DeleteEgressOnlyInternetGatewayCommand,
  DeleteFlowLogsCommand,
  DeleteInstanceConnectEndpointCommand,
  DeleteInternetGatewayCommand,
  DeleteNatGatewayCommand,
  DeleteTransitGatewayVpcAttachmentCommand,
  DeleteVpcEndpointsCommand,
  DeleteVpcPeeringConnectionCommand,
  DetachInternetGatewayCommand,
  DetachVpnGatewayCommand,
  type EC2Client,
  type UnsuccessfulItem,
} from '@aws-sdk/client-ec2';
import { VpcRequestError } from '../vpc-errors.js';
import {
  listAttachedInternetGateways,
  listAttachedVpnGateways,
  listCarrierGateways,
  listEgressOnlyInternetGateways,
  listInstanceConnectEndpoints,
  listLiveNatGateways,
  listLiveVpcEndpoints,
  listOpenPeeringConnections,
  listTransitGatewayAttachments,
  listVpcFlowLogs,
} from './vpc-dependencies.js';
import { waitUntil, type WaitOptions } from './wait.js';

/** What Delete VPC takes away before the subnets: endpoints, gateways, peering, flow logs. */

const DEPENDENCY_VIOLATION = 'DependencyViolation';
const DELETING_STATE = 'deleting';
const DETACHING_STATE = 'detaching';
const INSTANCE_CONNECT_DELETING_STATE = 'delete-in-progress';

/** These calls answer 200 with the failures in the body. */
function assertAllDeleted(unsuccessful: UnsuccessfulItem[] | undefined, resource: string): void {
  const failure = unsuccessful?.[0];
  if (!failure) return;
  throw new VpcRequestError(
    failure.Error?.Code ?? DEPENDENCY_VIOLATION,
    failure.Error?.Message ?? `Could not delete the ${resource} ${failure.ResourceId ?? ''}.`,
  );
}

async function deleteFlowLogs(client: EC2Client, vpcId: string): Promise<void> {
  const flowLogs = await listVpcFlowLogs(client, vpcId);
  if (flowLogs.length === 0) return;
  const output = await client.send(
    new DeleteFlowLogsCommand({ FlowLogIds: flowLogs.map((flowLog) => flowLog.FlowLogId ?? '') }),
  );
  assertAllDeleted(output.Unsuccessful, 'flow log');
}

async function deleteEndpoints(
  client: EC2Client,
  vpcId: string,
  waitOptions: WaitOptions,
): Promise<void> {
  const endpoints = await listLiveVpcEndpoints(client, vpcId);
  if (endpoints.length === 0) return;
  const output = await client.send(
    new DeleteVpcEndpointsCommand({
      VpcEndpointIds: endpoints.map((endpoint) => endpoint.VpcEndpointId ?? ''),
    }),
  );
  assertAllDeleted(output.Unsuccessful, 'VPC endpoint');
  await waitUntil(
    async () => (await listLiveVpcEndpoints(client, vpcId)).length === 0,
    'the VPC endpoints to be deleted',
    waitOptions,
  );
}

async function deleteInstanceConnectEndpoints(
  client: EC2Client,
  vpcId: string,
  waitOptions: WaitOptions,
): Promise<void> {
  const endpoints = await listInstanceConnectEndpoints(client, vpcId);
  if (endpoints.length === 0) return;
  for (const endpoint of endpoints) {
    if (endpoint.State === INSTANCE_CONNECT_DELETING_STATE) continue;
    await client.send(
      new DeleteInstanceConnectEndpointCommand({
        InstanceConnectEndpointId: endpoint.InstanceConnectEndpointId,
      }),
    );
  }
  await waitUntil(
    async () => (await listInstanceConnectEndpoints(client, vpcId)).length === 0,
    'the EC2 Instance Connect endpoints to be deleted',
    waitOptions,
  );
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

async function deleteEgressOnlyInternetGateways(client: EC2Client, vpcId: string): Promise<void> {
  for (const gateway of await listEgressOnlyInternetGateways(client, vpcId)) {
    await client.send(
      new DeleteEgressOnlyInternetGatewayCommand({
        EgressOnlyInternetGatewayId: gateway.EgressOnlyInternetGatewayId,
      }),
    );
  }
}

async function deleteCarrierGateways(client: EC2Client, vpcId: string): Promise<void> {
  for (const gateway of await listCarrierGateways(client, vpcId)) {
    await client.send(
      new DeleteCarrierGatewayCommand({ CarrierGatewayId: gateway.CarrierGatewayId }),
    );
  }
}

/** DeleteVpc succeeds with an open peering connection, which would then stay "active". */
async function deletePeeringConnections(client: EC2Client, vpcId: string): Promise<void> {
  for (const connection of await listOpenPeeringConnections(client, vpcId)) {
    await client.send(
      new DeleteVpcPeeringConnectionCommand({
        VpcPeeringConnectionId: connection.VpcPeeringConnectionId,
      }),
    );
  }
}

/** Removes the VPC from its transit gateways; the transit gateways themselves stay. */
async function deleteTransitGatewayAttachments(
  client: EC2Client,
  vpcId: string,
  waitOptions: WaitOptions,
): Promise<void> {
  const attachments = await listTransitGatewayAttachments(client, vpcId);
  if (attachments.length === 0) return;
  for (const attachment of attachments.filter((candidate) => candidate.State !== DELETING_STATE)) {
    await client.send(
      new DeleteTransitGatewayVpcAttachmentCommand({
        TransitGatewayAttachmentId: attachment.TransitGatewayAttachmentId,
      }),
    );
  }
  await waitUntil(
    async () => (await listTransitGatewayAttachments(client, vpcId)).length === 0,
    'the transit gateway attachments to be deleted',
    waitOptions,
  );
}

/**
 * Detaches the virtual private gateways and keeps them. DeleteVpc succeeds while one is attached,
 * and the gateway can then neither be detached nor deleted.
 */
async function detachVpnGateways(
  client: EC2Client,
  vpcId: string,
  waitOptions: WaitOptions,
): Promise<void> {
  const gateways = await listAttachedVpnGateways(client, vpcId);
  if (gateways.length === 0) return;
  for (const gateway of gateways) {
    const isDetaching = gateway.VpcAttachments?.some(
      (attachment) => attachment.VpcId === vpcId && attachment.State === DETACHING_STATE,
    );
    if (isDetaching) continue;
    await client.send(
      new DetachVpnGatewayCommand({ VpnGatewayId: gateway.VpnGatewayId, VpcId: vpcId }),
    );
  }
  await waitUntil(
    async () => (await listAttachedVpnGateways(client, vpcId)).length === 0,
    'the virtual private gateways to be detached',
    waitOptions,
  );
}

/**
 * Removes everything that ties the VPC to other networks. Flow logs go first, while the
 * interfaces they can belong to still exist.
 */
export async function removeNetworkConnections(
  client: EC2Client,
  vpcId: string,
  waitOptions: WaitOptions,
): Promise<void> {
  await deleteFlowLogs(client, vpcId);
  await deleteEndpoints(client, vpcId, waitOptions);
  await deleteInstanceConnectEndpoints(client, vpcId, waitOptions);
  await deleteNatGateways(client, vpcId, waitOptions);
  await deleteTransitGatewayAttachments(client, vpcId, waitOptions);
  await deletePeeringConnections(client, vpcId);
  await detachVpnGateways(client, vpcId, waitOptions);
  await deleteInternetGateways(client, vpcId);
  await deleteEgressOnlyInternetGateways(client, vpcId);
  await deleteCarrierGateways(client, vpcId);
}
