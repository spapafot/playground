import {
  DEFAULT_PERIOD_SECONDS,
  DEFAULT_STATISTIC,
  isStatistic,
} from '../../metrics/metrics-format';
import type { GraphedMetric, MetricSummary } from '../../metrics/metrics-types';
import type {
  AlarmState,
  ComparisonOperator,
  CreateAlarmInput,
  TreatMissingData,
} from '../alarms-types';

export const STEP_INDEX = { metric: 0, actions: 1, details: 2, review: 3 } as const;
export const STEP_TITLES = [
  'Specify metric and conditions',
  'Configure actions',
  'Add alarm details',
  'Preview and create',
] as const;

const MAX_NAME_LENGTH = 255;
const MAX_DESCRIPTION_LENGTH = 1024;
const WHOLE_NUMBER_PATTERN = /^\d+$/;
const DEFAULT_DATAPOINTS = '1';
/** PutMetricAlarm takes at most five actions for each alarm state. */
export const MAX_TOPICS_PER_STATE = 5;

export interface NotificationDraft {
  state: AlarmState;
  topicArn: string | null;
}

export interface AlarmWizardValues {
  metric: MetricSummary | null;
  statistic: string;
  period: number;
  comparisonOperator: ComparisonOperator;
  thresholdText: string;
  datapointsToAlarmText: string;
  evaluationPeriodsText: string;
  treatMissingData: TreatMissingData;
  notifications: NotificationDraft[];
  name: string;
  description: string;
}

export interface MetricStepErrors {
  metric?: string;
  statistic?: string;
  threshold?: string;
  datapoints?: string;
}

export interface DetailsStepErrors {
  name?: string;
  description?: string;
}

export function createInitialValues(): AlarmWizardValues {
  return {
    metric: null,
    statistic: DEFAULT_STATISTIC,
    period: DEFAULT_PERIOD_SECONDS,
    comparisonOperator: 'GreaterThanThreshold',
    thresholdText: '',
    datapointsToAlarmText: DEFAULT_DATAPOINTS,
    evaluationPeriodsText: DEFAULT_DATAPOINTS,
    treatMissingData: 'missing',
    notifications: [],
    name: '',
    description: '',
  };
}

/** A finite number, or null; an empty field is not 0. */
export function parseThreshold(text: string): number | null {
  if (text.trim() === '') {
    return null;
  }
  const value = Number(text);
  return Number.isFinite(value) ? value : null;
}

function parseWholeNumber(text: string): number | null {
  const trimmed = text.trim();
  return WHOLE_NUMBER_PATTERN.test(trimmed) && Number(trimmed) > 0 ? Number(trimmed) : null;
}

export function validateMetricStep(values: AlarmWizardValues): MetricStepErrors {
  const errors: MetricStepErrors = {};
  if (!values.metric) {
    errors.metric = 'Select a metric.';
  }
  if (!isStatistic(values.statistic.trim())) {
    errors.statistic = 'Enter a statistic such as Average, Sum or p90.';
  }
  if (parseThreshold(values.thresholdText) === null) {
    errors.threshold = 'Must be a number.';
  }
  const datapoints = parseWholeNumber(values.datapointsToAlarmText);
  const evaluationPeriods = parseWholeNumber(values.evaluationPeriodsText);
  if (datapoints === null || evaluationPeriods === null) {
    errors.datapoints = 'Enter whole numbers of 1 or more.';
  } else if (datapoints > evaluationPeriods) {
    errors.datapoints = 'Datapoints to alarm must be less than or equal to the evaluation period.';
  }
  return errors;
}

/**
 * One error per notification row, or null when the row is complete. A row whose topic would be
 * a sixth different topic for the same state is an error, since PutMetricAlarm takes five.
 */
export function validateActionsStep(values: AlarmWizardValues): Array<string | null> {
  const topicsByState = new Map<AlarmState, Set<string>>();
  return values.notifications.map((notification) => {
    if (!notification.topicArn) {
      return 'Select an SNS topic.';
    }
    const topics = topicsByState.get(notification.state) ?? new Set<string>();
    topicsByState.set(notification.state, topics);
    if (!topics.has(notification.topicArn) && topics.size >= MAX_TOPICS_PER_STATE) {
      return `An alarm can notify at most ${MAX_TOPICS_PER_STATE} topics for each state.`;
    }
    topics.add(notification.topicArn);
    return null;
  });
}

export function validateDetailsStep(values: AlarmWizardValues): DetailsStepErrors {
  const errors: DetailsStepErrors = {};
  const name = values.name.trim();
  if (!name) {
    errors.name = 'Enter an alarm name.';
  } else if (name.length > MAX_NAME_LENGTH) {
    errors.name = `Alarm names can be up to ${MAX_NAME_LENGTH} characters long.`;
  }
  if (values.description.length > MAX_DESCRIPTION_LENGTH) {
    errors.description = `Descriptions can be up to ${MAX_DESCRIPTION_LENGTH} characters long.`;
  }
  return errors;
}

function hasErrors(errors: object): boolean {
  return Object.values(errors).some(Boolean);
}

export function isStepValid(stepIndex: number, values: AlarmWizardValues): boolean {
  if (stepIndex === STEP_INDEX.metric) return !hasErrors(validateMetricStep(values));
  if (stepIndex === STEP_INDEX.actions) return validateActionsStep(values).every((error) => !error);
  if (stepIndex === STEP_INDEX.details) return !hasErrors(validateDetailsStep(values));
  return true;
}

/** The metric with its statistic and period, as the preview graph draws it. */
export function toGraphedMetric(values: AlarmWizardValues): GraphedMetric | null {
  if (!values.metric) {
    return null;
  }
  const statistic = values.statistic.trim();
  return {
    ...values.metric,
    stat: isStatistic(statistic) ? statistic : DEFAULT_STATISTIC,
    period: values.period,
  };
}

function topicsFor(notifications: readonly NotificationDraft[], state: AlarmState): string[] {
  const arns = notifications
    .filter((notification) => notification.state === state && notification.topicArn)
    .map((notification) => notification.topicArn ?? '');
  return [...new Set(arns)];
}

/** Call after every step validated; invalid numbers fall back to safe values. */
export function toCreateInput(values: AlarmWizardValues): CreateAlarmInput {
  const metric = values.metric;
  if (!metric) {
    throw new Error('The alarm has no metric.');
  }
  const description = values.description.trim();
  return {
    name: values.name.trim(),
    description: description || undefined,
    namespace: metric.namespace,
    metricName: metric.metricName,
    dimensions: metric.dimensions,
    statistic: values.statistic.trim(),
    period: values.period,
    evaluationPeriods: parseWholeNumber(values.evaluationPeriodsText) ?? 1,
    datapointsToAlarm: parseWholeNumber(values.datapointsToAlarmText) ?? 1,
    threshold: parseThreshold(values.thresholdText) ?? 0,
    comparisonOperator: values.comparisonOperator,
    treatMissingData: values.treatMissingData,
    alarmActions: topicsFor(values.notifications, 'ALARM'),
    okActions: topicsFor(values.notifications, 'OK'),
    insufficientDataActions: topicsFor(values.notifications, 'INSUFFICIENT_DATA'),
  };
}
