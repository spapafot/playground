import { lazy } from 'react';

import type { ServiceRoute } from '../../types';
import { apigatewayPaths } from '../apigateway-paths';
import { apiId, HTTP_API_CHROME, httpSectionBreadcrumbs } from '../apigateway-route-chrome';

const HttpLoggingPage = lazy(async () => ({
  default: (await import('./HttpLoggingPage')).HttpLoggingPage,
}));

export const HTTP_LOGGING_ROUTES: ServiceRoute[] = [
  {
    path: apigatewayPaths.httpLoggingPattern,
    component: HttpLoggingPage,
    pageTitle: (params) => `Logging | ${apiId(params)}`,
    breadcrumbs: (params) => httpSectionBreadcrumbs(params, 'Logging', apigatewayPaths.httpLogging),
    ...HTTP_API_CHROME,
  },
];
