import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Table from '@cloudscape-design/components/table';

import { EmptyState } from '../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { formatDetailDate, formatValue } from '../ec2-format';
import { ActivityNotifications } from './ActivityNotifications';
import { activityStatusLabel, activityStatusType } from './asg-format';
import { isGroupUpdating, useScalingActivities } from './auto-scaling-groups-queries';
import type { AutoScalingGroupSummary } from './auto-scaling-groups-types';

/** Keeps "Successful" on one line while the other columns wrap. */
const STATUS_COLUMN_MIN_WIDTH = 140;

function ActivityHistory({ group }: { group: AutoScalingGroupSummary }) {
  const activities = useScalingActivities(group.name, isGroupUpdating(group));
  if (activities.error) {
    return (
      <ResourceErrorAlert
        error={activities.error}
        resourceLabel="activities"
        onRetry={() => void activities.refetch()}
      />
    );
  }
  return (
    <Table
      items={activities.data ?? []}
      trackBy="activityId"
      loading={activities.isPending}
      loadingText="Loading activities"
      wrapLines
      header={
        <Header
          counter={activities.data ? `(${activities.data.length})` : undefined}
          actions={
            <Button
              iconName="refresh"
              ariaLabel="Refresh activities"
              onClick={() => void activities.refetch()}
            />
          }
        >
          Activity history
        </Header>
      }
      columnDefinitions={[
        {
          id: 'status',
          header: 'Status',
          minWidth: STATUS_COLUMN_MIN_WIDTH,
          cell: (activity) => (
            <StatusIndicator type={activityStatusType(activity.statusCode)}>
              {activityStatusLabel(activity.statusCode)}
            </StatusIndicator>
          ),
        },
        {
          id: 'description',
          header: 'Description',
          cell: (activity) => formatValue(activity.description),
          isRowHeader: true,
        },
        { id: 'cause', header: 'Cause', cell: (activity) => formatValue(activity.cause) },
        {
          id: 'startTime',
          header: 'Start time',
          cell: (activity) => formatDetailDate(activity.startTime),
        },
        {
          id: 'endTime',
          header: 'End time',
          cell: (activity) => formatDetailDate(activity.endTime),
        },
      ]}
      empty={
        <EmptyState
          title="No activities"
          description="There are no activities for this Auto Scaling group."
        />
      }
    />
  );
}

/** The Activity tab: who hears about the group's launches, and what the group did. */
export function ActivityTab({ group }: { group: AutoScalingGroupSummary }) {
  return (
    <SpaceBetween size="l">
      <ActivityNotifications group={group} />
      <ActivityHistory group={group} />
    </SpaceBetween>
  );
}
