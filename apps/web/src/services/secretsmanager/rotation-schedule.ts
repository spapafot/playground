export type TimeUnit = 'hours' | 'days' | 'weeks' | 'months';

/** What the "Schedule expression builder" holds. Each time unit uses its own fields. */
export interface ScheduleBuilder {
  timeUnit: TimeUnit;
  /** Time units between rotations, as typed. */
  every: string;
  /** Weeks and months: the day of the week, as cron() names it. */
  dayOfWeek: string;
  /** Months: which of these days in the month, "1" to "4", or "L" for the last one. */
  startDay: string;
  /** Weeks and months: the hour in UTC at which the rotation window opens, as typed. */
  startHour: string;
}

export interface ScheduleBuilderErrors {
  every?: string;
  startHour?: string;
}

export interface ScheduleOption {
  value: string;
  label: string;
}

// Secrets Manager's limits: at least 4 hours between rotations, and at most 999 days in rate()
const MIN_HOURS = 4;
const MAX_HOURS = 23;
const MIN_DAYS = 1;
const MAX_DAYS = 999;
const HOURS_PER_DAY = 24;
const LAST_HOUR = 23;
// cron() counts the months from January again every year, so only these keep the same distance
const EVEN_MONTH_COUNTS = [1, 2, 3, 4, 6, 12];
const LAST_WEEK = 'L';
const WHOLE_NUMBER = /^\d+$/;
const RATE_EXPRESSION = /^rate\((\d+) (hours?|days?)\)$/;
const WEEKLY_EXPRESSION = /^cron\(0 (\d+) \? \* ([A-Z]{3}) \*\)$/;
const MONTHLY_EXPRESSION = /^cron\(0 (\d+) \? (?:\*|1\/(\d+)) ([A-Z]{3})(?:#(\d)|(L)) \*\)$/;
const CRON_START_HOUR = /^cron\(\S+ (\d+) /;

export const TIME_UNIT_OPTIONS: readonly (ScheduleOption & { value: TimeUnit })[] = [
  { value: 'hours', label: 'Hours' },
  { value: 'days', label: 'Days' },
  { value: 'weeks', label: 'Weeks' },
  { value: 'months', label: 'Months' },
];

export const DAY_OF_WEEK_OPTIONS: readonly ScheduleOption[] = [
  { value: 'SUN', label: 'Sunday' },
  { value: 'MON', label: 'Monday' },
  { value: 'TUE', label: 'Tuesday' },
  { value: 'WED', label: 'Wednesday' },
  { value: 'THU', label: 'Thursday' },
  { value: 'FRI', label: 'Friday' },
  { value: 'SAT', label: 'Saturday' },
];

export const START_DAY_OPTIONS: readonly ScheduleOption[] = [
  { value: '1', label: 'First' },
  { value: '2', label: 'Second' },
  { value: '3', label: 'Third' },
  { value: '4', label: 'Fourth' },
  { value: LAST_WEEK, label: 'Last' },
];

export function defaultScheduleBuilder(): ScheduleBuilder {
  return {
    // The captured default: every 23 hours
    timeUnit: 'hours',
    every: '23',
    dayOfWeek: 'MON',
    startDay: '1',
    startHour: '',
  };
}

function rateExpression(every: number, unit: 'hour' | 'day'): string {
  return `rate(${every} ${unit}${every === 1 ? '' : 's'})`;
}

function dayInMonth(dayOfWeek: string, startDay: string): string {
  return startDay === LAST_WEEK ? `${dayOfWeek}L` : `${dayOfWeek}#${startDay}`;
}

export function builderExpression(builder: ScheduleBuilder): string {
  const { timeUnit, every, dayOfWeek, startDay } = builder;
  const startHour = Number(builder.startHour);
  switch (timeUnit) {
    case 'hours':
      return rateExpression(Number(every), 'hour');
    case 'days':
      return rateExpression(Number(every), 'day');
    case 'weeks':
      return `cron(0 ${startHour} ? * ${dayOfWeek} *)`;
    case 'months': {
      const months = Number(every) === 1 ? '*' : `1/${Number(every)}`;
      return `cron(0 ${startHour} ? ${months} ${dayInMonth(dayOfWeek, startDay)} *)`;
    }
  }
}

function hasOption(options: readonly ScheduleOption[], value: string): boolean {
  return options.some((option) => option.value === value);
}

function cronBuilder(expression: string): ScheduleBuilder | null {
  const weekly = WEEKLY_EXPRESSION.exec(expression);
  if (weekly) {
    const [, startHour = '', dayOfWeek = ''] = weekly;
    return { ...defaultScheduleBuilder(), timeUnit: 'weeks', every: '1', dayOfWeek, startHour };
  }
  const monthly = MONTHLY_EXPRESSION.exec(expression);
  if (!monthly) return null;
  const [, startHour = '', every = '1', dayOfWeek = '', week, last] = monthly;
  return { timeUnit: 'months', every, dayOfWeek, startDay: week ?? last ?? '', startHour };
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
  if (
    !builder ||
    !hasOption(DAY_OF_WEEK_OPTIONS, builder.dayOfWeek) ||
    !hasOption(START_DAY_OPTIONS, builder.startDay) ||
    Object.keys(validateScheduleBuilder(builder)).length > 0
  ) {
    return null;
  }
  // An hour such as 08 means the same, but opening the form must not rewrite it
  return builderExpression(builder) === expression ? builder : null;
}

function everyError({ timeUnit, every: typed }: ScheduleBuilder): string | undefined {
  if (!WHOLE_NUMBER.test(typed)) return 'Enter a whole number.';
  const every = Number(typed);
  switch (timeUnit) {
    case 'hours':
    case 'days': {
      const [min, max] = timeUnit === 'hours' ? [MIN_HOURS, MAX_HOURS] : [MIN_DAYS, MAX_DAYS];
      return every >= min && every <= max
        ? undefined
        : `Enter a number from ${min} to ${max} ${timeUnit}.`;
    }
    case 'weeks':
      return every === 1
        ? undefined
        : "Enter 1. A cron() schedule can't skip weeks. For more than one week, use days.";
    case 'months':
      return EVEN_MONTH_COUNTS.includes(every) ? undefined : 'Enter 1, 2, 3, 4, 6 or 12 months.';
  }
}

function startHourError({ timeUnit, startHour }: ScheduleBuilder): string | undefined {
  if (timeUnit === 'hours' || timeUnit === 'days' || startHour === '') return undefined;
  if (WHOLE_NUMBER.test(startHour) && Number(startHour) <= LAST_HOUR) return undefined;
  return `Enter an hour from 0 to ${LAST_HOUR}.`;
}

export function validateScheduleBuilder(builder: ScheduleBuilder): ScheduleBuilderErrors {
  const [every, startHour] = [everyError(builder), startHourError(builder)];
  return { ...(every && { every }), ...(startHour && { startHour }) };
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
