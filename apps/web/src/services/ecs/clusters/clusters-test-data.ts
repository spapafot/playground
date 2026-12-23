import type {
  ClusterDetail,
  ClusterSummary,
  ServiceDetail,
  ServiceSummary,
  TaskDetail,
  TaskSummary,
} from './clusters-types';

const ACCOUNT_ARN = 'arn:aws:ecs:us-east-1:000000000000';
export const VPC_ID = 'vpc-0a1b2c3d';
export const SUBNET_IDS = ['subnet-0aaa1111', 'subnet-0bbb2222'];
export const DEFAULT_SECURITY_GROUP_ID = 'sg-0def0001';
const CREATED_AT = '2026-11-20T09:14:00.000Z';

export function clusterSummary(
  clusterName: string,
  overrides: Partial<ClusterSummary> = {},
): ClusterSummary {
  return {
    clusterName,
    clusterArn: `${ACCOUNT_ARN}:cluster/${clusterName}`,
    status: 'ACTIVE',
    activeServicesCount: 0,
    runningTasksCount: 0,
    pendingTasksCount: 0,
    registeredContainerInstancesCount: 0,
    containerInsights: 'disabled',
    capacityProviders: ['FARGATE', 'FARGATE_SPOT'],
    defaultCapacityProviderStrategy: [{ capacityProvider: 'FARGATE', weight: 1, base: 0 }],
    ...overrides,
  };
}

export function clusterDetail(
  clusterName: string,
  overrides: Partial<ClusterDetail> = {},
): ClusterDetail {
  return {
    ...clusterSummary(clusterName),
    drainingServicesCount: null,
    executeCommand: null,
    managedStorage: null,
    defaultNamespace: null,
    capacityProviderDetails: [
      { name: 'FARGATE', type: 'FARGATE', status: 'ACTIVE' },
      { name: 'FARGATE_SPOT', type: 'FARGATE', status: 'ACTIVE' },
    ],
    tags: {},
    ...overrides,
  };
}

export function serviceSummary(
  clusterName: string,
  serviceName: string,
  overrides: Partial<ServiceSummary> = {},
): ServiceSummary {
  return {
    serviceName,
    serviceArn: `${ACCOUNT_ARN}:service/${clusterName}/${serviceName}`,
    clusterName,
    status: 'ACTIVE',
    schedulingStrategy: 'REPLICA',
    desiredCount: 1,
    runningCount: 1,
    pendingCount: 0,
    launchType: null,
    capacityProviderStrategy: [{ capacityProvider: 'FARGATE', weight: 1, base: 0 }],
    taskDefinition: 'web:2',
    rolloutState: 'COMPLETED',
    createdAt: CREATED_AT,
    ...overrides,
  };
}

/** The answer of a service without auto scaling, which Update service reads. */
export const NO_AUTO_SCALING_ROUTE = { body: { autoScaling: null } };

export function serviceDetail(
  clusterName: string,
  serviceName: string,
  overrides: Partial<ServiceDetail> = {},
): ServiceDetail {
  return {
    ...serviceSummary(clusterName, serviceName),
    platformVersion: 'LATEST',
    platformFamily: 'Linux',
    deploymentConfiguration: {
      minimumHealthyPercent: 100,
      maximumPercent: 200,
      circuitBreaker: { enable: true, rollback: true },
      strategy: 'ROLLING',
    },
    networkConfiguration: {
      subnets: [SUBNET_IDS[0] ?? ''],
      securityGroups: [DEFAULT_SECURITY_GROUP_ID],
      assignPublicIp: true,
    },
    loadBalancers: [],
    healthCheckGracePeriodSeconds: null,
    serviceConnect: null,
    serviceDiscovery: null,
    deployments: [
      {
        id: 'ecs-svc/1111',
        status: 'PRIMARY',
        rolloutState: 'COMPLETED',
        rolloutStateReason: null,
        taskDefinition: 'web:2',
        desiredCount: 1,
        pendingCount: 0,
        runningCount: 1,
        failedTasks: 0,
        createdAt: CREATED_AT,
        updatedAt: CREATED_AT,
      },
    ],
    events: [
      {
        id: 'event-1',
        createdAt: CREATED_AT,
        message: `(service ${serviceName}) has reached a steady state.`,
      },
    ],
    createdBy: null,
    enableExecuteCommand: false,
    tags: {},
    ...overrides,
  };
}

export function taskSummary(
  clusterName: string,
  taskId: string,
  overrides: Partial<TaskSummary> = {},
): TaskSummary {
  return {
    taskArn: `${ACCOUNT_ARN}:task/${clusterName}/${taskId}`,
    taskId,
    clusterName,
    lastStatus: 'RUNNING',
    desiredStatus: 'RUNNING',
    taskDefinition: 'web:2',
    healthStatus: 'UNKNOWN',
    createdAt: CREATED_AT,
    startedAt: CREATED_AT,
    stoppedAt: null,
    startedBy: null,
    group: 'family:web',
    launchType: 'FARGATE',
    capacityProviderName: 'FARGATE',
    cpu: '256',
    memory: '512',
    ...overrides,
  };
}

export function taskDetail(
  clusterName: string,
  taskId: string,
  overrides: Partial<TaskDetail> = {},
): TaskDetail {
  return {
    ...taskSummary(clusterName, taskId),
    platformVersion: '1.4.0',
    platformFamily: 'Linux',
    cpuArchitecture: 'x86_64',
    availabilityZone: 'us-east-1a',
    stoppingAt: null,
    stopCode: null,
    stoppedReason: null,
    network: {
      subnetId: SUBNET_IDS[0] ?? null,
      networkInterfaceId: 'eni-0abc1234',
      privateIpv4Address: '172.31.0.10',
      macAddress: null,
      attachmentStatus: 'ATTACHED',
    },
    containers: [
      {
        name: 'web',
        image: 'public.ecr.aws/docker/library/nginx:latest',
        imageDigest: null,
        lastStatus: 'RUNNING',
        healthStatus: 'UNKNOWN',
        exitCode: null,
        reason: null,
        essential: true,
        logConfiguration: { logGroupName: '/ecs/web', streamPrefix: 'ecs/web/' },
        portMappings: [{ containerPort: 80, protocol: 'tcp', name: 'http', appProtocol: null }],
        mountPoints: [{ volumeName: 'data', containerPath: '/data', readOnly: true }],
      },
    ],
    volumes: [{ name: 'data', type: 'bind', resourceId: null, status: null }],
    tags: {},
    ...overrides,
  };
}

export function clusterApiUrl(clusterName: string, rest = ''): string {
  return `/api/ecs/clusters/${encodeURIComponent(clusterName)}${rest}`;
}

/** The EC2 network routes and the task definition routes the workload forms read. */
export function workloadPickerRoutes(): Record<string, { body: unknown }> {
  return {
    '/api/ec2/network/vpcs': {
      body: {
        vpcs: [
          {
            vpcId: VPC_ID,
            name: null,
            cidrBlock: '172.31.0.0/16',
            isDefault: true,
            state: 'available',
          },
        ],
      },
    },
    [`/api/ec2/network/subnets?vpcId=${VPC_ID}`]: {
      body: {
        subnets: SUBNET_IDS.map((subnetId, index) => ({
          subnetId,
          name: null,
          vpcId: VPC_ID,
          availabilityZone: `us-east-1${index === 0 ? 'a' : 'b'}`,
          availabilityZoneId: null,
          cidrBlock: `172.31.${index * 16}.0/20`,
          availableIpAddressCount: 4091,
          defaultForAz: true,
          mapPublicIpOnLaunch: true,
          state: 'available',
        })),
      },
    },
    [`/api/ec2/network/security-groups?vpcId=${VPC_ID}`]: {
      body: {
        securityGroups: [
          {
            groupId: DEFAULT_SECURITY_GROUP_ID,
            groupName: 'default',
            description: 'default VPC security group',
            vpcId: VPC_ID,
          },
        ],
      },
    },
    '/api/ecs/task-definitions?status=ACTIVE': {
      body: { families: [{ family: 'web', latestRevision: 2, status: 'ACTIVE' }] },
    },
    '/api/ecs/task-definitions/web': {
      body: {
        revisions: [
          {
            revision: 2,
            status: 'ACTIVE',
            taskDefinitionArn: `${ACCOUNT_ARN}:task-definition/web:2`,
            registeredAt: CREATED_AT,
          },
          {
            revision: 1,
            status: 'ACTIVE',
            taskDefinitionArn: `${ACCOUNT_ARN}:task-definition/web:1`,
            registeredAt: CREATED_AT,
          },
        ],
      },
    },
    '/api/ecs/task-definitions/web/2': {
      body: {
        taskDefinition: {
          family: 'web',
          revision: 2,
          networkMode: 'awsvpc',
          requiresCompatibilities: ['FARGATE'],
          cpu: '256',
          memory: '512',
          containerDefinitions: [
            {
              name: 'web',
              image: 'public.ecr.aws/docker/library/nginx:latest',
              portMappings: [{ name: 'http', containerPort: 80, protocol: 'tcp' }],
              logConfiguration: {
                logDriver: 'awslogs',
                options: { 'awslogs-group': '/ecs/web', 'awslogs-stream-prefix': 'ecs' },
              },
            },
          ],
        },
      },
    },
  };
}
