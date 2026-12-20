import {
  CreateApiCommand,
  CreateDeploymentCommand,
  CreateIntegrationCommand,
  CreateIntegrationResponseCommand,
  CreateRouteCommand,
  CreateRouteResponseCommand,
  CreateStageCommand,
  DeleteApiCommand,
  DeleteIntegrationCommand,
  DeleteRouteCommand,
  DeleteRouteResponseCommand,
  DeleteStageCommand,
  GetApiCommand,
  GetIntegrationResponsesCommand,
  GetIntegrationsCommand,
  GetRouteResponsesCommand,
  GetRoutesCommand,
  GetStagesCommand,
  type Integration,
  type Route,
  UpdateApiCommand,
  UpdateRouteCommand,
} from '@aws-sdk/client-apigatewayv2';
import type { ApigatewayContext } from '../apigateway-context.js';
import { grantApiInvokePermission } from '../lambda-permission.js';
import { toLambdaIntegrationUri } from '../rest-apis/rest-api-mappers.js';
import {
  integrationIdOf,
  LAMBDA_TEMPLATE_KEY,
  MOCK_TEMPLATE_KEY,
  toWebSocketApiDetail,
  toWebSocketIntegration,
  toWebSocketStage,
  TWO_WAY_RESPONSE_KEY,
  type WebSocketApiDetail,
  type WebSocketIntegrationInput,
  type WebSocketRoute,
  type WebSocketRouteInput,
  type WebSocketStage,
} from './websocket-mappers.js';
import { DEFAULT_MODEL_KEY } from './websocket-models-service.js';

export interface CreateWebSocketApiInput {
  name: string;
  description?: string;
  routeSelectionExpression: string;
  apiKeySelectionExpression: string;
  ipAddressType: 'ipv4' | 'dualstack';
  routes: WebSocketRouteInput[];
  stage: { name: string; autoDeploy: boolean } | null;
}

export interface UpdateWebSocketApiInput {
  name: string;
  description: string;
  routeSelectionExpression: string;
  apiKeySelectionExpression: string;
}

export interface CreateWebSocketStageInput {
  name: string;
  description: string;
  autoDeploy: boolean;
}

// Mock and non-proxy Lambda integrations pick their templates by this key, so every message
// uses $default
const DEFAULT_TEMPLATE_SELECTION = '\\$default';
const MOCK_REQUEST_TEMPLATE = '{"statusCode": 200}';

/** "$default" picks the $default model for every message, which Playground shows as no expression. */
function toModelSelectionExpression(expression: string | undefined): string | null {
  return !expression || expression === DEFAULT_MODEL_KEY ? null : expression;
}

/** WebSocket APIs (API Gateway v2 with protocol WEBSOCKET): routes, integrations and stages. */
export function createWebSocketApiService(context: ApigatewayContext) {
  const client = context.http;

  async function getApi(apiId: string): Promise<WebSocketApiDetail> {
    return toWebSocketApiDetail(await client().send(new GetApiCommand({ ApiId: apiId })));
  }

  async function createIntegration(
    apiId: string,
    input: WebSocketIntegrationInput,
  ): Promise<string> {
    if (input.type === 'lambda') {
      const { templates } = input;
      const created = await client().send(
        new CreateIntegrationCommand({
          ApiId: apiId,
          IntegrationType: templates ? 'AWS' : 'AWS_PROXY',
          IntegrationMethod: 'POST',
          IntegrationUri: toLambdaIntegrationUri(input.functionArn),
          RequestTemplates: templates ? { [LAMBDA_TEMPLATE_KEY]: templates.request } : undefined,
          TemplateSelectionExpression: templates ? DEFAULT_TEMPLATE_SELECTION : undefined,
        }),
      );
      const integrationId = created.IntegrationId ?? '';
      // A non-proxy integration returns nothing to the route without an integration response
      if (templates) {
        const hasResponseTemplate = templates.response.trim() !== '';
        await client().send(
          new CreateIntegrationResponseCommand({
            ApiId: apiId,
            IntegrationId: integrationId,
            IntegrationResponseKey: LAMBDA_TEMPLATE_KEY,
            ResponseTemplates: hasResponseTemplate
              ? { [LAMBDA_TEMPLATE_KEY]: templates.response }
              : undefined,
            TemplateSelectionExpression: hasResponseTemplate
              ? DEFAULT_TEMPLATE_SELECTION
              : undefined,
          }),
        );
      }
      if (input.grantPermission) {
        await grantApiInvokePermission(context.lambda(), input.functionArn, apiId);
      }
      return integrationId;
    }
    if (input.type === 'http') {
      const created = await client().send(
        new CreateIntegrationCommand({
          ApiId: apiId,
          IntegrationType: 'HTTP_PROXY',
          IntegrationMethod: input.method,
          IntegrationUri: input.url,
        }),
      );
      return created.IntegrationId ?? '';
    }
    const created = await client().send(
      new CreateIntegrationCommand({
        ApiId: apiId,
        IntegrationType: 'MOCK',
        RequestTemplates: { [MOCK_TEMPLATE_KEY]: MOCK_REQUEST_TEMPLATE },
        TemplateSelectionExpression: DEFAULT_TEMPLATE_SELECTION,
      }),
    );
    const integrationId = created.IntegrationId ?? '';
    await client().send(
      new CreateIntegrationResponseCommand({
        ApiId: apiId,
        IntegrationId: integrationId,
        IntegrationResponseKey: MOCK_TEMPLATE_KEY,
        ResponseTemplates: { [MOCK_TEMPLATE_KEY]: input.responseBody },
        TemplateSelectionExpression: DEFAULT_TEMPLATE_SELECTION,
      }),
    );
    return integrationId;
  }

  async function addRoute(apiId: string, input: WebSocketRouteInput): Promise<void> {
    const integrationId = await createIntegration(apiId, input.integration);
    const route = await client().send(
      new CreateRouteCommand({
        ApiId: apiId,
        RouteKey: input.routeKey,
        Target: `integrations/${integrationId}`,
        RouteResponseSelectionExpression: input.twoWay ? TWO_WAY_RESPONSE_KEY : undefined,
      }),
    );
    if (input.twoWay) {
      await client().send(
        new CreateRouteResponseCommand({
          ApiId: apiId,
          RouteId: route.RouteId,
          RouteResponseKey: TWO_WAY_RESPONSE_KEY,
        }),
      );
    }
  }

  /** A failed step deletes the half-made API, so a failed create leaves nothing behind. */
  async function createApi(input: CreateWebSocketApiInput): Promise<WebSocketApiDetail> {
    const created = await client().send(
      new CreateApiCommand({
        Name: input.name,
        Description: input.description || undefined,
        ProtocolType: 'WEBSOCKET',
        RouteSelectionExpression: input.routeSelectionExpression,
        ApiKeySelectionExpression: input.apiKeySelectionExpression,
        IpAddressType: input.ipAddressType,
      }),
    );
    const apiId = created.ApiId ?? '';
    try {
      for (const route of input.routes) await addRoute(apiId, route);
      if (input.stage) {
        await client().send(
          new CreateStageCommand({
            ApiId: apiId,
            StageName: input.stage.name,
            AutoDeploy: input.stage.autoDeploy,
          }),
        );
        if (!input.stage.autoDeploy && input.routes.length > 0) {
          await client().send(
            new CreateDeploymentCommand({ ApiId: apiId, StageName: input.stage.name }),
          );
        }
      }
    } catch (error) {
      await client()
        .send(new DeleteApiCommand({ ApiId: apiId }))
        .catch(() => undefined);
      throw error;
    }
    return toWebSocketApiDetail(created);
  }

  async function updateApi(
    apiId: string,
    input: UpdateWebSocketApiInput,
  ): Promise<WebSocketApiDetail> {
    return toWebSocketApiDetail(
      await client().send(
        new UpdateApiCommand({
          ApiId: apiId,
          Name: input.name,
          Description: input.description,
          RouteSelectionExpression: input.routeSelectionExpression,
          ApiKeySelectionExpression: input.apiKeySelectionExpression,
        }),
      ),
    );
  }

  async function listAll<Item>(
    load: (nextToken: string | undefined) => Promise<{ Items?: Item[]; NextToken?: string }>,
  ): Promise<Item[]> {
    const items: Item[] = [];
    let nextToken: string | undefined;
    do {
      const page = await load(nextToken);
      items.push(...(page.Items ?? []));
      nextToken = page.NextToken;
    } while (nextToken);
    return items;
  }

  /** The $default response template of a mock or a non-proxy Lambda integration. */
  async function responseTemplateOf(
    apiId: string,
    integration: Integration,
  ): Promise<string | null> {
    if (integration.IntegrationType !== 'MOCK' && integration.IntegrationType !== 'AWS') {
      return null;
    }
    const responses = await client().send(
      new GetIntegrationResponsesCommand({
        ApiId: apiId,
        IntegrationId: integration.IntegrationId,
      }),
    );
    const response = (responses.Items ?? []).find(
      (item) => item.IntegrationResponseKey === MOCK_TEMPLATE_KEY,
    );
    return response?.ResponseTemplates?.[MOCK_TEMPLATE_KEY] ?? null;
  }

  async function isTwoWay(apiId: string, route: Route): Promise<boolean> {
    if (!route.RouteResponseSelectionExpression) return false;
    const responses = await client().send(
      new GetRouteResponsesCommand({ ApiId: apiId, RouteId: route.RouteId }),
    );
    return (responses.Items ?? []).some((item) => item.RouteResponseKey === TWO_WAY_RESPONSE_KEY);
  }

  async function listRoutes(apiId: string): Promise<WebSocketRoute[]> {
    const [routes, integrations] = await Promise.all([
      listAll((NextToken) => client().send(new GetRoutesCommand({ ApiId: apiId, NextToken }))),
      listAll((NextToken) =>
        client().send(new GetIntegrationsCommand({ ApiId: apiId, NextToken })),
      ),
    ]);
    const integrationsById = new Map(
      await Promise.all(
        integrations.map(
          async (integration) =>
            [
              integration.IntegrationId ?? '',
              toWebSocketIntegration(integration, await responseTemplateOf(apiId, integration)),
            ] as const,
        ),
      ),
    );
    const result = await Promise.all(
      routes.map(async (route) => {
        const integrationId = integrationIdOf(route);
        return {
          id: route.RouteId ?? '',
          routeKey: route.RouteKey ?? '',
          integration: integrationId ? (integrationsById.get(integrationId) ?? null) : null,
          twoWay: await isTwoWay(apiId, route),
          authorizationType: route.AuthorizationType ?? 'NONE',
          authorizerId: route.AuthorizerId || null,
          apiKeyRequired: route.ApiKeyRequired ?? false,
          modelSelectionExpression: toModelSelectionExpression(route.ModelSelectionExpression),
          requestModels: route.RequestModels ?? {},
        };
      }),
    );
    return result.sort((left, right) => left.routeKey.localeCompare(right.routeKey));
  }

  async function findRoute(apiId: string, routeId: string): Promise<WebSocketRoute | undefined> {
    return (await listRoutes(apiId)).find((route) => route.id === routeId);
  }

  async function deleteIntegration(apiId: string, integrationId: string): Promise<void> {
    await client().send(
      new DeleteIntegrationCommand({ ApiId: apiId, IntegrationId: integrationId }),
    );
  }

  async function createRoute(apiId: string, input: WebSocketRouteInput): Promise<WebSocketRoute[]> {
    await addRoute(apiId, input);
    return listRoutes(apiId);
  }

  /** Replaces the route's integration and route response; the route key stays. */
  async function updateRoute(
    apiId: string,
    routeId: string,
    input: Omit<WebSocketRouteInput, 'routeKey'>,
  ): Promise<WebSocketRoute[]> {
    const current = await findRoute(apiId, routeId);
    const integrationId = await createIntegration(apiId, input.integration);
    await client().send(
      new UpdateRouteCommand({
        ApiId: apiId,
        RouteId: routeId,
        Target: `integrations/${integrationId}`,
        RouteResponseSelectionExpression: input.twoWay ? TWO_WAY_RESPONSE_KEY : '',
      }),
    );
    if (input.twoWay && !current?.twoWay) {
      await client().send(
        new CreateRouteResponseCommand({
          ApiId: apiId,
          RouteId: routeId,
          RouteResponseKey: TWO_WAY_RESPONSE_KEY,
        }),
      );
    }
    if (!input.twoWay && current?.twoWay) {
      const responses = await client().send(
        new GetRouteResponsesCommand({ ApiId: apiId, RouteId: routeId }),
      );
      for (const response of responses.Items ?? []) {
        await client().send(
          new DeleteRouteResponseCommand({
            ApiId: apiId,
            RouteId: routeId,
            RouteResponseId: response.RouteResponseId,
          }),
        );
      }
    }
    if (current?.integration) await deleteIntegration(apiId, current.integration.id);
    return listRoutes(apiId);
  }

  /** Deletes the route and its integration, which Playground makes for one route only. */
  async function deleteRoute(apiId: string, routeId: string): Promise<void> {
    const current = await findRoute(apiId, routeId);
    await client().send(new DeleteRouteCommand({ ApiId: apiId, RouteId: routeId }));
    if (current?.integration) await deleteIntegration(apiId, current.integration.id);
  }

  async function listStages(apiId: string): Promise<WebSocketStage[]> {
    const [api, stages] = await Promise.all([
      client().send(new GetApiCommand({ ApiId: apiId })),
      listAll((NextToken) => client().send(new GetStagesCommand({ ApiId: apiId, NextToken }))),
    ]);
    return stages
      .map((stage) => toWebSocketStage(stage, api.ApiEndpoint ?? null))
      .sort((left, right) => left.name.localeCompare(right.name));
  }

  async function createStage(
    apiId: string,
    input: CreateWebSocketStageInput,
  ): Promise<WebSocketStage[]> {
    await client().send(
      new CreateStageCommand({
        ApiId: apiId,
        StageName: input.name,
        Description: input.description || undefined,
        AutoDeploy: input.autoDeploy,
      }),
    );
    return listStages(apiId);
  }

  async function deleteStage(apiId: string, stageName: string): Promise<void> {
    await client().send(new DeleteStageCommand({ ApiId: apiId, StageName: stageName }));
  }

  async function deployStage(
    apiId: string,
    stageName: string,
    description: string,
  ): Promise<WebSocketStage[]> {
    await client().send(
      new CreateDeploymentCommand({
        ApiId: apiId,
        StageName: stageName,
        Description: description || undefined,
      }),
    );
    return listStages(apiId);
  }

  return {
    getApi,
    createApi,
    updateApi,
    listRoutes,
    createRoute,
    updateRoute,
    deleteRoute,
    listStages,
    createStage,
    deleteStage,
    deployStage,
  };
}

export type WebSocketApiService = ReturnType<typeof createWebSocketApiService>;
