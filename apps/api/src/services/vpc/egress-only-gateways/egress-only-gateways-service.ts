import {
  CreateEgressOnlyInternetGatewayCommand,
  DeleteEgressOnlyInternetGatewayCommand,
  DescribeEgressOnlyInternetGatewaysCommand,
  type EC2Client,
  type EgressOnlyInternetGateway,
  paginateDescribeEgressOnlyInternetGateways,
} from '@aws-sdk/client-ec2';
import { type Ec2Tag, nameFromTags, toTags } from '../../ec2/ec2-mappers.js';
import { notFoundError } from '../vpc-errors.js';
import { collect } from '../vpc-pages.js';
import { nameTagSpecifications } from '../vpc-tags.js';

export interface EgressOnlyGatewaySummary {
  egressOnlyInternetGatewayId: string;
  name: string | null;
  /** The state of the attachment, for example "attached". */
  state: string | null;
  vpcId: string | null;
  tags: Ec2Tag[];
}

export interface CreateEgressOnlyGatewayInput {
  name?: string;
  vpcId: string;
  tags: Ec2Tag[];
}

export function toEgressOnlyGatewaySummary(
  gateway: EgressOnlyInternetGateway,
): EgressOnlyGatewaySummary {
  const attachment = gateway.Attachments?.[0];
  return {
    egressOnlyInternetGatewayId: gateway.EgressOnlyInternetGatewayId ?? '',
    name: nameFromTags(gateway.Tags),
    state: attachment?.State ?? null,
    vpcId: attachment?.VpcId ?? null,
    tags: toTags(gateway.Tags),
  };
}

export async function listEgressOnlyGateways(
  client: EC2Client,
): Promise<EgressOnlyGatewaySummary[]> {
  const gateways = await collect(
    paginateDescribeEgressOnlyInternetGateways({ client }, {}),
    (page) => page.EgressOnlyInternetGateways,
  );
  return gateways.map(toEgressOnlyGatewaySummary);
}

/** The emulator answers a missing ID with an empty list. */
export async function getEgressOnlyGateway(
  client: EC2Client,
  gatewayId: string,
): Promise<EgressOnlyGatewaySummary> {
  const output = await client.send(
    new DescribeEgressOnlyInternetGatewaysCommand({ EgressOnlyInternetGatewayIds: [gatewayId] }),
  );
  const gateway = output.EgressOnlyInternetGateways?.[0];
  if (!gateway) {
    throw notFoundError(
      'InvalidEgressOnlyInternetGatewayId.NotFound',
      'egress-only internet gateway',
      gatewayId,
    );
  }
  return toEgressOnlyGatewaySummary(gateway);
}

export async function createEgressOnlyGateway(
  client: EC2Client,
  input: CreateEgressOnlyGatewayInput,
): Promise<EgressOnlyGatewaySummary> {
  const output = await client.send(
    new CreateEgressOnlyInternetGatewayCommand({
      VpcId: input.vpcId,
      TagSpecifications: nameTagSpecifications(
        'egress-only-internet-gateway',
        input.name,
        input.tags,
      ),
    }),
  );
  if (!output.EgressOnlyInternetGateway) {
    throw new Error('CreateEgressOnlyInternetGateway returned no gateway.');
  }
  return toEgressOnlyGatewaySummary(output.EgressOnlyInternetGateway);
}

export async function deleteEgressOnlyGateway(client: EC2Client, gatewayId: string): Promise<void> {
  await getEgressOnlyGateway(client, gatewayId);
  await client.send(
    new DeleteEgressOnlyInternetGatewayCommand({ EgressOnlyInternetGatewayId: gatewayId }),
  );
}
