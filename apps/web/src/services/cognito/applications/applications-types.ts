/** Shapes of the applications area's API responses; mirrors apps/api/.../cognito/applications. */

export type TokenValidityUnit = 'seconds' | 'minutes' | 'hours' | 'days';
export type OAuthFlow = 'code' | 'implicit' | 'client_credentials';
export type ExplicitAuthFlow =
  | 'ALLOW_USER_AUTH'
  | 'ALLOW_ADMIN_USER_PASSWORD_AUTH'
  | 'ALLOW_CUSTOM_AUTH'
  | 'ALLOW_USER_PASSWORD_AUTH'
  | 'ALLOW_USER_SRP_AUTH'
  | 'ALLOW_REFRESH_TOKEN_AUTH';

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
  /** The console's defaults are filled in by the API. */
  tokenValidity: TokenValidities;
  authSessionValidityMinutes: number;
  enableTokenRevocation: boolean;
  preventUserExistenceErrors: boolean;
  callbackUrls: string[];
  logoutUrls: string[];
  supportedIdentityProviders: string[];
  allowedOAuthFlows: OAuthFlow[];
  allowedOAuthScopes: string[];
  /** Null while no list is set: the client then has access to every attribute of the pool. */
  readAttributes: string[] | null;
  writeAttributes: string[] | null;
}

/** The settings of the create and edit forms. */
export interface AppClientSettings {
  clientName?: string;
  /** ExplicitAuthFlow, or an older flow that the client has already. */
  explicitAuthFlows?: string[];
  tokenValidity?: TokenValidities;
  authSessionValidityMinutes?: number;
  enableTokenRevocation?: boolean;
  preventUserExistenceErrors?: boolean;
  callbackUrls?: string[];
  logoutUrls?: string[];
  supportedIdentityProviders?: string[];
  allowedOAuthFlows?: OAuthFlow[];
  allowedOAuthScopes?: string[];
  readAttributes?: string[];
  writeAttributes?: string[];
}

/** loaded: what the form was opened with, of the settings that it changes. */
export type LoadedClientSettings = Partial<
  Record<
    | 'explicitAuthFlows'
    | 'callbackUrls'
    | 'logoutUrls'
    | 'supportedIdentityProviders'
    | 'allowedOAuthFlows'
    | 'allowedOAuthScopes'
    | 'readAttributes'
    | 'writeAttributes',
    string[]
  >
> & { tokenValidity?: Partial<TokenValidities> };

/** What an edit page sends. */
export interface AppClientChanges extends Omit<AppClientSettings, 'tokenValidity'> {
  tokenValidity?: Partial<TokenValidities>;
  loaded?: LoadedClientSettings;
}

export interface CreateAppClientInput extends AppClientSettings {
  clientName: string;
  generateSecret: boolean;
}

export interface ClientSecretSummary {
  clientSecretId: string;
  createDate: string | null;
}

export interface CreatedClientSecret extends ClientSecretSummary {
  clientSecretValue: string;
}

export interface IdentityProviderOption {
  providerName: string;
  providerType: string;
}

export interface ResourceServerScope {
  scopeName: string;
  scopeDescription: string;
}

export interface ResourceServer {
  identifier: string;
  name: string;
  scopes: ResourceServerScope[];
}

/** What the edit page sends: the changed settings only. */
export interface ResourceServerChanges {
  name?: string;
  scopes?: ResourceServerScope[];
  /** The scopes that the form was opened with. */
  loadedScopes?: ResourceServerScope[];
}

/** 1 is the classic hosted UI, 2 is managed login. */
export type ManagedLoginVersion = 1 | 2;
export type IssuerType = 'ORIGINAL' | 'UPDATED';
export type TermsName = 'terms-of-use' | 'privacy-policy';

export interface PoolDomain {
  prefix: string;
  managedLoginVersion: ManagedLoginVersion;
  status: string | null;
}

export interface CustomDomain {
  /** The full name, such as auth.example.com. */
  domain: string;
  certificateArn: string | null;
  managedLoginVersion: ManagedLoginVersion;
  status: string | null;
  /** The CloudFront name that the DNS alias record of the domain points to. */
  aliasTarget: string | null;
}

export interface CreateCustomDomainInput {
  domain: string;
  certificateArn: string;
  managedLoginVersion: ManagedLoginVersion;
}

export type CustomDomainChanges = Partial<Omit<CreateCustomDomainInput, 'domain'>>;

export interface AssignedAppClient {
  clientId: string;
  /** Null when the app client no longer exists. */
  clientName: string | null;
  assignedDate: string | null;
}

export interface ManagedLoginStyle {
  managedLoginBrandingId: string;
  name: string | null;
  appClients: AssignedAppClient[];
  useCognitoProvidedValues: boolean;
  creationDate: string | null;
  lastModifiedDate: string | null;
}

/** Nested objects with colors, sizes, switches and choices, as Cognito stores them. */
export type StyleSettings = Record<string, unknown>;

export interface StyleAssetKey {
  category: string;
  colorMode: string;
  /** The identity provider of a button icon; null for the icon of every other provider. */
  resourceId: string | null;
}

export interface StyleAsset extends StyleAssetKey {
  extension: string;
  /** Base64 of an image of this style; null for one that Cognito provides. */
  image: string | null;
}

export interface StyleDetail extends ManagedLoginStyle {
  /** Complete: Cognito's defaults with the changes of this style. */
  settings: StyleSettings;
  assets: StyleAsset[];
}

export interface StyleImageUpload extends StyleAssetKey {
  extension: string;
  file: File;
}

export interface TermsDocument {
  termsId: string;
  clientId: string;
  /** Null when the app client no longer exists. */
  clientName: string | null;
  termsName: string;
  termsSource: string;
  enforcement: string;
  links: Record<string, string>;
  creationDate: string | null;
  lastModifiedDate: string | null;
}

export interface CreateTermsInput {
  clientId: string;
  termsName: TermsName;
  link: string;
}

export interface UiCustomization {
  css: string;
  hasLogo: boolean;
  lastModifiedDate: string | null;
  /** True when the pool has no domain: the CSS can be neither read nor saved until it does. */
  requiresDomain: boolean;
}
