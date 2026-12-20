import { describe, expect, it } from 'vitest';

import {
  createMuteRuleValues,
  formatDuration,
  muteRuleValuesFrom,
  toCreateMuteRuleInput,
  toMuteRuleSettings,
  validateMuteRule,
  type MuteRuleValues,
} from './mute-rule-model';

function recurringValues(changes: Partial<MuteRuleValues> = {}): MuteRuleValues {
  return {
    ...createMuteRuleValues(),
    name: ' nightly ',
    cronFields: ' 0  2 * * MON-FRI ',
    durationText: '90',
    durationUnit: 'minutes',
    timezone: 'Europe/Athens',
    alarmNames: ['orders-latency'],
    ...changes,
  };
}

describe('mute rule model', () => {
  it('should build a recurring rule with its window in UTC', () => {
    const input = toCreateMuteRuleInput(
      recurringValues({
        startDate: { date: '2026-12-20', time: '00:00:00' },
        expireDate: { date: '2027-01-10', time: '06:30' },
      }),
    );

    expect(input).toEqual({
      name: 'nightly',
      expression: 'cron(0 2 * * MON-FRI)',
      duration: 'PT90M',
      timezone: 'Europe/Athens',
      alarmNames: ['orders-latency'],
      startDate: '2026-12-20T00:00:00Z',
      expireDate: '2027-01-10T06:30:00Z',
    });
  });

  it('should build a one-time rule without a window', () => {
    const input = toCreateMuteRuleInput(
      recurringValues({
        scheduleType: 'one-time',
        startsAt: { date: '2026-12-24', time: '18:00:00' },
        durationText: '2',
        durationUnit: 'days',
        startDate: { date: '2026-12-20', time: '00:00:00' },
      }),
    );

    expect(input).toMatchObject({ expression: 'at(2026-12-24T18:00)', duration: 'P2D' });
    expect(input).not.toHaveProperty('startDate');
  });

  it('should explain each invalid setting', () => {
    const errors = validateMuteRule(
      recurringValues({
        cronFields: '0 2 * * ? *',
        durationText: '16',
        durationUnit: 'days',
        startDate: { date: '2026-12-20', time: '00:00:30' },
        expireDate: { date: '2026-12-19', time: '' },
        alarmNames: [],
      }),
      [
        {
          name: 'nightly',
          arn: '',
          status: null,
          muteType: null,
          expireDate: null,
          lastUpdatedTimestamp: null,
        },
      ],
    );

    expect(errors).toEqual({
      name: 'A mute rule named nightly already exists. Enter another name.',
      cronFields: 'Enter five fields: minute, hour, day of month, month and day of the week.',
      startDate: 'Mute rules take whole minutes. Set the seconds to 00.',
      expireDate: 'Enter both a date and a time for the expire date.',
      duration: 'Enter a duration from 1 minute to 15 days.',
      alarmNames: 'Choose at least one alarm.',
    });
  });

  it('should refuse an expire date before the start date', () => {
    const errors = validateMuteRule(
      recurringValues({
        startDate: { date: '2026-12-20', time: '10:00' },
        expireDate: { date: '2026-12-20', time: '09:00' },
      }),
      [],
    );

    expect(errors).toEqual({ expireDate: 'The expire date must be after the start date.' });
  });

  it('should read a saved recurring rule back into the form', () => {
    const values = muteRuleValuesFrom({
      name: 'nightly',
      arn: '',
      status: 'SCHEDULED',
      muteType: 'recurring',
      expireDate: '2027-01-10T06:30:00.000Z',
      lastUpdatedTimestamp: null,
      description: null,
      expression: 'cron(0 2 * * MON-FRI)',
      duration: 'PT90M',
      timezone: 'Europe/Athens',
      alarmNames: ['orders-latency'],
      startDate: '2026-12-20T00:00:00.000Z',
    });

    expect(values).toMatchObject({
      description: '',
      scheduleType: 'recurring',
      cronFields: '0 2 * * MON-FRI',
      durationText: '90',
      durationUnit: 'minutes',
      startDate: { date: '2026-12-20', time: '00:00:00' },
      expireDate: { date: '2027-01-10', time: '06:30:00' },
    });
    expect(toMuteRuleSettings(values)).toEqual({
      expression: 'cron(0 2 * * MON-FRI)',
      duration: 'PT90M',
      timezone: 'Europe/Athens',
      alarmNames: ['orders-latency'],
      startDate: '2026-12-20T00:00:00Z',
      expireDate: '2027-01-10T06:30:00Z',
    });
  });

  it.each([
    ['PT2H', '2', 'hours'],
    ['P1D', '1', 'days'],
    ['PT1H30M', '90', 'minutes'],
    ['PT30S', '', 'hours'],
  ])('should read the duration %s as %s %s', (duration, durationText, durationUnit) => {
    const values = muteRuleValuesFrom({
      name: 'once',
      arn: '',
      status: null,
      muteType: 'one-time',
      expireDate: null,
      lastUpdatedTimestamp: null,
      description: 'Release',
      expression: 'at(2026-12-24T18:00)',
      duration,
      timezone: '',
      alarmNames: [],
      startDate: null,
    });

    expect(values).toMatchObject({
      scheduleType: 'one-time',
      startsAt: { date: '2026-12-24', time: '18:00:00' },
      timezone: 'UTC',
      durationText,
      durationUnit,
    });
  });

  it.each([
    ['PT4H', '4 hours'],
    ['P2DT12H', '2 days 12 hours'],
    ['PT1M', '1 minute'],
    ['P1W', 'P1W'],
  ])('should read %s as %s', (duration, text) => {
    expect(formatDuration(duration)).toBe(text);
  });
});
