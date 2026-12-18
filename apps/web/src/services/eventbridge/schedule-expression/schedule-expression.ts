const WHOLE_NUMBER_PATTERN = /^\d+$/;
const RATE_EXPRESSION_PATTERN = /^rate\((\d+) (minute|minutes|hour|hours|day|days)\)$/;
const CRON_EXPRESSION_PATTERN = /^cron\((.+)\)$/;
const CRON_FIELD_COUNT = 6;
const ANY_VALUE = '?';
const LIST_SEPARATOR = ',';
const INCREMENT_SEPARATOR = '/';
const NUMBER_TOKEN = /\d+/g;

/** The values each cron field takes, as EventBridge documents them; names such as JAN pass. */
const CRON_RANGES: Record<keyof CronFields, { label: string; min: number; max: number }> = {
  minutes: { label: 'Minutes', min: 0, max: 59 },
  hours: { label: 'Hours', min: 0, max: 23 },
  dayOfMonth: { label: 'Day of month', min: 1, max: 31 },
  month: { label: 'Month', min: 1, max: 12 },
  dayOfWeek: { label: 'Day of the week', min: 1, max: 7 },
  year: { label: 'Year', min: 1970, max: 2199 },
};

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

/** Whether every number of the field, before any "/" increment, lies in its range. */
function isFieldInRange(value: string, min: number, max: number): boolean {
  return value.split(LIST_SEPARATOR).every((part) => {
    const [values = '', increment] = part.split(INCREMENT_SEPARATOR);
    const numbers = (values.match(NUMBER_TOKEN) ?? []).map(Number);
    // "#" in the day of the week names the week of the month, which is not a day
    const days = values.includes('#') ? numbers.slice(0, 1) : numbers;
    const isIncrementValid = increment === undefined || Number(increment) >= 1;
    return isIncrementValid && days.every((number) => number >= min && number <= max);
  });
}

export function cronError(cron: CronFields): string | undefined {
  if (Object.values(cron).some((field: string) => !field.trim())) {
    return 'Enter a value for every field.';
  }
  const outOfRange = (Object.keys(CRON_RANGES) as Array<keyof CronFields>).find((field) => {
    const { min, max } = CRON_RANGES[field];
    return !isFieldInRange(cron[field].trim(), min, max);
  });
  if (outOfRange !== undefined) {
    const { label, min, max } = CRON_RANGES[outOfRange];
    return `${label} takes values from ${min} to ${max}.`;
  }
  const dayOfMonthIsAny = cron.dayOfMonth.trim() === ANY_VALUE;
  const dayOfWeekIsAny = cron.dayOfWeek.trim() === ANY_VALUE;
  return dayOfMonthIsAny === dayOfWeekIsAny
    ? 'Exactly one of Day of month and Day of the week must be ?.'
    : undefined;
}
