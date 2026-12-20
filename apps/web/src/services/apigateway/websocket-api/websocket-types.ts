import type { IpAddressType } from '../apigateway-types';

export type WebSocketIntegrationInput =
  | { type: 'lambda'; functionArn: string; grantPermission: boolean }
  | { type: 'http'; method: string; url: string }
  | { type: 'mock'; responseBody: string };

export interface WebSocketRouteInput {
  routeKey: string;
  integration: WebSocketIntegrationInput;
  twoWay: boolean;
}

export interface WebSocketIntegration {
  id: string;
  type: 'lambda' | 'http' | 'mock' | 'other';
  functionArn: string | null;
  method: string | null;
  url: string | null;
  responseBody: string | null;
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
  /** The model every message of the route is checked against, by name. */
  requestModel: string | null;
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

export interface UpdateWebSocketModelInput {
  description: string;
  schema: string;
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

export type ConnectAuthorizationType = 'NONE' | 'AWS_IAM' | 'CUSTOM';

export interface ConnectAuthorizationInput {
  authorizationType: ConnectAuthorizationType;
  authorizerId: string | null;
}

export interface WebSocketApiDetail {
  id: string;
  name: string;
  description: string | null;
  routeSelectionExpression: string;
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

export interface UpdateWebSocketApiInput {
  name: string;
  description: string;
  routeSelectionExpression: string;
}

export interface CreateWebSocketStageInput {
  name: string;
  description: string;
  autoDeploy: boolean;
}
