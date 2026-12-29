import { describe, expect, it } from 'vitest';

import {
  builderExpression,
  builderFromExpression,
  defaultScheduleBuilder,
  validateScheduleBuilder,
  windowError,
} from './rotation-schedule';

describe('rotation schedule', () => {
  it.each([
    [{ timeUnit: 'hours', every: '4' }, 'rate(4 hours)'],
    [{ timeUnit: 'days', every: '1' }, 'rate(1 day)'],
    [{ timeUnit: 'weeks', every: '1', dayOfWeek: 'SAT', startHour: '18' }, 'cron(0 18 ? * SAT *)'],
    [{ timeUnit: 'weeks', every: '1' }, 'cron(0 0 ? * MON *)'],
    [{ timeUnit: 'months', every: '1', startHour: '8' }, 'cron(0 8 ? * MON#1 *)'],
    [{ timeUnit: 'months', every: '3', startDay: 'L', dayOfWeek: 'FRI' }, 'cron(0 0 ? 1/3 FRIL *)'],
  ] as const)('should write %o as %s and read it back', (fields, expression) => {
    // Act
    const written = builderExpression({ ...defaultScheduleBuilder(), ...fields });
    const read = builderFromExpression(expression);

    // Assert
    expect(written).toBe(expression);
    expect(read && builderExpression(read)).toBe(expression);
    expect(read?.timeUnit).toBe(fields.timeUnit);
  });

  it.each([
    'cron(0 8 ? * MON,WED *)',
    'cron(0 08 ? * MON *)',
    'cron(0 25 ? * MON *)',
    'cron(30 8 ? * MON *)',
    'cron(0 8 ? * SUN#5 *)',
    'cron(0 8 ? * XYZ *)',
    'cron(0 8 ? 1/1 SUN#1 *)',
    'cron(0 8 ? * * *)',
    'cron(0 8 15 * ? *)',
    'cron(0 8 ? 1/5 MON#1 *)',
    'cron(0 8 ? 2/3 MON#1 *)',
    'cron(0 8 1 * ? 2027)',
    'rate(1 week)',
  ])('should leave %s to the text field, as the builder would change it', (expression) => {
    expect(builderFromExpression(expression)).toBeNull();
  });

  it.each([
    [
      'weeks',
      '2',
      "Enter 1. A cron() schedule can't skip weeks. For more than one week, use days.",
    ],
    ['weeks', '', 'Enter a whole number.'],
    ['months', '5', 'Enter 1, 2, 3, 4, 6 or 12 months.'],
  ] as const)('should refuse %s = "%s"', (timeUnit, every, message) => {
    expect(validateScheduleBuilder({ ...defaultScheduleBuilder(), timeUnit, every })).toEqual({
      every: message,
    });
  });

  it('should take a start time from 0 to 23 only, or none', () => {
    // Arrange
    const weekly = { ...defaultScheduleBuilder(), timeUnit: 'weeks', every: '1' } as const;

    // Act and assert
    expect(validateScheduleBuilder(weekly)).toEqual({});
    expect(validateScheduleBuilder({ ...weekly, startHour: '23' })).toEqual({});
    expect(validateScheduleBuilder({ ...weekly, startHour: '24' })).toEqual({
      startHour: 'Enter an hour from 0 to 23.',
    });
    expect(validateScheduleBuilder({ ...weekly, startHour: '9 pm' })).toEqual({
      startHour: 'Enter an hour from 0 to 23.',
    });
  });

  it.each([
    ['rate(4 hours)', 5, "The window can't be longer than the 4 hours between rotations."],
    ['cron(0 18 ? * SAT *)', 7, 'The window has to end by midnight UTC. Enter 6 hours or less.'],
    ['cron(0 23 1 * ? *)', 2, 'The window has to end by midnight UTC. Enter 1 hour or less.'],
  ])('should refuse for %s a window of %i hours', (expression, hours, message) => {
    expect(windowError(expression, hours)).toBe(message);
  });

  it.each([
    ['rate(4 hours)', 4],
    ['rate(10 days)', 24],
    ['cron(0 18 ? * SAT *)', 6],
    ['cron(0 8/8 * * ? *)', 24],
  ])('should accept for %s a window of %i hours', (expression, hours) => {
    expect(windowError(expression, hours)).toBeUndefined();
  });
});
