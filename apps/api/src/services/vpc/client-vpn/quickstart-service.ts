import type { EC2Client } from '@aws-sdk/client-ec2';
import type { Ec2Tag } from '../../ec2/ec2-mappers.js';
import { addAuthorizationRule } from './access-service.js';
import { listVpcCidrBlocks } from './client-cidr.js';
import {
  type ClientVpnEndpointSummary,
  createClientVpnEndpoint,
  deleteClientVpnEndpoint,
  getClientVpnEndpoint,
} from './endpoints-service.js';
import {
  associateTargetNetwork,
  disassociateTargetNetwork,
  listTargetNetworks,
} from './target-networks-service.js';

export interface QuickstartInput {
  name?: string;
  clientCidrBlock: string;
  vpcId: string;
  /** One per Availability Zone. */
  subnetIds: string[];
  serverCertificateArn: string;
  tags: Ec2Tag[];
}

const DEFAULT_SETTINGS = {
  description: '',
  endpointIpAddressType: 'ipv4',
  trafficIpAddressType: 'ipv4',
  transportProtocol: 'udp',
  samlProviderArn: null,
  connectionLog: null,
  clientConnectHandlerArn: null,
  dnsServers: [],
  splitTunnel: false,
  securityGroupIds: [],
  vpnPort: 443,
  sessionTimeoutHours: 24,
  disconnectOnSessionTimeout: true,
  loginBanner: null,
  clientRouteEnforcement: false,
} as const;

async function removeEndpoint(client: EC2Client, endpointId: string): Promise<void> {
  for (const { associationId } of await listTargetNetworks(client, endpointId)) {
    await disassociateTargetNetwork(client, endpointId, associationId);
  }
  await deleteClientVpnEndpoint(client, endpointId);
}

/**
 * An endpoint that works at once: it is associated with the subnets, and all users may reach
 * the VPC. A failed step removes the endpoint again.
 */
export async function createQuickstartEndpoint(
  client: EC2Client,
  input: QuickstartInput,
): Promise<ClientVpnEndpointSummary> {
  const endpoint = await createClientVpnEndpoint(client, {
    ...DEFAULT_SETTINGS,
    dnsServers: [],
    securityGroupIds: [],
    name: input.name,
    clientCidrBlock: input.clientCidrBlock,
    vpcId: input.vpcId,
    serverCertificateArn: input.serverCertificateArn,
    clientCertificateArn: input.serverCertificateArn,
    tags: input.tags,
  });
  const endpointId = endpoint.clientVpnEndpointId;
  try {
    for (const subnetId of input.subnetIds) {
      await associateTargetNetwork(client, endpoint, subnetId);
    }
    for (const destinationCidrBlock of await listVpcCidrBlocks(client, input.vpcId)) {
      await addAuthorizationRule(client, endpointId, {
        destinationCidrBlock,
        accessGroupId: null,
        description: 'All users to the VPC',
      });
    }
  } catch (error) {
    // The first error is the one to report, also when the clean-up fails
    await removeEndpoint(client, endpointId).catch(() => undefined);
    throw error;
  }
  return getClientVpnEndpoint(client, endpointId);
}
