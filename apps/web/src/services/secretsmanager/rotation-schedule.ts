export type TimeUnit = 'hours' | 'days' | 'weeks' | 'months';

/** What the "Schedule expression builder" holds. Each time unit uses its own fields. */
export interface ScheduleBuilder {
  timeUnit: TimeUnit;
  /** Hours or days between rotations, as typed. */
  every: string;
  /** Weeks: the days of the week, as cron() names them. */
  weekdays: readonly string[];
  /** Months between rotations, counted from January. */
  everyMonths: string;
  /** 1 to 31, or "L" for the last day. */
  monthDay: string;
  /** Weeks and months: the hour in UTC at which the rotation window opens, 0 to 23. */
  startHour: string;
}

export interface ScheduleBuilderErrors {
  every?: string;
  weekdays?: string;
}

export interface ScheduleOption {
  value: string;
  label: string;
  description?: string;
}

// Secrets Manager's limits: at least 4 hours between rotations, and at most 999 days in rate()
const MIN_HOURS = 4;
const MAX_HOURS = 23;
const MIN_DAYS = 1;
const MAX_DAYS = 999;
const HOURS_PER_DAY = 24;
const DAYS_IN_LONGEST_MONTH = 31;
const DAYS_IN_SHORTEST_MONTH = 28;
const LAST_DAY = 'L';
const WHOLE_NUMBER = /^\d+$/;
const RATE_EXPRESSION = /^rate\((\d+) (hours?|days?)\)$/;
const WEEKLY_EXPRESSION = /^cron\(0 (\d+) \? \* ([A-Z,]+) \*\)$/;
const MONTHLY_EXPRESSION = /^cron\(0 (\d+) (\d+|L) (?:\*|1\/(\d+)) \? \*\)$/;
const CRON_START_HOUR = /^cron\(\S+ (\d+) /;

export const TIME_UNIT_OPTIONS: readonly (ScheduleOption & { value: TimeUnit })[] = [
  { value: 'hours', label: 'Hours' },
  { value: 'days', label: 'Days' },
  { value: 'weeks', label: 'Weeks' },
  { value: 'months', label: 'Months' },
];

export const WEEKDAY_OPTIONS: readonly ScheduleOption[] = [
  { value: 'SUN', label: 'Sunday' },
  { value: 'MON', label: 'Monday' },
  { value: 'TUE', label: 'Tuesday' },
  { value: 'WED', label: 'Wednesday' },
  { value: 'THU', label: 'Thursday' },
  { value: 'FRI', label: 'Friday' },
  { value: 'SAT', label: 'Saturday' },
];

// Only numbers that divide the year: cron() counts the months from January again every year
export const EVERY_MONTHS_OPTIONS: readonly ScheduleOption[] = [
  { value: '1', label: 'Every month' },
  ...['2', '3', '4', '6', '12'].map((value) => ({
    value,
    label: `Every ${value} months`,
    description: 'From January',
  })),
];

export const MONTH_DAY_OPTIONS: readonly ScheduleOption[] = [
  ...Array.from({ length: DAYS_IN_LONGEST_MONTH }, (_, index) => ({
    value: String(index + 1),
    label: String(index + 1),
    ...(index >= DAYS_IN_SHORTEST_MONTH && {
      description: 'No rotation in months without this day',
    }),
  })),
  { value: LAST_DAY, label: 'Last day' },
];

export const START_HOUR_OPTIONS: readonly ScheduleOption[] = Array.from(
  { length: HOURS_PER_DAY },
  (_, hour) => ({ value: String(hour), label: `${String(hour).padStart(2, '0')}:00` }),
);

export function defaultScheduleBuilder(): ScheduleBuilder {
  return {
    // The captured default: every 23 hours
    timeUnit: 'hours',
    every: '23',
    weekdays: [],
    everyMonths: '1',
    monthDay: '1',
    startHour: '0',
  };
}

function rateExpression(every: number, unit: 'hour' | 'day'): string {
  return `rate(${every} ${unit}${every === 1 ? '' : 's'})`;
}

export function builderExpression(builder: ScheduleBuilder): string {
  const { timeUnit, every, weekdays, everyMonths, monthDay, startHour } = builder;
  switch (timeUnit) {
    case 'hours':
      return rateExpression(Number(every), 'hour');
    case 'days':
      return rateExpression(Number(every), 'day');
    case 'weeks': {
      const days = WEEKDAY_OPTIONS.filter(({ value }) => weekdays.includes(value));
      return `cron(0 ${startHour} ? * ${days.map(({ value }) => value).join(',')} *)`;
    }
    case 'months':
      return `cron(0 ${startHour} ${monthDay} ${everyMonths === '1' ? '*' : `1/${everyMonths}`} ? *)`;
  }
}

function hasOption(options: readonly ScheduleOption[], value: string): boolean {
  return options.some((option) => option.value === value);
}

function cronBuilder(expression: string): ScheduleBuilder | null {
  const [, weeklyHour = '', weekdays = ''] = WEEKLY_EXPRESSION.exec(expression) ?? [];
  if (weekdays) {
    return {
      ...defaultScheduleBuilder(),
      timeUnit: 'weeks',
      weekdays: weekdays.split(','),
      startHour: weeklyHour,
    };
  }
  const [, startHour = '', monthDay = '', everyMonths = '1'] =
    MONTHLY_EXPRESSION.exec(expression) ?? [];
  if (!hasOption(MONTH_DAY_OPTIONS, monthDay) || !hasOption(EVERY_MONTHS_OPTIONS, everyMonths)) {
    return null;
  }
  return { ...defaultScheduleBuilder(), timeUnit: 'months', everyMonths, monthDay, startHour };
}

/** The builder for a stored expression, or null for one that only the text field can show. */
export function builderFromExpression(expression: string): ScheduleBuilder | null {
  const rate = RATE_EXPRESSION.exec(expression);
  if (rate) {
    return {
      ...defaultScheduleBuilder(),
      timeUnit: rate[2]?.startsWith('hour') ? 'hours' : 'days',
      every: rate[1] ?? '',
    };
  }
  const builder = cronBuilder(expression);
  if (!builder || !hasOption(START_HOUR_OPTIONS, builder.startHour)) return null;
  // A list such as WED,MON means the same, but opening the form must not rewrite it
  return builderExpression(builder) === expression ? builder : null;
}

export function validateScheduleBuilder(builder: ScheduleBuilder): ScheduleBuilderErrors {
  if (builder.timeUnit === 'months') return {};
  if (builder.timeUnit === 'weeks') {
    return builder.weekdays.length > 0 ? {} : { weekdays: 'Choose at least one day.' };
  }
  if (!WHOLE_NUMBER.test(builder.every)) return { every: 'Enter a whole number.' };
  const every = Number(builder.every);
  const [min, max] = builder.timeUnit === 'hours' ? [MIN_HOURS, MAX_HOURS] : [MIN_DAYS, MAX_DAYS];
  if (every >= min && every <= max) return {};
  return { every: `Enter a number from ${min} to ${max} ${builder.timeUnit}.` };
}

/** Why a rotation window does not fit the schedule. Secrets Manager refuses such a window. */
export function windowError(expression: string, windowHours: number): string | undefined {
  const [, every = '', unit = ''] = RATE_EXPRESSION.exec(expression) ?? [];
  if (unit.startsWith('hour') && windowHours > Number(every)) {
    return `The window can't be longer than the ${every} hours between rotations.`;
  }
  const startHour = CRON_START_HOUR.exec(expression)?.[1];
  if (startHour !== undefined && Number(startHour) + windowHours > HOURS_PER_DAY) {
    const longest = HOURS_PER_DAY - Number(startHour);
    return `The window has to end by midnight UTC. Enter ${longest} hour${longest === 1 ? '' : 's'} or less.`;
  }
  return undefined;
}
