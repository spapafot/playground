import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator, {
  type StatusIndicatorProps,
} from '@cloudscape-design/components/status-indicator';
import Table from '@cloudscape-design/components/table';

import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink, useFollowLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { cloudwatchPaths } from '../../cloudwatch/cloudwatch-paths';
import type { ServiceDetail } from '../clusters/clusters-types';
import { ecsPaths } from '../ecs-paths';
import { formatPolicyType, formatScalingMetric, formatSeconds } from './auto-scaling-format';
import type { ServiceScalingActivity, ServiceScalingPolicy } from './auto-scaling-model';
import { useAutoScaling } from './auto-scaling-queries';

const ACTIVITY_STATUS_TYPES: Readonly<Record<string, StatusIndicatorProps.Type>> = {
  Successful: 'success',
  Pending: 'pending',
  InProgress: 'in-progress',
  Overridden: 'info',
  Unfulfilled: 'warning',
  Failed: 'error',
};

function PoliciesTable({ policies }: { policies: ServiceScalingPolicy[] }) {
  return (
    <Table<ServiceScalingPolicy>
      items={policies}
      trackBy="policyName"
      resizableColumns
      wrapLines
      header={<Header counter={`(${policies.length})`}>Scaling policies</Header>}
      columnDefinitions={[
        {
          id: 'policyName',
          header: 'Policy name',
          cell: (policy) => policy.policyName,
          isRowHeader: true,
          width: 120,
        },
        {
          id: 'policyType',
          header: 'Policy type',
          cell: (policy) => formatPolicyType(policy.policyType),
          width: 100,
        },
        {
          id: 'metric',
          header: 'Metric',
          cell: (policy) => formatScalingMetric(policy.metric),
          width: 130,
        },
        {
          id: 'targetValue',
          header: 'Target value',
          cell: (policy) => policy.targetValue ?? EMPTY_VALUE,
          width: 90,
        },
        {
          id: 'scaleOutCooldown',
          header: 'Scale-out cooldown',
          cell: (policy) => formatSeconds(policy.scaleOutCooldown),
          width: 115,
        },
        {
          id: 'scaleInCooldown',
          header: 'Scale-in cooldown',
          cell: (policy) => formatSeconds(policy.scaleInCooldown),
          width: 115,
        },
        {
          id: 'scaleIn',
          header: 'Scale-in',
          cell: (policy) => (policy.disableScaleIn ? 'Turned off' : 'Turned on'),
          width: 110,
        },
        {
          // The last column takes the width that is left; an alarm name has about 90 characters
          id: 'alarms',
          minWidth: 300,
          header: 'CloudWatch alarms',
          cell: (policy) =>
            policy.alarmNames.length > 0 ? (
              <SpaceBetween size="xxxs">
                {policy.alarmNames.map((alarmName) => (
                  <RouterLink key={alarmName} href={cloudwatchPaths.alarm(alarmName)}>
                    {alarmName}
                  </RouterLink>
                ))}
              </SpaceBetween>
            ) : (
              EMPTY_VALUE
            ),
        },
      ]}
      empty={
        <EmptyState
          title="No scaling policies"
          description="Without a policy, only the limits apply."
        />
      }
    />
  );
}

function ActivitiesTable({ activities }: { activities: ServiceScalingActivity[] }) {
  return (
    <Table<ServiceScalingActivity>
      items={activities}
      trackBy="activityId"
      resizableColumns
      wrapLines
      header={<Header counter={`(${activities.length})`}>Scaling activities</Header>}
      columnDefinitions={[
        {
          id: 'startTime',
          header: 'Start time',
          cell: (activity) => formatDateTime(activity.startTime),
        },
        {
          id: 'status',
          header: 'Status',
          cell: (activity) =>
            activity.statusCode ? (
              <StatusIndicator type={ACTIVITY_STATUS_TYPES[activity.statusCode] ?? 'info'}>
                {activity.statusCode}
              </StatusIndicator>
            ) : (
              EMPTY_VALUE
            ),
        },
        {
          id: 'description',
          header: 'Description',
          cell: (activity) => activity.description ?? EMPTY_VALUE,
          isRowHeader: true,
        },
        { id: 'cause', header: 'Cause', cell: (activity) => activity.cause ?? EMPTY_VALUE },
        {
          id: 'statusMessage',
          header: 'Status message',
          cell: (activity) => activity.statusMessage ?? EMPTY_VALUE,
        },
        {
          id: 'endTime',
          header: 'End time',
          cell: (activity) => formatDateTime(activity.endTime),
        },
      ]}
      empty={
        <EmptyState
          title="No scaling activities"
          description="Auto scaling has not changed the desired tasks yet."
        />
      }
    />
  );
}

/** The service page's Service auto scaling tab, built without a capture. */
export function AutoScalingTab({ cluster, service }: { cluster: string; service: ServiceDetail }) {
  const followLink = useFollowLink();
  const { data, error, isPending, refetch } = useAutoScaling(cluster, service.serviceName, {
    isPolling: true,
  });

  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="service auto scaling"
        onRetry={() => void refetch()}
      />
    );
  }
  if (isPending) return <LoadingState text="Loading service auto scaling" />;

  const updateButton = (
    <Button href={ecsPaths.updateService(cluster, service.serviceName)} onFollow={followLink}>
      Update service
    </Button>
  );
  if (!data) {
    return (
      <Container>
        <EmptyState
          title="Service auto scaling is turned off"
          description="Turn it on to adjust the desired tasks within limits, in response to CloudWatch alarms."
          action={updateButton}
        />
      </Container>
    );
  }
  return (
    <SpaceBetween size="l">
      <Container
        header={
          <Header
            variant="h2"
            info={<InfoLink topic="Service auto scaling" />}
            actions={updateButton}
          >
            Service auto scaling
          </Header>
        }
      >
        <KeyValuePairs
          columns={3}
          items={[
            { label: 'Minimum number of tasks', value: data.minCapacity },
            { label: 'Maximum number of tasks', value: data.maxCapacity },
            { label: 'Desired tasks', value: service.desiredCount },
          ]}
        />
      </Container>
      <PoliciesTable policies={data.policies} />
      <ActivitiesTable activities={data.activities} />
    </SpaceBetween>
  );
}
