const SECONDS_PER_HOUR = 3600;
export const MIN_SESSION_SECONDS = SECONDS_PER_HOUR;
export const MAX_SESSION_SECONDS = 12 * SECONDS_PER_HOUR;
export const MAX_ROLE_DESCRIPTION_LENGTH = 1000;
export const CUSTOM_DURATION = 'custom';

/** The console's preset maximum session durations. */
export const SESSION_DURATION_OPTIONS = [
  { value: String(SECONDS_PER_HOUR), label: '1 hour' },
  { value: String(2 * SECONDS_PER_HOUR), label: '2 hours' },
  { value: String(4 * SECONDS_PER_HOUR), label: '4 hours' },
  { value: String(8 * SECONDS_PER_HOUR), label: '8 hours' },
  { value: String(MAX_SESSION_SECONDS), label: '12 hours' },
  { value: CUSTOM_DURATION, label: 'Custom duration' },
];

// IAM descriptions take printable characters only, no control characters
const DESCRIPTION_PATTERN = /^[\t\n\r\u0020-\u007E\u00A1-\u00FF]*$/;

export interface RoleSummaryValues {
  description: string;
  /** Seconds as text, or CUSTOM_DURATION. */
  durationChoice: string;
  customSeconds: string;
}

export interface RoleSummaryErrors {
  description?: string;
  customSeconds?: string;
}

export function initialRoleSummaryValues(
  description: string | null,
  maxSessionDuration: number,
): RoleSummaryValues {
  const preset = SESSION_DURATION_OPTIONS.some(
    (option) => option.value === String(maxSessionDuration),
  );
  return {
    description: description ?? '',
    durationChoice: preset ? String(maxSessionDuration) : CUSTOM_DURATION,
    customSeconds: preset ? '' : String(maxSessionDuration),
  };
}

export function validateRoleSummary(values: RoleSummaryValues): RoleSummaryErrors {
  const errors: RoleSummaryErrors = {};
  if (values.description.length > MAX_ROLE_DESCRIPTION_LENGTH) {
    errors.description = `The description can have up to ${MAX_ROLE_DESCRIPTION_LENGTH} characters.`;
  } else if (!DESCRIPTION_PATTERN.test(values.description)) {
    errors.description = 'The description can contain only printable characters.';
  }
  if (values.durationChoice === CUSTOM_DURATION) {
    const seconds = Number(values.customSeconds);
    if (
      !/^\d+$/.test(values.customSeconds.trim()) ||
      seconds < MIN_SESSION_SECONDS ||
      seconds > MAX_SESSION_SECONDS
    ) {
      errors.customSeconds = `Enter a whole number of seconds from ${MIN_SESSION_SECONDS} to ${MAX_SESSION_SECONDS}.`;
    }
  }
  return errors;
}

export function sessionSeconds(values: RoleSummaryValues): number {
  return Number(
    values.durationChoice === CUSTOM_DURATION ? values.customSeconds.trim() : values.durationChoice,
  );
}
