import { reapplyFields } from '../../../utils/edited-form';
import { arnError } from './arn-error';

const SECONDS_PER_MINUTE = 60;
const MINUTES_PER_HOUR = 60;
const MAX_AGE_MINUTES = 24 * MINUTES_PER_HOUR;
const MAX_RETRY_ATTEMPTS = 185;
const WHOLE_NUMBER_PATTERN = /^\d+$/;

/** The retry policy and the dead-letter queue, which rules and schedules share. */
export interface DeliverySettings {
  maximumRetryAttempts: number;
  maximumEventAgeInSeconds: number;
  deadLetterQueueArn: string | null;
}

export interface DeliverySettingsDraft {
  ageHours: string;
  ageMinutes: string;
  retryAttempts: string;
  usesDeadLetterQueue: boolean;
  deadLetterQueueArn: string;
}

export interface DeliverySettingsErrors {
  age?: string;
  retryAttempts?: string;
  deadLetterQueueArn?: string;
}

/** The defaults of EventBridge: 24 hours and 185 attempts. */
export const DEFAULT_DELIVERY_SETTINGS: DeliverySettingsDraft = {
  ageHours: '24',
  ageMinutes: '0',
  retryAttempts: String(MAX_RETRY_ATTEMPTS),
  usesDeadLetterQueue: false,
  deadLetterQueueArn: '',
};

export function deliverySettingsToDraft(settings: DeliverySettings): DeliverySettingsDraft {
  const ageMinutes = Math.floor(settings.maximumEventAgeInSeconds / SECONDS_PER_MINUTE);
  return {
    ageHours: String(Math.floor(ageMinutes / MINUTES_PER_HOUR)),
    ageMinutes: String(ageMinutes % MINUTES_PER_HOUR),
    retryAttempts: String(settings.maximumRetryAttempts),
    usesDeadLetterQueue: settings.deadLetterQueueArn !== null,
    deadLetterQueueArn: settings.deadLetterQueueArn ?? '',
  };
}

/** Null when one of the two parts is not a whole number. */
function readAgeMinutes({ ageHours, ageMinutes }: DeliverySettingsDraft): number | null {
  const parts = [ageHours.trim() || '0', ageMinutes.trim() || '0'];
  if (!parts.every((part) => WHOLE_NUMBER_PATTERN.test(part))) return null;
  return Number(parts[0]) * MINUTES_PER_HOUR + Number(parts[1]);
}

export function validateDeliverySettings(draft: DeliverySettingsDraft): DeliverySettingsErrors {
  const errors: DeliverySettingsErrors = {};
  const age = readAgeMinutes(draft);
  if (age === null || age < 1 || age > MAX_AGE_MINUTES) {
    errors.age = 'Enter a time from 1 minute to 24 hours.';
  }
  const attempts = draft.retryAttempts.trim();
  if (!WHOLE_NUMBER_PATTERN.test(attempts) || Number(attempts) > MAX_RETRY_ATTEMPTS) {
    errors.retryAttempts = `Enter a whole number from 0 to ${MAX_RETRY_ATTEMPTS}.`;
  }
  if (draft.usesDeadLetterQueue) {
    const queueError = arnError(draft.deadLetterQueueArn, 'Choose a queue or enter its ARN.');
    if (queueError) errors.deadLetterQueueArn = queueError;
  }
  return errors;
}

/** The user's changes, put into the settings as somebody else saved them meanwhile. */
export function reapplyDeliveryEdits(
  opened: DeliverySettingsDraft,
  current: DeliverySettingsDraft,
  reopened: DeliverySettingsDraft,
): DeliverySettingsDraft {
  return reapplyFields(opened, current, reopened, [
    ['ageHours', 'ageMinutes'],
    ['usesDeadLetterQueue', 'deadLetterQueueArn'],
  ]);
}

/** Call it only with a draft that has no errors. */
export function buildDeliverySettings(draft: DeliverySettingsDraft): {
  maximumRetryAttempts: number;
  maximumEventAgeInSeconds: number;
  deadLetterQueueArn?: string;
} {
  return {
    maximumRetryAttempts: Number(draft.retryAttempts.trim()),
    maximumEventAgeInSeconds: (readAgeMinutes(draft) ?? 0) * SECONDS_PER_MINUTE,
    ...(draft.usesDeadLetterQueue ? { deadLetterQueueArn: draft.deadLetterQueueArn.trim() } : {}),
  };
}

/** For example "24 hours" or "1 hour 30 minutes". */
export function formatEventAge(seconds: number): string {
  const minutes = Math.floor(seconds / SECONDS_PER_MINUTE);
  const part = (value: number, unit: string) =>
    value === 0 ? [] : [`${value} ${unit}${value === 1 ? '' : 's'}`];
  return (
    [
      ...part(Math.floor(minutes / MINUTES_PER_HOUR), 'hour'),
      ...part(minutes % MINUTES_PER_HOUR, 'minute'),
    ].join(' ') || `${seconds} seconds`
  );
}
