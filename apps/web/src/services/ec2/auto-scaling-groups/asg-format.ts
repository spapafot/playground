import type { StatusIndicatorProps } from '@cloudscape-design/components/status-indicator';

import { MISSING_VALUE } from '../ec2-format';
import { isGroupUpdating } from './auto-scaling-groups-queries';
import type {
  AutoScalingGroupSummary,
  AutoScalingLaunchTemplateRef,
  DeletionProtection,
  LaunchTemplateVersionSummary,
  ScalingPolicySummary,
  TargetTrackingMetricType,
} from './auto-scaling-groups-types';

export const DEFAULT_VERSION = '$Default';
export const LATEST_VERSION = '$Latest';
export const UPDATING_CAPACITY_LABEL = 'Updating capacity...';
export const DELETE_IN_PROGRESS_LABEL = 'Delete in progress';

export const METRIC_TYPE_LABELS: Readonly<Record<TargetTrackingMetricType, string>> = {
  ASGAverageCPUUtilization: 'Average CPU utilization',
  ASGAverageNetworkIn: 'Average network in (bytes)',
  ASGAverageNetworkOut: 'Average network out (bytes)',
  ALBRequestCountPerTarget: 'Application Load Balancer request count per target',
};

export const TERMINATION_POLICY_OPTIONS = [
  { value: 'Default', label: 'Default' },
  { value: 'AllocationStrategy', label: 'Allocation strategy' },
  { value: 'OldestLaunchTemplate', label: 'Oldest launch template' },
  { value: 'OldestLaunchConfiguration', label: 'Oldest launch configuration' },
  { value: 'ClosestToNextInstanceHour', label: 'Closest to next instance hour' },
  { value: 'NewestInstance', label: 'Newest instance' },
  { value: 'OldestInstance', label: 'Oldest instance' },
];

export const SCALING_PROCESS_OPTIONS = [
  { value: 'Launch', label: 'Launch', description: 'Adds instances to the group.' },
  { value: 'Terminate', label: 'Terminate', description: 'Removes instances from the group.' },
  { value: 'HealthCheck', label: 'Health check', description: 'Marks unhealthy instances.' },
  {
    value: 'ReplaceUnhealthy',
    label: 'Replace unhealthy',
    description: 'Terminates unhealthy instances and launches replacements.',
  },
  {
    value: 'AZRebalance',
    label: 'AZ rebalance',
    description: 'Balances the instances across the Availability Zones.',
  },
  {
    value: 'AlarmNotification',
    label: 'Alarm notification',
    description: 'Accepts CloudWatch alarms for the scaling policies.',
  },
  {
    value: 'ScheduledActions',
    label: 'Scheduled actions',
    description: 'Runs the scheduled actions.',
  },
  {
    value: 'AddToLoadBalancer',
    label: 'Add to load balancer',
    description: 'Registers new instances in the target groups.',
  },
  {
    value: 'InstanceRefresh',
    label: 'Instance refresh',
    description: 'Replaces instances during an instance refresh.',
  },
];

export const DELETION_PROTECTION_OPTIONS: Array<{ value: DeletionProtection; label: string }> = [
  { value: 'none', label: 'None' },
  { value: 'prevent-force-deletion', label: 'Prevent force deletion' },
  { value: 'prevent-all-deletion', label: 'Prevent all deletion' },
];

/** The events of an activity notification, in the console's words. */
export const NOTIFICATION_TYPE_LABELS: Readonly<Record<string, string>> = {
  'autoscaling:EC2_INSTANCE_LAUNCH': 'Launch',
  'autoscaling:EC2_INSTANCE_TERMINATE': 'Terminate',
  'autoscaling:EC2_INSTANCE_LAUNCH_ERROR': 'Fail to launch',
  'autoscaling:EC2_INSTANCE_TERMINATE_ERROR': 'Fail to terminate',
};

const POLICY_TYPE_LABELS: Readonly<Record<string, string>> = {
  TargetTrackingScaling: 'Target tracking scaling',
  SimpleScaling: 'Simple scaling',
  StepScaling: 'Step scaling',
  PredictiveScaling: 'Predictive scaling',
};

const ACTIVITY_STATUS_TYPES: Readonly<Record<string, StatusIndicatorProps.Type>> = {
  Successful: 'success',
  Failed: 'error',
  Cancelled: 'stopped',
};

/** Activity status codes in the console's words: InProgress is "In progress". */
const ACTIVITY_STATUS_LABELS: Readonly<Record<string, string>> = {
  InProgress: 'In progress',
  WaitingForSpotInstanceRequestId: 'Waiting for Spot Instance request ID',
  WaitingForSpotInstanceId: 'Waiting for Spot Instance ID',
  WaitingForInstanceId: 'Waiting for instance ID',
  PreInService: 'Pre in service',
  MidLifecycleAction: 'Mid lifecycle action',
  WaitingForInstanceWarmup: 'Waiting for instance warmup',
};

/** "Default", "Latest" or the version number, as the console names a group's version. */
export function versionLabel(version: string | null | undefined): string {
  if (!version) return MISSING_VALUE;
  if (version === DEFAULT_VERSION) return 'Default';
  if (version === LATEST_VERSION) return 'Latest';
  return version;
}

/** "<template name> | Version Default" for the list column and the instance table. */
export function launchTemplateText(reference: AutoScalingLaunchTemplateRef | null): string {
  if (!reference) return MISSING_VALUE;
  const name = reference.launchTemplateName ?? reference.launchTemplateId ?? MISSING_VALUE;
  return `${name} | Version ${versionLabel(reference.version)}`;
}

/** The status column: only a group that is changing has one. */
export function groupStatusLabel(group: AutoScalingGroupSummary): string | null {
  if (group.status) return DELETE_IN_PROGRESS_LABEL;
  return isGroupUpdating(group) ? UPDATING_CAPACITY_LABEL : null;
}

export function formatSeconds(seconds: number | null | undefined): string {
  return seconds === null || seconds === undefined ? MISSING_VALUE : `${seconds} seconds`;
}

export function formatList(values: readonly string[]): string {
  return values.length > 0 ? values.join(', ') : MISSING_VALUE;
}

/** The options' labels for stored values; a value without a label stays as it is. */
export function labelsOf(
  values: readonly string[],
  options: ReadonlyArray<{ value: string; label: string }>,
): string {
  return formatList(
    values.map((value) => options.find((option) => option.value === value)?.label ?? value),
  );
}

export function notificationTypesLabel(types: readonly string[]): string {
  return formatList(types.map((type) => NOTIFICATION_TYPE_LABELS[type] ?? type));
}

export function onOff(value: boolean): string {
  return value ? 'On' : 'Off';
}

/** The health checks the group runs: EC2 always, plus ELB when turned on. */
export function healthCheckTypesLabel(healthCheckType: string | null): string {
  if (!healthCheckType) return MISSING_VALUE;
  return healthCheckType === 'EC2' ? 'EC2' : `EC2, ${healthCheckType}`;
}

export function policyTypeLabel(policyType: string | null): string {
  if (!policyType) return MISSING_VALUE;
  return POLICY_TYPE_LABELS[policyType] ?? policyType;
}

export function metricTypeLabel(metricType: string | null): string {
  if (!metricType) return MISSING_VALUE;
  return METRIC_TYPE_LABELS[metricType as TargetTrackingMetricType] ?? metricType;
}

/** "As required to maintain Average CPU utilization at 50". */
export function executePolicyWhen(policy: ScalingPolicySummary): string {
  const tracking = policy.targetTracking;
  if (!tracking) return policy.alarmNames.length > 0 ? policy.alarmNames.join(', ') : MISSING_VALUE;
  const metric = tracking.customizedMetric
    ? 'a customized metric'
    : metricTypeLabel(tracking.metricType);
  return `As required to maintain ${metric} at ${tracking.targetValue ?? MISSING_VALUE}`;
}

/** "Add or remove capacity units as required", or the simple scaling adjustment. */
export function policyAction(policy: ScalingPolicySummary): string {
  if (policy.targetTracking) {
    return policy.targetTracking.disableScaleIn
      ? 'Add capacity units as required'
      : 'Add or remove capacity units as required';
  }
  if (policy.scalingAdjustment === null) return MISSING_VALUE;
  const verb = policy.scalingAdjustment < 0 ? 'Remove' : 'Add';
  return `${verb} ${Math.abs(policy.scalingAdjustment)} capacity units`;
}

export function activityStatusType(statusCode: string | null): StatusIndicatorProps.Type {
  return ACTIVITY_STATUS_TYPES[statusCode ?? ''] ?? 'in-progress';
}

export function activityStatusLabel(statusCode: string | null): string {
  if (!statusCode) return MISSING_VALUE;
  return ACTIVITY_STATUS_LABELS[statusCode] ?? statusCode;
}

/** The version a group or the wizard points at: $Default, $Latest or a number. */
export function resolveVersion(
  versions: readonly LaunchTemplateVersionSummary[] | undefined,
  version: string | null,
): LaunchTemplateVersionSummary | undefined {
  if (!versions || versions.length === 0 || !version) return undefined;
  if (version === DEFAULT_VERSION) return versions.find((item) => item.defaultVersion);
  if (version === LATEST_VERSION) {
    return versions.reduce((latest, item) =>
      item.versionNumber > latest.versionNumber ? item : latest,
    );
  }
  return versions.find((item) => String(item.versionNumber) === version);
}

/** The target group name inside its ARN: arn:...:targetgroup/<name>/<id>. */
export function targetGroupNameFromArn(targetGroupArn: string): string {
  return targetGroupArn.split(':').at(-1)?.split('/')[1] ?? targetGroupArn;
}
