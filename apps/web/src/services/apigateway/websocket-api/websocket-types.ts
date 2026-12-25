import type { IpAddressType } from '../apigateway-types';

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
  twoWay: boolean;
}

/** Only what changes in a route; the route key stays. */
export interface UpdateWebSocketRouteInput {
  integration?: WebSocketIntegrationInput;
  twoWay?: boolean;
  /** The integration that the dialog was opened with. */
  loaded?: WebSocketIntegration | null;
}

export interface WebSocketIntegration {
  id: string;
  type: 'lambda' | 'http' | 'mock' | 'other';
  functionArn: string | null;
  method: string | null;
  url: string | null;
  responseBody: string | null;
  /** The mapping templates of a Lambda integration without proxy; null for a proxy one. */
  templates: { request: string; response: string | null } | null;
}

/** Where a stage writes one line per connection, message and disconnection. */
export interface WebSocketAccessLog {
  destinationArn: string;
  format: string;
}

export interface WebSocketRoute {
  id: string;
  routeKey: string;
  integration: WebSocketIntegration | null;
  twoWay: boolean;
  /** NONE, AWS_IAM or CUSTOM; only $connect can have anything but NONE. */
  authorizationType: string;
  authorizerId: string | null;
  /** Only $connect can require an API key. */
  apiKeyRequired: boolean;
  /** Picks the model by a value of the message; null checks every message against $default. */
  modelSelectionExpression: string | null;
  /** Model names by selection value; $default covers values with no model of their own. */
  requestModels: Record<string, string>;
}

export interface RequestModelsInput {
  modelSelectionExpression: string | null;
  models: { key: string; modelName: string }[];
}

export interface SaveRequestModelsInput extends RequestModelsInput {
  /** What the dialog was opened with. */
  loaded: Pick<WebSocketRoute, 'modelSelectionExpression' | 'requestModels'>;
}

/** A JSON schema (draft 4) that messages are checked against. */
export interface WebSocketModel {
  id: string;
  name: string;
  description: string | null;
  contentType: string;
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

/** A Lambda REQUEST authorizer, the only kind WebSocket APIs have. */
export interface WebSocketAuthorizer {
  id: string;
  name: string;
  functionArn: string | null;
  /** Such as route.request.header.Auth or route.request.querystring.token. */
  identitySources: string[];
}

export interface WebSocketAuthorizerInput {
  name: string;
  functionArn: string;
  grantPermission: boolean;
  identitySources: string[];
}

/** Only the settings that change. */
export type WebSocketAuthorizerChanges = Partial<WebSocketAuthorizerInput> & {
  /** The stored identity sources; the API refuses new ones when those are other ones by now. */
  loaded?: { identitySources: string[] };
};

export type ConnectAuthorizationType = 'NONE' | 'AWS_IAM' | 'CUSTOM';

export interface ConnectAuthorizationInput {
  authorizationType: ConnectAuthorizationType;
  authorizerId: string | null;
  apiKeyRequired: boolean;
  /** What the dialog was opened with. */
  loaded: Pick<WebSocketRoute, 'authorizationType' | 'authorizerId' | 'apiKeyRequired'>;
}

export interface WebSocketApiDetail {
  id: string;
  name: string;
  description: string | null;
  routeSelectionExpression: string;
  apiKeySelectionExpression: string;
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
  url: string | null;
  accessLog: WebSocketAccessLog | null;
}

export interface CreateWebSocketApiInput {
  name: string;
  description?: string;
  routeSelectionExpression: string;
  ipAddressType: IpAddressType;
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
