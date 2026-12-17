const WHOLE_NUMBER_PATTERN = /^\d+$/;
const RATE_EXPRESSION_PATTERN = /^rate\((\d+) (minute|minutes|hour|hours|day|days)\)$/;
const CRON_EXPRESSION_PATTERN = /^cron\((.+)\)$/;
const CRON_FIELD_COUNT = 6;
const ANY_VALUE = '?';

export type RateUnit = 'minutes' | 'hours' | 'days';

export interface CronFields {
  minutes: string;
  hours: string;
  dayOfMonth: string;
  month: string;
  dayOfWeek: string;
  year: string;
}

export interface Rate {
  value: string;
  unit: RateUnit;
}

export const DEFAULT_RATE: Rate = { value: '5', unit: 'minutes' };

export const DEFAULT_CRON: CronFields = {
  minutes: '0',
  hours: '12',
  dayOfMonth: '*',
  month: '*',
  dayOfWeek: '?',
  year: '*',
};

function toRateUnit(unit: string): RateUnit {
  if (unit.startsWith('hour')) return 'hours';
  if (unit.startsWith('day')) return 'days';
  return 'minutes';
}

/** Reads a rate(...) expression back into the form, or null when it is something else. */
export function parseRate(expression: string): Rate | null {
  const match = RATE_EXPRESSION_PATTERN.exec(expression);
  if (!match) return null;
  return { value: match[1] ?? '', unit: toRateUnit(match[2] ?? '') };
}

/** Reads a cron(...) expression back into the form, or null when it is something else. */
export function parseCron(expression: string): CronFields | null {
  const fields = CRON_EXPRESSION_PATTERN.exec(expression)?.[1]?.trim().split(/\s+/) ?? [];
  if (fields.length !== CRON_FIELD_COUNT) return null;
  const [minutes = '', hours = '', dayOfMonth = '', month = '', dayOfWeek = '', year = ''] = fields;
  return { minutes, hours, dayOfMonth, month, dayOfWeek, year };
}

/** rate(1 minute) needs the singular unit; the emulator rejects rate(1 minutes). */
export function buildRate({ value, unit }: Rate): string {
  const rate = value.trim();
  return `rate(${rate} ${rate === '1' ? unit.slice(0, -1) : unit})`;
}

export function buildCron(cron: CronFields): string {
  const { minutes, hours, dayOfMonth, month, dayOfWeek, year } = cron;
  const fields = [minutes, hours, dayOfMonth, month, dayOfWeek, year].map((field) => field.trim());
  return `cron(${fields.join(' ')})`;
}

export function rateError({ value }: Rate): string | undefined {
  const rate = value.trim();
  return WHOLE_NUMBER_PATTERN.test(rate) && Number(rate) >= 1
    ? undefined
    : 'Enter a whole number from 1.';
}

export function cronError(cron: CronFields): string | undefined {
  if (Object.values(cron).some((field: string) => !field.trim())) {
    return 'Enter a value for every field.';
  }
  const dayOfMonthIsAny = cron.dayOfMonth.trim() === ANY_VALUE;
  const dayOfWeekIsAny = cron.dayOfWeek.trim() === ANY_VALUE;
  return dayOfMonthIsAny === dayOfWeekIsAny
    ? 'Exactly one of Day of month and Day of the week must be ?.'
    : undefined;
}
