import { isDeepStrictEqual } from 'node:util';
import type { AlarmSummary } from './alarm-summary.js';
import type { AlarmActionsInput, MetricAlarmSettings } from './alarms-service.js';

/** The fields that name what an alarm watches: a change of one takes the others along. */
const METRIC_FIELDS = ['namespace', 'metricName', 'dimensions', 'math'] as const;
const ACTION_FIELDS = [
  'alarmActions',
  'okActions',
  'insufficientDataActions',
] as const satisfies readonly (keyof AlarmActionsInput)[];

/** The settings of an alarm on a metric or metric math; null for one on a Metrics Insights query. */
function settingsOfAlarm(alarm: AlarmSummary): MetricAlarmSettings | null {
  const { namespace, metricName, statistic, period, math, wallClockWindow } = alarm;
  if (namespace === null || metricName === null || statistic === null || period === null) {
    return null;
  }
  return {
    description: alarm.description ?? undefined,
    namespace,
    metricName,
    dimensions: alarm.dimensions,
    statistic,
    period,
    evaluationPeriods: alarm.evaluationPeriods,
    datapointsToAlarm: alarm.datapointsToAlarm ?? alarm.evaluationPeriods,
    threshold: alarm.threshold ?? undefined,
    comparisonOperator: alarm.comparisonOperator as MetricAlarmSettings['comparisonOperator'],
    anomalyBandWidth: alarm.anomalyBandWidth ?? undefined,
    math: math ? { ...math, label: math.label ?? undefined } : undefined,
    wallClockWindow: wallClockWindow
      ? { timezone: wallClockWindow.timezone ?? undefined }
      : undefined,
    warmUp: alarm.warmUp ?? undefined,
    treatMissingData: alarm.treatMissingData as MetricAlarmSettings['treatMissingData'],
    actionsEnabled: alarm.actionsEnabled,
    alarmActions: alarm.alarmActions,
    okActions: alarm.okActions,
    insufficientDataActions: alarm.insufficientDataActions,
  };
}

function mergeActions(current: string[], loaded: string[], edited: string[]): string[] {
  const removed = new Set(loaded.filter((action) => !edited.includes(action)));
  const added = edited.filter((action) => !loaded.includes(action));
  return [...new Set([...current.filter((action) => !removed.has(action)), ...added])];
}

/**
 * The settings to save for an edit: what the user changed between `loaded`, the settings that the
 * page was filled from, and `edited`, on top of the alarm as it is now. PutMetricAlarm replaces
 * the whole alarm, so without this a save would take back what was changed elsewhere meanwhile.
 * Null when the alarm no longer watches a metric.
 */
export function mergeAlarmEdit(
  current: AlarmSummary,
  loaded: MetricAlarmSettings,
  edited: MetricAlarmSettings,
): MetricAlarmSettings | null {
  const settings = settingsOfAlarm(current);
  if (!settings) return null;
  const isChanged = (field: keyof MetricAlarmSettings) =>
    !isDeepStrictEqual(loaded[field], edited[field]);
  const changedFields = new Set(
    [...Object.keys(loaded), ...Object.keys(edited)].filter((field) =>
      isChanged(field as keyof MetricAlarmSettings),
    ),
  );
  if (METRIC_FIELDS.some(isChanged)) {
    for (const field of METRIC_FIELDS) changedFields.add(field);
  }
  const changes = Object.fromEntries(
    [...changedFields].map((field) => [field, edited[field as keyof MetricAlarmSettings]]),
  ) as Partial<MetricAlarmSettings>;
  const actions = Object.fromEntries(
    ACTION_FIELDS.map((field) => [
      field,
      mergeActions(settings[field], loaded[field], edited[field]),
    ]),
  ) as unknown as AlarmActionsInput;
  return { ...settings, ...changes, ...actions };
}
