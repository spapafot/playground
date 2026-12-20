import { DEFAULT_PERIOD_SECONDS } from '../../metrics/metrics-format';
import type { MetricSummary } from '../../metrics/metrics-types';
import { GRID_COLUMNS } from '../dashboard-body';
import { REGION } from '../metric-widget';

/** Automatic dashboard widgets: 3 graphs to a row, as the console lays them out. */
const WIDGET_WIDTH = 8;
const WIDGET_HEIGHT = 6;
const GENERIC_STATISTIC = 'Average';

interface TemplateGraph {
  metricName: string;
  stat: string;
}

/**
 * The graphs the console's automatic dashboard shows first for a service, with its statistic.
 * Other metrics of the namespace follow, one graph per metric name.
 */
const SERVICE_TEMPLATES: Readonly<Record<string, readonly TemplateGraph[]>> = {
  'AWS/Lambda': [
    { metricName: 'Invocations', stat: 'Sum' },
    { metricName: 'Duration', stat: 'Average' },
    { metricName: 'Errors', stat: 'Sum' },
    { metricName: 'Throttles', stat: 'Sum' },
    { metricName: 'ConcurrentExecutions', stat: 'Maximum' },
    { metricName: 'IteratorAge', stat: 'Maximum' },
  ],
  'AWS/SQS': [
    { metricName: 'NumberOfMessagesSent', stat: 'Sum' },
    { metricName: 'NumberOfMessagesReceived', stat: 'Sum' },
    { metricName: 'NumberOfMessagesDeleted', stat: 'Sum' },
    { metricName: 'ApproximateNumberOfMessagesVisible', stat: 'Average' },
    { metricName: 'ApproximateAgeOfOldestMessage', stat: 'Maximum' },
    { metricName: 'NumberOfEmptyReceives', stat: 'Sum' },
  ],
  'AWS/SNS': [
    { metricName: 'NumberOfMessagesPublished', stat: 'Sum' },
    { metricName: 'NumberOfNotificationsDelivered', stat: 'Sum' },
    { metricName: 'NumberOfNotificationsFailed', stat: 'Sum' },
    { metricName: 'PublishSize', stat: 'Average' },
  ],
  'AWS/DynamoDB': [
    { metricName: 'ConsumedReadCapacityUnits', stat: 'Sum' },
    { metricName: 'ConsumedWriteCapacityUnits', stat: 'Sum' },
    { metricName: 'SuccessfulRequestLatency', stat: 'Average' },
    { metricName: 'ThrottledRequests', stat: 'Sum' },
    { metricName: 'UserErrors', stat: 'Sum' },
    { metricName: 'SystemErrors', stat: 'Sum' },
  ],
  'AWS/ApiGateway': [
    { metricName: 'Count', stat: 'Sum' },
    { metricName: 'Latency', stat: 'Average' },
    { metricName: 'IntegrationLatency', stat: 'Average' },
    { metricName: '4XXError', stat: 'Sum' },
    { metricName: '5XXError', stat: 'Sum' },
  ],
  'AWS/Events': [
    { metricName: 'Invocations', stat: 'Sum' },
    { metricName: 'TriggeredRules', stat: 'Sum' },
    { metricName: 'MatchedEvents', stat: 'Sum' },
    { metricName: 'FailedInvocations', stat: 'Sum' },
    { metricName: 'PutEventsEntriesCount', stat: 'Sum' },
  ],
  'AWS/EC2': [
    { metricName: 'CPUUtilization', stat: 'Average' },
    { metricName: 'NetworkIn', stat: 'Average' },
    { metricName: 'NetworkOut', stat: 'Average' },
    { metricName: 'DiskReadBytes', stat: 'Average' },
    { metricName: 'DiskWriteBytes', stat: 'Average' },
    { metricName: 'StatusCheckFailed', stat: 'Maximum' },
  ],
  'AWS/Logs': [
    { metricName: 'IncomingLogEvents', stat: 'Sum' },
    { metricName: 'IncomingBytes', stat: 'Sum' },
    { metricName: 'ForwardedLogEvents', stat: 'Sum' },
    { metricName: 'DeliveryErrors', stat: 'Sum' },
  ],
};

export interface AutomaticDashboardSummary {
  namespace: string;
  metricCount: number;
}

/** One row per namespace that has metrics, AWS namespaces first, then by name. */
export function automaticDashboards(
  metrics: readonly MetricSummary[],
): AutomaticDashboardSummary[] {
  const counts = new Map<string, number>();
  for (const metric of metrics) {
    counts.set(metric.namespace, (counts.get(metric.namespace) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([namespace, metricCount]) => ({ namespace, metricCount }))
    .sort(
      (first, second) =>
        Number(second.namespace.startsWith('AWS/')) - Number(first.namespace.startsWith('AWS/')) ||
        first.namespace.localeCompare(second.namespace),
    );
}

function dimensionKeys(metric: MetricSummary): string {
  return metric.dimensions
    .map((dimension) => dimension.name)
    .sort()
    .join(',');
}

function keyCount(keys: string): number {
  return keys === '' ? 0 : keys.split(',').length;
}

/**
 * The dimension set to graph a metric by: the one with the most metrics (one line per
 * resource); on a tie, a per-resource set before the total, then the fewest dimensions.
 */
export function chooseDimensionKeys(metrics: readonly MetricSummary[]): string[] {
  const counts = new Map<string, number>();
  for (const metric of metrics) {
    const keys = dimensionKeys(metric);
    counts.set(keys, (counts.get(keys) ?? 0) + 1);
  }
  const [best] = [...counts.entries()].sort(
    ([firstKeys, firstCount], [secondKeys, secondCount]) =>
      secondCount - firstCount ||
      Number(firstKeys === '') - Number(secondKeys === '') ||
      keyCount(firstKeys) - keyCount(secondKeys) ||
      firstKeys.localeCompare(secondKeys),
  );
  return best && best[0] !== '' ? best[0].split(',') : [];
}

function quoted(value: string): string {
  return `"${value.replace(/["\\]/g, '\\$&')}"`;
}

/** SEARCH('{"<namespace>","<dimension>"} MetricName="<name>"', '<stat>', <period>). */
export function searchExpression(
  namespace: string,
  dimensionNames: readonly string[],
  metricName: string,
  stat: string,
): string {
  const schema = [namespace, ...dimensionNames].map(quoted).join(',');
  return `SEARCH('{${schema}} MetricName=${quoted(metricName)}', '${stat}', ${DEFAULT_PERIOD_SECONDS})`;
}

/** The dashboard body of a namespace's automatic dashboard, built from the metrics that exist. */
export function automaticDashboardBody(
  namespace: string,
  metrics: readonly MetricSummary[],
): { widgets: unknown[] } {
  const inNamespace = metrics.filter((metric) => metric.namespace === namespace);
  const metricNames = [...new Set(inNamespace.map((metric) => metric.metricName))].sort();
  const template = SERVICE_TEMPLATES[namespace] ?? [];
  const graphs: TemplateGraph[] = [
    ...template.filter((graph) => metricNames.includes(graph.metricName)),
    ...metricNames
      .filter((name) => !template.some((graph) => graph.metricName === name))
      .map((metricName) => ({ metricName, stat: GENERIC_STATISTIC })),
  ];
  const perRow = GRID_COLUMNS / WIDGET_WIDTH;
  return {
    widgets: graphs.map((graph, index) => {
      const sameName = inNamespace.filter((metric) => metric.metricName === graph.metricName);
      const expression = searchExpression(
        namespace,
        chooseDimensionKeys(sameName),
        graph.metricName,
        graph.stat,
      );
      return {
        type: 'metric',
        x: (index % perRow) * WIDGET_WIDTH,
        y: Math.floor(index / perRow) * WIDGET_HEIGHT,
        width: WIDGET_WIDTH,
        height: WIDGET_HEIGHT,
        properties: {
          title: `${graph.metricName}: ${graph.stat}`,
          view: 'timeSeries',
          stacked: false,
          region: REGION,
          metrics: [[{ expression, id: 'e1' }]],
        },
      };
    }),
  };
}
