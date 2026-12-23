import { request } from '../../../api/client';
import type { Ec2Tag } from '../../ec2/shared/ec2-shared-types';
import type { NameAndTagsInput } from '../components/CreateResourceForm';
import type { ListEdit } from '../components/list-edit';
import { createResourceApi } from '../resource-api';

export type LoadBalancerType = 'network' | 'gateway';
export type ServiceIpAddressType = 'ipv4' | 'ipv6';

/** The TXT record that proves who owns the domain of the private DNS name. */
export interface PrivateDnsVerification {
  /** "pendingVerification", "verified" or "failed". */
  state: string | null;
  type: string | null;
  name: string | null;
  value: string | null;
}

/** Mirrors EndpointServiceSummary of /api/vpc/endpoint-services. */
export interface EndpointServiceSummary {
  serviceId: string;
  name: string | null;
  serviceName: string | null;
  /** "Interface" (Network Load Balancers) or "GatewayLoadBalancer". */
  serviceType: string | null;
  state: string | null;
  availabilityZones: string[];
  acceptanceRequired: boolean;
  loadBalancerArns: string[];
  supportedIpAddressTypes: string[];
  privateDnsName: string | null;
  privateDnsVerification: PrivateDnsVerification | null;
  tags: Ec2Tag[];
}

/** Mirrors ServiceLoadBalancer: a Network or Gateway Load Balancer. */
export interface ServiceLoadBalancer {
  loadBalancerArn: string;
  name: string | null;
  type: LoadBalancerType;
  state: string | null;
  vpcId: string | null;
  ipAddressType: string | null;
  availabilityZones: string[];
  /** The endpoint service that uses it, or null. */
  endpointServiceId: string | null;
}

export interface EndpointConnection {
  endpointId: string;
  ownerId: string | null;
  state: string | null;
  ipAddressType: string | null;
  createdAt: string | null;
}

export interface EndpointServiceSettings {
  loadBalancerArns: string[];
  acceptanceRequired: boolean;
  privateDnsName?: string;
  supportedIpAddressTypes: ServiceIpAddressType[];
}

/** Only what changes is sent. */
export interface UpdateEndpointServiceInput {
  loadBalancerArns?: ListEdit;
  acceptanceRequired?: boolean;
  /** null removes the name. */
  privateDnsName?: string | null;
  supportedIpAddressTypes?: ListEdit;
}

export type ConnectionAnswer = 'accept' | 'reject';

const SEGMENT = 'endpoint-services';

const resourceApi = createResourceApi<
  EndpointServiceSummary,
  EndpointServiceSettings & NameAndTagsInput
>({
  segment: SEGMENT,
  singular: 'endpointService',
  plural: 'endpointServices',
});

export const endpointServicesApi = {
  ...resourceApi,

  listLoadBalancers: async (): Promise<ServiceLoadBalancer[]> =>
    (await request<{ loadBalancers: ServiceLoadBalancer[] }>(`/vpc/${SEGMENT}/load-balancers`))
      .loadBalancers,

  update: (serviceId: string, input: UpdateEndpointServiceInput): Promise<void> =>
    request<void>(resourceApi.pathOf(serviceId), { method: 'PATCH', body: input }),

  verifyPrivateDnsName: (serviceId: string): Promise<void> =>
    request<void>(`${resourceApi.pathOf(serviceId)}/private-dns-verification`, { method: 'POST' }),

  listConnections: async (serviceId: string): Promise<EndpointConnection[]> =>
    (
      await request<{ endpointConnections: EndpointConnection[] }>(
        `${resourceApi.pathOf(serviceId)}/connections`,
      )
    ).endpointConnections,

  answerConnection: (
    serviceId: string,
    endpointId: string,
    answer: ConnectionAnswer,
  ): Promise<void> =>
    request<void>(
      `${resourceApi.pathOf(serviceId)}/connections/${encodeURIComponent(endpointId)}`,
      { method: 'PUT', body: { answer } },
    ),
};
