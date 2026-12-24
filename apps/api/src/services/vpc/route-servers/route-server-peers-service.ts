import {
  CreateRouteServerPeerCommand,
  DeleteRouteServerPeerCommand,
  type EC2Client,
  paginateDescribeRouteServerPeers,
  type RouteServerPeer,
  type RouteServerPeerLivenessMode,
} from '@aws-sdk/client-ec2';
import { type Ec2Tag, nameFromTags, toTags } from '../../ec2/ec2-mappers.js';
import { invalidInputError } from '../vpc-errors.js';
import { collect } from '../vpc-pages.js';
import { nameTagSpecifications } from '../vpc-tags.js';
import { waitUntil } from '../vpcs/wait.js';
import { listLiveRouteServerEndpoints } from './route-server-endpoints-service.js';

export interface RouteServerPeerSummary {
  peerId: string;
  name: string | null;
  state: string | null;
  failureReason: string | null;
  endpointId: string | null;
  peerAddress: string | null;
  peerAsn: number | null;
  /** "bgp-keepalive" or "bfd". */
  livenessDetection: string | null;
  /** "up" or "down". */
  bgpStatus: string | null;
  /** Null for a peer without BFD. */
  bfdStatus: string | null;
  tags: Ec2Tag[];
}

export interface CreateRouteServerPeerInput {
  name?: string;
  endpointId: string;
  peerAddress: string;
  peerAsn: number;
  livenessDetection: RouteServerPeerLivenessMode;
  tags: Ec2Tag[];
}

function toPeerSummary(peer: RouteServerPeer): RouteServerPeerSummary {
  return {
    peerId: peer.RouteServerPeerId ?? '',
    name: nameFromTags(peer.Tags),
    state: peer.State ?? null,
    failureReason: peer.FailureReason ?? null,
    endpointId: peer.RouteServerEndpointId ?? null,
    peerAddress: peer.PeerAddress ?? null,
    peerAsn: peer.BgpOptions?.PeerAsn ?? null,
    livenessDetection: peer.BgpOptions?.PeerLivenessDetection ?? null,
    bgpStatus: peer.BgpStatus?.Status ?? null,
    bfdStatus: peer.BfdStatus?.Status ?? null,
    tags: toTags(peer.Tags),
  };
}

/** Deleted peers stay listed. */
export async function listRouteServerPeers(
  client: EC2Client,
  routeServerId: string,
): Promise<RouteServerPeerSummary[]> {
  const peers = await collect(
    paginateDescribeRouteServerPeers(
      { client },
      { Filters: [{ Name: 'route-server-id', Values: [routeServerId] }] },
    ),
    (page) => page.RouteServerPeers,
  );
  return peers.map(toPeerSummary);
}

export async function createRouteServerPeer(
  client: EC2Client,
  routeServerId: string,
  input: CreateRouteServerPeerInput,
): Promise<RouteServerPeerSummary> {
  // The call takes the endpoint only, so one of another route server would be accepted
  const endpoints = await listLiveRouteServerEndpoints(client, 'route-server-id', routeServerId);
  if (!endpoints.some((endpoint) => endpoint.endpointId === input.endpointId)) {
    throw invalidInputError(`${input.endpointId} is not an endpoint of ${routeServerId}.`);
  }
  const { RouteServerPeer: peer } = await client.send(
    new CreateRouteServerPeerCommand({
      RouteServerEndpointId: input.endpointId,
      PeerAddress: input.peerAddress,
      BgpOptions: { PeerAsn: input.peerAsn, PeerLivenessDetection: input.livenessDetection },
      TagSpecifications: nameTagSpecifications('route-server-peer', input.name, input.tags),
    }),
  );
  if (!peer) throw new Error('CreateRouteServerPeer returned no peer.');
  return toPeerSummary(peer);
}

/** Waits until the peer is gone, because its endpoint cannot be deleted until then. */
export async function deleteRouteServerPeer(
  client: EC2Client,
  routeServerId: string,
  peerId: string,
): Promise<void> {
  await client.send(new DeleteRouteServerPeerCommand({ RouteServerPeerId: peerId }));
  await waitUntil(
    async () =>
      (await listRouteServerPeers(client, routeServerId)).every(
        (peer) => peer.peerId !== peerId || peer.state === 'deleted',
      ),
    `the deletion of ${peerId}`,
  );
}
