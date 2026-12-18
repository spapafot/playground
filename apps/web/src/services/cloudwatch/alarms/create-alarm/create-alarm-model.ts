import {
  DEFAULT_PERIOD_SECONDS,
  DEFAULT_STATISTIC,
  isStatistic,
} from '../../metrics/metrics-format';
import type { GraphedMetric, MetricSummary } from '../../metrics/metrics-types';
import { toTagMap, validateTags, type TagDraft } from '../../../../utils/tags';
import { COMPARISON_OPERATORS, TREAT_MISSING_DATA_OPTIONS } from '../alarm-format';
import {
  splitAlarmActions,
  toActionArns,
  validateActionDrafts,
  watchesInstance,
  type AlarmActionDraft,
  type KeptAction,
} from '../actions/alarm-actions-model';
import type {
  AlarmSummary,
  ComparisonOperator,
  CreateAlarmInput,
  MetricAlarmSettings,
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

export interface AlarmWizardValues {
  metric: MetricSummary | null;
  statistic: string;
  period: number;
  comparisonOperator: ComparisonOperator;
  thresholdText: string;
  datapointsToAlarmText: string;
  evaluationPeriodsText: string;
  treatMissingData: TreatMissingData;
  actions: AlarmActionDraft[];
  /** Actions of an edited alarm that the wizard can't edit; saving keeps them. */
  keptActions: KeptAction[];
  name: string;
  description: string;
  /** Tags are set when the alarm is created; an edit leaves them to the Tags tab. */
  tags: TagDraft[];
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
  tags?: Array<string | null>;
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
    actions: [],
    keptActions: [],
    name: '',
    description: '',
    tags: [],
  };
}

function isComparisonOperator(value: string): value is ComparisonOperator {
  return COMPARISON_OPERATORS.some((operator) => operator.value === value);
}

function isTreatMissingData(value: string): value is TreatMissingData {
  return TREAT_MISSING_DATA_OPTIONS.some((option) => option.value === value);
}

/** The wizard's values for an existing metric alarm, to edit it. */
export function valuesFromAlarm(alarm: AlarmSummary): AlarmWizardValues {
  const initial = createInitialValues();
  const { drafts, keptActions } = splitAlarmActions(alarm);
  return {
    ...initial,
    metric:
      alarm.namespace && alarm.metricName
        ? { namespace: alarm.namespace, metricName: alarm.metricName, dimensions: alarm.dimensions }
        : null,
    statistic: alarm.statistic ?? initial.statistic,
    period: alarm.period ?? initial.period,
    comparisonOperator: isComparisonOperator(alarm.comparisonOperator)
      ? alarm.comparisonOperator
      : initial.comparisonOperator,
    thresholdText: alarm.threshold === null ? '' : String(alarm.threshold),
    datapointsToAlarmText: String(alarm.datapointsToAlarm ?? alarm.evaluationPeriods),
    evaluationPeriodsText: String(alarm.evaluationPeriods),
    treatMissingData: isTreatMissingData(alarm.treatMissingData)
      ? alarm.treatMissingData
      : initial.treatMissingData,
    actions: drafts,
    keptActions,
    name: alarm.name,
    description: alarm.description ?? '',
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

export function metricWatchesInstance(values: AlarmWizardValues): boolean {
  return watchesInstance(values.metric?.dimensions ?? []);
}

/** One error per action, or null when it is complete. */
export function validateActionsStep(values: AlarmWizardValues): Array<string | null> {
  return validateActionDrafts(values.actions, {
    watchesInstance: metricWatchesInstance(values),
    keptActions: values.keptActions,
  });
}

/** Names of the other alarms, so a taken name shows on the field before the create fails. */
export interface NameCheck {
  takenNames: ReadonlySet<string>;
}

export function validateDetailsStep(
  values: AlarmWizardValues,
  { takenNames }: NameCheck = { takenNames: new Set() },
): DetailsStepErrors {
  const errors: DetailsStepErrors = {};
  const name = values.name.trim();
  if (!name) {
    errors.name = 'Enter an alarm name.';
  } else if (name.length > MAX_NAME_LENGTH) {
    errors.name = `Alarm names can be up to ${MAX_NAME_LENGTH} characters long.`;
  } else if (takenNames.has(name)) {
    errors.name = `An alarm named ${name} already exists. Enter another name.`;
  }
  if (values.description.length > MAX_DESCRIPTION_LENGTH) {
    errors.description = `Descriptions can be up to ${MAX_DESCRIPTION_LENGTH} characters long.`;
  }
  const tagErrors = validateTags(values.tags);
  if (tagErrors.some(Boolean)) {
    errors.tags = tagErrors;
  }
  return errors;
}

function hasErrors(errors: object): boolean {
  return Object.values(errors).some(Boolean);
}

export function isStepValid(
  stepIndex: number,
  values: AlarmWizardValues,
  nameCheck?: NameCheck,
): boolean {
  if (stepIndex === STEP_INDEX.metric) return !hasErrors(validateMetricStep(values));
  if (stepIndex === STEP_INDEX.actions) return validateActionsStep(values).every((error) => !error);
  if (stepIndex === STEP_INDEX.details) {
    return !hasErrors(validateDetailsStep(values, nameCheck));
  }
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

/** Every setting but the name and tags. Call after every step validated. */
export function toAlarmSettings(values: AlarmWizardValues): MetricAlarmSettings {
  const metric = values.metric;
  if (!metric) {
    throw new Error('The alarm has no metric.');
  }
  const description = values.description.trim();
  return {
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
    ...toActionArns(values.actions, values.keptActions),
  };
}

/** Call after every step validated; invalid numbers fall back to safe values. */
export function toCreateInput(values: AlarmWizardValues): CreateAlarmInput {
  const tags = toTagMap(values.tags);
  return {
    name: values.name.trim(),
    ...toAlarmSettings(values),
    ...(Object.keys(tags).length > 0 ? { tags } : {}),
  };
}
