import {
  type CloudWatchClient,
  type ComparisonOperator,
  type CompositeAlarm,
  DeleteAlarmsCommand,
  DescribeAlarmContributorsCommand,
  type DescribeAlarmsCommandInput,
  DescribeAlarmsCommand,
  DisableAlarmActionsCommand,
  EnableAlarmActionsCommand,
  ListTagsForResourceCommand,
  type LogAlarm,
  type MetricAlarm,
  PutCompositeAlarmCommand,
  PutLogAlarmCommand,
  PutMetricAlarmCommand,
  type PutMetricAlarmCommandInput,
  type StateValue,
  TagResourceCommand,
  UntagResourceCommand,
  paginateDescribeAlarmHistory,
  paginateDescribeAlarms,
} from '@aws-sdk/client-cloudwatch';
import { changedSinceOpenedError } from '../../shared/loaded-state.js';
import { saveTags, type TagsChange } from '../../shared/save-tags.js';
import { CloudwatchRequestError, alreadyExistsError, notFoundError } from '../cloudwatch-errors.js';
import { isBasicStatistic, isPercentile } from '../metrics/metric-statistics.js';
import { type MetricDimension, toSdkDimensions } from '../metrics/metrics-service.js';
import {
  alarmSubject,
  mergeCompositeAlarmEdit,
  mergeLogAlarmEdit,
  mergeWatchingAlarmEdit,
  type WatchingAlarmSettings,
} from './alarm-edit.js';
import {
  anomalyDetectionQueries,
  insightsQueries,
  mathQueries,
  storedUnit,
} from './alarm-queries.js';
import { type AlarmActionAccess, NO_ACTION_ACCESS, type Undo } from './alarm-action-access.js';
import {
  EXISTING_LOG_ALARM_ROLES_ONLY,
  type LogAlarmRoleChoice,
  type LogAlarmRoles,
} from './log-alarm-roles.js';
import {
  ALARM_TYPES,
  type AlarmHistoryEntry,
  type AlarmMathMetric,
  type AlarmSummary,
  toAlarmHistoryEntry,
  toAlarmSummary,
  toCompositeAlarmSummary,
  toIsoTime,
  toLogAlarmSummary,
} from './alarm-summary.js';

export {
  type AlarmHistoryEntry,
  type AlarmSummary,
  toAlarmHistoryEntry,
  toAlarmSummary,
  toCompositeAlarmSummary,
  toLogAlarmSummary,
} from './alarm-summary.js';

/** Bounds the alarm list and the history of one alarm. */
export const MAX_LISTED_ALARMS = 10_000;
export const MAX_HISTORY_ITEMS = 1000;
/** DescribeAlarms takes up to 100 alarm names. */
const MAX_ALARM_NAMES_PER_REQUEST = 100;
const HTTP_CONFLICT = 409;
/** The emulator's refusal to delete an alarm that a composite alarm's rule names. */
const DEPENDED_ON_PATTERN = /composite alarm\(s\) depending on it/;

export const ALARM_STATES = ['OK', 'ALARM', 'INSUFFICIENT_DATA'] as const;

const ALARM_TYPE_WORDS: Readonly<Record<AlarmSummary['type'], string>> = {
  MetricAlarm: 'metric',
  CompositeAlarm: 'composite',
  LogAlarm: 'log',
};
export type AlarmState = (typeof ALARM_STATES)[number];

/** Static-threshold operators: the only ones log alarms take. */
export const STATIC_COMPARISON_OPERATORS = [
  'GreaterThanThreshold',
  'GreaterThanOrEqualToThreshold',
  'LessThanThreshold',
  'LessThanOrEqualToThreshold',
] as const satisfies readonly ComparisonOperator[];

/** Operators of an alarm on an anomaly detection band. */
export const ANOMALY_COMPARISON_OPERATORS = [
  'LessThanLowerOrGreaterThanUpperThreshold',
  'GreaterThanUpperThreshold',
  'LessThanLowerThreshold',
] as const satisfies readonly ComparisonOperator[];

export type MetricAlarmComparisonOperator =
  (typeof STATIC_COMPARISON_OPERATORS)[number] | (typeof ANOMALY_COMPARISON_OPERATORS)[number];

export function isAnomalyOperator(
  operator: string,
): operator is (typeof ANOMALY_COMPARISON_OPERATORS)[number] {
  return (ANOMALY_COMPARISON_OPERATORS as readonly string[]).includes(operator);
}

export const TREAT_MISSING_DATA_VALUES = [
  'missing',
  'notBreaching',
  'breaching',
  'ignore',
] as const;

export interface AlarmActionsInput {
  alarmActions: string[];
  okActions: string[];
  insufficientDataActions: string[];
}

/** Every setting of a metric alarm but its name, as the wizard sends it to create or edit. */
export interface MetricAlarmSettings extends AlarmActionsInput {
  description?: string;
  namespace: string;
  metricName: string;
  dimensions: MetricDimension[];
  statistic: string;
  period: number;
  evaluationPeriods: number;
  datapointsToAlarm: number;
  /** A static threshold; leave it out with a band operator. */
  threshold?: number;
  comparisonOperator: MetricAlarmComparisonOperator;
  /** Standard deviations of the anomaly detection band; set with a band operator. */
  anomalyBandWidth?: number;
  /**
   * Metric math: the alarm compares the expression with the threshold. Its metrics replace the
   * metric fields above, which hold the first of them for the alarm list.
   */
  math?: MathSettings;
  /** Aligns the evaluated periods to the clock in a time zone; a sliding window when absent. */
  wallClockWindow?: { timezone?: string };
  warmUp?: { minutes: number; waitForFullPeriod: boolean };
  treatMissingData: (typeof TREAT_MISSING_DATA_VALUES)[number];
  actionsEnabled?: boolean;
}

export interface MathSettings {
  expression: string;
  label?: string;
  metrics: AlarmMathMetric[];
}

export interface CreateAlarmInput extends MetricAlarmSettings {
  name: string;
  tags?: Record<string, string>;
}

/** Every setting of an alarm on a Metrics Insights query but its name. */
export interface QueryAlarmSettings extends AlarmActionsInput {
  description?: string;
  /** A Metrics Insights SELECT statement; GROUP BY makes each group a contributor. */
  query: string;
  label?: string;
  period: number;
  evaluationPeriods: number;
  datapointsToAlarm: number;
  threshold: number;
  comparisonOperator: (typeof STATIC_COMPARISON_OPERATORS)[number];
  wallClockWindow?: { timezone?: string };
  warmUp?: { minutes: number; waitForFullPeriod: boolean };
  treatMissingData: (typeof TREAT_MISSING_DATA_VALUES)[number];
  actionsEnabled?: boolean;
}

export interface CreateQueryAlarmInput extends QueryAlarmSettings {
  name: string;
  tags?: Record<string, string>;
}

export interface CompositeAlarmSettings extends AlarmActionsInput {
  description?: string;
  alarmRule: string;
  actionsEnabled?: boolean;
  /** An alarm whose ALARM state holds this alarm's actions back. */
  actionsSuppressor?: string;
  /** Seconds. */
  actionsSuppressorWaitPeriod?: number;
  /** Seconds. */
  actionsSuppressorExtensionPeriod?: number;
}

export interface CreateCompositeAlarmInput extends CompositeAlarmSettings {
  name: string;
  tags?: Record<string, string>;
}

/** Every setting of a log alarm but its name, as the wizard sends it to create or edit. */
export interface LogAlarmSettings extends AlarmActionsInput {
  description?: string;
  queryString: string;
  logGroupNames: string[];
  role: LogAlarmRoleChoice;
  /** rate(5 minutes), or a cron() expression. */
  scheduleExpression: string;
  /** Seconds before each run that the queried time range starts. */
  startTimeOffset: number;
  /** Seconds before each run that the queried time range ends. */
  endTimeOffset: number;
  aggregationExpression: string;
  queryResultsToEvaluate: number;
  queryResultsToAlarm: number;
  threshold: number;
  comparisonOperator: (typeof STATIC_COMPARISON_OPERATORS)[number];
  treatMissingData: (typeof TREAT_MISSING_DATA_VALUES)[number];
  actionsEnabled?: boolean;
}

export interface CreateLogAlarmInput extends LogAlarmSettings {
  name: string;
  tags?: Record<string, string>;
}

/** One series of an alarm on a GROUP BY query that is in ALARM, by the values of its group. */
export interface AlarmContributor {
  id: string;
  /** The GROUP BY keys and this series' values for them. */
  attributes: Record<string, string>;
  stateReason: string | null;
  stateTransitionedTimestamp: string | null;
}

/** Bounds the contributors read for one alarm. */
const MAX_CONTRIBUTOR_PAGES = 10;

function toSdkTags(tags: Record<string, string> | undefined) {
  const entries = Object.entries(tags ?? {});
  return entries.length > 0 ? entries.map(([Key, Value]) => ({ Key, Value })) : undefined;
}

function allActions(input: AlarmActionsInput): string[] {
  return [...input.alarmActions, ...input.okActions, ...input.insufficientDataActions];
}

// The emulator appends its Java SDK's request details to some messages, such as math errors
const SERVICE_DETAILS_SUFFIX = /\s*\(Service: AmazonCloudWatch;[^)]*\)\s*$/;

/** The error with "(Service: AmazonCloudWatch; Status Code: 400; ...)" taken off its message. */
export function withoutServiceDetails(error: unknown): unknown {
  if (error instanceof Error && SERVICE_DETAILS_SUFFIX.test(error.message)) {
    error.message = error.message.replace(SERVICE_DETAILS_SUFFIX, '');
  }
  return error;
}

/** The metric fields of a static alarm, or the Metrics of an anomaly detection or math one. */
function alarmMetricFields(
  settings: MetricAlarmSettings,
  current: MetricAlarm | undefined,
): Partial<PutMetricAlarmCommandInput> {
  if (isAnomalyOperator(settings.comparisonOperator) && settings.anomalyBandWidth !== undefined) {
    return anomalyDetectionQueries(settings, settings.anomalyBandWidth, current);
  }
  if (settings.math) {
    return {
      ...mathQueries(settings.math, settings.period, current),
      Threshold: settings.threshold,
    };
  }
  const { statistic } = settings;
  const isBasic = isBasicStatistic(statistic);
  return {
    Namespace: settings.namespace,
    MetricName: settings.metricName,
    Dimensions: toSdkDimensions(settings.dimensions),
    Statistic: isBasic ? (statistic as MetricAlarm['Statistic']) : undefined,
    // A percentile, or another one that the alarm was made with elsewhere, such as tm99
    ExtendedStatistic: isBasic ? undefined : statistic,
    EvaluateLowSampleCountPercentile: isPercentile(statistic)
      ? current?.EvaluateLowSampleCountPercentile
      : undefined,
    Period: settings.period,
    Unit: storedUnit(current, {
      Namespace: settings.namespace,
      MetricName: settings.metricName,
    }),
    Threshold: settings.threshold,
  };
}

interface AlarmCommandOptions<Alarm = MetricAlarm> {
  /** Set when the alarm is created; an edit leaves the tags as they are. */
  tags?: Record<string, string>;
  /** The alarm as it is stored, for an edit: what Playground has no field for stays. */
  current?: Alarm;
}

/** The settings a metric, math and query alarm share: evaluation, condition and actions. */
type EvaluatedAlarmSettings = Omit<
  MetricAlarmSettings,
  | 'namespace'
  | 'metricName'
  | 'dimensions'
  | 'statistic'
  | 'period'
  | 'threshold'
  | 'anomalyBandWidth'
  | 'math'
>;

function evaluatedAlarmFields(
  name: string,
  settings: EvaluatedAlarmSettings,
  { tags, current }: AlarmCommandOptions,
): PutMetricAlarmCommandInput {
  return {
    AlarmName: name,
    AlarmDescription: settings.description || undefined,
    // Left out, both fall back to the defaults: a sliding window and no warm-up
    EvaluationWindow: settings.wallClockWindow
      ? { WallClockWindow: { Timezone: settings.wallClockWindow.timezone || undefined } }
      : undefined,
    WarmUpConfiguration: settings.warmUp
      ? {
          WarmUpPeriodDurationInMinutes: settings.warmUp.minutes,
          OnlyStartEvaluatingAfterWarmUpPeriodEnds: settings.warmUp.waitForFullPeriod,
        }
      : undefined,
    EvaluationPeriods: settings.evaluationPeriods,
    DatapointsToAlarm: settings.datapointsToAlarm,
    ComparisonOperator: settings.comparisonOperator,
    TreatMissingData: settings.treatMissingData,
    ActionsEnabled: settings.actionsEnabled ?? true,
    AlarmActions: settings.alarmActions,
    OKActions: settings.okActions,
    InsufficientDataActions: settings.insufficientDataActions,
    EvaluationInterval: current?.EvaluationInterval,
    ActionConfiguration: current?.ActionConfiguration,
    Tags: toSdkTags(tags),
  };
}

/** False when a change was merged into an alarm whose condition or periods it does not fit. */
function fitsTogether(settings: WatchingAlarmSettings): boolean {
  if ('query' in settings) return settings.datapointsToAlarm <= settings.evaluationPeriods;
  const takesBand = isAnomalyOperator(settings.comparisonOperator);
  return (
    takesBand === (settings.anomalyBandWidth !== undefined) &&
    takesBand === (settings.threshold === undefined) &&
    !(takesBand && settings.math) &&
    settings.datapointsToAlarm <= settings.evaluationPeriods
  );
}

function metricAlarmCommand(
  name: string,
  settings: MetricAlarmSettings,
  options: AlarmCommandOptions,
): PutMetricAlarmCommand {
  return new PutMetricAlarmCommand({
    ...evaluatedAlarmFields(name, settings, options),
    ...alarmMetricFields(settings, options.current),
  });
}

/** The alarm watches the query's one series, or each group of a GROUP BY query. */
function queryAlarmCommand(
  name: string,
  settings: QueryAlarmSettings,
  options: AlarmCommandOptions,
): PutMetricAlarmCommand {
  return new PutMetricAlarmCommand({
    ...evaluatedAlarmFields(name, settings, options),
    ...insightsQueries(settings, options.current),
    Threshold: settings.threshold,
  });
}

function compositeAlarmCommand(
  name: string,
  settings: CompositeAlarmSettings,
  { tags, current }: AlarmCommandOptions<CompositeAlarm>,
): PutCompositeAlarmCommand {
  return new PutCompositeAlarmCommand({
    AlarmName: name,
    AlarmDescription: settings.description || undefined,
    AlarmRule: settings.alarmRule,
    ActionsEnabled: settings.actionsEnabled ?? true,
    AlarmActions: settings.alarmActions,
    OKActions: settings.okActions,
    InsufficientDataActions: settings.insufficientDataActions,
    ActionsSuppressor: settings.actionsSuppressor || undefined,
    ActionsSuppressorWaitPeriod: settings.actionsSuppressor
      ? settings.actionsSuppressorWaitPeriod
      : undefined,
    ActionsSuppressorExtensionPeriod: settings.actionsSuppressor
      ? settings.actionsSuppressorExtensionPeriod
      : undefined,
    ActionConfiguration: current?.ActionConfiguration,
    Tags: toSdkTags(tags),
  });
}

function logAlarmCommand(
  name: string,
  settings: LogAlarmSettings,
  roleArn: string,
  { tags, current }: AlarmCommandOptions<LogAlarm>,
): PutLogAlarmCommand {
  return new PutLogAlarmCommand({
    AlarmName: name,
    AlarmDescription: settings.description || undefined,
    ScheduledQueryConfiguration: {
      QueryString: settings.queryString,
      LogGroupIdentifiers: settings.logGroupNames,
      ScheduledQueryRoleARN: roleArn,
      ScheduleConfiguration: {
        ScheduleExpression: settings.scheduleExpression,
        StartTimeOffset: settings.startTimeOffset,
        EndTimeOffset: settings.endTimeOffset,
      },
      AggregationExpression: settings.aggregationExpression,
      Tags: current?.ScheduledQueryConfiguration?.Tags,
    },
    QueryResultsToEvaluate: settings.queryResultsToEvaluate,
    QueryResultsToAlarm: settings.queryResultsToAlarm,
    Threshold: settings.threshold,
    ComparisonOperator: settings.comparisonOperator,
    TreatMissingData: settings.treatMissingData,
    ActionsEnabled: settings.actionsEnabled ?? true,
    AlarmActions: settings.alarmActions,
    OKActions: settings.okActions,
    InsufficientDataActions: settings.insufficientDataActions,
    ActionLogLineCount: current?.ActionLogLineCount,
    ActionLogLineRoleArn: current?.ActionLogLineRoleArn,
    WarmUpConfiguration: current?.WarmUpConfiguration,
    ActionConfiguration: current?.ActionConfiguration,
    Tags: toSdkTags(tags),
  });
}

/** An alarm of one of the three kinds as CloudWatch stores it, or none of them. */
interface StoredAlarm {
  metric?: MetricAlarm;
  composite?: CompositeAlarm;
  log?: LogAlarm;
}

function summaryOf({ metric, composite, log }: StoredAlarm): AlarmSummary | null {
  if (metric) return toAlarmSummary(metric);
  if (composite) return toCompositeAlarmSummary(composite);
  return log ? toLogAlarmSummary(log) : null;
}

function otherAlarmTypeError(name: string, alarm: AlarmSummary | null): Error {
  return notFoundError(
    alarm
      ? `The alarm ${name} is a ${ALARM_TYPE_WORDS[alarm.type]} alarm.`
      : `The alarm ${name} does not exist.`,
  );
}

function isDependedOnError(error: unknown): boolean {
  return error instanceof Error && DEPENDED_ON_PATTERN.test(error.message);
}

export function createAlarmsService(
  getClient: () => CloudWatchClient,
  actionAccess: AlarmActionAccess = NO_ACTION_ACCESS,
  logAlarmRoles: LogAlarmRoles = EXISTING_LOG_ALARM_ROLES_ONLY,
) {
  /** Metric, composite and log alarms; each kind is listed only when AlarmTypes names it. */
  async function describeAlarms(input: DescribeAlarmsCommandInput): Promise<AlarmSummary[]> {
    const alarms: AlarmSummary[] = [];
    const pages = paginateDescribeAlarms({ client: getClient(), stopOnSameToken: true }, input);
    for await (const page of pages) {
      alarms.push(...(page.MetricAlarms ?? []).map(toAlarmSummary));
      alarms.push(...(page.CompositeAlarms ?? []).map(toCompositeAlarmSummary));
      alarms.push(...(page.LogAlarms ?? []).map(toLogAlarmSummary));
      if (alarms.length >= MAX_LISTED_ALARMS) break;
    }
    return alarms.slice(0, MAX_LISTED_ALARMS);
  }

  async function listAlarms(state?: AlarmState): Promise<AlarmSummary[]> {
    const alarms = await describeAlarms({
      AlarmTypes: [...ALARM_TYPES],
      StateValue: state as StateValue | undefined,
    });
    return alarms.sort((first, second) => first.name.localeCompare(second.name));
  }

  /** The alarm as it is stored. DescribeAlarms answers an empty list for a missing name. */
  async function describeAlarm(name: string): Promise<StoredAlarm> {
    const response = await getClient().send(
      new DescribeAlarmsCommand({ AlarmNames: [name], AlarmTypes: [...ALARM_TYPES] }),
    );
    return {
      metric: response.MetricAlarms?.[0],
      composite: response.CompositeAlarms?.[0],
      log: response.LogAlarms?.[0],
    };
  }

  async function getAlarm(name: string): Promise<AlarmSummary> {
    const alarm = summaryOf(await describeAlarm(name));
    if (!alarm) throw notFoundError(`The alarm ${name} does not exist.`);
    return alarm;
  }

  async function getAlarmOfType(name: string, type: AlarmSummary['type']): Promise<AlarmSummary> {
    const alarm = await getAlarm(name);
    if (alarm.type !== type) throw otherAlarmTypeError(name, alarm);
    return alarm;
  }

  async function assertNameIsFree(name: string): Promise<void> {
    if (summaryOf(await describeAlarm(name))) {
      throw alreadyExistsError(`An alarm named ${name} already exists.`);
    }
  }

  /**
   * Grants the alarm's Lambda actions first, so a failed grant creates nothing, then puts the
   * alarm; a failed put removes the statements it added.
   */
  async function putWithAccess(
    name: string,
    actions: AlarmActionsInput,
    put: () => Promise<unknown>,
    previousActions?: AlarmActionsInput,
  ): Promise<void> {
    const undo: Undo = await actionAccess.allowLambdaActions(name, allActions(actions));
    try {
      await put();
    } catch (error) {
      await undo();
      throw withoutServiceDetails(error);
    }
    if (previousActions) {
      // An edit that drops a function's last action also drops the alarm's statement on it
      const kept = new Set(allActions(actions));
      const dropped = allActions(previousActions).filter((action) => !kept.has(action));
      await actionAccess.removeLambdaAccess(name, dropped);
    }
  }

  /** PutMetricAlarm overwrites an alarm of the same name, so creating checks first. */
  async function createAlarm(input: CreateAlarmInput): Promise<AlarmSummary> {
    await assertNameIsFree(input.name);
    await putWithAccess(input.name, input, () =>
      getClient().send(metricAlarmCommand(input.name, input, { tags: input.tags })),
    );
    return getAlarm(input.name);
  }

  /**
   * An edit is a new PutMetricAlarm with every setting. With `loaded`, the settings that the page
   * was filled from, only what differs from them changes. What Playground has no field for is
   * kept, and tags stay as they are (PutMetricAlarm only tags new alarms).
   */
  async function updateWatchingAlarm<Settings extends WatchingAlarmSettings>(
    name: string,
    edited: Settings,
    loaded: WatchingAlarmSettings | undefined,
    toCommand: (
      name: string,
      settings: Settings,
      options: AlarmCommandOptions,
    ) => PutMetricAlarmCommand,
  ): Promise<AlarmSummary> {
    const stored = await describeAlarm(name);
    if (!stored.metric) throw otherAlarmTypeError(name, summaryOf(stored));
    const current = toAlarmSummary(stored.metric);
    const settings = mergeWatchingAlarmEdit(current, edited, loaded);
    if (!settings || !fitsTogether(settings)) throw changedSinceOpenedError(alarmSubject(current));
    const actionsEnabled = settings.actionsEnabled ?? current.actionsEnabled;
    const command = toCommand(name, { ...settings, actionsEnabled }, { current: stored.metric });
    await putWithAccess(name, settings, () => getClient().send(command), current);
    return getAlarm(name);
  }

  function updateAlarm(
    name: string,
    edited: MetricAlarmSettings,
    loaded?: WatchingAlarmSettings,
  ): Promise<AlarmSummary> {
    return updateWatchingAlarm(name, edited, loaded, metricAlarmCommand);
  }

  async function createQueryAlarm(input: CreateQueryAlarmInput): Promise<AlarmSummary> {
    await assertNameIsFree(input.name);
    await putWithAccess(input.name, input, () =>
      getClient().send(queryAlarmCommand(input.name, input, { tags: input.tags })),
    );
    return getAlarm(input.name);
  }

  function updateQueryAlarm(
    name: string,
    edited: QueryAlarmSettings,
    loaded?: WatchingAlarmSettings,
  ): Promise<AlarmSummary> {
    return updateWatchingAlarm(name, edited, loaded, queryAlarmCommand);
  }

  async function createCompositeAlarm(input: CreateCompositeAlarmInput): Promise<AlarmSummary> {
    await assertNameIsFree(input.name);
    await putWithAccess(input.name, input, () =>
      getClient().send(compositeAlarmCommand(input.name, input, { tags: input.tags })),
    );
    return getAlarm(input.name);
  }

  /** As updateAlarm, for the settings of a composite alarm. */
  async function updateCompositeAlarm(
    name: string,
    edited: CompositeAlarmSettings,
    loaded?: CompositeAlarmSettings,
  ): Promise<AlarmSummary> {
    const stored = await describeAlarm(name);
    if (!stored.composite) throw otherAlarmTypeError(name, summaryOf(stored));
    const current = toCompositeAlarmSummary(stored.composite);
    const settings = mergeCompositeAlarmEdit(current, edited, loaded);
    if (!settings) throw changedSinceOpenedError(alarmSubject(current));
    const actionsEnabled = settings.actionsEnabled ?? current.actionsEnabled;
    const command = compositeAlarmCommand(
      name,
      { ...settings, actionsEnabled },
      { current: stored.composite },
    );
    await putWithAccess(name, settings, () => getClient().send(command), current);
    return getAlarm(name);
  }

  /**
   * Makes a new role first, if one was asked for, and deletes it again when the put fails, so a
   * refused alarm leaves no role behind.
   */
  async function putLogAlarm(
    name: string,
    settings: LogAlarmSettings,
    options: AlarmCommandOptions<LogAlarm>,
  ): Promise<void> {
    const role = await logAlarmRoles.resolve(settings.role);
    const previousActions = options.current && toLogAlarmSummary(options.current);
    try {
      await putWithAccess(
        name,
        settings,
        () => getClient().send(logAlarmCommand(name, settings, role.roleArn, options)),
        previousActions,
      );
    } catch (error) {
      await role.undo();
      throw error;
    }
  }

  /** PutLogAlarm overwrites a log alarm of the same name, so creating checks first. */
  async function createLogAlarm(input: CreateLogAlarmInput): Promise<AlarmSummary> {
    await assertNameIsFree(input.name);
    await putLogAlarm(input.name, input, { tags: input.tags });
    return getAlarm(input.name);
  }

  /** As updateAlarm, for the settings of a log alarm. */
  async function updateLogAlarm(
    name: string,
    edited: LogAlarmSettings,
    loaded?: LogAlarmSettings,
  ): Promise<AlarmSummary> {
    const stored = await describeAlarm(name);
    if (!stored.log) throw otherAlarmTypeError(name, summaryOf(stored));
    const current = toLogAlarmSummary(stored.log);
    const settings = mergeLogAlarmEdit(current, edited, loaded);
    if (!settings) throw changedSinceOpenedError(alarmSubject(current));
    const actionsEnabled = settings.actionsEnabled ?? current.actionsEnabled;
    await putLogAlarm(name, { ...settings, actionsEnabled }, { current: stored.log });
    return getAlarm(name);
  }

  /** The emulator refuses to delete an alarm a composite alarm uses; that becomes a 409. */
  async function deleteAlarm(name: string): Promise<void> {
    const alarm = await getAlarm(name);
    try {
      await getClient().send(new DeleteAlarmsCommand({ AlarmNames: [name] }));
    } catch (error) {
      if (!isDependedOnError(error)) throw error;
      throw new CloudwatchRequestError(
        'ResourceInUseException',
        `The alarm ${name} can't be deleted while a composite alarm's rule uses it. Remove it from the rule or delete the composite alarm first.`,
        HTTP_CONFLICT,
      );
    }
    await actionAccess.removeLambdaAccess(name, allActions(alarm));
  }

  /** Both operations succeed silently for a missing alarm, so its existence is checked first. */
  async function setActionsEnabled(name: string, enabled: boolean): Promise<void> {
    await getAlarm(name);
    const command = enabled
      ? new EnableAlarmActionsCommand({ AlarmNames: [name] })
      : new DisableAlarmActionsCommand({ AlarmNames: [name] });
    await getClient().send(command);
  }

  /** Newest first, as DescribeAlarmHistory returns it; a log alarm's only with AlarmTypes. */
  async function getAlarmHistory(name: string): Promise<AlarmHistoryEntry[]> {
    await getAlarm(name);
    const items: AlarmHistoryEntry[] = [];
    const pages = paginateDescribeAlarmHistory(
      { client: getClient(), stopOnSameToken: true },
      { AlarmName: name, AlarmTypes: [...ALARM_TYPES] },
    );
    for await (const page of pages) {
      items.push(...(page.AlarmHistoryItems ?? []).map(toAlarmHistoryEntry));
      if (items.length >= MAX_HISTORY_ITEMS) break;
    }
    return items.slice(0, MAX_HISTORY_ITEMS);
  }

  async function getTags(name: string): Promise<Record<string, string>> {
    const alarm = await getAlarm(name);
    const response = await getClient().send(
      new ListTagsForResourceCommand({ ResourceARN: alarm.arn }),
    );
    return Object.fromEntries((response.Tags ?? []).map((tag) => [tag.Key ?? '', tag.Value ?? '']));
  }

  async function setTags(name: string, change: TagsChange): Promise<void> {
    const { arn } = await getAlarm(name);
    await saveTags(await getTags(name), change, {
      remove: (keys) =>
        getClient().send(new UntagResourceCommand({ ResourceARN: arn, TagKeys: keys })),
      set: (tags) =>
        getClient().send(new TagResourceCommand({ ResourceARN: arn, Tags: toSdkTags(tags) })),
    });
  }

  /** The alarms a composite alarm's rule names. The filter takes no other parameter. */
  async function getChildren(name: string): Promise<AlarmSummary[]> {
    await getAlarmOfType(name, 'CompositeAlarm');
    return describeAlarms({ ChildrenOfAlarmName: name });
  }

  /** The series of a GROUP BY query alarm that are in ALARM; the emulator lists no others. */
  async function getContributors(name: string): Promise<AlarmContributor[]> {
    await getAlarmOfType(name, 'MetricAlarm');
    const contributors: AlarmContributor[] = [];
    let nextToken: string | undefined;
    for (let page = 0; page < MAX_CONTRIBUTOR_PAGES; page += 1) {
      const response = await getClient().send(
        new DescribeAlarmContributorsCommand({ AlarmName: name, NextToken: nextToken }),
      );
      for (const contributor of response.AlarmContributors ?? []) {
        contributors.push({
          id: contributor.ContributorId ?? '',
          attributes: contributor.ContributorAttributes ?? {},
          stateReason: contributor.StateReason ?? null,
          stateTransitionedTimestamp: toIsoTime(contributor.StateTransitionedTimestamp),
        });
      }
      nextToken = response.NextToken;
      if (!nextToken) break;
    }
    return contributors;
  }

  /**
   * The composite alarms whose rules name this alarm. The emulator answers ParentsOfAlarmName
   * with only each parent's name and ARN, so the parents are read again by name for their state.
   */
  async function getParents(name: string): Promise<AlarmSummary[]> {
    await getAlarm(name);
    const parentNames = (await describeAlarms({ ParentsOfAlarmName: name })).map(
      (parent) => parent.name,
    );
    const parents: AlarmSummary[] = [];
    for (let start = 0; start < parentNames.length; start += MAX_ALARM_NAMES_PER_REQUEST) {
      // A parent deleted in between is left out
      parents.push(
        ...(await describeAlarms({
          AlarmNames: parentNames.slice(start, start + MAX_ALARM_NAMES_PER_REQUEST),
          AlarmTypes: [...ALARM_TYPES],
        })),
      );
    }
    return parents.sort((first, second) => first.name.localeCompare(second.name));
  }

  return {
    listAlarms,
    getAlarm,
    createAlarm,
    updateAlarm,
    createQueryAlarm,
    updateQueryAlarm,
    createCompositeAlarm,
    updateCompositeAlarm,
    createLogAlarm,
    updateLogAlarm,
    deleteAlarm,
    setActionsEnabled,
    getAlarmHistory,
    getTags,
    setTags,
    getChildren,
    getParents,
    getContributors,
  };
}

export type AlarmsService = ReturnType<typeof createAlarmsService>;
