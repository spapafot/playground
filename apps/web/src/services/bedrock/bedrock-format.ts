import type { StatusIndicatorProps } from '@cloudscape-design/components/status-indicator';

/** A status as the console shows it: the indicator type and its label. */
export interface StatusDisplay {
  type: StatusIndicatorProps.Type;
  label: string;
}

const MINUTES_PER_HOUR = 60;

function padTwoDigits(value: number): string {
  return String(value).padStart(2, '0');
}

/** "+02:00", the offset the console prints after its "(UTC+02:00)" dates. */
export function formatUtcOffset(date: Date = new Date()): string {
  const offsetMinutes = -date.getTimezoneOffset();
  const sign = offsetMinutes < 0 ? '-' : '+';
  const absoluteMinutes = Math.abs(offsetMinutes);
  const hours = padTwoDigits(Math.floor(absoluteMinutes / MINUTES_PER_HOUR));
  const minutes = padTwoDigits(absoluteMinutes % MINUTES_PER_HOUR);
  return `${sign}${hours}:${minutes}`;
}
