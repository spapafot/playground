import type { MetricTimeWindow } from '../../../components/metric-time-range';

/** The query of every EC2 route that returns metric data. */
export function metricsQueryString(window: MetricTimeWindow): string {
  return new URLSearchParams({
    startTime: String(window.startTime.getTime()),
    endTime: String(window.endTime.getTime()),
    period: String(window.period),
  }).toString();
}
