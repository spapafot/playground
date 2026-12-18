import { describe, expect, it } from 'vitest';

import type { MetricSeries } from '../../../components/MetricChart';
import { buildMetricWidgets } from './metric-widgets';

const MINUTE_1 = '2026-11-15T08:29:00.000Z';
const MINUTE_2 = '2026-11-15T08:30:00.000Z';

function metric(id: string, values: [string, number][]): MetricSeries {
  return { id, label: id, points: values.map(([timestamp, value]) => ({ timestamp, value })) };
}

function widget(metrics: MetricSeries[], id: string) {
  const found = buildMetricWidgets(metrics).find((candidate) => candidate.id === id);
  if (!found) throw new Error(`No widget ${id}`);
  return found;
}

describe('buildMetricWidgets', () => {
  it('should list the console widgets in order with their units', () => {
    // Act
    const widgets = buildMetricWidgets([]);

    // Assert
    expect(widgets.map((item) => [item.title, item.unit])).toEqual([
      ['Invocations', 'Count'],
      ['Duration', 'Milliseconds'],
      ['Error count and success rate', 'Count'],
      ['Throttles', 'Count'],
      ['Total concurrent executions', 'Count'],
      ['Async event age', 'Milliseconds'],
      ['Async events', 'Count'],
      ['Async delivery failures', 'Count'],
      ['Iterator age', 'Milliseconds'],
    ]);
  });

  it('should show "--" in every legend when there is no data', () => {
    // Act
    const labels = buildMetricWidgets([]).flatMap((item) => item.series.map((line) => line.label));

    // Assert
    expect(labels).toEqual([
      'Invocations [sum: --]',
      'Minimum [--]',
      'Average [--]',
      'Maximum [--]',
      'Errors [max: --]',
      'Success rate [min: --%]',
      'Throttles [max: --]',
      'Concurrent executions [max: --]',
      'Minimum [--]',
      'Average [--]',
      'Maximum [--]',
      'Received [sum: --]',
      'Dropped [sum: --]',
      'Destination delivery failures [sum: --]',
      'Dead letter queue failures [sum: --]',
      'Maximum [--]',
    ]);
  });

  it('should sum the asynchronous events and their delivery failures', () => {
    // Arrange
    const metrics = [
      metric('asyncEventsReceived', [
        [MINUTE_1, 2],
        [MINUTE_2, 3],
      ]),
      metric('destinationDeliveryFailures', [[MINUTE_2, 1]]),
    ];

    // Act
    const widgets = buildMetricWidgets(metrics);

    // Assert
    const labels = (id: string) =>
      widgets.find((item) => item.id === id)?.series.map((line) => line.label);
    expect(labels('asyncEvents')).toEqual(['Received [sum: 5]', 'Dropped [sum: --]']);
    expect(labels('asyncDeliveryFailures')).toEqual([
      'Destination delivery failures [sum: 1]',
      'Dead letter queue failures [sum: --]',
    ]);
  });

  it('should sum invocations and summarise durations in the legends', () => {
    // Arrange
    const metrics = [
      metric('invocations', [
        [MINUTE_1, 2],
        [MINUTE_2, 1],
      ]),
      metric('durationMinimum', [
        [MINUTE_1, 3.094],
        [MINUTE_2, 4],
      ]),
      metric('durationAverage', [
        [MINUTE_1, 4],
        [MINUTE_2, 5],
      ]),
      metric('durationMaximum', [
        [MINUTE_1, 6.5],
        [MINUTE_2, 5],
      ]),
    ];

    // Act
    const invocations = widget(metrics, 'invocations');
    const duration = widget(metrics, 'duration');

    // Assert
    expect(invocations.series[0]?.label).toBe('Invocations [sum: 3]');
    expect(duration.series.map((line) => line.label)).toEqual([
      'Minimum [3.09]',
      'Average [4.50]',
      'Maximum [6.50]',
    ]);
  });

  it('should graph errors and throttles as 0 in minutes with invocations but no record', () => {
    // Arrange
    const metrics = [
      metric('invocations', [
        [MINUTE_1, 4],
        [MINUTE_2, 1],
      ]),
      metric('errors', [[MINUTE_1, 1]]),
    ];

    // Act
    const errors = widget(metrics, 'errors');
    const throttles = widget(metrics, 'throttles');

    // Assert
    expect(errors.series[0]).toEqual({
      id: 'errors',
      label: 'Errors [max: 1]',
      points: [
        { timestamp: MINUTE_1, value: 1 },
        { timestamp: MINUTE_2, value: 0 },
      ],
    });
    expect(throttles.series[0]?.label).toBe('Throttles [max: 0]');
    expect(throttles.series[0]?.points.map((point) => point.value)).toEqual([0, 0]);
  });

  it('should compute the success rate as 100 - 100 * errors / max(errors, invocations)', () => {
    // Arrange
    const metrics = [
      metric('invocations', [
        [MINUTE_1, 4],
        [MINUTE_2, 1],
      ]),
      metric('errors', [[MINUTE_1, 1]]),
    ];

    // Act
    const successRate = widget(metrics, 'errors').series[1];

    // Assert
    expect(successRate).toEqual({
      id: 'successRate',
      label: 'Success rate [min: 75%]',
      points: [
        { timestamp: MINUTE_1, value: 75 },
        { timestamp: MINUTE_2, value: 100 },
      ],
    });
  });
});
