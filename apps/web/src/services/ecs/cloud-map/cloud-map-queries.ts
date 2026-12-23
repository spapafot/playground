import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { request, type ApiError } from '../../../api/client';
import { clustersQueryKeys } from '../clusters/clusters-queries';

/** A Cloud Map namespace: HTTP ones answer API calls only, DNS_PRIVATE ones have DNS names too. */
export interface NamespaceSummary {
  id: string;
  arn: string;
  name: string;
  type: string;
}

/** A service that uses a namespace for Service Connect. */
export interface NamespaceMember {
  serviceName: string;
  clusterName: string;
}

export function useNamespaces(): UseQueryResult<NamespaceSummary[], ApiError> {
  return useQuery<NamespaceSummary[], ApiError>({
    queryKey: clustersQueryKeys.namespaces,
    queryFn: async () =>
      (await request<{ namespaces: NamespaceSummary[] }>('/ecs/namespaces')).namespaces,
  });
}

export function useNamespaceMembers(
  namespace: string,
): UseQueryResult<NamespaceMember[], ApiError> {
  return useQuery<NamespaceMember[], ApiError>({
    queryKey: [...clustersQueryKeys.namespaces, 'members', namespace],
    queryFn: async () => {
      const query = new URLSearchParams({ namespace });
      return (
        await request<{ members: NamespaceMember[] }>(`/ecs/namespace-members?${query.toString()}`)
      ).members;
    },
  });
}
