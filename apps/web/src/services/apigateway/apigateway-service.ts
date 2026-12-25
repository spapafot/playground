import { lazy } from 'react';

import { SERVICE_ICONS } from '../../components/service-icons';
import type { ServiceDefinition } from '../types';
import { HttpApiNavigation } from './ApiNavigation';
import { APIGATEWAY_BASE_PATH, apigatewayPaths } from './apigateway-paths';
import { ACCOUNT_ROUTES, SETTINGS_TITLE } from './account/account-routes';
import { API_KEY_ROUTES, API_KEYS_TITLE } from './api-keys/api-keys-routes';
import { API_SETTINGS_ROUTES } from './api-settings/api-settings-routes';
import {
  CLIENT_CERTIFICATE_ROUTES,
  CLIENT_CERTIFICATES_TITLE,
} from './client-certificates/client-certificates-routes';
import { HTTP_AUTHORIZATION_ROUTES } from './http-authorizers/http-authorizers-routes';
import { HTTP_LOGGING_ROUTES } from './http-logging/http-logging-routes';
import { REST_AUTHORIZER_ROUTES } from './rest-authorizers/rest-authorizers-routes';
import { REST_CORS_ROUTES } from './rest-cors/rest-cors-routes';
import { REST_METHOD_ROUTES } from './rest-method/rest-method-routes';
import { REST_MODEL_ROUTES } from './rest-models/rest-models-routes';
import { REST_STAGE_ROUTES } from './rest-stages/rest-stages-routes';
import { USAGE_PLAN_ROUTES, USAGE_PLANS_TITLE } from './usage-plans/usage-plans-routes';
import {
  ACCESS_ASSOCIATION_ROUTES,
  ACCESS_ASSOCIATIONS_TITLE,
} from './access-associations/access-associations-routes';
import { DOMAIN_NAME_ROUTES, DOMAIN_NAMES_TITLE } from './domain-names/domain-names-routes';
import {
  AGENTCORE_TARGET_ROUTES,
  AGENTCORE_TARGETS_TITLE,
} from './agentcore-targets/agentcore-targets-routes';
import {
  CREATE_WEBSOCKET_API_ROUTES,
  WEBSOCKET_API_ROUTES,
} from './websocket-api/websocket-routes';
import { VPC_LINK_ROUTES, VPC_LINKS_TITLE } from './vpc-links/vpc-links-routes';
import {
  apiId,
  APIS_BREADCRUMB,
  APIS_TITLE,
  CREATE_API_BREADCRUMB,
  HTTP_API_CHROME,
  httpSectionBreadcrumbs,
  REST_API_CHROME,
  restApiBreadcrumbs,
  restResourcesBreadcrumbs,
  resourceId,
} from './apigateway-route-chrome';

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
const ImportHttpApiPage = lazy(async () => ({
  default: (await import('./api-import/ImportHttpApiPage')).ImportHttpApiPage,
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
  navItems: [
    { type: 'link', text: APIS_TITLE, href: apigatewayPaths.apis },
    { type: 'link', text: DOMAIN_NAMES_TITLE, href: apigatewayPaths.domainNames },
    { type: 'link', text: ACCESS_ASSOCIATIONS_TITLE, href: apigatewayPaths.accessAssociations },
    { type: 'link', text: VPC_LINKS_TITLE, href: apigatewayPaths.vpcLinks },
    { type: 'link', text: AGENTCORE_TARGETS_TITLE, href: apigatewayPaths.agentCoreTargets },
    { type: 'divider' },
    { type: 'link', text: USAGE_PLANS_TITLE, href: apigatewayPaths.usagePlans },
    { type: 'link', text: API_KEYS_TITLE, href: apigatewayPaths.apiKeys },
    { type: 'link', text: CLIENT_CERTIFICATES_TITLE, href: apigatewayPaths.clientCertificates },
    { type: 'link', text: SETTINGS_TITLE, href: apigatewayPaths.settings },
  ],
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
      path: apigatewayPaths.importHttpApi,
      component: ImportHttpApiPage,
      pageTitle: () => `Import HTTP API | ${APIS_TITLE}`,
      breadcrumbs: () => [
        APIS_BREADCRUMB,
        CREATE_API_BREADCRUMB,
        { text: 'Import HTTP API', href: apigatewayPaths.importHttpApi },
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
    ...CREATE_WEBSOCKET_API_ROUTES,
    ...WEBSOCKET_API_ROUTES,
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
      innerParams: ['resourceId'],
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
    ...REST_METHOD_ROUTES,
    ...REST_CORS_ROUTES,
    ...REST_AUTHORIZER_ROUTES,
    ...REST_MODEL_ROUTES,
    ...DOMAIN_NAME_ROUTES,
    ...AGENTCORE_TARGET_ROUTES,
    ...ACCESS_ASSOCIATION_ROUTES,
    ...VPC_LINK_ROUTES,
    ...API_KEY_ROUTES,
    ...USAGE_PLAN_ROUTES,
    ...CLIENT_CERTIFICATE_ROUTES,
    ...ACCOUNT_ROUTES,
    ...REST_STAGE_ROUTES,
    ...HTTP_AUTHORIZATION_ROUTES,
    ...HTTP_LOGGING_ROUTES,
    ...API_SETTINGS_ROUTES,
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
