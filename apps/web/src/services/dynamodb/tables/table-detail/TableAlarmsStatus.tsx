import StatusIndicator from '@cloudscape-design/components/status-indicator';

import { useAlarms } from '../../../cloudwatch/alarms/alarms-queries';
import type { AlarmSummary } from '../../../cloudwatch/alarms/alarms-types';

export const DYNAMODB_NAMESPACE = 'AWS/DynamoDB';
const TABLE_NAME_DIMENSION = 'TableName';

/** CloudWatch alarms on one of the table's AWS/DynamoDB metrics. */
export function isTableAlarm(alarm: AlarmSummary, tableName: string): boolean {
  return (
    alarm.namespace === DYNAMODB_NAMESPACE &&
    alarm.dimensions.some(
      (dimension) => dimension.name === TABLE_NAME_DIMENSION && dimension.value === tableName,
    )
  );
}

/** The General information "Alarms" value: how many of the table's alarms are in ALARM. */
export function TableAlarmsStatus({ tableName }: { tableName: string }) {
  const alarms = useAlarms();
  if (alarms.isPending) {
    return <StatusIndicator type="loading">Loading</StatusIndicator>;
  }
  if (alarms.error) {
    return (
      <StatusIndicator type="error" colorOverride="grey">
        Unavailable
      </StatusIndicator>
    );
  }
  const activeCount = alarms.data.filter(
    (alarm) => isTableAlarm(alarm, tableName) && alarm.state === 'ALARM',
  ).length;
  return activeCount > 0 ? (
    <StatusIndicator type="warning">{`${activeCount} in alarm`}</StatusIndicator>
  ) : (
    <StatusIndicator type="success">No active alarms</StatusIndicator>
  );
}
