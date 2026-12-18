import {
  CreateApiKeyCommand,
  CreateDeploymentCommand as CreateRestDeploymentCommand,
  CreateResourceCommand,
  CreateRestApiCommand,
  CreateUsagePlanCommand,
  CreateUsagePlanKeyCommand,
  DeleteRestApiCommand,
  paginateGetResources,
  PutIntegrationCommand,
  PutMethodCommand,
  UpdateStageCommand,
} from '@aws-sdk/client-api-gateway';
import {
  CreateApiCommand,
  CreateDeploymentCommand,
  CreateIntegrationCommand,
  CreateRouteCommand,
  CreateStageCommand,
  DeleteApiCommand,
  GetStageCommand,
} from '@aws-sdk/client-apigatewayv2';
import { apiError } from '../lambda-common.js';
import type { LambdaContext } from '../lambda-context.js';
import { type ApiSummary, type ApiType, invocationUri } from './api-gateway-routes.js';
import { targetResourceName, type TriggerTarget } from './trigger-target.js';

const ANY_METHOD = 'ANY';
const HTTP_PAYLOAD_VERSION = '2.0';
const ROUTE_SELECTION_EXPRESSION = '$request.body.action';
const CONNECT_ROUTE = '$connect';
const WEBSOCKET_ROUTES = [CONNECT_ROUTE, '$disconnect', '$default'];

export const API_SECURITY = ['OPEN', 'AWS_IAM', 'API_KEY'] as const;
export type ApiSecurity = (typeof API_SECURITY)[number];

export interface NewApi {
  type: ApiType;
  name: string;
  stage: string;
  cors: boolean;
  detailedMetrics: boolean;
}

export interface ApiConnection {
  api: ApiSummary;
  stage: string;
  security: ApiSecurity;
  /** Only for an API that was just created, whose stage does not exist yet. */
  newStage: { detailedMetrics: boolean } | null;
}

function authorizationType(security: ApiSecurity): 'AWS_IAM' | 'NONE' {
  return security === 'AWS_IAM' ? 'AWS_IAM' : 'NONE';
}

export async function createApi(context: LambdaContext, newApi: NewApi): Promise<ApiSummary> {
  const { type, name } = newApi;
  if (type === 'REST') {
    const api = await context.restApis().send(new CreateRestApiCommand({ name }));
    return { id: api.id ?? '', name, type };
  }
  const api = await context.httpApis().send(
    new CreateApiCommand({
      Name: name,
      ProtocolType: type,
      RouteSelectionExpression: type === 'WEBSOCKET' ? ROUTE_SELECTION_EXPRESSION : undefined,
      CorsConfiguration:
        type === 'HTTP' && newApi.cors
          ? { AllowOrigins: ['*'], AllowMethods: ['*'], AllowHeaders: ['*'] }
          : undefined,
    }),
  );
  return { id: api.ApiId ?? '', name, type };
}

export async function deleteApi(context: LambdaContext, api: ApiSummary): Promise<void> {
  if (api.type === 'REST') {
    await context.restApis().send(new DeleteRestApiCommand({ restApiId: api.id }));
    return;
  }
  await context.httpApis().send(new DeleteApiCommand({ ApiId: api.id }));
}

/** A new stage deploys by itself; a stage without auto-deploy needs a deployment. */
async function publishHttpStage(
  context: LambdaContext,
  { api, stage, newStage }: ApiConnection,
): Promise<void> {
  const client = context.httpApis();
  if (newStage) {
    await client.send(
      new CreateStageCommand({
        ApiId: api.id,
        StageName: stage,
        AutoDeploy: true,
        DefaultRouteSettings: { DetailedMetricsEnabled: newStage.detailedMetrics },
      }),
    );
    return;
  }
  const { AutoDeploy: deploysItself } = await client.send(
    new GetStageCommand({ ApiId: api.id, StageName: stage }),
  );
  if (deploysItself) return;
  await client.send(new CreateDeploymentCommand({ ApiId: api.id, StageName: stage }));
}

async function connectHttpApi(
  context: LambdaContext,
  target: TriggerTarget,
  connection: ApiConnection,
): Promise<void> {
  const { api, security } = connection;
  const client = context.httpApis();
  const isWebSocket = api.type === 'WEBSOCKET';
  const { IntegrationId: integrationId } = await client.send(
    new CreateIntegrationCommand({
      ApiId: api.id,
      IntegrationType: 'AWS_PROXY',
      IntegrationUri: isWebSocket
        ? invocationUri(context.region, target.functionArn)
        : target.functionArn,
      PayloadFormatVersion: isWebSocket ? undefined : HTTP_PAYLOAD_VERSION,
    }),
  );
  const routeKeys = isWebSocket
    ? WEBSOCKET_ROUTES
    : [`${ANY_METHOD} /${targetResourceName(target)}`];
  for (const routeKey of routeKeys) {
    // A WebSocket API authorizes the connection, not each message
    const isAuthorized = !isWebSocket || routeKey === CONNECT_ROUTE;
    await client.send(
      new CreateRouteCommand({
        ApiId: api.id,
        RouteKey: routeKey,
        Target: `integrations/${integrationId}`,
        AuthorizationType: isAuthorized ? authorizationType(security) : 'NONE',
      }),
    );
  }
  await publishHttpStage(context, connection);
}

async function getOrCreateResource(
  context: LambdaContext,
  restApiId: string,
  pathPart: string,
): Promise<string> {
  let rootId = '';
  for await (const { items = [] } of paginateGetResources(
    { client: context.restApis() },
    { restApiId },
  )) {
    for (const { id = '', path } of items) {
      if (path === `/${pathPart}`) return id;
      if (path === '/') rootId = id;
    }
  }
  const { id = '' } = await context
    .restApis()
    .send(new CreateResourceCommand({ restApiId, parentId: rootId, pathPart }));
  return id;
}

/** A key only works through a usage plan that covers the stage, so both are created. */
async function createApiKey(context: LambdaContext, api: ApiSummary, stage: string): Promise<void> {
  const client = context.restApis();
  const { id: keyId } = await client.send(
    new CreateApiKeyCommand({ name: `${api.name}-Key`, enabled: true }),
  );
  const { id: usagePlanId } = await client.send(
    new CreateUsagePlanCommand({
      name: `${api.name}-UsagePlan`,
      apiStages: [{ apiId: api.id, stage }],
    }),
  );
  await client.send(new CreateUsagePlanKeyCommand({ usagePlanId, keyId, keyType: 'API_KEY' }));
}

async function connectRestApi(
  context: LambdaContext,
  target: TriggerTarget,
  { api, stage, security, newStage }: ApiConnection,
): Promise<void> {
  const client = context.restApis();
  const resourceId = await getOrCreateResource(context, api.id, targetResourceName(target));
  const method = { restApiId: api.id, resourceId, httpMethod: ANY_METHOD };
  await client.send(
    new PutMethodCommand({
      ...method,
      authorizationType: authorizationType(security),
      apiKeyRequired: security === 'API_KEY',
    }),
  );
  await client.send(
    new PutIntegrationCommand({
      ...method,
      type: 'AWS_PROXY',
      integrationHttpMethod: 'POST',
      uri: invocationUri(context.region, target.functionArn),
    }),
  );
  await client.send(new CreateRestDeploymentCommand({ restApiId: api.id, stageName: stage }));
  if (newStage?.detailedMetrics) {
    await client.send(
      new UpdateStageCommand({
        restApiId: api.id,
        stageName: stage,
        patchOperations: [{ op: 'replace', path: '/*/*/metrics/enabled', value: 'true' }],
      }),
    );
  }
  if (security === 'API_KEY') await createApiKey(context, api, stage);
}

/** Adds the route "/<function name>" (or the WebSocket routes) and deploys the stage. */
export async function connectApi(
  context: LambdaContext,
  target: TriggerTarget,
  connection: ApiConnection,
): Promise<void> {
  if (connection.api.type === 'REST') {
    await connectRestApi(context, target, connection);
    return;
  }
  if (connection.security === 'API_KEY') {
    throw apiError(
      'InvalidParameterValueException',
      400,
      'Only a REST API can ask for an API key.',
    );
  }
  await connectHttpApi(context, target, connection);
}
