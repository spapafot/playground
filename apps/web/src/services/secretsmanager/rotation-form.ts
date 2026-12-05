import { EMPTY_VALUE } from '../../config';
import type { RotationInput, SecretRotation } from './secretsmanager-types';

export type ScheduleMode = 'builder' | 'expression';
export type TimeUnit = 'hours' | 'days';

/** The step 3 fields (and the Edit rotation modal) while they are being edited. */
export interface RotationDraft {
  enabled: boolean;
  mode: ScheduleMode;
  timeUnit: TimeUnit;
  /** The number of time units between rotations, as typed. */
  every: string;
  expression: string;
  /** Window duration in hours, as typed; empty for none. */
  windowHours: string;
  rotateImmediately: boolean;
  lambdaArn: string;
}

export interface RotationErrors {
  every?: string;
  expression?: string;
  windowHours?: string;
  lambdaArn?: string;
}

// Secrets Manager's limits (probed: rate() faster than 4 hours is refused)
const MIN_HOURS = 4;
const MAX_HOURS = 23;
const MIN_DAYS = 1;
const MAX_DAYS = 1000;
const MIN_WINDOW_HOURS = 1;
const MAX_WINDOW_HOURS = 24;
const WHOLE_NUMBER = /^\d+$/;
const RATE_EXPRESSION = /^rate\((\d+) (hours?|days?)\)$/;
const SCHEDULE_EXPRESSION = /^(rate|cron)\(.+\)$/;
const DURATION = /^(\d+)h$/;

export function defaultRotationDraft(): RotationDraft {
  return {
    enabled: false,
    mode: 'builder',
    // The captured default: every 23 hours
    timeUnit: 'hours',
    every: '23',
    expression: '',
    windowHours: '',
    rotateImmediately: true,
    lambdaArn: '',
  };
}

/** The fields for a secret's current rotation: rate() and day counts fill the builder. */
export function draftFromRotation(rotation: SecretRotation): RotationDraft {
  const draft: RotationDraft = {
    ...defaultRotationDraft(),
    enabled: rotation.enabled,
    lambdaArn: rotation.lambdaArn ?? '',
    windowHours: DURATION.exec(rotation.duration ?? '')?.[1] ?? '',
    // Turning rotation back on in the modal should not rotate at once unless asked
    rotateImmediately: false,
  };
  if (rotation.automaticallyAfterDays !== null) {
    return { ...draft, timeUnit: 'days', every: String(rotation.automaticallyAfterDays) };
  }
  const rate = RATE_EXPRESSION.exec(rotation.scheduleExpression ?? '');
  if (rate) {
    return {
      ...draft,
      timeUnit: rate[2]?.startsWith('hour') ? 'hours' : 'days',
      every: rate[1] ?? '',
    };
  }
  if (rotation.scheduleExpression) {
    return { ...draft, mode: 'expression', expression: rotation.scheduleExpression };
  }
  return draft;
}

function validateEvery(draft: RotationDraft): string | undefined {
  if (!WHOLE_NUMBER.test(draft.every)) return 'Enter a whole number.';
  const every = Number(draft.every);
  if (draft.timeUnit === 'hours' && (every < MIN_HOURS || every > MAX_HOURS)) {
    return `Enter a number from ${MIN_HOURS} to ${MAX_HOURS} hours.`;
  }
  if (draft.timeUnit === 'days' && (every < MIN_DAYS || every > MAX_DAYS)) {
    return `Enter a number from ${MIN_DAYS} to ${MAX_DAYS} days.`;
  }
  return undefined;
}

/** Errors only while rotation is on; everything is optional when it is off. */
export function validateRotationDraft(draft: RotationDraft): RotationErrors {
  if (!draft.enabled) return {};
  const errors: RotationErrors = {};
  if (draft.mode === 'builder') {
    const everyError = validateEvery(draft);
    if (everyError) errors.every = everyError;
  } else if (!SCHEDULE_EXPRESSION.test(draft.expression.trim())) {
    errors.expression = 'Enter a rate() or cron() expression.';
  }
  if (draft.windowHours !== '') {
    const hours = Number(draft.windowHours);
    if (
      !WHOLE_NUMBER.test(draft.windowHours) ||
      hours < MIN_WINDOW_HOURS ||
      hours > MAX_WINDOW_HOURS
    ) {
      errors.windowHours = `Enter a number of hours from ${MIN_WINDOW_HOURS} to ${MAX_WINDOW_HOURS}.`;
    }
  }
  if (!draft.lambdaArn) errors.lambdaArn = 'Choose a Lambda rotation function.';
  return errors;
}

export function hasRotationErrors(errors: RotationErrors): boolean {
  return Object.values(errors).some(Boolean);
}

/** The schedule expression the draft stands for, for example "rate(4 hours)". */
export function scheduleExpressionOf(draft: RotationDraft): string {
  if (draft.mode === 'expression') return draft.expression.trim();
  const every = Number(draft.every);
  const unit = draft.timeUnit === 'hours' ? 'hour' : 'day';
  return `rate(${every} ${unit}${every === 1 ? '' : 's'})`;
}

/** The RotateSecret input for a draft that is on and valid. */
export function toRotationInput(draft: RotationDraft): RotationInput {
  return {
    lambdaArn: draft.lambdaArn,
    rules: {
      scheduleExpression: scheduleExpressionOf(draft),
      ...(draft.windowHours !== '' && { duration: `${Number(draft.windowHours)}h` }),
    },
    rotateImmediately: draft.rotateImmediately,
  };
}

/** The review's "Rotation schedule" value: "rate(4 hours), window 2 hours", or "-". */
export function formatRotationDraftSchedule(draft: RotationDraft): string {
  if (!draft.enabled) return EMPTY_VALUE;
  const expression = scheduleExpressionOf(draft);
  if (draft.windowHours === '') return expression;
  const hours = Number(draft.windowHours);
  return `${expression}, window ${hours} hour${hours === 1 ? '' : 's'}`;
}
