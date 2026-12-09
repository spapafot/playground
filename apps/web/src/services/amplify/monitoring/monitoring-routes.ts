import { lazy } from 'react';

import type { RouteParams, ServiceRoute } from '../../types';
import { amplifyPaths } from '../amplify-paths';

const AccessLogsPage = lazy(async () => ({
  default: (await import('./AccessLogsPage')).AccessLogsPage,
}));
const AlarmsPage = lazy(async () => ({
  default: (await import('./AlarmsPage')).AlarmsPage,
}));
const MetricsPage = lazy(async () => ({
  default: (await import('./MetricsPage')).MetricsPage,
}));

function appId(params: RouteParams): string {
  return params.appId ?? '';
}

/** Amplify draws its own header and crumbs; these feed the document title and search. */
export const monitoringRoutes: ServiceRoute[] = [
  {
    path: '/amplify/apps/:appId/access-logs',
    component: AccessLogsPage,
    pageTitle: () => 'Access Logs',
    breadcrumbs: (params) => [
      { text: 'Monitoring: Access logs', href: amplifyPaths.accessLogs(appId(params)) },
    ],
  },
  {
    path: '/amplify/apps/:appId/alarms',
    component: AlarmsPage,
    pageTitle: () => 'Alarms',
    breadcrumbs: (params) => [
      { text: 'Monitoring: Alarms', href: amplifyPaths.alarms(appId(params)) },
    ],
  },
  {
    path: '/amplify/apps/:appId/metrics',
    component: MetricsPage,
    pageTitle: () => 'Metrics',
    breadcrumbs: (params) => [
      { text: 'Monitoring: Metrics', href: amplifyPaths.metrics(appId(params)) },
    ],
  },
];
