import type { MetricSummary } from '../metrics-types';

/** What ListMetrics says about the metrics, for the builder's choices. */
export interface MetricCatalog {
  namespaces: string[];
  metricNames: (namespace: string) => string[];
  dimensionKeys: (namespace: string, metricName: string) => string[];
  dimensionValues: (namespace: string, metricName: string, key: string) => string[];
}

function sortedUnique(values: Iterable<string>): string[] {
  return [...new Set(values)].sort((first, second) => first.localeCompare(second));
}

export function createMetricCatalog(metrics: readonly MetricSummary[]): MetricCatalog {
  function metricsOf(namespace: string, metricName: string): MetricSummary[] {
    return metrics.filter(
      (metric) => metric.namespace === namespace && metric.metricName === metricName,
    );
  }
  return {
    namespaces: sortedUnique(metrics.map((metric) => metric.namespace)),
    metricNames: (namespace) =>
      sortedUnique(
        metrics
          .filter((metric) => metric.namespace === namespace)
          .map((metric) => metric.metricName),
      ),
    dimensionKeys: (namespace, metricName) =>
      sortedUnique(
        metricsOf(namespace, metricName).flatMap((metric) =>
          metric.dimensions.map((dimension) => dimension.name),
        ),
      ),
    dimensionValues: (namespace, metricName, key) =>
      sortedUnique(
        metricsOf(namespace, metricName).flatMap((metric) =>
          metric.dimensions
            .filter((dimension) => dimension.name === key)
            .map((dimension) => dimension.value),
        ),
      ),
  };
}

export function toOptions(values: readonly string[]): { value: string; label: string }[] {
  return values.map((value) => ({ value, label: value }));
}
