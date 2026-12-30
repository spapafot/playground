import { alarmPaths } from '../../cloudwatch/alarms/alarm-paths';
import type { AlarmSummary } from '../../cloudwatch/alarms/alarms-types';

const NAMESPACE = 'AWS/Route53';
const STATUS_METRIC = 'HealthCheckStatus';
const ID_DIMENSION = 'HealthCheckId';

/** The alarms of CloudWatch on a metric of the health check. */
export function alarmsOf(
  alarms: readonly AlarmSummary[] | undefined,
  healthCheckId: string,
): AlarmSummary[] {
  return (alarms ?? []).filter(
    ({ namespace, dimensions }) =>
      namespace === NAMESPACE &&
      dimensions.some(({ name, value }) => name === ID_DIMENSION && value === healthCheckId),
  );
}

/** Create alarm on the status of the health check. */
export function createAlarmHref(healthCheckId: string): string {
  return alarmPaths.createAlarmForMetric(NAMESPACE, STATUS_METRIC, [
    { name: ID_DIMENSION, value: healthCheckId },
  ]);
}
