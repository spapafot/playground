import { lazy } from 'react';

import { SERVICE_ICONS } from '../../components/service-icons';
import type { Breadcrumb, RouteParams, ServiceDefinition } from '../types';
import {
  HttpApiBreadcrumbs,
  HttpApiNavigation,
  RestApiBreadcrumbs,
  RestApiNavigation,
} from './ApiNavigation';
import { APIGATEWAY_BASE_PATH, apigatewayPaths } from './apigateway-paths';

const ApiListPage = lazy(async () => ({
  default: (await import('./apis/ApiListPage')).ApiListPage,
}));
const ChooseApiTypePage = lazy(async () => ({
  default: (await import('./create/ChooseApiTypePage')).ChooseApiTypePage,
}));
const CreateHttpApiPage = lazy(async () => ({
  default: (await import('./http-wizard/CreateHttpApiPage')).CreateHttpApiPage,
}));
const HttpApiDetailPage = lazy(async () => ({
  default: (await import('./http-api/HttpApiDetailPage')).HttpApiDetailPage,
}));
const HttpRoutesPage = lazy(async () => ({
  default: (await import('./http-api/HttpRoutesPage')).HttpRoutesPage,
}));
const CreateRoutePage = lazy(async () => ({
  default: (await import('./http-api/RouteFormPage')).CreateRoutePage,
}));
const EditRoutePage = lazy(async () => ({
  default: (await import('./http-api/RouteFormPage')).EditRoutePage,
}));
const HttpIntegrationsPage = lazy(async () => ({
  default: (await import('./http-api/HttpIntegrationsPage')).HttpIntegrationsPage,
}));
const CreateIntegrationPage = lazy(async () => ({
  default: (await import('./http-api/CreateIntegrationPage')).CreateIntegrationPage,
}));
const HttpStagesPage = lazy(async () => ({
  default: (await import('./http-api/HttpStagesPage')).HttpStagesPage,
}));
const CreateStagePage = lazy(async () => ({
  default: (await import('./http-api/CreateStagePage')).CreateStagePage,
}));
const CreateRestApiPage = lazy(async () => ({
  default: (await import('./rest-api/CreateRestApiPage')).CreateRestApiPage,
}));
const RestResourcesPage = lazy(async () => ({
  default: (await import('./rest-api/RestResourcesPage')).RestResourcesPage,
}));
const CreateResourcePage = lazy(async () => ({
  default: (await import('./rest-api/CreateResourcePage')).CreateResourcePage,
}));
const CreateMethodPage = lazy(async () => ({
  default: (await import('./rest-api/CreateMethodPage')).CreateMethodPage,
}));
const MethodDetailPage = lazy(async () => ({
  default: (await import('./rest-api/MethodDetailPage')).MethodDetailPage,
}));
const RestStagesPage = lazy(async () => ({
  default: (await import('./rest-api/RestStagesPage')).RestStagesPage,
}));
const RestApiSettingsPage = lazy(async () => ({
  default: (await import('./rest-api/RestApiSettingsPage')).RestApiSettingsPage,
}));
const RestApiRedirect = lazy(async () => ({
  default: (await import('./rest-api/RestApiLayout')).RestApiRedirect,
}));
const HttpCorsPage = lazy(async () => ({
  default: (await import('./http-api/HttpCorsPage')).HttpCorsPage,
}));
const ConfigureCorsPage = lazy(async () => ({
  default: (await import('./http-api/ConfigureCorsPage')).ConfigureCorsPage,
}));
const ReimportApiPage = lazy(async () => ({
  default: (await import('./http-api/ReimportApiPage')).ReimportApiPage,
}));
const HttpThrottlingPage = lazy(async () => ({
  default: (await import('./http-api/RouteSettingsPage')).HttpThrottlingPage,
}));
const HttpMetricsPage = lazy(async () => ({
  default: (await import('./http-api/RouteSettingsPage')).HttpMetricsPage,
}));

const APIS_TITLE = 'APIs';
const APIS_BREADCRUMB: Breadcrumb = { text: APIS_TITLE, href: apigatewayPaths.apis };
const CREATE_API_BREADCRUMB: Breadcrumb = { text: 'Create API', href: apigatewayPaths.createApi };

function apiId(params: RouteParams): string {
  return params.apiId ?? '';
}

/** The console links the API crumb ("<name> (<id>)", see HttpApiBreadcrumbs) to Routes. */
function httpApiBreadcrumbs(params: RouteParams): Breadcrumb[] {
  return [
    APIS_BREADCRUMB,
    { text: apiId(params), href: apigatewayPaths.httpRoutes(apiId(params)) },
  ];
}

/** Every route inside one HTTP API shows the API's own side navigation and crumbs. */
const HTTP_API_CHROME = {
  sideNavigation: HttpApiNavigation,
  breadcrumbGroup: HttpApiBreadcrumbs,
};
const REST_API_CHROME = {
  sideNavigation: RestApiNavigation,
  breadcrumbGroup: RestApiBreadcrumbs,
};

function httpSectionBreadcrumbs(
  params: RouteParams,
  text: string,
  href: (id: string) => string,
): Breadcrumb[] {
  return [...httpApiBreadcrumbs(params), { text, href: href(apiId(params)) }];
}

function restApiBreadcrumbs(params: RouteParams): Breadcrumb[] {
  return [
    APIS_BREADCRUMB,
    { text: apiId(params), href: apigatewayPaths.restResources(apiId(params)) },
  ];
}

function restResourcesBreadcrumbs(params: RouteParams): Breadcrumb[] {
  return [
    ...restApiBreadcrumbs(params),
    { text: 'Resources', href: apigatewayPaths.restResources(apiId(params)) },
  ];
}

function resourceId(params: RouteParams): string {
  return params.resourceId ?? '';
}

export const apigatewayService: ServiceDefinition = {
  id: 'apigateway',
  name: 'API Gateway',
  fullName: 'API Gateway',
  documentTitleName: 'API Gateway',
  description: 'Build, deploy, and manage APIs',
  category: 'Networking & Content Delivery',
  icon: SERVICE_ICONS.apigateway,
  basePath: APIGATEWAY_BASE_PATH,
  homePath: apigatewayPaths.apis,
  navItems: [{ type: 'link', text: APIS_TITLE, href: apigatewayPaths.apis }],
  routes: [
    {
      path: apigatewayPaths.apis,
      component: ApiListPage,
      pageTitle: () => APIS_TITLE,
      breadcrumbs: () => [APIS_BREADCRUMB],
    },
    {
      path: apigatewayPaths.createApi,
      component: ChooseApiTypePage,
      pageTitle: () => `Create API | ${APIS_TITLE}`,
      breadcrumbs: () => [APIS_BREADCRUMB, CREATE_API_BREADCRUMB],
      closesNavigation: true,
    },
    {
      path: apigatewayPaths.createHttpApi,
      component: CreateHttpApiPage,
      pageTitle: () => `Create HTTP API | ${APIS_TITLE}`,
      breadcrumbs: () => [
        APIS_BREADCRUMB,
        CREATE_API_BREADCRUMB,
        { text: 'Create HTTP API', href: apigatewayPaths.createHttpApi },
      ],
      closesNavigation: true,
    },
    {
      path: apigatewayPaths.createRestApi,
      component: CreateRestApiPage,
      pageTitle: () => `Create REST API | ${APIS_TITLE}`,
      breadcrumbs: () => [
        APIS_BREADCRUMB,
        CREATE_API_BREADCRUMB,
        { text: 'Create REST API', href: apigatewayPaths.createRestApi },
      ],
      closesNavigation: true,
    },
    {
      path: apigatewayPaths.httpApiPattern,
      component: HttpApiDetailPage,
      pageTitle: (params) => `${apiId(params)} | ${APIS_TITLE}`,
      breadcrumbs: (params) =>
        httpSectionBreadcrumbs(params, 'API details', apigatewayPaths.httpApi),
      ...HTTP_API_CHROME,
    },
    {
      path: apigatewayPaths.httpRoutesPattern,
      component: HttpRoutesPage,
      pageTitle: (params) => `Routes | ${apiId(params)}`,
      breadcrumbs: (params) => httpSectionBreadcrumbs(params, 'Routes', apigatewayPaths.httpRoutes),
      ...HTTP_API_CHROME,
    },
    {
      path: apigatewayPaths.httpCreateRoutePattern,
      component: CreateRoutePage,
      pageTitle: (params) => `Create route | ${apiId(params)}`,
      breadcrumbs: (params) => [
        ...httpSectionBreadcrumbs(params, 'Routes', apigatewayPaths.httpRoutes),
        { text: 'Create', href: apigatewayPaths.httpCreateRoute(apiId(params)) },
      ],
      closesNavigation: true,
      ...HTTP_API_CHROME,
    },
    {
      path: apigatewayPaths.httpEditRoutePattern,
      component: EditRoutePage,
      pageTitle: (params) => `Edit route | ${apiId(params)}`,
      breadcrumbs: (params) => [
        ...httpSectionBreadcrumbs(params, 'Routes', apigatewayPaths.httpRoutes),
        {
          text: 'Edit',
          href: apigatewayPaths.httpEditRoute(apiId(params), params.routeId ?? ''),
        },
      ],
      closesNavigation: true,
      ...HTTP_API_CHROME,
    },
    {
      path: apigatewayPaths.httpIntegrationsPattern,
      component: HttpIntegrationsPage,
      pageTitle: (params) => `Integrations | ${apiId(params)}`,
      breadcrumbs: (params) =>
        httpSectionBreadcrumbs(params, 'Integrations', apigatewayPaths.httpIntegrations),
      ...HTTP_API_CHROME,
    },
    {
      path: apigatewayPaths.httpCreateIntegrationPattern,
      component: CreateIntegrationPage,
      pageTitle: (params) => `Create integration | ${apiId(params)}`,
      breadcrumbs: (params) => [
        ...httpSectionBreadcrumbs(params, 'Integrations', apigatewayPaths.httpIntegrations),
        { text: 'Create', href: apigatewayPaths.httpCreateIntegration(apiId(params)) },
      ],
      closesNavigation: true,
      ...HTTP_API_CHROME,
    },
    {
      path: apigatewayPaths.httpStagesPattern,
      component: HttpStagesPage,
      pageTitle: (params) => `Stages | ${apiId(params)}`,
      breadcrumbs: (params) => httpSectionBreadcrumbs(params, 'Stages', apigatewayPaths.httpStages),
      ...HTTP_API_CHROME,
    },
    {
      path: apigatewayPaths.httpCreateStagePattern,
      component: CreateStagePage,
      pageTitle: (params) => `Create stage | ${apiId(params)}`,
      breadcrumbs: (params) => [
        ...httpSectionBreadcrumbs(params, 'Stages', apigatewayPaths.httpStages),
        { text: 'Create', href: apigatewayPaths.httpCreateStage(apiId(params)) },
      ],
      closesNavigation: true,
      ...HTTP_API_CHROME,
    },
    {
      path: apigatewayPaths.httpCorsPattern,
      component: HttpCorsPage,
      pageTitle: (params) => `CORS | ${apiId(params)}`,
      breadcrumbs: (params) => httpSectionBreadcrumbs(params, 'CORS', apigatewayPaths.httpCors),
      ...HTTP_API_CHROME,
    },
    {
      path: apigatewayPaths.httpConfigureCorsPattern,
      component: ConfigureCorsPage,
      pageTitle: (params) => `Configure CORS | ${apiId(params)}`,
      breadcrumbs: (params) => [
        ...httpSectionBreadcrumbs(params, 'CORS', apigatewayPaths.httpCors),
        { text: 'Configure', href: apigatewayPaths.httpConfigureCors(apiId(params)) },
      ],
      closesNavigation: true,
      ...HTTP_API_CHROME,
    },
    {
      path: apigatewayPaths.httpReimportPattern,
      component: ReimportApiPage,
      pageTitle: (params) => `Reimport API | ${apiId(params)}`,
      // Verbatim from the console, which files Reimport under Create API
      breadcrumbs: (params) => [
        APIS_BREADCRUMB,
        CREATE_API_BREADCRUMB,
        { text: 'Reimport API', href: apigatewayPaths.httpReimport(apiId(params)) },
      ],
      sideNavigation: HttpApiNavigation,
    },
    {
      path: apigatewayPaths.httpMetricsPattern,
      component: HttpMetricsPage,
      pageTitle: (params) => `Metrics | ${apiId(params)}`,
      breadcrumbs: (params) =>
        httpSectionBreadcrumbs(params, 'Metrics', apigatewayPaths.httpMetrics),
      ...HTTP_API_CHROME,
    },
    {
      path: apigatewayPaths.httpThrottlingPattern,
      component: HttpThrottlingPage,
      pageTitle: (params) => `Throttling | ${apiId(params)}`,
      breadcrumbs: (params) =>
        httpSectionBreadcrumbs(params, 'Throttling', apigatewayPaths.httpThrottling),
      ...HTTP_API_CHROME,
    },
    {
      path: apigatewayPaths.restApiPattern,
      component: RestApiRedirect,
      pageTitle: (params) => `Resources | ${apiId(params)}`,
      breadcrumbs: restResourcesBreadcrumbs,
      ...REST_API_CHROME,
    },
    {
      path: apigatewayPaths.restResourcesPattern,
      component: RestResourcesPage,
      pageTitle: (params) => `Resources | ${apiId(params)}`,
      breadcrumbs: restResourcesBreadcrumbs,
      ...REST_API_CHROME,
    },
    {
      path: apigatewayPaths.restResourcePattern,
      component: RestResourcesPage,
      pageTitle: (params) => `Resources | ${apiId(params)}`,
      breadcrumbs: restResourcesBreadcrumbs,
      ...REST_API_CHROME,
    },
    {
      path: apigatewayPaths.restCreateResourcePattern,
      component: CreateResourcePage,
      pageTitle: (params) => `Create resource | ${apiId(params)}`,
      breadcrumbs: (params) => [
        ...restResourcesBreadcrumbs(params),
        {
          text: 'Create resource',
          href: apigatewayPaths.restCreateResource(apiId(params), resourceId(params)),
        },
      ],
      closesNavigation: true,
      ...REST_API_CHROME,
    },
    {
      path: apigatewayPaths.restCreateMethodPattern,
      component: CreateMethodPage,
      pageTitle: (params) => `Create method | ${apiId(params)}`,
      breadcrumbs: (params) => [
        ...restResourcesBreadcrumbs(params),
        {
          text: 'Create method',
          href: apigatewayPaths.restCreateMethod(apiId(params), resourceId(params)),
        },
      ],
      closesNavigation: true,
      ...REST_API_CHROME,
    },
    {
      path: apigatewayPaths.restMethodPattern,
      component: MethodDetailPage,
      pageTitle: (params) => `${params.httpMethod ?? ''} | Resources | ${apiId(params)}`,
      breadcrumbs: (params) => [
        ...restResourcesBreadcrumbs(params),
        {
          text: params.httpMethod ?? '',
          href: apigatewayPaths.restMethod(
            apiId(params),
            resourceId(params),
            params.httpMethod ?? '',
          ),
        },
      ],
      ...REST_API_CHROME,
    },
    {
      path: apigatewayPaths.restStagesPattern,
      component: RestStagesPage,
      pageTitle: (params) => `Stages | ${apiId(params)}`,
      breadcrumbs: (params) => [
        ...restApiBreadcrumbs(params),
        { text: 'Stages', href: apigatewayPaths.restStages(apiId(params)) },
      ],
      ...REST_API_CHROME,
    },
    {
      path: apigatewayPaths.restSettingsPattern,
      component: RestApiSettingsPage,
      pageTitle: (params) => `API settings | ${apiId(params)}`,
      breadcrumbs: (params) => [
        ...restApiBreadcrumbs(params),
        { text: 'API settings', href: apigatewayPaths.restSettings(apiId(params)) },
      ],
      ...REST_API_CHROME,
    },
  ],
};
