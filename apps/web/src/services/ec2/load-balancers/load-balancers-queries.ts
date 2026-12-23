import {
  partialMatchKey,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryKey,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { queryKeys } from '../../../api/queries';
import { certificateOptionsQueryKey } from '../../../components/certificate-options';
import { metricTimeWindow, type MetricTimeRangeId } from '../../../components/metric-time-range';
import type { MetricsResult } from '../components/MetricsContainer';
import { ec2QueryKeys, invalidateEc2Areas, type Ec2QueryArea } from '../ec2-query-keys';
import type { Ec2Tag } from '../shared/ec2-shared-types';
import { targetsPollInterval } from '../target-groups/target-groups-queries';
import { loadBalancersApi } from './load-balancers-api';
import type {
  ClassicAttributes,
  ClassicInstanceHealth,
  ClassicLoadBalancerDetail,
  InstanceOption,
  KeyValueAttribute,
  ListenerCertificate,
  ListenerSummary,
  LoadBalancerResourceMap,
  LoadBalancerSummary,
  RuleSummary,
  SslPolicySummary,
  WebAclSummary,
} from './load-balancer-types';

/** Load balancers go provisioning -> active in under a second on the emulator. */
export const TRANSITION_POLL_INTERVAL_MS = 1000;
const PROVISIONING_STATE = 'provisioning';

const AREA = ec2QueryKeys.area('load-balancers');

/** Every load balancer query sits under ['ec2', 'load-balancers'], so one invalidation refreshes all. */
export const loadBalancerQueryKeys = {
  list: AREA,
  instances: [...AREA, 'instances'] as const,
  detail: (name: string) => [...AREA, 'elbv2', name] as const,
  listeners: (name: string) => [...loadBalancerQueryKeys.detail(name), 'listeners'] as const,
  rules: (name: string, listenerId: string) =>
    [...loadBalancerQueryKeys.listeners(name), listenerId, 'rules'] as const,
  certificates: (name: string, listenerId: string) =>
    [...loadBalancerQueryKeys.listeners(name), listenerId, 'certificates'] as const,
  url: (name: string) => [...loadBalancerQueryKeys.detail(name), 'url'] as const,
  sslPolicies: (type: string) => [...AREA, 'ssl-policies', type] as const,
  attributes: (name: string) => [...loadBalancerQueryKeys.detail(name), 'attributes'] as const,
  tags: (name: string) => [...loadBalancerQueryKeys.detail(name), 'tags'] as const,
  webAcls: [...AREA, 'web-acls'] as const,
  webAcl: (name: string) => [...loadBalancerQueryKeys.detail(name), 'web-acl'] as const,
  metrics: (name: string, range: string) =>
    [...loadBalancerQueryKeys.detail(name), 'metrics', range] as const,
  resourceMap: (name: string) => [...loadBalancerQueryKeys.detail(name), 'resource-map'] as const,
  classic: (name: string) => [...AREA, 'classic', name] as const,
  classicInstanceHealth: (name: string) =>
    [...loadBalancerQueryKeys.classic(name), 'instance-health'] as const,
  classicAttributes: (name: string) =>
    [...loadBalancerQueryKeys.classic(name), 'attributes'] as const,
  classicTags: (name: string) => [...loadBalancerQueryKeys.classic(name), 'tags'] as const,
};

/** Listeners and deletes change the target groups' "Load balancer" column too. */
export const LOAD_BALANCING_AREAS: readonly Ec2QueryArea[] = ['load-balancers', 'target-groups'];

function isProvisioning(loadBalancer: Pick<LoadBalancerSummary, 'state'> | undefined): boolean {
  return loadBalancer?.state === PROVISIONING_STATE;
}

export function useLoadBalancers(): UseQueryResult<LoadBalancerSummary[], ApiError> {
  return useQuery<LoadBalancerSummary[], ApiError>({
    queryKey: loadBalancerQueryKeys.list,
    queryFn: loadBalancersApi.listLoadBalancers,
    refetchInterval: (query) =>
      query.state.data?.some(isProvisioning) ? TRANSITION_POLL_INTERVAL_MS : false,
  });
}

export function useLoadBalancer(
  name: string,
  enabled = true,
): UseQueryResult<LoadBalancerSummary, ApiError> {
  return useQuery<LoadBalancerSummary, ApiError>({
    queryKey: loadBalancerQueryKeys.detail(name),
    queryFn: () => loadBalancersApi.getLoadBalancer(name),
    enabled,
    refetchInterval: (query) =>
      isProvisioning(query.state.data) ? TRANSITION_POLL_INTERVAL_MS : false,
  });
}

export function useClassicLoadBalancer(
  name: string,
  enabled = true,
): UseQueryResult<ClassicLoadBalancerDetail, ApiError> {
  return useQuery<ClassicLoadBalancerDetail, ApiError>({
    queryKey: loadBalancerQueryKeys.classic(name),
    queryFn: () => loadBalancersApi.getClassicLoadBalancer(name),
    enabled,
  });
}

export function useListeners(name: string): UseQueryResult<ListenerSummary[], ApiError> {
  return useQuery<ListenerSummary[], ApiError>({
    queryKey: loadBalancerQueryKeys.listeners(name),
    queryFn: () => loadBalancersApi.listListeners(name),
  });
}

export function useRules(
  name: string,
  listenerId: string | undefined,
): UseQueryResult<RuleSummary[], ApiError> {
  return useQuery<RuleSummary[], ApiError>({
    queryKey: loadBalancerQueryKeys.rules(name, listenerId ?? ''),
    queryFn: () => loadBalancersApi.listRules(name, listenerId ?? ''),
    enabled: listenerId !== undefined,
  });
}

export function useListenerCertificates(
  name: string,
  listenerId: string,
): UseQueryResult<ListenerCertificate[], ApiError> {
  return useQuery<ListenerCertificate[], ApiError>({
    queryKey: loadBalancerQueryKeys.certificates(name, listenerId),
    queryFn: () => loadBalancersApi.listCertificates(name, listenerId),
  });
}

/** The policies are fixed by the emulator's release, so they are read once. */
export function useSslPolicies(
  type: 'application' | 'network',
): UseQueryResult<SslPolicySummary[], ApiError> {
  return useQuery<SslPolicySummary[], ApiError>({
    queryKey: loadBalancerQueryKeys.sslPolicies(type),
    queryFn: () => loadBalancersApi.listSslPolicies(type),
    staleTime: Infinity,
  });
}

export function useLoadBalancerUrl(
  name: string,
  enabled: boolean,
): UseQueryResult<string | null, ApiError> {
  return useQuery<string | null, ApiError>({
    queryKey: loadBalancerQueryKeys.url(name),
    queryFn: () => loadBalancersApi.getUrl(name),
    enabled,
  });
}

export function useLoadBalancerAttributes(
  name: string,
): UseQueryResult<KeyValueAttribute[], ApiError> {
  return useQuery<KeyValueAttribute[], ApiError>({
    queryKey: loadBalancerQueryKeys.attributes(name),
    queryFn: () => loadBalancersApi.getAttributes(name),
  });
}

export function useLoadBalancerTags(name: string): UseQueryResult<Ec2Tag[], ApiError> {
  return useQuery<Ec2Tag[], ApiError>({
    queryKey: loadBalancerQueryKeys.tags(name),
    queryFn: () => loadBalancersApi.getTags(name),
  });
}

/** The regional web ACLs a load balancer can have. */
export function useWebAcls(enabled = true): UseQueryResult<WebAclSummary[], ApiError> {
  return useQuery<WebAclSummary[], ApiError>({
    queryKey: loadBalancerQueryKeys.webAcls,
    queryFn: loadBalancersApi.listWebAcls,
    enabled,
  });
}

export function useLoadBalancerWebAcl(
  name: string,
): UseQueryResult<WebAclSummary | null, ApiError> {
  return useQuery<WebAclSummary | null, ApiError>({
    queryKey: loadBalancerQueryKeys.webAcl(name),
    queryFn: () => loadBalancersApi.getWebAcl(name),
  });
}

export function useLoadBalancerMetrics(
  name: string,
  range: MetricTimeRangeId,
): UseQueryResult<MetricsResult, ApiError> {
  return useQuery<MetricsResult, ApiError>({
    queryKey: loadBalancerQueryKeys.metrics(name, range),
    queryFn: async () => {
      const window = metricTimeWindow(range);
      return { window, metrics: await loadBalancersApi.getMetrics(name, window) };
    },
  });
}

export function useLoadBalancerResourceMap(
  name: string,
): UseQueryResult<LoadBalancerResourceMap, ApiError> {
  return useQuery<LoadBalancerResourceMap, ApiError>({
    queryKey: loadBalancerQueryKeys.resourceMap(name),
    queryFn: () => loadBalancersApi.getResourceMap(name),
    refetchInterval: (query) =>
      targetsPollInterval(query.state.data?.targetGroups.flatMap((group) => group.targets)),
  });
}

export function useClassicInstanceHealth(
  name: string,
): UseQueryResult<ClassicInstanceHealth[], ApiError> {
  return useQuery<ClassicInstanceHealth[], ApiError>({
    queryKey: loadBalancerQueryKeys.classicInstanceHealth(name),
    queryFn: () => loadBalancersApi.listClassicInstanceHealth(name),
  });
}

export function useClassicAttributes(name: string): UseQueryResult<ClassicAttributes, ApiError> {
  return useQuery<ClassicAttributes, ApiError>({
    queryKey: loadBalancerQueryKeys.classicAttributes(name),
    queryFn: () => loadBalancersApi.getClassicAttributes(name),
  });
}

export function useClassicTags(name: string): UseQueryResult<Ec2Tag[], ApiError> {
  return useQuery<Ec2Tag[], ApiError>({
    queryKey: loadBalancerQueryKeys.classicTags(name),
    queryFn: () => loadBalancersApi.getClassicTags(name),
  });
}

/** The instance lookup of the target and instance pickers. */
export function useInstanceOptions(): UseQueryResult<InstanceOption[], ApiError> {
  return useQuery<InstanceOption[], ApiError>({
    queryKey: loadBalancerQueryKeys.instances,
    queryFn: loadBalancersApi.listInstances,
  });
}

/**
 * Any load balancing change: refreshes load balancers, target groups and the dashboard counts.
 * Pass other areas whose data the change shows up in.
 */
export function useLoadBalancingMutation<Variables, Result = unknown>(
  mutationFn: (variables: Variables) => Promise<Result>,
  areas: readonly Ec2QueryArea[] = LOAD_BALANCING_AREAS,
): UseMutationResult<Result, ApiError, Variables> {
  const queryClient = useQueryClient();
  const refresh = () =>
    Promise.all([
      invalidateEc2Areas(queryClient, areas),
      // A listener form can import a certificate into ACM
      queryClient.invalidateQueries({ queryKey: certificateOptionsQueryKey }),
    ]);
  return useMutation<Result, ApiError, Variables>({
    mutationFn,
    onSuccess: refresh,
    // A refusal can come from a change made elsewhere. The message does not wait for the refresh.
    onError: () => void refresh(),
  });
}

/**
 * Deletes a load balancing resource. Its own queries stay out of the refresh: refetching them for
 * the open split panel or page would answer 404 before the selection clears or the page
 * navigates away. The ones nothing shows any more are dropped.
 */
export function useDeleteLoadBalancingResource(
  mutationFn: () => Promise<unknown>,
  deletedKey: QueryKey,
  areas: readonly Ec2QueryArea[] = LOAD_BALANCING_AREAS,
): UseMutationResult<unknown, ApiError, void> {
  const queryClient = useQueryClient();
  return useMutation<unknown, ApiError, void>({
    mutationFn,
    onSuccess: async () => {
      queryClient.removeQueries({
        queryKey: deletedKey,
        predicate: (query) => query.getObserversCount() === 0,
      });
      await Promise.all([
        ...areas.map((area) =>
          queryClient.invalidateQueries({
            queryKey: ec2QueryKeys.area(area),
            predicate: (query) => !partialMatchKey(query.queryKey, deletedKey),
          }),
        ),
        queryClient.invalidateQueries({ queryKey: queryKeys.services }),
      ]);
    },
  });
}
