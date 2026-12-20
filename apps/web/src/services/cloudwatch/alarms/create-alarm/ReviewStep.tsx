import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { formatPeriod } from '../../metrics/metrics-format';
import {
  ALARM_STATE_DISPLAY,
  ANOMALY_COMPARISON_OPERATORS,
  comparisonSymbol,
  formatEvaluationWindow,
  formatWarmUp,
  treatMissingDataLabel,
} from '../alarm-format';
import { useSnsTopics } from '../alarms-queries';
import {
  actionKindOf,
  actionTypeLabel,
  actionsByState,
  describeActionTarget,
  toActionArns,
} from '../actions/alarm-actions-model';
import { formatQueryTimeRange, formatSchedule, roleNameOf } from '../log-alarms/log-alarm-format';
import { alarmQuerySql } from './alarm-query-model';
import {
  STEP_INDEX,
  STEP_TITLES,
  isAnomalyThreshold,
  isQueryAlarm,
  type AlarmWizardValues,
} from './create-alarm-model';

interface ReviewStepProps {
  values: AlarmWizardValues;
  isEdit: boolean;
  onEdit: (stepIndex: number) => void;
}

/** "Send a notification to alerts", or the action type and what it does. */
export function describeAction(arn: string, topicNames: ReadonlyMap<string, string>): string {
  const target = describeActionTarget(arn, { topics: topicNames });
  return actionKindOf(arn) === 'notification'
    ? `Send a notification to ${target}`
    : `${actionTypeLabel(arn)}: ${target}`;
}

function StepHeader({ stepIndex, onEdit }: { stepIndex: number; onEdit: (index: number) => void }) {
  return (
    <Header variant="h2" actions={<Button onClick={() => onEdit(stepIndex)}>Edit</Button>}>
      {`Step ${stepIndex + 1}: ${STEP_TITLES[stepIndex] ?? ''}`}
    </Header>
  );
}

function thresholdSettings(values: AlarmWizardValues) {
  const math = values.evaluation.math;
  const metricName = isQueryAlarm(values)
    ? values.query.label.trim() || 'Query'
    : math
      ? math.label.trim() || math.expression.trim()
      : (values.metric?.metricName ?? '-');
  if (isAnomalyThreshold(values)) {
    const operator = ANOMALY_COMPARISON_OPERATORS.find(
      (candidate) => candidate.value === values.anomalyOperator,
    );
    return [
      { label: 'Threshold type', value: 'Anomaly detection' },
      { label: 'Conditions', value: `${metricName}: ${operator?.label.toLowerCase() ?? '-'}` },
      { label: 'Anomaly detection threshold', value: values.bandWidthText.trim() },
    ];
  }
  return [
    { label: 'Threshold type', value: 'Static' },
    {
      label: 'Conditions',
      value: `${metricName} ${comparisonSymbol(values.comparisonOperator)} ${values.thresholdText}`,
    },
  ];
}

function logSettings(values: AlarmWizardValues) {
  const { log } = values;
  const role = log.role;
  return [
    { label: 'Data source', value: 'Logs' },
    { label: 'Log groups', value: log.logGroupNames.join(', ') || '-' },
    { label: 'Query', value: <Box variant="code">{log.queryString.trim() || '-'}</Box> },
    { label: 'Aggregation', value: log.aggregationExpression.trim() || '-' },
    { label: 'Schedule', value: formatSchedule(log.scheduleExpression) },
    {
      label: 'Query time range',
      value: formatQueryTimeRange(log.startTimeOffset, log.endTimeOffset),
    },
    {
      label: 'Service role',
      value:
        role.mode === 'new'
          ? `New role ${role.roleName}`
          : role.roleArn
            ? roleNameOf(role.roleArn)
            : '-',
    },
    {
      label: 'Conditions',
      value: `${log.aggregationExpression.trim()} ${comparisonSymbol(values.comparisonOperator)} ${values.thresholdText}`,
    },
    {
      label: 'Query results to alarm',
      value: `${values.datapointsToAlarmText} out of ${values.evaluationPeriodsText}`,
    },
    { label: 'Missing data treatment', value: treatMissingDataLabel(values.treatMissingData) },
  ];
}

/** Step 1 of an alarm on a Metrics Insights query. */
function querySettings(values: AlarmWizardValues) {
  return [
    { label: 'Type', value: 'Metrics Insights query' },
    {
      label: 'Metrics Insights query',
      value: <Box variant="code">{alarmQuerySql(values.query) || '-'}</Box>,
    },
    { label: 'Label', value: values.query.label.trim() || '-' },
    { label: 'Period', value: formatPeriod(values.period) },
  ];
}

function metricSettings(values: AlarmWizardValues) {
  const metric = values.metric;
  return [
    { label: 'Namespace', value: metric?.namespace ?? '-' },
    { label: 'Metric name', value: metric?.metricName ?? '-' },
    ...(metric?.dimensions ?? []).map((dimension) => ({
      label: dimension.name,
      value: dimension.value,
    })),
    { label: 'Statistic', value: values.statistic },
    { label: 'Period', value: formatPeriod(values.period) },
    ...mathSettings(values),
  ];
}

function mathSettings(values: AlarmWizardValues) {
  const math = values.evaluation.math;
  if (!math) return [];
  const otherMetrics = math.otherMetrics.map(
    (metric) => `${metric.id}: ${metric.namespace} ${metric.metricName} (${metric.statistic})`,
  );
  return [
    { label: 'Math expression', value: <Box variant="code">{math.expression.trim()}</Box> },
    { label: 'Expression label', value: math.label.trim() || '-' },
    {
      label: 'Metrics of the expression',
      value: [`${math.mainMetricId}: the alarm's metric`, ...otherMetrics].join('; '),
    },
  ];
}

function evaluationSettings(values: AlarmWizardValues) {
  const { evaluation } = values;
  return [
    {
      label: 'Evaluation window',
      value: formatEvaluationWindow(
        evaluation.evaluationWindow === 'wallClock'
          ? { timezone: evaluation.timezone.trim() }
          : null,
      ),
    },
    {
      label: 'Warm-up period',
      value: formatWarmUp(
        evaluation.warmUp
          ? {
              minutes: Number(evaluation.warmUpMinutesText.trim()),
              waitForFullPeriod: evaluation.warmUpWaitForFullPeriod,
            }
          : null,
      ),
    },
  ];
}

/** Step 4 of Create alarm (built without a capture): every setting, with an Edit per step. */
export function ReviewStep({ values, isEdit, onEdit }: ReviewStepProps) {
  const topicNames = new Map((useSnsTopics().data ?? []).map((topic) => [topic.arn, topic.name]));
  const actions = actionsByState(toActionArns(values.actions, values.keptActions));
  const tags = values.tags.filter((tag) => tag.key.trim());

  return (
    <SpaceBetween size="l">
      <Container header={<StepHeader stepIndex={STEP_INDEX.metric} onEdit={onEdit} />}>
        <KeyValuePairs
          columns={3}
          items={
            values.dataSource === 'logs'
              ? logSettings(values)
              : [
                  ...(isQueryAlarm(values) ? querySettings(values) : metricSettings(values)),
                  ...thresholdSettings(values),
                  {
                    label: 'Datapoints to alarm',
                    value: `${values.datapointsToAlarmText} out of ${values.evaluationPeriodsText}`,
                  },
                  {
                    label: 'Missing data treatment',
                    value: treatMissingDataLabel(values.treatMissingData),
                  },
                  ...evaluationSettings(values),
                ]
          }
        />
      </Container>
      <Container header={<StepHeader stepIndex={STEP_INDEX.actions} onEdit={onEdit} />}>
        {actions.length === 0 ? (
          <Box color="text-body-secondary">No actions</Box>
        ) : (
          <KeyValuePairs
            columns={2}
            items={actions.map((action) => ({
              label: `When ${ALARM_STATE_DISPLAY[action.state].triggerLabel}`,
              value: describeAction(action.arn, topicNames),
            }))}
          />
        )}
      </Container>
      <Container header={<StepHeader stepIndex={STEP_INDEX.details} onEdit={onEdit} />}>
        <KeyValuePairs
          columns={2}
          items={[
            { label: 'Alarm name', value: values.name.trim() || '-' },
            { label: 'Alarm description', value: values.description.trim() || '-' },
            ...(isEdit
              ? []
              : [
                  {
                    label: 'Tags',
                    value:
                      tags.length > 0
                        ? tags.map((tag) => `${tag.key.trim()}: ${tag.value || '-'}`).join(', ')
                        : '-',
                  },
                ]),
          ]}
        />
      </Container>
    </SpaceBetween>
  );
}
