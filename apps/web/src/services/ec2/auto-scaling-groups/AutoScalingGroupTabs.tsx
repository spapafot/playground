import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Table from '@cloudscape-design/components/table';
import Tabs from '@cloudscape-design/components/tabs';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { Ec2StateIndicator } from '../components/Ec2StateIndicator';
import { formatDetailDate, formatValue, MISSING_VALUE } from '../ec2-format';
import { ec2Paths } from '../ec2-paths';
import {
  activityStatusLabel,
  activityStatusType,
  executePolicyWhen,
  launchTemplateText,
  policyAction,
  policyTypeLabel,
} from './asg-format';
import { createScalingPolicyPath } from './auto-scaling-groups-routes';
import {
  isGroupUpdating,
  useScalingActivities,
  useScalingPolicies,
} from './auto-scaling-groups-queries';
import type {
  AutoScalingGroupInstance,
  AutoScalingGroupSummary,
  ScalingPolicySummary,
} from './auto-scaling-groups-types';
import { GroupDetailsTab } from './GroupDetailsTab';

const IN_SERVICE_STATE = 'InService';
const TERMINATED_EC2_STATE = 'terminated';
const HEALTHY_STATUS = 'Healthy';
const POLICY_COLUMNS = 3;
/** Keeps "Successful" on one line while the other columns wrap. */
const STATUS_COLUMN_MIN_WIDTH = 140;
const TERMINATED_OUTSIDE_WARNING =
  'Some instances were terminated outside this Auto Scaling group. The emulator still lists them as InService and does not replace them.';

interface GroupTabProps {
  group: AutoScalingGroupSummary;
}

function ActivityTab({ group }: GroupTabProps) {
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

function PolicyContainer({ policy }: { policy: ScalingPolicySummary }) {
  const warmup = policy.estimatedInstanceWarmup;
  return (
    <Container header={<Header variant="h3">{policy.policyName}</Header>}>
      <KeyValuePairs
        columns={POLICY_COLUMNS}
        items={[
          { label: 'Policy type', value: policyTypeLabel(policy.policyType) },
          { label: 'Enabled or disabled?', value: policy.enabled ? 'Enabled' : 'Disabled' },
          { label: 'Execute policy when', value: executePolicyWhen(policy) },
          { label: 'Take the action', value: policyAction(policy) },
          {
            label: 'Instances need',
            value:
              warmup === null
                ? MISSING_VALUE
                : `${warmup} seconds to warm up before including in metric`,
          },
          {
            label: 'Scale in',
            value: policy.targetTracking
              ? policy.targetTracking.disableScaleIn
                ? 'Disabled'
                : 'Enabled'
              : MISSING_VALUE,
          },
        ]}
      />
    </Container>
  );
}

function AutomaticScalingTab({ group }: GroupTabProps) {
  const navigate = useNavigate();
  const policies = useScalingPolicies(group.name);
  const createButton = (
    <Button onClick={() => navigate(createScalingPolicyPath(group.name))}>
      Create dynamic scaling policy
    </Button>
  );
  if (policies.error) {
    return (
      <ResourceErrorAlert
        error={policies.error}
        resourceLabel="scaling policies"
        onRetry={() => void policies.refetch()}
      />
    );
  }
  const items = policies.data ?? [];
  return (
    <Container
      header={
        <Header
          variant="h2"
          counter={policies.data ? `(${items.length})` : undefined}
          actions={createButton}
        >
          Dynamic scaling policies
        </Header>
      }
    >
      {items.length === 0 ? (
        <EmptyState
          title={policies.isPending ? 'Loading scaling policies' : 'No dynamic scaling policies'}
          description={
            policies.isPending ? '' : 'This Auto Scaling group has no dynamic scaling policies.'
          }
        />
      ) : (
        <SpaceBetween size="m">
          {items.map((policy) => (
            <PolicyContainer key={policy.policyName} policy={policy} />
          ))}
        </SpaceBetween>
      )}
    </Container>
  );
}

function isTerminatedOutside(instance: AutoScalingGroupInstance): boolean {
  return instance.lifecycleState === IN_SERVICE_STATE && instance.ec2State === TERMINATED_EC2_STATE;
}

function InstanceManagementTab({ group }: GroupTabProps) {
  return (
    <SpaceBetween size="l">
      {group.instances.some(isTerminatedOutside) && (
        <Alert type="warning">{TERMINATED_OUTSIDE_WARNING}</Alert>
      )}
      <Table
        items={group.instances}
        trackBy="instanceId"
        header={<Header counter={`(${group.instances.length})`}>Instances</Header>}
        columnDefinitions={[
          {
            id: 'instanceId',
            header: 'Instance ID',
            cell: (instance) => (
              <RouterLink href={ec2Paths.instance(instance.instanceId)}>
                {instance.instanceId}
              </RouterLink>
            ),
            isRowHeader: true,
          },
          {
            id: 'lifecycle',
            header: 'Lifecycle',
            cell: (instance) => formatValue(instance.lifecycleState),
          },
          {
            id: 'instanceState',
            header: 'Instance state',
            cell: (instance) => <Ec2StateIndicator state={instance.ec2State} />,
          },
          {
            id: 'instanceType',
            header: 'Instance type',
            cell: (instance) => formatValue(instance.instanceType),
          },
          {
            id: 'launchTemplate',
            header: 'Launch template/configuration',
            cell: (instance) => launchTemplateText(instance.launchTemplate),
          },
          {
            id: 'availabilityZone',
            header: 'Availability Zone',
            cell: (instance) => formatValue(instance.availabilityZone),
          },
          {
            id: 'healthStatus',
            header: 'Health status',
            cell: (instance) =>
              instance.healthStatus ? (
                <StatusIndicator
                  type={instance.healthStatus === HEALTHY_STATUS ? 'success' : 'error'}
                >
                  {instance.healthStatus}
                </StatusIndicator>
              ) : (
                MISSING_VALUE
              ),
          },
          {
            id: 'protectedFrom',
            header: 'Protected from',
            cell: (instance) => (instance.protectedFromScaleIn ? 'Scale-in' : MISSING_VALUE),
          },
        ]}
        empty={
          <EmptyState
            title="No instances"
            description="This Auto Scaling group has no instances."
          />
        }
      />
    </SpaceBetween>
  );
}

function GroupTagsTab({ group }: GroupTabProps) {
  return (
    <Table
      items={group.tags}
      trackBy="key"
      header={<Header counter={`(${group.tags.length})`}>Tags</Header>}
      columnDefinitions={[
        { id: 'key', header: 'Key', cell: (tag) => tag.key, isRowHeader: true },
        { id: 'value', header: 'Value', cell: (tag) => tag.value || MISSING_VALUE },
        {
          id: 'propagateAtLaunch',
          header: 'Tag new instances',
          cell: (tag) => (tag.propagateAtLaunch ? 'Yes' : 'No'),
        },
      ]}
      empty={
        <EmptyState
          title="No tags"
          description="There are no tags associated with this Auto Scaling group."
        />
      }
    />
  );
}

/** The tabs of the detail page, also shown in the list's split panel. */
export function AutoScalingGroupTabs({ group }: GroupTabProps) {
  return (
    <Tabs
      tabs={[
        { id: 'details', label: 'Details', content: <GroupDetailsTab group={group} /> },
        { id: 'activity', label: 'Activity', content: <ActivityTab group={group} /> },
        {
          id: 'automatic-scaling',
          label: 'Automatic scaling',
          content: <AutomaticScalingTab group={group} />,
        },
        {
          id: 'instance-management',
          label: 'Instance management',
          content: <InstanceManagementTab group={group} />,
        },
        { id: 'tags', label: 'Tags', content: <GroupTagsTab group={group} /> },
      ]}
    />
  );
}
