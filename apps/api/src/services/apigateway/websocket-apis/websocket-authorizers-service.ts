import {
  type Authorizer,
  BadRequestException,
  CreateAuthorizerCommand,
  DeleteAuthorizerCommand,
  GetAuthorizersCommand,
  GetRouteCommand,
  UpdateAuthorizerCommand,
  UpdateRouteCommand,
} from '@aws-sdk/client-apigatewayv2';
import type { ApigatewayContext } from '../apigateway-context.js';
import { grantApiInvokePermission } from '../lambda-permission.js';
import {
  functionArnFromIntegrationUri,
  toLambdaIntegrationUri,
} from '../rest-apis/rest-api-mappers.js';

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
  /** Required for CUSTOM, ignored otherwise. */
  authorizerId: string | null;
  /** The caller must send a key of a usage plan that has the API's stage. */
  apiKeyRequired: boolean;
}

/** Only the $connect route of a WebSocket API takes authorization. */
const CONNECT_ROUTE_KEY = '$connect';

export function toWebSocketAuthorizer(authorizer: Partial<Authorizer>): WebSocketAuthorizer {
  return {
    id: authorizer.AuthorizerId ?? '',
    name: authorizer.Name ?? '',
    functionArn:
      functionArnFromIntegrationUri(authorizer.AuthorizerUri) ?? (authorizer.AuthorizerUri || null),
    identitySources: authorizer.IdentitySource ?? [],
  };
}

function toAuthorizerFields(input: WebSocketAuthorizerInput) {
  return {
    Name: input.name,
    AuthorizerType: 'REQUEST' as const,
    AuthorizerUri: toLambdaIntegrationUri(input.functionArn),
    IdentitySource: input.identitySources,
  };
}

export function createWebSocketAuthorizersService(context: ApigatewayContext) {
  const client = context.http;

  async function grantWhenAsked(apiId: string, input: WebSocketAuthorizerInput): Promise<void> {
    if (input.grantPermission) {
      await grantApiInvokePermission(context.lambda(), input.functionArn, apiId);
    }
  }

  async function listAuthorizers(apiId: string): Promise<WebSocketAuthorizer[]> {
    const authorizers: WebSocketAuthorizer[] = [];
    let nextToken: string | undefined;
    do {
      const page = await client().send(
        new GetAuthorizersCommand({ ApiId: apiId, NextToken: nextToken }),
      );
      authorizers.push(...(page.Items ?? []).map(toWebSocketAuthorizer));
      nextToken = page.NextToken;
    } while (nextToken);
    return authorizers.sort((first, second) => first.name.localeCompare(second.name));
  }

  async function createAuthorizer(
    apiId: string,
    input: WebSocketAuthorizerInput,
  ): Promise<WebSocketAuthorizer> {
    await grantWhenAsked(apiId, input);
    return toWebSocketAuthorizer(
      await client().send(
        new CreateAuthorizerCommand({ ApiId: apiId, ...toAuthorizerFields(input) }),
      ),
    );
  }

  async function updateAuthorizer(
    apiId: string,
    authorizerId: string,
    input: WebSocketAuthorizerInput,
  ): Promise<WebSocketAuthorizer> {
    await grantWhenAsked(apiId, input);
    return toWebSocketAuthorizer(
      await client().send(
        new UpdateAuthorizerCommand({
          ApiId: apiId,
          AuthorizerId: authorizerId,
          ...toAuthorizerFields(input),
        }),
      ),
    );
  }

  async function deleteAuthorizer(apiId: string, authorizerId: string): Promise<void> {
    await client().send(new DeleteAuthorizerCommand({ ApiId: apiId, AuthorizerId: authorizerId }));
  }

  /** A route without an authorizer gets an empty ID: UpdateRoute keeps the old one otherwise. */
  async function setConnectAuthorization(
    apiId: string,
    routeId: string,
    input: ConnectAuthorizationInput,
  ): Promise<void> {
    const route = await client().send(new GetRouteCommand({ ApiId: apiId, RouteId: routeId }));
    if (route.RouteKey !== CONNECT_ROUTE_KEY) {
      throw new BadRequestException({
        message: 'Only the $connect route of a WebSocket API takes authorization.',
        $metadata: { httpStatusCode: 400 },
      });
    }
    await client().send(
      new UpdateRouteCommand({
        ApiId: apiId,
        RouteId: routeId,
        AuthorizationType: input.authorizationType,
        AuthorizerId: input.authorizationType === 'CUSTOM' ? (input.authorizerId ?? '') : '',
        ApiKeyRequired: input.apiKeyRequired,
      }),
    );
  }

  return {
    listAuthorizers,
    createAuthorizer,
    updateAuthorizer,
    deleteAuthorizer,
    setConnectAuthorization,
  };
}

export type WebSocketAuthorizersService = ReturnType<typeof createWebSocketAuthorizersService>;
