import { request } from '../../../api/client';
import type {
  ConnectAuthorizationInput,
  CreateWebSocketApiInput,
  CreateWebSocketStageInput,
  UpdateWebSocketApiInput,
  WebSocketApiDetail,
  WebSocketAuthorizer,
  WebSocketAuthorizerInput,
  WebSocketRoute,
  WebSocketRouteInput,
  WebSocketStage,
} from './websocket-types';

const WEBSOCKET_APIS_PATH = '/apigateway/websocket-apis';

function apiPath(apiId: string): string {
  return `${WEBSOCKET_APIS_PATH}/${encodeURIComponent(apiId)}`;
}

export const webSocketApi = {
  get: async (apiId: string): Promise<WebSocketApiDetail> =>
    (await request<{ api: WebSocketApiDetail }>(apiPath(apiId))).api,
  create: async (input: CreateWebSocketApiInput): Promise<WebSocketApiDetail> =>
    (
      await request<{ api: WebSocketApiDetail }>(WEBSOCKET_APIS_PATH, {
        method: 'POST',
        body: input,
      })
    ).api,
  update: async (apiId: string, input: UpdateWebSocketApiInput): Promise<WebSocketApiDetail> =>
    (await request<{ api: WebSocketApiDetail }>(apiPath(apiId), { method: 'PUT', body: input }))
      .api,
  listRoutes: async (apiId: string): Promise<WebSocketRoute[]> =>
    (await request<{ routes: WebSocketRoute[] }>(`${apiPath(apiId)}/routes`)).routes,
  createRoute: async (apiId: string, input: WebSocketRouteInput): Promise<WebSocketRoute[]> =>
    (
      await request<{ routes: WebSocketRoute[] }>(`${apiPath(apiId)}/routes`, {
        method: 'POST',
        body: input,
      })
    ).routes,
  updateRoute: async (
    apiId: string,
    routeId: string,
    input: Omit<WebSocketRouteInput, 'routeKey'>,
  ): Promise<WebSocketRoute[]> =>
    (
      await request<{ routes: WebSocketRoute[] }>(
        `${apiPath(apiId)}/routes/${encodeURIComponent(routeId)}`,
        { method: 'PUT', body: input },
      )
    ).routes,
  deleteRoute: (apiId: string, routeId: string): Promise<void> =>
    request<void>(`${apiPath(apiId)}/routes/${encodeURIComponent(routeId)}`, {
      method: 'DELETE',
    }),
  setConnectAuthorization: async (
    apiId: string,
    routeId: string,
    input: ConnectAuthorizationInput,
  ): Promise<WebSocketRoute[]> =>
    (
      await request<{ routes: WebSocketRoute[] }>(
        `${apiPath(apiId)}/routes/${encodeURIComponent(routeId)}/authorization`,
        { method: 'PUT', body: input },
      )
    ).routes,
  listAuthorizers: async (apiId: string): Promise<WebSocketAuthorizer[]> =>
    (await request<{ authorizers: WebSocketAuthorizer[] }>(`${apiPath(apiId)}/authorizers`))
      .authorizers,
  createAuthorizer: async (
    apiId: string,
    input: WebSocketAuthorizerInput,
  ): Promise<WebSocketAuthorizer> =>
    (
      await request<{ authorizer: WebSocketAuthorizer }>(`${apiPath(apiId)}/authorizers`, {
        method: 'POST',
        body: input,
      })
    ).authorizer,
  updateAuthorizer: async (
    apiId: string,
    authorizerId: string,
    input: WebSocketAuthorizerInput,
  ): Promise<WebSocketAuthorizer> =>
    (
      await request<{ authorizer: WebSocketAuthorizer }>(
        `${apiPath(apiId)}/authorizers/${encodeURIComponent(authorizerId)}`,
        { method: 'PUT', body: input },
      )
    ).authorizer,
  deleteAuthorizer: (apiId: string, authorizerId: string): Promise<void> =>
    request<void>(`${apiPath(apiId)}/authorizers/${encodeURIComponent(authorizerId)}`, {
      method: 'DELETE',
    }),
  listStages: async (apiId: string): Promise<WebSocketStage[]> =>
    (await request<{ stages: WebSocketStage[] }>(`${apiPath(apiId)}/stages`)).stages,
  createStage: async (apiId: string, input: CreateWebSocketStageInput): Promise<WebSocketStage[]> =>
    (
      await request<{ stages: WebSocketStage[] }>(`${apiPath(apiId)}/stages`, {
        method: 'POST',
        body: input,
      })
    ).stages,
  deleteStage: (apiId: string, stageName: string): Promise<void> =>
    request<void>(`${apiPath(apiId)}/stages/${encodeURIComponent(stageName)}`, {
      method: 'DELETE',
    }),
  deploy: async (
    apiId: string,
    stageName: string,
    description: string,
  ): Promise<WebSocketStage[]> =>
    (
      await request<{ stages: WebSocketStage[] }>(`${apiPath(apiId)}/deployments`, {
        method: 'POST',
        body: { stageName, description },
      })
    ).stages,
};
