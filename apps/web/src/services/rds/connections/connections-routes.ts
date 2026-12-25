import { lazy } from 'react';

import { rdsPaths } from '../rds-paths';
import { crumb, id, name } from '../rds-route-helpers';
import type { RouteParams, ServiceRoute } from '../../types';

const QueryEditorPage = lazy(async () => ({
  default: (await import('./QueryEditorPage')).QueryEditorPage,
}));
const DatabaseInsightsPage = lazy(async () => ({
  default: (await import('./DatabaseInsightsPage')).DatabaseInsightsPage,
}));
const ProxiesPage = lazy(async () => ({ default: (await import('./ProxiesPage')).ProxiesPage }));
const CreateProxyPage = lazy(async () => ({
  default: (await import('./CreateProxyPage')).CreateProxyPage,
}));
const ProxyDetailsPage = lazy(async () => ({
  default: (await import('./ProxyDetailsPage')).ProxyDetailsPage,
}));
const EditProxyPage = lazy(async () => ({
  default: (await import('./EditProxyPage')).EditProxyPage,
}));
const CreateProxyEndpointPage = lazy(async () => ({
  default: (await import('./CreateProxyEndpointPage')).CreateProxyEndpointPage,
}));
const ProxyEndpointDetailsPage = lazy(async () => ({
  default: (await import('./ProxyEndpointDetailsPage')).ProxyEndpointDetailsPage,
}));
const ZeroEtlPage = lazy(async () => ({ default: (await import('./ZeroEtlPage')).ZeroEtlPage }));
const CreateIntegrationPage = lazy(async () => ({
  default: (await import('./CreateIntegrationPage')).CreateIntegrationPage,
}));
const IntegrationDetailsPage = lazy(async () => ({
  default: (await import('./IntegrationDetailsPage')).IntegrationDetailsPage,
}));
const EditIntegrationPage = lazy(async () => ({
  default: (await import('./EditIntegrationPage')).EditIntegrationPage,
}));

const PROXIES = crumb('Proxies', rdsPaths.proxies);

function endpointName(params: RouteParams): string {
  return params.endpointName ?? '';
}

const ZERO_ETL = crumb('Zero-ETL integrations', rdsPaths.zeroEtl);

/** The connections area's pages; static segments before params within each list. */
export const connectionsRoutes: ServiceRoute[] = [
  {
    path: rdsPaths.queryEditor,
    component: QueryEditorPage,
    pageTitle: () => 'Query editor',
    breadcrumbs: () => [crumb('Query editor', rdsPaths.queryEditor)],
  },
  {
    path: rdsPaths.databaseInsights,
    component: DatabaseInsightsPage,
    pageTitle: () => 'Database Insights',
    breadcrumbs: () => [crumb('CloudWatch Database Insights', rdsPaths.databaseInsights)],
  },
  {
    path: rdsPaths.proxies,
    component: ProxiesPage,
    pageTitle: () => 'Proxies',
    breadcrumbs: () => [PROXIES],
  },
  {
    path: rdsPaths.createProxy,
    component: CreateProxyPage,
    pageTitle: () => 'Create proxy',
    breadcrumbs: () => [PROXIES, crumb('Create proxy', rdsPaths.createProxy)],
    closesNavigation: true,
  },
  {
    path: rdsPaths.proxyPattern,
    component: ProxyDetailsPage,
    pageTitle: (params) => `${name(params)} | Proxies`,
    breadcrumbs: (params) => [PROXIES, crumb(name(params), rdsPaths.proxy(name(params)))],
  },
  {
    path: rdsPaths.editProxyPattern,
    component: EditProxyPage,
    pageTitle: () => 'Modify proxy',
    breadcrumbs: (params) => [
      PROXIES,
      crumb(name(params), rdsPaths.proxy(name(params))),
      crumb('Modify', rdsPaths.editProxy(name(params))),
    ],
    closesNavigation: true,
  },
  {
    path: rdsPaths.createProxyEndpointPattern,
    component: CreateProxyEndpointPage,
    pageTitle: () => 'Create proxy endpoint',
    breadcrumbs: (params) => [
      PROXIES,
      crumb(name(params), rdsPaths.proxy(name(params))),
      crumb('Create proxy endpoint', rdsPaths.createProxyEndpoint(name(params))),
    ],
    closesNavigation: true,
  },
  {
    path: rdsPaths.proxyEndpointPattern,
    component: ProxyEndpointDetailsPage,
    pageTitle: (params) => `${endpointName(params)} | Proxy endpoints`,
    breadcrumbs: (params) => [
      PROXIES,
      crumb(name(params), rdsPaths.proxy(name(params))),
      crumb(endpointName(params), rdsPaths.proxyEndpoint(name(params), endpointName(params))),
    ],
  },
  {
    path: rdsPaths.zeroEtl,
    component: ZeroEtlPage,
    pageTitle: () => 'Zero-ETL integrations',
    breadcrumbs: () => [ZERO_ETL],
  },
  {
    path: rdsPaths.createIntegration,
    component: CreateIntegrationPage,
    pageTitle: () => 'Create zero-ETL integration',
    breadcrumbs: () => [ZERO_ETL, crumb('Create zero-ETL integration', rdsPaths.createIntegration)],
    closesNavigation: true,
  },
  {
    path: rdsPaths.integrationPattern,
    component: IntegrationDetailsPage,
    pageTitle: (params) => `${id(params)} | Zero-ETL integrations`,
    breadcrumbs: (params) => [ZERO_ETL, crumb(id(params), rdsPaths.integration(id(params)))],
  },
  {
    path: rdsPaths.editIntegrationPattern,
    component: EditIntegrationPage,
    pageTitle: () => 'Modify zero-ETL integration',
    breadcrumbs: (params) => [
      ZERO_ETL,
      crumb(id(params), rdsPaths.integration(id(params))),
      crumb('Modify', rdsPaths.editIntegration(id(params))),
    ],
    closesNavigation: true,
  },
];
