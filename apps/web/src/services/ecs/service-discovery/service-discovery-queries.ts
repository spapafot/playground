import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { request, type ApiError } from '../../../api/client';
import { clustersQueryKeys } from '../clusters/clusters-queries';

const REGISTRATION_POLL_INTERVAL_MS = 5_000;

/** A Cloud Map service, which ECS services register their tasks in. */
export interface DiscoveryServiceSummary {
  id: string;
  arn: string;
  name: string;
  namespaceName: string;
  /** A or SRV; empty in a namespace that answers API calls only. */
  recordTypes: string[];
  ttlSeconds: number | null;
}

export interface DiscoveryInstance {
  /** The ID of the task. */
  id: string;
  /** Several services can register in one Cloud Map service, also from different clusters. */
  clusterName: string | null;
  serviceName: string | null;
  ipv4Address: string | null;
  port: number | null;
  healthStatus: string | null;
}

export interface DiscoveryServiceDetail extends DiscoveryServiceSummary {
  instances: DiscoveryInstance[];
}

/** Under the namespaces, so what makes a namespace or a service there refreshes these too. */
const DISCOVERY_SERVICES_KEY = [...clustersQueryKeys.namespaces, 'discovery-services'] as const;

export function useDiscoveryServices(): UseQueryResult<DiscoveryServiceSummary[], ApiError> {
  return useQuery<DiscoveryServiceSummary[], ApiError>({
    queryKey: DISCOVERY_SERVICES_KEY,
    queryFn: async () =>
      (await request<{ discoveryServices: DiscoveryServiceSummary[] }>('/ecs/discovery-services'))
        .discoveryServices,
  });
}

interface RegisteredService {
  clusterName: string;
  serviceName: string;
  runningCount: number;
}

/**
 * Tasks register a moment after they run, so this reads again until each running task of the
 * service is there.
 */
export function useDiscoveryService(
  id: string,
  { clusterName, serviceName, runningCount }: RegisteredService,
): UseQueryResult<DiscoveryServiceDetail, ApiError> {
  return useQuery<DiscoveryServiceDetail, ApiError>({
    queryKey: [...DISCOVERY_SERVICES_KEY, id],
    queryFn: async () =>
      (
        await request<{ discoveryService: DiscoveryServiceDetail }>(
          `/ecs/discovery-services/${encodeURIComponent(id)}`,
        )
      ).discoveryService,
    refetchInterval: ({ state }) => {
      if (!state.data) return false;
      const registered = state.data.instances.filter(
        (instance) => instance.clusterName === clusterName && instance.serviceName === serviceName,
      );
      return registered.length === runningCount ? false : REGISTRATION_POLL_INTERVAL_MS;
    },
  });
}
