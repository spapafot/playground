import Button from '@cloudscape-design/components/button';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import type { TableProps } from '@cloudscape-design/components/table';
import { useMemo } from 'react';

import { ResourceTable } from '../../../../components/ResourceTable';
import { RouterLink, useFollowLink } from '../../../../components/RouterLink';
import { alarmStateDisplay } from '../../../cloudwatch/alarms/alarm-format';
import { useAlarms } from '../../../cloudwatch/alarms/alarms-queries';
import type { AlarmSummary } from '../../../cloudwatch/alarms/alarms-types';
import { cloudwatchPaths } from '../../../cloudwatch/cloudwatch-paths';
import { formatValue } from '../../ec2-format';
import { ec2Paths } from '../../ec2-paths';
import type { InstanceDetail } from '../instances-types';
import { isInstanceAlarm } from './instance-alarm-model';

const ALARM_COLUMNS: TableProps.ColumnDefinition<AlarmSummary>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: (alarm) => <RouterLink href={cloudwatchPaths.alarm(alarm.name)}>{alarm.name}</RouterLink>,
    sortingField: 'name',
    isRowHeader: true,
  },
  {
    id: 'state',
    header: 'State',
    cell: (alarm) => {
      const display = alarmStateDisplay(alarm.state);
      return <StatusIndicator type={display.statusType}>{display.label}</StatusIndicator>;
    },
    sortingField: 'state',
  },
  {
    id: 'description',
    header: 'Description',
    cell: (alarm) => formatValue(alarm.description),
    sortingField: 'description',
  },
  {
    id: 'metricName',
    header: 'Metric name',
    cell: (alarm) => formatValue(alarm.metricName),
    sortingField: 'metricName',
  },
  {
    id: 'stateReason',
    header: 'State reason',
    cell: (alarm) => formatValue(alarm.stateReason),
    sortingField: 'stateReason',
  },
];

/** The Alarms section of the Status and alarms tab: alarms on a metric of this instance. */
export function InstanceAlarmsTable({ instance }: { instance: InstanceDetail }) {
  const alarms = useAlarms();
  const followLink = useFollowLink();
  const { instanceId } = instance;
  const instanceAlarms = useMemo(
    () => alarms.data?.filter((alarm) => isInstanceAlarm(alarm, instanceId)),
    [alarms.data, instanceId],
  );
  return (
    <ResourceTable
      title="Alarms"
      variant="container"
      description="Recently launched instances can take up to 5 minutes to display associated alarms."
      query={{ ...alarms, data: instanceAlarms }}
      columnDefinitions={ALARM_COLUMNS}
      getKey={(alarm) => alarm.name}
      getName={(alarm) => alarm.name}
      getSearchTexts={(alarm) => [alarm.name]}
      emptyTitle="No alarms"
      emptyDescription="Instance has no associated alarms"
      renderActions={() => (
        <Button
          disabled={instance.state === 'terminated'}
          href={
            instance.state === 'terminated' ? undefined : ec2Paths.manageInstanceAlarms(instanceId)
          }
          onFollow={followLink}
        >
          Manage CloudWatch alarms
        </Button>
      )}
    />
  );
}
