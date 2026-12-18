import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { request, type ApiError } from '../../../api/client';
import { metricTimeWindow, type MetricTimeRangeId } from '../../../components/metric-time-range';
import type { MetricSeries } from '../../../components/MetricChart';
import { lambdaQueryKeys } from '../lambda-queries';
import type { FunctionMetrics } from '../lambda-types';

export interface AccountSummary {
  functionCount: number;
  codeStorageBytes: number;
  codeStorageLimitBytes: number;
  concurrentExecutions: number;
  unreservedConcurrentExecutions: number;
}

const DASHBOARD_PATH = '/lambda/dashboard';

const dashboardKeys = {
  account: [...lambdaQueryKeys.all, 'dashboard', 'account'] as const,
  metrics: (range: MetricTimeRangeId) =>
    [...lambdaQueryKeys.all, 'dashboard', 'metrics', range] as const,
};

export function useAccountSummary(): UseQueryResult<AccountSummary, ApiError> {
  return useQuery<AccountSummary, ApiError>({
    queryKey: dashboardKeys.account,
    queryFn: async () =>
      (await request<{ account: AccountSummary }>(`${DASHBOARD_PATH}/account`)).account,
  });
}

/** The window is computed when the query runs, so every refetch moves it up to now. */
export function useAccountMetrics(
  range: MetricTimeRangeId,
): UseQueryResult<FunctionMetrics, ApiError> {
  return useQuery<FunctionMetrics, ApiError>({
    queryKey: dashboardKeys.metrics(range),
    queryFn: async () => {
      const window = metricTimeWindow(range);
      const query = new URLSearchParams({
        startTime: String(window.startTime.getTime()),
        endTime: String(window.endTime.getTime()),
        period: String(window.period),
      });
      const { metrics } = await request<{ metrics: MetricSeries[] }>(
        `${DASHBOARD_PATH}/metrics?${query.toString()}`,
      );
      return { window, metrics };
    },
  });
}
