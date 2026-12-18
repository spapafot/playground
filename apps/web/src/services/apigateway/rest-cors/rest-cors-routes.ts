import { lazy } from 'react';

import type { ServiceRoute } from '../../types';
import { apigatewayPaths } from '../apigateway-paths';
import {
  apiId,
  REST_API_CHROME,
  resourceId,
  restResourcesBreadcrumbs,
} from '../apigateway-route-chrome';

const EnableCorsPage = lazy(async () => ({
  default: (await import('./EnableCorsPage')).EnableCorsPage,
}));

export const REST_CORS_ROUTES: ServiceRoute[] = [
  {
    path: apigatewayPaths.restEnableCorsPattern,
    component: EnableCorsPage,
    pageTitle: (params) => `Enable CORS | ${apiId(params)}`,
    breadcrumbs: (params) => [
      ...restResourcesBreadcrumbs(params),
      {
        text: 'Enable CORS',
        href: apigatewayPaths.restEnableCors(apiId(params), resourceId(params)),
      },
    ],
    closesNavigation: true,
    ...REST_API_CHROME,
  },
];
