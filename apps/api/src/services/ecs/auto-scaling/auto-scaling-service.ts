import {
  DeleteScalingPolicyCommand,
  DeregisterScalableTargetCommand,
  DescribeScalableTargetsCommand,
  paginateDescribeScalingActivities,
  paginateDescribeScalingPolicies,
  PutScalingPolicyCommand,
  RegisterScalableTargetCommand,
  type ScalingActivity,
  type ScalingPolicy,
} from '@aws-sdk/client-application-auto-scaling';
import { toIso } from '../ecs-common.js';
import type { EcsContext } from '../ecs-context.js';
import {
  SCALING_METRICS,
  type AutoScalingInput,
  type ScalingPolicyInput,
} from './auto-scaling-schema.js';

const TARGET_TRACKING = 'TargetTrackingScaling';
const NOT_REGISTERED_ERROR = 'ObjectNotFoundException';
const MAX_ACTIVITIES = 100;

export interface ServiceScalingPolicy {
  policyName: string;
  policyType: string;
  /** ECSServiceAverageCPUUtilization and so on; null for a step or custom metric policy. */
  metric: string | null;
  targetValue: number | null;
  scaleOutCooldown: number | null;
  scaleInCooldown: number | null;
  disableScaleIn: boolean;
  alarmNames: string[];
}

export interface ServiceScalingActivity {
  activityId: string;
  description: string | null;
  cause: string | null;
  statusCode: string | null;
  statusMessage: string | null;
  startTime: string | null;
  endTime: string | null;
}

export interface ServiceAutoScaling {
  minCapacity: number;
  maxCapacity: number;
  policies: ServiceScalingPolicy[];
  /** Newest first. */
  activities: ServiceScalingActivity[];
}

function scalableTarget(clusterName: string, serviceName: string) {
  return {
    ServiceNamespace: 'ecs',
    ResourceId: `service/${clusterName}/${serviceName}`,
    ScalableDimension: 'ecs:service:DesiredCount',
  } as const;
}

export function toServiceScalingPolicy(policy: ScalingPolicy): ServiceScalingPolicy {
  const tracking = policy.TargetTrackingScalingPolicyConfiguration;
  return {
    policyName: policy.PolicyName ?? '',
    policyType: policy.PolicyType ?? '',
    metric: tracking?.PredefinedMetricSpecification?.PredefinedMetricType ?? null,
    targetValue: tracking?.TargetValue ?? null,
    scaleOutCooldown: tracking?.ScaleOutCooldown ?? null,
    scaleInCooldown: tracking?.ScaleInCooldown ?? null,
    disableScaleIn: tracking?.DisableScaleIn ?? false,
    alarmNames: (policy.Alarms ?? []).map((alarm) => alarm.AlarmName ?? ''),
  };
}

function toActivity(activity: ScalingActivity): ServiceScalingActivity {
  return {
    activityId: activity.ActivityId ?? '',
    description: activity.Description ?? null,
    cause: activity.Cause ?? null,
    statusCode: activity.StatusCode ?? null,
    statusMessage: activity.StatusMessage ?? null,
    startTime: toIso(activity.StartTime),
    endTime: toIso(activity.EndTime),
  };
}

async function listPolicies(
  context: EcsContext,
  clusterName: string,
  serviceName: string,
): Promise<ServiceScalingPolicy[]> {
  const policies: ServiceScalingPolicy[] = [];
  for await (const page of paginateDescribeScalingPolicies(
    { client: context.applicationAutoScaling() },
    scalableTarget(clusterName, serviceName),
  )) {
    policies.push(...(page.ScalingPolicies ?? []).map(toServiceScalingPolicy));
  }
  return policies;
}

async function listActivities(
  context: EcsContext,
  clusterName: string,
  serviceName: string,
): Promise<ServiceScalingActivity[]> {
  const activities: ServiceScalingActivity[] = [];
  for await (const page of paginateDescribeScalingActivities(
    { client: context.applicationAutoScaling() },
    scalableTarget(clusterName, serviceName),
  )) {
    activities.push(...(page.ScalingActivities ?? []).map(toActivity));
    if (activities.length >= MAX_ACTIVITIES) break;
  }
  return activities
    .slice(0, MAX_ACTIVITIES)
    .sort((left, right) => (right.startTime ?? '').localeCompare(left.startTime ?? ''));
}

/** null for a service that is not registered with Application Auto Scaling. */
export async function getAutoScaling(
  context: EcsContext,
  clusterName: string,
  serviceName: string,
): Promise<ServiceAutoScaling | null> {
  const { ServiceNamespace, ResourceId, ScalableDimension } = scalableTarget(
    clusterName,
    serviceName,
  );
  const response = await context.applicationAutoScaling().send(
    new DescribeScalableTargetsCommand({
      ServiceNamespace,
      ResourceIds: [ResourceId],
      ScalableDimension,
    }),
  );
  const target = response.ScalableTargets?.[0];
  if (!target) return null;
  const [policies, activities] = await Promise.all([
    listPolicies(context, clusterName, serviceName),
    listActivities(context, clusterName, serviceName),
  ]);
  return {
    minCapacity: target.MinCapacity ?? 0,
    maxCapacity: target.MaxCapacity ?? 0,
    policies,
    activities,
  };
}

/** A policy the form can show and edit; others are listed on the service page only. */
function isEditable(policy: ServiceScalingPolicy): boolean {
  return SCALING_METRICS.some((metric) => metric === policy.metric);
}

async function putPolicy(
  context: EcsContext,
  clusterName: string,
  serviceName: string,
  policy: ScalingPolicyInput,
): Promise<void> {
  await context.applicationAutoScaling().send(
    new PutScalingPolicyCommand({
      ...scalableTarget(clusterName, serviceName),
      PolicyName: policy.policyName,
      PolicyType: TARGET_TRACKING,
      TargetTrackingScalingPolicyConfiguration: {
        TargetValue: policy.targetValue,
        PredefinedMetricSpecification: { PredefinedMetricType: policy.metric },
        ScaleOutCooldown: policy.scaleOutCooldown,
        ScaleInCooldown: policy.scaleInCooldown,
        DisableScaleIn: policy.disableScaleIn,
      },
    }),
  );
}

/**
 * Registers the service and makes its target tracking policies the given ones. Policies the form
 * does not show (step scaling, other metrics) stay. Policies that are gone or follow another
 * metric now are deleted first: a service takes one policy per metric, so the new one would
 * otherwise be refused.
 */
export async function setAutoScaling(
  context: EcsContext,
  clusterName: string,
  serviceName: string,
  input: AutoScalingInput,
): Promise<void> {
  const client = context.applicationAutoScaling();
  await client.send(
    new RegisterScalableTargetCommand({
      ...scalableTarget(clusterName, serviceName),
      MinCapacity: input.minCapacity,
      MaxCapacity: input.maxCapacity,
    }),
  );
  const editable = (await listPolicies(context, clusterName, serviceName)).filter(isEditable);
  const isKept = (current: ServiceScalingPolicy) =>
    input.policies.some(
      ({ policyName, metric }) => policyName === current.policyName && metric === current.metric,
    );
  for (const { policyName } of editable.filter((policy) => !isKept(policy))) {
    await client.send(
      new DeleteScalingPolicyCommand({
        ...scalableTarget(clusterName, serviceName),
        PolicyName: policyName,
      }),
    );
  }
  for (const policy of input.policies) {
    await putPolicy(context, clusterName, serviceName, policy);
  }
}

/** Also deletes the policies and their alarms. A service without auto scaling is left as it is. */
export async function removeAutoScaling(
  context: EcsContext,
  clusterName: string,
  serviceName: string,
): Promise<void> {
  try {
    await context
      .applicationAutoScaling()
      .send(new DeregisterScalableTargetCommand(scalableTarget(clusterName, serviceName)));
  } catch (error) {
    if (!(error instanceof Error) || error.name !== NOT_REGISTERED_ERROR) throw error;
  }
}
