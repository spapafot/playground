import type { AlarmSummary } from './alarm-summary.js';
import type {
  AlarmActionsInput,
  CompositeAlarmSettings,
  LogAlarmSettings,
  MetricAlarmSettings,
  QueryAlarmSettings,
} from './alarms-service.js';
import { assertNotChangedByBoth, mergeEdit } from '../../shared/merge-edit.js';

const ACTION_FIELDS = [
  'alarmActions',
  'okActions',
  'insufficientDataActions',
] as const satisfies readonly (keyof AlarmActionsInput)[];
/** The fields that name what an alarm watches: a change of one takes the others along. */
const WATCHED_FIELDS = ['namespace', 'metricName', 'dimensions', 'math', 'query'] as const;
/** An operator of one side with the value of the other would be a condition that nobody set. */
const CONDITION_FIELDS = ['threshold', 'comparisonOperator'] as const;

/** An alarm on a metric or metric math, or one on a Metrics Insights query. */
export type WatchingAlarmSettings = MetricAlarmSettings | QueryAlarmSettings;
/** The fields of both kinds, as an edit can turn one kind into the other. */
type WatchingAlarmFields = Partial<
  Omit<MetricAlarmSettings, 'comparisonOperator'> &
    Omit<QueryAlarmSettings, 'comparisonOperator'> &
    Pick<MetricAlarmSettings, 'comparisonOperator'>
>;

/** Starts the message of a save that is refused because the alarm changed elsewhere. */
export function alarmSubject({ name }: AlarmSummary): string {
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

/** False when a change was merged into an alarm that no longer watches a metric or a query. */
function watchesSameKind(merged: WatchingAlarmFields, edited: WatchingAlarmSettings): boolean {
  if ('query' in edited) return merged.query !== undefined && merged.namespace === undefined;
  const { namespace, metricName, statistic } = merged;
  return merged.query === undefined && Boolean(namespace && metricName && statistic);
}

/**
 * The settings to save for an edit of a metric alarm: what the user changed between `loaded`, the
 * settings that the page was filled from, and `edited`, on top of the alarm as it is now.
 * PutMetricAlarm replaces the whole alarm, so without this a save would take back what was changed
 * elsewhere meanwhile. Null when the change does not fit the alarm any more.
 */
export function mergeWatchingAlarmEdit<Settings extends WatchingAlarmSettings>(
  current: AlarmSummary,
  edited: Settings,
  loaded: WatchingAlarmSettings | undefined,
): Settings | null {
  const stored = settingsOfMetricAlarm(current);
  assertNotChangedByBoth<WatchingAlarmFields>(
    alarmSubject(current),
    { current: stored, edited, loaded },
    [
      WATCHED_FIELDS,
      [...CONDITION_FIELDS, 'anomalyBandWidth'],
      ['datapointsToAlarm', 'evaluationPeriods'],
    ],
  );
  const merged = mergeEdit<WatchingAlarmFields>(stored, edited, loaded, {
    lists: ACTION_FIELDS,
    groups: [WATCHED_FIELDS],
  });
  return watchesSameKind(merged, edited) ? (merged as Settings) : null;
}

/** As mergeWatchingAlarmEdit. Null when the periods of a suppressor changed that is gone. */
export function mergeCompositeAlarmEdit(
  current: AlarmSummary,
  edited: CompositeAlarmSettings,
  loaded: CompositeAlarmSettings | undefined,
): CompositeAlarmSettings | null {
  const stored: CompositeAlarmSettings = {
    description: current.description ?? undefined,
    alarmRule: current.alarmRule ?? '',
    actionsSuppressor: current.actionsSuppressor ?? undefined,
    actionsSuppressorWaitPeriod: current.actionsSuppressorWaitPeriod ?? undefined,
    actionsSuppressorExtensionPeriod: current.actionsSuppressorExtensionPeriod ?? undefined,
    ...actionsOf(current),
  };
  assertNotChangedByBoth(alarmSubject(current), { current: stored, edited, loaded }, ['alarmRule']);
  const merged = mergeEdit(stored, edited, loaded, { lists: ACTION_FIELDS });
  const lostSuppressor = Boolean(edited.actionsSuppressor) && !merged.actionsSuppressor;
  const changesPeriods =
    loaded?.actionsSuppressorWaitPeriod !== edited.actionsSuppressorWaitPeriod ||
    loaded?.actionsSuppressorExtensionPeriod !== edited.actionsSuppressorExtensionPeriod;
  return lostSuppressor && changesPeriods ? null : merged;
}

/** As mergeWatchingAlarmEdit. Null when the merged time range or results do not fit together. */
export function mergeLogAlarmEdit(
  current: AlarmSummary,
  edited: LogAlarmSettings,
  loaded: LogAlarmSettings | undefined,
): LogAlarmSettings | null {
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
  assertNotChangedByBoth(alarmSubject(current), { current: stored, edited, loaded }, [
    'queryString',
    CONDITION_FIELDS,
    ['startTimeOffset', 'endTimeOffset'],
    ['queryResultsToAlarm', 'queryResultsToEvaluate'],
  ]);
  const merged = mergeEdit(stored, edited, loaded, {
    lists: [...ACTION_FIELDS, 'logGroupNames'],
  });
  const fitsTogether =
    merged.logGroupNames.length > 0 &&
    merged.endTimeOffset < merged.startTimeOffset &&
    merged.queryResultsToAlarm <= merged.queryResultsToEvaluate;
  return fitsTogether ? merged : null;
}
