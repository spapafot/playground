import {
  type DateTimeValue,
  EMPTY_DATE_TIME,
  isDateTimeComplete,
  isDateTimeEmpty,
} from '../../../components/date-time-value';
import {
  type ServiceRoleChoice,
  serviceRoleError,
  suggestRoleName,
} from '../../../components/service-role';
import { type FieldTexts, keepStored, reapplyFields } from '../../../utils/edited-form';
import {
  buildCron,
  buildRate,
  type CronFields,
  cronError,
  DEFAULT_CRON,
  DEFAULT_RATE,
  parseCron,
  parseRate,
  type Rate,
  rateError,
} from '../schedule-expression/schedule-expression';
import {
  buildDeliverySettings,
  DEFAULT_DELIVERY_SETTINGS,
  type DeliverySettingsDraft,
  type DeliverySettingsErrors,
  deliverySettingsToDraft,
  describeDelivery,
  validateDeliverySettings,
} from '../targets/delivery-settings';
import { keepStoredTarget } from '../targets/keep-stored-target';
import {
  buildScheduleTarget,
  describeScheduleTarget,
  EMPTY_SCHEDULE_TARGET,
  type ScheduleTargetDraft,
  scheduleTargetToDraft,
  storedScheduleTarget,
  validateScheduleTargetChanges,
} from './schedule-target-model';
import { formatRoleChoice } from '../service-roles/format-role-choice';
import type { ScheduleDetail, ScheduleEdit, ScheduleInput } from './scheduler-types';
import {
  browserTimeZone,
  buildOneTimeExpression,
  isoToZoned,
  parseOneTimeExpression,
  zonedToIso,
} from './time-zones';
import { customKeyError } from '../components/custom-key';

const NAME_PATTERN = /^[A-Za-z0-9._-]{1,64}$/;
const MAX_DESCRIPTION_LENGTH = 512;
export const ROLE_NAME_PREFIX = 'Amazon_EventBridge_Scheduler';
export const DEFAULT_GROUP_NAME = 'default';
/** The Select value for a schedule that runs exactly on time. */
export const FLEXIBLE_WINDOW_OFF = 'off';

export const SCHEDULE_NAME_CONSTRAINT =
  'Up to 64 letters, numbers, periods (.), hyphens (-) and underscores (_).';

export type SchedulePattern = 'cron' | 'rate' | 'one-time';

export interface ScheduleFormValues {
  name: string;
  description: string;
  groupName: string;
  pattern: SchedulePattern;
  runAt: DateTimeValue;
  cron: CronFields;
  rate: Rate;
  timeZone: string;
  flexibleWindow: string;
  startAt: DateTimeValue;
  endAt: DateTimeValue;
  target: ScheduleTargetDraft;
  enabled: boolean;
  deletesAfterCompletion: boolean;
  delivery: DeliverySettingsDraft;
  /** Whether "Customize encryption settings" is ticked. */
  usesCustomKey: boolean;
  kmsKeyArn: string;
  role: ServiceRoleChoice;
}

export interface SchedulePatternErrors {
  name?: string;
  description?: string;
  groupName?: string;
  runAt?: string;
  cron?: string;
  rate?: string;
  flexibleWindow?: string;
  startAt?: string;
  endAt?: string;
}

export interface ScheduleSettingsErrors {
  delivery: DeliverySettingsErrors;
  kmsKey?: string;
  role: string | null;
}

export function createScheduleFormValues(groupName = DEFAULT_GROUP_NAME): ScheduleFormValues {
  return {
    name: '',
    description: '',
    groupName,
    pattern: 'cron',
    runAt: EMPTY_DATE_TIME,
    cron: { ...DEFAULT_CRON },
    rate: { ...DEFAULT_RATE },
    timeZone: browserTimeZone(),
    flexibleWindow: '',
    startAt: EMPTY_DATE_TIME,
    endAt: EMPTY_DATE_TIME,
    target: EMPTY_SCHEDULE_TARGET,
    enabled: true,
    deletesAfterCompletion: false,
    delivery: DEFAULT_DELIVERY_SETTINGS,
    usesCustomKey: false,
    kmsKeyArn: '',
    role: { mode: 'new', roleName: suggestRoleName(ROLE_NAME_PREFIX) },
  };
}

/** Prefills the form from an existing schedule for Edit schedule. */
export function scheduleToFormValues(schedule: ScheduleDetail): ScheduleFormValues {
  const runAt = parseOneTimeExpression(schedule.scheduleExpression);
  const rate = parseRate(schedule.scheduleExpression);
  return {
    ...createScheduleFormValues(schedule.groupName),
    name: schedule.name,
    description: schedule.description ?? '',
    pattern: runAt ? 'one-time' : rate ? 'rate' : 'cron',
    runAt: runAt ?? EMPTY_DATE_TIME,
    rate: rate ?? { ...DEFAULT_RATE },
    cron: parseCron(schedule.scheduleExpression) ?? { ...DEFAULT_CRON },
    timeZone: schedule.timeZone,
    flexibleWindow:
      schedule.flexibleWindowMinutes === null
        ? FLEXIBLE_WINDOW_OFF
        : String(schedule.flexibleWindowMinutes),
    startAt: isoToZoned(schedule.startAt, schedule.timeZone),
    endAt: isoToZoned(schedule.endAt, schedule.timeZone),
    target: scheduleTargetToDraft(schedule.target),
    enabled: schedule.state === 'ENABLED',
    deletesAfterCompletion: schedule.actionAfterCompletion === 'DELETE',
    delivery: deliverySettingsToDraft(schedule.target),
    usesCustomKey: Boolean(schedule.kmsKeyArn),
    kmsKeyArn: schedule.kmsKeyArn ?? '',
    role: { mode: 'existing', roleArn: schedule.target.roleArn },
  };
}

/** The user's changes, put into the schedule as somebody else saved it meanwhile. */
export function reapplyScheduleEdits(
  opened: ScheduleFormValues,
  current: ScheduleFormValues,
  reopened: ScheduleFormValues,
): ScheduleFormValues {
  return reapplyFields(opened, current, reopened, [
    // The hours of the expression and the dates are in the time zone of the schedule
    ['pattern', 'runAt', 'cron', 'rate', 'timeZone', 'startAt', 'endAt'],
    // The role may call only the target, and the other settings are for it
    ['target', 'delivery', 'role'],
    ['usesCustomKey', 'kmsKeyArn'],
  ]);
}

function formatTyped({ date, time }: DateTimeValue): string {
  return `${date} ${time}`.trim();
}

/** What the fields say, to name the stored values that a save replaces. */
export function describeSchedule(values: ScheduleFormValues): FieldTexts {
  return {
    Description: values.description,
    'Schedule expression': buildScheduleExpression(values),
    'Time zone': values.timeZone,
    'Flexible time window':
      values.flexibleWindow === FLEXIBLE_WINDOW_OFF ? 'Off' : `${values.flexibleWindow} minutes`,
    'Start date and time': formatTyped(values.startAt),
    'End date and time': formatTyped(values.endAt),
    ...describeScheduleTarget(values.target),
    ...describeDelivery(values.delivery),
    'Schedule state': values.enabled ? 'Enabled' : 'Disabled',
    'Action after completion': values.deletesAfterCompletion ? 'Delete' : 'None',
    'AWS KMS key': values.kmsKeyArn || 'AWS owned key',
    'Execution role': formatRoleChoice(values.role),
  };
}

export function buildScheduleExpression(values: ScheduleFormValues): string {
  if (values.pattern === 'one-time') return buildOneTimeExpression(values.runAt);
  return values.pattern === 'rate' ? buildRate(values.rate) : buildCron(values.cron);
}

function optionalDateError(value: DateTimeValue): string | undefined {
  return isDateTimeEmpty(value) || isDateTimeComplete(value)
    ? undefined
    : 'Enter both a date and a time.';
}

function timeframeErrors(values: ScheduleFormValues): SchedulePatternErrors {
  if (values.pattern === 'one-time') return {};
  const startAt = optionalDateError(values.startAt);
  const endAt = optionalDateError(values.endAt);
  if (startAt || endAt) return { startAt, endAt };
  if (isDateTimeEmpty(values.startAt) || isDateTimeEmpty(values.endAt)) return {};
  const isOrdered =
    zonedToIso(values.startAt, values.timeZone) < zonedToIso(values.endAt, values.timeZone);
  return isOrdered ? {} : { endAt: 'The end must be after the start.' };
}

export function validateSchedulePattern(values: ScheduleFormValues): SchedulePatternErrors {
  const errors = timeframeErrors(values);
  if (!NAME_PATTERN.test(values.name.trim())) {
    errors.name = `Enter a schedule name. ${SCHEDULE_NAME_CONSTRAINT}`;
  }
  if (values.description.length > MAX_DESCRIPTION_LENGTH) {
    errors.description = `Maximum ${MAX_DESCRIPTION_LENGTH} characters.`;
  }
  if (!values.groupName) errors.groupName = 'Choose a schedule group.';
  if (values.pattern === 'one-time' && !isDateTimeComplete(values.runAt)) {
    errors.runAt = 'Enter a date and a time.';
  }
  if (values.pattern === 'cron') errors.cron = cronError(values.cron);
  if (values.pattern === 'rate') errors.rate = rateError(values.rate);
  if (!values.flexibleWindow) errors.flexibleWindow = 'Choose a flexible time window, or Off.';
  return errors;
}

export function validateScheduleSettings(values: ScheduleFormValues): ScheduleSettingsErrors {
  return {
    delivery: validateDeliverySettings(values.delivery),
    kmsKey: customKeyError(values.usesCustomKey, values.kmsKeyArn),
    role: serviceRoleError(values.role),
  };
}

export const SCHEDULE_STEP = { pattern: 0, target: 1, settings: 2, review: 3 } as const;

function isFree(errors: object): boolean {
  return Object.values(errors).every((error) => error === undefined);
}

/** What a schedule holds since it was `opened` always passes. */
export function isScheduleStepValid(
  stepIndex: number,
  values: ScheduleFormValues,
  opened?: ScheduleFormValues,
): boolean {
  switch (stepIndex) {
    case SCHEDULE_STEP.pattern:
      return isFree(validateSchedulePattern(values));
    case SCHEDULE_STEP.target:
      return isFree(validateScheduleTargetChanges(values.target, opened?.target));
    case SCHEDULE_STEP.settings: {
      const errors = validateScheduleSettings(values);
      return errors.role === null && errors.kmsKey === undefined && isFree(errors.delivery);
    }
    default:
      return true;
  }
}

function timeframe(values: ScheduleFormValues): Pick<ScheduleInput, 'startAt' | 'endAt'> {
  // A one-time schedule has its date in the expression; AWS ignores a time frame for it
  if (values.pattern === 'one-time') return {};
  return {
    ...(isDateTimeEmpty(values.startAt)
      ? {}
      : { startAt: zonedToIso(values.startAt, values.timeZone) }),
    ...(isDateTimeEmpty(values.endAt) ? {} : { endAt: zonedToIso(values.endAt, values.timeZone) }),
  };
}

/** The request body for a valid form. The role is resolved before, because it may be new. */
export function buildScheduleInput(values: ScheduleFormValues, roleArn: string): ScheduleInput {
  const description = values.description.trim();
  const kmsKeyArn = values.kmsKeyArn.trim();
  return {
    ...(description ? { description } : {}),
    scheduleExpression: buildScheduleExpression(values),
    timeZone: values.timeZone,
    ...timeframe(values),
    flexibleWindowMinutes:
      values.flexibleWindow === FLEXIBLE_WINDOW_OFF ? null : Number(values.flexibleWindow),
    state: values.enabled ? 'ENABLED' : 'DISABLED',
    actionAfterCompletion: values.deletesAfterCompletion ? 'DELETE' : 'NONE',
    ...(kmsKeyArn ? { kmsKeyArn } : {}),
    target: {
      ...buildScheduleTarget(values.target),
      roleArn,
      ...buildDeliverySettings(values.delivery),
    },
  };
}

/** The settings of a stored schedule, in the shape that a save takes. */
function storedScheduleInput(schedule: ScheduleDetail): ScheduleInput {
  return {
    description: schedule.description ?? undefined,
    scheduleExpression: schedule.scheduleExpression,
    timeZone: schedule.timeZone,
    startAt: schedule.startAt ?? undefined,
    endAt: schedule.endAt ?? undefined,
    flexibleWindowMinutes: schedule.flexibleWindowMinutes,
    state: schedule.state,
    actionAfterCompletion: schedule.actionAfterCompletion,
    kmsKeyArn: schedule.kmsKeyArn ?? undefined,
    target: storedScheduleTarget(schedule.target),
  };
}

/** The edit that `input` makes. `opened` are the values that `schedule` filled the form with. */
export function buildScheduleEdit(
  input: ScheduleInput,
  opened: ScheduleFormValues,
  schedule: ScheduleDetail,
): ScheduleEdit {
  const loaded = storedScheduleInput(schedule);
  const openedInput = buildScheduleInput(opened, schedule.target.roleArn);
  return {
    input: {
      ...keepStored(loaded, openedInput, input),
      target: keepStoredTarget(loaded.target, openedInput.target, input.target),
    },
    loaded,
  };
}
