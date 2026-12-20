import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useState } from 'react';

import { alarmsQueryKeys } from '../../alarms/alarms-queries';
import { customWidgetQueryKeys } from '../custom/CustomWidgetBody';
import { logWidgetQueryKey } from '../widgets/use-log-widget-results';

const METRIC_DATA_QUERY_PREFIX = ['cloudwatch', 'metric-data'] as const;
const SECOND_MS = 1000;
const MINUTE_MS = 60 * SECOND_MS;

export const AUTO_REFRESH_OPTIONS: readonly { id: string; text: string; intervalMs: number }[] = [
  { id: 'off', text: 'Off', intervalMs: 0 },
  { id: '10s', text: '10 seconds', intervalMs: 10 * SECOND_MS },
  { id: '1m', text: '1 minute', intervalMs: MINUTE_MS },
  { id: '2m', text: '2 minutes', intervalMs: 2 * MINUTE_MS },
  { id: '5m', text: '5 minutes', intervalMs: 5 * MINUTE_MS },
  { id: '15m', text: '15 minutes', intervalMs: 15 * MINUTE_MS },
];

/** The refresh button and its auto refresh interval: both refetch every widget's data. */
export function useDashboardRefresh() {
  const queryClient = useQueryClient();
  const [autoRefreshId, setAutoRefreshId] = useState('off');
  const intervalMs =
    AUTO_REFRESH_OPTIONS.find((option) => option.id === autoRefreshId)?.intervalMs ?? 0;

  const refresh = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: METRIC_DATA_QUERY_PREFIX });
    void queryClient.invalidateQueries({ queryKey: logWidgetQueryKey });
    void queryClient.invalidateQueries({ queryKey: alarmsQueryKeys.alarms, exact: true });
    // Custom widgets that don't update on refresh keep their answer
    void queryClient.invalidateQueries({ queryKey: customWidgetQueryKeys.refreshed });
  }, [queryClient]);

  useEffect(() => {
    if (intervalMs === 0) return undefined;
    const timer = setInterval(refresh, intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs, refresh]);

  return { autoRefreshId, setAutoRefreshId, refresh };
}
