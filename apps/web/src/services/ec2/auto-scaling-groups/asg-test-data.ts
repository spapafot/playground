import type { SubnetSummary, VpcSummary } from '../shared/ec2-shared-types';
import type {
  AutoScalingGroupInstance,
  AutoScalingGroupSummary,
  InstanceRefreshSummary,
  LaunchTemplateOption,
  LaunchTemplateVersionSummary,
  LifecycleHookSummary,
  ScalingAlarmOption,
  ScalingPolicySummary,
  ScheduledActionSummary,
  TargetGroupOption,
  WarmPoolSummary,
} from './auto-scaling-groups-types';

export const GROUP_NAME = 'lc-ec2-asg-web';
export const TEMPLATE_ID = 'lt-0000000000000012d';
export const TEMPLATE_NAME = 'web-template';
export const INSTANCE_ID = 'i-0000000000000000e';
export const OTHER_INSTANCE_ID = 'i-0000000000000000f';
export const VPC_ID = 'vpc-00000000000000001';
export const SUBNET_A = 'subnet-00000000000000007';
export const SUBNET_B = 'subnet-00000000000000009';
export const TARGET_GROUP_ARN =
  'arn:aws:elasticloadbalancing:us-east-1:000000000000:targetgroup/web-tg/9a08756c34866993';
export const LOAD_BALANCER_ARN =
  'arn:aws:elasticloadbalancing:us-east-1:000000000000:loadbalancer/app/web-alb/4052b9b020d88046';
export const TOPIC_ARN = 'arn:aws:sns:us-east-1:000000000000:ops';
export const CREATED = '2026-11-15T09:26:23.389Z';

export const GROUPS_PATH = '/api/ec2/auto-scaling-groups';
export const groupApiPath = (name = GROUP_NAME) => `${GROUPS_PATH}/${encodeURIComponent(name)}`;
export const LAUNCH_TEMPLATES_PATH = `${GROUPS_PATH}/options/launch-templates`;
export const VERSIONS_PATH = `${LAUNCH_TEMPLATES_PATH}/${TEMPLATE_ID}/versions`;
export const ALARMS_PATH = `${GROUPS_PATH}/options/alarms`;
export const TOPICS_PATH = `${GROUPS_PATH}/options/topics`;
export const TARGET_GROUPS_PATH = `${GROUPS_PATH}/options/target-groups`;

export function groupInstance(
  overrides: Partial<AutoScalingGroupInstance> = {},
): AutoScalingGroupInstance {
  return {
    instanceId: INSTANCE_ID,
    lifecycleState: 'InService',
    healthStatus: 'Healthy',
    availabilityZone: 'us-east-1a',
    instanceType: 't3.micro',
    launchTemplate: {
      launchTemplateId: TEMPLATE_ID,
      launchTemplateName: TEMPLATE_NAME,
      version: '$Default',
    },
    protectedFromScaleIn: false,
    ec2State: 'running',
    ...overrides,
  };
}

export function group(overrides: Partial<AutoScalingGroupSummary> = {}): AutoScalingGroupSummary {
  return {
    name: GROUP_NAME,
    arn: `arn:aws:autoscaling:us-east-1:000000000000:autoScalingGroup:1:autoScalingGroupName/${GROUP_NAME}`,
    status: null,
    createdTime: CREATED,
    launchTemplate: {
      launchTemplateId: TEMPLATE_ID,
      launchTemplateName: TEMPLATE_NAME,
      version: '$Default',
    },
    mixedInstancesPolicy: null,
    launchConfigurationName: null,
    minSize: 1,
    maxSize: 2,
    desiredCapacity: 1,
    availabilityZones: ['us-east-1a', 'us-east-1b'],
    subnetIds: [SUBNET_A, SUBNET_B],
    targetGroupArns: [TARGET_GROUP_ARN],
    loadBalancerNames: [],
    healthCheckType: 'ELB',
    healthCheckGracePeriod: 300,
    defaultCooldown: 300,
    defaultInstanceWarmup: null,
    terminationPolicies: ['Default'],
    suspendedProcesses: [],
    maxInstanceLifetime: null,
    capacityRebalance: false,
    newInstancesProtectedFromScaleIn: false,
    deletionProtection: 'none',
    instanceMaintenancePolicy: null,
    enabledMetrics: [],
    instances: [groupInstance()],
    tags: [{ key: 'Name', value: 'web', propagateAtLaunch: true }],
    ...overrides,
  };
}

export function launchTemplate(
  overrides: Partial<LaunchTemplateOption> = {},
): LaunchTemplateOption {
  return {
    launchTemplateId: TEMPLATE_ID,
    launchTemplateName: TEMPLATE_NAME,
    defaultVersionNumber: 1,
    latestVersionNumber: 2,
    createTime: CREATED,
    ...overrides,
  };
}

export function templateVersion(
  overrides: Partial<LaunchTemplateVersionSummary> = {},
): LaunchTemplateVersionSummary {
  return {
    launchTemplateId: TEMPLATE_ID,
    launchTemplateName: TEMPLATE_NAME,
    versionNumber: 1,
    versionDescription: 'first version',
    defaultVersion: true,
    createTime: CREATED,
    imageId: 'ami-0000000000000004c',
    instanceType: 't3.micro',
    keyName: 'web-key',
    securityGroupIds: ['sg-0000000000000000d'],
    securityGroupNames: [],
    requestSpotInstances: false,
    ...overrides,
  };
}

export function targetGroup(overrides: Partial<TargetGroupOption> = {}): TargetGroupOption {
  return {
    targetGroupArn: TARGET_GROUP_ARN,
    targetGroupName: 'web-tg',
    protocol: 'HTTP',
    port: 80,
    targetType: 'instance',
    vpcId: VPC_ID,
    loadBalancers: [
      { loadBalancerArn: LOAD_BALANCER_ARN, loadBalancerName: 'web-alb', type: 'application' },
    ],
    ...overrides,
  };
}

export function policy(overrides: Partial<ScalingPolicySummary> = {}): ScalingPolicySummary {
  return {
    policyName: 'Target Tracking Policy',
    policyArn: 'arn:aws:autoscaling:us-east-1:000000000000:scalingPolicy:1',
    policyType: 'TargetTrackingScaling',
    enabled: true,
    estimatedInstanceWarmup: 300,
    targetTracking: {
      metricType: 'ASGAverageCPUUtilization',
      resourceLabel: null,
      targetValue: 50,
      disableScaleIn: false,
      customizedMetric: false,
    },
    predictive: null,
    adjustmentType: null,
    scalingAdjustment: null,
    minAdjustmentMagnitude: null,
    metricAggregationType: null,
    steps: [],
    cooldown: null,
    alarmNames: ['TargetTracking-high', 'TargetTracking-low'],
    ...overrides,
  };
}

export function scalingAlarm(overrides: Partial<ScalingAlarmOption> = {}): ScalingAlarmOption {
  return {
    alarmName: 'cpu-high',
    state: 'OK',
    namespace: 'AWS/EC2',
    metricName: 'CPUUtilization',
    comparisonOperator: 'GreaterThanThreshold',
    threshold: 70,
    ...overrides,
  };
}

export function scheduledAction(
  overrides: Partial<ScheduledActionSummary> = {},
): ScheduledActionSummary {
  return {
    name: 'office-hours',
    minSize: 1,
    maxSize: 3,
    desiredCapacity: null,
    recurrence: '0 9 * * 1-5',
    timeZone: 'Europe/Athens',
    startTime: '2026-12-24T07:00:00.000Z',
    endTime: null,
    ...overrides,
  };
}

export function lifecycleHook(overrides: Partial<LifecycleHookSummary> = {}): LifecycleHookSummary {
  return {
    name: 'prepare',
    transition: 'autoscaling:EC2_INSTANCE_LAUNCHING',
    heartbeatTimeout: 300,
    defaultResult: 'CONTINUE',
    notificationMetadata: 'install the agent',
    ...overrides,
  };
}

export function warmPool(overrides: Partial<WarmPoolSummary> = {}): WarmPoolSummary {
  return {
    minSize: 1,
    maxPreparedCapacity: null,
    poolState: 'Stopped',
    reuseOnScaleIn: false,
    status: null,
    instances: [
      {
        instanceId: OTHER_INSTANCE_ID,
        lifecycleState: 'Warmed:Stopped',
        availabilityZone: 'us-east-1b',
        instanceType: 't3.micro',
      },
    ],
    ...overrides,
  };
}

export function instanceRefresh(
  overrides: Partial<InstanceRefreshSummary> = {},
): InstanceRefreshSummary {
  return {
    instanceRefreshId: 'r-1',
    status: 'Successful',
    statusReason: null,
    startTime: CREATED,
    endTime: CREATED,
    percentageComplete: 100,
    instancesToUpdate: 0,
    minHealthyPercentage: 90,
    maxHealthyPercentage: 100,
    instanceWarmup: null,
    skipMatching: false,
    autoRollback: false,
    launchTemplateVersion: null,
    ...overrides,
  };
}

export const vpc: VpcSummary = {
  vpcId: VPC_ID,
  name: null,
  cidrBlock: '172.31.0.0/16',
  isDefault: true,
  state: 'available',
};

export function subnet(subnetId: string, availabilityZone: string): SubnetSummary {
  return {
    subnetId,
    name: null,
    vpcId: VPC_ID,
    availabilityZone,
    availabilityZoneId: null,
    cidrBlock: availabilityZone === 'us-east-1a' ? '172.31.0.0/20' : '172.31.16.0/20',
    availableIpAddressCount: 4091,
    defaultForAz: true,
    mapPublicIpOnLaunch: true,
    state: 'available',
  };
}
