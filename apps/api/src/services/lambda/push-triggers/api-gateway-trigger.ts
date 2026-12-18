import { GetApiCommand } from '@aws-sdk/client-apigatewayv2';
import { z } from 'zod';
import type { LambdaContext } from '../lambda-context.js';
import { API_SECURITY, connectApi, createApi, deleteApi } from './api-gateway-connect.js';
import {
  API_TYPES,
  type ApiSummary,
  type ApiType,
  type FunctionRoute,
  getApi,
  listFunctionRoutes,
  listStageNames,
  routeArnSuffix,
} from './api-gateway-routes.js';
import {
  connectWithPermission,
  emptyWhenMissing,
  permittedSources,
  revokePermissions,
  targetResourceName,
  type TriggerFields,
  type TriggerTarget,
} from './trigger-target.js';

const PRINCIPAL = 'apigateway.amazonaws.com';
const DEFAULT_STAGE = '$default';
const EXECUTE_API_ARN_PATTERN = /^arn:aws:execute-api:[^:]+:\d{12}:([A-Za-z0-9]+)\//;
const STAGE_NAME_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;
const API_ID_PATTERN = /^[A-Za-z0-9]+$/;
const MAX_API_NAME_LENGTH = 128;
// Any concrete stage name fits here: permissions name stages with a wildcard or exactly
const ANY_STAGE = '*';

export const apiGatewayTriggerSchema = z.object({
  source: z.literal('apigateway'),
  api: z.union([
    z.object({ apiId: z.string().regex(API_ID_PATTERN), stage: z.string().min(1) }),
    z.object({
      newApi: z.object({
        type: z.enum(API_TYPES),
        name: z.string().min(1).max(MAX_API_NAME_LENGTH),
        stage: z.string().regex(STAGE_NAME_PATTERN, 'Use letters, digits, "-" and "_"'),
        cors: z.boolean(),
        detailedMetrics: z.boolean(),
      }),
    }),
  ]),
  security: z.enum(API_SECURITY),
});

type ApiGatewayTriggerInput = z.infer<typeof apiGatewayTriggerSchema>;

export interface ApiGatewayTrigger extends TriggerFields<'apigateway'> {
  apiId: string;
  apiName: string;
  apiType: ApiType;
  method: string | null;
  resourcePath: string;
  stage: string | null;
  authorization: string;
  requiresApiKey: boolean;
  /** Where the route answers, or null when the API has no stage. */
  apiEndpoint: string | null;
}

function executeApiArn(context: LambdaContext, target: TriggerTarget, apiId: string): string {
  return `arn:aws:execute-api:${context.region}:${target.accountId}:${apiId}`;
}

/** Whether a SourceArn with "*" wildcards covers the ARN of a call. */
export function coversArn(sourceArn: string, arn: string): boolean {
  const expression = sourceArn
    .split('*')
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
    .join('.*');
  return new RegExp(`^${expression}$`).test(arn);
}

async function getEndpoint(
  context: LambdaContext,
  api: ApiSummary,
  stage: string | undefined,
  path: string,
): Promise<string | null> {
  if (stage === undefined) return null;
  const stagePath = stage === DEFAULT_STAGE ? '' : `/${stage}`;
  if (api.type === 'WEBSOCKET') {
    const { ApiEndpoint: endpoint } = await context
      .httpApis()
      .send(new GetApiCommand({ ApiId: api.id }));
    return endpoint ? `${endpoint}${stagePath}` : null;
  }
  const routePath = path.startsWith('/') ? path : '';
  return `${context.executeApiBaseUrl}/${api.id}${stagePath}${routePath}`;
}

/** The three routes of a WebSocket API are one trigger, as they serve one connection. */
function groupRoutes(api: ApiSummary, routes: FunctionRoute[]): FunctionRoute[] {
  const [first] = routes;
  if (api.type !== 'WEBSOCKET' || !first) return routes;
  const authorization = routes.find(({ path }) => path === '$connect')?.authorization;
  return [
    {
      ...first,
      path: routes.map(({ path }) => path).join(', '),
      authorization: authorization ?? first.authorization,
    },
  ];
}

async function listApiTriggers(
  context: LambdaContext,
  target: TriggerTarget,
  apiId: string,
): Promise<ApiGatewayTrigger[]> {
  const api = await getApi(context, apiId);
  const [routes, [stage]] = await Promise.all([
    listFunctionRoutes(context, api, target.functionArn),
    listStageNames(context, api),
  ]);
  const apiArn = executeApiArn(context, target, apiId);
  const sourceArns = permittedSources(target, PRINCIPAL);
  const permitted = routes.filter((route) =>
    sourceArns.some((sourceArn) =>
      coversArn(sourceArn, `${apiArn}/${stage ?? ANY_STAGE}/${routeArnSuffix(route)}`),
    ),
  );
  return Promise.all(
    groupRoutes(api, permitted).map(async (route) => ({
      id: `apigateway:${apiId}:${route.method ?? ''}${route.path}`,
      source: 'apigateway' as const,
      sourceArn: `${apiArn}/*/${routeArnSuffix(route)}`,
      apiId,
      apiName: api.name,
      apiType: api.type,
      method: route.method,
      resourcePath: route.path,
      stage: stage ?? null,
      authorization: route.authorization,
      requiresApiKey: route.requiresApiKey,
      apiEndpoint: await getEndpoint(context, api, stage, route.path),
    })),
  );
}

export async function listApiGatewayTriggers(
  context: LambdaContext,
  target: TriggerTarget,
): Promise<ApiGatewayTrigger[]> {
  const apiIds = permittedSources(target, PRINCIPAL).flatMap(
    (sourceArn) => EXECUTE_API_ARN_PATTERN.exec(sourceArn)?.[1] ?? [],
  );
  const triggers = await Promise.all(
    [...new Set(apiIds)].map((apiId) => emptyWhenMissing(listApiTriggers(context, target, apiId))),
  );
  return triggers.flat();
}

export async function createApiGatewayTrigger(
  context: LambdaContext,
  target: TriggerTarget,
  { api: choice, security }: ApiGatewayTriggerInput,
): Promise<void> {
  const newApi = 'newApi' in choice ? choice.newApi : null;
  const api =
    'newApi' in choice
      ? await createApi(context, choice.newApi)
      : await getApi(context, choice.apiId);
  const path = api.type === 'WEBSOCKET' ? '*' : `*/${targetResourceName(target)}`;
  const permission = {
    principal: PRINCIPAL,
    sourceArn: `${executeApiArn(context, target, api.id)}/*/${path}`,
  };
  try {
    await connectWithPermission(context, target, permission, () =>
      connectApi(context, target, {
        api,
        stage: 'newApi' in choice ? choice.newApi.stage : choice.stage,
        security,
        newStage: newApi && { detailedMetrics: newApi.detailedMetrics },
      }),
    );
  } catch (error) {
    if (newApi) await deleteApi(context, api).catch(() => undefined);
    throw error;
  }
}

/**
 * Takes the permission away, as the console does. The route stays in the API and answers 500
 * until it is deleted in API Gateway.
 */
export async function removeApiGatewayTrigger(
  context: LambdaContext,
  target: TriggerTarget,
  trigger: ApiGatewayTrigger,
): Promise<void> {
  const arnPrefix = `${executeApiArn(context, target, trigger.apiId)}/`;
  const [firstPath = ''] = trigger.resourcePath.split(', ');
  const suffix = routeArnSuffix({ ...trigger, path: firstPath });
  await revokePermissions(
    context,
    target,
    ({ principal, sourceArn }) =>
      principal === PRINCIPAL &&
      sourceArn.startsWith(arnPrefix) &&
      coversArn(sourceArn, `${arnPrefix}${trigger.stage ?? ANY_STAGE}/${suffix}`),
  );
}
