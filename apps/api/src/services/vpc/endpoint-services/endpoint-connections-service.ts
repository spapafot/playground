import {
  AcceptVpcEndpointConnectionsCommand,
  type EC2Client,
  paginateDescribeVpcEndpointConnections,
  RejectVpcEndpointConnectionsCommand,
  type UnsuccessfulItem,
  type VpcEndpointConnection,
} from '@aws-sdk/client-ec2';
import { toIsoTime } from '../../ec2/ec2-mappers.js';
import { VpcRequestError } from '../vpc-errors.js';
import { collect } from '../vpc-pages.js';

export interface EndpointConnection {
  endpointId: string;
  ownerId: string | null;
  /** "pendingAcceptance", "pending", "available", "rejected" and so on. */
  state: string | null;
  ipAddressType: string | null;
  createdAt: string | null;
}

function toEndpointConnection(connection: VpcEndpointConnection): EndpointConnection {
  return {
    endpointId: connection.VpcEndpointId ?? '',
    ownerId: connection.VpcEndpointOwner ?? null,
    state: connection.VpcEndpointState ?? null,
    ipAddressType: connection.IpAddressType ?? null,
    createdAt: toIsoTime(connection.CreationTimestamp),
  };
}

export async function listEndpointConnections(
  client: EC2Client,
  serviceId: string,
): Promise<EndpointConnection[]> {
  const connections = await collect(
    paginateDescribeVpcEndpointConnections(
      { client },
      { Filters: [{ Name: 'service-id', Values: [serviceId] }] },
    ),
    (page) => page.VpcEndpointConnections,
  );
  return connections.map(toEndpointConnection);
}

/** Both calls answer 200 with the failures in the body. */
function assertAnswered(unsuccessful: UnsuccessfulItem[] | undefined, endpointId: string): void {
  const failure = unsuccessful?.[0];
  if (!failure) return;
  throw new VpcRequestError(
    failure.Error?.Code ?? 'IncorrectState',
    failure.Error?.Message ?? `Could not answer the connection request of ${endpointId}.`,
  );
}

export type ConnectionAnswer = 'accept' | 'reject';

export async function answerEndpointConnection(
  client: EC2Client,
  serviceId: string,
  endpointId: string,
  answer: ConnectionAnswer,
): Promise<void> {
  const input = { ServiceId: serviceId, VpcEndpointIds: [endpointId] };
  const output =
    answer === 'accept'
      ? await client.send(new AcceptVpcEndpointConnectionsCommand(input))
      : await client.send(new RejectVpcEndpointConnectionsCommand(input));
  assertAnswered(output.Unsuccessful, endpointId);
}
