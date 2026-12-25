import type { FieldTexts } from '../../../utils/edited-form';
import { arnError } from './arn-error';

const MAX_TASK_COUNT = 10;
const WHOLE_NUMBER_PATTERN = /^\d+$/;

/** Mirrors the API's ecsTaskSchema. */
export interface EcsTask {
  taskDefinitionArn: string;
  taskCount: number;
  /** Null when a capacity provider strategy, or the cluster's default one, places the tasks. */
  launchType: 'FARGATE' | 'EC2' | 'EXTERNAL' | null;
  subnets: string[];
  securityGroups: string[];
  assignPublicIp: boolean;
}

export interface EcsTaskDraft {
  taskDefinitionArn: string;
  taskCount: string;
  launchType: EcsTask['launchType'];
  /** Comma-separated IDs, as typed. */
  subnets: string;
  securityGroups: string;
  assignPublicIp: boolean;
}

export interface EcsTaskErrors {
  taskDefinitionArn?: string;
  taskCount?: string;
  subnets?: string;
}

export const LAUNCH_TYPE_LABELS = { FARGATE: 'Fargate', EC2: 'EC2', EXTERNAL: 'External' } as const;

export const EMPTY_ECS_TASK: EcsTaskDraft = {
  taskDefinitionArn: '',
  taskCount: '1',
  launchType: 'FARGATE',
  subnets: '',
  securityGroups: '',
  assignPublicIp: false,
};

function splitIds(text: string): string[] {
  return text
    .split(',')
    .map((id) => id.trim())
    .filter((id) => id !== '');
}

export function ecsTaskToDraft(task: EcsTask | null): EcsTaskDraft {
  if (!task) return EMPTY_ECS_TASK;
  return {
    ...task,
    taskCount: String(task.taskCount),
    subnets: task.subnets.join(', '),
    securityGroups: task.securityGroups.join(', '),
  };
}

export function buildEcsTask(draft: EcsTaskDraft): EcsTask {
  return {
    ...draft,
    taskDefinitionArn: draft.taskDefinitionArn.trim(),
    taskCount: Number(draft.taskCount.trim()),
    subnets: splitIds(draft.subnets),
    securityGroups: splitIds(draft.securityGroups),
  };
}

export function describeEcsTask(draft: EcsTaskDraft): FieldTexts {
  return {
    'Task definition': draft.taskDefinitionArn,
    Count: draft.taskCount,
    'Launch type': draft.launchType ? LAUNCH_TYPE_LABELS[draft.launchType] : '',
    Subnets: draft.subnets,
    'Security groups': draft.securityGroups,
    'Public IP address': draft.assignPublicIp ? 'Assigned' : '',
  };
}

export function validateEcsTask(draft: EcsTaskDraft): EcsTaskErrors {
  const errors: EcsTaskErrors = {};
  const taskDefinitionError = arnError(
    draft.taskDefinitionArn,
    'Enter the ARN of a task definition.',
  );
  if (taskDefinitionError) errors.taskDefinitionArn = taskDefinitionError;
  const count = draft.taskCount.trim();
  if (!WHOLE_NUMBER_PATTERN.test(count) || Number(count) < 1 || Number(count) > MAX_TASK_COUNT) {
    errors.taskCount = `Enter a whole number from 1 to ${MAX_TASK_COUNT}.`;
  }
  if (draft.launchType === 'FARGATE' && splitIds(draft.subnets).length === 0) {
    errors.subnets = 'Fargate tasks need at least one subnet.';
  }
  return errors;
}
