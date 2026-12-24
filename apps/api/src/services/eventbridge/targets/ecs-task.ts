import { isDeepStrictEqual } from 'node:util';
import { z } from 'zod';
import { mergeEdit } from '../../shared/merge-edit.js';
import { MAX_ARN_LENGTH } from '../schemas.js';

const MAX_TASK_COUNT = 10;
const MAX_SUBNETS = 16;
const MAX_SECURITY_GROUPS = 5;

/** What a rule and a schedule need to run a task on the cluster that is their target. */
export const ecsTaskSchema = z.object({
  taskDefinitionArn: z
    .string()
    .max(MAX_ARN_LENGTH)
    .startsWith('arn:', 'Task definition ARNs start with "arn:"'),
  taskCount: z.int().min(1).max(MAX_TASK_COUNT),
  /** Null when a capacity provider strategy, or the cluster's default one, places the tasks. */
  launchType: z.enum(['FARGATE', 'EC2', 'EXTERNAL']).nullable(),
  subnets: z.array(z.string().min(1)).max(MAX_SUBNETS),
  securityGroups: z.array(z.string().min(1)).max(MAX_SECURITY_GROUPS),
  assignPublicIp: z.boolean(),
});

export type EcsTask = z.infer<typeof ecsTaskSchema>;

/** A stored task, which other tools can have set up outside the limits of the form. */
export const loadedEcsTaskSchema = z.object({
  taskDefinitionArn: z.string(),
  taskCount: z.number(),
  launchType: z.enum(['FARGATE', 'EC2', 'EXTERNAL']).nullable(),
  subnets: z.array(z.string()),
  securityGroups: z.array(z.string()),
  assignPublicIp: z.boolean(),
});

/** What the user changed since `loaded`, on top of the task of the same target as it is now. */
export function mergeEcsTask(
  current: EcsTask | undefined,
  edited: EcsTask | undefined,
  loaded: EcsTask | undefined,
): EcsTask | undefined {
  if (isDeepStrictEqual(edited, loaded)) return current;
  if (!current || !edited || !loaded) return edited;
  return mergeEdit(current, edited, loaded, { lists: ['subnets', 'securityGroups'] });
}

/** The EventBridge and Scheduler SDKs each define this shape, with the same members. */
interface EcsParameters {
  TaskDefinitionArn: string | undefined;
  TaskCount?: number;
  LaunchType?: 'EC2' | 'EXTERNAL' | 'FARGATE';
  PlatformVersion?: string;
  CapacityProviderStrategy?: Array<{
    capacityProvider: string | undefined;
    weight?: number;
    base?: number;
  }>;
  NetworkConfiguration?: {
    awsvpcConfiguration?: {
      Subnets: string[] | undefined;
      SecurityGroups?: string[];
      AssignPublicIp?: 'DISABLED' | 'ENABLED';
    };
  };
}

/** A setting that was cleared is present as undefined, so that a merge clears it too. */
export function toEcsParameters(task: EcsTask): EcsParameters {
  return {
    TaskDefinitionArn: task.taskDefinitionArn,
    TaskCount: task.taskCount,
    LaunchType: task.launchType ?? undefined,
    // ECS takes a launch type or a strategy, not both
    ...(task.launchType && { CapacityProviderStrategy: undefined }),
    // Only Fargate has platform versions, and EventBridge refuses one with the other launch types
    ...(task.launchType && task.launchType !== 'FARGATE' && { PlatformVersion: undefined }),
    NetworkConfiguration:
      task.subnets.length > 0
        ? {
            awsvpcConfiguration: {
              Subnets: task.subnets,
              SecurityGroups: task.securityGroups,
              AssignPublicIp: task.assignPublicIp ? 'ENABLED' : 'DISABLED',
            },
          }
        : undefined,
  };
}

export function toEcsTask(parameters: EcsParameters | undefined): EcsTask | null {
  if (!parameters) return null;
  const network = parameters.NetworkConfiguration?.awsvpcConfiguration;
  return {
    taskDefinitionArn: parameters.TaskDefinitionArn ?? '',
    taskCount: parameters.TaskCount ?? 1,
    launchType: parameters.LaunchType ?? null,
    subnets: network?.Subnets ?? [],
    securityGroups: network?.SecurityGroups ?? [],
    assignPublicIp: network?.AssignPublicIp === 'ENABLED',
  };
}
