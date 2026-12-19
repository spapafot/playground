import { describe, expect, it } from 'vitest';

import {
  buildExplorerGraphs,
  createExplorerSettings,
  MAX_SPLIT_GRAPHS,
  seriesOfGraph,
} from './explorer-model';

const PERIOD = 60;
const settings = {
  ...createExplorerSettings(),
  namespace: 'lc-shop',
  metricName: 'Latency',
  statistic: 'SUM' as const,
  filters: [{ key: 'Stage', value: 'prod' }],
  aggregateBy: 'Api',
};

describe('explorer model', () => {
  it('should draw one graph of the filtered metric, aggregated by a dimension', () => {
    // Act
    const graphs = buildExplorerGraphs(settings, [], PERIOD);

    // Assert
    expect(graphs).toEqual([
      {
        id: 'all',
        title: 'Latency (Sum)',
        query: {
          id: 'all',
          expression: `SELECT SUM(Latency) FROM "lc-shop" WHERE Stage = 'prod' GROUP BY Api`,
          period: PERIOD,
        },
        defaultLabel: 'Sum of Latency',
      },
    ]);
  });

  it('should draw one graph per value of the split dimension, up to the limit', () => {
    // Arrange
    const values = Array.from({ length: MAX_SPLIT_GRAPHS + 2 }, (_value, index) => `r${index}`);

    // Act
    const graphs = buildExplorerGraphs({ ...settings, splitBy: 'Region' }, values, PERIOD);

    // Assert
    expect(graphs).toHaveLength(MAX_SPLIT_GRAPHS);
    expect(graphs[1]).toMatchObject({
      id: 'split1',
      title: 'Region: r1',
      query: {
        expression: `SELECT SUM(Latency) FROM "lc-shop" WHERE Stage = 'prod' AND Region = 'r1' GROUP BY Api`,
      },
    });
  });

  it('should give each graph its own series and name an unnamed one', () => {
    // Arrange
    const [graph] = buildExplorerGraphs({ ...settings, aggregateBy: '' }, [], PERIOD);
    const series = [
      { id: 'all', label: 'all', points: [] },
      { id: 'split1', label: 'other', points: [] },
    ];

    // Act
    const own = graph ? seriesOfGraph(graph, series) : [];

    // Assert
    expect(own).toEqual([{ id: 'all', label: 'Sum of Latency', points: [] }]);
  });

  it('should draw nothing until a metric is chosen', () => {
    expect(buildExplorerGraphs(createExplorerSettings(), [], PERIOD)).toEqual([]);
  });
});
