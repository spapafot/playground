import { createElement, lazy } from 'react';

import { SERVICE_ICONS } from '../../components/service-icons';
import type { Breadcrumb, RouteParams, ServiceDefinition } from '../types';
import { ALARM_ROUTES } from './alarms/alarm-routes';
import { AlarmStateCounters } from './alarms/AlarmStateCounters';
import { CLOUDWATCH_BASE_PATH, cloudwatchPaths } from './cloudwatch-paths';
import { METRIC_STREAM_ROUTES } from './metric-streams/metric-stream-routes';
import { EXPLORER_ROUTES } from './metrics/explorer/explorer-routes';
import { QUERY_STUDIO_ROUTES } from './metrics/query-studio/query-studio-routes';
import { withFavoritesNavigation } from './navigation/with-favorites-navigation';
import { telemetryPaths } from './telemetry/telemetry-paths';
import { TELEMETRY_ROUTES } from './telemetry/telemetry-routes';

const OverviewPage = lazy(async () => ({
  default: (await import('./overview/OverviewPage')).OverviewPage,
}));
const MetricsPage = lazy(async () => ({
  default: (await import('./metrics/MetricsPage')).MetricsPage,
}));
const DashboardListPage = lazy(async () => ({
  default: (await import('./dashboards/DashboardListPage')).DashboardListPage,
}));
const DashboardPage = lazy(async () => ({
  default: (await import('./dashboards/DashboardPage')).DashboardPage,
}));
const AutomaticDashboardPage = lazy(async () => ({
  default: (await import('./dashboards/automatic/AutomaticDashboardPage')).AutomaticDashboardPage,
}));
const LogGroupListPage = lazy(async () => ({
  default: (await import('./logs/log-groups/LogGroupListPage')).LogGroupListPage,
}));
const CreateLogGroupPage = lazy(async () => ({
  default: (await import('./logs/create-log-group/CreateLogGroupPage')).CreateLogGroupPage,
}));
const LogGroupDetailPage = lazy(async () => ({
  default: (await import('./logs/log-group/LogGroupDetailPage')).LogGroupDetailPage,
}));
const LogStreamEventsPage = lazy(async () => ({
  default: (await import('./logs/log-events/LogStreamEventsPage')).LogStreamEventsPage,
}));
const LogsInsightsPage = lazy(async () => ({
  default: (await import('./logs/insights/LogsInsightsPage')).LogsInsightsPage,
}));
const SearchLogGroupPage = lazy(async () => ({
  default: (await import('./logs/log-events/SearchLogGroupPage')).SearchLogGroupPage,
}));
const LiveTailPage = lazy(async () => ({
  default: (await import('./logs/live-tail/LiveTailPage')).LiveTailPage,
}));
const MetricFilterPage = lazy(async () => ({
  default: (await import('./logs/metric-filters/MetricFilterPage')).MetricFilterPage,
}));
const LogAnomaliesPage = lazy(async () => ({
  default: (await import('./logs/anomalies/LogAnomaliesPage')).LogAnomaliesPage,
}));

// The console's browser title says "Log Groups" while its breadcrumb says "Log management".
const LOG_GROUPS_TITLE = 'Log Groups';
const LOG_MANAGEMENT_BREADCRUMB: Breadcrumb = {
  text: 'Log management',
  href: cloudwatchPaths.logGroups,
};
const SEARCH_BREADCRUMB_TEXT = 'All events';
const LOG_ANALYTICS_TITLE = 'Log Analytics';
const LIVE_TAIL_TITLE = 'Live tail';
const DASHBOARDS_BREADCRUMB: Breadcrumb = { text: 'Dashboards', href: cloudwatchPaths.dashboards };

function logGroupName(params: RouteParams): string {
  return params.group ?? '';
}

function dashboardName(params: RouteParams): string {
  return params.dashboard ?? '';
}

/** An automatic dashboard is named after its service: "Lambda" for AWS/Lambda. */
function automaticDashboardName(params: RouteParams): string {
  return (params.namespace ?? '').replace(/^AWS\//, '');
}

function logStreamName(params: RouteParams): string {
  return params.stream ?? '';
}

function logGroupBreadcrumbs(params: RouteParams): Breadcrumb[] {
  return [
    LOG_MANAGEMENT_BREADCRUMB,
    { text: logGroupName(params), href: cloudwatchPaths.logGroup(logGroupName(params)) },
  ];
}

export const cloudwatchService: ServiceDefinition = {
  id: 'cloudwatch',
  name: 'CloudWatch',
  fullName: 'CloudWatch',
  documentTitleName: 'CloudWatch',
  description: 'Monitor resources and applications',
  category: 'Management & Governance',
  icon: SERVICE_ICONS.cloudwatch,
  basePath: CLOUDWATCH_BASE_PATH,
  homePath: cloudwatchPaths.overview,
  // The console's items that Playground builds, in console order; the rest are left out.
  navItems: [
    { type: 'link', text: 'Ingestion', href: telemetryPaths.ingestion },
    { type: 'link', text: 'Dashboards', href: cloudwatchPaths.dashboards },
    {
      type: 'link',
      text: 'Alarms',
      href: cloudwatchPaths.alarms,
      info: createElement(AlarmStateCounters),
    },
    {
      type: 'section',
      text: 'Logs',
      defaultExpanded: true,
      items: [
        { type: 'link', text: 'Log Management', href: cloudwatchPaths.logGroups },
        { type: 'link', text: 'Log Analytics', href: cloudwatchPaths.logsInsights },
        { type: 'link', text: 'Log Anomalies', href: cloudwatchPaths.logAnomalies },
      ],
    },
    {
      type: 'section',
      text: 'Metrics',
      defaultExpanded: true,
      items: [
        { type: 'link', text: 'Query Studio', href: cloudwatchPaths.queryStudio },
        { type: 'link', text: 'Classic metrics', href: cloudwatchPaths.metrics },
        { type: 'link', text: 'Explorer', href: cloudwatchPaths.metricsExplorer },
        { type: 'link', text: 'Streams', href: cloudwatchPaths.metricStreams },
      ],
    },
    { type: 'divider' },
    { type: 'link', text: 'Setup', href: telemetryPaths.setup },
  ],
  // Every page has "Favorites and recents" on top of the side nav
  routes: withFavoritesNavigation([
    {
      path: cloudwatchPaths.overview,
      component: OverviewPage,
      pageTitle: () => 'Overview',
      breadcrumbs: () => [{ text: 'Overview', href: cloudwatchPaths.overview }],
    },
    {
      path: cloudwatchPaths.metrics,
      component: MetricsPage,
      pageTitle: () => 'Metrics',
      breadcrumbs: () => [{ text: 'Metrics', href: cloudwatchPaths.metrics }],
    },
    ...QUERY_STUDIO_ROUTES,
    ...EXPLORER_ROUTES,
    ...METRIC_STREAM_ROUTES,
    ...ALARM_ROUTES,
    ...TELEMETRY_ROUTES,
    {
      path: cloudwatchPaths.dashboards,
      component: DashboardListPage,
      pageTitle: () => 'Dashboards',
      breadcrumbs: () => [DASHBOARDS_BREADCRUMB],
    },
    {
      path: cloudwatchPaths.automaticDashboardPattern,
      component: AutomaticDashboardPage,
      pageTitle: (params) => `${automaticDashboardName(params)} | Dashboards`,
      breadcrumbs: (params) => [
        DASHBOARDS_BREADCRUMB,
        {
          text: automaticDashboardName(params),
          href: cloudwatchPaths.automaticDashboard(params.namespace ?? ''),
        },
      ],
    },
    {
      path: cloudwatchPaths.dashboardPattern,
      component: DashboardPage,
      pageTitle: (params) => `${dashboardName(params)} | Dashboards`,
      breadcrumbs: (params) => [
        DASHBOARDS_BREADCRUMB,
        { text: dashboardName(params), href: cloudwatchPaths.dashboard(dashboardName(params)) },
      ],
    },
    {
      path: cloudwatchPaths.liveTail,
      component: LiveTailPage,
      pageTitle: () => LIVE_TAIL_TITLE,
      breadcrumbs: () => [
        { text: LOG_ANALYTICS_TITLE, href: cloudwatchPaths.logsInsights },
        { text: LIVE_TAIL_TITLE, href: cloudwatchPaths.liveTail },
      ],
    },
    {
      path: cloudwatchPaths.logsInsights,
      component: LogsInsightsPage,
      pageTitle: () => LOG_ANALYTICS_TITLE,
      breadcrumbs: () => [{ text: LOG_ANALYTICS_TITLE, href: cloudwatchPaths.logsInsights }],
    },
    {
      path: cloudwatchPaths.logGroups,
      component: LogGroupListPage,
      pageTitle: () => LOG_GROUPS_TITLE,
      breadcrumbs: () => [LOG_MANAGEMENT_BREADCRUMB],
    },
    {
      path: cloudwatchPaths.createLogGroup,
      component: CreateLogGroupPage,
      pageTitle: () => `Create log group | ${LOG_GROUPS_TITLE}`,
      breadcrumbs: () => [
        LOG_MANAGEMENT_BREADCRUMB,
        { text: 'Create log group', href: cloudwatchPaths.createLogGroup },
      ],
      closesNavigation: true,
    },
    {
      path: cloudwatchPaths.logGroupPattern,
      component: LogGroupDetailPage,
      pageTitle: (params) => `${logGroupName(params)} | ${LOG_GROUPS_TITLE}`,
      breadcrumbs: logGroupBreadcrumbs,
    },
    {
      path: cloudwatchPaths.searchLogGroupPattern,
      component: SearchLogGroupPage,
      pageTitle: (params) =>
        `${SEARCH_BREADCRUMB_TEXT} | ${logGroupName(params)} | ${LOG_GROUPS_TITLE}`,
      breadcrumbs: (params) => [
        ...logGroupBreadcrumbs(params),
        {
          text: SEARCH_BREADCRUMB_TEXT,
          href: cloudwatchPaths.searchLogGroup(logGroupName(params)),
        },
      ],
    },
    {
      path: cloudwatchPaths.logStreamPattern,
      component: LogStreamEventsPage,
      pageTitle: (params) =>
        `${logStreamName(params)} | ${logGroupName(params)} | ${LOG_GROUPS_TITLE}`,
      breadcrumbs: (params) => [
        ...logGroupBreadcrumbs(params),
        {
          text: logStreamName(params),
          href: cloudwatchPaths.logStream(logGroupName(params), logStreamName(params)),
        },
      ],
    },
    {
      path: cloudwatchPaths.createMetricFilterPattern,
      component: MetricFilterPage,
      pageTitle: (params) => `Create metric filter | ${logGroupName(params)} | ${LOG_GROUPS_TITLE}`,
      breadcrumbs: (params) => [
        ...logGroupBreadcrumbs(params),
        {
          text: 'Create metric filter',
          href: cloudwatchPaths.createMetricFilter(logGroupName(params)),
        },
      ],
      closesNavigation: true,
    },
    {
      path: cloudwatchPaths.editMetricFilterPattern,
      component: MetricFilterPage,
      pageTitle: (params) => `Edit metric filter | ${logGroupName(params)} | ${LOG_GROUPS_TITLE}`,
      breadcrumbs: (params) => [
        ...logGroupBreadcrumbs(params),
        {
          text: 'Edit metric filter',
          href: cloudwatchPaths.editMetricFilter(logGroupName(params), params.filter ?? ''),
        },
      ],
      closesNavigation: true,
    },
    {
      path: cloudwatchPaths.logAnomalies,
      component: LogAnomaliesPage,
      pageTitle: () => 'Log Anomalies',
      breadcrumbs: () => [{ text: 'Log Anomalies', href: cloudwatchPaths.logAnomalies }],
    },
  ]),
};
