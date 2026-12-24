import { describe, expect, it } from 'vitest';

import { toPriceSeries } from './spot-price-series';

describe('toPriceSeries', () => {
  it('should make one line per zone with its prices in time order', () => {
    const series = toPriceSeries([
      { availabilityZone: 'us-east-1b', timestamp: '2026-12-02T00:00:00.000Z', price: 0.04 },
      { availabilityZone: 'us-east-1a', timestamp: '2026-12-02T00:00:00.000Z', price: 0.03 },
      { availabilityZone: 'us-east-1a', timestamp: '2026-12-01T00:00:00.000Z', price: 0.02 },
    ]);

    expect(series).toEqual([
      {
        id: 'us-east-1a',
        label: 'us-east-1a',
        points: [
          { timestamp: '2026-12-01T00:00:00.000Z', value: 0.02 },
          { timestamp: '2026-12-02T00:00:00.000Z', value: 0.03 },
        ],
      },
      {
        id: 'us-east-1b',
        label: 'us-east-1b',
        points: [{ timestamp: '2026-12-02T00:00:00.000Z', value: 0.04 }],
      },
    ]);
  });
});
