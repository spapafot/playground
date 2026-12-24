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
import { applyListEdit, assertLoadedState } from '../../shared/loaded-state.js';
import type { ApigatewayContext } from '../apigateway-context.js';
import { assertCacheKey } from '../authorizer-caching.js';
import { grantApiInvokePermission } from '../lambda-permission.js';
import {
  functionArnFromIntegrationUri,
  toLambdaIntegrationUri,
} from '../rest-apis/rest-api-mappers.js';
import { replaceWhenChanged } from '../rest-methods/method-patches.js';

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

/** Only the settings that change. */
export type UpdateAuthorizerInput = Partial<AuthorizerInput> & {
  /**
   * What the page showed. A user pool added elsewhere since then stays. The identity sources belong
   * together, so a save from older ones is refused.
   */
  loaded?: { providerArns?: string[]; identitySource?: string | null };
};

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

function isLambdaAuthorizer(type: string | undefined): boolean {
  return type === 'TOKEN' || type === 'REQUEST';
}

function authorizerUri(functionArn: string | null | undefined): string | undefined {
  return functionArn ? toLambdaIntegrationUri(functionArn) : undefined;
}

function wantedUserPools(
  current: string[],
  { providerArns, loaded }: UpdateAuthorizerInput,
): string[] {
  return providerArns
    ? applyListEdit(current, loaded?.providerArns ?? current, providerArns)
    : current;
}

/** The UpdateAuthorizer operations that save the changes of the Edit authorizer form. */
export function authorizerPatches(
  current: Authorizer,
  wanted: UpdateAuthorizerInput,
): PatchOperation[] {
  const type = wanted.type ?? current.type;
  const isLambda = isLambdaAuthorizer(type);
  // A new type has no use for some settings of the old one, so they go. Without one all stay.
  const cleared = wanted.type && '';
  const credentials = wanted.credentials === null ? '' : wanted.credentials;
  const currentProviders = current.providerARNs ?? [];
  const wantedProviders = wanted.type && isLambda ? [] : wantedUserPools(currentProviders, wanted);
  return [
    ...replaceWhenChanged('/name', current.name ?? '', wanted.name),
    ...replaceWhenChanged('/type', current.type ?? '', wanted.type),
    ...replaceWhenChanged(
      '/authorizerUri',
      current.authorizerUri ?? '',
      isLambda ? authorizerUri(wanted.functionArn) : cleared,
    ),
    ...replaceWhenChanged(
      '/authorizerCredentials',
      current.authorizerCredentials ?? '',
      isLambda ? credentials : cleared,
    ),
    ...replaceWhenChanged('/identitySource', current.identitySource ?? '', wanted.identitySource),
    ...replaceWhenChanged(
      '/identityValidationExpression',
      current.identityValidationExpression ?? '',
      type === 'REQUEST' ? cleared : wanted.identityValidationExpression,
    ),
    ...replaceWhenChanged(
      '/authorizerResultTtlInSeconds',
      String(current.authorizerResultTtlInSeconds ?? ''),
      wanted.resultTtlInSeconds?.toString(),
    ),
    ...wantedProviders
      .filter((arn) => !currentProviders.includes(arn))
      .map((arn): PatchOperation => ({ op: 'add', path: '/providerARNs', value: arn })),
    ...currentProviders
      .filter((arn) => !wantedProviders.includes(arn))
      .map((arn): PatchOperation => ({ op: 'remove', path: '/providerARNs', value: arn })),
  ];
}

/** Refuses a save that would undo a change of the identity sources or leave a cache without one. */
function assertIdentity(stored: RestAuthorizer, input: UpdateAuthorizerInput): void {
  if (input.identitySource !== undefined) {
    assertLoadedState(
      'The identity sources of the authorizer',
      input.loaded?.identitySource,
      stored.identitySource,
    );
  }
  if ((input.type ?? stored.type) !== 'REQUEST') return;
  assertCacheKey(
    {
      resultTtlInSeconds: stored.resultTtlInSeconds ?? 0,
      hasIdentitySource: stored.identitySource !== null,
    },
    {
      resultTtlInSeconds: input.resultTtlInSeconds,
      hasIdentitySource:
        input.identitySource === undefined ? undefined : input.identitySource !== '',
    },
  );
}

export function createRestAuthorizersService(context: ApigatewayContext) {
  const getClient = context.rest;

  async function grantWhenAsked(
    restApiId: string,
    { type, functionArn, grantPermission }: UpdateAuthorizerInput,
  ): Promise<void> {
    if (isLambdaAuthorizer(type) && functionArn && grantPermission) {
      await grantApiInvokePermission(context.lambda(), functionArn, restApiId);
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
    await grantWhenAsked(restApiId, input);
    const lambda = isLambdaAuthorizer(input.type);
    const created = await getClient().send(
      new CreateAuthorizerCommand({
        restApiId,
        name: input.name,
        type: input.type,
        authorizerUri: lambda ? authorizerUri(input.functionArn) : undefined,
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
    input: UpdateAuthorizerInput,
  ): Promise<RestAuthorizer> {
    const current = await getClient().send(new GetAuthorizerCommand({ restApiId, authorizerId }));
    const stored = toRestAuthorizer(current);
    assertIdentity(stored, input);
    await grantWhenAsked(restApiId, {
      ...input,
      type: input.type ?? (stored.type as RestAuthorizerType),
      functionArn: input.functionArn ?? stored.functionArn,
    });
    const patchOperations = authorizerPatches(current, input);
    if (patchOperations.length === 0) return stored;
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
