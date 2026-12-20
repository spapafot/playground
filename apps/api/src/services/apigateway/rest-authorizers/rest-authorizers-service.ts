import {
  type Authorizer,
  CreateAuthorizerCommand,
  DeleteAuthorizerCommand,
  GetAuthorizerCommand,
  GetAuthorizersCommand,
  type PatchOperation,
  TestInvokeAuthorizerCommand,
  UpdateAuthorizerCommand,
} from '@aws-sdk/client-api-gateway';
import type { ApigatewayContext } from '../apigateway-context.js';
import { grantApiInvokePermission } from '../lambda-permission.js';
import {
  functionArnFromIntegrationUri,
  toLambdaIntegrationUri,
} from '../rest-apis/rest-api-mappers.js';

export type RestAuthorizerType = 'TOKEN' | 'REQUEST' | 'COGNITO_USER_POOLS';

export interface RestAuthorizer {
  id: string;
  name: string;
  type: string;
  /** The function a Lambda authorizer invokes. */
  functionArn: string | null;
  /** The role API Gateway assumes to invoke the function; null uses the function's policy. */
  credentials: string | null;
  /** Where the identity comes from, for example method.request.header.Authorization. */
  identitySource: string | null;
  identityValidationExpression: string | null;
  resultTtlInSeconds: number | null;
  /** The Cognito user pools a Cognito authorizer accepts tokens from. */
  providerArns: string[];
}

export interface AuthorizerInput {
  name: string;
  type: RestAuthorizerType;
  functionArn: string | null;
  grantPermission: boolean;
  credentials: string | null;
  identitySource: string;
  identityValidationExpression: string;
  resultTtlInSeconds: number;
  providerArns: string[];
}

export interface TestAuthorizerInput {
  headers: Record<string, string>;
  pathWithQueryString?: string;
  stageVariables: Record<string, string>;
}

export interface TestAuthorizerResult {
  clientStatus: number | null;
  latency: number | null;
  log: string;
  principalId: string | null;
  policy: string | null;
  claims: Record<string, string>;
}

function emptyToNull(value: string | undefined): string | null {
  return value === undefined || value === '' ? null : value;
}

export function toRestAuthorizer(authorizer: Authorizer): RestAuthorizer {
  return {
    id: authorizer.id ?? '',
    name: authorizer.name ?? '',
    type: authorizer.type ?? '',
    functionArn: functionArnFromIntegrationUri(authorizer.authorizerUri),
    credentials: emptyToNull(authorizer.authorizerCredentials),
    identitySource: emptyToNull(authorizer.identitySource),
    identityValidationExpression: emptyToNull(authorizer.identityValidationExpression),
    resultTtlInSeconds: authorizer.authorizerResultTtlInSeconds ?? null,
    providerArns: authorizer.providerARNs ?? [],
  };
}

function isLambdaAuthorizer(type: string): boolean {
  return type === 'TOKEN' || type === 'REQUEST';
}

function authorizerUri(input: AuthorizerInput): string {
  return isLambdaAuthorizer(input.type) && input.functionArn
    ? toLambdaIntegrationUri(input.functionArn)
    : '';
}

function replaceWhenChanged(
  path: string,
  current: string | undefined,
  wanted: string,
): PatchOperation[] {
  return (current ?? '') === wanted ? [] : [{ op: 'replace', path, value: wanted }];
}

/** The UpdateAuthorizer operations that save the Edit authorizer form. */
export function authorizerPatches(current: Authorizer, wanted: AuthorizerInput): PatchOperation[] {
  const currentProviders = current.providerARNs ?? [];
  const wantedProviders = wanted.type === 'COGNITO_USER_POOLS' ? wanted.providerArns : [];
  return [
    ...replaceWhenChanged('/name', current.name, wanted.name),
    ...replaceWhenChanged('/type', current.type, wanted.type),
    ...replaceWhenChanged('/authorizerUri', current.authorizerUri, authorizerUri(wanted)),
    ...replaceWhenChanged(
      '/authorizerCredentials',
      current.authorizerCredentials,
      isLambdaAuthorizer(wanted.type) ? (wanted.credentials ?? '') : '',
    ),
    ...replaceWhenChanged('/identitySource', current.identitySource, wanted.identitySource),
    ...replaceWhenChanged(
      '/identityValidationExpression',
      current.identityValidationExpression,
      wanted.type === 'REQUEST' ? '' : wanted.identityValidationExpression,
    ),
    ...replaceWhenChanged(
      '/authorizerResultTtlInSeconds',
      String(current.authorizerResultTtlInSeconds ?? ''),
      String(wanted.resultTtlInSeconds),
    ),
    ...wantedProviders
      .filter((arn) => !currentProviders.includes(arn))
      .map((arn): PatchOperation => ({ op: 'add', path: '/providerARNs', value: arn })),
    ...currentProviders
      .filter((arn) => !wantedProviders.includes(arn))
      .map((arn): PatchOperation => ({ op: 'remove', path: '/providerARNs', value: arn })),
  ];
}

export function createRestAuthorizersService(context: ApigatewayContext) {
  const getClient = context.rest;

  async function grantPermission(restApiId: string, input: AuthorizerInput): Promise<void> {
    if (isLambdaAuthorizer(input.type) && input.functionArn && input.grantPermission) {
      await grantApiInvokePermission(context.lambda(), input.functionArn, restApiId);
    }
  }

  async function listAuthorizers(restApiId: string): Promise<RestAuthorizer[]> {
    const { items = [] } = await getClient().send(new GetAuthorizersCommand({ restApiId }));
    return items
      .map(toRestAuthorizer)
      .sort((first, second) => first.name.localeCompare(second.name));
  }

  async function getAuthorizer(restApiId: string, authorizerId: string): Promise<RestAuthorizer> {
    return toRestAuthorizer(
      await getClient().send(new GetAuthorizerCommand({ restApiId, authorizerId })),
    );
  }

  /** The permission comes first, so a refused grant leaves no authorizer behind. */
  async function createAuthorizer(
    restApiId: string,
    input: AuthorizerInput,
  ): Promise<RestAuthorizer> {
    await grantPermission(restApiId, input);
    const lambda = isLambdaAuthorizer(input.type);
    const created = await getClient().send(
      new CreateAuthorizerCommand({
        restApiId,
        name: input.name,
        type: input.type,
        authorizerUri: lambda ? authorizerUri(input) : undefined,
        authorizerCredentials: lambda ? input.credentials || undefined : undefined,
        identitySource: input.identitySource || undefined,
        identityValidationExpression:
          input.type === 'REQUEST' ? undefined : input.identityValidationExpression || undefined,
        authorizerResultTtlInSeconds: input.resultTtlInSeconds,
        providerARNs: input.type === 'COGNITO_USER_POOLS' ? input.providerArns : undefined,
      }),
    );
    return toRestAuthorizer(created);
  }

  async function updateAuthorizer(
    restApiId: string,
    authorizerId: string,
    input: AuthorizerInput,
  ): Promise<RestAuthorizer> {
    const current = await getClient().send(new GetAuthorizerCommand({ restApiId, authorizerId }));
    await grantPermission(restApiId, input);
    const patchOperations = authorizerPatches(current, input);
    if (patchOperations.length === 0) return toRestAuthorizer(current);
    return toRestAuthorizer(
      await getClient().send(
        new UpdateAuthorizerCommand({ restApiId, authorizerId, patchOperations }),
      ),
    );
  }

  async function deleteAuthorizer(restApiId: string, authorizerId: string): Promise<void> {
    await getClient().send(new DeleteAuthorizerCommand({ restApiId, authorizerId }));
  }

  async function testAuthorizer(
    restApiId: string,
    authorizerId: string,
    input: TestAuthorizerInput,
  ): Promise<TestAuthorizerResult> {
    const result = await getClient().send(
      new TestInvokeAuthorizerCommand({
        restApiId,
        authorizerId,
        headers: input.headers,
        pathWithQueryString: input.pathWithQueryString || undefined,
        stageVariables: input.stageVariables,
      }),
    );
    return {
      clientStatus: result.clientStatus ?? null,
      latency: result.latency ?? null,
      log: result.log ?? '',
      principalId: emptyToNull(result.principalId),
      policy: emptyToNull(result.policy),
      claims: result.claims ?? {},
    };
  }

  return {
    listAuthorizers,
    getAuthorizer,
    createAuthorizer,
    updateAuthorizer,
    deleteAuthorizer,
    testAuthorizer,
  };
}

export type RestAuthorizersService = ReturnType<typeof createRestAuthorizersService>;
