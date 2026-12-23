import {
  buildCron,
  buildRate,
  cronError,
  DEFAULT_CRON,
  DEFAULT_RATE,
  parseCron,
  parseRate,
  rateError,
  type CronFields,
  type Rate,
} from '../../eventbridge/schedule-expression/schedule-expression';
import type { ScheduledTask } from './scheduled-tasks-types';

const RULE_NAME_PATTERN = /^[A-Za-z0-9._-]+$/;
const MAX_RULE_NAME_LENGTH = 64;
const MAX_DESCRIPTION_LENGTH = 512;
const WHOLE_NUMBER = /^\d+$/;
export const MIN_TASK_COUNT = 1;
/** An EventBridge target starts at most 10 tasks at a time. */
export const MAX_TASK_COUNT = 10;
/** The role the console shares between scheduled tasks. */
export const EVENTS_ROLE_NAME = 'ecsEventsRole';

export interface ScheduleValues {
  ruleName: string;
  description: string;
  type: 'rate' | 'cron';
  rate: Rate;
  cron: CronFields;
  taskCount: string;
  /** null for ecsEventsRole, which the API makes when it is missing. */
  roleArn: string | null;
}

export interface ScheduleErrors {
  ruleName?: string;
  description?: string;
  rate?: string;
  cron?: string;
  taskCount?: string;
}

export function toScheduleValues(scheduledTask: ScheduledTask | undefined): ScheduleValues {
  const cron = parseCron(scheduledTask?.scheduleExpression ?? '');
  const roleArn = scheduledTask?.roleArn ?? null;
  return {
    ruleName: scheduledTask?.ruleName ?? '',
    description: scheduledTask?.description ?? '',
    type: cron ? 'cron' : 'rate',
    rate: parseRate(scheduledTask?.scheduleExpression ?? '') ?? DEFAULT_RATE,
    cron: cron ?? DEFAULT_CRON,
    taskCount: String(scheduledTask?.taskCount ?? MIN_TASK_COUNT),
    roleArn: roleArn?.endsWith(`:role/${EVENTS_ROLE_NAME}`) ? null : roleArn,
  };
}

function ruleNameError(ruleName: string): string | undefined {
  if (!ruleName) return 'Enter a rule name.';
  if (ruleName.length > MAX_RULE_NAME_LENGTH || !RULE_NAME_PATTERN.test(ruleName)) {
    return `Use up to ${MAX_RULE_NAME_LENGTH} letters, numbers, periods, hyphens and underscores.`;
  }
  return undefined;
}

function taskCountError(taskCount: string): string | undefined {
  const count = Number(taskCount);
  const isInRange =
    WHOLE_NUMBER.test(taskCount.trim()) && count >= MIN_TASK_COUNT && count <= MAX_TASK_COUNT;
  return isInRange ? undefined : `Enter a number from ${MIN_TASK_COUNT} to ${MAX_TASK_COUNT}.`;
}

export function validateSchedule(values: ScheduleValues): ScheduleErrors {
  return {
    ruleName: ruleNameError(values.ruleName.trim()),
    description:
      values.description.trim().length > MAX_DESCRIPTION_LENGTH
        ? `The description can have up to ${MAX_DESCRIPTION_LENGTH} characters.`
        : undefined,
    rate: values.type === 'rate' ? rateError(values.rate) : undefined,
    cron: values.type === 'cron' ? cronError(values.cron) : undefined,
    taskCount: taskCountError(values.taskCount),
  };
}

export function hasScheduleErrors(errors: ScheduleErrors): boolean {
  return Object.values(errors).some(Boolean);
}

export function toScheduleExpression(values: ScheduleValues): string {
  return values.type === 'rate' ? buildRate(values.rate) : buildCron(values.cron);
}
