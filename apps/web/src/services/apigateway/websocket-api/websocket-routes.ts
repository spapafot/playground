import { lazy } from 'react';

import type { RouteParams, ServiceRoute } from '../../types';
import { apigatewayPaths } from '../apigateway-paths';
import {
  APIS_BREADCRUMB,
  apiId,
  CREATE_API_BREADCRUMB,
  WEBSOCKET_API_CHROME,
} from '../apigateway-route-chrome';

const CreateWebSocketApiPage = lazy(async () => ({
  default: (await import('./CreateWebSocketApiPage')).CreateWebSocketApiPage,
}));
const WebSocketApiRedirect = lazy(async () => ({
  default: (await import('./WebSocketApiLayout')).WebSocketApiRedirect,
}));
const WebSocketRoutesPage = lazy(async () => ({
  default: (await import('./WebSocketRoutesPage')).WebSocketRoutesPage,
}));
const WebSocketAuthorizersPage = lazy(async () => ({
  default: (await import('./WebSocketAuthorizersPage')).WebSocketAuthorizersPage,
}));
const WebSocketModelsPage = lazy(async () => ({
  default: (await import('./WebSocketModelsPage')).WebSocketModelsPage,
}));
const WebSocketStagesPage = lazy(async () => ({
  default: (await import('./WebSocketStagesPage')).WebSocketStagesPage,
}));
const WebSocketMetricsPage = lazy(async () => ({
  default: (await import('./WebSocketMetricsPage')).WebSocketMetricsPage,
}));
const WebSocketSettingsPage = lazy(async () => ({
  default: (await import('./WebSocketSettingsPage')).WebSocketSettingsPage,
}));

const CREATE_WEBSOCKET_API_TITLE = 'Create WebSocket API';

/** The console links the API crumb ("<name> (<id>)", see WebSocketApiBreadcrumbs) to Routes. */
function webSocketSectionBreadcrumbs(
  params: RouteParams,
  text: string,
  href: (id: string) => string,
) {
  return [
    APIS_BREADCRUMB,
    { text: apiId(params), href: apigatewayPaths.webSocketRoutes(apiId(params)) },
    { text, href: href(apiId(params)) },
  ];
}

/** Register before the APIs' :apiId patterns: "create" is a static segment. */
export const CREATE_WEBSOCKET_API_ROUTES: ServiceRoute[] = [
  {
    path: apigatewayPaths.createWebSocketApi,
    component: CreateWebSocketApiPage,
    pageTitle: () => `${CREATE_WEBSOCKET_API_TITLE} | APIs`,
    breadcrumbs: () => [
      APIS_BREADCRUMB,
      CREATE_API_BREADCRUMB,
      { text: CREATE_WEBSOCKET_API_TITLE, href: apigatewayPaths.createWebSocketApi },
    ],
    closesNavigation: true,
  },
];

export const WEBSOCKET_API_ROUTES: ServiceRoute[] = [
  {
    path: apigatewayPaths.webSocketApiPattern,
    component: WebSocketApiRedirect,
    pageTitle: (params) => `Routes | ${apiId(params)}`,
    breadcrumbs: (params) =>
      webSocketSectionBreadcrumbs(params, 'Routes', apigatewayPaths.webSocketRoutes),
    ...WEBSOCKET_API_CHROME,
  },
  {
    path: apigatewayPaths.webSocketRoutesPattern,
    component: WebSocketRoutesPage,
    pageTitle: (params) => `Routes | ${apiId(params)}`,
    breadcrumbs: (params) =>
      webSocketSectionBreadcrumbs(params, 'Routes', apigatewayPaths.webSocketRoutes),
    ...WEBSOCKET_API_CHROME,
  },
  {
    path: apigatewayPaths.webSocketAuthorizersPattern,
    component: WebSocketAuthorizersPage,
    pageTitle: (params) => `Authorizers | ${apiId(params)}`,
    breadcrumbs: (params) =>
      webSocketSectionBreadcrumbs(params, 'Authorizers', apigatewayPaths.webSocketAuthorizers),
    ...WEBSOCKET_API_CHROME,
  },
  {
    path: apigatewayPaths.webSocketModelsPattern,
    component: WebSocketModelsPage,
    pageTitle: (params) => `Models | ${apiId(params)}`,
    breadcrumbs: (params) =>
      webSocketSectionBreadcrumbs(params, 'Models', apigatewayPaths.webSocketModels),
    ...WEBSOCKET_API_CHROME,
  },
  {
    path: apigatewayPaths.webSocketStagesPattern,
    component: WebSocketStagesPage,
    pageTitle: (params) => `Stages | ${apiId(params)}`,
    breadcrumbs: (params) =>
      webSocketSectionBreadcrumbs(params, 'Stages', apigatewayPaths.webSocketStages),
    ...WEBSOCKET_API_CHROME,
  },
  {
    path: apigatewayPaths.webSocketMetricsPattern,
    component: WebSocketMetricsPage,
    pageTitle: (params) => `Metrics | ${apiId(params)}`,
    breadcrumbs: (params) =>
      webSocketSectionBreadcrumbs(params, 'Metrics', apigatewayPaths.webSocketMetrics),
    ...WEBSOCKET_API_CHROME,
  },
  {
    path: apigatewayPaths.webSocketSettingsPattern,
    component: WebSocketSettingsPage,
    pageTitle: (params) => `API settings | ${apiId(params)}`,
    breadcrumbs: (params) =>
      webSocketSectionBreadcrumbs(params, 'API settings', apigatewayPaths.webSocketSettings),
    ...WEBSOCKET_API_CHROME,
  },
];
