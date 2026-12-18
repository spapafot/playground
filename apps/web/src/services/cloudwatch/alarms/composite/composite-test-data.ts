import { createAlarm } from '../../cloudwatch-test-data';
import type { AlarmSummary } from '../alarms-types';

/** A composite alarm as the API returns it: no metric fields, a rule. */
export function createCompositeAlarm(
  name: string,
  overrides: Partial<AlarmSummary> = {},
): AlarmSummary {
  return createAlarm(name, {
    type: 'CompositeAlarm',
    namespace: null,
    metricName: null,
    dimensions: [],
    statistic: null,
    period: null,
    threshold: null,
    comparisonOperator: '',
    alarmRule: 'ALARM("orders-latency")',
    ...overrides,
  });
}
