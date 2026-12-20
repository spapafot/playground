import { describe, expect, it } from 'vitest';

import {
  createLogAlarmValues,
  endOffsetOptions,
  logAlarmValuesFrom,
  scheduleOptions,
  toRoleChoice,
  validateLogStep,
} from './log-alarm-model';
import { createLogAlarm, LOG_ALARM_ROLE_ARN } from './log-alarm-test-data';

const QUERY = 'fields @message | filter @message like /ERROR/';

function validValues() {
  return { ...createLogAlarmValues(), logGroupNames: ['/orders/api'], queryString: QUERY };
}

describe('validateLogStep', () => {
  it('should accept a filter query with a log group and a new role', () => {
    expect(validateLogStep(validValues())).toEqual({});
  });

  it.each([
    'stats count(*)',
    `${QUERY} | stats count(*) by bin(5m)`,
    `${QUERY} |STATS avg(latency)`,
  ])('should refuse the query %s, which runs its own stats', (queryString) => {
    const errors = validateLogStep({ ...validValues(), queryString });

    expect(errors.query).toMatch(/^Remove the stats command/);
  });

  it('should accept a query that only mentions stats in a filter', () => {
    const errors = validateLogStep({
      ...validValues(),
      queryString: 'filter @message like /stats/',
    });

    expect(errors.query).toBeUndefined();
  });

  it('should ask for log groups, a query, an aggregation and a time range that ends after it starts', () => {
    const errors = validateLogStep({
      ...createLogAlarmValues(),
      aggregationExpression: ' ',
      startTimeOffset: 300,
      endTimeOffset: 300,
    });

    expect(errors).toEqual({
      logGroups: 'Choose at least one log group.',
      query: 'Enter a query.',
      aggregation: 'Enter an aggregation such as count(*).',
      timeRange: 'The time range must end after it starts.',
    });
  });

  it('should show a new role name the API refused as taken', () => {
    const values = { ...validValues(), role: { mode: 'new' as const, roleName: 'taken' } };

    const errors = validateLogStep(values, { refusedRoleNames: new Set(['taken']) });

    expect(errors.role).toBe(
      'A role named taken already exists. Choose it as an existing role or enter another name.',
    );
  });
});

describe('logAlarmValuesFrom', () => {
  it('should read the query of a log alarm with its role as an existing one', () => {
    const alarm = createLogAlarm('orders-errors');

    const values = logAlarmValuesFrom(alarm);

    expect(values).toMatchObject({
      logGroupNames: alarm.logQuery?.logGroupNames,
      queryString: alarm.logQuery?.queryString,
      role: { mode: 'existing', roleArn: LOG_ALARM_ROLE_ARN },
    });
    expect(toRoleChoice(values.role)).toEqual({ roleArn: LOG_ALARM_ROLE_ARN });
  });
});

describe('schedule and time range options', () => {
  it('should keep a schedule or offset the alarm has but the lists do not', () => {
    expect(scheduleOptions('cron(0 * * * ? *)').at(-1)).toEqual({
      value: 'cron(0 * * * ? *)',
      label: 'cron(0 * * * ? *)',
    });
    expect(endOffsetOptions(120).map((option) => option.label)).toContain('2 minutes before');
    expect(endOffsetOptions(0)[0]).toEqual({ value: '0', label: 'The time of the run' });
  });
});
