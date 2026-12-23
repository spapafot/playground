import {
  type AutoScalingClient,
  DeletePolicyCommand,
  DescribePoliciesCommand,
  ExecutePolicyCommand,
  type MetricType,
  paginateDescribePolicies,
  PutScalingPolicyCommand,
  type PutScalingPolicyCommandInput,
  type ScalingPolicy,
} from '@aws-sdk/client-auto-scaling';
import {
  type CloudWatchClient,
  type MetricAlarm,
  paginateDescribeAlarms,
  PutMetricAlarmCommand,
} from '@aws-sdk/client-cloudwatch';
import {
  DescribeTargetGroupsCommand,
  type ElasticLoadBalancingV2Client,
} from '@aws-sdk/client-elastic-load-balancing-v2';
import type { Ec2Context } from '../ec2-context.js';
import { AutoScalingRequestError } from './group-lookup.js';
import {
  ALB_REQUEST_COUNT_PAIR,
  getPolicyForecast,
  PREDICTIVE_SCALING,
  type PredictivePolicyInput,
  type PredictiveScalingSummary,
  toPredictiveScalingConfiguration,
  toPredictiveScalingSummary,
} from './predictive-scaling.js';
import { albResourceLabel, toTargetGroupLoadBalancer } from './target-group-options.js';

export const ALB_REQUEST_COUNT_METRIC = 'ALBRequestCountPerTarget';
const APPLICATION_LOAD_BALANCER_TYPE = 'application';

/** The predefined metrics the console offers for a target tracking policy. */
export const TARGET_TRACKING_METRIC_TYPES = [
  'ASGAverageCPUUtilization',
  'ASGAverageNetworkIn',
  'ASGAverageNetworkOut',
  ALB_REQUEST_COUNT_METRIC,
] as const satisfies readonly MetricType[];

export type TargetTrackingMetricType = (typeof TARGET_TRACKING_METRIC_TYPES)[number];

export const ADJUSTMENT_TYPES = [
  'ChangeInCapacity',
  'ExactCapacity',
  'PercentChangeInCapacity',
] as const;
export type AdjustmentType = (typeof ADJUSTMENT_TYPES)[number];

export const METRIC_AGGREGATION_TYPES = ['Average', 'Minimum', 'Maximum'] as const;

export interface TargetTrackingSummary {
  metricType: string | null;
  resourceLabel: string | null;
  targetValue: number | null;
  disableScaleIn: boolean;
  /** A customized metric instead of a predefined one, which Playground cannot create. */
  customizedMetric: boolean;
}

/** Bounds are relative to the alarm threshold; an open end is null. */
export interface StepAdjustmentSummary {
  lowerBound: number | null;
  upperBound: number | null;
  adjustment: number;
}

export interface ScalingPolicySummary {
  policyName: string;
  policyArn: string | null;
  policyType: string | null;
  enabled: boolean;
  estimatedInstanceWarmup: number | null;
  targetTracking: TargetTrackingSummary | null;
  predictive: PredictiveScalingSummary | null;
  adjustmentType: string | null;
  scalingAdjustment: number | null;
  minAdjustmentMagnitude: number | null;
  metricAggregationType: string | null;
  steps: StepAdjustmentSummary[];
  cooldown: number | null;
  /** The CloudWatch alarms that run the policy. */
  alarmNames: string[];
}

/** An alarm that can run a simple or step scaling policy. */
export interface ScalingAlarmOption {
  alarmName: string;
  state: string | null;
  namespace: string | null;
  metricName: string | null;
  comparisonOperator: string | null;
  threshold: number | null;
}

export interface TargetTrackingPolicyInput {
  policyType: 'TargetTrackingScaling';
  policyName: string;
  metricType: TargetTrackingMetricType;
  targetValue: number;
  instanceWarmup?: number;
  disableScaleIn: boolean;
  /** Required for ALBRequestCountPerTarget: the target group its load balancer forwards to. */
  targetGroupArn?: string;
}

interface AlarmPolicyInput {
  policyName: string;
  /** The alarm that runs the policy; without one it runs only by hand. */
  alarmName?: string;
  adjustmentType: AdjustmentType;
  /** For PercentChangeInCapacity: add or remove at least this many instances. */
  minAdjustmentMagnitude?: number;
}

export interface SimplePolicyInput extends AlarmPolicyInput {
  policyType: 'SimpleScaling';
  scalingAdjustment: number;
  cooldown?: number;
}

export interface StepPolicyInput extends AlarmPolicyInput {
  policyType: 'StepScaling';
  metricAggregationType: (typeof METRIC_AGGREGATION_TYPES)[number];
  steps: Array<{ lowerBound?: number; upperBound?: number; adjustment: number }>;
  instanceWarmup?: number;
}

export type ScalingPolicyInput =
  TargetTrackingPolicyInput | SimplePolicyInput | StepPolicyInput | PredictivePolicyInput;

export interface ExecutePolicyInput {
  /** Both are required for a step scaling policy: they pick the step. */
  metricValue?: number;
  breachThreshold?: number;
  honorCooldown?: boolean;
}

/** Target tracking has alarms of its own, and a forecast needs none. */
function isRunByLinkedAlarms(policyType: string | undefined): boolean {
  return policyType !== 'TargetTrackingScaling' && policyType !== PREDICTIVE_SCALING;
}

export function toScalingPolicySummary(
  policy: ScalingPolicy,
  alarmNames: readonly string[] = [],
): ScalingPolicySummary {
  const tracking = policy.TargetTrackingConfiguration;
  const ownAlarms = (policy.Alarms ?? []).flatMap((alarm) =>
    alarm.AlarmName ? [alarm.AlarmName] : [],
  );
  return {
    policyName: policy.PolicyName ?? '',
    policyArn: policy.PolicyARN ?? null,
    policyType: policy.PolicyType ?? null,
    enabled: policy.Enabled ?? true,
    estimatedInstanceWarmup: policy.EstimatedInstanceWarmup ?? null,
    targetTracking: tracking
      ? {
          metricType: tracking.PredefinedMetricSpecification?.PredefinedMetricType ?? null,
          resourceLabel: tracking.PredefinedMetricSpecification?.ResourceLabel ?? null,
          targetValue: tracking.TargetValue ?? null,
          disableScaleIn: tracking.DisableScaleIn ?? false,
          customizedMetric: tracking.CustomizedMetricSpecification !== undefined,
        }
      : null,
    predictive: policy.PredictiveScalingConfiguration
      ? toPredictiveScalingSummary(policy.PredictiveScalingConfiguration)
      : null,
    adjustmentType: policy.AdjustmentType ?? null,
    scalingAdjustment: policy.ScalingAdjustment ?? null,
    minAdjustmentMagnitude: policy.MinAdjustmentMagnitude ?? null,
    metricAggregationType: policy.MetricAggregationType ?? null,
    steps: (policy.StepAdjustments ?? []).map((step) => ({
      lowerBound: step.MetricIntervalLowerBound ?? null,
      upperBound: step.MetricIntervalUpperBound ?? null,
      adjustment: step.ScalingAdjustment ?? 0,
    })),
    cooldown: policy.Cooldown ?? null,
    alarmNames: [...new Set([...ownAlarms, ...alarmNames])],
  };
}

function toAlarmOption(alarm: MetricAlarm): ScalingAlarmOption {
  return {
    alarmName: alarm.AlarmName ?? '',
    state: alarm.StateValue ?? null,
    namespace: alarm.Namespace ?? null,
    metricName: alarm.MetricName ?? null,
    comparisonOperator: alarm.ComparisonOperator ?? null,
    threshold: alarm.Threshold ?? null,
  };
}

/** The same alarm with other actions. PutMetricAlarm overwrites, so every setting goes along. */
function withAlarmActions(alarm: MetricAlarm, alarmActions: string[]): PutMetricAlarmCommand {
  return new PutMetricAlarmCommand({
    AlarmName: alarm.AlarmName,
    AlarmDescription: alarm.AlarmDescription,
    ActionsEnabled: alarm.ActionsEnabled,
    AlarmActions: alarmActions,
    OKActions: alarm.OKActions,
    InsufficientDataActions: alarm.InsufficientDataActions,
    Namespace: alarm.Namespace,
    MetricName: alarm.MetricName,
    Dimensions: alarm.Dimensions,
    Statistic: alarm.Statistic,
    ExtendedStatistic: alarm.ExtendedStatistic,
    Period: alarm.Period,
    Unit: alarm.Unit,
    Metrics: alarm.Metrics,
    Threshold: alarm.Threshold,
    ThresholdMetricId: alarm.ThresholdMetricId,
    ComparisonOperator: alarm.ComparisonOperator,
    EvaluationPeriods: alarm.EvaluationPeriods,
    DatapointsToAlarm: alarm.DatapointsToAlarm,
    TreatMissingData: alarm.TreatMissingData,
    EvaluateLowSampleCountPercentile: alarm.EvaluateLowSampleCountPercentile,
    EvaluationWindow: alarm.EvaluationWindow,
    WarmUpConfiguration: alarm.WarmUpConfiguration,
    EvaluationCriteria: alarm.EvaluationCriteria,
    EvaluationInterval: alarm.EvaluationInterval,
  });
}

export function createScalingPoliciesService(clients: Ec2Context) {
  const getAutoScaling: () => AutoScalingClient = clients.autoScaling;
  const getCloudWatch: () => CloudWatchClient = clients.cloudWatch;
  const getElbv2: () => ElasticLoadBalancingV2Client = clients.elbv2;

  async function listMetricAlarms(): Promise<MetricAlarm[]> {
    const alarms: MetricAlarm[] = [];
    for await (const page of paginateDescribeAlarms({ client: getCloudWatch() }, {})) {
      alarms.push(...(page.MetricAlarms ?? []));
    }
    return alarms;
  }

  /** The emulator does not list an alarm on its policy, so the alarms' actions tell. */
  function alarmNamesOf(policyArn: string | undefined, alarms: readonly MetricAlarm[]): string[] {
    if (!policyArn) return [];
    return alarms.flatMap((alarm) =>
      alarm.AlarmName && alarm.AlarmActions?.includes(policyArn) ? [alarm.AlarmName] : [],
    );
  }

  async function findApplicationLoadBalancerLabel(targetGroupArn: string): Promise<string> {
    const response = await getElbv2().send(
      new DescribeTargetGroupsCommand({ TargetGroupArns: [targetGroupArn] }),
    );
    const targetGroup = response.TargetGroups?.[0];
    const label = (targetGroup?.LoadBalancerArns ?? [])
      .filter((arn) => toTargetGroupLoadBalancer(arn).type === APPLICATION_LOAD_BALANCER_TYPE)
      .map((arn) => albResourceLabel(arn, targetGroupArn))
      .find((candidate): candidate is string => candidate !== null);
    if (!label) {
      throw new AutoScalingRequestError(
        'ValidationError',
        `The target group ${targetGroup?.TargetGroupName ?? targetGroupArn} is not used by an Application Load Balancer.`,
      );
    }
    return label;
  }

  async function policySettings(
    input: ScalingPolicyInput,
  ): Promise<Partial<PutScalingPolicyCommandInput>> {
    switch (input.policyType) {
      case 'TargetTrackingScaling':
        return {
          EstimatedInstanceWarmup: input.instanceWarmup,
          TargetTrackingConfiguration: {
            PredefinedMetricSpecification: {
              PredefinedMetricType: input.metricType,
              ResourceLabel:
                input.metricType === ALB_REQUEST_COUNT_METRIC && input.targetGroupArn
                  ? await findApplicationLoadBalancerLabel(input.targetGroupArn)
                  : undefined,
            },
            TargetValue: input.targetValue,
            DisableScaleIn: input.disableScaleIn,
          },
        };
      case PREDICTIVE_SCALING:
        return {
          PredictiveScalingConfiguration: toPredictiveScalingConfiguration(
            input,
            input.metricType === ALB_REQUEST_COUNT_PAIR && input.targetGroupArn
              ? await findApplicationLoadBalancerLabel(input.targetGroupArn)
              : undefined,
          ),
        };
      case 'SimpleScaling':
        return {
          AdjustmentType: input.adjustmentType,
          ScalingAdjustment: input.scalingAdjustment,
          MinAdjustmentMagnitude: input.minAdjustmentMagnitude,
          Cooldown: input.cooldown,
        };
      case 'StepScaling':
        return {
          AdjustmentType: input.adjustmentType,
          MinAdjustmentMagnitude: input.minAdjustmentMagnitude,
          MetricAggregationType: input.metricAggregationType,
          EstimatedInstanceWarmup: input.instanceWarmup,
          StepAdjustments: input.steps.map((step) => ({
            MetricIntervalLowerBound: step.lowerBound,
            MetricIntervalUpperBound: step.upperBound,
            ScalingAdjustment: step.adjustment,
          })),
        };
    }
  }

  /** Makes the target, and no other alarm, run the policy. */
  async function linkAlarm(
    policyArn: string,
    target: MetricAlarm | undefined,
    alarms: readonly MetricAlarm[],
  ): Promise<void> {
    const linked = alarms.filter((alarm) => alarm.AlarmActions?.includes(policyArn));
    if (target && !linked.includes(target)) {
      await getCloudWatch().send(
        withAlarmActions(target, [...(target.AlarmActions ?? []), policyArn]),
      );
    }
    for (const alarm of linked) {
      if (alarm === target) continue;
      const others = (alarm.AlarmActions ?? []).filter((action) => action !== policyArn);
      await getCloudWatch().send(withAlarmActions(alarm, others));
    }
  }

  async function describePolicy(groupName: string, policyName: string): Promise<ScalingPolicy> {
    const response = await getAutoScaling().send(
      new DescribePoliciesCommand({ AutoScalingGroupName: groupName, PolicyNames: [policyName] }),
    );
    const policy = response.ScalingPolicies?.[0];
    if (!policy) {
      throw new AutoScalingRequestError(
        'ScalingPolicyNotFound',
        `The scaling policy ${policyName} does not exist.`,
      );
    }
    return policy;
  }

  async function putPolicy(groupName: string, input: ScalingPolicyInput, enabled?: boolean) {
    const alarmName = 'alarmName' in input ? input.alarmName : undefined;
    const alarms = isRunByLinkedAlarms(input.policyType) ? await listMetricAlarms() : [];
    const target = alarms.find((alarm) => alarm.AlarmName === alarmName);
    if (alarmName && !target) {
      throw new AutoScalingRequestError('AlarmNotFound', `The alarm ${alarmName} does not exist.`);
    }
    const response = await getAutoScaling().send(
      new PutScalingPolicyCommand({
        AutoScalingGroupName: groupName,
        PolicyName: input.policyName,
        PolicyType: input.policyType,
        Enabled: enabled,
        ...(await policySettings(input)),
      }),
    );
    if (response.PolicyARN) await linkAlarm(response.PolicyARN, target, alarms);
  }

  async function getScalingPolicy(
    groupName: string,
    policyName: string,
  ): Promise<ScalingPolicySummary> {
    const policy = await describePolicy(groupName, policyName);
    const alarmNames = isRunByLinkedAlarms(policy.PolicyType)
      ? alarmNamesOf(policy.PolicyARN, await listMetricAlarms())
      : [];
    return toScalingPolicySummary(policy, alarmNames);
  }

  /** PutScalingPolicy overwrites a policy of the same name, so creating checks first. */
  async function createScalingPolicy(
    groupName: string,
    input: ScalingPolicyInput,
  ): Promise<ScalingPolicySummary> {
    const existing = await getAutoScaling().send(
      new DescribePoliciesCommand({
        AutoScalingGroupName: groupName,
        PolicyNames: [input.policyName],
      }),
    );
    if ((existing.ScalingPolicies ?? []).length > 0) {
      throw new AutoScalingRequestError(
        'AlreadyExistsFault',
        `The group already has a scaling policy named ${input.policyName}.`,
      );
    }
    try {
      await putPolicy(groupName, input);
    } catch (error) {
      // The policy may exist without its alarm; a policy that was refused is not there to delete
      await deleteScalingPolicy(groupName, input.policyName).catch(() => undefined);
      throw error;
    }
    return getScalingPolicy(groupName, input.policyName);
  }

  async function updateScalingPolicy(
    groupName: string,
    input: ScalingPolicyInput,
  ): Promise<ScalingPolicySummary> {
    const current = await describePolicy(groupName, input.policyName);
    await putPolicy(groupName, input, current.Enabled);
    return getScalingPolicy(groupName, input.policyName);
  }

  /** Sends the policy back as it is with the other state: there is no call for the state alone. */
  async function setPolicyEnabled(
    groupName: string,
    policyName: string,
    enabled: boolean,
  ): Promise<void> {
    const policy = await describePolicy(groupName, policyName);
    await getAutoScaling().send(
      new PutScalingPolicyCommand({
        AutoScalingGroupName: groupName,
        PolicyName: policyName,
        PolicyType: policy.PolicyType,
        AdjustmentType: policy.AdjustmentType,
        MinAdjustmentMagnitude: policy.MinAdjustmentMagnitude,
        ScalingAdjustment: policy.ScalingAdjustment,
        Cooldown: policy.Cooldown,
        StepAdjustments: policy.StepAdjustments,
        MetricAggregationType: policy.MetricAggregationType,
        EstimatedInstanceWarmup: policy.EstimatedInstanceWarmup,
        TargetTrackingConfiguration: policy.TargetTrackingConfiguration,
        PredictiveScalingConfiguration: policy.PredictiveScalingConfiguration,
        Enabled: enabled,
      }),
    );
  }

  async function executePolicy(
    groupName: string,
    policyName: string,
    input: ExecutePolicyInput,
  ): Promise<void> {
    await getAutoScaling().send(
      new ExecutePolicyCommand({
        AutoScalingGroupName: groupName,
        PolicyName: policyName,
        MetricValue: input.metricValue,
        BreachThreshold: input.breachThreshold,
        HonorCooldown: input.honorCooldown,
      }),
    );
  }

  /** Also takes the policy off its alarms, which would keep an action that leads nowhere. */
  async function deleteScalingPolicy(groupName: string, policyName: string): Promise<void> {
    const policy = await describePolicy(groupName, policyName);
    await getAutoScaling().send(
      new DeletePolicyCommand({ AutoScalingGroupName: groupName, PolicyName: policyName }),
    );
    if (policy.PolicyARN && isRunByLinkedAlarms(policy.PolicyType)) {
      await linkAlarm(policy.PolicyARN, undefined, await listMetricAlarms());
    }
  }

  async function listScalingPolicies(groupName: string): Promise<ScalingPolicySummary[]> {
    const policies: ScalingPolicy[] = [];
    const pages = paginateDescribePolicies(
      { client: getAutoScaling() },
      { AutoScalingGroupName: groupName },
    );
    for await (const page of pages) policies.push(...(page.ScalingPolicies ?? []));
    const alarms = policies.some((policy) => isRunByLinkedAlarms(policy.PolicyType))
      ? await listMetricAlarms()
      : [];
    return policies.map((policy) =>
      toScalingPolicySummary(policy, alarmNamesOf(policy.PolicyARN, alarms)),
    );
  }

  async function listAlarmOptions(): Promise<ScalingAlarmOption[]> {
    return (await listMetricAlarms()).map(toAlarmOption);
  }

  return {
    listScalingPolicies,
    createScalingPolicy,
    updateScalingPolicy,
    setPolicyEnabled,
    executePolicy,
    deleteScalingPolicy,
    getForecast: (groupName: string, policyName: string) =>
      getPolicyForecast(getAutoScaling(), groupName, policyName),
    listAlarmOptions,
  };
}

export type ScalingPoliciesService = ReturnType<typeof createScalingPoliciesService>;
