import { describe, expect, it } from 'vitest';

import {
  defaultRotationDraft,
  draftFromRotation,
  formatRotationDraftSchedule,
  toRotationInput,
  validateRotationDraft,
} from './rotation-form';
import type { SecretRotation } from './secretsmanager-types';

const LAMBDA_ARN = 'arn:aws:lambda:us-east-1:000000000000:function:lc-sm-rotate';

function rotation(overrides: Partial<SecretRotation>): SecretRotation {
  return {
    enabled: true,
    lambdaArn: LAMBDA_ARN,
    automaticallyAfterDays: null,
    scheduleExpression: null,
    duration: null,
    lastRotatedDate: null,
    nextRotationDate: null,
    ...overrides,
  };
}

describe('rotation form', () => {
  it('should ask for nothing while rotation is off', () => {
    expect(validateRotationDraft(defaultRotationDraft())).toEqual({});
  });

  it('should start from every 23 hours and ask only for the function once rotation is on', () => {
    // Act
    const errors = validateRotationDraft({ ...defaultRotationDraft(), enabled: true });

    // Assert
    expect(defaultRotationDraft()).toMatchObject({ timeUnit: 'hours', every: '23' });
    expect(errors).toEqual({ lambdaArn: 'Choose a Lambda rotation function.' });
  });

  it('should ask for a whole number of time units', () => {
    expect(
      validateRotationDraft({ ...defaultRotationDraft(), enabled: true, every: '' }).every,
    ).toBe('Enter a whole number.');
  });

  it.each([
    ['hours', '3', 'Enter a number from 4 to 23 hours.'],
    ['days', '0', 'Enter a number from 1 to 1000 days.'],
    ['days', '1001', 'Enter a number from 1 to 1000 days.'],
  ] as const)('should refuse every %s = %s', (timeUnit, every, message) => {
    expect(
      validateRotationDraft({
        ...defaultRotationDraft(),
        enabled: true,
        timeUnit,
        every,
        lambdaArn: LAMBDA_ARN,
      }).every,
    ).toBe(message);
  });

  it('should refuse an expression that is not rate() or cron(), and a window over 24 hours', () => {
    // Act
    const errors = validateRotationDraft({
      ...defaultRotationDraft(),
      enabled: true,
      mode: 'expression',
      expression: 'every day',
      windowHours: '25',
      lambdaArn: LAMBDA_ARN,
    });

    // Assert
    expect(errors).toEqual({
      expression: 'Enter a rate() or cron() expression.',
      windowHours: 'Enter a number of hours from 1 to 24.',
    });
  });

  it('should build a rate expression with the window duration', () => {
    // Act
    const input = toRotationInput({
      ...defaultRotationDraft(),
      enabled: true,
      timeUnit: 'hours',
      every: '4',
      windowHours: '2',
      lambdaArn: LAMBDA_ARN,
    });

    // Assert
    expect(input).toEqual({
      lambdaArn: LAMBDA_ARN,
      rules: { scheduleExpression: 'rate(4 hours)', duration: '2h' },
      rotateImmediately: true,
    });
  });

  it('should say "rate(1 day)" for one day', () => {
    expect(
      formatRotationDraftSchedule({
        ...defaultRotationDraft(),
        enabled: true,
        timeUnit: 'days',
        every: '1',
      }),
    ).toBe('rate(1 day)');
  });

  it('should read day counts and rate() into the builder, and cron() as an expression', () => {
    expect(draftFromRotation(rotation({ automaticallyAfterDays: 7 }))).toMatchObject({
      mode: 'builder',
      timeUnit: 'days',
      every: '7',
      rotateImmediately: false,
    });
    expect(
      draftFromRotation(rotation({ scheduleExpression: 'rate(6 hours)', duration: '3h' })),
    ).toMatchObject({ mode: 'builder', timeUnit: 'hours', every: '6', windowHours: '3' });
    expect(
      draftFromRotation(rotation({ scheduleExpression: 'cron(0 8 ? * MON *)' })),
    ).toMatchObject({ mode: 'expression', expression: 'cron(0 8 ? * MON *)' });
  });
});
