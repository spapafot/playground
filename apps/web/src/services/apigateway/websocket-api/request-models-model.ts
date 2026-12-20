import type { RequestModelsInput, WebSocketRoute } from './websocket-types';

/** The model key for messages whose selection value has no model of its own. */
export const DEFAULT_MODEL_KEY = '$default';
const MAX_MODEL_KEY_LENGTH = 128;
const MAX_REQUEST_MODELS = 20;
const MODEL_KEY_PATTERN = /^\S+$/;
const SELECTION_EXPRESSION_PATTERN = /^\$request\.body\.[A-Za-z0-9_.-]+$/;

export interface RequestModelRow {
  key: string;
  modelName: string;
}

export interface RequestModelsValues {
  modelSelectionExpression: string;
  models: RequestModelRow[];
}

export interface RequestModelsErrors {
  modelSelectionExpression?: string;
  models: { key?: string; modelName?: string }[];
  /** Shown under the list, such as too many models. */
  list?: string;
}

/** The route's models as the form edits them, with $default last as API Gateway reads it. */
export function requestModelsValuesOf(route: WebSocketRoute): RequestModelsValues {
  const models = Object.entries(route.requestModels)
    .map(([key, modelName]) => ({ key, modelName }))
    .sort(
      (left, right) =>
        Number(left.key === DEFAULT_MODEL_KEY) - Number(right.key === DEFAULT_MODEL_KEY),
    );
  return { modelSelectionExpression: route.modelSelectionExpression ?? '', models };
}

function validateKey(
  key: string,
  hasExpression: boolean,
  earlierKeys: readonly string[],
): string | undefined {
  const trimmed = key.trim();
  if (!trimmed) return 'Enter a model key.';
  if (trimmed.length > MAX_MODEL_KEY_LENGTH) {
    return `Model keys can have up to ${MAX_MODEL_KEY_LENGTH} characters.`;
  }
  if (!MODEL_KEY_PATTERN.test(trimmed)) return 'Model keys cannot contain spaces.';
  if (!hasExpression && trimmed !== DEFAULT_MODEL_KEY) {
    return 'Without a model selection expression, use the key $default.';
  }
  if (earlierKeys.includes(trimmed)) return 'Use each model key once.';
  return undefined;
}

export function validateRequestModels(values: RequestModelsValues): RequestModelsErrors {
  const expression = values.modelSelectionExpression.trim();
  const keys = values.models.map((model) => model.key.trim());
  return {
    modelSelectionExpression:
      expression && !SELECTION_EXPRESSION_PATTERN.test(expression)
        ? 'Enter an expression on the message body, such as $request.body.type.'
        : undefined,
    models: values.models.map((model, index) => ({
      key: validateKey(model.key, expression !== '', keys.slice(0, index)),
      modelName: model.modelName ? undefined : 'Choose a model.',
    })),
    list:
      values.models.length > MAX_REQUEST_MODELS
        ? `A route can have up to ${MAX_REQUEST_MODELS} request models.`
        : undefined,
  };
}

export function hasRequestModelsErrors(errors: RequestModelsErrors): boolean {
  return (
    errors.modelSelectionExpression !== undefined ||
    errors.list !== undefined ||
    errors.models.some((model) => model.key !== undefined || model.modelName !== undefined)
  );
}

export function toRequestModelsInput(values: RequestModelsValues): RequestModelsInput {
  return {
    modelSelectionExpression: values.modelSelectionExpression.trim() || null,
    models: values.models.map((model) => ({ key: model.key.trim(), modelName: model.modelName })),
  };
}

/** "TextMessage" for one model, or "image: ImageMessage, $default: TextMessage". */
export function formatRequestModels(route: WebSocketRoute): string | null {
  const entries = requestModelsValuesOf(route).models;
  if (entries.length === 0) return null;
  if (!route.modelSelectionExpression && entries.length === 1) return entries[0]?.modelName ?? null;
  return entries.map((entry) => `${entry.key}: ${entry.modelName}`).join(', ');
}

/** The route keys whose messages are checked against the model. */
export function routesUsingModel(routes: readonly WebSocketRoute[], modelName: string): string[] {
  return routes
    .filter((route) => Object.values(route.requestModels).includes(modelName))
    .map((route) => route.routeKey);
}
