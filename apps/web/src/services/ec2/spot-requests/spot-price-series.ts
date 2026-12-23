import type { MetricSeries } from '../../../components/MetricChart';
import type { SpotPricePoint } from './spot-request-types';

/** One line per Availability Zone, each in time order, as the chart needs it. */
export function toPriceSeries(prices: readonly SpotPricePoint[]): MetricSeries[] {
  const zones = [...new Set(prices.map((price) => price.availabilityZone))].sort();
  return zones.map((zone) => ({
    id: zone,
    label: zone,
    points: prices
      .filter((price) => price.availabilityZone === zone && price.timestamp !== null)
      .map((price) => ({ timestamp: price.timestamp ?? '', value: price.price }))
      .sort((a, b) => a.timestamp.localeCompare(b.timestamp)),
  }));
}
