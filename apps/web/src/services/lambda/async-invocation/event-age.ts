const SECONDS_PER_MINUTE = 60;
const MINUTES_PER_HOUR = 60;
const SECONDS_PER_HOUR = SECONDS_PER_MINUTE * MINUTES_PER_HOUR;
/** Lambda keeps an event for one minute to six hours. */
const MIN_EVENT_AGE_SECONDS = 60;
const MAX_EVENT_AGE_SECONDS = 6 * SECONDS_PER_HOUR;
const WHOLE_NUMBER_PATTERN = /^\d+$/;

export interface EventAgeFields {
  hours: string;
  minutes: string;
  seconds: string;
}

export function toEventAgeFields(totalSeconds: number): EventAgeFields {
  return {
    hours: String(Math.floor(totalSeconds / SECONDS_PER_HOUR)),
    minutes: String(Math.floor((totalSeconds % SECONDS_PER_HOUR) / SECONDS_PER_MINUTE)),
    seconds: String(totalSeconds % SECONDS_PER_MINUTE),
  };
}

/** "6 h 0 min 0 sec". */
export function formatEventAge(totalSeconds: number): string {
  const { hours, minutes, seconds } = toEventAgeFields(totalSeconds);
  return `${hours} h ${minutes} min ${seconds} sec`;
}

/** Null when a part is not a whole number or the sum is outside Lambda's limits. */
export function parseEventAge(fields: EventAgeFields): number | null {
  const parts = [fields.hours, fields.minutes, fields.seconds].map((part) => part.trim() || '0');
  if (!parts.every((part) => WHOLE_NUMBER_PATTERN.test(part))) return null;
  const [hours = 0, minutes = 0, seconds = 0] = parts.map(Number);
  const total = hours * SECONDS_PER_HOUR + minutes * SECONDS_PER_MINUTE + seconds;
  return total >= MIN_EVENT_AGE_SECONDS && total <= MAX_EVENT_AGE_SECONDS ? total : null;
}
