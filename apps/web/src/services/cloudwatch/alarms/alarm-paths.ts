import { CLOUDWATCH_BASE_PATH, cloudwatchPaths } from '../cloudwatch-paths';

/** Create composite alarm's starting conditions, repeated once per alarm. */
export const COMPOSITE_ALARM_SEARCH_PARAM = 'alarm';
/** The alarm list's tab: alarms, or mute rules. */
export const ALARM_LIST_TAB_SEARCH_PARAM = 'tab';
export const MUTE_RULES_TAB = 'mute-rules';
/** Create alarm's starting metric, for links from a metric filter. */
export const METRIC_NAMESPACE_SEARCH_PARAM = 'namespace';
export const METRIC_NAME_SEARCH_PARAM = 'metricName';

// Mute rules have their own base path, so a rule named "edit" can't meet an alarm's edit page
const MUTE_RULES_PATH = `${CLOUDWATCH_BASE_PATH}/alarm-mute-rules`;

function createCompositeAlarmPath(alarmNames: readonly string[] = []): string {
  const path = `${cloudwatchPaths.alarms}/create-composite`;
  const query = alarmNames
    .map((name) => `${COMPOSITE_ALARM_SEARCH_PARAM}=${encodeURIComponent(name)}`)
    .join('&');
  return query ? `${path}?${query}` : path;
}

export const alarmPaths = {
  // Like "create", "create-composite" is not a valid target for the :alarm route; register it
  // before that one
  createCompositeAlarm: createCompositeAlarmPath(),
  /** Create composite alarm with one condition per alarm. */
  createCompositeAlarmFrom: createCompositeAlarmPath,
  /** Create alarm with a metric without dimensions already selected. */
  createAlarmForMetric: (namespace: string, metricName: string) =>
    `${cloudwatchPaths.createAlarm}?${new URLSearchParams({
      [METRIC_NAMESPACE_SEARCH_PARAM]: namespace,
      [METRIC_NAME_SEARCH_PARAM]: metricName,
    }).toString()}`,
  editAlarmPattern: `${cloudwatchPaths.alarmPattern}/edit`,
  editAlarm: (alarmName: string) => `${cloudwatchPaths.alarm(alarmName)}/edit`,
  muteRules: `${cloudwatchPaths.alarms}?${ALARM_LIST_TAB_SEARCH_PARAM}=${MUTE_RULES_TAB}`,
  createMuteRule: `${MUTE_RULES_PATH}/create`,
  muteRulePattern: `${MUTE_RULES_PATH}/:rule`,
  muteRule: (ruleName: string) => `${MUTE_RULES_PATH}/${encodeURIComponent(ruleName)}`,
  editMuteRulePattern: `${MUTE_RULES_PATH}/:rule/edit`,
  editMuteRule: (ruleName: string) => `${MUTE_RULES_PATH}/${encodeURIComponent(ruleName)}/edit`,
};
