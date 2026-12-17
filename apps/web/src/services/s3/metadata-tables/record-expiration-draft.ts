const MIN_DAYS = 7;
const MAX_DAYS = 2_147_483_647;
const DEFAULT_DAYS = '365';
const WHOLE_NUMBER = /^\d+$/;

/** How long the journal table keeps its records. */
export interface RecordExpirationDraft {
  isEnabled: boolean;
  days: string;
}

export const DAYS_CONSTRAINT = `A whole number from ${MIN_DAYS} to ${MAX_DAYS}.`;

export function toRecordExpirationDraft(days: number | null): RecordExpirationDraft {
  return { isEnabled: days !== null, days: days === null ? DEFAULT_DAYS : String(days) };
}

export function toRecordExpirationDays({ isEnabled, days }: RecordExpirationDraft): number | null {
  return isEnabled ? Number(days) : null;
}

export function getRecordExpirationError({
  isEnabled,
  days,
}: RecordExpirationDraft): string | undefined {
  if (!isEnabled) return undefined;
  const isValid =
    WHOLE_NUMBER.test(days.trim()) && Number(days) >= MIN_DAYS && Number(days) <= MAX_DAYS;
  return isValid ? undefined : DAYS_CONSTRAINT;
}
