import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { createResourceQueries } from '../resource-queries';
import { useVpcMutation } from '../vpc-mutations';
import { vpcQueryKeys } from '../vpc-query-keys';
import {
  type ConnectionAnswer,
  type EndpointConnection,
  endpointServicesApi,
  type ServiceLoadBalancer,
  type UpdateEndpointServiceInput,
} from './endpoint-services-api';

const AREA = 'endpoint-services';
const POLL_INTERVAL_MS = 1500;
const CHANGING_CONNECTION_STATES: ReadonlySet<string | null> = new Set(['pending', 'deleting']);

export const {
  useList: useOwnEndpointServices,
  useOne: useEndpointService,
  useCreate: useCreateEndpointService,
  useDelete: useDeleteEndpointService,
} = createResourceQueries({
  area: AREA,
  api: endpointServicesApi,
  isChanging: ({ privateDnsVerification }) =>
    privateDnsVerification?.state === 'pendingVerification',
});

/** The Network and Gateway Load Balancers, which the EC2 pages create and delete. */
export function useServiceLoadBalancers(): UseQueryResult<ServiceLoadBalancer[], ApiError> {
  return useQuery<ServiceLoadBalancer[], ApiError>({
    queryKey: [...vpcQueryKeys.area(AREA), 'load-balancers'],
    queryFn: endpointServicesApi.listLoadBalancers,
  });
}

export function useUpdateEndpointService(serviceId: string) {
  return useVpcMutation(
    (input: UpdateEndpointServiceInput) => endpointServicesApi.update(serviceId, input),
    { vpc: [AREA] },
  );
}

export function useVerifyPrivateDnsName() {
  return useVpcMutation(endpointServicesApi.verifyPrivateDnsName, { vpc: [AREA] });
}

export function useEndpointConnections(
  serviceId: string,
): UseQueryResult<EndpointConnection[], ApiError> {
  return useQuery<EndpointConnection[], ApiError>({
    queryKey: [...vpcQueryKeys.resource(AREA, serviceId), 'connections'],
    queryFn: () => endpointServicesApi.listConnections(serviceId),
    refetchInterval: ({ state }) =>
      state.data?.some((connection) => CHANGING_CONNECTION_STATES.has(connection.state))
        ? POLL_INTERVAL_MS
        : false,
  });
}

export function useAnswerConnection(serviceId: string, answer: ConnectionAnswer) {
  return useVpcMutation(
    (endpointId: string) => endpointServicesApi.answerConnection(serviceId, endpointId, answer),
    { vpc: [AREA, 'endpoints'] },
  );
}
