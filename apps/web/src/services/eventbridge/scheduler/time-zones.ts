import {
  type DateTimeValue,
  fromIso,
  toLocalDateTime,
  utcToIso,
} from '../../../components/date-time-value';

export const UTC = 'UTC';

/** UTC first, then every zone the browser knows. */
export function listTimeZones(): string[] {
  return [UTC, ...Intl.supportedValuesOf('timeZone').filter((zone) => zone !== UTC)];
}

/** The zone of the browser, which the console proposes too. */
export function browserTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || UTC;
}

/** The clock reading in the zone at an instant, as a "YYYY-MM-DDThh:mm:ss" text. */
function readClock(instant: number, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(instant);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((candidate) => candidate.type === type)?.value ?? '';
  return (
    `${part('year')}-${part('month')}-${part('day')}` +
    `T${part('hour')}:${part('minute')}:${part('second')}`
  );
}

function offsetAt(instant: number, timeZone: string): number {
  return Date.parse(`${readClock(instant, timeZone)}Z`) - instant;
}

/** The instant when the clocks of the zone show the given date and time. */
export function zonedToIso(value: DateTimeValue, timeZone: string): string {
  const asUtc = Date.parse(utcToIso(value));
  // The offset differs on the two sides of a clock change, so it is read again at the result
  const firstGuess = asUtc - offsetAt(asUtc, timeZone);
  return new Date(asUtc - offsetAt(firstGuess, timeZone)).toISOString();
}

/** What the clocks of the zone show at an instant. */
export function isoToZoned(isoDate: string | null, timeZone: string): DateTimeValue {
  return fromIso(isoDate ? readClock(Date.parse(isoDate), timeZone) : null);
}

const ONE_TIME_PATTERN = /^at\((.+)\)$/;

export function buildOneTimeExpression(value: DateTimeValue): string {
  return `at(${toLocalDateTime(value)})`;
}

/** Reads an at(...) expression back into the form, or null when it is something else. */
export function parseOneTimeExpression(expression: string): DateTimeValue | null {
  const match = ONE_TIME_PATTERN.exec(expression);
  return match ? fromIso(match[1]) : null;
}
