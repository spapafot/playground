import {
  serviceRoleError,
  suggestRoleName,
  type ServiceRoleChoice,
} from '../../../../components/service-role';
import { formatPeriod } from '../../metrics/metrics-format';
import type { AlarmSummary, LogAlarmRoleChoice } from '../alarms-types';
import { formatSchedule } from './log-alarm-format';

const MAX_QUERY_LENGTH = 10_000;
const MAX_AGGREGATION_LENGTH = 2048;
const MAX_LOG_GROUPS = 50;
export const MAX_QUERY_RESULTS = 100;
const ROLE_NAME_PREFIX = 'CloudWatchLogAlarmRole';
/** The service that runs the scheduled query, listed first among the roles. */
export const LOG_ALARM_ROLE_PRINCIPAL = 'logs.amazonaws.com';
export const DEFAULT_AGGREGATION = 'count(*)';
export const DEFAULT_SCHEDULE = 'rate(5 minutes)';
const SECONDS_PER_MINUTE = 60;
export const DEFAULT_START_TIME_OFFSET = 5 * SECONDS_PER_MINUTE;
/** A query that runs its own stats fails every run: the alarm aggregates the results itself. */
const STATS_COMMAND_PATTERN = /(^|\|)\s*stats\b/i;

const SCHEDULES = [
  'rate(1 minute)',
  'rate(5 minutes)',
  'rate(10 minutes)',
  'rate(15 minutes)',
  'rate(30 minutes)',
  'rate(1 hour)',
  'rate(6 hours)',
  'rate(1 day)',
] as const;

const MINUTE = SECONDS_PER_MINUTE;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const START_OFFSETS = [
  5 * MINUTE,
  10 * MINUTE,
  15 * MINUTE,
  30 * MINUTE,
  HOUR,
  3 * HOUR,
  6 * HOUR,
  12 * HOUR,
  DAY,
];
const END_OFFSETS = [0, MINUTE, 5 * MINUTE, 10 * MINUTE, 15 * MINUTE, 30 * MINUTE, HOUR];

export interface LogAlarmValues {
  logGroupNames: string[];
  queryString: string;
  aggregationExpression: string;
  scheduleExpression: string;
  /** Seconds before each run that the queried time range starts. */
  startTimeOffset: number;
  /** Seconds before each run that the queried time range ends. */
  endTimeOffset: number;
  role: ServiceRoleChoice;
}

export interface LogStepErrors {
  logGroups?: string;
  query?: string;
  aggregation?: string;
  timeRange?: string;
  role?: string;
}

export function createLogAlarmValues(): LogAlarmValues {
  return {
    logGroupNames: [],
    queryString: '',
    aggregationExpression: DEFAULT_AGGREGATION,
    scheduleExpression: DEFAULT_SCHEDULE,
    startTimeOffset: DEFAULT_START_TIME_OFFSET,
    endTimeOffset: 0,
    role: { mode: 'new', roleName: suggestRoleName(ROLE_NAME_PREFIX) },
  };
}

export function logAlarmValuesFrom(alarm: AlarmSummary): LogAlarmValues {
  const query = alarm.logQuery;
  if (!query) return createLogAlarmValues();
  return {
    logGroupNames: query.logGroupNames,
    queryString: query.queryString,
    aggregationExpression: query.aggregationExpression,
    scheduleExpression: query.scheduleExpression,
    startTimeOffset: query.startTimeOffset,
    endTimeOffset: query.endTimeOffset,
    role: { mode: 'existing', roleArn: query.roleArn || null },
  };
}

export function defaultLogRoleName(): string {
  return suggestRoleName(ROLE_NAME_PREFIX);
}

interface Option {
  value: string;
  label: string;
}

/** The schedules to pick from, with the alarm's own one when it is none of them. */
export function scheduleOptions(current: string): Option[] {
  const expressions: string[] = [...SCHEDULES];
  if (current && !expressions.includes(current)) expressions.push(current);
  return expressions.map((expression) => ({
    value: expression,
    label: formatSchedule(expression),
  }));
}

function offsetOptions(offsets: readonly number[], current: number, zeroLabel?: string): Option[] {
  const seconds = offsets.includes(current) ? [...offsets] : [...offsets, current];
  return seconds
    .sort((first, second) => first - second)
    .map((offset) => ({
      value: String(offset),
      label: offset === 0 && zeroLabel ? zeroLabel : `${formatPeriod(offset)} before`,
    }));
}

export function startOffsetOptions(current: number): Option[] {
  return offsetOptions(START_OFFSETS, current);
}

export function endOffsetOptions(current: number): Option[] {
  return offsetOptions(END_OFFSETS, current, 'The time of the run');
}

/** Role names the API refused as taken, so the role field can say so. */
export interface LogStepCheck {
  refusedRoleNames: ReadonlySet<string>;
}

export function validateLogStep(
  values: LogAlarmValues,
  { refusedRoleNames }: LogStepCheck = { refusedRoleNames: new Set() },
): LogStepErrors {
  const errors: LogStepErrors = {};
  if (values.logGroupNames.length === 0) {
    errors.logGroups = 'Choose at least one log group.';
  } else if (values.logGroupNames.length > MAX_LOG_GROUPS) {
    errors.logGroups = `A log alarm can query up to ${MAX_LOG_GROUPS} log groups.`;
  }
  const query = values.queryString.trim();
  if (!query) {
    errors.query = 'Enter a query.';
  } else if (query.length > MAX_QUERY_LENGTH) {
    errors.query = `Queries can be up to ${MAX_QUERY_LENGTH} characters long.`;
  } else if (STATS_COMMAND_PATTERN.test(query)) {
    errors.query =
      'Remove the stats command. The alarm aggregates the matching log events itself with the aggregation below.';
  }
  const aggregation = values.aggregationExpression.trim();
  if (!aggregation) {
    errors.aggregation = 'Enter an aggregation such as count(*).';
  } else if (aggregation.length > MAX_AGGREGATION_LENGTH) {
    errors.aggregation = `Aggregations can be up to ${MAX_AGGREGATION_LENGTH} characters long.`;
  }
  if (values.endTimeOffset >= values.startTimeOffset) {
    errors.timeRange = 'The time range must end after it starts.';
  }
  const role = values.role;
  if (role.mode === 'new' && refusedRoleNames.has(role.roleName)) {
    errors.role = `A role named ${role.roleName} already exists. Choose it as an existing role or enter another name.`;
  } else {
    errors.role = serviceRoleError(role) ?? undefined;
  }
  return Object.fromEntries(
    Object.entries(errors).filter(([, message]) => message),
  ) as LogStepErrors;
}

export function toRoleChoice(role: ServiceRoleChoice): LogAlarmRoleChoice {
  return role.mode === 'new' ? { newRoleName: role.roleName } : { roleArn: role.roleArn ?? '' };
}
