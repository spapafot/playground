import { lazy } from 'react';

import type { RouteParams, ServiceRoute } from '../../types';
import { apigatewayPaths } from '../apigateway-paths';
import { apiId, REST_API_CHROME, restApiBreadcrumbs } from '../apigateway-route-chrome';

const RestStagesPage = lazy(async () => ({
  default: (await import('./RestStagesPage')).RestStagesPage,
}));
const CreateStagePage = lazy(async () => ({
  default: (await import('./CreateStagePage')).CreateStagePage,
}));
const EditStagePage = lazy(async () => ({
  default: (await import('./EditStagePage')).EditStagePage,
}));
const StageVariablesPage = lazy(async () => ({
  default: (await import('./StageVariablesPage')).StageVariablesPage,
}));
const CanaryFormPage = lazy(async () => ({
  default: (await import('./CanaryFormPage')).CanaryFormPage,
}));

function stageName(params: RouteParams): string {
  return params.stageName ?? '';
}

function stagesBreadcrumbs(params: RouteParams) {
  return [
    ...restApiBreadcrumbs(params),
    { text: 'Stages', href: apigatewayPaths.restStages(apiId(params)) },
  ];
}

function stageBreadcrumbs(params: RouteParams) {
  return [
    ...stagesBreadcrumbs(params),
    { text: stageName(params), href: apigatewayPaths.restStage(apiId(params), stageName(params)) },
  ];
}

/** A form page of one stage, for example "Edit stage". */
function stageFormRoute(
  path: string,
  component: ServiceRoute['component'],
  title: string,
  href: (apiId: string, stageName: string) => string,
): ServiceRoute {
  return {
    path,
    component,
    pageTitle: (params) => `${title} | ${stageName(params)} | ${apiId(params)}`,
    breadcrumbs: (params) => [
      ...stageBreadcrumbs(params),
      { text: title, href: href(apiId(params), stageName(params)) },
    ],
    closesNavigation: true,
    ...REST_API_CHROME,
  };
}

/** Stages of one REST API. The static create segment comes before the stage name. */
export const REST_STAGE_ROUTES: ServiceRoute[] = [
  {
    path: apigatewayPaths.restStagesPattern,
    component: RestStagesPage,
    pageTitle: (params) => `Stages | ${apiId(params)}`,
    breadcrumbs: stagesBreadcrumbs,
    ...REST_API_CHROME,
  },
  {
    path: apigatewayPaths.restCreateStagePattern,
    component: CreateStagePage,
    pageTitle: (params) => `Create stage | ${apiId(params)}`,
    breadcrumbs: (params) => [
      ...stagesBreadcrumbs(params),
      { text: 'Create stage', href: apigatewayPaths.restCreateStage(apiId(params)) },
    ],
    closesNavigation: true,
    ...REST_API_CHROME,
  },
  stageFormRoute(
    apigatewayPaths.restEditStagePattern,
    EditStagePage,
    'Edit stage',
    apigatewayPaths.restEditStage,
  ),
  stageFormRoute(
    apigatewayPaths.restStageVariablesPattern,
    StageVariablesPage,
    'Manage stage variables',
    apigatewayPaths.restStageVariables,
  ),
  stageFormRoute(
    apigatewayPaths.restStageCanaryPattern,
    CanaryFormPage,
    'Canary',
    apigatewayPaths.restStageCanary,
  ),
];
