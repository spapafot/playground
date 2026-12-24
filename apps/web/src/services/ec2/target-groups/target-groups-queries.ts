import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { metricTimeWindow, type MetricTimeRangeId } from '../../../components/metric-time-range';
import type { MetricsResult } from '../components/MetricsContainer';
import { ec2QueryKeys } from '../ec2-query-keys';
import type { KeyValueAttribute } from '../load-balancers/load-balancer-types';
import type { Ec2Tag } from '../shared/ec2-shared-types';
import { targetGroupsApi } from './target-groups-api';
import type { RegisteredTarget, TargetGroupSummary } from './target-group-types';

/** A target is "initial" for under a second; draining lasts the deregistration delay. */
const INITIAL_POLL_INTERVAL_MS = 1000;
const DRAINING_POLL_INTERVAL_MS = 5000;

const AREA = ec2QueryKeys.area('target-groups');

export const targetGroupQueryKeys = {
  list: AREA,
  detail: (name: string) => ec2QueryKeys.resource('target-groups', name),
  targets: (name: string) => [...targetGroupQueryKeys.detail(name), 'targets'] as const,
  attributes: (name: string) => [...targetGroupQueryKeys.detail(name), 'attributes'] as const,
  tags: (name: string) => [...targetGroupQueryKeys.detail(name), 'tags'] as const,
  metrics: (name: string, range: string) =>
    [...targetGroupQueryKeys.detail(name), 'metrics', range] as const,
};

export function useTargetGroups(): UseQueryResult<TargetGroupSummary[], ApiError> {
  return useQuery<TargetGroupSummary[], ApiError>({
    queryKey: targetGroupQueryKeys.list,
    queryFn: targetGroupsApi.listTargetGroups,
  });
}

export function useTargetGroup(name: string): UseQueryResult<TargetGroupSummary, ApiError> {
  return useQuery<TargetGroupSummary, ApiError>({
    queryKey: targetGroupQueryKeys.detail(name),
    queryFn: () => targetGroupsApi.getTargetGroup(name),
  });
}

export function targetsPollInterval(
  targets: ReadonlyArray<Pick<RegisteredTarget, 'state'>> | undefined,
) {
  if (targets?.some((target) => target.state === 'initial')) return INITIAL_POLL_INTERVAL_MS;
  if (targets?.some((target) => target.state === 'draining')) return DRAINING_POLL_INTERVAL_MS;
  return false;
}

export function useTargets(name: string): UseQueryResult<RegisteredTarget[], ApiError> {
  return useQuery<RegisteredTarget[], ApiError>({
    queryKey: targetGroupQueryKeys.targets(name),
    queryFn: () => targetGroupsApi.listTargets(name),
    refetchInterval: (query) => targetsPollInterval(query.state.data),
  });
}

export function useTargetGroupAttributes(
  name: string,
): UseQueryResult<KeyValueAttribute[], ApiError> {
  return useQuery<KeyValueAttribute[], ApiError>({
    queryKey: targetGroupQueryKeys.attributes(name),
    queryFn: () => targetGroupsApi.getAttributes(name),
  });
}

export function useTargetGroupTags(name: string): UseQueryResult<Ec2Tag[], ApiError> {
  return useQuery<Ec2Tag[], ApiError>({
    queryKey: targetGroupQueryKeys.tags(name),
    queryFn: () => targetGroupsApi.getTags(name),
  });
}

export function useTargetGroupMetrics(
  name: string,
  range: MetricTimeRangeId,
): UseQueryResult<MetricsResult, ApiError> {
  return useQuery<MetricsResult, ApiError>({
    queryKey: targetGroupQueryKeys.metrics(name, range),
    queryFn: async () => {
      const window = metricTimeWindow(range);
      return { window, metrics: await targetGroupsApi.getMetrics(name, window) };
    },
  });
}
