import { isPostgresEngine } from '../rds-format';
import { WEEK_DAYS } from './create-format';

/**
 * The console's input rules for the create, modify and restore forms, and the helpers that
 * turn the form's window and password choices into what RDS takes.
 */

const MAX_IDENTIFIER_LENGTH = 63;
const IDENTIFIER_PATTERN = /^[A-Za-z](?:-?[A-Za-z0-9])*$/;
const MAX_USERNAME_LENGTH = 16;
const USERNAME_PATTERN = /^[A-Za-z][A-Za-z0-9]*$/;
const MIN_PASSWORD_LENGTH = 8;
const MAX_MYSQL_PASSWORD_LENGTH = 41;
const MAX_POSTGRES_PASSWORD_LENGTH = 99;
// Printable ASCII without the space, "/", "'", '"' and "@" the console refuses
const PASSWORD_FORBIDDEN = /[/'"@\s]/;
const PRINTABLE_ASCII = /^[\x20-\x7e]*$/;
const DATABASE_NAME_PATTERN = /^[A-Za-z][A-Za-z0-9_]*$/;
const MAX_POSTGRES_DATABASE_NAME_LENGTH = 63;
const MAX_MYSQL_DATABASE_NAME_LENGTH = 64;
const GENERATED_PASSWORD_LENGTH = 16;
const PASSWORD_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';

const IDENTIFIER_FORMAT_ERROR =
  'Must be 1 to 63 letters, digits or hyphens, start with a letter, not end with a hyphen and not contain two consecutive hyphens.';

export function validateIdentifier(value: string, kind: 'instance' | 'cluster'): string | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return kind === 'instance'
      ? 'The DB instance identifier is required.'
      : 'The DB cluster identifier is required.';
  }
  if (trimmed.length > MAX_IDENTIFIER_LENGTH || !IDENTIFIER_PATTERN.test(trimmed)) {
    return IDENTIFIER_FORMAT_ERROR;
  }
  return null;
}

export function validateMasterUsername(value: string): string | null {
  if (!value) return 'Master username is required.';
  if (value.length > MAX_USERNAME_LENGTH || !USERNAME_PATTERN.test(value)) {
    return 'Must be 1 to 16 letters or digits and start with a letter.';
  }
  return null;
}

function maxPasswordLength(engine: string): number {
  return isPostgresEngine(engine) ? MAX_POSTGRES_PASSWORD_LENGTH : MAX_MYSQL_PASSWORD_LENGTH;
}

export function validatePassword(value: string, engine: string): string | null {
  if (!value) return 'Master password is required.';
  if (value.length < MIN_PASSWORD_LENGTH || !PRINTABLE_ASCII.test(value)) {
    return 'Must be at least 8 printable ASCII characters.';
  }
  if (PASSWORD_FORBIDDEN.test(value)) return "Can't contain / ' \" @ or spaces.";
  const maxLength = maxPasswordLength(engine);
  if (value.length > maxLength) return `Must be at most ${maxLength} characters.`;
  return null;
}

export function validatePasswordConfirmation(
  password: string,
  confirmation: string,
): string | null {
  return password === confirmation ? null : 'Passwords must match.';
}

export function validateDatabaseName(value: string, engine: string): string | null {
  if (!value) return null;
  const maxLength = isPostgresEngine(engine)
    ? MAX_POSTGRES_DATABASE_NAME_LENGTH
    : MAX_MYSQL_DATABASE_NAME_LENGTH;
  if (value.length > maxLength || !DATABASE_NAME_PATTERN.test(value)) {
    return `Must be 1 to ${maxLength} letters, digits or underscores and start with a letter.`;
  }
  return null;
}

/** A whole number in [min, max], or the field's constraint text as the error. */
export function validateWholeNumber(
  value: string,
  min: number,
  max: number,
  message: string,
): string | null {
  if (!/^\d+$/.test(value.trim())) return message;
  const number = Number(value);
  return number >= min && number <= max ? null : message;
}

export function formatNumber(value: number): string {
  return value.toLocaleString('en-US');
}

/** 16 letters and digits from the browser's cryptographic random source. */
export function generatePassword(): string {
  const values = crypto.getRandomValues(new Uint32Array(GENERATED_PASSWORD_LENGTH));
  return Array.from(values, (value) => PASSWORD_ALPHABET[value % PASSWORD_ALPHABET.length]).join(
    '',
  );
}

/** "Choose a window": the start (hh:mm, UTC), the length and, for maintenance, the day. */
export interface WindowValue {
  choose: boolean;
  day: string;
  start: string;
  durationHours: number;
}

export const NO_PREFERENCE_WINDOW: WindowValue = {
  choose: false,
  day: 'mon',
  start: '00:00',
  durationHours: 0.5,
};

const MINUTES_PER_HOUR = 60;
const MINUTES_PER_DAY = 24 * MINUTES_PER_HOUR;
const MINUTES_PER_WEEK = 7 * MINUTES_PER_DAY;
const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function isValidWindowStart(start: string): boolean {
  return TIME_PATTERN.test(start);
}

function toMinutes(start: string): number {
  const [hours = 0, minutes = 0] = start.split(':').map(Number);
  return hours * MINUTES_PER_HOUR + minutes;
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function clock(minutes: number): string {
  const inDay = ((minutes % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  return `${pad(Math.floor(inDay / MINUTES_PER_HOUR))}:${pad(inDay % MINUTES_PER_HOUR)}`;
}

/** "03:00-03:30"; undefined for "No preference". */
export function toBackupWindow(window: WindowValue): string | undefined {
  if (!window.choose || !isValidWindowStart(window.start)) return undefined;
  const start = toMinutes(window.start);
  return `${clock(start)}-${clock(start + window.durationHours * MINUTES_PER_HOUR)}`;
}

/** "sun:05:00-sun:05:30", crossing into the next day when it must. */
export function toMaintenanceWindow(window: WindowValue): string | undefined {
  if (!window.choose || !isValidWindowStart(window.start)) return undefined;
  const days = WEEK_DAYS.map((day) => day.value ?? '');
  const dayIndex = Math.max(0, days.indexOf(window.day));
  const start = dayIndex * MINUTES_PER_DAY + toMinutes(window.start);
  const end = (start + window.durationHours * MINUTES_PER_HOUR) % MINUTES_PER_WEEK;
  const endDay = days[Math.floor(end / MINUTES_PER_DAY)];
  return `${window.day}:${clock(start)}-${endDay}:${clock(end)}`;
}

function durationHours(startMinutes: number, endMinutes: number, period: number): number {
  const length = (endMinutes - startMinutes + period) % period;
  return length / MINUTES_PER_HOUR;
}

/** The window an existing database has, for the modify forms ("Choose a window" selected). */
export function parseBackupWindow(value: string | null): WindowValue {
  const match = value?.match(/^(\d{2}:\d{2})-(\d{2}:\d{2})$/);
  if (!match?.[1] || !match[2]) return NO_PREFERENCE_WINDOW;
  return {
    choose: true,
    day: 'mon',
    start: match[1],
    durationHours: durationHours(toMinutes(match[1]), toMinutes(match[2]), MINUTES_PER_DAY),
  };
}

export function parseMaintenanceWindow(value: string | null): WindowValue {
  const match = value?.match(/^([a-z]{3}):(\d{2}:\d{2})-([a-z]{3}):(\d{2}:\d{2})$/);
  if (!match?.[1] || !match[2] || !match[3] || !match[4]) return NO_PREFERENCE_WINDOW;
  const days = WEEK_DAYS.map((day) => day.value ?? '');
  const start = days.indexOf(match[1]) * MINUTES_PER_DAY + toMinutes(match[2]);
  const end = days.indexOf(match[3]) * MINUTES_PER_DAY + toMinutes(match[4]);
  return {
    choose: true,
    day: match[1],
    start: match[2],
    durationHours: durationHours(start, end, MINUTES_PER_WEEK),
  };
}
