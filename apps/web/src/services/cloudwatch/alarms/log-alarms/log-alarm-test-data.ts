import { createAlarm } from '../../cloudwatch-test-data';
import type { AlarmSummary, LogAlarmQuery } from '../alarms-types';

export const LOG_ALARM_ROLE_ARN = 'arn:aws:iam::000000000000:role/CloudWatchLogAlarmRole_ab12';

export function createLogAlarmQuery(overrides: Partial<LogAlarmQuery> = {}): LogAlarmQuery {
  return {
    queryString: 'fields @timestamp, @message | filter @message like /ERROR/',
    logGroupNames: ['/orders/api'],
    roleArn: LOG_ALARM_ROLE_ARN,
    scheduleExpression: 'rate(5 minutes)',
    startTimeOffset: 300,
    endTimeOffset: 0,
    aggregationExpression: 'count(*)',
    ...overrides,
  };
}

/** A log alarm as the API returns it: no metric fields, a scheduled query. */
export function createLogAlarm(name: string, overrides: Partial<AlarmSummary> = {}): AlarmSummary {
  return createAlarm(name, {
    type: 'LogAlarm',
    stateReason:
      'Threshold Crossed: 1 out of the last 1 query result [2.0] was greater than the threshold (1.0).',
    namespace: null,
    metricName: null,
    dimensions: [],
    statistic: null,
    period: null,
    evaluationPeriods: 2,
    datapointsToAlarm: 1,
    threshold: 1,
    logQuery: createLogAlarmQuery(),
    ...overrides,
  });
}
