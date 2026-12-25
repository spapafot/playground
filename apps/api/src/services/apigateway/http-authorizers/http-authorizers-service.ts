import {
  type Authorizer,
  CreateAuthorizerCommand,
  DeleteAuthorizerCommand,
  GetAuthorizerCommand,
  GetAuthorizersCommand,
  GetRouteCommand,
  type JWTConfiguration,
  UpdateAuthorizerCommand,
  UpdateRouteCommand,
} from '@aws-sdk/client-apigatewayv2';
import { applyListEdit, assertLoadedState } from '../../shared/loaded-state.js';
import type { ApigatewayContext } from '../apigateway-context.js';
import { assertCacheKey } from '../authorizer-caching.js';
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

interface JwtAuthorizerSettings {
  name: string;
  identitySource: string;
  issuer: string;
  audiences: string[];
}

interface LambdaAuthorizerSettings {
  name: string;
  functionArn: string;
  grantPermission: boolean;
  payloadFormatVersion: '1.0' | '2.0';
  simpleResponses: boolean;
  identitySources: string[];
  resultTtlInSeconds: number;
}

export type HttpAuthorizerInput =
  ({ type: 'JWT' } & JwtAuthorizerSettings) | ({ type: 'REQUEST' } & LambdaAuthorizerSettings);

/** Only the settings that change, of a JWT or a Lambda authorizer. An authorizer keeps its type. */
export type UpdateHttpAuthorizerInput = Partial<
  JwtAuthorizerSettings & LambdaAuthorizerSettings
> & {
  /**
   * What the page showed. An audience added elsewhere since then stays. The identity sources
   * belong together, so a save from older ones is refused.
   */
  loaded?: { audiences?: string[]; identitySources?: string[] };
};

export type RouteAuthorizationType = 'NONE' | 'AWS_IAM' | 'JWT' | 'CUSTOM';

export interface RouteAuthorizationInput {
  authorizationType: RouteAuthorizationType;
  /** Required for JWT and CUSTOM, ignored otherwise. */
  authorizerId: string | null;
  /** Scopes a JWT must hold; only JWT routes keep them. */
  scopes: string[];
  /** What the dialog was opened with; the three settings belong together. */
  loaded?: { authorizationType: string; authorizerId: string | null; scopes: string[] };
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

function toCreateFields(input: HttpAuthorizerInput) {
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

/** UpdateAuthorizer replaces the issuer and the audiences together, so the other one goes along. */
function changedJwtConfiguration(
  current: JWTConfiguration = {},
  { issuer, audiences, loaded }: UpdateHttpAuthorizerInput,
): JWTConfiguration | undefined {
  if (issuer === undefined && audiences === undefined) return undefined;
  const stored = current.Audience ?? [];
  return {
    Issuer: issuer ?? current.Issuer,
    Audience: audiences ? applyListEdit(stored, loaded?.audiences ?? stored, audiences) : stored,
  };
}

/** UpdateAuthorizer keeps the fields it is not given. */
function toUpdateFields(current: Partial<Authorizer>, input: UpdateHttpAuthorizerInput) {
  return {
    Name: input.name,
    AuthorizerUri: input.functionArn && toLambdaIntegrationUri(input.functionArn),
    AuthorizerPayloadFormatVersion: input.payloadFormatVersion,
    EnableSimpleResponses: input.payloadFormatVersion === '1.0' ? false : input.simpleResponses,
    IdentitySource: input.identitySource ? [input.identitySource] : input.identitySources,
    AuthorizerResultTtlInSeconds: input.resultTtlInSeconds,
    JwtConfiguration: changedJwtConfiguration(current.JwtConfiguration, input),
  };
}

/** Refuses a save that would undo a change of the identity sources or leave a cache without one. */
function assertIdentity(stored: HttpAuthorizer, input: UpdateHttpAuthorizerInput): void {
  const identitySources = input.identitySource ? [input.identitySource] : input.identitySources;
  if (identitySources) {
    assertLoadedState(
      'The identity sources of the authorizer',
      input.loaded?.identitySources,
      stored.identitySources,
    );
  }
  assertCacheKey(
    {
      resultTtlInSeconds: stored.resultTtlInSeconds,
      hasIdentitySource: stored.identitySources.length > 0,
    },
    {
      resultTtlInSeconds: input.resultTtlInSeconds,
      hasIdentitySource: identitySources && identitySources.length > 0,
    },
  );
}

/** Authorizers of an HTTP API and the authorization of its routes. */
export function createHttpAuthorizersService(context: ApigatewayContext) {
  const getClient = context.http;

  async function grantPermission(apiId: string, functionArn: string): Promise<void> {
    await grantApiInvokePermission(context.lambda(), functionArn, apiId);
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

  function readAuthorizer(apiId: string, authorizerId: string) {
    return getClient().send(new GetAuthorizerCommand({ ApiId: apiId, AuthorizerId: authorizerId }));
  }

  async function getAuthorizer(apiId: string, authorizerId: string): Promise<HttpAuthorizer> {
    return toHttpAuthorizer(await readAuthorizer(apiId, authorizerId));
  }

  async function createAuthorizer(
    apiId: string,
    input: HttpAuthorizerInput,
  ): Promise<HttpAuthorizer> {
    if (input.type === 'REQUEST' && input.grantPermission) {
      await grantPermission(apiId, input.functionArn);
    }
    return toHttpAuthorizer(
      await getClient().send(
        new CreateAuthorizerCommand({ ApiId: apiId, ...toCreateFields(input) }),
      ),
    );
  }

  async function updateAuthorizer(
    apiId: string,
    authorizerId: string,
    input: UpdateHttpAuthorizerInput,
  ): Promise<HttpAuthorizer> {
    const current = await readAuthorizer(apiId, authorizerId);
    const stored = toHttpAuthorizer(current);
    assertIdentity(stored, input);
    const functionArn = input.functionArn ?? stored.functionArn;
    if (input.grantPermission && functionArn) await grantPermission(apiId, functionArn);
    return toHttpAuthorizer(
      await getClient().send(
        new UpdateAuthorizerCommand({
          ApiId: apiId,
          AuthorizerId: authorizerId,
          ...toUpdateFields(current, input),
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
    const current = toHttpRoute(
      await getClient().send(new GetRouteCommand({ ApiId: apiId, RouteId: routeId })),
    );
    assertLoadedState(`The authorization of ${current.routeKey}`, input.loaded, {
      authorizationType: current.authorizationType,
      authorizerId: current.authorizerId,
      scopes: current.authorizationScopes,
    });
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
