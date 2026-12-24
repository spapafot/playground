import {
  BadRequestException,
  CreateModelCommand,
  DeleteModelCommand,
  GetModelsCommand,
  GetRouteCommand,
  type Model,
  UpdateModelCommand,
  UpdateRouteCommand,
} from '@aws-sdk/client-apigatewayv2';
import { assertLoadedState } from '../../shared/loaded-state.js';
import type { ApigatewayContext } from '../apigateway-context.js';
import { ONE_WAY_ROUTE_KEYS } from './schemas.js';

/**
 * The model key and selection expression Playground uses: one model checks every message of a
 * route. The emulator answers a message that does not match with "Invalid request body".
 */
export const DEFAULT_MODEL_KEY = '$default';

export interface WebSocketModel {
  id: string;
  name: string;
  description: string | null;
  contentType: string;
  /** The JSON schema (draft 4) as API Gateway stores it. */
  schema: string;
}

export interface CreateWebSocketModelInput {
  name: string;
  description: string;
  contentType: string;
  schema: string;
}

/** Only what changes. */
export interface UpdateWebSocketModelInput {
  description?: string;
  schema?: string;
}

export function toWebSocketModel(model: Partial<Model>): WebSocketModel {
  return {
    id: model.ModelId ?? '',
    name: model.Name ?? '',
    description: model.Description || null,
    contentType: model.ContentType ?? '',
    schema: model.Schema ?? '',
  };
}

export interface RequestModelsInput {
  modelSelectionExpression: string | null;
  models: { key: string; modelName: string }[];
  loaded?: { modelSelectionExpression: string | null; requestModels: Record<string, string> };
}

/** "$default" picks the $default model for every message, which Playground shows as no expression. */
export function toModelSelectionExpression(expression: string | undefined): string | null {
  return !expression || expression === DEFAULT_MODEL_KEY ? null : expression;
}

export function createWebSocketModelsService(context: ApigatewayContext) {
  const client = context.http;

  async function listModels(apiId: string): Promise<WebSocketModel[]> {
    const models: WebSocketModel[] = [];
    let nextToken: string | undefined;
    do {
      const page = await client().send(
        new GetModelsCommand({ ApiId: apiId, NextToken: nextToken }),
      );
      models.push(...(page.Items ?? []).map(toWebSocketModel));
      nextToken = page.NextToken;
    } while (nextToken);
    return models.sort((first, second) => first.name.localeCompare(second.name));
  }

  async function createModel(
    apiId: string,
    input: CreateWebSocketModelInput,
  ): Promise<WebSocketModel> {
    return toWebSocketModel(
      await client().send(
        new CreateModelCommand({
          ApiId: apiId,
          Name: input.name,
          Description: input.description || undefined,
          ContentType: input.contentType,
          Schema: input.schema,
        }),
      ),
    );
  }

  /** An empty description clears it. */
  async function updateModel(
    apiId: string,
    modelId: string,
    input: UpdateWebSocketModelInput,
  ): Promise<WebSocketModel> {
    return toWebSocketModel(
      await client().send(
        new UpdateModelCommand({
          ApiId: apiId,
          ModelId: modelId,
          Description: input.description,
          Schema: input.schema,
        }),
      ),
    );
  }

  async function deleteModel(apiId: string, modelId: string): Promise<void> {
    await client().send(new DeleteModelCommand({ ApiId: apiId, ModelId: modelId }));
  }

  /**
   * Replaces the models the route's messages are checked against; none stops the check. Empty
   * values clear them: UpdateRoute keeps what it is not given.
   */
  async function setRequestModels(
    apiId: string,
    routeId: string,
    input: RequestModelsInput,
  ): Promise<void> {
    const route = await client().send(new GetRouteCommand({ ApiId: apiId, RouteId: routeId }));
    if (ONE_WAY_ROUTE_KEYS.has(route.RouteKey ?? '')) {
      throw new BadRequestException({
        message: 'Connections and disconnections carry no message to check against a model.',
        $metadata: { httpStatusCode: 400 },
      });
    }
    assertLoadedState(`The request models of route ${route.RouteKey}`, input.loaded, {
      modelSelectionExpression: toModelSelectionExpression(route.ModelSelectionExpression),
      requestModels: route.RequestModels ?? {},
    });
    const requestModels = Object.fromEntries(
      input.models.map((model) => [model.key, model.modelName]),
    );
    const hasModels = input.models.length > 0;
    await client().send(
      new UpdateRouteCommand({
        ApiId: apiId,
        RouteId: routeId,
        ModelSelectionExpression: hasModels
          ? (input.modelSelectionExpression ?? DEFAULT_MODEL_KEY)
          : '',
        RequestModels: requestModels,
      }),
    );
  }

  return { listModels, createModel, updateModel, deleteModel, setRequestModels };
}

export type WebSocketModelsService = ReturnType<typeof createWebSocketModelsService>;
