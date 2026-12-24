import {
  AttachVpnGatewayCommand,
  CreateVpnGatewayCommand,
  DeleteVpnGatewayCommand,
  DescribeVpnConnectionsCommand,
  DescribeVpnGatewaysCommand,
  DetachVpnGatewayCommand,
  type EC2Client,
  GatewayType,
  type VpnGateway,
} from '@aws-sdk/client-ec2';
import { type Ec2Tag, nameFromTags, toTags } from '../../ec2/ec2-mappers.js';
import { notFoundError, VpcRequestError } from '../vpc-errors.js';
import { nameTagSpecifications } from '../vpc-tags.js';
import { waitUntil } from '../vpcs/wait.js';

const DETACHED = 'detached';
const GONE_STATES: ReadonlySet<string | undefined> = new Set(['deleting', 'deleted']);

export interface VirtualPrivateGatewaySummary {
  virtualPrivateGatewayId: string;
  name: string | null;
  state: string | null;
  type: string | null;
  vpcId: string | null;
  /** "attaching", "attached", "detaching" or "detached". */
  attachmentState: string;
  /** Null when the call leaves it out. */
  amazonSideAsn: number | null;
  tags: Ec2Tag[];
}

export interface CreateVirtualPrivateGatewayInput {
  name?: string;
  /** Without it the gateway gets the Amazon default ASN. */
  amazonSideAsn?: number;
  tags: Ec2Tag[];
}

/** A released attachment stays listed as "detached", so only the current one counts. */
export function toVirtualPrivateGatewaySummary(gateway: VpnGateway): VirtualPrivateGatewaySummary {
  const attachment = gateway.VpcAttachments?.find(({ State }) => State !== DETACHED);
  return {
    virtualPrivateGatewayId: gateway.VpnGatewayId ?? '',
    name: nameFromTags(gateway.Tags),
    state: gateway.State ?? null,
    type: gateway.Type ?? null,
    vpcId: attachment?.VpcId ?? null,
    attachmentState: attachment?.State ?? DETACHED,
    amazonSideAsn: gateway.AmazonSideAsn ?? null,
    tags: toTags(gateway.Tags),
  };
}

/** Deleted gateways stay listed. DescribeVpnGateways has no pages. */
export async function listVirtualPrivateGateways(
  client: EC2Client,
): Promise<VirtualPrivateGatewaySummary[]> {
  const output = await client.send(new DescribeVpnGatewaysCommand({}));
  return (output.VpnGateways ?? []).map(toVirtualPrivateGatewaySummary);
}

export async function getVirtualPrivateGateway(
  client: EC2Client,
  gatewayId: string,
): Promise<VirtualPrivateGatewaySummary> {
  const output = await client.send(new DescribeVpnGatewaysCommand({ VpnGatewayIds: [gatewayId] }));
  const gateway = output.VpnGateways?.[0];
  if (!gateway) {
    throw notFoundError('InvalidVpnGatewayID.NotFound', 'virtual private gateway', gatewayId);
  }
  return toVirtualPrivateGatewaySummary(gateway);
}

export async function createVirtualPrivateGateway(
  client: EC2Client,
  input: CreateVirtualPrivateGatewayInput,
): Promise<VirtualPrivateGatewaySummary> {
  const output = await client.send(
    new CreateVpnGatewayCommand({
      Type: GatewayType.ipsec_1,
      AmazonSideAsn: input.amazonSideAsn,
      TagSpecifications: nameTagSpecifications('vpn-gateway', input.name, input.tags),
    }),
  );
  if (!output.VpnGateway) throw new Error('CreateVpnGateway returned no gateway.');
  return toVirtualPrivateGatewaySummary(output.VpnGateway);
}

/** Waits for the attachment, so the lists that refresh next show it. */
export async function attachVirtualPrivateGateway(
  client: EC2Client,
  gatewayId: string,
  vpcId: string,
): Promise<void> {
  await client.send(new AttachVpnGatewayCommand({ VpnGatewayId: gatewayId, VpcId: vpcId }));
  await waitUntil(
    async () => (await getVirtualPrivateGateway(client, gatewayId)).attachmentState === 'attached',
    `the attachment of ${gatewayId}`,
  );
}

export async function detachVirtualPrivateGateway(
  client: EC2Client,
  gatewayId: string,
): Promise<void> {
  const { vpcId } = await getVirtualPrivateGateway(client, gatewayId);
  if (vpcId === null) {
    throw new VpcRequestError(
      'VpnGatewayNotAttached',
      `The virtual private gateway ${gatewayId} is not attached to a VPC.`,
    );
  }
  await client.send(new DetachVpnGatewayCommand({ VpnGatewayId: gatewayId, VpcId: vpcId }));
  await waitUntil(
    async () => (await getVirtualPrivateGateway(client, gatewayId)).vpcId === null,
    `the detachment of ${gatewayId}`,
  );
}

/** The emulator deletes a gateway that a VPN connection still uses, so it is checked first. */
export async function deleteVirtualPrivateGateway(
  client: EC2Client,
  gatewayId: string,
): Promise<void> {
  const { VpnConnections: connections = [] } = await client.send(
    new DescribeVpnConnectionsCommand({}),
  );
  const user = connections.find(
    ({ VpnGatewayId, State }) => VpnGatewayId === gatewayId && !GONE_STATES.has(State),
  );
  if (user) {
    throw new VpcRequestError(
      'DependencyViolation',
      `The virtual private gateway is used by the VPN connection ${user.VpnConnectionId}. Delete the connection first.`,
    );
  }
  await client.send(new DeleteVpnGatewayCommand({ VpnGatewayId: gatewayId }));
}
