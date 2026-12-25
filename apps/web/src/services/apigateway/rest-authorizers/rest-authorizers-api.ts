import { request } from '../../../api/client';
import { restApiApiPath } from '../apigateway-api';
import type {
  AuthorizerChanges,
  AuthorizerInput,
  RestAuthorizer,
  TestAuthorizerInput,
  TestAuthorizerResult,
} from './rest-authorizers-types';

function authorizersPath(apiId: string): string {
  return `${restApiApiPath(apiId)}/authorizers`;
}

function authorizerPath(apiId: string, authorizerId: string): string {
  return `${authorizersPath(apiId)}/${encodeURIComponent(authorizerId)}`;
}

export const restAuthorizersApi = {
  list: async (apiId: string): Promise<RestAuthorizer[]> =>
    (await request<{ authorizers: RestAuthorizer[] }>(authorizersPath(apiId))).authorizers,
  get: async (apiId: string, authorizerId: string): Promise<RestAuthorizer> =>
    (await request<{ authorizer: RestAuthorizer }>(authorizerPath(apiId, authorizerId))).authorizer,
  create: async (apiId: string, input: AuthorizerInput): Promise<RestAuthorizer> =>
    (
      await request<{ authorizer: RestAuthorizer }>(authorizersPath(apiId), {
        method: 'POST',
        body: input,
      })
    ).authorizer,
  update: async (
    apiId: string,
    authorizerId: string,
    input: AuthorizerChanges,
  ): Promise<RestAuthorizer> =>
    (
      await request<{ authorizer: RestAuthorizer }>(authorizerPath(apiId, authorizerId), {
        method: 'PUT',
        body: input,
      })
    ).authorizer,
  remove: (apiId: string, authorizerId: string): Promise<void> =>
    request<void>(authorizerPath(apiId, authorizerId), { method: 'DELETE' }),
  test: async (
    apiId: string,
    authorizerId: string,
    input: TestAuthorizerInput,
  ): Promise<TestAuthorizerResult> =>
    (
      await request<{ result: TestAuthorizerResult }>(
        `${authorizerPath(apiId, authorizerId)}/test`,
        { method: 'POST', body: input },
      )
    ).result,
};
