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

export interface AutoScalingGroupSummary {
  name: string;
  arn: string | null;
  status: string | null;
  createdTime: string | null;
  launchTemplate: AutoScalingLaunchTemplateRef | null;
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

export interface ScalingPolicySummary {
  policyName: string;
  policyArn: string | null;
  policyType: string | null;
  enabled: boolean;
  estimatedInstanceWarmup: number | null;
  targetTracking: TargetTrackingSummary | null;
  adjustmentType: string | null;
  scalingAdjustment: number | null;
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

export interface GroupSizeInput {
  minSize: number;
  maxSize: number;
  desiredCapacity: number;
}

export interface CreateAutoScalingGroupInput extends GroupSizeInput {
  name: string;
  launchTemplateId: string;
  launchTemplateVersion: string;
  subnetIds: string[];
  targetGroupArns: string[];
  healthCheckType: 'EC2' | 'ELB';
  healthCheckGracePeriod: number;
  tags: AutoScalingGroupTag[];
  scalingPolicy?: TargetTrackingPolicyInput;
}
