import {
  EMPTY_DATE_TIME,
  fromIso,
  isDateTimeComplete,
  isDateTimeEmpty,
  type DateTimeValue,
} from '../../../../components/date-time-value';
import {
  errorsOfChanges,
  type FieldTexts,
  keepStored,
  reapplyFields,
} from '../../../../utils/edited-form';
import type {
  AlarmEdit,
  CreateMuteRuleInput,
  MuteRuleDetail,
  MuteRuleSettings,
  MuteRuleSummary,
} from '../alarms-types';

const MAX_NAME_LENGTH = 255;
const MAX_DESCRIPTION_LENGTH = 1024;
const MAX_TARGET_ALARMS = 100;
const CRON_FIELD_COUNT = 5;
const WHOLE_NUMBER_PATTERN = /^\d+$/;
const MINUTES_PER_HOUR = 60;
const MINUTES_PER_DAY = 1440;
/** CloudWatch mutes for at least a minute and at most 15 days. */
const MAX_DURATION_MINUTES = 15 * MINUTES_PER_DAY;
const DEFAULT_TIMEZONE = 'UTC';
/** "hh:mm" of an "hh:mm:ss" time; mute rules take whole minutes. */
const MINUTE_LENGTH = 'hh:mm'.length;
const ZERO_SECONDS = ':00';

export type ScheduleType = 'recurring' | 'one-time';
export type DurationUnit = 'minutes' | 'hours' | 'days';

export const DURATION_UNIT_OPTIONS: readonly { value: DurationUnit; label: string }[] = [
  { value: 'minutes', label: 'Minutes' },
  { value: 'hours', label: 'Hours' },
  { value: 'days', label: 'Days' },
];

const MINUTES_PER_UNIT: Readonly<Record<DurationUnit, number>> = {
  minutes: 1,
  hours: MINUTES_PER_HOUR,
  days: MINUTES_PER_DAY,
};

export interface MuteRuleValues {
  name: string;
  description: string;
  scheduleType: ScheduleType;
  /** The five cron fields, without "cron(" and ")". */
  cronFields: string;
  /** When a one-time rule starts, in the rule's time zone. */
  startsAt: DateTimeValue;
  durationText: string;
  durationUnit: DurationUnit;
  timezone: string;
  /** Recurring rules only, in UTC. */
  startDate: DateTimeValue;
  expireDate: DateTimeValue;
  alarmNames: string[];
}

export type MuteRuleErrors = Partial<
  Record<
    | 'name'
    | 'description'
    | 'cronFields'
    | 'startsAt'
    | 'duration'
    | 'startDate'
    | 'expireDate'
    | 'alarmNames',
    string
  >
>;

export function createMuteRuleValues(): MuteRuleValues {
  return {
    name: '',
    description: '',
    scheduleType: 'recurring',
    cronFields: '',
    startsAt: EMPTY_DATE_TIME,
    durationText: '1',
    durationUnit: 'hours',
    timezone: DEFAULT_TIMEZONE,
    startDate: EMPTY_DATE_TIME,
    expireDate: EMPTY_DATE_TIME,
    alarmNames: [],
  };
}

/** Every IANA zone the browser knows, UTC first. */
export function timeZoneNames(): string[] {
  const zones = Intl.supportedValuesOf('timeZone').filter((zone) => zone !== DEFAULT_TIMEZONE);
  return [DEFAULT_TIMEZONE, ...zones];
}

function hasSeconds({ time }: DateTimeValue): boolean {
  return time.length > MINUTE_LENGTH && time.slice(MINUTE_LENGTH) !== ZERO_SECONDS;
}

/** "2026-12-24T18:00", the minute a DateTimeValue names. */
function toMinute({ date, time }: DateTimeValue): string {
  return `${date}T${time.slice(0, MINUTE_LENGTH)}`;
}

function durationMinutes(values: MuteRuleValues): number | null {
  const text = values.durationText.trim();
  if (!WHOLE_NUMBER_PATTERN.test(text)) return null;
  return Number(text) * MINUTES_PER_UNIT[values.durationUnit];
}

function dateError(value: DateTimeValue, label: string): string | undefined {
  if (isDateTimeEmpty(value)) return undefined;
  if (!isDateTimeComplete(value)) return `Enter both a date and a time for the ${label}.`;
  return hasSeconds(value) ? 'Mute rules take whole minutes. Set the seconds to 00.' : undefined;
}

/** What is wrong with an edit. A stored value that the user left alone blocks no other change. */
export function validateMuteRuleEdit(
  values: MuteRuleValues,
  opened: MuteRuleValues,
): MuteRuleErrors {
  return errorsOfChanges(validateMuteRule(values, []), values, opened, {
    cronFields: ['scheduleType', 'cronFields'],
    startsAt: ['scheduleType', 'startsAt'],
    duration: ['durationText', 'durationUnit'],
    startDate: ['scheduleType', 'startDate'],
    expireDate: ['scheduleType', 'startDate', 'expireDate'],
  });
}

export function validateMuteRule(
  values: MuteRuleValues,
  existingRules: readonly MuteRuleSummary[],
): MuteRuleErrors {
  const errors: MuteRuleErrors = {};
  const name = values.name.trim();
  if (!name) {
    errors.name = 'Enter a mute rule name.';
  } else if (name.length > MAX_NAME_LENGTH) {
    errors.name = `Mute rule names can be up to ${MAX_NAME_LENGTH} characters long.`;
  } else if (existingRules.some((rule) => rule.name === name)) {
    errors.name = `A mute rule named ${name} already exists. Enter another name.`;
  }
  if (values.description.length > MAX_DESCRIPTION_LENGTH) {
    errors.description = `Descriptions can be up to ${MAX_DESCRIPTION_LENGTH} characters long.`;
  }
  if (values.scheduleType === 'recurring') {
    if (values.cronFields.trim().split(/\s+/).length !== CRON_FIELD_COUNT) {
      errors.cronFields =
        'Enter five fields: minute, hour, day of month, month and day of the week.';
    }
    errors.startDate = dateError(values.startDate, 'start date');
    errors.expireDate = dateError(values.expireDate, 'expire date');
    if (
      !errors.startDate &&
      !errors.expireDate &&
      isDateTimeComplete(values.startDate) &&
      isDateTimeComplete(values.expireDate) &&
      toMinute(values.expireDate) <= toMinute(values.startDate)
    ) {
      errors.expireDate = 'The expire date must be after the start date.';
    }
  } else if (!isDateTimeComplete(values.startsAt)) {
    errors.startsAt = 'Enter the date and time the mute starts.';
  } else if (hasSeconds(values.startsAt)) {
    errors.startsAt = 'Mute rules take whole minutes. Set the seconds to 00.';
  }
  const minutes = durationMinutes(values);
  if (minutes === null || minutes < 1 || minutes > MAX_DURATION_MINUTES) {
    errors.duration = 'Enter a duration from 1 minute to 15 days.';
  }
  if (values.alarmNames.length === 0) {
    errors.alarmNames = 'Choose at least one alarm.';
  } else if (values.alarmNames.length > MAX_TARGET_ALARMS) {
    errors.alarmNames = `A mute rule can target up to ${MAX_TARGET_ALARMS} alarms.`;
  }
  return Object.fromEntries(Object.entries(errors).filter(([, message]) => message));
}

function toIsoDuration(values: MuteRuleValues): string {
  const amount = values.durationText.trim();
  if (values.durationUnit === 'days') return `P${amount}D`;
  return values.durationUnit === 'hours' ? `PT${amount}H` : `PT${amount}M`;
}

function toUtcInstant(value: DateTimeValue): string | undefined {
  return isDateTimeComplete(value) ? `${toMinute(value)}:00Z` : undefined;
}

/** Every setting but the name, as an edit sends them. Call once validated. */
export function toMuteRuleSettings(values: MuteRuleValues): MuteRuleSettings {
  const description = values.description.trim();
  const isRecurring = values.scheduleType === 'recurring';
  const startDate = isRecurring ? toUtcInstant(values.startDate) : undefined;
  const expireDate = isRecurring ? toUtcInstant(values.expireDate) : undefined;
  return {
    ...(description ? { description } : {}),
    expression: isRecurring
      ? `cron(${values.cronFields.trim().split(/\s+/).join(' ')})`
      : `at(${toMinute(values.startsAt)})`,
    duration: toIsoDuration(values),
    timezone: values.timezone,
    alarmNames: values.alarmNames,
    ...(startDate ? { startDate } : {}),
    ...(expireDate ? { expireDate } : {}),
  };
}

/** Call once validated. */
export function toCreateMuteRuleInput(values: MuteRuleValues): CreateMuteRuleInput {
  return { name: values.name.trim(), ...toMuteRuleSettings(values) };
}

const ISO_DURATION_PATTERN = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/;
const CRON_EXPRESSION_PATTERN = /^cron\((.*)\)$/;
const AT_EXPRESSION_PATTERN = /^at\((\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})\)$/;

/** The duration in the largest unit that holds it whole; empty for one with seconds. */
function durationValues(
  isoDuration: string,
): Pick<MuteRuleValues, 'durationText' | 'durationUnit'> {
  const match = ISO_DURATION_PATTERN.exec(isoDuration);
  const [, days = '0', hours = '0', minutes = '0', seconds = '0'] = match ?? [];
  if (!match || Number(seconds) > 0) return { durationText: '', durationUnit: 'hours' };
  const total = Number(days) * MINUTES_PER_DAY + Number(hours) * MINUTES_PER_HOUR + Number(minutes);
  const unit: DurationUnit =
    total % MINUTES_PER_DAY === 0 ? 'days' : total % MINUTES_PER_HOUR === 0 ? 'hours' : 'minutes';
  return { durationText: String(total / MINUTES_PER_UNIT[unit]), durationUnit: unit };
}

/** The form values of a saved rule, for editing it. */
export function muteRuleValuesFrom(rule: MuteRuleDetail): MuteRuleValues {
  const oneTime = AT_EXPRESSION_PATTERN.exec(rule.expression);
  const cron = CRON_EXPRESSION_PATTERN.exec(rule.expression);
  return {
    name: rule.name,
    description: rule.description ?? '',
    scheduleType: oneTime ? 'one-time' : 'recurring',
    cronFields: cron?.[1]?.trim() ?? '',
    startsAt: oneTime
      ? { date: oneTime[1] ?? '', time: `${oneTime[2] ?? ''}${ZERO_SECONDS}` }
      : EMPTY_DATE_TIME,
    ...durationValues(rule.duration),
    timezone: rule.timezone || DEFAULT_TIMEZONE,
    startDate: fromIso(rule.startDate),
    expireDate: fromIso(rule.expireDate),
    alarmNames: rule.alarmNames,
  };
}

/** They say together when the rule mutes: the hours of the expression are in the time zone. */
const SCHEDULE_FIELDS = [
  'scheduleType',
  'cronFields',
  'startsAt',
  'startDate',
  'expireDate',
  'durationText',
  'durationUnit',
  'timezone',
] as const satisfies readonly (keyof MuteRuleValues)[];

/** The user's changes, put into the rule as somebody else saved it meanwhile. */
export function reapplyMuteRuleEdits(
  opened: MuteRuleValues,
  current: MuteRuleValues,
  reopened: MuteRuleValues,
): MuteRuleValues {
  return reapplyFields(opened, current, reopened, [SCHEDULE_FIELDS]);
}

/** What the fields say, to name the stored values that a save replaces. */
export function describeMuteRule(values: MuteRuleValues): FieldTexts {
  const isRecurring = values.scheduleType === 'recurring';
  const formatTyped = ({ date, time }: DateTimeValue) => `${date} ${time}`.trim();
  return {
    Description: values.description,
    'Cron expression': isRecurring ? values.cronFields : '',
    'Mute starts at': isRecurring ? '' : formatTyped(values.startsAt),
    Duration: `${values.durationText} ${values.durationUnit}`,
    'Time zone': values.timezone,
    'Start date': isRecurring ? formatTyped(values.startDate) : '',
    'Expire date': isRecurring ? formatTyped(values.expireDate) : '',
    Alarms: values.alarmNames.join(', '),
  };
}

/** The edit to save. `opened` are the values that `rule` filled the form with. */
export function buildMuteRuleEdit(
  values: MuteRuleValues,
  opened: MuteRuleValues,
  rule: MuteRuleDetail,
): AlarmEdit<MuteRuleSettings> {
  const loaded: MuteRuleSettings = {
    description: rule.description ?? undefined,
    expression: rule.expression,
    duration: rule.duration,
    timezone: rule.timezone || undefined,
    alarmNames: rule.alarmNames,
    startDate: rule.startDate ?? undefined,
    expireDate: rule.expireDate ?? undefined,
  };
  // The form writes a duration such as PT120M, and a date, in its own way
  return {
    settings: keepStored(loaded, toMuteRuleSettings(opened), toMuteRuleSettings(values)),
    loaded,
  };
}

const DURATION_PARTS = ['day', 'hour', 'minute', 'second'] as const;

/** "2 hours 30 minutes" for PT2H30M; the ISO text for a form this does not read. */
export function formatDuration(isoDuration: string): string {
  const match = ISO_DURATION_PATTERN.exec(isoDuration);
  if (!match) return isoDuration;
  const parts = DURATION_PARTS.flatMap((unit, index) => {
    const amount = Number(match[index + 1] ?? 0);
    return amount > 0 ? [`${amount} ${unit}${amount === 1 ? '' : 's'}`] : [];
  });
  return parts.length > 0 ? parts.join(' ') : isoDuration;
}

const STATUS_DISPLAY: Readonly<
  Record<string, { label: string; type: 'success' | 'pending' | 'stopped' }>
> = {
  ACTIVE: { label: 'Active', type: 'success' },
  SCHEDULED: { label: 'Scheduled', type: 'pending' },
  EXPIRED: { label: 'Expired', type: 'stopped' },
};

export function muteRuleStatusDisplay(status: string | null): {
  label: string;
  type: 'success' | 'pending' | 'stopped';
} {
  return STATUS_DISPLAY[status ?? ''] ?? { label: status ?? '-', type: 'pending' };
}

export function muteTypeLabel(muteType: string | null): string {
  if (muteType === 'recurring') return 'Recurring';
  if (muteType === 'one-time') return 'One time';
  return muteType ?? '-';
}
