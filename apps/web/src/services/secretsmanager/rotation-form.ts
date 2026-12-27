import { EMPTY_VALUE } from '../../config';
import { changedFields } from '../../utils/changed-fields';
import { errorsOfChanges, type FieldTexts, reapplyFields } from '../../utils/edited-form';
import {
  builderExpression,
  builderFromExpression,
  defaultScheduleBuilder,
  type ScheduleBuilder,
  type ScheduleBuilderErrors,
  validateScheduleBuilder,
  windowError,
} from './rotation-schedule';
import type { RotationInput, SecretRotation } from './secretsmanager-types';

export type ScheduleMode = 'builder' | 'expression';

/** The step 3 fields (and the Edit rotation modal) while they are being edited. */
export interface RotationDraft extends ScheduleBuilder {
  enabled: boolean;
  mode: ScheduleMode;
  expression: string;
  /** Window duration in hours, as typed; empty for none. */
  windowHours: string;
  rotateImmediately: boolean;
  lambdaArn: string;
}

export interface RotationErrors extends ScheduleBuilderErrors {
  expression?: string;
  windowHours?: string;
  lambdaArn?: string;
}

const MIN_WINDOW_HOURS = 1;
const MAX_WINDOW_HOURS = 24;
const WHOLE_NUMBER = /^\d+$/;
const SCHEDULE_EXPRESSION = /^(rate|cron)\(.+\)$/;
const DURATION = /^(\d+)h$/;

export function defaultRotationDraft(): RotationDraft {
  return {
    ...defaultScheduleBuilder(),
    enabled: false,
    mode: 'builder',
    expression: '',
    windowHours: '',
    rotateImmediately: true,
    lambdaArn: '',
  };
}

/** The fields for a secret's current rotation, with its schedule in the builder if it fits. */
export function draftFromRotation(rotation: SecretRotation): RotationDraft {
  const draft: RotationDraft = {
    ...defaultRotationDraft(),
    enabled: rotation.enabled,
    lambdaArn: rotation.lambdaArn ?? '',
    windowHours: DURATION.exec(rotation.duration ?? '')?.[1] ?? '',
    // Turning rotation back on in the modal should not rotate at once unless asked
    rotateImmediately: false,
  };
  const { automaticallyAfterDays, scheduleExpression } = rotation;
  // First the expression: Secrets Manager answers a day count next to a cron() too
  if (scheduleExpression) {
    const builder = builderFromExpression(scheduleExpression);
    if (builder) return { ...draft, ...builder };
    return { ...draft, mode: 'expression', expression: scheduleExpression };
  }
  if (automaticallyAfterDays === null) return draft;
  return { ...draft, timeUnit: 'days', every: String(automaticallyAfterDays) };
}

function validateWindow(draft: RotationDraft): string | undefined {
  if (draft.windowHours === '') return undefined;
  const hours = Number(draft.windowHours);
  if (
    !WHOLE_NUMBER.test(draft.windowHours) ||
    hours < MIN_WINDOW_HOURS ||
    hours > MAX_WINDOW_HOURS
  ) {
    return `Enter a number of hours from ${MIN_WINDOW_HOURS} to ${MAX_WINDOW_HOURS}.`;
  }
  return windowError(scheduleExpressionOf(draft), hours);
}

/** Errors only while rotation is on; everything is optional when it is off. */
export function validateRotationDraft(draft: RotationDraft): RotationErrors {
  if (!draft.enabled) return {};
  const errors: RotationErrors = draft.mode === 'builder' ? validateScheduleBuilder(draft) : {};
  if (draft.mode === 'expression' && !SCHEDULE_EXPRESSION.test(draft.expression.trim())) {
    errors.expression = 'Enter a rate() or cron() expression.';
  }
  const windowHoursError = validateWindow(draft);
  if (windowHoursError) errors.windowHours = windowHoursError;
  if (!draft.lambdaArn) errors.lambdaArn = 'Choose a Lambda rotation function.';
  return errors;
}

export function hasRotationErrors(errors: RotationErrors): boolean {
  return Object.values(errors).some(Boolean);
}

/** The schedule expression the draft stands for, for example "rate(4 hours)". */
export function scheduleExpressionOf(draft: RotationDraft): string {
  return draft.mode === 'expression' ? draft.expression.trim() : builderExpression(draft);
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
const SCHEDULE_FIELDS = [
  'mode',
  'timeUnit',
  'every',
  'weekdays',
  'everyMonths',
  'monthDay',
  'startHour',
  'expression',
] as const;

/** The schedule and its window, which belong together: 5 hours do not fit "every 4 hours". */
const RULES_FIELDS = [...SCHEDULE_FIELDS, 'windowHours'] as const;

/** The errors of what the user changed: the secret works with the rotation that it has. */
export function validateRotationEdit(opened: RotationDraft, draft: RotationDraft): RotationErrors {
  // Rotation needs a function, also when the user only turns it on
  if (draft.enabled && !draft.lambdaArn) return validateRotationDraft(draft);
  return errorsOfChanges(validateRotationDraft(draft), draft, opened, {
    every: SCHEDULE_FIELDS,
    weekdays: SCHEDULE_FIELDS,
    expression: SCHEDULE_FIELDS,
    windowHours: RULES_FIELDS,
  });
}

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

/** What the fields say, for the alert that names the stored values which a save replaces. */
export function describeRotation(draft: RotationDraft): FieldTexts {
  return {
    'Automatic rotation': draft.enabled ? 'on' : 'off',
    'Rotation schedule': formatSchedule(draft),
    'Lambda rotation function': draft.lambdaArn,
  };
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

/** "rate(4 hours), window 2 hours" */
function formatSchedule(draft: RotationDraft): string {
  const expression = scheduleExpressionOf(draft);
  if (draft.windowHours === '') return expression;
  const hours = Number(draft.windowHours);
  return `${expression}, window ${hours} hour${hours === 1 ? '' : 's'}`;
}

/** The review's "Rotation schedule" value: the schedule, or "-" while rotation is off. */
export function formatRotationDraftSchedule(draft: RotationDraft): string {
  return draft.enabled ? formatSchedule(draft) : EMPTY_VALUE;
}
