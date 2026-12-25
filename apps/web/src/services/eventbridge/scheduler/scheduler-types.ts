import type { RuleState, TargetKind } from '../eventbridge-types';
import type { EcsTask } from '../targets/ecs-task-model';

/** Shapes of the /api/eventbridge/schedules and /schedule-groups routes. */

export interface ScheduleSummary {
  name: string;
  groupName: string;
  arn: string;
  state: RuleState;
  targetArn: string;
  targetKind: TargetKind;
  createdAt: string | null;
  modifiedAt: string | null;
}

export interface ScheduleTarget {
  arn: string;
  kind: TargetKind;
  roleArn: string;
  input: string | null;
  sqsMessageGroupId: string | null;
  kinesisPartitionKey: string | null;
  event: { source: string; detailType: string } | null;
  ecsTask: EcsTask | null;
  maximumRetryAttempts: number;
  maximumEventAgeInSeconds: number;
  deadLetterQueueArn: string | null;
}

export type ActionAfterCompletion = 'NONE' | 'DELETE';

export interface ScheduleDetail extends ScheduleSummary {
  description: string | null;
  scheduleExpression: string;
  timeZone: string;
  startAt: string | null;
  endAt: string | null;
  /** Null when the schedule runs exactly on time. */
  flexibleWindowMinutes: number | null;
  actionAfterCompletion: ActionAfterCompletion;
  kmsKeyArn: string | null;
  target: ScheduleTarget;
}

export interface ScheduleTargetInput {
  arn: string;
  roleArn: string;
  input?: string;
  sqsMessageGroupId?: string;
  kinesisPartitionKey?: string;
  event?: { source: string; detailType: string };
  ecsTask?: EcsTask;
  maximumRetryAttempts: number;
  maximumEventAgeInSeconds: number;
  deadLetterQueueArn?: string;
}

export interface ScheduleInput {
  description?: string;
  scheduleExpression: string;
  timeZone: string;
  startAt?: string;
  endAt?: string;
  flexibleWindowMinutes: number | null;
  state: RuleState;
  actionAfterCompletion: ActionAfterCompletion;
  kmsKeyArn?: string;
  target: ScheduleTargetInput;
}

export interface ScheduleEdit {
  input: ScheduleInput;
  /** The settings that the form was opened with: only the difference is saved. */
  loaded: ScheduleInput;
}

/** Names are unique inside a group, so every action needs both. */
export interface ScheduleRef {
  groupName: string;
  name: string;
}

export type CreateScheduleInput = ScheduleInput & ScheduleRef;

export interface ScheduleGroup {
  name: string;
  arn: string;
  state: 'ACTIVE' | 'DELETING';
  isDefault: boolean;
  createdAt: string | null;
  modifiedAt: string | null;
}

export interface ScheduleGroupDetail extends ScheduleGroup {
  tags: Record<string, string>;
}

export interface CreateScheduleGroupInput {
  name: string;
  tags?: Record<string, string>;
}
