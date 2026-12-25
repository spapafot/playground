import {
  toFunctionArn,
  validateFunction,
  validateHttpUrl,
  validateRestStageName,
} from '../apigateway-format';
import type { IpAddressType } from '../apigateway-types';
import type {
  CreateWebSocketApiInput,
  WebSocketIntegrationInput,
  WebSocketRoute,
  WebSocketRouteInput,
} from './websocket-types';

export const PREDEFINED_ROUTE_KEYS = ['$connect', '$disconnect', '$default'] as const;
export const DEFAULT_ROUTE_SELECTION_EXPRESSION = '$request.body.action';
export const DEFAULT_WEBSOCKET_STAGE_NAME = 'production';
export const DEFAULT_MOCK_RESPONSE = '{"message": "Hello from a mock integration"}';
/** What a Lambda function without proxy gets unless the template says otherwise. */
export const DEFAULT_LAMBDA_REQUEST_TEMPLATE =
  '{"message": $input.json(\'$\'), "connectionId": "$context.connectionId"}';
/** Where API Gateway reads the API key of a connection, with how the console names each. */
export const API_KEY_SELECTION_EXPRESSIONS = [
  {
    value: '$request.header.x-api-key',
    label: '$request.header.x-api-key',
    description: 'The x-api-key header of the connection request.',
  },
  {
    value: '$context.authorizer.usageIdentifierKey',
    label: '$context.authorizer.usageIdentifierKey',
    description: 'The usageIdentifierKey that the Lambda authorizer of $connect returns.',
  },
];
const ONE_WAY_ROUTE_KEYS: readonly string[] = ['$connect', '$disconnect'];
const CUSTOM_ROUTE_KEY_PATTERN = /^[^$\s]\S*$/;
const SELECTION_EXPRESSION_PATTERN = /^\$request\.body\.[A-Za-z0-9_.-]+$/;
const MAX_API_NAME_LENGTH = 128;
const MAX_ROUTE_KEY_LENGTH = 128;
const MAX_MOCK_RESPONSE_LENGTH = 10_240;
const MAX_TEMPLATE_LENGTH = 32_768;

/** "other" is a stored integration that the form cannot show, which stays until another is chosen. */
export type IntegrationType = WebSocketIntegrationInput['type'] | 'other';

export interface IntegrationDraft {
  type: IntegrationType;
  functionArn: string;
  grantPermission: boolean;
  /** A Lambda proxy integration passes the message as it is and needs no templates. */
  proxy: boolean;
  requestTemplate: string;
  responseTemplate: string;
  method: string;
  url: string;
  responseBody: string;
}

export interface RouteDraft {
  /** Stable key for React lists. */
  key: string;
  routeKey: string;
  /** Custom routes have an editable key; the predefined ones keep theirs. */
  isCustom: boolean;
  integration: IntegrationDraft;
  twoWay: boolean;
}

export interface IntegrationErrors {
  type?: string;
  function?: string;
  url?: string;
  responseBody?: string;
  requestTemplate?: string;
  responseTemplate?: string;
}

export interface RouteErrors extends IntegrationErrors {
  routeKey?: string;
}

export interface CreateWebSocketApiValues {
  name: string;
  description: string;
  routeSelectionExpression: string;
  ipAddressType: IpAddressType;
  routes: RouteDraft[];
  createStage: boolean;
  stageName: string;
  autoDeploy: boolean;
}

export interface CreateWebSocketApiErrors {
  name?: string;
  routeSelectionExpression?: string;
  stageName?: string;
  routes: RouteErrors[];
}

let nextRouteKey = 0;

export function createIntegrationDraft(): IntegrationDraft {
  return {
    type: 'lambda',
    functionArn: '',
    grantPermission: true,
    proxy: true,
    requestTemplate: DEFAULT_LAMBDA_REQUEST_TEMPLATE,
    responseTemplate: '',
    method: 'POST',
    url: '',
    responseBody: DEFAULT_MOCK_RESPONSE,
  };
}

export function createRouteDraft(routeKey: string): RouteDraft {
  nextRouteKey += 1;
  return {
    key: `route-${nextRouteKey}`,
    routeKey,
    isCustom: !isPredefinedRouteKey(routeKey),
    integration: createIntegrationDraft(),
    twoWay: false,
  };
}

export function createInitialValues(): CreateWebSocketApiValues {
  return {
    name: '',
    description: '',
    routeSelectionExpression: DEFAULT_ROUTE_SELECTION_EXPRESSION,
    ipAddressType: 'ipv4',
    routes: [],
    createStage: true,
    stageName: DEFAULT_WEBSOCKET_STAGE_NAME,
    autoDeploy: true,
  };
}

/** $connect and $disconnect only open and close connections, so they never answer. */
export function canAnswer(routeKey: string): boolean {
  return !ONE_WAY_ROUTE_KEYS.includes(routeKey);
}

export function isPredefinedRouteKey(routeKey: string): boolean {
  return (PREDEFINED_ROUTE_KEYS as readonly string[]).includes(routeKey);
}

export function validateRouteKey(
  routeKey: string,
  takenKeys: readonly string[],
): string | undefined {
  if (!routeKey) return 'Enter a route key.';
  if (routeKey.length > MAX_ROUTE_KEY_LENGTH) {
    return `Route keys can have up to ${MAX_ROUTE_KEY_LENGTH} characters.`;
  }
  if (!isPredefinedRouteKey(routeKey) && !CUSTOM_ROUTE_KEY_PATTERN.test(routeKey)) {
    return 'Custom route keys cannot contain spaces or start with $.';
  }
  if (takenKeys.includes(routeKey)) return `The API already has a ${routeKey} route.`;
  return undefined;
}

/** The emulator answers a $connect route with a mock integration with an error. */
export function allowsMock(routeKey: string): boolean {
  return routeKey.trim() !== '$connect';
}

export function validateIntegration(
  integration: IntegrationDraft,
  routeKey: string,
): IntegrationErrors {
  if (integration.type === 'other') return { type: 'Choose an integration type.' };
  if (integration.type === 'mock' && !allowsMock(routeKey)) {
    return { type: 'Choose a Lambda or HTTP integration for $connect.' };
  }
  if (integration.type === 'lambda') {
    return {
      function: validateFunction(integration.functionArn),
      ...(integration.proxy ? {} : validateLambdaTemplates(integration)),
    };
  }
  if (integration.type === 'http') return { url: validateHttpUrl(integration.url) };
  if (!integration.responseBody.trim()) return { responseBody: 'Enter the response.' };
  if (integration.responseBody.length > MAX_MOCK_RESPONSE_LENGTH) {
    return { responseBody: `The response can have up to ${MAX_MOCK_RESPONSE_LENGTH} characters.` };
  }
  return {};
}

function validateLambdaTemplates(integration: IntegrationDraft): IntegrationErrors {
  const tooLong = `Templates can have up to ${MAX_TEMPLATE_LENGTH} characters.`;
  let requestTemplate: string | undefined;
  if (!integration.requestTemplate.trim()) requestTemplate = 'Enter the request template.';
  else if (integration.requestTemplate.length > MAX_TEMPLATE_LENGTH) requestTemplate = tooLong;
  return {
    requestTemplate,
    responseTemplate:
      integration.responseTemplate.length > MAX_TEMPLATE_LENGTH ? tooLong : undefined,
  };
}

export function validateRouteSelectionExpression(expression: string): string | undefined {
  if (!expression.trim()) return 'Enter a route selection expression.';
  if (!SELECTION_EXPRESSION_PATTERN.test(expression.trim())) {
    return 'Enter an expression on the message body, such as $request.body.action.';
  }
  return undefined;
}

export function validateApiName(name: string): string | undefined {
  if (!name.trim()) return 'Enter an API name.';
  if (name.trim().length > MAX_API_NAME_LENGTH) {
    return `API names can have up to ${MAX_API_NAME_LENGTH} characters.`;
  }
  return undefined;
}

export function validateCreateValues(values: CreateWebSocketApiValues): CreateWebSocketApiErrors {
  return {
    name: validateApiName(values.name),
    routeSelectionExpression: validateRouteSelectionExpression(values.routeSelectionExpression),
    stageName: values.createStage ? validateRestStageName(values.stageName) : undefined,
    routes: values.routes.map((route, index) => ({
      routeKey: validateRouteKey(
        route.routeKey.trim(),
        values.routes.slice(0, index).map((earlier) => earlier.routeKey.trim()),
      ),
      ...validateIntegration(route.integration, route.routeKey),
    })),
  };
}

export function hasErrors(errors: object): boolean {
  return Object.values(errors).some((value) =>
    Array.isArray(value) ? value.some((item: object) => hasErrors(item)) : value !== undefined,
  );
}

export function toIntegrationInput(draft: IntegrationDraft): WebSocketIntegrationInput {
  if (draft.type === 'lambda') {
    return {
      type: 'lambda',
      functionArn: toFunctionArn(draft.functionArn),
      grantPermission: draft.grantPermission,
      templates: draft.proxy
        ? null
        : { request: draft.requestTemplate, response: draft.responseTemplate },
    };
  }
  if (draft.type === 'http') return { type: 'http', method: draft.method, url: draft.url.trim() };
  return { type: 'mock', responseBody: draft.responseBody };
}

export function toRouteInput(draft: RouteDraft): WebSocketRouteInput {
  const routeKey = draft.routeKey.trim();
  return {
    routeKey,
    integration: toIntegrationInput(draft.integration),
    twoWay: canAnswer(routeKey) && draft.twoWay,
  };
}

export function toCreateInput(values: CreateWebSocketApiValues): CreateWebSocketApiInput {
  return {
    name: values.name.trim(),
    description: values.description.trim() || undefined,
    routeSelectionExpression: values.routeSelectionExpression.trim(),
    ipAddressType: values.ipAddressType,
    routes: values.routes.map(toRouteInput),
    stage: values.createStage
      ? { name: values.stageName.trim(), autoDeploy: values.autoDeploy }
      : null,
  };
}

/** The route's current integration as a draft, so editing starts from what is there. */
export function toRouteDraft(route: WebSocketRoute): RouteDraft {
  const draft = createRouteDraft(route.routeKey);
  const integration = route.integration;
  if (integration?.type === 'lambda') {
    draft.integration = {
      ...draft.integration,
      type: 'lambda',
      functionArn: integration.functionArn ?? '',
      proxy: integration.templates === null,
      requestTemplate: integration.templates?.request ?? DEFAULT_LAMBDA_REQUEST_TEMPLATE,
      responseTemplate: integration.templates?.response ?? '',
    };
  }
  if (integration?.type === 'http') {
    draft.integration = {
      ...draft.integration,
      type: 'http',
      method: integration.method ?? 'POST',
      url: integration.url ?? '',
    };
  }
  if (integration?.type === 'mock') {
    draft.integration = {
      ...draft.integration,
      type: 'mock',
      responseBody: integration.responseBody ?? '',
    };
  }
  if (integration?.type === 'other') draft.integration = { ...draft.integration, type: 'other' };
  return { ...draft, twoWay: route.twoWay };
}
