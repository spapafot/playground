import { describe, expect, it } from 'vitest';

import {
  allMetrics,
  CUSTOM_NAMESPACE,
  errorsMetric,
  lambdaDurationMetric,
  latencyMetric,
} from '../cloudwatch-test-data';
import {
  describeMetric,
  groupByDimensionSet,
  groupByNamespace,
  matchesMetricSearch,
  metricKey,
  metricLabels,
  metricsAtLocation,
} from './metrics-model';

describe('metrics model', () => {
  it('should group namespaces by label, without "AWS/", with their metric counts', () => {
    expect(groupByNamespace(allMetrics)).toEqual([
      { namespace: 'AWS/Lambda', label: 'Lambda', metricCount: 2 },
      { namespace: CUSTOM_NAMESPACE, label: CUSTOM_NAMESPACE, metricCount: 2 },
    ]);
  });

  it("should use the console's dimension set names for Lambda and the dimension names elsewhere", () => {
    expect(groupByDimensionSet('AWS/Lambda', allMetrics).map((group) => group.label)).toEqual([
      'Across All Functions',
      'By Function Name',
    ]);
    expect(groupByDimensionSet(CUSTOM_NAMESPACE, allMetrics)).toEqual([
      { key: 'Api', label: 'Api', dimensionNames: ['Api'], metricCount: 2 },
    ]);
  });

  it('should search namespaces, names and dimension values without case', () => {
    expect(matchesMetricSearch(lambdaDurationMetric, 'ORDERS-FN')).toBe(true);
    expect(matchesMetricSearch(lambdaDurationMetric, 'latency')).toBe(false);
    expect(
      metricsAtLocation(allMetrics, { namespace: CUSTOM_NAMESPACE, dimensionSetKey: 'Api' }, 'err'),
    ).toEqual([errorsMetric]);
  });

  it('should key a metric the same whatever its dimension order', () => {
    const first = {
      ...latencyMetric,
      dimensions: [
        { name: 'B', value: '2' },
        { name: 'A', value: '1' },
      ],
    };
    const second = {
      ...latencyMetric,
      dimensions: [
        { name: 'A', value: '1' },
        { name: 'B', value: '2' },
      ],
    };

    expect(metricKey(first)).toBe(metricKey(second));
  });

  it('should add dimension values to the label only when two graphed metrics share a name', () => {
    const otherApi = { ...latencyMetric, dimensions: [{ name: 'Api', value: 'payments' }] };

    expect(metricLabels([latencyMetric, errorsMetric])).toEqual(['Latency', 'Errors']);
    expect(metricLabels([latencyMetric, otherApi])).toEqual([
      'Latency (orders)',
      'Latency (payments)',
    ]);
  });

  it('should describe a metric for the graphed metrics table', () => {
    expect(describeMetric(lambdaDurationMetric)).toBe(
      'Lambda • Duration • FunctionName: orders-fn',
    );
  });
});
