import { lazy } from 'react';

import type { RouteParams, ServiceRoute } from '../../types';
import { apigatewayPaths } from '../apigateway-paths';
import { apiId, REST_API_CHROME, restApiBreadcrumbs } from '../apigateway-route-chrome';

const AuthorizersPage = lazy(async () => ({
  default: (await import('./AuthorizersPage')).AuthorizersPage,
}));
const AuthorizerFormPage = lazy(async () => ({
  default: (await import('./AuthorizerFormPage')).AuthorizerFormPage,
}));

function authorizersBreadcrumbs(params: RouteParams) {
  return [
    ...restApiBreadcrumbs(params),
    { text: 'Authorizers', href: apigatewayPaths.restAuthorizers(apiId(params)) },
  ];
}

/** Authorizers of one REST API. The static create segment comes before the ID. */
export const REST_AUTHORIZER_ROUTES: ServiceRoute[] = [
  {
    path: apigatewayPaths.restAuthorizersPattern,
    component: AuthorizersPage,
    pageTitle: (params) => `Authorizers | ${apiId(params)}`,
    breadcrumbs: authorizersBreadcrumbs,
    ...REST_API_CHROME,
  },
  {
    path: apigatewayPaths.restCreateAuthorizerPattern,
    component: AuthorizerFormPage,
    pageTitle: (params) => `Create authorizer | ${apiId(params)}`,
    breadcrumbs: (params) => [
      ...authorizersBreadcrumbs(params),
      { text: 'Create authorizer', href: apigatewayPaths.restCreateAuthorizer(apiId(params)) },
    ],
    closesNavigation: true,
    ...REST_API_CHROME,
  },
  {
    path: apigatewayPaths.restEditAuthorizerPattern,
    component: AuthorizerFormPage,
    pageTitle: (params) => `Edit authorizer | ${apiId(params)}`,
    breadcrumbs: (params) => [
      ...authorizersBreadcrumbs(params),
      {
        text: 'Edit authorizer',
        href: apigatewayPaths.restEditAuthorizer(apiId(params), params.authorizerId ?? ''),
      },
    ],
    closesNavigation: true,
    ...REST_API_CHROME,
  },
];
