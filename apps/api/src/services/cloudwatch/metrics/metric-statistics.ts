/** The statistics Playground offers: the five basic ones and percentiles such as p90 or p99.9. */
export const BASIC_STATISTICS = ['SampleCount', 'Average', 'Sum', 'Minimum', 'Maximum'] as const;
const PERCENTILE_PATTERN = /^p(100|\d{1,2}(\.\d{1,2})?)$/;

export function isPercentile(value: string): boolean {
  return PERCENTILE_PATTERN.test(value);
}

export function isBasicStatistic(value: string): boolean {
  return (BASIC_STATISTICS as readonly string[]).includes(value);
}

export function isStatistic(value: string): boolean {
  return isBasicStatistic(value) || isPercentile(value);
}
