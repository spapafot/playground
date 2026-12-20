import { keepPreviousData, useQuery, type UseQueryResult } from '@tanstack/react-query';

import { ApiError } from '../../../../api/client';
import { insightsApi } from '../../logs/insights/insights-api';
import { isQueryRunning } from '../../logs/insights/insights-model';
import type { QueryResult } from '../../logs/insights/insights-types';
import { graphTimeWindow, type GraphTimeRange } from '../../time-range/graph-time-range';
import { splitLogWidgetQuery } from '../log-widget';

/** The emulator finishes a query in about half a second; a widget stops asking after a minute. */
const POLL_INTERVAL_MS = 500;
const MAX_POLLS = 120;

export const logWidgetQueryKey = ['cloudwatch', 'dashboard-log-widget'] as const;

function wait(milliseconds: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, milliseconds);
    signal.addEventListener('abort', () => {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    });
  });
}

async function runLogWidgetQuery(
  query: string,
  range: GraphTimeRange,
  signal: AbortSignal,
): Promise<QueryResult> {
  const { logGroupNames, queryString } = splitLogWidgetQuery(query);
  if (logGroupNames.length === 0) {
    throw new ApiError(400, 'NO_LOG_GROUPS', 'The query names no log group. Edit the widget.');
  }
  const { startTime, endTime } = graphTimeWindow(range);
  const queryId = await insightsApi.startQuery({
    queryString,
    logGroupNames,
    startTime: startTime.getTime(),
    endTime: endTime.getTime(),
  });
  for (let poll = 0; poll < MAX_POLLS; poll += 1) {
    const result = await insightsApi.getQueryResults(queryId);
    if (!isQueryRunning(result.status)) return result;
    await wait(POLL_INTERVAL_MS, signal);
  }
  throw new ApiError(504, 'QUERY_TIMEOUT', 'The query did not finish within a minute.');
}

/**
 * A log widget's Logs Insights query over the dashboard's time range. The SOURCE commands become
 * StartQuery's log group parameter, because the emulator scans no group named by SOURCE.
 */
export function useLogWidgetResults(
  query: string,
  range: GraphTimeRange,
): UseQueryResult<QueryResult, ApiError> {
  return useQuery<QueryResult, ApiError>({
    queryKey: [...logWidgetQueryKey, query, range],
    queryFn: ({ signal }) => runLogWidgetQuery(query, range, signal),
    enabled: query.trim() !== '',
    placeholderData: keepPreviousData,
    retry: false,
  });
}
