import { describe, expect, it } from 'vitest';

import {
  defaultRotationDraft,
  describeRotation,
  draftFromRotation,
  formatRotationDraftSchedule,
  toRotationChanges,
  toRotationInput,
  validateRotationEdit,
  validateRotationDraft,
} from './rotation-form';
import type { RotationSettings } from './secretsmanager-types';

const LAMBDA_ARN = 'arn:aws:lambda:us-east-1:000000000000:function:lc-sm-rotate';

function rotation(overrides: Partial<RotationSettings>): RotationSettings {
  return {
    enabled: true,
    lambdaArn: LAMBDA_ARN,
    automaticallyAfterDays: null,
    scheduleExpression: null,
    duration: null,
    lastRotatedDate: null,
    nextRotationDate: null,
    strategy: null,
    strategyError: null,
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

  it('should start without a schedule for a secret that has none, and ask for one', () => {
    // Arrange
    const opened = draftFromRotation(rotation({ enabled: false }));

    // Act
    const errors = validateRotationEdit(opened, { ...opened, enabled: true });

    // Assert
    expect(opened).toMatchObject({ timeUnit: 'hours', every: '', rotateImmediately: true });
    expect(errors).toEqual({ every: 'Enter a whole number.' });
    expect(describeRotation(opened)['Rotation schedule']).toBe('');
  });

  it.each(['3', '3h'])('should read the window duration "%s" as 3 hours', (windowHours) => {
    // Arrange
    const draft = { ...defaultRotationDraft(), enabled: true, windowHours };

    // Assert
    expect(validateRotationDraft(draft).windowHours).toBeUndefined();
    expect(toRotationInput(draft).rules?.duration).toBe('3h');
    expect(formatRotationDraftSchedule(draft)).toBe('rate(23 hours), window 3 hours');
  });

  it('should ask for a whole number of time units', () => {
    expect(
      validateRotationDraft({ ...defaultRotationDraft(), enabled: true, every: '' }).every,
    ).toBe('Enter a whole number.');
  });

  it.each([
    ['hours', '3', 'Enter a number from 4 to 23 hours.'],
    ['days', '0', 'Enter a number from 1 to 999 days.'],
    ['days', '1000', 'Enter a number from 1 to 999 days.'],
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

  it('should read a schedule into the builder, and one that does not fit as an expression', () => {
    expect(draftFromRotation(rotation({ automaticallyAfterDays: 7 }))).toMatchObject({
      mode: 'builder',
      timeUnit: 'days',
      every: '7',
      rotateImmediately: false,
    });
    expect(
      draftFromRotation(rotation({ scheduleExpression: 'rate(6 hours)', duration: '3h' })),
    ).toMatchObject({ mode: 'builder', timeUnit: 'hours', every: '6', windowHours: '3h' });
    expect(
      draftFromRotation(rotation({ scheduleExpression: 'cron(0 8 ? * MON *)' })),
    ).toMatchObject({ mode: 'builder', timeUnit: 'weeks', dayOfWeek: 'MON', startHour: '8' });
    expect(
      draftFromRotation(rotation({ scheduleExpression: 'cron(0 8 ? * MON,SAT *)' })),
    ).toMatchObject({ mode: 'expression', expression: 'cron(0 8 ? * MON,SAT *)' });
  });

  it('should keep a cron() schedule that Secrets Manager answers together with a day count', () => {
    // Arrange
    const scheduleExpression = 'cron(0 18 ? * SAT *)';
    const stored = rotation({ scheduleExpression, automaticallyAfterDays: 7 });
    const opened = draftFromRotation(stored);

    // Act
    const changes = toRotationChanges(stored, opened, { ...opened, windowHours: '3' });

    // Assert
    expect(opened).toMatchObject({ timeUnit: 'weeks', dayOfWeek: 'SAT', startHour: '18' });
    expect(changes?.rules).toEqual({ scheduleExpression, duration: '3h' });
  });

  it('should check a window again when only its schedule changed', () => {
    // Arrange
    const opened = draftFromRotation(
      rotation({ scheduleExpression: 'cron(0 18 ? * SAT *)', duration: '6h' }),
    );

    // Act
    const errors = validateRotationEdit(opened, { ...opened, startHour: '20' });

    // Assert
    expect(errors).toEqual({
      windowHours: 'The window has to end by midnight UTC. Enter 4 hours or less.',
    });
  });

  it('should send the stored schedule back as it is when only the window changed', () => {
    // Arrange: longer than the form allows, so checking it again would block the save
    const stored = rotation({ scheduleExpression: 'rate(36 hours)' });
    const opened = draftFromRotation(stored);
    const draft = { ...opened, windowHours: '2' };

    // Act
    const errors = validateRotationEdit(opened, draft);
    const changes = toRotationChanges(stored, opened, draft);

    // Assert
    expect(errors).toEqual({});
    expect(changes?.lambdaArn).toBeUndefined();
    expect(changes?.rules).toEqual({ scheduleExpression: 'rate(36 hours)', duration: '2h' });
  });

  it('should send all that the form shows when the user turns rotation on', () => {
    // Arrange
    const lambdaArn = 'arn:aws:lambda:us-east-1:000000000000:function:rotate';
    const stored = rotation({ enabled: false, lambdaArn, automaticallyAfterDays: 30 });
    const opened = draftFromRotation(stored);

    // Act
    const changes = toRotationChanges(stored, opened, { ...opened, enabled: true });

    // Assert
    expect(changes).toMatchObject({ lambdaArn, rules: { automaticallyAfterDays: 30 } });
  });

  it('should send nothing for a secret that was chosen for a strategy which is not selected', () => {
    // Arrange
    const stored = rotation({
      automaticallyAfterDays: 30,
      strategy: { adminSecretArn: null, versionId: 'v1' },
    });
    const opened = draftFromRotation(stored);

    // Act
    const changes = toRotationChanges(stored, opened, { ...opened, adminSecretArn: 'arn:admin' });

    // Assert
    expect(changes).toBeNull();
  });

  it('should leave the strategy alone when the value stopped to be one of a database', () => {
    // Arrange
    const stored = rotation({ automaticallyAfterDays: 30, strategy: null });
    const opened = draftFromRotation(stored);

    // Act
    const changes = toRotationChanges(stored, opened, {
      ...opened,
      strategy: 'alternating',
      adminSecretArn: 'arn:admin',
      windowHours: '2',
    });

    // Assert
    expect(changes?.rules).toEqual({ automaticallyAfterDays: 30, duration: '2h' });
    expect(changes?.strategy).toBeUndefined();
  });

  it('should send only the function when nothing else changed, and nothing without a change', () => {
    // Arrange
    const stored = rotation({ automaticallyAfterDays: 30 });
    const opened = draftFromRotation(stored);
    const lambdaArn = 'arn:aws:lambda:us-east-1:000000000000:function:other';

    // Act
    const changes = toRotationChanges(stored, opened, { ...opened, lambdaArn });

    // Assert
    expect(changes).toMatchObject({ lambdaArn, rotateImmediately: false });
    expect(changes?.rules).toBeUndefined();
    expect(toRotationChanges(stored, opened, { ...opened })).toBeNull();
  });
});
