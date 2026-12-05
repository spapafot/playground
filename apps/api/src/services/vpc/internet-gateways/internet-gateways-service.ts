import {
  AttachInternetGatewayCommand,
  CreateInternetGatewayCommand,
  DeleteInternetGatewayCommand,
  DescribeInternetGatewaysCommand,
  DetachInternetGatewayCommand,
  type EC2Client,
  type InternetGateway,
  paginateDescribeInternetGateways,
} from '@aws-sdk/client-ec2';
import { type Ec2Tag, nameFromTags, toTags } from '../../ec2/ec2-mappers.js';
import { VpcRequestError } from '../vpc-errors.js';
import { nameTagSpecifications } from '../vpc-tags.js';

const HTTP_NOT_FOUND = 404;
/** Attachment states that count as attached; the emulator answers "available" for one. */
const ATTACHED_STATES = new Set(['available', 'attached', 'attaching']);

export interface InternetGatewaySummary {
  internetGatewayId: string;
  /** The "Name" tag, or null. */
  name: string | null;
  state: 'attached' | 'detached';
  vpcId: string | null;
  ownerId: string | null;
  tags: Ec2Tag[];
}

export interface CreateInternetGatewayInput {
  name?: string;
  tags: Ec2Tag[];
}

export function toInternetGatewaySummary(gateway: InternetGateway): InternetGatewaySummary {
  const attachment = (gateway.Attachments ?? []).find((candidate) =>
    ATTACHED_STATES.has(candidate.State ?? ''),
  );
  return {
    internetGatewayId: gateway.InternetGatewayId ?? '',
    name: nameFromTags(gateway.Tags),
    state: attachment ? 'attached' : 'detached',
    vpcId: attachment?.VpcId ?? null,
    ownerId: gateway.OwnerId ?? null,
    tags: toTags(gateway.Tags),
  };
}

export async function listInternetGateways(client: EC2Client): Promise<InternetGatewaySummary[]> {
  const gateways: InternetGatewaySummary[] = [];
  for await (const page of paginateDescribeInternetGateways({ client }, {})) {
    gateways.push(...(page.InternetGateways ?? []).map(toInternetGatewaySummary));
  }
  return gateways;
}

async function describeInternetGateway(
  client: EC2Client,
  internetGatewayId: string,
): Promise<InternetGateway> {
  const output = await client.send(
    new DescribeInternetGatewaysCommand({ InternetGatewayIds: [internetGatewayId] }),
  );
  const gateway = output.InternetGateways?.[0];
  if (!gateway) {
    throw new VpcRequestError(
      'InvalidInternetGatewayID.NotFound',
      `The internet gateway ID '${internetGatewayId}' does not exist`,
      HTTP_NOT_FOUND,
    );
  }
  return gateway;
}

export async function getInternetGateway(
  client: EC2Client,
  internetGatewayId: string,
): Promise<InternetGatewaySummary> {
  return toInternetGatewaySummary(await describeInternetGateway(client, internetGatewayId));
}

export async function createInternetGateway(
  client: EC2Client,
  input: CreateInternetGatewayInput,
): Promise<InternetGatewaySummary> {
  const output = await client.send(
    new CreateInternetGatewayCommand({
      TagSpecifications: nameTagSpecifications('internet-gateway', input.name, input.tags),
    }),
  );
  if (!output.InternetGateway) throw new Error('CreateInternetGateway returned no gateway.');
  return toInternetGatewaySummary(output.InternetGateway);
}

export async function attachInternetGateway(
  client: EC2Client,
  internetGatewayId: string,
  vpcId: string,
): Promise<void> {
  await client.send(
    new AttachInternetGatewayCommand({ InternetGatewayId: internetGatewayId, VpcId: vpcId }),
  );
}

/** Detaches the gateway from the VPC it is attached to. */
export async function detachInternetGateway(
  client: EC2Client,
  internetGatewayId: string,
): Promise<void> {
  const gateway = await getInternetGateway(client, internetGatewayId);
  if (!gateway.vpcId) {
    throw new VpcRequestError(
      'Gateway.NotAttached',
      `The internet gateway ${internetGatewayId} is not attached to a VPC.`,
    );
  }
  await client.send(
    new DetachInternetGatewayCommand({
      InternetGatewayId: internetGatewayId,
      VpcId: gateway.vpcId,
    }),
  );
}

/**
 * Describes the gateway first: the emulator answers a delete of a missing ID with
 * InvalidInternetGatewayId.Malformed (400) instead of NotFound.
 */
export async function deleteInternetGateway(
  client: EC2Client,
  internetGatewayId: string,
): Promise<void> {
  await describeInternetGateway(client, internetGatewayId);
  await client.send(new DeleteInternetGatewayCommand({ InternetGatewayId: internetGatewayId }));
}
