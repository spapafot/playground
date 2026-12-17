import type { DurableSettings } from '../lambda-types';

const SECONDS_PER_MINUTE = 60;
const MAX_TIMEOUT_DAYS = 366;
const MINUTES_PER_DAY = 1440;
const MAX_TIMEOUT_MINUTES = MAX_TIMEOUT_DAYS * MINUTES_PER_DAY;
const MAX_RETENTION_DAYS = 90;

/** The durable execution fields as typed. */
export interface DurableDraft {
  timeoutMinutes: string;
  retentionDays: string;
}

export interface DurableErrors {
  timeoutMinutes?: string;
  retentionDays?: string;
}

export const DEFAULT_DURABLE: DurableDraft = { timeoutMinutes: '60', retentionDays: '14' };

function validateWholeNumber(text: string, max: number): string | undefined {
  const value = Number(text);
  const isValid = text.trim() !== '' && Number.isInteger(value) && value >= 1 && value <= max;
  return isValid ? undefined : `Enter a whole number from 1 to ${max}.`;
}

export function validateDurable(draft: DurableDraft): DurableErrors {
  return {
    timeoutMinutes: validateWholeNumber(draft.timeoutMinutes, MAX_TIMEOUT_MINUTES),
    retentionDays: validateWholeNumber(draft.retentionDays, MAX_RETENTION_DAYS),
  };
}

export function toDurableSettings(draft: DurableDraft): DurableSettings {
  return {
    executionTimeout: Number(draft.timeoutMinutes) * SECONDS_PER_MINUTE,
    retentionPeriodInDays: Number(draft.retentionDays),
  };
}
