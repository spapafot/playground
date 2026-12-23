import {
  ApplySecurityGroupsToClientVpnTargetNetworkCommand,
  AssociateClientVpnTargetNetworkCommand,
  DescribeSubnetsCommand,
  DisassociateClientVpnTargetNetworkCommand,
  type EC2Client,
  paginateDescribeClientVpnTargetNetworks,
} from '@aws-sdk/client-ec2';
import { notFoundError } from '../vpc-errors.js';
import { collect } from '../vpc-pages.js';
import { waitUntil } from '../vpcs/wait.js';
import { assertClientCidrFitsVpc } from './client-cidr.js';

const ASSOCIATING = 'associating';

export interface TargetNetworkSummary {
  associationId: string;
  subnetId: string | null;
  vpcId: string | null;
  /** "associating", "associated", "association-failed" or "disassociating". */
  state: string | null;
  securityGroupIds: string[];
}

export async function listTargetNetworks(
  client: EC2Client,
  endpointId: string,
): Promise<TargetNetworkSummary[]> {
  const networks = await collect(
    paginateDescribeClientVpnTargetNetworks({ client }, { ClientVpnEndpointId: endpointId }),
    (page) => page.ClientVpnTargetNetworks,
  );
  return networks.map((network) => ({
    associationId: network.AssociationId ?? '',
    subnetId: network.TargetNetworkId ?? null,
    vpcId: network.VpcId ?? null,
    state: network.Status?.Code ?? null,
    securityGroupIds: network.SecurityGroups ?? [],
  }));
}

/** Waits for the association, because routes through the subnet need it. */
export async function associateTargetNetwork(
  client: EC2Client,
  endpoint: { clientVpnEndpointId: string; clientCidrBlock: string | null },
  subnetId: string,
): Promise<void> {
  const { clientVpnEndpointId: endpointId, clientCidrBlock } = endpoint;
  const { Subnets } = await client.send(new DescribeSubnetsCommand({ SubnetIds: [subnetId] }));
  const vpcId = Subnets?.[0]?.VpcId;
  if (!vpcId) throw notFoundError('InvalidSubnetID.NotFound', 'subnet', subnetId);
  if (clientCidrBlock) await assertClientCidrFitsVpc(client, clientCidrBlock, vpcId);

  const { AssociationId: associationId } = await client.send(
    new AssociateClientVpnTargetNetworkCommand({
      ClientVpnEndpointId: endpointId,
      SubnetId: subnetId,
    }),
  );
  await waitUntil(
    async () =>
      (await listTargetNetworks(client, endpointId)).every(
        (network) => network.associationId !== associationId || network.state !== ASSOCIATING,
      ),
    `the association of ${subnetId}`,
  );
}

/** Waits until the association is gone, because the endpoint cannot be deleted before. */
export async function disassociateTargetNetwork(
  client: EC2Client,
  endpointId: string,
  associationId: string,
): Promise<void> {
  await client.send(
    new DisassociateClientVpnTargetNetworkCommand({
      ClientVpnEndpointId: endpointId,
      AssociationId: associationId,
    }),
  );
  await waitUntil(
    async () =>
      (await listTargetNetworks(client, endpointId)).every(
        (network) => network.associationId !== associationId,
      ),
    `the disassociation of ${associationId}`,
  );
}

export async function applySecurityGroups(
  client: EC2Client,
  endpointId: string,
  vpcId: string,
  securityGroupIds: string[],
): Promise<void> {
  await client.send(
    new ApplySecurityGroupsToClientVpnTargetNetworkCommand({
      ClientVpnEndpointId: endpointId,
      VpcId: vpcId,
      SecurityGroupIds: securityGroupIds,
    }),
  );
}
