import { request } from '../../api/client';
import type { MetricTimeWindow } from '../../components/metric-time-range';
import type { MetricSeries } from '../../components/MetricChart';
import type {
  CreateHealthCheckInput,
  HealthCheck,
  HealthCheckers,
  HealthCheckSource,
  HealthStatus,
  NamedHealthCheckSettings,
} from './route53-types';

const SOURCES_PATH = '/route53/health-check-sources';

function healthCheckPath(id: string, suffix = ''): string {
  return `/route53/health-checks/${encodeURIComponent(id)}${suffix}`;
}

export type HealthCheckSwitches = Partial<Pick<HealthCheck, 'isInverted' | 'isDisabled'>>;
export type NewHealthCheckSource = Pick<HealthCheckSource, 'name' | 'vpcId' | 'subnets'>;

export const healthChecksApi = {
  getHealthCheck: async (id: string): Promise<HealthCheck> =>
    (await request<{ healthCheck: HealthCheck }>(healthCheckPath(id))).healthCheck,

  createHealthCheck: async (input: CreateHealthCheckInput): Promise<HealthCheck> =>
    (
      await request<{ healthCheck: HealthCheck }>('/route53/health-checks', {
        method: 'POST',
        body: input,
      })
    ).healthCheck,

  /** `loaded` are the same settings as they were when the form opened. */
  updateHealthCheck: (
    id: string,
    edited: NamedHealthCheckSettings,
    loaded: NamedHealthCheckSettings,
  ): Promise<void> =>
    request<void>(healthCheckPath(id), { method: 'PUT', body: { ...edited, loaded } }),

  setSwitches: (id: string, switches: HealthCheckSwitches): Promise<void> =>
    request<void>(healthCheckPath(id, '/switches'), { method: 'PUT', body: switches }),

  deleteHealthCheck: (id: string): Promise<void> =>
    request<void>(healthCheckPath(id), { method: 'DELETE' }),

  listStatuses: async (): Promise<HealthStatus[]> =>
    (await request<{ statuses: HealthStatus[] }>('/route53/health-check-statuses')).statuses,

  getCheckers: async (id: string): Promise<HealthCheckers> =>
    (await request<{ checkers: HealthCheckers }>(healthCheckPath(id, '/checkers'))).checkers,

  getMetrics: async (id: string, window: MetricTimeWindow): Promise<MetricSeries[]> => {
    const query = new URLSearchParams({
      startTime: String(window.startTime.getTime()),
      endTime: String(window.endTime.getTime()),
      period: String(window.period),
    });
    const path = healthCheckPath(id, `/metrics?${query.toString()}`);
    return (await request<{ metrics: MetricSeries[] }>(path)).metrics;
  },

  listSources: async (): Promise<HealthCheckSource[]> =>
    (await request<{ healthCheckSources: HealthCheckSource[] }>(SOURCES_PATH)).healthCheckSources,

  createSource: async (source: NewHealthCheckSource): Promise<HealthCheckSource> =>
    (
      await request<{ healthCheckSource: HealthCheckSource }>(SOURCES_PATH, {
        method: 'POST',
        body: source,
      })
    ).healthCheckSource,

  deleteSource: (id: string): Promise<void> =>
    request<void>(`${SOURCES_PATH}/${encodeURIComponent(id)}`, { method: 'DELETE' }),
};
