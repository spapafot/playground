import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { formatMetricValue, MetricChart, type MetricSeries } from './MetricChart';

const START = new Date('2026-11-15T09:00:00.000Z');
const END = new Date('2026-11-15T10:00:00.000Z');

describe('formatMetricValue', () => {
  it.each([
    [12, '12'],
    [12.345, '12.35'],
    [1.5, '1.5'],
    [0.5, '0.5'],
    [0.0025, '0.0025'],
    [0.000751234, '0.000751'],
  ])('should show %d as %s', (value, expected) => {
    // Act
    const text = formatMetricValue(value);

    // Assert
    expect(text).toBe(expected);
  });
});

describe('MetricChart', () => {
  it('should show the console empty text when no series has points', () => {
    // Arrange
    const series: MetricSeries[] = [{ id: 'm1', label: 'Invocations', points: [] }];

    // Act
    render(
      <MetricChart
        series={series}
        startTime={START}
        endTime={END}
        status="finished"
        ariaLabel="Invocations"
      />,
    );

    // Assert
    expect(screen.getByText('No data available.')).toBeInTheDocument();
    expect(screen.getByText('Try adjusting the dashboard time range.')).toBeInTheDocument();
  });

  it('should draw a labelled chart when a series has points', () => {
    // Arrange
    const series: MetricSeries[] = [
      {
        id: 'm1',
        label: 'Duration',
        points: [
          { timestamp: '2026-11-15T09:10:00.000Z', value: 120 },
          { timestamp: '2026-11-15T09:20:00.000Z', value: 80 },
        ],
      },
    ];

    // Act
    render(
      <MetricChart
        series={series}
        startTime={START}
        endTime={END}
        status="finished"
        ariaLabel="Duration graph"
        thresholds={[{ label: 'Duration > 100', value: 100 }]}
      />,
    );

    // Assert
    expect(screen.queryByText('No data available.')).not.toBeInTheDocument();
    expect(screen.getAllByText('Duration').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Duration > 100').length).toBeGreaterThan(0);
  });

  it('should show the whole y axis that is asked for, also when every value is 0', () => {
    // Arrange
    const series: MetricSeries[] = [
      { id: 'm1', label: 'Status', points: [{ timestamp: '2026-11-15T09:10:00.000Z', value: 0 }] },
    ];
    const chart = (yDomain?: readonly [number, number]) => (
      <MetricChart
        series={series}
        startTime={START}
        endTime={END}
        status="finished"
        ariaLabel="Status"
        yDomain={yDomain}
      />
    );
    const { rerender } = render(chart());
    expect(screen.queryByText('1')).not.toBeInTheDocument();

    // Act
    rerender(chart([0, 1]));

    // Assert
    expect(screen.getAllByText('1').length).toBeGreaterThan(0);
  });

  it('should show the error text with a retry button when loading failed', () => {
    // Act
    render(
      <MetricChart
        series={[]}
        startTime={START}
        endTime={END}
        status="error"
        ariaLabel="Errors"
        errorText="Metric data is unavailable."
        onRecoveryClick={() => undefined}
      />,
    );

    // Assert
    expect(screen.getByText('Metric data is unavailable.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });
});
