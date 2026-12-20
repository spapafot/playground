export const APIGATEWAY_BASE_PATH = '/apigateway';

const APIS_PATH = `${APIGATEWAY_BASE_PATH}/apis`;
const HTTP_APIS_PATH = `${APIGATEWAY_BASE_PATH}/apis/http`;
const REST_APIS_PATH = `${APIGATEWAY_BASE_PATH}/apis/rest`;
const WEBSOCKET_APIS_PATH = `${APIGATEWAY_BASE_PATH}/apis/websocket`;
const LAMBDA_FUNCTIONS_PATH = '/lambda/functions';
const REST_METHOD_PATTERN = `${REST_APIS_PATH}/:apiId/resources/:resourceId/methods/:httpMethod`;

function httpApiPath(apiId: string): string {
  return `${HTTP_APIS_PATH}/${encodeURIComponent(apiId)}`;
}

function webSocketApiPath(apiId: string): string {
  return `${WEBSOCKET_APIS_PATH}/${encodeURIComponent(apiId)}`;
}

function restApiPath(apiId: string): string {
  return `${REST_APIS_PATH}/${encodeURIComponent(apiId)}`;
}

function restMethodPath(apiId: string, resourceId: string, httpMethod: string): string {
  return `${restResourcePath(apiId, resourceId)}/methods/${encodeURIComponent(httpMethod)}`;
}

function restResourcePath(apiId: string, resourceId: string): string {
  return `${restApiPath(apiId)}/resources/${encodeURIComponent(resourceId)}`;
}

// HTTP and REST APIs live under separate segments because their pages differ; the console
// tells them apart by loading the API first. Inside an API the per-API side navigation
// (ApiNavigation.tsx) highlights the section link with the longest matching path.
export const apigatewayPaths = {
  apis: APIS_PATH,
  // Static segments: register these before the :apiId patterns.
  createApi: `${APIS_PATH}/create`,
  createHttpApi: `${APIS_PATH}/create/http`,
  createRestApi: `${APIS_PATH}/create/rest`,
  importHttpApi: `${APIS_PATH}/create/http/import`,
  createWebSocketApi: `${APIS_PATH}/create/websocket`,
  webSocketApiPattern: `${WEBSOCKET_APIS_PATH}/:apiId`,
  webSocketRoutesPattern: `${WEBSOCKET_APIS_PATH}/:apiId/routes`,
  webSocketAuthorizersPattern: `${WEBSOCKET_APIS_PATH}/:apiId/authorizers`,
  webSocketModelsPattern: `${WEBSOCKET_APIS_PATH}/:apiId/models`,
  webSocketStagesPattern: `${WEBSOCKET_APIS_PATH}/:apiId/stages`,
  webSocketMetricsPattern: `${WEBSOCKET_APIS_PATH}/:apiId/metrics`,
  webSocketSettingsPattern: `${WEBSOCKET_APIS_PATH}/:apiId/settings`,
  /** Redirects to Routes; the API nav link points here so no two links share an href. */
  webSocketApi: webSocketApiPath,
  webSocketRoutes: (apiId: string) => `${webSocketApiPath(apiId)}/routes`,
  webSocketAuthorizers: (apiId: string) => `${webSocketApiPath(apiId)}/authorizers`,
  webSocketModels: (apiId: string) => `${webSocketApiPath(apiId)}/models`,
  webSocketStages: (apiId: string) => `${webSocketApiPath(apiId)}/stages`,
  webSocketMetrics: (apiId: string) => `${webSocketApiPath(apiId)}/metrics`,
  webSocketSettings: (apiId: string) => `${webSocketApiPath(apiId)}/settings`,
  httpApiPattern: `${HTTP_APIS_PATH}/:apiId`,
  httpRoutesPattern: `${HTTP_APIS_PATH}/:apiId/routes`,
  httpCreateRoutePattern: `${HTTP_APIS_PATH}/:apiId/routes/create`,
  httpEditRoutePattern: `${HTTP_APIS_PATH}/:apiId/routes/:routeId/edit`,
  httpIntegrationsPattern: `${HTTP_APIS_PATH}/:apiId/integrations`,
  httpCreateIntegrationPattern: `${HTTP_APIS_PATH}/:apiId/integrations/create`,
  httpStagesPattern: `${HTTP_APIS_PATH}/:apiId/stages`,
  httpCreateStagePattern: `${HTTP_APIS_PATH}/:apiId/stages/create`,
  httpCorsPattern: `${HTTP_APIS_PATH}/:apiId/cors`,
  httpConfigureCorsPattern: `${HTTP_APIS_PATH}/:apiId/cors/configure`,
  httpReimportPattern: `${HTTP_APIS_PATH}/:apiId/reimport`,
  httpMetricsPattern: `${HTTP_APIS_PATH}/:apiId/metrics`,
  httpThrottlingPattern: `${HTTP_APIS_PATH}/:apiId/throttling`,
  httpAuthorizationPattern: `${HTTP_APIS_PATH}/:apiId/authorization`,
  httpCreateAuthorizerPattern: `${HTTP_APIS_PATH}/:apiId/authorization/create`,
  httpEditAuthorizerPattern: `${HTTP_APIS_PATH}/:apiId/authorization/:authorizerId/edit`,
  httpLoggingPattern: `${HTTP_APIS_PATH}/:apiId/logging`,
  httpEditApiPattern: `${HTTP_APIS_PATH}/:apiId/edit`,
  httpExportPattern: `${HTTP_APIS_PATH}/:apiId/export`,
  restEditSettingsPattern: `${REST_APIS_PATH}/:apiId/settings/edit`,
  restApiPattern: `${REST_APIS_PATH}/:apiId`,
  restResourcesPattern: `${REST_APIS_PATH}/:apiId/resources`,
  restResourcePattern: `${REST_APIS_PATH}/:apiId/resources/:resourceId`,
  restCreateResourcePattern: `${REST_APIS_PATH}/:apiId/resources/:resourceId/create-resource`,
  restCreateMethodPattern: `${REST_APIS_PATH}/:apiId/resources/:resourceId/create-method`,
  restMethodPattern: `${REST_METHOD_PATTERN}`,
  restEditMethodRequestPattern: `${REST_METHOD_PATTERN}/edit-method-request`,
  restEditIntegrationRequestPattern: `${REST_METHOD_PATTERN}/edit-integration-request`,
  restCreateIntegrationResponsePattern: `${REST_METHOD_PATTERN}/integration-responses/create`,
  restEditIntegrationResponsePattern: `${REST_METHOD_PATTERN}/integration-responses/:statusCode/edit`,
  restCreateMethodResponsePattern: `${REST_METHOD_PATTERN}/method-responses/create`,
  restEditMethodResponsePattern: `${REST_METHOD_PATTERN}/method-responses/:statusCode/edit`,
  restEnableCorsPattern: `${REST_APIS_PATH}/:apiId/resources/:resourceId/enable-cors`,
  restAuthorizersPattern: `${REST_APIS_PATH}/:apiId/authorizers`,
  restCreateAuthorizerPattern: `${REST_APIS_PATH}/:apiId/authorizers/create`,
  restEditAuthorizerPattern: `${REST_APIS_PATH}/:apiId/authorizers/:authorizerId/edit`,
  restModelsPattern: `${REST_APIS_PATH}/:apiId/models`,
  restCreateModelPattern: `${REST_APIS_PATH}/:apiId/models/create`,
  restEditModelPattern: `${REST_APIS_PATH}/:apiId/models/:modelName/edit`,
  vpcLinks: `${APIGATEWAY_BASE_PATH}/vpc-links`,
  createVpcLink: `${APIGATEWAY_BASE_PATH}/vpc-links/create`,
  restStagesPattern: `${REST_APIS_PATH}/:apiId/stages`,
  restCreateStagePattern: `${REST_APIS_PATH}/:apiId/stages/create`,
  restEditStagePattern: `${REST_APIS_PATH}/:apiId/stages/:stageName/edit`,
  restStageVariablesPattern: `${REST_APIS_PATH}/:apiId/stages/:stageName/variables`,
  restStageCanaryPattern: `${REST_APIS_PATH}/:apiId/stages/:stageName/canary`,
  apiKeys: `${APIGATEWAY_BASE_PATH}/api-keys`,
  createApiKey: `${APIGATEWAY_BASE_PATH}/api-keys/create`,
  importApiKeys: `${APIGATEWAY_BASE_PATH}/api-keys/import`,
  apiKeyPattern: `${APIGATEWAY_BASE_PATH}/api-keys/:keyId`,
  apiKey: (keyId: string) => `${APIGATEWAY_BASE_PATH}/api-keys/${encodeURIComponent(keyId)}`,
  usagePlans: `${APIGATEWAY_BASE_PATH}/usage-plans`,
  createUsagePlan: `${APIGATEWAY_BASE_PATH}/usage-plans/create`,
  usagePlanPattern: `${APIGATEWAY_BASE_PATH}/usage-plans/:usagePlanId`,
  editUsagePlanPattern: `${APIGATEWAY_BASE_PATH}/usage-plans/:usagePlanId/edit`,
  usagePlan: (usagePlanId: string) =>
    `${APIGATEWAY_BASE_PATH}/usage-plans/${encodeURIComponent(usagePlanId)}`,
  editUsagePlan: (usagePlanId: string) =>
    `${APIGATEWAY_BASE_PATH}/usage-plans/${encodeURIComponent(usagePlanId)}/edit`,
  domainNames: `${APIGATEWAY_BASE_PATH}/domain-names`,
  createDomainName: `${APIGATEWAY_BASE_PATH}/domain-names/create`,
  domainNamePattern: `${APIGATEWAY_BASE_PATH}/domain-names/:kind/:domainKey`,
  domainName: (kind: 'http' | 'rest', domainKey: string) =>
    `${APIGATEWAY_BASE_PATH}/domain-names/${kind}/${encodeURIComponent(domainKey)}`,
  accessAssociations: `${APIGATEWAY_BASE_PATH}/domain-name-access-associations`,
  agentCoreTargets: `${APIGATEWAY_BASE_PATH}/agentcore-targets`,
  createAgentCoreTarget: `${APIGATEWAY_BASE_PATH}/agentcore-targets/create`,
  clientCertificates: `${APIGATEWAY_BASE_PATH}/client-certificates`,
  clientCertificatePattern: `${APIGATEWAY_BASE_PATH}/client-certificates/:certificateId`,
  clientCertificate: (certificateId: string) =>
    `${APIGATEWAY_BASE_PATH}/client-certificates/${encodeURIComponent(certificateId)}`,
  settings: `${APIGATEWAY_BASE_PATH}/settings`,
  editSettings: `${APIGATEWAY_BASE_PATH}/settings/edit`,
  restSettingsPattern: `${REST_APIS_PATH}/:apiId/settings`,
  httpApi: httpApiPath,
  httpRoutes: (apiId: string) => `${httpApiPath(apiId)}/routes`,
  httpCreateRoute: (apiId: string) => `${httpApiPath(apiId)}/routes/create`,
  httpEditRoute: (apiId: string, routeId: string) =>
    `${httpApiPath(apiId)}/routes/${encodeURIComponent(routeId)}/edit`,
  httpIntegrations: (apiId: string) => `${httpApiPath(apiId)}/integrations`,
  httpCreateIntegration: (apiId: string) => `${httpApiPath(apiId)}/integrations/create`,
  httpStages: (apiId: string) => `${httpApiPath(apiId)}/stages`,
  httpCreateStage: (apiId: string) => `${httpApiPath(apiId)}/stages/create`,
  httpCors: (apiId: string) => `${httpApiPath(apiId)}/cors`,
  httpConfigureCors: (apiId: string) => `${httpApiPath(apiId)}/cors/configure`,
  httpReimport: (apiId: string) => `${httpApiPath(apiId)}/reimport`,
  httpMetrics: (apiId: string) => `${httpApiPath(apiId)}/metrics`,
  httpThrottling: (apiId: string) => `${httpApiPath(apiId)}/throttling`,
  /** The tab is "attach" (the default) or "manage". */
  httpAuthorization: (apiId: string, tab?: 'manage') =>
    `${httpApiPath(apiId)}/authorization${tab ? `?tab=${tab}` : ''}`,
  httpCreateAuthorizer: (apiId: string) => `${httpApiPath(apiId)}/authorization/create`,
  httpEditAuthorizer: (apiId: string, authorizerId: string) =>
    `${httpApiPath(apiId)}/authorization/${encodeURIComponent(authorizerId)}/edit`,
  httpLogging: (apiId: string) => `${httpApiPath(apiId)}/logging`,
  httpEditApi: (apiId: string) => `${httpApiPath(apiId)}/edit`,
  httpExport: (apiId: string) => `${httpApiPath(apiId)}/export`,
  restEditSettings: (apiId: string) => `${restApiPath(apiId)}/settings/edit`,
  /** Redirects to Resources; the REST API nav link points here so no two links share an href. */
  restApi: restApiPath,
  restResources: (apiId: string) => `${restApiPath(apiId)}/resources`,
  restResource: restResourcePath,
  restCreateResource: (apiId: string, resourceId: string) =>
    `${restResourcePath(apiId, resourceId)}/create-resource`,
  restCreateMethod: (apiId: string, resourceId: string) =>
    `${restResourcePath(apiId, resourceId)}/create-method`,
  restMethod: restMethodPath,
  restEditMethodRequest: (apiId: string, resourceId: string, httpMethod: string) =>
    `${restMethodPath(apiId, resourceId, httpMethod)}/edit-method-request`,
  restEditIntegrationRequest: (apiId: string, resourceId: string, httpMethod: string) =>
    `${restMethodPath(apiId, resourceId, httpMethod)}/edit-integration-request`,
  restCreateIntegrationResponse: (apiId: string, resourceId: string, httpMethod: string) =>
    `${restMethodPath(apiId, resourceId, httpMethod)}/integration-responses/create`,
  restEditIntegrationResponse: (
    apiId: string,
    resourceId: string,
    httpMethod: string,
    statusCode: string,
  ) =>
    `${restMethodPath(apiId, resourceId, httpMethod)}/integration-responses/${encodeURIComponent(statusCode)}/edit`,
  restCreateMethodResponse: (apiId: string, resourceId: string, httpMethod: string) =>
    `${restMethodPath(apiId, resourceId, httpMethod)}/method-responses/create`,
  restEditMethodResponse: (
    apiId: string,
    resourceId: string,
    httpMethod: string,
    statusCode: string,
  ) =>
    `${restMethodPath(apiId, resourceId, httpMethod)}/method-responses/${encodeURIComponent(statusCode)}/edit`,
  restEnableCors: (apiId: string, resourceId: string) =>
    `${restResourcePath(apiId, resourceId)}/enable-cors`,
  restAuthorizers: (apiId: string) => `${restApiPath(apiId)}/authorizers`,
  restCreateAuthorizer: (apiId: string) => `${restApiPath(apiId)}/authorizers/create`,
  restEditAuthorizer: (apiId: string, authorizerId: string) =>
    `${restApiPath(apiId)}/authorizers/${encodeURIComponent(authorizerId)}/edit`,
  restModels: (apiId: string) => `${restApiPath(apiId)}/models`,
  restCreateModel: (apiId: string) => `${restApiPath(apiId)}/models/create`,
  restEditModel: (apiId: string, modelName: string) =>
    `${restApiPath(apiId)}/models/${encodeURIComponent(modelName)}/edit`,
  restStages: (apiId: string) => `${restApiPath(apiId)}/stages`,
  /** The Stages page with the stage open, on one of its tabs when given. */
  restStage: (apiId: string, stageName: string, tab?: string) =>
    `${restApiPath(apiId)}/stages?${new URLSearchParams({ stage: stageName, ...(tab ? { tab } : {}) }).toString()}`,
  restCreateStage: (apiId: string) => `${restApiPath(apiId)}/stages/create`,
  restEditStage: (apiId: string, stageName: string) =>
    `${restApiPath(apiId)}/stages/${encodeURIComponent(stageName)}/edit`,
  restStageVariables: (apiId: string, stageName: string) =>
    `${restApiPath(apiId)}/stages/${encodeURIComponent(stageName)}/variables`,
  restStageCanary: (apiId: string, stageName: string) =>
    `${restApiPath(apiId)}/stages/${encodeURIComponent(stageName)}/canary`,
  restSettings: (apiId: string) => `${restApiPath(apiId)}/settings`,
  /** The CloudWatch page of a log group, owned by the CloudWatch service. */
  logGroup: (logGroupName: string) => `/cloudwatch/log-groups/${encodeURIComponent(logGroupName)}`,
  /** The Lambda console page of a function, owned by the Lambda service. */
  lambdaFunction: (functionName: string) =>
    `${LAMBDA_FUNCTIONS_PATH}/${encodeURIComponent(functionName)}`,
};
