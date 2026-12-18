import { createElement, lazy } from 'react';

import { SERVICE_ICONS } from '../../components/service-icons';
import type { Breadcrumb, RouteParams, ServiceDefinition } from '../types';
import { AlarmStateCounters } from './alarms/AlarmStateCounters';
import { CLOUDWATCH_BASE_PATH, cloudwatchPaths } from './cloudwatch-paths';

const OverviewPage = lazy(async () => ({
  default: (await import('./overview/OverviewPage')).OverviewPage,
}));
const MetricsPage = lazy(async () => ({
  default: (await import('./metrics/MetricsPage')).MetricsPage,
}));
const AlarmListPage = lazy(async () => ({
  default: (await import('./alarms/AlarmListPage')).AlarmListPage,
}));
const CreateAlarmPage = lazy(async () => ({
  default: (await import('./alarms/create-alarm/CreateAlarmPage')).CreateAlarmPage,
}));
const AlarmDetailPage = lazy(async () => ({
  default: (await import('./alarms/AlarmDetailPage')).AlarmDetailPage,
}));
const DashboardListPage = lazy(async () => ({
  default: (await import('./dashboards/DashboardListPage')).DashboardListPage,
}));
const DashboardPage = lazy(async () => ({
  default: (await import('./dashboards/DashboardPage')).DashboardPage,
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
const ALARMS_BREADCRUMB: Breadcrumb = { text: 'Alarms', href: cloudwatchPaths.alarms };
const DASHBOARDS_BREADCRUMB: Breadcrumb = { text: 'Dashboards', href: cloudwatchPaths.dashboards };

function logGroupName(params: RouteParams): string {
  return params.group ?? '';
}

function alarmName(params: RouteParams): string {
  return params.alarm ?? '';
}

function dashboardName(params: RouteParams): string {
  return params.dashboard ?? '';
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
      items: [{ type: 'link', text: 'Classic metrics', href: cloudwatchPaths.metrics }],
    },
  ],
  routes: [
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
    {
      path: cloudwatchPaths.alarms,
      component: AlarmListPage,
      pageTitle: () => 'Alarms',
      breadcrumbs: () => [ALARMS_BREADCRUMB],
    },
    {
      path: cloudwatchPaths.createAlarm,
      component: CreateAlarmPage,
      pageTitle: () => 'Create alarm | Alarms',
      breadcrumbs: () => [
        ALARMS_BREADCRUMB,
        { text: 'Create alarm', href: cloudwatchPaths.createAlarm },
      ],
      closesNavigation: true,
    },
    {
      path: cloudwatchPaths.alarmPattern,
      component: AlarmDetailPage,
      pageTitle: (params) => `${alarmName(params)} | Alarms`,
      breadcrumbs: (params) => [
        ALARMS_BREADCRUMB,
        { text: alarmName(params), href: cloudwatchPaths.alarm(alarmName(params)) },
      ],
    },
    {
      path: cloudwatchPaths.dashboards,
      component: DashboardListPage,
      pageTitle: () => 'Dashboards',
      breadcrumbs: () => [DASHBOARDS_BREADCRUMB],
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
  ],
};
