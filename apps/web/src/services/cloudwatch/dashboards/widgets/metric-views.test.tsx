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
    const [orders, refunds] = stackedAreaSeries(SERIES);

    // Assert
    expect(orders.type).toBe('area');
    expect(refunds.type).toBe('area');
    if (orders.type !== 'area' || refunds.type !== 'area') return;
    expect(refunds.data.map((point) => point.y)).toEqual([0, 3]);
    // Cloudscape compares x-values with ===, so equal dates are not enough
    expect(refunds.data.map((point) => point.x)).toEqual(orders.data.map((point) => point.x));
    refunds.data.forEach((point, index) => expect(point.x).toBe(orders.data[index].x));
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
