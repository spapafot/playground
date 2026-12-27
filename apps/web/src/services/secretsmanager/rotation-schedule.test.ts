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
    [{ timeUnit: 'weeks', weekdays: ['SAT', 'MON'], startHour: '18' }, 'cron(0 18 ? * MON,SAT *)'],
    [{ timeUnit: 'months', monthDay: '15', startHour: '8' }, 'cron(0 8 15 * ? *)'],
    [{ timeUnit: 'months', everyMonths: '3', monthDay: 'L' }, 'cron(0 0 L 1/3 ? *)'],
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
    'cron(0 8 ? * WED,MON *)',
    'cron(0 08 ? * MON *)',
    'cron(0 25 ? * MON *)',
    'cron(30 8 ? * MON *)',
    'cron(0 8 ? * SUN#1 *)',
    'cron(0 8 ? * * *)',
    'cron(0 8 32 * ? *)',
    'cron(0 8 1 1/5 ? *)',
    'cron(0 8 1 2/3 ? *)',
    'cron(0 8 1 * ? 2027)',
    'rate(1 week)',
  ])('should leave %s to the text field, as the builder would change it', (expression) => {
    expect(builderFromExpression(expression)).toBeNull();
  });

  it('should ask for a day of the week', () => {
    // Arrange
    const weekly = { ...defaultScheduleBuilder(), timeUnit: 'weeks' } as const;

    // Act and assert
    expect(validateScheduleBuilder(weekly)).toEqual({ weekdays: 'Choose at least one day.' });
    expect(validateScheduleBuilder({ ...weekly, weekdays: ['SUN'] })).toEqual({});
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
