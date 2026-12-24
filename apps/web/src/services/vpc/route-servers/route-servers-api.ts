import { request } from '../../../api/client';
import type { Ec2Tag } from '../../ec2/shared/ec2-shared-types';
import type { NameAndTagsInput } from '../components/CreateResourceForm';
import { createResourceApi } from '../resource-api';

/** Mirrors RouteServerSummary of /api/vpc/route-servers. */
export interface RouteServerSummary {
  routeServerId: string;
  name: string | null;
  state: string | null;
  amazonSideAsn: number | null;
  vpcId: string | null;
  associationState: string | null;
  persistRoutesState: string | null;
  /** Minutes; null while routes are not persisted. */
  persistRoutesDuration: number | null;
  tags: Ec2Tag[];
}

export interface RouteServerSettings {
  amazonSideAsn: number;
  persistRoutesDuration: number | null;
}

export interface RouteServerEndpoint {
  endpointId: string;
  name: string | null;
  state: string | null;
  failureReason: string | null;
  subnetId: string | null;
  networkInterfaceId: string | null;
  networkInterfaceAddress: string | null;
  tags: Ec2Tag[];
}

export type LivenessDetection = 'bgp-keepalive' | 'bfd';

export interface RouteServerPeer {
  peerId: string;
  name: string | null;
  state: string | null;
  failureReason: string | null;
  endpointId: string | null;
  peerAddress: string | null;
  peerAsn: number | null;
  livenessDetection: string | null;
  bgpStatus: string | null;
  bfdStatus: string | null;
  tags: Ec2Tag[];
}

export interface RouteServerPeerSettings {
  endpointId: string;
  peerAddress: string;
  peerAsn: number;
  livenessDetection: LivenessDetection;
}

export interface RouteServerPropagation {
  routeTableId: string;
  state: string | null;
}

const resourceApi = createResourceApi<RouteServerSummary, RouteServerSettings & NameAndTagsInput>({
  segment: 'route-servers',
  singular: 'routeServer',
  plural: 'routeServers',
});

const partPath = (routeServerId: string, part: string, id?: string) =>
  `${resourceApi.pathOf(routeServerId)}/${part}${id ? `/${encodeURIComponent(id)}` : ''}`;

export const routeServersApi = {
  ...resourceApi,

  updatePersistRoutes: (
    routeServerId: string,
    change: Pick<RouteServerSettings, 'persistRoutesDuration'>,
  ): Promise<void> =>
    request<void>(resourceApi.pathOf(routeServerId), { method: 'PATCH', body: change }),

  associate: (routeServerId: string, vpcId: string): Promise<void> =>
    request<void>(partPath(routeServerId, 'association'), { method: 'PUT', body: { vpcId } }),
  disassociate: (routeServerId: string): Promise<void> =>
    request<void>(partPath(routeServerId, 'association'), { method: 'DELETE' }),

  listEndpoints: async (routeServerId: string): Promise<RouteServerEndpoint[]> =>
    (await request<{ endpoints: RouteServerEndpoint[] }>(partPath(routeServerId, 'endpoints')))
      .endpoints,
  createEndpoint: (
    routeServerId: string,
    input: { subnetId: string } & NameAndTagsInput,
  ): Promise<unknown> =>
    request(partPath(routeServerId, 'endpoints'), { method: 'POST', body: input }),
  deleteEndpoint: (routeServerId: string, endpointId: string): Promise<void> =>
    request<void>(partPath(routeServerId, 'endpoints', endpointId), { method: 'DELETE' }),

  listPeers: async (routeServerId: string): Promise<RouteServerPeer[]> =>
    (await request<{ peers: RouteServerPeer[] }>(partPath(routeServerId, 'peers'))).peers,
  createPeer: (
    routeServerId: string,
    input: RouteServerPeerSettings & NameAndTagsInput,
  ): Promise<unknown> => request(partPath(routeServerId, 'peers'), { method: 'POST', body: input }),
  deletePeer: (routeServerId: string, peerId: string): Promise<void> =>
    request<void>(partPath(routeServerId, 'peers', peerId), { method: 'DELETE' }),

  listPropagations: async (routeServerId: string): Promise<RouteServerPropagation[]> =>
    (
      await request<{ propagations: RouteServerPropagation[] }>(
        partPath(routeServerId, 'propagations'),
      )
    ).propagations,
  enablePropagation: (routeServerId: string, routeTableId: string): Promise<void> =>
    request<void>(partPath(routeServerId, 'propagations', routeTableId), { method: 'PUT' }),
  disablePropagation: (routeServerId: string, routeTableId: string): Promise<void> =>
    request<void>(partPath(routeServerId, 'propagations', routeTableId), { method: 'DELETE' }),
};
