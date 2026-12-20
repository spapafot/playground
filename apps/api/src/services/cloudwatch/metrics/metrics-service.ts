import {
  type CloudWatchClient,
  type Dimension,
  GetMetricDataCommand,
  GetMetricStatisticsCommand,
  type Metric,
  type MetricDataQuery as SdkMetricDataQuery,
  type MetricDataResult,
  paginateListMetrics,
} from '@aws-sdk/client-cloudwatch';
import type { MetricPoint, MetricSeries } from '../../shared/metric-data.js';
import { planMetricDataRequests } from './metric-data-requests.js';

export type { MetricPoint, MetricSeries } from '../../shared/metric-data.js';

/**
 * A graphed series with the notes CloudWatch returned for it, such as "Access denied" from a
 * Lambda data source or the points it dropped. Left out when there are none.
 */
export interface MetricDataSeries extends MetricSeries {
  messages?: string[];
}

/** The browser lists every metric at once; this keeps one request bounded. */
export const MAX_LISTED_METRICS = 10_000;

export interface MetricDimension {
  name: string;
  value: string;
}

export interface MetricSummary {
  namespace: string;
  metricName: string;
  dimensions: MetricDimension[];
}

export interface MetricStatQuery {
  id: string;
  namespace: string;
  metricName: string;
  dimensions: MetricDimension[];
  stat: string;
  /** Seconds. */
  period: number;
  label?: string;
  /** False keeps a metric out of the results, for metrics only a math expression uses. */
  returnData?: boolean;
}

/** Metric math, a SEARCH expression or a Metrics Insights (SQL) query. */
export interface MetricExpressionQuery {
  id: string;
  expression: string;
  /** Seconds. Metrics Insights queries need one; math uses the periods of its metrics. */
  period?: number;
  label?: string;
  returnData?: boolean;
}

export type MetricDataQuery = MetricStatQuery | MetricExpressionQuery;

export interface MetricUnitsInput {
  startTime: Date;
  endTime: Date;
  metrics: MetricSummary[];
}

/** GetMetricStatistics takes periods of whole minutes; one bucket covers the whole window. */
const SECONDS_PER_MINUTE = 60;
const MS_PER_SECOND = 1000;

export interface MetricDataInput {
  startTime: Date;
  endTime: Date;
  queries: MetricDataQuery[];
}

export function toMetricDimension(dimension: Dimension): MetricDimension {
  return { name: dimension.Name ?? '', value: dimension.Value ?? '' };
}

export function toSdkDimensions(dimensions: readonly MetricDimension[]): Dimension[] {
  return dimensions.map((dimension) => ({ Name: dimension.name, Value: dimension.value }));
}

export function toMetricSummary(metric: Metric): MetricSummary {
  return {
    namespace: metric.Namespace ?? '',
    metricName: metric.MetricName ?? '',
    dimensions: (metric.Dimensions ?? []).map(toMetricDimension),
  };
}

export function isExpressionQuery(query: MetricDataQuery): query is MetricExpressionQuery {
  return 'expression' in query;
}

function toSdkQuery(query: MetricDataQuery): SdkMetricDataQuery {
  if (isExpressionQuery(query)) {
    return {
      Id: query.id,
      Label: query.label,
      ReturnData: query.returnData ?? true,
      Expression: query.expression,
      Period: query.period,
    };
  }
  return {
    Id: query.id,
    Label: query.label,
    ReturnData: query.returnData ?? true,
    MetricStat: {
      Metric: {
        Namespace: query.namespace,
        MetricName: query.metricName,
        Dimensions: toSdkDimensions(query.dimensions),
      },
      Period: query.period,
      Stat: query.stat,
    },
  };
}

function toMetricPoints(result: MetricDataResult): MetricPoint[] {
  const timestamps = result.Timestamps ?? [];
  const values = result.Values ?? [];
  return timestamps.map((timestamp, index) => ({
    timestamp: timestamp.toISOString(),
    value: values[index] ?? 0,
  }));
}

function byTimestamp(first: MetricPoint, second: MetricPoint): number {
  return first.timestamp.localeCompare(second.timestamp);
}

interface CollectedResult {
  label: string | undefined;
  points: MetricPoint[];
  messages: string[];
}

function resultMessages(result: MetricDataResult): string[] {
  return (result.Messages ?? []).flatMap((message) => (message.Value ? [message.Value] : []));
}

/**
 * Groups the results by query id. One id can have several results (SEARCH, Metrics Insights, a
 * data source), each with its own label; a later page continues the result of the same id and
 * label, and a result without a label continues the first one. Results of one page never
 * continue each other: a labelled query gives every series it finds the same label.
 */
function collectResults(
  resultsById: Map<string, CollectedResult[]>,
  results: readonly MetricDataResult[],
): void {
  const fromThisPage = new Set<CollectedResult>();
  for (const result of results) {
    const id = result.Id ?? '';
    const collected = resultsById.get(id) ?? [];
    const existing = collected.find(
      (candidate) =>
        !fromThisPage.has(candidate) &&
        (result.Label === undefined || candidate.label === result.Label),
    );
    if (existing) {
      existing.points.push(...toMetricPoints(result));
      existing.messages.push(...resultMessages(result));
      fromThisPage.add(existing);
    } else {
      const added = {
        label: result.Label,
        points: toMetricPoints(result),
        messages: resultMessages(result),
      };
      collected.push(added);
      fromThisPage.add(added);
    }
    resultsById.set(id, collected);
  }
}

function defaultLabel(query: MetricDataQuery): string {
  return isExpressionQuery(query) ? query.id : query.metricName;
}

function toQuerySeries(
  query: MetricDataQuery,
  results: readonly CollectedResult[],
): MetricDataSeries[] {
  if (results.length === 0) {
    return [{ id: query.id, label: query.label ?? defaultLabel(query), points: [] }];
  }
  const isSingle = results.length === 1;
  return results.map((result, index) => {
    const series: MetricDataSeries = {
      id: index === 0 ? query.id : `${query.id}_${index + 1}`,
      // A search names each metric it found; a single metric keeps the label it was asked with
      label: (isSingle ? query.label : undefined) ?? result.label ?? defaultLabel(query),
      // Sorted again because pages are merged, and ScanBy is only a request to the server
      points: [...result.points].sort(byTimestamp),
    };
    const messages = [...new Set(result.messages)];
    return messages.length > 0 ? { ...series, messages } : series;
  });
}

export function createMetricsService(getClient: () => CloudWatchClient) {
  async function listMetrics(namespace?: string): Promise<MetricSummary[]> {
    const metrics: MetricSummary[] = [];
    const pages = paginateListMetrics(
      { client: getClient(), stopOnSameToken: true },
      { Namespace: namespace },
    );
    for await (const page of pages) {
      metrics.push(...(page.Metrics ?? []).map(toMetricSummary));
      if (metrics.length >= MAX_LISTED_METRICS) break;
    }
    return metrics.slice(0, MAX_LISTED_METRICS);
  }

  /** Sends one GetMetricData request and follows its pages. */
  async function collectRequest(
    input: MetricDataInput,
    queries: readonly MetricDataQuery[],
  ): Promise<Map<string, CollectedResult[]>> {
    const resultsById = new Map<string, CollectedResult[]>();
    let nextToken: string | undefined;
    let sentToken: string | undefined;
    do {
      sentToken = nextToken;
      const response = await getClient().send(
        new GetMetricDataCommand({
          StartTime: input.startTime,
          EndTime: input.endTime,
          ScanBy: 'TimestampAscending',
          MetricDataQueries: queries.map(toSdkQuery),
          NextToken: nextToken,
        }),
      );
      collectResults(resultsById, response.MetricDataResults ?? []);
      nextToken = response.NextToken;
      // A server that answers the token it was sent would otherwise loop forever
    } while (nextToken && nextToken !== sentToken);
    return resultsById;
  }

  /**
   * The series of every query that returns data, in query order. A metric or a math expression
   * gives one series, even without datapoints; SEARCH and Metrics Insights queries give one per
   * metric they match, so their series get the ids "<id>", "<id>_2" and so on. The queries go in
   * as many requests as the emulator needs (one per Metrics Insights query); each query returns
   * data from exactly one of them.
   */
  async function getMetricData(input: MetricDataInput): Promise<MetricDataSeries[]> {
    const plan = planMetricDataRequests(input.queries);
    const requestResults = await Promise.all(
      plan.requests.map((queries) => collectRequest(input, queries)),
    );
    const resultsById = new Map(requestResults.flatMap((results) => [...results]));

    return input.queries
      .filter((query) => query.returnData ?? true)
      .flatMap((query) => {
        const refusal = plan.refused.get(query.id);
        if (refusal === undefined) {
          return toQuerySeries(query, resultsById.get(query.id) ?? []);
        }
        const series: MetricDataSeries = {
          id: query.id,
          label: query.label ?? defaultLabel(query),
          points: [],
          messages: [refusal],
        };
        return [series];
      });
  }

  /**
   * The unit each metric was published with ("Milliseconds", "Count"), or null when it has no
   * data in the window. ListMetrics and GetMetricData carry no unit; GetMetricStatistics does.
   */
  async function getMetricUnits(input: MetricUnitsInput): Promise<(string | null)[]> {
    const windowSeconds = (input.endTime.getTime() - input.startTime.getTime()) / MS_PER_SECOND;
    const period = Math.max(
      SECONDS_PER_MINUTE,
      Math.ceil(windowSeconds / SECONDS_PER_MINUTE) * SECONDS_PER_MINUTE,
    );
    return Promise.all(
      input.metrics.map(async (metric) => {
        const response = await getClient().send(
          new GetMetricStatisticsCommand({
            Namespace: metric.namespace,
            MetricName: metric.metricName,
            Dimensions: toSdkDimensions(metric.dimensions),
            StartTime: input.startTime,
            EndTime: input.endTime,
            Period: period,
            Statistics: ['SampleCount'],
          }),
        );
        const unit = response.Datapoints?.find((datapoint) => datapoint.Unit)?.Unit;
        return unit && unit !== 'None' ? unit : null;
      }),
    );
  }

  return { listMetrics, getMetricData, getMetricUnits };
}

export type MetricsService = ReturnType<typeof createMetricsService>;
