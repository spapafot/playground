/** A date and a time as typed in a DateTimeField. The form decides which time zone they are in. */
export interface DateTimeValue {
  /** YYYY-MM-DD, empty until chosen. */
  date: string;
  /** hh:mm:ss, empty until typed. */
  time: string;
}

export const EMPTY_DATE_TIME: DateTimeValue = { date: '', time: '' };

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const TIME_PATTERN = /^\d{2}:\d{2}(:\d{2})?$/;
const DATE_LENGTH = 'YYYY-MM-DD'.length;
const TIME_LENGTH = 'hh:mm:ss'.length;

export function isDateTimeEmpty({ date, time }: DateTimeValue): boolean {
  return date === '' && time === '';
}

export function isDateTimeComplete({ date, time }: DateTimeValue): boolean {
  return DATE_PATTERN.test(date) && TIME_PATTERN.test(time);
}

/** "2026-12-08T09:30:00", without a time zone. Call it only with a complete value. */
export function toLocalDateTime({ date, time }: DateTimeValue): string {
  return `${date}T${time.padEnd(TIME_LENGTH, ':00')}`;
}

/** The instant of a complete value typed in UTC. */
export function utcToIso(value: DateTimeValue): string {
  return `${toLocalDateTime(value)}Z`;
}

/** Splits an ISO date, whose time is already in the zone of the form. */
export function fromIso(isoDate: string | null | undefined): DateTimeValue {
  if (!isoDate) return EMPTY_DATE_TIME;
  const timeStart = DATE_LENGTH + 1;
  return {
    date: isoDate.slice(0, DATE_LENGTH),
    time: isoDate.slice(timeStart, timeStart + TIME_LENGTH),
  };
}
