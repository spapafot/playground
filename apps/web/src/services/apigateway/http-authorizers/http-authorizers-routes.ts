import { lazy } from 'react';

import type { RouteParams, ServiceRoute } from '../../types';
import { apigatewayPaths } from '../apigateway-paths';
import { apiId, HTTP_API_CHROME, httpSectionBreadcrumbs } from '../apigateway-route-chrome';

const HttpAuthorizationPage = lazy(async () => ({
  default: (await import('./HttpAuthorizationPage')).HttpAuthorizationPage,
}));
const HttpAuthorizerFormPage = lazy(async () => ({
  default: (await import('./HttpAuthorizerFormPage')).HttpAuthorizerFormPage,
}));

const AUTHORIZATION_TITLE = 'Authorization';

function authorizationBreadcrumbs(params: RouteParams) {
  return httpSectionBreadcrumbs(params, AUTHORIZATION_TITLE, apigatewayPaths.httpAuthorization);
}

/** Authorization of one HTTP API. The static create segment comes before the ID. */
export const HTTP_AUTHORIZATION_ROUTES: ServiceRoute[] = [
  {
    path: apigatewayPaths.httpAuthorizationPattern,
    component: HttpAuthorizationPage,
    pageTitle: (params) => `${AUTHORIZATION_TITLE} | ${apiId(params)}`,
    breadcrumbs: authorizationBreadcrumbs,
    ...HTTP_API_CHROME,
  },
  {
    path: apigatewayPaths.httpCreateAuthorizerPattern,
    component: HttpAuthorizerFormPage,
    pageTitle: (params) => `Create authorizer | ${apiId(params)}`,
    breadcrumbs: (params) => [
      ...authorizationBreadcrumbs(params),
      { text: 'Create authorizer', href: apigatewayPaths.httpCreateAuthorizer(apiId(params)) },
    ],
    closesNavigation: true,
    ...HTTP_API_CHROME,
  },
  {
    path: apigatewayPaths.httpEditAuthorizerPattern,
    component: HttpAuthorizerFormPage,
    pageTitle: (params) => `Edit authorizer | ${apiId(params)}`,
    breadcrumbs: (params) => [
      ...authorizationBreadcrumbs(params),
      {
        text: 'Edit authorizer',
        href: apigatewayPaths.httpEditAuthorizer(apiId(params), params.authorizerId ?? ''),
      },
    ],
    closesNavigation: true,
    ...HTTP_API_CHROME,
  },
];
