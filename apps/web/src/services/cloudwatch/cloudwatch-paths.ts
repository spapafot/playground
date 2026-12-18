export const CLOUDWATCH_BASE_PATH = '/cloudwatch';

const LOG_GROUPS_PATH = `${CLOUDWATCH_BASE_PATH}/log-groups`;
const ALARMS_PATH = `${CLOUDWATCH_BASE_PATH}/alarms`;
const DASHBOARDS_PATH = `${CLOUDWATCH_BASE_PATH}/dashboards`;
const LOGS_INSIGHTS_PATH = `${CLOUDWATCH_BASE_PATH}/logs-insights`;
export const FILTER_PATTERN_SEARCH_PARAM = 'filterPattern';
/** Log Analytics' log group filter, repeated once per group ("View in Logs Insights"). */
export const LOG_GROUP_SEARCH_PARAM = 'logGroup';
/** The alarm list's state filter, which the side nav counters link to. */
export const ALARM_STATE_SEARCH_PARAM = 'state';

// Log group names hold slashes ("/aws/lambda/my-fn") and stream names hold "[$LATEST]" and
// slashes, so each one is a single encoded path segment. Other services link to these paths.
function logGroupPath(logGroupName: string): string {
  return `${LOG_GROUPS_PATH}/${encodeURIComponent(logGroupName)}`;
}

function logStreamPath(logGroupName: string, logStreamName: string): string {
  return `${logGroupPath(logGroupName)}/streams/${encodeURIComponent(logStreamName)}`;
}

function searchLogGroupPath(logGroupName: string, filterPattern?: string): string {
  const path = `${logGroupPath(logGroupName)}/events`;
  return filterPattern
    ? `${path}?${FILTER_PATTERN_SEARCH_PARAM}=${encodeURIComponent(filterPattern)}`
    : path;
}

/** Create metric filter, optionally with the filter pattern filled in from a log events search. */
function createMetricFilterPath(logGroupName: string, filterPattern?: string): string {
  const path = `${logGroupPath(logGroupName)}/metric-filters/create`;
  return filterPattern
    ? `${path}?${FILTER_PATTERN_SEARCH_PARAM}=${encodeURIComponent(filterPattern)}`
    : path;
}

function logsInsightsPath(logGroupNames: readonly string[] = []): string {
  const query = logGroupNames
    .map((name) => `${LOG_GROUP_SEARCH_PARAM}=${encodeURIComponent(name)}`)
    .join('&');
  return query ? `${LOGS_INSIGHTS_PATH}?${query}` : LOGS_INSIGHTS_PATH;
}

export const cloudwatchPaths = {
  overview: `${CLOUDWATCH_BASE_PATH}/overview`,
  metrics: `${CLOUDWATCH_BASE_PATH}/metrics`,
  alarms: ALARMS_PATH,
  alarmsInState: (state: string) =>
    `${ALARMS_PATH}?${ALARM_STATE_SEARCH_PARAM}=${encodeURIComponent(state)}`,
  // "create" is not a valid target for the :alarm route; register it before that one.
  createAlarm: `${ALARMS_PATH}/create`,
  alarmPattern: `${ALARMS_PATH}/:alarm`,
  alarm: (alarmName: string) => `${ALARMS_PATH}/${encodeURIComponent(alarmName)}`,
  dashboards: DASHBOARDS_PATH,
  dashboardPattern: `${DASHBOARDS_PATH}/:dashboard`,
  dashboard: (dashboardName: string) => `${DASHBOARDS_PATH}/${encodeURIComponent(dashboardName)}`,
  logsInsights: LOGS_INSIGHTS_PATH,
  /** Log Analytics with its log group filter set to these groups. */
  logsInsightsFor: logsInsightsPath,
  logGroups: LOG_GROUPS_PATH,
  // "create" is not a valid target for the :group routes; register it before them.
  createLogGroup: `${LOG_GROUPS_PATH}/create`,
  logGroupPattern: `${LOG_GROUPS_PATH}/:group`,
  logStreamPattern: `${LOG_GROUPS_PATH}/:group/streams/:stream`,
  searchLogGroupPattern: `${LOG_GROUPS_PATH}/:group/events`,
  createMetricFilterPattern: `${LOG_GROUPS_PATH}/:group/metric-filters/create`,
  createMetricFilter: createMetricFilterPath,
  logGroup: logGroupPath,
  logStream: logStreamPath,
  searchLogGroup: searchLogGroupPath,
};

/** Pages of other services, linked by path only so no service imports another's code. */
export const externalPaths = {
  eventbridgeRules: '/eventbridge/rules',
};
