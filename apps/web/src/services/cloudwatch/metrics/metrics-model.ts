import type { MetricDimension, MetricSummary } from './metrics-types';

const AWS_NAMESPACE_PREFIX = 'AWS/';
const NO_DIMENSIONS_LABEL = 'Metrics with no dimensions';

/**
 * The console's names for the dimension sets of AWS/Lambda, keyed by the sorted dimension
 * names. Other namespaces show the dimension names themselves.
 */
const DIMENSION_SET_LABELS: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  'AWS/Lambda': {
    '': 'Across All Functions',
    FunctionName: 'By Function Name',
    'FunctionName,Resource': 'By Resource',
    'ExecutedVersion,FunctionName,Resource': 'By Function Name and Version',
  },
};

/** Where the Browse tab is: all namespaces, one namespace, or one of its dimension sets. */
export interface BrowseLocation {
  namespace: string | null;
  dimensionSetKey: string | null;
}

export const BROWSE_ROOT: BrowseLocation = { namespace: null, dimensionSetKey: null };

export interface NamespaceGroup {
  namespace: string;
  label: string;
  metricCount: number;
}

export interface DimensionSetGroup {
  key: string;
  label: string;
  dimensionNames: string[];
  metricCount: number;
}

function sortedDimensions(dimensions: readonly MetricDimension[]): MetricDimension[] {
  return [...dimensions].sort((first, second) => first.name.localeCompare(second.name));
}

/** Identifies one metric: namespace, name and dimension values, in a stable order. */
export function metricKey(metric: MetricSummary): string {
  const dimensions = sortedDimensions(metric.dimensions)
    .map((dimension) => `${dimension.name}=${dimension.value}`)
    .join(',');
  return `${metric.namespace}|${metric.metricName}|${dimensions}`;
}

export function dimensionSetKey(metric: MetricSummary): string {
  return sortedDimensions(metric.dimensions)
    .map((dimension) => dimension.name)
    .join(',');
}

/** "AWS/Lambda" is shown as "Lambda", as the console does; custom namespaces stay as they are. */
export function namespaceLabel(namespace: string): string {
  return namespace.startsWith(AWS_NAMESPACE_PREFIX)
    ? namespace.slice(AWS_NAMESPACE_PREFIX.length)
    : namespace;
}

export function dimensionSetLabel(namespace: string, key: string): string {
  const knownLabel = DIMENSION_SET_LABELS[namespace]?.[key];
  if (knownLabel) {
    return knownLabel;
  }
  return key === '' ? NO_DIMENSIONS_LABEL : key.split(',').join(', ');
}

/** A case-insensitive match on the namespace, metric name, dimension names or values. */
export function matchesMetricSearch(metric: MetricSummary, searchText: string): boolean {
  const search = searchText.trim().toLowerCase();
  if (!search) {
    return true;
  }
  const fields = [
    metric.namespace,
    metric.metricName,
    ...metric.dimensions.flatMap((dimension) => [dimension.name, dimension.value]),
  ];
  return fields.some((field) => field.toLowerCase().includes(search));
}

function countBy<Key>(items: readonly MetricSummary[], keyOf: (metric: MetricSummary) => Key) {
  const counts = new Map<Key, number>();
  for (const item of items) {
    const key = keyOf(item);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

export function groupByNamespace(metrics: readonly MetricSummary[]): NamespaceGroup[] {
  return [...countBy(metrics, (metric) => metric.namespace)]
    .map(([namespace, metricCount]) => ({
      namespace,
      label: namespaceLabel(namespace),
      metricCount,
    }))
    .sort((first, second) => first.label.localeCompare(second.label));
}

export function groupByDimensionSet(
  namespace: string,
  metrics: readonly MetricSummary[],
): DimensionSetGroup[] {
  const inNamespace = metrics.filter((metric) => metric.namespace === namespace);
  return [...countBy(inNamespace, dimensionSetKey)]
    .map(([key, metricCount]) => ({
      key,
      label: dimensionSetLabel(namespace, key),
      dimensionNames: key === '' ? [] : key.split(','),
      metricCount,
    }))
    .sort((first, second) => first.label.localeCompare(second.label));
}

/** The metrics the current Browse location covers, after the search. */
export function metricsAtLocation(
  metrics: readonly MetricSummary[],
  location: BrowseLocation,
  searchText: string,
): MetricSummary[] {
  return metrics.filter(
    (metric) =>
      (location.namespace === null || metric.namespace === location.namespace) &&
      (location.dimensionSetKey === null || dimensionSetKey(metric) === location.dimensionSetKey) &&
      matchesMetricSearch(metric, searchText),
  );
}

export function dimensionValue(metric: MetricSummary, name: string): string {
  return metric.dimensions.find((dimension) => dimension.name === name)?.value ?? '-';
}

/**
 * Legend labels: the metric name, as the console shows it, plus the dimension values when two
 * graphed metrics share a name.
 */
export function metricLabels(metrics: readonly MetricSummary[]): string[] {
  const nameCounts = countBy(metrics, (metric) => metric.metricName);
  return metrics.map((metric) => {
    if ((nameCounts.get(metric.metricName) ?? 0) < 2 || metric.dimensions.length === 0) {
      return metric.metricName;
    }
    const values = sortedDimensions(metric.dimensions).map((dimension) => dimension.value);
    return `${metric.metricName} (${values.join(', ')})`;
  });
}

/** "Lambda • Duration • FunctionName: orders", for the Graphed metrics and alarm details. */
export function describeMetric(metric: MetricSummary): string {
  const dimensions = metric.dimensions.map((dimension) => `${dimension.name}: ${dimension.value}`);
  return [namespaceLabel(metric.namespace), metric.metricName, ...dimensions].join(' • ');
}
