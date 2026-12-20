import {
  buildExplorerGraphs,
  splitValues,
  type ExplorerGraph,
} from '../../metrics/explorer/explorer-model';
import type { ExplorerSettings } from '../../metrics/explorer/explorer-model';
import type { MetricSummary } from '../../metrics/metrics-types';
import {
  quoteIdentifier,
  type InsightsStatistic,
} from '../../metrics/query-studio/metrics-insights-sql';
import { isObject, numberOr, stringOr, type JsonObject } from '../json-values';

export const DEFAULT_EXPLORER_PERIOD = 300;
export const DEFAULT_EXPLORER_TITLE = 'Explorer';
const DEFAULT_GRAPHS_PER_ROW = 2;
export const MAX_GRAPHS_PER_ROW = 4;

/**
 * The resource types Playground graphs, with the namespace their metrics are in and the
 * dimension that names one resource. Explorer widgets work on resources; the emulator's metrics
 * have dimensions only, so a resource is the metrics with exactly that one dimension.
 */
export const EXPLORER_RESOURCE_TYPES: Readonly<
  Record<string, { namespace: string; dimension: string; label: string }>
> = {
  'AWS::Lambda::Function': {
    namespace: 'AWS/Lambda',
    dimension: 'FunctionName',
    label: 'Lambda functions',
  },
  'AWS::EC2::Instance': { namespace: 'AWS/EC2', dimension: 'InstanceId', label: 'EC2 instances' },
  'AWS::SQS::Queue': { namespace: 'AWS/SQS', dimension: 'QueueName', label: 'SQS queues' },
  'AWS::SNS::Topic': { namespace: 'AWS/SNS', dimension: 'TopicName', label: 'SNS topics' },
  'AWS::DynamoDB::Table': {
    namespace: 'AWS/DynamoDB',
    dimension: 'TableName',
    label: 'DynamoDB tables',
  },
  'AWS::ApiGateway::RestApi': {
    namespace: 'AWS/ApiGateway',
    dimension: 'ApiName',
    label: 'API Gateway REST APIs',
  },
  'AWS::Events::Rule': {
    namespace: 'AWS/Events',
    dimension: 'RuleName',
    label: 'EventBridge rules',
  },
  'AWS::Kinesis::Stream': {
    namespace: 'AWS/Kinesis',
    dimension: 'StreamName',
    label: 'Kinesis streams',
  },
};

/** The statistics an explorer widget names, as Metrics Insights functions. */
const STATISTIC_FUNCTIONS: Readonly<Record<string, InsightsStatistic>> = {
  Average: 'AVG',
  Sum: 'SUM',
  Minimum: 'MIN',
  Maximum: 'MAX',
  SampleCount: 'COUNT',
  AVG: 'AVG',
  SUM: 'SUM',
  MIN: 'MIN',
  MAX: 'MAX',
};

export type ExplorerView = 'line' | 'stacked' | 'bar' | 'pie';

export interface ExplorerWidgetMetric {
  metricName: string;
  resourceType: string;
  stat: string;
}

export interface ExplorerWidgetSettings {
  title: string;
  resourceType: string;
  metrics: ExplorerWidgetMetric[];
  /** Filters: a key with a value, or a key alone for every value of it. */
  labels: { key: string; value: string | null }[];
  /** Null draws one line per resource. A key of "" aggregates across all resources. */
  aggregateBy: { key: string; func: string } | null;
  splitBy: string;
  period: number;
  view: ExplorerView;
  graphsPerRow: number;
}

function readView(options: JsonObject): ExplorerView {
  if (options.view === 'bar' || options.view === 'pie') return options.view;
  return options.stacked === true ? 'stacked' : 'line';
}

export function readExplorerWidget(properties: JsonObject): ExplorerWidgetSettings {
  const metrics = (Array.isArray(properties.metrics) ? properties.metrics : [])
    .filter(isObject)
    .map((metric) => ({
      metricName: stringOr(metric.metricName, ''),
      resourceType: stringOr(metric.resourceType, ''),
      stat: stringOr(metric.stat, 'Average'),
    }));
  const labels = (Array.isArray(properties.labels) ? properties.labels : [])
    .filter(isObject)
    .flatMap((label) =>
      typeof label.key === 'string' ? [{ key: label.key, value: stringOr(label.value, null) }] : [],
    );
  const aggregate = isObject(properties.aggregateBy) ? properties.aggregateBy : null;
  const options = isObject(properties.widgetOptions) ? properties.widgetOptions : {};
  return {
    title: stringOr(properties.title, DEFAULT_EXPLORER_TITLE),
    resourceType: metrics[0]?.resourceType ?? '',
    metrics,
    labels,
    aggregateBy: aggregate
      ? {
          key: typeof aggregate.key === 'string' ? aggregate.key : '',
          func: stringOr(aggregate.func, 'AVG'),
        }
      : null,
    splitBy: stringOr(properties.splitBy, ''),
    period: numberOr(properties.period, DEFAULT_EXPLORER_PERIOD),
    view: readView(options),
    graphsPerRow: Math.min(
      MAX_GRAPHS_PER_ROW,
      Math.max(1, numberOr(options.widgetsPerRow, DEFAULT_GRAPHS_PER_ROW)),
    ),
  };
}

/** One graph of the widget: one query, or one per filtered value drawn together. */
export interface ExplorerWidgetGraph {
  key: string;
  title: string;
  parts: ExplorerGraph[];
}

export type ExplorerWidgetPlan =
  { ok: true; graphs: ExplorerWidgetGraph[]; notes: string[] } | { ok: false; message: string };

function supportedTypesText(): string {
  return Object.values(EXPLORER_RESOURCE_TYPES)
    .map((type) => type.label)
    .join(', ');
}

/** The metrics of one resource: exactly the resource's own dimension, nothing else. */
function withResourceSchema(expression: string, namespace: string, dimension: string): string {
  return expression.replace(
    `FROM "${namespace}"`,
    `FROM SCHEMA("${namespace}", ${quoteIdentifier(dimension)})`,
  );
}

function statisticFor(settings: ExplorerWidgetSettings, metric: ExplorerWidgetMetric) {
  const name = settings.aggregateBy ? settings.aggregateBy.func : metric.stat;
  return { name, statistic: STATISTIC_FUNCTIONS[name] ?? null };
}

/**
 * The graphs of an explorer widget, built with the Explorer page's logic. Filters, groups and
 * splits work on the resource's own dimension; any other key (a tag or a resource property)
 * matches no metric in the emulator, and the plan says so.
 */
export function planExplorerWidget(
  settings: ExplorerWidgetSettings,
  metrics: readonly MetricSummary[],
): ExplorerWidgetPlan {
  const resource = EXPLORER_RESOURCE_TYPES[settings.resourceType];
  if (!resource) {
    return {
      ok: false,
      message: `Playground graphs explorer widgets for ${supportedTypesText()}, not for ${settings.resourceType || 'this resource type'}.`,
    };
  }
  if (settings.metrics.length === 0) return { ok: false, message: 'This widget has no metrics.' };
  const { dimension, namespace } = resource;
  const keys = [
    ...settings.labels.map((label) => label.key),
    ...(settings.aggregateBy && settings.aggregateBy.key !== '' ? [settings.aggregateBy.key] : []),
    ...(settings.splitBy !== '' ? [settings.splitBy] : []),
  ];
  const otherKeys = [...new Set(keys.filter((key) => key !== dimension))];
  if (otherKeys.length > 0) {
    return {
      ok: false,
      message: `No metrics match ${otherKeys.join(', ')}. The emulator's metrics carry no tags or resource properties, so an explorer widget for ${resource.label} can filter, group and split only by ${dimension}.`,
    };
  }
  const values = [
    ...new Set(settings.labels.flatMap((label) => (label.value === null ? [] : [label.value]))),
  ];
  const lineKey = settings.aggregateBy === null ? dimension : settings.aggregateBy.key;
  const notes: string[] = [];
  const graphs: ExplorerWidgetGraph[] = [];
  let partCount = 0;
  const renamed = (graph: ExplorerGraph): ExplorerGraph => {
    const id = `e${partCount}`;
    partCount += 1;
    return {
      ...graph,
      id,
      query: {
        ...graph.query,
        id,
        expression: withResourceSchema(graph.query.expression, namespace, dimension),
      },
    };
  };

  for (const metric of settings.metrics) {
    const { name, statistic } = statisticFor(settings, metric);
    if (!statistic) {
      return {
        ok: false,
        message: `Playground can't graph ${name} in an explorer widget. Use Average, Sum, Minimum, Maximum or Sample count.`,
      };
    }
    const base: ExplorerSettings = {
      namespace,
      metricName: metric.metricName,
      statistic,
      filters: [],
      aggregateBy: lineKey,
      splitBy: '',
    };
    const prefix = settings.metrics.length > 1 ? `${metric.metricName}, ` : '';
    if (settings.splitBy !== '') {
      const split = { ...base, splitBy: dimension };
      const found = splitValues(split, metrics);
      const shown = values.length > 0 ? found.filter((value) => values.includes(value)) : found;
      const built = buildExplorerGraphs(split, shown, settings.period);
      if (built.length < shown.length) {
        notes.push(`Showing the first ${built.length} of ${shown.length} values of ${dimension}.`);
      }
      graphs.push(
        ...built.map((graph) => ({
          key: graph.id,
          title: `${prefix}${graph.title}`,
          parts: [renamed(graph)],
        })),
      );
    } else if (values.length <= 1) {
      const filters = values.map((value) => ({ key: dimension, value }));
      graphs.push(
        ...buildExplorerGraphs({ ...base, filters }, [], settings.period).map((graph) => ({
          key: graph.id,
          title: graph.title,
          parts: [renamed(graph)],
        })),
      );
    } else {
      // Filters on one key are alternatives: a line for each value, drawn on one graph
      if (lineKey === '') {
        notes.push(`One line for each ${dimension} chosen, rather than one line across them.`);
      }
      const parts = values.flatMap((value) =>
        buildExplorerGraphs(
          { ...base, aggregateBy: dimension, filters: [{ key: dimension, value }] },
          [],
          settings.period,
        ).map(renamed),
      );
      const title = parts[0]?.title ?? metric.metricName;
      graphs.push({ key: `values-${metric.metricName}`, title, parts });
    }
  }
  return {
    ok: true,
    graphs: graphs.map((graph, index) => ({ ...graph, key: `${index}-${graph.key}` })),
    notes: [...new Set(notes)],
  };
}

/** The resource types that have metrics, for the editor. */
export function resourceTypesWithMetrics(metrics: readonly MetricSummary[]): string[] {
  return Object.entries(EXPLORER_RESOURCE_TYPES)
    .filter(([, type]) => resourceMetricNames(type.namespace, type.dimension, metrics).length > 0)
    .map(([resourceType]) => resourceType);
}

function hasOnlyDimension(metric: MetricSummary, dimension: string): boolean {
  return metric.dimensions.length === 1 && metric.dimensions[0]?.name === dimension;
}

export function resourceMetricNames(
  namespace: string,
  dimension: string,
  metrics: readonly MetricSummary[],
): string[] {
  const names = metrics
    .filter((metric) => metric.namespace === namespace && hasOnlyDimension(metric, dimension))
    .map((metric) => metric.metricName);
  return [...new Set(names)].sort((first, second) => first.localeCompare(second));
}

export function resourceNames(
  namespace: string,
  dimension: string,
  metrics: readonly MetricSummary[],
): string[] {
  const names = metrics
    .filter((metric) => metric.namespace === namespace && hasOnlyDimension(metric, dimension))
    .map((metric) => metric.dimensions[0]?.value ?? '');
  return [...new Set(names)].sort((first, second) => first.localeCompare(second));
}
