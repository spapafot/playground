import {
  DescribeTasksCommand,
  ListTasksCommand,
  RunTaskCommand,
  StopTaskCommand,
  type Attachment,
  type Container,
  type DesiredStatus,
  type Task,
  type TaskOverride,
  type TaskVolumeConfiguration,
} from '@aws-sdk/client-ecs';
import { withRollback, type OnFailure } from '../../shared/with-rollback.js';
import {
  describeTaskSetup,
  type ContainerLogConfiguration,
  type ContainerMountPoint,
  type ContainerPortMapping,
  type TaskSetup,
  type TaskVolumeType,
} from '../container-setup.js';
import { ensureConsoleRole, INFRASTRUCTURE_ROLE } from '../console-role.js';
import {
  arnName,
  chunk,
  fromSdkTags,
  notFound,
  replaceTags,
  taskDefinitionName,
  toIso,
  toOptionalSdkTags,
  toSdkCompute,
  toSdkNetwork,
  type ComputeInput,
  type ContainerOverrideInput,
  type NetworkInput,
  type TagMap,
} from '../ecs-common.js';
import type { EcsContext } from '../ecs-context.js';

const DESCRIBE_TASKS_LIMIT = 100;
const ENI_ATTACHMENT_TYPE = 'ElasticNetworkInterface';
const EBS_ATTACHMENT_TYPE = 'AmazonElasticBlockStorage';
const CPU_ARCHITECTURE_ATTRIBUTE = 'ecs.cpu-architecture';
// Without a type the emulator makes a gp2 volume, where AWS makes a gp3 one
const LAUNCH_VOLUME_TYPE = 'gp3';

export type DesiredStatusFilter = 'RUNNING' | 'STOPPED' | 'ANY';

export interface TaskSummary {
  taskArn: string;
  taskId: string;
  clusterName: string;
  lastStatus: string;
  desiredStatus: string;
  /** "family:revision" */
  taskDefinition: string | null;
  healthStatus: string | null;
  createdAt: string | null;
  startedAt: string | null;
  stoppedAt: string | null;
  /** The deployment ID for a service's tasks, or what RunTask was given. */
  startedBy: string | null;
  /** "service:<name>" or "family:<family>" unless RunTask named a group. */
  group: string | null;
  launchType: string | null;
  capacityProviderName: string | null;
  cpu: string | null;
  memory: string | null;
}

export interface TaskContainer {
  name: string;
  image: string | null;
  imageDigest: string | null;
  lastStatus: string | null;
  healthStatus: string | null;
  exitCode: number | null;
  reason: string | null;
  /** From the task definition; null when it can no longer be described. */
  essential: boolean | null;
  /** The awslogs group and stream prefix, or null when the container logs elsewhere. */
  logConfiguration: ContainerLogConfiguration | null;
  portMappings: ContainerPortMapping[];
  mountPoints: ContainerMountPoint[];
}

export interface TaskVolume {
  name: string;
  type: TaskVolumeType;
  /** The EBS volume or the EFS file system behind it; null for a bind mount. */
  resourceId: string | null;
  /** The EBS volume's attachment status. */
  status: string | null;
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

export const FILE_SYSTEM_TYPES = ['xfs', 'ext4', 'ext3'] as const;

/** The EBS volume each task gets for the volume its task definition configures at deployment. */
export interface LaunchVolumeInput {
  name: string;
  sizeInGiB: number;
  fileSystemType: (typeof FILE_SYSTEM_TYPES)[number];
  deleteOnTermination: boolean;
  /** Left out for ecsInfrastructureRole, which is made when the account does not have it. */
  infrastructureRoleArn?: string;
}

export interface RunTaskInput extends ComputeInput {
  /** "family:revision" or a family, whose latest ACTIVE revision ECS uses. */
  taskDefinition: string;
  count: number;
  group?: string;
  network?: NetworkInput;
  containerOverrides?: ContainerOverrideInput[];
  volume?: LaunchVolumeInput;
  tags: TagMap;
}

export interface RunTaskFailure {
  arn: string | null;
  reason: string;
  detail: string | null;
}

export interface RunTaskResult {
  tasks: TaskSummary[];
  failures: RunTaskFailure[];
}

export interface StopTasksResult {
  stoppedTaskIds: string[];
  failures: { taskId: string; message: string }[];
}

export function toTaskSummary(task: Task): TaskSummary {
  return {
    taskArn: task.taskArn ?? '',
    taskId: arnName(task.taskArn),
    clusterName: arnName(task.clusterArn),
    lastStatus: task.lastStatus ?? '',
    desiredStatus: task.desiredStatus ?? '',
    taskDefinition: taskDefinitionName(task.taskDefinitionArn),
    healthStatus: task.healthStatus ?? null,
    createdAt: toIso(task.createdAt),
    startedAt: toIso(task.startedAt),
    stoppedAt: toIso(task.stoppedAt),
    startedBy: task.startedBy ?? null,
    group: task.group ?? null,
    launchType: task.launchType ?? null,
    capacityProviderName: task.capacityProviderName ?? null,
    cpu: task.cpu ?? null,
    memory: task.memory ?? null,
  };
}

function attachmentDetail(attachment: Attachment, name: string): string | null {
  return attachment.details?.find((candidate) => candidate.name === name)?.value ?? null;
}

function toTaskNetwork(task: Task): TaskNetwork | null {
  const attachment = task.attachments?.find((candidate) => candidate.type === ENI_ATTACHMENT_TYPE);
  if (!attachment) return null;
  return {
    subnetId: attachmentDetail(attachment, 'subnetId'),
    networkInterfaceId: attachmentDetail(attachment, 'networkInterfaceId'),
    privateIpv4Address: attachmentDetail(attachment, 'privateIPv4Address'),
    macAddress: attachmentDetail(attachment, 'macAddress'),
    attachmentStatus: attachment.status ?? null,
  };
}

/** The task definition's volumes, with the EBS volume ECS made for the task from its attachment. */
function toTaskVolumes(task: Task, setup: TaskSetup | null): TaskVolume[] {
  const ebsAttachments = (task.attachments ?? []).filter(
    (attachment) => attachment.type === EBS_ATTACHMENT_TYPE,
  );
  return (setup?.volumes ?? []).map(({ name, type, efsFileSystemId }) => {
    const attachment = ebsAttachments.find(
      (candidate) => attachmentDetail(candidate, 'volumeName') === name,
    );
    return {
      name,
      type,
      resourceId: attachment ? attachmentDetail(attachment, 'volumeId') : efsFileSystemId,
      status: attachment?.status ?? null,
    };
  });
}

function toTaskContainer(container: Container, setup: TaskSetup | null): TaskContainer {
  const name = container.name ?? '';
  const definition = setup?.containers.find((candidate) => candidate.name === name);
  return {
    name,
    image: container.image ?? null,
    imageDigest: container.imageDigest ?? null,
    lastStatus: container.lastStatus ?? null,
    healthStatus: container.healthStatus ?? null,
    exitCode: container.exitCode ?? null,
    reason: container.reason ?? null,
    essential: definition?.essential ?? null,
    logConfiguration: definition?.logConfiguration ?? null,
    portMappings: definition?.portMappings ?? [],
    mountPoints: definition?.mountPoints ?? [],
  };
}

export function toTaskDetail(task: Task, setup: TaskSetup | null): TaskDetail {
  const architecture = task.attributes?.find(
    (attribute) => attribute.name === CPU_ARCHITECTURE_ATTRIBUTE,
  );
  return {
    ...toTaskSummary(task),
    platformVersion: task.platformVersion ?? null,
    platformFamily: task.platformFamily ?? null,
    cpuArchitecture: architecture?.value ?? null,
    availabilityZone: task.availabilityZone ?? null,
    stoppingAt: toIso(task.stoppingAt),
    stopCode: task.stopCode ?? null,
    stoppedReason: task.stoppedReason ?? null,
    network: toTaskNetwork(task),
    containers: (task.containers ?? []).map((container) => toTaskContainer(container, setup)),
    volumes: toTaskVolumes(task, setup),
    tags: fromSdkTags(task.tags),
  };
}

async function listTaskArns(
  context: EcsContext,
  clusterName: string,
  desiredStatus: DesiredStatus,
  serviceName: string | undefined,
): Promise<string[]> {
  const arns: string[] = [];
  let nextToken: string | undefined;
  do {
    const response = await context
      .ecs()
      .send(new ListTasksCommand({ cluster: clusterName, desiredStatus, serviceName, nextToken }));
    arns.push(...(response.taskArns ?? []));
    nextToken = response.nextToken;
  } while (nextToken);
  return arns;
}

async function describeTasks(
  context: EcsContext,
  clusterName: string,
  taskArns: string[],
): Promise<Task[]> {
  const batches = await Promise.all(
    chunk(taskArns, DESCRIBE_TASKS_LIMIT).map((tasks) =>
      context.ecs().send(new DescribeTasksCommand({ cluster: clusterName, tasks })),
    ),
  );
  return batches.flatMap((batch) => batch.tasks ?? []);
}

/**
 * The cluster's tasks by desired status, as the console's filter offers it; ListTasks takes one
 * status at a time, so ANY lists both. Optionally only one service's tasks.
 */
export async function listTasks(
  context: EcsContext,
  clusterName: string,
  desiredStatus: DesiredStatusFilter,
  serviceName?: string,
): Promise<TaskSummary[]> {
  const statuses: DesiredStatus[] =
    desiredStatus === 'ANY' ? ['RUNNING', 'STOPPED'] : [desiredStatus];
  const arnLists = await Promise.all(
    statuses.map((status) => listTaskArns(context, clusterName, status, serviceName)),
  );
  const arns = [...new Set(arnLists.flat())];
  return (await describeTasks(context, clusterName, arns)).map(toTaskSummary);
}

/** DescribeTasks answers a MISSING failure for an unknown task ID. */
async function describeTask(
  context: EcsContext,
  clusterName: string,
  taskId: string,
): Promise<Task> {
  const response = await context
    .ecs()
    .send(new DescribeTasksCommand({ cluster: clusterName, tasks: [taskId], include: ['TAGS'] }));
  const task = response.tasks?.[0];
  if (!task) {
    throw notFound(
      'TaskNotFoundException',
      `The task ${taskId} does not exist in the cluster ${clusterName}.`,
    );
  }
  return task;
}

export async function getTask(
  context: EcsContext,
  clusterName: string,
  taskId: string,
): Promise<TaskDetail> {
  const task = await describeTask(context, clusterName, taskId);
  return toTaskDetail(task, await describeTaskSetup(context, task.taskDefinitionArn));
}

function toSdkOverrides(overrides: ContainerOverrideInput[] | undefined): TaskOverride | undefined {
  const containerOverrides = (overrides ?? []).filter(
    (override) => (override.command?.length ?? 0) > 0 || (override.environment?.length ?? 0) > 0,
  );
  return containerOverrides.length > 0 ? { containerOverrides } : undefined;
}

async function toVolumeConfigurations(
  context: EcsContext,
  volume: LaunchVolumeInput | undefined,
  onFailure: OnFailure,
): Promise<TaskVolumeConfiguration[] | undefined> {
  if (!volume) return undefined;
  const roleArn =
    volume.infrastructureRoleArn ??
    (await ensureConsoleRole(context.eventBridge.iam(), INFRASTRUCTURE_ROLE, onFailure));
  return [
    {
      name: volume.name,
      managedEBSVolume: {
        roleArn,
        volumeType: LAUNCH_VOLUME_TYPE,
        sizeInGiB: volume.sizeInGiB,
        filesystemType: volume.fileSystemType,
        terminationPolicy: { deleteOnTermination: volume.deleteOnTermination },
      },
    },
  ];
}

/** Failures that RunTask answers in its body (no capacity, for example) come back as data. */
export async function runTask(
  context: EcsContext,
  clusterName: string,
  input: RunTaskInput,
): Promise<RunTaskResult> {
  const response = await withRollback(async (onFailure) =>
    context.ecs().send(
      new RunTaskCommand({
        cluster: clusterName,
        taskDefinition: input.taskDefinition,
        count: input.count,
        ...toSdkCompute(input),
        group: input.group,
        networkConfiguration: input.network ? toSdkNetwork(input.network) : undefined,
        overrides: toSdkOverrides(input.containerOverrides),
        volumeConfigurations: await toVolumeConfigurations(context, input.volume, onFailure),
        tags: toOptionalSdkTags(input.tags),
      }),
    ),
  );
  return {
    tasks: (response.tasks ?? []).map(toTaskSummary),
    failures: (response.failures ?? []).map((failure) => ({
      arn: failure.arn ?? null,
      reason: failure.reason ?? '',
      detail: failure.detail ?? null,
    })),
  };
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Stops each task and reports the ones that failed instead of stopping at the first. */
export async function stopTasks(
  context: EcsContext,
  clusterName: string,
  taskIds: string[],
  reason: string | undefined,
): Promise<StopTasksResult> {
  const results = await Promise.allSettled(
    taskIds.map((taskId) =>
      context.ecs().send(new StopTaskCommand({ cluster: clusterName, task: taskId, reason })),
    ),
  );
  const result: StopTasksResult = { stoppedTaskIds: [], failures: [] };
  results.forEach((outcome, index) => {
    const taskId = taskIds[index] ?? '';
    if (outcome.status === 'fulfilled') result.stoppedTaskIds.push(taskId);
    else result.failures.push({ taskId, message: errorMessage(outcome.reason) });
  });
  return result;
}

export async function setTaskTags(
  context: EcsContext,
  clusterName: string,
  taskId: string,
  tags: TagMap,
): Promise<void> {
  const task = await describeTask(context, clusterName, taskId);
  await replaceTags(context, task.taskArn ?? '', tags);
}
