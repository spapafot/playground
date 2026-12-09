const HOUR_MS = 3_600_000;
const HOURS_PER_DAY = 24;
/** The console reads logs for at most two weeks at a time. */
export const MAX_RANGE_MS = 14 * HOURS_PER_DAY * HOUR_MS;

/** A whole-hour range in UTC, as "Edit time range" picks it. */
export interface AccessLogRange {
  /** YYYY-MM-DD. */
  startDate: string;
  startHour: number;
  endDate: string;
  endHour: number;
}

export const HOURS = Array.from({ length: HOURS_PER_DAY }, (_, hour) => hour);

export function hourLabel(hour: number): string {
  return `${String(hour).padStart(2, '0')}:00`;
}

function utcDate(time: Date): string {
  return time.toISOString().slice(0, 10);
}

/** The last hour: from the start of the current UTC hour to the start of the next one. */
export function defaultAccessLogRange(now: Date = new Date()): AccessLogRange {
  const start = new Date(Math.floor(now.getTime() / HOUR_MS) * HOUR_MS);
  const end = new Date(start.getTime() + HOUR_MS);
  return {
    startDate: utcDate(start),
    startHour: start.getUTCHours(),
    endDate: utcDate(end),
    endHour: end.getUTCHours(),
  };
}

export function rangeTime(date: string, hour: number): Date {
  return new Date(`${date}T${hourLabel(hour)}:00.000Z`);
}

export function rangeError(range: AccessLogRange): string | undefined {
  const start = rangeTime(range.startDate, range.startHour);
  const end = rangeTime(range.endDate, range.endHour);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return 'Enter a start and an end date.';
  }
  if (end <= start) {
    return 'The end must be after the start.';
  }
  if (end.getTime() - start.getTime() > MAX_RANGE_MS) {
    return 'The range can cover at most two weeks.';
  }
  return undefined;
}
