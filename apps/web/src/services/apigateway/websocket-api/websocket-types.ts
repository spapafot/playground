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

export interface WebSocketRoute {
  id: string;
  routeKey: string;
  integration: WebSocketIntegration | null;
  twoWay: boolean;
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
