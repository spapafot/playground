import { request } from '../../../api/client';
import { httpApiApiPath } from '../apigateway-api';
import type { HttpRoute } from '../apigateway-types';
import type {
  HttpAuthorizer,
  HttpAuthorizerChanges,
  HttpAuthorizerInput,
  RouteAuthorizationInput,
} from './http-authorizers-types';

function authorizersPath(apiId: string): string {
  return `${httpApiApiPath(apiId)}/authorizers`;
}

function authorizerPath(apiId: string, authorizerId: string): string {
  return `${authorizersPath(apiId)}/${encodeURIComponent(authorizerId)}`;
}

export const httpAuthorizersApi = {
  list: async (apiId: string): Promise<HttpAuthorizer[]> =>
    (await request<{ authorizers: HttpAuthorizer[] }>(authorizersPath(apiId))).authorizers,
  create: async (apiId: string, input: HttpAuthorizerInput): Promise<HttpAuthorizer> =>
    (
      await request<{ authorizer: HttpAuthorizer }>(authorizersPath(apiId), {
        method: 'POST',
        body: input,
      })
    ).authorizer,
  update: async (
    apiId: string,
    authorizerId: string,
    input: HttpAuthorizerChanges,
  ): Promise<HttpAuthorizer> =>
    (
      await request<{ authorizer: HttpAuthorizer }>(authorizerPath(apiId, authorizerId), {
        method: 'PUT',
        body: input,
      })
    ).authorizer,
  remove: (apiId: string, authorizerId: string): Promise<void> =>
    request<void>(authorizerPath(apiId, authorizerId), { method: 'DELETE' }),
  setRouteAuthorization: async (
    apiId: string,
    routeId: string,
    input: RouteAuthorizationInput,
  ): Promise<HttpRoute> =>
    (
      await request<{ route: HttpRoute }>(
        `${httpApiApiPath(apiId)}/routes/${encodeURIComponent(routeId)}/authorization`,
        { method: 'PUT', body: input },
      )
    ).route,
};
