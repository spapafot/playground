import { request } from '../../../api/client';
import type { Ec2Tag } from '../../ec2/shared/ec2-shared-types';
import { createResourceApi } from '../resource-api';

export interface PeeredVpc {
  vpcId: string | null;
  ownerId: string | null;
  region: string | null;
  cidrBlocks: string[];
  ipv6CidrBlocks: string[];
  /** Whether its public DNS hostnames resolve to private addresses from the other VPC. */
  allowsRemoteDnsResolution: boolean;
}

/** Mirrors PeeringConnectionSummary of /api/vpc/peering-connections. */
export interface PeeringConnectionSummary {
  peeringConnectionId: string;
  name: string | null;
  status: string | null;
  statusMessage: string | null;
  requester: PeeredVpc;
  accepter: PeeredVpc;
  expiresAt: string | null;
  tags: Ec2Tag[];
}

export interface CreatePeeringConnectionInput {
  name?: string;
  requesterVpcId: string;
  accepterVpcId: string;
  tags: Ec2Tag[];
}

export interface PeeringDnsSettings {
  requester: boolean;
  accepter: boolean;
}

/** A route table that sends traffic through the peering connection. */
export interface PeeringRouteTable {
  routeTableId: string;
  name: string | null;
  vpcId: string | null;
  destinations: string[];
}

const resourceApi = createResourceApi<PeeringConnectionSummary, CreatePeeringConnectionInput>({
  segment: 'peering-connections',
  singular: 'peeringConnection',
  plural: 'peeringConnections',
});

export const peeringConnectionsApi = {
  ...resourceApi,

  listRouteTables: async (id: string): Promise<PeeringRouteTable[]> =>
    (await request<{ routeTables: PeeringRouteTable[] }>(`${resourceApi.pathOf(id)}/route-tables`))
      .routeTables,

  accept: (id: string): Promise<void> =>
    request<void>(`${resourceApi.pathOf(id)}/accept`, { method: 'POST' }),

  reject: (id: string): Promise<void> =>
    request<void>(`${resourceApi.pathOf(id)}/reject`, { method: 'POST' }),

  /** The API keeps the setting of a side that is left out. */
  updateDnsSettings: (id: string, changes: Partial<PeeringDnsSettings>): Promise<void> =>
    request<void>(`${resourceApi.pathOf(id)}/dns-settings`, { method: 'PATCH', body: changes }),

  deleteWithRoutes: (id: string): Promise<void> =>
    request<void>(`${resourceApi.pathOf(id)}?deleteRoutes=true`, { method: 'DELETE' }),
};
