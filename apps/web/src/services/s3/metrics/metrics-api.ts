import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { type ApiError, request } from '../../../api/client';
import {
  metricTimeWindow,
  type MetricTimeRangeId,
  type MetricTimeWindow,
} from '../../../components/metric-time-range';
import type { MetricSeries } from '../../../components/MetricChart';
import { bucketApiPath } from '../s3-api';
import { s3QueryKeys } from '../s3-queries';
import type { ObjectFilter, Section } from '../s3-types';

const METRICS_REFRESH_MS = 30_000;

/** S3 publishes request metrics for the objects each filter matches. */
export interface MetricsFilterInput {
  name: string;
  filter: ObjectFilter;
}

export interface MetricsFilter extends MetricsFilterInput {
  /** Set by the AWS CLI or an SDK, which can limit a filter to one access point. */
  accessPointArn: string | null;
}

/** One Storage Class Analysis configuration. */
export interface AnalyticsConfiguration {
  name: string;
  filter: ObjectFilter;
  /** Where the daily CSV export goes; null for no export. */
  export: { bucket: string; prefix: string } | null;
}

export interface BucketMetrics {
  metricsFilters: Section<MetricsFilter[]>;
  analyticsConfigurations: Section<AnalyticsConfiguration[]>;
}

type ConfigurationPath = 'metrics-filters' | 'analytics-configurations';

/** Loaded is the configuration as the page last read it, null for a new one. */
function put<Configuration extends object>(
  bucketName: string,
  path: ConfigurationPath,
  configuration: Configuration,
  loaded: Configuration | null,
): Promise<void> {
  return request<void>(`${bucketApiPath(bucketName)}/${path}`, {
    method: 'PUT',
    body: { ...configuration, loaded },
  });
}

async function deleteAll(
  bucketName: string,
  path: ConfigurationPath,
  names: string[],
): Promise<void> {
  await Promise.all(
    names.map((name) =>
      request<void>(`${bucketApiPath(bucketName)}/${path}/${encodeURIComponent(name)}`, {
        method: 'DELETE',
      }),
    ),
  );
}

export const metricsApi = {
  putFilter: (bucketName: string, filter: MetricsFilterInput, loaded: MetricsFilter | null) =>
    put(bucketName, 'metrics-filters', filter, loaded),
  deleteFilters: (bucketName: string, names: string[]) =>
    deleteAll(bucketName, 'metrics-filters', names),
  putAnalytics: (
    bucketName: string,
    configuration: AnalyticsConfiguration,
    loaded: AnalyticsConfiguration | null,
  ) => put(bucketName, 'analytics-configurations', configuration, loaded),
  deleteAnalytics: (bucketName: string, names: string[]) =>
    deleteAll(bucketName, 'analytics-configurations', names),
};

export function useBucketMetrics(bucketName: string): UseQueryResult<BucketMetrics, ApiError> {
  return useQuery<BucketMetrics, ApiError>({
    queryKey: [...s3QueryKeys.bucket(bucketName), 'metrics'],
    queryFn: () => request<BucketMetrics>(`${bucketApiPath(bucketName)}/metrics`),
  });
}

export interface RequestMetrics {
  metrics: MetricSeries[];
  /** The time range the graphs cover. */
  window: MetricTimeWindow;
}

export function useRequestMetrics(
  bucketName: string,
  filterName: string,
  range: MetricTimeRangeId,
): UseQueryResult<RequestMetrics, ApiError> {
  return useQuery<RequestMetrics, ApiError>({
    queryKey: [...s3QueryKeys.bucket(bucketName), 'request-metrics', filterName, range],
    queryFn: async () => {
      const window = metricTimeWindow(range);
      const query = new URLSearchParams({
        startTime: String(window.startTime.getTime()),
        endTime: String(window.endTime.getTime()),
        period: String(window.period),
      });
      const path = `${bucketApiPath(bucketName)}/metrics-filters/${encodeURIComponent(filterName)}`;
      const { metrics } = await request<{ metrics: MetricSeries[] }>(
        `${path}/request-metrics?${query}`,
      );
      return { metrics, window };
    },
    refetchInterval: METRICS_REFRESH_MS,
  });
}
