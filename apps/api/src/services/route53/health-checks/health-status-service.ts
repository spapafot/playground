import {
  type CloudWatchClient,
  GetMetricDataCommand,
  type MetricDataQuery,
} from '@aws-sdk/client-cloudwatch';
import {
  GetHealthCheckLastFailureReasonCommand,
  GetHealthCheckStatusCommand,
  type HealthCheckObservation,
  paginateListHealthChecks,
  type Route53Client,
} from '@aws-sdk/client-route-53';
import {
  getResourceMetrics,
  type MetricPoint,
  type MetricSeries,
  type MetricWindow,
} from '../../shared/metric-data.js';

const NAMESPACE = 'AWS/Route53';
/** 1 while the health check is healthy, 0 while it isn't. Every type of health check has it. */
const STATUS_METRIC = 'HealthCheckStatus';
const ID_DIMENSION = 'HealthCheckId';
const HEALTHY_VALUE = 1;
/** The most queries that GetMetricData takes in one call. */
const QUERIES_PER_CALL = 500;
const MS_PER_MINUTE = 60_000;

/** The current status is the newest minute of the last ones. */
const CURRENT = { minutes: 5, periodSeconds: 60 };
const HISTORY = { minutes: 24 * 60, periodSeconds: 1800 };

export interface HealthStatus {
  healthCheckId: string;
  /** null while there is no datapoint. */
  isHealthy: boolean | null;
  /** The last 24 hours: 1 for a period in which the health check was always healthy. */
  history: MetricPoint[];
}

export interface CheckerObservation {
  region: string;
  ipAddress: string;
  checkedAt: string | null;
  status: string;
}

function toObservation(observation: HealthCheckObservation): CheckerObservation {
  return {
    region: observation.Region ?? '',
    ipAddress: observation.IPAddress ?? '',
    checkedAt: observation.StatusReport?.CheckedTime?.toISOString() ?? null,
    status: observation.StatusReport?.Status ?? '',
  };
}

function toStatusQuery(healthCheckId: string, index: number, period: number): MetricDataQuery {
  return {
    Id: `check${index}`,
    MetricStat: {
      Metric: {
        Namespace: NAMESPACE,
        MetricName: STATUS_METRIC,
        Dimensions: [{ Name: ID_DIMENSION, Value: healthCheckId }],
      },
      Period: period,
      Stat: 'Minimum',
    },
  };
}

export function createHealthStatusService(
  getClient: () => Route53Client,
  getCloudWatch: () => CloudWatchClient,
) {
  /** The status of each health check over a time that ends now, oldest first. */
  async function readStatusPoints(
    healthCheckIds: readonly string[],
    { minutes, periodSeconds }: typeof CURRENT,
  ): Promise<MetricPoint[][]> {
    const points = healthCheckIds.map((): MetricPoint[] => []);
    const endTime = new Date();
    const startTime = new Date(endTime.getTime() - minutes * MS_PER_MINUTE);
    const queries = healthCheckIds.map((id, index) => toStatusQuery(id, index, periodSeconds));
    for (let start = 0; start < queries.length; start += QUERIES_PER_CALL) {
      let nextToken: string | undefined;
      do {
        const response = await getCloudWatch().send(
          new GetMetricDataCommand({
            StartTime: startTime,
            EndTime: endTime,
            ScanBy: 'TimestampAscending',
            MetricDataQueries: queries.slice(start, start + QUERIES_PER_CALL),
            NextToken: nextToken,
          }),
        );
        for (const { Id = '', Timestamps = [], Values = [] } of response.MetricDataResults ?? []) {
          const target = points[Number(Id.replace('check', ''))];
          Timestamps.forEach((timestamp, index) => {
            const value = Values[index];
            if (value !== undefined) target?.push({ timestamp: timestamp.toISOString(), value });
          });
        }
        nextToken = response.NextToken;
      } while (nextToken);
    }
    return points;
  }

  async function listStatuses(): Promise<HealthStatus[]> {
    const ids: string[] = [];
    for await (const page of paginateListHealthChecks({ client: getClient() }, {})) {
      ids.push(...(page.HealthChecks ?? []).map((check) => check.Id ?? ''));
    }
    const [current, history] = await Promise.all([
      readStatusPoints(ids, CURRENT),
      readStatusPoints(ids, HISTORY),
    ]);
    return ids.map((healthCheckId, index) => {
      const latest = current[index]?.at(-1);
      return {
        healthCheckId,
        isHealthy: latest ? latest.value === HEALTHY_VALUE : null,
        history: history[index] ?? [],
      };
    });
  }

  /** What each health checker saw. Only a health check of an endpoint has them. */
  async function getCheckers(
    healthCheckId: string,
  ): Promise<{ current: CheckerObservation[]; lastFailure: CheckerObservation[] }> {
    const input = { HealthCheckId: healthCheckId };
    const [current, lastFailure] = await Promise.all([
      getClient().send(new GetHealthCheckStatusCommand(input)),
      getClient().send(new GetHealthCheckLastFailureReasonCommand(input)),
    ]);
    return {
      current: (current.HealthCheckObservations ?? []).map(toObservation),
      lastFailure: (lastFailure.HealthCheckObservations ?? []).map(toObservation),
    };
  }

  function getMetrics(healthCheckId: string, window: MetricWindow): Promise<MetricSeries[]> {
    return getResourceMetrics(getCloudWatch(), {
      namespace: NAMESPACE,
      dimensions: [{ Name: ID_DIMENSION, Value: healthCheckId }],
      metrics: [{ id: 'status', label: STATUS_METRIC, metricName: STATUS_METRIC, stat: 'Minimum' }],
      window,
    });
  }

  return { listStatuses, getCheckers, getMetrics };
}

export type HealthStatusService = ReturnType<typeof createHealthStatusService>;
