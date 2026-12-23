import {
  DescribeTaskDefinitionCommand,
  type ContainerDefinition,
  type TaskDefinition,
  type Volume,
} from '@aws-sdk/client-ecs';
import type { EcsContext } from './ecs-context.js';

/** What a task's page needs from its task definition: DescribeTasks answers none of it. */

const AWSLOGS_DRIVER = 'awslogs';

export interface ContainerPortMapping {
  containerPort: number | null;
  protocol: string;
  /** The name Service Connect addresses the port by. */
  name: string | null;
  appProtocol: string | null;
}

export interface ContainerMountPoint {
  volumeName: string;
  containerPath: string;
  readOnly: boolean;
}

/** Where a container's awslogs driver writes; each task gets the stream prefix/container/task ID. */
export interface ContainerLogConfiguration {
  logGroupName: string;
  /** "<prefix>/<container name>/", which the task ID completes. */
  streamPrefix: string;
}

export interface ContainerSetup {
  name: string;
  essential: boolean;
  logConfiguration: ContainerLogConfiguration | null;
  portMappings: ContainerPortMapping[];
  mountPoints: ContainerMountPoint[];
}

export type TaskVolumeType = 'bind' | 'efs' | 'ebs';

export interface VolumeSetup {
  name: string;
  type: TaskVolumeType;
  efsFileSystemId: string | null;
}

export interface TaskSetup {
  containers: ContainerSetup[];
  volumes: VolumeSetup[];
}

function toLogConfiguration(container: ContainerDefinition): ContainerLogConfiguration | null {
  const { logDriver, options } = container.logConfiguration ?? {};
  const logGroupName = options?.['awslogs-group'];
  const prefix = options?.['awslogs-stream-prefix'];
  // Fargate needs a stream prefix, so a container without one never ran
  if (logDriver !== AWSLOGS_DRIVER || !logGroupName || !prefix) return null;
  return { logGroupName, streamPrefix: `${prefix}/${container.name ?? ''}/` };
}

function toContainerSetup(container: ContainerDefinition): ContainerSetup {
  return {
    name: container.name ?? '',
    essential: container.essential ?? true,
    logConfiguration: toLogConfiguration(container),
    portMappings: (container.portMappings ?? []).map((mapping) => ({
      containerPort: mapping.containerPort ?? null,
      protocol: mapping.protocol ?? 'tcp',
      name: mapping.name ?? null,
      appProtocol: mapping.appProtocol ?? null,
    })),
    mountPoints: (container.mountPoints ?? []).map((mountPoint) => ({
      volumeName: mountPoint.sourceVolume ?? '',
      containerPath: mountPoint.containerPath ?? '',
      readOnly: mountPoint.readOnly ?? false,
    })),
  };
}

function toVolumeType(volume: Volume): TaskVolumeType {
  if (volume.efsVolumeConfiguration) return 'efs';
  return volume.configuredAtLaunch ? 'ebs' : 'bind';
}

export function toTaskSetup(taskDefinition: TaskDefinition | undefined): TaskSetup {
  return {
    containers: (taskDefinition?.containerDefinitions ?? []).map(toContainerSetup),
    volumes: (taskDefinition?.volumes ?? []).map((volume) => ({
      name: volume.name ?? '',
      type: toVolumeType(volume),
      efsFileSystemId: volume.efsVolumeConfiguration?.fileSystemId ?? null,
    })),
  };
}

/** The setup of "family:revision" or an ARN; null once a deleted revision can't be described. */
export async function describeTaskSetup(
  context: EcsContext,
  taskDefinition: string | undefined,
): Promise<TaskSetup | null> {
  if (!taskDefinition) return null;
  try {
    const response = await context
      .ecs()
      .send(new DescribeTaskDefinitionCommand({ taskDefinition }));
    return toTaskSetup(response.taskDefinition);
  } catch {
    // The page shows "-" for what only the revision knew
    return null;
  }
}
