import { EMPTY_VALUE } from '../../config';
import { changedFields } from '../../utils/changed-fields';
import { errorsOfChanges, reapplyFields } from '../../utils/edited-form';
import { formatRotationSchedule, formatWindowDuration } from './secretsmanager-format';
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

/** The fields that describe one schedule. */
const SCHEDULE_FIELDS = ['mode', 'timeUnit', 'every', 'expression'] as const;

/** The errors of what the user changed: the secret works with the rotation that it has. */
export function validateRotationEdit(opened: RotationDraft, draft: RotationDraft): RotationErrors {
  // Rotation needs a function, also when the user only turns it on
  if (draft.enabled && !draft.lambdaArn) return validateRotationDraft(draft);
  return errorsOfChanges(validateRotationDraft(draft), draft, opened, {
    every: SCHEDULE_FIELDS,
    expression: SCHEDULE_FIELDS,
  });
}

/** The schedule and its window, which belong together: 5 hours do not fit "every 4 hours". */
const RULES_FIELDS = [...SCHEDULE_FIELDS, 'windowHours'] as const;

/** The new stored rotation with what the user changed between `opened` and `current`. */
export function reapplyRotation(
  opened: RotationDraft,
  current: RotationDraft,
  reopened: RotationDraft,
): RotationDraft {
  const hasEdits = Object.keys(changedFields(opened, current)).length > 0;
  return {
    ...reapplyFields(opened, current, reopened, [RULES_FIELDS]),
    // Every other field takes effect only while rotation is on
    ...(hasEdits && { enabled: current.enabled }),
  };
}

/** The stored settings that the next save changes, such as "Rotation schedule: rate(5 days)". */
export function replacedRotation(
  rotation: SecretRotation,
  { lambdaArn, rules }: RotationInput,
): string[] {
  const schedule = formatRotationSchedule(rotation);
  const window = rotation.duration ? `, window ${formatWindowDuration(rotation.duration)}` : '';
  // Turning rotation on sends the function and the schedule also when they stay the same
  const stored = storedSchedule(rotation);
  const keepsRules =
    rules?.duration === (rotation.duration ?? undefined) &&
    rules?.scheduleExpression === stored?.scheduleExpression &&
    rules?.automaticallyAfterDays === stored?.automaticallyAfterDays;
  return [
    ...(rotation.enabled ? [] : ['Automatic rotation: off']),
    ...(rules && !keepsRules ? [`Rotation schedule: ${schedule}${window}`] : []),
    ...(lambdaArn === undefined || lambdaArn === rotation.lambdaArn
      ? []
      : [`Lambda rotation function: ${rotation.lambdaArn ?? EMPTY_VALUE}`]),
  ];
}

function storedSchedule(rotation: SecretRotation): RotationInput['rules'] | null {
  if (rotation.scheduleExpression) return { scheduleExpression: rotation.scheduleExpression };
  if (rotation.automaticallyAfterDays === null) return null;
  return { automaticallyAfterDays: rotation.automaticallyAfterDays };
}

/**
 * The RotateSecret input for an edited rotation that is on, or null when nothing was changed. The
 * function and the rules are left out when they stay, unless the save turns rotation on: that is a
 * decision on all that the form shows. An untouched schedule goes back as it is stored when only
 * its window changed, as the rules are replaced together.
 */
export function toRotationChanges(
  rotation: SecretRotation,
  opened: RotationDraft,
  draft: RotationDraft,
): RotationInput | null {
  if (Object.keys(changedFields(opened, draft)).length === 0) return null;
  const input = toRotationInput(draft);
  const isScheduleChanged = scheduleExpressionOf(opened) !== scheduleExpressionOf(draft);
  const isWindowChanged = opened.windowHours !== draft.windowHours;
  const isTurnedOn = !opened.enabled;
  const stored = storedSchedule(rotation);
  const { enabled, lambdaArn, automaticallyAfterDays, scheduleExpression, duration } = rotation;
  return {
    ...((draft.lambdaArn !== opened.lambdaArn || isTurnedOn) && { lambdaArn: draft.lambdaArn }),
    ...((isScheduleChanged || isWindowChanged || isTurnedOn || !stored) && {
      rules:
        isScheduleChanged || !stored
          ? input.rules
          : { ...stored, ...(input.rules?.duration && { duration: input.rules.duration }) },
    }),
    rotateImmediately: draft.rotateImmediately,
    loaded: { enabled, lambdaArn, automaticallyAfterDays, scheduleExpression, duration },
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
