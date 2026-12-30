import type { AlarmSummary } from '../../cloudwatch/alarms/alarms-types';

const NAMESPACE = 'AWS/Route53';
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
