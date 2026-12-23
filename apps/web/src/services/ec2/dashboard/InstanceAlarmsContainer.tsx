import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';

import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink, useFollowLink } from '../../../components/RouterLink';
import { ALARM_STATE_DISPLAY, ALARM_STATES } from '../../cloudwatch/alarms/alarm-format';
import { useAlarms } from '../../cloudwatch/alarms/alarms-queries';
import { cloudwatchPaths } from '../../cloudwatch/cloudwatch-paths';
import { ec2Paths } from '../ec2-paths';
import { watchedInstanceIds } from '../instances/alarms/instance-alarm-model';

/** The CloudWatch alarms on metrics of instances, by state, and the instances in alarm. */
export function InstanceAlarmsContainer() {
  const alarms = useAlarms();
  const followLink = useFollowLink();
  const instanceAlarms = (alarms.data ?? []).filter(
    (alarm) => watchedInstanceIds(alarm).length > 0,
  );
  const instanceIdsInAlarm = [
    ...new Set(
      instanceAlarms.filter((alarm) => alarm.state === 'ALARM').flatMap(watchedInstanceIds),
    ),
  ];
  return (
    <Container
      header={
        <Header
          variant="h2"
          actions={
            <Button href={cloudwatchPaths.alarms} onFollow={followLink}>
              View in CloudWatch
            </Button>
          }
        >
          Instance alarms
        </Header>
      }
    >
      {alarms.error ? (
        <ResourceErrorAlert
          error={alarms.error}
          resourceLabel="alarms"
          onRetry={() => void alarms.refetch()}
        />
      ) : (
        <SpaceBetween size="m">
          <ColumnLayout columns={3} minColumnWidth={100}>
            {ALARM_STATES.map((state) => {
              const { label, statusType } = ALARM_STATE_DISPLAY[state];
              const count = instanceAlarms.filter((alarm) => alarm.state === state).length;
              return (
                <div key={state}>
                  <Box variant="awsui-key-label">
                    <StatusIndicator type={statusType}>{label}</StatusIndicator>
                  </Box>
                  <Box variant="awsui-value-large">{alarms.isPending ? '-' : count}</Box>
                </div>
              );
            })}
          </ColumnLayout>
          <div>
            <Box variant="h4">Instances in alarm</Box>
            {instanceIdsInAlarm.length === 0
              ? '-'
              : instanceIdsInAlarm.map((instanceId) => (
                  <div key={instanceId}>
                    <RouterLink href={ec2Paths.instance(instanceId)}>{instanceId}</RouterLink>
                  </div>
                ))}
          </div>
        </SpaceBetween>
      )}
    </Container>
  );
}
