import {
  type Connection,
  type ConnectionAuthResponseParameters,
  type ConnectionHttpParameters,
  CreateConnectionCommand,
  type CreateConnectionAuthRequestParameters,
  DeauthorizeConnectionCommand,
  DeleteConnectionCommand,
  DescribeConnectionCommand,
  type DescribeConnectionCommandOutput,
  ListConnectionsCommand,
  type UpdateConnectionAuthRequestParameters,
  UpdateConnectionCommand,
} from '@aws-sdk/client-eventbridge';
import { assertLoadedState } from '../../shared/loaded-state.js';
import {
  describeNamed,
  emptyToNull,
  EventBridgeRequestError,
  NOT_FOUND_ERROR,
  PAGE_SIZE,
} from '../eventbridge-common.js';
import type { EventBridgeContext } from '../eventbridge-context.js';

export const AUTHORIZATION_TYPES = ['API_KEY', 'BASIC', 'OAUTH_CLIENT_CREDENTIALS'] as const;
export type AuthorizationType = (typeof AUTHORIZATION_TYPES)[number];
export const OAUTH_HTTP_METHODS = ['GET', 'POST', 'PUT'] as const;

/** A header, query string or body parameter. Secret values are never returned. */
export interface ConnectionParameter {
  key: string;
  /** Null for a secret value: EventBridge doesn't return it. */
  value: string | null;
  isSecret: boolean;
}

export interface ConnectionParameters {
  headers: ConnectionParameter[];
  queryStrings: ConnectionParameter[];
  bodies: ConnectionParameter[];
}

export interface ConnectionSummary {
  name: string;
  arn: string;
  /** For example AUTHORIZED, AUTHORIZING, DEAUTHORIZED or DELETING. */
  state: string;
  stateReason: string | null;
  authorizationType: AuthorizationType | null;
  createdAt: string | null;
  modifiedAt: string | null;
  lastAuthorizedAt: string | null;
}

/** What EventBridge answers about the authorization: everything but the secret values. */
export interface StoredAuthorization {
  authorizationType: AuthorizationType | null;
  apiKeyName: string | null;
  username: string | null;
  oauth: {
    authorizationEndpoint: string;
    httpMethod: string;
    clientId: string;
    parameters: ConnectionParameters;
  } | null;
  /** What every request of the API destinations of this connection carries. */
  invocationParameters: ConnectionParameters;
}

export interface ConnectionDetail extends ConnectionSummary, StoredAuthorization {
  authorizationType: AuthorizationType | null;
  description: string | null;
  secretArn: string | null;
  kmsKeyIdentifier: string | null;
}

interface ParameterInput {
  key: string;
  value: string;
  isSecret: boolean;
}

type ParametersInput = Record<keyof ConnectionParameters, ParameterInput[]>;

/** EventBridge keeps the parameters of one type only, with every secret. */
export type ConnectionAuthorization =
  | {
      type: 'API_KEY';
      apiKeyName: string;
      apiKeyValue: string;
      invocationParameters: ParametersInput;
    }
  | {
      type: 'BASIC';
      username: string;
      password: string;
      invocationParameters: ParametersInput;
    }
  | {
      type: 'OAUTH_CLIENT_CREDENTIALS';
      oauth: {
        authorizationEndpoint: string;
        httpMethod: (typeof OAUTH_HTTP_METHODS)[number];
        clientId: string;
        clientSecret: string;
        parameters: ParametersInput;
      };
      invocationParameters: ParametersInput;
    };

export interface ConnectionSettings {
  description?: string;
  kmsKeyIdentifier?: string;
}

export interface CreateConnectionInput extends ConnectionSettings {
  name: string;
  authorization: ConnectionAuthorization;
}

export interface UpdateConnectionInput extends ConnectionSettings {
  /** Left out, the connection keeps its authorization and parameters. */
  authorization?: ConnectionAuthorization;
}

/** The connection that a page was opened with. */
export interface LoadedConnection extends ConnectionSettings {
  authorization: StoredAuthorization;
}

type ParameterList = ConnectionHttpParameters['HeaderParameters'];

function toParameters(parameters: ConnectionHttpParameters | undefined): ConnectionParameters {
  const toList = (list: ParameterList) =>
    (list ?? []).map((parameter) => ({
      key: parameter.Key ?? '',
      value: parameter.Value ?? null,
      isSecret: parameter.IsValueSecret ?? false,
    }));
  return {
    headers: toList(parameters?.HeaderParameters),
    queryStrings: toList(parameters?.QueryStringParameters),
    bodies: toList(parameters?.BodyParameters),
  };
}

function fromParameters(parameters: ParametersInput): ConnectionHttpParameters {
  const toList = (list: ParameterInput[]) =>
    list.map(({ key, value, isSecret }) => ({ Key: key, Value: value, IsValueSecret: isSecret }));
  return {
    HeaderParameters: toList(parameters.headers),
    QueryStringParameters: toList(parameters.queryStrings),
    BodyParameters: toList(parameters.bodies),
  };
}

function isAuthorizationType(value: string | undefined): value is AuthorizationType {
  return (AUTHORIZATION_TYPES as readonly string[]).includes(value ?? '');
}

function toAuthorizationType(value: string | undefined): AuthorizationType | null {
  return isAuthorizationType(value) ? value : null;
}

export function toConnectionSummary(connection: Connection): ConnectionSummary {
  return {
    name: connection.Name ?? '',
    arn: connection.ConnectionArn ?? '',
    state: connection.ConnectionState ?? '',
    stateReason: emptyToNull(connection.StateReason),
    authorizationType: toAuthorizationType(connection.AuthorizationType),
    createdAt: connection.CreationTime?.toISOString() ?? null,
    modifiedAt: connection.LastModifiedTime?.toISOString() ?? null,
    lastAuthorizedAt: connection.LastAuthorizedTime?.toISOString() ?? null,
  };
}

function toOauth(auth: ConnectionAuthResponseParameters | undefined): ConnectionDetail['oauth'] {
  const oauth = auth?.OAuthParameters;
  if (!oauth) return null;
  return {
    authorizationEndpoint: oauth.AuthorizationEndpoint ?? '',
    httpMethod: oauth.HttpMethod ?? '',
    clientId: oauth.ClientParameters?.ClientID ?? '',
    parameters: toParameters(oauth.OAuthHttpParameters),
  };
}

function toStoredAuthorization(connection: DescribeConnectionCommandOutput): StoredAuthorization {
  const auth = connection.AuthParameters;
  return {
    authorizationType: toAuthorizationType(connection.AuthorizationType),
    apiKeyName: emptyToNull(auth?.ApiKeyAuthParameters?.ApiKeyName),
    username: emptyToNull(auth?.BasicAuthParameters?.Username),
    oauth: toOauth(auth),
    invocationParameters: toParameters(auth?.InvocationHttpParameters),
  };
}

export async function listConnections(context: EventBridgeContext): Promise<ConnectionSummary[]> {
  const connections: ConnectionSummary[] = [];
  let nextToken: string | undefined;
  do {
    const page = await context
      .eventbridge()
      .send(new ListConnectionsCommand({ Limit: PAGE_SIZE, NextToken: nextToken }));
    connections.push(...(page.Connections ?? []).map(toConnectionSummary));
    nextToken = page.NextToken;
  } while (nextToken);
  return connections;
}

function describeConnection(
  context: EventBridgeContext,
  name: string,
): Promise<DescribeConnectionCommandOutput> {
  return describeNamed(`The connection ${name}`, () =>
    context.eventbridge().send(new DescribeConnectionCommand({ Name: name })),
  );
}

export async function getConnection(
  context: EventBridgeContext,
  name: string,
): Promise<ConnectionDetail> {
  const connection = await describeConnection(context, name);
  return {
    ...toConnectionSummary(connection),
    ...toStoredAuthorization(connection),
    description: emptyToNull(connection.Description),
    secretArn: emptyToNull(connection.SecretArn),
    kmsKeyIdentifier: emptyToNull(connection.KmsKeyIdentifier),
  };
}

/** Only the parameters of the chosen type: EventBridge refuses a second type. */
function toAuthParameters(
  authorization: ConnectionAuthorization,
): CreateConnectionAuthRequestParameters {
  const invocation = {
    InvocationHttpParameters: fromParameters(authorization.invocationParameters),
  };
  switch (authorization.type) {
    case 'API_KEY':
      return {
        ...invocation,
        ApiKeyAuthParameters: {
          ApiKeyName: authorization.apiKeyName,
          ApiKeyValue: authorization.apiKeyValue,
        },
      };
    case 'BASIC':
      return {
        ...invocation,
        BasicAuthParameters: {
          Username: authorization.username,
          Password: authorization.password,
        },
      };
    case 'OAUTH_CLIENT_CREDENTIALS': {
      const { oauth } = authorization;
      return {
        ...invocation,
        OAuthParameters: {
          AuthorizationEndpoint: oauth.authorizationEndpoint,
          HttpMethod: oauth.httpMethod,
          ClientParameters: { ClientID: oauth.clientId, ClientSecret: oauth.clientSecret },
          OAuthHttpParameters: fromParameters(oauth.parameters),
        },
      };
    }
  }
}

export async function createConnection(
  context: EventBridgeContext,
  input: CreateConnectionInput,
): Promise<string> {
  const response = await context.eventbridge().send(
    new CreateConnectionCommand({
      Name: input.name,
      Description: input.description,
      KmsKeyIdentifier: input.kmsKeyIdentifier,
      AuthorizationType: input.authorization.type,
      AuthParameters: toAuthParameters(input.authorization),
    }),
  );
  return response.ConnectionArn ?? '';
}

/** The private endpoint that hands out the OAuth tokens. Only OAuth connections have one. */
function toConnectivityParameters(
  authorization: ConnectionAuthorization,
  current: ConnectionAuthResponseParameters | undefined,
): UpdateConnectionAuthRequestParameters {
  const arn = current?.ConnectivityParameters?.ResourceParameters?.ResourceConfigurationArn;
  if (authorization.type !== 'OAUTH_CLIENT_CREDENTIALS' || !arn) return {};
  return { ConnectivityParameters: { ResourceParameters: { ResourceConfigurationArn: arn } } };
}

/**
 * The edited authorization replaces the stored one as a whole, so it is refused when somebody
 * changed that one since `loaded`.
 */
function toEditedAuthParameters(
  current: DescribeConnectionCommandOutput,
  authorization: ConnectionAuthorization,
  loaded: LoadedConnection | undefined,
): UpdateConnectionAuthRequestParameters {
  assertLoadedState(
    'The authorization of the connection',
    loaded?.authorization,
    toStoredAuthorization(current),
  );
  return {
    ...toAuthParameters(authorization),
    ...toConnectivityParameters(authorization, current.AuthParameters),
  };
}

/**
 * UpdateConnection keeps what is left out, so only what changed since `loaded` is sent, and a
 * cleared description or key is sent empty. Authorization parameters sent without their secret
 * lose it, so they are sent whole or not at all.
 */
export async function updateConnection(
  context: EventBridgeContext,
  name: string,
  { authorization, ...edited }: UpdateConnectionInput,
  loaded?: LoadedConnection,
): Promise<string> {
  const isEdited = (field: keyof ConnectionSettings) => !loaded || edited[field] !== loaded[field];
  const current = await describeConnection(context, name);
  // A deleted connection stays readable for a while
  if (current.ConnectionState === 'DELETING') {
    throw new EventBridgeRequestError(NOT_FOUND_ERROR, `The connection ${name} is being deleted.`);
  }
  const response = await context.eventbridge().send(
    new UpdateConnectionCommand({
      Name: name,
      Description: isEdited('description') ? (edited.description ?? '') : undefined,
      KmsKeyIdentifier: isEdited('kmsKeyIdentifier') ? (edited.kmsKeyIdentifier ?? '') : undefined,
      AuthorizationType: authorization?.type,
      AuthParameters: authorization && toEditedAuthParameters(current, authorization, loaded),
    }),
  );
  return response.ConnectionArn ?? '';
}

export async function deauthorizeConnection(
  context: EventBridgeContext,
  name: string,
): Promise<void> {
  await context.eventbridge().send(new DeauthorizeConnectionCommand({ Name: name }));
}

export async function deleteConnection(context: EventBridgeContext, name: string): Promise<void> {
  await context.eventbridge().send(new DeleteConnectionCommand({ Name: name }));
}
