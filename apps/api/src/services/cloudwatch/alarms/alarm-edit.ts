import type { AlarmSummary } from './alarm-summary.js';
import type {
  AlarmActionsInput,
  CompositeAlarmSettings,
  LogAlarmSettings,
  MetricAlarmSettings,
  QueryAlarmSettings,
} from './alarms-service.js';
import { changedSinceOpenedError } from '../../shared/loaded-state.js';
import { mergeEdit } from '../../shared/merge-edit.js';

/** PutMetricAlarm and PutCompositeAlarm take at most five actions per state. */
export const MAX_ACTIONS = 5;
/** The log groups that the scheduled query of a log alarm takes. */
export const MAX_LOG_GROUPS = 50;
const ACTION_LISTS = {
  alarmActions: { most: MAX_ACTIONS },
  okActions: { most: MAX_ACTIONS },
  insufficientDataActions: { most: MAX_ACTIONS },
} as const satisfies Record<keyof AlarmActionsInput, object>;
/** What an alarm watches and when it goes off. A threshold means nothing for another metric. */
const CONDITION_FIELDS = [
  'namespace',
  'metricName',
  'dimensions',
  'statistic',
  'math',
  'query',
  'period',
  'threshold',
  'comparisonOperator',
  'anomalyBandWidth',
  'evaluationPeriods',
  'datapointsToAlarm',
  'wallClockWindow',
] as const satisfies readonly (keyof WatchingAlarmFields)[];
/** The periods say how long the alarm waits for its suppressor. */
const SUPPRESSOR_FIELDS = [
  'actionsSuppressor',
  'actionsSuppressorWaitPeriod',
  'actionsSuppressorExtensionPeriod',
] as const satisfies readonly (keyof CompositeAlarmSettings)[];
/** The same for a log alarm: its scheduled query and the condition on the results. */
const LOG_CONDITION_FIELDS = [
  'queryString',
  'aggregationExpression',
  'scheduleExpression',
  'startTimeOffset',
  'endTimeOffset',
  'threshold',
  'comparisonOperator',
  'queryResultsToEvaluate',
  'queryResultsToAlarm',
] as const satisfies readonly (keyof LogAlarmSettings)[];

/** An alarm on a metric or metric math, or one on a Metrics Insights query. */
export type WatchingAlarmSettings = MetricAlarmSettings | QueryAlarmSettings;
/** The fields of both kinds, as an edit can turn one kind into the other. */
type WatchingAlarmFields = Partial<
  Omit<MetricAlarmSettings, 'comparisonOperator'> &
    Omit<QueryAlarmSettings, 'comparisonOperator'> &
    Pick<MetricAlarmSettings, 'comparisonOperator'>
>;

/** Starts the message of a save that is refused because the alarm changed elsewhere. */
function alarmSubject({ name }: AlarmSummary): string {
  return `The alarm ${name}`;
}

function actionsOf(alarm: AlarmSummary): AlarmActionsInput & { actionsEnabled: boolean } {
  return {
    actionsEnabled: alarm.actionsEnabled,
    alarmActions: alarm.alarmActions,
    okActions: alarm.okActions,
    insufficientDataActions: alarm.insufficientDataActions,
  };
}

/** The settings of a metric alarm. Without those of a metric or a query for other metric math. */
function settingsOfMetricAlarm(alarm: AlarmSummary): WatchingAlarmFields {
  const { math, insightsQuery, wallClockWindow } = alarm;
  const isOnMetric = alarm.metricName !== null;
  return {
    description: alarm.description ?? undefined,
    namespace: alarm.namespace ?? undefined,
    metricName: alarm.metricName ?? undefined,
    dimensions: isOnMetric ? alarm.dimensions : undefined,
    statistic: alarm.statistic ?? undefined,
    math: math ? { ...math, label: math.label ?? undefined } : undefined,
    anomalyBandWidth: alarm.anomalyBandWidth ?? undefined,
    query: insightsQuery?.query,
    label: insightsQuery?.label ?? undefined,
    period: alarm.period ?? undefined,
    evaluationPeriods: alarm.evaluationPeriods,
    datapointsToAlarm: alarm.datapointsToAlarm ?? alarm.evaluationPeriods,
    threshold: alarm.threshold ?? undefined,
    comparisonOperator: alarm.comparisonOperator as MetricAlarmSettings['comparisonOperator'],
    wallClockWindow: wallClockWindow
      ? { timezone: wallClockWindow.timezone ?? undefined }
      : undefined,
    warmUp: alarm.warmUp ?? undefined,
    treatMissingData: alarm.treatMissingData as MetricAlarmSettings['treatMissingData'],
    ...actionsOf(alarm),
  };
}

/** False when the alarm was moved between a metric and a query elsewhere, which this can't save. */
function watchesSameKind(merged: WatchingAlarmFields, edited: WatchingAlarmSettings): boolean {
  if ('query' in edited) return merged.query !== undefined && merged.namespace === undefined;
  const { namespace, metricName, statistic } = merged;
  return merged.query === undefined && Boolean(namespace && metricName && statistic);
}

/**
 * The settings to save for an edit of a metric alarm: what the user changed between `loaded`, the
 * settings that the page was filled from, and `edited`, on top of the alarm as it is now.
 * PutMetricAlarm replaces the whole alarm, so without this a save would take back what was changed
 * elsewhere meanwhile.
 */
export function mergeWatchingAlarmEdit<Settings extends WatchingAlarmSettings>(
  current: AlarmSummary,
  edited: Settings,
  loaded: WatchingAlarmSettings | undefined,
): Settings {
  const subject = alarmSubject(current);
  const merged = mergeEdit<WatchingAlarmFields>(
    subject,
    { current: settingsOfMetricAlarm(current), edited, loaded },
    { units: [CONDITION_FIELDS, 'warmUp'], lists: ACTION_LISTS },
  );
  if (!watchesSameKind(merged, edited)) throw changedSinceOpenedError(subject);
  return merged as Settings;
}

/** As mergeWatchingAlarmEdit. */
export function mergeCompositeAlarmEdit(
  current: AlarmSummary,
  edited: CompositeAlarmSettings,
  loaded: CompositeAlarmSettings | undefined,
): CompositeAlarmSettings {
  const stored: CompositeAlarmSettings = {
    description: current.description ?? undefined,
    alarmRule: current.alarmRule ?? '',
    actionsSuppressor: current.actionsSuppressor ?? undefined,
    actionsSuppressorWaitPeriod: current.actionsSuppressorWaitPeriod ?? undefined,
    actionsSuppressorExtensionPeriod: current.actionsSuppressorExtensionPeriod ?? undefined,
    ...actionsOf(current),
  };
  return mergeEdit(
    alarmSubject(current),
    { current: stored, edited, loaded },
    { units: ['alarmRule', SUPPRESSOR_FIELDS], lists: ACTION_LISTS },
  );
}

/** As mergeWatchingAlarmEdit. */
export function mergeLogAlarmEdit(
  current: AlarmSummary,
  edited: LogAlarmSettings,
  loaded: LogAlarmSettings | undefined,
): LogAlarmSettings {
  if (!loaded || !current.logQuery) return edited;
  const { roleArn, ...query } = current.logQuery;
  const stored: LogAlarmSettings = {
    ...query,
    description: current.description ?? undefined,
    role: { roleArn },
    queryResultsToEvaluate: current.evaluationPeriods,
    queryResultsToAlarm: current.datapointsToAlarm ?? current.evaluationPeriods,
    threshold: current.threshold ?? edited.threshold,
    comparisonOperator: current.comparisonOperator as LogAlarmSettings['comparisonOperator'],
    treatMissingData: current.treatMissingData as LogAlarmSettings['treatMissingData'],
    ...actionsOf(current),
  };
  return mergeEdit(
    alarmSubject(current),
    { current: stored, edited, loaded },
    {
      units: [LOG_CONDITION_FIELDS],
      lists: { ...ACTION_LISTS, logGroupNames: { fewest: 1, most: MAX_LOG_GROUPS } },
    },
  );
}
