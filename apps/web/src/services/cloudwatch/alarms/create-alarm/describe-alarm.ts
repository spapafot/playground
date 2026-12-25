import type { FieldTexts } from '../../../../utils/edited-form';
import { describeServiceRole } from '../../describe-service-role';
import { formatPeriod } from '../../metrics/metrics-format';
import { describeActions } from '../actions/alarm-actions-model';
import { anomalyConditionLabel, comparisonSymbol, treatMissingDataLabel } from '../alarm-format';
import { formatQueryTimeRange, formatSchedule } from '../log-alarms/log-alarm-format';
import { alarmQuerySql } from './alarm-query-model';
import { isAnomalyThreshold, isQueryAlarm, type AlarmWizardValues } from './create-alarm-model';

function describeMetric({ metric }: AlarmWizardValues): string {
  if (!metric) return '';
  const dimensions = metric.dimensions.map(({ name, value }) => `${name}: ${value}`).join(', ');
  return `${metric.namespace} ${metric.metricName}${dimensions && ` (${dimensions})`}`;
}

function describeThreshold(values: AlarmWizardValues): string {
  return isAnomalyThreshold(values)
    ? `${anomalyConditionLabel(values.anomalyOperator)} (width: ${values.bandWidthText})`
    : `${comparisonSymbol(values.comparisonOperator)} ${values.thresholdText}`;
}

function describeLogQuery({ log }: AlarmWizardValues): FieldTexts {
  return {
    'Log groups': log.logGroupNames.join(', '),
    Query: log.queryString,
    Aggregation: log.aggregationExpression,
    Schedule: formatSchedule(log.scheduleExpression),
    'Query time range': formatQueryTimeRange(log.startTimeOffset, log.endTimeOffset),
    'Service role': describeServiceRole(log.role),
  };
}

function describeMath({ evaluation: { math } }: AlarmWizardValues): FieldTexts {
  return {
    'Math expression': math?.expression ?? '',
    'Expression label': math?.label ?? '',
    'Metrics of the expression': (math?.otherMetrics ?? [])
      .map(({ id, namespace, metricName, statistic }) =>
        [`${id}:`, namespace, metricName, `(${statistic})`].join(' '),
      )
      .join(', '),
  };
}

function describeWatched(values: AlarmWizardValues): FieldTexts {
  const { evaluationWindow, timezone, warmUp, warmUpMinutesText } = values.evaluation;
  const isQuery = isQueryAlarm(values);
  return {
    Metric: isQuery ? '' : describeMetric(values),
    'Metrics Insights query': isQuery ? alarmQuerySql(values.query) : '',
    Label: isQuery ? values.query.label : '',
    Statistic: isQuery ? '' : values.statistic,
    Period: formatPeriod(values.period),
    ...describeMath(values),
    'Evaluation window':
      evaluationWindow === 'wallClock' ? `Wall clock (${timezone || 'UTC'})` : 'Sliding',
    'Warm-up period': warmUp
      ? `${warmUpMinutesText} minutes${values.evaluation.warmUpWaitForFullPeriod ? ', always all of them' : ''}`
      : '',
  };
}

/** What the fields say, to name the stored values that a save replaces. */
export function describeAlarm(values: AlarmWizardValues): FieldTexts {
  const isLogAlarm = values.dataSource === 'logs';
  return {
    ...(isLogAlarm ? describeLogQuery(values) : describeWatched(values)),
    Conditions: describeThreshold(values),
    [isLogAlarm ? 'Query results to alarm' : 'Datapoints to alarm']:
      `${values.datapointsToAlarmText} out of ${values.evaluationPeriodsText}`,
    'Missing data treatment': treatMissingDataLabel(values.treatMissingData),
    Actions: describeActions(values.actions, values.keptActions),
    'Alarm description': values.description,
  };
}
