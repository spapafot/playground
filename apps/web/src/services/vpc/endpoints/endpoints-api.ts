import { request } from '../../../api/client';
import type { Ec2Tag } from '../../ec2/shared/ec2-shared-types';
import type { ListEdit } from '../components/list-edit';

export type EndpointType = 'Gateway' | 'Interface' | 'GatewayLoadBalancer' | 'InstanceConnect';
export type EndpointIpAddressType = 'ipv4' | 'ipv6' | 'dualstack';

/** Mirrors EndpointSummary of /api/vpc/endpoints. */
export interface EndpointSummary {
  endpointId: string;
  name: string | null;
  /** An EndpointType. */
  endpointType: string | null;
  state: string | null;
  stateMessage: string | null;
  serviceName: string | null;
  vpcId: string | null;
  subnetIds: string[];
  routeTableIds: string[];
  securityGroupIds: string[];
  networkInterfaceIds: string[];
  ipAddressType: string | null;
  privateDnsEnabled: boolean;
  dnsNames: string[];
  policyDocument: string | null;
  preserveClientIp: boolean | null;
  createdAt: string | null;
  tags: Ec2Tag[];
}

/** Mirrors EndpointServiceOption. S3 is listed twice, once per service type. */
export interface EndpointService {
  serviceName: string;
  serviceType: string | null;
  owner: string | null;
  hasPrivateDnsName: boolean;
  supportsPolicy: boolean;
  supportsIpv6: boolean;
  availabilityZones: string[];
}

interface NameAndTags {
  name?: string;
  tags: Ec2Tag[];
}

interface ServiceEndpoint extends NameAndTags {
  vpcId: string;
  serviceName: string;
}

export type CreateEndpointInput =
  | (ServiceEndpoint & { type: 'Gateway'; routeTableIds: string[]; policyDocument?: string })
  | (ServiceEndpoint & {
      type: 'Interface';
      subnets: Array<{ subnetId: string; ipv4Address?: string }>;
      securityGroupIds: string[];
      privateDnsEnabled: boolean;
      ipAddressType: EndpointIpAddressType;
      policyDocument?: string;
    })
  | (ServiceEndpoint & {
      type: 'GatewayLoadBalancer';
      subnetId: string;
      ipAddressType: EndpointIpAddressType;
    })
  | (NameAndTags & {
      type: 'InstanceConnect';
      subnetId: string;
      securityGroupIds: string[];
      preserveClientIp: boolean;
      ipAddressType: EndpointIpAddressType;
    });

export interface UpdateEndpointInput {
  routeTableIds?: ListEdit;
  subnetIds?: ListEdit;
  securityGroupIds?: ListEdit;
  /**
   * null puts the full access policy back. The API refuses the save when `previous` is no longer
   * the policy of the endpoint.
   */
  policy?: { document: string | null; previous: string | null };
  privateDnsEnabled?: boolean;
  preserveClientIp?: boolean;
}

const ENDPOINTS_API_PATH = '/vpc/endpoints';

function endpointPath(endpointId: string): string {
  return `${ENDPOINTS_API_PATH}/${encodeURIComponent(endpointId)}`;
}

export const endpointsApi = {
  list: async (): Promise<EndpointSummary[]> =>
    (await request<{ endpoints: EndpointSummary[] }>(ENDPOINTS_API_PATH)).endpoints,

  get: async (endpointId: string): Promise<EndpointSummary> =>
    (await request<{ endpoint: EndpointSummary }>(endpointPath(endpointId))).endpoint,

  /** Every service of the Region, or the one with this name. */
  listServices: async (serviceName?: string): Promise<EndpointService[]> => {
    const query = serviceName ? `?serviceName=${encodeURIComponent(serviceName)}` : '';
    const path = `${ENDPOINTS_API_PATH}/services${query}`;
    return (await request<{ services: EndpointService[] }>(path)).services;
  },

  create: async (input: CreateEndpointInput): Promise<EndpointSummary> =>
    (
      await request<{ endpoint: EndpointSummary }>(ENDPOINTS_API_PATH, {
        method: 'POST',
        body: input,
      })
    ).endpoint,

  update: (endpointId: string, input: UpdateEndpointInput): Promise<void> =>
    request<void>(endpointPath(endpointId), { method: 'PATCH', body: input }),

  delete: (endpointId: string): Promise<void> =>
    request<void>(endpointPath(endpointId), { method: 'DELETE' }),
};
