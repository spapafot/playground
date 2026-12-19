import {
  type Authorizer,
  CreateAuthorizerCommand,
  DeleteAuthorizerCommand,
  GetAuthorizerCommand,
  GetAuthorizersCommand,
  UpdateAuthorizerCommand,
  UpdateRouteCommand,
} from '@aws-sdk/client-apigatewayv2';
import type { ApigatewayContext } from '../apigateway-context.js';
import { type HttpRoute, toHttpRoute } from '../http-apis/http-api-mappers.js';
import { grantApiInvokePermission } from '../lambda-permission.js';
import {
  functionArnFromIntegrationUri,
  toLambdaIntegrationUri,
} from '../rest-apis/rest-api-mappers.js';

export interface HttpAuthorizer {
  id: string;
  name: string;
  /** JWT, or REQUEST for a Lambda authorizer. */
  type: 'JWT' | 'REQUEST';
  identitySources: string[];
  issuer: string | null;
  audiences: string[];
  functionArn: string | null;
  payloadFormatVersion: string | null;
  simpleResponses: boolean;
  resultTtlInSeconds: number;
}

export type HttpAuthorizerInput =
  | {
      type: 'JWT';
      name: string;
      identitySource: string;
      issuer: string;
      audiences: string[];
    }
  | {
      type: 'REQUEST';
      name: string;
      functionArn: string;
      grantPermission: boolean;
      payloadFormatVersion: '1.0' | '2.0';
      simpleResponses: boolean;
      identitySources: string[];
      resultTtlInSeconds: number;
    };

export type RouteAuthorizationType = 'NONE' | 'AWS_IAM' | 'JWT' | 'CUSTOM';

export interface RouteAuthorizationInput {
  authorizationType: RouteAuthorizationType;
  /** Required for JWT and CUSTOM, ignored otherwise. */
  authorizerId: string | null;
  /** Scopes a JWT must hold; only JWT routes keep them. */
  scopes: string[];
}

export function toHttpAuthorizer(authorizer: Partial<Authorizer>): HttpAuthorizer {
  return {
    id: authorizer.AuthorizerId ?? '',
    name: authorizer.Name ?? '',
    type: authorizer.AuthorizerType === 'JWT' ? 'JWT' : 'REQUEST',
    identitySources: authorizer.IdentitySource ?? [],
    issuer: authorizer.JwtConfiguration?.Issuer || null,
    audiences: authorizer.JwtConfiguration?.Audience ?? [],
    // The emulator also takes a bare function ARN, which the console never sends
    functionArn:
      functionArnFromIntegrationUri(authorizer.AuthorizerUri) ?? (authorizer.AuthorizerUri || null),
    payloadFormatVersion: authorizer.AuthorizerPayloadFormatVersion || null,
    simpleResponses: authorizer.EnableSimpleResponses ?? false,
    resultTtlInSeconds: authorizer.AuthorizerResultTtlInSeconds ?? 0,
  };
}

/** The fields CreateAuthorizer and UpdateAuthorizer share. */
function toAuthorizerFields(input: HttpAuthorizerInput) {
  if (input.type === 'JWT') {
    return {
      Name: input.name,
      AuthorizerType: 'JWT' as const,
      IdentitySource: [input.identitySource],
      JwtConfiguration: { Issuer: input.issuer, Audience: input.audiences },
    };
  }
  return {
    Name: input.name,
    AuthorizerType: 'REQUEST' as const,
    AuthorizerUri: toLambdaIntegrationUri(input.functionArn),
    AuthorizerPayloadFormatVersion: input.payloadFormatVersion,
    EnableSimpleResponses: input.payloadFormatVersion === '2.0' && input.simpleResponses,
    IdentitySource: input.identitySources,
    AuthorizerResultTtlInSeconds: input.resultTtlInSeconds,
  };
}

/** Authorizers of an HTTP API and the authorization of its routes. */
export function createHttpAuthorizersService(context: ApigatewayContext) {
  const getClient = context.http;

  async function grantWhenAsked(apiId: string, input: HttpAuthorizerInput): Promise<void> {
    if (input.type === 'REQUEST' && input.grantPermission) {
      await grantApiInvokePermission(context.lambda(), input.functionArn, apiId);
    }
  }

  async function listAuthorizers(apiId: string): Promise<HttpAuthorizer[]> {
    const authorizers: HttpAuthorizer[] = [];
    let nextToken: string | undefined;
    do {
      const page = await getClient().send(
        new GetAuthorizersCommand({ ApiId: apiId, NextToken: nextToken }),
      );
      authorizers.push(...(page.Items ?? []).map(toHttpAuthorizer));
      nextToken = page.NextToken;
    } while (nextToken);
    return authorizers.sort((first, second) => first.name.localeCompare(second.name));
  }

  async function getAuthorizer(apiId: string, authorizerId: string): Promise<HttpAuthorizer> {
    return toHttpAuthorizer(
      await getClient().send(
        new GetAuthorizerCommand({ ApiId: apiId, AuthorizerId: authorizerId }),
      ),
    );
  }

  async function createAuthorizer(
    apiId: string,
    input: HttpAuthorizerInput,
  ): Promise<HttpAuthorizer> {
    await grantWhenAsked(apiId, input);
    return toHttpAuthorizer(
      await getClient().send(
        new CreateAuthorizerCommand({ ApiId: apiId, ...toAuthorizerFields(input) }),
      ),
    );
  }

  async function updateAuthorizer(
    apiId: string,
    authorizerId: string,
    input: HttpAuthorizerInput,
  ): Promise<HttpAuthorizer> {
    await grantWhenAsked(apiId, input);
    return toHttpAuthorizer(
      await getClient().send(
        new UpdateAuthorizerCommand({
          ApiId: apiId,
          AuthorizerId: authorizerId,
          ...toAuthorizerFields(input),
        }),
      ),
    );
  }

  async function deleteAuthorizer(apiId: string, authorizerId: string): Promise<void> {
    await getClient().send(
      new DeleteAuthorizerCommand({ ApiId: apiId, AuthorizerId: authorizerId }),
    );
  }

  /**
   * Routes without an authorizer get an empty ID and no scopes: UpdateRoute keeps both
   * otherwise, even when the type changes to NONE.
   */
  async function setRouteAuthorization(
    apiId: string,
    routeId: string,
    input: RouteAuthorizationInput,
  ): Promise<HttpRoute> {
    const usesAuthorizer =
      input.authorizationType === 'JWT' || input.authorizationType === 'CUSTOM';
    const route = await getClient().send(
      new UpdateRouteCommand({
        ApiId: apiId,
        RouteId: routeId,
        AuthorizationType: input.authorizationType,
        AuthorizerId: usesAuthorizer ? (input.authorizerId ?? '') : '',
        AuthorizationScopes: input.authorizationType === 'JWT' ? input.scopes : [],
      }),
    );
    return toHttpRoute(route);
  }

  return {
    listAuthorizers,
    getAuthorizer,
    createAuthorizer,
    updateAuthorizer,
    deleteAuthorizer,
    setRouteAuthorization,
  };
}

export type HttpAuthorizersService = ReturnType<typeof createHttpAuthorizersService>;
