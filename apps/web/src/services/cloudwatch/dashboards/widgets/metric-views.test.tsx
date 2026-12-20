import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { MetricSeries } from '../../../../components/MetricChart';
import { StackedAreaView, stackedAreaSeries } from './metric-views';

const SERIES: MetricSeries[] = [
  {
    id: 'm1',
    label: 'Orders',
    points: [
      { timestamp: '2026-12-20T10:00:00.000Z', value: 1 },
      { timestamp: '2026-12-20T10:05:00.000Z', value: 2 },
    ],
  },
  {
    id: 'm2',
    label: 'Refunds',
    points: [{ timestamp: '2026-12-20T10:05:00.000Z', value: 3 }],
  },
];

describe('stackedAreaSeries', () => {
  it('should put every series on the same Date objects, counting a missing point as 0', () => {
    // Act
    const areas = stackedAreaSeries(SERIES);

    // Assert
    const points = areas.map((area) => (area.type === 'area' ? area.data : []));
    expect(points.map((data) => data.map((point) => point.y))).toEqual([
      [1, 2],
      [0, 3],
    ]);
    // Cloudscape compares x-values with ===, so equal dates are not enough
    const [orderTimes = [], refundTimes = []] = points.map((data) => data.map((point) => point.x));
    expect(refundTimes).toHaveLength(2);
    refundTimes.forEach((time, index) => expect(time).toBe(orderTimes[index]));
  });
});

describe('StackedAreaView', () => {
  it('should draw series with different timestamps without a Cloudscape warning', () => {
    // Arrange
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    // Act
    render(
      <StackedAreaView
        series={SERIES}
        startTime={new Date('2026-12-20T09:00:00.000Z')}
        endTime={new Date('2026-12-20T11:00:00.000Z')}
        thresholds={[]}
        ariaLabel="Orders and refunds"
        height={200}
      />,
    );

    // Assert
    const cloudscapeWarnings = warn.mock.calls.filter(([message]) =>
      String(message).includes('[AwsUi]'),
    );
    expect(cloudscapeWarnings).toEqual([]);
    warn.mockRestore();
  });
});
