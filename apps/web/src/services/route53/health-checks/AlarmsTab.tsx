import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Table from '@cloudscape-design/components/table';

import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink, useFollowLink } from '../../../components/RouterLink';
import { alarmStateDisplay } from '../../cloudwatch/alarms/alarm-format';
import { useAlarms } from '../../cloudwatch/alarms/alarms-queries';
import { cloudwatchPaths } from '../../cloudwatch/cloudwatch-paths';
import { alarmsOf, createAlarmHref } from './health-check-alarms';

export function AlarmsTab({ healthCheckId }: { healthCheckId: string }) {
  const followLink = useFollowLink();
  const { data, error, isPending, refetch } = useAlarms();
  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="alarms" onRetry={() => void refetch()} />
    );
  }
  return (
    <Table
      items={alarmsOf(data, healthCheckId)}
      trackBy="name"
      loading={isPending}
      loadingText="Loading alarms"
      ariaLabels={{ tableLabel: 'Alarms' }}
      header={
        <Header
          info={<InfoLink topic="Alarms of a health check" />}
          description="CloudWatch alarms that are triggered when the health check is not healthy."
          actions={
            <Button href={createAlarmHref(healthCheckId)} onFollow={followLink}>
              Create a CloudWatch alarm
            </Button>
          }
        >
          Alarms
        </Header>
      }
      empty={<EmptyState title="No alarms" description="No alarms to display." />}
      columnDefinitions={[
        {
          id: 'name',
          header: 'Name',
          cell: ({ name }) => <RouterLink href={cloudwatchPaths.alarm(name)}>{name}</RouterLink>,
          isRowHeader: true,
        },
        {
          id: 'state',
          header: 'State',
          cell: ({ state }) => {
            const { label, statusType } = alarmStateDisplay(state);
            return <StatusIndicator type={statusType}>{label}</StatusIndicator>;
          },
        },
      ]}
    />
  );
}
