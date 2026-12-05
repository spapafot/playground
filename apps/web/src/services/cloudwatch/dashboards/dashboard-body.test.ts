import { describe, expect, it } from 'vitest';

import {
  bottomRow,
  createMetricWidget,
  parseDashboardBody,
  serializeDashboard,
  type DashboardParseResult,
  type ParsedDashboard,
} from './dashboard-body';

function parsedOrThrow(result: DashboardParseResult): ParsedDashboard {
  if (!result.ok) {
    throw new Error(result.error);
  }
  return result.dashboard;
}

const metricWidget = {
  type: 'metric',
  x: 0,
  y: 0,
  width: 12,
  height: 6,
  properties: {
    metrics: [
      ['AWS/Lambda', 'Duration', 'FunctionName', 'orders', { stat: 'Maximum', label: 'Slowest' }],
      ['.', 'Errors', '.', '.'],
      [{ expression: 'm1 + m2', label: 'Sum' }],
    ],
    stat: 'Sum',
    period: 60,
    title: 'Orders',
    annotations: { horizontal: [{ value: 100, label: 'Limit' }, { label: 'no value' }] },
  },
};

describe('parseDashboardBody', () => {
  it('should read metric rows, fill "." from the row above and skip expressions', () => {
    // Act
    const dashboard = parsedOrThrow(
      parseDashboardBody(JSON.stringify({ widgets: [metricWidget] })),
    );

    // Assert
    expect(dashboard.widgets).toEqual([
      {
        index: 0,
        x: 0,
        y: 0,
        width: 12,
        height: 6,
        kind: 'metric',
        title: 'Orders',
        metrics: [
          {
            namespace: 'AWS/Lambda',
            metricName: 'Duration',
            dimensions: [{ name: 'FunctionName', value: 'orders' }],
            stat: 'Maximum',
            period: 60,
          },
          {
            namespace: 'AWS/Lambda',
            metricName: 'Errors',
            dimensions: [{ name: 'FunctionName', value: 'orders' }],
            stat: 'Sum',
            period: 60,
          },
        ],
        labels: ['Slowest', undefined],
        thresholds: [{ label: 'Limit', value: 100 }],
        skippedRowCount: 1,
      },
    ]);
  });

  it('should read text widgets and keep other widget types as placeholders', () => {
    // Arrange
    const body = JSON.stringify({
      widgets: [
        { type: 'text', x: 0, y: 0, width: 24, height: 2, properties: { markdown: '# Hi' } },
        { type: 'log', x: 0, y: 2, width: 24, height: 6, properties: { title: 'Errors' } },
      ],
    });

    // Act
    const dashboard = parsedOrThrow(parseDashboardBody(body));

    // Assert
    expect(dashboard.widgets.map((widget) => widget.kind)).toEqual(['text', 'unsupported']);
    expect(dashboard.widgets[0]).toMatchObject({ markdown: '# Hi' });
    expect(dashboard.widgets[1]).toMatchObject({ type: 'log', title: 'Errors', y: 2 });
  });

  it('should flow widgets without a position below the placed ones', () => {
    // Arrange
    const body = JSON.stringify({
      widgets: [
        { type: 'text', x: 0, y: 0, width: 24, height: 3, properties: {} },
        { type: 'text', width: 18, height: 4, properties: {} },
        { type: 'text', width: 12, height: 2, properties: {} },
      ],
    });

    // Act
    const dashboard = parsedOrThrow(parseDashboardBody(body));

    // Assert
    expect(dashboard.widgets.map(({ x, y }) => ({ x, y }))).toEqual([
      { x: 0, y: 0 },
      { x: 0, y: 3 },
      { x: 0, y: 7 },
    ]);
    expect(bottomRow(dashboard.widgets)).toBe(9);
  });

  it.each([
    ['invalid JSON', '{not json', 'The dashboard body is not valid JSON.'],
    ['a JSON array', '[]', 'The dashboard body is not a JSON object.'],
  ])('should report %s', (_case, body, error) => {
    expect(parseDashboardBody(body)).toEqual({ ok: false, error });
  });

  it('should treat a body without widgets as an empty dashboard', () => {
    expect(parsedOrThrow(parseDashboardBody('{}')).widgets).toEqual([]);
  });
});

describe('serializeDashboard', () => {
  it('should keep stored widgets and other fields as they are and append new ones', () => {
    // Arrange
    const unknownWidget = {
      type: 'explorer',
      x: 0,
      y: 0,
      width: 24,
      height: 6,
      properties: { a: 1 },
    };
    const dashboard = parsedOrThrow(
      parseDashboardBody(JSON.stringify({ start: '-PT6H', widgets: [unknownWidget] })),
    );
    const added = createMetricWidget(
      [
        {
          namespace: 'Playground/orders',
          metricName: 'Latency',
          dimensions: [{ name: 'Api', value: 'orders' }],
          stat: 'p90',
          period: 60,
        },
      ],
      'Latency',
      bottomRow(dashboard.widgets),
    );

    // Act
    const saved = JSON.parse(serializeDashboard(dashboard, [added])) as Record<string, unknown>;

    // Assert
    expect(saved).toEqual({
      start: '-PT6H',
      widgets: [
        unknownWidget,
        {
          type: 'metric',
          x: 0,
          y: 6,
          width: 12,
          height: 6,
          properties: {
            metrics: [
              ['Playground/orders', 'Latency', 'Api', 'orders', { stat: 'p90', period: 60 }],
            ],
            view: 'timeSeries',
            stacked: false,
            region: 'us-east-1',
            stat: 'Average',
            period: 300,
            title: 'Latency',
          },
        },
      ],
    });
  });
});
