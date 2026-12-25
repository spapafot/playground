export const AUTHORIZATION_TYPES = ['BASIC', 'OAUTH_CLIENT_CREDENTIALS', 'API_KEY'] as const;
export type AuthorizationType = (typeof AUTHORIZATION_TYPES)[number];

export const OAUTH_HTTP_METHODS = ['GET', 'POST', 'PUT'] as const;
export type OauthHttpMethod = (typeof OAUTH_HTTP_METHODS)[number];

export const API_DESTINATION_HTTP_METHODS = [
  'POST',
  'GET',
  'HEAD',
  'OPTIONS',
  'PUT',
  'PATCH',
  'DELETE',
] as const;
export type ApiDestinationHttpMethod = (typeof API_DESTINATION_HTTP_METHODS)[number];

/** A header, query string or body parameter. */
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

export type ParametersInput = Record<keyof ConnectionParameters, ParameterInput[]>;

export type ConnectionAuthorizationInput =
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
        httpMethod: OauthHttpMethod;
        clientId: string;
        clientSecret: string;
        parameters: ParametersInput;
      };
      invocationParameters: ParametersInput;
    };

export interface UpdateConnectionInput {
  description?: string;
  kmsKeyIdentifier?: string;
  /** Left out, the connection keeps its authorization and parameters. */
  authorization?: ConnectionAuthorizationInput;
}

export interface ConnectionEdit extends UpdateConnectionInput {
  /** The connection that the form was opened with. EventBridge answers no secret value. */
  loaded: {
    description?: string;
    kmsKeyIdentifier?: string;
    authorization: StoredAuthorization;
  };
}

export interface CreateConnectionInput extends UpdateConnectionInput {
  name: string;
  authorization: ConnectionAuthorizationInput;
}

export interface ApiDestinationSummary {
  name: string;
  arn: string;
  state: string;
  connectionArn: string;
  connectionName: string;
  endpoint: string;
  httpMethod: string;
  rateLimitPerSecond: number | null;
  createdAt: string | null;
  modifiedAt: string | null;
}

export interface ApiDestinationDetail extends ApiDestinationSummary {
  description: string | null;
}

export interface ApiDestinationSettingsInput {
  description?: string;
  connectionArn: string;
  endpoint: string;
  httpMethod: ApiDestinationHttpMethod;
  rateLimitPerSecond?: number;
}

export interface ApiDestinationEdit extends ApiDestinationSettingsInput {
  /** The settings that the form was opened with: only the difference is saved. */
  loaded: ApiDestinationSettingsInput;
}

export interface CreateApiDestinationInput extends ApiDestinationSettingsInput {
  name: string;
}
