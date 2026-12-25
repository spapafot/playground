import {
  CreateApiCommand,
  CreateDeploymentCommand,
  CreateRouteCommand,
  CreateRouteResponseCommand,
  CreateStageCommand,
  DeleteApiCommand,
  DeleteRouteCommand,
  DeleteRouteResponseCommand,
  DeleteStageCommand,
  GetApiCommand,
  GetIntegrationsCommand,
  GetRouteCommand,
  GetRouteResponsesCommand,
  GetRoutesCommand,
  GetStagesCommand,
  type Route,
  UpdateApiCommand,
  UpdateRouteCommand,
} from '@aws-sdk/client-apigatewayv2';
import { afterFinalStep, withReportedRollback } from '../../shared/reported-rollback.js';
import { withRollback } from '../../shared/with-rollback.js';
import type { ApigatewayContext } from '../apigateway-context.js';
import {
  integrationIdOf,
  toWebSocketApiDetail,
  toWebSocketStage,
  TWO_WAY_RESPONSE_KEY,
  type UpdateWebSocketRouteInput,
  type WebSocketApiDetail,
  type WebSocketRoute,
  type WebSocketRouteInput,
  type WebSocketStage,
} from './websocket-mappers.js';
import { createWebSocketIntegrations, listAll, type OnFailure } from './websocket-integrations.js';
import { toModelSelectionExpression } from './websocket-models-service.js';

export interface CreateWebSocketApiInput {
  name: string;
  description?: string;
  routeSelectionExpression: string;
  apiKeySelectionExpression: string;
  ipAddressType: 'ipv4' | 'dualstack';
  routes: WebSocketRouteInput[];
  stage: { name: string; autoDeploy: boolean } | null;
}

/** Only the settings that change. */
export interface UpdateWebSocketApiInput {
  name?: string;
  description?: string;
  routeSelectionExpression?: string;
  apiKeySelectionExpression?: string;
}

export interface CreateWebSocketStageInput {
  name: string;
  description: string;
  autoDeploy: boolean;
}

function isUsedElsewhere(
  routes: Route[],
  routeId: string | undefined,
  target: string | undefined,
): boolean {
  return routes.some((route) => route.RouteId !== routeId && route.Target === target);
}

/** WebSocket APIs (API Gateway v2 with protocol WEBSOCKET): routes, integrations and stages. */
export function createWebSocketApiService(context: ApigatewayContext) {
  const client = context.http;
  const { createIntegration, describeIntegration, deleteIntegration, saveIntegration } =
    createWebSocketIntegrations(context);

  async function getApi(apiId: string): Promise<WebSocketApiDetail> {
    return toWebSocketApiDetail(await client().send(new GetApiCommand({ ApiId: apiId })));
  }

  /** A failed step deletes what the earlier ones made. */
  async function addRoute(apiId: string, input: WebSocketRouteInput): Promise<void> {
    await withRollback(async (onFailure) => {
      const integrationId = await createIntegration(apiId, input.integration);
      onFailure(() => deleteIntegration(apiId, integrationId));
      const route = await client().send(
        new CreateRouteCommand({
          ApiId: apiId,
          RouteKey: input.routeKey,
          Target: `integrations/${integrationId}`,
          RouteResponseSelectionExpression: input.twoWay ? TWO_WAY_RESPONSE_KEY : undefined,
        }),
      );
      onFailure(() =>
        client().send(new DeleteRouteCommand({ ApiId: apiId, RouteId: route.RouteId })),
      );
      if (input.twoWay) await createRouteResponse(apiId, route.RouteId ?? '');
    });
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

  async function listRouteResponses(apiId: string, routeId: string) {
    const responses = await client().send(
      new GetRouteResponsesCommand({ ApiId: apiId, RouteId: routeId }),
    );
    return responses.Items ?? [];
  }

  async function createRouteResponse(apiId: string, routeId: string): Promise<string> {
    const created = await client().send(
      new CreateRouteResponseCommand({
        ApiId: apiId,
        RouteId: routeId,
        RouteResponseKey: TWO_WAY_RESPONSE_KEY,
      }),
    );
    return created.RouteResponseId ?? '';
  }

  async function deleteRouteResponse(
    apiId: string,
    routeId: string,
    routeResponseId: string | undefined,
  ): Promise<void> {
    await client().send(
      new DeleteRouteResponseCommand({
        ApiId: apiId,
        RouteId: routeId,
        RouteResponseId: routeResponseId,
      }),
    );
  }

  async function isTwoWay(apiId: string, route: Route): Promise<boolean> {
    if (!route.RouteResponseSelectionExpression) return false;
    const responses = await listRouteResponses(apiId, route.RouteId ?? '');
    return responses.some((item) => item.RouteResponseKey === TWO_WAY_RESPONSE_KEY);
  }

  function listRawRoutes(apiId: string): Promise<Route[]> {
    return listAll((NextToken) => client().send(new GetRoutesCommand({ ApiId: apiId, NextToken })));
  }

  async function listRoutes(apiId: string): Promise<WebSocketRoute[]> {
    const [routes, integrations] = await Promise.all([
      listRawRoutes(apiId),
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
              await describeIntegration(apiId, integration),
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

  async function createRoute(apiId: string, input: WebSocketRouteInput): Promise<WebSocketRoute[]> {
    await addRoute(apiId, input);
    return listRoutes(apiId);
  }

  async function setTwoWay(
    apiId: string,
    routeId: string,
    twoWay: boolean,
    onFailure: OnFailure,
  ): Promise<void> {
    const response = (await listRouteResponses(apiId, routeId)).find(
      (item) => item.RouteResponseKey === TWO_WAY_RESPONSE_KEY,
    );
    if (twoWay && !response) {
      const responseId = await createRouteResponse(apiId, routeId);
      onFailure(() => deleteRouteResponse(apiId, routeId, responseId));
    }
    if (!twoWay && response) await deleteRouteResponse(apiId, routeId, response.RouteResponseId);
  }

  /** Changes only what the input names. A failed step undoes the earlier ones. */
  async function updateRoute(
    apiId: string,
    routeId: string,
    input: UpdateWebSocketRouteInput,
  ): Promise<WebSocketRoute[]> {
    const { integration, twoWay, loaded } = input;
    const ids = { ApiId: apiId, RouteId: routeId };
    const route = await client().send(new GetRouteCommand(ids));
    const isShared =
      integration !== undefined &&
      isUsedElsewhere(await listRawRoutes(apiId), routeId, route.Target);
    const replacedId = await withReportedRollback(
      `Check the integration and the response of route ${route.RouteKey}.`,
      async (onFailure) => {
        const saved =
          integration &&
          (await saveIntegration(apiId, { route, isShared, loaded }, integration, onFailure));
        const target = saved && `integrations/${saved.integrationId}`;
        const changes = {
          ...(target && target !== route.Target && { Target: target }),
          ...(twoWay !== undefined && {
            RouteResponseSelectionExpression: twoWay ? TWO_WAY_RESPONSE_KEY : '',
          }),
        };
        if (Object.keys(changes).length > 0) {
          await client().send(new UpdateRouteCommand({ ...ids, ...changes }));
          onFailure(() =>
            client().send(
              new UpdateRouteCommand({
                ...ids,
                Target: route.Target ?? '',
                RouteResponseSelectionExpression: route.RouteResponseSelectionExpression ?? '',
              }),
            ),
          );
        }
        if (twoWay !== undefined) await setTwoWay(apiId, routeId, twoWay, onFailure);
        return saved?.replacedId ?? null;
      },
    );
    if (replacedId) {
      await afterFinalStep(
        `Route ${route.RouteKey} was saved, but its former integration ${replacedId} was not deleted.`,
        () => deleteIntegration(apiId, replacedId),
      );
    }
    return listRoutes(apiId);
  }

  /** Deletes the route and its integration, unless another route uses that too. */
  async function deleteRoute(apiId: string, routeId: string): Promise<void> {
    const routes = await listRawRoutes(apiId);
    await client().send(new DeleteRouteCommand({ ApiId: apiId, RouteId: routeId }));
    const deleted = routes.find((route) => route.RouteId === routeId);
    const integrationId = deleted ? integrationIdOf(deleted) : null;
    if (integrationId && !isUsedElsewhere(routes, routeId, deleted?.Target)) {
      await deleteIntegration(apiId, integrationId);
    }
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
