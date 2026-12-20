import { lazy } from 'react';

import type { ServiceRoute } from '../../types';
import { apigatewayPaths } from '../apigateway-paths';
import {
  apiId,
  HTTP_API_CHROME,
  httpSectionBreadcrumbs,
  REST_API_CHROME,
  restApiBreadcrumbs,
} from '../apigateway-route-chrome';

const EditHttpApiPage = lazy(async () => ({
  default: (await import('./EditHttpApiPage')).EditHttpApiPage,
}));
const HttpExportPage = lazy(async () => ({
  default: (await import('./HttpExportPage')).HttpExportPage,
}));
const EditRestApiSettingsPage = lazy(async () => ({
  default: (await import('./EditRestApiSettingsPage')).EditRestApiSettingsPage,
}));

/** Editing an API's own settings, and exporting an HTTP API. */
export const API_SETTINGS_ROUTES: ServiceRoute[] = [
  {
    path: apigatewayPaths.httpEditApiPattern,
    component: EditHttpApiPage,
    pageTitle: (params) => `Edit API | ${apiId(params)}`,
    breadcrumbs: (params) => [
      ...httpSectionBreadcrumbs(params, 'API details', apigatewayPaths.httpApi),
      { text: 'Edit API', href: apigatewayPaths.httpEditApi(apiId(params)) },
    ],
    closesNavigation: true,
    ...HTTP_API_CHROME,
  },
  {
    path: apigatewayPaths.httpExportPattern,
    component: HttpExportPage,
    pageTitle: (params) => `Export | ${apiId(params)}`,
    breadcrumbs: (params) => httpSectionBreadcrumbs(params, 'Export', apigatewayPaths.httpExport),
    ...HTTP_API_CHROME,
  },
  {
    path: apigatewayPaths.restEditSettingsPattern,
    component: EditRestApiSettingsPage,
    pageTitle: (params) => `Edit API settings | ${apiId(params)}`,
    breadcrumbs: (params) => [
      ...restApiBreadcrumbs(params),
      { text: 'API settings', href: apigatewayPaths.restSettings(apiId(params)) },
      { text: 'Edit API settings', href: apigatewayPaths.restEditSettings(apiId(params)) },
    ],
    closesNavigation: true,
    ...REST_API_CHROME,
  },
];
