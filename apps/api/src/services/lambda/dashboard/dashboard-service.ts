import {
  type CloudWatchClient,
  GetMetricDataCommand,
  type MetricDataQuery,
} from '@aws-sdk/client-cloudwatch';
import { GetAccountSettingsCommand } from '@aws-sdk/client-lambda';
import type { MetricPoint, MetricSeries, MetricWindow } from '../../shared/metric-data.js';
import type { LambdaContext } from '../lambda-context.js';

const LAMBDA_NAMESPACE = 'AWS/Lambda';

/** What the Dashboard's "Resources for <Region>" container shows. */
export interface AccountSummary {
  functionCount: number;
  codeStorageBytes: number;
  codeStorageLimitBytes: number;
  concurrentExecutions: number;
  unreservedConcurrentExecutions: number;
}

export async function getAccountSummary(context: LambdaContext): Promise<AccountSummary> {
  const { AccountLimit: limit, AccountUsage: usage } = await context
    .lambda()
    .send(new GetAccountSettingsCommand({}));
  return {
    functionCount: usage?.FunctionCount ?? 0,
    codeStorageBytes: usage?.TotalCodeSize ?? 0,
    codeStorageLimitBytes: limit?.TotalCodeSize ?? 0,
    concurrentExecutions: limit?.ConcurrentExecutions ?? 0,
    unreservedConcurrentExecutions: limit?.UnreservedConcurrentExecutions ?? 0,
  };
}

interface AccountMetric {
  id: string;
  label: string;
  query: (period: number) => Omit<MetricDataQuery, 'Id' | 'Label'>;
}

/**
 * Invocations, errors, duration and throttles exist only per function, so the account graph
 * combines every function's series with metric math, as the console's dashboard does.
 */
function acrossFunctions(combine: string, metricName: string, stat: string) {
  return (period: number) => ({
    Expression: `${combine}(SEARCH('{${LAMBDA_NAMESPACE},FunctionName} MetricName="${metricName}"', '${stat}', ${period}))`,
  });
}

/** Concurrency metrics also exist without dimensions, as account totals. */
function accountMetric(metricName: string) {
  return (period: number) => ({
    MetricStat: {
      Metric: { Namespace: LAMBDA_NAMESPACE, MetricName: metricName },
      Period: period,
      Stat: 'Maximum',
    },
  });
}

/** The ids match the Monitor tab's, so the web builds both dashboards' widgets the same way. */
const ACCOUNT_METRICS: readonly AccountMetric[] = [
  { id: 'invocations', label: 'Invocations', query: acrossFunctions('SUM', 'Invocations', 'Sum') },
  {
    id: 'durationMinimum',
    label: 'Minimum',
    query: acrossFunctions('MIN', 'Duration', 'Minimum'),
  },
  {
    id: 'durationAverage',
    label: 'Average',
    query: acrossFunctions('AVG', 'Duration', 'Average'),
  },
  {
    id: 'durationMaximum',
    label: 'Maximum',
    query: acrossFunctions('MAX', 'Duration', 'Maximum'),
  },
  { id: 'errors', label: 'Errors', query: acrossFunctions('SUM', 'Errors', 'Sum') },
  { id: 'throttles', label: 'Throttles', query: acrossFunctions('SUM', 'Throttles', 'Sum') },
  {
    id: 'concurrentExecutions',
    label: 'Concurrent executions',
    query: accountMetric('ConcurrentExecutions'),
  },
  {
    id: 'unreservedConcurrentExecutions',
    label: 'Unreserved concurrent executions',
    query: accountMetric('UnreservedConcurrentExecutions'),
  },
];

/** The Dashboard's account-level metrics, one series per widget line, ascending by time. */
export async function getAccountMetrics(
  client: CloudWatchClient,
  window: MetricWindow,
): Promise<MetricSeries[]> {
  const queries = ACCOUNT_METRICS.map((metric) => ({
    Id: metric.id,
    Label: metric.label,
    ...metric.query(window.period),
  }));
  const pointsById = new Map<string, MetricPoint[]>();
  const seenTokens = new Set<string>();
  let nextToken: string | undefined;
  do {
    const response = await client.send(
      new GetMetricDataCommand({
        StartTime: window.startTime,
        EndTime: window.endTime,
        ScanBy: 'TimestampAscending',
        MetricDataQueries: queries,
        NextToken: nextToken,
      }),
    );
    for (const result of response.MetricDataResults ?? []) {
      const id = result.Id ?? '';
      const values = result.Values ?? [];
      const points = (result.Timestamps ?? []).flatMap((timestamp, index) => {
        const value = values[index];
        return value === undefined ? [] : [{ timestamp: timestamp.toISOString(), value }];
      });
      pointsById.set(id, [...(pointsById.get(id) ?? []), ...points]);
    }
    nextToken = response.NextToken;
    // A token that comes back again would page forever
    if (nextToken && seenTokens.has(nextToken)) break;
    if (nextToken) seenTokens.add(nextToken);
  } while (nextToken);

  return ACCOUNT_METRICS.map((metric) => ({
    id: metric.id,
    label: metric.label,
    points: (pointsById.get(metric.id) ?? []).sort((left, right) =>
      left.timestamp.localeCompare(right.timestamp),
    ),
  }));
}
