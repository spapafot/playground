import { describe, expect, it } from 'vitest';

import {
  bottomRow,
  parseDashboardBody,
  serializeDashboardBody,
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
      ['.', 'Errors', '.', '.', { id: 'errors', visible: false }],
      [{ expression: 'errors * 2', label: 'Double' }],
      'not a row',
    ],
    stat: 'Sum',
    period: 60,
    title: 'Orders',
    view: 'singleValue',
    setPeriodToTimeRange: true,
    annotations: { horizontal: [{ value: 100, label: 'Limit' }, { label: 'no value' }] },
  },
};

describe('parseDashboardBody', () => {
  it('should read metric and expression rows, fill "." from the row above and name rows', () => {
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
        view: 'number',
        rows: [
          {
            kind: 'metric',
            id: 'm1',
            metric: {
              namespace: 'AWS/Lambda',
              metricName: 'Duration',
              dimensions: [{ name: 'FunctionName', value: 'orders' }],
              stat: 'Maximum',
              period: 60,
            },
            label: 'Slowest',
            visible: true,
          },
          {
            kind: 'metric',
            id: 'errors',
            metric: {
              namespace: 'AWS/Lambda',
              metricName: 'Errors',
              dimensions: [{ name: 'FunctionName', value: 'orders' }],
              stat: 'Sum',
              period: 60,
            },
            label: undefined,
            visible: false,
          },
          {
            kind: 'expression',
            id: 'e1',
            expression: 'errors * 2',
            label: 'Double',
            period: undefined,
            visible: true,
          },
        ],
        thresholds: [{ label: 'Limit', value: 100 }],
        stat: 'Sum',
        period: 60,
        setPeriodToTimeRange: true,
        gaugeRange: null,
        unreadRowCount: 1,
      },
    ]);
  });

  it.each([
    [{ view: 'timeSeries', stacked: true }, 'stacked'],
    [{ view: 'timeSeries' }, 'line'],
    [{ view: 'bar' }, 'bar'],
    [{ view: 'pie' }, 'pie'],
    [{ view: 'gauge', yAxis: { left: { min: 0, max: 10 } } }, 'gauge'],
    [{ view: 'table' }, 'table'],
    [{ view: 'something new' }, 'line'],
  ])('should read the view of %j as %s', (properties, view) => {
    const body = JSON.stringify({
      widgets: [{ type: 'metric', properties: { metrics: [['A', 'B']], ...properties } }],
    });

    const [widget] = parsedOrThrow(parseDashboardBody(body)).widgets;

    expect(widget).toMatchObject({ kind: 'metric', view });
  });

  it('should read text, alarm and log widgets and keep other types as placeholders', () => {
    // Arrange
    const alarmArn = 'arn:aws:cloudwatch:us-east-1:000000000000:alarm:orders-high';
    const body = JSON.stringify({
      widgets: [
        { type: 'text', x: 0, y: 0, width: 24, height: 2, properties: { markdown: '# Hi' } },
        { type: 'alarm', x: 0, y: 2, width: 6, height: 3, properties: { alarms: [alarmArn, 7] } },
        {
          type: 'log',
          x: 6,
          y: 2,
          width: 18,
          height: 6,
          properties: { title: 'Errors', query: "SOURCE '/app' | fields @message" },
        },
        { type: 'explorer', x: 0, y: 8, width: 24, height: 6, properties: {} },
      ],
    });

    // Act
    const dashboard = parsedOrThrow(parseDashboardBody(body));

    // Assert
    expect(dashboard.widgets.map((widget) => widget.kind)).toEqual([
      'text',
      'alarm',
      'log',
      'unsupported',
    ]);
    expect(dashboard.widgets[0]).toMatchObject({ markdown: '# Hi' });
    expect(dashboard.widgets[1]).toMatchObject({ title: 'Alarm status', alarms: [alarmArn] });
    expect(dashboard.widgets[2]).toMatchObject({
      title: 'Errors',
      query: "SOURCE '/app' | fields @message",
    });
    expect(dashboard.widgets[3]).toMatchObject({ type: 'explorer', title: null, y: 8 });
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

  it('should keep a widget wider than the grid inside its 24 columns', () => {
    const body = JSON.stringify({
      widgets: [{ type: 'text', x: 20, y: 0, width: 30, height: 2, properties: {} }],
    });

    const [widget] = parsedOrThrow(parseDashboardBody(body)).widgets;

    expect(widget).toMatchObject({ x: 0, width: 24 });
  });

  it.each([
    ['invalid JSON', '{not json', 'The dashboard body is not valid JSON.'],
    ['a JSON array', '[]', 'The dashboard body is not a JSON object.'],
    [
      'widgets that are not a list',
      '{"widgets":{}}',
      'The "widgets" field of the dashboard body must be an array.',
    ],
  ])('should report %s', (_case, body, error) => {
    expect(parseDashboardBody(body)).toEqual({ ok: false, error });
  });

  it('should treat a body without widgets as an empty dashboard', () => {
    expect(parsedOrThrow(parseDashboardBody('{}')).widgets).toEqual([]);
  });
});

describe('serializeDashboardBody', () => {
  it('should keep the other top-level fields and the widgets as they are', () => {
    // Arrange
    const unknownWidget = { type: 'explorer', width: 24, properties: { a: 1 } };
    const dashboard = parsedOrThrow(
      parseDashboardBody(
        JSON.stringify({ start: '-PT6H', periodOverride: 'auto', widgets: [unknownWidget] }),
      ),
    );

    // Act
    const saved: unknown = JSON.parse(
      serializeDashboardBody(dashboard.otherFields, dashboard.rawWidgets),
    );

    // Assert
    expect(saved).toEqual({ start: '-PT6H', periodOverride: 'auto', widgets: [unknownWidget] });
  });
});
