import type { Api, Integration, Route, Stage } from '@aws-sdk/client-apigatewayv2';
import { functionArnFromIntegrationUri, toIsoDate } from '../rest-apis/rest-api-mappers.js';

/** The route that answers messages whose selection value matches no other route. */
export const DEFAULT_ROUTE_KEY = '$default';
/** A route with this route response sends the integration's answer back to the client. */
export const TWO_WAY_RESPONSE_KEY = '$default';
/** The template key a mock integration answers with, whatever the message. */
export const MOCK_TEMPLATE_KEY = '$default';

/** The template key a non-proxy Lambda integration and its response use, whatever the message. */
export const LAMBDA_TEMPLATE_KEY = '$default';
/** Where a WebSocket API reads the API key of a connection when none is set. */
export const DEFAULT_API_KEY_SELECTION_EXPRESSION = '$request.header.x-api-key';

export type WebSocketIntegrationInput =
  | {
      type: 'lambda';
      functionArn: string;
      grantPermission: boolean;
      /** Null for a proxy integration; an empty response template returns the answer as it is. */
      templates: { request: string; response: string } | null;
    }
  | { type: 'http'; method: string; url: string }
  | { type: 'mock'; responseBody: string };

export interface WebSocketRouteInput {
  routeKey: string;
  integration: WebSocketIntegrationInput;
  /** Sends the integration's answer back to the client (a $default route response). */
  twoWay: boolean;
}

/** Only what changes in a route; the route key stays. */
export interface UpdateWebSocketRouteInput {
  integration?: WebSocketIntegrationInput;
  twoWay?: boolean;
  /** The integration that the dialog was opened with, to refuse a save from an older one. */
  loaded?: WebSocketIntegration | null;
}

export interface WebSocketIntegration {
  id: string;
  type: 'lambda' | 'http' | 'mock' | 'other';
  functionArn: string | null;
  method: string | null;
  url: string | null;
  /** The answer of a mock integration, from its $default integration response. */
  responseBody: string | null;
  /** The mapping templates of a Lambda integration without proxy; null for a proxy one. */
  templates: { request: string; response: string | null } | null;
}

export interface WebSocketRoute {
  id: string;
  routeKey: string;
  integration: WebSocketIntegration | null;
  twoWay: boolean;
  /** NONE, AWS_IAM or CUSTOM; only $connect can have anything but NONE. */
  authorizationType: string;
  authorizerId: string | null;
  /** Only $connect can require an API key; the emulator checks none on other routes. */
  apiKeyRequired: boolean;
  /** Picks the model by a value of the message; null checks every message against $default. */
  modelSelectionExpression: string | null;
  /** Model names by selection value; $default covers values with no model of their own. */
  requestModels: Record<string, string>;
}

export interface WebSocketApiDetail {
  id: string;
  name: string;
  description: string | null;
  routeSelectionExpression: string;
  /** A header of the connection request or the usage identifier key of the authorizer. */
  apiKeySelectionExpression: string;
  /** wss://host:port, served on the emulator's listener range. */
  apiEndpoint: string | null;
  ipAddressType: string | null;
  createdDate: string | null;
}

export interface WebSocketStage {
  name: string;
  description: string | null;
  autoDeploy: boolean;
  deploymentId: string | null;
  lastDeploymentStatusMessage: string | null;
  createdDate: string | null;
  lastUpdatedDate: string | null;
  /** wss://host:port/<stage>, where clients connect. */
  url: string | null;
  /** Where the stage writes one line per connection, message and disconnection. */
  accessLog: { destinationArn: string; format: string } | null;
}

function emptyToNull(value: string | undefined): string | null {
  return value === undefined || value === '' ? null : value;
}

export function toWebSocketApiDetail(api: Partial<Api>): WebSocketApiDetail {
  return {
    id: api.ApiId ?? '',
    name: api.Name ?? '',
    description: emptyToNull(api.Description),
    routeSelectionExpression: api.RouteSelectionExpression ?? '',
    apiKeySelectionExpression:
      api.ApiKeySelectionExpression || DEFAULT_API_KEY_SELECTION_EXPRESSION,
    apiEndpoint: emptyToNull(api.ApiEndpoint),
    ipAddressType: emptyToNull(api.IpAddressType),
    createdDate: toIsoDate(api.CreatedDate),
  };
}

/**
 * The integration as Playground edits it. responseTemplate is the template of its $default
 * integration response: a mock's answer, or the response template of a non-proxy Lambda.
 */
export function toWebSocketIntegration(
  integration: Integration,
  responseTemplate: string | null,
): WebSocketIntegration {
  const functionArn = functionArnFromIntegrationUri(integration.IntegrationUri);
  const base = {
    id: integration.IntegrationId ?? '',
    functionArn: null,
    method: null,
    url: null,
    responseBody: null,
    templates: null,
  };
  if (integration.IntegrationType === 'AWS_PROXY' && functionArn) {
    return { ...base, type: 'lambda', functionArn };
  }
  if (integration.IntegrationType === 'AWS' && functionArn) {
    const request = integration.RequestTemplates?.[LAMBDA_TEMPLATE_KEY] ?? '';
    return {
      ...base,
      type: 'lambda',
      functionArn,
      templates: { request, response: responseTemplate },
    };
  }
  if (integration.IntegrationType === 'HTTP_PROXY') {
    return {
      ...base,
      type: 'http',
      method: emptyToNull(integration.IntegrationMethod),
      url: emptyToNull(integration.IntegrationUri),
    };
  }
  if (integration.IntegrationType === 'MOCK') {
    return { ...base, type: 'mock', responseBody: responseTemplate };
  }
  return { ...base, type: 'other' };
}

/** "integrations/<id>" to the integration ID. */
export function integrationIdOf(route: Pick<Route, 'Target'>): string | null {
  const [kind, id] = (route.Target ?? '').split('/');
  return kind === 'integrations' && id ? id : null;
}

export function toWebSocketStage(stage: Stage, apiEndpoint: string | null): WebSocketStage {
  const name = stage.StageName ?? '';
  return {
    name,
    description: emptyToNull(stage.Description),
    autoDeploy: stage.AutoDeploy ?? false,
    deploymentId: emptyToNull(stage.DeploymentId),
    lastDeploymentStatusMessage: emptyToNull(stage.LastDeploymentStatusMessage),
    createdDate: toIsoDate(stage.CreatedDate),
    lastUpdatedDate: toIsoDate(stage.LastUpdatedDate),
    url: apiEndpoint ? `${apiEndpoint}/${name}` : null,
    accessLog: stage.AccessLogSettings?.DestinationArn
      ? {
          destinationArn: stage.AccessLogSettings.DestinationArn,
          format: stage.AccessLogSettings.Format ?? '',
        }
      : null,
  };
}
