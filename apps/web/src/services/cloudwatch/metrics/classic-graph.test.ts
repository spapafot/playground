import { describe, expect, it } from 'vitest';

import type { MetricRow } from '../dashboards/metric-widget';
import {
  EMPTY_GRAPH,
  addExpression,
  graphQueries,
  graphSource,
  graphTitle,
  readGraphSource,
  withMetrics,
  type ClassicGraph,
} from './classic-graph';

const NAMESPACE = 'Playground/orders';

function metricRow(id: string, metricName: string, overrides: Partial<MetricRow> = {}): MetricRow {
  return {
    kind: 'metric',
    id,
    metric: {
      namespace: NAMESPACE,
      metricName,
      dimensions: [{ name: 'Api', value: 'orders' }],
      stat: 'Average',
      period: 300,
    },
    label: undefined,
    visible: true,
    ...overrides,
  };
}

function graphWith(changes: Partial<ClassicGraph>): ClassicGraph {
  return { ...EMPTY_GRAPH, ...changes };
}

describe('classic graph', () => {
  describe('graphQueries', () => {
    it('should send math without a period and Metrics Insights and data sources with theirs', () => {
      // Arrange
      let graph = graphWith({ rows: [metricRow('m1', 'Latency', { visible: false })] });
      graph = addExpression(graph, 'SUM(METRICS())');
      graph = addExpression(graph, 'SELECT AVG(Latency) FROM "x"', 'Average latency');
      graph = addExpression(graph, "LAMBDA('orders-source', 5)");

      // Act
      const queries = graphQueries(graph);

      // Assert
      expect(queries).toEqual([
        {
          id: 'e1',
          expression: 'SUM(METRICS())',
          label: undefined,
          returnData: true,
          period: undefined,
        },
        {
          id: 'e2',
          expression: 'SELECT AVG(Latency) FROM "x"',
          label: 'Average latency',
          returnData: true,
          period: 300,
        },
        {
          id: 'e3',
          expression: "LAMBDA('orders-source', 5)",
          label: undefined,
          returnData: true,
          period: 300,
        },
        expect.objectContaining({ id: 'm1', metricName: 'Latency', returnData: false }),
      ]);
    });

    it('should leave out expression rows that are empty or have a taken id', () => {
      // Arrange
      const graph = graphWith({
        rows: [metricRow('m1', 'Latency')],
        expressions: [
          { id: 'e1', expression: '', label: '', period: undefined, visible: true },
          { id: 'm1', expression: 'm1 * 2', label: '', period: undefined, visible: true },
          { id: 'e3', expression: 'm1 * 3', label: '', period: undefined, visible: true },
        ],
      });

      // Act
      const ids = graphQueries(graph).map((query) => query.id);

      // Assert
      expect(ids).toEqual(['e3', 'm1']);
    });
  });

  describe('withMetrics', () => {
    it('should keep the id and label of a metric that stays and give a new one the next id', () => {
      // Arrange
      const kept = metricRow('m1', 'Latency', { label: 'My latency' });
      const graph = addExpression(graphWith({ rows: [kept] }), 'm1 * 2');
      const errors = { ...kept.metric, metricName: 'Errors' };

      // Act
      const next = withMetrics(graph, [kept.metric, errors]);

      // Assert
      expect(next.rows.map((row) => [row.id, row.label])).toEqual([
        ['m1', 'My latency'],
        ['m2', undefined],
      ]);
    });
  });

  describe('graphTitle', () => {
    it('should name a graph of one metric after it and others "Untitled graph"', () => {
      expect(graphTitle(graphWith({ rows: [metricRow('m1', 'Latency')] }))).toBe('Latency');
      expect(graphTitle(addExpression(EMPTY_GRAPH, 'TIME_SERIES(5)'))).toBe('Untitled graph');
      expect(graphTitle(graphWith({ title: ' Orders ' }))).toBe('Orders');
    });
  });

  describe('graphSource and readGraphSource', () => {
    it('should read back the graph it writes, with axis, legend and hidden rows', () => {
      // Arrange
      let graph = graphWith({
        title: 'Orders',
        view: 'stacked',
        rows: [metricRow('m1', 'Latency', { visible: false, label: 'Latency (ms)' })],
        yAxis: { label: 'ms', min: 0, max: 500, showUnits: false },
        legend: 'hidden',
      });
      graph = addExpression(graph, 'SELECT MAX(Latency) FROM "x"', 'Worst');

      // Act
      const source = graphSource(graph);
      const result = readGraphSource(source);

      // Assert
      expect(JSON.parse(source)).toMatchObject({
        view: 'timeSeries',
        stacked: true,
        yAxis: { left: { label: 'ms', min: 0, max: 500, showUnits: false } },
        legend: { position: 'hidden' },
        metrics: [
          [{ expression: 'SELECT MAX(Latency) FROM "x"', id: 'e1', label: 'Worst', period: 300 }],
          [NAMESPACE, 'Latency', 'Api', 'orders', expect.objectContaining({ visible: false })],
        ],
      });
      expect(result).toEqual({ graph });
    });

    it('should leave the title out of the source of an untitled graph', () => {
      expect(JSON.parse(graphSource(EMPTY_GRAPH))).not.toHaveProperty('title');
    });

    it.each([
      ['{', 'The source is not valid JSON.'],
      ['[]', 'The source must be a JSON object with a "metrics" list.'],
      ['{"metrics": [42]}', 'Each "metrics" row must be a metric'],
      ['{"metrics": [], "view": "gauge"}', '"view" must be'],
      ['{"metrics": [["A", "B", {"stat": "Median"}]]}', '"Median" is not a statistic'],
      ['{"metrics": [["A", "B", {"period": 7}]]}', 'the period must be 1, 5, 10, 20, 30'],
      ['{"metrics": [[{"expression": "m1", "id": "M1"}]]}', 'Expression "M1": Start with a'],
      ['{"metrics": [], "yAxis": {"left": {"min": 5, "max": 1}}}', 'must be greater than'],
      ['{"metrics": [], "yAxis": {"left": {"min": "0"}}}', '"yAxis.left.min" must be a number'],
      ['{"metrics": [], "legend": {"position": "right"}}', '"legend.position" must be'],
    ])('should refuse %s with a plain message', (source, message) => {
      // Act
      const result = readGraphSource(source);

      // Assert
      expect(result.error).toContain(message);
    });
  });
});
