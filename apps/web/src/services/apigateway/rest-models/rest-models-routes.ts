import { lazy } from 'react';

import type { RouteParams, ServiceRoute } from '../../types';
import { apigatewayPaths } from '../apigateway-paths';
import { apiId, REST_API_CHROME, restApiBreadcrumbs } from '../apigateway-route-chrome';

const ModelsPage = lazy(async () => ({
  default: (await import('./ModelsPage')).ModelsPage,
}));
const ModelFormPage = lazy(async () => ({
  default: (await import('./ModelFormPage')).ModelFormPage,
}));

function modelsBreadcrumbs(params: RouteParams) {
  return [
    ...restApiBreadcrumbs(params),
    { text: 'Models', href: apigatewayPaths.restModels(apiId(params)) },
  ];
}

/** Models of one REST API. The static create segment comes before the name. */
export const REST_MODEL_ROUTES: ServiceRoute[] = [
  {
    path: apigatewayPaths.restModelsPattern,
    component: ModelsPage,
    pageTitle: (params) => `Models | ${apiId(params)}`,
    breadcrumbs: modelsBreadcrumbs,
    ...REST_API_CHROME,
  },
  {
    path: apigatewayPaths.restCreateModelPattern,
    component: ModelFormPage,
    pageTitle: (params) => `Create model | ${apiId(params)}`,
    breadcrumbs: (params) => [
      ...modelsBreadcrumbs(params),
      { text: 'Create model', href: apigatewayPaths.restCreateModel(apiId(params)) },
    ],
    closesNavigation: true,
    ...REST_API_CHROME,
  },
  {
    path: apigatewayPaths.restEditModelPattern,
    component: ModelFormPage,
    pageTitle: (params) => `Edit model ${params.modelName ?? ''} | ${apiId(params)}`,
    breadcrumbs: (params) => [
      ...modelsBreadcrumbs(params),
      {
        text: `Edit model ${params.modelName ?? ''}`,
        href: apigatewayPaths.restEditModel(apiId(params), params.modelName ?? ''),
      },
    ],
    closesNavigation: true,
    ...REST_API_CHROME,
  },
];
