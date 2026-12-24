import {
  DEFAULT_PERIOD_SECONDS,
  DEFAULT_STATISTIC,
  isStatistic,
} from '../../metrics/metrics-format';
import type { GraphedMetric, MetricSummary } from '../../metrics/metrics-types';
import { toTagMap, validateTags, type TagDraft } from '../../../../utils/tags';
import {
  COMPARISON_OPERATORS,
  TREAT_MISSING_DATA_OPTIONS,
  isAnomalyComparisonOperator,
} from '../alarm-format';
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
  AnomalyComparisonOperator,
  ComparisonOperator,
  CreateAlarmInput,
  CreateLogAlarmInput,
  CreateQueryAlarmInput,
  LogAlarmSettings,
  MetricAlarmSettings,
  QueryAlarmSettings,
  TreatMissingData,
} from '../alarms-types';
import {
  alarmQuerySql,
  alarmQueryValuesFrom,
  createAlarmQueryValues,
  validateAlarmQuery,
  type AlarmQueryErrors,
  type AlarmQueryValues,
} from './alarm-query-model';
import {
  createEvaluationValues,
  evaluationValuesFrom,
  toEvaluationSettings,
  validateEvaluation,
  type AlarmEvaluationValues,
  type EvaluationErrors,
} from './alarm-evaluation-model';
import {
  MAX_QUERY_RESULTS,
  createLogAlarmValues,
  logAlarmValuesFrom,
  toRoleChoice,
  validateLogStep,
  type LogAlarmValues,
  type LogStepErrors,
} from '../log-alarms/log-alarm-model';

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
/** The console's default band: 2 standard deviations. */
const DEFAULT_BAND_WIDTH = '2';

/** Metrics for a metric alarm, Logs for a log alarm on a scheduled query. */
export type AlarmDataSource = 'metrics' | 'logs';

/** A metric chosen in Select metric, or a Metrics Insights query. */
export type AlarmMetricType = 'classic' | 'query';

/** A static value, or a band of expected values around the metric. */
export type ThresholdType = 'static' | 'anomaly';

export interface AlarmWizardValues {
  dataSource: AlarmDataSource;
  metricType: AlarmMetricType;
  metric: MetricSummary | null;
  /** The Metrics Insights query of an alarm of the query type. */
  query: AlarmQueryValues;
  statistic: string;
  period: number;
  thresholdType: ThresholdType;
  comparisonOperator: ComparisonOperator;
  thresholdText: string;
  anomalyOperator: AnomalyComparisonOperator;
  /** Standard deviations of the anomaly detection band. */
  bandWidthText: string;
  datapointsToAlarmText: string;
  evaluationPeriodsText: string;
  treatMissingData: TreatMissingData;
  /** Metric math, the evaluation window and the warm-up of a metric alarm. */
  evaluation: AlarmEvaluationValues;
  /** The scheduled query of a log alarm; datapoints hold its M out of N query results. */
  log: LogAlarmValues;
  actions: AlarmActionDraft[];
  /** Actions of an edited alarm that the wizard can't edit; saving keeps them. */
  keptActions: KeptAction[];
  name: string;
  description: string;
  /** Tags are set when the alarm is created; an edit leaves them to the Tags tab. */
  tags: TagDraft[];
}

export interface MetricStepErrors extends LogStepErrors, EvaluationErrors, AlarmQueryErrors {
  metric?: string;
  statistic?: string;
  threshold?: string;
  bandWidth?: string;
  datapoints?: string;
}

export interface DetailsStepErrors {
  name?: string;
  description?: string;
  tags?: Array<string | null>;
}

export function createInitialValues(): AlarmWizardValues {
  return {
    dataSource: 'metrics',
    metricType: 'classic',
    metric: null,
    query: createAlarmQueryValues(),
    statistic: DEFAULT_STATISTIC,
    period: DEFAULT_PERIOD_SECONDS,
    thresholdType: 'static',
    comparisonOperator: 'GreaterThanThreshold',
    thresholdText: '',
    anomalyOperator: 'LessThanLowerOrGreaterThanUpperThreshold',
    bandWidthText: DEFAULT_BAND_WIDTH,
    datapointsToAlarmText: DEFAULT_DATAPOINTS,
    evaluationPeriodsText: DEFAULT_DATAPOINTS,
    treatMissingData: 'missing',
    evaluation: createEvaluationValues(),
    log: createLogAlarmValues(),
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

function thresholdValuesFrom(
  alarm: AlarmSummary,
  initial: AlarmWizardValues,
): Pick<
  AlarmWizardValues,
  'thresholdType' | 'comparisonOperator' | 'thresholdText' | 'anomalyOperator' | 'bandWidthText'
> {
  const bandWidth = alarm.anomalyBandWidth;
  if (isAnomalyComparisonOperator(alarm.comparisonOperator) && typeof bandWidth === 'number') {
    return {
      thresholdType: 'anomaly',
      comparisonOperator: initial.comparisonOperator,
      thresholdText: '',
      anomalyOperator: alarm.comparisonOperator,
      bandWidthText: String(bandWidth),
    };
  }
  return {
    thresholdType: 'static',
    comparisonOperator: isComparisonOperator(alarm.comparisonOperator)
      ? alarm.comparisonOperator
      : initial.comparisonOperator,
    thresholdText: alarm.threshold === null ? '' : String(alarm.threshold),
    anomalyOperator: initial.anomalyOperator,
    bandWidthText: initial.bandWidthText,
  };
}

/** The wizard's values for an existing metric or log alarm, to edit it. */
export function valuesFromAlarm(alarm: AlarmSummary): AlarmWizardValues {
  const initial = createInitialValues();
  const { drafts, keptActions } = splitAlarmActions(alarm);
  return {
    ...initial,
    dataSource: alarm.type === 'LogAlarm' ? 'logs' : 'metrics',
    metricType: alarm.insightsQuery ? 'query' : 'classic',
    query: alarm.insightsQuery ? alarmQueryValuesFrom(alarm.insightsQuery) : initial.query,
    log: alarm.type === 'LogAlarm' ? logAlarmValuesFrom(alarm) : initial.log,
    metric:
      alarm.namespace && alarm.metricName
        ? { namespace: alarm.namespace, metricName: alarm.metricName, dimensions: alarm.dimensions }
        : null,
    statistic: alarm.statistic ?? initial.statistic,
    period: alarm.period ?? initial.period,
    ...thresholdValuesFrom(alarm, initial),
    datapointsToAlarmText: String(alarm.datapointsToAlarm ?? alarm.evaluationPeriods),
    evaluationPeriodsText: String(alarm.evaluationPeriods),
    treatMissingData: isTreatMissingData(alarm.treatMissingData)
      ? alarm.treatMissingData
      : initial.treatMissingData,
    evaluation: alarm.type === 'MetricAlarm' ? evaluationValuesFrom(alarm) : initial.evaluation,
    actions: drafts,
    keptActions,
    name: alarm.name,
    description: alarm.description ?? '',
  };
}

/** True for an alarm on a Metrics Insights query rather than a metric. */
export function isQueryAlarm(values: AlarmWizardValues): boolean {
  return values.dataSource === 'metrics' && values.metricType === 'query';
}

/** Log alarms, metric math alarms and query alarms take static thresholds only. */
export function isAnomalyThreshold(values: AlarmWizardValues): boolean {
  return (
    values.dataSource === 'metrics' &&
    values.metricType === 'classic' &&
    values.thresholdType === 'anomaly' &&
    values.evaluation.math === null
  );
}

/** A band width greater than 0, or null. */
export function parseBandWidth(text: string): number | null {
  const value = parseThreshold(text);
  return value !== null && value > 0 ? value : null;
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

function datapointsError(values: AlarmWizardValues): string | undefined {
  const datapoints = parseWholeNumber(values.datapointsToAlarmText);
  const evaluationPeriods = parseWholeNumber(values.evaluationPeriodsText);
  if (values.dataSource === 'logs') {
    if (
      datapoints === null ||
      evaluationPeriods === null ||
      evaluationPeriods > MAX_QUERY_RESULTS
    ) {
      return `Enter whole numbers from 1 to ${MAX_QUERY_RESULTS}.`;
    }
    return datapoints > evaluationPeriods
      ? 'Query results to alarm must be less than or equal to the query results evaluated.'
      : undefined;
  }
  if (datapoints === null || evaluationPeriods === null) {
    return 'Enter whole numbers of 1 or more.';
  }
  return datapoints > evaluationPeriods
    ? 'Datapoints to alarm must be less than or equal to the evaluation period.'
    : undefined;
}

export function validateMetricStep(
  values: AlarmWizardValues,
  check?: Pick<NameCheck, 'refusedRoleNames' | 'expressionError'>,
): MetricStepErrors {
  const errors: MetricStepErrors =
    values.dataSource === 'logs'
      ? validateLogStep(values.log, { refusedRoleNames: check?.refusedRoleNames ?? new Set() })
      : {};
  if (isQueryAlarm(values)) {
    Object.assign(errors, validateAlarmQuery(values.query));
  } else if (values.dataSource === 'metrics') {
    if (!values.metric) {
      errors.metric = 'Select a metric.';
    }
    if (!isStatistic(values.statistic.trim())) {
      errors.statistic = 'Enter a statistic such as Average, Sum or p90.';
    }
  }
  if (isAnomalyThreshold(values)) {
    if (parseBandWidth(values.bandWidthText) === null) {
      errors.bandWidth = 'Enter a number greater than 0.';
    }
  } else if (parseThreshold(values.thresholdText) === null) {
    errors.threshold = 'Must be a number.';
  }
  const datapoints = datapointsError(values);
  if (datapoints) {
    errors.datapoints = datapoints;
  }
  // A query alarm has no math: the query does the work
  const evaluation = isQueryAlarm(values)
    ? { ...values.evaluation, math: null }
    : values.evaluation;
  const evaluationErrors = validateEvaluation(
    evaluation,
    values.period,
    values.dataSource === 'metrics',
  );
  // The emulator's own check of an expression that passes the form's rules
  const hasMath = values.dataSource === 'metrics' && evaluation.math !== null;
  if (hasMath && check?.expressionError && !evaluationErrors.expression) {
    evaluationErrors.expression = check.expressionError;
  }
  return { ...errors, ...evaluationErrors };
}

export function metricWatchesInstance(values: AlarmWizardValues): boolean {
  return !isQueryAlarm(values) && watchesInstance(values.metric?.dimensions ?? []);
}

/** One error per action, or null when it is complete. */
export function validateActionsStep(values: AlarmWizardValues): Array<string | null> {
  return validateActionDrafts(values.actions, {
    watchesInstance: metricWatchesInstance(values),
    keptActions: values.keptActions,
  });
}

/**
 * Names of the other alarms, so a taken name shows on the field before the create fails, and
 * new role names the API refused as taken.
 */
export interface NameCheck {
  takenNames: ReadonlySet<string>;
  refusedRoleNames?: ReadonlySet<string>;
  /** The emulator's refusal of the math expression, from the preview graph's request. */
  expressionError?: string | null;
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
  if (stepIndex === STEP_INDEX.metric) return !hasErrors(validateMetricStep(values, nameCheck));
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
    ...(isAnomalyThreshold(values)
      ? {
          comparisonOperator: values.anomalyOperator,
          anomalyBandWidth: parseBandWidth(values.bandWidthText) ?? Number(DEFAULT_BAND_WIDTH),
        }
      : {
          comparisonOperator: values.comparisonOperator,
          threshold: parseThreshold(values.thresholdText) ?? 0,
        }),
    treatMissingData: values.treatMissingData,
    ...toEvaluationSettings(values.evaluation, {
      namespace: metric.namespace,
      metricName: metric.metricName,
      dimensions: metric.dimensions,
      statistic: values.statistic.trim(),
    }),
    ...toActionArns(values.actions, values.keptActions),
  };
}

/** Every setting of an alarm on a Metrics Insights query but the name and tags. */
export function toQueryAlarmSettings(values: AlarmWizardValues): QueryAlarmSettings {
  const description = values.description.trim();
  const label = values.query.label.trim();
  const { wallClockWindow, warmUp } = toEvaluationSettings(
    { ...values.evaluation, math: null },
    { namespace: '', metricName: '', dimensions: [], statistic: '' },
  );
  return {
    description: description || undefined,
    query: alarmQuerySql(values.query),
    ...(label ? { label } : {}),
    period: values.period,
    evaluationPeriods: parseWholeNumber(values.evaluationPeriodsText) ?? 1,
    datapointsToAlarm: parseWholeNumber(values.datapointsToAlarmText) ?? 1,
    threshold: parseThreshold(values.thresholdText) ?? 0,
    comparisonOperator: values.comparisonOperator,
    ...(wallClockWindow ? { wallClockWindow } : {}),
    ...(warmUp ? { warmUp } : {}),
    treatMissingData: values.treatMissingData,
    ...toActionArns(values.actions, values.keptActions),
  };
}

/**
 * The settings that an alarm on a metric or a query was opened with. Undefined when the wizard
 * can't show what it watches.
 */
export function toWatchingSettings(
  opened: AlarmWizardValues,
): MetricAlarmSettings | QueryAlarmSettings | undefined {
  if (isQueryAlarm(opened)) return toQueryAlarmSettings(opened);
  return opened.metric ? toAlarmSettings(opened) : undefined;
}

export function toCreateQueryAlarmInput(values: AlarmWizardValues): CreateQueryAlarmInput {
  const tags = toTagMap(values.tags);
  return {
    name: values.name.trim(),
    ...toQueryAlarmSettings(values),
    ...(Object.keys(tags).length > 0 ? { tags } : {}),
  };
}

/** Every setting of a log alarm but the name and tags. Call after every step validated. */
export function toLogAlarmSettings(values: AlarmWizardValues): LogAlarmSettings {
  const description = values.description.trim();
  const { log } = values;
  return {
    description: description || undefined,
    queryString: log.queryString.trim(),
    logGroupNames: log.logGroupNames,
    role: toRoleChoice(log.role),
    scheduleExpression: log.scheduleExpression,
    startTimeOffset: log.startTimeOffset,
    endTimeOffset: log.endTimeOffset,
    aggregationExpression: log.aggregationExpression.trim(),
    queryResultsToEvaluate: parseWholeNumber(values.evaluationPeriodsText) ?? 1,
    queryResultsToAlarm: parseWholeNumber(values.datapointsToAlarmText) ?? 1,
    threshold: parseThreshold(values.thresholdText) ?? 0,
    comparisonOperator: values.comparisonOperator,
    treatMissingData: values.treatMissingData,
    ...toActionArns(values.actions, values.keptActions),
  };
}

export function toCreateLogAlarmInput(values: AlarmWizardValues): CreateLogAlarmInput {
  const tags = toTagMap(values.tags);
  return {
    name: values.name.trim(),
    ...toLogAlarmSettings(values),
    ...(Object.keys(tags).length > 0 ? { tags } : {}),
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
