export const CLOUDWATCH_BASE_PATH = '/cloudwatch';

const LOG_GROUPS_PATH = `${CLOUDWATCH_BASE_PATH}/log-groups`;
const ALARMS_PATH = `${CLOUDWATCH_BASE_PATH}/alarms`;
const DASHBOARDS_PATH = `${CLOUDWATCH_BASE_PATH}/dashboards`;
const LOGS_INSIGHTS_PATH = `${CLOUDWATCH_BASE_PATH}/logs-insights`;
export const FILTER_PATTERN_SEARCH_PARAM = 'filterPattern';
/** Log Analytics' log group filter, repeated once per group ("View in Logs Insights"). */
export const LOG_GROUP_SEARCH_PARAM = 'logGroup';
/** Live tail's log stream filter, repeated once per stream. */
export const LOG_STREAM_SEARCH_PARAM = 'logStream';
/** The log group page's open tab. */
export const LOG_GROUP_TAB_SEARCH_PARAM = 'tab';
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

const LIVE_TAIL_PATH = `${LOGS_INSIGHTS_PATH}/live-tail`;

export interface LiveTailScope {
  logGroupNames: readonly string[];
  logStreamNames?: readonly string[];
  filterPattern?: string;
}

/** Live tail with its filters set; "Start tailing" opens it and the session starts at once. */
function liveTailPath({
  logGroupNames,
  logStreamNames = [],
  filterPattern,
}: LiveTailScope): string {
  const query = [
    ...logGroupNames.map((name) => `${LOG_GROUP_SEARCH_PARAM}=${encodeURIComponent(name)}`),
    ...logStreamNames.map((name) => `${LOG_STREAM_SEARCH_PARAM}=${encodeURIComponent(name)}`),
    ...(filterPattern
      ? [`${FILTER_PATTERN_SEARCH_PARAM}=${encodeURIComponent(filterPattern)}`]
      : []),
  ].join('&');
  return query ? `${LIVE_TAIL_PATH}?${query}` : LIVE_TAIL_PATH;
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
  queryStudio: `${CLOUDWATCH_BASE_PATH}/metrics/query-studio`,
  metricsExplorer: `${CLOUDWATCH_BASE_PATH}/metrics/explorer`,
  metricStreams: `${CLOUDWATCH_BASE_PATH}/metric-streams`,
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
  /** One more segment than a custom dashboard, so it never takes a dashboard's name. */
  automaticDashboardPattern: `${DASHBOARDS_PATH}/automatic/:namespace`,
  automaticDashboard: (namespace: string) =>
    `${DASHBOARDS_PATH}/automatic/${encodeURIComponent(namespace)}`,
  logsInsights: LOGS_INSIGHTS_PATH,
  /** Log Analytics with its log group filter set to these groups. */
  logsInsightsFor: logsInsightsPath,
  liveTail: LIVE_TAIL_PATH,
  /** Live tail of these log groups (and streams), started at once. */
  liveTailFor: liveTailPath,
  logGroups: LOG_GROUPS_PATH,
  // "create" is not a valid target for the :group routes; register it before them.
  createLogGroup: `${LOG_GROUPS_PATH}/create`,
  logGroupPattern: `${LOG_GROUPS_PATH}/:group`,
  logStreamPattern: `${LOG_GROUPS_PATH}/:group/streams/:stream`,
  searchLogGroupPattern: `${LOG_GROUPS_PATH}/:group/events`,
  createMetricFilterPattern: `${LOG_GROUPS_PATH}/:group/metric-filters/create`,
  createMetricFilter: createMetricFilterPath,
  editMetricFilterPattern: `${LOG_GROUPS_PATH}/:group/metric-filters/:filter/edit`,
  editMetricFilter: (logGroupName: string, filterName: string) =>
    `${logGroupPath(logGroupName)}/metric-filters/${encodeURIComponent(filterName)}/edit`,
  /** The log group page with one of its tabs open, for example "metric-filters". */
  logGroupTab: (logGroupName: string, tabId: string) =>
    `${logGroupPath(logGroupName)}?${LOG_GROUP_TAB_SEARCH_PARAM}=${encodeURIComponent(tabId)}`,
  logAnomalies: `${CLOUDWATCH_BASE_PATH}/log-anomalies`,
  logGroup: logGroupPath,
  logStream: logStreamPath,
  searchLogGroup: searchLogGroupPath,
};

/** Pages of other services, linked by path only so no service imports another's code. */
export const externalPaths = {
  eventbridgeRules: '/eventbridge/rules',
};
