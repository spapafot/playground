import {
  type GetResourcesCommandOutput,
  GetRestApiCommand,
  GetStagesCommand as GetRestStagesCommand,
  paginateGetResources,
  paginateGetRestApis,
} from '@aws-sdk/client-api-gateway';
import {
  GetApiCommand,
  GetApisCommand,
  GetIntegrationsCommand,
  GetRoutesCommand,
  GetStagesCommand,
} from '@aws-sdk/client-apigatewayv2';
import { toApiError } from '../../../emulator/errors.js';
import type { LambdaContext } from '../lambda-context.js';

const NOT_FOUND_STATUS = 404;
const MAX_RESULTS = '500';
const INTEGRATION_TARGET_PREFIX = 'integrations/';
const ANY_METHOD = 'ANY';
const OPEN_AUTHORIZATION = 'NONE';

export const API_TYPES = ['HTTP', 'WEBSOCKET', 'REST'] as const;
export type ApiType = (typeof API_TYPES)[number];

export interface ApiSummary {
  id: string;
  name: string;
  type: ApiType;
}

/** A route or method of an API that invokes the function. */
export interface FunctionRoute {
  /** "ANY" for every method; null for the routes of a WebSocket API. */
  method: string | null;
  /** A path such as "/orders", or a route key such as "$default". */
  path: string;
  authorization: string;
  requiresApiKey: boolean;
}

/** The URI API Gateway calls a function by, in REST and WebSocket integrations. */
export function invocationUri(region: string, functionArn: string): string {
  return `arn:aws:apigateway:${region}:lambda:path/2015-03-31/functions/${functionArn}/invocations`;
}

/** HTTP APIs may name the function by its plain ARN instead. */
function callsFunction(uri: string | undefined, functionArn: string): boolean {
  return uri === functionArn || (uri?.includes(`/functions/${functionArn}/invocations`) ?? false);
}

function toApiType(protocolType: string | undefined): ApiType {
  return protocolType === 'WEBSOCKET' ? 'WEBSOCKET' : 'HTTP';
}

/** HTTP and WebSocket APIs live in one API of API Gateway and REST APIs in another. */
export async function getApi(context: LambdaContext, apiId: string): Promise<ApiSummary> {
  try {
    const api = await context.httpApis().send(new GetApiCommand({ ApiId: apiId }));
    return { id: apiId, name: api.Name ?? apiId, type: toApiType(api.ProtocolType) };
  } catch (error) {
    if (toApiError(error).status !== NOT_FOUND_STATUS) throw error;
  }
  const api = await context.restApis().send(new GetRestApiCommand({ restApiId: apiId }));
  return { id: apiId, name: api.name ?? apiId, type: 'REST' };
}

export async function listStageNames(context: LambdaContext, api: ApiSummary): Promise<string[]> {
  if (api.type === 'REST') {
    const { item: stages = [] } = await context
      .restApis()
      .send(new GetRestStagesCommand({ restApiId: api.id }));
    return stages.map(({ stageName = '' }) => stageName);
  }
  const { Items: stages = [] } = await context
    .httpApis()
    .send(new GetStagesCommand({ ApiId: api.id, MaxResults: MAX_RESULTS }));
  return stages.map(({ StageName: name = '' }) => name);
}

export interface ApiOption extends ApiSummary {
  stages: string[];
}

/** Every API with its stages, for "Use existing API". */
export async function listApiOptions(context: LambdaContext): Promise<ApiOption[]> {
  const apis: ApiSummary[] = [];
  const { Items: httpApis = [] } = await context
    .httpApis()
    .send(new GetApisCommand({ MaxResults: MAX_RESULTS }));
  for (const { ApiId: id = '', Name: name = '', ProtocolType } of httpApis) {
    apis.push({ id, name, type: toApiType(ProtocolType) });
  }
  for await (const { items = [] } of paginateGetRestApis({ client: context.restApis() }, {})) {
    for (const { id = '', name = '' } of items) apis.push({ id, name, type: 'REST' });
  }
  return Promise.all(
    apis.map(async (api) => ({ ...api, stages: await listStageNames(context, api) })),
  );
}

async function listHttpRoutes(
  context: LambdaContext,
  apiId: string,
  functionArn: string,
): Promise<FunctionRoute[]> {
  const request = { ApiId: apiId, MaxResults: MAX_RESULTS };
  const [{ Items: integrations = [] }, { Items: routes = [] }] = await Promise.all([
    context.httpApis().send(new GetIntegrationsCommand(request)),
    context.httpApis().send(new GetRoutesCommand(request)),
  ]);
  const targets = new Set(
    integrations
      .filter(({ IntegrationUri: uri }) => callsFunction(uri, functionArn))
      .map(({ IntegrationId: id }) => `${INTEGRATION_TARGET_PREFIX}${id}`),
  );
  return routes
    .filter(({ Target: target = '' }) => targets.has(target))
    .map(({ RouteKey: routeKey = '', AuthorizationType: authorization, ApiKeyRequired }) => {
      // "GET /orders"; "$default" and the keys of a WebSocket API have no method
      const separator = routeKey.indexOf(' ');
      return {
        method: separator < 0 ? null : routeKey.slice(0, separator),
        path: routeKey.slice(separator + 1),
        authorization: authorization ?? OPEN_AUTHORIZATION,
        requiresApiKey: ApiKeyRequired ?? false,
      };
    });
}

function methodRoutes(
  { items = [] }: Pick<GetResourcesCommandOutput, 'items'>,
  functionArn: string,
): FunctionRoute[] {
  return items.flatMap(({ path = '/', resourceMethods = {} }) =>
    Object.entries(resourceMethods)
      .filter(([, method]) => callsFunction(method.methodIntegration?.uri, functionArn))
      .map(([method, { authorizationType, apiKeyRequired }]) => ({
        method,
        path,
        authorization: authorizationType ?? OPEN_AUTHORIZATION,
        requiresApiKey: apiKeyRequired ?? false,
      })),
  );
}

async function listRestMethods(
  context: LambdaContext,
  restApiId: string,
  functionArn: string,
): Promise<FunctionRoute[]> {
  const routes: FunctionRoute[] = [];
  const pages = paginateGetResources(
    { client: context.restApis() },
    { restApiId, embed: ['methods'] },
  );
  for await (const page of pages) routes.push(...methodRoutes(page, functionArn));
  return routes;
}

export function listFunctionRoutes(
  context: LambdaContext,
  api: ApiSummary,
  functionArn: string,
): Promise<FunctionRoute[]> {
  return api.type === 'REST'
    ? listRestMethods(context, api.id, functionArn)
    : listHttpRoutes(context, api.id, functionArn);
}

/** What follows "<api id>/<stage>/" in the execute-api ARN of a call to the route. */
export function routeArnSuffix({ method, path }: FunctionRoute): string {
  if (method === null) return path;
  return `${method === ANY_METHOD ? '*' : method}${path}`;
}
