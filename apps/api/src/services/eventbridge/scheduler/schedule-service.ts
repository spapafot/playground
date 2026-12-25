import {
  type ActionAfterCompletion,
  CreateScheduleCommand,
  type CreateScheduleCommandInput,
  DeleteScheduleCommand,
  GetScheduleCommand,
  type GetScheduleCommandOutput,
  paginateListSchedules,
  type ScheduleState,
  type ScheduleSummary as SdkScheduleSummary,
  UpdateScheduleCommand,
} from '@aws-sdk/client-scheduler';
import { mergeEdit } from '../../shared/merge-edit.js';
import type { EventBridgeContext } from '../eventbridge-context.js';
import { emptyToNull } from '../eventbridge-common.js';
import { type TargetKind, targetKindFromArn } from '../targets/target-kind.js';
import { mergeTarget } from '../targets/merge-target.js';
import {
  type ScheduleTarget,
  type ScheduleTargetInput,
  toScheduleTarget,
  toScheduleTargetSettings,
  toSdkScheduleTarget,
} from './schedule-target.js';

/** When a schedule runs: an hour means nothing without its time zone, nor a start without its end. */
const TIMING_FIELDS = ['scheduleExpression', 'timeZone', 'startAt', 'endAt'] as const;

export interface ScheduleSummary {
  name: string;
  groupName: string;
  arn: string;
  state: ScheduleState;
  targetArn: string;
  targetKind: TargetKind;
  createdAt: string | null;
  modifiedAt: string | null;
}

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

export interface ScheduleInput {
  description?: string;
  scheduleExpression: string;
  timeZone: string;
  startAt?: string;
  endAt?: string;
  flexibleWindowMinutes: number | null;
  state: ScheduleState;
  actionAfterCompletion: ActionAfterCompletion;
  kmsKeyArn?: string;
  target: ScheduleTargetInput;
}

export interface CreateScheduleInput extends ScheduleInput {
  name: string;
  groupName: string;
}

function toScheduleSummary(schedule: SdkScheduleSummary): ScheduleSummary {
  const targetArn = schedule.Target?.Arn ?? '';
  return {
    name: schedule.Name ?? '',
    groupName: schedule.GroupName ?? '',
    arn: schedule.Arn ?? '',
    state: schedule.State ?? 'ENABLED',
    targetArn,
    targetKind: targetKindFromArn(targetArn),
    createdAt: schedule.CreationDate?.toISOString() ?? null,
    modifiedAt: schedule.LastModificationDate?.toISOString() ?? null,
  };
}

function toScheduleDetail(schedule: GetScheduleCommandOutput): ScheduleDetail {
  return {
    ...toScheduleSummary({
      Name: schedule.Name,
      GroupName: schedule.GroupName,
      Arn: schedule.Arn,
      State: schedule.State,
      CreationDate: schedule.CreationDate,
      LastModificationDate: schedule.LastModificationDate,
      Target: { Arn: schedule.Target?.Arn },
    }),
    description: emptyToNull(schedule.Description),
    scheduleExpression: schedule.ScheduleExpression ?? '',
    timeZone: schedule.ScheduleExpressionTimezone ?? 'UTC',
    startAt: schedule.StartDate?.toISOString() ?? null,
    endAt: schedule.EndDate?.toISOString() ?? null,
    flexibleWindowMinutes:
      schedule.FlexibleTimeWindow?.Mode === 'FLEXIBLE'
        ? (schedule.FlexibleTimeWindow.MaximumWindowInMinutes ?? null)
        : null,
    actionAfterCompletion: schedule.ActionAfterCompletion ?? 'NONE',
    kmsKeyArn: emptyToNull(schedule.KmsKeyArn),
    target: toScheduleTarget(schedule.Target),
  };
}

const ALIAS_PREFIX = 'alias/';

/**
 * Scheduler takes only key and alias ARNs (the emulator refuses an alias name or a key ID with a
 * pattern error), while the key field offers all four, so names and IDs become ARNs here.
 */
async function toKmsKeyArn(context: EventBridgeContext, key: string): Promise<string> {
  if (key.startsWith('arn:')) return key;
  const resource = key.startsWith(ALIAS_PREFIX) ? key : `key/${key}`;
  return `arn:aws:kms:${context.region}:${await context.getAccountId()}:${resource}`;
}

async function withKmsKeyArn(
  context: EventBridgeContext,
  input: ScheduleInput,
): Promise<ScheduleInput> {
  if (!input.kmsKeyArn) return input;
  return { ...input, kmsKeyArn: await toKmsKeyArn(context, input.kmsKeyArn) };
}

function toSdkSchedule(
  name: string,
  groupName: string,
  input: ScheduleInput,
): CreateScheduleCommandInput {
  return {
    Name: name,
    GroupName: groupName,
    Description: input.description,
    ScheduleExpression: input.scheduleExpression,
    ScheduleExpressionTimezone: input.timeZone,
    StartDate: input.startAt ? new Date(input.startAt) : undefined,
    EndDate: input.endAt ? new Date(input.endAt) : undefined,
    FlexibleTimeWindow:
      input.flexibleWindowMinutes === null
        ? { Mode: 'OFF' }
        : { Mode: 'FLEXIBLE', MaximumWindowInMinutes: input.flexibleWindowMinutes },
    State: input.state,
    ActionAfterCompletion: input.actionAfterCompletion,
    KmsKeyArn: input.kmsKeyArn,
    Target: toSdkScheduleTarget(input.target),
  };
}

export async function listSchedules(
  context: EventBridgeContext,
  groupName?: string,
): Promise<ScheduleSummary[]> {
  const schedules: ScheduleSummary[] = [];
  const pages = paginateListSchedules({ client: context.scheduler() }, { GroupName: groupName });
  for await (const page of pages) {
    schedules.push(...(page.Schedules ?? []).map(toScheduleSummary));
  }
  return schedules;
}

export async function getSchedule(
  context: EventBridgeContext,
  groupName: string,
  name: string,
): Promise<ScheduleDetail> {
  const response = await context
    .scheduler()
    .send(new GetScheduleCommand({ GroupName: groupName, Name: name }));
  return toScheduleDetail(response);
}

export async function createSchedule(
  context: EventBridgeContext,
  { name, groupName, ...input }: CreateScheduleInput,
): Promise<string> {
  const response = await context
    .scheduler()
    .send(
      new CreateScheduleCommand(
        toSdkSchedule(name, groupName, await withKmsKeyArn(context, input)),
      ),
    );
  return response.ScheduleArn ?? '';
}

/** The stored schedule in the shape that the form sends. */
function toScheduleSettings(schedule: GetScheduleCommandOutput): ScheduleInput {
  const detail = toScheduleDetail(schedule);
  return {
    description: detail.description ?? undefined,
    scheduleExpression: detail.scheduleExpression,
    timeZone: detail.timeZone,
    startAt: detail.startAt ?? undefined,
    endAt: detail.endAt ?? undefined,
    flexibleWindowMinutes: detail.flexibleWindowMinutes,
    state: detail.state,
    actionAfterCompletion: detail.actionAfterCompletion,
    kmsKeyArn: detail.kmsKeyArn ?? undefined,
    target: toScheduleTargetSettings(schedule.Target),
  };
}

/**
 * UpdateSchedule replaces the whole schedule, so what changed since `loaded` goes on top of it. A
 * save is refused when both sides changed when the schedule runs, or both changed its target.
 */
export async function updateSchedule(
  context: EventBridgeContext,
  groupName: string,
  name: string,
  edited: ScheduleInput,
  loaded?: ScheduleInput,
): Promise<string> {
  const current = await context
    .scheduler()
    .send(new GetScheduleCommand({ GroupName: groupName, Name: name }));
  const settings = mergeEdit(
    `The schedule ${name}`,
    { current: toScheduleSettings(current), edited, loaded },
    { units: [TIMING_FIELDS, 'target'] },
  );
  const response = await context.scheduler().send(
    new UpdateScheduleCommand({
      ...toSdkSchedule(name, groupName, await withKmsKeyArn(context, settings)),
      Target: mergeTarget(current.Target, toSdkScheduleTarget(settings.target)),
    }),
  );
  return response.ScheduleArn ?? '';
}

/**
 * UpdateSchedule replaces the whole schedule, so a state change sends back everything the
 * service returned, including settings that Playground has no field for.
 */
export async function setScheduleState(
  context: EventBridgeContext,
  groupName: string,
  name: string,
  state: ScheduleState,
): Promise<void> {
  const current = await context
    .scheduler()
    .send(new GetScheduleCommand({ GroupName: groupName, Name: name }));
  await context.scheduler().send(
    new UpdateScheduleCommand({
      Name: name,
      GroupName: groupName,
      Description: current.Description,
      ScheduleExpression: current.ScheduleExpression,
      ScheduleExpressionTimezone: current.ScheduleExpressionTimezone,
      StartDate: current.StartDate,
      EndDate: current.EndDate,
      FlexibleTimeWindow: current.FlexibleTimeWindow,
      ActionAfterCompletion: current.ActionAfterCompletion,
      KmsKeyArn: current.KmsKeyArn,
      Target: current.Target,
      State: state,
    }),
  );
}

export async function deleteSchedule(
  context: EventBridgeContext,
  groupName: string,
  name: string,
): Promise<void> {
  await context.scheduler().send(new DeleteScheduleCommand({ GroupName: groupName, Name: name }));
}
