export const APIGATEWAY_BASE_PATH = '/apigateway';

const APIS_PATH = `${APIGATEWAY_BASE_PATH}/apis`;
const HTTP_APIS_PATH = `${APIGATEWAY_BASE_PATH}/apis/http`;
const REST_APIS_PATH = `${APIGATEWAY_BASE_PATH}/apis/rest`;
const LAMBDA_FUNCTIONS_PATH = '/lambda/functions';

function httpApiPath(apiId: string): string {
  return `${HTTP_APIS_PATH}/${encodeURIComponent(apiId)}`;
}

function restApiPath(apiId: string): string {
  return `${REST_APIS_PATH}/${encodeURIComponent(apiId)}`;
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
  restApiPattern: `${REST_APIS_PATH}/:apiId`,
  restResourcesPattern: `${REST_APIS_PATH}/:apiId/resources`,
  restResourcePattern: `${REST_APIS_PATH}/:apiId/resources/:resourceId`,
  restCreateResourcePattern: `${REST_APIS_PATH}/:apiId/resources/:resourceId/create-resource`,
  restCreateMethodPattern: `${REST_APIS_PATH}/:apiId/resources/:resourceId/create-method`,
  restMethodPattern: `${REST_APIS_PATH}/:apiId/resources/:resourceId/methods/:httpMethod`,
  restStagesPattern: `${REST_APIS_PATH}/:apiId/stages`,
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
  /** Redirects to Resources; the REST API nav link points here so no two links share an href. */
  restApi: restApiPath,
  restResources: (apiId: string) => `${restApiPath(apiId)}/resources`,
  restResource: restResourcePath,
  restCreateResource: (apiId: string, resourceId: string) =>
    `${restResourcePath(apiId, resourceId)}/create-resource`,
  restCreateMethod: (apiId: string, resourceId: string) =>
    `${restResourcePath(apiId, resourceId)}/create-method`,
  restMethod: (apiId: string, resourceId: string, httpMethod: string) =>
    `${restResourcePath(apiId, resourceId)}/methods/${encodeURIComponent(httpMethod)}`,
  restStages: (apiId: string) => `${restApiPath(apiId)}/stages`,
  restSettings: (apiId: string) => `${restApiPath(apiId)}/settings`,
  /** The Lambda console page of a function, owned by the Lambda service. */
  lambdaFunction: (functionName: string) =>
    `${LAMBDA_FUNCTIONS_PATH}/${encodeURIComponent(functionName)}`,
};
