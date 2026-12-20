import { describe, expect, it } from 'vitest';

import type { MetricRow } from './metric-widget';
import { buildMetricProperties, toMetricRows } from './widget-builders';

const duration = {
  namespace: 'AWS/Lambda',
  metricName: 'Duration',
  dimensions: [{ name: 'FunctionName', value: 'orders' }],
  stat: 'Average',
  period: 300,
};
const errors = { ...duration, metricName: 'Errors', stat: 'Sum' };

describe('widget builders', () => {
  it('should keep the id, label and visibility of metrics that stay on the widget', () => {
    // Arrange
    const current: MetricRow[] = [
      { kind: 'metric', id: 'duration', metric: duration, label: 'Time', visible: false },
    ];

    // Act
    const rows = toMetricRows([{ ...duration, stat: 'Maximum' }, errors], current, ['m1']);

    // Assert
    expect(rows).toEqual([
      {
        kind: 'metric',
        id: 'duration',
        metric: { ...duration, stat: 'Maximum' },
        label: 'Time',
        visible: false,
      },
      { kind: 'metric', id: 'm2', metric: errors, label: undefined, visible: true },
    ]);
  });

  it('should write expressions and metrics with ids and keep properties it does not edit', () => {
    // Act
    const properties = buildMetricProperties(
      {
        title: 'Errors',
        view: 'gauge',
        rows: [{ kind: 'metric', id: 'm1', metric: errors, label: undefined, visible: false }],
        expressions: [{ id: 'e1', expression: ' m1 * 2 ', label: '' }],
        gaugeRange: { min: 0, max: 50 },
      },
      { legend: { position: 'right' }, yAxis: { right: { min: 1 } }, period: 60 },
    );

    // Assert
    expect(properties).toEqual({
      legend: { position: 'right' },
      yAxis: { right: { min: 1 }, left: { min: 0, max: 50 } },
      metrics: [
        [{ expression: 'm1 * 2', id: 'e1' }],
        [
          'AWS/Lambda',
          'Errors',
          'FunctionName',
          'orders',
          { stat: 'Sum', period: 300, id: 'm1', visible: false },
        ],
      ],
      view: 'gauge',
      stacked: false,
      region: 'us-east-1',
      stat: 'Average',
      period: 60,
      title: 'Errors',
    });
  });
});
