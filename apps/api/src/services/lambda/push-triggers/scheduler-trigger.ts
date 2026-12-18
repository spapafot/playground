import { createHash } from 'node:crypto';
import { CreateRoleCommand, PutRolePolicyCommand } from '@aws-sdk/client-iam';
import {
  CreateScheduleCommand,
  DeleteScheduleCommand,
  GetScheduleCommand,
  paginateListSchedules,
} from '@aws-sdk/client-scheduler';
import { z } from 'zod';
import { isAwsError, isJson } from '../lambda-common.js';
import type { LambdaContext } from '../lambda-context.js';
import type { TriggerFields, TriggerTarget } from './trigger-target.js';

const SCHEDULE_NAME_PATTERN = /^[.\-_A-Za-z0-9]{1,64}$/;
const EXPRESSION_PATTERN = /^(rate|cron|at)\(.+\)$/;
const MAX_DESCRIPTION_LENGTH = 512;
const ROLE_PATH = '/service-role/';
const ROLE_HASH_LENGTH = 10;
const POLICY_VERSION = '2012-10-17';

export const schedulerTriggerSchema = z.object({
  source: z.literal('scheduler'),
  name: z.string().regex(SCHEDULE_NAME_PATTERN, 'Use letters, digits, ".", "-" and "_"'),
  description: z.string().max(MAX_DESCRIPTION_LENGTH).optional(),
  scheduleExpression: z.string().regex(EXPRESSION_PATTERN, 'Use rate(...), cron(...) or at(...)'),
  timezone: z.string().min(1).optional(),
  /** The event the function receives. */
  payload: z.string().refine(isJson, 'The payload must be valid JSON').optional(),
});

export interface SchedulerTrigger extends TriggerFields<'scheduler'> {
  scheduleName: string;
  groupName: string;
  state: string | null;
  scheduleExpression: string | null;
  timezone: string | null;
}

async function getScheduleTrigger(
  context: LambdaContext,
  scheduleName: string,
  groupName: string,
): Promise<SchedulerTrigger> {
  const schedule = await context
    .scheduler()
    .send(new GetScheduleCommand({ Name: scheduleName, GroupName: groupName }));
  return {
    id: `scheduler:${groupName}/${scheduleName}`,
    source: 'scheduler',
    sourceArn: schedule.Arn ?? '',
    scheduleName,
    groupName,
    state: schedule.State ?? null,
    scheduleExpression: schedule.ScheduleExpression ?? null,
    timezone: schedule.ScheduleExpressionTimezone ?? null,
  };
}

/** Schedules name their target in the list, so the function's policy plays no part here. */
export async function listSchedulerTriggers(
  context: LambdaContext,
  target: TriggerTarget,
): Promise<SchedulerTrigger[]> {
  const triggers: Promise<SchedulerTrigger>[] = [];
  const pages = paginateListSchedules({ client: context.scheduler() }, {});
  for await (const { Schedules: schedules = [] } of pages) {
    for (const { Name: scheduleName = '', GroupName: groupName = '', Target } of schedules) {
      if (Target?.Arn !== target.functionArn) continue;
      triggers.push(getScheduleTrigger(context, scheduleName, groupName));
    }
  }
  return Promise.all(triggers);
}

/**
 * Scheduler invokes through a role instead of the function's policy. Each function gets one
 * role, which all its schedules share.
 */
async function ensureSchedulerRole(context: LambdaContext, target: TriggerTarget): Promise<string> {
  const hash = createHash('sha256').update(target.functionArn).digest('hex');
  const roleName = `Amazon_EventBridge_Scheduler_LAMBDA_${hash.slice(0, ROLE_HASH_LENGTH)}`;
  const trustPolicy = {
    Version: POLICY_VERSION,
    Statement: [
      {
        Effect: 'Allow',
        Principal: { Service: 'scheduler.amazonaws.com' },
        Action: 'sts:AssumeRole',
        Condition: { StringEquals: { 'aws:SourceAccount': target.accountId } },
      },
    ],
  };
  const invokePolicy = {
    Version: POLICY_VERSION,
    Statement: [
      {
        Effect: 'Allow',
        Action: 'lambda:InvokeFunction',
        Resource: [target.functionArn, `${target.functionArn}:*`],
      },
    ],
  };
  try {
    await context.iam().send(
      new CreateRoleCommand({
        RoleName: roleName,
        Path: ROLE_PATH,
        AssumeRolePolicyDocument: JSON.stringify(trustPolicy),
      }),
    );
  } catch (error) {
    if (!isAwsError(error, 'EntityAlreadyExistsException')) throw error;
  }
  await context.iam().send(
    new PutRolePolicyCommand({
      RoleName: roleName,
      PolicyName: 'InvokeFunction',
      PolicyDocument: JSON.stringify(invokePolicy),
    }),
  );
  return `arn:aws:iam::${target.accountId}:role${ROLE_PATH}${roleName}`;
}

export async function createSchedulerTrigger(
  context: LambdaContext,
  target: TriggerTarget,
  input: z.infer<typeof schedulerTriggerSchema>,
): Promise<void> {
  const roleArn = await ensureSchedulerRole(context, target);
  await context.scheduler().send(
    new CreateScheduleCommand({
      Name: input.name,
      Description: input.description || undefined,
      ScheduleExpression: input.scheduleExpression,
      ScheduleExpressionTimezone: input.timezone,
      FlexibleTimeWindow: { Mode: 'OFF' },
      Target: { Arn: target.functionArn, RoleArn: roleArn, Input: input.payload },
    }),
  );
}

/** A schedule has exactly one target, so without the function it has no use. */
export async function removeSchedulerTrigger(
  context: LambdaContext,
  trigger: SchedulerTrigger,
): Promise<void> {
  await context
    .scheduler()
    .send(new DeleteScheduleCommand({ Name: trigger.scheduleName, GroupName: trigger.groupName }));
}
