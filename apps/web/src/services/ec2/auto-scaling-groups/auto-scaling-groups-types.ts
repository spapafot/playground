import type { MetricPoint } from '../../../components/MetricChart';

/** Mirrors of the DTOs of /api/ec2/auto-scaling-groups. */

export interface AutoScalingLaunchTemplateRef {
  launchTemplateId: string | null;
  launchTemplateName: string | null;
  /** As the group stores it: $Default, $Latest or a version number. */
  version: string | null;
}

export interface AutoScalingGroupInstance {
  instanceId: string;
  lifecycleState: string | null;
  healthStatus: string | null;
  availabilityZone: string | null;
  instanceType: string | null;
  launchTemplate: AutoScalingLaunchTemplateRef | null;
  protectedFromScaleIn: boolean;
  /** The EC2 state: the group keeps listing instances terminated outside it as InService. */
  ec2State: string | null;
}

export interface AutoScalingGroupTag {
  key: string;
  value: string;
  propagateAtLaunch: boolean;
}

/** What a mixed instances policy adds to its launch template. */
export interface MixedInstancesSummary {
  instanceTypes: string[];
  onDemandBaseCapacity: number | null;
  onDemandPercentageAboveBaseCapacity: number | null;
  spotAllocationStrategy: string | null;
}

export type DeletionProtection = 'none' | 'prevent-force-deletion' | 'prevent-all-deletion';

/** Percentages of the desired capacity that a group keeps to while it replaces instances. */
export interface InstanceMaintenancePolicy {
  minHealthyPercentage: number;
  maxHealthyPercentage: number;
}

export interface AutoScalingGroupSummary {
  name: string;
  arn: string | null;
  status: string | null;
  createdTime: string | null;
  /** Of the mixed instances policy when the group has one. */
  launchTemplate: AutoScalingLaunchTemplateRef | null;
  mixedInstancesPolicy: MixedInstancesSummary | null;
  launchConfigurationName: string | null;
  minSize: number;
  maxSize: number;
  desiredCapacity: number;
  availabilityZones: string[];
  subnetIds: string[];
  targetGroupArns: string[];
  loadBalancerNames: string[];
  healthCheckType: string | null;
  healthCheckGracePeriod: number | null;
  defaultCooldown: number | null;
  defaultInstanceWarmup: number | null;
  terminationPolicies: string[];
  suspendedProcesses: string[];
  maxInstanceLifetime: number | null;
  capacityRebalance: boolean;
  newInstancesProtectedFromScaleIn: boolean;
  deletionProtection: DeletionProtection;
  instanceMaintenancePolicy: InstanceMaintenancePolicy | null;
  /** The group metrics CloudWatch collects; empty when they are off. */
  enabledMetrics: string[];
  instances: AutoScalingGroupInstance[];
  tags: AutoScalingGroupTag[];
}

export interface ScalingActivitySummary {
  activityId: string;
  statusCode: string | null;
  statusMessage: string | null;
  description: string | null;
  cause: string | null;
  progress: number | null;
  startTime: string | null;
  endTime: string | null;
}

export interface TargetTrackingSummary {
  metricType: string | null;
  resourceLabel: string | null;
  targetValue: number | null;
  disableScaleIn: boolean;
  customizedMetric: boolean;
}

export interface PredictiveScalingSummary {
  /** The predefined metric pair; null for other metrics, which Playground cannot create. */
  metricType: string | null;
  resourceLabel: string | null;
  targetValue: number | null;
  scalesFromForecast: boolean;
  schedulingBufferSeconds: number | null;
  /**
   * How far, in percent of the forecast capacity, the maximum may rise above the forecast; null
   * keeps the maximum of the group.
   */
  maxCapacityBuffer: number | null;
}

/** The hours without a value are left out. */
export interface PolicyForecast {
  startTime: string;
  endTime: string;
  load: MetricPoint[];
  capacity: MetricPoint[];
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
  alarmNames: string[];
}

export interface LaunchTemplateOption {
  launchTemplateId: string;
  launchTemplateName: string | null;
  defaultVersionNumber: number | null;
  latestVersionNumber: number | null;
  createTime: string | null;
}

export interface LaunchTemplateVersionSummary {
  launchTemplateId: string | null;
  launchTemplateName: string | null;
  versionNumber: number;
  versionDescription: string | null;
  defaultVersion: boolean;
  createTime: string | null;
  imageId: string | null;
  instanceType: string | null;
  keyName: string | null;
  securityGroupIds: string[];
  securityGroupNames: string[];
  requestSpotInstances: boolean;
}

export interface TargetGroupLoadBalancer {
  loadBalancerArn: string;
  loadBalancerName: string | null;
  /** application, network or gateway */
  type: string | null;
}

export interface TargetGroupOption {
  targetGroupArn: string;
  targetGroupName: string | null;
  protocol: string | null;
  port: number | null;
  targetType: string | null;
  vpcId: string | null;
  loadBalancers: TargetGroupLoadBalancer[];
}

export type TargetTrackingMetricType =
  | 'ASGAverageCPUUtilization'
  | 'ASGAverageNetworkIn'
  | 'ASGAverageNetworkOut'
  | 'ALBRequestCountPerTarget';

export interface TargetTrackingPolicyInput {
  policyType: 'TargetTrackingScaling';
  policyName: string;
  metricType: TargetTrackingMetricType;
  targetValue: number;
  instanceWarmup?: number;
  disableScaleIn: boolean;
  targetGroupArn?: string;
}

export type AdjustmentType = 'ChangeInCapacity' | 'ExactCapacity' | 'PercentChangeInCapacity';
export type MetricAggregationType = 'Average' | 'Minimum' | 'Maximum';

interface AlarmPolicyInput {
  policyName: string;
  alarmName?: string;
  adjustmentType: AdjustmentType;
  minAdjustmentMagnitude?: number;
}

export interface SimplePolicyInput extends AlarmPolicyInput {
  policyType: 'SimpleScaling';
  scalingAdjustment: number;
  cooldown?: number;
}

export interface StepPolicyInput extends AlarmPolicyInput {
  policyType: 'StepScaling';
  metricAggregationType: MetricAggregationType;
  steps: Array<{ lowerBound?: number; upperBound?: number; adjustment: number }>;
  instanceWarmup?: number;
}

export type PredictiveMetricType =
  'ASGCPUUtilization' | 'ASGNetworkIn' | 'ASGNetworkOut' | 'ALBRequestCount';

export interface PredictivePolicyInput {
  policyType: 'PredictiveScaling';
  policyName: string;
  metricType: PredictiveMetricType;
  targetValue: number;
  scalesFromForecast: boolean;
  schedulingBufferSeconds?: number;
  maxCapacityBuffer?: number;
  targetGroupArn?: string;
}

export type ScalingPolicyInput =
  TargetTrackingPolicyInput | SimplePolicyInput | StepPolicyInput | PredictivePolicyInput;

interface AlarmPolicyChanges {
  /** The alarm that runs the policy from now on, in place of the replaced one. */
  alarmName?: string;
  replacedAlarmName?: string;
  adjustmentType?: AdjustmentType;
  minAdjustmentMagnitude?: number | null;
}

export interface TargetTrackingPolicyChanges {
  policyType: 'TargetTrackingScaling';
  metricType?: TargetTrackingMetricType;
  targetGroupArn?: string;
  targetValue?: number;
  disableScaleIn?: boolean;
  instanceWarmup?: number | null;
}

export interface SimplePolicyChanges extends AlarmPolicyChanges {
  policyType: 'SimpleScaling';
  scalingAdjustment?: number;
  cooldown?: number | null;
}

export interface StepPolicyChanges extends AlarmPolicyChanges {
  policyType: 'StepScaling';
  steps?: StepPolicyInput['steps'];
  instanceWarmup?: number | null;
}

export interface PredictivePolicyChanges {
  policyType: 'PredictiveScaling';
  metricType?: PredictiveMetricType;
  targetGroupArn?: string;
  targetValue?: number;
  scalesFromForecast?: boolean;
  schedulingBufferSeconds?: number | null;
  maxCapacityBuffer?: number | null;
}

/** What the user changed since the form loaded; null takes a value away. */
export type ScalingPolicyChanges =
  TargetTrackingPolicyChanges | SimplePolicyChanges | StepPolicyChanges | PredictivePolicyChanges;

/** Both are needed for a step scaling policy: they pick the step. */
export interface ExecutePolicyInput {
  metricValue?: number;
  breachThreshold?: number;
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

export interface ScheduledActionSummary {
  name: string;
  minSize: number | null;
  maxSize: number | null;
  desiredCapacity: number | null;
  /** A cron expression; null for an action that runs once. */
  recurrence: string | null;
  timeZone: string | null;
  startTime: string | null;
  endTime: string | null;
}

export interface ScheduledActionInput {
  name: string;
  minSize?: number;
  maxSize?: number;
  desiredCapacity?: number;
  recurrence?: string;
  timeZone?: string;
  startTime?: string;
  endTime?: string;
}

type ScheduledActionSettings = Omit<ScheduledActionInput, 'name'>;

/** What the user changed since the form loaded; null clears a setting. */
export type ScheduledActionChanges = {
  [Setting in keyof ScheduledActionSettings]?: ScheduledActionSettings[Setting] | null;
};

/** What the user changed, compared with the group that the form loaded; the rest stays. */
export interface GroupSettingsInput {
  launchTemplate?: { launchTemplateId: string; version: string };
  addedSubnetIds?: string[];
  removedSubnetIds?: string[];
  addedTargetGroupArns?: string[];
  removedTargetGroupArns?: string[];
  healthCheckType?: 'EC2' | 'ELB';
  healthCheckGracePeriod?: number;
  defaultCooldown?: number;
  /** null turns the default warmup off. */
  defaultInstanceWarmup?: number | null;
  maxInstanceLifetime?: number | null;
  terminationPolicies?: string[];
  newInstancesProtectedFromScaleIn?: boolean;
  capacityRebalance?: boolean;
  deletionProtection?: DeletionProtection;
  /** null removes the policy. The save is refused when the loaded one is no longer current. */
  instanceMaintenancePolicy?: {
    policy: InstanceMaintenancePolicy | null;
    loaded: InstanceMaintenancePolicy | null;
  };
}

export interface SuspendedProcessChanges {
  suspended: string[];
  resumed: string[];
}

export interface GroupNotification {
  topicArn: string;
  /** autoscaling:EC2_INSTANCE_LAUNCH and the like. */
  types: string[];
}

export interface NotificationChanges {
  topicArn: string;
  addedTypes: string[];
  removedTypes: string[];
}

export interface NotificationTopicOption {
  topicArn: string;
  name: string;
}

export interface LeavingInstancesInput {
  instanceIds: string[];
  /** false: the group launches a replacement for each instance. */
  decrementDesiredCapacity: boolean;
}

export interface InstanceRefreshSummary {
  instanceRefreshId: string;
  status: string | null;
  statusReason: string | null;
  startTime: string | null;
  endTime: string | null;
  percentageComplete: number | null;
  instancesToUpdate: number | null;
  minHealthyPercentage: number | null;
  maxHealthyPercentage: number | null;
  instanceWarmup: number | null;
  skipMatching: boolean;
  autoRollback: boolean;
  /** The version the refresh was started with; null for the one of the group. */
  launchTemplateVersion: string | null;
}

export interface StartInstanceRefreshInput {
  minHealthyPercentage: number;
  maxHealthyPercentage: number;
  instanceWarmup?: number;
  skipMatching: boolean;
  autoRollback: boolean;
  launchTemplate?: { launchTemplateId: string; version: string };
}

export type LifecycleTransition =
  'autoscaling:EC2_INSTANCE_LAUNCHING' | 'autoscaling:EC2_INSTANCE_TERMINATING';
export type LifecycleResult = 'CONTINUE' | 'ABANDON';

export interface LifecycleHookSummary {
  name: string;
  transition: string | null;
  heartbeatTimeout: number | null;
  defaultResult: string | null;
  notificationMetadata: string | null;
}

export interface LifecycleHookInput {
  name: string;
  transition: LifecycleTransition;
  heartbeatTimeout: number;
  defaultResult: LifecycleResult;
  notificationMetadata?: string;
}

/** What the user changed since the form loaded. */
export type LifecycleHookChanges = Partial<Omit<LifecycleHookInput, 'name'>>;

export type WarmPoolState = 'Stopped' | 'Running' | 'Hibernated';

export interface WarmPoolInstance {
  instanceId: string;
  lifecycleState: string | null;
  availabilityZone: string | null;
  instanceType: string | null;
}

export interface WarmPoolSummary {
  minSize: number;
  /** null: the maximum size of the group. */
  maxPreparedCapacity: number | null;
  poolState: string | null;
  reuseOnScaleIn: boolean;
  /** PendingDelete while the pool goes away. */
  status: string | null;
  instances: WarmPoolInstance[];
}

export interface WarmPoolInput {
  minSize: number;
  maxPreparedCapacity?: number;
  poolState: WarmPoolState;
  reuseOnScaleIn: boolean;
}

/** What the user changed since the form loaded. */
export interface WarmPoolChanges extends Partial<Omit<WarmPoolInput, 'maxPreparedCapacity'>> {
  /** null: the maximum size of the group. */
  maxPreparedCapacity?: number | null;
}

export interface GroupSizeInput {
  minSize: number;
  maxSize: number;
  desiredCapacity: number;
}

/** What the user changed: a scaling policy can change the desired capacity at any time. */
export type GroupSizeChanges = Partial<GroupSizeInput>;

export interface CreateAutoScalingGroupInput extends GroupSizeInput {
  name: string;
  launchTemplateId: string;
  launchTemplateVersion: string;
  subnetIds: string[];
  targetGroupArns: string[];
  healthCheckType: 'EC2' | 'ELB';
  healthCheckGracePeriod: number;
  tags: AutoScalingGroupTag[];
  instanceMaintenancePolicy?: InstanceMaintenancePolicy;
  scalingPolicy?: TargetTrackingPolicyInput;
  notifications?: GroupNotification[];
}
