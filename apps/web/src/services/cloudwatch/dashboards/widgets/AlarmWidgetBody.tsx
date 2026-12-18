import Box from '@cloudscape-design/components/box';
import StatusIndicator from '@cloudscape-design/components/status-indicator';

import { RouterLink } from '../../../../components/RouterLink';
import { alarmStateDisplay } from '../../alarms/alarm-format';
import { useAlarms } from '../../alarms/alarms-queries';
import { cloudwatchPaths } from '../../cloudwatch-paths';

const ALARM_ARN_NAME_PATTERN = /:alarm:(.+)$/;

/** The alarm name of an alarm ARN; the ARN itself when it has none. */
export function alarmNameFromArn(arn: string): string {
  return ALARM_ARN_NAME_PATTERN.exec(arn)?.[1] ?? arn;
}

/** The alarm status widget: each alarm's state, in the widget's order. */
export function AlarmWidgetBody({ alarmArns }: { alarmArns: readonly string[] }) {
  const alarms = useAlarms();
  if (alarmArns.length === 0) {
    return <Box color="text-body-secondary">This widget shows no alarms.</Box>;
  }
  if (alarms.isPending) {
    return <StatusIndicator type="loading">Loading alarms</StatusIndicator>;
  }
  if (alarms.isError) {
    return <StatusIndicator type="error">{alarms.error.message}</StatusIndicator>;
  }
  const alarmByArn = new Map(alarms.data.map((alarm) => [alarm.arn, alarm]));
  return (
    <ul className="lc-cw-alarm-status-list" aria-label="Alarm status">
      {alarmArns.map((arn) => {
        const alarm = alarmByArn.get(arn);
        const name = alarm?.name ?? alarmNameFromArn(arn);
        if (!alarm) {
          return (
            <li key={arn}>
              <StatusIndicator type="stopped">{`${name} - alarm not found`}</StatusIndicator>
            </li>
          );
        }
        const display = alarmStateDisplay(alarm.state);
        return (
          <li key={arn}>
            <RouterLink href={cloudwatchPaths.alarm(alarm.name)}>{alarm.name}</RouterLink>
            <StatusIndicator type={display.statusType}>{display.label}</StatusIndicator>
          </li>
        );
      })}
    </ul>
  );
}
