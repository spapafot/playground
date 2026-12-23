import { request } from '../../../api/client';
import type { MetricTimeWindow } from '../../../components/metric-time-range';
import type { MetricSeries } from '../../../components/MetricChart';
import type { KeyValueAttribute } from '../load-balancers/load-balancer-types';
import type { Ec2Tag } from '../shared/ec2-shared-types';
import { metricsQueryString } from '../shared/metrics-query-string';
import type {
  CreateTargetGroupInput,
  HealthCheckInput,
  RegisteredTarget,
  TargetGroupSummary,
  TargetInput,
} from './target-group-types';

const TARGET_GROUPS_PATH = '/ec2/target-groups';

function groupPath(name: string, suffix = ''): string {
  return `${TARGET_GROUPS_PATH}/${encodeURIComponent(name)}${suffix}`;
}

export const targetGroupsApi = {
  listTargetGroups: async (): Promise<TargetGroupSummary[]> =>
    (await request<{ targetGroups: TargetGroupSummary[] }>(TARGET_GROUPS_PATH)).targetGroups,

  createTargetGroup: async (input: CreateTargetGroupInput): Promise<TargetGroupSummary> =>
    (
      await request<{ targetGroup: TargetGroupSummary }>(TARGET_GROUPS_PATH, {
        method: 'POST',
        body: input,
      })
    ).targetGroup,

  getTargetGroup: async (name: string): Promise<TargetGroupSummary> =>
    (await request<{ targetGroup: TargetGroupSummary }>(groupPath(name))).targetGroup,

  deleteTargetGroup: (name: string): Promise<void> =>
    request<void>(groupPath(name), { method: 'DELETE' }),

  listTargets: async (name: string): Promise<RegisteredTarget[]> =>
    (await request<{ targets: RegisteredTarget[] }>(groupPath(name, '/targets'))).targets,

  registerTargets: (name: string, targets: TargetInput[]): Promise<void> =>
    request<void>(groupPath(name, '/targets'), { method: 'POST', body: { targets } }),

  deregisterTargets: (name: string, targets: TargetInput[]): Promise<void> =>
    request<void>(groupPath(name, '/targets/deregister'), { method: 'POST', body: { targets } }),

  changeHealthCheck: (name: string, healthCheck: Partial<HealthCheckInput>): Promise<void> =>
    request<void>(groupPath(name, '/health-check'), { method: 'PATCH', body: { healthCheck } }),

  getAttributes: async (name: string): Promise<KeyValueAttribute[]> =>
    (await request<{ attributes: KeyValueAttribute[] }>(groupPath(name, '/attributes'))).attributes,

  setAttributes: (name: string, attributes: KeyValueAttribute[]): Promise<void> =>
    request<void>(groupPath(name, '/attributes'), { method: 'PUT', body: { attributes } }),

  getMetrics: async (name: string, window: MetricTimeWindow): Promise<MetricSeries[]> =>
    (
      await request<{ metrics: MetricSeries[] }>(
        groupPath(name, `/metrics?${metricsQueryString(window)}`),
      )
    ).metrics,

  getTags: async (name: string): Promise<Ec2Tag[]> =>
    (await request<{ tags: Ec2Tag[] }>(groupPath(name, '/tags'))).tags,

  setTags: (name: string, tags: Ec2Tag[]): Promise<void> =>
    request<void>(groupPath(name, '/tags'), { method: 'PUT', body: { tags } }),
};
