import type {
  ClientSecretDescriptorType,
  TimeUnitsType,
  UserPoolClientDescription,
  UserPoolClientType,
} from '@aws-sdk/client-cognito-identity-provider';

export type TokenValidityUnit = `${TimeUnitsType}`;
export type OAuthFlow = 'code' | 'implicit' | 'client_credentials';

export interface TokenValidity {
  value: number;
  unit: TokenValidityUnit;
}

export interface TokenValidities {
  refreshToken: TokenValidity;
  accessToken: TokenValidity;
  idToken: TokenValidity;
}

export interface AppClientSummary {
  clientId: string;
  clientName: string;
}

export interface AppClientDetail {
  clientId: string;
  clientName: string;
  /** False for a public client (single-page and mobile apps). */
  hasClientSecret: boolean;
  creationDate: string | null;
  lastModifiedDate: string | null;
  explicitAuthFlows: string[];
  /** With the console's defaults filled in when the client has no value of its own. */
  tokenValidity: TokenValidities;
  authSessionValidityMinutes: number;
  enableTokenRevocation: boolean;
  preventUserExistenceErrors: boolean;
  callbackUrls: string[];
  logoutUrls: string[];
  /** "COGNITO" is the user pool directory; the others are identity provider names. */
  supportedIdentityProviders: string[];
  allowedOAuthFlows: OAuthFlow[];
  allowedOAuthScopes: string[];
  /** Null while no list is set: the client then has access to every attribute of the pool. */
  readAttributes: string[] | null;
  writeAttributes: string[] | null;
}

export interface ClientSecretSummary {
  clientSecretId: string;
  createDate: string | null;
}

/** Only AddUserPoolClientSecret answers the value; listings never carry it. */
export interface CreatedClientSecret extends ClientSecretSummary {
  clientSecretValue: string;
}

// The console's (and AWS's) values for a client that has none of its own
const DEFAULT_REFRESH_TOKEN_DAYS = 30;
const DEFAULT_TOKEN_MINUTES = 60;
const DEFAULT_AUTH_SESSION_MINUTES = 3;
// The unit AWS applies to a validity stored without TokenValidityUnits
const IMPLICIT_REFRESH_TOKEN_UNIT: TokenValidityUnit = 'days';
const IMPLICIT_TOKEN_UNIT: TokenValidityUnit = 'hours';

function isoDate(date: Date | undefined): string | null {
  return date ? date.toISOString() : null;
}

function toTokenValidity(
  value: number | undefined,
  unit: string | undefined,
  implicitUnit: TokenValidityUnit,
  fallback: TokenValidity,
): TokenValidity {
  if (value === undefined) return fallback;
  return { value, unit: (unit as TokenValidityUnit | undefined) ?? implicitUnit };
}

export function toAppClientSummary(description: UserPoolClientDescription): AppClientSummary {
  return { clientId: description.ClientId ?? '', clientName: description.ClientName ?? '' };
}

export function toAppClientDetail(appClient: UserPoolClientType): AppClientDetail {
  const units = appClient.TokenValidityUnits;
  return {
    clientId: appClient.ClientId ?? '',
    clientName: appClient.ClientName ?? '',
    hasClientSecret: Boolean(appClient.ClientSecret),
    creationDate: isoDate(appClient.CreationDate),
    lastModifiedDate: isoDate(appClient.LastModifiedDate),
    explicitAuthFlows: appClient.ExplicitAuthFlows ?? [],
    tokenValidity: {
      refreshToken: toTokenValidity(
        appClient.RefreshTokenValidity,
        units?.RefreshToken,
        IMPLICIT_REFRESH_TOKEN_UNIT,
        { value: DEFAULT_REFRESH_TOKEN_DAYS, unit: 'days' },
      ),
      accessToken: toTokenValidity(
        appClient.AccessTokenValidity,
        units?.AccessToken,
        IMPLICIT_TOKEN_UNIT,
        { value: DEFAULT_TOKEN_MINUTES, unit: 'minutes' },
      ),
      idToken: toTokenValidity(appClient.IdTokenValidity, units?.IdToken, IMPLICIT_TOKEN_UNIT, {
        value: DEFAULT_TOKEN_MINUTES,
        unit: 'minutes',
      }),
    },
    authSessionValidityMinutes: appClient.AuthSessionValidity ?? DEFAULT_AUTH_SESSION_MINUTES,
    enableTokenRevocation: appClient.EnableTokenRevocation ?? true,
    preventUserExistenceErrors: appClient.PreventUserExistenceErrors === 'ENABLED',
    callbackUrls: appClient.CallbackURLs ?? [],
    logoutUrls: appClient.LogoutURLs ?? [],
    supportedIdentityProviders: appClient.SupportedIdentityProviders ?? [],
    // A client with OAuth switched off can still hold flows from before; they do not apply
    allowedOAuthFlows: appClient.AllowedOAuthFlowsUserPoolClient
      ? ((appClient.AllowedOAuthFlows ?? []) as OAuthFlow[])
      : [],
    allowedOAuthScopes: appClient.AllowedOAuthFlowsUserPoolClient
      ? (appClient.AllowedOAuthScopes ?? [])
      : [],
    readAttributes: appClient.ReadAttributes ?? null,
    writeAttributes: appClient.WriteAttributes ?? null,
  };
}

export function toClientSecretSummary(secret: ClientSecretDescriptorType): ClientSecretSummary {
  return {
    clientSecretId: secret.ClientSecretId ?? '',
    createDate: isoDate(secret.ClientSecretCreateDate),
  };
}
