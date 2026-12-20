import { Hono } from 'hono';
import type { AccountService } from './account/account-service.js';
import { createAccountRoutes } from './account/routes.js';
import type { ApigatewayService } from './apis/apis-service.js';
import type { ApiSettingsService } from './api-settings/api-settings-service.js';
import { createApiSettingsRoutes } from './api-settings/routes.js';
import { createHttpApiRoutes } from './http-apis/routes.js';
import type { HttpAuthorizersService } from './http-authorizers/http-authorizers-service.js';
import {
  createHttpAuthorizerRoutes,
  createRouteAuthorizationRoutes,
  HTTP_AUTHORIZERS_BASE_PATH,
  HTTP_ROUTE_AUTHORIZATION_PATH,
} from './http-authorizers/routes.js';
import type { HttpLoggingService } from './http-logging/http-logging-service.js';
import type { HttpMetricsService } from './http-metrics/http-metrics-service.js';
import { createHttpMetricsRoutes, HTTP_STAGE_METRICS_PATH } from './http-metrics/routes.js';
import { createHttpLoggingRoutes, HTTP_ACCESS_LOG_PATH } from './http-logging/routes.js';
import type { HttpApiService } from './http-apis/http-api-service.js';
import { createRestApiRoutes } from './rest-apis/routes.js';
import type { RestApiService } from './rest-apis/rest-api-service.js';
import type { RestAuthorizersService } from './rest-authorizers/rest-authorizers-service.js';
import {
  createRestAuthorizerRoutes,
  REST_AUTHORIZERS_BASE_PATH,
} from './rest-authorizers/routes.js';
import type { RestCorsService } from './rest-cors/rest-cors-service.js';
import { createRestCorsRoutes, REST_CORS_PATH } from './rest-cors/routes.js';
import type { RestMethodsService } from './rest-methods/rest-methods-service.js';
import { createRestMethodRoutes, REST_METHOD_BASE_PATH } from './rest-methods/routes.js';
import type { RestModelsService } from './rest-models/rest-models-service.js';
import { createRestModelRoutes, REST_MODELS_BASE_PATH } from './rest-models/routes.js';
import type { RestStagesService } from './rest-stages/rest-stages-service.js';
import {
  createRestDeploymentRoutes,
  createRestStageRoutes,
  REST_DEPLOYMENTS_BASE_PATH,
  REST_STAGES_BASE_PATH,
} from './rest-stages/routes.js';
import { createVpcLinkRoutes } from './vpc-links/routes.js';
import type { ApiKeysService } from './api-keys/api-keys-service.js';
import { createApiKeyRoutes } from './api-keys/routes.js';
import type { ClientCertificatesService } from './client-certificates/client-certificates-service.js';
import { createClientCertificateRoutes } from './client-certificates/routes.js';
import type { ApiImportService } from './api-import/api-import-service.js';
import { createWebSocketApiRoutes } from './websocket-apis/routes.js';
import type { AgentCoreTargetsService } from './agentcore-targets/agentcore-targets-service.js';
import { createAgentCoreTargetRoutes } from './agentcore-targets/routes.js';
import type { WebSocketApiService } from './websocket-apis/websocket-api-service.js';
import type { WebSocketAuthorizersService } from './websocket-apis/websocket-authorizers-service.js';
import type { WebSocketModelsService } from './websocket-apis/websocket-models-service.js';
import type { WebSocketStageSettingsService } from './websocket-apis/websocket-stage-settings-service.js';
import { createApiImportRoutes } from './api-import/routes.js';
import { createAccessAssociationRoutes } from './domain-names/access-associations-routes.js';
import type { AccessAssociationsService } from './domain-names/access-associations-service.js';
import type { ApiMappingsService } from './domain-names/api-mappings-service.js';
import type { DomainNamesService } from './domain-names/domain-names-service.js';
import { createDomainNameRoutes } from './domain-names/routes.js';
import { createKeyUsagePlanRoutes, createUsagePlanRoutes } from './usage-plans/routes.js';
import type { UsagePlansService } from './usage-plans/usage-plans-service.js';
import type { VpcLinksService } from './vpc-links/vpc-links-service.js';

export interface ApigatewayServices {
  account: AccountService;
  apis: ApigatewayService;
  httpApis: HttpApiService;
  apiSettings: ApiSettingsService;
  httpAuthorizers: HttpAuthorizersService;
  httpLogging: HttpLoggingService;
  httpMetrics: HttpMetricsService;
  restApis: RestApiService;
  restMethods: RestMethodsService;
  restAuthorizers: RestAuthorizersService;
  restModels: RestModelsService;
  restCors: RestCorsService;
  restStages: RestStagesService;
  vpcLinks: VpcLinksService;
  apiKeys: ApiKeysService;
  usagePlans: UsagePlansService;
  clientCertificates: ClientCertificatesService;
  domainNames: DomainNamesService;
  apiMappings: ApiMappingsService;
  accessAssociations: AccessAssociationsService;
  apiImport: ApiImportService;
  webSocketApis: WebSocketApiService;
  webSocketAuthorizers: WebSocketAuthorizersService;
  webSocketModels: WebSocketModelsService;
  webSocketStageSettings: WebSocketStageSettingsService;
  agentCoreTargets: AgentCoreTargetsService;
}

export function createApigatewayRoutes(services: ApigatewayServices) {
  return new Hono()
    .get('/apis', async (context) => context.json({ apis: await services.apis.listApis() }))
    .route('/', createAccountRoutes(services.account))
    .route('/', createApiSettingsRoutes(services.apiSettings))
    .route(HTTP_AUTHORIZERS_BASE_PATH, createHttpAuthorizerRoutes(services.httpAuthorizers))
    .route(HTTP_ROUTE_AUTHORIZATION_PATH, createRouteAuthorizationRoutes(services.httpAuthorizers))
    .route(HTTP_ACCESS_LOG_PATH, createHttpLoggingRoutes(services.httpLogging))
    .route(HTTP_STAGE_METRICS_PATH, createHttpMetricsRoutes(services.httpMetrics))
    .route('/http-apis', createHttpApiRoutes(services.httpApis))
    .route('/vpc-links', createVpcLinkRoutes(services.vpcLinks))
    .route('/api-keys/:keyId/usage-plans', createKeyUsagePlanRoutes(services.usagePlans))
    .route('/api-keys', createApiKeyRoutes(services.apiKeys))
    .route('/usage-plans', createUsagePlanRoutes(services.usagePlans))
    .route('/client-certificates', createClientCertificateRoutes(services.clientCertificates))
    .route('/imports', createApiImportRoutes(services.apiImport))
    .route(
      '/websocket-apis',
      createWebSocketApiRoutes({
        apis: services.webSocketApis,
        authorizers: services.webSocketAuthorizers,
        models: services.webSocketModels,
        stageSettings: services.webSocketStageSettings,
      }),
    )
    .route('/agentcore-targets', createAgentCoreTargetRoutes(services.agentCoreTargets))
    .route('/domain-names', createDomainNameRoutes(services.domainNames, services.apiMappings))
    .route(
      '/domain-name-access-associations',
      createAccessAssociationRoutes(services.accessAssociations),
    )
    .route(REST_METHOD_BASE_PATH, createRestMethodRoutes(services.restMethods))
    .route(REST_AUTHORIZERS_BASE_PATH, createRestAuthorizerRoutes(services.restAuthorizers))
    .route(REST_MODELS_BASE_PATH, createRestModelRoutes(services.restModels))
    .route(REST_CORS_PATH, createRestCorsRoutes(services.restCors))
    .route(REST_STAGES_BASE_PATH, createRestStageRoutes(services.restStages))
    .route(REST_DEPLOYMENTS_BASE_PATH, createRestDeploymentRoutes(services.restStages))
    .route('/rest-apis', createRestApiRoutes(services.restApis));
}
