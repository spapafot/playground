import type { StatusIndicatorProps } from '@cloudscape-design/components/status-indicator';

import { MISSING_VALUE } from '../ec2-format';
import { isGroupUpdating } from './auto-scaling-groups-queries';
import type {
  AutoScalingGroupSummary,
  AutoScalingLaunchTemplateRef,
  DeletionProtection,
  LaunchTemplateVersionSummary,
  ScalingAlarmOption,
  ScalingPolicySummary,
  StepAdjustmentSummary,
  PredictiveMetricType,
  TargetTrackingMetricType,
  TargetTrackingSummary,
} from './auto-scaling-groups-types';

export const DEFAULT_VERSION = '$Default';
export const LATEST_VERSION = '$Latest';
const NUMBERED_VERSION_PATTERN = /^\d+$/;
export const UPDATING_CAPACITY_LABEL = 'Updating capacity...';
export const DELETE_IN_PROGRESS_LABEL = 'Delete in progress';

export const METRIC_TYPE_LABELS: Readonly<Record<TargetTrackingMetricType, string>> = {
  ASGAverageCPUUtilization: 'Average CPU utilization',
  ASGAverageNetworkIn: 'Average network in (bytes)',
  ASGAverageNetworkOut: 'Average network out (bytes)',
  ALBRequestCountPerTarget: 'Application Load Balancer request count per target',
};

/** The metric pairs of predictive scaling: a load metric and the target of one instance. */
export const PREDICTIVE_METRIC_LABELS: Readonly<Record<PredictiveMetricType, string>> = {
  ASGCPUUtilization: 'CPU utilization',
  ASGNetworkIn: 'Network in (bytes)',
  ASGNetworkOut: 'Network out (bytes)',
  ALBRequestCount: 'Application Load Balancer request count',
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

/** Events that only other tools set. The form keeps them, but offers no checkbox. */
const OTHER_NOTIFICATION_TYPE_LABELS: Readonly<Record<string, string>> = {
  'autoscaling:TEST_NOTIFICATION': 'Test notification',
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
  return formatList(
    types.map(
      (type) => NOTIFICATION_TYPE_LABELS[type] ?? OTHER_NOTIFICATION_TYPE_LABELS[type] ?? type,
    ),
  );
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

const COMPARISON_SIGNS: Readonly<Record<string, string>> = {
  GreaterThanOrEqualToThreshold: '>=',
  GreaterThanThreshold: '>',
  LessThanThreshold: '<',
  LessThanOrEqualToThreshold: '<=',
};

/** An alarm on low values, whose steps go down from the threshold. */
export function alarmFiresBelow(alarm: ScalingAlarmOption): boolean {
  return alarm.comparisonOperator?.startsWith('LessThan') ?? false;
}

/** "CPUUtilization > 70". */
export function alarmConditionText(alarm: ScalingAlarmOption): string {
  const sign = COMPARISON_SIGNS[alarm.comparisonOperator ?? ''];
  const metric = alarm.metricName ?? 'the metric';
  return sign && alarm.threshold !== null ? `${metric} ${sign} ${alarm.threshold}` : metric;
}

/** "As required to maintain Average CPU utilization at 50". */
export function targetTrackingText(tracking: TargetTrackingSummary): string {
  const metric = tracking.customizedMetric
    ? 'a customized metric'
    : metricTypeLabel(tracking.metricType);
  return `As required to maintain ${metric} at ${tracking.targetValue ?? MISSING_VALUE}`;
}

function adjustmentText(adjustment: number, adjustmentType: string | null): string {
  if (adjustmentType === 'ExactCapacity') return `Set to ${adjustment} capacity units`;
  const verb = adjustment < 0 ? 'Remove' : 'Add';
  const unit = adjustmentType === 'PercentChangeInCapacity' ? 'percent of group' : 'capacity units';
  return `${verb} ${Math.abs(adjustment)} ${unit}`;
}

/** Adding and subtracting thresholds such as 70.1 leaves digits that nobody typed. */
const BOUND_PRECISION_DIGITS = 12;

export function roundBound(value: number): number {
  return Number(value.toPrecision(BOUND_PRECISION_DIGITS));
}

/** "70 <= CPUUtilization < 80". Without the alarm the bounds are distances from its threshold. */
function stepConditionText(
  step: StepAdjustmentSummary,
  alarm: ScalingAlarmOption | undefined,
): string {
  const threshold = alarm?.threshold ?? 0;
  const metric = alarm?.metricName ?? 'distance from the alarm threshold';
  // The bound next to the threshold belongs to the step, on both sides of it
  const [lowerSign, upperSign] = alarm && alarmFiresBelow(alarm) ? ['<', '<='] : ['<=', '<'];
  const lower = step.lowerBound === null ? '-infinity' : roundBound(step.lowerBound + threshold);
  const upper = step.upperBound === null ? '+infinity' : roundBound(step.upperBound + threshold);
  return `${lower} ${lowerSign} ${metric} ${upperSign} ${upper}`;
}

/** What the policy does, one line per step. */
export function policyActions(
  policy: ScalingPolicySummary,
  alarm: ScalingAlarmOption | undefined,
): string[] {
  if (policy.targetTracking) {
    return [
      policy.targetTracking.disableScaleIn
        ? 'Add capacity units as required'
        : 'Add or remove capacity units as required',
    ];
  }
  if (policy.steps.length > 0) {
    return policy.steps.map(
      (step) =>
        `${adjustmentText(step.adjustment, policy.adjustmentType)} when ${stepConditionText(step, alarm)}`,
    );
  }
  if (policy.scalingAdjustment === null) return [];
  return [adjustmentText(policy.scalingAdjustment, policy.adjustmentType)];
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

/** An instance refresh can go back to a version number, not to $Default or $Latest. */
export function usesNumberedVersion(group: AutoScalingGroupSummary): boolean {
  return NUMBERED_VERSION_PATTERN.test(group.launchTemplate?.version ?? '');
}

/** The target group name inside its ARN: arn:...:targetgroup/<name>/<id>. */
export function targetGroupNameFromArn(targetGroupArn: string): string {
  return targetGroupArn.split(':').at(-1)?.split('/')[1] ?? targetGroupArn;
}
