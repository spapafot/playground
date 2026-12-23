/** A family on the Task definitions list (GET /api/ecs/task-definitions). */
export interface TaskDefinitionFamily {
  family: string;
  /** The newest revision in any status, deleted ones included. */
  latestRevision: number;
  /** That revision's status: ACTIVE, INACTIVE or DELETE_IN_PROGRESS. */
  status: string;
  /** The newest ACTIVE revision, the one to deploy or copy; null when none is active. */
  latestActiveRevision: number | null;
}

export type FamilyStatusFilter = 'ACTIVE' | 'INACTIVE' | 'ALL';

export interface TaskDefinitionRevision {
  revision: number;
  status: string;
  taskDefinitionArn: string;
  registeredAt: string | null;
  deregisteredAt: string | null;
}

export interface KeyValuePair {
  name?: string;
  value?: string;
}

export interface SecretReference {
  name?: string;
  valueFrom?: string;
}

export interface PortMapping {
  containerPort?: number;
  hostPort?: number;
  protocol?: string;
  name?: string;
  appProtocol?: string;
}

export interface LogConfiguration {
  logDriver?: string;
  options?: Record<string, string>;
  secretOptions?: SecretReference[];
}

export interface HealthCheck {
  command?: string[];
  interval?: number;
  timeout?: number;
  startPeriod?: number;
  retries?: number;
}

export interface RestartPolicy {
  enabled?: boolean;
  ignoredExitCodes?: number[];
  restartAttemptPeriod?: number;
}

export interface ContainerDependency {
  containerName?: string;
  condition?: string;
}

export interface Ulimit {
  name?: string;
  softLimit?: number;
  hardLimit?: number;
}

export interface MountPoint {
  sourceVolume?: string;
  containerPath?: string;
  readOnly?: boolean;
}

export interface VolumeFrom {
  sourceContainer?: string;
  readOnly?: boolean;
}

export interface EnvironmentFile {
  value?: string;
  type?: string;
}

/**
 * The container members Playground reads and writes. A described container can hold more
 * (linuxParameters, systemControls ...); they travel along untouched.
 */
export interface ContainerDefinition {
  name?: string;
  image?: string;
  essential?: boolean;
  cpu?: number;
  memory?: number;
  memoryReservation?: number;
  portMappings?: PortMapping[];
  environment?: KeyValuePair[];
  secrets?: SecretReference[];
  environmentFiles?: EnvironmentFile[];
  readonlyRootFilesystem?: boolean;
  repositoryCredentials?: { credentialsParameter?: string };
  logConfiguration?: LogConfiguration;
  restartPolicy?: RestartPolicy;
  healthCheck?: HealthCheck;
  dependsOn?: ContainerDependency[];
  startTimeout?: number;
  stopTimeout?: number;
  entryPoint?: string[];
  command?: string[];
  workingDirectory?: string;
  ulimits?: Ulimit[];
  dockerLabels?: Record<string, string>;
  mountPoints?: MountPoint[];
  volumesFrom?: VolumeFrom[];
  [member: string]: unknown;
}

export interface Volume {
  name?: string;
  host?: { sourcePath?: string };
  configuredAtLaunch?: boolean;
  [member: string]: unknown;
}

export interface RuntimePlatform {
  operatingSystemFamily?: string;
  cpuArchitecture?: string;
}

/** A task definition as DescribeTaskDefinition returns it (dates as ISO strings). */
export interface TaskDefinition {
  taskDefinitionArn?: string;
  family?: string;
  revision?: number;
  status?: string;
  containerDefinitions?: ContainerDefinition[];
  requiresCompatibilities?: string[];
  compatibilities?: string[];
  networkMode?: string;
  cpu?: string;
  memory?: string;
  runtimePlatform?: RuntimePlatform;
  taskRoleArn?: string;
  executionRoleArn?: string;
  enableFaultInjection?: boolean;
  ephemeralStorage?: { sizeInGiB?: number };
  volumes?: Volume[];
  registeredAt?: string;
  registeredBy?: string;
  deregisteredAt?: string;
  deleteRequestedAt?: string;
  [member: string]: unknown;
}

export interface TaskDefinitionDetail {
  taskDefinition: TaskDefinition;
  tags: Record<string, string>;
}

/** The RegisterTaskDefinition request, as POST /api/ecs/task-definitions takes it. */
export interface RegisterTaskDefinitionInput {
  family: string;
  containerDefinitions: ContainerDefinition[];
  tags?: { key: string; value: string }[];
  [member: string]: unknown;
}

/** A cluster to deploy to, from the clusters area's GET /api/ecs/clusters. */
export interface ClusterOption {
  clusterName: string;
  status: string;
}

export interface RoleOption {
  roleName: string;
  arn: string;
}

export interface EcrRepositoryOption {
  name: string;
  /** The URI a task definition names the image by. */
  uri: string;
}
