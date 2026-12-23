import type { AutoScalingInput } from '../auto-scaling/auto-scaling-model';
import type { LoadBalancingInput } from '../load-balancing/load-balancing-model';
import type { ServiceConnectInput } from '../service-connect/service-connect-model';
import type { ServiceDiscoveryInput } from '../service-discovery/service-discovery-model';

/** The API's shapes for clusters, services and tasks (apps/api/src/services/ecs). */

export type TagMap = Record<string, string>;
export type ContainerInsights = 'enhanced' | 'enabled' | 'disabled';
export type ExecuteCommandLogging = 'DEFAULT' | 'OVERRIDE' | 'NONE';

export interface CapacityProviderStrategyItem {
  capacityProvider: string;
  weight: number;
  base: number;
}

export interface ExecuteCommandSettings {
  kmsKeyId: string | null;
  logging: ExecuteCommandLogging;
  cloudWatchLogGroupName: string | null;
  s3BucketName: string | null;
  s3KeyPrefix: string | null;
}

export interface ManagedStorageSettings {
  kmsKeyId: string | null;
  fargateEphemeralStorageKmsKeyId: string | null;
}

export interface ClusterSummary {
  clusterName: string;
  clusterArn: string;
  status: string;
  activeServicesCount: number;
  runningTasksCount: number;
  pendingTasksCount: number;
  registeredContainerInstancesCount: number;
  containerInsights: string | null;
  capacityProviders: string[];
  defaultCapacityProviderStrategy: CapacityProviderStrategyItem[];
}

export interface CapacityProviderSummary {
  name: string;
  type: string | null;
  status: string | null;
}

export interface ClusterDetail extends ClusterSummary {
  drainingServicesCount: number | null;
  executeCommand: ExecuteCommandSettings | null;
  managedStorage: ManagedStorageSettings | null;
  /** The Cloud Map namespace that services use for Service Connect unless they name another. */
  defaultNamespace: string | null;
  capacityProviderDetails: CapacityProviderSummary[];
  tags: TagMap;
}

export interface ClusterSettingsInput {
  containerInsights: ContainerInsights;
  executeCommand: ExecuteCommandSettings | null;
  managedStorage: ManagedStorageSettings | null;
  /** null takes the default namespace away. */
  defaultNamespace: string | null;
}

export interface CreateClusterInput extends ClusterSettingsInput {
  clusterName: string;
  tags: TagMap;
}

export interface NetworkSettings {
  subnets: string[];
  securityGroups: string[];
  assignPublicIp: boolean;
}

/** Either a launch type or a capacity provider strategy. */
export interface ComputeInput {
  launchType?: 'FARGATE';
  capacityProviderStrategy?: CapacityProviderStrategyItem[];
  platformVersion?: string;
}

export interface ServiceSummary {
  serviceName: string;
  serviceArn: string;
  clusterName: string;
  status: string;
  schedulingStrategy: string | null;
  desiredCount: number;
  runningCount: number;
  pendingCount: number;
  launchType: string | null;
  capacityProviderStrategy: CapacityProviderStrategyItem[];
  /** "family:revision" */
  taskDefinition: string | null;
  rolloutState: string | null;
  createdAt: string | null;
}

export interface ServiceDeployment {
  id: string;
  status: string;
  rolloutState: string | null;
  rolloutStateReason: string | null;
  taskDefinition: string | null;
  desiredCount: number;
  pendingCount: number;
  runningCount: number;
  failedTasks: number;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface ServiceEvent {
  id: string;
  createdAt: string | null;
  message: string;
}

export interface DeploymentSettings {
  minimumHealthyPercent: number | null;
  maximumPercent: number | null;
  circuitBreaker: { enable: boolean; rollback: boolean };
  strategy: string | null;
}

/** A target group the service registers its tasks in. */
export interface ServiceLoadBalancer {
  targetGroupArn: string;
  targetGroupName: string;
  containerName: string;
  containerPort: number | null;
}

export interface ServiceConnectEndpoint {
  portName: string;
  discoveryName: string | null;
  dnsName: string | null;
  /** null for an endpoint without a client alias. */
  port: number | null;
  /** The endpoint has settings that the form has no field for, such as timeouts. */
  hasOtherSettings: boolean;
}

export interface ServiceConnectSettings {
  /** A name or an ARN, as it was set; null when the service uses the cluster's default. */
  namespace: string | null;
  /** Empty for a client-only service. */
  endpoints: ServiceConnectEndpoint[];
}

/** The Cloud Map service that the tasks register in. */
export interface ServiceDiscoverySettings {
  serviceId: string;
  /** Set for SRV records, which name a port. */
  containerName: string | null;
  containerPort: number | null;
}

export interface ServiceDetail extends ServiceSummary {
  platformVersion: string | null;
  platformFamily: string | null;
  deploymentConfiguration: DeploymentSettings;
  networkConfiguration: NetworkSettings | null;
  loadBalancers: ServiceLoadBalancer[];
  healthCheckGracePeriodSeconds: number | null;
  /** null while Service Connect is turned off. */
  serviceConnect: ServiceConnectSettings | null;
  /** null while the tasks register nowhere. */
  serviceDiscovery: ServiceDiscoverySettings | null;
  deployments: ServiceDeployment[];
  events: ServiceEvent[];
  createdBy: string | null;
  enableExecuteCommand: boolean;
  tags: TagMap;
}

export interface DeploymentInput {
  minimumHealthyPercent: number;
  maximumPercent: number;
  circuitBreaker: { enable: boolean; rollback: boolean };
}

export interface CreateServiceInput extends ComputeInput {
  serviceName: string;
  taskDefinition: string;
  desiredCount: number;
  deployment: DeploymentInput;
  network?: NetworkSettings;
  loadBalancing?: LoadBalancingInput;
  serviceConnect?: ServiceConnectInput;
  serviceDiscovery?: ServiceDiscoveryInput;
  autoScaling?: AutoScalingInput;
  tags: TagMap;
}

export interface UpdateServiceInput {
  desiredCount?: number;
  taskDefinition?: string;
  forceNewDeployment?: boolean;
  deployment?: DeploymentInput;
  network?: NetworkSettings;
  /** null turns load balancing off; left out, the load balancers stay. */
  loadBalancing?: LoadBalancingInput | null;
  /** null turns Service Connect off; left out, it stays as it is. */
  serviceConnect?: ServiceConnectInput | null;
  /** null takes the service out of its registry; left out, it stays as it is. */
  serviceDiscovery?: ServiceDiscoveryInput | null;
  /** For a service that keeps its load balancers. */
  healthCheckGracePeriodSeconds?: number;
}

export type DesiredStatusFilter = 'RUNNING' | 'STOPPED' | 'ANY';

export interface TaskSummary {
  taskArn: string;
  taskId: string;
  clusterName: string;
  lastStatus: string;
  desiredStatus: string;
  taskDefinition: string | null;
  healthStatus: string | null;
  createdAt: string | null;
  startedAt: string | null;
  stoppedAt: string | null;
  startedBy: string | null;
  group: string | null;
  launchType: string | null;
  capacityProviderName: string | null;
  cpu: string | null;
  memory: string | null;
}

/** Where a container's awslogs driver writes: the stream is the prefix and the task ID. */
export interface ContainerLogConfiguration {
  logGroupName: string;
  streamPrefix: string;
}

export interface ContainerPortMapping {
  containerPort: number | null;
  protocol: string;
  name: string | null;
  appProtocol: string | null;
}

export interface ContainerMountPoint {
  volumeName: string;
  containerPath: string;
  readOnly: boolean;
}

export interface TaskVolume {
  name: string;
  type: 'bind' | 'efs' | 'ebs';
  /** The EBS volume or the EFS file system; null for a bind mount. */
  resourceId: string | null;
  status: string | null;
}

export interface TaskContainer {
  name: string;
  image: string | null;
  imageDigest: string | null;
  lastStatus: string | null;
  healthStatus: string | null;
  exitCode: number | null;
  reason: string | null;
  essential: boolean | null;
  logConfiguration: ContainerLogConfiguration | null;
  portMappings: ContainerPortMapping[];
  mountPoints: ContainerMountPoint[];
}

export interface TaskNetwork {
  subnetId: string | null;
  networkInterfaceId: string | null;
  privateIpv4Address: string | null;
  macAddress: string | null;
  attachmentStatus: string | null;
}

export interface TaskDetail extends TaskSummary {
  platformVersion: string | null;
  platformFamily: string | null;
  cpuArchitecture: string | null;
  availabilityZone: string | null;
  stoppingAt: string | null;
  stopCode: string | null;
  stoppedReason: string | null;
  network: TaskNetwork | null;
  containers: TaskContainer[];
  volumes: TaskVolume[];
  tags: TagMap;
}

export interface ContainerOverrideInput {
  name: string;
  command?: string[];
  environment?: { name: string; value: string }[];
}

/** The EBS volume each task gets for the volume its task definition configures at deployment. */
export interface LaunchVolumeInput {
  name: string;
  sizeInGiB: number;
  fileSystemType: 'xfs' | 'ext4' | 'ext3';
  deleteOnTermination: boolean;
  /** Left out for ecsInfrastructureRole. */
  infrastructureRoleArn?: string;
}

export interface RunTaskInput extends ComputeInput {
  taskDefinition: string;
  count: number;
  group?: string;
  network?: NetworkSettings;
  containerOverrides?: ContainerOverrideInput[];
  volume?: LaunchVolumeInput;
  tags: TagMap;
}

export interface RunTaskResult {
  tasks: TaskSummary[];
  failures: { arn: string | null; reason: string; detail: string | null }[];
}

export interface StopTasksResult {
  stoppedTaskIds: string[];
  failures: { taskId: string; message: string }[];
}

/** The task definition routes of the task definitions area, as the pickers read them. */
export interface TaskDefinitionFamily {
  family: string;
  latestRevision: number;
  status: string;
}

export interface TaskDefinitionRevision {
  revision: number;
  status: string;
  taskDefinitionArn: string;
  registeredAt: string | null;
}

/** The parts of the ECS TaskDefinition object the forms use. */
export interface TaskDefinitionDetail {
  family: string;
  revision: number;
  networkMode?: string;
  requiresCompatibilities?: string[];
  cpu?: string;
  memory?: string;
  containerDefinitions?: TaskDefinitionContainer[];
  volumes?: { name?: string; configuredAtLaunch?: boolean }[];
}

export interface TaskDefinitionContainer {
  name?: string;
  image?: string;
  command?: string[];
  portMappings?: {
    containerPort?: number;
    protocol?: string;
    name?: string;
    appProtocol?: string;
  }[];
  logConfiguration?: { logDriver?: string; options?: Record<string, string> };
}

/** A customer managed KMS key, as the KMS area lists it. */
export interface KmsKeyOption {
  keyId: string;
  arn: string;
  aliases: string[];
  keyState: string;
}
