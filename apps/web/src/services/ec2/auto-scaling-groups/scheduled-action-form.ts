import {
  EMPTY_DATE_TIME,
  isDateTimeComplete,
  isDateTimeEmpty,
  type DateTimeValue,
} from '../../../components/date-time-value';
import { browserTimeZone, isoToZoned, zonedToIso } from '../../eventbridge/scheduler/time-zones';
import { parseWholeNumber, WHOLE_NUMBER_ERROR } from './asg-forms';
import type {
  ScheduledActionChanges,
  ScheduledActionInput,
  ScheduledActionSummary,
} from './auto-scaling-groups-types';

const MAX_NAME_LENGTH = 255;
/** Minute, hour, day of month, month and day of week. */
const CRON_PATTERN = /^\S+(\s+\S+){4}$/;
const INCOMPLETE_TIME_ERROR = 'Enter a date and a time.';

/** Runs once at the start time. */
export const ONCE = 'once';
/** A cron expression that the user types. */
export const CRON = 'cron';

/** The values of the presets are the cron expressions they stand for. */
export const RECURRENCE_OPTIONS = [
  { value: ONCE, label: 'Once' },
  { value: '*/5 * * * *', label: 'Every 5 minutes' },
  { value: '*/30 * * * *', label: 'Every 30 minutes' },
  { value: '0 * * * *', label: 'Every hour' },
  { value: '0 0 * * *', label: 'Every day' },
  { value: '0 0 * * Sun', label: 'Every week' },
  { value: CRON, label: 'Cron' },
];

export interface ScheduledActionDraft {
  name: string;
  desiredCapacity: string;
  minSize: string;
  maxSize: string;
  /** One of the values of RECURRENCE_OPTIONS. */
  recurrence: string;
  cronExpression: string;
  timeZone: string;
  /** Both are clock readings in the time zone of the form. */
  startAt: DateTimeValue;
  endAt: DateTimeValue;
}

export type ScheduledActionErrors = Partial<
  Record<
    'name' | 'desiredCapacity' | 'minSize' | 'maxSize' | 'cronExpression' | 'startAt' | 'endAt',
    string
  >
>;

export function createScheduledActionDraft(): ScheduledActionDraft {
  return {
    name: '',
    desiredCapacity: '',
    minSize: '',
    maxSize: '',
    recurrence: ONCE,
    cronExpression: '',
    timeZone: browserTimeZone(),
    startAt: EMPTY_DATE_TIME,
    endAt: EMPTY_DATE_TIME,
  };
}

function recurrenceOf(expression: string | null): string {
  if (!expression) return ONCE;
  return RECURRENCE_OPTIONS.some((option) => option.value === expression) ? expression : CRON;
}

export function toScheduledActionDraft(action: ScheduledActionSummary): ScheduledActionDraft {
  const timeZone = action.timeZone ?? 'UTC';
  const toText = (size: number | null) => (size === null ? '' : String(size));
  return {
    name: action.name,
    desiredCapacity: toText(action.desiredCapacity),
    minSize: toText(action.minSize),
    maxSize: toText(action.maxSize),
    recurrence: recurrenceOf(action.recurrence),
    cronExpression: action.recurrence ?? '',
    timeZone,
    startAt: isoToZoned(action.startTime, timeZone),
    endAt: isoToZoned(action.endTime, timeZone),
  };
}

function validateSizes(draft: ScheduledActionDraft): ScheduledActionErrors {
  const errors: ScheduledActionErrors = {};
  const sizes = ['desiredCapacity', 'minSize', 'maxSize'] as const;
  for (const size of sizes) {
    if (draft[size].trim() !== '' && parseWholeNumber(draft[size]) === null) {
      errors[size] = WHOLE_NUMBER_ERROR;
    }
  }
  if (sizes.every((size) => draft[size].trim() === '')) {
    errors.desiredCapacity = 'Enter at least one of desired capacity, min and max.';
  }
  const desired = parseWholeNumber(draft.desiredCapacity);
  const min = parseWholeNumber(draft.minSize);
  const max = parseWholeNumber(draft.maxSize);
  if (min !== null && max !== null && max < min) errors.maxSize = 'Max must not be less than min.';
  else if (desired !== null && max !== null && desired > max) {
    errors.desiredCapacity = 'Desired capacity must not be more than max.';
  } else if (desired !== null && min !== null && desired < min) {
    errors.desiredCapacity = 'Desired capacity must not be less than min.';
  }
  return errors;
}

function startInstant(draft: ScheduledActionDraft): string | undefined {
  return isDateTimeComplete(draft.startAt) ? zonedToIso(draft.startAt, draft.timeZone) : undefined;
}

function validateTimes(
  draft: ScheduledActionDraft,
  now: number,
  loaded: ScheduledActionDraft | undefined,
): ScheduledActionErrors {
  const errors: ScheduledActionErrors = {};
  const isOnce = draft.recurrence === ONCE;
  let start = now;
  if (isDateTimeEmpty(draft.startAt)) {
    if (isOnce) errors.startAt = 'Enter the date and time of the action.';
  } else if (!isDateTimeComplete(draft.startAt)) {
    errors.startAt = INCOMPLETE_TIME_ERROR;
  } else {
    start = Date.parse(zonedToIso(draft.startAt, draft.timeZone));
    // The start of a recurring action is its next run, which can pass while the page stays open
    const isUnchanged = loaded !== undefined && startInstant(loaded) === startInstant(draft);
    if (start <= now && !isUnchanged) errors.startAt = 'The start time must be in the future.';
  }
  if (isOnce || isDateTimeEmpty(draft.endAt)) return errors;
  if (!isDateTimeComplete(draft.endAt)) errors.endAt = INCOMPLETE_TIME_ERROR;
  else if (Date.parse(zonedToIso(draft.endAt, draft.timeZone)) <= start) {
    errors.endAt = 'The end time must be after the start time.';
  }
  return errors;
}

export function validateScheduledAction(
  draft: ScheduledActionDraft,
  existingNames: readonly string[],
  now: number,
  /** The action as the form loaded it, for an edit. */
  loaded?: ScheduledActionDraft,
): ScheduledActionErrors {
  const errors = { ...validateSizes(draft), ...validateTimes(draft, now, loaded) };
  const name = draft.name.trim();
  if (!name) errors.name = 'Enter a name for the scheduled action.';
  else if (name.length > MAX_NAME_LENGTH) {
    errors.name = 'The name must be no more than 255 characters.';
  } else if (existingNames.includes(name)) {
    errors.name = 'A scheduled action with this name already exists.';
  }
  if (draft.recurrence === CRON && !CRON_PATTERN.test(draft.cronExpression.trim())) {
    errors.cronExpression =
      'Enter five fields with spaces between them: minute, hour, day of month, month and day of week.';
  }
  return errors;
}

/** Call after validateScheduledAction found no errors. */
export function toScheduledActionInput(draft: ScheduledActionDraft): ScheduledActionInput {
  const isOnce = draft.recurrence === ONCE;
  const toInstant = (value: DateTimeValue) =>
    isDateTimeEmpty(value) ? undefined : zonedToIso(value, draft.timeZone);
  let recurrence: string | undefined;
  if (draft.recurrence === CRON) recurrence = draft.cronExpression.trim();
  else if (!isOnce) recurrence = draft.recurrence;
  return {
    name: draft.name.trim(),
    desiredCapacity: parseWholeNumber(draft.desiredCapacity) ?? undefined,
    minSize: parseWholeNumber(draft.minSize) ?? undefined,
    maxSize: parseWholeNumber(draft.maxSize) ?? undefined,
    recurrence,
    timeZone: draft.timeZone,
    startTime: toInstant(draft.startAt),
    endTime: isOnce ? undefined : toInstant(draft.endAt),
  };
}

/** Only the settings that differ from the loaded ones. The API keeps the others as they are now. */
export function toScheduledActionChanges(
  draft: ScheduledActionDraft,
  loadedDraft: ScheduledActionDraft,
): ScheduledActionChanges {
  const next = toScheduledActionInput(draft);
  const loaded = toScheduledActionInput(loadedDraft);
  const changes: ScheduledActionChanges = {};
  if (next.desiredCapacity !== loaded.desiredCapacity) {
    changes.desiredCapacity = next.desiredCapacity ?? null;
  }
  if (next.minSize !== loaded.minSize) changes.minSize = next.minSize ?? null;
  if (next.maxSize !== loaded.maxSize) changes.maxSize = next.maxSize ?? null;
  if (next.recurrence !== loaded.recurrence) changes.recurrence = next.recurrence ?? null;
  if (next.timeZone !== loaded.timeZone) changes.timeZone = next.timeZone;
  if (next.startTime !== loaded.startTime) changes.startTime = next.startTime ?? null;
  if (next.endTime !== loaded.endTime) changes.endTime = next.endTime ?? null;
  return changes;
}
